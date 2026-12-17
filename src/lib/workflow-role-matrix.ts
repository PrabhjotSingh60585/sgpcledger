'use client';

import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';

export type AppCanonicalRole =
  | 'developer'
  | 'secretary_education'
  | 'assistant_director'
  | 'auditor'
  | 'head_office'
  | 'principal'
  | 'branch'
  | 'staff'
  | 'student'
  | 'super-admin'
  | 'admin';

export const CANONICAL_ROLES: { id: AppCanonicalRole; label: string; punjabi: string; badgeColor: string; description: string }[] = [
  {
    id: 'developer',
    label: 'Developer / Technical Governance',
    punjabi: 'ਤਕਨੀਕੀ ਮੁਖੀ (ਸਿਸਟਮ ਪ੍ਰਬੰਧਕ)',
    badgeColor: 'bg-purple-700 text-white',
    description: 'Technical governance, backups, API diagnostics & workflow configuration. Zero operational approval authority.',
  },
  {
    id: 'secretary_education',
    label: 'Secretary Education',
    punjabi: 'ਸਕੱਤਰ ਸਿੱਖਿਆ',
    badgeColor: 'bg-indigo-700 text-white',
    description: 'Executive sanction for amounts >= ₹5,000, institutional policy, budgets & final authority.',
  },
  {
    id: 'assistant_director',
    label: 'Assistant Director',
    punjabi: 'ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ',
    badgeColor: 'bg-cyan-700 text-white',
    description: 'Academic oversight, inspections, syllabus compliance & student-teacher performance.',
  },
  {
    id: 'auditor',
    label: 'Auditor Control Centre',
    punjabi: 'ਕੇਂਦਰੀ ਆਡੀਟਰ / ਲੇਖਾ ਨਿਰੀਖਕ',
    badgeColor: 'bg-blue-600 text-white',
    description: 'Central financial audit, multi-branch approval queue, disbursement verification & accounting inspector.',
  },
  {
    id: 'head_office',
    label: 'Head Office',
    punjabi: 'ਮੁੱਖ ਦਫ਼ਤਰ',
    badgeColor: 'bg-amber-700 text-white',
    description: 'Department-specific administration (Establishment, HR, Finance, Grants, Dispatch, Procurement).',
  },
  {
    id: 'principal',
    label: 'Principal',
    punjabi: 'ਪ੍ਰਿੰਸੀਪਲ',
    badgeColor: 'bg-teal-700 text-white',
    description: 'Institutional authorization, branch operations & Stage-1 approval for own institution.',
  },
  {
    id: 'branch',
    label: 'Branch / Institution Head',
    punjabi: 'ਸੰਸਥਾ / ਸ਼ਾਖਾ ਮੁਖੀ',
    badgeColor: 'bg-emerald-600 text-white',
    description: 'Branch management, local staff supervision & primary verification.',
  },
  {
    id: 'staff',
    label: 'Staff Member',
    punjabi: 'ਕਰਮਚਾਰੀ',
    badgeColor: 'bg-slate-700 text-white',
    description: 'Assigned to branch, creation of records & submission to branch desk.',
  },
  {
    id: 'student',
    label: 'Student / Parent',
    punjabi: 'ਵਿਦਿਆਰਥੀ / ਮਾਪੇ',
    badgeColor: 'bg-violet-600 text-white',
    description: 'Own academic and fee services.',
  },
  // Legacy aliases mapped for full compatibility with existing components
  {
    id: 'super-admin',
    label: 'Super Admin (Legacy Alias)',
    punjabi: 'ਮੁੱਖ ਪ੍ਰਬੰਧਕ',
    badgeColor: 'bg-purple-600 text-white',
    description: 'Technical administration — redirects to Developer Portal.',
  },
  {
    id: 'admin',
    label: 'Admin (Legacy Alias)',
    punjabi: 'ਕੇਂਦਰੀ ਪ੍ਰਸ਼ਾਸਕ',
    badgeColor: 'bg-blue-600 text-white',
    description: 'Auditor & central administration — redirects to Auditor Control Centre.',
  },
];

