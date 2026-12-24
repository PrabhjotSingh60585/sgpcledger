/**
 * EduLedger 2.0 — Multi-Society, Institution & Licensing Service
 * ─────────────────────────────────────────────────────────────────────────────
 * Provides tenant hierarchy types (`Society -> Institution -> Branch`),
 * module entitlement checks, license status validation, and strict
 * cross-society isolation helpers.
 *
 * Non-negotiable rule:
 *   Developer / Super Admin configures societies and licenses only —
 *   they never inherit operational approval or financial posting authority.
 */

export const DEFAULT_SOCIETY_ID = 'default_society';

export type EduLedgerModuleId =
  | 'command_centre'
  | 'accounting'
  | 'fees'
  | 'payroll'
  | 'attendance'
  | 'timetable'
  | 'inventory'
  | 'transport'
  | 'governance'
  | 'ai_connect'
  | 'tally_sync'
  | 'portal_apps';

export const ALL_EDULEDGER_MODULES: EduLedgerModuleId[] = [
  'command_centre',
  'accounting',
  'fees',
  'payroll',
  'attendance',
  'timetable',
  'inventory',
  'transport',
  'governance',
  'ai_connect',
  'tally_sync',
  'portal_apps',
];

export interface SocietyBranding {
  logoUrl?: string;
  primaryColor?: string;
  letterheadHeader?: string;
  displayName?: string;
}

