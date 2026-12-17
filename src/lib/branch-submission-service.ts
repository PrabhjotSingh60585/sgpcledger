import { PermissionResolver } from './permission-resolver';
import type { UserProfile } from './types';

export interface WorkflowSubmissionPayload {
  submissionId: string;
  module: string;      // e.g. 'accounts', 'inventory', 'procurement', 'leave', 'salary'
  featureId: string;   // e.g. 'vouchers', 'store_depot', 'purchase_orders'
  staffUid: string;
  staffName: string;
  staffEmail: string;
  staffDesignation?: string;
  branchId: string;    // Enforced from author profile
  branchCode?: string;
  title: string;
  amount?: number;
  data: Record<string, unknown>;
  status:
    | 'pending_branch_review'
    | 'pending_principal'
    | 'pending_auditor'
    | 'pending_secretary'
    | 'approved'
    | 'branch_approved'
    | 'awaiting_disbursement'
    | 'partially_disbursed'
    | 'disbursement_verified'
    | 'accounting_pending'
    | 'posted'
    | 'reconciled'
    | 'returned_for_correction'
    | 'rejected'
    | 'escalated_to_ho'
    | string;
  createdAt: string;
  updatedAt: string;
  history: WorkflowSubmissionHistoryItem[];
}

export interface WorkflowSubmissionHistoryItem {
  action: 'SUBMITTED' | 'APPROVED' | 'RETURNED' | 'REJECTED' | 'ESCALATED' | 'RESUBMITTED';
  actorUid: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  comments?: string;
}

/**
 * Validation and preparation for Staff-to-Branch Submissions
 */
export class BranchSubmissionService {
  /**
   * Validate submission prerequisites
   */
  public static validateSubmission(
    user: Partial<UserProfile>,
    module: string,
    featureId: string,
    payloadData: Record<string, unknown>
  ): { valid: boolean; error?: string } {
    if (!user.uid) {
      return { valid: false, error: 'User is not authenticated' };
    }

    if (!user.branchId) {
      return { valid: false, error: 'Staff account has no assigned branch ID' };
    }

    // Verify Submit Permission
    const canSubmit = PermissionResolver.can(user, module, 'submit', featureId);
    if (!canSubmit) {
      return {
        valid: false,
        error: `Permission Denied: Staff account lacks 'Submit' authority for ${module}.${featureId}`,
      };
    }

    // Verify Read/Write Prerequisites
    const canWrite = PermissionResolver.can(user, module, 'write', featureId);
    if (!canWrite) {
      return {
        valid: false,
        error: `Permission Denied: Staff account lacks 'Write' authority required to prepare submissions`,
      };
    }

    if (!payloadData || Object.keys(payloadData).length === 0) {
      return { valid: false, error: 'Submission payload cannot be empty' };
    }

    return { valid: true };
  }

  /**
   * Create a standardized submission record
   */
  public static createSubmissionRecord(
    user: Partial<UserProfile>,
    module: string,
    featureId: string,
    title: string,
    data: Record<string, unknown>,
    amount?: number
  ): WorkflowSubmissionPayload {
    const submissionId = `sub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();

    return {
      submissionId,
      module,
      featureId,
      staffUid: user.uid!,
      staffName: user.displayName || user.name || user.email || 'Staff Member',
      staffEmail: user.email || '',
      staffDesignation: user.designation || 'Staff',
      branchId: user.branchId!, // Immutable binding to staff's assigned branch
      branchCode: user.branchCode,
      title,
      amount: typeof amount === 'number' ? amount : 0,
      data,
      status: 'pending_branch_review',
      createdAt: now,
      updatedAt: now,
      history: [
        {
          action: 'SUBMITTED',
          actorUid: user.uid!,
          actorName: user.displayName || user.name || user.email || 'Staff Member',
          actorRole: user.role || 'staff',
          timestamp: now,
          comments: 'Initial submission sent to branch review queue',
        },
      ],
    };
  }
}

