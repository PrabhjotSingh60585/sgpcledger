/**
 * Electron's local Next server must not contain an AI credential. Forward only
 * existing first-party AI API routes to the deployed ERP. Vercel independently
 * verifies the same Firebase bearer token, permissions, 2FA and usage policy.
 * No arbitrary destination, redirects, cookies, gateway key or POST retry.
 */
const CLOUD_ORIGIN = 'https://www.sgpcledger.org';
const ALLOWED = new Set([
  '/api/ai-connect', '/api/settings/ai', '/api/ai-centre', '/api/desktop-copilot',
  '/api/ai/voice', '/api/academics/exam-ai', '/api/bill-ocr/extract',
  '/api/documents/ai', '/api/documents/google-ai', '/api/fees/cash-in-hand/ocr',
  '/api/requisition-ocr', '/api/scan-bill',
]);
const MAX_BODY_BYTES = 16 * 1024 * 1024;
export function isDesktopAiRuntime() {
  return process.env.VERCEL !== '1' && Boolean(process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT);
}
const error = (message: string, status: number) => Response.json({error:message}, {status, headers:{'Cache-Control':'no-store'}});

export async function forwardDesktopAiRequest(request: Request, path: string, allowOfflineRules = false): Promise<Response | null> {
  if (!isDesktopAiRuntime()) return null;
  if (!ALLOWED.has(path) || !['GET','POST'].includes(request.method)) return error('Unsupported AI API request.', 400);
  const authorization = request.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+$/i.test(authorization)) return error('Authentication required.',401);
  const target = new URL(path, CLOUD_ORIGIN);
  const incomingUrl = new URL(request.url);
  if (path === '/api/ai-centre') {
    const section = incomingUrl.searchParams.get('section');
    if (section !== 'diagnostics' && section !== 'settings') return error('Select diagnostics or settings.',400);
    target.searchParams.set('section',section);
  }
  if (path === '/api/ai-centre' || path === '/api/settings/ai') {
    for (const key of ['module', 'model', 'branch', 'period', 'limit'] as const) {
      const val = incomingUrl.searchParams.get(key)?.trim();
      if (val && val.length <= 80 && /^[a-zA-Z0-9._:@/-]+$/.test(val)) {
        target.searchParams.set(key, val);
      }
    }
  }
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > MAX_BODY_BYTES) return error('AI request is too large.',413);
  try {
    const body = request.method === 'POST' ? await request.clone().arrayBuffer() : undefined;
    if (body && body.byteLength > MAX_BODY_BYTES) return error('AI request is too large.',413);
    const response = await fetch(target, {
      method:request.method, headers:{Authorization:authorization, Accept:'application/json',
        ...(body ? {'Content-Type':request.headers.get('content-type') || 'application/json'} : {})},
      body, redirect:'error', cache:'no-store', signal:AbortSignal.timeout(50000),
    });
    // Copilot and voice are read-only: their local deterministic paths remain available during outages.
    if (allowOfflineRules && response.status >= 500) return null;
    if (!/application\/json|\+json/i.test(response.headers.get('content-type') || '')) {
      return error('Cloud AI service returned an invalid response.',502);
    }
    return new Response(response.body,{status:response.status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  } catch {
    if (allowOfflineRules) return null;
    return error('Cloud AI service is unavailable. Connect to the internet and retry.',503);
  }
}
