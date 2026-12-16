import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase-admin';
import { encryptToken, decryptToken, type EncryptedPayload } from '@/lib/gmail/gmail-crypto';
import { VERCEL_GATEWAY_BASE_URL, gatewayModel, validGatewayModel, isVercelGatewayMode, customBaseUrl, getAiProviderDiagnostics, validateNimBaseUrl, type Provider, type AiCompletionResult, type CompletionInput } from './provider-router';

export const provider = z.enum(['vercel_gateway','nvidia_nim','openai','groq','mistral','gemini','ollama','deepseek','huggingface','custom']);
export const settings = z.object({
  paused: z.boolean().default(false),
  dailyUsd: z.number().finite().min(0).nullable().default(null),
  monthlyUsd: z.number().finite().min(0).nullable().default(null),
  primary: provider, backup: provider.nullable(), nimEndpoint: z.string().url().max(500),
  daily: z.number().int().min(0).max(1000000), monthly: z.number().int().min(0).max(10000000),
  disabled: z.array(z.enum(['copilot','examinations','ocr','documents'])).max(4),
  models: z.record(provider,z.string().trim().min(1).max(160)),
  privacy: z.record(provider,z.array(z.enum(['copilot','ocr','examinations','documents']))).default({}),
  rates: z.record(provider,z.number().min(0).max(10000)),
});
type Policy = z.infer<typeof settings> & { secrets: Partial<Record<Provider,EncryptedPayload>>, keyEndpoint?: string };
function db() {
  const db = getAdminDb();
  if (!db) throw new Error('Database unavailable');
  return db;
}
const envKeys = { vercel_gateway:'AI_GATEWAY_API_KEY',nvidia_nim:'NVIDIA_API_KEY',openai:'OPENAI_API_KEY',groq:'GROQ_API_KEY',mistral:'MISTRAL_API_KEY',gemini:'GEMINI_API_KEY',deepseek:'DEEPSEEK_API_KEY',huggingface:'HF_TOKEN',custom:'SGPC_AI_CUSTOM_KEY',ollama:'' };
export async function loadPolicy(institution?:string): Promise<Policy & {localOnly?:boolean}> {
  const snapshot = await db().collection('ai_private').doc('policy').get();
  const raw = snapshot.data() || {};
  const diagnostics = getAiProviderDiagnostics();
  const primary = process.env.SGPC_AI_PROVIDER;
  const fallback = diagnostics.find(p=>p.configured)?.provider || 'nvidia_nim';
  const scoped = institution ? await (await import('./institution')).loadInstitutionPolicy(institution) : undefined;
  const global = settings.parse({ primary: primary && primary !== 'auto' ? primary : fallback, backup:null,
    nimEndpoint: process.env.NVIDIA_NIM_BASE_URL || 'https://integrate.api.nvidia.com/v1',
    daily:500, monthly:10000, disabled:[], rates:{}, ...raw, models:{...Object.fromEntries(diagnostics.map(p=>[p.provider,p.model])), ...raw.models} });
  // Legacy provider selections must not override gateway-only transport.
  if (isVercelGatewayMode()) {
    if (!global.privacy.vercel_gateway) {
      const legacyRules = [global.primary, global.backup].flatMap(id => id && global.privacy[id] ? [global.privacy[id]!] : []);
      if (legacyRules.length) global.privacy.vercel_gateway = legacyRules.reduce((allowed, rule) => allowed.filter(module => rule.includes(module)));
    }
    global.primary = 'vercel_gateway';
    global.backup = null;
    global.models.vercel_gateway = gatewayModel();
  }
  return {...global, paused: global.paused || Boolean(scoped?.paused),localOnly:scoped?.localOnly,
    secrets:raw.secrets || {}, keyEndpoint:raw.keyEndpoint };
}
export function credentials(id: Provider, policy:Policy, vision:boolean) {
  if (isVercelGatewayMode()) {
    if (id !== 'vercel_gateway') return null;
    const key = process.env.AI_GATEWAY_API_KEY?.trim();
    const model = gatewayModel(vision);
    if (!key || !validGatewayModel(model)) return null;
    return {label:'Vercel AI Gateway', model, url:VERCEL_GATEWAY_BASE_URL, key};
  }
  if (id === 'vercel_gateway') return null;
  const endpoints = { openai:'https://api.openai.com/v1',groq:'https://api.groq.com/openai/v1',mistral:'https://api.mistral.ai/v1',gemini:'https://generativelanguage.googleapis.com/v1beta/openai',nvidia_nim:policy.nimEndpoint };
  const diagnostic = getAiProviderDiagnostics().find(p=>p.provider===id)!;
  if (vision && !diagnostic.supportsVision) return null;
  if (id==='nvidia_nim' && !validateNimBaseUrl(policy.nimEndpoint).valid) return null;
  const additional = {ollama:'http://127.0.0.1:11434/v1',deepseek:'https://api.deepseek.com',huggingface:'https://router.huggingface.co/v1',custom:customBaseUrl()};
  const url = {...endpoints,...additional}[id];
  if (!url) return null;
  if (id === 'ollama') {
    const model = policy.models.ollama || diagnostic.model;
    if (!diagnostic.configured || /cloud/i.test(model)) return null;
    return {label:diagnostic.label, model, url, key:undefined};
  }
  const stored = id === 'custom' ? undefined : policy.secrets[id];
  const envEndpoint = validateNimBaseUrl(process.env.NVIDIA_NIM_BASE_URL).baseUrl;
  if (id==='nvidia_nim' && (stored ? policy.keyEndpoint : envEndpoint) !== policy.nimEndpoint) return null;
  let key: string | undefined;
  try {
    key = stored ? decryptToken(stored) : process.env[envKeys[id]] || (id==='nvidia_nim' ? process.env.NIM_API_KEY : undefined);
  } catch {
    // A stale encryption key or corrupt saved credential must not disable other providers.
    // Do not silently fall back to a different credential for this provider.
    console.warn('[AI policy] Saved credential could not be decrypted:', id);
    return null;
  }
  if (!key) return null;
  return { label:diagnostic.label, key, model: vision && id==='groq' ? process.env.GROQ_VISION_MODEL! : policy.models[id] || diagnostic.model, url };
}
export async function availableModels(id:Provider) {
  const policy = await loadPolicy();
  if (policy.paused) throw new Error('AI paused');
  const target=credentials(id,policy,false);
  if(!target) throw new Error('Configure a credential first.');
  const res=await fetch(target.url+'/models',{headers:target.key ? {Authorization:'Bearer '+target.key} : {},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!res.ok) throw new Error('Model discovery unavailable.');
  const data=await res.json();
  return (Array.isArray(data.data)?data.data:[]).map((m:{id?:string})=>m.id).filter((id:unknown)=>typeof id==='string' && id.length<=160).slice(0,500);
}
export async function savePolicy(policy:z.infer<typeof settings>, actor:string, key?:{provider:Provider,value:string}) {
  if (isVercelGatewayMode() && (key || policy.primary !== 'vercel_gateway' || policy.backup !== null)) throw new Error('Gateway credentials and routing are deployment-managed');
  if (key && ['vercel_gateway','ollama','custom'].includes(key.provider)) throw new Error('Deployment-managed provider');
  // Unused legacy NIM configuration must not prevent gateway policy updates.
  const endpoint = validateNimBaseUrl(isVercelGatewayMode() ? undefined : policy.nimEndpoint);
  if (!endpoint.valid) throw new Error('Use an approved HTTPS NIM endpoint.');
  const batch = db().batch();
  const update = { ...policy, nimEndpoint:endpoint.baseUrl, ...(key ? { secrets:{[key.provider]:encryptToken(key.value)}, ...(key.provider==='nvidia_nim'?{keyEndpoint:endpoint.baseUrl}:{}) } : {}) };
  batch.set(db().doc('ai_private/policy'),update,{mergeFields:[
    ...Object.keys(policy), ...(key ? ['secrets.'+key.provider] : []),
    ...(key?.provider==='nvidia_nim' ? ['keyEndpoint'] : []),
  ]});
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
      if (row.module !== 'diagnostics' || !row.provider || health[row.provider as Provider]) continue;
      if (!['healthy','degraded','unavailable'].includes(row.status)) continue;
      health[row.provider as Provider] = { status: row.status, at: String(row.at || ''),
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
  const rate = id === 'ollama' ? 0 : policy.rates[id];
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
      upstreamProvider: null,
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
