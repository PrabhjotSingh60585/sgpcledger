/**
 * SGPC Ledger Desktop 3.1 – Role-Aware Command & SGPC Gateway 2.0 Registry
 *
 * All paths verified against src/app/dashboard/* App Router directories.
 */

export type DesktopCategoryId =
  | 'home'
  | 'finance'
  | 'planning'
  | 'integration'
  | 'fees'
  | 'people'
  | 'resources'
  | 'transport'
  | 'academics'
  | 'governance'
  | 'reports'
  | 'system';

export interface DesktopCategoryDef {
  id: DesktopCategoryId;
  label: string;
  altIndex?: number;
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
}

export interface FunctionKeyAction {
  key: 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6' | 'F7' | 'F8' | 'F9' | 'F10' | 'F11' | 'F12' | 'Ctrl+S' | 'Esc';
  label: string;
  eventName?: string;
}

export const DESKTOP_CATEGORIES: DesktopCategoryDef[] = [
  { id: 'home', label: 'Home', altIndex: 1 },
  { id: 'finance', label: 'Finance', altIndex: 2 },
  { id: 'planning', label: 'Planning', altIndex: 3 },
  { id: 'integration', label: 'Tally & Integration', altIndex: 4 },
  { id: 'fees', label: 'Fees', altIndex: 5 },
  { id: 'people', label: 'Payroll & HR', altIndex: 6 },
  { id: 'resources', label: 'Inventory & Bills', altIndex: 7 },
  { id: 'transport', label: 'Transport', altIndex: 8 },
  { id: 'academics', label: 'Academics & Students' },
  { id: 'governance', label: 'Governance' },
  { id: 'reports', label: 'Reports', altIndex: 9 },
  { id: 'system', label: 'System', altIndex: 0 },
];

