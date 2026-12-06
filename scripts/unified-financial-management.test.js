const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

test('deleting a direct expense removes its contribution while other expenditure remains traceable', () => {
  const { buildIntegratedFinancialLedger, summarizeExpenditureSources } = require('../src/lib/financial-integration.ts');
  const expense = { id: 'expense-1', date: '2026-05-06', amount: 2600, status: 'Approved', branchId: 'school' };
  const voucher = { date: expense.date, branchId: expense.branchId, voucherType: 'Payment', particulars: 'Transport', amount: 150 };
  const dayBookEntries = [
    { ...voucher, id: 'mirror', sourceType: 'expense', sourceId: expense.id, amount: expense.amount },
    { ...voucher, id: 'local-voucher', sourceType: 'manual', postingStatus: 'posted' },
    { ...voucher, id: 'imported-voucher', sourceType: 'manual', postingStatus: 'posted', accountingSource: 'TALLY' },
  ];
  const summarize = expenses => {
    const ledger = buildIntegratedFinancialLedger({ expenses, dayBookEntries, branchId: 'school' });
    return summarizeExpenditureSources(ledger.expenditureTransactions.filter(tx => tx.accountingSource !== 'TALLY'));
  };
  assert.equal(summarize([expense])['Direct Expense Ledger'], 2600);
  const remaining = summarize([]);
  assert.equal(remaining['Direct Expense Ledger'], 0);
  assert.equal(remaining['Posted Day Book vouchers'], 150);
  assert.equal(Object.values(remaining).reduce((sum, amount) => sum + amount, 0), 150);
});

test('a purchase commitment cannot repopulate expenditure after a voucher is deleted', () => {
  const { buildIntegratedFinancialLedger } = require('../src/lib/financial-integration.ts');
  const po = { id: 'po-1', branchId: 'school', createdAt: '2026-04-01', items: [{ estimatedAmount: 6000 }] };
  const booked = { id: 'bill-1', poId: po.id, branchId: 'school', amount: 5500, date: '2026-05-04', status: 'Approved' };
  const run = (order, expenses = []) => buildIntegratedFinancialLedger({
    purchaseOrders: [order], expenses, branchId: 'school',
  }).expenditureTransactions;
  for (const status of ['Submitted', 'With Purchase Committee', 'Approved', 'Closed']) {
    assert.deepEqual(run({ ...po, status }), []);
  }
  assert.deepEqual(run({ ...po, status: 'Approved' }, [booked]).map(tx => tx.amount), [5500]);
  const paid = { ...po, status: 'Paid', paymentDetails: { paidAt: '2026-05-06' } };
  assert.deepEqual(run(paid, [booked]).map(tx => tx.amount), [5500]);
  const [payment] = run(paid, [{ ...booked, status: 'Draft' }]);
  assert.equal(payment.amount, 6000);
  assert.equal(payment.date, '2026-05-06');
});

// Mock localStorage for headless test environment if undefined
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
  global.CustomEvent = class CustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  global.Event = class Event {
    constructor(type) {
      this.type = type;
    }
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
  getAllMasterAccounts,
  getMasterAccountById,
  validateAccountTransactionEligibility,
  setAccountStatus,
  syncBankAccountToMaster,
  recordUnifiedTransaction,
  reverseUnifiedTransaction,
  getStoredUnifiedTransactions,
  getMasterBankAccounts,
  getMasterCashAccounts,
  getMasterIncomeLedgers,
  getMasterExpenseLedgers,
  getMasterAdvanceControlLedgers,
  getMasterSalaryPayableLedgers,
  generateTallyDifferenceReport,
} = loadTypeScriptModule('src/lib/financial-master-service.ts');

const {
  getStoredAccounts,
  saveStoredAccounts,
} = loadTypeScriptModule('src/lib/accounts-store.ts');

