/**
 * Authoritative Financial Accounts Centre Integrity Checker
 *
 * Enforces core accounting invariants across all 10 tabs:
 * 1. Only POSTED server journal entries count toward official balances & Trial Balance.
 * 2. Draft, submitted, approved, rejected, and reversed vouchers are tracked separately.
 * 3. Duplicate (sourceModule + sourceRecordId) postings are flagged immediately.
 * 4. Unbalanced journals (|debit - credit| >= 0.05) are flagged and block verified status.
 * 5. LocalStorage legacy records are surfaced as sync warnings instead of silently mixed.
 */

export interface JournalEntrySummaryInput {
  id: string;
  branchId?: string;
  accountingDate?: string;
  sourceModule?: string;
  sourceRecordId?: string;
  status?: string;
  totalDebit?: number;
  totalCredit?: number;
}

export interface FinancialIntegrityReport {
  isOfficialVerified: boolean;
  postedCount: number;
  draftOrPendingCount: number;
  reversedCount: number;
  postedDebitTotal: number;
  postedCreditTotal: number;
  postedDifference: number;
  isPostedBalanced: boolean;
  unbalancedJournalIds: string[];
  duplicateSourceKeys: string[];
  hasLocalDivergence: boolean;
  warnings: string[];
}

export function isPostedJournalStatus(status?: string | null): boolean {
  return String(status || '').trim().toLowerCase() === 'posted';
}

export function isReversedJournalStatus(status?: string | null): boolean {
  return String(status || '').trim().toLowerCase() === 'reversed';
}

export function computeFinancialIntegrityReport(params: {
  serverJournals: JournalEntrySummaryInput[];
  localVouchersCount?: number;
  localDayBookCount?: number;
  tolerance?: number;
}): FinancialIntegrityReport {
  const {
    serverJournals = [],
    localVouchersCount = 0,
    localDayBookCount = 0,
    tolerance = 0.05,
  } = params;

  let postedCount = 0;
  let draftOrPendingCount = 0;
  let reversedCount = 0;
  let postedDebitTotal = 0;
  let postedCreditTotal = 0;

  const unbalancedJournalIds: string[] = [];
  const sourceCounts = new Map<string, number>();

  for (const j of serverJournals) {
    const debit = Number(j.totalDebit || 0);
    const credit = Number(j.totalCredit || 0);

    if (isPostedJournalStatus(j.status)) {
      postedCount += 1;
      postedDebitTotal += debit;
      postedCreditTotal += credit;

      if (Math.abs(debit - credit) >= tolerance) {
        unbalancedJournalIds.push(j.id);
      }

      if (j.sourceModule && j.sourceRecordId) {
        const key = `${String(j.sourceModule).trim().toLowerCase()}::${String(j.sourceRecordId).trim()}`;
        sourceCounts.set(key, (sourceCounts.get(key) || 0) + 1);
      }
    } else if (isReversedJournalStatus(j.status)) {
      reversedCount += 1;
    } else {
      draftOrPendingCount += 1;
    }
  }

  const duplicateSourceKeys = Array.from(sourceCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([key]) => key);

  const postedDifference = Math.abs(postedDebitTotal - postedCreditTotal);
  const isPostedBalanced = postedDifference < tolerance && unbalancedJournalIds.length === 0;
  const hasLocalDivergence = localVouchersCount > 0 || localDayBookCount > 0;

  const warnings: string[] = [];
  if (unbalancedJournalIds.length > 0) {
    warnings.push(`${unbalancedJournalIds.length} posted journal(s) are unbalanced (Dr ≠ Cr).`);
  }
  if (duplicateSourceKeys.length > 0) {
    warnings.push(`${duplicateSourceKeys.length} duplicate source posting key(s) detected.`);
  }
  if (hasLocalDivergence) {
    warnings.push(
      `Local browser storage contains ${localVouchersCount} voucher(s) and ${localDayBookCount} day-book row(s) not guaranteed to match the server journal.`
    );
  }
  if (draftOrPendingCount > 0) {
    warnings.push(`${draftOrPendingCount} unposted server journal(s) excluded from official balances.`);
  }

  const isOfficialVerified =
    isPostedBalanced && duplicateSourceKeys.length === 0 && !hasLocalDivergence;

  return {
    isOfficialVerified,
    postedCount,
    draftOrPendingCount,
    reversedCount,
    postedDebitTotal,
    postedCreditTotal,
    postedDifference,
    isPostedBalanced,
    unbalancedJournalIds,
    duplicateSourceKeys,
    hasLocalDivergence,
    warnings,
  };
}
