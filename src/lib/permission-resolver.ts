import type {
  UserProfile,
  GranularPermissionMap,
  ReadWriteEditPermissions,
  UserPermissionOverrides,
} from './types';
import { CENTRAL_SLIDE_REGISTRY, findSlideById } from './central-permission-registry';
import { isTeachingStaff } from './permission-presets';

export type PermissionAction = 'read' | 'write' | 'edit' | 'submit' | 'approve' | 'print';

export interface ActionPermissionSet {
  read: boolean;
  write: boolean;
  edit: boolean;
  submit: boolean;
  approve: boolean;
  print: boolean;
}

export interface PermissionResolutionResult {
  allowed: boolean;
  reason?: string;
  source: 'super-admin' | 'admin-ceiling' | 'slide-override' | 'granular' | 'duty' | 'role-default' | 'denied';
}

/**
 * Unified Permission Resolver for SGPC Ledger
 * 
 * Enforces:
 * 1. Developer / Super-Admin absolute authority.
 * 2. Admin ceiling boundaries (no user or branch can exceed Admin's ceiling).
 * 3. Read prerequisite: If Read is false, write/edit/submit/approve/print are disabled.
 * 4. Write prerequisite for submit: If Write is false, submit is disabled.
 * 5. Approve protection: Staff never receive approval authority unless explicitly permitted.
 * 6. Branch boundary adherence: Resolves permissions uniformly across UI, server actions, exports, and workflows.
 */
export class PermissionResolver {
  /**
   * Check if a user is permitted to perform an action on a slide and optional feature.
   */
  public static can(
    user: Partial<UserProfile> | null | undefined,
    slideId: string,
    action: PermissionAction = 'read',
    featureId?: string,
    context?: {
      branchBoundaries?: GranularPermissionMap | null;
      userPermissionOverrides?: UserPermissionOverrides | null;
    }
  ): boolean {
    const result = this.resolve(user, slideId, action, featureId, context);
    return result.allowed;
  }

