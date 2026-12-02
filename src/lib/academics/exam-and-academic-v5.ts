/**
 * SGPC Ledger 5.1 – Phase 5: HR, Student Enrolment, Timetable & Examination Integrity
 */

export interface ExamSectionBlueprint {
  sectionName: string;
  questionCount: number;
  marksPerQuestion: number;
}

export function validateExamBlueprintTotal(
  totalPaperMarks: number,
  sections: ExamSectionBlueprint[]
): { valid: boolean; computedTotal: number; error?: string } {
  const computedTotal = sections.reduce(
    (s, sec) => s + Number(sec.questionCount || 0) * Number(sec.marksPerQuestion || 0),
    0
  );
  if (computedTotal !== Number(totalPaperMarks || 0)) {
    return {
      valid: false,
      computedTotal,
      error: `Section marks sum (${computedTotal}) does not match paper total (${totalPaperMarks}).`,
    };
  }
  return { valid: true, computedTotal };
}

export interface ExamMarkRecord {
  studentId: string;
  subjectId: string;
  maxMarks: number;
  marksObtained: number | null; // null when absent or pending
  absent: boolean;
  convertAbsentToZero?: boolean;
}

export function evaluateStudentMark(record: ExamMarkRecord): {
  status: 'Scored' | 'Absent' | 'Pending';
  effectiveMarks: number | null;
} {
  if (record.absent) {
    return {
      status: 'Absent',
      effectiveMarks: record.convertAbsentToZero ? 0 : null,
    };
  }
  if (record.marksObtained === null || record.marksObtained === undefined) {
    return { status: 'Pending', effectiveMarks: null };
  }
  return {
    status: 'Scored',
    effectiveMarks: Math.max(0, Math.min(record.maxMarks, record.marksObtained)),
  };
}

export function filterPublishedResultsForStudent<
  T extends { studentId: string; published: boolean }
>(results: T[], authenticatedStudentId: string, linkedStudentIds: string[]): T[] {
  const allowed = new Set([authenticatedStudentId, ...linkedStudentIds]);
  return results.filter((r) => r.published && allowed.has(r.studentId));
}

export interface TimetableSlot {
  id: string;
  day: string;
  period: number;
  classId: string;
  teacherId: string;
  roomId: string;
}

export function detectTimetableConflicts(slots: TimetableSlot[]): string[] {
  const conflicts: string[] = [];
  const teacherBusy = new Map<string, TimetableSlot>();
  const roomBusy = new Map<string, TimetableSlot>();

  for (const slot of slots) {
    const tKey = `${slot.day}::${slot.period}::${slot.teacherId}`;
    const rKey = `${slot.day}::${slot.period}::${slot.roomId}`;

    if (teacherBusy.has(tKey)) {
      conflicts.push(
        `Teacher ${slot.teacherId} double-booked on ${slot.day} Period ${slot.period} (${teacherBusy.get(tKey)!.classId} & ${slot.classId}).`
      );
    } else {
      teacherBusy.set(tKey, slot);
    }

    if (slot.roomId && roomBusy.has(rKey)) {
      conflicts.push(
        `Room ${slot.roomId} double-booked on ${slot.day} Period ${slot.period}.`
      );
    } else if (slot.roomId) {
      roomBusy.set(rKey, slot);
    }
  }

  return conflicts;
}

export interface StudentSessionEnrolment {
  studentId: string;
  sessionId: string;
  classId: string;
  section: string;
  status: 'Active' | 'Promoted' | 'Withdrawn';
}

export function promoteStudentSession(
  current: StudentSessionEnrolment,
  nextSessionId: string,
  nextClassId: string,
  nextSection: string
): { archivedPrevious: StudentSessionEnrolment; nextEnrolment: StudentSessionEnrolment } {
  return {
    archivedPrevious: { ...current, status: 'Promoted' },
    nextEnrolment: {
      studentId: current.studentId,
      sessionId: nextSessionId,
      classId: nextClassId,
      section: nextSection,
      status: 'Active',
    },
  };
}
