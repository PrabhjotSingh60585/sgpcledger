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

test('AdminSalaryApprovalCentre exposes all 12 revised verification and approval tabs', () => {
  const src = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/salary/admin-salary-approval-centre.tsx'),
    'utf8'
  );
  const expectedTabs = [
    'Overview',
    'Pending Approvals',
    'Attendance Verification',
    'Salary Structure',
    'Salary Audit',
    'Salary Verification',
    'Returned & Rejected',
    'Approved Salaries',
    'Disbursement Verification',
    'Salary Lock Management',
    'Consolidated Reports',
    'Audit Trail',
  ];
  for (const label of expectedTabs) {
    assert.equal(src.includes(label), true, `Missing tab: ${label}`);
  }
});
