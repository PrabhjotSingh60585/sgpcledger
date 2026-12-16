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
export type ProviderCatalogueItem = Omit<AiProviderDiagnostic, 'configured'>;
export const AI_PROVIDER_CATALOGUE: readonly ProviderCatalogueItem[] = [
  { provider: GATEWAY_PROVIDER, label: 'Vercel AI Gateway', model: DEFAULT_GATEWAY_MODEL,
    endpointHost: 'ai-gateway.vercel.sh', supportsVision: true, supportsAdvisoryChat: true },
];
