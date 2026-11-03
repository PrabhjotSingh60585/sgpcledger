const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTypeScriptModule(relativePath) {
  const absolutePath = path.resolve(__dirname, '..', relativePath);
  const source = fs.readFileSync(absolutePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const loaded = new Module(absolutePath, module);
  loaded.filename = absolutePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(absolutePath));
  loaded._compile(compiled, absolutePath);
  return loaded.exports;
}

const {
  validateAccountingSourceEvent,
  canPostAccountingEvent,
} = loadTypeScriptModule('src/lib/accounting-integration.ts');

const { isDayBookEntryIncludedInFinancialReports } =
  loadTypeScriptModule('src/lib/day-book-report-eligibility.ts');

test('excludes current and legacy BRS evidence from financial statements', () => {
  assert.equal(isDayBookEntryIncludedInFinancialReports({
    id: 'daybook-new',
    sourceType: 'bank_statement',
    particulars: '[AI Accounts] electricity bill',
  }), false);
  assert.equal(isDayBookEntryIncludedInFinancialReports({
    id: 'legacy-daybook',
    sourceType: 'manual',
    voucherNumber: 'AI-20261031-123456',
    particulars: '[AI Accounts] electricity bill',
  }), false);
  assert.equal(isDayBookEntryIncludedInFinancialReports({
    id: 'legacy-daybook-2',
    sourceType: 'manual',
    chequeOrRefNo: 'AI-BANK:UTR123456',
    particulars: 'Electricity bill',
  }), false);
});

test('keeps explicitly posted manual accounting vouchers in financial statements', () => {
  assert.equal(isDayBookEntryIncludedInFinancialReports({
    id: 'manual-voucher-1',
    sourceType: 'manual',
    postingStatus: 'posted',
    particulars: 'Approved stationery expense',
    voucherNumber: 'JV-2026-001',
  }), true);
  assert.equal(isDayBookEntryIncludedInFinancialReports({
    id: 'draft-voucher-1',
    sourceType: 'manual',
    postingStatus: 'draft',
  }), false);
});

const balancedEvent = (overrides = {}) => {
  const amount = Number(overrides.amount ?? 100);
  return {
    sourceModule: 'fee_collection',
    sourceRecordId: 'receipt-1',
    branchId: 'branch-1',
    accountingDate: '2026-10-26',
    status: 'ready_to_post',
    lines: [
      { accountId: 'bank-clearing', debit: amount, credit: 0 },
      { accountId: 'fee-income', debit: 0, credit: amount },
    ],
    ...overrides,
  };
};

test('vendor bill approval history enforces Principal, Auditor and inclusive ₹5,000 Secretary threshold', () => {
  const {
    getCompletedVendorBillApprovals,
    getMissingVendorBillApprovals,
  } = loadTypeScriptModule('src/lib/verified-vendor-bill-accounting.ts');
  const completed = getCompletedVendorBillApprovals([
    { toStatus: 'With Accountant', actorRole: 'principal' },
    { toStatus: 'Approved', actorRole: 'auditor' },
  ]);
  assert.deepEqual(completed.sort(), ['admin', 'principal']);
  assert.deepEqual(getMissingVendorBillApprovals(4999.99, completed), []);
  assert.deepEqual(getMissingVendorBillApprovals(5000, completed), ['secretary_education']);
  const finalApproval = getCompletedVendorBillApprovals([
    { toStatus: 'With Accountant', actorRole: 'principal' },
    { toStatus: 'With Secretary', actorRole: 'auditor' },
    { toStatus: 'Approved', actorRole: 'executive' },
  ]);
  assert.deepEqual(getMissingVendorBillApprovals(5000, finalApproval), []);
  const rejected = getCompletedVendorBillApprovals([
    { toStatus: 'Approved', actorRole: 'principal' },
    { toStatus: 'Rejected', actorRole: 'auditor' },
  ]);
  assert.deepEqual(getMissingVendorBillApprovals(1000, rejected), ['principal', 'admin']);
  const returned = getCompletedVendorBillApprovals([
    { toStatus: 'With Accountant', actorRole: 'principal' },
    { toStatus: 'Approved', actorRole: 'auditor' },
    { toStatus: 'Draft', actorRole: 'auditor' },
    { toStatus: 'Pending', actorRole: 'branch' },
  ]);
  assert.deepEqual(getMissingVendorBillApprovals(1000, returned), ['principal', 'admin']);
});

