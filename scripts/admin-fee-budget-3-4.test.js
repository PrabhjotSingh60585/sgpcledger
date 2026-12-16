import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isEligibleFeeBankAccount } from '../src/lib/fee-bank-eligibility.ts';
import {
  PROPOSED_BUDGET_GROUPS,
  OFFICIAL_HEAD_GROUP_MAP,
  resolveHeadGroupId,
  resolvePermittedHeadsForBranch,
  validateBranchDraftHeads,
  buildConsolidatedBudgetMatrix,
  fromBudgetPaise,
} from '../src/lib/budget-master-consolidation.ts';

function loadOfficialMasterHeads() {
  const src = fs.readFileSync(path.join(process.cwd(), 'src/app/dashboard/budgets/budget-master-heads.ts'), 'utf8');
  const start = src.indexOf('= [') + 2;
  const end = src.indexOf('];', start);
  return JSON.parse(src.slice(start, end + 1));
}
const SGPC_OFFICIAL_ACCOUNT_HEADS = loadOfficialMasterHeads();

test('FE07 / FE23: isEligibleFeeBankAccount rejects FDR, Daily Expenses, Interest, and Income even if tagged Management Account', () => {
  assert.equal(
    isEligibleFeeBankAccount({ name: 'SBI FDR Account', accountPurpose: 'Management Account', category: 'Asset', subCategory: 'Bank' }),
    false
  );
  assert.equal(
    isEligibleFeeBankAccount({ name: 'Daily Expenses Account', accountPurpose: 'Fee Collection', category: 'Asset', subCategory: 'Bank' }),
    false
  );
  assert.equal(
    isEligibleFeeBankAccount({ name: 'Saving Bank Interest PNB', accountPurpose: 'Management Account', category: 'Income' }),
    false
  );
  assert.equal(
    isEligibleFeeBankAccount({ name: 'Punjab & Sind Bank Fee A/C', accountPurpose: 'Management Account', category: 'Asset', subCategory: 'Bank Accounts' }),
    true
  );
});

test('FE01-FE42 Source Invariants: no 50/50 split guess, no Tuition Fee fallback, no SLIP_UPLOADED cash reduction, cursor pagination in API', () => {
  const reconEngine = fs.readFileSync(path.join(process.cwd(), 'src/lib/fee-receipt-reconciliation-engine.ts'), 'utf8');
  assert.match(reconEngine, /isRealizedFeeReceipt/);
  assert.doesNotMatch(reconEngine, /totalAmt \/ 2/);
  assert.match(reconEngine, /'Unclassified Fee Head'/);

  const counterTab = fs.readFileSync(path.join(process.cwd(), 'src/components/fees/daily-counter-settlement-tab.tsx'), 'utf8');
  assert.doesNotMatch(counterTab, /d\.status === 'SLIP_UPLOADED'/);
  assert.match(counterTab, /r\.branchId && r\.branchId !== settlementBranchId/);
  assert.match(counterTab, /Promise\.allSettled/);

  const routeSrc = fs.readFileSync(path.join(process.cwd(), 'src/app/api/fees/reconciliation-reports/route.ts'), 'utf8');
  assert.doesNotMatch(routeSrc, /scopeQuery<Student>\('students', 8000\)/);
  assert.doesNotMatch(routeSrc, /scopeQuery<StudentReceipt>\('student_receipts', 12000\)/);
  assert.match(routeSrc, /startAfter\(lastDoc\)/);
  assert.match(routeSrc, /completeness:/);

  const reportsDataset = fs.readFileSync(path.join(process.cwd(), 'src/lib/fee-reports-dataset.ts'), 'utf8');
  assert.doesNotMatch(reportsDataset, /totalCollected \+= concession/);
});

