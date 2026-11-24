const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

console.log('🧪 Starting Advance & Salary Deletion Accounts Management Sync Test Suite...\n');

// Mock localStorage and window if not present
if (typeof global.window === 'undefined') {
  const store = new Map();
  global.window = {
    dispatchEvent: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  global.localStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

// Module resolver hook for TypeScript files
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target)) return target;
  }
  if (request.startsWith('.')) {
    const dir = parent ? path.dirname(parent.filename) : __dirname;
    const target = path.resolve(dir, request);
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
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
require.extensions['.tsx'] = require.extensions['.ts'];

const {
  buildIntegratedFinancialLedger,
  summarizeExpenditureSources,
} = require('../src/lib/financial-integration.ts');

// --- Test 1: Opening balance advances (e.g. ₹45,27,839) must never appear in Expenditure by source -> Advances ---
console.log('Testing Rule 1: Opening balance advances (Bank Opening Balance) excluded from Expenditure...');
const openingBalanceAdvances = [
  {
    id: 'adv-open-1',
    type: 'manual_credit',
    requestId: 'open_1732420000000',
    budget: 'Opening Balance',
    description: 'Bank Opening Balance',
    amount: 4527839,
    approvedAmount: 4527839,
    adjustedAmount: 0,
    status: 'Approved',
    branchId: 'babaajapalsingh@gmail.com',
    userId: 'babaajapalsingh@gmail.com',
    date: '2026-04-01',
  },
  {
    id: 'adv-manual-2',
    type: 'manual_credit',
    requestId: 'manual_1732420000000',
    budget: 'Capital Fund',
    description: 'Opening Balance / Credit',
    amount: 500000,
    approvedAmount: 500000,
    adjustedAmount: 0,
    status: 'Approved',
    branchId: 'babaajapalsingh@gmail.com',
    userId: 'babaajapalsingh@gmail.com',
    date: '2026-04-01',
  },
];

const ledgerWithOpening = buildIntegratedFinancialLedger({
  advances: openingBalanceAdvances,
  salaries: [],
  expenses: [],
  bills: [],
  purchaseOrders: [],
  dayBookEntries: [],
  branchId: null,
});

const expSourcesWithOpening = summarizeExpenditureSources(ledgerWithOpening.expenditureTransactions);
assert.strictEqual(
  expSourcesWithOpening.Advances,
  0,
  'Opening balance advances (₹45,27,839) must NOT be counted as Advance Expenditure!'
);
const totalExpWithOpening = Object.values(expSourcesWithOpening).reduce((sum, a) => sum + a, 0);
assert.strictEqual(
  totalExpWithOpening,
  0,
  'Total expenditure must be 0 when only opening balance advances exist.'
);
console.log('✔ Test 1 Passed: Opening balance advances strictly excluded from operational expenditure.\n');

// --- Test 2: Unapproved / Pending / In-Summary advances must not be treated as disbursed expenditure ---
console.log('Testing Rule 2: Pending/In-Summary advances excluded until formally approved & disbursed...');
const pendingAdvances = [
  {
    id: 'adv-pending-1',
    requestId: 'REQ-101',
    budget: 'School Maintenance',
    purpose: 'Repair Advance',
    amount: 75000,
    adjustedAmount: 0,
    status: 'Pending',
    branchId: 'school',
    date: '2026-05-10',
  },
  {
    id: 'adv-summary-2',
    requestId: 'REQ-102',
    budget: 'Sports',
    purpose: 'Tournament Advance',
    amount: 30000,
    adjustedAmount: 0,
    status: 'IN_SUMMARY',
    branchId: 'school',
    date: '2026-05-12',
  },
];

const ledgerWithPending = buildIntegratedFinancialLedger({
  advances: pendingAdvances,
  salaries: [],
  expenses: [],
  dayBookEntries: [],
  branchId: 'school',
});

const expSourcesPending = summarizeExpenditureSources(ledgerWithPending.expenditureTransactions);
assert.strictEqual(expSourcesPending.Advances, 0, 'Pending/IN_SUMMARY advances must NOT be counted as expenditure');
console.log('✔ Test 2 Passed: Pending/IN_SUMMARY advances excluded from expenditure.\n');

// --- Test 3: Deleted advance records (isDeleted: true or deleted: true) are omitted ---
console.log('Testing Rule 3: Deleted advances must be completely ignored...');
const softDeletedAdvances = [
  {
    id: 'adv-del-1',
    budget: 'Fuel',
    purpose: 'Generator Fuel',
    amount: 25000,
    adjustedAmount: 0,
    status: 'Approved',
    isDeleted: true,
    branchId: 'school',
    date: '2026-05-10',
  },
  {
    id: 'adv-del-2',
    budget: 'Stationery',
    purpose: 'Exam Sheets',
    amount: 15000,
    adjustedAmount: 0,
    status: 'Approved',
    deleted: true,
    branchId: 'school',
    date: '2026-05-10',
  },
];

const ledgerWithDeleted = buildIntegratedFinancialLedger({
  advances: softDeletedAdvances,
  salaries: [],
  expenses: [],
  dayBookEntries: [],
  branchId: 'school',
});

const expSourcesDeleted = summarizeExpenditureSources(ledgerWithDeleted.expenditureTransactions);
assert.strictEqual(expSourcesDeleted.Advances, 0, 'Deleted advances must be 0');
console.log('✔ Test 3 Passed: Soft-deleted advances completely ignored in ledger calculation.\n');

// --- Test 4: Real operational advance disbursement when approved ---
console.log('Testing Rule 4: Genuine approved operational advance creates correct disbursement...');
const validAdvance = [
  {
    id: 'adv-valid-1',
    budget: 'Samagam',
    purpose: 'Gurpurab Langar Preparation Advance',
    amount: 50000,
    adjustedAmount: 10000,
    status: 'Approved',
    branchId: 'school',
    date: '2026-05-15',
  },
];

const ledgerValid = buildIntegratedFinancialLedger({
  advances: validAdvance,
  salaries: [],
  expenses: [],
  dayBookEntries: [],
  branchId: 'school',
});

const expSourcesValid = summarizeExpenditureSources(ledgerValid.expenditureTransactions);
assert.strictEqual(expSourcesValid.Advances, 40000, 'Net outstanding advance (50000 - 10000 = 40000) must be reflected');
console.log('✔ Test 4 Passed: Net outstanding approved advance correctly calculated.\n');

// --- Test 5: Recreating User scenario: Deleted salary approved and deleted previous advances summary ---
console.log('Testing Rule 5: User scenario - After deleting approved salary and previous advances summary...');
// When approved salaries are deleted (empty salaries) and approved advances summaries are deleted (empty advances, with only opening balance left)
const userScenarioAdvances = [
  // User had an opening balance entry
  {
    id: 'opening-bal-bank',
    type: 'manual_credit',
    budget: 'Opening Balance',
    description: 'Bank Opening Balance',
    amount: 4527839,
    approvedAmount: 4527839,
    adjustedAmount: 0,
    status: 'Approved',
    branchId: 'main',
    date: '2026-04-01',
  },
];

const finalUserLedger = buildIntegratedFinancialLedger({
  advances: userScenarioAdvances,
  salaries: [], // Deleted
  expenses: [], // 0 direct expenses
  bills: [],
  purchaseOrders: [],
  dayBookEntries: [],
  branchId: 'main',
});

const finalSources = summarizeExpenditureSources(finalUserLedger.expenditureTransactions);
const totalExp = Object.values(finalSources).reduce((sum, a) => sum + a, 0);

assert.strictEqual(finalSources['Direct Expense Ledger'], 0);
assert.strictEqual(finalSources.Advances, 0, 'Advances expenditure must be strictly 0');
assert.strictEqual(finalSources.Payroll, 0, 'Payroll expenditure must be 0 after deleting approved salaries');
assert.strictEqual(totalExp, 0, 'Total Expenditure must be 0');

console.log('✔ Test 5 Passed: Total Expenditure and Advances correctly resolve to ₹0 after deletion.\n');

console.log('🎉 All Advance & Salary Deletion Accounts Management Sync tests passed successfully!');
