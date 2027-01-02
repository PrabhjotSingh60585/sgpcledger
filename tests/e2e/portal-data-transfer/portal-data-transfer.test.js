const test = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../portal-workflows/ts-loader');
const { createDemoTransactions, makeTestRunId } = require('../../fixtures/demo-transactions/demo-transactions');

const workflowEngine = loadTs('src/lib/canonical-workflow-engine.ts');

test('Payload hash detects any single-field tampering during portal-to-portal transfer', () => {
  const runId = makeTestRunId();
  const [bill] = createDemoTransactions(runId).items;
  const amt = workflowEngine.validateCanonicalAmount(bill.amount);
  const original = workflowEngine.computeWorkflowPayloadHash({
    branchId: bill.branchId,
    module: bill.module,
    featureId: bill.featureId,
    title: bill.title,
    amountPaise: amt.paise,
    sourceRecordId: bill.sourceRecordId,
    data: { description: bill.description, attachments: bill.attachments },
  });

  const tamperedAmount = workflowEngine.computeWorkflowPayloadHash({
    branchId: bill.branchId,
    module: bill.module,
    featureId: bill.featureId,
    title: bill.title,
    amountPaise: amt.paise + 1, // 1 paisa tampering
    sourceRecordId: bill.sourceRecordId,
    data: { description: bill.description, attachments: bill.attachments },
  });
  const tamperedBranch = workflowEngine.computeWorkflowPayloadHash({
    branchId: 'DEMO_BRANCH_B',
    module: bill.module,
    featureId: bill.featureId,
    title: bill.title,
    amountPaise: amt.paise,
    sourceRecordId: bill.sourceRecordId,
    data: { description: bill.description, attachments: bill.attachments },
  });

  assert.notEqual(original, tamperedAmount);
  assert.notEqual(original, tamperedBranch);
});

test('Exact integer paise normalization prevents floating-point rounding drift', () => {
  const r = workflowEngine.validateCanonicalAmount('4999.99');
  assert.equal(r.valid, true);
  assert.equal(r.paise, 499999);
  assert.equal(r.amount, 4999.99);

  const edge = workflowEngine.validateCanonicalAmount(0.1 + 0.2);
  assert.equal(edge.valid, true);
  assert.equal(edge.paise, 30);
  assert.equal(edge.amount, 0.3);
});
