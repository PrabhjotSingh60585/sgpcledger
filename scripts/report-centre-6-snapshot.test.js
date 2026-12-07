const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const snapshotMod = loadTsModule('src/lib/reporting/report-snapshot.ts');

test('1. createReportSnapshot produces deterministic digest and flags missing declared keys + duplicate columns', () => {
  const payload = {
    metadata: {
      title: 'Day Book Snapshot',
      reportTemplateId: 'acc_day_book',
      branchName: 'Nabha Campus',
      sessionOrPeriod: 'FY 2026-27',
    },
    tableData: {
      columns: [
        { id: 'voucher_no', header: 'Voucher #', type: 'text' },
        { id: 'amount', header: 'Amount', type: 'currency' },
        { id: 'amount', header: 'Duplicate Amount', type: 'currency' },
      ],
      rows: [{ voucher_no: 'V-001', amount: 1200 }],
      totalsRow: { voucher_no: 'TOTAL', amount: 1200 },
    },
  };

  const snap1 = snapshotMod.createReportSnapshot(payload, ['voucher_no', 'amount', 'narration']);
  const snap2 = snapshotMod.createReportSnapshot(payload, ['voucher_no', 'amount', 'narration']);

  assert.equal(snap1.digest, snap2.digest);
  assert.equal(snap1.rowCount, 1);
  assert.deepEqual(snap1.duplicateColumnIds, ['amount']);
  assert.deepEqual(snap1.missingDeclaredKeys, ['narration']);
});
