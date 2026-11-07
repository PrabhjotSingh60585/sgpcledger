import type { DayOfWeek, TimetablePeriod, TeacherSubjectMapping, TeacherAvailability, Employee } from '@/lib/types';

export interface ConflictCheckResult {
  hasConflict: boolean;
  type?: 'teacher_double_booked' | 'class_double_booked' | 'room_double_booked' | 'teacher_unavailable' | 'workload_exceeded' | 'subject_unmapped';
  message?: string;
  conflictingPeriod?: TimetablePeriod;
}

/**
 * Validates a candidate timetable slot against:
 * 1. Teacher double-booking (same teacher, same day, same period number).
 * 2. Class double-booking (same class, same day, same period number).
 * 3. Room double-booking (same room, same day, same period number).
 * 4. Teacher availability (day or period marked unavailable).
 * 5. Workload limits (daily max / weekly max).
 * 6. Teacher-subject mapping qualification.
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
  const activePeriods = existingPeriods.filter(p => p.id !== excludePeriodId);

  // 1. Class double booking
  const classConflict = activePeriods.find(
    p => p.day === candidate.day &&
         p.periodNumber === candidate.periodNumber &&
         p.className.trim().toLowerCase() === candidate.className.trim().toLowerCase() &&
         (!candidate.section || !p.section || p.section.trim().toLowerCase() === candidate.section.trim().toLowerCase())
  );
  if (classConflict) {
    return {
      hasConflict: true,
      type: 'class_double_booked',
      message: `Class ${candidate.className} is already assigned to "${classConflict.subject}" (${classConflict.teacherName || 'Faculty'}) in Period ${candidate.periodNumber} on ${candidate.day}.`,
      conflictingPeriod: classConflict,
    };
  }

  // If a teacher is assigned, check teacher conflicts
  const teacherName = candidate.teacherName?.trim();
  const teacherId = candidate.teacherId;
  if (teacherName && teacherName !== 'Assigned Faculty' && teacherName !== 'Unassigned') {
    // 2. Teacher double booking
    const teacherConflict = activePeriods.find(
      p => p.day === candidate.day &&
           p.periodNumber === candidate.periodNumber &&
           ((teacherId && (p.teacherId === teacherId || p.substitutionTeacherId === teacherId)) ||
            (p.teacherName && p.teacherName.trim().toLowerCase() === teacherName.toLowerCase()) ||
            (p.substitutionTeacherName && p.substitutionTeacherName.trim().toLowerCase() === teacherName.toLowerCase()))
    );
    if (teacherConflict) {
      return {
        hasConflict: true,
        type: 'teacher_double_booked',
        message: `${teacherName} is already teaching ${teacherConflict.className} (${teacherConflict.subject}) in Period ${candidate.periodNumber} on ${candidate.day}.`,
        conflictingPeriod: teacherConflict,
      };
    }

    // 3. Teacher availability check
    const avail = availabilities.find(
      a => (teacherId && a.teacherId === teacherId) || (a.teacherName && a.teacherName.trim().toLowerCase() === teacherName.toLowerCase())
    );
    if (avail) {
      if (avail.availableDays && !avail.availableDays.includes(candidate.day)) {
        return {
          hasConflict: true,
          type: 'teacher_unavailable',
          message: `${teacherName} is marked unavailable on ${candidate.day}.`,
        };
      }
      const unavailPeriodsForDay = avail.unavailablePeriods?.[candidate.day] || [];
      if (unavailPeriodsForDay.includes(candidate.periodNumber)) {
        return {
          hasConflict: true,
          type: 'teacher_unavailable',
          message: `${teacherName} is marked unavailable / free in Period ${candidate.periodNumber} on ${candidate.day}.`,
        };
      }

      // Workload limits
      const teacherDayCount = activePeriods.filter(
        p => p.day === candidate.day &&
             ((teacherId && p.teacherId === teacherId) || (p.teacherName && p.teacherName.trim().toLowerCase() === teacherName.toLowerCase()))
      ).length;
      if (avail.maxDailyPeriods && teacherDayCount >= avail.maxDailyPeriods) {
        return {
          hasConflict: true,
          type: 'workload_exceeded',
          message: `${teacherName} has reached their maximum daily limit of ${avail.maxDailyPeriods} periods on ${candidate.day}.`,
        };
      }

      const teacherWeekCount = activePeriods.filter(
        p => (teacherId && p.teacherId === teacherId) || (p.teacherName && p.teacherName.trim().toLowerCase() === teacherName.toLowerCase())
      ).length;
      if (avail.maxWeeklyPeriods && teacherWeekCount >= avail.maxWeeklyPeriods) {
        return {
          hasConflict: true,
          type: 'workload_exceeded',
          message: `${teacherName} has reached their weekly limit of ${avail.maxWeeklyPeriods} periods.`,
        };
      }
    }

    // 4. Teacher-subject mapping qualification
    if (!allowSubjectOverride && candidate.subject) {
      const mapping = mappings.find(
        m => (teacherId && m.teacherId === teacherId) || (m.teacherName && m.teacherName.trim().toLowerCase() === teacherName.toLowerCase())
      );
      if (mapping) {
        const subLower = candidate.subject.trim().toLowerCase();
        const isPrimary = (mapping.primarySubjects || []).some(s => s.trim().toLowerCase() === subLower);
        const isSecondary = (mapping.secondarySubjects || []).some(s => s.trim().toLowerCase() === subLower);
        if (!isPrimary && !isSecondary) {
          return {
            hasConflict: true,
            type: 'subject_unmapped',
            message: `${teacherName} is not mapped to teach "${candidate.subject}". Registered subjects: ${[...(mapping.primarySubjects || []), ...(mapping.secondarySubjects || [])].join(', ') || 'None'}. (Admin override required).`,
          };
        }
      }
    }
  }

  // 5. Room double booking
  const room = candidate.roomNumber?.trim();
  if (room && room !== 'N/A' && room !== 'TBA') {
    const roomConflict = activePeriods.find(
      p => p.day === candidate.day &&
           p.periodNumber === candidate.periodNumber &&
           p.roomNumber && p.roomNumber.trim().toLowerCase() === room.toLowerCase()
    );
    if (roomConflict) {
      return {
        hasConflict: true,
        type: 'room_double_booked',
        message: `Room "${room}" is already allocated to ${roomConflict.className} (${roomConflict.subject}) in Period ${candidate.periodNumber} on ${candidate.day}.`,
        conflictingPeriod: roomConflict,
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
 * Deterministically ranks and suggests eligible teachers for a given class, subject, day, and period slot.
 */
