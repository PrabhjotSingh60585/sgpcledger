/**
 * SGPC Ledger 2.0 - Central Approval Workflow State Machine
 * Preserves Branch -> Principal -> Auditor -> Secretary Education.
 * Enforces server-side ₹5,000 threshold rules and immutable audit history.
 */

import { getApprovalPolicy, normalizeApprovalRole } from '@/lib/approval-policy';

export type ApprovalStage =
  | 'Draft'
  | 'Submitted_Offline'
  | 'Pending_Principal'
  | 'Pending_Auditor'
  /** @deprecated Legacy status; normalize to Pending_Auditor at persistence boundaries. */
  | 'Pending_Admin'
  | 'Pending_Secretary_Education'
  | 'Approved'
  | 'Rejected'
  | 'Returned_For_Correction';

export interface AuditActionLog {
  id: string;
  stage: ApprovalStage;
  action: 'submit' | 'review' | 'approve' | 'reject' | 'return_for_correction';
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  timestamp: string;
  reason?: string;
  amount: number;
}

export interface ApprovalRequest {
  id: string;
  branchId: string;
  entityType: 'purchase_order' | 'bill' | 'expense' | 'salary_batch';
  entityId: string;
  module?: string;
  amount: number;
  currentStage: ApprovalStage;
  version: number;
  auditTrail: AuditActionLog[];
  createdAt: string;
  updatedAt: string;
}

export class ApprovalWorkflowEngine {
  public static readonly SECRETARY_APPROVAL_THRESHOLD = 5000;

  /**
   * Evaluates the required approval stages based on the ₹5,000 threshold
   */
  public static getRequiredStages(amount: number, module = 'unknown'): ApprovalStage[] {
    return getApprovalPolicy(module, amount).requiredStages.map((role) => {
      if (role === 'principal') return 'Pending_Principal';
      if (role === 'auditor') return 'Pending_Auditor';
      return 'Pending_Secretary_Education';
    });
  }

  /**
   * Determines the next approval stage for a valid approval action
   */
  public static getNextApprovalStage(currentStage: ApprovalStage, amount: number, module = 'unknown'): ApprovalStage {
    const required = getApprovalPolicy(module, amount).requiredStages;

    switch (currentStage) {
      case 'Draft':
      case 'Submitted_Offline':
        return 'Pending_Principal';

      case 'Pending_Principal':
        return 'Pending_Auditor';

      case 'Pending_Auditor':
      case 'Pending_Admin':
        return required.includes('secretary_education') ? 'Pending_Secretary_Education' : 'Approved';

      case 'Pending_Secretary_Education':
        return 'Approved';

      default:
        throw new Error(`Cannot transition from stage '${currentStage}' to an approval state.`);
    }
  }

  /**
   * Validates if a user's role is authorized to perform the action at the current stage
   */
  public static isRoleAuthorizedForStage(stage: ApprovalStage, role: string): boolean {
    const normRole = normalizeApprovalRole(role);

    switch (stage) {
      case 'Draft':
      case 'Submitted_Offline':
      case 'Returned_For_Correction':
        // Staff, Branch, Principal can submit
        return ['staff', 'branch', 'branch_manager', 'principal', 'accountant'].includes(normRole);

      case 'Pending_Principal':
        return normRole === 'principal';

      case 'Pending_Auditor':
      case 'Pending_Admin':
        return normRole === 'auditor' || normRole === 'admin' || normRole === 'internal_auditor';

      case 'Pending_Secretary_Education':
        // Secretary Education (or executive equivalent); Assistant Director is academic oversight only
        return (
          normRole === 'secretary_education' ||
          normRole === 'executive' ||
          normRole === 'secretary'
        );

      default:
        return false;
    }
  }

