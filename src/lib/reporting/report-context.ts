import { useMemo } from 'react';
import { useData } from '@/context/data-context';
import { resolveAuthenticatedBranchName } from './report-formatters';
import { UniversalReportPayload, ReportColumn } from './report-types';
import { downloadPdfReport } from './pdf-report-builder';
import { downloadExcelReport } from './excel-report-builder';
import { useToast } from '@/hooks/use-toast';
import { findReportDefinitionByTitle } from '@/lib/report-designer/report-registry';
import { getReportTemplate } from '@/lib/report-designer/template-store';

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
  const { currentUserProfile, branches, currentBranchId } = useData();
  const { toast } = useToast();

  const branchIdentity = useMemo(() => {
    return resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId);
  }, [currentUserProfile, branches, currentBranchId]);

  const effectiveBranchId = currentBranchId || currentUserProfile?.branchId || 'global';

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
      const reportDef = findReportDefinitionByTitle(fullMetadata.title);
      if (reportDef) {
        try {
          const tpl = await getReportTemplate(reportDef.id, effectiveBranchId);
          if (tpl) {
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

            // Apply orientation
            if (tpl.pdf.orientation && tpl.pdf.orientation !== 'auto') {
              finalOrientation = tpl.pdf.orientation;
            }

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

      const reportDef = findReportDefinitionByTitle(fullMetadata.title);
      if (reportDef) {
        try {
          const tpl = await getReportTemplate(reportDef.id, effectiveBranchId);
          if (tpl) {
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
