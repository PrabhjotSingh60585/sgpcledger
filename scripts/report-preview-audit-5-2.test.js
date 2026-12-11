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
const feeTotals = loadTsModule('src/lib/fee-report-totals.ts');
const feeColumnContracts = loadTsModule('src/lib/fee-report-column-contracts.ts');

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
    renderedColumnIds: cols105.slice(0, 5).map(column => column.id),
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
    renderedColumnIds: ['id', 'ledger', 'amount'],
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
    renderedColumnIds: cols105.map(column => column.id),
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

test('7. ReportCompletenessValidator blocks extra rows, duplicate identities, and missing required cells', () => {
  const result = validator.validateReportCompleteness({
    reportId: 'fee_collection_register',
    sourceRecordCount: 1,
    previewRows: [{ receiptNo: 'R-1', amount: 25 }, { receiptNo: 'R-1' }],
    expectedColumns: [
      { id: 'receiptNo', header: 'Receipt', type: 'text', required: true },
      { id: 'amount', header: 'Amount', type: 'currency', aggregation: 'sum', required: true },
    ],
    renderedColumnIds: ['receiptNo', 'amount'],
    uniqueKeyField: 'receiptNo',
    expectedTotals: { amount: 25 },
    previewTotals: { amount: 25 },
  });

  assert.equal(result.status, 'incomplete');
  assert.equal(result.isExportBlocked, true);
  assert.equal(result.extraRecordCount, 1);
  assert.equal(result.duplicateRecordCount, 1);
  assert.equal(result.missingValueCount, 1);
  assert.equal(result.invalidFinancialValueCount, 1);
});

test('8. ReportCompletenessValidator blocks missing identities, invalid financial values, and unavailable sources', () => {
  const invalidRows = validator.validateReportCompleteness({
    reportId: 'fee_collection_register',
    sourceRecordCount: 1,
    previewRows: [{ amount: 'not-money' }],
    expectedColumns: [
      { id: 'receiptNo', header: 'Receipt', type: 'text', required: true },
      { id: 'amount', header: 'Amount', type: 'currency', aggregation: 'sum', required: true },
    ],
    uniqueKeyField: 'receiptNo',
    expectedTotals: { amount: Number.NaN },
    previewTotals: { amount: 'not-money' },
  });

  assert.equal(invalidRows.status, 'incomplete');
  assert.equal(invalidRows.isExportBlocked, true);
  assert.equal(invalidRows.missingIdentityCount, 1);
  assert.ok(invalidRows.invalidFinancialValueCount >= 3);

  const unavailable = validator.validateReportCompleteness({
    reportId: 'missing_report',
    sourceRecordCount: 0,
    previewRows: [],
    expectedColumns: [],
    sourceState: 'not-implemented',
  });
  assert.equal(unavailable.status, 'incomplete');
  assert.equal(unavailable.isExportBlocked, true);
});

test('9. ReportCompletenessValidator treats empty rendered columns and invalid record counts as incomplete', () => {
  const missingRenderedColumns = validator.validateReportCompleteness({
    reportId: 'sample',
    sourceRecordCount: 1,
    previewRows: [{ id: 'A' }],
    expectedColumns: [{ id: 'id', header: 'ID' }],
    renderedColumnIds: [],
  });
  assert.equal(missingRenderedColumns.status, 'incomplete');
  assert.deepEqual(missingRenderedColumns.missingColumns, ['id']);

  const invalidCount = validator.validateReportCompleteness({
    reportId: 'sample',
    sourceRecordCount: Number.POSITIVE_INFINITY,
    previewRows: [],
    expectedColumns: [],
  });
  assert.equal(invalidCount.status, 'incomplete');
});

test('10. Report column totals use aggregation metadata, not visible headers or column order', () => {
  const totals = validator.calculateReportColumnTotals([
    { id: 'balance', header: 'Demand', type: 'currency', aggregation: 'closingBalance' },
    { id: 'demand', header: 'Notes', type: 'currency', aggregation: 'sum' },
    { id: 'recoveryRate', header: 'Collection Amount', type: 'percentage', aggregation: 'none' },
  ], [
    { balance: 100, demand: 50, recoveryRate: 25 },
    { balance: 200, demand: 70, recoveryRate: 50 },
  ]);
  assert.deepEqual(totals, { demand: 120 });
});

