const legacyTabs = new Map([
  ['pending-approvals', 'drafts'], ['approvals', 'drafts'], ['returned-rejected', 'drafts'],
  ['attendance-verification', 'audit'], ['salary-structure', 'audit'], ['salary-audit', 'audit'],
  ['attendance', 'audit'], ['attendance-spreadsheet', 'audit'],
  ['salary-verification', 'review'], ['approved-salaries', 'review'], ['lock-management', 'review'],
  ['disbursement-verification', 'disbursement'], ['split', 'disbursement'],
  ['revisions', 'revisions_claims'], ['claims_loans', 'revisions_claims'],
  ['consolidated-reports', 'reports'], ['audit-trail', 'reports'],
]);

export function resolveSalaryTab(raw: string | null, keys: readonly string[]) {
  const target = raw && (legacyTabs.get(raw) ?? raw);
  return target && keys.includes(target) ? target : 'overview';
}

export function inPayrollYear(month: number, year: number, fy: string) {
  if (fy === 'ALL') return true;
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) return false;
  const start = month < 4 ? year - 1 : year;
  return fy === `${start}-${start + 1}`;
}

/**
 * Payroll records exist in two shapes: older records store month (1-12) and
 * year separately, newer records store month as 'YYYY-MM' and omit year.
 * Resolve both shapes to a real calendar month or return null.
 */
export function getPayrollPeriod(salary: { month?: unknown; year?: unknown } | null | undefined) {
  if (!salary) return null;
  const rawMonth = salary.month;
  const rawYear = salary.year;
  let month = NaN;
  let year = NaN;

  if (typeof rawMonth === 'string') {
    const trimmed = rawMonth.trim();
    const ym = /^(\d{4})-(\d{1,2})$/.exec(trimmed);
    if (ym) {
      year = Number(ym[1]);
      month = Number(ym[2]);
    } else {
      month = Number(trimmed);
      year = Number(rawYear);
    }
  } else {
    month = Number(rawMonth);
    year = Number(rawYear);
  }

  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year)) return null;
  return { month, year };
}

export function payrollPeriodKey(salary: { month?: unknown; year?: unknown } | null | undefined) {
  const period = getPayrollPeriod(salary);
  return period ? `${period.year}-${String(period.month).padStart(2, '0')}` : null;
}

export function isSalaryInPayrollYear(salary: { month?: unknown; year?: unknown } | null | undefined, fy: string) {
  if (fy === 'ALL') return true;
  const period = getPayrollPeriod(salary);
  return period ? inPayrollYear(period.month, period.year, fy) : false;
}

export function knownTotal(values: number[]) {
  return values.length && values.every(Number.isFinite)
    ? values.reduce((sum, value) => sum + value, 0)
    : null;
}
