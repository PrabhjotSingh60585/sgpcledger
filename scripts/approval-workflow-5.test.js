const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');

require.extensions['.ts'] = function (module, filename) {
  const source = fs.readFileSync(filename, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      skipLibCheck: true,
    },
  });
  module._compile(outputText, filename);
};

const ROOT = path.resolve(__dirname, '..');
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@/')) {
    return origResolve.call(this, path.join(ROOT, 'src', request.slice(2)), parent, isMain, options);
  }
  return origResolve.call(this, request, parent, isMain, options);
};

const {
  validatePreApprovalChecks,
  evaluateMaterialRevisionImpact,
  buildImmutableObjectionEvent,
  deriveLifecycleDimensions,
  computeScopedApprovalAnalytics,
} = require('../src/lib/approval-workflow-5-engine.ts');

const { getApprovalPolicy } = require('../src/lib/approval-policy.ts');

test('AW05-AW09: Module policy rulebook preserves salary/budget Secretary, 5000 threshold, and unknown fail-closed', () => {
  assert.deepEqual(getApprovalPolicy('salary', 100).requiredStages, ['principal', 'auditor', 'secretary_education']);
  assert.deepEqual(getApprovalPolicy('budget', 100).requiredStages, ['principal', 'auditor', 'secretary_education']);
  assert.deepEqual(getApprovalPolicy('procurement', 4999.99).requiredStages, ['principal', 'auditor']);
  assert.deepEqual(getApprovalPolicy('procurement', 5000.0).requiredStages, ['principal', 'auditor', 'secretary_education']);
  assert.deepEqual(getApprovalPolicy('advance', 50000.0).requiredStages, ['principal', 'auditor']);
  assert.deepEqual(getApprovalPolicy('grant', 500000.0).requiredStages, ['principal', 'auditor']);
  assert.deepEqual(getApprovalPolicy('unknown_experimental_module', 10).requiredStages, ['principal', 'auditor', 'secretary_education']);
});

test('AW18: workflow-role-matrix.ts grants zero operational sanction to Super Admin / Developer', () => {
  const matrixSrc = fs.readFileSync(path.join(ROOT, 'src/lib/workflow-role-matrix.ts'), 'utf8');
  assert.equal(matrixSrc.includes("'Super Admin'"), false);
  assert.equal(matrixSrc.includes('selectable: false'), true);
});

test('AW24, AW39: Pre-approval validator blocks period lock, missing mandatory evidence, budget overrun, and 25k quotation rule', () => {
  const locked = validatePreApprovalChecks({
    module: 'procurement',
    branchId: 'br-1',
    amount: 1000,
    sourceRecordId: 'po-1',
    isPeriodLocked: true,
  });
  assert.equal(locked.valid, false);
  assert.equal(locked.blockers[0].code, 'PERIOD_LOCKED');

  const noQuote = validatePreApprovalChecks({
    module: 'procurement',
    branchId: 'br-1',
    amount: 25000,
    sourceRecordId: 'po-2',
    hasQuotationComparison: false,
  });
  assert.equal(noQuote.valid, false);
  assert.equal(noQuote.blockers[0].code, 'QUOTATION_REQUIRED_25K');

  const noEvidence = validatePreApprovalChecks({
    module: 'procurement',
    branchId: 'br-1',
    amount: 1000,
    sourceRecordId: 'po-3',
    requireEvidence: true,
    evidenceRefs: [],
  });
  assert.equal(noEvidence.valid, false);
  assert.equal(noEvidence.blockers[0].code, 'MISSING_EVIDENCE');

  const overBudget = validatePreApprovalChecks({
    module: 'procurement',
    branchId: 'br-1',
    amount: 5000,
    sourceRecordId: 'po-4',
    availableBudgetPaise: 400000,
    hasQuotationComparison: true,
  });
  assert.equal(overBudget.valid, false);
  assert.equal(overBudget.blockers[0].code, 'BUDGET_EXCEEDED');
});

test('AW26-AW28: Material revision threshold crossing restarts stage & immutable objection requires reason', () => {
  const impact = evaluateMaterialRevisionImpact(
    { module: 'procurement', amountPaise: 400000, branchId: 'br-1', vendorId: 'v-1' },
    { module: 'procurement', amountPaise: 600000, branchId: 'br-1', vendorId: 'v-1' }
  );
  assert.equal(impact.isMaterialChange, true);
  assert.equal(impact.thresholdCrossed, true);
  assert.equal(impact.restartStage, 'pending_branch_review');

  assert.throws(() =>
    buildImmutableObjectionEvent({
      id: 'obj-1',
      stage: 'pending_auditor',
      actorUid: 'u-aud',
      actorRole: 'auditor',
      reason: 'bad',
      sourceRevision: 1,
    })
  );

  const obj = buildImmutableObjectionEvent({
    id: 'obj-2',
    stage: 'pending_auditor',
    actorUid: 'u-aud',
    actorRole: 'auditor',
    reason: 'Missing GST invoice attachment',
    sourceRevision: 1,
  });
  assert.equal(obj.severity, 'blocking');
});

test('AW37, AW47-AW48: Lifecycle separation & scoped approval analytics deduplicate IDs and compute SLA overdue', () => {
  const dims = deriveLifecycleDimensions({
    status: 'approved',
    disbursementStatus: 'Not Started',
    accountingStatus: 'Not Posted',
  });
  assert.equal(dims.approval, 'approved');
  assert.equal(dims.disbursement, 'Not Started');
  assert.equal(dims.accounting, 'Not Posted');

  const analytics = computeScopedApprovalAnalytics(
    [
      { id: 'r-1', status: 'pending_auditor', amountPaise: 500000, stageEnteredAt: '2026-12-01T00:00:00Z' },
      { id: 'r-1', status: 'pending_auditor', amountPaise: 500000, stageEnteredAt: '2026-12-01T00:00:00Z' },
      { id: 'r-2', status: 'approved', amountPaise: 200000, history: [] },
      { id: 'r-3', status: 'approved', amountPaise: 300000, history: [{ action: 'RETURN' }] },
    ],
    '2026-12-10T00:00:00Z',
    72
  );
  assert.equal(analytics.totalRequests, 3);
  assert.equal(analytics.pendingCount, 1);
  assert.equal(analytics.pendingAmountPaise, 500000);
  assert.equal(analytics.overdueCount, 1);
  assert.equal(analytics.firstPassApprovalRatePercent, 50);
});
