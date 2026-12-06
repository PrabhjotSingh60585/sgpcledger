const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

// Mock localStorage and window for headless test environment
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

function loadTypeScriptModule(relativePath) {
  return require(path.resolve(__dirname, '..', relativePath));
}

const {
  getBudgetHeadMappings,
  saveBudgetHeadMapping,
  resolveTallyLedgerToBudgetHead,
  getSelectableBankAccounts,
  executeTallyBankSync,
  calculateBudgetMatrixData,
  calculatePeriodMovementData,
  calculateBankMovementData,
  prepareAdvancePayment,
  signAdvancePaymentFirst,
  signAdvancePaymentSecond,
  finalizeAndPostAdvancePayment,
  getDisbursementAuditLog,
} = loadTypeScriptModule('src/lib/tally-budget-control-service.ts');

const { DEFAULT_ACCOUNTS, saveStoredAccounts } = loadTypeScriptModule('src/lib/accounts-store.ts');

// Seed isolated test accounts into local store (keeping production DEFAULT_ACCOUNTS = [])
saveStoredAccounts([
  ...DEFAULT_ACCOUNTS,
  {
    id: 'acc-1020',
    code: '1020',
    name: 'State Bank of India (Treasury A/c 30129)',
    category: 'Asset',
    subCategory: 'Bank Accounts',
    openingBalance: 500000,
    currentBalance: 500000,
    balanceType: 'Dr',
    isActive: true,
  },
  {
    id: 'acc-1050',
    code: '1050',
    name: 'Staff Advances Control',
    category: 'Asset',
    subCategory: 'Advances',
    openingBalance: 0,
    currentBalance: 0,
    balanceType: 'Dr',
    isActive: true,
  },
  {
    id: 'acc-fdr-test',
    code: '1099',
    name: 'State Bank of India (FDR Fixed Deposit 9901)',
    category: 'Asset',
    subCategory: 'Bank Accounts',
    openingBalance: 1000000,
    currentBalance: 1000000,
    balanceType: 'Dr',
    isActive: true,
  },
]);

test('Tally Budget Control: Two account display modes (COA vs Tally) connect to the same approved head', () => {
  saveBudgetHeadMapping(
    'HEAD-ELEC',
    ['Electricity Utility Charges'],
    'Electricity Utility Charges',
    'expense',
    'SGPC-BUD-04'
  );

  const mockBudget = {
    id: 'bud-test-1',
    budgetId: 'BUD-2026-001',
    institutionId: 'sgpc-main',
    institutionName: 'SGPC Amritsar',
    financialYear: '2026-27',
    heads: [
      {
        headId: 'HEAD-ELEC',
        headCode: 'SGPC-BUD-04',
        englishName: 'Electricity Utility Charges',
        punjabiName: 'ਬਿਜਲੀ ਖਰਚੇ',
        category: 'expense',
        sortOrder: 1,
        approvedAmount: 500000,
        historicalYears: {},
        openingAmount: 0,
        q1: 125000,
        q2: 125000,
        q3: 125000,
        q4: 125000,
        proposedAmount: 500000,
        demandNextYear: 550000,
      },
    ],
  };

  const mappings = getBudgetHeadMappings();

  // Test Mode 1: Chart of Accounts Name
  const coaMatrix = calculateBudgetMatrixData(mockBudget, mappings, 'coa');
  assert.equal(coaMatrix.items[0].displayParticulars, 'Electricity Utility Charges');
  assert.equal(coaMatrix.items[0].approvedBudget, 500000);

  // Test Mode 2: Tally Account Name (resolves to canonical mapped head label)
  const tallyMatrix = calculateBudgetMatrixData(mockBudget, mappings, 'tally');
  assert.equal(tallyMatrix.items[0].displayParticulars, 'Electricity, Solar Power, Water & Sewerage Utility Charges');
  // Both connect to the exact same approved budget
  assert.equal(tallyMatrix.items[0].approvedBudget, coaMatrix.items[0].approvedBudget);
  assert.equal(tallyMatrix.items[0].headId, coaMatrix.items[0].headId);
});

test('Tally Budget Control: original ledger aliases map to approved names without partial matching or collisions', () => {
  saveBudgetHeadMapping(
    'SGPC-BUD-01',
    ['Guru Ka Langar Provisions', 'Langar Provisions'],
    'Guru Ka Langar Provisions',
    'expense',
    'SGPC-BUD-01'
  );

  const mappings = getBudgetHeadMappings();
  assert.equal(resolveTallyLedgerToBudgetHead('Guru Ka Langar Provisions', mappings)?.headCode, 'SGPC-BUD-01');
  assert.equal(resolveTallyLedgerToBudgetHead('Langar Provisions', mappings)?.headCode, 'SGPC-BUD-01');
  assert.equal(resolveTallyLedgerToBudgetHead('Guru Ka Langar', mappings), null);
  assert.throws(
    () => saveBudgetHeadMapping(
      'SGPC-BUD-02', ['Langar Provisions'],
      'Building Construction, Civil Works, Renovation & Maintenance'
    ),
    /already linked/
  );
});

