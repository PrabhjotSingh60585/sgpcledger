import type { RolePortalType } from '@/components/auth/login-constants';

export type AuthenticatedPortalRole =
  | 'superadmin'
  | 'admin'
  | 'executive'
  | 'assistant_director'
  | 'head_office'
  | 'principal'
  | 'branch'
  | 'staff'
  | 'student'
  | 'unknown';

export function normalizePortalRole(role: unknown): AuthenticatedPortalRole {
  const normalized = String(role || '').trim().toLowerCase().replace(/[_\s]+/g, '-');

  if (normalized === 'superadmin' || normalized === 'super-admin' || normalized === 'developer' || normalized === 'root') return 'superadmin';
  if (normalized === 'admin' || normalized === 'administrator' || normalized === 'auditor' || normalized === 'internal-auditor') return 'admin';
  if (normalized === 'executive' || normalized === 'secretariat' || normalized === 'secretary-education' || normalized === 'secretary') return 'executive';
  if (normalized === 'assistant-director' || normalized === 'assistant_director') return 'assistant_director';
  if (normalized === 'head-office' || normalized === 'headoffice') return 'head_office';
  if (normalized === 'principal') return 'principal';
  if (normalized === 'branch' || normalized === 'branch-manager' || normalized === 'branch-head' || normalized === 'branch-admin') return 'branch';
  if (normalized === 'staff' || normalized === 'user' || normalized === 'employee') return 'staff';
  if (normalized === 'student' || normalized === 'parent' || normalized === 'guardian') return 'student';
  return 'unknown';
}

export function isRoleAllowedForPortal(portal: RolePortalType, role: unknown): boolean {
  const normalized = normalizePortalRole(role);
  if (normalized === 'unknown') return false;
  if (portal === 'super-admin') return normalized === 'superadmin';
  if (portal === 'admin') return normalized === 'admin';
  if (portal === 'executive') return normalized === 'executive';
  if (portal === 'assistant-director') return normalized === 'assistant_director';
  if (portal === 'head-office') return normalized === 'head_office';
  if (portal === 'branch') return normalized === 'branch' || normalized === 'principal';
  if (portal === 'staff') return normalized === 'staff';
  return normalized === 'student';
}

export function getPortalLandingPath(portal: RolePortalType | string): string {
  if (portal === 'super-admin' || portal === 'developer') return '/dashboard/super-admin';
  if (portal === 'admin' || portal === 'auditor') return '/dashboard/auditor';
  if (portal === 'executive' || portal === 'secretary_education') return '/dashboard/executive';
  if (portal === 'assistant-director' || portal === 'assistant_director') return '/dashboard/assistant-director';
  if (portal === 'head-office' || portal === 'head_office') return '/dashboard/head-office';
  if (portal === 'principal') return '/dashboard/principal';
  if (portal === 'branch') return '/dashboard/branch';
  if (portal === 'student') return '/dashboard/student';
  return '/dashboard';
}

