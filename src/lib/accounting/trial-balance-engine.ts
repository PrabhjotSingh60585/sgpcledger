/**
 * SGPC Ledger — Accounting Management 2.0
 * Authoritative Trial Balance, Financial Control Centre & Drill-Down Engine
 *
 * Strictly consumes posted double-entry journals (`status === 'posted'`) using
 * integer-paise arithmetic to eliminate binary float drift. Never includes
 * draft/pending/demo records in official balances.
 */

import { toPaise, fromPaise } from './finance-integrity-v5';

export type AccountCategory = 'income' | 'expense' | 'asset' | 'liability' | 'bank' | 'cash' | 'equity' | 'unknown';

export interface JournalLineInput {
  accountId: string;
  accountName?: string;
  category?: AccountCategory;
  debit: number;
  credit: number;
  narration?: string;
}

export interface PostedJournalInput {
  id: string;
  eventId?: string | null;
  sourceModule: string;
  sourceRecordId: string;
  branchId: string;
  accountingDate: string;
  narration?: string;
  status: string;
  isDemo?: boolean;
  totalDebit: number;
  totalCredit: number;
  lines?: JournalLineInput[];
}

export interface OpeningBalanceInput {
  accountId: string;
  accountName?: string;
  category?: AccountCategory;
  openingDebit: number;
  openingCredit: number;
}

export interface TrialBalanceAccountRow {
  accountId: string;
  accountName: string;
  category: AccountCategory;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
  netBalance: number;
  entryCount: number;
  journalIds: string[];
}

export interface DuplicateVoucherCandidate {
  fingerprint: string;
  branchId: string;
  accountingDate: string;
  sourceModule: string;
  amount: number;
  journalIds: string[];
  reason: string;
}

export interface FinancialControlCentreSummary {
  totalIncome: number;
  totalExpenditure: number;
  netSurplusOrDeficit: number;
  bookBankBalance: number;
  statementBankBalance: number | null;
  bankReconciliationDifference: number | null;
  missingAccountingEntries: number;
  unmappedTallyLedgers: number;
  duplicateVoucherCandidatesCount: number;
  trialBalanceDebitTotal: number;
  trialBalanceCreditTotal: number;
  trialBalanceDifference: number;
  postedJournalCount: number;
  isCompleteScan: boolean;
}

export interface ControlCentreDrillDown {
  metric: string;
  formula: string;
  totalAmount: number;
  recordCount: number;
  records: Array<{
    journalId: string;
    accountingDate: string;
    sourceModule: string;
    sourceRecordId: string;
    branchId: string;
    narration: string;
    amount: number;
  }>;
}

export interface TrialBalanceReport {
  summary: FinancialControlCentreSummary;
  accounts: TrialBalanceAccountRow[];
  duplicateCandidates: DuplicateVoucherCandidate[];
  drillDowns: Record<string, ControlCentreDrillDown>;
}

export function inferAccountCategory(accountId: string, explicit?: AccountCategory): AccountCategory {
  if (explicit && explicit !== 'unknown') return explicit;
  const key = String(accountId || '').toLowerCase();
  if (key.includes('bank') || key.includes('hdfc') || key.includes('sbi') || key.includes('icici') || key.includes('pnb')) {
    return 'bank';
  }
  if (key.includes('cash') || key.includes('petty')) return 'cash';
  if (key.includes('income') || key.includes('fee') || key.includes('grant') || key.includes('donation') || key.includes('receipt') || key.includes('revenue')) {
    return 'income';
  }
  if (key.includes('expense') || key.includes('salary') || key.includes('wage') || key.includes('repair') || key.includes('fuel') || key.includes('purchase') || key.includes('utility')) {
    return 'expense';
  }
  if (key.includes('payable') || key.includes('liability') || key.includes('tds') || key.includes('epf') || key.includes('esi')) {
    return 'liability';
  }
  if (key.includes('asset') || key.includes('advance') || key.includes('receivable') || key.includes('fdr')) {
    return 'asset';
  }
  return 'unknown';
}

