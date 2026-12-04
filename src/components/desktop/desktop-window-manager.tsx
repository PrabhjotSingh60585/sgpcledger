'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { X, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export type DesktopOverlayKind =
  | 'confirmation'
  | 'error'
  | 'editor'
  | 'inspector'
  | 'selector'
  | 'wizard'
  | 'report'
  | 'preview'
  | 'progress'
  | 'properties';

export interface DesktopWindowEntry {
  id: string;
  title: string;
  kind: DesktopOverlayKind;
  dirty?: boolean;
  modal?: boolean;
  openedAt: number;
}

interface DesktopWindowManagerContextValue {
  windows: DesktopWindowEntry[];
  registerWindow: (entry: Omit<DesktopWindowEntry, 'openedAt'>) => void;
  unregisterWindow: (id: string) => void;
  setWindowDirty: (id: string, dirty: boolean) => void;
  topWindowId: string | null;
}

const DesktopWindowManagerContext = React.createContext<DesktopWindowManagerContextValue>({
  windows: [],
  registerWindow: () => {},
  unregisterWindow: () => {},
  setWindowDirty: () => {},
  topWindowId: null,
});

export function DesktopWindowManagerProvider({ children }: { children: React.ReactNode }) {
  const [windows, setWindows] = React.useState<DesktopWindowEntry[]>([]);

  const registerWindow = React.useCallback((entry: Omit<DesktopWindowEntry, 'openedAt'>) => {
    setWindows((prev) => {
      const filtered = prev.filter((w) => w.id !== entry.id);
      return [...filtered, { ...entry, openedAt: Date.now() }];
    });
  }, []);

  const unregisterWindow = React.useCallback((id: string) => {
    setWindows((prev) => prev.filter((w) => w.id !== id));
  }, []);

  const setWindowDirty = React.useCallback((id: string, dirty: boolean) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, dirty } : w)));
  }, []);

  const value = React.useMemo(
    () => ({
      windows,
      registerWindow,
      unregisterWindow,
      setWindowDirty,
      topWindowId: windows.length ? windows[windows.length - 1].id : null,
    }),
    [windows, registerWindow, unregisterWindow, setWindowDirty]
  );

  return (
    <DesktopWindowManagerContext.Provider value={value}>
      {children}
    </DesktopWindowManagerContext.Provider>
  );
}

export function useDesktopWindowManager() {
  return React.useContext(DesktopWindowManagerContext);
}

export interface DesktopManagedWindowProps {
  windowId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  kind?: DesktopOverlayKind;
  dirty?: boolean;
  onAttemptCloseDirty?: () => Promise<boolean> | boolean;
  maxWidthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Standard Desktop 5.1 Managed Overlay Window (Foundation 08, Visual 01):
 * - Preserves Radix accessibility, focus trap, Escape handling & focus return
 * - Fixed title bar, bounded scrollable body, sticky footer
 * - Guards dirty editors against accidental close or failed saves
 */
export function DesktopManagedWindow({
  windowId,
  open,
  onOpenChange,
  title,
  kind = 'editor',
  dirty = false,
  onAttemptCloseDirty,
  maxWidthClass = 'sm:max-w-3xl',
  footer,
  children,
}: DesktopManagedWindowProps) {
  const { registerWindow, unregisterWindow, setWindowDirty } = useDesktopWindowManager();
  const [confirmDiscardOpen, setConfirmDiscardOpen] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      registerWindow({ id: windowId, title, kind, dirty, modal: true });
      return () => unregisterWindow(windowId);
    }
    unregisterWindow(windowId);
  }, [open, windowId, title, kind, registerWindow, unregisterWindow]);

  React.useEffect(() => {
    if (open) setWindowDirty(windowId, dirty);
  }, [open, windowId, dirty, setWindowDirty]);

  const handleRequestClose = async () => {
    if (!dirty) {
      onOpenChange(false);
      return;
    }
    if (onAttemptCloseDirty) {
      const ok = await onAttemptCloseDirty();
      if (ok) onOpenChange(false);
      return;
    }
    setConfirmDiscardOpen(true);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          void handleRequestClose();
        } else {
          onOpenChange(true);
        }
      }}
    >
      <DialogContent
        className={cn(
          maxWidthClass,
          'sgpc-v6-dialog sgpc-v6-managed-window max-h-[90vh] flex flex-col p-0 overflow-hidden gap-0'
        )}
      >
        <DialogHeader className="sgpc-desktop-dialog-header shrink-0 flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-sm font-bold truncate pr-6">{title}</DialogTitle>
        </DialogHeader>

        <div className="sgpc-v6-window-body flex-1 min-h-0 overflow-y-auto px-4 py-3 text-[13px]">{children}</div>

        {confirmDiscardOpen && (
          <div className="mx-4 mb-2 rounded border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              Unsaved changes exist. Discard changes and close window?
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-[11px]"
                onClick={() => setConfirmDiscardOpen(false)}
              >
                Keep Editing
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                className="h-7 text-[11px]"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  onOpenChange(false);
                }}
              >
                Discard &amp; Close
              </Button>
            </div>
          </div>
        )}

        {footer && (
          <div className="sgpc-v6-dialog-footer shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-2">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
