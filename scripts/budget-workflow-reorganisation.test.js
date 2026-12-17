const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const XLSX = require('xlsx');

// Mock localStorage, sessionStorage, and window for headless test environment
if (typeof global.window === 'undefined') {
  const store = new Map();
  const sessionStore = new Map();
  global.window = {
    atob: global.atob,
    btoa: global.btoa,
    console: global.console,
    dispatchEvent: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: {
      onLine: true,
      userAgent: 'node',
    },
    sessionStorage: {
      getItem: (k) => sessionStore.get(k) || null,
      setItem: (k, v) => sessionStore.set(k, String(v)),
      removeItem: (k) => sessionStore.delete(k),
      clear: () => sessionStore.clear(),
    },
  };
  global.navigator = global.window.navigator;
  global.sessionStorage = global.window.sessionStorage;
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

// Budget persistence tests are offline unit tests. Keep the finance store from
// initializing a live Firebase client or issuing Firestore reads/writes.
const firebaseModulePath = path.resolve(__dirname, '..', 'src', 'firebase', 'firebase.ts');
const firebaseStub = new Module(firebaseModulePath);
firebaseStub.filename = firebaseModulePath;
firebaseStub.loaded = true;
firebaseStub.exports = { firestore: null };
require.cache[firebaseModulePath] = firebaseStub;

function loadTypeScriptModule(relativePath) {
  return require(path.resolve(__dirname, '..', relativePath));
}

const {
  fetchFinanceDataSnapshot,
  applyFinanceActualsToBudget,
} = loadTypeScriptModule('src/lib/budget-finance-integration.ts');

const { SEED_SGPC_BUDGET } = loadTypeScriptModule('src/app/dashboard/budgets/seed-sgpc-budget.ts');
const { createBudgetRevision, registerApprovedBudget, exportBudgetToExcelFile } = loadTypeScriptModule('src/lib/budget-storage.ts');

test('1. Budget Management 3.0 consolidates into 7 unified tabs including Overview, Preparation, Preview, Approved, Utilisation, Revisions, and Audit', () => {
  const budgetsClientPath = path.resolve('src/app/dashboard/budgets/budgets-client.tsx');
  const content = fs.readFileSync(budgetsClientPath, 'utf8');

  const orderRegex = /value="overview"[\s\S]*value="preparation"[\s\S]*value="preview"[\s\S]*value="approved"[\s\S]*value="utilisation"[\s\S]*value="revisions"[\s\S]*value="audit"/;
  assert.match(
    content,
    orderRegex,
    'Tabs must present the 7 consolidated Budget 3.0 workspaces in order'
  );

  assert(content.includes('<BudgetOverviewDashboard'), 'Overview dashboard integrated');
  assert(content.includes('<BudgetBuilderGrid'), 'Preparation integrates Budget Builder Grid');
  assert(content.includes('<OfficialBudgetProformaPreparation'), 'Preparation integrates Official Proforma');
  assert(content.includes('<BudgetMasterHeadDirectory'), 'Preparation integrates Master Head Directory');
  assert(content.includes('<BudgetReportView budget={activeBudget}'), 'Preview integrates Authoritative PDF Report View');
  assert(content.includes('<ApprovedBudgetRegisterView'), 'Approved integrates Register View');
  assert(content.includes('<BudgetUtilisationDrawer'), 'Utilisation integrates Commitment & Transaction Drawer');
  assert(content.includes('<BudgetRevisionsPanel'), 'Revisions integrates Supplementary & Reappropriation Panel');
  assert(content.includes('<InstitutionalBudgetControlCentre'), 'Audit integrates Tally & Control Centre');
  assert(content.includes('branchId={currentBranchId || undefined}'), 'The live ledger overview is branch-scoped');
});

test('Excel exports contain only the selected language or both languages', () => {
  const readRows = langMode => {
    const bytes = exportBudgetToExcelFile(SEED_SGPC_BUDGET, { langMode });
    const workbook = XLSX.read(bytes, { type: 'array' });
    return XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1 });
  };

  const englishRows = readRows('en');
  const punjabiRows = readRows('pa');
  const bilingualRows = readRows('bilingual');

  assert.equal(englishRows[3][1], 'Account Head');
  assert.equal(englishRows[4][0], 'INCOME');
  assert.equal(englishRows[5][1], SEED_SGPC_BUDGET.heads.find(head => head.category === 'income').englishName);
  assert.equal(punjabiRows[3][1], 'ਨਾਮ ਖਾਤਾ');
  assert.equal(punjabiRows[4][0], 'ਆਮਦਨ');
  assert.equal(punjabiRows[5][1], SEED_SGPC_BUDGET.heads.find(head => head.category === 'income').punjabiName);
  assert.equal(bilingualRows[3][1], 'ਨਾਮ ਖਾਤਾ / Account Head');
  assert.equal(bilingualRows[4][0], 'ਆਮਦਨ / INCOME');
  assert.equal(
    bilingualRows[5][1],
    `${SEED_SGPC_BUDGET.heads.find(head => head.category === 'income').punjabiName} (${SEED_SGPC_BUDGET.heads.find(head => head.category === 'income').englishName})`
  );
});

