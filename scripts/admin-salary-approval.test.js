const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Admin Portal renames Salary Desk to Salary Approval while Branch Portal retains Salary Desk', () => {
  const adminNav = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/dashboard/admin-institutional-control-centre.tsx'),
    'utf8'
  );
  assert.equal(adminNav.includes("title: 'Salary Approval'"), true);
  assert.equal(adminNav.includes("title: 'Salary Desk'"), false);

  const salaryPage = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/dashboard/salary/page.tsx'),
    'utf8'
  );
  assert.equal(salaryPage.includes('AdminSalaryApprovalCentre'), true);
});

const { getAdminSlide } = require('../src/lib/admin-slides.ts');
const { resolveSalaryTab, inPayrollYear, knownTotal } = require('../src/lib/admin-salary-navigation.ts');

test('Salary Approval has one panel per ordered registry destination', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '..', 'src/components/salary/admin-salary-approval-centre.tsx'), 'utf8');
  const tabs = getAdminSlide('/dashboard/salary').tabs;
  const keys = tabs.map(t => new URL(t.href, 'https://ledger.invalid').searchParams.get('tab'));
  assert.deepEqual(keys, ['overview', 'drafts', 'audit', 'review', 'disbursement', 'revisions_claims', 'reports']);
  assert.deepEqual(Array.from(src.matchAll(/<TabsContent value="([^"]+)"/g), match => match[1]), keys);
  for (const key of keys) assert.equal(resolveSalaryTab(key, keys), key);
  assert.equal(resolveSalaryTab('salary-verification', keys), 'review');
  assert.equal(resolveSalaryTab('returned-rejected', keys), 'drafts');
  assert.equal(resolveSalaryTab('lock-management', keys), 'review');
  assert.equal(resolveSalaryTab('setup', keys), 'overview');
  assert.equal(resolveSalaryTab('constructor', keys), 'overview');
});

test('Salary scope respects the April boundary and missing amounts', () => {
  assert.equal(inPayrollYear(3, 2026, '2026-2027'), false);
  assert.equal(inPayrollYear(4, 2026, '2026-2027'), true);
  assert.equal(inPayrollYear(3, 2027, '2026-2027'), true);
  assert.equal(inPayrollYear(4, 2027, '2026-2027'), false);
  assert.equal(inPayrollYear(13, 2026, '2026-2027'), false);
  assert.equal(knownTotal([]), null);
  assert.equal(knownTotal([100, undefined]), null);
  assert.equal(knownTotal([0]), 0);
  assert.equal(knownTotal([100, 50]), 150);
});

test('Auditor attendance review separates branch editing from scoped inspection', () => {
  const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
  const page = read('src/app/dashboard/attendance/page.tsx');
  assert.match(page, /resolvePortalId[^(]*\([^)]*\) === 'auditor'[\s\S]*?<AdminAttendanceReview/);
  assert.match(page, /<AttendanceTab/);
  const review = read('src/components/salary/admin-attendance-review.tsx');
  assert.match(review, /biometricData\.branchId !== currentBranchId/);
  assert.match(review, /isDateInSelectedFinancialYear\(r\.date\)/);
  assert.doesNotMatch(review, /saveBiometricData|updateDoc|setDoc|saveAttendance|onTimeCorrectionChange/);
  assert.doesNotMatch(read('src/components/salary/admin-salary-approval-centre.tsx'), /DetailedAttendanceReport/);
});
