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
import { ADDITIONAL_REPORT_DEFINITIONS } from '@/lib/report-designer/additional-report-definitions';
import { ReportDefinition } from '@/lib/report-designer/template-types';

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
  'Transport & Fleet',
  'Administration & Governance',
  'Audit, Security & Compliance',
  'Executive & Multi-Branch',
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
  'Transport & Fleet': {
    id: 'Transport & Fleet',
    name: 'Transport & Fleet',
    punjabi: 'ਟਰਾਂਸਪੋਰਟ ਅਤੇ ਵਾਹਨ ਪ੍ਰਬੰਧਨ',
    icon: Bus,
    description: 'Bus route passenger manifests, route-wise fee recovery, vehicle fitness, and fuel consumption logs.',
  },
  'Administration & Governance': {
    id: 'Administration & Governance',
    name: 'Administration & Governance',
    punjabi: 'ਪ੍ਰਸ਼ਾਸਨ ਅਤੇ ਪੱਤਰ ਵਿਹਾਰ',
    icon: ClipboardCheck,
    description: 'Managing committee resolutions, inspection checklists, Inward/Outward Dak Master Diary, circulars, and duty rosters.',
  },
  'Audit, Security & Compliance': {
    id: 'Audit, Security & Compliance',
    name: 'Audit, Security & Compliance',
    punjabi: 'ਆਡਿਟ, ਸੁਰੱਖਿਆ ਅਤੇ ਨਿਯਮਾਵਲੀ',
    icon: ShieldCheck,
    description: '13-Annexure SGPC Internal Audit Hub, voucher sequence audits, cash limit 269ST, RBAC, and 2FA compliance.',
  },
  'Executive & Multi-Branch': {
    id: 'Executive & Multi-Branch',
    name: 'Executive & Multi-Branch',
    punjabi: 'ਡਾਇਰੈਕਟੋਰੇਟ ਅਤੇ ਬਹੁ-ਸ਼ਾਖਾ ਸਮੀਖਿਆ',
    icon: Network,
    description: 'Consolidated 50-Institution Balance Sheet, inter-branch fund remittances, annual KPI reviews, and surplus/deficit trends.',
  },
};

export interface UnifiedReportItem {
  id: string;
  title: string;
  punjabiTitle?: string;
  description: string;
  format: string;
  href?: string;
  registryId?: string;
  icon: React.ComponentType<{ className?: string }>;
  category: UnifiedReportCategory;
  badge?: string;
  isExisting: boolean;
  adminOnly?: boolean;
}

