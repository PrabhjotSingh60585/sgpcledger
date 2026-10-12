import type { ShortcutConfigItem } from './types';

export const defaultShortcutConfig: ShortcutConfigItem[] = [
    { key: 'd', modifier: 'cmd_ctrl', path: '/dashboard', label: 'Dashboard' },
    { key: 's', modifier: 'cmd_ctrl', path: '/dashboard/salary', label: 'Salary Management' },
    { key: 'a', modifier: 'cmd_ctrl', path: '/dashboard/advances', label: 'Advance Management' },
    { key: 'b', modifier: 'cmd_ctrl', path: '/dashboard/bill-management', label: 'Bill Management' },
    { key: 'r', modifier: 'cmd_ctrl', path: '/dashboard/reports', label: 'Reports' },
    { key: 'h', modifier: 'cmd_ctrl', path: '/dashboard/help', label: 'Help & Guide' },
    { key: ',', modifier: 'cmd_ctrl', path: '/dashboard/settings', label: 'Settings' },
    { key: 'm', modifier: 'cmd_ctrl', action: 'toggleSidebar', label: 'Toggle Sidebar' },
    { key: 'i', modifier: 'cmd_ctrl', path: '/dashboard/inventory', label: 'Inventory Hub' },
    { key: 'g', modifier: 'cmd_ctrl', path: '/dashboard/grant', label: 'Grant Management' },
    { key: 'p', modifier: 'cmd_ctrl', path: '/dashboard/parties', label: 'Advance Beneficiaries' },
    { key: 'e', modifier: 'cmd_ctrl', path: '/dashboard/budgets', label: 'My Approved Budget' },
    { key: 'u', modifier: 'cmd_ctrl', path: '/dashboard/user-management', label: 'User Management' },
    { key: 'n', modifier: 'cmd_ctrl', path: '/dashboard/my-bank-details', label: 'My Bank Accounts' },
    { key: 'l', modifier: 'cmd_ctrl', path: '/dashboard/dispatch', label: 'Communication & Dispatch' },
    { key: 'j', modifier: 'cmd_ctrl', path: '/dashboard/brs', label: 'BRS Management' },
    { key: 'q', modifier: 'cmd_ctrl', path: '/dashboard/cheque-register', label: 'Cheque Register' },
    { key: 'k', modifier: 'cmd_ctrl', path: '/dashboard/profile', action: 'openStaffProfileUpdate', label: 'Update Staff Profile / Dossier' },
];
