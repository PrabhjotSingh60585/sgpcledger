import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { sanitizeHttpUrl } from '@/lib/baskps-cms-schema';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTION = 'website_campaigns';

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

function makeSlug(raw: unknown): string {
  return cleanText(raw, 80)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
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

    const today = new Date().toISOString().slice(0, 10);
    const campaigns = snap.docs
      .map((d) => {
        const r = d.data() || {};
        const startDate = cleanText(r.startDate, 16) || null;
        const endDate = cleanText(r.endDate, 16) || null;
        let status: 'scheduled' | 'active' | 'ended' = 'active';
        if (startDate && today < startDate) status = 'scheduled';
        else if (endDate && today > endDate) status = 'ended';
        return {
          id: d.id,
          name: cleanText(r.name, 140),
          slug: cleanText(r.slug, 80),
          utmSource: cleanText(r.utmSource || 'website', 60),
          utmMedium: cleanText(r.utmMedium || 'campaign', 60),
          targetUrl: cleanText(r.targetUrl || auth.tenant.defaultWebsiteUrl, 300),
          trackedUrl: cleanText(r.trackedUrl, 400),
          startDate,
          endDate,
          status,
          createdAt: cleanText(r.createdAt, 64),
        };
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

    return NextResponse.json({ success: true, schoolSlug: auth.tenant.slug, campaigns });
  } catch (err) {
    console.error('[GET /api/website-cms/campaigns]', err);
    return NextResponse.json({ success: false, error: 'Failed to load campaigns.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const name = cleanText(body?.name, 140);
  const slug = makeSlug(body?.slug || name);
  if (!name || !slug) {
    return NextResponse.json({ success: false, error: 'Campaign name is required.' }, { status: 400 });
  }

  const utmSource = cleanText(body?.utmSource || 'website', 60);
  const utmMedium = cleanText(body?.utmMedium || 'campaign', 60);
  const baseUrl = sanitizeHttpUrl(body?.targetUrl || auth.tenant.defaultWebsiteUrl, 300) || auth.tenant.defaultWebsiteUrl;
  const separator = baseUrl.includes('?') ? '&' : '?';
  const trackedUrl = `${baseUrl}${separator}utm_source=${encodeURIComponent(utmSource)}&utm_medium=${encodeURIComponent(utmMedium)}&utm_campaign=${encodeURIComponent(slug)}`;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const now = new Date().toISOString();
    const ref = await db.collection(COLLECTION).add({
      schoolSlug: auth.tenant.slug,
      branchId: auth.tenant.branchId,
      name,
      slug,
      utmSource,
      utmMedium,
      targetUrl: baseUrl,
      trackedUrl,
      startDate: cleanText(body?.startDate, 16) || null,
      endDate: cleanText(body?.endDate, 16) || null,
      createdAt: now,
      createdByUid: auth.principal.uid,
    });
    return NextResponse.json({ success: true, id: ref.id, trackedUrl }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/website-cms/campaigns]', err);
    return NextResponse.json({ success: false, error: 'Failed to create campaign.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const id = cleanText(url.searchParams.get('id'), 120);
  if (!id) return NextResponse.json({ success: false, error: 'Missing campaign id.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const ref = db.collection(COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'Campaign not found.' }, { status: 404 });
    if (String(snap.data()?.branchId || '') !== auth.tenant.branchId) {
      return NextResponse.json({ success: false, error: 'Forbidden.' }, { status: 403 });
    }
    await ref.delete();
    return NextResponse.json({ success: true, id });
  } catch (err) {
    console.error('[DELETE /api/website-cms/campaigns]', err);
    return NextResponse.json({ success: false, error: 'Failed to delete campaign.' }, { status: 500 });
  }
}
