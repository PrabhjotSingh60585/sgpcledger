import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import { getAllPunjabAndSgpcHolidays } from './punjab-sgpc-holidays';
import { EightyNineDayBreakDetail, EightyNineDayCycle, EightyNineDayScheduleConfig, HolidayItem } from './types';

/**
 * Format a Date or date string safely to YYYY-MM-DD
 */
export function toDateString(date: Date | string): string {
  if (typeof date === 'string') {
    if (date.includes('T')) {
      return date.split('T')[0];
    }
    // If already in YYYY-MM-DD format
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return date;
    }
    const parsed = new Date(date);
    if (isValid(parsed)) {
      return format(parsed, 'yyyy-MM-dd');
    }
    return date;
  }
  return format(date, 'yyyy-MM-dd');
}

/**
 * Parses date string or Date object safely into Date at local midnight
 */
export function parseDateSafe(dateInput: string | Date): Date {
  if (dateInput instanceof Date) {
    const d = new Date(dateInput);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  const dateStr = toDateString(dateInput);
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const day = parseInt(parts[2], 10);
    return new Date(year, month, day, 0, 0, 0, 0);
  }
  const parsed = parseISO(dateInput);
  parsed.setHours(0, 0, 0, 0);
  return parsed;
}

/**
 * Check if a date is a Sunday
 */
export function isSunday(date: Date): boolean {
  return date.getDay() === 0;
}

/**
 * Check if a date matches any custom or official Punjab Govt / SGPC holiday
 */
export function getHolidayDetails(
  date: Date,
  customHolidays: (HolidayItem | string)[] = [],
  includePunjabAndSgpc = true
): { isHoliday: boolean; name?: string; category?: string } {
  const dateStr = toDateString(date);
  const year = date.getFullYear();

  // 1. Check custom / branch holidays provided from Firestore or institute
  if (customHolidays && customHolidays.length > 0) {
    for (const h of customHolidays) {
      if (typeof h === 'string') {
        if (h === dateStr) {
          return { isHoliday: true, name: 'Institutional Holiday', category: 'institutional' };
        }
      } else if (h && h.date === dateStr) {
        return { isHoliday: true, name: h.name || 'Branch Holiday', category: h.category || 'institutional' };
      }
    }
  }

  // 2. Check official curated Punjab Govt and SGPC Holidays
  if (includePunjabAndSgpc) {
    const officialHolidays = getAllPunjabAndSgpcHolidays(year);
    const found = officialHolidays.find((item) => item.date === dateStr);
    if (found) {
      return { isHoliday: true, name: found.name, category: found.category };
    }
  }

  return { isHoliday: false };
}

/**
 * Determines if a given date is non-working (Sunday OR Holiday)
 */
export function isNonWorkingDay(
  date: Date,
  customHolidays: (HolidayItem | string)[] = [],
  includePunjabAndSgpc = true
): { isNonWorking: boolean; reason?: string } {
  if (isSunday(date)) {
    return {
      isNonWorking: true,
      reason: 'Sunday (Weekly Mandatory Off)',
    };
  }

  const holiday = getHolidayDetails(date, customHolidays, includePunjabAndSgpc);
  if (holiday.isHoliday) {
    const prefix =
      holiday.category === 'sgpc'
        ? 'SGPC Gurpurab / Religious Holiday: '
        : holiday.category === 'punjab_govt'
        ? 'Punjab Govt Gazetted Holiday: '
        : 'Official Holiday: ';
    return {
      isNonWorking: true,
      reason: `${prefix}${holiday.name}`,
    };
  }

  return { isNonWorking: false };
}

/**
 * Calculates the exact 89-day contract end date from a start date.
 * (Day 1 + 88 days = 89 calendar days inclusive).
 */
export function calculate89DayEndDate(startDateInput: string | Date): string {
  const start = parseDateSafe(startDateInput);
  const end = addDays(start, 88);
  return toDateString(end);
}

/**
 * Calculates a single 89-day cycle including the subsequent working break and next resume date.
 */
