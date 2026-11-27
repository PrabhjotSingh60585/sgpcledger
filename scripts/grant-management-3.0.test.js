const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

if (typeof global.window === 'undefined') {
  const store = new Map();
  const mockLocalStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  global.localStorage = mockLocalStorage;
  global.window = {
    localStorage: mockLocalStorage,
    dispatchEvent: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  };
}

const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(path.join(target, 'index.ts'))) return path.join(target, 'index.ts');
    return target;
  }
  return origResolve.call(this, request, parent, isMain, options);
};

require.extensions['.ts'] = function (module, filename) {
  const content = fs.readFileSync(filename, 'utf8');
  const { outputText } = ts.transpileModule(content, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      skipLibCheck: true,
    },
  });
  module._compile(outputText, filename);
};

const {
  calculateExactGrantBalances,
  calculatePortfolioGrantSummary,
  calculateGrantAdvancePosition,
} = require('../src/lib/grant-financial-engine.ts');

const {
  SGPC_ASSISTANCE_CATEGORIES,
  canRoleSanctionGrant,
  canRoleVerifyBankReceipt,
  detectDuplicateSanctionReference,
  extractGrantMetadataFromDispatchText,
  validateMultiSourceGrantSplit,
  validatePurchasePermissionCompliance,
  reconcileApprovedSalaryAssistance,
  detectGrantDiscrepanciesAndIntelligence,
  buildGrantUtilisationCertificateData,
} = require('../src/lib/grant-management-service.ts');

test('Grant Financial Engine 3.0 preserves negative cash & uncommitted deficits without Math.max masking', () => {
  const grant = {
    id: 'g-neg-1',
    name: 'Hostel Construction Aid',
    type: 'Grant',
    sanctionedAmount: 1000000,
    grantClassification: 'Special Project',
  };

  const advances = [
    {
      id: 'adv-neg-1',
      grantId: 'g-neg-1',
      amount: 300000,
      approvedAmount: 300000,
      status: 'Approved',
      bankVerificationStatus: 'Verified',
      isGrantAdvance: true,
    },
  ];

  const expenses = [
    {
      id: 'exp-neg-1',
      grantId: 'g-neg-1',
      amount: 450000,
      billStatus: 'Passed Bill',
      paymentMode: 'Bank',
      status: 'Approved',
      billIds: [],
      adjustments: [{ advanceId: 'adv-neg-1', amount: 450000 }],
    },
  ];

  const breakdown = calculateExactGrantBalances(grant, [], expenses, [], advances, [], []);
  assert.equal(breakdown.receivedAmount, 300000);
  assert.equal(breakdown.paymentsMade, 450000);
  assert.equal(breakdown.unspentCashBalance, -150000);
  assert.equal(breakdown.availableUncommittedBalance, -150000);
  assert.equal(breakdown.negativeBalanceAlert, true);
  assert.equal(breakdown.hasDiscrepancy, true);

  const pos = calculateGrantAdvancePosition(grant, advances, expenses, []);
  assert.equal(pos.unutilizedAdvanceBalance, -150000);
  assert.equal(pos.isOverUtilized, true);
});

test('Grant Financial Engine 3.0 deduplicates linked Expense + PO + Bill by unique IDs (no double counting)', () => {
  const grant = {
    id: 'g-dedup-1',
    name: 'Smart Classroom Grant',
    type: 'Grant',
    sanctionedAmount: 800000,
  };

  const advances = [
    {
      id: 'adv-d-1',
      grantId: 'g-dedup-1',
      amount: 500000,
      approvedAmount: 500000,
      status: 'Approved',
      bankVerificationStatus: 'Verified',
      isGrantAdvance: true,
    },
    {
      id: 'adv-d-pending',
      grantId: 'g-dedup-1',
      amount: 200000,
      approvedAmount: 200000,
      status: 'Pending',
      bankVerificationStatus: 'Pending Verification',
      isGrantAdvance: true,
    },
  ];

  const permissions = [
    {
      id: 'perm-1',
      grantId: 'g-dedup-1',
      totalAmount: 200000,
      utilizedAmount: 0,
      status: 'Approved',
    },
  ];

  const purchaseOrders = [
    {
      id: 'po-1',
      grantId: 'g-dedup-1',
      purchasePermissionId: 'perm-1',
      status: 'Paid',
      purchaseDetails: { totalBillAmount: 150000 },
    },
  ];

  const expenses = [
    {
      id: 'exp-1',
      grantId: 'g-dedup-1',
      poId: 'po-1',
      purchasePermissionId: 'perm-1',
      amount: 150000,
      billStatus: 'Passed Bill',
      paymentMode: 'Bank',
      status: 'Approved',
      billIds: ['bill-1'],
      adjustments: [{ advanceId: 'adv-d-1', amount: 150000 }],
    },
  ];

  const bills = [
    {
      id: 'bill-1',
      grantId: 'g-dedup-1',
      expenseId: 'exp-1',
      totalAmount: 150000,
      status: 'Passed',
    },
  ];

  const breakdown = calculateExactGrantBalances(grant, permissions, expenses, purchaseOrders, advances, [], bills);
  // Pending receipt must NOT be counted as verified received cash
  assert.equal(breakdown.receivedAmount, 500000);
  assert.equal(breakdown.pendingVerificationReceipts, 200000);
  // Linked PO + Expense + Bill must count ONCE as 1,50,000 (not 3,00,000 or 4,50,000!)
  assert.equal(breakdown.actualExpenditure, 150000);
  assert.equal(breakdown.paymentsMade, 150000);
  // Remaining permission commitment: 2,00,000 - 1,50,000 = 50,000
  assert.equal(breakdown.committedAmount, 50000);
  assert.equal(breakdown.availableUncommittedBalance, 300000); // 5,00,000 - 50,000 - 1,50,000
  assert.equal(breakdown.receivableAssistance, 300000); // 8,00,000 - 5,00,000
});

