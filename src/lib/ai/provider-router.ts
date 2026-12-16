/**
 * Centralized Server-Side AI Provider Router & Diagnostics
 * Supports Vercel AI Gateway single-key mode and legacy deployments.
 * Never logs or exposes API keys, and never silently hops to unapproved keyless services.
 */

import { AI_PROVIDER_CATALOGUE } from './provider-catalog';

export type AiProviderId = 'vercel_gateway' | 'nvidia_nim' | 'openai' | 'groq' | 'mistral' | 'gemini' | 'ollama' | 'huggingface' | 'deepseek' | 'custom' | 'deterministic';

export interface AiProviderDiagnostic {
  provider: Exclude<AiProviderId, 'deterministic'>;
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

// Deployment mode is server-side. Explicit mode fails closed without a key.
export const VERCEL_GATEWAY_BASE_URL = 'https://ai-gateway.vercel.sh/v1';
export const DEFAULT_GATEWAY_MODEL = 'openai/gpt-4o-mini';
export function isVercelGatewayMode(): boolean {
  return process.env.SGPC_AI_MODE === 'single_gateway' ||
    process.env.SGPC_AI_PROVIDER === 'vercel_gateway' ||
    Boolean(process.env.AI_GATEWAY_API_KEY?.trim());
}
export function gatewayModel(vision = false): string {
  return (vision ? process.env.SGPC_AI_GATEWAY_VISION_MODEL : process.env.SGPC_AI_GATEWAY_MODEL)?.trim() || DEFAULT_GATEWAY_MODEL;
}
export function validGatewayModel(model: string): boolean {
  return /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.:-]+$/.test(model) && model.length <= 160;
}

const DEFAULT_NIM_BASE_URL = 'https://integrate.api.nvidia.com/v1';

export function validateNimBaseUrl(rawUrl?: string): { valid: boolean; baseUrl: string; host: string; error?: string } {
  const candidate = (rawUrl || DEFAULT_NIM_BASE_URL).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
      return { valid: false, baseUrl: candidate, host: parsed.host, error: 'Non-HTTPS NIM endpoint rejected' };
    }
    const allowedHosts = new Set([
      'integrate.api.nvidia.com',
      ...(process.env.NVIDIA_NIM_ALLOWED_HOSTS || '')
        .split(',')
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean),
    ]);
    if (!allowedHosts.has(parsed.hostname.toLowerCase())) {
      return { valid: false, baseUrl: candidate, host: parsed.host, error: `Host ${parsed.hostname} not in NVIDIA_NIM_ALLOWED_HOSTS` };
    }
    return { valid: true, baseUrl: candidate, host: parsed.host };
  } catch {
    return { valid: false, baseUrl: candidate, host: 'invalid', error: 'Invalid NVIDIA_NIM_BASE_URL' };
  }
}

export function customBaseUrl() {
  try {
    const url = new URL(process.env.SGPC_AI_CUSTOM_BASE_URL || '');
    if (url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash) {
      return url.href.replace(/\/+$/, '');
    }
  } catch { /* Unconfigured deployment. */ }
}

export function getAiProviderDiagnostics(): AiProviderDiagnostic[] {
  if (isVercelGatewayMode()) {
    const model = gatewayModel();
    return [{ provider:'vercel_gateway', label:'Vercel AI Gateway', configured:Boolean(process.env.AI_GATEWAY_API_KEY?.trim()) && validGatewayModel(model),
      model, endpointHost:'ai-gateway.vercel.sh', supportsVision:validGatewayModel(gatewayModel(true)), supportsAdvisoryChat:true }];
  }
  const nimUrl = validateNimBaseUrl(process.env.NVIDIA_NIM_BASE_URL);
  const customUrl = customBaseUrl();
  const configuration: Record<Exclude<AiProviderId, 'deterministic'>, { configured: boolean; model?: string; endpointHost?: string; supportsVision?: boolean }> = {
    vercel_gateway: { configured: false },
    nvidia_nim: { configured: Boolean((process.env.NVIDIA_API_KEY || process.env.NIM_API_KEY) && nimUrl.valid), model: process.env.NVIDIA_NIM_MODEL, endpointHost: nimUrl.host },
    openai: { configured: Boolean(process.env.OPENAI_API_KEY), model: process.env.OPENAI_MODEL },
    groq: { configured: Boolean(process.env.GROQ_API_KEY), model: process.env.GROQ_MODEL, supportsVision: Boolean(process.env.GROQ_VISION_MODEL) },
    mistral: { configured: Boolean(process.env.MISTRAL_API_KEY), model: process.env.MISTRAL_MODEL },
    gemini: { configured: Boolean(process.env.GEMINI_API_KEY), model: process.env.GEMINI_MODEL },
    ollama: { configured: process.env.SGPC_OLLAMA_ENABLED === 'true', model: process.env.OLLAMA_MODEL },
    huggingface: { configured: Boolean(process.env.HF_TOKEN), model: process.env.HF_MODEL },
    deepseek: { configured: Boolean(process.env.DEEPSEEK_API_KEY), model: process.env.DEEPSEEK_MODEL },
    custom: { configured: Boolean(customUrl && process.env.SGPC_AI_CUSTOM_KEY), model: process.env.SGPC_AI_CUSTOM_MODEL, endpointHost: customUrl ? new URL(customUrl).host : 'unconfigured' },
  };
  return AI_PROVIDER_CATALOGUE.map(item => {
    const config = configuration[item.provider];
    return { ...item, configured: config.configured, model: config.model || item.model, endpointHost: config.endpointHost || item.endpointHost, supportsVision: config.supportsVision ?? item.supportsVision };
  });
}

