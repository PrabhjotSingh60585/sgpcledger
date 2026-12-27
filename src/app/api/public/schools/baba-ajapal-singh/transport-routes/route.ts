import { getAdminDb } from '@/lib/firebase-admin';
import {
  BASKPS_PUBLIC_CONFIG_DOC,
  BASKPS_PRIMARY_BRANCH_ID,
  matchesBaskpsBranch,
  cleanText,
  checkRateLimit,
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
  const rl = checkRateLimit(`baskps_transport_${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests. Please retry shortly.' }, 429, 'no-store');
  }

  try {
    const db = getAdminDb();
    if (!db) {
      return publicJson(req, { success: false, published: false, routes: [], error: 'Transport service is temporarily unavailable.' }, 503, 'no-store');
    }

    const configSnap = await db.collection('system_settings').doc(BASKPS_PUBLIC_CONFIG_DOC).get();
    const config = configSnap.exists ? configSnap.data() || {} : {};
    // The CMS publication switch is the public visibility gate for all route details.
    if (config.transportPublished !== true) {
      return publicJson(req, { success: true, published: false, routes: [], updatedAt: config.updatedAt || null });
    }

    const routesSnap = await db.collection('transport_routes').limit(500).get();
    const routes = routesSnap.docs
      .map((doc) => ({ id: doc.id, ...(doc.data() || {}) } as Record<string, any>))
      .filter((route) =>
        matchesBaskpsBranch(route) &&
        String(route.status || '').trim().toLowerCase() === 'active' &&
        route.isPublished !== false &&
        route.published !== false
      )
      .map((route) => {
        const positiveAmount = (value: unknown): number | null => {
          const amount = Number(value);
          return Number.isFinite(amount) && amount > 0 ? amount : null;
        };
        return {
          id: cleanText(route.id, 80),
          routeName: cleanText(route.routeName || route.name || '', 100),
          routeNumber: route.routeNumber ? cleanText(route.routeNumber, 40) : null,
          source: cleanText(route.source || '', 100),
          destination: cleanText(route.destination || '', 100),
          stops: Array.isArray(route.stops)
            ? route.stops.map((stop: unknown) => cleanText(stop, 80)).filter(Boolean).slice(0, 30)
            : [],
          fareOneSide: positiveAmount(route.fareOneSide),
          fareTwoSide: positiveAmount(route.fareTwoSide),
          monthlyFare: positiveAmount(route.monthlyFare),
        };
      })
      .filter((route) => route.routeName);

    const min = Number(config.transportMinMonthly || 0);
    const max = Number(config.transportMaxMonthly || 0);
    const monthlyRange = min > 0 && max >= min ? { min, max } : null;

    return publicJson(req, {
      success: true,
      published: true,
      routes,
      monthlyRange,
      updatedAt: config.updatedAt || null,
      branchId: BASKPS_PRIMARY_BRANCH_ID,
    });
  } catch (err) {
    console.error('[Public API /baba-ajapal-singh/transport-routes]', err);
    return publicJson(req, { success: false, published: false, routes: [], error: 'Transport service is temporarily unavailable.' }, 503, 'no-store');
  }
}
