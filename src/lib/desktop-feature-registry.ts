/**
 * SGPC Ledger Desktop 4.0 — Centralized Desktop Feature Registry
 *
 * Single source of truth for:
 *  - Hierarchical Top Main Menu (File, Navigate, Finance, Academics, Students,
 *    Human Resources, Operations, Approvals, Reports, Tools, Window, Help)
 *  - SGPC Explorer (Ctrl+Shift+E)
 *  - Universal Command Palette (Ctrl+K)
 *  - Contextual Toolbars & Recent / Favorite Workspaces
 */

import type { PortalId } from './portal-registry';
import {
  SGPC_GATEWAY_COMMANDS,
  isCommandAuthorizedForPortal,
  type DesktopCategoryId,
  type GatewayCommand,
} from './desktop-command-registry';

export type MainMenuGroupId =
  | 'file'
  | 'navigate'
  | 'finance'
  | 'academics'
  | 'students'
  | 'hr'
  | 'operations'
  | 'approvals'
  | 'reports'
  | 'tools'
  | 'window'
  | 'help';

export interface DesktopFeature {
  id: string;
  title: string;
  punjabiTitle?: string;
  category: MainMenuGroupId;
  parentId?: string;
  route: string;
  slideId?: string;
  tabId?: string;
  actionId?: string;
  allowedPortals?: PortalId[];
  requiredPermissions: string[];
  shortcut?: string;
  searchKeywords?: string[];
  workspaceMode: 'tab' | 'window' | 'dialog' | 'action';
  requiresOnline: boolean;
  requiresApproval?: boolean;
  requiresReauthentication?: boolean;
  module: string;
  code: string;
  implementationStatus: 'complete' | 'partial' | 'planned';
  location: string;
  requiredImprovements?: string;
}

const CATEGORY_TO_MENU: Record<DesktopCategoryId, MainMenuGroupId> = {
  home: 'navigate',
  finance: 'finance',
  planning: 'finance',
  integration: 'finance',
  fees: 'finance',
  people: 'hr',
  resources: 'operations',
  purchase: 'operations',
  transport: 'operations',
  students: 'students',
  academics: 'academics',
  examination: 'academics',
  governance: 'approvals',
  reports: 'reports',
  system: 'tools',
};

function extractTabId(path: string): string | undefined {
  const idx = path.indexOf('?tab=');
  if (idx === -1) return undefined;
  return path.slice(idx + 5).split('&')[0];
}

function commandToFeature(cmd: GatewayCommand): DesktopFeature {
  const isStudent = cmd.path.includes('student');
  const menuGroup: MainMenuGroupId = isStudent ? 'students' : CATEGORY_TO_MENU[cmd.category] || 'navigate';
  return {
    id: `feat:${cmd.code}`,
    code: cmd.code,
    title: cmd.label,
    punjabiTitle: cmd.punjabiLabel,
    category: menuGroup,
    route: cmd.path,
    slideId: cmd.path.split('?')[0],
    tabId: extractTabId(cmd.path),
    allowedPortals: cmd.allowedPortals,
    requiredPermissions: [],
    shortcut: cmd.shortcut,
    searchKeywords: [
      cmd.code,
      cmd.module,
      cmd.label,
      ...(cmd.punjabiLabel ? [cmd.punjabiLabel] : []),
      ...(cmd.keywords || []),
    ],
    workspaceMode: 'tab',
    requiresOnline: false,
    module: cmd.module,
    implementationStatus: 'complete',
    location: `src/app${cmd.path.split('?')[0]}/page.tsx`,
  };
}

export const DESKTOP_FEATURE_REGISTRY: DesktopFeature[] = [
  ...SGPC_GATEWAY_COMMANDS.map(commandToFeature),
  {
    id: 'feat:INF5',
    code: 'INF5',
    title: 'Infrastructure 5.0 Prototype Workspace',
    category: 'tools',
    route: '/dashboard/infrastructure-5',
    slideId: '/dashboard/infrastructure-5',
    allowedPortals: ['developer'],
    requiredPermissions: [],
    searchKeywords: ['INF5', 'infrastructure-5', 'infrastructure'],
    workspaceMode: 'tab',
    requiresOnline: false,
    module: 'System Infrastructure',
    implementationStatus: 'complete',
    location: 'src/app/dashboard/infrastructure-5/page.tsx',
  },
];