export type Provider = Exclude<AiProviderId, 'deterministic'>;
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
  /** Ask the provider for a JSON object body. Used by OCR field mapping. */
  jsonResponse?: boolean;
  /** Use 0 for extraction tasks that must not paraphrase. */
  temperature?: number;
  testProvider?: Provider;
}

export async function requestAdvisoryChatCompletion(input: CompletionInput): Promise<AiCompletionResult> {
  const start = Date.now();
  let reason = 'No approved provider is configured for this request.';
  try {
    const { loadPolicy, credentials, reserve, logAttempt } = await import('./server-policy');
    const policy = await loadPolicy(input.institution);
    if (policy.paused) throw new Error('AI paused');
    if (input.module !== 'diagnostics' && policy.disabled.includes(input.module)) throw new Error('Module disabled');
    const gatewayOnly = isVercelGatewayMode();
    if (gatewayOnly && input.testProvider && input.testProvider !== 'vercel_gateway') throw new Error('Only Vercel AI Gateway is enabled');
    if (gatewayOnly && !process.env.AI_GATEWAY_API_KEY?.trim()) throw new Error('Set AI_GATEWAY_API_KEY in Vercel project environment variables');
    const order: Array<Provider | null> = gatewayOnly ? ['vercel_gateway'] : input.testProvider ? [input.testProvider] : [policy.primary, policy.backup];
    const restricted = input.localOnly || policy.localOnly ||
      (input.module !== 'diagnostics' && /\b(payroll|payslip|salary|student (?:id|name|records?)|admission (?:no|number)|aadhaar)\b/i.test(input.userPayload));
    for (const id of new Set(order)) {
      if (!id || (restricted && id !== 'ollama')) continue;
      if (input.module !== 'diagnostics' && policy.privacy[id] && !policy.privacy[id]!.includes(input.module)) continue;
      const target = credentials(id, policy, Boolean(input.imageUrl));
      if (!target) {
        if (id === 'vercel_gateway') reason = 'Gateway model or credential is not configured.';
        continue;
      }
      const maxTokens = input.testProvider && !input.playground ? 16 : 2000;
      const reservation = await reserve(policy, input, id, maxTokens);
      const started = Date.now();
      let result: AiCompletionResult = { ok: false, provider: id, model: target.model, status: 'unavailable', latencyMs: 0 };
      try {
        if (id === 'ollama') {
          // Inspect the installed weights before disclosing any prompt. Ollama
          // can also expose remote models (including locally renamed aliases).
          const info = await fetch('http://127.0.0.1:11434/api/show', {
            method:'POST', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(5000),
            headers:{'Content-Type':'application/json'}, body:JSON.stringify({model:target.model}),
          });
          const model = info.ok ? await info.json() : null;
          if (!model?.model_info?.['general.architecture'] || model.remote_model || model.remote_host) {
            throw new Error('Local weights required');
          }
        }
        const payload = id === 'ollama' ? input.userPayload : input.userPayload
          .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[email removed]')
          .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g,'[PAN removed]')
          .replace(/\b\d{4}[ -]\d{4}[ -]\d{4}\b/g,'[identifier removed]');
        const content = input.imageUrl ? [{ type: 'text', text: payload }, { type: 'image_url', image_url: { url: input.imageUrl } }] : payload;
        const response = await fetch(target.url + '/chat/completions', {
          method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000),
          headers: { ...(target.key ? {Authorization: 'Bearer ' + target.key} : {}), 'Content-Type': 'application/json' },
          // Undefined options are dropped by JSON.stringify, so plain chat is unchanged.
          body: JSON.stringify({ model: target.model, max_tokens: maxTokens,
            temperature: input.temperature,
            response_format: input.jsonResponse ? { type: 'json_object' } : undefined,
            messages: [{role: 'system', content: input.systemPrompt}, {role: 'user', content}] }),
        });
        if (response.ok) {
          const data = await response.json();
          const text = data.choices?.[0]?.message?.content;
          if (typeof text === 'string' && text.trim()) result = { ...result, ok: true, status: 'healthy', text: text.trim(), tokens: data.usage?.total_tokens };
          else reason = target.label + ' returned no completion.';
        } else reason = target.label + ' returned HTTP ' + response.status;
      } catch { reason = target.label + ' could not be reached.'; }
      result.latencyMs = Date.now() - started;
      await logAttempt(input, result, reservation);
      if (result.ok) return result;
    }
  } catch (error) {
    reason = error instanceof Error && ['Usage limit reached', 'Module disabled', 'AI paused', 'Spending limit reached', 'Configure provider pricing for spending limits', 'Only Vercel AI Gateway is enabled', 'Set AI_GATEWAY_API_KEY in Vercel project environment variables'].includes(error.message)
      ? error.message : 'AI settings or usage tracking unavailable.';
  }
  return { ok: false, provider: 'deterministic', model: 'rule-based', status: 'unavailable', latencyMs: Date.now()-start, fallbackReason: reason };
}
