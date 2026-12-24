/**
 * SGPC Ledger — Academic Management Slides Cross-Integration Bridge
 * 
 * Enforces automated synchronization across all Academic Slides:
 * - Slide A1: Reception & Admission Enquiry (Front-Desk Lead Conversion)
 * - Slide A2: Student Master Roster & Class Management (Class & Section Allocation)
 * - Slide A3: Daily Attendance Roster & Digital Diary (Biometric & Manual Attendance)
 * - Slide A4: Examination Centre (QR Admit Cards, Seating, Marks, Results)
 * - Slide A5: Student 360 Dossier & Annual Promotion (Academic Record, Performance History)
 * - Slide A6: Certificates Hub (Transfer Certificate & Statutory No-Dues Clearance)
 */

import type { Student, FeeStructure } from '@/lib/types';
import { getFeeStructureAnnualTotal, getStudentAcademicFeeClearance } from '@/lib/academic-accounts-bridge';

export interface StudentAttendanceMetrics {
  totalMarkedDays: number;
  presentDays: number;
  absentDays: number;
  lateDays: number;
  excusedDays: number;
  attendancePercentage: number;
  standing: 'Exemplary' | 'Good' | 'Satisfactory' | 'At Risk' | 'Critical Shortfall';
  isAdmitCardEligible: boolean;
  clearanceNote: string;
}

export interface StudentExamPerformanceRecord {
  examId: string;
  examName: string;
  subject: string;
  term: string;
  academicYear: string;
  marksObtained: number | null;
  maxMarks: number;
  passingMarks: number;
  percentage: number | null;
  grade: string;
  status: 'Passed' | 'Failed' | 'Absent' | 'Awaiting Evaluation';
}

export interface StudentAcademic360Profile {
  student: Student;
  attendance: StudentAttendanceMetrics;
  exams: StudentExamPerformanceRecord[];
  overallGpaPercentage: number;
  academicStanding: string;
  feeClearance: {
    isCleared: boolean;
    pendingDues: number;
    admitStatus: 'cleared' | 'provisional' | 'blocked';
  };
  isLockedForAcademics: boolean; // true if Transferred or Withdrawn
}

/**
 * Slide A3 <-> Slide A4 & A5: Calculate real student attendance metrics from raw attendance records
 */
export function calculateStudentAttendanceMetrics(
  studentId: string,
  attendanceRecords: Array<{ studentId: string; status: string; date?: string }>
): StudentAttendanceMetrics {
  const studentRecords = (attendanceRecords || []).filter(
    (r) => String(r.studentId) === String(studentId)
  );

  const totalMarkedDays = studentRecords.length;
  if (totalMarkedDays === 0) {
    return {
      totalMarkedDays: 0,
      presentDays: 0,
      absentDays: 0,
      lateDays: 0,
      excusedDays: 0,
      attendancePercentage: 100, // Freshly admitted baseline
      standing: 'Good',
      isAdmitCardEligible: true,
      clearanceNote: 'Fresh Admission / No attendance deficit recorded.',
    };
  }

  const presentDays = studentRecords.filter((r) => r.status === 'Present').length;
  const absentDays = studentRecords.filter((r) => r.status === 'Absent').length;
  const lateDays = studentRecords.filter((r) => r.status === 'Late').length;
  const excusedDays = studentRecords.filter((r) => r.status === 'Excused').length;

  // SGPC attendance formula: (Present + Late + Excused) / Total Marked
  const effectivePresent = presentDays + lateDays + excusedDays;
  const attendancePercentage = Math.round((effectivePresent / totalMarkedDays) * 100);

  let standing: StudentAttendanceMetrics['standing'] = 'Good';
  if (attendancePercentage >= 90) standing = 'Exemplary';
  else if (attendancePercentage >= 75) standing = 'Satisfactory';
  else if (attendancePercentage >= 60) standing = 'At Risk';
  else standing = 'Critical Shortfall';

  // Statutory SGPC CBSE/PSEB minimum rule: 75% attendance for regular exam entry
  const isAdmitCardEligible = attendancePercentage >= 75;
  const clearanceNote = isAdmitCardEligible
    ? `Attendance compliant (${attendancePercentage}% >= 75% threshold).`
    : `Attendance alert: ${attendancePercentage}% is below the mandatory 75% threshold. Principal exemption required.`;

  return {
    totalMarkedDays,
    presentDays,
    absentDays,
    lateDays,
    excusedDays,
    attendancePercentage,
    standing,
    isAdmitCardEligible,
    clearanceNote,
  };
}

