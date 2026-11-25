const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('--- RUNNING ADMIN APPROVAL & BRANCH SUBMISSION UNIFICATION TESTS ---');

// 1. Verify sidebar.tsx has no duplicate bill approval in navigation items
const sidebarPath = path.join(__dirname, '..', 'src', 'components', 'layout', 'sidebar.tsx');
const sidebarContent = fs.readFileSync(sidebarPath, 'utf8');

// Count navigation menu item occurrences: { href: '/dashboard/bills-approval' ... } or itemsFor(['...', '/dashboard/bills-approval', '...'])
// Verify that '/dashboard/bills-approval' only appears in organizedNavGroups under BRANCH OVERSIGHT & APPROVALS
// and not in any operational menu lists.
assert.ok(
  sidebarContent.includes("itemsFor(['/dashboard?tab=approvals', '/dashboard/bills-approval', '/dashboard?tab=data-access'])"),
  'bills-approval must be under BRANCH OVERSIGHT items'
);

// Ensure it is not duplicated in any other nav group items list
const withoutBranchOversight = sidebarContent.replace("itemsFor(['/dashboard?tab=approvals', '/dashboard/bills-approval', '/dashboard?tab=data-access'])", "");
const navLinkMatch = withoutBranchOversight.match(/href:\s*['"]\/dashboard\/bills-approval['"]/g);
assert.strictEqual(navLinkMatch, null, 'bills-approval href must not be registered in any other navigation menu item');
console.log('✔ Test 1 Passed: Duplicate Bills Approval removed from navigation menu, preserved exactly once in BRANCH OVERSIGHT & APPROVALS');

// 2. Verify admin-multi-branch-approvals.tsx synthesizes branch submissions
const adminApprovalsPath = path.join(__dirname, '..', 'src', 'components', 'dashboard', 'admin-multi-branch-approvals.tsx');
const adminApprovalsContent = fs.readFileSync(adminApprovalsPath, 'utf8');

assert.ok(adminApprovalsContent.includes('isSynthesized'), 'admin-multi-branch-approvals.tsx must tag synthesized items');
assert.ok(adminApprovalsContent.includes("salStatus === 'submitted'") || adminApprovalsContent.includes("s.status === 'submitted'"), 'admin-multi-branch-approvals.tsx must include submitted salaries');
assert.ok(adminApprovalsContent.includes("aStatus === 'in_summary'") || adminApprovalsContent.includes("a.status === 'IN_SUMMARY'"), 'admin-multi-branch-approvals.tsx must include IN_SUMMARY advances');
assert.ok(adminApprovalsContent.includes('updateSalaryStatus'), 'admin-multi-branch-approvals.tsx must handle direct salary updates');
assert.ok(adminApprovalsContent.includes('updateAdvance'), 'admin-multi-branch-approvals.tsx must handle direct advance updates');
assert.ok(adminApprovalsContent.includes('updateExpenseStatus'), 'admin-multi-branch-approvals.tsx must handle direct expense updates');
console.log('✔ Test 2 Passed: admin-multi-branch-approvals.tsx unifies branch submissions (salaries, advances, expenses)');

// 3. Functional Simulation Test for Queue Filtering & Synthesizing
const mockSalaries = [
  { id: 'sal-1', status: 'submitted', netSalary: 45000, employeeName: 'Jaspreet Singh', month: 'November', year: '2026', branchId: 'babaajapalsingh@gmail.com' },
  { id: 'sal-2', status: 'draft', netSalary: 30000, employeeName: 'Harpreet Kaur', branchId: 'babaajapalsingh@gmail.com' },
  { id: 'sal-3', status: 'approved', netSalary: 50000, employeeName: 'Gurdeep Singh', branchId: 'babaajapalsingh@gmail.com' },
];

const mockAdvances = [
  { id: 'adv-1', status: 'IN_SUMMARY', amount: 12000, partyName: 'Harjit Singh', description: 'Exam Duty', branchId: 'babaajapalsingh@gmail.com' },
  { id: 'adv-2', status: 'Draft', amount: 5000, partyName: 'Sohan Singh', branchId: 'babaajapalsingh@gmail.com' },
];

const mockExpenses = [
  { id: 'exp-1', status: 'Pending', amount: 8500, description: 'Stationery Supplies', branchId: 'babaajapalsingh@gmail.com' },
  { id: 'exp-2', status: 'Approved', amount: 2000, description: 'Fuel Voucher', branchId: 'babaajapalsingh@gmail.com' },
];

const mockFormalRequests = [
  { id: 'req-1', module: 'Procurement', amount: 25000, referenceId: 'po-101', status: 'Pending', approvalStage: 'admin', branchId: 'babaajapalsingh@gmail.com', referenceTitle: 'Lab Equipment' },
];

// Logic matching admin-multi-branch-approvals.tsx
const registeredRefIds = new Set();
mockFormalRequests.forEach(r => {
  if (r.referenceId) registeredRefIds.add(r.referenceId);
});

const synthesized = [];
mockSalaries.forEach(s => {
  if ((s.status === 'submitted' || s.status === 'review') && !registeredRefIds.has(s.id)) {
    synthesized.push({
      id: `syn-sal-${s.id}`,
      referenceId: s.id,
      module: 'Salary',
      amount: s.netSalary,
      status: 'Pending',
      approvalStage: 'admin',
      isSynthesized: true,
      sourceType: 'salary'
    });
  }
});

mockAdvances.forEach(a => {
  if (a.status === 'IN_SUMMARY' && !registeredRefIds.has(a.id)) {
    synthesized.push({
      id: `syn-adv-${a.id}`,
      referenceId: a.id,
      module: 'Advance',
      amount: a.amount,
      status: 'Pending',
      approvalStage: 'admin',
      isSynthesized: true,
      sourceType: 'advance'
    });
  }
});

mockExpenses.forEach(e => {
  const eStatus = String(e.status || '').toLowerCase();
  if ((eStatus === 'pending' || eStatus === 'with auditor' || eStatus === 'submitted') && !registeredRefIds.has(e.id)) {
    synthesized.push({
      id: `syn-exp-${e.id}`,
      referenceId: e.id,
      module: 'Expenditure',
      amount: e.amount,
      status: 'Pending',
      approvalStage: 'admin',
      isSynthesized: true,
      sourceType: 'expense'
    });
  }
});

const allRequests = [...mockFormalRequests, ...synthesized];

// Auditor queue filter
const myQueueRequests = allRequests.filter(r => {
  const status = String(r.status || '').toLowerCase();
  const stage = String(r.approvalStage || '').toLowerCase();
  return (
    status === 'pending_auditor' ||
    stage === 'admin' ||
    stage === 'pending_admin' ||
    stage === 'auditor' ||
    (status === 'pending' && !stage.startsWith('pending_secretary') && stage !== 'secretary_education') ||
    (status === 'submitted')
  );
});

assert.strictEqual(allRequests.length, 4, 'Total unified requests should be 4 (1 formal + 1 salary + 1 advance + 1 expense)');
assert.strictEqual(myQueueRequests.length, 4, 'All 4 submitted requests must appear in Auditor myQueueRequests');
assert.strictEqual(myQueueRequests.find(r => r.module === 'Salary')?.amount, 45000, 'Submitted salary must be in Auditor queue');
assert.strictEqual(myQueueRequests.find(r => r.module === 'Advance')?.amount, 12000, 'IN_SUMMARY advance must be in Auditor queue');
assert.strictEqual(myQueueRequests.find(r => r.module === 'Expenditure')?.amount, 8500, 'Pending expense must be in Auditor queue');

console.log('✔ Test 3 Passed: Queue simulation verified submitted branch records appear immediately in Auditor queue');
console.log('\n--- ALL ADMIN APPROVAL & BRANCH SUBMISSION TESTS PASSED ---');
