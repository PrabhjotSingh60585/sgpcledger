/**
 * SGPC Ledger — Portal Registry
 * ─────────────────────────────────────────────────────────────────────────────
 * Single source of truth for:
 *  1. Canonical role resolution (collapses all legacy aliases)
 *  2. Home route per portal
 *  3. Feature capability flags per portal (used by sidebar & server guards)
 *  4. Approval chain constants (₹5,000 threshold — non-negotiable)
 *
 * Design rules:
 *  • Normalize once here, use everywhere — never scatter `if (role === 'branch_manager')` checks.
 *  • UI visibility is derived from capabilities; server-side re-checks are mandatory.
 *  • Developer / Super Admin has ZERO operational approval authority.
 *  • Branch managers cannot act on cross-branch records.
 */

// ─── Canonical Portal IDs ────────────────────────────────────────────────────

export type PortalId =
  | 'developer'
  | 'secretary_education'
  | 'assistant_director'
  | 'auditor'
  | 'head_office'
  | 'principal'
  | 'branch'
  | 'staff'
  | 'student';

// ─── All legacy role aliases → canonical PortalId ───────────────────────────

const ROLE_ALIAS_MAP: Record<string, PortalId> = {
  // Developer / Super Admin
  superadmin:           'developer',
  super_admin:          'developer',
  developer:            'developer',
  root:                 'developer',
  // Secretary Education (legacy stored as 'executive')
  executive:            'secretary_education',
  secretary:            'secretary_education',
  secretary_education:  'secretary_education',
  secretariat:          'secretary_education',
  // Assistant Director (also stored as 'executive' in older accounts — resolved via profile.role)
  assistant_director:   'assistant_director',
  assistant_director_education: 'assistant_director',
  // Auditor / Central Admin
  admin:                'auditor',
  auditor:              'auditor',
  administrator:        'auditor',
  internal_auditor:     'auditor',
  // Head Office
  head_office:          'head_office',
  headoffice:           'head_office',
  // Principal
  principal:            'principal',
  // Branch / Branch Manager
  branch:               'branch',
  branch_manager:       'branch',
  branch_head:          'branch',
  branch_admin:         'branch',
  // Staff / Employee
  staff:                'staff',
  employee:             'staff',
  user:                 'staff',
  teacher:              'staff',
  accountant:           'staff',
  clerk:                'staff',
  // Student / Parent
  student:              'student',
  parent:               'student',
  guardian:             'student',
};

function normalizeRoleKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s\-]+/g, '_');
}

/**
 * Resolve a raw role string (and optional profile.role) to a canonical PortalId.
 * profile.role takes precedence for roles that share the same `currentUserRole` value
 * (e.g. assistant_director vs secretary_education both have effectiveRole='executive').
 *
 * Security rule: Unknown, suspended, or unassigned accounts receive access denied (null / unknown),
 * never an automatic Staff Portal fallback.
 */
export function resolvePortalId(
  effectiveRole: string | null | undefined,
  profileRole?: string | null | undefined
): PortalId | null {
  if (profileRole) {
    const norm = normalizeRoleKey(profileRole);
    if (ROLE_ALIAS_MAP[norm]) return ROLE_ALIAS_MAP[norm];
  }
  if (effectiveRole) {
    const norm = normalizeRoleKey(effectiveRole);
    if (ROLE_ALIAS_MAP[norm]) return ROLE_ALIAS_MAP[norm];
  }
  return null; // Strict default-deny: unknowns receive access denied
}

/**
 * Safe variant of resolvePortalId that returns 'unknown' instead of null
 * for UI components that require a non-null string value.
 */
export function resolvePortalIdSafe(
  effectiveRole: string | null | undefined,
  profileRole?: string | null | undefined
): PortalId | 'unknown' {
  const resolved = resolvePortalId(effectiveRole, profileRole);
  return resolved || 'unknown';
}

// ─── Portal Capability Shape ─────────────────────────────────────────────────

export interface PortalCapabilities {
  // Approval workflow
  canApproveOperational: boolean;   // approve bills, salary, advances
  canApproveLargeAmounts: boolean;  // additional gate for amounts >= ₹5,000
  readonly canSelfApprove: false;   // ALWAYS false — architectural constant
  // Financial modules
  canPostAccounting: boolean;
  canManageBankReconciliation: boolean;
  canViewCrossbranchData: boolean;
  canManageBudgets: boolean;
  // HR / payroll
  canManageSalary: boolean;
  canManageAttendance: boolean;
  canManageLeaves: boolean;
  canManageAdvances: boolean;
  // Student / fees
  canManageFees: boolean;
  canViewStudentData: boolean;
  // Procurement / store
  canManagePurchaseOrders: boolean;
  canManageStore: boolean;
  canManageStock: boolean;
  // Governance (developer only)
  canAccessGovernanceEngine: boolean;
  // Self-service (all portals)
  canViewOwnProfile: boolean;
  canViewOwnPayslip: boolean;
  canRequestLeave: boolean;
  canSubmitGrievance: boolean;
}

