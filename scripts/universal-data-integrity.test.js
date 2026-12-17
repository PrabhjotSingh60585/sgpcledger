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
  validateCanonicalAmount,
  computeWorkflowPayloadHash,
  normalizeLegacyWorkflowStatus,
  deriveWorkflowState,
  validateSourceRecordPathScope,
  computeNextWorkflowTransition,
} = require('../src/lib/canonical-workflow-engine.ts');

const { SyncOutbox, MAX_OUTBOX_RETRIES, OutboxConflictError } = require('../src/lib/offline/sync/outbox.ts');
const { classifyMigrationDryRun } = require('./stable-data-migration-dryrun.js');

class MemoryStorageAdapter {
  constructor() {
    this.stores = new Map();
  }
  _store(name) {
    if (!this.stores.has(name)) this.stores.set(name, new Map());
    return this.stores.get(name);
  }
  async get(store, key) {
    return this._store(store).get(key) ?? null;
  }
  async set(store, key, val) {
    this._store(store).set(key, JSON.parse(JSON.stringify(val)));
  }
  async delete(store, key) {
    this._store(store).delete(key);
  }
  async getAll(store) {
    return Array.from(this._store(store).values()).map((v) => JSON.parse(JSON.stringify(v)));
  }
  async clear(store) {
    this._store(store).clear();
  }
}

test('UDI-01..UDI-04: Canonical approval collection, integer-paise 5000 boundary, and amount/path validation', () => {
  const routeSrc = fs.readFileSync(path.join(ROOT, 'src/app/api/workflow-submissions/route.ts'), 'utf8');
  assert.equal(routeSrc.includes("db.collection('approval_requests')"), true);
  assert.equal(routeSrc.includes('IDEMPOTENCY_CONFLICT'), true);
  assert.equal(routeSrc.includes('VERSION_CONFLICT'), true);

  // Invalid amounts rejected
  assert.equal(validateCanonicalAmount('abc').valid, false);
  assert.equal(validateCanonicalAmount(-10).valid, false);
  assert.equal(validateCanonicalAmount(Number.NaN).valid, false);

  // Exact integer paise boundary: ₹4,999.99 vs ₹5,000.00 vs ₹5,000.01
  const below = validateCanonicalAmount(4999.99);
  const exact = validateCanonicalAmount(5000.0);
  const above = validateCanonicalAmount(5000.01);
  assert.equal(below.paise, 499999);
  assert.equal(exact.paise, 500000);
  assert.equal(above.paise, 500001);

  const tBelow = computeNextWorkflowTransition({
    currentStatus: 'pending_auditor',
    action: 'APPROVE',
    actorRole: 'auditor',
    actorIsBranch: false,
    actorIsPrincipal: false,
    actorIsAuditor: true,
    actorIsSecretary: false,
    actorUid: 'u-aud',
    staffUid: 'u-staff',
    module: 'Procurement',
    amountPaise: below.paise,
  });
  assert.equal(tBelow.allowed, true);
  assert.equal(tBelow.nextStatus, 'approved');

  const tExact = computeNextWorkflowTransition({
    currentStatus: 'pending_auditor',
    action: 'APPROVE',
    actorRole: 'auditor',
    actorIsBranch: false,
    actorIsPrincipal: false,
    actorIsAuditor: true,
    actorIsSecretary: false,
    actorUid: 'u-aud',
    staffUid: 'u-staff',
    module: 'Procurement',
    amountPaise: exact.paise,
  });
  assert.equal(tExact.allowed, true);
  assert.equal(tExact.nextStatus, 'pending_secretary');

  // Cross-branch sourceRecordPath blocked
  assert.equal(validateSourceRecordPathScope('branches/br-2/expenses/exp-1', 'br-1'), false);
  assert.equal(validateSourceRecordPathScope('branches/br-1/../br-2/exp-1', 'br-1'), false);
  assert.equal(validateSourceRecordPathScope('branches/br-1/expenses/exp-1', 'br-1'), true);
});

