import type { Advance, CashBookEntry, Expense } from './types';

export type DailyClosingBranchScope = 'all' | Set<string>;
type DateNormalizer = (value: unknown) => string;
type BranchMatcher = (row: { branchId?: string | null; createdBy?: string | null; userId?: string | null }, keys: Set<string>) => boolean;
type CashModeMatcher = (value?: unknown) => boolean;

export function selectDailyClosingExpenses(
  rows: readonly Expense[],
  branchScope: DailyClosingBranchScope,
  closingDate: string,
  normalizeDate: DateNormalizer,
  matchesBranch: BranchMatcher,
): Expense[] {
  return rows.filter((row) =>
    row.status === 'Approved' &&
    Boolean(String(row.branchId || '').trim()) &&
    normalizeDate(row.date) === closingDate &&
    (branchScope === 'all' || matchesBranch(row, branchScope))
  );
}

export function selectDailyClosingAdvances(
  rows: readonly Advance[],
  branchScope: DailyClosingBranchScope,
  closingDate: string,
  normalizeDate: DateNormalizer,
  matchesBranch: BranchMatcher,
): Advance[] {
  return rows.filter((row) =>
    row.status === 'Approved' &&
    Boolean(String(row.branchId || '').trim()) &&
    normalizeDate(row.date) === closingDate &&
    (branchScope === 'all' || matchesBranch(row, branchScope))
  );
}

export function selectDailyClosingCashBookReceipts(
  rows: readonly CashBookEntry[],
  branchScope: DailyClosingBranchScope,
  closingDate: string,
  normalizeDate: DateNormalizer,
  matchesBranch: BranchMatcher,
  isCashMode: CashModeMatcher,
): CashBookEntry[] {
  return rows.filter((row) => {
    const status = String(row.status || '').toLowerCase();
    if (['cancelled', 'rejected', 'deleted', 'void', 'reversed'].includes(status)) return false;
    if (!String(row.branchId || '').trim()) return false;
    if (branchScope !== 'all' && !matchesBranch(row, branchScope)) return false;

    const entryType = String(row.entryType || (row as any).type || '').toLowerCase();
    if (entryType !== 'receipt' && entryType !== 'credit') return false;

    const paymentMode = row.paymentMode || (row as any).mode;
    if (paymentMode && !isCashMode(paymentMode)) return false;
    if (String(row.internalReference || '').startsWith('BANK-IMPORT:')) return false;

    return normalizeDate(row.entryDate || (row as any).date || row.createdAt) === closingDate;
  });
}
