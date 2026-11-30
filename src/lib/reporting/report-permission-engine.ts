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
