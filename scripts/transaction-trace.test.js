const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const projectRoot = path.join(__dirname, '..');

function loadModule(relativePath) {
  const source = fs.readFileSync(path.join(projectRoot, relativePath), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const moduleShim = { exports: {} };
  vm.runInNewContext(compiled, { module: moduleShim, exports: moduleShim.exports, console, Intl, Math, Number, String, Object, Array, Boolean, JSON });
  return moduleShim.exports;
}

const engine = loadModule('src/lib/accounting/transaction-trace.ts');

// The event helper imports the engine by path, so evaluate it with that import resolved.
function loadEventHelper() {
  const source = fs.readFileSync(path.join(projectRoot, 'src/lib/accounting/transaction-trace-event.ts'), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const moduleShim = { exports: {} };
  vm.runInNewContext(compiled, {
    module: moduleShim,
    exports: moduleShim.exports,
    require: (id) => (id === './transaction-trace' ? engine : {}),
    console, Intl, Math, Number, String, Object, Array, Boolean, JSON,
  });
  return moduleShim.exports;
}

const eventHelper = loadEventHelper();

test('salary trace verifies every stage when complete evidence is supplied', () => {
  const stages = engine.stagesForKind('salary');
  const evidence = {};
  for (const stage of stages) {
    evidence[stage.key] = { recordId: `${stage.key}-1`, amount: 32500 };
  }

  const trace = engine.buildTransactionTrace({ kind: 'salary', reference: 'SAL-2026-04', amount: 32500, evidence });

  assert.equal(trace.stages.length, 6);
  assert.equal(trace.completeCount, 6);
  assert.equal(trace.openCount, 0);
  assert.equal(trace.exceptions.length, 0);
  assert.equal(trace.reconciled, true);
});

test('a disbursement amount that differs from the pay bill fails with the difference', () => {
  const stages = engine.stagesForKind('salary');
  const evidence = {};
  for (const stage of stages) {
    evidence[stage.key] = { recordId: `${stage.key}-1`, amount: 32500 };
  }
  evidence.disbursement = { recordId: 'BANK-77', amount: 32000 };

  const trace = engine.buildTransactionTrace({ kind: 'salary', reference: 'SAL-2026-04', amount: 32500, evidence });
  const disbursement = trace.stages.find((stage) => stage.key === 'disbursement');

  assert.equal(disbursement.state, 'failed');
  assert.equal(disbursement.difference, -500);
  assert.equal(trace.reconciled, false);
  assert.equal(trace.exceptions.length, 1);
  assert.match(trace.exceptions[0], /Bank disbursement/);
  assert.match(trace.exceptions[0], /500\.00/);
});

test('a missing stage is reported as not linked, never as verified', () => {
  const evidence = {
    calculation: { recordId: 'CALC-1', amount: 12000 },
    attendance: { recordId: 'ATT-1' },
  };

  const trace = engine.buildTransactionTrace({ kind: 'salary', reference: 'SAL-2026-05', amount: 12000, evidence });
  const tally = trace.stages.find((stage) => stage.key === 'tally');

  assert.equal(tally.state, 'not_linked');
  assert.equal(tally.recordId, null);
  assert.match(tally.note, /No linked record/);
  assert.equal(trace.reconciled, false);
  assert.equal(trace.openCount, 4);
});

test('a stage without a record identifier is not verified even when its amount matches', () => {
  const trace = engine.buildTransactionTrace({
    kind: 'fee',
    reference: 'FEE-9',
    amount: 500,
    evidence: { collection: { amount: 500 } },
  });

  assert.equal(trace.stages[0].state, 'not_linked');
});

test('amounts inside the tolerance are verified', () => {
  const trace = engine.buildTransactionTrace({
    kind: 'grant',
    reference: 'GR-1',
    amount: 100000,
    evidence: { sanction: { recordId: 'SAN-1', amount: 100000.005 } },
  });

  assert.equal(trace.stages[0].state, 'complete');
});

test('journal balance detects an unbalanced voucher', () => {
  const unbalanced = engine.checkJournalBalance([{ debit: 900 }, { credit: 800 }]);
  const balanced = engine.checkJournalBalance([{ debit: 800 }, { credit: 800 }]);

  assert.equal(unbalanced.balanced, false);
  assert.equal(unbalanced.difference, 100);
  assert.equal(balanced.balanced, true);
  const empty = engine.checkJournalBalance([]);
  assert.equal(empty.balanced, false);
  assert.equal(empty.debit, 0);
  assert.equal(empty.credit, 0);
  assert.equal(empty.difference, 0);
});

test('accounting modules map to their transaction family', () => {
  assert.equal(engine.kindForModule('fee_collection'), 'fee');
  assert.equal(engine.kindForModule('payroll_disbursement'), 'salary');
  assert.equal(engine.kindForModule('vendor_bill'), 'purchase');
  assert.equal(engine.kindForModule('grant_receipt'), 'grant');
  assert.equal(engine.kindForModule('advance_issue'), 'advance');
  assert.equal(engine.kindForModule('budget_commitment'), 'budget');
  assert.equal(engine.kindForModule('manual_journal'), 'voucher');
});

test('a posted event with a Tally link is fully reconciled without invented stages', () => {
  const trace = eventHelper.buildTraceForEvent({
    module: 'fee_collection',
    eventId: 'EVT-1',
    amount: 2500,
    status: 'POSTED',
    journalEntryId: 'JV-1',
    journalLines: [{ accountId: 'A', debit: 2500, credit: 0 }, { accountId: 'B', debit: 0, credit: 2500 }],
    reconciliationState: 'linked_tally',
  });

  const byKey = Object.fromEntries(trace.stages.map((stage) => [stage.key, stage]));
  assert.equal(byKey.collection.state, 'complete');
  assert.equal(byKey.voucher.state, 'complete');
  assert.equal(byKey.tally.state, 'complete');
  assert.equal(byKey.summary.state, 'not_linked');
  assert.match(byKey.summary.note, /not recorded in the accounting event log/);
});

test('a quarantined event fails its voucher stage and keeps the exception text', () => {
  const trace = eventHelper.buildTraceForEvent({
    module: 'vendor_bill',
    eventId: 'EVT-2',
    amount: 4000,
    status: 'QUARANTINED',
    exception: 'Supplier GSTIN does not match the master',
  });

  const voucher = trace.stages.find((stage) => stage.key === 'voucher');
  assert.equal(voucher.state, 'failed');
  assert.match(voucher.note, /GSTIN/);
  assert.equal(trace.reconciled, false);
});

test('an unbalanced journal from a posted event is reported as a failure', () => {
  const trace = eventHelper.buildTraceForEvent({
    module: 'manual_journal',
    eventId: 'EVT-3',
    amount: 1000,
    status: 'POSTED',
    journalEntryId: 'JV-3',
    journalLines: [{ accountId: 'A', debit: 1000, credit: 0 }, { accountId: 'B', debit: 0, credit: 900 }],
    reconciliationState: 'linked_tally',
  });

  const voucher = trace.stages.find((stage) => stage.key === 'voucher');
  assert.equal(voucher.state, 'failed');
  assert.match(voucher.note, /not balanced/);
});
