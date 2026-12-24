/**
 * SGPC Ledger — pure Branch Daily Operations exception & source-readiness helpers.
 *
 * Ensures unverified online fee payments and overdue advances (>15 days) are
 * strictly scoped to the active branch keys, and evaluates all contributing
 * financial sources (receipts, expenses, advances, closings, cashbook/golak).
 */

import { format } from 'date-fns';
import { matchesBranchKeys } from '@/lib/branch-alias-resolver';

type BranchScopedRecord = Record<string, unknown> & { branchId?: string; branchCode?: string; userId?: string };

export interface DailyOperationsExceptionsInput<
  R extends BranchScopedRecord = BranchScopedRecord,
  E extends BranchScopedRecord = BranchScopedRecord,
  A extends BranchScopedRecord = BranchScopedRecord,
> {
  studentReceipts: R[];
  todayExpenses: E[];
  advances: A[];
  branchKeys: Set<string> | 'all';
  now?: Date;
}

export function computeBranchOperationsExceptions<
  R extends BranchScopedRecord = BranchScopedRecord,
  E extends BranchScopedRecord = BranchScopedRecord,
  A extends BranchScopedRecord = BranchScopedRecord,
>(input: DailyOperationsExceptionsInput<R, E, A>) {
  const { studentReceipts = [], todayExpenses = [], advances = [], branchKeys } = input;
  const scoped = (row: BranchScopedRecord) => branchKeys === 'all' || matchesBranchKeys(row, branchKeys);

  const unverifiedPayments = studentReceipts.filter(
    (r) =>
      scoped(r) &&
      r.status !== 'cancelled' &&
      r.status !== 'Cancelled' &&
      (r.onlinePaymentStatus === 'pending_verification' ||
        (r.source === 'online_upi' && r.onlinePaymentStatus !== 'verified'))
  );

  const missingAttachments = todayExpenses.filter(
    (e) => !e.proofUrl && !e.receiptUrl && !e.billProofUrl
  );

  const cutoff = new Date(input.now ?? Date.now());
  cutoff.setDate(cutoff.getDate() - 15);
  const cutoffStr = format(cutoff, 'yyyy-MM-dd');

  const overdueAdvances = advances.filter((a) => {
    if (!scoped(a)) return false;
    const aDate = String(a.date || '').slice(0, 10);
    const isApprovedOrCleared = ['Approved', 'Cleared'].includes(String(a.status || ''));
    const isNotSettled = !a.settled && Number(a.balanceRemaining ?? a.amount) > 0;
    return isApprovedOrCleared && isNotSettled && Boolean(aDate) && aDate < cutoffStr;
  });

  return {
    unverifiedPayments,
    missingAttachments,
    overdueAdvances,
    totalAttentionCount: unverifiedPayments.length + missingAttachments.length + overdueAdvances.length,
  };
}

export function evaluateDailyOperationsSources(
  statuses: Record<string, string | undefined> | undefined | null
): 'ready' | 'loading' | 'error' {
  if (!statuses) return 'loading';
  const required = [statuses.studentReceipts, statuses.expenses, statuses.advances];
  const auxiliary = [statuses.dailyClosings, statuses.donations, statuses.golakCounts, statuses.cashBookEntries].filter(
    (s) => s !== undefined
  );
  const all = [...required, ...auxiliary];
  if (all.includes('error')) return 'error';
  if (all.includes('loading')) return 'loading';
  return 'ready';
}
