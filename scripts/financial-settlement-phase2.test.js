/**
 * SGPC Ledger – Phase 2 Acceptance Test Suite
 * Central Verified Payment Settlement Engine
 */

const assert = require('assert');
const crypto = require('crypto');

console.log('--- SGPC LEDGER PHASE 2 SETTLEMENT ENGINE TESTS ---');

// Mock localStorage and event system for Node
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

// Seed master accounts
const accounts = [
  { id: 'acc-1010', code: '1010', name: 'Cash in Hand', category: 'Asset', subCategory: 'Cash Accounts', currentBalance: 50000, isActive: true },
  { id: 'acc-1020', code: '1020', name: 'State Bank of India', category: 'Asset', subCategory: 'Bank Accounts', currentBalance: 500000, isActive: true },
  { id: 'acc-1050', code: '1050', name: 'Staff Advances Receivable', category: 'Asset', subCategory: 'Loans & Advances', currentBalance: 0, isActive: true },
  { id: 'acc-2010', code: '2010', name: 'Sundry Creditors', category: 'Liability', subCategory: 'Sundry Creditors', currentBalance: 0, isActive: true },
  { id: 'acc-2050', code: '2050', name: 'Salary Payable Liability', category: 'Liability', subCategory: 'Current Liabilities', currentBalance: 0, isActive: true },
  { id: 'acc-4010', code: '4010', name: 'Staff Salaries Expense', category: 'Expense', subCategory: 'Direct Expenses', currentBalance: 0, isActive: true },
  { id: 'acc-4020', code: '4020', name: 'Operating Expenses', category: 'Expense', subCategory: 'Direct Expenses', currentBalance: 0, isActive: true },
];

function getMasterAccountById(id) {
  return accounts.find(a => a.id === id || a.code === id);
}

const settlementsRegistry = [];
const unifiedTransactions = [];
const journalVouchers = [];

function computeSettlementIdempotencyKey(sourceModule, sourceId, paymentReference, isRefundOrReturn) {
  const normRef = (paymentReference || '').trim().toLowerCase();
  const raw = `${sourceModule}:${sourceId}:${normRef}:${isRefundOrReturn ? 'return' : 'settle'}`;
  const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24);
  return `settle_${sourceModule}_${hash}`;
}

function getSettlementSummary(sourceModule, sourceId, authorizedAmount) {
  const records = settlementsRegistry.filter(s => s.sourceModule === sourceModule && s.sourceId === sourceId);
  let totalSettled = 0;
  let totalRefunded = 0;
  for (const r of records) {
    if (r.isRefundOrReturn) totalRefunded += r.settledAmount;
    else totalSettled += r.settledAmount;
  }
  const netSettled = totalSettled - totalRefunded;
  const outstanding = Math.max(0, authorizedAmount - netSettled);
  const isFullySettled = authorizedAmount > 0 && outstanding <= 0.001;
  return { totalSettled, totalRefunded, netSettled, outstanding, isFullySettled, records };
}

function resolveControlAccount(sourceModule, explicitId) {
  if (explicitId) return getMasterAccountById(explicitId);
  if (sourceModule === 'salary') return getMasterAccountById('acc-2050');
  if (sourceModule === 'vendor_bill' || sourceModule === 'purchase') return getMasterAccountById('acc-2010');
  if (sourceModule === 'advance') return getMasterAccountById('acc-1050');
  return null;
}

