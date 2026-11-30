import { useMemo } from 'react';
import { useData } from '@/context/data-context';
import { resolveAuthenticatedBranchName, parseNumericValue } from './report-formatters';
import { UniversalReportPayload, ReportColumn } from './report-types';
import { downloadPdfReport } from './pdf-report-builder';
import { downloadExcelReport } from './excel-report-builder';
import { useToast } from '@/hooks/use-toast';
import { findReportDefinitionByTitle, getReportDefinition } from '@/lib/report-designer/report-registry';
import { getReportTemplate } from '@/lib/report-designer/template-store';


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

export interface ReportContextState {
  branchIdentity: {
    name: string;
    address?: string;
    code?: string;
  };
  exportPdf: (
    payload: Omit<UniversalReportPayload, 'metadata'> & {
      metadata?: Partial<UniversalReportPayload['metadata']> & { title: string };
    }
  ) => Promise<void>;
  exportExcel: (
    payload: Omit<UniversalReportPayload, 'metadata'> & {
      metadata?: Partial<UniversalReportPayload['metadata']> & { title: string };
    }
  ) => void;
}

/**
 * Hook providing unified report context, branch resolution, and standardized download triggers
 * Automatically applies school customized report templates if configured in School Customization.
 */
export function useReportContext(): ReportContextState {
  const { currentUserProfile, branches, currentBranchId, selectedUserIdForAdmin, allUsers } = useData();
  const { toast } = useToast();

  const branchIdentity = useMemo(() => {
    return resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId);
  }, [currentUserProfile, branches, currentBranchId]);

  const selectedAdminUser = selectedUserIdForAdmin
    ? allUsers?.find((user: any) => user.uid === selectedUserIdForAdmin)
    : undefined;
  const effectiveBranchId = selectedAdminUser?.branchId || selectedAdminUser?.branchCode || currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || 'global';

  const resolveTemplateDefinition = (metadata: UniversalReportPayload['metadata']) =>
    (metadata.reportTemplateId ? getReportDefinition(metadata.reportTemplateId) : undefined) ||
    findReportDefinitionByTitle(metadata.title);

  const exportPdf = async (
    payload: Omit<UniversalReportPayload, 'metadata'> & {
      metadata?: Partial<UniversalReportPayload['metadata']> & { title: string };
    }
  ) => {
    try {
      const fullMetadata: UniversalReportPayload['metadata'] = {
        title: payload.metadata?.title || 'Report',
        branchName: branchIdentity.name,
        branchAddress: branchIdentity.address,
        branchCode: branchIdentity.code,
        ...payload.metadata,
      };

      let finalTableData = { ...payload.tableData };
      let finalOrientation = payload.orientation;

      // Check if custom template exists for this report
      const reportDef = resolveTemplateDefinition(fullMetadata);
      if (reportDef) {
        try {
          const tpl = await getReportTemplate(reportDef.id, effectiveBranchId);
          if (tpl) {
            if (tpl.hideZeroBalance) {
              finalTableData = filterZeroBalanceRows(finalTableData);
              finalTableData.totalsRow = undefined;
            }
            // Apply customized watermark if present
            if (tpl.pdf.watermarkText && !fullMetadata.watermarkText) {
              fullMetadata.watermarkText = tpl.pdf.watermarkText;
            }

            // Apply customized signatories if present
            if (tpl.pdf.signatories && tpl.pdf.signatories.length > 0 && !fullMetadata.signatories) {
              fullMetadata.signatories = tpl.pdf.signatories.map((s) => ({
                title: s.title,
                name: s.name,
                designation: s.designation,
              }));
            }

            // Apply page setup and table styling to the shared exporter (not only the sample designer export).
            if (tpl.pdf.orientation && tpl.pdf.orientation !== 'auto') {
              finalOrientation = tpl.pdf.orientation;
            }
            fullMetadata.pdfCustomization = {
              paperSize: tpl.pdf.paperSize,
              marginTop: tpl.pdf.marginTop, marginBottom: tpl.pdf.marginBottom,
              marginLeft: tpl.pdf.marginLeft, marginRight: tpl.pdf.marginRight,
              showHeader: tpl.pdf.showHeader, showFooter: tpl.pdf.showFooter,
              showPageNumber: tpl.pdf.showPageNumber, pageNumberFormat: tpl.pdf.pageNumberFormat,
              customHeaderText: tpl.pdf.customHeaderText, customFooterText: tpl.pdf.customFooterText,
              confidentialityNotice: tpl.pdf.confidentialityNotice,
              schoolName: tpl.pdf.schoolName, address: tpl.pdf.address, phone: tpl.pdf.phone, email: tpl.pdf.email,
              headerBgColor: tpl.pdf.headerBgColor, headerTextColor: tpl.pdf.headerTextColor, headerAccentColor: tpl.pdf.headerAccentColor,
              showReportingPeriod: tpl.pdf.showReportingPeriod, showGeneratedDate: tpl.pdf.showGeneratedDate,
              fontSize: tpl.pdf.fontSize, headerFontSize: tpl.pdf.headerFontSize, rowHeight: tpl.pdf.rowHeight,
              tableHeaderBgColor: tpl.pdf.tableHeaderBgColor, tableHeaderTextColor: tpl.pdf.tableHeaderTextColor,
              tableBorderColor: tpl.pdf.tableBorderColor, tableBorderWidth: tpl.pdf.tableBorderWidth,
              zebraStriping: tpl.pdf.zebraStriping, zebraColor: tpl.pdf.zebraColor,
              showGrandTotals: tpl.pdf.showGrandTotals, totalsBgColor: tpl.pdf.totalsBgColor,
              totalsTextColor: tpl.pdf.totalsTextColor,
              hideZeroBalance: tpl.hideZeroBalance,
              reportTitle: tpl.pdf.reportTitle,
              reportSubtitle: tpl.pdf.reportSubtitle,
            };
            if (typeof tpl.pdf.reportTitle === 'string') fullMetadata.title = tpl.pdf.reportTitle;
            if (typeof tpl.pdf.reportSubtitle === 'string') fullMetadata.subtitle = tpl.pdf.reportSubtitle;

            // Apply customized columns
            const activePdfCols = [...tpl.pdf.columns].filter((c) => c.visible).sort((a, b) => a.order - b.order);
            if (activePdfCols.length > 0 && finalTableData.columns) {
              const origColMap = new Map(finalTableData.columns.map((c) => [c.id, c]));
              const mappedCols: ReportColumn[] = [];

              activePdfCols.forEach((ac) => {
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
                finalTableData.columns = mappedCols;
              }
            }
          }
        } catch (tplErr) {
          console.warn('Could not load custom template for PDF export:', tplErr);
        }
      }

      if (fullMetadata.pdfCustomization?.showGrandTotals === false) {
        finalTableData.totalsRow = undefined;
      } else if (fullMetadata.pdfCustomization?.showGrandTotals === true && !finalTableData.totalsRow) {
        finalTableData.totalsRow = buildConfiguredTotalsRow(finalTableData);
      }

      await downloadPdfReport({
        ...payload,
        tableData: finalTableData,
        orientation: finalOrientation,
        metadata: fullMetadata,
      });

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
    }
  ) => {
    try {
      const fullMetadata: UniversalReportPayload['metadata'] = {
        title: payload.metadata?.title || 'Report',
        branchName: branchIdentity.name,
        branchAddress: branchIdentity.address,
        branchCode: branchIdentity.code,
        ...payload.metadata,
      };

      let finalTableData = { ...payload.tableData };

      const reportDef = resolveTemplateDefinition(fullMetadata);
      if (reportDef) {
        try {
          const tpl = await getReportTemplate(reportDef.id, effectiveBranchId);
          if (tpl) {
            if (tpl.hideZeroBalance) {
              finalTableData = filterZeroBalanceRows(finalTableData);
              finalTableData.totalsRow = undefined;
            }
            fullMetadata.excelCustomization = {
              sheetName: tpl.excel.sheetName, freezePanes: tpl.excel.freezePanes,
              enableFilters: tpl.excel.enableFilters, showTotalsRow: tpl.excel.showTotalsRow,
              includeSummarySheet: tpl.excel.includeSummarySheet, headerBgColor: tpl.excel.headerBgColor,
              headerTextColor: tpl.excel.headerTextColor, workbookTitle: tpl.excel.workbookTitle,
              workbookAuthor: tpl.excel.workbookAuthor, printOrientation: tpl.excel.printOrientation,
              paperSize: tpl.excel.paperSize,
            };
            const activeXlCols = [...tpl.excel.columns].filter((c) => c.visible).sort((a, b) => a.order - b.order);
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
                finalTableData.columns = mappedCols;
              }
            }
          }
        } catch (tplErr) {
          console.warn('Could not load custom template for Excel export:', tplErr);
        }
      }

      if (fullMetadata.excelCustomization?.showTotalsRow === false) {
        finalTableData.totalsRow = undefined;
      } else if (fullMetadata.excelCustomization?.showTotalsRow === true && !finalTableData.totalsRow) {
        finalTableData.totalsRow = buildConfiguredTotalsRow(finalTableData);
      }

      downloadExcelReport({
        ...payload,
        tableData: finalTableData,
        metadata: fullMetadata,
      });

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
    exportPdf,
    exportExcel,
  };
}
