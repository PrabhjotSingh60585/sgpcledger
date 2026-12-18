import { resolvePortalId } from '@/lib/portal-registry';
import { NextResponse } from 'next/server';
import { getRequestPrincipal, RequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import type {
  AcademicAssignmentStatus,
  AcademicChapter,
  AcademicSubmissionStatus,
  ChapterAssignment,
  ChapterMaterial,
  ChapterSubmission,
  DigitalDiaryEntry,
  Student,
} from '@/lib/types';
import {
  ACADEMIC_WORK_TYPE_META,
  buildAcademicNotification,
  canTransitionAssignmentStatus,
  canTransitionSubmissionStatus,
  classLabelsMatch,
  computeSubmissionStats,
  isAcademicFileRef,
  isDeadlinePassed,
  sectionMatches,
  shouldSendDueSoonReminder,
  shouldSendOverdueReminder,
} from '@/lib/academic-workflow';

export const dynamic = 'force-dynamic';

const MATERIALS = 'academic_chapter_materials';
const ASSIGNMENTS = 'academic_assignments';
const SUBMISSIONS = 'academic_submissions';
const DIARY = 'digital_diary_entries';
const CHAPTERS = 'academic_chapters';
const STUDENTS = 'students';
const USERS = 'users';
const AUDIT = 'audit_logs';

type Db = FirebaseFirestore.Firestore;

const err = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });
const ok = (payload: Record<string, unknown>) => NextResponse.json({ success: true, ...payload });

const toArray = <T>(value: T[] | undefined | null): T[] => (Array.isArray(value) ? value : []);

function staffBranchMatches(principal: RequestPrincipal, recordBranchId?: string): boolean {
  if (!principal.branchId || !recordBranchId) return true;
  return principal.branchId === recordBranchId;
}

function requireCollaborator(principal: RequestPrincipal): string | null {
  if (principal.isManagement || principal.isStaff) return null;
  return 'Your account is not authorized to manage chapter work.';
}

async function writeAudit(
  db: Db,
  principal: RequestPrincipal,
  action: string,
  recordId: string,
  module: string,
  branchId: string
): Promise<void> {
  try {
    await db.collection(AUDIT).add({
      action,
      recordId,
      module,
      branchId,
      actorUid: principal.uid,
      actorEmail: principal.authEmail || principal.profile.email,
      createdAt: new Date().toISOString(),
    });
  } catch {
    /* audit failures never block the workflow */
  }
}

// ---------------------------------------------------------------------------
// STUDENT LINKAGE — mirrors the Student Portal `myStudents` matching rules so a
// self-service account can only ever touch its own child/student record.
// ---------------------------------------------------------------------------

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
    return staffBranchMatches(principal, student.branchId) ? student : null;
  }

  const profile = principal.profile as Record<string, unknown> & {
    admissionNo?: string;
    classId?: string;
    section?: string;
    branchCode?: string;
    phone?: string;
    phoneNumber?: string;
  };

  // 1. Direct admission number match
  const admissionNo = String(profile.admissionNo || '').trim().toLowerCase();
  if (admissionNo && (student.admissionNo || '').trim().toLowerCase() === admissionNo) return student;

  // 2. Email matching (parent/father email recorded on the student record)
  const emails = new Set<string>();
  [principal.authEmail, principal.profile.email, profile.email].forEach((value) => {
    const email = String(value || '').trim().toLowerCase();
    if (email) emails.add(email);
  });
  for (const email of emails) {
    if ((student.fatherEmail || '').toLowerCase() === email) return student;
    if ((student.parentEmail || '').toLowerCase() === email) return student;
  }

  // 3. Phone matching (last 10 digits)
  const userPhone = String(profile.phone || profile.phoneNumber || '').replace(/\D/g, '');
  if (userPhone.length >= 7) {
    const tail = userPhone.slice(-10);
    const candidates = [student.fatherPhone, student.parentPhone, student.phoneNumber, student.contactNumber]
      .map((value) => String(value || '').replace(/\D/g, ''))
      .filter((value) => value.length >= 7);
    if (candidates.some((value) => value.endsWith(tail) || tail.endsWith(value.slice(-10)))) return student;
  }

  // 4. Branch + class + section (signup link)
  const branchCode = String(profile.branchCode || profile.branchId || '');
  const classId = String(profile.classId || '');
  if (branchCode && student.branchId === branchCode && classId && (student.classId === classId || student.className === classId)) {
    const section = String(profile.section || '').toLowerCase();
    if (!section || (student.section || '').toLowerCase() === section) return student;
  }

  return null;
}

// ---------------------------------------------------------------------------
// IN-APP NOTIFICATIONS (users/{uid}/notifications — same shape as
// data-context `addSystemNotification`, written server-side via the Admin SDK)
// ---------------------------------------------------------------------------

async function pushNotification(
  db: Db,
  targetUid: string,
  title: string,
  message: string,
  type: 'info' | 'success' | 'warning' | 'error'
): Promise<void> {
  if (!targetUid) return;
  try {
    const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await db.collection(USERS).doc(targetUid).collection('notifications').doc(id).set({
      id,
      userId: targetUid,
      title,
      message,
      type,
      module: 'academics',
      createdAt: new Date().toISOString(),
      read: false,
    });
  } catch {
    /* best-effort delivery */
  }
}

/** Students of the assignment's class + section (optionally narrowed to a list). */
type NotifyTarget = Pick<ChapterAssignment, 'branchId' | 'classId' | 'className' | 'sections' | 'subjectName' | 'title' | 'teacherName'> &
  Partial<Pick<ChapterAssignment, 'targetStudentIds' | 'chapterTitle' | 'deadline' | 'workType'>>;

async function resolveClassStudents(db: Db, assignment: NotifyTarget): Promise<Student[]> {
  try {
    let snap = await db
      .collection(STUDENTS)
      .where('branchId', '==', assignment.branchId)
      .where('classId', '==', assignment.classId)
      .get();
    let list = snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as object) }) as Student);
    if (list.length === 0 && assignment.className) {
      snap = await db
        .collection(STUDENTS)
        .where('branchId', '==', assignment.branchId)
        .where('className', '==', assignment.className)
        .get();
      list = snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as object) }) as Student);
    }
    return list.filter((student) => {
      if (student.status && student.status !== 'Active') return false;
      if (!sectionMatches(assignment.sections, student.section)) return false;
      if (assignment.targetStudentIds && assignment.targetStudentIds.length > 0) {
        return assignment.targetStudentIds.includes(student.id);
      }
      return true;
    });
  } catch {
    return [];
  }
}

/** Maps student records to portal user accounts (uid link or verified e-mail). */
async function resolveStudentUserIds(db: Db, students: Student[]): Promise<string[]> {
  const uids = new Set<string>();
  students.forEach((student) => {
    if (student.userId) uids.add(student.userId);
  });

  const emails = Array.from(
    new Set(
      students
        .flatMap((student) => [student.fatherEmail, student.parentEmail])
        .map((value) => String(value || '').trim().toLowerCase())
        .filter(Boolean)
    )
  );

  for (let i = 0; i < emails.length; i += 30) {
    const batch = emails.slice(i, i + 30);
    try {
      const snap = await db.collection(USERS).where('email', 'in', batch).get();
      snap.docs.forEach((doc) => {
        const role = String((doc.data() as { role?: string }).role || '').toLowerCase();
        if (role === 'student' || role === 'parent' || role === 'user') uids.add(doc.id);
      });
    } catch {
      /* ignore unresolvable accounts */
    }
  }

  return Array.from(uids);
}

