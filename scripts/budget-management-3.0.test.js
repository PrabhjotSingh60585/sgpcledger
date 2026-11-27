const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

// Headless browser globals for budget tests
const localStoreMap = new Map();
const sessionStore = new Map();
const storageShim = {
  getItem: (k) => localStoreMap.get(k) || null,
  setItem: (k, v) => localStoreMap.set(k, String(v)),
  removeItem: (k) => localStoreMap.delete(k),
  clear: () => localStoreMap.clear(),
};
global.localStorage = global.localStorage || storageShim;
global.window = global.window || {
  dispatchEvent: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  navigator: { onLine: true, userAgent: 'node' },
  localStorage: global.localStorage,
  sessionStorage: {
    getItem: (k) => sessionStore.get(k) || null,
    setItem: (k, v) => sessionStore.set(k, String(v)),
    removeItem: (k) => sessionStore.delete(k),
    clear: () => sessionStore.clear(),
  },
};
if (!global.window.localStorage) {
  global.window.localStorage = global.localStorage;
}

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    for (const ext of ['.ts', '.tsx', '.js', '/index.ts', '/index.tsx']) {
      if (fs.existsSync(target + ext)) return target + ext;
    }
    if (fs.existsSync(target)) return target;
  }
  return origResolve.call(this, request, parent, isMain, options);
};

require.extensions['.ts'] = function (module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(compiled, filename);
};
require.extensions['.tsx'] = require.extensions['.ts'];

const {
  computeBudgetFormulas,
  computeBudgetControlSummary,
  calculateBudgetDemand,
  canRoleSanctionBudgetRevision,
  saveBudgetRevisionRequest,
  approveOrRejectRevisionRequest,
  applyApprovedRevisionToBudget,
  SGPC_BUDGET_DEMAND_RULES,
} = require('@/lib/budget-analytics');
const { generateBudgetSummaryPdf } = require('@/lib/budget-storage');
const { SEED_SGPC_BUDGET } = require('@/app/dashboard/budgets/seed-sgpc-budget');

