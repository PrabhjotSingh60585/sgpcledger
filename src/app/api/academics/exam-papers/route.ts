import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
export const dynamic = 'force-dynamic';
const approvers = new Set(['principal', 'admin', 'executive', 'assistant_director']);
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const role = String(principal.role || '').toLowerCase();
  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });
  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }); }
  const paperId = String(body.paperId || '').trim();
  const action = String(body.action || '');
  if (!/^[a-zA-Z0-9_-]{1,180}$/.test(paperId) || !['submit', 'approve'].includes(action)) return NextResponse.json({ error: 'Invalid paper/action.' }, { status: 400 });
  const ref = db.collection('examination_question_papers').doc(paperId);
  try {
    const result = await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { code: 404, error: 'Paper not found.' };
      const paper = snap.data() || {};
      const branch = String(paper.branchId || '');
      const ownBranch = String(principal.branchId || principal.profile?.branchId || '');
      const central = ['admin', 'executive', 'assistant_director', 'head_office', 'auditor'].includes(role);
      if (!branch || (!central && (!ownBranch || branch !== ownBranch))) return { code: 403, error: 'Branch access denied.' };
      if (action === 'submit' && (paper.status !== 'draft' || paper.createdBy !== principal.uid)) return { code: 403, error: 'Only the author can submit their draft.' };
      if (action === 'approve' && (paper.status !== 'submitted' || !approvers.has(role) || paper.createdBy === principal.uid)) return { code: 403, error: 'Independent authorized approval required.' };
      const status = action === 'submit' ? 'submitted' : 'approved';
      const now = new Date().toISOString();
      tx.update(ref, { status, [action === 'submit' ? 'submittedBy' : 'approvedBy']: principal.uid, [action === 'submit' ? 'submittedAt' : 'approvedAt']: now });
      tx.create(db.collection('audit_logs').doc(), { action: 'EXAM_PAPER_' + status.toUpperCase(), module: 'examinations', branchId: branch, recordId: paperId, actorUid: principal.uid, actorRole: role, createdAt: now });
      return { code: 200, status };
    });
    return NextResponse.json(result.code === 200 ? { success: true, status: result.status } : { error: result.error }, { status: result.code });
  } catch (error) { console.error('[Exam paper approval]', error); return NextResponse.json({ error: 'Paper transition failed.' }, { status: 500 }); }
}
