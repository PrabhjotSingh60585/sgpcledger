import { getAdminDb } from './firebase-admin';
import { autoProcessAttendance } from './attendance-auto-process';
import { resolveBiometricEmployee } from './biometric-employee-mapping';
import {
  buildAbsentStaffIds,
  getTimetableDayName,
} from './attendance-academic-bridge';
import { getAutomaticTeacherSuggestions } from './timetable-engine';
import type {
  DayOfWeek,
  Employee,
  HolidayData,
  LeaveRequest,
  TeacherAvailability,
  TeacherSubjectMapping,
  TimetablePeriod,
  TimetableSubstitutionLog,
} from './types';

export type AttendanceRefreshSummary = {
  branchId: string;
  month: number;
  year: number;
  totalPunches: number;
  mappedPunches: number;
  unmappedPunches: number;
  unmappedBiometricIds: string[];
  matrixRecords: number;
};

export type TimetableAutoAdjustSummary = {
  branchId: string;
  date: string;
  day: string;
  absentStaff: number;
  adjusted: number;
  notifications: number;
  skippedReason?: string;
  classes: { periodId: string; className: string; subject: string; originalTeacher: string; substituteTeacher: string }[];
};

export async function isTimetableAutoAdjustEnabled(db: any, branchId: string): Promise<boolean> {
  try {
    const policySnap = await db.collection('system_settings').doc(`biometric_policy_${branchId}`).get();
    if (policySnap.exists) {
      const policy = policySnap.data() || {};
      if (typeof policy.autoAdjustTimetable === 'boolean') return policy.autoAdjustTimetable === true;
    }
    const configSnap = await db.collection('system_settings').doc(`biometric_config_${branchId}`).get();
    const timeLimits = configSnap.exists ? (configSnap.data()?.timeLimits || {}) : {};
    return timeLimits.autoAdjustTimetable === true;
  } catch {
    return false;
  }
}

function toArray<T = any>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

