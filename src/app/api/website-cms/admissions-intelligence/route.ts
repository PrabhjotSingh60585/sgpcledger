import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';
import {
  computeClassAvailability,
  normalizeNonNegativeInt,
  type AdmissionAvailabilityStatus,
  type ClassSeatConfig,
  type SeatDisplayMode,
} from '@/lib/school-admissions-intelligence';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTION = 'school_admission_config';
const ALLOWED_OVERRIDE_STATUSES = new Set<AdmissionAvailabilityStatus>([
  'opening_soon',
  'open',
  'few_left',
  'waiting_list',
  'closed',
]);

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
  const targetSlug = cleanText(requestedSlug, 80).toLowerCase();
  const tenant = targetSlug
    ? tenants.find((t) => t.slug === targetSlug)
    : tenants[0];

  if (!tenant) {
    return {
      ok: false as const,
      response: NextResponse.json({ success: false, error: 'Not authorized for this school website.' }, { status: 403 }),
    };
  }

  return { ok: true as const, principal, tenant };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const session = cleanText(url.searchParams.get('session') || '2027-28', 24).replace(/[^0-9A-Za-z-]/g, '');
  const docId = `${auth.tenant.branchId}_${session}`;

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  }

  try {
    const snap = await db.collection(COLLECTION).doc(docId).get();
    const data = snap.exists ? snap.data() || {} : {};
    const rawClasses = Array.isArray(data.classes) ? data.classes : [];

    // Aggregate admitted student counts read-only by class (zero PII returned).
    const admittedByClass: Record<string, number> = {};
    try {
      const stuSnap = await db
        .collection('students')
        .where('branchId', '==', auth.tenant.branchId)
        .limit(5000)
        .get();
      for (const doc of stuSnap.docs) {
        const s = doc.data() || {};
        if (String(s.status || 'active').toLowerCase() === 'inactive') continue;
        const cls = cleanText(s.class || s.className, 40).toLowerCase();
        if (cls) admittedByClass[cls] = (admittedByClass[cls] || 0) + 1;
      }
    } catch {
      // Fail soft on count aggregation; manual admittedCount in config remains usable.
    }

    const classes = rawClasses.map((item: Record<string, unknown>) => {
      const classCode = cleanText(item.classCode, 40);
      const className = cleanText(item.className || classCode, 80);
      const key = className.toLowerCase();
      const cfg: ClassSeatConfig = {
        classCode,
        className,
        sanctionedSeats: normalizeNonNegativeInt(item.sanctionedSeats, 0),
        reservedSeats: normalizeNonNegativeInt(item.reservedSeats, 0),
        admittedCount: admittedByClass[key] ?? normalizeNonNegativeInt(item.admittedCount, 0),
        waitingListEnabled: item.waitingListEnabled === true,
        displayMode: item.displayMode === 'exact_count' ? 'exact_count' : 'status_only',
        manualOverrideStatus: ALLOWED_OVERRIDE_STATUSES.has(item.manualOverrideStatus as AdmissionAvailabilityStatus)
          ? (item.manualOverrideStatus as AdmissionAvailabilityStatus)
          : null,
        openingDate: cleanText(item.openingDate, 16) || null,
        closingDate: cleanText(item.closingDate, 16) || null,
      };
      return { ...cfg, computed: computeClassAvailability(cfg) };
    });

    return NextResponse.json({
      success: true,
      schoolSlug: auth.tenant.slug,
      session,
      updatedAt: cleanText(data.updatedAt, 64) || null,
      classes,
    });
  } catch (err) {
    console.error('[GET /api/website-cms/admissions-intelligence]', err);
    return NextResponse.json({ success: false, error: 'Failed to load admission intelligence.' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const session = cleanText(body?.session || '2027-28', 24).replace(/[^0-9A-Za-z-]/g, '');
  const docId = `${auth.tenant.branchId}_${session}`;
  const rawClasses = Array.isArray(body?.classes) ? body.classes : [];

  const sanitizedClasses = rawClasses.slice(0, 30).map((item: Record<string, unknown>) => {
    const classCode = cleanText(item?.classCode, 40);
    const className = cleanText(item?.className || classCode, 80);
    const displayMode: SeatDisplayMode = item?.displayMode === 'exact_count' ? 'exact_count' : 'status_only';
    const override = cleanText(item?.manualOverrideStatus, 32) as AdmissionAvailabilityStatus;
    return {
      classCode,
      className,
      sanctionedSeats: normalizeNonNegativeInt(item?.sanctionedSeats, 0),
      reservedSeats: normalizeNonNegativeInt(item?.reservedSeats, 0),
      admittedCount: normalizeNonNegativeInt(item?.admittedCount, 0),
      waitingListEnabled: item?.waitingListEnabled === true,
      displayMode,
      manualOverrideStatus: ALLOWED_OVERRIDE_STATUSES.has(override) ? override : null,
      openingDate: cleanText(item?.openingDate, 16) || null,
      closingDate: cleanText(item?.closingDate, 16) || null,
    };
  }).filter((c: { classCode: string }) => Boolean(c.classCode));

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
  }

  try {
    const now = new Date().toISOString();
    await db.collection(COLLECTION).doc(docId).set(
      {
        schoolSlug: auth.tenant.slug,
        branchId: auth.tenant.branchId,
        session,
        classes: sanitizedClasses,
        updatedAt: now,
        updatedByUid: auth.principal.uid,
      },
      { merge: true }
    );

    return NextResponse.json({
      success: true,
      schoolSlug: auth.tenant.slug,
      session,
      count: sanitizedClasses.length,
      updatedAt: now,
    });
  } catch (err) {
    console.error('[PUT /api/website-cms/admissions-intelligence]', err);
    return NextResponse.json({ success: false, error: 'Failed to save admission seat configuration.' }, { status: 500 });
  }
}
