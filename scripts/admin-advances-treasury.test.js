import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  toPaise,
  fromPaise,
  isManualCreditOrOpeningAdvance,
  getIndianFiscalYearBounds,
  canHardDeleteAdvance,
  computeAgingBucket,
  projectAdvanceLifecycle,
  computeRollForward,
} from '../src/lib/advance-treasury-engine.ts';

test('A04: Indian Fiscal Year bounds derive dynamically without hardcoded year', () => {
  const fy26 = getIndianFiscalYearBounds(new Date('2026-12-16T00:00:00Z'));
  assert.equal(fy26.startIso, '2026-04-01');
  assert.equal(fy26.endIso, '2027-03-31');
  assert.equal(fy26.label, 'FY 2026-27');

  const fy25 = getIndianFiscalYearBounds(new Date('2026-02-10T00:00:00Z'));
  assert.equal(fy25.startIso, '2025-04-01');
  assert.equal(fy25.endIso, '2026-03-31');
  assert.equal(fy25.label, 'FY 2025-26');
});

test('A09: canHardDeleteAdvance blocks Approved/IN_SUMMARY/Settled and allows clean Draft', () => {
  assert.equal(canHardDeleteAdvance({ status: 'Draft' }, false).allowed, true);
  assert.equal(canHardDeleteAdvance({ status: 'Approved' }, false).allowed, false);
  assert.equal(canHardDeleteAdvance({ status: 'IN_SUMMARY' }, false).allowed, false);
  assert.equal(canHardDeleteAdvance({ status: 'Settled' }, false).allowed, false);
  assert.equal(canHardDeleteAdvance({ status: 'Draft' }, true).allowed, false);
});

test('A21 & A24: Partial release and scheduled vs verified payroll recovery follow exact paise arithmetic', () => {
  // ₹20,000 sanctioned, ₹12,000 released, ₹7,000 approved evidence, ₹2,000 verified refund, ₹1,000 scheduled payroll deduction
  const proj = projectAdvanceLifecycle(
    {
      id: 'adv-1',
      branchId: 'branch-a',
      userId: 'branch-a',
      partyId: 'bh-1',
      date: '2026-10-01',
      amount: 20000,
      approvedAmount: 20000,
      disbursedAmount: 12000,
      adjustedAmount: 7000,
      verifiedRefundAmount: 2000,
      scheduledPayrollRecoveryAmount: 1000,
      status: 'Disbursed',
      dueDate: '2026-12-30',
    },
    { asOfDate: new Date('2026-12-16') }
  );

  assert.equal(fromPaise(proj.sanctionedPaise), 20000);
  assert.equal(fromPaise(proj.releasedPaise), 12000);
  assert.equal(fromPaise(proj.sanctionedNotReleasedPaise), 8000);
  assert.equal(fromPaise(proj.outstandingPaise), 3000);
  assert.equal(proj.recoveryState, 'Recovery scheduled');

  // ₹4,000 sanctioned and zero released => ₹0 outstanding + ₹4,000 awaiting release
  const unreleased = projectAdvanceLifecycle({
    id: 'adv-2',
    branchId: 'branch-a',
    userId: 'branch-a',
    partyId: 'bh-1',
    date: '2026-10-01',
    amount: 4000,
    approvedAmount: 4000,
    adjustedAmount: 0,
    status: 'Approved',
  });
  assert.equal(fromPaise(unreleased.outstandingPaise), 0);
  assert.equal(fromPaise(unreleased.sanctionedNotReleasedPaise), 4000);
  assert.equal(unreleased.agingBucket, 'Not applicable');
});

test('A26 & A27: Negative balance is flagged as exception (never clamped) and aging uses due date', () => {
  const neg = projectAdvanceLifecycle({
    id: 'adv-neg',
    branchId: 'branch-a',
    userId: 'branch-a',
    partyId: 'bh-1',
    date: '2026-10-01',
    amount: 5000,
    approvedAmount: 5000,
    disbursedAmount: 5000,
    adjustedAmount: 6500,
    status: 'Disbursed',
  });
  assert.equal(fromPaise(neg.outstandingPaise), -1500);
  assert.equal(neg.isNegativeException, true);

  assert.equal(computeAgingBucket(toPaise(1000), null, new Date('2026-12-16')).agingBucket, 'Missing due date');
  assert.equal(computeAgingBucket(toPaise(1000), '2026-12-06', new Date('2026-12-16')).agingBucket, '1-15 days');
  assert.equal(computeAgingBucket(toPaise(1000), '2026-08-01', new Date('2026-12-16')).agingBucket, '90+ days');
});

test('A30 & A31: Manual credits/opening balances are excluded from roll-forward advance liabilities', () => {
  const manual = projectAdvanceLifecycle({
    id: 'adv-open',
    branchId: 'branch-a',
    userId: 'branch-a',
    partyId: 'bh-1',
    date: '2026-04-01',
    amount: 100000,
    approvedAmount: 100000,
    adjustedAmount: 0,
    status: 'Approved',
    type: 'manual_credit',
  });
  assert.equal(isManualCreditOrOpeningAdvance({ type: 'manual_credit' }), true);
  const rf = computeRollForward([manual]);
  assert.equal(rf.sanctionedPaise, 0);
  assert.equal(rf.closingOutstandingPaise, 0);
});

test('A01-A20 Source Invariants: no approved delete, no reject->delete, no localStorage Tally truth, no silent batch bypass', () => {
  const dataCtx = fs.readFileSync(path.join(process.cwd(), 'src/context/data-context.tsx'), 'utf8');
  assert.doesNotMatch(dataCtx, /candidatePaths\.add\('babaajapalsingh@gmail\.com'\)/);
  assert.match(dataCtx, /cannot be deleted\. Use rejection, cancellation, or compensating reversal instead/);

  const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
  assert.match(rules, /allow delete: if belongsToBranch\(resource\.data\.branchId\) && resource\.data\.status in \['Draft', 'Returned', 'Rejected'\]/);

  const cols = fs.readFileSync(path.join(process.cwd(), 'src/app/dashboard/advances/columns.tsx'), 'utf8');
  const rejectBlock = cols.slice(cols.indexOf('const handleReject'), cols.indexOf('const handleReject') + 450);
  assert.doesNotMatch(rejectBlock, /deleteAdvance\(/);
  assert.match(rejectBlock, /status:\s*'Rejected'/);

  const advClient = fs.readFileSync(path.join(process.cwd(), 'src/app/dashboard/advances/advances-client.tsx'), 'utf8');
  assert.doesNotMatch(advClient, /handleDeleteAllAdvances/);
  assert.doesNotMatch(advClient, /handleDeleteAdvanceGroup/);
  assert.doesNotMatch(advClient, /^import jsPDF from/m);
  assert.doesNotMatch(advClient, /^import \* as XLSX from/m);

  const tallySvc = fs.readFileSync(path.join(process.cwd(), 'src/lib/tally-budget-control-service.ts'), 'utf8');
  assert.doesNotMatch(tallySvc, /closing > 0 \? closing : Number\(bankAcc\.currentBalance \|\| bankAcc\.openingBalance/);
  assert.match(tallySvc, /Posting_Failed/);

  const summaryReport = fs.readFileSync(path.join(process.cwd(), 'src/app/dashboard/advances/summary-report.tsx'), 'utf8');
  const approveBlock = summaryReport.slice(
    summaryReport.indexOf('const handleApproveEntireSummary'),
    summaryReport.indexOf('const handleApproveEntireSummary') + 2200
  );
  assert.doesNotMatch(approveBlock, /writeBatch\(db\)/);
  assert.match(approveBlock, /updateAdvance\(/);
});