export const WORKFLOW_ACTIONS = [
  { id: 'view', label: 'View', description: 'Can view records and lists' },
  { id: 'create', label: 'Create', description: 'Can create new records / entries' },
  { id: 'edit', label: 'Edit', description: 'Can modify draft or returned records' },
  { id: 'submit', label: 'Submit', description: 'Can submit work for review / approval' },
  { id: 'approve', label: 'Approve', description: 'Can sanction / approve submissions' },
  { id: 'reject', label: 'Reject', description: 'Can reject submissions with stated reason' },
  { id: 'return', label: 'Return for Correction', description: 'Can return record to creator for modification' },
  { id: 'delete', label: 'Delete', description: 'Can delete un-posted draft records' },
  { id: 'finalize', label: 'Finalize / Post', description: 'Can finalize and post to institutional ledger' },
  { id: 'reopen', label: 'Reopen', description: 'Can reopen finalized records through audit clearance' },
  { id: 'export', label: 'Export', description: 'Can download Excel (.xlsx) / CSV reports' },
  { id: 'print', label: 'Print', description: 'Can print official vouchers and PDF ledgers' },
] as const;

export type WorkflowActionId = (typeof WORKFLOW_ACTIONS)[number]['id'];

export type ApprovalPathType =
  | 'staff_branch_approved' // Staff -> Branch -> Approved
  | 'staff_branch_admin_approved' // Staff -> Branch -> Admin -> Approved
  | 'staff_branch_admin_superadmin_finalized' // Staff -> Branch -> Admin -> Super Admin -> Finalized
  | 'branch_admin_approved' // Branch -> Admin -> Approved
  | 'branch_approved' // Branch -> Approved (Local direct)
  | 'admin_superadmin_finalized'; // Admin -> Super Admin -> Finalized

export const APPROVAL_PATHS: {
  id: ApprovalPathType;
  label: string;
  punjabi: string;
  description: string;
  sequence: string[];
  isHighControl?: boolean;
  selectable?: boolean;
}[] = [
  {
    id: 'staff_branch_approved',
    label: 'Normal Staff Workflow',
    punjabi: 'ਸਟਾਫ਼ → ਸ਼ਾਖਾ → ਪ੍ਰਿੰਸੀਪਲ ਪ੍ਰਵਾਨਗੀ',
    description: 'Staff creates & submits → Branch reviews → Principal approves locally (non-financial).',
    sequence: ['Staff', 'Branch', 'Principal', 'Approved'],
    selectable: true,
  },
  {
    id: 'staff_branch_admin_approved',
    label: 'Financial Governance Workflow (< ₹5,000)',
    punjabi: 'ਸਟਾਫ਼ → ਸ਼ਾਖਾ → ਪ੍ਰਿੰਸੀਪਲ → ਆਡੀਟਰ ਪ੍ਰਵਾਨਗੀ',
    description: 'Staff creates → Branch endorses → Principal authorizes → Central Auditor sanctions.',
    sequence: ['Staff', 'Branch', 'Principal', 'Auditor', 'Approved'],
    selectable: true,
  },
  {
    id: 'staff_branch_admin_superadmin_finalized',
    label: 'High-Control Institutional Workflow (≥ ₹5,000 / Salary / Budget)',
    punjabi: 'ਸਟਾਫ਼ → ਸ਼ਾਖਾ → ਪ੍ਰਿੰਸੀਪਲ → ਆਡੀਟਰ → ਸਕੱਤਰ ਸਿੱਖਿਆ ਅੰਤਿਮ ਫੈਸਲਾ',
    description: 'Staff creates → Branch endorses → Principal authorizes → Auditor inspects → Secretary Education finalizes.',
    sequence: ['Staff', 'Branch', 'Principal', 'Auditor', 'Secretary Education', 'Finalized'],
    isHighControl: true,
    selectable: true,
  },
  {
    id: 'branch_admin_approved',
    label: 'Branch Direct Institutional Workflow',
    punjabi: 'ਸ਼ਾਖਾ → ਪ੍ਰਿੰਸੀਪਲ → ਆਡੀਟਰ ਪ੍ਰਵਾਨਗੀ',
    description: 'Branch head initiates → Principal authorizes → Central Auditor performs central review.',
    sequence: ['Branch', 'Principal', 'Auditor', 'Approved'],
    selectable: true,
  },
  {
    id: 'branch_approved',
    label: 'Branch Local Autonomy (Non-Financial)',
    punjabi: 'ਸਿੱਧੀ ਸ਼ਾਖਾ ਪ੍ਰਵਾਨਗੀ',
    description: 'Branch head creates and approves directly for internal non-financial operational items.',
    sequence: ['Branch', 'Approved'],
    selectable: true,
  },
  {
    id: 'admin_superadmin_finalized',
    label: 'Central Executive Sanction (Legacy Alias → Secretary Education)',
    punjabi: 'ਆਡੀਟਰ → ਸਕੱਤਰ ਸਿੱਖਿਆ ਪ੍ਰਵਾਨਗੀ',
    description: 'Legacy alias mapped to Auditor review → Secretary Education executive signoff. Developer/Super Admin has zero operational approval authority.',
    sequence: ['Auditor', 'Secretary Education', 'Finalized'],
    isHighControl: true,
    selectable: false,
  },
];

