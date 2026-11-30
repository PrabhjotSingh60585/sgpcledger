'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  DESKTOP_CATEGORIES,
  getModulesForCategory,
  resolveCategoryForPath,
  getContextualFunctionKeys,
  SGPC_GATEWAY_COMMANDS,
  type DesktopCategoryId,
  type GatewayCommand,
} from '@/lib/desktop-command-registry';
import {
  loadDesktopPreferences,
  saveDesktopPreferences,
  type DesktopLayoutMode,
  type DesktopPreferences,
  type DesktopScaleMode,
  type DesktopShortcutBarPosition,
  type DesktopThemePreset,
} from '@/lib/desktop-preferences';
import { SgpcGatewayDialog } from './sgpc-gateway-dialog';
import { Button } from '@/components/ui/button';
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
import { FinancialYearSelector, useFinancialYear } from '@/context/financial-year-context';
import { cn } from '@/lib/utils';

interface WorkspaceTab {
  path: string;
  label: string;
  pinned?: boolean;
}

const THEME_STYLES: Record<
  DesktopThemePreset,
  { shellBg: string; ribbonBg: string; subRibbonBg: string; statusBg: string; text: string }
> = {
  navy: {
    shellBg: 'bg-[#F1F4F8] text-[#172B45]',
    ribbonBg: 'bg-[#102D50] border-[#0A1E36] text-white',
    subRibbonBg: 'bg-[#173B66] border-[#0F2A4A] text-slate-100',
    statusBg: 'bg-[#102D50] border-[#0A1E36] text-slate-200',
    text: 'text-[#172B45]',
  },
  light: {
    shellBg: 'bg-slate-100 text-slate-900',
    ribbonBg: 'bg-white border-slate-200 text-slate-900',
    subRibbonBg: 'bg-slate-50 border-slate-200 text-slate-800',
    statusBg: 'bg-slate-200 border-slate-300 text-slate-800',
    text: 'text-slate-900',
  },
  dark: {
    shellBg: 'bg-slate-950 text-slate-100',
    ribbonBg: 'bg-[#0B1F38] border-slate-800 text-slate-100',
    subRibbonBg: 'bg-slate-900 border-slate-800 text-slate-200',
    statusBg: 'bg-slate-900 border-slate-800 text-slate-300',
    text: 'text-slate-100',
  },
  slate: {
    shellBg: 'bg-slate-200 text-slate-900',
    ribbonBg: 'bg-slate-800 border-slate-900 text-white',
    subRibbonBg: 'bg-slate-700 border-slate-800 text-slate-100',
    statusBg: 'bg-slate-800 border-slate-900 text-slate-200',
    text: 'text-slate-900',
  },
  heritage: {
    shellBg: 'bg-[#FAF6EE] text-[#2A1F0D]',
    ribbonBg: 'bg-[#102D50] border-[#D4A843]/40 text-white',
    subRibbonBg: 'bg-[#2C200E] border-[#D4A843]/30 text-[#F5E6C4]',
    statusBg: 'bg-[#102D50] border-[#D4A843]/40 text-[#F5E6C4]',
    text: 'text-[#2A1F0D]',
  },
  system: {
    shellBg: 'bg-[#F1F4F8] text-[#172B45]',
    ribbonBg: 'bg-[#102D50] border-[#0A1E36] text-white',
    subRibbonBg: 'bg-[#173B66] border-[#0F2A4A] text-slate-100',
    statusBg: 'bg-[#102D50] border-[#0A1E36] text-slate-200',
    text: 'text-[#172B45]',
  },
};

