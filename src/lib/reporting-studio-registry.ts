/**
 * SGPC Ledger – Reporting & Document Studio (Release 1.0)
 * Unified, deduplicated catalogue metadata connecting Report Center,
 * Report Templates, Institutional Reports, and Central Audit Reports.
 */

export type ReportingModuleKey =
  | 'Accounting'
  | 'Fee Management'
  | 'Salary'
  | 'Staff'
  | 'Inventory'
  | 'Purchase'
  | 'Transport'
  | 'Budget'
  | 'Administration'
  | 'Academics';

export type ReportingScope = 'institutional' | 'central';
export type ReportingDataMode = 'live' | 'preview';

export interface UnifiedReportDefinition {
  id: string;
  title: string;
  module: ReportingModuleKey;
  scope: ReportingScope;
  dataMode: ReportingDataMode;
  exports: Array<'pdf' | 'excel' | 'print'>;
  route: string;
  description: string;
}

export const REPORTING_STUDIO_MODULES: ReportingModuleKey[] = [
  'Accounting',
  'Fee Management',
  'Salary',
  'Staff',
  'Inventory',
  'Purchase',
  'Transport',
  'Budget',
  'Administration',
  'Academics',
];

export const UNIFIED_REPORTING_CATALOGUE: UnifiedReportDefinition[] = [
  // Accounting
  { id: 'acc-ledger-group', title: 'Ledger Group Summary', module: 'Accounting', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/accounts?section=ledgers', description: 'Group-wise debit/credit summary from Financial Accounting Centre.' },
  { id: 'acc-profit-loss', title: 'Profit & Loss / Income & Expenditure', module: 'Accounting', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/accounts?section=reports', description: 'Live income and expenditure statement scoped to active FY.' },
  { id: 'acc-receivables', title: 'Outstanding Receivables', module: 'Accounting', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/accounts?section=reports', description: 'Receivable balances across fee and party ledgers.' },
  { id: 'acc-payables', title: 'Outstanding Payables', module: 'Accounting', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/accounts?section=reports', description: 'Vendor and statutory payables awaiting settlement.' },
  { id: 'acc-voucher-reg', title: 'Voucher Register', module: 'Accounting', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/accounts?section=vouchers', description: 'Complete register of posted and draft accounting vouchers.' },
  { id: 'acc-suspense', title: 'Suspense Account Review', module: 'Accounting', scope: 'central', dataMode: 'preview', exports: ['pdf', 'excel'], route: '/dashboard/accounts?section=reconciliation', description: 'Unreconciled suspense and mapping exception review.' },

  // Fee Management
  { id: 'fee-daily-coll', title: 'Daily Collection Report', module: 'Fee Management', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/fee-management', description: 'Date-wise cash, bank, and online fee collections.' },
  { id: 'fee-defaulter-age', title: 'Fee Defaulter Ageing', module: 'Fee Management', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/fee-management?tab=outstanding', description: 'Ageing buckets for unpaid student fee balances.' },
  { id: 'fee-student-history', title: 'Student Fee History', module: 'Fee Management', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/fee-management', description: 'Student-wise demand, receipt, concession, and balance trail.' },
  { id: 'fee-class-recovery', title: 'Class-wise Recovery', module: 'Fee Management', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/fee-management', description: 'Class-wise fee demand vs collected recovery percentage.' },
  { id: 'fee-unallocated', title: 'Unallocated Receipts', module: 'Fee Management', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/fee-management', description: 'Bank/online receipts pending student allocation.' },

  // Salary
  { id: 'sal-approval-reg', title: 'Salary Approval Register', module: 'Salary', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/salary', description: 'Branch-wise salary batch verification and approval log.' },
  { id: 'sal-monthly-cmp', title: 'Monthly Salary Comparison', module: 'Salary', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/salary', description: 'Month-over-month gross, deductions, and net payroll trend.' },
  { id: 'sal-deduction-reg', title: 'Deduction Register', module: 'Salary', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/salary', description: 'PF, TDS, advances, and statutory deduction schedule.' },
  { id: 'sal-leave-impact', title: 'Leave Impact on Salary', module: 'Salary', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/salary', description: 'CL, LWP, and payable-days impact before payroll lock.' },
  { id: 'sal-bank-recon', title: 'Bank Disbursement Reconciliation', module: 'Salary', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/salary', description: 'Approved payroll vs bank UTR disbursement proof.' },

  // Staff
  { id: 'stf-bio-exceptions', title: 'Biometric Exception Report', module: 'Staff', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/attendance', description: 'Unmatched IDs, duplicate logs, and sync exceptions.' },
  { id: 'stf-late-arrival', title: 'Late Arrival Report', module: 'Staff', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/attendance', description: 'Staff check-ins exceeding configured shift cutoff.' },
  { id: 'stf-early-dep', title: 'Early Departure Report', module: 'Staff', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/attendance', description: 'Check-outs prior to minimum shift out-time.' },
  { id: 'stf-missing-punch', title: 'Missing Punches Report', module: 'Staff', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/attendance', description: 'Single-punch days awaiting regularization.' },
  { id: 'stf-leave-balance', title: 'Leave Balance Register', module: 'Staff', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/leaves', description: 'Staff-wise CL, ML, EL accrued, used, and remaining.' },

  // Inventory
  { id: 'inv-stock-move', title: 'Stock Movement Ledger', module: 'Inventory', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/inventory', description: 'Inward/outward stock movements tied to source documents.' },
  { id: 'inv-stock-val', title: 'Stock Valuation Report', module: 'Inventory', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/inventory?tab=valuation', description: 'FIFO and Weighted Average inventory valuation.' },
  { id: 'inv-min-alerts', title: 'Minimum Stock Alerts', module: 'Inventory', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/inventory?tab=pending', description: 'Items below reorder threshold requiring replenishment.' },
  { id: 'inv-consumption', title: 'Item Consumption Report', module: 'Inventory', scope: 'institutional', dataMode: 'preview', exports: ['pdf', 'excel'], route: '/dashboard/inventory', description: 'Department-wise consumable issue and usage.' },
  { id: 'inv-phys-verify', title: 'Physical Stock Verification', module: 'Inventory', scope: 'central', dataMode: 'preview', exports: ['pdf', 'excel'], route: '/dashboard/inventory', description: 'Physical count vs book balance variance log.' },

  // Purchase
  { id: 'pur-vendor-perf', title: 'Vendor Performance', module: 'Purchase', scope: 'central', dataMode: 'preview', exports: ['pdf', 'excel'], route: '/dashboard/bill-management', description: 'Vendor delivery timeliness, rate accuracy, and billing.' },
  { id: 'pur-po-pending', title: 'Purchase Order Pending', module: 'Purchase', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/bill-management', description: 'Open POs awaiting GRN receipt and inspection.' },
  { id: 'pur-bill-status', title: 'Bill Payment Status', module: 'Purchase', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/bill-management', description: 'Submitted, approved, returned, and paid vendor bills.' },
  { id: 'pur-comparison', title: 'Purchase Comparison', module: 'Purchase', scope: 'central', dataMode: 'preview', exports: ['pdf', 'excel'], route: '/dashboard/bill-management', description: 'Quotation and historical rate comparison across branches.' },

  // Transport
  { id: 'trn-vehicle-util', title: 'Vehicle Utilisation', module: 'Transport', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/fleet', description: 'Active vehicles, trips, occupancy, and route coverage.' },
  { id: 'trn-fuel', title: 'Fuel Consumption', module: 'Transport', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/fleet', description: 'Vehicle-wise fuel spend, litres, and mileage trends.' },
  { id: 'trn-maintenance', title: 'Maintenance History', module: 'Transport', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/fleet', description: 'Repairs, service schedules, insurance, and fitness expiry.' },
  { id: 'trn-route-students', title: 'Route-wise Student Register', module: 'Transport', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/fleet', description: 'Route/stop allocation and transport fee status.' },

  // Budget
  { id: 'bud-head-variance', title: 'Head-wise Variance Report', module: 'Budget', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/budgets', description: 'Approved budget allocation vs actual utilisation by head.' },
  { id: 'bud-grant-util', title: 'Grant Utilisation Certificate', module: 'Budget', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/grant', description: 'Grant receipts, eligible spend, and unspent balances.' },
  { id: 'bud-supplementary', title: 'Supplementary Budget Report', module: 'Budget', scope: 'central', dataMode: 'preview', exports: ['pdf', 'excel'], route: '/dashboard/budgets', description: 'Mid-year revisions and supplementary sanctions.' },
  { id: 'bud-unspent', title: 'Unspent Allocation Report', module: 'Budget', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/budgets', description: 'Remaining FY balances across all budget heads.' },

  // Administration
  { id: 'adm-approval-age', title: 'Approval Pending Ageing', module: 'Administration', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard?tab=approvals', description: 'Ageing queue of pending salary, bill, and budget approvals.' },
  { id: 'adm-user-activity', title: 'User Activity Log', module: 'Administration', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/user-management', description: 'Login history, role changes, and security actions.' },
  { id: 'adm-audit-obj', title: 'Audit Objections Register', module: 'Administration', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/auditor', description: 'Open, replied, resolved, and reopened audit observations.' },
  { id: 'adm-branch-comp', title: 'Branch Compliance Matrix', module: 'Administration', scope: 'central', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/auditor', description: 'Institution-wise statutory submission status.' },

  // Academics
  { id: 'acd-adm-enroll', title: 'Admission & Enrollment', module: 'Academics', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/academics?tab=academic-reports', description: 'New admissions, withdrawals, net growth, and class totals.' },
  { id: 'acd-boys-girls', title: 'Boys & Girls Strength', module: 'Academics', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel', 'print'], route: '/dashboard/academics?tab=academic-reports', description: 'Class/section-wise active boys, girls, and gender ratio.' },
  { id: 'acd-performance', title: 'Student Performance', module: 'Academics', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/academics?tab=performance', description: 'Class and subject performance benchmarks.' },
  { id: 'acd-exam-analysis', title: 'Examination Analysis', module: 'Academics', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/examinations', description: 'Exam results distribution, pass %, and grade analysis.' },
  { id: 'acd-workload', title: 'Teacher Workload', module: 'Academics', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/timetable?tab=workload', description: 'Daily and weekly period distribution per teacher.' },
  { id: 'acd-timetable-util', title: 'Timetable Utilisation', module: 'Academics', scope: 'institutional', dataMode: 'live', exports: ['pdf', 'excel'], route: '/dashboard/timetable', description: 'Class period coverage, free slots, and substitution count.' },
];

export function dedupeReportDefinitions(defs: UnifiedReportDefinition[]): UnifiedReportDefinition[] {
  const seen = new Set<string>();
  const out: UnifiedReportDefinition[] = [];
  for (const d of defs) {
    if (!seen.has(d.id)) {
      seen.add(d.id);
      out.push(d);
    }
  }
  return out;
}

export function countReportsByModule(defs: UnifiedReportDefinition[]): Record<ReportingModuleKey, number> {
  const counts = {} as Record<ReportingModuleKey, number>;
  for (const mod of REPORTING_STUDIO_MODULES) counts[mod] = 0;
  for (const d of defs) {
    counts[d.module] = (counts[d.module] || 0) + 1;
  }
  return counts;
}

export function filterReportingStudioCatalogue(
  defs: UnifiedReportDefinition[],
  opts: {
    module?: ReportingModuleKey | 'ALL';
    query?: string;
    includeCentral?: boolean;
    includePreview?: boolean;
  } = {}
): UnifiedReportDefinition[] {
  const { module = 'ALL', query = '', includeCentral = true, includePreview = false } = opts;
  const q = query.trim().toLowerCase();
  return defs.filter((d) => {
    if (!includeCentral && d.scope === 'central') return false;
    if (!includePreview && d.dataMode === 'preview') return false;
    if (module !== 'ALL' && d.module !== module) return false;
    if (q && !`${d.title} ${d.module} ${d.description}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function buildReportPrefsKey(uid?: string | null): string {
  return `sgpc_reporting_studio_prefs_${uid || 'anon'}`;
}
