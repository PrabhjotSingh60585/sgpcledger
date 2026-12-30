import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { sanitizeHttpUrl } from '@/lib/baskps-cms-schema';
import {
  classifyFacebookMedia,
  DISCOVERY_CATEGORIES,
  normalizeMediaKey,
} from '@/lib/facebook-media-ai';
import { getAdminDb } from '@/lib/firebase-admin';
import { cleanText } from '@/lib/public-school-api';
import { listAuthorizedSchoolTenants } from '@/lib/public-school-registry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DISCOVERY_COL = 'website_media_discoveries';
const SYNC_LOG_COL = 'website_media_sync_runs';
const MEDIA_COL = 'website_media';
const GRAPH_VERSION = 'v21.0';

type DiscoveryStatus = 'pending_review' | 'approved' | 'rejected' | 'published' | 'failed';

function sanitizeToken(raw: string): string {
  return raw
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/^access_token=/i, '')
    .replace(/\s+/g, '');
}

function getFacebookConfig() {
  const pageId = String(process.env.FB_PAGE_ID || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '');
  const accessToken = sanitizeToken(String(process.env.FB_PAGE_ACCESS_TOKEN || ''));
  return {
    pageId,
    accessToken,
    configured: Boolean(pageId && accessToken),
  };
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

  const fb = getFacebookConfig();
  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({
      success: true,
      configured: fb.configured,
      pageIdSet: Boolean(fb.pageId),
      items: [],
      syncHistory: [],
      warning: 'Database unavailable.',
    });
  }

  try {
    const [discSnap, logSnap] = await Promise.all([
      db
        .collection(DISCOVERY_COL)
        .where('branchId', '==', auth.tenant.branchId)
        .limit(200)
        .get(),
      db
        .collection(SYNC_LOG_COL)
        .where('branchId', '==', auth.tenant.branchId)
        .limit(20)
        .get(),
    ]);

    const items = discSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() || {}) }))
      .sort((a: any, b: any) => String(b.discoveredAt || '').localeCompare(String(a.discoveredAt || '')));

    const syncHistory = logSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() || {}) }))
      .sort((a: any, b: any) => String(b.startedAt || '').localeCompare(String(a.startedAt || '')));

    return NextResponse.json({
      success: true,
      configured: fb.configured,
      pageIdHint: fb.pageId ? `...${fb.pageId.slice(-4)}` : null,
      categories: DISCOVERY_CATEGORIES,
      items,
      syncHistory,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load discovery studio.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.school);
  if (!auth.ok) return auth.response;

  const fb = getFacebookConfig();
  if (!fb.configured) {
    return NextResponse.json(
      {
        success: false,
        configured: false,
        error:
          'Meta Graph API is not configured yet. Add FB_PAGE_ID and FB_PAGE_ACCESS_TOKEN in server environment variables (never in browser code).',
      },
      { status: 503 }
    );
  }

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  const startedAt = new Date().toISOString();
  const limit = Math.max(5, Math.min(50, Number(body?.limit) || 25));

  try {
    const [existingDiscSnap, existingMediaSnap] = await Promise.all([
      db.collection(DISCOVERY_COL).where('branchId', '==', auth.tenant.branchId).get(),
      db.collection(MEDIA_COL).where('branchId', '==', auth.tenant.branchId).get(),
    ]);

    const seenSourceIds = new Set<string>();
    const seenUrlKeys = new Set<string>();
    existingDiscSnap.docs.forEach((d) => {
      const r = d.data() || {};
      if (r.sourceId) seenSourceIds.add(String(r.sourceId));
      if (r.mediaKey) seenUrlKeys.add(String(r.mediaKey));
    });
    existingMediaSnap.docs.forEach((d) => {
      const r = d.data() || {};
      if (r.sourcePostId) seenSourceIds.add(String(r.sourcePostId));
      if (r.url) seenUrlKeys.add(normalizeMediaKey(String(r.url)));
    });

    const postsUrl = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(
      fb.pageId
    )}/posts?fields=id,message,created_time,permalink_url,full_picture,attachments{media_type,type,media,url,subattachments}&limit=${limit}`;

    const videosUrl = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(
      fb.pageId
    )}/videos?fields=id,title,description,created_time,permalink_url,source,picture,length,format{width,height,filter,embed_html},thumbnails{uri,width,height,is_preferred}&limit=${Math.min(
      25,
      limit
    )}`;

    // Fetch uploaded Page photos directly so we get FULL HD originals (largest images[] entry)
    const photosUrl = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(
      fb.pageId
    )}/photos?type=uploaded&fields=id,name,created_time,link,images,album{name}&limit=${Math.min(
      50,
      limit * 2
    )}`;

    const fbHeaders = { Authorization: `Bearer ${fb.accessToken}` };
    const [postsRes, videosRes, photosRes] = await Promise.all([
      fetch(postsUrl, { headers: fbHeaders }),
      fetch(videosUrl, { headers: fbHeaders }),
      fetch(photosUrl, { headers: fbHeaders }),
    ]);
    if (!postsRes.ok) {
      const errBody = await postsRes.json().catch(() => ({}));
      const metaErr = errBody?.error || {};
      const codeInfo = metaErr.code ? ` (code ${metaErr.code}${metaErr.error_subcode ? `, subcode ${metaErr.error_subcode}` : ''})` : '';
      const hint =
        metaErr.error_subcode === 463
          ? ' — Token expired. Extend it in Meta Access Token Tool and redeploy.'
          : metaErr.code === 190
          ? ' — Ensure FB_PAGE_ACCESS_TOKEN is a valid, non-expired Page Access Token (not User Token) and redeploy Vercel.'
          : '';
      const msg = `${metaErr.message || `Meta Graph API returned HTTP ${postsRes.status}.`}${codeInfo}${hint}`;
      await db.collection(SYNC_LOG_COL).add({
        branchId: auth.tenant.branchId,
        startedAt,
        finishedAt: new Date().toISOString(),
        status: 'failed',
        discoveredCount: 0,
        skippedDuplicates: 0,
        error: cleanText(msg, 300),
        byUid: auth.principal.uid,
      });
      return NextResponse.json({ success: false, error: msg }, { status: 502 });
    }

    const postsData = await postsRes.json().catch(() => ({}));
    const videosData = videosRes.ok ? await videosRes.json().catch(() => ({})) : { data: [] };
    const photosData = photosRes.ok ? await photosRes.json().catch(() => ({})) : { data: [] };

    const candidates: Array<{
      sourceId: string;
      sourcePostId: string;
      permalinkUrl: string;
      mediaUrl: string;
      posterUrl: string;
      mediaType: 'image' | 'video';
      caption: string;
      postedAt: string;
      width?: number;
      height?: number;
      durationSec?: number;
    }> = [];

    // Prefer full-HD uploaded photos from /{page-id}/photos (highest width * height)
    for (const ph of Array.isArray(photosData?.data) ? photosData.data : []) {
      const phId = String(ph.id || '');
      const imgs = Array.isArray(ph.images) ? ph.images : [];
      if (!phId || !imgs.length) continue;
      const best = imgs
        .filter((im: any) => im && sanitizeHttpUrl(im.source))
        .sort(
          (a: any, b: any) =>
            Number(b.width || 0) * Number(b.height || 0) -
            Number(a.width || 0) * Number(a.height || 0)
        )[0];
      if (!best) continue;
      const hdSrc = sanitizeHttpUrl(best.source);
      if (!hdSrc) continue;
      candidates.push({
        sourceId: `fb_photo_${phId}`,
        sourcePostId: phId,
        permalinkUrl: sanitizeHttpUrl(ph.link) || '',
        mediaUrl: hdSrc,
        posterUrl: hdSrc,
        mediaType: 'image',
        caption: cleanText(`${ph.album?.name ? `[${ph.album.name}] ` : ''}${ph.name || ''}`, 1500),
        postedAt: String(ph.created_time || startedAt),
        width: Number(best.width || 0) || undefined,
        height: Number(best.height || 0) || undefined,
      });
    }

    for (const post of Array.isArray(postsData?.data) ? postsData.data : []) {
      const postId = String(post.id || '');
      const caption = cleanText(post.message, 1500);
      const permalink = sanitizeHttpUrl(post.permalink_url) || '';
      const postedAt = String(post.created_time || startedAt);
      const atts = post?.attachments?.data || [];

      for (const att of Array.isArray(atts) ? atts : []) {
        const subs = att?.subattachments?.data;
        const list = Array.isArray(subs) && subs.length ? subs : [att];
        list.forEach((item: any, idx: number) => {
          const imgSrc = sanitizeHttpUrl(item?.media?.image?.src);
          if (!imgSrc) return;
          candidates.push({
            sourceId: `${postId}_${idx}`,
            sourcePostId: postId,
            permalinkUrl: permalink || sanitizeHttpUrl(item?.url) || '',
            mediaUrl: imgSrc,
            posterUrl: imgSrc,
            mediaType: String(item?.media_type || '').toLowerCase() === 'video' ? 'video' : 'image',
            caption,
            postedAt,
            width: Number(item?.media?.image?.width || 0) || undefined,
            height: Number(item?.media?.image?.height || 0) || undefined,
          });
        });
      }

      if (!atts.length && post.full_picture) {
        const fp = sanitizeHttpUrl(post.full_picture);
        if (fp) {
          candidates.push({
            sourceId: postId,
            sourcePostId: postId,
            permalinkUrl: permalink,
            mediaUrl: fp,
            posterUrl: fp,
            mediaType: 'image',
            caption,
            postedAt,
          });
        }
      }
    }

    for (const vid of Array.isArray(videosData?.data) ? videosData.data : []) {
      const vId = String(vid.id || '');
      const vSrc = sanitizeHttpUrl(vid.source) || sanitizeHttpUrl(vid.picture) || '';
      if (!vId || !vSrc) continue;

      // Pick the highest-resolution HD video thumbnail from thumbnails[] (fallback to picture)
      const thumbs = Array.isArray(vid.thumbnails?.data) ? vid.thumbnails.data : [];
      const bestThumb = thumbs
        .filter((th: any) => th && sanitizeHttpUrl(th.uri))
        .sort(
          (a: any, b: any) =>
            Number(b.width || 0) * Number(b.height || 0) -
            Number(a.width || 0) * Number(a.height || 0)
        )[0];
      const hdPoster = sanitizeHttpUrl(bestThumb?.uri) || sanitizeHttpUrl(vid.picture) || '';

      // Read highest available video dimensions from format[] for accurate 16:9 / 9:16 auto-fit
      const formats = Array.isArray(vid.format) ? vid.format : [];
      const bestFmt = formats
        .filter((f: any) => f && Number(f.width || 0) > 0 && Number(f.height || 0) > 0)
        .sort(
          (a: any, b: any) =>
            Number(b.width || 0) * Number(b.height || 0) -
            Number(a.width || 0) * Number(a.height || 0)
        )[0];

      candidates.push({
        sourceId: `fb_video_${vId}`,
        sourcePostId: vId,
        permalinkUrl: sanitizeHttpUrl(vid.permalink_url) || '',
        mediaUrl: vSrc,
        posterUrl: hdPoster,
        mediaType: 'video',
        caption: cleanText(`${vid.title || ''} ${vid.description || ''}`, 1500),
        postedAt: String(vid.created_time || startedAt),
        width: Number(bestFmt?.width || bestThumb?.width || 0) || undefined,
        height: Number(bestFmt?.height || bestThumb?.height || 0) || undefined,
        durationSec: Number(vid.length || 0) || undefined,
      });
    }

    let discoveredCount = 0;
    let skippedDuplicates = 0;
    const now = new Date().toISOString();

    for (const c of candidates) {
      const key = normalizeMediaKey(c.mediaUrl);
      const isDuplicate = seenSourceIds.has(c.sourceId) || seenUrlKeys.has(key);
      if (isDuplicate) {
        skippedDuplicates++;
        continue;
      }
      seenSourceIds.add(c.sourceId);
      seenUrlKeys.add(key);

      const ai = classifyFacebookMedia({
        caption: c.caption,
        mediaType: c.mediaType,
        width: c.width,
        height: c.height,
        durationSec: c.durationSec,
      });

      await db.collection(DISCOVERY_COL).add({
        branchId: auth.tenant.branchId,
        source: 'facebook_graph_api',
        sourceId: c.sourceId,
        sourcePostId: c.sourcePostId,
        permalinkUrl: c.permalinkUrl,
        mediaUrl: c.mediaUrl,
        posterUrl: c.posterUrl || null,
        mediaKey: key,
        mediaType: c.mediaType,
        caption: c.caption,
        titleEn: ai.suggestedTitle,
        summaryEn: ai.suggestedCaption,
        aiCategory: ai.category,
        mediaLibraryCategory: ai.mediaLibraryCategory,
        placementSlot: ai.placementSlot,
        aiConfidence: ai.confidence,
        aiReasons: ai.reasons,
        privacyReviewRequired: ai.privacyReviewRequired,
        consentVerified: false,
        status: 'pending_review' as DiscoveryStatus,
        postedAt: c.postedAt,
        discoveredAt: now,
        width: c.width || null,
        height: c.height || null,
        durationSec: c.durationSec || null,
      });
      discoveredCount++;
    }

    const syncSummary = {
      branchId: auth.tenant.branchId,
      startedAt,
      finishedAt: new Date().toISOString(),
      status: 'completed',
      scannedCandidates: candidates.length,
      discoveredCount,
      skippedDuplicates,
      byUid: auth.principal.uid,
    };
    await db.collection(SYNC_LOG_COL).add(syncSummary);

    return NextResponse.json({
      success: true,
      ...syncSummary,
    });
  } catch (err: any) {
    await db.collection(SYNC_LOG_COL).add({
      branchId: auth.tenant.branchId,
      startedAt,
      finishedAt: new Date().toISOString(),
      status: 'failed',
      discoveredCount: 0,
      skippedDuplicates: 0,
      error: cleanText(err?.message || 'Scan failed', 300),
      byUid: auth.principal.uid,
    });
    return NextResponse.json(
      { success: false, error: err?.message || 'Facebook scan failed.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorizeSchool(req, body?.school);
  if (!auth.ok) return auth.response;

  const db = getAdminDb();
  if (!db) return NextResponse.json({ success: false, error: 'Database unavailable.' }, { status: 503 });

  const action = cleanText(body?.action, 32).toLowerCase();
  const ids: string[] = Array.isArray(body?.ids)
    ? body.ids.map((x: unknown) => cleanText(x, 128)).filter(Boolean).slice(0, 50)
    : body?.id
      ? [cleanText(body.id, 128)]
      : [];

  if (!ids.length) {
    return NextResponse.json({ success: false, error: 'At least one item id is required.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  let updated = 0;

  try {
    for (const id of ids) {
      const ref = db.collection(DISCOVERY_COL).doc(id);
      const snap = await ref.get();
      if (!snap.exists) continue;
      const data = snap.data() || {};
      if (data.branchId !== auth.tenant.branchId) continue;

      if (action === 'approve' || action === 'bulk_approve') {
        await ref.update({
          status: 'approved',
          consentVerified: body.consentVerified === true || data.consentVerified === true,
          approvedAt: now,
          approvedByUid: auth.principal.uid,
          updatedAt: now,
        });
        updated++;
      } else if (action === 'reject' || action === 'bulk_reject') {
        await ref.update({
          status: 'rejected',
          updatedAt: now,
        });
        updated++;
      } else if (action === 'retry') {
        await ref.update({
          status: 'pending_review',
          updatedAt: now,
        });
        updated++;
      } else if (action === 'update_meta') {
        const patch: Record<string, unknown> = { updatedAt: now };
        if (typeof body.titleEn === 'string') patch.titleEn = cleanText(body.titleEn, 160);
        if (typeof body.aiCategory === 'string') patch.aiCategory = cleanText(body.aiCategory, 64);
        if (typeof body.placementSlot === 'string') patch.placementSlot = cleanText(body.placementSlot, 64);
        if (typeof body.consentVerified === 'boolean') patch.consentVerified = body.consentVerified;
        await ref.update(patch);
        updated++;
      } else if (action === 'publish' || action === 'bulk_publish') {
        const hasConsent = body.consentVerified === true || data.consentVerified === true;
        if (!hasConsent) {
          return NextResponse.json(
            {
              success: false,
              error: 'Consent verification is required before publishing school media to the public website.',
            },
            { status: 400 }
          );
        }
        const mediaRef = await db.collection(MEDIA_COL).add({
          branchId: auth.tenant.branchId,
          url: sanitizeHttpUrl(data.mediaUrl) || '',
          posterUrl: sanitizeHttpUrl(data.posterUrl) || null,
          titleEn: cleanText(body.titleEn || data.titleEn, 160),
          titlePa: '',
          altText: cleanText(body.titleEn || data.titleEn || 'BASKPS school media', 200),
          category: cleanText(data.mediaLibraryCategory || 'events', 40),
          mediaType: data.mediaType === 'video' ? 'video' : 'image',
          focalPoint: 'center',
          fitMode: 'cover',
          overlayOpacity: 0.35,
          aspectRatio: data.width && data.height ? (data.width > data.height ? '16:9' : '4:5') : '4:3',
          assignedSlot: cleanText(body.placementSlot || data.placementSlot || 'gallery', 64),
          status: 'published',
          consentVerified: true,
          sourcePostId: cleanText(data.sourcePostId || data.sourceId, 160),
          sourcePermalink: sanitizeHttpUrl(data.permalinkUrl) || null,
          discoveryId: id,
          createdAt: now,
          updatedAt: now,
          history: [
            {
              at: now,
              byUid: auth.principal.uid,
              byEmail: auth.principal.authEmail || '',
              action: 'published_from_facebook_discovery',
              status: 'published',
            },
          ],
        });

        await ref.update({
          status: 'published',
          consentVerified: true,
          publishedMediaId: mediaRef.id,
          publishedAt: now,
          publishedByUid: auth.principal.uid,
          updatedAt: now,
        });
        updated++;
      }
    }

    return NextResponse.json({ success: true, action, updated });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Update failed.' },
      { status: 500 }
    );
  }
}