export function DesktopAppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() || '/dashboard';
  const { currentUser, currentUserProfile, currentBranchId } = useData();
  const { selectedFinancialYear } = useFinancialYear();

  const userId = currentUser?.uid || currentUserProfile?.id;
  const [prefs, setPrefs] = useState<DesktopPreferences>(() => loadDesktopPreferences(userId));
  const [previousLayoutMode, setPreviousLayoutMode] = useState<'upper' | 'lower'>('upper');
  const [activeCategory, setActiveCategory] = useState<DesktopCategoryId>(() =>
    resolveCategoryForPath(pathname)
  );
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [gatewaySearchCategory, setGatewaySearchCategory] = useState<'all' | 'features' | 'records'>('all');
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [openTabs, setOpenTabs] = useState<WorkspaceTab[]>([
    { path: pathname, label: resolveTabLabel(pathname) },
  ]);
  const [closedTabs, setClosedTabs] = useState<WorkspaceTab[]>([]);

  useEffect(() => {
    setPrefs(loadDesktopPreferences(userId));
  }, [userId]);

  useEffect(() => {
    setActiveCategory(resolveCategoryForPath(pathname));
  }, [pathname]);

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
      return [...prev, { path: pathname, label: resolveTabLabel(pathname) }].slice(-12);
    });
  }, [pathname]);

  const updatePrefs = (patch: Partial<DesktopPreferences>) => {
    setPrefs((prev) => {
      if (patch.layoutMode === 'focus' && prev.layoutMode !== 'focus') {
        setPreviousLayoutMode(prev.layoutMode);
      }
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

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGatewaySearchCategory('all');
        setGatewayOpen((o) => !o);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setGatewaySearchCategory('records');
        setGatewayOpen(true);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'F1') {
        e.preventDefault();
        updatePrefs({
          layoutMode: prefs.layoutMode === 'focus' ? previousLayoutMode : 'focus',
        });
        return;
      }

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

      if (e.key === 'F5') {
        e.preventDefault();
        router.refresh();
        return;
      }

      if (e.key === 'F12') {
        e.preventDefault();
        setPrefsOpen(true);
        return;
      }

      if (e.ctrlKey && e.key === 'Tab' && openTabs.length > 1) {
        e.preventDefault();
        const idx = openTabs.findIndex((t) => t.path === pathname);
        const step = e.shiftKey ? -1 : 1;
        const nextTab = openTabs[(idx + step + openTabs.length) % openTabs.length];
        if (nextTab) navigateTo(nextTab.path);
        return;
      }

      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 't' && closedTabs.length > 0) {
        e.preventDefault();
        const [reopened, ...rest] = closedTabs;
        setClosedTabs(rest);
        setOpenTabs((prev) => [...prev, reopened]);
        navigateTo(reopened.path);
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'w' && openTabs.length > 1) {
        e.preventDefault();
        const closing = openTabs.find((t) => t.path === pathname);
        const remaining = openTabs.filter((t) => t.path !== pathname);
        if (closing) setClosedTabs((prev) => [closing, ...prev].slice(0, 10));
        setOpenTabs(remaining);
        if (remaining[0]) navigateTo(remaining[0].path);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pathname, openTabs, closedTabs, prefs.layoutMode, previousLayoutMode]);

  const functionKeys = useMemo(() => getContextualFunctionKeys(pathname), [pathname]);
  const categoryModules = useMemo(() => getModulesForCategory(activeCategory), [activeCategory]);
  const themeTokens = THEME_STYLES[prefs.theme] ?? THEME_STYLES.navy;

  const scaleMultiplier = prefs.scaleMode === 'large' ? 'text-[15px]' : prefs.scaleMode === 'compact' ? 'text-[12px]' : 'text-[14px]';

  const twoLevelRibbon = (
    <div className="shrink-0">
      {/* Primary Category Ribbon */}
      <nav
        aria-label="Desktop Category Ribbon"
        className={cn(
          'flex items-center gap-1.5 px-3 py-1.5 border-b overflow-x-auto text-[13px]',
          themeTokens.ribbonBg
        )}
      >
        <div className="flex items-center gap-2 pr-3.5 mr-1 border-r border-white/15 shrink-0">
          <span className="text-[#D4A843] font-bold text-base">☬</span>
          <span className="font-bold tracking-tight text-sm">SGPC Ledger</span>
        </div>

        {DESKTOP_CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setActiveCategory(cat.id);
                const first = getModulesForCategory(cat.id)[0];
                if (first) navigateTo(first.path);
              }}
              className={cn(
                'px-3.5 h-9 rounded-md flex items-center gap-1.5 shrink-0 transition-colors',
                active
                  ? 'bg-[#2563BA] text-white font-semibold shadow-sm'
                  : 'hover:bg-white/10 opacity-95'
              )}
            >
              <span>{cat.label}</span>
              {cat.altIndex !== undefined && (
                <span className="text-[11px] text-[#D4A843] font-mono">Alt+{cat.altIndex}</span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => { setGatewaySearchCategory('all'); setGatewayOpen(true); }}
          className="ml-auto px-3.5 h-9 rounded-md bg-[#D4A843] text-[#102D50] font-bold flex items-center gap-2 shrink-0 hover:bg-[#e0b653]"
        >
          <Command className="h-4 w-4" />
          <span>Global Search</span>
          <span className="text-[11px] font-mono">Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={() => setPrefsOpen(true)}
          title="Desktop Preferences (F12)"
          className="px-2.5 h-9 rounded-md hover:bg-white/10 flex items-center gap-1.5 shrink-0"
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
      </nav>

      {/* Secondary Module Ribbon */}
      <nav
        aria-label="Desktop Module Ribbon"
        className={cn(
          'flex items-center gap-1.5 px-3 py-1.5 border-b overflow-x-auto text-xs',
          themeTokens.subRibbonBg
        )}
      >
        {categoryModules.map((mod) => {
          const active =
            mod.path === '/dashboard' ? pathname === '/dashboard' : pathname.startsWith(mod.path);
          return (
            <button
              key={mod.code}
              type="button"
              onClick={() => navigateTo(mod.path)}
              className={cn(
                'px-3 h-8 rounded-md flex items-center gap-2 shrink-0 transition-colors',
                active
                  ? 'bg-white text-[#102D50] font-bold shadow-xs'
                  : 'hover:bg-white/10 opacity-95'
              )}
            >
              <span className="font-mono text-[11px] opacity-75">{mod.code}</span>
              <span>{mod.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );

  const shortcutStrip = prefs.shortcutBarPosition !== 'hidden' && (
    <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs border-t border-b bg-white border-[#D5DFE9] text-[#172B45] overflow-x-auto shrink-0">
      <div className="flex items-center gap-2">
        {functionKeys.map((fk) => (
          <button
            key={fk.key}
            type="button"
            onClick={() => {
              if (fk.key === 'F5') router.refresh();
              else if (fk.key === 'Esc') router.back();
              else if (fk.eventName) window.dispatchEvent(new CustomEvent(fk.eventName));
            }}
            className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-md border border-[#D5DFE9] bg-[#F1F4F8] hover:bg-[#e5ebf3] text-[#172B45] shrink-0"
          >
            <span className="font-mono font-bold text-[#102D50]">{fk.key}</span>
            <span>{fk.label}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 shrink-0 text-[11px] text-slate-500">
        <span>Ctrl+K Gateway</span>
        <span>·</span>
        <span>F12 Preferences</span>
        <span>·</span>
        <span>Ctrl+F1 Focus</span>
      </div>
    </div>
  );

  return (
    <div
      className={cn('flex flex-col h-svh w-full overflow-hidden select-none', themeTokens.shellBg, scaleMultiplier)}
      style={{ fontFamily: "'Segoe UI', 'Noto Sans Gurmukhi', sans-serif" }}
    >
      {/* Top Menu Bar (hidden in Focus mode) */}
      {prefs.layoutMode !== 'focus' && (
        <div
          className={cn(
            'flex items-center justify-between px-3.5 h-9 text-xs border-b shrink-0',
            themeTokens.ribbonBg
          )}
        >
          <div className="flex items-center gap-4">
            {['File', 'Edit', 'View', 'Go To', 'Registers', 'Tools', 'Help'].map((menu) => (
              <button
                key={menu}
                type="button"
                onClick={() => {
                  if (menu === 'Go To' || menu === 'Registers') setGatewayOpen(true);
                  else if (menu === 'View' || menu === 'Tools') setPrefsOpen(true);
                  else if (menu === 'Help') navigateTo('/dashboard/user-manual');
                }}
                className="hover:underline font-medium transition-colors"
              >
                {menu}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <div className="origin-right">
              <FinancialYearSelector />
            </div>
            <span className="text-xs text-[#D4A843] font-bold">v4.0.3 Desktop</span>
          </div>
        </div>
      )}

      {prefs.layoutMode === 'upper' && twoLevelRibbon}
      {prefs.layoutMode !== 'focus' && prefs.shortcutBarPosition === 'upper' && shortcutStrip}

      {prefs.layoutMode === 'focus' && (
        <div className="flex items-center justify-between px-3 py-1 bg-[#102D50] text-white text-xs shrink-0">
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
              onClick={() => updatePrefs({ layoutMode: previousLayoutMode })}
            >
              Exit Focus (Ctrl+F1)
            </Button>
          </div>
        </div>
      )}

      {prefs.layoutMode !== 'focus' && prefs.showWorkspaceTabs && openTabs.length > 0 && (
        <div className="flex items-center gap-1.5 px-2.5 pt-1.5 bg-[#E6ECF4] border-b border-[#D5DFE9] overflow-x-auto shrink-0">
          {openTabs.map((tab) => {
            const active = tab.path === pathname;
            return (
              <div
                key={tab.path}
                className={cn(
                  'group flex items-center gap-2 px-3.5 h-8 rounded-t-md text-[13px] border border-b-0 cursor-pointer shrink-0',
                  active
                    ? 'bg-white border-[#D5DFE9] font-bold text-[#102D50]'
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
                      setClosedTabs((prev) => [tab, ...prev].slice(0, 10));
                      setOpenTabs(next);
                      if (active && next[0]) navigateTo(next[0].path);
                    }}
                    className="opacity-60 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <main className="flex-1 overflow-y-auto bg-white select-text p-4 md:p-5 text-[#172B45]">
        {children}
      </main>

      {prefs.layoutMode !== 'focus' && prefs.shortcutBarPosition === 'lower' && shortcutStrip}
      {prefs.layoutMode === 'lower' && twoLevelRibbon}

      {prefs.showStatusBar && (
        <footer
          className={cn(
            'flex items-center justify-between px-3.5 h-7 text-xs border-t shrink-0',
            themeTokens.statusBg
          )}
        >
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Local Engine Ready
            </span>
            <span>Network: {isOnline ? 'Online' : 'Offline'}</span>
            <span>Auth: {currentUser?.uid ? 'Signed In' : 'Guest'}</span>
            <span className="hidden sm:inline">Branch: {currentBranchId || 'DEFAULT'}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden md:inline">
              Role: {currentUserProfile?.role || 'User'}
            </span>
            <span>FY {selectedFinancialYear || '2026-27'}</span>
            <button
              type="button"
              onClick={() => router.refresh()}
              className="hover:underline flex items-center gap-1"
            >
              <RefreshCw className="h-3 w-3" /> v4.0.3
            </button>
          </div>
        </footer>
      )}

      <SgpcGatewayDialog
        open={gatewayOpen}
        onOpenChange={setGatewayOpen}
        initialCategory={gatewaySearchCategory}
        onSelectCommand={(cmd: GatewayCommand) => navigateTo(cmd.path)}
      />

      <Dialog open={prefsOpen} onOpenChange={setPrefsOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Desktop 3.1 Layout &amp; Theme Studio</DialogTitle>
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
              <div className="font-semibold">Text &amp; Box Size</div>
              <div className="grid grid-cols-3 gap-2">
                {(['compact', 'comfortable', 'large'] as DesktopScaleMode[]).map((scale) => (
                  <Button
                    key={scale}
                    size="sm"
                    variant={prefs.scaleMode === scale ? 'default' : 'outline'}
                    className="capitalize text-xs"
                    onClick={() => updatePrefs({ scaleMode: scale })}
                  >
                    {scale}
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
  const match = SGPC_GATEWAY_COMMANDS.find((c) =>
    c.path === '/dashboard' ? path === '/dashboard' : path.startsWith(c.path)
  );
  if (match) return match.label;
  const seg = path.split('/').filter(Boolean).pop() || 'Dashboard';
  return seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' ');
}
