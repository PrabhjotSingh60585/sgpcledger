/**
 * SGPC Ledger — Sequential Cash Receipt Calibration & Cancellation Preservation Tests
 * Run with: node --test scripts/receipt-sequence-calibration.test.js
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

function loadTs(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;

  const mod = { exports: {} };
  const customRequire = (request) => {
    if (request.startsWith('@/')) {
      const candidate = path.join(ROOT, 'src', `${request.slice(2)}.ts`);
      if (fs.existsSync(candidate)) {
        return loadTs(path.relative(ROOT, candidate));
      }
    }
    return require(request);
  };
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled);
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const seq = loadTs('src/lib/receipt-sequence.ts');
const feeCalc = loadTs('src/lib/fee-calculation.ts');

test('Calibration requires 3 previous hardcopy receipt photos and 1 empty receipt photo', () => {
  const missingPhoto = seq.validateReceiptBookCalibration({
    previousReceipts: [
      { receiptNo: '10101', photoDataUrl: 'data:image/jpeg;base64,a' },
      { receiptNo: '10102', photoDataUrl: '' },
      { receiptNo: '10103', photoDataUrl: 'data:image/jpeg;base64,c' },
    ],
    emptyFirstReceipt: { receiptNo: '10104', photoDataUrl: 'data:image/jpeg;base64,d' },
    branchId: 'b1',
  });
  assert.strictEqual(missingPhoto.valid, false);
  assert.ok(missingPhoto.error.includes('Previous Receipt #2'));

  const missingEmptyPhoto = seq.validateReceiptBookCalibration({
    previousReceipts: [
      { receiptNo: '10101', photoDataUrl: 'data:image/jpeg;base64,a' },
      { receiptNo: '10102', photoDataUrl: 'data:image/jpeg;base64,b' },
      { receiptNo: '10103', photoDataUrl: 'data:image/jpeg;base64,c' },
    ],
    emptyFirstReceipt: { receiptNo: '10104', photoDataUrl: '' },
    branchId: 'b1',
  });
  assert.strictEqual(missingEmptyPhoto.valid, false);
  assert.ok(missingEmptyPhoto.error.includes('Empty'));
});

test('Empty receipt no. becomes first cash receipt & next receipts auto-generate sequentially', () => {
  const validation = seq.validateReceiptBookCalibration({
    previousReceipts: [
      { receiptNo: '10101', photoDataUrl: 'data:image/jpeg;base64,a' },
      { receiptNo: '10102', photoDataUrl: 'data:image/jpeg;base64,b' },
      { receiptNo: '10103', photoDataUrl: 'data:image/jpeg;base64,c' },
    ],
    emptyFirstReceipt: { receiptNo: '10104', photoDataUrl: 'data:image/jpeg;base64,d' },
    existingBranchReceipts: [],
    branchId: 'b1',
  });
  assert.strictEqual(validation.valid, true);

  const calibration = {
    id: 'cal-1',
    branchId: 'b1',
    previousReceipts: [
      { receiptNo: '10101', photoDataUrl: 'data:image/jpeg;base64,a' },
      { receiptNo: '10102', photoDataUrl: 'data:image/jpeg;base64,b' },
      { receiptNo: '10103', photoDataUrl: 'data:image/jpeg;base64,c' },
    ],
    emptyFirstReceipt: { receiptNo: '10104', photoDataUrl: 'data:image/jpeg;base64,d' },
    calibratedAt: '2026-11-27T06:00:00Z',
    calibratedBy: 'u1',
    status: 'active',
  };

  // Before any collection: 1st receipt must equal the uploaded empty receipt no. (10104)
  const first = seq.getNextSequentialCashReceiptNumber({
    calibration,
    branchReceipts: [],
    branchId: 'b1',
  });
  assert.strictEqual(first.ready, true);
  assert.strictEqual(first.nextReceiptNo, '10104');

  // After 10104 is collected and 10105 is CANCELLED (still in Payment History):
  // next receipt auto-generates as 10106 (never reuses cancelled 10105!)
  const cancelledReceipt = {
    id: 'rec-10105',
    branchId: 'b1',
    receiptNo: '10105',
    amount: 3500,
    mode: 'Cash',
    status: 'Cancelled',
    cancellationReason: 'Wrong amount leaf cancelled',
    cancelledReceiptPhotoUrl: 'data:image/jpeg;base64,cancelled-proof',
    calibrationId: 'cal-1',
  };
  const nextAfterCancel = seq.getNextSequentialCashReceiptNumber({
    calibration,
    branchReceipts: [
      { id: 'rec-10104', branchId: 'b1', receiptNo: '10104', amount: 2500, mode: 'Cash', status: 'Paid', calibrationId: 'cal-1' },
      cancelledReceipt,
    ],
    branchId: 'b1',
  });
  assert.strictEqual(nextAfterCancel.ready, true);
  assert.strictEqual(nextAfterCancel.nextReceiptNo, '10106');
  assert.strictEqual(feeCalc.isCountableReceipt(cancelledReceipt), false);
});

test('Prefixed & zero-padded receipt sequence preserves format cleanly', () => {
  const cal = {
    id: 'cal-pref',
    branchId: 'b2',
    previousReceipts: [
      { receiptNo: 'BK-0098', photoDataUrl: 'a' },
      { receiptNo: 'BK-0099', photoDataUrl: 'b' },
      { receiptNo: 'BK-0100', photoDataUrl: 'c' },
    ],
    emptyFirstReceipt: { receiptNo: 'BK-0101', photoDataUrl: 'd' },
    calibratedAt: '2026-11-27T06:00:00Z',
    calibratedBy: 'u1',
    status: 'active',
  };
  const next1 = seq.getNextSequentialCashReceiptNumber({ calibration: cal, branchReceipts: [], branchId: 'b2' });
  assert.strictEqual(next1.nextReceiptNo, 'BK-0101');
  const next2 = seq.getNextSequentialCashReceiptNumber({
    calibration: cal,
    branchReceipts: [{ id: 'r1', branchId: 'b2', receiptNo: 'BK-0101', calibrationId: 'cal-pref', status: 'Paid' }],
    branchId: 'b2',
  });
  assert.strictEqual(next2.nextReceiptNo, 'BK-0102');
});

test('Payment History UI preserves cancelled receipts with cancelled photo proof (never deletes)', () => {
  const ledgerSrc = fs.readFileSync(path.join(ROOT, 'src/components/fees/student-fee-ledger.tsx'), 'utf8');
  const contextSrc = fs.readFileSync(path.join(ROOT, 'src/context/data-context.tsx'), 'utf8');
  assert.ok(contextSrc.includes('cancelStudentReceipt'), 'DataContext exports cancelStudentReceipt');
  assert.ok(ledgerSrc.includes('ReceiptBookCalibrationDialog'), 'StudentFeeLedger renders ReceiptBookCalibrationDialog');
  assert.ok(ledgerSrc.includes('Cancelled Photo'), 'Payment History provides button to view real cancelled receipt photo');
  assert.ok(!ledgerSrc.includes('Delete Receipt'), 'Payment History replaces Delete Receipt with Cancel Receipt preserving history');
  assert.ok(
    ledgerSrc.indexOf('Payment History') < ledgerSrc.indexOf('Monthly Fee Balance'),
    'Payment History / receipt records table renders above Monthly Fee Balance table'
  );
});