  /**
   * Executes an authorized state transition with immutable audit trail
   */
  public static transitionStage(
    request: ApprovalRequest,
    action: 'submit' | 'approve' | 'reject' | 'return_for_correction',
    actor: {
      uid: string;
      email: string;
      role: string;
    },
    reason?: string
  ): ApprovalRequest {
    // Non-negotiable: Developer / Super Admin is governance-only and cannot approve operational expenses
    const normRole = normalizeApprovalRole(actor.role);
    if (normRole === 'superadmin' || normRole === 'super_admin' || normRole === 'developer' || normRole === 'root') {
      throw new Error('Developer / Super Admin has zero operational approval authority; system governance only.');
    }
    if (normRole === 'head_office' || normRole === 'headoffice') {
      throw new Error('Head Office has department/cross-branch coordination only; operational sanction requires Principal, Auditor, or Secretary Education.');
    }

    if (action === 'approve') {
      if (normRole === 'assistant_director') {
        throw new Error('Assistant Director has academic oversight only; financial sanction is restricted to Secretary Education.');
      }
      if ((request as any).creatorUid && actor.uid === (request as any).creatorUid) {
        throw new Error('Self-approval is strictly prohibited.');
      }
    }

    if (action === 'submit') {
      if (
        request.currentStage !== 'Draft' &&
        request.currentStage !== 'Submitted_Offline' &&
        request.currentStage !== 'Returned_For_Correction'
      ) {
        throw new Error(`Cannot submit request from stage '${request.currentStage}'.`);
      }

      if (!this.isRoleAuthorizedForStage(request.currentStage, actor.role)) {
        throw new Error(`Role '${actor.role}' is not authorized to submit.`);
      }

      const newAudit: AuditActionLog = {
        id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        stage: 'Pending_Principal',
        action: 'submit',
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.role,
        timestamp: new Date().toISOString(),
        reason,
        amount: request.amount,
      };

      return {
        ...request,
        currentStage: 'Pending_Principal',
        version: request.version + 1,
        auditTrail: [...request.auditTrail, newAudit],
        updatedAt: new Date().toISOString(),
      };
    }

    if (action === 'reject') {
      if (!reason || reason.trim().length < 5) {
        throw new Error('A rejection reason of at least 5 characters is required.');
      }
      const newAudit: AuditActionLog = {
        id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        stage: 'Rejected',
        action: 'reject',
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.role,
        timestamp: new Date().toISOString(),
        reason,
        amount: request.amount,
      };

      return {
        ...request,
        currentStage: 'Rejected',
        version: request.version + 1,
        auditTrail: [...request.auditTrail, newAudit],
        updatedAt: new Date().toISOString(),
      };
    }

    if (action === 'return_for_correction') {
      if (!reason || reason.trim().length < 5) {
        throw new Error('A return reason of at least 5 characters is required.');
      }
      const newAudit: AuditActionLog = {
        id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        stage: 'Returned_For_Correction',
        action: 'return_for_correction',
        actorUid: actor.uid,
        actorEmail: actor.email,
        actorRole: actor.role,
        timestamp: new Date().toISOString(),
        reason,
        amount: request.amount,
      };

      return {
        ...request,
        currentStage: 'Returned_For_Correction',
        version: request.version + 1,
        auditTrail: [...request.auditTrail, newAudit],
        updatedAt: new Date().toISOString(),
      };
    }

    // Action: 'approve'
    if (!this.isRoleAuthorizedForStage(request.currentStage, actor.role)) {
      throw new Error(`Role '${actor.role}' is not authorized to approve at stage '${request.currentStage}'.`);
    }

    const resolvedModule =
      request.module ||
      (request.entityType === 'bill'
        ? 'purchase bill'
        : request.entityType === 'expense'
          ? 'expenditure'
          : request.entityType === 'salary_batch'
            ? 'salary'
            : request.entityType === 'purchase_order'
              ? 'purchase order'
              : 'unknown');
    const nextStage = this.getNextApprovalStage(request.currentStage, request.amount, resolvedModule);
    const newAudit: AuditActionLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      stage: nextStage,
      action: 'approve',
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorRole: actor.role,
      timestamp: new Date().toISOString(),
      reason,
      amount: request.amount,
    };

    return {
      ...request,
      currentStage: nextStage,
      version: request.version + 1,
      auditTrail: [...request.auditTrail, newAudit],
      updatedAt: new Date().toISOString(),
    };
  }
}
