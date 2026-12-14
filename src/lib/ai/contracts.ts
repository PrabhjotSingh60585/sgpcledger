/**
 * SGPC Ledger — AI Connect Centre 3.0 shared contracts.
 *
 * These types are the single normalized vocabulary for providers, capabilities,
 * measures, statuses and error categories. They are type-only plus frozen
 * constant lists, so they can be imported from server and client bundles.
 */

/** Final status of a logical task or of one billable attempt. */
export const AI_TASK_STATUSES = [
  'complete',
  'refused',
  'blocked',
  'retryable',
  'unavailable',
  'pending-review',
  'cancelled',
  'failed',
] as const;
export type AiTaskStatus = (typeof AI_TASK_STATUSES)[number];

/** Capability flags. A call fails preflight when the flag is not `supported`. */
export const AI_CAPABILITIES = [
  'text',
  'structured_json',
  'tool_calling',
  'vision',
  'ocr',
  'document',
  'embedding',
  'rerank',
  'audio_transcription',
  'text_to_speech',
  'image_generation',
  'streaming',
] as const;
export type AiCapability = (typeof AI_CAPABILITIES)[number];
export type CapabilitySupport = 'supported' | 'unsupported' | 'unknown';

/** Data classes. Confidential and restricted content never leaves approved hosts. */
export const AI_DATA_CLASSES = ['public', 'internal', 'confidential', 'restricted'] as const;
export type AiDataClass = (typeof AI_DATA_CLASSES)[number];

/** Error taxonomy. One attempt carries exactly one category. */
export const AI_ERROR_CATEGORIES = [
  'auth',
  'rate_limit',
  'quota',
  'timeout',
  'network',
  'bad_request',
  'unsupported_capability',
  'provider_error',
  'invalid_output',
  'policy_blocked',
  'cancelled',
  'unknown',
] as const;
export type AiErrorCategory = (typeof AI_ERROR_CATEGORIES)[number];

/** Quality of a reported measure. Unknown is never treated as zero. */
export type Measurement = 'measured' | 'estimated' | 'unknown';

export interface ModelDescriptor {
  /** Canonical `provider:endpoint:model` key used in reports. */
  key: string;
  provider: string;
  endpointHost: string;
  /** Upstream developer (for example `meta`, `openai`), when known. */
  upstream: string | null;
  modelId: string;
  /** Exact pinned version or deployment name. Unknown stays null. */
  version: string | null;
  capabilities: Partial<Record<AiCapability, CapabilitySupport>>;
  contextTokens: number | null;
  maxOutputTokens: number | null;
  licence: string | null;
  status: 'stable' | 'beta' | 'retired' | 'unknown';
  region: string | null;
  retirementDate: string | null;
}

/** Normalized adapter surface. Adapters wrap existing call paths; they do not replace them. */
export interface AiProviderAdapter {
  readonly provider: string;
  discoverModels?(): Promise<ModelDescriptor[]>;
  getCapabilities(modelId: string): Partial<Record<AiCapability, CapabilitySupport>>;
  validateCredential?(): Promise<{ valid: boolean; reason?: string }>;
  healthCheck?(): Promise<{ status: 'healthy' | 'degraded' | 'unavailable'; latencyMs: number | null }>;
  getQuota?(): Promise<{ remaining: number | null; unit: string; source: string }>;
}

/** Map a provider HTTP status or message to one taxonomy category. */
export function classifyError(status: number | null, message?: string): AiErrorCategory {
  const text = (message || '').toLowerCase();
  if (/\bcancell?ed|aborted\b/.test(text)) return 'cancelled';
  if (/\bpolicy|not permitted|blocked by|forbidden by policy\b/.test(text)) return 'policy_blocked';
  if (/\b(unsupported|not support|does not support|no vision|capability)\b/.test(text)) return 'unsupported_capability';
  if (/\brate.?limit|too many requests|retry-after\b/.test(text)) return 'rate_limit';
  if (/\bquota|credits|insufficient (funds|balance)|billing\b/.test(text)) return 'quota';
  if (/\btimeout|timed out\b/.test(text)) return 'timeout';
  if (/\benotfound|econnrefused|econnreset|network|dns|fetch failed\b/.test(text)) return 'network';
  if (status === 401 || status === 403) return 'auth';
  if (status === 408 || status === 504) return 'timeout';
  if (status === 429) return 'rate_limit';
  if (status === 400 || status === 422) return 'bad_request';
  if (status === 402) return 'quota';
  if (status !== null && status >= 500) return 'provider_error';
  return 'unknown';
}

/** A retry is safe only when the provider did not confirm a billable completion. */
export function isRetryable(category: AiErrorCategory): boolean {
  return category === 'rate_limit' || category === 'timeout' || category === 'network' || category === 'provider_error';
}

/** Only these categories are certain to have produced no billable charge. */
export function isCertainlyUnbilled(status: AiTaskStatus, category: AiErrorCategory): boolean {
  if (status === 'blocked' || status === 'unavailable' || status === 'cancelled') return true;
  return category === 'auth' || category === 'bad_request' || category === 'unsupported_capability' || category === 'policy_blocked';
}

export interface RateCardLine {
  dimension: string;
  /** Price per single billing unit, in integer micro units of `currency` (1 USD = 1_000_000). */
  pricePerUnitMicro: number;
}

export interface RateCard {
  id: string;
  provider: string;
  modelId: string;
  currency: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  version: number;
  lines: RateCardLine[];
  sourceUrl: string | null;
  approvedBy: string | null;
}
