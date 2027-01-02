const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadTs } = require('./ts-loader');
const { DEMO_USERS } = require('../../fixtures/demo-users/demo-users');
const { createDemoTransactions, makeTestRunId } = require('../../fixtures/demo-transactions/demo-transactions');

const approvalPolicy = loadTs('src/lib/approval-policy.ts');
const workflowEngine = loadTs('src/lib/canonical-workflow-engine.ts');

/**
 * Deterministic in-memory transactional store mirroring /api/workflow-submissions
 * compare-and-set version checks, idempotencyKey dedupe, payloadHash 409 guard,
 * full history log, and isolated testRunId cleanup.
 */
function createWorkflowHarness(testRunId) {
  const records = new Map();
  const idempotency = new Map();
  const notifications = [];

  function submit(caller, input, opts = {}) {
    if (caller.isDeveloper) return { status: 403, error: 'Developer has zero operational authority.' };
    if (!input.module || !input.featureId || !input.title) return { status: 400, error: 'Missing required fields.' };

    const amt = workflowEngine.validateCanonicalAmount(input.amount);
    if (!amt.valid) return { status: 400, error: amt.error };

    if (!workflowEngine.validateSourceRecordPathScope(input.sourceRecordPath || '', input.branchId)) {
      return { status: 403, error: 'Cross-branch or invalid sourceRecordPath denied.' };
    }

    const onBehalf = workflowEngine.validateWorkflowOnBehalfScope({
      callerUid: caller.uid,
      targetStaffUid: input.staffUid || caller.uid,
      callerCanonicalRole: caller.role,
      callerBranchId: caller.branchId,
      targetStaffBranchId: input.branchId,
      callerIsBranch: caller.isBranch,
      callerIsPrincipal: caller.isPrincipal,
      callerIsAdmin: caller.isAuditor,
      callerIsDeveloper: caller.isDeveloper,
    });
    if (!onBehalf.allowed) return { status: 403, error: onBehalf.error };

    const payloadHash = workflowEngine.computeWorkflowPayloadHash({
      branchId: input.branchId,
      module: input.module,
      featureId: input.featureId,
      title: input.title,
      amountPaise: amt.paise,
      sourceRecordId: input.sourceRecordId,
      data: { description: input.description, attachments: input.attachments, testRunId },
    });

    if (opts.idempotencyKey) {
      const existingId = idempotency.get(opts.idempotencyKey);
      if (existingId) {
        const prev = records.get(existingId);
        if (prev.payloadHash === payloadHash) {
          return { status: 200, duplicate: true, record: prev };
        }
        return { status: 409, error: 'Idempotency key reused with conflicting payload.' };
      }
    }

    const id = `${testRunId}_${input.code || input.sourceRecordId}`;
    const state = workflowEngine.deriveWorkflowState(input.module, amt.amount, 'pending_branch_review');
    const now = new Date().toISOString();
    const record = {
      id,
      testRunId,
      code: input.code,
      module: input.module,
      featureId: input.featureId,
      title: input.title,
      branchId: input.branchId,
      institutionId: input.institutionId || input.branchId,
      staffUid: input.staffUid || caller.uid,
      amount: amt.amount,
      amountPaise: amt.paise,
      attachments: input.attachments || [],
      description: input.description || '',
      payloadHash,
      version: 1,
      ...state,
      history: [{ action: 'SUBMIT', actorUid: caller.uid, actorRole: caller.role, to: state.status, comment: 'Submitted', at: now }],
      createdAt: now,
      updatedAt: now,
    };
    records.set(id, record);
    if (opts.idempotencyKey) idempotency.set(opts.idempotencyKey, id);
    notifications.push({ event: 'SUBMITTED', toRole: state.currentApproverRole, recordId: id, testRunId });
    return { status: 201, duplicate: false, record };
  }

  function review(caller, recordId, action, opts = {}) {
    const rec = records.get(recordId);
    if (!rec) return { status: 404, error: 'Record not found.' };
    if (typeof opts.expectedVersion === 'number' && rec.version !== opts.expectedVersion) {
      return { status: 409, error: 'Concurrent state conflict (stale version).' };
    }
    const transition = workflowEngine.computeNextWorkflowTransition({
      currentStatus: rec.status,
      action,
      actorRole: caller.role,
      actorIsBranch: caller.isBranch,
      actorIsPrincipal: caller.isPrincipal,
      actorIsAuditor: caller.isAuditor,
      actorIsSecretary: caller.isSecretary,
      actorUid: caller.uid,
      staffUid: rec.staffUid,
      module: rec.module,
      amountPaise: rec.amountPaise,
    });
    if (!transition.allowed) return { status: transition.httpStatus, error: transition.error };

    const nextDerived = workflowEngine.deriveWorkflowState(rec.module, rec.amount, transition.nextStatus);
    const now = new Date().toISOString();
    const updated = {
      ...rec,
      ...nextDerived,
      version: rec.version + 1,
      updatedAt: now,
      history: [
        ...rec.history,
        {
          action,
          actorUid: caller.uid,
          actorRole: caller.role,
          from: rec.status,
          to: transition.nextStatus,
          comment: opts.comment || '',
          at: now,
        },
      ],
    };
    records.set(recordId, updated);
    notifications.push({
      event: action,
      toRole: nextDerived.currentApproverRole || 'branch',
      recordId,
      testRunId,
    });
    return { status: 200, record: updated };
  }

  function cleanup() {
    for (const [k, v] of records.entries()) {
      if (v.testRunId === testRunId) records.delete(k);
    }
  }

  return { records, notifications, submit, review, cleanup };
}

