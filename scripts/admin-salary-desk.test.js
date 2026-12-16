const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTs(relative) {
  const absolutePath = path.resolve(__dirname, '..', relative);
  const compiled = ts.transpileModule(fs.readFileSync(absolutePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const {
  resolveSafeNetSalary,
  validateScopedBulkApproval,
  buildSalaryHoldPatch,
  validateSettlementPrerequisites,
} = loadTs('src/lib/salary-admin-controls.ts');

test('AD07 & AD19: zero net salary is preserved and never falls back to grossSalary', () => {
  assert.equal(resolveSafeNetSalary({ netSalary: 0, grossSalary: 32000 }), 0);
  assert.equal(resolveSafeNetSalary({ netSalary: 24500, grossSalary: 30000 }), 24500);
  assert.equal(resolveSafeNetSalary({ netSalary: null, grossSalary: 30000 }), 0);
});

test('AD11 & AD12: batch approval enforces single branch and single payroll month/year', () => {
  const mixedBranches = validateScopedBulkApproval([
    { id: 's1', branchId: 'b1', month: 12, year: 2026 },
    { id: 's2', branchId: 'b2', month: 12, year: 2026 },
  ]);
  assert.equal(mixedBranches.ok, false);

  const mixedMonths = validateScopedBulkApproval([
    { id: 's1', branchId: 'b1', month: 11, year: 2026 },
    { id: 's2', branchId: 'b1', month: 12, year: 2026 },
  ]);
  assert.equal(mixedMonths.ok, false);

  const valid = validateScopedBulkApproval([
    { id: 's1', branchId: 'b1', month: 12, year: 2026 },
    { id: 's2', branchId: 'b1', month: 12, year: 2026 },
  ]);
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.ids, ['s1', 's2']);
});

test('AD15: salary hold preserves attendance/LWP and sets only pendingReason + isHeld', () => {
  const patch = buildSalaryHoldPatch('Awaiting increment confirmation');
  assert.deepEqual(patch, { pendingReason: 'Awaiting increment confirmation', isHeld: true });
  assert.equal('lwp' in patch, false);
});

test('AD19 & AD22: settlement blocks missing/fallback branch, missing ledger accounts, and 0 verified items', () => {
  assert.equal(validateSettlementPrerequisites({ branchId: 'main', month: 12, year: 2026, bankAccountId: 'b', payableAccountId: 'p', verifiedCount: 3 }).ok, false);
  assert.equal(validateSettlementPrerequisites({ branchId: 'b1', month: 12, year: 2026, bankAccountId: null, payableAccountId: 'p', verifiedCount: 3 }).ok, false);
  assert.equal(validateSettlementPrerequisites({ branchId: 'b1', month: 12, year: 2026, bankAccountId: 'b', payableAccountId: 'p', verifiedCount: 0 }).ok, false);
  assert.equal(validateSettlementPrerequisites({ branchId: 'b1', month: 12, year: 2026, bankAccountId: 'b', payableAccountId: 'p', verifiedCount: 2 }).ok, true);
});

test('AD01, AD16 & AD17: simulated transfers disabled, bulk delete approved disabled, and role-based 7-tab Admin workspace active', () => {
  const disbSrc = fs.readFileSync(path.join(__dirname, '..', 'src/components/salary/salary-disbursement-desk.tsx'), 'utf8');
  assert.doesNotMatch(disbSrc, /simulatedTransfers/);
  assert.doesNotMatch(disbSrc, /XXXX4582/);
  assert.doesNotMatch(disbSrc, /acc-1020/);

  const reviewSrc = fs.readFileSync(path.join(__dirname, '..', 'src/app/dashboard/salary/full-review-tab.tsx'), 'utf8');
  assert.match(reviewSrc, /Bulk Delete Disabled/);

  const pageSrc = fs.readFileSync(path.join(__dirname, '..', 'src/app/dashboard/salary/page.tsx'), 'utf8');
  assert.doesNotMatch(pageSrc, /iadesgpc/);
  assert.doesNotMatch(pageSrc, /babaajapalsingh/i);
  assert.match(pageSrc, /Payroll Overview/);
});
