import { getAdminDb } from './firebase-admin';
import { aggregatePunchesIntoRecords, evaluateAttendanceRules, AttendanceParseOptions } from './attendance-parser';
import type { Employee, Salary, AttendanceLog } from './types';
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
  const endDate = `${year}-${monthStr}-32`; // safe upper bound for string comparison
  
  const logsSnapshot = await db.collection('attendance_logs')
    .where('branchId', '==', branchId)
    .where('punchTime', '>=', startDate)
    .where('punchTime', '<', endDate)
    .get();
    
  const punches: { employeeId: string; date: string; time: string }[] = [];
  
  logsSnapshot.forEach(doc => {
    const log = doc.data() as AttendanceLog;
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
  
  // 5. Removed Salary Updates as requested by user.
  // Attendance sync only records to `attendance_logs` and does not auto-update draft salaries.
  // return success
  return;
}
