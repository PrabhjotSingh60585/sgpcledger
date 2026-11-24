const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

console.log('🧪 Starting Salary Disbursement, Budget Utilization & Accounts Integration Test Suite...\n');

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
  computeBudgetVsActual,
  computeIncomeAndExpenditureStatement,
  summarizeExpenditureSources,
} = require('../src/lib/financial-integration.ts');

const sampleFiscalBudget = [
  {
    id: 'budget-sch-01',
    budgetHeadId: 'SGPC-SCH-01',
    budgetHeadName: 'Staff Salaries & Payroll',
    allocatedAmount: 1000000,
    revisedAmount: 1000000,
    fiscalYear: '2026-2027',
    warningThresholdPercent: 80,
  },
];

// --- TEST 1: SUBMITTED SALARY PRODUCES ₹0 IN EXPENDITURE & ZERO BUDGET COMMITMENT ---
console.log('Testing Rule 1: Submitted / Draft / Review salaries produce ₹0 in expenditure & accounts...');
{
  const submittedSalaries = [
    {
      id: 'sal-sub-001',
      employeeId: 'emp-01',
      status: 'submitted',
      month: 4,
      year: 2026,
      netSalary: 45000,
      grossSalary: 50000,
    },
    {
      id: 'sal-draft-002',
      employeeId: 'emp-02',
      status: 'draft',
      month: 4,
      year: 2026,
      netSalary: 35000,
      grossSalary: 40000,
    },
    {
      id: 'sal-review-003',
      employeeId: 'emp-03',
      status: 'review',
      month: 4,
      year: 2026,
      netSalary: 30000,
      grossSalary: 35000,
    },
  ];

  const ledger = buildIntegratedFinancialLedger({
    salaries: submittedSalaries,
    fiscalBudgets: sampleFiscalBudget,
  });

  const salaryExpenditures = ledger.expenditureTransactions.filter(t => t.source === 'salary');
  assert.strictEqual(salaryExpenditures.length, 0, 'Submitted/draft/review salaries must not be in expenditureTransactions');
  assert.strictEqual(ledger.budgetUtilizationTransactions.length, 0, 'Submitted salaries must not utilize budget');

  const sources = summarizeExpenditureSources(ledger.expenditureTransactions);
  assert.strictEqual(sources.Payroll, 0, 'Payroll in summarizeExpenditureSources must be 0 for submitted salaries');

  const statement = computeIncomeAndExpenditureStatement(ledger.allTransactions, '2026-2027');
  assert.strictEqual(statement.totalExpenditure, 0, 'Total expenditure in I&E must be 0 for submitted salaries');

  console.log('  ✔ Rule 1 Passed: Submitted/draft/review salaries have 0 impact on expenditure and budget.\n');
}

// --- TEST 2: APPROVED SALARY UTILIZES BUDGET BUT DOES NOT POST AMOUNT-BASED CASH EXPENDITURE ---
console.log('Testing Rule 2: Approved salary utilizes budget, but is NOT the source of truth for cash account entry until disbursed...');
{
  const approvedSalaries = [
    {
      id: 'sal-app-001',
      employeeId: 'emp-01',
      status: 'approved',
      month: 4,
      year: 2026,
      netSalary: 60000,
      grossSalary: 70000,
    },
  ];

  const ledger = buildIntegratedFinancialLedger({
    salaries: approvedSalaries,
    fiscalBudgets: sampleFiscalBudget,
  });

  // Approved salary is NOT yet disbursed, so it must NOT create a cash outflow in expenditureTransactions
  const cashExpenditures = ledger.expenditureTransactions.filter(t => t.source === 'salary');
  assert.strictEqual(cashExpenditures.length, 0, 'Approved salary must NOT appear in cash expenditureTransactions');

  // But approved salary MUST be in budgetUtilizationTransactions to utilize the budget!
  assert.strictEqual(ledger.budgetUtilizationTransactions.length, 1, 'Approved salary must be in budgetUtilizationTransactions');
  assert.strictEqual(ledger.budgetUtilizationTransactions[0].amount, 60000, 'Approved salary amount in budget utilization must match netSalary');
  assert.strictEqual(ledger.budgetUtilizationTransactions[0].isBudgetCommitmentOnly, true, 'Approved salary must be marked isBudgetCommitmentOnly');

  // Verify computeBudgetVsActual using budgetUtilizationTransactions
  const bva = computeBudgetVsActual(sampleFiscalBudget, ledger.budgetUtilizationTransactions, '2026-2027');
  assert.strictEqual(bva.length, 1, 'Should find 1 budget head');
  assert.strictEqual(bva[0].actualAmount, 60000, 'Budget head SGPC-SCH-01 actual amount must reflect ₹60,000 approved salary utilization');
  assert.strictEqual(bva[0].remainingAmount, 940000, 'Remaining budget must be ₹9,40,000 (10,00,000 - 60,000)');

  // Verify Income & Expenditure cash outflow excludes budget commitment only
  const statement = computeIncomeAndExpenditureStatement(ledger.allTransactions, '2026-2027');
  assert.strictEqual(statement.totalExpenditure, 0, 'I&E cash expenditure must remain 0 since salary is not yet disbursed');

  console.log('  ✔ Rule 2 Passed: Approved salary correctly utilizes budget (₹60,000) while cash outflow remains ₹0.\n');
}

