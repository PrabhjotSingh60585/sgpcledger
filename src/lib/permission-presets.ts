import {
  Wallet,
  Receipt,
  ShieldCheck,
  Package,
  Mail,
  Users,
  LayoutGrid,
  FileCheck2,
  Lock,
  Scale,
  Sparkles,
  CalendarDays,
  GraduationCap,
  LucideIcon
} from 'lucide-react';

export interface DutyItem {
  id: string;
  label: string;
  description?: string;
}

export interface DutyCategory {
  id: string;
  label: string;
  iconName: string;
  featureId?: string; // Linked sidebar slide feature
  items: DutyItem[];
}

/**
 * Teaching keywords to distinguish academic/teaching staff from non-teaching staff.
 */
export const TEACHING_ROLE_KEYWORDS = [
  'teacher',
  'teaching',
  'faculty',
  'lecturer',
  'professor',
  'instructor',
  'educator',
  'academic',
  'pgt',
  'tgt',
  'prt',
  'ntt',
  'headmaster',
  'headmistress',
  'principal',
  'vice principal',
  'incharge',
  'dpe',
  'tabla',
  'music',
  'vocalist',
  'art & craft',
];

export function isTeachingStaff(designationOrRole?: string | null): boolean {
  if (!designationOrRole) return false;
  const normalized = designationOrRole.toLowerCase();
  return TEACHING_ROLE_KEYWORDS.some((kw) => normalized.includes(kw));
}

export const STAFF_SLIDE_FEATURES = [
  { id: 'salary', label: 'Salary Desk & Audit' },
  { id: 'advance', label: 'Advance Hub & Audit' },
  { id: 'leave', label: 'Leave Hub' },
  { id: 'procurement', label: 'Procurement Hub' },
  { id: 'inventory', label: 'Inventory Management' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'bank', label: 'Bank Registry' },
  { id: 'brs', label: 'BRS Reconciliation' },
  { id: 'cheque', label: 'Cheque Register' },
  { id: 'bank_accounts', label: 'Bank Accounts' },
  { id: 'fleet', label: 'Fleet & Transport' },
  { id: 'fee', label: 'Fee Management' },
  { id: 'budgets', label: 'Budget Builder' },
  { id: 'grant', label: 'Grant Portfolio' },
  { id: 'communication', label: 'Communication Hub' },
  { id: 'surveys', label: 'Surveys & Forms' },
  { id: 'workflows', label: 'Approval Workflows' },
  { id: 'report', label: 'Audit Reports' },
  { id: 'staff_dossiers', label: 'Staff Data' },
  { id: 'user_permissions', label: 'User Permissions' },
  { id: 'configuration', label: 'Settings' },
  { id: 'knowledge_base', label: 'Knowledge Base' },
  { id: 'beneficiaries', label: 'Beneficiaries' },
  { id: 'feedback', label: 'Staff Grievance & Feedback' },
  { id: 'internal_audit', label: 'Internal Audit Hub' },
  { id: 'pending_salary', label: 'Pending Salaries Slide' },
  { id: 'timetable', label: 'Timetable & Academic Scheduling' },
  { id: 'digital_diary', label: 'Digital Diary & Homework' },
  { id: 'academic_planner', label: 'Academic Planner & Syllabus' },
  { id: 'e_learning', label: 'E-Learning & Digital Books' },
  { id: 'batch_modules', label: 'Bulk Module Creator' },
  { id: 'student_ranking', label: 'Student Performance & Ranking Hub' },
  { id: 'id_cards', label: 'ID Cards & Passes' },
  { id: 'bus_pass', label: 'Bus Pass Generator' },
  { id: 'certificates', label: 'Institutional Certificates' },
  { id: 'student_attendance', label: 'Student Attendance Management' },
] as const;

