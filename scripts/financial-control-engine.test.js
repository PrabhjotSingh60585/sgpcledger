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
  classifyImportedTransaction,
  runBatchReconciliation,
} = loadTypeScriptModule('src/lib/transaction-matching-engine.ts');

const {
  buildVendorBillAccrualEntry,
  buildVendorBillPaymentEntry,
} = loadTypeScriptModule('src/lib/vendor-bill-accounting-adapter.ts');

const {
  buildAdvanceDisbursementEntry,
  buildAdvanceSettlementEntry,
} = loadTypeScriptModule('src/lib/advance-accounting-adapter.ts');

// --- 1. Transaction Matching Engine Tests ---

test('Transaction Matching Engine: Exact Match identifies matched transaction with high confidence', () => {
  const imported = {
    id: 'imp-101',
    sourceType: 'TALLY',
    date: '2026-10-15',
    amount: 15000,
    type: 'RECEIPT',
    referenceNo: 'REC-2026-001',
    voucherNo: 'V-001',
    accountName: 'Tuition Fee Income',
    branchId: 'branch-nabha',
  };

  const ledgerCandidates = [
    {
      id: 'led-201',
      voucherNumber: 'REC-2026-001',
      referenceNo: 'REC-2026-001',
      date: '2026-10-15',
      amount: 15000,
      type: 'RECEIPT',
      accountName: 'Tuition Fee Income',
      branchId: 'branch-nabha',
      isPosted: true,
    },
  ];

  const result = classifyImportedTransaction(imported, ledgerCandidates);
  assert.equal(result.status, 'Matched');
  assert.equal(result.suggestedAction, 'CONFIRM');
  assert.ok(result.confidenceScore >= 90);
  assert.equal(result.ledger.id, 'led-201');
});

test('Transaction Matching Engine: Detects Amount Mismatch', () => {
  const imported = {
    id: 'imp-102',
    sourceType: 'TALLY',
    date: '2026-10-15',
    amount: 15500, // Differs by 500
    type: 'RECEIPT',
    referenceNo: 'REC-2026-002',
    voucherNo: 'V-002',
    accountName: 'Tuition Fee Income',
    branchId: 'branch-nabha',
  };

  const ledgerCandidates = [
    {
      id: 'led-202',
      voucherNumber: 'REC-2026-002',
      referenceNo: 'REC-2026-002',
      date: '2026-10-15',
      amount: 15000,
      type: 'RECEIPT',
      accountName: 'Tuition Fee Income',
      branchId: 'branch-nabha',
      isPosted: true,
    },
  ];

  const result = classifyImportedTransaction(imported, ledgerCandidates);
  assert.equal(result.status, 'Amount Mismatch');
  assert.equal(result.discrepancies.amountDiff, 500);
});

test('Transaction Matching Engine: Detects Date Mismatch when dates differ significantly', () => {
  const imported = {
    id: 'imp-103',
    sourceType: 'TALLY',
    date: '2026-10-01', // 14 days earlier
    amount: 15000,
    type: 'RECEIPT',
    referenceNo: 'REC-2026-003',
    voucherNo: 'V-003',
    accountName: 'Tuition Fee Income',
    branchId: 'branch-nabha',
  };

  const ledgerCandidates = [
    {
      id: 'led-203',
      voucherNumber: 'REC-2026-003',
      referenceNo: 'REC-2026-003',
      date: '2026-10-15',
      amount: 15000,
      type: 'RECEIPT',
      accountName: 'Tuition Fee Income',
      branchId: 'branch-nabha',
      isPosted: true,
    },
  ];

  const result = classifyImportedTransaction(imported, ledgerCandidates);
  assert.equal(result.status, 'Date Mismatch');
  assert.ok(result.discrepancies.daysDiff > 7);
});

