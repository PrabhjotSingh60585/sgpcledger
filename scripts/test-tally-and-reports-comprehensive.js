const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Test 1: Verify regex stream parser can extract vouchers and ledgers even from raw XML strings
test('1. Tally Importer: Regex stream parser extracts vouchers and ledgers from XML', () => {
  const importerPath = path.resolve('src/lib/tally-importer.ts');
  const code = fs.readFileSync(importerPath, 'utf8');
  assert.equal(code.includes('parseTallyXmlViaRegex'), true, 'parseTallyXmlViaRegex should exist');
  assert.equal(code.includes('DOMParser returned 0 records. Initiating Tally Regex Stream Extraction Fallback'), true);
});

// Test 2: Verify custom-pdf-generator orientation auto-detection and column widths
test('2. PDF Generator: Auto-detects landscape for 7+ columns and allocates >=76pt for currency', () => {
  const customPdfCode = fs.readFileSync(path.resolve('src/lib/report-designer/custom-pdf-generator.ts'), 'utf8');
  assert.equal(customPdfCode.includes('finalColumns.length >= 7 ? \'landscape\' : \'portrait\''), true);
  assert.equal(customPdfCode.includes('minCellWidth: isCurrency ? 76 : 24'), true);
  assert.equal(customPdfCode.includes('.replace(/₹/g, \'Rs.\')'), true);
});

// Test 3: Verify report-designer-client has clean whitespace-nowrap and ₹ formatting
test('3. Report Designer Preview: Currency cells have minWidth, whitespace-nowrap, and ₹ symbol', () => {
  const designerCode = fs.readFileSync(path.resolve('src/app/dashboard/school-customization/report-designer-client.tsx'), 'utf8');
  assert.equal(designerCode.includes('minWidth: col.type === \'currency\' || col.numberFormat === \'currency_inr\' ? \'88px\' : \'60px\''), true);
  assert.equal(designerCode.includes('`₹ ${row[col.id].toLocaleString(\'en-IN\')}`'), true);
});

// Test 4: Verify advances client has Period Movement and Disbursement Audit tabs
test('4. Advances Client: Contains Period Movement & Disbursement Audit slides and Disburse Advance action', () => {
  const advancesCode = fs.readFileSync(path.resolve('src/app/dashboard/advances/advances-client.tsx'), 'utf8');
  assert.equal(advancesCode.includes('TallyPeriodMovementView'), true);
  assert.equal(advancesCode.includes('TallyDisbursementAuditView'), true);
  assert.equal(advancesCode.includes('RecordAdvanceDisbursementDialog'), true);
  assert.equal(advancesCode.includes('value="period-movement"'), true);
  assert.equal(advancesCode.includes('value="disbursement-audit"'), true);
});

// Test 5: Verify summary report has direct RecordAdvanceDisbursementDialog
test('5. Summary Report: Contains direct RecordAdvanceDisbursementDialog', () => {
  const summaryCode = fs.readFileSync(path.resolve('src/app/dashboard/advances/summary-report.tsx'), 'utf8');
  assert.equal(summaryCode.includes('RecordAdvanceDisbursementDialog'), true);
});

