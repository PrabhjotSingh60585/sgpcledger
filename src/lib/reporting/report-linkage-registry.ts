import { ADDITIONAL_REPORT_DEFINITIONS } from '@/lib/report-designer/additional-report-definitions';
import type { ReportDefinition } from '@/lib/report-designer/template-types';
import { isUniversalReportId, UNIVERSAL_REPORT_PROVIDERS, type UniversalReportId } from './universal-report-providers';

export type ReportLifecycleStatus = 'active' | 'unverified' | 'deprecated' | 'disabled';

export interface ReportSourcePermission {
  slideId: string;
  featureId?: string;
}

interface OperationalReportSource {
  route: string;
  tab: string;
  component: string;
  file: string;
  permission: ReportSourcePermission;
}

export interface VerifiedReportDefinition {
  id: string;
  title: string;
  moduleId: string;
  sourceRoute: string;
  sourceTab: string;
  sourceFunctionId: string;
  sourceFile: string;
  sourcePermission?: ReportSourcePermission;
  dataProviderId: string;
  sourceCollections: readonly string[];
  templateId: string;
  renderingEngine: 'universal-report-engine' | 'dedicated-generator';
  pdfHandler: string;
  excelHandler: string;
  printHandler: string;
  previewHandler: string;
  requiredPermissions: string[];
  supportedFilters: string[];
  supportedFormats: string[];
  branchScoped: boolean;
  supportsConsolidation: boolean;
  status: ReportLifecycleStatus;
  reason: string;
  replacementId?: string;
}

export const UNIVERSAL_REPORT_SOURCES: Readonly<Partial<Record<UniversalReportId, OperationalReportSource>>> = {
  salary_biometric_missing: {
    route: '/dashboard/salary', tab: 'attendance', component: 'SalaryManagementPage',
    file: 'src/app/dashboard/salary/page.tsx', permission: { slideId: 'salary', featureId: 'attendance' },
  },
  purchase_three_way_match: {
    route: '/dashboard/bill-management', tab: 'purchase-workflow', component: 'BillManagementClient',
    file: 'src/app/dashboard/bill-management/bill-management-client.tsx', permission: { slideId: 'procurement', featureId: 'purchase_orders' },
  },
  bank_unmatched_transactions: {
    route: '/dashboard/accounts', tab: 'brs', component: 'AccountsHubPage',
    file: 'src/app/dashboard/accounts/page.tsx', permission: { slideId: 'accounts', featureId: 'reports' },
  },
  stock_reorder_exceptions: {
    route: '/dashboard/inventory', tab: 'central-stock', component: 'InventoryClient',
    file: 'src/app/dashboard/inventory/inventory-client.tsx', permission: { slideId: 'inventory', featureId: 'stock_items' },
  },
  staff_document_expiry: {
    route: '/dashboard/staff-documents', tab: 'verification', component: 'StaffManagementHub',
    file: 'src/components/staff/staff-management-hub.tsx', permission: { slideId: 'salary' },
  },
};

const DEDICATED_REPLACEMENTS: Readonly<Record<string, string>> = {
  acc_tally_recon: 'official_tally_reconciliation',
  acc_day_book: 'official_day_book',
  acc_journal_register: 'official_journal_vouchers',
  acc_group_summary: 'official_account_group_summary',
  acc_trial_balance_tally: 'official_trial_balance',
  acc_balance_sheet_tally: 'official_balance_sheet',
  acc_income_expenditure_tally: 'official_income_expenditure',
  acc_cheque_register: 'official_cheque_register',
  acc_period_closing_audit: 'official_period_closing',
  budget_sanctioned_vs_actual: 'bud_3_head_utilisation',
  budget_vs_commitments: 'bud_3_head_utilisation',
  advance_utilization_aging: 'orig_outstanding_advances',
};

