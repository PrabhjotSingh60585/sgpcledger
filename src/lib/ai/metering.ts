/**
 * SGPC Ledger — AI usage metering ledger (plan AI-10).
 *
 * One logical task contains one or more billable attempts. Every attempt gets an
 * append-only invocation event, and every metered dimension in that attempt gets
 * its own immutable meter row. Summaries are derived; they are never the only
 * record of what happened.
 *
 * Rules kept here:
 * - A provider total is stored but never added to decomposed token rows.
 * - Unknown usage stays unknown (`null`), never zero.
 * - Attempt IDs are deterministic, so a retried write cannot duplicate a charge.
 */

import type { AiErrorCategory, AiTaskStatus } from './contracts';
import type { MeterQuantity } from './cost-engine';

/** Runtime list of metered dimensions. Kept local so this module has no value imports. */
export const METER_DIMENSIONS = [
  'input_tokens',
  'output_tokens',
  'reasoning_tokens',
  'cache_read_tokens',
  'cache_write_tokens',
  'embedding_tokens',
  'tool_calls',
  'search_calls',
  'audio_seconds',
  'image_count',
  'page_count',
  'video_seconds',
  'compute_seconds',
  'request_count',
  'native_units',
] as const;
export type MeterDimension = (typeof METER_DIMENSIONS)[number];

const UNIT_BY_DIMENSION: Record<MeterDimension, string> = {
  input_tokens: 'token',
  output_tokens: 'token',
  reasoning_tokens: 'token',
  cache_read_tokens: 'token',
  cache_write_tokens: 'token',
  embedding_tokens: 'token',
  tool_calls: 'call',
  search_calls: 'call',
  audio_seconds: 'second',
  image_count: 'image',
  page_count: 'page',
  video_seconds: 'second',
  compute_seconds: 'second',
  request_count: 'request',
  native_units: 'unit',
};

export function dimensionUnit(dimension: string): string {
  return UNIT_BY_DIMENSION[dimension as MeterDimension] || 'unit';
}

export function isMeterDimension(value: string): value is MeterDimension {
  return (METER_DIMENSIONS as readonly string[]).includes(value);
}

/** Raw provider usage. Every field is optional because vendors differ. */
export interface RawProviderUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  input_tokens?: number;
  output_tokens?: number;
  cached_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  reasoning_tokens?: number;
  audio_seconds?: number;
  images?: number;
  pages?: number;
}

export interface NormalizedUsage {
  quantities: MeterQuantity[];
  /** Provider-reported total, kept for reconciliation only. Never summed with the rows. */
  providerReportedTotalTokens: number | null;
  /** True when decomposed rows and the provider total do not agree. */
  totalMismatch: boolean;
}

