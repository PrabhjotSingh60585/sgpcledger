import * as XLSX from 'xlsx';
import { reportNumericValue } from './report-column-layout';
import {
  UniversalReportPayload,
  ExcelSheetDefinition,
} from './report-types';
import { REPORT_THEME } from './report-styles';
import {
  formatReportDate,
  sanitizeReportFilename,
} from './report-formatters';

function sumWorksheetAmounts(rows: ExcelSheetDefinition['rows'], columnId: string, index: number): number | undefined {
  let total = 0;
  for (const row of rows) {
    const value = Array.isArray(row) ? row[index] : row[columnId];
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
    total += Math.round(Math.abs(value) * 100) * Math.sign(value);
  }
  return total / 100;
}

export function buildExcelReport(payload: UniversalReportPayload): XLSX.WorkBook {
  const { metadata, tableData, additionalSheets } = payload;
  const custom = metadata.excelCustomization;
  const wb = XLSX.utils.book_new();
  const sheetMetadata = {
    'School Name': metadata.branchName || 'SGPC Central Directorate',
    'School Code': metadata.branchCode || '',
    'School Address': metadata.branchAddress || '',
    'Reporting Period': metadata.sessionOrPeriod || metadata.dateRange || 'All Periods',
    'Date Range': metadata.sessionOrPeriod ? metadata.dateRange || '' : '',
    'Status': metadata.status || '',
    'Generated On': metadata.generatedDate || new Date().toLocaleString('en-IN'),
    'Document Ref': metadata.documentRef || '',
    'Snapshot SHA-256': payload.snapshot?.dataHash || '',
  };

  // 1. Build Primary Worksheet
  const primarySheet = createWorksheet({
    name: custom?.sheetName || metadata.title,
    title: metadata.title,
    subtitle: metadata.subtitle,
    metadata: sheetMetadata,
    columns: tableData.columns,
    rows: tableData.rows,
    totalsRow: custom?.showTotalsRow === false ? undefined : tableData.totalsRow,
    kpis: metadata.kpis,
    freezeHeader: custom?.freezePanes !== false,
    enableFilters: custom?.enableFilters !== false,
  });

  const safePrimaryName = sanitizeSheetName(custom?.sheetName || metadata.title || 'Report');
  XLSX.utils.book_append_sheet(wb, primarySheet, safePrimaryName);

  // 2. Build Additional Sheets if provided (e.g. Summary, Reconciliation, Transactions)
  if (custom?.includeSummarySheet && (!additionalSheets || additionalSheets.length === 0)) {
    const summary = createWorksheet({ name: 'Summary', title: `${metadata.title} Summary`, metadata: sheetMetadata, columns: tableData.columns, rows: tableData.rows, totalsRow: tableData.totalsRow, kpis: metadata.kpis, freezeHeader: custom.freezePanes, enableFilters: custom.enableFilters });
    XLSX.utils.book_append_sheet(wb, summary, 'Summary', true);
  }

  if (additionalSheets && additionalSheets.length > 0) {
    additionalSheets.forEach((sheetDef, idx) => {
      const sheet = createWorksheet({ ...sheetDef, metadata: { ...sheetMetadata, ...sheetDef.metadata } });
      const safeName = sanitizeSheetName(sheetDef.name || `Sheet_${idx + 2}`);
      XLSX.utils.book_append_sheet(wb, sheet, safeName, true);
    });
  }

  return wb;
}

/**
 * Creates a fully formatted worksheet with metadata banners, typed data cells, and grand totals
 */
