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

/**
 * Only completed accounting events belong in the official journal.
 * Purchase requisitions, POs, approvals, QR intents and unreconciled bank rows
 * remain operational/commitment records until an actual accounting event occurs.
 */
export const ACCOUNTING_SOURCE_MODULES = [
  'fee_collection',
  'other_income',
  'grant_receipt',
  'expense_booking',
  'vendor_bill',
  'bill_payment',
  'payroll_accrual',
  'payroll_disbursement',
  'advance_disbursement',
  'advance_recovery',
  'purchase_payment',
  'inventory_asset_recognition',
  'bank_transfer',
  'cash_bank_deposit',
  'bank_charge',
  'bank_adjustment',
  'tally_import',
  'manual_journal',
] as const;

export type AccountingSourceModule = (typeof ACCOUNTING_SOURCE_MODULES)[number];

const ALLOWED_SOURCE_MODULES = new Set<string>(ACCOUNTING_SOURCE_MODULES);

export type AccountingSourceEvent = {
  id?: string;
  eventId?: string;
  sourceModule: AccountingSourceModule | string;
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
const MAX_JOURNAL_LINES = 200;
// SGPC Ledger financial books are maintained in INR. Foreign-currency
// transactions must be converted and evidenced before entering this ledger.
const SUPPORTED_ACCOUNTING_CURRENCIES = new Set(['INR']);

export function isSupportedAccountingSourceModule(value: string): value is AccountingSourceModule {
  return ALLOWED_SOURCE_MODULES.has(value);
}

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

  if (!event.sourceModule || !isSupportedAccountingSourceModule(event.sourceModule)) {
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

  if (event.currency && !SUPPORTED_ACCOUNTING_CURRENCIES.has(event.currency)) {
    return { ok: false, error: 'Only INR is currently supported in the SGPC Ledger accounting journal.' };
  }

  // Period locking applies to every source module, not only manual journals.
  if (options?.lockedPeriods?.length) {
    const { isLocked, lockedPeriod } = isAccountingDateLocked(event.accountingDate, options.lockedPeriods);
    if (isLocked) {
      if (event.isAdjustment !== true && !event.reversalOfVoucherId) {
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
  if (!Array.isArray(event.lines) || event.lines.length < 2 || event.lines.length > MAX_JOURNAL_LINES) {
    return { ok: false, error: `A journal must contain between 2 and ${MAX_JOURNAL_LINES} lines.` };
  }
  if (event.amount !== undefined) {
    const amount = Number(event.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, error: 'Accounting event amount must be a finite positive value.' };
    }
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

  if (event.amount !== undefined && Math.abs(totalDebit - Number(event.amount)) > MONEY_EPSILON) {
    return { ok: false, error: 'Journal total does not match the source event amount.' };
  }

  // Bills require an explicit persisted amount; never infer a zero-value bill
  // when the amount is missing. Amount equality was checked against journal totals.
  // Exactly ₹5,000 remains within the Secretary Education threshold.
  if (event.sourceModule === 'vendor_bill' || event.sourceModule === 'bill_payment') {
    if (event.amount === undefined || event.amount === null || !Number.isFinite(Number(event.amount)) || Number(event.amount) <= 0) {
      return { ok: false, error: 'Vendor bill and bill payment events require an explicit positive source amount.' };
    }
    const billAmount = Number(event.amount);
    const completed = new Set((event.completedApprovals || []).map((role) => String(role).trim().toLowerCase()));
    const required = ['principal', 'admin'];
    if (billAmount >= 5000) required.push('secretary_education');
    const missing = required.filter((role) => !completed.has(role));
    if (missing.length) {
      const thresholdText = billAmount >= 5000 ? 'Bill at or above ₹5,000' : 'Bill below ₹5,000';
      return { ok: false, error: `${thresholdText} is missing required approvals: ${missing.join(', ')}.` };
    }
  }

  if (event.sourceModule === 'cash_bank_deposit') {
    if (event.amount === undefined || event.amount === null || !Number.isFinite(Number(event.amount)) || Number(event.amount) <= 0) {
      return { ok: false, error: 'Cash bank deposit events require an explicit positive deposit amount.' };
    }
    // A cash deposit is strictly a Contra JV: Dr Bank Account / Cr Cash-in-Hand.
    // Income and expense accounts are strictly forbidden to prevent duplicate revenue recognition.
    const forbiddenIncomeTerms = ['fee_income', 'tuition_fee', 'student_fee_income', 'revenue', 'admission_fee_income', 'annual_charges_income'];
    for (const line of event.lines) {
      const accId = String(line.accountId || '').toLowerCase();
      if (forbiddenIncomeTerms.some(term => accId.includes(term)) || accId.startsWith('income_')) {
        return {
          ok: false,
          error: 'Cash bank deposit is a balance-sheet Contra transfer (Dr Bank / Cr Cash). Income and fee revenue accounts are forbidden.',
        };
      }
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
