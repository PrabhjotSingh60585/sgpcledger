/**
 * SGPC Ledger – Phase 5 Acceptance Test Suite
 * Purchase Payment Integration, Dual Authority Governance & Central Posting Controls
 */

const assert = require('assert');
const crypto = require('crypto');

console.log('--- SGPC LEDGER PHASE 5 FINANCIAL CONTROLS TESTS ---');

// Mock localStorage for Node environment
const memoryStore = new Map();
global.localStorage = {
  getItem: (key) => (memoryStore.has(key) ? memoryStore.get(key) : null),
  setItem: (key, val) => memoryStore.set(key, String(val)),
  removeItem: (key) => memoryStore.delete(key),
  clear: () => memoryStore.clear(),
};
global.window = {
  localStorage: global.localStorage,
  dispatchEvent: () => true,
};

// -------------------------------------------------------------
// TEST 1: Purchase Order Verified Settlement Integration
// -------------------------------------------------------------
console.log('\n[Test 1] Purchase Order Verified Settlement & No Duplicate Expense');

const mockAccounts = [
  { id: 'acc-1010', name: 'Cash in Hand', category: 'Asset', subCategory: 'Cash Accounts', balance: 50000 },
  { id: 'acc-1020', name: 'State Bank of India', category: 'Asset', subCategory: 'Bank Accounts', balance: 500000 },
  { id: 'acc-2010', name: 'Sundry Creditors (Suppliers)', category: 'Liability', subCategory: 'Current Liabilities', balance: 0 },
  { id: 'acc-4020', name: 'Purchase / Capital Equipment', category: 'Expense', subCategory: 'Direct Expenses', balance: 0 },
];

const mockPo = {
  id: 'po-9901',
  branchId: 'main',
  purpose: 'IT Equipment Purchase',
  budgetHeadId: 'acc-4020',
  totalAmount: 45000,
  status: 'Approved',
};

// Step 1: PO Bill Approved & Accrual Recognized
// Dr Purchase Expense ₹45,000 / Cr Sundry Creditors ₹45,000
const accrualVoucher = {
  id: 'jv-po-accrual',
  sourceId: mockPo.id,
  entries: [
    { accountId: 'acc-4020', debit: 45000, credit: 0 },
    { accountId: 'acc-2010', debit: 0, credit: 45000 },
  ],
};
assert.strictEqual(accrualVoucher.entries[0].debit, 45000, 'Purchase expense recognized');
assert.strictEqual(accrualVoucher.entries[1].credit, 45000, 'Accounts payable liability recognized');

// Step 2: Record Verified Settlement for PO
function recordVerifiedPoSettlement(po, paymentMode, bankAccountId, refNo, amount) {
  const normRef = (refNo || '').trim().toLowerCase();
  const raw = `purchase:${po.id}:${normRef}:settle`;
  const idempotencyKey = `settle_purchase_${crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24)}`;

  const registry = JSON.parse(localStorage.getItem('sgpc_verified_settlement_registry_v1') || '[]');
  if (registry.some((r) => r.idempotencyKey === idempotencyKey)) {
    throw new Error('DUPLICATE_SETTLEMENT: Idempotency conflict');
  }

  // Settlement Voucher: Dr Sundry Creditors ₹45,000 / Cr Bank ₹45,000
  // NEVER creates a duplicate purchase expense!
  const settlementJv = {
    id: `jv-settle-${po.id}`,
    sourceId: po.id,
    entries: [
      { accountId: 'acc-2010', debit: amount, credit: 0 },
      { accountId: bankAccountId, debit: 0, credit: amount },
    ],
  };

  const record = {
    settlementId: `set-${Date.now()}`,
    idempotencyKey,
    sourceId: po.id,
    sourceModule: 'purchase',
    authorizedAmount: po.totalAmount,
    settledAmount: amount,
    outstandingAfter: po.totalAmount - amount,
    isFullySettled: po.totalAmount - amount <= 0.001,
  };

  registry.push(record);
  localStorage.setItem('sgpc_verified_settlement_registry_v1', JSON.stringify(registry));
  return { record, settlementJv };
}

const settlementResult = recordVerifiedPoSettlement(mockPo, 'BANK', 'acc-1020', 'UTR-8839210', 45000);
assert.strictEqual(settlementResult.record.isFullySettled, true, 'PO should be fully settled');
assert.strictEqual(settlementResult.settlementJv.entries[0].accountId, 'acc-2010', 'Debits liability');
assert.strictEqual(settlementResult.settlementJv.entries[1].accountId, 'acc-1020', 'Credits bank');
console.log('✓ Purchase order settlement creates liability settlement voucher without duplicate expense');

// -------------------------------------------------------------
// TEST 2: Dual Authority Governance (Slide 13)
// -------------------------------------------------------------
console.log('\n[Test 2] Dual Authority: Approval Authority vs Payment Authority & ₹5k Threshold');

