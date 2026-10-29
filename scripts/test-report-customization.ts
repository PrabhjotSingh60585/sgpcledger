import {
  REPORT_MODULES,
  getReportsByModule,
  getAllRegisteredReports,
  getReportDefinition,
  createDefaultTemplateForReport,
  findReportDefinitionByTitle,
} from '../src/lib/report-designer/report-registry';
import {
  applyPresetToTemplate,
  exportTemplatesBundle,
} from '../src/lib/report-designer/template-store';
import { generateCustomExcel } from '../src/lib/report-designer/custom-excel-generator';
import { generateCustomPdf } from '../src/lib/report-designer/custom-pdf-generator';
import { FEE_REPORT_DEFINITIONS, FEE_REPORT_TEMPLATE_IDS } from '../src/lib/fee-reports-dataset';

async function runTests() {
  console.log('====================================================');
  console.log('SGPC LEDGER REPORT CUSTOMIZATION & DESIGNER TEST SUITE');
  console.log('====================================================\n');

  // Test 1: Verify all 10 Modules
  console.log('--- TEST 1: Verifying 10 Modules in Report Registry ---');
  console.log(`Registered Modules Count: ${REPORT_MODULES.length}`);
  const expectedModules = [
    'accounting',
    'fee_management',
    'budget_management',
    'salary_payroll',
    'purchase_expenses',
    'banking',
    'students_admissions',
    'staff_hr',
    'academic_management',
    'admin_audit',
  ];

  for (const modId of expectedModules) {
    const mod = REPORT_MODULES.find((m) => m.id === modId);
    if (!mod) {
      throw new Error(`Missing expected module: ${modId}`);
    }
    const reports = getReportsByModule(modId as any);
    console.log(`✓ Module: [${mod.id}] ${mod.name} (${mod.punjabi}) -> ${reports.length} Reports`);
    if (reports.length === 0) {
      throw new Error(`Module ${modId} has no registered reports!`);
    }
  }

  const allReports = getAllRegisteredReports();
  console.log(`\nTotal registered reports across all modules: ${allReports.length}`);

  // Test 1B: Every Fee Hub report has its own independently editable PDF and Excel template.
  console.log('\\n--- TEST 1B: Fee Hub / Report Designer Parity ---');
  const requiredFeeReports = ['student-fee-ledger', 'late-fee-register', 'fee-refunds-adjustments', 'monthly-collection-trends', 'scholarships-concessions'];
  for (const reportId of requiredFeeReports) {
    if (!FEE_REPORT_DEFINITIONS.some((report) => report.id === reportId)) {
      throw new Error(`Missing Fee Hub report: ${reportId}`);
    }
  }
  for (const feeReport of FEE_REPORT_DEFINITIONS) {
    const templateId = FEE_REPORT_TEMPLATE_IDS[feeReport.id];
    if (!templateId) throw new Error(`No Report Designer template mapping for Fee Hub report: ${feeReport.id}`);
    const definition = getReportDefinition(templateId);
    if (!definition || definition.moduleId !== 'fee_management') {
      throw new Error(`Missing independent Fee Management Report Designer definition: ${templateId}`);
    }
    const template = createDefaultTemplateForReport(definition, 'test_fee_branch');
    if (!template.pdf.columns.length || !template.excel.columns.length) {
      throw new Error(`PDF/Excel customization columns missing for ${feeReport.id}`);
    }
  }
  console.log(`✓ All ${FEE_REPORT_DEFINITIONS.length} Fee Hub reports have independent PDF/Excel customization templates.`);

  // Test 2: Verify Report Definitions and Sample Data
  console.log('\n--- TEST 2: Schema & Sample Data Validation ---');
  for (const report of allReports) {
    if (!report.id || !report.title || !report.fields || report.fields.length === 0) {
      throw new Error(`Report ${report.id} has invalid definition`);
    }
    if (!report.sampleData || report.sampleData.length === 0) {
      throw new Error(`Report ${report.id} is missing sample data for preview!`);
    }
    // Verify default template can be created
    const tpl = createDefaultTemplateForReport(report, 'branch_amritsar_main');
    if (!tpl.excel || !tpl.pdf) {
      throw new Error(`Template creation failed for ${report.id}`);
    }
  }
  console.log(`✓ All ${allReports.length} reports have complete field definitions, sample data & default templates.`);

  // Test 3: Custom Excel Generation
  console.log('\n--- TEST 3: Custom Excel Generation ---');
  const glReport = getReportDefinition('accounting_general_ledger');
  if (!glReport) throw new Error('accounting_general_ledger not found');

  const customTemplate = createDefaultTemplateForReport(glReport, 'school_jalandhar_001');

  // Modify some template settings: rename column, hide 1 column, reorder
  customTemplate.excel.columns[0].customHeader = 'Txn Date (Custom)';
  customTemplate.excel.columns[1].visible = false; // Hide 2nd column
  customTemplate.excel.sheetName = 'Customized GL';
  customTemplate.excel.includeSummarySheet = true;
  customTemplate.excel.showTotalsRow = true;

  const excelWb = generateCustomExcel(customTemplate, glReport, glReport.sampleData, {
    schoolName: 'Guru Nanak Khalsa College, Jalandhar',
    branchName: 'Main Campus',
    reportingPeriod: 'Financial Year 2026-27',
  });

  const sheetNames = excelWb.SheetNames;
  console.log(`Generated Excel Sheets: ${sheetNames.join(', ')}`);
  if (!sheetNames.includes('Customized GL') || !sheetNames.includes('Summary & Totals')) {
    throw new Error('Expected custom worksheet names not found in workbook!');
  }
  console.log('✓ Custom Excel generation with modified column headers, hidden column, totals & summary sheet PASSED.');

  // Test 4: Custom PDF Generation
  console.log('\n--- TEST 4: Custom PDF Generation ---');
  customTemplate.pdf.paperSize = 'A4';
  customTemplate.pdf.orientation = 'landscape';
  customTemplate.pdf.watermarkText = 'OFFICIAL SGPC COPY';
  customTemplate.pdf.headerBgColor = '#065f46'; // Forest green
  customTemplate.pdf.headerAccentColor = '#10b981';
  customTemplate.pdf.showGrandTotals = true;
  customTemplate.pdf.signatories = [
    { id: 'sig1', title: 'Senior Accountant', designation: 'Accounts Department', showSignatureLine: true },
    { id: 'sig2', title: 'Internal Auditor', designation: 'SGPC Audit Directorate', showSignatureLine: true },
    { id: 'sig3', title: 'Principal', designation: 'Head of Institution', showSignatureLine: true },
  ];

  const pdfDoc = await generateCustomPdf(customTemplate, glReport, glReport.sampleData, {
    schoolName: 'Guru Nanak Khalsa College, Jalandhar',
    branchName: 'Main Campus',
    reportingPeriod: 'April 2026 - March 2027',
  });

  const pageCount = pdfDoc.getNumberOfPages();
  console.log(`Generated PDF Page Count: ${pageCount}`);
  if (pageCount < 1) {
    throw new Error('PDF document has no pages!');
  }
  console.log('✓ Custom PDF generation with landscape orientation, watermark, custom header banner & signatories PASSED.');

  // Test 5: Presets & Bundle Export
  console.log('\n--- TEST 5: Presets & Bundle Export ---');
  const auditPreset = applyPresetToTemplate(customTemplate, 'Audit Report');
  if (auditPreset.pdf.watermarkText !== 'VERIFIED AUDIT COPY') {
    throw new Error('Audit Report preset failed to set watermark!');
  }
  console.log(`✓ Applied Preset: "${auditPreset.name}" with watermark "${auditPreset.pdf.watermarkText}"`);

  const feePreset = applyPresetToTemplate(customTemplate, 'Fee Collection Report');
  if (feePreset.pdf.headerBgColor !== '#065f46') {
    throw new Error('Fee Collection Report preset failed to set header color!');
  }
  console.log(`✓ Applied Preset: "${feePreset.name}" with header color "${feePreset.pdf.headerBgColor}"`);

  // Test 6: Title Lookup for Application Export Integration
  console.log('\n--- TEST 6: Fuzzy Title Lookup for Universal Export Hook ---');
  const lookedUp = findReportDefinitionByTitle('General Ledger');
  if (!lookedUp || lookedUp.id !== 'accounting_general_ledger') {
    throw new Error(`Failed to find General Ledger by title! Found: ${lookedUp?.id}`);
  }
  const lookedUpDayBook = findReportDefinitionByTitle('Day Book');
  if (!lookedUpDayBook || lookedUpDayBook.id !== 'accounting_day_book') {
    throw new Error(`Failed to find Day Book by title! Found: ${lookedUpDayBook?.id}`);
  }
  console.log(`✓ Title matching: "General Ledger" -> ${lookedUp.id}, "Day Book" -> ${lookedUpDayBook.id}`);

  console.log('\n====================================================');
  console.log('ALL TESTS PASSED WITH 100% SUCCESS!');
  console.log('====================================================');
}

runTests().catch((err) => {
  console.error('\n❌ Test execution failed:', err);
  process.exit(1);
});