function createWorksheet(sheetDef: ExcelSheetDefinition): XLSX.WorkSheet {
  const { name, title, subtitle, metadata, columns, rows, totalsRow, kpis, enableFilters } = sheetDef;

  const aoaData: any[][] = [];

  // 1. Institutional Title Banner
  aoaData.push([REPORT_THEME.institution.fullName]);
  aoaData.push([
    metadata?.['School Name']
      ? `School: ${metadata['School Name']}`
      : 'SGPC Institutional Reporting Desk',
  ]);
  aoaData.push([
    `REPORT: ${(title || name).toUpperCase()}${
      metadata?.['Reporting Period'] ? `  |  PERIOD: ${metadata['Reporting Period']}` : ''
    }${metadata?.['Status'] ? `  |  STATUS: [${metadata['Status'].toUpperCase()}]` : ''}`,
  ]);
  aoaData.push([
    `Generated On: ${metadata?.['Generated On'] || new Date().toLocaleString('en-IN')}  |  Total Records: ${
      rows.length
    }`,
  ]);
  if (subtitle) aoaData.push([subtitle]);
  for (const key of ['School Code', 'School Address', 'Date Range', 'Document Ref', 'Snapshot SHA-256']) {
    if (metadata?.[key]) aoaData.push([`${key}: ${metadata[key]}`]);
  }
  const bannerRows = aoaData.length;
  aoaData.push([]); // Empty spacer row

  // 2. Optional KPI Summary Row
  if (kpis && kpis.length > 0) {
    const kpiHeaders = kpis.map((k) => k.label.toUpperCase());
    const kpiValues = kpis.map((k) => (k.rawNumber !== undefined ? k.rawNumber : k.value));
    aoaData.push(['EXECUTIVE KPI SUMMARY:']);
    aoaData.push(kpiHeaders);
    aoaData.push(kpiValues);
    aoaData.push([]); // Empty spacer row
  }

  // 3. Table Column Headers
  const headerRowIndex = aoaData.length;
  const headerTexts = columns.map((c) => c.header.toUpperCase());
  aoaData.push(headerTexts);

  // 4. Data Rows with strict typing
  rows.forEach((row) => {
    const rowValues: any[] = [];

    columns.forEach((col, cIdx) => {
      let rawVal: any;
      if (Array.isArray(row)) {
        rawVal = row[cIdx];
      } else {
        rawVal = row[col.id];
      }

      // Check column data type for Excel cell representation
      if (rawVal == null || rawVal === '') {
        rowValues.push(null);
      } else if (col.type === 'currency' || col.type === 'number') {
        const num = reportNumericValue(rawVal);
        rowValues.push(num === undefined ? { t: 's', v: String(rawVal) } : { t: 'n', v: num });
      } else if (col.type === 'percentage' && typeof rawVal === 'number') {
        rowValues.push({ t: 'n', v: rawVal / 100, z: '0.00%' });
      } else if (col.type === 'date') {
        const isoDate = typeof rawVal === 'string' && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(rawVal);
        const date = rawVal instanceof Date ? rawVal : isoDate ? new Date(`${rawVal.slice(0, 10)}T00:00:00`) : null;
        rowValues.push(date && Number.isFinite(date.getTime()) ? date : { t: 's', v: formatReportDate(rawVal) });
      } else {
        // Text / Identifiers - strictly preserve as text (e.g. Account No, IFSC, Voucher No)
        rowValues.push({
          t: 's',
          v: rawVal !== null && rawVal !== undefined ? String(rawVal) : '',
        });
      }
    });

    aoaData.push(rowValues);
  });

  // 5. Totals Row
  if (totalsRow) {
    const totalRowValues: any[] = [];
    const isArrayTotals = Array.isArray(totalsRow);
    const totalsObj = isArrayTotals ? null : (totalsRow as Record<string, any>);

    columns.forEach((col, cIdx) => {
      const val = isArrayTotals ? totalsRow[cIdx] : totalsObj?.[col.id];
      if (cIdx === 0 && (!col.type || col.type === 'text') && (val === undefined || val === null || val === '')) {
        const hasLabel = (Array.isArray(totalsRow) ? totalsRow : Object.values(totalsRow))
          .some((value) => typeof value === 'string' && /total/i.test(value));
        totalRowValues.push(hasLabel ? '' : 'GRAND TOTAL');
        return;
      }

      if (val === undefined || val === null || val === '') {
        const sum = col.aggregation === 'sum' && col.type === 'currency'
          ? sumWorksheetAmounts(rows, col.id, cIdx) : undefined;
        totalRowValues.push(sum === undefined ? '' : { t: 'n', v: sum });
      } else if (typeof val === 'string' && /total/i.test(val)) {
        totalRowValues.push(val);
      } else if (col.type === 'currency' || col.type === 'number') {
        const num = reportNumericValue(val);
        totalRowValues.push(num === undefined ? { t: 's', v: String(val) } : { t: 'n', v: num });
      } else if (col.type === 'percentage' && typeof val === 'number') {
        totalRowValues.push({ t: 'n', v: val / 100, z: '0.00%' });
      } else {
        totalRowValues.push({ t: 's', v: String(val) });
      }
    });

    aoaData.push(totalRowValues);
  }

  // Generate Worksheet
  const ws = XLSX.utils.aoa_to_sheet(aoaData, { cellDates: true, dateNF: 'dd-mmm-yyyy' });
  mergeWorksheetHeadings(ws, bannerRows, columns.length);

  // 6. Dynamic Auto Column Widths
  const colWidths = columns.map((col, cIdx) => {
    let maxLen = col.header.length;
    // Inspect sample of up to 50 rows for width
    rows.slice(0, 50).forEach((row) => {
      const val = Array.isArray(row) ? row[cIdx] : row[col.id];
      if (val !== undefined && val !== null) {
        const s = String(val);
        if (s.length > maxLen) maxLen = s.length;
      }
    });

    const configuredWidth = Number(col.width) || 0;
    const wch = Math.min(60, Math.max(configuredWidth, Math.min(Math.max(maxLen + 3, 10), 60)));
    return { wch };
  });
  ws['!cols'] = colWidths;

  // 7. Auto-filter on Header Row
  if (enableFilters !== false && columns.length > 0) {
    const lastColLetter = XLSX.utils.encode_col(columns.length - 1);
    const startRow = headerRowIndex + 1; // 1-based index in Excel
    const endRow = startRow + rows.length;
    ws['!autofilter'] = { ref: `A${startRow}:${lastColLetter}${endRow}` };
  }

  return ws;
}

/** Merge consecutive title rows across the data columns without covering data. */
export function mergeWorksheetHeadings(sheet: XLSX.WorkSheet, rowCount: number, columnCount: number): void {
  if (columnCount < 2) return;
  sheet['!merges'] = [
    ...(sheet['!merges'] || []),
    ...Array.from({ length: rowCount }, (_, row) => ({ s: { r: row, c: 0 }, e: { r: row, c: columnCount - 1 } })),
  ];
}

/**
 * Sanitizes worksheet name according to Excel 31-character limit and forbidden characters
 */
function sanitizeSheetName(name: string): string {
  const clean = name
    .replace(/[\\/?*[\]:]/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 31);
  return clean || 'Report';
}

/**
 * Convenience helper to build and trigger instant download of Excel workbook
 */
export function downloadExcelReport(payload: UniversalReportPayload): void {
  const wb = buildExcelReport(payload);
  const safeFilename = sanitizeReportFilename(payload.filename, 'xlsx');
  XLSX.writeFile(wb, safeFilename);
}

