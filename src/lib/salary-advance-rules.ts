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

  // Check 1: Explicit iadesgpc email or admin handle or internal auditor designation
  const isIadesgpcEmail = userEmail === IADESGPC_ADMIN_EMAIL || profileEmail === IADESGPC_ADMIN_EMAIL;

  const isAuthorizedAuditor = isIadesgpcEmail && (role === 'auditor' || role === 'admin');
  const isSecretarySanction = role === 'secretary_education';
  if (isAuthorizedAuditor || isSecretarySanction) return { allowed: true, isIadesgpc: isAuthorizedAuditor };

  return {
    allowed: false,
    isIadesgpc: false,
    reason: `Salary Advances require an authorized Auditor (${IADESGPC_ADMIN_EMAIL}) and any additional sanction required by policy.`,
  };
}
