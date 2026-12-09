const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function compile(file) {
  return ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
}

function load(cache = {}) {
  const integrity = { exports: {} };
  vm.runInNewContext(compile('src/lib/accounting/finance-integrity-v5.ts'), {
    module: integrity, exports: integrity.exports, require: () => ({}), Intl,
  });
  cache['finance-integrity-v5'] = integrity.exports;

  const mod = { exports: {} };
  vm.runInNewContext(compile('src/lib/accounting/fund-availability.ts'), {
    module: mod,
    exports: mod.exports,
    require: (id) => cache[id.replace('./', '')],
    Intl,
  });
  return mod.exports;
}

const { computeFundAvailability: compute, formatAvailability, FUND_AVAILABILITY_FORMULA } = load();

const full = {
  bankBalance: 1000000,
  cashInHand: 42800,
  pendingCommitments: 220000,
  salaryPayable: 350000,
  vendorPayable: 100000,
  otherLiabilities: 0,
  restrictedGrantBalance: 124500,
};

test('a full input gives the committed availability to the paisa', () => {
  const result = compute(full);
  assert.equal(result.ready, true);
  assert.equal(result.grossLiquid, 1042800);
  assert.equal(result.totalDeductions, 670000);
  assert.equal(result.restricted, 124500);
  assert.equal(result.available, 248300);
  assert.equal(result.missingInputs.length, 0);
  assert.equal(result.formula, FUND_AVAILABILITY_FORMULA);
});

test('a missing liability makes the answer unavailable, not smaller', () => {
  const result = compute({ ...full, salaryPayable: null });
  assert.equal(result.ready, false);
  assert.equal(result.available, null);
  assert.equal(result.missingInputs.join('|'), 'Salary payable');
  assert.ok(result.partialAvailable > 248300, 'supplied inputs alone overstate the balance');
  assert.ok(result.warnings.some((line) => line.startsWith('Unavailable')));
});

test('a zero input counts as supplied and stays zero', () => {
  const result = compute({ ...full, otherLiabilities: 0, restrictedGrantBalance: 0 });
  assert.equal(result.ready, true);
  assert.equal(result.restricted, 0);
  assert.equal(result.available, 372800);
});

test('a missing bank balance leaves the gross figure unknown', () => {
  const result = compute({ ...full, bankBalance: null });
  assert.equal(result.grossLiquid, null);
  assert.equal(result.available, null);
  assert.equal(result.missingInputs.join('|'), 'Bank balance');
});

test('no input at all reports every input as missing', () => {
  const result = compute({
    bankBalance: null, cashInHand: null, pendingCommitments: null,
    salaryPayable: null, vendorPayable: null, otherLiabilities: null, restrictedGrantBalance: null,
  });
  assert.equal(result.ready, false);
  assert.equal(result.available, null);
  assert.equal(result.missingInputs.length, 7);
  assert.equal(result.partialAvailable, 0);
});

test('over-commitment is negative and warned about', () => {
  const result = compute({ ...full, pendingCommitments: 900000 });
  assert.equal(result.available, -431700);
  assert.ok(result.warnings.some((line) => line.includes('over-committed')));
});

test('restricted grant money above the liquid balance is warned about', () => {
  const result = compute({ ...full, bankBalance: 100000, restrictedGrantBalance: 500000 });
  assert.ok(result.warnings.some((line) => line.includes('Restricted grant money')));
});

test('rupee amounts are added in integer paise without drift', () => {
  const result = compute({ ...full, bankBalance: 100.1, cashInHand: 0.2, pendingCommitments: 0.1,
    salaryPayable: 0, vendorPayable: 0, otherLiabilities: 0, restrictedGrantBalance: 0 });
  assert.equal(result.available, 100.2);
});

test('each line keeps its own amount and supplied flag', () => {
  const result = compute({ ...full, vendorPayable: null });
  const vendor = result.lines.find((line) => line.id === 'vendorPayable');
  const bank = result.lines.find((line) => line.id === 'bankBalance');
  assert.equal(vendor.supplied, false);
  assert.equal(vendor.amount, null);
  assert.equal(vendor.kind, 'liability');
  assert.equal(bank.supplied, true);
  assert.equal(bank.amount, 1000000);
  assert.equal(bank.kind, 'asset');
});

test('an excluded input is left out of the figure and not reported as missing', () => {
  const result = compute(
    { ...full, otherLiabilities: null, restrictedGrantBalance: null },
    { exclude: ['otherLiabilities', 'restrictedGrantBalance'] },
  );
  assert.equal(result.ready, true);
  assert.equal(result.available, 372800);
  assert.equal(result.missingInputs.length, 0);
  assert.equal(result.excluded.join('|'), 'Other liabilities|Restricted grant balance');
});

test('an excluded asset is not added to the liquid balance', () => {
  const result = compute({ ...full }, { exclude: ['cashInHand'] });
  assert.equal(result.grossLiquid, 1000000);
  assert.equal(result.available, 205500);
  assert.equal(result.lines.find((line) => line.id === 'cashInHand').excluded, true);
});

test('text output shows unavailable instead of zero', () => {
  assert.equal(formatAvailability(null), 'Unavailable');
  assert.equal(formatAvailability(undefined), 'Unavailable');
  assert.ok(formatAvailability(248300).includes('2,48,300'));
});

test('the engine does no reads and holds no secrets', () => {
  const source = fs.readFileSync('src/lib/accounting/fund-availability.ts', 'utf8');
  assert.equal(/\bfetch\(|getAdminDb|process\.env/.test(source), false);
});
