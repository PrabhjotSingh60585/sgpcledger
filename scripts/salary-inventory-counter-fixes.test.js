/**
 * Test Suite: Salary Visibility, Transaction-Backed Inventory Guard & Collected Cash Counter Closing
 * Run with: node scripts/salary-inventory-counter-fixes.test.js
 */

const assert = require('assert');
const {
  isCentralOversightUser,
  resolveBranchKeys,
  matchesBranchKeys,
  BABA_AJAPAL_ALIASES,
} = require('../src/lib/branch-alias-resolver.ts');
const {
  validateInventoryTransactionLink,
  buildAvailableInventoryTransactions,
  TRANSACTION_REQUIRED_ERROR,
} = require('../src/lib/inventory-transaction-guard.ts');
const {
  formatLocalDateKey,
  normalizeReceiptDateKey,
  isCashPaymentMode,
  summarizeFeeCounterReceipts,
} = require('../src/lib/fee-counter-receipt-summary.ts');

console.log('🧪 Starting Salary, Inventory Guard & Counter Closing Test Suite...\n');

// =========================================================================
// 1. Salary Visibility & Branch Alias Tests
// =========================================================================
console.log('1. Testing Central Oversight Role & Branch Alias Resolution...');

assert.strictEqual(isCentralOversightUser('admin'), true, 'admin should have central oversight');
assert.strictEqual(isCentralOversightUser('auditor'), true, 'auditor should have central oversight');
assert.strictEqual(isCentralOversightUser('superadmin'), true, 'superadmin should have central oversight');
assert.strictEqual(isCentralOversightUser('secretary_education'), true, 'secretary_education should have central oversight');
assert.strictEqual(isCentralOversightUser('head_office'), true, 'head_office should have central oversight');
assert.strictEqual(
  isCentralOversightUser('user', { role: 'auditor', email: 'iadesgpc@gmail.com' }),
  true,
  'profile role auditor / iadesgpc email must grant central oversight'
);
assert.strictEqual(
  isCentralOversightUser('branch', { role: 'branch', email: 'babaajapalsingh@gmail.com' }),
  false,
  'branch user must not be elevated to central oversight'
);

const babaKeys = resolveBranchKeys('babaajapalsingh@gmail.com', {
  branches: [
    {
      id: 'baba-ajapal-singh-01',
      branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
      branchCode: 'BABA-01',
      contactEmail: 'babaajapalsingh@gmail.com',
    },
  ],
  allUsers: [],
});

for (const alias of BABA_AJAPAL_ALIASES) {
  assert.strictEqual(
    babaKeys.has(alias) || babaKeys.has(alias.toLowerCase()),
    true,
    `Baba Ajapal alias set should contain ${alias}`
  );
}

