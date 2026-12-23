import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInstitutionalHealthScore,
  forecastFeeCollection,
  evaluateAutonomousWorkflowReadiness,
} from '../src/lib/eduledger-intelligence-engine.ts';

test('computeInstitutionalHealthScore grades healthy vs degraded institutions accurately', () => {
  const healthy = computeInstitutionalHealthScore({
    isPostedJournalBalanced: true,
    duplicateSourceKeysCount: 0,
    hasLocalDivergence: false,
    totalFeeDemand: 100000,
    totalFeeCollected: 92000,
    totalStaff: 50,
    staffWithBiometricId: 48,
    pendingApprovalsCount: 1,
    totalStudents: 500,
    activeStudents: 485,
  });
  assert.equal(healthy.grade, 'A');
  assert.ok(healthy.overallScore >= 85);
  assert.equal(healthy.recommendations.length, 0);

  const degraded = computeInstitutionalHealthScore({
    isPostedJournalBalanced: false,
    duplicateSourceKeysCount: 2,
    hasLocalDivergence: true,
    totalFeeDemand: 100000,
    totalFeeCollected: 30000,
    totalStaff: 50,
    staffWithBiometricId: 10,
    pendingApprovalsCount: 12,
    totalStudents: 500,
    activeStudents: 400,
  });
  assert.equal(degraded.grade, 'D');
  assert.ok(degraded.recommendations.length >= 4);
});

test('forecastFeeCollection refuses to fabricate forecasts with fewer than 2 months', () => {
  const sparse = forecastFeeCollection([50000], 6);
  assert.equal(sparse.status, 'insufficient_data');
  assert.equal(sparse.projectedRemainingCollection, 0);

  const ready = forecastFeeCollection([100000, 120000, 140000], 4);
  assert.equal(ready.status, 'forecast_ready');
  assert.equal(ready.averageMonthlyCollection, 120000);
  assert.equal(ready.projectedRemainingCollection, 480000);
  assert.equal(ready.projectedAnnualTotal, 840000);
});

test('evaluateAutonomousWorkflowReadiness reports exact ready stage counts', () => {
  const res = evaluateAutonomousWorkflowReadiness({
    hasRegisteredDevice: true,
    hasSyncedLogs: true,
    hasTimetablePeriods: true,
    hasVerifiedPayrollPolicy: false,
    isPostedJournalBalanced: true,
  });
  assert.equal(res.readyCount, 4);
  assert.equal(res.totalCount, 5);
  assert.equal(res.stages.find((s) => s.stage === 'salary')?.ready, false);
});
