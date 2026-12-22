import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveTeacherPeriodAvailability,
  analyzeAbsenceImpact,
  rankSubstituteCandidates,
  buildTimetableDailyBriefing,
  allocateSubstitutionsForDay,
} from '../src/lib/timetable-availability-engine.ts';
import { parseLocalAssistantIntent } from '../src/lib/ai/floating-assistant-commands.ts';

test('biometric absence is never auto-treated as approved leave', () => {
  const absent = resolveTeacherPeriodAvailability({
    employeeId: 'EMP-1',
    periodNumber: 1,
    periodStartTime: '08:30',
    periodEndTime: '09:15',
    signal: { employeeId: 'EMP-1', date: '2026-12-21', status: 'absent' },
  });
  assert.equal(absent.condition, 'absent');
  assert.equal(absent.isAvailableForPeriod, false);
  assert.equal(absent.requiresSubstitution, true);
  assert.equal(absent.isApprovedLeave, false);

  const leave = resolveTeacherPeriodAvailability({
    employeeId: 'EMP-1',
    periodNumber: 1,
    periodStartTime: '08:30',
    periodEndTime: '09:15',
    signal: { employeeId: 'EMP-1', date: '2026-12-21', status: 'absent', hasApprovedLeave: true },
  });
  assert.equal(leave.condition, 'leave_approved');
  assert.equal(leave.isApprovedLeave, true);
});

test('late arrival only disrupts overlapping periods, not the entire day', () => {
  const signal = { employeeId: 'EMP-2', date: '2026-12-21', status: 'late', checkInTime: '09:30' };
  const p1 = resolveTeacherPeriodAvailability({
    employeeId: 'EMP-2',
    periodNumber: 1,
    periodStartTime: '08:30',
    periodEndTime: '09:15',
    signal,
  });
  const p3 = resolveTeacherPeriodAvailability({
    employeeId: 'EMP-2',
    periodNumber: 3,
    periodStartTime: '10:00',
    periodEndTime: '10:45',
    signal,
  });
  assert.equal(p1.condition, 'late_arrival');
  assert.equal(p1.requiresSubstitution, true);
  assert.equal(p3.condition, 'present_available');
  assert.equal(p3.isAvailableForPeriod, true);
});

test('matching is strictly by employeeId; missing or pending sync flags substitution review', () => {
  const mismatch = resolveTeacherPeriodAvailability({
    employeeId: 'EMP-10',
    periodNumber: 2,
    signal: { employeeId: 'EMP-99', date: '2026-12-21', status: 'present' },
  });
  assert.equal(mismatch.condition, 'record_missing');
  assert.equal(mismatch.requiresSubstitution, true);

  const pending = resolveTeacherPeriodAvailability({
    employeeId: 'EMP-10',
    periodNumber: 2,
    signal: { employeeId: 'EMP-10', date: '2026-12-21', status: 'pending_sync' },
  });
  assert.equal(pending.condition, 'sync_pending');
  assert.equal(pending.requiresSubstitution, true);
});

test('rankSubstituteCandidates excludes unqualified, busy, and absent teachers and ranks by workload', () => {
  const target = {
    id: 'p-target',
    day: 'Monday',
    periodNumber: 3,
    startTime: '10:00',
    endTime: '10:45',
    className: 'Class 7',
    section: 'A',
    subject: 'Mathematics',
    teacherId: 'EMP-ABS',
    teacherName: 'Teacher Absent',
  };
  const allPeriods = [
    target,
    { id: 'p-busy', day: 'Monday', periodNumber: 3, className: 'Class 8', subject: 'Mathematics', teacherId: 'EMP-BUSY', teacherName: 'Teacher Busy' },
    { id: 'p-b1', day: 'Monday', periodNumber: 1, className: 'Class 6', subject: 'Mathematics', teacherId: 'EMP-B', teacherName: 'Teacher B' },
    { id: 'p-b2', day: 'Monday', periodNumber: 2, className: 'Class 6', subject: 'Mathematics', teacherId: 'EMP-B', teacherName: 'Teacher B' },
    { id: 'p-a1', day: 'Monday', periodNumber: 1, className: 'Class 7', subject: 'Mathematics', teacherId: 'EMP-A', teacherName: 'Teacher A' },
  ];
  const mappings = [
    { teacherId: 'EMP-A', teacherName: 'Teacher A', primarySubjects: ['Mathematics'], maxPeriodsPerDay: 6 },
    { teacherId: 'EMP-B', teacherName: 'Teacher B', primarySubjects: ['Mathematics'], maxPeriodsPerDay: 6 },
    { teacherId: 'EMP-C', teacherName: 'Teacher C', primarySubjects: ['Hindi'], maxPeriodsPerDay: 6 },
    { teacherId: 'EMP-BUSY', teacherName: 'Teacher Busy', primarySubjects: ['Mathematics'], maxPeriodsPerDay: 6 },
  ];
  const signals = [
    { employeeId: 'EMP-ABS', date: '2026-12-21', status: 'absent' },
    { employeeId: 'EMP-A', date: '2026-12-21', status: 'present', checkInTime: '08:15' },
    { employeeId: 'EMP-B', date: '2026-12-21', status: 'present', checkInTime: '08:15' },
    { employeeId: 'EMP-C', date: '2026-12-21', status: 'present', checkInTime: '08:15' },
    { employeeId: 'EMP-BUSY', date: '2026-12-21', status: 'present', checkInTime: '08:15' },
  ];

  const ranked = rankSubstituteCandidates({ targetPeriod: target, allPeriods, mappings, attendanceSignals: signals });
  assert.equal(ranked[0].teacherId, 'EMP-A');
  assert.equal(ranked[0].status, 'recommended');
  assert.equal(ranked[1].teacherId, 'EMP-B');
  const c = ranked.find((r) => r.teacherId === 'EMP-C');
  assert.equal(c.status, 'ineligible');
  const busy = ranked.find((r) => r.teacherId === 'EMP-BUSY');
  assert.equal(busy.status, 'ineligible');

  const briefing = buildTimetableDailyBriefing({ day: 'Monday', periods: allPeriods, attendanceSignals: signals });
  assert.equal(briefing.absentTeachersCount, 1);
  assert.equal(briefing.affectedPeriodsCount, 1);
  assert.equal(briefing.uncoveredPeriodsCount, 1);
});

