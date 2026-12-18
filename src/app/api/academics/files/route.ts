import { resolvePortalId } from '@/lib/portal-registry';
import { NextResponse } from 'next/server';
import { getRequestPrincipal, RequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type { ChapterAssignment, Student } from '@/lib/types';
import {
  approxBase64Bytes,
  buildDataUrl,
  chunkBase64,
  classLabelsMatch,
  isPreviewableAcademicFile,
  joinBase64Chunks,
  parseDataUrl,
  sectionMatches,
  validateAcademicFile,
} from '@/lib/academic-workflow';

export const dynamic = 'force-dynamic';

const FILES = 'academic_files';
const CHUNKS = 'chunks';
const ASSIGNMENTS = 'academic_assignments';
const STUDENTS = 'students';

type Db = FirebaseFirestore.Firestore;

const err = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

/**
 * Stored next to every uploaded blob. The audience drives read authorization:
 *  teacher    -> uploader/owner teachers (+ branch management)
 *  class      -> published class material (students of that class/section)
 *  assignment -> reference file of a class assignment
 *  submission -> a single student's hand-in (that student + reviewing teacher)
 */
type AcademicFileDoc = {
  id: string;
  branchId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  chunkCount: number;
  previewable: boolean;
  audience: 'teacher' | 'class' | 'assignment' | 'submission';
  classId?: string;
  className?: string;
  section?: string;
  assignmentId?: string;
  materialId?: string;
  studentId?: string;
  teacherId?: string;
  createdByUid: string;
  createdByEmail?: string;
  createdAt: string;
};

async function verifyLinkedStudent(db: Db, principal: RequestPrincipal, studentId: string): Promise<Student | null> {
  if (!studentId) return null;
  const snap = await db.collection(STUDENTS).doc(studentId).get();
  if (!snap.exists) return null;
  const student = { id: snap.id, ...(snap.data() as object) } as Student;

  if (principal.isManagement) {
    if (principal.isSuperAdmin) return student;
    if (principal.branchId && student.branchId && principal.branchId !== student.branchId) return null;
    return student;
  }
  if (principal.isStaff) {
    if (principal.branchId && student.branchId && principal.branchId !== student.branchId) return null;
    return student;
  }

  const profile = principal.profile as Record<string, unknown> & {
    admissionNo?: string;
    classId?: string;
    section?: string;
    branchCode?: string;
    phone?: string;
    phoneNumber?: string;
  };

  const admissionNo = String(profile.admissionNo || '').trim().toLowerCase();
  if (admissionNo && (student.admissionNo || '').trim().toLowerCase() === admissionNo) return student;

  const emails = new Set<string>();
  [principal.authEmail, principal.profile.email, profile.email].forEach((value) => {
    const email = String(value || '').trim().toLowerCase();
    if (email) emails.add(email);
  });
  for (const email of emails) {
    if ((student.fatherEmail || '').toLowerCase() === email) return student;
    if ((student.parentEmail || '').toLowerCase() === email) return student;
  }

  const userPhone = String(profile.phone || profile.phoneNumber || '').replace(/\D/g, '');
  if (userPhone.length >= 7) {
    const tail = userPhone.slice(-10);
    const candidates = [student.fatherPhone, student.parentPhone, student.phoneNumber, student.contactNumber]
      .map((value) => String(value || '').replace(/\D/g, ''))
      .filter((value) => value.length >= 7);
    if (candidates.some((value) => value.endsWith(tail) || tail.endsWith(value.slice(-10)))) return student;
  }

  const branchCode = String(profile.branchCode || profile.branchId || '');
  const classId = String(profile.classId || '');
  if (branchCode && student.branchId === branchCode && classId && (student.classId === classId || student.className === classId)) {
    const section = String(profile.section || '').toLowerCase();
    if (!section || (student.section || '').toLowerCase() === section) return student;
  }
  return null;
}

// ---------------------------------------------------------------------------
// READ AUTHORIZATION
// ---------------------------------------------------------------------------

type FileAccessContext = {
  allowed: boolean;
  reason?: string;
};

async function authorizeFileRead(
  db: Db,
  principal: RequestPrincipal,
  meta: AcademicFileDoc,
  studentId?: string
): Promise<FileAccessContext> {
  if (principal.isSuperAdmin) return { allowed: true };
  if (meta.createdByUid && meta.createdByUid === principal.uid) return { allowed: true };

  if (principal.isManagement) {
    if (!principal.branchId || principal.branchId === meta.branchId) return { allowed: true };
    return { allowed: false, reason: 'This file belongs to another branch.' };
  }

  if (principal.isStaff) {
    if (principal.branchId && meta.branchId && principal.branchId !== meta.branchId) {
      return { allowed: false, reason: 'This file belongs to another branch.' };
    }
    // Submission hand-ins are private to the assigned teacher.
    if (meta.audience === 'submission' && meta.teacherId && meta.teacherId !== principal.uid) {
      if (meta.assignmentId) {
        try {
          const aSnap = await db.collection(ASSIGNMENTS).doc(meta.assignmentId).get();
          if (aSnap.exists) {
            const teacherId = String((aSnap.data() as { teacherId?: string }).teacherId || '');
            if (teacherId && teacherId !== principal.uid) {
              return { allowed: false, reason: 'Only the assigned teacher can view this submission.' };
            }
          }
        } catch {
          return { allowed: false, reason: 'Unable to verify access.' };
        }
      } else {
        return { allowed: false, reason: 'Only the assigned teacher can view this submission.' };
      }
    }
    return { allowed: true };
  }

  // ---- student / parent portal accounts ----
  if (meta.audience === 'teacher') return { allowed: false, reason: 'This file is not shared with you.' };

  if (meta.audience === 'submission') {
    if (!meta.studentId) return { allowed: false, reason: 'File ownership is missing.' };
    const student = await verifyLinkedStudent(db, principal, meta.studentId);
    if (!student) return { allowed: false, reason: 'This submission belongs to another student.' };
    return { allowed: true };
  }

  if (meta.assignmentId) {
    const aSnap = await db.collection(ASSIGNMENTS).doc(meta.assignmentId).get();
    if (!aSnap.exists) return { allowed: false, reason: 'The linked task no longer exists.' };
    const assignment = { id: aSnap.id, ...(aSnap.data() as object) } as ChapterAssignment;
    if (assignment.status === 'draft') return { allowed: false, reason: 'This task has not been published yet.' };
    if (!studentId) return { allowed: false, reason: 'Student context is required.' };
    const student = await verifyLinkedStudent(db, principal, studentId);
    if (!student) return { allowed: false, reason: 'Student could not be verified.' };
    if (!classLabelsMatch(assignment.className, student.className || student.classId)) {
      return { allowed: false, reason: 'This file is not for your class.' };
    }
    if (!sectionMatches(assignment.sections, student.section)) {
      return { allowed: false, reason: 'This file is not for your section.' };
    }
    return { allowed: true };
  }

  // Chapter material attachment shared with a whole class.
  if (!studentId) return { allowed: false, reason: 'Student context is required.' };
  const student = await verifyLinkedStudent(db, principal, studentId);
  if (!student) return { allowed: false, reason: 'Student could not be verified.' };
  if (meta.branchId && student.branchId && meta.branchId !== student.branchId) {
    return { allowed: false, reason: 'This file belongs to another branch.' };
  }
  if (!classLabelsMatch(meta.className, student.className || student.classId)) {
    return { allowed: false, reason: 'This file is not for your class.' };
  }
  if (meta.section && meta.section !== 'all' && !sectionMatches([meta.section], student.section)) {
    return { allowed: false, reason: 'This file is not for your section.' };
  }
  return { allowed: true };
}

// ---------------------------------------------------------------------------
// GET — reassemble and return a single file as a data URL
// ---------------------------------------------------------------------------

export async function GET(request: Request) {
  try {
    const principal = await getRequestPrincipal(request);
    if (principal && (principal.isAdmin || resolvePortalId(principal.role, principal.profile?.role) === 'auditor')) {
      return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
    }
    if (!principal) return err('Unauthorized', 401);

    const url = new URL(request.url);
    const fileId = String(url.searchParams.get('fileId') || '');
    const studentId = String(url.searchParams.get('studentId') || '');
    if (!fileId) return err('fileId is required.');

    const db = getAdminDb();
    if (!db) return err('Database unavailable.', 503);
    const snap = await db.collection(FILES).doc(fileId).get();
    if (!snap.exists) return err('File not found.', 404);
    const meta = { id: snap.id, ...(snap.data() as object) } as AcademicFileDoc;

    const access = await authorizeFileRead(db, principal, meta, studentId || undefined);
    if (!access.allowed) return err(access.reason || 'Forbidden', 403);

    const chunksSnap = await db
      .collection(FILES)
      .doc(fileId)
      .collection(CHUNKS)
      .orderBy('index', 'asc')
      .get();
    const base64 = joinBase64Chunks(chunksSnap.docs.map((doc) => (doc.data() as { data?: string }).data));
    if (!base64) return err('File content is missing.', 410);

    return NextResponse.json({
      success: true,
      file: {
        id: meta.id,
        name: meta.fileName,
        mimeType: meta.mimeType,
        sizeBytes: meta.sizeBytes,
        previewable: meta.previewable,
        dataUrl: buildDataUrl(meta.mimeType, base64),
      },
    });
  } catch (error: unknown) {
    return err((error instanceof Error ? error.message : String(error)) || 'Unexpected error', 500);
  }
}

// ---------------------------------------------------------------------------
// POST — upload (chunked) or delete
// ---------------------------------------------------------------------------

type UploadScope = {
  audience: AcademicFileDoc['audience'];
  branchId: string;
  classId: string;
  className: string;
  section: string;
  assignmentId: string;
  materialId: string;
  studentId: string;
  teacherId: string;
};

type StoredFile = { id: string; name: string; mimeType: string; sizeBytes: number; previewable: boolean };

async function storeUploadedFiles(
  db: Db,
  principal: RequestPrincipal,
  files: any[],
  scope: UploadScope
): Promise<{ files: StoredFile[] } | { error: string; status?: number }> {
  const uploaded: StoredFile[] = [];
  const now = new Date().toISOString();

  for (const item of files.slice(0, 6)) {
    const name = String(item?.name || '');
    const declaredType = String(item?.mimeType || item?.type || '');
    const parsed = parseDataUrl(String(item?.dataUrl || ''));
    if (!parsed) return { error: `"${name || 'File'}" is not a valid upload.` };
    if (declaredType && parsed.mimeType !== declaredType.toLowerCase()) {
      return { error: `"${name}" type mismatch. Please re-select the file.` };
    }

    const sizeBytes = Number(item?.sizeBytes) || approxBase64Bytes(parsed.base64);
    const check = validateAcademicFile({ name, mimeType: parsed.mimeType, sizeBytes });
    if (!check.valid) return { error: check.error || 'Invalid file.' };

    const fileId = `af_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const meta: AcademicFileDoc = {
      id: fileId,
      branchId: scope.branchId,
      fileName: name,
      mimeType: parsed.mimeType,
      sizeBytes,
      chunkCount: 0,
      previewable: isPreviewableAcademicFile(parsed.mimeType),
      audience: scope.audience,
      classId: scope.classId || undefined,
      className: scope.className || undefined,
      section: scope.section || undefined,
      assignmentId: scope.assignmentId || undefined,
      materialId: scope.materialId || undefined,
      studentId: scope.studentId || undefined,
      teacherId: scope.teacherId || undefined,
      createdByUid: principal.uid,
      createdByEmail: principal.authEmail || principal.profile.email,
      createdAt: now,
    };

    const chunks = chunkBase64(parsed.base64);
    meta.chunkCount = chunks.length;

    const batch = db.batch();
    batch.set(db.collection(FILES).doc(fileId), meta);
    chunks.forEach((data, index) => {
      batch.set(db.collection(FILES).doc(fileId).collection(CHUNKS).doc(`c${index}`), { index, data });
    });
    await batch.commit();

    uploaded.push({ id: fileId, name, mimeType: parsed.mimeType, sizeBytes, previewable: meta.previewable });
  }

  return { files: uploaded };
}

function staffBranchCanCoTeach(principal: RequestPrincipal, recordBranchId?: string): boolean {
  if (!principal.branchId || !recordBranchId) return true;
  return principal.branchId === recordBranchId;
}

/** Validates per-audience scope + write access and normalizes the file list. */
async function resolveUploadScope(
  db: Db,
  principal: RequestPrincipal,
  body: Record<string, any>
): Promise<{ files: any[]; scope: UploadScope } | { error: string; status?: number }> {
  const audience = String(body.audience || '');
  if (!['teacher', 'class', 'assignment', 'submission'].includes(audience)) {
    return { error: 'Invalid audience.' };
  }

  const files = Array.isArray(body.files) ? body.files : body.file ? [body.file] : [];
  if (files.length === 0) return { error: 'No files provided.' };
  if (files.length > 6) return { error: 'Upload up to 6 files at a time.' };

  const scope: UploadScope = {
    audience: audience as AcademicFileDoc['audience'],
    branchId: '',
    classId: '',
    className: '',
    section: '',
    assignmentId: '',
    materialId: '',
    studentId: '',
    teacherId: '',
  };

  if (audience === 'submission') {
    // Only the portal account linked to the student may attach hand-in files.
    if (!principal.isSelfService) return { error: 'Only student accounts can upload submission files.', status: 403 };
    scope.assignmentId = String(body.assignmentId || body.scope?.assignmentId || '');
    scope.studentId = String(body.studentId || body.scope?.studentId || '');
    if (!scope.assignmentId || !scope.studentId) return { error: 'Assignment and student are required.' };

    const student = await verifyLinkedStudent(db, principal, scope.studentId);
    if (!student) return { error: 'You are not authorized to upload for this student.', status: 403 };

    const aSnap = await db.collection(ASSIGNMENTS).doc(scope.assignmentId).get();
    if (!aSnap.exists) return { error: 'Assignment not found.', status: 404 };
    const assignment = { id: aSnap.id, ...(aSnap.data() as object) } as ChapterAssignment;
    if (assignment.status !== 'published') return { error: 'This task is not accepting uploads right now.' };
    if (!classLabelsMatch(assignment.className, student.className || student.classId)) {
      return { error: 'This task is not for your class.', status: 403 };
    }
    if (!sectionMatches(assignment.sections, student.section)) {
      return { error: 'This task is not for your section.', status: 403 };
    }

    scope.branchId = assignment.branchId;
    scope.classId = assignment.classId;
    scope.className = assignment.className;
    scope.section = student.section || '';
    scope.studentId = student.id;
    scope.teacherId = assignment.teacherId;
    return { files, scope };
  }

  if (!principal.isManagement && !principal.isStaff) {
    return { error: 'Your account is not authorized to upload learning files.', status: 403 };
  }
  const raw = (body.scope || {}) as Record<string, any>;
  scope.branchId = String(body.branchId || raw.branchId || principal.branchId || '');
  scope.classId = String(body.classId || raw.classId || '');
  scope.className = String(body.className || raw.className || '');
  scope.section = String(body.section || raw.section || '');
  scope.assignmentId = String(body.assignmentId || raw.assignmentId || '');
  scope.materialId = String(body.materialId || raw.materialId || '');

  if (principal.isStaff && principal.branchId && scope.branchId && principal.branchId !== scope.branchId) {
    return { error: 'You can only upload files for your own branch.', status: 403 };
  }
  if (!scope.branchId) return { error: 'Branch is required.' };

  if (scope.assignmentId) {
    const aSnap = await db.collection(ASSIGNMENTS).doc(scope.assignmentId).get();
    if (!aSnap.exists) return { error: 'Linked assignment not found.', status: 404 };
    const linked = { id: aSnap.id, ...(aSnap.data() as object) } as ChapterAssignment;
    if (principal.isStaff && linked.teacherId && linked.teacherId !== principal.uid) {
      if (!staffBranchCanCoTeach(principal, linked.branchId)) {
        return { error: 'Only the assigned teacher can attach files to this task.', status: 403 };
      }
    }
    scope.branchId = linked.branchId || scope.branchId;
    scope.classId = linked.classId || scope.classId;
    scope.className = linked.className || scope.className;
    scope.teacherId = linked.teacherId || principal.uid;
  } else {
    scope.teacherId = principal.uid;
  }
  return { files, scope };
}

export async function POST(request: Request) {
  try {
    const principal = await getRequestPrincipal(request);
    if (principal && (principal.isAdmin || resolvePortalId(principal.role, principal.profile?.role) === 'auditor')) {
      return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
    }
    if (!principal) return err('Unauthorized', 401);

    const db = getAdminDb();
    if (!db) return err('Database service unavailable', 503);

    const body = (await request.json().catch(() => ({}))) as Record<string, any>;
    const action = String(body.action || 'upload');

    // ------------------------------ delete ------------------------------
    if (action === 'delete') {
      const fileId = String(body.fileId || '');
      if (!fileId) return err('fileId is required.');
      const snap = await db.collection(FILES).doc(fileId).get();
      if (!snap.exists) return err('File not found.', 404);
      const meta = { id: snap.id, ...(snap.data() as object) } as AcademicFileDoc;

      const isOwner = meta.createdByUid === principal.uid;
      let allowed = isOwner || principal.isSuperAdmin;
      if (!allowed && principal.isManagement) {
        allowed = !principal.branchId || principal.branchId === meta.branchId;
      }
      if (!allowed && principal.isSelfService && meta.audience === 'submission' && meta.studentId) {
        const student = await verifyLinkedStudent(db, principal, meta.studentId);
        allowed = !!student;
      }
      if (!allowed) return err('You are not authorized to delete this file.', 403);

      const chunksSnap = await db.collection(FILES).doc(fileId).collection(CHUNKS).get();
      const batch = db.batch();
      chunksSnap.docs.forEach((doc) => batch.delete(doc.ref));
      batch.delete(db.collection(FILES).doc(fileId));
      await batch.commit();
      return NextResponse.json({ success: true, deleted: fileId });
    }

    if (action !== 'upload') return err(`Invalid action: ${action}`);

    const scope = await resolveUploadScope(db, principal, body);
    if ('error' in scope) return err(scope.error, scope.status || 400);

    const stored = await storeUploadedFiles(db, principal, scope.files, scope.scope);
    if ('error' in stored) return err(stored.error, stored.status || 400);
    return NextResponse.json({ success: true, files: stored.files });
  } catch (error: unknown) {
    return err((error instanceof Error ? error.message : String(error)) || 'Unexpected error', 500);
  }
}