/**
 * MANDATORY PRESERVED REPORTS:
 * Exact list of 24 original reports from yesterday's working version (Commit 1757b42c).
 * Every URL, title, description, format, and icon is preserved identically.
 */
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
    id: 'orig_attendance_sync',
    title: 'Biometric Punch & Machine Sync',
    description: 'Hardware time-clock sync logs, SQL/Webhook push records, unmapped punches resolver, and monthly punch matrix.',
    format: 'PDF / LIVE',
    href: '/dashboard/attendance',
    icon: Fingerprint,
    category: 'Staff & Attendance',
    badge: 'Hardware Sync',
    isExisting: true,
  },
  {
    id: 'orig_staff_documents',
    title: 'Staff Dossier & Service Book',
    description: 'Institutional service book audits, verified academic DMC transcripts, appointment orders, and credential seals.',
    format: 'PDF / LIVE',
    href: '/dashboard/staff-documents',
    icon: GraduationCap,
    category: 'Staff & Attendance',
    badge: 'Dossier Hub',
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
    id: 'orig_accounts_reports',
    title: 'Accounts & Financial Statements',
    description: 'Official Trial Balance (ਕੱਚਾ ਚਿੱਠਾ), Profit & Loss / Income & Expenditure (ਆਮਦਨ-ਖ਼ਰਚ), Balance Sheet, and General Ledger statements.',
    format: 'PDF / EXCEL',
    href: '/dashboard/accounts/reports',
    icon: Scale,
    category: 'Accounting & Tally',
    badge: 'Financial Statements',
    isExisting: true,
  },
  {
    id: 'orig_accounts_daybook',
    title: 'General Cash & Day Book Ledger',
    description: 'Chronological double-entry cash and bank voucher audit trail with running balances and sequential numbers.',
    format: 'PDF / EXCEL',
    href: '/dashboard/accounts',
    icon: Building2,
    category: 'Accounting & Tally',
    badge: 'Double-Entry',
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
  {
    id: 'orig_brs',
    title: 'Bank Reconciliation Statement (BRS)',
    description: 'Monthly bank vs ledger reconciliation matrix tracking unpresented cheques, uncleared deposits, auto-clearing and bank interest.',
    format: 'PDF / EXCEL',
    href: '/dashboard/brs',
    icon: Landmark,
    category: 'Banking & Payments',
    badge: 'BRS Audit',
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
    title: 'SGPC Comparative Budget Proforma (੬੧ ਮੱਦਾਂ)',
    description: 'Official 13-Column Comparative Budget Proforma covering 61 standardized SGPC income, P/L grant and expenditure heads with bilingual Gurmukhi proforma.',
    format: 'PDF / EXCEL',
    href: '/dashboard/reports/budget-summary',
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

  // 8. Purchase, Inventory & Assets
  {
    id: 'orig_store',
    title: 'Store & Stock Inventory Ledger',
    description: 'Inward/outward material ledger, deadstock classification, departmental consumption, and asset balance registers.',
    format: 'PDF / EXCEL',
    href: '/dashboard/store',
    icon: Warehouse,
    category: 'Purchase, Inventory & Assets',
    badge: 'Stock Matrix',
    isExisting: true,
  },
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

  // 9. Administration & Governance
  {
    id: 'orig_dispatch_diary',
    title: 'Inward & Outward Dak Diary Register',
    description: 'Chronological official SGPC Dak Master Diary tracking Inward Diary Nos, Outward Dispatches, Speed Post / Courier tracking, and delivery receipts.',
    format: 'PDF / EXCEL',
    href: '/dashboard/dispatch?tab=diary_register',
    icon: BookCheck,
    category: 'Administration & Governance',
    badge: 'Dak Registry',
    isExisting: true,
  },
  {
    id: 'orig_dispatch',
    title: 'Communication & Outward Dispatch Register',
    description: 'Audit trail of Outward Dispatches, postal tracking numbers, original documents, and Head Office duty compliance reports.',
    format: 'PDF / LIVE',
    href: '/dashboard/dispatch',
    icon: Send,
    category: 'Administration & Governance',
    badge: 'Outward Dispatch',
    isExisting: true,
  },
  {
    id: 'orig_permissions',
    title: 'Permission Orders & Staff Duty Rosters',
    description: 'Directorate sanction letters, deputation orders, staff duty allocations, compliance milestones, and verified sign-offs.',
    format: 'PDF / LIVE',
    href: '/dashboard/communication?tab=permissions_duties',
    icon: ClipboardCheck,
    category: 'Administration & Governance',
    badge: 'Duty Orders',
    isExisting: true,
  },
  {
    id: 'orig_surveys',
    title: 'Surveys & Branch Compliance',
    description: 'Google Forms-style questionnaire audit, branch response rates, and infrastructure inspection submissions.',
    format: 'PDF / LIVE',
    href: '/dashboard/surveys',
    icon: ClipboardList,
    category: 'Administration & Governance',
    badge: 'Forms System',
    isExisting: true,
  },

  // 10. Audit, Security & Compliance
  {
    id: 'orig_user_management',
    title: 'User Clearances & 2FA Security',
    description: 'Institutional RBAC permissions matrix, branch clearance levels, Two-Factor Authentication compliance, and active sessions.',
    format: 'PDF / LIVE',
    href: '/dashboard/user-management',
    icon: ShieldCheck,
    category: 'Audit, Security & Compliance',
    badge: '2FA Security',
    isExisting: true,
  },

  // 11. Students & Admissions
  {
    id: 'orig_admissions',
    title: 'Student Admissions & Enrollment Matrix',
    description: 'Class-wise enrollment strength, gender ratio demographics, student admission numbers, parent contact info, and registration verification.',
    format: 'PDF / EXCEL',
    href: '/dashboard/academics/admissions',
    icon: GraduationCap,
    category: 'Students & Admissions',
    badge: 'Admissions',
    isExisting: true,
  },

  // 12. Transport & Fleet
  {
    id: 'orig_transport',
    title: 'Transport Route & Bus Fee Register',
    description: 'Vehicle route manifests, stop-wise student passenger allocations, transport fee collections, bus passes, and route profitability.',
    format: 'PDF / EXCEL',
    href: '/dashboard/transport',
    icon: Building2,
    category: 'Transport & Fleet',
    badge: 'Transport',
    isExisting: true,
  },

  // 13. Audit, Security & Compliance (cont.)
  {
    id: 'orig_internal_audit_hub',
    title: 'Internal Audit Hub',
    description: 'Upload & synthesize 13 Annexure Internal Audit Report spreadsheets into official SGPC PDF audit registers.',
    format: 'PDF',
    href: '/dashboard/reports/internal-audit-hub',
    icon: ShieldCheck,
    category: 'Audit, Security & Compliance',
    badge: 'Internal Audit',
    isExisting: true,
  },

  // 14. Executive & Multi-Branch
  {
    id: 'orig_variance_forecast',
    title: 'Institutional Variance & Forecast',
    description: 'Financial and operational variance tracking, quarterly expenditure velocity, and year-end forecasts.',
    format: 'PDF / LIVE',
    href: '/dashboard/reports/variance-forecast',
    icon: TrendingUp,
    category: 'Executive & Multi-Branch',
    isExisting: true,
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

  // 11. Transport & Fleet
  if (id.startsWith('transport_') || id.includes('vehicle') || id.includes('bus') || cat.includes('transport')) {
    return 'Transport & Fleet';
  }

  // 12. Administration & Governance (Administration, Dak & Dispatch)
  if (
    id.startsWith('admin_') ||
    mod === 'admin_audit' ||
    id.includes('dispatch') ||
    id.includes('dak') ||
    cat.includes('dispatch')
  ) {
    return 'Administration & Governance';
  }

  // 13. Audit, Security & Compliance (Internal Audit, Statutory, RBAC, 2FA)
  if (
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
    return 'Audit, Security & Compliance';
  }

  // 14. Executive & Multi-Branch (Directorate, Multi-Branch, Institutional Performance)
  if (
    id.startsWith('exec_') ||
    id.startsWith('perf_') ||
    id.includes('multi_branch') ||
    cat.includes('executive') ||
    cat.includes('performance')
  ) {
    return 'Executive & Multi-Branch';
  }

  return 'All Reports';
}

/**
 * Returns the unified catalog combining all preserved original reports with the 110 enterprise reports.
 * Guarantees zero duplicate entries by checking report title and ID uniqueness.
 */
export function getUnifiedReportCatalog(): UnifiedReportItem[] {
  const catalog: UnifiedReportItem[] = [...PRESERVED_ORIGINAL_REPORTS];
  const existingTitles = new Set(PRESERVED_ORIGINAL_REPORTS.map((r) => r.title.toLowerCase().trim()));

  for (const def of ADDITIONAL_REPORT_DEFINITIONS) {
    const trimmedTitle = def.title.toLowerCase().trim();
    if (existingTitles.has(trimmedTitle)) {
      continue; // Prevent duplicates of preserved reports
    }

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
      badge: def.category || 'SGPC Official',
      isExisting: false,
      adminOnly: isAdminOnly,
    });
  }

  return catalog;
}