export const SGPC_GATEWAY_COMMANDS: GatewayCommand[] = [
  { code: 'HM', label: 'Dashboard', punjabiLabel: 'ਮੁੱਖ ਡੈਸ਼ਬੋਰਡ', module: 'Home', category: 'home', path: '/dashboard', shortcut: 'Alt+1', altIndex: 1 },
  { code: 'PF', label: 'My Profile', punjabiLabel: 'ਮੇਰੀ ਪ੍ਰੋਫਾਈਲ', module: 'Home', category: 'home', path: '/dashboard/profile' },

  { code: 'DB', label: 'Day Book & Accounts', punjabiLabel: 'ਰੋਜ਼ਨਾਮਚਾ', module: 'Accounting', category: 'finance', path: '/dashboard/accounts', shortcut: 'Alt+2', altIndex: 2 },
  { code: 'BR', label: 'Bank Reconciliation (BRS)', punjabiLabel: 'ਬੈਂਕ ਮਿਲਾਨ', module: 'Banking', category: 'finance', path: '/dashboard/brs' },
  { code: 'BK', label: 'Bank Desk', punjabiLabel: 'ਬੈਂਕ ਡੈਸਕ', module: 'Banking', category: 'finance', path: '/dashboard/banking' },
  { code: 'AD', label: 'Advances', punjabiLabel: 'ਪੇਸ਼ਗੀ', module: 'Advances', category: 'finance', path: '/dashboard/advances' },
  { code: 'CQ', label: 'Cheque Register', punjabiLabel: 'ਚੈੱਕ ਰਜਿਸਟਰ', module: 'Banking', category: 'finance', path: '/dashboard/cheque-register' },

  { code: 'BP', label: 'Budget Management 3.0', punjabiLabel: 'ਬਜਟ ਪ੍ਰਬੰਧਨ', module: 'Budget 3.0', category: 'planning', path: '/dashboard/budgets', shortcut: 'Alt+3', altIndex: 3 },
  { code: 'GR', label: 'Grant Management 3.0', punjabiLabel: 'ਗ੍ਰਾਂਟ ਪ੍ਰਬੰਧਨ', module: 'Grant 3.0', category: 'planning', path: '/dashboard/grant' },
  { code: 'DN', label: 'Donations', punjabiLabel: 'ਦਾਨ', module: 'Donations', category: 'planning', path: '/dashboard/donations' },

  { code: 'TM', label: 'Tally Master Import', punjabiLabel: 'ਟੈਲੀ ਮਾਸਟਰ ਇੰਪੋਰਟ', module: 'Integration', category: 'integration', path: '/dashboard/accounting-integration', shortcut: 'Alt+4', altIndex: 4 },
  { code: 'TT', label: 'Tally Transaction Import', punjabiLabel: 'ਟੈਲੀ ਵਾਊਚਰ ਇੰਪੋਰਟ', module: 'Integration', category: 'integration', path: '/dashboard/accounting-integration' },

  { code: 'FC', label: 'Fee Counter & Hub', punjabiLabel: 'ਫ਼ੀਸ ਕਾਊਂਟਰ', module: 'Fee Hub', category: 'fees', path: '/dashboard/fee-management', shortcut: 'Alt+5', altIndex: 5 },

  { code: 'SC', label: 'Salary Desk', punjabiLabel: 'ਤਨਖ਼ਾਹ ਡੈਸਕ', module: 'Salary Desk', category: 'people', path: '/dashboard/salary', shortcut: 'Alt+6', altIndex: 6 },
  { code: 'AM', label: 'Attendance & Biometric', punjabiLabel: 'ਹਾਜ਼ਰੀ', module: 'Attendance', category: 'people', path: '/dashboard/attendance' },
  { code: 'SF', label: 'Staff Management', punjabiLabel: 'ਅਮਲਾ ਪ੍ਰਬੰਧਨ', module: 'Staff', category: 'people', path: '/dashboard/staff' },
  { code: 'HR', label: 'HR Command Centre', punjabiLabel: 'ਐਚਆਰ ਕੇਂਦਰ', module: 'HR', category: 'people', path: '/dashboard/hr-command-centre' },

  { code: 'IR', label: 'Inventory & 18 Registers', punjabiLabel: 'ਭੰਡਾਰ ਅਤੇ ੧੮ ਰਜਿਸਟਰ', module: 'Inventory 3.0', category: 'resources', path: '/dashboard/inventory', shortcut: 'Alt+7', altIndex: 7 },
  { code: 'BM', label: 'Bill & Purchase Desk', punjabiLabel: 'ਬਿੱਲ ਅਤੇ ਖਰੀਦ', module: 'Purchase', category: 'resources', path: '/dashboard/bill-management' },
  { code: 'PT', label: 'Vendors & Parties', punjabiLabel: 'ਵਿਕਰੇਤਾ', module: 'Parties', category: 'resources', path: '/dashboard/parties' },

  { code: 'VL', label: 'Vehicle Logbook & 13 Registers', punjabiLabel: 'ਵਾਹਨ ਲਾਗ ਬੁੱਕ', module: 'Transport 3.0', category: 'transport', path: '/dashboard/fleet', shortcut: 'Alt+8', altIndex: 8 },
  { code: 'TR', label: 'Transport Routes & Fleet', punjabiLabel: 'ਆਵਾਜਾਈ ਰੂਟ', module: 'Transport 3.0', category: 'transport', path: '/dashboard/fleet' },

  { code: 'ST', label: 'Student Management', punjabiLabel: 'ਵਿਦਿਆਰਥੀ ਪ੍ਰਬੰਧਨ', module: 'Students', category: 'academics', path: '/dashboard/student-management' },
  { code: 'AC', label: 'Academics', punjabiLabel: 'ਅਕਾਦਮਿਕ', module: 'Academics', category: 'academics', path: '/dashboard/academics' },
  { code: 'EX', label: 'Examinations', punjabiLabel: 'ਪ੍ਰੀਖਿਆਵਾਂ', module: 'Examinations', category: 'academics', path: '/dashboard/examinations' },

  { code: 'AP', label: 'Approvals & Workflows', punjabiLabel: 'ਮਨਜ਼ੂਰੀਆਂ', module: 'Governance', category: 'governance', path: '/dashboard/workflows' },
  { code: 'DP', label: 'Dispatch Archive', punjabiLabel: 'ਡਿਸਪੈਚ', module: 'Administration', category: 'governance', path: '/dashboard/dispatch' },
  { code: 'PR', label: 'Principal Portal', punjabiLabel: 'ਪ੍ਰਿੰਸੀਪਲ ਪੋਰਟਲ', module: 'Governance', category: 'governance', path: '/dashboard/principal' },
  { code: 'HO', label: 'Head Office Secretariat', punjabiLabel: 'ਮੁੱਖ ਦਫ਼ਤਰ', module: 'Governance', category: 'governance', path: '/dashboard/head-office' },
  { code: 'AU', label: 'Auditor Portal', punjabiLabel: 'ਆਡਿਟ ਪੋਰਟਲ', module: 'Governance', category: 'governance', path: '/dashboard/auditor' },
  { code: 'ES', label: 'Secretary Education', punjabiLabel: 'ਸਕੱਤਰ ਸਿੱਖਿਆ', module: 'Governance', category: 'governance', path: '/dashboard/executive' },

  { code: 'RC', label: 'Report Centre', punjabiLabel: 'ਰਿਪੋਰਟ ਕੇਂਦਰ', module: 'Reports', category: 'reports', path: '/dashboard/reports', shortcut: 'Alt+9', altIndex: 9 },

  { code: 'DS', label: 'Settings', punjabiLabel: 'ਸੈਟਿੰਗਾਂ', module: 'System', category: 'system', path: '/dashboard/settings', shortcut: 'Alt+0', altIndex: 0 },
  { code: 'UM', label: 'User Management', punjabiLabel: 'ਵਰਤੋਂਕਾਰ ਪ੍ਰਬੰਧਨ', module: 'System', category: 'system', path: '/dashboard/user-management' },
  { code: 'HP', label: 'Help & Manual', punjabiLabel: 'ਮਦਦ', module: 'System', category: 'system', path: '/dashboard/user-manual' },
];

