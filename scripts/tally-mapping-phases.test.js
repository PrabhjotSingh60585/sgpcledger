/**
 * Tally ↔ ERP mapping phases 2–6.
 *
 * Covers the matching ladder, split validation, Tally master parsing and the
 * create/enrich proposal logic, and asserts the governance wiring that cannot be
 * executed without Firestore (reconciliation lock, sign-off audit, reopen).
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

if (!require.extensions['.ts']) {
  require.extensions['.ts'] = function (mod, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
        jsx: ts.JsxEmit.ReactJSX,
      },
      fileName: filename,
    });
    mod._compile(compiled.outputText, filename);
  };
}

// The chart-of-accounts helpers touch localStorage; give Node a minimal store.
const memory = new Map();
global.localStorage = {
  getItem: key => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: key => memory.delete(key),
  clear: () => memory.clear(),
};

const engine = require(path.join(root, 'src/lib/tally-matching-engine.ts'));
const sync = require(path.join(root, 'src/lib/tally-master-sync.ts'));

const readSource = relative => fs.readFileSync(path.join(root, relative), 'utf8');

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// ---------------------------------------------------------------------------
// Phase 3 — matching ladder
// ---------------------------------------------------------------------------

test('exact ledger name scores 1.0 and reports an exact match', () => {
  const result = engine.matchLedgerToCandidates('Electricity Charges', [
    { key: 'a1', targetType: 'account', targetName: 'Electricity Charges' },
    { key: 'a2', targetType: 'account', targetName: 'Electricity Deposit' },
  ]);
  assert.ok(result, 'expected a match');
  assert.strictEqual(result.candidate.key, 'a1');
  assert.strictEqual(result.matchType, 'exact');
  assert.strictEqual(result.score, 1);
});

test('normalised names match despite case, punctuation and suffixes', () => {
  const result = engine.matchLedgerToCandidates('ELECTRICITY CHARGES A/c', [
    { key: 'a1', targetType: 'account', targetName: 'Electricity Charges' },
  ]);
  assert.ok(result, 'expected the normalised name to match');
  assert.ok(['exact', 'token'].includes(result.matchType));
  assert.ok(result.score >= 0.7);
});

test('aliases outrank fuzzy similarity', () => {
  const result = engine.matchLedgerToCandidates('Bijli Bill', [
    { key: 'a1', targetType: 'account', targetName: 'Electricity Charges', aliases: ['Bijli Bill'] },
    { key: 'a2', targetType: 'account', targetName: 'Bijli Bill Deposit' },
  ]);
  assert.ok(result);
  assert.strictEqual(result.candidate.key, 'a1');
  assert.strictEqual(result.matchType, 'alias');
});

test('weak candidates fall below the threshold and return null', () => {
  const result = engine.matchLedgerToCandidates('Stationery Purchase', [
    { key: 'a1', targetType: 'account', targetName: 'Building Rent' },
  ]);
  assert.strictEqual(result, null);
});

test('same-category filter excludes heads in another category', () => {
  const result = engine.matchLedgerToCandidates(
    'Electricity Charges',
    [
      { key: 'income', targetType: 'account', targetName: 'Electricity Charges', category: 'Income' },
      { key: 'expense', targetType: 'account', targetName: 'Electricity Charges', category: 'Expense' },
    ],
    { sameCategoryOnly: 'Expense' }
  );
  assert.ok(result);
  assert.strictEqual(result.candidate.key, 'expense');
});

test('splits must balance in amounts or total 100 percent', () => {
  const uneven = engine.validateSplitAllocation(1000, [
    { targetId: 'a', amount: 600 },
    { targetId: 'b', amount: 300 },
  ]);
  assert.strictEqual(uneven.ok, false);
  assert.match(uneven.error, /total/i);

  const balanced = engine.validateSplitAllocation(1000, [
    { targetId: 'a', amount: 600 },
    { targetId: 'b', amount: 400 },
  ]);
  assert.strictEqual(balanced.ok, true);

  const badPercent = engine.validateSplitAllocation(1000, [
    { targetId: 'a', percent: 60 },
    { targetId: 'b', percent: 30 },
  ]);
  assert.strictEqual(badPercent.ok, false);

  const goodPercent = engine.validateSplitAllocation(1000, [
    { targetId: 'a', percent: 60 },
    { targetId: 'b', percent: 40 },
  ]);
  assert.strictEqual(goodPercent.ok, true);

  const single = engine.validateSplitAllocation(1000, [{ targetId: 'a', percent: 100 }]);
  assert.strictEqual(single.ok, false, 'a split needs at least two targets');
});

// ---------------------------------------------------------------------------
// Phases 2 & 4 — Tally master import
// ---------------------------------------------------------------------------

test('parses tab separated Tally ledger exports with header row', () => {
  const parsed = sync.parseTallyLedgerInput(
    'Ledger\tGroup\tCode\tOpening Balance\nElectricity Charges\tIndirect Expenses\tELEC-01\t12500 Dr\nSchool Fees\tDirect Income\t\t850000 Cr'
  );
  assert.strictEqual(parsed.length, 2);
  assert.strictEqual(parsed[0].name, 'Electricity Charges');
  assert.strictEqual(parsed[0].group, 'Indirect Expenses');
  assert.strictEqual(parsed[0].code, 'ELEC-01');
  assert.strictEqual(parsed[0].openingBalance, 12500);
  assert.strictEqual(parsed[0].openingType, 'Dr');
  assert.strictEqual(parsed[1].openingType, 'Cr');
});

test('parses one ledger per line and ignores totals', () => {
  const parsed = sync.parseTallyLedgerInput('Cash\nBank\nGrand Total\n');
  assert.deepStrictEqual(parsed.map(entry => entry.name), ['Cash', 'Bank']);
});

test('Tally groups map to ERP categories', () => {
  assert.strictEqual(sync.tallyGroupToCategory('Direct Income'), 'Income');
  assert.strictEqual(sync.tallyGroupToCategory('Indirect Expenses'), 'Expense');
  assert.strictEqual(sync.tallyGroupToCategory('Sundry Creditors'), 'Liability');
  assert.strictEqual(sync.tallyGroupToCategory('Bank Accounts'), 'Asset');
  assert.strictEqual(sync.tallyGroupToCategory('Capital Account'), 'Equity');
});

test('proposals assign unique codes and detect existing heads by name', () => {
  const existing = [
    {
      id: 'acc-1',
      code: '1010',
      name: 'Electricity Charges',
      category: 'Expense',
      subCategory: 'Indirect Expenses',
      openingBalance: 0,
      balanceType: 'Dr',
      currentBalance: 0,
      isActive: true,
      createdAt: '2025-04-01T00:00:00.000Z',
    },
  ];
  const proposals = sync.proposeAccountsFromTallyLedgers(
    [
      { name: 'Electricity Charges', group: 'Indirect Expenses' },
      { name: 'Water Charges', group: 'Indirect Expenses' },
      { name: 'Water Charges', group: 'Indirect Expenses' },
    ],
    existing
  );
  assert.strictEqual(proposals.length, 3);
  assert.ok(proposals[0].duplicateOf, 'existing head is detected');
  assert.strictEqual(proposals[1].account.category, 'Expense');
  assert.notStrictEqual(proposals[1].account.code, proposals[2].account.code, 'codes stay unique');
  assert.notStrictEqual(proposals[1].account.code, '1010');
});

test('applying proposals never duplicates names or codes', () => {
  const base = [
    {
      id: 'acc-1',
      code: '1010',
      name: 'Cash',
      category: 'Asset',
      subCategory: 'Cash-in-Hand',
      openingBalance: 0,
      balanceType: 'Dr',
      currentBalance: 0,
      isActive: true,
      createdAt: '2025-04-01T00:00:00.000Z',
    },
  ];
  const proposals = sync.proposeAccountsFromTallyLedgers([{ name: 'Cash', group: 'Cash-in-Hand' }], base);
  const result = sync.applyAccountProposals(proposals, base);
  assert.strictEqual(result.created, 0);
  assert.strictEqual(result.skipped, 1);
  assert.strictEqual(result.accounts.length, 1);
});

test('enrichment diff only pre-selects fields Tally can improve', () => {
  const account = {
    id: 'acc-9',
    code: '2001',
    name: 'Electricity',
    category: 'Expense',
    subCategory: '',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    isActive: true,
    createdAt: '2025-04-01T00:00:00.000Z',
  };
  const diff = sync.buildAccountEnrichmentDiff(account, {
    name: 'Electricity Charges',
    group: 'Indirect Expenses',
    openingBalance: 1200,
    openingType: 'Dr',
  });
  const byField = Object.fromEntries(diff.map(row => [row.field, row]));
  assert.strictEqual(byField.name.tallyValue, 'Electricity Charges');
  assert.strictEqual(byField.name.apply, true);
  assert.strictEqual(byField.subCategory.apply, true);
  assert.strictEqual(byField.category.apply, false, 'category already matches');

  const lockedAccount = { ...account, status: 'Locked' };
  const lockedDiff = sync.buildAccountEnrichmentDiff(lockedAccount, { name: 'Electricity Charges' });
  assert.ok(lockedDiff.every(row => row.locked && row.apply === false));
});

test('applying enrichment keeps unselected ERP values', () => {
  const account = {
    id: 'acc-9',
    code: '2001',
    name: 'Electricity',
    category: 'Expense',
    subCategory: '',
    openingBalance: 0,
    balanceType: 'Dr',
    currentBalance: 0,
    isActive: true,
    createdAt: '2025-04-01T00:00:00.000Z',
  };
  const updated = sync.applyEnrichmentToAccount(account, { name: 'Electricity Charges', group: 'Indirect Expenses' }, ['subCategory']);
  assert.strictEqual(updated.name, 'Electricity');
  assert.strictEqual(updated.subCategory, 'Indirect Expenses');
  assert.strictEqual(updated.tallyLedgerName, 'Electricity Charges');
});

// ---------------------------------------------------------------------------
// Phases 5 & 6 — reconciliation and governance wiring
// ---------------------------------------------------------------------------

test('reconciliation route aggregates posted entries and limits branch roles', () => {
  const source = readSource('src/app/api/accounting/tally-reconciliation/route.ts');
  assert.match(source, /where\('status', '==', 'posted'\)/);
  assert.match(source, /accountingDate', '>=', from/);
  assert.match(source, /A valid branch scope|can only reconcile your own branch/);
  assert.match(source, /hasCompletedAccountingTwoFactor/);
  assert.match(source, /startAfter\(cursor\)/);
  assert.match(source, /truncated/);
});

test('sign-off requires acknowledgement above tolerance and writes audit + lock', () => {
  const source = readSource('src/app/api/accounting/tally-reconciliation/route.ts');
  assert.match(source, /acknowledgeDifferences/);
  assert.match(source, /exceeds the/);
  assert.match(source, /tally_reconciliation_signoffs/);
  assert.match(source, /tally_reconciliation_locks/);
  assert.match(source, /tally_reconciliation_signoff/);
  assert.match(source, /createHash\('sha256'\)/);
  assert.match(source, /export async function DELETE/);
  assert.match(source, /tally_reconciliation_reopen/);
});

test('mapping writes are refused while a period is locked', () => {
  const source = readSource('src/app/api/accounting/tally-account-mappings/route.ts');
  assert.match(source, /tally_reconciliation_locks/);
  assert.match(source, /locked by a signed-off reconciliation/);
  assert.match(source, /423/);
  assert.match(source, /erpTargetId/);
});

test('mapping matrix wires every phase to the screen', () => {
  const source = readSource('src/components/accounting/account-mapping-matrix.tsx');
  assert.match(source, /TallyMasterSyncPanel/);
  assert.match(source, /TallyReconciliationPanel/);
  assert.match(source, /matchLedgerToCandidates/);
  assert.match(source, /decideServerTallyMapping/);
  assert.match(source, /fetchServerTallyMappings/);
  assert.match(source, /budget_head/);
  assert.match(source, /fixed_asset/);
});

// ---------------------------------------------------------------------------

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`not ok - ${name}`);
    console.error(`  ${error.message}`);
  }
}
console.log(`\n${tests.length - failed}/${tests.length} passing`);
process.exit(failed ? 1 : 0);
