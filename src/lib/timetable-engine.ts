import type { DayOfWeek, TimetablePeriod, TeacherSubjectMapping, TeacherAvailability, Employee } from '@/lib/types';
import {
  intervalsOverlap,
  isTeacherEligibleForSlot,
  matchesEmployeeIdentity,
  resolveSlotInterval,
  validateTimetableSlotStrict,
} from '@/lib/academics/timetable-pro-engine';
import type { ExtendedTeacherAvailability } from '@/lib/academics/timetable-pro-types';

export interface ConflictCheckResult {
  hasConflict: boolean;
  type?: 'teacher_double_booked' | 'class_double_booked' | 'room_double_booked' | 'teacher_unavailable' | 'workload_exceeded' | 'subject_unmapped';
  message?: string;
  conflictingPeriod?: TimetablePeriod;
}

/**
 * Validates a candidate timetable slot against strict interval overlap, branch isolation,
 * teacher availability, workload limits, and fail-closed subject/class qualification.
 */
export function validateTimetableSlot({
  candidate,
  existingPeriods,
  mappings,
  availabilities,
  excludePeriodId,
  allowSubjectOverride = false,
}: {
  candidate: {
    day: DayOfWeek;
    periodNumber: number;
    startTime?: string;
    endTime?: string;
    className: string;
    section?: string;
    subject: string;
    teacherName?: string;
    teacherId?: string;
    roomNumber?: string;
    branchId?: string;
  };
  existingPeriods: TimetablePeriod[];
  mappings: TeacherSubjectMapping[];
  availabilities: TeacherAvailability[];
  excludePeriodId?: string;
  allowSubjectOverride?: boolean;
}): ConflictCheckResult {
  const activePeriods = existingPeriods.filter((p) => p.id !== excludePeriodId);

  const strict = validateTimetableSlotStrict({
    candidate: {
      id: excludePeriodId,
      branchId: candidate.branchId || 'main_branch',
      periodNumber: candidate.periodNumber,
      startTime: candidate.startTime || '',
      endTime: candidate.endTime || '',
      day: candidate.day,
      classId: candidate.className,
      className: candidate.className,
      section: candidate.section,
      subject: candidate.subject,
      teacherId: candidate.teacherId,
      teacherName: candidate.teacherName,
      roomNumber: candidate.roomNumber,
    },
    existingPeriods: activePeriods,
    mappings,
    allowOverride: allowSubjectOverride,
  });

  if (strict.hasConflict) {
    const mappedType: ConflictCheckResult['type'] =
      strict.type === 'teacher_overlap' || strict.type === 'missing_teacher'
        ? 'teacher_double_booked'
        : strict.type === 'class_overlap'
          ? 'class_double_booked'
          : strict.type === 'room_overlap'
            ? 'room_double_booked'
            : 'subject_unmapped';
    return {
      hasConflict: true,
      type: mappedType,
      message: strict.message,
      conflictingPeriod: strict.conflictingPeriod,
    };
  }

  // Availability & workload limits check
  const candBranch = String(candidate.branchId || 'main_branch').trim();
  const avail = availabilities.find((a) => {
    if (String(a.branchId || candBranch).trim() !== candBranch) return false;
    if (candidate.teacherId && a.teacherId === candidate.teacherId) return true;
    return Boolean(
      candidate.teacherName &&
        a.teacherName.trim().toLowerCase() === candidate.teacherName.trim().toLowerCase()
    );
  }) as ExtendedTeacherAvailability | undefined;

  if (avail) {
    if (avail.availableDays && !avail.availableDays.includes(candidate.day)) {
      return {
        hasConflict: true,
        type: 'teacher_unavailable',
        message: `${candidate.teacherName || 'Teacher'} is marked unavailable on ${candidate.day}.`,
      };
    }
    const unavailPeriods = avail.unavailablePeriods?.[candidate.day] || [];
    const periodState = avail.periodStates?.[candidate.day]?.[candidate.periodNumber];
    if (unavailPeriods.includes(candidate.periodNumber) || periodState === 'BLOCKED' || periodState === 'PROTECTED') {
      return {
        hasConflict: true,
        type: 'teacher_unavailable',
        message: `Period ${candidate.periodNumber} on ${candidate.day} is marked ${periodState || 'unavailable'} for ${candidate.teacherName || 'Teacher'}.`,
      };
    }

    const teacherDayPeriods = activePeriods.filter(
      (p) =>
        String(p.branchId || candBranch).trim() === candBranch &&
        p.day === candidate.day &&
        ((candidate.teacherId && p.teacherId === candidate.teacherId) ||
          (candidate.teacherName && p.teacherName?.trim().toLowerCase() === candidate.teacherName.trim().toLowerCase()))
    );
    const teacherWeekPeriods = activePeriods.filter(
      (p) =>
        String(p.branchId || candBranch).trim() === candBranch &&
        ((candidate.teacherId && p.teacherId === candidate.teacherId) ||
          (candidate.teacherName && p.teacherName?.trim().toLowerCase() === candidate.teacherName.trim().toLowerCase()))
    );
    if (avail.maxDailyPeriods && teacherDayPeriods.length >= avail.maxDailyPeriods) {
      return {
        hasConflict: true,
        type: 'workload_exceeded',
        message: `${candidate.teacherName || 'Teacher'} reached max daily workload (${avail.maxDailyPeriods} periods).`,
      };
    }
    if (avail.maxWeeklyPeriods && teacherWeekPeriods.length >= avail.maxWeeklyPeriods) {
      return {
        hasConflict: true,
        type: 'workload_exceeded',
        message: `${candidate.teacherName || 'Teacher'} reached max weekly workload (${avail.maxWeeklyPeriods} periods).`,
      };
    }
  }

  return { hasConflict: false };
}

