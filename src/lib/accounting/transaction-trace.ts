/**
 * Universal transaction trace — deterministic, rule-based lineage for fees, salaries,
 * purchases, grants, advances, budgets and accounting vouchers.
 *
 * No AI, no network calls. Every stage state comes from evidence that the caller supplies.
 */

export type TransactionKind = 'fee' | 'salary' | 'purchase' | 'grant' | 'advance' | 'budget' | 'voucher';

export type TraceStageState = 'complete' | 'pending' | 'failed' | 'not_linked' | 'not_applicable';

/** Evidence for one stage. A caller passes only what it can prove. */
export interface TraceEvidence {
  recordId?: string | null;
  amount?: number | null;
  at?: string | null;
  note?: string | null;
  failed?: boolean;
  state?: TraceStageState;
}

export interface TraceStage {
  key: string;
  label: string;
  requirement: string;
  state: TraceStageState;
  recordId: string | null;
  amount: number | null;
  difference: number | null;
  note: string | null;
}

export interface TransactionTrace {
  kind: TransactionKind;
  reference: string;
  amount: number;
  stages: TraceStage[];
  completeCount: number;
  openCount: number;
  exceptions: string[];
  reconciled: boolean;
}

export interface StageDefinition {
  key: string;
  label: string;
  requirement: string;
  checksAmount?: boolean;
}

export const AMOUNT_TOLERANCE = 0.01;

export const TRANSACTION_KIND_LABELS: Record<TransactionKind, string> = {
  fee: 'Fee collection',
  salary: 'Salary payment',
  purchase: 'Purchase',
  grant: 'Grant receipt',
  advance: 'Staff advance',
  budget: 'Budget line',
  voucher: 'Accounting voucher',
};

const STAGE_CATALOGUE: Record<TransactionKind, StageDefinition[]> = {
  fee: [
    { key: 'collection', label: 'Collection accepted', requirement: 'Counter or portal record of the receipt', checksAmount: true },
    { key: 'summary', label: 'Counter summary', requirement: 'Day-close summary includes the receipt' },
    { key: 'settlement', label: 'Bank or gateway settlement', requirement: 'Settlement advice reconciles the receipt', checksAmount: true },
    { key: 'voucher', label: 'Accounting voucher', requirement: 'Balanced journal voucher for the collection', checksAmount: true },
    { key: 'tally', label: 'Tally reconciliation', requirement: 'Voucher matched one-to-one with Tally' },
  ],
  salary: [
    { key: 'calculation', label: 'Salary calculation', requirement: 'Pay bill for the month with deductions', checksAmount: true },
    { key: 'attendance', label: 'Attendance records', requirement: 'Attendance and leave records for every employee' },
    { key: 'approval', label: 'Required approvals', requirement: 'Pay bill approved by the authorised officer' },
    { key: 'disbursement', label: 'Bank disbursement', requirement: 'Bank advice for the salary transfer', checksAmount: true },
    { key: 'voucher', label: 'Accounting voucher', requirement: 'Balanced payroll journal voucher', checksAmount: true },
    { key: 'tally', label: 'Tally reconciliation', requirement: 'Voucher matched one-to-one with Tally' },
  ],
  purchase: [
    { key: 'order', label: 'Purchase order', requirement: 'Approved purchase order for the supplier' },
    { key: 'bill', label: 'Bill and receipt', requirement: 'Vendor bill with goods receipt', checksAmount: true },
    { key: 'approval', label: 'Sanction', requirement: 'Sanction within the delegated purchase limit' },
    { key: 'payment', label: 'Payment', requirement: 'Bank or cash payment advice', checksAmount: true },
    { key: 'voucher', label: 'Accounting voucher', requirement: 'Balanced vendor bill and payment voucher', checksAmount: true },
    { key: 'tally', label: 'Tally reconciliation', requirement: 'Voucher matched one-to-one with Tally' },
  ],
  grant: [
    { key: 'sanction', label: 'Grant sanction', requirement: 'Sanction letter from the granting authority', checksAmount: true },
    { key: 'receipt', label: 'Receipt', requirement: 'Bank credit advice for the grant', checksAmount: true },
    { key: 'utilisation', label: 'Utilisation', requirement: 'Utilisation certificate for the grant' },
    { key: 'voucher', label: 'Accounting voucher', requirement: 'Balanced grant journal voucher', checksAmount: true },
    { key: 'tally', label: 'Tally reconciliation', requirement: 'Voucher matched one-to-one with Tally' },
  ],
  advance: [
    { key: 'sanction', label: 'Advance sanction', requirement: 'Sanction by the authorised officer', checksAmount: true },
    { key: 'issue', label: 'Advance issue', requirement: 'Payment advice for the advance', checksAmount: true },
    { key: 'settlement', label: 'Settlement', requirement: 'Settlement against bills or recovery from salary' },
    { key: 'voucher', label: 'Accounting voucher', requirement: 'Balanced advance journal voucher', checksAmount: true },
    { key: 'tally', label: 'Tally reconciliation', requirement: 'Voucher matched one-to-one with Tally' },
  ],
  budget: [
    { key: 'allocation', label: 'Budget allocation', requirement: 'Approved budget head for the period', checksAmount: true },
    { key: 'commitment', label: 'Commitment', requirement: 'Commitment recorded against the head', checksAmount: true },
    { key: 'actual', label: 'Actual expenditure', requirement: 'Posted expenditure against the head', checksAmount: true },
    { key: 'variance', label: 'Variance check', requirement: 'Variance within the approved limit' },
  ],
  voucher: [
    { key: 'source', label: 'Source event', requirement: 'Source record from the originating module', checksAmount: true },
    { key: 'rule', label: 'Accounting rule', requirement: 'Active rule version that generated the voucher' },
    { key: 'voucher', label: 'Journal voucher', requirement: 'Balanced journal voucher', checksAmount: true },
    { key: 'period', label: 'Period lock', requirement: 'Accounting period open at the posting date' },
    { key: 'reconciliation', label: 'Reconciliation', requirement: 'Voucher matched to a bank or Tally record' },
  ],
};

