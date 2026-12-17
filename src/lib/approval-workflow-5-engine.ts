import { getApprovalPolicy } from '@/lib/approval-policy';
import {
  validateCanonicalAmount,
  type CanonicalWorkflowStatus,
} from '@/lib/canonical-workflow-engine';

export interface PreApprovalValidationInput {
  module: string;
  branchId?: string | null;
  financialYear?: string | null;
  amount: unknown;
  sourceRecordId?: string | null;
  evidenceRefs?: string[] | null;
  requireEvidence?: boolean;
  isPeriodLocked?: boolean;
  availableBudgetPaise?: number | null;
  hasQuotationComparison?: boolean;
}

export interface PreApprovalValidationResult {
  valid: boolean;
  blockers: Array<{ field: string; code: string; message: string }>;
  warnings: Array<{ field: string; code: string; message: string }>;
  amountPaise: number;
}

/**
 * Pre-Approval Validator (AW 5.0 Section 5.6):
 * Blocks commits when mandatory source, scope, evidence, period-lock,
 * budget, or ₹25,000+ procurement quotation controls fail.
 */
export function validatePreApprovalChecks(
  input: PreApprovalValidationInput
): PreApprovalValidationResult {
  const blockers: Array<{ field: string; code: string; message: string }> = [];
  const warnings: Array<{ field: string; code: string; message: string }> = [];

  if (!String(input.branchId || '').trim()) {
    blockers.push({ field: 'branchId', code: 'MISSING_BRANCH', message: 'Institution / branch ID is required.' });
  }
  if (!String(input.sourceRecordId || '').trim()) {
    blockers.push({ field: 'sourceRecordId', code: 'MISSING_SOURCE_ID', message: 'Authoritative source record ID is required.' });
  }

  const amountCheck = validateCanonicalAmount(input.amount);
  if (!amountCheck.valid) {
    blockers.push({ field: 'amount', code: 'INVALID_AMOUNT', message: amountCheck.error || 'Invalid amount.' });
  }

  if (input.isPeriodLocked) {
    blockers.push({
      field: 'financialYear',
      code: 'PERIOD_LOCKED',
      message: 'Financial period is locked; approval cannot bypass period lock.',
    });
  }

  const evidenceCount = Array.isArray(input.evidenceRefs) ? input.evidenceRefs.filter(Boolean).length : 0;
  if (input.requireEvidence && evidenceCount === 0) {
    blockers.push({
      field: 'evidenceRefs',
      code: 'MISSING_EVIDENCE',
      message: 'Mandatory supporting evidence/attachment is missing.',
    });
  }

  const normMod = String(input.module || '').toLowerCase();
  const isProcurement = normMod.includes('procure') || normMod.includes('purchase');
  if (isProcurement && amountCheck.paise >= 2500000 && !input.hasQuotationComparison) {
    blockers.push({
      field: 'hasQuotationComparison',
      code: 'QUOTATION_REQUIRED_25K',
      message: 'Procurement of ₹25,000 or above requires competitive quotation comparison.',
    });
  }

  if (
    typeof input.availableBudgetPaise === 'number' &&
    Number.isFinite(input.availableBudgetPaise) &&
    amountCheck.paise > input.availableBudgetPaise
  ) {
    blockers.push({
      field: 'amount',
      code: 'BUDGET_EXCEEDED',
      message: 'Requested amount exceeds available sanctioned budget.',
    });
  }

  if (!String(input.financialYear || '').trim()) {
    warnings.push({
      field: 'financialYear',
      code: 'MISSING_FY',
      message: 'Financial year not specified; verify active fiscal period.',
    });
  }

  return {
    valid: blockers.length === 0,
    blockers,
    warnings,
    amountPaise: amountCheck.paise,
  };
}

export interface MaterialRevisionSnapshot {
  module: string;
  amountPaise: number;
  branchId: string;
  vendorId?: string | null;
  budgetHeadId?: string | null;
  beneficiaryId?: string | null;
  quantity?: number | null;
  evidenceRefs?: string[] | null;
}

/**
 * Material Revision Impact Evaluator (AW 5.0 Section 5.8):
 * Any material change or threshold crossing invalidates prior sanctions and
 * restarts the approval chain at `pending_branch_review`.
 */
export function evaluateMaterialRevisionImpact(
  previous: MaterialRevisionSnapshot,
  updated: MaterialRevisionSnapshot
): {
  isMaterialChange: boolean;
  thresholdCrossed: boolean;
  changedFields: string[];
  restartStage: CanonicalWorkflowStatus;
} {
  const changedFields: string[] = [];

  if (previous.amountPaise !== updated.amountPaise) changedFields.push('amountPaise');
  if (previous.branchId !== updated.branchId) changedFields.push('branchId');
  if ((previous.vendorId || '') !== (updated.vendorId || '')) changedFields.push('vendorId');
  if ((previous.budgetHeadId || '') !== (updated.budgetHeadId || '')) changedFields.push('budgetHeadId');
  if ((previous.beneficiaryId || '') !== (updated.beneficiaryId || '')) changedFields.push('beneficiaryId');
  if (Number(previous.quantity ?? 0) !== Number(updated.quantity ?? 0)) changedFields.push('quantity');

  const prevEv = JSON.stringify([...(previous.evidenceRefs || [])].sort());
  const nextEv = JSON.stringify([...(updated.evidenceRefs || [])].sort());
  if (prevEv !== nextEv) changedFields.push('evidenceRefs');

  const prevStages = getApprovalPolicy(previous.module, previous.amountPaise / 100).requiredStages;
  const nextStages = getApprovalPolicy(updated.module, updated.amountPaise / 100).requiredStages;
  const thresholdCrossed = JSON.stringify(prevStages) !== JSON.stringify(nextStages);

  return {
    isMaterialChange: changedFields.length > 0 || thresholdCrossed,
    thresholdCrossed,
    changedFields,
    restartStage: 'pending_branch_review',
  };
}

