import type { Employee, TimetablePeriod, TeacherAvailability, TeacherSubjectMapping } from '@/lib/types';
import {
  intervalsOverlap,
  isTeacherEligibleForSlot,
  matchesEmployeeIdentity,
  resolveSlotInterval,
} from './timetable-pro-engine';
import type {
  BellSchedulePlan,
  ExtendedTeacherAvailability,
  ExtendedTeacherSubjectMapping,
  StaffTimedAttendanceState,
  SubstitutionOverlayRecord,
  TimetableOccurrence,
} from './timetable-pro-types';

export interface SolverCandidateOption {
  teacherId: string;
  teacherName: string;
  tier: 'PRIMARY' | 'SECONDARY' | 'APPROVED_SUB_PAIR';
  baseCost: number;
  maxDaily: number;
  maxWeekly: number;
  maxConsecutive: number;
  minPrep: number;
  baseDayPeriods: number;
  baseWeekPeriods: number;
  busyIntervals: Array<{ startMin: number; endMin: number; periodNumber: number }>;
  totalTeachablePeriodsInDay: number;
}

export interface SolverExclusionReason {
  teacherId: string;
  teacherName: string;
  code: string;
  reason: string;
}

export interface SolverSlotAssignment {
  occurrence: TimetableOccurrence;
  assignedTeacherId?: string;
  assignedTeacherName?: string;
  tier?: 'PRIMARY' | 'SECONDARY' | 'APPROVED_SUB_PAIR';
  cost?: number;
  unresolved: boolean;
  unresolvedReason?: string;
  exclusions: SolverExclusionReason[];
}

export interface GlobalReliefPlanResult {
  assignments: SolverSlotAssignment[];
  totalAffected: number;
  coveredCount: number;
  unresolvedCount: number;
  totalCost: number;
  durationMs: number;
}

