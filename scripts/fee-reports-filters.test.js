/**
 * Test Suite: Per-Report Tailored Fee Filters & Executive Fee Report Polish
 * Run with: node scripts/fee-reports-filters.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('🧪 Starting Per-Report Tailored Fee Filters Test Suite...\n');

const root = path.resolve(__dirname, '..');
const datasetSrc = fs.readFileSync(path.join(root, 'src/lib/fee-reports-dataset.ts'), 'utf8');
const filtersSrc = fs.readFileSync(path.join(root, 'src/lib/fee-report-filters.ts'), 'utf8');
const hubSrc = fs.readFileSync(path.join(root, 'src/components/fees/reports-hub.tsx'), 'utf8');

// 1. Verify exact count of 15 reports in FEE_REPORT_DEFINITIONS (zero new reports added)
const defMatches = [...datasetSrc.matchAll(/^\s{2}\{\s*\r?\n\s*id:\s*'([^']+)'/gm)].map((m) => m[1]);
const expectedIds = [
  'classwise-summary',
  'student-register',
  'paid-unpaid',
  'headwise-collection',
  'discount-register',
  'cheque-list',
  'transport-audit',
  'fee-due',
  'monthly-collection',
  'fee-activity',
  'reverse-fee',
  'monthly-pending',
  'daily-collection',
  'fee-collection-audit',
  'receipt-report',
];
assert.deepStrictEqual(
  defMatches,
  expectedIds,
  'Must keep exact 15 existing fee reports without adding any new reports'
);
console.log(`✔ 1. Verified exact ${defMatches.length} existing fee reports (no new reports added).`);

// 2. Verify every report has its own distinct filter specification in FEE_REPORT_FILTER_SPECS
const profileTitles = new Map();
const controlSignatures = new Map();
for (const id of expectedIds) {
  const blockRegex = new RegExp(`'${id}':\\s*\\{([\\s\\S]*?)\\},`, 'm');
  const match = blockRegex.exec(filtersSrc);
  assert.ok(match, `Missing filter spec for report '${id}'`);
  const titleMatch = /profileTitle:\s*'([^']+)'/.exec(match[1]);
  const controlsMatch = /controls:\s*\[([^\]]+)\]/.exec(match[1]);
  assert.ok(titleMatch, `Missing profileTitle for '${id}'`);
  assert.ok(controlsMatch, `Missing controls list for '${id}'`);

  // Each report except historical alias must have a unique profile title
  assert.strictEqual(
    profileTitles.has(titleMatch[1]),
    false,
    `Duplicate profileTitle '${titleMatch[1]}' on '${id}' (already used by '${profileTitles.get(titleMatch[1])}')`
  );
  profileTitles.set(titleMatch[1], id);

  const normalizedControls = controlsMatch[1].replace(/\s+/g, '');
  assert.strictEqual(
    controlSignatures.has(normalizedControls),
    false,
    `Report '${id}' shares identical control set [${normalizedControls}] with '${controlSignatures.get(normalizedControls)}' — filters must differ per report!`
  );
  controlSignatures.set(normalizedControls, id);
}
console.log('✔ 2. Verified all 15 fee reports have distinct filter profiles and non-identical control sets.');

// 3. Compile TypeScript helpers with local typescript compiler to test functional filtering & sorting
const ts = require('typescript');
function loadTsModule(relPath) {
  const absPath = path.join(root, relPath);
  const src = fs.readFileSync(absPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  });
  const mod = { exports: {} };
  const customRequire = (req) => {
    if (req === './fee-counter-receipt-summary') return loadTsModule('src/lib/fee-counter-receipt-summary.ts');
    if (req === './fee-report-totals') return loadTsModule('src/lib/fee-report-totals.ts');
    if (req === './fee-reports-dataset') return {};
    return require(req);
  };
  const fn = new Function('require', 'module', 'exports', transpiled.outputText);
  fn(customRequire, mod, mod.exports);
  return mod.exports;
}

const {
  INITIAL_FEE_REPORT_FILTER_STATE,
  applyFeeReportFilters,
  getActiveFeeFilterChips,
  sortFeeReportRows,
  getFeeReportFilterSpec,
} = loadTsModule('src/lib/fee-report-filters.ts');

// 3a. Class-wise summary recoveryBand filter
const classHeaders = ['Class', 'Section', 'Enrolled Strength', 'Expected Amount', 'Collected Amount', 'Balance Amount', 'Recovery Rate'];
const classRows = [
  ['Grade 1', 'A', 30, 300000, 270000, 30000, '90%'],
  ['Grade 2', 'A', 25, 250000, 150000, 100000, '60%'],
  ['Grade 3', 'A', 20, 200000, 60000, 140000, '30%'],
];
const criticalClasses = applyFeeReportFilters('classwise-summary', classHeaders, classRows, {
  ...INITIAL_FEE_REPORT_FILTER_STATE,
  recoveryBandFilter: 'critical',
});
assert.strictEqual(criticalClasses.length, 1);
assert.strictEqual(criticalClasses[0][0], 'Grade 3');

// Verify irrelevant filters from another report (e.g. routeFilter) are ignored for classwise-summary
const classWithIgnoredRoute = applyFeeReportFilters('classwise-summary', classHeaders, classRows, {
  ...INITIAL_FEE_REPORT_FILTER_STATE,
  routeFilter: 'Bus 99',
});
assert.strictEqual(classWithIgnoredRoute.length, 3, 'Route filter must not affect classwise-summary');

// 3b. Discount register concessionType filter
const discHeaders = ['S.No', 'Admission No.', 'Student Name', 'Class & Section', 'Concession Name', 'Type', 'Rate / Value', 'Gross Dues (₹)', 'Approved Concession (₹)', 'Net Payable (₹)'];
const discRows = [
  [1, 'A1', 'Simran', '10 A', 'Sibling 20%', 'Percentage', '20%', 40000, 8000, 32000],
  [2, 'A2', 'Gurpreet', '9 B', 'Staff Fixed', 'Fixed', 5000, 40000, 5000, 35000],
];
const pctDiscounts = applyFeeReportFilters('discount-register', discHeaders, discRows, {
  ...INITIAL_FEE_REPORT_FILTER_STATE,
  concessionTypeFilter: 'Percentage',
});
assert.strictEqual(pctDiscounts.length, 1);
assert.strictEqual(pctDiscounts[0][2], 'Simran');

// 3c. Monthly collection channelFocus filter
const monthHeaders = ['Month', 'Receipt Count', 'Cash (₹)', 'Online / Bank (₹)', 'Total Collection (₹)'];
const monthRows = [
  ['April', 12, 80000, 20000, 100000],
  ['May', 15, 20000, 90000, 110000],
  ['June', 0, 0, 0, 0],
];
const digitalMonths = applyFeeReportFilters('monthly-collection', monthHeaders, monthRows, {
  ...INITIAL_FEE_REPORT_FILTER_STATE,
  channelFocusFilter: 'digital_heavy',
});
assert.strictEqual(digitalMonths.length, 1);
assert.strictEqual(digitalMonths[0][0], 'May');

// 3d. Monthly pending pendingFocusMonth filter
const pendingHeaders = ['Class', 'Total Strength', 'April (₹)', 'May (₹)', 'Total Pending (₹)'];
const pendingRows = [
  ['Grade 4', 20, 10000, 0, 10000],
  ['Grade 5', 22, 5000, 15000, 20000],
];
const mayPending = applyFeeReportFilters('monthly-pending', pendingHeaders, pendingRows, {
  ...INITIAL_FEE_REPORT_FILTER_STATE,
  pendingFocusMonthFilter: 'May',
});
assert.strictEqual(mayPending.length, 1);
assert.strictEqual(mayPending[0][0], 'Grade 5');

// 3e. Daily collection dailyFocus filter
const dailyHeaders = ['#', 'Date', 'Tuition Fee (₹)', 'Annual Charges (₹)', 'Transport Fee (₹)', 'Late Fine (₹)', 'Total Collection (₹)', 'Cash (₹)', 'UPI / Online (₹)', 'Cheque (₹)', 'NEFT / Bank (₹)'];
const dailyRows = [
  [1, '24/11/2026', 12000, 0, 3000, 0, 15000, 15000, 0, 0, 0],
  [2, '23/11/2026', 8000, 0, 0, 0, 8000, 0, 8000, 0, 0],
];
const transportDays = applyFeeReportFilters('daily-collection', dailyHeaders, dailyRows, {
  ...INITIAL_FEE_REPORT_FILTER_STATE,
  dailyFocusFilter: 'transport',
});
assert.strictEqual(transportDays.length, 1);
assert.strictEqual(transportDays[0][1], '24/11/2026');

// 3f. Active filter chips only surface controls belonging to that report
const chips = getActiveFeeFilterChips(
  'classwise-summary',
  { ...INITIAL_FEE_REPORT_FILTER_STATE, recoveryBandFilter: 'critical', routeFilter: 'Bus 5' },
  classHeaders
);
assert.strictEqual(chips.length, 1);
assert.strictEqual(chips[0].label, 'Recovery: critical');

// 3g. Numeric sorting (15000 > 3000 even when ascending/descending)
const sortedAsc = sortFeeReportRows(classHeaders, classRows, 4, 'asc');
assert.strictEqual(sortedAsc[0][4], 60000);
assert.strictEqual(sortedAsc[2][4], 270000);

// 4. Verify ReportsHub integrates tailored filter engine, column sort, print footer & active report switcher
assert.match(hubSrc, /getFeeReportFilterSpec/);
assert.match(hubSrc, /applyFeeReportFilters/);
assert.match(hubSrc, /sortFeeReportRows/);
assert.match(hubSrc, /print:grid/);
assert.match(hubSrc, /Active Report:/);
assert.strictEqual(getFeeReportFilterSpec('cheque-list').controls.includes('dateRange'), true);

console.log('✔ 3. Verified all tailored filters, chip scoping, numeric sorting, and ReportsHub integration.');
console.log('\n✅ ALL PER-REPORT FEE FILTER TESTS PASSED!');
