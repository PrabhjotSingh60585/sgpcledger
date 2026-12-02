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

export interface ResolvedSchoolDetails {
  name: string;
  address?: string;
  code?: string;
  phone?: string;
  email?: string;
}

function formatBranchAddress(entity: any): string | undefined {
  if (!entity) return undefined;
  const direct = entity.branchAddress || entity.schoolAddress || entity.address;
  const parts = [
    direct,
    entity.city,
    entity.district,
    entity.state,
    entity.pincode || entity.pinCode,
  ]
    .map((part) => (typeof part === 'string' || typeof part === 'number' ? String(part).trim() : ''))
    .filter(Boolean);
  if (parts.length === 0) return undefined;
  const deduped: string[] = [];
  for (const part of parts) {
    if (!deduped.some((existing) => existing.toLowerCase().includes(part.toLowerCase()))) {
      deduped.push(part);
    }
  }
  return deduped.join(', ');
}

function firstValidName(...candidates: unknown[]): string | undefined {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim() && !isRawIdentifier(candidate)) {
      return candidate.trim();
    }
  }
  return undefined;
}

/**
 * Resolves authenticated school/branch name and contact details from user profile, context, and available branch registries
 */
export function resolveAuthenticatedBranchName(
  profile?: any,
  branches?: any[],
  currentBranchId?: string | null,
  fallback: string = 'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA'
): ResolvedSchoolDetails {
  const targetId = currentBranchId || profile?.branchId || profile?.branchCode;
  const matched =
    branches && branches.length > 0 && targetId
      ? branches.find(
          (b: any) =>
            b.id === targetId ||
            b.code === targetId ||
            b.branchId === targetId ||
            b.branchCode === targetId
        )
      : undefined;

  const resolvedName = firstValidName(
    matched?.schoolName,
    matched?.institutionName,
    matched?.name,
    matched?.branchName,
    matched?.displayName,
    profile?.schoolName,
    profile?.institutionName,
    profile?.branchName,
    profile?.role === 'branch' ? profile?.displayName : undefined
  );

  const address = formatBranchAddress(matched) || formatBranchAddress(profile);
  const code =
    matched?.code ||
    matched?.branchCode ||
    matched?.schoolCode ||
    matched?.udiseCode ||
    matched?.affiliationNo ||
    profile?.branchCode ||
    profile?.schoolCode ||
    profile?.code;
  const phone = matched?.phone || matched?.contactNumber || matched?.mobile || profile?.phone || profile?.mobile;
  const email = matched?.email || matched?.officialEmail || profile?.schoolEmail || profile?.officialEmail;

  if (resolvedName) {
    return {
      name: resolvedName,
      ...(address ? { address } : {}),
      ...(code ? { code: String(code).trim() } : {}),
      ...(phone ? { phone: String(phone).trim() } : {}),
      ...(email ? { email: String(email).trim() } : {}),
    };
  }

  // Check localStorage fallback (for browser offline scenarios)
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem('sgpc_branch_name') || localStorage.getItem('selectedBranchName') || localStorage.getItem('branchName');
      if (stored && !isRawIdentifier(stored)) {
        return {
          name: stored.trim(),
          ...(address ? { address } : {}),
          ...(code ? { code: String(code).trim() } : {}),
          ...(phone ? { phone: String(phone).trim() } : {}),
          ...(email ? { email: String(email).trim() } : {}),
        };
      }
    } catch {}
  }

  const safeFallback = fallback && !isRawIdentifier(fallback) ? fallback : 'BABA AJAPAL SINGH KHALSA PUBLIC SCHOOL, NABHA';
  return {
    name: safeFallback,
    ...(address ? { address } : {}),
    ...(code ? { code: String(code).trim() } : {}),
    ...(phone ? { phone: String(phone).trim() } : {}),
    ...(email ? { email: String(email).trim() } : {}),
  };
}
