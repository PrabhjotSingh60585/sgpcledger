import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import type { AdminRequestContext } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

const ACADEMIC_COLLECTION_MAP: Record<string, string> = {
  subjects: 'academic_subjects',
  timetable: 'academic_timetables',
  teacher_subjects: 'academic_teacher_subjects',
  teacher_availability: 'academic_teacher_availability',
  substitutions: 'academic_substitutions',
  bell_plans: 'academic_bell_plans',
  calendar_configs: 'academic_calendar_configs',
  timetable_versions: 'academic_timetable_versions',
  academic_outbox: 'academic_outbox_events',
  import_staging: 'academic_import_staging',
  diary: 'digital_diary_entries',
  id_cards: 'generated_id_cards',
  bus_pass: 'academic_bus_passes',
  certificates: 'issued_certificates',
  chapters: 'academic_chapters',
  chapter_bundles: 'academic_chapter_bundles',
  mastery_records: 'academic_concept_mastery',
  assessments: 'academic_assessments',
  lesson_plans: 'academic_lesson_plans',
  student_evaluations: 'academic_student_evaluations',
  sotm_awards: 'academic_sotm_awards',
  batch_jobs: 'academic_batch_jobs',
  learning_groups: 'academic_learning_groups',
  remedial_classes: 'academic_remedial_classes',
};

/** Principals can manage their own branch timetable, but are intentionally not
 * elevated to the shared admin context used by unrelated sensitive APIs. */
