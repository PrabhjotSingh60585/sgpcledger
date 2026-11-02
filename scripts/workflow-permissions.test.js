const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

// Setup TypeScript compilation and '@/...' module resolution for tests
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    const target = path.resolve(__dirname, '..', 'src', request.slice(2));
    if (fs.existsSync(target + '.ts')) return target + '.ts';
    if (fs.existsSync(target + '.tsx')) return target + '.tsx';
    if (fs.existsSync(target + '.js')) return target + '.js';
    if (fs.existsSync(target)) return target;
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

function loadTypeScriptModule(relativePath) {
  return require(path.resolve(__dirname, '..', relativePath));
}

const {
  hasPermission,
  isFeatureAuthorized,
  isTeachingStaff,
} = loadTypeScriptModule('src/lib/permission-presets.ts');

const {
  checkGranularPermission,
} = loadTypeScriptModule('src/lib/granular-permissions.ts');

const {
  validateAccountingSourceEvent,
  canPostAccountingEvent,
} = loadTypeScriptModule('src/lib/accounting-integration.ts');

const {
  hasWorkflowPermission,
  isActionAllowedByApprovalPath,
} = loadTypeScriptModule('src/lib/workflow-role-matrix.ts');

// =============================================================================
// 1. Root Permission Engine: Hierarchy, Defaults & Default-Deny
// =============================================================================
test('1.1. Default-deny: Unassigned duties on standard user are denied', () => {
  assert.equal(hasPermission('canManageSalary', 'user'), false);
  assert.equal(hasPermission('canManageBills', 'staff'), false);
  assert.equal(hasPermission('canManageAdvances', 'student'), false);
  assert.equal(hasPermission('canManageStock', 'unknown_role'), false);
});

test('1.2. Self-service duties available to all authenticated employees', () => {
  assert.equal(hasPermission('canAccessSettings', 'user'), true);
  assert.equal(hasPermission('canAccessDashboard', 'staff'), true);
  assert.equal(hasPermission('canAccessHelp', 'employee'), true);
  assert.equal(hasPermission('canViewLeaveHistory', 'user'), true);
  assert.equal(hasPermission('canRequestStaffProfileUpdates', 'staff'), true);
});

test('1.3. Developer / Super Admin is governance-only with ZERO operational approval authority', () => {
  // Governance duties: permitted
  assert.equal(hasPermission('canAccessSettings', 'superadmin'), true);
  assert.equal(hasPermission('canAccessReports', 'super-admin'), true);
  // Operational approvals: strictly denied
  assert.equal(hasPermission('canManageSalaryApprovals', 'superadmin'), false);
  assert.equal(hasPermission('canApprovePurchaseOrders', 'super-admin'), false);
  assert.equal(hasPermission('canManageSalaryApprovals', 'super_admin'), false);
});

test('1.4. Central Admin and Auditor have operational review authority', () => {
  assert.equal(hasPermission('canManageSalary', 'admin'), true);
  assert.equal(hasPermission('canManageSalaryApprovals', 'admin'), true);
  assert.equal(hasPermission('canApprovePurchaseOrders', 'admin'), true);
  assert.equal(hasPermission('canManageBills', 'auditor'), true);
});

test('1.5. Branch manager has local desk operations but NEVER admin approvals', () => {
  assert.equal(hasPermission('canManageBills', 'branch'), true);
  assert.equal(hasPermission('canCreatePurchaseOrders', 'branch'), true);
  assert.equal(hasPermission('canManageSalary', 'branch_manager'), true);
  // Must NOT have admin-only approval duties
  assert.equal(hasPermission('canManageSalaryApprovals', 'branch'), false);
  assert.equal(hasPermission('canApprovePurchaseOrders', 'branch'), false);
  assert.equal(hasPermission('canManageSalaryApprovals', 'branch_manager'), false);
});

// =============================================================================
// 2. Assigned Duties & Explicit Overrides (Precedence & Escalation Prevention)
// =============================================================================
test('2.1. Explicit assignedDuties grant overrides role default for staff', () => {
  const staffDuties = { canManageSalary: true, canManageAdvances: true };
  assert.equal(hasPermission('canManageSalary', 'staff', staffDuties), true);
  assert.equal(hasPermission('canManageAdvances', 'staff', staffDuties), true);
  assert.equal(hasPermission('canManageBills', 'staff', staffDuties), false); // unassigned is denied
});

test('2.2. Explicit assignedDuties denial overrides Branch default', () => {
  const restrictedBranch = { canManageSalary: false, canManageStock: false };
  assert.equal(hasPermission('canManageSalary', 'branch', restrictedBranch), false);
  assert.equal(hasPermission('canManageStock', 'branch', restrictedBranch), false);
  assert.equal(hasPermission('canManageBills', 'branch', restrictedBranch), true); // unmentioned falls back to branch default
});

