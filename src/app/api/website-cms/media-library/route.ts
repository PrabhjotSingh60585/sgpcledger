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
const ALLOWED_STATUSES = new Set(['draft', 'approved', 'published', 'archived']);
const ALLOWED_FOCAL_POINTS = new Set([
  'center',
  'center top',
  'center bottom',
  'left center',
  'right center',
  'top left',
  'top right',
]);
const MAX_HISTORY_ENTRIES = 25;

type MediaStatus = 'draft' | 'approved' | 'published' | 'archived';

interface HistoryEntry {
  at: string;
  byUid: string;
  byEmail: string;
  action: string;
  status: MediaStatus;
  snapshot?: {
    url: string;
    mobileUrl?: string;
    posterUrl?: string;
    focalPoint: string;
    fitMode: 'cover' | 'contain';
    overlayOpacity: number;
    altText: string;
    titleEn: string;
    titlePa: string;
  };
}

function normalizeStatus(raw: unknown): MediaStatus {
  const s = cleanText(raw, 24).toLowerCase();
  return ALLOWED_STATUSES.has(s) ? (s as MediaStatus) : 'draft';
}

function normalizeFocal(raw: unknown): string {
  const f = cleanText(raw, 32).toLowerCase();
  return ALLOWED_FOCAL_POINTS.has(f) ? f : 'center';
}

