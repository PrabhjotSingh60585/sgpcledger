const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { stripTypeScriptTypes } = require('node:module');
const source = fs.readFileSync('src/lib/fee-calculation.ts', 'utf8');
const compiled = stripTypeScriptTypes(source);
const receiptModule = import('data:text/javascript,' + encodeURIComponent(compiled));
test('uses explicitly paid amount without double counting or replacing a genuine zero', async () => {
  const { getFeeReceiptAmount, isRealizedFeeReceipt } = await receiptModule;
  assert.equal(getFeeReceiptAmount({ amount: 500, amountPaid: 100 }), 100);
  assert.equal(getFeeReceiptAmount({ amount: 500, amountPaid: 0 }), 0);
  assert.equal(getFeeReceiptAmount({ amount: 500 }), 500);
  assert.equal(getFeeReceiptAmount({ amount: NaN }), 0);
});
test('realized collections exclude pending, reversed, failed, uncleared and unverified receipts', async () => {
  const { getFeeReceiptAmount, isRealizedFeeReceipt } = await receiptModule;
  const receipt = { amount: 500, status: 'Paid', mode: 'Cash' };
  assert.equal(isRealizedFeeReceipt(receipt), true);
  for (const status of ['Pending', 'Cancelled', 'Failed', 'Reversed', 'Refunded']) {
    assert.equal(isRealizedFeeReceipt({ ...receipt, status }), false);
  }
  assert.equal(isRealizedFeeReceipt({ ...receipt, mode: 'Cheque', chequeStatus: 'Pending' }), false);
  assert.equal(isRealizedFeeReceipt({ ...receipt, mode: 'Cheque', chequeStatus: 'Cleared' }), true);
  assert.equal(isRealizedFeeReceipt({ ...receipt, source: 'online_upi' }), false);
  assert.equal(isRealizedFeeReceipt({ ...receipt, source: 'online_upi', onlinePaymentStatus: 'verified' }), true);
});
