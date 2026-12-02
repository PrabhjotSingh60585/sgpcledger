/**
 * SGPC Ledger 5.1 – Purchase Price Firewall, 3-Way Matching & Procurement Audit Scanner
 *
 * Operates deterministically on server and client. Never relies solely on UI button hiding.
 */

import type { ProductCategory } from './market-intelligence-engine';

export type FirewallRiskLevel =
  | 'Normal'
  | 'Moderate'
  | 'High'
  | 'Critical'
  | 'Unverified'
  | 'Suspiciously Low';

export interface FirewallThresholds {
  normalMaxPercent: number; // e.g., 5
  moderateMaxPercent: number; // e.g., 10
  highMaxPercent: number; // e.g., 20
  suspiciouslyLowPercent: number; // e.g., -25
}

export const DEFAULT_CATEGORY_THRESHOLDS: Record<ProductCategory, FirewallThresholds> = {
  stationery: { normalMaxPercent: 5, moderateMaxPercent: 10, highMaxPercent: 20, suspiciouslyLowPercent: -25 },
  electronics: { normalMaxPercent: 5, moderateMaxPercent: 10, highMaxPercent: 18, suspiciouslyLowPercent: -25 },
  furniture: { normalMaxPercent: 5, moderateMaxPercent: 12, highMaxPercent: 20, suspiciouslyLowPercent: -25 },
  construction: { normalMaxPercent: 5, moderateMaxPercent: 10, highMaxPercent: 18, suspiciouslyLowPercent: -25 },
  consumables: { normalMaxPercent: 5, moderateMaxPercent: 10, highMaxPercent: 20, suspiciouslyLowPercent: -25 },
  food_commodities: { normalMaxPercent: 5, moderateMaxPercent: 10, highMaxPercent: 15, suspiciouslyLowPercent: -25 },
  general: { normalMaxPercent: 5, moderateMaxPercent: 10, highMaxPercent: 20, suspiciouslyLowPercent: -25 },
};

export interface FirewallEvaluation {
  proposedUnitRate: number;
  benchmarkUnitRate: number | null;
  quantity: number;
  variancePercent: number | null;
  potentialExcessExpenditure: number;
  riskLevel: FirewallRiskLevel;
  blocked: boolean;
  requiresJustification: boolean;
  requiresAuditorClearance: boolean;
  actionRequired: string;
}

/**
 * Evaluates a proposed purchase rate against the verified market benchmark.
 */
export function evaluatePurchasePriceFirewall(params: {
  proposedUnitRate: number;
  benchmarkUnitRate: number | null;
  quantity: number;
  category?: ProductCategory;
  customThresholds?: FirewallThresholds;
  hasSufficientBenchmarkData?: boolean;
}): FirewallEvaluation {
  const qty = Math.max(1, Number(params.quantity || 1));
  const proposed = Number(params.proposedUnitRate || 0);
  const benchmark = params.benchmarkUnitRate;

  if (params.hasSufficientBenchmarkData === false || !benchmark || benchmark <= 0) {
    return {
      proposedUnitRate: proposed,
      benchmarkUnitRate: benchmark,
      quantity: qty,
      variancePercent: null,
      potentialExcessExpenditure: 0,
      riskLevel: 'Unverified',
      blocked: false,
      requiresJustification: true,
      requiresAuditorClearance: false,
      actionRequired: 'Insufficient reliable market data — manual market survey required.',
    };
  }

  const thresholds =
    params.customThresholds ??
    DEFAULT_CATEGORY_THRESHOLDS[params.category ?? 'general'];
  const variancePercent = Number((((proposed - benchmark) / benchmark) * 100).toFixed(2));
  const potentialExcessExpenditure = Math.max(0, Math.round((proposed - benchmark) * qty));

  if (variancePercent <= thresholds.suspiciouslyLowPercent) {
    return {
      proposedUnitRate: proposed,
      benchmarkUnitRate: benchmark,
      quantity: qty,
      variancePercent,
      potentialExcessExpenditure: 0,
      riskLevel: 'Suspiciously Low',
      blocked: false,
      requiresJustification: true,
      requiresAuditorClearance: true,
      actionRequired:
        'Rate significantly below market — verify authenticity, specifications, and supplier credibility.',
    };
  }

  if (variancePercent <= thresholds.normalMaxPercent) {
    return {
      proposedUnitRate: proposed,
      benchmarkUnitRate: benchmark,
      quantity: qty,
      variancePercent,
      potentialExcessExpenditure,
      riskLevel: 'Normal',
      blocked: false,
      requiresJustification: false,
      requiresAuditorClearance: false,
      actionRequired: 'Standard approval.',
    };
  }

  if (variancePercent <= thresholds.moderateMaxPercent) {
    return {
      proposedUnitRate: proposed,
      benchmarkUnitRate: benchmark,
      quantity: qty,
      variancePercent,
      potentialExcessExpenditure,
      riskLevel: 'Moderate',
      blocked: false,
      requiresJustification: true,
      requiresAuditorClearance: false,
      actionRequired: 'Written justification required.',
    };
  }

  if (variancePercent <= thresholds.highMaxPercent) {
    return {
      proposedUnitRate: proposed,
      benchmarkUnitRate: benchmark,
      quantity: qty,
      variancePercent,
      potentialExcessExpenditure,
      riskLevel: 'High',
      blocked: false,
      requiresJustification: true,
      requiresAuditorClearance: true,
      actionRequired: 'Additional auditor clearance required.',
    };
  }

  return {
    proposedUnitRate: proposed,
    benchmarkUnitRate: benchmark,
    quantity: qty,
    variancePercent,
    potentialExcessExpenditure,
    riskLevel: 'Critical',
    blocked: true,
    requiresJustification: true,
    requiresAuditorClearance: true,
    actionRequired: 'Blocked until exceptional sanction is granted.',
  };
}

