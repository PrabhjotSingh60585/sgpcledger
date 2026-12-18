import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { buildContinuousAuditFinding } from '@/lib/continuous-audit';

export const dynamic = 'force-dynamic';

const CENTRAL_ROLES = new Set(['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office']);
const BRANCH_ROLES = new Set(['branch', 'branch_manager', 'principal']);

function error(message: string, status: number) {
  return NextResponse.json({ success: false, error: message }, { status });
}

export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return error('Authentication required.', 401);
  const role = String(principal.role || '').toLowerCase();
  if (!CENTRAL_ROLES.has(role) && !BRANCH_ROLES.has(role)) return error('Unauthorized to view audit findings.', 403);

  const db = getAdminDb();
  if (!db) return error('Database unavailable.', 503);

  const { searchParams } = new URL(request.url);
  const requestedBranch = String(searchParams.get('branchId') || '').trim();
  const branchId = BRANCH_ROLES.has(role)
    ? String(principal.branchId || principal.profile?.branchId || '')
    : requestedBranch;
  if (BRANCH_ROLES.has(role) && !branchId) return error('Branch context is required.', 400);

  try {
    let query: FirebaseFirestore.Query = db.collection('continuous_audit_findings');
    if (branchId && branchId !== 'all') query = query.where('branchId', '==', branchId);
    const snap = await query.limit(500).get();
    const findings = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    findings.sort((a: any, b: any) => String(b.detectedAt || '').localeCompare(String(a.detectedAt || '')));
    return NextResponse.json({ success: true, findings }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    console.error('[Continuous Audit GET]', err);
    return error('Unable to load continuous audit findings.', 500);
  }
}

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return error('Authentication required.', 401);
  const role = String(principal.role || '').toLowerCase();
  if (!CENTRAL_ROLES.has(role) && !BRANCH_ROLES.has(role)) return error('Unauthorized to update audit findings.', 403);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) return error('Two-factor verification required for audit actions.', 403);

  const db = getAdminDb();
  if (!db) return error('Database unavailable.', 503);

  let body: any;
  try { body = await request.json(); } catch { return error('Invalid JSON body.', 400); }

  const action = String(body.action || '').trim();
  if (!['upsert_finding', 'resolve_finding', 'acknowledge_finding'].includes(action)) {
    return error(`Unknown action '${action}'.`, 400);
  }

  const branchId = String(body.branchId || principal.branchId || principal.profile?.branchId || '').trim();
  if (!branchId) return error('Branch context is required.', 400);
  if (BRANCH_ROLES.has(role) && branchId !== String(principal.branchId || principal.profile?.branchId || '')) {
    return error('Branch users cannot update findings outside their branch.', 403);
  }

  try {
    if (action === 'upsert_finding') {
      const finding = buildContinuousAuditFinding({
        branchId,
        ruleId: body.ruleId,
        module: body.module,
        severity: body.severity,
        title: body.title,
        message: body.message,
        sourceRecordId: body.sourceRecordId,
        sourceRevision: body.sourceRevision,
        evidence: body.evidence,
        detectedAt: body.detectedAt,
      });
      const ref = db.collection('continuous_audit_findings').doc(finding.findingId);
      await db.runTransaction(async (tx) => {
        const existing = await tx.get(ref);
        tx.set(ref, {
          ...finding,
          status: existing.exists ? (existing.data()?.status || finding.status) : finding.status,
          createdAt: existing.exists ? existing.data()?.createdAt : finding.detectedAt,
          updatedAt: new Date().toISOString(),
          updatedByUid: principal.uid,
          updatedByRole: role,
        }, { merge: true });
      });
      return NextResponse.json({ success: true, findingId: finding.findingId });
    }

    const findingId = String(body.findingId || '').trim();
    if (!findingId) return error('findingId is required.', 400);
    const ref = db.collection('continuous_audit_findings').doc(findingId);
    const snap = await ref.get();
    if (!snap.exists) return error('Audit finding not found.', 404);
    const existing = snap.data() as any;
    if (String(existing.branchId || '') !== branchId) return error('Finding does not belong to this branch.', 403);

    if (action === 'acknowledge_finding' && String(existing.status) === 'open') {
      await ref.set({
        status: 'acknowledged', acknowledgedAt: new Date().toISOString(),
        acknowledgedByUid: principal.uid, acknowledgedByRole: role,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    } else if (action === 'resolve_finding') {
      const reason = String(body.reason || '').trim();
      if (reason.length < 8) return error('Resolution reason must contain at least 8 characters.', 400);
      await ref.set({
        status: 'resolved', resolvedAt: new Date().toISOString(), resolvedReason: reason,
        resolvedByUid: principal.uid, resolvedByRole: role,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    }

    return NextResponse.json({ success: true, findingId });
  } catch (err: unknown) {
    console.error('[Continuous Audit POST]', err);
    return error((err instanceof Error ? err.message : String(err)) || 'Unable to update continuous audit finding.', 400);
  }
}
