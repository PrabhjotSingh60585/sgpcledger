/**
 * SGPC Ledger — Universal Society, Multi-Tenant & Edition Configuration Engine
 *
 * Enables one codebase to serve any school, college, university, trust, or
 * institutional group with independent branding, financial year rules,
 * configurable approval thresholds, and edition-based module licensing.
 */

export type InstitutionType = 'school' | 'college' | 'university' | 'trust' | 'group';
export type TenantEdition = 'school' | 'enterprise' | 'institutional';

export type EduLedgerModuleKey =
  | 'students'
  | 'classes'
  | 'exams'
  | 'diary'
  | 'fees'
  | 'accounting_basic'
  | 'staff'
  | 'attendance'
  | 'leaves'
  | 'salary'
  | 'inventory'
  | 'purchase'
  | 'transport'
  | 'budgets'
  | 'grants'
  | 'tally_recon'
  | 'biometric_cloud'
  | 'ai_timetable'
  | 'ai_assistant'
  | 'multi_institution_admin'
  | 'consolidated_reports'
  | 'unified_approvals'
  | 'custom_policies';

export interface TenantApprovalThreshold {
  minAmount: number;
  maxAmount: number | null;
  tierLabel: string;
  requiredRoles: string[];
}

export interface TenantBranding {
  logoUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  supportEmail?: string;
  website?: string;
}

export interface TenantConfig {
  tenantId: string;
  societyName: string;
  shortName: string;
  institutionType: InstitutionType;
  edition: TenantEdition;
  currency: string;
  locale: string;
  financialYearStartMonth: number; // 1–12 (default 4 = April)
  academicYearLabel: string;
  approvalThresholds: TenantApprovalThreshold[];
  /** Optional explicit module overrides on top of the edition defaults. */
  moduleOverrides?: Partial<Record<EduLedgerModuleKey, boolean>>;
  branding?: TenantBranding;
}

export const EDITION_MODULES: Record<TenantEdition, readonly EduLedgerModuleKey[]> = {
  school: [
    'students',
    'classes',
    'exams',
    'diary',
    'fees',
    'accounting_basic',
    'staff',
    'attendance',
    'leaves',
    'salary',
  ],
  enterprise: [
    'students',
    'classes',
    'exams',
    'diary',
    'fees',
    'accounting_basic',
    'staff',
    'attendance',
    'leaves',
    'salary',
    'inventory',
    'purchase',
    'transport',
    'budgets',
    'grants',
    'tally_recon',
    'biometric_cloud',
    'ai_timetable',
    'ai_assistant',
  ],
  institutional: [
    'students',
    'classes',
    'exams',
    'diary',
    'fees',
    'accounting_basic',
    'staff',
    'attendance',
    'leaves',
    'salary',
    'inventory',
    'purchase',
    'transport',
    'budgets',
    'grants',
    'tally_recon',
    'biometric_cloud',
    'ai_timetable',
    'ai_assistant',
    'multi_institution_admin',
    'consolidated_reports',
    'unified_approvals',
    'custom_policies',
  ],
};

export const DEFAULT_APPROVAL_THRESHOLDS: TenantApprovalThreshold[] = [
  {
    minAmount: 0,
    maxAmount: 4999.99,
    tierLabel: 'Principal / Branch Admin Level',
    requiredRoles: ['principal', 'admin'],
  },
  {
    minAmount: 5000,
    maxAmount: null,
    tierLabel: 'Central Executive Level',
    requiredRoles: ['principal', 'admin', 'secretary_education'],
  },
];

export const DEFAULT_TENANT_CONFIG: TenantConfig = {
  tenantId: 'default',
  societyName: 'SGPC Ledger Institutional Network',
  shortName: 'SGPC Ledger',
  institutionType: 'group',
  edition: 'institutional',
  currency: 'INR',
  locale: 'en-IN',
  financialYearStartMonth: 4,
  academicYearLabel: '2026-27',
  approvalThresholds: DEFAULT_APPROVAL_THRESHOLDS,
};

/** Checks whether a module is licensed & enabled for the given tenant configuration. */
export function isModuleEnabledForTenant(
  config: TenantConfig,
  moduleKey: EduLedgerModuleKey
): boolean {
  if (config.moduleOverrides && typeof config.moduleOverrides[moduleKey] === 'boolean') {
    return Boolean(config.moduleOverrides[moduleKey]);
  }
  return EDITION_MODULES[config.edition].includes(moduleKey);
}

/** Resolves the tenant-configured approval tier for a given expenditure amount. */
export function resolveTenantApprovalTier(
  config: TenantConfig,
  amount: number
): TenantApprovalThreshold {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const thresholds =
    Array.isArray(config.approvalThresholds) && config.approvalThresholds.length > 0
      ? config.approvalThresholds
      : DEFAULT_APPROVAL_THRESHOLDS;

  const matched = thresholds.find(
    (t) => safeAmount >= t.minAmount && (t.maxAmount === null || safeAmount <= t.maxAmount)
  );
  return matched || thresholds[thresholds.length - 1];
}

/** Formats a tenant-isolated cache / localStorage key so tenants never collide. */
export function getTenantStorageKey(
  tenantId: string | null | undefined,
  uid: string | null | undefined,
  key: string
): string {
  const cleanTenant = String(tenantId || 'default').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanUid = String(uid || 'anon').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanKey = String(key || 'state').trim().replace(/[^a-zA-Z0-9_.-]/g, '_');
  return `eduledger::${cleanTenant}::${cleanUid}::${cleanKey}`;
}

/** Fail-closed server/client guard preventing cross-tenant data access. */
export function validateTenantIsolation(
  authenticatedTenantId: string | null | undefined,
  resourceTenantId: string | null | undefined
): { allowed: boolean; reason?: string } {
  const authT = String(authenticatedTenantId || '').trim();
  const resT = String(resourceTenantId || '').trim();
  if (!authT) {
    return { allowed: false, reason: 'Missing authenticated tenantId.' };
  }
  if (!resT) {
    return { allowed: false, reason: 'Resource is missing tenantId binding.' };
  }
  if (authT !== resT) {
    return {
      allowed: false,
      reason: `Cross-tenant access blocked (${authT} cannot access ${resT}).`,
    };
  }
  return { allowed: true };
}
