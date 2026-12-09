/**
 * Centralized Server-Side AI Provider Router & Diagnostics
 * Supports OpenAI, NVIDIA NIM (hosted or allowlisted self-hosted), Groq, and Mistral.
 * Never logs or exposes API keys, and never silently hops to unapproved keyless services.
 */

export type AiProviderId = 'nvidia_nim' | 'openai' | 'groq' | 'mistral' | 'gemini' | 'deterministic';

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
    const policy = await loadPolicy();
    if (input.module !== 'diagnostics' && policy.disabled.includes(input.module)) throw new Error('Module disabled');
    const order = input.testProvider ? [input.testProvider] : [policy.primary, policy.backup];
    for (const id of new Set(order)) {
      if (!id) continue;
      if (input.module !== 'diagnostics' && policy.privacy[id] && !policy.privacy[id]!.includes(input.module)) continue;
      const target = credentials(id, policy, Boolean(input.imageUrl));
      if (!target) continue;
      await reserve(policy);
      const started = Date.now();
      let result: AiCompletionResult = { ok: false, provider: id, model: target.model, status: 'unavailable', latencyMs: 0 };
      try {
        const content = input.imageUrl ? [{ type: 'text', text: input.userPayload }, { type: 'image_url', image_url: { url: input.imageUrl } }] : input.userPayload;
        const response = await fetch(target.url + '/chat/completions', {
          method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000),
          headers: { Authorization: 'Bearer ' + target.key, 'Content-Type': 'application/json' },
          // Undefined options are dropped by JSON.stringify, so plain chat is unchanged.
          body: JSON.stringify({ model: target.model, max_tokens: input.testProvider ? 16 : 2000,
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
      await logAttempt(input, result, policy);
      if (result.ok) return result;
    }
  } catch (error) {
    reason = error instanceof Error && ['Usage limit reached', 'Module disabled'].includes(error.message)
      ? error.message : 'AI settings or usage tracking unavailable.';
  }
  return { ok: false, provider: 'deterministic', model: 'rule-based', status: 'unavailable', latencyMs: Date.now()-start, fallbackReason: reason };
}
