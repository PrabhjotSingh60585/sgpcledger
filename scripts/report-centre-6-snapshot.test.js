const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const ts = require('typescript');
const XLSX = require('xlsx');

const root = path.resolve(__dirname, '..');
const modules = new Map();
function load(file) {
  const filename = path.resolve(root, file);
  if (modules.has(filename)) return modules.get(filename).exports;
  const module = { exports: {} };
  modules.set(filename, module);
  const requireFromFile = createRequire(filename);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function('require', 'module', 'exports', output)((id) => {
    const local = id.startsWith('@/') ? path.join(root, 'src', id.slice(2))
      : id.startsWith('.') ? path.resolve(path.dirname(filename), id) : '';
    const source = local && [`${local}.ts`, path.join(local, 'index.ts')].find((candidate) => fs.existsSync(candidate));
    return source ? load(source) : requireFromFile(id);
  }, module, module.exports);
  return module.exports;
}

const { createReportSnapshot, snapshotToReportPayload } = load('src/lib/reporting/report-snapshot.ts');
const { applyPdfReportLayout } = load('src/lib/reporting/pdf-report-layout.ts');
const { buildPdfReportBytes } = load('src/lib/reporting/pdf-report-builder.ts');
const { buildExcelReport } = load('src/lib/reporting/excel-report-builder.ts');

const columns = [
  { id: 'ref', header: 'Voucher reference', type: 'text' },
  { id: 'date', header: 'Date', type: 'date' },
  { id: 'amount', header: 'Amount', type: 'currency', aggregation: 'sum' },
  { id: 'outstanding', header: 'Outstanding', type: 'currency', aggregation: 'sum' },
  { id: 'rate', header: 'Share', type: 'percentage', aggregation: { ratio: { numerator: 'outstanding', denominator: 'amount' } } },
  { id: 'running', header: 'Running balance', type: 'currency', aggregation: 'last' },
  { id: 'ledgerCode', header: 'Ledger code', type: 'text' },
];

const fixtureRows = [
  { ref: 'KEEP-01', date: '2026-04-02', amount: 100.01, outstanding: 25, rate: 25, running: 100.01, ledgerCode: '0010', _sourceRecordId: 'vouchers/1' },
  { ref: 'KEEP-02', date: '2026-04-03', amount: -20.02, outstanding: -5, rate: 25, running: 79.99, ledgerCode: '0020', _sourceRecordId: 'vouchers/2' },
  { ref: 'KEEP-03', date: '2026-04-05', amount: 55, outstanding: 0, rate: 0, running: 134.99, ledgerCode: '0030', _sourceRecordId: 'vouchers/3' },
  { ref: 'OMIT-04', date: '2026-04-07', amount: 99, outstanding: 21, rate: 21, running: 233.99, ledgerCode: '0040', _sourceRecordId: 'vouchers/4' },
];

function createSnapshot(overrides = {}) {
  return createReportSnapshot({
    reportId: 'reconciliation-fixture',
    sourceFunctionId: 'fixture.vouchers',
    institutionIds: ['school-a'],
    filters: { branchId: 'school-a', financialYear: '2026-2027', search: 'keep', hideZeroBalance: true },
    columns,
    rows: fixtureRows,
    templateVersion: '2',
    ...overrides,
  });
}

function readWorkbook(payload) {
  const bytes = XLSX.write(buildExcelReport(payload), { bookType: 'xlsx', type: 'buffer' });
  const workbook = XLSX.read(bytes, { cellDates: true, cellNF: true });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  return { workbook, sheet, rows: XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true }) };
}

async function readPdf(bytes) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: bytes, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      pages.push((await page.getTextContent()).items.map((item) => item.str).join(' '));
      page.cleanup();
    }
    return { pages, metadata: (await pdf.getMetadata()).info };
  } finally {
    await task.destroy();
  }
}