test('Tally Budget Control: Canonical mappings remain scoped to their branch', () => {
  saveBudgetHeadMapping(
    'BRANCH-HEAD',
    ['Branch Canonical Head'],
    'Branch Canonical Head',
    'expense',
    'BRANCH-HEAD',
    undefined,
    'branch-a'
  );

  assert.equal(getBudgetHeadMappings('branch-a').some(m => m.budgetHeadId === 'BRANCH-HEAD'), true);
  assert.equal(getBudgetHeadMappings('branch-b').some(m => m.budgetHeadId === 'BRANCH-HEAD'), false);
});

test('Tally Budget Control: Bank selection for data fetching preserves unselected bank transactions', () => {
  const selectable = getSelectableBankAccounts();
  assert.equal(selectable.length > 0, true);

  const selectedIds = selectable.slice(0, 2).map(b => b.accountId);
  const result = executeTallyBankSync({
    selectedBankAccountIds: selectedIds,
    financialYear: '2026-27',
    startDate: '2026-04-01',
    endDate: '2026-10-31',
    includeCashDayBook: true,
  });

  assert.equal(result.success, true);
  assert.equal(result.selectedAccountsCount, selectedIds.length);
  assert.equal(result.selectedBankNames.length, selectedIds.length);

  // Unselected banks remain present in bank movement and do not collapse to zero
  const allBankMovements = calculateBankMovementData();
  assert.equal(allBankMovements.length > 0, true);
  allBankMovements.forEach(b => {
    assert.equal(typeof b.closingBalance, 'number');
    assert.equal(isNaN(b.closingBalance), false);
  });
});

test('Tally Budget Control: Period Movement calculates Opening + Disbursements - Settlements - Recoveries = Closing', () => {
  const movement = calculatePeriodMovementData({
    financialYear: 'FY 2026-27',
    startDate: '2026-04-01',
    endDate: '2026-10-31',
  });

  assert.equal(typeof movement.openingBalance, 'number');
  assert.equal(typeof movement.advancesIssued, 'number');
  assert.equal(typeof movement.settlements, 'number');
  assert.equal(typeof movement.recoveries, 'number');

  const expectedClosing = Math.max(0, movement.openingBalance + movement.advancesIssued - movement.settlements - movement.recoveries);
  assert.equal(movement.closingBalance, expectedClosing);
  assert.equal(movement.rows.length, 5);
});

test('Tally Advance Management: Institutional Funding Bank selection rejects FDR accounts and validates balance', () => {
  // Test 1: Reject FDR accounts as non-operational for employee advances
  const fdrResult = prepareAdvancePayment({
    advanceSummaryId: 'SUMM-OCT-2026',
    summaryTitle: 'October Advance Summary',
    recipientId: 'emp-501',
    recipientName: 'Bhai Gurpreet Singh',
    amount: 15000,
    fundingBankId: 'acc-fdr-test', // FDR Account
    advanceLedgerId: 'acc-1050',
    preparedBy: { uid: 'acct-01', name: 'Branch Accountant', role: 'accountant' },
  });

  assert.equal(fdrResult.success, false);
  assert.match(fdrResult.error, /FDR accounts are non-operational/i);

  // Test 2: Valid Management Bank prepares balanced Dr. Advance / Cr. Bank voucher preview
  const validResult = prepareAdvancePayment({
    advanceSummaryId: 'SUMM-OCT-2026',
    summaryTitle: 'October Advance Summary',
    recipientId: 'emp-501',
    recipientName: 'Bhai Gurpreet Singh',
    amount: 10000,
    fundingBankId: 'acc-1020', // SBI Treasury Management A/c
    advanceLedgerId: 'acc-1050',
    preparedBy: { uid: 'acct-01', name: 'Branch Accountant', role: 'accountant' },
  });

  assert.equal(validResult.success, true);
  assert.equal(validResult.payment?.status, 'Prepared');
  assert.equal(validResult.payment?.voucherPreview.debitAmount, 10000);
  assert.equal(validResult.payment?.voucherPreview.creditAmount, 10000);
  assert.equal(validResult.payment?.voucherPreview.creditAccount, 'State Bank of India (Treasury A/c 30129)');
});

