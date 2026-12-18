export class AiApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'AiApiError';
    this.status = status;
    this.code = code;
  }
}

/** Parse AI API responses without exposing HTML error pages or raw response bodies. */
export async function readAiApiJson(response: Response) {
  const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const fallback = response.status === 401
    ? 'Your session is missing or has expired. Sign in again.'
    : response.status === 403
      ? 'Access denied. Check your portal permissions and two-factor verification.'
      : response.status === 404
        ? 'The AI service endpoint is unavailable in this app version. Update or refresh the app.'
        : response.status === 429
          ? 'The AI service is busy. Please retry shortly.'
          : response.status >= 500
            ? 'The AI service is temporarily unavailable. Please retry.'
            : response.redirected
              ? 'The AI service redirected the request. Sign in again and retry.'
              : 'The AI service returned an invalid response. Please retry.';
  const error = () => new AiApiError(fallback + ' (HTTP ' + response.status + ')', response.status);
  if (type !== 'application/json' && !type.endsWith('+json')) throw error();
  let data;
  try {
    data = await response.json();
  } catch {
    throw error();
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw error();
  if (!response.ok) {
    const message = typeof data.error === 'string' && data.error.trim() ? data.error
      : typeof data.message === 'string' && data.message.trim() ? data.message : null;
    const code = typeof data.code === 'string' && data.code.trim() ? data.code : undefined;
    throw message ? new AiApiError(message, response.status, code) : error();
  }
  return data;
}

export type AiApiSection = 'diagnostics' | 'settings';
const endpoints = (section: AiApiSection): [string, string] => [
  section === 'diagnostics' ? '/api/ai-connect' : '/api/settings/ai',
  '/api/ai-centre?section=' + section,
];

/**
 * Recover a read-only request from a missing/crashed legacy Vercel function.
 * A POST is sent exactly once to the last verified endpoint. No replay of key
 * changes, tests, or other writes, and no retry after an authorization denial.
 */
export async function requestAiApi(section: AiApiSection, init: RequestInit, preferred?: string, transport: typeof fetch = fetch) {
  const candidates = endpoints(section);
  const first = preferred && candidates.includes(preferred) ? preferred : candidates[0];
  const method = (init.method || 'GET').toUpperCase();
  const urls = method === 'GET' ? [first, ...candidates.filter(path => path !== first)] : [first];
  let lastError: unknown;
  for (let index = 0; index < urls.length; index++) {
    let response: Response;
    try {
      response = await transport(urls[index], { ...init, cache: 'no-store' });
    } catch (error) {
      lastError = error;
      if (index === urls.length - 1) throw error;
      continue;
    }
    const contentType = response.headers.get('content-type') || '';
    // A structured 503 on settings is an actual application/policy error, not a platform
    // crash. Preserve its actionable message instead of retrying it blindly.
    // For read-only diagnostics GET, fall back to /api/ai-centre if /api/ai-connect fails to initialize.
    const platformFailure = response.status === 404 || response.status === 500 ||
      (response.status === 503 && section === 'diagnostics' && method === 'GET') ||
      (response.status >= 502 && !/json/i.test(contentType));
    try {
      const data = await readAiApiJson(response);
      return { data, endpoint: urls[index] };
    } catch (error) {
      lastError = error;
      if (!platformFailure || index === urls.length - 1) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('AI server is unavailable.');
}

/** Only a failed diagnostic read may refresh the signed-in user's token once. */
export async function readGatewayDiagnostics(user: { getIdToken(force?: boolean): Promise<string> }, preferred?: string, transport: typeof fetch = fetch) {
  async function read(force: boolean) {
    const token = await user.getIdToken(force);
    if (!token || token === 'offline-token') throw new Error('Online Firebase sign-in required.');
    return requestAiApi('diagnostics', { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } }, preferred, transport);
  }
  try {
    return await read(false);
  } catch (error) {
    if (!(error instanceof AiApiError) || error.status !== 401) throw error;
    return read(true);
  }
}