test('typed PDF and XLSX artifacts preserve one filtered snapshot and explicit aggregation', async () => {
  const snapshot = await createSnapshot({ filters: {
    branchId: 'school-a', financialYear: '2026-2027', search: 'keep', hideZeroBalance: true,
    dateRange: { from: '2026-04-01', to: '2026-04-30' },
  } });
  assert.equal(snapshot.recordCount, 2);
  assert.equal(snapshot.totals.amount, 79.99);
  assert.equal(snapshot.totals.outstanding, 20);
  assert.equal(snapshot.totals.running, 79.99);
  assert.equal(snapshot.totals.rate, 20 / 79.99 * 100);
  assert.equal(snapshot.totals.ledgerCode, undefined);
  assert.deepEqual(snapshot.sourceRecordIds, ['vouchers/1', 'vouchers/2']);
  assert.ok(Object.isFrozen(snapshot.rows[0]));
  assert.ok(Object.isFrozen(snapshot.columns[4].aggregation.ratio));

  const payload = snapshotToReportPayload(snapshot, { title: 'Report parity test', branchName: 'School A' });
  const layout = applyPdfReportLayout(payload, {
    fontFamily: 'helvetica',
    showGrandTotals: false,
    columns: [{ id: 'amount', width: 40, visible: false, order: 0, customHeader: 'Changed' }],
  }, true);
  assert.deepEqual(layout.tableData.rows, payload.tableData.rows);
  assert.deepEqual(layout.tableData.totalsRow, payload.tableData.totalsRow);
  assert.deepEqual(layout.tableData.columns.map((column) => column.id), columns.map((column) => column.id));

  const { rows } = readWorkbook(payload);
  const data = rows.slice(rows.findIndex((row) => row[0] === 'VOUCHER REFERENCE') + 1);
  assert.deepEqual(data.map((row) => row[0]), ['KEEP-01', 'KEEP-02', 'Grand Total']);
  assert.deepEqual(data.map((row) => row[2]), [100.01, -20.02, 79.99]);
  assert.equal(data[0][1].toISOString().slice(0, 10), '2026-04-02');
  assert.equal(data[0][6], '0010');
  assert.equal(data[2][6] || '', '');
  assert.equal(data[2][4], 20 / 79.99);
  assert.ok(rows.flat().includes(`Document Ref: ${snapshot.snapshotId}`));
  assert.ok(rows.flat().includes('Date Range: 2026-04-01 to 2026-04-30'));

  const pdf = await readPdf(await buildPdfReportBytes(layout));
  const pageText = pdf.pages.join(' ');
  assert.match(pageText, /KEEP-01.*KEEP-02.*Grand Total/);
  assert.match(pageText, /100\.01.*-20\.02.*79\.99/);
  assert.match(pageText, /2026-2027/);
  assert.match(pageText, /2026-04-01 to 2026-04-30 \| 2 records/);
  assert.doesNotMatch(pageText, /KEEP-03|OMIT-04/);
  assert.ok(pdf.metadata.Subject.includes(snapshot.dataHash));
});

test('snapshot regenerates without mutating source records and handles empty and incomplete datasets', async () => {
  const first = await createSnapshot();
  const refreshed = await createSnapshot();
  assert.notEqual(first.snapshotId, refreshed.snapshotId);
  assert.equal(first.dataHash, refreshed.dataHash);
  const changed = await createSnapshot({ rows: [{ ...fixtureRows[0], amount: 120.04 }] });
  assert.notEqual(first.dataHash, changed.dataHash);
  assert.equal(changed.recordCount, 1);
  assert.equal(changed.totals.amount, 120.04);
  assert.equal(fixtureRows[0].amount, 100.01);
  const empty = await createSnapshot({ rows: [] });
  assert.equal(empty.recordCount, 0);
  assert.equal(empty.totals, undefined);
  assert.equal(empty.completeness, 'complete');
  const missing = await createSnapshot({ rows: [{ ...fixtureRows[0], amount: undefined }] });
  assert.equal(missing.validationStatus, 'failed');
  assert.equal(missing.completeness, 'partial');
  assert.equal(missing.rows[0].amount, null);
  assert.equal(missing.totals.amount, null);
  const reverseOrder = await createSnapshot({ filters: {
    financialYear: '2026-2027', sort: { columnId: 'ref', direction: 'descending' }, search: 'keep', hideZeroBalance: true,
  } });
  assert.deepEqual(reverseOrder.rows.map((row) => row.ref), ['KEEP-02', 'KEEP-01']);
  assert.equal(reverseOrder.totals.running, 79.99);
});

test('the PDF has every record in a 501-row report in order, including Punjabi text', async () => {
  const rows = Array.from({ length: 501 }, (_, index) => ({
    ref: `ENTRY${String(index + 1).padStart(4, '0')}`,
    description: index === 0 ? 'ਪੰਜਾਬੀ' : `A long description that should remain readable across multiple lines. Record ${index + 1}.`,
    amount: 1,
    _sourceRecordId: `fixtures/${index + 1}`,
  }));
  const snapshot = await createSnapshot({
    rows,
    columns: [{ id: 'ref', header: 'Reference' }, { id: 'description', header: 'Description', width: 45 }, columns[2]],
    filters: { financialYear: '2026-2027' },
  });
  const payload = snapshotToReportPayload(snapshot, { title: 'Multipage fixture' });
  const pdf = await readPdf(await buildPdfReportBytes(payload));
  assert.ok(pdf.pages.length > 1);
  const text = pdf.pages.join(' ');
  assert.deepEqual(text.match(/ENTRY\d{4}/g), rows.map(({ ref }) => ref));
  assert.match(text, /ਪੰਜਾਬੀ/);
  assert.match(text, /Grand Total.*501\.00/);
});

