import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  DEFAULT_SOCIETY_ID,
  buildDefaultLicense,
  buildDefaultSociety,
  canAccessSociety,
  type SocietyRecord,
} from '@/lib/tenancy/society-service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

function isPlatformAdmin(principal: NonNullable<Awaited<ReturnType<typeof getRequestPrincipal>>>): boolean {
  const role = String(principal.profile?.role || principal.role || '').toLowerCase().trim();
  return Boolean(principal.isSuperAdmin || role === 'developer' || role === 'superadmin' || role === 'super-admin');
}

export async function GET(req: Request) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const actorSocietyId = String((principal.profile as any)?.societyId || DEFAULT_SOCIETY_ID);
  const actor = {
    uid: principal.uid,
    role: String(principal.profile?.role || principal.role || ''),
    societyId: actorSocietyId,
    isSuperAdmin: principal.isSuperAdmin,
  };

  try {
    const snap = await db.collection('societies').limit(200).get();
    const societies = snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as SocietyRecord))
      .filter((s) => canAccessSociety(actor, s.id));

    return NextResponse.json({ ok: true, societies }, { headers: NO_STORE });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to load societies.' },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function POST(req: Request) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ ok: false, error: 'Authentication required.' }, { status: 401, headers: NO_STORE });
  }
  if (!isPlatformAdmin(principal)) {
    return NextResponse.json(
      { ok: false, error: 'Only platform Developer / Super Admin can create societies.' },
      { status: 403, headers: NO_STORE }
    );
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: 'Database unavailable.' }, { status: 503, headers: NO_STORE });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(body.name || '').trim();
  const code = String(body.code || '').trim();
  const id = String(body.id || `soc_${Date.now()}`).trim().replace(/[^a-zA-Z0-9_-]/g, '_');

  if (!name) {
    return NextResponse.json({ ok: false, error: 'Society name is required.' }, { status: 400, headers: NO_STORE });
  }

  const society = buildDefaultSociety({
    id,
    code: code || `SOC-${id.slice(-4).toUpperCase()}`,
    name,
    defaultFinancialYear: String(body.defaultFinancialYear || '2026-27'),
  });
  const plan = (['starter', 'growth', 'enterprise', 'custom'].includes(String(body.plan))
    ? String(body.plan)
    : 'enterprise') as 'starter' | 'growth' | 'enterprise' | 'custom';
  const license = buildDefaultLicense({
    societyId: society.id,
    plan,
    updatedBy: principal.authEmail || principal.uid,
  });

  try {
    await db.collection('societies').doc(society.id).set(society);
    await db.collection('tenant_licenses').doc(society.id).set(license);
    await db.collection('tenant_audit_logs').add({
      action: 'society.created',
      societyId: society.id,
      actorUid: principal.uid,
      actorEmail: principal.authEmail || '',
      timestamp: new Date().toISOString(),
      details: { name: society.name, plan: license.plan },
    });

    return NextResponse.json({ ok: true, society, license }, { status: 201, headers: NO_STORE });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to create society.' },
      { status: 500, headers: NO_STORE }
    );
  }
}
