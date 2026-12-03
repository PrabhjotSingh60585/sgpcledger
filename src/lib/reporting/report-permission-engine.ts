import { resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { hasDepartmentPermission, type HeadOfficeDepartmentId } from '@/lib/head-office-department-service';
import { PermissionResolver } from '@/lib/permission-resolver';
import { normalizePortalRole } from '@/lib/portal-access';
import type { Branch, BranchPermissionBoundaries, UserPermissionOverrides, UserProfile } from '@/lib/types';
import { getReportLinkage } from './report-linkage-registry';

export type ReportPortal = 'institutional' | 'principal' | 'auditor' | 'secretary_education' | 'assistant_director' | 'head_office' | 'staff' | 'student' | 'developer';

const ROLE_PERMISSIONS: Record<ReportPortal, string[]> = {
  institutional: ['reports.view'], principal: ['reports.view', 'reports.academic'],
  auditor: ['reports.view', 'reports.audit', 'reports.financial'],
  secretary_education: ['reports.view', 'reports.consolidated', 'reports.executive'],
  assistant_director: ['reports.view', 'reports.academic', 'reports.institutional'],
  head_office: ['reports.view', 'reports.departmental'],
  staff: ['reports.view.personal'], student: ['reports.view.personal'],
  developer: ['reports.health'],
};

export function canAccessReport(requiredPermissions: string[] = [], grantedPermissions: string[] = []): boolean {
  return requiredPermissions.every((permission) => grantedPermissions.includes(permission));
}

export function permissionsForPortal(portal: ReportPortal): string[] {
  return ROLE_PERMISSIONS[portal] || [];
}

type ReportProfile = Partial<UserProfile> & {
  assignedBranchIds?: string[];
  assignedDepartments?: HeadOfficeDepartmentId[];
};

export interface ReportAccessContext {
  currentUser?: { uid?: string | null; email?: string | null } | null;
  currentUserProfile?: ReportProfile | null;
  currentUserRole?: string | null;
  currentBranchId?: string | null;
  selectedUserIdForAdmin?: string | null;
  allUsers?: Partial<UserProfile>[] | null;
  branches?: Partial<Branch>[] | null;
  userPermissionOverrides?: UserPermissionOverrides;
  branchPermissionBoundaries?: BranchPermissionBoundaries;
  permissionSettingsStatus?: string;
  isProfileLoading?: boolean;
}

export interface ProductionReportReference {
  id: string;
  registryId?: string;
  category?: string;
  href?: string;
  adminOnly?: boolean;
  sourcePermission?: { slideId: string; featureId?: string };
}

type ReportAction = 'read' | 'print';

const REPORT_CATEGORY_FEATURES: Readonly<Record<string, string>> = {
  'Accounting & Tally': 'finance_reports',
  'Fee Management': 'academic_reports',
  'Banking & Payments': 'finance_reports',
  'Budget & Grants': 'finance_reports',
  'Advances & Expenses': 'finance_reports',
  'Salary & Payroll': 'salary_reports',
  'Staff & Attendance': 'salary_reports',
  'Students & Admissions': 'academic_reports',
  'Academics & Teaching': 'academic_reports',
  'Purchase, Inventory & Assets': 'audit_reports',
  'Administration & Governance': 'governance_reports',
};

const REPORT_MODULE_FEATURES: Readonly<Record<string, string>> = {
  accounting: 'finance_reports', fee_management: 'academic_reports', banking: 'finance_reports',
  budget_management: 'finance_reports', salary_payroll: 'salary_reports', staff_hr: 'salary_reports',
  students_admissions: 'academic_reports', academic_management: 'academic_reports',
  purchase_expenses: 'audit_reports', admin_audit: 'governance_reports',
};

const SOURCE_DEPARTMENTS: Readonly<Record<string, readonly HeadOfficeDepartmentId[]>> = {
  accounts: ['accounts'], fee: ['accounts'], salary: ['amla_establishment', 'accounts'],
  staff_dossiers: ['amla_establishment'], budgets: ['accounts'], grant: ['accounts'],
  advance: ['accounts'], procurement: ['purchase'], inventory: ['purchase'],
  student_management: ['academic'], academics: ['academic'], examinations: ['examination'],
  academic_planner: ['academic'], communication: ['dispatch', 'general_admin'],
};

function getReportIdentity(context: ReportAccessContext) {
  const profile = context.currentUserProfile;
  if (!context.currentUser?.uid || !profile || context.isProfileLoading || profile.status === 'suspended' || profile.status === 'deleted') return;
  const declaredRole = String(profile.role || context.currentUserRole || '').trim().toLowerCase();
  const normalized = normalizePortalRole(declaredRole);
  const role = declaredRole === 'hr' || declaredRole === 'payroll_officer' ? 'staff' : normalized;
  return { profile, declaredRole, role };
}

function isTechnicalReportRole(role: ReturnType<typeof normalizePortalRole>) {
  return role === 'superadmin';
}

export function canOpenProductionReport(report: ProductionReportReference, context: ReportAccessContext, action: ReportAction = 'read'): boolean {
  const identity = getReportIdentity(context);
  if (!identity) return false;
  const { profile, role } = identity;
  const linkage = getReportLinkage(report.registryId || report.id);
  if ((report.registryId || linkage) && linkage?.status !== 'active') return false;
  if (!linkage && !report.href) return false;
  if (role === 'student' || role === 'unknown' || isTechnicalReportRole(role)) return false;
  if (report.adminOnly && role !== 'admin' && role !== 'executive') return false;

  const source = linkage?.sourcePermission || report.sourcePermission;
  const feature = linkage ? REPORT_MODULE_FEATURES[linkage.moduleId] : REPORT_CATEGORY_FEATURES[report.category || ''];
  if (!feature || !source) return false;
  if (role === 'assistant_director' && !['student_management', 'academics', 'examinations', 'academic_planner'].includes(source.slideId)) return false;
  if ((role === 'staff' || role === 'head_office') && context.permissionSettingsStatus && context.permissionSettingsStatus !== 'ready') return false;
  const actor = { ...profile, uid: context.currentUser?.uid || profile.uid, branchId: profile.branchId || profile.branchCode, role: role as UserProfile['role'] };
  const permissionContext = {
    branchBoundaries: context.branchPermissionBoundaries,
    userPermissionOverrides: context.userPermissionOverrides,
  };
  const overrides = permissionContext.userPermissionOverrides?.[actor.uid || ''];
  if (overrides?.report === false || overrides?.report__read === false || overrides?.[`report__${action}`] === false ||
    overrides?.[source.slideId] === false || overrides?.[`${source.slideId}__read`] === false) return false;

  const reportActionAllowed = PermissionResolver.can(actor, 'report', action, feature, permissionContext);
  if (role === 'head_office') {
    const departmentGranted = (SOURCE_DEPARTMENTS[source.slideId] || []).some((department) =>
      hasDepartmentPermission(profile.assignedDepartments || [], department, 'view'));
    return departmentGranted && (action === 'read' || reportActionAllowed);
  }

  // Export permission is granted by the report feature. The source slide must also be readable.
  const canReadSource = PermissionResolver.can(actor, source.slideId, 'read', source.featureId, permissionContext);
  return canReadSource && reportActionAllowed;
}

export interface ReportInstitutionScope {
  allowed: boolean;
  institutionIds: string[];
  branchId?: string;
}

const DENIED_SCOPE: ReportInstitutionScope = { allowed: false, institutionIds: [] };

export function getReportInstitutionIds(context: ReportAccessContext): string[] {
  const identity = getReportIdentity(context);
  if (!identity) return [];
  const { profile, role, declaredRole } = identity;
  if (role === 'student' || role === 'unknown' || isTechnicalReportRole(role)) return [];
  const ownId = profile.branchId || profile.branchCode || (role === 'branch' ? context.currentUser?.uid : undefined);
  if (role === 'branch' || role === 'principal' || role === 'staff') return ownId ? [ownId] : [];

  const governed = profile.governedBranchIds?.filter(Boolean) || [];
  const assigned = profile.assignedBranchIds?.filter(Boolean) || [];
  if (governed.length && assigned.length) {
    return [...new Set(governed.filter((branchId) => {
      const aliases = resolveBranchKeys(branchId, context);
      return assigned.some((id) => aliases.has(id.toLowerCase()));
    }))];
  }
  if (governed.length || assigned.length) return [...new Set([...governed, ...assigned])];
  if (role === 'head_office' || declaredRole.includes('auditor')) return ownId ? [ownId] : [];

  const registered = (context.branches || []).flatMap((branch) => {
    const id = branch.branchId || branch.id || branch.branchCode || branch.code;
    return id ? [id] : [];
  });
  const legacy = (context.allUsers || []).flatMap((user) => {
    if (normalizePortalRole(user.role) !== 'branch') return [];
    const id = user.branchId || user.branchCode || user.uid;
    return id && !registered.some((branchId) => resolveBranchKeys(branchId, context).has(id.toLowerCase())) ? [id] : [];
  });
  return [...new Set([...registered, ...legacy, ...(ownId ? [ownId] : [])])];
}

export function resolveReportInstitutionScope(context: ReportAccessContext, requestedId?: string | null, supportsConsolidation = false): ReportInstitutionScope {
  const institutionIds = getReportInstitutionIds(context);
  if (!institutionIds.length) return DENIED_SCOPE;
  const requestedKey = requestedId?.trim().toLowerCase();
  const filtersAllBranches = !requestedKey || ['all', 'all-users', 'global'].includes(requestedKey);
  if (filtersAllBranches && supportsConsolidation) return { allowed: true, institutionIds };

  if (filtersAllBranches) {
    const own = context.currentUserProfile?.branchId || context.currentUserProfile?.branchCode;
    const selected = requestedId ? undefined : context.selectedUserIdForAdmin;
    const preferred = selected || own || (institutionIds.length === 1 ? institutionIds[0] : undefined);
    if (!preferred) return DENIED_SCOPE;
    return resolveReportInstitutionScope(context, preferred);
  }

  const branchId = institutionIds.find((id) => requestedKey && resolveBranchKeys(id, context).has(requestedKey));
  return branchId ? { allowed: true, branchId, institutionIds: [branchId] } : DENIED_SCOPE;
}
