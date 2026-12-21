import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeStudentGender,
  isStudentActive,
  parseReportDate,
  buildBoysGirlsStrengthReport,
  buildAdmissionEnrollmentReport,
  buildCategoryStrengthReport,
} from '../src/lib/academic-enrollment-reports.ts';

const sampleStudents = [
  { id: '1', branchId: 'B1', className: 'Class 7', section: 'A', gender: 'Male', status: 'active', socialCategory: 'General', admissionDate: '2026-04-10', concession: true },
  { id: '2', branchId: 'B1', className: 'Class 7', section: 'A', gender: 'Female', status: 'active', socialCategory: 'SC', admissionDate: '2026-04-12' },
  { id: '3', branchId: 'B1', className: 'Class 7', section: 'A', gender: 'Girl', status: 'active', socialCategory: 'OBC', admissionDate: '2026-05-03' },
  { id: '4', branchId: 'B1', className: 'Class 7', section: 'A', gender: '', status: 'active', socialCategory: 'EWS', admissionDate: '2026-05-05' },
  { id: '5', branchId: 'B1', className: 'Class 7', section: 'A', gender: 'Boy', status: 'withdrawn', tcDate: '2026-06-01', socialCategory: 'General' },
  { id: '6', branchId: 'B2', className: 'Class 8', section: 'B', gender: 'F', status: 'active', socialCategory: 'ST', admissionDate: '2026-04-20' },
];

test('normalizeStudentGender never guesses unspecified gender', () => {
  assert.equal(normalizeStudentGender('Male'), 'boys');
  assert.equal(normalizeStudentGender('boy'), 'boys');
  assert.equal(normalizeStudentGender('F'), 'girls');
  assert.equal(normalizeStudentGender('Girls'), 'girls');
  assert.equal(normalizeStudentGender(''), 'unspecified');
  assert.equal(normalizeStudentGender(undefined), 'unspecified');
});

test('Boys & Girls strength separates active vs inactive and respects branch isolation', () => {
  const b1 = buildBoysGirlsStrengthReport(sampleStudents, { branchId: 'B1' });
  assert.equal(b1.totals.boys, 1);
  assert.equal(b1.totals.girls, 2);
  assert.equal(b1.totals.unspecified, 1);
  assert.equal(b1.totals.total, 4);
  assert.equal(b1.totals.girlsPercent, 50);
  assert.equal(b1.totals.inactiveBoys, 1);
  assert.equal(b1.totals.inactiveTotal, 1);
});

test('Admission & Enrollment report tracks monthly admissions, withdrawals, and net growth', () => {
  const res = buildAdmissionEnrollmentReport(sampleStudents, { branchId: 'B1' });
  assert.equal(res.totalRecords, 5);
  assert.equal(res.activeCount, 4);
  assert.equal(res.inactiveCount, 1);
  assert.equal(res.newAdmissionsCount, 4);
  assert.equal(res.withdrawalsCount, 1);
  assert.equal(res.netGrowth, 3);
  assert.equal(res.monthly.find((m) => m.monthKey === '2026-04')?.admissions, 2);
  assert.equal(res.monthly.find((m) => m.monthKey === '2026-06')?.withdrawals, 1);
});

test('Category breakdown and date parsing work safely', () => {
  assert.equal(isStudentActive({ status: 'active', tcDate: '2026-06-01' }), false);
  assert.ok(parseReportDate('15/08/2026') instanceof Date);
  assert.ok(parseReportDate({ seconds: 1700000000 }) instanceof Date);

  const cats = buildCategoryStrengthReport(sampleStudents, { branchId: 'B1', statusScope: 'active' });
  assert.equal(cats.length, 1);
  assert.equal(cats[0].general, 1);
  assert.equal(cats[0].sc, 1);
  assert.equal(cats[0].obc, 1);
  assert.equal(cats[0].ews, 1);
  assert.equal(cats[0].concessionCount, 1);
});
