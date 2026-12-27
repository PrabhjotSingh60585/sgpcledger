import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTION = 'website_next_session_rates';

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

function toAmount(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const session = cleanText(url.searchParams.get('session') || '2027-28', 24) || '2027-28';
  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const docId = `${auth.tenant.branchId}__${session}`;
    const [nextSnap, feeSnap, routeSnap] = await Promise.all([
      db.collection(COLLECTION).doc(docId).get(),
      db.collection('feeStructures').where('branchId', '==', auth.tenant.branchId).limit(100).get().catch(() => null),
      db.collection('transportRoutes').where('branchId', '==', auth.tenant.branchId).limit(100).get().catch(() => null),
    ]);

    const currentFeeStructures = feeSnap
      ? feeSnap.docs.map((d) => {
          const r = d.data() || {};
          return {
            id: d.id,
            className: cleanText(r.className || r.class || r.name || d.id, 60),
            session: cleanText(r.session || r.academicSession || '', 24),
            admissionFee: toAmount(r.admissionFee),
            tuitionMonthly: toAmount(r.tuitionFee ?? r.tuitionMonthly ?? r.monthlyFee),
            annualCharges: toAmount(r.annualCharges ?? r.annualFee),
            otherCharges: toAmount(r.otherCharges ?? r.miscCharges),
          };
        })
      : [];

    const currentTransportRoutes = routeSnap
      ? routeSnap.docs.map((d) => {
          const r = d.data() || {};
          return {
            id: d.id,
            routeName: cleanText(r.routeName || r.name || d.id, 100),
            area: cleanText(r.area || r.endPoint || '', 120),
            stops: cleanText(Array.isArray(r.stops) ? r.stops.join(', ') : r.stops || '', 300),
            monthlyFare: toAmount(r.monthlyFare ?? r.fareBothSides ?? r.fare ?? r.fareOneSide),
            oneWayFare: toAmount(r.fareOneSide ?? r.oneWayFare),
          };
        })
      : [];

    const nextData = nextSnap.exists ? nextSnap.data() || {} : {};
    return NextResponse.json({
      success: true,
      schoolSlug: auth.tenant.slug,
      session,
      published: nextData.published === true,
      updatedAt: nextData.updatedAt || null,
      updatedBy: nextData.updatedBy || null,
      classFees: Array.isArray(nextData.classFees) ? nextData.classFees : [],
      transportRoutes: Array.isArray(nextData.transportRoutes) ? nextData.transportRoutes : [],
      currentFeeStructures,
      currentTransportRoutes,
    });
  } catch (err) {
    console.error('[GET /api/website-cms/next-session-rates]', err);
    return NextResponse.json({ success: false, error: 'Failed to load next-session rates.' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const session = cleanText(body?.session || '2027-28', 24) || '2027-28';
  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  const classFees = (Array.isArray(body?.classFees) ? body.classFees : [])
    .slice(0, 40)
    .map((c: any) => ({
      className: cleanText(c?.className, 60),
      admissionFee: toAmount(c?.admissionFee),
      tuitionMonthly: toAmount(c?.tuitionMonthly),
      annualCharges: toAmount(c?.annualCharges),
      otherCharges: toAmount(c?.otherCharges),
      note: cleanText(c?.note, 200),
    }))
    .filter((c: { className: string }) => c.className.length > 0);

  const transportRoutes = (Array.isArray(body?.transportRoutes) ? body.transportRoutes : [])
    .slice(0, 60)
    .map((r: any) => ({
      routeName: cleanText(r?.routeName, 100),
      area: cleanText(r?.area, 120),
      stops: cleanText(r?.stops, 300),
      monthlyFare: toAmount(r?.monthlyFare),
      oneWayFare: toAmount(r?.oneWayFare),
    }))
    .filter((r: { routeName: string }) => r.routeName.length > 0);

  const now = new Date().toISOString();
  const docId = `${auth.tenant.branchId}__${session}`;
  const record = {
    schoolSlug: auth.tenant.slug,
    branchId: auth.tenant.branchId,
    session,
    published: body?.published !== false,
    classFees,
    transportRoutes,
    updatedAt: now,
    updatedBy: auth.principal.authEmail || auth.principal.uid,
  };

  try {
    await db.collection(COLLECTION).doc(docId).set(record, { merge: false });
    return NextResponse.json({ success: true, ...record });
  } catch (err) {
    console.error('[PUT /api/website-cms/next-session-rates]', err);
    return NextResponse.json({ success: false, error: 'Failed to save next-session rates.' }, { status: 500 });
  }
}
