/**
 * Test Suite: Cash in Hand Counter Rules & Later Deposited Confirmation Fine Alert
 * Verifies:
 * 1. Blocking of manual Cash in Hand vouchers in Day Book and Journal Vouchers.
 * 2. Cash in Hand updates exclusively from Fee Counter settlement.
 * 3. Accurate delayed deposit fine calculation (₹10 per ₹1,000 per day past due date).
 * 4. Late deposit confirmation generates fine alert banner and records custodian penalty.
 */

const assert = require('assert');

console.log('🧪 Starting Cash in Hand Counter Rules & Fine Alert Test Suite...\n');

// 1. Manual Cash in Hand blocking test
console.log('Testing Rule 1: Manual Cash in Hand Blocking in Day Book & Journal Vouchers...');
const isCashInHand = (name) => /cash in hand|counter cash|rokar|general golak/i.test(name);

assert.strictEqual(isCashInHand('Cash in Hand (General Golak & Counter)'), true, 'Cash in Hand must match');
assert.strictEqual(isCashInHand('Counter Cash A/c'), true, 'Counter Cash must match');
assert.strictEqual(isCashInHand('Rokar Account'), true, 'Rokar must match');
assert.strictEqual(isCashInHand('Punjab & Sind Bank - Fee A/c'), false, 'Bank account must not match');
assert.strictEqual(isCashInHand('Student Fee Collection'), false, 'Fee income account must not match');

function validateManualDayBookVoucher(debitAcc, creditAcc, amt) {
  if (isCashInHand(debitAcc) || isCashInHand(creditAcc)) {
    return {
      allowed: false,
      error: 'Manual Cash in Hand Entry Blocked: Cash in Hand cannot be modified manually. All cash movements must originate exclusively from Fee Counter settlements or verified bank deposits.'
    };
  }
  return { allowed: true };
}

const manualAttempt1 = validateManualDayBookVoucher('Cash in Hand (General Golak & Counter)', 'Student Fee Collection', 5000);
assert.strictEqual(manualAttempt1.allowed, false, 'Manual debit to Cash in Hand must be blocked');
assert.match(manualAttempt1.error, /Manual Cash in Hand Entry Blocked/, 'Error message must specify block rule');

const manualAttempt2 = validateManualDayBookVoucher('Stationery Expenses', 'Cash in Hand (Counter Cash)', 1200);
assert.strictEqual(manualAttempt2.allowed, false, 'Manual credit to Cash in Hand must be blocked');

const legitimateBankVoucher = validateManualDayBookVoucher('Stationery Expenses', 'Punjab & Sind Bank - General A/c', 1200);
assert.strictEqual(legitimateBankVoucher.allowed, true, 'Non-cash manual vouchers must be allowed');
console.log('✔ Test 1 Passed: Manual Cash in Hand creation strictly blocked in Day Book.\n');

// 2. Fee Counter settlement automated Cash in Hand update test
console.log('Testing Rule 2: Cash in Hand Updates Exclusively from Fee Counter Settlements...');
function simulateCounterClosure(systemCash, closureMethod, depositAmt = 0) {
  const vouchers = [];
  const accounts = {
    'Cash in Hand': 0,
    'Student Fee Collection': 0,
    'Bank A/c': 0,
  };

  // Voucher 1: Consolidated Fee Counter Receipt
  if (systemCash > 0) {
    vouchers.push({
      type: 'Receipt',
      sourceType: 'fee_counter_settlement',
      debit: 'Cash in Hand',
      credit: 'Student Fee Collection',
      amount: systemCash,
    });
    accounts['Cash in Hand'] += systemCash;
    accounts['Student Fee Collection'] += systemCash;
  }

  // Voucher 2: Contra Cash-to-Bank Transfer (Method A or C)
  if (depositAmt > 0) {
    vouchers.push({
      type: 'Contra',
      sourceType: 'fee_counter_deposit',
      debit: 'Bank A/c',
      credit: 'Cash in Hand',
      amount: depositAmt,
      isContra: true,
    });
    accounts['Bank A/c'] += depositAmt;
    accounts['Cash in Hand'] -= depositAmt;
  }

  return { vouchers, accounts };
}

// Method A: Same-day bank deposit
const methodA = simulateCounterClosure(50000, 'bank_deposit', 50000);
assert.strictEqual(methodA.vouchers.length, 2, 'Must create 1 Receipt and 1 Contra voucher');
assert.strictEqual(methodA.accounts['Student Fee Collection'], 50000, 'Fee revenue recognized exactly once');
assert.strictEqual(methodA.accounts['Cash in Hand'], 0, 'Cash in Hand contra-cleared to zero on full bank deposit');
assert.strictEqual(methodA.accounts['Bank A/c'], 50000, 'Bank debited via Contra');

// Method B: Cash Handover to Custodian (Remaining in Cash in Hand pending bank deposit)
const methodB = simulateCounterClosure(35000, 'cash_handover', 0);
assert.strictEqual(methodB.vouchers.length, 1, 'Only fee counter receipt posted');
assert.strictEqual(methodB.accounts['Cash in Hand'], 35000, 'Cash in Hand balance updated with counter collection');
console.log('✔ Test 2 Passed: Counter closure correctly updates Cash in Hand with zero duplicate fee revenue.\n');