test('wide PDF carries columns beyond the first 100 and XLSX carries all 10,000 records and additional sheets', async () => {
  const wideColumns = Array.from({ length: 101 }, (_, index) => ({ id: `col${index}`, header: `FIELD${index + 1}` }));
  const wideRow = Object.fromEntries(wideColumns.map((column, index) => [column.id, `CELL${index + 1}`]));
  const wideSnapshot = await createSnapshot({ columns: wideColumns, rows: [{ ...wideRow, _sourceRecordId: 'fixtures/wide' }], filters: { financialYear: '2026-2027' } });
  const widePayload = snapshotToReportPayload(wideSnapshot, { title: 'Wide fixture', pdfCustomization: { fontFamily: 'helvetica' } });
  const widePdf = await readPdf(await buildPdfReportBytes(widePayload));
  assert.ok(widePdf.pages.length > 1);
  assert.match(widePdf.pages.join(' '), /CELL101/);

  const rows = Array.from({ length: 10_000 }, (_, index) => ({ ref: `LARGE-${index + 1}`, amount: 1.01, _sourceRecordId: `fixtures/${index + 1}` }));
  const snapshot = await createSnapshot({ rows, columns: [columns[0], columns[2]], filters: { financialYear: '2026-2027' } });
  const payload = snapshotToReportPayload(snapshot, { title: 'Large fixture' });
  payload.additionalSheets = [{ name: 'Wide', columns: wideColumns, rows: [wideRow] }];
  const book = readWorkbook(payload);
  assert.deepEqual(book.rows.at(-2), ['LARGE-10000', 1.01]);
  assert.deepEqual(book.rows.at(-1), ['Grand Total', 10_100]);
  const secondSheet = XLSX.utils.sheet_to_json(book.workbook.Sheets.Wide, { header: 1 });
  assert.equal(secondSheet.at(-1)[100], 'CELL101');
});


test('legacy PDF and Excel preserve new fields, missing values, full descriptions and named column positions', async () => {
  const source = {
    filename: 'legacy-report',
    orientation: 'landscape',
    metadata: { title: 'Legacy completeness', pdfCustomization: { fontFamily: 'helvetica' } },
    tableData: {
      columns: [{ id: 'name', header: 'Name' }, { id: 'amount', header: 'Amount', type: 'currency' }, { id: 'notes', header: 'Notes' }],
      rows: [['ROWONE', undefined, 'Long description with final marker ENDOFNOTE'], { name: 'ROWTWO', amount: 'Pending', notes: 'LASTNOTE' }],
    },
  };
  const payload = applyPdfReportLayout(source, { orientation: 'auto', textWrap: false, columns: [
    { id: 'amount', visible: true, order: 0, width: 22, align: 'right', customHeader: 'Amount' },
    { id: 'name', visible: true, order: 1, width: 10, align: 'left', customHeader: 'Name' },
  ] });
  assert.equal(payload.orientation, 'auto');
  assert.deepEqual(payload.tableData.columns.map(c => c.id), ['amount', 'name', 'notes']);
  assert.deepEqual(payload.tableData.rows[0], [undefined, 'ROWONE', 'Long description with final marker ENDOFNOTE']);
  const workbook = readWorkbook(payload);
  assert.ok(workbook.rows.flat().includes('Pending'));
  assert.ok(workbook.rows.flat().includes('LASTNOTE'));
  const pdf = await readPdf(await buildPdfReportBytes(payload));
  assert.match(pdf.pages.join(' '), /ENDOFNOTE/);
  assert.match(pdf.pages.join(' '), /Pending/);
  assert.match(pdf.pages.join(' '), /LASTNOTE/);
});

test('an absent declared source field is flagged rather than silently producing a blank column', async () => {
  const { ledgerCode, ...incomplete } = fixtureRows[0];
  const snapshot = await createSnapshot({ rows: [incomplete] });
  assert.equal(snapshot.validationStatus, 'failed');
  assert.ok(snapshot.warnings.some(warning => warning.includes('Ledger code')));
  assert.equal(snapshot.rows[0].ledgerCode, null);
});
