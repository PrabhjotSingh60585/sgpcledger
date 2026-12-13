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

test('Accounting 2.0: Trial Balance excludes draft and demo journals and balances to zero', () => {
  const report = buildAuthoritativeTrialBalance({
    openingBalances: [
      { accountId: 'hdfc_bank', accountName: 'HDFC Bank', category: 'bank', openingDebit: 100000, openingCredit: 0 },
      { accountId: 'general_fund', accountName: 'General Fund', category: 'equity', openingDebit: 0, openingCredit: 100000 },
    ],
    journals: [
      {
        id: 'j1',
        sourceModule: 'fee_collection',
        sourceRecordId: 'rec_1',
        branchId: 'b1',
        accountingDate: '2026-12-01',
        status: 'posted',
        totalDebit: 25000.5,
        totalCredit: 25000.5,
        lines: [
          { accountId: 'hdfc_bank', debit: 25000.5, credit: 0 },
          { accountId: 'tuition_fee_income', debit: 0, credit: 25000.5 },
        ],
      },
      {
        id: 'j_draft',
        sourceModule: 'expense_booking',
        sourceRecordId: 'exp_1',
        branchId: 'b1',
        accountingDate: '2026-12-02',
        status: 'draft',
        totalDebit: 5000,
        totalCredit: 5000,
        lines: [
          { accountId: 'repair_expense', debit: 5000, credit: 0 },
          { accountId: 'hdfc_bank', debit: 0, credit: 5000 },
        ],
      },
      {
        id: 'j_demo',
        sourceModule: 'fee_collection',
        sourceRecordId: 'demo_1',
        branchId: 'b1',
        accountingDate: '2026-12-03',
        status: 'posted',
        isDemo: true,
        totalDebit: 99999,
        totalCredit: 99999,
        lines: [
          { accountId: 'hdfc_bank', debit: 99999, credit: 0 },
          { accountId: 'tuition_fee_income', debit: 0, credit: 99999 },
        ],
      },
    ],
    statementBankBalance: 122500.5,
    missingAccountingEntries: 2,
    unmappedTallyLedgers: 3,
    isCompleteScan: true,
  });

  assert.equal(report.summary.postedJournalCount, 1);
  assert.equal(report.summary.totalIncome, 25000.5);
  assert.equal(report.summary.totalExpenditure, 0);
  assert.equal(report.summary.bookBankBalance, 125000.5);
  assert.equal(report.summary.bankReconciliationDifference, 2500);
  assert.equal(report.summary.trialBalanceDifference, 0);
  assert.equal(report.summary.missingAccountingEntries, 2);
  assert.equal(report.summary.unmappedTallyLedgers, 3);
  assert.equal(report.drillDowns.totalIncome.records.length, 1);
  assert.equal(report.drillDowns.totalIncome.records[0].journalId, 'j1');
});

test('Accounting 2.0: detects duplicate posted voucher candidates', () => {
  const report = buildAuthoritativeTrialBalance({
    journals: [
      {
        id: 'j1',
        sourceModule: 'vendor_bill',
        sourceRecordId: 'bill_1',
        branchId: 'b1',
        accountingDate: '2026-12-05',
        status: 'posted',
        totalDebit: 12000,
        totalCredit: 12000,
        lines: [
          { accountId: 'repair_expense', debit: 12000, credit: 0 },
          { accountId: 'vendor_payable', debit: 0, credit: 12000 },
        ],
      },
      {
        id: 'j2',
        sourceModule: 'vendor_bill',
        sourceRecordId: 'bill_2',
        branchId: 'b1',
        accountingDate: '2026-12-05',
        status: 'posted',
        totalDebit: 12000,
        totalCredit: 12000,
        lines: [
          { accountId: 'repair_expense', debit: 12000, credit: 0 },
          { accountId: 'vendor_payable', debit: 0, credit: 12000 },
        ],
      },
    ],
  });

  assert.equal(report.summary.duplicateVoucherCandidatesCount, 1);
  assert.equal(report.duplicateCandidates[0].journalIds.join(','), 'j1,j2');
  assert.equal(report.summary.trialBalanceDifference, 0);
});

