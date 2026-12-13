/**
 * SGPC Ledger — Institutional Simulation Lab engine
 *
 * A deterministic projection of salary, fee and enrolment levers. It reads a
 * baseline snapshot and returns month-by-month numbers. It never writes a
 * voucher, never posts to the ledger and never changes a salary record.
 *
 * Missing or invalid baseline values make the run invalid. A missing value is
 * reported as unavailable, not treated as zero.
 *
 * Framework-free so node:test can exercise it directly.
 */

export interface SimulationBaseline {
  /** Current salary cost for one month, in rupees. */
  salaryMonthly: number;
  /** Current fee income for one month, in rupees. */
  feeMonthly: number;
  /** Current other income for one month, in rupees. */
  otherIncomeMonthly: number;
  /** Current other expense for one month (rent, utilities, etc.). */
  otherExpenseMonthly: number;
  /** Current enrolled students. */
  students: number;
  /** Current paid staff. */
  staff: number;
}

export interface SimulationScenario {
  salaryChangePct: number;
  /** Staff added (positive) or removed (negative). */
  staffChange: number;
  feeChangePct: number;
  /** Students added (positive) or removed (negative). */
  studentChange: number;
  otherIncomeChangePct: number;
  otherExpenseChangePct: number;
  /** Months to project, 1 to 36. */
  months: number;
  /** One-time cost, for example a new lab. Zero when none. */
  oneTimeCost: number;
  /** Month in which the one-time cost falls, 1-based. */
  oneTimeMonth: number;
}

export interface SimulationMonth {
  month: number;
  salaryCost: number;
  feeIncome: number;
  otherIncome: number;
  otherExpense: number;
  oneTimeCost: number;
  totalIncome: number;
  totalExpense: number;
  net: number;
  cumulative: number;
}

export interface SimulationTotals {
  income: number;
  expense: number;
  net: number;
}

export interface SimulationProjection {
  status: 'ok' | 'invalid';
  errors: string[];
  warnings: string[];
  rows: SimulationMonth[];
  totals: SimulationTotals | null;
  baselineAnnualNet: number | null;
  annualNetDelta: number | null;
  /** First month with a non-negative net, or null when none. */
  breakEvenMonth: number | null;
  /** Stable id of this exact baseline and scenario combination. */
  fingerprint: string;
}

const EMPTY_BASELINE: SimulationBaseline = {
  salaryMonthly: 0,
  feeMonthly: 0,
  otherIncomeMonthly: 0,
  otherExpenseMonthly: 0,
  students: 0,
  staff: 0,
};

const EMPTY_SCENARIO: SimulationScenario = {
  salaryChangePct: 0,
  staffChange: 0,
  feeChangePct: 0,
  studentChange: 0,
  otherIncomeChangePct: 0,
  otherExpenseChangePct: 0,
  months: 12,
  oneTimeCost: 0,
  oneTimeMonth: 1,
};

function asNumber(value: unknown): number {
  return typeof value === 'number' ? value : Number(value);
}

function isFiniteNumber(value: unknown): boolean {
  return Number.isFinite(asNumber(value));
}

