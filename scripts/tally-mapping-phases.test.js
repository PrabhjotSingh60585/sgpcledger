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
// Phase 2 (extended) — create parties, grants, assets and banks
// ---------------------------------------------------------------------------

const partyBase = extra => ({
  id: `party-${Math.random().toString(36).slice(2)}`,
  userId: 'u1',
  branchId: 'b1',
  type: 'Vendor',
  status: 'Approved',
  ...extra,
});

test('header-driven parsing keeps contact and identity columns', () => {
  const parsed = sync.parseTallyLedgerInput(
    'Party Name\tGroup\tCode\tOpening Balance\tGSTIN\tMobile\tIFSC\tAccount No\tLocation\n' +
      'Ramesh Kumar\tSundry Creditors\tV-01\t45000 Cr\t03AAAPZ1234C1ZV\t9876543210\tSBIN0001234\t123456789\tAmritsar'
  );
  assert.strictEqual(parsed.length, 1);
  assert.strictEqual(parsed[0].name, 'Ramesh Kumar');
  assert.strictEqual(parsed[0].gstin, '03AAAPZ1234C1ZV');
  assert.strictEqual(parsed[0].phone, '9876543210');
  assert.strictEqual(parsed[0].ifscCode, 'SBIN0001234');
  assert.strictEqual(parsed[0].accountNumber, '123456789');
  assert.strictEqual(parsed[0].location, 'Amritsar');
  assert.strictEqual(parsed[0].openingType, 'Cr');
});

test('a grant proposal carries sanction amount, reference and contact data', () => {
  const [proposal] = sync.proposePartiesFromTallyLedgers(
    [{ name: 'Punjab Sports Grant', group: 'Grants', code: 'GR-7', openingBalance: 250000, openingType: 'Cr', gstin: '03AAAPZ1234C1ZV', phone: '9876543210' }],
    [],
    'Grant'
  );
  assert.strictEqual(proposal.party.type, 'Grant');
  assert.strictEqual(proposal.party.sanctionedAmount, 250000);
  assert.strictEqual(proposal.party.sanctionRef, 'GR-7');
  assert.strictEqual(proposal.party.gstin, '03AAAPZ1234C1ZV');
  assert.strictEqual(proposal.party.phoneNumber, '9876543210');
  assert.strictEqual(proposal.party.nature, 'Income');
  assert.deepStrictEqual(proposal.issues, []);
});

test('a budget head proposal keeps its pre-approved amount and gets a sr. no.', () => {
  const [proposal] = sync.proposePartiesFromTallyLedgers(
    [{ name: 'Electricity Charges', group: 'Indirect Expenses', openingBalance: 75000 }],
    [],
    'Budget Head'
  );
  assert.strictEqual(proposal.party.type, 'Budget Head');
  assert.strictEqual(proposal.party.status, 'Pending');
  assert.strictEqual(proposal.party.preapprovedAmount, 0);
  assert.strictEqual(proposal.party.nature, 'Expense');
  assert.strictEqual(proposal.party.srNo, 1);

  // A Tally code carries the sr. no.; otherwise it continues after existing heads.
  const existing = [
    partyBase({ name: 'Existing Head', type: 'Budget Head', srNo: 7 }),
  ];
  const proposals = sync.proposePartiesFromTallyLedgers(
    [
      { name: 'Coded Head', code: 'BH-12', group: 'Expenses' },
      { name: 'Uncoded Head', group: 'Expenses' },
      { name: 'Second Uncoded Head', group: 'Expenses' },
    ],
    existing,
    'Budget Head'
  );
  assert.strictEqual(proposals[0].party.srNo, 12);
  assert.strictEqual(proposals[1].party.srNo, 8);
  assert.strictEqual(proposals[2].party.srNo, 9);
});

test('a created grant is active and staff/department beneficiaries keep their type', () => {
  const [grant] = sync.proposePartiesFromTallyLedgers([{ name: 'Sports Grant', openingBalance: 100000 }], [], 'Grant');
  assert.strictEqual(grant.party.grantStatus, 'Active');

  const [staff] = sync.proposePartiesFromTallyLedgers([{ name: 'Harpreet Singh' }], [], 'Staff');
  assert.strictEqual(staff.party.type, 'Staff');
  assert.strictEqual(staff.party.nature, 'Expense');

  const [department] = sync.proposePartiesFromTallyLedgers([{ name: 'Langar Department' }], [], 'Department');
  assert.strictEqual(department.party.type, 'Department');
});

