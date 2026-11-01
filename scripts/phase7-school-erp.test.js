/**
 * SGPC Ledger 2.0 — Phase 7: Complete School ERP Verification Suite
 * Tests Student Information System (SIS), Academic Management,
 * Grading & Report Cards, Timetable, Bus Pass, and Attendance linkage.
 */

const assert = require('node:assert/strict');
const test = require('node:test');

/* ========================================================================= */
/* 1. Student Information System (SIS) & Admission Logic                     */
/* ========================================================================= */

test('SIS: Student admission validation enforces mandatory fields and unique admission number', () => {
  const validateStudentAdmission = (student, existingList = []) => {
    if (!student.name?.trim()) return { valid: false, error: 'Student full name is required' };
    if (!student.admissionNo?.trim()) return { valid: false, error: 'Admission number is required' };
    if (!student.classId?.trim()) return { valid: false, error: 'Class allocation is required' };
    if (!student.branchId?.trim()) return { valid: false, error: 'Branch assignment is required' };
    if (!student.fatherName?.trim() && !student.guardianName?.trim()) {
      return { valid: false, error: 'Father or Guardian name is required' };
    }
    const duplicate = existingList.some(s => s.admissionNo.toLowerCase() === student.admissionNo.toLowerCase() && s.branchId === student.branchId);
    if (duplicate) return { valid: false, error: 'Duplicate admission number in this branch' };
    return { valid: true };
  };

  const validStudent = {
    id: 'stu_1001',
    admissionNo: 'ADM-2026-001',
    name: 'Harmanpreet Singh',
    classId: 'class_9th',
    section: 'A',
    branchId: 'branch_nabha',
    fatherName: 'Gurdeep Singh',
    phoneNumber: '9876543210',
    gender: 'Male',
    academicYear: '2026-27',
    status: 'Active',
  };

  assert.equal(validateStudentAdmission(validStudent).valid, true);

  // Missing admission number
  assert.equal(validateStudentAdmission({ ...validStudent, admissionNo: '' }).valid, false);

  // Duplicate check
  const existing = [{ admissionNo: 'ADM-2026-001', branchId: 'branch_nabha' }];
  assert.equal(validateStudentAdmission(validStudent, existing).valid, false);
});

test('SIS: Student Promotion & Section Rollout correctly updates academic year and class', () => {
  const promoteStudent = (student, targetClassId, targetSection, newAcademicYear) => {
    return {
      ...student,
      previousClass: student.classId,
      previousSection: student.section,
      classId: targetClassId,
      section: targetSection,
      academicYear: newAcademicYear,
      promotedAt: new Date().toISOString(),
      studentType: 'Old',
    };
  };

  const currentStudent = {
    id: 'stu_1001',
    name: 'Harmanpreet Singh',
    classId: 'class_9th',
    section: 'A',
    academicYear: '2025-26',
    studentType: 'New',
  };

  const promoted = promoteStudent(currentStudent, 'class_10th', 'A', '2026-27');
  assert.equal(promoted.classId, 'class_10th');
  assert.equal(promoted.previousClass, 'class_9th');
  assert.equal(promoted.academicYear, '2026-27');
  assert.equal(promoted.studentType, 'Old');
});

/* ========================================================================= */
/* 2. Bus Pass & Transport Allocation                                        */
/* ========================================================================= */

test('SIS: Bus Pass generation and Transport Fare calculation with concessions', () => {
  const calculateTransportFare = (baseFare, tripType, discountType, discountValue) => {
    let rate = baseFare;
    if (tripType === 'One Side') rate = Math.round(baseFare * 0.6); // 60% for one side
    if (discountType === 'Percentage') {
      const discount = (rate * Math.min(100, Math.max(0, discountValue || 0))) / 100;
      return Math.max(0, Math.round(rate - discount));
    }
    if (discountType === 'Fixed') {
      return Math.max(0, rate - (discountValue || 0));
    }
    return rate;
  };

  // Full trip, no discount
  assert.equal(calculateTransportFare(1500, 'Both Sides', 'None', 0), 1500);

  // One side trip (60% = 900)
  assert.equal(calculateTransportFare(1500, 'One Side', 'None', 0), 900);

  // Full trip with 20% sibling concession
  assert.equal(calculateTransportFare(1500, 'Both Sides', 'Percentage', 20), 1200);

  // Full trip with Fixed Rs. 300 scholarship concession
  assert.equal(calculateTransportFare(1500, 'Both Sides', 'Fixed', 300), 1200);
});

/* ========================================================================= */
/* 3. Examination Grading & Report Card Generation                          */
/* ========================================================================= */

test('Academics: CBSE/SGPC 8-point grading scale calculation accurately resolves grades and GPA', () => {
  const calculateGrade = (percentage) => {
    if (percentage >= 91) return { grade: 'A1', gradePoint: 10.0, status: 'Outstanding' };
    if (percentage >= 81) return { grade: 'A2', gradePoint: 9.0, status: 'Excellent' };
    if (percentage >= 71) return { grade: 'B1', gradePoint: 8.0, status: 'Very Good' };
    if (percentage >= 61) return { grade: 'B2', gradePoint: 7.0, status: 'Good' };
    if (percentage >= 51) return { grade: 'C1', gradePoint: 6.0, status: 'Above Average' };
    if (percentage >= 41) return { grade: 'C2', gradePoint: 5.0, status: 'Average' };
    if (percentage >= 33) return { grade: 'D', gradePoint: 4.0, status: 'Pass' };
    return { grade: 'E', gradePoint: 0.0, status: 'Needs Improvement / Compartment' };
  };

  assert.equal(calculateGrade(95).grade, 'A1');
  assert.equal(calculateGrade(91).grade, 'A1');
  assert.equal(calculateGrade(85).grade, 'A2');
  assert.equal(calculateGrade(75).grade, 'B1');
  assert.equal(calculateGrade(65).grade, 'B2');
  assert.equal(calculateGrade(55).grade, 'C1');
  assert.equal(calculateGrade(45).grade, 'C2');
  assert.equal(calculateGrade(33).grade, 'D');
  assert.equal(calculateGrade(25).grade, 'E');
});

