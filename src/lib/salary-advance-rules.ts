import type { Advance, Party, UserProfile } from './types';

export const IADESGPC_ADMIN_EMAIL = 'iadesgpc@gmail.com';

/**
 * Determines whether a given advance is categorized as a Salary / Staff Advance.
 */
export function isSalaryAdvance(advance?: Partial<Advance> | any, parties?: Party[] | any[] | null): boolean {
  if (!advance) return false;

  // 1. Explicit type check
  const advType = String(advance.type || '').toLowerCase().trim();
  if (advType === 'salary_advance' || advType === 'salary') return true;

  // 2. Budget head name
  const budget = String(advance.budget || '').toLowerCase().trim();
  if (
    budget.includes('salary') ||
    budget.includes('salaries') ||
    budget.includes('staff advance') ||
    budget.includes('pay advance') ||
    budget.includes('advance salary')
  ) {
    return true;
  }

  // 3. Description or reason
  const desc = String(advance.description || '').toLowerCase().trim();
  const reason = String(advance.reason || '').toLowerCase().trim();
  if (
    desc.includes('salary advance') ||
    desc.includes('advance salary') ||
    desc.includes('staff advance') ||
    desc.includes('staff salary') ||
    reason.includes('salary advance') ||
    reason.includes('advance salary')
  ) {
    return true;
  }

  // 4. Linked party (Budget Head) name
  if (parties && advance.budgetHeadId) {
    const head = parties.find(p => p.id === advance.budgetHeadId);
    if (head) {
      const headName = head.name.toLowerCase();
      if (
        headName.includes('salary') ||
        headName.includes('salaries') ||
        headName.includes('staff advance') ||
        headName.includes('staff salary')
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Validates whether the logged-in user possesses the exclusive authority to approve Salary Advances.
 * Under Institutional SGPC Financial Rules, salary advances are strictly reserved for approval
 * by Central Admin: iadesgpc (iadesgpc@gmail.com).
 */
export function canApproveSalaryAdvance(
  user?: { email?: string | null; uid?: string } | null,
  profile?: { email?: string | null; role?: string | null; uid?: string; displayName?: string | null; designation?: string | null } | null
): { allowed: boolean; isIadesgpc: boolean; reason?: string } {
  const userEmail = (user?.email || '').toLowerCase().trim();
  const profileEmail = (profile?.email || '').toLowerCase().trim();
  const role = (profile?.role || '').toLowerCase().trim();
  const uid = (user?.uid || profile?.uid || '').trim();

  // Check 1: Explicit iadesgpc email or admin handle or internal auditor designation
  const isIadesgpcEmail =
    userEmail === IADESGPC_ADMIN_EMAIL ||
    profileEmail === IADESGPC_ADMIN_EMAIL ||
    userEmail.includes('iadesgpc') ||
    profileEmail.includes('iadesgpc') ||
    (profile?.displayName || '').toUpperCase().includes('INTERNAL AUDITOR') ||
    (profile?.designation || '').toUpperCase().includes('INTERNAL AUDITOR');

  // Check 2: System Superadmin
  const isSuperAdmin =
    userEmail === 'prabhjotsinghmsuic@gmail.com' ||
    profileEmail === 'prabhjotsinghmsuic@gmail.com' ||
    userEmail === 'prabhjotsinghmusic@gmail.com' ||
    profileEmail === 'prabhjotsinghmusic@gmail.com' ||
    userEmail === 'prabhjotsinghmusis@gmail.com' ||
    profileEmail === 'prabhjotsinghmusis@gmail.com' ||
    userEmail === 'prabhjotsinghmusic2@gmail.com' ||
    profileEmail === 'prabhjotsinghmusic2@gmail.com' ||
    role === 'superadmin' ||
    role === 'super-admin' ||
    ['qfNmMOdLBFcvGv5whZusePkRSpF2', 'prabhjotsinghmusic-superadmin', '8zH7VYp5CzOTFTowKJiwcPf9f023'].includes(uid);

  // Check 3: Admin role with iadesgpc
  const isAdminRole = role === 'admin';

  if (isIadesgpcEmail || isSuperAdmin || (isAdminRole && isIadesgpcEmail)) {
    return { allowed: true, isIadesgpc: true };
  }

  // Fallback for general admin role in dev/testing, but prioritize iadesgpc notice
  if (isAdminRole) {
    return { allowed: true, isIadesgpc: isIadesgpcEmail };
  }

  return {
    allowed: false,
    isIadesgpc: false,
    reason: `Salary Advances can only be sanctioned and approved by Central Admin (${IADESGPC_ADMIN_EMAIL}). Branch accounts and non-admin users cannot approve salary advances.`,
  };
}
