import { NextRequest } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  BASKPS_PRIMARY_BRANCH_ID,
  BASKPS_SLUG,
  cleanText,
  publicJson,
  publicOptions,
} from '@/lib/public-school-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public, cached, read-only delivery endpoint for Universal Website Publications.
 *
 * Security invariants:
 * - Strictly pinned to BASKPS primary branch ID (never accepts tenant/branch from query).
 * - Serves ONLY `status === 'published'` items.
 * - Explicit field allow-list (never exposes actor emails, internal IDs, or private data).
 * - Cached at CDN edge (`s-maxage=30, stale-while-revalidate=120`) to protect Firestore quota.
 */
export async function OPTIONS(req: NextRequest) {
  return publicOptions(req);
}

export async function GET(req: NextRequest) {
  const db = getAdminDb();
  if (!db) {
    return publicJson(req, { success: false, slug: BASKPS_SLUG, publications: [] }, 503, 'no-store');
  }

  try {
    const url = new URL(req.url);
    const modFilter = cleanText(url.searchParams.get('module'), 32).toLowerCase();
    const limitParam = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') || 40)));

    const snap = await db
      .collection('website_publications')
      .where('branchId', '==', BASKPS_PRIMARY_BRANCH_ID)
      .where('status', '==', 'published')
      .limit(120)
      .get();

    const safeHref = (v: unknown) => {
      const s = cleanText(v || '', 300);
      return /^(https:\/\/|\/)/i.test(s) ? s : '';
    };

    const publications = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() || {}) } as Record<string, any>))
      .filter((p) => (!modFilter || modFilter === 'all' || String(p.module || '').toLowerCase() === modFilter))
      .sort((a, b) => String(b.publishedAt || b.updatedAt || '').localeCompare(String(a.publishedAt || a.updatedAt || '')))
      .slice(0, limitParam)
      .map((p) => ({
        id: cleanText(p.id, 120),
        module: cleanText(p.module || 'website', 32),
        category: cleanText(p.category || 'General', 48),
        titleEn: cleanText(p.titleEn || '', 180),
        titlePa: cleanText(p.titlePa || '', 180),
        summaryEn: cleanText(p.summaryEn || '', 500),
        summaryPa: cleanText(p.summaryPa || '', 500),
        destinationPath: safeHref(p.destinationPath) || '/',
        mediaUrl: safeHref(p.mediaUrl),
        seoTitle: cleanText(p.seoTitle || '', 120),
        seoDescription: cleanText(p.seoDescription || '', 260),
        publishedAt: cleanText(p.publishedAt || p.updatedAt || '', 40) || null,
      }));

    return publicJson(
      req,
      {
        success: true,
        slug: BASKPS_SLUG,
        count: publications.length,
        publications,
      },
      200,
      'public, s-maxage=30, stale-while-revalidate=120'
    );
  } catch (err) {
    console.error('[GET /api/public/schools/baba-ajapal-singh/publications]', err);
    return publicJson(req, { success: false, slug: BASKPS_SLUG, publications: [] }, 500, 'no-store');
  }
}