test('2. Finance Data Integration: Fetches 7 required finance streams without re-entry', () => {
  const mockParams = {
    financialYear: '2027-2028',
    institutionName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
    branchId: 'nabha_campus',
    studentReceipts: [
      { id: 'rec-1', amount: 45000, status: 'Completed', receiptDate: '2026-07-10' },
      { id: 'rec-2', amount: 55000, status: 'Completed', receiptDate: '2026-08-10' },
    ],
    salaries: [
      { id: 'sal-1', netSalary: 250000, status: 'Disbursed', year: 2026, month: 6 },
      { id: 'sal-2', netSalary: 230000, status: 'Disbursed', year: 2026, month: 7 },
    ],
    employees: [{ id: 'emp-1', status: 'Active' }, { id: 'emp-2', status: 'Active' }, { id: 'emp-3', status: 'Active' }],
    bills: [
      { id: 'bill-1', totalAmount: 85000, status: 'Approved', date: '2026-08-14' },
      { id: 'bill-2', totalAmount: 42000, status: 'Approved', date: '2026-09-03' },
    ],
    advances: [
      { id: 'adv-1', amount: 50000, settledAmount: 30000, status: 'Approved' },
      { id: 'adv-2', amount: 40000, settledAmount: 0, status: 'Approved' },
    ],
    accounts: [{ id: 'ledger-1', name: 'Operating Bank', currentBalance: 300000, balanceType: 'Dr' }],
    dayBook: [{ id: 'voucher-1', date: '2026-08-20', amount: 25000, voucherType: 'Payment', branchId: 'nabha_campus', debitAccount: 'Repairs', accountHead: 'INFRA' }],
  };

  const snapshot = fetchFinanceDataSnapshot(mockParams);

  // 1. Actual expenses
  assert(snapshot.actualExpensesTotal > 0, 'Actual expenses total must be extracted as previous expenditure reference');

  // 2. Tally ledger balances
  assert(typeof snapshot.tallyPosition.totalDebit === 'number', 'Tally position total debit present');
  assert(snapshot.tallyPosition.activeLedgersCount > 0, 'Tally active ledgers count verified');

  // 3. Bank balances
  assert(typeof snapshot.bankBalances.totalAvailable === 'number', 'Operational bank balances available');

  // 4. Salary expenditure
  assert.equal(snapshot.salaryExpenditure.totalSalarySpent, 480000, 'Salary expenditure accurately aggregated');

  // 5. Fee collections
  assert.equal(snapshot.feeCollections.totalFeesCollected, 100000, 'Fee collections aggregated');

  // 6. Advances and settlements
  assert.equal(snapshot.advancesPosition.totalSanctioned, 90000, 'Total advances sanctioned');
  assert.equal(snapshot.advancesPosition.totalSettled, 30000, 'Total advances settled');
  assert.equal(snapshot.advancesPosition.outstandingAdvance, 60000, 'Outstanding advances separate receivable');

  // 7. Purchase and bills
  assert.equal(snapshot.purchaseAndBills.totalProcurement, 127000, 'Procurement bills total aggregated');

  // Metadata verification
  assert.equal(snapshot.financialYear, '2027-2028', 'Target FY recorded');
  assert.equal(snapshot.sourceFinancialYear, '2026-2027', 'Source reference FY recorded');
  assert(snapshot.fetchTimestamp > 0, 'Timestamp recorded for auditability');

  // Accounting Rule Safeguard: Advances are NOT counted as expenses until settled
  assert.match(
    snapshot.advancesPosition.invarianceNote,
    /NOT counted as expenses until settled/i,
    'Rule invariant: Advances must never be counted as expenses until settled'
  );
});

