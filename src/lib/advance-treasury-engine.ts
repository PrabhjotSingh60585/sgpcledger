/**
 * SGPC Ledger — Admin Advances Management: Treasury, Recovery & Audit Engine
 *
 * Pure, framework-free P0/P1 engine implementing:
 * - Integer paise arithmetic (no floating-point drift, no clamping negative balances)
 * - Six independent lifecycle dimensions (Request, Funding, Utilization, Recovery, Reconciliation, Closure)
 * - Exact balance definitions (sanctioned, reserved, released, utilization, refund, payroll recovery, outstanding)
 * - Policy-based aging on verified outstanding releases (excluding approved-unreleased)
 * - Period roll-forward & dynamic Indian Fiscal Year bounds
 * - Destructive deletion guard (Draft-only)
 */

import type { Advance, Expense } from './types';

export type RequestLifecycleState =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Returned'
  | 'Rejected'
  | 'Sanctioned'
  | 'Cancelled';

export type FundingLifecycleState =
  | 'Not prepared'
  | 'Prepared'
  | 'First signed'
  | 'Dual authorized'
  | 'Posting pending'
  | 'Posted'
  | 'Posting failed'
  | 'Payment verified';

export type UtilizationLifecycleState =
  | 'Not submitted'
  | 'Evidence submitted'
  | 'Under review'
  | 'Approved'
  | 'Returned'
  | 'Disputed';

export type RecoveryLifecycleState =
  | 'Not due'
  | 'Due'
  | 'Overdue'
  | 'Recovery scheduled'
  | 'Partially recovered'
  | 'Recovered';

export type ReconciliationLifecycleState =
  | 'Unposted'
  | 'Posted unmatched'
  | 'Matched'
  | 'Discrepancy'
  | 'Reversed';

export type ClosureLifecycleState =
  | 'Open'
  | 'Partially settled'
  | 'Settlement pending verification'
  | 'Settled'
  | 'Legacy closure unverified'
  | 'Reopened';

export type AgingBucket =
  | 'Not applicable'
  | 'Not yet due'
  | '1-15 days'
  | '16-30 days'
  | '31-60 days'
  | '61-90 days'
  | '90+ days'
  | 'Missing due date';

export interface FundingInstructionSummary {
  id: string;
  advanceId?: string;
  advanceSummaryId?: string;
  branchId?: string;
  status: string;
  amount: number;
  fundingBankId?: string;
  voucherNumber?: string;
  tallyReconciled?: boolean;
  paymentVerified?: boolean;
  releasedAt?: string;
  updatedAt?: string;
}

export interface AdvanceTreasuryProjection {
  advanceId: string;
  branchId: string;
  financialYear: string;
  isManualCreditOrOpening: boolean;
  requestState: RequestLifecycleState;
  fundingState: FundingLifecycleState;
  utilizationState: UtilizationLifecycleState;
  recoveryState: RecoveryLifecycleState;
  reconciliationState: ReconciliationLifecycleState;
  closureState: ClosureLifecycleState;
  requestedPaise: number;
  sanctionedPaise: number;
  reservedPaise: number;
  releasedPaise: number;
  sanctionedNotReleasedPaise: number;
  availableToPreparePaise: number;
  eligibleUtilizationPaise: number;
  pendingUtilizationPaise: number;
  verifiedRefundPaise: number;
  verifiedPayrollRecoveryPaise: number;
  scheduledPayrollRecoveryPaise: number;
  outstandingPaise: number;
  isNegativeException: boolean;
  daysOverdue: number | null;
  agingBucket: AgingBucket;
}

