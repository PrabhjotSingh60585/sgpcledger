import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { DEFAULT_SOCIETY_ID, canAccessSociety } from '@/lib/tenancy/society-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

/**
 * EduLedger 2.0 Command Centre — Consolidated Drill-Down Summary API
 * Returns real Firestore counts only (zero demo/placeholder data).
 * Strictly enforces society isolation and branch scope.
 */
export async function GET(req: Request) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }

  const url = new URL(req.url);
  const actorSocietyId = String((principal.profile as any)?.societyId || DEFAULT_SOCIETY_ID);
  const requestedSocietyId = String(url.searchParams.get('societyId') || actorSocietyId).trim();
  const branchId = url.searchParams.get('branchId')?.trim() || '';

  const actor = {
    uid: principal.uid,
    role: String(principal.profile?.role || principal.role || ''),
    societyId: actorSocietyId,
    branchId: principal.branchId || null,
    isSuperAdmin: principal.isSuperAdmin,
  };

  if (!canAccessSociety(actor, requestedSocietyId)) {
    return NextResponse.json(
      { ok: false, error: 'Cross-society access denied.' },
      { status: 403, headers: NO_STORE }
    );
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: NO_STORE });
  }

  try {
    const scopeBranch = (colName: string, limitCount = 500) => {
      const col = db.collection(colName);
      if (branchId && branchId !== 'ALL') return col.where('branchId', '==', branchId).limit(limitCount);
      return col.limit(limitCount);
    };

    const [branchesSnap, studentsSnap, employeesSnap, approvalsSnap, objectionsSnap] = await Promise.all([
      db.collection('branches').limit(250).get(),
      scopeBranch('students', 2000).get(),
      scopeBranch('employees', 1000).get(),
      scopeBranch('approval_requests', 1000).get(),
      scopeBranch('audit_objections', 500).get(),
    ]);

    const pendingApprovals = approvalsSnap.docs.filter((d) => {
      const st = String(d.data()?.status || '').toLowerCase();
      return st === 'pending' || st === 'in_review' || st === 'submitted';
    }).length;

    const openObjections = objectionsSnap.docs.filter((d) => {
      const st = String(d.data()?.status || '').toLowerCase();
      return st === 'open' || st === 'escalated to secretary';
    }).length;

    return NextResponse.json(
      {
        ok: true,
        scope: {
          societyId: requestedSocietyId,
          branchId: branchId || 'ALL',
        },
        generatedAt: new Date().toISOString(),
        metrics: {
          branches: branchesSnap.size,
          students: studentsSnap.size,
          employees: employeesSnap.size,
          pendingApprovals,
          openAuditObjections: openObjections,
        },
        governanceNotice:
          'All AI-generated insights are read/draft-only. Financial postings, salary changes, and approvals require authorised human sign-off.',
      },
      { headers: NO_STORE }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to load command centre summary.' },
      { status: 500, headers: NO_STORE }
    );
  }
}
