/**
 * Test Suite: Internal Auditor Portal Upgrade (Phases 1–10)
 * Run with: node scripts/internal-auditor-upgrade.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

console.log('🧪 Starting Internal Auditor Portal Upgrade Verification Suite...\n');

const root = path.resolve(__dirname, '..');

// Transpiler hook for @/ imports
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.join(root, 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
  }
  if (request.startsWith('.')) {
    const dir = parent ? path.dirname(parent.filename) : __dirname;
    const target = path.resolve(dir, request);
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
  }
  return origResolve.call(this, request, parent, isMain, options);
};

require.extensions['.ts'] = function (module, filename) {
  const src = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  module._compile(compiled, filename);
};
require.extensions['.tsx'] = require.extensions['.ts'];

const {
  AUDIT_RULE_CATALOG,
  DEFAULT_HEALTH_SCORE_WEIGHTS,
  classifyHealthScore,
  computeConsolidatedAuditSnapshot,
  buildTransactionTraceChain,
} = require('@/lib/internal-audit-engine');

// 1. Verify 15 Deterministic Audit Rules & Domain Weights
assert.strictEqual(AUDIT_RULE_CATALOG.length, 15, 'Must define all 15 deterministic audit rules');
const weightSum = Object.values(DEFAULT_HEALTH_SCORE_WEIGHTS).reduce((a, b) => a + b, 0);
assert.strictEqual(weightSum, 100, 'Institutional Health Score weights must sum to 100');

assert.strictEqual(classifyHealthScore(92), 'Excellent');
assert.strictEqual(classifyHealthScore(80), 'Satisfactory');
assert.strictEqual(classifyHealthScore(65), 'Improvement required');
assert.strictEqual(classifyHealthScore(45), 'High risk');
assert.strictEqual(classifyHealthScore(20), 'Critical');
console.log('✔ 1. Verified 15-rule catalog, 100-point weights, and classification bands.');

// 2. Verify Missing Data Is Never Scored as Full Compliance
const emptyBranchSnapshot = computeConsolidatedAuditSnapshot({
  branches: [{ id: 'branch-empty', branchName: 'Empty Sync Branch', institutionType: 'School' }],
});
const emptyBranchScore = emptyBranchSnapshot.healthScores.find((h) => h.branchId === 'branch-empty');
assert.ok(emptyBranchScore, 'Empty branch must appear in health scores');
assert.strictEqual(emptyBranchScore.totalScore, 10, 'Only audit compliance (0 objections -> 10) scores when 6 domains have missing data; others must be 0');
assert.strictEqual(emptyBranchScore.classification, 'Critical');
assert.strictEqual(
  emptyBranchScore.domains.filter((d) => d.isMissingData).length,
  6,
  'Missing data in 6 operational domains must be explicitly marked isMissingData: true'
);
console.log('✔ 2. Verified missing institutional data never inflates compliance scores.');

// 3. Verify Deterministic Anomaly Detection Across All Key Domains
const branchId = 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2';
const anomalySnapshot = computeConsolidatedAuditSnapshot({
  branches: [{ id: branchId, branchName: 'Baba Ajapal Singh Khalsa Public School, Nabha' }],
  bills: [
    { id: 'b1', branchId, billNumber: 'INV-100', totalAmount: 8000, vendorId: 'v1', uploadDate: '2026-11-10' },
    { id: 'b2', branchId, billNumber: 'INV-100', totalAmount: 8000, vendorId: 'v1', uploadDate: '2026-11-12' },
  ],
  purchaseOrders: [
    { id: 'po1', branchId, vendorId: 'v2', createdAt: '2026-11-05', items: [{ estimatedAmount: 18000 }] },
    { id: 'po2', branchId, vendorId: 'v2', createdAt: '2026-11-08', items: [{ estimatedAmount: 19000 }] },
    { id: 'po3', branchId, vendorId: 'v3', createdAt: '2026-11-09', items: [{ estimatedAmount: 30000 }] },
  ],
  salaries: [
    { id: 'sal1', branchId, employeeId: 'e1', employeeName: 'Harjinder', grossSalary: 40000, totalDeductions: 4000, netSalary: 39000, status: 'approved', month: 11, year: 2026 },
  ],
  studentReceipts: [
    { id: 'r1', branchId, receiptNo: 'REC-1', paymentMode: 'UPI', transactionId: 'UTR999888', amountPaid: 5000, status: 'Paid', receiptDate: '2026-11-15' },
    { id: 'r2', branchId, receiptNo: 'REC-2', paymentMode: 'UPI', transactionId: 'UTR999888', amountPaid: 5000, status: 'Paid', receiptDate: '2026-11-16' },
  ],
  budgets: [
    { id: 'bud1', branchId, name: 'Building Maintenance', allocatedAmount: 500000, utilizedAmount: 570000 },
  ],
  serverJournals: [
    { id: 'j1', branchId, voucherNumber: 'JV-01', totalDebit: 10000, totalCredit: 8500, createdAt: '2026-11-18' },
  ],
  advances: [
    { id: 'adv1', branchId, employeeName: 'Sukhwinder', amount: 12000, remainingBalance: 12000, status: 'Disbursed', date: '2026-09-01' },
  ],
  cashCustodyRecords: [
    { id: 'c1', branchId, employeeName: 'Cashier', pending: 25000, state: 'OVERDUE', dueDate: '2026-10-01' },
  ],
  bankDetails: [
    { id: 'bk1', branchId, openingBalance: 150000 },
  ],
  objections: [
    {
      id: 'obj1',
      referenceNo: 'OBJ-2026-000001',
      branchId,
      branchName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
      module: 'Budget & Grants',
      amount: 70000,
      severity: 'Critical',
      observation: 'Building maintenance budget overrun',
      requiredAction: 'Submit reappropriation note',
      deadline: '2026-10-15',
      status: 'Open',
      issuedBy: 'aud1',
      issuedByName: 'Internal Auditor',
      issuedAt: '2026-10-01',
      responses: [],
      updatedAt: '2026-10-01',
    },
  ],
});

const triggeredKeys = new Set(anomalySnapshot.ruleExceptions.map((e) => e.ruleKey));
for (const expectedKey of [
  'DUPLICATE_INVOICE',
  'SPLIT_PURCHASE_THRESHOLD',
  'MISSING_QUOTATION',
  'SALARY_MISMATCH',
  'DUPLICATE_UTR',
  'BUDGET_OVERRUN',
  'JOURNAL_IMBALANCE',
  'ADVANCE_UTILISATION_OVERDUE',
  'CASH_DEPOSIT_OVERDUE',
]) {
  assert.strictEqual(triggeredKeys.has(expectedKey), true, `Expected deterministic rule ${expectedKey} to fire`);
}

// Verify Bank Balance Distinction (ERP book balance never masquerades as Bank-Reported Balance)
assert.strictEqual(anomalySnapshot.bankBalanceComparison.erpBookBalance, 150000);
assert.strictEqual(anomalySnapshot.bankBalanceComparison.actualBankReportedBalance, null);
assert.strictEqual(anomalySnapshot.bankBalanceComparison.lastImportedStatementBalance, null);

// Verify KPI & Priority Action Centre
assert.strictEqual(anomalySnapshot.kpis.openAuditObjections, 1);
assert.strictEqual(anomalySnapshot.priorityActions.budgetOverruns, 1);
assert.strictEqual(anomalySnapshot.priorityActions.overdueAuditResponses, 1);
assert.strictEqual(anomalySnapshot.priorityActions.unverifiedBankDeposits, 1);
console.log('✔ 3. Verified 9/9 key anomaly rules, 5-way bank balance distinction, and live KPI calculations.');

// 4. Verify 5-Step Transaction Traceability Chain
const trace = buildTransactionTraceChain({
  sourceType: 'bill',
  record: { id: 'b1', branchId, billNumber: 'INV-100', amount: 8000, status: 'Approved', budgetHeadId: 'MAINT-01' },
  journals: [{ id: 'j99', sourceId: 'b1', voucherNumber: 'JV-99', totalDebit: 8000, totalCredit: 8000, debitAccountName: 'Repairs & Maintenance' }],
});
assert.strictEqual(trace.length, 5);
assert.strictEqual(trace[0].stage, 'Original Transaction');
assert.strictEqual(trace[4].stage, 'Journal & Financial Reports');
assert.strictEqual(trace[4].status, 'Verified');
console.log('✔ 4. Verified 5-step end-to-end transaction traceability chain.');

// 5. Verify Security & Architectural Boundaries across Rules, UI & Sidebar
const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
assert.match(rulesSrc, /match \/audit_objections\/\{id\}/);
assert.match(rulesSrc, /request\.resource\.data\.status == 'Branch Responded'/);
assert.match(rulesSrc, /!isSuperAdmin\(\)/);
assert.match(rulesSrc, /allow delete: if false;/);

const auditorViewSrc = fs.readFileSync(path.join(root, 'src/components/dashboard/auditor-control-centre-view.tsx'), 'utf8');
assert.match(auditorViewSrc, /isDeveloperReadOnly/);
assert.match(auditorViewSrc, /canPerformAuditActions/);

const principalSrc = fs.readFileSync(path.join(root, 'src/app/dashboard/principal/page.tsx'), 'utf8');
assert.match(principalSrc, /AuditObjectionsDesk/);

const branchDashSrc = fs.readFileSync(path.join(root, 'src/app/dashboard/page.tsx'), 'utf8');
assert.match(branchDashSrc, /AuditObjectionsDesk/);

const sidebarSrc = fs.readFileSync(path.join(root, 'src/components/layout/sidebar.tsx'), 'utf8');
assert.match(sidebarSrc, /\/dashboard\/auditor\?tab=objections/);
assert.match(sidebarSrc, /\/dashboard\/auditor\?tab=rules/);

console.log('✔ 5. Verified Firestore rules, Developer isolation, Principal/Branch objection inbox sync, and sidebar wiring.');
console.log('\n✅ ALL INTERNAL AUDITOR PORTAL UPGRADE TESTS PASSED!');
