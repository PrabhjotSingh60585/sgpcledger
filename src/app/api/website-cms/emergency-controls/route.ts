import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CONTROLS_COLLECTION = 'website_emergency_controls';
const AUDIT_COLLECTION = 'website_audit_logs';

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
  return { ok: true as const, principal, tenant, isCentral };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  }

  try {
    const snap = await db.collection(CONTROLS_COLLECTION).doc(auth.tenant.branchId).get();
    const d = snap.exists ? snap.data() || {} : {};
    return NextResponse.json({
      success: true,
      schoolSlug: auth.tenant.slug,
      canEdit: auth.isCentral,
      controls: {
        maintenanceMode: d.maintenanceMode === true,
        enquiriesPaused: d.enquiriesPaused === true,
        maintenanceMessageEn: cleanText(d.maintenanceMessageEn, 400),
        maintenanceMessagePa: cleanText(d.maintenanceMessagePa, 400),
        updatedAt: cleanText(d.updatedAt, 64) || null,
        updatedByEmail: cleanText(d.updatedByEmail, 160) || null,
      },
    });
  } catch (err) {
    console.error('[GET /api/website-cms/emergency-controls]', err);
    return NextResponse.json({ success: false, error: 'Failed to load emergency controls.' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  if (!auth.isCentral) {
    return NextResponse.json(
      { success: false, error: 'Only central administrators can change emergency website controls.' },
      { status: 403 }
    );
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  }

  try {
    const docRef = db.collection(CONTROLS_COLLECTION).doc(auth.tenant.branchId);
    const prevSnap = await docRef.get();
    const prev = prevSnap.exists ? prevSnap.data() || {} : {};
    const now = new Date().toISOString();

    const next = {
      schoolSlug: auth.tenant.slug,
      branchId: auth.tenant.branchId,
      maintenanceMode: body?.maintenanceMode === true,
      enquiriesPaused: body?.enquiriesPaused === true,
      maintenanceMessageEn: cleanText(body?.maintenanceMessageEn, 400),
      maintenanceMessagePa: cleanText(body?.maintenanceMessagePa, 400),
      updatedAt: now,
      updatedByUid: auth.principal.uid,
      updatedByEmail: auth.principal.authEmail || '',
    };

    await docRef.set(next, { merge: true });

    // Append-only governance audit record
    await db.collection(AUDIT_COLLECTION).add({
      action: 'emergency_controls_updated',
      schoolSlug: auth.tenant.slug,
      branchId: auth.tenant.branchId,
      actorUid: auth.principal.uid,
      actorEmail: auth.principal.authEmail || '',
      before: {
        maintenanceMode: prev.maintenanceMode === true,
        enquiriesPaused: prev.enquiriesPaused === true,
      },
      after: {
        maintenanceMode: next.maintenanceMode,
        enquiriesPaused: next.enquiriesPaused,
      },
      timestamp: now,
    });

    return NextResponse.json({ success: true, controls: next });
  } catch (err) {
    console.error('[PUT /api/website-cms/emergency-controls]', err);
    return NextResponse.json({ success: false, error: 'Failed to save emergency controls.' }, { status: 500 });
  }
}
