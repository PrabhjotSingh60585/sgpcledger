const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const XLSX = require('xlsx');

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
  fn(
    (id) => {
      if (id.startsWith('./') || id.startsWith('../')) {
        const candidate = path.resolve(path.dirname(fullPath), id) + '.ts';
        if (fs.existsSync(candidate)) {
          return loadTsModule(path.relative(path.join(__dirname, '..'), candidate));
        }
      }
      if (id.startsWith('@/')) {
        const candidate = path.join(__dirname, '..', 'src', id.slice(2)) + '.ts';
        if (fs.existsSync(candidate)) {
          return loadTsModule(path.relative(path.join(__dirname, '..'), candidate));
        }
      }
      return require(id);
    },
    mod,
    mod.exports,
    fullPath,
    path.dirname(fullPath)
  );
  return mod.exports;
}

const layout = loadTsModule('src/lib/reporting/report-column-layout.ts');
const excelBuilder = loadTsModule('src/lib/reporting/excel-report-builder.ts');

test('1. resolveReportColumns keeps new schema columns visible by default and planReportPageColumns handles 101 columns', () => {
  const canonical = Array.from({ length: 101 }, (_, i) => ({
    id: `col_${i}`,
    header: `Field ${i}`,
    type: i === 0 ? 'text' : 'currency',
    width: 70,
  }));

  const projected = layout.resolveReportColumns(canonical, [
    { id: 'col_2', order: 0, visible: true },
    { id: 'col_1', visible: false },
  ]);
  assert.equal(projected[0].id, 'col_2');
  assert.ok(!projected.some((c) => c.id === 'col_1'));
  assert.ok(projected.some((c) => c.id === 'col_100'));

  const panels = layout.planReportPageColumns(canonical, 500, 70);
  assert.ok(panels.length > 10);
  assert.equal(panels[0][0].id, 'col_0');
  assert.equal(panels[1][0].id, 'col_0'); // repeated identity column
});

test('2. buildExcelReport + XLSX read-back preserves 10,000 rows, genuine zero vs null/missing, and leading-zero IDs', () => {
  const rows = Array.from({ length: 10_000 }, (_, i) => ({
    code: `00${i + 1}`,
    amount: i === 0 ? 0 : i === 1 ? null : 150,
    label: i === 9999 ? 'FINAL-10000' : `Row ${i + 1}`,
  }));

  const wb = excelBuilder.buildExcelReport({
    metadata: {
      title: 'Completeness Parity Register',
      branchName: 'SGPC Test School',
      sessionOrPeriod: 'FY 2026-27',
    },
    tableData: {
      columns: [
        { id: 'code', header: 'Code', type: 'text' },
        { id: 'amount', header: 'Amount', type: 'currency' },
        { id: 'label', header: 'Label', type: 'text' },
      ],
      rows,
      totalsRow: { code: 'GRAND TOTAL', amount: 150 * 9998, label: '' },
    },
  });

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const readBack = XLSX.read(buf, { type: 'buffer' });
  const sheet = readBack.Sheets[readBack.SheetNames[0]];
  const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

  // Find header row
  const headerIdx = matrix.findIndex((r) => r[0] === 'CODE' && r[1] === 'AMOUNT');
  assert.ok(headerIdx >= 0);
  const dataStart = headerIdx + 1;

  // Row 0: leading zero preserved, genuine 0 preserved as numeric 0
  assert.equal(matrix[dataStart][0], '001');
  assert.equal(matrix[dataStart][1], 0);

  // Row 1: missing/null numeric value remains blank '', NOT false 0
  assert.equal(matrix[dataStart + 1][1], '');

  // Row 9999 (10,000th row) present
  assert.equal(matrix[dataStart + 9999][2], 'FINAL-10000');
});

test('3. Report audit distinguishes declared reports from verified reports', () => {
  const inv = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'report-audit-inventory.json'), 'utf8'));
  const gates = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'report-release-gates.json'), 'utf8'));
  assert.equal(inv.seedReportsCount, 256);
  assert.equal(inv.summary.declarationPresent, 256);
  assert.equal(inv.summary.verified, 0);
  assert.equal(inv.summary.unverified, 256);
  assert.equal(inv.summary.unresolved, 0);
  assert.equal(inv.fiveLinkedUniversalProviders.length, 5);
  assert.equal(gates.releaseReadiness, 'BLOCKED');
  assert.equal(gates.gates.G02_data_contract.status, 'BLOCKED');
});