async function getAcademicRecordsContext(request: Request): Promise<AdminRequestContext | null> {
  const standardContext = await getAdminRequestContext(request);
  if (standardContext) return standardContext;

  const authorization = request.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token) return null;

  try {
    const adminAuth = getAdminAuth();
    const db = getAdminDb();
    if (!adminAuth || !db) return null;
    const decoded = await adminAuth.verifyIdToken(token);
    const snapshot = await db.collection('users').doc(decoded.uid).get();
    const profile = snapshot.data() as AdminRequestContext['profile'] | undefined;
    const roleLower = String(profile?.role || '').toLowerCase().replace(/[\s-]+/g, '_');
    const isPrincipal = roleLower === 'principal';
    const isBranchRole = ['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(roleLower);
    const hasTimetableDuty = profile?.assignedDuties?.canManageTimetable === true;

    if (!profile || (!isPrincipal && !isBranchRole && !hasTimetableDuty)) return null;
    if (profile.status === 'suspended' || profile.status === 'deleted' || !profile.branchId) return null;
    if (profile.twoFactorEnabled) {
      const verifiedAt = Number((decoded as any).twoFactorVerifiedAt || 0);
      const authTime = Number((decoded as any).auth_time || 0);
      if (!verifiedAt || !authTime || verifiedAt < authTime - 5) return null;
    }

    return {
      uid: decoded.uid,
      profile,
      isSuperAdmin: false,
      isAdmin: false,
      isExecutive: false,
      isBranch: true,
      authEmail: decoded.email?.toLowerCase() || null,
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const authContext = await getAcademicRecordsContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const moduleName = searchParams.get('module'); // 'timetable' | 'diary' | 'id_cards' | 'bus_pass' | 'certificates'
    const principalModules = new Set([
      'timetable',
      'teacher_subjects',
      'teacher_availability',
      'substitutions',
      'subjects',
      'bell_plans',
      'calendar_configs',
      'timetable_versions',
      'academic_outbox',
      'import_staging',
    ]);
    const isPrincipalOrStaff = authContext.profile.role === 'principal' || authContext.profile.assignedDuties?.canManageTimetable === true;
    if (isPrincipalOrStaff && !principalModules.has(moduleName || '')) {
      return NextResponse.json({ success: false, error: 'Staff can manage timetable records for their own branch only.' }, { status: 403 });
    }
    const requestedBranchId = searchParams.get('branchId');
    const branchId = authContext.isBranch
      ? authContext.profile.branchId
      : (requestedBranchId || undefined);

    if (!moduleName) {
      return NextResponse.json({ success: false, error: 'Module parameter is required' }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const targetCollection = ACADEMIC_COLLECTION_MAP[moduleName];
    if (!targetCollection) {
      return NextResponse.json({ success: false, error: `Invalid module name: ${moduleName}` }, { status: 400 });
    }

    let queryRef: FirebaseFirestore.Query = db.collection(targetCollection);
    if (branchId && branchId !== 'ALL') {
      queryRef = queryRef.where('branchId', '==', branchId);
    }

    // Role-based scoping for staff
    if (authContext.profile.role === 'staff' || authContext.profile.role === 'user') {
      if (moduleName === 'diary') {
        // Staff can only view their authored diary entries or public entries
        queryRef = queryRef.where('teacherId', '==', authContext.uid);
      }
    }

    const snap = await queryRef.get();
    const records = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    return NextResponse.json({
      success: true,
      module: moduleName,
      count: records.length,
      records,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const authContext = await getAcademicRecordsContext(request);
    if (!authContext) {
      return NextResponse.json({ success: false, error: 'Unauthorized: Authentication required' }, { status: 401 });
    }

    const body = await request.json();
    const { module: moduleName, action = 'save', recordId, recordData } = body;
    const principalModules = new Set([
      'timetable',
      'teacher_subjects',
      'teacher_availability',
      'substitutions',
      'subjects',
      'bell_plans',
      'calendar_configs',
      'timetable_versions',
      'academic_outbox',
      'import_staging',
    ]);
    const isPrincipalOrStaff = authContext.profile.role === 'principal' || authContext.profile.assignedDuties?.canManageTimetable === true;
    if (isPrincipalOrStaff && !principalModules.has(moduleName)) {
      return NextResponse.json({ success: false, error: 'Staff can manage timetable records for their own branch only.' }, { status: 403 });
    }

    const targetCollection = ACADEMIC_COLLECTION_MAP[moduleName];
    if (!targetCollection) {
      return NextResponse.json({ success: false, error: `Invalid module name: ${moduleName}` }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const now = new Date().toISOString();
    const targetBranch = authContext.isBranch
      ? authContext.profile.branchId!
      : (recordData?.branchId || 'main_branch');

    // Reject cross-branch edits and deletions before any Admin SDK mutation.
    // Admin SDK bypasses Firestore client rules, so this check is mandatory.
    const deterministicUpsertModules = new Set([
      'bell_plans',
      'calendar_configs',
      'timetable_versions',
      'teacher_subjects',
      'teacher_availability',
      'import_staging',
    ]);
    if (moduleName === 'timetable' && (recordData?.isSubstitution === true || recordData?.substitutionTeacherId)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Recurring timetable slots cannot store dated substitutions. Use /api/academics/timetable-substitution instead.',
        },
        { status: 400 }
      );
    }
    if (recordId) {
      if (typeof recordId !== 'string' || !recordId.trim() || recordId.includes('/')) {
        return NextResponse.json({ success: false, error: 'Invalid record ID.' }, { status: 400 });
      }
      const existing = await db.collection(targetCollection).doc(recordId).get();
      if (!existing.exists && !deterministicUpsertModules.has(moduleName)) {
        return NextResponse.json({ success: false, error: 'Record not found.' }, { status: 404 });
      }
      if (existing.exists && authContext.isBranch && String(existing.data()?.branchId || '') !== String(authContext.profile.branchId || '')) {
        return NextResponse.json({ success: false, error: 'Cross-branch modification denied.' }, { status: 403 });
      }
    }
    if (action !== 'save' && action !== 'delete') {
      return NextResponse.json({ success: false, error: 'Invalid action.' }, { status: 400 });
    }

    // 1. DELETE ACTION
    if (action === 'delete') {
      if (!recordId) return NextResponse.json({ success: false, error: 'Record ID required' }, { status: 400 });
      await db.collection(targetCollection).doc(recordId).delete();

      await db.collection('audit_logs').add({
        action: `ACADEMIC_${moduleName.toUpperCase()}_DELETED`,
        recordId,
        module: moduleName,
        branchId: targetBranch,
        actorUid: authContext.uid,
        actorEmail: authContext.authEmail || authContext.profile.email,
        createdAt: now,
      });

      return NextResponse.json({ success: true, message: 'Record permanently deleted.' });
    }

    // 2. SAVE / UPDATE ACTION
    const docId = recordId || `${moduleName}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const finalData = {
      id: docId,
      ...recordData,
      branchId: targetBranch,
      updatedAt: now,
      updatedBy: authContext.authEmail || authContext.profile.email,
      ...(recordId ? {} : { createdAt: now, createdBy: authContext.authEmail || authContext.profile.email }),
    };

    await db.collection(targetCollection).doc(docId).set(finalData, { merge: true });

    // When a Transfer Certificate (TC) is issued, automatically update the student's status to 'Transferred'
    if (moduleName === 'certificates' && recordData?.certificateType === 'transfer' && recordData?.recipientId) {
      try {
        const studentDocRef = db.collection('students').doc(String(recordData.recipientId));
        const studentSnap = await studentDocRef.get();
        if (studentSnap.exists && (!authContext.isBranch || String(studentSnap.data()?.branchId || '') === String(authContext.profile.branchId || ''))) {
          await studentDocRef.update({
            status: 'Transferred',
            tcNumber: recordData.certificateNumber,
            tcIssueDate: recordData.issueDate || now.split('T')[0],
            tcReason: recordData.leavingReason || 'School Leaving / Transfer Certificate Issued',
            updatedAt: now,
          });
        }
      } catch (tcErr) {
        console.warn('[TC Student Status Transition Notice]:', tcErr);
      }
    }

    await db.collection('audit_logs').add({
      action: recordId ? `ACADEMIC_${moduleName.toUpperCase()}_UPDATED` : `ACADEMIC_${moduleName.toUpperCase()}_CREATED`,
      recordId: docId,
      module: moduleName,
      branchId: targetBranch,
      actorUid: authContext.uid,
      actorEmail: authContext.authEmail || authContext.profile.email,
      createdAt: now,
    });

    return NextResponse.json({
      success: true,
      message: 'Record saved successfully.',
      record: finalData,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
