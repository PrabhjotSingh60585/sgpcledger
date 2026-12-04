const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const helperPath = path.resolve(__dirname, '../src/lib/daily-closing-source-scope.ts');
const compiled = ts.transpileModule(fs.readFileSync(helperPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const helperModule = new Module(helperPath, module);
helperModule.filename = helperPath;
helperModule.paths = Module._nodeModulePaths(path.dirname(helperPath));
helperModule._compile(compiled, helperPath);

const {
  selectDailyClosingAdvances,
  selectDailyClosingCashBookReceipts,
  selectDailyClosingExpenses,
} = helperModule.exports;

const dateKey = (value) => String(value || '').slice(0, 10);
const branchMatch = (row, keys) => Boolean(row.branchId && keys.has(row.branchId.toLowerCase()));
const isCash = (mode) => String(mode || '').trim().toLowerCase() === 'cash';

test('daily closing expense and advance totals only include approved rows for the selected branch and date', () => {
  const branchScope = new Set(['branch-a']);
  const rows = [
    { id: 'own', date: '2026-12-04', branchId: 'branch-a', status: 'Approved' },
    { id: 'other-branch', date: '2026-12-04', branchId: 'branch-b', status: 'Approved' },
    { id: 'missing-branch', date: '2026-12-04', status: 'Approved' },
    { id: 'pending', date: '2026-12-04', branchId: 'branch-a', status: 'Pending' },
    { id: 'other-date', date: '2026-12-03', branchId: 'branch-a', status: 'Approved' },
  ];

  assert.deepEqual(
    selectDailyClosingExpenses(rows, branchScope, '2026-12-04', dateKey, branchMatch).map((row) => row.id),
    ['own'],
  );
  assert.deepEqual(
    selectDailyClosingAdvances(rows, branchScope, '2026-12-04', dateKey, branchMatch).map((row) => row.id),
    ['own'],
  );
  assert.deepEqual(
    selectDailyClosingExpenses(rows, 'all', '2026-12-04', dateKey, branchMatch).map((row) => row.id),
    ['own', 'other-branch'],
  );
});

test('cash book daily receipts use current fields and exclude bank, cancelled, and cross-branch entries', () => {
  const branchScope = new Set(['branch-a']);
  const rows = [
    { id: 'current-cash', entryDate: '2026-12-04', entryType: 'Receipt', paymentMode: 'Cash', amount: 100, branchId: 'branch-a' },
    { id: 'legacy-cash', date: '2026-12-04', type: 'credit', mode: 'Cash', amount: 25, branchId: 'branch-a' },
    { id: 'bank-mode', entryDate: '2026-12-04', entryType: 'Receipt', paymentMode: 'Bank', amount: 1000, branchId: 'branch-a' },
    { id: 'bank-import', entryDate: '2026-12-04', entryType: 'Receipt', amount: 2000, branchId: 'branch-a', internalReference: 'BANK-IMPORT:UTR-1' },
    { id: 'other-branch', entryDate: '2026-12-04', entryType: 'Receipt', paymentMode: 'Cash', amount: 300, branchId: 'branch-b' },
    { id: 'cancelled', entryDate: '2026-12-04', entryType: 'Receipt', paymentMode: 'Cash', amount: 400, branchId: 'branch-a', status: 'Cancelled' },
  ];

  assert.deepEqual(
    selectDailyClosingCashBookReceipts(rows, branchScope, '2026-12-04', dateKey, branchMatch, isCash).map((row) => row.id),
    ['current-cash', 'legacy-cash'],
  );
});

test('daily operations monitor uses the same approved, branch-scoped expense selector as daily closing', () => {
  const monitor = fs.readFileSync(path.resolve(__dirname, '../src/components/dashboard/branch-daily-operations-monitor.tsx'), 'utf8');
  assert.match(monitor, /selectDailyClosingExpenses\(\s*expenses \|\| \[\], branchKeys, todayStr, normalizeReceiptDateKey, matchesBranchKeys,/);
  assert.match(monitor, /Approved Expenditure/);
  assert.match(monitor, /Approved cash-mode expenses/);
  assert.match(monitor, /Cash Flow Preview/);
  assert.match(monitor, /disbursement is not confirmed/);
  assert.doesNotMatch(monitor, /Total Outflow|Cash Paid:|Today's Cash Surplus/);
});