export interface SocietyRecord {
  id: string;
  code: string;
  name: string;
  legalRegistrationNo?: string;
  branding: SocietyBranding;
  defaultFinancialYear: string;
  currency: 'INR';
  status: 'active' | 'suspended' | 'trial';
  licenseId: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionRecord {
  id: string;
  societyId: string;
  code: string;
  name: string;
  type: 'school' | 'college' | 'trust_office' | 'hostel';
  financialYearStartMonth: number; // 4 = April
  branchIds: string[];
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt?: string;
}

export interface TenantLicenseRecord {
  societyId: string;
  plan: 'starter' | 'growth' | 'enterprise' | 'custom';
  status: 'active' | 'grace' | 'expired' | 'suspended';
  maxInstitutions: number;
  maxBranches: number;
  maxStudents: number;
  enabledModules: EduLedgerModuleId[];
  aiMonthlyTokenCap: number;
  validFrom: string;
  validUntil: string;
  updatedBy: string;
  updatedAt: string;
}

export interface TenantScope {
  societyId: string;
  institutionId?: string;
  branchId?: string;
}

export interface TenantActor {
  uid: string;
  role: string;
  societyId?: string | null;
  branchId?: string | null;
  isDeveloper?: boolean;
  isSuperAdmin?: boolean;
}

/**
 * Resolves a tenant scope with backwards-compatible fallback to `default_society`
 * so existing single-society branches continue functioning seamlessly.
 */
export function resolveTenantScope(input?: {
  societyId?: string | null;
  institutionId?: string | null;
  branchId?: string | null;
}): TenantScope {
  const societyId = String(input?.societyId || DEFAULT_SOCIETY_ID).trim() || DEFAULT_SOCIETY_ID;
  const institutionId = input?.institutionId ? String(input.institutionId).trim() : undefined;
  const branchId = input?.branchId ? String(input.branchId).trim() : undefined;
  return { societyId, institutionId, branchId };
}

/**
 * Enforces strict cross-society isolation.
 * - Platform `developer` / `superadmin` may inspect/manage societies for configuration.
 * - All operational and society-scoped roles can access ONLY their own `societyId`.
 */
export function canAccessSociety(actor: TenantActor | null | undefined, targetSocietyId: string): boolean {
  if (!actor || !targetSocietyId) return false;
  const role = String(actor.role || '').toLowerCase().trim();
  const isPlatformConfigRole =
    Boolean(actor.isDeveloper || actor.isSuperAdmin) ||
    role === 'developer' ||
    role === 'superadmin' ||
    role === 'super-admin';

  if (isPlatformConfigRole) return true;
  const actorSociety = String(actor.societyId || DEFAULT_SOCIETY_ID).trim() || DEFAULT_SOCIETY_ID;
  return actorSociety === targetSocietyId.trim();
}

/**
 * Checks whether a society actor may perform operational financial approvals.
 * Non-negotiable EduLedger 2.0 invariant: `developer` / `superadmin` NEVER approves.
 */
export function canApproveOperationsInSociety(
  actor: TenantActor | null | undefined,
  targetSocietyId: string
): boolean {
  if (!actor) return false;
  const role = String(actor.role || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  if (
    actor.isDeveloper ||
    actor.isSuperAdmin ||
    ['developer', 'superadmin', 'super_admin', 'root'].includes(role)
  ) {
    return false;
  }
  if (!canAccessSociety(actor, targetSocietyId)) return false;
  return [
    'society_admin',
    'secretary_education',
    'assistant_director',
    'executive',
    'auditor',
    'admin',
    'principal',
    'branch',
    'branch_manager',
  ].includes(role);
}

/**
 * Returns true if the license is currently usable (active or grace within validity date).
 */
export function isLicenseActive(
  license: Pick<TenantLicenseRecord, 'status' | 'validFrom' | 'validUntil'> | null | undefined,
  asOfDate?: string
): boolean {
  if (!license) return false;
  if (license.status !== 'active' && license.status !== 'grace') return false;
  const ref = (asOfDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  if (license.validFrom && ref < license.validFrom.slice(0, 10)) return false;
  if (license.validUntil && ref > license.validUntil.slice(0, 10)) return false;
  return true;
}

/**
 * Checks if a society's license is active and includes the requested module.
 */
export function hasModuleEntitlement(
  license: TenantLicenseRecord | null | undefined,
  moduleId: EduLedgerModuleId,
  asOfDate?: string
): boolean {
  if (!isLicenseActive(license, asOfDate)) return false;
  return Boolean(license?.enabledModules?.includes(moduleId));
}

/**
 * Builds a default society record for onboarding or lazy migration.
 */
export function buildDefaultSociety(params: {
  id?: string;
  code?: string;
  name: string;
  defaultFinancialYear?: string;
}): SocietyRecord {
  const now = new Date().toISOString();
  const id = params.id || DEFAULT_SOCIETY_ID;
  return {
    id,
    code: params.code || 'SOC-001',
    name: params.name.trim(),
    branding: {
      displayName: params.name.trim(),
      primaryColor: '#0f172a',
    },
    defaultFinancialYear: params.defaultFinancialYear || '2026-27',
    currency: 'INR',
    status: 'active',
    licenseId: id,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Builds a default license record for a newly onboarded society.
 */
export function buildDefaultLicense(params: {
  societyId: string;
  plan?: TenantLicenseRecord['plan'];
  updatedBy: string;
  validFrom?: string;
  validUntil?: string;
  enabledModules?: EduLedgerModuleId[];
}): TenantLicenseRecord {
  const now = new Date().toISOString();
  const year = new Date().getUTCFullYear();
  const plan = params.plan || 'enterprise';
  const limits =
    plan === 'starter'
      ? { maxInstitutions: 2, maxBranches: 3, maxStudents: 1500, aiMonthlyTokenCap: 200_000 }
      : plan === 'growth'
        ? { maxInstitutions: 10, maxBranches: 20, maxStudents: 15_000, aiMonthlyTokenCap: 1_000_000 }
        : { maxInstitutions: 100, maxBranches: 250, maxStudents: 250_000, aiMonthlyTokenCap: 10_000_000 };

  return {
    societyId: params.societyId,
    plan,
    status: 'active',
    ...limits,
    enabledModules: params.enabledModules || [...ALL_EDULEDGER_MODULES],
    validFrom: params.validFrom || `${year}-04-01`,
    validUntil: params.validUntil || `${year + 1}-03-31`,
    updatedBy: params.updatedBy,
    updatedAt: now,
  };
}
