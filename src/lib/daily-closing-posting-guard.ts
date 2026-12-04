export type DailyClosingPostingRecord = {
  branchId?: unknown;
  closingDate?: unknown;
  status?: unknown;
};

export type DailyClosingPostingDecision = 'open' | 'locked' | 'record_mismatch';

function isCalendarDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function dailyClosingDocumentIdForAccountingPosting(branchId: string, accountingDate: string): string | null {
  const cleanBranchId = String(branchId || '').trim();
  if (!cleanBranchId || cleanBranchId.includes('/') || !isCalendarDateKey(accountingDate)) return null;
  return `CLOSING_${cleanBranchId}_${accountingDate}`;
}

export function evaluateDailyClosingPosting(
  record: DailyClosingPostingRecord | null,
  branchId: string,
  accountingDate: string,
): DailyClosingPostingDecision {
  if (!record) return 'open';
  if (String(record.branchId || '') !== branchId || String(record.closingDate || '') !== accountingDate) {
    return 'record_mismatch';
  }
  return record.status === 'locked' ? 'locked' : 'open';
}