async function notifyStudentsForEvent(
  db: Db,
  assignment: NotifyTarget,
  event: Parameters<typeof buildAcademicNotification>[0],
  students?: Student[]
): Promise<number> {
  const targets = students || (await resolveClassStudents(db, assignment));
  if (targets.length === 0) return 0;
  const userIds = await resolveStudentUserIds(db, targets);
  const notification = buildAcademicNotification(event, {
    className: assignment.className,
    section: assignment.sections?.includes('all') ? 'all' : assignment.sections?.join(', '),
    subjectName: assignment.subjectName,
    chapterTitle: assignment.chapterTitle,
    workType: assignment.workType,
    title: assignment.title,
    deadline: assignment.deadline,
    teacherName: assignment.teacherName,
  });
  await Promise.all(userIds.map((uid) => pushNotification(db, uid, notification.title, notification.message, notification.type)));
  return userIds.length;
}

// ---------------------------------------------------------------------------
// DIGITAL DIARY SYNCHRONIZATION
// ---------------------------------------------------------------------------

/** Deterministic diary id per assignment — guarantees a single diary task, never duplicates. */
function diaryIdForAssignment(assignmentId: string): string {
  return `diary_a_${assignmentId}`;
}

function diaryStatusForAssignment(status: AcademicAssignmentStatus): DigitalDiaryEntry['status'] {
  if (status === 'draft' || status === 'cancelled') return 'draft';
  return 'published';
}

/**
 * Creates or refreshes the Digital Diary line item that mirrors a chapter
 * assignment. Students/parents read the same `digital_diary_entries` collection,
 * so the chapter workspace and the diary can never drift apart.
 */
async function upsertDiaryForAssignment(db: Db, assignment: ChapterAssignment): Promise<string> {
  const id = diaryIdForAssignment(assignment.id);
  const ref = db.collection(DIARY).doc(id);
  const existing = await ref.get();
  const now = new Date().toISOString();
  const workMeta = ACADEMIC_WORK_TYPE_META[assignment.workType];

  const payload: DigitalDiaryEntry = {
    id,
    branchId: assignment.branchId,
    branchName: assignment.branchName,
    date: existing.exists ? ((existing.data() as DigitalDiaryEntry).date ?? now.slice(0, 10)) : now.slice(0, 10),
    class: assignment.className,
    section: assignment.sections?.includes('all') ? 'All' : assignment.sections?.join(', ') || 'All',
    subject: assignment.subjectName,
    teacherId: assignment.teacherId,
    teacherName: assignment.teacherName,
    topicCovered: assignment.chapterTitle
      ? `${assignment.chapterNumber ? `Chapter ${assignment.chapterNumber}: ` : ''}${assignment.chapterTitle}`
      : assignment.subjectName,
    homeworkAssigned: `${workMeta?.label || 'Task'}: ${assignment.title}${assignment.instructions ? `\n${assignment.instructions}` : ''}`,
    submissionDeadline: assignment.deadline,
    remarks: assignment.feedback || undefined,
    status: diaryStatusForAssignment(assignment.status),
    activityType: assignment.workType,
    linkType: 'chapter_assignment',
    chapterId: assignment.chapterId,
    chapterTitle: assignment.chapterTitle,
    chapterNumber: assignment.chapterNumber,
    assignmentId: assignment.id,
    assignmentStatus: assignment.status,
    submissionStats: assignment.submissionSummary,
    createdAt: existing.exists ? ((existing.data() as DigitalDiaryEntry).createdAt ?? now) : now,
    updatedAt: now,
  };

  await ref.set(payload, { merge: true });
  return id;
}

/** Keeps the mirrored diary status/stats current after status changes or reviews. */
async function syncDiaryForAssignment(db: Db, assignmentId: string): Promise<void> {
  try {
    const assignmentSnap = await db.collection(ASSIGNMENTS).doc(assignmentId).get();
    if (!assignmentSnap.exists) return;
    const assignment = { id: assignmentSnap.id, ...(assignmentSnap.data() as object) } as ChapterAssignment;
    if (assignment.diaryEntryId || assignment.workType) {
      await upsertDiaryForAssignment(db, assignment);
    }
  } catch {
    /* keep the workflow responsive even if diary sync hiccups */
  }
}

/** Recomputes submission roll-ups on the assignment + its diary twin. */
async function recomputeSubmissionSummary(db: Db, assignmentId: string): Promise<void> {
  try {
    const assignmentSnap = await db.collection(ASSIGNMENTS).doc(assignmentId).get();
    if (!assignmentSnap.exists) return;
    const assignment = { id: assignmentSnap.id, ...(assignmentSnap.data() as object) } as ChapterAssignment;

    const submissionsSnap = await db.collection(SUBMISSIONS).where('assignmentId', '==', assignmentId).get();
    const submissions = submissionsSnap.docs.map((doc) => doc.data() as ChapterSubmission);

    const students = await resolveClassStudents(db, assignment);
    const total = Math.max(students.length, submissions.length, assignment.submissionSummary?.total || 0);
    const summary = computeSubmissionStats(submissions, total, assignment);

    await db.collection(ASSIGNMENTS).doc(assignmentId).set(
      { submissionSummary: summary, updatedAt: new Date().toISOString() },
      { merge: true }
    );

    const diaryRef = db.collection(DIARY).doc(diaryIdForAssignment(assignmentId));
    const diarySnap = await diaryRef.get();
    if (diarySnap.exists) {
      await diaryRef.set({ submissionStats: summary, assignmentStatus: assignment.status }, { merge: true });
    }
  } catch {
    /* summary sync is best-effort */
  }
}

// ---------------------------------------------------------------------------
// GET — role-scoped reads (management / staff / self-service student)
// ---------------------------------------------------------------------------

const byCreatedAtDesc = (a: { createdAt?: string }, b: { createdAt?: string }) =>
  String(b.createdAt || '').localeCompare(String(a.createdAt || ''));

async function loadAssignmentsByIds(db: Db, ids: string[]): Promise<Map<string, ChapterAssignment>> {
  const map = new Map<string, ChapterAssignment>();
  const unique = Array.from(new Set(ids.filter(Boolean)));
  for (let i = 0; i < unique.length; i += 30) {
    const batch = unique.slice(i, i + 30);
    try {
      const snap = await db.collection(ASSIGNMENTS).where('__name__', 'in', batch).get();
      snap.docs.forEach((doc) => map.set(doc.id, { id: doc.id, ...(doc.data() as object) } as ChapterAssignment));
    } catch {
      /* skip unavailable batches */
    }
  }
  return map;
}

