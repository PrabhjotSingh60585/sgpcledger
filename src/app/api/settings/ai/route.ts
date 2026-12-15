import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };

async function dispatch(req: Request, method: 'GET' | 'POST') {
  // Reject missing credentials before loading the AI runtime. The actual
  // handler still verifies the Firebase token, role and 2FA on every request.
  if (!/^Bearer\s+\S+$/i.test(req.headers.get('authorization') || '')) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401, headers: noStore });
  }
  try {
    // Initialization failures must be caught here, not returned as Next HTML.
    const handlers = await import('@/lib/ai/settings-api');
    const response = await handlers[method](req);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (error) {
    // Do not include credentials, request bodies or provider response bodies in logs.
    console.error('[AI settings API]', method, error instanceof Error ? error.name : 'Unknown error');
    return NextResponse.json(
      { error: 'AI configuration service is temporarily unavailable. Please retry.' },
      { status: 503, headers: noStore }
    );
  }
}

export function GET(req: Request) {
  return dispatch(req, 'GET');
}

export function POST(req: Request) {
  return dispatch(req, 'POST');
}