function positive(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Normalize vendor usage into non-overlapping meter quantities.
 *
 * Input tokens are reduced by cache-read tokens when the vendor reports cache
 * reads inside the prompt count, so cached prompt tokens are billed once only.
 */
export function normalizeUsage(raw: RawProviderUsage | null | undefined): NormalizedUsage {
  if (!raw) return { quantities: [], providerReportedTotalTokens: null, totalMismatch: false };

  const input = positive(raw.prompt_tokens) ?? positive(raw.input_tokens);
  const output = positive(raw.completion_tokens) ?? positive(raw.output_tokens);
  const cacheRead = positive(raw.cached_tokens) ?? positive(raw.cache_read_input_tokens);
  const cacheWrite = positive(raw.cache_creation_input_tokens);
  const reasoning = positive(raw.reasoning_tokens);
  const audio = positive(raw.audio_seconds);
  const images = positive(raw.images);
  const pages = positive(raw.pages);

  const quantities: MeterQuantity[] = [];
  const push = (dimension: MeterDimension, quantity: number | null) => {
    if (quantity !== null) quantities.push({ dimension, quantity, measurement: 'measured' });
  };

  if (input !== null) {
    const billableInput = cacheRead !== null ? input - cacheRead : input;
    // Guard against vendors that report cache reads outside the prompt total.
    push('input_tokens', billableInput > 0 ? billableInput : null);
    push('cache_read_tokens', cacheRead);
  } else {
    push('cache_read_tokens', cacheRead);
  }
  push('output_tokens', output);
  push('cache_write_tokens', cacheWrite);
  push('reasoning_tokens', reasoning);
  push('audio_seconds', audio);
  push('image_count', images);
  push('page_count', pages);

  const providerTotal = positive(raw.total_tokens);
  const summedTokens = quantities
    .filter((q) => q.dimension.endsWith('_tokens'))
    .reduce((sum, q) => sum + q.quantity, 0);
  const totalMismatch = providerTotal !== null && Number.isFinite(summedTokens)
    ? Math.abs(providerTotal - summedTokens) > 1
    : false;

  return { quantities, providerReportedTotalTokens: providerTotal, totalMismatch };
}

export type EntryPoint = 'web' | 'desktop' | 'automation' | 'api';

export interface InvocationEventInput {
  taskId: string;
  attemptId: string;
  branchId: string | null;
  /** Short pseudonymous actor reference. Never an email or a name. */
  actorRef: string | null;
  role: string | null;
  module: string;
  functionId: string;
  entrypoint: EntryPoint;
  provider: string;
  upstreamProvider: string | null;
  modelId: string;
  modelVersion: string | null;
  deployment: string | null;
  routingReason: string;
  providerRequestId: string | null;
  rateCardId: string | null;
  rateCardVersion: number | null;
  attemptedAt: string;
  completedAt: string | null;
  latencyMs: number | null;
  retryCount: number;
  isFallback: boolean;
  cacheType: 'none' | 'exact' | 'semantic';
  status: AiTaskStatus;
  errorCategory: AiErrorCategory | null;
  usage: NormalizedUsage;
  dataClass: 'public' | 'internal' | 'confidential' | 'restricted';
  cost: {
    status: 'measured' | 'estimated' | 'partial' | 'unknown' | 'pending';
    currency: string | null;
    microUnits: number;
    unpricedDimensions: string[];
  };
}

export interface MeterEventRow {
  id: string;
  attemptId: string;
  taskId: string;
  dimension: string;
  unit: string;
  quantity: number;
  measurement: 'measured' | 'estimated';
  branchId: string | null;
  module: string;
  functionId: string;
  provider: string;
  modelId: string;
  at: string;
}

export function assertInvocationEvent(event: InvocationEventInput): void {
  if (!event.taskId || !event.attemptId) throw new Error('Invocation needs taskId and attemptId');
  if (!event.functionId || !event.module) throw new Error('Invocation needs module and functionId');
  if (!event.provider || !event.modelId) throw new Error('Invocation needs provider and modelId');
  if (Number.isNaN(Date.parse(event.attemptedAt))) throw new Error('attemptedAt must be a valid date');
  if (event.completedAt !== null && Number.isNaN(Date.parse(event.completedAt))) {
    throw new Error('completedAt must be a valid date');
  }
  if (!Number.isInteger(event.retryCount) || event.retryCount < 0) throw new Error('retryCount must be a non-negative integer');
  if (!Number.isFinite(event.cost.microUnits) || event.cost.microUnits < 0) throw new Error('Cost must be non-negative');
  const seen = new Set<string>();
  for (const item of event.usage.quantities) {
    if (!isMeterDimension(item.dimension)) throw new Error(`Unknown meter dimension: ${item.dimension}`);
    if (!Number.isFinite(item.quantity) || item.quantity < 0) throw new Error(`Invalid quantity for ${item.dimension}`);
    if (seen.has(item.dimension)) throw new Error(`Dimension counted twice: ${item.dimension}`);
    seen.add(item.dimension);
  }
  if (event.status === 'complete' && event.usage.quantities.length === 0) {
    throw new Error('A completed invocation must record at least one meter row');
  }
}

/** One immutable row per dimension, with a deterministic ID so retries are idempotent. */
export function buildMeterRows(event: InvocationEventInput): MeterEventRow[] {
  return event.usage.quantities.map((item) => ({
    id: `${event.attemptId}__${item.dimension}`,
    attemptId: event.attemptId,
    taskId: event.taskId,
    dimension: item.dimension,
    unit: dimensionUnit(item.dimension),
    quantity: item.quantity,
    measurement: item.measurement,
    branchId: event.branchId,
    module: event.module,
    functionId: event.functionId,
    provider: event.provider,
    modelId: event.modelId,
    at: event.attemptedAt,
  }));
}

/**
 * Deterministic attempt ID: task + attempt number + provider + model + start time.
 * A retried write for the same attempt produces the same document ID.
 */
export function attemptIdFor(input: {
  taskId: string;
  attemptNumber: number;
  provider: string;
  modelId: string;
  startedAt: string;
}): string {
  const safe = (value: string) => value.replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 120);
  if (!Number.isInteger(input.attemptNumber) || input.attemptNumber < 1) {
    throw new Error('attemptNumber must be a positive integer');
  }
  return `${safe(input.taskId)}__${input.attemptNumber}__${safe(input.provider)}__${safe(input.modelId)}__${safe(input.startedAt)}`;
}