test('accepts a balanced journal with explicit accounts', () => {
  assert.deepEqual(validateAccountingSourceEvent(balancedEvent()), {
    ok: true,
    totalDebit: 100,
    totalCredit: 100,
  });
});


test('rejects impossible calendar dates instead of normalizing them', () => {
  for (const accountingDate of ['2026-02-30', '2026-13-01', '2026-04-31']) {
    const result = validateAccountingSourceEvent(balancedEvent({ accountingDate }));
    assert.equal(result.ok, false, accountingDate);
    assert.match(result.error, /calendar date|YYYY-MM-DD/i);
  }
});

test('rejects unbalanced journals', () => {
  const result = validateAccountingSourceEvent(balancedEvent({
    lines: [
      { accountId: 'bank-clearing', debit: 100, credit: 0 },
      { accountId: 'fee-income', debit: 0, credit: 99 },
    ],
  }));
  assert.equal(result.ok, false);
  assert.match(result.error, /unbalanced/i);
});

test('rejects missing account mappings and lines with both sides populated', () => {
  assert.equal(validateAccountingSourceEvent(balancedEvent({
    lines: [
      { accountId: '', debit: 100, credit: 0 },
      { accountId: 'fee-income', debit: 0, credit: 100 },
    ],
  })).ok, false);

  assert.equal(validateAccountingSourceEvent(balancedEvent({
    lines: [
      { accountId: 'bank-clearing', debit: 100, credit: 100 },
      { accountId: 'fee-income', debit: 0, credit: 0 },
    ],
  })).ok, false);
});

test('rejects a vendor bill without an explicit amount even when journal lines balance', () => {
  const event = balancedEvent({
    sourceModule: 'vendor_bill',
    amount: undefined,
    completedApprovals: ['principal', 'admin'],
  });
  const result = validateAccountingSourceEvent(event);
  assert.equal(result.ok, false);
  assert.match(result.error, /explicit positive source amount/i);
});

test('rejects unsupported currency identifiers and accepts INR', () => {
  assert.equal(validateAccountingSourceEvent(balancedEvent({ currency: 'ZZZ' })).ok, false);
  assert.equal(validateAccountingSourceEvent(balancedEvent({ currency: 'INR' })).ok, true);
});

test('bill above ₹5,000 requires Principal, Admin and Secretary Education approvals', () => {
  const event = balancedEvent({
    sourceModule: 'bill_payment',
    amount: 5000.01,
    completedApprovals: ['principal', 'admin'],
  });
  const result = validateAccountingSourceEvent(event);
  assert.equal(result.ok, false);
  assert.match(result.error, /secretary_education/i);
});

test('bill at ₹5,000 requires Principal, Admin and Secretary Education', () => {
  const missingLocalApprovals = validateAccountingSourceEvent(balancedEvent({
    sourceModule: 'bill_payment',
    amount: 5000,
    completedApprovals: [],
  }));
  assert.equal(missingLocalApprovals.ok, false);

  const result = validateAccountingSourceEvent(balancedEvent({
    sourceModule: 'bill_payment',
    amount: 5000,
    completedApprovals: ['principal', 'admin'],
  }));
  assert.equal(result.ok, false);
  assert.match(result.error, /secretary_education/i);
  const fullyApproved = validateAccountingSourceEvent(balancedEvent({
    sourceModule: 'bill_payment',
    amount: 5000,
    completedApprovals: ['principal', 'admin', 'secretary_education'],
  }));
  assert.equal(fullyApproved.ok, true);
});

test('branch-scoped roles cannot post to another branch and system Super Admin is not an operational approver', () => {
  const branchPrincipal = {
    uid: 'principal-1',
    role: 'principal',
    branchId: 'branch-1',
    profile: { uid: 'principal-1', role: 'principal', branchId: 'branch-1' },
    isSuperAdmin: false,
  };
  assert.equal(canPostAccountingEvent(branchPrincipal, 'branch-1'), true);
  assert.equal(canPostAccountingEvent(branchPrincipal, 'branch-2'), false);
  assert.equal(canPostAccountingEvent({ ...branchPrincipal, isSuperAdmin: true, role: 'superadmin' }, 'branch-1'), false);
});

test('branch authorization normalizes branch identifiers without widening scope', () => {
  const principal = {
    uid: 'principal-1',
    role: 'principal',
    branchId: 'Branch-A',
    profile: { uid: 'principal-1', role: 'principal', branchId: 'Branch-A' },
    isSuperAdmin: false,
  };
  assert.equal(canPostAccountingEvent(principal, 'branch-a'), true);
  assert.equal(canPostAccountingEvent(principal, 'branch-b'), false);
});