test('Accounting 2.0: control-centre API and UI files exist and are wired', () => {
  const apiSrc = fs.readFileSync(path.join(projectRoot, 'src/app/api/accounting/control-centre/route.ts'), 'utf8');
  assert.ok(apiSrc.includes('buildAuthoritativeTrialBalance'));
  assert.ok(apiSrc.includes('hasCompletedAccountingTwoFactor'));

  const uiSrc = fs.readFileSync(path.join(projectRoot, 'src/components/finance-centre/financial-control-centre-card.tsx'), 'utf8');
  assert.ok(uiSrc.includes('/api/accounting/control-centre'));
  assert.ok(uiSrc.includes('Financial Control Centre'));

  const centreSrc = fs.readFileSync(path.join(projectRoot, 'src/components/finance-centre/financial-management-centre.tsx'), 'utf8');
  assert.ok(centreSrc.includes('<FinancialControlCentreCard />'));
});

const {
  buildExpenseBookingEvent,
  buildGrantReceiptEvent,
  buildPurchasePaymentEvent,
  buildAdvanceDisbursementEvent,
} = loadModule('src/lib/accounting/module-event-adapters.ts');
const { runThreeWayReconciliation } = loadModule('src/lib/accounting/three-way-reconciliation.ts');

test('Accounting 2.0 (P2): module adapters produce balanced, deterministic source events', () => {
  const exp = buildExpenseBookingEvent({
    expenseId: 'EXP-101',
    branchId: 'b1',
    accountingDate: '2026-12-10',
    amount: 4500.75,
    expenseAccountId: 'repair_expense',
    creditAccountId: 'hdfc_bank',
  });
  assert.equal(exp.sourceModule, 'expense_booking');
  assert.equal(exp.lines[0].debit, 4500.75);
  assert.equal(exp.lines[1].credit, 4500.75);

  const grant = buildGrantReceiptEvent({
    grantId: 'GR-202',
    branchId: 'b1',
    accountingDate: '2026-12-10',
    amount: 250000,
    bankAccountId: 'hdfc_bank',
    restrictedGrantAccountId: 'science_lab_grant_fund',
    purpose: 'Science Lab Equipment',
  });
  assert.equal(grant.sourceModule, 'grant_receipt');
  assert.equal(grant.lines[1].accountId, 'science_lab_grant_fund');

  const purch = buildPurchasePaymentEvent({
    paymentId: 'PAY-303',
    branchId: 'b1',
    accountingDate: '2026-12-10',
    amount: 15000,
    bankAccountId: 'hdfc_bank',
    vendorPayableOrAssetAccountId: 'vendor_payable',
    alreadyAccruedOnInvoice: true,
  });
  assert.equal(purch.sourceModule, 'purchase_payment');
  assert.equal(purch.lines[0].accountId, 'vendor_payable');

  const adv = buildAdvanceDisbursementEvent({
    advanceId: 'ADV-404',
    branchId: 'b1',
    accountingDate: '2026-12-10',
    amount: 10000,
    advanceReceivableAccountId: 'staff_advance_asset',
    bankOrCashAccountId: 'hdfc_bank',
    employeeName: 'Harpreet Singh',
  });
  assert.equal(adv.sourceModule, 'advance_disbursement');
  assert.equal(adv.lines[0].accountId, 'staff_advance_asset');
});

