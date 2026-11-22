/**
 * Cash custody policy. Dates are YYYY-MM-DD in the institution/bank's local calendar.
 * Holidays include branch-specific bank closures, not school holidays.
 */
export const CASH_HANDOVER_GRACE_BANK_DAYS = 2;
export const CASH_HANDOVER_FINE_PER_THOUSAND = 10;

const UTC_DAY_MS = 86_400_000;

export function validDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isBankClosure(dateKey: string, holidays: string[] = []): boolean {
  if (!validDateKey(dateKey)) return true;
  if (holidays.includes(dateKey)) return true;
  const date = new Date(dateKey + 'T00:00:00.000Z');
  const weekday = date.getUTCDay();
  if (weekday === 0) return true; // Sunday
  if (weekday === 6) {
    const nthSaturday = Math.ceil(date.getUTCDate() / 7);
    if (nthSaturday === 2 || nthSaturday === 4) return true;
  }
  return false;
}

export function cashHandoverDueDate(
  handoverDate: string,
  holidays: string[] = [],
  graceBankDays = CASH_HANDOVER_GRACE_BANK_DAYS,
): string {
  if (!validDateKey(handoverDate)) throw new Error('Invalid handover date');
  const date = new Date(handoverDate + 'T00:00:00.000Z');
  let counted = 0;
  for (let i = 0; i < 400; i++) {
    date.setTime(date.getTime() + UTC_DAY_MS);
    const key = date.toISOString().slice(0, 10);
    if (!isBankClosure(key, holidays)) counted++;
    if (counted >= graceBankDays) return key;
  }
  throw new Error('No banking days in configured schedule');
}

export function calculateHandoverPosition(
  amount: number,
  allocations: Array<{ amount: number; verifiedDate?: string }>,
  handoverDate: string,
  asOfDate: string,
  holidays: string[] = [],
  waived = false,
) {
  const dueDate = cashHandoverDueDate(handoverDate, holidays);
  const deposited = allocations.reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
  const pending = Math.max(0, Math.round((amount - deposited) * 100) / 100);
  // Once a delayed deposit is bank-verified, preserve the initial assessment.
  const lateDeposits = allocations.filter(a => a.verifiedDate && a.verifiedDate > dueDate)
    .reduce((sum, a) => sum + Number(a.amount || 0), 0);
  const overdueBase = asOfDate > dueDate ? pending + lateDeposits : lateDeposits;
  const penalty = waived ? 0 : Math.ceil(Math.max(0, overdueBase) / 1000) * CASH_HANDOVER_FINE_PER_THOUSAND;
  return {
    dueDate,
    deposited,
    pending,
    overdue: pending > 0 && asOfDate > dueDate,
    penalty,
    waived,
    state: pending <= 0 ? 'DEPOSITED' : asOfDate > dueDate ? 'OVERDUE' : 'IN_CUSTODY',
  };
}

export type CashCustodyStage = {
  round: 1 | 2;
  cashierEmployeeId: string;
  cashierName: string;
  receivingEmployeeId: string;
  receivingName: string;
  occurredAt: string;
  remarks?: string;
};

/**
 * Return the staff member holding the cash when the two-bank-day period expired.
 * Moving cash to a second custodian after the deadline must not erase the
 * responsibility of the original custodian.
 */
export function resolveFineCustodian(
  stages: CashCustodyStage[],
  dueDate: string,
): { employeeId: string; employeeName: string } | null {
  const beforeDue = stages.filter(stage =>
    typeof stage.occurredAt === 'string' && stage.occurredAt.slice(0, 10) <= dueDate
  ).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const last = beforeDue[beforeDue.length - 1] || stages[0];
  return last ? { employeeId: last.receivingEmployeeId, employeeName: last.receivingName } : null;
}
