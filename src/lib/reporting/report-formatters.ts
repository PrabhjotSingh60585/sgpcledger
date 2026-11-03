import { format, isValid, parseISO } from 'date-fns';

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
  if (['unknown', 'system', 'all', 'default', 'null', 'undefined'].includes(s.toLowerCase())) return true;
  if (s.includes('@')) return true; // email
  if (s.length >= 10 && /^[a-zA-Z0-9_-]+$/.test(s) && !s.includes(' ')) return true; // Firebase UID / raw ID
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return true; // UUID
  return false;
}

/**
 * Resolves authenticated branch name from user profile, context, and available branch registries
 */
export function resolveAuthenticatedBranchName(
  profile?: any,
  branches?: any[],
  currentBranchId?: string | null,
  fallback: string = 'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA'
): { name: string; address?: string; code?: string } {
  // 1. Direct branchName on authenticated user profile
  if (profile?.branchName && !isRawIdentifier(profile.branchName)) {
    return {
      name: profile.branchName.trim(),
      address: profile.branchAddress || profile.address,
      code: profile.branchCode || profile.code,
    };
  }

  // 2. Check matched branch in branches collection
  if (branches && branches.length > 0) {
    const targetId = currentBranchId || profile?.branchId;
    if (targetId) {
      const matched = branches.find(
        (b: any) =>
          b.id === targetId ||
          b.code === targetId ||
          b.branchId === targetId ||
          b.branchCode === targetId
      );
      if (matched) {
        const name = matched.name || matched.branchName || matched.schoolName || matched.institutionName || matched.displayName;
        if (name && !isRawIdentifier(name)) {
          return {
            name: name.trim(),
            address: matched.address,
            code: matched.code || matched.branchCode,
          };
        }
      }
    }
  }

  // 3. User display name if role is branch-centric
  if (profile?.role === 'branch' && profile?.displayName && !isRawIdentifier(profile.displayName)) {
    return { name: profile.displayName.trim() };
  }

  // 4. Check localStorage fallback (for browser offline scenarios)
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('sgpc_branch_name') || localStorage.getItem('selectedBranchName') || localStorage.getItem('branchName');
      if (stored && !isRawIdentifier(stored)) {
        return { name: stored.trim() };
      }
    } catch {}
  }

  const safeFallback = fallback && !isRawIdentifier(fallback) ? fallback : 'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA';
  return { name: safeFallback };
}