test('Accounting 2.0 (P3): three-way reconciliation pairs unique matches and quarantines ambiguous candidates', () => {
  const result = runThreeWayReconciliation({
    journals: [
      {
        id: 'j_fee_1',
        sourceModule: 'fee_collection',
        sourceRecordId: 'UTR998877',
        branchId: 'b1',
        accountingDate: '2026-12-08',
        status: 'posted',
        totalDebit: 8500,
        totalCredit: 8500,
      },
      {
        id: 'j_amb_1',
        sourceModule: 'expense_booking',
        sourceRecordId: 'exp_9',
        branchId: 'b1',
        accountingDate: '2026-12-09',
        status: 'posted',
        totalDebit: 1200,
        totalCredit: 1200,
      },
    ],
    tallyRows: [
      {
        id: 't1',
        branchId: 'b1',
        voucherDate: '2026-12-08',
        voucherNumber: 'V-1',
        voucherType: 'Receipt',
        amount: 8500,
      },
      {
        id: 't2',
        branchId: 'b1',
        voucherDate: '2026-12-09',
        voucherNumber: 'V-2',
        voucherType: 'Payment',
        amount: 1200,
      },
      {
        id: 't3',
        branchId: 'b1',
        voucherDate: '2026-12-09',
        voucherNumber: 'V-3',
        voucherType: 'Payment',
        amount: 1200,
      },
    ],
    bankRows: [
      {
        id: 'bk1',
        branchId: 'b1',
        transactionDate: '2026-12-08',
        utrNumber: 'UTR998877',
        creditAmount: 8500,
        debitAmount: 0,
        closingBalance: 458500,
      },
    ],
  });

  assert.equal(result.summary.fullThreeWayMatchedCount, 1);
  assert.equal(result.summary.ambiguousCandidateCount, 1);
  assert.equal(result.summary.statementBankBalance, 458500);
  assert.equal(result.matchedTriplets[0].matchBasis, 'utr');
});

const {
  buildAuthoritativeStatements,
  runContinuousFinancialAudit,
  buildCashFlowForecast,
} = loadModule('src/lib/accounting/statements-and-audit-engine.ts');

test('Accounting 2.0 (P4-P5): unified statements balance, audit gates closing on blockers, and cash flow forecasts', () => {
  const report = buildAuthoritativeTrialBalance({
    journals: [
      {
        id: 'j_fee',
        sourceModule: 'fee_collection',
        sourceRecordId: 'r1',
        branchId: 'b1',
        accountingDate: '2026-12-10',
        status: 'posted',
        totalDebit: 100000,
        totalCredit: 100000,
        lines: [
          { accountId: 'hdfc_bank', debit: 100000, credit: 0 },
          { accountId: 'tuition_fee_income', debit: 0, credit: 100000 },
        ],
      },
      {
        id: 'j_grant',
        sourceModule: 'grant_receipt',
        sourceRecordId: 'g1',
        branchId: 'b1',
        accountingDate: '2026-12-10',
        status: 'posted',
        totalDebit: 50000,
        totalCredit: 50000,
        lines: [
          { accountId: 'hdfc_bank', debit: 50000, credit: 0 },
          { accountId: 'science_grant_fund', category: 'liability', debit: 0, credit: 50000 },
        ],
      },
      {
        id: 'j_exp',
        sourceModule: 'expense_booking',
        sourceRecordId: 'e1',
        branchId: 'b1',
        accountingDate: '2026-12-10',
        status: 'posted',
        totalDebit: 30000,
        totalCredit: 30000,
        lines: [
          { accountId: 'salary_expense', debit: 30000, credit: 0 },
          { accountId: 'hdfc_bank', debit: 0, credit: 30000 },
        ],
      },
    ],
    missingAccountingEntries: 1,
  });

  const statements = buildAuthoritativeStatements(report);
  assert.equal(statements.incomeAndExpenditure.totalIncome, 100000);
  assert.equal(statements.incomeAndExpenditure.totalExpenditure, 30000);
  assert.equal(statements.incomeAndExpenditure.netSurplusOrDeficit, 70000);
  assert.equal(statements.balanceSheet.totalAssets, 120000);
  assert.equal(statements.balanceSheet.totalLiabilitiesAndFunds, 120000);
  assert.equal(statements.balanceSheet.balanceSheetDifference, 0);
  assert.equal(statements.restrictedFunds.length, 1);

  const auditBlocked = runContinuousFinancialAudit(report);
  assert.equal(auditBlocked.canClosePeriod, false);
  assert.equal(auditBlocked.blockerCount, 1);

  const forecast = buildCashFlowForecast({
    report,
    verifiedUpcomingReceipts: 20000,
    verifiedUpcomingPayables: 40000,
  });
  assert.equal(forecast.openingLiquidBankAndCash, 120000);
  assert.equal(forecast.projectedAvailableFunds, 100000);
  assert.equal(forecast.liquidityStatus, 'HEALTHY');
});
