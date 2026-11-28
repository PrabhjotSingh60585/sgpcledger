'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  PRIMARY_RIBBON_MODULES,
  getContextualFunctionKeys,
  SGPC_GATEWAY_COMMANDS,
  type GatewayCommand,
} from '@/lib/desktop-command-registry';
import {
  loadDesktopPreferences,
  saveDesktopPreferences,
  type DesktopLayoutMode,
  type DesktopPreferences,
  type DesktopShortcutBarPosition,
  type DesktopThemePreset,
} from '@/lib/desktop-preferences';
import { SgpcGatewayDialog } from './sgpc-gateway-dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Command,
  SlidersHorizontal,
  Maximize2,
  X,
  RefreshCw,
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { cn } from '@/lib/utils';

interface WorkspaceTab {
  path: string;
  label: string;
}

export function DesktopAppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || '/dashboard';
  const { currentUser, currentUserProfile, currentBranchId } = useData();
  const { selectedFinancialYear: financialYear } = useFinancialYear();

  const userId = currentUser?.uid || currentUserProfile?.id;
  const [prefs, setPrefs] = useState<DesktopPreferences>(() => loadDesktopPreferences(userId));
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [openTabs, setOpenTabs] = useState<WorkspaceTab[]>([
    { path: pathname, label: resolveTabLabel(pathname) },
  ]);

  useEffect(() => {
    setPrefs(loadDesktopPreferences(userId));
  }, [userId]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    setOpenTabs((prev) => {
      if (prev.some((t) => t.path === pathname)) return prev;
      return [...prev, { path: pathname, label: resolveTabLabel(pathname) }].slice(-8);
    });
  }, [pathname]);

  const updatePrefs = (patch: Partial<DesktopPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveDesktopPreferences(next, userId);
      return next;
    });
  };

  const navigateTo = (path: string) => {
    if (pathname !== path) {
      router.push(path);
    }
  };

  // Global keyboard-first handler
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      // Ctrl+K -> SGPC Gateway
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGatewayOpen((o) => !o);
        return;
      }

      // Ctrl+F1 -> Toggle Accounting Focus Mode
      if ((e.ctrlKey || e.metaKey) && e.key === 'F1') {
        e.preventDefault();
        updatePrefs({
          layoutMode: prefs.layoutMode === 'focus' ? 'upper' : 'focus',
        });
        return;
      }

      // Alt+1 .. Alt+0 -> Primary Modules
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const num = Number(e.key);
        if (!Number.isNaN(num) && e.key >= '0' && e.key <= '9') {
          const match = SGPC_GATEWAY_COMMANDS.find((c) => c.altIndex === num);
          if (match) {
            e.preventDefault();
            navigateTo(match.path);
          }
          return;
        }
      }

      if (isInput) return;

      // F5 -> Refresh
      if (e.key === 'F5') {
        e.preventDefault();
        router.refresh();
        return;
      }

      // Ctrl+Tab -> Next workspace tab
      if (e.ctrlKey && e.key === 'Tab' && openTabs.length > 1) {
        e.preventDefault();
        const idx = openTabs.findIndex((t) => t.path === pathname);
        const nextTab = openTabs[(idx + 1) % openTabs.length];
        if (nextTab) navigateTo(nextTab.path);
        return;
      }

      // Ctrl+W -> Close current workspace tab
      if (e.ctrlKey && e.key.toLowerCase() === 'w' && openTabs.length > 1) {
        e.preventDefault();
        const remaining = openTabs.filter((t) => t.path !== pathname);
        setOpenTabs(remaining);
        if (remaining[0]) navigateTo(remaining[0].path);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pathname, openTabs, prefs.layoutMode]);

  const functionKeys = useMemo(() => getContextualFunctionKeys(pathname), [pathname]);

  const isDarkTheme = prefs.theme === 'dark';

  const moduleRibbon = (
    <nav
      aria-label="Desktop Module Ribbon"
      className={cn(
        'flex items-center gap-1 px-2 py-1 border-b overflow-x-auto text-xs',
        isDarkTheme
          ? 'bg-[#0B1F38] border-slate-700 text-slate-200'
          : 'bg-[#102D50] border-[#0A1E36] text-white'
      )}
    >
      <div className="flex items-center gap-1.5 pr-3 mr-1 border-r border-white/15 shrink-0">
        <span className="text-[#D4A843] font-bold text-sm">☬</span>
        <span className="font-semibold tracking-tight text-xs">SGPC Ledger Desktop</span>
      </div>

      {PRIMARY_RIBBON_MODULES.map((mod) => {
        const active =
          mod.path === '/dashboard'
            ? pathname === '/dashboard'
            : pathname.startsWith(mod.path);
        return (
          <button
            key={mod.path}
            type="button"
            onClick={() => navigateTo(mod.path)}
            className={cn(
              'px-2.5 h-7 rounded-[3px] flex items-center gap-1.5 shrink-0 transition-colors',
              active
                ? 'bg-[#2563BA] text-white font-semibold shadow-sm'
                : 'hover:bg-white/10 text-slate-200'
            )}
          >
            <span>{mod.label}</span>
            <span className="text-[10px] text-[#D4A843] font-mono">{mod.shortcut}</span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={() => setGatewayOpen(true)}
        className="ml-auto px-2.5 h-7 rounded-[3px] bg-[#D4A843] text-[#102D50] font-semibold flex items-center gap-1.5 shrink-0 hover:bg-[#e0b653]"
      >
        <Command className="h-3.5 w-3.5" />
        <span>Gateway</span>
        <span className="text-[10px] font-mono">Ctrl+K</span>
      </button>

      <button
        type="button"
        onClick={() => setPrefsOpen(true)}
        title="Desktop Preferences"
        className="px-2 h-7 rounded-[3px] hover:bg-white/10 text-slate-200 flex items-center gap-1 shrink-0"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span className="hidden xl:inline">Layout</span>
      </button>
    </nav>
  );

  const shortcutStrip = prefs.shortcutBarPosition !== 'hidden' && (
    <div
      className={cn(
        'flex items-center justify-between gap-2 px-3 py-1 text-[11px] border-t border-b overflow-x-auto',
        isDarkTheme
          ? 'bg-slate-900 border-slate-700 text-slate-200'
          : 'bg-white border-[#D5DFE9] text-[#172B45]'
      )}
    >
      <div className="flex items-center gap-1.5">
        {functionKeys.map((fk) => (
          <button
            key={fk.key}
            type="button"
            onClick={() => {
              if (fk.key === 'F5') router.refresh();
              else if (fk.key === 'Esc') router.back();
              else if (fk.eventName) window.dispatchEvent(new CustomEvent(fk.eventName));
            }}
            className="inline-flex items-center gap-1 px-2 h-6 rounded-[3px] border border-[#D5DFE9] bg-[#F1F4F8] hover:bg-[#e5ebf3] text-[#172B45] shrink-0"
          >
            <span className="font-mono font-bold text-[#102D50]">{fk.key}</span>
            <span>{fk.label}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 shrink-0 text-[10px] text-slate-500">
        <span>Alt+1..0 Modules</span>
        <span>·</span>
        <span>Ctrl+K Gateway</span>
        <span>·</span>
        <span>Ctrl+F1 Focus</span>
      </div>
    </div>
  );

  return (
    <div
      className={cn(
        'flex flex-col h-svh w-full overflow-hidden select-none',
        isDarkTheme ? 'bg-slate-950 text-slate-100' : 'bg-[#F1F4F8] text-[#172B45]'
      )}
      style={{ fontFamily: "'Segoe UI', 'Noto Sans Gurmukhi', sans-serif" }}
    >
      {/* Top Menu Bar (hidden in Focus mode) */}
      {prefs.layoutMode !== 'focus' && (
        <div
          className={cn(
            'flex items-center justify-between px-3 h-7 text-[11px] border-b',
            isDarkTheme
              ? 'bg-slate-900 border-slate-800 text-slate-300'
              : 'bg-[#0A1E36] border-[#071526] text-slate-200'
          )}
        >
          <div className="flex items-center gap-3">
            {['File', 'Edit', 'View', 'Go To', 'Data', 'Tools', 'Help'].map((menu) => (
              <button
                key={menu}
                type="button"
                onClick={() => {
                  if (menu === 'Go To') setGatewayOpen(true);
                  else if (menu === 'View' || menu === 'Tools') setPrefsOpen(true);
                }}
                className="hover:text-white transition-colors"
              >
                {menu}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Badge className="bg-white/10 text-slate-200 border-0 h-4 text-[10px]">
              FY {financialYear || '2026-27'}
            </Badge>
            <span className="text-[10px] text-[#D4A843]">v3.0 Desktop</span>
          </div>
        </div>
      )}

      {/* Upper Navigation */}
      {prefs.layoutMode === 'upper' && moduleRibbon}

      {/* Upper Shortcut Bar */}
      {prefs.layoutMode !== 'focus' && prefs.shortcutBarPosition === 'upper' && shortcutStrip}

      {/* Focus Mode Exit Pill */}
      {prefs.layoutMode === 'focus' && (
        <div className="flex items-center justify-between px-3 py-1 bg-[#102D50] text-white text-xs">
          <span className="font-semibold flex items-center gap-1.5">
            <Maximize2 className="h-3.5 w-3.5 text-[#D4A843]" />
            Accounting Focus Mode
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              className="h-6 text-[11px]"
              onClick={() => setGatewayOpen(true)}
            >
              Gateway (Ctrl+K)
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-6 text-[11px] bg-transparent text-white border-white/30"
              onClick={() => updatePrefs({ layoutMode: 'upper' })}
            >
              Exit Focus (Ctrl+F1)
            </Button>
          </div>
        </div>
      )}

      {/* Workspace Tabs */}
      {prefs.layoutMode !== 'focus' && prefs.showWorkspaceTabs && openTabs.length > 0 && (
        <div className="flex items-center gap-1 px-2 pt-1 bg-[#E6ECF4] border-b border-[#D5DFE9] overflow-x-auto">
          {openTabs.map((tab) => {
            const active = tab.path === pathname;
            return (
              <div
                key={tab.path}
                className={cn(
                  'group flex items-center gap-1.5 px-2.5 h-7 rounded-t-[4px] text-xs border border-b-0 cursor-pointer shrink-0',
                  active
                    ? 'bg-white border-[#D5DFE9] font-semibold text-[#102D50]'
                    : 'bg-[#DDE5F0] border-transparent text-slate-600 hover:bg-white/70'
                )}
                onClick={() => navigateTo(tab.path)}
              >
                <span>{tab.label}</span>
                {openTabs.length > 1 && (
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      const next = openTabs.filter((t) => t.path !== tab.path);
                      setOpenTabs(next);
                      if (active && next[0]) navigateTo(next[0].path);
                    }}
                    className="opacity-60 hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Full-Width Central Workspace (No Permanent Sidebar) */}
      <main className="flex-1 overflow-y-auto bg-white select-text p-3 md:p-4">
        {children}
      </main>

      {/* Lower Shortcut Bar */}
      {prefs.layoutMode !== 'focus' && prefs.shortcutBarPosition === 'lower' && shortcutStrip}

      {/* Lower Navigation */}
      {prefs.layoutMode === 'lower' && moduleRibbon}

      {/* Desktop Status Bar */}
      {prefs.showStatusBar && (
        <footer className="flex items-center justify-between px-3 h-6 bg-[#102D50] text-slate-200 text-[11px] border-t border-[#0A1E36] shrink-0">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Ready
            </span>
            <span>{isOnline ? 'Firebase Connected' : 'Offline Mode'}</span>
            <span>Local Engine</span>
            <span className="hidden sm:inline">Branch: {currentBranchId || 'DEFAULT'}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden md:inline">
              Role: {currentUserProfile?.role || 'User'}
            </span>
            <span>FY {financialYear || '2026-27'}</span>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="hover:text-white flex items-center gap-1"
            >
              <RefreshCw className="h-3 w-3" /> v3.0
            </button>
          </div>
        </footer>
      )}

      {/* SGPC Gateway Command Palette */}
      <SgpcGatewayDialog
        open={gatewayOpen}
        onOpenChange={setGatewayOpen}
        onSelectCommand={(cmd: GatewayCommand) => navigateTo(cmd.path)}
      />

      {/* Desktop Preferences Dialog */}
      <Dialog open={prefsOpen} onOpenChange={setPrefsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Desktop 3.0 Layout & Theme Studio</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold">Navigation Layout</div>
              <div className="grid grid-cols-3 gap-2">
                {(['upper', 'lower', 'focus'] as DesktopLayoutMode[]).map((mode) => (
                  <Button
                    key={mode}
                    size="sm"
                    variant={prefs.layoutMode === mode ? 'default' : 'outline'}
                    className="capitalize text-xs"
                    onClick={() => updatePrefs({ layoutMode: mode })}
                  >
                    {mode === 'focus' ? 'Focus Mode' : `${mode} Nav`}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold">Function-Key Shortcut Bar</div>
              <div className="grid grid-cols-3 gap-2">
                {(['lower', 'upper', 'hidden'] as DesktopShortcutBarPosition[]).map((pos) => (
                  <Button
                    key={pos}
                    size="sm"
                    variant={prefs.shortcutBarPosition === pos ? 'default' : 'outline'}
                    className="capitalize text-xs"
                    onClick={() => updatePrefs({ shortcutBarPosition: pos })}
                  >
                    {pos}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold">Theme Preset</div>
              <div className="grid grid-cols-3 gap-2">
                {(['navy', 'light', 'dark', 'slate', 'heritage', 'system'] as DesktopThemePreset[]).map(
                  (theme) => (
                    <Button
                      key={theme}
                      size="sm"
                      variant={prefs.theme === theme ? 'default' : 'outline'}
                      className="capitalize text-xs"
                      onClick={() => updatePrefs({ theme })}
                    >
                      {theme}
                    </Button>
                  )
                )}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function resolveTabLabel(path: string): string {
  const match = SGPC_GATEWAY_COMMANDS.find((c) => path.startsWith(c.path.split('?')[0]));
  if (match) return match.label;
  const seg = path.split('/').filter(Boolean).pop() || 'Dashboard';
  return seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' ');
}