export function calculate89DayCycle({
  startDate,
  cycleNumber = 1,
  breakWorkingDays = 2,
  customHolidays = [],
  includePunjabAndSgpc = true,
  referenceDate = new Date(),
}: {
  startDate: string | Date;
  cycleNumber?: number;
  breakWorkingDays?: number;
  customHolidays?: (HolidayItem | string)[];
  includePunjabAndSgpc?: boolean;
  referenceDate?: Date;
}): EightyNineDayCycle {
  const start = parseDateSafe(startDate);
  const end = addDays(start, 88); // 89 calendar days inclusive

  const breakDetails: EightyNineDayBreakDetail[] = [];
  let breakStart = addDays(end, 1);
  let currentBreakDay = new Date(breakStart);
  let workingDaysCounted = 0;
  let breakEnd = currentBreakDay;

  // Find required working days for the break
  while (workingDaysCounted < breakWorkingDays) {
    const nonWorkingCheck = isNonWorkingDay(currentBreakDay, customHolidays, includePunjabAndSgpc);
    const dateStr = toDateString(currentBreakDay);
    const dayOfWeek = format(currentBreakDay, 'EEEE');

    if (!nonWorkingCheck.isNonWorking) {
      workingDaysCounted++;
      breakDetails.push({
        date: dateStr,
        dayOfWeek,
        isWorkingDay: true,
        reason: `Break Working Day #${workingDaysCounted} of ${breakWorkingDays}`,
      });
      breakEnd = new Date(currentBreakDay);
    } else {
      breakDetails.push({
        date: dateStr,
        dayOfWeek,
        isWorkingDay: false,
        reason: `${nonWorkingCheck.reason} (Break Period Extended)`,
      });
      breakEnd = new Date(currentBreakDay);
    }

    currentBreakDay = addDays(currentBreakDay, 1);
  }

  // Next cycle must start on the next WORKING day after breakEnd
  let candidateNextCycleStart = addDays(breakEnd, 1);
  let nextWorkingCheck = isNonWorkingDay(candidateNextCycleStart, customHolidays, includePunjabAndSgpc);

  while (nextWorkingCheck.isNonWorking) {
    const dateStr = toDateString(candidateNextCycleStart);
    const dayOfWeek = format(candidateNextCycleStart, 'EEEE');
    breakDetails.push({
      date: dateStr,
      dayOfWeek,
      isWorkingDay: false,
      reason: `${nextWorkingCheck.reason} (Next Tenure Start Postponed to Next Working Day)`,
    });
    candidateNextCycleStart = addDays(candidateNextCycleStart, 1);
    nextWorkingCheck = isNonWorkingDay(candidateNextCycleStart, customHolidays, includePunjabAndSgpc);
  }

  const nextCycleStartDateStr = toDateString(candidateNextCycleStart);
  const startDateStr = toDateString(start);
  const endDateStr = toDateString(end);
  const breakStartDateStr = toDateString(breakStart);
  const breakEndDateStr = toDateString(breakEnd);

  // Status computation relative to reference date (today)
  const ref = parseDateSafe(referenceDate);
  let status: 'Completed' | 'Active' | 'In Break' | 'Upcoming' = 'Upcoming';
  let remainingActiveDays = 89;
  let progressPercentage = 0;

  if (ref < start) {
    status = 'Upcoming';
    remainingActiveDays = 89;
    progressPercentage = 0;
  } else if (ref >= start && ref <= end) {
    status = 'Active';
    const elapsedDays = differenceInCalendarDays(ref, start) + 1;
    remainingActiveDays = Math.max(0, 89 - elapsedDays);
    progressPercentage = Math.min(100, Math.max(0, Math.round((elapsedDays / 89) * 100)));
  } else if (ref > end && ref < candidateNextCycleStart) {
    status = 'In Break';
    remainingActiveDays = 0;
    progressPercentage = 100;
  } else {
    status = 'Completed';
    remainingActiveDays = 0;
    progressPercentage = 100;
  }

  const breakTotalCalendarDays = differenceInCalendarDays(candidateNextCycleStart, breakStart);

  return {
    cycleNumber,
    startDate: startDateStr,
    endDate: endDateStr,
    totalCalendarDays: 89,
    breakStartDate: breakStartDateStr,
    breakEndDate: breakEndDateStr,
    breakWorkingDaysCount: breakWorkingDays,
    breakTotalCalendarDays,
    breakDetails,
    nextCycleStartDate: nextCycleStartDateStr,
    status,
    remainingActiveDays,
    progressPercentage,
  };
}

