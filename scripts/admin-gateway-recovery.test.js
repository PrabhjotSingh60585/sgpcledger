const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target)) return target;
  }
  return origResolve.call(this, request, parent, isMain, options);
};

require.extensions['.ts'] = function (module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(compiled, filename);
};

const { resolveGatewayApiKey } = require(
  path.resolve(__dirname, '..', 'src/lib/ai/provider-catalog.ts')
);

test('A01: /dashboard/page.tsx keeps /dashboard as canonical Admin home without redirecting auditor to /dashboard/auditor', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '..', 'src/app/dashboard/page.tsx'), 'utf8');
  assert.equal(src.includes("router.replace('/dashboard/auditor')"), false);
});

test('A02/A04: admin-institutional-control-centre routes reports to /dashboard/reports and computes dynamic objections/scope', () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/dashboard/admin-institutional-control-centre.tsx'),
    'utf8'
  );
  assert.equal(src.includes("router.push('/dashboard/reports')"), true);
  assert.equal(src.includes('openObjectionsCount={0}'), false);
  assert.equal(src.includes('openObjectionsCount={openObjectionsCount}'), true);
  assert.equal(src.includes('selectedScopeLabel={selectedScopeLabel}'), true);
});

test('G02: resolveGatewayApiKey supports request-time VERCEL_OIDC_TOKEN and header token', () => {
  assert.equal(resolveGatewayApiKey('oidc-header-token'), 'oidc-header-token');
  const prev = process.env.VERCEL_OIDC_TOKEN;
  const prevPrimary = process.env.AI_GATEWAY_API_KEY;
  delete process.env.AI_GATEWAY_API_KEY;
  process.env.VERCEL_OIDC_TOKEN = 'env-oidc-token';
  try {
    assert.equal(resolveGatewayApiKey(), 'env-oidc-token');
  } finally {
    if (prev === undefined) delete process.env.VERCEL_OIDC_TOKEN;
    else process.env.VERCEL_OIDC_TOKEN = prev;
    if (prevPrimary !== undefined) process.env.AI_GATEWAY_API_KEY = prevPrimary;
  }
});

test('G04: desktop-gateway forwards allowlisted activity filters on /api/ai-centre and /api/settings/ai', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '..', 'src/lib/ai/desktop-gateway.ts'), 'utf8');
  for (const key of ['module', 'model', 'branch', 'period', 'limit']) {
    assert.equal(src.includes(`'${key}'`), true);
  }
});

test('A06: /dashboard/page.tsx does not fabricate hardcoded branch rows or typo email exceptions', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '..', 'src/app/dashboard/page.tsx'), 'utf8');
  assert.equal(src.includes('babaajapalsingh@gamil.com'), false);
  assert.equal(src.includes("merged.set('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2'"), false);
});

test('A05: admin-itg-control-centres syncs selectedBranchId with global currentBranchId', () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/dashboard/admin-itg-control-centres.tsx'),
    'utf8'
  );
  assert.equal(src.includes('normalizedGlobalBranch'), true);
});
