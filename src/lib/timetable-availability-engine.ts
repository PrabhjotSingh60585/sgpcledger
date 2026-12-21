/**
 * Timetable Studio 2.0 — Attendance-to-Timetable Availability Engine
 *
 * Pure, deterministic coordination layer connecting:
 *  1. Verified biometric / attendance records (matched strictly by employeeId)
 *  2. Approved leave records (kept independent from biometric absence!)
 *  3. Period timetable slots, subject-teacher mappings, and workload limits
 *
 * Hard invariants:
 *  - Biometric absence is NEVER auto-treated as approved leave.
 *  - Late arrivals only disrupt periods overlapping the late-arrival window.
 *  - Unqualified (not subject-mapped) teachers are marked ineligible (never silently recommended).
 *  - Functions are read-only and NEVER overwrite timetable entries automatically.
 */

export type StaffAttendanceCondition =
  | 'present_available'
  | 'present_unavailable_period'
  | 'late_arrival'
  | 'early_departure'
  | 'absent'
  | 'leave_approved'
  | 'record_missing'
  | 'sync_pending';

export interface PeriodSlotInput {
  id: string;
  day: string;
  periodNumber: number;
  startTime?: string; // "HH:mm"
  endTime?: string;   // "HH:mm"
  className: string;
  section?: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  substitutionTeacherId?: string;
  substitutionTeacherName?: string;
}

export interface StaffAttendanceSignal {
  employeeId: string;
  date: string; // YYYY-MM-DD
  status: 'present' | 'late' | 'absent' | 'missing' | 'pending_sync';
  checkInTime?: string;  // "HH:mm"
  checkOutTime?: string; // "HH:mm"
  /** Verified approved leave (separate record from biometric status). */
  hasApprovedLeave?: boolean;
  /** Optional explicit unavailable period numbers for this date. */
  unavailablePeriods?: number[];
}

export interface TeacherMappingInput {
  teacherId: string;
  teacherName: string;
  primarySubjects?: string[];
  secondarySubjects?: string[];
  classes?: string[];
  maxPeriodsPerDay?: number;
  maxPeriodsPerWeek?: number;
}

export interface PeriodAvailabilityResult {
  employeeId: string;
  periodNumber: number;
  condition: StaffAttendanceCondition;
  isAvailableForPeriod: boolean;
  requiresSubstitution: boolean;
  /** Always kept separate from biometric absence. */
  isApprovedLeave: boolean;
  reason: string;
}

export interface AffectedPeriodImpact {
  periodId: string;
  day: string;
  periodNumber: number;
  className: string;
  section?: string;
  subject: string;
  originalTeacherId: string;
  originalTeacherName: string;
  condition: StaffAttendanceCondition;
  isApprovedLeave: boolean;
  alreadyCoveredBy?: string;
  reason: string;
}

export interface SubstituteCandidateRank {
  teacherId: string;
  teacherName: string;
  status: 'recommended' | 'alternative' | 'ineligible';
  isSubjectMapped: boolean;
  isPrimarySubject: boolean;
  isSecondarySubject: boolean;
  isFreeInPeriod: boolean;
  isAttendanceAvailable: boolean;
  dailyPeriods: number;
  maxDailyPeriods: number;
  weeklyPeriods: number;
  maxWeeklyPeriods: number;
  score: number;
  reasons: string[];
}

function parseMinutes(hhmm?: string): number | null {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) return null;
  const [h, m] = hhmm.trim().split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Evaluates a single teacher's attendance condition for a specific period slot.
 * Matches strictly by `employeeId`.
 */
