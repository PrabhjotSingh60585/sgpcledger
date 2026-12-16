import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase-admin';
import { DEFAULT_GATEWAY_MODEL, DEFAULT_GATEWAY_BACKUP_MODEL, GATEWAY_BASE_URL, GATEWAY_PROVIDER, isGatewayModelId } from './provider-catalog';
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
});
type Policy = z.infer<typeof settings>;
function db() {
  const database = getAdminDb();
  if (!database) throw new Error('Database unavailable');
  return database;
}
function envModel(value: unknown, fallback: string) {
  return isGatewayModelId(value) ? value : fallback;
}
/** Ignore all former provider credentials/endpoints and preserve restrictions and quotas.
 * Legacy per-provider privacy is intersected, not broadened by the migration.
 * Legacy rates do not price Gateway calls. A configured spending cap remains fail-closed.
 */
type LegacyPolicy = {
  primary?: unknown; paused?: unknown; dailyUsd?: unknown; monthlyUsd?: unknown;
  daily?: unknown; monthly?: unknown; disabled?: unknown;
  models?: Record<string, unknown>; backupModel?: unknown; visionModel?: unknown; visionBackupModel?: unknown;
  privacy?: Record<string, unknown>; rates?: Record<string, unknown>;
};
export function migratePolicy(raw: LegacyPolicy): Policy {
  const primary = envModel(process.env.AI_GATEWAY_MODEL, DEFAULT_GATEWAY_MODEL);
  const backup = envModel(process.env.AI_GATEWAY_BACKUP_MODEL, DEFAULT_GATEWAY_BACKUP_MODEL);
  const vision = envModel(process.env.AI_GATEWAY_VISION_MODEL, DEFAULT_GATEWAY_MODEL);
  const visionBackup = envModel(process.env.AI_GATEWAY_VISION_BACKUP_MODEL, DEFAULT_GATEWAY_BACKUP_MODEL);
  const legacyPrivacy = Object.entries(raw.privacy || {})
    .filter(([id]) => id !== GATEWAY_PROVIDER)
    .map(([,value]) => z.array(moduleName).max(4).parse(value));
  const allowed = raw.primary === 'ollama' ? [] : modules.filter(m => legacyPrivacy.every(r => r.includes(m)));
  const result = {
    paused: raw.paused, dailyUsd: raw.dailyUsd, monthlyUsd: raw.monthlyUsd,
    daily: raw.daily ?? 500, monthly: raw.monthly ?? 10000, disabled: raw.disabled ?? [],
    models: {vercel_gateway: raw.models?.vercel_gateway ?? primary},
    backupModel: raw.backupModel === undefined ? backup : raw.backupModel,
    visionModel: raw.visionModel ?? vision,
    visionBackupModel: raw.visionBackupModel === undefined ? visionBackup : raw.visionBackupModel,
    privacy: {vercel_gateway: raw.privacy?.vercel_gateway ?? allowed},
    rates: {vercel_gateway: raw.rates?.vercel_gateway},
  };
  // Undefined optional rates are omitted so Firestore never receives undefined fields.
  if (result.rates.vercel_gateway === undefined) delete result.rates.vercel_gateway;
  return settings.parse(result);
}
export async function loadPolicy(institution?:string): Promise<Policy & {localOnly?:boolean}> {
  const snapshot = await db().collection('ai_private').doc('policy').get();
  const global = migratePolicy(snapshot.data() || {});
  const scoped = institution ? await (await import('./institution')).loadInstitutionPolicy(institution) : undefined;
  return {...global, paused: global.paused || Boolean(scoped?.paused), localOnly:scoped?.localOnly};
}
export function credentials(id: Provider, policy:Policy, vision:boolean) {
  if (id !== GATEWAY_PROVIDER || (process.env.VERCEL !== '1' && process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT)) return null;
  const key = process.env.AI_GATEWAY_API_KEY?.trim();
  const model = vision ? policy.visionModel : policy.models.vercel_gateway;
  if (!key || !isGatewayModelId(model)) return null;
  return {label:'Vercel AI Gateway', model, url:GATEWAY_BASE_URL, key};
}
export async function availableModels(id:Provider) {
  const policy = await loadPolicy();
  if (policy.paused) throw new Error('AI paused');
  const target=credentials(id,policy,false);
  if (!target) throw new Error('Configure AI_GATEWAY_API_KEY first.');
  const res=await fetch(GATEWAY_BASE_URL+'/models',{headers:{Authorization:'Bearer '+target.key},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!res.ok) throw new Error('Model discovery unavailable.');
  const data=await res.json();
  return [...new Set<string>((Array.isArray(data.data)?data.data:[])
    .filter((m: {type?:string}) => !m.type || ['language','text','chat'].includes(m.type))
    .map((m:{id?:string})=>m.id).filter(isGatewayModelId))].sort().slice(0,1000);
}
export async function savePolicy(policy:Policy, actor:string) {
  const batch = db().batch();
  // The application no longer stores model-provider keys. Clear retired fields only
  // when an administrator explicitly saves the new configuration.
  const update = {...policy, primary:GATEWAY_PROVIDER, backup:null, nimEndpoint:null,
    secrets:{}, keyEndpoint:null };
  batch.set(db().doc('ai_private/policy'),update,{mergeFields:Object.keys(update)});
  batch.create(activity().doc(), {actor,module:'settings',status:'saved',at:new Date().toISOString()});
  await batch.commit();
}
const activity = () => db().doc('ai_private/policy').collection('activity');
export async function recentActivity() {
  return (await activity().orderBy('at','desc').limit(20).get()).docs.map(d=>d.data());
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
      latencyMs:result.latencyMs,tokens,estimatedUsd:cost});
  });

  // AI Connect Centre metering ledger (plan AI-10). Append-only and best-effort:
  // a metering failure must never block the ERP workflow that asked for AI.
  try {
    const { recordInvocation, firestoreStore } = await import('./metering');
    const attemptId = `attempt_${record.id}`;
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
      upstreamProvider: null, // The model creator is not necessarily the upstream serving provider.
      modelId: result.model,
      modelVersion: null,
      deployment: null,
      routingReason: input.testProvider ? 'manual-test' : 'policy-order',
      providerRequestId: null,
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
      // This path knows only the provider total, so it records one request and
      // keeps the token total for reconciliation. It never invents a split.
      usage: { quantities: [{ dimension: 'request_count', quantity: 1, measurement: 'measured' }],
        providerReportedTotalTokens: tokens, totalMismatch: false },
      dataClass: 'internal',
      cost: { status: cost === null ? 'unknown' : 'estimated', currency: cost === null ? null : 'USD',
        microUnits: cost === null ? 0 : Math.max(0, Math.round(cost * 1e6)), unpricedDimensions: [] },
    });
  } catch { /* Metering is advisory; the workflow continues. */ }
}