test('Scenario A: Complete approval journeys for all 6 DEMO transactions obey exact SGPC policy', () => {
  const runId = makeTestRunId();
  const demo = createDemoTransactions(runId);
  const harness = createWorkflowHarness(runId);

  const summary = [];
  for (const item of demo.items) {
    const sub = harness.submit(DEMO_USERS.branch_a, item, { idempotencyKey: `${runId}:${item.code}` });
    assert.equal(sub.status, 201, `Submit failed for ${item.code}`);
    const policy = approvalPolicy.getApprovalPolicy(item.module, item.amount);
    assert.deepEqual(policy.requiredStages, item.expectedStages, `Policy mismatch for ${item.code}`);

    let r = harness.review(DEMO_USERS.branch_a, sub.record.id, 'APPROVE', { expectedVersion: 1, comment: 'Branch verified' });
    assert.equal(r.status, 200);
    assert.equal(r.record.status, 'pending_principal');

    r = harness.review(DEMO_USERS.principal_a, sub.record.id, 'APPROVE', { expectedVersion: r.record.version, comment: 'Principal endorsed' });
    assert.equal(r.status, 200);
    assert.equal(r.record.status, 'pending_auditor');

    r = harness.review(DEMO_USERS.auditor, sub.record.id, 'APPROVE', { expectedVersion: r.record.version, comment: 'Audit verified' });
    assert.equal(r.status, 200);

    if (item.expectedStages.includes('secretary_education')) {
      assert.equal(r.record.status, 'pending_secretary');
      r = harness.review(DEMO_USERS.secretary_education, sub.record.id, 'APPROVE', { expectedVersion: r.record.version, comment: 'Final sanction' });
      assert.equal(r.status, 200);
    }

    assert.equal(r.record.status, 'approved');
    assert.equal(r.record.approvalStatus, 'Finally Approved');
    assert.equal(r.record.amount, item.amount);
    assert.equal(r.record.branchId, item.branchId);
    assert.equal(r.record.payloadHash, sub.record.payloadHash);
    summary.push({ code: item.code, module: item.module, amount: item.amount, finalStatus: r.record.status, hops: r.record.history.length });
  }

  // Write machine-readable test evidence summary for reporting
  fs.writeFileSync(
    path.join(__dirname, 'last-run-summary.json'),
    JSON.stringify({ runId, executedAt: new Date().toISOString(), transactions: summary, notificationsCount: harness.notifications.length }, null, 2)
  );

  harness.cleanup();
  assert.equal(harness.records.size, 0, 'All demo records cleaned up after run');
});

test('Scenario B: Rejection at Principal or Auditor halts workflow and blocks subsequent approval', () => {
  const runId = makeTestRunId();
  const [bill] = createDemoTransactions(runId).items;
  const h = createWorkflowHarness(runId);

  const sub = h.submit(DEMO_USERS.branch_a, bill);
  h.review(DEMO_USERS.branch_a, sub.record.id, 'APPROVE');
  const rej = h.review(DEMO_USERS.principal_a, sub.record.id, 'REJECT', { comment: 'Missing GST invoice.' });
  assert.equal(rej.status, 200);
  assert.equal(rej.record.status, 'rejected');
  assert.equal(rej.record.history.at(-1).comment, 'Missing GST invoice.');

  const blocked = h.review(DEMO_USERS.auditor, sub.record.id, 'APPROVE');
  assert.equal(blocked.status, 409);
  h.cleanup();
});

test('Scenario C: Return for correction -> Resubmit preserves history and completes full approval', () => {
  const runId = makeTestRunId();
  const [, bill5k] = createDemoTransactions(runId).items;
  const h = createWorkflowHarness(runId);

  const sub = h.submit(DEMO_USERS.branch_a, bill5k);
  let r = h.review(DEMO_USERS.branch_a, sub.record.id, 'APPROVE');
  r = h.review(DEMO_USERS.principal_a, sub.record.id, 'RETURN', { comment: 'Attach quotation.' });
  assert.equal(r.record.status, 'returned_for_correction');

  r = h.review(DEMO_USERS.branch_a, sub.record.id, 'RESUBMIT', { comment: 'Quotation attached.' });
  assert.equal(r.record.status, 'pending_branch_review');
  assert.ok(r.record.history.some((e) => e.action === 'RETURN' && e.comment === 'Attach quotation.'));

  r = h.review(DEMO_USERS.branch_a, sub.record.id, 'APPROVE');
  r = h.review(DEMO_USERS.principal_a, sub.record.id, 'APPROVE');
  r = h.review(DEMO_USERS.auditor, sub.record.id, 'APPROVE');
  r = h.review(DEMO_USERS.secretary_education, sub.record.id, 'APPROVE');
  assert.equal(r.record.status, 'approved');
  h.cleanup();
});

