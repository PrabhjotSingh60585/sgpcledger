/**
 * Centralized Server-Side AI Provider Router & Diagnostics
 * Supports OpenAI, NVIDIA NIM (hosted or allowlisted self-hosted), Groq, and Mistral.
 * Never logs or exposes API keys, and never silently hops to unapproved keyless services.
 */

export type AiProviderId = 'nvidia_nim' | 'openai' | 'groq' | 'mistral' | 'deterministic';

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
  text?: string;
  fallbackReason?: string;
  latencyMs: number;
  status: 'healthy' | 'degraded' | 'unavailable';
}

const DEFAULT_NIM_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_NIM_MODEL = 'meta/llama-3.1-70b-instruct';

function validateNimBaseUrl(rawUrl?: string): { valid: boolean; baseUrl: string; host: string; error?: string } {
  const candidate = (rawUrl || DEFAULT_NIM_BASE_URL).trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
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

export async function getAiProviderDiagnostics(): Promise<AiProviderDiagnostic[]> {
  const runtimeConfig = await import('@/lib/ai/runtime-config').then((module) => module.getRuntimeAiConfig());
  const nimKey = Boolean(runtimeConfig.apiKey);
  const nimUrl = validateNimBaseUrl(process.env.NVIDIA_NIM_BASE_URL);
  return [
    {
      provider: 'nvidia_nim',
      label: 'NVIDIA NIM',
      configured: Boolean(nimKey && nimUrl.valid),
      model: runtimeConfig.model || DEFAULT_NIM_MODEL,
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
      model: 'llama-3.3-70b-versatile',
      endpointHost: 'api.groq.com',
      supportsVision: true,
      supportsAdvisoryChat: true,
    },
    {
      provider: 'mistral',
      label: 'Mistral AI',
      configured: Boolean(process.env.MISTRAL_API_KEY),
      model: 'pixtral-12b-2409',
      endpointHost: 'api.mistral.ai',
      supportsVision: true,
      supportsAdvisoryChat: true,
    },
  ];
}

export async function requestAdvisoryChatCompletion({
  systemPrompt,
  userPayload,
  preferredProvider,
  timeoutMs = 15000,
}: {
  systemPrompt: string;
  userPayload: string;
  preferredProvider?: 'nvidia_nim' | 'openai' | 'auto';
  timeoutMs?: number;
}): Promise<AiCompletionResult> {
  const startedAt = Date.now();
  const mode = preferredProvider || (process.env.SGPC_AI_PROVIDER as 'nvidia_nim' | 'openai' | 'auto') || 'auto';

  const runtimeConfig = await import('@/lib/ai/runtime-config').then((module) => module.getRuntimeAiConfig());
  const nimApiKey = runtimeConfig.apiKey;
  const openAiKey = process.env.OPENAI_API_KEY;
  const nimUrl = validateNimBaseUrl(process.env.NVIDIA_NIM_BASE_URL);
  const nimModel = runtimeConfig.model || DEFAULT_NIM_MODEL;

  const tryNim = (mode === 'nvidia_nim' || (mode === 'auto' && Boolean(nimApiKey))) && Boolean(nimApiKey);
  if (tryNim) {
    if (!nimUrl.valid) {
      return {
        ok: false,
        provider: 'nvidia_nim',
        model: nimModel,
        fallbackReason: nimUrl.error,
        latencyMs: Date.now() - startedAt,
        status: 'unavailable',
      };
    }
    try {
      const res = await fetch(`${nimUrl.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${nimApiKey}`,
        },
        body: JSON.stringify({
          model: nimModel,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPayload },
          ],
          temperature: 0.2,
          max_tokens: 700,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        const json = await res.json();
        const text = String(json?.choices?.[0]?.message?.content || '').trim();
        if (text) {
          return {
            ok: true,
            provider: 'nvidia_nim',
            model: nimModel,
            text,
            latencyMs: Date.now() - startedAt,
            status: 'healthy',
          };
        }
      }
      if (mode === 'nvidia_nim') {
        return {
          ok: false,
          provider: 'nvidia_nim',
          model: nimModel,
          fallbackReason: `NVIDIA NIM returned HTTP ${res.status}`,
          latencyMs: Date.now() - startedAt,
          status: 'degraded',
        };
      }
    } catch (err: any) {
      if (mode === 'nvidia_nim') {
        return {
          ok: false,
          provider: 'nvidia_nim',
          model: nimModel,
          fallbackReason: err?.name === 'TimeoutError' ? 'NVIDIA NIM request timed out' : 'NVIDIA NIM unreachable',
          latencyMs: Date.now() - startedAt,
          status: 'unavailable',
        };
      }
    }
  }

  if (openAiKey && (mode === 'openai' || mode === 'auto')) {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPayload },
          ],
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        const json = await res.json();
        const text = String(json?.choices?.[0]?.message?.content || '').trim();
        if (text) {
          return {
            ok: true,
            provider: 'openai',
            model,
            text,
            latencyMs: Date.now() - startedAt,
            status: 'healthy',
          };
        }
      }
      return {
        ok: false,
        provider: 'openai',
        model,
        fallbackReason: `OpenAI returned HTTP ${res.status}`,
        latencyMs: Date.now() - startedAt,
        status: 'degraded',
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: 'openai',
        model,
        fallbackReason: err?.name === 'TimeoutError' ? 'OpenAI request timed out' : 'OpenAI unreachable',
        latencyMs: Date.now() - startedAt,
        status: 'unavailable',
      };
    }
  }

  return {
    ok: false,
    provider: 'deterministic',
    model: 'rule-based-snapshot',
    fallbackReason: 'No active LLM API key configured (OPENAI_API_KEY / NVIDIA_API_KEY)',
    latencyMs: Date.now() - startedAt,
    status: 'degraded',
  };
}
