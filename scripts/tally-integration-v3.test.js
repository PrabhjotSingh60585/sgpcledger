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
  fn(
    (id) => {
      if (id.startsWith('./') || id.startsWith('../')) {
        const resolved = path.resolve(path.dirname(fullPath), id + '.ts');
        if (fs.existsSync(resolved)) {
          return loadTsModule(path.relative(path.join(__dirname, '..'), resolved));
        }
      }
      return require(id);
    },
    mod,
    mod.exports,
    fullPath,
    path.dirname(fullPath)
  );
  return mod.exports;
}

const v3 = loadTsModule('src/lib/accounting/tally-integration-v3.ts');
const hist = loadTsModule('src/lib/accounting/tally-historical-mapping.ts');

test('1. Master Import does not create transactions or auto-mappings and detects duplicates', () => {
  const res = v3.processTallyMasterImport({
    incoming: [
      { name: 'HDFC Bank', parentGroup: 'Bank Accounts', openingBalance: 250000, openingDirection: 'Dr' },
      { name: 'Cash', parentGroup: 'Cash-in-Hand', openingBalance: 15000, openingDirection: 'Dr' },
      { name: 'HDFC Bank', parentGroup: 'Bank Accounts', openingBalance: 250000, openingDirection: 'Dr' },
    ],
    existingMasters: [],
    branchId: 'BR-01',
    financialYear: '2026-27',
    batchId: 'IMP-001',
    importedBy: 'admin@sgpc',
  });

  assert.equal(res.imported.length, 2);
  assert.equal(res.duplicatesDetected.length, 1);
  assert.equal(res.createdTransactionsCount, 0);
  assert.equal(res.autoCreatedMappingsCount, 0);
});

test('2. Transaction Import blocks when no masters exist and quarantines missing ledgers', () => {
  const blocked = v3.processTallyTransactionImport({
    vouchers: [
      {
        voucherIdentity: 'V-1',
        voucherNumber: '001',
        voucherType: 'Receipt',
        date: '2026-11-01',
        entries: [
          { ledgerName: 'Cash', amount: 1000, direction: 'Dr' },
          { ledgerName: 'Tuition Fee', amount: 1000, direction: 'Cr' },
        ],
      },
    ],
    importedMasters: [],
    existingVouchers: [],
    branchId: 'BR-01',
    financialYear: '2026-27',
    batchId: 'IMP-002',
  });
  assert.equal(blocked.canCommit, false);
  assert.match(blocked.blockReason, /Master import must be completed/i);

  const masters = v3.processTallyMasterImport({
    incoming: [{ name: 'Cash', parentGroup: 'Cash-in-Hand', openingBalance: 15000, openingDirection: 'Dr' }],
    existingMasters: [],
    branchId: 'BR-01',
    financialYear: '2026-27',
    batchId: 'IMP-001',
    importedBy: 'admin@sgpc',
  }).imported;

  const quarantinedRes = v3.processTallyTransactionImport({
    vouchers: [
      {
        voucherIdentity: 'V-1',
        voucherNumber: '001',
        voucherType: 'Receipt',
        date: '2026-11-01',
        entries: [
          { ledgerName: 'Cash', amount: 1000, direction: 'Dr' },
          { ledgerName: 'Unknown Fee Ledger', amount: 1000, direction: 'Cr' },
        ],
      },
    ],
    importedMasters: masters,
    existingVouchers: [],
    branchId: 'BR-01',
    financialYear: '2026-27',
    batchId: 'IMP-002',
  });

  assert.equal(quarantinedRes.quarantined.length, 1);
  assert.deepEqual(quarantinedRes.missingMasterNames, ['Unknown Fee Ledger']);
  assert.equal(quarantinedRes.accepted.length, 0);
});

test('3. Historical Mapping Intelligence preserves Punjabi budget heads and never auto-approves', () => {
  const masters = v3.processTallyMasterImport({
    incoming: [
      { name: 'Teaching Staff Salary', parentGroup: 'Indirect Expenses', openingBalance: 0, openingDirection: 'Dr' },
      { name: 'HDFC Bank', parentGroup: 'Bank Accounts', openingBalance: 250000, openingDirection: 'Dr' },
    ],
    existingMasters: [],
    branchId: 'BR-01',
    financialYear: '2026-27',
    batchId: 'IMP-001',
    importedBy: 'admin@sgpc',
  }).imported;

  const txRes = v3.processTallyTransactionImport({
    vouchers: [
      {
        voucherIdentity: 'V-101',
        voucherNumber: '101',
        voucherType: 'Payment',
        date: '2026-11-05',
        narration: 'November salary',
        entries: [
          { ledgerName: 'Teaching Staff Salary', amount: 45000, direction: 'Dr' },
          { ledgerName: 'HDFC Bank', amount: 45000, direction: 'Cr' },
        ],
      },
    ],
    importedMasters: masters,
    existingVouchers: [],
    branchId: 'BR-01',
    financialYear: '2026-27',
    batchId: 'IMP-002',
  });

  const suggestions = hist.generateHistoricalMappingSuggestions({
    masters,
    vouchers: txRes.accepted,
    erpTargets: [
      {
        id: 'BH-SAL-01',
        name: 'Teaching Staff Salary',
        punjabiName: 'ਅਧਿਆਪਕ ਅਮਲੇ ਦੀਆਂ ਤਨਖ਼ਾਹਾਂ',
        category: 'budget_heads',
      },
      {
        id: 'BNK-01',
        name: 'HDFC Main Account',
        category: 'banks',
      },
    ],
  });

  assert.equal(suggestions.length, 2);
  const salSug = suggestions.find((s) => s.tallyLedgerName === 'Teaching Staff Salary');
  assert.equal(salSug.suggestedErpAccountName, 'ਅਧਿਆਪਕ ਅਮਲੇ ਦੀਆਂ ਤਨਖ਼ਾਹਾਂ');
  assert.equal(salSug.supportingVoucherCount, 1);
  assert.equal(salSug.totalHistoricalAmount, 45000);
  assert.equal(salSug.status, 'Review');
});

test('4. Financial Statement Verification blocks activation when critical discrepancies exist', () => {
  const blocked = v3.generateFinancialVerificationReport({
    branchId: 'BR-01',
    financialYear: '2026-27',
    acceptedMastersCount: 10,
    importedLedgersCount: 10,
    acceptedVouchersCount: 50,
    importedVouchersCount: 50,
    totalDebit: 100000,
    totalCredit: 95000, // mismatch
    openingBalancesReconciled: true,
    closingBalancesReconciled: true,
    trialBalanceVerified: false,
    balanceSheetVerified: true,
    incomeExpenditureVerified: true,
    cashBookReconciled: true,
    bankBookReconciled: true,
    outstandingAdvancesReconciled: true,
    budgetUtilisationVerified: true,
    unresolvedDuplicatesCount: 0,
  });

  assert.equal(blocked.canActivateAccounting, false);
  assert.ok(blocked.criticalDiscrepanciesCount >= 2);
});
