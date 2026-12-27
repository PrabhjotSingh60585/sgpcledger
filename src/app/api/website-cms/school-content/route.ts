import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ContentKind = 'faqs' | 'timeline' | 'achievements';

const COLLECTION_MAP: Record<ContentKind, string> = {
  faqs: 'website_faqs',
  timeline: 'website_timeline',
  achievements: 'website_achievements',
};

function normalizeKind(raw: unknown): ContentKind {
  const k = cleanText(raw, 20).toLowerCase();
  if (k === 'timeline' || k === 'achievements') return k;
  return 'faqs';
}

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
    const [faqSnap, tlSnap, achSnap] = await Promise.all([
      db.collection(COLLECTION_MAP.faqs).where('branchId', '==', auth.tenant.branchId).limit(100).get(),
      db.collection(COLLECTION_MAP.timeline).where('branchId', '==', auth.tenant.branchId).limit(100).get(),
      db.collection(COLLECTION_MAP.achievements).where('branchId', '==', auth.tenant.branchId).limit(100).get(),
    ]);

    const mapDoc = (d: FirebaseFirestore.QueryDocumentSnapshot) => ({ id: d.id, ...(d.data() || {}) });
    return NextResponse.json({
      success: true,
      schoolSlug: auth.tenant.slug,
      faqs: faqSnap.docs.map(mapDoc),
      timeline: tlSnap.docs.map(mapDoc),
      achievements: achSnap.docs.map(mapDoc),
    });
  } catch (err) {
    console.error('[GET /api/website-cms/school-content]', err);
    return NextResponse.json({ success: false, error: 'Failed to load school content.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const kind = normalizeKind(body?.kind);
  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  const now = new Date().toISOString();
  const base = {
    schoolSlug: auth.tenant.slug,
    branchId: auth.tenant.branchId,
    published: body?.published !== false,
    updatedAt: now,
    updatedBy: auth.principal.authEmail || auth.principal.uid,
  };

  let record: Record<string, unknown>;
  if (kind === 'faqs') {
    const questionEn = cleanText(body?.questionEn, 240);
    const answerEn = cleanText(body?.answerEn, 1200);
    if (!questionEn || !answerEn) {
      return NextResponse.json({ success: false, error: 'English question and answer are required.' }, { status: 400 });
    }
    record = {
      ...base,
      category: cleanText(body?.category || 'General', 60),
      questionEn,
      questionPa: cleanText(body?.questionPa, 240),
      answerEn,
      answerPa: cleanText(body?.answerPa, 1200),
    };
  } else {
    const titleEn = cleanText(body?.titleEn, 180);
    const year = cleanText(body?.year, 20);
    if (!titleEn || !year) {
      return NextResponse.json({ success: false, error: 'Year and English title are required.' }, { status: 400 });
    }
    record = {
      ...base,
      year,
      category: cleanText(body?.category || (kind === 'achievements' ? 'Academic' : 'Milestone'), 60),
      titleEn,
      titlePa: cleanText(body?.titlePa, 180),
      descriptionEn: cleanText(body?.descriptionEn, 800),
      descriptionPa: cleanText(body?.descriptionPa, 800),
    };
  }

  try {
    const ref = await db.collection(COLLECTION_MAP[kind]).add(record);
    return NextResponse.json({ success: true, kind, id: ref.id, item: { id: ref.id, ...record } }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/website-cms/school-content]', err);
    return NextResponse.json({ success: false, error: 'Failed to save item.' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const auth = await authorizeSchool(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const kind = normalizeKind(url.searchParams.get('kind'));
  const id = cleanText(url.searchParams.get('id'), 120);
  if (!id) return NextResponse.json({ success: false, error: 'Missing id.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const ref = db.collection(COLLECTION_MAP[kind]).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ success: false, error: 'Item not found.' }, { status: 404 });
    if (String(snap.data()?.branchId || '') !== auth.tenant.branchId) {
      return NextResponse.json({ success: false, error: 'Forbidden.' }, { status: 403 });
    }
    await ref.delete();
    return NextResponse.json({ success: true, kind, id });
  } catch (err) {
    console.error('[DELETE /api/website-cms/school-content]', err);
    return NextResponse.json({ success: false, error: 'Failed to delete item.' }, { status: 500 });
  }
}