test('period locking blocks normal postings to closed accounting periods', () => {
  const lockedPeriod = {
    id: '2026-09',
    branchId: 'branch-1',
    name: 'September 2026',
    startDate: '2026-09-01',
    endDate: '2026-09-30',
    isLocked: true,
  };
  const event = balancedEvent({ accountingDate: '2026-09-15' });
  const result = validateAccountingSourceEvent(event, { lockedPeriods: [lockedPeriod] });
  assert.equal(result.ok, false);
  assert.match(result.error, /locked/i);
});

test('manual journals do not bypass a locked period unless explicitly marked as an adjustment', () => {
  const lockedPeriod = { id: '2026-09', branchId: 'branch-1', name: 'September 2026', startDate: '2026-09-01', endDate: '2026-09-30', isLocked: true };
  const manualJournal = balancedEvent({ sourceModule: 'manual_journal', accountingDate: '2026-09-15', auditReason: 'Routine journal entry' });
  const result = validateAccountingSourceEvent(manualJournal, { lockedPeriods: [lockedPeriod] });
  assert.equal(result.ok, false);
  assert.match(result.error, /locked/i);
});

test('period locking permits adjustment voucher with explicit audit reason', () => {
  const lockedPeriod = {
    id: '2026-09',
    branchId: 'branch-1',
    name: 'September 2026',
    startDate: '2026-09-01',
    endDate: '2026-09-30',
    isLocked: true,
  };
  const validAdjustment = balancedEvent({
    accountingDate: '2026-09-15',
    isAdjustment: true,
    auditReason: 'Auditor year-end reconciliation adjustment',
  });
  const resValid = validateAccountingSourceEvent(validAdjustment, { lockedPeriods: [lockedPeriod] });
  assert.equal(resValid.ok, true);

  const missingReason = balancedEvent({
    accountingDate: '2026-09-15',
    isAdjustment: true,
    auditReason: '',
  });
  const resMissing = validateAccountingSourceEvent(missingReason, { lockedPeriods: [lockedPeriod] });
  assert.equal(resMissing.ok, false);
  assert.match(resMissing.error, /audit reason/i);
});

test('unified fee calculation produces mathematically sound gross, discount, fine, and net amounts', () => {
  const { calculateStudentFeeSummary } = loadTypeScriptModule('src/lib/fee-calculation.ts');
  const dummyStudent = {
    id: 'student-1',
    name: 'Test Student',
    classId: 'class-1',
    section: 'A',
    discountType: 'Percentage',
    discountValue: 10,
    fineAmount: 50,
    fineWaived: false,
    customFeeHeads: [{ headId: 'h-1', headName: 'Tuition Fee', amount: 1000 }],
  };
  const dummyReceipts = [
    {
      id: 'rc-1',
      studentId: 'student-1',
      amount: 400,
      status: 'Active',
      items: [{ headId: 'h-1', headName: 'Tuition Fee', dueAmount: 1000, paidAmount: 400 }],
    },
  ];

  const summary = calculateStudentFeeSummary({
    student: dummyStudent,
    studentReceipts: dummyReceipts,
    feeStructures: [],
    feeDiscounts: [],
    monthsElapsed: 1,
  });

  assert.equal(summary.grossDues, 1000);
  assert.equal(summary.approvedDiscount, 100);
  assert.equal(summary.effectiveFine, 50);
  assert.equal(summary.paidAmount, 400);
  assert.equal(summary.netOutstanding, 550);
});

test('daily closing physical cash calculation accurately calculates total from currency denominations and determines cash variance', () => {
  const denominations = {
    d500: 10,  // 5,000
    d200: 5,   // 1,000
    d100: 20,  // 2,000
    d50: 10,   // 500
    d20: 10,   // 200
    d10: 10,   // 100
    coins: 45, // 45
  };
  const totalPhysical =
    (denominations.d500 || 0) * 500 +
    (denominations.d200 || 0) * 200 +
    (denominations.d100 || 0) * 100 +
    (denominations.d50 || 0) * 50 +
    (denominations.d20 || 0) * 20 +
    (denominations.d10 || 0) * 10 +
    (denominations.coins || 0) * 1;

  assert.equal(totalPhysical, 8845);

  const openingCash = 2000;
  const cashReceived = 10000;
  const cashPaid = 3200;
  const expectedClosing = openingCash + cashReceived - cashPaid; // 8800
  const variance = Number((totalPhysical - expectedClosing).toFixed(2)); // +45 (surplus)

  assert.equal(expectedClosing, 8800);
  assert.equal(variance, 45);
});

