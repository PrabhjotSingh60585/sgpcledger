import { resolvePortalId } from '@/lib/portal-registry';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';
const centralRoles = new Set(['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office']);
const branchRoles = new Set(['branch', 'branch_manager', 'principal', 'teacher', 'staff']);
const LIMIT = 500;

/** Bounded, branch-authorized learning-gap and examination analytics.
 * A truncated response is explicitly marked as incomplete, never a school-wide total.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (principal && (principal.isAdmin || resolvePortalId(principal.role, principal.profile?.role) === 'auditor')) {
    return Response.json({ error: 'Academic operations are unavailable in the Admin portal.' }, { status: 403 });
  }
  if (!principal) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const role = String(principal.role || '').toLowerCase();
  if (!centralRoles.has(role) && !branchRoles.has(role)) return NextResponse.json({ error: 'Academic access denied.' }, { status: 403 });
  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });
  const requested = String(new URL(request.url).searchParams.get('branchId') || '').trim();
  const own = String(principal.branchId || principal.profile?.branchId || '').trim();
  const branchId = centralRoles.has(role) ? requested : own;
  if ((!centralRoles.has(role) && (!own || (requested && requested !== own))) || branchId.includes('/') || branchId.length > 180) {
    return NextResponse.json({ error: 'Invalid branch scope.' }, { status: 403 });
  }
  try {
    const load = async (collection: string) => {
      let q: FirebaseFirestore.Query = db.collection(collection);
      if (branchId) q = q.where('branchId', '==', branchId);
      const snapshot = await q.limit(LIMIT + 1).get();
      return { rows: snapshot.docs.slice(0, LIMIT).map(d => ({ id: d.id, ...d.data() })), truncated: snapshot.size > LIMIT };
    };
    const [exams, results, mastery] = await Promise.all([
      load('academic_exams'), load('academic_exam_results'), load('academic_concept_mastery'),
    ]);
    const examMap = new Map(exams.rows.map((exam: any) => [String(exam.id), exam]));
    const visible = results.rows.filter((result: any) => {
      const exam: any = examMap.get(String(result.examId));
      return exam && ['published', 'locked'].includes(String(exam.publicationStatus || '').toLowerCase());
    });
    const byStudent = new Map<string, { studentId: string; studentName: string; branchId: string; classId: string; count: number; total: number; belowPass: number }>();
    const byBranch = new Map<string, { branchId: string; assessments: number; passes: number; percentageTotal: number }>();
    for (const result of visible as any[]) {
      const max = Number(result.maxMarks);
      const score = Number(result.marksObtained);
      if (!(max > 0) || !Number.isFinite(score) || score < 0 || score > max) continue;
      const branch = String(result.branchId || '');
      const id = branch + ':' + String(result.studentId || '');
      const percentage = score / max * 100;
      const student = byStudent.get(id) || { studentId: String(result.studentId || ''), studentName: String(result.studentName || ''), branchId: branch, classId: String(result.classId || ''), count: 0, total: 0, belowPass: 0 };
      student.count++; student.total += percentage;
      if (score < Number(result.passingMarks || 0)) student.belowPass++;
      byStudent.set(id, student);
      const summary = byBranch.get(branch) || { branchId: branch, assessments: 0, passes: 0, percentageTotal: 0 };
      summary.assessments++; summary.percentageTotal += percentage;
      if (score >= Number(result.passingMarks || 0)) summary.passes++;
      byBranch.set(branch, summary);
    }
    const gaps = [...byStudent.values()].filter(s => s.belowPass > 0 || s.total / s.count < 50)
      .map(s => ({ studentId: s.studentId, studentName: s.studentName, branchId: s.branchId, classId: s.classId, assessments: s.count, failedAssessments: s.belowPass, averagePercentage: Math.round(s.total / s.count * 100) / 100 }))
      .sort((a, b) => a.averagePercentage - b.averagePercentage);
    const branches = [...byBranch.values()].map(b => ({ branchId: b.branchId, assessments: b.assessments, passRate: Math.round(b.passes / b.assessments * 10000) / 100, averagePercentage: Math.round(b.percentageTotal / b.assessments * 100) / 100 }));
    return NextResponse.json({ success: true, branchId: branchId || 'ALL', branches, gaps, masteryRecordCount: mastery.rows.length, publishedResultCount: visible.length, truncated: exams.truncated || results.truncated || mastery.truncated, note: 'Only published/locked examinations are included. Results for exams outside the bounded sample are excluded. Learning gaps are screening indicators, not diagnoses.' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Academic performance] read failed', error);
    return NextResponse.json({ error: 'Academic performance data unavailable.' }, { status: 500 });
  }
}
