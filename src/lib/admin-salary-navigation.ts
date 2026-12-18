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

export function knownTotal(values: number[]) {
  return values.length && values.every(Number.isFinite)
    ? values.reduce((sum, value) => sum + value, 0)
    : null;
}
