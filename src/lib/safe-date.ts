import { format, parseISO, isValid } from 'date-fns';

/**
 * Safely parse any date value into a valid Date object or null.
 * Handles:
 * - Date instances
 * - ISO strings ('2026-11-01', '2026-11-01T12:00:00Z')
 * - Local date strings ('11/01/2026')
 * - Numeric timestamps (1730419200000)
 * - Firestore Timestamp objects ({ seconds: 1730419200, nanoseconds: 0 } or { toDate: () => Date })
 * Never throws RangeError or TypeError.
 */
export function safeParseDate(value: any): Date | null {
  if (value === null || value === undefined || value === '') return null;
  try {
    if (value instanceof Date) {
      return isValid(value) && !isNaN(value.getTime()) ? value : null;
    }
    if (typeof value === 'object' && value !== null) {
      if (typeof value.seconds === 'number') {
        const d = new Date(value.seconds * 1000);
        return isValid(d) && !isNaN(d.getTime()) ? d : null;
      }
      if (typeof (value as any).toDate === 'function') {
        const d = (value as any).toDate();
        return isValid(d) && !isNaN(d.getTime()) ? d : null;
      }
    }
    if (typeof value === 'string' || typeof value === 'number') {
      const raw = String(value).trim();
      if (!raw) return null;
      // First try ISO parse
      const parsed = parseISO(raw);
      if (isValid(parsed) && !isNaN(parsed.getTime())) return parsed;
      // Fallback to standard Date constructor
      const fallback = new Date(value);
      if (isValid(fallback) && !isNaN(fallback.getTime())) return fallback;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Safely format any date value using date-fns format().
 * Returns fallback string if date is invalid or missing.
 * Guarantees zero RangeError: Invalid time value crashes.
 */
export function safeFormatDate(
  value: any,
  formatPattern: string,
  fallback: string = 'N/A'
): string {
  if (value === null || value === undefined || value === '') return fallback;
  try {
    const parsed = safeParseDate(value);
    if (!parsed) return fallback;
    return format(parsed, formatPattern);
  } catch {
    return fallback;
  }
}

