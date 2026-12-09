import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase-admin';
import { encryptToken, decryptToken, type EncryptedPayload } from '@/lib/gmail/gmail-crypto';
import { getAiProviderDiagnostics, validateNimBaseUrl, type Provider, type AiCompletionResult, type CompletionInput } from './provider-router';

export const provider = z.enum(['nvidia_nim','openai','groq','mistral','gemini']);
export const settings = z.object({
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
const envKeys = { nvidia_nim:'NVIDIA_API_KEY',openai:'OPENAI_API_KEY',groq:'GROQ_API_KEY',mistral:'MISTRAL_API_KEY',gemini:'GEMINI_API_KEY' };
export async function loadPolicy(): Promise<Policy> {
  const snapshot = await db().collection('ai_private').doc('policy').get();
  const raw = snapshot.data() || {};
  const diagnostics = getAiProviderDiagnostics();
  const primary = process.env.SGPC_AI_PROVIDER;
  const fallback = diagnostics.find(p=>p.configured)?.provider || 'nvidia_nim';
  return { ...settings.parse({ primary: primary && primary !== 'auto' ? primary : fallback, backup:null,
    nimEndpoint: process.env.NVIDIA_NIM_BASE_URL || 'https://integrate.api.nvidia.com/v1',
    daily:500, monthly:10000, disabled:[], rates:{}, models:Object.fromEntries(diagnostics.map(p=>[p.provider,p.model])), ...raw }),
    secrets:raw.secrets || {}, keyEndpoint:raw.keyEndpoint };
}
export function credentials(id: Provider, policy:Policy, vision:boolean) {
  const endpoints = { openai:'https://api.openai.com/v1',groq:'https://api.groq.com/openai/v1',mistral:'https://api.mistral.ai/v1',gemini:'https://generativelanguage.googleapis.com/v1beta/openai',nvidia_nim:policy.nimEndpoint };
  const diagnostic = getAiProviderDiagnostics().find(p=>p.provider===id)!;
  if (vision && !diagnostic.supportsVision) return null;
  if (id==='nvidia_nim' && !validateNimBaseUrl(policy.nimEndpoint).valid) return null;
  const stored = policy.secrets[id];
  const envEndpoint = validateNimBaseUrl(process.env.NVIDIA_NIM_BASE_URL).baseUrl;
  if (id==='nvidia_nim' && (stored ? policy.keyEndpoint : envEndpoint) !== policy.nimEndpoint) return null;
  const key = stored ? decryptToken(stored) : process.env[envKeys[id]] || (id==='nvidia_nim' ? process.env.NIM_API_KEY : undefined);
  if (!key) return null;
  return { label:diagnostic.label, key, model: vision && id==='groq' ? process.env.GROQ_VISION_MODEL! : policy.models[id] || diagnostic.model, url:endpoints[id] };
}
export async function availableModels(id:Provider) {
  const target=credentials(id,await loadPolicy(),false);
  if(!target) throw new Error('Configure a credential first.');
  const res=await fetch(target.url+'/models',{headers:{Authorization:'Bearer '+target.key},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!res.ok) throw new Error('Model discovery unavailable.');
  const data=await res.json();
  return (Array.isArray(data.data)?data.data:[]).map((m:{id?:string})=>m.id).filter((id:unknown)=>typeof id==='string' && id.length<=160).slice(0,500);
}
export async function savePolicy(policy:z.infer<typeof settings>, actor:string, key?:{provider:Provider,value:string}) {
  const endpoint = validateNimBaseUrl(policy.nimEndpoint);
  if (!endpoint.valid) throw new Error('Use an approved HTTPS NIM endpoint.');
  const batch = db().batch();
  const update = { ...policy, nimEndpoint:endpoint.baseUrl, ...(key ? { secrets:{[key.provider]:encryptToken(key.value)}, ...(key.provider==='nvidia_nim'?{keyEndpoint:endpoint.baseUrl}:{}) } : {}) };
  batch.set(db().doc('ai_private/policy'),update,{merge:true});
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
export async function reserve(policy: Policy) {
  const date = new Date().toISOString();
  const usage = db().doc('ai_private/policy').collection('usage');
  const refs = [usage.doc(date.slice(0,10)),usage.doc(date.slice(0,7))];
  await db().runTransaction(async tx=>{
    const docs = await tx.getAll(...refs);
    const counts = docs.map(d=>Number(d.get('attempts') || 0));
    if (counts[0]>=policy.daily || counts[1]>=policy.monthly) throw new Error('Usage limit reached');
    refs.forEach((ref,i)=>tx.set(ref,{attempts:counts[i]+1}));
  });
}
export async function logAttempt(input:CompletionInput, result:AiCompletionResult, policy:Policy) {
  const rate = policy.rates[result.provider as Provider];
  await activity().add({at:new Date().toISOString(),actor:input.actor,module:input.module,provider:result.provider,
    model:result.model,status:result.status,latencyMs:result.latencyMs,tokens:result.tokens ?? null,
    estimatedUsd:rate!=null && result.tokens!=null ? rate*result.tokens/1000000 : null});
}