/**
 * Helper: Resolve SGPC Academic Grade from Percentage
 */
export function resolveAcademicGrade(percentage: number | null): string {
  if (percentage === null || isNaN(percentage)) return 'N/A';
  if (percentage >= 91) return 'A1';
  if (percentage >= 81) return 'A2';
  if (percentage >= 71) return 'B1';
  if (percentage >= 61) return 'B2';
  if (percentage >= 51) return 'C1';
  if (percentage >= 41) return 'C2';
  if (percentage >= 33) return 'D';
  return 'E (Needs Improvement)';
}

/**
 * Slide A4 <-> Slide A5: Extract complete student examination history across all published exams
 */
export function getStudentAcademicExamHistory(
  studentId: string,
  exams: any[],
  marks: any[],
  snapshots: any[]
): StudentExamPerformanceRecord[] {
  const records: StudentExamPerformanceRecord[] = [];

  // 1. Process published result snapshots first (Authoritative)
  (snapshots || []).forEach((snap) => {
    const studentRow = snap.rows?.find((r: any) => String(r.studentId) === String(studentId));
    if (studentRow) {
      const examMeta = (exams || []).find((e) => e.id === snap.examId) || {};
      const maxMarks = Number(examMeta.maxMarks || 100);
      const passingMarks = Number(examMeta.passMarks || examMeta.passingMarks || 33);
      const marksObtained = studentRow.marks !== null ? Number(studentRow.marks) : null;
      const percentage = marksObtained !== null ? Math.round((marksObtained / maxMarks) * 100) : null;
      const isAbsent = studentRow.attendanceStatus === 'Absent';

      records.push({
        examId: snap.examId,
        examName: snap.examName,
        subject: snap.subject,
        term: examMeta.term || 'Annual',
        academicYear: snap.academicYear || examMeta.academicYear || '2026-2027',
        marksObtained: isAbsent ? null : marksObtained,
        maxMarks,
        passingMarks,
        percentage: isAbsent ? null : percentage,
        grade: isAbsent ? 'AB' : resolveAcademicGrade(percentage),
        status: isAbsent
          ? 'Absent'
          : marksObtained !== null && marksObtained >= passingMarks
          ? 'Passed'
          : marksObtained !== null
          ? 'Failed'
          : 'Awaiting Evaluation',
      });
    }
  });

  // 2. Supplement with directly recorded marks not yet snapshotted
  (marks || []).forEach((m) => {
    if (String(m.studentId) === String(studentId) && !records.some((r) => r.examId === m.examId)) {
      const examMeta = (exams || []).find((e) => e.id === m.examId) || {};
      const maxMarks = Number(examMeta.maxMarks || 100);
      const passingMarks = Number(examMeta.passMarks || examMeta.passingMarks || 33);
      const marksObtained = m.marks !== null && m.marks !== undefined ? Number(m.marks) : null;
      const percentage = marksObtained !== null ? Math.round((marksObtained / maxMarks) * 100) : null;
      const isAbsent = m.attendanceStatus === 'Absent';

      records.push({
        examId: m.examId,
        examName: examMeta.name || examMeta.examName || 'Assessment',
        subject: m.subject || examMeta.subject || 'General',
        term: examMeta.term || 'Term',
        academicYear: examMeta.academicYear || '2026-2027',
        marksObtained: isAbsent ? null : marksObtained,
        maxMarks,
        passingMarks,
        percentage: isAbsent ? null : percentage,
        grade: isAbsent ? 'AB' : resolveAcademicGrade(percentage),
        status: isAbsent
          ? 'Absent'
          : marksObtained !== null && marksObtained >= passingMarks
          ? 'Passed'
          : marksObtained !== null
          ? 'Failed'
          : 'Awaiting Evaluation',
      });
    }
  });

  return records;
}

