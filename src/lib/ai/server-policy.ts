import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase-admin';
import {
  DEFAULT_GATEWAY_MODEL,
  DEFAULT_GATEWAY_BACKUP_MODEL,
  GATEWAY_BASE_URL,
  GATEWAY_PROVIDER,
  isGatewayModelId,
  normalizeGatewayModelsResponse,
  resolveGatewayApiKey,
  resolveGatewayModelEnv,
  type GatewayModelDescriptor,
} from './provider-catalog';
import type { Provider, AiCompletionResult, CompletionInput } from './provider-router';

export const provider = z.enum(['vercel_gateway']);
const modelId = z.string().trim().refine(isGatewayModelId, 'Use a Vercel Gateway creator/model ID');
const moduleName = z.enum(['copilot','examinations','ocr','documents']);
const modules = moduleName.options;
export const settings = z.object({
  paused: z.boolean().default(false),
  dailyUsd: z.number().finite().min(0).nullable().default(null),
  monthlyUsd: z.number().finite().min(0).nullable().default(null),
  models: z.object({ vercel_gateway: modelId }),
  backupModel: modelId.nullable(),
  visionModel: modelId,
  visionBackupModel: modelId.nullable(),
  daily: z.number().int().min(0).max(1000000),
  monthly: z.number().int().min(0).max(10000000),
  disabled: z.array(moduleName).max(4),
  privacy: z.object({vercel_gateway:z.array(moduleName).max(4).optional()}).default({}),
  // Conservative upper-bound blended estimate across all approved models; not an invoice.
  rates: z.object({vercel_gateway:z.number().finite().min(0).max(10000).optional()}).default({}),
  policyVersion: z.number().int().min(0).optional(),
});
type Policy = z.infer<typeof settings>;
function db() {
  const database = getAdminDb();
  if (!database) throw new Error('Database unavailable');
  return database;
}
function sanitizeModules(raw: unknown): z.infer<typeof moduleName>[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<string>(modules);
  return [...new Set(raw.map(v => String(v)).filter(v => valid.has(v)))] as z.infer<typeof moduleName>[];
}
function sanitizeNonNegInt(raw: unknown, fallback: number, max: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
}
function sanitizeUsdCap(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
/** Ignore all former provider credentials/endpoints and preserve restrictions and quotas.
 * Legacy per-provider privacy is intersected, not broadened by the migration.
 * Legacy rates do not price Gateway calls. A configured spending cap remains fail-closed.
 */
type LegacyPolicy = {
  primary?: unknown; paused?: unknown; dailyUsd?: unknown; monthlyUsd?: unknown;
  daily?: unknown; monthly?: unknown; disabled?: unknown; policyVersion?: unknown;
  models?: Record<string, unknown>; backupModel?: unknown; visionModel?: unknown; visionBackupModel?: unknown;
  privacy?: Record<string, unknown>; rates?: Record<string, unknown>;
};
export function migratePolicy(raw: LegacyPolicy): Policy {
  const source = raw && typeof raw === 'object' ? raw : {};
  const primary = resolveGatewayModelEnv('AI_GATEWAY_MODEL', 'SGPC_AI_GATEWAY_MODEL', DEFAULT_GATEWAY_MODEL);
  const backup = resolveGatewayModelEnv('AI_GATEWAY_BACKUP_MODEL', 'SGPC_AI_GATEWAY_BACKUP_MODEL', DEFAULT_GATEWAY_BACKUP_MODEL);
  const vision = resolveGatewayModelEnv('AI_GATEWAY_VISION_MODEL', 'SGPC_AI_GATEWAY_VISION_MODEL', DEFAULT_GATEWAY_MODEL);
  const visionBackup = resolveGatewayModelEnv('AI_GATEWAY_VISION_BACKUP_MODEL', 'SGPC_AI_GATEWAY_VISION_BACKUP_MODEL', DEFAULT_GATEWAY_BACKUP_MODEL);
  const rawPrivacy = source.privacy && typeof source.privacy === 'object' ? source.privacy : {};
  const legacyPrivacy = Object.entries(rawPrivacy)
    .filter(([id]) => id !== GATEWAY_PROVIDER)
    .filter(([, value]) => Array.isArray(value))
    .map(([, value]) => sanitizeModules(value));
  const allowed = source.primary === 'ollama'
    ? []
    : modules.filter(m => legacyPrivacy.every(r => r.includes(m)));
  const rawModels = source.models && typeof source.models === 'object' ? source.models : {};
  const gatewayPrivacy = Array.isArray(rawPrivacy.vercel_gateway) ? sanitizeModules(rawPrivacy.vercel_gateway) : allowed;
  const rawRate = source.rates && typeof source.rates === 'object' ? source.rates.vercel_gateway : undefined;
  const validRate = typeof rawRate === 'number' && Number.isFinite(rawRate) && rawRate >= 0 && rawRate <= 10000 ? rawRate : undefined;
  const result: Record<string, unknown> = {
    paused: Boolean(source.paused),
    dailyUsd: sanitizeUsdCap(source.dailyUsd),
    monthlyUsd: sanitizeUsdCap(source.monthlyUsd),
    daily: sanitizeNonNegInt(source.daily, 500, 1000000),
    monthly: sanitizeNonNegInt(source.monthly, 10000, 10000000),
    disabled: sanitizeModules(source.disabled),
    models: { vercel_gateway: isGatewayModelId(rawModels.vercel_gateway) ? rawModels.vercel_gateway : primary },
    backupModel: source.backupModel === null ? null : (isGatewayModelId(source.backupModel) ? source.backupModel : backup),
    visionModel: isGatewayModelId(source.visionModel) ? source.visionModel : vision,
    visionBackupModel: source.visionBackupModel === null ? null : (isGatewayModelId(source.visionBackupModel) ? source.visionBackupModel : visionBackup),
    privacy: { vercel_gateway: gatewayPrivacy },
    rates: validRate !== undefined ? { vercel_gateway: validRate } : {},
  };
  if (typeof source.policyVersion === 'number' && Number.isInteger(source.policyVersion) && source.policyVersion >= 0) {
    result.policyVersion = source.policyVersion;
  }
  return settings.parse(result);
}
export async function loadPolicy(institution?:string): Promise<Policy & {localOnly?:boolean}> {
  const snapshot = await db().collection('ai_private').doc('policy').get();
  const global = migratePolicy((snapshot.data() || {}) as LegacyPolicy);
  const scoped = institution ? await (await import('./institution')).loadInstitutionPolicy(institution) : undefined;
  return {...global, paused: global.paused || Boolean(scoped?.paused), localOnly:scoped?.localOnly};
}
export function credentials(id: Provider, policy:Policy, vision:boolean, oidcTokenHeader?: string | null) {
  if (id !== GATEWAY_PROVIDER || (process.env.VERCEL !== '1' && process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT)) return null;
  const key = resolveGatewayApiKey(oidcTokenHeader);
  const model = vision ? policy.visionModel : policy.models.vercel_gateway;
  if (!key || !isGatewayModelId(model)) return null;
  return {label:'Vercel AI Gateway', model, url:GATEWAY_BASE_URL, key};
}
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;
let modelCatalogCache: { descriptors: GatewayModelDescriptor[]; fetchedAt: string; expiresAt: number } | null = null;

export async function availableModelCatalog(id: Provider, opts: { forceRefresh?: boolean } = {}): Promise<{
  models: string[];
  catalog: GatewayModelDescriptor[];
  fetchedAt: string;
  cached: boolean;
}> {
  const policy = await loadPolicy();
  if (policy.paused) throw new Error('AI paused');
  const target = credentials(id, policy, false);
  if (!target) throw new Error('Configure AI_GATEWAY_API_KEY first.');
  if (!opts.forceRefresh && modelCatalogCache && Date.now() < modelCatalogCache.expiresAt) {
    return {
      models: modelCatalogCache.descriptors.map(d => d.id),
      catalog: modelCatalogCache.descriptors,
      fetchedAt: modelCatalogCache.fetchedAt,
      cached: true,
    };
  }
  const res = await fetch(GATEWAY_BASE_URL + '/models', {
    headers: { Authorization: 'Bearer ' + target.key },
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error('Model discovery unavailable.');
  const data = await res.json();
  const descriptors = normalizeGatewayModelsResponse(data);
  const fetchedAt = new Date().toISOString();
  modelCatalogCache = { descriptors, fetchedAt, expiresAt: Date.now() + MODEL_CACHE_TTL_MS };
  return {
    models: descriptors.map(d => d.id),
    catalog: descriptors,
    fetchedAt,
    cached: false,
  };
}
export async function availableModels(id: Provider, opts?: { forceRefresh?: boolean }) {
  const result = await availableModelCatalog(id, opts);
  return result.models;
}
export async function savePolicy(policy:Policy, actor:string) {
  const docRef = db().doc('ai_private/policy');
  const expectedVersion = policy.policyVersion;
  await db().runTransaction(async tx => {
    const snap = await tx.get(docRef);
    const currentVersion = Number(snap.data()?.policyVersion ?? 0);
    if (expectedVersion !== undefined && currentVersion !== expectedVersion) {
      throw new Error('Policy version conflict');
    }
    const nextVersion = Math.max(1, currentVersion + 1);
    // The application no longer stores model-provider keys. Clear retired fields only
    // when an administrator explicitly saves the new configuration.
    const update: Record<string, unknown> = {
      ...policy,
      policyVersion: nextVersion,
      schemaVersion: 2,
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
      primary: GATEWAY_PROVIDER,
      backup: null,
      nimEndpoint: null,
      secrets: {},
      keyEndpoint: null,
    };
    tx.set(docRef, update, { mergeFields: Object.keys(update) });
    tx.create(activity().doc(), { actor, module: 'settings', status: 'saved', policyVersion: nextVersion, at: new Date().toISOString() });
  });
}
const activity = () => db().doc('ai_private/policy').collection('activity');
export async function recentActivity(filters?: { module?: string; model?: string; branch?: string; period?: '24h' | '7d' | '30d' | 'all' }) {
  const docs = (await activity().orderBy('at', 'desc').limit(100).get()).docs.map(d => d.data());
  if (!filters || (!filters.module && !filters.model && !filters.branch && (!filters.period || filters.period === 'all'))) {
    return docs.slice(0, 50);
  }
  const now = Date.now();
  const windowMs = filters.period === '24h' ? 86400000 : filters.period === '7d' ? 7 * 86400000 : filters.period === '30d' ? 30 * 86400000 : null;
  return docs.filter(row => {
    if (filters.module && String(row.module || '') !== filters.module) return false;
    if (filters.model && String(row.model || '') !== filters.model) return false;
    if (filters.branch && String(row.institution || '') !== filters.branch) return false;
    if (windowMs !== null) {
      const ts = Date.parse(String(row.at || ''));
      if (!Number.isFinite(ts) || now - ts > windowMs) return false;
    }
    return true;
  }).slice(0, 50);
}
export interface ProviderHealth { status: 'healthy'|'degraded'|'unavailable'; at: string; latencyMs: number|null }
/**
 * Last recorded live probe per provider. A provider that was never probed stays
 * absent, so callers show "not tested" instead of treating a saved credential
 * as a working connection. Unreadable history also returns no live result.
 */
export async function providerHealth(): Promise<Partial<Record<Provider,ProviderHealth>>> {
  const health: Partial<Record<Provider,ProviderHealth>> = {};
  try {
    const recent = await activity().orderBy('at','desc').limit(100).get();
    for (const doc of recent.docs) {
      const row = doc.data();
      if (row.module !== 'diagnostics' || row.provider !== GATEWAY_PROVIDER || health[GATEWAY_PROVIDER]) continue;
      if (!['healthy','degraded','unavailable'].includes(row.status)) continue;
      health[GATEWAY_PROVIDER] = { status: row.status, at: String(row.at || ''),
        latencyMs: typeof row.latencyMs === 'number' ? row.latencyMs : null };
    }
  } catch { /* No live result is shown. */ }
  return health;
}
export async function reserve(policy: Policy, input: CompletionInput, id: Provider, maxTokens: number) {
  const date = new Date().toISOString();
  const usage = db().doc('ai_private/policy').collection('usage');
  const refs = [usage.doc(date.slice(0,10)),usage.doc(date.slice(0,7))];
  const capped = policy.dailyUsd !== null || policy.monthlyUsd !== null;
  const rate = policy.rates[id];
  if (capped && rate == null) throw new Error('Configure provider pricing for spending limits');
  // Image tokenization depends on vendor and resolution.
  if (capped && input.imageUrl) throw new Error('Spending limit reached');
  const bytes = Buffer.byteLength(input.systemPrompt) + Buffer.byteLength(input.userPayload);
  const held = (bytes + maxTokens + 256) * (rate ?? 0) / 1e6;
  await db().runTransaction(async tx=>{
    const docs = await tx.getAll(...refs);
    const counts = docs.map(d=>Number(d.get('attempts') || 0));
    if (counts[0]>=policy.daily || counts[1]>=policy.monthly) throw new Error('Usage limit reached');
    refs.forEach((ref,i)=>{
      const spend = Number(docs[i].get('usd') || 0) + held;
      const cap = i === 0 ? policy.dailyUsd : policy.monthlyUsd;
      if (cap != null && spend > cap) throw new Error('Spending limit reached');
      tx.set(ref,{attempts:counts[i]+1,usd:spend});
    });
  });
  return {refs, held, rate};
}
export async function logAttempt(input:CompletionInput, result:AiCompletionResult, reservation:Awaited<ReturnType<typeof reserve>>) {
  const {refs, held, rate} = reservation;
  const tokens = Number.isSafeInteger(result.tokens) && result.tokens! >= 0 ? result.tokens! : null;
  const cost = rate != null && tokens != null ? rate * tokens / 1e6 : null;
  const record = activity().doc();
  const startedAt = new Date().toISOString();
  await db().runTransaction(async tx => {
    if (cost !== null) {
      const docs = await tx.getAll(...refs);
      docs.forEach((doc,i) => tx.update(refs[i], {usd: Math.max(0, Number(doc.get('usd') || 0) - held + cost)}));
    }
    tx.create(record, {at:new Date().toISOString(),actor:input.actor,module:input.playground ? 'playground' : input.module,
      institution:input.institution ?? null,provider:result.provider,model:result.model,status:result.status,
      latencyMs:result.latencyMs,tokens,promptTokens:result.promptTokens ?? null,completionTokens:result.completionTokens ?? null,
      upstreamProvider:result.upstreamProvider ?? null,requestId:result.requestId ?? null,correlationId:result.correlationId ?? null,
      estimatedUsd:cost});
  });

  // AI Connect Centre metering ledger (plan AI-10). Append-only and best-effort:
  // a metering failure must never block the ERP workflow that asked for AI.
  try {
    const { recordInvocation, firestoreStore } = await import('./metering');
    const attemptId = `attempt_${record.id}`;
    const quantities: Array<{ dimension: 'request_count' | 'input_tokens' | 'output_tokens'; quantity: number; measurement: 'measured' }> = [
      { dimension: 'request_count', quantity: 1, measurement: 'measured' },
    ];
    if (Number.isSafeInteger(result.promptTokens) && (result.promptTokens ?? 0) > 0) {
      quantities.push({ dimension: 'input_tokens', quantity: result.promptTokens!, measurement: 'measured' });
    }
    if (Number.isSafeInteger(result.completionTokens) && (result.completionTokens ?? 0) > 0) {
      quantities.push({ dimension: 'output_tokens', quantity: result.completionTokens!, measurement: 'measured' });
    }
    await recordInvocation(firestoreStore(), {
      taskId: `task_${record.id}`,
      attemptId,
      branchId: input.institution ?? null,
      actorRef: input.actor ? `actor_${input.actor.slice(0, 40)}` : null,
      role: null,
      module: input.playground ? 'playground' : input.module,
      functionId: input.playground ? 'playground' : input.module,
      entrypoint: 'api',
      provider: result.provider,
      upstreamProvider: result.upstreamProvider ?? null,
      modelId: result.model,
      modelVersion: null,
      deployment: null,
      routingReason: input.testProvider ? 'manual-test' : 'policy-order',
      providerRequestId: result.requestId ?? null,
      rateCardId: null,
      rateCardVersion: null,
      attemptedAt: startedAt,
      completedAt: new Date().toISOString(),
      latencyMs: result.latencyMs,
      retryCount: 0,
      isFallback: input.testProvider ? false : result.provider !== 'deterministic',
      cacheType: 'none',
      status: result.status === 'healthy' ? 'complete' : 'unavailable',
      errorCategory: result.status === 'healthy' ? null : 'provider_error',
      usage: { quantities, providerReportedTotalTokens: tokens, totalMismatch: false },
      dataClass: 'internal',
      cost: { status: cost === null ? 'unknown' : 'estimated', currency: cost === null ? null : 'USD',
        microUnits: cost === null ? 0 : Math.max(0, Math.round(cost * 1e6)), unpricedDimensions: [] },
    });
  } catch { /* Metering is advisory; the workflow continues. */ }
}