export function toPaise(amount: number | string | null | undefined): number {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export type AdvanceWithTreasuryFields = Advance;
export type ExpenseWithTreasuryFields = Partial<Expense> & { verified?: boolean };

export function isManualCreditOrOpeningAdvance(advance: Partial<Advance>): boolean {
  return Boolean(
    advance.type === 'manual_credit' ||
      advance.isManualCredit ||
      advance.budget === 'Opening Balance' ||
      advance.description === 'Bank Opening Balance' ||
      (advance.purpose && /opening balance/i.test(String(advance.purpose)))
  );
}

export function getIndianFiscalYearBounds(referenceDate: Date = new Date()): {
  label: string;
  startIso: string;
  endIso: string;
  startYear: number;
} {
  const month = referenceDate.getMonth(); // 0-indexed; April = 3
  const year = referenceDate.getFullYear();
  const startYear = month >= 3 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return {
    label: `FY ${startYear}-${endYearShort}`,
    startIso: `${startYear}-04-01`,
    endIso: `${startYear + 1}-03-31`,
    startYear,
  };
}

export function canHardDeleteAdvance(
  advance: Partial<Advance>,
  hasLinkedDependencies = false
): { allowed: boolean; reason?: string } {
  if (hasLinkedDependencies) {
    return {
      allowed: false,
      reason: 'Advance has linked expenses, approvals, or accounting records and cannot be deleted.',
    };
  }
  const status = String(advance.status || 'Draft').trim();
  if (status !== 'Draft' && status !== 'Returned' && status !== 'Rejected') {
    return {
      allowed: false,
      reason: `Cannot delete advance in "${status}" status. Use cancellation or compensating reversal instead.`,
    };
  }
  if (Number(advance.disbursedAmount || 0) > 0 || Number(advance.adjustedAmount || 0) > 0) {
    return {
      allowed: false,
      reason: 'Cannot delete an advance with recorded disbursements or adjustments.',
    };
  }
  return { allowed: true };
}

export function computeAgingBucket(
  outstandingPaise: number,
  dueDateIso?: string | null,
  asOfDate: Date = new Date()
): { daysOverdue: number | null; agingBucket: AgingBucket } {
  if (outstandingPaise <= 0) {
    return { daysOverdue: null, agingBucket: 'Not applicable' };
  }
  if (!dueDateIso) {
    return { daysOverdue: null, agingBucket: 'Missing due date' };
  }
  const due = new Date(dueDateIso);
  if (Number.isNaN(due.getTime())) {
    return { daysOverdue: null, agingBucket: 'Missing due date' };
  }
  const asOfDay = new Date(asOfDate.getFullYear(), asOfDate.getMonth(), asOfDate.getDate()).getTime();
  const dueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime();
  const diffDays = Math.floor((asOfDay - dueDay) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return { daysOverdue: 0, agingBucket: 'Not yet due' };
  if (diffDays <= 15) return { daysOverdue: diffDays, agingBucket: '1-15 days' };
  if (diffDays <= 30) return { daysOverdue: diffDays, agingBucket: '16-30 days' };
  if (diffDays <= 60) return { daysOverdue: diffDays, agingBucket: '31-60 days' };
  if (diffDays <= 90) return { daysOverdue: diffDays, agingBucket: '61-90 days' };
  return { daysOverdue: diffDays, agingBucket: '90+ days' };
}

export function projectAdvanceLifecycle(
  advance: Advance,
  options: {
    fundingPayments?: FundingInstructionSummary[];
    linkedExpenses?: Array<Partial<Expense> & { verified?: boolean }>;
    asOfDate?: Date;
  } = {}
): AdvanceTreasuryProjection {
  const asOfDate = options.asOfDate || new Date();
  const isManual = isManualCreditOrOpeningAdvance(advance);
  const status = String(advance.status || 'Draft');

  const requestState: RequestLifecycleState =
    status === 'Draft'
      ? 'Draft'
      : status === 'IN_SUMMARY' || status === 'Pending' || status === 'Submitted'
      ? 'Submitted'
      : status === 'Returned'
      ? 'Returned'
      : status === 'Rejected'
      ? 'Rejected'
      : status === 'Cancelled'
      ? 'Cancelled'
      : ['Approved', 'Disbursed', 'Settled'].includes(status)
      ? 'Sanctioned'
      : 'Under Review';

  const requestedPaise = toPaise(advance.amount);
  const sanctionedPaise =
    !isManual && requestState === 'Sanctioned'
      ? toPaise(advance.approvedAmount !== undefined && advance.approvedAmount !== null ? advance.approvedAmount : advance.amount)
      : 0;

  const matchingPayments = (options.fundingPayments || []).filter(
    (p) => p.advanceId === advance.id || (advance.summaryId && p.advanceSummaryId === advance.summaryId)
  );

  const reservedPaise = matchingPayments
    .filter((p) => ['Prepared', 'Signed_First', 'Approved', 'Posting_Pending'].includes(p.status))
    .reduce((sum, p) => sum + toPaise(p.amount), 0);

  const verifiedPaymentReleasesPaise = matchingPayments
    .filter((p) => p.paymentVerified === true || p.status === 'Payment_Verified')
    .reduce((sum, p) => sum + toPaise(p.amount), 0);

  const explicitDisbursedPaise = toPaise(advance.disbursedAmount || 0);
  const releasedPaise =
    verifiedPaymentReleasesPaise > 0
      ? verifiedPaymentReleasesPaise
      : status === 'Disbursed' && explicitDisbursedPaise > 0
      ? explicitDisbursedPaise
      : explicitDisbursedPaise;

  const cancelledPaise = toPaise(advance.cancelledAmount || 0);
  const sanctionedNotReleasedPaise = sanctionedPaise - releasedPaise - cancelledPaise;
  const availableToPreparePaise = sanctionedNotReleasedPaise - reservedPaise;

  // Utilization: only verified/passed expenses or legacy adjustedAmount when backed by verified status
  const verifiedExpensePaise = (options.linkedExpenses || [])
    .filter((e) => e.billStatus === 'Passed Bill' || e.status === 'Approved' || e.verified === true)
    .reduce((sum, e) => sum + toPaise(e.amount), 0);
  const pendingUtilizationPaise = (options.linkedExpenses || [])
    .filter((e) => e.billStatus !== 'Passed Bill' && e.status !== 'Approved' && e.verified !== true)
    .reduce((sum, e) => sum + toPaise(e.amount), 0);

  const eligibleUtilizationPaise =
    verifiedExpensePaise > 0 ? verifiedExpensePaise : toPaise(advance.verifiedAdjustedAmount ?? advance.adjustedAmount ?? 0);

  const verifiedRefundPaise = toPaise(advance.verifiedRefundAmount || 0);
  const verifiedPayrollRecoveryPaise = toPaise(advance.verifiedPayrollRecoveryAmount || 0);
  const scheduledPayrollRecoveryPaise = toPaise(advance.scheduledPayrollRecoveryAmount || 0);

  const outstandingPaise =
    releasedPaise - eligibleUtilizationPaise - verifiedRefundPaise - verifiedPayrollRecoveryPaise;
  const isNegativeException = outstandingPaise < 0;

  let fundingState: FundingLifecycleState = 'Not prepared';
  if (releasedPaise > 0) {
    fundingState = 'Payment verified';
  } else if (matchingPayments.some((p) => p.status === 'Posting_Failed')) {
    fundingState = 'Posting failed';
  } else if (matchingPayments.some((p) => p.status === 'Posted' || p.status === 'Finalized')) {
    fundingState = 'Posted';
  } else if (matchingPayments.some((p) => p.status === 'Approved')) {
    fundingState = 'Dual authorized';
  } else if (matchingPayments.some((p) => p.status === 'Signed_First')) {
    fundingState = 'First signed';
  } else if (matchingPayments.some((p) => p.status === 'Prepared')) {
    fundingState = 'Prepared';
  }

  const utilizationState: UtilizationLifecycleState =
    advance.utilizationStatus ||
    (eligibleUtilizationPaise > 0
      ? 'Approved'
      : pendingUtilizationPaise > 0
      ? 'Evidence submitted'
      : 'Not submitted');

  const { daysOverdue, agingBucket } = computeAgingBucket(
    outstandingPaise,
    advance.dueDate || advance.expectedSettlementDate || null,
    asOfDate
  );

  let recoveryState: RecoveryLifecycleState = 'Not due';
  if (releasedPaise > 0 && outstandingPaise <= 0 && !isNegativeException) {
    recoveryState = 'Recovered';
  } else if (daysOverdue !== null && daysOverdue > 0) {
    recoveryState = 'Overdue';
  } else if (scheduledPayrollRecoveryPaise > 0) {
    recoveryState = 'Recovery scheduled';
  } else if (verifiedRefundPaise + verifiedPayrollRecoveryPaise > 0 && outstandingPaise > 0) {
    recoveryState = 'Partially recovered';
  } else if (outstandingPaise > 0) {
    recoveryState = 'Due';
  }

  let reconciliationState: ReconciliationLifecycleState = 'Unposted';
  if (matchingPayments.some((p) => p.tallyReconciled === true) || advance.tallyReconciled === true) {
    reconciliationState = 'Matched';
  } else if (matchingPayments.some((p) => Boolean(p.voucherNumber)) || Boolean(advance.voucherNumber)) {
    reconciliationState = 'Posted unmatched';
  }

  let closureState: ClosureLifecycleState = 'Open';
  if (status === 'Settled') {
    const hasEvidence =
      releasedPaise > 0 &&
      outstandingPaise === 0 &&
      (eligibleUtilizationPaise + verifiedRefundPaise + verifiedPayrollRecoveryPaise > 0);
    closureState = hasEvidence ? 'Settled' : 'Legacy closure unverified';
  } else if (releasedPaise > 0 && outstandingPaise === 0 && !isNegativeException) {
    closureState = reconciliationState === 'Matched' ? 'Settled' : 'Settlement pending verification';
  } else if (eligibleUtilizationPaise + verifiedRefundPaise + verifiedPayrollRecoveryPaise > 0 && outstandingPaise > 0) {
    closureState = 'Partially settled';
  }

  const refDate = advance.date ? new Date(advance.date) : asOfDate;
  const fy = advance.financialYear || getIndianFiscalYearBounds(Number.isNaN(refDate.getTime()) ? asOfDate : refDate).label;

  return {
    advanceId: advance.id,
    branchId: String(advance.branchId || advance.userId || ''),
    financialYear: fy,
    isManualCreditOrOpening: isManual,
    requestState,
    fundingState,
    utilizationState,
    recoveryState,
    reconciliationState,
    closureState,
    requestedPaise,
    sanctionedPaise,
    reservedPaise,
    releasedPaise,
    sanctionedNotReleasedPaise,
    availableToPreparePaise,
    eligibleUtilizationPaise,
    pendingUtilizationPaise,
    verifiedRefundPaise,
    verifiedPayrollRecoveryPaise,
    scheduledPayrollRecoveryPaise,
    outstandingPaise,
    isNegativeException,
    daysOverdue,
    agingBucket,
  };
}

export function computeRollForward(projections: AdvanceTreasuryProjection[]): {
  sanctionedPaise: number;
  releasedPaise: number;
  utilizationPaise: number;
  refundPaise: number;
  payrollRecoveryPaise: number;
  closingOutstandingPaise: number;
  sanctionedNotReleasedPaise: number;
  negativeExceptionCount: number;
} {
  return projections
    .filter((p) => !p.isManualCreditOrOpening)
    .reduce(
      (acc, p) => {
        acc.sanctionedPaise += p.sanctionedPaise;
        acc.releasedPaise += p.releasedPaise;
        acc.utilizationPaise += p.eligibleUtilizationPaise;
        acc.refundPaise += p.verifiedRefundPaise;
        acc.payrollRecoveryPaise += p.verifiedPayrollRecoveryPaise;
        acc.closingOutstandingPaise += p.outstandingPaise;
        acc.sanctionedNotReleasedPaise += Math.max(0, p.sanctionedNotReleasedPaise);
        if (p.isNegativeException) acc.negativeExceptionCount += 1;
        return acc;
      },
      {
        sanctionedPaise: 0,
        releasedPaise: 0,
        utilizationPaise: 0,
        refundPaise: 0,
        payrollRecoveryPaise: 0,
        closingOutstandingPaise: 0,
        sanctionedNotReleasedPaise: 0,
        negativeExceptionCount: 0,
      }
    );
}
