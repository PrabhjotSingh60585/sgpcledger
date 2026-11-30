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
}

const CATEGORY_TO_MENU: Record<DesktopCategoryId, MainMenuGroupId> = {
  home: 'navigate',
  finance: 'finance',
  planning: 'finance',
  integration: 'finance',
  fees: 'finance',
  people: 'hr',
  resources: 'operations',
  transport: 'operations',
  academics: 'academics',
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
  };
}

export const DESKTOP_FEATURE_REGISTRY: DesktopFeature[] = SGPC_GATEWAY_COMMANDS.map(commandToFeature);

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