export interface TeacherSlotSuggestion {
  teacherId?: string;
  teacherName: string;
  isPrimarySubject: boolean;
  isSecondarySubject: boolean;
  isClassMapped: boolean;
  isAvailable: boolean;
  currentDayPeriods: number;
  currentWeeklyPeriods: number;
  maxDailyPeriods: number;
  maxWeeklyPeriods: number;
  eligibilityScore: number;
  reasons: string[];
}

/**
 * Deterministically ranks and suggests strictly eligible teachers for a given class, subject, day, and period slot.
 * Fail-closed: teachers without an approved subject/class mapping are never suggested.
 */
export function getAutomaticTeacherSuggestions({
  day,
  periodNumber,
  startTime,
  endTime,
  className,
  subject,
  branchId = 'main_branch',
  employees,
  mappings,
  availabilities,
  existingPeriods,
}: {
  day: DayOfWeek;
  periodNumber: number;
  startTime?: string;
  endTime?: string;
  className: string;
  subject: string;
  branchId?: string;
  employees: Employee[];
  mappings: TeacherSubjectMapping[];
  availabilities: TeacherAvailability[];
  existingPeriods: TimetablePeriod[];
}): TeacherSlotSuggestion[] {
  const suggestions: TeacherSlotSuggestion[] = [];
  const targetInterval = resolveSlotInterval({ periodNumber, startTime: startTime || '', endTime: endTime || '' });

  const teachingStaff = (employees || []).filter((e) => {
    if (e.branchId && String(e.branchId).trim() !== branchId) return false;
    return e.facultyType === 'Teaching' || !e.facultyType;
  });

  teachingStaff.forEach((emp) => {
    const teacherId = emp.id;
    const teacherName = emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || 'Staff';

    const mapping = mappings.find(
      (m) =>
        String(m.branchId || branchId).trim() === branchId &&
        matchesEmployeeIdentity({ teacherId: m.teacherId, teacherName: m.teacherName }, emp)
    );
    const elig = isTeacherEligibleForSlot({
      mapping,
      subject,
      className,
      mode: 'substitution',
    });
    if (!elig.eligible) return;

    // Interval overlap busy check
    const isBusy = existingPeriods.some((p) => {
      if (String(p.branchId || branchId).trim() !== branchId) return false;
      if (p.day !== day) return false;
      if (!matchesEmployeeIdentity({ teacherId: p.teacherId, teacherName: p.teacherName }, emp)) return false;
      const pInterval = resolveSlotInterval(p);
      return intervalsOverlap(targetInterval.startMin, targetInterval.endMin, pInterval.startMin, pInterval.endMin);
    });
    if (isBusy) return;

    const avail = availabilities.find(
      (a) =>
        String(a.branchId || branchId).trim() === branchId &&
        matchesEmployeeIdentity({ teacherId: a.teacherId, teacherName: a.teacherName }, emp)
    ) as ExtendedTeacherAvailability | undefined;

    if (avail) {
      if (avail.availableDays && !avail.availableDays.includes(day)) return;
      const unavail = avail.unavailablePeriods?.[day] || [];
      const periodState = avail.periodStates?.[day]?.[periodNumber];
      if (
        unavail.includes(periodNumber) ||
        periodState === 'BLOCKED' ||
        periodState === 'PROTECTED' ||
        periodState === 'RELIEF_RESERVED'
      ) {
        return;
      }
    }

    const currentDayPeriods = existingPeriods.filter(
      (p) =>
        String(p.branchId || branchId).trim() === branchId &&
        p.day === day &&
        matchesEmployeeIdentity({ teacherId: p.teacherId, teacherName: p.teacherName }, emp)
    ).length;

    const currentWeeklyPeriods = existingPeriods.filter(
      (p) =>
        String(p.branchId || branchId).trim() === branchId &&
        matchesEmployeeIdentity({ teacherId: p.teacherId, teacherName: p.teacherName }, emp)
    ).length;

    const maxDaily = avail?.maxDailyPeriods || mapping?.maxPeriodsPerDay || 6;
    const maxWeekly = avail?.maxWeeklyPeriods || mapping?.maxPeriodsPerWeek || 30;
    if (currentDayPeriods >= maxDaily || currentWeeklyPeriods >= maxWeekly) return;

    let score = 0;
    const reasons: string[] = [elig.reason];
    if (elig.tier === 'PRIMARY') score += 100;
    else if (elig.tier === 'SECONDARY') score += 60;
    else if (elig.tier === 'APPROVED_SUB_PAIR') score += 45;

    const isClassMapped = Boolean(
      mapping?.classes?.some((c) => c.trim().toLowerCase() === className.trim().toLowerCase())
    );
    if (isClassMapped) score += 30;
    if (avail?.periodStates?.[day]?.[periodNumber] === 'RELIEF_AVAILABLE') score += 20;

    score += Math.max(0, maxDaily - currentDayPeriods) * 5;

    suggestions.push({
      teacherId,
      teacherName,
      isPrimarySubject: elig.tier === 'PRIMARY',
      isSecondarySubject: elig.tier === 'SECONDARY',
      isClassMapped,
      isAvailable: true,
      currentDayPeriods,
      currentWeeklyPeriods,
      maxDailyPeriods: maxDaily,
      maxWeeklyPeriods: maxWeekly,
      eligibilityScore: score,
      reasons,
    });
  });

  return suggestions.sort((a, b) => b.eligibilityScore - a.eligibilityScore);
}
