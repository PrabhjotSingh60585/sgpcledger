const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const ts = require('typescript');

console.log('🧪 Starting 20-Point Portal Security, Auditor Control & Approval Integration Test Suite...\n');

// Mock localStorage and window if not present
if (typeof global.window === 'undefined') {
  const store = new Map();
  global.window = {
    dispatchEvent: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  global.localStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
}

// Module resolver hook for TypeScript files
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target)) return target;
  }
  if (request.startsWith('.')) {
    const dir = parent ? path.dirname(parent.filename) : __dirname;
    const target = path.resolve(dir, request);
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
  }
  return origResolve.call(this, request, parent, isMain, options);
};

require.extensions['.ts'] = function (module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  module._compile(compiled, filename);
};
require.extensions['.tsx'] = require.extensions['.ts'];

// Imports from codebase
const {
  PORTAL_REGISTRY,
  APPROVAL_THRESHOLDS,
  resolvePortalId,
  requiresLargeAmountApproval,
} = require('@/lib/portal-registry');

const {
  normalizePortalRole,
  isRoleAllowedForPortal,
  getPortalLandingPath,
} = require('@/lib/portal-access');

const { CANONICAL_ROLES } = require('@/lib/workflow-role-matrix');
const { PermissionResolver } = require('@/lib/permission-resolver');
const { ApprovalWorkflowEngine } = require('@/lib/offline/approval/workflow-engine');

