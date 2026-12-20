/** One server-side AI connection. Model developers are not separate ERP providers. */
import { AI_PROVIDER_CATALOGUE, DEFAULT_GATEWAY_MODEL, GATEWAY_BASE_URL, GATEWAY_PROVIDER, inspectGatewayDefaultEnv, isGatewayModelId, resolveGatewayApiKey } from './provider-catalog';

export type AiProviderId = 'vercel_gateway' | 'deterministic';
export type Provider = Exclude<AiProviderId, 'deterministic'>;

export interface AiProviderDiagnostic {
  provider: Provider;
  label: string;
  configured: boolean;
  model: string;
  endpointHost: string;
  supportsVision: boolean;
  supportsAdvisoryChat: boolean;
  invalidEnvKeys?: string[];
}
export interface AiCompletionResult {
  ok: boolean;
  provider: AiProviderId;
  model: string;
  tokens?: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  upstreamProvider?: string | null;
  requestId?: string | null;
  correlationId?: string;
  text?: string;
  fallbackReason?: string;
  latencyMs: number;
  status: 'healthy' | 'degraded' | 'unavailable';
}

export function getAiProviderDiagnostics(oidcTokenHeader?: string | null): AiProviderDiagnostic[] {
  const envInfo = inspectGatewayDefaultEnv();
  const isDesktop = process.env.VERCEL !== '1' && Boolean(process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT);
  const configured = Boolean(resolveGatewayApiKey(oidcTokenHeader)) && !isDesktop && envInfo.invalidEnvKeys.length === 0;
  return AI_PROVIDER_CATALOGUE.map(item => ({
    ...item,
    configured,
    model: envInfo.primary || DEFAULT_GATEWAY_MODEL,
    ...(envInfo.invalidEnvKeys.length ? { invalidEnvKeys: envInfo.invalidEnvKeys } : {}),
  }));
}
export type AiModule = 'copilot' | 'examinations' | 'ocr' | 'documents' | 'diagnostics';
export interface CompletionInput {
  systemPrompt: string;
  userPayload: string;
  module: AiModule;
  actor: string;
  imageUrl?: string;
  localOnly?: boolean;
  institution?: string;
  playground?: boolean;
  jsonResponse?: boolean;
  temperature?: number;
  testProvider?: Provider;
  /** Only administrator-approved saved models are eligible for diagnostics. */
  testModel?: string;
  correlationId?: string;
  /** Request-time Vercel OIDC token forwarded from x-vercel-oidc-token header. */
  oidcToken?: string | null;
}

