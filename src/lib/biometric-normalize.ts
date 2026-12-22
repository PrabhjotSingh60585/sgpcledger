/**
 * Shared normalization helpers for biometric punch ingestion.
 *
 * Biometric devices, MySQL tables and desktop sync agents all send slightly
 * different payload shapes ("2026-08-15T07:51:11", "2026-08-15 07:51:11",
 * "2026/08/15", "07:51", Excel rows, ...).
 *
 * Historically the sync endpoints only guarded with `length >= 10`, which let
 * truncated values such as "2026-08-" (present in local_biometric_db.json)
 * reach Firestore `attendance_logs` and corrupt month aggregation plus the
 * attendance auto-processor. These helpers are the single validation gate used
 * by every ingest / read path so invalid punches are rejected instead of stored.
 */

const DATE_PREFIX_RE = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/;
const DMY_DATE_RE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/;
const COMPACT_YMD_RE = /^(\d{4})(\d{2})(\d{2})/;
const TIME_RE = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i;
const DATE_WITH_SEPARATOR_RE = /^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{4})[T\s]/;

export type NormalizedPunchType = 'IN' | 'OUT' | 'OFF';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function buildYmd(year: number, month: number, day: number): string {
  if (!year || !month || !day) return '';
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return '';
  }
  return `${year}-${pad(month)}-${pad(day)}`;
}

function buildHms(hours: number, minutes: number, seconds: number): string {
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
    return '';
  }
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Normalizes any supported date representation to "YYYY-MM-DD", or '' when the
 * value cannot be trusted.
 */
export function normalizePunchDate(value: unknown): string {
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return '';
    return buildYmd(value.getFullYear(), value.getMonth() + 1, value.getDate());
  }

  const raw = String(value ?? '').trim();
  if (!raw) return '';

  const withoutTime = raw.replace('T', ' ').split(' ')[0];
  const match = withoutTime.match(DATE_PREFIX_RE);
  if (match) {
    return buildYmd(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  // Indian / RealTime / eSSL format: DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = withoutTime.match(DMY_DATE_RE);
  if (dmyMatch) {
    return buildYmd(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
  }

  // Compact format: YYYYMMDD or YYYYMMDDHHmmss
  const compactMatch = withoutTime.match(COMPACT_YMD_RE);
  if (compactMatch && (withoutTime.length === 8 || withoutTime.length === 14)) {
    return buildYmd(Number(compactMatch[1]), Number(compactMatch[2]), Number(compactMatch[3]));
  }

  return '';
}

/**
 * Normalizes any supported time representation to "HH:MM:SS", or '' when the
 * value cannot be trusted.
 *
 * A full timestamp is also accepted and reduced to its time portion so callers
 * can pass either `LogTime` or `LogDateTime` style values.
 */
export function normalizePunchTime(value: unknown): string {
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return '';
    return buildHms(value.getHours(), value.getMinutes(), value.getSeconds());
  }

  const raw = String(value ?? '').trim();
  if (!raw) return '';

  // Reduce "2026-08-15 07:51:11.000" (and ISO variants) to "07:51:11.000".
  const timePortion = DATE_WITH_SEPARATOR_RE.test(raw)
    ? (raw.replace('T', ' ').split(' ')[1] || '')
    : raw;

  const match = timePortion.match(TIME_RE);
  if (!match) return '';

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] || 0);
  const meridiem = (match[4] || '').toLowerCase();

  if (meridiem === 'pm' && hours < 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;

  return buildHms(hours, minutes, seconds);
}

/**
 * Combines a validated date + time into the canonical punch timestamp written to
 * Firestore (`YYYY-MM-DDTHH:MM:SS`). Returns '' when the date is unusable.
 */
export function combinePunchDateTime(date: unknown, time: unknown): string {
  const cleanDate = normalizePunchDate(date);
  if (!cleanDate) return '';
  const cleanTime = normalizePunchTime(time) || '00:00:00';
  return `${cleanDate}T${cleanTime}`;
}

/**
 * Derives the YYYY-MM partition key used by month filters / bulk deletes.
 */
export function monthKeyFromDate(date: unknown): string {
  const cleanDate = normalizePunchDate(date);
  return cleanDate ? cleanDate.substring(0, 7) : '';
}

export function isValidMonthKey(value: unknown): boolean {
  return /^\d{4}-\d{2}$/.test(String(value ?? '').trim());
}

/**
 * Normalizes In/Out/Off style directions coming from many device vendors.
 */
export function normalizePunchType(value: unknown): NormalizedPunchType {
  const raw = String(value ?? '').trim().toUpperCase();
  if (!raw) return 'IN';
  if (raw === 'OFF' || raw === 'WO' || raw === 'H' || raw.includes('WEEK') || raw.includes('HOLIDAY')) {
    return 'OFF';
  }
  // ZKTeco style numeric flags: 0 = In, 1 = Out.
  if (raw === '1') return 'OUT';
  if (raw.includes('OUT') || raw === 'O') return 'OUT';
  return 'IN';
}

export function isOutPunch(value: unknown): boolean {
  return normalizePunchType(value) === 'OUT';
}
