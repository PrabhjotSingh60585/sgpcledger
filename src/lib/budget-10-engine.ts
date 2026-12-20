/**
 * Budget Management 10.0 — Multi-Billion Financial Core Engine.
 * - Integer-paise summation (zero floating-point drift at ₹10,000+ Cr scale)
 * - Scale formatting toggle: exact INR (₹), Lakhs (L), Crores (Cr)
 * - Real-time 4-bucket encumbrance control (Approved, Committed, Actual, Pending -> Available)
 * - Admin custom Budget Groups & Heads merged over locked predefined 77 SGPC heads × 16 groups
 */

export type BudgetScaleUnit = 'INR' | 'LAKH' | 'CRORE';

export type BudgetHeadCategory =
  | 'income'
  | 'sgpc_support'
  | 'operating_expenditure'
  | 'capital';

export interface EncumbranceInput {
  approved: number;
  committed?: number;
  actual?: number;
  pending?: number;
  softWarningPct?: number;
  hardBlockPct?: number;
}

export interface EncumbranceResult {
  approved: number;
  committed: number;
  actual: number;
  pending: number;
  utilized: number;
  available: number;
  utilizationPct: number;
  status: 'ok' | 'soft_warning' | 'hard_blocked';
  softWarningPct: number;
  hardBlockPct: number;
}

export interface CustomBudgetGroup {
  id: string;
  code: string;
  nameEn: string;
  namePa: string;
  category: BudgetHeadCategory;
  isPredefined: false;
  archived?: boolean;
  createdBy?: string;
  createdAt?: string;
}

export interface CustomBudgetHead {
  id: string;
  groupId: string;
  code: string;
  nameEn: string;
  namePa: string;
  category: BudgetHeadCategory;
  tallyLedgerName?: string;
  softWarningPct?: number;
  hardBlockPct?: number;
  branchScope: 'ALL' | string[];
  isPredefined: false;
  archived?: boolean;
  createdBy?: string;
  createdAt?: string;
}

const inrExact = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function toPaise(amount: number): bigint {
  if (!Number.isFinite(amount)) return BigInt(0);
  return BigInt(Math.round(amount * 100));
}

function fromPaise(paise: bigint): number {
  return Number(paise) / 100;
}

/** Sums arbitrary INR amounts using integer paise to prevent float drift on multi-billion totals. */
export function sumExactPaise(values: Array<number | null | undefined>): number {
  let total = BigInt(0);
  for (const val of values) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      total += toPaise(val);
    }
  }
  return fromPaise(total);
}

/** Formats an INR amount according to the selected scale toggle (₹, Lakhs, or Crores). */
export function formatBudgetAmount(
  amount: number,
  unit: BudgetScaleUnit = 'INR',
  opts: { decimals?: number } = {}
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (unit === 'CRORE') {
    const crores = safe / 10_000_000;
    const dec = opts.decimals ?? 2;
    return `₹${crores.toLocaleString('en-IN', {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    })} Cr`;
  }
  if (unit === 'LAKH') {
    const lakhs = safe / 100_000;
    const dec = opts.decimals ?? 2;
    return `₹${lakhs.toLocaleString('en-IN', {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    })} L`;
  }
  return Number.isInteger(safe) ? inrWhole.format(safe) : inrExact.format(safe);
}

/**
 * Computes the 4-bucket real-time encumbrance position for a budget head or group.
 * Available = Approved - Committed - Actual - Pending
 */
export function computeEncumbrance(input: EncumbranceInput): EncumbranceResult {
  const approvedPaise = toPaise(input.approved || 0);
  const committedPaise = toPaise(input.committed || 0);
  const actualPaise = toPaise(input.actual || 0);
  const pendingPaise = toPaise(input.pending || 0);
  const utilizedPaise = committedPaise + actualPaise + pendingPaise;
  const availablePaise = approvedPaise - utilizedPaise;

  const softWarningPct =
    typeof input.softWarningPct === 'number' && input.softWarningPct > 0
      ? input.softWarningPct
      : 85;
  const hardBlockPct =
    typeof input.hardBlockPct === 'number' && input.hardBlockPct > 0
      ? input.hardBlockPct
      : 100;

  const utilizationPct =
    approvedPaise > BigInt(0)
      ? Number(((Number(utilizedPaise) / Number(approvedPaise)) * 100).toFixed(2))
      : utilizedPaise > BigInt(0)
        ? 100
        : 0;

  const status: EncumbranceResult['status'] =
    utilizationPct >= hardBlockPct
      ? 'hard_blocked'
      : utilizationPct >= softWarningPct
        ? 'soft_warning'
        : 'ok';

  return {
    approved: fromPaise(approvedPaise),
    committed: fromPaise(committedPaise),
    actual: fromPaise(actualPaise),
    pending: fromPaise(pendingPaise),
    utilized: fromPaise(utilizedPaise),
    available: fromPaise(availablePaise),
    utilizationPct,
    status,
    softWarningPct,
    hardBlockPct,
  };
}

