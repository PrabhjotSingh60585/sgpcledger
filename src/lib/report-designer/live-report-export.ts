import * as XLSX from 'xlsx';
import {
  findReportDefinitionByTitle,
  getReportDefinition,
  createDefaultTemplateForReport,
} from './report-registry';
import { getReportTemplate } from './template-store';
import { downloadCustomPdfFile } from './custom-pdf-generator';
import { generateCustomExcel } from './custom-excel-generator';
import type { ReportDefinition, ReportModuleId, ReportDataType } from './template-types';

export type LiveReportExportFormat = 'pdf' | 'excel';

export interface LiveReportExportOptions {
  reportId: string;
  title: string;
  moduleId: ReportModuleId;
  rows: Array<Record<string, unknown>>;
  format: LiveReportExportFormat;
  branchId?: string;
  schoolName?: string;
  branchName?: string;
  reportingPeriod?: string;
  filename?: string;
}

/**
 * Export operational rows through the same saved PDF/Excel template used by Report Designer.
 * This function never falls back to reportDef.sampleData: callers must pass live rows.
 */
export async function exportLiveReportWithDesigner(options: LiveReportExportOptions): Promise<void> {
  const {
    reportId, title, moduleId, rows, format, branchId,
    schoolName, branchName, reportingPeriod, filename,
  } = options;

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('There are no live records to export.');
  }

  const registered = getReportDefinition(reportId) || findReportDefinitionByTitle(title);
  const keys = Array.from(new Set(rows.flatMap((row) => Object.keys(row || {}))));
  const fields = keys.map((key) => {
    const value = rows.find((row) => row[key] !== null && row[key] !== undefined)?.[key];
    const normalized = key.replace(/[^a-z0-9]/gi, '').toLowerCase();
    const currency = /amount|total|balance|fee|salary|tax|gst|advance|expense|paid|due|debit|credit|gross|net|utilized|outstanding|value/.test(normalized);
    const date = /date|month|period/.test(normalized);
    const numeric = typeof value === 'number';
    return {
      id: key,
      label: key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, (char) => char.toUpperCase()),
      type: (currency ? 'currency' : date ? 'date' : numeric ? 'number' : 'text') as ReportDataType,
      defaultVisible: true,
      defaultWidth: Math.max(12, Math.min(30, key.length + 5)),
      defaultAlign: (currency || numeric ? 'right' : 'left') as 'left' | 'right',
      isSummarizable: currency || numeric,
    };
  });

  const reportDef: ReportDefinition = registered ? {
    ...registered,
    id: reportId,
    title,
    moduleId,
    fields: fields.length ? fields : registered.fields,
    supportedFormats: ['pdf', 'excel'],
    sampleData: [],
  } : {
    id: reportId,
    moduleId,
    moduleName: moduleId.replace(/_/g, ' '),
    modulePunjabi: '',
    title,
    category: 'Operational Report',
    description: 'Live module data exported using saved Report Designer settings.',
    fields,
    supportedFormats: ['pdf', 'excel'],
    sampleData: [],
  };

  const template = await getReportTemplate(reportId, branchId || 'global')
    .catch(() => createDefaultTemplateForReport(reportDef, branchId || 'global'));

  const exportOptions = {
    schoolName,
    branchName,
    reportingPeriod,
    filename: filename || reportId,
  };

  if (format === 'pdf') {
    await downloadCustomPdfFile(template, reportDef, rows as Array<Record<string, any>>, exportOptions);
    return;
  }

  const workbook = generateCustomExcel(template, reportDef, rows as Array<Record<string, any>>, exportOptions);
  XLSX.writeFile(workbook, `${(filename || reportId).replace(/[^a-zA-Z0-9_-]/g, '_')}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
