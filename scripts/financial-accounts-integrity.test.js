import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFinancialIntegrityReport } from '../src/lib/accounting/financial-accounts-integrity.ts';

test('only posted server journals count toward official debit/credit totals', () => {
  const report = computeFinancialIntegrityReport({
    serverJournals: [
      { id: 'j1', status: 'posted', sourceModule: 'fees', sourceRecordId: 'R-1', totalDebit: 5000, totalCredit: 5000 },
      { id: 'j2', status: 'draft', sourceModule: 'bills', sourceRecordId: 'B-1', totalDebit: 9999, totalCredit: 1000 },
      { id: 'j3', status: 'reversed', sourceModule: 'fees', sourceRecordId: 'R-2', totalDebit: 2000, totalCredit: 2000 },
    ],
  });
  assert.equal(report.postedCount, 1);
  assert.equal(report.draftOrPendingCount, 1);
  assert.equal(report.reversedCount, 1);
  assert.equal(report.postedDebitTotal, 5000);
  assert.equal(report.postedCreditTotal, 5000);
  assert.equal(report.isPostedBalanced, true);
  assert.equal(report.isOfficialVerified, true);
});

test('detects unbalanced posted journals, duplicate source postings, and localStorage divergence', () => {
  const report = computeFinancialIntegrityReport({
    serverJournals: [
      { id: 'j1', status: 'posted', sourceModule: 'bills', sourceRecordId: 'B-10', totalDebit: 1000, totalCredit: 900 },
      { id: 'j2', status: 'posted', sourceModule: 'bills', sourceRecordId: 'B-10', totalDebit: 1000, totalCredit: 1000 },
    ],
    localVouchersCount: 2,
    localDayBookCount: 5,
  });
  assert.equal(report.isPostedBalanced, false);
  assert.deepEqual(report.unbalancedJournalIds, ['j1']);
  assert.deepEqual(report.duplicateSourceKeys, ['bills::B-10']);
  assert.equal(report.hasLocalDivergence, true);
  assert.equal(report.isOfficialVerified, false);
  assert.ok(report.warnings.length >= 3);
});
