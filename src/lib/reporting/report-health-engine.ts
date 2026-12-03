import { getActiveReportLinkages, REPORT_LINKAGE_REGISTRY } from './report-linkage-registry';
import { validateActiveReports, type ReportReconciliationEvidence } from './report-validation-engine';

export interface ReportHealthSnapshot {
  verifiedReports: number;
  linkedReports: number;
  brokenConnections: number;
  duplicateReports: number;
  missingDataProviders: number;
  lastValidatedAt: string | null;
}

export function getReportHealthSnapshot(evidence?: ReadonlyMap<string, ReportReconciliationEvidence>): ReportHealthSnapshot {
  const reports = getActiveReportLinkages();
  const validations = validateActiveReports(evidence);
  const titles = new Set<string>();
  const duplicateReports = reports.filter((report) => {
    const key = report.title.trim().toLowerCase();
    if (titles.has(key)) return true;
    titles.add(key);
    return false;
  }).length;
  return {
    verifiedReports: validations.filter((result) => result.certification === 'passed').length,
    linkedReports: validations.filter((result) => result.valid).length,
    brokenConnections: validations.filter((result) => !result.valid || result.certification === 'failed').length,
    duplicateReports,
    missingDataProviders: Object.values(REPORT_LINKAGE_REGISTRY).filter((report) => report.status === 'disabled' && !report.dataProviderId).length,
    lastValidatedAt: validations.reduce<string | null>((latest, result) => {
      return result.reconciledAt && (!latest || Date.parse(result.reconciledAt) > Date.parse(latest)) ? result.reconciledAt : latest;
    }, null),
  };
}
