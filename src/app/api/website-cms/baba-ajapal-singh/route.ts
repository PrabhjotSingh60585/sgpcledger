import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getRequestPrincipal } from '@/lib/api-auth';
import {
  BASKPS_ALIAS_SET,
  BASKPS_PRIMARY_BRANCH_ID,
  BASKPS_PUBLIC_CONFIG_DOC,
  BASKPS_SCHOOL_NAME,
  BASKPS_SLUG,
  cleanText,
} from '@/lib/public-school-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function authorizeWebsitePublisher(req: Request) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return { ok: false as const, response: NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 }) };
  }
  const isCentral = principal.isSuperAdmin || principal.isAdmin;
  const userKeys = [
    principal.uid,
    principal.authEmail,
    principal.profile?.branchId,
    principal.profile?.branchCode,
  ]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());
  const isBaskpsBranch = userKeys.some((k) => BASKPS_ALIAS_SET.has(k));

  if (!isCentral && !isBaskpsBranch) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { success: false, error: 'Only BASKPS branch staff or central administrators can manage this website publication.' },
        { status: 403 }
      ),
    };
  }
  return { ok: true as const, principal };
}

export async function GET(req: Request) {
  const auth = await authorizeWebsitePublisher(req);
  if (!auth.ok) return auth.response;

  try {
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
    }

    const [cfgSnap, inqSnap] = await Promise.all([
      db.collection('system_settings').doc(BASKPS_PUBLIC_CONFIG_DOC).get(),
      db.collection('school_inquiries').where('branchId', '==', BASKPS_PRIMARY_BRANCH_ID).limit(200).get(),
    ]);

    const raw = cfgSnap.exists ? cfgSnap.data() || {} : {};
    const config = {
      schoolName: cleanText(raw.schoolName || BASKPS_SCHOOL_NAME, 180),
      punjabiName: cleanText(raw.punjabiName || '', 180),
      city: cleanText(raw.city || 'Nabha', 100),
      address: cleanText(raw.address || '', 300),
      phone: cleanText(raw.phone || '', 40),
      email: cleanText(raw.email || '', 160),
      affiliation: cleanText(raw.affiliation || '', 120),
      currentSession: cleanText(raw.currentSession || '2027-28', 32),
      admissionsOpen: raw.admissionsOpen === true,
      admissionSession: cleanText(raw.admissionSession || '2027-28', 32),
      transportPublished: raw.transportPublished === true,
      transportMinMonthly: Number(raw.transportMinMonthly || 0),
      transportMaxMonthly: Number(raw.transportMaxMonthly || 0),
      seo: {
        metaTitle: cleanText(raw.seo?.metaTitle || '', 120),
        metaDescription: cleanText(raw.seo?.metaDescription || '', 260),
        ogImageUrl: cleanText(raw.seo?.ogImageUrl || '', 300),
      },
      notices: Array.isArray(raw.notices) ? raw.notices : [],
      calendarEvents: Array.isArray(raw.calendarEvents) ? raw.calendarEvents : [],
      updatedAt: raw.updatedAt || null,
      updatedBy: raw.updatedBy || null,
    };

    const inquiries = inqSnap.docs.map((d) => d.data() || {});
    const stats = {
      totalEnquiries: inquiries.length,
      newEnquiries: inquiries.filter((i) => String(i.status || 'New') === 'New').length,
      publishedNotices: config.notices.filter((n: any) => n?.published === true).length,
      publishedEvents: config.calendarEvents.filter((e: any) => e?.published === true).length,
    };

    return NextResponse.json({
      success: true,
      slug: BASKPS_SLUG,
      branchId: BASKPS_PRIMARY_BRANCH_ID,
      config,
      stats,
    });
  } catch (err) {
    console.error('[GET /api/website-cms/baba-ajapal-singh]', err);
    return NextResponse.json({ success: false, error: 'Failed to load website publication config.' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const auth = await authorizeWebsitePublisher(req);
  if (!auth.ok) return auth.response;

  try {
    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });
    }

    const body = await req.json().catch(() => ({}));
    const rawNotices: Array<Record<string, any>> = Array.isArray(body?.notices) ? body.notices : [];
    const rawEvents: Array<Record<string, any>> = Array.isArray(body?.calendarEvents) ? body.calendarEvents : [];

    const transportMin = Math.max(0, Number(body?.transportMinMonthly || 0));
    const transportMax = Math.max(transportMin, Number(body?.transportMaxMonthly || 0));

    const notices = rawNotices.slice(0, 100).map((n, idx) => ({
      id: cleanText(n?.id || `notice-${Date.now()}-${idx}`, 80),
      title: cleanText(n?.title, 200),
      summary: cleanText(n?.summary, 1000),
      category: cleanText(n?.category || 'General', 60),
      published: n?.published === true,
      publishedAt: n?.publishedAt ? cleanText(n.publishedAt, 40) : new Date().toISOString(),
      expiresAt: n?.expiresAt ? cleanText(n.expiresAt, 40) : null,
    })).filter((n) => n.title.length > 0);

    const calendarEvents = rawEvents.slice(0, 100).map((ev, idx) => ({
      id: cleanText(ev?.id || `event-${Date.now()}-${idx}`, 80),
      title: cleanText(ev?.title, 180),
      date: cleanText(ev?.date, 32),
      category: cleanText(ev?.category || 'Academic', 40),
      description: cleanText(ev?.description, 500),
      published: ev?.published === true,
    })).filter((ev) => ev.title.length > 0 && ev.date.length > 0);

    const now = new Date().toISOString();
    const updatedBy =
      auth.principal.profile?.displayName ||
      auth.principal.profile?.name ||
      auth.principal.authEmail ||
      auth.principal.uid;

    const payload = {
      slug: BASKPS_SLUG,
      branchId: BASKPS_PRIMARY_BRANCH_ID,
      schoolName: cleanText(body?.schoolName || BASKPS_SCHOOL_NAME, 180),
      punjabiName: cleanText(body?.punjabiName || '', 180),
      city: cleanText(body?.city || 'Nabha', 100),
      address: cleanText(body?.address || '', 300),
      phone: cleanText(body?.phone || '', 40),
      email: cleanText(body?.email || '', 160),
      affiliation: cleanText(body?.affiliation || '', 120),
      currentSession: cleanText(body?.currentSession || '2027-28', 32),
      admissionsOpen: body?.admissionsOpen === true,
      admissionSession: cleanText(body?.admissionSession || '2027-28', 32),
      transportPublished: body?.transportPublished === true,
      transportMinMonthly: transportMin,
      transportMaxMonthly: transportMax,
      seo: {
        metaTitle: cleanText(body?.seo?.metaTitle || '', 120),
        metaDescription: cleanText(body?.seo?.metaDescription || '', 260),
        ogImageUrl: cleanText(body?.seo?.ogImageUrl || '', 300),
      },
      notices,
      calendarEvents,
      updatedAt: now,
      updatedBy,
    };

    await db.collection('system_settings').doc(BASKPS_PUBLIC_CONFIG_DOC).set(payload, { merge: true });

    return NextResponse.json({ success: true, config: payload });
  } catch (err) {
    console.error('[PUT /api/website-cms/baba-ajapal-singh]', err);
    return NextResponse.json({ success: false, error: 'Failed to save website publication config.' }, { status: 500 });
  }
}