/** Stable logical-task ID from a tenant-scoped idempotency key. */
export async function taskIdFor(scope: string, idempotencyKey: string): Promise<string> {
  if (!scope || !idempotencyKey) throw new Error('Scope and idempotency key are required');
  const data = new TextEncoder().encode(`${scope}::${idempotencyKey}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const AI_COLLECTIONS = {
  logicalTasks: 'ai_logical_tasks',
  invocationEvents: 'ai_invocation_events',
  meterEvents: 'ai_meter_events',
  costLedger: 'ai_cost_ledger',
  auditEvents: 'ai_audit_events',
} as const;

/** Minimal Firestore surface used by the writer, so tests can pass a stub. */
export interface MeteringStore {
  createDocument(collection: string, id: string, data: Record<string, unknown>): Promise<'created' | 'exists'>;
}

/**
 * Append-only write. A duplicate attempt ID is ignored, so a network retry or a
 * webhook replay cannot bill the same invocation twice.
 */
export async function recordInvocation(store: MeteringStore, event: InvocationEventInput): Promise<{ written: boolean; meterRows: number }> {
  assertInvocationEvent(event);
  const payload = {
    taskId: event.taskId,
    attemptId: event.attemptId,
    branchId: event.branchId,
    actorRef: event.actorRef,
    role: event.role,
    module: event.module,
    functionId: event.functionId,
    entrypoint: event.entrypoint,
    provider: event.provider,
    upstreamProvider: event.upstreamProvider,
    modelId: event.modelId,
    modelVersion: event.modelVersion,
    deployment: event.deployment,
    routingReason: event.routingReason,
    providerRequestId: event.providerRequestId,
    rateCardId: event.rateCardId,
    rateCardVersion: event.rateCardVersion,
    attemptedAt: event.attemptedAt,
    completedAt: event.completedAt,
    latencyMs: event.latencyMs,
    retryCount: event.retryCount,
    isFallback: event.isFallback,
    cacheType: event.cacheType,
    status: event.status,
    errorCategory: event.errorCategory,
    usage: {
      quantities: event.usage.quantities,
      providerReportedTotalTokens: event.usage.providerReportedTotalTokens,
      totalMismatch: event.usage.totalMismatch,
    },
    dataClass: event.dataClass,
    cost: event.cost,
  };

  const outcome = await store.createDocument(AI_COLLECTIONS.invocationEvents, event.attemptId, payload);
  if (outcome === 'exists') return { written: false, meterRows: 0 };

  const rows = buildMeterRows(event);
  for (const row of rows) {
    await store.createDocument(AI_COLLECTIONS.meterEvents, row.id, row as unknown as Record<string, unknown>);
  }
  return { written: true, meterRows: rows.length };
}

/** Firestore-backed store. Fails closed: a metering failure never blocks the ERP workflow. */
export function firestoreStore(): MeteringStore {
  return {
    async createDocument(collection, id, data) {
      const { getAdminDb } = await import('@/lib/firebase-admin');
      const db = getAdminDb();
      if (!db) throw new Error('Database unavailable');
      try {
        await db.collection(collection).doc(id).create(data);
        return 'created';
      } catch (error) {
        const code = (error as { code?: number | string }).code;
        if (code === 6 || code === 'already-exists') return 'exists';
        throw error;
      }
    },
  };
}
