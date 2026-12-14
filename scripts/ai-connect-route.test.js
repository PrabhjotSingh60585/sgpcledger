const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
function load(file, requireMock) {
  const src = fs.readFileSync(file, 'utf8');
  const code = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', code)(mod, mod.exports, requireMock);
  return mod.exports;
}
const registry = load('src/lib/ai/function-registry.ts', () => ({}));
function fixture(principal) {
  const calls = [];
  const providers = [{ provider: 'nvidia_nim', configured: true }, { provider: 'ollama', configured: true }];
  const route = load('src/app/api/ai-connect/route.ts', (id) => {
    if (id === 'next/server') return { NextResponse: { json: (body, init) => Response.json(body, init) } };
    if (id.endsWith('/api-auth')) return { getRequestPrincipal: async () => principal };
    if (id.endsWith('/portal-registry')) return { resolvePortalId: (role) => role === 'unknown' ? null : role };
    if (id.endsWith('/function-registry')) return registry;
    if (id.endsWith('/provider-router')) return {
      getAiProviderDiagnostics: () => providers,
      requestAdvisoryChatCompletion: async (input) => { calls.push(input); return { ok: true, provider: input.testProvider, model: 'test', status: 'healthy' }; }
    };
    throw Error('Unexpected import: ' + id);
  });
  return { ...route, calls, post: (body) => route.POST({ json: async () => body }) };
}
test('AI Connect requires authentication and denies unknown or self-service portals', async () => {
  for (const principal of [null, { role: 'student' }, { role: 'unknown' }]) {
    const f = fixture(principal);
    const status = principal ? 403 : 401;
    assert.equal((await f.GET({})).status, status);
    assert.equal((await f.post({ action: 'test_provider', provider: 'ollama' })).status, status);
    assert.equal(f.calls.length, 0);
  }
});
test('AI Connect probes only the selected provider within the institution policy', async () => {
  const f = fixture({ role: 'branch', uid: 'u', branchId: 'test-branch' });
  assert.equal((await f.post({ action: 'test_provider', provider: 'invalid' })).status, 400);
  const res = await f.post({ action: 'test_provider', provider: 'ollama' });
  assert.equal((await res.json()).provider, 'ollama');
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].testProvider, 'ollama');
  assert.equal(f.calls[0].institution, 'test-branch');
  assert.equal(f.calls[0].localOnly, true);
});
test('command routing respects listed functions and refuses unmatched commands', async () => {
  const f = fixture({ role: 'staff', uid: 'teacher' });
  assert.equal((await f.post({ action: 'route_command', query: 'salary' })).status, 404);
  assert.equal((await f.post({ action: 'route_command', query: '' })).status, 400);
  const result = await (await f.post({ action: 'route_command', query: 'substitution' })).json();
  assert.equal(result.matchedFunction.id, 'suggestSubstitution');
  assert.equal(result.selectedEngine, 'deterministic');
  assert.equal(result.advisoryOnly, true);
});
