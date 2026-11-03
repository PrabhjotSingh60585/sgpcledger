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
  particulars?: string;
  narration?: string;
  voucherNumber?: string;
  voucherNo?: string;
  chequeOrRefNo?: string;
}): boolean {
  if (String(entry.id || '').startsWith('tdb-')) return true;
  const sourceType = String(entry.sourceType || '').trim().toLowerCase();
  const particulars = String((entry as any).particulars || '').trim().toLowerCase();
  const voucherNumber = String((entry as any).voucherNumber || (entry as any).voucherNo || '').trim().toLowerCase();
  const reference = String((entry as any).chequeOrRefNo || '').trim().toLowerCase();

  // Older BRS imports were saved as sourceType="manual" before the explicit
  // bank_statement marker existed. Their stable AI Accounts narration/voucher
  // prefix is the migration-safe fingerprint; keep them out of posted totals.
  const legacyBankEvidence =
    particulars.startsWith('[ai accounts]') ||
    voucherNumber.startsWith('ai-') ||
    reference.startsWith('ai-bank:');
  if (sourceType === 'bank_statement' || legacyBankEvidence) return false;
  if (sourceType !== 'manual') return false;

  const postingState = String(entry.postingStatus || entry.journalStatus || entry.status || '').trim().toLowerCase();
  return postingState === 'posted' || postingState === 'finalized';
}