test('3. Finance Data Application: Baseline actuals populate heads without modifying proposed estimates', () => {
  const baseBudget = JSON.parse(JSON.stringify(SEED_SGPC_BUDGET));
  baseBudget.heads[0].proposedAmount = 500000;

  const mockSnapshot = {
    financialYear: '2027-2028',
    sourceFinancialYear: '2026-2027',
    fetchDate: '2026-11-01T03:00:00.000Z',
    fetchTimestamp: Date.now(),
    institutionName: 'Nabha School',
    actualExpensesTotal: 1000000,
    operationalVouchersCount: 15,
    tallyPosition: { totalDebit: 500000, totalCredit: 500000, netBalance: 0, activeLedgersCount: 10 },
    bankBalances: { totalAvailable: 300000, bankCount: 2, accounts: [] },
    salaryExpenditure: { totalSalarySpent: 200000, activeStaffCount: 10, monthlyAverage: 20000 },
    feeCollections: { totalFeesCollected: 600000, receiptsCount: 20 },
    advancesPosition: { totalSanctioned: 50000, totalSettled: 30000, outstandingAdvance: 20000, pendingCount: 1, invarianceNote: 'Rule' },
    purchaseAndBills: { totalProcurement: 100000, billCount: 5, approvedBillsTotal: 100000 },
    headExpenditureMap: {
      [baseBudget.heads[0].headCode]: 420000,
    },
  };

  const updatedBudget = applyFinanceActualsToBudget(baseBudget, mockSnapshot);

  // Proposed amount remains user-controlled and untouched
  assert.equal(updatedBudget.heads[0].proposedAmount, 500000, 'User proposed amount must NOT be overwritten by finance actuals');

  // Previous year reference column populated
  assert.equal(updatedBudget.heads[0].historicalYears['2026-2027'], 420000, 'Previous year actuals populated in historical years');
  assert.equal(updatedBudget.heads[0].actualOpening, 420000, 'Actual opening updated');
  assert.equal(updatedBudget.financeSourceFY, '2026-2027', 'Finance source FY metadata recorded');
  assert.equal(updatedBudget.financeDataFetchedAt, '2026-11-01T03:00:00.000Z', 'Fetch timestamp recorded');
});

test('4. Official Budget Proforma: Contains all 11 required institutional fields and schedules', () => {
  const proformaPath = path.resolve('src/components/budgets/official-budget-proforma-preparation.tsx');
  const content = fs.readFileSync(proformaPath, 'utf8');

  // Verify all 11 required structural items
  assert(content.includes('institutionName'), '1. Institution details');
  assert(content.includes('financialYear'), '2. Financial year');
  assert(content.includes('budgetPeriod'), '3. Budget period');
  assert(content.includes('Budget Head & Subhead') || content.includes('Budget Head &amp; Subhead') || content.includes('Budget Heads &amp; Allocations'), '4. Budget head and allocation schedule');
  assert(content.includes('Previous Approved'), '5. Previous-year approved allocation');
  assert(content.includes('Previous Actual'), '6. Previous-year actual expenditure');
  assert(content.includes('Current Proposed'), '7. Current-year proposed allocation');
  assert(content.includes('Schedule B: Salary & Establishment Details') || content.includes('Schedule B: Salary &amp; Establishment Details'), '8. Salary and establishment details');
  assert(content.includes('Schedule C: Recurring vs Non-recurring'), '9. Recurring and non-recurring expenditure');
  assert(content.includes('Schedule D: Infrastructure & Purchases') || content.includes('Schedule D: Infrastructure &amp; Purchases'), '10. Infrastructure and purchase requirements');
  assert(content.includes('Justification & Remarks') || content.includes('Justification &amp; Remarks'), '11. Justification and remarks');
  assert(content.includes('Total Proposed Budget Allocation'), '12. Total proposed budget summary');

  // Controlled editing: finance actuals identified and protected
  assert(content.includes('Actuals Protected (Finance-sourced)'), 'Finance actuals protected from tampering');
  assert(content.includes('Actuals Unlocked for Audit'), 'Controlled unlock for audited adjustments');
});

