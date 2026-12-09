import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getRequestPrincipal } from '@/lib/api-auth';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { availableModels, credentials, loadPolicy, provider, providerHealth, recentActivity, savePolicy, settings } from '@/lib/ai/server-policy';
import { requestAdvisoryChatCompletion } from '@/lib/ai/provider-router';
async function developer(req:Request) {
  const p = await getRequestPrincipal(req);
  return p && (p.isSuperAdmin || p.role==='developer') && await hasCompletedAccountingTwoFactor(req,p) ? p : null;
}
export async function GET(req:Request) {
  if (!await developer(req)) return NextResponse.json({error:'Developer access required.'},{status:403});
  try {
    const policy=await loadPolicy();
    return NextResponse.json({settings:settings.parse(policy), configured:Object.fromEntries(provider.options.map(id=>[id,Boolean(credentials(id,policy,false))])), health:await providerHealth(), activity:await recentActivity(), checkedAt:new Date().toISOString()},{headers:{'Cache-Control':'no-store'}});
  } catch { return NextResponse.json({error:'AI configuration unavailable.'},{status:503}); }
}
const action=z.discriminatedUnion('action',[
  z.object({action:z.literal('models'),provider}),
  z.object({action:z.literal('test'),provider}),
  z.object({action:z.literal('save'),settings,key:z.object({provider,value:z.string().trim().min(1).max(4096)}).optional()})
]);
export async function POST(req:Request) {
  const p=await developer(req);
  if (!p) return NextResponse.json({error:'Developer access required.'},{status:403});
  const body=action.safeParse(await req.json().catch(()=>null));
  if (!body.success) return NextResponse.json({error:'Review provider settings and limits.'},{status:400});
  const data=body.data;
  if(data.action==='models') {
    try{return NextResponse.json({models:await availableModels(data.provider)});}
    catch{return NextResponse.json({error:'Model discovery failed. Check the saved endpoint and credential.'},{status:503});}
  }
  if (data.action==='test') {
    const result=await requestAdvisoryChatCompletion({module:'diagnostics',actor:p.uid,testProvider:data.provider,systemPrompt:'Connection test.',userPayload:'Reply OK.'});
    return NextResponse.json({message:result.ok ? result.model+' responded in '+result.latencyMs+' ms.' : result.fallbackReason},{status:result.ok?200:503});
  }
  try { await savePolicy(data.settings,p.uid,data.key); return NextResponse.json({message:'Configuration saved.'}); }
  catch { return NextResponse.json({error:'Save failed. Check the approved NIM host and server encryption configuration.'},{status:400}); }
}