export interface ImmutableObjectionEvent {
  id: string;
  stage: string;
  actorUid: string;
  actorRole: string;
  category: string;
  severity: 'info' | 'warning' | 'blocking';
  targetFields: string[];
  reason: string;
  sourceRevision: number;
  timestamp: string;
}

export function buildImmutableObjectionEvent(params: {
  id: string;
  stage: string;
  actorUid: string;
  actorRole: string;
  category?: string;
  severity?: 'info' | 'warning' | 'blocking';
  targetFields?: string[];
  reason: string;
  sourceRevision: number;
  timestamp?: string;
}): ImmutableObjectionEvent {
  const reason = String(params.reason || '').trim();
  if (reason.length < 5) {
    throw new Error('Objection reason must be at least 5 characters.');
  }
  return {
    id: params.id,
    stage: params.stage,
    actorUid: params.actorUid,
    actorRole: params.actorRole,
    category: params.category || 'general',
    severity: params.severity || 'blocking',
    targetFields: Array.isArray(params.targetFields) ? [...params.targetFields] : [],
    reason,
    sourceRevision: params.sourceRevision,
    timestamp: params.timestamp || new Date().toISOString(),
  };
}

export interface LifecycleDimensions {
  delivery: string;
  approval: string;
  fulfilment: string;
  disbursement: string;
  accounting: string;
  notification: string;
}

export function deriveLifecycleDimensions(record: Record<string, unknown>): LifecycleDimensions {
  return {
    delivery: String(record.deliveryState || 'committed'),
    approval: String(record.status || 'pending_branch_review'),
    fulfilment: String(record.fulfilmentState || 'Not Started'),
    disbursement: String(record.disbursementStatus || 'Not Started'),
    accounting: String(record.accountingStatus || 'Not Posted'),
    notification: String(record.notificationState || 'pending'),
  };
}

export interface ScopedApprovalAnalytics {
  totalRequests: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  returnedCount: number;
  pendingAmountPaise: number;
  approvedAmountPaise: number;
  overdueCount: number;
  oldestPendingHours: number | null;
  firstPassApprovalRatePercent: number | null;
}

export function computeScopedApprovalAnalytics(
  requests: Array<Record<string, unknown>>,
  nowIso: string = new Date().toISOString(),
  slaHours = 72
): ScopedApprovalAnalytics {
  const nowMs = new Date(nowIso).getTime();
  const seenIds = new Set<string>();

  let totalRequests = 0;
  let pendingCount = 0;
  let approvedCount = 0;
  let rejectedCount = 0;
  let returnedCount = 0;
  let pendingAmountPaise = 0;
  let approvedAmountPaise = 0;
  let overdueCount = 0;
  let oldestPendingHours: number | null = null;
  let firstPassApproved = 0;

  for (const req of requests) {
    const id = String(req.id || req.submissionId || req.approvalId || '');
    if (id && seenIds.has(id)) continue;
    if (id) seenIds.add(id);

    totalRequests += 1;
    const status = String(req.status || '').toLowerCase();
    const paise =
      typeof req.amountPaise === 'number'
        ? req.amountPaise
        : Math.round(Number(req.amount || 0) * 100);

    if (status === 'approved') {
      approvedCount += 1;
      approvedAmountPaise += paise;
      const history = Array.isArray(req.history) ? req.history : [];
      const wasReturned = history.some((h: Record<string, unknown>) => String(h.action || '').toUpperCase() === 'RETURN');
      if (!wasReturned) firstPassApproved += 1;
    } else if (status === 'rejected') {
      rejectedCount += 1;
    } else if (status === 'returned_for_correction') {
      returnedCount += 1;
    } else {
      pendingCount += 1;
      pendingAmountPaise += paise;
      const enteredAt = String(req.stageEnteredAt || req.updatedAt || req.createdAt || '');
      if (enteredAt) {
        const ageHours = Math.max(0, (nowMs - new Date(enteredAt).getTime()) / (1000 * 60 * 60));
        if (oldestPendingHours === null || ageHours > oldestPendingHours) {
          oldestPendingHours = Math.round(ageHours * 10) / 10;
        }
        if (ageHours > slaHours) {
          overdueCount += 1;
        }
      }
    }
  }

  const decidedCount = approvedCount + rejectedCount;
  const firstPassApprovalRatePercent =
    decidedCount > 0 ? Math.round((firstPassApproved / decidedCount) * 10000) / 100 : null;

  return {
    totalRequests,
    pendingCount,
    approvedCount,
    rejectedCount,
    returnedCount,
    pendingAmountPaise,
    approvedAmountPaise,
    overdueCount,
    oldestPendingHours,
    firstPassApprovalRatePercent,
  };
}