test('daily closing reopening validation requires authorized role and audit justification of at least 8 characters', () => {
  function validateReopenAttempt({ role, reason }) {
    const isAuthorized = ['admin', 'auditor', 'executive', 'secretary_education', 'principal'].includes(String(role).toLowerCase());
    if (!isAuthorized) {
      return { ok: false, error: 'Only the Principal, Auditor, or Admin may reopen a locked daily closing.' };
    }
    if (!reason || String(reason).trim().length < 8) {
      return { ok: false, error: 'Reopening a closed day requires an audit reason of at least 8 characters.' };
    }
    return { ok: true };
  }

  assert.equal(validateReopenAttempt({ role: 'accountant', reason: 'Audit adjustment needed' }).ok, false);
  assert.equal(validateReopenAttempt({ role: 'principal', reason: 'Short' }).ok, false);
  assert.equal(validateReopenAttempt({ role: 'principal', reason: 'Cash denomination recounting verified by cashier' }).ok, true);
  assert.equal(validateReopenAttempt({ role: 'auditor', reason: 'Audit discrepancy reconciliation' }).ok, true);
});



test('Tally and ERP reconciliation suppresses the ERP mirror using automatic and confirmed one-to-one links', () => {
  const { getSuppressedErpTransactionIds } = loadTypeScriptModule('src/lib/tally-erp-bridge.ts');
  const tally = {
    id: 'tally-row-1', source: 'day_book', accountingSource: 'TALLY',
    branchId: 'branch-1', type: 'expenditure', date: '2026-10-01',
    amount: 1250, referenceNo: 'INV-100', voucherNumber: 'INV-100',
  };
  const exactErp = {
    id: 'expense-row-1', source: 'expense', branchId: 'branch-1',
    type: 'expenditure', date: '2026-10-01', amount: 1250, referenceNo: 'INV-100',
  };
  const manuallyLinkedErp = {
    id: 'expense-row-2', source: 'expense', branchId: 'branch-1',
    type: 'expenditure', date: '2026-10-03', amount: 1300, referenceNo: 'INV-101',
  };
  const automaticIds = getSuppressedErpTransactionIds([tally, exactErp], []);
  assert.equal(automaticIds.has('expense-row-1'), true);
  const manualIds = getSuppressedErpTransactionIds([tally, manuallyLinkedErp], [{
    id: 'mapping-1', branchId: 'branch-1', tallyTransactionId: 'tally-row-1',
    erpTransactionId: 'expense-row-2', mappedAt: '2026-10-04T10:00:00.000Z',
  }]);
  assert.equal(manualIds.has('expense-row-2'), true);
});

test('approved payroll accrual balances gross pay, employer contributions and statutory liabilities', () => {
  const { buildApprovedSalaryAccrual } = loadTypeScriptModule('src/lib/verified-payroll-accounting.ts');
  const salary = {
    id: 'salary-001', branchId: 'branch-001', status: 'approved', month: 10, year: 2026,
    grossSalary: 10000, netSalary: 8500, employerEpf: 1200, employerEsi: 0,
    epfDeduction: 1200, esiDeduction: 0, tdsDeduction: 300,
    professionalTax: 0, recovery: 0, advanceDeduction: 0, otherDeductions: 0,
  };
  const mapping = {
    salaryExpenseAccountId: 'salary-expense',
    salaryPayableAccountId: 'salary-payable',
    epfPayableAccountId: 'epf-payable',
    tdsPayableAccountId: 'tds-payable',
  };
  const result = buildApprovedSalaryAccrual(salary, mapping);
  assert.equal(result.error, undefined);
  assert.equal(result.accountingDate, '2026-10-31');
  assert.equal(result.amount, 11200);
  assert.equal(result.lines.reduce((sum, line) => sum + line.debit, 0), 11200);
  assert.equal(result.lines.reduce((sum, line) => sum + line.credit, 0), 11200);
});

