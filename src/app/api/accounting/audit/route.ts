import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

const AUDITOR_ROLES = new Set([
  'auditor',
  'admin',
  'executive',
  'secretary_education',
  'assistant_director',
  'head_office',
  'principal',
  'branch',
  'branch_manager',
]);

export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const role = String(principal.role || '').toLowerCase();
  if (!AUDITOR_ROLES.has(role) && !principal.isSuperAdmin) {
    return NextResponse.json({ error: 'Audit access denied.' }, { status: 403 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  const requestedBranch = String(new URL(request.url).searchParams.get('branchId') || '').trim();
  const ownBranch = String(principal.branchId || principal.profile?.branchId || '').trim();
  const central = principal.isAdmin || principal.isExecutive || ['auditor', 'secretary_education', 'assistant_director', 'head_office'].includes(role);
  const branchId = central ? requestedBranch || ownBranch : ownBranch;

  try {
    let obsQuery: FirebaseFirestore.Query = db.collection('accounting_audit_observations');
    if (branchId && branchId !== 'ALL') obsQuery = obsQuery.where('branchId', '==', branchId);
    const [obsSnap, logSnap] = await Promise.all([
      obsQuery.limit(100).get(),
      db.collection('audit_logs').orderBy('createdAt', 'desc').limit(80).get(),
    ]);
    return NextResponse.json(
      {
        success: true,
        observations: obsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        auditLogs: logSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[accounting/audit GET]', err);
    return NextResponse.json({ error: 'Unable to load audit records.' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  const role = String(principal.role || '').toLowerCase();
  if (!AUDITOR_ROLES.has(role)) {
    return NextResponse.json({ error: 'Authorized accounting/audit role required.' }, { status: 403 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ error: 'Database unavailable.' }, { status: 503 });

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const action = String(body.action || '');
  const now = new Date().toISOString();
  const branchId = String(body.branchId || principal.branchId || principal.profile?.branchId || 'main_branch');

  if (action === 'raise_observation') {
    const section = String(body.section || 'transaction');
    const title = String(body.title || '').trim();
    const detail = String(body.detail || '').trim();
    const recordRef = String(body.recordRef || '').trim();
    if (!title || !detail) {
      return NextResponse.json({ error: 'Observation title and details are required.' }, { status: 400 });
    }
    const ref = await db.collection('accounting_audit_observations').add({
      branchId,
      section,
      title,
      detail,
      recordRef,
      severity: String(body.severity || 'Medium'),
      status: 'open_objection',
      raisedByUid: principal.uid,
      raisedByRole: role,
      raisedAt: now,
      updatedAt: now,
    });
    await db.collection('audit_logs').add({
      action: 'ACCOUNTING_AUDIT_OBJECTION_RAISED',
      module: 'accounting_audit',
      branchId,
      recordId: ref.id,
      actorUid: principal.uid,
      actorRole: role,
      createdAt: now,
    });
    return NextResponse.json({ success: true, id: ref.id });
  }

  if (['request_evidence', 'assign_correction', 'close_verified'].includes(action)) {
    const observationId = String(body.observationId || '').trim();
    const note = String(body.note || '').trim();
    if (!observationId || observationId.includes('/')) {
      return NextResponse.json({ error: 'Invalid observation ID.' }, { status: 400 });
    }
    const statusMap: Record<string, string> = {
      request_evidence: 'evidence_requested',
      assign_correction: 'correction_assigned',
      close_verified: 'closed_verified',
    };
    await db
      .collection('accounting_audit_observations')
      .doc(observationId)
      .update({
        status: statusMap[action],
        resolutionNote: note,
        updatedByUid: principal.uid,
        updatedByRole: role,
        updatedAt: now,
      });
    await db.collection('audit_logs').add({
      action: `ACCOUNTING_AUDIT_${action.toUpperCase()}`,
      module: 'accounting_audit',
      branchId,
      recordId: observationId,
      actorUid: principal.uid,
      actorRole: role,
      note,
      createdAt: now,
    });
    return NextResponse.json({ success: true, status: statusMap[action] });
  }

  return NextResponse.json({ error: 'Unsupported audit action.' }, { status: 400 });
}