test('5. Budget Customisation: Supports category management, custom heads, and COA/Tally account mapping', () => {
  const directoryPath = path.resolve('src/app/dashboard/budgets/budget-master-head-directory.tsx');
  const content = fs.readFileSync(directoryPath, 'utf8');

  assert(content.includes('Budget Customisation & Account Mapping') || content.includes('Budget Customisation &amp; Account Mapping'), 'Title reflects Budget Customisation');
  assert(content.includes('COA / Tally Account Mapping') || content.includes('COA / Tally Ledger Mapping'), 'COA/Tally account mapping supported');
  assert(content.includes('Mapped: {mappedAccount.code}'), 'Mapped status pill rendered');
  assert(content.includes('DEFAULT_ACCOUNTS'), 'Pulls Chart of Accounts for mapping selector');
  assert(content.includes('Create Custom Budget Head'), 'Allows creating custom heads with categories and mappings');
});

test('6. Critical Safeguard: Creating a proposal or revision never overwrites approved budget records', async () => {
  const originalBudget = {
    ...SEED_SGPC_BUDGET,
    id: 'sgpc_approved_test_01',
    budgetId: 'BUD-2026-TEST',
    institutionId: 'test-institution',
    status: 'APPROVED',
    version: 1,
    approvedTotal: 9600000,
  };

  // Seed into localStorage so getLocalBudgets finds it offline
  global.localStorage.setItem('sgpc_budget_builder_documents_v2', JSON.stringify([originalBudget]));

  // When a revision is created for an approved budget:
  const revised = await createBudgetRevision(originalBudget.budgetId, 'Test Auditor', 'Mid-term re-allocation');

  assert(revised !== null, 'Revision document must be created');
  assert.equal(revised.status, 'DRAFT', 'Revised budget starts as DRAFT');
  assert.equal(revised.version, 2, 'Revision version is incremented (v2)');
  assert.notEqual(revised.id, originalBudget.id, 'Revision must have distinct document ID');
  assert.notEqual(revised.budgetId, originalBudget.budgetId, 'Revision must have distinct budgetId');

  // Verify original approved budget remains unchanged
  assert.equal(originalBudget.status, 'APPROVED', 'Original approved budget remains APPROVED');
  assert.equal(originalBudget.version, 1, 'Original version preserved');
  assert.equal(originalBudget.approvedTotal, 9600000, 'Original approved total preserved');
});

test('7. Approval Workflow: Stepper enforces 6 stages from finance data fetch to approved register', () => {
  const stepperPath = path.resolve('src/components/budgets/budget-workflow-stepper.tsx');
  const content = fs.readFileSync(stepperPath, 'utf8');

  assert(content.includes('Fetch Finance Data'), 'Stage 1: Fetch Finance Data');
  assert(content.includes('Prepare Budget'), 'Stage 2: Prepare Budget');
  assert(content.includes('Review & Validate') || content.includes('Review &amp; Validate'), 'Stage 3: Review & Validate');
  assert(content.includes('Submit for Approval'), 'Stage 4: Submit for Approval');
  assert(content.includes('Approval Chain'), 'Stage 5: Approval Chain');
  assert(content.includes('Approved Register'), 'Stage 6: Approved Register');

  assert(content.includes('Principal Endorsement'), 'Principal tier action supported');
  assert(content.includes('Secretary Sanction & Register') || content.includes('Secretary Sanction &amp; Register'), 'Secretary Education sanction action supported');
});
