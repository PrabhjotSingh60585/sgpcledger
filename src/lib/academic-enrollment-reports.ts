/**
 * Pure calculation engine for Academics → Reports:
 * - Admission & Enrollment
 * - Boys & Girls Strength (active vs inactive separated strictly)
 * - Category & Demographic breakdown
 * - Class Capacity & Retention summary
 *
 * Designed so on-screen tables and Excel/CSV/Print exports use identical numbers.
 */

export type NormalizedGender = 'boys' | 'girls' | 'unspecified';
export type StudentStatusScope = 'active' | 'all' | 'inactive';

export interface AcademicReportStudent {
  id?: string;
  name?: string;
  fullName?: string;
  admissionNo?: string;
  branchId?: string;
  className?: string;
  class?: string;
  section?: string;
  gender?: string;
  sex?: string;
  status?: string;
  socialCategory?: string;
  category?: string;
  religion?: string;
  admissionDate?: unknown;
  createdAt?: unknown;
  tcDate?: unknown;
  withdrawalDate?: unknown;
  concession?: unknown;
  scholarship?: unknown;
}

export interface BoysGirlsRow {
  key: string;
  className: string;
  section: string;
  boys: number;
  girls: number;
  unspecified: number;
  total: number;
  girlsPercent: number;
  inactiveBoys: number;
  inactiveGirls: number;
  inactiveTotal: number;
}

export interface BoysGirlsReportResult {
  rows: BoysGirlsRow[];
  totals: {
    boys: number;
    girls: number;
    unspecified: number;
    total: number;
    girlsPercent: number;
    inactiveBoys: number;
    inactiveGirls: number;
    inactiveTotal: number;
  };
}

export interface AdmissionMonthRow {
  monthKey: string; // YYYY-MM
  label: string;
  admissions: number;
  boys: number;
  girls: number;
  withdrawals: number;
  netGrowth: number;
}

export interface AdmissionEnrollmentResult {
  totalRecords: number;
  activeCount: number;
  inactiveCount: number;
  newAdmissionsCount: number;
  withdrawalsCount: number;
  netGrowth: number;
  monthly: AdmissionMonthRow[];
  classWise: Array<{
    className: string;
    active: number;
    inactive: number;
    total: number;
    boys: number;
    girls: number;
  }>;
}

export interface CategoryStrengthRow {
  className: string;
  general: number;
  sc: number;
  st: number;
  obc: number;
  ews: number;
  other: number;
  total: number;
  concessionCount: number;
}

export function normalizeStudentGender(raw?: unknown): NormalizedGender {
  const g = String(raw ?? '').trim().toLowerCase();
  if (g === 'male' || g === 'm' || g === 'boy' || g === 'boys') return 'boys';
  if (g === 'female' || g === 'f' || g === 'girl' || g === 'girls') return 'girls';
  return 'unspecified';
}

export function isStudentActive(student: AcademicReportStudent): boolean {
  if (student.tcDate || student.withdrawalDate) return false;
  const st = String(student.status ?? 'active').trim().toLowerCase();
  if (!st) return true;
  if (['inactive', 'withdrawn', 'left', 'tc', 'tc_issued', 'dropout', 'alumni', 'passed_out', 'deleted', 'suspended'].includes(st)) {
    return false;
  }
  return true;
}

