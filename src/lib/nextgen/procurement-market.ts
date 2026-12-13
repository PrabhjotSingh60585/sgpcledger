/**
 * SGPC Ledger — procurement market
 *
 * Demand is collected as RFQs, vendors send quotations, and the desk compares
 * complete quotes only. A missing price is unavailable, never zero. The market
 * never places an order: the chosen quote still goes through the normal
 * purchase request and approval chain.
 *
 * Framework-free so node:test can exercise it directly.
 */

export interface MarketRfqItem {
  id: string;
  description: string;
  quantity: number;
  unit: string;
}

export type MarketRfqStatus = 'Open' | 'Awarded' | 'Closed';

export interface MarketRfq {
  id?: string;
  branchId?: string;
  title: string;
  dueDate: string;
  items: MarketRfqItem[];
  invitedVendors: string[];
  status?: MarketRfqStatus;
  quotes?: MarketQuote[];
  awardedVendorName?: string;
}

export interface QuoteLine {
  itemId: string;
  unitPrice: number | null;
}

export interface MarketQuote {
  vendorName: string;
  vendorId?: string;
  deliveryDays: number | null;
  validUntil?: string;
  notes?: string;
  lines: QuoteLine[];
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function money(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null;
}

/** Check an RFQ before it is saved. */
export function validateMarketRfq(rfq: Partial<MarketRfq>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!text(rfq.title)) errors.push('Give the RFQ a title.');
  if (text(rfq.title).length > 120) errors.push('The title must be 120 characters or fewer.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text(rfq.dueDate))) errors.push('Set a due date in YYYY-MM-DD form.');

  const items = Array.isArray(rfq.items) ? rfq.items : [];
  if (items.length === 0) errors.push('Add at least one item to the RFQ.');
  if (items.length > 40) errors.push('An RFQ can have at most 40 items.');

  const seen = new Set<string>();
  for (const item of items) {
    const id = text(item?.id);
    if (!id) errors.push('Every item needs an id.');
    else if (seen.has(id)) errors.push(`Duplicate item id: ${id}.`);
    seen.add(id);
    if (!text(item?.description)) errors.push(`Item ${id || '(no id)'} needs a description.`);
    const quantity = Number(item?.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) errors.push(`Item "${text(item?.description) || id}" needs a quantity above zero.`);
  }

  if (!Array.isArray(rfq.invitedVendors) || rfq.invitedVendors.length === 0) {
    errors.push('Invite at least one vendor.');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Total a quote. A quote is complete only when each RFQ item has a finite
 * unit price. An incomplete quote has no total.
 */
export function quoteTotals(
  rfq: MarketRfq,
  quote: MarketQuote
): { complete: boolean; total: number | null; missingItemIds: string[]; missingPrices: string[] } {
  const missingItemIds: string[] = [];
  const missingPrices: string[] = [];
  let total = 0;
  const lines = Array.isArray(quote?.lines) ? quote.lines : [];

  for (const item of rfq.items || []) {
    const line = lines.find((candidate) => candidate.itemId === item.id);
    const price = money(line?.unitPrice);
    if (!line) {
      missingItemIds.push(item.id);
      missingPrices.push(item.description);
      continue;
    }
    if (price === null) {
      missingPrices.push(item.description);
      continue;
    }
    total += price * Number(item.quantity);
  }

  const complete = missingPrices.length === 0 && (rfq.items || []).length > 0;
  return {
    complete,
    total: complete ? Math.round(total * 100) / 100 : null,
    missingItemIds,
    missingPrices,
  };
}

export interface QuoteComparisonRow {
  vendorName: string;
  total: number | null;
  complete: boolean;
  deliveryDays: number | null;
  missingPrices: string[];
}

export interface QuoteComparison {
  rows: QuoteComparisonRow[];
  lowestTotal: number | null;
  highestTotal: number | null;
  savings: number;
  completeCount: number;
  incompleteCount: number;
}

/** Compare quotes. Only complete quotes can win; a tie keeps the first saved. */
export function compareMarketQuotes(rfq: MarketRfq, quotes?: MarketQuote[]): QuoteComparison {
  const list = Array.isArray(quotes) ? quotes : Array.isArray(rfq.quotes) ? rfq.quotes : [];
  const rows: QuoteComparisonRow[] = list.map((quote) => {
    const totals = quoteTotals(rfq, quote);
    return {
      vendorName: text(quote.vendorName),
      total: totals.total,
      complete: totals.complete,
      deliveryDays: Number.isFinite(Number(quote.deliveryDays)) ? Number(quote.deliveryDays) : null,
      missingPrices: totals.missingPrices,
    };
  });

  rows.sort((left, right) => {
    if (left.complete !== right.complete) return left.complete ? -1 : 1;
    if (left.total === null && right.total === null) return left.vendorName.localeCompare(right.vendorName);
    if (left.total === null) return 1;
    if (right.total === null) return -1;
    return left.total - right.total;
  });

  const completeTotals = rows.filter((row) => row.complete && row.total !== null).map((row) => row.total as number);
  const lowestTotal = completeTotals.length ? Math.min(...completeTotals) : null;
  const highestTotal = completeTotals.length ? Math.max(...completeTotals) : null;

  return {
    rows,
    lowestTotal,
    highestTotal,
    savings: lowestTotal !== null && highestTotal !== null ? Math.round((highestTotal - lowestTotal) * 100) / 100 : 0,
    completeCount: completeTotals.length,
    incompleteCount: rows.length - completeTotals.length,
  };
}

export interface DemandRow {
  description: string;
  unit: string;
  quantity: number;
  rfqCount: number;
}

/** Combine open RFQs into one demand list for the institution. */
export function aggregateMarketDemand(rfqs: MarketRfq[]): DemandRow[] {
  const map = new Map<string, DemandRow>();
  for (const rfq of Array.isArray(rfqs) ? rfqs : []) {
    if (rfq?.status && rfq.status !== 'Open') continue;
    for (const item of rfq?.items || []) {
      const description = text(item.description);
      if (!description) continue;
      const unit = text(item.unit) || 'unit';
      const key = `${description.toLowerCase()}|${unit.toLowerCase()}`;
      const row = map.get(key) || { description, unit, quantity: 0, rfqCount: 0 };
      row.quantity += Number(item.quantity) || 0;
      row.rfqCount += 1;
      map.set(key, row);
    }
  }
  return Array.from(map.values()).sort((left, right) => right.quantity - left.quantity);
}