test('BU01 & BU02: All 77 official master heads map uniquely to the 16 primary groups', () => {
  assert.equal(PROPOSED_BUDGET_GROUPS.length, 16);
  assert.equal(SGPC_OFFICIAL_ACCOUNT_HEADS.length, 77);
  const inc = SGPC_OFFICIAL_ACCOUNT_HEADS.filter((h) => h.category === 'income').length;
  const pl = SGPC_OFFICIAL_ACCOUNT_HEADS.filter((h) => h.category === 'pl_support').length;
  const exp = SGPC_OFFICIAL_ACCOUNT_HEADS.filter((h) => h.category === 'expense').length;
  assert.equal(inc, 12);
  assert.equal(pl, 4);
  assert.equal(exp, 61);

  const groupIds = new Set(PROPOSED_BUDGET_GROUPS.map((g) => g.groupId));
  for (const h of SGPC_OFFICIAL_ACCOUNT_HEADS) {
    const mappedGroup = OFFICIAL_HEAD_GROUP_MAP[h.headCode];
    assert.ok(mappedGroup, `Missing group mapping for ${h.headCode}`);
    assert.ok(groupIds.has(mappedGroup), `Invalid group ${mappedGroup} for ${h.headCode}`);
    assert.equal(resolveHeadGroupId(h), mappedGroup);
  }
});

test('BU05, BU14, BU16: Branch allocation blocks unpublished access and rejects unallocated/duplicate draft heads', () => {
  const unpub = resolvePermittedHeadsForBranch(SGPC_OFFICIAL_ACCOUNT_HEADS, null, 'branch-a', '2027-28');
  assert.equal(unpub.published, false);
  assert.equal(unpub.permittedHeads.length, 0);

  const policy = {
    policyId: 'POL-2027-28',
    financialYear: '2027-28',
    version: 3,
    published: true,
    assignments: {
      'branch-a': [
        { branchId: 'branch-a', headId: 'hd_exp_01', included: true, required: true },
      ],
    },
  };
  const resolved = resolvePermittedHeadsForBranch(SGPC_OFFICIAL_ACCOUNT_HEADS, policy, 'branch-a', '2027-28');
  assert.equal(resolved.published, true);
  assert.equal(resolved.version, 3);
  assert.equal(resolved.permittedHeads.length, 1);

  const check = validateBranchDraftHeads(
    [
      { headId: 'hd_exp_01', headCode: 'EXP-01', category: 'expense', subCategory: 'Est', punjabiName: 'P', englishName: 'E', historicalYears: {}, q1: 0, q2: 0, q3: 0, q4: 0, openingAmount: 0, proposedAmount: 100, approvedAmount: 0, demandNextYear: 100, notes: '', sortOrder: 1 },
      { headId: 'hd_exp_unalloc', headCode: 'EXP-99', category: 'expense', subCategory: 'Est', punjabiName: 'P', englishName: 'E', historicalYears: {}, q1: 0, q2: 0, q3: 0, q4: 0, openingAmount: 0, proposedAmount: 50, approvedAmount: 0, demandNextYear: 50, notes: '', sortOrder: 2 },
    ],
    new Set(['hd_exp_01'])
  );
  assert.equal(check.valid, false);
  assert.equal(check.validHeads.length, 1);
  assert.equal(check.unallocatedConflicts.length, 1);
});

