/**
 * SGPC Ledger — Accounting Management 2.0 (Phases P4 & P5)
 * Unified Financial Statements, Continuous Financial Audit, Closing Gate & Cash Flow Forecast
 *
 * Strictly consumes `TrialBalanceReport` (derived from posted double-entry journals)
 * so PDF, Excel, Print Preview, and Dashboard totals share one calculation source.
 */

import { toPaise, fromPaise } from './finance-integrity-v5';
import type { TrialBalanceAccountRow, TrialBalanceReport } from './trial-balance-engine';
import type { ThreeWayReconciliationResult } from './three-way-reconciliation';

export interface StatementLine {
  accountId: string;
  accountName: string;
  category: string;
  amount: number;
}

export interface AuthoritativeStatements {
  incomeAndExpenditure: {
    incomeLines: StatementLine[];
    expenditureLines: StatementLine[];
    totalIncome: number;
    totalExpenditure: number;
    netSurplusOrDeficit: number;
  };
  balanceSheet: {
    assetLines: StatementLine[];
    liabilityAndFundLines: StatementLine[];
    totalAssets: number;
    totalLiabilitiesAndFunds: number;
    balanceSheetDifference: number;
  };
  restrictedFunds: StatementLine[];
}

export interface ContinuousAuditFinding {
  id: string;
  severity: 'BLOCKER' | 'WARNING' | 'INFO';
  title: string;
  detail: string;
  count: number;
  blocksClosing: boolean;
}

export interface ContinuousAuditSummary {
  canClosePeriod: boolean;
  auditScore: number;
  blockerCount: number;
  warningCount: number;
  findings: ContinuousAuditFinding[];
}

export interface CashFlowForecast {
  openingLiquidBankAndCash: number;
  verifiedUpcomingReceipts: number;
  verifiedUpcomingPayables: number;
  projectedNetCashFlow: number;
  projectedAvailableFunds: number;
  liquidityStatus: 'HEALTHY' | 'TIGHT' | 'DEFICIT';
}

export function buildAuthoritativeStatements(report: TrialBalanceReport): AuthoritativeStatements {
  const incomeLines: StatementLine[] = [];
  const expenditureLines: StatementLine[] = [];
  const assetLines: StatementLine[] = [];
  const liabilityAndFundLines: StatementLine[] = [];
  const restrictedFunds: StatementLine[] = [];

  let totalIncomePaise = 0;
  let totalExpenditurePaise = 0;
  let totalAssetsPaise = 0;
  let totalLiabilitiesPaise = 0;

  for (const acc of report.accounts) {
    if (acc.category === 'income') {
      const amtPaise = toPaise(acc.periodCredit) - toPaise(acc.periodDebit);
      totalIncomePaise += amtPaise;
      incomeLines.push({
        accountId: acc.accountId,
        accountName: acc.accountName,
        category: acc.category,
        amount: fromPaise(amtPaise),
      });
    } else if (acc.category === 'expense') {
      const amtPaise = toPaise(acc.periodDebit) - toPaise(acc.periodCredit);
      totalExpenditurePaise += amtPaise;
      expenditureLines.push({
        accountId: acc.accountId,
        accountName: acc.accountName,
        category: acc.category,
        amount: fromPaise(amtPaise),
      });
    } else if (acc.category === 'bank' || acc.category === 'cash' || acc.category === 'asset') {
      const amtPaise = toPaise(acc.closingDebit) - toPaise(acc.closingCredit);
      totalAssetsPaise += amtPaise;
      assetLines.push({
        accountId: acc.accountId,
        accountName: acc.accountName,
        category: acc.category,
        amount: fromPaise(amtPaise),
      });
    } else {
      const amtPaise = toPaise(acc.closingCredit) - toPaise(acc.closingDebit);
      totalLiabilitiesPaise += amtPaise;
      const line: StatementLine = {
        accountId: acc.accountId,
        accountName: acc.accountName,
        category: acc.category,
        amount: fromPaise(amtPaise),
      };
      liabilityAndFundLines.push(line);
      if (acc.accountId.toLowerCase().includes('grant') || acc.accountName.toLowerCase().includes('grant')) {
        restrictedFunds.push(line);
      }
    }
  }

  const surplusPaise = totalIncomePaise - totalExpenditurePaise;
  const totalLiabilitiesAndFundsPaise = totalLiabilitiesPaise + surplusPaise;

  return {
    incomeAndExpenditure: {
      incomeLines,
      expenditureLines,
      totalIncome: fromPaise(totalIncomePaise),
      totalExpenditure: fromPaise(totalExpenditurePaise),
      netSurplusOrDeficit: fromPaise(surplusPaise),
    },
    balanceSheet: {
      assetLines,
      liabilityAndFundLines,
      totalAssets: fromPaise(totalAssetsPaise),
      totalLiabilitiesAndFunds: fromPaise(totalLiabilitiesAndFundsPaise),
      balanceSheetDifference: fromPaise(totalAssetsPaise - totalLiabilitiesAndFundsPaise),
    },
    restrictedFunds,
  };
}

