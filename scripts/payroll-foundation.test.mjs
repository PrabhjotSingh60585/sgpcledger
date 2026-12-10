import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createTsLoader } from './support/load-ts.mjs';

const loadTs = createTsLoader();
const { calculateSalaryForEmployee } = loadTs(
  fileURLToPath(new URL('../src/lib/payroll/attendance-salary-calculator.ts', import.meta.url))
);
const {
  resolveServiceWindow,
  resolveClQuota,
  computePayableDays,
  buildCalcInputFingerprint,
  shouldRecalculatePayroll,
} = loadTs(fileURLToPath(new URL('../src/lib/payroll/payroll-policy.ts', import.meta.url)));
const {
  resolveAttendanceVerification,
  evaluatePayrollSubmissionGate,
} = loadTs(fileURLToPath(new URL('../src/lib/payroll/payroll-integrity.ts', import.meta.url)));

const base = { totalDays: 30, cl: 0, ml: 0, lwp: 0, breakDays: 0, od: 0, hd: 0 };

test('full attendance is unchanged by the policy extraction', () => {
  const result = calculateSalaryForEmployee({ amount: 30000 }, undefined, base, [], true, '2026-11-01');
  assert.equal(result.payableDays, 30);
  assert.equal(result.netSalary, 30000);
});

test('mid-month joining is paid proportionately without being scored absent', () => {
  const employee = { amount: 30000, joiningDate: '2026-11-11' };
  const result = calculateSalaryForEmployee(employee, undefined, base, [], true, '2026-11-01');
  assert.equal(result.payableDays, 20);
  assert.equal(result.netSalary, 30000);
});

test('pre-joining absences are exempt but later absences are still deducted', () => {
  const employee = { amount: 30000, joiningDate: '2026-11-11' };
  const exemptOnly = calculateSalaryForEmployee(employee, undefined, { ...base, lwp: 10 }, [], true, '2026-11-01');
  assert.equal(exemptOnly.payableDays, 20);
  assert.equal(exemptOnly.netSalary, 30000);

  const oneRealAbsence = calculateSalaryForEmployee(employee, undefined, { ...base, lwp: 11 }, [], true, '2026-11-01');
  assert.equal(oneRealAbsence.payableDays, 19);
  assert.equal(oneRealAbsence.netSalary, 28500);
});

test('contract end prorates the final month and zeroes the month after', () => {
  const lastMonth = calculateSalaryForEmployee(
    { amount: 30000, contractEndDate: '2026-11-10', contractType: '89 Days' },
    undefined,
    base,
    [],
    true,
    '2026-11-01'
  );
  assert.equal(lastMonth.payableDays, 10);
  assert.equal(lastMonth.netSalary, 30000);

  const afterContract = calculateSalaryForEmployee(
    { amount: 30000, contractEndDate: '2026-10-31', contractType: '89 Days' },
    undefined,
    base,
    [],
    true,
    '2026-11-01'
  );
  assert.equal(afterContract.payableDays, 0);
  assert.equal(afterContract.netSalary, 0);
});

test('stale contract end on a regular active employee never zeroes salary', () => {
  const result = calculateSalaryForEmployee(
    { amount: 30000, contractEndDate: '2024-01-31', contractType: 'Regular', status: 'Active' },
    undefined,
    base,
    [],
    true,
    '2026-11-01'
  );
  assert.equal(result.payableDays, 30);
  assert.equal(result.netSalary, 30000);
});

test('zero payable days still produces zero net salary', () => {
  const result = calculateSalaryForEmployee({ amount: 30000 }, undefined, { ...base, lwp: 30 }, [], true, '2026-11-01');
  assert.equal(result.payableDays, 0);
  assert.equal(result.netSalary, 0);
});

test('service window covers partial joins, full months and empty months', () => {
  const mid = resolveServiceWindow({ joiningDate: '2026-11-11' }, 2026, 11);
  assert.deepEqual(
    { days: mid.serviceDays, exempt: mid.exemptDays, first: mid.firstServiceDay, last: mid.lastServiceDay },
    { days: 20, exempt: 10, first: 11, last: 30 }
  );

  const full = resolveServiceWindow({ joiningDate: '2020-04-01' }, 2026, 11);
  assert.equal(full.serviceDays, 30);
  assert.equal(full.exemptDays, 0);

  const empty = resolveServiceWindow({ joiningDate: '2026-12-01' }, 2026, 11);
  assert.equal(empty.serviceDays, 0);
  assert.equal(empty.exemptDays, 30);

  const ddmm = resolveServiceWindow({ joiningDate: '11-11-2026' }, 2026, 11);
  assert.equal(ddmm.serviceDays, 20, 'DD-MM-YYYY display dates must parse');
});

test('casual leave is capped by the monthly allowance within the annual balance', () => {
  assert.equal(
    resolveClQuota({ allowedCL: 12, allowedLeavesPerMonth: 3, priorApprovedClInYear: 0 }).effectiveCap,
    3
  );
  assert.equal(
    resolveClQuota({ allowedCL: 12, allowedLeavesPerMonth: 3, priorApprovedClInYear: 10 }).effectiveCap,
    2,
    'annual remaining balance must win when smaller than the monthly allowance'
  );
  assert.equal(
    resolveClQuota({ allowedCL: 1, allowedLeavesPerMonth: 3, carriedForwardLeaves: 0 }).effectiveCap,
    1,
    'monthly allowance must win when smaller than the annual balance'
  );
  assert.equal(
    resolveClQuota({
      allowedCL: 12,
      allowedLeavesPerMonth: 3,
      remainingCL: 1,
      priorApprovedClInYear: 0,
    }).effectiveCap,
    1,
    'explicit remainingCL is authoritative'
  );
  assert.equal(
    resolveClQuota({ allowedCL: 0, allowedLeavesPerMonth: 0 }).configured,
    false
  );
});