export function resolveTeacherPeriodAvailability(params: {
  employeeId: string;
  periodNumber: number;
  periodStartTime?: string;
  periodEndTime?: string;
  signal?: StaffAttendanceSignal | null;
}): PeriodAvailabilityResult {
  const { employeeId, periodNumber, periodStartTime, periodEndTime, signal } = params;

  if (!signal || signal.employeeId !== employeeId) {
    return {
      employeeId,
      periodNumber,
      condition: 'record_missing',
      isAvailableForPeriod: false,
      requiresSubstitution: true,
      isApprovedLeave: false,
      reason: 'Attendance record missing (biometric match by employee ID not found).',
    };
  }

  // Approved leave is tracked independently from biometric punches.
  if (signal.hasApprovedLeave) {
    return {
      employeeId,
      periodNumber,
      condition: 'leave_approved',
      isAvailableForPeriod: false,
      requiresSubstitution: true,
      isApprovedLeave: true,
      reason: 'Approved leave active for this date.',
    };
  }

  if (signal.status === 'pending_sync') {
    return {
      employeeId,
      periodNumber,
      condition: 'sync_pending',
      isAvailableForPeriod: false,
      requiresSubstitution: true,
      isApprovedLeave: false,
      reason: 'Biometric data pending synchronisation.',
    };
  }

  if (signal.status === 'missing') {
    return {
      employeeId,
      periodNumber,
      condition: 'record_missing',
      isAvailableForPeriod: false,
      requiresSubstitution: true,
      isApprovedLeave: false,
      reason: 'Biometric attendance record missing.',
    };
  }

  if (signal.status === 'absent') {
    return {
      employeeId,
      periodNumber,
      condition: 'absent',
      isAvailableForPeriod: false,
      requiresSubstitution: true,
      isApprovedLeave: false,
      reason: 'Marked absent in biometric attendance (not approved leave).',
    };
  }

  // Check explicit unavailable period override while present
  if (signal.unavailablePeriods?.includes(periodNumber)) {
    return {
      employeeId,
      periodNumber,
      condition: 'present_unavailable_period',
      isAvailableForPeriod: false,
      requiresSubstitution: true,
      isApprovedLeave: false,
      reason: `Present today, but marked unavailable for Period ${periodNumber}.`,
    };
  }

  const pStart = parseMinutes(periodStartTime);
  const pEnd = parseMinutes(periodEndTime);
  const checkIn = parseMinutes(signal.checkInTime);
  const checkOut = parseMinutes(signal.checkOutTime);

  // Late arrival only disrupts periods overlapping the late-arrival window (before check-in).
  if (checkIn !== null && pStart !== null && pEnd !== null) {
    if (checkIn > pStart) {
      return {
        employeeId,
        periodNumber,
        condition: 'late_arrival',
        isAvailableForPeriod: false,
        requiresSubstitution: true,
        isApprovedLeave: false,
        reason: `Late arrival (${signal.checkInTime}) overlaps Period ${periodNumber} (${periodStartTime}–${periodEndTime}).`,
      };
    }
  } else if (signal.status === 'late' && periodNumber === 1) {
    return {
      employeeId,
      periodNumber,
      condition: 'late_arrival',
      isAvailableForPeriod: false,
      requiresSubstitution: true,
      isApprovedLeave: false,
      reason: 'Late arrival flagged (period times unavailable; flagging Period 1 for review).',
    };
  }

  // Early departure only disrupts periods starting at/after check-out or ending after check-out.
  if (checkOut !== null && pStart !== null && pEnd !== null && checkOut < pEnd) {
    return {
      employeeId,
      periodNumber,
      condition: 'early_departure',
      isAvailableForPeriod: false,
      requiresSubstitution: true,
      isApprovedLeave: false,
      reason: `Early departure (${signal.checkOutTime}) overlaps Period ${periodNumber} (${periodStartTime}–${periodEndTime}).`,
    };
  }

  return {
    employeeId,
    periodNumber,
    condition: 'present_available',
    isAvailableForPeriod: true,
    requiresSubstitution: false,
    isApprovedLeave: false,
    reason: 'Present and available for this period.',
  };
}

/**
 * Identifies every scheduled period impacted by staff absences, late windows, early departures, or leave.
 */
export function analyzeAbsenceImpact(params: {
  day: string;
  periods: PeriodSlotInput[];
  attendanceSignals: StaffAttendanceSignal[];
}): AffectedPeriodImpact[] {
  const { day, periods, attendanceSignals } = params;
  const byEmployee = new Map(attendanceSignals.map((s) => [s.employeeId, s]));
  const impacts: AffectedPeriodImpact[] = [];

  for (const period of periods) {
    if (period.day.toLowerCase() !== day.toLowerCase()) continue;
    const signal = byEmployee.get(period.teacherId) || null;
    const avail = resolveTeacherPeriodAvailability({
      employeeId: period.teacherId,
      periodNumber: period.periodNumber,
      periodStartTime: period.startTime,
      periodEndTime: period.endTime,
      signal,
    });
    if (avail.requiresSubstitution) {
      impacts.push({
        periodId: period.id,
        day: period.day,
        periodNumber: period.periodNumber,
        className: period.className,
        section: period.section,
        subject: period.subject,
        originalTeacherId: period.teacherId,
        originalTeacherName: period.teacherName,
        condition: avail.condition,
        isApprovedLeave: avail.isApprovedLeave,
        alreadyCoveredBy: period.substitutionTeacherName || undefined,
        reason: avail.reason,
      });
    }
  }

  return impacts.sort((a, b) => a.periodNumber - b.periodNumber || a.className.localeCompare(b.className));
}

/**
 * Ranks substitute candidates strictly by verified attendance, timetable availability,
 * subject-mapping eligibility, and workload balance. Read-only (no timetable overwrite).
 */
