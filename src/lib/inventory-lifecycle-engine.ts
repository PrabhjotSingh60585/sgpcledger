/**
 * SGPC Ledger — Inventory, Procurement & Asset Lifecycle Engine.
 * Enforces the critical Phase 1 & Phase 2 integrity guarantees:
 * 1. Deterministic idempotency keys (prevents duplicate stock movements on retries/double-clicks)
 * 2. Branch isolation & negative-stock guards
 * 3. Safe store deletion blocking when stock or historical ledger entries remain linked
 * 4. PO <-> GRN <-> Invoice 3-way matching (stock increases ONLY on verified GRN, never raw PO)
 * 5. True historical valuation (Weighted Average & FIFO — never naive qty * latestRate)
 * 6. Strict separation between consumable stock and capitalised fixed assets
 */

export type InventoryValuationMethod = 'weighted_average' | 'fifo';

export interface StockMovementCandidate {
  branchId: string;
  storeId: string;
  itemId: string;
  sourceType: 'grn' | 'transfer_in' | 'transfer_out' | 'issue' | 'return_in' | 'return_vendor' | 'adjustment' | 'opening';
  sourceId: string;
  direction: 'in' | 'out';
  quantity: number;
  unitCost: number;
  movementDate: string;
  itemBranchId?: string;
  storeBranchId?: string;
}

export interface StockLedgerLayer {
  date: string;
  quantity: number;
  unitCost: number;
}

export interface ThreeWayMatchInput {
  poNumber: string;
  poQty: number;
  poUnitRate: number;
  grnVerified: boolean;
  grnReceivedQty: number;
  grnAcceptedQty: number;
  grnRejectedQty?: number;
  invoiceQty?: number;
  invoiceUnitRate?: number;
  priceTolerancePct?: number;
}

export interface ThreeWayMatchResult {
  matched: boolean;
  stockPostingAllowed: boolean;
  postableQty: number;
  shortQty: number;
  excessQty: number;
  rejectedQty: number;
  qtyVariance: number;
  rateVariancePct: number;
  discrepancies: string[];
}

/** Builds a deterministic idempotency key to block duplicate stock movements. */
export function buildStockMovementIdempotencyKey(m: Pick<
  StockMovementCandidate,
  'branchId' | 'storeId' | 'itemId' | 'sourceType' | 'sourceId' | 'direction' | 'quantity'
>): string {
  const norm = (s: string) => String(s || '').trim().toLowerCase();
  return [
    norm(m.branchId),
    norm(m.storeId),
    norm(m.itemId),
    norm(m.sourceType),
    norm(m.sourceId),
    norm(m.direction),
    Number(m.quantity || 0).toFixed(4),
  ].join('::');
}

/**
 * Validates branch isolation, positive quantity, duplicate prevention,
 * and negative-stock blocking before posting a stock movement.
 */
export function validateStockMovementIntegrity(
  candidate: StockMovementCandidate,
  opts: {
    currentBalance: number;
    existingMovementKeys: Set<string>;
    allowNegativeStock?: boolean;
  }
): { valid: boolean; key: string; projectedBalance: number; error?: string } {
  const key = buildStockMovementIdempotencyKey(candidate);

  if (!candidate.branchId || !candidate.storeId || !candidate.itemId || !candidate.sourceId) {
    return { valid: false, key, projectedBalance: opts.currentBalance, error: 'Missing required branch, store, item, or source transaction reference.' };
  }
  if (candidate.itemBranchId && candidate.itemBranchId !== candidate.branchId) {
    return { valid: false, key, projectedBalance: opts.currentBalance, error: 'Cross-branch violation: stock item belongs to a different branch.' };
  }
  if (candidate.storeBranchId && candidate.storeBranchId !== candidate.branchId) {
    return { valid: false, key, projectedBalance: opts.currentBalance, error: 'Cross-branch violation: store belongs to a different branch.' };
  }
  const qty = Number(candidate.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { valid: false, key, projectedBalance: opts.currentBalance, error: 'Movement quantity must be greater than zero.' };
  }
  if (opts.existingMovementKeys.has(key)) {
    return { valid: false, key, projectedBalance: opts.currentBalance, error: `Duplicate stock movement blocked (${key}).` };
  }
  const projectedBalance =
    candidate.direction === 'in'
      ? Number((opts.currentBalance + qty).toFixed(4))
      : Number((opts.currentBalance - qty).toFixed(4));

  if (!opts.allowNegativeStock && projectedBalance < 0) {
    return {
      valid: false,
      key,
      projectedBalance,
      error: `Insufficient stock: available ${opts.currentBalance}, requested outward ${qty}.`,
    };
  }
  return { valid: true, key, projectedBalance };
}

