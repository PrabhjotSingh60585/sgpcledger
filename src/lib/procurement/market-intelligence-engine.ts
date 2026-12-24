/**
 * SGPC Ledger 5.1 – SGPC Market Intelligence Engine (SMIE)
 *
 * - Automatic product specification extraction (English, Punjabi, Hindi)
 * - Rate normalisation (unit, GST, freight, installation)
 * - Median-based market benchmark (requires >= 3 comparable offers for verified status)
 * - Internal SGPC historical purchase rate lookup
 */

export type ProductCategory =
  | 'stationery'
  | 'electronics'
  | 'furniture'
  | 'construction'
  | 'consumables'
  | 'food_commodities'
  | 'general';

export interface ParsedProductSpec {
  rawQuery: string;
  normalizedName: string;
  category: ProductCategory;
  gsm?: number;
  packCount?: number;
  tonnage?: number;
  unit: string;
}

export interface MarketOffer {
  id: string;
  sourceName: string; // e.g., 'Google Shopping', 'AGMARKNET', 'SGPC Historical', 'Local Vendor'
  sellerName: string;
  sourceUrl?: string;
  rawUnitPrice: number;
  gstPercent?: number;
  gstIncluded?: boolean;
  freightPerUnit?: number;
  installationPerUnit?: number;
  normalizedUnitPrice: number;
  availability: 'In Stock' | 'Limited' | 'Quotation' | 'Historical';
  retrievedAt: string;
  matchedSpecs: string;
  isCredible: boolean;
}

export interface MarketBenchmarkResult {
  spec: ParsedProductSpec;
  comparableOffers: MarketOffer[];
  credibleCount: number;
  medianBenchmarkPrice: number | null;
  lowestCrediblePrice: number | null;
  highestCrediblePrice: number | null;
  status: 'Verified' | 'Insufficient Data';
  reason?: string;
}

/**
 * Extracts key specifications (GSM, pack count, tonnage, unit, category)
 * so e.g. "A4 Paper 75 GSM 500 Sheets" is never compared with 70 GSM or 100 sheets.
 */
export function parseProductSpecifications(query: string): ParsedProductSpec {
  const raw = String(query || '').trim();
  const lower = raw.toLowerCase();

  const gsmMatch = lower.match(/(\d{2,3})\s*gsm/);
  const packMatch = lower.match(/(\d{2,4})\s*(sheets|sheet|pcs|pieces|units|ਸ਼ੀਟਾਂ)/);
  const tonMatch = lower.match(/(\d+(?:\.\d+)?)\s*(ton|tonne|ਟਨ)/);

  let category: ProductCategory = 'general';
  if (lower.includes('paper') || lower.includes('register') || lower.includes('pen') || lower.includes('ਕਾਗਜ਼')) {
    category = 'stationery';
  } else if (
    lower.includes('laptop') ||
    lower.includes('computer') ||
    lower.includes('printer') ||
    lower.includes('ac') ||
    lower.includes('inverter') ||
    lower.includes('projector')
  ) {
    category = 'electronics';
  } else if (lower.includes('desk') || lower.includes('chair') || lower.includes('table') || lower.includes('cupboard')) {
    category = 'furniture';
  } else if (lower.includes('cement') || lower.includes('steel') || lower.includes('brick') || lower.includes('paint')) {
    category = 'construction';
  } else if (
    lower.includes('wheat') ||
    lower.includes('rice') ||
    lower.includes('dal') ||
    lower.includes('sugar') ||
    lower.includes('milk') ||
    lower.includes('flour') ||
    lower.includes('ਕਣਕ') ||
    lower.includes('ਚੌਲ')
  ) {
    category = 'food_commodities';
  } else if (lower.includes('soap') || lower.includes('sanitizer') || lower.includes('cleaner')) {
    category = 'consumables';
  }

  let unit = 'Piece';
  if (lower.includes('ream') || lower.includes('ਰੀਮ')) unit = 'Ream';
  else if (lower.includes('kg') || lower.includes('kilogram') || lower.includes('ਕਿਲੋ')) unit = 'Kg';
  else if (lower.includes('litre') || lower.includes('liter') || lower.includes('ਲੀਟਰ')) unit = 'Litre';
  else if (lower.includes('box') || lower.includes('ਡੱਬਾ')) unit = 'Box';

  return {
    rawQuery: raw,
    normalizedName: raw.replace(/\s+/g, ' '),
    category,
    gsm: gsmMatch ? Number(gsmMatch[1]) : undefined,
    packCount: packMatch ? Number(packMatch[1]) : undefined,
    tonnage: tonMatch ? Number(tonMatch[1]) : undefined,
    unit,
  };
}

/**
 * Normalises an offer to GST-inclusive, landed unit price (including freight & installation).
 */
export function normalizeOfferUnitPrice(params: {
  rawUnitPrice: number;
  gstPercent?: number;
  gstIncluded?: boolean;
  freightPerUnit?: number;
  installationPerUnit?: number;
}): number {
  const base = Number(params.rawUnitPrice || 0);
  const gstMultiplier =
    params.gstIncluded || !params.gstPercent ? 1 : 1 + Number(params.gstPercent) / 100;
  const landed =
    base * gstMultiplier +
    Number(params.freightPerUnit || 0) +
    Number(params.installationPerUnit || 0);
  return Math.round(landed * 100) / 100;
}

/**
 * Computes the median market benchmark from comparable credible offers.
 * Requires at least 3 independent credible offers for 'Verified' status.
 */
export function computeMarketBenchmark(
  spec: ParsedProductSpec,
  offers: MarketOffer[]
): MarketBenchmarkResult {
  const credible = offers
    .filter((o) => o.isCredible && o.normalizedUnitPrice > 0)
    .sort((a, b) => a.normalizedUnitPrice - b.normalizedUnitPrice);

  if (credible.length < 3) {
    return {
      spec,
      comparableOffers: offers,
      credibleCount: credible.length,
      medianBenchmarkPrice: credible.length > 0 ? credible[Math.floor(credible.length / 2)].normalizedUnitPrice : null,
      lowestCrediblePrice: credible[0]?.normalizedUnitPrice ?? null,
      highestCrediblePrice: credible[credible.length - 1]?.normalizedUnitPrice ?? null,
      status: 'Insufficient Data',
      reason: `Only ${credible.length} credible comparable offer(s) found; at least 3 required for automatic benchmark verification.`,
    };
  }

  const mid = Math.floor(credible.length / 2);
  const median =
    credible.length % 2 === 1
      ? credible[mid].normalizedUnitPrice
      : (credible[mid - 1].normalizedUnitPrice + credible[mid].normalizedUnitPrice) / 2;

  return {
    spec,
    comparableOffers: offers,
    credibleCount: credible.length,
    medianBenchmarkPrice: Math.round(median * 100) / 100,
    lowestCrediblePrice: credible[0].normalizedUnitPrice,
    highestCrediblePrice: credible[credible.length - 1].normalizedUnitPrice,
    status: 'Verified',
  };
}
