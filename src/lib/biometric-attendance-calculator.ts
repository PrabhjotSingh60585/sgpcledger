/**
 * Biometric Centre 2.0 — Automatic Attendance Calculation Engine
 *
 * Pure, deterministic, immutable-raw-log engine:
 *  - Original biometric punches are NEVER modified.
 *  - Computes First In, Last Out, Working Duration, Late Arrival, Early Departure,
 *    Duplicate Punch Burst Filtering, Missing Punch Exceptions, Half-Day, Weekly Off,
 *    Holidays, and Approved Leave (kept independent from biometric absence).
 *  - A missing punch (single punch) is flagged `missing_punch` for verification —
 *    NEVER silently marked absent or docked from salary.
 */

export interface RawPunchForCalculation {
  employeeId?: string;
  biometricId?: string;
  employeeName?: string;
  logDate?: string; // YYYY-MM-DD
  logTime?: string; // HH:mm or HH:mm:ss
  timestamp?: string;
  direction?: string;
  deviceId?: string;
  serialNumber?: string;
}

export interface AttendancePolicyConfig {
  shiftStartTime?: string; // default "08:30"
  shiftEndTime?: string;   // default "14:30"
  graceMinutes?: number;   // default 15
  fullDayMinHours?: number; // default 5.5
  halfDayMinHours?: number; // default 3.0
  duplicateWindowMinutes?: number; // default 5
  sundayWeeklyOff?: boolean; // default true
}

export type CalculatedAttendanceStatus =
  | 'present'
  | 'late'
  | 'early_departure'
  | 'half_day'
  | 'missing_punch'
  | 'leave_approved'
  | 'holiday'
  | 'weekly_off';

export interface DailyAttendanceSummaryRow {
  key: string; // `${empKey}__${date}`
  employeeKey: string;
  employeeName: string;
  date: string;
  firstIn: string | null;
  lastOut: string | null;
  totalPunches: number;
  validPunches: number;
  ignoredDuplicatePunches: number;
  durationMinutes: number | null;
  durationFormatted: string;
  isLate: boolean;
  lateByMinutes: number;
  isEarlyDeparture: boolean;
  earlyByMinutes: number;
  isMissingPunch: boolean;
  status: CalculatedAttendanceStatus;
  requiresVerification: boolean;
  flags: string[];
  deviceIds: string[];
}

