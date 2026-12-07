import 'server-only';
import OpenAI from 'openai';
import { createNvidiaClient, getNvidiaModel, isNvidiaConfigured } from './providers/nvidia';

type ProviderName = 'nvidia' | 'groq' | 'mistral';
type GatewayMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string | Array<
    | { type: 'text'; text: string }
    | { type: 'image_url'; image_url: { url: string; detail?: string } }
  >;
};

type GatewayRequest = {
  messages: GatewayMessage[];
  temperature?: number;
  max_tokens?: number;
  response_format?: { type: 'json_object' | 'text' };
  task?: string;
  allowFallback?: boolean;
  confidential?: boolean;
};

type ProviderConfig = {
  name: ProviderName;
  key?: string;
  baseURL: string;
  model?: string;
};

export class AIGatewayError extends Error {
  constructor(message: string, readonly code: 'disabled' | 'unavailable' | 'provider_error') {
    super(message);
    this.name = 'AIGatewayError';
  }
}

function getProviderConfig(name: ProviderName, task?: string): ProviderConfig | null {
  if (name === 'nvidia') {
    if (!isNvidiaConfigured()) return null;
    return {
      name,
      key: process.env.NVIDIA_API_KEY?.trim(),
      baseURL: 'https://integrate.api.nvidia.com/v1',
      model: getNvidiaModel(task),
    };
  }

  const isGroq = name === 'groq';
  const key = process.env[isGroq ? 'GROQ_API_KEY' : 'MISTRAL_API_KEY']?.trim();
  if (!key) return null;
  return {
    name,
    key,
    baseURL: isGroq ? 'https://api.groq.com/openai/v1' : 'https://api.mistral.ai/v1',
    model: isGroq
      ? process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile'
      : process.env.MISTRAL_MODEL?.trim() || 'mistral-small-latest',
  };
}

function configuredFallbacks(): ProviderName[] {
  const configured = (process.env.AI_FALLBACK_PROVIDERS || '')
    .split(',')
    .map(value => value.trim().toLowerCase())
    .filter((value): value is ProviderName => value === 'groq' || value === 'mistral');
  return [...new Set(configured)];
}

function createClient(config: ProviderConfig) {
  if (config.name === 'nvidia') return createNvidiaClient();
  return new OpenAI({ apiKey: config.key, baseURL: config.baseURL, timeout: 30_000, maxRetries: 1 });
}

/**
 * Central server-only AI entry point. Third-party fallbacks require both an
 * explicit per-request opt-in and an operator allowlist; confidential payloads
 * never leave NVIDIA through the fallback path.
 */
export async function createAICompletion(request: GatewayRequest) {
  if (process.env.AI_ENABLED !== 'true') {
    throw new AIGatewayError('AI services are disabled by configuration.', 'disabled');
  }

  const { task, allowFallback = false, confidential = true, ...completion } = request;
  const primaryName = (process.env.AI_PROVIDER || 'nvidia').trim().toLowerCase();
  if (primaryName !== 'nvidia') {
    throw new AIGatewayError('AI_PROVIDER must be set to nvidia.', 'unavailable');
  }

  const primary = getProviderConfig('nvidia', task);
  if (!primary) throw new AIGatewayError('NVIDIA NIM is not configured.', 'unavailable');

  const allowedFallbacks = allowFallback && !confidential ? configuredFallbacks() : [];
  const candidates = [primary, ...allowedFallbacks
    .map(name => getProviderConfig(name, task))
    .filter((provider): provider is ProviderConfig => provider !== null)];
  let lastError: unknown;

  for (const provider of candidates) {
    try {
      const client = createClient(provider);
      const response = await client.chat.completions.create({
        ...completion,
        model: provider.model!,
        max_tokens: Math.min(completion.max_tokens ?? 2048, Number(process.env.AI_MAX_TOKENS) || 2048),
      });
      return { response, provider: provider.name };
    } catch (error) {
      lastError = error;
    }
  }

  // Do not include provider responses or submitted content in application logs.
  if (lastError instanceof Error) {
    console.warn('[SGPC AI Gateway] Provider request failed:', lastError.name);
  }
  throw new AIGatewayError('Configured AI providers are unavailable.', 'provider_error');
}

export function getAIGatewayStatus() {
  const enabled = process.env.AI_ENABLED === 'true';
  const provider = (process.env.AI_PROVIDER || 'nvidia').trim().toLowerCase();
  return {
    enabled,
    provider: provider === 'nvidia' ? 'nvidia' : 'unavailable',
    configured: enabled && provider === 'nvidia' && isNvidiaConfigured(),
    fallbacksEnabled: enabled && configuredFallbacks().length > 0,
    modelConfigured: Boolean(process.env.NVIDIA_MODEL?.trim()),
  };
}