const TEST_SEED_ACCOUNTS = [
  { id: 'acc-1010', code: '1010', name: 'Cash in Hand (Main Desk)', category: 'Asset', subCategory: 'Cash', openingBalance: 50000, currentBalance: 50000, balanceType: 'Dr', isActive: true },
  { id: 'acc-1020', code: '1020', name: 'State Bank of India (Treasury)', category: 'Asset', subCategory: 'Bank Accounts', openingBalance: 500000, currentBalance: 500000, balanceType: 'Dr', isActive: true },
  { id: 'acc-1040', code: '1040', name: 'HDFC Bank Fee Collection', category: 'Asset', subCategory: 'Bank Accounts', openingBalance: 100000, currentBalance: 100000, balanceType: 'Dr', isActive: true },
  { id: 'acc-1050', code: '1050', name: 'Staff Salary & Tour Advances Receivable', category: 'Asset', subCategory: 'Advances', openingBalance: 0, currentBalance: 0, balanceType: 'Dr', isActive: true },
  { id: 'acc-2030', code: '2030', name: 'Statutory / Salary Payable', category: 'Liability', subCategory: 'Current Liabilities', openingBalance: 100000, currentBalance: 100000, balanceType: 'Cr', isActive: true },
  { id: 'acc-3030', code: '3030', name: 'Student Tuition & Academic Fees', category: 'Income', subCategory: 'Fee Income', openingBalance: 0, currentBalance: 0, balanceType: 'Cr', isActive: true },
  { id: 'acc-4030', code: '4030', name: 'Electricity & Diesel Expense', category: 'Expense', subCategory: 'Utilities', openingBalance: 0, currentBalance: 0, balanceType: 'Dr', isActive: true },
  { id: 'acc-4040', code: '4040', name: 'Gurpurab Samagam Expense', category: 'Expense', subCategory: 'Institutional Events', openingBalance: 0, currentBalance: 0, balanceType: 'Dr', isActive: true },
  { id: 'acc-4060', code: '4060', name: 'Stationery & Printing Expense', category: 'Expense', subCategory: 'Office Supplies', openingBalance: 0, currentBalance: 0, balanceType: 'Dr', isActive: true },
];

test('1. Add a bank account -> Available in all authorized slides', async () => {
  // Reset accounts to isolated test fixtures
  saveStoredAccounts([...TEST_SEED_ACCOUNTS]);

  const newBank = {
    id: 'bank-axis-9921',
    bankName: 'Axis Bank (Fee Collection)',
    accountHolderName: 'SGPC Management Nabha',
    accountNumber: '912010045679921',
    ifscCode: 'UTIB0001234',
    accountPurpose: 'Management Account',
    openingBalance: 250000,
    branchId: 'Main Campus',
    isLocked: false,
  };

  const syncedAccount = syncBankAccountToMaster(newBank, 'Superintendent');
  assert.ok(syncedAccount, 'Synced master account must be created');
  assert.equal(syncedAccount.bankDetailId, 'bank-axis-9921');
  assert.equal(syncedAccount.category, 'Asset');
  assert.equal(syncedAccount.accountPurpose, 'Management Account');

  // Verify availability in Bank Accounts slide
  const bankAccounts = getMasterBankAccounts('Main Campus');
  assert.ok(
    bankAccounts.some((a) => a.id === syncedAccount.id || a.bankAccountNumber === '912010045679921'),
    'Bank account must be available in Bank & Cash Management slide'
  );

  // Verify availability in Fee Collection slide
  const feeManagementBank = getMasterBankAccounts('Main Campus', 'Management Account');
  assert.ok(
    feeManagementBank.some((a) => a.id === syncedAccount.id),
    'Authorized Management Account must be available in Fee Collection slide'
  );
});

test('2. Disable an account -> New entries strictly blocked', async () => {
  saveStoredAccounts([...TEST_SEED_ACCOUNTS]);
  const targetId = 'acc-1020'; // State Bank of India

  // Check initially active
  const checkBefore = validateAccountTransactionEligibility(targetId, { action: 'debit' });
  assert.equal(checkBefore.allowed, true, 'Active account should allow transactions');

  // Disable account
  const statusRes = setAccountStatus(targetId, 'Inactive', 'Internal Auditor', 'Audit investigation');
  assert.equal(statusRes.success, true);
  assert.equal(statusRes.account?.status, 'Inactive');

  // Attempt to validate transaction on disabled account
  const checkAfter = validateAccountTransactionEligibility(targetId, { action: 'debit' });
  assert.equal(checkAfter.allowed, false, 'Disabled account must strictly block transactions');
  assert.match(checkAfter.reason, /Disabled \/ Inactive|strictly blocked/i);

  // Attempt to post transaction through accounting engine
  const postAttempt = await recordUnifiedTransaction({
    branchId: 'Main Campus',
    transactionDate: '2026-05-10',
    amount: 15000,
    sourceModule: 'bill_payment',
    narration: 'Payment for generator diesel',
    debitAccountId: 'acc-4030', // Electricity/Diesel expense
    creditAccountId: targetId, // Disabled Bank
  });

  assert.equal(postAttempt.success, false, 'Engine must reject transaction involving disabled account');
  assert.match(postAttempt.message, /Credit Account Invalid|Disabled/i);
});

