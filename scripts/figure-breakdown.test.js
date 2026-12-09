const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const projectRoot = path.join(__dirname, '..');

function loadTs(relativePath) {
  const source = fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
  return ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
}

const totalsSource = loadTs('src/lib/fee-report-totals.ts');
const totalsShim = { exports: {} };
vm.runInNewContext(totalsSource, { module: totalsShim, exports: totalsShim.exports, Number, String, Array, Math, Object, Boolean, JSON });
const totals = totalsShim.exports;

const breakdownSource = loadTs('src/lib/reporting/figure-breakdown.ts');
const breakdownShim = { exports: {} };
vm.runInNewContext(breakdownSource, {
  module: breakdownShim,
  exports: breakdownShim.exports,
  require: (id) => (id === '@/lib/fee-report-totals' ? totals : {}),
  Number, String, Array, Math, Object, Boolean, JSON,
});
const engine = breakdownShim.exports;

const headers = ['Receipt No', 'Student', 'Collected ₹', 'Recovery Rate %'];
const rows = [
  ['RCP-1001', 'Aman', 5000, '50%'],
  ['RCP-1002', 'Bhavna', 2500, '25%'],
  ['RCP-1003', 'Charan', '1,500', '15%'],
  ['RCP-1004', 'Daljit', '', '0%'],
];

test('a money total is traced to the rows that build it', () => {
  const breakdown = engine.buildFigureBreakdown({
    title: 'Counter Receipt Ledger',
    headers,
    rows,
    columnIndex: 2,
    total: 9000,
  });

  assert.equal(breakdown.countedRows, 3);
  assert.equal(breakdown.emptyRows, 1);
  assert.equal(breakdown.components[0].reference, 'RCP-1001');
  assert.equal(breakdown.components[2].value, 1500);
  assert.equal(breakdown.matchesTotal, true);
  assert.equal(breakdown.difference, 0);
  assert.match(breakdown.formula, /Sum of 3 rows in column “Collected ₹”/);
  assert.match(breakdown.formula, /1 row carry no value|1 row carry/);
});

test('a total that does not equal its rows is reported as a mismatch', () => {
  const breakdown = engine.buildFigureBreakdown({
    title: 'Counter Receipt Ledger',
    headers,
    rows,
    columnIndex: 2,
    total: 9500,
  });

  assert.equal(breakdown.matchesTotal, false);
  assert.equal(breakdown.difference, 500);
});

test('a percentage column is not treated as an additive figure', () => {
  const breakdown = engine.buildFigureBreakdown({
    title: 'Class Recovery Matrix',
    headers,
    rows,
    columnIndex: 3,
    total: 90,
  });

  assert.equal(breakdown, null);
});

test('an out-of-range column returns no breakdown', () => {
  assert.equal(
    engine.buildFigureBreakdown({ title: 'Report', headers, rows, columnIndex: 9, total: 0 }),
    null,
  );
});

test('a row without a receipt number still shows its position', () => {
  const breakdown = engine.buildFigureBreakdown({
    title: 'Report',
    headers: ['Class', 'Collected ₹'],
    rows: [['Class 1', 100], ['Class 2', 200]],
    columnIndex: 1,
    total: 300,
  });

  assert.equal(breakdown.components[0].reference, 'Class 1');
  assert.equal(breakdown.matchesTotal, true);
});

test('the reference column prefers the receipt number over the first column', () => {
  assert.equal(engine.pickReferenceColumn(['Class', 'Receipt No', 'Collected ₹']), 1);
  assert.equal(engine.pickReferenceColumn(['Label', 'Value']), 0);
});

test('the recovery rate figure states its formula and clamps at 100', () => {
  const normal = engine.buildRecoveryRateFigure({ collected: 920, demand: 1000 });
  assert.equal(normal.value, 92);
  assert.match(normal.formula, /× 100/);

  const over = engine.buildRecoveryRateFigure({ collected: 1200, demand: 1000 });
  assert.equal(over.value, 100);

  const zero = engine.buildRecoveryRateFigure({ collected: 0, demand: 0 });
  assert.equal(zero.value, 0);
  assert.match(zero.formula, /zero/);
});
