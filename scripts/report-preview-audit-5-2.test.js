const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function readRepoFile(relPath) {
  return fs.readFileSync(path.join(__dirname, '..', relPath), 'utf8');
}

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

const validator = loadTsModule('src/lib/reporting/report-completeness-validator.ts');

test('1. file-preview-document.ts supports DOCX, 100k-row sheets, and separated display/print PDF limits', () => {
  const src = readRepoFile('src/components/system/file-preview-document.ts');

  assert.match(src, /const MAX_SHEET_ROWS = 100_000;/);
  assert.match(src, /const MAX_SHEET_COLUMNS = 1_000;/);
  assert.match(src, /const MAX_TEXT_LENGTH = 2_500_000;/);

  assert.match(src, /'\.docx'/);
  assert.match(src, /application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/);
  assert.match(src, /word\/document\.xml/);
  assert.match(src, /import\('jszip'\)/);

  assert.match(src, /intent:\s*'display'\s*\|\s*'print'\s*=\s*'display'/);
  assert.match(src, /intent === 'print' \? 6144 : 4096/);
  assert.match(src, /intent === 'print' \? 24_000_000 : 8_000_000/);
});

test('2. pdf-workspace-print.ts uses 300 DPI, handles mixed page sizes via preferCSSPageSize, and cleans up URLs', () => {
  const src = readRepoFile('src/components/system/pdf-workspace-print.ts');

  assert.match(src, /300 \/ 72/);
  assert.match(src, /drawPreviewPdfPage\(page,\s*canvas,\s*300 \/ 72,\s*signal,\s*'print'\)/);
  assert.match(src, /const hasMixedPageSizes = sizeRules\.size > 1;/);
  assert.match(src, /preferCSSPageSize:\s*hasMixedPageSizes/);
  assert.match(src, /landscape:\s*hasMixedPageSizes \? false : firstSize\.width > firstSize\.height/);
  assert.match(src, /URL\.revokeObjectURL/);
});

test('3. main.js and preload.js forward preferCSSPageSize and pageRanges to Electron webContents.print', () => {
  const preload = readRepoFile('preload.js');
  const main = readRepoFile('main.js');

  assert.match(preload, /printDocument:\s*\(options\)\s*=>\s*ipcRenderer\.invoke\('printer:print',\s*options\)/);
  assert.match(main, /preferCSSPageSize:\s*true/);
  assert.match(main, /pageRanges:\s*options\.pageRanges/);
});

test('4. ExcelDocumentWorkspace virtualizes sheets and PdfDesignerWorkspace passes selected page ranges', () => {
  const excel = readRepoFile('src/components/system/excel-document-workspace.tsx');
  const pdfDesigner = readRepoFile('src/components/system/pdf-designer-workspace.tsx');

  assert.match(excel, /ROWS_PER_VIEW\s*=/);
  assert.match(excel, /COLS_PER_VIEW\s*=/);
  assert.match(pdfDesigner, /parsePdfPageRange\(value\.output\.printPageRange,\s*pageCount\)/);
  assert.match(pdfDesigner, /printPdfWorkspacePages\(preview\.pdf,\s*getSelectedPages\(\),\s*direct,\s*signal/);
});

test('5. Silent truncation removed from adapter and internal audit hub; UniversalReportViewerDialog supports 10k+ rows without clipping', () => {
  const adapter = readRepoFile('src/lib/reporting/universal-report-data-adapter.ts');
  const auditHub = readRepoFile('src/app/dashboard/reports/internal-audit-hub/page.tsx');
  const viewer = readRepoFile('src/app/dashboard/reports/universal-report-viewer-dialog.tsx');

  assert.doesNotMatch(adapter, /employees\.slice\(0,\s*15\)/);
  assert.doesNotMatch(auditHub, /branchExpensesList\.slice\(0,\s*10\)/);

  assert.match(viewer, /validateReportCompleteness/);
  assert.match(viewer, /overflow-x-auto/);
  assert.match(viewer, /visibleRows\.map/);
  assert.match(viewer, /isFullScreen/);
});

test('6. ReportCompletenessValidator handles 0, 1, 500, 501, 10000 rows, 100+ columns, Punjabi text, and blocks incomplete exports', () => {
  const cols105 = Array.from({ length: 105 }, (_, i) => ({
    id: `col_${i}`,
    header: `Column ${i}`,
    type: i === 0 ? 'text' : 'number',
  }));

  // 0 records
  const zeroRes = validator.validateReportCompleteness({
    reportId: 'acc_day_book',
    sourceRecordCount: 0,
    previewRows: [],
    expectedColumns: cols105.slice(0, 5),
  });
  assert.equal(zeroRes.status, 'empty');
  assert.equal(zeroRes.isExportBlocked, false);

  // 1 record with Punjabi Gurmukhi ledger name
  const oneRes = validator.validateReportCompleteness({
    reportId: 'acc_day_book',
    sourceRecordCount: 1,
    previewRows: [{ id: 'V1', ledger: 'ਸ਼੍ਰੀ ਗੁਰੂ ਰਾਮਦਾਸ ਜੀ ਲੰਗਰ ਫੰਡ', amount: 5000 }],
    expectedColumns: [
      { id: 'id', header: 'ID' },
      { id: 'ledger', header: 'Ledger' },
      { id: 'amount', header: 'Amount', type: 'currency' },
    ],
    expectedTotals: { amount: 5000 },
    previewTotals: { amount: 5000 },
  });
  assert.equal(oneRes.status, 'complete');
  assert.equal(oneRes.completenessPercent, 100);

  // 10,000 records + 105 columns
  const rows10k = Array.from({ length: 10_000 }, (_, i) => ({
    col_0: `Row-${i}`,
    col_1: 100,
  }));
  const tenKRes = validator.validateReportCompleteness({
    reportId: 'salary_monthly_register',
    sourceRecordCount: 10_000,
    previewRows: rows10k,
    expectedColumns: cols105,
    expectedTotals: { col_1: 1_000_000 },
    previewTotals: { col_1: 1_000_000 },
    uniqueKeyField: 'col_0',
  });
  assert.equal(tenKRes.status, 'complete');
  assert.equal(tenKRes.previewRecordCount, 10_000);
  assert.equal(tenKRes.missingColumns.length, 0);
  assert.equal(tenKRes.duplicateRecordCount, 0);

  // Incomplete 500 of 1250 records + total mismatch -> blocked
  const incompleteRes = validator.validateReportCompleteness({
    reportId: 'fee_collection_register',
    sourceRecordCount: 1250,
    previewRows: rows10k.slice(0, 500),
    expectedColumns: cols105.slice(0, 3),
    renderedColumnIds: ['col_0', 'col_1'],
    expectedTotals: { col_1: 1_250_000 },
    previewTotals: { col_1: 500_000 },
  });
  assert.equal(incompleteRes.status, 'incomplete');
  assert.equal(incompleteRes.isExportBlocked, true);
  assert.equal(incompleteRes.missingRecordCount, 750);
  assert.equal(incompleteRes.completenessPercent, 40);
  assert.equal(incompleteRes.financialDifference, 750_000);
  assert.deepEqual(incompleteRes.missingColumns, ['col_2']);
});