export function runContinuousFinancialAudit(
  report: TrialBalanceReport,
  threeWay?: ThreeWayReconciliationResult
): ContinuousAuditSummary {
  const findings: ContinuousAuditFinding[] = [];
  const s = report.summary;

  if (toPaise(s.trialBalanceDifference) !== 0) {
    findings.push({
      id: 'tb_imbalance',
      severity: 'BLOCKER',
      title: 'Trial Balance Out of Balance',
      detail: `Closing Debit and Credit totals differ by ₹${s.trialBalanceDifference.toFixed(2)}.`,
      count: 1,
      blocksClosing: true,
    });
  }

  if (s.missingAccountingEntries > 0) {
    findings.push({
      id: 'missing_entries',
      severity: 'BLOCKER',
      title: 'Unposted Source Events / Open Exceptions',
      detail: `${s.missingAccountingEntries} verified operational events or exceptions are not yet posted to the journal.`,
      count: s.missingAccountingEntries,
      blocksClosing: true,
    });
  }

  if (s.duplicateVoucherCandidatesCount > 0) {
    findings.push({
      id: 'duplicate_vouchers',
      severity: 'WARNING',
      title: 'Duplicate Posted Voucher Candidates',
      detail: `${s.duplicateVoucherCandidatesCount} groups of posted journals share branch, date, module, and exact amount.`,
      count: s.duplicateVoucherCandidatesCount,
      blocksClosing: false,
    });
  }

  if (s.unmappedTallyLedgers > 0) {
    findings.push({
      id: 'unmapped_tally',
      severity: 'WARNING',
      title: 'Unmapped Tally Ledgers',
      detail: `${s.unmappedTallyLedgers} Tally ledger names require Chart of Accounts mapping.`,
      count: s.unmappedTallyLedgers,
      blocksClosing: false,
    });
  }

  if (s.bankReconciliationDifference !== null && toPaise(s.bankReconciliationDifference) !== 0) {
    findings.push({
      id: 'bank_recon_diff',
      severity: 'WARNING',
      title: 'Bank Reconciliation Variance',
      detail: `Book bank balance differs from imported statement balance by ₹${s.bankReconciliationDifference.toFixed(2)}.`,
      count: 1,
      blocksClosing: false,
    });
  }

  if (threeWay && threeWay.summary.ambiguousCandidateCount > 0) {
    findings.push({
      id: 'three_way_ambiguous',
      severity: 'WARNING',
      title: 'Ambiguous Three-Way Matches',
      detail: `${threeWay.summary.ambiguousCandidateCount} Tally/Bank candidates could not be paired 1-to-1 automatically.`,
      count: threeWay.summary.ambiguousCandidateCount,
      blocksClosing: false,
    });
  }

  const blockerCount = findings.filter((f) => f.blocksClosing).length;
  const warningCount = findings.filter((f) => f.severity === 'WARNING').length;
  const auditScore = Math.max(0, 100 - blockerCount * 35 - warningCount * 10);

  return {
    canClosePeriod: blockerCount === 0 && s.isCompleteScan,
    auditScore,
    blockerCount,
    warningCount,
    findings,
  };
}

export function buildCashFlowForecast(params: {
  report: TrialBalanceReport;
  verifiedUpcomingReceipts?: number;
  verifiedUpcomingPayables?: number;
}): CashFlowForecast {
  const { report, verifiedUpcomingReceipts = 0, verifiedUpcomingPayables = 0 } = params;

  let cashAndBankPaise = 0;
  let derivedPayablesPaise = 0;
  let derivedReceivablesPaise = 0;

  for (const acc of report.accounts) {
    if (acc.category === 'bank' || acc.category === 'cash') {
      cashAndBankPaise += toPaise(acc.closingDebit) - toPaise(acc.closingCredit);
    } else if (acc.category === 'liability') {
      const liab = toPaise(acc.closingCredit) - toPaise(acc.closingDebit);
      if (liab > 0) derivedPayablesPaise += liab;
    } else if (acc.category === 'asset') {
      const rec = toPaise(acc.closingDebit) - toPaise(acc.closingCredit);
      if (rec > 0) derivedReceivablesPaise += rec;
    }
  }

  const receiptsPaise = toPaise(verifiedUpcomingReceipts) || derivedReceivablesPaise;
  const payablesPaise = toPaise(verifiedUpcomingPayables) || derivedPayablesPaise;
  const netCashFlowPaise = receiptsPaise - payablesPaise;
  const projectedAvailablePaise = cashAndBankPaise + netCashFlowPaise;

  const liquidityStatus: CashFlowForecast['liquidityStatus'] =
    projectedAvailablePaise < 0 ? 'DEFICIT' : projectedAvailablePaise < toPaise(50000) ? 'TIGHT' : 'HEALTHY';

  return {
    openingLiquidBankAndCash: fromPaise(cashAndBankPaise),
    verifiedUpcomingReceipts: fromPaise(receiptsPaise),
    verifiedUpcomingPayables: fromPaise(payablesPaise),
    projectedNetCashFlow: fromPaise(netCashFlowPaise),
    projectedAvailableFunds: fromPaise(projectedAvailablePaise),
    liquidityStatus,
  };
}
