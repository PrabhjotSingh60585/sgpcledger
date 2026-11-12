import * as XLSX from 'xlsx';
import { ReportDefinition, ReportCustomizationTemplate, CustomColumnConfig } from './template-types';
import { assertAccountingReportValid, sumAccountingValues } from '@/lib/reporting/accounting-validation';

function isZeroBalanceRow(row: Record<string, any>): boolean {
  const balanceKeys = Object.keys(row).filter((key) => /balance|outstanding|availablefunds|closingfunds/i.test(key.replace(/[ _-]/g, '')));
  if (balanceKeys.length === 0) return false;
  return balanceKeys.every((key) => {
    const value = row[key];
    if (value === null || value === undefined || value === '') return true;
    const numeric = typeof value === 'number' ? value : Number(String(value).replace(/[₹,\s]/g, '').replace(/^Rs\.?/i, ''));
    return Number.isFinite(numeric) && numeric === 0;
  });
}

export interface CustomExcelExportOptions {
  schoolName?: string;
  branchName?: string;
  reportingPeriod?: string;
  filename?: string;
}

/**
 * Generate a customized XLSX WorkBook adhering to all user-defined settings in the Report Designer
 */
export function generateCustomExcel(
  template: ReportCustomizationTemplate,
  reportDef: ReportDefinition,
  data: Array<Record<string, any>>,
  options: CustomExcelExportOptions = {}
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  wb.Workbook = wb.Workbook || {};
  (wb.Workbook as any).CalcPr = { calcMode: 'auto', fullCalcOnLoad: true, forceFullCalc: true };
  const excelConfig = template.excel;
  const exportData = template.hideZeroBalance ? data.filter((row) => !isZeroBalanceRow(row)) : data;

  // Filter and order active columns
  const activeColumns: CustomColumnConfig[] = [...excelConfig.columns]
    .filter((c) => c.visible)
    .sort((a, b) => a.order - b.order);

  // If no columns are visible, fallback to all default fields
  const finalColumns =
    activeColumns.length > 0
      ? activeColumns
      : reportDef.fields.map((f, idx) => ({
          id: f.id,
          visible: true,
          customHeader: f.label,
          width: f.defaultWidth || 15,
          align: f.defaultAlign || 'left',
          order: idx,
          type: f.type,
          numberFormat: f.type === 'currency' ? 'currency_inr' : f.type === 'percentage' ? 'percentage' : 'standard',
        }));

  // Prepare Array-of-Arrays (AOA)
  const aoa: any[][] = [];

  // 1. Institution and Report Banner Rows
  const schoolTitle = options.schoolName || template.pdf?.schoolName || 'SGPC EDUCATIONAL INSTITUTION';
  // Branch IDs are internal identifiers; exports must display the school name instead.
  const branchTitle = schoolTitle;
  const reportTitle = (template.pdf?.reportTitle || reportDef.title).toUpperCase();
  const period = options.reportingPeriod || 'Session 2026-27';

  aoa.push([schoolTitle]);
  aoa.push([`School: ${schoolTitle}`]);
  aoa.push([`Report: ${reportTitle}  |  Period: ${period}`]);
  aoa.push([
    `Generated On: ${new Date().toLocaleString('en-IN')}  |  Records: ${exportData.length}  |  Template: ${template.name}`,
  ]);
  aoa.push([]); // Spacer row

  // 2. Header Row
  const headerRowIdx = aoa.length;
  const headerRow = finalColumns.map((col) => col.customHeader || col.id);
  aoa.push(headerRow);

  // 3. Data Rows
  const numericTotals: Record<string, number> = {};
  exportData.forEach((row) => {
    const rowValues = finalColumns.map((col) => {
      const val = row[col.id];
      if (val === null || val === undefined) return '';

      // Check if numeric for totals
      if (typeof val === 'number') {
        numericTotals[col.id] = (numericTotals[col.id] || 0) + val;
        return val;
      }

      // If string looks like a clean number, parse it
      if (typeof val === 'string' && /^-?\d+(\.\d+)?$/.test(val.trim())) {
        const num = parseFloat(val);
        numericTotals[col.id] = (numericTotals[col.id] || 0) + num;
        return num;
      }

      return val;
    });
    aoa.push(rowValues);
  });

  // 4. Totals Row if enabled
  if (excelConfig.showTotalsRow && exportData.length > 0) {
    assertAccountingReportValid({
      metadata: { title: reportDef.title },
      tableData: {
        columns: finalColumns.map((col) => ({
          id: col.id,
          header: col.customHeader || col.id,
          type: col.type === 'currency' || col.numberFormat === 'currency_inr'
            ? 'currency'
            : col.type === 'number' ? 'number' : col.type === 'percentage' ? 'percentage' : 'text',
        })),
        rows: exportData,
        totalsRow: numericTotals,
      },
    });

    const firstDataRow = headerRowIdx + 2;
    const lastDataRow = headerRowIdx + exportData.length + 1;
    const totalsRowValues = finalColumns.map((col, idx) => {
      if (idx === 0) return 'TOTAL / SUMMARY';
      if (numericTotals[col.id] !== undefined) {
        const columnLetter = XLSX.utils.encode_col(idx);
        const cachedValue = sumAccountingValues(exportData.map((row) => row[col.id]), 2);
        return {
          t: 'n',
          f: `SUM(${columnLetter}${firstDataRow}:${columnLetter}${lastDataRow})`,
          v: cachedValue,
        };
      }
      return '';
    });
    aoa.push(totalsRowValues);
  }

  // Build Sheet from AOA
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Verify formula cells and their cached values before returning the workbook.
  if (excelConfig.showTotalsRow && exportData.length > 0) {
    const totalExcelRow = aoa.length;
    finalColumns.forEach((col, idx) => {
      if (idx === 0 || numericTotals[col.id] === undefined) return;
      const address = `${XLSX.utils.encode_col(idx)}${totalExcelRow}`;
      const cell = ws[address];
      const expected = sumAccountingValues(exportData.map((row) => row[col.id]), 2);
      if (!cell || typeof cell.f !== 'string' || !cell.f.startsWith('SUM(') || Math.abs(Number(cell.v) - expected) > 0.01) {
        throw new Error(`Report Designer Excel validation failed for ${address} (${col.id}): missing or incorrect SUM formula.`);
      }
    });
  }

  // Set Column Widths
  ws['!cols'] = finalColumns.map((c) => {
    const headerLength = (c.customHeader || c.id).length;
    const contentLength = exportData.reduce((max, row) => Math.max(max, String(row[c.id] ?? '').length), 0);
    // Keep the user's configured width where possible, but never truncate long headings or values.
    return { wch: Math.min(60, Math.max(8, Number(c.width) || 12, headerLength + 2, contentLength + 2)) };
  });

  // Freeze Panes (Header row)
  if (excelConfig.freezePanes) {
    ws['!freeze'] = {
      xSplit: '0',
      ySplit: String(headerRowIdx + 1),
      topLeftCell: `A${headerRowIdx + 2}`,
      activePane: 'bottomLeft',
      state: 'frozen',
    };
  }

  // Enable Auto-Filters
  if (excelConfig.enableFilters && exportData.length > 0) {
    const startCol = 0;
    const endCol = finalColumns.length - 1;
    const startRow = headerRowIdx;
    const endRow = aoa.length - 1;
    ws['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: startRow, c: startCol },
        e: { r: endRow, c: endCol },
      }),
    };
  }

  // Set Sheet Name
  const safeSheetName = (excelConfig.sheetName || reportDef.title || 'Sheet1')
    .replace(/[\\/?*[\]]/g, '')
    .substring(0, 31);
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);

  // 5. Optional Summary Sheet
  if (excelConfig.includeSummarySheet) {
    const summaryAoa: any[][] = [
      ['REPORT SUMMARY & RECONCILIATION SHEET'],
      ['Institution', schoolTitle],
      ['School', schoolTitle],
      ['Report Name', reportTitle],
      ['Total Records', exportData.length],
      ['Generated At', new Date().toLocaleString('en-IN')],
      [],
      ['COLUMN LEVEL AGGREGATIONS'],
    ];

    finalColumns.forEach((col) => {
      if (numericTotals[col.id] !== undefined) {
        summaryAoa.push([col.customHeader, Number(numericTotals[col.id].toFixed(2))]);
      }
    });

    const summaryWs = XLSX.utils.aoa_to_sheet(summaryAoa);
    summaryWs['!cols'] = [{ wch: 30 }, { wch: 25 }];
    XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary & Totals');
  }

  // Workbook Properties
  wb.Props = {
    Title: excelConfig.workbookTitle || reportDef.title,
    Subject: `Official SGPC Financial & Institutional Report - ${reportDef.title}`,
    Author: excelConfig.workbookAuthor || schoolTitle,
    CreatedDate: new Date(),
  };

  return wb;
}

/**
 * Triggers instant download of custom Excel spreadsheet in browser
 */
export function downloadCustomExcelFile(
  template: ReportCustomizationTemplate,
  reportDef: ReportDefinition,
  data: Array<Record<string, any>>,
  options: CustomExcelExportOptions = {}
): void {
  const wb = generateCustomExcel(template, reportDef, data, options);
  const baseName = (options.filename || `${reportDef.id}_custom_report`).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${baseName}_${new Date().toISOString().slice(0, 10)}.xlsx`;

  XLSX.writeFile(wb, filename);
}

