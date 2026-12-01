import { ReportFilterCriteria } from './universal-report-data-adapter';

export const REPORT_FILTER_IDS = ['branch', 'financialYear', 'academicSession', 'dateRange', 'class', 'employee', 'account', 'budgetHead', 'status', 'search'] as const;

export function normalizeReportFilters(filters: ReportFilterCriteria = {}): ReportFilterCriteria {
  return {
    ...filters,
    branchId: filters.branchId && !['all-users', 'global'].includes(filters.branchId) ? filters.branchId : undefined,
    financialYear: filters.financialYear?.trim() || undefined,
    status: filters.status && filters.status !== 'all' ? filters.status : undefined,
    search: filters.search?.trim() || undefined,
  };
}