function makeCorrelationId(provided?: string): string {
  if (typeof provided === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(provided)) return provided;
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function requestAdvisoryChatCompletion(input: CompletionInput): Promise<AiCompletionResult> {
  const start = Date.now();
  const correlationId = makeCorrelationId(input.correlationId);
  let reason = 'Configure AI_GATEWAY_API_KEY in the Vercel deployment.';
  try {
    const { loadPolicy, credentials, reserve, logAttempt } = await import('./server-policy');
    const policy = await loadPolicy(input.institution);
    if (policy.paused) throw new Error('AI paused');
    if (input.module !== 'diagnostics' && policy.disabled.includes(input.module)) throw new Error('Module disabled');
    // Removing the local provider must never change permission to send restricted data externally.
    const restricted = input.localOnly || policy.localOnly ||
      (input.module !== 'diagnostics' && /\b(payroll|payslip|salary|student (?:id|name|records?)|admission (?:no|number)|aadhaar)\b/i.test(input.userPayload));
    if (restricted) throw new Error('Restricted data requires deterministic processing');
    if (input.module !== 'diagnostics' && policy.privacy.vercel_gateway &&
        !policy.privacy.vercel_gateway.includes(input.module)) throw new Error('Module disabled');
    if (input.testProvider && input.testProvider !== GATEWAY_PROVIDER) throw new Error('Unsupported AI provider');
    const target = credentials(GATEWAY_PROVIDER, policy, Boolean(input.imageUrl), input.oidcToken);
    if (!target) throw new Error(reason);
    const primary = input.imageUrl ? policy.visionModel : policy.models.vercel_gateway;
    const backup = input.imageUrl ? policy.visionBackupModel : policy.backupModel;
    const approved = [policy.models.vercel_gateway, policy.backupModel, policy.visionModel, policy.visionBackupModel];
    if (input.testModel && (!input.testProvider || !approved.includes(input.testModel))) throw new Error('Select a saved gateway model');
    const order = input.testProvider ? [input.testModel || primary] : [primary, backup];
    const redact = (s: string) => s
      .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[email removed]')
      .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g,'[PAN removed]')
      .replace(/\b\d{4}[ -]\d{4}[ -]\d{4}\b/g,'[identifier removed]');
    const payload = redact(input.userPayload);
    const content = input.imageUrl ? [{ type: 'text', text: payload }, { type: 'image_url', image_url: { url: input.imageUrl } }] : payload;
    const maxTokens = input.testProvider && !input.playground ? 16 : 2000;
    let attemptedAnyModel = false;
    for (const model of new Set(order)) {
      if (!isGatewayModelId(model)) continue;
      attemptedAnyModel = true;
      const reservation = await reserve(policy, input, GATEWAY_PROVIDER, maxTokens);
      const started = Date.now();
      let retry = false;
      let result: AiCompletionResult = { ok: false, provider: GATEWAY_PROVIDER, model, status: 'unavailable', latencyMs: 0, correlationId };
      try {
        const response = await fetch(GATEWAY_BASE_URL + '/chat/completions', {
          method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000),
          headers: { Authorization: 'Bearer ' + target.key, 'Content-Type': 'application/json', 'x-correlation-id': correlationId },
          body: JSON.stringify({ model, max_tokens: maxTokens, temperature: input.temperature,
            response_format: input.jsonResponse ? { type: 'json_object' } : undefined,
            messages: [{role: 'system', content: redact(input.systemPrompt)}, {role: 'user', content}] }),
        });
        const headerReqId = response.headers.get('x-request-id') || response.headers.get('x-vercel-id') || null;
        if (response.ok) {
          const data = await response.json();
          const text = data.choices?.[0]?.message?.content;
          const promptTokens = typeof data.usage?.prompt_tokens === 'number' ? data.usage.prompt_tokens : null;
          const completionTokens = typeof data.usage?.completion_tokens === 'number' ? data.usage.completion_tokens : null;
          const upstreamProvider = typeof data.provider === 'string' && data.provider.trim()
            ? data.provider.trim()
            : (response.headers.get('x-vercel-ai-provider') || null);
          const requestId = (typeof data.id === 'string' && data.id.trim() ? data.id.trim() : headerReqId);
          if (typeof text === 'string' && text.trim()) {
            result = {
              ...result,
              ok: true,
              status: 'healthy',
              text: text.trim(),
              tokens: data.usage?.total_tokens,
              promptTokens,
              completionTokens,
              upstreamProvider,
              requestId,
            };
          } else {
            result.requestId = headerReqId;
            reason = 'Vercel AI Gateway returned no completion.';
          }
        } else {
          result.requestId = headerReqId;
          const statusHint =
            response.status === 401
              ? ' (invalid or expired AI_GATEWAY_API_KEY / OIDC token)'
              : response.status === 402
                ? ' (insufficient Vercel AI Gateway credits)'
                : response.status === 403
                  ? ' (forbidden by Vercel AI Gateway policy)'
                  : response.status === 404
                    ? ' (model not found on Vercel AI Gateway)'
                    : response.status === 429
                      ? ' (rate limited by Vercel AI Gateway)'
                      : '';
          reason = `Vercel AI Gateway returned HTTP ${response.status}${statusHint} [${correlationId}]`;
          // Retry only an explicit unavailable/rate-limited response, not auth failures or ambiguous timeouts.
          retry = response.status === 404 || response.status === 429 || response.status >= 500;
        }
      } catch {
        reason = `Vercel AI Gateway could not be reached or returned an invalid response [${correlationId}].`;
      }
      result.latencyMs = Date.now() - started;
      await logAttempt(input, result, reservation);
      if (result.ok) return result;
      if (!retry) break;
    }
    if (!attemptedAnyModel) {
      reason = 'No valid Vercel AI Gateway model ID is configured.';
    }
  } catch (error) {
    reason = error instanceof Error && (
      ['Usage limit reached', 'Module disabled', 'AI paused', 'Spending limit reached',
      'Configure provider pricing for spending limits', 'Restricted data requires deterministic processing',
      'Configure AI_GATEWAY_API_KEY in the Vercel deployment.', 'Select a saved gateway model', 'Unsupported AI provider'].includes(error.message) ||
      error.message.startsWith('Invalid AI_GATEWAY_') ||
      error.message.startsWith('Invalid SGPC_AI_GATEWAY_')
    )
      ? error.message : 'AI settings or usage tracking unavailable.';
  }
  return { ok: false, provider: 'deterministic', model: 'rule-based', status: 'unavailable', latencyMs: Date.now()-start, fallbackReason: reason, correlationId };
}
