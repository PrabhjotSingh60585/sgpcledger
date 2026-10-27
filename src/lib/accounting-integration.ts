import type { RequestPrincipal } from '@/lib/api-auth';

export type AccountingJournalLine = {
  accountId: string;
  debit: number;
  credit: number;
  narration?: string;
};

export type AccountingPeriod = {
  id: string;
  branchId: string;
  name: string;
  startDate: string;
  endDate: string;
  isLocked: boolean;
  lockedAt?: string;
  lockedBy?: string;
  lockedRole?: string;
  lockReason?: string;
};

export type AccountingSourceEvent = {
  id?: string;
  eventId?: string;
  sourceModule: string;
  sourceRecordId: string;
  branchId: string;
  accountingDate: string;
  currency?: string;
  narration?: string;
  status: string;
  amount?: number;
  requiredApprovals?: string[];
  completedApprovals?: string[];
  isAdjustment?: boolean;
  reversalOfVoucherId?: string;
  auditReason?: string;
  lines: AccountingJournalLine[];
};

export type PostingValidation =
  | { ok: true; totalDebit: number; totalCredit: number }
  | { ok: false; error: string };

const MONEY_EPSILON = 0.005;
const ALLOWED_SOURCE_MODULES = new Set([
  'fee_collection',
  'payroll_disbursement',
  'advance_disbursement',
  'bill_payment',
  'purchase_payment',
  'bank_adjustment',
  'tally_import',
  'manual_journal',
]);

/**
 * Check if a calendar date falls within an explicitly locked accounting period.
 */
export function isAccountingDateLocked(
  accountingDate: string,
  periods: AccountingPeriod[] = []
): { isLocked: boolean; lockedPeriod?: AccountingPeriod } {
  if (!accountingDate || !periods.length) return { isLocked: false };
  const locked = periods.find(
    (p) => p.isLocked && accountingDate >= p.startDate && accountingDate <= p.endDate
  );
  return {
    isLocked: Boolean(locked),
    lockedPeriod: locked,
  };
}

export function validateAccountingSourceEvent(
  value: unknown,
  options?: { lockedPeriods?: AccountingPeriod[] }
): PostingValidation {
  if (!value || typeof value !== 'object') return { ok: false, error: 'Accounting source event is missing or invalid.' };
  const event = value as Partial<AccountingSourceEvent>;

  if (!event.sourceModule || !ALLOWED_SOURCE_MODULES.has(event.sourceModule)) {
    return { ok: false, error: 'Unsupported accounting source module.' };
  }
  if (!event.sourceRecordId?.trim() || !event.branchId?.trim()) {
    return { ok: false, error: 'Source record and branch identifiers are required.' };
  }
  if (!event.accountingDate || !/^\d{4}-\d{2}-\d{2}$/.test(event.accountingDate)) {
    return { ok: false, error: 'Accounting date must use YYYY-MM-DD.' };
  }
  const [year, month, day] = event.accountingDate.split('-').map(Number);
  const parsedDate = new Date(Date.UTC(year, month - 1, day));
  if (parsedDate.getUTCFullYear() !== year || parsedDate.getUTCMonth() !== month - 1 || parsedDate.getUTCDate() !== day) {
    return { ok: false, error: 'Accounting date must be a real calendar date.' };
  }

  // Period Locking Enforcement
  if (options?.lockedPeriods?.length && event.accountingDate) {
    const { isLocked, lockedPeriod } = isAccountingDateLocked(event.accountingDate, options.lockedPeriods);
    if (isLocked) {
      const isAdjustment = event.isAdjustment || event.sourceModule === 'manual_journal';
      if (!isAdjustment && !event.reversalOfVoucherId) {
        return {
          ok: false,
          error: `Accounting period '${lockedPeriod?.name || event.accountingDate.slice(0, 7)}' is locked. Normal postings are blocked; corrections require an authorized adjustment or reversal voucher.`,
        };
      }
      if (!event.auditReason || event.auditReason.trim().length < 8) {
        return {
          ok: false,
          error: `Postings to locked period '${lockedPeriod?.name || event.accountingDate.slice(0, 7)}' require an explicit audit reason of at least 8 characters.`,
        };
      }
    }
  }

  if (event.status !== 'approved' && event.status !== 'ready_to_post') {
    return { ok: false, error: 'Only an approved source event can be posted.' };
  }
  if (!Array.isArray(event.lines) || event.lines.length < 2) {
    return { ok: false, error: 'At least two journal lines are required.' };
  }

  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of event.lines) {
    if (!line || typeof line.accountId !== 'string' || !line.accountId.trim()) {
      return { ok: false, error: 'Every journal line must have an explicit account mapping.' };
    }
    const debit = Number(line.debit);
    const credit = Number(line.credit);
    if (!Number.isFinite(debit) || !Number.isFinite(credit) || debit < 0 || credit < 0) {
      return { ok: false, error: 'Debit and credit values must be finite non-negative amounts.' };
    }
    if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
      return { ok: false, error: 'Each journal line must contain either a debit or a credit, not both.' };
    }
    totalDebit += debit;
    totalCredit += credit;
  }

  if (totalDebit <= 0 || Math.abs(totalDebit - totalCredit) > MONEY_EPSILON) {
    return { ok: false, error: 'Journal is unbalanced. Total debit must equal total credit.' };
  }

  if (event.sourceModule === 'bill_payment') {
    const completed = new Set((event.completedApprovals || []).map((role) => String(role).toLowerCase()));
    const required = ['principal', 'admin'];
    if (Number(event.amount || 0) > 5000) required.push('secretary_education');
    const missing = required.filter((role) => !completed.has(role));
    if (missing.length) {
      const thresholdText = Number(event.amount || 0) > 5000 ? 'Bill above ₹5,000' : 'Bill at or below ₹5,000';
      return { ok: false, error: `${thresholdText} is missing required approvals: ${missing.join(', ')}.` };
    }
  }

  return { ok: true, totalDebit: Number(totalDebit.toFixed(2)), totalCredit: Number(totalCredit.toFixed(2)) };
}

/**
 * System-level Developer/Super Admin is intentionally not treated as an
 * operational approver. Branch-scoped actors can post only to their own branch.
 */
export function canPostAccountingEvent(principal: RequestPrincipal, branchId: string): boolean {
  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || ['superadmin', 'super-admin', 'head_office', 'student', 'user', 'staff'].includes(role)) {
    return false;
  }

  const centralRoles = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'];
  if (centralRoles.includes(role)) return true;

  const branchRoles = ['branch', 'branch_manager', 'principal'];
  if (!branchRoles.includes(role)) return false;
  const ownBranch = String(principal.branchId || principal.profile.branchId || principal.profile.branchCode || '').trim().toLowerCase();
  return Boolean(ownBranch && ownBranch === String(branchId || '').trim().toLowerCase());
}
