import * as React from 'react';
import {
  CalendarDays,
  Fingerprint,
  ShieldCheck,
  FileSpreadsheet,
  Brush,
  GraduationCap,
  TrendingUp,
  ClipboardList,
  CheckCircle,
  Landmark,
  Users,
  BookCheck,
  Scale,
  Building2,
  FileText,
  AlertTriangle,
  Coins,
  Hourglass,
  Send,
  Receipt,
  PiggyBank,
  Warehouse,
  FileImage,
  ClipboardCheck,
  Layers,
  BookOpen,
  Sparkles,
  Lock,
  Truck,
  Bus,
  Network,
  HelpCircle,
} from 'lucide-react';
import { ReportDefinition } from '@/lib/report-designer/template-types';
import { ENHANCED_FEE_REPORT_DEFINITIONS } from '@/lib/fee-receipt-reconciliation-engine';
import { ADDITIONAL_REPORT_DEFINITIONS } from '@/lib/report-designer/additional-report-definitions';
import { getActiveReportLinkages, getReportSourceHref, type ReportSourcePermission } from './report-linkage-registry';

export const UNIFIED_REPORT_CATEGORIES = [
  'All Reports',
  'Accounting & Tally',
  'Fee Management',
  'Banking & Payments',
  'Budget & Grants',
  'Advances & Expenses',
  'Salary & Payroll',
  'Staff & Attendance',
  'Students & Admissions',
  'Academics & Teaching',
  'Purchase, Inventory & Assets',
  'Administration & Governance',
] as const;

export type UnifiedReportCategory = typeof UNIFIED_REPORT_CATEGORIES[number];