test('Timetable AI voice commands route to the right Timetable Studio tab', () => {
  assert.equal(parseLocalAssistantIntent('Suggest a substitute for Class 7-A', 'branch')?.route, '/dashboard/timetable?tab=substitution');
  assert.equal(parseLocalAssistantIntent('Show timetable conflicts for tomorrow', 'admin')?.route, '/dashboard/timetable?tab=conflicts');
  assert.equal(parseLocalAssistantIntent('Which teachers have the highest workload?', 'admin')?.route, '/dashboard/timetable?tab=workload');
});

test('allocateSubstitutionsForDay prevents clashes across simultaneous absences and flags sync_pending', () => {
  const periods = [
    { id: 'v1', day: 'Monday', periodNumber: 1, className: 'VII-A', subject: 'Mathematics', teacherId: 'T-ABS-1', teacherName: 'Mr A' },
    { id: 'v2', day: 'Monday', periodNumber: 1, className: 'VIII-A', subject: 'Mathematics', teacherId: 'T-ABS-2', teacherName: 'Mr D' },
    { id: 'v3', day: 'Monday', periodNumber: 2, className: 'VI-A', subject: 'Science', teacherId: 'T-SYNC', teacherName: 'Ms Sync' },
  ];
  const mappings = [
    { teacherId: 'T-ABS-1', teacherName: 'Mr A', primarySubjects: ['Mathematics'], maxPeriodsPerDay: 6 },
    { teacherId: 'T-ABS-2', teacherName: 'Mr D', primarySubjects: ['Mathematics'], maxPeriodsPerDay: 6 },
    { teacherId: 'T-SYNC', teacherName: 'Ms Sync', primarySubjects: ['Science'], maxPeriodsPerDay: 6 },
    { teacherId: 'T-SUB-MATH', teacherName: 'Mr B', primarySubjects: ['Mathematics'], maxPeriodsPerDay: 6 },
    { teacherId: 'T-SUB-GEN', teacherName: 'Ms C', primarySubjects: ['Hindi'], maxPeriodsPerDay: 6 },
  ];
  const signals = [
    { employeeId: 'T-ABS-1', date: '2026-12-22', status: 'absent' },
    { employeeId: 'T-ABS-2', date: '2026-12-22', status: 'absent' },
    { employeeId: 'T-SYNC', date: '2026-12-22', status: 'pending_sync' },
    { employeeId: 'T-SUB-MATH', date: '2026-12-22', status: 'present', checkInTime: '08:15' },
    { employeeId: 'T-SUB-GEN', date: '2026-12-22', status: 'present', checkInTime: '08:15' },
  ];

  const out = allocateSubstitutionsForDay({ date: '2026-12-22', day: 'Monday', periods, mappings, attendanceSignals: signals });
  assert.equal(out.proposedCount, 2);
  assert.equal(out.pendingVerificationCount, 1);
  assert.equal(out.unassignedCount, 0);

  const p1A = out.proposals.find((p) => p.periodId === 'v1');
  const p1B = out.proposals.find((p) => p.periodId === 'v2');
  const pSync = out.proposals.find((p) => p.periodId === 'v3');

  assert.equal(p1A?.substituteTeacherId, 'T-SUB-MATH');
  assert.equal(p1A?.matchTier, 'primary_qualified');
  assert.equal(p1B?.substituteTeacherId, 'T-SUB-GEN');
  assert.equal(p1B?.matchTier, 'general_available');
  assert.match(p1B?.warning || '', /No Mathematics-qualified teacher free/);
  assert.equal(pSync?.allocationStatus, 'pending_verification');
});
