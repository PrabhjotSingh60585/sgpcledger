/** Public gateway metadata only: no credential or live health information. */
import type { AiProviderDiagnostic } from './provider-router';

export const GATEWAY_PROVIDER = 'vercel_gateway' as const;
export const GATEWAY_BASE_URL = 'https://ai-gateway.vercel.sh/v1';
export const DEFAULT_GATEWAY_MODEL = 'openai/gpt-4o-mini';
export const DEFAULT_GATEWAY_BACKUP_MODEL = 'google/gemini-2.5-flash';
export const GATEWAY_MODEL_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[a-zA-Z0-9][a-zA-Z0-9._-]*$/;

export function isGatewayModelId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 160 && GATEWAY_MODEL_PATTERN.test(value);
}

export function resolveGatewayApiKey(oidcTokenHeader?: string | null): string {
  const headerToken = typeof oidcTokenHeader === 'string' ? oidcTokenHeader.trim() : '';
  if (headerToken) return headerToken;
  for (const key of ['AI_GATEWAY_API_KEY', 'VERCEL_AI_GATEWAY_API_KEY', 'SGPC_AI_GATEWAY_API_KEY', 'VERCEL_OIDC_TOKEN'] as const) {
    const val = process.env[key]?.trim();
    if (val) return val;
  }
  return '';
}

export function resolveGatewayModelEnv(primaryKey: string, aliasKey: string | null, fallback: string): string {
  for (const key of aliasKey ? [primaryKey, aliasKey] : [primaryKey]) {
    const raw = process.env[key];
    if (typeof raw === 'string' && raw.trim().length > 0) {
      const trimmed = raw.trim();
      if (!isGatewayModelId(trimmed)) {
        throw new Error(`Invalid ${key}: use Vercel Gateway creator/model format.`);
      }
      return trimmed;
    }
  }
  return fallback;
}

export function inspectGatewayDefaultEnv(): {
  primary: string;
  backup: string;
  vision: string;
  visionBackup: string;
  invalidEnvKeys: string[];
} {
  const invalidEnvKeys: string[] = [];
  const pick = (primaryKey: string, aliasKey: string | null, fallback: string) => {
    for (const key of aliasKey ? [primaryKey, aliasKey] : [primaryKey]) {
      const raw = process.env[key];
      if (typeof raw === 'string' && raw.trim().length > 0) {
        const trimmed = raw.trim();
        if (isGatewayModelId(trimmed)) return trimmed;
        invalidEnvKeys.push(key);
        return '';
      }
    }
    return fallback;
  };
  return {
    primary: pick('AI_GATEWAY_MODEL', 'SGPC_AI_GATEWAY_MODEL', DEFAULT_GATEWAY_MODEL),
    backup: pick('AI_GATEWAY_BACKUP_MODEL', 'SGPC_AI_GATEWAY_BACKUP_MODEL', DEFAULT_GATEWAY_BACKUP_MODEL),
    vision: pick('AI_GATEWAY_VISION_MODEL', 'SGPC_AI_GATEWAY_VISION_MODEL', DEFAULT_GATEWAY_MODEL),
    visionBackup: pick('AI_GATEWAY_VISION_BACKUP_MODEL', 'SGPC_AI_GATEWAY_VISION_BACKUP_MODEL', DEFAULT_GATEWAY_BACKUP_MODEL),
    invalidEnvKeys,
  };
}

export type GatewayModelCapabilityStatus = 'verified' | 'declared' | 'unknown';

export interface GatewayModelDescriptor {
  id: string;
  creator: string;
  name: string;
  type: string;
  contextWindow: number | null;
  maxTokens: number | null;
  capabilities: {
    text: boolean;
    vision: boolean | null;
    json: boolean | null;
    reasoning: boolean | null;
    tools: boolean | null;
  };
  capabilityStatus: GatewayModelCapabilityStatus;
  pricing: {
    inputPerMillionUsd: number | null;
    outputPerMillionUsd: number | null;
  };
}

function parsePerMillionPrice(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return raw < 0.01 ? Number((raw * 1e6).toFixed(4)) : Number(raw.toFixed(4));
  }
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return parsed < 0.01 ? Number((parsed * 1e6).toFixed(4)) : Number(parsed.toFixed(4));
    }
  }
  return null;
}