export const WORKFLOW_STAGES = [
  { id: 'draft', label: 'Draft', color: 'bg-slate-100 text-slate-800 border-slate-300' },
  { id: 'submitted', label: 'Submitted', color: 'bg-blue-100 text-blue-800 border-blue-300' },
  { id: 'under_review', label: 'Under Review', color: 'bg-amber-100 text-amber-800 border-amber-300' },
  { id: 'approved', label: 'Approved', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
  { id: 'rejected', label: 'Rejected', color: 'bg-rose-100 text-rose-800 border-rose-300' },
  { id: 'returned', label: 'Returned for Correction', color: 'bg-orange-100 text-orange-800 border-orange-300' },
  { id: 'finalized', label: 'Finalized', color: 'bg-indigo-100 text-indigo-800 border-indigo-300' },
  { id: 'posted', label: 'Posted to Accounts', color: 'bg-teal-100 text-teal-800 border-teal-300' },
] as const;

export type WorkflowStageId = (typeof WORKFLOW_STAGES)[number]['id'];

export interface AppFunctionMeta {
  id: string;
  name: string;
  punjabiName: string;
  category: 'Academics & Students' | 'Finance & Accounts' | 'Salary & Staff' | 'Procurement & Assets' | 'Operations & Administration';
  connectedFlow: string[];
}

export const APP_FUNCTIONS_CATALOG: AppFunctionMeta[] = [
  // Academics & Students
  {
    id: 'student_management',
    name: 'Student Management',
    punjabiName: 'ਵਿਦਿਆਰਥੀ ਪ੍ਰਬੰਧਨ',
    category: 'Academics & Students',
    connectedFlow: ['Student Enrolled', 'Class Fee Generation', 'Accounting', 'Reports'],
  },
  {
    id: 'student_details',
    name: 'Student Details',
    punjabiName: 'ਵਿਦਿਆਰਥੀ ਵੇਰਵਾ',
    category: 'Academics & Students',
    connectedFlow: ['Student Dossier', 'Branch Verification', 'Reports'],
  },
  {
    id: 'attendance',
    name: 'Attendance',
    punjabiName: 'ਹਾਜ਼ਰੀ ਪ੍ਰਬੰਧਨ (ਬਾਇਓਮੀਟ੍ਰਿਕ)',
    category: 'Academics & Students',
    connectedFlow: ['Biometric Punch', 'Working Days Calculation', 'Salary Proration', 'Audit'],
  },
  {
    id: 'fees',
    name: 'Fees Structure & Setup',
    punjabiName: 'ਫੀਸ ਢਾਂਚਾ',
    category: 'Academics & Students',
    connectedFlow: ['Fee Sanction', 'Budget Head Allocation', 'Accounting'],
  },
  {
    id: 'fee_collection',
    name: 'Fee Collection',
    punjabiName: 'ਫੀਸ ਵਸੂਲੀ',
    category: 'Academics & Students',
    connectedFlow: ['Fee Collected', 'Receipt Generated', 'Income Stream', 'Budget Actual', 'Reports'],
  },
  {
    id: 'fee_receipts',
    name: 'Fee Receipts',
    punjabiName: 'ਫੀਸ ਰਸੀਦਾਂ',
    category: 'Academics & Students',
    connectedFlow: ['Receipt', 'Day Book Entry', 'Bank Reconciliation'],
  },
  {
    id: 'fee_reports',
    name: 'Fee Reports',
    punjabiName: 'ਫੀਸ ਰਿਪੋਰਟਾਂ',
    category: 'Academics & Students',
    connectedFlow: ['Collection Summary', 'Class Breakdown', 'Defaulters List'],
  },

  // Finance & Accounts
  {
    id: 'purchases',
    name: 'Purchases & Requisitions',
    punjabiName: 'ਖ਼ਰੀਦ ਮੰਗ ਪੱਤਰ',
    category: 'Procurement & Assets',
    connectedFlow: ['Purchase Created', 'PO', 'Approval', 'Expense', 'Budget Actual', 'Accounts', 'Reports'],
  },
  {
    id: 'purchase_orders',
    name: 'Purchase Orders',
    punjabiName: 'ਖ਼ਰੀਦ ਆਰਡਰ (PO)',
    category: 'Procurement & Assets',
    connectedFlow: ['PO Sanction', 'Store Inward', 'Bill Settlement', 'Accounts'],
  },
  {
    id: 'expenses',
    name: 'Expenses',
    punjabiName: 'ਖਰਚੇ (ਵਾਊਚਰ)',
    category: 'Finance & Accounts',
    connectedFlow: ['Expense Booked', 'Budget Deduction', 'Income & Expenditure', 'Ledger', 'Reports'],
  },
  {
    id: 'advances',
    name: 'Advances',
    punjabiName: 'ਅਗਾਊਂ ਰਕਮ (ਐਡਵਾਂਸ)',
    category: 'Finance & Accounts',
    connectedFlow: ['Advance Given', 'Liability Asset', 'Expense Adjustment', 'Balance Reconciliation'],
  },
  {
    id: 'salary',
    name: 'Salary Calculation',
    punjabiName: 'ਤਨਖਾਹ ਗਣਨਾ',
    category: 'Salary & Staff',
    connectedFlow: ['Base Calculation', 'Attendance Proration', 'Draft Bill', 'Review Desk'],
  },
  {
    id: 'salary_approval',
    name: 'Salary Approval',
    punjabiName: 'ਤਨਖਾਹ ਪ੍ਰਵਾਨਗੀ ਡੈਸਕ',
    category: 'Salary & Staff',
    connectedFlow: ['Salary Approval', 'Expense Voucher', 'Budget Actual', 'Income & Expenditure', 'Reports'],
  },
  {
    id: 'salary_google_sheet',
    name: 'Salary Google Sheet Sync',
    punjabiName: 'ਗੂਗਲ ਸ਼ੀਟ ਤਨਖਾਹ ਸਮਕਾਲੀਕਰਨ',
    category: 'Salary & Staff',
    connectedFlow: ['Google Sheet', 'Instant Sync', 'Audit Preview', 'Auto Populate Records', 'Connected Modules'],
  },
  {
    id: 'budget',
    name: 'Budget & Head Allocations',
    punjabiName: 'ਬਜਟ ਅਤੇ ਮੱਦਾਂ',
    category: 'Finance & Accounts',
    connectedFlow: ['Budget Sanction', 'Quarterly Phasing', 'Variance Limits', 'Hard-Stop Warning'],
  },
  {
    id: 'income',
    name: 'Income & Golak Collection',
    punjabiName: 'ਆਮਦਨ ਅਤੇ ਗੋਲਕ ਭੇਟਾ',
    category: 'Finance & Accounts',
    connectedFlow: ['Income Recorded', 'Receipt', 'Bank Deposit', 'Surplus Calculation', 'Reports'],
  },
  {
    id: 'expenditure',
    name: 'Expenditure & Outflow',
    punjabiName: 'ਕੁੱਲ ਖ਼ਰਚ ਵੇਰਵਾ',
    category: 'Finance & Accounts',
    connectedFlow: ['Expenditure Stream', 'Head Utilization', 'Deficit/Surplus Tracking', 'Reports'],
  },
  {
    id: 'bank_reconciliation',
    name: 'Bank & BRS Reconciliation',
    punjabiName: 'ਬੈਂਕ ਖਾਤਾ ਮਿਲਾਨ (BRS)',
    category: 'Finance & Accounts',
    connectedFlow: ['Statement Import', 'Ledger Matching', 'Uncleared Cheques', 'Final Balance'],
  },
  {
    id: 'accounting',
    name: 'Accounting & In-App Excel Ledger',
    punjabiName: 'ਖਾਤਾ-ਬਹੀ ਅਤੇ ਐਕਸਲ ਲੇਜ਼ਰ',
    category: 'Finance & Accounts',
    connectedFlow: ['Day Book', 'Journal Vouchers', 'Chart of Accounts', 'Trial Balance', 'Excel Export'],
  },
  {
    id: 'reports',
    name: 'Reports & Audits',
    punjabiName: 'ਆਡਿਟ ਰਿਪੋਰਟਾਂ',
    category: 'Finance & Accounts',
    connectedFlow: ['Integrated Reports', 'Income & Expenditure', 'Budget vs Actual', 'PDF / Excel Export'],
  },

  // Operations & Assets
  {
    id: 'inventory_stock',
    name: 'Inventory & Stock Management',
    punjabiName: 'ਸਟਾਕ ਅਤੇ ਵਸਤੂ ਸੂਚੀ',
    category: 'Procurement & Assets',
    connectedFlow: ['Stock Inward', 'Department Requisition', 'Consumption Ledger', 'Annual Audit'],
  },
  {
    id: 'fleet_management',
    name: 'Fleet & Vehicle Transport',
    punjabiName: 'ਵਾਹਨ ਅਤੇ ਬੱਸ ਪ੍ਰਬੰਧਨ',
    category: 'Operations & Administration',
    connectedFlow: ['Route Assignment', 'Student Transport Fare', 'Fuel Voucher', 'Maintenance Expense'],
  },
  {
    id: 'staff_documents',
    name: 'Staff Documents & Dossiers',
    punjabiName: 'ਕਰਮਚਾਰੀ ਦਸਤਾਵੇਜ਼',
    category: 'Salary & Staff',
    connectedFlow: ['Document Upload', 'Branch Verification', 'Central Archival'],
  },
  {
    id: 'leaves',
    name: 'Leave Management',
    punjabiName: 'ਛੁੱਟੀਆਂ ਦਾ ਪ੍ਰਬੰਧਨ (CL/ML/LWP)',
    category: 'Salary & Staff',
    connectedFlow: ['Staff Leave Request', 'Branch Sanction', 'Attendance Deduction', 'Salary Calculation'],
  },
  {
    id: 'dispatch_receipt',
    name: 'Dispatch & Receipt Registry',
    punjabiName: 'ਡਿਸਪੈਚ ਅਤੇ ਆਮਦ ਰਜਿਸਟਰ',
    category: 'Operations & Administration',
    connectedFlow: ['Official Letter', 'Diary Numbering', 'Signatory Approval', 'Archival'],
  },
  {
    id: 'grants',
    name: 'Admin Grants & Aids',
    punjabiName: 'ਕੇਂਦਰੀ ਗ੍ਰਾਂਟਾਂ ਅਤੇ ਸਹਾਇਤਾ',
    category: 'Finance & Accounts',
    connectedFlow: ['Grant Sanction', 'Installment Disbursal', 'Utilization Certificate', 'Audit Review'],
  },
  {
    id: 'sarai',
    name: 'Sarai & Guest Rooms',
    punjabiName: 'ਸਰਾਏਂ ਅਤੇ ਰਿਹਾਇਸ਼ ਪ੍ਰਬੰਧਨ',
    category: 'Operations & Administration',
    connectedFlow: ['Room Booking', 'ID Verification', 'Donation / Rent Receipt', 'Golak / Accounts'],
  },
  {
    id: 'golak_cash',
    name: 'Golak Count & Verification',
    punjabiName: 'ਗੋਲਕ ਗਿਣਤੀ ਅਤੇ ਤਸਦੀਕ',
    category: 'Finance & Accounts',
    connectedFlow: ['Denomination Entry', 'Dual Witness Sign-off', 'Bank Deposit Slip', 'Income Flow'],
  },
  {
    id: 'settings_config',
    name: 'Settings & System Configuration',
    punjabiName: 'ਸਿਸਟਮ ਸੰਰਚਨਾ ਅਤੇ ਨਿਯਮ',
    category: 'Operations & Administration',
    connectedFlow: ['SMTP Dispatch', 'Biometric Devices', '2FA Security', 'Workflow Matrix'],
  },
];

export interface FunctionWorkflowRule {
  functionId: string;
  permissions: Record<WorkflowActionId, AppCanonicalRole[]>;
  approvalPath: ApprovalPathType;
  enabledStages: WorkflowStageId[];
  requireAdminApproval: boolean;
  requireSuperAdminFinalization: boolean;
  autoPropagateToConnectedModules: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface WorkflowRoleMatrix {
  rules: Record<string, FunctionWorkflowRule>;
  updatedAt: string;
  updatedBy: string;
}

export interface WorkflowAuditEntry {
  id: string;
  timestamp: string;
  userId: string;
  userEmail: string;
  userName?: string;
  userRole: AppCanonicalRole;
  functionId: string;
  functionName: string;
  recordId: string;
  recordTitle: string;
  action: WorkflowActionId | 'approve' | 'reject' | 'return' | 'submit' | 'post' | 'bulk_update';
  previousStatus?: string;
  newStatus?: string;
  reason?: string;
  changesMade?: string;
  branchId?: string;
}

/**
 * Generates default institutional permissions for a given function
 * Optimized: hoisted Set lookups (O(1)) + shared stage template.
 */
const DEFAULT_ENABLED_STAGES: readonly WorkflowStageId[] = ['draft', 'submitted', 'under_review', 'approved', 'rejected', 'returned', 'finalized', 'posted'];
const FINANCIAL_FUNCTION_IDS: ReadonlySet<string> = new Set([
  'purchases', 'purchase_orders', 'expenses', 'advances', 'salary', 'salary_approval',
  'salary_google_sheet', 'budget', 'income', 'expenditure', 'accounting', 'grants',
]);
const HIGH_CONTROL_FUNCTION_IDS: ReadonlySet<string> = new Set([
  'budget', 'salary_approval', 'grants', 'settings_config',
]);

/**
 * Canonical approval-flag resolver (single source of truth).
 * Replaces fragile `pathId.includes('admin')` checks in components.
 */
export function resolveApprovalFlags(pathId: ApprovalPathType): {
  requireAdminApproval: boolean;
  requireSuperAdminFinalization: boolean;
} {
  switch (pathId) {
    case 'staff_branch_admin_superadmin_finalized':
    case 'admin_superadmin_finalized':
      return { requireAdminApproval: true, requireSuperAdminFinalization: true };
    case 'staff_branch_admin_approved':
    case 'branch_admin_approved':
      return { requireAdminApproval: true, requireSuperAdminFinalization: false };
    default:
      return { requireAdminApproval: false, requireSuperAdminFinalization: false };
  }
}

export function getDefaultRuleForFunction(funcId: string): FunctionWorkflowRule {
  const isFinancial = FINANCIAL_FUNCTION_IDS.has(funcId);
  const isHighControl = HIGH_CONTROL_FUNCTION_IDS.has(funcId);

  let defaultPath: ApprovalPathType = 'staff_branch_approved';
  if (isHighControl || isFinancial) {
    defaultPath = 'staff_branch_admin_approved';
  }

  const flags = resolveApprovalFlags(defaultPath);

  return {
    functionId: funcId,
    approvalPath: defaultPath,
    requireAdminApproval: flags.requireAdminApproval,
    requireSuperAdminFinalization: false,
    autoPropagateToConnectedModules: true,
    enabledStages: [...DEFAULT_ENABLED_STAGES],
    permissions: {
      view: ['admin', 'branch', 'staff'],
      create: ['admin', 'branch', 'staff'],
      edit: ['admin', 'branch', 'staff'],
      submit: ['admin', 'branch', 'staff'],
      approve: isHighControl ? ['admin'] : ['admin', 'branch'],
      reject: ['admin', 'branch'],
      return: ['admin', 'branch'],
      delete: ['admin'],
      finalize: ['admin'],
      reopen: ['admin'],
      export: ['admin', 'branch', 'staff'],
      print: ['admin', 'branch', 'staff'],
    },
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  };
}

/**
 * Initializes or reads the full workflow role matrix.
 * Optimized: single timestamp for whole matrix (was 28× Date calls), cached template.
 */
let cachedDefaultMatrixJson: string | null = null;

export function getDefaultWorkflowRoleMatrix(): WorkflowRoleMatrix {
  if (!cachedDefaultMatrixJson) {
    const rules: Record<string, FunctionWorkflowRule> = {};
    APP_FUNCTIONS_CATALOG.forEach((f) => {
      rules[f.id] = getDefaultRuleForFunction(f.id);
    });
    // Strip per-rule timestamps from the template; injected once below.
    Object.values(rules).forEach((r) => { (r as { updatedAt?: string }).updatedAt = ''; });
    cachedDefaultMatrixJson = JSON.stringify({ rules });
  }
  const now = new Date().toISOString();
  const parsed = JSON.parse(cachedDefaultMatrixJson) as Pick<WorkflowRoleMatrix, 'rules'>;
  Object.values(parsed.rules).forEach((r) => {
    r.updatedAt = now;
    r.updatedBy = 'system';
  });
  return { rules: parsed.rules, updatedAt: now, updatedBy: 'system' };
}

const LOCAL_MATRIX_KEY = 'sgpc_workflow_role_matrix';
const LOCAL_AUDIT_LOG_KEY = 'sgpc_workflow_audit_log';

export function getLocalWorkflowRoleMatrix(): WorkflowRoleMatrix {
  if (typeof window === 'undefined') return getDefaultWorkflowRoleMatrix();
  try {
    const raw = localStorage.getItem(LOCAL_MATRIX_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.rules) {
        // Ensure all catalog functions are present
        const mergedRules = { ...parsed.rules };
        APP_FUNCTIONS_CATALOG.forEach((f) => {
          if (!mergedRules[f.id]) {
            mergedRules[f.id] = getDefaultRuleForFunction(f.id);
          }
        });
        return { ...parsed, rules: mergedRules };
      }
    }
  } catch (err) {
    console.warn('Could not read local workflow matrix:', err);
  }
  return getDefaultWorkflowRoleMatrix();
}

export function saveLocalWorkflowRoleMatrix(matrix: WorkflowRoleMatrix) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_MATRIX_KEY, JSON.stringify(matrix));
  } catch (err) {
    console.warn('Could not save local workflow matrix:', err);
  }
}

