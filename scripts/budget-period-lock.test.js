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
  fn(
    (id) => {
      if (id === './branch-unlock-key') {
        return {
          verifyBranchUnlockKey: async (_branchId, key) => ({ success: key === 'iadesgpc', isCustomKey: false }),
        };
      }
      return require(id);
    },
    mod,
    mod.exports,
    fullPath,
    path.dirname(fullPath)
  );
  return mod.exports;
}

const lockSvc = loadTsModule('src/lib/budget-period-lock.ts');

test('1. Admin can lock a budget by year or month and block branch edits', () => {
  let locks = {};
  locks = lockSvc.lockBudgetPeriod(locks, {
    branchId: 'BR-01',
    financialYear: '2026-27',
    month: '11',
    adminName: 'Admin',
  });

  assert.equal(lockSvc.isBudgetPeriodLocked(locks, 'BR-01', '2026-27', '11'), true);
  assert.equal(lockSvc.isBudgetPeriodLocked(locks, 'BR-01', '2026-27', '10'), false);

  locks = lockSvc.lockBudgetPeriod(locks, {
    branchId: 'BR-01',
    financialYear: '2026-27',
    month: 'ALL',
    adminName: 'Admin',
  });
  assert.equal(lockSvc.isBudgetPeriodLocked(locks, 'BR-01', '2026-27', '10'), true);
});

test('2. Unlocking a locked budget period requires a valid security key', async () => {
  let locks = lockSvc.lockBudgetPeriod({}, {
    branchId: 'BR-01',
    financialYear: '2026-27',
    month: 'ALL',
    adminName: 'Admin',
  });

  const bad = await lockSvc.unlockBudgetPeriodWithSecurityKey(locks, {
    branchId: 'BR-01',
    financialYear: '2026-27',
    month: 'ALL',
    securityKey: 'wrong-key',
    actorName: 'Branch',
  });
  assert.equal(bad.success, false);
  assert.equal(lockSvc.isBudgetPeriodLocked(bad.locks, 'BR-01', '2026-27', 'ALL'), true);

  const ok = await lockSvc.unlockBudgetPeriodWithSecurityKey(locks, {
    branchId: 'BR-01',
    financialYear: '2026-27',
    month: 'ALL',
    securityKey: 'iadesgpc',
    actorName: 'Admin',
  });
  assert.equal(ok.success, true);
  assert.equal(lockSvc.isBudgetPeriodLocked(ok.locks, 'BR-01', '2026-27', 'ALL'), false);
});