export interface Annual89DayScheduleResult {
  cycles: EightyNineDayCycle[];
  activeCycle: EightyNineDayCycle | null;
  currentCycleIndex: number;
  totalActiveDays: number;
  totalBreakDays: number;
  sessionStartDate: string;
  sessionEndDate: string;
  isCurrentlyInBreak: boolean;
  daysRemainingInCurrentCycle: number;
}

/**
 * Generates an annual multi-cycle 89-day schedule (e.g. 4 consecutive cycles covering 1 year).
 */
export function generateAnnual89DaySchedule(config: EightyNineDayScheduleConfig): Annual89DayScheduleResult {
  const totalCycles = config.totalCycles ?? 4;
  const breakWorkingDays = config.breakWorkingDays ?? 2;
  const customHolidays = config.customHolidays ?? [];
  const includePunjabAndSgpc =
    config.includePunjabGovtHolidays !== false && config.includeSgpcHolidays !== false;
  const referenceDate = new Date();

  const cycles: EightyNineDayCycle[] = [];
  let currentStart: string | Date = config.startDate;

  for (let i = 1; i <= totalCycles; i++) {
    const cycle = calculate89DayCycle({
      startDate: currentStart,
      cycleNumber: i,
      breakWorkingDays,
      customHolidays,
      includePunjabAndSgpc,
      referenceDate,
    });
    cycles.push(cycle);
    currentStart = cycle.nextCycleStartDate;
  }

  const activeCycle = cycles.find((c) => c.status === 'Active' || c.status === 'In Break') || null;
  const currentCycleIndex = activeCycle ? cycles.indexOf(activeCycle) : -1;
  const isCurrentlyInBreak = activeCycle?.status === 'In Break';
  const daysRemainingInCurrentCycle = activeCycle?.status === 'Active' ? (activeCycle.remainingActiveDays ?? 0) : 0;

  const totalActiveDays = cycles.length * 89;
  const totalBreakDays = cycles.reduce((acc, c) => acc + c.breakTotalCalendarDays, 0);
  const sessionStartDate = cycles[0]?.startDate || toDateString(config.startDate);
  const sessionEndDate = cycles[cycles.length - 1]?.endDate || '';

  return {
    cycles,
    activeCycle,
    currentCycleIndex,
    totalActiveDays,
    totalBreakDays,
    sessionStartDate,
    sessionEndDate,
    isCurrentlyInBreak,
    daysRemainingInCurrentCycle,
  };
}

/**
 * Format date nicely for Indian / SGPC official records: e.g. "04 Apr 2026 (Sat)"
 */
export function format89DayDate(dateStr: string | Date): string {
  if (!dateStr) return '—';
  try {
    const date = parseDateSafe(dateStr);
    return format(date, 'dd MMM yyyy (EEE)');
  } catch {
    return String(dateStr);
  }
}

/**
 * Format date for official service book tabular display: e.g. "04/04/2026"
 */
export function format89DayShortDate(dateStr: string | Date): string {
  if (!dateStr) return '—';
  try {
    const date = parseDateSafe(dateStr);
    return format(date, 'dd-MM-yyyy');
  } catch {
    return String(dateStr);
  }
}

/**
 * Returns the Beginning of Financial Year date (1st April, YYYY-04-01).
 * In Indian financial accounting (SGPC / Govt norm), FY runs April 1 to March 31.
 * If mode is 'current', returns the April 1 of the ongoing FY.
 * If mode is 'upcoming', returns the upcoming April 1.
 */
export function getFinancialYearStartDate(referenceDate: Date = new Date(), mode: 'current' | 'upcoming' = 'current'): string {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth(); // 0-indexed: 0 = Jan, 3 = April
  
  if (mode === 'upcoming') {
    // If before April, upcoming FY starts this year April 1; else next year April 1
    const fyYear = month < 3 ? year : year + 1;
    return `${fyYear}-04-01`;
  }
  
  // Current FY start date: if month >= April (3), current year; else previous year
  const fyYear = month >= 3 ? year : year - 1;
  return `${fyYear}-04-01`;
}