test('existing parties are detected by name, GSTIN or PAN and never duplicated', () => {
  const existing = [partyBase({ name: 'Ramesh Kumar', gstin: '03AAAPZ1234C1ZV', pan: 'AAAPZ1234C' })];
  const proposals = sync.proposePartiesFromTallyLedgers(
    [
      { name: 'ramesh  kumar', group: 'Creditors' },
      { name: 'Ramesh K.', gstin: '03aaapz1234c1zv' },
      { name: 'Ramesh Ji', pan: 'aaapz1234c' },
      { name: 'New Vendor', group: 'Creditors' },
    ],
    existing,
    'Vendor'
  );
  assert.strictEqual(proposals[0].duplicateOf?.id, existing[0].id);
  assert.strictEqual(proposals[1].duplicateOf?.id, existing[0].id);
  assert.strictEqual(proposals[2].duplicateOf?.id, existing[0].id);
  assert.strictEqual(proposals[3].duplicateOf, undefined);
});

test('duplicate ledgers inside one import are flagged', () => {
  const proposals = sync.proposePartiesFromTallyLedgers(
    [{ name: 'Same Party' }, { name: 'same party' }],
    [],
    'Vendor'
  );
  assert.ok(proposals[1].issues.length > 0);
});

test('a fixed asset proposal derives tag, category and cost', () => {
  const [proposal] = sync.proposeAssetsFromTallyLedgers(
    [{ name: 'Tata Truck', group: 'Vehicles', code: 'TRK-01', openingBalance: 1850000, location: 'Amritsar' }],
    []
  );
  assert.strictEqual(proposal.asset.assetTag, 'TRK-01');
  assert.strictEqual(proposal.asset.category, 'Vehicles & Fleet');
  assert.strictEqual(proposal.asset.purchaseCost, 1850000);
  assert.strictEqual(proposal.asset.location, 'Amritsar');
  assert.strictEqual(proposal.asset.status, 'Active / In Use');
  assert.deepStrictEqual(proposal.issues, []);
});

test('a fixed asset without a cost or tag is blocked or reused safely', () => {
  const [proposal] = sync.proposeAssetsFromTallyLedgers([{ name: 'Mystery Machine' }], []);
  assert.ok(proposal.issues.some(issue => /cost/i.test(issue)));
  assert.match(proposal.asset.assetTag, /^SGPC-AST-/);

  const existing = [{ id: 'a1', name: 'Mystery Machine', assetTag: 'SGPC-AST-1' }];
  const [duplicate] = sync.proposeAssetsFromTallyLedgers(
    [{ name: 'Mystery Machine', code: 'SGPC-AST-1' }],
    existing
  );
  assert.strictEqual(duplicate.duplicateOf?.id, 'a1');
});

test('bank proposals need an account number and dedupe on it', () => {
  const [blocked] = sync.proposeBanksFromTallyLedgers([{ name: 'SBI Branch Account' }], []);
  assert.ok(blocked.issues.some(issue => /account number/i.test(issue)));

  const existing = [
    { id: 'bank-1', bankName: 'SBI', accountNumber: '00123456789', ifscCode: 'SBIN0001234' },
  ];
  const [duplicate, fresh] = sync.proposeBanksFromTallyLedgers(
    [
      { name: 'SBI', group: 'Bank Accounts', accountNumber: '00123456789', ifscCode: 'SBIN0001234', openingBalance: 90000 },
      { name: 'HDFC', group: 'Bank Accounts', accountNumber: '55667788990', ifscCode: 'HDFC0000123' },
    ],
    existing
  );
  assert.strictEqual(duplicate.duplicateOf?.id, 'bank-1');
  assert.strictEqual(fresh.duplicateOf, undefined);
  assert.strictEqual(fresh.bank.bankName, 'HDFC', 'the generic Bank Accounts group is not a bank name');
  assert.strictEqual(fresh.bank.accountPurpose, 'Management Account');
  assert.strictEqual(fresh.bank.accountHolderName, 'HDFC');

  const [fdr] = sync.proposeBanksFromTallyLedgers(
    [{ name: 'SBI FDR 2027', group: 'Fixed Deposit', accountNumber: '7788' }],
    []
  );
  assert.strictEqual(fdr.bank.accountPurpose, 'FDR');

  const [petty] = sync.proposeBanksFromTallyLedgers(
    [{ name: 'Petty Cash Bank', group: 'Daily Expenses', accountNumber: '4455' }],
    []
  );
  assert.strictEqual(petty.bank.accountPurpose, 'Daily Expenses');

  const [named] = sync.proposeBanksFromTallyLedgers(
    [{ name: 'Current A/c 9988', group: 'State Bank of India', accountNumber: '9988' }],
    []
  );
  assert.strictEqual(named.bank.bankName, 'State Bank of India');
});