export function stagesForKind(kind: TransactionKind): StageDefinition[] {
  return STAGE_CATALOGUE[kind];
}

export const STAGE_STATE_LABELS: Record<TraceStageState, string> = {
  complete: 'Verified',
  pending: 'Pending',
  failed: 'Failed',
  not_linked: 'Not linked',
  not_applicable: 'Not applicable',
};

export function formatTraceAmount(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safe * 100) / 100;
  return `₹${rounded.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function checkJournalBalance(
  lines: Array<{ debit?: number; credit?: number }> | null | undefined,
): { balanced: boolean; debit: number; credit: number; difference: number } {
  if (!lines || lines.length === 0) {
    return { balanced: false, debit: 0, credit: 0, difference: 0 };
  }
  const debit = lines.reduce((total, line) => total + Number(line.debit || 0), 0);
  const credit = lines.reduce((total, line) => total + Number(line.credit || 0), 0);
  const difference = Math.round((debit - credit) * 100) / 100;
  return { balanced: Math.abs(difference) < AMOUNT_TOLERANCE, debit, credit, difference };
}

/**
 * Builds the trace for one transaction. A stage is only "Verified" when the caller
 * supplies evidence for it, so a missing link is always reported, never assumed.
 */
export function buildTransactionTrace(input: {
  kind: TransactionKind;
  reference: string;
  amount: number;
  evidence?: Partial<Record<string, TraceEvidence>>;
}): TransactionTrace {
  const amount = Number.isFinite(input.amount) ? input.amount : 0;
  const evidence = input.evidence || {};

  const stages: TraceStage[] = stagesForKind(input.kind).map((definition) => {
    const supplied = evidence[definition.key];
    const base: TraceStage = {
      key: definition.key,
      label: definition.label,
      requirement: definition.requirement,
      state: 'not_linked',
      recordId: supplied?.recordId ?? null,
      amount: typeof supplied?.amount === 'number' ? supplied.amount : null,
      difference: null,
      note: supplied?.note ?? null,
    };

    if (!supplied) {
      return { ...base, note: base.note || 'No linked record is attached to this transaction.' };
    }
    if (supplied.failed) {
      return { ...base, state: 'failed', note: base.note || 'This stage reported a failure.' };
    }
    if (supplied.state) {
      return { ...base, state: supplied.state };
    }

    const stageAmount = typeof supplied.amount === 'number' ? supplied.amount : null;
    if (definition.checksAmount && stageAmount !== null) {
      const difference = Math.round((stageAmount - amount) * 100) / 100;
      if (Math.abs(difference) > AMOUNT_TOLERANCE) {
        return {
          ...base,
          state: 'failed',
          difference,
          note: base.note || `Amount differs from this transaction by ${formatTraceAmount(Math.abs(difference))}.`,
        };
      }
    }

    if (!supplied.recordId) {
      return { ...base, state: 'not_linked', note: base.note || 'No linked record is attached to this transaction.' };
    }

    return { ...base, state: 'complete' };
  });

  const exceptions = stages
    .filter((stage) => stage.state === 'failed')
    .map((stage) => `${stage.label}: ${stage.note || 'Stage failed.'}`);
  const completeCount = stages.filter((stage) => stage.state === 'complete').length;
  const openCount = stages.filter(
    (stage) => stage.state === 'pending' || stage.state === 'not_linked' || stage.state === 'failed',
  ).length;

  return {
    kind: input.kind,
    reference: input.reference,
    amount,
    stages,
    completeCount,
    openCount,
    exceptions,
    reconciled: exceptions.length === 0 && openCount === 0,
  };
}

/** Maps an accounting source module to the transaction family it belongs to. */
export function kindForModule(module: string): TransactionKind {
  const value = String(module || '').toLowerCase();
  if (value.startsWith('budget')) return 'budget';
  if (value.startsWith('fee') || value === 'cash_bank_deposit' || value === 'other_income') return 'fee';
  if (value.startsWith('payroll')) return 'salary';
  if (value.startsWith('advance')) return 'advance';
  if (value === 'grant_receipt') return 'grant';
  if (['vendor_bill', 'bill_payment', 'purchase_payment', 'inventory_asset_recognition'].includes(value)) return 'purchase';
  return 'voucher';
}
