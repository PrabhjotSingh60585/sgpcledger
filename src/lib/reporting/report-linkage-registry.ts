import { ADDITIONAL_REPORT_DEFINITIONS } from '@/lib/report-designer/additional-report-definitions';
import { ReportDefinition } from '@/lib/report-designer/template-types';

export type ReportLifecycleStatus = 'active' | 'unverified' | 'deprecated' | 'disabled';

export interface VerifiedReportDefinition {
  id: string;
  title: string;
  moduleId: string;
  sourceRoute: string;
  sourceTab: string;
  sourceFunctionId: string;
  dataProviderId: string;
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
}

const SOURCE_ROUTES: Record<string, { route: string; tab: string }> = {
  accounting: { route: '/dashboard/accounts', tab: 'integration' },
  fee_management: { route: '/dashboard/fee-management', tab: 'reports' },
  banking: { route: '/dashboard/banking', tab: 'desk' },
  budget_management: { route: '/dashboard/budgets', tab: 'overview' },
  salary_payroll: { route: '/dashboard/salary', tab: 'audit' },
  staff_hr: { route: '/dashboard/staff', tab: 'directory' },
  students_admissions: { route: '/dashboard/student-management', tab: 'overview' },
  academic_management: { route: '/dashboard/academics', tab: 'overview' },
  purchase_expenses: { route: '/dashboard/bill-management', tab: 'overview' },
  admin_audit: { route: '/dashboard/auditor', tab: 'overview' },
};

const DISABLED_UNTIL_VERIFIED = new Set([
  'exec_institutional_performance',
  'exec_fee_recovery_comparison',
  'exec_branch_salary_expenditure',
  'exec_budget_utilization_ranking',
  'exec_sgpc_compliance_scorecard',
  'acad_learning_outcomes',
  'acad_question_bank_coverage',
  'purchase_ocr_discrepancy',
  'salary_unmapped_biometric',
  'sec_permission_violations',
]);

// Only report IDs with an explicit adapter branch are production-active. A
// category-level handler is not sufficient evidence for a report contract.
const EXPLICIT_PROVIDER_IDS = new Set([
  'acc_tally_recon', 'acc_unmapped_ledgers', 'acc_duplicate_vouchers', 'acc_missing_journal_register', 'acc_unbalanced_entries', 'acc_mapping_coverage', 'acc_posted_vs_unposted', 'acc_integration_health',
  'acc_day_book', 'acc_cash_book', 'acc_bank_book', 'acc_journal_register', 'acc_receipt_register', 'acc_payment_register', 'acc_contra_register', 'acc_group_summary',
  'acc_trial_balance_tally', 'acc_balance_sheet_tally', 'acc_income_expenditure_tally', 'acc_cash_flow_statement', 'acc_receivables_ageing', 'acc_payables_ageing', 'acc_cheque_register', 'acc_period_closing_audit', 'acc_reversal_register',
  'fee_demand_vs_collection', 'fee_aging_outstanding', 'fee_bank_credit_recon', 'fee_overrides_adjustments', 'fee_receivable_movement',
  'budget_sanctioned_vs_actual', 'budget_vs_commitments', 'advance_utilization_aging', 'grant_receipt_vs_utilization',
  'salary_variance_calc', 'salary_biometric_missing', 'salary_leave_deductions', 'staff_document_expiry',
  'purchase_three_way_match', 'stock_reorder_exceptions', 'acad_syllabus_completion', 'acad_subject_pass_pct', 'acad_student_of_month',
  'student_strength_movement', 'student_document_completeness', 'student_attendance_risk', 'bank_unmatched_transactions', 'bank_account_compliance',
  'admin_dispatch_delivery', 'sec_passkey_usage_audit', 'sec_2fa_compliance',
]);

function toVerifiedDefinition(def: ReportDefinition): VerifiedReportDefinition {
  const source = SOURCE_ROUTES[def.moduleId] || { route: '/dashboard', tab: 'overview' };
  const hasProvider = EXPLICIT_PROVIDER_IDS.has(def.id) && !DISABLED_UNTIL_VERIFIED.has(def.id);
  return {
    id: def.id,
    title: def.title,
    moduleId: def.moduleId,
    sourceRoute: source.route,
    sourceTab: source.tab,
    sourceFunctionId: `${def.moduleId}.reports.${def.id}`,
    dataProviderId: hasProvider ? `universal-report.${def.moduleId}` : '',
    templateId: def.id,
    renderingEngine: 'universal-report-engine',
    pdfHandler: 'buildPdfReport',
    excelHandler: 'buildExcelReport',
    printHandler: 'window.print / buildPdfReport',
    previewHandler: 'UniversalReportViewerDialog',
    requiredPermissions: ['reports.view', `${def.moduleId}.view`],
    supportedFilters: ['branch', 'financialYear', ...(def.supportedFilters || [])],
    supportedFormats: def.supportedFormats || [],
    branchScoped: true,
    supportsConsolidation: def.moduleId === 'admin_audit' || def.id.startsWith('exec_'),
    status: hasProvider ? 'active' : 'disabled',
  };
}

export const REPORT_LINKAGE_REGISTRY: Readonly<Record<string, VerifiedReportDefinition>> =
  Object.fromEntries(ADDITIONAL_REPORT_DEFINITIONS.map((def) => [def.id, toVerifiedDefinition(def)]));

export function getReportLinkage(reportId: string): VerifiedReportDefinition | undefined {
  return REPORT_LINKAGE_REGISTRY[reportId];
}

export function getActiveReportLinkages(): VerifiedReportDefinition[] {
  return Object.values(REPORT_LINKAGE_REGISTRY).filter((report) => report.status === 'active');
}