export interface PortalDefinition {
  id: PortalId;
  label: string;
  labelPunjabi: string;
  homeRoute: string;
  capabilities: PortalCapabilities;
}

// ─── Approval Thresholds (non-negotiable constants) ──────────────────────────

export const APPROVAL_THRESHOLDS = {
  /** Bills < this amount only require Principal + Auditor/Admin */
  LARGE_AMOUNT_INR: 5_000,
  /** Ordered stages for amounts < ₹5,000 */
  STANDARD_CHAIN:      ['principal', 'auditor'] as PortalId[],
  /** Ordered stages for amounts >= ₹5,000 (Secretary Education is final gate) */
  LARGE_AMOUNT_CHAIN:  ['principal', 'auditor', 'secretary_education'] as PortalId[],
} as const;

export function requiresLargeAmountApproval(amountInRupees: number): boolean {
  return amountInRupees >= APPROVAL_THRESHOLDS.LARGE_AMOUNT_INR;
}

export function getApprovalChain(amountInRupees: number): readonly PortalId[] {
  return requiresLargeAmountApproval(amountInRupees)
    ? APPROVAL_THRESHOLDS.LARGE_AMOUNT_CHAIN
    : APPROVAL_THRESHOLDS.STANDARD_CHAIN;
}

// ─── Base (all-false) capabilities ──────────────────────────────────────────

const BASE: PortalCapabilities = {
  canApproveOperational:     false,
  canApproveLargeAmounts:    false,
  canSelfApprove:            false,
  canPostAccounting:         false,
  canManageBankReconciliation: false,
  canViewCrossbranchData:    false,
  canManageBudgets:          false,
  canManageSalary:           false,
  canManageAttendance:       false,
  canManageLeaves:           false,
  canManageAdvances:         false,
  canManageFees:             false,
  canViewStudentData:        false,
  canManagePurchaseOrders:   false,
  canManageStore:            false,
  canManageStock:            false,
  canAccessGovernanceEngine: false,
  canViewOwnProfile:         true,   // everyone can see their own profile
  canViewOwnPayslip:         false,
  canRequestLeave:           false,
  canSubmitGrievance:        false,
};

// ─── Portal Registry ─────────────────────────────────────────────────────────