export function buildAuthoritativeTrialBalance(params: {
  journals: PostedJournalInput[];
  openingBalances?: OpeningBalanceInput[];
  statementBankBalance?: number | null;
  missingAccountingEntries?: number;
  unmappedTallyLedgers?: number;
  isCompleteScan?: boolean;
}): TrialBalanceReport {
  const {
    journals,
    openingBalances = [],
    statementBankBalance = null,
    missingAccountingEntries = 0,
    unmappedTallyLedgers = 0,
    isCompleteScan = true,
  } = params;

  const accountMap = new Map<
    string,
    {
      accountId: string;
      accountName: string;
      category: AccountCategory;
      openingDebitPaise: number;
      openingCreditPaise: number;
      periodDebitPaise: number;
      periodCreditPaise: number;
      entryCount: number;
      journalIds: Set<string>;
    }
  >();

  const ensureAccount = (accountId: string, accountName?: string, category?: AccountCategory) => {
    const id = String(accountId || 'unmapped').trim() || 'unmapped';
    let row = accountMap.get(id);
    if (!row) {
      row = {
        accountId: id,
        accountName: String(accountName || id),
        category: inferAccountCategory(id, category),
        openingDebitPaise: 0,
        openingCreditPaise: 0,
        periodDebitPaise: 0,
        periodCreditPaise: 0,
        entryCount: 0,
        journalIds: new Set<string>(),
      };
      accountMap.set(id, row);
    }
    return row;
  };

  for (const ob of openingBalances) {
    const row = ensureAccount(ob.accountId, ob.accountName, ob.category);
    row.openingDebitPaise += toPaise(ob.openingDebit);
    row.openingCreditPaise += toPaise(ob.openingCredit);
  }

  const fingerprintBuckets = new Map<string, PostedJournalInput[]>();
  const incomeRecords: ControlCentreDrillDown['records'] = [];
  const expenseRecords: ControlCentreDrillDown['records'] = [];
  const bankRecords: ControlCentreDrillDown['records'] = [];

  let totalIncomePaise = 0;
  let totalExpenditurePaise = 0;
  let bookBankBalancePaise = 0;
  let postedJournalCount = 0;

  for (const journal of journals) {
    if (!journal || journal.status !== 'posted' || journal.isDemo === true) continue;
    postedJournalCount += 1;

    const amtPaise = toPaise(journal.totalDebit);
    const fp = `${journal.branchId}|${journal.accountingDate}|${journal.sourceModule}|${amtPaise}`;
    const bucket = fingerprintBuckets.get(fp) || [];
    bucket.push(journal);
    fingerprintBuckets.set(fp, bucket);

    const lines = Array.isArray(journal.lines) && journal.lines.length > 0
      ? journal.lines
      : [
          {
            accountId: `${journal.sourceModule || 'general'}_debit`,
            debit: journal.totalDebit,
            credit: 0,
          },
          {
            accountId: `${journal.sourceModule || 'general'}_credit`,
            debit: 0,
            credit: journal.totalCredit,
          },
        ];

    for (const line of lines) {
      const debitPaise = toPaise(line.debit);
      const creditPaise = toPaise(line.credit);
      const acc = ensureAccount(line.accountId, line.accountName, line.category);
      acc.periodDebitPaise += debitPaise;
      acc.periodCreditPaise += creditPaise;
      acc.entryCount += 1;
      acc.journalIds.add(journal.id);

      if (acc.category === 'income') {
        const netIncomePaise = creditPaise - debitPaise;
        totalIncomePaise += netIncomePaise;
        if (netIncomePaise !== 0) {
          incomeRecords.push({
            journalId: journal.id,
            accountingDate: journal.accountingDate,
            sourceModule: journal.sourceModule,
            sourceRecordId: journal.sourceRecordId,
            branchId: journal.branchId,
            narration: line.narration || journal.narration || '',
            amount: fromPaise(netIncomePaise),
          });
        }
      } else if (acc.category === 'expense') {
        const netExpensePaise = debitPaise - creditPaise;
        totalExpenditurePaise += netExpensePaise;
        if (netExpensePaise !== 0) {
          expenseRecords.push({
            journalId: journal.id,
            accountingDate: journal.accountingDate,
            sourceModule: journal.sourceModule,
            sourceRecordId: journal.sourceRecordId,
            branchId: journal.branchId,
            narration: line.narration || journal.narration || '',
            amount: fromPaise(netExpensePaise),
          });
        }
      } else if (acc.category === 'bank') {
        const netBankPaise = debitPaise - creditPaise;
        bookBankBalancePaise += netBankPaise;
        if (netBankPaise !== 0) {
          bankRecords.push({
            journalId: journal.id,
            accountingDate: journal.accountingDate,
            sourceModule: journal.sourceModule,
            sourceRecordId: journal.sourceRecordId,
            branchId: journal.branchId,
            narration: line.narration || journal.narration || '',
            amount: fromPaise(netBankPaise),
          });
        }
      }
    }
  }

  // Include opening balances for bank accounts in bookBankBalancePaise
  for (const row of accountMap.values()) {
    if (row.category === 'bank') {
      bookBankBalancePaise += row.openingDebitPaise - row.openingCreditPaise;
    }
  }

  let tbDebitTotalPaise = 0;
  let tbCreditTotalPaise = 0;
  const accounts: TrialBalanceAccountRow[] = [];

  for (const acc of accountMap.values()) {
    const netClosingPaise =
      acc.openingDebitPaise -
      acc.openingCreditPaise +
      (acc.periodDebitPaise - acc.periodCreditPaise);
    const closingDebitPaise = netClosingPaise > 0 ? netClosingPaise : 0;
    const closingCreditPaise = netClosingPaise < 0 ? Math.abs(netClosingPaise) : 0;

    tbDebitTotalPaise += closingDebitPaise;
    tbCreditTotalPaise += closingCreditPaise;

    accounts.push({
      accountId: acc.accountId,
      accountName: acc.accountName,
      category: acc.category,
      openingDebit: fromPaise(acc.openingDebitPaise),
      openingCredit: fromPaise(acc.openingCreditPaise),
      periodDebit: fromPaise(acc.periodDebitPaise),
      periodCredit: fromPaise(acc.periodCreditPaise),
      closingDebit: fromPaise(closingDebitPaise),
      closingCredit: fromPaise(closingCreditPaise),
      netBalance: fromPaise(netClosingPaise),
      entryCount: acc.entryCount,
      journalIds: Array.from(acc.journalIds),
    });
  }

  accounts.sort((a, b) => a.accountId.localeCompare(b.accountId));

  const duplicateCandidates: DuplicateVoucherCandidate[] = [];
  for (const [fp, bucket] of fingerprintBuckets.entries()) {
    if (bucket.length > 1) {
      duplicateCandidates.push({
        fingerprint: fp,
        branchId: bucket[0].branchId,
        accountingDate: bucket[0].accountingDate,
        sourceModule: bucket[0].sourceModule,
        amount: bucket[0].totalDebit,
        journalIds: bucket.map((j) => j.id),
        reason: `${bucket.length} posted journals share branch, date, module, and exact amount.`,
      });
    }
  }

  const trialBalanceDifferencePaise = tbDebitTotalPaise - tbCreditTotalPaise;
  const bookBankBalance = fromPaise(bookBankBalancePaise);
  const bankReconciliationDifference =
    statementBankBalance !== null && Number.isFinite(statementBankBalance)
      ? fromPaise(bookBankBalancePaise - toPaise(statementBankBalance))
      : null;

  const summary: FinancialControlCentreSummary = {
    totalIncome: fromPaise(totalIncomePaise),
    totalExpenditure: fromPaise(totalExpenditurePaise),
    netSurplusOrDeficit: fromPaise(totalIncomePaise - totalExpenditurePaise),
    bookBankBalance,
    statementBankBalance,
    bankReconciliationDifference,
    missingAccountingEntries,
    unmappedTallyLedgers,
    duplicateVoucherCandidatesCount: duplicateCandidates.length,
    trialBalanceDebitTotal: fromPaise(tbDebitTotalPaise),
    trialBalanceCreditTotal: fromPaise(tbCreditTotalPaise),
    trialBalanceDifference: fromPaise(trialBalanceDifferencePaise),
    postedJournalCount,
    isCompleteScan,
  };

  const drillDowns: Record<string, ControlCentreDrillDown> = {
    totalIncome: {
      metric: 'Total Income',
      formula: 'SUM(posted credit - debit across income accounts)',
      totalAmount: summary.totalIncome,
      recordCount: incomeRecords.length,
      records: incomeRecords.slice(0, 100),
    },
    totalExpenditure: {
      metric: 'Total Expenditure',
      formula: 'SUM(posted debit - credit across expense accounts)',
      totalAmount: summary.totalExpenditure,
      recordCount: expenseRecords.length,
      records: expenseRecords.slice(0, 100),
    },
    bookBankBalance: {
      metric: 'Book Bank Balance',
      formula: 'Opening Bank Balance + SUM(posted bank debits - credits)',
      totalAmount: summary.bookBankBalance,
      recordCount: bankRecords.length,
      records: bankRecords.slice(0, 100),
    },
  };

  return {
    summary,
    accounts,
    duplicateCandidates,
    drillDowns,
  };
}