let passedTests = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     ${err.message}\n`);
    throw err;
  }
}

// -------------------------------------------------------------
// TEST SUITE: 20-Point Acceptance Verification
// -------------------------------------------------------------

// 1. All 9 canonical roles defined in portal registry
test('1. Portal Registry contains exactly all 9 canonical roles', () => {
  const canonicalIds = [
    'developer',
    'secretary_education',
    'assistant_director',
    'auditor',
    'head_office',
    'principal',
    'branch',
    'staff',
    'student',
  ];
  canonicalIds.forEach((id) => {
    assert.ok(PORTAL_REGISTRY[id], `Missing portal definition for: ${id}`);
    assert.strictEqual(PORTAL_REGISTRY[id].id, id);
  });
});

// 2. Developer has zero operational approval authority
test('2. Developer has canApproveOperational: false and cannot approve via PermissionResolver', () => {
  assert.strictEqual(PORTAL_REGISTRY.developer.capabilities.canApproveOperational, false);
  assert.strictEqual(PORTAL_REGISTRY.developer.capabilities.canApproveLargeAmounts, false);

  const devUser = { uid: 'dev-1', role: 'developer' };
  assert.strictEqual(PermissionResolver.can(devUser, 'salary', 'approve'), false);
  assert.strictEqual(PermissionResolver.can(devUser, 'advance', 'approve'), false);
  assert.strictEqual(PermissionResolver.can(devUser, 'accounts', 'approve'), false);
  assert.strictEqual(PermissionResolver.can(devUser, 'procurement', 'approve'), false);
});

// 3. Developer has zero accounting posting authority
test('3. Developer has canPostAccounting: false and cannot post via PermissionResolver', () => {
  assert.strictEqual(PORTAL_REGISTRY.developer.capabilities.canPostAccounting, false);
  const devUser = { uid: 'dev-1', role: 'developer' };
  assert.strictEqual(PermissionResolver.can(devUser, 'accounts', 'post'), false);
});

// 4. Developer has technical governance authority only
test('4. Developer retains system governance permissions while blocked from operational finance', () => {
  const devUser = { uid: 'dev-1', role: 'developer' };
  assert.strictEqual(PermissionResolver.can(devUser, 'system', 'read'), true);
  assert.strictEqual(PermissionResolver.can(devUser, 'system', 'write'), true);
});

// 5. Principal is normalized as a canonical role and routes to institutional branch desk
test('5. Principal role normalization and branch desk routing', () => {
  assert.strictEqual(normalizePortalRole('principal'), 'principal');
  assert.strictEqual(resolvePortalId('principal'), 'principal');
  assert.strictEqual(isRoleAllowedForPortal('branch', 'principal'), true);
  assert.strictEqual(PORTAL_REGISTRY.principal.homeRoute, '/dashboard/principal');
});

// 6. Secretary Education has executive sanction authority for >= ₹5,000
test('6. Secretary Education executive sanction capabilities', () => {
  assert.strictEqual(PORTAL_REGISTRY.secretary_education.capabilities.canApproveLargeAmounts, true);
  assert.strictEqual(PORTAL_REGISTRY.secretary_education.capabilities.canApproveOperational, true);
  assert.strictEqual(
    ApprovalWorkflowEngine.isRoleAuthorizedForStage('Pending_Secretary_Education', 'secretary_education'),
    true
  );
  assert.strictEqual(
    ApprovalWorkflowEngine.isRoleAuthorizedForStage('Pending_Secretary_Education', 'executive'),
    true
  );
});

// 7. Assistant Director has academic oversight only, no executive financial sanctions
test('7. Assistant Director blocked from executive financial sanctions', () => {
  assert.strictEqual(PORTAL_REGISTRY.assistant_director.capabilities.canApproveOperational, false);
  assert.strictEqual(PORTAL_REGISTRY.assistant_director.capabilities.canApproveLargeAmounts, false);
  assert.strictEqual(
    ApprovalWorkflowEngine.isRoleAuthorizedForStage('Pending_Secretary_Education', 'assistant_director'),
    false
  );
  const adUser = { uid: 'ad-1', role: 'assistant_director' };
  assert.strictEqual(PermissionResolver.can(adUser, 'salary', 'approve'), false);
  assert.strictEqual(PermissionResolver.can(adUser, 'accounts', 'approve'), false);
});

// 8. Head Office restricted through department scopes
test('8. Head Office has cross-branch inspection but distinct departmental permissions', () => {
  assert.strictEqual(PORTAL_REGISTRY.head_office.capabilities.canViewCrossbranchData, true);
  assert.strictEqual(PORTAL_REGISTRY.head_office.homeRoute, '/dashboard/head-office');
  assert.strictEqual(resolvePortalId('head_office'), 'head_office');
});

// 9. Boundary tests for ₹5,000 threshold
test('9. ₹5,000 Threshold Boundary Tests: 4999 (No), 4999.99 (No), 5000 (Yes), 5000.01 (Yes)', () => {
  assert.strictEqual(requiresLargeAmountApproval(4999), false);
  assert.strictEqual(requiresLargeAmountApproval(4999.99), false);
  assert.strictEqual(requiresLargeAmountApproval(5000), true);
  assert.strictEqual(requiresLargeAmountApproval(5000.01), true);
  assert.strictEqual(requiresLargeAmountApproval(25000), true);

  // Workflow engine required stages (threshold-governed procurement/expenditure path)
  const stagesUnder = ApprovalWorkflowEngine.getRequiredStages(4999.99, 'procurement');
  assert.ok(!stagesUnder.includes('Pending_Secretary_Education'));
  assert.strictEqual(ApprovalWorkflowEngine.getNextApprovalStage('Pending_Admin', 4999.99, 'procurement'), 'Approved');

  const stagesAtThreshold = ApprovalWorkflowEngine.getRequiredStages(5000, 'procurement');
  assert.ok(stagesAtThreshold.includes('Pending_Secretary_Education'));
  assert.strictEqual(ApprovalWorkflowEngine.getNextApprovalStage('Pending_Admin', 5000, 'procurement'), 'Pending_Secretary_Education');

  const stagesOver = ApprovalWorkflowEngine.getRequiredStages(5000.01, 'procurement');
  assert.ok(stagesOver.includes('Pending_Secretary_Education'));
  assert.strictEqual(ApprovalWorkflowEngine.getNextApprovalStage('Pending_Admin', 5000.01, 'procurement'), 'Pending_Secretary_Education');
});

// 10. Auditor canonical route is /dashboard/auditor
test('10. Auditor canonical route is /dashboard/auditor and portal landing path is correct', () => {
  assert.strictEqual(PORTAL_REGISTRY.auditor.homeRoute, '/dashboard/auditor');
  assert.strictEqual(getPortalLandingPath('admin'), '/dashboard/auditor');
  assert.strictEqual(getPortalLandingPath('auditor'), '/dashboard/auditor');
});

// 11. Strict default-deny: Unknown roles resolve to null
test('11. Strict default-deny: unknown roles resolve to null without defaulting to staff', () => {
  assert.strictEqual(resolvePortalId('unknown_rogue_role'), null);
  assert.strictEqual(resolvePortalId(''), null);
  assert.strictEqual(resolvePortalId(null), null);
});

// 12. ApprovalWorkflowEngine rejects Developer approval
test('12. ApprovalWorkflowEngine throws when Developer/SuperAdmin attempts approval', () => {
  const sampleRequest = {
    id: 'req-1',
    branchId: 'branch-101',
    entityType: 'expense',
    entityId: 'exp-1',
    amount: 1500,
    currentStage: 'Pending_Admin',
    version: 1,
    auditTrail: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  assert.throws(() => {
    ApprovalWorkflowEngine.transitionStage(
      sampleRequest,
      'approve',
      { uid: 'dev-uid', email: 'dev@sgpc.net', role: 'developer' }
    );
  }, /Developer \/ Super Admin has zero operational approval authority/);

  assert.throws(() => {
    ApprovalWorkflowEngine.transitionStage(
      sampleRequest,
      'approve',
      { uid: 'sa-uid', email: 'super@sgpc.net', role: 'superadmin' }
    );
  }, /Developer \/ Super Admin has zero operational approval authority/);
});

// 13. ApprovalWorkflowEngine rejects Assistant Director approval
test('13. ApprovalWorkflowEngine throws when Assistant Director attempts approval', () => {
  const sampleRequest = {
    id: 'req-2',
    branchId: 'branch-101',
    entityType: 'expense',
    entityId: 'exp-2',
    amount: 1500,
    currentStage: 'Pending_Admin',
    version: 1,
    auditTrail: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  assert.throws(() => {
    ApprovalWorkflowEngine.transitionStage(
      sampleRequest,
      'approve',
      { uid: 'ad-uid', email: 'ad@sgpc.net', role: 'assistant_director' }
    );
  }, /Assistant Director has academic oversight only/);
});

// 14. ApprovalWorkflowEngine prevents self-approval
test('14. ApprovalWorkflowEngine throws on self-approval attempt', () => {
  const sampleRequest = {
    id: 'req-3',
    branchId: 'branch-101',
    entityType: 'expense',
    entityId: 'exp-3',
    amount: 1500,
    currentStage: 'Pending_Admin',
    creatorUid: 'auditor-1',
    version: 1,
    auditTrail: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  assert.throws(() => {
    ApprovalWorkflowEngine.transitionStage(
      sampleRequest,
      'approve',
      { uid: 'auditor-1', email: 'auditor@sgpc.net', role: 'auditor' }
    );
  }, /Self-approval is strictly prohibited/);
});

// 15. Workflow Submissions API source integrity
test('15. Workflow Submissions API checks: enforces token verification, anti-spoofing, stage machine', () => {
  const apiFile = path.resolve(__dirname, '..', 'src/app/api/workflow-submissions/route.ts');
  assert.ok(fs.existsSync(apiFile), 'workflow-submissions route file must exist');
  const src = fs.readFileSync(apiFile, 'utf8');

  assert.ok(src.includes('getCallerContext'), 'Must use verified caller context');
  assert.ok(src.includes('requiresLargeAmountApproval'), 'Must use ₹5,000 threshold check');
  assert.ok(src.includes('Developer has zero operational approval authority'), 'Must reject Developer approval');
  assert.ok(src.includes('Self-approval is strictly prohibited'), 'Must reject self-approval');
  assert.ok(src.includes('Cross-branch review attempt is strictly forbidden'), 'Must enforce institutional branch scope');
  assert.ok(src.includes('pending_secretary'), 'Must support pending_secretary stage for >= 5000');
});

// 16. Firestore Security Rules role definitions & no hardcoded emails
test('16. Firestore rules: isPrincipal defined, Developer write blocked, zero hardcoded emails in role checks', () => {
  const rulesFile = path.resolve(__dirname, '..', 'firestore.rules');
  assert.ok(fs.existsSync(rulesFile), 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesFile, 'utf8');

  assert.ok(rules.includes('function isPrincipal()'), 'Must define function isPrincipal()');
  assert.ok(rules.includes('function isAssistantDirector()'), 'Must define function isAssistantDirector()');
  assert.ok(rules.includes('!isSuperAdmin()'), 'canUseOperationalWorkflow must exclude Super Admin / Developer');

  // Verify hardcoded personal email addresses removed from role logic
  assert.ok(!rules.includes("'prabhjotsinghmusic@gmail.com'"), 'prabhjotsinghmusic@gmail.com must not be hardcoded');
  assert.ok(!rules.includes("'iadesgpc@gmail.com'"), 'iadesgpc@gmail.com must not be hardcoded');
  assert.ok(!rules.includes("'babaajapalsingh@gmail.com'"), 'babaajapalsingh@gmail.com must not be hardcoded');
});

// 17. Multi-Branch Approvals Hub supports all 8 canonical stages
test('17. Multi-Branch Approvals Hub implements all 8 canonical stages', () => {
  const hubFile = path.resolve(__dirname, '..', 'src/components/dashboard/admin-multi-branch-approvals.tsx');
  assert.ok(fs.existsSync(hubFile), 'admin-multi-branch-approvals.tsx must exist');
  const src = fs.readFileSync(hubFile, 'utf8');

  assert.ok(src.includes('my_queue'), 'Must implement my_queue tab');
  assert.ok(src.includes('pending_institutions'), 'Must implement pending_institutions tab');
  assert.ok(src.includes('pending_secretary'), 'Must implement pending_secretary tab');
  assert.ok(src.includes('approved_unpaid'), 'Must implement approved_unpaid tab');
  assert.ok(src.includes('disbursement'), 'Must implement disbursement tab');
  assert.ok(src.includes('accounting'), 'Must implement accounting tab');
  assert.ok(src.includes('returned_rejected'), 'Must implement returned_rejected tab');
  assert.ok(src.includes('history'), 'Must implement history tab');
});

// 18. Auditor Control Centre features Data Health & Workflow Reconciliation
test('18. Auditor Control Centre features Institutional Data Health & Reconciliation Monitor', () => {
  const accFile = path.resolve(__dirname, '..', 'src/components/dashboard/auditor-control-centre-view.tsx');
  assert.ok(fs.existsSync(accFile), 'auditor-control-centre-view.tsx must exist');
  const src = fs.readFileSync(accFile, 'utf8');

  assert.ok(src.includes('branchHealthMetrics'), 'Must compute branchHealthMetrics');
  assert.ok(src.includes('Institutional Data Health & Workflow Reconciliation'), 'Must display Data Health header');
  assert.ok(src.includes('selectedBranchFilter') && src.includes("'ALL'"), 'Must default to ALL institutions view');
});

// 19. Dashboard Router redirects Auditor to canonical landing page
test('19. Dashboard page redirects Auditor canonical role to /dashboard/auditor', () => {
  const dashFile = path.resolve(__dirname, '..', 'src/app/dashboard/page.tsx');
  assert.ok(fs.existsSync(dashFile), 'dashboard/page.tsx must exist');
  const src = fs.readFileSync(dashFile, 'utf8');

  assert.ok(src.includes('/dashboard/auditor'), 'Must redirect to /dashboard/auditor');
  assert.ok(!src.includes("cleanEmail === 'iadesgpc@gmail.com'"), 'Must not have hardcoded iadesgpc email check');
});

// 20. Comprehensive role alias resolution
test('20. Comprehensive role alias mapping resolves legacy and modern variants', () => {
  assert.strictEqual(resolvePortalId('developer'), 'developer');
  assert.strictEqual(resolvePortalId('superadmin'), 'developer');
  assert.strictEqual(resolvePortalId('super_admin'), 'developer');
  assert.strictEqual(resolvePortalId('admin'), 'auditor');
  assert.strictEqual(resolvePortalId('auditor'), 'auditor');
  assert.strictEqual(resolvePortalId('internal_auditor'), 'auditor');
  assert.strictEqual(resolvePortalId('secretary_education'), 'secretary_education');
  assert.strictEqual(resolvePortalId('secretary-education'), 'secretary_education');
  assert.strictEqual(resolvePortalId('assistant_director'), 'assistant_director');
  assert.strictEqual(resolvePortalId('assistant-director'), 'assistant_director');
  assert.strictEqual(resolvePortalId('head_office'), 'head_office');
  assert.strictEqual(resolvePortalId('principal'), 'principal');
  assert.strictEqual(resolvePortalId('branch'), 'branch');
  assert.strictEqual(resolvePortalId('branch_manager'), 'branch');
  assert.strictEqual(resolvePortalId('staff'), 'staff');
  assert.strictEqual(resolvePortalId('teacher'), 'staff');
  assert.strictEqual(resolvePortalId('student'), 'student');
});

console.log(`\n🎉 ALL ${passedTests} OF 20 PORTAL SECURITY & AUDITOR CONTROL ACCEPTANCE TESTS PASSED!\n`);