export const MAIN_MENU_GROUPS: Array<{ id: MainMenuGroupId; label: string; accelerator: string }> = [
  { id: 'navigate', label: 'Navigate', accelerator: 'N' },
  { id: 'finance', label: 'Finance', accelerator: 'I' },
  { id: 'academics', label: 'Academics', accelerator: 'A' },
  { id: 'students', label: 'Students', accelerator: 'U' },
  { id: 'hr', label: 'Human Resources', accelerator: 'H' },
  { id: 'operations', label: 'Operations', accelerator: 'O' },
  { id: 'approvals', label: 'Approvals', accelerator: 'P' },
  { id: 'reports', label: 'Reports', accelerator: 'R' },
];

export function getAuthorizedFeatures(portalId?: PortalId | 'unknown' | null): DesktopFeature[] {
  return DESKTOP_FEATURE_REGISTRY.filter((f) =>
    isCommandAuthorizedForPortal({ allowedPortals: f.allowedPortals }, portalId)
  );
}

export function getFeaturesByMenuGroup(
  groupId: MainMenuGroupId,
  portalId?: PortalId | 'unknown' | null
): DesktopFeature[] {
  return getAuthorizedFeatures(portalId).filter((f) => f.category === groupId);
}

export function searchDesktopFeatures(
  query: string,
  portalId?: PortalId | 'unknown' | null
): DesktopFeature[] {
  const authorized = getAuthorizedFeatures(portalId);
  const q = query.trim().toLowerCase();
  if (!q) return authorized;
  return authorized.filter(
    (f) =>
      f.title.toLowerCase().includes(q) ||
      f.code.toLowerCase().includes(q) ||
      f.module.toLowerCase().includes(q) ||
      (f.punjabiTitle && f.punjabiTitle.toLowerCase().includes(q)) ||
      (f.searchKeywords && f.searchKeywords.some((k) => k.toLowerCase().includes(q)))
  );
}

export type ShortcutLevel = 'global' | 'module' | 'contextual';

export interface DesktopShortcutEntry {
  id: string;
  level: ShortcutLevel;
  label: string;
  defaultShortcut: string;
  effectiveShortcut: string;
  module: string;
  route?: string;
  description: string;
  editable: boolean;
}

export const GLOBAL_SHORTCUTS_4_1: Omit<DesktopShortcutEntry, 'effectiveShortcut'>[] = [
  { id: 'global:keyguide', level: 'global', label: 'SGPC KeyGuide 4.1 Overlay', defaultShortcut: 'Alt', module: 'Navigation', description: 'Open visual 3-level shortcut guide', editable: false },
  { id: 'global:keyguide-editor', level: 'global', label: 'KeyGuide 4.1 Shortcut Manager', defaultShortcut: 'Ctrl+/', module: 'Navigation', description: 'Search, customize & check shortcut conflicts', editable: true },
  { id: 'global:gateway', level: 'global', label: 'Global Gateway & Record Search', defaultShortcut: 'Ctrl+K', module: 'Navigation', description: 'Jump to any module, command or record', editable: true },
  { id: 'global:explorer', level: 'global', label: 'SGPC Explorer (All Functions)', defaultShortcut: 'Ctrl+Shift+E', module: 'Navigation', description: 'Browse full Desktop Functionality Registry', editable: true },
  { id: 'global:focus', level: 'global', label: 'Toggle Focus Mode', defaultShortcut: 'Ctrl+F1', module: 'Window', description: 'Hide chrome for distraction-free data entry', editable: true },
  { id: 'global:diagnostics', level: 'global', label: 'Cloud Sync & Device Centre', defaultShortcut: 'Ctrl+Shift+D', module: 'System', description: 'Inspect Firebase, Tally, Biometric & Device Control status', editable: true },
  { id: 'global:copilot', level: 'global', label: 'SGPC Copilot', defaultShortcut: 'Ctrl+Shift+A', module: 'Desktop 6.0', route: '/dashboard/desktop-os?tab=copilot', description: 'Open permission-aware SGPC Copilot assistant', editable: true },
  { id: 'global:workspaces', level: 'global', label: 'Workspace Manager', defaultShortcut: 'Ctrl+Shift+W', module: 'Desktop 6.0', route: '/dashboard/desktop-os?tab=workspaces', description: 'Switch or save multi-tab institutional environments', editable: true },
  { id: 'global:backup', level: 'global', label: 'Backup & Disaster Recovery', defaultShortcut: 'Ctrl+Shift+B', module: 'Desktop 6.0', route: '/dashboard/desktop-os?tab=backup', description: 'Create encrypted checkpoints & verify local vault', editable: true },
  { id: 'global:reports', level: 'global', label: 'Report Centre 5.0', defaultShortcut: 'Ctrl+Shift+R', module: 'Reports', route: '/dashboard/reports', description: 'Open Central Report & Template Settings Centre', editable: true },
  { id: 'global:filters', level: 'global', label: 'Advanced Filters', defaultShortcut: 'F4', module: 'Grid / Workspace', description: 'Focus filter controls in the active module', editable: true },
  { id: 'global:switch-panel', level: 'global', label: 'Switch Active Split Panel', defaultShortcut: 'F6', module: 'Window', description: 'Move focus between main and split-screen pane', editable: true },
  { id: 'global:main-menu', level: 'global', label: 'Focus Main Menu', defaultShortcut: 'F10', module: 'Navigation', description: 'Activate top menu bar', editable: false },
  { id: 'global:lock', level: 'global', label: 'Lock Desktop Session', defaultShortcut: 'Ctrl+Shift+L', module: 'Security', description: 'Immediately lock screen without signing out', editable: true },
  { id: 'global:help', level: 'global', label: 'Operations Manual / Help', defaultShortcut: 'F1', module: 'Help', description: 'Open contextual help & operations manual', editable: false },
  { id: 'global:refresh', level: 'global', label: 'Refresh Workspace & Cache', defaultShortcut: 'F5', module: 'System', description: 'Re-sync current workspace data', editable: false },
  { id: 'global:fullscreen', level: 'global', label: 'Toggle Full Screen', defaultShortcut: 'F11', module: 'Window', description: 'Maximize desktop window', editable: false },
  { id: 'global:settings', level: 'global', label: 'Layout & Theme Studio', defaultShortcut: 'F12', module: 'System', description: 'Open context-sensitive desktop settings', editable: false },
];

