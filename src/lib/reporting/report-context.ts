import { useMemo } from 'react';
import { useData } from '@/context/data-context';
import { resolveAuthenticatedBranchName, parseNumericValue } from './report-formatters';
import { isCentralOversightUser } from '@/lib/branch-alias-resolver';
import { UniversalReportPayload, ReportColumn } from './report-types';
import { downloadPdfReport } from './pdf-report-builder';
import { applyPdfReportLayout } from './pdf-report-layout';
import { isElectronDesktopRuntime } from '@/lib/desktop-preferences';
import { downloadExcelReport } from './excel-report-builder';
import { useToast } from '@/hooks/use-toast';
import { findReportDefinitionByTitle, getReportDefinition } from '@/lib/report-designer/report-registry';
import {
  getReportTemplate,
  mergeReportTemplateOverride,
  type ReportTemplatePatch,
} from '@/lib/report-designer/template-store';
import type { ReportCustomizationTemplate } from '@/lib/report-designer/template-types';
import {
  openPdfDesignerWorkspace,
  openExcelWorkspaceDialog,
} from '@/lib/desktop-document-workspace';


function filterZeroBalanceRows(tableData: UniversalReportPayload['tableData']): UniversalReportPayload['tableData'] {
  const balanceColumns = tableData.columns
    .map((column, index) => ({ column, index }))
    .filter(({ column }) => /balance|outstanding|availablefunds|closingfunds/i.test(
      `${column.id} ${column.header}`.replace(/[ _-]/g, '')
    ));
  if (balanceColumns.length === 0) return tableData;
  return {
    ...tableData,
    rows: tableData.rows.filter((row) => {
      const values = balanceColumns.map(({ column, index }) =>
        Array.isArray(row) ? row[index] : (row as Record<string, any>)[column.id]
      );
      return !values.every((value) => {
        if (value === null || value === undefined || value === '') return true;
        return parseNumericValue(value) === 0;
      });
    }),
  };
}

function buildConfiguredTotalsRow(tableData: UniversalReportPayload['tableData']): Record<string, number | string> | undefined {
  if (!tableData.columns.length || !tableData.rows.length) return undefined;
  const totals: Record<string, number | string> = {};
  totals[tableData.columns[0].id] = 'GRAND TOTAL';
  let hasNumericColumn = false;
  tableData.columns.forEach((column, index) => {
    if (column.type !== 'currency' && column.type !== 'number') return;
    hasNumericColumn = true;
    totals[column.id] = tableData.rows.reduce((sum, row) => {
      const value = Array.isArray(row) ? row[index] : row[column.id];
      return sum + parseNumericValue(value);
    }, 0);
  });
  return hasNumericColumn ? totals : undefined;
}

export interface ReportExportOptions {
  /** Branch filter from the report. Null represents the consolidated view. */
  branchId?: string | null;
  /** In-memory formatting override for "Apply Once" without modifying saved templates. */
  templateOverride?: ReportCustomizationTemplate | ReportTemplatePatch;
  /** Opens inside Desktop 5.0 Advanced PDF/Excel Workspace instead of immediate download. */
  openInWorkspace?: boolean;
}

export interface ReportContextState {
  branchIdentity: {
    name: string;
    address?: string;
    code?: string;
  };
  effectiveBranchId: string;
  exportPdf: (
    payload: Omit<UniversalReportPayload, 'metadata'> & {
      metadata?: Partial<UniversalReportPayload['metadata']> & { title: string };
    },
    options?: ReportExportOptions
  ) => Promise<void>;
  exportExcel: (
    payload: Omit<UniversalReportPayload, 'metadata'> & {
      metadata?: Partial<UniversalReportPayload['metadata']> & { title: string };
    },
    options?: ReportExportOptions
  ) => Promise<void>;
}

/**
 * Hook providing unified report context, branch resolution, and standardized download triggers
 * Automatically applies school customized report templates if configured in School Customization.
 */