export async function GET(request: Request) {
  try {
    const principal = await getRequestPrincipal(request);
    if (principal && (principal.isAdmin || resolvePortalId(principal.role, principal.profile?.role) === 'auditor')) {
      return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
    }
    if (!principal) return err('Unauthorized: Authentication required', 401);

    const db = getAdminDb();
    if (!db) return err('Database service unavailable', 503);

    const { searchParams } = new URL(request.url);
    const moduleName = searchParams.get('module');
    const branchParam = searchParams.get('branchId') || '';
    const studentId = searchParams.get('studentId') || '';
    const chapterId = searchParams.get('chapterId') || '';
    const classNameParam = searchParams.get('className') || '';
    const subjectParam = searchParams.get('subject') || '';
    const assignmentId = searchParams.get('assignmentId') || '';

    if (!moduleName) return err('Module parameter is required');

    // Self-service accounts must always present a verifiable student record.
    let student: Student | null = null;
    if (studentId) {
      student = await verifyLinkedStudent(db, principal, studentId);
      if (!student) return err('You are not authorized to access this academic record.', 403);
    } else if (principal.isSelfService) {
      return err('Student selection is required.', 400);
    }

    const branchForManagement = branchParam && branchParam !== 'ALL'
      ? branchParam
      : principal.isSuperAdmin
        ? undefined
        : principal.branchId;

    if (moduleName === 'chapters') {
      let query: FirebaseFirestore.Query = db.collection(CHAPTERS);
      if (principal.isManagement) {
        if (branchForManagement) query = query.where('branchId', '==', branchForManagement);
      } else if (principal.isStaff) {
        if (principal.branchId) query = query.where('branchId', '==', principal.branchId);
      } else {
        if (!student?.branchId) return ok({ records: [] });
        query = query.where('branchId', '==', student.branchId);
      }
      const snap = await query.get();
      const records = snap.docs
        .map((doc) => ({ id: doc.id, ...(doc.data() as object) }) as AcademicChapter)
        .filter((chapter) => {
          if (chapterId && chapter.id !== chapterId) return false;
          if (classNameParam && !classLabelsMatch(chapter.className, classNameParam)) return false;
          if (subjectParam && !(chapter.subjectName || '').toLowerCase().includes(subjectParam.toLowerCase())) return false;
          return true;
        })
        .sort((a, b) => (a.chapterNumber || 0) - (b.chapterNumber || 0));
      return ok({ records });
    }

    if (moduleName === 'diary') {
      let query: FirebaseFirestore.Query = db.collection(DIARY);
      if (principal.isSelfService) {
        if (!student?.branchId) return ok({ records: [] });
        query = query.where('branchId', '==', student.branchId);
      } else if (principal.isStaff) {
        query = query.where('teacherId', '==', principal.uid);
      } else if (branchForManagement) {
        query = query.where('branchId', '==', branchForManagement);
      }
      const snap = await query.get();
      let records = snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as object) }) as DigitalDiaryEntry);

      if (principal.isSelfService && student) {
        const studentClass = student.className || student.classId;
        records = records.filter((entry) => {
          if (String(entry.status || '').toLowerCase() !== 'published') return false;
          if (!classLabelsMatch(entry.class || entry.className || entry.classId, studentClass)) return false;
          const entrySection = String(entry.section || '').trim().toLowerCase();
          const studentSection = String(student.section || '').trim().toLowerCase();
          if (entrySection && entrySection !== 'all' && studentSection && entrySection !== studentSection) return false;
          if (chapterId && entry.chapterId !== chapterId) return false;
          return true;
        });
      } else {
        records = records.filter((entry) => {
          if (chapterId && entry.chapterId !== chapterId) return false;
          if (classNameParam && !classLabelsMatch(entry.class || entry.className, classNameParam)) return false;
          if (subjectParam && entry.subject !== subjectParam) return false;
          return true;
        });
      }

      records.sort((a, b) => {
        const dateDiff = String(b.date || '').localeCompare(String(a.date || ''));
        return dateDiff !== 0 ? dateDiff : String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      });

      // Attach mirrored assignment status + submission roll-up for staff/management.
      if (!principal.isSelfService) {
        const linked = await loadAssignmentsByIds(db, records.map((entry) => entry.assignmentId || ''));
        records = records.map((entry) => {
          const assignment = entry.assignmentId ? linked.get(entry.assignmentId) : undefined;
          if (!assignment) return entry;
          return {
            ...entry,
            assignmentStatus: assignment.status,
            submissionStats: assignment.submissionSummary || entry.submissionStats,
            chapterTitle: entry.chapterTitle || assignment.chapterTitle,
            chapterId: entry.chapterId || assignment.chapterId,
          };
        });
      }

      return ok({ records, count: records.length });
    }

    if (moduleName === 'materials') {
      let query: FirebaseFirestore.Query = db.collection(MATERIALS);
      if (principal.isSelfService) {
        if (!student?.branchId) return ok({ records: [] });
        query = query.where('branchId', '==', student.branchId).where('status', '==', 'published');
      } else if (principal.isStaff) {
        if (principal.branchId) query = query.where('branchId', '==', principal.branchId);
        else query = query.where('teacherId', '==', principal.uid);
      } else if (branchForManagement) {
        query = query.where('branchId', '==', branchForManagement);
      }
      const snap = await query.get();
      const records = snap.docs
        .map((doc) => ({ id: doc.id, ...(doc.data() as object) }) as ChapterMaterial)
        .filter((material) => {
          if (chapterId && material.chapterId !== chapterId) return false;
          if (classNameParam && !classLabelsMatch(material.className, classNameParam)) return false;
          if (subjectParam && material.subjectName !== subjectParam) return false;
          if (principal.isSelfService && student) {
            if (!classLabelsMatch(material.className, student.className || student.classId)) return false;
            const materialSection = String(material.section || '').trim().toLowerCase();
            const studentSection = String(student.section || '').trim().toLowerCase();
            if (materialSection && materialSection !== 'all' && studentSection && materialSection !== studentSection) return false;
          }
          return true;
        })
        .sort(byCreatedAtDesc);
      return ok({ records, count: records.length });
    }

    if (moduleName === 'assignments') {
      let query: FirebaseFirestore.Query = db.collection(ASSIGNMENTS);
      if (principal.isSelfService) {
        if (!student?.branchId) return ok({ records: [] });
        query = query.where('branchId', '==', student.branchId);
      } else if (principal.isStaff) {
        if (principal.branchId) query = query.where('branchId', '==', principal.branchId);
        else query = query.where('teacherId', '==', principal.uid);
      } else if (branchForManagement) {
        query = query.where('branchId', '==', branchForManagement);
      }
      const snap = await query.get();
      const records = snap.docs
        .map((doc) => ({ id: doc.id, ...(doc.data() as object) }) as ChapterAssignment)
        .filter((assignment) => {
          if (chapterId && assignment.chapterId !== chapterId) return false;
          if (classNameParam && !classLabelsMatch(assignment.className, classNameParam)) return false;
          if (subjectParam && assignment.subjectName !== subjectParam) return false;
          if (principal.isSelfService && student) {
            if (assignment.status === 'draft' || assignment.status === 'cancelled') return false;
            if (!classLabelsMatch(assignment.className, student.className || student.classId)) return false;
            if (!sectionMatches(assignment.sections, student.section)) return false;
          }
          return true;
        })
        .sort(byCreatedAtDesc);
      return ok({ records, count: records.length });
    }

    if (moduleName === 'submissions') {
      if (principal.isSelfService) {
        if (!student) return err('Student selection is required.', 400);
        const snap = await db.collection(SUBMISSIONS).where('studentId', '==', student.id).get();
        const records = snap.docs
          .map((doc) => ({ id: doc.id, ...(doc.data() as object) }) as ChapterSubmission)
          .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
        return ok({ records, count: records.length });
      }

      if (assignmentId) {
        const assignmentSnap = await db.collection(ASSIGNMENTS).doc(assignmentId).get();
        if (!assignmentSnap.exists) return err('Assignment not found.', 404);
        const assignment = { id: assignmentSnap.id, ...(assignmentSnap.data() as object) } as ChapterAssignment;
        const allowed =
          principal.isSuperAdmin ||
          (principal.isManagement && (!principal.branchId || principal.branchId === assignment.branchId)) ||
          (principal.isStaff && (assignment.teacherId === principal.uid || staffBranchMatches(principal, assignment.branchId)));
        if (!allowed) return err('You are not authorized to review this assignment.', 403);
        const snap = await db.collection(SUBMISSIONS).where('assignmentId', '==', assignmentId).get();
        const records = snap.docs
          .map((doc) => ({ id: doc.id, ...(doc.data() as object) }) as ChapterSubmission)
          .sort((a, b) => String(a.studentName || '').localeCompare(String(b.studentName || '')));
        return ok({ records, count: records.length, assignment });
      }

      if (!principal.isManagement) {
        return err('Assignment ID is required to list submissions.');
      }
      let query: FirebaseFirestore.Query = db.collection(SUBMISSIONS);
      if (branchForManagement) query = query.where('branchId', '==', branchForManagement);
      const snap = await query.get();
      const records = snap.docs
        .map((doc) => ({ id: doc.id, ...(doc.data() as object) }) as ChapterSubmission)
        .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
      return ok({ records, count: records.length });
    }

    return err(`Invalid module name: ${moduleName}`);
  } catch (error: unknown) {
    return err((error instanceof Error ? error.message : String(error)) || 'Unexpected error', 500);
  }
}