export const DUTY_CATEGORIES: DutyCategory[] = [
  {
    id: 'core',
    label: 'Core & Dashboard',
    iconName: 'LayoutGrid',
    items: [
      { id: 'canAccessDashboard', label: 'Dashboard Overview', description: 'Access main KPIs and analytics' },
      { id: 'canAccessReports', label: 'Consolidated Reports', description: 'Access audit reports and balance statements' },
      { id: 'canAccessHelp', label: 'Help & Knowledge Base', description: 'Access user manuals and documentation' },
      { id: 'canAccessSettings', label: 'Account Settings', description: 'Modify display, theme, and profile settings' },
      { id: 'canManageNotifications', label: 'Notification Hub', description: 'Receive system alerts and updates' },
    ],
  },
  {
    id: 'salary',
    label: 'Salary & Payroll Desk',
    iconName: 'Wallet',
    featureId: 'salary',
    items: [
      { id: 'canManageSalary', label: 'Salary Desk Access', description: 'Full access to salary calculation and ledger' },
      { id: 'canManageSalaryConfig', label: 'Salary Configuration', description: 'Configure pay scales, allowances and formulas' },
      { id: 'canManageShifts', label: 'Shift & Timing Mgmt', description: 'Configure shift schedules and timings' },
      { id: 'canManageEmployeeGroups', label: 'Employee Groups', description: 'Manage employee categories and pay bands' },
      { id: 'canManageEmployees', label: 'Employee Database', description: 'Add and edit staff records' },
      { id: 'canApplyBulkSettings', label: 'Bulk Salary Application', description: 'Apply salary rules across departments' },
      { id: 'canManageAttendance', label: 'Biometric Attendance', description: 'Process daily biometric logs and leaves' },
      { id: 'canProcessSalary', label: 'Process Monthly Salary', description: 'Execute payroll computation routines' },
      { id: 'canCalculateArrears', label: 'Arrears Calculation', description: 'Compute retrospective pay adjustments' },
      { id: 'canManageSalaryDrafts', label: 'Salary Drafts', description: 'Save and edit provisional payroll drafts' },
      { id: 'canManageSalaryApprovals', label: 'Salary Status Review', description: 'Authorize or reject submitted payroll' },
      { id: 'canAccessSalaryReports', label: 'Payroll Reports', description: 'Generate monthly pay slips and salary sheets' },
    ],
  },
  {
    id: 'leaves',
    label: 'Leave Management & Sanctions',
    iconName: 'CalendarDays',
    featureId: 'leave',
    items: [
      { id: 'canApproveLeaves', label: 'Leave Sanction Clearance', description: 'Sanction, verify, or decline employee leave applications' },
      { id: 'canViewLeaveHistory', label: 'Audit Leave Register', description: 'Access institutional leave cards and annual leave logs' },
    ],
  },
  {
    id: 'finance',
    label: 'Finance & Treasury',
    iconName: 'Receipt',
    featureId: 'advance',
    items: [
      { id: 'canManageAdvances', label: 'Advance Management', description: 'Request, disburse and settle staff advances from purchase or payroll' },
      { id: 'canManageCheques', label: 'Cheque Registry', description: 'Issue and track bank cheque instruments' },
      { id: 'canManageBudgets', label: 'Budget Allocations', description: 'Monitor fiscal heads and spend caps' },
      { id: 'canManageGrants', label: 'Grant Portfolio', description: 'Manage institutional grants and endowments' },
      { id: 'canManageBankDetails', label: 'Bank Account Registry', description: 'Maintain institutional bank records' },
      { id: 'canManageBRS', label: 'BRS & Bank Reconciliation', description: 'Reconcile passbooks with cash books' },
      { id: 'canManageParties', label: 'Beneficiary & Parties', description: 'Manage vendor and beneficiary master records' },
    ],
  },
  {
    id: 'fees',
    label: 'Student Fee Bureau & Recovery',
    iconName: 'Receipt',
    featureId: 'fee',
    items: [
      { id: 'canManageFees', label: 'Fee Collection & Counter Desk', description: 'Access student fee ledgers, collect payments, and generate digital receipts' },
      { id: 'canConfigureFeeStructures', label: 'Fee Structures & Waivers', description: 'Define class fee slabs, student category concessions, and discount policies' },
    ],
  },
  {
    id: 'bills',
    label: 'Procurement (PO) & Bills',
    iconName: 'ShieldCheck',
    featureId: 'procurement',
    items: [
      { id: 'canManageBills', label: 'Direct Expense Booking', description: 'Post daily branch operational expenses' },
      { id: 'canAccessPurchaseWorkflow', label: 'Full Purchase Workflow', description: 'Access end-to-end procurement hub' },
      { id: 'canCreatePurchaseOrders', label: 'Requisition (PO) Creation', description: 'Raise formal purchase orders' },
      { id: 'canApprovePurchaseOrders', label: 'Order Authorization', description: 'Approve vendor quotes and POs' },
      { id: 'canAccessPurchaseCommittee', label: 'Purchase Committee Duty', description: 'Participate in procurement quorum' },
      { id: 'canAccessStoreReceipt', label: 'Storekeeper Receipt', description: 'Acknowledge physical goods arrival' },
      { id: 'canAccessBillReview', label: 'Accountant Bill Review', description: 'Verify vendor tax invoices against PO' },
      { id: 'canRecordPayments', label: 'Payment Disbursement', description: 'Mark procurement bills as disbursed' },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory & Store Ledger',
    iconName: 'Package',
    featureId: 'inventory',
    items: [
      { id: 'canManageStock', label: 'Central Stock Mgmt', description: 'Maintain stock balances and thresholds' },
      { id: 'canManageStore', label: 'Local Warehouse Mgmt', description: 'Manage branch store and stationery items' },
      { id: 'canUpdateStockLevels', label: 'Stock Level Updates', description: 'Adjust physical quantity counts' },
      { id: 'canViewStockLedger', label: 'Ledger Audit Access', description: 'Inspect stock movement histories' },
    ],
  },
  {
    id: 'communications',
    label: 'Dispatch & Receipt Matrix',
    iconName: 'Mail',
    featureId: 'communication',
    items: [
      { id: 'canManageDispatch', label: 'Dispatch Register', description: 'Log outbound letters and parcels' },
      { id: 'canManageReceipt', label: 'Receipt Matrix', description: 'Log inbound dak and official correspondence' },
      { id: 'canSyncGmail', label: 'Gmail Sync Control', description: 'Ingest correspondence from institutional mailbox' },
    ],
  },
  {
    id: 'hr',
    label: 'Human Resources & Staff Data',
    iconName: 'Users',
    featureId: 'staff_dossiers',
    items: [
      { id: 'canManageStaffProfiles', label: 'Staff Profile Mgmt', description: 'Manage staff credentials and records' },
      { id: 'canRequestStaffProfileUpdates', label: 'Staff Dossier Self-Service', description: 'Allow the linked staff account to view and submit non-salary dossier updates for HR and branch approval' },
      { id: 'canVerifyStaffDocuments', label: 'Staff Document Verification', description: 'Audit, verify, approve, and reject staff academic DMCs, joining reports, and credential dossiers' },
      { id: 'canVerifyStaffData', label: 'HR Profile Update Verification', description: 'Verify staff-submitted non-salary profile changes and forward them to the branch manager' },
    ],
  },
  {
    id: 'fleet',
    label: 'Fleet & Vehicle Transport',
    iconName: 'Truck',
    featureId: 'fleet',
    items: [
      { id: 'canManageFleet', label: 'Fleet & Vehicle Registry', description: 'Manage institutional buses, vans, drivers, routes, and vehicle service logs' },
    ],
  },
  {
    id: 'surveys',
    label: 'Surveys & Compliance Forms',
    iconName: 'ClipboardList',
    featureId: 'surveys',
    items: [
      { id: 'canManageSurveys', label: 'Surveys & Feedback Forms', description: 'Create and respond to institutional branch and staff surveys' },
    ],
  },
  {
    id: 'workflows',
    label: 'Approval Workflows & Multilevel Rules',
    iconName: 'GitPullRequest',
    featureId: 'workflows',
    items: [
      { id: 'canAccessWorkflows', label: 'Multilevel Approval Workflows', description: 'Review and approve multi-tier institutional purchase and administrative workflows' },
    ],
  },
  {
    id: 'academics',
    label: 'Timetable, Diary & Academic Services',
    iconName: 'CalendarDays',
    featureId: 'timetable',
    items: [
      { id: 'canManageTimetable', label: 'Timetable & Class Schedules', description: 'Configure master class schedules, teacher substitution, room allocations and lecture tracking' },
      { id: 'canManageDigitalDiary', label: 'Digital Diary & Homework', description: 'Record daily classroom homework, syllabus logs and student study tasks' },
      { id: 'canManageStudentAttendance', label: 'Student Attendance Management', description: 'Mark daily student attendance, manage attendance records, and export attendance reports' },
      { id: 'canIssueIdCards', label: 'ID Card Studio & Passes', description: 'Design, generate and print institutional student & staff ID cards' },
      { id: 'canIssueBusPasses', label: 'Bus Pass Generator', description: 'Issue, renew and print student & faculty transport bus passes' },
      { id: 'canIssueCertificates', label: 'Institutional Certificates', description: 'Generate official Bonafide, Character, Transfer (TC) and Service certificates' },
    ],
  },
  {
    id: 'reception',
    label: 'Reception & Front Desk',
    iconName: 'Building2',
    featureId: 'reception',
    items: [
      { id: 'canManageEnquiries', label: 'Admission Enquiries', description: 'Record student admission inquiries and track lead conversions' },
      { id: 'canManageVisitors', label: 'Visitor Register', description: 'Log campus visitors, issue passes, and record check-in/out times' },
      { id: 'canIssueGatePasses', label: 'Gate Pass Management', description: 'Issue student, staff, and visitor authorized exit gate passes' },
      { id: 'canManageCallLogs', label: 'Call Log & Postal Mail', description: 'Track official phone calls and inbound/outbound postal records' },
      { id: 'canManageComplaints', label: 'Front-Desk Complaints', description: 'Record visitor grievances and manage resolution' },
    ],
  },
  {
    id: 'library',
    label: 'Library & Book Circulation',
    iconName: 'BookOpen',
    featureId: 'library',
    items: [
      { id: 'canManageLibraryCatalogue', label: 'Book Catalogue & Stock', description: 'Add and catalog library books, accession numbers, and categories' },
      { id: 'canIssueReturnBooks', label: 'Book Issue & Return', description: 'Issue books, process returns, calculate overdue fines, and track loans' },
    ],
  },
  {
    id: 'messaging',
    label: 'SMS, Email & Broadcast Automation',
    iconName: 'Send',
    featureId: 'messaging',
    items: [
      { id: 'canSendBroadcastMessages', label: 'Compose & Send Broadcasts', description: 'Send SMS, email, and WhatsApp messages to students, staff, and parents' },
      { id: 'canManageTemplates', label: 'Message Templates', description: 'Create and edit SMS, email, and notification templates' },
      { id: 'canViewMessageLogs', label: 'Delivery Logs & Queue', description: 'Inspect dispatched message statuses, retry failed items, and check provider balances' },
    ],
  },
];

export interface PredefinedPreset {
  id: string;
  name: string;
  tagline: string;
  description: string;
  badgeColor: string;
  iconName: string;
  duties: Record<string, boolean>;
}

export const PREDEFINED_PERMISSION_PRESETS: PredefinedPreset[] = [
  {
    id: 'payroll_hr',
    name: 'Payroll, HR & Treasury Officer',
    tagline: 'Salary, HR & Financial Treasury Specialist',
    description: 'Unified operational clearance for employee payroll, biometric logs, leave workflows, staff document audits, advances, cheques, budgets, grants, and treasury registries.',
    badgeColor: 'bg-emerald-600 text-white border-emerald-600',
    iconName: 'Wallet',
    duties: {
      canAccessDashboard: true,
      canAccessReports: true,
      canAccessHelp: true,
      canAccessSettings: true,
      canManageNotifications: true,
      canManageSalary: true,
      canManageSalaryConfig: true,
      canManageShifts: true,
      canManageEmployeeGroups: true,
      canManageEmployees: true,
      canApplyBulkSettings: true,
      canManageAttendance: true,
      canProcessSalary: true,
      canCalculateArrears: true,
      canManageSalaryDrafts: true,
      canManageSalaryApprovals: true,
      canAccessSalaryReports: true,
      canManageStaffProfiles: true,
      canVerifyStaffDocuments: true,
      canApproveLeaves: true,
      canViewLeaveHistory: true,
      // Financial Treasury Clearance
      canManageAdvances: true,
      canManageCheques: true,
      canManageBudgets: true,
      canManageGrants: true,
      canManageBankDetails: true,
      canManageBRS: true,
      canManageParties: true,
      canManageBills: true,
      canRecordPayments: true,
      canAccessBillReview: true,
      canAccessPurchaseWorkflow: false,
      canManageFees: true,
      canConfigureFeeStructures: true,
    },
  },
  {
    id: 'fee_cashier',
    name: 'Fee Collection & Accounts Cashier',
    tagline: 'Student Fee Terminal & Concessions Specialist',
    description: 'Handles student fee collection desk, online payment reconciliation, concession rules, waiver applications, and student ledger verification.',
    badgeColor: 'bg-orange-600 text-white border-orange-600',
    iconName: 'Receipt',
    duties: {
      canAccessDashboard: true,
      canAccessReports: true,
      canAccessHelp: true,
      canAccessSettings: true,
      canManageNotifications: true,
      canManageFees: true,
      canConfigureFeeStructures: true,
      canManageSalary: false,
      canManageAdvances: false,
    },
  },
  {
    id: 'procurement_store',
    name: 'Procurement & Storekeeper',
    tagline: 'Purchase Orders & Inventory Control',
    description: 'Manages physical warehouse stock, stationery, store ledgers, requisition POs, and goods delivery receipts.',
    badgeColor: 'bg-amber-600 text-white border-amber-600',
    iconName: 'Package',
    duties: {
      canAccessDashboard: true,
      canAccessHelp: true,
      canAccessSettings: true,
      canManageNotifications: true,
      canAccessPurchaseWorkflow: true,
      canCreatePurchaseOrders: true,
      canAccessPurchaseCommittee: true,
      canAccessStoreReceipt: true,
      canManageStock: true,
      canManageStore: true,
      canUpdateStockLevels: true,
      canViewStockLedger: true,
      canManageReceipt: true,
      canManageDispatch: false,
      canManageSalary: false,
      canManageAdvances: false,
    },
  },
  {
    id: 'auditor_compliance',
    name: 'Auditor & Compliance Inspector',
    tagline: 'Read-only Oversight & Report Verification',
    description: 'Full visibility into financial journals, salary archives, stock ledgers, BRS, and comprehensive audit reports without write privileges.',
    badgeColor: 'bg-purple-600 text-white border-purple-600',
    iconName: 'Scale',
    duties: {
      canAccessDashboard: true,
      canAccessReports: false,
      canAccessHelp: true,
      canAccessSettings: true,
      canManageNotifications: true,
      // Auditor portal must not inherit read/audit access to operational slides.
      canAccessSalaryReports: false,
      canViewStockLedger: false,
      canManageBRS: false,
      canManageCheques: false,
      canAccessBillReview: false,
      canViewLeaveHistory: false,
      canManageSalary: false,
      canManageSalaryConfig: false,
      canManageSalaryApprovals: false,
      canProcessSalary: false,
      canManageAdvances: false,
      canManageBills: false,
      canAccessPurchaseWorkflow: false,
      canApprovePurchaseOrders: false,
      canCreatePurchaseOrders: false,
    },
  },
  {
    id: 'general_staff',
    name: 'General Staff Member',
    tagline: 'Basic Operations & Personal Desk',
    description: 'Standard access for personal leave applications, viewing profile notices, and submitting basic operational expense memos.',
    badgeColor: 'bg-slate-600 text-white border-slate-600',
    iconName: 'Users',
    duties: {
      canAccessDashboard: true,
      canAccessHelp: true,
      canAccessSettings: true,
      canManageNotifications: true,
      canViewLeaveHistory: true,
      canManageBills: false,
      canManageSalary: false,
      canManageAdvances: false,
      canManageStock: false,
    },
  },
  {
    id: 'payroll_manager',
    name: 'Payroll Manager',
    tagline: 'Branch Salary & Payroll Operations',
    description: 'Custom preset for managing branch-level salary computing, arrears, and employee group configurations.',
    badgeColor: 'bg-indigo-600 text-white border-indigo-600',
    iconName: 'Wallet',
    duties: {
      canAccessDashboard: true,
      canAccessReports: true,
      canAccessHelp: true,
      canAccessSettings: true,
      canManageNotifications: true,
      canManageSalary: true,
      canManageSalaryConfig: true,
      canManageShifts: true,
      canManageEmployeeGroups: true,
      canManageEmployees: true,
      canApplyBulkSettings: true,
      canManageAttendance: true,
      canProcessSalary: true,
      canCalculateArrears: true,
      canManageSalaryDrafts: true,
      canManageSalaryApprovals: true,
      canAccessSalaryReports: true,
    },
  },
  {
    id: 'teaching_faculty',
    name: 'Teaching Faculty & Academic Staff',
    tagline: 'Class Timetable, Diary & Academic Services',
    description: 'Assigned to teaching personnel for timetable viewing, lecture substitution, daily digital diary homework logging, and student academic services.',
    badgeColor: 'bg-sky-600 text-white border-sky-600',
    iconName: 'GraduationCap',
    duties: {
      canAccessDashboard: true,
      canAccessHelp: true,
      canAccessSettings: true,
      canManageNotifications: true,
      canViewLeaveHistory: true,
      canManageTimetable: true,
      canManageDigitalDiary: true,
      canManageStudentAttendance: true,
      canIssueIdCards: false,
      canIssueBusPasses: false,
      canIssueCertificates: false,
      canManageSalary: false,
      canManageAdvances: false,
      canManageBills: false,
      canManageStock: false,
    },
  },
];

export function getPresetById(id: string): PredefinedPreset | undefined {
  return PREDEFINED_PERMISSION_PRESETS.find((p) => p.id === id);
}

export function detectMatchingPreset(duties?: Record<string, boolean>): PredefinedPreset | null {
  if (!duties) return null;
  
  for (const preset of PREDEFINED_PERMISSION_PRESETS) {
    let match = true;
    for (const [key, value] of Object.entries(preset.duties)) {
      if (value && duties[key] !== true) {
        match = false;
        break;
      }
    }
    if (match) return preset;
  }
  return null;
}

export function getDutySummary(duties?: Record<string, boolean>) {
  if (!duties) {
    return { activeCount: 0, totalCount: 0, categories: [] };
  }

  let activeCount = 0;
  let totalCount = 0;

  const categories = DUTY_CATEGORIES.map((cat) => {
    const catTotal = cat.items.length;
    const catActive = cat.items.filter((item) => duties[item.id] === true).length;
    activeCount += catActive;
    totalCount += catTotal;
    return {
      id: cat.id,
      label: cat.label,
      active: catActive,
      total: catTotal,
      isFullyAuthorized: catActive === catTotal && catTotal > 0,
      isPartiallyAuthorized: catActive > 0 && catActive < catTotal,
    };
  });

  return { activeCount, totalCount, categories };
}

export function hasPermission(duty: string, role?: string, assignedDuties?: Record<string, boolean>): boolean {
  const cleanRole = String(role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

  // Strict administrative approvals that Branch and standard users NEVER have.
  // A Branch prepares and submits data; only Admin/Auditor/Executive approves!
  const adminOnlyApprovalDuties = [
    'canManageSalaryApprovals',
    'canApprovePurchaseOrders',
  ];

  // Developer / Super Admin: Root settings, role matrix, workflow configuration,
  // security logs and permission assignment. No automatic operational approval authority.
  const isSuperAdminRole = cleanRole === 'superadmin' || cleanRole === 'super_admin';
  if (isSuperAdminRole && adminOnlyApprovalDuties.includes(duty)) {
    return false;
  }

  // 1. Explicit assignedDuties takes absolute precedence over role defaults
  if (assignedDuties && Object.prototype.hasOwnProperty.call(assignedDuties, duty)) {
    // If explicitly disabled in assignedDuties, always deny
    if (assignedDuties[duty] === false) return false;

    // If explicitly enabled: verify non-admin roles cannot grant themselves admin-only approvals
    if (assignedDuties[duty] === true) {
      if (adminOnlyApprovalDuties.includes(duty)) {
        const canHoldAdminApproval = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'].includes(cleanRole);
        return canHoldAdminApproval;
      }
      return true;
    }
  }

  // Super admin / developer has system-level governance access
  if (isSuperAdminRole) {
    return true;
  }

  // Central Admin & Internal Auditor have operational access across desks
  if (cleanRole === 'admin' || cleanRole === 'auditor') {
    return true;
  }

  // Executive role (Secretary Education / Directorate) has cross-branch oversight and designated approvals
  if (cleanRole === 'executive' || cleanRole === 'secretary_education') {
    const executiveDisallowed = [
      'canManageSuperAdmin',
      'canManageSecurityPolicies',
      'canDeleteDatabase',
      'canConfigureRootSecurity',
      'canRevokeSuperAdminKeys',
    ];
    if (executiveDisallowed.includes(duty)) return false;
    return true;
  }

  if (cleanRole === 'assistant_director') {
    if (adminOnlyApprovalDuties.includes(duty)) return true;
    return true;
  }

  // Principal: Branch-level review, approval and onward routing. No central admin-only approvals.
  if (cleanRole === 'principal') {
    if (adminOnlyApprovalDuties.includes(duty)) return false;
    return true;
  }

  // Head Office: Institution-level records and explicitly assigned actions.
  if (cleanRole === 'head_office') {
    if (adminOnlyApprovalDuties.includes(duty)) return false;
    const headOfficeDuties = [
      'canManageDispatch',
      'canManageReceipt',
      'canSyncGmail',
      'canAccessReports',
      'canAccessHelp',
      'canAccessDashboard',
      'canManageNotifications',
    ];
    return headOfficeDuties.includes(duty);
  }

  // Branch managers have operational access to local branch desks, but NEVER admin-only approvals
  if (cleanRole === 'branch' || cleanRole === 'branch_manager' || cleanRole === 'branch_head') {
    if (adminOnlyApprovalDuties.includes(duty)) {
      return false;
    }
    return true;
  }

  // HR / Payroll Officer roles
  if (cleanRole === 'hr' || cleanRole === 'payroll_officer') {
    const hrDuties = [
      'canManageSalary',
      'canManageSalaryConfig',
      'canManageEmployees',
      'canManageAttendance',
      'canProcessSalary',
      'canCalculateArrears',
      'canManageSalaryDrafts',
      'canAccessSalaryReports',
      'canApproveLeaves',
      'canViewLeaveHistory',
      'canManageStaffProfiles',
      'canVerifyStaffDocuments',
      'canVerifyStaffData',
    ];
    if (hrDuties.includes(duty)) return true;
  }

  // Core self-service duties available to all authenticated employees
  const selfServiceDuties = [
    'canAccessSettings',
    'canAccessHelp',
    'canAccessDashboard',
    'canManageNotifications',
    'canViewLeaveHistory',
    'canRequestStaffProfileUpdates',
  ];
  if (selfServiceDuties.includes(duty)) return true;

  // Academic services (Timetable, Digital Diary, ID Cards, Bus Passes, Certificates)
  const academicDuties = [
    'canManageTimetable',
    'canManageDigitalDiary',
    'canIssueIdCards',
    'canIssueBusPasses',
    'canIssueCertificates',
  ];
  if (academicDuties.includes(duty)) {
    if (isTeachingStaff(role)) return true;
    return false;
  }

  // Default-deny behavior
  return false;
}

/**
 * Maps each individual operational duty to its corresponding sidebar slide featureId.
 */
export const DUTY_TO_FEATURE_MAP: Record<string, string> = {
  // Salary
  canManageSalary: 'salary',
  canManageSalaryConfig: 'salary',
  canManageShifts: 'salary',
  canManageEmployeeGroups: 'salary',
  canManageEmployees: 'salary',
  canApplyBulkSettings: 'salary',
  canManageAttendance: 'salary',
  canProcessSalary: 'salary',
  canCalculateArrears: 'salary',
  canManageSalaryDrafts: 'salary',
  canManageSalaryApprovals: 'salary',
  canAccessSalaryReports: 'salary',

  // Leaves
  canApproveLeaves: 'leave',
  canViewLeaveHistory: 'leave',

  // Advances & Finance
  canManageAdvances: 'advance',
  canManageCheques: 'advance',
  canManageBudgets: 'budgets',
  canManageGrants: 'grant',
  canManageBankDetails: 'accounts',
  canManageBRS: 'advance',
  canManageParties: 'advance',

  // Fees
  canManageFees: 'fee',
  canConfigureFeeStructures: 'fee',

  // Procurement & Bills
  canManageBills: 'procurement',
  canAccessPurchaseWorkflow: 'procurement',
  canCreatePurchaseOrders: 'procurement',
  canApprovePurchaseOrders: 'procurement',
  canAccessPurchaseCommittee: 'procurement',
  canAccessStoreReceipt: 'procurement',
  canAccessBillReview: 'procurement',
  canRecordPayments: 'procurement',

  // Inventory
  canManageStock: 'inventory',
  canManageStore: 'inventory',
  canUpdateStockLevels: 'inventory',
  canViewStockLedger: 'inventory',

  // Communications / Dak
  canManageDispatch: 'communication',
  canManageReceipt: 'communication',
  canSyncGmail: 'communication',

  // HR & Staff Dossiers
  canManageStaffProfiles: 'staff_dossiers',
  canRequestStaffProfileUpdates: 'staff_dossiers',
  canVerifyStaffDocuments: 'staff_dossiers',
  canVerifyStaffData: 'staff_dossiers',

  // Core & Reports / Settings
  canAccessReports: 'report',
  canAccessSettings: 'configuration',

  // Fleet, Surveys & Workflows
  canManageFleet: 'fleet',
  canManageSurveys: 'surveys',
  canAccessWorkflows: 'workflows',

  // Internal Audit & Pending Salaries Slides
  canAccessInternalAudit: 'internal_audit',
  canManagePendingSalaries: 'pending_salary',

  // Academics & School Services
  canManageTimetable: 'timetable',
  canManageDigitalDiary: 'digital_diary',
  canManageStudentAttendance: 'student_attendance',
  canIssueIdCards: 'id_cards',
  canIssueBusPasses: 'bus_pass',
  canIssueCertificates: 'certificates',

  // Reception & Front Desk
  canManageEnquiries: 'reception',
  canManageVisitors: 'reception',
  canIssueGatePasses: 'reception',
  canManageCallLogs: 'reception',
  canManageComplaints: 'reception',

  // Library & Circulation
  canManageLibraryCatalogue: 'library',
  canIssueReturnBooks: 'library',

  // SMS, Email & Messaging
  canSendBroadcastMessages: 'messaging',
  canManageTemplates: 'messaging',
  canViewMessageLogs: 'messaging',
};

/**
 * Returns the slide featureId associated with a specific operational duty.
 */
export function getFeatureIdForDuty(duty: string): string | undefined {
  return DUTY_TO_FEATURE_MAP[duty];
}

/**
 * Derives the active slide feature map from a set of duties.
 * For every featureId, returns true if at least one duty mapped to it is enabled.
 */
export function deriveSlideBatchFromDuties(duties: Record<string, boolean>): Record<string, boolean> {
  const result: Record<string, boolean> = {};

  // Check DUTY_CATEGORIES
  DUTY_CATEGORIES.forEach((cat) => {
    if (cat.featureId) {
      result[cat.featureId] = cat.items.some((it) => duties[it.id] === true);
    }
  });

  // Check individual duties in DUTY_TO_FEATURE_MAP
  Object.entries(DUTY_TO_FEATURE_MAP).forEach(([dutyId, featureId]) => {
    if (duties[dutyId] === true) {
      result[featureId] = true;
    } else if (result[featureId] === undefined) {
      result[featureId] = false;
    }
  });

  return result;
}

/**
 * Returns the corresponding slide featureId for a given duty category, if one is mapped.
 */
export function getCategoryFeatureId(categoryId: string): string | undefined {
  const cat = DUTY_CATEGORIES.find((c) => c.id === categoryId);
  return cat?.featureId;
}

/**
 * Determines whether any duty under a category is authorized for the given assigned duties.
 */
export function isCategoryAuthorized(categoryId: string, assignedDuties?: Record<string, boolean>): boolean {
  if (!assignedDuties) return false;
  const cat = DUTY_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) return false;
  return cat.items.some((item) => assignedDuties[item.id] === true);
}

/**
 * Checks whether a feature/slide is authorized based on role or any assigned duty mapped to it.
 */
export function isFeatureAuthorized(
  featureId: string,
  role?: string,
  assignedDuties?: Record<string, boolean>
): boolean {
  const cleanRole = String(role || '').trim().toLowerCase().replace(/[\s-]+/g, '_');

  // Check if assignedDuties has explicitly overridden duties for this feature
  if (assignedDuties && Object.keys(assignedDuties).length > 0) {
    const featureDuties: string[] = [];
    const cat = DUTY_CATEGORIES.find((c) => c.featureId === featureId);
    if (cat) {
      cat.items.forEach((it) => featureDuties.push(it.id));
    }
    Object.entries(DUTY_TO_FEATURE_MAP).forEach(([dutyId, mappedFeature]) => {
      if (mappedFeature === featureId && !featureDuties.includes(dutyId)) {
        featureDuties.push(dutyId);
      }
    });

    const definedDuties = featureDuties.filter((d) => Object.prototype.hasOwnProperty.call(assignedDuties, d));
    if (definedDuties.length > 0) {
      const anyTrue = definedDuties.some((d) => assignedDuties[d] === true);
      // If duties are explicitly defined for this feature and ALL are false, explicit revocation takes precedence!
      if (!anyTrue) return false;
      // If at least one duty is explicitly true, grant access
      return true;
    }
  }

  // Superadmin has governance features
  if (cleanRole === 'superadmin' || cleanRole === 'super_admin') {
    const governanceFeatures = ['user_permissions', 'configuration', 'report', 'surveys', 'knowledge_base'];
    return governanceFeatures.includes(featureId);
  }

  // Central Admins and Auditors have full feature clearance
  if (cleanRole === 'admin' || cleanRole === 'auditor') return true;

  // Executive and Secretariat roles
  if (cleanRole === 'executive' || cleanRole === 'secretary_education' || cleanRole === 'assistant_director') {
    return true;
  }

  // HR and Payroll Officer roles have HR-specific feature clearance
  if (cleanRole === 'hr' || cleanRole === 'payroll_officer') {
    if (['salary', 'leave', 'staff_dossiers', 'report'].includes(featureId)) return true;
  }

  // Principal: Branch review & approvals, but no central workflow configuration
  if (cleanRole === 'principal') {
    if (featureId === 'workflows') return false;
    return true;
  }

  // Head Office: Institution-level correspondence and reports
  if (cleanRole === 'head_office') {
    return ['communication', 'report', 'surveys', 'knowledge_base'].includes(featureId);
  }

  // Branch managers have access to standard branch features
  if (cleanRole === 'branch' || cleanRole === 'branch_manager' || cleanRole === 'branch_head') {
    // Workflows approval is admin-only unless specifically overridden
    if (featureId === 'workflows') return false;
    return true;
  }

  // Audit Hub and Pending Salaries slides: require explicit duty if standard user
  if (featureId === 'internal_audit') {
    return assignedDuties?.canAccessInternalAudit === true;
  }
  if (featureId === 'pending_salary') {
    return assignedDuties?.canManagePendingSalaries === true;
  }

  // Academic modules (timetable, digital diary, academic planner, e-learning, batch modules, id cards, bus pass, certificates)
  const ACADEMIC_FEATURE_IDS = [
    'timetable',
    'digital_diary',
    'academic_planner',
    'e_learning',
    'batch_modules',
    'student_ranking',
    'student_attendance',
    'id_cards',
    'bus_pass',
    'certificates',
  ];
  if (ACADEMIC_FEATURE_IDS.includes(featureId)) {
    if (assignedDuties) {
      if (
        assignedDuties.canManageTimetable ||
        assignedDuties.canManageDigitalDiary ||
        assignedDuties.canManageStudentAttendance ||
        assignedDuties.canManageAcademicPlanner ||
        assignedDuties.canManageELearning ||
        assignedDuties.canIssueIdCards ||
        assignedDuties.canIssueBusPasses ||
        assignedDuties.canIssueCertificates
      ) {
        return true;
      }
    }
    // Only permit if role/designation is a teaching/academic position
    if (isTeachingStaff(role)) {
      return true;
    }
    // Non-teaching staff must NOT have access to academic modules
    return false;
  }

  // Settings and feedback features
  if (featureId === 'feedback') return true;
  if (featureId === 'configuration') {
    return assignedDuties?.canAccessSettings === true;
  }

  return false;
}


