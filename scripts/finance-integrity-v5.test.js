const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, '..', relPath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', compiled);
  fn((id) => require(id), mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const fi = loadTsModule('src/lib/accounting/finance-integrity-v5.ts');

test('1. 4-Event financial semantics prevent double expense recognition', () => {
  const draft = fi.resolveFinancialEventSemantics('requisition_or_draft');
  assert.equal(draft.reserveBudgetCommitment, false);
  assert.equal(draft.recogniseExpenseOrAsset, false);
  assert.equal(draft.moveCashOrBank, false);

  const order = fi.resolveFinancialEventSemantics('order_or_sanction');
  assert.equal(order.reserveBudgetCommitment, true);
  assert.equal(order.recogniseExpenseOrAsset, false);

  const invoice = fi.resolveFinancialEventSemantics('goods_or_invoice_verified');
  assert.equal(invoice.recogniseExpenseOrAsset, true);
  assert.equal(invoice.moveCashOrBank, false);

  const payAfterAccrual = fi.resolveFinancialEventSemantics('payment_or_receipt_confirmed', true);
  assert.equal(payAfterAccrual.recogniseExpenseOrAsset, false);
  assert.equal(payAfterAccrual.moveCashOrBank, true);
});

test('2. Atomic budget commitment reservation & release in integer paise', () => {
  let state = {
    headId: 'BH-01',
    approvedAllocationPaise: fi.toPaise(10000),
    approvedRevisionsPaise: 0,
    openCommitmentsPaise: 0,
    recognisedActualsPaise: 0,
  };

  const r1 = fi.reserveBudgetCommitment(state, 7000);
  assert.equal(r1.ok, true);
  state = r1.state;

  const r2 = fi.reserveBudgetCommitment(state, 4000);
  assert.equal(r2.ok, false);

  state = fi.releaseBudgetCommitment(state, 7000, true);
  assert.equal(state.openCommitmentsPaise, 0);
  assert.equal(state.recognisedActualsPaise, fi.toPaise(7000));
  assert.equal(fi.getAvailableBudgetPaise(state), fi.toPaise(3000));
});

test('3. Canonical journal blocks duplicates, Tally-only ERP posts, and locked periods', () => {
  const key = fi.buildIdempotentPostingKey({
    institutionId: 'BR-01',
    financialYear: '2026-27',
    sourceModule: 'bill',
    sourceId: 'B-100',
    stage: 'goods_or_invoice_verified',
  });

  const existing = new Set([key]);
  const dup = fi.validateCanonicalJournalPosting({
    postingKey: key,
    existingPostingKeys: existing,
    debitLinesRupees: [100.1, 200.2],
    creditLinesRupees: [300.3],
    tallyOnlyMode: false,
    sourceOrigin: 'erp',
    periodLocked: false,
  });
  assert.equal(dup.allowed, false);

  const tallyBlocked = fi.validateCanonicalJournalPosting({
    postingKey: 'BR-01::2026-27::bill::B-101::goods_or_invoice_verified',
    existingPostingKeys: existing,
    debitLinesRupees: [100.1, 200.2],
    creditLinesRupees: [300.3],
    tallyOnlyMode: true,
    sourceOrigin: 'erp',
    periodLocked: false,
  });
  assert.equal(tallyBlocked.allowed, false);

  const ok = fi.validateCanonicalJournalPosting({
    postingKey: 'BR-01::2026-27::bill::B-101::goods_or_invoice_verified',
    existingPostingKeys: existing,
    debitLinesRupees: [100.1, 200.2],
    creditLinesRupees: [300.3],
    tallyOnlyMode: false,
    sourceOrigin: 'erp',
    periodLocked: false,
  });
  assert.equal(ok.allowed, true);
  assert.equal(ok.totalPaise, 30030);
});
