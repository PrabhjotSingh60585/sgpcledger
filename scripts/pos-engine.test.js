const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function(request,parent,isMain,options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname,'..','src',request.slice(2));
    for (const ext of ['.ts','.tsx','.js']) if(fs.existsSync(target+ext)) return target+ext;
    if(fs.existsSync(target)) return target;
  }
  return originalResolve.call(this,request,parent,isMain,options);
};
require.extensions['.ts'] = function(module,filename) {
  const source=fs.readFileSync(filename,'utf8');
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  module._compile(compiled,filename);
};
const {assertPosTransition,validatePosDevice,validatePosAmount} = require('../src/lib/pos/payment-engine.ts');

test('POS amount validation accepts positive integer paise only',()=>{
  assert.doesNotThrow(()=>validatePosAmount(12500));
  for(const value of [0,-1,1.25,NaN,Infinity,Number.MAX_SAFE_INTEGER]) assert.throws(()=>validatePosAmount(value));
});

test('POS state machine permits dispatch and verified completion path',()=>{
  assert.doesNotThrow(()=>assertPosTransition('CREATED','DISPATCHED'));
  assert.doesNotThrow(()=>assertPosTransition('DISPATCHED','PROCESSING'));
  assert.doesNotThrow(()=>assertPosTransition('PROCESSING','SUCCESS'));
  assert.throws(()=>assertPosTransition('FAILED','SUCCESS'));
  assert.throws(()=>assertPosTransition('SUCCESS','FAILED'));
});

test('POS device must be enabled and belong to the requested branch',()=>{
  const base={id:'d1',branchId:'branch-a',providerId:'hdfc',displayName:'Counter 1',connectionType:'ANDROID_SDK',enabled:true};
  assert.doesNotThrow(()=>validatePosDevice(base,'branch-a'));
  assert.throws(()=>validatePosDevice({...base,branchId:'branch-b'},'branch-a'));
  assert.throws(()=>validatePosDevice({...base,enabled:false},'branch-a'));
});
