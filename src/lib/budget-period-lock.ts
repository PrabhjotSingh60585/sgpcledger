/**
 * SGPC Ledger – Admin Budget Year/Month Lock & Security Key Unlock
 *
 * Allows Admin to lock any Financial Year or specific Month per branch so
 * branch users cannot edit or manipulate budget figures. Unlocking requires
 * verifying the branch Security Key.
 */

import { verifyBranchUnlockKey } from './branch-unlock-key';

export interface BudgetPeriodLockEntry {
  branchId: string;
  financialYear: string;
  month: string; // 'ALL' for full financial year, or '01'..'12'
  locked: boolean;
  lockedBy?: string;
  lockedAt?: string;
  unlockedBy?: string;
  unlockedAt?: string;
}

const STORAGE_KEY = 'sgpc_budget_period_locks_v1';

export function getBudgetLockKey(branchId: string, financialYear: string, month: string): string {
  return `${branchId.trim()}::${financialYear.trim()}::${month.trim() || 'ALL'}`;
}

export function loadBudgetPeriodLocks(): Record<string, BudgetPeriodLockEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, BudgetPeriodLockEntry>) : {};
  } catch {
    return {};
  }
}

export function saveBudgetPeriodLocks(locks: Record<string, BudgetPeriodLockEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(locks));
  } catch {
    // Ignore storage errors
  }
}

export function isBudgetPeriodLocked(
  locks: Record<string, BudgetPeriodLockEntry>,
  branchId: string,
  financialYear: string,
  month?: string
): boolean {
  const fullYearKey = getBudgetLockKey(branchId, financialYear, 'ALL');
  if (locks[fullYearKey]?.locked) return true;
  if (month && month !== 'ALL') {
    const monthKey = getBudgetLockKey(branchId, financialYear, month);
    if (locks[monthKey]?.locked) return true;
  }
  return false;
}

export function lockBudgetPeriod(
  locks: Record<string, BudgetPeriodLockEntry>,
  params: { branchId: string; financialYear: string; month: string; adminName: string }
): Record<string, BudgetPeriodLockEntry> {
  const key = getBudgetLockKey(params.branchId, params.financialYear, params.month);
  const next = {
    ...locks,
    [key]: {
      branchId: params.branchId,
      financialYear: params.financialYear,
      month: params.month || 'ALL',
      locked: true,
      lockedBy: params.adminName,
      lockedAt: new Date().toISOString(),
    },
  };
  saveBudgetPeriodLocks(next);
  return next;
}

export async function unlockBudgetPeriodWithSecurityKey(
  locks: Record<string, BudgetPeriodLockEntry>,
  params: {
    branchId: string;
    financialYear: string;
    month: string;
    securityKey: string;
    actorName: string;
    db?: any;
  }
): Promise<{ success: boolean; locks: Record<string, BudgetPeriodLockEntry>; error?: string }> {
  if (!params.securityKey.trim()) {
    return { success: false, locks, error: 'Security key is required to unlock this budget period.' };
  }
  const verified = await verifyBranchUnlockKey(params.branchId, params.securityKey.trim(), params.db);
  if (!verified.success) {
    return {
      success: false,
      locks,
      error: verified.reason || 'Invalid security key. Budget period remains locked.',
    };
  }
  const key = getBudgetLockKey(params.branchId, params.financialYear, params.month);
  const next = {
    ...locks,
    [key]: {
      ...(locks[key] || {
        branchId: params.branchId,
        financialYear: params.financialYear,
        month: params.month || 'ALL',
      }),
      locked: false,
      unlockedBy: params.actorName,
      unlockedAt: new Date().toISOString(),
    },
  };
  saveBudgetPeriodLocks(next);
  return { success: true, locks: next };
}
