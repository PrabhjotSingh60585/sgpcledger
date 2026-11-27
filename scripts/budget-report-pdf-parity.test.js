const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { jsPDF } = require('jspdf');
require('jspdf-autotable');

// Read the implementation file to verify parity and structure
test('Budget PDF Generator Parity Verification', async (t) => {
  const budgetStorageCode = fs.readFileSync(path.resolve(__dirname, '../src/lib/budget-storage.ts'), 'utf8');
  const budgetReportViewCode = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/budgets/budget-report-view.tsx'), 'utf8');

  await t.test('1. First tab BudgetReportView invokes generateBudgetSummaryPdf directly', () => {
    assert.ok(
      budgetReportViewCode.includes('generateBudgetSummaryPdf(budget'),
      'BudgetReportView must call generateBudgetSummaryPdf directly on handleExportPdf'
    );
    assert.ok(
      budgetReportViewCode.includes('doc.save('),
      'BudgetReportView must save the official generated PDF'
    );
  });

  await t.test('2. PDF generator has exact 13-column comparative matrix matching on-screen & Excel', () => {
    assert.ok(
      budgetStorageCode.includes('tableHeaders = ['),
      'Must define official tableHeaders array'
    );
    assert.ok(budgetStorageCode.includes("'S.No'"), 'Must include S.No column');
    assert.ok(budgetStorageCode.includes("'Account Head'"), 'Must include Account Head column');
    assert.ok(budgetStorageCode.includes('historicalHeaders[0]'), 'Must include Historical Year 1');
    assert.ok(budgetStorageCode.includes('historicalHeaders[1]'), 'Must include Historical Year 2');
    assert.ok(budgetStorageCode.includes('historicalHeaders[2]'), 'Must include Historical Year 3');
    assert.ok(budgetStorageCode.includes('Q1'), 'Must include Q1');
    assert.ok(budgetStorageCode.includes('Q2'), 'Must include Q2');
    assert.ok(budgetStorageCode.includes('Q3'), 'Must include Q3');
    assert.ok(budgetStorageCode.includes('Q1+Q2+Q3'), 'Must include Q1-Q3 Total');
    assert.ok(budgetStorageCode.includes('Q4'), 'Must include Q4');
    assert.ok(budgetStorageCode.includes('Total'), 'Must include Full Year Total');
    assert.ok(budgetStorageCode.includes('Approved Budget'), 'Must include Approved Budget');
    assert.ok(budgetStorageCode.includes('Demand Next FY'), 'Must include Demand Next FY');
  });

  await t.test('3. PDF generator organizes into 3 distinct official SGPC sections with subtotals', () => {
    assert.ok(budgetStorageCode.includes("reportLabel('੧. ਆਮਦਨ', '1. INCOME HEADS')"), 'Must include Income Section banner in all language modes');
    assert.ok(budgetStorageCode.includes('ਆਮਦਨ ਜੋੜ'), 'Must include Income Subtotal');
    assert.ok(budgetStorageCode.includes('੨. ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ ਵਿੱਤੀ ਸਹਾਇਤਾ'), 'Must include P/L Support Section banner');
    assert.ok(budgetStorageCode.includes('ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ') || budgetStorageCode.includes('ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ'), 'Must include P/L Support Subtotal');
    assert.ok(budgetStorageCode.includes('ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ)'), 'Must include Total Available Resources');
    assert.ok(budgetStorageCode.includes("reportLabel('੩. ਖ਼ਰਚੇ (੬੧ ਮੱਦਾਂ)', '3. INSTITUTIONAL OPERATING EXPENDITURE (61 HEADS)')"), 'Must include Operating Expenditure Section banner in all language modes');
    assert.ok(budgetStorageCode.includes('ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ'), 'Must include Expenditure Subtotal');
    assert.ok(budgetStorageCode.includes("reportLabel('ਬੱਚਤ / ਘਾਟਾ', 'SURPLUS / DEFICIT')"), 'Must include Net Surplus/Deficit in all language modes');
    assert.ok(budgetStorageCode.includes("reportLabel('ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ', 'GRAND TOTAL BALANCED')"), 'Must include Grand Balanced Total');
  });

  await t.test('4. PDF generator includes QR Code, Official Invocation and 4 Statutory Signatories', () => {
    assert.ok(budgetStorageCode.includes('generateQrDataUrl'), 'Must generate QR Code');
    assert.ok(budgetStorageCode.includes('ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹਿ॥'), 'Must include Gurmukhi invocation');
    assert.ok(budgetStorageCode.includes('Prepared By (Accountant)'), 'Must include Accountant signature');
    assert.ok(budgetStorageCode.includes('Verified By (Principal / Manager)'), 'Must include Principal signature');
    assert.ok(budgetStorageCode.includes('Audited By (Internal Audit Wing)'), 'Must include Audit Wing signature');
    assert.ok(budgetStorageCode.includes('Approved By (SGPC Directorate)'), 'Must include Directorate signature');
  });

  await t.test('5. Selected English, Punjabi, or bilingual mode is applied to every budget export', () => {
    assert.ok(budgetStorageCode.includes('langMode?: BudgetReportLanguageMode'), 'Excel export must accept the selected language mode');
    assert.ok(budgetStorageCode.includes("langMode === 'pa' ? head.punjabiName : langMode === 'en' ? head.englishName"), 'Excel head names must follow the selected language');
    assert.ok(budgetReportViewCode.includes('langMode,') || budgetReportViewCode.includes('exportBudgetToExcelFile(budget, { langMode })'), 'Excel export must receive the selected language');
    assert.ok(budgetStorageCode.includes('return h.englishName;'), 'PDF English mode must not append Punjabi names');
    assert.ok(budgetStorageCode.includes("langMode === 'en' || !hasRaavi"), 'PDF English mode must use an English invocation');
  });
});
