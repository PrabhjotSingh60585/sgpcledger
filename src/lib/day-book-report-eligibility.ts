/**
 * Determines whether a legacy day-book row is eligible for financial statement
 * totals. Tally-imported rows retain their existing import workflow. Manual
 * rows require an explicit final posting marker; bank statement evidence and
 * drafts must never be treated as posted accounting transactions.
 */
export function isDayBookEntryIncludedInFinancialReports(entry: {
  id?: string;
  sourceType?: string;
  postingStatus?: string;
  journalStatus?: string;
  status?: string;
}): boolean {
  if (String(entry.id || '').startsWith('tdb-')) return true;
  if (String(entry.sourceType || '').toLowerCase() !== 'manual') return false;
  const postingState = String(entry.postingStatus || entry.journalStatus || entry.status || '').trim().toLowerCase();
  return postingState === 'posted' || postingState === 'finalized';
}
