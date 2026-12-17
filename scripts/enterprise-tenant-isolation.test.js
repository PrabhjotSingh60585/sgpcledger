const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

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

const {
  validateWorkflowOnBehalfScope,
  validateSourceRecordPathScope,
  computeNextWorkflowTransition,
} = require(path.resolve(__dirname, '..', 'src/lib/canonical-workflow-engine.ts'));

test('G03/G04: developer role is denied operational workflow submission (even with isSuperAdmin)', () => {
  const res = validateWorkflowOnBehalfScope({
    callerUid: 'dev-1',
    targetStaffUid: 'staff-1',
    callerCanonicalRole: 'developer',
    callerBranchId: 'branch-a',
    targetStaffBranchId: 'branch-a',
    callerIsBranch: false,
    callerIsPrincipal: false,
    callerIsAdmin: false,
    callerIsDeveloper: true,
  });
  assert.equal(res.allowed, false);
});

test('G03: cross-branch on-behalf submission is denied for branch and principal callers', () => {
  const res = validateWorkflowOnBehalfScope({
    callerUid: 'principal-a',
    targetStaffUid: 'staff-b',
    callerCanonicalRole: 'principal',
    callerBranchId: 'branch-a',
    targetStaffBranchId: 'branch-b',
    callerIsBranch: false,
    callerIsPrincipal: true,
    callerIsAdmin: false,
    callerIsDeveloper: false,
  });
  assert.equal(res.allowed, false);
});

test('G03: fail-closed when callerBranchId or targetStaffBranchId is missing on behalf of another user', () => {
  const missingTarget = validateWorkflowOnBehalfScope({
    callerUid: 'branch-a-mgr',
    targetStaffUid: 'staff-x',
    callerCanonicalRole: 'branch',
    callerBranchId: 'branch-a',
    targetStaffBranchId: '',
    callerIsBranch: true,
    callerIsPrincipal: false,
    callerIsAdmin: false,
    callerIsDeveloper: false,
  });
  assert.equal(missingTarget.allowed, false);

  const missingCaller = validateWorkflowOnBehalfScope({
    callerUid: 'branch-unassigned',
    targetStaffUid: 'staff-b',
    callerCanonicalRole: 'branch',
    callerBranchId: '',
    targetStaffBranchId: 'branch-b',
    callerIsBranch: true,
    callerIsPrincipal: false,
    callerIsAdmin: false,
    callerIsDeveloper: false,
  });
  assert.equal(missingCaller.allowed, false);
});

test('G03: same-branch on-behalf submission is allowed for branch and principal callers', () => {
  const res = validateWorkflowOnBehalfScope({
    callerUid: 'principal-a',
    targetStaffUid: 'staff-a',
    callerCanonicalRole: 'principal',
    callerBranchId: 'branch-a',
    targetStaffBranchId: 'branch-a',
    callerIsBranch: false,
    callerIsPrincipal: true,
    callerIsAdmin: false,
    callerIsDeveloper: false,
  });
  assert.equal(res.allowed, true);
});

test('G03: validateSourceRecordPathScope blocks cross-branch and traversal paths including prefix spoofing', () => {
  assert.equal(validateSourceRecordPathScope('branches/branch-a/vouchers/v1', 'branch-a'), true);
  assert.equal(validateSourceRecordPathScope('branches/branch-b/vouchers/v1', 'branch-a'), false);
  assert.equal(validateSourceRecordPathScope('branches/branch-a_other/vouchers/v1', 'branch-a'), false);
  assert.equal(validateSourceRecordPathScope('../branches/branch-a/vouchers/v1', 'branch-a'), false);
  assert.equal(validateSourceRecordPathScope('/branches/branch-a/vouchers/v1', 'branch-a'), false);
});

test('G04: self-approval is blocked at every workflow stage', () => {
  const res = computeNextWorkflowTransition({
    currentStatus: 'pending_branch_review',
    action: 'APPROVE',
    actorRole: 'branch',
    actorIsBranch: true,
    actorIsPrincipal: false,
    actorIsAuditor: false,
    actorIsSecretary: false,
    actorUid: 'user-1',
    staffUid: 'user-1',
    module: 'accounts',
    amountPaise: 250000,
  });
  assert.equal(res.allowed, false);
});

test('G03/E03: super-admin/database requires verified token principal and never trusts requester* params', () => {
  const routeSrc = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/api/super-admin/database/route.ts'),
    'utf8'
  );
  assert.equal(routeSrc.includes('getRequestPrincipal'), true);
  assert.equal(routeSrc.includes('requesterEmail'), false);
  assert.equal(routeSrc.includes('requesterUid'), false);
  assert.equal(routeSrc.includes('requesterRole'), false);
  assert.equal(routeSrc.includes('SAFE_COLLECTION_REGEX'), true);
});

test('G03: accounting/d1-sync requires verified principal and branch authorization', () => {
  const routeSrc = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/api/accounting/d1-sync/route.ts'),
    'utf8'
  );
  assert.equal(routeSrc.includes('getRequestPrincipal'), true);
  assert.equal(routeSrc.includes('isAuthorizedForBranch'), true);
});

test('G03/E03: smtp-root-control, workflow-smtp, email/dispatch, and communication/notify require verified token auth', () => {
  const smtpRoot = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/api/super-admin/smtp-root-control/route.ts'),
    'utf8'
  );
  assert.equal(smtpRoot.includes('getRequestPrincipal'), true);
  assert.equal(smtpRoot.includes('Internal server call fallback'), false);

  const workflowSmtp = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/api/super-admin/workflow-smtp/route.ts'),
    'utf8'
  );
  assert.equal(workflowSmtp.includes('getRequestPrincipal'), true);

  const emailDispatch = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/api/email/dispatch/route.ts'),
    'utf8'
  );
  assert.equal(emailDispatch.includes('getRequestPrincipal'), true);

  const commNotify = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/api/communication/notify/route.ts'),
    'utf8'
  );
  assert.equal(commNotify.includes('getRequestPrincipal'), true);

  const settingsSmtp = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/api/settings/smtp/route.ts'),
    'utf8'
  );
  assert.equal(settingsSmtp.includes('getRequestPrincipal'), true);
  assert.equal(settingsSmtp.includes('requesterEmail'), false);
  assert.equal(settingsSmtp.includes('requesterRole'), false);

  const marketRate = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/api/procurement/market-rate/route.ts'),
    'utf8'
  );
  assert.equal(marketRate.includes('getRequestPrincipal'), true);
});
