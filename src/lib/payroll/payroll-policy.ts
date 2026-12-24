/**
 * SGPC Ledger — Payroll Policy (single source of truth)
 *
 * Pure, framework-free rules shared by the Salary Desk, attendance sheets,
 * the background payroll worker and desktop (Electron reuses the web bundle).
 *
 * Policy decisions adopted for the Salary Desk upgrade:
 * - Payable days are based on the calendar month length, never a fixed 30.
 * - Days before joining / after contract end are exempt from liability: they
 *   reduce the proration base instead of being scored as absence or LWP.
 * - Casual leave is capped by the monthly allowance *and* by the remaining
 *   annual balance (monthly cap within annual balance).
 *
 * No imports from '@/lib/...' are allowed here at runtime so the module can be
 * exercised directly by node:test without a path-alias loader.
 */

export interface EmployeeServiceDates {
  joiningDate?: string | null;
  appointmentDate?: string | null;
  contractStartDate?: string | null;
  contractEndDate?: string | null;
  endOfContractDate?: string | null;
  retirementDate?: string | null;
  serviceCompletionDate?: string | null;
  status?: string | null;
  contractType?: string | null;
}

export interface ServiceWindow {
  year: number;
  month: number;
  monthDays: number;
  firstServiceDay: number;
  lastServiceDay: number;
  serviceDays: number;
  exemptDays: number;
  isPartialMonth: boolean;
}

export interface ClQuotaInput {
  allowedCL?: number | null;
  allowedLeavesPerMonth?: number | null;
  carriedForwardLeaves?: number | null;
  remainingCL?: number | null;
  usedCL?: number | null;
  priorApprovedClInYear?: number | null;
}

export interface ClQuota {
  configured: boolean;
  /** Maximum CL usable in a single month. */
  monthlyCap: number;
  /** Remaining annual CL balance after approved usage. */
  annualRemaining: number;
  /** Authoritative cap: min(monthlyCap, annualRemaining). */
  effectiveCap: number;
  /** CL already consumed in the year that the calculation used. */
  consumedCl: number;
}

export interface PayableDaysInput {
  monthDays: number;
  /** Days of the month inside the service window. Defaults to monthDays. */
  serviceDays?: number;
  /** Unpaid leave days (may already include pre-joining absences). */
  lwp?: number;
  breakDays?: number;
  halfDays?: number;
}

