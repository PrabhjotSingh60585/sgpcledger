import type {
  BiometricRecord,
  Employee,
  HolidayData,
  HolidayItem,
  LeaveRequest,
  TimetableSubstitutionLog,
} from './types';

/**
 * SGPC Ledger — Attendance / Academic Bridge
 * ---------------------------------------------------------------------------
 * One shared place that answers "was this staff member in, absent, or on a
 * holiday?" using the SAME biometric attendance matrix and holiday calendar
 * that payroll already uses. The Academic Timetable / Substitution Centre then
 * reads the answer instead of relying on leave requests alone, so a teacher who
 * simply did not punch is still detected as absent and a substitute is offered.
 */

const ABSENT_STATUSES = new Set(['A', 'ABSENT', 'CL', 'ML', 'LWP', 'LWP-S', 'LOP']);
const PRESENT_STATUSES = new Set(['P', 'PRESENT', 'OD', 'ON DUTY', 'HD', 'HALF DAY', 'WO', 'H']);

export function toDateKey(value?: string | Date | null): string {
  if (!value) return '';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }
  return String(value).trim().slice(0, 10);
}

export function getHolidayForDate(
  holidays: HolidayData | null | undefined,
  date: string | Date
): HolidayItem | null {
  const key = toDateKey(date);
  if (!key) return null;

  const items: HolidayItem[] = Array.isArray(holidays?.holidayItems) ? holidays!.holidayItems! : [];
  const match = items.find((item) => toDateKey(item.date) === key);
  if (match) return match;

  const dates: string[] = Array.isArray(holidays?.holidays) ? holidays!.holidays : [];
  if (dates.some((d) => toDateKey(d) === key)) {
    return {
      id: `hol-${key}`,
      date: key,
      name: 'Institutional Holiday',
      category: 'institutional',
      description: 'Designated holiday',
    };
  }
  return null;
}

export function isHolidayDate(holidays: HolidayData | null | undefined, date: string | Date): boolean {
  return Boolean(getHolidayForDate(holidays, date));
}

export function isSundayDate(date: string | Date): boolean {
  const key = toDateKey(date);
  if (!key) return false;
  const parsed = new Date(`${key}T00:00:00`);
  return !Number.isNaN(parsed.getTime()) && parsed.getDay() === 0;
}