export async function fetchRemoteWorkflowRoleMatrix(db: Firestore | null | undefined): Promise<WorkflowRoleMatrix> {
  if (!db) return getLocalWorkflowRoleMatrix();
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'workflow_role_matrix'));
    if (snap.exists()) {
      const data = snap.data() as WorkflowRoleMatrix;
      if (data?.rules) {
        saveLocalWorkflowRoleMatrix(data);
        return data;
      }
    }
  } catch (err) {
    console.warn('Firestore workflow matrix read notice:', err);
  }
  return getLocalWorkflowRoleMatrix();
}

export async function persistWorkflowRoleMatrix(
  db: Firestore | null | undefined,
  matrix: WorkflowRoleMatrix,
  userProfile?: { email?: string; uid?: string } | null
) {
  const payload: WorkflowRoleMatrix = {
    ...matrix,
    updatedAt: new Date().toISOString(),
    updatedBy: userProfile?.email || userProfile?.uid || 'super-admin',
  };
  saveLocalWorkflowRoleMatrix(payload);

  if (db) {
    try {
      await setDoc(doc(db, 'system_settings', 'workflow_role_matrix'), payload, { merge: true });
    } catch (err) {
      console.warn('Firestore workflow matrix write notice:', err);
    }
  }
  return payload;
}