export function rankSubstituteCandidates(params: {
  targetPeriod: PeriodSlotInput;
  allPeriods: PeriodSlotInput[];
  mappings: TeacherMappingInput[];
  attendanceSignals: StaffAttendanceSignal[];
}): SubstituteCandidateRank[] {
  const { targetPeriod, allPeriods, mappings, attendanceSignals } = params;
  const byEmployee = new Map(attendanceSignals.map((s) => [s.employeeId, s]));
  const subLower = targetPeriod.subject.trim().toLowerCase();
  const classLower = targetPeriod.className.trim().toLowerCase();
  const dayLower = targetPeriod.day.toLowerCase();

  const results: SubstituteCandidateRank[] = [];

  for (const mapping of mappings) {
    if (mapping.teacherId === targetPeriod.teacherId) continue;

    const signal = byEmployee.get(mapping.teacherId) || null;
    const avail = resolveTeacherPeriodAvailability({
      employeeId: mapping.teacherId,
      periodNumber: targetPeriod.periodNumber,
      periodStartTime: targetPeriod.startTime,
      periodEndTime: targetPeriod.endTime,
      signal,
    });

    const isBusyInSlot = allPeriods.some(
      (p) =>
        p.day.toLowerCase() === dayLower &&
        p.periodNumber === targetPeriod.periodNumber &&
        (p.teacherId === mapping.teacherId || p.substitutionTeacherId === mapping.teacherId)
    );

    const dailyPeriods = allPeriods.filter(
      (p) =>
        p.day.toLowerCase() === dayLower &&
        (p.teacherId === mapping.teacherId || p.substitutionTeacherId === mapping.teacherId)
    ).length;

    const weeklyPeriods = allPeriods.filter(
      (p) => p.teacherId === mapping.teacherId || p.substitutionTeacherId === mapping.teacherId
    ).length;

    const maxDaily = mapping.maxPeriodsPerDay ?? 6;
    const maxWeekly = mapping.maxPeriodsPerWeek ?? 30;
    const isPrimary = Boolean(mapping.primarySubjects?.some((s) => s.trim().toLowerCase() === subLower));
    const isSecondary = Boolean(mapping.secondarySubjects?.some((s) => s.trim().toLowerCase() === subLower));
    const isSubjectMapped = isPrimary || isSecondary;
    const isClassMapped = Boolean(mapping.classes?.some((c) => c.trim().toLowerCase() === classLower));
    const hasConsecutiveBothSides =
      allPeriods.some((p) => p.day.toLowerCase() === dayLower && p.periodNumber === targetPeriod.periodNumber - 1 && p.teacherId === mapping.teacherId) &&
      allPeriods.some((p) => p.day.toLowerCase() === dayLower && p.periodNumber === targetPeriod.periodNumber + 1 && p.teacherId === mapping.teacherId);

    const reasons: string[] = [];
    let score = 0;

    if (!avail.isAvailableForPeriod) reasons.push(avail.reason);
    if (isBusyInSlot) reasons.push(`Occupied in Period ${targetPeriod.periodNumber}`);
    if (!isSubjectMapped) reasons.push('Not subject-mapped');
    if (dailyPeriods >= maxDaily) reasons.push(`Daily workload limit reached (${dailyPeriods}/${maxDaily})`);
    if (weeklyPeriods >= maxWeekly) reasons.push(`Weekly workload limit reached (${weeklyPeriods}/${maxWeekly})`);

    const eligible =
      avail.isAvailableForPeriod &&
      !isBusyInSlot &&
      isSubjectMapped &&
      dailyPeriods < maxDaily &&
      weeklyPeriods < maxWeekly;

    if (eligible) {
      if (isPrimary) {
        score += 100;
        reasons.push(`Primary ${targetPeriod.subject} qualified`);
      } else {
        score += 65;
        reasons.push(`Secondary ${targetPeriod.subject} qualified`);
      }
      if (isClassMapped) {
        score += 20;
        reasons.push(`Mapped to ${targetPeriod.className}`);
      }
      score += Math.max(0, maxDaily - dailyPeriods) * 8;
      if (hasConsecutiveBothSides) {
        score -= 10;
        reasons.push('Would create 3 consecutive periods');
      }
      reasons.push(`Free in Period ${targetPeriod.periodNumber} (${dailyPeriods}/${maxDaily} periods)`);
    }

    results.push({
      teacherId: mapping.teacherId,
      teacherName: mapping.teacherName,
      status: !eligible ? 'ineligible' : score >= 100 ? 'recommended' : 'alternative',
      isSubjectMapped,
      isPrimarySubject: isPrimary,
      isSecondarySubject: isSecondary,
      isFreeInPeriod: !isBusyInSlot,
      isAttendanceAvailable: avail.isAvailableForPeriod,
      dailyPeriods,
      maxDailyPeriods: maxDaily,
      weeklyPeriods,
      maxWeeklyPeriods: maxWeekly,
      score: eligible ? score : -1,
      reasons,
    });
  }

  return results.sort((a, b) => b.score - a.score || a.dailyPeriods - b.dailyPeriods);
}

/** Builds a concise daily briefing for administrators and the AI Assistant. */
export function buildTimetableDailyBriefing(params: {
  day: string;
  periods: PeriodSlotInput[];
  attendanceSignals: StaffAttendanceSignal[];
}) {
  const impacts = analyzeAbsenceImpact(params);
  const uncovered = impacts.filter((i) => !i.alreadyCoveredBy);
  const absentTeacherIds = new Set(
    params.attendanceSignals
      .filter((s) => s.status === 'absent' || s.hasApprovedLeave)
      .map((s) => s.employeeId)
  );
  return {
    day: params.day,
    absentTeachersCount: absentTeacherIds.size,
    affectedPeriodsCount: impacts.length,
    uncoveredPeriodsCount: uncovered.length,
    impacts,
  };
}
