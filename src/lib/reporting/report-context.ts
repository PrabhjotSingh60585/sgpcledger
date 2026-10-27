import { useMemo } from 'react';
import { useData } from '@/context/data-context';
import { resolveAuthenticatedBranchName } from './report-formatters';
import { UniversalReportPayload } from './report-types';
import { downloadPdfReport } from './pdf-report-builder';
import { downloadExcelReport } from './excel-report-builder';
import { useToast } from '@/hooks/use-toast';

export interface ReportContextState {
  branchIdentity: {
    name: string;
    address?: string;
    code?: string;
  };
  exportPdf: (payload: Omit<UniversalReportPayload, 'metadata'> & { metadata?: Partial<UniversalReportPayload['metadata']> & { title: string } }) => Promise<void>;
  exportExcel: (payload: Omit<UniversalReportPayload, 'metadata'> & { metadata?: Partial<UniversalReportPayload['metadata']> & { title: string } }) => void;
}

/**
 * Hook providing unified report context, branch resolution, and standardized download triggers
 */
export function useReportContext(): ReportContextState {
  const { currentUserProfile, branches, currentBranchId } = useData();
  const { toast } = useToast();

  const branchIdentity = useMemo(() => {
    return resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId);
  }, [currentUserProfile, branches, currentBranchId]);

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

      await downloadPdfReport({
        ...payload,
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

  const exportExcel = (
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

      downloadExcelReport({
        ...payload,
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