/** Weekday name used by the timetable grid. */
export function getTimetableDayName(date: string | Date): string {
  const key = toDateKey(date);
  const parsed = new Date(`${key}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return 'Monday';
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][parsed.getDay()];
}

export type StaffAttendanceState = {
  employeeId: string;
  date: string;
  /** 'P' | 'HD' | 'OD' | 'A' | 'CL' | 'ML' | 'LWP' | 'WO' | 'H' */
  status: string;
  isAbsent: boolean;
  isPresent: boolean;
  isHoliday: boolean;
  isWeeklyOff: boolean;
  holidayName?: string;
  record?: BiometricRecord;
  /** Periods this staff member covered as a substitute on this date. */
  coveredPeriods: number;
  /** Classes this staff member covered as a substitute on this date. */
  coveredClasses: string[];
  /** Periods this staff member was absent from but a substitute covered. */
  relievedPeriods: number;
};

function readStatus(record: BiometricRecord): string {
  const raw = String(record.status || '').trim().toUpperCase();
  if (raw) return raw;
  if (record.inTime) return 'P';
  return 'A';
}

/** True when the attendance matrix holds at least one record for this date. */
export function hasAttendanceForDate(
  records: BiometricRecord[] | null | undefined,
  date: string | Date
): boolean {
  const key = toDateKey(date);
  if (!key) return false;
  return (records || []).some((record) => toDateKey(record?.date) === key);
}

/**
 * Resolve one staff member's attendance for one date from the attendance matrix,
 * honouring the institutional holiday calendar and the weekly off.
 */
export function getStaffAttendanceState({
  records,
  employeeId,
  date,
  holidays,
  substitutions,
  assumeAbsentWhenMissing = true,
}: {
  records: BiometricRecord[] | null | undefined;
  employeeId: string;
  date: string | Date;
  holidays?: HolidayData | null;
  substitutions?: TimetableSubstitutionLog[] | null;
  /** When the matrix has no rows for the date, do not infer absence. */
  assumeAbsentWhenMissing?: boolean;
}): StaffAttendanceState {
  const key = toDateKey(date);
  const holiday = getHolidayForDate(holidays, key);
  const coverage = getSubstitutionCoverageForTeacher({ substitutions, teacherId: employeeId, date: key });

  if (holiday) {
    return {
      employeeId,
      date: key,
      status: 'H',
      isAbsent: false,
      isPresent: false,
      isHoliday: true,
      isWeeklyOff: false,
      holidayName: holiday.name,
      coveredPeriods: coverage.coveredPeriods,
      coveredClasses: coverage.coveredClasses,
      relievedPeriods: coverage.relievedPeriods,
    };
  }

  if (isSundayDate(key)) {
    return {
      employeeId,
      date: key,
      status: 'WO',
      isAbsent: false,
      isPresent: false,
      isHoliday: false,
      isWeeklyOff: true,
      coveredPeriods: coverage.coveredPeriods,
      coveredClasses: coverage.coveredClasses,
      relievedPeriods: coverage.relievedPeriods,
    };
  }

  const wanted = String(employeeId || '').trim();
  const record = (records || []).find(
    (r) => String(r?.employeeId || '').trim() === wanted && toDateKey(r?.date) === key
  );

  if (!record) {
    // No punch and no manual mark in the matrix on a working day = absent —
    // but only when the matrix has actually been processed for this date.
    return {
      employeeId,
      date: key,
      status: assumeAbsentWhenMissing ? 'A' : 'NA',
      isAbsent: assumeAbsentWhenMissing,
      isPresent: false,
      isHoliday: false,
      isWeeklyOff: false,
      coveredPeriods: coverage.coveredPeriods,
      coveredClasses: coverage.coveredClasses,
      relievedPeriods: coverage.relievedPeriods,
    };
  }

  const status = readStatus(record);
  const isAbsent = ABSENT_STATUSES.has(status);
  const isPresent = !isAbsent && PRESENT_STATUSES.has(status);

  return {
    employeeId,
    date: key,
    status,
    isAbsent,
    isPresent,
    isHoliday: false,
    isWeeklyOff: false,
    record,
    coveredPeriods: coverage.coveredPeriods,
    coveredClasses: coverage.coveredClasses,
    relievedPeriods: coverage.relievedPeriods,
  };
}

export type SubstitutionCoverage = {
  coveredPeriods: number;
  coveredClasses: string[];
  relievedPeriods: number;
  relievedClasses: string[];
  substituteNames: string[];
  reasons: string[];
};

function matchesTeacher(
  log: TimetableSubstitutionLog,
  { id, name }: { id?: string; name?: string }
): boolean {
  const targetId = String(id || '').trim();
  const targetName = String(name || '').trim().toLowerCase();
  if (targetId && String(log.originalTeacherId || '').trim() === targetId) return false;
  if (targetId && String(log.substituteTeacherId || '').trim() === targetId) return true;
  if (targetName && String(log.substituteTeacherName || '').trim().toLowerCase() === targetName) return true;
  return false;
}

/**
 * Count the periods a teacher covered as a substitute (and the periods they were
 * relieved from) on a date. Active logs only.
 */
export function getSubstitutionCoverageForTeacher({
  substitutions,
  teacherId,
  teacherName,
  date,
}: {
  substitutions: TimetableSubstitutionLog[] | null | undefined;
  teacherId: string;
  teacherName?: string;
  date: string | Date;
}): SubstitutionCoverage {
  const key = toDateKey(date);
  const active = (substitutions || []).filter(
    (log) => log && log.status === 'active' && toDateKey(log.date) === key
  );

  const covered = active.filter((log) => matchesTeacher(log, { id: teacherId, name: teacherName }));
  const relieved = active.filter((log) => {
    const originalId = String(log.originalTeacherId || '').trim();
    const originalName = String(log.originalTeacherName || '').trim().toLowerCase();
    if (originalId && originalId === String(teacherId || '').trim()) return true;
    if (!originalId && teacherName && originalName === teacherName.trim().toLowerCase()) return true;
    return false;
  });

  return {
    coveredPeriods: covered.length,
    coveredClasses: covered.map((log) => `${log.className}${log.section ? `-${log.section}` : ''} · ${log.subject}`),
    relievedPeriods: relieved.length,
    relievedClasses: relieved.map((log) => `${log.className}${log.section ? `-${log.section}` : ''} · ${log.subject}`),
    substituteNames: relieved.map((log) => log.substituteTeacherName).filter(Boolean),
    reasons: relieved.map((log) => log.reason).filter(Boolean),
  };
}

/**
 * Build the set of staff ids that the biometric matrix says are absent on a
 * date. Approved leave requests are merged in so an absence recorded through
 * the leave desk is never missed, and holidays / weekly offs yield an empty set.
 */
export function buildAbsentStaffIds({
  employees,
  records,
  date,
  holidays,
  leaveRequests,
}: {
  employees: Employee[] | null | undefined;
  records: BiometricRecord[] | null | undefined;
  date: string | Date;
  holidays?: HolidayData | null;
  leaveRequests?: LeaveRequest[] | null;
}): Set<string> {
  const key = toDateKey(date);
  const absent = new Set<string>();

  if (!key || isHolidayDate(holidays, key) || isSundayDate(key)) return absent;

  // Never infer absence from an empty matrix — attendance must be processed first.
  const assumeAbsentWhenMissing = hasAttendanceForDate(records, key);

  (employees || []).forEach((employee) => {
    const state = getStaffAttendanceState({
      records,
      employeeId: employee.id,
      date: key,
      holidays,
      assumeAbsentWhenMissing,
    });
    if (state.isAbsent) absent.add(employee.id);
  });

  (leaveRequests || []).forEach((leave: any) => {
    const status = String(leave?.status || '').toLowerCase();
    const approved = status === 'approved' || status === 'sanctioned';
    if (!approved) return;
    const start = toDateKey(leave?.startDate);
    const end = toDateKey(leave?.endDate) || start;
    if (!start || !end) return;
    if (key >= start && key <= end) {
      const id = String(leave?.employeeId || '').trim();
      if (id) absent.add(id);
    }
  });

  return absent;
}

/** Quick lookup of matrix status per employee for a single date. */
export function buildAttendanceStateIndex({
  records,
  employees,
  date,
  holidays,
  substitutions,
}: {
  records: BiometricRecord[] | null | undefined;
  employees: Employee[] | null | undefined;
  date: string | Date;
  holidays?: HolidayData | null;
  substitutions?: TimetableSubstitutionLog[] | null;
}): Map<string, StaffAttendanceState> {
  const index = new Map<string, StaffAttendanceState>();
  (employees || []).forEach((employee) => {
    index.set(
      employee.id,
      getStaffAttendanceState({
        records,
        employeeId: employee.id,
        date,
        holidays,
        substitutions,
      })
    );
  });
  return index;
}

/** Human label for a matrix status, used in badges. */
export function describeAttendanceStatus(state: StaffAttendanceState): string {
  if (state.isHoliday) return `Holiday${state.holidayName ? ` · ${state.holidayName}` : ''}`;
  if (state.isWeeklyOff) return 'Weekly Off';
  switch (state.status) {
    case 'P':
      return 'Present (biometric)';
    case 'HD':
      return 'Half Day (biometric)';
    case 'OD':
      return 'On Duty (biometric)';
    case 'A':
      return 'Absent (biometric)';
    case 'CL':
      return 'Casual Leave';
    case 'ML':
      return 'Medical Leave';
    case 'LWP':
      return 'Leave Without Pay';
    case 'NA':
      return 'Attendance not recorded';
    default:
      return state.status || 'Unknown';
  }
}

export interface FeedHealthEvalInput {
  records: BiometricRecord[] | null | undefined;
  employees: Employee[] | null | undefined;
  date: string | Date;
  cutoffTime?: string; // HH:mm e.g. '08:45'
  nowIso?: string;
  lastSyncIso?: string;
  timeZone?: string;
  staleThresholdMinutes?: number;
  minCoverageRatio?: number;
}

export interface EvaluatedAttendanceHealth {
  state: 'HEALTHY' | 'PENDING_CUTOFF' | 'STALE' | 'INCOMPLETE';
  date: string;
  cutoffTime: string;
  isPastCutoff: boolean;
  expectedStaffCount: number;
  observedStaffCount: number;
  coverageRatio: number;
  reason: string;
}

function getLocalClockMinutes(isoString: string | undefined, timeZone = 'Asia/Kolkata'): { dateKey: string; minutes: number } {
  const dt = isoString ? new Date(isoString) : new Date();
  const safeDt = Number.isNaN(dt.getTime()) ? new Date() : dt;
  const dateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(safeDt);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(safeDt);
  const h = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return { dateKey, minutes: h * 60 + m };
}

function parseHHMM(hhmm = '08:45'): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm).trim());
  if (!m) return 8 * 60 + 45;
  return Number(m[1]) * 60 + Number(m[2]);
}

/**
 * Evaluates whether biometric attendance data for a date is trustworthy enough
 * to declare same-day absences: checks reporting cutoff, sync freshness, and coverage ratio.
 */
export function evaluateAttendanceFeedHealth({
  records,
  employees,
  date,
  cutoffTime = '08:45',
  nowIso,
  lastSyncIso,
  timeZone = 'Asia/Kolkata',
  staleThresholdMinutes = 120,
  minCoverageRatio = 0.25,
}: FeedHealthEvalInput): EvaluatedAttendanceHealth {
  const dateKey = toDateKey(date);
  const expectedStaffCount = (employees || []).filter(
    (e) => e.status !== 'Terminated' && e.status !== 'Resigned'
  ).length;
  const observedIds = new Set(
    (records || [])
      .filter((r) => toDateKey(r?.date) === dateKey && r?.employeeId)
      .map((r) => String(r.employeeId).trim())
  );
  const observedStaffCount = observedIds.size;
  const coverageRatio = expectedStaffCount > 0 ? observedStaffCount / expectedStaffCount : 1;

  const localNow = getLocalClockMinutes(nowIso, timeZone);
  const cutoffMin = parseHHMM(cutoffTime);
  const isPastCutoff =
    localNow.dateKey > dateKey || (localNow.dateKey === dateKey && localNow.minutes >= cutoffMin);

  if (!isPastCutoff) {
    return {
      state: 'PENDING_CUTOFF',
      date: dateKey,
      cutoffTime,
      isPastCutoff: false,
      expectedStaffCount,
      observedStaffCount,
      coverageRatio,
      reason: `Before branch reporting cutoff (${cutoffTime} ${timeZone}). Missing punches remain PENDING.`,
    };
  }

  if (lastSyncIso) {
    const syncMs = new Date(lastSyncIso).getTime();
    const nowMs = nowIso ? new Date(nowIso).getTime() : Date.now();
    if (Number.isFinite(syncMs) && Number.isFinite(nowMs)) {
      const ageMinutes = (nowMs - syncMs) / 60000;
      if (ageMinutes > staleThresholdMinutes) {
        return {
          state: 'STALE',
          date: dateKey,
          cutoffTime,
          isPastCutoff: true,
          expectedStaffCount,
          observedStaffCount,
          coverageRatio,
          reason: `Biometric feed stale (${Math.round(ageMinutes)} min old > ${staleThresholdMinutes} min). Status is UNKNOWN.`,
        };
      }
    }
  }

  if (expectedStaffCount >= 4 && coverageRatio < minCoverageRatio) {
    return {
      state: 'INCOMPLETE',
      date: dateKey,
      cutoffTime,
      isPastCutoff: true,
      expectedStaffCount,
      observedStaffCount,
      coverageRatio,
      reason: `Attendance sync incomplete (${observedStaffCount}/${expectedStaffCount} rows). Holding automatic absence trigger.`,
    };
  }

  return {
    state: 'HEALTHY',
    date: dateKey,
    cutoffTime,
    isPastCutoff: true,
    expectedStaffCount,
    observedStaffCount,
    coverageRatio,
    reason: `Healthy feed (${observedStaffCount}/${expectedStaffCount} observed past cutoff ${cutoffTime}).`,
  };
}

export interface TimedStaffAttendanceResult {
  employeeId: string;
  date: string;
  effectiveStatus: 'P' | 'A' | 'CL' | 'EL' | 'SL' | 'OD' | 'HD' | 'H' | 'WO' | 'PENDING' | 'UNKNOWN';
  isDefinitelyAbsentFullDay: boolean;
  isPresent: boolean;
  isPendingCutoff: boolean;
  isUnknownHealth: boolean;
  unavailableIntervals: Array<{ startMin: number; endMin: number; reason: string }>;
  reason: string;
}

/**
 * Timed attendance resolver respecting cutoff, feed health, and partial-day unavailability (HD).
 */
export function getStaffTimedAttendanceState({
  records,
  employees,
  employeeId,
  date,
  holidays,
  substitutions,
  leaveRequests = [],
  cutoffTime = '08:45',
  nowIso,
  lastSyncIso,
  timeZone = 'Asia/Kolkata',
}: {
  records: BiometricRecord[] | null | undefined;
  employees: Employee[] | null | undefined;
  employeeId: string;
  date: string | Date;
  holidays?: HolidayData | null;
  substitutions?: TimetableSubstitutionLog[] | null;
  leaveRequests?: LeaveRequest[] | null;
  cutoffTime?: string;
  nowIso?: string;
  lastSyncIso?: string;
  timeZone?: string;
}): TimedStaffAttendanceResult {
  const dateKey = toDateKey(date);
  const holiday = getHolidayForDate(holidays, dateKey);
  if (holiday) {
    return {
      employeeId,
      date: dateKey,
      effectiveStatus: 'H',
      isDefinitelyAbsentFullDay: false,
      isPresent: false,
      isPendingCutoff: false,
      isUnknownHealth: false,
      unavailableIntervals: [],
      reason: `Holiday: ${holiday.name}`,
    };
  }

  if (isSundayDate(dateKey)) {
    return {
      employeeId,
      date: dateKey,
      effectiveStatus: 'WO',
      isDefinitelyAbsentFullDay: false,
      isPresent: false,
      isPendingCutoff: false,
      isUnknownHealth: false,
      unavailableIntervals: [],
      reason: 'Weekly Off (Sunday)',
    };
  }

  // Approved leave overrides missing punch regardless of biometric cutoff
  const approvedLeave = (leaveRequests || []).find((l) => {
    if (String(l.employeeId || '').trim() !== String(employeeId).trim()) return false;
    const st = String(l.status || '').toLowerCase();
    if (!['approved', 'approved_by_hr', 'sanctioned', 'hr_verified'].includes(st)) return false;
    const s = toDateKey(l.startDate);
    const e = toDateKey(l.endDate || l.startDate);
    return dateKey >= s && dateKey <= e;
  });
  if (approvedLeave) {
    return {
      employeeId,
      date: dateKey,
      effectiveStatus: 'CL',
      isDefinitelyAbsentFullDay: true,
      isPresent: false,
      isPendingCutoff: false,
      isUnknownHealth: false,
      unavailableIntervals: [{ startMin: 0, endMin: 24 * 60, reason: `Approved leave (${approvedLeave.type})` }],
      reason: `Approved ${approvedLeave.type} leave`,
    };
  }

  const health = evaluateAttendanceFeedHealth({
    records,
    employees,
    date: dateKey,
    cutoffTime,
    nowIso,
    lastSyncIso,
    timeZone,
  });

  const wanted = String(employeeId || '').trim();
  const record = (records || []).find(
    (r) => String(r?.employeeId || '').trim() === wanted && toDateKey(r?.date) === dateKey
  );

  if (!record) {
    if (health.state === 'PENDING_CUTOFF') {
      return {
        employeeId,
        date: dateKey,
        effectiveStatus: 'PENDING',
        isDefinitelyAbsentFullDay: false,
        isPresent: false,
        isPendingCutoff: true,
        isUnknownHealth: false,
        unavailableIntervals: [],
        reason: health.reason,
      };
    }
    if (health.state === 'STALE' || health.state === 'INCOMPLETE') {
      return {
        employeeId,
        date: dateKey,
        effectiveStatus: 'UNKNOWN',
        isDefinitelyAbsentFullDay: false,
        isPresent: false,
        isPendingCutoff: false,
        isUnknownHealth: true,
        unavailableIntervals: [],
        reason: health.reason,
      };
    }
    return {
      employeeId,
      date: dateKey,
      effectiveStatus: 'A',
      isDefinitelyAbsentFullDay: true,
      isPresent: false,
      isPendingCutoff: false,
      isUnknownHealth: false,
      unavailableIntervals: [{ startMin: 0, endMin: 24 * 60, reason: 'No punch past healthy cutoff' }],
      reason: 'Absent past reporting cutoff',
    };
  }

  const raw = getStaffAttendanceState({
    records,
    employeeId,
    date: dateKey,
    holidays,
    substitutions,
    assumeAbsentWhenMissing: true,
  });

  if (raw.status === 'HD') {
    // Half day: mark afternoon unavailable after 12:00 unless explicit late-arrival remark indicates morning off
    const isMorningOff = String(record.remarks || '').toLowerCase().includes('morning');
    const unavailableIntervals = isMorningOff
      ? [{ startMin: 0, endMin: 12 * 60, reason: 'Half-day morning unavailable' }]
      : [{ startMin: 12 * 60, endMin: 24 * 60, reason: 'Half-day afternoon unavailable' }];
    return {
      employeeId,
      date: dateKey,
      effectiveStatus: 'HD',
      isDefinitelyAbsentFullDay: false,
      isPresent: true,
      isPendingCutoff: false,
      isUnknownHealth: false,
      unavailableIntervals,
      reason: 'Half Day (partial interval availability)',
    };
  }

  return {
    employeeId,
    date: dateKey,
    effectiveStatus: (raw.status as any) || (raw.isAbsent ? 'A' : 'P'),
    isDefinitelyAbsentFullDay: raw.isAbsent,
    isPresent: raw.isPresent,
    isPendingCutoff: false,
    isUnknownHealth: false,
    unavailableIntervals: raw.isAbsent ? [{ startMin: 0, endMin: 24 * 60, reason: describeAttendanceStatus(raw) }] : [],
    reason: describeAttendanceStatus(raw),
  };
}
