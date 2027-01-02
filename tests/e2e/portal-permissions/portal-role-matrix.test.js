const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../portal-workflows/ts-loader');
const { DEMO_USERS, DEMO_INSTITUTIONS } = require('../../fixtures/demo-users/demo-users');

const portalRegistry = loadTs('src/lib/portal-registry.ts');
const workflowEngine = loadTs('src/lib/canonical-workflow-engine.ts');

test('All canonical roles and legacy aliases resolve correctly with strict default-deny', () => {
  assert.equal(portalRegistry.resolvePortalId('superadmin'), 'developer');
  assert.equal(portalRegistry.resolvePortalId('executive'), 'secretary_education');
  assert.equal(portalRegistry.resolvePortalId('executive', 'assistant_director'), 'assistant_director');
  assert.equal(portalRegistry.resolvePortalId('admin'), 'auditor');
  assert.equal(portalRegistry.resolvePortalId('branch_manager'), 'branch');
  assert.equal(portalRegistry.resolvePortalId('teacher'), 'staff');
  assert.equal(portalRegistry.resolvePortalId('parent'), 'student');
  assert.equal(portalRegistry.resolvePortalId('unknown_hacker_role'), null);
  assert.equal(portalRegistry.resolvePortalId(null), null);
});

test('On-behalf workflow guard blocks Developer, Staff, and Cross-Branch callers', () => {
  const denyDev = workflowEngine.validateWorkflowOnBehalfScope({
    callerUid: DEMO_USERS.developer.uid,
    targetStaffUid: DEMO_USERS.staff_a.uid,
    callerCanonicalRole: 'developer',
    callerBranchId: DEMO_INSTITUTIONS.A.branchId,
    targetStaffBranchId: DEMO_INSTITUTIONS.A.branchId,
    callerIsBranch: false,
    callerIsPrincipal: false,
    callerIsAdmin: false,
    callerIsDeveloper: true,
  });
  assert.equal(denyDev.allowed, false);

  const denyStaff = workflowEngine.validateWorkflowOnBehalfScope({
    callerUid: DEMO_USERS.student_a.uid,
    targetStaffUid: DEMO_USERS.staff_a.uid,
    callerCanonicalRole: 'student',
    callerBranchId: DEMO_INSTITUTIONS.A.branchId,
    targetStaffBranchId: DEMO_INSTITUTIONS.A.branchId,
    callerIsBranch: false,
    callerIsPrincipal: false,
    callerIsAdmin: false,
    callerIsDeveloper: false,
  });
  assert.equal(denyStaff.allowed, false);

  const denyCrossBranch = workflowEngine.validateWorkflowOnBehalfScope({
    callerUid: DEMO_USERS.branch_b.uid,
    targetStaffUid: DEMO_USERS.staff_a.uid,
    callerCanonicalRole: 'branch',
    callerBranchId: DEMO_INSTITUTIONS.B.branchId,
    targetStaffBranchId: DEMO_INSTITUTIONS.A.branchId,
    callerIsBranch: true,
    callerIsPrincipal: false,
    callerIsAdmin: false,
    callerIsDeveloper: false,
  });
  assert.equal(denyCrossBranch.allowed, false);

  const allowSameBranch = workflowEngine.validateWorkflowOnBehalfScope({
    callerUid: DEMO_USERS.branch_a.uid,
    targetStaffUid: DEMO_USERS.staff_a.uid,
    callerCanonicalRole: 'branch',
    callerBranchId: DEMO_INSTITUTIONS.A.branchId,
    targetStaffBranchId: DEMO_INSTITUTIONS.A.branchId,
    callerIsBranch: true,
    callerIsPrincipal: false,
    callerIsAdmin: false,
    callerIsDeveloper: false,
  });
  assert.equal(allowSameBranch.allowed, true);
});
