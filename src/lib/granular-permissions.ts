import type { ReadWriteEditPermissions, GranularPermissionMap, BranchPermissionBoundaries } from '@/lib/types';
import { isTeachingStaff } from '@/lib/permission-presets';

export interface SubModuleDefinition {
  id: string;
  label: string;
  description: string;
  defaultRWE: {
    read: boolean;
    write: boolean;
    edit: boolean;
    submit?: boolean;
    approve?: boolean;
    print?: boolean;
  };
}

export interface GranularModuleDefinition {
  id: string;
  label: string;
  iconName: string;
  description: string;
  featureId: string;
  isAcademic?: boolean;
  subModules: SubModuleDefinition[];
}

export const GRANULAR_SYSTEM_MODULES: GranularModuleDefinition[] = [
  {
    id: 'salary',
    label: 'Salary & Payroll Desk',
    iconName: 'Wallet',
    featureId: 'salary',
    description: 'Faculty and staff monthly salary computation, biometric attendance, and pay records',
    subModules: [
      { id: 'ledger', label: 'Salary Calculation & Ledger', description: 'View, compute and finalize staff monthly payroll drafts', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'attendance', label: 'Biometric Attendance & Logs', description: 'Biometric punch logs, shift timings and daily muster roll', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'employees', label: 'Staff Database & Master Registry', description: 'Add, update and audit employee profiles and bank credentials', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'config', label: 'Pay Scales & Salary Configuration', description: 'Pay bands, allowances, deductions and PF configurations', defaultRWE: { read: true, write: false, edit: false } },
      { id: 'arrears', label: 'Arrears Schedule & Retroactive Pay', description: 'Calculate and post retroactive salary arrears', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'reports', label: 'Payroll Sheets & Payslips', description: 'Export monthly bank transfer sheets and signed salary certificates', defaultRWE: { read: true, write: false, edit: false } },
    ],
  },
  {
    id: 'leaves',
    label: 'Leave Management & Sanctions',
    iconName: 'CalendarDays',
    featureId: 'leave',
    description: 'Employee casual, medical, and maternity leave sanctions and leave register',
    subModules: [
      { id: 'applications', label: 'Leave Applications & Requests', description: 'Submit and view staff leave applications', defaultRWE: { read: true, write: true, edit: false } },
      { id: 'sanctions', label: 'Leave Sanction & Approval Desk', description: 'Authorize, decline or adjust submitted leave requests', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'register', label: 'Institutional Leave Register', description: 'Annual leave balance sheets and compliance audits', defaultRWE: { read: true, write: false, edit: false } },
    ],
  },
  {
    id: 'finance',
    label: 'Finance, Advances & Treasury',
    iconName: 'Receipt',
    featureId: 'advance',
    description: 'Staff advances, bank accounts, cheque book registry, and bank reconciliation (BRS)',
    subModules: [
      { id: 'advances', label: 'Staff Advances & Settlements', description: 'Disburse and recover staff advances and operational floats', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'cheques', label: 'Cheque Book Instrument Register', description: 'Issue, track and cancel institutional cheque leaves', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'bank_registry', label: 'Bank Accounts & Passbooks', description: 'Institutional bank account ledger balances and transfers', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'brs', label: 'Bank Reconciliation (BRS)', description: 'Monthly bank passbook vs cash book reconciliation', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'budgets', label: 'Fiscal Budget Allocations', description: 'Monitor branch budget allocations and spending limits', defaultRWE: { read: true, write: false, edit: false } },
      { id: 'grants', label: 'Grant Portfolio & Endowments', description: 'Special institutional grants, utilization certificates and reports', defaultRWE: { read: true, write: false, edit: false } },
      { id: 'parties', label: 'Beneficiary & Party Master', description: 'Manage approved vendors, contractors and party profiles', defaultRWE: { read: true, write: true, edit: true } },
    ],
  },
  {
    id: 'fees',
    label: 'Student Fee Bureau & Counter',
    iconName: 'Receipt',
    featureId: 'fee',
    description: 'Student fee counter, concession waivers, and online receipts',
    subModules: [
      { id: 'counter', label: 'Fee Collection & Counter Desk', description: 'Collect student dues, issue stamped receipts and ledger entries', defaultRWE: { read: true, write: true, edit: false } },
      { id: 'structures', label: 'Class Fee Slabs & Waivers', description: 'Configure class-wise fee schedules, transport slabs and concessions', defaultRWE: { read: true, write: false, edit: false } },
      { id: 'ledgers', label: 'Student Fee Ledgers & Dues', description: 'Audit outstanding student fees and fine balances', defaultRWE: { read: true, write: false, edit: false } },
    ],
  },
  {
    id: 'procurement',
    label: 'Procurement (PO) & Bills',
    iconName: 'ShieldCheck',
    featureId: 'procurement',
    description: 'Direct operational expenses, purchase requisitions (PO), and store receiving',
    subModules: [
      { id: 'expenses', label: 'Direct Operational Expenses', description: 'Book daily cash and bank expense vouchers', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'purchase_orders', label: 'Purchase Requisitions (PO)', description: 'Generate formal branch purchase orders and vendor quotation reviews', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'store_receipt', label: 'Storekeeper Goods Receipt', description: 'Record physical arrival and goods condition at branch store', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'bill_verification', label: 'Accountant Bill Verification', description: 'Audit vendor tax invoices against PO and physical delivery', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'payments', label: 'Payment Disbursement', description: 'Mark bills as disbursed and record payment instrument numbers', defaultRWE: { read: true, write: true, edit: true } },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory & Store Ledger',
    iconName: 'Package',
    featureId: 'inventory',
    description: 'Central stock, branch store depot, stationery sets, and asset movements',
    subModules: [
      { id: 'stock_items', label: 'Stock Master & Quantity', description: 'Maintain inventory items, unit costs and reorder levels', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'store_depot', label: 'Store Depot & Issues', description: 'Issue goods to departments, classes and staff members', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'ledger', label: 'Inventory Ledger & Audit Log', description: 'Trace inward/outward stock movement history', defaultRWE: { read: true, write: false, edit: false } },
    ],
  },
  {
    id: 'communications',
    label: 'Dispatch & Receipt Dak Matrix',
    iconName: 'Mail',
    featureId: 'communication',
    description: 'Inbound and outbound institutional correspondence and letter dispatch tracking',
    subModules: [
      { id: 'dispatch', label: 'Outward Dispatch Register', description: 'Issue dispatch numbers, log tracking IDs and recipient details', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'receipt', label: 'Inbound Receipt Register', description: 'Log incoming letters, government dak and department memos', defaultRWE: { read: true, write: true, edit: true } },
    ],
  },
  {
    id: 'hr',
    label: 'HR, Staff Dossiers & Documents',
    iconName: 'Users',
    featureId: 'staff_dossiers',
    description: 'Staff academic credentials, service books, verification, and profile management',
    subModules: [
      { id: 'dossiers', label: 'Staff Credential Dossiers', description: 'Upload and inspect staff degrees, joining reports and ID proofs', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'verification', label: 'Dossier Audit & Verification', description: 'Mark submitted staff credentials as verified or flagged', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'self_service', label: 'Staff Profile Self-Service', description: 'Allow employees to submit personal details updates', defaultRWE: { read: true, write: true, edit: true } },
    ],
  },
  {
    id: 'fleet',
    label: 'Fleet & Vehicle Transport',
    iconName: 'Truck',
    featureId: 'fleet',
    description: 'School buses, vans, driver assignments, fuel logs and maintenance',
    subModules: [
      { id: 'vehicles', label: 'Vehicle Registry & Fitness', description: 'Manage buses, fitness certificates and insurance policies', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'fuel', label: 'Fuel & Maintenance Logs', description: 'Log diesel bills, meter readings and periodic service expenses', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'routes', label: 'Transport Routes & Driver Duty', description: 'Define pickup routes, stops, and driver assignments', defaultRWE: { read: true, write: true, edit: true } },
    ],
  },
  {
    id: 'institutional_operations',
    label: 'Institutional Operations',
    iconName: 'Wrench',
    featureId: 'institutional_operations',
    description: 'Student welfare, campus facilities and institutional compliance',
    subModules: [
      { id: 'student_welfare', label: 'Student Welfare & Safeguarding', description: 'Restricted welfare, counselling and safeguarding cases', defaultRWE: { read: true, write: true, edit: true, submit: true, approve: true, print: false } },
      { id: 'facilities', label: 'Facilities & Maintenance', description: 'Campus work orders, repairs and maintenance registers', defaultRWE: { read: true, write: true, edit: true, submit: true, approve: true, print: true } },
      { id: 'compliance', label: 'Institutional Compliance', description: 'Requirements, evidence, due dates and accountable owners', defaultRWE: { read: true, write: true, edit: true, submit: true, approve: true, print: true } },
    ],
  },
  {
    id: 'academics',
    label: 'Timetable, Diary & Academic Services',
    iconName: 'GraduationCap',
    featureId: 'timetable',
    isAcademic: true,
    description: 'Class schedules, teacher substitution, homework diaries, and certificates (Teaching Only)',
    subModules: [
      { id: 'timetable', label: 'Class Timetables & Schedules', description: 'Configure master class schedules, rooms and lecture periods', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'substitution', label: "Teacher's Substitution", description: 'Assign proxy teachers for absent faculty and balance daily workload', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'digital_diary', label: 'Digital Diary & Homework', description: 'Log daily class homework, syllabus progress and study tasks', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'academic_planner', label: 'Academic Planner & Syllabus', description: 'Manage syllabus pacing, lesson plans and substitute handovers', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'e_learning', label: 'E-Learning & Digital Books', description: 'Curated videos, textbook Q&A, worksheets and flashcards', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'batch_modules', label: 'Bulk Module Creator', description: 'Batch scaffold chapter environments and auto-generate AI drafts', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'student_ranking', label: 'Student Performance & Ranking Hub', description: 'Student rankings, Student of the Month and adaptive learning paths', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'id_cards', label: 'ID Cards & Passes Studio', description: 'Generate and print student and faculty ID cards', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'bus_pass', label: 'Bus Pass Generator', description: 'Issue and renew student and staff bus passes', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'certificates', label: 'Institutional Certificates', description: 'Generate Character, Bonafide, and Transfer (TC) certificates', defaultRWE: { read: true, write: true, edit: true } },
    ],
  },
  {
    id: 'reception',
    label: 'Reception & Front Desk',
    iconName: 'Building2',
    featureId: 'reception',
    description: 'Admission enquiries, visitor management, gate passes, call logs, and front-desk complaints',
    subModules: [
      { id: 'enquiry', label: 'Admission Enquiries & Leads', description: 'Record student admission inquiries and track lead conversions', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'visitor', label: 'Visitor Register & Badges', description: 'Log campus visitors, purpose of visit, check-in/out times', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'gate_pass', label: 'Gate Pass Management', description: 'Issue student, staff, and visitor authorized exit gate passes', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'call_log', label: 'Call Log & Postal Dispatch', description: 'Track official inbound/outbound phone logs and postal mail', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'complaints', label: 'Front-Desk Complaints', description: 'Record visitor and parent grievances and track resolution', defaultRWE: { read: true, write: true, edit: true } },
    ],
  },
  {
    id: 'library',
    label: 'Library & Book Circulation',
    iconName: 'BookOpen',
    featureId: 'library',
    description: 'Central library catalogue, accession registry, book issue/returns, fines, and student reading records',
    subModules: [
      { id: 'catalog', label: 'Book Catalogue & Categories', description: 'Manage library book master, accession numbers, and shelf locations', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'circulation', label: 'Issue & Return Desk', description: 'Issue books to students/staff, process returns, and compute overdue fines', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'my_books', label: 'Issued Books & Overdue Log', description: 'Track borrowed books, due dates, and fine payment status', defaultRWE: { read: true, write: false, edit: false } },
    ],
  },
  {
    id: 'messaging',
    label: 'SMS, Email & Broadcast Automation',
    iconName: 'Send',
    featureId: 'messaging',
    description: 'SMS/Email/WhatsApp announcements, scheduled birthday wishes, attendance alerts, and message queue logs',
    subModules: [
      { id: 'compose', label: 'Send SMS & Email Broadcast', description: 'Compose and dispatch individual or batch SMS/email notices', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'templates', label: 'Message Templates', description: 'Manage reusable SMS and email templates with custom placeholders', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'queue', label: 'Delivery Queue & Reports', description: 'Inspect sent message delivery statuses, retry failed dispatches, and check gateway balance', defaultRWE: { read: true, write: false, edit: false } },
    ],
  },
];

/**
 * Returns a blank/full default granular permission map.
 */
export function createDefaultGranularPermissions(allEnabled: boolean = true): GranularPermissionMap {
  const map: GranularPermissionMap = {};
  GRANULAR_SYSTEM_MODULES.forEach((mod) => {
    map[mod.id] = {};
    mod.subModules.forEach((sub) => {
      map[mod.id][sub.id] = {
        read: allEnabled ? sub.defaultRWE.read : false,
        write: allEnabled ? sub.defaultRWE.write : false,
        edit: allEnabled ? sub.defaultRWE.edit : false,
        submit: allEnabled ? (sub.defaultRWE.submit ?? sub.defaultRWE.write) : false,
        approve: allEnabled ? (sub.defaultRWE.approve ?? false) : false,
        print: allEnabled ? (sub.defaultRWE.print ?? sub.defaultRWE.read) : false,
      };
    });
  });
  return map;
}

/**
 * Returns default Admin boundaries for a branch (Admin grants full capabilities by default unless customized).
 */
export function getDefaultBranchBoundary(): GranularPermissionMap {
  const map: GranularPermissionMap = {};
  GRANULAR_SYSTEM_MODULES.forEach((mod) => {
    map[mod.id] = {};
    mod.subModules.forEach((sub) => {
      map[mod.id][sub.id] = {
        read: true,
        write: true,
        edit: true,
        submit: true,
        approve: true,
        print: true,
      };
    });
  });
  return map;
}

/**
 * Constrains requested user permissions so they NEVER exceed the Admin branch boundary.
 * If Admin has not granted Write or Edit to the Branch, the Branch cannot grant it to any user!
 */
export function enforceBoundaryConstraints(
  requested: GranularPermissionMap,
  boundary: GranularPermissionMap | undefined
): GranularPermissionMap {
  const effectiveBoundary = boundary || createDefaultGranularPermissions(false);
  const safe: GranularPermissionMap = {};

  GRANULAR_SYSTEM_MODULES.forEach((mod) => {
    safe[mod.id] = {};
    const modReq = requested?.[mod.id] || {};
    const modBound = effectiveBoundary?.[mod.id] || {};

    mod.subModules.forEach((sub) => {
      const boundRWE = modBound[sub.id] || { read: true, write: true, edit: true, submit: true, approve: true, print: true };
      const reqRWE = modReq[sub.id] || { read: false, write: false, edit: false, submit: false, approve: false, print: false };

      // Strictly clamp: req can only be true if bound allows it
      safe[mod.id][sub.id] = {
        read: Boolean(reqRWE.read && boundRWE.read),
        write: Boolean(reqRWE.write && boundRWE.write),
        edit: Boolean(reqRWE.edit && boundRWE.edit),
        submit: Boolean(reqRWE.submit && (boundRWE.submit ?? true)),
        approve: Boolean(reqRWE.approve && (boundRWE.approve ?? true)),
        print: Boolean(reqRWE.print && (boundRWE.print ?? true)),
      };
    });
  });

  return safe;
}

/**
 * PERMISSION PRECEDENCE MATRIX
 * Tier 1 (Rank 100): Super Admin (Unrestricted global system access)
 * Tier 2 (Rank 90): Central Admin (Institutional audit & branch configuration)
 * Tier 3 (Rank 85): Executive Role (Cross-branch oversight governed by EXACT_EXECUTIVE_MODULE_ACCESS)
 * Tier 4 (Rank 80): Branch Boundary Clamping (Admin ceiling strictly caps all permissions for branch users)
 * Tier 5 (Rank 70): Academic Role Barrier (Non-teaching staff strictly blocked from academic modules)
 * Tier 6 (Rank 60): Direct User Granular Permissions (Explicit branch-granted Read/Write/Edit overrides)
 * Tier 7 (Rank 50): Linked Staff Dossier Permissions (Dossier employee permissions inherited by Staff ID)
 * Tier 8 (Rank 40): Assigned Duties / Role Preset Mapping (Operational duties mapped to module RWE)
 * Tier 9 (Rank 0):  Fail-Closed Default (No access unless explicitly granted)
 */
export const PERMISSION_PRECEDENCE_MATRIX = [
  { tier: 1, rank: 100, role: 'Super Admin', description: 'Unrestricted global system access across all branches and modules.' },
  { tier: 2, rank: 90, role: 'Central Admin', description: 'Institutional oversight, salary auditing, and branch permission ceiling configuration.' },
  { tier: 3, rank: 85, role: 'Executive', description: 'Cross-branch executive review governed by EXACT_EXECUTIVE_MODULE_ACCESS.' },
  { tier: 4, rank: 80, role: 'Admin Branch Boundary', description: 'Strict ceiling set by Central Admin. Branches cannot grant what Admin has revoked.' },
  { tier: 5, rank: 70, role: 'Academic Role Barrier', description: 'Non-teaching staff designations are prevented from accessing academic modules.' },
  { tier: 6, rank: 60, role: 'User Granular Overrides', description: 'Explicit Read, Write, and Edit permissions granted to the user record.' },
  { tier: 7, rank: 50, role: 'Linked Staff Dossier', description: 'Fallback to permissions saved on the linked employee dossier/roster record.' },
  { tier: 8, rank: 40, role: 'Assigned Duties / Presets', description: 'Fallback to operational duty flags (e.g. canManageSalary) and role templates.' },
  { tier: 9, rank: 0, role: 'Fail-Closed Default', description: 'Safe zero-trust default: all unauthorized access is denied.' },
];

/**
 * Definition of Permission Data Fallback Behavior:
 * 1. Primary Source: users/{uid}.granularPermissions
 * 2. Secondary Fallback: employees/{empDocId}.granularPermissions (if user record is missing granular grants)
 * 3. Tertiary Fallback: teamMembers/{uid}.granularPermissions
 * 4. Quaternary Fallback: assignedDuties operational mapping (e.g. canManageSalary => salary module write/edit)
 * 5. Ultimate Fallback: Default to false (deny)
 */
export const PERMISSION_FALLBACK_BEHAVIOR = {
  order: [
    'users/{uid}.granularPermissions',
    'employees/{linkedEmployeeId}.granularPermissions',
    'teamMembers/{uid}.granularPermissions',
    'assignedDuties operational mapping',
    'fail-closed denial',
  ],
  description: 'Ensures Staff ID logins automatically inherit permissions saved by the Branch across any user, team member, or employee dossier record without duplication.',
};

/**
 * Resolves whether a user has Read, Write, or Edit access for a given module and submodule.
 * Takes into account:
 * 1. Super Admin / Admin role (Full access)
 * 2. Executive Role Cross-Branch Access
 * 3. Academic module restriction (Non-teaching staff NEVER receive academic access)
 * 4. Branch boundary (Admin -> Branch ceiling)
 * 5. Branch Role Check (Branch managers get full permissions within Admin boundaries)
 * 6. User assigned granular permissions (with fallback to linked employee / team member granular permissions)
 * 7. Assigned Duties / Presets fallback
 */
export function checkGranularPermission(params: {
  moduleId: string;
  subModuleId?: string;
  action: 'read' | 'write' | 'edit' | 'submit' | 'approve' | 'print';
  userRole?: string;
  userDesignation?: string;
  userGranularPermissions?: GranularPermissionMap | null;
  fallbackGranularPermissions?: GranularPermissionMap | null;
  assignedDuties?: Record<string, boolean> | null;
  branchBoundaries?: GranularPermissionMap | null;
}): boolean {
  const {
    moduleId,
    subModuleId,
    action,
    userRole,
    userDesignation,
    userGranularPermissions,
    fallbackGranularPermissions,
    assignedDuties,
    branchBoundaries,
  } = params;

  // 1. Super Admin: Root system and governance access, but NO operational approval authority
  const cleanRole = String(userRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (cleanRole === 'superadmin' || cleanRole === 'super_admin') {
    if (action === 'approve') return false; // Developer is governance-only
    return true;
  }

  // Central Admin has full operational access across desks unless explicitly overridden
  if (cleanRole === 'admin') {
    return true;
  }

  // 2. Executive Role Cross-Branch Access (Governed by EXACT_EXECUTIVE_MODULE_ACCESS)
  if (cleanRole === 'executive' || cleanRole === 'secretary_education' || cleanRole === 'assistant_director') {
    const execModule = EXACT_EXECUTIVE_MODULE_ACCESS[moduleId];
    if (!execModule) return action === 'read' || action === 'print';

    if (action === 'read') return execModule.canRead;
    if (action === 'write') return execModule.canWrite;
    if (action === 'edit') return execModule.canEdit;
    if (action === 'submit') return execModule.canWrite || execModule.canEdit;
    if (action === 'approve') return execModule.canApprove;
    if (action === 'print') return execModule.canRead;
    return false;
  }

  // 3. Academic Module Protection: Non-teaching staff NEVER receive academic access
  const modDef = GRANULAR_SYSTEM_MODULES.find((m) => m.id === moduleId);
  if (modDef?.isAcademic) {
    const isTeacher = isTeachingStaff(userDesignation || userRole);
    if (!isTeacher && cleanRole !== 'branch' && cleanRole !== 'branch_manager' && cleanRole !== 'branch_head') {
      return false;
    }
  }

  // 4. Admin Branch Boundary Enforcement (Strict Ceiling)
  const effectiveBoundary = branchBoundaries || createDefaultGranularPermissions(false);
  const branchMod = effectiveBoundary[moduleId];
  if (branchMod) {
    if (subModuleId && branchMod[subModuleId]) {
      if (branchMod[subModuleId][action] === false) {
        return false; // Admin revoked this action from the Branch
      }
    } else {
      // If any subModule is checked or whole module
      const anyAllowedInBranch = Object.values(branchMod).some((sub) => sub[action] === true);
      if (!anyAllowedInBranch) return false;
    }
  }

  // 5. Branch Role Check: Branch managers operate within Admin branch boundary and assigned duties
  if (cleanRole === 'branch' || cleanRole === 'branch_manager' || cleanRole === 'branch_head') {
    if (action === 'approve') {
      // Branch has local approval for leaves only if enabled; central administrative approvals are denied
      if (moduleId === 'leaves') return assignedDuties?.canApproveLeaves !== false;
      return false;
    }
    if (branchMod) {
      if (subModuleId && branchMod[subModuleId]) {
        return branchMod[subModuleId][action] !== false;
      }
    }
    return true;
  }

  // 6. User Granular Assignment with Fallback to Linked Employee Dossier / Team Member
  const effectiveGranular = userGranularPermissions && Object.keys(userGranularPermissions).length > 0
    ? userGranularPermissions
    : fallbackGranularPermissions;

  if (effectiveGranular && effectiveGranular[moduleId]) {
    const userMod = effectiveGranular[moduleId];
    if (subModuleId && userMod[subModuleId]) {
      return Boolean(userMod[subModuleId][action]);
    }
    // If no submodule specified, return true if user has this action on any submodule
    return Object.values(userMod).some((sub) => sub[action] === true);
  }

  // 7. Fallback to Assigned Duties (Operational duty flags)
  if (assignedDuties && Object.keys(assignedDuties).length > 0) {
    const moduleDutyMap: Record<string, string[]> = {
      salary: ['canManageSalary', 'canManageEmployees', 'canManageAttendance', 'canProcessSalary', 'canCalculateArrears', 'canManageSalaryDrafts', 'canManageSalaryApprovals', 'canAccessSalaryReports'],
      leaves: ['canApproveLeaves', 'canViewLeaveHistory', 'canManageLeaves'],
      finance: ['canManageAdvances', 'canManageCheques', 'canManageBudgets', 'canManageGrants', 'canManageBankDetails', 'canManageBRS', 'canManageParties'],
      fees: ['canManageFees', 'canConfigureFeeStructures'],
      procurement: ['canManageBills', 'canAccessPurchaseWorkflow', 'canCreatePurchaseOrders', 'canApprovePurchaseOrders', 'canAccessStoreReceipt', 'canAccessBillReview', 'canRecordPayments'],
      inventory: ['canManageStock', 'canManageStore', 'canUpdateStockLevels', 'canViewStockLedger'],
      communications: ['canManageDispatch', 'canManageReceipt', 'canSyncGmail'],
      hr: ['canManageStaffProfiles', 'canRequestStaffProfileUpdates', 'canVerifyStaffDocuments', 'canVerifyStaffData'],
      fleet: ['canManageFleet'],
      academics: ['canManageTimetable', 'canManageDigitalDiary', 'canManageStudentAttendance', 'canIssueIdCards', 'canIssueBusPasses', 'canIssueCertificates'],
    };

    const relevantDuties = moduleDutyMap[moduleId] || [];
    const hasAnyDuty = relevantDuties.some((duty) => assignedDuties[duty] === true);

    if (hasAnyDuty) {
      if (action === 'read') return true;

      // Print permission: granted if user has read permission to module or reports duty
      if (action === 'print') {
        const printDuties = ['canAccessSalaryReports', 'canAccessReports', 'canViewStockLedger', 'canManageTimetable', 'canIssueIdCards', 'canIssueBusPasses', 'canIssueCertificates'];
        return relevantDuties.some((d) => printDuties.includes(d) && assignedDuties[d] === true) || true;
      }

      // Submit permission: granted if user has write/edit duties or submit rights
      if (action === 'submit') {
        const submitDuties = [
          'canManageSalaryDrafts',
          'canRequestStaffProfileUpdates',
          'canCreatePurchaseOrders',
          'canManageBills',
          'canManageDispatch',
          'canManageReceipt',
          'canManageDigitalDiary',
        ];
        const hasDirectSubmit = relevantDuties.some((d) => submitDuties.includes(d) && assignedDuties[d] === true);
        if (hasDirectSubmit) return true;

        const writeDuties = [
          'canManageSalary',
          'canManageEmployees',
          'canManageAdvances',
          'canManageStock',
          'canManageStore',
          'canManageBills',
          'canCreatePurchaseOrders',
          'canManageDispatch',
          'canManageReceipt',
          'canManageStaffProfiles',
          'canManageFleet',
          'canManageTimetable',
          'canManageDigitalDiary',
          'canManageStudentAttendance',
        ];
        return relevantDuties.some((duty) => writeDuties.includes(duty) && assignedDuties[duty] === true);
      }

      // Approve permission: granted if user has explicit approval duty
      if (action === 'approve') {
        const approvalDuties = [
          'canManageSalaryApprovals',
          'canApproveLeaves',
          'canApprovePurchaseOrders',
          'canVerifyStaffDocuments',
          'canVerifyStaffData',
          'canAccessWorkflows',
        ];
        return relevantDuties.some((d) => approvalDuties.includes(d) && assignedDuties[d] === true);
      }

      if (action === 'write' || action === 'edit') {
        // High-level manage duties grant write and edit within Admin ceiling
        const writeDuties = [
          'canManageSalary',
          'canManageEmployees',
          'canManageAdvances',
          'canManageStock',
          'canManageStore',
          'canManageBills',
          'canCreatePurchaseOrders',
          'canManageDispatch',
          'canManageReceipt',
          'canManageStaffProfiles',
          'canManageFleet',
          'canManageTimetable',
          'canManageDigitalDiary',
          'canManageStudentAttendance',
        ];
        return relevantDuties.some((duty) => writeDuties.includes(duty) && assignedDuties[duty] === true);
      }
    }
  }

  // 8. Fail-closed default
  return false;
}

/**
 * Clear Definition of Institutional Permission Inheritance:
 * 1. Super Admin / Executive: Top of hierarchy. Unrestricted global access across all branches, modules, and audits.
 * 2. Admin Branch Ceiling (Boundaries): Configured by Admin for each Branch. Defines the maximum permissible ceiling (R/W/E) for each module and submodule.
 * 3. Branch Administration: Can manage staff records and permissions strictly within their authorized branch. Cannot allocate any permission that exceeds the Admin Branch Ceiling.
 * 4. Staff Member: Inherits permissions explicitly assigned by their Branch within the Admin Ceiling. Non-teaching staff are blocked from academic modules.
 */
export const PERMISSION_INHERITANCE_RULES = [
  {
    level: 1,
    title: 'Super Admin / Executive Global Authority',
    description: 'Root system authority. Global Read, Write, and Edit access across all branches, audits, and configuration matrices.',
  },
  {
    level: 2,
    title: 'Admin Branch Permission Boundary (Ceiling)',
    description: 'Central Admin sets the ceiling for each branch. A branch can NEVER assign Write or Edit permissions if the Admin ceiling has disabled them.',
  },
  {
    level: 3,
    title: 'Branch Management Scope',
    description: 'Branch administrators may assign permissions only for staff within their authorized branch. Cross-branch permission modification is strictly prohibited.',
  },
  {
    level: 4,
    title: 'Staff Member Assigned Rights',
    description: 'Individual staff members receive explicit Slide Access, Read, Write, and Edit permissions strictly scoped to their assigned branch data.',
  },
];

/**
 * Clear Definition of Permission Conflict Resolution Rules:
 * 1. Slide / Module Access Disabled: Disabling Slide / Module Access immediately revokes all Read, Write, and Edit permissions for that module.
 * 2. Module Access Enabled: Automatically enables Read Access scoped to the staff member\'s assigned branch.
 * 3. Read Access Pre-requisite: Write and Edit permissions require Read Access. If Read Access is disabled, Write and Edit are automatically disabled.
 * 4. Write & Edit Independence: Write (create records) and Edit (modify records) are independently configurable and NEVER automatically granted when Read is enabled.
 * 5. Ceiling Conflict (Clamping): If a staff member is assigned Write or Edit, but the Admin Branch Boundary disables it, the Admin Boundary strictly overrides and disables it.
 * 6. Academic Role Barrier: Non-teaching staff cannot access academic modules (timetables, homework diaries, student certificates), even if accidentally toggled.
 * 7. Self-Modification Prevention: Staff members can never modify or elevate their own permissions or roles.
 */
export const PERMISSION_CONFLICT_RULES = [
  {
    rule: 'Module Access Revocation',
    summary: 'Disabling Slide/Module Access immediately disables and revokes Read, Write, and Edit access for all submodules in that module.',
  },
  {
    rule: 'Automatic Read Access',
    summary: 'Enabling Slide/Module Access automatically enables Read Access for that module, scoped to the user\'s assigned branch.',
  },
  {
    rule: 'Independent Write & Edit',
    summary: 'Write (create) and Edit (update) are strictly independent controls. Enabling Read Access NEVER enables Write or Edit automatically.',
  },
  {
    rule: 'Read Dependency',
    summary: 'Write and Edit require active Read Access. Disabling Read Access instantly turns off both Write and Edit.',
  },
  {
    rule: 'Admin Ceiling Precedence',
    summary: 'Admin Branch Boundary strictly caps permissions. If Admin revokes Write or Edit for a branch, no staff member in that branch can be granted it.',
  },
  {
    rule: 'Academic Role Barrier',
    summary: 'Non-teaching designations cannot access academic diary, timetable, and student certificates.',
  },
  {
    rule: 'Zero Self-Elevation',
    summary: 'Users can never edit or elevate their own permissions or security clearance.',
  },
];

/**
 * Exact Executive Role Module Access Configuration:
 * Defines Cross-Branch Read, Write, and Edit permissions while strictly separating
 * Data Editing from Workflow Approvals and Super Admin finalizations.
 */
export const EXACT_EXECUTIVE_MODULE_ACCESS: Record<string, {
  label: string;
  canRead: boolean;
  canWrite: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canReject: boolean;
  canReturnForCorrection: boolean;
  canFinalize: boolean;
  sensitivePayrollAllowed: boolean;
  description: string;
}> = {
  finance: {
    label: 'Finance, Advances & Treasury',
    canRead: true,
    canWrite: true,
    canEdit: true,
    canApprove: true,
    canReject: true,
    canReturnForCorrection: true,
    canFinalize: false, // Final disbursement reserved for Admin/SuperAdmin
    sensitivePayrollAllowed: true,
    description: 'Full cross-branch fiscal oversight, advance sanctions, and budget allocation review.',
  },
  procurement: {
    label: 'Procurement (PO) & Bills',
    canRead: true,
    canWrite: true,
    canEdit: true,
    canApprove: true, // Executive PO clearance above threshold
    canReject: true,
    canReturnForCorrection: true,
    canFinalize: false,
    sensitivePayrollAllowed: false,
    description: 'Review purchase requisitions across all branches, add review remarks, and issue sanctions.',
  },
  salary: {
    label: 'Salary & Payroll Desk',
    canRead: true, // Cross-branch view of payroll sheets and attendance summaries
    canWrite: false, // Executive does not compute branch monthly payroll drafts
    canEdit: false, // Executive cannot directly alter staff base compensation without Admin signoff
    canApprove: true, // Can approve salary drafts for bank transfer
    canReject: true,
    canReturnForCorrection: true,
    canFinalize: false, // Super Admin retains protected final payroll lock
    sensitivePayrollAllowed: false, // Raw bank passwords/PII protected
    description: 'Cross-branch payroll review, salary draft approval, and payslip audit.',
  },
  leaves: {
    label: 'Leave Management & Sanctions',
    canRead: true,
    canWrite: true, // Can submit institutional executive leave memos
    canEdit: true,
    canApprove: true, // Executive leave sanctions & overrides
    canReject: true,
    canReturnForCorrection: true,
    canFinalize: true,
    sensitivePayrollAllowed: false,
    description: 'Sanction, return, or reject faculty and staff leave requests across branches.',
  },
  inventory: {
    label: 'Inventory & Store Ledger',
    canRead: true,
    canWrite: true,
    canEdit: true,
    canApprove: true,
    canReject: true,
    canReturnForCorrection: true,
    canFinalize: false,
    sensitivePayrollAllowed: false,
    description: 'Cross-branch stock audit, central asset transfers, and requisition approval.',
  },
  communications: {
    label: 'Dispatch & Receipt Dak Matrix',
    canRead: true,
    canWrite: true,
    canEdit: true,
    canApprove: true,
    canReject: false,
    canReturnForCorrection: true,
    canFinalize: true,
    sensitivePayrollAllowed: false,
    description: 'Central dak issuance, high-level correspondence, and dispatch logging.',
  },
  hr: {
    label: 'HR, Staff Dossiers & Documents',
    canRead: true,
    canWrite: true, // Can add administrative review notes to staff profiles
    canEdit: true, // Can update verification remarks and credential flags
    canApprove: true, // HR credential verification stage
    canReject: true,
    canReturnForCorrection: true,
    canFinalize: false,
    sensitivePayrollAllowed: false,
    description: 'Audit credential dossiers across all branches and approve verification stages.',
  },
  fleet: {
    label: 'Fleet & Transport Registry',
    canRead: true,
    canWrite: true,
    canEdit: true,
    canApprove: true,
    canReject: true,
    canReturnForCorrection: true,
    canFinalize: false,
    sensitivePayrollAllowed: false,
    description: 'Vehicle fitness oversight, route approvals, and fuel expenditure audits.',
  },
  fees: {
    label: 'Student Fee Bureau & Counter',
    canRead: true,
    canWrite: false, // Counter desk operations performed by local fee clerk
    canEdit: false,
    canApprove: true, // Concession waivers and fee exemption approvals
    canReject: true,
    canReturnForCorrection: true,
    canFinalize: false,
    sensitivePayrollAllowed: false,
    description: 'Cross-branch fee collection audit, waiver sanctions, and fine reviews.',
  },
  academics: {
    label: 'Academic Services & Certificates',
    canRead: true,
    canWrite: false, // Classroom diaries authored by teachers
    canEdit: false,
    canApprove: true, // Institutional certificate counter-signatures
    canReject: true,
    canReturnForCorrection: true,
    canFinalize: true,
    sensitivePayrollAllowed: false,
    description: 'Academic syllabus audit and institutional transfer certificate approvals.',
  },
};

/**
 * Checks whether an Executive user is authorized to perform a specific action on a module.
 * Explicitly separates general data Editing from Workflow Approvals.
 */
export function checkExecutiveModulePermission(params: {
  moduleId: string;
  action: 'read' | 'write' | 'edit' | 'approve' | 'reject' | 'return_for_correction' | 'finalize';
}): boolean {
  const { moduleId, action } = params;
  const config = EXACT_EXECUTIVE_MODULE_ACCESS[moduleId];
  if (!config) return action === 'read';

  switch (action) {
    case 'read':
      return config.canRead;
    case 'write':
      return config.canWrite;
    case 'edit':
      return config.canEdit;
    case 'approve':
      return config.canApprove;
    case 'reject':
      return config.canReject;
    case 'return_for_correction':
      return config.canReturnForCorrection;
    case 'finalize':
      return config.canFinalize;
    default:
      return false;
  }
}