/** Backend guard preventing deletion of a store with active stock or historical ledger entries. */
export function canDeleteStore(input: {
  storeId: string;
  itemsWithPositiveQty: number;
  linkedLedgerEntries: number;
}): { allowed: boolean; reason?: string } {
  if (input.itemsWithPositiveQty > 0) {
    return {
      allowed: false,
      reason: `Cannot delete store ${input.storeId}: ${input.itemsWithPositiveQty} item(s) still hold positive stock. Transfer or issue stock first.`,
    };
  }
  if (input.linkedLedgerEntries > 0) {
    return {
      allowed: false,
      reason: `Cannot delete store ${input.storeId}: ${input.linkedLedgerEntries} historical ledger entry(ies) are linked. Archive the store instead.`,
    };
  }
  return { allowed: true };
}

/**
 * PO <-> GRN <-> Invoice 3-way match.
 * CRITICAL: Stock may ONLY increase after verified physical GRN (never from a raw PO).
 */
export function evaluateThreeWayMatch(input: ThreeWayMatchInput): ThreeWayMatchResult {
  const discrepancies: string[] = [];
  const poQty = Math.max(0, Number(input.poQty) || 0);
  const grnReceivedQty = Math.max(0, Number(input.grnReceivedQty) || 0);
  const grnAcceptedQty = Math.max(0, Number(input.grnAcceptedQty) || 0);
  const grnRejectedQty = Math.max(0, Number(input.grnRejectedQty) || 0);
  const tolerancePct = input.priceTolerancePct ?? 0;

  if (!input.grnVerified) {
    discrepancies.push('GRN is not yet physically verified and approved; stock cannot be increased from PO alone.');
  }
  if (grnAcceptedQty + grnRejectedQty > grnReceivedQty) {
    discrepancies.push('Accepted + rejected quantity exceeds physically received quantity.');
  }

  const shortQty = Math.max(0, poQty - grnReceivedQty);
  const excessQty = Math.max(0, grnReceivedQty - poQty);
  if (shortQty > 0) discrepancies.push(`Short delivery of ${shortQty} unit(s) against PO ${input.poNumber}.`);
  if (excessQty > 0) discrepancies.push(`Excess delivery of ${excessQty} unit(s) beyond PO ${input.poNumber}.`);
  if (grnRejectedQty > 0) discrepancies.push(`${grnRejectedQty} damaged/rejected unit(s) recorded.`);

  const invoiceQty = input.invoiceQty ?? grnAcceptedQty;
  const qtyVariance = Number((invoiceQty - grnAcceptedQty).toFixed(4));
  if (input.invoiceQty !== undefined && qtyVariance !== 0) {
    discrepancies.push(`Invoice qty (${invoiceQty}) differs from GRN accepted qty (${grnAcceptedQty}).`);
  }

  let rateVariancePct = 0;
  if (input.invoiceUnitRate !== undefined && input.poUnitRate > 0) {
    rateVariancePct = Number((((input.invoiceUnitRate - input.poUnitRate) / input.poUnitRate) * 100).toFixed(2));
    if (Math.abs(rateVariancePct) > tolerancePct) {
      discrepancies.push(`Invoice rate variance ${rateVariancePct}% exceeds allowed tolerance (${tolerancePct}%).`);
    }
  }

  const stockPostingAllowed = Boolean(input.grnVerified) && grnAcceptedQty > 0 && grnAcceptedQty + grnRejectedQty <= grnReceivedQty;
  return {
    matched: discrepancies.length === 0,
    stockPostingAllowed,
    postableQty: stockPostingAllowed ? grnAcceptedQty : 0,
    shortQty,
    excessQty,
    rejectedQty: grnRejectedQty,
    qtyVariance,
    rateVariancePct,
    discrepancies,
  };
}

