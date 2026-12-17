// Keep the route entry independent of provider SDKs and Firebase initialization.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const noStore = { 'Cache-Control': 'no-store' };

async function dispatch(req: Request, method: 'GET' | 'POST') {
  if (!/^Bearer\s+\S+$/i.test(req.headers.get('authorization') || '')) {
    return Response.json({ error: 'Authentication required.' }, { status: 401, headers: noStore });
  }
  try {
    if (process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT) {
      const {forwardDesktopAiRequest} = await import('@/lib/ai/desktop-gateway');
      const remote = await forwardDesktopAiRequest(req, '/api/settings/ai');
      if (remote) return remote;
    }
    const handlers = await import('@/lib/ai/settings-api');
    const response = await handlers[method](req);
    try {
      response.headers.set('Cache-Control', 'no-store');
      return response;
    } catch {
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'no-store');
      return new Response(response.body, { status: response.status, headers });
    }
  } catch (error) {
    // Avoid exposing credentials, prompts, provider responses or raw exceptions.
    console.error('[AI settings API]', method, error instanceof Error ? `${error.name}: ${error.message}` : 'Unknown error');
    return Response.json(
      {
        error: 'AI configuration service is temporarily unavailable. Check server runtime and retry.',
        code: 'AI_SETTINGS_INIT_FAILED',
        reason: error instanceof Error ? error.name : 'UnknownError',
      },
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