test('payable-day helper deducts half days once and caps at the service window', () => {
  const result = computePayableDays({ monthDays: 30, lwp: 2, breakDays: 1, halfDays: 2 });
  assert.equal(result.payableDays, 26);
  assert.equal(result.halfDayDeduction, 1);

  const capped = computePayableDays({ monthDays: 30, serviceDays: 10, lwp: 30, breakDays: 2, halfDays: 2 });
  assert.equal(capped.exemptedLwp, 20, 'exempt days absorb the first 20 LWP days');
  assert.equal(capped.payableDays, 0);
});

test('fingerprints are stable across key order and change with real inputs', () => {
  const first = buildCalcInputFingerprint({
    employeeId: 'EMP-1',
    month: 11,
    year: 2026,
    amount: 30000,
    totalDays: 30,
    lwp: 2,
    cl: 1,
    structure: { earnings: [{ name: 'HRA', value: 10 }], deductions: [] },
  });
  const reordered = buildCalcInputFingerprint({
    structure: { deductions: [], earnings: [{ value: 10, name: 'HRA' }] },
    cl: 1,
    lwp: 2,
    totalDays: 30,
    amount: 30000,
    year: 2026,
    month: 11,
    employeeId: 'EMP-1',
  });
  assert.equal(first, reordered);

  const changed = buildCalcInputFingerprint({
    employeeId: 'EMP-1',
    month: 11,
    year: 2026,
    amount: 30000,
    totalDays: 30,
    lwp: 3,
    cl: 1,
    structure: { earnings: [{ name: 'HRA', value: 10 }], deductions: [] },
  });
  assert.notEqual(first, changed);
});

test('incremental recalculation skips unchanged drafts and protects finalized payroll', () => {
  const fingerprint = buildCalcInputFingerprint({ employeeId: 'E1', amount: 1000, lwp: 0 });
  assert.equal(
    shouldRecalculatePayroll({ status: 'draft', calcInputFingerprint: fingerprint }, { fingerprint }).recalculate,
    false
  );
  assert.equal(
    shouldRecalculatePayroll({ status: 'draft', calcInputFingerprint: fingerprint }, { fingerprint: 'other' }).reason,
    'inputs-changed'
  );
  assert.equal(
    shouldRecalculatePayroll({ status: 'draft' }, { fingerprint }).reason,
    'missing-fingerprint'
  );
  assert.deepEqual(
    shouldRecalculatePayroll({ status: 'approved', calcInputFingerprint: 'x' }, { fingerprint: 'y' }),
    { recalculate: false, reason: 'protected' }
  );
});

test('attendance verification distinguishes verified, legacy, unverified and missing', () => {
  assert.equal(resolveAttendanceVerification({ attendanceVerificationStatus: 'verified', isLocked: true }), 'verified');
  assert.equal(resolveAttendanceVerification({ attendanceVerificationStatus: 'unverified', isLocked: true }), 'unverified');
  assert.equal(resolveAttendanceVerification({ attendanceSavedAt: '2026-11-01T00:00:00Z', isLocked: true }), 'legacy');
  assert.equal(resolveAttendanceVerification({ attendanceSavedAt: '2026-11-01T00:00:00Z', isLocked: false }), 'legacy');
  assert.equal(resolveAttendanceVerification({ totalDays: 30, isLocked: false }), 'legacy');
  assert.equal(resolveAttendanceVerification({}), 'legacy');
});

test('submission gate blocks explicit unverified/missing attendance and negative net, allows legacy drafts', () => {
  const unverified = evaluatePayrollSubmissionGate({
    salary: { attendanceVerificationStatus: 'unverified', attendanceSavedAt: '2026-11-01', isLocked: false, netSalary: 1000 },
  });
  assert.equal(unverified.allowed, false);
  assert.equal(unverified.verification, 'unverified');

  const missing = evaluatePayrollSubmissionGate({
    salary: { attendanceVerificationStatus: 'missing', netSalary: 1000 },
  });
  assert.equal(missing.allowed, false);
  assert.equal(missing.verification, 'missing');

  const legacy = evaluatePayrollSubmissionGate({
    salary: { attendanceSavedAt: '2026-11-01', isLocked: true, netSalary: 1000 },
    pendingLeave: true,
  });
  assert.equal(legacy.allowed, true);
  assert.equal(legacy.verification, 'legacy');
  assert.ok(legacy.flags.some((flag) => flag.includes('Legacy')));
  assert.ok(legacy.flags.some((flag) => flag.includes('Pending leave')));

  const negative = evaluatePayrollSubmissionGate({
    salary: { attendanceVerificationStatus: 'verified', isLocked: true, netSalary: -1 },
  });
  assert.equal(negative.allowed, false);
  assert.ok(negative.blockers.some((blocker) => blocker.includes('negative')));

  const duplicate = evaluatePayrollSubmissionGate({
    salary: { attendanceVerificationStatus: 'verified', isLocked: true, netSalary: 1000 },
    duplicateEmployeeSalary: true,
  });
  assert.equal(duplicate.allowed, false);
  assert.ok(duplicate.blockers.some((blocker) => blocker.includes('Duplicate')));
});
