/**
 * Minimal Electron desktop cloud forwarding helper for Vercel AI Gateway endpoints.
 * Ensures local desktop builds never hold AI_GATEWAY_API_KEY and always proxy through
 * the deployed first-party ERP origin with the user's Firebase bearer token.
 */

const CLOUD_ORIGIN = 'https://www.sgpcledger.org';
const MAX_BODY_BYTES = 16 * 1024 * 1024;
const ALLOWED_PATHS = new Set([
  '/api/ai/gateway',
  '/api/ai-connect',
  '/api/ai/voice',
  '/api/desktop-copilot',
  '/api/academics/exam-ai',
  '/api/bill-ocr/extract',
  '/api/documents/ai',
  '/api/documents/google-ai',
  '/api/fees/cash-in-hand/ocr',
  '/api/requisition-ocr',
  '/api/scan-bill',
]);

export function shouldForwardToCloudGateway(): boolean {
  return (
    process.env.VERCEL !== '1' &&
    Boolean(process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT)
  );
}

const jsonError = (message: string, status: number) =>
  Response.json({ ok: false, error: message }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function forwardToCloudGateway(
  request: Request,
  path: string
): Promise<Response | null> {
  if (!shouldForwardToCloudGateway()) return null;
  if (!ALLOWED_PATHS.has(path) || !['GET', 'POST'].includes(request.method)) {
    return jsonError('Unsupported AI Gateway endpoint.', 400);
  }
  const authorization = request.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+$/i.test(authorization)) {
    return jsonError('Authentication required.', 401);
  }
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_BODY_BYTES) return jsonError('AI request payload is too large.', 413);

  try {
    const body = request.method === 'POST' ? await request.clone().arrayBuffer() : undefined;
    if (body && body.byteLength > MAX_BODY_BYTES) {
      return jsonError('AI request payload is too large.', 413);
    }
    const target = new URL(path, CLOUD_ORIGIN);
    const response = await fetch(target, {
      method: request.method,
      headers: {
        Authorization: authorization,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': request.headers.get('content-type') || 'application/json' } : {}),
      },
      body,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(45000),
    });
    if (!/application\/json|\+json/i.test(response.headers.get('content-type') || '')) {
      return jsonError('Cloud AI Gateway returned an invalid response.', 502);
    }
    return new Response(response.body, {
      status: response.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch {
    return jsonError('Cloud AI Gateway is unreachable. Check your internet connection.', 503);
  }
}