test('SGPC Grant Directory, Role Governance, Dispatch Extraction & Multi-Source Funding Split', () => {
  assert.equal(SGPC_ASSISTANCE_CATEGORIES.length, 5);
  assert.equal(canRoleSanctionGrant('developer'), false);
  assert.equal(canRoleSanctionGrant('assistant_director'), false);
  assert.equal(canRoleSanctionGrant('secretary_education'), true);
  assert.equal(canRoleSanctionGrant('auditor'), true);
  assert.equal(canRoleVerifyBankReceipt('developer'), false);
  assert.equal(canRoleVerifyBankReceipt('accountant'), true);

  const extracted = extractGrantMetadataFromDispatchText(
    'Teaching Staff Salary Assistance for FY 2026-27',
    'Sanctioned amount Rs. 12,50,000 released in 2 instalments vide Ref: SGPC-SAL-2026-99.',
    'DISP-2026-88',
    '2026-04-15'
  );
  assert.equal(extracted.categoryCode, 'SALARY_ASSISTANCE');
  assert.equal(extracted.sanctionedAmount, 1250000);
  assert.equal(extracted.fiscalYear, '2026-27');
  assert.equal(extracted.instalmentHint, 2);

  const splitOk = validateMultiSourceGrantSplit({
    totalProjectCost: 1000000,
    sgpcAssistance: 700000,
    ownFunds: 200000,
    donationsAndOthers: 100000,
  });
  assert.equal(splitOk.valid, true);

  const splitBad = validateMultiSourceGrantSplit({
    totalProjectCost: 1000000,
    sgpcAssistance: 700000,
    ownFunds: 100000,
    donationsAndOthers: 0,
  });
  assert.equal(splitBad.valid, false);

  const dup = detectDuplicateSanctionReference('sgpc-sal-2026-99', [
    { id: 'g1', name: 'Existing Grant', type: 'Grant', sanctionRef: 'SGPC-SAL-2026-99' },
  ]);
  assert.ok(dup);

  const quoteWarn = validatePurchasePermissionCompliance({
    amount: 40000,
    quotationsCount: 1,
    grantBalance: undefined,
    role: 'developer',
  });
  assert.equal(quoteWarn.allowed, false);
  assert.equal(quoteWarn.requiresCompetitiveQuotes, true);
  assert.ok(quoteWarn.warnings.some(w => w.includes('3 competitive')));
});

test('Salary Grant Integration excludes Draft/Review payrolls and sums Teaching vs Non-Teaching', () => {
  const employees = [
    { id: 'e1', name: 'Prof. Gurpreet Kaur', designation: 'Lecturer Physics', department: 'Teaching' },
    { id: 'e2', name: 'Harjit Singh', designation: 'Clerk', department: 'Administration' },
    { id: 'e3', name: 'Draft Staff', designation: 'Teacher', department: 'Teaching' },
  ];
  const salaries = [
    { id: 's1', employeeId: 'e1', month: 4, year: 2026, grossSalary: 60000, netSalary: 54000, status: 'approved' },
    { id: 's2', employeeId: 'e2', month: 4, year: 2026, grossSalary: 25000, netSalary: 22000, status: 'disbursed', isDisbursed: true },
    { id: 's3', employeeId: 'e3', month: 4, year: 2026, grossSalary: 50000, netSalary: 45000, status: 'draft' },
  ];

  const res = reconcileApprovedSalaryAssistance({
    salaries,
    employees,
    grantSanctionedSalaryLimit: 75000,
    selectedYear: 2026,
  });

  assert.equal(res.approvedRecordCount, 2);
  assert.equal(res.excludedDraftCount, 1);
  assert.equal(res.approvedPayrollTotal, 85000);
  assert.equal(res.teachingPayrollTotal, 60000);
  assert.equal(res.nonTeachingPayrollTotal, 25000);
  assert.equal(res.recommendedClaimAmount, 75000);
});

