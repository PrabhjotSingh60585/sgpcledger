import { getActiveReportLinkages, VerifiedReportDefinition } from './report-linkage-registry';

export interface ReportValidationResult {
  reportId: string;
  valid: boolean;
  checks: Record<string, boolean>;
  issues: string[];
}

export function validateReportLinkage(report: VerifiedReportDefinition): ReportValidationResult {
  const checks = {
    dataProvider: Boolean(report.dataProviderId),
    sourceRoute: report.sourceRoute.startsWith('/'),
    sourceFunction: Boolean(report.sourceFunctionId),
    formats: report.supportedFormats.length > 0,
    filters: report.supportedFilters.includes('financialYear'),
  };
  const issues = Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => `Missing ${key}`);
  return { reportId: report.id, valid: issues.length === 0, checks, issues };
}

export function validateActiveReports(): ReportValidationResult[] {
  return getActiveReportLinkages().map(validateReportLinkage);
}