test('creation partition skips duplicates and incomplete rows', () => {
  const proposals = sync.proposeBanksFromTallyLedgers(
    [
      { name: 'SBI', accountNumber: '111' },
      { name: 'No Number' },
      { name: 'HDFC', accountNumber: '999' },
    ],
    [{ id: 'b1', bankName: 'SBI', accountNumber: '111', ifscCode: '' }]
  );
  const selected = Object.fromEntries(proposals.map(proposal => [proposal.key, true]));
  const result = sync.partitionProposals(proposals, selected);
  assert.strictEqual(result.toCreate.length, 1);
  assert.strictEqual(result.toCreate[0].bank.accountNumber, '999');
  assert.strictEqual(result.skippedExisting, 1);
  assert.strictEqual(result.skippedIssues, 1);
});

// ---------------------------------------------------------------------------
// Phases 5 & 6 — reconciliation and governance wiring
// ---------------------------------------------------------------------------

const reconMath = require(path.join(root, 'src/lib/tally-reconciliation-math.ts'));
const chartRegistry = require(path.join(root, 'src/lib/chart-of-accounts-registry.ts'));

const chartAccount = (id, code, name) => ({
  id,
  code,
  name,
  category: 'Asset',
  subCategory: 'Cash-in-Hand',
  openingBalance: 0,
  balanceType: 'Dr',
  currentBalance: 0,
  isActive: true,
  createdAt: '2025-04-01T00:00:00.000Z',
});

test('server chart heads win over local copies with the same code or name', () => {
  const merged = chartRegistry.mergeChartAccounts(
    [chartAccount('local-1', '1010', 'Cash'), chartAccount('local-2', '1020', 'Bank')],
    [chartAccount('server-1', '1010', 'Cash'), chartAccount('server-2', '1030', 'Stationery')]
  );
  assert.deepStrictEqual(merged.map(account => account.code), ['1010', '1020', '1030']);
  assert.strictEqual(merged.find(account => account.code === '1010').id, 'server-1');
  assert.strictEqual(merged.filter(account => account.code === '1010').length, 1, 'the same head must not appear twice');
});

test('local-only heads stay visible until the server has them', () => {
  const merged = chartRegistry.mergeChartAccounts(
    [chartAccount('local-1', '9000', 'Unsynced Head')],
    [chartAccount('server-1', '1010', 'Cash')]
  );
  assert.deepStrictEqual(merged.map(account => account.code), ['1010', '9000']);
});

