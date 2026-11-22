import { format } from 'date-fns';

/**
 * Safely parses any date string, timestamp number, or Date instance into a valid Date object.
 * Returns null if the value is empty, invalid, or cannot be parsed.
 */
export function parseSafeDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? null : val;
  }
  if (typeof val === 'number') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'string') {
    const cleaned = val.trim();
    if (!cleaned) return null;

    // Support DD-MM-YYYY or DD/MM/YYYY
    const dmy = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (dmy) {
      const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
      return isNaN(d.getTime()) ? null : d;
    }

    const d = new Date(cleaned);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Safely formats a date value with date-fns format string.
 * Never throws RangeError: Invalid time value; returns fallback string instead.
 */
export function safeFormat(val: unknown, fmt: string, fallback = '—'): string {
  const d = parseSafeDate(val);
  if (!d) return fallback;
  try {
    return format(d, fmt);
  } catch {
    return fallback;
  }
}