export const CONTEXTUAL_SHORTCUTS_4_1: Omit<DesktopShortcutEntry, 'effectiveShortcut'>[] = [
  { id: 'ctx:edit', level: 'contextual', label: 'Edit Selected Record', defaultShortcut: 'F2', module: 'Active Form / Grid', description: 'Enter inline edit mode on active row or form', editable: true },
  { id: 'ctx:new', level: 'contextual', label: 'Create New Entry', defaultShortcut: 'F3', module: 'Active Form / Grid', description: 'Start a new voucher, receipt, exam or record', editable: true },
  { id: 'ctx:save', level: 'contextual', label: 'Save Current Document', defaultShortcut: 'Ctrl+S', module: 'Active Form / Grid', description: 'Save draft or commit active record', editable: true },
  { id: 'ctx:validate', level: 'contextual', label: 'Validate Accounting Transaction', defaultShortcut: 'F7', module: 'Accounting Management', description: 'Run double-entry & evidence validation checks', editable: true },
  { id: 'ctx:related', level: 'contextual', label: 'View Related Records', defaultShortcut: 'F8', module: 'Accounting Management', description: 'Open Transaction Relationship Explorer', editable: true },
  { id: 'ctx:preview', level: 'contextual', label: 'Document / Evidence / A4 Preview', defaultShortcut: 'F9', module: 'Active Document', description: 'Toggle print/PDF/evidence preview for active document', editable: true },
  { id: 'ctx:submit', level: 'contextual', label: 'Submit for Authorised Processing', defaultShortcut: 'Ctrl+Enter', module: 'Accounting / Approvals', description: 'Submit validated voucher or draft for approval', editable: true },
  { id: 'ctx:fetch-conn', level: 'contextual', label: 'Fetch Connector Data', defaultShortcut: 'Ctrl+Shift+F', module: 'Accounting Connectors', description: 'Trigger live fetch on active connector', editable: true },
  { id: 'ctx:print', level: 'contextual', label: 'Print Active View', defaultShortcut: 'Ctrl+P', module: 'Active Document', description: 'Open native desktop print dialog', editable: true },
  { id: 'ctx:find', level: 'contextual', label: 'Find in Active Table', defaultShortcut: 'Ctrl+F', module: 'Active Grid', description: 'Focus search filter in current workspace', editable: true },
  { id: 'ctx:back', level: 'contextual', label: 'Cancel / Step Back', defaultShortcut: 'Esc', module: 'Active Dialog', description: 'Close active overlay or cancel edit', editable: false },
];

