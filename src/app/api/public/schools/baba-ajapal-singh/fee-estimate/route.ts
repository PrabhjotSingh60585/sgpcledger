import {
  calculatePublicFeeEstimate,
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
  const rl = checkRateLimit(`baskps_fee_${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests. Please retry shortly.' }, 429, 'no-store');
  }

  try {
    const { searchParams } = new URL(req.url);
    const classQuery = searchParams.get('class') || '';
    const session = searchParams.get('session');

    if (!classQuery.trim()) {
      return publicJson(
        req,
        { success: false, error: 'Query parameter "class" is required (e.g., ?session=2027-28&class=VIII).' },
        400,
        'no-store'
      );
    }

    const estimate = await calculatePublicFeeEstimate(classQuery, session);
    return publicJson(req, { success: true, estimate });
  } catch (err) {
    console.error('[Public API /baba-ajapal-singh/fee-estimate]', err);
    return publicJson(req, { success: false, error: 'Fee estimate service is temporarily unavailable.' }, 503, 'no-store');
  }
}
