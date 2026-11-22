/**
 * SGPC Ledger — Enterprise Reports Expansion Automated Test Suite
 * Compatible with `node scripts/enterprise-reports-expansion.test.js` and `node --test`
 */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const additionalDefsPath = path.join(__dirname, '../src/lib/report-designer/additional-report-definitions.ts');
const registryPath = path.join(__dirname, '../src/lib/report-designer/report-registry.ts');
const adapterPath = path.join(__dirname, '../src/lib/reporting/universal-report-data-adapter.ts');
const reportsPagePath = path.join(__dirname, '../src/app/dashboard/reports/page.tsx');

test('Enterprise Reports Expansion: Core Files Exist', () => {
  assert.ok(fs.existsSync(additionalDefsPath), 'additional-report-definitions.ts exists');
  assert.ok(fs.existsSync(registryPath), 'report-registry.ts exists');
  assert.ok(fs.existsSync(adapterPath), 'universal-report-data-adapter.ts exists');
  assert.ok(fs.existsSync(reportsPagePath), 'src/app/dashboard/reports/page.tsx exists');
});

test('Enterprise Reports Expansion: Exactly 110 Unique Additional Reports', () => {
  const content = fs.readFileSync(additionalDefsPath, 'utf8');
  const idMatches = [...content.matchAll(/id:\s*['"]([a-zA-Z0-9_-]+)['"],\s*\n\s*moduleId:/g)];
  const ids = idMatches.map((m) => m[1]);
  const uniqueIds = new Set(ids);

  assert.strictEqual(ids.length, 110, `Found ${ids.length} reports, expected exactly 110`);
  assert.strictEqual(uniqueIds.size, 110, `Found ${uniqueIds.size} unique IDs, expected 110`);
});

test('Enterprise Reports Expansion: Category Breakdown Matches Specifications', () => {
  const content = fs.readFileSync(additionalDefsPath, 'utf8');
  const idMatches = [...content.matchAll(/id:\s*['"]([a-zA-Z0-9_-]+)['"],\s*\n\s*moduleId:/g)];
  const ids = idMatches.map((m) => m[1]);

  const categories = {
    'Accounting & Tally': { prefix: 'acc_', expected: 12 },
    'Fee Management & Revenue': { prefix: 'fee_', expected: 10 },
    'Budget, Grants & Advances': { prefixes: ['budget_', 'advance_', 'grant_'], expected: 10 },
    'Salary, Staff & Attendance': { prefixes: ['salary_', 'staff_'], expected: 12 },
    'Purchase, Bills & Inventory': { prefixes: ['purchase_', 'stock_', 'asset_', 'vendor_'], expected: 10 },
    'Academics & Examinations': { prefix: 'acad_', expected: 14 },
    'Students & Admissions': { prefix: 'student_', expected: 10 },
    'Banking & Payments': { prefix: 'bank_', expected: 8 },
    'Communication & Administration': { prefix: 'admin_', expected: 8 },
    'Security & Compliance': { prefix: 'sec_', expected: 8 },
    'Multi-Branch Executive': { prefix: 'exec_', expected: 8 },
  };

  let totalCategorized = 0;
  for (const [catName, conf] of Object.entries(categories)) {
    const matches = ids.filter((id) => {
      if (conf.prefix) return id.startsWith(conf.prefix);
      if (conf.prefixes) return conf.prefixes.some((p) => id.startsWith(p));
      return false;
    });
    assert.strictEqual(
      matches.length,
      conf.expected,
      `Category ${catName} must have ${conf.expected} reports, got ${matches.length}`
    );
    totalCategorized += matches.length;
  }

  assert.strictEqual(totalCategorized, 110, 'All 110 reports must be in defined categories');
});

test('Enterprise Reports Expansion: Registry Integration in report-registry.ts', () => {
  const registryContent = fs.readFileSync(registryPath, 'utf8');
  assert.ok(
    registryContent.includes("import { ADDITIONAL_REPORT_DEFINITIONS } from './additional-report-definitions';"),
    'report-registry.ts imports ADDITIONAL_REPORT_DEFINITIONS'
  );
  assert.ok(
    registryContent.includes('...ADDITIONAL_REPORT_DEFINITIONS'),
    'report-registry.ts includes ADDITIONAL_REPORT_DEFINITIONS in REPORT_REGISTRY'
  );
});

test('Enterprise Reports Expansion: 5-Tab Architecture in /dashboard/reports/page.tsx', () => {
  const pageContent = fs.readFileSync(reportsPagePath, 'utf8');
  assert.ok(pageContent.includes('value="overview"'), 'page.tsx has Tab 1: Reports Dashboard');
  assert.ok(pageContent.includes('value="financial"'), 'page.tsx has Tab 2: Financial Reports');
  assert.ok(pageContent.includes('value="academic"'), 'page.tsx has Tab 3: Academic & Institutional Reports');
  assert.ok(pageContent.includes('value="executive"'), 'page.tsx has Tab 4: Audit & Executive Reports');
  assert.ok(pageContent.includes('value="designer"'), 'page.tsx has Tab 5: Report Designer & Saved Reports');
  assert.ok(pageContent.includes('<ReportDesignerClient'), 'page.tsx embeds ReportDesignerClient for live styling');
  assert.ok(pageContent.includes('<UniversalReportViewerDialog'), 'page.tsx integrates UniversalReportViewerDialog');
});

test('Enterprise Reports Expansion: Multi-Branch Executive Role Protection', () => {
  const pageContent = fs.readFileSync(reportsPagePath, 'utf8');
  assert.ok(
    pageContent.includes("r.id.startsWith('exec_') && !isCentralAdmin"),
    'page.tsx restricts Multi-Branch Executive reports to central admin roles'
  );
});