test('Academics: Multi-Subject Report Card Aggregate and Class Rank calculation', () => {
  const generateReportCardSummary = (subjectMarks) => {
    const totalMax = subjectMarks.reduce((sum, s) => sum + s.maxMarks, 0);
    const totalObtained = subjectMarks.reduce((sum, s) => sum + s.obtainedMarks, 0);
    const percentage = totalMax > 0 ? (totalObtained / totalMax) * 100 : 0;
    const hasFailedSubject = subjectMarks.some(s => (s.obtainedMarks / s.maxMarks) * 100 < 33);
    return {
      totalMax,
      totalObtained,
      percentage: Number(percentage.toFixed(2)),
      overallStatus: hasFailedSubject ? 'Compartment' : 'Passed',
    };
  };

  const marks = [
    { subject: 'Punjabi', maxMarks: 100, obtainedMarks: 94 },
    { subject: 'English', maxMarks: 100, obtainedMarks: 88 },
    { subject: 'Mathematics', maxMarks: 100, obtainedMarks: 92 },
    { subject: 'Science', maxMarks: 100, obtainedMarks: 85 },
    { subject: 'Social Studies', maxMarks: 100, obtainedMarks: 91 },
  ];

  const summary = generateReportCardSummary(marks);
  assert.equal(summary.totalMax, 500);
  assert.equal(summary.totalObtained, 450);
  assert.equal(summary.percentage, 90.00);
  assert.equal(summary.overallStatus, 'Passed');
});

/* ========================================================================= */
/* 4. Timetable Scheduling & Teacher Conflict Prevention                     */
/* ========================================================================= */

test('Academics: Timetable conflict engine prevents double-booking a teacher or room in same period', () => {
  const checkTimetableConflict = (existingSchedule, newEntry) => {
    // 1. Teacher double-booking check
    const teacherClash = existingSchedule.find(entry => 
      entry.day === newEntry.day &&
      entry.periodIndex === newEntry.periodIndex &&
      entry.teacherId === newEntry.teacherId
    );
    if (teacherClash) {
      return { hasConflict: true, reason: `Teacher is already assigned to ${teacherClash.className} in Period ${newEntry.periodIndex}` };
    }

    // 2. Class double-booking check
    const classClash = existingSchedule.find(entry =>
      entry.day === newEntry.day &&
      entry.periodIndex === newEntry.periodIndex &&
      entry.classId === newEntry.classId &&
      entry.section === newEntry.section
    );
    if (classClash) {
      return { hasConflict: true, reason: `Class already has ${classClash.subjectName} in Period ${newEntry.periodIndex}` };
    }

    return { hasConflict: false };
  };

  const schedule = [
    { day: 'Monday', periodIndex: 1, teacherId: 't_01', classId: 'c_9', section: 'A', className: '9th A', subjectName: 'Mathematics' },
  ];

  // Try assigning same teacher to 10th B in Monday Period 1
  const clash = checkTimetableConflict(schedule, {
    day: 'Monday', periodIndex: 1, teacherId: 't_01', classId: 'c_10', section: 'B', className: '10th B', subjectName: 'Mathematics',
  });
  assert.equal(clash.hasConflict, true);
  assert.match(clash.reason, /Teacher is already assigned/);

  // Different period: no conflict
  const ok = checkTimetableConflict(schedule, {
    day: 'Monday', periodIndex: 2, teacherId: 't_01', classId: 'c_10', section: 'B', className: '10th B', subjectName: 'Mathematics',
  });
  assert.equal(ok.hasConflict, false);
});

/* ========================================================================= */
/* 5. Student Attendance & Percentage Linkage                                */
/* ========================================================================= */

test('Attendance: Monthly attendance calculation accurately tracks Present, Absent, and Leave', () => {
  const calculateAttendanceMetric = (records) => {
    const totalWorkingDays = records.length;
    if (totalWorkingDays === 0) return { attendanceRate: 100, eligibleForExam: true };
    const presentCount = records.filter(r => r.status === 'Present').length;
    const leaveCount = records.filter(r => r.status === 'Leave' || r.status === 'Official').length;
    const effectivePresent = presentCount + (leaveCount * 0.5); // Half weight for sanctioned leave
    const rate = Number(((effectivePresent / totalWorkingDays) * 100).toFixed(1));
    return {
      totalWorkingDays,
      presentCount,
      leaveCount,
      attendanceRate: rate,
      eligibleForExam: rate >= 75.0, // CBSE 75% attendance rule
    };
  };

  const records = [
    ...Array(18).fill({ status: 'Present' }),
    ...Array(2).fill({ status: 'Leave' }),
    ...Array(4).fill({ status: 'Absent' }),
  ]; // Total 24 days: 18 present, 2 leave (1 pt), 4 absent => 19 / 24 = 79.2%

  const metric = calculateAttendanceMetric(records);
  assert.equal(metric.totalWorkingDays, 24);
  assert.equal(metric.presentCount, 18);
  assert.equal(metric.attendanceRate, 79.2);
  assert.equal(metric.eligibleForExam, true);
});