export function getLocalWorkflowAuditLogs(): WorkflowAuditEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_AUDIT_LOG_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Ignore localStorage parse/read errors
  }
  return [];
}

export function recordWorkflowAuditEntry(entry: Omit<WorkflowAuditEntry, 'id' | 'timestamp'>) {
  if (typeof window === 'undefined') return;
  try {
    const list = getLocalWorkflowAuditLogs();
    const newEntry: WorkflowAuditEntry = {
      ...entry,
      id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
    };
    const updated = [newEntry, ...list].slice(0, 500); // keep 500 latest
    localStorage.setItem(LOCAL_AUDIT_LOG_KEY, JSON.stringify(updated));
  } catch {
    // Ignore localStorage write errors
  }
}

/**
 * Checks if a user role has permission to execute an action on a specific function.
 * Fail-CLOSED for irreversible sanction actions (approve/finalize/delete/reopen)
 * so a missing/unconfigured matrix can never grant them; all other actions keep
 * legacy fail-open behaviour to avoid branch lockouts.
 */
const FAIL_CLOSED_ACTIONS: ReadonlySet<string> = new Set([
  'approve', 'finalize', 'delete', 'reopen',
]);

export function hasWorkflowPermission(
  matrix: WorkflowRoleMatrix | null,
  functionId: string,
  action: WorkflowActionId,
  userRole: AppCanonicalRole | string
): boolean {
  // Super Admin is outside the operational approval workflow. Do not grant
  // workflow actions merely because an account has root-system access.
  const rawRole = (userRole || '').trim().toLowerCase();
  if (rawRole === 'superadmin' || rawRole === 'super-admin') return false;

  // Map application roles to matrix canonical roles
  let cleanRole: AppCanonicalRole = 'staff';
  if (rawRole === 'admin' || rawRole === 'executive') cleanRole = 'admin';
  else if (rawRole === 'branch' || rawRole === 'branch_manager') cleanRole = 'branch';
  else if (rawRole === 'hr' || rawRole === 'payroll_officer') {
    // HR & Payroll officers operate as branch/admin depending on module
    cleanRole = ['salary', 'salary_approval', 'leaves', 'attendance', 'staff_documents'].includes(functionId)
      ? 'branch'
      : 'staff';
  } else if (rawRole === 'staff' || rawRole === 'user') {
    cleanRole = 'staff';
  }

  const activeMatrix = matrix || getLocalWorkflowRoleMatrix();
  if (!activeMatrix || !activeMatrix.rules) return !FAIL_CLOSED_ACTIONS.has(action);

  const rule = activeMatrix.rules[functionId];
  if (!rule || !rule.permissions) return !FAIL_CLOSED_ACTIONS.has(action);

  const allowedRoles = rule.permissions[action] || [];
  return allowedRoles.includes(cleanRole);
}

/**
 * Checks whether an approval path configured for a function permits a specific role to approve/finalize
 * Rule:
 * - Admin/Executive operate the approval workflow; Super Admin is excluded.
 * - Executive cannot bypass a mandatory Admin audit stage when `requireAdminApproval` is enabled.
 */
export function isActionAllowedByApprovalPath(
  rule: FunctionWorkflowRule | undefined,
  action: 'approve' | 'finalize' | 'reject' | 'return_for_correction',
  userRole: string
): boolean {
  const role = (userRole || '').trim().toLowerCase();
  if (role === 'superadmin' || role === 'super-admin') return false;

  if (!rule) return true;

  if (action === 'approve' || action === 'reject' || action === 'return_for_correction') {
    if (rule.requireAdminApproval && role !== 'admin' && role !== 'executive') {
      return false;
    }
    return true;
  }

  if (action === 'finalize') {
    // Final sanction belongs to the operational Admin/Executive hierarchy.
    // Legacy requireSuperAdminFinalization flags no longer grant Super Admin workflow authority.
    return role === 'admin' || role === 'executive';
  }

  return true;
}