// --- TEST 3: DISBURSED SALARY POSTS DISBURSEMENT JOURNAL & ENTERS EXPENDITURE LEDGER ---
console.log('Testing Rule 3: Disbursed salary posts payment entry to expenditure ledger and utilizes budget...');
{
  const disbursedSalaries = [
    {
      id: 'sal-disb-001',
      employeeId: 'emp-01',
      status: 'disbursed',
      month: 4,
      year: 2026,
      netSalary: 60000,
      grossSalary: 70000,
    },
  ];

  const ledger = buildIntegratedFinancialLedger({
    salaries: disbursedSalaries,
    fiscalBudgets: sampleFiscalBudget,
  });

  // Disbursed salary MUST appear in expenditureTransactions
  const cashExpenditures = ledger.expenditureTransactions.filter(t => t.source === 'salary');
  assert.strictEqual(cashExpenditures.length, 1, 'Disbursed salary must appear in expenditureTransactions');
  assert.strictEqual(cashExpenditures[0].amount, 60000, 'Disbursed salary amount must be ₹60,000');
  assert.strictEqual(cashExpenditures[0].isBudgetCommitmentOnly, false, 'Disbursed salary isBudgetCommitmentOnly must be false');

  // And in budget utilization
  assert.strictEqual(ledger.budgetUtilizationTransactions.length, 1, 'Disbursed salary must also be in budgetUtilizationTransactions');

  // Check Payroll summary
  const sources = summarizeExpenditureSources(ledger.expenditureTransactions);
  assert.strictEqual(sources.Payroll, 60000, 'Payroll summary must be ₹60,000 for disbursed salary');

  // Check I&E statement
  const statement = computeIncomeAndExpenditureStatement(ledger.allTransactions, '2026-2027');
  assert.strictEqual(statement.totalExpenditure, 60000, 'I&E cash expenditure must be ₹60,000 for disbursed salary');

  // Check Budget vs Actual
  const bva = computeBudgetVsActual(sampleFiscalBudget, ledger.budgetUtilizationTransactions, '2026-2027');
  assert.strictEqual(bva[0].actualAmount, 60000, 'Budget vs Actual actual amount must be ₹60,000');

  console.log('  ✔ Rule 3 Passed: Disbursed salary successfully posts payment entry to expenditure ledger and budget.\n');
}

// --- TEST 4: SUBMITTED / PENDING ADVANCES AND EXPENSES DO NOT TOUCH EXPENDITURE ---
console.log('Testing Rule 4: Submitted / Pending advances and expenses produce ₹0 expenditure...');
{
  const pendingAdvances = [
    {
      id: 'adv-pend-01',
      status: 'Pending',
      amount: 25000,
      purpose: 'Lab Supplies Advance',
    },
    {
      id: 'adv-sub-02',
      status: 'Submitted',
      amount: 15000,
      purpose: 'Annual Day Advance',
    },
    {
      id: 'adv-sum-03',
      status: 'IN_SUMMARY',
      amount: 50000,
      purpose: 'Bus Repairs Advance',
    },
  ];

  const pendingExpenses = [
    {
      id: 'exp-sub-01',
      status: 'Submitted',
      amount: 12000,
      description: 'Sports equipment bill',
    },
    {
      id: 'exp-pend-02',
      status: 'Pending',
      amount: 8000,
      description: 'Library books invoice',
    },
  ];

  const ledger = buildIntegratedFinancialLedger({
    advances: pendingAdvances,
    expenses: pendingExpenses,
    fiscalBudgets: sampleFiscalBudget,
  });

  assert.strictEqual(ledger.expenditureTransactions.length, 0, 'No pending/submitted advances or expenses in expenditureTransactions');
  assert.strictEqual(ledger.allTransactions.length, 0, 'No pending/submitted advances or expenses in allTransactions');

  const sources = summarizeExpenditureSources(ledger.expenditureTransactions);
  assert.strictEqual(sources.Advances, 0, 'Advances expenditure must be 0');
  assert.strictEqual(sources['Direct Expense Ledger'], 0, 'Direct Expense Ledger must be 0');

  console.log('  ✔ Rule 4 Passed: Pending / submitted advances and bills produce ₹0 in accounts.\n');
}

// --- TEST 5: APPROVED BILLS AND DISBURSED ADVANCES ARE PROPERLY RECORDED ---
console.log('Testing Rule 5: Approved/Paid bills and Approved/Disbursed advances are properly recorded...');
{
  const approvedAdvances = [
    {
      id: 'adv-app-01',
      status: 'Approved',
      amount: 20000,
      adjustedAmount: 0,
      purpose: 'Science Fair Advance',
    },
  ];

  const approvedExpenses = [
    {
      id: 'exp-app-01',
      status: 'Approved',
      billStatus: 'Passed Bill',
      amount: 15000,
      description: 'Classroom Projector Repair',
    },
  ];

  const ledger = buildIntegratedFinancialLedger({
    advances: approvedAdvances,
    expenses: approvedExpenses,
    fiscalBudgets: sampleFiscalBudget,
  });

  assert.strictEqual(ledger.expenditureTransactions.length, 2, 'Should record 2 approved expenditure transactions');
  const sources = summarizeExpenditureSources(ledger.expenditureTransactions);
  assert.strictEqual(sources.Advances, 20000, 'Advances expenditure must be ₹20,000');
  assert.strictEqual(sources['Direct Expense Ledger'], 15000, 'Direct Expense Ledger must be ₹15,000');

  console.log('  ✔ Rule 5 Passed: Approved bills and advances correctly populate expenditure ledger.\n');
}

console.log('✨ All 5 Salary Disbursement & Budget Accounting Tests PASSED successfully!\n');