test('Scenario D: Unauthorized role approvals and self-approval are strictly rejected (403)', () => {
  const runId = makeTestRunId();
  const [, bill5k] = createDemoTransactions(runId).items;
  const h = createWorkflowHarness(runId);

  const devSub = h.submit(DEMO_USERS.developer, bill5k);
  assert.equal(devSub.status, 403);

  const sub = h.submit(DEMO_USERS.staff_a, bill5k);
  const selfApprove = h.review(DEMO_USERS.staff_a, sub.record.id, 'APPROVE');
  assert.equal(selfApprove.status, 403);

  h.review(DEMO_USERS.branch_a, sub.record.id, 'APPROVE');
  const skipToAuditor = h.review(DEMO_USERS.auditor, sub.record.id, 'APPROVE');
  assert.equal(skipToAuditor.status, 403);
  const devApprove = h.review(DEMO_USERS.developer, sub.record.id, 'APPROVE');
  assert.equal(devApprove.status, 403);
  h.cleanup();
});

test('Scenario E: Duplicate submission with idempotencyKey deduplicates cleanly and rejects conflicting payload', () => {
  const runId = makeTestRunId();
  const [bill] = createDemoTransactions(runId).items;
  const h = createWorkflowHarness(runId);

  const first = h.submit(DEMO_USERS.branch_a, bill, { idempotencyKey: `${runId}:idem` });
  const replay = h.submit(DEMO_USERS.branch_a, bill, { idempotencyKey: `${runId}:idem` });
  assert.equal(first.status, 201);
  assert.equal(replay.status, 200);
  assert.equal(replay.duplicate, true);
  assert.equal(h.records.size, 1);

  const tampered = h.submit(DEMO_USERS.branch_a, { ...bill, amount: 9999 }, { idempotencyKey: `${runId}:idem` });
  assert.equal(tampered.status, 409);
  h.cleanup();
});

test('Scenario F: Concurrent approval race commits exactly one state transition via CAS version check', () => {
  const runId = makeTestRunId();
  const [bill] = createDemoTransactions(runId).items;
  const h = createWorkflowHarness(runId);

  const sub = h.submit(DEMO_USERS.branch_a, bill);
  h.review(DEMO_USERS.branch_a, sub.record.id, 'APPROVE');
  const seenVersion = h.records.get(sub.record.id).version;

  const session1 = h.review(DEMO_USERS.principal_a, sub.record.id, 'APPROVE', { expectedVersion: seenVersion });
  const session2 = h.review(DEMO_USERS.principal_a, sub.record.id, 'APPROVE', { expectedVersion: seenVersion });
  assert.equal(session1.status, 200);
  assert.equal(session2.status, 409);
  assert.equal(h.records.get(sub.record.id).status, 'pending_auditor');
  h.cleanup();
});

test('Scenario G: Missing or malformed data fails validation cleanly', () => {
  const runId = makeTestRunId();
  const [bill] = createDemoTransactions(runId).items;
  const h = createWorkflowHarness(runId);

  assert.equal(h.submit(DEMO_USERS.branch_a, { ...bill, title: '' }).status, 400);
  assert.equal(h.submit(DEMO_USERS.branch_a, { ...bill, amount: -50 }).status, 400);
  assert.equal(h.submit(DEMO_USERS.branch_a, { ...bill, amount: Number.NaN }).status, 400);
  assert.equal(h.submit(DEMO_USERS.branch_a, { ...bill, sourceRecordPath: '../secrets/keys' }).status, 403);
  assert.equal(approvalPolicy.getApprovalPolicy('unregistered_custom_workflow', 100).requiredStages.length, 3);
  h.cleanup();
});

test('Scenario H: Cross-institution isolation blocks Branch B from Branch A submissions and paths', () => {
  const runId = makeTestRunId();
  const [bill] = createDemoTransactions(runId).items;
  const h = createWorkflowHarness(runId);

  const crossSubmit = h.submit(DEMO_USERS.branch_b, bill);
  assert.equal(crossSubmit.status, 403);

  const crossPath = h.submit(DEMO_USERS.branch_a, {
    ...bill,
    sourceRecordPath: 'branches/DEMO_BRANCH_B/expenses/steal_1',
  });
  assert.equal(crossPath.status, 403);
  h.cleanup();
});