test('2.3. Explicit assignedDuties denial overrides Admin default', () => {
  const restrictedAdmin = { canManageSalary: false };
  assert.equal(hasPermission('canManageSalary', 'admin', restrictedAdmin), false);
  assert.equal(hasPermission('canManageBills', 'admin', restrictedAdmin), true);
});

test('2.4. Privilege escalation protection: Staff or Branch cannot grant themselves admin approvals', () => {
  const rogueStaffDuties = { canManageSalaryApprovals: true, canApprovePurchaseOrders: true };
  assert.equal(hasPermission('canManageSalaryApprovals', 'staff', rogueStaffDuties), false);
  assert.equal(hasPermission('canApprovePurchaseOrders', 'branch', rogueStaffDuties), false);
});

test('2.5. isFeatureAuthorized respects explicit duty revocations for Branch', () => {
  // Branch has salary revoked
  const noSalaryBranch = {
    canManageSalary: false,
    canManageSalaryConfig: false,
    canManageAttendance: false,
    canProcessSalary: false,
  };
  assert.equal(isFeatureAuthorized('salary', 'branch', noSalaryBranch), false);
  assert.equal(isFeatureAuthorized('advance', 'branch', noSalaryBranch), true);
});

// =============================================================================
// 3. Branch Isolation
// =============================================================================
test('3.1. canPostAccountingEvent enforces strict branch isolation for branch roles', () => {
  const branchUser = {
    uid: 'branch-mgr-1',
    role: 'branch',
    branchId: 'branch-amritsar',
    profile: { branchId: 'branch-amritsar' },
  };

  // Own branch: allowed
  assert.equal(canPostAccountingEvent(branchUser, 'branch-amritsar'), true);
  // Other branch: blocked
  assert.equal(canPostAccountingEvent(branchUser, 'branch-jalandhar'), false);
});

test('3.2. Central finance roles can post across branches', () => {
  const adminUser = { uid: 'admin-1', role: 'admin', profile: {} };
  assert.equal(canPostAccountingEvent(adminUser, 'branch-amritsar'), true);
  assert.equal(canPostAccountingEvent(adminUser, 'branch-jalandhar'), true);

  const secretaryUser = { uid: 'sec-1', role: 'secretary_education', profile: {} };
  assert.equal(canPostAccountingEvent(secretaryUser, 'branch-amritsar'), true);
});

test('3.3. Super Admin cannot post operational accounting entries', () => {
  const superAdmin = { uid: 'dev-1', role: 'superadmin', isSuperAdmin: true, profile: {} };
  assert.equal(canPostAccountingEvent(superAdmin, 'branch-amritsar'), false);
});

// =============================================================================
// 4. Approval Thresholds (₹5,000 baseline)
// =============================================================================
test('4.1. Bill at ₹4,999: Only Principal and Admin approvals required for posting', () => {
  const underThresholdEvent = {
    sourceModule: 'bill_payment',
    sourceRecordId: 'bill-4999',
    branchId: 'branch-1',
    accountingDate: '2026-10-28',
    amount: 4999,
    status: 'approved',
    completedApprovals: ['principal', 'admin'],
    lines: [
      { accountId: 'vendor-payable', debit: 4999, credit: 0 },
      { accountId: 'bank-account', debit: 0, credit: 4999 },
    ],
  };

  const validation = validateAccountingSourceEvent(underThresholdEvent);
  assert.equal(validation.ok, true);
});

test('4.2. Bill below ₹5,000: Completes at Admin without Secretary Education', () => {
  const underThresholdEvent = {
    sourceModule: 'bill_payment',
    sourceRecordId: 'bill-4999',
    branchId: 'branch-1',
    accountingDate: '2026-10-28',
    amount: 4999,
    status: 'approved',
    completedApprovals: ['principal', 'admin'],
    lines: [
      { accountId: 'vendor-payable', debit: 4999, credit: 0 },
      { accountId: 'bank-account', debit: 0, credit: 4999 },
    ],
  };

  const validation = validateAccountingSourceEvent(underThresholdEvent);
  assert.equal(validation.ok, true);
});

