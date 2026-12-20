import { getAdminDb } from './firebase-admin';
import {
  aggregatePunchesIntoRecords,
  evaluateAttendanceRules,
  minutesToTimeString,
  timeStringToMinutes,
  AttendanceParseOptions,
} from './attendance-parser';
import type { Employee, AttendanceLog, BiometricRecord, Shift, AttendanceTimeLimits } from './types';
import {
  hasBiometricEmployeeIdentifier,
  resolveBiometricEmployee,
} from './biometric-employee-mapping';

export type AutoProcessAttendanceSummary = {
  branchId: string;
  month: number;
  year: number;
  totalPunches: number;
  mappedPunches: number;
  unmappedPunches: number;
  unmappedBiometricIds: string[];
  matrixRecords: number;
};

export async function autoProcessAttendance(
  branchId: string,
  month: number,
  year: number
): Promise<AutoProcessAttendanceSummary | undefined> {
  const db = getAdminDb();
  if (!db) {
    console.warn('[Attendance Auto Process] Firebase Admin DB is unavailable.');
    return;
  }
  
  // 1. Fetch Employees
  const employeesSnapshot = await db.collection('employees').where('branchId', '==', branchId).get();
  const employees: Employee[] = [];
  employeesSnapshot.forEach(doc => {
    employees.push({ id: doc.id, ...doc.data() } as Employee);
  });

  // Load the same branch shifts used by the interactive attendance importer so
  // automatic payroll processing can apply each employee's shift thresholds.
  const shiftsSnapshot = await db.collection('shifts').where('branchId', '==', branchId).get();
  const shifts = shiftsSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as Shift));
  
  // 2. Fetch Holidays — follow the full institutional calendar (Punjab Govt,
  //    SGPC Gurpurabs, institutional off-days and Google Calendar imports).
  const holidaysDoc = await db.collection('holidays').doc(branchId).get();
  let holidaysList: string[] = [];
  if (holidaysDoc.exists) {
    const holidayData = (holidaysDoc.data() || {}) as {
      holidays?: string[];
      holidayItems?: { date?: string }[];
    };
    const fromDates = Array.isArray(holidayData.holidays) ? holidayData.holidays : [];
    const fromItems = Array.isArray(holidayData.holidayItems)
      ? holidayData.holidayItems.map((item) => String(item?.date || '').slice(0, 10)).filter(Boolean)
      : [];
    holidaysList = Array.from(new Set([...fromDates, ...fromItems])).sort();
  }
  
  // 3. Fetch Attendance Logs for the month
  const monthStr = month.toString().padStart(2, '0');
  const startDate = `${year}-${monthStr}-01`;
  const nextMonth = new Date(Date.UTC(year, month, 1));
  const endDate = nextMonth.toISOString().slice(0, 10);
  
  const logsSnapshot = await db.collection('attendance_logs')
    .where('branchId', '==', branchId)
    .get();
    
  const punches: { employeeId: string; staffName?: string; date: string; time: string }[] = [];
  const mappedLogUpdates: { ref: any; employeeId: string }[] = [];
  const biometricIdAssignments = new Map<string, Set<string>>();
  let totalPunches = 0;
  let mappedPunches = 0;
  let unmappedPunches = 0;
  const unmappedIds = new Set<string>();
  
  logsSnapshot.forEach(doc => {
    const log = doc.data() as AttendanceLog;
    if (!log.punchTime) return;
    // Normalize 'T' or space before comparing the date window
    const normalizedTime = String(log.punchTime).replace('T', ' ').trim();
    const logDate = normalizedTime.substring(0, 10);
    if (!logDate || logDate < startDate || logDate >= endDate) return;
    const logTime = normalizedTime.substring(11, 16); // HH:MM
    totalPunches += 1;
    const staffName =
      log.employeeName ||
      log.metadata?.staffName ||
      log.metadata?.staff_name ||
      log.metadata?.employeeName ||
      log.metadata?.EmployeeName ||
      log.metadata?.Name;
    const hasBiometricIdentity = hasBiometricEmployeeIdentifier(log.biometricId, employees);
    const hasEmployeeIdentity = hasBiometricEmployeeIdentifier(log.employeeId, employees);
    const matchedEmployee = hasBiometricIdentity
      ? resolveBiometricEmployee(log.biometricId, undefined, employees)
      : hasEmployeeIdentity
        ? resolveBiometricEmployee(log.employeeId, undefined, employees)
        : resolveBiometricEmployee(undefined, staffName, employees);
    if (matchedEmployee) {
      mappedPunches += 1;
    } else {
      unmappedPunches += 1;
      const rawBioId = String(log.biometricId || '').trim();
      if (rawBioId) unmappedIds.add(rawBioId);
    }
    const employeeId = matchedEmployee?.id || log.employeeId || log.biometricId || '';

    if (matchedEmployee && log.employeeId !== matchedEmployee.id) {
      mappedLogUpdates.push({ ref: doc.ref, employeeId: matchedEmployee.id });
    }
    if (matchedEmployee && !matchedEmployee.biometricId && log.biometricId) {
      const ids = biometricIdAssignments.get(matchedEmployee.id) || new Set<string>();
      ids.add(String(log.biometricId).trim());
      biometricIdAssignments.set(matchedEmployee.id, ids);
    }
    
    punches.push({
      employeeId,
      staffName,
      date: logDate,
      time: logTime
    });
  });

  for (let i = 0; i < mappedLogUpdates.length; i += 400) {
    const batch = db.batch();
    mappedLogUpdates.slice(i, i + 400).forEach(({ ref, employeeId }) => {
      batch.update(ref, { employeeId });
    });
    await batch.commit();
  }

  for (const [employeeId, biometricIds] of biometricIdAssignments) {
    if (biometricIds.size !== 1) continue;
    const employeeRef = db.collection('employees').doc(employeeId);
    await db.runTransaction(async (transaction: any) => {
      const employeeSnapshot = await transaction.get(employeeRef);
      if (employeeSnapshot.exists && !employeeSnapshot.data()?.biometricId) {
        transaction.update(employeeRef, { biometricId: Array.from(biometricIds)[0] });
      }
    });
  }
  
  // 4. Process Rules — use the branch's saved attendance policy so configured
  //    half-day thresholds, single-punch behavior and time limits apply to
  //    webhook pushes, manual pulls and the 10 AM refresh too.
  let branchPolicy: any = {};
  try {
    const policySnap = await db.collection('system_settings').doc(`biometric_policy_${branchId}`).get();
    if (policySnap.exists) branchPolicy = { ...(policySnap.data() || {}) };
    if (
      branchPolicy.halfDayThresholdHours === undefined ||
      branchPolicy.halfDayThresholdHours === null ||
      branchPolicy.enforceTimeLimits === undefined
    ) {
      const configSnap = await db.collection('system_settings').doc(`biometric_config_${branchId}`).get();
      const limits = configSnap.exists ? configSnap.data()?.timeLimits : null;
      if (limits && typeof limits === 'object') branchPolicy = { ...limits, ...branchPolicy };
    }
  } catch (policyError) {
    console.warn('[Attendance Auto Process] Policy load skipped:', policyError);
  }