export const PORTAL_REGISTRY: Record<PortalId, PortalDefinition> = {

  developer: {
    id: 'developer',
    label: 'Developer Portal',
    labelPunjabi: 'ਡਿਵੈਲਪਰ ਪੋਰਟਲ',
    homeRoute: '/dashboard/super-admin',
    capabilities: {
      ...BASE,
      canViewCrossbranchData:    true, // read-only technical audit
      canAccessGovernanceEngine: true,
      // Zero operational approvals or financial postings — architectural guarantee
      canApproveOperational:     false,
      canApproveLargeAmounts:    false,
      canPostAccounting:         false,
    },
  },

  secretary_education: {
    id: 'secretary_education',
    label: 'Secretary Education',
    labelPunjabi: 'ਸਕੱਤਰ ਸਿੱਖਿਆ',
    homeRoute: '/dashboard/executive',
    capabilities: {
      ...BASE,
      canApproveOperational:   true,
      canApproveLargeAmounts:  true, // final gate for amounts >= ₹5,000
      canPostAccounting:       true,
      canViewCrossbranchData:  true,
      canManageBudgets:        true,
      canManageSalary:         true,
      canManageAdvances:       true,
      canManageLeaves:         true,
      canManageFees:           true,
      canViewStudentData:      true,
      canManagePurchaseOrders: true,
      canViewOwnPayslip:       true,
      canRequestLeave:         true,
    },
  },

  assistant_director: {
    id: 'assistant_director',
    label: 'Assistant Director',
    labelPunjabi: 'ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ',
    homeRoute: '/dashboard/assistant-director',
    capabilities: {
      ...BASE,
      // Academic oversight only — no financial approvals or accounting posting by default
      canApproveOperational:   false,
      canApproveLargeAmounts:  false,
      canPostAccounting:       false,
      canViewCrossbranchData:  true,
      canManageBudgets:        false,
      canManageSalary:         false,
      canManageAdvances:       false,
      canManageLeaves:         true,
      canManageFees:           false,
      canViewStudentData:      true,
      canManagePurchaseOrders: false,
      canViewOwnPayslip:       true,
      canRequestLeave:         true,
    },
  },

  auditor: {
    id: 'auditor',
    label: 'Auditor Control Centre',
    labelPunjabi: 'ਆਡੀਟਰ ਕੰਟਰੋਲ ਸੈਂਟਰ',
    homeRoute: '/dashboard/auditor',
    capabilities: {
      ...BASE,
      canApproveOperational:        true,
      canApproveLargeAmounts:       false, // Secretary Education handles final stage >= ₹5,000
      canPostAccounting:            true,
      canManageBankReconciliation:  true,
      canViewCrossbranchData:       true,
      canManageBudgets:             true,
      canManageSalary:              true,
      canManageAttendance:          true,
      canManageLeaves:              true,
      canManageAdvances:            true,
      canManageFees:                true,
      canViewStudentData:           true,
      canManagePurchaseOrders:      true,
      canManageStore:               true,
      canManageStock:               true,
      canViewOwnPayslip:            true,
      canRequestLeave:              true,
    },
  },

  head_office: {
    id: 'head_office',
    label: 'Head Office',
    labelPunjabi: 'ਮੁੱਖ ਦਫ਼ਤਰ',
    homeRoute: '/dashboard/head-office',
    capabilities: {
      ...BASE,
      canViewCrossbranchData: true,
      canManageBudgets:       true,
      canManageSalary:        true,
      canManageLeaves:        true,
      canManageFees:          true,
      canViewStudentData:     true,
      canViewOwnPayslip:      true,
      canRequestLeave:        true,
    },
  },

  principal: {
    id: 'principal',
    label: 'Principal',
    labelPunjabi: 'ਪ੍ਰਿੰਸੀਪਲ',
    homeRoute: '/dashboard/principal',
    capabilities: {
      ...BASE,
      canApproveOperational:   true,  // first approval stage for branch submissions
      canApproveLargeAmounts:  false, // escalates to Auditor/Admin
      canManageSalary:         true,
      canManageAttendance:     true,
      canManageLeaves:         true,
      canManageAdvances:       true,
      canManageFees:           true,
      canViewStudentData:      true,
      canManagePurchaseOrders: true,
      canManageStore:          true,
      canManageStock:          true,
      canViewOwnPayslip:       true,
      canRequestLeave:         true,
    },
  },

  branch: {
    id: 'branch',
    label: 'Branch',
    labelPunjabi: 'ਸ਼ਾਖਾ',
    homeRoute: '/dashboard',
    capabilities: {
      ...BASE,
      canApproveOperational:   false, // Branch submits; cannot approve own records
      canManageSalary:         true,
      canManageAttendance:     true,
      canManageLeaves:         true,
      canManageAdvances:       true,
      canManageFees:           true,
      canViewStudentData:      true,
      canManagePurchaseOrders: true,
      canManageStore:          true,
      canManageStock:          true,
      canManageBudgets:        true,
      canViewOwnPayslip:       true,
      canRequestLeave:         true,
      canSubmitGrievance:      true,
    },
  },

  staff: {
    id: 'staff',
    label: 'Staff Portal',
    labelPunjabi: 'ਸਟਾਫ਼ ਪੋਰਟਲ',
    homeRoute: '/dashboard',
    capabilities: {
      ...BASE,
      canViewOwnPayslip:  true,
      canRequestLeave:    true,
      canSubmitGrievance: true,
    },
  },

  student: {
    id: 'student',
    label: 'Student Portal',
    labelPunjabi: 'ਵਿਦਿਆਰਥੀ ਪੋਰਟਲ',
    homeRoute: '/dashboard/student',
    capabilities: {
      ...BASE,
      canManageFees:      true,  // view & pay own fees only
      canViewStudentData: true,
    },
  },
};

// ─── Convenience Helpers ─────────────────────────────────────────────────────

export function getPortal(portalId: PortalId): PortalDefinition {
  return PORTAL_REGISTRY[portalId];
}

export function portalCan(
  portalId: PortalId,
  capability: keyof PortalCapabilities
): boolean {
  return (PORTAL_REGISTRY[portalId]?.capabilities[capability] ?? false) as boolean;
}