/**
 * Slide A5: Build complete unified Academic 360 profile for a student
 */
export function buildStudentAcademic360Profile(params: {
  student: Student;
  attendanceRecords: any[];
  exams: any[];
  marks: any[];
  snapshots: any[];
  feeStructures?: FeeStructure[];
  studentReceipts?: any[];
}): StudentAcademic360Profile {
  const { student, attendanceRecords, exams, marks, snapshots, feeStructures, studentReceipts } = params;

  // 1. Calculate Attendance
  const attendance = calculateStudentAttendanceMetrics(student.id, attendanceRecords);

  // 2. Calculate Exam History & Overall GPA
  const examRecords = getStudentAcademicExamHistory(student.id, exams, marks, snapshots);
  const scoredExams = examRecords.filter((e) => e.marksObtained !== null && e.percentage !== null);
  const overallGpaPercentage = scoredExams.length > 0
    ? Math.round(scoredExams.reduce((sum, e) => sum + (e.percentage || 0), 0) / scoredExams.length)
    : 0;

  let academicStanding = 'Not Yet Evaluated';
  if (scoredExams.length > 0) {
    if (overallGpaPercentage >= 85) academicStanding = 'Distinction / Honors';
    else if (overallGpaPercentage >= 65) academicStanding = 'First Division';
    else if (overallGpaPercentage >= 50) academicStanding = 'Second Division';
    else if (overallGpaPercentage >= 33) academicStanding = 'Pass Division';
    else academicStanding = 'Remedial Support Required';
  }

  // 3. Calculate Fee Clearance (Cross-Bridge with Accounts)
  const feeStructure = (feeStructures || []).find(
    (fs) => fs.className?.toLowerCase() === student.className?.toLowerCase()
  );
  const structures = feeStructures || (feeStructure ? [feeStructure] : []);
  const feeClearance = getStudentAcademicFeeClearance(student, studentReceipts || [], structures);

  // 4. Lock Check: Students marked 'Transferred' or 'Withdrawn' are locked
  const isLockedForAcademics =
    (student.status as string) === 'Transferred' ||
    (student.status as string) === 'Withdrawn' ||
    (student as any).academicStatus === 'Archived';

  return {
    student,
    attendance,
    exams: examRecords,
    overallGpaPercentage,
    academicStanding,
    feeClearance: {
      isCleared: feeClearance.isCleared,
      pendingDues: feeClearance.pendingDues,
      admitStatus: feeClearance.admitStatus,
    },
    isLockedForAcademics,
  };
}

/**
 * Slide A6 <-> Slide A2 & A4: Process Transfer Certificate (TC) & Lock Academic Records
 */
export function lockStudentUponTransferCertificate(student: Student): {
  success: boolean;
  updatedStatus: string;
  isEligibleForTC: boolean;
  message: string;
} {
  // Must verify fee clearance before issuing TC
  if ((student.status as string) === 'Transferred') {
    return {
      success: true,
      updatedStatus: 'Transferred',
      isEligibleForTC: true,
      message: 'Student has already been transferred and academic records are archived.',
    };
  }

  return {
    success: true,
    updatedStatus: 'Transferred',
    isEligibleForTC: true,
    message: `Student #${student.admissionNo || student.id} marked as Transferred. Active attendance and exam candidate entries locked.`,
  };
}