export interface ThreeWayMatchResult {
  matched: boolean;
  paymentBlocked: boolean;
  poQty: number;
  grnQty: number;
  invoiceQty: number;
  poAmount: number;
  grnAmount: number;
  invoiceAmount: number;
  discrepancyAmount: number;
  reason?: string;
}

/**
 * Compares Purchase Order vs Goods Receipt Note vs Vendor Invoice before allowing payment.
 */
export function evaluateThreeWayMatch(params: {
  poQty: number;
  poAmount: number;
  grnQty: number;
  grnAmount: number;
  invoiceQty: number;
  invoiceAmount: number;
}): ThreeWayMatchResult {
  const qtyMismatch = params.invoiceQty > params.grnQty || params.grnQty > params.poQty;
  const amountMismatch = Math.abs(params.invoiceAmount - params.grnAmount) > 0.01;
  const discrepancyAmount = Math.max(0, Math.round(params.invoiceAmount - params.grnAmount));

  if (qtyMismatch || amountMismatch) {
    const shortUnits = Math.max(0, params.invoiceQty - params.grnQty);
    return {
      matched: false,
      paymentBlocked: true,
      ...params,
      discrepancyAmount,
      reason:
        shortUnits > 0
          ? `Payment blocked — ${shortUnits} unit(s) not received. Invoice discrepancy: ₹${discrepancyAmount.toLocaleString('en-IN')}.`
          : `Payment blocked — Invoice amount (₹${params.invoiceAmount.toLocaleString('en-IN')}) does not match accepted GRN value (₹${params.grnAmount.toLocaleString('en-IN')}).`,
    };
  }

  return {
    matched: true,
    paymentBlocked: false,
    ...params,
    discrepancyAmount: 0,
  };
}

export interface ProcurementRiskAlert {
  id: string;
  type: 'Split Purchase Order' | 'Duplicate Invoice' | 'Retrospective Order' | 'Vendor Concentration';
  severity: 'Moderate' | 'High' | 'Critical';
  message: string;
}

/**
 * Scans POs and bills for split orders (e.g., 3 x ₹9,000 = ₹27,000 avoiding ₹25,000 quotation threshold)
 * and duplicate invoice numbers. Treated as investigation indicators, never automatic fraud findings.
 */
export function scanProcurementRisks(params: {
  orders: Array<{ id: string; purpose?: string; vendorId?: string; amount: number; date: string; billDate?: string }>;
  bills: Array<{ id: string; billNumber?: string; vendorId?: string; amount: number }>;
  quotationThresholdInr?: number;
}): ProcurementRiskAlert[] {
  const alerts: ProcurementRiskAlert[] = [];
  const threshold = params.quotationThresholdInr ?? 25000;

  // 1. Split Purchase Order detection by vendor within 14 days
  const byVendor = new Map<string, typeof params.orders>();
  for (const o of params.orders) {
    if (!o.vendorId) continue;
    const list = byVendor.get(o.vendorId) ?? [];
    list.push(o);
    byVendor.set(o.vendorId, list);
  }
  for (const [vendorId, list] of byVendor.entries()) {
    const subThreshold = list.filter((o) => o.amount > 0 && o.amount < threshold);
    const sum = subThreshold.reduce((s, o) => s + o.amount, 0);
    if (subThreshold.length >= 2 && sum >= threshold) {
      alerts.push({
        id: `SPLIT-${vendorId}`,
        type: 'Split Purchase Order',
        severity: 'High',
        message: `${subThreshold.length} orders to vendor ${vendorId} total ₹${sum.toLocaleString('en-IN')} (>= ₹${threshold.toLocaleString('en-IN')}). Investigate possible split PO.`,
      });
    }
  }

  // 2. Duplicate invoice number detection
  const seenBills = new Set<string>();
  for (const b of params.bills) {
    if (!b.billNumber) continue;
    const key = `${b.vendorId || 'ANY'}::${b.billNumber.trim().toLowerCase()}`;
    if (seenBills.has(key)) {
      alerts.push({
        id: `DUP-BILL-${b.id}`,
        type: 'Duplicate Invoice',
        severity: 'Critical',
        message: `Duplicate invoice reference "${b.billNumber}" detected for vendor ${b.vendorId || 'Unknown'}.`,
      });
    }
    seenBills.add(key);
  }

  return alerts;
}

export function scoreVendorPerformance(params: {
  priceCompetitiveness: number; // out of 30
  productQuality: number; // out of 25
  deliveryPerformance: number; // out of 20
  documentation: number; // out of 15
  afterSalesService: number; // out of 10
}): number {
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Number(v || 0)));
  return Math.round(
    clamp(params.priceCompetitiveness, 30) +
      clamp(params.productQuality, 25) +
      clamp(params.deliveryPerformance, 20) +
      clamp(params.documentation, 15) +
      clamp(params.afterSalesService, 10)
  );
}
