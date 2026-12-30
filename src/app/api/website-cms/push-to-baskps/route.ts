import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import {
  getBaskpsPushConfig,
  pushToBaskpsCms,
  type BaskpsPushTarget,
} from '@/lib/baskps-cms-push';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_TARGETS = new Set<BaskpsPushTarget>([
  'content',
  'notices',
  'media',
  'pages',
  'school-content',
  'settings',
]);

export async function GET(req: Request) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  }
  const cfg = getBaskpsPushConfig();
  return NextResponse.json({
    success: true,
    configured: cfg.configured,
    baseUrl: cfg.baseUrl,
    targets: Array.from(VALID_TARGETS),
  });
}

export async function POST(req: Request) {
  const principal = await getRequestPrincipal(req);
  if (!principal) {
    return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
  }
  if (!principal.isSuperAdmin && !principal.isAdmin) {
    return NextResponse.json({ success: false, error: 'Admin permission required to push to BASKPS CMS.' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const target = String(body?.target || '').trim().toLowerCase() as BaskpsPushTarget;
  const payload = body?.payload && typeof body.payload === 'object' ? body.payload : null;

  if (!VALID_TARGETS.has(target) || !payload) {
    return NextResponse.json(
      { success: false, error: 'Valid target and payload object are required.' },
      { status: 400 }
    );
  }

  const result = await pushToBaskpsCms(target, payload);
  return NextResponse.json(
    {
      success: result.ok,
      configured: result.configured,
      target,
      data: result.data,
      error: result.error,
    },
    { status: result.status }
  );
}
