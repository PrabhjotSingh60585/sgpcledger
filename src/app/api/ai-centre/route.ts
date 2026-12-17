// Separate entry point for deployments whose legacy AI routes fail to start.
// The section handlers apply the same authenticated, approval-gated policy.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store', 'X-SGPC-AI-API': 'centre-v1' };
async function dispatch(req: Request, method: 'GET' | 'POST') {
  if (!/^Bearer\s+\S+$/i.test(req.headers.get('authorization') || '')) {
    return Response.json({ error: 'Authentication required.' }, { status: 401, headers });
  }
  const section = new URL(req.url).searchParams.get('section');
  if (section !== 'diagnostics' && section !== 'settings') {
    return Response.json({ error: 'Select diagnostics or settings.' }, { status: 400, headers });
  }
  try {
    if (process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT) {
      const {forwardDesktopAiRequest} = await import('@/lib/ai/desktop-gateway');
      const remote = await forwardDesktopAiRequest(req, '/api/ai-centre');
      if (remote) return remote;
    }
    const api = section === 'diagnostics' ? await import('@/lib/ai/connect-api') : await import('@/lib/ai/settings-api');
    const response = await api[method](req);
    try {
      for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      return response;
    } catch {
      const merged = new Headers(response.headers);
      for (const [name, value] of Object.entries(headers)) merged.set(name, value);
      return new Response(response.body, { status: response.status, headers: merged });
    }
  } catch (error) {
    console.error('[AI Centre]', section, method, error instanceof Error ? `${error.name}: ${error.message}` : 'Unknown error');
    return Response.json(
      {
        error: 'AI server initialization failed. Check the deployment runtime logs.',
        code: 'AI_CENTRE_INIT_FAILED',
        reason: error instanceof Error ? error.name : 'UnknownError',
      },
      { status: 503, headers }
    );
  }
}
export function GET(req: Request) { return dispatch(req, 'GET'); }
export function POST(req: Request) { return dispatch(req, 'POST'); }
