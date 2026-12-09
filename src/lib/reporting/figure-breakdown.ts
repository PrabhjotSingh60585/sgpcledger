/**
 * Figure breakdown — traces one displayed report total back to the rows that build it.
 *
 * The value shown in the TOTAL row and the value shown here come from the same rows,
 * so a reader can always see which records produced a figure. No AI, no new query.
 */

import { isFeeMoneyColumn, toFeeNumber } from '@/lib/fee-report-totals';

export interface FigureComponent {
  /** 1-based position of the row in the displayed report. */
  rowNumber: number;
  /** Identifier of the source record taken from the same row. */
  reference: string;
  value: number;
}

export interface FigureBreakdown {
  title: string;
  columnLabel: string;
  formula: string;
  total: number;
  components: FigureComponent[];
  countedRows: number;
  emptyRows: number;
  matchesTotal: boolean;
  difference: number;
}

const REFERENCE_PATTERNS: RegExp[] = [
  /receipt\s*(no|number)\b/i,
  /voucher\s*(no|number)\b/i,
  /adm(ission)?\s*no\b/i,
  /roll\s*(no|number)?\b/i,
  /invoice\b/i,
  /cheque\s*(no|number)?\b/i,
  /transaction\s*(id|no)\b/i,
  /(^|\s)id\b/i,
  /particular/i,
  /student/i,
  /^name$/i,
];

/** Picks the column that best identifies the source record behind a row. */
export function pickReferenceColumn(headers: string[]): number {
  const safe = Array.isArray(headers) ? headers : [];
  for (const pattern of REFERENCE_PATTERNS) {
    const index = safe.findIndex((header) => pattern.test(String(header || '').trim()));
    if (index >= 0) return index;
  }
  return 0;
}

export const AMOUNT_MATCH_TOLERANCE = 0.01;

/**
 * Builds the breakdown for one money column of a report.
 * Returns null when the column does not hold money or is out of range.
 */
export function buildFigureBreakdown(input: {
  title: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  columnIndex: number;
  total: number;
}): FigureBreakdown | null {
  const headers = Array.isArray(input.headers) ? input.headers : [];
  const index = Number(input.columnIndex);
  if (!Number.isInteger(index) || index < 0 || index >= headers.length) return null;

  const columnLabel = String(headers[index] || '').trim();
  if (!isFeeMoneyColumn(columnLabel)) return null;

  const rows = Array.isArray(input.rows) ? input.rows : [];
  const referenceIndex = pickReferenceColumn(headers);
  const components: FigureComponent[] = [];
  let emptyRows = 0;

  rows.forEach((row, position) => {
    if (!Array.isArray(row)) return;
    const raw = String(row[index] ?? '').trim();
    if (!raw || raw === '-' || raw === '—') {
      emptyRows += 1;
      return;
    }
    const referenceRaw = String(row[referenceIndex] ?? '').trim();
    components.push({
      rowNumber: position + 1,
      reference: referenceRaw && referenceRaw !== '—' ? referenceRaw : `Row ${position + 1}`,
      value: toFeeNumber(row[index]),
    });
  });

  const sum = components.reduce((total, component) => total + component.value, 0);
  const total = Number.isFinite(input.total) ? input.total : 0;
  const difference = Math.round((total - sum) * 100) / 100;

  const formula = components.length
    ? `Sum of ${components.length} row${components.length === 1 ? '' : 's'} in column “${columnLabel}”` +
      (emptyRows > 0 ? `; ${emptyRows} row${emptyRows === 1 ? '' : 's'} carry no value` : '')
    : `No row in column “${columnLabel}” carries a value`;

  return {
    title: input.title,
    columnLabel,
    formula,
    total,
    components,
    countedRows: components.length,
    emptyRows,
    matchesTotal: Math.abs(difference) < AMOUNT_MATCH_TOLERANCE,
    difference,
  };
}

/** Explains a derived recovery-rate figure with its two source totals. */
export function buildRecoveryRateFigure(input: {
  collected: number;
  demand: number;
  collectedLabel?: string;
  demandLabel?: string;
}): { value: number; formula: string } {
  const collected = Number.isFinite(input.collected) ? input.collected : 0;
  const demand = Number.isFinite(input.demand) ? input.demand : 0;
  const collectedLabel = input.collectedLabel || 'Collected';
  const demandLabel = input.demandLabel || 'Demand';
  if (demand <= 0) {
    return { value: 0, formula: `${demandLabel} is zero, so no recovery rate is computed` };
  }
  return {
    value: Math.round(Math.min(100, (collected / demand) * 100)),
    formula: `${collectedLabel} ÷ ${demandLabel} × 100`,
  };
}
