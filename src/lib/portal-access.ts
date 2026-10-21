import type { RolePortalType } from '@/components/auth/login-constants';

export type AuthenticatedPortalRole =
  | 'superadmin'
  | 'admin'
  | 'executive'
  | 'branch'
  | 'staff'
  | 'student'
  | 'unknown';

export function normalizePortalRole(role: unknown): AuthenticatedPortalRole {
  const normalized = String(role || '').trim().toLowerCase().replace(/[_\s]+/g, '-');

  if (normalized === 'superadmin' || normalized === 'super-admin') return 'superadmin';
  if (normalized === 'admin' || normalized === 'administrator') return 'admin';
  if (normalized === 'executive' || normalized === 'secretariat') return 'executive';
  if (normalized === 'branch' || normalized === 'branch-manager' || normalized === 'branch-head') return 'branch';
  if (normalized === 'staff' || normalized === 'user' || normalized === 'employee') return 'staff';
  if (normalized === 'student') return 'student';
  return 'unknown';
}

export function isRoleAllowedForPortal(portal: RolePortalType, role: unknown): boolean {
  const normalized = normalizePortalRole(role);
  if (portal === 'super-admin') return normalized === 'superadmin';
  if (portal === 'admin') return normalized === 'admin';
  if (portal === 'executive') return normalized === 'executive';
  if (portal === 'branch') return normalized === 'branch';
  if (portal === 'staff') return normalized === 'staff';
  return normalized === 'student';
}

export function getPortalLandingPath(portal: RolePortalType): string {
  if (portal === 'super-admin') return '/dashboard/super-admin';
  if (portal === 'executive') return '/dashboard/executive';
  if (portal === 'student') return '/dashboard/student';
  return '/dashboard';
}