const PROVIDER_REPAIR_REASONS: Readonly<Record<string, string>> = {
  fee_demand_vs_collection: 'Demand and concessions require approved student-level fee assessments. The previous provider used a fallback amount and a fixed concession percentage.',
  fee_aging_outstanding: 'Ageing requires unpaid charge records with actual due dates and reconciled receipts. The previous provider split overdue amounts by fixed percentages.',
  fee_receivable_movement: 'Opening and closing receivables require a source-reconciled ledger roll-forward. The previous provider used fixed figures.',
  acad_syllabus_completion: 'Requires recorded curriculum plans and dated progress records. The previous provider used fixed chapter counts.',
  acad_subject_pass_pct: 'Requires published, institution-scoped examination results and a defined denominator. The previous provider used sample counts.',
  acad_student_of_month: 'Requires actual recorded awards and nominations. The previous provider had no authoritative awards source.',
  acc_integration_health: 'Requires real integration events and reconciliation exceptions. The previous provider emitted fixed grades and exception counts.',
  salary_variance_calc: 'Requires independently reconciled biometric attendance and disbursements linked to payroll records. The separate Salary Audit page retains its month comparison.',
};

function toVerifiedDefinition(definition: ReportDefinition): VerifiedReportDefinition {
  const provider = isUniversalReportId(definition.id) ? UNIVERSAL_REPORT_PROVIDERS[definition.id] : undefined;
  const source = isUniversalReportId(definition.id) ? UNIVERSAL_REPORT_SOURCES[definition.id] : undefined;
  const replacementId = DEDICATED_REPLACEMENTS[definition.id];
  const active = Boolean(provider && source);
  const status = active ? 'active' : replacementId ? 'deprecated' : 'disabled';
  return {
    id: definition.id,
    title: definition.title,
    moduleId: definition.moduleId,
    sourceRoute: source?.route || '',
    sourceTab: source?.tab || '',
    sourceFunctionId: source?.component || '',
    sourceFile: source?.file || '',
    sourcePermission: source?.permission,
    dataProviderId: active ? definition.id : '',
    sourceCollections: provider?.dataKeys || [],
    templateId: definition.id,
    renderingEngine: 'universal-report-engine',
    pdfHandler: active ? 'buildPdfReport' : '',
    excelHandler: active ? 'buildExcelReport' : '',
    printHandler: active ? 'InAppDownloaderPreview.printPreview' : '',
    previewHandler: active ? 'UniversalReportViewerDialog' : '',
    requiredPermissions: source ? ['report:read', `${source.permission.slideId}:read`] : [],
    supportedFilters: provider ? ['branch', ...(provider.period === 'financial-year' ? ['financialYear'] : []), 'search'] : [],
    supportedFormats: active ? definition.supportedFormats : [],
    branchScoped: true,
    supportsConsolidation: provider?.supportsConsolidation || false,
    status,
    reason: active
      ? 'Connected to an explicit institutional provider and operational source. Release certification requires artifact reconciliation and independent review.'
      : replacementId
        ? `Superseded by the operational report ${replacementId}.`
        : PROVIDER_REPAIR_REASONS[definition.id] || 'No source-reconciled institutional provider is registered for this report definition.',
    replacementId,
  };
}

export const REPORT_LINKAGE_REGISTRY: Readonly<Record<string, VerifiedReportDefinition>> =
  Object.fromEntries(ADDITIONAL_REPORT_DEFINITIONS.map((definition) => [definition.id, toVerifiedDefinition(definition)]));

export function getReportLinkage(reportId: string): VerifiedReportDefinition | undefined {
  return Object.hasOwn(REPORT_LINKAGE_REGISTRY, reportId) ? REPORT_LINKAGE_REGISTRY[reportId] : undefined;
}

export function getActiveReportLinkages(): VerifiedReportDefinition[] {
  return Object.values(REPORT_LINKAGE_REGISTRY).filter((report) => report.status === 'active');
}

export function getReportSourceHref(reportId: string): string | undefined {
  const report = getReportLinkage(reportId);
  if (report?.status !== 'active') return;
  return report.sourceTab ? `${report.sourceRoute}?tab=${encodeURIComponent(report.sourceTab)}` : report.sourceRoute;
}