test('3. Issue an advance -> Outstanding advance increases', async () => {
  saveStoredAccounts([...TEST_SEED_ACCOUNTS]);
  const advanceControlLedger = 'acc-1050'; // Staff Salary & Tour Advances Receivable (Asset)
  const issuingBank = 'acc-1020'; // State Bank of India
  const advanceAmount = 12000;

  // Reactivate bank in case previous test disabled it
  setAccountStatus(issuingBank, 'Active');

  const beforeAcc = getMasterAccountById(advanceControlLedger);
  const initialBalance = beforeAcc?.currentBalance || 0;

  const res = await recordUnifiedTransaction({
    branchId: 'Main Campus',
    transactionDate: '2026-05-15',
    amount: advanceAmount,
    sourceModule: 'advance_disbursement',
    approvalStatus: 'Approved',
    paymentStatus: 'Paid',
    narration: 'Tour advance sanctioned to Bhai Gurmeet Singh for Gurpurab duties',
    debitAccountId: advanceControlLedger,
    creditAccountId: issuingBank,
    user: 'Principal',
  });

  assert.equal(res.success, true);
  assert.ok(res.transaction?.transactionId);

  const afterAcc = getMasterAccountById(advanceControlLedger);
  assert.equal(
    afterAcc.currentBalance,
    initialBalance + advanceAmount,
    'Advance asset ledger balance must increase by disbursed amount'
  );
});

test('4. Settle an advance -> Outstanding advance decreases', async () => {
  const advanceControlLedger = 'acc-1050';
  const expenseLedger = 'acc-4040'; // Gurpurab Samagam Expense
  const settlementAmount = 10000;

  const beforeAcc = getMasterAccountById(advanceControlLedger);
  const initialBalance = beforeAcc?.currentBalance || 0;

  // Settle advance against verified expense bills
  const res = await recordUnifiedTransaction({
    branchId: 'Main Campus',
    transactionDate: '2026-05-20',
    amount: settlementAmount,
    sourceModule: 'advance_settlement',
    approvalStatus: 'Approved',
    paymentStatus: 'Paid',
    narration: 'Settlement of tour advance against verified food and travel receipts',
    debitAccountId: expenseLedger,
    creditAccountId: advanceControlLedger,
    user: 'Accounts Superintendent',
  });

  assert.equal(res.success, true);

  const afterAcc = getMasterAccountById(advanceControlLedger);
  assert.equal(
    afterAcc.currentBalance,
    initialBalance - settlementAmount,
    'Advance asset ledger balance must decrease after settlement'
  );
});

test('5. Receive student fees -> Correct bank and fee accounting', async () => {
  const bankAccount = 'acc-1040'; // HDFC Bank Fee Collection (Asset)
  const feeIncomeLedger = 'acc-3030'; // Student Tuition & Academic Fees (Income)
  const feeAmount = 24500;

  setAccountStatus(bankAccount, 'Active');
  setAccountStatus(feeIncomeLedger, 'Active');

  const bankBefore = getMasterAccountById(bankAccount)?.currentBalance || 0;
  const incomeBefore = getMasterAccountById(feeIncomeLedger)?.currentBalance || 0;

  const res = await recordUnifiedTransaction({
    branchId: 'Main Campus',
    transactionDate: '2026-05-22',
    amount: feeAmount,
    sourceModule: 'fee_collection',
    approvalStatus: 'Approved',
    paymentStatus: 'Paid',
    narration: 'Quarter 1 Tuition Fee Collection for Grade 10-A (Receipt #REC-2026-0812)',
    debitAccountId: bankAccount,
    creditAccountId: feeIncomeLedger,
    referenceNumber: 'REC-2026-0812',
    user: 'Fee Cashier',
  });

  assert.equal(res.success, true);

  const bankAfter = getMasterAccountById(bankAccount)?.currentBalance || 0;
  const incomeAfter = getMasterAccountById(feeIncomeLedger)?.currentBalance || 0;

  assert.equal(bankAfter, bankBefore + feeAmount, 'Bank balance must increase by fee collection');
  assert.equal(incomeAfter, incomeBefore + feeAmount, 'Fee Income balance must increase');
});

