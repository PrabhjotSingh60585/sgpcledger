const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const projectRoot = path.join(__dirname, '..');

function loadModule(relativePath) {
  const fullPath = path.join(projectRoot, relativePath);
  const source = fs.readFileSync(fullPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const moduleShim = { exports: {} };
  const customRequire = (specifier) => {
    if (specifier.startsWith('.')) {
      const resolved = path.resolve(path.dirname(fullPath), specifier);
      const tsPath = fs.existsSync(resolved + '.ts') ? resolved + '.ts' : resolved;
      if (tsPath.endsWith('.ts')) {
        return loadModule(path.relative(projectRoot, tsPath));
      }
      return require(resolved);
    }
    return require(specifier);
  };
  const fn = new vm.Script(compiled, { filename: relativePath });
  const context = vm.createContext({
    module: moduleShim,
    exports: moduleShim.exports,
    require: customRequire,
    console,
    Math,
    Number,
    String,
    Array,
    Map,
    Set,
    Object,
  });
  fn.runInContext(context);
  return moduleShim.exports;
}

const { buildAuthoritativeTrialBalance } = loadModule('src/lib/accounting/trial-balance-engine.ts');
const { runThreeWayReconciliation } = loadModule('src/lib/accounting/three-way-reconciliation.ts');
const { computeVoucherContentHash } = loadModule('src/lib/accounting/tally-live-sync-4.ts');

test('AC38: Trial Balance never fabricates debit/credit lines for journals with missing lines and scopes accounts by branch', () => {
  const result = buildAuthoritativeTrialBalance({
    journals: [
      {
        id: 'jv-missing-lines',
        branchId: 'branch-a',
        accountingDate: '2026-12-01',
        sourceModule: 'fee_collection',
        sourceRecordId: 'rcpt-1',
        narration: 'Missing lines journal',
        totalDebit: 5000,
        totalCredit: 5000,
        status: 'posted',
        lines: [],
      },
      {
        id: 'jv-valid',
        branchId: 'branch-a',
        accountingDate: '2026-12-01',
        sourceModule: 'fee_collection',
        sourceRecordId: 'rcpt-2',
        narration: 'Valid lines',
        totalDebit: 1000,
        totalCredit: 1000,
        status: 'posted',
        lines: [
          { accountId: 'bank-1', accountName: 'PSB Bank', category: 'bank', debit: 1000, credit: 0 },
          { accountId: 'inc-1', accountName: 'Tuition Fee', category: 'income', debit: 0, credit: 1000 },
        ],
      },
    ],
    openingBalances: [],
  });

  // Must not synthesize fee_collection_debit / fee_collection_credit accounts, and missing lines blocks complete scan
  assert.equal(result.accounts.some((a) => a.accountId.includes('fee_collection_debit')), false);
  assert.equal(result.summary.isCompleteScan, false);
  assert.equal(result.summary.totalIncome, 1000);
  assert.equal(result.summary.bookBankBalance, 1000);
});

test('AC34 & AC35: Three-way reconciliation requires UTR for confirmed bank match and aggregates per-bank closing balances', () => {
  const recon = runThreeWayReconciliation({
    journals: [
      {
        id: 'jv-1',
        branchId: 'branch-a',
        accountingDate: '2026-12-10',
        sourceModule: 'fee_collection',
        sourceRecordId: 'UTR-999',
        narration: 'Fee deposit',
        totalDebit: 2500,
        totalCredit: 2500,
        status: 'posted',
      },
      {
        id: 'jv-2',
        branchId: 'branch-a',
        accountingDate: '2026-12-11',
        sourceModule: 'bill_payment',
        sourceRecordId: 'BILL-1',
        narration: 'No UTR bank row',
        totalDebit: 1200,
        totalCredit: 1200,
        status: 'posted',
      },
    ],
    tallyRows: [],
    bankRows: [
      {
        id: 'b-1',
        branchId: 'branch-a',
        bankAccountId: 'bank-psb',
        transactionDate: '2026-12-10',
        creditAmount: 2500,
        debitAmount: 0,
        utrNumber: 'UTR-999',
        closingBalance: 10000,
      },
      {
        id: 'b-2',
        branchId: 'branch-a',
        bankAccountId: 'bank-sbi',
        transactionDate: '2026-12-11',
        creditAmount: 0,
        debitAmount: 1200,
        closingBalance: 5000,
      },
    ],
  });

  // jv-1 matches by UTR; jv-2 date+amount only is flagged for review instead of auto-cleared
  assert.equal(recon.summary.erpBankMatchedCount, 1);
  assert.equal(recon.summary.ambiguousCandidateCount, 1);
  // Per-bank closing balances summed: 10000 (bank-psb) + 5000 (bank-sbi) = 15000
  assert.equal(recon.summary.statementBankBalance, 15000);
});

test('AC23 & AC31: computeVoucherContentHash isolates companyId and financialYear', () => {
  const h1 = computeVoucherContentHash({
    branchId: 'b1',
    companyId: 'COMP-A',
    financialYear: '2026-27',
    voucherType: 'Payment',
    voucherNumber: 'V-101',
    date: '2026-12-16',
    lines: [{ tallyLedgerName: 'Cash', amount: 500, direction: 'Cr' }],
  });
  const h2 = computeVoucherContentHash({
    branchId: 'b1',
    companyId: 'COMP-B',
    financialYear: '2026-27',
    voucherType: 'Payment',
    voucherNumber: 'V-101',
    date: '2026-12-16',
    lines: [{ tallyLedgerName: 'Cash', amount: 500, direction: 'Cr' }],
  });
  assert.notEqual(h1, h2);
  assert.match(h1, /^SGPC-[0-9A-F]{16}$/);
});

test('AC01-AC48 Source Invariants: no Main Campus fallback, no Reconciled reversal, no hardcoded UID, cursor scan in control-centre', () => {
  const fms = fs.readFileSync(path.join(process.cwd(), 'src/lib/financial-master-service.ts'), 'utf8');
  assert.doesNotMatch(fms, /branchId \|\| 'Main Campus'/);
  assert.match(fms, /has already been reversed/);
  const revBlock = fms.slice(fms.indexOf('const reversalTx:'), fms.indexOf('const reversalTx:') + 700);
  assert.doesNotMatch(revBlock, /paymentStatus:\s*'Reconciled'/);

  const accountsPage = fs.readFileSync(path.join(process.cwd(), 'src/app/dashboard/accounts/page.tsx'), 'utf8');
  assert.match(accountsPage, /isLocalDraft/);
  assert.match(accountsPage, /!v\.isPosted/);

  const ccRoute = fs.readFileSync(path.join(process.cwd(), 'src/app/api/accounting/control-centre/route.ts'), 'utf8');
  assert.match(ccRoute, /scanSupportCollection/);
  assert.doesNotMatch(ccRoute, /eventsQuery\.limit\(1000\)/);

  const tallyStaging = fs.readFileSync(path.join(process.cwd(), 'src/app/api/accounting/tally-staging/route.ts'), 'utf8');
  assert.match(tallyStaging, /linesDigest/);
  assert.match(tallyStaging, /companyKey/);

  const accDash = fs.readFileSync(path.join(process.cwd(), 'src/components/accounts/account-management-dashboard.tsx'), 'utf8');
  assert.doesNotMatch(accDash, /YoRUUJ06Y8gtoi4HhnyLHUWjY7o2/);
});