export interface CategoryMeta {
  id: UnifiedReportCategory;
  name: string;
  punjabi: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

export const CATEGORY_METADATA: Record<UnifiedReportCategory, CategoryMeta> = {
  'All Reports': {
    id: 'All Reports',
    name: 'All Reports',
    punjabi: 'ਸਾਰੀਆਂ ਰਿਪੋਰਟਾਂ',
    icon: Layers,
    description: 'Comprehensive directory of all institutional financial, academic, and administrative reports.',
  },
  'Accounting & Tally': {
    id: 'Accounting & Tally',
    name: 'Accounting & Tally',
    punjabi: 'ਲੇਖਾ-ਜੋਖਾ ਅਤੇ ਟੈਲੀ ਮਿਲਾਨ',
    icon: Scale,
    description: 'General Ledger, Cash Book, Day Book, Trial Balance, Tally ERP sync, and statutory tax registers.',
  },
  'Fee Management': {
    id: 'Fee Management',
    name: 'Fee Management',
    punjabi: 'ਫੀਸ ਪ੍ਰਬੰਧਨ ਅਤੇ ਰਿਕਵਰੀ',
    icon: Receipt,
    description: 'Student fee collections, outstanding dues, head-wise summaries, concessions, and QR verification.',
  },
  'Banking & Payments': {
    id: 'Banking & Payments',
    name: 'Banking & Payments',
    punjabi: 'ਬੈਂਕਿੰਗ ਅਤੇ ਭੁਗਤਾਨ',
    icon: Landmark,
    description: 'Bank Reconciliation Statements (BRS), cheque registers, NEFT/RTGS submission sheets, and bank charges.',
  },
  'Budget & Grants': {
    id: 'Budget & Grants',
    name: 'Budget & Grants',
    punjabi: 'ਬਜਟ ਅਤੇ ਗ੍ਰਾਂਟ ਪ੍ਰਬੰਧਨ',
    icon: Coins,
    description: 'SGPC 61-Head Comparative Budget Proforma, sanctioned grants, allocations, and utilization tracking.',
  },
  'Advances & Expenses': {
    id: 'Advances & Expenses',
    name: 'Advances & Expenses',
    punjabi: 'ਪੇਸ਼ਗੀਆਂ ਅਤੇ ਖਰਚੇ',
    icon: Hourglass,
    description: 'Staff & party advances aging, monthly cash/expense reconciliation, and pending payment liabilities.',
  },
  'Salary & Payroll': {
    id: 'Salary & Payroll',
    name: 'Salary & Payroll',
    punjabi: 'ਤਨਖਾਹ ਅਤੇ ਪੇਰੋਲ',
    icon: Brush,
    description: 'Consolidated salary bills, pending arrears proforma, increment registers, EPF/ESI, and payroll audits.',
  },
  'Staff & Attendance': {
    id: 'Staff & Attendance',
    name: 'Staff & Attendance',
    punjabi: 'ਸਟਾਫ਼ ਅਤੇ ਹਾਜ਼ਰੀ',
    icon: CalendarDays,
    description: 'Biometric punch sync logs, monthly attendance sheets, staff service books, leaves, and bank accounts.',
  },
  'Students & Admissions': {
    id: 'Students & Admissions',
    name: 'Students & Admissions',
    punjabi: 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਦਾਖਲੇ',
    icon: GraduationCap,
    description: 'Session admissions registers, class-wise strength matrix, demographics, and transfer certificates.',
  },
  'Academics & Teaching': {
    id: 'Academics & Teaching',
    name: 'Academics & Teaching',
    punjabi: 'ਅਕਾਦਮਿਕ, ਪ੍ਰੀਖਿਆ ਅਤੇ ਈ-ਲਰਨਿੰਗ',
    icon: BookOpen,
    description: 'Term marksheets, board exam analytics, grade registers, lesson plans, smart board logs, and library registers.',
  },
  'Purchase, Inventory & Assets': {
    id: 'Purchase, Inventory & Assets',
    name: 'Purchase, Inventory & Assets',
    punjabi: 'ਖਰੀਦ, ਸਟਾਕ ਅਤੇ ਜਾਇਦਾਦ',
    icon: Warehouse,
    description: 'Store material inventory, deadstock audits, vendor purchase registers, bills, fixed asset registers, and depreciation.',
  },
  'Administration & Governance': {
    id: 'Administration & Governance',
    name: 'Administration & Governance',
    punjabi: 'ਪ੍ਰਸ਼ਾਸਨ ਅਤੇ ਪੱਤਰ ਵਿਹਾਰ',
    icon: ClipboardCheck,
    description: 'Managing committee resolutions, inspection checklists, Inward/Outward Dak Master Diary, circulars, and duty rosters.',
  },
};

export interface UnifiedReportItem {
  id: string;
  title: string;
  punjabiTitle?: string;
  description: string;
  format: string;
  href?: string;
  sourceHref?: string;
  sourcePermission?: ReportSourcePermission;
  registryId?: string;
  icon: React.ComponentType<{ className?: string }>;
  category: UnifiedReportCategory;
  badge?: string;
  isExisting: boolean;
  adminOnly?: boolean;
}

// Original catalog definitions stay inspectable for migration and audit.
export const PRESERVED_ORIGINAL_REPORTS: UnifiedReportItem[] = [
  // 1. Staff & Attendance
  {
    id: 'orig_attendance_sheet',
    title: 'Monthly Attendance Bill',
    description: 'Live attendance report with an on-screen review and formatted PDF download.',
    format: 'PDF / LIVE REVIEW',
    href: '/dashboard/reports/attendance-sheet',
    icon: CalendarDays,
    category: 'Staff & Attendance',
    badge: 'Live Preview',
    isExisting: true,
  },
  {
    id: 'orig_leave_data',
    title: 'Leave Audit Journal',
    description: 'Comprehensive breakdown of Casual (CL), Medical (ML) and LWP occurrences with quota balances.',
    format: 'PDF',
    href: '/dashboard/reports/leave-data',
    icon: ClipboardList,
    category: 'Staff & Attendance',
    isExisting: true,
  },
  {
    id: 'orig_employee_accounts',
    title: 'Employee A/C Directory',
    description: 'Verified bank and IFSC details for staff registry and direct deposit verification.',
    format: 'PDF',
    href: '/dashboard/reports/employee-accounts',
    icon: Landmark,
    category: 'Staff & Attendance',
    isExisting: true,
  },
  {
    id: 'orig_employee_list',
    title: 'Institutional Staff List',
    description: 'Categorized employee roster with designations, contractual metadata, and status.',
    format: 'PDF',
    href: '/dashboard/reports/employee-list',
    icon: Users,
    category: 'Staff & Attendance',
    isExisting: true,
  },

  // 2. Salary & Payroll
  {
    id: 'orig_pending_salaries',
    title: 'Pending Salaries & Arrears Schedule',
    description: 'Official SGPC Pending Salary Proforma with direct branch data fetch, arrear multipliers, PDF downloads, and auto-settlement.',
    format: 'PDF',
    href: '/dashboard/reports/pending-salaries',
    icon: FileSpreadsheet,
    category: 'Salary & Payroll',
    badge: 'Pending Proforma',
    isExisting: true,
  },
  {
    id: 'orig_salary_audit',
    title: 'Salary Audit & Matching',
    description: 'Audit trace comparing current cycle to previous month and base contract structures.',
    format: 'PDF / LIVE',
    href: '/dashboard/reports/salary-audit',
    icon: ShieldCheck,
    category: 'Salary & Payroll',
    isExisting: true,
  },
  {
    id: 'orig_salary_bill',
    title: 'Consolidated Salary Bill',
    description: 'Live salary register with staff-group review, editable PDF layout settings, and formatted PDF preview/export.',
    format: 'PDF / LIVE REVIEW',
    href: '/dashboard/reports/salary-bill',
    icon: Brush,
    category: 'Salary & Payroll',
    badge: 'Live Preview',
    isExisting: true,
  },
  {
    id: 'orig_increments',
    title: 'Staff Increment Audit',
    description: 'Permanent registry of all base-rate adjustments, pay scales, grades, extra benefits, and career increments.',
    format: 'PDF',
    href: '/dashboard/reports/increments',
    icon: TrendingUp,
    category: 'Salary & Payroll',
    isExisting: true,
  },

  // 3. Accounting & Tally
  {
    id: 'orig_ledger',
    title: 'General Ledger & Vouchers',
    description: 'Chronological transaction history for individual accounts, funds, ledgers, and voucher audits.',
    format: 'PDF',
    href: '/dashboard/reports/ledger',
    icon: FileText,
    category: 'Accounting & Tally',
    isExisting: true,
  },
  {
    id: 'orig_tally',
    title: 'Tally ERP & Ledger Sync Report',
    description: 'Audit verification of XML exported vouchers, Tally ledger mapping status, uncommitted imports, and general ledger synchronization.',
    format: 'PDF / XML / LIVE',
    href: '/dashboard/reports/tally',
    icon: FileSpreadsheet,
    category: 'Accounting & Tally',
    badge: 'Tally XML',
    isExisting: true,
  },
  {
    id: 'orig_opening_balances',
    title: 'Opening Balance Log',
    description: 'Verified start-of-period bank and ledger balances across branch accounts.',
    format: 'PDF',
    href: '/dashboard/reports/opening-balances',
    icon: Coins,
    category: 'Accounting & Tally',
    isExisting: true,
  },
  {
    id: 'orig_tax_compliance',
    title: 'GST, TDS & Tax Compliance Register',
    description: 'Statutory purchase register, invoice GST breakdown (CGST/SGST/IGST), vendor TDS deduction register, and reconciliation reports.',
    format: 'PDF',
    href: '/dashboard/reports/tax-compliance',
    icon: Receipt,
    category: 'Accounting & Tally',
    badge: 'Tax / TDS',
    isExisting: true,
  },

  // 4. Advances & Expenses
  {
    id: 'orig_monthly_summary',
    title: 'Advance & Expense Summary',
    description: 'The definitive monthly reconciliation document balancing initial cash, advances, and expenses.',
    format: 'PDF / EXCEL',
    href: '/dashboard/reports/monthly-summary',
    icon: BookCheck,
    category: 'Advances & Expenses',
    isExisting: true,
  },
  {
    id: 'orig_beneficiary_ledger',
    title: 'Beneficiary Ledger',
    description: 'Chronological transaction history for individual parties, vendors, and beneficiaries.',
    format: 'PDF',
    href: '/dashboard/reports/ledger',
    icon: FileText,
    category: 'Advances & Expenses',
    isExisting: true,
  },
  {
    id: 'orig_outstanding_advances',
    title: 'Outstanding Advances Aging',
    description: 'Urgent list of unadjusted financial liabilities and overdue petty cash advances.',
    format: 'PDF',
    href: '/dashboard/reports/outstanding-advances',
    icon: AlertTriangle,
    category: 'Advances & Expenses',
    isExisting: true,
  },
  {
    id: 'orig_pending_payments',
    title: 'Pending Liabilities & Claims',
    description: 'Verified expense claims awaiting final disbursement clearance.',
    format: 'PDF',
    href: '/dashboard/reports/pending-payments',
    icon: Hourglass,
    category: 'Advances & Expenses',
    isExisting: true,
  },

  // 5. Fee Management
  {
    id: 'orig_class_fee_summary',
    title: 'Fee Reports Suite & QR Audit Hub',
    description: 'Official 13-in-1 institutional fee audit portal covering SGPC 20-Column Comparative Budget Proforma (2025-26), 16-Column Annual Audit (2024-25), Class Summaries, Student Registers, Paid/Unpaid Defaulters, Head-wise Splits, Discounts, Cheques, Transport, Month-wise Collection, and Multi-Year Arrears with live QR code validation and PDF downloads.',
    format: 'PDF',
    href: '/dashboard/reports/class-fee-summary',
    icon: Receipt,
    category: 'Fee Management',
    badge: '13-in-1 Suite',
    isExisting: true,
  },
  {
    id: 'orig_fee_concessions',
    title: 'Fee Concession & Scholarship Audit',
    description: 'Detailed verification of SGPC Dharmi student concessions, staff child discounts, management merit waivers, and sanction authorizations.',
    format: 'PDF / EXCEL',
    href: '/dashboard/reports/class-fee-summary',
    icon: Receipt,
    category: 'Fee Management',
    badge: 'Fee Waiver',
    isExisting: true,
  },
  ...ENHANCED_FEE_REPORT_DEFINITIONS.map((def) => ({
    id: `fee_recon_${def.id}`,
    title: def.title,
    punjabiTitle: def.punjabiTitle,
    description: def.description,
    format: def.id === 'monthly-fee-receipt-register' ? 'EXCEL / PDF' : 'PDF / EXCEL',
    href: `/dashboard/reports/class-fee-summary?report=${def.id}`,
    icon:
      def.id === 'cash-deposit-register' || def.id === 'cash-custody-report'
        ? Landmark
        : def.id === 'receipt-sequence-audit' || def.id === 'fee-collection-reconciliation-exceptions'
          ? ShieldCheck
          : def.id === 'cash-online-reconciliation'
            ? Scale
            : def.id === 'monthly-fee-receipt-register'
              ? FileSpreadsheet
              : Receipt,
    category: 'Fee Management' as const,
    badge: def.badge,
    isExisting: false,
  })),

  // 6. Banking & Payments
  {
    id: 'orig_approved_salary_bank',
    title: 'Bank Submission Sheet',
    description: 'Authorized summary formatted for electronic fund transfers (NEFT/RTGS).',
    format: 'PDF',
    href: '/dashboard/reports/approved-salary',
    icon: CheckCircle,
    category: 'Banking & Payments',
    isExisting: true,
  },

  // 7. Budget & Grants
  {
    id: 'orig_budget_summary',
    title: 'Grant Portfolio Matrix',
    description: 'Specialized tracking for institutional grant funds, sanctions, and utilization certificates.',
    format: 'PDF',
    href: '/dashboard/reports/budget-summary',
    icon: PiggyBank,
    category: 'Budget & Grants',
    isExisting: true,
  },
  {
    id: 'orig_sgpc_budget_proforma',
    title: 'Official SGPC Budget Proforma',
    punjabiTitle: 'ਅਧਿਕਾਰਤ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਬਜਟ ਪ੍ਰੋਫਾਰਮਾ',
    description: 'Official 13-Column Comparative Budget Proforma covering 61 standardized SGPC income, P/L grant and expenditure heads with bilingual Gurmukhi proforma.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=preview&report=official_proforma',
    icon: Coins,
    category: 'Budget & Grants',
    badge: 'SGPC Official',
    isExisting: true,
  },
  {
    id: 'orig_advance_summary',
    title: 'Budget Line Summary',
    description: 'Head-wise allotment vs actual utilization overview for institutional audits.',
    format: 'PDF',
    href: '/dashboard/reports/advance-summary',
    icon: TrendingUp,
    category: 'Budget & Grants',
    isExisting: true,
  },
  {
    id: 'bud_3_approved_register',
    title: 'Approved Budget Register',
    punjabiTitle: 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ ਰਜਿਸਟਰ',
    description: 'Financial-year register of sanctioned budgets, directive resolution numbers, and immutable approval history.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=approved&report=approved_register',
    icon: ShieldCheck,
    category: 'Budget & Grants',
    badge: 'Sanctioned',
    isExisting: false,
  },
  {
    id: 'bud_3_head_utilisation',
    title: 'Head-wise Budget Utilisation',
    punjabiTitle: 'ਮੱਦ-ਵਾਰ ਬਜਟ ਵਰਤੋਂ ਰਿਪੋਰਟ',
    description: 'Head-level sanctioned allocation, verified expenditure, open commitments, and available balance.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=utilisation&report=head_utilisation',
    icon: TrendingUp,
    category: 'Budget & Grants',
    badge: 'Real-Time',
    isExisting: false,
  },
  {
    id: 'bud_3_quarterly_statement',
    title: 'Quarterly Financial Statement',
    punjabiTitle: 'ਤਿਮਾਹੀ ਵਿੱਤੀ ਬਿਆਨ (Q1–Q4)',
    description: 'Quarter-by-quarter comparative Q1, Q2, Q3, 9-month subtotal, and Q4 budget vs actual execution statement.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=preview&report=quarterly_statement',
    icon: CalendarDays,
    category: 'Budget & Grants',
    badge: 'Q1-Q4',
    isExisting: false,
  },
  {
    id: 'bud_3_budget_vs_actual',
    title: 'Budget vs Actual',
    punjabiTitle: 'ਬਜਟ ਬਨਾਮ ਅਸਲ ਖਰਚ ਰਿਪੋਰਟ',
    description: 'Authoritative variance analysis comparing approved annual allotments against ledger-verified expenditure.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=utilisation&report=budget_vs_actual',
    icon: Scale,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'bud_3_comparative_institutional',
    title: 'Comparative Institutional Budget',
    punjabiTitle: 'ਸੰਸਥਾ-ਵਾਰ ਤੁਲਨਾਤਮਕ ਬਜਟ',
    description: 'Multi-branch comparative sanctioned, utilisation %, available funds, and salary burden overview for Central Audit.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=audit&report=comparative_institutional',
    icon: Building2,
    category: 'Budget & Grants',
    badge: 'Central Audit',
    isExisting: false,
    adminOnly: true,
  },
  {
    id: 'bud_3_supplementary_register',
    title: 'Supplementary Budget Register',
    punjabiTitle: 'ਪੂਰਕ ਬਜਟ ਮੰਗ ਰਜਿਸਟਰ',
    description: 'Register of all supplementary, emergency, and capital project demands submitted and sanctioned.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=revisions&report=supplementary_register',
    icon: Layers,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'bud_3_reappropriation_register',
    title: 'Reappropriation Register',
    punjabiTitle: 'ਪੁਨਰ-ਨਿਯੋਜਨ (Reappropriation) ਰਜਿਸਟਰ',
    description: 'Inter-head allocation transfers with source head deduction, target enhancement, and sanction authority tracking.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=revisions&report=reappropriation_register',
    icon: FileSpreadsheet,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'bud_3_income_shortfall',
    title: 'Income Shortfall Report',
    punjabiTitle: 'ਆਮਦਨ ਕਮੀ / ਭਿੰਨਤਾ ਰਿਪੋਰਟ',
    description: 'Expected income estimates vs realised student fee, transport, donation, and interest receipts.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=overview&report=income_shortfall',
    icon: AlertTriangle,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'bud_3_salary_analysis',
    title: 'Salary Budget Analysis',
    punjabiTitle: 'ਤਨਖ਼ਾਹ ਬਜਟ ਵਿਸ਼ਲੇਸ਼ਣ ਰਿਪੋਰਟ',
    description: 'Teaching and non-teaching payroll projections, salary burden ratio against income, and arrears analysis.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=preparation&report=salary_analysis',
    icon: Users,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'bud_3_sgpc_assistance',
    title: 'SGPC Financial Assistance Report',
    punjabiTitle: 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਵਿੱਤੀ ਸਹਾਇਤਾ ਰਿਪੋਰਟ',
    description: 'Detailed P/L support, salary grants, infrastructure aid, and grant dependency ratio tracking.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=overview&report=sgpc_assistance',
    icon: Coins,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'bud_3_outstanding_commitments',
    title: 'Outstanding Commitment Register',
    punjabiTitle: 'ਬਕਾਇਆ ਵਚਨਬੱਧਤਾ (PO/Bill/Advance) ਰਜਿਸਟਰ',
    description: 'Active open purchase orders, unpaid bills, and unsettled advances reserved against available allocations.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=utilisation&report=outstanding_commitments',
    icon: Hourglass,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'bud_3_unspent_statement',
    title: 'Unspent Budget Statement',
    punjabiTitle: 'ਅਣਵਰਤਿਆ ਬਜਟ ਅਤੇ ਬੱਚਤ ਬਿਆਨ',
    description: 'Remaining unspent sanctioned balances and surrenderable allocations ahead of year-end closing.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=utilisation&report=unspent_statement',
    icon: BookCheck,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'bud_3_fy_closing',
    title: 'Financial Year Closing Report',
    punjabiTitle: 'ਵਿੱਤੀ ਸਾਲ ਸਮਾਪਤੀ ਰਿਪੋਰਟ',
    description: 'Comprehensive year-end budget closure certificate, variance summary, and carry-forward audit baseline.',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=approved&report=fy_closing',
    icon: Lock,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'bud_3_approval_audit_trail',
    title: 'Budget Approval Audit Trail',
    punjabiTitle: 'ਬਜਟ ਪ੍ਰਵਾਨਗੀ ਆਡਿਟ ਟ੍ਰੇਲ',
    description: 'Immutable multi-tier workflow verification log (Accountant -> Principal -> Auditor -> Secretary Education).',
    format: 'PDF / EXCEL',
    href: '/dashboard/budgets?tab=audit&report=approval_audit_trail',
    icon: ClipboardCheck,
    category: 'Budget & Grants',
    isExisting: false,
  },
  // SGPC Grant Management 3.0 Reports (18 Official Reports)
  {
    id: 'grant_3_sanction_register',
    title: 'Grant Sanction Register',
    punjabiTitle: 'ਗ੍ਰਾਂਟ ਮਨਜ਼ੂਰੀ ਰਜਿਸਟਰ',
    description: 'Complete master register of sanctioned SGPC financial assistance, dispatch letter refs, permitted heads, and validity dates.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=sanctions&report=grant_sanction_register',
    icon: ClipboardList,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_receipt_register',
    title: 'Grant Receipt Register',
    punjabiTitle: 'ਗ੍ਰਾਂਟ ਪ੍ਰਾਪਤੀ ਰਜਿਸਟਰ (ਬੈਂਕ ਤਸਦੀਕ)',
    description: 'Bank-verified grant inflows with UTR/transaction ref, permanent bank account ID, and evidence verification status.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=receipts&report=grant_receipt_register',
    icon: Receipt,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_instalment_release',
    title: 'Instalment Release Statement',
    punjabiTitle: 'ਕਿਸ਼ਤ ਜਾਰੀ ਬਿਆਨ',
    description: 'Instalment-wise release schedule tracking sanctioned tranches vs bank-verified instalments per grant.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=receipts&report=instalment_release',
    icon: Layers,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_advance_summary',
    title: 'Grant Advance Summary',
    punjabiTitle: 'ਗ੍ਰਾਂਟ ਅਡਵਾਂਸ ਸੰਖੇਪ',
    description: 'Grant advance receipts, liability vs income recognition, and unadjusted advance balances.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=receipts&report=grant_advance_summary',
    icon: Coins,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_outstanding_assistance',
    title: 'Outstanding Grant Assistance',
    punjabiTitle: 'ਬਕਾਇਆ ਵਿੱਤੀ ਸਹਾਇਤਾ ਰਿਪੋਰਟ',
    description: 'Receivable SGPC financial assistance (Sanctioned minus Bank-Verified Received) awaiting release.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=overview&report=outstanding_assistance',
    icon: Hourglass,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_wise_expenditure',
    title: 'Grant-wise Expenditure',
    punjabiTitle: 'ਗ੍ਰਾਂਟ-ਵਾਰ ਖਰਚ ਰਿਪੋਰਟ',
    description: 'Unique voucher-ID reconciled grant expenditures across cash, bank, and approved purchase orders.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=expenditure&report=grant_wise_expenditure',
    icon: FileSpreadsheet,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_budget_reconciliation',
    title: 'Budget and Grant Reconciliation',
    punjabiTitle: 'ਬਜਟ ਅਤੇ ਗ੍ਰਾਂਟ ਮੇਲ ਰਿਪੋਰਟ',
    description: 'Cross-module reconciliation between multi-source Budget allocations and SGPC financial assistance.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=audit&report=budget_grant_reconciliation',
    icon: Scale,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_material_verification',
    title: 'Material Verification Register',
    punjabiTitle: 'ਸਮੱਗਰੀ ਅਤੇ ਬਿੱਲ ਤਸਦੀਕ ਰਜਿਸਟਰ',
    description: 'Physical verification audit log of grant-funded material bills, GRNs, duplicate-invoice checks, and inspections.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=verification&report=material_verification_register',
    icon: ClipboardCheck,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_salary_statement',
    title: 'Grant-funded Salary Statement',
    punjabiTitle: 'ਗ੍ਰਾਂਟ-ਅਧਾਰਤ ਤਨਖ਼ਾਹ ਬਿਆਨ',
    description: 'Approved Teaching and Non-Teaching Salary Desk payroll reconciliation eligible for SGPC salary assistance claims.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=expenditure&report=grant_funded_salary',
    icon: Users,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_utilisation_certificate',
    title: 'Utilisation Certificate',
    punjabiTitle: 'ਅਧਿਕਾਰਤ ਵਰਤੋਂ ਸਰਟੀਫਿਕੇਟ (UC)',
    description: 'Official SGPC Utilisation Certificate (UC) proforma with QR verification and signatory blocks.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=utilisation&report=utilisation_certificate',
    icon: CheckCircle,
    category: 'Budget & Grants',
    badge: 'Official UC',
    isExisting: false,
  },
  {
    id: 'grant_3_uc_supporting_vouchers',
    title: 'UC Supporting Voucher Schedule',
    punjabiTitle: 'UC ਸਹਾਇਕ ਵਾਊਚਰ ਸੂਚੀ',
    description: 'Itemized bill and voucher annexure backing each certified Utilisation Certificate.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=utilisation&report=uc_voucher_schedule',
    icon: FileText,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_unspent_statement',
    title: 'Unspent Grant Statement',
    punjabiTitle: 'ਅਣਵਰਤਿਆ ਗ੍ਰਾਂਟ ਬਿਆਨ',
    description: 'Unmasked closing unspent cash and deficit balances across active and expiring grants.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=utilisation&report=unspent_grant_statement',
    icon: BookCheck,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_refund_register',
    title: 'Grant Refund Register',
    punjabiTitle: 'ਗ੍ਰਾਂਟ ਵਾਪਸੀ / ਸਰੰਡਰ ਰਜਿਸਟਰ',
    description: 'Unutilised grant balances refunded or surrendered to SGPC Head Office with closure remarks.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=utilisation&report=grant_refund_register',
    icon: Landmark,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_expiry_report',
    title: 'Grant Expiry Report',
    punjabiTitle: 'ਗ੍ਰਾਂਟ ਮਿਆਦ ਸਮਾਪਤੀ ਰਿਪੋਰਟ',
    description: 'Validity window monitoring highlighting expired grants with unspent funds and grants expiring within 45 days.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=overview&report=grant_expiry_report',
    icon: AlertTriangle,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_comparative_institutional',
    title: 'Comparative Institutional Grant Report',
    punjabiTitle: 'ਸੰਸਥਾ-ਵਾਰ ਗ੍ਰਾਂਟ ਤੁਲਨਾਤਮਕ ਰਿਪੋਰਟ',
    description: 'Central audit rollup comparing sanctioned assistance, verified receipts, utilisation, and pending UCs across institutions.',
    format: 'PDF / EXCEL',
    href: '/dashboard/admin-grant-management',
    icon: Building2,
    category: 'Budget & Grants',
    badge: 'Central Audit',
    isExisting: false,
    adminOnly: true,
  },
  {
    id: 'grant_3_asset_register',
    title: 'Grant-funded Asset Register',
    punjabiTitle: 'ਗ੍ਰਾਂਟ-ਨਿਰਮਿਤ ਸੰਪਤੀ ਰਜਿਸਟਰ',
    description: 'Capital equipment, buildings, labs, and smart classrooms acquired through infrastructure & construction grants.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=verification&report=grant_asset_register',
    icon: Warehouse,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_audit_trail',
    title: 'Financial Assistance Audit Trail',
    punjabiTitle: 'ਵਿੱਤੀ ਸਹਾਇਤਾ ਆਡਿਟ ਟ੍ਰੇਲ',
    description: 'Complete bank verification, Tally voucher reconciliation, duplicate check, and lifecycle sanction history.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=audit&report=grant_audit_trail',
    icon: ShieldCheck,
    category: 'Budget & Grants',
    isExisting: false,
  },
  {
    id: 'grant_3_closing_statement',
    title: 'Grant Closing Statement',
    punjabiTitle: 'ਗ੍ਰਾਂਟ ਸਮਾਪਤੀ ਬਿਆਨ',
    description: 'Year-end grant settlement position capturing opening balance, verified receipts, interest, expenditure, refunds, and carry-forward.',
    format: 'PDF / EXCEL',
    href: '/dashboard/grant?tab=utilisation&report=grant_closing_statement',
    icon: Lock,
    category: 'Budget & Grants',
    isExisting: false,
  },

  // 8. Purchase, Inventory & Assets
  {
    id: 'orig_bills',
    title: 'Evidence Archive & Bill Register',
    description: 'Full digital repository of all uploaded expense bills, vendor invoices, and supporting tax challans.',
    format: 'PDF',
    href: '/dashboard/reports/bills',
    icon: FileImage,
    category: 'Purchase, Inventory & Assets',
    isExisting: true,
  },

  // 9. Internal Audit & Governance Reports (Section 11)
  {
    id: 'audit_monthly_report',
    title: 'Monthly Internal Audit & Exception Report',
    punjabiTitle: 'ਮਾਸਿਕ ਅੰਦਰੂਨੀ ਆਡਿਟ ਅਤੇ ਅਪਵਾਦ ਰਿਪੋਰਟ',
    description: 'Consolidated institutional audit findings, 15 deterministic rule exceptions, bank balance comparisons, and discrepancy traces.',
    format: 'PDF / LIVE AUDIT',
    href: '/dashboard/reports/internal-audit-hub',
    icon: ShieldCheck,
    category: 'Administration & Governance',
    badge: 'Internal Audit',
    isExisting: false,
    adminOnly: true,
  },
  {
    id: 'audit_objection_register',
    title: 'Official Audit Objection Register',
    punjabiTitle: 'ਅਧਿਕਾਰਤ ਆਡਿਟ ਇਤਰਾਜ਼ ਰਜਿਸਟਰ',
    description: 'All open, branch-responded, escalated, and certified resolved audit objections with deadlines and evidence tracking.',
    format: 'LIVE REGISTER',
    href: '/dashboard/auditor?tab=objections',
    icon: AlertTriangle,
    category: 'Administration & Governance',
    badge: 'Objections',
    isExisting: false,
    adminOnly: true,
  },
  {
    id: 'audit_institution_health',
    title: 'Institution-Wise Financial Health Scorecard',
    punjabiTitle: 'ਸੰਸਥਾ-ਵਾਰ ਵਿੱਤੀ ਸਿਹਤ ਸਕੋਰ',
    description: 'Rule-based 0–100 institutional audit scoring across Fee, Salary, Accounting, BRS, Budget, Purchase, and Audit compliance.',
    format: 'LIVE SCORECARD',
    href: '/dashboard/auditor?tab=institutions',
    icon: ClipboardCheck,
    category: 'Administration & Governance',
    badge: 'Health Score',
    isExisting: false,
    adminOnly: true,
  },
  {
    id: 'audit_inspection_compliance',
    title: 'Inspection & Statutory Compliance Log',
    punjabiTitle: 'ਨਿਰੀਖਣ ਅਤੇ ਕਾਨੂੰਨੀ ਪਾਲਣਾ ਰਿਪੋਰਟ',
    description: 'Physical and digital inspection findings, audit schedule calendar, and statutory compliance notices.',
    format: 'LIVE DESK',
    href: '/dashboard/auditor?tab=inspections',
    icon: FileText,
    category: 'Administration & Governance',
    badge: 'Compliance',
    isExisting: false,
    adminOnly: true,
  },
  {
    id: 'audit_rule_exceptions',
    title: 'Automated Rule Exceptions (Procurement, Salary, Fee, Bank)',
    punjabiTitle: 'ਸਵੈਚਲਿਤ ਆਡਿਟ ਨਿਯਮ ਅਪਵਾਦ',
    description: 'Duplicate invoices, split PO threshold bypasses, missing quotations, duplicate UTRs, and budget overruns.',
    format: 'LIVE RULES',
    href: '/dashboard/auditor?tab=rules',
    icon: Lock,
    category: 'Administration & Governance',
    badge: '15 Rules',
    isExisting: false,
    adminOnly: true,
  },
];

/**
 * Maps an additional enterprise report definition into one of the 20 vertical categories.
 */
export function mapDefinitionToCategory(def: ReportDefinition): UnifiedReportCategory {
  const id = def.id.toLowerCase();
  const cat = (def.category || '').toLowerCase();
  const mod = (def.moduleId || '').toLowerCase();

  // 1. Accounting & Tally
  if (id.startsWith('acc_') || mod === 'accounting') {
    return 'Accounting & Tally';
  }

  // 2. Fee Management
  if (id.startsWith('fee_') || mod === 'fee_management') {
    return 'Fee Management';
  }

  // 3. Banking & Payments
  if (id.startsWith('bank_') || mod === 'banking') {
    return 'Banking & Payments';
  }

  // 4. Budget & Grants
  if (id.startsWith('budget_') || id.startsWith('grant_') || cat.includes('grant') || cat.includes('budget')) {
    return 'Budget & Grants';
  }

  // 5. Advances & Expenses
  if (id.startsWith('advance_') || cat.includes('advance') || id.includes('liability')) {
    return 'Advances & Expenses';
  }

  // 6. Salary & Payroll
  if (id.startsWith('salary_') || mod === 'salary_payroll') {
    return 'Salary & Payroll';
  }

  // 7. Staff & Attendance
  if (id.startsWith('staff_') || mod === 'staff_hr') {
    return 'Staff & Attendance';
  }

  // 8. Students & Admissions
  if (id.startsWith('student_') || mod === 'students_admissions') {
    return 'Students & Admissions';
  }

  // 9. Academics & Teaching (Academics, Exams, Curriculum, E-Learning)
  if (
    id.startsWith('acad_') ||
    mod === 'academic_management' ||
    id.includes('elearn') ||
    id.includes('curriculum') ||
    id.includes('lesson') ||
    id.includes('library') ||
    cat.includes('academic') ||
    cat.includes('e-learning') ||
    cat.includes('teaching')
  ) {
    return 'Academics & Teaching';
  }

  // 10. Purchase, Inventory & Assets (Store, Stock, Assets & Repairs)
  if (
    id.startsWith('purchase_') ||
    id.startsWith('stock_') ||
    id.startsWith('vendor_') ||
    id.startsWith('asset_') ||
    id.includes('maintenance') ||
    id.includes('facility') ||
    mod === 'purchase_expenses' ||
    cat.includes('asset') ||
    cat.includes('inventory')
  ) {
    return 'Purchase, Inventory & Assets';
  }

  // Administration & Governance (Administration, Dak, Dispatch, Audit & Security)
  if (
    id.startsWith('admin_') ||
    mod === 'admin_audit' ||
    id.includes('dispatch') ||
    id.includes('dak') ||
    cat.includes('dispatch') ||
    id.startsWith('sec_') ||
    id.includes('audit') ||
    id.includes('compliance') ||
    id.includes('permission') ||
    id.includes('rbac') ||
    id.includes('2fa') ||
    cat.includes('compliance') ||
    cat.includes('audit') ||
    cat.includes('security')
  ) {
    return 'Administration & Governance';
  }

  // Budget, Grants & Executive Variance
  if (
    id.startsWith('exec_') ||
    id.startsWith('perf_') ||
    id.includes('multi_branch') ||
    cat.includes('executive') ||
    cat.includes('performance')
  ) {
    return 'Budget & Grants';
  }

  // Fallback for fleet or vehicle items into Purchase & Assets
  if (id.startsWith('transport_') || id.includes('vehicle') || id.includes('bus') || cat.includes('transport')) {
    return 'Purchase, Inventory & Assets';
  }

  return 'All Reports';
}

const DEDICATED_SOURCE_PERMISSIONS: Readonly<Partial<Record<UnifiedReportCategory, ReportSourcePermission>>> = {
  'Accounting & Tally': { slideId: 'accounts', featureId: 'reports' },
  'Fee Management': { slideId: 'fee', featureId: 'collection' },
  'Banking & Payments': { slideId: 'accounts', featureId: 'reports' },
  'Budget & Grants': { slideId: 'accounts', featureId: 'reports' },
  'Advances & Expenses': { slideId: 'advances', featureId: 'recovery' },
  'Salary & Payroll': { slideId: 'salary', featureId: 'audit' },
  'Staff & Attendance': { slideId: 'salary', featureId: 'attendance' },
  'Students & Admissions': { slideId: 'academics' },
  'Academics & Teaching': { slideId: 'academics' },
  'Purchase, Inventory & Assets': { slideId: 'procurement', featureId: 'bill_verification' },
  'Administration & Governance': { slideId: 'report', featureId: 'governance_reports' },
};

const DEDICATED_SOURCE_LINKS: Readonly<Record<string, string>> = {
  orig_attendance_sheet: '/dashboard/salary?tab=attendance',
  orig_leave_data: '/dashboard/leaves',
  orig_employee_accounts: '/dashboard/staff?tab=directory',
  orig_employee_list: '/dashboard/staff?tab=directory',
  orig_pending_salaries: '/dashboard/salary?tab=revisions_claims',
  orig_salary_audit: '/dashboard/salary?tab=audit',
  orig_salary_bill: '/dashboard/salary?tab=review',
  orig_increments: '/dashboard/salary?tab=revisions_claims',
  orig_opening_balances: '/dashboard/accounts?tab=bank_accounts',
  orig_tally: '/dashboard/accounting-integration?workspace=tally',
  orig_tax_compliance: '/dashboard/bill-management?tab=purchase-workflow',
  orig_monthly_summary: '/dashboard/advances',
  orig_beneficiary_ledger: '/dashboard/advances',
  orig_outstanding_advances: '/dashboard/advances',
  orig_pending_payments: '/dashboard/bill-management?tab=purchase-workflow',
  orig_class_fee_summary: '/dashboard/fee-management?tab=reports',
  orig_approved_salary_bank: '/dashboard/salary?tab=disbursement',
  orig_budget_summary: '/dashboard/budgets?tab=overview',
  orig_advance_summary: '/dashboard/budgets?tab=utilisation',
  orig_bills: '/dashboard/bill-management?tab=purchase-workflow',
};

const DEDICATED_REPORT_REPAIRS: Readonly<Partial<Record<string, Partial<UnifiedReportItem>>>> = {
  orig_ledger: { href: '/dashboard/accounts/reports?tab=ledger-statement', format: 'PDF / EXCEL', description: 'Account-wise journal and voucher history with a running balance.' },
  orig_class_fee_summary: { format: 'PDF / EXCEL', description: 'Class and student fee reports, receipts, dues and reconciliation registers.' },
  orig_budget_summary: { title: 'Institutional Budget Control Centre', format: 'LIVE / PDF / EXCEL', description: 'Institutional budget control, recorded budget summaries and reference schedules.' },
  orig_sgpc_budget_proforma: { href: '/dashboard/budgets?tab=preview' },
  bud_3_approved_register: { href: '/dashboard/budgets?tab=approved' },
  bud_3_head_utilisation: { href: '/dashboard/budgets?tab=utilisation', format: 'LIVE REGISTER' },
  bud_3_supplementary_register: { href: '/dashboard/budgets?tab=revisions', title: 'Budget Revision Register', format: 'LIVE REGISTER', description: 'Review supplementary requests and reappropriation decisions.' },
  bud_3_approval_audit_trail: { href: '/dashboard/budgets?tab=audit', format: 'LIVE AUDIT', description: 'Review the budget approval sequence, audit controls and accounting links.' },
  grant_3_sanction_register: { href: '/dashboard/grant?tab=sanctions', format: 'LIVE REGISTER' },
  grant_3_receipt_register: { href: '/dashboard/grant?tab=receipts', title: 'Grant and Advance Receipts', format: 'LIVE REGISTER', description: 'Review recorded grant and advance receipts and their bank references.' },
  grant_3_wise_expenditure: { href: '/dashboard/grant?tab=expenditure', title: 'Grant Expenditure and Commitments', format: 'LIVE REGISTER', description: 'Review bills, purchase commitments and expenditure for a selected grant.' },
  grant_3_material_verification: { href: '/dashboard/grant?tab=verification', format: 'LIVE REGISTER' },
  grant_3_utilisation_certificate: { href: '/dashboard/grant?tab=utilisation', format: 'PDF / LIVE REGISTER' },
  grant_3_audit_trail: { href: '/dashboard/grant?tab=audit', title: 'Grant Finance Linkage', format: 'LIVE AUDIT', description: 'Review the grant financial linkage and reconciled records displayed by the Grant workspace.' },
  grant_3_comparative_institutional: { format: 'LIVE REVIEW' },
};

export const MERGED_CATALOG_REPORTS: Readonly<Record<string, string>> = {
  orig_fee_concessions: 'orig_class_fee_summary',
  bud_3_quarterly_statement: 'orig_sgpc_budget_proforma',
  bud_3_budget_vs_actual: 'bud_3_head_utilisation',
  bud_3_reappropriation_register: 'bud_3_supplementary_register',
  bud_3_outstanding_commitments: 'bud_3_head_utilisation',
  bud_3_unspent_statement: 'bud_3_head_utilisation',
  grant_3_advance_summary: 'grant_3_receipt_register',
  grant_3_salary_statement: 'grant_3_wise_expenditure',
};

export const REMOVED_CATALOG_REPORT_IDS = new Set([
  // Quarantined until every balance and period is tied to source records.
  'audit_monthly_report',
  'bud_3_comparative_institutional', 'bud_3_income_shortfall', 'bud_3_salary_analysis', 'bud_3_sgpc_assistance', 'bud_3_fy_closing',
  'grant_3_instalment_release', 'grant_3_outstanding_assistance', 'grant_3_budget_reconciliation',
  'grant_3_uc_supporting_vouchers', 'grant_3_unspent_statement', 'grant_3_refund_register', 'grant_3_expiry_report',
  'grant_3_asset_register', 'grant_3_closing_statement',
]);

const ACCOUNTING_REPORTS: UnifiedReportItem[] = [
  { id: 'official_day_book', title: 'Day Book', href: '/dashboard/accounts/day-book', description: 'Recorded receipts, payments, contra entries and journals.', format: 'LIVE / PDF / EXCEL', icon: BookOpen, category: 'Accounting & Tally', isExisting: true, sourcePermission: { slideId: 'accounts', featureId: 'day_book' } },
  { id: 'official_journal_vouchers', title: 'Journal Vouchers', href: '/dashboard/accounts/journal-vouchers', description: 'Recorded double-entry vouchers and accounting evidence.', format: 'LIVE REGISTER', icon: Receipt, category: 'Accounting & Tally', isExisting: true, sourcePermission: { slideId: 'accounts', featureId: 'vouchers' } },
  { id: 'official_trial_balance', title: 'Trial Balance', href: '/dashboard/accounts/reports?tab=trial-balance', description: 'Opening, transaction and closing balances by ledger.', format: 'PDF / EXCEL', icon: Scale, category: 'Accounting & Tally', isExisting: true },
  { id: 'official_balance_sheet', title: 'Balance Sheet', href: '/dashboard/accounts/reports?tab=balance-sheet', description: 'Institutional assets, liabilities and capital balances.', format: 'PDF / EXCEL', icon: Landmark, category: 'Accounting & Tally', isExisting: true },
  { id: 'official_income_expenditure', title: 'Income & Expenditure Statement', href: '/dashboard/accounts/income-expenditure', description: 'Ledger income, expenditure and surplus or deficit.', format: 'PDF / EXCEL', icon: TrendingUp, category: 'Accounting & Tally', isExisting: true },
  { id: 'official_account_group_summary', title: 'Account Group Summary', href: '/dashboard/accounts/reports?tab=group-summary', description: 'Accounts and balances grouped under their recorded ledger classification.', format: 'LIVE REGISTER', icon: Layers, category: 'Accounting & Tally', isExisting: true },
  { id: 'official_tally_reconciliation', title: 'Tally & ERP Entry Reconciliation', href: '/dashboard/accounts/reports?tab=entry-reconciliation', description: 'Compare recorded Tally, Day Book and journal entries.', format: 'LIVE AUDIT', icon: CheckCircle, category: 'Accounting & Tally', isExisting: true },
  { id: 'official_cheque_register', title: 'Cheque Register', href: '/dashboard/accounts?tab=cheque_register', description: 'Review recorded bank cheques and clearing status.', format: 'LIVE REGISTER', icon: Landmark, category: 'Banking & Payments', isExisting: true },
  { id: 'official_period_closing', title: 'Accounting Period Closing', href: '/dashboard/accounts?tab=period_closing', description: 'Accounting period lock and closing records.', format: 'LIVE REGISTER', icon: Lock, category: 'Accounting & Tally', isExisting: true },
];

const TIMETABLE_STUDIO_REPORTS: UnifiedReportItem[] = [
  { id: 'timetable_daily_coverage', title: 'Daily Substitution Coverage Sheet', punjabiTitle: 'ਰੋਜ਼ਾਨਾ ਸਬਸਟੀਟਿਊਸ਼ਨ ਕਵਰੇਜ ਸ਼ੀਟ', href: '/dashboard/timetable?tab=substitution', description: 'Dated substitution overlays, absent staff periods, and assigned relief teachers.', format: 'LIVE / CSV / PDF', icon: CalendarDays, category: 'Academics & Teaching', isExisting: true },
  { id: 'timetable_unresolved_exceptions', title: 'Unresolved Period & Exception Register', punjabiTitle: 'ਅਣਸੁਲਝੇ ਪੀਰੀਅਡ ਰਜਿਸਟਰ', href: '/dashboard/timetable?tab=substitution', description: 'Uncovered periods with solver exclusion diagnostics and coordinator escalation.', format: 'LIVE / CSV', icon: AlertTriangle, category: 'Academics & Teaching', isExisting: true },
  { id: 'timetable_relief_fairness', title: 'Teacher Relief Load & Fairness Matrix', punjabiTitle: 'ਅਧਿਆਪਕ ਰਾਹਤ ਭਾਰ ਮੈਟ੍ਰਿਕਸ', href: '/dashboard/timetable?tab=workload', description: 'Daily/weekly teaching plus relief load distribution across faculty.', format: 'LIVE / EXCEL / PDF', icon: Users, category: 'Academics & Teaching', isExisting: true },
  { id: 'timetable_class_master', title: 'Class Weekly Master Timetable', punjabiTitle: 'ਕਲਾਸ ਹਫ਼ਤਾਵਾਰੀ ਮਾਸਟਰ ਟਾਈਮਟੇਬਲ', href: '/dashboard/timetable?tab=master', description: 'Versioned recurring weekly master timetable per class and branch.', format: 'PDF / EXCEL', icon: BookOpen, category: 'Academics & Teaching', isExisting: true },
  { id: 'timetable_onboarding_audit', title: 'Primary Teacher Onboarding & Mapping Audit', punjabiTitle: 'ਅਧਿਆਪਕ ਮੈਪਿੰਗ ਆਡਿਟ', href: '/dashboard/timetable?tab=substitution', description: 'CSV/Google Form teacher subject-class mapping reconciliation and approvals.', format: 'LIVE / CSV', icon: CheckCircle, category: 'Academics & Teaching', isExisting: true },
  { id: 'timetable_leave_attendance_health', title: 'Leave Impact & Attendance Health Summary', punjabiTitle: 'ਛੁੱਟੀ ਪ੍ਰਭਾਵ ਅਤੇ ਹਾਜ਼ਰੀ ਸਿਹਤ', href: '/dashboard/timetable?tab=substitution', description: 'Biometric cutoff health, outbox leave sync status, and tentative relief plans.', format: 'LIVE', icon: Hourglass, category: 'Academics & Teaching', isExisting: true },
];

export function getUnifiedReportCatalog(): UnifiedReportItem[] {
  const catalog = [...PRESERVED_ORIGINAL_REPORTS, ...ACCOUNTING_REPORTS, ...TIMETABLE_STUDIO_REPORTS]
    .filter((report) => !Object.hasOwn(MERGED_CATALOG_REPORTS, report.id) && !REMOVED_CATALOG_REPORT_IDS.has(report.id))
    .map<UnifiedReportItem>((original) => {
      const report = { ...original, ...DEDICATED_REPORT_REPAIRS[original.id] };
      const sourcePermission = report.sourcePermission
        || (report.id === 'orig_approved_salary_bank' ? { slideId: 'salary', featureId: 'audit' } : DEDICATED_SOURCE_PERMISSIONS[report.category]);
      const sourceHref = DEDICATED_SOURCE_LINKS[report.id]
        || (report.id.startsWith('fee_recon_') ? DEDICATED_SOURCE_LINKS.orig_class_fee_summary : report.href);
      return { ...report, sourceHref, sourcePermission };
    });
  const existingTitles = new Set(catalog.map((r) => r.title.toLowerCase().trim()));
  const existingIds = new Set(catalog.map((r) => r.id));
  const activeLinkages = new Map(getActiveReportLinkages().map((report) => [report.id, report]));

  for (const def of ADDITIONAL_REPORT_DEFINITIONS) {
    const linkage = activeLinkages.get(def.id);
    const trimmedTitle = def.title.toLowerCase().trim();
    if (!linkage || existingTitles.has(trimmedTitle) || existingIds.has(def.id)) continue;

    const assignedCategory = mapDefinitionToCategory(def);
    const categoryMeta = CATEGORY_METADATA[assignedCategory] || CATEGORY_METADATA['All Reports'];
    const isAdminOnly = def.id.startsWith('exec_');

    catalog.push({
      id: def.id,
      title: def.title,
      punjabiTitle: def.punjabiTitle,
      description: def.description,
      format: (def.supportedFormats || ['pdf', 'excel']).map((f) => f.toUpperCase()).join(' / '),
      registryId: def.id,
      icon: categoryMeta.icon,
      category: assignedCategory,
      badge: def.category,
      isExisting: false,
      adminOnly: isAdminOnly,
      sourceHref: getReportSourceHref(def.id),
      sourcePermission: linkage.sourcePermission,
    });
    existingTitles.add(trimmedTitle);
    existingIds.add(def.id);
  }

  return catalog;
}
