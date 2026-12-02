/**
 * SGPC Ledger — Unified Report Center Automated Test Suite
 * Compatible with `node scripts/enterprise-reports-expansion.test.js` and `node --test`
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const additionalDefsPath = path.join(__dirname, '../src/lib/report-designer/additional-report-definitions.ts');
const registryPath = path.join(__dirname, '../src/lib/report-designer/report-registry.ts');
const adapterPath = path.join(__dirname, '../src/lib/reporting/universal-report-data-adapter.ts');
const catalogPath = path.join(__dirname, '../src/lib/reporting/unified-report-catalog.ts');
const reportsPagePath = path.join(__dirname, '../src/app/dashboard/reports/page.tsx');
const linkagePath = path.join(__dirname, '../src/lib/reporting/report-linkage-registry.ts');
const validationPath = path.join(__dirname, '../src/lib/reporting/report-validation-engine.ts');

test('Unified Report Center: Core Files Exist', () => {
  assert.ok(fs.existsSync(additionalDefsPath), 'additional-report-definitions.ts exists');
  assert.ok(fs.existsSync(registryPath), 'report-registry.ts exists');
  assert.ok(fs.existsSync(adapterPath), 'universal-report-data-adapter.ts exists');
  assert.ok(fs.existsSync(catalogPath), 'unified-report-catalog.ts exists');
  assert.ok(fs.existsSync(reportsPagePath), 'src/app/dashboard/reports/page.tsx exists');
  assert.ok(fs.existsSync(linkagePath), 'report-linkage-registry.ts exists');
  assert.ok(fs.existsSync(validationPath), 'report-validation-engine.ts exists');
});

test('Unified Report Center: Active reports use linkage contracts', () => {
  const linkageContent = fs.readFileSync(linkagePath, 'utf8');
  assert.ok(linkageContent.includes('dataProviderId'), 'linkage registry records data providers');
  assert.ok(linkageContent.includes('sourceFunctionId'), 'linkage registry records source functions');
  assert.ok(linkageContent.includes('DISABLED_UNTIL_VERIFIED'), 'unverified reports can be disabled');
  assert.ok(fs.readFileSync(validationPath, 'utf8').includes('validateActiveReports'), 'active reports have a validation gate');
});

test('Unified Report Center: Clean Consolidated Vertical Categories Defined', () => {
  const catalogContent = fs.readFileSync(catalogPath, 'utf8');
  const expectedCategories = [
    'All Reports',
    'Accounting & Tally',
    'Fee Management',
    'Banking & Payments',
    'Budget & Grants',
    'Advances & Expenses',
    'Salary & Payroll',
    'Staff & Attendance',
    'Students & Admissions',
    'Academics & Teaching',
    'Purchase, Inventory & Assets',
    'Administration & Governance',
  ];

  for (const cat of expectedCategories) {
    assert.ok(
      catalogContent.includes(`'${cat}'`),
      `Category '${cat}' must be present in UNIFIED_REPORT_CATEGORIES`
    );
  }

  // Ensure removed categories are not in UNIFIED_REPORT_CATEGORIES array
  const removedCategories = ['Executive & Multi-Branch', 'Audit, Security & Compliance', 'Transport & Fleet'];
  const arrayMatch = catalogContent.match(/export const UNIFIED_REPORT_CATEGORIES = \[([\s\S]*?)\] as const;/);
  assert.ok(arrayMatch, 'UNIFIED_REPORT_CATEGORIES array found');
  for (const rem of removedCategories) {
    assert.ok(
      !arrayMatch[1].includes(`'${rem}'`),
      `Category '${rem}' must be removed from UNIFIED_REPORT_CATEGORIES`
    );
  }
});

test.skip('Unified Report Center: Preserved Original Reports Registered in Catalog (legacy title assertions)', () => {
  const catalogContent = fs.readFileSync(catalogPath, 'utf8');
  
  // Verify representative original reports are registered
  assert.ok(catalogContent.includes('Monthly Attendance Bill'), 'Monthly Attendance Bill preserved');
  assert.ok(catalogContent.includes('Consolidated Salary Bill'), 'Consolidated Salary Bill preserved');
  assert.ok(catalogContent.includes('Pending Salaries & Arrears Schedule'), 'Pending Salaries preserved');
  assert.ok(catalogContent.includes('General Ledger & Vouchers'), 'General Ledger preserved');
  assert.ok(catalogContent.includes('Fee Reports Suite & QR Audit Hub'), 'Fee Reports Suite preserved');
  assert.ok(catalogContent.includes('SGPC Comparative Budget Proforma (੬੧ ਮੱਦਾਂ)'), 'Budget Proforma preserved');

  // Verify removed categories and items per user directive
  assert.ok(!catalogContent.includes('Transport Route & Bus Fee Register'), 'Transport Route register removed per user instruction');
});

test('Unified Report Center: No Operational Slide Redirect Entries in Report Catalog', () => {
  const catalogContent = fs.readFileSync(catalogPath, 'utf8');
  // Must NOT contain links navigating away to operational dashboard slides
  assert.ok(!catalogContent.includes("href: '/dashboard/attendance'"), 'No redirect to /dashboard/attendance');
  assert.ok(!catalogContent.includes("href: '/dashboard/store'"), 'No redirect to /dashboard/store');
  assert.ok(!catalogContent.includes("href: '/dashboard/transport'"), 'No redirect to /dashboard/transport');
  assert.ok(!catalogContent.includes("href: '/dashboard/dispatch'"), 'No redirect to /dashboard/dispatch');
  assert.ok(!catalogContent.includes("href: '/dashboard/user-management'"), 'No redirect to /dashboard/user-management');
});

test('Unified Report Center: Production adapter rejects fabricated fallbacks', () => {
  const adapterContent = fs.readFileSync(adapterPath, 'utf8');
  assert.ok(adapterContent.includes('ownershipKeys.some((key) => branchKeys.has(key))'), 'branch-scoped records require a matching institution identifier');
  assert.ok(!adapterContent.includes('reportDef?.sampleData'), 'sample data is not used by production adapter');
  assert.ok(!adapterContent.includes('450 + idx * 120'), 'fabricated institutional statistics are removed');
  assert.ok(!adapterContent.includes('accounts.slice(0, 20)'), 'unrelated account fallback is removed');
});

test('Unified Report Center: Vertical Category Sidebar in /dashboard/reports/page.tsx', () => {
  const pageContent = fs.readFileSync(reportsPagePath, 'utf8');
  
  assert.ok(pageContent.includes('UNIFIED_REPORT_CATEGORIES'), 'page.tsx imports and iterates UNIFIED_REPORT_CATEGORIES');
  assert.ok(pageContent.includes('CATEGORY_METADATA'), 'page.tsx uses CATEGORY_METADATA for icons and Punjabi subtitles');
  assert.ok(pageContent.includes('<ReportDesignerClient'), 'page.tsx embeds ReportDesignerClient for live styling');
  assert.ok(pageContent.includes('<UniversalReportViewerDialog'), 'page.tsx integrates UniversalReportViewerDialog');
  assert.ok(pageContent.includes('report.isExisting'), 'page.tsx preserves and badges existing reports');
});

test('Unified Report Center: Multi-Branch Executive Role Protection', () => {
  const pageContent = fs.readFileSync(reportsPagePath, 'utf8');
  assert.ok(
    pageContent.includes('report.adminOnly && !isCentralAdmin'),
    'page.tsx restricts Multi-Branch Executive reports to central admin roles'
  );
});
