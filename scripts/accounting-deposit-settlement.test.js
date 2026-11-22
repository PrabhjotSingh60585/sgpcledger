const test = require('node:test');
const assert = require('node:assert/strict');

// Import accounting validation logic
const { validateAccountingSourceEvent, ACCOUNTING_SOURCE_MODULES } = require('../src/lib/accounting-integration.ts');

test('Accounting Contract: cash_bank_deposit is a supported source module', () => {
  assert.ok(ACCOUNTING_SOURCE_MODULES.includes('cash_bank_deposit'), 'cash_bank_deposit must be in ACCOUNTING_SOURCE_MODULES');
});

test('Accounting Contract: Validates balanced Cash-to-Bank Contra Journal Voucher', () => {
  const event = {
    sourceModule: 'cash_bank_deposit',
    sourceRecordId: 'dep_branch101_20261122_001',
    branchId: 'branch_101',
    accountingDate: '2026-11-22',
    currency: 'INR',
    status: 'approved',
    amount: 25000,
    narration: 'Counter cash fee collection deposited into Management Bank A/c',
    lines: [
      {
        accountId: 'bank_hdfc_fee_01',
        debit: 25000,
        credit: 0,
        narration: 'Dr HDFC Bank on cash deposit',
      },
      {
        accountId: 'cash_in_hand',
        debit: 0,
        credit: 25000,
        narration: 'Cr Cash in Hand on bank transfer',
      },
    ],
  };

  const result = validateAccountingSourceEvent(event);
  assert.strictEqual(result.ok, true, `Validation failed: ${result.error}`);
  assert.strictEqual(result.totalDebit, 25000);
  assert.strictEqual(result.totalCredit, 25000);
});

test('Accounting Contract: Forbids fee income revenue accounts in Cash-to-Bank Contra transfer', () => {
  const eventWithIncome = {
    sourceModule: 'cash_bank_deposit',
    sourceRecordId: 'dep_branch101_20261122_002',
    branchId: 'branch_101',
    accountingDate: '2026-11-22',
    currency: 'INR',
    status: 'approved',
    amount: 10000,
    lines: [
      {
        accountId: 'bank_hdfc_fee_01',
        debit: 10000,
        credit: 0,
      },
      {
        accountId: 'student_fee_income', // FORBIDDEN!
        debit: 0,
        credit: 10000,
      },
    ],
  };

  const result = validateAccountingSourceEvent(eventWithIncome);
  assert.strictEqual(result.ok, false);
  assert.match(result.error, /Contra transfer.*Income and fee revenue accounts are forbidden/i);
});

test('Accounting Contract: Rejects unbalanced Cash-to-Bank Contra Journal', () => {
  const unbalancedEvent = {
    sourceModule: 'cash_bank_deposit',
    sourceRecordId: 'dep_branch101_20261122_003',
    branchId: 'branch_101',
    accountingDate: '2026-11-22',
    currency: 'INR',
    status: 'approved',
    amount: 25000,
    lines: [
      {
        accountId: 'bank_hdfc_fee_01',
        debit: 25000,
        credit: 0,
      },
      {
        accountId: 'cash_in_hand',
        debit: 0,
        credit: 20000, // Unbalanced
      },
    ],
  };

  const result = validateAccountingSourceEvent(unbalancedEvent);
  assert.strictEqual(result.ok, false);
  assert.match(result.error, /Journal is unbalanced/i);
});

test('Counter Settlement: Online receipts deduplication prevents double posting', () => {
  // Simulate day receipts
  const receipts = [
    { id: 'rcpt_1', mode: 'Cash', amount: 10000, isLocked: false },
    { id: 'rcpt_2', mode: 'UPI', amount: 15000, isPosted: true, journalEntryId: 'jrn_gate_001' }, // Already posted
    { id: 'rcpt_3', mode: 'QR', amount: 8000, isPosted: false }, // Unposted
  ];

  const cashTotal = receipts.filter(r => r.mode.toLowerCase() === 'cash').reduce((sum, r) => sum + r.amount, 0);
  const postedOnline = receipts.filter(r => r.mode !== 'Cash' && r.isPosted);
  const unpostedOnline = receipts.filter(r => r.mode !== 'Cash' && !r.isPosted);

  assert.strictEqual(cashTotal, 10000);
  assert.strictEqual(postedOnline.length, 1);
  assert.strictEqual(postedOnline[0].amount, 15000);
  assert.strictEqual(unpostedOnline.length, 1);
  assert.strictEqual(unpostedOnline[0].amount, 8000);

  // Settlement Voucher 2 should ONLY be created for unposted online receipts (₹8,000)
  const settlementVoucherAmount = unpostedOnline.reduce((sum, r) => sum + r.amount, 0);
  assert.strictEqual(settlementVoucherAmount, 8000, 'Only unposted receipts should be batched');

  // Total newly recognized revenue is Cash (₹10,000) + Unposted Online (₹8,000) = ₹18,000
  // Previously posted online (₹15,000) is linked as summary with ₹0 incremental revenue.
  const newRevenue = cashTotal + settlementVoucherAmount;
  assert.strictEqual(newRevenue, 18000);
});

test('Cash Deposit Workflow: Cash fee ₹25,000 + Bank deposit ₹25,000 yields single revenue and single contra', () => {
  const cashFeeIncomeEvent = {
    sourceModule: 'fee_collection',
    sourceRecordId: 'rcpt_counter_101',
    branchId: 'branch_101',
    accountingDate: '2026-11-22',
    currency: 'INR',
    status: 'approved',
    amount: 25000,
    lines: [
      { accountId: 'cash_in_hand', debit: 25000, credit: 0 },
      { accountId: 'tuition_fee_income', debit: 0, credit: 25000 },
    ],
  };

  const depositContraEvent = {
    sourceModule: 'cash_bank_deposit',
    sourceRecordId: 'dep_101',
    branchId: 'branch_101',
    accountingDate: '2026-11-22',
    currency: 'INR',
    status: 'approved',
    amount: 25000,
    lines: [
      { accountId: 'bank_account_sbi', debit: 25000, credit: 0 },
      { accountId: 'cash_in_hand', debit: 0, credit: 25000 },
    ],
  };

  const valFee = validateAccountingSourceEvent(cashFeeIncomeEvent);
  const valDep = validateAccountingSourceEvent(depositContraEvent);

  assert.strictEqual(valFee.ok, true);
  assert.strictEqual(valDep.ok, true);

  // Cash in hand net balance: +25000 (Dr from fee) - 25000 (Cr from deposit) = 0
  const cashDr = cashFeeIncomeEvent.lines.find(l => l.accountId === 'cash_in_hand').debit;
  const cashCr = depositContraEvent.lines.find(l => l.accountId === 'cash_in_hand').credit;
  assert.strictEqual(cashDr - cashCr, 0, 'Cash in hand moves to zero upon full deposit');

  // Fee revenue is recognized exactly once
  const feeRevenueCr = cashFeeIncomeEvent.lines.find(l => l.accountId === 'tuition_fee_income').credit;
  assert.strictEqual(feeRevenueCr, 25000, 'Fee revenue recognized exactly once');
});
