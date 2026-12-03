import { format, isValid, parseISO } from 'date-fns';
import { resolveBranchKeys } from '../branch-alias-resolver';
import type { Branch, UserProfile } from '../types';

const indianCurrencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const plainDecimalFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Format monetary amount with Indian Rupee symbol or plain format
 */
export function formatReportCurrency(amount: unknown, showSymbol: boolean = true): string {
  const num = parseNumericValue(amount);
  const formatted = plainDecimalFormatter.format(num);
  if (showSymbol) {
    return 'Rs. ' + formatted;
  }
  return formatted;
}

export function formatReportPercentage(value: number): string {
  return `${value.toFixed(2)}%`;
}

/**
 * Parses numeric values safely from strings, numbers, or currency representations
 */
export function parseNumericValue(val: unknown): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : 0;
  }
  if (!val) return 0;
  const cleaned = String(val)
    .replace(/[₹,$\s]|Rs\.?|INR/gi, '')
    .replace(/\((.*)\)/, '-$1')
    .trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Formats date into standard audit format: DD-MMM-YYYY or custom pattern
 */
export function formatReportDate(val: unknown, pattern: string = 'dd-MMM-yyyy'): string {
  if (!val) return '-';
  if (val instanceof Date) {
    return isValid(val) ? format(val, pattern) : '-';
  }
  const str = String(val).trim();
  if (!str) return '-';

  try {
    const parsedIso = parseISO(str);
    if (isValid(parsedIso)) return format(parsedIso, pattern);

    const parsedDate = new Date(str);
    if (isValid(parsedDate)) return format(parsedDate, pattern);
  } catch {}

  return str;
}

/**
 * Sanitizes filename to prevent unsafe characters across OS file systems
 */
export function sanitizeReportFilename(name: string, extension: string = ''): string {
  const clean = name
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  const ext = extension ? (extension.startsWith('.') ? extension : `.${extension}`) : '';
  return clean ? `${clean}${ext}` : `SGPC_Report${ext}`;
}

/**
 * Checks if a string is a raw system ID, UID, or email
 */
export function isRawIdentifier(val?: string | null): boolean {
  if (!val) return true;
  const s = val.trim();
  if (!s || ['unknown', 'system', 'all', 'default', 'null', 'undefined'].includes(s.toLowerCase())) return true;
  if (s.includes('@')) return true; // email
  if (/^[a-zA-Z0-9]{20,}$/.test(s) && /\d/.test(s)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return true; // UUID
  return false;
}

/**
 * Resolves authenticated branch name from user profile, context, and available branch registries
 */
export function resolveAuthenticatedBranchName(
  profile?: (Partial<UserProfile> & { branchAddress?: string; address?: string; code?: string }) | null,
  branches?: (Partial<Branch> & { schoolName?: string; institutionName?: string; displayName?: string; address?: string })[],
  currentBranchId?: string | null,
  fallback = 'SGPC Central Directorate',
  allUsers?: Partial<UserProfile>[],
): { name: string; address?: string; code?: string } {
  const target = currentBranchId || profile?.branchId || profile?.branchCode;
  const keys = resolveBranchKeys(target, { branches, allUsers, currentUserProfile: profile });
  const belongsToTarget = (...ids: (string | undefined)[]) => ids.some((id) => id && keys.has(id.trim().toLowerCase()));
  const branch = target && branches?.find((entry) => belongsToTarget(entry.id, entry.branchId, entry.branchCode, entry.code, entry.contactEmail));
  if (branch) {
    const name = [branch.branchName, branch.name, branch.schoolName, branch.institutionName, branch.displayName]
      .find((value) => !isRawIdentifier(value) && !belongsToTarget(value));
    if (name) return { name: name.trim(), address: branch.address, code: branch.branchCode || branch.code };
  }

  const branchUser = target && allUsers?.find((user) =>
    [user.uid, user.id, user.email].some((value) => value?.trim().toLowerCase() === target.trim().toLowerCase()));
  const source = branchUser || (!target || belongsToTarget(profile?.uid, profile?.id, profile?.email, profile?.branchId, profile?.branchCode) ? profile : null);
  const name = [source?.branchName, source?.schoolName, source?.role === 'branch' ? source.displayName : undefined]
    .find((value) => !isRawIdentifier(value) && !belongsToTarget(value));
  if (name) return { name: name.trim(), address: source === profile ? profile?.branchAddress || profile?.address : undefined, code: source?.branchCode };

  return { name: !isRawIdentifier(fallback) ? fallback : 'SGPC Central Directorate' };
}