// ---------------------------------------------------------------------------
// POST — writes with role + branch enforcement and automatic diary sync
// ---------------------------------------------------------------------------

function canManageDiaryEntry(principal: RequestPrincipal, entry: DigitalDiaryEntry): boolean {
  if (principal.isManagement) {
    return principal.isSuperAdmin || !principal.branchId || !entry.branchId || principal.branchId === entry.branchId;
  }
  if (principal.isStaff) {
    return entry.teacherId === principal.uid || staffBranchMatches(principal, entry.branchId);
  }
  return false;
}

type VerifiedFileRef = { id: string; name: string; mimeType: string; sizeBytes: number; previewable?: boolean };

/** Confirms every attached file exists and may be linked by this principal. */
async function verifyFileRefs(
  db: Db,
  principal: RequestPrincipal,
  files: unknown
): Promise<{ ok: boolean; error?: string; refs: VerifiedFileRef[] }> {
  const list = toArray(files as { id: string }[]);
  const refs: VerifiedFileRef[] = [];
  for (const candidate of list) {
    if (!isAcademicFileRef(candidate)) return { ok: false, error: 'One of the uploaded files is invalid.', refs };
    try {
      const snap = await db.collection('academic_files').doc(candidate.id).get();
      if (!snap.exists) return { ok: false, error: `File "${candidate.name}" was not found. Please re-upload it.`, refs };
      const meta = snap.data() as { branchId?: string; createdByUid?: string; audience?: string; studentId?: string };
      const ownerOk =
        principal.isSuperAdmin ||
        meta.createdByUid === principal.uid ||
        (!principal.isSelfService && staffBranchMatches(principal, meta.branchId)) ||
        // A student may always link files they just uploaded for their own hand-in.
        (principal.isSelfService && meta.audience === 'submission' && meta.createdByUid === principal.uid);
      if (!ownerOk) return { ok: false, error: `You are not authorized to attach "${candidate.name}".`, refs };
      refs.push({
        id: candidate.id,
        name: candidate.name,
        mimeType: candidate.mimeType,
        sizeBytes: Number(candidate.sizeBytes || 0),
        previewable: candidate.previewable,
      });
    } catch {
      return { ok: false, error: `File "${candidate.name}" could not be verified.`, refs };
    }
  }
  return { ok: true, refs };
}

