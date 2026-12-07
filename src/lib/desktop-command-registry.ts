/**
 * SGPC Ledger Desktop 3.2 – Complete Role-Aware Command, KeyGuide & Function-Key Registry
 *
 * Every command carries:
 *  - Unique `code` (used in Gateway 3.0 and quick code entry)
 *  - Exact destination `path` (unique route or route+?tab=... — zero duplicates!)
 *  - Sequential Alt KeyGuide letter (`keyGuideKey`) under its category (`keyGuideLetter`)
 *  - Explicit portal authorization (`allowedPortals` — never exposes unauthorized actions)
 */

import { indexSearchText, searchScore } from './sgpc-search';
import type { PortalId } from './portal-registry';
import { CENTRAL_SLIDE_REGISTRY } from './central-permission-registry';
import { getDesktopEntryRedirect } from './desktop-entry';

export type DesktopCategoryId =
  | 'home'
  | 'finance'
  | 'planning'
  | 'integration'
  | 'fees'
  | 'people'
  | 'resources'
  | 'infrastructure'
  | 'purchase'
  | 'transport'
  | 'students'
  | 'academics'
  | 'examination'
  | 'governance'
  | 'reports'
  | 'system';

export interface DesktopCategoryDef {
  id: DesktopCategoryId;
  label: string;
  punjabiLabel: string;
  altIndex?: number;
  keyGuideLetter: string; // Single uppercase letter for Alt -> Category chord
  allowedPortals?: PortalId[]; // Undefined means non-student authorized operational portals
}

export interface GatewayCommand {
  code: string;
  label: string;
  punjabiLabel?: string;
  module: string;
  category: DesktopCategoryId;
  path: string;
  shortcut?: string;
  altIndex?: number;
  keyGuideKey?: string; // Second letter after category in Alt -> Category -> Module chord
  keywords?: string[];
  allowedPortals?: PortalId[];
  handlerType?: 'navigate' | 'tab' | 'report' | 'register' | 'system';
}

export type FunctionKeyCode =
  | 'F1'
  | 'F2'
  | 'F3'
  | 'F4'
  | 'F5'
  | 'F6'
  | 'F7'
  | 'F8'
  | 'F9'
  | 'F10'
  | 'F11'
  | 'F12'
  | 'Ctrl+S'
  | 'Ctrl+F'
  | 'Ctrl+P'
  | 'Ctrl+E'
  | 'Ctrl+Shift+X'
  | 'Esc';

export interface FunctionKeyAction {
  key: FunctionKeyCode;
  label: string;
  actionId: string;
  eventName: string;
  targetPath?: string;
  description?: string;
  disabled?: boolean;
  disabledReason?: string;
}

const OPERATIONAL_PORTALS: PortalId[] = [
  'branch',
  'principal',
  'auditor',
  'secretary_education',
  'assistant_director',
  'head_office',
  'staff',
];

const ACCOUNTING_PORTALS: PortalId[] = [
  'branch',
  'principal',
  'auditor',
  'secretary_education',
  'assistant_director',
];

