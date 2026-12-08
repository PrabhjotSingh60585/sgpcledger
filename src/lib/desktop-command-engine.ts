/**
 * SGPC Ledger Desktop 3.2 — Centralized Desktop Command & Draft Protection Engine
 *
 * Bridges Menu Bar, Keyboard Shortcuts, Function-Key Strip, Gateway 3.0,
 * and SGPC KeyGuide onto a single validated execution bus.
 */

'use client';

import * as React from 'react';

export interface DesktopActionPayload {
  actionId: string;
  key?: string;
  source?: 'keyboard' | 'menu' | 'strip' | 'gateway' | 'keyguide';
  targetPath?: string;
}

const DESKTOP_ACTION_EVENT = 'sgpc:desktop-action';
const DIRTY_REGISTRY = new Map<string, { label: string; dirty: boolean }>();

const registered = new Map<string, number>();

export function dispatchDesktopAction(payload: DesktopActionPayload): boolean {
  if (typeof window === 'undefined') return false;
  return !window.dispatchEvent(new CustomEvent<DesktopActionPayload>(DESKTOP_ACTION_EVENT, { detail: payload, cancelable: true }));
}

export function setWorkspaceDirtyState(path: string, dirty: boolean, label?: string): void {
  if (!path) return;
  if (!dirty) {
    DIRTY_REGISTRY.delete(path);
  } else {
    DIRTY_REGISTRY.set(path, { label: label || path, dirty: true });
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sgpc:dirty-state-changed', { detail: { path, dirty } }));
  }
}

export function isWorkspaceDirty(path: string): boolean {
  return Boolean(DIRTY_REGISTRY.get(path)?.dirty);
}

export function getDirtyWorkspaces(): Array<{ path: string; label: string }> {
  return Array.from(DIRTY_REGISTRY.entries())
    .filter(([, v]) => v.dirty)
    .map(([path, v]) => ({ path, label: v.label }));
}

/**
 * Subscribe a module workspace to centralized desktop actions (F1-F12, Ctrl+S, Ctrl+N, Ctrl+F, etc.).
 */
export function useDesktopCommandHandlers(
  handlers: Partial<Record<string, () => void>>,
  deps: React.DependencyList = []
) {
  React.useEffect(() => {
    const actions = Object.keys(handlers).filter(key => typeof handlers[key] === 'function');
    actions.forEach(key => registered.set(key, (registered.get(key) ?? 0) + 1));
    window.dispatchEvent(new Event('sgpc:workspace-commands-changed'));
    const onAction = (ev: Event) => {
      if (ev.defaultPrevented) return;
      const detail = (ev as CustomEvent<DesktopActionPayload>).detail;
      if (!detail?.actionId) return;
      const fn = handlers[detail.actionId];
      if (typeof fn === 'function') {
        ev.preventDefault();
        fn();
      }
    };
    window.addEventListener(DESKTOP_ACTION_EVENT, onAction);
    return () => {
      window.removeEventListener(DESKTOP_ACTION_EVENT, onAction);
      actions.forEach(key => registered.set(key, (registered.get(key) ?? 1) - 1));
      window.dispatchEvent(new Event('sgpc:workspace-commands-changed'));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

const buttonPatterns: Record<string, RegExp> = {
  new: /^(add|new|create|record)\b/i,
  save: /^save(?:$| changes| record| voucher| entry| details)/i,
  save_draft: /^save (?:as )?draft\b/i,
  edit: /^edit\b/i,
  delete: /^(delete|remove)\b/i,
  export_pdf: /\bpdf\b/i,
  export_excel: /\b(excel|xlsx|spreadsheet)\b/i,
};

function activeDialog() {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][data-state="open"],[role="alertdialog"][data-state="open"]')).at(-1);
}

function workspaceControl(actionId: string): HTMLElement | undefined {
  const scope = activeDialog() ?? document.querySelector('main');
  if (!scope) return;
  if (actionId === 'search') return scope.querySelector<HTMLInputElement>('input[type="search"], input[placeholder*="Search" i], input[placeholder*="Filter" i]') ?? undefined;
  let within: Element = scope;
  if (actionId === 'edit' || actionId === 'delete') {
    const rows = Array.from(scope.querySelectorAll('tr, [role="row"], [data-workspace-record]')).filter(row =>
      row.getAttribute('aria-selected') === 'true' || row.getAttribute('data-state') === 'selected' ||
      row.querySelector('td input[type="checkbox"]:checked, td [role="checkbox"][aria-checked="true"]'));
    if (rows.length !== 1) return;
    within = rows[0];
  }
  const pattern = buttonPatterns[actionId];
  if (!pattern) return;
  const candidates = Array.from(within.querySelectorAll<HTMLButtonElement>('button:not(:disabled):not([aria-disabled="true"])')).filter(button => {
    if (!button.getClientRects().length || button.closest('[hidden],[inert],[aria-hidden="true"],[role="tabpanel"][data-state="inactive"]')) return false;
    const explicit = button.dataset.desktopAction;
    if (actionId === 'delete') return explicit === 'delete';
    return explicit ? explicit === actionId : pattern.test((button.getAttribute('aria-label') || button.title || button.textContent || '').trim());
  });
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function hasWorkspaceAction(actionId: string) {
  return typeof document !== 'undefined' &&
    ((!activeDialog() && (registered.get(actionId) ?? 0) > 0) || Boolean(workspaceControl(actionId)));
}

export function runDefaultDomActionFallback(actionId: string): boolean {
  if (typeof document === 'undefined') return false;
  const control = workspaceControl(actionId);
  if (!control) return false;
  if (control instanceof HTMLInputElement) {
    control.focus();
    control.select();
  } else control.click();
  return true;
}

export function runActiveWorkspaceAction(payload: DesktopActionPayload): boolean {
  if (typeof document === 'undefined') return false;
  if (!activeDialog() && dispatchDesktopAction(payload)) return true;
  return runDefaultDomActionFallback(payload.actionId);
}
