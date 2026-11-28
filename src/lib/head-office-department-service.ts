/**
 * SGPC Ledger – Head Office Department & Granular Access Control Service
 *
 * Replaces broad Executive capabilities for Head Office employees with
 * configurable departmental assignments and granular permissions:
 * view, scrutinise, recommend, certify, approve, execute.
 */

export type HeadOfficeDepartmentId =
  | 'accounts'
  | 'amla_establishment'
  | 'academic'
  | 'examination'
  | 'dispatch'
  | 'development'
  | 'purchase'
  | 'affiliation_recognition'
  | 'legal_compliance'
  | 'general_admin';

export type GranularPermission =
  | 'view'
  | 'scrutinise'
  | 'recommend'
  | 'certify'
  | 'approve'
  | 'execute';

export interface HeadOfficeDepartmentConfig {
  id: HeadOfficeDepartmentId;
  name: string;
  punjabiName: string;
  responsibilities: string;
  allowedPermissions: GranularPermission[];
  sidebarSections: string[];
}

export const HEAD_OFFICE_DEPARTMENTS: HeadOfficeDepartmentConfig[] = [
  {
    id: 'accounts',
    name: 'Accounts Branch',
    punjabiName: 'ਲੇਖਾ ਸ਼ਾਖਾ',
    responsibilities: 'Financial files, budgets, grants and reconciliation review',
    allowedPermissions: ['view', 'scrutinise', 'recommend'],
    sidebarSections: ['central', 'office_processing', 'finance', 'reporting'],
  },
  {
    id: 'amla_establishment',
    name: 'Amla / Establishment Branch',
    punjabiName: 'ਅਮਲਾ ਸ਼ਾਖਾ',
    responsibilities: 'Staff service records, appointments and qualifications',
    allowedPermissions: ['view', 'scrutinise', 'recommend'],
    sidebarSections: ['central', 'office_processing', 'establishment', 'reporting'],
  },
  {
    id: 'academic',
    name: 'Academic Branch',
    punjabiName: 'ਅਕਾਦਮਿਕ ਸ਼ਾਖਾ',
    responsibilities: 'Educational compliance and academic correspondence',
    allowedPermissions: ['view', 'scrutinise', 'recommend'],
    sidebarSections: ['central', 'office_processing', 'academics', 'reporting'],
  },
  {
    id: 'examination',
    name: 'Examination Branch',
    punjabiName: 'ਪ੍ਰੀਖਿਆ ਸ਼ਾਖਾ',
    responsibilities: 'Examination administration and reports',
    allowedPermissions: ['view', 'scrutinise', 'recommend'],
    sidebarSections: ['central', 'office_processing', 'academics', 'reporting'],
  },
  {
    id: 'dispatch',
    name: 'Dispatch Branch',
    punjabiName: 'ਡਿਸਪੈਚ ਸ਼ਾਖਾ',
    responsibilities: 'Inward and outward official correspondence',
    allowedPermissions: ['view', 'scrutinise', 'execute'],
    sidebarSections: ['central', 'office_processing', 'correspondence', 'reporting'],
  },
  {
    id: 'development',
    name: 'Development Branch',
    punjabiName: 'ਵਿਕਾਸ ਸ਼ਾਖਾ',
    responsibilities: 'Construction and infrastructure projects',
    allowedPermissions: ['view', 'scrutinise', 'recommend'],
    sidebarSections: ['central', 'office_processing', 'development', 'reporting'],
  },
  {
    id: 'purchase',
    name: 'Purchase Branch',
    punjabiName: 'ਖਰੀਦ ਸ਼ਾਖਾ',
    responsibilities: 'Procurement documentation and permissions',
    allowedPermissions: ['view', 'scrutinise', 'recommend'],
    sidebarSections: ['central', 'office_processing', 'development', 'reporting'],
  },
  {
    id: 'affiliation_recognition',
    name: 'Affiliation & Recognition Branch',
    punjabiName: 'ਮਾਨਤਾ ਸ਼ਾਖਾ',
    responsibilities: 'Recognition, affiliation and institutional documentation',
    allowedPermissions: ['view', 'scrutinise', 'recommend'],
    sidebarSections: ['central', 'office_processing', 'governance', 'reporting'],
  },
  {
    id: 'legal_compliance',
    name: 'Legal & Compliance Branch',
    punjabiName: 'ਕਾਨੂੰਨੀ ਅਤੇ ਪਾਲਣਾ ਸ਼ਾਖਾ',
    responsibilities: 'Legal cases, deadlines and regulatory records',
    allowedPermissions: ['view', 'scrutinise', 'recommend'],
    sidebarSections: ['central', 'office_processing', 'governance', 'reporting'],
  },
  {
    id: 'general_admin',
    name: 'General Administration',
    punjabiName: 'ਜਨਰਲ ਪ੍ਰਸ਼ਾਸਨ',
    responsibilities: 'Office files, meetings and administrative instructions',
    allowedPermissions: ['view', 'scrutinise', 'recommend', 'execute'],
    sidebarSections: [
      'central',
      'office_processing',
      'correspondence',
      'governance',
      'reporting',
    ],
  },
];

export interface HeadOfficeEmployeeAssignment {
  userId: string;
  assignedDepartments: HeadOfficeDepartmentId[];
  assignedBranchIds: string[]; // empty = none; explicit list for branch isolation
  canViewConfidential: boolean;
}

export function getAllowedSidebarSections(
  assignedDepartments: HeadOfficeDepartmentId[]
): Set<string> {
  const sections = new Set<string>(['personal']);
  for (const deptId of assignedDepartments) {
    const cfg = HEAD_OFFICE_DEPARTMENTS.find((d) => d.id === deptId);
    if (cfg) {
      for (const s of cfg.sidebarSections) {
        sections.add(s);
      }
    }
  }
  return sections;
}

export function hasDepartmentPermission(
  assignedDepartments: HeadOfficeDepartmentId[],
  targetDepartment: HeadOfficeDepartmentId,
  permission: GranularPermission
): boolean {
  if (!assignedDepartments.includes(targetDepartment)) return false;
  const cfg = HEAD_OFFICE_DEPARTMENTS.find((d) => d.id === targetDepartment);
  return Boolean(cfg?.allowedPermissions.includes(permission));
}