test('UDI-05..UDI-13: State machine transitions, return/resubmit, self-approval block, and payload hash', () => {
  const h1 = computeWorkflowPayloadHash({
    branchId: 'br-1',
    module: 'Procurement',
    featureId: 'po',
    title: 'Lab',
    amountPaise: 500000,
    sourceRecordId: 'po-1',
  });
  const h2 = computeWorkflowPayloadHash({
    branchId: 'br-1',
    module: 'Procurement',
    featureId: 'po',
    title: 'Lab',
    amountPaise: 500100,
    sourceRecordId: 'po-1',
  });
  assert.notEqual(h1, h2);

  // Derived state matches status/stage/role
  const initial = deriveWorkflowState('Procurement', 5000, 'pending_branch_review');
  assert.equal(initial.currentStage, 'branch_review');
  assert.equal(initial.currentApproverRole, 'branch');

  // Self-approval denied
  const selfTry = computeNextWorkflowTransition({
    currentStatus: 'pending_branch_review',
    action: 'APPROVE',
    actorRole: 'branch',
    actorIsBranch: true,
    actorIsPrincipal: false,
    actorIsAuditor: false,
    actorIsSecretary: false,
    actorUid: 'u-same',
    staffUid: 'u-same',
    module: 'Procurement',
    amountPaise: 100000,
  });
  assert.equal(selfTry.allowed, false);
  assert.equal(selfTry.httpStatus, 403);

  // Return & Resubmit preserves lineage and resets to pending_branch_review
  const ret = computeNextWorkflowTransition({
    currentStatus: 'pending_principal',
    action: 'RETURN',
    actorRole: 'principal',
    actorIsBranch: false,
    actorIsPrincipal: true,
    actorIsAuditor: false,
    actorIsSecretary: false,
    actorUid: 'u-prin',
    staffUid: 'u-staff',
    module: 'Procurement',
    amountPaise: 100000,
  });
  assert.equal(ret.allowed, true);
  assert.equal(ret.nextStatus, 'returned_for_correction');

  const resub = computeNextWorkflowTransition({
    currentStatus: 'returned_for_correction',
    action: 'RESUBMIT',
    actorRole: 'staff',
    actorIsBranch: false,
    actorIsPrincipal: false,
    actorIsAuditor: false,
    actorIsSecretary: false,
    actorUid: 'u-staff',
    staffUid: 'u-staff',
    module: 'Procurement',
    amountPaise: 100000,
  });
  assert.equal(resub.allowed, true);
  assert.equal(resub.nextStatus, 'pending_branch_review');

  // Legacy normalization
  assert.equal(normalizeLegacyWorkflowStatus('Pending', 'principal'), 'pending_principal');
  assert.equal(normalizeLegacyWorkflowStatus('Sent Back'), 'returned_for_correction');
});

test('UDI-16..UDI-20: Outbox concurrent enqueue deduplication, conflict detection, worker lease, and quarantine', async () => {
  const adapter = new MemoryStorageAdapter();
  const outbox = new SyncOutbox(adapter);

  const params = {
    branchId: 'br-1',
    module: 'fees',
    entityType: 'fee_receipt',
    entityId: 'rec-1',
    action: 'create',
    clientRev: 1,
    payload: { amount: 1200 },
  };

  // Concurrent identical enqueues produce one record
  const [opA, opB] = await Promise.all([outbox.enqueue(params), outbox.enqueue(params)]);
  assert.equal(opA.id, opB.id);
  const all = await outbox.getAllOperations('br-1');
  assert.equal(all.length, 1);

  // Conflicting payload with same key throws OutboxConflictError
  await assert.rejects(
    outbox.enqueue({ ...params, payload: { amount: 9999 } }),
    (err) => err instanceof OutboxConflictError
  );

  // Unscoped getPendingOperations fails closed
  await assert.rejects(outbox.getPendingOperations(), /requires a branchId/);

  // Concurrent worker lease prevents second worker claim
  const claim1 = await outbox.claimOperation(opA.id, 'worker-1', 30000);
  const claim2 = await outbox.claimOperation(opA.id, 'worker-2', 30000);
  assert.ok(claim1);
  assert.equal(claim2, null);

  // Exhausting retries transitions to quarantined
  for (let i = 0; i < MAX_OUTBOX_RETRIES; i++) {
    await outbox.markFailed(opA.id, `Transient error ${i + 1}`);
  }
  const allAfter = await outbox.getAllOperations('br-1');
  const finalOp = allAfter.find((o) => o.id === opA.id);
  assert.ok(finalOp);
  assert.equal(finalOp.status, 'quarantined');
  assert.equal(finalOp.retryCount, MAX_OUTBOX_RETRIES);
});

test('UDI-35..UDI-36: Non-destructive migration dry-run classifier and idempotent re-run', () => {
  const canonical = [
    { id: 's-1', branchId: 'br-1', module: 'Procurement', amount: 5000, status: 'pending_auditor' },
    { id: 's-conflict', branchId: 'br-1', module: 'Advance', amount: 2000, status: 'approved' },
  ];
  const legacy = [
    { id: 's-1', branchId: 'br-1', module: 'Procurement', amount: 5000, status: 'pending_auditor' },
    { id: 's-legacy', branchId: 'br-1', module: 'Leave', amount: 0, status: 'pending_branch_review' },
    { id: 's-conflict', branchId: 'br-1', module: 'Advance', amount: 2000, status: 'pending_branch_review' },
  ];

  const report = classifyMigrationDryRun(canonical, legacy);
  assert.deepEqual(report.exact_duplicate, ['s-1']);
  assert.deepEqual(report.legacy_only, ['s-legacy']);
  assert.equal(report.conflicting_duplicate.length, 1);
  assert.equal(report.conflicting_duplicate[0].id, 's-conflict');

  // Simulated second run after promoting legacy_only
  const promotedCanonical = [
    ...canonical,
    { id: 's-legacy', branchId: 'br-1', module: 'Leave', amount: 0, status: 'pending_branch_review' },
  ];
  const secondRun = classifyMigrationDryRun(promotedCanonical, legacy);
  assert.equal(secondRun.legacy_only.length, 0);
});
