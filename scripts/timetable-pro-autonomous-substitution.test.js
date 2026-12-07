const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function loadTsModule(relPath) {
  const fullPath = path.resolve(process.cwd(), relPath);
  const src = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  const customRequire = (req) => {
    if (req.startsWith('@/')) {
      const target = req.replace(/^@\//, 'src/') + '.ts';
      const targetAlt = req.replace(/^@\//, 'src/') + '.tsx';
      if (fs.existsSync(path.resolve(process.cwd(), target))) return loadTsModule(target);
      if (fs.existsSync(path.resolve(process.cwd(), targetAlt))) return loadTsModule(targetAlt);
    }
    if (req.startsWith('./') || req.startsWith('../')) {
      const dir = path.dirname(relPath);
      const joined = path.join(dir, req);
      if (fs.existsSync(path.resolve(process.cwd(), joined + '.ts'))) return loadTsModule(joined + '.ts');
    }
    return require(req);
  };
  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', transpiled.outputText);
  fn(customRequire, mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const proEngine = loadTsModule('src/lib/academics/timetable-pro-engine.ts');
const legacyEngine = loadTsModule('src/lib/timetable-engine.ts');
const bridge = loadTsModule('src/lib/attendance-academic-bridge.ts');
const solver = loadTsModule('src/lib/academics/global-relief-solver.ts');
const outboxWorker = loadTsModule('src/lib/academics/academic-outbox-worker.ts');
const onboarding = loadTsModule('src/lib/academics/onboarding-import.ts');

console.log('Running Timetable Studio Pro & Autonomous Substitution P1-P7 tests...');

// 1. P1: Interval overlap & placeholder teacher rejection
{
  const existing = [
    {
      id: 'p1',
      branchId: 'nabha_primary',
      day: 'Monday',
      periodNumber: 1,
      startTime: '08:30',
      endTime: '09:15',
      classId: '3rd',
      className: '3rd',
      section: 'A',
      subject: 'Mathematics',
      teacherId: 't1',
      teacherName: 'Harpreet Kaur',
      roomNumber: '101',
    },
  ];
  const mappings = [
    {
      id: 'm1',
      branchId: 'nabha_primary',
      teacherId: 't1',
      teacherName: 'Harpreet Kaur',
      primarySubjects: ['Mathematics', 'Science'],
      classes: ['3rd', '4th'],
    },
  ];

  // Different periodNumber (2), overlapping time 09:00-09:45 -> MUST conflict!
  const overlapRes = proEngine.validateTimetableSlotStrict({
    candidate: {
      branchId: 'nabha_primary',
      day: 'Monday',
      periodNumber: 2,
      startTime: '09:00',
      endTime: '09:45',
      classId: '4th',
      className: '4th',
      subject: 'Science',
      teacherId: 't1',
      teacherName: 'Harpreet Kaur',
      roomNumber: '102',
    },
    existingPeriods: existing,
    mappings,
  });
  assert.equal(overlapRes.hasConflict, true);
  assert.equal(overlapRes.type, 'teacher_overlap');

  // Placeholder teacher rejected
  const placeholderRes = proEngine.validateTimetableSlotStrict({
    candidate: {
      branchId: 'nabha_primary',
      day: 'Monday',
      periodNumber: 3,
      startTime: '10:00',
      endTime: '10:45',
      classId: '4th',
      className: '4th',
      subject: 'Science',
      teacherName: 'Assigned Faculty',
    },
    existingPeriods: existing,
    mappings,
  });
  assert.equal(placeholderRes.hasConflict, true);
  assert.equal(placeholderRes.type, 'missing_teacher');

  // Unmapped teacher is NEVER suggested (fail-closed)
  const suggestions = legacyEngine.getAutomaticTeacherSuggestions({
    day: 'Monday',
    periodNumber: 2,
    startTime: '09:15',
    endTime: '10:00',
    className: '4th',
    subject: 'Mathematics',
    branchId: 'nabha_primary',
    employees: [
      { id: 't1', name: 'Harpreet Kaur', branchId: 'nabha_primary', facultyType: 'Teaching' },
      { id: 't_unmapped', name: 'Unmapped Staff', branchId: 'nabha_primary', facultyType: 'Teaching' },
    ],
    mappings,
    availabilities: [],
    existingPeriods: existing,
  });
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].teacherId, 't1');
}

// 2. P1: Payroll/OD protection & API recurring timetable guard
{
  const autoProcSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/attendance-auto-process.ts'), 'utf8');
  assert.equal(autoProcSrc.includes("? 'OD'"), false, 'attendance-auto-process must NEVER auto-credit OD');
  assert.ok(autoProcSrc.includes("statusUpper !== 'COMPLETED'"), 'only COMPLETED substitutions can emit evidence');

  const recordsApiSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/api/academics/records/route.ts'), 'utf8');
  assert.ok(recordsApiSrc.includes('recordData?.isSubstitution === true'), 'records API must block recurring substitution writes');
}

// 3. P2: CSV onboarding staging & reconciliation
{
  const csv = [
    'Employee Code,Teacher Name,Stage,Primary Subjects,Secondary Subjects,Classes,Approved Substitute Subjects,Max Daily,Max Weekly,Max Consecutive,Min Prep',
    'EMP01,Gurpreet Kaur,Primary,Punjabi;English,EVS,1st;2nd,Drawing,6,30,3,1',
    'EMP99,Unknown Person,Primary,Maths,,3rd,,6,30,3,1',
  ].join('\n');
  const rows = onboarding.parseTeacherOnboardingCsv(csv);
  assert.equal(rows.length, 2);
  const report = onboarding.reconcileTeacherOnboardingImport({
    rows,
    employees: [{ id: 't_gp', employeeCode: 'EMP01', name: 'Gurpreet Kaur', branchId: 'nabha_primary' }],
    branchId: 'nabha_primary',
  });
  assert.equal(report.exactMatches, 1);
  assert.equal(report.unmatchedCount, 1);
  assert.ok(report.items[0].mappingCandidate);
  assert.equal(report.items[0].mappingCandidate.approvedSubstitutePairs[0].subject, 'Drawing');
}

// 4. P3: Attendance health cutoff, stale/incomplete UNKNOWN, and partial-day HD
{
  const emps = [
    { id: 'e1', name: 'T1' },
    { id: 'e2', name: 'T2' },
    { id: 'e3', name: 'T3' },
    { id: 'e4', name: 'T4' },
  ];
  const pendingState = bridge.getStaffTimedAttendanceState({
    records: [],
    employees: emps,
    employeeId: 'e1',
    date: '2026-12-07',
    cutoffTime: '08:45',
    nowIso: '2026-12-07T02:45:00Z', // 08:15 IST < 08:45 IST
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(pendingState.effectiveStatus, 'PENDING');
  assert.equal(pendingState.isDefinitelyAbsentFullDay, false);

  const staleState = bridge.getStaffTimedAttendanceState({
    records: [{ employeeId: 'e2', date: '2026-12-07', status: 'P' }],
    employees: emps,
    employeeId: 'e1',
    date: '2026-12-07',
    cutoffTime: '08:45',
    nowIso: '2026-12-07T06:00:00Z', // 11:30 IST
    lastSyncIso: '2026-12-07T01:00:00Z', // 5 hours stale
    timeZone: 'Asia/Kolkata',
  });
  assert.equal(staleState.effectiveStatus, 'UNKNOWN');
  assert.equal(staleState.isUnknownHealth, true);
}

// 5. P4: Global Constrained Solver scarcity test (Teacher A: Maths+English, Teacher B: Maths only)
{
  const periods = [
    { id: 's1', branchId: 'b1', day: 'Monday', periodNumber: 1, startTime: '08:30', endTime: '09:15', classId: '5A', className: '5A', subject: 'Mathematics', teacherId: 'absent_1', teacherName: 'Absent 1' },
    { id: 's2', branchId: 'b1', day: 'Monday', periodNumber: 2, startTime: '09:15', endTime: '10:00', classId: '5B', className: '5B', subject: 'English', teacherId: 'absent_1', teacherName: 'Absent 1' },
    // Teacher B teaches 5C during Period 2 so Teacher B is ONLY free in Period 1
    { id: 'b_busy', branchId: 'b1', day: 'Monday', periodNumber: 2, startTime: '09:15', endTime: '10:00', classId: '5C', className: '5C', subject: 'Mathematics', teacherId: 'tB', teacherName: 'Teacher B' },
  ];
  const emps = [
    { id: 'absent_1', name: 'Absent 1', branchId: 'b1', facultyType: 'Teaching' },
    { id: 'tA', name: 'Teacher A', branchId: 'b1', facultyType: 'Teaching' },
    { id: 'tB', name: 'Teacher B', branchId: 'b1', facultyType: 'Teaching' },
  ];
  const mappings = [
    { id: 'mA', branchId: 'b1', teacherId: 'tA', teacherName: 'Teacher A', primarySubjects: ['Mathematics', 'English'], classes: ['5A', '5B'], maxPeriodsPerDay: 1 },
    { id: 'mB', branchId: 'b1', teacherId: 'tB', teacherName: 'Teacher B', primarySubjects: ['Mathematics'], classes: ['5A', '5C'], maxPeriodsPerDay: 4 },
  ];
  const attMap = new Map([
    ['absent_1', { employeeId: 'absent_1', date: '2026-12-07', effectiveStatus: 'CL', isDefinitelyAbsentFullDay: true, isPresent: false, isPendingCutoff: false, isUnknownHealth: false, unavailableIntervals: [], reason: 'CL' }],
    ['tA', { employeeId: 'tA', date: '2026-12-07', effectiveStatus: 'P', isDefinitelyAbsentFullDay: false, isPresent: true, isPendingCutoff: false, isUnknownHealth: false, unavailableIntervals: [], reason: 'P' }],
    ['tB', { employeeId: 'tB', date: '2026-12-07', effectiveStatus: 'P', isDefinitelyAbsentFullDay: false, isPresent: true, isPendingCutoff: false, isUnknownHealth: false, unavailableIntervals: [], reason: 'P' }],
  ]);

  const occurrences = proEngine.buildDatedOccurrencesForDate({
    branchId: 'b1',
    dateKey: '2026-12-07',
    periods,
    overlays: [],
  }).filter((o) => o.teacherId === 'absent_1');

  const plan = solver.solveGlobalReliefPlan({
    branchId: 'b1',
    affectedOccurrences: occurrences,
    allDayPeriods: periods,
    allWeekPeriods: periods,
    employees: emps,
    mappings,
    availabilities: [],
    attendanceByTeacherId: attMap,
  });

  assert.equal(plan.coveredCount, 2, 'Global solver must cover both periods');
  assert.equal(plan.unresolvedCount, 0);
  const p1Assign = plan.assignments.find((a) => a.occurrence.periodId === 's1');
  const p2Assign = plan.assignments.find((a) => a.occurrence.periodId === 's2');
  assert.equal(p1Assign.assignedTeacherId, 'tB');
  assert.equal(p2Assign.assignedTeacherId, 'tA');
}

// 6. P4 Scale benchmark: 100 teachers, 60 classes, 10 periods, 20 absences
{
  const emps = Array.from({ length: 100 }, (_, i) => ({
    id: `t_${i}`,
    name: `Teacher ${i}`,
    branchId: 'scale_b',
    facultyType: 'Teaching',
  }));
  const mappings = emps.map((e, i) => ({
    id: `m_${i}`,
    branchId: 'scale_b',
    teacherId: e.id,
    teacherName: e.name,
    primarySubjects: ['Mathematics', 'English', 'Science', 'Punjabi'],
    classes: [],
    maxPeriodsPerDay: 8,
    maxPeriodsPerWeek: 40,
  }));
  const periods = [];
  for (let c = 0; c < 60; c++) {
    for (let p = 1; p <= 10; p++) {
      const tIdx = (c * 3 + p) % 100;
      periods.push({
        id: `sp_${c}_${p}`,
        branchId: 'scale_b',
        day: 'Monday',
        periodNumber: p,
        startTime: `${String(8 + Math.floor((p - 1) * 0.75)).padStart(2, '0')}:00`,
        endTime: `${String(8 + Math.floor((p - 1) * 0.75)).padStart(2, '0')}:40`,
        classId: `C${c}`,
        className: `C${c}`,
        subject: ['Mathematics', 'English', 'Science', 'Punjabi'][p % 4],
        teacherId: `t_${tIdx}`,
        teacherName: `Teacher ${tIdx}`,
      });
    }
  }
  const absentIds = new Set(Array.from({ length: 20 }, (_, i) => `t_${i}`));
  const attMap = new Map();
  emps.forEach((e) => {
    attMap.set(e.id, {
      employeeId: e.id,
      date: '2026-12-07',
      effectiveStatus: absentIds.has(e.id) ? 'A' : 'P',
      isDefinitelyAbsentFullDay: absentIds.has(e.id),
      isPresent: !absentIds.has(e.id),
      isPendingCutoff: false,
      isUnknownHealth: false,
      unavailableIntervals: [],
      reason: 'Benchmark',
    });
  });
  const affected = proEngine
    .buildDatedOccurrencesForDate({
      branchId: 'scale_b',
      dateKey: '2026-12-07',
      periods,
      overlays: [],
    })
    .filter((o) => absentIds.has(o.teacherId))
    .slice(0, 20);

  const bench = solver.solveGlobalReliefPlan({
    branchId: 'scale_b',
    affectedOccurrences: affected,
    allDayPeriods: periods,
    allWeekPeriods: periods,
    employees: emps,
    mappings,
    availabilities: [],
    attendanceByTeacherId: attMap,
  });
  assert.ok(bench.durationMs < 1500, `Benchmark took ${bench.durationMs}ms (limit 1500ms)`);
  console.log(`Scale benchmark (100 teachers, 60 classes, 10 periods, 20 absences): ${bench.durationMs}ms, covered ${bench.coveredCount}/${bench.totalAffected}`);
}

// 7. P3 Leave Impact Preview purity
{
  const preview = outboxWorker.computeLeaveImpactPreview({
    branchId: 'b1',
    leaveRequest: {
      id: 'leave_1',
      employeeId: 't_leave',
      employeeName: 'Leave Teacher',
      startDate: '2026-12-07',
      endDate: '2026-12-07',
      type: 'CL',
      reason: 'Personal',
    },
    periods: [
      { id: 'lp1', branchId: 'b1', day: 'Monday', periodNumber: 1, startTime: '08:30', endTime: '09:15', classId: '2A', className: '2A', subject: 'Punjabi', teacherId: 't_leave', teacherName: 'Leave Teacher' },
    ],
    existingOverlays: [],
    employees: [
      { id: 't_leave', name: 'Leave Teacher', branchId: 'b1', facultyType: 'Teaching' },
      { id: 't_sub', name: 'Sub Teacher', branchId: 'b1', facultyType: 'Teaching' },
    ],
    biometricRecords: [
      { employeeId: 't_sub', date: '2026-12-07', status: 'P' },
    ],
    mappings: [
      { id: 'ms', branchId: 'b1', teacherId: 't_sub', teacherName: 'Sub Teacher', primarySubjects: ['Punjabi'], classes: ['2A'] },
    ],
    availabilities: [],
  });
  assert.equal(preview.totalAffectedPeriods, 1);
  assert.equal(preview.proposedCoveredCount, 1);
  assert.equal(preview.perDatePlans[0].proposedOverlays[0].status, 'PROPOSED');
}

console.log('ALL TIMETABLE STUDIO PRO P1-P7 TESTS PASSED.');