/** Hard-block guard: prevents committing spend beyond 100% of available head balance. */
export function canCommitBudgetAmount(
  state: EncumbranceResult,
  requestedAmount: number
): { allowed: boolean; reason?: string; projectedAvailable: number } {
  const reqPaise = toPaise(requestedAmount || 0);
  const availPaise = toPaise(state.available);
  const projected = fromPaise(availPaise - reqPaise);
  if (reqPaise <= BigInt(0)) {
    return { allowed: true, projectedAvailable: state.available };
  }
  if (availPaise - reqPaise < BigInt(0)) {
    return {
      allowed: false,
      projectedAvailable: projected,
      reason: `Exceeds available budget by ${formatBudgetAmount(Math.abs(projected), 'INR')}. Submit a virement or supplementary sanction first.`,
    };
  }
  return { allowed: true, projectedAvailable: projected };
}

/**
 * Merges predefined locked SGPC groups/heads with Admin-added custom groups/heads.
 * Predefined entries always stay immutable and cannot be overwritten or removed.
 */
export function mergeBudgetCatalog<
  TPre extends { id: string; code?: string; nameEn?: string },
  TCustom extends { id: string; code: string; nameEn: string; archived?: boolean }
>(
  predefined: TPre[],
  custom: TCustom[],
  includeArchived = false
): Array<
  | (TPre & { isPredefined: true })
  | (TCustom & { isPredefined: false })
> {
  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();
  const merged: Array<(TPre & { isPredefined: true }) | (TCustom & { isPredefined: false })> = [];

  for (const item of predefined) {
    seenIds.add(item.id);
    if (item.code) seenCodes.add(item.code.trim().toUpperCase());
    merged.push({ ...item, isPredefined: true as const });
  }

  for (const item of custom) {
    if (!includeArchived && item.archived) continue;
    const normCode = String(item.code || '').trim().toUpperCase();
    if (seenIds.has(item.id) || (normCode && seenCodes.has(normCode))) continue;
    seenIds.add(item.id);
    if (normCode) seenCodes.add(normCode);
    merged.push({ ...item, isPredefined: false as const });
  }

  return merged;
}

/** Burn-rate threshold alert tier: 75% watch, 85% soft warning, 100% hard block. */
export function computeBurnRateAlert(
  state: EncumbranceResult
): 'normal' | 'watch_75' | 'soft_85' | 'hard_100' {
  if (state.utilizationPct >= state.hardBlockPct) return 'hard_100';
  if (state.utilizationPct >= state.softWarningPct) return 'soft_85';
  if (state.utilizationPct >= 75) return 'watch_75';
  return 'normal';
}

/**
 * Year-end rollover: unspent capital commitments carry forward to next FY,
 * while expired operating expenditure allocations lapse back to reserves.
 */
export function computeYearEndRollover(
  heads: Array<{ id: string; category: BudgetHeadCategory; available: number; committed?: number }>
): { carryForwardTotal: number; lapsedTotal: number; carryForwardIds: string[]; lapsedIds: string[] } {
  const carryForward: number[] = [];
  const lapsed: number[] = [];
  const carryForwardIds: string[] = [];
  const lapsedIds: string[] = [];

  for (const h of heads) {
    const avail = Math.max(0, Number(h.available) || 0);
    if (avail === 0) continue;
    if (h.category === 'capital') {
      carryForward.push(avail);
      carryForwardIds.push(h.id);
    } else if (h.category === 'operating_expenditure') {
      lapsed.push(avail);
      lapsedIds.push(h.id);
    }
  }

  return {
    carryForwardTotal: sumExactPaise(carryForward),
    lapsedTotal: sumExactPaise(lapsed),
    carryForwardIds,
    lapsedIds,
  };
}

/** Validates a controlled virement transfer between two budget heads. */
export function validateVirementTransfer(
  source: EncumbranceResult,
  amount: number
): { valid: boolean; reason?: string; sourceRemaining?: number } {
  const transferPaise = toPaise(amount || 0);
  if (transferPaise <= BigInt(0)) {
    return { valid: false, reason: 'Transfer amount must be greater than zero.' };
  }
  const availPaise = toPaise(source.available);
  if (transferPaise > availPaise) {
    return {
      valid: false,
      reason: `Insufficient available balance (${formatBudgetAmount(source.available, 'INR')}) in source head.`,
    };
  }
  return { valid: true, sourceRemaining: fromPaise(availPaise - transferPaise) };
}

/** Computes key institutional benchmarking ratios for multi-branch comparisons. */
export function computeBranchBenchmark(input: {
  totalIncome: number;
  totalExpenditure: number;
  totalSalary: number;
  transportFee: number;
  transportExpense: number;
  activeStudents: number;
}) {
  const students = Math.max(0, input.activeStudents || 0);
  const surplus = sumExactPaise([input.totalIncome, -input.totalExpenditure]);
  const pct = (num: number, den: number) =>
    den > 0 ? Number(((num / den) * 100).toFixed(2)) : 0;

  return {
    surplus,
    surplusPct: pct(surplus, input.totalIncome),
    costPerStudent: students > 0 ? Number((input.totalExpenditure / students).toFixed(2)) : 0,
    salaryToIncomePct: pct(input.totalSalary, input.totalIncome),
    transportRecoveryPct: pct(input.transportFee, input.transportExpense),
  };
}
