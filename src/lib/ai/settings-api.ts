import { NextResponse } from 'next/server';
import { arch, availableParallelism, totalmem } from 'node:os';
import { z } from 'zod';
import { getRequestPrincipal } from '@/lib/api-auth';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import * as serverPolicy from '@/lib/ai/server-policy';
import { requestAdvisoryChatCompletion } from '@/lib/ai/provider-router';
import { functionsForPortal } from '@/lib/ai/function-registry';
import { branch, institutionPolicy, institutionSettings, knowledgeDocument, updateInstitution } from '@/lib/ai/institution';

const { availableModels, credentials, loadPolicy, provider, providerHealth, recentActivity, savePolicy, settings } = serverPolicy;
const SYNTHETIC_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';

async function developer(req:Request) {
  const p = await getRequestPrincipal(req);
  return p && (p.isSuperAdmin || p.isAdmin || p.role === 'developer' || p.role === 'admin') && await hasCompletedAccountingTwoFactor(req,p) ? p : null;
}
export async function GET(req:Request) {
  if (!await developer(req)) return NextResponse.json({error:'Administrator or Developer access required.'},{status:403});
  try {
    const url = new URL(req.url);
    const activityFilter = {
      module: url.searchParams.get('module')?.trim() || undefined,
      model: url.searchParams.get('model')?.trim() || undefined,
      branch: url.searchParams.get('branch')?.trim() || undefined,
      period: (['24h','7d','30d','all'].includes(url.searchParams.get('period') || '') ? url.searchParams.get('period') : undefined) as '24h'|'7d'|'30d'|'all'|undefined,
    };
    const hasActivityFilter = Boolean(activityFilter.module || activityFilter.model || activityFilter.branch || activityFilter.period);
    const policy=await loadPolicy();
    // Optional activity/history and auxiliary registries must not block access
    // to the authoritative policy or the provider configuration form.
    const [registers, reports, audits, health, activity] = await Promise.allSettled([
      import('@/lib/ai/register-context').then(m => m.registeredFunctions),
      import('@/lib/ai/report-commands').then(m => m.reportFunctions),
      import('@/lib/ai/audit-commands').then(m => m.auditFunctions),
      providerHealth(),
      hasActivityFilter ? recentActivity(activityFilter) : recentActivity(),
    ] as const);
    const functions = new Map<string, { id: string; label: string; mode: 'deterministic' | 'advisory' }>(
      functionsForPortal('developer').map(fn => [fn.id, { id: fn.id, label: fn.name, mode: fn.preferredEngine === 'deterministic' ? 'deterministic' : 'advisory' }])
    );
    for (const result of [registers,reports,audits]) {
      if (result.status === 'fulfilled') for (const fn of result.value) functions.set(fn.id, {id:fn.id,label:fn.label,mode:'deterministic'});
    }
    const partial = [registers,reports,audits,health,activity].some(result => result.status === 'rejected');
    return NextResponse.json({settings:settings.parse(policy), functions:[...functions.values()],
      hardware:{architecture:arch(),cpuThreads:availableParallelism(),memoryGiB:Math.round(totalmem()/2**30)},
      configured:Object.fromEntries(provider.options.map(id=>[id,Boolean(credentials(id,policy,false))])),
      health:health.status === 'fulfilled' ? health.value : {},
      activity:activity.status === 'fulfilled' ? activity.value : [], partial,
      buildInfo:{
        gitSha: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || null,
        environment: process.env.VERCEL_ENV || (process.env.SGPC_USER_DATA_DIR ? 'desktop' : 'node'),
      },
      checkedAt:new Date().toISOString()},{headers:{'Cache-Control':'no-store'}});

  } catch (error) {
    console.error('[AI settings] Policy read failed:', error instanceof Error ? error.name : 'Unknown error');
    return NextResponse.json({error:'Saved AI policy could not be read or validated. No settings were changed. Check Firestore and server configuration.'},{status:503});
  }
}
const action=z.discriminatedUnion('action',[
  z.object({action:z.literal('institution'),branch}),
  z.object({action:z.literal('saveInstitution'),branch,policy:institutionPolicy}),
  z.object({action:z.literal('publish'),branch,document:knowledgeDocument}),
  z.object({action:z.literal('playground'),provider,sample:z.enum(['summary','translation','classification','json','vision']),model:z.string().max(160).optional()}),
  z.object({action:z.literal('models'),provider,forceRefresh:z.boolean().optional()}),
  z.object({action:z.literal('test'),provider,model:z.string().max(160).optional(),mode:z.enum(['text','json','vision']).optional()}),
  z.object({action:z.literal('save'),settings}).strict()
]);
export async function POST(req:Request) {
  const p=await developer(req);
  if (!p) return NextResponse.json({error:'Administrator or Developer access required.'},{status:403});
  const body=action.safeParse(await req.json().catch(()=>null));
  if (!body.success) return NextResponse.json({error:'Review provider settings and limits.'},{status:400});
  const data=body.data;
  if ('branch' in data) {
    try {
      if (data.action === 'institution') return NextResponse.json(await institutionSettings(data.branch));
      await updateInstitution(data.branch,p.uid,data.action === 'publish' ? {document:data.document} : {policy:data.policy});
      return NextResponse.json({message:'Institution settings saved.'});
    } catch { return NextResponse.json({error:'Institution settings unavailable.'},{status:503}); }
  }
  if (data.action==='playground') {
    const samples = {
      summary:'Summarize this notice in ten words. The school library opens on Monday and accepts returns until Friday.',
      translation:'Translate into Punjabi and Hindi. Please submit the library books on Friday.',
      classification:'Classify this sample as a circular, invoice or timetable. All classes will meet at assembly on Monday.',
      json:'Return JSON object {"status":"ok","sample":"structured"} describing this library reminder: Library open Monday to Friday.',
      vision:'Inspect this 1x1 blank synthetic PNG sample and state what is visible.',
    };
    const isVision = data.sample === 'vision';
    const isJson = data.sample === 'json';
    const result=await requestAdvisoryChatCompletion({
      actor:p.uid,
      module:'diagnostics',
      testProvider:data.provider,
      testModel:data.model,
      playground:true,
      jsonResponse:isJson,
      temperature:isJson || isVision ? 0 : undefined,
      imageUrl:isVision ? SYNTHETIC_PNG_DATA_URL : undefined,
      systemPrompt:isJson
        ? 'Respond strictly with a valid JSON object matching the requested schema.'
        : 'Complete the sample task using only its supplied text or synthetic image.',
      userPayload:samples[data.sample],
    });
    return NextResponse.json(result.ok ? {
      text:result.text,
      model:result.model,
      latencyMs:result.latencyMs,
      correlationId:result.correlationId ?? null,
    } : {
      error:result.fallbackReason,
      correlationId:result.correlationId ?? null,
    },{status:result.ok?200:503});
  }
  if(data.action==='models') {
    try {
      if (typeof serverPolicy.availableModelCatalog === 'function') {
        const discovery = await serverPolicy.availableModelCatalog(data.provider, { forceRefresh: Boolean(data.forceRefresh) });
        return NextResponse.json(discovery);
      }
      return NextResponse.json({ models: await availableModels(data.provider), catalog: [], fetchedAt: new Date().toISOString(), cached: false });
    } catch {
      return NextResponse.json({error:'Model discovery failed. Check AI_GATEWAY_API_KEY in Vercel.'},{status:503});
    }
  }
  if (data.action==='test') {
    const mode = data.mode || 'text';
    const isVision = mode === 'vision';
    const isJson = mode === 'json';
    const result=await requestAdvisoryChatCompletion({
      module:'diagnostics',
      actor:p.uid,
      testProvider:data.provider,
      testModel:data.model,
      imageUrl:isVision ? SYNTHETIC_PNG_DATA_URL : undefined,
      jsonResponse:isJson,
      temperature:isJson || isVision ? 0 : undefined,
      systemPrompt:isJson ? 'Return valid JSON {"ok":true,"probe":"gateway"}.' : 'Connection test.',
      userPayload:isVision ? 'Verify synthetic 1x1 PNG image input and reply OK.' : isJson ? 'Return JSON probe.' : 'Reply OK.',
    });
    if (result.ok && isJson && result.text) {
      try { JSON.parse(result.text.replace(/```json|```/gi, '').trim()); }
      catch {
        return NextResponse.json({
          error:`${result.model} responded without valid JSON.`,
          correlationId:result.correlationId ?? null,
        },{status:502});
      }
    }
    return NextResponse.json({
      message:result.ok
        ? `${result.model} (${mode}) responded in ${result.latencyMs} ms.`
        : result.fallbackReason,
      ok:result.ok,
      status:result.status,
      model:result.model,
      latencyMs:result.latencyMs,
      correlationId:result.correlationId ?? null,
      requestId:result.requestId ?? null,
      upstreamProvider:result.upstreamProvider ?? null,
    },{status:result.ok?200:503});
  }
  try {
    if (typeof serverPolicy.availableModelCatalog === 'function') {
      const targetModels = [data.settings.visionModel, data.settings.visionBackupModel].filter((m): m is string => Boolean(m));
      const cached = await serverPolicy.availableModelCatalog(GATEWAY_PROVIDER_CONST, { forceRefresh: false }).catch(() => null);
      if (cached) {
        const incompatible = targetModels.find(id => {
          const item = cached.catalog.find(c => c.id === id);
          return item && item.capabilities.vision === false;
        });
        if (incompatible) {
          return NextResponse.json({error:`${incompatible} declares text-only input and cannot be saved as a Vision/OCR model.`},{status:400});
        }
      }
    }
    await savePolicy(data.settings,p.uid);
    return NextResponse.json({message:'Configuration saved.'});
  } catch (error) {
    if (error instanceof Error && error.message === 'Policy version conflict') {
      return NextResponse.json({error:'Configuration changed in another session. Reload server settings before saving.'},{status:409});
    }
    return NextResponse.json({error:'Save failed. Check the saved model IDs, policy and server configuration.'},{status:400});
  }
}
const GATEWAY_PROVIDER_CONST = 'vercel_gateway' as const;
