import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { sanitizeHttpUrl } from '@/lib/baskps-cms-schema';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTION = 'website_media';
const ALLOWED_CATEGORIES = new Set([
  'campus',
  'classroom',
  'academics',
  'sports',
  'music_arts',
  'events',
  'notices',
  'documents',
  'branding',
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
      .limit(300)
      .get();

    const urlCounts = new Map<string, number>();
    const assets = snap.docs
      .map((d) => {
        const r = d.data() || {};
        const assetUrl = cleanText(r.url, 400);
        if (assetUrl) urlCounts.set(assetUrl, (urlCounts.get(assetUrl) || 0) + 1);
        return {
          id: d.id,
          url: assetUrl,
          titleEn: cleanText(r.titleEn, 160),
          titlePa: cleanText(r.titlePa, 160),
          altText: cleanText(r.altText, 240),
          category: cleanText(r.category || 'campus', 40),
          mediaType: r.mediaType === 'video' ? 'video' : r.mediaType === 'document' ? 'document' : 'image',
          focalPoint: cleanText(r.focalPoint || 'center', 24),
          consentVerified: r.consentVerified === true,
          usedIn: Array.isArray(r.usedIn) ? r.usedIn.map((u: unknown) => cleanText(u, 80)) : [],
          createdAt: cleanText(r.createdAt, 64),
        };
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .map((item) => ({
        ...item,
        isDuplicate: Boolean(item.url && (urlCounts.get(item.url) || 0) > 1),
      }));

    return NextResponse.json({ success: true, schoolSlug: auth.tenant.slug, assets });
  } catch (err) {
    console.error('[GET /api/website-cms/media-library]', err);
    return NextResponse.json({ success: false, error: 'Failed to load media library.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const safeUrl = sanitizeHttpUrl(body?.url, 400);
  if (!safeUrl) {
    return NextResponse.json({ success: false, error: 'Please provide a valid https:// asset URL.' }, { status: 400 });
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    // Duplicate URL detection per branch
    const dupSnap = await db
      .collection(COLLECTION)
      .where('branchId', '==', auth.tenant.branchId)
      .where('url', '==', safeUrl)
      .limit(1)
      .get();
    if (!dupSnap.empty) {
      return NextResponse.json(
        { success: false, duplicate: true, existingId: dupSnap.docs[0].id, error: 'This asset URL is already registered in the media library.' },
        { status: 409 }
      );
    }

    const rawCat = cleanText(body?.category, 40).toLowerCase();
    const category = ALLOWED_CATEGORIES.has(rawCat) ? rawCat : 'campus';
    const mediaType = body?.mediaType === 'video' ? 'video' : body?.mediaType === 'document' ? 'document' : 'image';
    const now = new Date().toISOString();

    const docRef = await db.collection(COLLECTION).add({
      schoolSlug: auth.tenant.slug,
      branchId: auth.tenant.branchId,
      url: safeUrl,
      titleEn: cleanText(body?.titleEn, 160),
      titlePa: cleanText(body?.titlePa, 160),
      altText: cleanText(body?.altText, 240),
      category,
      mediaType,
      focalPoint: cleanText(body?.focalPoint || 'center', 24),
      consentVerified: body?.consentVerified === true,
      usedIn: Array.isArray(body?.usedIn) ? body.usedIn.slice(0, 20).map((u: unknown) => cleanText(u, 80)) : [],
      createdAt: now,
      createdByUid: auth.principal.uid,
    });

    return NextResponse.json({ success: true, id: docRef.id, createdAt: now }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/website-cms/media-library]', err);
    return NextResponse.json({ success: false, error: 'Failed to register media asset.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const id = cleanText(url.searchParams.get('id'), 120);
  if (!id) return NextResponse.json({ success: false, error: 'Missing asset id.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const docRef = db.collection(COLLECTION).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'Asset not found.' }, { status: 404 });
    const data = snap.data() || {};
    if (String(data.branchId || '') !== auth.tenant.branchId) {
      return NextResponse.json({ success: false, error: 'Forbidden.' }, { status: 403 });
    }
    const usedIn = Array.isArray(data.usedIn) ? data.usedIn : [];
    if (usedIn.length > 0) {
      return NextResponse.json(
        { success: false, error: `Asset is currently in use (${usedIn.join(', ')}). Unlink it before deleting.` },
        { status: 409 }
      );
    }
    await docRef.delete();
    return NextResponse.json({ success: true, id });
  } catch (err) {
    console.error('[DELETE /api/website-cms/media-library]', err);
    return NextResponse.json({ success: false, error: 'Failed to delete asset.' }, { status: 500 });
  }
}
