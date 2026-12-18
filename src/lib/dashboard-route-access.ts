import { resolvePortalId } from './portal-registry';
import type { useData } from '@/context/data-context';
import { GRANULAR_SYSTEM_MODULES } from '@/lib/granular-permissions';
import { isFeatureAuthorized } from '@/lib/permission-presets';

type AccessContext = Pick<ReturnType<typeof useData>, 'currentUser' | 'currentUserRole' | 'currentUserProfile' | 'userPermissionOverrides' | 'branchPermissionBoundaries' | 'isProfileLoading' | 'isSuperAdmin' | 'isExecutive'>;

export function slideForDashboardRoute(pathname: string, searchParams: Pick<URLSearchParams, 'get'>) {
  if (/^\/dashboard\/(academics|class-management|live-classes)(\/|$)/.test(pathname)) return 'academics';
  if (pathname === '/dashboard/banking') {
    const tab = searchParams.get('tab');
    if (tab === 'brs') return 'brs';
    if (tab === 'cheques') return 'cheque';
    if (tab === 'accounts') return 'bank_accounts';
    return 'bank';
  }

  if (pathname === '/dashboard/student-management') {
    return searchParams.get('tab') === 'attendance' ? 'student_attendance' : 'student_management';
  }

  const routeFeatures: Record<string, string> = {
    '/dashboard/salary': 'salary',
    '/dashboard/reports/salary-audit': 'salary',
    '/dashboard/bills-approval': 'procurement',
    '/dashboard/leaves': 'leave',
    '/dashboard/staff-documents': 'staff_dossiers',
    '/dashboard/profile': 'staff_dossiers',
    '/dashboard/bill-management': 'procurement',
    '/dashboard/inventory': 'inventory',
    '/dashboard/accounts/tally-integration': 'accounts',
    '/dashboard/tally-import-sync': 'accounts',
    '/dashboard/accounts': 'accounts',
    '/dashboard/accounting-integration': 'accounts',
    '/dashboard/staff': 'staff_dossiers',
    '/dashboard/attendance': 'salary',
    '/dashboard/advances': 'advance',
    '/dashboard/fleet': 'fleet',
    '/dashboard/fee-management': 'fee',
    '/dashboard/budgets': 'budgets',
    '/dashboard/grant': 'grant',
    '/dashboard/dispatch': 'communication',
    '/dashboard/workflows': 'workflows',
    '/dashboard/surveys': 'surveys',
    '/dashboard/reports': 'report',
    '/dashboard/reports/pending-salaries': 'pending_salary',
    '/dashboard/user-management': 'user_permissions',
    '/dashboard/feedback': 'feedback',
    '/dashboard/timetable': 'timetable',
    '/dashboard/digital-diary': 'digital_diary',
    '/dashboard/examinations': 'examinations',
    '/dashboard/academic-planner': 'academic_planner',
    '/dashboard/e-learning': 'e_learning',
    '/dashboard/batch-modules': 'batch_modules',
    '/dashboard/student-ranking': 'student_ranking',
    '/dashboard/id-cards': 'id_cards',
    '/dashboard/bus-pass': 'bus_pass',
    '/dashboard/certificates': 'certificates',
    '/dashboard/student-management': 'student_management',
    '/dashboard/reception': 'reception',
    '/dashboard/library': 'library',
    '/dashboard/messaging': 'messaging',
  };

  return routeFeatures[pathname] || (pathname.startsWith('/dashboard/accounts/') ? 'accounts' : null);

}

export function isDashboardSlideHidden(staffSlideForRoute: string | null, {
  currentUser, currentUserRole, currentUserProfile, userPermissionOverrides, branchPermissionBoundaries,
  isProfileLoading, isSuperAdmin, isExecutive,
}: AccessContext) {
  if (!staffSlideForRoute || isProfileLoading || isSuperAdmin || isExecutive) return false;

  // The institutional Admin/Auditor portal is a central oversight role.
  // Do not infer a one-slide restriction from a display name or designation:
  // that previously hid every mapped operational slide and redirected users
  // back to the dashboard, even when the account role was Admin.
  const auditor = resolvePortalId(currentUserRole, currentUserProfile?.role) === 'auditor';
  if (auditor && ['academics', 'academic_planner', 'examinations', 'timetable', 'student_ranking', 'e_learning', 'batch_modules'].includes(staffSlideForRoute)) return true;

  const role = String(currentUserProfile?.role || currentUserRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const isBranchAccount = ['branch', 'branch_manager', 'branch_head'].includes(role);
  const uid = currentUser?.uid || currentUserProfile?.uid;
  const linkedEmpId = (currentUserProfile as any)?.linkedEmployeeDocId;
  const empId = currentUserProfile?.employeeId;
  const candidateIds = [uid, linkedEmpId, empId].filter(Boolean) as string[];

  // Find the explicit slide assignment. A Branch requires an Admin grant; Staff
  // requires a Branch grant (or a recognized assigned duty for legacy setups).
  let override: boolean | undefined;
  for (const id of candidateIds) {
    if (userPermissionOverrides[id]?.[staffSlideForRoute] !== undefined) {
      override = userPermissionOverrides[id][staffSlideForRoute];
      break;
    }
  }
  if (override === false && !(isBranchAccount && staffSlideForRoute === 'user_permissions')) return true;

  if (currentUserRole === 'admin') return false;

  // Admin's granular boundary caps mapped operational modules for both Branch and Staff.
  // Slide-only features use the explicit slide assignment above.
  const branchKeys = [
    currentUserProfile?.branchId,
    currentUserProfile?.branchCode,
    (currentUserProfile as any)?.branchUid,
    ...(isBranchAccount ? [uid, currentUserProfile?.uid] : []),
  ].filter(Boolean).map((value) => String(value));
  let effectiveBoundary: any = null;
  for (const key of branchKeys) {
    if (branchPermissionBoundaries[key]) {
      effectiveBoundary = branchPermissionBoundaries[key];
      break;
    }
  }
  const granularModule = GRANULAR_SYSTEM_MODULES.find((item) => item.featureId === staffSlideForRoute);
  if (granularModule && effectiveBoundary && !isBranchAccount) {
    const moduleBoundary = effectiveBoundary[granularModule.id] || effectiveBoundary[staffSlideForRoute];
    if (!moduleBoundary || !Object.values(moduleBoundary).some((permission: any) => permission?.read === true)) {
      return true;
    }
  }

  if (isBranchAccount) return false;
  if (override === true) return false;

  const isPermitted = isFeatureAuthorized(
    staffSlideForRoute,
    currentUserProfile?.designation || currentUserRole,
    currentUserProfile?.assignedDuties
  );
  return !isPermitted;

}
