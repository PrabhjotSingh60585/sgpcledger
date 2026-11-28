/**
 * SGPC Ledger – Inventory Management 3.0 Core Engine
 *
 * - Mixed-unit stock grouping (never sums incompatible units)
 * - GRN partial delivery & over-receipt guard
 * - Immutable material issue/return/transfer balance validation
 * - Financial-period-specific depreciation (Straight Line & WDV)
 * - Reorder point calculator
 * - Blind-count physical verification & asset condemnation lifecycle
 */

export interface StockQuantityByUnit {
  unit: string;
  totalQuantity: number;
  itemCount: number;
}

/**
 * Groups stock quantities separately by measurement unit so kg, litres, and pcs
 * are never summed together.
 */
export function groupStockByUnit(
  items: Array<{ quantity: number; unit?: string }>
): StockQuantityByUnit[] {
  const map = new Map<string, { totalQuantity: number; itemCount: number }>();
  for (const item of items) {
    const unit = (item.unit || 'Pcs').trim();
    const cur = map.get(unit) ?? { totalQuantity: 0, itemCount: 0 };
    cur.totalQuantity += Number(item.quantity || 0);
    cur.itemCount += 1;
    map.set(unit, cur);
  }
  return Array.from(map.entries()).map(([unit, v]) => ({
    unit,
    totalQuantity: v.totalQuantity,
    itemCount: v.itemCount,
  }));
}

export interface GrnLineInput {
  itemName: string;
  orderedQty: number;
  previouslyAcceptedQty: number;
  receivedQty: number;
  acceptedQty: number;
  damagedQty: number;
}

export function validateGrnLines(
  lines: GrnLineInput[],
  hasApprovedAmendment = false
): { valid: boolean; error?: string; totalAccepted: number; totalRejected: number } {
  let totalAccepted = 0;
  let totalRejected = 0;

  for (const line of lines) {
    if (line.acceptedQty < 0 || line.damagedQty < 0 || line.receivedQty < 0) {
      return { valid: false, error: `Negative quantities are not allowed for ${line.itemName}.`, totalAccepted: 0, totalRejected: 0 };
    }
    if (line.acceptedQty + line.damagedQty > line.receivedQty) {
      return {
        valid: false,
        error: `Accepted + damaged (${line.acceptedQty + line.damagedQty}) exceeds received (${line.receivedQty}) for ${line.itemName}.`,
        totalAccepted: 0,
        totalRejected: 0,
      };
    }
    const cumulative = line.previouslyAcceptedQty + line.acceptedQty;
    if (cumulative > line.orderedQty && !hasApprovedAmendment) {
      return {
        valid: false,
        error: `Accepted quantity (${cumulative}) exceeds ordered quantity (${line.orderedQty}) for ${line.itemName} without an approved amendment.`,
        totalAccepted: 0,
        totalRejected: 0,
      };
    }
    totalAccepted += line.acceptedQty;
    totalRejected += Math.max(0, line.receivedQty - line.acceptedQty);
  }

  return { valid: true, totalAccepted, totalRejected };
}

export function computeClosingStockBalance(params: {
  opening: number;
  receipts: number;
  issues: number;
  returns: number;
  adjustments: number;
}): { closing: number; valid: boolean; error?: string } {
  const closing =
    params.opening + params.receipts - params.issues + params.returns + params.adjustments;
  if (closing < 0) {
    return {
      closing,
      valid: false,
      error: `Stock balance cannot become negative (${closing}).`,
    };
  }
  return { closing, valid: true };
}

export interface DepreciationScheduleRow {
  yearNumber: number;
  financialYear: string;
  openingValue: number;
  depreciationAmount: number;
  closingValue: number;
}

/**
 * Calculates financial-period-specific depreciation using Straight Line or WDV,
 * starting from the approved commencement financial year rather than today's system date.
 */
export function calculatePeriodDepreciationSchedule(params: {
  method: 'straight_line' | 'wdv';
  acquisitionCost: number;
  residualValue: number;
  usefulLifeYears: number;
  startFinancialYearStart: number; // e.g. 2026 for FY 2026-27
  openingAccumulatedDepreciation?: number;
  wdvRatePercent?: number;
}): {
  schedule: DepreciationScheduleRow[];
  accumulatedDepreciation: number;
  netBookValue: number;
} {
  const cost = Math.max(0, Number(params.acquisitionCost || 0));
  const residual = Math.max(0, Number(params.residualValue || 0));
  const years = Math.max(1, Math.floor(params.usefulLifeYears || 1));
  const openingAccum = Math.max(0, Number(params.openingAccumulatedDepreciation || 0));

  let bookValue = Math.max(residual, cost - openingAccum);
  let totalDep = openingAccum;
  const schedule: DepreciationScheduleRow[] = [];

  const annualSl = Math.max(0, (cost - residual) / years);
  const wdvRate = (params.wdvRatePercent ?? 20) / 100;

  for (let i = 0; i < years; i++) {
    const fyStart = params.startFinancialYearStart + i;
    const fyLabel = `${fyStart}-${String(fyStart + 1).slice(-2)}`;
    const opening = Math.round(bookValue);
    let dep =
      params.method === 'straight_line'
        ? Math.round(annualSl)
        : Math.round(opening * wdvRate);

    if (opening - dep < residual) {
      dep = Math.max(0, opening - residual);
    }
    const closing = Math.max(residual, opening - dep);
    totalDep += dep;
    bookValue = closing;

    schedule.push({
      yearNumber: i + 1,
      financialYear: fyLabel,
      openingValue: opening,
      depreciationAmount: dep,
      closingValue: closing,
    });
  }

  return {
    schedule,
    accumulatedDepreciation: Math.round(totalDep),
    netBookValue: Math.round(bookValue),
  };
}

export function calculateReorderPoint(params: {
  averageDailyConsumption: number;
  leadTimeDays: number;
  safetyStock: number;
  currentAvailableStock: number;
}): { reorderPoint: number; reorderRequired: boolean; shortfall: number } {
  const reorderPoint =
    Math.max(0, params.averageDailyConsumption) * Math.max(0, params.leadTimeDays) +
    Math.max(0, params.safetyStock);
  const reorderRequired = params.currentAvailableStock <= reorderPoint;
  const shortfall = Math.max(0, reorderPoint - params.currentAvailableStock);
  return { reorderPoint, reorderRequired, shortfall };
}

export interface BlindCountLine {
  itemId: string;
  itemName: string;
  expectedQty: number;
  countedQty: number;
}

export function evaluateBlindStockCount(lines: BlindCountLine[]) {
  return lines.map((l) => {
    const diff = l.countedQty - l.expectedQty;
    return {
      ...l,
      difference: diff,
      status: diff === 0 ? 'Matched' : diff < 0 ? 'Shortage' : 'Excess',
    };
  });
}
