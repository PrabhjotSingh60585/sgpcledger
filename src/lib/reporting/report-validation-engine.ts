import { getActiveReportLinkages, UNIVERSAL_REPORT_SOURCES, type VerifiedReportDefinition } from './report-linkage-registry';
import { isUniversalReportId, UNIVERSAL_REPORT_PROVIDERS } from './universal-report-providers';

export interface ReportReconciliationEvidence {
  reportId: string;
  snapshotId: string;
  sourceHref: string;
  providerId: string;
  snapshotHash: string;
  previewHash: string;
  pdfHash: string;
  excelHash: string;
  printHash: string;
  sourceReconciliationId: string;
  independentReviewId: string;
  checkedAt: string;
}

export interface ReportValidationResult {
  reportId: string;
  valid: boolean;
  checks: Record<string, boolean>;
  issues: string[];
  certification: 'pending' | 'passed' | 'failed';
  reconciledAt?: string;
}

export function validateReportLinkage(report: VerifiedReportDefinition, evidence?: ReportReconciliationEvidence): ReportValidationResult {
  const provider = isUniversalReportId(report.id) ? UNIVERSAL_REPORT_PROVIDERS[report.id] : undefined;
  const source = isUniversalReportId(report.id) ? UNIVERSAL_REPORT_SOURCES[report.id] : undefined;
  const checks = {
    active: report.status === 'active',
    dataProvider: Boolean(provider && report.dataProviderId === report.id && provider.dataKeys.every((key) => report.sourceCollections.includes(key))),
    sourceRoute: Boolean(source && report.sourceRoute === source.route && report.sourceTab === source.tab),
    sourceFunction: Boolean(source && report.sourceFile === source.file && report.sourceFunctionId === source.component),
    formats: report.supportedFormats.includes('pdf') && report.supportedFormats.includes('excel') &&
      report.pdfHandler === 'buildPdfReport' && report.excelHandler === 'buildExcelReport',
    filters: provider?.period === 'financial-year' ? report.supportedFilters.includes('financialYear') : !report.supportedFilters.includes('financialYear'),
    permissions: Boolean(source && report.branchScoped && report.sourcePermission?.slideId === source.permission.slideId && report.sourcePermission?.featureId === source.permission.featureId),
  };
  const issues = Object.entries(checks).filter(([, ok]) => !ok).map(([key]) => `Invalid ${key}`);
  const valid = issues.length === 0;
  if (!evidence) return { reportId: report.id, valid, checks, issues, certification: 'pending' };

  const sourceHref = report.sourceTab ? `${report.sourceRoute}?tab=${encodeURIComponent(report.sourceTab)}` : report.sourceRoute;
  const artifactHashes = [evidence.previewHash, evidence.pdfHash, evidence.excelHash, evidence.printHash];
  const reconciled = valid && evidence.reportId === report.id && evidence.providerId === report.dataProviderId &&
    evidence.sourceHref === sourceHref && Boolean(evidence.snapshotId && evidence.snapshotHash && evidence.sourceReconciliationId && evidence.independentReviewId) &&
    Number.isFinite(Date.parse(evidence.checkedAt)) && artifactHashes.every((hash) => hash === evidence.snapshotHash);
  if (!reconciled) issues.push('Evidence does not reconcile the operational source, immutable snapshot and every output.');
  return { reportId: report.id, valid, checks, issues, certification: reconciled ? 'passed' : 'failed', reconciledAt: reconciled ? evidence.checkedAt : undefined };
}

export function validateActiveReports(evidence: ReadonlyMap<string, ReportReconciliationEvidence> = new Map()): ReportValidationResult[] {
  return getActiveReportLinkages().map((report) => validateReportLinkage(report, evidence.get(report.id)));
}
