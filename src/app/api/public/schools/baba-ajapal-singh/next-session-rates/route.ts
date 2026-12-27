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

export async function GET(req: Request) {
  const ip = getRequestClientIp(req);
  const rl = checkRateLimit(`baskps_next_rates_${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests.' }, 429, 'no-store');
  }

  const url = new URL(req.url);
  const session = cleanText(url.searchParams.get('session') || '2027-28', 24) || '2027-28';
  const db = getAdminDb();
  if (!db) {
    return publicJson(req, { success: true, session, published: false, classFees: [], transportRoutes: [] });
  }

  try {
    const snap = await db
      .collection('website_next_session_rates')
      .doc(`${BASKPS_PRIMARY_BRANCH_ID}__${session}`)
      .get();

    if (!snap.exists || snap.data()?.published !== true) {
      return publicJson(req, { success: true, session, published: false, classFees: [], transportRoutes: [] });
    }

    const r = snap.data() || {};
    return publicJson(req, {
      success: true,
      session,
      published: true,
      classFees: Array.isArray(r.classFees) ? r.classFees : [],
      transportRoutes: Array.isArray(r.transportRoutes) ? r.transportRoutes : [],
      updatedAt: r.updatedAt || null,
    });
  } catch (err) {
    console.error('[GET /api/public/schools/baba-ajapal-singh/next-session-rates]', err);
    return publicJson(req, { success: false, error: 'Next-session rates temporarily unavailable.' }, 503, 'no-store');
  }
}
