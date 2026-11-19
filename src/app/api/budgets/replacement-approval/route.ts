import { NextResponse } from 'next/server';
import { getAdminRequestContext } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { verifyTotpToken } from '@/lib/totp';
import { randomBytes, createHash } from 'node:crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Server-authoritative approval: a branch cannot approve its own request,
// and neither an admin role string nor a browser sessionStorage flag is proof.
export async function POST(req: Request) {
  try {
    const actor = await getAdminRequestContext(req);
    if (!actor) return NextResponse.json({ error: 'Authenticated session with verified 2FA required.' }, { status: 401 });
    const db = getAdminDb();
    if (!db) return NextResponse.json({ error: 'Approval database unavailable.' }, { status: 503 });
    const body = await req.json();
    const action = String(body.action || '');
    const budgetId = String(body.budgetId || '').trim();
    if (!budgetId || budgetId.length > 180) return NextResponse.json({ error: 'Invalid budget ID.' }, { status: 400 });
    const budgetRef = db.collection('budget_documents').doc(budgetId);
    const approvalRef = db.collection('budget_replacement_requests').doc(budgetId);
    if (action === 'request') {
      const reason = String(body.reason || '').trim();
      if (reason.length < 10 || reason.length > 2000) return NextResponse.json({ error: 'Provide a detailed reason (10–2000 characters).' }, { status: 400 });
      await db.runTransaction(async tx => {
        const budget = await tx.get(budgetRef);
        if (!budget.exists || !['APPROVED', 'ACTIVE', 'REGISTERED'].includes(String(budget.data()?.status))) throw new Error('Only active approved budgets can be submitted for replacement.');
        const branchId = String(budget.data()?.branchId || '');
        if (!actor.isSuperAdmin && !actor.isAdmin && branchId !== String(actor.profile.branchId || '')) throw new Error('Budget belongs to another branch.');
        const existing = await tx.get(approvalRef);
        if (existing.exists && existing.data()?.status === 'PENDING') throw new Error('An approval request is already pending.');
        tx.set(approvalRef, { budgetId, branchId, reason, status: 'PENDING', requestedBy: actor.uid, requestedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      });
      return NextResponse.json({ success: true, status: 'PENDING' });
    }
    if (action === 'redeem') {
      // Branch receives an event-bound one-time code, not an administrator's
      // authenticator code. Never accept the code for a different record/action.
      const passkey = String(body.passkey || '').trim().toUpperCase();
      if (!/^[A-F0-9]{32}$/.test(passkey)) return NextResponse.json({ error: 'Invalid one-time permission code.' }, { status: 403 });
      await db.runTransaction(async tx => {
        const approval = await tx.get(approvalRef);
        const budget = await tx.get(budgetRef);
        const record = approval.data();
        if (!approval.exists || record?.status !== 'APPROVED' || record?.scope !== 'budgets:replace' || record?.budgetId !== budgetId) throw new Error('Permission does not apply to this budget and action.');
        if (record?.redeemedAt || Number(record?.expiresAt || 0) < Date.now()) throw new Error('Permission expired or already used.');
        if (record?.requestedBy !== actor.uid) throw new Error('Permission belongs to another requester.');
        const digest = createHash('sha256').update(passkey).digest('hex');
        if (record?.passkeyHash !== digest) throw new Error('Invalid permission code.');
        if (!budget.exists || !['APPROVED', 'ACTIVE', 'REGISTERED'].includes(String(budget.data()?.status))) throw new Error('Budget is no longer eligible for replacement.');
        const now = new Date().toISOString();
        tx.update(approvalRef, { status: 'REDEEMED', redeemedAt: now, redeemedBy: actor.uid, passkeyHash: null });
        tx.update(budgetRef, { status: 'VOIDED', voidedAt: now, voidedBy: actor.uid, voidReason: record?.reason, replacementApprovalId: approvalRef.id });
      });
      return NextResponse.json({ success: true, status: 'REDEEMED' });
    }
    if (action === 'approve' || action === 'reject') {
      if (!actor.isAdmin && !actor.isSuperAdmin) return NextResponse.json({ error: 'Administrator permission required.' }, { status: 403 });
      if (!actor.profile.twoFactorEnabled || actor.profile.twoFactorMethod !== 'google_authenticator') return NextResponse.json({ error: 'Google Authenticator must be enabled for budget replacement approval.' }, { status: 403 });
      const code = String(body.passkey || '').replace(/[\s-]/g, '');
      const secret = String((actor.profile as any).twoFactorSecret || '');
      if (!/^\d{6}$/.test(code) || !secret || !verifyTotpToken(secret, code, 1)) return NextResponse.json({ error: 'Invalid administrator authenticator passkey.' }, { status: 403 });
      const oneTimePasskey = action === 'approve' ? randomBytes(16).toString('hex').toUpperCase() : null;
      await db.runTransaction(async tx => {
        const approval = await tx.get(approvalRef);
        const budget = await tx.get(budgetRef);
        if (!approval.exists || approval.data()?.status !== 'PENDING') throw new Error('No pending request.');
        if (!budget.exists || !['APPROVED', 'ACTIVE', 'REGISTERED'].includes(String(budget.data()?.status))) throw new Error('Budget status changed; review again.');
        if (approval.data()?.requestedBy === actor.uid) throw new Error('Requester cannot approve their own replacement.');
        const now = new Date().toISOString();
        tx.update(approvalRef, {
          status: action === 'approve' ? 'APPROVED' : 'REJECTED',
          scope: 'budgets:replace', budgetId, reviewedBy: actor.uid,
          reviewedAt: now, updatedAt: now,
          ...(oneTimePasskey ? { passkeyHash: createHash('sha256').update(oneTimePasskey).digest('hex'), expiresAt: Date.now() + 6 * 60 * 60 * 1000 } : {}),
        });
      });
      return NextResponse.json({ success: true, status: action === 'approve' ? 'APPROVED' : 'REJECTED', ...(oneTimePasskey ? { oneTimePasskey, expiresInSeconds: 21600 } : {}) });
    }
    return NextResponse.json({ error: 'Unsupported approval action.' }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Approval failed.' }, { status: 409 });
  }
}

export async function GET(req: Request) {
  const actor = await getAdminRequestContext(req);
  if (!actor) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
  const url = new URL(req.url);
  const budgetId = String(url.searchParams.get('budgetId') || '');
  if (!budgetId || budgetId.length > 180) return NextResponse.json({ error: 'Invalid budget ID' }, { status: 400 });
  const budget = await db.collection('budget_documents').doc(budgetId).get();
  if (!budget.exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (!actor.isAdmin && !actor.isSuperAdmin && budget.data()?.branchId !== actor.profile.branchId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const approval = await db.collection('budget_replacement_requests').doc(budgetId).get();
  const record = approval.exists ? approval.data() : null;
  if (record) { delete record.passkeyHash; }
  return NextResponse.json({ status: record?.status || 'NONE', request: record });
}
