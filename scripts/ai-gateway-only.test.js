// Dependency-free focused tests (Node 24). Compile the real router, catalogue
// and desktop forwarding implementation; replace only the Firestore boundary.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { stripTypeScriptTypes } = require('node:module');

const dir = fs.mkdtempSync(path.join(os.tmpdir(),'sgpc-gateway-test-'));
const compile = (name, convert=s=>s) => fs.writeFileSync(path.join(dir,name+'.mjs'),
  convert(stripTypeScriptTypes(fs.readFileSync('src/lib/ai/'+name+'.ts','utf8'),{mode:'transform'})));
compile('provider-catalog');
compile('provider-router',s=>s.replaceAll("'./provider-catalog'","'./provider-catalog.mjs'").replaceAll("'./server-policy'","'./server-policy.mjs'"));
compile('desktop-gateway');
fs.writeFileSync(path.join(dir,'server-policy.mjs'),`
export const fixture = {};
export const loadPolicy = async () => fixture.policy;
export const credentials = () => fixture.key ? {key:fixture.key} : null;
export async function reserve() { if(fixture.block)throw Error('Usage limit reached'); fixture.reserves++; return {}; }
export async function logAttempt(input,result) {fixture.events.push(result);}
`);
let router, desktop, fixture;
const originalFetch=global.fetch;
const envNames=['AI_GATEWAY_API_KEY','OPENAI_API_KEY','NVIDIA_API_KEY','SGPC_USER_DATA_DIR','SGPC_APP_ROOT','VERCEL'];
const env=Object.fromEntries(envNames.map(k=>[k,process.env[k]]));
const clearEnv=()=>{for(const k of envNames)delete process.env[k];};
const desktopEnv=()=>{clearEnv();process.env.SGPC_USER_DATA_DIR='fixture';process.env.SGPC_APP_ROOT='fixture';};
before(async()=>{
  router=await import(pathToFileURL(path.join(dir,'provider-router.mjs')));
  desktop=await import(pathToFileURL(path.join(dir,'desktop-gateway.mjs')));
  ({fixture}=await import(pathToFileURL(path.join(dir,'server-policy.mjs'))));
});
after(()=>{
  global.fetch=originalFetch;clearEnv();
  for(const [k,v] of Object.entries(env))if(v!==undefined)process.env[k]=v;
  fs.rmSync(dir,{recursive:true,force:true});
});
function setup({policy={},key='fixture-gateway-key',block=false,status=503,successAfter=1}={}){
  clearEnv();
  Object.assign(fixture,{key,block,reserves:0,events:[],policy:{paused:false,disabled:[],privacy:{},
    models:{vercel_gateway:'openai/primary'},backupModel:'google/backup',visionModel:'openai/vision',visionBackupModel:'google/vision',...policy}});
  const calls=[];
  global.fetch=async(url,options)=>{
    calls.push({url:String(url),options,body:JSON.parse(options.body)});
    if(calls.length<=successAfter)return new Response('',{status});
    return Response.json({choices:[{message:{content:'Advisory'}}],usage:{total_tokens:20}});
  };
  return calls;
}
const complete=overrides=>router.requestAdvisoryChatCompletion({actor:'u',module:'copilot',
  systemPrompt:'Safe test',userPayload:'Synthetic example',...overrides});
