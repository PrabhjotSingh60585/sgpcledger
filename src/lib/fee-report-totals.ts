import type { ReportColumn } from '@/lib/reporting/report-types';

/** Converts display values for filtering and presentation; calculation paths validate separately. */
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
 * Legacy label helpers remain for display/filter affordances only. Financial
 * aggregation must use each report column's explicit type and aggregation.
 */
export function isFeeMoneyColumn(header: string): boolean {
  const h = String(header || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!h) return false;
  if (/recovery|percent|rate\b|%|ਰਿਕਵਰੀ|ਪ੍ਰਤੀਸ਼ਤ|ਦਰ/.test(h)) return false;
  if (/(^|\b)(s\.? ?no\.?|sr\.? ?no\.?|serial|count|strength|enrolled|receipts?( no)?|no\. of|numbers?)(\b|$)/.test(h)) return false;
  if (/ਗਿਣਤੀ|ਸੰਖਿਆ|ਲੜੀ|ਕ੍ਰਮ|ਵਿਦਿਆਰਥੀ\s*$/.test(h)) return false;
  if (/date|month|year|class|section|name|status|mode|type|route|stop|category|head|particular|purpose|remark|contact|phone|address|ref|id\b|transaction|structure|audit|discount\s*\/|concession\s*\//.test(h)) return false;
  if (/ਮਿਤੀ|ਤਾਰੀਖ|ਮਹੀਨਾ|ਸਾਲ|ਜਮਾਤ|ਕਲਾਸ|ਸੈਕਸ਼ਨ|ਨਾਮ|ਸਥਿਤੀ|ਸਟੇਟਸ|ਕਿਸਮ|ਰੂਟ|ਸ਼੍ਰੇਣੀ|ਵੇਰਵਾ|ਟਿੱਪਣੀ|ਸੰਪਰਕ|ਫ਼ੋਨ|ਪਤਾ|ਸੰਦਰਭ|ਹਵਾਲਾ|ਸਿਰਲੇਖ|ਬਣਤਰ|ਲੇਖਾ-ਜੋਖਾ|ਆਡਿਟ/.test(h)) return false;
  return /amount|fee|demand|expected|collect|paid|balance|due|outstanding|concession|discount|fine|charges|total|inr|₹|rupee|annual|monthly charge|estimate|arrears|ਫੀਸ|ਫ਼ੀਸ|ਬਕਾਇਆ|ਵਸੂਲ|ਕੁੱਲ|ਕੁੱਲ ਜੋੜ|ਜੋੜ|ਰਕਮ|ਮੁਆਫ|ਛੂਟ|ਜੁਰਮਾਨਾ|ਅਦਾਇਗੀ|ਕੈਰੀਓਵਰ|ਸ਼ੇਸ਼|ਤਨਖਾਹ|ਤਨਖ਼ਾਹ|ਖਰਚ/.test(h);
}

export function isFeeCountColumn(header: string): boolean {
  const h = String(header || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!h || isFeeMoneyColumn(h)) return false;
  if (/^(enrolled strength|strength|students|student count|enrolled|receipt count|total students)$/.test(h)) return true;
  return /ਗਿਣਤੀ|ਸੰਖਿਆ|^ਵਿਦਿਆਰਥੀ$|^ਕੁੱਲ ਵਿਦਿਆਰਥੀ$|^ਵਿਦਿਆਰਥੀਆਂ ਦੀ ਗਿਣਤੀ$/.test(h);
}

export function remapReportRowsToColumns<T extends { id: string }>(
  sourceColumns: T[],
  targetColumns: T[],
  rows: Array<Record<string, unknown> | any[]>,
): Array<Record<string, unknown> | any[]> {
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
  columnTotals: number[];
  additive: boolean[];
  moneyColumnIndexes: number[];
  countColumnIndexes: number[];
  invalidValueCount: number;
}

function parseFeeNumber(value: unknown, type?: string): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  let cleaned = value.trim();
  if (!cleaned || cleaned === '-' || cleaned === '—') return undefined;
  cleaned = cleaned.replace(/^(?:₹|INR|Rs\.?)\s*/i, '').replace(/,/g, '').trim();
  if (type === 'percentage') cleaned = cleaned.replace(/%$/, '').trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)) return undefined;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function computeFeeColumnTotals(
  columns: readonly ReportColumn[],
  rows: readonly unknown[][],
): FeeColumnTotals {
  const safeColumns = Array.isArray(columns) ? columns : [];
  const columnTotals = safeColumns.map(() => 0);
  const additive = safeColumns.map(column =>
    (column.aggregation === 'sum' || column.aggregation === 'count') &&
    (column.type === 'currency' || column.type === 'number'),
  );
  const moneyColumnIndexes: number[] = [];
  const countColumnIndexes: number[] = [];
  let invalidValueCount = 0;

  safeColumns.forEach((column, index) => {
    if (column.aggregation === 'sum' && column.type === 'currency') moneyColumnIndexes.push(index);
    if (column.aggregation === 'count' && column.type === 'number') countColumnIndexes.push(index);
  });

  for (const row of rows || []) {
    if (!Array.isArray(row)) {
      invalidValueCount += additive.filter(Boolean).length;
      continue;
    }
    additive.forEach((shouldAdd, index) => {
      if (!shouldAdd) return;
      const value = parseFeeNumber(row[index], safeColumns[index].type);
      if (value === undefined ||
          (safeColumns[index].aggregation === 'count' && (!Number.isSafeInteger(value) || value < 0))) {
        invalidValueCount += 1;
        return;
      }
      columnTotals[index] += value;
    });
  }

  return { columnTotals, additive, moneyColumnIndexes, countColumnIndexes, invalidValueCount };
}

