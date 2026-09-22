import { getAdminDb } from './firebase-admin';
import { aggregatePunchesIntoRecords, evaluateAttendanceRules, AttendanceParseOptions } from './attendance-parser';
import type { Employee, Salary, AttendanceLog } from './types';
import crypto from 'crypto';

export async function autoProcessAttendance(branchId: string, month: number, year: number) {
  const db = getAdminDb();
  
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
  
  // 5. Update Salaries
  const batch = db.batch();
  const totalDays = new Date(year, month, 0).getDate();
  
  // Need to find existing salaries to update or create new ones
  const salariesSnapshot = await db.collection('salaries')
    .where('branchId', '==', branchId)
    .where('month', '==', month)
    .where('year', '==', year)
    .get();
    
  const existingSalaries: Record<string, any> = {};
  salariesSnapshot.forEach(doc => {
    const data = doc.data();
    existingSalaries[data.employeeId] = { id: doc.id, ...data };
  });
  
  for (const summary of summaries) {
    if (!summary.isMatched || !summary.employee?.id) continue;
    
    const empId = summary.employee.id;
    const existing = existingSalaries[empId];
    
    const sid = existing ? existing.id : crypto.randomUUID();
    const docRef = db.collection('salaries').doc(sid);
    
    const draftData = {
      id: sid,
      employeeId: empId,
      branchId,
      month,
      year,
      totalDays,
      cl: summary.casualLeaves || 0,
      ml: summary.medicalLeaves || 0,
      lwp: summary.lwp || 0,
      breakDays: summary.breakDays || 0,
      payableDays: summary.payableDays || 0,
      baseAmount: Number(summary.employee.amount) || 0,
      basicSalary: summary.proratedBasic || 0,
      status: existing?.status === 'approved' ? 'approved' : 'draft', // do not override approved
      isLocked: existing?.isLocked || false,
      description: `Auto Sync (${summary.presentDays}P, ${summary.halfDays}HD, ${summary.onDutyDays}OD, ${summary.lwp}LWP)`,
      updatedAt: new Date().toISOString()
    };
    
    batch.set(docRef, draftData, { merge: true });
  }
  
  await batch.commit();
}