export function normalizeGatewayModelsResponse(raw: unknown): GatewayModelDescriptor[] {
  const rows = raw && typeof raw === 'object' && Array.isArray((raw as { data?: unknown[] }).data)
    ? (raw as { data: unknown[] }).data
    : [];
  const byId = new Map<string, GatewayModelDescriptor>();
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Record<string, unknown>;
    const id = typeof m.id === 'string' ? m.id.trim() : '';
    if (!isGatewayModelId(id)) continue;
    const type = typeof m.type === 'string' && m.type.trim() ? m.type.trim().toLowerCase() : 'language';
    if (!['language', 'text', 'chat'].includes(type)) continue;

    const tags = Array.isArray(m.tags) ? m.tags.map(t => String(t).toLowerCase()) : [];
    const capsObj = m.capabilities && typeof m.capabilities === 'object' ? (m.capabilities as Record<string, unknown>) : null;
    const archObj = m.architecture && typeof m.architecture === 'object' ? (m.architecture as Record<string, unknown>) : null;
    const inputModalities = Array.isArray(archObj?.input_modalities)
      ? archObj.input_modalities.map(v => String(v).toLowerCase())
      : Array.isArray(m.input_modalities)
        ? m.input_modalities.map(v => String(v).toLowerCase())
        : [];
    const hasDeclaredMeta = tags.length > 0 || capsObj !== null || inputModalities.length > 0;

    const vision = typeof capsObj?.vision === 'boolean'
      ? capsObj.vision
      : inputModalities.length > 0
        ? inputModalities.includes('image')
        : tags.some(t => t === 'vision' || t === 'multimodal' || t === 'image')
          ? true
          : null;
    const json = typeof capsObj?.json === 'boolean'
      ? capsObj.json
      : tags.some(t => t === 'json' || t === 'structured-outputs' || t === 'structured_output')
        ? true
        : null;
    const reasoning = typeof capsObj?.reasoning === 'boolean'
      ? capsObj.reasoning
      : tags.some(t => t === 'reasoning' || t === 'thinking')
        ? true
        : null;
    const tools = typeof capsObj?.tools === 'boolean'
      ? capsObj.tools
      : tags.some(t => t === 'tool-use' || t === 'tools' || t === 'function-calling')
        ? true
        : null;

    const contextRaw = m.context_window ?? m.context_length;
    const maxTokRaw = m.max_tokens ?? m.max_output_tokens;
    const pricingObj = m.pricing && typeof m.pricing === 'object' ? (m.pricing as Record<string, unknown>) : {};
    const creator = (typeof m.owned_by === 'string' && m.owned_by.trim())
      || (typeof m.creator === 'string' && m.creator.trim())
      || id.split('/')[0];

    byId.set(id, {
      id,
      creator,
      name: typeof m.name === 'string' && m.name.trim() ? m.name.trim() : id,
      type,
      contextWindow: typeof contextRaw === 'number' && Number.isFinite(contextRaw) && contextRaw > 0 ? contextRaw : null,
      maxTokens: typeof maxTokRaw === 'number' && Number.isFinite(maxTokRaw) && maxTokRaw > 0 ? maxTokRaw : null,
      capabilities: { text: true, vision, json, reasoning, tools },
      capabilityStatus: hasDeclaredMeta ? 'declared' : 'unknown',
      pricing: {
        inputPerMillionUsd: parsePerMillionPrice(pricingObj.input ?? pricingObj.prompt),
        outputPerMillionUsd: parsePerMillionPrice(pricingObj.output ?? pricingObj.completion),
      },
    });
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)).slice(0, 1000);
}

export type ProviderCatalogueItem = Omit<AiProviderDiagnostic, 'configured'>;
export const AI_PROVIDER_CATALOGUE: readonly ProviderCatalogueItem[] = [
  { provider: GATEWAY_PROVIDER, label: 'Vercel AI Gateway', model: DEFAULT_GATEWAY_MODEL,
    endpointHost: 'ai-gateway.vercel.sh', supportsVision: true, supportsAdvisoryChat: true },
];
