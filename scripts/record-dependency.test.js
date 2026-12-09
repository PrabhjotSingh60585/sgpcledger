const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

const source = fs.readFileSync('src/lib/accounting/record-dependency.ts', 'utf8');
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

const mod = { exports: {} };
new Function('module', 'exports', code)(mod, mod.exports);
const { evaluateDependencies, buildImpactPreview, compareRecords, rulesFor } = mod.exports;

test('a record with no linked rows is not locked', () => {
  const report = evaluateDependencies({ parent: 'salaries', parentId: 'sal-1', children: {} });
  assert.equal(report.locked, false);
  assert.deepEqual(report.dependents, []);
  assert.equal(report.ready, true);
  assert.ok(report.checkedRules > 0);
});

test('a posted journal blocks deletion and names its rows', () => {
  const report = evaluateDependencies({
    parent: 'salaries',
    parentId: 'sal-1',
    children: { journal_entries: [{ id: 'j-1', sourceId: 'sal-1' }, { id: 'j-2', sourceId: 'sal-9' }] },
  });
  assert.equal(report.locked, true);
  assert.equal(report.blockers.length, 1);
  assert.equal(report.blockers[0].ruleId, 'journal_posting');
  assert.equal(report.blockers[0].count, 1);
  assert.deepEqual(report.blockers[0].recordIds, ['j-1']);
});

test('a bank settlement blocks deletion and links to reconciliation', () => {
  const report = evaluateDependencies({
    parent: 'fee_receipts',
    parentId: 'rc-7',
    children: { bank_transactions: [{ id: 'b-1', matchedSourceId: 'rc-7' }] },
  });
  assert.equal(report.locked, true);
  assert.equal(report.blockers[0].route, '/dashboard/bank-reconciliation');
});

test('an accounting event alone affects reports but does not block deletion', () => {
  const report = evaluateDependencies({
    parent: 'vendor_bills',
    parentId: 'vb-3',
    children: { accounting_events: [{ id: 'e-1', referenceId: 'vb-3' }] },
  });
  assert.equal(report.locked, false);
  assert.equal(report.dependents.length, 1);
  assert.equal(report.dependents[0].effect, 'report_effect');
  assert.equal(report.dependents[0].effectLabel, 'Appears in a report');
});

test('linked rows for another record are ignored', () => {
  const report = evaluateDependencies({
    parent: 'salaries',
    parentId: 'sal-1',
    children: { journal_entries: [{ id: 'j-1', sourceId: 'sal-2' }] },
  });
  assert.equal(report.locked, false);
  assert.equal(report.dependents.length, 0);
});

test('an empty parent ID reports not ready instead of matching loose rows', () => {
  const report = evaluateDependencies({
    parent: 'salaries',
    parentId: '  ',
    children: { journal_entries: [{ id: 'j-1', sourceId: '' }] },
  });
  assert.equal(report.ready, false);
  assert.equal(report.checkedRules, 0);
  assert.equal(report.locked, false);
});

test('a collection with no rules reports no dependents', () => {
  const report = evaluateDependencies({ parent: 'purchase_orders', parentId: 'po-1', children: {} });
  assert.deepEqual(rulesFor('purchase_orders'), []);
  assert.equal(report.checkedRules, 0);
  assert.equal(report.dependents.length, 0);
});

test('long dependent lists keep the count and the first five IDs', () => {
  const rows = Array.from({ length: 7 }, (_, index) => ({ id: 'j-' + index, sourceId: 'sal-1' }));
  const report = evaluateDependencies({ parent: 'salaries', parentId: 'sal-1', children: { journal_entries: rows } });
  assert.equal(report.dependents[0].count, 7);
  assert.equal(report.dependents[0].recordIds.length, 5);
});

test('amount changes below one paisa are not changes', () => {
  assert.deepEqual(compareRecords({ amount: 100 }, { amount: 100.005 }), []);
  assert.equal(compareRecords({ amount: 100 }, { amount: 100.02 }).length, 1);
});

test('bookkeeping fields never count as an edit', () => {
  assert.deepEqual(compareRecords({ id: 'a', updatedAt: '1' }, { id: 'b', updatedAt: '2' }), []);
});

test('an approved record needs a new approval after an edit', () => {
  const preview = buildImpactPreview({
    parent: 'salaries',
    parentId: 'sal-1',
    before: { status: 'approved', netSalary: 25000 },
    after: { status: 'approved', netSalary: 27500 },
    children: { journal_entries: [{ id: 'j-1', sourceId: 'sal-1' }] },
  });
  assert.equal(preview.changes.length, 1);
  assert.equal(preview.changes[0].field, 'netSalary');
  assert.equal(preview.changes[0].before, 25000);
  assert.equal(preview.changes[0].after, 27500);
  assert.equal(preview.requiresApproval, true);
  assert.equal(preview.blockers.length, 1);
  assert.ok(preview.summary.some((line) => line.includes('new approval')));
});

test('a draft edit needs no approval and an unchanged record reports no impact', () => {
  const draft = buildImpactPreview({
    parent: 'salaries',
    parentId: 'sal-1',
    before: { status: 'draft', netSalary: 25000 },
    after: { status: 'draft', netSalary: 27500 },
  });
  assert.equal(draft.requiresApproval, false);
  assert.ok(draft.summary.some((line) => line.includes('No linked record depends')));

  const same = buildImpactPreview({
    parent: 'salaries',
    parentId: 'sal-1',
    before: { status: 'approved', netSalary: 25000 },
    after: { status: 'approved', netSalary: 25000 },
  });
  assert.deepEqual(same.changes, []);
  assert.equal(same.requiresApproval, false);
  assert.ok(same.summary.includes('No field changes.'));
});

test('the engine does no reads and holds no secrets', () => {
  assert.equal(/\bfetch\(|getAdminDb|process\.env/.test(source), false);
});
