import { createHash } from 'crypto';
import { getApprovalPolicy, type ApprovalRole } from '@/lib/approval-policy';

export type CanonicalWorkflowStatus =
  | 'pending_branch_review'
  | 'pending_principal'
  | 'pending_auditor'
  | 'pending_secretary'
  | 'approved'
  | 'rejected'
  | 'returned_for_correction';

export type WorkflowReviewAction = 'APPROVE' | 'REJECT' | 'RETURN' | 'RESUBMIT';

export interface DerivedWorkflowState {
  status: CanonicalWorkflowStatus;
  currentStage: string;
  currentApproverRole: 'branch' | ApprovalRole | null;
  approvalStatus: string;
  currentStepIndex: number;
  requiredApprovalStages: ApprovalRole[];
}

export function validateCanonicalAmount(rawAmount: unknown): {
  valid: boolean;
  amount: number;
  paise: number;
  error?: string;
} {
  if (rawAmount === undefined || rawAmount === null || rawAmount === '') {
    return { valid: true, amount: 0, paise: 0 };
  }
  if (typeof rawAmount === 'boolean' || typeof rawAmount === 'object') {
    return { valid: false, amount: 0, paise: 0, error: 'Invalid amount: must be a finite non-negative number.' };
  }
  const num = typeof rawAmount === 'number' ? rawAmount : Number(String(rawAmount).trim());
  if (!Number.isFinite(num) || num < 0) {
    return { valid: false, amount: 0, paise: 0, error: 'Invalid amount: must be a finite non-negative number.' };
  }
  const paise = Math.round(num * 100);
  const normalizedAmount = paise / 100;
  return { valid: true, amount: normalizedAmount, paise };
}