function deriveTimeLimitsFromShift(shifts: Shift[]): Partial<AttendanceTimeLimits> | null {
  for (const shift of shifts) {
    const rawTiming = String(shift?.timing || '').trim();
    if (!rawTiming) continue;
    const parts = rawTiming.split(/\s*(?:-|–|—|\bto\b)\s*/i);
    if (parts.length < 2) continue;
    const startMins = timeStringToMinutes(parts[0]);
    const endMins = timeStringToMinutes(parts[1]);
    if (startMins === null || endMins === null || endMins <= startMins) continue;
    const durationHours = (endMins - startMins) / 60;
    const lateHalfDayOffsetMins = durationHours >= 5 ? 90 : Math.round((endMins - startMins) * 0.25);
    return {
      enforceTimeLimits: true,
      maxInTime: minutesToTimeString(startMins),
      halfDayInTimeCutoff: minutesToTimeString(startMins + lateHalfDayOffsetMins),
      minOutTime: minutesToTimeString(endMins),
      minFullDayHours: Math.max(4, Number((durationHours - 0.5).toFixed(1))),
      minHalfDayHours: Math.max(2, Number((durationHours / 2).toFixed(1))),
    };
  }
  return null;
}

  const shiftDefaults = deriveTimeLimitsFromShift(shifts);
  const configuredHalfDayHours = Number(branchPolicy.halfDayThresholdHours);
  const halfDayThresholdHours = Number.isFinite(configuredHalfDayHours) && configuredHalfDayHours > 0
    ? configuredHalfDayHours
    : (shiftDefaults?.minHalfDayHours || 4);
  const singlePunchPolicy: AttendanceParseOptions['singlePunchPolicy'] =
    ['half_day', 'present', 'absent'].includes(String(branchPolicy.singlePunchPolicy))
      ? (String(branchPolicy.singlePunchPolicy) as AttendanceParseOptions['singlePunchPolicy'])
      : 'half_day';
  let timeLimits: AttendanceTimeLimits | undefined;
  if (branchPolicy.enforceTimeLimits !== undefined || shiftDefaults) {
    const configuredFullDayHours = Number(branchPolicy.minFullDayHours);
    const configuredHalfDayLimit = Number(branchPolicy.minHalfDayHours);
    timeLimits = {
      enforceTimeLimits:
        branchPolicy.enforceTimeLimits !== undefined
          ? branchPolicy.enforceTimeLimits === true
          : Boolean(shiftDefaults?.enforceTimeLimits),
      maxInTime: String(branchPolicy.maxInTime || shiftDefaults?.maxInTime || '09:30'),
      halfDayInTimeCutoff: String(branchPolicy.halfDayInTimeCutoff || shiftDefaults?.halfDayInTimeCutoff || '11:00'),
      minOutTime: String(branchPolicy.minOutTime || shiftDefaults?.minOutTime || '17:00'),
      minFullDayHours:
        Number.isFinite(configuredFullDayHours) && configuredFullDayHours > 0
          ? configuredFullDayHours
          : (shiftDefaults?.minFullDayHours || 7),
      minHalfDayHours:
        Number.isFinite(configuredHalfDayLimit) && configuredHalfDayLimit > 0
          ? configuredHalfDayLimit
          : (shiftDefaults?.minHalfDayHours || 4),
    };
  }

  const options: AttendanceParseOptions = {
    month,
    year,
    holidays: holidaysList,
    employees,
    shifts,
    halfDayThresholdHours,
    singlePunchPolicy,
    considerSundaysAsOff: branchPolicy.considerSundaysAsOff !== false,
    includeHolidays: branchPolicy.includeHolidays !== false,
    timeLimits,
  };
  
  const records = aggregatePunchesIntoRecords(punches, employees, options);
  const { summaries } = evaluateAttendanceRules(records, options);

  // 4B. Academic timetable substitution linkage.
  //     A teacher who covered a class as a substitute is credited as On Duty for
  //     that date, and the relieved teacher's matrix row records how many periods
  //     were covered for them. Holiday dates are skipped entirely.
  const substitutionCoverage = new Map<string, { covered: string[]; relieved: string[] }>();
  try {
    const substitutionsSnap = await db
      .collection('academic_substitutions')
      .where('branchId', '==', branchId)
      .get();

    substitutionsSnap.forEach((docSnap) => {
      const log = docSnap.data() as {
        status?: string;
        date?: string;
        className?: string;
        section?: string;
        subject?: string;
        substituteTeacherId?: string;
        originalTeacherId?: string;
      };
      if (String(log.status || '').toLowerCase() !== 'active') return;
      const dateKey = String(log.date || '').slice(0, 10);
      if (!dateKey || holidaysList.includes(dateKey)) return;

      const label = [
        log.className ? `${log.className}${log.section ? `-${log.section}` : ''}` : '',
        log.subject || '',
      ]
        .filter(Boolean)
        .join(' · ');

      const add = (employeeId: string | undefined, bucket: 'covered' | 'relieved') => {
        const id = String(employeeId || '').trim();
        if (!id) return;
        const key = `${id}_${dateKey}`;
        const entry = substitutionCoverage.get(key) || { covered: [], relieved: [] };
        if (label) entry[bucket].push(label);
        else entry[bucket].push('Substitution');
        substitutionCoverage.set(key, entry);
      };

      add(log.substituteTeacherId, 'covered');
      add(log.originalTeacherId, 'relieved');
    });
  } catch (substitutionError) {
    console.warn('[Attendance Auto Process] Substitution linkage skipped:', substitutionError);
  }

  // 4C. Fold substitution coverage into the parsed records before publishing.
  const recordsWithSubstitutions: BiometricRecord[] = records.map((record) => {
    const key = `${String(record.employeeId || '').trim()}_${record.date}`;
    const coverage = substitutionCoverage.get(key);
    if (!coverage) return record;

    const coveredPeriods = coverage.covered.length;
    const relievedPeriods = coverage.relieved.length;
    const coveredNote = coveredPeriods
      ? `Covered as substitute: ${coverage.covered.join('; ')}`
      : '';
    const relievedNote = relievedPeriods
      ? `Relieved periods: ${coverage.relieved.join('; ')}`
      : '';
    const remarks = [record.remarks, coveredNote, relievedNote].filter(Boolean).join(' | ');

    // A staff member who taught a substitution class was on duty, even without a punch.
    const status =
      coveredPeriods > 0 && (!record.status || String(record.status).toUpperCase() === 'A')
        ? 'OD'
        : record.status;

    return {
      ...record,
      status,
      isOnDuty: status === 'OD' ? true : record.isOnDuty,
      remarks: remarks || record.remarks,
      substitutionCoveredPeriods: coveredPeriods || undefined,
      substitutionRelievedPeriods: relievedPeriods || undefined,
    } as BiometricRecord;
  });

  // 5. Publish the processed month into the same branch-scoped collection used
  // by Attendance Matrix. Every ingestion path that writes attendance_logs
  // (ADMS/API/FK and other server-side device feeds) therefore updates the
  // matrix automatically after processing.
  const matrixRef = db.collection('biometricData').doc(branchId);
  const matrixSnapshot = await matrixRef.get();
  const matrixData = matrixSnapshot.exists ? matrixSnapshot.data() : undefined;
  const existingRecords: BiometricRecord[] = Array.isArray(matrixData?.data)
    ? (matrixData.data as BiometricRecord[])
    : [];
  const matrixByEmployeeDate = new Map<string, BiometricRecord>();

  existingRecords.forEach((record) => {
    if (record?.employeeId && record?.date) {
      matrixByEmployeeDate.set(`${String(record.employeeId).trim()}_${record.date}`, record);
    }
  });

  // Rebuild only the month being processed. Other months remain untouched.
  recordsWithSubstitutions.forEach((record) => {
    if (!record.employeeId || !record.date) return;
    matrixByEmployeeDate.set(
      `${String(record.employeeId).trim()}_${record.date}`,
      { ...record, source: 'biometric_auto_sync' } as BiometricRecord
    );
  });

  const mergedRecords = Array.from(matrixByEmployeeDate.values());
  const prefix = `${year}-${monthStr}`;
  await matrixRef.set({
    branchId,
    data: mergedRecords,
    updatedAt: new Date().toISOString(),
    lastAutoProcessedAt: new Date().toISOString(),
    lastAutoProcessedPeriod: prefix,
  }, { merge: true });

  // The refreshed matrix feeds Salary and Academic attendance views. Payroll
  // drafts remain gated behind the existing attendance verification workflow.
  return {
    branchId,
    month,
    year,
    totalPunches,
    mappedPunches,
    unmappedPunches,
    unmappedBiometricIds: Array.from(unmappedIds).sort(),
    matrixRecords: mergedRecords.filter((r) => String(r?.date || '').slice(0, 7) === prefix).length,
  };
}