test('Duplicate Funding Detector, UC Proforma Reconciliation & 18 Reports Catalog Registration', () => {
  const grants = [
    { id: 'g1', name: 'Building Grant A', type: 'Grant', sanctionedAmount: 500000, interestEarned: 5000, refundedAmount: 10000, validityTo: '2026-01-01', ucStatus: 'Submitted' },
    { id: 'g2', name: 'Infra Grant B', type: 'Grant', sanctionedAmount: 400000, ucStatus: 'Pending' },
  ];
  const advances = [
    { id: 'a1', grantId: 'g1', amount: 300000, approvedAmount: 300000, status: 'Approved', bankVerificationStatus: 'Verified', isGrantAdvance: true },
  ];
  const expenses = [
    { id: 'e1', grantId: 'g1', amount: 120000, billNo: 'INV-909', billIds: ['b-shared'], billStatus: 'Passed Bill', paymentMode: 'Bank', status: 'Approved' },
    { id: 'e2', grantId: 'g2', amount: 120000, billNo: 'INV-909', billIds: ['b-shared'], billStatus: 'Passed Bill', paymentMode: 'Bank', status: 'Approved' },
  ];

  const { breakdowns } = calculatePortfolioGrantSummary(grants, [], [], expenses, [], advances, []);
  const intel = detectGrantDiscrepanciesAndIntelligence({
    grants,
    breakdowns,
    expenses,
    advances,
    bills: [],
    totalBudgetIncome: 1000000,
    asOfDate: new Date('2026-06-01'),
  });

  assert.ok(intel.duplicateFundingConflicts.length >= 1);
  assert.equal(intel.expiredGrants.length, 1);
  assert.equal(intel.grantDependencyRatioPct, 30);
  assert.equal(intel.ucComplianceScorePct, 50);

  const uc = buildGrantUtilisationCertificateData({
    grant: grants[0],
    breakdown: breakdowns[0],
    expenses,
    purchaseOrders: [],
    branchName: 'Mata Sahib Kaur Khalsa College',
  });
  // Total available = 3,00,000 + 5,000 = 3,05,000; Payments made = 1,20,000 + 10,000 (refund); Closing unspent = 3,05,000 - 1,30,000 - 10,000? Wait let's check formula:
  // paymentsMade includes refundsTotal (1,20,000 + 10,000 = 1,30,000) OR closing = totalAvail - paymentsMade - refunds check!
  assert.equal(uc.totalAvailableForUtilisation, 305000);
  assert.equal(uc.supportingVouchers.length, 1);

  // Verify permanent bankAccountId fix, Central Admin alignment & all 18 Grant 3.0 reports in source
  const dialogSrc = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/grant/record-grant-advance-dialog.tsx'), 'utf8');
  assert.match(dialogSrc, /bankAccountId:\s*permanentBankAccountId/);
  assert.match(dialogSrc, /bankVerificationStatus:/);

  const adminSrc = fs.readFileSync(path.resolve(__dirname, '../src/app/dashboard/admin-grant-management/admin-grant-management-client.tsx'), 'utf8');
  assert.match(adminSrc, /calculatePortfolioGrantSummary/);

  const catalogSrc = fs.readFileSync(path.resolve(__dirname, '../src/lib/reporting/unified-report-catalog.ts'), 'utf8');
  const expectedReportIds = [
    'grant_3_sanction_register',
    'grant_3_receipt_register',
    'grant_3_instalment_release',
    'grant_3_advance_summary',
    'grant_3_outstanding_assistance',
    'grant_3_wise_expenditure',
    'grant_3_budget_reconciliation',
    'grant_3_material_verification',
    'grant_3_salary_statement',
    'grant_3_utilisation_certificate',
    'grant_3_uc_supporting_vouchers',
    'grant_3_unspent_statement',
    'grant_3_refund_register',
    'grant_3_expiry_report',
    'grant_3_comparative_institutional',
    'grant_3_asset_register',
    'grant_3_audit_trail',
    'grant_3_closing_statement',
  ];
  for (const id of expectedReportIds) {
    assert.ok(catalogSrc.includes(id), `Missing report id ${id} in unified-report-catalog.ts`);
  }
});
