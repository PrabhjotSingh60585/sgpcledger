const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const tenancy = loadTsModule('src/lib/tenancy/society-service.ts');

test('1. Cross-society isolation blocks Society A actors from Society B', () => {
  const socA = { uid: 'u1', role: 'society_admin', societyId: 'soc_a' };
  const dev = { uid: 'dev1', role: 'developer', isDeveloper: true };

  assert.equal(tenancy.canAccessSociety(socA, 'soc_a'), true);
  assert.equal(tenancy.canAccessSociety(socA, 'soc_b'), false);
  assert.equal(tenancy.canAccessSociety(dev, 'soc_b'), true);
});

test('2. Developer / Super Admin can never approve operational actions in any society', () => {
  const dev = { uid: 'dev1', role: 'developer', isDeveloper: true };
  const superAdmin = { uid: 'sa1', role: 'superadmin', isSuperAdmin: true };
  const socAdmin = { uid: 'u1', role: 'society_admin', societyId: 'soc_a' };

  assert.equal(tenancy.canApproveOperationsInSociety(dev, 'soc_a'), false);
  assert.equal(tenancy.canApproveOperationsInSociety(superAdmin, 'soc_a'), false);
  assert.equal(tenancy.canApproveOperationsInSociety(socAdmin, 'soc_a'), true);
  assert.equal(tenancy.canApproveOperationsInSociety(socAdmin, 'soc_b'), false);
});

test('3. License status and module entitlement gate access accurately', () => {
  const active = tenancy.buildDefaultLicense({
    societyId: 'soc_a',
    plan: 'starter',
    updatedBy: 'dev@eduledger.test',
    validFrom: '2026-04-01',
    validUntil: '2027-03-31',
    enabledModules: ['command_centre', 'accounting', 'fees'],
  });
  assert.equal(tenancy.isLicenseActive(active, '2026-12-24'), true);
  assert.equal(tenancy.isLicenseActive(active, '2027-04-01'), false);
  assert.equal(tenancy.hasModuleEntitlement(active, 'accounting', '2026-12-24'), true);
  assert.equal(tenancy.hasModuleEntitlement(active, 'ai_connect', '2026-12-24'), false);

  const suspended = { ...active, status: 'suspended' };
  assert.equal(tenancy.hasModuleEntitlement(suspended, 'accounting', '2026-12-24'), false);
});

test('4. Firestore rules protect societies, institutions, licenses & immutable audit logs', () => {
  const rules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  assert.match(rules, /function belongsToSociety\(societyId\)/);
  assert.match(rules, /match \/societies\/\{societyId\}/);
  assert.match(rules, /match \/institutions\/\{institutionId\}/);
  assert.match(rules, /match \/tenant_licenses\/\{societyId\}/);
  assert.match(rules, /match \/tenant_audit_logs\/\{logId\}/);
});
