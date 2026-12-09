const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const source=fs.readFileSync('src/lib/ai/provider-router.ts','utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
function gateway(overrides={}) {
  const calls=[],events=[];
  const policy={primary:'nvidia_nim',backup:'groq',disabled:[],privacy:{},...overrides.policy};
  const deps={loadPolicy:async()=>policy,credentials:id=>({key:'test',label:id,model:id,url:'https://'+id}),
    reserve:overrides.reserve || (async()=>{}),logAttempt:async(_input,result)=>events.push(result.status)};
  const fakeFetch=async(url,options)=>{
    calls.push({url,options});
    if(url.includes('nvidia_nim'))return new Response('',{status:503});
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
