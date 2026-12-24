/**
 * SGPC Ledger Desktop 5.0 — Intelligent Workspace Profiles & OS Capabilities
 */

import type { PortalId } from './portal-registry';

export interface WorkspacePresetTab {
  path: string;
  label: string;
}

export interface IntelligentWorkspaceProfile {
  id: string;
  name: string;
  punjabiName: string;
  roleTitle: string;
  description: string;
  defaultPrimaryRoute: string;
  defaultSplitRoute: string | null;
  tabs: WorkspacePresetTab[];
  allowedPortals?: PortalId[];
}

export const INTELLIGENT_WORKSPACE_PROFILES: IntelligentWorkspaceProfile[] = [
  {
    id: 'ws_accountant',
    name: 'Accountant Workspace',
    punjabiName: 'ਲੇਖਾਕਾਰ ਵਰਕਸਪੇਸ',
    roleTitle: 'Accountant',
    description: 'Tally Live Sync, vouchers, bank reconciliation, budgets & financial statements.',
    defaultPrimaryRoute: '/dashboard/accounting-integration?workspace=tally',
    defaultSplitRoute: '/dashboard/accounts',
    tabs: [
      { path: '/dashboard/accounting-integration?workspace=tally', label: 'Accounting Integration' },
      { path: '/dashboard/accounts', label: 'Account Management' },
      { path: '/dashboard/bank-reconciliation', label: 'Bank Reconciliation' },
      { path: '/dashboard/budgets', label: 'Budget Management' },
      { path: '/dashboard/reports', label: 'Report Centre' },
    ],
    allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director'],
  },
  {
    id: 'ws_cashier',
    name: 'Cashier & Fee Counter',
    punjabiName: 'ਕੈਸ਼ੀਅਰ ਅਤੇ ਫ਼ੀਸ ਕਾਊਂਟਰ',
    roleTitle: 'Cashier',
    description: 'Fee collection, verified receipts, cash-in-hand custody & bank deposits.',
    defaultPrimaryRoute: '/dashboard/fees',
    defaultSplitRoute: '/dashboard/cash-in-hand',
    tabs: [
      { path: '/dashboard/fees', label: 'Fee Counter' },
      { path: '/dashboard/cash-in-hand', label: 'Cash Custody' },
      { path: '/dashboard/reports/class-fee-summary', label: 'Class Fee Summary' },
    ],
    allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'staff'],
  },
  {
    id: 'ws_hr',
    name: 'HR & Payroll Officer',
    punjabiName: 'ਐਚ.ਆਰ ਅਤੇ ਤਨਖਾਹ ਅਫ਼ਸਰ',
    roleTitle: 'HR Officer',
    description: 'Staff directory, biometric attendance, salary desk & leave approvals.',
    defaultPrimaryRoute: '/dashboard/salary',
    defaultSplitRoute: '/dashboard/attendance',
    tabs: [
      { path: '/dashboard/staff', label: 'Staff Directory' },
      { path: '/dashboard/attendance', label: 'Attendance Management' },
      { path: '/dashboard/salary', label: 'Salary Desk' },
      { path: '/dashboard/leaves', label: 'Leave Desk' },
    ],
    allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office'],
  },
  {
    id: 'ws_exam',
    name: 'Examination In-Charge',
    punjabiName: 'ਪ੍ਰੀਖਿਆ ਇੰਚਾਰਜ',
    roleTitle: 'Examination In-charge',
    description: 'Textbook OCR, 3-panel Live A4 Paper Studio, examinations & result publication.',
    defaultPrimaryRoute: '/dashboard/examinations?tab=paper_studio',
    defaultSplitRoute: '/dashboard/examinations?tab=operations',
    tabs: [
      { path: '/dashboard/examinations', label: 'Examination Overview' },
      { path: '/dashboard/examinations?tab=paper_studio', label: 'Paper Studio 5.0' },
      { path: '/dashboard/examinations?tab=operations', label: 'Conduct & QR Admit' },
      { path: '/dashboard/examinations?tab=evaluation', label: 'Marks & Grading' },
    ],
    allowedPortals: ['branch', 'principal', 'auditor', 'secretary_education', 'assistant_director', 'head_office', 'staff'],
  },
  {
    id: 'ws_principal',
    name: 'Principal Command Workspace',
    punjabiName: 'ਪ੍ਰਿੰਸੀਪਲ ਕਮਾਂਡ ਕੇਂਦਰ',
    roleTitle: 'Principal',
    description: 'Institutional approvals, academic monitoring, fee & payroll oversight.',
    defaultPrimaryRoute: '/dashboard',
    defaultSplitRoute: '/dashboard/approvals',
    tabs: [
      { path: '/dashboard', label: 'Institutional Overview' },
      { path: '/dashboard/approvals', label: 'Approvals Inbox' },
      { path: '/dashboard/examinations', label: 'Examination Centre' },
      { path: '/dashboard/reports', label: 'Report Centre' },
    ],
    allowedPortals: ['principal', 'branch', 'auditor', 'secretary_education', 'assistant_director'],
  },
  {
    id: 'ws_auditor',
    name: 'Internal Auditor Workspace',
    punjabiName: 'ਆਡੀਟਰ ਵਰਕਸਪੇਸ',
    roleTitle: 'Auditor',
    description: 'Continuous financial verification, evidence audits, 3-way recon & objections.',
    defaultPrimaryRoute: '/dashboard/accounting-integration?workspace=tally&tab=audit-centre-5',
    defaultSplitRoute: '/dashboard/reports/internal-audit-hub',
    tabs: [
      { path: '/dashboard/accounting-integration?workspace=tally&tab=audit-centre-5', label: 'Audit Centre 5.0' },
      { path: '/dashboard/accounting-integration?workspace=tally&tab=three-way-recon', label: '3-Way Recon' },
      { path: '/dashboard/reports/internal-audit-hub', label: 'Internal Audit Hub' },
      { path: '/dashboard/auditor', label: 'Auditor Desk' },
    ],
    allowedPortals: ['auditor', 'secretary_education', 'assistant_director', 'head_office'],
  },
  {
    id: 'ws_executive',
    name: 'Executive Directorate Workspace',
    punjabiName: 'ਕਾਰਜਕਾਰੀ ਡਾਇਰੈਕਟੋਰੇਟ',
    roleTitle: 'Executive',
    description: 'Multi-institution monitoring, comparative budgets & executive sanctions.',
    defaultPrimaryRoute: '/dashboard',
    defaultSplitRoute: '/dashboard/desktop-os',
    tabs: [
      { path: '/dashboard', label: 'Multi-Institution Overview' },
      { path: '/dashboard/desktop-os', label: 'Desktop 5.0 OS Hub' },
      { path: '/dashboard/approvals', label: 'Central Sanctions' },
      { path: '/dashboard/reports', label: 'Directorate Reports' },
    ],
    allowedPortals: ['auditor', 'secretary_education', 'assistant_director', 'head_office'],
  },
];

