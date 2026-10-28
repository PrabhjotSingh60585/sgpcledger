const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTypeScriptModule(relativePath) {
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  const source = fs.readFileSync(absolutePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const { canAllowUnsignedCoupiWebhook, canUseMockPaymentGateway } =
  loadTypeScriptModule('src/lib/payments/payment-security.ts');

test('COUPI unsigned webhook bypass is denied in production under all settings', () => {
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'production', testMode: true, hasSecret: false, explicitOptIn: 'true',
  }), false);
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'production', testMode: false, hasSecret: false, explicitOptIn: 'true',
  }), false);
});

test('COUPI unsigned webhook requires non-production, test mode, no secret and explicit opt-in', () => {
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'test', testMode: true, hasSecret: false, explicitOptIn: 'true',
  }), true);
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'test', testMode: true, hasSecret: false,
  }), false);
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'test', testMode: false, hasSecret: false, explicitOptIn: 'true',
  }), false);
  assert.equal(canAllowUnsignedCoupiWebhook({
    nodeEnv: 'test', testMode: true, hasSecret: true, explicitOptIn: 'true',
  }), false);
});

test('mock payment gateway is never enabled in production', () => {
  assert.equal(canUseMockPaymentGateway({
    nodeEnv: 'production', explicitOptIn: 'true',
  }), false);
  assert.equal(canUseMockPaymentGateway({
    nodeEnv: 'test', explicitOptIn: 'true',
  }), true);
  assert.equal(canUseMockPaymentGateway({
    nodeEnv: 'test',
  }), false);
});