export function buildFeeTotalsById(
  columns: readonly ReportColumn[],
  rows: readonly unknown[][],
  label = 'TOTAL',
): Record<string, number | string> | undefined {
  const totals = computeFeeColumnTotals(columns, rows);
  if (totals.invalidValueCount > 0) return undefined;
  if (!totals.moneyColumnIndexes.length && !totals.countColumnIndexes.length) return undefined;

  const result: Record<string, number | string> = {};
  const labelColumn = columns.find((_, index) => !totals.additive[index]);
  if (labelColumn) result[labelColumn.id] = label;
  columns.forEach((column, index) => {
    if (totals.additive[index]) result[column.id] = totals.columnTotals[index];
  });

  const demandIndex = columns.findIndex(column => column.financialRole === 'demand');
  const collectedIndex = columns.findIndex(column => column.financialRole === 'collected');
  if (demandIndex >= 0 && collectedIndex >= 0 && totals.columnTotals[demandIndex] > 0) {
    columns.forEach((column) => {
      if (column.financialRole === 'recoveryRate') {
        result[column.id] = `${Math.round((totals.columnTotals[collectedIndex] / totals.columnTotals[demandIndex]) * 100)}%`;
      }
    });
  }
  return result;
}

export function deriveFeeReportStats(
  columns: readonly ReportColumn[],
  totals: FeeColumnTotals,
): { totalDemand?: number; totalCollected?: number; totalOutstanding?: number } {
  if (totals.invalidValueCount > 0) return {};
  const totalForRole = (role: ReportColumn['financialRole']): number | undefined => {
    const index = columns.findIndex(column => column.financialRole === role);
    return index >= 0 ? totals.columnTotals[index] : undefined;
  };
  const totalDemand = totalForRole('demand');
  const totalCollected = totalForRole('collected');
  const explicitOutstanding = totalForRole('outstanding');

  return {
    totalDemand,
    totalCollected,
    totalOutstanding: explicitOutstanding ??
      (totalDemand !== undefined && totalCollected !== undefined
        ? Math.max(0, totalDemand - totalCollected)
        : undefined),
  };
}