test('4.3. Bill at ₹5,001: BLOCKED if Secretary Education approval is missing', () => {
  const overThresholdMissingSec = {
    sourceModule: 'bill_payment',
    sourceRecordId: 'bill-5001',
    branchId: 'branch-1',
    accountingDate: '2026-10-28',
    amount: 5001,
    status: 'approved',
    completedApprovals: ['principal', 'admin'], // missing secretary_education
    lines: [
      { accountId: 'vendor-payable', debit: 5001, credit: 0 },
      { accountId: 'bank-account', debit: 0, credit: 5001 },
    ],
  };

  const validation = validateAccountingSourceEvent(overThresholdMissingSec);
  assert.equal(validation.ok, false);
  assert.match(validation.error, /Bill (at or )?above ₹5,000 is missing required approvals: secretary_education/i);
});

test('4.4. Bill at ₹5,001: SUCCEEDS when Principal, Admin, and Secretary Education have approved', () => {
  const overThresholdComplete = {
    sourceModule: 'bill_payment',
    sourceRecordId: 'bill-5001-ok',
    branchId: 'branch-1',
    accountingDate: '2026-10-28',
    amount: 5001,
    status: 'approved',
    completedApprovals: ['principal', 'admin', 'secretary_education'],
    lines: [
      { accountId: 'vendor-payable', debit: 5001, credit: 0 },
      { accountId: 'bank-account', debit: 0, credit: 5001 },
    ],
  };

  const validation = validateAccountingSourceEvent(overThresholdComplete);
  assert.equal(validation.ok, true);
});

// =============================================================================
// 5. Workflow State Machine & Routing Logic
// =============================================================================
test('5.1. Workflow state machine simulates Principal -> Admin -> Secretary Education chain', () => {
  function simulateWorkflowTransition(req, actor, action) {
    if (req.requestedBy === actor.uid) {
      throw new Error('Self-approval is strictly prohibited');
    }
    if (actor.role === 'superadmin' || actor.isSuperAdmin) {
      throw new Error('Super Admin has no operational approval authority');
    }

    const stage = req.approvalStage;
    if (stage === 'principal') {
      if (actor.role !== 'principal') throw new Error('Awaiting Principal');
      if (actor.branchId !== req.branchId) throw new Error('Branch isolation violation');
      if (action === 'Approved') {
        return { ...req, approvalStage: 'admin', status: 'Pending' };
      }
      if (action === 'Sent Back') {
        return { ...req, approvalStage: 'principal', status: 'Sent Back' };
      }
      if (action === 'Rejected') {
        return { ...req, approvalStage: 'rejected', status: 'Rejected' };
      }
    }

    if (stage === 'admin') {
      if (actor.role !== 'admin' && actor.role !== 'auditor') throw new Error('Awaiting Admin');
      if (action === 'Approved') {
        const completesAtAdmin = Number(req.amount) <= 5000;
        return {
          ...req,
          approvalStage: completesAtAdmin ? 'complete' : 'secretary_education',
          status: completesAtAdmin ? 'Approved' : 'Pending',
        };
      }
      if (action === 'Sent Back') {
        return { ...req, approvalStage: 'principal', status: 'Sent Back' };
      }
      if (action === 'Rejected') {
        return { ...req, approvalStage: 'rejected', status: 'Rejected' };
      }
    }

    if (stage === 'secretary_education') {
      if (actor.role !== 'executive' && actor.role !== 'secretary_education') throw new Error('Awaiting Secretary Education');
      if (action === 'Approved') {
        return { ...req, approvalStage: 'complete', status: 'Approved' };
      }
      if (action === 'Sent Back') {
        return { ...req, approvalStage: 'admin', status: 'Sent Back' };
      }
      if (action === 'Rejected') {
        return { ...req, approvalStage: 'rejected', status: 'Rejected' };
      }
    }

    throw new Error('Invalid stage');
  }

  // Initial bill of ₹8,000 created by staff
  const initialBill = {
    id: 'req-1',
    branchId: 'branch-a',
    requestedBy: 'staff-user-1',
    amount: 8000,
    approvalStage: 'principal',
    status: 'Pending',
  };

  // 1. Self-approval blocked
  assert.throws(() => {
    simulateWorkflowTransition(initialBill, { uid: 'staff-user-1', role: 'principal', branchId: 'branch-a' }, 'Approved');
  }, /Self-approval is strictly prohibited/);

  // 2. Cross-branch principal blocked
  assert.throws(() => {
    simulateWorkflowTransition(initialBill, { uid: 'principal-b', role: 'principal', branchId: 'branch-b' }, 'Approved');
  }, /Branch isolation violation/);

  // 3. Super Admin blocked
  assert.throws(() => {
    simulateWorkflowTransition(initialBill, { uid: 'dev-1', role: 'superadmin', isSuperAdmin: true }, 'Approved');
  }, /Super Admin has no operational approval authority/);

  // 4. Principal of branch A approves -> moves to Admin
  const afterPrincipal = simulateWorkflowTransition(
    initialBill,
    { uid: 'principal-a', role: 'principal', branchId: 'branch-a' },
    'Approved'
  );
  assert.equal(afterPrincipal.approvalStage, 'admin');
  assert.equal(afterPrincipal.status, 'Pending');

  // 5. Admin approves bill of ₹8,000 -> advances to Secretary Education
  const afterAdmin = simulateWorkflowTransition(
    afterPrincipal,
    { uid: 'admin-1', role: 'admin' },
    'Approved'
  );
  assert.equal(afterAdmin.approvalStage, 'secretary_education');
  assert.equal(afterAdmin.status, 'Pending');

  // 6. Secretary Education returns for correction -> returns to Admin stage with status Sent Back
  const returnedBySec = simulateWorkflowTransition(
    afterAdmin,
    { uid: 'sec-1', role: 'secretary_education' },
    'Sent Back'
  );
  assert.equal(returnedBySec.approvalStage, 'admin');
  assert.equal(returnedBySec.status, 'Sent Back');

  // 7. Secretary Education approves -> completed
  const finalApproved = simulateWorkflowTransition(
    afterAdmin,
    { uid: 'sec-1', role: 'secretary_education' },
    'Approved'
  );
  assert.equal(finalApproved.approvalStage, 'complete');
  assert.equal(finalApproved.status, 'Approved');
});

