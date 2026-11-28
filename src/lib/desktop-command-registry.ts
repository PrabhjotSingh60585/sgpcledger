/**
 * SGPC Ledger Desktop 3.0 – Central Command & SGPC Gateway Registry
 *
 * Connects upper/lower navigation ribbons, SGPC Gateway (Ctrl+K),
 * Alt+1..0 shortcuts, and dynamic function-key bars to one authorised registry.
 */

export interface GatewayCommand {
  code: string;
  label: string;
  punjabiLabel?: string;
  module: string;
  path: string;
  shortcut?: string;
  altIndex?: number; // 1..9, 0 for Alt+0
}

export interface FunctionKeyAction {
  key: 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6' | 'F7' | 'F8' | 'F9' | 'F10' | 'F11' | 'F12' | 'Ctrl+S' | 'Esc';
  label: string;
  eventName?: string;
}

export const SGPC_GATEWAY_COMMANDS: GatewayCommand[] = [
  { code: 'HM', label: 'Dashboard', punjabiLabel: 'ਮੁੱਖ ਡੈਸ਼ਬੋਰਡ', module: 'Core', path: '/dashboard', shortcut: 'Alt+1', altIndex: 1 },
  { code: 'DB', label: 'Day Book', punjabiLabel: 'ਰੋਜ਼ਨਾਮਚਾ', module: 'Accounting', path: '/dashboard/accounts?tab=daybook', shortcut: 'Alt+2', altIndex: 2 },
  { code: 'GL', label: 'General Ledger', punjabiLabel: 'ਜਨਰਲ ਲੇਜਰ', module: 'Accounting', path: '/dashboard/accounts?tab=ledger' },
  { code: 'TB', label: 'Trial Balance', punjabiLabel: 'ਟ੍ਰਾਇਲ ਬੈਲੰਸ', module: 'Accounting', path: '/dashboard/accounts?tab=trial-balance' },
  { code: 'FC', label: 'Fee Counter', punjabiLabel: 'ਫ਼ੀਸ ਕਾਊਂਟਰ', module: 'Fee Hub', path: '/dashboard/fees', shortcut: 'Alt+3', altIndex: 3 },
  { code: 'FR', label: 'Fee Reconciliation', punjabiLabel: 'ਫ਼ੀਸ ਮਿਲਾਨ', module: 'Fee Hub', path: '/dashboard/fees?tab=verification' },
  { code: 'SC', label: 'Salary Calculator', punjabiLabel: 'ਤਨਖ਼ਾਹ ਕੈਲਕੁਲੇਟਰ', module: 'Salary Desk', path: '/dashboard/salary', shortcut: 'Alt+4', altIndex: 4 },
  { code: 'SA', label: 'Salary Audit', punjabiLabel: 'ਤਨਖ਼ਾਹ ਆਡਿਟ', module: 'Salary Desk', path: '/dashboard/salary?tab=audit' },
  { code: 'BP', label: 'Budget Preparation', punjabiLabel: 'ਬਜਟ ਤਿਆਰੀ', module: 'Budget', path: '/dashboard/budget', shortcut: 'Alt+5', altIndex: 5 },
  { code: 'AB', label: 'Approved Budget', punjabiLabel: 'ਮਨਜ਼ੂਰਸ਼ੁਦਾ ਬਜਟ', module: 'Budget', path: '/dashboard/budget?tab=approved' },
  { code: 'GR', label: 'Grant Register', punjabiLabel: 'ਗ੍ਰਾਂਟ ਰਜਿਸਟਰ', module: 'Grants', path: '/dashboard/grant', shortcut: 'Alt+6', altIndex: 6 },
  { code: 'TM', label: 'Tally Master Import', punjabiLabel: 'ਟੈਲੀ ਮਾਸਟਰ ਇੰਪੋਰਟ', module: 'Integration', path: '/dashboard/accounting-integration' },
  { code: 'TT', label: 'Tally Transaction Import', punjabiLabel: 'ਟੈਲੀ ਵਾਊਚਰ ਇੰਪੋਰਟ', module: 'Integration', path: '/dashboard/accounting-integration' },
  { code: 'BR', label: 'Bank Reconciliation', punjabiLabel: 'ਬੈਂਕ ਮਿਲਾਨ', module: 'Bank Desk', path: '/dashboard/accounts?tab=bank-reconciliation' },
  { code: 'AM', label: 'Attendance Matrix', punjabiLabel: 'ਹਾਜ਼ਰੀ ਮੈਟ੍ਰਿਕਸ', module: 'Attendance', path: '/dashboard/attendance', shortcut: 'Alt+7', altIndex: 7 },
  { code: 'AC', label: 'Academics', punjabiLabel: 'ਅਕਾਦਮਿਕ', module: 'Academics', path: '/dashboard/academics', shortcut: 'Alt+8', altIndex: 8 },
  { code: 'VL', label: 'Vehicle Logbook', punjabiLabel: 'ਵਾਹਨ ਲੌਗਬੁੱਕ', module: 'Transport', path: '/dashboard/fleet' },
  { code: 'ST', label: 'Student Management', punjabiLabel: 'ਵਿਦਿਆਰਥੀ ਪ੍ਰਬੰਧਨ', module: 'Students', path: '/dashboard/students' },
  { code: 'SF', label: 'Staff Management', punjabiLabel: 'ਅਮਲਾ ਪ੍ਰਬੰਧਨ', module: 'Staff', path: '/dashboard/staff' },
  { code: 'PR', label: 'Purchase & Store', punjabiLabel: 'ਖਰੀਦ ਅਤੇ ਸਟੋਰ', module: 'Purchase', path: '/dashboard/purchase' },
  { code: 'DP', label: 'Dispatch Archive', punjabiLabel: 'ਡਿਸਪੈਚ', module: 'Dispatch', path: '/dashboard/dispatch' },
  { code: 'AP', label: 'Approvals', punjabiLabel: 'ਮਨਜ਼ੂਰੀਆਂ', module: 'Workflows', path: '/dashboard/workflows' },
  { code: 'RC', label: 'Report Centre', punjabiLabel: 'ਰਿਪੋਰਟ ਕੇਂਦਰ', module: 'Reports', path: '/dashboard/reports', shortcut: 'Alt+9', altIndex: 9 },
  { code: 'DS', label: 'Desktop Settings', punjabiLabel: 'ਸੈਟਿੰਗਾਂ', module: 'Settings', path: '/dashboard/settings', shortcut: 'Alt+0', altIndex: 0 },
];

export const PRIMARY_RIBBON_MODULES = [
  { label: 'Home', shortcut: 'Alt+1', path: '/dashboard' },
  { label: 'Accounting', shortcut: 'Alt+2', path: '/dashboard/accounts' },
  { label: 'Fees', shortcut: 'Alt+3', path: '/dashboard/fees' },
  { label: 'Salary', shortcut: 'Alt+4', path: '/dashboard/salary' },
  { label: 'Budget', shortcut: 'Alt+5', path: '/dashboard/budget' },
  { label: 'Grants', shortcut: 'Alt+6', path: '/dashboard/grant' },
  { label: 'Attendance', shortcut: 'Alt+7', path: '/dashboard/attendance' },
  { label: 'Academics', shortcut: 'Alt+8', path: '/dashboard/academics' },
  { label: 'Reports', shortcut: 'Alt+9', path: '/dashboard/reports' },
];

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
  if (pathname.startsWith('/dashboard/budget')) {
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
  if (pathname.startsWith('/dashboard/fees')) {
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
