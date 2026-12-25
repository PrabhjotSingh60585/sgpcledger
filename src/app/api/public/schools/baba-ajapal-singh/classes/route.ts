import {
  checkRateLimit,
  getPublishedBaskpsClasses,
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
  const rl = checkRateLimit(`baskps_classes_${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests. Please retry shortly.' }, 429, 'no-store');
  }

  try {
    const { searchParams } = new URL(req.url);
    const session = searchParams.get('session');
    const result = await getPublishedBaskpsClasses(session);
    return publicJson(req, { success: true, ...result });
  } catch (err) {
    console.error('[Public API /baba-ajapal-singh/classes]', err);
    return publicJson(req, { success: false, error: 'Class information is temporarily unavailable.' }, 503, 'no-store');
  }
}