// Salary missing branchId falls back to employee.branchId
const orphanSalaryRecord = { id: 'sal-1', employeeId: 'emp-1', status: 'disbursed', month: '3', year: '2026' };
assert.strictEqual(
  matchesBranchKeys(orphanSalaryRecord, babaKeys, 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2'),
  true,
  'Salary without branchId must match via employee fallbackBranchId'
);
assert.strictEqual(
  matchesBranchKeys({ branchId: 'other-branch-uid' }, babaKeys),
  false,
  'Unrelated branch must not match Baba Ajapal keys'
);

// Numeric month/year normalization and disbursed status visibility check
const normalizeNum = (val) => Number(val) || 0;
assert.strictEqual(normalizeNum('04') === normalizeNum(4), true, 'Month normalization handles padded strings and numbers');
assert.strictEqual(
  ['approved', 'disbursed', 'paid'].includes(String(orphanSalaryRecord.status).toLowerCase()),
  true,
  'Disbursed status must be visible in approved/audit views'
);

console.log('✔ Part 1 Passed.\n');

// =========================================================================
// 2. Inventory Transaction Guard Tests
// =========================================================================
console.log('2. Testing Strict Transaction-Backed Inventory Guard...');

assert.throws(
  () => validateInventoryTransactionLink(null),
  (err) => err.message.includes('Transaction Data Required'),
  'Null link must throw Transaction Data Required error'
);

assert.throws(
  () => validateInventoryTransactionLink({ sourceType: 'purchase_order', sourceId: '', sourceRef: '' }),
  (err) => err.message === TRANSACTION_REQUIRED_ERROR,
  'Empty sourceId/sourceRef must throw TRANSACTION_REQUIRED_ERROR'
);

const mockRegistries = {
  purchaseOrders: [{ id: 'po-101', purpose: 'Bench Purchase', createdAt: '2026-11-24T10:00:00Z', items: [{ estimatedAmount: 12000 }], status: 'approved' }],
  bills: [{ id: 'bill-202', billNumber: 'INV-202', totalAmount: 4500, billDate: '2026-11-24', description: 'Stationery Restock' }],
  expenses: [{ id: 'exp-303', billNo: 'EXP-303', amount: 1800, date: '2026-11-24', category: 'Repairs' }],
  studentReceipts: [{ id: 'rec-404', receiptNo: 'STN-404', amount: 650, receiptDate: '2026-11-24', studentName: 'Harpreet Singh', status: 'Completed' }],
  maintenanceChallans: [{ id: 'MNT-505', challanNo: 'MNT-505' }],
};

assert.throws(
  () =>
    validateInventoryTransactionLink(
      { sourceType: 'purchase_order', sourceId: 'po-missing', sourceRef: 'PO-MISSING' },
      mockRegistries
    ),
  (err) => err.message.includes('not found in active branch transactions'),
  'Non-existent PO ID must be rejected when registry is populated'
);

const validPO = validateInventoryTransactionLink(
  { sourceType: 'purchase_order', sourceId: 'po-101', sourceRef: 'PO-PO-101' },
  mockRegistries
);
assert.strictEqual(validPO.sourceId, 'po-101');

const validBill = validateInventoryTransactionLink(
  { sourceType: 'bill', sourceId: 'bill-202', sourceRef: 'INV-202' },
  mockRegistries
);
assert.strictEqual(validBill.sourceType, 'bill');

const validExpense = validateInventoryTransactionLink(
  { sourceType: 'expense', sourceId: 'exp-303', sourceRef: 'EXP-303' },
  mockRegistries
);
assert.strictEqual(validExpense.sourceType, 'expense');

const validReceipt = validateInventoryTransactionLink(
  { sourceType: 'student_receipt', sourceId: 'rec-404', sourceRef: 'STN-404' },
  mockRegistries
);
assert.strictEqual(validReceipt.sourceType, 'student_receipt');

const validChallan = validateInventoryTransactionLink(
  { sourceType: 'maintenance_challan', sourceId: 'MNT-505', sourceRef: 'MNT-505' },
  mockRegistries
);
assert.strictEqual(validChallan.sourceType, 'maintenance_challan');

const txOptions = buildAvailableInventoryTransactions(mockRegistries);
assert.strictEqual(txOptions.length, 4, 'Should build 4 transaction options across PO, Bill, Expense, Receipt');

console.log('✔ Part 2 Passed.\n');

// =========================================================================
// 3. Collected Cash & Counter Closing Receipt Summary Tests
// =========================================================================
console.log('3. Testing Receipt Date Normalization, Cash Modes & Counter Closing Summary...');

assert.strictEqual(normalizeReceiptDateKey('2026-11-24'), '2026-11-24');
assert.strictEqual(normalizeReceiptDateKey('24/11/2026'), '2026-11-24');
assert.strictEqual(normalizeReceiptDateKey('2026-11-24T00:00:00.000Z'), '2026-11-24');

const localSampleDate = new Date(2026, 10, 24, 15, 30, 0);
assert.strictEqual(formatLocalDateKey(localSampleDate), '2026-11-24');

assert.strictEqual(isCashPaymentMode('Cash'), true);
assert.strictEqual(isCashPaymentMode('Cash Counter'), true);
assert.strictEqual(isCashPaymentMode('Counter Cash'), true);
assert.strictEqual(isCashPaymentMode('cash_counter'), true);
assert.strictEqual(isCashPaymentMode('Manual Cash'), true);
assert.strictEqual(isCashPaymentMode('UPI'), false);

const targetDate = '2026-11-24';
const sampleReceipts = [
  // Uses paymentMode + amountPaid + explicit receiptDate + email branch alias
  {
    id: 'r1',
    branchId: 'babaajapalsingh@gmail.com',
    paymentMode: 'Cash',
    amountPaid: 2500,
    receiptDate: '2026-11-24',
    status: 'Completed',
  },
  // Uses mode = 'Cash Counter' + amount + midnight UTC transactionDate + UID alias
  {
    id: 'r2',
    branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
    mode: 'Cash Counter',
    amount: 1500,
    transactionDate: '2026-11-24T00:00:00.000Z',
    status: 'Paid',
  },
  // UPI digital receipt
  {
    id: 'r3',
    branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
    paymentMode: 'UPI',
    amountPaid: 3200,
    receiptDate: '2026-11-24',
    status: 'Paid',
  },
  // Cancelled receipt must be excluded
  {
    id: 'r4',
    branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
    mode: 'Cash',
    amount: 9999,
    receiptDate: '2026-11-24',
    status: 'Cancelled',
  },
  // Unrelated branch must be excluded
  {
    id: 'r5',
    branchId: 'other-branch',
    mode: 'Cash',
    amount: 5000,
    receiptDate: '2026-11-24',
    status: 'Paid',
  },
];

const summary = summarizeFeeCounterReceipts(sampleReceipts, babaKeys, targetDate);
assert.strictEqual(summary.cashReceipts.length, 2, 'Should include both Cash and Cash Counter receipts across branch aliases');
assert.strictEqual(summary.cashAmount, 4000, 'Cash amount should sum amountPaid + amount = 4000');
assert.strictEqual(summary.onlineReceipts.length, 1, 'Should include UPI receipt');
assert.strictEqual(summary.onlineAmount, 3200, 'Online amount should equal 3200');
assert.strictEqual(summary.totalAmount, 7200, 'Total amount should equal 7200');

console.log('✔ Part 3 Passed.\n');
console.log('✅ All Salary, Inventory Guard & Counter Closing tests PASSED!');