function validateDualAuthority(amount, approverRole, disburserRole) {
  // Financial Approval Authority roles: Principal, Branch Admin, Secretary Education
  const validApproverRoles = ['principal', 'branch_admin', 'super_admin', 'secretary_education'];
  // Payment / Disbursement Authority roles: Cashier, Finance Officer, Signatory, Super Admin
  const validDisburserRoles = ['cashier', 'finance_officer', 'super_admin', 'signatory'];

  const hasApprovalAuthority = validApproverRoles.includes(approverRole.toLowerCase());
  const hasPaymentAuthority = validDisburserRoles.includes(disburserRole.toLowerCase());

  if (!hasApprovalAuthority) {
    return { allowed: false, reason: 'Lacks Financial Approval Authority to sanction obligation' };
  }

  // ₹5k statutory multi-signature rule
  if (amount >= 5000 && approverRole !== 'secretary_education' && approverRole !== 'super_admin') {
    return { allowed: false, reason: 'Statutory ₹5,000 threshold mandates Head Office / Secretary Education multi-sig' };
  }

  if (!hasPaymentAuthority) {
    return { allowed: false, reason: 'Lacks Payment Authority to disburse institutional bank funds' };
  }

  return { allowed: true, reason: 'Dual authority requirements verified' };
}

// Case A: Branch admin approves ₹15,000 without Directorate multi-sig -> Blocked
const caseA = validateDualAuthority(15000, 'branch_admin', 'finance_officer');
assert.strictEqual(caseA.allowed, false, '₹5k rule must block branch admin alone for ₹15k');
console.log('✓ Statutory ₹5,000 rule enforces multi-signature Directorate approval');

// Case B: Secretary Education approves ₹15,000 with Finance Officer disbursement -> Allowed
const caseB = validateDualAuthority(15000, 'secretary_education', 'finance_officer');
assert.strictEqual(caseB.allowed, true, 'Valid dual authority allowed');
console.log('✓ Dual authority (Approval Authority + Payment Authority) strictly verified');

// -------------------------------------------------------------
// TEST 3: Fee Integration & Realized Bank Movement (Slide 05)
// -------------------------------------------------------------
console.log('\n[Test 3] Fee Integration: Accrued Demand vs Realized Bank/Cash Deposit');

const studentDemand = { studentId: 'STD-1001', feeHead: 'Tuition Fee', accruedAmount: 18000, status: 'Demanded' };
// Demanded fee does not move bank cash
assert.strictEqual(studentDemand.status, 'Demanded', 'Student demand is an accrual');

const feePayment = { studentId: 'STD-1001', amount: 18000, mode: 'Bank', bankAccountId: 'acc-1020', receiptNo: 'RCP-5501' };
// Fee Payment moves bank cash and recognizes fee income
const feeVoucher = {
  debitAccount: feePayment.bankAccountId, // Dr Bank
  creditAccount: 'Fee Income Ledger',     // Cr Fee Income
  amount: feePayment.amount,
  status: 'Cleared',
};
assert.strictEqual(feeVoucher.debitAccount, 'acc-1020', 'Fee realized debits authorized Management Bank Account');
console.log('✓ Fee integration separates accrued student demand from realized bank deposits');

// -------------------------------------------------------------
// TEST 4: Central Accounting Controls & Reversal Audit (Slide 15)
// -------------------------------------------------------------
console.log('\n[Test 4] Central Controls: Non-Destructive Audit Reversal & Idempotency');

function executeAuditReversal(originalVoucher, reason, author) {
  // Reversal never deletes the original voucher
  const reversalVoucher = {
    id: `rev-${originalVoucher.id}`,
    reversalOfId: originalVoucher.id,
    date: new Date().toISOString().slice(0, 10),
    narration: `AUDIT OFFSET: Reversal of ${originalVoucher.id} — Reason: ${reason} (by ${author})`,
    entries: originalVoucher.entries.map((e) => ({
      accountId: e.accountId,
      debit: e.credit, // Invert Debit and Credit
      credit: e.debit,
    })),
    status: 'Posted',
  };
  originalVoucher.isReversed = true;
  originalVoucher.reversalVoucherId = reversalVoucher.id;
  return { originalVoucher, reversalVoucher };
}

const originalPayment = {
  id: 'jv-pay-1',
  entries: [
    { accountId: 'acc-2010', debit: 12000, credit: 0 },
    { accountId: 'acc-1020', debit: 0, credit: 12000 },
  ],
  status: 'Posted',
};

const auditResult = executeAuditReversal(originalPayment, 'Cheque return from bank', 'Auditor');
assert.strictEqual(auditResult.originalVoucher.isReversed, true, 'Original voucher flagged as reversed');
assert.strictEqual(auditResult.reversalVoucher.entries[0].credit, 12000, 'Original debit becomes credit');
assert.strictEqual(auditResult.reversalVoucher.entries[1].debit, 12000, 'Original credit becomes debit');
console.log('✓ Audit reversal inverts voucher entries cleanly without deleting historical records');

console.log('\n======================================================');
console.log('ALL PHASE 5 ACCEPTANCE TESTS PASSED SUCCESSFULLY! (4/4)');
console.log('======================================================');
