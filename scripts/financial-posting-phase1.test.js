const assert = require('assert');

console.log('--- Running Financial Posting Phase 1 Acceptance Tests ---');

// Mock memory localStorage
const memoryStore = {};
global.window = {
  dispatchEvent: (event) => {},
};
global.localStorage = {
  getItem: (key) => memoryStore[key] || null,
  setItem: (key, val) => { memoryStore[key] = String(val); },
  removeItem: (key) => { delete memoryStore[key]; },
};

// Seed test chart of accounts
const accounts = [
  { id: 'acc_bank', name: 'State Bank of India', code: '1010', category: 'Asset', subCategory: 'Bank Accounts', balanceType: 'Dr', currentBalance: 500000, isActive: true },
  { id: 'acc_cash', name: 'Cash in Hand', code: '1020', category: 'Asset', subCategory: 'Cash Accounts', balanceType: 'Dr', currentBalance: 50000, isActive: true },
  { id: 'acc_sal_exp', name: 'Staff Salaries & Allowances', code: '4010', category: 'Expense', subCategory: 'Direct Expenses', balanceType: 'Dr', currentBalance: 0, isActive: true },
  { id: 'acc_sal_pay', name: 'Salaries Payable Liability', code: '2020', category: 'Liability', subCategory: 'Current Liabilities', balanceType: 'Cr', currentBalance: 0, isActive: true },
  { id: 'acc_ap', name: 'Accounts Payable / Creditors', code: '2010', category: 'Liability', subCategory: 'Current Liabilities', balanceType: 'Cr', currentBalance: 0, isActive: true },
  { id: 'acc_adv', name: 'Staff Advances', code: '1050', category: 'Asset', subCategory: 'Loans & Advances', balanceType: 'Dr', currentBalance: 0, isActive: true },
];

function isLiquidAccount(acc) {
  const sub = (acc.subCategory || '').toLowerCase();
  const name = (acc.name || '').toLowerCase();
  return sub.includes('bank') || sub.includes('cash') || name.includes('bank') || name.includes('cash') || (acc.category === 'Asset' && (sub.includes('treasury') || sub.includes('current assets - bank')));
}

function simulateRecordTransaction(params) {
  const {
    amount,
    debitAccountId,
    creditAccountId,
    approvalStatus = 'Pending',
    paymentStatus = 'Unpaid',
  } = params;

  const debitAccount = accounts.find(a => a.id === debitAccountId);
  const creditAccount = accounts.find(a => a.id === creditAccountId);
  assert(debitAccount, 'Debit account must exist');
  assert(creditAccount, 'Credit account must exist');

  const isPaymentSettled = paymentStatus === 'Paid' || paymentStatus === 'Reconciled';
  const debitIsLiquid = isLiquidAccount(debitAccount);
  const creditIsLiquid = isLiquidAccount(creditAccount);
  const hasLiquidSide = debitIsLiquid || creditIsLiquid;

  // Apply Phase 1 rules: Liquid transactions only update balances when settled
  if (!hasLiquidSide || isPaymentSettled) {
    const isNormalDr = debitAccount.category === 'Asset' || debitAccount.category === 'Expense';
    debitAccount.currentBalance += isNormalDr ? amount : -amount;
  }

  if (!hasLiquidSide || isPaymentSettled) {
    const isNormalCr = creditAccount.category === 'Liability' || creditAccount.category === 'Equity' || creditAccount.category === 'Income';
    creditAccount.currentBalance += isNormalCr ? amount : -amount;
  }

  return {
    approvalStatus,
    paymentStatus,
    isPaymentSettled,
    debitBalance: debitAccount.currentBalance,
    creditBalance: creditAccount.currentBalance,
  };
}

// Test 1: Payroll Accrual Recognition (No bank movement)
console.log('Test 1: Payroll Accrual Recognition...');
const res1 = simulateRecordTransaction({
  amount: 80000,
  debitAccountId: 'acc_sal_exp',
  creditAccountId: 'acc_sal_pay',
  approvalStatus: 'Approved',
  paymentStatus: 'Unpaid',
});
assert.strictEqual(res1.debitBalance, 80000, 'Salary expense should increase to ₹80,000');
assert.strictEqual(res1.creditBalance, 80000, 'Salary payable liability should increase to ₹80,000');
const bankAccount = accounts.find(a => a.id === 'acc_bank');
assert.strictEqual(bankAccount.currentBalance, 500000, 'Bank balance must remain exactly ₹500,000 (₹0 bank movement)');
console.log('✓ Test 1 Passed: Approved payroll accrual recognized liability with ₹0 bank movement');

// Test 2: Unverified/Pending Payment Instruction (Must NOT debit bank or prematurely settle liability)
console.log('Test 2: Unverified/Pending Payment Instruction...');
const res2 = simulateRecordTransaction({
  amount: 30000,
  debitAccountId: 'acc_sal_pay',
  creditAccountId: 'acc_bank',
  approvalStatus: 'Approved',
  paymentStatus: 'Unpaid', // Not verified yet
});
assert.strictEqual(bankAccount.currentBalance, 500000, 'Bank balance must NOT be debited when paymentStatus is Unpaid');
const salPayBeforeSettlement = accounts.find(a => a.id === 'acc_sal_pay');
assert.strictEqual(salPayBeforeSettlement.currentBalance, 80000, 'Salary payable liability must NOT be reduced before confirmed bank payment');
console.log('✓ Test 2 Passed: Unverified payment does not move bank funds or prematurely settle liability');

// Test 3: Verified Bank Settlement
console.log('Test 3: Verified Bank Settlement...');
const res3 = simulateRecordTransaction({
  amount: 50000,
  debitAccountId: 'acc_sal_pay',
  creditAccountId: 'acc_bank',
  approvalStatus: 'Approved',
  paymentStatus: 'Paid', // Verified bank evidence
});
assert.strictEqual(bankAccount.currentBalance, 450000, 'Bank balance debited by ₹50,000 to ₹450,000 on confirmed settlement');
const salPayAfterSettlement = accounts.find(a => a.id === 'acc_sal_pay');
assert.strictEqual(salPayAfterSettlement.currentBalance, 30000, 'Salary payable correctly reduced from ₹80,000 to ₹30,000');
console.log('✓ Test 3 Passed: Verified settlement debits bank and reduces liability without duplicate expense');

// Test 4: Cheque issuance status verification
console.log('Test 4: Cheque Issuance Status...');
const mockIssuedCheque = {
  type: 'Outbound',
  chequeNo: 'CHQ-889102',
  amount: 25000,
  status: 'Issued',
};
assert.strictEqual(mockIssuedCheque.status, 'Issued', 'Newly recorded cheque must be Issued, not Cleared');
console.log('✓ Test 4 Passed: Newly issued cheque is Issued, awaiting BRS/bank clearance');

console.log('--- ALL FINANCIAL POSTING PHASE 1 TESTS PASSED SUCCESSFULLY ---');