  /**
   * Detailed resolution returning whether allowed and the underlying reason/source.
   */
  public static resolve(
    user: Partial<UserProfile> | null | undefined,
    slideId: string,
    action: PermissionAction = 'read',
    featureId?: string,
    context?: {
      branchBoundaries?: GranularPermissionMap | null;
      userPermissionOverrides?: UserPermissionOverrides | null;
    }
  ): PermissionResolutionResult {
    if (!user) {
      return { allowed: false, reason: 'Unauthenticated user', source: 'denied' };
    }

    const role = String(user.role || '').toLowerCase().trim();
    const email = String(user.email || '').toLowerCase().trim();
    const designation = String(user.designation || '').toUpperCase().trim();

    // 1. Developer / Super-Admin — Technical Governance Only
    const isDeveloper =
      role === 'super-admin' ||
      role === 'superadmin' ||
      role === 'developer' ||
      role === 'root';

    if (isDeveloper) {
      // Developer has technical clearance, but ZERO operational approval or financial posting authority
      if (action === 'approve' || (action as string) === 'post') {
        return {
          allowed: false,
          reason: 'Developer / Super Admin has zero operational approval or financial posting authority (Architectural Governance Rule)',
          source: 'denied',
        };
      }
      return { allowed: true, reason: 'Developer technical system clearance', source: 'super-admin' };
    }

    // 2. Auditor / Internal Auditor
    const isAuditor =
      role === 'admin' ||
      role === 'auditor' ||
      role === 'internal_auditor' ||
      designation.includes('INTERNAL AUDITOR');

    if (isAuditor) {
      return { allowed: true, reason: 'Auditor central scrutiny and approval clearance', source: 'role-default' };
    }

    // 2B. Secretary Education (Executive Sanctions)
    const isSecretary =
      role === 'executive' ||
      role === 'secretary_education' ||
      role === 'secretary' ||
      designation.includes('SECRETARY EDUCATION');

    if (isSecretary) {
      return { allowed: true, reason: 'Secretary Education executive sanction clearance', source: 'role-default' };
    }

    // 2C. Assistant Director (Academic Oversight Only)
    const isAssistantDirector =
      role === 'assistant_director' ||
      role === 'assistant-director' ||
      designation.includes('ASSISTANT DIRECTOR');

    if (isAssistantDirector) {
      // Operational financial approvals blocked by default; academic supervision allowed
      if (action === 'approve' || (action as string) === 'post') {
        return {
          allowed: false,
          reason: 'Assistant Director has academic oversight only; operational and financial sanction requires Auditor / Secretary approval',
          source: 'denied',
        };
      }
      return { allowed: true, reason: 'Assistant Director academic supervision clearance', source: 'role-default' };
    }

    // 2D. Principal (Institutional Approval for Own Institution)
    const isPrincipal =
      role === 'principal' ||
      designation.includes('PRINCIPAL') ||
      designation.includes('HEADMASTER');

    if (isPrincipal) {
      return { allowed: true, reason: 'Principal institutional approval clearance', source: 'role-default' };
    }

    // 3. Admin Boundary Ceiling Check (Mandatory for Branch & Staff)
    const branchBoundaries = context?.branchBoundaries;
    if (branchBoundaries && Object.keys(branchBoundaries).length > 0) {
      const branchId = user.branchId || '';
      const bBoundary = branchBoundaries[branchId];
      if (bBoundary && bBoundary[slideId]) {
        const slideBoundary = bBoundary[slideId] as Record<string, any>;
        if (featureId && slideBoundary && slideBoundary[featureId]) {
          const cap = slideBoundary[featureId]?.[action];
          if (cap === false) {
            return {
              allowed: false,
              reason: `Action blocked by Head Office Branch Boundary ceiling for ${slideId}.${featureId}`,
              source: 'admin-ceiling',
            };
          }
        }
      }
    }

    // 4. Slide Overrides Check (e.g. from system_settings/user_permission_overrides)
    const overrides = context?.userPermissionOverrides?.[user.uid || ''] || {};
    
    // Check specific action override key if present (e.g. `${slideId}__${action}`)
    const specificActionKey = `${slideId}__${action}`;
    if (Object.prototype.hasOwnProperty.call(overrides, specificActionKey)) {
      if (overrides[specificActionKey] === false) {
        return { allowed: false, reason: `Action explicitly revoked by user override (${specificActionKey})`, source: 'slide-override' };
      }
    }

    // Check slide-level visibility override
    if (Object.prototype.hasOwnProperty.call(overrides, slideId)) {
      if (overrides[slideId] === false) {
        return { allowed: false, reason: `Slide explicitly disabled by user override (${slideId})`, source: 'slide-override' };
      }
    }

    // 5. Granular Permissions Map Check
    const granular = user.granularPermissions;
    if (granular && granular[slideId]) {
      const moduleGranular = granular[slideId];
      
      if (featureId && moduleGranular[featureId]) {
        const featurePerms = moduleGranular[featureId];
        
        // Strict Action Prerequisites
        if (action !== 'read' && !featurePerms.read) {
          return { allowed: false, reason: 'Read permission is required before other actions', source: 'granular' };
        }
        if (action === 'submit' && (!featurePerms.write || !featurePerms.submit)) {
          return { allowed: false, reason: 'Write and Submit permissions required to submit records', source: 'granular' };
        }
        
        const granted = Boolean(featurePerms[action]);
        return {
          allowed: granted,
          reason: granted ? 'Granted via granular permissions' : 'Action not granted in granular permissions',
          source: 'granular',
        };
      }

      // If no specific feature requested, check slide-level action aggregation
      if (action === 'read') {
        const hasAnyRead = Object.values(moduleGranular).some((sub) => sub.read === true);
        if (hasAnyRead) {
          return { allowed: true, reason: 'Read granted via granular sub-features', source: 'granular' };
        }
      }
    }

    // 6. Operational Assigned Duties Check (Backward Compatibility)
    const duties = user.assignedDuties || {};
    if (duties && Object.keys(duties).length > 0) {
      const dutyAllowed = this.checkDutyPermission(duties, slideId, action, featureId);
      if (dutyAllowed) {
        return { allowed: true, reason: 'Granted via assigned operational duty', source: 'duty' };
      }
    }

    // 7. Role Defaults & Slide Fallback
    const slideDef = findSlideById(slideId);
    if (slideDef && role === 'branch') {
      // Branch accounts have full branch operational clearance by default
      if (action === 'approve') {
        return { allowed: true, reason: 'Branch principal approval authority', source: 'role-default' };
      }
      return { allowed: true, reason: 'Branch default operational clearance', source: 'role-default' };
    }

    // For staff members, default deny unless explicitly granted
    return {
      allowed: false,
      reason: `No permission rule granted action '${action}' on '${slideId}'`,
      source: 'denied',
    };
  }