export interface OfficeSuiteAppDef {
  id: string;
  name: string;
  description: string;
  route: string;
  desktopFeature: string;
}

export const SGPC_OFFICE_SUITE_APPS: OfficeSuiteAppDef[] = [
  { id: 'doc_studio', name: 'Document Studio', description: 'Official letters, circulars & bilingual notices with letterhead formatting.', route: '/dashboard/documents', desktopFeature: 'DOC' },
  { id: 'sheet_studio', name: 'Spreadsheet Studio', description: 'Excel-compatible institutional worksheets, Day Book & formulas.', route: '/dashboard/in-app-excel', desktopFeature: 'XL' },
  { id: 'pdf_studio', name: 'PDF & Report Studio', description: 'Live A4 preview, report customization & confidential PDF exports.', route: '/dashboard/reports', desktopFeature: 'RP' },
  { id: 'scan_centre', name: 'Scan & OCR Centre', description: 'Direct WIA scanner capture, bill OCR & PDF textbook extraction.', route: '/dashboard/purchases', desktopFeature: 'PM' },
  { id: 'print_centre', name: 'Print Queue & Thermal Counter', description: 'Laser/thermal printer selection & A4/receipt batch printing.', route: '/dashboard/fees', desktopFeature: 'FC' },
  { id: 'archive_centre', name: 'Institutional Archive', description: 'Verified correspondence, published exam snapshots & audit archive.', route: '/dashboard/letters', desktopFeature: 'DK' },
];
