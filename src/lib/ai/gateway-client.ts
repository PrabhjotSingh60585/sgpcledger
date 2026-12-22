/**
 * Pure Vercel AI Gateway HTTP client.
 * Single server-side connection for all ERP AI features (text, JSON, vision).
 * Supports AI_GATEWAY_API_KEY and Vercel OIDC (VERCEL_OIDC_TOKEN / x-vercel-oidc-token).
 */

export const VERCEL_GATEWAY_BASE_URL = 'https://ai-gateway.vercel.sh/v1';
export const DEFAULT_TEXT_MODEL = 'openai/gpt-4o-mini';
export const DEFAULT_BACKUP_MODEL = 'google/gemini-2.5-flash';
export const DEFAULT_VISION_MODEL = 'openai/gpt-4o-mini';
export const DEFAULT_VISION_BACKUP_MODEL = 'google/gemini-2.5-flash';

const MODEL_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;

export type GatewayModule =
  | 'copilot'
  | 'voice'
  | 'examinations'
  | 'ocr'
  | 'documents'
  | 'diagnostics';

export interface GatewayModelInfo {
  id: string;
  name: string;
  creator: string;
  contextWindow: number | null;
  supportsVision: boolean;
}

export interface GatewayCompletionRequest {
  module: GatewayModule;
  systemPrompt: string;
  userPrompt: string;
  primaryModel?: string;
  backupModel?: string | null;
  imageUrl?: string;
  jsonMode?: boolean;
  temperature?: number;
  maxTokens?: number;
  oidcToken?: string | null;
  disableFailover?: boolean;
  correlationId?: string;
}

export interface GatewayCompletionResponse {
  ok: boolean;
  model: string;
  text: string;
  latencyMs: number;
  status: 'healthy' | 'unavailable';
  correlationId: string;
  requestId: string | null;
  upstreamProvider: string | null;
  totalTokens: number | null;
  promptTokens: number | null;
  completionTokens: number | null;
  error?: string;
  httpStatus?: number;
}

let modelCache: { models: GatewayModelInfo[]; fetchedAt: string; expiresAt: number } | null = null;

export function isValidGatewayModelId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 160 && MODEL_ID_PATTERN.test(value.trim());
}

export function isDesktopRuntimeWithoutGatewayKey(): boolean {
  return (
    process.env.VERCEL !== '1' &&
    Boolean(process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT)
  );
}

/**
 * Resolves the Vercel AI Gateway bearer token.
 * Priority: request header x-vercel-oidc-token -> AI_GATEWAY_API_KEY aliases -> VERCEL_OIDC_TOKEN env.
 */
export function resolveVercelGatewayCredential(
  oidcTokenHeader?: string | null
): { token: string; source: 'oidc_header' | 'api_key_env' | 'oidc_env' | 'none' } {
  const headerToken = typeof oidcTokenHeader === 'string' ? oidcTokenHeader.trim() : '';
  if (headerToken) return { token: headerToken, source: 'oidc_header' };

  for (const key of [
    'AI_GATEWAY_API_KEY',
    'VERCEL_AI_GATEWAY_API_KEY',
    'SGPC_AI_GATEWAY_API_KEY',
  ] as const) {
    const val = process.env[key]?.trim();
    if (val) return { token: val, source: 'api_key_env' };
  }

  const oidcEnv = process.env.VERCEL_OIDC_TOKEN?.trim();
  if (oidcEnv) return { token: oidcEnv, source: 'oidc_env' };

  return { token: '', source: 'none' };
}

export function redactSensitiveText(input: string): string {
  return String(input || '')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email removed]')
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[PAN removed]')
    .replace(/\b\d{4}[ -]\d{4}[ -]\d{4}\b/g, '[identifier removed]');
}

export function describeGatewayHttpError(
  status: number,
  correlationId: string,
  upstreamDetail?: string | null
): string {
  const hint =
    status === 401
      ? 'Invalid or expired AI_GATEWAY_API_KEY / OIDC token.'
      : status === 402
        ? 'Insufficient Vercel AI Gateway credits.'
        : status === 403
          ? 'Forbidden by Vercel AI Gateway team or budget policy.'
          : status === 404
            ? 'Model not found on Vercel AI Gateway.'
            : status === 429
              ? 'Rate limited by Vercel AI Gateway. Retry shortly.'
              : status >= 500
                ? 'Vercel AI Gateway upstream error.'
                : 'Unexpected gateway error.';
  const cleanDetail = upstreamDetail ? redactSensitiveText(upstreamDetail).trim().slice(0, 180) : '';
  return cleanDetail
    ? `HTTP ${status}: ${hint} (${cleanDetail}) [${correlationId}]`
    : `HTTP ${status}: ${hint} [${correlationId}]`;
}

