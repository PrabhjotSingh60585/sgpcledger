import {
  checkRateLimit,
  getPublishedBaskpsNotices,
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
  const rl = checkRateLimit(`baskps_notices_${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests. Please retry shortly.' }, 429, 'no-store');
  }

  try {
    const { searchParams } = new URL(req.url);
    const limit = Number(searchParams.get('limit') || 20);
    const result = await getPublishedBaskpsNotices(Number.isFinite(limit) ? limit : 20);
    return publicJson(req, { success: true, ...result }, 200, 'no-store');
  } catch (err) {
    console.error('[Public API /baba-ajapal-singh/notices]', err);
    return publicJson(req, { success: false, error: 'Notices are temporarily unavailable.' }, 503, 'no-store');
  }
}
