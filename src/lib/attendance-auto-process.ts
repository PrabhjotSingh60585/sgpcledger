import { getAdminDb } from './firebase-admin';
import { aggregatePunchesIntoRecords, evaluateAttendanceRules, AttendanceParseOptions } from './attendance-parser';
import type { Employee, AttendanceLog, BiometricRecord } from './types';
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
  
  // 2. Fetch Holidays
  const holidaysDoc = await db.collection('holidays').doc(branchId).get();
  let holidaysList: string[] = [];
  if (holidaysDoc.exists) {
    holidaysList = holidaysDoc.data()?.holidays || [];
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
    halfDayThresholdHours: 4,
    singlePunchPolicy: 'half_day',
    considerSundaysAsOff: true,
    includeHolidays: true,
  };
  
  const records = aggregatePunchesIntoRecords(punches, employees, options);
  const { summaries } = evaluateAttendanceRules(records, options);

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
  records.forEach((record) => {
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
