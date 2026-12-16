/** One server-side AI connection. Model developers are not separate ERP providers. */
import { AI_PROVIDER_CATALOGUE, DEFAULT_GATEWAY_MODEL, GATEWAY_BASE_URL, GATEWAY_PROVIDER, isGatewayModelId } from './provider-catalog';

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
}
export interface AiCompletionResult {
  ok: boolean;
  provider: AiProviderId;
  model: string;
  tokens?: number;
  text?: string;
  fallbackReason?: string;
  latencyMs: number;
  status: 'healthy' | 'degraded' | 'unavailable';
}

export function getAiProviderDiagnostics(): AiProviderDiagnostic[] {
  return AI_PROVIDER_CATALOGUE.map(item => ({ ...item,
    configured: Boolean(process.env.AI_GATEWAY_API_KEY?.trim()) && !(process.env.VERCEL !== '1' && process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT),
    model: isGatewayModelId(process.env.AI_GATEWAY_MODEL) ? process.env.AI_GATEWAY_MODEL : DEFAULT_GATEWAY_MODEL,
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
}

export async function requestAdvisoryChatCompletion(input: CompletionInput): Promise<AiCompletionResult> {
  const start = Date.now();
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
    const target = credentials(GATEWAY_PROVIDER, policy, Boolean(input.imageUrl));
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
    for (const model of new Set(order)) {
      if (!isGatewayModelId(model)) continue;
      const reservation = await reserve(policy, input, GATEWAY_PROVIDER, maxTokens);
      const started = Date.now();
      let retry = false;
      let result: AiCompletionResult = { ok: false, provider: GATEWAY_PROVIDER, model, status: 'unavailable', latencyMs: 0 };
      try {
        const response = await fetch(GATEWAY_BASE_URL + '/chat/completions', {
          method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000),
          headers: { Authorization: 'Bearer ' + target.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, max_tokens: maxTokens, temperature: input.temperature,
            response_format: input.jsonResponse ? { type: 'json_object' } : undefined,
            messages: [{role: 'system', content: redact(input.systemPrompt)}, {role: 'user', content}] }),
        });
        if (response.ok) {
          const data = await response.json();
          const text = data.choices?.[0]?.message?.content;
          if (typeof text === 'string' && text.trim()) result = { ...result, ok: true, status: 'healthy',
            text: text.trim(), tokens: data.usage?.total_tokens };
          else reason = 'Vercel AI Gateway returned no completion.';
        } else {
          reason = 'Vercel AI Gateway returned HTTP ' + response.status;
          // Retry only an explicit unavailable/rate-limited response, not auth failures or ambiguous timeouts.
          retry = response.status === 404 || response.status === 429 || response.status >= 500;
        }
      } catch { reason = 'Vercel AI Gateway could not be reached or returned an invalid response.'; }
      result.latencyMs = Date.now() - started;
      await logAttempt(input, result, reservation);
      if (result.ok) return result;
      if (!retry) break;
    }
  } catch (error) {
    reason = error instanceof Error && ['Usage limit reached', 'Module disabled', 'AI paused', 'Spending limit reached',
      'Configure provider pricing for spending limits', 'Restricted data requires deterministic processing',
      'Configure AI_GATEWAY_API_KEY in the Vercel deployment.', 'Select a saved gateway model', 'Unsupported AI provider'].includes(error.message)
      ? error.message : 'AI settings or usage tracking unavailable.';
  }
  return { ok: false, provider: 'deterministic', model: 'rule-based', status: 'unavailable', latencyMs: Date.now()-start, fallbackReason: reason };
}
