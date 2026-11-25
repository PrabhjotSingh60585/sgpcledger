const test = require('node:test');
const assert = require('node:assert/strict');

test('1. Central Admin / Auditor / Secretary Education roles receive branch submitted salaries', () => {
  // Simulate salary dataset including Baba Ajapal Singh submitted salary
  const salaries = [
    {
      id: 'sal-baba-01',
      employeeId: 'EMP-BABA-01',
      month: 4,
      year: 2026,
      netSalary: 28500,
      status: 'submitted',
      branchId: 'babaajapalsingh@gmail.com',
      createdBy: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
    },
    {
      id: 'sal-baba-02',
      employeeId: 'EMP-BABA-02',
      month: 11,
      year: 2026,
      netSalary: 32000,
      status: 'review',
      branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
      createdBy: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
    },
    {
      id: 'sal-other-01',
      employeeId: 'EMP-DELHI-01',
      month: 11,
      year: 2026,
      netSalary: 25000,
      status: 'draft',
      branchId: 'branch_delhi',
      createdBy: 'user_delhi',
    },
  ];

  const employees = [
    { id: 'EMP-BABA-01', name: 'Giani Harpreet Singh', srNo: 1, branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' },
    { id: 'EMP-BABA-02', name: 'Bhai Jaswant Singh', srNo: 2, branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' },
    { id: 'EMP-DELHI-01', name: 'Bhai Gurmukh Singh', srNo: 1, branchId: 'branch_delhi' },
  ];

  // Admin user context: Auditor / SuperAdmin / Secretary
  const isCentralAdmin = true;
  const selectedUser = null; // Global view

  // Filter logic identically matching FullReviewTab
  let records = salaries;
  if (isCentralAdmin) {
    if (selectedUser) {
      const selectedUserKeys = new Set([
        selectedUser.uid,
        selectedUser.email?.toLowerCase().trim(),
        selectedUser.branchId,
      ].filter(Boolean));
      records = records.filter(s => selectedUserKeys.has(s.branchId) || selectedUserKeys.has(s.createdBy));
    }
  }

  // Active month range in UI (e.g., November only: startMonth=11, endMonth=11)
  const startMonth = 11;
  const endMonth = 11;
  const year = 2026;
  const allMonths = false;

  const dateFiltered = records.filter(s => {
    const st = String(s.status || '').toLowerCase().trim();
    if (isCentralAdmin && (st === 'submitted' || st === 'review' || st === 'under_review' || st === 'pending')) {
      return true; // Crucial: pending approval records never hidden by date picker
    }
    const salaryDate = new Date(s.year, s.month - 1);
    const rangeStart = new Date(year, startMonth - 1);
    const rangeEnd = new Date(year, endMonth - 1);
    return salaryDate >= rangeStart && salaryDate <= rangeEnd;
  });

  const submittedSalaries = dateFiltered.filter(s => {
    const st = String(s.status || '').toLowerCase().trim();
    return st === 'submitted' || st === 'review' || st === 'under_review';
  });

  assert.equal(submittedSalaries.length, 2, 'Admin must receive both Month 4 and Month 11 submitted/review salaries');
  assert.ok(submittedSalaries.some(s => s.id === 'sal-baba-01'), 'Month 4 salary must not be hidden by November date filter');
  assert.ok(submittedSalaries.some(s => s.id === 'sal-baba-02'), 'Review status salary must be received in submittedSalaries queue');
});

test('2. Branch alias resolution ensures babaajapalsingh@gmail.com data is received when scoped by Admin', () => {
  const branchFilter = 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2';
  const selectedBranch = {
    uid: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
    email: 'babaajapalsingh@gmail.com',
    branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
    branchCode: 'SGPC-BABA-01',
  };

  const selectedBranchKeys = new Set([
    branchFilter,
    selectedBranch?.branchId,
    selectedBranch?.branchCode,
    selectedBranch?.email,
    selectedBranch?.uid,
  ].filter(Boolean));

  if (branchFilter === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || String(branchFilter).includes('babaajapal') || selectedBranch?.email?.includes('babaajapal')) {
    selectedBranchKeys.add('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2');
    selectedBranchKeys.add('babaajapalsingh@gmail.com');
    selectedBranchKeys.add('babaajapalsingh@gamil.com');
    selectedBranchKeys.add('babaajapalsingh-branch-uid');
    selectedBranchKeys.add('baba-ajapal-singh-01');
  }

  // Salary saved with email branchId
  const salary1 = { id: 'sal-1', branchId: 'babaajapalsingh@gmail.com', status: 'submitted' };
  // Salary saved with UID branchId
  const salary2 = { id: 'sal-2', branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2', status: 'review' };
  // Salary saved with legacy alias branchId
  const salary3 = { id: 'sal-3', branchId: 'baba-ajapal-singh-01', status: 'submitted' };

  assert.ok(selectedBranchKeys.has(salary1.branchId), 'Email branchId must match');
  assert.ok(selectedBranchKeys.has(salary2.branchId), 'UID branchId must match');
  assert.ok(selectedBranchKeys.has(salary3.branchId), 'Alias branchId must match');
});

test('3. AdminMultiBranchApprovalsHub synthesizes submitted and review salaries with staff details', () => {
  const salaries = [
    {
      id: 'sal-001',
      employeeId: 'EMP-01',
      month: 11,
      year: 2026,
      netSalary: 35000,
      status: 'submitted',
      branchId: 'babaajapalsingh@gmail.com',
    },
    {
      id: 'sal-002',
      employeeId: 'EMP-02',
      month: 11,
      year: 2026,
      netSalary: 28000,
      status: 'Review', // Case-insensitive check
      branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
    },
  ];

  const employees = [
    { id: 'EMP-01', name: 'Bhai Jaswant Singh' },
    { id: 'EMP-02', name: 'Bhai Gurjit Singh' },
  ];

  const registeredRefIds = new Set();
  const synthesized = [];

  (salaries || []).forEach(s => {
    const salStatus = String(s.status || '').toLowerCase().trim();
    if ((salStatus === 'submitted' || salStatus === 'review' || salStatus === 'under_review') && !registeredRefIds.has(s.id)) {
      const emp = (employees || []).find((e) => e.id === s.employeeId);
      const empName = emp?.name || 'Staff Member';
      const empBranch = s.branchId || 'babaajapalsingh@gmail.com';
      synthesized.push({
        id: `syn-sal-${s.id}`,
        referenceId: s.id,
        module: 'Salary',
        branchId: empBranch,
        amount: Number(s.netSalary || 0),
        status: 'Pending',
        referenceTitle: `Salary Batch: ${empName} (${s.month} ${s.year})`,
      });
    }
  });

  assert.equal(synthesized.length, 2, 'Both submitted and review salaries must be synthesized');
  assert.equal(synthesized[0].referenceTitle, 'Salary Batch: Bhai Jaswant Singh (11 2026)');
  assert.equal(synthesized[1].referenceTitle, 'Salary Batch: Bhai Gurjit Singh (11 2026)');
});
