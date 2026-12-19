import { NextResponse } from 'next/server';
import { getAdminAuth, getAdminDb } from '@/lib/firebase-admin';
import { isTwoFactorExempt } from '@/lib/two-factor-exempt';

export const dynamic = 'force-dynamic';
const STATES = ['draft','submitted','verified','approved','published','locked'] as const;
type State = typeof STATES[number];
const permissions: Record<string, string[]> = {
  submit: ['teacher','staff','principal'],
  verify: ['exam_incharge','examination_incharge','principal'],
  approve: ['principal'],
  publish: ['principal'],
  lock: ['principal'],
};
const next: Record<string, State> = {submit:'submitted',verify:'verified',approve:'approved',publish:'published',lock:'locked'};
export async function POST(request: Request) {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return NextResponse.json({error:'Authentication required'}, {status:401});
  const auth = getAdminAuth();
  const db = getAdminDb();
  if (!auth || !db) return NextResponse.json({error:'Service unavailable'}, {status:503});
  try {
    const decoded = await auth.verifyIdToken(token, true);
    const user = await db.collection('users').doc(decoded.uid).get();
    if (!user.exists || ['suspended','deleted'].includes(String(user.data()?.status))) return NextResponse.json({error:'Inactive account'}, {status:403});
    const role = String(user.data()?.role || '').toLowerCase().replace(/[ -]/g,'_');
    const body = await request.json();
    const examId = String(body.examId || '');
    const branchId = String(body.branchId || '');
    const action = String(body.action || '');
    if (!examId || examId.includes('/') || examId.length > 200 || !branchId || !next[action]) return NextResponse.json({error:'Invalid request'}, {status:400});
    if (!permissions[action].includes(role)) return NextResponse.json({error:'Role not permitted'}, {status:403});
    const ownBranch = String(user.data()?.branchId || user.data()?.branchCode || '');
    if (!ownBranch || ownBranch !== branchId) return NextResponse.json({error:'Branch mismatch'}, {status:403});
    if (user.data()?.twoFactorEnabled && !isTwoFactorExempt({ uid: decoded.uid, email: decoded.email || user.data()?.email }) && (!decoded.twoFactorVerifiedAt || Number(decoded.twoFactorVerifiedAt) < Number(decoded.auth_time || 0) - 5)) return NextResponse.json({error:'Second factor required'}, {status:403});
    const examRef = db.collection('academic_exams').doc(examId);
    const auditRef = db.collection('audit_logs').doc();
    const result = await db.runTransaction(async tx => {
      const snap = await tx.get(examRef);
      if (!snap.exists || snap.data()?.branchId !== branchId) return {status:404,error:'Exam not found in branch'};
      const current = String(snap.data()?.publicationStatus || 'draft').toLowerCase();
      const index = STATES.indexOf(current as State);
      const expected = STATES[index+1];
      if (next[action] !== expected) return {status:409,error:'Invalid publication transition'};
      if (action === 'approve' && String(snap.data()?.publicationUpdatedBy || '') === decoded.uid) return {status:403,error:'The verifier cannot approve their own verification.'};
      if (action === 'verify') {
        const marks = await tx.get(db.collection('academic_exam_results').where('examId','==',examId).where('branchId','==',branchId));
        if (marks.empty) return {status:409,error:'Cannot verify an exam without marks'};
      }
      const now = new Date().toISOString();
      tx.update(examRef,{publicationStatus:next[action],publicationUpdatedAt:now,publicationUpdatedBy:decoded.uid,publicationVersion: Number(snap.data()?.publicationVersion || 0)+1});
      tx.create(auditRef,{action:'EXAM_PUBLICATION_'+action.toUpperCase(),examId,branchId,actorUid:decoded.uid,actorRole:role,previousStatus:current,newStatus:next[action],createdAt:now});
      return {status:200,publicationStatus:next[action]};
    });
    return NextResponse.json(result,{status:result.status});
  } catch (e) {
    console.error('[exam publication] operation failed',e);
    return NextResponse.json({error:'Unable to update publication status'}, {status:500});
  }
}