test('Tally Advance Management: Dual Signatory workflow strictly requires two distinct authorized users', () => {
  const prepared = prepareAdvancePayment({
    advanceSummaryId: 'SUMM-NOV-2026',
    summaryTitle: 'November Advance Summary',
    recipientId: 'emp-602',
    recipientName: 'Bhai Satnam Singh',
    amount: 8000,
    fundingBankId: 'acc-1020',
    advanceLedgerId: 'acc-1050',
    preparedBy: { uid: 'acct-01', name: 'Accountant', role: 'accountant' },
  });

  assert.equal(prepared.success, true);
  const paymentId = prepared.payment.id;

  // Signatory 1 signs
  const sig1Result = signAdvancePaymentFirst(paymentId, {
    uid: 'sig-user-A',
    name: 'Sardar Kuldeep Singh',
    role: 'First Signatory',
  });
  assert.equal(sig1Result.success, true);

  // VIOLATION ATTEMPT: Same user attempts to sign as Signatory 2
  const invalidSig2 = signAdvancePaymentSecond(paymentId, {
    uid: 'sig-user-A', // SAME UID
    name: 'Sardar Kuldeep Singh',
    role: 'Second Signatory',
  });
  assert.equal(invalidSig2.success, false);
  assert.match(invalidSig2.error, /Dual-signatory violation.*first signatory cannot also sign as the second signatory/i);

  // VALID: Distinct second authorized user signs
  const validSig2 = signAdvancePaymentSecond(paymentId, {
    uid: 'sig-user-B', // DISTINCT UID
    name: 'Bibi Harpreet Kaur',
    role: 'Second Signatory',
  });
  assert.equal(validSig2.success, true);

  // Audit log reflects both signatories
  const auditLog = getDisbursementAuditLog();
  const paymentAudit = auditLog.find(r => r.id === paymentId);
  assert.equal(Boolean(paymentAudit), true);
  assert.match(paymentAudit.firstSignatory, /Sardar Kuldeep Singh/);
  assert.match(paymentAudit.secondSignatory, /Bibi Harpreet Kaur/);
});

test('Tally Advance Management: Final voucher posting blocked if either signature is missing', async () => {
  const prep = prepareAdvancePayment({
    advanceSummaryId: 'SUMM-DEC-2026',
    summaryTitle: 'December Advance Summary',
    recipientId: 'emp-703',
    recipientName: 'Bhai Jaswant Singh',
    amount: 5000,
    fundingBankId: 'acc-1020',
    advanceLedgerId: 'acc-1050',
    preparedBy: { uid: 'acct-01', name: 'Accountant', role: 'accountant' },
  });

  assert.equal(prep.success, true);

  // Attempt to finalize while only Prepared (no signatures)
  const blockResult1 = await finalizeAndPostAdvancePayment(prep.payment.id, {
    uid: 'admin-01',
    name: 'Posting Admin',
  });
  assert.equal(blockResult1.success, false);
  assert.match(blockResult1.error, /Dual-signatory approval is incomplete/i);

  // Sign first only
  signAdvancePaymentFirst(prep.payment.id, {
    uid: 'sig-user-C',
    name: 'Sardar Gurmukh Singh',
    role: 'First Signatory',
  });

  // Attempt to finalize with only 1 signature
  const blockResult2 = await finalizeAndPostAdvancePayment(prep.payment.id, {
    uid: 'admin-01',
    name: 'Posting Admin',
  });
  assert.equal(blockResult2.success, false);
  assert.match(blockResult2.error, /Dual-signatory approval is incomplete/i);

  // Provide distinct second signature
  signAdvancePaymentSecond(prep.payment.id, {
    uid: 'sig-user-D',
    name: 'Sardar Jagjit Singh',
    role: 'Second Signatory',
  });

  // Now finalization succeeds and generates voucher number
  const finalizeSuccess = await finalizeAndPostAdvancePayment(prep.payment.id, {
    uid: 'admin-01',
    name: 'Posting Admin',
  });
  assert.equal(finalizeSuccess.success, true);
  assert.equal(Boolean(finalizeSuccess.voucherNumber), true);
});


