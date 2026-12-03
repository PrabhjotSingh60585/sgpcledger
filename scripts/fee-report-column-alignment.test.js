const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..');
const cache = new Map();

function loadTsModule(relPath) {
  const key = path.relative(ROOT, path.join(ROOT, relPath));
  if (cache.has(key)) return cache.get(key);
  const fullPath = path.join(ROOT, relPath);
  const resolverRoot = relPath;
  const compiled = ts.transpileModule(fs.readFileSync(fullPath, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      jsx: ts.JsxEmit.React,
    },
  }).outputText;
  const mod = { exports: {} };
  cache.set(key, mod.exports);
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn(
    (id) => {
      if (id.startsWith('@/')) {
        const resolved = path.join(ROOT, 'src', id.slice(2));
        for (const ext of ['.ts', '.tsx', '.js']) {
          if (fs.existsSync(resolved + ext)) return loadTsModule(path.relative(ROOT, resolved + ext));
        }
      }
      if (id.startsWith('./') || id.startsWith('../')) {
        const resolved = path.resolve(path.dirname(path.join(ROOT, resolverRoot)), id);
        for (const ext of ['.ts', '.tsx', '.js']) {
          if (fs.existsSync(resolved + ext)) return loadTsModule(path.relative(ROOT, resolved + ext));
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

const students = [
  { id: 'S1', name: 'Harjit Singh', admissionNo: '1001', classId: 'C1', section: 'A', fatherName: 'Gurmeet Singh' },
  { id: 'S2', name: 'Simran Kaur', admissionNo: '1002', classId: 'C2', section: 'B', fatherName: 'Jaspal Singh' },
];
const classFees = [
  { id: 'C1', name: 'Class 7', section: 'A', monthlyFee: 1200 },
  { id: 'C2', name: 'Class 8', section: 'B', monthlyFee: 1500 },
];
const receipts = [
  {
    id: 'R1', branchId: 'B1', studentId: 'S1', receiptNo: '0001', receiptDate: '2026-04-05',
    amount: 2400, amountPaid: 2400, mode: 'Cash', status: 'Paid', period: 'April 2026',
    items: [{ headName: 'Tuition Fee', paidAmount: 2000 }, { headName: 'Annual Charges', paidAmount: 400 }],
  },
  {
    id: 'R2', branchId: 'B1', studentId: 'S2', receiptNo: '0002', receiptDate: '2026-04-06',
    amount: 1500, amountPaid: 1500, mode: 'Online', status: 'Paid', period: 'April 2026',
    utrNumber: 'UTR123456', items: [{ headName: 'Tuition Fee', paidAmount: 1500 }],
  },
];

test('every fee report keeps each value under its own header', () => {
  const dataset = loadTsModule('src/lib/fee-reports-dataset.ts');
  assert.ok(dataset.FEE_REPORT_DEFINITIONS.length >= 15);

  const reportIds = dataset.FEE_REPORT_DEFINITIONS.map((meta) => meta.id);
  for (const reportId of reportIds) {
    const report = dataset.generateLiveDatabaseReport(
      reportId,
      students,
      receipts,
      classFees,
      [],
      'Baba Ajapal Singh Khalsa Public School, Nabha',
      '2026-2027',
      []
    );
    assert.ok(Array.isArray(report.headers) && report.headers.length > 0, `${reportId} has no headers`);
    for (const row of report.rows) {
      assert.equal(row.length, report.headers.length, `${reportId} row does not follow its columns`);
    }
  }
});

test('remapped report rows stay under their own column after a template hides or reorders columns', () => {
  const { remapReportRowsToColumns } = loadTsModule('src/lib/fee-report-totals.ts');
  const source = [{ id: 'col_0' }, { id: 'col_1' }, { id: 'col_2' }, { id: 'col_3' }];
  const target = [source[2], source[0], source[3]];
  const rows = [['Adm', 'Harjit', '1001', 2400], { col_2: 'keyed' }];

  const remapped = remapReportRowsToColumns(source, target, rows);
  assert.deepEqual(remapped[0], ['1001', 'Adm', 2400]);
  assert.deepEqual(remapped[1], { col_2: 'keyed' });
});

test('re-mapping any live fee report by column id preserves every value', () => {
  const dataset = loadTsModule('src/lib/fee-reports-dataset.ts');
  const { remapReportRowsToColumns } = loadTsModule('src/lib/fee-report-totals.ts');

  for (const meta of dataset.FEE_REPORT_DEFINITIONS) {
    const report = dataset.generateLiveDatabaseReport(
      meta.id,
      students,
      receipts,
      classFees,
      [],
      'Baba Ajapal Singh Khalsa Public School, Nabha',
      '2026-2027',
      []
    );
    const columns = report.headers.map((_, idx) => ({ id: `col_${idx}` }));
    const reordered = [...columns].reverse();
    const remapped = remapReportRowsToColumns(columns, reordered, report.rows);
    remapped.forEach((row, rowIndex) => {
      assert.deepEqual(row, [...report.rows[rowIndex]].reverse(), `${meta.id} lost a value while re-mapping columns`);
    });
  }
});
