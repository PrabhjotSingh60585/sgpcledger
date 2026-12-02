import type { PdfCustomSettings } from '@/lib/report-designer/template-types';
import { parseNumericValue } from './report-formatters';
import type { ReportTableData, UniversalReportPayload } from './report-types';

type Row = ReportTableData['rows'][number];

function readCell(row: Row, id: string, index: number): unknown {
  return Array.isArray(row) ? row[index] : row[id];
}

function empty(value: unknown): boolean {
  return value == null || (typeof value === 'string' && value.trim() === '');
}

function zeroOrBlank(value: unknown): boolean {
  return empty(value) || (typeof value === 'number' && value === 0) ||
    (typeof value === 'string' && /^\s*(?:₹|Rs\.?\s*)?[+-]?0+(?:[.,]0+)*\s*$/i.test(value));
}

export function applyPdfReportLayout(
  source: UniversalReportPayload,
  settings?: Partial<PdfCustomSettings>,
  hideZeroBalance = source.metadata.pdfCustomization?.hideZeroBalance || false,
): UniversalReportPayload {
  const { columns: columnSettings, signatories, ...settingsWithoutColumns } = settings ?? {};
  const pdfCustomization = {
    ...source.metadata.pdfCustomization,
    ...settingsWithoutColumns,
    hideZeroBalance,
  };
  const { tableData } = source;
  const sourceColumns = tableData.columns.map((column, index) => ({ column, index }));
  const balanceColumns = sourceColumns.filter(({ column }) =>
    /balance|outstanding|availablefunds|closingfunds/i.test(`${column.id} ${column.header}`.replace(/[ _-]/g, '')),
  );
  const rows = hideZeroBalance && balanceColumns.length
    ? tableData.rows.filter((row) => !balanceColumns.every(({ column, index }) => zeroOrBlank(readCell(row, column.id, index))))
    : tableData.rows;
  let visibleColumns = sourceColumns;
  if (columnSettings?.length) {
    const origins = new Map(sourceColumns.map((entry) => [entry.column.id, entry]));
    const matching = [...columnSettings].sort((a, b) => a.order - b.order).flatMap((setting) => {
      const origin = origins.get(setting.id);
      if (!origin || !setting.visible) return [];
      return [{
        index: origin.index,
        column: {
          ...origin.column,
          header: setting.customHeader || origin.column.header,
          align: setting.align ?? origin.column.align,
          width: setting.width || origin.column.width,
        },
      }];
    });
    if (matching.length) visibleColumns = matching;
  }
  if (pdfCustomization.hideEmptyColumns) {
    const occupied = visibleColumns.filter(({ column, index }) =>
      rows.some((row) => !empty(readCell(row, column.id, index))) ||
      (tableData.totalsRow && !empty(readCell(tableData.totalsRow, column.id, index))),
    );
    if (occupied.length) visibleColumns = occupied;
  }

  const project = (row: Row): Row => Array.isArray(row)
    ? visibleColumns.map(({ index }) => row[index])
    : row;
  let totalsRow = tableData.totalsRow ? project(tableData.totalsRow) : undefined;
  if (pdfCustomization.showGrandTotals === false) {
    totalsRow = undefined;
  } else if (pdfCustomization.showGrandTotals === true && !totalsRow && tableData.rows.length) {
    const numericColumns = visibleColumns.filter(({ column }) => column.type === 'currency' || column.type === 'number');
    if (numericColumns.length) {
      totalsRow = Object.fromEntries(numericColumns.map(({ column, index }) => [
        column.id,
        tableData.rows.reduce((total, row) => total + parseNumericValue(readCell(row, column.id, index)), 0),
      ]));
    }
  }

  return {
    ...source,
    orientation: settings?.orientation && settings.orientation !== 'auto' ? settings.orientation : source.orientation,
    tableData: { ...tableData, rows: rows.map(project), columns: visibleColumns.map(({ column }) => column), totalsRow },
    metadata: {
      ...source.metadata,
      title: settings?.reportTitle?.trim() || source.metadata.title,
      subtitle: settings?.reportSubtitle?.trim() || source.metadata.subtitle,
      watermarkText: settings?.watermarkText ?? source.metadata.watermarkText,
      signatories: signatories?.map(({ title, name, designation }) => ({ title, name, designation })) ?? source.metadata.signatories,
      pdfCustomization,
    },
  };
}