  /**
   * Helper to verify duty-level authorization
   */
  private static checkDutyPermission(
    duties: Record<string, boolean>,
    slideId: string,
    action: PermissionAction,
    featureId?: string
  ): boolean {
    const dutyMap: Record<string, string[]> = {
      accounts: ['canManageAdvances', 'canManageCheques', 'canManageBudgets', 'canManageGrants', 'canManageBankDetails', 'canManageBRS', 'canManageParties'],
      fee: ['canManageFees', 'canConfigureFeeStructures'],
      salary: ['canManageSalary', 'canManageEmployees', 'canManageAttendance', 'canProcessSalary', 'canCalculateArrears', 'canManageSalaryDrafts', 'canManageSalaryApprovals', 'canAccessSalaryReports'],
      leave: ['canApproveLeaves', 'canViewLeaveHistory', 'canManageLeaves'],
      advances: ['canManageAdvances'],
      inventory: ['canManageStock', 'canManageStore', 'canUpdateStockLevels', 'canViewStockLedger'],
      procurement: ['canManageBills', 'canAccessPurchaseWorkflow', 'canCreatePurchaseOrders', 'canApprovePurchaseOrders', 'canAccessStoreReceipt', 'canAccessBillReview', 'canRecordPayments'],
      fleet: ['canManageFleet'],
      reception: ['canManageEnquiries'],
      library: ['canManageLibraryCatalogue'],
      communication: ['canManageDispatch', 'canManageReceipt', 'canSyncGmail'],
      academics: ['canManageTimetable', 'canManageDigitalDiary', 'canManageStudentAttendance', 'canIssueIdCards', 'canIssueBusPasses', 'canIssueCertificates'],
      report: ['canAccessReports', 'canAccessSalaryReports'],
    };

    const relevant = dutyMap[slideId] || [];
    const hasActiveDuty = relevant.some((d) => duties[d] === true);

    if (!hasActiveDuty) return false;

    if (action === 'read') return true;

    if (action === 'print') {
      const printDuties = ['canAccessSalaryReports', 'canAccessReports', 'canViewStockLedger', 'canManageTimetable', 'canIssueIdCards', 'canIssueBusPasses', 'canIssueCertificates'];
      return relevant.some((d) => printDuties.includes(d) && duties[d] === true);
    }

    if (action === 'submit') {
      const submitDuties = ['canManageSalaryDrafts', 'canRequestStaffProfileUpdates', 'canCreatePurchaseOrders', 'canManageBills', 'canManageDispatch', 'canManageReceipt', 'canManageDigitalDiary'];
      return relevant.some((d) => submitDuties.includes(d) && duties[d] === true);
    }

    if (action === 'approve') {
      const approveDuties = ['canManageSalaryApprovals', 'canApproveLeaves', 'canApprovePurchaseOrders'];
      return relevant.some((d) => approveDuties.includes(d) && duties[d] === true);
    }

    if (action === 'write' || action === 'edit') {
      return hasActiveDuty;
    }

    return false;
  }
}