test('only Gateway diagnostics are advertised; direct provider environment keys do nothing',()=>{
  clearEnv();process.env.OPENAI_API_KEY='old-key';process.env.NVIDIA_API_KEY='old-key';
  assert.deepEqual(router.getAiProviderDiagnostics().map(({provider,configured})=>({provider,configured})),[{provider:'vercel_gateway',configured:false}]);
  process.env.AI_GATEWAY_API_KEY='fixture-gateway-key';assert.equal(router.getAiProviderDiagnostics()[0].configured,true);
  process.env.SGPC_USER_DATA_DIR='fixture';process.env.SGPC_APP_ROOT='fixture';
  assert.equal(router.getAiProviderDiagnostics()[0].configured,false);
});
test('text failover uses same fixed URL and same credential with metered attempts',async()=>{
  const calls=setup();let r=await complete();
  assert.equal(r.ok,true);assert.equal(r.provider,'vercel_gateway');assert.equal(r.model,'google/backup');
  assert.deepEqual(calls.map(c=>c.body.model),['openai/primary','google/backup']);
  for(const c of calls){assert.equal(c.url,'https://ai-gateway.vercel.sh/v1/chat/completions');assert.equal(c.options.headers.Authorization,'Bearer fixture-gateway-key');assert.equal(c.options.redirect,'error');}
  assert.equal(fixture.reserves,2);assert.deepEqual(fixture.events.map(e=>e.status),['unavailable','healthy']);
});
test('vision uses its own approved model pair and preserves extraction options',async()=>{
  const calls=setup();assert.equal((await complete({module:'ocr',imageUrl:'data:image/png;base64,AA',jsonResponse:true,temperature:0})).ok,true);
  assert.deepEqual(calls.map(c=>c.body.model),['openai/vision','google/vision']);
  assert.equal(calls[1].body.messages[1].content[1].type,'image_url');
  assert.equal(calls[1].body.temperature,0);assert.deepEqual(calls[1].body.response_format,{type:'json_object'});
});
test('restricted, paused, disabled, disallowed, missing key and quota-blocked calls make no network request',async()=>{
  for(const [opts,input] of [[{policy:{localOnly:true}},{}],[{},{userPayload:'salary records'}],[{policy:{paused:true}},{}],[{policy:{disabled:['copilot']}},{}],[{policy:{privacy:{vercel_gateway:[]}}},{}],[{key:null},{}],[{block:true},{}]]){
    const calls=setup(opts);assert.equal((await complete(input)).ok,false);assert.equal(calls.length,0);
  }
});
test('health tests never fail over or call an unsaved model; authentication failures do not retry',async()=>{
  let calls=setup();assert.equal((await complete({module:'diagnostics',testProvider:'vercel_gateway'})).ok,false);assert.equal(calls.length,1);
  calls=setup();assert.equal((await complete({module:'diagnostics',testProvider:'vercel_gateway',testModel:'other/model'})).ok,false);assert.equal(calls.length,0);
  calls=setup({status:401});assert.equal((await complete()).ok,false);assert.equal(calls.length,1);
});
test('sensitive identifiers are redacted and no direct host is accepted',async()=>{
  const calls=setup({successAfter:0});
  await complete({userPayload:'Email person@example.org PAN ABCDE1234F number 1234 5678 9012'});
  assert.equal(calls[0].body.messages[1].content,'Email [email removed] PAN [PAN removed] number [identifier removed]');
});
test('desktop forwards only to fixed first-party ERP APIs without forwarding cookies or Gateway keys',async()=>{
  desktopEnv();let count=0;
  global.fetch=async(url,init)=>{count++;assert.equal(String(url),'https://www.sgpcledger.org/api/ai-centre?section=settings');assert.equal(init.headers.Authorization,'Bearer firebase-token');assert.equal(init.headers.Cookie,undefined);assert.equal(init.redirect,'error');assert.equal(Buffer.from(init.body).toString(),'{"action":"models"}');return Response.json({models:['openai/primary']});};
  const request=new Request('http://localhost:34567/api/ai-centre?section=settings&url=https://bad.invalid',{method:'POST',headers:{Authorization:'Bearer firebase-token',Cookie:'private=1','Content-Type':'application/json'},body:'{"action":"models"}'});
  const res=await desktop.forwardDesktopAiRequest(request,'/api/ai-centre');
  assert.deepEqual(await res.json(),{models:['openai/primary']});assert.equal(count,1);
  assert.equal((await desktop.forwardDesktopAiRequest(request,'/api/unapproved')).status,400);assert.equal(count,1);
  assert.equal((await desktop.forwardDesktopAiRequest(new Request('http://localhost/api/ai-connect'),'/api/ai-connect')).status,401);assert.equal(count,1);
});
test('desktop connection failure is not replayed; voice/copilot may use local rules, web never proxies',async()=>{
  desktopEnv();let count=0;global.fetch=async()=>{count++;throw Error('network');};
  const make=()=>new Request('http://localhost/api/ai-connect',{headers:{Authorization:'Bearer firebase-token'}});
  assert.equal((await desktop.forwardDesktopAiRequest(make(),'/api/ai-connect')).status,503);assert.equal(count,1);
  assert.equal(await desktop.forwardDesktopAiRequest(make(),'/api/desktop-copilot',true),null);assert.equal(count,2);
  clearEnv();assert.equal(await desktop.forwardDesktopAiRequest(make(),'/api/ai-connect'),null);assert.equal(count,2);
});
test('env overrides validate creator/model format and capture upstream correlation metadata',async()=>{
  const catalog=await import(pathToFileURL(path.join(dir,'provider-catalog.mjs')));
  const priorModel=process.env.AI_GATEWAY_MODEL;
  const priorAlias=process.env.SGPC_AI_GATEWAY_MODEL;
  try{
    delete process.env.AI_GATEWAY_MODEL;
    process.env.SGPC_AI_GATEWAY_MODEL='anthropic/claude-3-5-sonnet';
    assert.equal(catalog.resolveGatewayModelEnv('AI_GATEWAY_MODEL','SGPC_AI_GATEWAY_MODEL',catalog.DEFAULT_GATEWAY_MODEL),'anthropic/claude-3-5-sonnet');
    process.env.AI_GATEWAY_MODEL='bad-no-slash';
    assert.throws(()=>catalog.resolveGatewayModelEnv('AI_GATEWAY_MODEL','SGPC_AI_GATEWAY_MODEL',catalog.DEFAULT_GATEWAY_MODEL),/Invalid AI_GATEWAY_MODEL/);
    assert.deepEqual(catalog.inspectGatewayDefaultEnv().invalidEnvKeys,['AI_GATEWAY_MODEL']);
    assert.equal(router.getAiProviderDiagnostics()[0].configured,false);
  }finally{
    if(priorModel===undefined)delete process.env.AI_GATEWAY_MODEL;else process.env.AI_GATEWAY_MODEL=priorModel;
    if(priorAlias===undefined)delete process.env.SGPC_AI_GATEWAY_MODEL;else process.env.SGPC_AI_GATEWAY_MODEL=priorAlias;
  }
  const descriptors=catalog.normalizeGatewayModelsResponse({data:[
    {id:'openai/gpt-4o-mini',owned_by:'openai',type:'language',context_window:128000,tags:['vision','json'],pricing:{input:'0.00000015',output:'0.0000006'}},
    {id:'invalid-id',type:'language'},
    {id:'deepseek/deepseek-r1',type:'language',tags:['reasoning']}
  ]});
  assert.equal(descriptors.length,2);
  const gpt=descriptors.find(d=>d.id==='openai/gpt-4o-mini');
  assert.equal(gpt.capabilities.vision,true);
  assert.equal(gpt.capabilities.json,true);
  assert.equal(gpt.capabilityStatus,'declared');
  assert.equal(descriptors.find(d=>d.id==='deepseek/deepseek-r1').capabilities.vision,null);
  setup({successAfter:0});
  global.fetch=async(_url,init)=>{
    assert.ok(init.headers['x-correlation-id']);
    return new Response(JSON.stringify({id:'gen_123',provider:'openai',choices:[{message:{content:'Advisory'}}],usage:{prompt_tokens:12,completion_tokens:8,total_tokens:20}}),{headers:{'Content-Type':'application/json','x-request-id':'req_abc'}});
  };
  const r=await complete({correlationId:'cid_test_01'});
  assert.equal(r.ok,true);assert.equal(r.correlationId,'cid_test_01');assert.equal(r.upstreamProvider,'openai');assert.equal(r.requestId,'gen_123');assert.equal(r.promptTokens,12);assert.equal(r.completionTokens,8);
});
