const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../src/lib/reporting/report-column-layout.ts');
let helpers;
try {
  // CI uses the repository TypeScript compiler; standalone Node 24 supports type stripping.
  const ts = require('typescript');
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', js)(mod, mod.exports, require);
  helpers = mod.exports;
} catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND') throw error;
  helpers = require(file);
}
const { resolveReportColumns, projectReportColumns, reportNumericValue, planReportColumnWidths } = helpers;
const columns = [{ id: 'name', header: 'Name' }, { id: 'balance', header: 'Balance', type: 'currency' }, { id: 'status', header: 'Status' }];
const data = { columns, rows: [['A', 19, 'Open'], { name: 'B', balance: 0, status: 'Closed' }], totalsRow: ['Total', 19, ''] };
const settings = [{ id: 'balance', order: 0, visible: true }, { id: 'name', order: 1, visible: true }, { id: 'deleted', order: -1, visible: true }];
test('stale templates preserve new columns and correctly align arrays, objects and totals', () => {
  const projected = projectReportColumns(data, resolveReportColumns(columns, settings));
  assert.deepEqual(projected.columns.map(c => c.id), ['balance', 'name', 'status']);
  assert.deepEqual(projected.rows[0], [19, 'A', 'Open']);
  assert.deepEqual(projected.rows[1], data.rows[1]);
  assert.deepEqual(projected.totalsRow, [19, 'Total', '']);
});
test('explicit visibility is respected but unconfigured fields stay visible', () => {
  const result = resolveReportColumns(columns, [{ id: 'name', visible: false, order: 0 }]);
  assert.deepEqual(result.filter(c => c.visible).map(c => c.column.id), ['balance', 'status']);
  assert.ok(resolveReportColumns(columns, columns.map(c => ({ id: c.id, visible: false, order: 0 }))).every(c => c.visible));
});
test('certified snapshot preserves schema, headers and all rows despite stale template', () => {
  const result = resolveReportColumns(columns, [{ id: 'status', visible: false, customHeader: 'Incorrect title', width: 35, order: 0 }], true);
  assert.deepEqual(result.map(c => c.column.header), ['Name', 'Balance', 'Status']);
  assert.ok(result.every(c => c.visible));
  assert.equal(result[2].column.width, 35);
});
test('numeric parsing never invents zero for unknown fields', () => {
  for (const value of [null, undefined, '', '-', 'pending', '1,2', 'NA', Infinity, '123abc']) assert.equal(reportNumericValue(value), undefined);
  for (const [value, expected] of [['₹ 0.00', 0], ['Rs. 1,23,456.78', 123456.78], ['1,234,567.89', 1234567.89], ['(12.00)', -12], [0, 0]]) assert.equal(reportNumericValue(value), expected);
});
test('wide tables retain every column and use continuation pages', () => {
  const wide = Array.from({ length: 40 }, (_, index) => ({ id: String(index), header: 'Amount', type: 'currency' }));
  const plan = planReportColumnWidths(wide, 500, 1, 1);
  assert.equal(plan.widths.length, 40);
  assert.ok(plan.widths.every(w => w >= 68 && w <= 500));
  assert.equal(plan.horizontalPageBreak, true);
  assert.equal(plan.repeatFirstColumn, true);
});
test('normal tables fit page width even with extreme width weights', () => {
  const plan = planReportColumnWidths([{ ...columns[0], width: 1 }, { ...columns[1], width: 10000 }], 500, 1, 1);
  assert.ok(plan.widths[0] >= 44);
  assert.ok(Math.abs(plan.widths.reduce((a, b) => a + b, 0) - 500) < 0.01);
  assert.equal(plan.horizontalPageBreak, false);
});