export const ACCOUNTING_MODULE_SHORTCUTS_5_0: Omit<DesktopShortcutEntry, 'effectiveShortcut'>[] = [
  { id: 'acc:connectors', level: 'module', label: 'Open Accounting Connectors 5.0', defaultShortcut: 'Alt+C', module: 'Accounting 5.0', route: '/dashboard/accounting-integration?workspace=tally&tab=connectors-5', description: 'Open 12-bridge Accounting Connectors Control Centre', editable: true },
  { id: 'acc:mapping', level: 'module', label: 'Account Mapping Centre', defaultShortcut: 'Alt+M', module: 'Accounting 5.0', route: '/dashboard/accounting-integration?workspace=tally&tab=account-mapping', description: 'Open Master Merge & Account Mapping', editable: true },
  { id: 'acc:vouchers', level: 'module', label: 'Voucher Centre', defaultShortcut: 'Alt+V', module: 'Accounting 5.0', route: '/dashboard/accounts?tab=vouchers', description: 'Open Institutional Voucher Centre', editable: true },
  { id: 'acc:brs', level: 'module', label: '3-Way Bank Reconciliation', defaultShortcut: 'Alt+B', module: 'Accounting 5.0', route: '/dashboard/accounting-integration?workspace=tally&tab=three-way-recon', description: 'Open Tally–ERP–Bank 3-Way Reconciliation', editable: true },
  { id: 'acc:journal', level: 'module', label: 'Authoritative Journal Register', defaultShortcut: 'Alt+J', module: 'Accounting 5.0', route: '/dashboard/accounts?tab=journal', description: 'Open Authoritative Accounting Journal', editable: true },
  { id: 'acc:audit', level: 'module', label: 'Audit Centre 5.0', defaultShortcut: 'Alt+A', module: 'Accounting 5.0', route: '/dashboard/accounting-integration?workspace=tally&tab=audit-centre-5', description: 'Open 12-section Institutional Audit Centre', editable: true },
  { id: 'acc:ledger', level: 'module', label: 'General Ledger', defaultShortcut: 'Alt+L', module: 'Accounting 5.0', route: '/dashboard/accounts?tab=ledger', description: 'Open General Ledger books', editable: true },
  { id: 'acc:trial', level: 'module', label: 'Trial Balance', defaultShortcut: 'Alt+T', module: 'Accounting 5.0', route: '/dashboard/accounts?tab=trial-balance', description: 'Open Trial Balance & Financial Statements', editable: true },
];

export function getThreeLevelShortcuts(
  portalId?: PortalId | 'unknown' | null,
  customShortcuts: Record<string, string> = {}
): DesktopShortcutEntry[] {
  const authorized = getAuthorizedFeatures(portalId);
  const moduleEntries: DesktopShortcutEntry[] = authorized
    .filter((f) => Boolean(f.shortcut))
    .map((f) => {
      const id = `mod:${f.code}`;
      const defaultShortcut = String(f.shortcut);
      return {
        id,
        level: 'module' as const,
        label: f.title,
        defaultShortcut,
        effectiveShortcut: customShortcuts[id] || defaultShortcut,
        module: f.module,
        route: f.route,
        description: `Open ${f.title} (${f.route})`,
        editable: true,
      };
    });

  const mapBase = (list: Omit<DesktopShortcutEntry, 'effectiveShortcut'>[]): DesktopShortcutEntry[] =>
    list.map((item) => ({
      ...item,
      effectiveShortcut: (item.editable && customShortcuts[item.id]) || item.defaultShortcut,
    }));

  return [...mapBase(GLOBAL_SHORTCUTS_4_1), ...mapBase(ACCOUNTING_MODULE_SHORTCUTS_5_0), ...moduleEntries, ...mapBase(CONTEXTUAL_SHORTCUTS_4_1)];
}

export function detectShortcutConflicts(
  entries: DesktopShortcutEntry[]
): Array<{ shortcut: string; entries: DesktopShortcutEntry[] }> {
  const byCombo = new Map<string, DesktopShortcutEntry[]>();
  for (const entry of entries) {
    const norm = entry.effectiveShortcut.trim().toLowerCase();
    if (!norm) continue;
    const list = byCombo.get(norm) || [];
    list.push(entry);
    byCombo.set(norm, list);
  }
  return [...byCombo.entries()]
    .filter(([, list]) => list.length > 1)
    .map(([shortcut, list]) => ({ shortcut, entries: list }));
}

export function getDesktopFunctionalityRegistryReport(portalId?: PortalId | 'unknown' | null) {
  const features = getAuthorizedFeatures(portalId);
  const byCategory: Record<string, number> = {};
  for (const f of features) {
    byCategory[f.category] = (byCategory[f.category] || 0) + 1;
  }
  return {
    totalRegistered: DESKTOP_FEATURE_REGISTRY.length,
    authorizedCount: features.length,
    byCategory,
    features,
  };
}