test('BU25-BU29: Consolidated Group×Head×Branch matrix matches ₹2,400,000 Section 7 fixture and keeps N/A vs Pending distinct', () => {
  const catalog = [
    { headId: 'hd_exp_01', headCode: 'EXP-01', category: 'expense', subCategory: 'Payroll', punjabiName: 'P1', englishName: 'Teaching Salaries', active: true, sortOrder: 1, openingBalanceAllowed: false, quarterWiseBudgetAllowed: true, actualTransactionsAllowed: true },
    { headId: 'hd_exp_02', headCode: 'EXP-02', category: 'expense', subCategory: 'Payroll', punjabiName: 'P2', englishName: 'Non-Teaching Salaries', active: true, sortOrder: 2, openingBalanceAllowed: false, quarterWiseBudgetAllowed: true, actualTransactionsAllowed: true },
    { headId: 'hd_exp_17', headCode: 'EXP-17', category: 'expense', subCategory: 'Transport', punjabiName: 'P3', englishName: 'Bus Fuel', active: true, sortOrder: 3, openingBalanceAllowed: false, quarterWiseBudgetAllowed: true, actualTransactionsAllowed: true },
    { headId: 'hd_exp_18', headCode: 'EXP-18', category: 'expense', subCategory: 'Transport', punjabiName: 'P4', englishName: 'Vehicle Maintenance', active: true, sortOrder: 4, openingBalanceAllowed: false, quarterWiseBudgetAllowed: true, actualTransactionsAllowed: true },
  ];
  const makeRow = (headId, headCode, demandNextYear) => ({
    headId, headCode, category: 'expense', subCategory: '', punjabiName: '', englishName: '', historicalYears: {}, q1: 0, q2: 0, q3: 0, q4: 0, openingAmount: 0, proposedAmount: demandNextYear, approvedAmount: 0, demandNextYear, notes: '', sortOrder: 1,
  });
  const budgets = [
    { id: 'bA', budgetId: 'bA', branchId: 'A', institutionId: 'A', institutionName: 'Branch A', budgetName: 'B-A', budgetHead: 'A', financialYear: '2027-28', budgetType: 'Annual Budget', status: 'SUBMITTED', version: 1, preparedBy: 'u', createdAt: '', updatedAt: '', heads: [makeRow('hd_exp_01', 'EXP-01', 700000), makeRow('hd_exp_02', 'EXP-02', 200000), makeRow('hd_exp_17', 'EXP-17', 100000), makeRow('hd_exp_18', 'EXP-18', 20000)] },
    { id: 'bB', budgetId: 'bB', branchId: 'B', institutionId: 'B', institutionName: 'Branch B', budgetName: 'B-B', budgetHead: 'B', financialYear: '2027-28', budgetType: 'Annual Budget', status: 'SUBMITTED', version: 1, preparedBy: 'u', createdAt: '', updatedAt: '', heads: [makeRow('hd_exp_01', 'EXP-01', 550000), makeRow('hd_exp_02', 'EXP-02', 150000)] },
    { id: 'bC', budgetId: 'bC', branchId: 'C', institutionId: 'C', institutionName: 'Branch C', budgetName: 'B-C', budgetHead: 'C', financialYear: '2027-28', budgetType: 'Annual Budget', status: 'SUBMITTED', version: 1, preparedBy: 'u', createdAt: '', updatedAt: '', heads: [makeRow('hd_exp_01', 'EXP-01', 450000), makeRow('hd_exp_02', 'EXP-02', 150000), makeRow('hd_exp_17', 'EXP-17', 60000), makeRow('hd_exp_18', 'EXP-18', 20000)] },
  ];

  const matrix = buildConsolidatedBudgetMatrix({
    masterCatalog: catalog,
    budgets,
    branches: [{ branchId: 'A', branchName: 'Branch A' }, { branchId: 'B', branchName: 'Branch B' }, { branchId: 'C', branchName: 'Branch C' }],
    financialYear: '2027-28',
    scenario: 'demandNextYear',
  });

  assert.equal(fromBudgetPaise(matrix.categoryTotalsPaise.expense), 2400000);
  assert.equal(matrix.certified, true);
  const transportGroup = matrix.groups.find((g) => g.group.groupId === 'GRP-EXP-05');
  assert.equal(fromBudgetPaise(transportGroup.groupTotalPaise), 200000);
  assert.equal(transportGroup.heads[0].byBranch.B.state, 'NA');
});

test('BUD-F02..F09 Source Invariants: no demand->approved auto-copy, no planned quarter fallback in actuals', () => {
  const overview = fs.readFileSync(path.join(process.cwd(), 'src/components/budgets/budget-overview-dashboard.tsx'), 'utf8');
  assert.doesNotMatch(overview, /h\.approvedAmount \|\| h\.proposedAmount/);
  assert.doesNotMatch(overview, /h\.actualQ1 \?\? h\.q1/);

  const storage = fs.readFileSync(path.join(process.cwd(), 'src/lib/budget-storage.ts'), 'utf8');
  assert.doesNotMatch(storage, /actualQ1 \|\| head\.actualQ1 \|\| 0/);
  assert.doesNotMatch(storage, /h\.approvedAmount = h\.proposedAmount/);
});
