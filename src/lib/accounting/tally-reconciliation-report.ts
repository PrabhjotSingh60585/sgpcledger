/**
 * Per-transaction reconciliation report for Tally imports (Phase 3).
 *
 * One row per imported Tally voucher: what the preflight found, what the
 * accountant decided, and which ERP record was linked. The report is the audit
 * trail proving each real transaction was counted once.
 */

import type { TallyPreflightDecision, TallyPreflightDisposition } from './tally-import-preflight';

export type TallyReconciliationVoucherDetail = {
  narration?: string;
  tallyAccounts?: string[];
};

export type TallyReconciliationReportRow = {
  voucherNumber: string;
  tallyDate: string;
  amount: number;
  status: string;
  action: string;
  tallyAccounts: string;
  narration: string;
  erpSource: string;
  erpDate: string;
  erpVoucherNumber: string;
  dateDifferenceDays: string;
  decidedBy: string;
  decidedAt: string;
  notes: string;
};

const STATUS_LABEL: Record<string, string> = {
  exact_match: 'Matched - same date',
  date_shift_match: 'Matched - date shifted',
  new: 'New - will post',
  already_imported: 'Already imported',
  ignored: 'Ignored - not posted',
};

const ACTION_LABEL: Record<TallyPreflightDecision['action'], string> = {
  link: 'Link to existing (ERP date kept)',
  accept_tally_date: 'Tally date adopted',
  post_new: 'Keep both (posted as new)',
  ignore: 'Ignored',
};

function defaultAction(disposition: TallyPreflightDisposition): string {
  if (disposition.status === 'exact_match' || disposition.status === 'date_shift_match') {
    return disposition.keptDate === 'TALLY' ? ACTION_LABEL.accept_tally_date : ACTION_LABEL.link;
  }
  if (disposition.status === 'new') return 'Posted once as a new entry';
  if (disposition.status === 'already_imported') return 'Nothing posted (fingerprint already imported)';
  if (disposition.status === 'ignored') return ACTION_LABEL.ignore;
  return 'Nothing posted';
}

export function buildTallyReconciliationReportRows(
  dispositions: TallyPreflightDisposition[],
  decisions: TallyPreflightDecision[] | undefined | null,
  details?: Map<string, TallyReconciliationVoucherDetail> | Record<string, TallyReconciliationVoucherDetail>
): TallyReconciliationReportRow[] {
  const decisionByFingerprint = new Map<string, TallyPreflightDecision>();
  const decisionByVoucherId = new Map<string, TallyPreflightDecision>();
  for (const decision of decisions || []) {
    if (decision.fingerprint) decisionByFingerprint.set(decision.fingerprint, decision);
    if (decision.voucherId) decisionByVoucherId.set(decision.voucherId, decision);
  }
  const detailFor = (voucherId: string) => {
    if (!details) return undefined;
    return details instanceof Map ? details.get(voucherId) : details[voucherId];
  };

  return dispositions.map(disposition => {
    const decision =
      decisionByFingerprint.get(disposition.fingerprint) || decisionByVoucherId.get(disposition.voucherId);
    const detail = detailFor(disposition.voucherId);
    return {
      voucherNumber: disposition.voucherNumber,
      tallyDate: disposition.date,
      amount: Number(disposition.amount) || 0,
      status: STATUS_LABEL[disposition.status] || disposition.status,
      action: decision ? ACTION_LABEL[decision.action] : defaultAction(disposition),
      tallyAccounts: (detail?.tallyAccounts || []).join(' / '),
      narration: detail?.narration || '',
      erpSource: disposition.matchedEntry?.source || '',
      erpDate: disposition.matchedEntry?.date || '',
      erpVoucherNumber: disposition.matchedEntry?.voucherNumber || disposition.matchedEntry?.key || '',
      dateDifferenceDays:
        disposition.dateDifferenceDays === undefined ? '' : String(disposition.dateDifferenceDays),
      decidedBy: decision?.decidedBy || '',
      decidedAt: decision?.decidedAt || '',
      notes: decision?.reason || disposition.reason,
    };
  });
}

const escapeCsv = (value: unknown): string => `"${String(value ?? '').replace(/"/g, '""')}"`;

export function tallyReconciliationReportCsv(rows: TallyReconciliationReportRow[]): string {
  const headers = [
    'Tally Voucher',
    'Tally Date',
    'Amount (INR)',
    'Reconciliation Status',
    'Accounting Action',
    'Tally Accounts',
    'Narration',
    'Matched ERP Source',
    'ERP Date',
    'ERP Voucher',
    'Date Difference (days)',
    'Decided By',
    'Decided At',
    'Notes',
  ];
  const lines = rows.map(row =>
    [
      row.voucherNumber,
      row.tallyDate,
      row.amount.toFixed(2),
      row.status,
      row.action,
      row.tallyAccounts,
      row.narration,
      row.erpSource,
      row.erpDate,
      row.erpVoucherNumber,
      row.dateDifferenceDays,
      row.decidedBy,
      row.decidedAt,
      row.notes,
    ]
      .map(escapeCsv)
      .join(',')
  );
  return [headers.map(escapeCsv).join(','), ...lines].join('\r\n');
}

export type TallyReconciliationSummary = {
  willPost: number;
  matched: number;
  dateShifted: number;
  alreadyImported: number;
  ignored: number;
  amountWillPost: number;
  amountMatched: number;
};

export function summarizeTallyReconciliation(result: {
  dispositions: TallyPreflightDisposition[];
}): TallyReconciliationSummary {
  const summary: TallyReconciliationSummary = {
    willPost: 0,
    matched: 0,
    dateShifted: 0,
    alreadyImported: 0,
    ignored: 0,
    amountWillPost: 0,
    amountMatched: 0,
  };
  for (const disposition of result.dispositions) {
    if (disposition.status === 'new') {
      summary.willPost += 1;
      summary.amountWillPost += Number(disposition.amount) || 0;
    } else if (disposition.status === 'exact_match' || disposition.status === 'date_shift_match') {
      summary.matched += 1;
      summary.amountMatched += Number(disposition.amount) || 0;
      if (disposition.status === 'date_shift_match') summary.dateShifted += 1;
    } else if (disposition.status === 'already_imported') {
      summary.alreadyImported += 1;
    } else if (disposition.status === 'ignored') {
      summary.ignored += 1;
    }
  }
  return summary;
}
