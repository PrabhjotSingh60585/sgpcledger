const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.join(__dirname, '..');
const matrixPath = path.join(root, 'src/lib/accounting/accounting-relationship-matrix.ts');
const compiled = ts.transpileModule(fs.readFileSync(matrixPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const moduleValue = { exports: {} };
new Function('require', 'module', 'exports', '__filename', '__dirname', compiled)(require, moduleValue, moduleValue.exports, matrixPath, path.dirname(matrixPath));
const { computeThreeWayReconciliation } = moduleValue.exports;
const inspectorSource = fs.readFileSync(path.join(root, 'src/components/accounting/acc5/three-way-reconciliation-5.tsx'), 'utf8');

test('P03 related-record inspection retains exact source identities and existing reconciliation totals', () => {
  const rows = computeThreeWayReconciliation({
    tallyRows: [
      { id: 't-1', ref: 'UTR-88', particulars: 'Salary', date: '2026-11-01', amount: 500 },
      { id: 't-2', ref: 'UTR-88', particulars: 'Salary duplicate', date: '2026-11-01', amount: 100 },
    ],
    erpRows: [{ id: 'e-1', kind: 'salary', ref: 'UTR-88', particulars: 'Salary', date: '2026-11-01', amount: 500 }],
    bankRows: [{ id: 'b-1', ref: 'UTR-88', particulars: 'Salary', date: '2026-11-01', amount: 500 }],
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'Duplicate');
  assert.equal(rows[0].tallyAmount, 600);
  assert.equal(rows[0].erpAmount, 500);
  assert.equal(rows[0].bankAmount, 500);
  assert.deepEqual(rows[0].sourceIds, {
    tally: [{ id: 't-1' }, { id: 't-2' }],
    erp: [{ id: 'e-1', kind: 'salary' }],
    bank: [{ id: 'b-1' }],
  });
});

test('P03 inspector resolves only the currently loaded source collections and exposes a read-only details panel', () => {
  assert.match(inspectorSource, /aria-label=\{`Inspect related records for \$\{row\.reference\}`\}/);
  assert.match(inspectorSource, /inspectingRecon\.sourceIds\.tally\.flatMap/);
  assert.match(inspectorSource, /inspectingRecon\.sourceIds\.erp\.flatMap/);
  assert.match(inspectorSource, /inspectingRecon\.sourceIds\.bank\.flatMap/);
  assert.match(inspectorSource, /currently loaded authorized data/);
  assert.match(inspectorSource, /Values and status remain read-only here/);
});
