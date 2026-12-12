/**
 * Centralized Server-Side AI Provider Router & Diagnostics
 * Supports OpenAI, NVIDIA NIM (hosted or allowlisted self-hosted), Groq, and Mistral.
 * Never logs or exposes API keys, and never silently hops to unapproved keyless services.
 */

export type AiProviderId = 'nvidia_nim' | 'openai' | 'groq' | 'mistral' | 'gemini' | 'ollama' | 'huggingface' | 'deepseek' | 'custom' | 'deterministic';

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

const DEFAULT_NIM_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_NIM_MODEL = 'meta/llama-3.1-70b-instruct';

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
  const nimKey = Boolean(process.env.NVIDIA_API_KEY || process.env.NIM_API_KEY);
  const nimUrl = validateNimBaseUrl(process.env.NVIDIA_NIM_BASE_URL);
  return [
    {
      provider: 'nvidia_nim',
      label: 'NVIDIA NIM',
      configured: Boolean(nimKey && nimUrl.valid),
      model: process.env.NVIDIA_NIM_MODEL || DEFAULT_NIM_MODEL,
      endpointHost: nimUrl.host,
      supportsVision: false,
      supportsAdvisoryChat: true,
    },
    {
      provider: 'openai',
      label: 'OpenAI',
      configured: Boolean(process.env.OPENAI_API_KEY),
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      endpointHost: 'api.openai.com',
      supportsVision: true,
      supportsAdvisoryChat: true,
    },
    {
      provider: 'groq',
      label: 'GroqCloud',
      configured: Boolean(process.env.GROQ_API_KEY),
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      endpointHost: 'api.groq.com',
      supportsVision: Boolean(process.env.GROQ_VISION_MODEL),
      supportsAdvisoryChat: true,
    },
    {
      provider: 'mistral',
      label: 'Mistral AI',
      configured: Boolean(process.env.MISTRAL_API_KEY),
      model: process.env.MISTRAL_MODEL || 'mistral-small-latest',
      endpointHost: 'api.mistral.ai',
      supportsVision: true,
      supportsAdvisoryChat: true,
    },
    { provider: 'gemini', label: 'Google Gemini', configured: Boolean(process.env.GEMINI_API_KEY),
      model: process.env.GEMINI_MODEL || 'gemini-2.5-flash', endpointHost: 'generativelanguage.googleapis.com',
      supportsVision: true, supportsAdvisoryChat: true },
    { provider: 'ollama', label: 'Ollama Local', configured: process.env.SGPC_OLLAMA_ENABLED === 'true',
      model: process.env.OLLAMA_MODEL || 'qwen3:8b', endpointHost: '127.0.0.1:11434',
      supportsVision: false, supportsAdvisoryChat: true },
    { provider: 'huggingface', label: 'Hugging Face', configured: Boolean(process.env.HF_TOKEN),
      model: process.env.HF_MODEL || 'Qwen/Qwen2.5-72B-Instruct', endpointHost: 'router.huggingface.co',
      supportsVision: false, supportsAdvisoryChat: true },
    { provider: 'deepseek', label: 'DeepSeek', configured: Boolean(process.env.DEEPSEEK_API_KEY),
      model: process.env.DEEPSEEK_MODEL || 'deepseek-flash', endpointHost: 'api.deepseek.com',
      supportsVision: false, supportsAdvisoryChat: true },
    { provider: 'custom', label: 'Custom API', configured: Boolean(customBaseUrl() && process.env.SGPC_AI_CUSTOM_KEY),
      model: process.env.SGPC_AI_CUSTOM_MODEL || 'deployment-model', endpointHost: new URL(customBaseUrl() || 'https://unconfigured').host,
      supportsVision: false, supportsAdvisoryChat: true },
  ];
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
    const order = input.testProvider ? [input.testProvider] : [policy.primary, policy.backup];
    const restricted = input.localOnly || policy.localOnly ||
      (input.module !== 'diagnostics' && /\b(payroll|payslip|salary|student (?:id|name|records?)|admission (?:no|number)|aadhaar)\b/i.test(input.userPayload));
    for (const id of new Set(order)) {
      if (!id || (restricted && id !== 'ollama')) continue;
      if (input.module !== 'diagnostics' && policy.privacy[id] && !policy.privacy[id]!.includes(input.module)) continue;
      const target = credentials(id, policy, Boolean(input.imageUrl));
      if (!target) continue;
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
    reason = error instanceof Error && ['Usage limit reached', 'Module disabled', 'AI paused', 'Spending limit reached', 'Configure provider pricing for spending limits'].includes(error.message)
      ? error.message : 'AI settings or usage tracking unavailable.';
  }
  return { ok: false, provider: 'deterministic', model: 'rule-based', status: 'unavailable', latencyMs: Date.now()-start, fallbackReason: reason };
}
