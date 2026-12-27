import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTION = 'website_automations';

async function authorizeSchool(req: Request, requestedSlug?: string | null) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return {
      ok: false as const,
      response: NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 }),
    };
  }
  const isCentral = principal.isSuperAdmin || principal.isAdmin;
  const userKeys = [
    principal.uid,
    principal.authEmail,
    principal.profile?.branchId,
    principal.profile?.branchCode,
  ].filter(Boolean) as string[];
  const tenants = await listAuthorizedSchoolTenants(userKeys, isCentral);
  const slug = cleanText(requestedSlug, 80).toLowerCase();
  const tenant = slug ? tenants.find((t) => t.slug === slug) : tenants[0];
  if (!tenant) {
    return {
      ok: false as const,
      response: NextResponse.json({ success: false, error: 'Not authorized for this school.' }, { status: 403 }),
    };
  }
  return { ok: true as const, principal, tenant };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const snap = await db
      .collection(COLLECTION)
      .where('branchId', '==', auth.tenant.branchId)
      .limit(100)
      .get();

    const automations = snap.docs
      .map((d) => {
        const r = d.data() || {};
        return {
          id: d.id,
          name: cleanText(r.name, 140),
          trigger: cleanText(r.trigger, 100),
          action: cleanText(r.action, 200),
          enabled: r.enabled !== false,
          lastRunAt: cleanText(r.lastRunAt, 64) || null,
          lastStatus: cleanText(r.lastStatus || 'idle', 40),
          updatedAt: cleanText(r.updatedAt, 64),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({ success: true, schoolSlug: auth.tenant.slug, automations });
  } catch (err) {
    console.error('[GET /api/website-cms/automations]', err);
    return NextResponse.json({ success: false, error: 'Failed to load automations.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const name = cleanText(body?.name, 140);
  const trigger = cleanText(body?.trigger, 100);
  const action = cleanText(body?.action, 200);
  if (!name || !trigger || !action) {
    return NextResponse.json({ success: false, error: 'Name, trigger, and action are required.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const now = new Date().toISOString();
    const record = {
      schoolSlug: auth.tenant.slug,
      branchId: auth.tenant.branchId,
      name,
      trigger,
      action,
      enabled: body?.enabled !== false,
      lastRunAt: null,
      lastStatus: 'idle',
      updatedAt: now,
      updatedBy: auth.principal.authEmail || auth.principal.uid,
    };
    const ref = await db.collection(COLLECTION).add(record);
    return NextResponse.json({ success: true, id: ref.id, automation: { id: ref.id, ...record } }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/website-cms/automations]', err);
    return NextResponse.json({ success: false, error: 'Failed to create automation rule.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const id = cleanText(body?.id, 120);
  if (!id) return NextResponse.json({ success: false, error: 'Missing automation id.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const ref = db.collection(COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'Automation not found.' }, { status: 404 });
    if (String(snap.data()?.branchId || '') !== auth.tenant.branchId) {
      return NextResponse.json({ success: false, error: 'Forbidden.' }, { status: 403 });
    }

    const patch: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
      updatedBy: auth.principal.authEmail || auth.principal.uid,
    };
    if (typeof body?.enabled === 'boolean') patch.enabled = body.enabled;
    if (body?.manualRun === true) {
      patch.lastRunAt = new Date().toISOString();
      patch.lastStatus = 'manual_override_logged';
    }

    await ref.update(patch);
    return NextResponse.json({ success: true, id, patch });
  } catch (err) {
    console.error('[PATCH /api/website-cms/automations]', err);
    return NextResponse.json({ success: false, error: 'Failed to update automation.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const id = cleanText(url.searchParams.get('id'), 120);
  if (!id) return NextResponse.json({ success: false, error: 'Missing automation id.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const ref = db.collection(COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'Automation not found.' }, { status: 404 });
    if (String(snap.data()?.branchId || '') !== auth.tenant.branchId) {
      return NextResponse.json({ success: false, error: 'Forbidden.' }, { status: 403 });
    }
    await ref.delete();
    return NextResponse.json({ success: true, id });
  } catch (err) {
    console.error('[DELETE /api/website-cms/automations]', err);
    return NextResponse.json({ success: false, error: 'Failed to delete automation.' }, { status: 500 });
  }
}
