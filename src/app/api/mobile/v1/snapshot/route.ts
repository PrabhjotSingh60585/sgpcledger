import { NextRequest, NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Mobile snapshots are intentionally read-only. Records must be explicitly
 * published with ownerUid equal to the Firebase Auth UID; a branch ID or
 * student/employee ID alone is NEVER sufficient authorization.
 */
const COLLECTIONS = {
  staff: {
    attendance: 'attendance', leave_requests: 'leaveRequests', salary_slips: 'salarySlips',
    workload: 'staffWorkloads', timetable: 'staffTimetables', academic_planner: 'academicPlans',
    communication: 'staffMessages', notices: 'notices',
  },
  student: {
    timetable: 'studentTimetables', homework: 'homework', learning_resources: 'learningResources',
    examinations: 'examinations', results: 'examResults', attendance: 'studentAttendance',
    fee_statement: 'studentFeeStatements', notices: 'notices',
  },
} as const;
const allowedFields = ['title', 'name', 'summary', 'status', 'date', 'subject', 'description', 'remarks'] as const;
function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: {
    'Cache-Control': 'private, no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    'Vary': 'Authorization',
  } });
}
export async function GET(request: NextRequest) {
  try {
    const audience = request.nextUrl.searchParams.get('audience');
    const module = request.nextUrl.searchParams.get('module') || '';
    if (audience !== 'staff' && audience !== 'student')
      return reply({ success: false, error: 'Invalid audience' }, 400);
    const collection = (COLLECTIONS[audience] as Record<string, string>)[module];
    if (!collection) return reply({ success: false, error: 'Unsupported module' }, 400);
    const authorization = request.headers.get('authorization') || '';
    if (!authorization.startsWith('Bearer '))
      return reply({ success: false, error: 'Sign in required' }, 401);
    const auth = getAdminAuth();
    const db = getAdminDb();
    if (!auth || !db) return reply({ success: false, error: 'Service unavailable' }, 503);
    const decoded = await auth.verifyIdToken(authorization.slice(7).trim(), true);
    const authTime = Number(decoded.auth_time || 0);
    const verifiedAt = Number(decoded.twoFactorVerifiedAt || 0);
    if (!authTime || verifiedAt < authTime || verifiedAt > Math.floor(Date.now() / 1000) + 60)
      return reply({ success: false, error: 'Two-factor verification required' }, 403);
    const profileSnap = await db.collection('users').doc(decoded.uid).get();
    if (!profileSnap.exists) return reply({ success: false, error: 'Account not found' }, 403);
    const profile = profileSnap.data() || {};
    if (['deleted', 'suspended', 'inactive'].includes(String(profile.status || '').toLowerCase())
      || profile.isActive === false || profile.twoFactorEnabled !== true)
      return reply({ success: false, error: 'Account not active' }, 403);
    const role = String(profile.role || '').toLowerCase().replace(/-/g, '_');
    const permitted = audience === 'staff'
      ? ['staff', 'teacher', 'teaching_staff', 'non_teaching_staff']
      : ['student'];
    if (!permitted.includes(role)) return reply({ success: false, error: 'Role mismatch' }, 403);

    // Resolve legacy ERP identity only through a previously persisted UID link.
    // Never infer ownership from email, branch, class, admission number or name.
    const linkedCollection = audience === 'student' ? 'students' : 'employees';
    const identityFields = audience === 'student' ? ['portalUserId', 'userId'] : ['userId', 'portalUserId'];
    const linkedSnapshots = await Promise.all(identityFields.map(field =>
      db.collection(linkedCollection).where(field, '==', decoded.uid).limit(11).get()));
    const linked = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
    for (const result of linkedSnapshots) for (const doc of result.docs) linked.set(doc.id, doc);
    if (linked.size > 10)
      return reply({ success: false, error: 'Ambiguous account mapping; contact administrator' }, 409);

    // These legacy collection names were checked against the ERP data context.
    // The mapping uses an explicit Firebase UID link to an ERP dossier ID;
    // class-wide publication and financial details require separate audited APIs.
    const legacy: Record<string, { collection: string; foreignKey: string }> = audience === 'student'
      ? {
          homework: { collection: 'academic_assignments', foreignKey: 'studentId' },
          learning_resources: { collection: 'academic_chapter_materials', foreignKey: 'studentId' },
          fee_statement: { collection: 'student_receipts', foreignKey: 'studentId' },
          attendance: { collection: 'student_attendance', foreignKey: 'studentId' },
        }
      : {
          leave_requests: { collection: 'leave_requests', foreignKey: 'employeeId' },
          salary_slips: { collection: 'salaries', foreignKey: 'employeeId' },
        };
    const legacyTarget = legacy[module];
    // Staff workload is derived from the verified teacher's actual timetable
    // rather than a placeholder staffWorkloads collection. It is read-only.
    if (audience === 'staff' && module === 'workload') {
      if (linked.size === 0)
        return reply({ success: false, error: 'Employee account is not linked to a verified ERP record' }, 409);
      const results = await Promise.all([...linked.keys()].map(employeeId =>
        db.collection('academic_timetables').where('teacherId', '==', employeeId).limit(501).get()));
      const periods = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
      for (const result of results) for (const doc of result.docs) periods.set(doc.id, doc);
      if (periods.size > 500)
        return reply({ success: false, error: 'Workload requires pagination' }, 413);
      const groups = new Map<string, { title: string; summary: string; count: number }>();
      for (const doc of periods.values()) {
        const period = doc.data();
        const branchId = String(period.branchId || '');
        const subject = String(period.subject || 'Unspecified subject').slice(0, 100);
        const className = String(period.className || period.classId || 'Unspecified class').slice(0, 100);
        const key = JSON.stringify([branchId, className, subject]);
        const group = groups.get(key);
        if (group) group.count += 1;
        else groups.set(key, { title: subject, summary: className, count: 1 });
      }
      const records = [...groups.entries()].map(([key, group], index) => ({
        id: 'workload-' + index,
        title: group.title,
        summary: group.summary + ' — ' + group.count + ' scheduled periods',
        status: 'scheduled',
      }));
      const payload = { success: true, uid: decoded.uid, audience, module, records,
        mapping: 'timetable_derived_workload', requiresAdminLink: false };
      if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > 1024 * 1024)
        return reply({ success: false, error: 'Snapshot exceeds size limit' }, 413);
      return reply(payload);
    }
    // Academic timetable uses the production academic_timetables collection.
    // A staff member may see only periods assigned to their explicitly linked
    // employee dossier. Students require an explicit class and branch match.
    if (module === 'timetable') {
      if (linked.size === 0)
        return reply({ success: false, error: 'Account is not linked to a verified ERP record' }, 409);
      const timetableQueries: Promise<FirebaseFirestore.QuerySnapshot>[] = [];
      if (audience === 'staff') {
        for (const employeeId of linked.keys()) {
          timetableQueries.push(db.collection('academic_timetables')
            .where('teacherId', '==', employeeId).limit(501).get());
        }
      } else {
        for (const doc of linked.values()) {
          const student = doc.data();
          const classId = typeof student.classId === 'string' ? student.classId.trim() : '';
          const branchId = typeof student.branchId === 'string' ? student.branchId.trim() : '';
          if (!classId || !branchId) continue;
          timetableQueries.push(db.collection('academic_timetables')
            .where('classId', '==', classId).where('branchId', '==', branchId).limit(501).get());
        }
      }
      if (timetableQueries.length === 0)
        return reply({ success: false, error: 'Verified timetable mapping requires class and branch IDs' }, 409);
      const timetableResults = await Promise.all(timetableQueries);
      const recordsById = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
      for (const result of timetableResults) for (const doc of result.docs) recordsById.set(doc.id, doc);
      if (recordsById.size > 500)
        return reply({ success: false, error: 'Snapshot requires pagination' }, 413);
      const records = [...recordsById.values()].map(doc => {
        const data = doc.data();
        const safe: Record<string, string> = { id: doc.id };
        for (const field of allowedFields) {
          if (typeof data[field] === 'string') safe[field] = data[field].slice(0, 4000);
        }
        return safe;
      });
      const payload = { success: true, uid: decoded.uid, audience, module, records,
        mapping: 'verified_erp_timetable', requiresAdminLink: false };
      if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > 1024 * 1024)
        return reply({ success: false, error: 'Snapshot exceeds size limit' }, 413);
      return reply(payload);
    }
    // Exam results are only available after the official publication workflow.
    // Never expose draft, submitted, verified or merely approved marks.
    if (audience === 'student' && module === 'results') {
      if (linked.size === 0)
        return reply({ success: false, error: 'Student account is not linked to a verified ERP record' }, 409);
      const resultSnapshots = await Promise.all([...linked.keys()].map(studentId =>
        db.collection('academic_exam_results').where('studentId', '==', studentId).limit(501).get()));
      const resultDocs = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
      for (const snapshot of resultSnapshots) for (const doc of snapshot.docs) resultDocs.set(doc.id, doc);
      if (resultDocs.size > 500)
        return reply({ success: false, error: 'Snapshot requires pagination' }, 413);
      const examIds = [...new Set([...resultDocs.values()]
        .map(doc => doc.data().examId).filter((id): id is string => typeof id === 'string' && id.length > 0))];
      if (examIds.length > 500)
        return reply({ success: false, error: 'Too many linked examinations' }, 413);
      const exams = await Promise.all(examIds.map(id => db.collection('academic_exams').doc(id).get()));
      const published = new Set(exams.filter(doc => doc.exists &&
        ['published', 'locked'].includes(String(doc.data()?.publicationStatus || '').toLowerCase()))
        .map(doc => doc.id));
      const records = [...resultDocs.values()].filter(doc => {
        const data = doc.data();
        return published.has(String(data.examId || '')) &&
          exams.some(exam => exam.id === data.examId &&
            String(exam.data()?.branchId || '') === String(data.branchId || ''));
      }).map(doc => {
        const data = doc.data();
        const safe: Record<string, string> = { id: doc.id };
        for (const field of allowedFields) {
          if (typeof data[field] === 'string') safe[field] = data[field].slice(0, 4000);
        }
        return safe;
      });
      const payload = { success: true, uid: decoded.uid, audience, module, records,
        mapping: 'published_exams_only', requiresAdminLink: false };
      if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > 1024 * 1024)
        return reply({ success: false, error: 'Snapshot exceeds size limit' }, 413);
      return reply(payload);
    }
    const legacyCollection = legacyTarget?.collection;
    if (legacyCollection && linked.size > 0) {
      const ids = [...linked.keys()];
      const results = await Promise.all(ids.map(identityId =>
        db.collection(legacyCollection).where(legacyTarget.foreignKey, '==', identityId).limit(501).get()));
      const documents = new Map<string, FirebaseFirestore.QueryDocumentSnapshot>();
      for (const result of results) for (const doc of result.docs) documents.set(doc.id, doc);
      if (documents.size > 500)
        return reply({ success: false, error: 'Snapshot requires pagination' }, 413);
      const records = [...documents.values()].map(doc => {
        const data = doc.data();
        const safe: Record<string, string> = { id: doc.id };
        for (const field of allowedFields) {
          if (typeof data[field] === 'string') safe[field] = data[field].slice(0, 4000);
        }
        return safe;
      });
      const payload = { success: true, uid: decoded.uid, audience, module, records,
        mapping: 'explicit_uid_link', requiresAdminLink: false };
      if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > 1024 * 1024)
        return reply({ success: false, error: 'Snapshot exceeds size limit' }, 413);
      return reply(payload);
    }
    if (legacyCollection && linked.size === 0)
      return reply({ success: false, error: 'Account is not linked to a verified ERP record' }, 409);

    // No fallback to branch-wide queries or unverified identity matching.
    const snapshot = await db.collection(collection).where('ownerUid', '==', decoded.uid).limit(501).get();
    if (snapshot.size > 500)
      return reply({ success: false, error: 'Snapshot requires pagination' }, 413);
    const records = snapshot.docs.map(doc => {
      const data = doc.data();
      const safe: Record<string, string> = { id: doc.id };
      for (const field of allowedFields) {
        if (typeof data[field] === 'string') safe[field] = data[field].slice(0, 4000);
      }
      return safe;
    });
    const payload = { success: true, uid: decoded.uid, audience, module, records };
    if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > 1024 * 1024)
      return reply({ success: false, error: 'Snapshot exceeds size limit' }, 413);
    return reply(payload);
  } catch (error) {
    console.error('[mobile snapshot]', error instanceof Error ? error.message : 'Unknown error');
    return reply({ success: false, error: 'Synchronization failed' }, 401);
  }
}
