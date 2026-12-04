const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const helperPath = path.resolve(__dirname, '../src/lib/fee-counter-receipt-summary.ts');
const compiled = ts.transpileModule(fs.readFileSync(helperPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const helperModule = new Module(helperPath, module);
helperModule.filename = helperPath;
helperModule.paths = Module._nodeModulePaths(path.dirname(helperPath));
helperModule._compile(compiled, helperPath);
const { summarizeFeeCounterReceipts } = helperModule.exports;

test('receipt summary excludes pending, rejected, unverified online, and unassigned receipts', () => {
  const receipts = [
    { id: 'cash', branchId: 'branch-a', status: 'Paid', receiptDate: '2026-12-04', mode: 'Cash', amountPaid: 100 },
    { id: 'verified-online', branchId: 'branch-a', status: 'Paid', source: 'online_upi', onlinePaymentStatus: 'verified', receiptDate: '2026-12-04', mode: 'UPI', amountPaid: 200 },
    { id: 'cheque', branchId: 'branch-a', status: 'Paid', receiptDate: '2026-12-04', mode: 'Cheque', chequeStatus: 'Pending Clearance', amountPaid: 300 },
    { id: 'pending-record', branchId: 'branch-a', status: 'Pending', receiptDate: '2026-12-04', mode: 'Cash', amountPaid: 400 },
    { id: 'pending-verification', branchId: 'branch-a', status: 'Paid', source: 'online_upi', onlinePaymentStatus: 'pending_verification', receiptDate: '2026-12-04', mode: 'UPI', amountPaid: 500 },
    { id: 'rejected-online', branchId: 'branch-a', status: 'Paid', source: 'online_upi', onlinePaymentStatus: 'rejected', receiptDate: '2026-12-04', mode: 'UPI', amountPaid: 600 },
    { id: 'unverified-online-legacy', branchId: 'branch-a', status: 'Paid', source: 'online_upi', receiptDate: '2026-12-04', mode: 'UPI', amountPaid: 700 },
    { id: 'missing-branch', status: 'Paid', receiptDate: '2026-12-04', mode: 'Cash', amountPaid: 800 },
    { id: 'other-branch', branchId: 'branch-b', status: 'Paid', receiptDate: '2026-12-04', mode: 'Cash', amountPaid: 900 },
  ];

  const result = summarizeFeeCounterReceipts(receipts, new Set(['branch-a']), '2026-12-04');
  assert.deepEqual(result.receipts.map((receipt) => receipt.id), ['cash', 'verified-online', 'cheque']);
  assert.equal(result.cashAmount, 100);
  assert.equal(result.onlineAmount, 200);
  assert.equal(result.chequeAmount, 300);
  assert.equal(result.totalAmount, 600);
});

test('institutional summary excludes receipts with no branch identifier', () => {
  const result = summarizeFeeCounterReceipts([
    { id: 'assigned', branchId: 'branch-a', status: 'Paid', receiptDate: '2026-12-04', mode: 'Cash', amountPaid: 100 },
    { id: 'unassigned', status: 'Paid', receiptDate: '2026-12-04', mode: 'Cash', amountPaid: 900 },
  ], 'all', '2026-12-04');

  assert.deepEqual(result.receipts.map((receipt) => receipt.id), ['assigned']);
  assert.equal(result.totalAmount, 100);
});

test('daily operations inflow calls recorded receipts and discloses that cheques are unsettled', () => {
  const monitor = fs.readFileSync(path.resolve(__dirname, '../src/components/dashboard/branch-daily-operations-monitor.tsx'), 'utf8');
  assert.match(monitor, /Recorded Inflows/);
  assert.match(monitor, /Cheque: \{INR\(todayChequeReceipts\)\}/);
  assert.match(monitor, /bank settlement is not implied/);
  assert.doesNotMatch(monitor, /Total Collections|todayBankInflow/);
});
