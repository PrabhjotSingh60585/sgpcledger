export type ApprovedSalaryDeletionDecision = 'allowed' | 'not_approved' | 'already_posted';

export function evaluateApprovedSalaryDeletion(
  salary: { status?: unknown } | null | undefined,
  journalExists: boolean,
  accountingEvent?: {
    postingStatus?: unknown;
    status?: unknown;
    journalEntryId?: unknown;
    postedAt?: unknown;
  } | null,
): ApprovedSalaryDeletionDecision {
  if (String(salary?.status || '').toLowerCase() !== 'approved') return 'not_approved';

  const event = accountingEvent || {};
  const isPosted = journalExists ||
    String(event.postingStatus || '').toLowerCase() === 'posted' ||
    String(event.status || '').toLowerCase() === 'posted' ||
    Boolean(event.journalEntryId || event.postedAt);

  return isPosted ? 'already_posted' : 'allowed';
}
