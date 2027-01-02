const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('POST /api/setup is fail-closed, token-protected, and refuses password overwrites', () => {
  const src = read('src/app/api/setup/route.ts');
  assert.match(src, /timingSafeEqual/);
  assert.match(src, /process\.env\.INITIAL_SETUP_TOKEN/);
  assert.match(src, /req\.headers\.get\('x-setup-token'\)/);
  assert.match(src, /existingSuperAdmins\.empty/);
  assert.match(src, /Existing passwords cannot be overwritten via setup/);
  assert.doesNotMatch(src, /auth\.updateUser\(/);
  assert.match(src, /INITIAL_SETUP_ACCOUNT_CREATED/);

  const page = read('src/app/setup/page.tsx');
  assert.match(page, /'x-setup-token': setupToken\.trim\(\)/);
});

test('POST /api/banking/sync enforces authentication and branch isolation across route and callers', () => {
  const route = read('src/app/api/banking/sync/route.ts');
  assert.match(route, /getAdminRequestContext\(req\)/);
  assert.match(route, /status: 401/);
  assert.match(route, /status: 403/);
  assert.match(route, /not authorized to sync bank accounts for another institution/);

  for (const caller of [
    'src/app/dashboard/bank-statement/page.tsx',
    'src/app/dashboard/my-bank-details/page.tsx',
  ]) {
    const src = read(caller);
    assert.match(src, /Authorization: `Bearer \$\{token\}`/);
  }
});

test('POST /api/banking/dynamic-qr bounds amount and verifies student branch scope', () => {
  const route = read('src/app/api/banking/dynamic-qr/route.ts');
  assert.match(route, /parsedAmount > 500000/);
  assert.match(route, /Student record does not belong to the requested branch/);
});

test('GET /api/v1/admin/upi-accounts requires authenticated admin context', () => {
  const route = read('src/app/api/v1/admin/upi-accounts/route.ts');
  assert.match(route, /getAdminRequestContext\(request\)/);
  assert.match(route, /status: 401/);
});

test('realtime-fkweb uses const errorDetails (ESLint zero-error baseline)', () => {
  const route = read('src/app/api/biometric/realtime-fkweb/route.ts');
  assert.match(route, /const errorDetails: string \| null =/);
  assert.doesNotMatch(route, /let errorDetails: string \| null =/);
});
