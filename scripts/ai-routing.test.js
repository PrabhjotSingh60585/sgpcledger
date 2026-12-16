const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const source=fs.readFileSync('src/lib/ai/provider-router.ts','utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
function gateway(overrides={}) {
  const calls=[],events=[];
  const policy={primary:'nvidia_nim',backup:'groq',disabled:[],privacy:{},...overrides.policy};
  const deps={loadPolicy:async()=>policy,credentials:overrides.credentials || (id=>({key:id==='ollama'?undefined:'test',label:id,model:id,url:'https://'+id})),
    reserve:overrides.reserve || (async()=>{}),logAttempt:async(_input,result)=>events.push(result.status)};
  const fakeFetch=async(url,options)=>{
    calls.push({url,options});
    if(url.endsWith('/api/show'))return Response.json(overrides.modelInfo || {model_info:{'general.architecture':'qwen'}});
    if(url.includes('nvidia_nim') || (overrides.gatewayFailure && url.includes('ai-gateway.vercel.sh')))return new Response('',{status:503});
    return Response.json({choices:[{message:{content:'Advice'}}],usage:{total_tokens:10}});
  };
  const mod={exports:{}};
  new Function('module','exports','require','fetch',code)(mod,mod.exports,()=>deps,fakeFetch);
  return {complete:args=>mod.exports.requestAdvisoryChatCompletion({module:'copilot',actor:'u',systemPrompt:'test',userPayload:'test',...args}),calls,events,validate:mod.exports.validateNimBaseUrl};
}
test('approved backup serves a failed primary and both attempts are logged',async()=>{
  const g=gateway();const result=await g.complete();assert.equal(result.provider,'groq');assert.equal(result.tokens,10);assert.deepEqual(g.events,['unavailable','healthy']);assert.equal(g.calls[0].options.redirect,'error');
});
test('provider privacy, module and quota restrictions prevent external processing',async()=>{
  for(const options of [{policy:{disabled:['copilot']}},{policy:{privacy:{groq:[],nvidia_nim:[]}}},{reserve:async()=>{throw Error('Usage limit reached');}}]){
    const g=gateway(options);assert.equal((await g.complete()).ok,false);assert.equal(g.calls.length,0);
  }
});
test('health probe tests only the selected provider',async()=>{
  const g=gateway();assert.equal((await g.complete({module:'diagnostics',testProvider:'nvidia_nim'})).ok,false);assert.equal(g.calls.length,1);
});
test('institution local-only and salary data skip cloud even when it is primary',async()=>{
  for(const [policy,input] of [[{localOnly:true},{}],[{},{userPayload:'salary records'}]]) {
    const g=gateway({policy:{primary:'deepseek',backup:'ollama',...policy}});
    const result=await g.complete(input);
    assert.equal(result.provider,'ollama');
    assert.equal(g.calls.length,2);
    assert.ok(g.calls[0].url.endsWith('/api/show'));
    assert.equal(g.calls[1].options.headers.Authorization,undefined);
  }
});
test('remote Ollama aliases and paused diagnostics never receive a payload',async()=>{
  const g=gateway({policy:{primary:'ollama',backup:'deepseek'},modelInfo:{remote_model:'remote'}});
  assert.equal((await g.complete({localOnly:true})).ok,false);
  assert.equal(g.calls.length,1);
  assert.deepEqual(JSON.parse(g.calls[0].options.body),{model:'ollama'});
  const paused=gateway({policy:{paused:true}});
  assert.equal((await paused.complete({module:'diagnostics',testProvider:'groq'})).ok,false);
  assert.equal(paused.calls.length,0);
});
test('cloud completions receive redacted text and fixed playground tasks get the normal output allowance',async()=>{
  const g=gateway();
  await g.complete({module:'diagnostics',testProvider:'huggingface',playground:true,userPayload:'Write to person@example.org'});
  const body=JSON.parse(g.calls[0].options.body);
  assert.equal(body.max_tokens,2000);
  assert.equal(body.messages[1].content,'Write to [email removed]');
});
test('bill form OCR asks for JSON output at zero temperature and sends the image',async()=>{
  const g=gateway();
  const result=await g.complete({module:'ocr',imageUrl:'data:image/png;base64,AA',jsonResponse:true,temperature:0});
  assert.equal(result.ok,true);
  const body=JSON.parse(g.calls[1].options.body);
  assert.equal(body.temperature,0);
  assert.deepEqual(body.response_format,{type:'json_object'});
  assert.ok(Array.isArray(body.messages[1].content));
  assert.equal(body.messages[1].content[1].type,'image_url');
});
test('standard advisory chat sends no extraction options',async()=>{
  const g=gateway();
  await g.complete();
  const body=JSON.parse(g.calls[1].options.body);
  assert.equal('temperature' in body,false);
  assert.equal('response_format' in body,false);
  assert.equal(typeof body.messages[1].content,'string');
});
test('bill form OCR uses the central gateway instead of a direct OpenAI client',()=>{
  const src=fs.readFileSync('src/app/api/bill-ocr/extract/route.ts','utf8');
  assert.ok(src.includes('requestAdvisoryChatCompletion'));
  assert.ok(!src.includes('new OpenAI('));
  assert.ok(!src.includes("from 'openai'"));
});
test('desktop diagnostics report the last recorded live probe, not only configuration',()=>{
  const src=fs.readFileSync('src/app/api/desktop-copilot/route.ts','utf8');
  assert.ok(src.includes('providerHealth'));
  assert.ok(src.includes('lastProbe'));
});
test('custom NIM endpoint must be approved and use HTTPS without URL credentials',()=>{
  const g=gateway();for(const url of ['https://unapproved.invalid/v1','http://integrate.api.nvidia.com','https://user@integrate.api.nvidia.com/v1'])assert.equal(g.validate(url).valid,false);
});

function accountingFixture() {
  const rows=new Map();
  const usage={doc:key=>key};
  const db={doc:()=>({collection:()=>usage}),runTransaction:async work=>{
    const staged=new Map();
    await work({
      getAll:async(...refs)=>refs.map(ref=>({get:key=>rows.get(ref)?.[key]})),
      set:(ref,data)=>staged.set(ref,data),update:(ref,data)=>staged.set(ref,{...rows.get(ref),...data}),
      create:()=>{},
    });
    for(const [key,data] of staged)rows.set(key,data);
  }};
  const policyCode=ts.transpileModule(fs.readFileSync('src/lib/ai/server-policy.ts','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  const mod={exports:{}};
  new Function('module','exports','require',policyCode)(mod,mod.exports,id=>
    id==='zod'?require(id):id.includes('firebase-admin')?{getAdminDb:()=>db}:{});
  return {rows,...mod.exports};
}
test('both UTC budgets reserve before dispatch and settle using reported usage',async()=>{
  const a=accountingFixture();
  const policy={daily:5,monthly:10,dailyUsd:1,monthlyUsd:0.025,rates:{deepseek:100}};
  const input={module:'documents',actor:'sample',systemPrompt:'test',userPayload:'test'};
  await assert.rejects(a.reserve(policy,input,'deepseek',16),/Spending limit/);
  assert.equal(a.rows.size,0);
  policy.monthlyUsd=1;
  const hold=await a.reserve(policy,input,'deepseek',16);
  await a.logAttempt(input,{provider:'deepseek',model:'sample',tokens:10,status:'healthy',latencyMs:3},hold);
  assert.equal(a.rows.size,2);
  for(const row of a.rows.values())assert.deepEqual(row,{attempts:1,usd:0.001});
  await assert.rejects(a.reserve({...policy,rates:{}},input,'deepseek',16),/pricing/);
});
test('pre-upgrade settings retain the previous request quota and unrestricted budget defaults',()=>{
  const a=accountingFixture();
  const policy=a.settings.parse({primary:'nvidia_nim',backup:null,nimEndpoint:'https://integrate.api.nvidia.com/v1',
    daily:25,monthly:500,disabled:[],models:{},rates:{}});
  assert.equal(policy.daily,25);
  assert.equal(policy.paused,false);
  assert.equal(policy.dailyUsd,null);
  assert.equal(policy.monthlyUsd,null);
});

function loadTs(path,deps={}) {
  const mod={exports:{}};
  const js=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  new Function('module','exports','require',js)(mod,mod.exports,id=>deps[id] || require(id));
  return mod.exports;
}
test('knowledge retrieval uses the authenticated institution and portal constraints',async()=>{
  const records=[
    {branch:'a',roles:['staff'],title:'Library access',text:'Staff may enter the library.',terms:['library']},
    {branch:'b',roles:['staff'],title:'Branch B',text:'Private library.',terms:['library']},
    {branch:'a',roles:['principal'],title:'Confidential',text:'Principal library.',terms:['library']},
  ];
  const db={doc:path=>{
    assert.equal(path,'ai_private/policy');
    return {collection:()=>({doc:branch=>({collection:()=>({where:(field,op,role)=>{
      assert.equal(field,'roles');assert.equal(op,'array-contains');
      const visible=records.filter(d=>d.branch===branch && d.roles.includes(role));
      return {limit:()=>({get:async()=>({docs:visible.map(d=>({id:d.title,data:()=>d}))})})};
    }})})})};
  }};
  const kb=loadTs('src/lib/ai/institution.ts',{'@/lib/firebase-admin':{getAdminDb:()=>db}});
  const result=await kb.retrieveKnowledge('a','staff','library policy');
  assert.deepEqual(result.map(r=>r.title),['Library access']);
  assert.deepEqual(await kb.retrieveKnowledge('a/b','staff','library'),[]);
});
test('class fee command uses the existing fee position engine and excludes other institutions',async()=>{
  const engine=loadTs('src/lib/fee-calculation.ts');
  const student={id:'s1',branchId:'a',classId:'c',status:'Active',academicYear:'2026-27',studentType:'Old'};
  const cls={id:'c',branchId:'a',name:'Class 5',fees:[{amount:4500,headName:'Fee'}]};
  const rows={class_fees:[cls],students:[student,{...student,id:'s2',branchId:'b'}],student_receipts:[],fee_structures:[],fee_discounts:[]};
  const db={collection:name=>({where:(field,op,branch)=>{
    assert.equal(field,'branchId');assert.equal(op,'==');
    const docs=rows[name].filter(r=>r.branchId===branch).map(row=>({id:row.id,data:()=>row}));
    return {limit:()=>({get:async()=>({size:docs.length,docs})})};
  }})};
  const fee=loadTs('src/lib/ai/fee-outstanding.ts',{'@/lib/firebase-admin':{getAdminDb:()=>db},'@/lib/fee-calculation':engine});
  const expected=engine.resolveStudentFeePosition({student,classFees:[cls],monthsElapsed:12}).outstanding;
  assert.equal(expected,4500);
  const summary=await fee.getFeeOutstanding('a',2026,'5');
  assert.match(summary,/4,500\.00/);
  assert.match(summary,/1 active student in class 5/);
  assert.match(await fee.getFeeOutstanding('a',2026,'6'),/No matching class/);
});


function loadAiTestModule(file, mockRequire=()=>{throw Error('Unexpected eager dependency');}) {
  const source=fs.readFileSync(file,'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  const mod={exports:{}};
  new Function('module','exports','require',code)(mod,mod.exports,mockRequire);
  return mod.exports;
}
test('AI response parser handles JSON successes, HTML failures and malformed JSON',async()=>{
  const {readAiApiJson}=loadAiTestModule('src/lib/ai/api-response.ts');
  assert.deepEqual(await readAiApiJson(Response.json({settings:{}})),{settings:{}});
  for(const status of [200,404,500,502,503]) {
    await assert.rejects(readAiApiJson(new Response('<!DOCTYPE html>SECRET ERROR',{status,headers:{'Content-Type':'text/html'}})),
      error=>error.message.includes('HTTP '+status) && !error.message.includes('SECRET') && !error.message.includes('Unexpected token'));
  }
  await assert.rejects(readAiApiJson(new Response('{',{headers:{'Content-Type':'application/json'}})),/invalid response/);
  await assert.rejects(readAiApiJson(Response.json({error:'Administrator or Developer access required.'},{status:403})),/Administrator or Developer/);
});
test('AI settings API returns JSON even if the runtime cannot initialize',async()=>{
  let loaded=0;
  const route=loadAiTestModule('src/app/api/settings/ai/route.ts', name=>{
    if(name==='next/server')return {NextResponse:{json:(body,init)=>Response.json(body,init)}};
    loaded++;
    throw Error('Private runtime diagnostic');
  });
  const url='https://ledger.invalid/api/settings/ai';
  const anonymous=await route.GET(new Request(url));
  assert.equal(anonymous.status,401);
  assert.equal(loaded,0);
  for(const method of ['GET','POST']){
    const res=await route[method](new Request(url,{method,headers:{Authorization:'Bearer fake'}}));
    assert.equal(res.status,503);
    assert.match(res.headers.get('content-type'),/application\/json/);
    assert.match((await res.json()).error,/temporarily unavailable/);
  }
  assert.equal(loaded,2);
});
test('AI fee registry does not eagerly import route or browser-dependent report engine',()=>{
  const catalogue=loadAiTestModule('src/lib/fee-reconciliation-report-definitions.ts');
  const module=loadAiTestModule('src/lib/ai/report-commands.ts',name=>{
    if(name==='@/lib/fee-reconciliation-report-definitions')return catalogue;
    if(name==='@/lib/firebase-admin')return {getAdminDb:()=>null};
    throw Error('Unexpected eager dependency: '+name);
  });
  assert.equal(catalogue.ENHANCED_FEE_REPORT_DEFINITIONS.length,9);
  assert.equal(module.reportFunctions.length,10);
});

test('AI Connect API isolates startup failures and rejects anonymous requests before importing Firebase',async()=>{
  let loaded=0;
  const route=loadAiTestModule('src/app/api/ai-connect/route.ts', name=>{
    assert.equal(name,'@/lib/ai/connect-api');
    loaded++;
    throw Error('Private startup exception');
  });
  const url='https://ledger.invalid/api/ai-connect';
  for(const method of ['GET','POST']){
    const anonymous=await route[method](new Request(url,{method}));
    assert.equal(anonymous.status,401);
    assert.match(anonymous.headers.get('content-type'),/application\/json/);
  }
  assert.equal(loaded,0);
  for(const method of ['GET','POST']){
    const res=await route[method](new Request(url,{method,headers:{Authorization:'Bearer fake'}}));
    assert.equal(res.status,503);
    assert.equal(res.headers.get('cache-control'),'no-store');
    assert.match(res.headers.get('content-type'),/application\/json/);
    const body=await res.json();
    assert.match(body.error,/could not initialize/);
    assert.doesNotMatch(body.error,/Private startup exception/);
  }
  assert.equal(loaded,2);
});
test('AI Connect delegates authenticated requests and preserves handler status',async()=>{
  const route=loadAiTestModule('src/app/api/ai-connect/route.ts',name=>{
    assert.equal(name,'@/lib/ai/connect-api');
    return {GET:async()=>Response.json({ok:true}),POST:async()=>Response.json({error:'Denied'},{status:403})};
  });
  for(const [method,status] of [['GET',200],['POST',403]]){
    const res=await route[method](new Request('https://ledger.invalid/api/ai-connect',{method,headers:{Authorization:'Bearer fake'}}));
    assert.equal(res.status,status);
    assert.equal(res.headers.get('cache-control'),'no-store');
  }
});
test('AI Connect still shows deployment diagnostics if the saved policy fails to load',async()=>{
  const providers=[{provider:'nvidia_nim',configured:true,model:'deployment'}];
  const connect=loadAiTestModule('src/lib/ai/connect-api.ts',name=>{
    if(name==='next/server')return {NextResponse:{json:(body,init)=>Response.json(body,init)}};
    if(name==='@/lib/api-auth')return {getRequestPrincipal:async()=>({role:'branch',uid:'u'})};
    if(name==='@/lib/portal-registry')return {resolvePortalId:role=>role};
    if(name==='@/lib/accounting-auth')return {hasCompletedAccountingTwoFactor:async()=>true};
    if(name==='@/lib/ai/function-registry')return {functionsForPortal:()=>[]};
    if(name==='@/lib/ai/provider-router')return {getAiProviderDiagnostics:()=>providers};
    if(name==='@/lib/ai/server-policy')throw Error('Could not load policy');
    throw Error('Unexpected dependency: '+name);
  });
  const response=await connect.GET(new Request('https://ledger.invalid/api/ai-connect'));
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.policyAvailable,false);
  assert.deepEqual(body.providers,providers);
});
test('bad stored credential does not cause the entire settings service to fail',()=>{
  const policy=loadAiTestModule('src/lib/ai/server-policy.ts',name=>{
    if(name==='zod')return require(name);
    if(name==='@/lib/firebase-admin')return {};
    if(name==='@/lib/gmail/gmail-crypto')return {decryptToken:()=>{throw Error('Invalid cipher');}};
    if(name==='./provider-router')return {isVercelGatewayMode:()=>false,getAiProviderDiagnostics:()=>[
      {provider:'openai',label:'OpenAI',model:'test'},
      {provider:'groq',label:'Groq',model:'test'}
    ],customBaseUrl:()=>undefined,validateNimBaseUrl:()=>({valid:true,baseUrl:'https://integrate.api.nvidia.com/v1'})};
    throw Error('Unexpected dependency: '+name);
  });
  const base={models:{},secrets:{openai:{iv:'bad',data:'bad',tag:'bad'}}};
  assert.equal(policy.credentials('openai',base,false),null);
  const previous=process.env.GROQ_API_KEY;
  try {
    process.env.GROQ_API_KEY='fixture-only';
    assert.equal(policy.credentials('groq',base,false).key,'fixture-only');
  } finally {
    if(previous===undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY=previous;
  }
});

test('AI connect rejects unknown provider probes and reports effective credential state',async()=>{
  let sent=0;
  const providers=[{provider:'openai',configured:true,model:'deployment'},{provider:'groq',configured:false,model:'deployment'}];
  const connect=loadAiTestModule('src/lib/ai/connect-api.ts',name=>{
    if(name==='next/server') return {NextResponse:{json:(body,init)=>Response.json(body,init)}};
    if(name==='@/lib/api-auth') return {getRequestPrincipal:async()=>({role:'branch',uid:'u'})};
    if(name==='@/lib/portal-registry')return {resolvePortalId:role=>role};
    if(name==='@/lib/accounting-auth')return {hasCompletedAccountingTwoFactor:async()=>true};
    if(name==='@/lib/ai/function-registry') return {functionsForPortal:()=>[]};
    if(name==='@/lib/ai/provider-router') return {getAiProviderDiagnostics:()=>providers,requestAdvisoryChatCompletion:async()=>{sent++;}};
    if(name==='@/lib/ai/server-policy') return {loadPolicy:async()=>({models:{groq:'saved'}}),credentials:id=>id==='groq'?{key:'fixture'}:null};
    throw Error('Unexpected dependency: '+name);
  });
  const url='https://ledger.invalid/api/ai-connect';
  const data=await (await connect.GET(new Request(url))).json();
  assert.equal(data.policyAvailable,true);
  assert.deepEqual(data.providers.map(p=>[p.provider,p.configured,p.model]),[['openai',false,'deployment'],['groq',true,'saved']]);
  const res=await connect.POST(new Request(url,{method:'POST',body:JSON.stringify({action:'test_provider',provider:'bad'})}));
  assert.equal(res.status,400);
  assert.equal(sent,0);
});

test('provider catalogue is complete and contains no saved credential or health information',()=>{
  const {AI_PROVIDER_CATALOGUE}=loadAiTestModule('src/lib/ai/provider-catalog.ts');
  assert.equal(AI_PROVIDER_CATALOGUE.length,10);
  assert.equal(new Set(AI_PROVIDER_CATALOGUE.map(p=>p.provider)).size,10);
  for (const p of AI_PROVIDER_CATALOGUE) {
    assert.ok(p.label && p.model);
    assert.ok(!('configured' in p) && !('key' in p) && !('status' in p));
  }
});
test('GET-only recovery retries the alternate AI route after an HTML 500',async()=>{
  const {requestAiApi}=loadAiTestModule('src/lib/ai/api-response.ts');
  const calls=[];
  const mock=async(path,init)=>{calls.push([path,init.method || 'GET']);return calls.length === 1
    ? new Response('<html>500</html>',{status:500,headers:{'Content-Type':'text/html'}})
    : Response.json({ok:true});};
  const result=await requestAiApi('diagnostics',{},undefined,mock);
  assert.equal(result.endpoint,'/api/ai-centre?section=diagnostics');
  assert.deepEqual(calls,[['/api/ai-connect','GET'],['/api/ai-centre?section=diagnostics','GET']]);
});
test('AI configuration changes are never replayed, and access denials are never retried',async()=>{
  const {requestAiApi}=loadAiTestModule('src/lib/ai/api-response.ts');
  let calls=0;
  await assert.rejects(requestAiApi('settings',{method:'POST'},undefined,async()=>{calls++;return new Response('crash',{status:500});}),/HTTP 500/);
  assert.equal(calls,1);
  calls=0;
  await assert.rejects(requestAiApi('settings',{},undefined,async()=>{calls++;return Response.json({error:'Denied'},{status:403});}),/Denied/);
  assert.equal(calls,1);
  calls=0;
  await assert.rejects(requestAiApi('settings',{},undefined,async()=>{calls++;return Response.json({error:'Saved policy unavailable'},{status:503});}),/Saved policy unavailable/);
  assert.equal(calls,1);
});
test('alternative API entry rejects anonymous traffic before importing runtime',async()=>{
  let imports=0;
  const route=loadAiTestModule('src/app/api/ai-centre/route.ts',()=>{imports++;throw new Error('sensitive stack detail');});
  const url='https://ledger.invalid/api/ai-centre?section=settings';
  assert.equal((await route.GET(new Request(url))).status,401);
  assert.equal(imports,0);
  const res=await route.GET(new Request(url,{headers:{Authorization:'Bearer test'}}));
  assert.equal(res.status,503);
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert.doesNotMatch((await res.json()).error,/sensitive stack/);
});
test('ERP metadata respects portal roles and deterministic functions stay deterministic',()=>{
  const {functionsForPortal,routeTaskToEngine}=loadAiTestModule('src/lib/ai/function-registry.ts');
  assert.equal(functionsForPortal('developer').length,10);
  assert.equal(functionsForPortal('student').length,0);
  assert.equal(functionsForPortal(null).length,0);
  assert.ok(functionsForPortal('auditor').some(x=>x.id==='getFeeOutstanding'));
  assert.ok(!functionsForPortal('staff').some(x=>x.id==='analysePayroll'));
  const task=functionsForPortal('staff').find(x=>x.id==='suggestSubstitution');
  assert.equal(routeTaskToEngine(task,{internetAvailable:true,configuredProviders:['nvidia_nim']}),'deterministic');
});
test('diagnostic route refuses unauthorized function requests and second-factor failures',async()=>{
  const functions=loadAiTestModule('src/lib/ai/function-registry.ts');
  let secondFactor=true;
  const connect=loadAiTestModule('src/lib/ai/connect-api.ts',name=>{
    if(name==='next/server')return {NextResponse:Response};
    if(name==='@/lib/api-auth')return {getRequestPrincipal:async()=>({role:'staff',uid:'staff'})};
    if(name==='@/lib/portal-registry')return {resolvePortalId:role=>role};
    if(name==='@/lib/accounting-auth')return {hasCompletedAccountingTwoFactor:async()=>secondFactor};
    if(name==='@/lib/ai/function-registry')return functions;
    if(name==='@/lib/ai/provider-router')return {getAiProviderDiagnostics:()=>[]};
    if(name==='@/lib/ai/server-policy')return {loadPolicy:async()=>({models:{}})};
    throw Error('Unexpected dependency: '+name);
  });
  const url='https://ledger.invalid/api/ai-connect';
  const command=query=>new Request(url,{method:'POST',body:JSON.stringify({action:'route_command',query})});
  assert.equal((await connect.POST(command('salary'))).status,404);
  assert.equal((await connect.POST(command('unknown command'))).status,404);
  assert.equal((await connect.POST(command('attendance'))).status,200);
  secondFactor=false;
  assert.equal((await connect.GET(new Request(url))).status,403);
});

test('settings survive optional activity or registry failure without returning API keys',async()=>{
  const functions=loadAiTestModule('src/lib/ai/function-registry.ts');
  const z=require('zod').z;
  const policy={primary:'openai',models:{openai:'model'}};
  const branch=z.string();
  const serverPolicy={availableModels:()=>[],credentials:()=>({key:'DO_NOT_RETURN'}),loadPolicy:async()=>policy,
    provider:z.enum(['openai']),providerHealth:async()=>({}),recentActivity:async()=>{throw Error('history unavailable')},savePolicy:()=>{},settings:z.object({primary:z.string(),models:z.record(z.string())})};
  const api=loadAiTestModule('src/lib/ai/settings-api.ts',name=>{
    if(name==='next/server')return {NextResponse:Response};
    if(name==='node:os'||name==='zod')return require(name);
    if(name==='@/lib/api-auth')return {getRequestPrincipal:async()=>({role:'developer',uid:'u'})};
    if(name==='@/lib/accounting-auth')return {hasCompletedAccountingTwoFactor:async()=>true};
    if(name==='@/lib/ai/server-policy')return serverPolicy;
    if(name==='@/lib/ai/provider-router')return {customBaseUrl:()=>undefined};
    if(name==='@/lib/ai/function-registry')return functions;
    if(name==='@/lib/ai/institution')return {branch,institutionPolicy:z.object({}),knowledgeDocument:z.object({})};
    if(name==='@/lib/ai/register-context')return {registeredFunctions:[]};
    if(name==='@/lib/ai/report-commands')throw Error('unavailable reports');
    if(name==='@/lib/ai/audit-commands')return {auditFunctions:[]};
    throw Error('Unexpected dependency: '+name);
  });
  const response=await api.GET(new Request('https://ledger.invalid/api/settings/ai'));
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.partial,true);
  assert.equal(data.configured.openai,true);
  assert.deepEqual(data.activity,[]);
  assert.ok(data.functions.some(fn=>fn.id==='getFeeOutstanding'));
  assert.doesNotMatch(JSON.stringify(data),/DO_NOT_RETURN/);
});

async function withGatewayEnv(values, work) {
  const keys = ['AI_GATEWAY_API_KEY','SGPC_AI_MODE','SGPC_AI_PROVIDER','SGPC_AI_GATEWAY_MODEL','SGPC_AI_GATEWAY_VISION_MODEL'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    Object.assign(process.env, values);
    await work();
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}
function gatewayPolicyFixture(raw = {}) {
  const catalogue = loadAiTestModule('src/lib/ai/provider-catalog.ts');
  const router = loadAiTestModule('src/lib/ai/provider-router.ts', name => {
    assert.equal(name, './provider-catalog');
    return catalogue;
  });
  const policy = loadAiTestModule('src/lib/ai/server-policy.ts', name => {
    if(name==='zod') return require(name);
    if(name==='@/lib/firebase-admin') return {getAdminDb:()=>({collection:()=>({doc:()=>({get:async()=>({data:()=>raw})})})})};
    if(name==='@/lib/gmail/gmail-crypto') return {decryptToken:()=>{throw Error('Legacy credentials must never be read');}};
    if(name==='./provider-router') return router;
    throw Error('Unexpected dependency: '+name);
  });
  return {router,policy};
}
test('Vercel single-key mode overrides saved providers, preserves restrictions, and fixes origin and model IDs', async()=>{
  await withGatewayEnv({AI_GATEWAY_API_KEY:'fixture-only',SGPC_AI_GATEWAY_MODEL:'google/gemini-2.5-flash'},async()=>{
    const {router,policy} = gatewayPolicyFixture({primary:'nvidia_nim',backup:'groq',models:{nvidia_nim:'legacy'},
      secrets:{nvidia_nim:{cipher:'legacy'}},privacy:{nvidia_nim:['documents','ocr'],groq:['documents']},daily:23});
    const effective=await policy.loadPolicy();
    assert.equal(effective.primary,'vercel_gateway');
    assert.equal(effective.backup,null);
    assert.equal(effective.daily,23);
    assert.deepEqual(effective.privacy.vercel_gateway,['documents']);
    assert.equal(policy.credentials('nvidia_nim',effective,false),null);
    assert.equal(policy.credentials('groq',effective,false),null);
    const target=policy.credentials('vercel_gateway',effective,false);
    assert.deepEqual(target,{label:'Vercel AI Gateway',model:'google/gemini-2.5-flash',url:'https://ai-gateway.vercel.sh/v1',key:'fixture-only'});
    assert.equal(policy.credentials('vercel_gateway',effective,true).model,'openai/gpt-4o-mini');
    assert.equal(router.getAiProviderDiagnostics().length,1);
    assert.equal(router.getAiProviderDiagnostics()[0].configured,true);
    assert.doesNotMatch(JSON.stringify(router.getAiProviderDiagnostics()),/fixture-only/);
    await assert.rejects(policy.savePolicy(effective,'u',{provider:'vercel_gateway',value:'bad'}),/deployment-managed/);
    const g=gateway({policy:effective,credentials:(id,_p,vision)=>policy.credentials(id,effective,vision)});
    const result=await g.complete({module:'documents'});
    assert.equal(result.provider,'vercel_gateway');
    assert.equal(g.calls.length,1);
    assert.equal(g.calls[0].url,'https://ai-gateway.vercel.sh/v1/chat/completions');
    assert.equal(g.calls[0].options.headers.Authorization,'Bearer fixture-only');
    assert.equal(JSON.parse(g.calls[0].options.body).model,'google/gemini-2.5-flash');
    assert.equal((await g.complete({module:'ocr'})).ok,false);
    assert.equal((await g.complete({module:'documents',localOnly:true})).ok,false);
    assert.equal((await g.complete({module:'diagnostics',testProvider:'groq'})).ok,false);
    assert.equal(g.calls.length,1);
  });
});
test('explicit gateway mode with missing credentials never contacts legacy providers',async()=>{
  await withGatewayEnv({SGPC_AI_MODE:'single_gateway'}, async()=>{
    const {router,policy}=gatewayPolicyFixture({primary:'groq'});
    const effective=await policy.loadPolicy();
    assert.equal(effective.primary,'vercel_gateway');
    assert.equal(router.getAiProviderDiagnostics()[0].configured,false);
    assert.equal(policy.credentials('vercel_gateway',effective,false),null);
    const g=gateway({policy:effective});
    const result=await g.complete();
    assert.equal(result.ok,false);
    assert.match(result.fallbackReason,/AI_GATEWAY_API_KEY/);
    assert.equal(g.calls.length,0);
  });
});
test('Vercel gateway vision transport uses the same key and preserves JSON extraction',async()=>{
  await withGatewayEnv({AI_GATEWAY_API_KEY:'fixture-only'}, async()=>{
    const {policy}=gatewayPolicyFixture({primary:'groq'});
    const effective=await policy.loadPolicy();
    const g=gateway({policy:effective,credentials:(id,_p,vision)=>policy.credentials(id,effective,vision)});
    const result=await g.complete({module:'ocr',imageUrl:'data:image/png;base64,AA',jsonResponse:true,temperature:0});
    assert.equal(result.ok,true);
    assert.equal(g.calls.length,1);
    const body=JSON.parse(g.calls[0].options.body);
    assert.equal(body.model,'openai/gpt-4o-mini');
    assert.equal(body.temperature,0);
    assert.deepEqual(body.response_format,{type:'json_object'});
    assert.equal(body.messages[1].content[1].type,'image_url');
  });
});

test('gateway outage does not retry an old direct provider', async()=>{
  await withGatewayEnv({AI_GATEWAY_API_KEY:'fixture-only'},async()=>{
    const {policy}=gatewayPolicyFixture({primary:'groq',backup:'openai'});
    const effective=await policy.loadPolicy();
    const g=gateway({policy:effective,gatewayFailure:true,credentials:(id,_p,vision)=>policy.credentials(id,effective,vision)});
    const result=await g.complete();
    assert.equal(result.ok,false);
    assert.equal(g.calls.length,1);
    assert.match(result.fallbackReason,/Vercel AI Gateway returned HTTP 503/);
  });
});