/**
 * Historical inventory valuation using FIFO or Weighted Average.
 * Avoids distorting balance sheets with naive qty * latestRate calculations.
 */
export function computeInventoryValuation(
  movements: Array<{ date: string; direction: 'in' | 'out'; quantity: number; unitCost?: number }>,
  method: InventoryValuationMethod = 'weighted_average'
): { closingQty: number; closingValue: number; averageUnitCost: number; cogs: number } {
  const ordered = [...movements].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  let cogs = 0;

  if (method === 'fifo') {
    const layers: StockLedgerLayer[] = [];
    for (const m of ordered) {
      const qty = Math.max(0, Number(m.quantity) || 0);
      if (qty === 0) continue;
      if (m.direction === 'in') {
        layers.push({ date: m.date, quantity: qty, unitCost: Math.max(0, Number(m.unitCost) || 0) });
      } else {
        let remaining = qty;
        while (remaining > 0 && layers.length > 0) {
          const head = layers[0];
          const take = Math.min(head.quantity, remaining);
          cogs += take * head.unitCost;
          head.quantity -= take;
          remaining -= take;
          if (head.quantity <= 0) layers.shift();
        }
      }
    }
    const closingQty = Number(layers.reduce((s, l) => s + l.quantity, 0).toFixed(4));
    const closingValue = Number(layers.reduce((s, l) => s + l.quantity * l.unitCost, 0).toFixed(2));
    return {
      closingQty,
      closingValue,
      averageUnitCost: closingQty > 0 ? Number((closingValue / closingQty).toFixed(4)) : 0,
      cogs: Number(cogs.toFixed(2)),
    };
  }

  // Weighted Average Cost
  let totalQty = 0;
  let totalValue = 0;
  for (const m of ordered) {
    const qty = Math.max(0, Number(m.quantity) || 0);
    if (qty === 0) continue;
    if (m.direction === 'in') {
      totalQty += qty;
      totalValue += qty * Math.max(0, Number(m.unitCost) || 0);
    } else {
      const avg = totalQty > 0 ? totalValue / totalQty : 0;
      const take = Math.min(totalQty, qty);
      cogs += take * avg;
      totalQty -= take;
      totalValue = Math.max(0, totalValue - take * avg);
    }
  }
  const closingQty = Number(totalQty.toFixed(4));
  const closingValue = Number(totalValue.toFixed(2));
  return {
    closingQty,
    closingValue,
    averageUnitCost: closingQty > 0 ? Number((closingValue / closingQty).toFixed(4)) : 0,
    cogs: Number(cogs.toFixed(2)),
  };
}

/** Keeps consumable stock and capitalised fixed assets strictly separated. */
export function classifyProcurementDestination(input: {
  isCapitalAsset?: boolean;
  unitCost: number;
  capitalizationThreshold?: number;
  itemType?: 'consumable' | 'fixed_asset';
}): 'fixed_asset_register' | 'consumable_stock_register' {
  if (input.isCapitalAsset === true || input.itemType === 'fixed_asset') {
    return 'fixed_asset_register';
  }
  const threshold = input.capitalizationThreshold ?? 10000;
  if (input.itemType === 'consumable') {
    return 'consumable_stock_register';
  }
  return Number(input.unitCost || 0) >= threshold ? 'fixed_asset_register' : 'consumable_stock_register';
}
