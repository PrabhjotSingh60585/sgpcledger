/**
 * Desktop Google/SMTP broker. The installed local server never needs production
 * OAuth secrets, refresh-token encryption keys, or Firebase Admin keys for
 * these operations. The hosted endpoint still verifies the Firebase ID token.
 * Only the reviewed route handlers opt in; no arbitrary URL or redirect proxy.
 */
const CLOUD_ORIGIN = 'https://www.sgpcledger.org';
const APPROVED_ROUTES = new Set([
  "/api/documents/google-sheets",
  "/api/email/dispatch",
  "/api/forms/google/create",
  "/api/forms/google/response-state",
  "/api/forms/google/responses",
  "/api/forms/google/status",
  "/api/forms/google/sync",
  "/api/forms/google/update",
  "/api/forms/google/verify-response",
  "/api/gmail/accounts",
  "/api/gmail/attachment/save-drive",
  "/api/gmail/bank-sync",
  "/api/gmail/bank-transactions",
  "/api/gmail/dak",
  "/api/gmail/diagnostics",
  "/api/gmail/messages",
  "/api/gmail/oauth/url",
  "/api/gmail/send",
  "/api/google-drive/proxy",
  "/api/google-drive/token",
  "/api/salary/google-sheet",
  "/api/settings/smtp",
  "/api/super-admin/workflow-smtp",
  "/api/super-admin/smtp-root-control",
  "/api/communication/notify"
]);

export async function forwardDesktopGoogleRequest(request: Request): Promise<Response | null> {
  if (process.env.SGPC_DESKTOP_GOOGLE_BROKER !== '1' || !process.env.SGPC_USER_DATA_DIR) return null;
  const local = new URL(request.url);
  const host = request.headers.get('host') || local.host;
  if (!/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(host)) {
    return Response.json({ success: false, error: 'Use the desktop workspace to access Google services.' }, { status: 403 });
  }
  if (!APPROVED_ROUTES.has(local.pathname)) return Response.json({ success: false, error: 'Unsupported Google service route.' }, { status: 404 });
  const authorization = request.headers.get('authorization');
  if (!authorization || !/^Bearer\s+\S+$/i.test(authorization)) {
    return Response.json({ success: false, error: 'Sign in again before accessing Google services.' }, { status: 401 });
  }
  // Construct the target from a fixed origin, assigning only path and query.
  const target = new URL(CLOUD_ORIGIN);
  target.pathname = local.pathname;
  target.search = local.search;
  const headers = new Headers({ authorization, 'x-sgpc-desktop-oauth': '1' });
  for (const name of ['content-type', 'accept']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  try {
    const init: RequestInit & { duplex?: 'half' } = {
      method: request.method, headers, cache: 'no-store', redirect: 'manual',
      signal: AbortSignal.timeout(60_000),
    };
    if (request.method !== 'GET' && request.method !== 'HEAD' && request.body) {
      init.body = request.body;
      init.duplex = 'half';
    }
    const upstream = await fetch(target, init);
    if (upstream.status >= 300 && upstream.status < 400) {
      return Response.json({ success: false, error: 'The hosted Google service redirected unexpectedly. Check the canonical deployment URL.' }, { status: 502 });
    }
    // Never forward cookies, auth headers, external redirects or hop-by-hop headers.
    const resultHeaders = new Headers({ 'cache-control': 'no-store' });
    for (const name of ['content-type', 'content-disposition']) {
      const value = upstream.headers.get(name);
      if (value) resultHeaders.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: resultHeaders });
  } catch {
    return Response.json({ success: false, error: 'Online Google/SMTP services are currently unreachable. Check internet connectivity and the hosted deployment. For a send or write, verify its outcome before retrying.' }, { status: 503 });
  }
}