// =============================================================================
// 6. Granular Permissions and Branch Ceilings
// =============================================================================
test('6.1. checkGranularPermission enforces Admin Branch Boundary ceiling', () => {
  // Admin boundary where 'procurement' has write revoked for branch
  const boundaryCeiling = {
    procurement: {
      expenses: { read: true, write: false, edit: false },
      purchase_orders: { read: true, write: false, edit: false },
    },
  };

  const branchUserPerm = checkGranularPermission({
    moduleId: 'procurement',
    subModuleId: 'purchase_orders',
    action: 'write',
    userRole: 'branch',
    branchBoundaries: boundaryCeiling,
  });

  assert.equal(branchUserPerm, false); // Blocked by Admin ceiling
});

test('6.2. checkGranularPermission blocks Super Admin from approving', () => {
  const superAdminApproval = checkGranularPermission({
    moduleId: 'salary',
    subModuleId: 'ledger',
    action: 'approve',
    userRole: 'superadmin',
  });
  assert.equal(superAdminApproval, false);
});

// =============================================================================
// 7. Separation of Duties in workflow-role-matrix
// =============================================================================
test('7.1. hasWorkflowPermission excludes Super Admin from operational actions', () => {
  assert.equal(hasWorkflowPermission(null, 'purchases', 'approve', 'superadmin'), false);
  assert.equal(hasWorkflowPermission(null, 'salary', 'approve', 'super-admin'), false);
});

test('7.2. isActionAllowedByApprovalPath excludes Super Admin from approving or finalizing', () => {
  assert.equal(isActionAllowedByApprovalPath(undefined, 'approve', 'superadmin'), false);
  assert.equal(isActionAllowedByApprovalPath(undefined, 'finalize', 'super-admin'), false);
});

// =============================================================================
// 8. Financial Accounting Integrity: Period Locking
// =============================================================================
test('8.1. Postings to locked accounting period are blocked without authorized adjustment reason', () => {
  const lockedPeriod = {
    id: 'fy-2026-q1',
    branchId: 'branch-1',
    name: 'Q1 Locked Period',
    startDate: '2026-04-01',
    endDate: '2026-06-30',
    isLocked: true,
  };

  const lockedEvent = {
    sourceModule: 'bill_payment',
    sourceRecordId: 'bill-locked',
    branchId: 'branch-1',
    accountingDate: '2026-05-15',
    amount: 1000,
    status: 'approved',
    completedApprovals: ['principal', 'admin'],
    lines: [
      { accountId: 'expense', debit: 1000, credit: 0 },
      { accountId: 'bank', debit: 0, credit: 1000 },
    ],
  };

  // Attempt normal post to locked period
  const blocked = validateAccountingSourceEvent(lockedEvent, { lockedPeriods: [lockedPeriod] });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /locked/i);

  // Attempt correction with explicit audit reason
  const adjustmentEvent = {
    ...lockedEvent,
    isAdjustment: true,
    auditReason: 'Auditor correction for uncleared cheque #1042',
  };
  const allowedAdjustment = validateAccountingSourceEvent(adjustmentEvent, { lockedPeriods: [lockedPeriod] });
  assert.equal(allowedAdjustment.ok, true);
});