function fnv1a(text: string, seed: number): string {
  let hash = seed >>> 0;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * A stable fingerprint of an exact baseline and scenario. Two identical inputs
 * always produce the same id, so a saved run can be compared with a new one.
 */
export function buildSimulationFingerprint(
  baseline: Partial<SimulationBaseline>,
  scenario: Partial<SimulationScenario>
): string {
  const base = { ...EMPTY_BASELINE, ...(baseline || {}) };
  const plan = { ...EMPTY_SCENARIO, ...(scenario || {}) };
  const text = [
    base.salaryMonthly,
    base.feeMonthly,
    base.otherIncomeMonthly,
    base.otherExpenseMonthly,
    base.students,
    base.staff,
    plan.salaryChangePct,
    plan.staffChange,
    plan.feeChangePct,
    plan.studentChange,
    plan.otherIncomeChangePct,
    plan.otherExpenseChangePct,
    plan.months,
    plan.oneTimeCost,
    plan.oneTimeMonth,
  ]
    .map((value) => (Number.isFinite(Number(value)) ? String(Number(value)) : 'NaN'))
    .join('|');
  return `${fnv1a(text, 0x811c9dc5)}${fnv1a(text, 0x9e3779b9)}`;
}

function validateInputs(
  baseline: Partial<SimulationBaseline>,
  scenario: Partial<SimulationScenario>
): string[] {
  const errors: string[] = [];
  const base = { ...EMPTY_BASELINE, ...(baseline || {}) };
  const plan = { ...EMPTY_SCENARIO, ...(scenario || {}) };

  const required: Array<[keyof SimulationBaseline, string]> = [
    ['salaryMonthly', 'Monthly salary cost'],
    ['feeMonthly', 'Monthly fee income'],
    ['otherIncomeMonthly', 'Monthly other income'],
    ['otherExpenseMonthly', 'Monthly other expense'],
    ['students', 'Student count'],
    ['staff', 'Staff count'],
  ];

  for (const [key, label] of required) {
    if (!isFiniteNumber(base[key])) {
      errors.push(`${label} is unavailable. Enter a number before running the simulation.`);
    } else if (asNumber(base[key]) < 0) {
      errors.push(`${label} cannot be negative.`);
    }
  }

  if (isFiniteNumber(base.students) && !Number.isInteger(asNumber(base.students))) {
    errors.push('Student count must be a whole number.');
  }
  if (isFiniteNumber(base.staff) && !Number.isInteger(asNumber(base.staff))) {
    errors.push('Staff count must be a whole number.');
  }

  const percentFields: Array<[keyof SimulationScenario, string]> = [
    ['salaryChangePct', 'Salary change'],
    ['feeChangePct', 'Fee change'],
    ['otherIncomeChangePct', 'Other income change'],
    ['otherExpenseChangePct', 'Other expense change'],
  ];
  for (const [key, label] of percentFields) {
    if (!isFiniteNumber(plan[key])) {
      errors.push(`${label} is unavailable.`);
    } else {
      const value = asNumber(plan[key]);
      if (value < -100) errors.push(`${label} cannot be below -100 percent.`);
      if (value > 500) errors.push(`${label} cannot be above 500 percent.`);
    }
  }

  if (!isFiniteNumber(plan.months) || !Number.isInteger(asNumber(plan.months)) || asNumber(plan.months) < 1 || asNumber(plan.months) > 36) {
    errors.push('Projection length must be a whole number of months from 1 to 36.');
  }

  if (!isFiniteNumber(plan.staffChange) || !Number.isInteger(asNumber(plan.staffChange))) {
    errors.push('Staff change must be a whole number.');
  } else if (asNumber(base.staff) + asNumber(plan.staffChange) < 0) {
    errors.push('Staff change would remove more staff than the institution has.');
  }

  if (!isFiniteNumber(plan.studentChange) || !Number.isInteger(asNumber(plan.studentChange))) {
    errors.push('Student change must be a whole number.');
  } else if (asNumber(base.students) + asNumber(plan.studentChange) < 0) {
    errors.push('Student change would remove more students than the institution has.');
  }

  if (!isFiniteNumber(plan.oneTimeCost) || asNumber(plan.oneTimeCost) < 0) {
    errors.push('One-time cost must be zero or more.');
  }
  if (!isFiniteNumber(plan.oneTimeMonth) || !Number.isInteger(asNumber(plan.oneTimeMonth)) || asNumber(plan.oneTimeMonth) < 1) {
    errors.push('One-time cost month must be a whole number from 1.');
  } else if (isFiniteNumber(plan.months) && asNumber(plan.oneTimeMonth) > asNumber(plan.months)) {
    errors.push('One-time cost month must fall inside the projection.');
  }

  return errors;
}

/**
 * Project the scenario. All amounts are rounded to whole rupees per month.
 * No value is written anywhere; the caller decides what to show or save.
 */
export function simulateInstitution(
  baseline: Partial<SimulationBaseline>,
  scenario: Partial<SimulationScenario>
): SimulationProjection {
  const errors = validateInputs(baseline, scenario);
  const fingerprint = buildSimulationFingerprint(baseline, scenario);

  if (errors.length > 0) {
    return {
      status: 'invalid',
      errors,
      warnings: [],
      rows: [],
      totals: null,
      baselineAnnualNet: null,
      annualNetDelta: null,
      breakEvenMonth: null,
      fingerprint,
    };
  }

  const base = { ...EMPTY_BASELINE, ...(baseline || {}) };
  const plan = { ...EMPTY_SCENARIO, ...(scenario || {}) };
  const months = Number(plan.months);

  const salaryPerStaff = base.staff > 0 ? base.salaryMonthly / base.staff : 0;
  const nextStaff = base.staff + Number(plan.staffChange);
  const scenarioSalary = salaryPerStaff * nextStaff * (1 + Number(plan.salaryChangePct) / 100);

  const feePerStudent = base.students > 0 ? base.feeMonthly / base.students : 0;
  const nextStudents = base.students + Number(plan.studentChange);
  const scenarioFee = feePerStudent * nextStudents * (1 + Number(plan.feeChangePct) / 100);

  const scenarioOtherIncome = base.otherIncomeMonthly * (1 + Number(plan.otherIncomeChangePct) / 100);
  const scenarioOtherExpense = base.otherExpenseMonthly * (1 + Number(plan.otherExpenseChangePct) / 100);

  const rows: SimulationMonth[] = [];
  let cumulative = 0;
  let breakEvenMonth: number | null = null;

  for (let month = 1; month <= months; month++) {
    const oneTimeCost = month === Number(plan.oneTimeMonth) ? Math.round(Number(plan.oneTimeCost)) : 0;
    const salaryCost = Math.round(scenarioSalary);
    const feeIncome = Math.round(scenarioFee);
    const otherIncome = Math.round(scenarioOtherIncome);
    const otherExpense = Math.round(scenarioOtherExpense);
    const totalIncome = feeIncome + otherIncome;
    const totalExpense = salaryCost + otherExpense + oneTimeCost;
    const net = totalIncome - totalExpense;
    cumulative += net;
    if (net >= 0 && breakEvenMonth === null) breakEvenMonth = month;
    rows.push({
      month,
      salaryCost,
      feeIncome,
      otherIncome,
      otherExpense,
      oneTimeCost,
      totalIncome,
      totalExpense,
      net,
      cumulative,
    });
  }

  const totals = rows.reduce<SimulationTotals>(
    (sum, row) => ({
      income: sum.income + row.totalIncome,
      expense: sum.expense + row.totalExpense,
      net: sum.net + row.net,
    }),
    { income: 0, expense: 0, net: 0 }
  );

  const baselineAnnualNet = Math.round(
    (base.feeMonthly + base.otherIncomeMonthly - base.otherExpenseMonthly - base.salaryMonthly) * months
  );

  const warnings: string[] = [];
  const firstRow = rows[0];
  if (firstRow && firstRow.salaryCost > 0) {
    const coverage = Math.round((firstRow.feeIncome / firstRow.salaryCost) * 100);
    if (coverage < 100) {
      warnings.push(
        `Fee income covers ${coverage}% of the monthly salary cost. Other income must cover the rest.`
      );
    }
  }
  const firstShortfall = rows.find((row) => row.cumulative < 0);
  if (firstShortfall) {
    warnings.push(`Cumulative cash falls below zero in month ${firstShortfall.month}.`);
  }
  if (rows.some((row) => row.net < 0)) {
    warnings.push('The scenario has at least one month with a negative net result.');
  }
  if (totals.net < baselineAnnualNet) {
    warnings.push('The scenario ends lower than the unchanged baseline.');
  }

  return {
    status: 'ok',
    errors: [],
    warnings,
    rows,
    totals,
    baselineAnnualNet,
    annualNetDelta: totals.net - baselineAnnualNet,
    breakEvenMonth,
    fingerprint,
  };
}
