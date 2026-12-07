import type { PdfCustomSettings } from '@/lib/report-designer/template-types';
import type { ReportTableData, UniversalReportPayload } from './report-types';

import { projectReportColumns, reportNumericValue, resolveReportColumns } from './report-column-layout';

type Row = ReportTableData['rows'][number];

function readCell(row: Row, id: string, index: number): unknown {
  return Array.isArray(row) ? row[index] : row[id];
}

function empty(value: unknown): boolean {
  return value == null || (typeof value === 'string' && value.trim() === '');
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
  const rows = !source.snapshot && hideZeroBalance && balanceColumns.length
    ? tableData.rows.filter((row) => !balanceColumns.every(({ column, index }) => reportNumericValue(readCell(row, column.id, index)) === 0))
    : tableData.rows;
  let visibleColumns = resolveReportColumns(tableData.columns, columnSettings, Boolean(source.snapshot)).filter((entry) => entry.visible);
  if (!source.snapshot && pdfCustomization.hideEmptyColumns) {
    const occupied = visibleColumns.filter(({ column, index }) =>
      rows.some((row) => !empty(readCell(row, column.id, index))) ||
      (tableData.totalsRow && !empty(readCell(tableData.totalsRow, column.id, index))),
    );
    if (occupied.length) visibleColumns = occupied;
  }

  const projected = projectReportColumns({ ...tableData, rows }, visibleColumns);
  if (!source.snapshot && (pdfCustomization.showGrandTotals === false || rows.length !== tableData.rows.length)) {
    projected.totalsRow = undefined;
  }
  const title = settings?.reportTitle?.trim() || source.metadata.title;
  const editedTitle = Boolean(source.snapshot && title !== source.metadata.title);

  return {
    ...source,
    orientation: settings?.orientation ?? source.orientation ?? source.metadata.pdfCustomization?.orientation,
    tableData: projected,
    metadata: {
      ...source.metadata,
      title,
      subtitle: settings?.reportSubtitle?.trim() || source.metadata.subtitle,
      watermarkText: editedTitle ? 'EDITED COPY' : settings?.watermarkText ?? source.metadata.watermarkText,
      status: editedTitle ? 'Edited copy' : source.metadata.status,
      signatories: signatories?.map(({ title, name, designation }) => ({ title, name, designation })) ?? source.metadata.signatories,
      pdfCustomization: source.snapshot ? { ...pdfCustomization, textWrap: true, showGrandTotals: true } : { ...pdfCustomization, textWrap: true },
    },
  };
}

