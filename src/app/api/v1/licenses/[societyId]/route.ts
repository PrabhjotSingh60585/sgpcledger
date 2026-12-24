import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  ALL_EDULEDGER_MODULES,
  DEFAULT_SOCIETY_ID,
  canAccessSociety,
  type EduLedgerModuleId,
  type TenantLicenseRecord,
} from '@/lib/tenancy/society-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function isPlatformAdmin(principal: NonNullable<Awaited<ReturnType<typeof getRequestPrincipal>>>): boolean {
  const role = String(principal.profile?.role || principal.role || '').toLowerCase().trim();
  return Boolean(principal.isSuperAdmin || role === 'developer' || role === 'superadmin' || role === 'super-admin');
}

export async function GET(
  req: Request,
  context: { params: Promise<{ societyId: string }> }
) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }

  const { societyId } = await context.params;
  const actor = {
    uid: principal.uid,
    role: String(principal.profile?.role || principal.role || ''),
    societyId: String((principal.profile as any)?.societyId || DEFAULT_SOCIETY_ID),
    isSuperAdmin: principal.isSuperAdmin,
  };

  if (!canAccessSociety(actor, societyId)) {
    return NextResponse.json(
      { ok: false, error: 'Cross-society license access denied.' },
      { status: 403, headers: NO_STORE }
    );
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: NO_STORE });
  }

  try {
    const snap = await db.collection('tenant_licenses').doc(societyId).get();
    if (!snap.exists) {
      return NextResponse.json({ ok: false, error: 'License not found.' }, { status: 404, headers: NO_STORE });
    }
    return NextResponse.json({ ok: true, license: snap.data() as TenantLicenseRecord }, { headers: NO_STORE });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to load license.' },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ societyId: string }> }
) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }
  if (!isPlatformAdmin(principal)) {
    return NextResponse.json(
      { ok: false, error: 'Only platform Developer / Super Admin can update licenses.' },
      { status: 403, headers: NO_STORE }
    );
  }

  const { societyId } = await context.params;
  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const body = (await req.json().catch(() => ({}))) as Partial<TenantLicenseRecord>;
  const updates: Partial<TenantLicenseRecord> = {
    updatedBy: principal.authEmail || principal.uid,
    updatedAt: new Date().toISOString(),
  };

  if (body.plan && ['starter', 'growth', 'enterprise', 'custom'].includes(body.plan)) updates.plan = body.plan;
  if (body.status && ['active', 'grace', 'expired', 'suspended'].includes(body.status)) updates.status = body.status;
  if (typeof body.maxInstitutions === 'number' && body.maxInstitutions > 0) updates.maxInstitutions = Math.floor(body.maxInstitutions);
  if (typeof body.maxBranches === 'number' && body.maxBranches > 0) updates.maxBranches = Math.floor(body.maxBranches);
  if (typeof body.maxStudents === 'number' && body.maxStudents > 0) updates.maxStudents = Math.floor(body.maxStudents);
  if (typeof body.aiMonthlyTokenCap === 'number' && body.aiMonthlyTokenCap >= 0) updates.aiMonthlyTokenCap = Math.floor(body.aiMonthlyTokenCap);
  if (typeof body.validFrom === 'string') updates.validFrom = body.validFrom;
  if (typeof body.validUntil === 'string') updates.validUntil = body.validUntil;
  if (Array.isArray(body.enabledModules)) {
    updates.enabledModules = body.enabledModules.filter((m): m is EduLedgerModuleId =>
      ALL_EDULEDGER_MODULES.includes(m as EduLedgerModuleId)
    );
  }

  try {
    await db.collection('tenant_licenses').doc(societyId).set({ societyId, ...updates }, { merge: true });
    await db.collection('tenant_audit_logs').add({
      action: 'license.updated',
      societyId,
      actorUid: principal.uid,
      actorEmail: principal.authEmail || '',
      timestamp: updates.updatedAt,
      details: updates,
    });
    const updated = await db.collection('tenant_licenses').doc(societyId).get();
    return NextResponse.json({ ok: true, license: updated.data() }, { headers: NO_STORE });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to update license.' },
      { status: 500, headers: NO_STORE }
    );
  }
}
