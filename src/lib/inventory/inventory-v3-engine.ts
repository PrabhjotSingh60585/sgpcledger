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

export type StockMovementType =
  | 'material_issue'
  | 'material_return'
  | 'stock_transfer'
  | 'stock_adjustment'
  | 'outward_challan'
  | 'inward_challan'
  | 'repair_maintenance';

export interface StockMovementEntry {
  id: string;
  serialNumber: string;
  branchId: string;
  type: StockMovementType;
  date: string; // YYYY-MM-DD
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  departmentOrParty: string;
  referenceNo?: string;
  remarks?: string;
  cost?: number;
  status: 'Recorded' | 'Verified' | 'Returned';
  createdAt: string;
  createdBy: string;
}

/**
 * Validates a stock movement against non-negative quantity rules and
 * available stock balance for outbound movements.
 */
export function validateStockMovement(params: {
  type: StockMovementType;
  quantity: number;
  availableStock: number;
  itemName: string;
}): { valid: boolean; error?: string; closingBalance: number } {
  const qty = Number(params.quantity || 0);
  if (!Number.isFinite(qty) || qty <= 0) {
    return {
      valid: false,
      error: `Quantity must be greater than zero for ${params.itemName}.`,
      closingBalance: params.availableStock,
    };
  }

  const isOutbound =
    params.type === 'material_issue' ||
    params.type === 'stock_transfer' ||
    params.type === 'outward_challan';

  if (!isOutbound) {
    return {
      valid: true,
      closingBalance:
        params.type === 'material_return' || params.type === 'inward_challan'
          ? params.availableStock + qty
          : params.availableStock,
    };
  }

  const res = computeClosingStockBalance({
    opening: params.availableStock,
    receipts: 0,
    issues: qty,
    returns: 0,
    adjustments: 0,
  });

  return {
    valid: res.valid,
    error: res.error,
    closingBalance: res.closing,
  };
}

export interface ReorderSuggestion {
  itemId: string;
  itemName: string;
  unit: string;
  category: string;
  currentStock: number;
  reorderPoint: number;
  shortfall: number;
  severity: 'Out of Stock' | 'Reorder Required' | 'Healthy';
}

/**
 * Automatically scans stock items and detects Out of Stock / Reorder Required items
 * using explicit item reorderLevel/minStockLevel or a calculated ROP threshold.
 */
export function autoBuildReorderSuggestions(params: {
  items: Array<{
    id: string;
    name?: string;
    itemName?: string;
    category?: string;
    unit?: string;
    quantity?: number;
    reorderLevel?: number;
    minStockLevel?: number;
    avgDailyConsumption?: number;
  }>;
  defaultAvgDaily?: number;
  defaultLeadTimeDays?: number;
  defaultSafetyStock?: number;
}): ReorderSuggestion[] {
  const {
    items,
    defaultAvgDaily = 1,
    defaultLeadTimeDays = 7,
    defaultSafetyStock = 5,
  } = params;

  return items
    .map((item) => {
      const currentStock = Number(item.quantity || 0);
      const explicitRop = Number(item.reorderLevel ?? item.minStockLevel ?? 0);
      const calc =
        explicitRop > 0
          ? {
              reorderPoint: explicitRop,
              reorderRequired: currentStock <= explicitRop,
              shortfall: Math.max(0, explicitRop - currentStock),
            }
          : calculateReorderPoint({
              averageDailyConsumption: Number(item.avgDailyConsumption ?? defaultAvgDaily),
              leadTimeDays: defaultLeadTimeDays,
              safetyStock: defaultSafetyStock,
              currentAvailableStock: currentStock,
            });

      const severity: ReorderSuggestion['severity'] =
        currentStock <= 0
          ? 'Out of Stock'
          : calc.reorderRequired
            ? 'Reorder Required'
            : 'Healthy';

      return {
        itemId: item.id,
        itemName: item.name || item.itemName || item.id,
        unit: item.unit || 'Pcs',
        category: item.category || 'General',
        currentStock,
        reorderPoint: calc.reorderPoint,
        shortfall: calc.shortfall,
        severity,
      };
    })
    .sort((a, b) => {
      const rank = { 'Out of Stock': 0, 'Reorder Required': 1, Healthy: 2 };
      return rank[a.severity] - rank[b.severity] || b.shortfall - a.shortfall;
    });
}

/**
 * Classifies warranty/AMC expiry dates using a 30-day renewal warning threshold.
 */
export function classifyWarrantyStatus(
  expiryDate?: string,
  referenceDate?: string
): 'Expired' | 'Expiring Soon' | 'Active' | 'Not Recorded' {
  if (!expiryDate) return 'Not Recorded';
  const ref = (referenceDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const exp = String(expiryDate).slice(0, 10);
  if (exp < ref) return 'Expired';
  const refMs = Date.parse(`${ref}T00:00:00Z`);
  const expMs = Date.parse(`${exp}T00:00:00Z`);
  if (!Number.isNaN(refMs) && !Number.isNaN(expMs) && expMs - refMs <= 30 * 86400000) {
    return 'Expiring Soon';
  }
  return 'Active';
}

/**
 * Computes portfolio-level depreciation totals across fixed assets for a given FY start year.
 */
export function summarizeAssetDepreciation(params: {
  assets: Array<{
    purchaseCost?: number;
    cost?: number;
    residualValue?: number;
    usefulLifeYears?: number;
  }>;
  method?: 'straight_line' | 'wdv';
  startFinancialYearStart?: number;
}): {
  assetCount: number;
  totalAcquisitionCost: number;
  totalFirstYearDepreciation: number;
  totalNetBookValueAfterYear: number;
} {
  const { assets, method = 'straight_line', startFinancialYearStart = 2026 } = params;
  let totalAcquisitionCost = 0;
  let totalFirstYearDepreciation = 0;
  let totalNetBookValueAfterYear = 0;

  for (const a of assets) {
    const cost = Math.max(0, Number(a.purchaseCost ?? a.cost ?? 0));
    const residual = Math.max(0, Number(a.residualValue ?? Math.round(cost * 0.1)));
    const life = Math.max(1, Number(a.usefulLifeYears ?? 5));
    totalAcquisitionCost += cost;
    const res = calculatePeriodDepreciationSchedule({
      method,
      acquisitionCost: cost,
      residualValue: residual,
      usefulLifeYears: life,
      startFinancialYearStart,
    });
    const yr1 = res.schedule[0];
    totalFirstYearDepreciation += yr1?.depreciationAmount ?? 0;
    totalNetBookValueAfterYear += yr1?.closingValue ?? cost;
  }

  return {
    assetCount: assets.length,
    totalAcquisitionCost: Math.round(totalAcquisitionCost),
    totalFirstYearDepreciation: Math.round(totalFirstYearDepreciation),
    totalNetBookValueAfterYear: Math.round(totalNetBookValueAfterYear),
  };
}