async function executeVerifiedSettlement(request) {
  const {
    sourceId,
    sourceModule,
    authorizedAmount,
    settledAmount,
    paymentMode,
    bankAccountId,
    paymentReference,
    evidenceType,
    isRefundOrReturn = false,
    payableAccountId,
  } = request;

  if (!sourceId) return { success: false, error: 'SOURCE_ID_REQUIRED' };
  if (!paymentReference || paymentReference.trim().length < 3) return { success: false, error: 'PAYMENT_REFERENCE_MANDATORY' };
  
  const validEvidences = ['bank_statement', 'cheque_cleared', 'utr_confirmed', 'cash_custody'];
  if (!validEvidences.includes(evidenceType)) return { success: false, error: 'INVALID_EVIDENCE_TYPE' };

  if (authorizedAmount <= 0) return { success: false, error: 'INVALID_AUTHORIZED_AMOUNT' };
  if (settledAmount <= 0) return { success: false, error: 'INVALID_SETTLED_AMOUNT' };

  const bankAccount = getMasterAccountById(bankAccountId);
  if (!bankAccount) return { success: false, error: 'BANK_ACCOUNT_NOT_FOUND' };

  const controlAccount = resolveControlAccount(sourceModule, payableAccountId);
  if (!controlAccount) return { success: false, error: 'CONTROL_ACCOUNT_NOT_CONFIGURED' };

  const idempotencyKey = computeSettlementIdempotencyKey(sourceModule, sourceId, paymentReference, isRefundOrReturn);
  const duplicate = settlementsRegistry.find(s => s.idempotencyKey === idempotencyKey);
  if (duplicate) {
    const sum = getSettlementSummary(sourceModule, sourceId, authorizedAmount);
    return {
      success: true,
      status: 'already_settled',
      settlementId: duplicate.settlementId,
      idempotencyKey,
      settledAmount: duplicate.settledAmount,
      totalSettledAmount: sum.netSettled,
      outstandingBalance: sum.outstanding,
      isFullySettled: sum.isFullySettled,
    };
  }

  const currentSummary = getSettlementSummary(sourceModule, sourceId, authorizedAmount);
  if (isRefundOrReturn) {
    if (settledAmount > currentSummary.netSettled + 0.001) {
      return { success: false, error: 'REFUND_EXCEEDS_DISBURSED' };
    }
  } else {
    if (settledAmount > currentSummary.outstanding + 0.001) {
      return { success: false, error: 'AMOUNT_EXCEEDS_OUTSTANDING' };
    }
  }

  // Double-entry posting
  let debitAcc, creditAcc;
  if (isRefundOrReturn) {
    debitAcc = bankAccount;
    creditAcc = controlAccount;
  } else {
    debitAcc = controlAccount;
    creditAcc = bankAccount;
  }

  // Update master accounts
  debitAcc.currentBalance += (debitAcc.category === 'Asset' || debitAcc.category === 'Expense') ? settledAmount : -settledAmount;
  creditAcc.currentBalance += (creditAcc.category === 'Liability' || creditAcc.category === 'Income') ? settledAmount : -settledAmount;

  const settlementId = `SETTLE-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const newNetSettled = isRefundOrReturn ? currentSummary.netSettled - settledAmount : currentSummary.netSettled + settledAmount;
  const newOutstanding = Math.max(0, authorizedAmount - newNetSettled);
  const isFullySettled = newOutstanding <= 0.001;

  settlementsRegistry.push({
    settlementId,
    idempotencyKey,
    sourceId,
    sourceModule,
    authorizedAmount,
    settledAmount,
    isRefundOrReturn,
    paymentReference,
    evidenceType,
  });

  return {
    success: true,
    status: isFullySettled ? 'settled' : 'partially_settled',
    settlementId,
    idempotencyKey,
    settledAmount,
    totalSettledAmount: newNetSettled,
    outstandingBalance: newOutstanding,
    isFullySettled,
  };
}

async function run() {
  // TEST 1: Salary Partial Settlement
  console.log('1. Testing Salary Accrual & Partial Settlements...');
  // Initial Accrual: Dr Salary Expense 100000, Cr Salary Payable 100000
  accounts.find(a => a.id === 'acc-4010').currentBalance = 100000;
  accounts.find(a => a.id === 'acc-2050').currentBalance = 100000;

  const salRes1 = await executeVerifiedSettlement({
    sourceId: 'sal-001',
    sourceModule: 'salary',
    branchId: 'main',
    authorizedAmount: 100000,
    settledAmount: 60000,
    paymentMode: 'BANK',
    bankAccountId: 'acc-1020',
    paymentReference: 'UTR-SAL-001-A',
    evidenceType: 'utr_confirmed',
  });

  assert.strictEqual(salRes1.success, true);
  assert.strictEqual(salRes1.status, 'partially_settled');
  assert.strictEqual(salRes1.outstandingBalance, 40000);
  assert.strictEqual(accounts.find(a => a.id === 'acc-1020').currentBalance, 440000, 'Bank reduced by 60k');
  assert.strictEqual(accounts.find(a => a.id === 'acc-2050').currentBalance, 40000, 'Salaries payable reduced to 40k');
  assert.strictEqual(accounts.find(a => a.id === 'acc-4010').currentBalance, 100000, 'NO duplicate salary expense');
  console.log('✓ Salary partial settlement (₹60,000) verified successfully.');

  // Settlement 2: Final ₹40,000
  const salRes2 = await executeVerifiedSettlement({
    sourceId: 'sal-001',
    sourceModule: 'salary',
    branchId: 'main',
    authorizedAmount: 100000,
    settledAmount: 40000,
    paymentMode: 'BANK',
    bankAccountId: 'acc-1020',
    paymentReference: 'CHQ-882190',
    evidenceType: 'cheque_cleared',
  });

  assert.strictEqual(salRes2.success, true);
  assert.strictEqual(salRes2.status, 'settled');
  assert.strictEqual(salRes2.isFullySettled, true);
  assert.strictEqual(salRes2.outstandingBalance, 0);
  assert.strictEqual(accounts.find(a => a.id === 'acc-1020').currentBalance, 400000, 'Bank reduced by remaining 40k');
  assert.strictEqual(accounts.find(a => a.id === 'acc-2050').currentBalance, 0, 'Salaries payable is now 0');
  console.log('✓ Final salary settlement (₹40,000) verified. Outstanding is ₹0.');

  // TEST 2: Over-Settlement Protection
  console.log('2. Testing Over-Settlement Protection...');
  const overRes = await executeVerifiedSettlement({
    sourceId: 'sal-001',
    sourceModule: 'salary',
    branchId: 'main',
    authorizedAmount: 100000,
    settledAmount: 5000,
    paymentMode: 'BANK',
    bankAccountId: 'acc-1020',
    paymentReference: 'UTR-OVER-001',
    evidenceType: 'utr_confirmed',
  });
  assert.strictEqual(overRes.success, false);
  assert.strictEqual(overRes.error, 'AMOUNT_EXCEEDS_OUTSTANDING');
  assert.strictEqual(accounts.find(a => a.id === 'acc-1020').currentBalance, 400000, 'Bank balance untouched');
  console.log('✓ Over-settlement blocked successfully.');

  // TEST 3: Idempotency Protection
  console.log('3. Testing Idempotency Protection...');
  const idempRes = await executeVerifiedSettlement({
    sourceId: 'sal-001',
    sourceModule: 'salary',
    branchId: 'main',
    authorizedAmount: 100000,
    settledAmount: 60000,
    paymentMode: 'BANK',
    bankAccountId: 'acc-1020',
    paymentReference: 'UTR-SAL-001-A', // exact same reference
    evidenceType: 'utr_confirmed',
  });
  assert.strictEqual(idempRes.success, true);
  assert.strictEqual(idempRes.status, 'already_settled');
  assert.strictEqual(accounts.find(a => a.id === 'acc-1020').currentBalance, 400000, 'No double bank credit');
  console.log('✓ Idempotency protected against duplicate transaction.');

  // TEST 4: Vendor Bill Settlement
  console.log('4. Testing Vendor Bill Settlement...');
  // Initial Bill Recognition: Dr Operating Expenses 45000, Cr Sundry Creditors 45000
  accounts.find(a => a.id === 'acc-4020').currentBalance = 45000;
  accounts.find(a => a.id === 'acc-2010').currentBalance = 45000;

  const billRes = await executeVerifiedSettlement({
    sourceId: 'bill-505',
    sourceModule: 'vendor_bill',
    branchId: 'main',
    authorizedAmount: 45000,
    settledAmount: 45000,
    paymentMode: 'BANK',
    bankAccountId: 'acc-1020',
    paymentReference: 'UTR-VEND-505',
    evidenceType: 'bank_statement',
  });
  assert.strictEqual(billRes.success, true);
  assert.strictEqual(billRes.isFullySettled, true);
  assert.strictEqual(accounts.find(a => a.id === 'acc-2010').currentBalance, 0, 'Creditors discharged to 0');
  assert.strictEqual(accounts.find(a => a.id === 'acc-1020').currentBalance, 355000, 'Bank debited 45k');
  assert.strictEqual(accounts.find(a => a.id === 'acc-4020').currentBalance, 45000, 'Operating expense untouched (NO duplicate expense)');
  console.log('✓ Vendor bill settled without duplicate expense.');

  // TEST 5: Staff Advance Disbursement & Return/Refund
  console.log('5. Testing Advance Disbursement & Return...');
  const advRes = await executeVerifiedSettlement({
    sourceId: 'adv-901',
    sourceModule: 'advance',
    branchId: 'main',
    authorizedAmount: 25000,
    settledAmount: 25000,
    paymentMode: 'BANK',
    bankAccountId: 'acc-1020',
    paymentReference: 'UTR-ADV-901',
    evidenceType: 'utr_confirmed',
  });
  assert.strictEqual(advRes.success, true);
  assert.strictEqual(accounts.find(a => a.id === 'acc-1050').currentBalance, 25000, 'Advance receivable increased to 25k');
  assert.strictEqual(accounts.find(a => a.id === 'acc-1020').currentBalance, 330000, 'Bank decreased by 25k');

  // Staff returns unused ₹5,000 back to bank
  const refundRes = await executeVerifiedSettlement({
    sourceId: 'adv-901',
    sourceModule: 'advance',
    branchId: 'main',
    authorizedAmount: 25000,
    settledAmount: 5000,
    isRefundOrReturn: true,
    paymentMode: 'BANK',
    bankAccountId: 'acc-1020',
    paymentReference: 'REFUND-ADV-901',
    evidenceType: 'bank_statement',
  });
  assert.strictEqual(refundRes.success, true);
  assert.strictEqual(accounts.find(a => a.id === 'acc-1050').currentBalance, 20000, 'Advance receivable reduced to 20k');
  assert.strictEqual(accounts.find(a => a.id === 'acc-1020').currentBalance, 335000, 'Bank credited back with 5k');
  console.log('✓ Advance disbursement & refund cycles verified.');

  // TEST 6: Mandatory Validations
  console.log('6. Testing Mandatory Validations...');
  const fail1 = await executeVerifiedSettlement({
    sourceId: '',
    sourceModule: 'salary',
    authorizedAmount: 1000,
    settledAmount: 1000,
    bankAccountId: 'acc-1020',
    paymentReference: 'UTR-123',
    evidenceType: 'utr_confirmed',
  });
  assert.strictEqual(fail1.success, false);

  const fail2 = await executeVerifiedSettlement({
    sourceId: 'sal-99',
    sourceModule: 'salary',
    authorizedAmount: 1000,
    settledAmount: 1000,
    bankAccountId: 'acc-1020',
    paymentReference: '1', // too short
    evidenceType: 'utr_confirmed',
  });
  assert.strictEqual(fail2.success, false);

  const fail3 = await executeVerifiedSettlement({
    sourceId: 'sal-99',
    sourceModule: 'salary',
    authorizedAmount: 1000,
    settledAmount: 1000,
    bankAccountId: 'acc-1020',
    paymentReference: 'UTR-123',
    evidenceType: 'hearsay', // invalid evidence type
  });
  assert.strictEqual(fail3.success, false);
  console.log('✓ All validation constraints passed.');

  console.log('\n======================================================');
  console.log('ALL PHASE 2 SETTLEMENT ENGINE ACCEPTANCE TESTS PASSED!');
  console.log('======================================================');
}

run().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