test('6. Pay salary -> Salary payable is cleared correctly', async () => {
  const salaryPayable = 'acc-2030'; // Statutory/Salary Payable (Liability)
  const salaryBank = 'acc-1020'; // SBI Treasury
  const salaryDisbursement = 85000;

  setAccountStatus(salaryPayable, 'Active');
  setAccountStatus(salaryBank, 'Active');

  const payableBefore = getMasterAccountById(salaryPayable)?.currentBalance || 0;

  const res = await recordUnifiedTransaction({
    branchId: 'Main Campus',
    transactionDate: '2026-05-31',
    amount: salaryDisbursement,
    sourceModule: 'payroll_disbursement',
    approvalStatus: 'Approved',
    paymentStatus: 'Paid',
    narration: 'Monthly staff salary NEFT disbursement batch for May 2026',
    debitAccountId: salaryPayable,
    creditAccountId: salaryBank,
    user: 'Bursar',
  });

  assert.equal(res.success, true);

  const payableAfter = getMasterAccountById(salaryPayable)?.currentBalance || 0;
  assert.equal(
    payableAfter,
    payableBefore - salaryDisbursement,
    'Salary payable liability must be debited/cleared on payment'
  );
});

test('7. Reverse transaction -> Original history remains intact with offset entry', async () => {
  // First post a sample transaction
  const postRes = await recordUnifiedTransaction({
    branchId: 'Main Campus',
    transactionDate: '2026-06-01',
    amount: 7500,
    sourceModule: 'bill_payment',
    approvalStatus: 'Approved',
    paymentStatus: 'Paid',
    narration: 'Stationery purchase erroneous double voucher',
    debitAccountId: 'acc-4060',
    creditAccountId: 'acc-1010',
    user: 'Accountant',
  });

  assert.equal(postRes.success, true);
  const originalTxId = postRes.transaction.transactionId;

  // Execute reversal
  const revRes = await reverseUnifiedTransaction(
    originalTxId,
    'Erroneous duplicate entry identified during internal CA audit',
    'Auditor General'
  );

  assert.equal(revRes.success, true, 'Reversal must succeed');
  assert.ok(revRes.reversalTransaction?.transactionId, 'Reversal transaction must be generated');

  // Verify original transaction is still in store and marked isReversed
  const allTxns = getStoredUnifiedTransactions();
  const original = allTxns.find((t) => t.transactionId === originalTxId);
  assert.ok(original, 'Original transaction must NEVER be deleted');
  assert.equal(original.isReversed, true, 'Original transaction must be marked as reversed');
  assert.equal(original.auditReason, 'Erroneous duplicate entry identified during internal CA audit');
  assert.ok(
    original.auditHistory.some((h) => h.action === 'REVERSED'),
    'Audit history must log the reversal action'
  );
});

test('8. Financial Controls: ₹5,000 threshold workflow integrity preserved', async () => {
  const { validateAccountingSourceEvent } = loadTypeScriptModule('src/lib/accounting-integration.ts');

  // Under ₹5,000 does not mandate Secretary Education
  const underThresholdEvent = {
    sourceModule: 'bill_payment',
    sourceRecordId: 'bill-sub-5000',
    branchId: 'Main Campus',
    accountingDate: '2026-06-05',
    status: 'ready_to_post',
    amount: 4500,
    requiredApprovals: ['principal', 'admin'],
    completedApprovals: ['principal', 'admin'],
    lines: [
      { accountId: 'acc-4030', debit: 4500, credit: 0 },
      { accountId: 'acc-1010', debit: 0, credit: 4500 },
    ],
  };

  const validationUnder = validateAccountingSourceEvent(underThresholdEvent);
  assert.equal(validationUnder.ok, true, 'Bill below ₹5,000 should validate with standard approval chain');

  // Over ₹5,000 requires full approval chain
  const overThresholdEvent = {
    sourceModule: 'bill_payment',
    sourceRecordId: 'bill-over-5000',
    branchId: 'Main Campus',
    accountingDate: '2026-06-05',
    status: 'ready_to_post',
    amount: 6500,
    requiredApprovals: ['principal', 'admin', 'secretary_education'],
    completedApprovals: ['principal', 'admin', 'secretary_education'],
    lines: [
      { accountId: 'acc-4050', debit: 6500, credit: 0 },
      { accountId: 'acc-1020', debit: 0, credit: 6500 },
    ],
  };

  const validationOver = validateAccountingSourceEvent(overThresholdEvent);
  assert.equal(validationOver.ok, true, 'Bill above ₹5,000 validates with complete approval chain');
});
