/**
 * A10 — Cross-Module Transaction & Record Lineage Inspector
 * Read-only tracer connecting Source -> Evidence -> Workflow/Approval ->
 * Accounting Entry -> Bank/BRS Reconciliation -> Report Inclusion.
 * Never fabricates matches or mutates records.
 */

export type LineageStageStatus = 'VERIFIED' | 'PENDING' | 'UNMATCHED' | 'NOT_APPLICABLE';

export interface LineageNode {
  stage: 'SOURCE' | 'EVIDENCE' | 'APPROVAL' | 'ACCOUNTING' | 'RECONCILIATION' | 'REPORTING';
  label: string;
  status: LineageStageStatus;
  recordId?: string;
  detail: string;
  route?: string;
}

export interface RecordLineageTrace {
  sourceModule: 'fee' | 'expense' | 'salary' | 'advance' | 'purchase' | 'voucher';
  sourceId: string;
  branchId: string;
  amount: number;
  nodes: LineageNode[];
  isOrphaned: boolean;
}

export function resolveRecordLineage({
  sourceModule,
  record,
  authorizedBranchId,
  journalEntries = [],
  bankTransactions = [],
}: {
  sourceModule: RecordLineageTrace['sourceModule'];
  record: Record<string, any>;
  authorizedBranchId: string;
  journalEntries?: Array<Record<string, any>>;
  bankTransactions?: Array<Record<string, any>>;
}): RecordLineageTrace {
  const recBranch = String(record?.branchId || authorizedBranchId).trim();
  if (authorizedBranchId && authorizedBranchId !== 'ALL' && recBranch !== authorizedBranchId) {
    throw new Error(`Cross-branch lineage access denied (${recBranch} !== ${authorizedBranchId}).`);
  }

  const sourceId = String(record?.id || '');
  const amount = Number(record?.amountPaid ?? record?.netSalary ?? record?.amount ?? 0) || 0;
  const hasEvidence = Boolean(
    record?.billUrl || record?.receiptUrl || record?.utr || record?.transactionId || record?.evidenceUrl
  );
  const statusStr = String(record?.status || '').toLowerCase();
  const isApproved = ['approved', 'paid', 'disbursed', 'sanctioned', 'posted', 'settled'].includes(statusStr);

  const matchedJournal = journalEntries.find(
    (j) =>
      String(j?.sourceId || '') === sourceId ||
      String(j?.referenceId || '') === sourceId ||
      (record?.voucherNo && String(j?.voucherNo || '') === String(record.voucherNo))
  );

  const matchedBank = bankTransactions.find(
    (b) =>
      (record?.utr && String(b?.utr || b?.reference || '').trim() === String(record.utr).trim()) ||
      String(b?.matchedSourceId || '') === sourceId
  );

  const nodes: LineageNode[] = [
    {
      stage: 'SOURCE',
      label: `Source (${sourceModule.toUpperCase()})`,
      status: sourceId ? 'VERIFIED' : 'UNMATCHED',
      recordId: sourceId,
      detail: `${sourceModule} #${record?.receiptNumber || record?.voucherNo || sourceId} · ₹${amount.toLocaleString('en-IN')}`,
    },
    {
      stage: 'EVIDENCE',
      label: 'Supporting Evidence / UTR',
      status: hasEvidence ? 'VERIFIED' : 'PENDING',
      detail: hasEvidence ? `Ref: ${record?.utr || record?.transactionId || 'Attached document'}` : 'No invoice/UTR attached',
    },
    {
      stage: 'APPROVAL',
      label: 'Workflow & Sanction Chain',
      status: isApproved ? 'VERIFIED' : 'PENDING',
      detail: `Current status: ${record?.status || 'Draft'}`,
    },
    {
      stage: 'ACCOUNTING',
      label: 'Ledger / Journal Posting',
      status: matchedJournal ? 'VERIFIED' : isApproved ? 'UNMATCHED' : 'PENDING',
      recordId: matchedJournal?.id,
      detail: matchedJournal ? `Journal #${matchedJournal.voucherNo || matchedJournal.id}` : 'No linked journal entry',
      route: '/dashboard/accounts?tab=day_book',
    },
    {
      stage: 'RECONCILIATION',
      label: 'Bank / BRS Match',
      status: matchedBank ? 'VERIFIED' : String(record?.paymentMode || '').toLowerCase() === 'cash' ? 'NOT_APPLICABLE' : 'UNMATCHED',
      recordId: matchedBank?.id,
      detail: matchedBank
        ? `Matched Bank Txn #${matchedBank.id}`
        : String(record?.paymentMode || '').toLowerCase() === 'cash'
          ? 'Cash transaction (covered by Daily Closing custody)'
          : 'Unmatched in bank statement',
      route: '/dashboard/brs',
    },
    {
      stage: 'REPORTING',
      label: 'Report Snapshot Inclusion',
      status: isApproved ? 'VERIFIED' : 'PENDING',
      detail: isApproved ? 'Eligible for authoritative PDF/Excel reports' : 'Excluded from finalized reports until approved/posted',
      route: '/dashboard/reports',
    },
  ];

  const isOrphaned = isApproved && !matchedJournal;
  return { sourceModule, sourceId, branchId: recBranch, amount, nodes, isOrphaned };
}