test('Transaction Matching Engine: Detects Account Mismatch', () => {
  const imported = {
    id: 'imp-104',
    sourceType: 'TALLY',
    date: '2026-10-15',
    amount: 15000,
    type: 'RECEIPT',
    referenceNo: 'REC-2026-004',
    voucherNo: 'V-004',
    accountName: 'Development Fund', // Different head
    branchId: 'branch-nabha',
  };

  const ledgerCandidates = [
    {
      id: 'led-204',
      voucherNumber: 'REC-2026-004',
      referenceNo: 'REC-2026-004',
      date: '2026-10-15',
      amount: 15000,
      type: 'RECEIPT',
      accountName: 'Tuition Fee Income',
      branchId: 'branch-nabha',
      isPosted: true,
    },
  ];

  const result = classifyImportedTransaction(imported, ledgerCandidates);
  assert.equal(result.status, 'Account Mismatch');
  assert.equal(result.discrepancies.accountMismatch, true);
});

test('Transaction Matching Engine: Flags Duplicate when already reconciled', () => {
  const imported = {
    id: 'imp-105',
    sourceType: 'TALLY',
    date: '2026-10-15',
    amount: 15000,
    type: 'RECEIPT',
    referenceNo: 'REC-2026-005',
    voucherNo: 'V-005',
    accountName: 'Tuition Fee Income',
    branchId: 'branch-nabha',
  };

  const reconciledSet = new Set(['imp-105']);
  const result = classifyImportedTransaction(imported, [], new Set(), reconciledSet);
  assert.equal(result.status, 'Duplicate');
  assert.equal(result.suggestedAction, 'REJECT');
});

test('Transaction Matching Engine: Flags Unmatched when no candidate exists', () => {
  const imported = {
    id: 'imp-106',
    sourceType: 'TALLY',
    date: '2026-10-15',
    amount: 99999,
    type: 'PAYMENT',
    referenceNo: 'UNMATCHED-999',
    voucherNo: 'V-999',
    accountName: 'Unknown Vendor',
    branchId: 'branch-nabha',
  };

  const result = classifyImportedTransaction(imported, []);
  assert.equal(result.status, 'Unmatched');
  assert.equal(result.suggestedAction, 'CREATE_JOURNAL');
});

test('Transaction Matching Engine: runBatchReconciliation calculates accurate summary', () => {
  const rows = [
    { id: '1', sourceType: 'TALLY', date: '2026-10-01', amount: 1000, type: 'RECEIPT', referenceNo: 'R1' },
    { id: '2', sourceType: 'TALLY', date: '2026-10-02', amount: 2000, type: 'RECEIPT', referenceNo: 'R2' },
  ];
  const ledger = [
    { id: 'L1', date: '2026-10-01', amount: 1000, type: 'RECEIPT', referenceNo: 'R1', isPosted: true },
  ];

  const { summary } = runBatchReconciliation(rows, ledger);
  assert.equal(summary.totalImported, 2);
  assert.equal(summary.matched, 1);
  assert.equal(summary.unmatched, 1);
});

// --- 2. Vendor Bill & Payment Accounting Adapter Tests ---

test('Vendor Bill Adapter: Stage 1 Bill Accrual generates balanced Dr/Cr lines', () => {
  const bill = {
    billId: 'bill-001',
    billNumber: 'INV/2026/89',
    branchId: 'branch-amritsar',
    vendorName: 'Guru Nanak Stationers',
    billDate: '2026-10-20',
    amount: 10000,
    tdsDeduction: 200,
    status: 'approved',
    expenseAccountId: 'exp_stationery',
    vendorPayableAccountId: 'payable_guru_nanak',
    tdsPayableAccountId: 'payable_tds_194c',
  };

  const entry = buildVendorBillAccrualEntry(bill);
  assert.ok(!entry.error);
  assert.equal(entry.amount, 10000);
  assert.equal(entry.lines.length, 3);

  const totalDebit = entry.lines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = entry.lines.reduce((s, l) => s + l.credit, 0);
  assert.equal(totalDebit, 10000);
  assert.equal(totalCredit, 10000);
});