function makeCorrelationId(provided?: string): string {
  if (typeof provided === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(provided)) return provided;
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `gw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function discoverGatewayModels(opts: {
  oidcToken?: string | null;
  forceRefresh?: boolean;
} = {}): Promise<{ ok: boolean; models: GatewayModelInfo[]; fetchedAt: string; cached: boolean; error?: string }> {
  if (isDesktopRuntimeWithoutGatewayKey()) {
    return {
      ok: false,
      models: [],
      fetchedAt: new Date().toISOString(),
      cached: false,
      error: 'Model discovery runs on the deployed cloud server.',
    };
  }
  const cred = resolveVercelGatewayCredential(opts.oidcToken);
  if (!cred.token) {
    return {
      ok: false,
      models: [],
      fetchedAt: new Date().toISOString(),
      cached: false,
      error: 'Configure AI_GATEWAY_API_KEY or enable Vercel OIDC.',
    };
  }
  if (!opts.forceRefresh && modelCache && Date.now() < modelCache.expiresAt) {
    return {
      ok: true,
      models: modelCache.models,
      fetchedAt: modelCache.fetchedAt,
      cached: true,
    };
  }
  try {
    const res = await fetch(`${VERCEL_GATEWAY_BASE_URL}/models`, {
      headers: { Authorization: `Bearer ${cred.token}` },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) {
      return {
        ok: false,
        models: [],
        fetchedAt: new Date().toISOString(),
        cached: false,
        error: describeGatewayHttpError(res.status, makeCorrelationId()),
      };
    }
    const raw = (await res.json()) as { data?: Array<Record<string, unknown>> };
    const rows = Array.isArray(raw?.data) ? raw.data : [];
    const seen = new Set<string>();
    const models: GatewayModelInfo[] = [];
    for (const row of rows) {
      const id = typeof row?.id === 'string' ? row.id.trim() : '';
      if (!isValidGatewayModelId(id) || seen.has(id)) continue;
      const type = typeof row?.type === 'string' ? row.type.toLowerCase() : 'language';
      if (!['language', 'text', 'chat'].includes(type)) continue;
      seen.add(id);
      const tags = Array.isArray(row?.tags) ? row.tags.map((t) => String(t).toLowerCase()) : [];
      const caps = row?.capabilities && typeof row.capabilities === 'object' ? (row.capabilities as Record<string, unknown>) : null;
      const supportsVision = Boolean(
        caps?.vision === true || tags.includes('vision') || tags.includes('multimodal') || tags.includes('image')
      );
      models.push({
        id,
        name: typeof row?.name === 'string' && row.name.trim() ? row.name.trim() : id,
        creator: typeof row?.owned_by === 'string' && row.owned_by.trim() ? row.owned_by.trim() : id.split('/')[0],
        contextWindow: typeof row?.context_window === 'number' ? row.context_window : null,
        supportsVision,
      });
    }
    const fetchedAt = new Date().toISOString();
    modelCache = { models, fetchedAt, expiresAt: Date.now() + MODEL_CACHE_TTL_MS };
    return { ok: true, models, fetchedAt, cached: false };
  } catch {
    return {
      ok: false,
      models: [],
      fetchedAt: new Date().toISOString(),
      cached: false,
      error: 'Could not reach Vercel AI Gateway /v1/models.',
    };
  }
}

export async function runGatewayCompletion(
  input: GatewayCompletionRequest
): Promise<GatewayCompletionResponse> {
  const correlationId = makeCorrelationId(input.correlationId);
  const start = Date.now();

  if (isDesktopRuntimeWithoutGatewayKey()) {
    return {
      ok: false,
      model: input.primaryModel || DEFAULT_TEXT_MODEL,
      text: '',
      latencyMs: Date.now() - start,
      status: 'unavailable',
      correlationId,
      requestId: null,
      upstreamProvider: null,
      totalTokens: null,
      promptTokens: null,
      completionTokens: null,
      error: 'Desktop runtime forwards AI calls to the cloud server.',
    };
  }

  const cred = resolveVercelGatewayCredential(input.oidcToken);
  if (!cred.token) {
    return {
      ok: false,
      model: input.primaryModel || DEFAULT_TEXT_MODEL,
      text: '',
      latencyMs: Date.now() - start,
      status: 'unavailable',
      correlationId,
      requestId: null,
      upstreamProvider: null,
      totalTokens: null,
      promptTokens: null,
      completionTokens: null,
      error: 'Configure AI_GATEWAY_API_KEY or enable Vercel OIDC.',
    };
  }

  const primary = input.imageUrl
    ? input.primaryModel || DEFAULT_VISION_MODEL
    : input.primaryModel || DEFAULT_TEXT_MODEL;
  const backup = input.disableFailover
    ? null
    : input.backupModel === null
      ? null
      : input.imageUrl
        ? input.backupModel || DEFAULT_VISION_BACKUP_MODEL
        : input.backupModel || DEFAULT_BACKUP_MODEL;

  const candidates = Array.from(new Set([primary, backup].filter(isValidGatewayModelId)));
  if (candidates.length === 0) {
    return {
      ok: false,
      model: primary,
      text: '',
      latencyMs: Date.now() - start,
      status: 'unavailable',
      correlationId,
      requestId: null,
      upstreamProvider: null,
      totalTokens: null,
      promptTokens: null,
      completionTokens: null,
      error: 'No valid Vercel AI Gateway model ID (creator/model) is configured.',
    };
  }

  const safeSystem = redactSensitiveText(input.systemPrompt);
  const safeUser = redactSensitiveText(input.userPrompt);
  const content = input.imageUrl
    ? [
        { type: 'text', text: safeUser },
        { type: 'image_url', image_url: { url: input.imageUrl } },
      ]
    : safeUser;
  const maxTokens = Math.min(4000, Math.max(8, Math.trunc(input.maxTokens || 1500)));

  let lastError = 'Vercel AI Gateway returned no response.';
  let lastHttpStatus: number | undefined;
  let lastRequestId: string | null = null;
  let lastModel = candidates[0];

  for (const model of candidates) {
    lastModel = model;
    const attemptStart = Date.now();
    let shouldRetry = false;
    try {
      const response = await fetch(`${VERCEL_GATEWAY_BASE_URL}/chat/completions`, {
        method: 'POST',
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(20000),
        headers: {
          Authorization: `Bearer ${cred.token}`,
          'Content-Type': 'application/json',
          'x-correlation-id': correlationId,
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          ...(typeof input.temperature === 'number' ? { temperature: input.temperature } : {}),
          ...(input.jsonMode ? { response_format: { type: 'json_object' } } : {}),
          messages: [
            { role: 'system', content: safeSystem },
            { role: 'user', content },
          ],
        }),
      });

      const headerReqId =
        response.headers.get('x-request-id') || response.headers.get('x-vercel-id') || null;
      lastRequestId = headerReqId;
      lastHttpStatus = response.status;

      if (response.ok) {
        const data = (await response.json()) as {
          id?: string;
          provider?: string;
          choices?: Array<{ message?: { content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        };
        const text = data?.choices?.[0]?.message?.content;
        if (typeof text === 'string' && text.trim()) {
          return {
            ok: true,
            model,
            text: text.trim(),
            latencyMs: Date.now() - attemptStart,
            status: 'healthy',
            correlationId,
            requestId: typeof data.id === 'string' && data.id.trim() ? data.id.trim() : headerReqId,
            upstreamProvider:
              typeof data.provider === 'string' && data.provider.trim()
                ? data.provider.trim()
                : response.headers.get('x-vercel-ai-provider') || null,
            totalTokens: typeof data.usage?.total_tokens === 'number' ? data.usage.total_tokens : null,
            promptTokens: typeof data.usage?.prompt_tokens === 'number' ? data.usage.prompt_tokens : null,
            completionTokens: typeof data.usage?.completion_tokens === 'number' ? data.usage.completion_tokens : null,
          };
        }
        lastError = `Empty completion returned by ${model} [${correlationId}].`;
      } else {
        let upstreamDetail: string | null = null;
        try {
          const errBody = (await response.json()) as {
            error?: { message?: string; code?: string; type?: string } | string;
            message?: string;
          };
          if (typeof errBody?.error === 'string') {
            upstreamDetail = errBody.error;
          } else if (errBody?.error && typeof errBody.error === 'object') {
            const parts = [errBody.error.code || errBody.error.type, errBody.error.message].filter(Boolean);
            upstreamDetail = parts.join(': ') || null;
          } else if (typeof errBody?.message === 'string') {
            upstreamDetail = errBody.message;
          }
        } catch {
          upstreamDetail = null;
        }
        lastError = describeGatewayHttpError(response.status, correlationId, upstreamDetail);
        shouldRetry = response.status === 404 || response.status === 429 || response.status >= 500;
      }
    } catch {
      lastError = `Vercel AI Gateway could not be reached [${correlationId}].`;
      shouldRetry = false;
    }

    if (!shouldRetry) break;
  }

  return {
    ok: false,
    model: lastModel,
    text: '',
    latencyMs: Date.now() - start,
    status: 'unavailable',
    correlationId,
    requestId: lastRequestId,
    upstreamProvider: null,
    totalTokens: null,
    promptTokens: null,
    completionTokens: null,
    error: lastError,
    httpStatus: lastHttpStatus,
  };
}
