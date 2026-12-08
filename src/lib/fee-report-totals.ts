/**
 * SGPC Ledger — Fee report column totals
 * ─────────────────────────────────────────────────────────────────────────────
 * Single source of truth for the TOTAL row at the bottom of every fee report
 * (on screen, in PDF and in Excel). Totals are derived from the rows actually
 * being displayed or exported, and only money columns are summed so counts,
 * percentages, dates and identifiers are never added together.
 */

/** Strips currency symbols, thousands separators and stray units. */
export function toFeeNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (value === null || value === undefined) return 0;
  const cleaned = String(value)
    .replace(/[₹,$\s]/g, '')
    .replace(/%$/, '')
    .replace(/,/g, '')
    .trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') return 0;
  const parsed = Number(cleaned.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * True when a column holds money that should be added into the report total.
 * Rates, counts, identifiers, dates and labels are deliberately excluded.
 */
export function isFeeMoneyColumn(header: string): boolean {
  const h = String(header || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!h) return false;

  // Percentages and rates are ratios, not money.
  if (/recovery|percent|rate\b|%/.test(h)) return false;
  if (/ਰਿਕਵਰੀ|ਪ੍ਰਤੀਸ਼ਤ|ਦਰ|%/.test(h)) return false;

  // Counts, serial numbers and record tallies.
  if (/(^|\b)(s\.? ?no\.?|sr\.? ?no\.?|serial|count|strength|enrolled|receipts?( no)?|no\. of|numbers?)(\b|$)/.test(h)) {
    return false;
  }

  // Gurmukhi counts (ਗਿਣਤੀ = count, ਸੰਖਿਆ = number, ਵਿਦਿਆਰਥੀ = students)
  // and serial columns are tallies, never money.
  if (/ਗਿਣਤੀ|ਸੰਖਿਆ|ਲੜੀ|ਕ੍ਰਮ|ਵਿਦਿਆਰਥੀ\s*$/.test(h)) {
    return false;
  }

  // Labels, identifiers, dates and categorical values.
  if (/date|month|year|class|section|name|status|mode|type|route|stop|category|head|particular|purpose|remark|contact|phone|address|ref|id\b|transaction|structure|audit|discount\s*\/|concession\s*\//.test(h)) {
    return false;
  }

  // Gurmukhi labels, identifiers and dates (ਮਿਤੀ ਦਰਜ/ਤਾਰੀਖ = date, ਜਮਾਤ = class,
  // ਨਾਮ = name, ਵਿਦਿਆਰਥੀ ਸਖਸ਼ = students, ਸਥਿਤੀ = status, ਸਿਰਲੇਖ = heading).
  if (/ਮਿਤੀ|ਤਾਰੀਖ|ਮਹੀਨਾ|ਸਾਲ|ਜਮਾਤ|ਕਲਾਸ|ਸੈਕਸ਼ਨ|ਨਾਮ|ਸਥਿਤੀ|ਸਟੇਟਸ|ਕਿਸਮ|ਰੂਟ|ਸ਼੍ਰੇਣੀ|ਵੇਰਵਾ|ਟਿੱਪਣੀ|ਸੰਪਰਕ|ਫ਼ੋਨ|ਪਤਾ|ਸੰਦਰਭ|ਹਵਾਲਾ|ਸਿਰਲੇਖ|ਬਣਤਰ|ਲੇਖਾ-ਜੋਖਾ|ਆਡਿਟ/.test(h)) {
    return false;
  }

  return /amount|fee|demand|expected|collect|paid|balance|due|outstanding|concession|discount|fine|charges|total|inr|₹|rupee|annual|monthly charge|estimate|arrears|ਫੀਸ|ਫ਼ੀਸ|ਬਕਾਇਆ|ਵਸੂਲ|ਕੁੱਲ|ਕੁੱਲ ਜੋੜ|ਜੋੜ|ਰਕਮ|ਮੁਆਫ|ਛੂਟ|ਜੁਰਮਾਨਾ|ਅਦਾਇਗੀ|ਕੈਰੀਓਵਰ|ਸ਼ੇਸ਼|ਤਨਖਾਹ|ਤਨਖ਼ਾਹ|ਖਰਚ/.test(h);
}

/**
 * True when a column holds an additive integer tally (e.g. Enrolled Strength)
 * that should be summed in the TOTAL row without currency formatting.
 */
export function isFeeCountColumn(header: string): boolean {
  const h = String(header || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!h || isFeeMoneyColumn(h)) return false;
  if (/^(enrolled strength|strength|students|student count|enrolled|receipt count|total students)$/.test(h)) return true;
  return /ਗਿਣਤੀ|ਸੰਖਿਆ|^ਵਿਦਿਆਰਥੀ$|^ਕੁੱਲ ਵਿਦਿਆਰਥੀ$|^ਵਿਦਿਆਰਥੀਆਂ ਦੀ ਗਿਣਤੀ$/.test(h);
}

/**
 * Re-indexes positional report rows so every cell stays under its own column
 * after a saved template hides, renames or reorders columns. Keyed rows are
 * returned untouched because they already carry their column id.
 */
export function remapReportRowsToColumns<T extends { id: string }>(
  sourceColumns: T[],
  targetColumns: T[],
  rows: Array<Record<string, any> | any[]>,
): Array<Record<string, any> | any[]> {
  const indexById = new Map(sourceColumns.map((column, index) => [column.id, index]));
  return rows.map((row) => {
    if (!Array.isArray(row)) return row;
    return targetColumns.map((column) => {
      const index = indexById.get(column.id);
      return index === undefined ? '' : row[index] ?? '';
    });
  });
}

export interface FeeColumnTotals {
  /** Per-column totals aligned with the headers; 0 for non-money columns. */
  columnTotals: number[];
  /** Which columns are summable money columns. */
  additive: boolean[];
  /** Sum of every money column total. */
  grandTotal: number;
  /** Indexes of money columns. */
  moneyColumnIndexes: number[];
}

export function computeFeeColumnTotals(
  headers: string[],
  rows: Array<Array<string | number>>,
): FeeColumnTotals {
  const safeHeaders = Array.isArray(headers) ? headers : [];
  const additive = safeHeaders.map((header) => isFeeMoneyColumn(header));
  const columnTotals = safeHeaders.map(() => 0);

  (rows || []).forEach((row) => {
    if (!Array.isArray(row)) return;
    additive.forEach((isMoney, index) => {
      if (!isMoney) return;
      columnTotals[index] += toFeeNumber(row[index]);
    });
  });

  const moneyColumnIndexes = additive.reduce<number[]>((acc, isMoney, index) => {
    if (isMoney) acc.push(index);
    return acc;
  }, []);

  return {
    columnTotals,
    additive,
    grandTotal: columnTotals.reduce((sum, value) => sum + value, 0),
    moneyColumnIndexes,
  };
}

/**
 * Keyed totals row for the shared PDF/Excel builders. Keying by column id keeps
 * the totals aligned when a school template hides or reorders columns.
 */
export function buildFeeTotalsById(
  columns: Array<{ id: string; header: string }>,
  rows: Array<Array<string | number>>,
  label = 'TOTAL',
): Record<string, number | string> | undefined {
  const headers = columns.map((column) => column.header);
  const totals = computeFeeColumnTotals(headers, rows);
  const countFlags = headers.map((header) => isFeeCountColumn(header));
  const hasCounts = countFlags.some(Boolean);
  if (!totals.moneyColumnIndexes.length && !hasCounts) return undefined;

  const result: Record<string, number | string> = {};
  columns.forEach((column, index) => {
    if (index === 0) result[column.id] = label;
    if (totals.additive[index]) {
      result[column.id] = totals.columnTotals[index];
    } else if (countFlags[index]) {
      result[column.id] = (rows || []).reduce((sum, row) => sum + toFeeNumber(Array.isArray(row) ? row[index] : 0), 0);
    }
  });

  // Populate weighted Recovery Rate % in the TOTAL row when both demand & collected exist
  const recoveryIdx = headers.findIndex((h) => /recovery\s*rate|recovery\s*%/i.test(h));
  if (recoveryIdx >= 0) {
    const derived = deriveFeeReportStats(headers, totals);
    if (derived.totalDemand && derived.totalDemand > 0 && derived.totalCollected !== undefined) {
      const pct = Math.round((derived.totalCollected / derived.totalDemand) * 100);
      result[columns[recoveryIdx].id] = `${pct}%`;
    }
  }
  return result;
}

/**
 * Maps the report's money columns onto the headline demand / collected /
 * outstanding figures so filtered summaries stay consistent with the total row.
 */
export function deriveFeeReportStats(
  headers: string[],
  totals: FeeColumnTotals,
): { totalDemand?: number; totalCollected?: number; totalOutstanding?: number } {
  const findTotal = (pattern: RegExp, exclude?: RegExp): number | undefined => {
    const index = headers.findIndex((header, position) => {
      if (!totals.additive[position]) return false;
      if (exclude && exclude.test(header)) return false;
      return pattern.test(header);
    });
    return index >= 0 ? totals.columnTotals[index] : undefined;
  };

  return {
    totalDemand: findTotal(/demand|expected|collectible|billed/i),
    totalCollected: findTotal(/collect|realized|paid|receipts recorded/i, /balance|due|outstanding/i),
    totalOutstanding: findTotal(/balance|outstanding|dues/i),
  };
}