function normalizeOverlay(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0.35;
  return Math.max(0, Math.min(0.9, Math.round(n * 100) / 100));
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
        const history: HistoryEntry[] = Array.isArray(r.history)
          ? r.history.slice(-MAX_HISTORY_ENTRIES)
          : [];
        return {
          id: d.id,
          url: assetUrl,
          mobileUrl: cleanText(r.mobileUrl, 400),
          posterUrl: cleanText(r.posterUrl, 400),
          titleEn: cleanText(r.titleEn, 160),
          titlePa: cleanText(r.titlePa, 160),
          altText: cleanText(r.altText, 240),
          category: cleanText(r.category || 'campus', 40),
          mediaType: r.mediaType === 'video' ? 'video' : r.mediaType === 'document' ? 'document' : 'image',
          focalPoint: normalizeFocal(r.focalPoint),
          fitMode: r.fitMode === 'contain' ? 'contain' : 'cover',
          overlayOpacity: normalizeOverlay(r.overlayOpacity),
          aspectRatio: cleanText(r.aspectRatio || '4:3', 24),
          resolution: cleanText(r.resolution, 40),
          fileSizeLabel: cleanText(r.fileSizeLabel, 32),
          assignedSlot: cleanText(r.assignedSlot, 80),
          status: normalizeStatus(r.status),
          approvedBy: cleanText(r.approvedBy, 120),
          approvedAt: cleanText(r.approvedAt, 64),
          consentVerified: r.consentVerified === true,
          usedIn: Array.isArray(r.usedIn) ? r.usedIn.map((u: unknown) => cleanText(u, 80)) : [],
          historyCount: history.length,
          lastAction: history.length ? history[history.length - 1].action : 'registered',
          canRollback: history.some((h) => h.snapshot && (h.status === 'approved' || h.status === 'published')),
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

  const mobileUrl = body?.mobileUrl ? sanitizeHttpUrl(body.mobileUrl, 400) : '';
  const posterUrl = body?.posterUrl ? sanitizeHttpUrl(body.posterUrl, 400) : '';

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
    const focalPoint = normalizeFocal(body?.focalPoint);
    const fitMode: 'cover' | 'contain' = body?.fitMode === 'contain' ? 'contain' : 'cover';
    const overlayOpacity = normalizeOverlay(body?.overlayOpacity);
    const titleEn = cleanText(body?.titleEn, 160);
    const titlePa = cleanText(body?.titlePa, 160);
    const altText = cleanText(body?.altText, 240);

    const initialHistory: HistoryEntry[] = [
      {
        at: now,
        byUid: auth.principal.uid,
        byEmail: cleanText(auth.principal.authEmail, 120),
        action: 'registered_draft',
        status: 'draft',
        snapshot: { url: safeUrl, mobileUrl, posterUrl, focalPoint, fitMode, overlayOpacity, altText, titleEn, titlePa },
      },
    ];

    // Strict Manual Media Rule: ALL new uploads start in 'draft' — never auto-published!
    const docRef = await db.collection(COLLECTION).add({
      schoolSlug: auth.tenant.slug,
      branchId: auth.tenant.branchId,
      url: safeUrl,
      mobileUrl,
      posterUrl,
      titleEn,
      titlePa,
      altText,
      category,
      mediaType,
      focalPoint,
      fitMode,
      overlayOpacity,
      aspectRatio: cleanText(body?.aspectRatio || '4:3', 24),
      resolution: cleanText(body?.resolution, 40),
      fileSizeLabel: cleanText(body?.fileSizeLabel, 32),
      assignedSlot: cleanText(body?.assignedSlot, 80),
      status: 'draft',
      approvedBy: '',
      approvedAt: '',
      consentVerified: body?.consentVerified === true,
      usedIn: Array.isArray(body?.usedIn) ? body.usedIn.slice(0, 20).map((u: unknown) => cleanText(u, 80)) : [],
      history: initialHistory,
      createdAt: now,
      createdByUid: auth.principal.uid,
    });

    return NextResponse.json({ success: true, id: docRef.id, status: 'draft', createdAt: now }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/website-cms/media-library]', err);
    return NextResponse.json({ success: false, error: 'Failed to register media asset.' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.schoolSlug || body?.school);
  if (!auth.ok) return auth.response;

  const id = cleanText(body?.id, 120);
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

    const now = new Date().toISOString();
    const action = cleanText(body?.action || 'update', 32).toLowerCase();
    const history: HistoryEntry[] = Array.isArray(data.history) ? [...data.history] : [];
    const currentStatus = normalizeStatus(data.status);

    const patch: Record<string, unknown> = { updatedAt: now, updatedByUid: auth.principal.uid };
    let nextStatus: MediaStatus = currentStatus;
    let historyAction = 'updated_metadata';

    if (action === 'rollback') {
      const prev = [...history].reverse().find((h) => h.snapshot && (h.status === 'approved' || h.status === 'published'));
      if (!prev || !prev.snapshot) {
        return NextResponse.json({ success: false, error: 'No previous approved version found to restore.' }, { status: 409 });
      }
      patch.url = prev.snapshot.url;
      patch.mobileUrl = prev.snapshot.mobileUrl || '';
      patch.posterUrl = prev.snapshot.posterUrl || '';
      patch.focalPoint = prev.snapshot.focalPoint;
      patch.fitMode = prev.snapshot.fitMode;
      patch.overlayOpacity = prev.snapshot.overlayOpacity;
      patch.altText = prev.snapshot.altText;
      patch.titleEn = prev.snapshot.titleEn;
      patch.titlePa = prev.snapshot.titlePa;
      nextStatus = 'approved';
      patch.status = nextStatus;
      historyAction = 'rollback_to_approved';
    } else {
      if (body?.titleEn !== undefined) patch.titleEn = cleanText(body.titleEn, 160);
      if (body?.titlePa !== undefined) patch.titlePa = cleanText(body.titlePa, 160);
      if (body?.altText !== undefined) patch.altText = cleanText(body.altText, 240);
      if (body?.focalPoint !== undefined) patch.focalPoint = normalizeFocal(body.focalPoint);
      if (body?.fitMode !== undefined) patch.fitMode = body.fitMode === 'contain' ? 'contain' : 'cover';
      if (body?.overlayOpacity !== undefined) patch.overlayOpacity = normalizeOverlay(body.overlayOpacity);
      if (body?.aspectRatio !== undefined) patch.aspectRatio = cleanText(body.aspectRatio, 24);
      if (body?.assignedSlot !== undefined) patch.assignedSlot = cleanText(body.assignedSlot, 80);
      if (body?.consentVerified !== undefined) patch.consentVerified = body.consentVerified === true;
      if (body?.mobileUrl !== undefined) patch.mobileUrl = body.mobileUrl ? sanitizeHttpUrl(body.mobileUrl, 400) : '';
      if (body?.posterUrl !== undefined) patch.posterUrl = body.posterUrl ? sanitizeHttpUrl(body.posterUrl, 400) : '';
      if (body?.category !== undefined) {
        const rawCat = cleanText(body.category, 40).toLowerCase();
        if (ALLOWED_CATEGORIES.has(rawCat)) patch.category = rawCat;
      }

      const effectiveConsent = body?.consentVerified !== undefined ? body.consentVerified === true : data.consentVerified === true;
      const effectiveAlt = cleanText(body?.altText !== undefined ? body.altText : data.altText, 240);
      const isImage = (data.mediaType || 'image') === 'image';

      if (action === 'approve') {
        if (!effectiveConsent) {
          return NextResponse.json({ success: false, error: 'Consent verification is required before approving media.' }, { status: 400 });
        }
        if (isImage && !effectiveAlt) {
          return NextResponse.json({ success: false, error: 'Alt text is required before approving an image.' }, { status: 400 });
        }
        nextStatus = 'approved';
        patch.status = nextStatus;
        patch.approvedBy = cleanText(auth.principal.authEmail || auth.principal.uid, 120);
        patch.approvedAt = now;
        historyAction = 'approved';
      } else if (action === 'publish') {
        if (currentStatus !== 'approved' && currentStatus !== 'published') {
          return NextResponse.json({ success: false, error: 'Media must be explicitly approved before publishing.' }, { status: 400 });
        }
        if (!effectiveConsent) {
          return NextResponse.json({ success: false, error: 'Consent verification is required to publish.' }, { status: 400 });
        }
        nextStatus = 'published';
        patch.status = nextStatus;
        historyAction = 'published';
      } else if (action === 'unpublish' || action === 'restore_draft') {
        nextStatus = 'draft';
        patch.status = nextStatus;
        historyAction = 'returned_to_draft';
      } else if (action === 'archive') {
        if (Array.isArray(data.usedIn) && data.usedIn.length > 0) {
          return NextResponse.json({ success: false, error: 'Unlink this asset from active sections before archiving.' }, { status: 409 });
        }
        nextStatus = 'archived';
        patch.status = nextStatus;
        historyAction = 'archived';
      }
    }

    history.push({
      at: now,
      byUid: auth.principal.uid,
      byEmail: cleanText(auth.principal.authEmail, 120),
      action: historyAction,
      status: nextStatus,
      snapshot: {
        url: String(patch.url ?? data.url ?? ''),
        mobileUrl: String(patch.mobileUrl ?? data.mobileUrl ?? ''),
        posterUrl: String(patch.posterUrl ?? data.posterUrl ?? ''),
        focalPoint: normalizeFocal(patch.focalPoint ?? data.focalPoint),
        fitMode: (patch.fitMode ?? data.fitMode) === 'contain' ? 'contain' : 'cover',
        overlayOpacity: normalizeOverlay(patch.overlayOpacity ?? data.overlayOpacity),
        altText: cleanText(patch.altText ?? data.altText, 240),
        titleEn: cleanText(patch.titleEn ?? data.titleEn, 160),
        titlePa: cleanText(patch.titlePa ?? data.titlePa, 160),
      },
    });
    patch.history = history.slice(-MAX_HISTORY_ENTRIES);

    await docRef.update(patch);
    return NextResponse.json({ success: true, id, status: nextStatus, action: historyAction });
  } catch (err) {
    console.error('[PATCH /api/website-cms/media-library]', err);
    return NextResponse.json({ success: false, error: 'Failed to update media asset.' }, { status: 500 });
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
    if (normalizeStatus(data.status) === 'published') {
      return NextResponse.json(
        { success: false, error: 'Unpublish this asset back to Draft before deleting it.' },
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