async function pushInAppNotification(
  db: any,
  targetUid: string,
  title: string,
  message: string
): Promise<void> {
  if (!targetUid) return;
  try {
    const id = `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    await db.collection('users').doc(targetUid).collection('notifications').doc(id).set({
      id,
      userId: targetUid,
      title,
      message,
      type: 'info',
      module: 'academics',
      createdAt: new Date().toISOString(),
      read: false,
    });
  } catch {
    /* best-effort delivery */
  }
}

async function resolveEmployeeUserIds(db: any, employee?: Employee | null): Promise<string[]> {
  if (!employee) return [];
  const uids = new Set<string>();
  if ((employee as any).userId) uids.add(String((employee as any).userId));
  const queries: Promise<any>[] = [];
  try {
    queries.push(db.collection('users').where('linkedEmployeeDocId', '==', employee.id).limit(5).get());
  } catch {}
  const code = String((employee as any).employeeId || (employee as any).staffId || employee.id || '').trim();
  if (code) {
    try {
      queries.push(db.collection('users').where('employeeId', '==', code).limit(5).get());
    } catch {}
  }
  try {
    const snapshots = await Promise.all(queries);
    snapshots.forEach((snap: any) => snap.docs.forEach((doc: any) => uids.add(doc.id)));
  } catch {}
  return Array.from(uids);
}

/**
 * Re-read pushed biometric logs for one branch, map unique employee identities and
 * rebuild the shared attendance matrix (biometricData/{branchId}) for the month.
 * Payroll drafts are never changed by this refresh.
 */
export async function refreshAttendanceMatrix(
  branchId: string,
  month: number,
  year: number
): Promise<AttendanceRefreshSummary> {
  const cleanBranchId = String(branchId || '').trim();
  if (!cleanBranchId) throw new Error('Branch is required.');
  const safeMonth = Number(month);
  const safeYear = Number(year);
  if (!Number.isInteger(safeMonth) || safeMonth < 1 || safeMonth > 12) throw new Error('Invalid month.');
  if (!Number.isInteger(safeYear) || safeYear < 2000 || safeYear > 2100) throw new Error('Invalid year.');

  const db = getAdminDb();
  if (!db) throw new Error('Database unavailable');

  await autoProcessAttendance(cleanBranchId, safeMonth, safeYear);

  const monthStr = String(safeMonth).padStart(2, '0');
  const prefix = `${safeYear}-${monthStr}`;

  const [employeesSnap, logsSnap, matrixSnap] = await Promise.all([
    db.collection('employees').where('branchId', '==', cleanBranchId).get(),
    db.collection('attendance_logs').where('branchId', '==', cleanBranchId).get(),
    db.collection('biometricData').doc(cleanBranchId).get(),
  ]);

  const employees: Employee[] = employeesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() } as Employee));
  let totalPunches = 0;
  let mappedPunches = 0;
  let unmappedPunches = 0;
  const unmappedIds = new Set<string>();

  logsSnap.docs.forEach((doc) => {
    const log = doc.data() as any;
    const normalizedTime = String(log.punchTime || '').replace('T', ' ');
    if (!normalizedTime.slice(0, 7) || normalizedTime.slice(0, 7) !== prefix) return;
    totalPunches += 1;
    const staffName =
      log.employeeName ||
      log.metadata?.staffName ||
      log.metadata?.staff_name ||
      log.metadata?.employeeName ||
      log.metadata?.EmployeeName ||
      log.metadata?.Name;
    const matched =
      resolveBiometricEmployee(log.biometricId, staffName, employees) ||
      (log.employeeId ? employees.find((employee) => employee.id === String(log.employeeId).trim()) : undefined);
    if (matched) {
      mappedPunches += 1;
    } else {
      unmappedPunches += 1;
      const biometricId = String(log.biometricId || '').trim();
      if (biometricId) unmappedIds.add(biometricId);
    }
  });

  const matrixData = matrixSnap.exists ? matrixSnap.data() : undefined;
  const matrixRecords = toArray(matrixData?.data).filter(
    (record: any) => String(record?.date || '').slice(0, 7) === prefix
  ).length;

  return {
    branchId: cleanBranchId,
    month: safeMonth,
    year: safeYear,
    totalPunches,
    mappedPunches,
    unmappedPunches,
    unmappedBiometricIds: Array.from(unmappedIds).sort(),
    matrixRecords,
  };
}

/**
 * For one branch and date, use the refreshed attendance matrix + approved leave
 * to find absent teachers, automatically assign a qualified free substitute for
 * their timetable periods, write the substitution log / period update and push
 * in-app notifications to the substitute and the absent teacher.
 */
export async function autoAdjustTimetableForDate(
  branchId: string,
  dateInput: string | Date
): Promise<TimetableAutoAdjustSummary> {
  const cleanBranchId = String(branchId || '').trim();
  if (!cleanBranchId) throw new Error('Branch is required.');
  const date =
    dateInput instanceof Date
      ? `${dateInput.getFullYear()}-${String(dateInput.getMonth() + 1).padStart(2, '0')}-${String(dateInput.getDate()).padStart(2, '0')}`
      : String(dateInput || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Invalid date.');

  const db = getAdminDb();
  if (!db) throw new Error('Database unavailable');

  // Auto timetable adjustment and notifications are opt-in per branch. The
  // attendance matrix refresh runs separately and is never blocked by this.
  if (!(await isTimetableAutoAdjustEnabled(db, cleanBranchId))) {
    return {
      branchId: cleanBranchId,
      date,
      day: getTimetableDayName(date),
      absentStaff: 0,
      adjusted: 0,
      notifications: 0,
      skippedReason: 'admin_setting_off',
      classes: [],
    };
  }

  const dayName = getTimetableDayName(date);
  if (dayName === 'Sunday') {
    return { branchId: cleanBranchId, date, day: dayName, absentStaff: 0, adjusted: 0, notifications: 0, classes: [] };
  }
  const day = dayName as DayOfWeek;

  const [
    employeesSnap,
    matrixSnap,
    holidaysSnap,
    leavesSnap,
    periodsSnap,
    mappingsSnap,
    availabilitiesSnap,
    substitutionsSnap,
  ] = await Promise.all([
    db.collection('employees').where('branchId', '==', cleanBranchId).get(),
    db.collection('biometricData').doc(cleanBranchId).get(),
    db.collection('holidays').doc(cleanBranchId).get(),
    db.collection('leave_requests').where('branchId', '==', cleanBranchId).get(),
    db.collection('academic_timetables').where('branchId', '==', cleanBranchId).get(),
    db.collection('academic_teacher_subjects').where('branchId', '==', cleanBranchId).get(),
    db.collection('academic_teacher_availability').where('branchId', '==', cleanBranchId).get(),
    db.collection('academic_substitutions').where('branchId', '==', cleanBranchId).get(),
  ]);

  const employees: Employee[] = employeesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() } as Employee));
  const periods: TimetablePeriod[] = periodsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() } as TimetablePeriod));
  const mappings: TeacherSubjectMapping[] = mappingsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() } as TeacherSubjectMapping));
  const availabilities: TeacherAvailability[] = availabilitiesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() } as TeacherAvailability));
  const substitutions: TimetableSubstitutionLog[] = substitutionsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() } as TimetableSubstitutionLog));
  const leaveRequests: LeaveRequest[] = leavesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() } as LeaveRequest));
  const records = toArray(matrixSnap.exists ? matrixSnap.data()?.data : []);

  const holidayRaw = holidaysSnap.exists ? holidaysSnap.data() || {} : {};
  const holidays: HolidayData | null = holidaysSnap.exists
    ? {
        userId: String((holidayRaw as any).userId || ''),
        branchId: cleanBranchId,
        holidays: toArray<string>((holidayRaw as any).holidays),
        holidayItems: toArray((holidayRaw as any).holidayItems),
      }
    : null;

  const absentIds = buildAbsentStaffIds({
    employees,
    records,
    date,
    holidays,
    leaveRequests,
  });
  if (absentIds.size === 0) {
    return { branchId: cleanBranchId, date, day: dayName, absentStaff: 0, adjusted: 0, notifications: 0, classes: [] };
  }

  const activeSubsForDate = substitutions.filter(
    (log) => String(log.date || '').slice(0, 10) === date && String(log.status || '').toLowerCase() === 'active'
  );
  const substitutedPeriodIds = new Set(activeSubsForDate.map((log) => String(log.periodId || '')));

  const busyBySlot = new Map<string, Set<string>>();
  activeSubsForDate.forEach((log) => {
    const key = `${day}_${log.periodNumber}`;
    const set = busyBySlot.get(key) || new Set<string>();
    if (log.substituteTeacherId) set.add(String(log.substituteTeacherId));
    busyBySlot.set(key, set);
  });

  let adjusted = 0;
  let notifications = 0;
  const adjustedClasses: TimetableAutoAdjustSummary['classes'] = [];

  const dayPeriods = periods.filter((period) => period.day === day);
  for (const period of dayPeriods) {
    if (String(period.className || '').toUpperCase() === 'RECESS' || String(period.className || '').toUpperCase() === 'BREAK') continue;
    if (period.isSubstitution && period.substitutionDate === date) continue;
    if (substitutedPeriodIds.has(period.id)) continue;

    const baseTeacherIdRaw = String(period.originalTeacherId || period.teacherId || '').trim();
    const baseTeacherNameRaw = String(period.originalTeacherName || period.teacherName || '').trim();
    const baseTeacher = employees.find(
      (employee) =>
        employee.id === baseTeacherIdRaw ||
        (baseTeacherNameRaw && String(employee.name || '').trim().toLowerCase() === baseTeacherNameRaw.toLowerCase())
    );
    const baseTeacherId = baseTeacher?.id || baseTeacherIdRaw;
    if (!baseTeacherId || !absentIds.has(baseTeacherId)) continue;

    const slotKey = `${day}_${period.periodNumber}`;
    const slotBusy = busyBySlot.get(slotKey) || new Set<string>();
    const suggestions = getAutomaticTeacherSuggestions({
      day,
      periodNumber: period.periodNumber,
      className: period.className,
      subject: period.subject,
      employees,
      mappings,
      availabilities,
      existingPeriods: periods,
    });
    const suggestion = suggestions.find((candidate) => {
      const teacherId = String(candidate.teacherId || '').trim();
      return (
        Boolean(teacherId) &&
        teacherId !== baseTeacherId &&
        candidate.isAvailable &&
        !absentIds.has(teacherId) &&
        !slotBusy.has(teacherId) &&
        (candidate.isPrimarySubject || candidate.isSecondarySubject)
      );
    });
    if (!suggestion || !suggestion.teacherId) continue;

    const substituteTeacherId = String(suggestion.teacherId);
    const substituteTeacherName = suggestion.teacherName;
    const originalTeacherName = baseTeacher?.name || baseTeacherNameRaw || 'Assigned Faculty';
    const reason = 'Auto-adjusted from biometric attendance absence';
    const createdAt = new Date().toISOString();
    const safePeriodId = String(period.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const logId = `sublog_auto_${date}_${safePeriodId}`;

    await db.collection('academic_timetables').doc(period.id).set(
      {
        isSubstitution: true,
        substitutionTeacherId: substituteTeacherId,
        substitutionTeacherName: substituteTeacherName,
        substitutionReason: reason,
        originalTeacherId: baseTeacherId,
        originalTeacherName,
        substitutionDate: date,
        updatedAt: createdAt,
      },
      { merge: true }
    );

    const logPayload: TimetableSubstitutionLog = {
      id: logId,
      periodId: period.id,
      branchId: period.branchId || cleanBranchId,
      date,
      day,
      periodNumber: period.periodNumber,
      className: period.className,
      section: period.section,
      subject: period.subject,
      originalTeacherId: baseTeacherId,
      originalTeacherName,
      substituteTeacherId,
      substituteTeacherName,
      reason,
      status: 'active',
      recordedBy: 'system:attendance-scheduler',
      createdAt,
    };
    await db.collection('academic_substitutions').doc(logId).set(logPayload);

    slotBusy.add(substituteTeacherId);
    busyBySlot.set(slotKey, slotBusy);
    substitutedPeriodIds.add(period.id);
    adjusted += 1;
    adjustedClasses.push({
      periodId: period.id,
      className: period.className,
      subject: period.subject,
      originalTeacher: originalTeacherName,
      substituteTeacher: substituteTeacherName,
    });

    const substituteEmployee = employees.find((employee) => employee.id === substituteTeacherId);
    const substituteUids = await resolveEmployeeUserIds(db, substituteEmployee);
    const substituteMessage = `${originalTeacherName} is absent on ${date}. Please cover ${period.subject} (${period.className}${period.section ? `-${period.section}` : ''}), Period ${period.periodNumber} (${period.startTime}–${period.endTime}).`;
    for (const uid of substituteUids) {
      await pushInAppNotification(
        db,
        uid,
        `Substitution Duty · ${period.className} P${period.periodNumber}`,
        substituteMessage
      );
      notifications += 1;
    }

    const originalUids = await resolveEmployeeUserIds(db, baseTeacher);
    const originalMessage = `${substituteTeacherName} will cover your ${period.subject} class (${period.className}${period.section ? `-${period.section}` : ''}) on ${date}, Period ${period.periodNumber}.`;
    for (const uid of originalUids) {
      await pushInAppNotification(
        db,
        uid,
        `Class Covered · ${period.className} P${period.periodNumber}`,
        originalMessage
      );
      notifications += 1;
    }
  }

  return {
    branchId: cleanBranchId,
    date,
    day: dayName,
    absentStaff: absentIds.size,
    adjusted,
    notifications,
    classes: adjustedClasses,
  };
}