test('11. Per-column financial mismatches cannot cancel into a zero completeness difference', () => {
  const result = validator.validateReportCompleteness({
    reportId: 'trial_balance',
    sourceRecordCount: 1,
    previewRows: [{ id: 'ledger-1', debit: 10, credit: 0 }],
    expectedColumns: [
      { id: 'id', header: 'Ledger' },
      { id: 'debit', header: 'Debit', type: 'currency', aggregation: 'sum' },
      { id: 'credit', header: 'Credit', type: 'currency', aggregation: 'sum' },
    ],
    renderedColumnIds: ['id', 'debit', 'credit'],
    expectedTotals: { debit: 10, credit: 0 },
    previewTotals: { debit: 5, credit: 5 },
  });
  assert.equal(result.status, 'incomplete');
  assert.equal(result.isExportBlocked, true);
  assert.equal(result.totalDiscrepancies.length, 2);
  assert.match(result.summaryText, /absolute difference: ₹10/);
});

test('12. Fee totals use report contracts, preserve separate balances, and withhold invalid totals', () => {
  const contracts = feeColumnContracts.buildFeeReportColumnContracts('classwise-summary', [
    'Balance', 'Notes', 'Students', 'Demand', 'Collected', 'Outstanding', 'Recovery',
  ]);
  const rows = [['A', 'Primary', 10, 1000, 700, 300, '70%']];
  const totals = feeTotals.computeFeeColumnTotals(contracts, rows);
  const stats = feeTotals.deriveFeeReportStats(contracts, totals);
  const totalsRow = feeTotals.buildFeeTotalsById(contracts, rows);

  assert.deepEqual(totals.moneyColumnIndexes, [3, 4, 5]);
  assert.equal(totals.grandTotal, undefined);
  assert.deepEqual(stats, { totalDemand: 1000, totalCollected: 700, totalOutstanding: 300 });
  assert.equal(totalsRow.col_3, 1000);
  assert.equal(totalsRow.col_4, 700);
  assert.equal(totalsRow.col_5, 300);
  assert.equal(totalsRow.col_6, '70%');

  const invalidRows = [['A', 'Primary', 10, 1000, 'not-money', 300, '70%']];
  const invalidTotals = feeTotals.computeFeeColumnTotals(contracts, invalidRows);
  assert.equal(invalidTotals.invalidValueCount, 1);
  assert.equal(feeTotals.buildFeeTotalsById(contracts, invalidRows), undefined);
  assert.deepEqual(feeTotals.deriveFeeReportStats(contracts, invalidTotals), {});
});

test('13. Fee report contracts match dynamic head, percentage, and payment-mode columns', () => {
  const studentHeaders = [
    'S.No', 'Admission No.', 'Student Name', 'Parent Name', 'Class & Section', 'Fee Structure',
    'Fee Demand', 'Paid Amount', 'Outstanding Balance', 'Latest Receipt Date', 'Receipt No.', 'Payment Mode',
    'Tuition Due', 'Tuition Received', 'Tuition Balance',
  ];
  const studentContracts = feeColumnContracts.buildFeeReportColumnContracts('student-register', studentHeaders);
  assert.deepEqual(
    studentContracts.slice(12).map(column => column.financialRole),
    ['demand', 'collected', 'outstanding'],
  );
  assert.equal(feeTotals.computeFeeColumnTotals(studentContracts, [[
    1, 'A-1', 'Student', 'Parent', 'Class', 'Structure', 100, 50, 50, '01/04/2026', 'R-1', 'Cash', 100, 50, 50,
  ]]).invalidValueCount, 0);

  const feeDueContracts = feeColumnContracts.buildFeeReportColumnContracts('fee-due', [
    'S.No.', 'Admission No.', 'Roll No.', 'Student Name', 'Father Name', 'Mother Name', 'DOB',
    'Mobile No.', 'Class & Section', 'Fee Month', 'Due Amount (₹)', 'Late Fine (₹)', 'Percentage',
  ]);
  assert.equal(feeDueContracts[12].type, 'percentage');
  assert.equal(feeDueContracts[12].aggregation, 'none');

  const auditContracts = feeColumnContracts.buildFeeReportColumnContracts('fee-collection-audit', [
    'Sr.No', 'Date', 'Fee Type', 'Rec.No', 'Student Name', 'Adm No', 'Class & Sec', 'Father Name',
    'Annual Charges (₹)', 'Tuition Fee (₹)', 'Transport Fee (₹)', 'Late Fine (₹)', 'Discount (₹)',
    'Mode', 'Total (₹)',
  ]);
  assert.equal(auditContracts[13].type, 'text');
  assert.equal(auditContracts[13].aggregation, 'none');
  assert.equal(auditContracts[14].financialRole, 'collected');
  assert.equal(feeTotals.computeFeeColumnTotals(auditContracts, [[
    1, '01/04/2026', 'FEE', 'R-1', 'Student', 'A-1', 'Class', 'Parent', 10, 20, 5, 0, 0, 'Cash', 35,
  ]]).invalidValueCount, 0);
});