export function computeWorkflowPayloadHash(input: {
  branchId: string;
  module: string;
  featureId: string;
  title: string;
  amountPaise: number;
  sourceRecordId?: string;
  data?: unknown;
}): string {
  const canonical = JSON.stringify({
    branchId: input.branchId,
    module: input.module,
    featureId: input.featureId,
    title: input.title,
    amountPaise: input.amountPaise,
    sourceRecordId: input.sourceRecordId || '',
    data: input.data ?? null,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export function normalizeLegacyWorkflowStatus(rawStatus?: string | null, rawStage?: string | null): CanonicalWorkflowStatus {
  const st = String(rawStatus || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const stage = String(rawStage || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

  if (st === 'approved' || st === 'finally_approved') return 'approved';
  if (st === 'rejected') return 'rejected';
  if (st === 'returned_for_correction' || st === 'sent_back' || st === 'returned') return 'returned_for_correction';
  if (st === 'pending_secretary' || stage === 'secretary' || stage === 'secretary_education') return 'pending_secretary';
  if (st === 'pending_auditor' || st === 'pending_admin' || stage === 'auditor' || stage === 'admin') return 'pending_auditor';
  if (st === 'pending_principal' || stage === 'principal') return 'pending_principal';
  if (st === 'pending_branch_review' || st === 'submitted' || stage === 'branch' || stage === 'branch_review') {
    return 'pending_branch_review';
  }
  if (st === 'pending') {
    if (stage === 'secretary' || stage === 'secretary_education') return 'pending_secretary';
    if (stage === 'auditor' || stage === 'admin') return 'pending_auditor';
    if (stage === 'principal') return 'pending_principal';
    return 'pending_branch_review';
  }
  return 'pending_branch_review';
}

export function deriveWorkflowState(
  module: string,
  amountRupees: number,
  status: CanonicalWorkflowStatus
): DerivedWorkflowState {
  const policy = getApprovalPolicy(module, amountRupees);
  const requiredApprovalStages = policy.requiredStages;

  switch (status) {
    case 'pending_branch_review':
      return {
        status,
        currentStage: 'branch_review',
        currentApproverRole: 'branch',
        approvalStatus: 'Pending Branch Review',
        currentStepIndex: 0,
        requiredApprovalStages,
      };
    case 'pending_principal':
      return {
        status,
        currentStage: 'principal',
        currentApproverRole: 'principal',
        approvalStatus: 'Pending Principal',
        currentStepIndex: 1,
        requiredApprovalStages,
      };
    case 'pending_auditor':
      return {
        status,
        currentStage: 'auditor',
        currentApproverRole: 'auditor',
        approvalStatus: 'Pending Auditor',
        currentStepIndex: 2,
        requiredApprovalStages,
      };
    case 'pending_secretary':
      return {
        status,
        currentStage: 'secretary_education',
        currentApproverRole: 'secretary_education',
        approvalStatus: 'Pending Secretary',
        currentStepIndex: 3,
        requiredApprovalStages,
      };
    case 'approved':
      return {
        status,
        currentStage: 'approved',
        currentApproverRole: null,
        approvalStatus: 'Finally Approved',
        currentStepIndex: requiredApprovalStages.length + 1,
        requiredApprovalStages,
      };
    case 'rejected':
      return {
        status,
        currentStage: 'rejected',
        currentApproverRole: null,
        approvalStatus: 'Rejected',
        currentStepIndex: -1,
        requiredApprovalStages,
      };
    case 'returned_for_correction':
      return {
        status,
        currentStage: 'returned_for_correction',
        currentApproverRole: null,
        approvalStatus: 'Returned for Correction',
        currentStepIndex: 0,
        requiredApprovalStages,
      };
  }
}

export function validateSourceRecordPathScope(sourceRecordPath: string, expectedBranchId: string): boolean {
  const clean = String(sourceRecordPath || '').trim();
  if (!clean) return true;
  if (clean.includes('..') || clean.startsWith('/') || clean.startsWith('\\')) return false;
  const branchMatch = clean.match(/^branches\/([^/]+)\//i);
  if (branchMatch && branchMatch[1] !== expectedBranchId) {
    return false;
  }
  return true;
}

/**
 * Fail-closed tenant & role guard for submitting a workflow request on behalf of another user.
 */
export function validateWorkflowOnBehalfScope(params: {
  callerUid: string;
  targetStaffUid: string;
  callerCanonicalRole: string;
  callerBranchId?: string | null;
  targetStaffBranchId?: string | null;
  callerIsBranch: boolean;
  callerIsPrincipal: boolean;
  callerIsAdmin: boolean;
  callerIsDeveloper: boolean;
}): { allowed: boolean; error?: string } {
  const callerUid = String(params.callerUid || '').trim();
  const targetStaffUid = String(params.targetStaffUid || '').trim();

  if (params.callerIsDeveloper || params.callerCanonicalRole === 'developer') {
    return {
      allowed: false,
      error: 'Unauthorized: Developer role has zero operational workflow authority.',
    };
  }

  if (!targetStaffUid || targetStaffUid === callerUid) {
    return { allowed: true };
  }

  if (!params.callerIsBranch && !params.callerIsPrincipal && !params.callerIsAdmin) {
    return {
      allowed: false,
      error: 'Unauthorized: Only branch, principal, or central admin roles may submit on behalf of another user.',
    };
  }

  const callerBranch = String(params.callerBranchId || '').trim();
  const targetBranch = String(params.targetStaffBranchId || '').trim();

  // Fail closed when either branch identifier is missing or mismatched for institution-scoped roles.
  if (!params.callerIsAdmin) {
    if (!callerBranch || callerBranch === 'central' || callerBranch === 'ALL') {
      return {
        allowed: false,
        error: 'Unauthorized: Caller account is missing an assigned institutional branch.',
      };
    }
    if (!targetBranch || targetBranch !== callerBranch) {
      return {
        allowed: false,
        error: 'Unauthorized: Cannot submit on behalf of staff in another or unassigned institution.',
      };
    }
  } else if (!targetBranch) {
    return {
      allowed: false,
      error: 'Unauthorized: Target staff account is missing an assigned institutional branch.',
    };
  }

  return { allowed: true };
}

export function computeNextWorkflowTransition(params: {
  currentStatus: CanonicalWorkflowStatus;
  action: WorkflowReviewAction;
  actorRole: string;
  actorIsBranch: boolean;
  actorIsPrincipal: boolean;
  actorIsAuditor: boolean;
  actorIsSecretary: boolean;
  actorUid: string;
  staffUid: string;
  module: string;
  amountPaise: number;
}): { allowed: true; nextStatus: CanonicalWorkflowStatus } | { allowed: false; httpStatus: number; error: string } {
  const {
    currentStatus,
    action,
    actorIsBranch,
    actorIsPrincipal,
    actorIsAuditor,
    actorIsSecretary,
    actorUid,
    staffUid,
    module,
    amountPaise,
  } = params;

  if (!['APPROVE', 'REJECT', 'RETURN', 'RESUBMIT'].includes(action)) {
    return { allowed: false, httpStatus: 400, error: `Unsupported workflow action: ${action}` };
  }

  if (action === 'RESUBMIT') {
    if (currentStatus !== 'returned_for_correction') {
      return { allowed: false, httpStatus: 409, error: 'Only returned submissions can be resubmitted.' };
    }
    if (actorUid !== staffUid && !actorIsBranch && !actorIsPrincipal) {
      return { allowed: false, httpStatus: 403, error: 'Only the submitter or branch manager can resubmit.' };
    }
    return { allowed: true, nextStatus: 'pending_branch_review' };
  }

  if (actorUid === staffUid) {
    return {
      allowed: false,
      httpStatus: 403,
      error: 'Self-approval is strictly prohibited. Submissions must be reviewed by independent authority.',
    };
  }

  if (currentStatus === 'approved' || currentStatus === 'rejected') {
    return {
      allowed: false,
      httpStatus: 409,
      error: `Workflow submission is already finalized (${currentStatus}).`,
    };
  }

  const expectedRoleMap: Record<string, string> = {
    pending_branch_review: 'branch',
    pending_principal: 'principal',
    pending_auditor: 'auditor',
    pending_secretary: 'secretary_education',
  };
  const expectedRole = expectedRoleMap[currentStatus];
  if (!expectedRole) {
    return { allowed: false, httpStatus: 400, error: `Invalid current state '${currentStatus}'.` };
  }

  const roleMatches =
    (expectedRole === 'branch' && actorIsBranch) ||
    (expectedRole === 'principal' && actorIsPrincipal) ||
    (expectedRole === 'auditor' && actorIsAuditor) ||
    (expectedRole === 'secretary_education' && actorIsSecretary);

  if (!roleMatches) {
    return { allowed: false, httpStatus: 403, error: `This request is awaiting ${expectedRole} review.` };
  }

  if (action === 'REJECT') {
    return { allowed: true, nextStatus: 'rejected' };
  }
  if (action === 'RETURN') {
    return { allowed: true, nextStatus: 'returned_for_correction' };
  }

  // APPROVE transition — exact integer-paise threshold check (500000 paise = ₹5,000.00)
  const amountRupees = amountPaise / 100;
  const policy = getApprovalPolicy(module, amountRupees);
  const requiresSecretary = policy.requiredStages.includes('secretary_education');

  if (currentStatus === 'pending_branch_review') {
    return { allowed: true, nextStatus: 'pending_principal' };
  }
  if (currentStatus === 'pending_principal') {
    return { allowed: true, nextStatus: 'pending_auditor' };
  }
  if (currentStatus === 'pending_auditor') {
    return { allowed: true, nextStatus: requiresSecretary ? 'pending_secretary' : 'approved' };
  }
  if (currentStatus === 'pending_secretary') {
    return { allowed: true, nextStatus: 'approved' };
  }

  return { allowed: false, httpStatus: 400, error: `Invalid transition from '${currentStatus}'.` };
}
