/**
 * SGPC Ledger – Principal Governance & Approval Policy Service
 *
 * Centralizes approval threshold wording (>= ₹5,000 requires Secretary Education),
 * branch-isolated approval filtering, actual stage labelling, and mandatory
 * rejection/return reason validation.
 */

import type { ApprovalRequest } from './types';

export const SECRETARY_APPROVAL_THRESHOLD_INR = 5000;

export function getApprovalThresholdDescription(): string {
  return `₹${SECRETARY_APPROVAL_THRESHOLD_INR.toLocaleString('en-IN')} and above requires Secretary Education approval; below ₹${SECRETARY_APPROVAL_THRESHOLD_INR.toLocaleString('en-IN')} completes after Principal and Auditor verification.`;
}

export function requiresSecretaryApproval(amount: number): boolean {
  return Number(amount || 0) >= SECRETARY_APPROVAL_THRESHOLD_INR;
}

export function formatApprovalStageLabel(stage?: string): string {
  switch ((stage || '').toLowerCase()) {
    case 'principal':
      return 'Principal Review';
    case 'auditor':
    case 'admin':
      return 'Auditor Verification';
    case 'secretary_education':
    case 'secretary':
      return 'Secretary Education';
    case 'head_office':
      return 'Head Office Scrutiny';
    default:
      return stage || 'Institutional';
  }
}

export function validatePrincipalDecisionReason(
  action: 'Approved' | 'Rejected' | 'Sent Back',
  comment: string
): { valid: boolean; error?: string } {
  if ((action === 'Rejected' || action === 'Sent Back') && !comment.trim()) {
    return {
      valid: false,
      error: `A reason is required when ${action === 'Rejected' ? 'rejecting' : 'returning'} a submission.`,
    };
  }
  return { valid: true };
}

export function filterPrincipalBranchRequests(
  requests: ApprovalRequest[],
  assignedBranchId?: string
): ApprovalRequest[] {
  if (!assignedBranchId) return [];
  return requests.filter((r) => !r.branchId || r.branchId === assignedBranchId);
}

export function countRequestsReviewedByPrincipal(
  requests: ApprovalRequest[],
  principalUserId?: string
): number {
  if (!principalUserId) return 0;
  return requests.filter((r) =>
    Array.isArray((r as any).history)
      ? (r as any).history.some(
          (h: any) => h.actorId === principalUserId || h.stage === 'principal'
        )
      : r.status !== 'Pending'
  ).length;
}