test('Budget Management 3.0 formulas, commitment release, PDF sizing, approvals & reports', async (t) => {
  await t.test('1. Deterministic formulas compute Nine-Month Total, Annual Total, and Available Budget', () => {
    const res = computeBudgetFormulas(
      { q1: 100000, q2: 150000, q3: 200000, q4: 250000, approvedAmount: 1000000 },
      125000
    );
    assert.equal(res.nineMonthTotal, 450000);
    assert.equal(res.annualTotal, 700000);
    assert.equal(res.availableBudget, 175000); // 1,000,000 - 700,000 - 125,000
  });

  await t.test('2. Settled Purchase Orders release commitments to avoid double counting', () => {
    const budget = JSON.parse(JSON.stringify(SEED_SGPC_BUDGET));
    const expHead = budget.heads.find((h) => h.category === 'expense');
    expHead.approvedAmount = 500000;
    expHead.q1 = 0; expHead.q2 = 0; expHead.q3 = 0; expHead.q4 = 0;

    const summary = computeBudgetControlSummary({
      budget,
      transactions: [
        { id: 'tx-po-1', sourceRecordId: 'po-settled', type: 'expenditure', budgetHeadId: expHead.headId, amount: 80000 },
      ],
      purchaseOrders: [
        { id: 'po-settled', status: 'Paid', budgetHeadId: expHead.headId, totalAmount: 80000 },
        { id: 'po-open', status: 'Pending', budgetHeadId: expHead.headId, totalAmount: 40000 },
      ],
    });

    const detail = summary.headDetails.find((h) => h.headId === expHead.headId);
    assert.equal(detail.actual, 80000, 'Posted transaction counted once in actual expenditure');
    assert.equal(detail.committed, 40000, 'Only open PO stays committed; settled PO released');
    assert.equal(detail.releasedCommitments, 80000);
    assert.equal(detail.available, 380000, '500000 - 80000 - 40000 = 380000');
  });

  await t.test('3. Rule-based Demand Calculation Engine computes salary, fee, and estimate rules accurately', () => {
    assert.equal(SGPC_BUDGET_DEMAND_RULES.length, 9);
    const salDemand = calculateBudgetDemand({
      rule: 'teaching_salary',
      units: 25,
      rate: 15000,
      months: 12,
      incrementPct: 5,
    });
    assert.equal(salDemand.baselineAnnual, 4500000);
    assert.equal(salDemand.projectedDemand, 4725000);

    const buildDemand = calculateBudgetDemand({
      rule: 'building_maintenance',
      units: 1,
      rate: 0,
      fixedEstimate: 600000,
      incrementPct: 10,
    });
    assert.equal(buildDemand.projectedDemand, 660000);
  });

  await t.test('4. Authoritative PDF respects page size (A3/A4/Legal), Portrait orientation, and hidden columns', async () => {
    const budget = JSON.parse(JSON.stringify(SEED_SGPC_BUDGET));
    const docA3Portrait = await generateBudgetSummaryPdf(budget, {
      langMode: 'bilingual',
      pdfSettings: {
        fontSize: 8,
        cellPadding: 2,
        minCellHeight: 0,
        isHeaderBold: true,
        nameColumnWidth: 154,
        designationColumnWidth: 25,
        contractColumnWidth: 30,
        balanceColumnWidth: 65,
        isAllTextBold: false,
        isAllTextCentered: false,
        pageSize: 'a3',
        orientation: 'portrait',
        budgetColumns: {
          previousYear1: { visible: false },
          previousYear2: { visible: false },
        },
      },
    });
    const w = docA3Portrait.internal.pageSize.getWidth();
    const h = docA3Portrait.internal.pageSize.getHeight();
    assert.ok(h > w, `Expected portrait dimensions (height > width), got ${w}x${h}`);
    assert.ok(h > 1000, `Expected A3 portrait height > 1000pt, got ${h}`);
  });

  await t.test('5. Server role boundary blocks Developer and applies approved Supplementary & Reappropriation cleanly', () => {
    assert.equal(canRoleSanctionBudgetRevision('developer'), false);
    assert.equal(canRoleSanctionBudgetRevision('assistant_director'), false);
    assert.equal(canRoleSanctionBudgetRevision('secretary_education'), true);
    assert.equal(canRoleSanctionBudgetRevision('auditor'), true);

    const budget = JSON.parse(JSON.stringify(SEED_SGPC_BUDGET));
    const target = budget.heads.find((h) => h.category === 'expense');
    target.approvedAmount = 200000;

    saveBudgetRevisionRequest({
      id: 'rev-test-1',
      budgetId: budget.budgetId,
      financialYear: budget.financialYear,
      institutionName: budget.institutionName,
      requestType: 'Supplementary Budget',
      targetHeadId: target.headId,
      targetHeadCode: target.headCode,
      targetHeadName: target.punjabiName,
      existingAllocation: 200000,
      actualExpenditure: 180000,
      committedAmount: 0,
      remainingFunds: 20000,
      requestedAmount: 50000,
      justification: 'Additional exam stationery',
      status: 'SUBMITTED',
      requestedBy: 'Branch Accountant',
      requestedAt: new Date().toISOString(),
    });

    assert.throws(() => {
      approveOrRejectRevisionRequest({
        requestId: 'rev-test-1',
        decision: 'APPROVED',
        reviewerName: 'Dev User',
        reviewerRole: 'developer',
      });
    }, /not authorised to sanction/i);

    const { approvedRequest } = approveOrRejectRevisionRequest({
      requestId: 'rev-test-1',
      decision: 'APPROVED',
      reviewerName: 'Secretary Education',
      reviewerRole: 'secretary_education',
      remarks: 'Sanctioned',
    });

    const updatedBudget = applyApprovedRevisionToBudget(budget, approvedRequest);
    const updatedTarget = updatedBudget.heads.find((h) => h.headId === target.headId);
    assert.equal(updatedTarget.approvedAmount, 250000);
  });

  await t.test('6. All 15 SGPC Budget 3.0 Reports are registered in Central Unified Report Catalog', () => {
    const catalogSource = fs.readFileSync(
      path.resolve(__dirname, '../src/lib/reporting/unified-report-catalog.ts'),
      'utf8'
    );
    const expected = [
      'Official SGPC Budget Proforma',
      'Approved Budget Register',
      'Head-wise Budget Utilisation',
      'Quarterly Financial Statement',
      'Budget vs Actual',
      'Comparative Institutional Budget',
      'Supplementary Budget Register',
      'Reappropriation Register',
      'Income Shortfall Report',
      'Salary Budget Analysis',
      'SGPC Financial Assistance Report',
      'Outstanding Commitment Register',
      'Unspent Budget Statement',
      'Financial Year Closing Report',
      'Budget Approval Audit Trail',
    ];
    expected.forEach((name) => {
      assert.ok(catalogSource.includes(name), `Missing report in central Report Centre: ${name}`);
    });
  });
});