function wouldExceedConsecutiveLimit(
  sortedBusyPeriods: number[],
  candidatePeriod: number,
  maxConsecutive: number
): boolean {
  if (!maxConsecutive || maxConsecutive <= 0) return false;
  const set = new Set([...sortedBusyPeriods, candidatePeriod]);
  const arr = Array.from(set).sort((a, b) => a - b);
  let run = 1;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] === arr[i - 1] + 1) {
      run++;
      if (run > maxConsecutive) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

/**
 * Global constrained matching solver (MRV + forward checking + bounded branch-and-bound).
 * Jointly solves all affected occurrences on a branch+date so scarce multi-subject teachers
 * are preserved for slots that have fewer alternatives.
 */
export function solveGlobalReliefPlan({
  branchId,
  affectedOccurrences,
  allDayPeriods,
  allWeekPeriods,
  existingOverlays = [],
  employees,
  mappings,
  availabilities,
  attendanceByTeacherId,
  bellPlan,
  timeLimitMs = 1200,
}: {
  branchId: string;
  affectedOccurrences: TimetableOccurrence[];
  allDayPeriods: TimetablePeriod[];
  allWeekPeriods: TimetablePeriod[];
  existingOverlays?: SubstitutionOverlayRecord[];
  employees: Employee[];
  mappings: Array<TeacherSubjectMapping | ExtendedTeacherSubjectMapping>;
  availabilities: Array<TeacherAvailability | ExtendedTeacherAvailability>;
  attendanceByTeacherId: Map<string, StaffTimedAttendanceState>;
  bellPlan?: BellSchedulePlan;
  timeLimitMs?: number;
}): GlobalReliefPlanResult {
  const startedAt = Date.now();
  if (affectedOccurrences.length === 0) {
    return {
      assignments: [],
      totalAffected: 0,
      coveredCount: 0,
      unresolvedCount: 0,
      totalCost: 0,
      durationMs: 0,
    };
  }

  const branchEmployees = (employees || []).filter((e) => {
    if (e.branchId && String(e.branchId).trim() !== branchId) return false;
    if (e.status === 'Terminated' || e.status === 'Resigned') return false;
    return e.facultyType === 'Teaching' || !e.facultyType;
  });

  const teachableSlotsCount = Math.max(
    bellPlan?.slots?.filter((s) => s.isTeachable).length || 8,
    affectedOccurrences.reduce((m, o) => Math.max(m, o.periodNumber), 0)
  );

  // Precompute per-teacher baseline workload & busy intervals for the target date
  const teacherMeta = new Map<
    string,
    {
      emp: Employee;
      name: string;
      mapping?: ExtendedTeacherSubjectMapping;
      avail?: ExtendedTeacherAvailability;
      att?: StaffTimedAttendanceState;
      dayBusy: Array<{ startMin: number; endMin: number; periodNumber: number }>;
      weekCount: number;
      maxDaily: number;
      maxWeekly: number;
      maxConsecutive: number;
      minPrep: number;
    }
  >();

  for (const emp of branchEmployees) {
    const name = emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.id;
    const mapping = mappings.find(
      (m) =>
        String(m.branchId || branchId).trim() === branchId &&
        matchesEmployeeIdentity({ teacherId: m.teacherId, teacherName: m.teacherName }, emp)
    ) as ExtendedTeacherSubjectMapping | undefined;
    const avail = availabilities.find(
      (a) =>
        String(a.branchId || branchId).trim() === branchId &&
        matchesEmployeeIdentity({ teacherId: a.teacherId, teacherName: a.teacherName }, emp)
    ) as ExtendedTeacherAvailability | undefined;
    const att = attendanceByTeacherId.get(emp.id);

    const dayBusy: Array<{ startMin: number; endMin: number; periodNumber: number }> = [];
    for (const p of allDayPeriods) {
      if (String(p.branchId || branchId).trim() !== branchId) continue;
      if (!matchesEmployeeIdentity({ teacherId: p.teacherId, teacherName: p.teacherName }, emp)) continue;
      const iv = resolveSlotInterval(p, bellPlan);
      dayBusy.push({ startMin: iv.startMin, endMin: iv.endMin, periodNumber: p.periodNumber });
    }
    for (const ov of existingOverlays) {
      if (String(ov.branchId || branchId).trim() !== branchId) continue;
      if (ov.status === 'CANCELLED' || ov.status === 'SUPERSEDED') continue;
      if (ov.substituteTeacherId !== emp.id) continue;
      dayBusy.push({ startMin: ov.startMin, endMin: ov.endMin, periodNumber: ov.periodNumber });
    }

    const weekCount = allWeekPeriods.filter(
      (p) =>
        String(p.branchId || branchId).trim() === branchId &&
        matchesEmployeeIdentity({ teacherId: p.teacherId, teacherName: p.teacherName }, emp)
    ).length;

    teacherMeta.set(emp.id, {
      emp,
      name,
      mapping,
      avail,
      att,
      dayBusy,
      weekCount,
      maxDaily: avail?.maxDailyPeriods ?? mapping?.maxPeriodsPerDay ?? 6,
      maxWeekly: avail?.maxWeeklyPeriods ?? mapping?.maxPeriodsPerWeek ?? 30,
      maxConsecutive: avail?.maxConsecutivePeriods ?? mapping?.maxConsecutivePeriods ?? 4,
      minPrep: avail?.minPrepPeriodsPerDay ?? mapping?.minPrepPeriodsPerDay ?? 0,
    });
  }

  // Build candidate domain & exclusion explanations for every affected occurrence
  const slotDomains: Array<{
    occ: TimetableOccurrence;
    candidates: SolverCandidateOption[];
    exclusions: SolverExclusionReason[];
  }> = affectedOccurrences.map((occ) => {
    const candidates: SolverCandidateOption[] = [];
    const exclusions: SolverExclusionReason[] = [];

    for (const [teacherId, meta] of teacherMeta.entries()) {
      if (occ.teacherId && occ.teacherId === teacherId) continue;

      if (meta.att && (meta.att.isDefinitelyAbsentFullDay || meta.att.isUnknownHealth)) {
        exclusions.push({
          teacherId,
          teacherName: meta.name,
          code: meta.att.isUnknownHealth ? 'ATTENDANCE_UNKNOWN' : 'ABSENT_OR_LEAVE',
          reason: meta.att.reason,
        });
        continue;
      }

      if (meta.att?.unavailableIntervals?.some((u) => intervalsOverlap(occ.startMin, occ.endMin, u.startMin, u.endMin))) {
        exclusions.push({
          teacherId,
          teacherName: meta.name,
          code: 'PARTIAL_DAY_UNAVAILABLE',
          reason: meta.att.reason,
        });
        continue;
      }

      const elig = isTeacherEligibleForSlot({
        mapping: meta.mapping,
        subject: occ.subject,
        className: occ.className,
        stage: occ.stage,
        mode: 'substitution',
      });
      if (!elig.eligible || elig.tier === 'NONE') {
        exclusions.push({
          teacherId,
          teacherName: meta.name,
          code: elig.code,
          reason: elig.reason,
        });
        continue;
      }

      if (meta.avail) {
        if (meta.avail.availableDays && !meta.avail.availableDays.includes(occ.day)) {
          exclusions.push({
            teacherId,
            teacherName: meta.name,
            code: 'DAY_UNAVAILABLE',
            reason: `Unavailable on ${occ.day}`,
          });
          continue;
        }
        const unavail = meta.avail.unavailablePeriods?.[occ.day] || [];
        const pState = meta.avail.periodStates?.[occ.day]?.[occ.periodNumber];
        if (
          unavail.includes(occ.periodNumber) ||
          pState === 'BLOCKED' ||
          pState === 'PROTECTED' ||
          pState === 'RELIEF_RESERVED'
        ) {
          exclusions.push({
            teacherId,
            teacherName: meta.name,
            code: 'AVAILABILITY_BLOCKED',
            reason: `Period ${occ.periodNumber} is marked ${pState || 'unavailable'}`,
          });
          continue;
        }
      }

      if (meta.dayBusy.some((b) => intervalsOverlap(occ.startMin, occ.endMin, b.startMin, b.endMin))) {
        exclusions.push({
          teacherId,
          teacherName: meta.name,
          code: 'BUSY_IN_PERIOD',
          reason: `Already scheduled or covering at ${occ.startTime}-${occ.endTime}`,
        });
        continue;
      }

      if (meta.dayBusy.length >= meta.maxDaily) {
        exclusions.push({
          teacherId,
          teacherName: meta.name,
          code: 'DAILY_CAP_REACHED',
          reason: `Daily limit ${meta.dayBusy.length}/${meta.maxDaily} reached`,
        });
        continue;
      }

      if (meta.weekCount >= meta.maxWeekly) {
        exclusions.push({
          teacherId,
          teacherName: meta.name,
          code: 'WEEKLY_CAP_REACHED',
          reason: `Weekly limit ${meta.weekCount}/${meta.maxWeekly} reached`,
        });
        continue;
      }

      if (
        meta.minPrep > 0 &&
        teachableSlotsCount - (meta.dayBusy.length + 1) < meta.minPrep
      ) {
        exclusions.push({
          teacherId,
          teacherName: meta.name,
          code: 'PREP_PROTECTED',
          reason: `Minimum ${meta.minPrep} prep period(s) protected`,
        });
        continue;
      }

      if (
        wouldExceedConsecutiveLimit(
          meta.dayBusy.map((b) => b.periodNumber),
          occ.periodNumber,
          meta.maxConsecutive
        )
      ) {
        exclusions.push({
          teacherId,
          teacherName: meta.name,
          code: 'CONSECUTIVE_LIMIT',
          reason: `Would exceed ${meta.maxConsecutive} consecutive teaching periods`,
        });
        continue;
      }

      const tierCost = elig.tier === 'PRIMARY' ? 0 : elig.tier === 'SECONDARY' ? 15 : 30;
      const prefBonus = meta.avail?.periodStates?.[occ.day]?.[occ.periodNumber] === 'RELIEF_AVAILABLE' ? -3 : 0;
      const baseCost = tierCost + meta.dayBusy.length * 4 + prefBonus;

      candidates.push({
        teacherId,
        teacherName: meta.name,
        tier: elig.tier,
        baseCost,
        maxDaily: meta.maxDaily,
        maxWeekly: meta.maxWeekly,
        maxConsecutive: meta.maxConsecutive,
        minPrep: meta.minPrep,
        baseDayPeriods: meta.dayBusy.length,
        baseWeekPeriods: meta.weekCount,
        busyIntervals: meta.dayBusy,
        totalTeachablePeriodsInDay: teachableSlotsCount,
      });
    }

    candidates.sort((a, b) => a.baseCost - b.baseCost || a.teacherName.localeCompare(b.teacherName));
    return { occ, candidates, exclusions };
  });

  // Order slots by Minimum Remaining Values (MRV: fewest candidates first)
  const order = slotDomains
    .map((_, idx) => idx)
    .sort(
      (a, b) =>
        slotDomains[a].candidates.length - slotDomains[b].candidates.length ||
        slotDomains[a].occ.startMin - slotDomains[b].occ.startMin
    );

  let bestUnresolved = Infinity;
  let bestCost = Infinity;
  let bestAssignment = new Array<SolverCandidateOption | null>(slotDomains.length).fill(null);

  const currentAssignment = new Array<SolverCandidateOption | null>(slotDomains.length).fill(null);
  const addedSlotsByTeacher = new Map<string, Array<{ startMin: number; endMin: number; periodNumber: number }>>();

  function canAssignDynamic(cand: SolverCandidateOption, occ: TimetableOccurrence): boolean {
    const added = addedSlotsByTeacher.get(cand.teacherId) || [];
    if (cand.baseDayPeriods + added.length >= cand.maxDaily) return false;
    if (cand.baseWeekPeriods + added.length >= cand.maxWeekly) return false;
    if (
      cand.minPrep > 0 &&
      cand.totalTeachablePeriodsInDay - (cand.baseDayPeriods + added.length + 1) < cand.minPrep
    ) {
      return false;
    }
    for (const s of added) {
      if (intervalsOverlap(occ.startMin, occ.endMin, s.startMin, s.endMin)) return false;
    }
    const allPeriods = [
      ...cand.busyIntervals.map((b) => b.periodNumber),
      ...added.map((a) => a.periodNumber),
    ];
    if (wouldExceedConsecutiveLimit(allPeriods, occ.periodNumber, cand.maxConsecutive)) return false;
    return true;
  }

  function search(pos: number, unresolvedSoFar: number, costSoFar: number): void {
    if (Date.now() - startedAt > timeLimitMs) return;
    if (unresolvedSoFar > bestUnresolved) return;
    if (unresolvedSoFar === bestUnresolved && costSoFar >= bestCost) return;

    if (pos === order.length) {
      bestUnresolved = unresolvedSoFar;
      bestCost = costSoFar;
      bestAssignment = [...currentAssignment];
      return;
    }

    const slotIdx = order[pos];
    const { occ, candidates } = slotDomains[slotIdx];

    let triedAny = false;
    for (const cand of candidates) {
      if (!canAssignDynamic(cand, occ)) continue;
      triedAny = true;
      const list = addedSlotsByTeacher.get(cand.teacherId) || [];
      const dynamicCost = cand.baseCost + list.length * 6;
      list.push({ startMin: occ.startMin, endMin: occ.endMin, periodNumber: occ.periodNumber });
      addedSlotsByTeacher.set(cand.teacherId, list);
      currentAssignment[slotIdx] = cand;

      search(pos + 1, unresolvedSoFar, costSoFar + dynamicCost);

      currentAssignment[slotIdx] = null;
      list.pop();
    }

    // Branch where slot remains unresolved (only explore if no candidate worked or to allow downstream feasibility)
    if (!triedAny || unresolvedSoFar + 1 <= bestUnresolved) {
      currentAssignment[slotIdx] = null;
      search(pos + 1, unresolvedSoFar + 1, costSoFar);
    }
  }

  search(0, 0, 0);

  const assignments: SolverSlotAssignment[] = slotDomains.map((dom, idx) => {
    const picked = bestAssignment[idx];
    if (!picked) {
      const reason =
        dom.candidates.length === 0
          ? `No eligible free teacher for ${dom.occ.subject} (${dom.occ.className})`
          : 'All eligible teachers consumed by higher-priority constrained slots';
      return {
        occurrence: dom.occ,
        unresolved: true,
        unresolvedReason: reason,
        exclusions: dom.exclusions.slice(0, 12),
      };
    }
    return {
      occurrence: dom.occ,
      assignedTeacherId: picked.teacherId,
      assignedTeacherName: picked.teacherName,
      tier: picked.tier,
      cost: picked.baseCost,
      unresolved: false,
      exclusions: dom.exclusions.slice(0, 12),
    };
  });

  return {
    assignments,
    totalAffected: assignments.length,
    coveredCount: assignments.filter((a) => !a.unresolved).length,
    unresolvedCount: assignments.filter((a) => a.unresolved).length,
    totalCost: Number.isFinite(bestCost) ? bestCost : 0,
    durationMs: Date.now() - startedAt,
  };
}