export const DESKTOP_CATEGORIES: DesktopCategoryDef[] = [
  { id: 'home', label: 'Home', punjabiLabel: 'ਮੁੱਖ', altIndex: 1, keyGuideLetter: 'H' },
  { id: 'finance', label: 'Finance', punjabiLabel: 'ਵਿੱਤ', altIndex: 2, keyGuideLetter: 'F', allowedPortals: ACCOUNTING_PORTALS },
  { id: 'planning', label: 'Planning', punjabiLabel: 'ਯੋਜਨਾ', altIndex: 3, keyGuideLetter: 'P', allowedPortals: ACCOUNTING_PORTALS },
  { id: 'integration', label: 'Tally & Sync', punjabiLabel: 'ਟੈਲੀ ਸਿੰਕ', altIndex: 4, keyGuideLetter: 'I', allowedPortals: ACCOUNTING_PORTALS },
  { id: 'fees', label: 'Fees', punjabiLabel: 'ਫ਼ੀਸ', altIndex: 5, keyGuideLetter: 'E', allowedPortals: [...ACCOUNTING_PORTALS, 'staff'] },
  { id: 'people', label: 'Salary & HR', punjabiLabel: 'ਤਨਖ਼ਾਹ', altIndex: 6, keyGuideLetter: 'Y', allowedPortals: OPERATIONAL_PORTALS },
  { id: 'resources', label: 'Inventory', punjabiLabel: 'ਭੰਡਾਰ', altIndex: 7, keyGuideLetter: 'N', allowedPortals: [...ACCOUNTING_PORTALS, 'staff'] },
  { id: 'infrastructure', label: 'Infrastructure', punjabiLabel: 'ਬੁਨਿਆਦੀ ਢਾਂਚਾ ਪ੍ਰਬੰਧਨ', keyGuideLetter: 'B', allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office', 'developer'] },
  { id: 'purchase', label: 'Purchase', punjabiLabel: 'ਖ਼ਰੀਦ', keyGuideLetter: 'C', allowedPortals: ACCOUNTING_PORTALS },
  { id: 'transport', label: 'Transport', punjabiLabel: 'ਆਵਾਜਾਈ', altIndex: 8, keyGuideLetter: 'T', allowedPortals: [...ACCOUNTING_PORTALS, 'staff'] },
  { id: 'students', label: 'Students', punjabiLabel: 'ਵਿਦਿਆਰਥੀ', keyGuideLetter: 'U', allowedPortals: OPERATIONAL_PORTALS },
  { id: 'academics', label: 'Academics', punjabiLabel: 'ਅਕਾਦਮਿਕ', keyGuideLetter: 'A', allowedPortals: [...OPERATIONAL_PORTALS, 'student'] },
  { id: 'examination', label: 'Examination', punjabiLabel: 'ਪ੍ਰੀਖਿਆਵਾਂ', keyGuideLetter: 'X', allowedPortals: [...OPERATIONAL_PORTALS, 'student'] },
  { id: 'governance', label: 'Governance', punjabiLabel: 'ਪ੍ਰਬੰਧ', keyGuideLetter: 'G', allowedPortals: ['principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office', 'developer'] },
  { id: 'reports', label: 'Reports', punjabiLabel: 'ਰਿਪੋਰਟਾਂ', altIndex: 9, keyGuideLetter: 'R', allowedPortals: OPERATIONAL_PORTALS },
  { id: 'system', label: 'System', punjabiLabel: 'ਸਿਸਟਮ', altIndex: 0, keyGuideLetter: 'S' },
];

const CORE_GATEWAY_COMMANDS: GatewayCommand[] = [
  // HOME (Alt -> H)
  { code: 'HM', label: 'Executive Dashboard', punjabiLabel: 'ਮੁੱਖ ਡੈਸ਼ਬੋਰਡ', module: 'Home', category: 'home', path: '/dashboard', shortcut: 'Alt+1', altIndex: 1, keyGuideKey: 'D', handlerType: 'navigate' },
  { code: 'PF', label: 'My Profile & Dossier', punjabiLabel: 'ਮੇਰੀ ਪ੍ਰੋਫਾਈਲ', module: 'Home', category: 'home', path: '/dashboard/profile', keyGuideKey: 'P', handlerType: 'navigate' },
  { code: 'PL', label: 'Desktop Portal Launcher', punjabiLabel: 'ਪੋਰਟਲ ਲਾਂਚਰ', module: 'Home', category: 'home', path: '/desktop-launcher', keyGuideKey: 'L', handlerType: 'navigate' },

  // FINANCE (Alt -> F)
  { code: 'DB', label: 'Day Book', punjabiLabel: 'ਰੋਜ਼ਨਾਮਚਾ', module: 'Accounting', category: 'finance', path: '/dashboard/accounts?tab=day_book', shortcut: 'Alt+2', altIndex: 2, keyGuideKey: 'D', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'GL', label: 'General Ledger', punjabiLabel: 'ਆਮ ਖਾਤਾ', module: 'Accounting', category: 'finance', path: '/dashboard/accounts?tab=general_ledger', keyGuideKey: 'L', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'AO', label: 'Accounts Overview', punjabiLabel: 'ਖਾਤਾ ਸੰਖੇਪ', module: 'Accounting', category: 'finance', path: '/dashboard/accounts?tab=dashboard', keyGuideKey: 'O', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'JV', label: 'Journal Vouchers', punjabiLabel: 'ਜਰਨਲ ਵਾਊਚਰ', module: 'Accounting', category: 'finance', path: '/dashboard/accounts?tab=vouchers', keyGuideKey: 'V', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'CA', label: 'Chart of Accounts', punjabiLabel: 'ਖਾਤਾ ਸੂਚੀ', module: 'Accounting', category: 'finance', path: '/dashboard/accounts?tab=chart_of_accounts', keyGuideKey: 'C', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'BR', label: 'Bank Reconciliation (BRS)', punjabiLabel: 'ਬੈਂਕ ਮਿਲਾਨ', module: 'Banking', category: 'finance', path: '/dashboard/brs', keyGuideKey: 'B', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'BK', label: 'Bank Accounts & Statement', punjabiLabel: 'ਬੈਂਕ ਡੈਸਕ', module: 'Banking', category: 'finance', path: '/dashboard/banking', keyGuideKey: 'K', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'AD', label: 'Advance Center', punjabiLabel: 'ਪੇਸ਼ਗੀ ਕੇਂਦਰ', module: 'Advances', category: 'finance', path: '/dashboard/advances', keyGuideKey: 'A', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'CQ', label: 'Cheque Register', punjabiLabel: 'ਚੈੱਕ ਰਜਿਸਟਰ', module: 'Banking', category: 'finance', path: '/dashboard/cheque-register', keyGuideKey: 'Q', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },

  // PLANNING (Alt -> P)
  { code: 'BP', label: 'Budget Management 3.0', punjabiLabel: 'ਬਜਟ ਪ੍ਰਬੰਧਨ', module: 'Budget 3.0', category: 'planning', path: '/dashboard/budgets', shortcut: 'Alt+3', altIndex: 3, keyGuideKey: 'B', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'BV', label: 'Budget PDF Preview', punjabiLabel: 'ਬਜਟ ਪੀ.ਡੀ.ਐੱਫ', module: 'Budget 3.0', category: 'planning', path: '/dashboard/budgets?tab=preview', keyGuideKey: 'P', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'BRV', label: 'Budget Revisions & Supplementary', punjabiLabel: 'ਬਜਟ ਸੋਧ', module: 'Budget 3.0', category: 'planning', path: '/dashboard/budgets?tab=revisions', keyGuideKey: 'R', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'GR', label: 'Grant Management 3.0', punjabiLabel: 'ਗ੍ਰਾਂਟ ਪ੍ਰਬੰਧਨ', module: 'Grant 3.0', category: 'planning', path: '/dashboard/grant', keyGuideKey: 'G', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'GUC', label: 'Grant Utilisation Certificates', punjabiLabel: 'ਗ੍ਰਾਂਟ UC ਸੈਂਟਰ', module: 'Grant 3.0', category: 'planning', path: '/dashboard/grant?tab=utilisation', keyGuideKey: 'U', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'DN', label: 'Donations & Offerings', punjabiLabel: 'ਦਾਨ', module: 'Donations', category: 'planning', path: '/dashboard/donations', keyGuideKey: 'D', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },

  // TALLY & INTEGRATION (Alt -> I)
  { code: 'TIS', label: 'Tally Import & Sync', punjabiLabel: 'ਟੈਲੀ ਇੰਪੋਰਟ ਤੇ ਸਿੰਕ', module: 'Integration', category: 'integration', path: '/dashboard/accounting-integration?workspace=tally', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'TS', label: 'Tally Live Sync 4.0', punjabiLabel: 'ਟੈਲੀ ਲਾਈਵ ਸਿੰਕ', module: 'Integration', category: 'integration', path: '/dashboard/accounting-integration?workspace=tally&tab=live-sync', shortcut: 'Alt+4', altIndex: 4, keyGuideKey: 'S', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'TM', label: 'Tally Master Import', punjabiLabel: 'ਟੈਲੀ ਮਾਸਟਰ ਇੰਪੋਰਟ', module: 'Integration', category: 'integration', path: '/dashboard/accounting-integration?workspace=tally&tab=master-import', keyGuideKey: 'M', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'TT', label: 'Tally Transaction Import', punjabiLabel: 'ਟੈਲੀ ਵਾਊਚਰ ਇੰਪੋਰਟ', module: 'Integration', category: 'integration', path: '/dashboard/accounting-integration?workspace=tally&tab=transaction-import', keyGuideKey: 'T', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'AMP', label: 'Tally Account Mapping', punjabiLabel: 'ਟੈਲੀ ਖਾਤਾ ਮਿਲਾਨ', module: 'Integration', category: 'integration', path: '/dashboard/accounting-integration?workspace=tally&tab=account-mapping', keyGuideKey: 'P', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'FV', label: 'Financial Verification', punjabiLabel: 'ਵਿੱਤੀ ਤਸਦੀਕ', module: 'Integration', category: 'integration', path: '/dashboard/accounting-integration?workspace=tally&tab=reconciliation', keyGuideKey: 'V', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },

  // FEES (Alt -> E)
  { code: 'FC', label: 'Fee Counter & Collection', punjabiLabel: 'ਫ਼ੀਸ ਕਾਊਂਟਰ', module: 'Fee Hub', category: 'fees', path: '/dashboard/fee-management?tab=collect', shortcut: 'Alt+5', altIndex: 5, keyGuideKey: 'C', allowedPortals: [...ACCOUNTING_PORTALS, 'staff'], handlerType: 'tab' },
  { code: 'FD', label: 'Fee Dashboard & Setup', punjabiLabel: 'ਫ਼ੀਸ ਡੈਸ਼ਬੋਰਡ', module: 'Fee Hub', category: 'fees', path: '/dashboard/fee-management?tab=fee_dashboard', keyGuideKey: 'D', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'FS', label: 'Counter Settlement & Cash Custody', punjabiLabel: 'ਕਾਊਂਟਰ ਸੈਟਲਮੈਂਟ', module: 'Fee Hub', category: 'fees', path: '/dashboard/fee-management?tab=settlement', keyGuideKey: 'S', allowedPortals: [...ACCOUNTING_PORTALS, 'staff'], handlerType: 'tab' },
  { code: 'FR', label: 'Fee Reconciliation & Reports', punjabiLabel: 'ਫ਼ੀਸ ਰਿਪੋਰਟਾਂ', module: 'Fee Hub', category: 'fees', path: '/dashboard/fee-management?tab=reports', keyGuideKey: 'R', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },

  // SALARY & HR (Alt -> Y)
  { code: 'SC', label: 'Salary Calculator & Desk', punjabiLabel: 'ਤਨਖ਼ਾਹ ਕੈਲਕੁਲੇਟਰ', module: 'Salary Desk', category: 'people', path: '/dashboard/salary?tab=process', shortcut: 'Alt+6', altIndex: 6, keyGuideKey: 'C', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'SS', label: 'Split Salary & Bank Pay', punjabiLabel: 'ਸਪਲਿਟ ਤਨਖ਼ਾਹ', module: 'Salary Desk', category: 'people', path: '/dashboard/salary?tab=disbursement', keyGuideKey: 'S', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'SA', label: 'Salary Audit & Glance', punjabiLabel: 'ਤਨਖ਼ਾਹ ਆਡਿਟ', module: 'Salary Desk', category: 'people', path: '/dashboard/salary?tab=audit', keyGuideKey: 'V', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'AM', label: 'Attendance & Biometric Matrix', punjabiLabel: 'ਹਾਜ਼ਰੀ ਮੈਟ੍ਰਿਕਸ', module: 'Attendance', category: 'people', path: '/dashboard/attendance', keyGuideKey: 'A', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'LV', label: 'Leave Hub', punjabiLabel: 'ਛੁੱਟੀ ਕੇਂਦਰ', module: 'Leaves', category: 'people', path: '/dashboard/leaves', keyGuideKey: 'L', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'SF', label: 'Staff Directory', punjabiLabel: 'ਅਮਲਾ ਪ੍ਰਬੰਧਨ', module: 'Staff', category: 'people', path: '/dashboard/staff', keyGuideKey: 'M', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'HR', label: 'HR Command Centre', punjabiLabel: 'ਐਚਆਰ ਕੇਂਦਰ', module: 'HR', category: 'people', path: '/dashboard/hr-command-centre', keyGuideKey: 'H', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },

  // INVENTORY & BILLS (Alt -> N)
  { code: 'IR', label: 'Inventory 18 Registers', punjabiLabel: 'ਭੰਡਾਰ ੧੮ ਰਜਿਸਟਰ', module: 'Inventory 3.0', category: 'resources', path: '/dashboard/inventory?tab=digital-registers', shortcut: 'Alt+7', altIndex: 7, keyGuideKey: 'R', allowedPortals: [...ACCOUNTING_PORTALS, 'staff'], handlerType: 'register' },
  { code: 'FA', label: 'Fixed Assets & Depreciation', punjabiLabel: 'ਸਥਿਰ ਜਾਇਦਾਦ', module: 'Inventory 3.0', category: 'resources', path: '/dashboard/inventory?tab=fixed-assets', keyGuideKey: 'F', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'SK', label: 'Central Stock & Store', punjabiLabel: 'ਕੇਂਦਰੀ ਸਟਾਕ', module: 'Inventory 3.0', category: 'resources', path: '/dashboard/inventory?tab=central-stock', keyGuideKey: 'S', allowedPortals: [...ACCOUNTING_PORTALS, 'staff'], handlerType: 'tab' },
  { code: 'BM', label: 'Bill & Purchase Desk', punjabiLabel: 'ਬਿੱਲ ਅਤੇ ਖਰੀਦ', module: 'Purchase', category: 'purchase', path: '/dashboard/bill-management', keyGuideKey: 'B', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'PT', label: 'Vendors & Parties', punjabiLabel: 'ਵਿਕਰੇਤਾ', module: 'Parties', category: 'purchase', path: '/dashboard/parties', keyGuideKey: 'P', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },

  // TRANSPORT (Alt -> T)
  { code: 'VL', label: 'Vehicle Logbook & 13 Registers', punjabiLabel: 'ਵਾਹਨ ਲਾਗ ਬੁੱਕ', module: 'Transport 3.0', category: 'transport', path: '/dashboard/fleet?tab=logbook_registers', shortcut: 'Alt+8', altIndex: 8, keyGuideKey: 'L', allowedPortals: [...ACCOUNTING_PORTALS, 'staff'], handlerType: 'register' },
  { code: 'TR', label: 'Transport Routes & Fares', punjabiLabel: 'ਆਵਾਜਾਈ ਰੂਟ', module: 'Transport 3.0', category: 'transport', path: '/dashboard/fleet?tab=routes', keyGuideKey: 'R', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'VF', label: 'Vehicle Fleet Roster', punjabiLabel: 'ਵਾਹਨ ਸੂਚੀ', module: 'Transport 3.0', category: 'transport', path: '/dashboard/fleet?tab=vehicles', keyGuideKey: 'V', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },
  { code: 'TF', label: 'Transport Finance & Fuel', punjabiLabel: 'ਆਵਾਜਾਈ ਵਿੱਤ', module: 'Transport 3.0', category: 'transport', path: '/dashboard/fleet?tab=finance_viability', keyGuideKey: 'F', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'tab' },

  // STUDENTS & EXAMINATION (Alt -> U / Alt -> X) & ACADEMICS (Alt -> A)
  { code: 'EX', label: 'Examinations & Paper Studio', punjabiLabel: 'ਪ੍ਰੀਖਿਆਵਾਂ', module: 'Examinations', category: 'examination', path: '/dashboard/examinations', keyGuideKey: 'E', allowedPortals: [...OPERATIONAL_PORTALS, 'student'], handlerType: 'navigate' },
  { code: 'ST', label: 'Student Management', punjabiLabel: 'ਵਿਦਿਆਰਥੀ ਪ੍ਰਬੰਧਨ', module: 'Students', category: 'students', path: '/dashboard/student-management', keyGuideKey: 'S', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'AC', label: 'Academics Command', punjabiLabel: 'ਅਕਾਦਮਿਕ', module: 'Academics', category: 'academics', path: '/dashboard/academics', keyGuideKey: 'C', allowedPortals: [...OPERATIONAL_PORTALS, 'student'], handlerType: 'navigate' },
  { code: 'TTB', label: 'Timetable', punjabiLabel: 'ਸਮਾਂ-ਸਾਰਣੀ', module: 'Academics', category: 'academics', path: '/dashboard/timetable', keyGuideKey: 'T', allowedPortals: [...OPERATIONAL_PORTALS, 'student'], handlerType: 'navigate' },
  { code: 'CT', label: 'Certificates', punjabiLabel: 'ਸਰਟੀਫਿਕੇਟ', module: 'Academics', category: 'academics', path: '/dashboard/certificates', keyGuideKey: 'F', allowedPortals: [...OPERATIONAL_PORTALS, 'student'], handlerType: 'navigate' },
  { code: 'SP', label: 'Student Portal Home', punjabiLabel: 'ਵਿਦਿਆਰਥੀ ਪੋਰਟਲ', module: 'Student', category: 'academics', path: '/dashboard/student', keyGuideKey: 'H', allowedPortals: ['student'], handlerType: 'navigate' },

  // GOVERNANCE (Alt -> G)
  { code: 'AP', label: 'Approvals & Workflows', punjabiLabel: 'ਮਨਜ਼ੂਰੀਆਂ', module: 'Governance', category: 'governance', path: '/dashboard/workflows', keyGuideKey: 'A', allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office'], handlerType: 'navigate' },
  { code: 'DP', label: 'Dispatch Archive & DAK', punjabiLabel: 'ਡਿਸਪੈਚ', module: 'Administration', category: 'governance', path: '/dashboard/dispatch', keyGuideKey: 'K', allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office'], handlerType: 'navigate' },
  { code: 'PR', label: 'Principal Portal', punjabiLabel: 'ਪ੍ਰਿੰਸੀਪਲ ਪੋਰਟਲ', module: 'Governance', category: 'governance', path: '/dashboard/principal', keyGuideKey: 'P', allowedPortals: ['principal', 'auditor', 'secretary_education'], handlerType: 'navigate' },
  { code: 'HO', label: 'Head Office Secretariat', punjabiLabel: 'ਮੁੱਖ ਦਫ਼ਤਰ', module: 'Governance', category: 'governance', path: '/dashboard/head-office', keyGuideKey: 'H', allowedPortals: ['head_office', 'secretary_education', 'auditor'], handlerType: 'navigate' },
  { code: 'AU', label: 'Auditor Portal', punjabiLabel: 'ਆਡਿਟ ਪੋਰਟਲ', module: 'Governance', category: 'governance', path: '/dashboard/auditor', keyGuideKey: 'U', allowedPortals: ['auditor', 'secretary_education'], handlerType: 'navigate' },
  { code: 'ES', label: 'Secretary Education', punjabiLabel: 'ਸਕੱਤਰ ਸਿੱਖਿਆ', module: 'Governance', category: 'governance', path: '/dashboard/executive', keyGuideKey: 'E', allowedPortals: ['secretary_education'], handlerType: 'navigate' },
  { code: 'ADR', label: 'Assistant Director', punjabiLabel: 'ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ', module: 'Governance', category: 'governance', path: '/dashboard/assistant-director', keyGuideKey: 'D', allowedPortals: ['assistant_director', 'secretary_education'], handlerType: 'navigate' },
  { code: 'DEV', label: 'Developer Security Console', punjabiLabel: 'ਡਿਵੈਲਪਰ ਕੰਸੋਲ', module: 'Developer', category: 'governance', path: '/dashboard/super-admin', keyGuideKey: 'X', allowedPortals: ['developer'], handlerType: 'navigate' },

  // REPORTS (Alt -> R)
  { code: 'RC', label: 'Central Report Centre', punjabiLabel: 'ਰਿਪੋਰਟ ਕੇਂਦਰ', module: 'Reports', category: 'reports', path: '/dashboard/reports', shortcut: 'Alt+9', altIndex: 9, keyGuideKey: 'C', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'report' },
  { code: 'TRPT', label: 'Tally Reconciliation Reports', punjabiLabel: 'ਟੈਲੀ ਰਿਪੋਰਟਾਂ', module: 'Reports', category: 'reports', path: '/dashboard/reports/tally', keyGuideKey: 'T', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'report' },
  { code: 'SRPT', label: 'Salary Audit Report', punjabiLabel: 'ਤਨਖ਼ਾਹ ਆਡਿਟ ਰਿਪੋਰਟ', module: 'Reports', category: 'reports', path: '/dashboard/reports/salary-audit', keyGuideKey: 'S', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'report' },

  // SYSTEM (Alt -> S)
  { code: 'OS', label: 'Desktop OS 5.0 Command Hub', punjabiLabel: 'ਡੈਸਕਟਾਪ OS 5.0', module: 'System', category: 'system', path: '/dashboard/desktop-os', shortcut: 'Ctrl+Shift+A', keyGuideKey: 'O', handlerType: 'navigate' },
  { code: 'DS', label: 'Settings & Customization', punjabiLabel: 'ਸੈਟਿੰਗਾਂ', module: 'System', category: 'system', path: '/dashboard/settings', shortcut: 'Alt+0', altIndex: 0, keyGuideKey: 'P', handlerType: 'navigate' },
  { code: 'UM', label: 'User Management', punjabiLabel: 'ਵਰਤੋਂਕਾਰ ਪ੍ਰਬੰਧਨ', module: 'System', category: 'system', path: '/dashboard/user-management', keyGuideKey: 'U', allowedPortals: ['branch', 'auditor', 'secretary_education'], handlerType: 'navigate' },
  { code: 'MN', label: 'User Operations Manual', punjabiLabel: 'ਯੂਜ਼ਰ ਮੈਨੂਅਲ', module: 'System', category: 'system', path: '/dashboard/user-manual', keyGuideKey: 'M', handlerType: 'navigate' },
  { code: 'HP', label: 'Help Desk & Support', punjabiLabel: 'ਸਹਾਇਤਾ ਡੈਸਕ', module: 'System', category: 'system', path: '/dashboard/help', keyGuideKey: 'K', handlerType: 'navigate' },

  // ADDITIONAL INSTITUTIONAL SLIDES (All Dashboard Routes Accessible in Desktop App)
  { code: 'EXP', label: 'Expenses & Outflows', punjabiLabel: 'ਖ਼ਰਚੇ ਅਤੇ ਭੁਗਤਾਨ', module: 'Accounting', category: 'finance', path: '/dashboard/expenses', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'RCP', label: 'Receipts Register', punjabiLabel: 'ਰਸੀਦ ਰਜਿਸਟਰ', module: 'Accounting', category: 'finance', path: '/dashboard/receipt', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'BKS', label: 'Bank Statements', punjabiLabel: 'ਬੈਂਕ ਸਟੇਟਮੈਂਟਾਂ', module: 'Banking', category: 'finance', path: '/dashboard/bank-statement', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'BKI', label: 'Bank Statement Import', punjabiLabel: 'ਬੈਂਕ ਸਟੇਟਮੈਂਟ ਇੰਪੋਰਟ', module: 'Banking', category: 'finance', path: '/dashboard/bank-statement-import', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
  { code: 'MBD', label: 'My Bank Details', punjabiLabel: 'ਮੇਰੇ ਬੈਂਕ ਵੇਰਵੇ', module: 'Banking', category: 'finance', path: '/dashboard/my-bank-details', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'AGM', label: 'Central Grant Audit', punjabiLabel: 'ਕੇਂਦਰੀ ਗ੍ਰਾਂਟ ਆਡਿਟ', module: 'Grant 3.0', category: 'planning', path: '/dashboard/admin-grant-management', allowedPortals: ['auditor', 'secretary_education', 'assistant_director', 'head_office'], handlerType: 'navigate' },
  { code: 'BAP', label: 'Bills Approval Desk', punjabiLabel: 'ਬਿੱਲ ਮਨਜ਼ੂਰੀ ਡੈਸਕ', module: 'Bills', category: 'resources', path: '/dashboard/bills-approval', allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director'], handlerType: 'navigate' },
  { code: 'STK', label: 'Stock Register', punjabiLabel: 'ਸਟਾਕ ਰਜਿਸਟਰ', module: 'Inventory', category: 'resources', path: '/dashboard/stock', allowedPortals: [...ACCOUNTING_PORTALS, 'staff'], handlerType: 'navigate' },
  { code: 'STR', label: 'Central Store', punjabiLabel: 'ਕੇਂਦਰੀ ਸਟੋਰ', module: 'Inventory', category: 'resources', path: '/dashboard/store', allowedPortals: [...ACCOUNTING_PORTALS, 'staff'], handlerType: 'navigate' },
  { code: 'ASM', label: 'Admin Stock Audit', punjabiLabel: 'ਪ੍ਰਸ਼ਾਸਕੀ ਸਟਾਕ ਆਡਿਟ', module: 'Inventory', category: 'resources', path: '/dashboard/admin-stock-management', allowedPortals: ['auditor', 'secretary_education', 'assistant_director', 'head_office'], handlerType: 'navigate' },
  { code: 'INF', label: 'Infrastructure Management (Preview)', punjabiLabel: 'ਬੁਨਿਆਦੀ ਢਾਂਚਾ ਪ੍ਰਬੰਧਨ (ਪ੍ਰੀਵਿਊ)', module: 'Infrastructure', category: 'infrastructure', path: '/dashboard/infrastructure-5', keyGuideKey: 'I', keywords: ['infrastructure', 'INF5', 'campus', 'building', 'asset', 'maintenance'], allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office', 'developer'], handlerType: 'navigate' },
  { code: 'BKP', label: 'Bus Pass Desk', punjabiLabel: 'ਬੱਸ ਪਾਸ ਡੈਸਕ', module: 'Transport', category: 'transport', path: '/dashboard/bus-pass', allowedPortals: [...OPERATIONAL_PORTALS, 'student'], handlerType: 'navigate' },
  { code: 'ACR', label: 'Annual Confidential Reports (ACR)', punjabiLabel: 'ਸਾਲਾਨਾ ਗੁਪਤ ਰਿਪੋਰਟਾਂ (ACR)', module: 'HR', category: 'people', path: '/dashboard/acr', allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'staff'], handlerType: 'navigate' },
  { code: 'SFD', label: 'Staff Documents', punjabiLabel: 'ਸਟਾਫ਼ ਦਸਤਾਵੇਜ਼', module: 'HR', category: 'people', path: '/dashboard/staff-documents', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'ACP', label: 'Academic Planner', punjabiLabel: 'ਅਕਾਦਮਿਕ ਯੋਜਨਾਕਾਰ', module: 'Academics', category: 'academics', path: '/dashboard/academic-planner', allowedPortals: [...OPERATIONAL_PORTALS, 'student'], handlerType: 'navigate' },
  { code: 'CLM', label: 'Class Management', punjabiLabel: 'ਜਮਾਤ ਪ੍ਰਬੰਧਨ', module: 'Academics', category: 'academics', path: '/dashboard/class-management', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'DDR', label: 'Digital Diary', punjabiLabel: 'ਡਿਜੀਟਲ ਡਾਇਰੀ', module: 'Academics', category: 'academics', path: '/dashboard/digital-diary', allowedPortals: [...OPERATIONAL_PORTALS, 'student'], handlerType: 'navigate' },
  { code: 'ELR', label: 'E-Learning', punjabiLabel: 'ਈ-ਲਰਨਿੰਗ', module: 'Academics', category: 'academics', path: '/dashboard/e-learning', allowedPortals: [...OPERATIONAL_PORTALS, 'student'], handlerType: 'navigate' },
  { code: 'LVC', label: 'Live Classes', punjabiLabel: 'ਲਾਈਵ ਕਲਾਸਾਂ', module: 'Academics', category: 'academics', path: '/dashboard/live-classes', allowedPortals: [...OPERATIONAL_PORTALS, 'student'], handlerType: 'navigate' },
  { code: 'LIB', label: 'Library Management', punjabiLabel: 'ਲਾਇਬ੍ਰੇਰੀ ਪ੍ਰਬੰਧਨ', module: 'Academics', category: 'academics', path: '/dashboard/library', allowedPortals: [...OPERATIONAL_PORTALS, 'student'], handlerType: 'navigate' },
  { code: 'IDC', label: 'ID Cards', punjabiLabel: 'ਪਛਾਣ ਪੱਤਰ', module: 'Academics', category: 'academics', path: '/dashboard/id-cards', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'SRK', label: 'Student Ranking', punjabiLabel: 'ਵਿਦਿਆਰਥੀ ਦਰਜਾਬੰਦੀ', module: 'Academics', category: 'academics', path: '/dashboard/student-ranking', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'UDS', label: 'UDISE Preparation', punjabiLabel: 'UDISE ਤਿਆਰੀ', module: 'Academics', category: 'academics', path: '/dashboard/udise-preparation', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'SCP', label: 'School Programs', punjabiLabel: 'ਸਕੂਲ ਪ੍ਰੋਗਰਾਮ', module: 'Academics', category: 'academics', path: '/dashboard/school-programs', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'SCI', label: 'School Inquiries', punjabiLabel: 'ਸਕੂਲ ਪੁੱਛਗਿੱਛ', module: 'Academics', category: 'academics', path: '/dashboard/school-inquiries', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'APR', label: 'Approvals Queue', punjabiLabel: 'ਮਨਜ਼ੂਰੀ ਕਤਾਰ', module: 'Governance', category: 'governance', path: '/dashboard/approvals', allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office'], handlerType: 'navigate' },
  { code: 'IOP', label: 'Institutional Operations', punjabiLabel: 'ਸੰਸਥਾਗਤ ਕਾਰਵਾਈਆਂ', module: 'Governance', category: 'governance', path: '/dashboard/institutional-operations', allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office'], handlerType: 'navigate' },
  { code: 'SCD', label: 'Schools Directory', punjabiLabel: 'ਸਕੂਲ ਡਾਇਰੈਕਟਰੀ', module: 'Governance', category: 'governance', path: '/dashboard/schools-directory', allowedPortals: ['auditor', 'secretary_education', 'assistant_director', 'head_office'], handlerType: 'navigate' },
  { code: 'SRA', label: 'Sarai Management', punjabiLabel: 'ਸਰਾਂ ਪ੍ਰਬੰਧਨ', module: 'Governance', category: 'governance', path: '/dashboard/sarai', allowedPortals: ['branch', 'auditor', 'secretary_education', 'head_office'], handlerType: 'navigate' },
  { code: 'RCPN', label: 'Reception Desk', punjabiLabel: 'ਰਿਸੈਪਸ਼ਨ ਡੈਸਕ', module: 'Governance', category: 'governance', path: '/dashboard/reception', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'COM', label: 'Communication', punjabiLabel: 'ਸੰਚਾਰ', module: 'System', category: 'system', path: '/dashboard/communication', handlerType: 'navigate' },
  { code: 'MSG', label: 'Messaging', punjabiLabel: 'ਸੁਨੇਹੇ', module: 'System', category: 'system', path: '/dashboard/messaging', handlerType: 'navigate' },
  { code: 'FBK', label: 'Feedback & Grievance', punjabiLabel: 'ਫੀਡਬੈਕ ਅਤੇ ਸ਼ਿਕਾਇਤ', module: 'System', category: 'system', path: '/dashboard/feedback', handlerType: 'navigate' },
  { code: 'SRV', label: 'Surveys', punjabiLabel: 'ਸਰਵੇਖਣ', module: 'System', category: 'system', path: '/dashboard/surveys', handlerType: 'navigate' },
  { code: 'GDR', label: 'Google Drive', punjabiLabel: 'ਗੂਗਲ ਡਰਾਈਵ', module: 'System', category: 'system', path: '/dashboard/google-drive', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'GGI', label: 'Google Integrations', punjabiLabel: 'ਗੂਗਲ ਏਕੀਕਰਨ', module: 'System', category: 'system', path: '/dashboard/google-integrations', allowedPortals: OPERATIONAL_PORTALS, handlerType: 'navigate' },
  { code: 'SCC', label: 'School Customization', punjabiLabel: 'ਸਕੂਲ ਅਨੁਕੂਲਤਾ', module: 'System', category: 'system', path: '/dashboard/school-customization', allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education'], handlerType: 'navigate' },
  { code: 'BTM', label: 'Batch Modules', punjabiLabel: 'ਬੈਚ ਮਾਡਿਊਲ', module: 'System', category: 'system', path: '/dashboard/batch-modules', allowedPortals: ['branch', 'auditor', 'secretary_education', 'developer'], handlerType: 'navigate' },
  { code: 'FMC', label: 'Financial Management Centre', punjabiLabel: 'ਵਿੱਤੀ ਪ੍ਰਬੰਧਨ ਕੇਂਦਰ', module: 'Accounting', category: 'finance', path: '/dashboard/accounting-integration', allowedPortals: ACCOUNTING_PORTALS, handlerType: 'navigate' },
];

export function gatewayShortcut(code: string): string {
  return `Ctrl+K → ${code} → Enter`;
}

// Permission capabilities can describe work done within a slide without a separate URL entry point.
const SLIDES_WITH_FEATURE_LINKS = new Set(['fee', 'salary', 'fleet', 'academics', 'examinations']);

function registerSlideFeatures(): GatewayCommand[] {
  const commands = [...CORE_GATEWAY_COMMANDS];
  const paths = new Set(commands.map(({ path }) => path));
  CENTRAL_SLIDE_REGISTRY.forEach((slide, slideIndex) => {
    const parent = CORE_GATEWAY_COMMANDS.find(({ path }) => path === slide.primaryRoute) ??
      CORE_GATEWAY_COMMANDS.find(({ path }) => path.split('?')[0] === slide.primaryRoute);
    if (!parent) return;
    const add = (path: string, label: string, code: string, handlerType: GatewayCommand['handlerType']) => {
      if (paths.has(path)) return;
      paths.add(path);
      commands.push({ code, path, label, handlerType, category: parent.category, module: parent.module, allowedPortals: parent.allowedPortals });
    };
    add(slide.primaryRoute, slide.label, `SL${slideIndex + 1}`, 'navigate');
    slide.features.forEach(({ id, route, label }, featureIndex) => {
      if (!route) return;
      const hasQuery = route.includes('?');
      if (hasQuery && (!SLIDES_WITH_FEATURE_LINKS.has(slide.id) || (slide.id === 'salary' && id === 'arrears'))) return;
      add(route, label, `SL${slideIndex + 1}F${featureIndex + 1}`, hasQuery ? 'tab' : 'navigate');
    });
  });
  return commands.map((command) => ({ ...command, shortcut: command.shortcut ?? gatewayShortcut(command.code) }));
}

export const SGPC_GATEWAY_COMMANDS = registerSlideFeatures();

export function isDesktopCommandVisible(path: string): boolean {
  return !getDesktopEntryRedirect(path);
}

export function isCommandAuthorizedForPortal(
  cmd: { allowedPortals?: PortalId[] },
  portalId?: PortalId | 'unknown' | null
): boolean {
  if (!portalId || portalId === 'unknown') return false;
  if (portalId === 'developer') {
    // Developer portal is isolated to governance/system/home; never operational financial/branch tabs
    return !cmd.allowedPortals || cmd.allowedPortals.includes('developer');
  }
  if (!cmd.allowedPortals) return true;
  return cmd.allowedPortals.includes(portalId);
}

export function getAuthorizedCategories(portalId?: PortalId | 'unknown' | null): DesktopCategoryDef[] {
  return DESKTOP_CATEGORIES.filter((cat) => {
    if (portalId === 'student') {
      return cat.id === 'home' || cat.id === 'academics' || cat.id === 'system';
    }
    if (portalId === 'developer') {
      return cat.id === 'home' || cat.id === 'infrastructure' || cat.id === 'governance' || cat.id === 'system';
    }
    return isCommandAuthorizedForPortal(cat, portalId);
  });
}

export function getModulesForCategory(
  category: DesktopCategoryId,
  portalId?: PortalId | 'unknown' | null
): GatewayCommand[] {
  return SGPC_GATEWAY_COMMANDS.filter(
    (c) => c.category === category && isDesktopCommandVisible(c.path) && isCommandAuthorizedForPortal(c, portalId)
  );
}

export function resolveCategoryForPath(pathname: string): DesktopCategoryId {
  const cleanPath = pathname.split('?')[0];
  const exact = SGPC_GATEWAY_COMMANDS.find((c) => c.path.split('?')[0] === cleanPath);
  if (exact) return exact.category;
  const prefix = SGPC_GATEWAY_COMMANDS.find((c) => {
    const base = c.path.split('?')[0];
    return base === '/dashboard' ? cleanPath === '/dashboard' : cleanPath.startsWith(base);
  });
  return prefix?.category ?? 'home';
}

export function getContextualFunctionKeys(pathname: string): FunctionKeyAction[] {
  const basePath = pathname.split('?')[0];
  const commonTail: FunctionKeyAction[] = [
    { key: 'F10', label: 'Reports', actionId: 'reports', eventName: 'sgpc-fk-reports' },
    { key: 'F11', label: 'Full Screen', actionId: 'fullscreen', eventName: 'sgpc-fk-fullscreen' },
    { key: 'F12', label: 'Prefs', actionId: 'preferences', eventName: 'sgpc-fk-prefs' },
    { key: 'Ctrl+S', label: 'Save', actionId: 'save', eventName: 'sgpc-fk-save' },
    { key: 'Esc', label: 'Back', actionId: 'back', eventName: 'sgpc-fk-back' },
  ];

  if (basePath.startsWith('/dashboard/accounts')) {
    return [
      { key: 'F1', label: 'Help', actionId: 'help', eventName: 'sgpc-fk-help' },
      { key: 'F2', label: 'Edit', actionId: 'edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'Period', actionId: 'period', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'Voucher', actionId: 'new', eventName: 'sgpc-fk-new' },
      { key: 'F5', label: 'Refresh', actionId: 'refresh', eventName: 'sgpc-fk-refresh' },
      { key: 'F6', label: 'Receipt', actionId: 'op6', eventName: 'sgpc-fk-receipt', targetPath: '/dashboard/accounts?tab=day_book' },
      { key: 'F7', label: 'Payment', actionId: 'op7', eventName: 'sgpc-fk-payment', targetPath: '/dashboard/accounts?tab=vouchers' },
      { key: 'F8', label: 'Ledger', actionId: 'op8', eventName: 'sgpc-fk-ledger', targetPath: '/dashboard/accounts?tab=general_ledger' },
      { key: 'F9', label: 'Verify Review', actionId: 'op9', eventName: 'sgpc-fk-verify', targetPath: '/dashboard/accounting-integration?workspace=tally&tab=reconciliation' },
      ...commonTail,
    ];
  }
  if (basePath.startsWith('/dashboard/salary')) {
    return [
      { key: 'F1', label: 'Help', actionId: 'help', eventName: 'sgpc-fk-help' },
      { key: 'F2', label: 'Edit', actionId: 'edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'Month', actionId: 'period', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'Setup', actionId: 'new', eventName: 'sgpc-fk-new', targetPath: '/dashboard/salary?tab=setup' },
      { key: 'F5', label: 'Refresh', actionId: 'refresh', eventName: 'sgpc-fk-refresh' },
      { key: 'F6', label: 'Calculator', actionId: 'op6', eventName: 'sgpc-fk-calculate', targetPath: '/dashboard/salary?tab=process' },
      { key: 'F7', label: 'Split Salary', actionId: 'op7', eventName: 'sgpc-fk-split', targetPath: '/dashboard/salary?tab=disbursement' },
      { key: 'F8', label: 'Attendance', actionId: 'op8', eventName: 'sgpc-fk-attendance', targetPath: '/dashboard/salary?tab=attendance' },
      { key: 'F9', label: 'Salary Audit', actionId: 'op9', eventName: 'sgpc-fk-verify', targetPath: '/dashboard/salary?tab=audit' },
      ...commonTail,
    ];
  }
  if (basePath.startsWith('/dashboard/inventory')) {
    return [
      { key: 'F1', label: 'Help', actionId: 'help', eventName: 'sgpc-fk-help' },
      { key: 'F2', label: 'Edit', actionId: 'edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'Period', actionId: 'period', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'GRN / Add', actionId: 'new', eventName: 'sgpc-fk-new' },
      { key: 'F5', label: 'Refresh', actionId: 'refresh', eventName: 'sgpc-fk-refresh' },
      { key: 'F6', label: '18 Registers', actionId: 'op6', eventName: 'sgpc-fk-registers', targetPath: '/dashboard/inventory?tab=digital-registers' },
      { key: 'F7', label: 'Depreciation', actionId: 'op7', eventName: 'sgpc-fk-depreciation', targetPath: '/dashboard/inventory?tab=digital-registers&tool=depreciation' },
      { key: 'F8', label: 'Stock Movement', actionId: 'op8', eventName: 'sgpc-fk-stock-movement', targetPath: '/dashboard/inventory?tab=central-stock' },
      { key: 'F9', label: 'Physical Verify', actionId: 'op9', eventName: 'sgpc-fk-verify', targetPath: '/dashboard/inventory?tab=digital-registers&tool=verification' },
      ...commonTail,
    ];
  }
  if (basePath.startsWith('/dashboard/fleet')) {
    return [
      { key: 'F1', label: 'Help', actionId: 'help', eventName: 'sgpc-fk-help' },
      { key: 'F2', label: 'Edit', actionId: 'edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'Month', actionId: 'period', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'Journey', actionId: 'new', eventName: 'sgpc-fk-new' },
      { key: 'F5', label: 'Refresh', actionId: 'refresh', eventName: 'sgpc-fk-refresh' },
      { key: 'F6', label: 'Vehicle Logbook', actionId: 'op6', eventName: 'sgpc-fk-logbook', targetPath: '/dashboard/fleet?tab=logbook_registers' },
      { key: 'F7', label: '13 Registers', actionId: 'op7', eventName: 'sgpc-fk-registers', targetPath: '/dashboard/fleet?tab=logbook_registers' },
      { key: 'F8', label: 'Route Allocation', actionId: 'op8', eventName: 'sgpc-fk-routes', targetPath: '/dashboard/fleet?tab=allocator' },
      { key: 'F9', label: 'Closing Review', actionId: 'op9', eventName: 'sgpc-fk-verify', targetPath: '/dashboard/fleet?tab=finance_viability' },
      ...commonTail,
    ];
  }
  if (basePath.startsWith('/dashboard/budgets')) {
    return [
      { key: 'F1', label: 'Help', actionId: 'help', eventName: 'sgpc-fk-help' },
      { key: 'F2', label: 'Edit', actionId: 'edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'FY', actionId: 'period', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'Prepare', actionId: 'new', eventName: 'sgpc-fk-new' },
      { key: 'F5', label: 'Refresh', actionId: 'refresh', eventName: 'sgpc-fk-refresh' },
      { key: 'F6', label: 'Preparation', actionId: 'op6', eventName: 'sgpc-fk-calculate', targetPath: '/dashboard/budgets?tab=preparation' },
      { key: 'F7', label: 'Utilisation', actionId: 'op7', eventName: 'sgpc-fk-compare', targetPath: '/dashboard/budgets?tab=utilisation' },
      { key: 'F8', label: 'Budget PDF', actionId: 'op8', eventName: 'sgpc-fk-preview', targetPath: '/dashboard/budgets?tab=preview' },
      { key: 'F9', label: 'Audit Review', actionId: 'op9', eventName: 'sgpc-fk-verify', targetPath: '/dashboard/budgets?tab=audit' },
      ...commonTail,
    ];
  }
  if (basePath.startsWith('/dashboard/fee-management')) {
    return [
      { key: 'F1', label: 'Help', actionId: 'help', eventName: 'sgpc-fk-help' },
      { key: 'F2', label: 'Edit', actionId: 'edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'Period', actionId: 'period', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'Collect Fee', actionId: 'new', eventName: 'sgpc-fk-new', targetPath: '/dashboard/fee-management?tab=collect' },
      { key: 'F5', label: 'Refresh', actionId: 'refresh', eventName: 'sgpc-fk-refresh' },
      { key: 'F6', label: 'Settlement', actionId: 'op6', eventName: 'sgpc-fk-receipt', targetPath: '/dashboard/fee-management?tab=settlement' },
      { key: 'F7', label: 'Defaulters', actionId: 'op7', eventName: 'sgpc-fk-defaulters', targetPath: '/dashboard/fee-management?tab=defaulters' },
      { key: 'F8', label: 'Setup', actionId: 'op8', eventName: 'sgpc-fk-ledger', targetPath: '/dashboard/fee-management?tab=setup' },
      { key: 'F9', label: 'Verify Payments', actionId: 'op9', eventName: 'sgpc-fk-verify', targetPath: '/dashboard/fee-management?tab=verification' },
      ...commonTail,
    ];
  }
  if (basePath.startsWith('/dashboard/examinations')) {
    return [
      { key: 'F1', label: 'Help', actionId: 'help', eventName: 'sgpc-fk-help' },
      { key: 'F3', label: 'New Paper', actionId: 'new', eventName: 'sgpc-fk-new', targetPath: '/dashboard/examinations?tab=paper_studio' },
      { key: 'F2', label: 'Edit', actionId: 'edit', eventName: 'sgpc-fk-edit' },
      { key: 'F7', label: 'Verify', actionId: 'validate', eventName: 'sgpc-fk-verify', targetPath: '/dashboard/examinations?tab=evaluation' },
      { key: 'F9', label: 'Paper Preview', actionId: 'preview', eventName: 'sgpc-fk-preview' },
      { key: 'Ctrl+P', label: 'Print', actionId: 'print', eventName: 'sgpc-fk-print' },
    ];
  }
  if (basePath.startsWith('/dashboard/reports')) {
    return [
      { key: 'F1', label: 'Help', actionId: 'help', eventName: 'sgpc-fk-help' },
      { key: 'Ctrl+F', label: 'Find', actionId: 'search', eventName: 'sgpc-fk-find' },
      { key: 'F9', label: 'Report Preview', actionId: 'preview', eventName: 'sgpc-fk-preview' },
      { key: 'Ctrl+E', label: 'PDF', actionId: 'export', eventName: 'sgpc-fk-export' },
      { key: 'Ctrl+Shift+X', label: 'Excel', actionId: 'export_excel', eventName: 'sgpc-fk-excel' },
      { key: 'Ctrl+P', label: 'Print', actionId: 'print', eventName: 'sgpc-fk-print' },
    ];
  }
  if (basePath === '/dashboard') {
    return [
      { key: 'F1', label: 'Help', actionId: 'help', eventName: 'sgpc-fk-help' },
      { key: 'F2', label: 'Edit', actionId: 'edit', eventName: 'sgpc-fk-edit' },
      { key: 'Ctrl+F', label: 'Find', actionId: 'search', eventName: 'sgpc-fk-find' },
      { key: 'F5', label: 'Refresh', actionId: 'refresh', eventName: 'sgpc-fk-refresh' },
      { key: 'Ctrl+P', label: 'Print', actionId: 'print', eventName: 'sgpc-fk-print' },
      { key: 'Ctrl+E', label: 'Export', actionId: 'export', eventName: 'sgpc-fk-export' },
    ];
  }
  return [
    { key: 'F1', label: 'Help', actionId: 'help', eventName: 'sgpc-fk-help' },
    { key: 'F2', label: 'Edit', actionId: 'edit', eventName: 'sgpc-fk-edit' },
    { key: 'F3', label: 'Period', actionId: 'period', eventName: 'sgpc-fk-date' },
    { key: 'F4', label: 'New', actionId: 'new', eventName: 'sgpc-fk-new' },
    { key: 'F5', label: 'Refresh', actionId: 'refresh', eventName: 'sgpc-fk-refresh' },
    { key: 'F6', label: 'Accounts', actionId: 'op6', eventName: 'sgpc-fk-accounts', targetPath: '/dashboard/accounts?tab=day_book' },
    { key: 'F7', label: 'Budgets', actionId: 'op7', eventName: 'sgpc-fk-budgets', targetPath: '/dashboard/budgets' },
    { key: 'F8', label: 'Grants', actionId: 'op8', eventName: 'sgpc-fk-grants', targetPath: '/dashboard/grant' },
    { key: 'F9', label: 'Audit Queue', actionId: 'op9', eventName: 'sgpc-fk-verify', targetPath: '/dashboard/workflows' },
    ...commonTail,
  ];
}

const searchIndex = new Map(SGPC_GATEWAY_COMMANDS.map(command => [
  command.code,
  indexSearchText(command.code, command.label, command.punjabiLabel, command.module, ...(command.keywords ?? [])),
]));

export function searchGatewayCommands(
  query: string,
  portalId?: PortalId | 'unknown' | null
): GatewayCommand[] {
  if (!portalId || portalId === 'unknown') return [];
  const authorized = SGPC_GATEWAY_COMMANDS.filter(command => isCommandAuthorizedForPortal(command, portalId));
  if (!query.trim()) return authorized;
  const terms = indexSearchText(query);
  if (!terms.length) return [];
  const code = query.trim().toUpperCase();
  return authorized.map(command => ({
    command,
    score: command.code === code ? Infinity : searchScore(terms, searchIndex.get(command.code) ?? []),
  })).filter(hit => hit.score > 0).sort((a, b) => b.score - a.score).map(hit => hit.command);
}

export interface CommandCoverageReport {
  totalCommands: number;
  uniqueCodes: number;
  uniqueDestinations: number;
  duplicateCodes: string[];
  duplicatePaths: string[];
  commandsWithHandlers: number;
  functionKeyModulesCount: number;
}

export function generateCommandCoverageReport(): CommandCoverageReport {
  const codeCounts = new Map<string, number>();
  const pathCounts = new Map<string, number>();
  for (const cmd of SGPC_GATEWAY_COMMANDS) {
    codeCounts.set(cmd.code, (codeCounts.get(cmd.code) || 0) + 1);
    pathCounts.set(cmd.path, (pathCounts.get(cmd.path) || 0) + 1);
  }
  return {
    totalCommands: SGPC_GATEWAY_COMMANDS.length,
    uniqueCodes: codeCounts.size,
    uniqueDestinations: pathCounts.size,
    duplicateCodes: Array.from(codeCounts.entries()).filter(([, c]) => c > 1).map(([k]) => k),
    duplicatePaths: Array.from(pathCounts.entries()).filter(([, c]) => c > 1).map(([k]) => k),
    commandsWithHandlers: SGPC_GATEWAY_COMMANDS.filter((c) => Boolean(c.handlerType)).length,
    functionKeyModulesCount: 7,
  };
}
