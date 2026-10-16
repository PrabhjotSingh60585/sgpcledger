import type { ReadWriteEditPermissions, GranularPermissionMap, BranchPermissionBoundaries } from '@/lib/types';

export interface SubModuleDefinition {
  id: string;
  label: string;
  description: string;
  defaultRWE: ReadWriteEditPermissions;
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
      { id: 'id_cards', label: 'ID Cards & Passes Studio', description: 'Generate and print student and faculty ID cards', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'bus_pass', label: 'Bus Pass Generator', description: 'Issue and renew student and staff bus passes', defaultRWE: { read: true, write: true, edit: true } },
      { id: 'certificates', label: 'Institutional Certificates', description: 'Generate Character, Bonafide, and Transfer (TC) certificates', defaultRWE: { read: true, write: true, edit: true } },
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
  const effectiveBoundary = boundary || getDefaultBranchBoundary();
  const safe: GranularPermissionMap = {};

  GRANULAR_SYSTEM_MODULES.forEach((mod) => {
    safe[mod.id] = {};
    const modReq = requested?.[mod.id] || {};
    const modBound = effectiveBoundary?.[mod.id] || {};

    mod.subModules.forEach((sub) => {
      const boundRWE = modBound[sub.id] || { read: true, write: true, edit: true };
      const reqRWE = modReq[sub.id] || { read: false, write: false, edit: false };

      // Strictly clamp: req can only be true if bound allows it
      safe[mod.id][sub.id] = {
        read: Boolean(reqRWE.read && boundRWE.read),
        write: Boolean(reqRWE.write && boundRWE.write),
        edit: Boolean(reqRWE.edit && boundRWE.edit),
      };
    });
  });

  return safe;
}

/**
 * Resolves whether a user has Read, Write, or Edit access for a given module and submodule.
 * Takes into account:
 * 1. Super Admin / Admin role (Full access)
 * 2. Academic module restriction (Non-teaching staff NEVER receive academic access)
 * 3. Branch boundary (Admin -> Branch)
 * 4. User assigned granular permissions (Branch -> User)
 */
export function checkGranularPermission(params: {
  moduleId: string;
  subModuleId?: string;
  action: 'read' | 'write' | 'edit';
  userRole?: string;
  userDesignation?: string;
  userGranularPermissions?: GranularPermissionMap | null;
  branchBoundaries?: GranularPermissionMap | null;
}): boolean {
  const {
    moduleId,
    subModuleId,
    action,
    userRole,
    userDesignation,
    userGranularPermissions,
    branchBoundaries,
  } = params;

  // 1. Super Admin, Executive, and Central Admin have full system access
  if (
    userRole === 'superadmin' ||
    userRole === 'super-admin' ||
    userRole === 'admin' ||
    userRole === 'executive'
  ) {
    return true;
  }

  // 2. Academic Module Protection: Non-teaching staff NEVER receive academic access
  const modDef = GRANULAR_SYSTEM_MODULES.find((m) => m.id === moduleId);
  if (modDef?.isAcademic) {
    const isTeacher = isTeachingStaff(userDesignation || userRole);
    if (!isTeacher && userRole !== 'branch') {
      return false;
    }
  }

  // 3. Admin Branch Boundary Enforcement
  const effectiveBoundary = branchBoundaries || getDefaultBranchBoundary();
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

  // 4. Branch Role Check: If user is Branch manager, they get the full permissions granted by Admin
  if (userRole === 'branch' || userRole === 'branch_manager') {
    if (!branchMod) return true;
    if (subModuleId && branchMod[subModuleId]) {
      return branchMod[subModuleId][action] !== false;
    }
    return true;
  }

  // 5. Staff User Granular Assignment (Configured by Branch within Admin boundaries)
  if (!userGranularPermissions) {
    // Fallback: If not explicitly configured yet, allow read by default
    return action === 'read';
  }

  const userMod = userGranularPermissions[moduleId];
  if (!userMod) return false;

  if (subModuleId && userMod[subModuleId]) {
    return Boolean(userMod[subModuleId][action]);
  }

  // If no submodule specified, return true if user has this action on any submodule
  return Object.values(userMod).some((sub) => sub[action] === true);
}

function isTeachingStaff(roleOrDesig?: string): boolean {
  if (!roleOrDesig) return false;
  const normalized = roleOrDesig.toLowerCase();
  const TEACHING_KEYWORDS = [
    'teacher', 'teaching', 'faculty', 'lecturer', 'professor', 'instructor',
    'educator', 'academic', 'pgt', 'tgt', 'prt', 'ntt', 'headmaster',
    'headmistress', 'principal', 'vice principal', 'incharge', 'dpe',
    'tabla', 'music', 'vocalist', 'art & craft'
  ];
  return TEACHING_KEYWORDS.some((kw) => normalized.includes(kw));
}
