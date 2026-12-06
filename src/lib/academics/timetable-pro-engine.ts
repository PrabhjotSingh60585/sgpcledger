import type { DayOfWeek, Employee, TimetablePeriod, TeacherAvailability, TeacherSubjectMapping } from '@/lib/types';
import type {
  AcademicStage,
  BellPeriodSlot,
  BellSchedulePlan,
  ExtendedTeacherAvailability,
  ExtendedTeacherSubjectMapping,
  SchoolCalendarConfig,
  StrictConflictResult,
  SubstitutionOverlayRecord,
  SubstitutionOverlayStatus,
  TeacherEligibilityResult,
  TimetableOccurrence,
} from './timetable-pro-types';

const PLACEHOLDER_TEACHERS = new Set(['', 'assigned faculty', 'unassigned', 'tba', 'n/a', 'none']);

const DAY_NAMES: Array<DayOfWeek | 'Sunday'> = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function parseTimeToMinutes(hhmm?: string): number {
  if (!hhmm || typeof hhmm !== 'string') return -1;
  const trimmed = hhmm.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return -1;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

export function formatMinutesToTime(mins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(mins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  if (aStart < 0 || aEnd <= aStart || bStart < 0 || bEnd <= bStart) return false;
  return aStart < bEnd && bStart < aEnd;
}

export function resolveSlotInterval(
  slot: Pick<TimetablePeriod, 'startTime' | 'endTime' | 'periodNumber'>,
  bellPlan?: BellSchedulePlan
): { startMin: number; endMin: number; startTime: string; endTime: string } {
  const bellSlot: BellPeriodSlot | undefined = bellPlan?.slots?.find(
    (s) => Number(s.periodNumber) === Number(slot.periodNumber)
  );
  const parsedStart = parseTimeToMinutes(slot.startTime);
  const parsedEnd = parseTimeToMinutes(slot.endTime);

  if (parsedStart >= 0 && parsedEnd > parsedStart) {
    return {
      startMin: parsedStart,
      endMin: parsedEnd,
      startTime: formatMinutesToTime(parsedStart),
      endTime: formatMinutesToTime(parsedEnd),
    };
  }

  if (bellSlot && bellSlot.endMin > bellSlot.startMin) {
    return {
      startMin: bellSlot.startMin,
      endMin: bellSlot.endMin,
      startTime: bellSlot.startTime,
      endTime: bellSlot.endTime,
    };
  }

  // Fallback synthetic 45-minute slot anchored by periodNumber so interval overlap remains deterministic
  const fallbackStart = 8 * 60 + Math.max(0, Number(slot.periodNumber || 1) - 1) * 45;
  const fallbackEnd = fallbackStart + 45;
  return {
    startMin: fallbackStart,
    endMin: fallbackEnd,
    startTime: formatMinutesToTime(fallbackStart),
    endTime: formatMinutesToTime(fallbackEnd),
  };
}

export function toBranchDateKey(date: string | Date, timeZone = 'Asia/Kolkata'): string {
  if (typeof date === 'string') {
    const trimmed = date.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(parsed);
    }
  }
  if (date instanceof Date && !Number.isNaN(date.getTime())) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function getDayOfWeekInTimeZone(dateKey: string, timeZone = 'Asia/Kolkata'): DayOfWeek | 'Sunday' {
  const safeKey = toBranchDateKey(dateKey, timeZone);
  const [y, m, d] = safeKey.split('-').map(Number);
  // Noon UTC avoids DST/offset boundary shifts when formatting weekday in branch timezone
  const noonUtc = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  const weekday = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long' }).format(noonUtc);
  const found = DAY_NAMES.find((name) => name.toLowerCase() === weekday.toLowerCase());
  return found || 'Monday';
}

export function createDeterministicOccurrenceId(branchId: string, dateKey: string, periodId: string): string {
  const cleanBranch = String(branchId || 'main_branch').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanDate = toBranchDateKey(dateKey).replace(/[^0-9-]/g, '');
  const cleanPeriod = String(periodId || 'slot').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `occ_${cleanBranch}_${cleanDate}_${cleanPeriod}`;
}

export function createDeterministicSubstitutionId(branchId: string, dateKey: string, periodId: string): string {
  const cleanBranch = String(branchId || 'main_branch').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanDate = toBranchDateKey(dateKey).replace(/[^0-9-]/g, '');
  const cleanPeriod = String(periodId || 'slot').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `sub_${cleanBranch}_${cleanDate}_${cleanPeriod}`;
}

export function createSubstitutionLockId(branchId: string, dateKey: string, teacherId: string, slotKey: string): string {
  const b = String(branchId || 'main_branch').replace(/[^a-zA-Z0-9_-]/g, '_');
  const d = toBranchDateKey(dateKey).replace(/[^0-9-]/g, '');
  const t = String(teacherId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '_');
  const s = String(slotKey || '0').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `lock_${b}_${d}_${t}_${s}`;
}

export function isPlaceholderTeacher(name?: string): boolean {
  return PLACEHOLDER_TEACHERS.has(String(name || '').trim().toLowerCase());
}

function normalizeStr(val?: string): string {
  return String(val || '').trim().toLowerCase();
}

export function matchesEmployeeIdentity(
  candidate: { teacherId?: string; teacherName?: string },
  emp: Pick<Employee, 'id' | 'name' | 'firstName' | 'lastName'>
): boolean {
  const cId = String(candidate.teacherId || '').trim();
  const eId = String(emp.id || '').trim();
  if (cId && eId && cId === eId) return true;
  const empName = normalizeStr(emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`);
  const candName = normalizeStr(candidate.teacherName);
  return Boolean(empName && candName && !isPlaceholderTeacher(candName) && empName === candName);
}

/**
 * Strict, fail-closed teacher eligibility check for a class+subject slot.
 * A teacher without an explicit mapping is NEVER eligible for automatic substitution.
 */
export function isTeacherEligibleForSlot({
  mapping,
  subject,
  className,
  stage,
  mode = 'substitution',
}: {
  mapping?: TeacherSubjectMapping | ExtendedTeacherSubjectMapping | null;
  subject: string;
  className: string;
  stage?: AcademicStage;
  mode?: 'regular' | 'substitution';
}): TeacherEligibilityResult {
  if (!mapping) {
    return {
      eligible: false,
      tier: 'NONE',
      code: 'MISSING_MAPPING',
      reason: 'No approved teacher-subject-class mapping configured.',
    };
  }

  const ext = mapping as ExtendedTeacherSubjectMapping;
  if (ext.approvalStatus === 'PENDING' || ext.approvalStatus === 'REJECTED') {
    return {
      eligible: false,
      tier: 'NONE',
      code: 'UNAPPROVED_MAPPING',
      reason: `Teacher mapping status is ${ext.approvalStatus}.`,
    };
  }

  const subNorm = normalizeStr(subject);
  const classNorm = normalizeStr(className);
  const mappedClasses = (mapping.classes || []).map(normalizeStr).filter(Boolean);
  const isClassMatched = mappedClasses.length === 0 || mappedClasses.includes(classNorm);

  const isPrimary = (mapping.primarySubjects || []).some((s) => normalizeStr(s) === subNorm);
  const isSecondary = (mapping.secondarySubjects || []).some((s) => normalizeStr(s) === subNorm);

  if (isPrimary) {
    if (!isClassMatched) {
      return {
        eligible: false,
        tier: 'NONE',
        code: 'CLASS_NOT_MAPPED',
        reason: `Mapped for ${subject}, but not authorized for class ${className}.`,
      };
    }
    return {
      eligible: true,
      tier: 'PRIMARY',
      code: 'ELIGIBLE_PRIMARY',
      reason: `Primary subject & class expert for ${subject} (${className}).`,
    };
  }

  if (isSecondary) {
    if (!isClassMatched) {
      return {
        eligible: false,
        tier: 'NONE',
        code: 'CLASS_NOT_MAPPED',
        reason: `Secondary subject ${subject} mapped, but class ${className} is not authorized.`,
      };
    }
    return {
      eligible: true,
      tier: 'SECONDARY',
      code: 'ELIGIBLE_SECONDARY',
      reason: `Secondary subject qualified for ${subject} (${className}).`,
    };
  }

  if (mode === 'substitution' && Array.isArray(ext.approvedSubstitutePairs)) {
    const pair = ext.approvedSubstitutePairs.find((p) => {
      if (p.approvalStatus !== 'APPROVED') return false;
      if (normalizeStr(p.subject) !== subNorm) return false;
      if (p.className && normalizeStr(p.className) !== classNorm) return false;
      if (p.stage && stage && p.stage !== 'All' && p.stage !== stage) return false;
      return true;
    });
    if (pair) {
      return {
        eligible: true,
        tier: 'APPROVED_SUB_PAIR',
        code: 'ELIGIBLE_APPROVED_PAIR',
        reason: `Coordinator-approved substitute pair for ${subject} (${className}).`,
      };
    }
  }

  return {
    eligible: false,
    tier: 'NONE',
    code: 'SUBJECT_NOT_MAPPED',
    reason: `Not mapped or approved to teach ${subject}.`,
  };
}

/**
 * Strict recurring timetable validation using [startMin, endMin) interval overlap,
 * branch tenant isolation, and fail-closed subject/class eligibility.
 */
export function validateTimetableSlotStrict({
  candidate,
  existingPeriods,
  mappings,
  bellPlan,
  allowOverride = false,
}: {
  candidate: Omit<TimetablePeriod, 'id'> & { id?: string; stage?: AcademicStage };
  existingPeriods: TimetablePeriod[];
  mappings: Array<TeacherSubjectMapping | ExtendedTeacherSubjectMapping>;
  bellPlan?: BellSchedulePlan;
  allowOverride?: boolean;
}): StrictConflictResult {
  const candBranch = String(candidate.branchId || 'main_branch').trim();
  const candInterval = resolveSlotInterval(candidate, bellPlan);
  if (candInterval.startMin < 0 || candInterval.endMin <= candInterval.startMin) {
    return {
      hasConflict: true,
      type: 'invalid_time_range',
      message: `Invalid slot time range (${candidate.startTime} - ${candidate.endTime}).`,
    };
  }

  if (!candidate.teacherId && isPlaceholderTeacher(candidate.teacherName)) {
    return {
      hasConflict: true,
      type: 'missing_teacher',
      message: 'A real assigned teacher is required; placeholder or blank teachers are not allowed.',
    };
  }

  const sameBranchDayPeriods = existingPeriods.filter((p) => {
    if (candidate.id && p.id === candidate.id) return false;
    const pBranch = String(p.branchId || candBranch).trim();
    if (pBranch !== candBranch) return false;
    return p.day === candidate.day;
  });

  // 1. Class + section time interval overlap
  const candClass = normalizeStr(candidate.className);
  const candSection = normalizeStr(candidate.section || 'A');
  for (const p of sameBranchDayPeriods) {
    const pInterval = resolveSlotInterval(p, bellPlan);
    if (!intervalsOverlap(candInterval.startMin, candInterval.endMin, pInterval.startMin, pInterval.endMin)) continue;
    if (normalizeStr(p.className) === candClass && normalizeStr(p.section || 'A') === candSection) {
      return {
        hasConflict: true,
        type: 'class_overlap',
        message: `Class ${candidate.className} already has ${p.subject} (${p.teacherName || 'Staff'}) overlapping ${candInterval.startTime}-${candInterval.endTime} on ${candidate.day}.`,
        conflictingPeriod: p,
      };
    }
  }

  // 2. Teacher double booking by interval overlap
  const candTeacherId = String(candidate.teacherId || '').trim();
  const candTeacherName = normalizeStr(candidate.teacherName);
  for (const p of sameBranchDayPeriods) {
    const pInterval = resolveSlotInterval(p, bellPlan);
    if (!intervalsOverlap(candInterval.startMin, candInterval.endMin, pInterval.startMin, pInterval.endMin)) continue;
    const sameId = Boolean(candTeacherId && p.teacherId && String(p.teacherId).trim() === candTeacherId);
    const sameName = Boolean(
      candTeacherName &&
        !isPlaceholderTeacher(candTeacherName) &&
        normalizeStr(p.teacherName) === candTeacherName
    );
    if (sameId || sameName) {
      return {
        hasConflict: true,
        type: 'teacher_overlap',
        message: `${candidate.teacherName || candTeacherId} is already teaching ${p.className} (${p.subject}) overlapping ${candInterval.startTime}-${candInterval.endTime} on ${candidate.day}.`,
        conflictingPeriod: p,
      };
    }
  }

  // 3. Room double booking by interval overlap
  const candRoom = normalizeStr(candidate.roomNumber);
  if (candRoom && candRoom !== 'n/a' && candRoom !== 'tba') {
    for (const p of sameBranchDayPeriods) {
      const pInterval = resolveSlotInterval(p, bellPlan);
      if (!intervalsOverlap(candInterval.startMin, candInterval.endMin, pInterval.startMin, pInterval.endMin)) continue;
      if (normalizeStr(p.roomNumber) === candRoom) {
        return {
          hasConflict: true,
          type: 'room_overlap',
          message: `Room "${candidate.roomNumber}" is already allocated to ${p.className} (${p.subject}) overlapping ${candInterval.startTime}-${candInterval.endTime}.`,
          conflictingPeriod: p,
        };
      }
    }
  }

  // 4. Fail-closed subject/class eligibility unless explicit admin override
  if (!allowOverride && candidate.subject) {
    const mapping = mappings.find(
      (m) =>
        (String(m.branchId || candBranch).trim() === candBranch) &&
        ((candTeacherId && m.teacherId === candTeacherId) ||
          (candTeacherName && normalizeStr(m.teacherName) === candTeacherName))
    );
    const elig = isTeacherEligibleForSlot({
      mapping,
      subject: candidate.subject,
      className: candidate.className,
      stage: candidate.stage,
      mode: 'regular',
    });
    if (!elig.eligible) {
      return {
        hasConflict: true,
        type: elig.code === 'CLASS_NOT_MAPPED' ? 'class_unmapped' : 'subject_unmapped',
        message: `${candidate.teacherName || candTeacherId}: ${elig.reason}`,
      };
    }
  }

  return { hasConflict: false };
}

const VALID_OVERLAY_TRANSITIONS: Record<SubstitutionOverlayStatus, SubstitutionOverlayStatus[]> = {
  DETECTED: ['PROPOSED', 'RESERVED', 'AWAITING_APPROVAL', 'PUBLISHED', 'UNRESOLVED', 'CANCELLED', 'SUPERSEDED'],
  PROPOSED: ['RESERVED', 'AWAITING_APPROVAL', 'PUBLISHED', 'UNRESOLVED', 'CANCELLED', 'SUPERSEDED'],
  RESERVED: ['AWAITING_APPROVAL', 'PUBLISHED', 'PROPOSED', 'CANCELLED', 'SUPERSEDED'],
  AWAITING_APPROVAL: ['PUBLISHED', 'RESERVED', 'CANCELLED', 'SUPERSEDED'],
  PUBLISHED: ['ACKNOWLEDGED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'SUPERSEDED', 'NEEDS_VERIFICATION'],
  ACKNOWLEDGED: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'SUPERSEDED', 'NEEDS_VERIFICATION'],
  IN_PROGRESS: ['COMPLETED', 'NEEDS_VERIFICATION', 'CANCELLED'],
  COMPLETED: ['NEEDS_VERIFICATION'],
  CANCELLED: ['PROPOSED', 'RESERVED', 'PUBLISHED'],
  SUPERSEDED: ['PROPOSED', 'RESERVED', 'PUBLISHED'],
  UNRESOLVED: ['PROPOSED', 'RESERVED', 'AWAITING_APPROVAL', 'PUBLISHED', 'CANCELLED'],
  NEEDS_VERIFICATION: ['COMPLETED', 'CANCELLED'],
};

export function canTransitionOverlayStatus(
  fromStatus: SubstitutionOverlayStatus | undefined,
  toStatus: SubstitutionOverlayStatus
): boolean {
  if (!fromStatus) return true;
  if (fromStatus === toStatus) return true;
  return Boolean(VALID_OVERLAY_TRANSITIONS[fromStatus]?.includes(toStatus));
}

export function buildDatedOccurrencesForDate({
  branchId,
  dateKey,
  periods,
  overlays,
  bellPlan,
  calendarConfig,
}: {
  branchId: string;
  dateKey: string;
  periods: TimetablePeriod[];
  overlays: SubstitutionOverlayRecord[];
  bellPlan?: BellSchedulePlan;
  calendarConfig?: SchoolCalendarConfig;
}): TimetableOccurrence[] {
  const tz = calendarConfig?.timeZone || 'Asia/Kolkata';
  const normalizedDate = toBranchDateKey(dateKey, tz);
  const dayName = getDayOfWeekInTimeZone(normalizedDate, tz);
  if (dayName === 'Sunday') return [];

  const override = calendarConfig?.overrides?.find((o) => o.date === normalizedDate);
  if (override && (override.dayType === 'HOLIDAY' || override.dayType === 'WEEKLY_OFF')) {
    return [];
  }
  if (calendarConfig?.weeklyOffDays?.includes(dayName)) return [];

  const overlayByPeriod = new Map<string, SubstitutionOverlayRecord>();
  for (const ov of overlays) {
    if (String(ov.branchId || branchId) !== branchId) continue;
    if (toBranchDateKey(ov.date, tz) !== normalizedDate) continue;
    if (ov.status === 'CANCELLED' || ov.status === 'SUPERSEDED') continue;
    overlayByPeriod.set(ov.periodId, ov);
  }

  return periods
    .filter((p) => String(p.branchId || branchId) === branchId && p.day === dayName)
    .map((p) => {
      const interval = resolveSlotInterval(p, bellPlan);
      const occurrenceId = createDeterministicOccurrenceId(branchId, normalizedDate, p.id);
      return {
        occurrenceId,
        periodId: p.id,
        branchId,
        date: normalizedDate,
        day: dayName,
        periodNumber: p.periodNumber,
        startTime: interval.startTime,
        endTime: interval.endTime,
        startMin: interval.startMin,
        endMin: interval.endMin,
        classId: p.classId,
        className: p.className,
        section: p.section,
        subject: p.subject,
        subjectCategory: p.subjectCategory,
        teacherId: p.originalTeacherId || p.teacherId,
        teacherName: p.originalTeacherName || p.teacherName,
        roomNumber: p.roomNumber,
        overlay: overlayByPeriod.get(p.id),
      };
    })
    .sort((a, b) => a.startMin - b.startMin || a.className.localeCompare(b.className));
}
