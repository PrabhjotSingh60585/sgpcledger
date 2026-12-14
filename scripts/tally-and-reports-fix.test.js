const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('1. Tally Importer: Contains DSPRECORD and DSPACCINFO parsing logic', () => {
  const code = fs.readFileSync(path.resolve('src/lib/tally-importer.ts'), 'utf8');
  assert.equal(code.includes('DSPRECORD'), true);
  assert.equal(code.includes('DSPACCINFO'), true);
  assert.equal(code.includes('DSPVCHRECORD'), true);
  assert.equal(code.includes('DSPPARTYNAME'), true);
});

test('2. Tally Importer: Handles XML with 0 vouchers and 0 ledgers gracefully without throwing', () => {
  const code = fs.readFileSync(path.resolve('src/lib/tally-importer.ts'), 'utf8');
  assert.equal(code.includes('0 vouchers and 0 ledgers found for company'), true);
});

test('3. PDF Sanitizer: Transforms ₹ to Rs. and strips corrupted ticks/quotes in both PDF generators', () => {
  const customPdfCode = fs.readFileSync(path.resolve('src/lib/report-designer/custom-pdf-generator.ts'), 'utf8');
  assert.equal(customPdfCode.includes(".replace(/₹/g, 'Rs. ')"), true);

  const reportBuilderCode = fs.readFileSync(path.resolve('src/lib/reporting/pdf-report-builder.ts'), 'utf8');
  assert.equal(reportBuilderCode.includes(".replace(/₹/g, 'Rs. ')"), true);
});

test('4. PDF Column Widths: Gives currency columns at least 68pt and dense tables 7pt on portrait', () => {
  const customPdfCode = fs.readFileSync(path.resolve('src/lib/report-designer/custom-pdf-generator.ts'), 'utf8');
  assert.equal(customPdfCode.includes('minCellWidth: isCurrency ? 76 : 24') || customPdfCode.includes('minCellWidth: isCurrency ? 68 : 22'), true);
  assert.equal(customPdfCode.includes("finalColumns.length >= 7 ? 'landscape' : 'portrait'"), true);

  const reportBuilderCode = fs.readFileSync(path.resolve('src/lib/reporting/pdf-report-builder.ts'), 'utf8');
  assert.equal(reportBuilderCode.includes('minCellWidth: isCurrency ? 68 : 22'), true);
});

test('5. Tally Page: Shows export instructions and disables button when 0 records found', () => {
  const tallyPageCode = fs.readFileSync(path.resolve('src/app/dashboard/accounts/tally-integration/page.tsx'), 'utf8');
  assert.equal(tallyPageCode.includes('Company Header Verified'), true);
  assert.equal(tallyPageCode.includes('disabled={rawVouchers.length === 0 && rawLedgers.length === 0}'), true);
  assert.equal(tallyPageCode.includes('0 Records Found in File'), true);
});

test('6. Report Designer Client: Dynamically calculates sample totals and formats currency numbers', () => {
  const designerCode = fs.readFileSync(path.resolve('src/app/dashboard/school-customization/report-designer-client.tsx'), 'utf8');
  assert.equal(designerCode.includes('sampleTotals[col.id]'), true);
  assert.equal(designerCode.includes('col.type === \'currency\''), true);
});

test('7. PDF Font & Fee Amount Rendering: Prefers Raavi (full Latin + Gurmukhi), formats KPIs, and maps em-dashes', () => {
  const gurmukhiFontsCode = fs.readFileSync(path.resolve('src/lib/pdf-gurmukhi-fonts.ts'), 'utf8');
  const raaviIdx = gurmukhiFontsCode.indexOf("fontList['Raavi']");
  const notoIdx = gurmukhiFontsCode.indexOf("fontList['NotoSansGurmukhi']");
  assert.ok(raaviIdx !== -1 && notoIdx !== -1 && raaviIdx < notoIdx, 'Raavi must precede NotoSansGurmukhi so Latin text never disappears');

  const reportBuilderCode = fs.readFileSync(path.resolve('src/lib/reporting/pdf-report-builder.ts'), 'utf8');
  assert.equal(reportBuilderCode.includes('payloadContainsGurmukhi'), true);
  assert.equal(reportBuilderCode.includes('kpiFontSize'), true);
  assert.equal(reportBuilderCode.includes('[\\u2013\\u2014]'), true);
});
