import { getActiveReportLinkages } from './report-linkage-registry';
import { validateActiveReports } from './report-validation-engine';

export interface ReportHealthSnapshot {
  verifiedReports: number;
  brokenConnections: number;
  duplicateReports: number;
  missingDataProviders: number;
  lastValidatedAt: string;
}

export function getReportHealthSnapshot(): ReportHealthSnapshot {
  const reports = getActiveReportLinkages();
  const validations = validateActiveReports();
  const titles = new Set<string>();
  const duplicateReports = reports.filter((report) => {
    const key = report.title.trim().toLowerCase();
    if (titles.has(key)) return true;
    titles.add(key);
    return false;
  }).length;
  return {
    verifiedReports: validations.filter((result) => result.valid).length,
    brokenConnections: validations.filter((result) => !result.valid).length,
    duplicateReports,
    missingDataProviders: reports.filter((report) => !report.dataProviderId).length,
    lastValidatedAt: new Date().toISOString(),
  };
}