export function parseReportDate(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as { toDate?: () => Date; seconds?: number };
    if (typeof obj.toDate === 'function') {
      const d = obj.toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (typeof obj.seconds === 'number') {
      const d = new Date(obj.seconds * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) {
      const [, dd, mm, yyyy] = dmy;
      const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
      return Number.isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof raw === 'number') {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function getStudentClass(student: AcademicReportStudent): string {
  return String(student.className || student.class || 'Unassigned').trim() || 'Unassigned';
}

function getStudentSection(student: AcademicReportStudent): string {
  return String(student.section || '—').trim() || '—';
}

export function filterStudentsForReport(
  students: AcademicReportStudent[],
  opts: {
    branchId?: string;
    className?: string;
    section?: string;
    statusScope?: StudentStatusScope;
  } = {}
): AcademicReportStudent[] {
  const { branchId = 'ALL', className = 'ALL', section = 'ALL', statusScope = 'active' } = opts;
  return (students || []).filter((s) => {
    if (branchId && branchId !== 'ALL' && s.branchId && s.branchId !== branchId) return false;
    if (className && className !== 'ALL' && getStudentClass(s).toLowerCase() !== className.toLowerCase()) return false;
    if (section && section !== 'ALL' && getStudentSection(s).toLowerCase() !== section.toLowerCase()) return false;
    const active = isStudentActive(s);
    if (statusScope === 'active' && !active) return false;
    if (statusScope === 'inactive' && active) return false;
    return true;
  });
}

/**
 * Class & Section-wise Boys & Girls strength.
 * Always reports active and inactive totals separately so figures are never conflated.
 */
export function buildBoysGirlsStrengthReport(
  students: AcademicReportStudent[],
  opts: { branchId?: string; className?: string; section?: string } = {}
): BoysGirlsReportResult {
  const scoped = filterStudentsForReport(students, {
    branchId: opts.branchId,
    className: opts.className,
    section: opts.section,
    statusScope: 'all',
  });

  const map = new Map<string, BoysGirlsRow>();
  for (const s of scoped) {
    const cls = getStudentClass(s);
    const sec = getStudentSection(s);
    const key = `${cls}__${sec}`;
    const existing = map.get(key) || {
      key,
      className: cls,
      section: sec,
      boys: 0,
      girls: 0,
      unspecified: 0,
      total: 0,
      girlsPercent: 0,
      inactiveBoys: 0,
      inactiveGirls: 0,
      inactiveTotal: 0,
    };

    const gender = normalizeStudentGender(s.gender ?? s.sex);
    if (isStudentActive(s)) {
      if (gender === 'boys') existing.boys += 1;
      else if (gender === 'girls') existing.girls += 1;
      else existing.unspecified += 1;
      existing.total += 1;
    } else {
      if (gender === 'boys') existing.inactiveBoys += 1;
      else if (gender === 'girls') existing.inactiveGirls += 1;
      existing.inactiveTotal += 1;
    }
    map.set(key, existing);
  }

  const rows = Array.from(map.values())
    .map((r) => ({
      ...r,
      girlsPercent: r.total > 0 ? Math.round((r.girls / r.total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }) || a.section.localeCompare(b.section));

  const totals = rows.reduce(
    (acc, r) => {
      acc.boys += r.boys;
      acc.girls += r.girls;
      acc.unspecified += r.unspecified;
      acc.total += r.total;
      acc.inactiveBoys += r.inactiveBoys;
      acc.inactiveGirls += r.inactiveGirls;
      acc.inactiveTotal += r.inactiveTotal;
      return acc;
    },
    { boys: 0, girls: 0, unspecified: 0, total: 0, girlsPercent: 0, inactiveBoys: 0, inactiveGirls: 0, inactiveTotal: 0 }
  );
  totals.girlsPercent = totals.total > 0 ? Math.round((totals.girls / totals.total) * 1000) / 10 : 0;

  return { rows, totals };
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function buildAdmissionEnrollmentReport(
  students: AcademicReportStudent[],
  opts: { branchId?: string; className?: string; section?: string } = {}
): AdmissionEnrollmentResult {
  const scoped = filterStudentsForReport(students, {
    branchId: opts.branchId,
    className: opts.className,
    section: opts.section,
    statusScope: 'all',
  });

  const monthlyMap = new Map<string, AdmissionMonthRow>();
  const classMap = new Map<string, { className: string; active: number; inactive: number; total: number; boys: number; girls: number }>();

  let activeCount = 0;
  let inactiveCount = 0;
  let newAdmissionsCount = 0;
  let withdrawalsCount = 0;

  for (const s of scoped) {
    const active = isStudentActive(s);
    const gender = normalizeStudentGender(s.gender ?? s.sex);
    const cls = getStudentClass(s);

    if (active) activeCount += 1;
    else inactiveCount += 1;

    const cRow = classMap.get(cls) || { className: cls, active: 0, inactive: 0, total: 0, boys: 0, girls: 0 };
    cRow.total += 1;
    if (active) {
      cRow.active += 1;
      if (gender === 'boys') cRow.boys += 1;
      else if (gender === 'girls') cRow.girls += 1;
    } else {
      cRow.inactive += 1;
    }
    classMap.set(cls, cRow);

    const admDate = parseReportDate(s.admissionDate ?? s.createdAt);
    if (admDate) {
      newAdmissionsCount += 1;
      const monthKey = `${admDate.getFullYear()}-${String(admDate.getMonth() + 1).padStart(2, '0')}`;
      const mRow = monthlyMap.get(monthKey) || {
        monthKey,
        label: `${MONTH_NAMES[admDate.getMonth()]} ${admDate.getFullYear()}`,
        admissions: 0,
        boys: 0,
        girls: 0,
        withdrawals: 0,
        netGrowth: 0,
      };
      mRow.admissions += 1;
      if (gender === 'boys') mRow.boys += 1;
      else if (gender === 'girls') mRow.girls += 1;
      mRow.netGrowth = mRow.admissions - mRow.withdrawals;
      monthlyMap.set(monthKey, mRow);
    }

    const wdDate = parseReportDate(s.tcDate ?? s.withdrawalDate);
    if (wdDate || !active) {
      withdrawalsCount += 1;
      if (wdDate) {
        const monthKey = `${wdDate.getFullYear()}-${String(wdDate.getMonth() + 1).padStart(2, '0')}`;
        const mRow = monthlyMap.get(monthKey) || {
          monthKey,
          label: `${MONTH_NAMES[wdDate.getMonth()]} ${wdDate.getFullYear()}`,
          admissions: 0,
          boys: 0,
          girls: 0,
          withdrawals: 0,
          netGrowth: 0,
        };
        mRow.withdrawals += 1;
        mRow.netGrowth = mRow.admissions - mRow.withdrawals;
        monthlyMap.set(monthKey, mRow);
      }
    }
  }

  return {
    totalRecords: scoped.length,
    activeCount,
    inactiveCount,
    newAdmissionsCount,
    withdrawalsCount,
    netGrowth: newAdmissionsCount - withdrawalsCount,
    monthly: Array.from(monthlyMap.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey)),
    classWise: Array.from(classMap.values()).sort((a, b) =>
      a.className.localeCompare(b.className, undefined, { numeric: true })
    ),
  };
}

export function buildCategoryStrengthReport(
  students: AcademicReportStudent[],
  opts: { branchId?: string; className?: string; section?: string; statusScope?: StudentStatusScope } = {}
): CategoryStrengthRow[] {
  const scoped = filterStudentsForReport(students, opts);
  const map = new Map<string, CategoryStrengthRow>();

  for (const s of scoped) {
    const cls = getStudentClass(s);
    const row = map.get(cls) || {
      className: cls,
      general: 0,
      sc: 0,
      st: 0,
      obc: 0,
      ews: 0,
      other: 0,
      total: 0,
      concessionCount: 0,
    };
    const cat = String(s.socialCategory ?? s.category ?? '').trim().toLowerCase();
    if (cat === 'general' || cat === 'gen') row.general += 1;
    else if (cat === 'sc') row.sc += 1;
    else if (cat === 'st') row.st += 1;
    else if (cat === 'obc') row.obc += 1;
    else if (cat === 'ews') row.ews += 1;
    else row.other += 1;
    row.total += 1;
    if (s.concession || s.scholarship) row.concessionCount += 1;
    map.set(cls, row);
  }

  return Array.from(map.values()).sort((a, b) =>
    a.className.localeCompare(b.className, undefined, { numeric: true })
  );
}