export function getAutomaticTeacherSuggestions({
  day,
  periodNumber,
  className,
  subject,
  employees,
  mappings,
  availabilities,
  existingPeriods,
}: {
  day: DayOfWeek;
  periodNumber: number;
  className: string;
  subject: string;
  employees: Employee[];
  mappings: TeacherSubjectMapping[];
  availabilities: TeacherAvailability[];
  existingPeriods: TimetablePeriod[];
}): TeacherSlotSuggestion[] {
  const suggestions: TeacherSlotSuggestion[] = [];
  const subLower = subject.trim().toLowerCase();
  const classLower = className.trim().toLowerCase();

  // Active teaching staff
  const teachingStaff = (employees || []).filter(
    e => e.facultyType === 'Teaching' || !e.facultyType
  );

  teachingStaff.forEach(emp => {
    const teacherId = emp.id;
    const teacherName = emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || 'Staff';

    // Check if teacher is already busy at this day & period
    const isBusy = existingPeriods.some(
      p => p.day === day &&
           p.periodNumber === periodNumber &&
           (p.teacherId === teacherId || (p.teacherName && p.teacherName.trim().toLowerCase() === teacherName.toLowerCase()))
    );
    if (isBusy) return; // Completely busy at this exact slot

    const mapping = mappings.find(
      m => m.teacherId === teacherId || m.teacherName.trim().toLowerCase() === teacherName.toLowerCase()
    );
    const avail = availabilities.find(
      a => a.teacherId === teacherId || a.teacherName.trim().toLowerCase() === teacherName.toLowerCase()
    );

    const isPrimary = Boolean(mapping?.primarySubjects?.some(s => s.trim().toLowerCase() === subLower));
    const isSecondary = Boolean(mapping?.secondarySubjects?.some(s => s.trim().toLowerCase() === subLower));
    const isClassMapped = Boolean(mapping?.classes?.some(c => c.trim().toLowerCase() === classLower));

    // Availability rules
    let isAvailable = true;
    const reasons: string[] = [];

    if (avail) {
      if (avail.availableDays && !avail.availableDays.includes(day)) {
        isAvailable = false;
        reasons.push(`Unavailable on ${day}`);
      }
      const unavail = avail.unavailablePeriods?.[day] || [];
      if (unavail.includes(periodNumber)) {
        isAvailable = false;
        reasons.push(`Period ${periodNumber} marked unavailable / free`);
      }
    }

    // Workload computation
    const currentDayPeriods = existingPeriods.filter(
      p => p.day === day &&
           (p.teacherId === teacherId || (p.teacherName && p.teacherName.trim().toLowerCase() === teacherName.toLowerCase()))
    ).length;

    const currentWeeklyPeriods = existingPeriods.filter(
      p => p.teacherId === teacherId || (p.teacherName && p.teacherName.trim().toLowerCase() === teacherName.toLowerCase())
    ).length;

    const maxDaily = avail?.maxDailyPeriods || mapping?.maxPeriodsPerDay || 6;
    const maxWeekly = avail?.maxWeeklyPeriods || mapping?.maxPeriodsPerWeek || 30;

    if (currentDayPeriods >= maxDaily) {
      isAvailable = false;
      reasons.push(`Day workload maxed (${currentDayPeriods}/${maxDaily})`);
    }
    if (currentWeeklyPeriods >= maxWeekly) {
      isAvailable = false;
      reasons.push(`Week workload maxed (${currentWeeklyPeriods}/${maxWeekly})`);
    }

    if (!isAvailable) return;

    // Calculate score
    let score = 0;
    if (isPrimary) {
      score += 100;
      reasons.push('Primary subject expert');
    } else if (isSecondary) {
      score += 60;
      reasons.push('Secondary subject qualified');
    }

    if (isClassMapped) {
      score += 30;
      reasons.push(`Mapped to ${className}`);
    }

    // Workload balancing bonus: lower workload gets higher priority
    const remainingDailySlots = Math.max(0, maxDaily - currentDayPeriods);
    score += remainingDailySlots * 5;

    suggestions.push({
      teacherId,
      teacherName,
      isPrimarySubject: isPrimary,
      isSecondarySubject: isSecondary,
      isClassMapped,
      isAvailable,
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

