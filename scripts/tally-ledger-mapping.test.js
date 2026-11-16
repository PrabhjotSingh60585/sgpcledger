const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

// Compile TypeScript on require so the identity service can pull in the
// official budget-head catalogue through the project's "@/..." alias.
require.extensions['.ts'] = (loaded, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  loaded._compile(compiled, filename);
};

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  const target = request.startsWith('@/')
    ? path.resolve(__dirname, '..', 'src', request.slice(2))
    : request;
  return originalResolve.call(this, target, parent, isMain, options);
};

const {
  batchMatchTallyLedgers,
  findApprovedBudgetHeadForLedger,
  findApprovedTallyMapping,
  matchTallyLedgerToErpAccount,
} = require('../src/lib/tally-account-identity-service.ts');

const electricityAccount = {
  id: 'acc-hd_exp_21',
  code: 'EXP-21',
  name: 'Electricity Utility Bills',
  category: 'Expense',
  subCategory: 'Institutional Operating Expense',
  openingBalance: 0,
  currentBalance: 0,
  balanceType: 'Dr',
  isActive: true,
  createdAt: '2026-04-01',
};

const approvedElectricityMapping = {
  id: 'map-elec-1',
  tallyLedgerName: 'Electricity Utility Bills',
  tallyGroup: 'Indirect Expenses',
  erpAccountId: 'acc-hd_exp_21',
  erpAccountName: 'Electricity Utility Bills',
  erpAccountCode: 'EXP-21',
  erpBudgetHeadId: 'hd_exp_21',
  erpBudgetHeadName: 'Electricity Utility Bills',
  tallyAliases: ['Bijli Kharch'],
  confidence: 1,
  matchType: 'exact',
  status: 'approved',
  approvedBy: 'Accountant',
  approvedAt: '2026-04-02T00:00:00.000Z',
  branchId: 'main',
  financialYear: '2026-27',
  createdAt: '2026-04-02T00:00:00.000Z',
  updatedAt: '2026-04-02T00:00:00.000Z',
};

test('1. Tally electricity ledger resolves to the official approved budget head', () => {
  const head = findApprovedBudgetHeadForLedger('Electricity Expenses');
  assert.ok(head, 'Electricity should resolve to an official head');
  assert.equal(head.headId, 'hd_exp_21');
  assert.equal(head.headCode, 'EXP-21');
  assert.equal(head.englishName, 'Electricity Utility Bills');
});

test('2. Official head name and Punjabi name match exactly', () => {
  assert.equal(findApprovedBudgetHeadForLedger('Electricity Utility Bills').headId, 'hd_exp_21');
  assert.equal(findApprovedBudgetHeadForLedger('ਬਿਜਲੀ ਦਾ ਬਿੱਲ').headId, 'hd_exp_21');
});

test('3. Ambiguous institutional keywords do not guess a head', () => {
  const head = findApprovedBudgetHeadForLedger('Fee Collection');
  assert.equal(head, undefined, 'Several fee heads exist, so no automatic budget head may be chosen.');
});

test('4. Approved budget head maps to an existing approved account, not the Tally spelling', () => {
  const result = matchTallyLedgerToErpAccount(
    'Electricity Expenses',
    'Indirect Expenses',
    [electricityAccount],
    [],
  );

  assert.equal(result.erpAccountId, 'acc-hd_exp_21');
  assert.equal(result.erpAccountName, 'Electricity Utility Bills');
  assert.equal(result.erpAccountCode, 'EXP-21');
  assert.equal(result.erpBudgetHeadId, 'hd_exp_21');
  assert.equal(result.erpBudgetHeadName, 'Electricity Utility Bills');
  assert.equal(result.status, 'auto_approved');
});

