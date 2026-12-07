import type { ReportColumn, ReportTableData } from './report-types';

type ColumnSetting = {
  id: string;
  order: number;
  visible: boolean;
  customHeader?: string;
  align?: ReportColumn['align'];
  width?: number;
};

export type ColumnEntry = { column: ReportColumn; index: number; visible: boolean };

export function resolveReportColumns(columns: ReportColumn[], settings: readonly ColumnSetting[] = [], locked = false): ColumnEntry[] {
  const configured = new Map<string, ColumnSetting>();
  for (const setting of settings) if (!configured.has(setting.id)) configured.set(setting.id, setting);
  const entries = columns.map((column, index) => {
    const setting = configured.get(column.id);
    return {
      index,
      visible: locked || setting?.visible !== false,
      column: {
        ...column,
        header: (!locked && setting?.customHeader) || column.header,
        align: setting?.align ?? column.align,
        width: Number.isFinite(setting?.width) && Number(setting?.width) > 0 ? setting?.width : column.width,
      },
    };
  });
  if (!locked) entries.sort((a, b) => {
    const order = (entry: ColumnEntry) => {
      const value = configured.get(entry.column.id)?.order;
      return Number.isFinite(value) ? Number(value) : Infinity;
    };
    return (order(a) - order(b)) || a.index - b.index;
  });
  if (!entries.some((entry) => entry.visible)) entries.forEach((entry) => { entry.visible = true; });
  return entries;
}

export function readReportCell(row: ReportTableData['rows'][number], column: ReportColumn, index: number): unknown {
  return Array.isArray(row) ? row[index] : row[column.id];
}

export function projectReportColumns(data: ReportTableData, entries: ColumnEntry[]): ReportTableData {
  const visible = entries.filter((entry) => entry.visible);
  const project = (row: ReportTableData['rows'][number]) => Array.isArray(row)
    ? visible.map(({ index }) => row[index]) : row;
  return {
    ...data,
    columns: visible.map(({ column }) => column),
    rows: data.rows.map(project),
    totalsRow: data.totalsRow ? project(data.totalsRow) : undefined,
  };
}

/** Unknown, missing, and non-numeric values must not turn into a zero balance. */
export function reportNumericValue(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  let text = value.trim().replace(/^(?:₹|Rs\.?|INR)\s*/i, '').trim();
  if (/^\(.*\)$/.test(text)) text = '-' + text.slice(1, -1);
  if (!/^[+-]?(?:\d+|\d{1,3}(?:(?:,\d{2})*|(?:,\d{3})*),\d{3})(?:\.\d+)?$/.test(text)) return undefined;
  const number = Number(text.replace(/,/g, ''));
  return Number.isFinite(number) ? number : undefined;
}

/** Respect weights without shrinking any column below a readable minimum.
 * If the minimum does not fit, use horizontal continuation pages instead. */
export function planReportColumnWidths(columns: ReportColumn[], printableWidth: number, scale: number, widthScale: number) {
  const available = Math.max(1, printableWidth);
  const minimums = columns.map((col) => Math.min(available, Math.max(24, (col.type === 'currency' ? 68 : 44) * scale)));
  const weights = columns.map((col) => Number.isFinite(col.width) && Number(col.width) > 0 ? Number(col.width)
    : Math.max(col.type === 'currency' ? 22 : 8, col.header.length));
  const totalMinimum = minimums.reduce((sum, value) => sum + value, 0);
  const totalWeight = weights.reduce((sum, value) => sum + value, 0) || 1;
  const extra = Math.max(0, available * widthScale - totalMinimum);
  const widths = minimums.map((minimum, index) => Math.min(available, minimum + extra * weights[index] / totalWeight));
  const horizontalPageBreak = widths.reduce((sum, value) => sum + value, 0) > available + 0.01;
  const repeatFirstColumn = horizontalPageBreak && widths.length > 1 && widths.slice(1).every((width) => width + widths[0] <= available + 0.01);
  return { widths, horizontalPageBreak, repeatFirstColumn };
}
