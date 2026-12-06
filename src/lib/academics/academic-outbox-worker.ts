import type { BiometricRecord, Employee, HolidayData, LeaveRequest, TimetablePeriod, TeacherAvailability, TeacherSubjectMapping } from '@/lib/types';
import { getStaffTimedAttendanceState } from '@/lib/attendance-academic-bridge';
import { solveGlobalReliefPlan, type GlobalReliefPlanResult } from './global-relief-solver';
import {
  buildDatedOccurrencesForDate,
  createDeterministicSubstitutionId,
  createSubstitutionLockId,
  toBranchDateKey,
} from './timetable-pro-engine';
import type {
  AcademicOutboxEvent,
  AcademicOutboxEventType,
  BellSchedulePlan,
  SchoolCalendarConfig,
  StaffTimedAttendanceState,
  SubstitutionOverlayRecord,
  SubstitutionOverlayStatus,
  TimetableOccurrence,
} from './timetable-pro-types';

export function expandDateRangeKeys(startDate: string, endDate?: string, maxDays = 14): string[] {
  const startKey = toBranchDateKey(startDate);
  const endKey = toBranchDateKey(endDate || startDate);
  const start = new Date(`${startKey}T12:00:00Z`);
  const end = new Date(`${endKey}T12:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return [startKey];
  const keys: string[] = [];
  for (let i = 0; i < maxDays; i++) {
    const cur = new Date(start.getTime() + i * 86400000);
    const key = cur.toISOString().slice(0, 10);
    keys.push(key);
    if (key >= endKey) break;
  }
  return keys;
}

export interface LeaveImpactPreview {
  leaveId: string;
  employeeId: string;
  employeeName: string;
  dates: string[];
  totalAffectedPeriods: number;
  proposedCoveredCount: number;
  unresolvedCount: number;
  perDatePlans: Array<{
    date: string;
    plan: GlobalReliefPlanResult;
    proposedOverlays: SubstitutionOverlayRecord[];
  }>;
}

export function buildOverlaysFromSolverPlan({
  branchId,
  dateKey,
  plan,
  targetStatus,
  triggerSource,
  leaveRequestId,
  reason,
}: {
  branchId: string;
  dateKey: string;
  plan: GlobalReliefPlanResult;
  targetStatus: SubstitutionOverlayStatus;
  triggerSource: SubstitutionOverlayRecord['triggerSource'];
  leaveRequestId?: string;
  reason: string;
}): SubstitutionOverlayRecord[] {
  const nowIso = new Date().toISOString();
  return plan.assignments.map((a) => {
    const occ = a.occurrence;
    const id = createDeterministicSubstitutionId(branchId, dateKey, occ.periodId);
    if (a.unresolved || !a.assignedTeacherId) {
      return {
        id,
        occurrenceId: occ.occurrenceId,
        periodId: occ.periodId,
        branchId,
        date: dateKey,
        day: occ.day,
        periodNumber: occ.periodNumber,
        startTime: occ.startTime,
        endTime: occ.endTime,
        startMin: occ.startMin,
        endMin: occ.endMin,
        className: occ.className,
        section: occ.section,
        stage: occ.stage,
        subject: occ.subject,
        roomNumber: occ.roomNumber,
        originalTeacherId: occ.teacherId || '',
        originalTeacherName: occ.teacherName || 'Assigned Faculty',
        status: 'UNRESOLVED',
        triggerSource,
        leaveRequestId,
        reason,
        unresolvedReason: a.unresolvedReason || 'No eligible substitute available',
        exclusionSummary: a.exclusions,
        revision: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    }

    const occupiesLock = ['PROPOSED', 'RESERVED', 'AWAITING_APPROVAL', 'PUBLISHED'].includes(targetStatus);
    return {
      id,
      occurrenceId: occ.occurrenceId,
      periodId: occ.periodId,
      branchId,
      date: dateKey,
      day: occ.day,
      periodNumber: occ.periodNumber,
      startTime: occ.startTime,
      endTime: occ.endTime,
      startMin: occ.startMin,
      endMin: occ.endMin,
      className: occ.className,
      section: occ.section,
      stage: occ.stage,
      subject: occ.subject,
      roomNumber: occ.roomNumber,
      originalTeacherId: occ.teacherId || '',
      originalTeacherName: occ.teacherName || 'Assigned Faculty',
      substituteTeacherId: a.assignedTeacherId,
      substituteTeacherName: a.assignedTeacherName,
      status: targetStatus,
      triggerSource,
      leaveRequestId,
      reason,
      exclusionSummary: a.exclusions,
      revision: 1,
      lockKey: occupiesLock
        ? createSubstitutionLockId(branchId, dateKey, a.assignedTeacherId, `p${occ.periodNumber}`)
        : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  });
}

export function computeLeaveImpactPreview({
  branchId,
  leaveRequest,
  periods,
  existingOverlays,
  employees,
  mappings,
  availabilities,
  biometricRecords = [],
  holidays = null,
  leaveRequests = [],
  bellPlan,
  calendarConfig,
  targetStatus = 'PROPOSED',
}: {
  branchId: string;
  leaveRequest: Pick<LeaveRequest, 'id' | 'employeeId' | 'startDate' | 'endDate' | 'type' | 'reason'> & { employeeName?: string };
  periods: TimetablePeriod[];
  existingOverlays: SubstitutionOverlayRecord[];
  employees: Employee[];
  mappings: TeacherSubjectMapping[];
  availabilities: TeacherAvailability[];
  biometricRecords?: BiometricRecord[];
  holidays?: HolidayData | null;
  leaveRequests?: LeaveRequest[];
  bellPlan?: BellSchedulePlan;
  calendarConfig?: SchoolCalendarConfig;
  targetStatus?: SubstitutionOverlayStatus;
}): LeaveImpactPreview {
  const dates = expandDateRangeKeys(leaveRequest.startDate, leaveRequest.endDate);
  const perDatePlans: LeaveImpactPreview['perDatePlans'] = [];

  for (const dateKey of dates) {
    const dayOccurrences = buildDatedOccurrencesForDate({
      branchId,
      dateKey,
      periods,
      overlays: existingOverlays,
      bellPlan,
      calendarConfig,
    });
    const empRecord = employees.find((e) => e.id === leaveRequest.employeeId);
    const resolvedEmpName = leaveRequest.employeeName || empRecord?.name || '';
    const affected: TimetableOccurrence[] = dayOccurrences.filter(
      (o) =>
        o.teacherId === leaveRequest.employeeId ||
        (resolvedEmpName &&
          o.teacherName?.trim().toLowerCase() === resolvedEmpName.trim().toLowerCase())
    );

    const attendanceByTeacherId = new Map<string, StaffTimedAttendanceState>();
    for (const emp of employees) {
      if (emp.id === leaveRequest.employeeId) {
        attendanceByTeacherId.set(emp.id, {
          employeeId: emp.id,
          date: dateKey,
          effectiveStatus: 'CL',
          isDefinitelyAbsentFullDay: true,
          isPresent: false,
          isPendingCutoff: false,
          isUnknownHealth: false,
          unavailableIntervals: [{ startMin: 0, endMin: 1440, reason: `Leave (${leaveRequest.type})` }],
          reason: `Leave (${leaveRequest.type})`,
        });
      } else {
        attendanceByTeacherId.set(
          emp.id,
          getStaffTimedAttendanceState({
            records: biometricRecords,
            employees,
            employeeId: emp.id,
            date: dateKey,
            holidays,
            leaveRequests,
            cutoffTime: calendarConfig?.reportingCutoffTime || '08:45',
            timeZone: calendarConfig?.timeZone || 'Asia/Kolkata',
          })
        );
      }
    }

    const dayName = dayOccurrences[0]?.day;
    const allDayPeriods = dayName ? periods.filter((p) => p.day === dayName) : [];

    const plan = solveGlobalReliefPlan({
      branchId,
      affectedOccurrences: affected,
      allDayPeriods,
      allWeekPeriods: periods,
      existingOverlays: existingOverlays.filter((ov) => toBranchDateKey(ov.date) === dateKey),
      employees,
      mappings,
      availabilities,
      attendanceByTeacherId,
      bellPlan,
    });

    const proposedOverlays = buildOverlaysFromSolverPlan({
      branchId,
      dateKey,
      plan,
      targetStatus,
      triggerSource: targetStatus === 'PROPOSED' ? 'LEAVE_SUBMITTED' : 'LEAVE_APPROVED',
      leaveRequestId: leaveRequest.id,
      reason: `${leaveRequest.type || 'Leave'}: ${leaveRequest.reason || 'Staff on leave'}`,
    });

    perDatePlans.push({ date: dateKey, plan, proposedOverlays });
  }

  return {
    leaveId: leaveRequest.id,
    employeeId: leaveRequest.employeeId,
    employeeName: leaveRequest.employeeName || employees.find((e) => e.id === leaveRequest.employeeId)?.name || leaveRequest.employeeId,
    dates,
    totalAffectedPeriods: perDatePlans.reduce((s, d) => s + d.plan.totalAffected, 0),
    proposedCoveredCount: perDatePlans.reduce((s, d) => s + d.plan.coveredCount, 0),
    unresolvedCount: perDatePlans.reduce((s, d) => s + d.plan.unresolvedCount, 0),
    perDatePlans,
  };
}

export function createOutboxEventRecord({
  branchId,
  eventType,
  entityId,
  targetDates,
  payload,
}: {
  branchId: string;
  eventType: AcademicOutboxEventType;
  entityId: string;
  targetDates: string[];
  payload: Record<string, any>;
}): AcademicOutboxEvent {
  const nowIso = new Date().toISOString();
  const safeDates = targetDates.map((d) => toBranchDateKey(d));
  return {
    id: `outbox_${branchId}_${eventType}_${entityId}_${Date.now()}`,
    branchId,
    eventType,
    entityId,
    targetDates: safeDates,
    payload,
    status: 'PENDING',
    attempts: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