test('Vendor Bill Adapter: Rejects unapproved bill for accrual', () => {
  const bill = {
    billId: 'bill-002',
    billNumber: 'INV/2026/90',
    branchId: 'branch-amritsar',
    vendorName: 'Punjab Hardware',
    billDate: '2026-10-20',
    amount: 5000,
    status: 'draft', // Not approved
    expenseAccountId: 'exp_repairs',
  };

  const entry = buildVendorBillAccrualEntry(bill);
  assert.ok(entry.error);
  assert.match(entry.error, /Only an approved vendor bill/);
});

test('Vendor Bill Adapter: Stage 2 Settlement generates balanced Dr Payable / Cr Bank', () => {
  const payment = {
    paymentId: 'pay-001',
    billId: 'bill-001',
    branchId: 'branch-amritsar',
    paymentDate: '2026-10-25',
    amount: 9800,
    paymentMode: 'BANK',
    bankAccountId: 'bank_sbi_current',
    vendorPayableAccountId: 'payable_guru_nanak',
    referenceNo: 'NEFT-891023',
  };

  const entry = buildVendorBillPaymentEntry(payment);
  assert.ok(!entry.error);
  assert.equal(entry.amount, 9800);
  assert.equal(entry.lines.length, 2);

  const dr = entry.lines.find(l => l.debit > 0);
  const cr = entry.lines.find(l => l.credit > 0);
  assert.equal(dr.accountId, 'payable_guru_nanak');
  assert.equal(dr.debit, 9800);
  assert.equal(cr.accountId, 'bank_sbi_current');
  assert.equal(cr.credit, 9800);
});

// --- 3. Staff Advance Accounting Adapter Tests ---

test('Staff Advance Adapter: Disbursement generates balanced Dr Advance Receivable / Cr Bank', () => {
  const advance = {
    advanceId: 'adv-001',
    advanceNumber: 'ADV/2026/01',
    branchId: 'branch-nabha',
    employeeId: 'emp-101',
    employeeName: 'Harpreet Singh',
    disbursementDate: '2026-10-10',
    amount: 25000,
    paymentMode: 'CHEQUE',
    bankAccountId: 'bank_psb_current',
    advanceReceivableAccountId: 'asset_staff_advances',
    referenceNo: 'CHQ-55012',
  };

  const entry = buildAdvanceDisbursementEntry(advance);
  assert.ok(!entry.error);
  assert.equal(entry.amount, 25000);
  assert.equal(entry.lines.length, 2);

  const dr = entry.lines.find(l => l.debit > 0);
  const cr = entry.lines.find(l => l.credit > 0);
  assert.equal(dr.accountId, 'asset_staff_advances');
  assert.equal(dr.debit, 25000);
  assert.equal(cr.accountId, 'bank_psb_current');
  assert.equal(cr.credit, 25000);
});

test('Staff Advance Adapter: Settlement generates balanced Dr Expense / Cr Advance Receivable', () => {
  const settlement = {
    settlementId: 'settle-001',
    advanceId: 'adv-001',
    advanceNumber: 'ADV/2026/01',
    branchId: 'branch-nabha',
    employeeId: 'emp-101',
    employeeName: 'Harpreet Singh',
    settlementDate: '2026-10-28',
    settledAmount: 25000,
    expenseAccountId: 'exp_sports_equipment',
    advanceReceivableAccountId: 'asset_staff_advances',
    billReference: 'SPORT/INV/441',
  };

  const entry = buildAdvanceSettlementEntry(settlement);
  assert.ok(!entry.error);
  assert.equal(entry.amount, 25000);
  assert.equal(entry.lines.length, 2);

  const dr = entry.lines.find(l => l.debit > 0);
  const cr = entry.lines.find(l => l.credit > 0);
  assert.equal(dr.accountId, 'exp_sports_equipment');
  assert.equal(dr.debit, 25000);
  assert.equal(cr.accountId, 'asset_staff_advances');
  assert.equal(cr.credit, 25000);
});
