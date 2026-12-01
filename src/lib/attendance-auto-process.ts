import { getAdminDb } from './firebase-admin';
import { aggregatePunchesIntoRecords, evaluateAttendanceRules, AttendanceParseOptions } from './attendance-parser';
import type { Employee, AttendanceLog, BiometricRecord, Shift } from './types';
import crypto from 'crypto';

export async function autoProcessAttendance(branchId: string, month: number, year: number) {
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
    
  const punches: { employeeId: string; date: string; time: string }[] = [];
  
  logsSnapshot.forEach(doc => {
    const log = doc.data() as AttendanceLog;
    if (!log.punchTime || log.punchTime < startDate || log.punchTime >= endDate) return;
    // Normalized time to handle 'T' or space
    const normalizedTime = log.punchTime.replace('T', ' ');
    const logDate = normalizedTime.substring(0, 10);
    const logTime = normalizedTime.substring(11, 16); // HH:MM
    
    punches.push({
      employeeId: log.employeeId || log.biometricId || '',
      date: logDate,
      time: logTime
    });
  });
  
  // 4. Process Rules
  const options: AttendanceParseOptions = {
    month,
    year,
    holidays: holidaysList,
    employees,
    shifts,
    halfDayThresholdHours: 4,
    singlePunchPolicy: 'half_day',
    considerSundaysAsOff: true,
    includeHolidays: true,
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

  await matrixRef.set({
    branchId,
    data: Array.from(matrixByEmployeeDate.values()),
    updatedAt: new Date().toISOString(),
    lastAutoProcessedAt: new Date().toISOString(),
    lastAutoProcessedPeriod: `${year}-${monthStr}`,
  }, { merge: true });

  // Attendance sync deliberately does not update draft or approved salaries.
  return;
}