export function getModulesForCategory(category: DesktopCategoryId): GatewayCommand[] {
  return SGPC_GATEWAY_COMMANDS.filter((c) => c.category === category);
}

export function resolveCategoryForPath(pathname: string): DesktopCategoryId {
  const match = SGPC_GATEWAY_COMMANDS.find((c) =>
    c.path === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(c.path)
  );
  return match?.category ?? 'home';
}

export function getContextualFunctionKeys(pathname: string): FunctionKeyAction[] {
  if (pathname.startsWith('/dashboard/accounts') || pathname.startsWith('/dashboard/accounting-integration')) {
    return [
      { key: 'F2', label: 'Edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'Date', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'Voucher', eventName: 'sgpc-fk-new' },
      { key: 'F6', label: 'Receipt', eventName: 'sgpc-fk-receipt' },
      { key: 'F7', label: 'Payment', eventName: 'sgpc-fk-payment' },
      { key: 'F8', label: 'Ledger', eventName: 'sgpc-fk-ledger' },
      { key: 'F9', label: 'Verify', eventName: 'sgpc-fk-verify' },
      { key: 'Ctrl+S', label: 'Save', eventName: 'sgpc-fk-save' },
      { key: 'Esc', label: 'Back', eventName: 'sgpc-fk-back' },
    ];
  }
  if (pathname.startsWith('/dashboard/salary')) {
    return [
      { key: 'F2', label: 'Edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'Month', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'Setup', eventName: 'sgpc-fk-new' },
      { key: 'F6', label: 'Calculate', eventName: 'sgpc-fk-calculate' },
      { key: 'F7', label: 'Split', eventName: 'sgpc-fk-split' },
      { key: 'F8', label: 'Attendance', eventName: 'sgpc-fk-attendance' },
      { key: 'F9', label: 'Audit', eventName: 'sgpc-fk-verify' },
      { key: 'Ctrl+S', label: 'Save', eventName: 'sgpc-fk-save' },
      { key: 'Esc', label: 'Back', eventName: 'sgpc-fk-back' },
    ];
  }
  if (pathname.startsWith('/dashboard/budgets')) {
    return [
      { key: 'F2', label: 'Edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'FY', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'Prepare', eventName: 'sgpc-fk-new' },
      { key: 'F6', label: 'Calculate', eventName: 'sgpc-fk-calculate' },
      { key: 'F7', label: 'Compare', eventName: 'sgpc-fk-compare' },
      { key: 'F8', label: 'Preview', eventName: 'sgpc-fk-preview' },
      { key: 'F9', label: 'Audit', eventName: 'sgpc-fk-verify' },
      { key: 'Ctrl+S', label: 'Save', eventName: 'sgpc-fk-save' },
      { key: 'Esc', label: 'Back', eventName: 'sgpc-fk-back' },
    ];
  }
  if (pathname.startsWith('/dashboard/fee-management')) {
    return [
      { key: 'F2', label: 'Edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'Date', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'Collect', eventName: 'sgpc-fk-new' },
      { key: 'F6', label: 'Receipt', eventName: 'sgpc-fk-receipt' },
      { key: 'F8', label: 'Ledger', eventName: 'sgpc-fk-ledger' },
      { key: 'F9', label: 'Reconcile', eventName: 'sgpc-fk-verify' },
      { key: 'Ctrl+S', label: 'Save', eventName: 'sgpc-fk-save' },
      { key: 'Esc', label: 'Back', eventName: 'sgpc-fk-back' },
    ];
  }
  if (pathname.startsWith('/dashboard/fleet')) {
    return [
      { key: 'F2', label: 'Edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'Month', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'Journey', eventName: 'sgpc-fk-new' },
      { key: 'F6', label: 'Logbook', eventName: 'sgpc-fk-logbook' },
      { key: 'F7', label: '13 Registers', eventName: 'sgpc-fk-registers' },
      { key: 'F9', label: 'Close Month', eventName: 'sgpc-fk-verify' },
      { key: 'Ctrl+S', label: 'Save', eventName: 'sgpc-fk-save' },
      { key: 'Esc', label: 'Back', eventName: 'sgpc-fk-back' },
    ];
  }
  if (pathname.startsWith('/dashboard/inventory')) {
    return [
      { key: 'F2', label: 'Edit', eventName: 'sgpc-fk-edit' },
      { key: 'F3', label: 'Period', eventName: 'sgpc-fk-date' },
      { key: 'F4', label: 'GRN / Add', eventName: 'sgpc-fk-new' },
      { key: 'F6', label: '18 Registers', eventName: 'sgpc-fk-registers' },
      { key: 'F7', label: 'Depreciation', eventName: 'sgpc-fk-depreciation' },
      { key: 'F9', label: 'Blind Count', eventName: 'sgpc-fk-verify' },
      { key: 'Ctrl+S', label: 'Save', eventName: 'sgpc-fk-save' },
      { key: 'Esc', label: 'Back', eventName: 'sgpc-fk-back' },
    ];
  }
  return [
    { key: 'F1', label: 'Help', eventName: 'sgpc-fk-help' },
    { key: 'F2', label: 'Edit', eventName: 'sgpc-fk-edit' },
    { key: 'F3', label: 'Date', eventName: 'sgpc-fk-date' },
    { key: 'F4', label: 'New', eventName: 'sgpc-fk-new' },
    { key: 'F5', label: 'Refresh', eventName: 'sgpc-fk-refresh' },
    { key: 'Ctrl+S', label: 'Save', eventName: 'sgpc-fk-save' },
    { key: 'Esc', label: 'Back', eventName: 'sgpc-fk-back' },
  ];
}

export function searchGatewayCommands(query: string): GatewayCommand[] {
  const q = query.trim().toLowerCase();
  if (!q) return SGPC_GATEWAY_COMMANDS;
  return SGPC_GATEWAY_COMMANDS.filter(
    (cmd) =>
      cmd.code.toLowerCase().includes(q) ||
      cmd.label.toLowerCase().includes(q) ||
      cmd.module.toLowerCase().includes(q) ||
      (cmd.punjabiLabel && cmd.punjabiLabel.toLowerCase().includes(q))
  ).sort((a, b) => {
    const aExact = a.code.toLowerCase() === q ? 0 : 1;
    const bExact = b.code.toLowerCase() === q ? 0 : 1;
    return aExact - bExact;
  });
}
