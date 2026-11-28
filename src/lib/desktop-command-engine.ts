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

export function dispatchDesktopAction(payload: DesktopActionPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<DesktopActionPayload>(DESKTOP_ACTION_EVENT, { detail: payload }));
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
    const onAction = (ev: Event) => {
      const detail = (ev as CustomEvent<DesktopActionPayload>).detail;
      if (!detail?.actionId) return;
      const fn = handlers[detail.actionId];
      if (typeof fn === 'function') {
        fn();
      }
    };
    window.addEventListener(DESKTOP_ACTION_EVENT, onAction);
    return () => window.removeEventListener(DESKTOP_ACTION_EVENT, onAction);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Built-in smart fallback executor when a module does not register a custom handler
 * for New / Save / Search / Print / Export so visible buttons and F-keys always work.
 */
export function runDefaultDomActionFallback(actionId: string): boolean {
  if (typeof document === 'undefined') return false;

  if (actionId === 'search') {
    const searchInput = document.querySelector<HTMLInputElement>(
      'main input[type="search"], main input[placeholder*="Search" i], main input[placeholder*="Filter" i]'
    );
    if (searchInput) {
      searchInput.focus();
      searchInput.select();
      return true;
    }
  }

  if (actionId === 'save' || actionId === 'save_draft') {
    const btn = Array.from(document.querySelectorAll<HTMLButtonElement>('main button')).find((b) => {
      if (b.disabled) return false;
      const txt = (b.textContent || '').trim().toLowerCase();
      return txt.startsWith('save') || txt.includes('save changes') || txt.includes('save draft');
    });
    if (btn) {
      btn.click();
      return true;
    }
  }

  if (actionId === 'new') {
    const btn = Array.from(document.querySelectorAll<HTMLButtonElement>('main button')).find((b) => {
      if (b.disabled) return false;
      const txt = (b.textContent || '').trim().toLowerCase();
      return (
        txt.startsWith('add ') ||
        txt.startsWith('new ') ||
        txt.startsWith('create ') ||
        txt.startsWith('record ')
      );
    });
    if (btn) {
      btn.click();
      return true;
    }
  }

  if (actionId === 'export_excel') {
    const btn = Array.from(document.querySelectorAll<HTMLButtonElement>('main button')).find((b) => {
      if (b.disabled) return false;
      const txt = (b.textContent || '').trim().toLowerCase();
      return txt.includes('excel') || txt.includes('csv') || txt.includes('export');
    });
    if (btn) {
      btn.click();
      return true;
    }
  }

  if (actionId === 'export_pdf') {
    const btn = Array.from(document.querySelectorAll<HTMLButtonElement>('main button')).find((b) => {
      if (b.disabled) return false;
      const txt = (b.textContent || '').trim().toLowerCase();
      return txt.includes('pdf');
    });
    if (btn) {
      btn.click();
      return true;
    }
  }

  return false;
}
