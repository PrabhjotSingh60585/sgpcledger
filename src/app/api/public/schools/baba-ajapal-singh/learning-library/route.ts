import { getAdminDb } from '@/lib/firebase-admin';
import {
  BASKPS_PRIMARY_BRANCH_ID,
  checkRateLimit,
  cleanText,
  getRequestClientIp,
  publicJson,
  publicOptions,
} from '@/lib/public-school-api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS(req: Request) {
  return publicOptions(req);
}

/**
 * Digital Learning Library (Batch D).
 * Reuses the existing `website_media` DAM collection (no duplicate storage).
 * Returns approved learning resources / documents only.
 */
export async function GET(req: Request) {
  const ip = getRequestClientIp(req);
  const rl = checkRateLimit(`baskps_library_${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests.' }, 429, 'no-store');
  }

  const db = getAdminDb();
  if (!db) {
    return publicJson(req, { success: true, resources: [] });
  }

  try {
    const snap = await db
      .collection('website_media')
      .where('branchId', '==', BASKPS_PRIMARY_BRANCH_ID)
      .limit(200)
      .get();

    const resources = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() || {}) }))
      .filter((m: any) => {
        const cat = String(m.category || '').toLowerCase();
        const type = String(m.type || '').toLowerCase();
        return (cat === 'learning_resource' || cat === 'worksheet' || type === 'document' || type === 'pdf') &&
          typeof m.url === 'string' &&
          /^https?:\/\//i.test(m.url);
      })
      .map((m: any) => ({
        id: m.id,
        title: cleanText(m.title || m.altText || 'Learning Resource', 160),
        category: cleanText(m.category || 'learning_resource', 60),
        album: cleanText(m.album || 'General', 80),
        type: cleanText(m.type || 'document', 30),
        url: cleanText(m.url, 400),
      }));

    return publicJson(req, { success: true, resources });
  } catch (err) {
    console.error('[GET /api/public/schools/baba-ajapal-singh/learning-library]', err);
    return publicJson(req, { success: false, error: 'Learning library temporarily unavailable.' }, 503, 'no-store');
  }
}
