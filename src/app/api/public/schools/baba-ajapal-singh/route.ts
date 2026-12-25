import {
  checkRateLimit,
  getPublishedBaskpsProfile,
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
  const rl = checkRateLimit(`baskps_profile_${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return publicJson(req, { success: false, error: 'Too many requests. Please retry shortly.' }, 429, 'no-store');
  }

  try {
    const profile = await getPublishedBaskpsProfile();
    return publicJson(req, { success: true, school: profile });
  } catch (err) {
    console.error('[Public API /baba-ajapal-singh]', err);
    return publicJson(req, { success: false, error: 'School profile is temporarily unavailable.' }, 503, 'no-store');
  }
}
