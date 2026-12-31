import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';
import {
  MODULE_PUBLISH_ADAPTERS,
  buildPublicationKey,
  detectPublishScenario,
  sanitizeHttpsOrRelative,
  type PublishModuleKey,
  type PublishStatus,
} from '@/lib/universal-website-publisher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PUBLICATIONS_COL = 'website_publications';
const LOGS_COL = 'website_publication_logs';

async function authorize(req: Request, requestedSlug?: string | null) {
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

function normalizeModule(raw: unknown): PublishModuleKey {
  const key = cleanText(raw, 32).toLowerCase() as PublishModuleKey;
  return key in MODULE_PUBLISH_ADAPTERS ? key : 'website';
}

function normalizeStatus(raw: unknown, scheduledFor?: string | null): PublishStatus {
  const s = cleanText(raw, 24).toLowerCase();
  if (s === 'draft' || s === 'pending_approval' || s === 'unpublished' || s === 'published' || s === 'scheduled') {
    if (s === 'published' && scheduledFor) return 'scheduled';
    return s;
  }
  return scheduledFor ? 'scheduled' : 'published';
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const auth = await authorize(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  try {
    const filterModule = cleanText(url.searchParams.get('module'), 32).toLowerCase();
    const filterStatus = cleanText(url.searchParams.get('status'), 24).toLowerCase();

    const snap = await db
      .collection(PUBLICATIONS_COL)
      .where('branchId', '==', auth.tenant.branchId)
      .limit(200)
      .get();

    const allItems = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() || {}) } as Record<string, any>))
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    const stats = {
      total: allItems.length,
      published: allItems.filter((i) => i.status === 'published').length,
      draft: allItems.filter((i) => i.status === 'draft' || i.status === 'incomplete').length,
      scheduled: allItems.filter((i) => i.status === 'scheduled').length,
      unpublished: allItems.filter((i) => i.status === 'unpublished').length,
      failed: allItems.filter((i) => i.status === 'failed').length,
    };

    const items = allItems.filter((i) => {
      if (filterModule && filterModule !== 'all' && i.module !== filterModule) return false;
      if (filterStatus && filterStatus !== 'all' && i.status !== filterStatus) return false;
      return true;
    });

    return NextResponse.json({
      success: true,
      schoolSlug: auth.tenant.slug,
      stats,
      publications: items,
    });
  } catch (err) {
    console.error('[GET /api/website-cms/universal-publish]', err);
    return NextResponse.json({ success: false, error: 'Failed to load publications.' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorize(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  const mod = normalizeModule(body?.module);
  const adapter = MODULE_PUBLISH_ADAPTERS[mod];
  const sourceRecordId = cleanText(body?.sourceRecordId || '', 80) || null;
  const scheduledFor = cleanText(body?.scheduledFor || '', 40) || null;
  const requestedStatus = normalizeStatus(body?.status, scheduledFor);

  const draft = {
    module: mod,
    sourceRecordId,
    titleEn: cleanText(body?.titleEn || '', 180),
    titlePa: cleanText(body?.titlePa || '', 180),
    summaryEn: cleanText(body?.summaryEn || '', 500),
    summaryPa: cleanText(body?.summaryPa || '', 500),
    bodyEn: cleanText(body?.bodyEn || '', 4000),
    bodyPa: cleanText(body?.bodyPa || '', 4000),
    category: cleanText(body?.category || adapter.defaultCategory, 48),
    destinationPath: sanitizeHttpsOrRelative(body?.destinationPath || adapter.defaultDestination, 240) || adapter.defaultDestination,
    mediaUrl: sanitizeHttpsOrRelative(body?.mediaUrl || '', 500),
    seoTitle: cleanText(body?.seoTitle || '', 120),
    seoDescription: cleanText(body?.seoDescription || '', 260),
    scheduledFor,
  };

  if (!draft.titleEn) {
    return NextResponse.json({ success: false, error: 'Title (English) is required.' }, { status: 400 });
  }

  const { scenario, missingFields } = detectPublishScenario(draft);
  const effectiveStatus: PublishStatus =
    requestedStatus === 'published' && missingFields.length > 0 ? 'incomplete' : requestedStatus;

  const now = new Date().toISOString();
  const actor =
    auth.principal.profile?.displayName ||
    auth.principal.profile?.name ||
    auth.principal.authEmail ||
    auth.principal.uid;

  // Idempotent document ID when linked to an ERP source record (prevents duplicates!)
  const docId =
    cleanText(body?.id || '', 120) ||
    buildPublicationKey(auth.tenant.branchId, mod, sourceRecordId);

  const record = {
    ...draft,
    branchId: auth.tenant.branchId,
    schoolSlug: auth.tenant.slug,
    scenario,
    missingFields,
    status: effectiveStatus,
    publishedAt: effectiveStatus === 'published' ? now : null,
    updatedAt: now,
    updatedBy: actor,
    sourceModuleLabel: adapter.label,
  };

  try {
    await db.collection(PUBLICATIONS_COL).doc(docId).set(record, { merge: true });
    await db.collection(LOGS_COL).add({
      publicationId: docId,
      branchId: auth.tenant.branchId,
      schoolSlug: auth.tenant.slug,
      module: mod,
      sourceRecordId,
      scenario,
      status: effectiveStatus,
      actor,
      at: now,
      note: effectiveStatus === 'incomplete'
        ? `Missing required fields: ${missingFields.join(', ')}`
        : `Status set to ${effectiveStatus}`,
    });

    return NextResponse.json({
      success: true,
      id: docId,
      publication: { id: docId, ...record },
    });
  } catch (err) {
    console.error('[POST /api/website-cms/universal-publish]', err);
    return NextResponse.json({ success: false, error: 'Failed to save publication.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorize(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const id = cleanText(body?.id || '', 120);
  if (!id) return NextResponse.json({ success: false, error: 'Publication id is required.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  const ref = db.collection(PUBLICATIONS_COL).doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.branchId !== auth.tenant.branchId) {
    return NextResponse.json({ success: false, error: 'Publication not found.' }, { status: 404 });
  }

  // Optimistic concurrency guard: reject stale cross-system updates with HTTP 409 Conflict.
  const expectedUpdatedAt = cleanText(body?.expectedUpdatedAt || '', 64);
  const currentUpdatedAt = cleanText(snap.data()?.updatedAt || '', 64);
  if (expectedUpdatedAt && currentUpdatedAt && expectedUpdatedAt !== currentUpdatedAt) {
    return NextResponse.json(
      {
        success: false,
        error: 'Conflict detected: this publication was modified elsewhere. Refresh and retry.',
        code: 'VERSION_CONFLICT',
        currentUpdatedAt,
        updatedBy: cleanText(snap.data()?.updatedBy || '', 160),
      },
      { status: 409 }
    );
  }

  const nextStatus = normalizeStatus(body?.status);
  const now = new Date().toISOString();
  const actor = auth.principal.profile?.displayName || auth.principal.authEmail || auth.principal.uid;

  await ref.set(
    {
      status: nextStatus,
      ...(nextStatus === 'published' ? { publishedAt: now } : {}),
      updatedAt: now,
      updatedBy: actor,
    },
    { merge: true }
  );

  await db.collection(LOGS_COL).add({
    publicationId: id,
    branchId: auth.tenant.branchId,
    schoolSlug: auth.tenant.slug,
    module: snap.data()?.module || 'website',
    status: nextStatus,
    actor,
    at: now,
    note: `Updated status to ${nextStatus}`,
  });

  return NextResponse.json({ success: true, id, status: nextStatus, updatedAt: now });
}

export async function DELETE(req: Request) {
  const url = new URL(req.url);
  const auth = await authorize(req, url.searchParams.get('school'));
  if (!auth.ok) return auth.response;

  const id = cleanText(url.searchParams.get('id') || '', 120);
  if (!id) return NextResponse.json({ success: false, error: 'Publication id is required.' }, { status: 400 });

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  const ref = db.collection(PUBLICATIONS_COL).doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.branchId !== auth.tenant.branchId) {
    return NextResponse.json({ success: false, error: 'Publication not found.' }, { status: 404 });
  }

  await ref.delete();
  return NextResponse.json({ success: true, id });
}