// 3. Late Deposit Fine Calculation Test
console.log('Testing Rule 3: Delayed Bank Deposit Fine Calculation (₹10 per ₹1,000 per day)...');
function calculateDelayedDepositFine(pendingAmount, dueDateStr, depositDateStr, hasWaiver = false) {
  if (hasWaiver) return { daysLate: 0, fine: 0, isLate: false };
  const dueTime = new Date(dueDateStr).getTime();
  const depTime = new Date(depositDateStr).getTime();
  const daysLate = Math.max(0, Math.ceil((depTime - dueTime) / (1000 * 60 * 60 * 24)));
  const finePerThousand = 10;
  const fine = daysLate > 0 ? Math.round(daysLate * (pendingAmount / 1000) * finePerThousand) : 0;
  return { daysLate, fine, isLate: daysLate > 0 };
}

// Scenario 3a: On-time deposit (within 2 days)
const onTimeResult = calculateDelayedDepositFine(50000, '2026-11-20', '2026-11-20');
assert.strictEqual(onTimeResult.isLate, false, 'Same-day deposit is not late');
assert.strictEqual(onTimeResult.fine, 0, 'No fine on on-time deposit');

// Scenario 3b: 3 days late deposit of ₹40,000
// 3 days * (40,000 / 1,000) * 10 = 3 * 40 * 10 = ₹1,200 fine!
const lateResult1 = calculateDelayedDepositFine(40000, '2026-11-20', '2026-11-23');
assert.strictEqual(lateResult1.daysLate, 3, 'Must be 3 days late');
assert.strictEqual(lateResult1.fine, 1200, 'Fine must be exactly ₹1,200');

// Scenario 3c: 5 days late deposit of ₹85,000
// 5 days * 85 * 10 = ₹4,250 fine!
const lateResult2 = calculateDelayedDepositFine(85000, '2026-11-15', '2026-11-20');
assert.strictEqual(lateResult2.daysLate, 5, 'Must be 5 days late');
assert.strictEqual(lateResult2.fine, 4250, 'Fine must be exactly ₹4,250');

// Scenario 3d: Principal approved waiver
const waivedResult = calculateDelayedDepositFine(85000, '2026-11-15', '2026-11-20', true);
assert.strictEqual(waivedResult.fine, 0, 'Principal waiver must waive fine');
console.log('✔ Test 3 Passed: Fine calculation strictly enforces ₹10 per ₹1,000 per day penalty.\n');

// 4. Later Deposited Confirmation & Fine Alert Attachment Test
console.log('Testing Rule 4: Later Deposited Confirmation & Fine Alert Attachment...');
function confirmBankDepositAllocation(handoverRecord, depositRecord) {
  const { daysLate, fine, isLate } = calculateDelayedDepositFine(
    handoverRecord.pending,
    handoverRecord.dueDate,
    depositRecord.accountingDate,
    Boolean(handoverRecord.waiver && handoverRecord.waiver.approvedAt)
  );

  const updatedHandover = {
    ...handoverRecord,
    deposited: handoverRecord.deposited + handoverRecord.pending,
    pending: 0,
    penalty: isLate ? Math.max(Number(handoverRecord.penalty || 0), fine) : Number(handoverRecord.penalty || 0),
    overdue: isLate,
    state: 'DEPOSITED',
    fineAlert: isLate ? {
      daysLate,
      fineAmount: fine,
      custodian: handoverRecord.employeeName,
      dueDate: handoverRecord.dueDate,
      depositDate: depositRecord.accountingDate,
      alertMessage: `Statutory Late Deposit Fine Alert: Deposited ${daysLate} days late. Fine of ₹${fine} assessed against ${handoverRecord.employeeName}.`
    } : null,
  };

  return updatedHandover;
}

const handover = {
  id: 'hnd-001',
  employeeName: 'Jaswinder Singh',
  amount: 60000,
  deposited: 0,
  pending: 60000,
  dueDate: '2026-11-18',
  penalty: 0,
  state: 'IN_CUSTODY',
  overdue: false,
};

const bankDeposit = {
  id: 'dep-101',
  amount: 60000,
  accountingDate: '2026-11-22', // 4 days late
  bankAccountName: 'State Bank of India - Fee A/c',
};

const confirmed = confirmBankDepositAllocation(handover, bankDeposit);
assert.strictEqual(confirmed.state, 'DEPOSITED', 'State must be DEPOSITED');
assert.strictEqual(confirmed.pending, 0, 'Pending cash must be 0');
assert.strictEqual(confirmed.overdue, true, 'Must flag overdue late deposit');
assert.strictEqual(confirmed.penalty, 2400, '4 days * 60 * 10 = ₹2,400 penalty');
assert.notStrictEqual(confirmed.fineAlert, null, 'Must attach fineAlert object');
assert.match(confirmed.fineAlert.alertMessage, /Late Deposit Fine Alert/, 'Fine alert message must exist');
console.log('✔ Test 4 Passed: Later deposit confirmation attaches fine alert and records custodian penalty.\n');

console.log('🎉 All Cash in Hand Counter Rules & Fine Alert tests passed successfully!');
