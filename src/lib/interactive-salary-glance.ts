import { getDaysInMonth } from 'date-fns';
import type { Employee, LeaveRequest, Salary, SalaryStructure } from '@/lib/types';
import { getEmployeeServiceEndDate } from '@/lib/employee-service-dates';

export interface InteractiveGlanceRow {
  sr: number | string;
  employeeCode: string;
  serviceEndDate: string;
  id: string;
  name: string;
  designation: string;
  structureName: string;
  monthDays: number;
  presentDays: number;
  cl: number;
  ml: number;
  lwp: number;
  hd: number;
  od: number;
  payableDays: number;
  baseBasic: number;
  payableProratedBasic: number;
  earningsByName: Record<string, number>;
  gross: number;
  deductionsByName: Record<string, number>;
  totalDeductions: number;
  netPayable: number;
  status: string;
}

export interface InteractiveGlanceResult {
  rows: InteractiveGlanceRow[];
  earningCols: string[];
  deductionCols: string[];
  totalMonthDays: number;
}

export function isStructureComponentApplied(comp: {
  value?: number;
  isApplicable?: boolean;
  ceilingRules?: Array<{ percentage?: number; ceilingCap?: number }>;
}): boolean {
  if (comp?.isApplicable === false) return false;
  if (Number(comp?.value || 0) > 0) return true;
  if (Array.isArray(comp?.ceilingRules)) {
    return comp.ceilingRules.some((r) => Number(r?.percentage || 0) > 0);
  }
  return false;
}

function numericSrSortValue(srNo: unknown): number {
  const n = Number(srNo);
  if (Number.isFinite(n) && n > 0) return n;
  return Number.MAX_SAFE_INTEGER;
}

