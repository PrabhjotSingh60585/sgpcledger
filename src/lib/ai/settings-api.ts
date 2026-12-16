import { NextResponse } from 'next/server';
import { arch, availableParallelism, totalmem } from 'node:os';
import { z } from 'zod';
import { getRequestPrincipal } from '@/lib/api-auth';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { availableModels, credentials, loadPolicy, provider, providerHealth, recentActivity, savePolicy, settings } from '@/lib/ai/server-policy';
import { customBaseUrl, requestAdvisoryChatCompletion } from '@/lib/ai/provider-router';
import { functionsForPortal } from '@/lib/ai/function-registry';
import { branch, institutionPolicy, institutionSettings, knowledgeDocument, updateInstitution } from '@/lib/ai/institution';
async function developer(req:Request) {
  const p = await getRequestPrincipal(req);
  return p && (p.isSuperAdmin || p.isAdmin || p.role === 'developer' || p.role === 'admin') && await hasCompletedAccountingTwoFactor(req,p) ? p : null;
}
export async function GET(req:Request) {
  if (!await developer(req)) return NextResponse.json({error:'Administrator or Developer access required.'},{status:403});
  try {
    const policy=await loadPolicy();
    // Optional activity/history and auxiliary registries must not block access
    // to the authoritative policy or the provider configuration form.
    const [registers, reports, audits, health, activity] = await Promise.allSettled([
      import('@/lib/ai/register-context').then(m => m.registeredFunctions),
      import('@/lib/ai/report-commands').then(m => m.reportFunctions),
      import('@/lib/ai/audit-commands').then(m => m.auditFunctions),
      providerHealth(),
      recentActivity(),
    ] as const);
    const functions = new Map(functionsForPortal('developer').map(fn => [fn.id,{id:fn.id,label:fn.name}]));
    for (const result of [registers,reports,audits]) {
      if (result.status === 'fulfilled') for (const fn of result.value) functions.set(fn.id, {id:fn.id,label:fn.label});
    }
    const partial = [registers,reports,audits,health,activity].some(result => result.status === 'rejected');
    return NextResponse.json({settings:settings.parse(policy), gatewayOnly:policy.primary === 'vercel_gateway', functions:[...functions.values()],
      hardware:{architecture:arch(),cpuThreads:availableParallelism(),memoryGiB:Math.round(totalmem()/2**30)},
      customEndpoint:customBaseUrl(), configured:Object.fromEntries(provider.options.map(id=>[id,Boolean(credentials(id,policy,false))])),
      health:health.status === 'fulfilled' ? health.value : {},
      activity:activity.status === 'fulfilled' ? activity.value : [], partial,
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
  z.object({action:z.literal('playground'),provider,sample:z.enum(['summary','translation','classification'])}),
  z.object({action:z.literal('models'),provider}),
  z.object({action:z.literal('test'),provider}),
  z.object({action:z.literal('save'),settings,key:z.object({provider,value:z.string().trim().min(1).max(4096)}).optional()})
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
    const samples = {summary:'Summarize this notice in ten words. The school library opens on Monday and accepts returns until Friday.',
      translation:'Translate into Punjabi and Hindi. Please submit the library books on Friday.',
      classification:'Classify this sample as a circular, invoice or timetable. All classes will meet at assembly on Monday.'};
    const result=await requestAdvisoryChatCompletion({actor:p.uid,module:'diagnostics',testProvider:data.provider,
      playground:true,systemPrompt:'Complete the sample task using only its supplied text.',userPayload:samples[data.sample]});
    return NextResponse.json(result.ok ? {text:result.text} : {error:result.fallbackReason},{status:result.ok?200:503});
  }
  if(data.action==='models') {
    try{return NextResponse.json({models:await availableModels(data.provider)});}
    catch{return NextResponse.json({error:'Model discovery failed. Check the saved endpoint and credential.'},{status:503});}
  }
  if (data.action==='test') {
    const result=await requestAdvisoryChatCompletion({module:'diagnostics',actor:p.uid,testProvider:data.provider,systemPrompt:'Connection test.',userPayload:'Reply OK.'});
    return NextResponse.json({message:result.ok ? result.model+' responded in '+result.latencyMs+' ms.' : result.fallbackReason},{status:result.ok?200:503});
  }
  try { await savePolicy(data.settings,p.uid,data.key); return NextResponse.json({message:'Configuration saved.'}); }
  catch { return NextResponse.json({error:'Save failed. Gateway credentials and routing are deployment-managed; for legacy providers, check the approved endpoint and encryption configuration.'},{status:400}); }
}
