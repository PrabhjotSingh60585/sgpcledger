import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { sanitizeHttpUrl } from '@/lib/baskps-cms-schema';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTION = 'website_pages';

type PageStatus = 'draft' | 'published' | 'archived';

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

function normalizePageSlug(raw: unknown): string {
  return cleanText(raw, 100)
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-z0-9/-]+/g, '-')
    .replace(/-+/g, '-');
}

function normalizeStatus(raw: unknown): PageStatus {
  const s = cleanText(raw, 20).toLowerCase();
  if (s === 'published' || s === 'archived') return s;
  return 'draft';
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
      .limit(150)
      .get();

    const pages = snap.docs
      .map((d) => {
        const r = d.data() || {};
        const seo = r.seo || {};
        return {
          id: d.id,
          pageSlug: cleanText(r.pageSlug, 100),
          titleEn: cleanText(r.titleEn, 160),
          titlePa: cleanText(r.titlePa, 160),
          status: normalizeStatus(r.status),
          redirectTo: cleanText(r.redirectTo, 300) || null,
          visibleInNav: Boolean(r.visibleInNav),
          sections: Array.isArray(r.sections) ? r.sections : [],
          seo: {
            metaTitle: cleanText(seo.metaTitle, 160),
            metaDescription: cleanText(seo.metaDescription, 320),
            allowIndexing: seo.allowIndexing !== false,
          },
          updatedAt: cleanText(r.updatedAt, 64),
          updatedBy: cleanText(r.updatedBy, 120),
        };
      })
      .sort((a, b) => a.pageSlug.localeCompare(b.pageSlug));

    return NextResponse.json({ success: true, schoolSlug: auth.tenant.slug, pages });
  } catch (err) {
    console.error('[GET /api/website-cms/pages]', err);
    return NextResponse.json({ success: false, error: 'Failed to load dynamic pages.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const pageSlug = normalizePageSlug(body?.pageSlug || body?.titleEn);
  const titleEn = cleanText(body?.titleEn, 160);
  if (!pageSlug || !titleEn) {
    return NextResponse.json({ success: false, error: 'Page URL slug and English title are required.' }, { status: 400 });
  }

  const rawRedirect = cleanText(body?.redirectTo, 300);
  const redirectTo = rawRedirect
    ? rawRedirect.startsWith('/')
      ? rawRedirect
      : sanitizeHttpUrl(rawRedirect, 300)
    : null;

  const status = normalizeStatus(body?.status);
  const rawSections = Array.isArray(body?.sections) ? body.sections.slice(0, 40) : [];
  const sections = rawSections
    .map((sec: unknown, idx: number) => {
      const s = (sec && typeof sec === 'object' ? sec : {}) as Record<string, unknown>;
      return {
        id: cleanText(s.id, 60) || `sec-${idx + 1}`,
        type: cleanText(s.type, 40) || 'content',
        headingEn: cleanText(s.headingEn, 160),
        headingPa: cleanText(s.headingPa, 160),
        visible: s.visible !== false,
      };
    });

  const seoIn = (body?.seo && typeof body.seo === 'object' ? body.seo : {}) as Record<string, unknown>;
  const now = new Date().toISOString();

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const docId = `${auth.tenant.branchId}__${pageSlug.replace(/\//g, '__')}`;
    const existing = await db.collection(COLLECTION).doc(docId).get();
    const record = {
      schoolSlug: auth.tenant.slug,
      branchId: auth.tenant.branchId,
      pageSlug,
      titleEn,
      titlePa: cleanText(body?.titlePa, 160),
      status,
      redirectTo,
      visibleInNav: Boolean(body?.visibleInNav),
      sections,
      seo: {
        metaTitle: cleanText(seoIn.metaTitle, 160),
        metaDescription: cleanText(seoIn.metaDescription, 320),
        allowIndexing: seoIn.allowIndexing !== false,
      },
      updatedAt: now,
      updatedBy: auth.principal.authEmail || auth.principal.uid,
      createdAt: existing.exists ? cleanText(existing.data()?.createdAt, 64) || now : now,
    };

    await db.collection(COLLECTION).doc(docId).set(record, { merge: false });
    return NextResponse.json({ success: true, id: docId, page: { id: docId, ...record } }, { status: existing.exists ? 200 : 201 });
  } catch (err) {
    console.error('[POST /api/website-cms/pages]', err);
    return NextResponse.json({ success: false, error: 'Failed to save page.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const id = cleanText(url.searchParams.get('id'), 160);
  if (!id) return NextResponse.json({ success: false, error: 'Missing page id.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const ref = db.collection(COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'Page not found.' }, { status: 404 });
    if (String(snap.data()?.branchId || '') !== auth.tenant.branchId) {
      return NextResponse.json({ success: false, error: 'Forbidden.' }, { status: 403 });
    }
    await ref.delete();
    return NextResponse.json({ success: true, id });
  } catch (err) {
    console.error('[DELETE /api/website-cms/pages]', err);
    return NextResponse.json({ success: false, error: 'Failed to delete page.' }, { status: 500 });
  }
}