export function buildInteractiveSalaryGlanceData(params: {
  employees: Employee[];
  salaries: Salary[];
  salaryStructures: SalaryStructure[];
  biometricData?: any;
  leaveRequests?: LeaveRequest[];
  month: number;
  year: number;
  groupFilter?: string;
  search?: string;
}): InteractiveGlanceResult {
  const {
    employees = [],
    salaries = [],
    salaryStructures = [],
    biometricData,
    leaveRequests = [],
    month,
    year,
    groupFilter = 'all',
    search = '',
  } = params;

  const totalMonthDays = getDaysInMonth(new Date(year, month - 1));
  const structMap = new Map<string, SalaryStructure>();
  (salaryStructures || []).forEach((s) => structMap.set(s.id, s));

  // Index biometric punch dates per employee for the selected month & year
  const realPunchDaysByEmp = new Map<string, Set<string>>();
  const bioRecords: any[] = (biometricData as any)?.data || [];
  const empLookup = new Map<string, string>();
  employees.forEach((e) => {
    empLookup.set(String(e.id), e.id);
    if (e.biometricId) empLookup.set(String(e.biometricId).trim().toLowerCase(), e.id);
    if (e.srNo !== undefined && e.srNo !== null) empLookup.set(String(e.srNo).trim().toLowerCase(), e.id);
    if (e.name) empLookup.set(e.name.trim().toLowerCase(), e.id);
  });

  bioRecords.forEach((rec) => {
    const rawDate = String(rec.date || rec.attendanceDate || rec.punchDate || '').trim();
    if (!rawDate) return;
    const dt = new Date(rawDate);
    if (Number.isNaN(dt.getTime())) return;
    if (dt.getMonth() + 1 !== month || dt.getFullYear() !== year) return;

    const status = String(rec.status || '').trim().toUpperCase();
    const hasPunch = Boolean(
      rec.inTime || rec.outTime || rec.firstIn || rec.lastOut || (rec.punches && rec.punches.length > 0)
    );
    if (!hasPunch && status !== 'P' && status !== 'PRESENT' && status !== 'HD' && status !== 'OD') return;

    const candidateKeys = [rec.employeeId, rec.biometricId, rec.userId, rec.empCode, rec.staffId, rec.name]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean);

    let matchedEmpId: string | undefined;
    for (const k of candidateKeys) {
      matchedEmpId = empLookup.get(k);
      if (matchedEmpId) break;
    }
    if (!matchedEmpId) return;

    const dayKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    if (!realPunchDaysByEmp.has(matchedEmpId)) realPunchDaysByEmp.set(matchedEmpId, new Set());
    realPunchDaysByEmp.get(matchedEmpId)!.add(dayKey);
  });

  const q = search.trim().toLowerCase();

  // Strictly include active employees with an applied salary structure, sorted by staff data srNo
  const eligibleEmployees = employees
    .filter((emp: Employee) => {
      if (String(emp.status || 'Active').toLowerCase() === 'inactive') return false;
      if (groupFilter !== 'all' && emp.groupId !== groupFilter) return false;
      const hasStruct = Boolean(emp.salaryStructureId && structMap.has(emp.salaryStructureId));
      const hasFleetStruct =
        emp.calculationSource === 'Monthly Rent' &&
        (emp.fleet || []).some((v) => Boolean(v.salaryStructureId && structMap.has(v.salaryStructureId)));
      return hasStruct || hasFleetStruct;
    })
    .sort((a, b) => {
      const diff = numericSrSortValue(a.srNo) - numericSrSortValue(b.srNo);
      if (diff !== 0) return diff;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });

  const appliedEarningOrder: string[] = [];
  const appliedEarningSeen = new Set<string>();
  const registerAppliedEarning = (name: string) => {
    const key = name.trim();
    if (!key || appliedEarningSeen.has(key.toLowerCase())) return;
    appliedEarningSeen.add(key.toLowerCase());
    appliedEarningOrder.push(key);
  };

  const appliedDeductionOrder: string[] = [];
  const appliedDeductionSeen = new Set<string>();
  const registerAppliedDeduction = (name: string) => {
    const key = name.trim();
    if (!key || appliedDeductionSeen.has(key.toLowerCase())) return;
    appliedDeductionSeen.add(key.toLowerCase());
    appliedDeductionOrder.push(key);
  };

  const rawRows: InteractiveGlanceRow[] = eligibleEmployees
    .map((emp: Employee, idx: number) => {
      const struct = emp.salaryStructureId ? structMap.get(emp.salaryStructureId) : undefined;
      const structureName =
        struct?.name || (emp.calculationSource === 'Monthly Rent' ? 'Fleet Structure' : 'Applied Structure');

      const existingSalary = salaries.find(
        (s) => s.employeeId === emp.id && Number(s.month) === month && Number(s.year) === year
      );

      let approvedCl = 0;
      let approvedMl = 0;
      let approvedLwp = 0;
      let approvedOd = 0;
      leaveRequests.forEach((lr) => {
        if (lr.employeeId !== emp.id || lr.status !== 'Approved') return;
        const sd = new Date(lr.startDate);
        if (Number.isNaN(sd.getTime())) return;
        if (sd.getMonth() + 1 !== month || sd.getFullYear() !== year) return;
        const days = Number(lr.leaveCount || lr.daysCount || 1);
        if (lr.type === 'CL') approvedCl += days;
        else if (lr.type === 'ML') approvedMl += days;
        else if (lr.type === 'LWP') approvedLwp += days;
        else if (lr.type === 'OD') approvedOd += days;
      });

      const realPunchCount = realPunchDaysByEmp.get(emp.id)?.size || 0;

      const cl = existingSalary ? Number(existingSalary.cl ?? 0) : approvedCl;
      const ml = existingSalary ? Number(existingSalary.ml ?? 0) : approvedMl;
      const lwp = existingSalary ? Number(existingSalary.lwp ?? 0) : approvedLwp;
      const hd = existingSalary ? Number(existingSalary.hd ?? 0) : 0;
      const od = existingSalary ? Number(existingSalary.od ?? 0) : approvedOd;
      const breakDays = existingSalary ? Number(existingSalary.breakDays ?? 0) : 0;

      const payableDays = existingSalary
        ? Math.max(0, Number(existingSalary.payableDays ?? 0))
        : Math.max(0, Math.min(totalMonthDays, realPunchCount + cl + ml + od - hd * 0.5 - lwp - breakDays));

      const presentDays = existingSalary
        ? Math.max(0, Number(existingSalary.payableDays ?? 0) - cl - ml - od)
        : realPunchCount;

      const baseBasic = Number(emp.amount || (emp as any).basicSalary || 0);
      const ratio = totalMonthDays > 0 ? payableDays / totalMonthDays : 0;
      const payableProratedBasic = existingSalary
        ? Math.round(Number(existingSalary.basicSalary ?? baseBasic * ratio))
        : payableDays > 0
          ? Math.round(baseBasic * ratio)
          : 0;

      const earningsByName: Record<string, number> = {};
      const deductionsByName: Record<string, number> = {};

      // Track which component names are actually applied (>0 / explicitly configured) in this employee's structure
      const activeStructEarningNames = new Set<string>(
        (struct?.earnings || []).filter(isStructureComponentApplied).map((e) => String(e.name || '').trim().toLowerCase())
      );
      const activeStructDeductionNames = new Set<string>(
        (struct?.deductions || []).filter(isStructureComponentApplied).map((d) => String(d.name || '').trim().toLowerCase())
      );

      let gross = 0;
      let totalDeductions = 0;
      let netPayable = 0;

      if (existingSalary) {
        (existingSalary.earnings || []).forEach((e) => {
          const name = String(e.name || '').trim();
          if (!name || name.toLowerCase() === 'basic salary') return;
          const val = Math.round(Number(e.value) || 0);
          const isApplicable = (e as any).isApplicable !== false;
          if (val <= 0 && (!isApplicable || !activeStructEarningNames.has(name.toLowerCase()))) return;
          earningsByName[name] = (earningsByName[name] || 0) + val;
          registerAppliedEarning(name);
        });
        (existingSalary.deductions || []).forEach((d) => {
          const name = String(d.name || '').trim();
          if (!name) return;
          const val = Math.round(Number(d.value) || 0);
          const isApplicable = (d as any).isApplicable !== false;
          if (val <= 0 && (!isApplicable || !activeStructDeductionNames.has(name.toLowerCase()))) return;
          deductionsByName[name] = (deductionsByName[name] || 0) + val;
          registerAppliedDeduction(name);
        });
        gross = Math.round(Number(existingSalary.grossSalary) || 0);
        totalDeductions = Math.round(Number(existingSalary.totalDeductions) || 0);
        netPayable = Math.round(Number(existingSalary.netSalary) || 0);
      } else if (struct) {
        let earningsSum = 0;
        (struct.earnings || []).forEach((e) => {
          const name = String(e.name || '').trim();
          if (!name || name.toLowerCase() === 'basic salary') return;
          if (!isStructureComponentApplied(e as any)) return;

          const rawVal =
            e.calculationType === 'Percentage' ? baseBasic * ((Number(e.value) || 0) / 100) : Number(e.value) || 0;
          const val = payableDays <= 0 ? 0 : Math.round(e.isAttendanceBased ? rawVal * ratio : rawVal);
          earningsByName[name] = (earningsByName[name] || 0) + val;
          registerAppliedEarning(name);
          if (!['employer epf', 'employer esi'].includes(name.toLowerCase())) {
            earningsSum += val;
          }
        });

        // Include active staff-level allowances / extra benefits when configured > 0
        (emp.extraBenefits || []).forEach((eb) => {
          const name = String(eb.name || '').trim();
          const rawEb = Number(eb.amount || 0);
          if (!name || rawEb <= 0) return;
          const computedEb = eb.type === 'percentage' ? baseBasic * (rawEb / 100) : rawEb;
          const val = payableDays <= 0 ? 0 : Math.round(computedEb * ratio);
          earningsByName[name] = (earningsByName[name] || 0) + val;
          registerAppliedEarning(name);
          earningsSum += val;
        });

        gross = payableDays <= 0 ? 0 : payableProratedBasic + earningsSum;

        (struct.deductions || []).forEach((d) => {
          const name = String(d.name || '').trim();
          if (!name) return;
          if (!isStructureComponentApplied(d as any)) return;

          const rawVal =
            d.calculationType === 'Percentage'
              ? payableProratedBasic * ((Number(d.value) || 0) / 100)
              : Number(d.value) || 0;
          const val = payableDays <= 0 ? 0 : Math.round(d.isAttendanceBased ? rawVal * ratio : rawVal);
          deductionsByName[name] = (deductionsByName[name] || 0) + val;
          registerAppliedDeduction(name);
          totalDeductions += val;
        });
        netPayable = payableDays <= 0 ? 0 : Math.max(0, gross - totalDeductions);
      }

      const srDisplay =
        emp.srNo !== undefined && emp.srNo !== null && String(emp.srNo).trim() !== ''
          ? emp.srNo
          : idx + 1;

      return {
        sr: srDisplay,
        employeeCode: String(emp.empCode || emp.employeeId || ''),
        serviceEndDate: getEmployeeServiceEndDate(emp),
        id: emp.id,
        name: emp.name,
        designation: emp.designation || '—',
        structureName,
        monthDays: totalMonthDays,
        presentDays,
        cl,
        ml,
        lwp,
        hd,
        od,
        payableDays,
        baseBasic,
        payableProratedBasic,
        earningsByName,
        gross,
        deductionsByName,
        totalDeductions,
        netPayable,
        status: existingSalary?.status || (payableDays > 0 ? 'Calculated' : 'Zero Attendance'),
      };
    })
    .filter((r) => {
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.designation.toLowerCase().includes(q) ||
        r.structureName.toLowerCase().includes(q) ||
        String(r.sr).toLowerCase().includes(q)
      );
    });

  // Only retain columns belonging to filtered visible rows
  const filteredEarningCols = appliedEarningOrder.filter((col) =>
    rawRows.some((r) => col in r.earningsByName)
  );
  const filteredDeductionCols = appliedDeductionOrder.filter((col) =>
    rawRows.some((r) => col in r.deductionsByName)
  );

  return {
    rows: rawRows,
    earningCols: filteredEarningCols,
    deductionCols: filteredDeductionCols,
    totalMonthDays,
  };
}