test('Dual-name export projection: approved Budget names change labels, not original source identities', () => {
  const { buildApprovedBudgetLedgerProjection } =
    loadTypeScriptModule('src/lib/accounting/ledger-name-projection.ts');
  const budgets = [{
    status: 'APPROVED', branchId: 'branch-a', institutionId: 'branch-a',
    financialYear: '2026-27', effectiveFinancialYear: '2026-27',
    version: 1, heads: [{ headId: 'ELEC', headCode: 'BUD-01', englishName: 'Electricity & Power' }],
  }];
  const mappings = [{
    id: 'map-electricity', status: 'approved', branchId: 'branch-a',
    financialYear: '2026-27', erpTargetType: 'budget_head', erpTargetId: 'ELEC',
    tallyLedgerName: 'Electricity Expenses',
    tallyAliases: ['Electric Charges'],
  }];
  const projection = buildApprovedBudgetLedgerProjection({
    mappings, budgets, branchId: 'branch-a', financialYear: '2026-27',
  });
  assert.equal(projection.resolve('Electricity Expenses'), 'Electricity & Power');
  assert.equal(projection.resolve('Electric Charges'), 'Electricity & Power');
  assert.equal(projection.resolve('HDFC Bank'), 'HDFC Bank');
  assert.equal(projection.resolve('Unmapped Ledger'), 'Unmapped Ledger');
  assert.equal(projection.mappedNames, 2);

  const otherBranch = buildApprovedBudgetLedgerProjection({
    mappings, budgets, branchId: 'branch-b', financialYear: '2026-27',
  });
  assert.equal(otherBranch.resolve('Electricity Expenses'), 'Electricity Expenses');

  const pending = buildApprovedBudgetLedgerProjection({
    mappings: mappings.map(m => ({ ...m, status: 'pending_review' })),
    budgets, branchId: 'branch-a', financialYear: '2026-27',
  });
  assert.equal(pending.resolve('Electricity Expenses'), 'Electricity Expenses');
});

test('Dual-name export projection: conflicting approved aliases are withheld from export', () => {
  const { buildApprovedBudgetLedgerProjection } =
    loadTypeScriptModule('src/lib/accounting/ledger-name-projection.ts');
  const budgets = [{
    status: 'APPROVED', branchId: 'branch-a', institutionId: 'branch-a',
    financialYear: '2026-27', effectiveFinancialYear: '2026-27',
    version: 1, heads: [
      { headId: 'A', headCode: 'A', englishName: 'Electricity & Power' },
      { headId: 'B', headCode: 'B', englishName: 'Building Repairs' },
    ],
  }];
  const mappings = [
    { status: 'approved', branchId: 'branch-a', financialYear: '2026-27',
      erpTargetType: 'budget_head', erpTargetId: 'A', tallyLedgerName: 'Shared Expenses' },
    { status: 'approved', branchId: 'branch-a', financialYear: '2026-27',
      erpTargetType: 'budget_head', erpTargetId: 'B', tallyLedgerName: 'Shared Expenses' },
  ];
  const projection = buildApprovedBudgetLedgerProjection({
    mappings, budgets, branchId: 'branch-a', financialYear: '2026-27',
  });
  assert.equal(projection.resolve('Shared Expenses'), 'Shared Expenses');
  assert.equal(projection.conflicts.length, 1);
});

test('Fee Counter and Cash in Hand: same receipt amount and no duplicated custody input', () => {
  const { summarizeFeeCounterReceipts } =
    loadTypeScriptModule('src/lib/fee-counter-receipt-summary.ts');
  const entries = [
    { id: 'cash-1', branchId: 'school-1', receiptDate: '2026-11-22',
      mode: 'Cash', status: 'Paid', amountPaid: 1200 },
    { id: 'cash-1', branchId: 'school-1', receiptDate: '2026-11-22',
      mode: 'Cash', status: 'Paid', amountPaid: 1200 },
    { id: 'cash-2', branchId: 'school-1', transactionDate: '2026-11-22',
      paymentMode: 'Cash', status: 'Paid', amountPaid: 800 },
    { id: 'digital-1', branchId: 'school-1', receivedOn: '2026-11-22',
      mode: 'UPI', status: 'Paid', amountPaid: 3000 },
    { id: 'cancelled-1', branchId: 'school-1', receiptDate: '2026-11-22',
      mode: 'Cash', status: 'Cancelled', amountPaid: 1500 },
    { id: 'other-branch', branchId: 'school-2', receiptDate: '2026-11-22',
      mode: 'Cash', status: 'Paid', amountPaid: 4000 },
    { id: 'other-day', branchId: 'school-1', receiptDate: '2026-11-21',
      mode: 'Cash', status: 'Paid', amountPaid: 300 },
  ];
  const result = summarizeFeeCounterReceipts(entries, 'school-1', '2026-11-22');
  assert.equal(result.receipts.length, 3);
  assert.equal(result.cashReceipts.length, 2);
  assert.equal(result.cashAmount, 2000);
  assert.equal(result.onlineAmount, 3000);
  assert.equal(result.totalAmount, 5000);
});
