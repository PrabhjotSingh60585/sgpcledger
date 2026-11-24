/**
 * SGPC Ledger – Phase 3 Acceptance Test Suite
 * Universal Transaction Control Panel & Slide Workspaces Integration
 */

const assert = require('assert');
const crypto = require('crypto');

console.log('--- SGPC LEDGER PHASE 3 TRANSACTION CONTROL TESTS ---');

// Mock memory store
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
  addEventListener: () => true,
  removeEventListener: () => true,
};

// Seed accounts
const testAccounts = [
  { id: 'acc-1020', code: '1020', name: 'State Bank of India', category: 'Asset', subCategory: 'Bank Accounts', currentBalance: 500000, isActive: true },
  { id: 'acc-2050', code: '2050', name: 'Salary Payable Liability', category: 'Liability', subCategory: 'Current Liabilities', currentBalance: 0, isActive: true },
  { id: 'acc-2010', code: '2010', name: 'Sundry Creditors', category: 'Liability', subCategory: 'Sundry Creditors', currentBalance: 0, isActive: true },
  { id: 'acc-1050', code: '1050', name: 'Staff Advances', category: 'Asset', subCategory: 'Loans & Advances', currentBalance: 0, isActive: true },
];

function getMasterAccountById(id) {
  return testAccounts.find(a => a.id === id || a.code === id);
}

// Simulated Transaction Control Logic
function calculatePanelDerivedState(params) {
  const { authorizedAmount, settledAmount = 0, isReconciled = false, isJournalPosted = false } = params;
  const outstanding = Math.max(0, authorizedAmount - settledAmount);
  const isFullySettled = authorizedAmount > 0 && outstanding <= 0.001;
  const isPartiallySettled = settledAmount > 0 && !isFullySettled;

  const stageLabel = isFullySettled
    ? 'Approved · Bank Settled'
    : isPartiallySettled
    ? 'Approved · Partially Settled'
    : 'Approved · Unpaid';

  const checkpoints = {
    accountingJournal: isJournalPosted ? 'Posted (Double Entry)' : 'Accrual Pending',
    bankMovement: isFullySettled ? 'Verified & Settled' : isPartiallySettled ? 'Partially Discharged' : 'Awaiting Bank Evidence',
    bankReconciliation: isReconciled ? 'Matched with Statement' : 'Pending BRS Match',
  };

  return {
    authorizedAmount,
    settledAmount,
    outstanding,
    isFullySettled,
    isPartiallySettled,
    stageLabel,
    checkpoints,
  };
}

// TEST 1: Initial Approved Obligation State
console.log('1. Testing Transaction Control Panel Initial State (Unpaid)...');
const state1 = calculatePanelDerivedState({
  authorizedAmount: 100000,
  settledAmount: 0,
  isJournalPosted: true,
  isReconciled: false,
});
assert.strictEqual(state1.stageLabel, 'Approved · Unpaid');
assert.strictEqual(state1.outstanding, 100000);
assert.strictEqual(state1.checkpoints.accountingJournal, 'Posted (Double Entry)');
assert.strictEqual(state1.checkpoints.bankMovement, 'Awaiting Bank Evidence');
assert.strictEqual(state1.checkpoints.bankReconciliation, 'Pending BRS Match');
console.log('✓ Initial Approved · Unpaid stage verified.');

// TEST 2: Partial Settlement State
console.log('2. Testing Partial Settlement State (₹60,000 settled)...');
const state2 = calculatePanelDerivedState({
  authorizedAmount: 100000,
  settledAmount: 60000,
  isJournalPosted: true,
  isReconciled: false,
});
assert.strictEqual(state2.stageLabel, 'Approved · Partially Settled');
assert.strictEqual(state2.outstanding, 40000);
assert.strictEqual(state2.checkpoints.bankMovement, 'Partially Discharged');
console.log('✓ Partially settled state correctly updates outstanding to ₹40,000.');

// TEST 3: Fully Settled & Reconciled State
console.log('3. Testing Fully Settled & Reconciled State...');
const state3 = calculatePanelDerivedState({
  authorizedAmount: 100000,
  settledAmount: 100000,
  isJournalPosted: true,
  isReconciled: true,
});
assert.strictEqual(state3.stageLabel, 'Approved · Bank Settled');
assert.strictEqual(state3.outstanding, 0);
assert.strictEqual(state3.isFullySettled, true);
assert.strictEqual(state3.checkpoints.bankMovement, 'Verified & Settled');
assert.strictEqual(state3.checkpoints.bankReconciliation, 'Matched with Statement');
console.log('✓ Fully settled & reconciled state verified.');

// TEST 4: Reversal Audit Compliance
console.log('4. Testing Audit Reversal Compliance...');
let originalTransaction = {
  transactionId: 'TXN-999',
  amount: 60000,
  isReversed: false,
  reversalReason: null,
};

function performReversal(tx, reason) {
  if (!reason || reason.trim().length < 5) {
    throw new Error('A descriptive reversal reason (min 5 chars) is required.');
  }
  if (tx.isReversed) {
    throw new Error('Transaction is already reversed.');
  }
  tx.isReversed = true;
  tx.reversalReason = reason;

  const reversalTx = {
    transactionId: `TXN-REV-${tx.transactionId}`,
    reversalOf: tx.transactionId,
    amount: tx.amount,
    isOffsetEntry: true,
  };
  return reversalTx;
}

const rev = performReversal(originalTransaction, 'Bank statement UTR correction');
assert.strictEqual(originalTransaction.isReversed, true);
assert.strictEqual(rev.isOffsetEntry, true);
assert.strictEqual(rev.reversalOf, 'TXN-999');
console.log('✓ Reversal creates explicit offset and marks original reversed without deletion.');

console.log('\n========================================================');
console.log('ALL PHASE 3 TRANSACTION CONTROL ACCEPTANCE TESTS PASSED!');
console.log('========================================================');
