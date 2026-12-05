/**
 * SGPC Ledger Desktop 5.1 — Canonical Workspace Key & LRU State Store
 *
 * Implements Foundation 07 (p. 10) & Delivery 02 (p. 60):
 *  - Canonical key incorporates portal + branch + fy + route + record context.
 *  - LRU policy evicts oldest unpinned workspaces while preserving pinned workspaces
 *    and maintaining a closed-tab stack for "Restore Closed Workspace".
 *  - Revalidates and purges unauthorized tabs on branch, portal, or user change.
 *  - Persists ONLY safe navigation/view metadata (never bearer tokens, salary rows,
 *    or confidential records).
 */

import {
  SGPC_GATEWAY_COMMANDS,
  getAuthorizedCategories,
  isCommandAuthorizedForPortal,
} from './desktop-command-registry';
import type { PortalId } from './portal-registry';

export interface WorkspaceDescriptor {
  key: string;
  portalId: PortalId | 'unknown';
  branchId: string;
  financialYear: string;
  path: string;
  recordId?: string;
  label: string;
  activeSubTab?: string;
  pinned: boolean;
  dirty?: boolean;
  lastAccessedAt: number;
}

export interface ClosedWorkspaceEntry {
  descriptor: WorkspaceDescriptor;
  closedAt: number;
}

export const MAX_UNPINNED_WORKSPACES = 12;

export function buildCanonicalWorkspaceKey(parts: {
  portalId: string;
  branchId: string;
  financialYear: string;
  path: string;
  recordId?: string;
}): string {
  const cleanPortal = String(parts.portalId || 'unknown').trim().toLowerCase();
  const cleanBranch = String(parts.branchId || 'default').trim().toLowerCase();
  const cleanFy = String(parts.financialYear || '2026-2027').trim();
  const cleanPath = String(parts.path || '/dashboard').trim();
  const cleanRec = parts.recordId ? `::rec=${String(parts.recordId).trim()}` : '';
  return `${cleanPortal}|${cleanBranch}|${cleanFy}|${cleanPath}${cleanRec}`;
}

export function upsertWorkspaceLru(
  tabs: WorkspaceDescriptor[],
  incoming: Omit<WorkspaceDescriptor, 'key' | 'lastAccessedAt'>,
  maxUnpinned: number = MAX_UNPINNED_WORKSPACES
): { tabs: WorkspaceDescriptor[]; evicted: WorkspaceDescriptor[] } {
  const key = buildCanonicalWorkspaceKey(incoming);
  const now = Date.now();
  // A route can host multiple records and context variants. Match only the
  // complete canonical identity so opening another record never repurposes a tab.
  const existing = tabs.find((t) => t.key === key);

  let updated: WorkspaceDescriptor[];
  if (existing) {
    updated = tabs.map((t) =>
      t.key === existing.key
        ? {
            ...t,
            ...incoming,
            key,
            pinned: existing.pinned || incoming.pinned,
            lastAccessedAt: now,
          }
        : t
    );
  } else {
    updated = [
      ...tabs,
      {
        ...incoming,
        key,
        lastAccessedAt: now,
      },
    ];
  }

  const pinned = updated.filter((t) => t.pinned);
  const unpinned = updated.filter((t) => !t.pinned);
  const evicted: WorkspaceDescriptor[] = [];

  if (unpinned.length > maxUnpinned) {
    // Evict least-recently-used unpinned tabs that are NOT dirty first
    const sortable = [...unpinned].sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);
    const keepKeys = new Set(unpinned.map((t) => t.key));
    let remainingUnpinned = unpinned.length;
    for (const candidate of sortable) {
      if (remainingUnpinned <= maxUnpinned) break;
      if (candidate.dirty) continue;
      keepKeys.delete(candidate.key);
      evicted.push(candidate);
      remainingUnpinned--;
    }
    const keptUnpinned = unpinned.filter((t) => keepKeys.has(t.key));
    return { tabs: [...pinned, ...keptUnpinned], evicted };
  }

  return { tabs: [...pinned, ...unpinned], evicted };
}