export interface PayableDaysResult {
  monthDays: number;
  serviceDays: number;
  exemptDays: number;
  /** LWP that applies inside the service window. */
  effectiveLwp: number;
  /** LWP consumed by days outside the service window. */
  exemptedLwp: number;
  breakDays: number;
  halfDayDeduction: number;
  payableDays: number;
  /** Denominator to use for proration (service days, never below 1). */
  prorationDays: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface DateParts {
  year: number;
  month: number;
  day: number;
}

/**
 * Parse the date shapes used across the institution: ISO (`YYYY-MM-DD`),
 * slash dates (`YYYY/MM/DD`) and the display format `DD-MM-YYYY`.
 */
export function parsePolicyDate(value: unknown): DateParts | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return { year: value.getUTCFullYear(), month: value.getUTCMonth() + 1, day: value.getUTCDate() };
  }
  const text = String(value).trim();
  if (!text) return null;

  let match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(text);
  if (match) {
    return validateParts(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  match = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(text);
  if (match) {
    return validateParts(Number(match[3]), Number(match[2]), Number(match[1]));
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return { year: parsed.getUTCFullYear(), month: parsed.getUTCMonth() + 1, day: parsed.getUTCDate() };
}

function validateParts(year: number, month: number, day: number): DateParts | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() + 1 !== month || probe.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function compareMonth(parts: DateParts, year: number, month: number): number {
  return (parts.year - year) * 12 + (parts.month - month);
}

/**
 * Resolve the part of `year/month` during which the employee is liable for pay.
 * Joining/appointment/contract start bound the first day, contract end bounds
 * the last day. Missing or out-of-month dates produce a full month.
 */
export function resolveServiceWindow(
  dates: EmployeeServiceDates | null | undefined,
  year: number,
  month: number
): ServiceWindow {
  const monthDays = daysInMonth(year, month);
  const startParts =
    parsePolicyDate(dates?.joiningDate) ||
    parsePolicyDate(dates?.appointmentDate) ||
    parsePolicyDate(dates?.contractStartDate);

  const endCandidates: DateParts[] = [];
  const status = String(dates?.status || '').trim();
  const isActive = !status || status.toLowerCase() === 'active';
  // Contract end dates are authoritative for contractual staff and for anyone
  // already marked non-active. For regular active staff they are often stale
  // historical values, so applying them would wrongly zero a live salary.
  const appliesContractEnd =
    !isActive || /contract|89|temporary|ad-?hoc|part[- ]?time/i.test(String(dates?.contractType || ''));
  if (appliesContractEnd) {
    const contractEnd = parsePolicyDate(dates?.contractEndDate);
    const endOfContract = parsePolicyDate(dates?.endOfContractDate);
    if (contractEnd) endCandidates.push(contractEnd);
    if (endOfContract) endCandidates.push(endOfContract);
  }
  if (!isActive) {
    const serviceCompletion = parsePolicyDate(dates?.serviceCompletionDate);
    const retirement = parsePolicyDate(dates?.retirementDate);
    if (serviceCompletion) endCandidates.push(serviceCompletion);
    if (retirement) endCandidates.push(retirement);
  }
  // The earliest end date is authoritative for payroll liability.
  const endParts = endCandidates
    .filter((value): value is DateParts => Boolean(value))
    .sort((a, b) => Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day))[0] || null;

  let first = 1;
  if (startParts) {
    const relation = compareMonth(startParts, year, month);
    if (relation > 0) first = monthDays + 1;
    else if (relation === 0) first = startParts.day;
  }

  let last = monthDays;
  if (endParts) {
    const relation = compareMonth(endParts, year, month);
    if (relation < 0) last = 0;
    else if (relation === 0) last = endParts.day;
  }

  first = clamp(first, 1, monthDays + 1);
  last = clamp(last, 0, monthDays);
  const serviceDays = Math.max(0, last - first + 1);

  return {
    year,
    month,
    monthDays,
    firstServiceDay: first,
    lastServiceDay: last,
    serviceDays,
    exemptDays: Math.max(0, monthDays - serviceDays),
    isPartialMonth: serviceDays !== monthDays,
  };
}

/**
 * Casual-leave cap = min(monthly allowance, remaining annual balance).
 * `remainingCL` wins when present; otherwise the annual balance is rebuilt from
 * the quota plus carry-forward minus the larger of used CL and prior approved
 * CL for the year.
 */
export function resolveClQuota(input: ClQuotaInput): ClQuota {
  const allowedCl = toNumber(input.allowedCL);
  const monthlyAllowance = toNumber(input.allowedLeavesPerMonth);
  const configured = allowedCl > 0 || monthlyAllowance > 0;
  const monthlyCap = Math.max(0, monthlyAllowance > 0 ? monthlyAllowance : allowedCl);
  const carriedForward = Math.max(0, toNumber(input.carriedForwardLeaves));
  const consumedCl = Math.max(
    0,
    toNumber(input.usedCL),
    toNumber(input.priorApprovedClInYear)
  );

  const explicitRemaining = input.remainingCL;
  const annualRemaining = explicitRemaining !== null && explicitRemaining !== undefined && Number.isFinite(Number(explicitRemaining))
    ? Math.max(0, Number(explicitRemaining))
    : Math.max(0, allowedCl + carriedForward - consumedCl);

  const effectiveCap = configured
    ? Math.max(0, Math.min(monthlyCap, annualRemaining))
    : 0;

  return { configured, monthlyCap, annualRemaining, effectiveCap, consumedCl };
}

/**
 * Compute payable days with joining/contract exemptions applied.
 * Pre-joining absences consume the exempt allowance first, so genuine absences
 * inside the service window are still deducted.
 */
export function computePayableDays(input: PayableDaysInput): PayableDaysResult {
  const monthDays = Math.max(0, Math.floor(toNumber(input.monthDays)));
  const serviceDays = clamp(
    Math.floor(input.serviceDays === undefined ? monthDays : toNumber(input.serviceDays)),
    0,
    monthDays
  );
  const exemptDays = Math.max(0, monthDays - serviceDays);
  const lwp = Math.max(0, toNumber(input.lwp));
  const breakDays = Math.max(0, toNumber(input.breakDays));
  const halfDays = Math.max(0, toNumber(input.halfDays));

  const exemptedLwp = Math.min(lwp, exemptDays);
  const effectiveLwp = Math.max(0, lwp - exemptedLwp);
  const halfDayDeduction = halfDays * 0.5;
  const payableDays = Math.max(
    0,
    Math.min(serviceDays, serviceDays - effectiveLwp - breakDays - halfDayDeduction)
  );

  return {
    monthDays,
    serviceDays,
    exemptDays,
    effectiveLwp,
    exemptedLwp,
    breakDays: Math.min(breakDays, serviceDays),
    halfDayDeduction,
    payableDays,
    prorationDays: Math.max(1, serviceDays),
  };
}

/**
 * Stable JSON stringification with sorted object keys, used for fingerprints.
 */
export function stableStringify(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(',')}}`;
  }
  return 'null';
}

function fnv1a(text: string, seed: number): string {
  let hash = seed >>> 0;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Deterministic 64-bit fingerprint (two FNV-1a passes). */
export function hashPayrollInputs(value: unknown): string {
  const text = stableStringify(value);
  return `${fnv1a(text, 0x811c9dc5)}${fnv1a(text, 0x9e3779b9)}`;
}

export interface CalcInputFingerprintInput {
  employeeId?: string | null;
  month?: number | null;
  year?: number | null;
  amount?: number | null;
  calculationSource?: string | null;
  salaryStructureId?: string | null;
  structure?: unknown;
  totalDays?: number | null;
  cl?: number | null;
  ml?: number | null;
  lwp?: number | null;
  breakDays?: number | null;
  od?: number | null;
  hd?: number | null;
  attendanceSavedAt?: string | null;
  payrollDate?: string | null;
}

/**
 * Fingerprint of every input that can change a payroll amount. Deliberately
 * excludes derived amounts so the worker can prove a draft is unchanged.
 */
export function buildCalcInputFingerprint(input: CalcInputFingerprintInput): string {
  return hashPayrollInputs({
    employeeId: input.employeeId || '',
    month: toNumber(input.month),
    year: toNumber(input.year),
    amount: toNumber(input.amount),
    calculationSource: input.calculationSource || '',
    salaryStructureId: input.salaryStructureId || '',
    structure: input.structure ?? null,
    totalDays: toNumber(input.totalDays),
    cl: toNumber(input.cl),
    ml: toNumber(input.ml),
    lwp: toNumber(input.lwp),
    breakDays: toNumber(input.breakDays),
    od: toNumber(input.od),
    hd: toNumber(input.hd),
    attendanceSavedAt: input.attendanceSavedAt || '',
    payrollDate: input.payrollDate || '',
  });
}

export interface RecalculationDecision {
  recalculate: boolean;
  reason: 'protected' | 'missing-fingerprint' | 'inputs-changed' | 'unchanged';
}

/**
 * Approved/disbursed payroll is never silently recalculated. Only drafts with a
 * missing or changed fingerprint are eligible.
 */
export function shouldRecalculatePayroll(
  salary: { status?: string | null; calcInputFingerprint?: string | null; attendanceSavedAt?: string | null },
  next: { fingerprint: string; attendanceSavedAt?: string | null }
): RecalculationDecision {
  if (String(salary.status || '').toLowerCase() !== 'draft') {
    return { recalculate: false, reason: 'protected' };
  }
  if (!salary.calcInputFingerprint) {
    return { recalculate: true, reason: 'missing-fingerprint' };
  }
  if (salary.calcInputFingerprint !== next.fingerprint) {
    return { recalculate: true, reason: 'inputs-changed' };
  }
  if (
    next.attendanceSavedAt !== undefined &&
    String(salary.attendanceSavedAt || '') !== String(next.attendanceSavedAt || '')
  ) {
    return { recalculate: true, reason: 'inputs-changed' };
  }
  return { recalculate: false, reason: 'unchanged' };
}

/** Day-count helpers shared by payroll screens and tests. */
export function serviceDaysInMonth(year: number, month: number): number {
  return daysInMonth(year, month);
}

export function dayStamp(year: number, month: number, day: number): number {
  return Date.UTC(year, month - 1, day) / DAY_MS;
}