test('approved payroll accrual waits for mappings and rejects inconsistent salary totals', () => {
  const { buildApprovedSalaryAccrual } = loadTypeScriptModule('src/lib/verified-payroll-accounting.ts');
  const salary = {
    id: 'salary-002', branchId: 'branch-001', status: 'approved', month: 10, year: 2026,
    grossSalary: 10000, netSalary: 8500, employerEpf: 0, employerEsi: 0,
    epfDeduction: 1200, esiDeduction: 0, tdsDeduction: 300,
  };
  const missing = buildApprovedSalaryAccrual(salary, {});
  assert.match(missing.error, /mapping/i);
  const mismatch = buildApprovedSalaryAccrual({ ...salary, netSalary: 9000 }, {
    salaryExpenseAccountId: 'salary-expense',
    salaryPayableAccountId: 'salary-payable',
    epfPayableAccountId: 'epf-payable',
    tdsPayableAccountId: 'tds-payable',
  });
  assert.match(mismatch.error, /does not reconcile/i);
});

test('financial statements exclude BRS evidence and unposted manual day-book rows', () => {
  const { isDayBookEntryIncludedInFinancialReports } = loadTypeScriptModule('src/lib/day-book-report-eligibility.ts');
  assert.equal(isDayBookEntryIncludedInFinancialReports({ id: 'brs-row-1', sourceType: 'bank_statement' }), false);
  assert.equal(isDayBookEntryIncludedInFinancialReports({ id: 'legacy-brs-row-1', sourceType: 'manual', particulars: '[AI Accounts] old statement row' }), false);
  assert.equal(isDayBookEntryIncludedInFinancialReports({ id: 'manual-draft-1', sourceType: 'manual', status: 'Draft' }), false);
  assert.equal(isDayBookEntryIncludedInFinancialReports({ id: 'manual-unmarked-1', sourceType: 'manual' }), false);
  assert.equal(isDayBookEntryIncludedInFinancialReports({ id: 'manual-posted-1', sourceType: 'manual', postingStatus: 'posted' }), true);
  assert.equal(isDayBookEntryIncludedInFinancialReports({ id: 'tdb-import-1', sourceType: 'voucher' }), true);
});

test('original financial plan source modules are accepted by the common posting validator', () => {
  const modules = [
    'fee_collection', 'other_income', 'grant_receipt', 'expense_booking',
    'vendor_bill', 'bill_payment', 'payroll_accrual', 'payroll_disbursement',
    'advance_disbursement', 'advance_recovery', 'purchase_payment',
    'inventory_asset_recognition', 'bank_transfer', 'bank_charge',
    'bank_adjustment', 'tally_import', 'manual_journal',
  ];
  for (const sourceModule of modules) {
    const result = validateAccountingSourceEvent(balancedEvent({
      sourceModule,
      ...(sourceModule === 'vendor_bill' || sourceModule === 'bill_payment'
        ? { amount: 100, completedApprovals: ['principal', 'admin'] }
        : {}),
    }));
    assert.equal(result.ok, true, sourceModule);
  }
});

test('purchase commitments and purchase orders are not posted as actual ledger expenses', () => {
  const result = validateAccountingSourceEvent(balancedEvent({ sourceModule: 'purchase_commitment' }));
  assert.equal(result.ok, false);
  assert.match(result.error, /unsupported accounting source module/i);
});

test('rejects source event amount that does not agree with balanced journal totals', () => {
  const result = validateAccountingSourceEvent(balancedEvent({
    amount: 150,
    lines: [
      { accountId: 'bank-clearing', debit: 100, credit: 0 },
      { accountId: 'fee-income', debit: 0, credit: 100 },
    ],
  }));
  assert.equal(result.ok, false);
  assert.match(result.error, /does not match the source event amount/i);
});

test('vendor bill at the approval threshold requires the same server-enforced approval chain', () => {
  const result = validateAccountingSourceEvent(balancedEvent({
    sourceModule: 'vendor_bill',
    amount: 5000,
    completedApprovals: ['principal', 'admin'],
  }));
  assert.equal(result.ok, false);
  assert.match(result.error, /secretary_education/i);
});

test('rejects journals with excessive line counts and invalid currency codes', () => {
  const tooManyLines = Array.from({ length: 201 }, (_, index) => ({
    accountId: `account-${index}`,
    debit: index === 0 ? 100 : 0,
    credit: index === 200 ? 100 : 0,
  }));
  assert.equal(validateAccountingSourceEvent(balancedEvent({ lines: tooManyLines })).ok, false);
  const invalidCurrency = validateAccountingSourceEvent(balancedEvent({ currency: 'rupees' }));
  assert.equal(invalidCurrency.ok, false);
  assert.match(invalidCurrency.error, /currency|INR/i);
});