export function closeWorkspaceTab(
  tabs: WorkspaceDescriptor[],
  targetKeyOrPath: string,
  closedStack: ClosedWorkspaceEntry[] = []
): {
  tabs: WorkspaceDescriptor[];
  closedStack: ClosedWorkspaceEntry[];
  blockedDirty: WorkspaceDescriptor | null;
} {
  const exactKeyMatch = tabs.find((t) => t.key === targetKeyOrPath);
  const pathMatches = exactKeyMatch ? [] : tabs.filter((t) => t.path === targetKeyOrPath);
  // Keep legacy path callers working only when the path identifies one tab.
  // Ambiguous paths are a no-op; closing an arbitrary record would lose context.
  const target = exactKeyMatch || (pathMatches.length === 1 ? pathMatches[0] : undefined);
  if (!target) return { tabs, closedStack, blockedDirty: null };
  if (target.dirty) {
    return { tabs, closedStack, blockedDirty: target };
  }
  const nextTabs = tabs.filter((t) => t.key !== target.key);
  const nextClosed = [{ descriptor: target, closedAt: Date.now() }, ...closedStack].slice(0, 15);
  return { tabs: nextTabs, closedStack: nextClosed, blockedDirty: null };
}

export function restoreLastClosedWorkspace(
  tabs: WorkspaceDescriptor[],
  closedStack: ClosedWorkspaceEntry[]
): { tabs: WorkspaceDescriptor[]; closedStack: ClosedWorkspaceEntry[]; restored: WorkspaceDescriptor | null } {
  if (closedStack.length === 0) {
    return { tabs, closedStack, restored: null };
  }
  const [head, ...rest] = closedStack;
  const { tabs: nextTabs } = upsertWorkspaceLru(tabs, {
    portalId: head.descriptor.portalId,
    branchId: head.descriptor.branchId,
    financialYear: head.descriptor.financialYear,
    path: head.descriptor.path,
    recordId: head.descriptor.recordId,
    label: head.descriptor.label,
    activeSubTab: head.descriptor.activeSubTab,
    pinned: head.descriptor.pinned,
    dirty: false,
  });
  return { tabs: nextTabs, closedStack: rest, restored: head.descriptor };
}

export function revalidateWorkspacesForContext(
  tabs: WorkspaceDescriptor[],
  context: { portalId: PortalId | 'unknown'; branchId: string; financialYear: string }
): { authorizedTabs: WorkspaceDescriptor[]; removedCount: number } {
  let removedCount = 0;
  const authorizedTabs: WorkspaceDescriptor[] = [];
  const allowedCategories = new Set(getAuthorizedCategories(context.portalId).map((c) => c.id));
  const rebuildContextKey = (tab: WorkspaceDescriptor): WorkspaceDescriptor => {
    const updated = {
      ...tab,
      portalId: context.portalId,
      branchId: context.branchId,
      // Financial year is workspace state. Authorization is rechecked against
      // the active portal and branch, while each tab keeps its own year.
      financialYear: tab.financialYear || context.financialYear,
    };
    return { ...updated, key: buildCanonicalWorkspaceKey(updated) };
  };

  for (const tab of tabs) {
    if (tab.branchId !== context.branchId && tab.branchId !== 'default') {
      removedCount++;
      continue;
    }
    const cleanRoute = tab.path.split('?')[0];
    if (cleanRoute === '/dashboard') {
      if (context.portalId === 'student' || context.portalId === 'unknown') {
        removedCount++;
        continue;
      }
      authorizedTabs.push(rebuildContextKey(tab));
      continue;
    }
    const matchingCmd = SGPC_GATEWAY_COMMANDS.find(
      (c) => c.path === tab.path || c.path.split('?')[0] === cleanRoute
    );
    const isAllowed = matchingCmd
      ? allowedCategories.has(matchingCmd.category) && isCommandAuthorizedForPortal(matchingCmd, context.portalId)
      : (tab.path === '/dashboard/desktop-os' || tab.path.startsWith('/dashboard/desktop-os?')) &&
        context.portalId !== 'student' &&
        context.portalId !== 'unknown';

    if (isAllowed) {
      authorizedTabs.push(rebuildContextKey(tab));
    } else {
      removedCount++;
    }
  }

  return { authorizedTabs, removedCount };
}