function parseHhMmToMinutes(raw?: string | null): number | null {
  if (!raw) return null;
  const m = String(raw).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

function formatMinutesAsHhMm(totalMinutes: number | null): string {
  if (totalMinutes === null || totalMinutes < 0) return '—';
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function extractDateAndTime(punch: RawPunchForCalculation): { date: string; time: string } | null {
  let date = String(punch.logDate || '').trim().slice(0, 10);
  let time = String(punch.logTime || '').trim();
  const ts = String(punch.timestamp || '').trim();
  if (!date && ts.length >= 10) date = ts.slice(0, 10);
  if (!time && ts.includes('T')) time = ts.split('T')[1].slice(0, 8);
  if (!time && ts.includes(' ')) time = ts.split(' ')[1].slice(0, 8);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (parseHhMmToMinutes(time) === null) return null;
  return { date, time: time.slice(0, 8) };
}

export function computeDailyAttendanceFromPunches(params: {
  punches: RawPunchForCalculation[];
  policy?: AttendancePolicyConfig;
  holidays?: Set<string>;
  approvedLeaveKeys?: Set<string>; // `${employeeKey}__${date}`
}): DailyAttendanceSummaryRow[] {
  const {
    punches,
    policy = {},
    holidays = new Set<string>(),
    approvedLeaveKeys = new Set<string>(),
  } = params;

  const shiftStartMin = parseHhMmToMinutes(policy.shiftStartTime ?? '08:30') ?? 510;
  const shiftEndMin = parseHhMmToMinutes(policy.shiftEndTime ?? '14:30') ?? 870;
  const graceMin = policy.graceMinutes ?? 15;
  const fullDayMin = (policy.fullDayMinHours ?? 5.5) * 60;
  const halfDayMin = (policy.halfDayMinHours ?? 3.0) * 60;
  const dupWindow = policy.duplicateWindowMinutes ?? 5;
  const sundayOff = policy.sundayWeeklyOff !== false;

  const grouped = new Map<
    string,
    {
      employeeKey: string;
      employeeName: string;
      date: string;
      times: Array<{ time: string; minutes: number }>;
      deviceIds: Set<string>;
    }
  >();

  for (const p of punches) {
    const dt = extractDateAndTime(p);
    if (!dt) continue;
    const empKey = String(p.employeeId || p.biometricId || '').trim();
    if (!empKey) continue;
    const empName = String(p.employeeName || '').trim() || 'Unmapped';
    const key = `${empKey}__${dt.date}`;
    const bucket = grouped.get(key) || {
      employeeKey: empKey,
      employeeName: empName,
      date: dt.date,
      times: [],
      deviceIds: new Set<string>(),
    };
    if (bucket.employeeName === 'Unmapped' && empName !== 'Unmapped') bucket.employeeName = empName;
    const minutes = parseHhMmToMinutes(dt.time);
    if (minutes !== null) bucket.times.push({ time: dt.time, minutes });
    const dev = String(p.serialNumber || p.deviceId || '').trim();
    if (dev && dev.toLowerCase() !== 'biometric_device') bucket.deviceIds.add(dev);
    grouped.set(key, bucket);
  }

  const results: DailyAttendanceSummaryRow[] = [];

  for (const [key, b] of grouped.entries()) {
    const sorted = [...b.times].sort((a, c) => a.minutes - c.minutes);

    // Filter duplicate burst punches within duplicateWindowMinutes
    const deduped: Array<{ time: string; minutes: number }> = [];
    let ignoredDuplicatePunches = 0;
    for (const entry of sorted) {
      const prev = deduped[deduped.length - 1];
      if (prev && entry.minutes - prev.minutes <= dupWindow) {
        ignoredDuplicatePunches += 1;
      } else {
        deduped.push(entry);
      }
    }

    const first = deduped[0] || null;
    const last = deduped.length >= 2 ? deduped[deduped.length - 1] : null;
    const durationMinutes = first && last ? last.minutes - first.minutes : null;
    const isMissingPunch = deduped.length === 1;
    const lateByMinutes = first ? Math.max(0, first.minutes - (shiftStartMin + graceMin)) : 0;
    const isLate = lateByMinutes > 0;
    const earlyByMinutes = last ? Math.max(0, shiftEndMin - last.minutes) : 0;
    const isEarlyDeparture = earlyByMinutes > 0;

    const flags: string[] = [];
    if (ignoredDuplicatePunches > 0) flags.push(`${ignoredDuplicatePunches} duplicate punch(es) suppressed`);
    if (isMissingPunch) flags.push('Single punch — verify missing IN/OUT');
    if (isLate) flags.push(`Late by ${lateByMinutes}m`);
    if (isEarlyDeparture) flags.push(`Early departure by ${earlyByMinutes}m`);

    const dateObj = new Date(`${b.date}T00:00:00Z`);
    const isSunday = sundayOff && dateObj.getUTCDay() === 0;
    const isHoliday = holidays.has(b.date);
    const hasLeave = approvedLeaveKeys.has(key);

    let status: CalculatedAttendanceStatus = 'present';
    let requiresVerification = false;

    if (hasLeave) {
      status = 'leave_approved';
      flags.push('Approved leave recorded');
    } else if (isHoliday) {
      status = 'holiday';
    } else if (isSunday) {
      status = 'weekly_off';
    } else if (isMissingPunch) {
      status = 'missing_punch';
      requiresVerification = true;
    } else if (durationMinutes !== null && durationMinutes < halfDayMin) {
      status = 'half_day';
      requiresVerification = true;
      flags.push('Below half-day minimum hours');
    } else if (durationMinutes !== null && durationMinutes < fullDayMin) {
      status = 'half_day';
    } else if (isLate) {
      status = 'late';
    } else if (isEarlyDeparture) {
      status = 'early_departure';
    }

    results.push({
      key,
      employeeKey: b.employeeKey,
      employeeName: b.employeeName,
      date: b.date,
      firstIn: first ? first.time : null,
      lastOut: last ? last.time : null,
      totalPunches: sorted.length,
      validPunches: deduped.length,
      ignoredDuplicatePunches,
      durationMinutes,
      durationFormatted: formatMinutesAsHhMm(durationMinutes),
      isLate,
      lateByMinutes,
      isEarlyDeparture,
      earlyByMinutes,
      isMissingPunch,
      status,
      requiresVerification,
      flags,
      deviceIds: Array.from(b.deviceIds).sort(),
    });
  }

  return results.sort(
    (a, b) => b.date.localeCompare(a.date) || a.employeeKey.localeCompare(b.employeeKey)
  );
}
