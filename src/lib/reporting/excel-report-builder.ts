import * as XLSX from 'xlsx';
import {
  UniversalReportPayload,
  ReportColumn,
  ExcelSheetDefinition,
} from './report-types';
import { REPORT_THEME } from './report-styles';
import { assertAccountingReportValid, isNetSurplusTotalLabel, sumAccountingValues } from './accounting-validation';
import {
  formatReportDate,
  parseNumericValue,
  sanitizeReportFilename,
} from './report-formatters';

export function buildExcelReport(payload: UniversalReportPayload): XLSX.WorkBook {
  assertAccountingReportValid(payload);
  const { metadata, tableData, additionalSheets } = payload;
  const custom = metadata.excelCustomization;
  const wb = XLSX.utils.book_new();
  wb.Workbook = wb.Workbook || {};
  (wb.Workbook as any).CalcPr = { calcMode: 'auto', fullCalcOnLoad: true, forceFullCalc: true };

  // 1. Build Primary Worksheet
  const primarySheet = createWorksheet({
    name: custom?.sheetName || metadata.title,
    title: metadata.title,
    subtitle: metadata.subtitle,
    metadata: {
      'School Name': metadata.branchName || 'SGPC Central Directorate',
      'Reporting Period': metadata.sessionOrPeriod || 'All Periods',
      'Status': metadata.status || 'Verified',
      'Generated On': metadata.generatedDate || new Date().toLocaleString('en-IN'),
      'Document Ref': metadata.documentRef || 'SGPC-DOC',
    },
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
    const summary = createWorksheet({ name: 'Summary', title: `${metadata.title} Summary`, metadata: { 'School Name': metadata.branchName || '', 'Reporting Period': metadata.sessionOrPeriod || '', 'Generated On': metadata.generatedDate || new Date().toLocaleString('en-IN') }, columns: tableData.columns, rows: tableData.rows, totalsRow: tableData.totalsRow, kpis: metadata.kpis, freezeHeader: custom.freezePanes, enableFilters: custom.enableFilters });
    XLSX.utils.book_append_sheet(wb, summary, sanitizeSheetName('Summary'));
  }

  if (additionalSheets && additionalSheets.length > 0) {
    additionalSheets.forEach((sheetDef, idx) => {
      const sheet = createWorksheet(sheetDef);
      const safeName = sanitizeSheetName(sheetDef.name || `Sheet_${idx + 2}`);
      XLSX.utils.book_append_sheet(wb, sheet, safeName);
    });
  }

  return wb;
}

/**
 * Creates a fully formatted worksheet with metadata banners, typed data cells, and grand totals
 */
function createWorksheet(sheetDef: ExcelSheetDefinition): XLSX.WorkSheet {
  const { title, metadata, columns, rows, totalsRow, kpis, enableFilters } = sheetDef;

  const aoaData: any[][] = [];

  // 1. Institutional Title Banner
  aoaData.push([REPORT_THEME.institution.fullName]);
  aoaData.push([
    metadata?.['School Name']
      ? `School: ${metadata['School Name']}`
      : 'SGPC Institutional Reporting Desk',
  ]);
  aoaData.push([
    `REPORT: ${(title || 'STATEMENT').toUpperCase()}${
      metadata?.['Reporting Period'] ? `  |  PERIOD: ${metadata['Reporting Period']}` : ''
    }${metadata?.['Status'] ? `  |  STATUS: [${metadata['Status'].toUpperCase()}]` : ''}`,
  ]);
  aoaData.push([
    `Generated On: ${metadata?.['Generated On'] || new Date().toLocaleString('en-IN')}  |  Total Records: ${
      rows.length
    }  |  Official Certified Institutional Statement`,
  ]);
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
  rows.forEach((row, rIdx) => {
    const rowValues: any[] = [];

    columns.forEach((col, cIdx) => {
      let rawVal: any;
      if (Array.isArray(row)) {
        rawVal = row[cIdx];
      } else {
        rawVal = row[col.id];
      }

      // Check column data type for Excel cell representation
      if (col.type === 'currency' || col.type === 'number') {
        const num = parseNumericValue(rawVal);
        rowValues.push({ t: 'n', v: num });
      } else if (col.type === 'date') {
        rowValues.push({ t: 's', v: formatReportDate(rawVal) });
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
  if (totalsRow || (title && title === metadata?.['Report Title'] && false)) {
    const totalRowValues: any[] = [];
    const isArrayTotals = Array.isArray(totalsRow);
    const totalsObj = isArrayTotals ? null : (totalsRow as Record<string, any>);
    const totalLabel = isArrayTotals ? (totalsRow as any[])[0] : totalsObj?.[columns[0]?.id];
    const isNetSurplus = isNetSurplusTotalLabel(totalLabel);

    columns.forEach((col, cIdx) => {
      const val = isArrayTotals ? (totalsRow as any[])[cIdx] : totalsObj?.[col.id];
      if (cIdx === 0 && (!totalsObj || !totalsObj[col.id])) {
        totalRowValues.push({ t: 's', v: String(val || 'GRAND TOTAL') });
        return;
      }

      // An explicitly blank total means "not applicable", not "sum this column".
      if (val === '' || val === null) {
        totalRowValues.push('');
        return;
      }

      if (['currency', 'number', 'percentage'].includes(String(col.type || ''))) {
        const decimalPlaces = col.type === 'currency' || col.type === 'percentage' ? 2 : 4;
        const sumValues = rows.flatMap((row) => {
          const raw = Array.isArray(row) ? row[cIdx] : row[col.id];
          if (!isNetSurplus) return [raw];
          const rowType = String(Array.isArray(row) ? row[0] : row[columns[0].id] ?? '').toUpperCase();
          if (rowType.includes('INCOME') && !rowType.includes('EXPENDITURE')) return [raw];
          if (rowType.includes('EXPENDITURE') || rowType.includes('EXPENSE')) {
            const text = String(raw ?? '0').replace(/^[-+]/, '');
            return [`-${text}`];
          }
          return [];
        });
        const cachedValue = sumAccountingValues(sumValues, decimalPlaces);
        if (rows.length > 0) {
          const columnLetter = getExcelColName(cIdx);
          const firstDataRow = headerRowIndex + 2;
          const lastDataRow = headerRowIndex + rows.length + 1;
          const formula = isNetSurplus
            ? `SUMIF($A$${firstDataRow}:$A$${lastDataRow},"INCOME",${columnLetter}${firstDataRow}:${columnLetter}${lastDataRow})-SUMIF($A$${firstDataRow}:$A$${lastDataRow},"EXPENDITURE",${columnLetter}${firstDataRow}:${columnLetter}${lastDataRow})`
            : `SUM(${columnLetter}${firstDataRow}:${columnLetter}${lastDataRow})`;
          totalRowValues.push({ t: 'n', f: formula, v: cachedValue });
        } else {
          totalRowValues.push({ t: 'n', v: val === undefined ? cachedValue : parseNumericValue(val) });
        }
      } else if (val === undefined) {
        totalRowValues.push('');
      } else {
        totalRowValues.push({ t: 's', v: String(val) });
      }
    });
    aoaData.push(totalRowValues);
  }

  // Generate Worksheet
  const ws = XLSX.utils.aoa_to_sheet(aoaData);

  // Independently verify each generated formula and its cached calculation.
  if (totalsRow && rows.length > 0) {
    const totalExcelRow = aoaData.length;
    const isArrayTotals = Array.isArray(totalsRow);
    const totalsObj = isArrayTotals ? null : (totalsRow as Record<string, any>);
    const totalLabel = isArrayTotals ? (totalsRow as any[])[0] : totalsObj?.[columns[0]?.id];
    const isNetSurplus = isNetSurplusTotalLabel(totalLabel);
    columns.forEach((column, columnIndex) => {
      if (!['currency', 'number', 'percentage'].includes(String(column.type || ''))) return;
      const suppliedTotal = isArrayTotals ? (totalsRow as any[])[columnIndex] : totalsObj?.[column.id];
      if (suppliedTotal === '' || suppliedTotal === null) return;
      const address = `${getExcelColName(columnIndex)}${totalExcelRow}`;
      const cell = ws[address];
      const expectedFormulaPrefix = isNetSurplus ? 'SUMIF(' : 'SUM(';
      if (!cell || typeof cell.f !== 'string' || !cell.f.startsWith(expectedFormulaPrefix)) {
        throw new Error(`Excel accounting validation failed: missing ${expectedFormulaPrefix} formula at ${address} (${column.header}).`);
      }
      const decimalPlaces = column.type === 'currency' || column.type === 'percentage' ? 2 : 4;
      const expectedValues = rows.flatMap((row) => {
        const raw = Array.isArray(row) ? row[columnIndex] : row[column.id];
        if (!isNetSurplus) return [raw];
        const rowType = String(Array.isArray(row) ? row[0] : row[columns[0].id] ?? '').toUpperCase();
        if (rowType.includes('INCOME') && !rowType.includes('EXPENDITURE')) return [raw];
        if (rowType.includes('EXPENDITURE') || rowType.includes('EXPENSE')) {
          const text = String(raw ?? '0').replace(/^[-+]/, '');
          return [`-${text}`];
        }
        return [];
      });
      const expected = sumAccountingValues(expectedValues, decimalPlaces);
      if (Math.abs(Number(cell.v) - expected) > 1 / (10 ** decimalPlaces)) {
        throw new Error(`Excel accounting validation failed: cached formula value mismatch at ${address} (${column.header}).`);
      }
    });
  }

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
  if (enableFilters !== false) {
    const lastColLetter = getExcelColName(columns.length - 1);
    const startRow = headerRowIndex + 1; // 1-based index in Excel
    const endRow = aoaData.length;
    ws['!autofilter'] = { ref: `A${startRow}:${lastColLetter}${endRow}` };
  }

  return ws;
}

/**
 * Converts 0-based column index to Excel column name (0 -> A, 25 -> Z, 26 -> AA)
 */
function getExcelColName(index: number): string {
  let temp = index;
  let letter = '';
  while (temp >= 0) {
    letter = String.fromCharCode((temp % 26) + 65) + letter;
    temp = Math.floor(temp / 26) - 1;
  }
  return letter;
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
