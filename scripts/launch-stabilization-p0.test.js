const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(ROOT, 'src', request.slice(2));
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

const { PermissionResolver } = require(path.join(ROOT, 'src/lib/permission-resolver.ts'));
const { hasWorkflowPermission, isActionAllowedByApprovalPath } = require(path.join(ROOT, 'src/lib/workflow-role-matrix.ts'));

test('P0-013 & P1-015: Setup bootstrap API and mock/QA pages are gated and blocked in middleware', () => {
  const setupSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/setup/route.ts'), 'utf8');
  const mwSrc = fs.readFileSync(path.join(ROOT, 'src/middleware.ts'), 'utf8');
  const mockSrc = fs.readFileSync(path.join(ROOT, 'src/app/google-sign-in-mock/page.tsx'), 'utf8');
  const qaSrc = fs.readFileSync(path.join(ROOT, 'src/app/__excel_qa/page.tsx'), 'utf8');

  assert.ok(setupSrc.includes('ALLOW_BOOTSTRAP_SETUP'));
  assert.ok(setupSrc.includes('timingSafeEqual'));
  assert.ok(setupSrc.includes('Bootstrap setup already completed'));
  assert.ok(mwSrc.includes("'/api/setup/:path*'"));
  assert.ok(mwSrc.includes("'/google-sign-in-mock/:path*'"));
  assert.ok(mwSrc.includes("'/__excel_qa/:path*'"));
  assert.ok(mockSrc.includes("process.env.NODE_ENV === 'production'"));
  assert.ok(qaSrc.includes("process.env.NODE_ENV === 'production'"));
});

test('P0-006 & P0-003: api-auth.ts fails closed without profile/role and enforces 2FA in getRequestPrincipal', () => {
  const authSrc = fs.readFileSync(path.join(ROOT, 'src/lib/api-auth.ts'), 'utf8');
  assert.ok(!authSrc.includes("isDesignatedBranch ? 'branch' : 'admin'"), 'Must never default unknown principal to admin');
  assert.ok(authSrc.includes("if (!rawRole) return null;"));
  assert.ok(authSrc.includes("if (!storedProfile && !isSuperAdminEmail && !isAdminEmail && !isDesignatedBranch && !decodedToken.role)"));

  const twoFactorMatches = authSrc.match(/if \(profile\.twoFactorEnabled\)/g) || [];
  assert.equal(twoFactorMatches.length, 2, 'Both getAdminRequestContext and getRequestPrincipal must enforce 2FA');
});

test('P0-004: PermissionResolver ignores designation spoofing and storage.rules enforces 2FA + branch scope', () => {
  const spoofedStaff = {
    uid: 'staff-1',
    role: 'user',
    designation: 'INTERNAL AUDITOR',
    status: 'active',
  };
  assert.equal(PermissionResolver.can(spoofedStaff, 'salary', 'approve'), false);

  const suspendedAuditor = {
    uid: 'aud-1',
    role: 'auditor',
    status: 'suspended',
  };
  assert.equal(PermissionResolver.can(suspendedAuditor, 'salary', 'read'), false);

  const principalOnDevSlide = {
    uid: 'prin-1',
    role: 'principal',
    status: 'active',
  };
  assert.equal(PermissionResolver.can(principalOnDevSlide, 'desktop-releases', 'read'), false);

  const storageRules = fs.readFileSync(path.join(ROOT, 'storage.rules'), 'utf8');
  assert.ok(storageRules.includes('hasCompletedTwoFactor()'));
  assert.ok(storageRules.includes('hasScopedCentralBranchAccess(branchId)'));
});

test('P0-007: workflow-role-matrix fails closed on unknown roles and missing matrix/rules', () => {
  assert.equal(hasWorkflowPermission({ rules: {} }, 'salary', 'create', 'unknown_alien_role'), false);
  assert.equal(hasWorkflowPermission({ rules: {} }, 'salary', 'create', 'branch'), false);
  assert.equal(isActionAllowedByApprovalPath(undefined, 'approve', 'admin'), false);
  assert.equal(isActionAllowedByApprovalPath({ requireAdminApproval: false } , 'approve', 'assistant_director'), false);
});

test('P0-014, P1-011 & P0-016: audit-gate fails closed, BrowserWindows sandboxed, biometric config free of hardcoded secret', () => {
  const gateSrc = fs.readFileSync(path.join(ROOT, 'scripts/audit-gate.js'), 'utf8');
  assert.ok(gateSrc.includes('Failing closed (P0-014)'));
  assert.ok(!gateSrc.includes("process.env.STRICT_AUDIT === 'true' &&"));

  const mainSrc = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
  assert.ok(!mainSrc.includes('sandbox: false'), 'All BrowserWindows must enforce sandbox: true');

  const rootBio = fs.readFileSync(path.join(ROOT, 'biometric.config.json'), 'utf8');
  const androidBio = fs.readFileSync(path.join(ROOT, 'android/app/src/main/assets/public/biometric.config.json'), 'utf8');
  assert.ok(!rootBio.includes('SGPC_LOCAL_BIO_SECRET_2025'));
  assert.ok(!androidBio.includes('SGPC_LOCAL_BIO_SECRET_2025'));

  const nextConfig = fs.readFileSync(path.join(ROOT, 'next.config.ts'), 'utf8');
  assert.ok(nextConfig.includes('ignoreBuildErrors: false'));
});

test('Batch 2 API Auth Hardening: Previously unguarded admin, SMTP, dispatch, D1, banking, and observer endpoints require verified tokens', () => {
  const mustRequireAuth = [
    'src/app/api/super-admin/database/route.ts',
    'src/app/api/super-admin/workflow-smtp/route.ts',
    'src/app/api/settings/smtp/route.ts',
    'src/app/api/email/dispatch/route.ts',
    'src/app/api/communication/notify/route.ts',
    'src/app/api/accounting/d1-sync/route.ts',
    'src/app/api/banking/sync/route.ts',
    'src/app/api/v1/admin/observers/route.ts',
    'src/app/api/v1/admin/upi-accounts/route.ts',
  ];

  for (const rel of mustRequireAuth) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(
      src.includes('getAdminRequestContext') || src.includes('getRequestPrincipal'),
      `${rel} must enforce verified Firebase token authentication`
    );
  }

  const dbSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/super-admin/database/route.ts'), 'utf8');
  assert.ok(!dbSrc.includes("searchParams.get('requesterRole')"), 'Must never trust query-param requesterRole');

  const qrSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/banking/dynamic-qr/route.ts'), 'utf8');
  const v1PaySrc = fs.readFileSync(path.join(ROOT, 'src/app/api/v1/payments/route.ts'), 'utf8');
  assert.ok(qrSrc.includes('validatePublicFeePayment'), 'dynamic-qr must validate student fee amount server-side');
  assert.ok(v1PaySrc.includes('validatePublicFeePayment'), 'v1/payments must validate student fee amount server-side');
});