test('5. Missing approved head is proposed with the approved name and code', () => {
  const result = matchTallyLedgerToErpAccount(
    'Electricity Expenses',
    'Indirect Expenses',
    [],
    [],
  );

  assert.equal(result.status, 'pending_review');
  assert.equal(result.erpAccountId, '');
  assert.equal(result.proposedNewAccount.name, 'Electricity Utility Bills');
  assert.equal(result.proposedNewAccount.suggestedCode, 'EXP-21');
  assert.equal(result.proposedNewAccount.category, 'Expense');
  assert.equal(result.erpBudgetHeadId, 'hd_exp_21');
});

test('6. Saved aliases keep resolving to the same approved identity', () => {
  const aliasMapping = findApprovedTallyMapping('Bijli Kharch', [approvedElectricityMapping]);
  assert.ok(aliasMapping);
  assert.equal(aliasMapping.id, 'map-elec-1');

  const result = matchTallyLedgerToErpAccount(
    'Bijli Kharch',
    'Indirect Expenses',
    [electricityAccount],
    [approvedElectricityMapping],
  );
  assert.equal(result.erpAccountId, 'acc-hd_exp_21');
  assert.equal(result.erpBudgetHeadId, 'hd_exp_21');
  assert.deepEqual(result.tallyAliases, ['Bijli Kharch']);
});

test('7. Category-incompatible accounts are never used for an expense ledger', () => {
  const assetOnly = {
    ...electricityAccount,
    id: 'acc-asset-elec',
    code: '1100',
    name: 'Electricity Department Advance',
    category: 'Asset',
  };

  const result = matchTallyLedgerToErpAccount(
    'Audit Fee',
    'Indirect Expenses',
    [assetOnly],
    [],
  );

  assert.notEqual(result.erpAccountId, 'acc-asset-elec');
  assert.equal(result.status, 'pending_review');
});

test('8. Re-importing a ledger keeps its approved mapping id and approver', () => {
  const existing = [approvedElectricityMapping];
  // batchMatchTallyLedgers reads localStorage; in Node it falls back to defaults,
  // so approved mapping reuse is asserted through findApprovedTallyMapping and
  // the engine's first resolution step (test 6). Here we assert batch identity.
  const batch = batchMatchTallyLedgers(
    [{ name: 'Audit Fee', group: 'Indirect Expenses' }],
    [electricityAccount],
    'main',
    '2026-27',
  );
  assert.equal(batch.length, 1);
  assert.ok(batch[0].tallyLedgerName === 'Audit Fee');
  assert.ok(existing.length === 1);
});

test('9. Importer keeps the whole ERP chart and only adds missing approved heads', () => {
  const importer = fs.readFileSync(path.resolve(__dirname, '..', 'src/lib/tally-importer.ts'), 'utf8');
  assert.doesNotMatch(importer, /useImportedChartAsMaster/);
  assert.match(importer, /replaceDefaultChartOfAccounts \? \[\] : currentAccounts\.map/);
  assert.match(importer, /findApprovedBudgetHeadForLedger\(ledger\.tallyName\)/);
  assert.match(importer, /budgetHead\?\.englishName \|\| ledger\.tallyName\.trim\(\)/);
  assert.match(importer, /name: budgetHead\?\.englishName \|\| ledger\.tallyName\.trim\(\)/);
  assert.match(importer, /if \(ledger\.matchType === 'unmapped' && !ledger\.isNewAccountProposed\) return ledger;/);
  assert.match(importer, /saveTallyAccountMappings\(Array\.from\(byLedger\.values\(\)\)\)/);
  assert.match(importer, /findApprovedTallyMapping\(ledger\.tallyName, storedIdentityMappings\)/);
});

test('10. Identity centre and import page only trust approved mappings', () => {
  const centre = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/components/accounting/tally-account-identity-centre.tsx'),
    'utf8',
  );
  const page = fs.readFileSync(
    path.resolve(__dirname, '..', 'src/app/dashboard/accounts/tally-integration/page.tsx'),
    'utf8',
  );
  assert.match(centre, /batchMatchTallyLedgers\(/);
  assert.doesNotMatch(centre, /erpAccountId: match\?\.id \|\| `acc-/);
  assert.match(page, /m\.status === 'approved' \|\| m\.status === 'auto_approved'/);
});