test('the chart-of-accounts API is server-side, guarded and duplicate-safe', () => {
  const source = readSource('src/app/api/accounting/chart-of-accounts/route.ts');
  assert.match(source, /collection\('chartOfAccounts'\)/);
  assert.match(source, /hasCompletedAccountingTwoFactor/);
  assert.match(source, /can only manage your own branch/);
  assert.match(source, /A chart head with this code or name already exists/);
  assert.match(source, /chart_of_accounts_upsert/);
  assert.match(source, /Cache-Control': 'no-store'/);
  assert.match(source, /validateAccount/);
});

test('the sync panel writes heads to the server before mirroring locally', () => {
  const source = readSource('src/components/accounting/tally-master-sync-panel.tsx');
  assert.match(source, /saveServerChartAccounts/);
  assert.match(source, /Nothing was saved locally/);
  assert.match(source, /await saveServerChartAccounts\(/);
  assert.match(source, /selectedProposals\.map\(proposal => proposal\.account\)/);
  assert.match(source, /if \(!branchId\)/);
  assert.match(source, /applyAccountProposals\(selectedProposals, accounts\)/);
});

test('Tally rows with no ERP head are counted as a difference and surfaced', () => {
  const summary = reconMath.buildReconciliationRows({
    tallyBalances: [
      { name: 'Electricity Charges', code: '1101', openingBalance: 1200, openingType: 'Dr' },
      { name: 'Unmapped Suspense', openingBalance: 5000, openingType: 'Cr' },
    ],
    totals: [{ accountId: 'acc-1', net: 1200 }],
    accounts: [{ id: 'acc-1', code: '1101', name: 'Electricity Charges' }],
  });

  assert.strictEqual(summary.rows.length, 2);
  const unmatched = summary.rows.find(row => row.source === 'tally-only');
  assert.ok(unmatched, 'the unmatched Tally ledger must stay in the rows');
  assert.strictEqual(unmatched.tallyNet, -5000);
  assert.strictEqual(unmatched.difference, -5000, 'the whole Tally balance is unreconciled');
  assert.strictEqual(summary.unmatchedTallyCount, 1);
  assert.strictEqual(summary.unmatchedTallyAmount, 5000);
  assert.strictEqual(summary.totalAbsDifference, 5000, 'a matched row contributes zero; the unmatched one cannot be hidden');
});

test('ERP balances missing from the Tally list also remain a difference', () => {
  const summary = reconMath.buildReconciliationRows({
    tallyBalances: [],
    totals: [{ accountId: 'acc-9', net: -700 }],
    accounts: [{ id: 'acc-9', code: '2001', name: 'Grant Payable' }],
  });
  assert.strictEqual(summary.rows.length, 1);
  assert.strictEqual(summary.rows[0].source, 'erp-only');
  assert.strictEqual(summary.rows[0].difference, 700);
  assert.strictEqual(summary.totalAbsDifference, 700);
  assert.strictEqual(summary.unmatchedTallyCount, 0);
});

test('matching by code or normalised name nets to zero', () => {
  const summary = reconMath.buildReconciliationRows({
    tallyBalances: [
      { name: 'electricity charges a/c', code: '', openingBalance: 1200, openingType: 'Dr' },
      { name: 'Stationery', code: '1201', openingBalance: 300, openingType: 'Cr' },
    ],
    totals: [
      { accountId: 'acc-1', net: 1200 },
      { accountId: 'acc-2', net: -300 },
    ],
    accounts: [
      { id: 'acc-1', code: '1101', name: 'Electricity Charges' },
      { id: 'acc-2', code: '1201', name: 'Printing and Stationery' },
    ],
  });
  assert.strictEqual(summary.rows.filter(row => row.source === 'both').length, 2);
  assert.strictEqual(summary.unmatchedTallyCount, 0);
  assert.strictEqual(summary.totalAbsDifference, 0);
});

test('the panel signs off unmatched Tally rows instead of filtering them out', () => {
  const source = readSource('src/components/accounting/tally-reconciliation-panel.tsx');
  assert.doesNotMatch(source, /row\.source !== 'tally-only'/);
  assert.match(source, /rows: reconRows/);
  assert.match(source, /unmatchedTallyCount/);
});

test('the server counts unmatched Tally rows in the total it stores', () => {
  const source = readSource('src/app/api/accounting/tally-reconciliation/route.ts');
  assert.match(source, /unmatchedTallyRows/);
  assert.match(source, /unmatchedTallyAmount/);
  assert.match(source, /source === 'tally-only' \? 0 : paise\(row\.erpNet\)/);
  assert.match(source, /no ERP head/);
  assert.match(source, /unmatchedTallyCount: unmatchedTallyRows\.length/);
});

test('unmatched Tally rows need acknowledgement even inside tolerance', () => {
  const server = readSource('src/app/api/accounting/tally-reconciliation/route.ts');
  assert.match(server, /const requiresAcknowledgement = totalAbsDifference > tolerance \|\| unmatchedTallyRows\.length > 0;/);
  assert.match(server, /must be acknowledged before sign-off/);

  const panel = readSource('src/components/accounting/tally-reconciliation-panel.tsx');
  assert.match(panel, /needsAcknowledgement = totalAbsDifference > toleranceValue \|\| unmatchedTallyCount > 0/);
  assert.match(panel, /!needsAcknowledgement \|\| acknowledge/);
});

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

test('sync panel creates every ERP master, not just heads', () => {
  const source = readSource('src/components/accounting/tally-master-sync-panel.tsx');
  assert.match(source, /proposePartiesFromTallyLedgers/);
  assert.match(source, /proposeAssetsFromTallyLedgers/);
  assert.match(source, /proposeBanksFromTallyLedgers/);
  assert.match(source, /addParty\(/);
  assert.match(source, /addFixedAsset\(/);
  assert.match(source, /addBankDetail\(/);
  assert.match(source, /partitionProposals/);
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