export function useReportContext(): ReportContextState {
  const { currentUserProfile, branches, currentBranchId, selectedUserIdForAdmin, allUsers, currentUserRole } = useData();
  const { toast } = useToast();

  const selectedAdminUser = selectedUserIdForAdmin
    ? allUsers?.find((user: any) => user.uid === selectedUserIdForAdmin)
    : undefined;
  const scopedBranchId = selectedUserIdForAdmin || currentBranchId || (isCentralOversightUser(currentUserRole, currentUserProfile)
    ? null : currentUserProfile?.branchId || currentUserProfile?.branchCode);
  const branchIdentity = useMemo(() => resolveAuthenticatedBranchName(
    scopedBranchId ? currentUserProfile : null, branches, scopedBranchId, undefined, allUsers,
  ), [currentUserProfile, branches, scopedBranchId, allUsers]);
  const effectiveBranchId = selectedAdminUser?.branchId || selectedAdminUser?.branchCode || scopedBranchId || 'global';

  const getExportScope = (options?: ReportExportOptions) => {
    if (options?.branchId === undefined) return { identity: branchIdentity, branchId: effectiveBranchId };
    return {
      identity: options.branchId
        ? resolveAuthenticatedBranchName(currentUserProfile, branches, options.branchId, 'Selected Institution', allUsers)
        : { name: 'All Branches' },
      branchId: options.branchId || 'global',
    };
  };

  const getExportMetadata = (identity: ReportContextState['branchIdentity'], metadata?: Partial<UniversalReportPayload['metadata']>): UniversalReportPayload['metadata'] => ({
    ...metadata,
    title: metadata?.title || 'Report',
    branchName: metadata?.branchName?.trim() || identity.name,
    branchAddress: metadata?.branchAddress || identity.address,
    branchCode: metadata?.branchCode || identity.code,
  });

  const resolveTemplateDefinition = (metadata: UniversalReportPayload['metadata']) =>
    (metadata.reportTemplateId ? getReportDefinition(metadata.reportTemplateId) : undefined) ||
    findReportDefinitionByTitle(metadata.title);

  const isFullTemplate = (
    val: ReportCustomizationTemplate | ReportTemplatePatch | undefined
  ): val is ReportCustomizationTemplate =>
    Boolean(val && 'reportId' in val && 'pdf' in val && 'excel' in val && 'version' in val);

  const exportPdf = async (
    payload: Omit<UniversalReportPayload, 'metadata'> & {
      metadata?: Partial<UniversalReportPayload['metadata']> & { title: string };
    },
    options?: ReportExportOptions
  ) => {
    try {
      const { identity, branchId } = getExportScope(options);
      const fullMetadata = getExportMetadata(identity, payload.metadata);

      const source: UniversalReportPayload = { ...payload, metadata: fullMetadata };
      const reportDef = resolveTemplateDefinition(fullMetadata);
      let template: ReportCustomizationTemplate | undefined;
      if (isFullTemplate(options?.templateOverride)) {
        template = options.templateOverride;
      } else if (reportDef) {
        try {
          const base = await getReportTemplate(reportDef.id, branchId);
          template = mergeReportTemplateOverride(base, options?.templateOverride);
        } catch (error) {
          console.warn('Could not load custom template for PDF export:', error);
        }
      }
      const pdfSettings = template?.pdf || options?.templateOverride?.pdf;
      const hideZeroBalance = template?.hideZeroBalance ?? options?.templateOverride?.hideZeroBalance;
      if (options?.openInWorkspace ?? isElectronDesktopRuntime()) {
        openPdfDesignerWorkspace({
          title: fullMetadata.title,
          reportId: reportDef?.id || fullMetadata.reportTemplateId,
          branchId,
          payload: template ? source : applyPdfReportLayout(source, pdfSettings, hideZeroBalance),
          template,
        });
        return;
      }
      const finalPayload = applyPdfReportLayout(source, pdfSettings, hideZeroBalance);
      await downloadPdfReport(finalPayload);

      toast({
        title: 'PDF Export Complete 🟢',
        description: `Downloaded official certified ${fullMetadata.title} statement.`,
      });
    } catch (err: any) {
      console.error('PDF export error:', err);
      toast({
        variant: 'destructive',
        title: 'PDF Export Failed',
        description: err.message || 'Could not generate certified PDF report.',
      });
    }
  };

  const exportExcel = async (
    payload: Omit<UniversalReportPayload, 'metadata'> & {
      metadata?: Partial<UniversalReportPayload['metadata']> & { title: string };
    },
    options?: ReportExportOptions
  ) => {
    try {
      const { identity, branchId } = getExportScope(options);
      const fullMetadata = getExportMetadata(identity, payload.metadata);

      let finalTableData = { ...payload.tableData };
      let resolvedTemplate: ReportCustomizationTemplate | undefined;

      const reportDef = resolveTemplateDefinition(fullMetadata);
      if (isFullTemplate(options?.templateOverride)) {
        resolvedTemplate = options.templateOverride;
      } else if (reportDef) {
        try {
          const baseTpl = await getReportTemplate(reportDef.id, branchId);
          resolvedTemplate = mergeReportTemplateOverride(baseTpl, options?.templateOverride);
        } catch (tplErr) {
          console.warn('Could not load custom template for Excel export:', tplErr);
        }
      }

      if (resolvedTemplate) {
        if (resolvedTemplate.hideZeroBalance) {
          finalTableData = filterZeroBalanceRows(finalTableData);
          finalTableData.totalsRow = undefined;
        }
        fullMetadata.excelCustomization = {
          sheetName: resolvedTemplate.excel.sheetName, freezePanes: resolvedTemplate.excel.freezePanes,
          enableFilters: resolvedTemplate.excel.enableFilters, showTotalsRow: resolvedTemplate.excel.showTotalsRow,
          includeSummarySheet: resolvedTemplate.excel.includeSummarySheet, headerBgColor: resolvedTemplate.excel.headerBgColor,
          headerTextColor: resolvedTemplate.excel.headerTextColor, workbookTitle: resolvedTemplate.excel.workbookTitle,
          workbookAuthor: resolvedTemplate.excel.workbookAuthor, printOrientation: resolvedTemplate.excel.printOrientation,
          paperSize: resolvedTemplate.excel.paperSize,
        };
        const activeXlCols = [...resolvedTemplate.excel.columns].filter((c) => c.visible).sort((a, b) => a.order - b.order);
        if (activeXlCols.length > 0 && finalTableData.columns) {
          const origColMap = new Map(finalTableData.columns.map((c) => [c.id, c]));
          const mappedCols: ReportColumn[] = [];

          activeXlCols.forEach((ac) => {
            const orig = origColMap.get(ac.id);
            if (orig) {
              mappedCols.push({
                ...orig,
                header: ac.customHeader || orig.header,
                align: ac.align || orig.align,
                width: ac.width || orig.width,
              });
            }
          });

          if (mappedCols.length > 0) {
            const originalIdIndexes = new Map(finalTableData.columns.map((column, index) => [column.id, index]));
            const projectRow = (row: UniversalReportPayload['tableData']['rows'][number]) => Array.isArray(row)
              ? mappedCols.map((column) => row[originalIdIndexes.get(column.id)!])
              : row;
            finalTableData.rows = finalTableData.rows.map(projectRow);
            if (finalTableData.totalsRow) finalTableData.totalsRow = projectRow(finalTableData.totalsRow);
            finalTableData.columns = mappedCols;
          }
        }
      }

      if (fullMetadata.excelCustomization?.showTotalsRow === false) {
        finalTableData.totalsRow = undefined;
      } else if (fullMetadata.excelCustomization?.showTotalsRow === true && !finalTableData.totalsRow) {
        finalTableData.totalsRow = buildConfiguredTotalsRow(finalTableData);
      }

      const finalPayload: UniversalReportPayload = {
        ...payload,
        tableData: finalTableData,
        metadata: fullMetadata,
      };

      if (options?.openInWorkspace ?? isElectronDesktopRuntime()) {
        openExcelWorkspaceDialog({
          title: fullMetadata.title,
          fileName: `${payload.filename || fullMetadata.title}.xlsx`,
          reportId: reportDef?.id || fullMetadata.reportTemplateId,
          branchId,
          reportPayload: finalPayload,
        });
        return;
      }

      downloadExcelReport(finalPayload);

      toast({
        title: 'Excel Export Complete 🟢',
        description: `Downloaded structured ${fullMetadata.title} workbook with formulas and filters.`,
      });
    } catch (err: any) {
      console.error('Excel export error:', err);
      toast({
        variant: 'destructive',
        title: 'Excel Export Failed',
        description: err.message || 'Could not generate structured Excel report.',
      });
    }
  };

  return {
    branchIdentity,
    effectiveBranchId,
    exportPdf,
    exportExcel,
  };
}