export async function POST(request: Request) {
  try {
    const principal = await getRequestPrincipal(request);
    if (principal && (principal.isAdmin || resolvePortalId(principal.role, principal.profile?.role) === 'auditor')) {
      return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
    }
    if (!principal) return err('Unauthorized: Authentication required', 401);

    const db = getAdminDb();
    if (!db) return err('Database service unavailable', 503);

    const body = await request.json();
    const moduleName = String(body.module || '');
    const action = String(body.action || 'save');
    const now = new Date().toISOString();
    const recordIdInput = String(body.recordId || '');
    const recordData = (body.recordData || {}) as Record<string, any>;

    if (!moduleName) return err('Module parameter is required');

    // ------------------------------ chapters ------------------------------
    if (moduleName === 'chapters') {
      const denied = requireCollaborator(principal);
      if (denied) return err(denied, 403);

      if (action === 'delete') {
        if (!recordIdInput) return err('Record ID required');
        const snap = await db.collection(CHAPTERS).doc(recordIdInput).get();
        if (snap.exists) {
          const existing = snap.data() as { branchId?: string };
          if (principal.isStaff && !staffBranchMatches(principal, existing.branchId)) {
            return err('You are not authorized for this branch.', 403);
          }
          await db.collection(CHAPTERS).doc(recordIdInput).delete();
          await writeAudit(db, principal, 'ACADEMIC_CHAPTER_DELETED', recordIdInput, 'chapters', existing.branchId || '');
        }
        return ok({ message: 'Chapter deleted.' });
      }

      const chapterId = recordIdInput || String(recordData.id || `ch_${Date.now()}`);
      const branchId = String(recordData.branchId || principal.branchId || 'main_branch');
      if (principal.isStaff && !staffBranchMatches(principal, branchId)) {
        return err('You are not authorized for this branch.', 403);
      }
      const finalData = {
        ...recordData,
        id: chapterId,
        branchId,
        createdAt: String(recordData.createdAt || now),
        createdBy: String(recordData.createdBy || principal.authEmail || principal.uid),
        updatedAt: now,
        updatedBy: principal.authEmail || principal.profile.email || principal.uid,
      };
      await db.collection(CHAPTERS).doc(chapterId).set(finalData, { merge: true });
      await writeAudit(db, principal, 'ACADEMIC_CHAPTER_SAVED', chapterId, 'chapters', branchId);
      return ok({ record: finalData });
    }

    // -------------------------------- diary --------------------------------
    if (moduleName === 'diary') {
      if (principal.isSelfService) return err('Only teachers and managers can post diary entries.', 403);

      if (action === 'delete') {
        if (!recordIdInput) return err('Record ID required');
        const snap = await db.collection(DIARY).doc(recordIdInput).get();
        if (!snap.exists) return ok({ message: 'Diary entry already removed.' });
        const entry = { id: snap.id, ...(snap.data() as object) } as DigitalDiaryEntry;
        if (!canManageDiaryEntry(principal, entry)) return err('You are not authorized to delete this entry.', 403);

        await db.collection(DIARY).doc(recordIdInput).delete();

        // Deleting a chapter-driven diary line also removes the linked task so the
        // workspace and the diary can never hold duplicate or orphan tasks.
        if (entry.assignmentId) {
          await db.collection(ASSIGNMENTS).doc(entry.assignmentId).delete().catch(() => undefined);
          try {
            const submissions = await db.collection(SUBMISSIONS).where('assignmentId', '==', entry.assignmentId).get();
            const batch = db.batch();
            submissions.docs.forEach((doc) => batch.delete(doc.ref));
            await batch.commit();
          } catch {
            /* submissions cleanup is best-effort */
          }
        }

        await writeAudit(db, principal, 'ACADEMIC_DIARY_DELETED', recordIdInput, 'diary', entry.branchId || '');
        return ok({ message: 'Diary entry removed.' });
      }

      // save / update
      if (!recordData.topicCovered || !recordData.homeworkAssigned) {
        return err('Topic covered and homework assigned are required.');
      }
      const entryId = recordIdInput || String(recordData.id || `diary_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
      const existingSnap = await db.collection(DIARY).doc(entryId).get();
      const existing = existingSnap.exists ? ({ id: entryId, ...(existingSnap.data() as object) } as DigitalDiaryEntry) : null;
      if (existing) {
        if (!canManageDiaryEntry(principal, existing)) return err('You are not authorized to edit this entry.', 403);
        if (existing.assignmentId) {
          return err('This diary task is published from the Chapter Workspace. Edit it there so both views stay in sync.', 409);
        }
      }

      const branchId = String(recordData.branchId || existing?.branchId || principal.branchId || 'main_branch');
      if (principal.isStaff && !staffBranchMatches(principal, branchId)) {
        return err('You are not authorized for this branch.', 403);
      }

      const teacherId = principal.isStaff ? principal.uid : String(recordData.teacherId || existing?.teacherId || principal.uid);
      const teacherName = String(
        recordData.teacherName ||
          existing?.teacherName ||
          principal.profile.displayName ||
          principal.profile.name ||
          principal.authEmail ||
          'Faculty Member'
      );

      const finalEntry: DigitalDiaryEntry = {
        id: entryId,
        branchId,
        branchName: String(recordData.branchName || existing?.branchName || principal.profile.branchName || ''),
        date: String(recordData.date || existing?.date || now.slice(0, 10)),
        class: String(recordData.class || existing?.class || ''),
        className: recordData.className || existing?.className,
        classId: recordData.classId || existing?.classId,
        section: String(recordData.section || existing?.section || 'A'),
        subject: String(recordData.subject || existing?.subject || 'General'),
        teacherId,
        teacherName,
        topicCovered: String(recordData.topicCovered),
        homeworkAssigned: String(recordData.homeworkAssigned),
        submissionDeadline: recordData.submissionDeadline || existing?.submissionDeadline,
        remarks: recordData.remarks || existing?.remarks,
        status: (recordData.status || existing?.status || 'published') as DigitalDiaryEntry['status'],
        activityType: (recordData.activityType || existing?.activityType || 'homework') as DigitalDiaryEntry['activityType'],
        linkType: existing?.assignmentId ? 'chapter_assignment' : (recordData.linkType || existing?.linkType || 'manual'),
        chapterId: recordData.chapterId ?? existing?.chapterId,
        chapterTitle: recordData.chapterTitle ?? existing?.chapterTitle,
        chapterNumber: recordData.chapterNumber ?? existing?.chapterNumber,
        assignmentId: existing?.assignmentId,
        materialId: existing?.materialId,
        assignmentStatus: existing?.assignmentStatus,
        submissionStats: existing?.submissionStats,
        createdAt: String(existing?.createdAt || now),
        updatedAt: now,
      };

      await db.collection(DIARY).doc(entryId).set(finalEntry, { merge: false });
      await writeAudit(db, principal, existing ? 'ACADEMIC_DIARY_UPDATED' : 'ACADEMIC_DIARY_CREATED', entryId, 'diary', branchId);
      return ok({ record: finalEntry });
    }

    // ------------------------------- materials ------------------------------
    if (moduleName === 'materials') {
      const denied = requireCollaborator(principal);
      if (denied) return err(denied, 403);

      if (action === 'delete') {
        if (!recordIdInput) return err('Record ID required');
        const snap = await db.collection(MATERIALS).doc(recordIdInput).get();
        if (snap.exists) {
          const existing = snap.data() as ChapterMaterial;
          const allowed =
            principal.isSuperAdmin ||
            (principal.isManagement && (!principal.branchId || principal.branchId === existing.branchId)) ||
            (principal.isStaff && (existing.teacherId === principal.uid || staffBranchMatches(principal, existing.branchId)));
          if (!allowed) return err('You are not authorized to delete this material.', 403);
          await db.collection(MATERIALS).doc(recordIdInput).delete();
          await writeAudit(db, principal, 'ACADEMIC_MATERIAL_DELETED', recordIdInput, 'materials', existing.branchId || '');
        }
        return ok({ message: 'Chapter material deleted.' });
      }

      // save / update
      if (!recordData.title || !recordData.chapterId || !recordData.className || !recordData.subjectName) {
        return err('Class, subject, chapter and title are required for chapter material.');
      }
      const fileCheck = await verifyFileRefs(db, principal, recordData.files);
      if (!fileCheck.ok) return err(fileCheck.error || 'Invalid files.');
      if (fileCheck.refs.length === 0) return err('Upload at least one JPG, PNG or PDF file.');

      const materialId = recordIdInput || String(recordData.id || `mat_${Date.now()}`);
      const existingSnap = await db.collection(MATERIALS).doc(materialId).get();
      const existing = existingSnap.exists ? ({ id: materialId, ...(existingSnap.data() as object) } as ChapterMaterial) : null;
      if (existing) {
        const allowed =
          principal.isSuperAdmin ||
          (principal.isManagement && (!principal.branchId || principal.branchId === existing.branchId)) ||
          (principal.isStaff && (existing.teacherId === principal.uid || staffBranchMatches(principal, existing.branchId)));
        if (!allowed) return err('You are not authorized to edit this material.', 403);
      }

      const branchId = String(recordData.branchId || existing?.branchId || principal.branchId || 'main_branch');
      if (principal.isStaff && !staffBranchMatches(principal, branchId)) {
        return err('You are not authorized for this branch.', 403);
      }

      const status: ChapterMaterial['status'] =
        recordData.status === 'draft' || recordData.status === 'archived' || recordData.status === 'published'
          ? recordData.status
          : 'published';
      const wasPublished = existing?.status === 'published';

      const finalMaterial: ChapterMaterial = {
        id: materialId,
        branchId,
        branchName: String(recordData.branchName || existing?.branchName || principal.profile.branchName || ''),
        classId: String(recordData.classId || existing?.classId || ''),
        className: String(recordData.className),
        section: recordData.section ?? existing?.section,
        subjectId: recordData.subjectId ?? existing?.subjectId,
        subjectName: String(recordData.subjectName),
        chapterId: String(recordData.chapterId),
        chapterTitle: recordData.chapterTitle ?? existing?.chapterTitle,
        chapterNumber: recordData.chapterNumber ?? existing?.chapterNumber,
        kind: (['notebook', 'bookwork', 'worksheet', 'reference', 'other'].includes(recordData.kind)
          ? recordData.kind
          : 'other') as ChapterMaterial['kind'],
        title: String(recordData.title),
        instructions: recordData.instructions ?? existing?.instructions,
        dueDate: recordData.dueDate ?? existing?.dueDate,
        files: fileCheck.refs,
        status,
        teacherId: principal.isStaff ? principal.uid : String(recordData.teacherId || existing?.teacherId || principal.uid),
        teacherName: String(
          recordData.teacherName ||
            existing?.teacherName ||
            principal.profile.displayName ||
            principal.profile.name ||
            principal.authEmail ||
            'Faculty Member'
        ),
        academicYear: recordData.academicYear ?? existing?.academicYear,
        createdAt: String(existing?.createdAt || now),
        updatedAt: now,
        publishedAt: status === 'published' ? String(existing?.publishedAt || now) : existing?.publishedAt,
      };

      await db.collection(MATERIALS).doc(materialId).set(finalMaterial, { merge: false });
      await writeAudit(db, principal, existing ? 'ACADEMIC_MATERIAL_UPDATED' : 'ACADEMIC_MATERIAL_CREATED', materialId, 'materials', branchId);

      // Notify the class the first time a material is published.
      let notified = 0;
      if (status === 'published' && !wasPublished && recordData.notifyClass !== false) {
        notified = await notifyStudentsForEvent(
          db,
          {
            branchId: finalMaterial.branchId,
            classId: finalMaterial.classId,
            className: finalMaterial.className,
            sections: [finalMaterial.section || 'all'],
            subjectName: finalMaterial.subjectName,
            chapterTitle: finalMaterial.chapterTitle,
            title: finalMaterial.title,
            deadline: finalMaterial.dueDate,
            teacherName: finalMaterial.teacherName,
          },
          'material_published'
        );
      }

      return ok({ record: finalMaterial, notified });
    }

    // ------------------------------ assignments -----------------------------
    if (moduleName === 'assignments') {
      const denied = requireCollaborator(principal);
      if (denied) return err(denied, 403);

      const loadAssignment = async (id: string): Promise<ChapterAssignment | null> => {
        const snap = await db.collection(ASSIGNMENTS).doc(id).get();
        return snap.exists ? ({ id: snap.id, ...(snap.data() as object) } as ChapterAssignment) : null;
      };

      const canEditAssignment = (assignment: ChapterAssignment): boolean =>
        principal.isSuperAdmin ||
        (principal.isManagement && (!principal.branchId || principal.branchId === assignment.branchId)) ||
        (principal.isStaff && (assignment.teacherId === principal.uid || staffBranchMatches(principal, assignment.branchId)));

      // ---- delete (cascades the diary twin + submissions; no duplicate orphans) ----
      if (action === 'delete') {
        if (!recordIdInput) return err('Record ID required');
        const existing = await loadAssignment(recordIdInput);
        if (!existing) return ok({ message: 'Assignment already removed.' });
        if (!canEditAssignment(existing)) return err('You are not authorized for this assignment.', 403);

        await db.collection(ASSIGNMENTS).doc(recordIdInput).delete();
        await db.collection(DIARY).doc(diaryIdForAssignment(recordIdInput)).delete().catch(() => undefined);
        try {
          const submissions = await db.collection(SUBMISSIONS).where('assignmentId', '==', recordIdInput).get();
          const batch = db.batch();
          submissions.docs.forEach((doc) => batch.delete(doc.ref));
          await batch.commit();
        } catch {
          /* best-effort cleanup */
        }
        await writeAudit(db, principal, 'ACADEMIC_ASSIGNMENT_DELETED', recordIdInput, 'assignments', existing.branchId || '');
        return ok({ message: 'Assignment, diary task and submissions removed.' });
      }

      // ---- status transitions (draft -> published -> closed/completed ...) ----
      if (action === 'set_status') {
        if (!recordIdInput) return err('Record ID required');
        const target = String(body.status || '');
        if (!['draft', 'published', 'closed', 'completed', 'cancelled'].includes(target)) {
          return err('Invalid assignment status.');
        }
        const existing = await loadAssignment(recordIdInput);
        if (!existing) return err('Assignment not found.', 404);
        if (!canEditAssignment(existing)) return err('You are not authorized for this assignment.', 403);
        if (!canTransitionAssignmentStatus(existing.status, target as AcademicAssignmentStatus)) {
          return err(`Cannot move assignment from "${existing.status}" to "${target}".`);
        }

        const updated: ChapterAssignment = {
          ...existing,
          status: target as AcademicAssignmentStatus,
          updatedAt: now,
        };
        await db.collection(ASSIGNMENTS).doc(recordIdInput).set(updated, { merge: false });
        const diaryEntryId = await upsertDiaryForAssignment(db, updated);
        await db.collection(ASSIGNMENTS).doc(recordIdInput).set({ diaryEntryId }, { merge: true });
        await recomputeSubmissionSummary(db, recordIdInput);
        await writeAudit(db, principal, `ACADEMIC_ASSIGNMENT_${target.toUpperCase()}`, recordIdInput, 'assignments', existing.branchId);

        let notified = 0;
        if (target === 'published' && existing.status !== 'published') {
          notified = await notifyStudentsForEvent(db, updated, 'assignment_published');
        }
        return ok({ record: { ...updated, diaryEntryId }, notified });
      }

      // ---- assignment-level feedback (shown to students in the portal) ----
      if (action === 'feedback') {
        if (!recordIdInput) return err('Record ID required');
        const existing = await loadAssignment(recordIdInput);
        if (!existing) return err('Assignment not found.', 404);
        if (!canEditAssignment(existing)) return err('You are not authorized for this assignment.', 403);
        const feedback = String(recordData.feedback ?? body.feedback ?? '');
        const updated: ChapterAssignment = { ...existing, feedback, updatedAt: now };
        await db.collection(ASSIGNMENTS).doc(recordIdInput).set({ feedback, updatedAt: now }, { merge: true });
        await upsertDiaryForAssignment(db, updated);
        await writeAudit(db, principal, 'ACADEMIC_ASSIGNMENT_FEEDBACK', recordIdInput, 'assignments', existing.branchId);
        return ok({ record: updated });
      }

      // ---- create / update ----
      if (!recordData.title || !recordData.chapterId || !recordData.className || !recordData.subjectName) {
        return err('Class, subject, chapter and title are required to assign work.');
      }
      const workType = String(recordData.workType || 'homework') as ChapterAssignment['workType'];
      const workMeta = ACADEMIC_WORK_TYPE_META[workType];
      if (!workMeta) return err('Invalid work type.');
      if (workMeta.requiresDeadline && !recordData.deadline) {
        return err(`A deadline is required for ${workMeta.label}.`);
      }

      const fileCheck = await verifyFileRefs(db, principal, recordData.attachmentFiles);
      if (!fileCheck.ok) return err(fileCheck.error || 'Invalid reference files.');

      const assignmentId = recordIdInput || String(recordData.id || `as_${Date.now()}`);
      const existing = recordIdInput ? await loadAssignment(recordIdInput) : null;
      if (existing && !canEditAssignment(existing)) return err('You are not authorized to edit this assignment.', 403);

      const branchId = String(recordData.branchId || existing?.branchId || principal.branchId || 'main_branch');
      if (principal.isStaff && !staffBranchMatches(principal, branchId)) {
        return err('You are not authorized for this branch.', 403);
      }

      const sections = (Array.isArray(recordData.sections) && recordData.sections.length ? recordData.sections : ['all'])
        .map((value: unknown) => String(value || '').trim())
        .filter(Boolean);

      const status: ChapterAssignment['status'] = ['draft', 'published', 'closed', 'completed', 'cancelled'].includes(
        recordData.status
      )
        ? recordData.status
        : 'published';
      if (existing && !canTransitionAssignmentStatus(existing.status, status)) {
        return err(`Cannot move assignment from "${existing.status}" to "${status}".`);
      }

      const linkedMaterialIds = (Array.isArray(recordData.linkedMaterialIds) ? recordData.linkedMaterialIds : [])
        .map((value: unknown) => String(value || ''))
        .filter(Boolean);

      const diaryEntryId = diaryIdForAssignment(assignmentId);
      const finalAssignment: ChapterAssignment = {
        id: assignmentId,
        branchId,
        branchName: String(recordData.branchName || existing?.branchName || principal.profile.branchName || ''),
        classId: String(recordData.classId || existing?.classId || ''),
        className: String(recordData.className),
        sections,
        subjectId: recordData.subjectId ?? existing?.subjectId,
        subjectName: String(recordData.subjectName),
        chapterId: String(recordData.chapterId),
        chapterTitle: recordData.chapterTitle ?? existing?.chapterTitle,
        chapterNumber: recordData.chapterNumber ?? existing?.chapterNumber,
        workType,
        title: String(recordData.title),
        instructions: String(recordData.instructions ?? existing?.instructions ?? ''),
        deadline: recordData.deadline ?? existing?.deadline,
        maxMarks: recordData.maxMarks ? Number(recordData.maxMarks) : existing?.maxMarks,
        attachmentFiles: fileCheck.refs,
        linkedMaterialIds,
        status,
        teacherId: principal.isStaff ? principal.uid : String(recordData.teacherId || existing?.teacherId || principal.uid),
        teacherName: String(
          recordData.teacherName ||
            existing?.teacherName ||
            principal.profile.displayName ||
            principal.profile.name ||
            principal.authEmail ||
            'Faculty Member'
        ),
        feedback: recordData.feedback ?? existing?.feedback,
        diaryEntryId,
        targetStudentIds:
          Array.isArray(recordData.targetStudentIds) && recordData.targetStudentIds.length
            ? recordData.targetStudentIds.map((value: unknown) => String(value))
            : existing?.targetStudentIds,
        remindersSent: existing?.remindersSent,
        submissionSummary: existing?.submissionSummary,
        academicYear: recordData.academicYear ?? existing?.academicYear,
        createdAt: String(existing?.createdAt || now),
        updatedAt: now,
        createdBy: String(existing?.createdBy || principal.authEmail || principal.uid),
      };

      await db.collection(ASSIGNMENTS).doc(assignmentId).set(finalAssignment, { merge: false });
      await upsertDiaryForAssignment(db, finalAssignment);
      await recomputeSubmissionSummary(db, assignmentId);
      await writeAudit(
        db,
        principal,
        existing ? 'ACADEMIC_ASSIGNMENT_UPDATED' : 'ACADEMIC_ASSIGNMENT_CREATED',
        assignmentId,
        'assignments',
        branchId
      );

      let notified = 0;
      if (status === 'published' && existing?.status !== 'published') {
        notified = await notifyStudentsForEvent(db, finalAssignment, 'assignment_published');
      }

      return ok({ record: finalAssignment, notified, diaryEntryId });
    }

    // ------------------------------ submissions -----------------------------
    if (moduleName === 'submissions') {
      // ---- student hand-in / resubmission (self-service only) ----
      if (action === 'save' || action === 'submit') {
        if (!principal.isSelfService) {
          return err('Submissions must be made from the Student Portal account of the student.', 403);
        }
        const studentId = String(recordData.studentId || body.studentId || '');
        const assignmentId = String(recordData.assignmentId || body.assignmentId || '');
        if (!studentId || !assignmentId) return err('Student and assignment are required.');

        const student = await verifyLinkedStudent(db, principal, studentId);
        if (!student) return err('You are not authorized to submit for this student.', 403);

        const assignmentSnap = await db.collection(ASSIGNMENTS).doc(assignmentId).get();
        if (!assignmentSnap.exists) return err('Assignment not found.', 404);
        const assignment = { id: assignmentSnap.id, ...(assignmentSnap.data() as object) } as ChapterAssignment;

        if (assignment.status !== 'published') {
          return err('This task is no longer accepting submissions.');
        }
        if (assignment.branchId && student.branchId && assignment.branchId !== student.branchId) {
          return err('This task is not assigned to your class.', 403);
        }
        if (!classLabelsMatch(assignment.className, student.className || student.classId)) {
          return err('This task is not assigned to your class.', 403);
        }
        if (!sectionMatches(assignment.sections, student.section)) {
          return err('This task is not assigned to your section.', 403);
        }
        if (assignment.targetStudentIds?.length && !assignment.targetStudentIds.includes(student.id)) {
          return err('This task is not assigned to you.', 403);
        }

        const fileCheck = await verifyFileRefs(db, principal, recordData.files);
        if (!fileCheck.ok) return err(fileCheck.error || 'Invalid files.');
        const answerText = String(recordData.answerText ?? '').trim();
        if (!answerText && fileCheck.refs.length === 0) {
          return err('Provide written answers or attach at least one photo/PDF of your work.');
        }

        const submissionId = `${assignmentId}__${student.id}`;
        const existingSnap = await db.collection(SUBMISSIONS).doc(submissionId).get();
        const existing = existingSnap.exists
          ? ({ id: submissionId, ...(existingSnap.data() as object) } as ChapterSubmission)
          : null;
        const attempt = existing ? Number(existing.attempt || 1) + 1 : 1;
        const submittedAt = new Date().toISOString();

        const submission: ChapterSubmission = {
          id: submissionId,
          assignmentId,
          branchId: assignment.branchId,
          classId: assignment.classId,
          className: assignment.className,
          section: student.section,
          subjectName: assignment.subjectName,
          chapterId: assignment.chapterId,
          chapterTitle: assignment.chapterTitle,
          workType: assignment.workType,
          assignmentTitle: assignment.title,
          deadline: assignment.deadline,
          studentId: student.id,
          studentName: student.name,
          admissionNo: student.admissionNo,
          answerText: answerText || existing?.answerText || '',
          files: fileCheck.refs,
          attempt,
          submittedAt,
          isLate: isDeadlinePassed(assignment.deadline),
          status: existing ? 'resubmitted' : 'submitted',
          // A fresh attempt clears previous marks; the correction request stays as history.
          marks: undefined,
          remarks: undefined,
          reviewedBy: undefined,
          reviewedByName: undefined,
          reviewedAt: undefined,
          correctionRequest: existing?.correctionRequest,
          correctionsRequestedAt: existing?.correctionsRequestedAt,
          createdAt: String(existing?.createdAt || submittedAt),
          updatedAt: submittedAt,
        };

        await db.collection(SUBMISSIONS).doc(submissionId).set(submission, { merge: false });
        await recomputeSubmissionSummary(db, assignmentId);
        await writeAudit(db, principal, 'ACADEMIC_SUBMISSION_RECEIVED', submissionId, 'submissions', assignment.branchId);

        const notification = buildAcademicNotification('submission_received', {
          className: assignment.className,
          section: assignment.sections?.includes('all') ? 'all' : assignment.sections?.join(', '),
          subjectName: assignment.subjectName,
          chapterTitle: assignment.chapterTitle,
          workType: assignment.workType,
          title: assignment.title,
          deadline: assignment.deadline,
          studentName: student.name,
          attempt,
        });
        await pushNotification(db, assignment.teacherId, notification.title, notification.message, notification.type);

        return ok({ record: submission, resubmission: !!existing });
      }

      // ---- teacher / manager review (marks, remarks, corrections, completion) ----
      if (action === 'review') {
        const submissionId = String(recordIdInput || recordData.id || '');
        if (!submissionId) return err('Submission ID required.');
        const decision = String(body.decision || '');
        const targetByDecision: Record<string, AcademicSubmissionStatus> = {
          start_review: 'under_review',
          request_changes: 'changes_requested',
          approve: 'reviewed',
          complete: 'completed',
        };
        const targetStatus = targetByDecision[decision];
        if (!targetStatus) return err('Invalid review decision.');

        const submissionSnap = await db.collection(SUBMISSIONS).doc(submissionId).get();
        if (!submissionSnap.exists) return err('Submission not found.', 404);
        const submission = { id: submissionId, ...(submissionSnap.data() as object) } as ChapterSubmission;

        const assignmentSnap = await db.collection(ASSIGNMENTS).doc(submission.assignmentId).get();
        if (!assignmentSnap.exists) return err('Linked assignment not found.', 404);
        const assignment = { id: assignmentSnap.id, ...(assignmentSnap.data() as object) } as ChapterAssignment;

        const allowed =
          principal.isSuperAdmin ||
          (principal.isManagement && (!principal.branchId || principal.branchId === assignment.branchId)) ||
          (principal.isStaff && (assignment.teacherId === principal.uid || staffBranchMatches(principal, assignment.branchId)));
        if (!allowed) return err('You are not authorized to review this submission.', 403);

        if (!canTransitionSubmissionStatus(submission.status, targetStatus)) {
          return err(`Cannot move submission from "${submission.status}" to "${targetStatus}".`);
        }

        const remarksRaw = body.remarks ?? recordData.remarks;
        const remarks = remarksRaw === undefined || remarksRaw === null ? submission.remarks || '' : String(remarksRaw);
        const marksRaw = body.marks ?? recordData.marks;
        const marks = marksRaw === '' || marksRaw === undefined || marksRaw === null ? undefined : Number(marksRaw);
        if (marks !== undefined && (Number.isNaN(marks) || marks < 0)) return err('Marks must be a positive number.');
        if (assignment.maxMarks && marks !== undefined && marks > assignment.maxMarks) {
          return err(`Marks cannot exceed ${assignment.maxMarks}.`);
        }

        const reviewedAt = new Date().toISOString();
        const updated: ChapterSubmission = {
          ...submission,
          status: targetStatus,
          updatedAt: reviewedAt,
          remarks: decision === 'request_changes' ? remarks : remarks || submission.remarks,
          correctionRequest: decision === 'request_changes' ? remarks || submission.correctionRequest : submission.correctionRequest,
          correctionsRequestedAt: decision === 'request_changes' ? reviewedAt : submission.correctionsRequestedAt,
          ...(marks !== undefined ? { marks } : {}),
          ...(decision !== 'request_changes'
            ? {
                reviewedBy: principal.uid,
                reviewedByName:
                  principal.profile.displayName || principal.profile.name || principal.authEmail || 'Faculty Member',
                reviewedAt,
              }
            : {}),
        };

        await db.collection(SUBMISSIONS).doc(submissionId).set(updated, { merge: false });
        await recomputeSubmissionSummary(db, submission.assignmentId);
        await writeAudit(db, principal, `ACADEMIC_SUBMISSION_${targetStatus.toUpperCase()}`, submissionId, 'submissions', assignment.branchId);

        const event =
          decision === 'request_changes'
            ? ('corrections_requested' as const)
            : decision === 'complete'
              ? ('work_completed' as const)
              : ('work_reviewed' as const);
        const notification = buildAcademicNotification(event, {
          className: assignment.className,
          section: assignment.sections?.includes('all') ? 'all' : assignment.sections?.join(', '),
          subjectName: assignment.subjectName,
          chapterTitle: assignment.chapterTitle,
          workType: assignment.workType,
          title: assignment.title,
          deadline: assignment.deadline,
          teacherName: updated.reviewedByName || assignment.teacherName,
          studentName: submission.studentName,
          marks: updated.marks,
          maxMarks: assignment.maxMarks,
          remarks: decision === 'request_changes' ? remarks : updated.remarks,
          attempt: submission.attempt,
        });
        await notifyStudentUser(db, submission.studentId, notification);

        return ok({ record: updated });
      }

      return err('Invalid submission action.');
    }

    // ------------------------------- reminders ------------------------------
    if (moduleName === 'reminders') {
      const denied = requireCollaborator(principal);
      if (denied) return err(denied, 403);

      const kind: 'due_soon' | 'overdue' = body.reminderType === 'overdue' ? 'overdue' : 'due_soon';
      let query: FirebaseFirestore.Query = db.collection(ASSIGNMENTS).where('status', '==', 'published');
      if (principal.isStaff) {
        query = principal.branchId
          ? query.where('branchId', '==', principal.branchId)
          : query.where('teacherId', '==', principal.uid);
      } else if (principal.isManagement) {
        const branch = String(body.branchId || principal.branchId || '');
        if (branch && branch !== 'ALL') query = query.where('branchId', '==', branch);
      }

      const snap = await query.get();
      const candidates = snap.docs
        .map((doc) => ({ id: doc.id, ...(doc.data() as object) }) as ChapterAssignment)
        .filter((assignment) =>
          kind === 'due_soon' ? shouldSendDueSoonReminder(assignment) : shouldSendOverdueReminder(assignment)
        );

      let processed = 0;
      let delivered = 0;
      const marker = new Date().toISOString();

      for (const assignment of candidates) {
        let targets = await resolveClassStudents(db, assignment);
        if (kind === 'overdue' && targets.length > 0) {
          // Only nudge students who still have not handed anything in.
          try {
            const submissionsSnap = await db.collection(SUBMISSIONS).where('assignmentId', '==', assignment.id).get();
            const handedIn = new Set(submissionsSnap.docs.map((doc) => doc.id.split('__').pop() || ''));
            targets = targets.filter((student) => !handedIn.has(student.id));
          } catch {
            /* fall back to the whole class */
          }
        }
        if (targets.length === 0) continue;

        const notified = await notifyStudentsForEvent(
          db,
          assignment,
          kind === 'due_soon' ? 'reminder_due_soon' : 'reminder_overdue',
          targets
        );
        await db
          .collection(ASSIGNMENTS)
          .doc(assignment.id)
          .set({ remindersSent: { ...(assignment.remindersSent || {}), [kind]: marker } }, { merge: true });
        processed += 1;
        delivered += notified;
      }

      await writeAudit(
        db,
        principal,
        `ACADEMIC_REMINDERS_${kind.toUpperCase()}_SENT`,
        `${processed} assignments`,
        'reminders',
        principal.branchId || 'ALL'
      );
      return ok({ processed, delivered, reminderType: kind });
    }

    return err(`Invalid module name: ${moduleName}`);
  } catch (error: unknown) {
    return err((error instanceof Error ? error.message : String(error)) || 'Unexpected error', 500);
  }
}

/** Delivers an in-app notification to the student's portal account (uid link or e-mail). */
async function notifyStudentUser(
  db: Db,
  studentId: string,
  notification: { title: string; message: string; type: 'info' | 'success' | 'warning' | 'error' }
): Promise<void> {
  try {
    const snap = await db.collection(STUDENTS).doc(studentId).get();
    if (!snap.exists) return;
    const student = { id: snap.id, ...(snap.data() as object) } as Student;
    const targets = new Set<string>();
    if (student.userId) targets.add(student.userId);

    const emails = Array.from(
      new Set(
        [student.fatherEmail, student.parentEmail]
          .map((value) => String(value || '').trim().toLowerCase())
          .filter(Boolean)
      )
    );
    if (emails.length > 0) {
      try {
        const usersSnap = await db.collection(USERS).where('email', 'in', emails.slice(0, 30)).get();
        usersSnap.docs.forEach((doc) => {
          const role = String((doc.data() as { role?: string }).role || '').toLowerCase();
          if (role === 'student' || role === 'parent' || role === 'user') targets.add(doc.id);
        });
      } catch {
        /* account lookup is best-effort */
      }
    }

    await Promise.all(
      Array.from(targets).map((uid) => pushNotification(db, uid, notification.title, notification.message, notification.type))
    );
  } catch {
    /* delivery is best-effort */
  }
}











