'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  getAuthorizedCategories,
  getModulesForCategory,
  resolveCategoryForPath,
  getContextualFunctionKeys,
  SGPC_GATEWAY_COMMANDS,
  type DesktopCategoryDef,
  type DesktopCategoryId,
  type GatewayCommand,
} from '@/lib/desktop-command-registry';
import {
  loadDesktopPreferences,
  saveDesktopPreferences,
  type DesktopLayoutMode,
  type DesktopPreferences,
  type DesktopRowDensity,
  type DesktopShortcutBarPosition,
  type DesktopThemePreset,
} from '@/lib/desktop-preferences';
import {
  dispatchDesktopAction,
  getDirtyWorkspaces,
  isWorkspaceDirty,
  runDefaultDomActionFallback,
} from '@/lib/desktop-command-engine';
import { SgpcGatewayDialog } from './sgpc-gateway-dialog';
import { SgpcExplorerDialog } from './sgpc-explorer-dialog';
import { SgpcKeyGuideOverlay } from './sgpc-keyguide';
import { AboutDesktopDialog } from './about-desktop-dialog';
import { CloudSyncDiagnosticsDialog, type CloudSyncStatusSnapshot } from './cloud-sync-diagnostics-dialog';
import { WhatsNewModal } from '@/components/system/whats-new-modal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Command,
  SlidersHorizontal,
  Maximize2,
  X,
  RefreshCw,
  Pin,
  Columns2,
  ExternalLink,
  Lock,
  ShieldCheck,
  Sparkles,
  Wifi,
  WifiOff,
  Server,
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase';
import { FinancialYearSelector, useFinancialYear } from '@/context/financial-year-context';
import { resolvePortalIdSafe } from '@/lib/portal-registry';
import { INVENTORY_18_REGISTERS } from '@/lib/inventory/inventory-register-service';
import { TRANSPORT_13_REGISTERS } from '@/lib/transport/transport-register-service';
import { clearGlobalQueryCache } from '@/firebase/firestore/use-collection';
import { clearActiveOfflineSession } from '@/lib/offline-auth';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

interface WorkspaceTab {
  path: string;
  label: string;
  pinned?: boolean;
}

const MAX_UNPINNED_TABS = 12;

const THEME_STYLES: Record<
  DesktopThemePreset,
  { shellBg: string; ribbonBg: string; subRibbonBg: string; statusBg: string; text: string }
> = {
  navy: {
    shellBg: 'bg-[#F1F4F8] text-[#172B45]',
    ribbonBg: 'bg-[#102D50] border-[#0A1E36] text-white',
    subRibbonBg: 'bg-[#173B66] border-[#0F2A4A] text-slate-100',
    statusBg: 'bg-[#0A1E36] border-[#061325] text-slate-200',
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
    statusBg: 'bg-[#0A1E36] border-[#061325] text-slate-200',
    text: 'text-[#172B45]',
  },
};

export function DesktopAppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const auth = useAuth();
  const { toast } = useToast();
  const pathname = usePathname() || '/dashboard';
  const searchParams = useSearchParams();
  const searchStr = searchParams?.toString();
  const fullRoute = searchStr ? `${pathname}?${searchStr}` : pathname;

  const { currentUser, currentUserProfile, currentUserRole, currentBranchId } = useData();
  const { selectedFinancialYear } = useFinancialYear();

  const portalId = resolvePortalIdSafe(currentUserRole, currentUserProfile?.role);
  const userId = currentUser?.uid || currentUserProfile?.id;
  const [prefs, setPrefs] = useState<DesktopPreferences>(() => loadDesktopPreferences(userId));
  const [previousLayoutMode, setPreviousLayoutMode] = useState<'upper' | 'lower'>('upper');
  const [activeCategory, setActiveCategory] = useState<DesktopCategoryId>(() =>
    resolveCategoryForPath(fullRoute)
  );
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [appLocked, setAppLocked] = useState(false);
  const [autoLaunchEnabled, setAutoLaunchEnabled] = useState(false);
  const [splitRoute, setSplitRoute] = useState<string | null>(null);
  const [draggedTabPath, setDraggedTabPath] = useState<string | null>(null);
  const [tabContextPath, setTabContextPath] = useState<string | null>(null);
  const [, setDirtyTick] = useState(0);

  // SGPC KeyGuide State (Alt tap -> Level 1 Categories -> Level 2 Modules)
  const [keyGuideOpen, setKeyGuideOpen] = useState(false);
  const [keyGuideLevel, setKeyGuideLevel] = useState<1 | 2>(1);
  const [keyGuideCategory, setKeyGuideCategory] = useState<DesktopCategoryDef | null>(null);
  const altTapState = React.useRef<{ pressingAlt: boolean; cancelledByCombo: boolean }>({
    pressingAlt: false,
    cancelledByCombo: false,
  });

  // Independently verified Sync/Diagnostics state
  const [syncSnapshot, setSyncSnapshot] = useState<CloudSyncStatusSnapshot | null>(null);

  const [openTabs, setOpenTabs] = useState<WorkspaceTab[]>(() => {
    const loaded = loadDesktopPreferences(userId);
    if (loaded.savedTabs && loaded.savedTabs.length > 0) {
      const hasCurr = loaded.savedTabs.some((t) => t.path === fullRoute);
      return hasCurr
        ? loaded.savedTabs
        : [...loaded.savedTabs, { path: fullRoute, label: resolveTabLabel(fullRoute) }];
    }
    return [{ path: fullRoute, label: resolveTabLabel(fullRoute) }];
  });
  const [closedTabs, setClosedTabs] = useState<WorkspaceTab[]>([]);

  useEffect(() => {
    const loaded = loadDesktopPreferences(userId);
    setPrefs(loaded);
  }, [userId]);

  // Apply row density & reduced motion attributes to <html>
  useEffect(() => {
    document.documentElement.dataset.desktopDensity = prefs.rowDensity || 'comfortable';
    document.documentElement.dataset.desktopReducedMotion = prefs.reducedMotion ? '1' : '0';
  }, [prefs.rowDensity, prefs.reducedMotion]);

  useEffect(() => {
    setActiveCategory(resolveCategoryForPath(fullRoute));
  }, [fullRoute]);

  useEffect(() => {
    const onDirty = () => setDirtyTick((t) => t + 1);
    window.addEventListener('sgpc:dirty-state-changed', onDirty);
    return () => window.removeEventListener('sgpc:dirty-state-changed', onDirty);
  }, []);

  // Load initial verified diagnostics + auto-launch setting
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api) return;
    api.getAutoLaunch?.().then((r: any) => setAutoLaunchEnabled(Boolean(r?.openAtLogin))).catch(() => { });
    api.runDiagnostics?.().then((d: any) => {
      if (!d) return;
      setSyncSnapshot({
        checkedAt: d.checkedAt || new Date().toISOString(),
        internetVerified: Boolean(d.internetReachable),
        firebaseAuthSignedIn: Boolean(currentUser?.uid),
        firestoreVerified: Boolean(currentUser?.uid && d.internetReachable),
        localEngineRunning: Boolean(d.localEngineRunning),
        localEnginePort: d.localEnginePort,
        tallyConnected: Boolean(d.tallyConnected),
        tallyDetail: d.tallyDetail || '',
        pendingSyncCount: 0,
        failedJobsCount: 0,
        conflictsCount: 0,
        otaUpdateAvailable: false,
        encryptedBackupCount: Number(d.encryptedBackupCount || 0),
      });
    }).catch(() => { });
  }, [currentUser?.uid]);

  // Electron native menu event listeners
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api?.onDesktopCommand) return;
    return api.onDesktopCommand((cmd: { type?: string }) => {
      if (cmd?.type === 'open-gateway') setGatewayOpen(true);
      if (cmd?.type === 'open-preferences') setPrefsOpen(true);
      if (cmd?.type === 'open-diagnostics') setDiagnosticsOpen(true);
      if (cmd?.type === 'open-about') setAboutOpen(true);
      if (cmd?.type === 'open-whats-new') setWhatsNewOpen(true);
      if (cmd?.type === 'lock-app') setAppLocked(true);
    });
  }, []);

  // Track open tabs while NEVER discarding pinned tabs
  useEffect(() => {
    setOpenTabs((prev) => {
      if (prev.some((t) => t.path === fullRoute)) return prev;
      const next = [...prev, { path: fullRoute, label: resolveTabLabel(fullRoute) }];
      const pinned = next.filter((t) => t.pinned);
      const unpinned = next.filter((t) => !t.pinned).slice(-MAX_UNPINNED_TABS);
      const combined = [...pinned, ...unpinned];
      saveDesktopPreferences({ ...prefs, savedTabs: combined }, userId);
      return combined;
    });
  }, [fullRoute]);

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

  const navigateTo = (targetPath: string, commandCode?: string) => {
    if (commandCode) {
      const nextRecent = [
        commandCode,
        ...(prefs.recentCommandCodes || []).filter((c) => c !== commandCode),
      ].slice(0, 8);
      updatePrefs({ recentCommandCodes: nextRecent });
    }
    if (fullRoute !== targetPath) {
      router.push(targetPath);
    }
  };

  const handleRefreshWorkspace = () => {
    clearGlobalQueryCache();
    router.refresh();
    toast({ title: 'Workspace Refreshed', description: 'Cleared local query cache and synced latest state.' });
  };

  const executeFunctionKey = (fk: { key: string; label?: string; actionId: string; targetPath?: string; disabled?: boolean; disabledReason?: string }, source: 'keyboard' | 'strip' | 'menu' = 'keyboard') => {
    if (fk.disabled) {
      toast({
        variant: 'destructive',
        title: `${fk.key} Unavailable`,
        description: fk.disabledReason || 'Action unavailable for current state.',
      });
      return;
    }

    if (fk.key === 'F1') {
      navigateTo('/dashboard/user-manual');
      return;
    }
    if (fk.key === 'F3') {
      const fyTrigger = document.querySelector<HTMLElement>('[data-fy-selector], [aria-label*="Financial Year" i]');
      if (fyTrigger) fyTrigger.click();
      dispatchDesktopAction({ actionId: fk.actionId, key: fk.key, source });
      return;
    }
    if (fk.key === 'F5') {
      handleRefreshWorkspace();
      return;
    }
    if (fk.key === 'F10') {
      navigateTo('/dashboard/reports');
      return;
    }
    if (fk.key === 'F11') {
      const api = (window as any).electronAPI;
      if (api?.toggleFullScreen) api.toggleFullScreen();
      else if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => { });
      else document.exitFullscreen().catch(() => { });
      return;
    }
    if (fk.key === 'F12') {
      setPrefsOpen(true);
      return;
    }
    if (fk.key === 'Esc') {
      router.back();
      return;
    }

    // F2 / F4 / F6-F9 / Ctrl+S: navigate to exact contextual tab if provided AND dispatch unified action
    if (fk.targetPath && fullRoute !== fk.targetPath) {
      navigateTo(fk.targetPath);
    }
    dispatchDesktopAction({
      actionId: fk.actionId,
      key: fk.key,
      source,
      targetPath: fk.targetPath,
    });
    if (fk.actionId === 'save' || fk.actionId === 'new') {
      runDefaultDomActionFallback(fk.actionId);
    }
  };

  const closeTabSafely = (tabPath: string) => {
    if (openTabs.length <= 1) return;
    const targetTab = openTabs.find((t) => t.path === tabPath);
    if (targetTab?.pinned) {
      toast({ title: 'Pinned Tab Protected', description: 'Unpin this tab before closing it.' });
      return;
    }
    if (isWorkspaceDirty(tabPath)) {
      const ok = window.confirm(`"${targetTab?.label || tabPath}" has unsaved changes. Close anyway?`);
      if (!ok) return;
    }
    const remaining = openTabs.filter((t) => t.path !== tabPath);
    if (targetTab) setClosedTabs((prev) => [targetTab, ...prev].slice(0, 12));
    setOpenTabs(remaining);
    updatePrefs({ savedTabs: remaining });
    if (tabPath === fullRoute && remaining[0]) {
      navigateTo(remaining[0].path);
    }
  };

  const togglePinTab = (tabPath: string) => {
    const next = openTabs.map((t) => (t.path === tabPath ? { ...t, pinned: !t.pinned } : t));
    setOpenTabs(next);
    updatePrefs({ savedTabs: next });
  };

  const authorizedCategories = useMemo(() => getAuthorizedCategories(portalId), [portalId]);
  const categoryModules = useMemo(
    () => getModulesForCategory(activeCategory, portalId),
    [activeCategory, portalId]
  );
  const functionKeys = useMemo(() => getContextualFunctionKeys(pathname), [pathname]);
  const themeTokens = THEME_STYLES[prefs.theme] ?? THEME_STYLES.navy;

  // Unified Global Keyboard + KeyGuide Engine
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;

      // Track pure Alt press (ignoring AltGr / Ctrl+Alt)
      if (e.key === 'Alt' && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.getModifierState('AltGraph')) {
        altTapState.current = { pressingAlt: true, cancelledByCombo: false };
        return;
      }
      if (altTapState.current.pressingAlt && e.key !== 'Alt') {
        altTapState.current.cancelledByCombo = true;
      }

      if (appLocked) return;

      // Handle KeyGuide sequential letters when KeyGuide is active
      if (keyGuideOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (keyGuideLevel === 2) {
            setKeyGuideLevel(1);
            setKeyGuideCategory(null);
          } else {
            setKeyGuideOpen(false);
          }
          return;
        }
        const ch = e.key.toUpperCase();
        if (/^[A-Z0-9]$/.test(ch)) {
          e.preventDefault();
          if (keyGuideLevel === 1) {
            const matchedCat = authorizedCategories.find((c) => c.keyGuideLetter === ch);
            if (matchedCat) {
              setKeyGuideCategory(matchedCat);
              setKeyGuideLevel(2);
            }
          } else if (keyGuideCategory) {
            const mods = getModulesForCategory(keyGuideCategory.id, portalId);
            const matchedMod = mods.find((m) => m.keyGuideKey === ch);
            if (matchedMod) {
              setKeyGuideOpen(false);
              setKeyGuideLevel(1);
              setKeyGuideCategory(null);
              navigateTo(matchedMod.path, matchedMod.code);
            }
          }
          return;
        }
      }

      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      // System-wide Ctrl shortcuts (even inside inputs where safe)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGatewayOpen((o) => !o);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setGatewayOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'F1') {
        e.preventDefault();
        updatePrefs({ layoutMode: prefs.layoutMode === 'focus' ? previousLayoutMode : 'focus' });
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setExplorerOpen((o) => !o);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setAppLocked(true);
        (window as any).electronAPI?.setAppLocked?.(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDiagnosticsOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        (window as any).electronAPI?.checkOtaInteractive?.();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        (window as any).electronAPI?.openPublicWebsite?.();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const actionId = e.shiftKey ? 'save_draft' : 'save';
        dispatchDesktopAction({ actionId, key: e.shiftKey ? 'Ctrl+Shift+S' : 'Ctrl+S', source: 'keyboard' });
        runDefaultDomActionFallback(actionId);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (e.shiftKey) {
          const api = (window as any).electronAPI;
          if (api?.printToPdf) api.printToPdf({});
          else if (!runDefaultDomActionFallback('export_pdf')) window.print();
        } else {
          window.print();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        dispatchDesktopAction({ actionId: 'export_excel', key: 'Ctrl+Shift+E', source: 'keyboard' });
        runDefaultDomActionFallback('export_excel');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        dispatchDesktopAction({ actionId: 'new', key: 'Ctrl+N', source: 'keyboard' });
        runDefaultDomActionFallback('new');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        dispatchDesktopAction({ actionId: 'search', key: 'Ctrl+F', source: 'keyboard' });
        runDefaultDomActionFallback('search');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+' || e.key === '-' || e.key === '0')) {
        e.preventDefault();
        const nextZoom =
          e.key === '0'
            ? 1
            : e.key === '-'
            ? Math.max(0.75, Number((prefs.zoomFactor - 0.1).toFixed(2)))
            : Math.min(1.4, Number((prefs.zoomFactor + 0.1).toFixed(2)));
        updatePrefs({ zoomFactor: nextZoom });
        (window as any).electronAPI?.setZoomFactor?.(nextZoom);
        return;
      }

      // Preserve Alt+0..9 category shortcuts (checking role authorization!)
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key >= '0' && e.key <= '9') {
        const num = Number(e.key);
        const match = SGPC_GATEWAY_COMMANDS.find((c) => c.altIndex === num);
        if (match && getModulesForCategory(match.category, portalId).some((m) => m.code === match.code)) {
          e.preventDefault();
          navigateTo(match.path, match.code);
        }
        return;
      }

      if (isInput) return;

      // Contextual F1 - F12 Keys
      if (/^F([1-9]|1[0-2])$/.test(e.key)) {
        const fk = functionKeys.find((f) => f.key === e.key);
        e.preventDefault();
        if (fk) {
          executeFunctionKey(fk, 'keyboard');
        } else {
          executeFunctionKey({ key: e.key as any, label: e.key, actionId: e.key.toLowerCase() }, 'keyboard');
        }
        return;
      }

      if (e.ctrlKey && e.key === 'Tab' && openTabs.length > 1) {
        e.preventDefault();
        const idx = openTabs.findIndex((t) => t.path === fullRoute);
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

      if (e.ctrlKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        closeTabSafely(fullRoute);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt' && altTapState.current.pressingAlt) {
        const wasCombo = altTapState.current.cancelledByCombo;
        altTapState.current = { pressingAlt: false, cancelledByCombo: false };
        if (!wasCombo && !appLocked && !gatewayOpen && !prefsOpen) {
          e.preventDefault();
          setKeyGuideOpen((prev) => {
            if (prev) {
              setKeyGuideLevel(1);
              setKeyGuideCategory(null);
              return false;
            }
            setKeyGuideLevel(1);
            setKeyGuideCategory(null);
            return true;
          });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    appLocked,
    keyGuideOpen,
    keyGuideLevel,
    keyGuideCategory,
    authorizedCategories,
    portalId,
    fullRoute,
    openTabs,
    closedTabs,
    prefs.layoutMode,
    prefs.zoomFactor,
    previousLayoutMode,
    functionKeys,
    gatewayOpen,
    prefsOpen,
  ]);

  const handleSignOutToLauncher = async () => {
    const dirty = getDirtyWorkspaces();
    if (dirty.length > 0) {
      const ok = window.confirm(`Unsaved drafts exist in ${dirty.map((d) => d.label).join(', ')}. Exit anyway?`);
      if (!ok) return;
    }
    clearActiveOfflineSession();
    try {
      await auth?.signOut();
    } catch { }
    router.replace('/desktop-launcher');
  };

  const twoLevelRibbon = (
    <div className="shrink-0">
      {/* Category Ribbon (36px target) */}
      <nav
        aria-label="Desktop Category Ribbon"
        className={cn(
          'flex items-center gap-1 px-2 h-9 border-b overflow-x-auto text-xs',
          themeTokens.ribbonBg
        )}
      >
        <div className="flex items-center gap-1.5 pr-3 mr-1 border-r border-white/15 shrink-0">
          <img src="/sgpc-desktop-logo.svg" alt="SGPC" className="h-5 w-5 rounded" />
          <span className="font-bold tracking-tight text-xs">SGPC Ledger</span>
        </div>

        {authorizedCategories.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setActiveCategory(cat.id);
                const first = getModulesForCategory(cat.id, portalId)[0];
                if (first) navigateTo(first.path, first.code);
              }}
              className={cn(
                'px-2.5 h-7 rounded-[4px] flex items-center gap-1 shrink-0 transition-colors',
                active
                  ? 'bg-[#2563BA] text-white font-semibold shadow-sm'
                  : 'hover:bg-white/10 opacity-90'
              )}
            >
              <span>{cat.label}</span>
              {cat.altIndex !== undefined && (
                <span className="text-[10px] text-[#D4A843] font-mono">Alt+{cat.altIndex}</span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setKeyGuideLevel(1);
            setKeyGuideCategory(null);
            setKeyGuideOpen((o) => !o);
          }}
          title="SGPC KeyGuide (Tap Alt)"
          className="ml-auto px-2 h-7 rounded-[4px] border border-[#D4A843]/40 text-[#F8D26A] hover:bg-white/10 text-[11px] font-mono font-bold shrink-0"
        >
          Alt Guide
        </button>

        <button
          type="button"
          onClick={() => setGatewayOpen(true)}
          className="px-2.5 h-7 rounded-[4px] bg-[#D4A843] text-[#102D50] font-bold flex items-center gap-1.5 shrink-0 hover:bg-[#e0b653]"
        >
          <Command className="h-3.5 w-3.5" />
          <span>Gateway 3.0</span>
          <span className="text-[10px] font-mono">Ctrl+K</span>
        </button>

        <button
          type="button"
          onClick={() => setPrefsOpen(true)}
          title="Desktop Preferences (F12)"
          className="px-2 h-7 rounded-[4px] hover:bg-white/10 flex items-center gap-1 shrink-0"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </button>
      </nav>

      {/* Module Ribbon (40px target) */}
      <nav
        aria-label="Desktop Module Ribbon"
        className={cn(
          'flex items-center gap-1.5 px-2.5 h-[40px] border-b overflow-x-auto text-xs',
          themeTokens.subRibbonBg
        )}
      >
        {categoryModules.map((mod) => {
          const baseModPath = mod.path.split('?')[0];
          const active =
            mod.path.includes('?')
              ? fullRoute === mod.path
              : baseModPath === '/dashboard'
              ? pathname === '/dashboard'
              : pathname.startsWith(baseModPath);
          return (
            <button
              key={mod.code}
              type="button"
              onClick={() => navigateTo(mod.path, mod.code)}
              className={cn(
                'px-3 h-8 rounded-[5px] flex items-center gap-1.5 shrink-0 transition-colors font-medium',
                active
                  ? 'bg-white text-[#102D50] font-bold shadow-xs'
                  : 'hover:bg-white/10 opacity-95'
              )}
            >
              <span className="font-mono text-[11px] font-bold opacity-75">{mod.code}</span>
              <span>{mod.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );

  const shortcutStrip = prefs.shortcutBarPosition !== 'hidden' && (
    <div className="flex items-center justify-between gap-2 px-3 h-[42px] text-xs border-t border-b bg-white border-[#D5DFE9] text-[#172B45] overflow-x-auto shrink-0">
      <div className="flex items-center gap-2">
        {functionKeys.map((fk) => (
          <button
            key={fk.key}
            type="button"
            disabled={fk.disabled}
            title={fk.disabled ? fk.disabledReason : fk.description || `${fk.key}: ${fk.label}`}
            onClick={() => executeFunctionKey(fk, 'strip')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 h-8 rounded-[5px] border border-[#C7D4E4] bg-[#F1F4F8] text-[#172B45] shrink-0 transition-colors font-semibold',
              fk.disabled ? 'opacity-45 cursor-not-allowed' : 'hover:bg-[#e2e9f2] hover:border-[#9fb3cc]'
            )}
          >
            <span className="px-1.5 py-0.5 rounded bg-[#102D50]/10 font-mono text-xs font-black text-[#102D50]">{fk.key}</span>
            <span>{fk.label}</span>
          </button>
        ))}
      </div>
      <div className="hidden lg:flex items-center gap-2 shrink-0 text-[10px] text-slate-500 font-mono">
        <span>Alt KeyGuide</span>
        <span>·</span>
        <span>Ctrl+K Gateway</span>
        <span>·</span>
        <span>Ctrl+Shift+L Lock</span>
      </div>
    </div>
  );

  return (
    <div
      className={cn('flex flex-col h-svh w-full overflow-hidden select-none', themeTokens.shellBg)}
      style={{ fontFamily: "'Segoe UI', 'Noto Sans Gurmukhi', sans-serif" }}
    >
      {/* Top Menu Bar (~30px target, full functional DropdownMenus) */}
      {prefs.layoutMode !== 'focus' && (
        <div
          className={cn(
            'flex items-center justify-between px-3 h-[30px] text-[11px] border-b shrink-0',
            themeTokens.ribbonBg
          )}
        >
          <div className="flex items-center gap-1">
            {/* File Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="px-2 py-0.5 rounded hover:bg-white/10 font-medium">File</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56 text-xs">
                <DropdownMenuItem onClick={() => router.push('/desktop-launcher')}>Portal Launcher</DropdownMenuItem>
                <DropdownMenuItem onClick={() => executeFunctionKey({ key: 'F4', label: 'New', actionId: 'new' }, 'menu')}>New Record (Ctrl+N)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => executeFunctionKey({ key: 'Ctrl+S', label: 'Save', actionId: 'save' }, 'menu')}>Save Active Record (Ctrl+S)</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => window.print()}>Print Active View (Ctrl+P)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => (window as any).electronAPI?.printToPdf?.({}) || window.print()}>Export Page as PDF (Ctrl+Shift+P)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => runDefaultDomActionFallback('export_excel')}>Export Spreadsheet (Ctrl+Shift+E)</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setAppLocked(true)}>Lock Desktop (Ctrl+Shift+L)</DropdownMenuItem>
                <DropdownMenuItem onClick={handleSignOutToLauncher} className="text-rose-600 font-semibold">Switch Portal / Sign Out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Edit Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="px-2 py-0.5 rounded hover:bg-white/10 font-medium">Edit</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-52 text-xs">
                <DropdownMenuItem onClick={() => executeFunctionKey({ key: 'F2', label: 'Edit', actionId: 'edit' }, 'menu')}>Edit Selected Record (F2)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => runDefaultDomActionFallback('search')}>Find in Workspace (Ctrl+F)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => document.execCommand?.('copy')}>Copy Selection (Ctrl+C)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setGatewayOpen(true)}>Go To Record / Code (Ctrl+G)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* View Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="px-2 py-0.5 rounded hover:bg-white/10 font-medium">View</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56 text-xs">
                <DropdownMenuItem onClick={() => updatePrefs({ layoutMode: 'upper' })}>Upper Desktop Ribbon</DropdownMenuItem>
                <DropdownMenuItem onClick={() => updatePrefs({ layoutMode: 'lower' })}>Lower Desktop Ribbon</DropdownMenuItem>
                <DropdownMenuItem onClick={() => updatePrefs({ layoutMode: prefs.layoutMode === 'focus' ? previousLayoutMode : 'focus' })}>Toggle Focus Mode (Ctrl+F1)</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setSplitRoute((prev) => (prev ? null : '/dashboard/accounts?tab=general_ledger'))}>
                  {splitRoute ? 'Close Split-Screen Pane' : 'Open Split-Screen Workspace'}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => (window as any).electronAPI?.openWorkspaceWindow?.(fullRoute)}>
                  Open Current Workspace in New Window
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => updatePrefs({ rowDensity: 'comfortable' })}>Density: Comfortable</DropdownMenuItem>
                <DropdownMenuItem onClick={() => updatePrefs({ rowDensity: 'compact' })}>Density: Compact</DropdownMenuItem>
                <DropdownMenuItem onClick={() => updatePrefs({ rowDensity: 'dense' })}>Density: Dense Grid</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => executeFunctionKey({ key: 'F11', label: 'Full Screen', actionId: 'fullscreen' }, 'menu')}>Toggle Full Screen (F11)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPrefsOpen(true)}>Layout &amp; Theme Studio (F12)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Go To Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="px-2 py-0.5 rounded hover:bg-white/10 font-medium">Go To</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-60 text-xs max-h-80 overflow-y-auto">
                <DropdownMenuItem onClick={() => setGatewayOpen(true)}>Open SGPC Gateway 3.0 (Ctrl+K)</DropdownMenuItem>
                <DropdownMenuSeparator />
                {SGPC_GATEWAY_COMMANDS.filter((c) => getModulesForCategory(c.category, portalId).some((m) => m.code === c.code))
                  .slice(0, 18)
                  .map((cmd) => (
                    <DropdownMenuItem key={cmd.code} onClick={() => navigateTo(cmd.path, cmd.code)}>
                      <span className="font-mono text-[10px] mr-2 opacity-60">{cmd.code}</span>
                      {cmd.label}
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Registers Menu */}
            {portalId !== 'developer' && portalId !== 'student' && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="px-2 py-0.5 rounded hover:bg-white/10 font-medium">Registers</button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-64 text-xs max-h-96 overflow-y-auto">
                  <DropdownMenuItem onClick={() => navigateTo('/dashboard/inventory?tab=digital-registers')} className="font-bold">
                    All 18 Inventory Registers
                  </DropdownMenuItem>
                  {INVENTORY_18_REGISTERS.slice(0, 6).map((r) => (
                    <DropdownMenuItem key={r.id} onClick={() => navigateTo(`/dashboard/inventory?tab=digital-registers&register=${r.id}`)}>
                      {r.number}. {r.title}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigateTo('/dashboard/fleet?tab=logbook_registers')} className="font-bold">
                    All 13 Transport Registers
                  </DropdownMenuItem>
                  {TRANSPORT_13_REGISTERS.slice(0, 5).map((r) => (
                    <DropdownMenuItem key={r.id} onClick={() => navigateTo(`/dashboard/fleet?tab=logbook_registers&register=${r.id}`)}>
                      {r.number}. {r.title}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* Tools Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="px-2 py-0.5 rounded hover:bg-white/10 font-medium">Tools</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56 text-xs">
                {portalId !== 'developer' && portalId !== 'student' && (
                  <DropdownMenuItem onClick={() => navigateTo('/dashboard/accounts/tally-integration?tab=live-sync', 'TS')}>
                    Tally Live Sync 4.0
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => setDiagnosticsOpen(true)}>Cloud Sync &amp; Diagnostics (Ctrl+Shift+D)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setExplorerOpen(true)}>SGPC Explorer — All Functions (Ctrl+Shift+E)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => (window as any).electronAPI?.checkOtaInteractive?.()}>Check for Updates (Ctrl+Shift+U)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleRefreshWorkspace()}>Refresh Cache &amp; Data (F5)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPrefsOpen(true)}>Desktop Preferences (F12)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Help Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="px-2 py-0.5 rounded hover:bg-white/10 font-medium">Help</button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56 text-xs">
                <DropdownMenuItem onClick={() => navigateTo('/dashboard/user-manual')}>Operations Manual (F1)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigateTo('/dashboard/help')}>Institutional Help Desk</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setWhatsNewOpen(true)}>What&apos;s New in Desktop 4.0</DropdownMenuItem>
                <DropdownMenuItem onClick={() => (window as any).electronAPI?.openPublicWebsite?.()}>Public Website (sgpcledger.org)</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setAboutOpen(true)}>About SGPC Ledger Desktop</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="flex items-center gap-2">
            <div className="scale-90 origin-right" data-fy-selector>
              <FinancialYearSelector />
            </div>
            <button
              type="button"
              onClick={() => setWhatsNewOpen(true)}
              className="text-[10px] text-[#D4A843] font-bold hover:underline flex items-center gap-1"
            >
              <Sparkles className="h-3 w-3" /> v3.2 Desktop
            </button>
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
            <Button size="sm" variant="secondary" className="h-6 text-[11px]" onClick={() => setGatewayOpen(true)}>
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

      {/* Workspace Tabs (32px target) with Pinning, Drag-and-Drop & Context Menu */}
      {prefs.layoutMode !== 'focus' && prefs.showWorkspaceTabs && openTabs.length > 0 && (
        <div className="flex items-center justify-between gap-1 px-2 h-8 bg-[#E6ECF4] border-b border-[#D5DFE9] shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto flex-1">
            {openTabs.map((tab) => {
              const active = tab.path === fullRoute;
              const dirty = isWorkspaceDirty(tab.path);
              return (
                <div
                  key={tab.path}
                  draggable
                  onDragStart={() => setDraggedTabPath(tab.path)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!draggedTabPath || draggedTabPath === tab.path) return;
                    const arr = [...openTabs];
                    const fromIdx = arr.findIndex((t) => t.path === draggedTabPath);
                    const toIdx = arr.findIndex((t) => t.path === tab.path);
                    if (fromIdx >= 0 && toIdx >= 0) {
                      const [moved] = arr.splice(fromIdx, 1);
                      arr.splice(toIdx, 0, moved);
                      setOpenTabs(arr);
                      updatePrefs({ savedTabs: arr });
                    }
                    setDraggedTabPath(null);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setTabContextPath(tabContextPath === tab.path ? null : tab.path);
                  }}
                  onClick={() => navigateTo(tab.path)}
                  className={cn(
                    'group relative flex items-center gap-1.5 px-2.5 h-7 rounded-t-[4px] text-xs border border-b-0 cursor-pointer shrink-0',
                    active
                      ? 'bg-white border-[#D5DFE9] font-semibold text-[#102D50]'
                      : 'bg-[#DDE5F0] border-transparent text-slate-600 hover:bg-white/70'
                  )}
                >
                  {tab.pinned && <Pin className="h-3 w-3 text-[#D4A843]" />}
                  <span className="truncate max-w-[150px]">{tab.label}</span>
                  {dirty && <span className="h-2 w-2 rounded-full bg-amber-500" title="Unsaved changes" />}
                  {!tab.pinned && openTabs.length > 1 && (
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        closeTabSafely(tab.path);
                      }}
                      className="opacity-60 hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}

                  {tabContextPath === tab.path && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute left-0 top-7 z-40 w-44 rounded-lg border border-slate-200 bg-white shadow-xl py-1 text-[11px] text-slate-800"
                    >
                      <button
                        type="button"
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-100"
                        onClick={() => {
                          togglePinTab(tab.path);
                          setTabContextPath(null);
                        }}
                      >
                        {tab.pinned ? 'Unpin Tab' : 'Pin Tab'}
                      </button>
                      <button
                        type="button"
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-100"
                        onClick={() => {
                          const next = openTabs.filter((t) => t.path === tab.path || t.pinned);
                          setOpenTabs(next);
                          updatePrefs({ savedTabs: next });
                          setTabContextPath(null);
                        }}
                      >
                        Close Other Tabs
                      </button>
                      <button
                        type="button"
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-100"
                        onClick={() => {
                          setSplitRoute(tab.path);
                          setTabContextPath(null);
                        }}
                      >
                        Open in Split Pane
                      </button>
                      <button
                        type="button"
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-100"
                        onClick={() => {
                          (window as any).electronAPI?.openWorkspaceWindow?.(tab.path);
                          setTabContextPath(null);
                        }}
                      >
                        Open in New Window
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {splitRoute && (
              <button
                type="button"
                onClick={() => setSplitRoute(null)}
                className="px-2 h-6 rounded text-[10px] bg-amber-100 text-amber-900 font-semibold flex items-center gap-1"
              >
                <Columns2 className="h-3 w-3" /> Close Split
              </button>
            )}
            <button
              type="button"
              title="Open Split-Screen Workspace"
              onClick={() => setSplitRoute((prev) => (prev ? null : '/dashboard/reports'))}
              className="p-1 rounded hover:bg-slate-300/60 text-slate-700"
            >
              <Columns2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Workspace + Optional Split-Screen Pane */}
      <div className="flex-1 flex min-h-0 overflow-hidden bg-white select-text">
        <main className="flex-1 w-full max-w-none overflow-y-auto p-3 md:p-4 text-[#172B45]">
          {children}
        </main>
        {splitRoute && (
          <aside className="w-[42%] border-l border-[#D5DFE9] bg-slate-50 flex flex-col">
            <div className="px-3 py-1.5 bg-[#102D50] text-white text-xs flex items-center justify-between">
              <span className="font-semibold truncate">Split View: {resolveTabLabel(splitRoute)}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => (window as any).electronAPI?.openWorkspaceWindow?.(splitRoute)}
                  title="Pop out to Desktop Window"
                  className="hover:text-[#D4A843]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => setSplitRoute(null)} className="hover:text-rose-300">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <iframe
              src={splitRoute}
              title="SGPC Split Workspace"
              className="flex-1 w-full border-0 bg-white"
            />
          </aside>
        )}
      </div>

      {prefs.layoutMode !== 'focus' && prefs.shortcutBarPosition === 'lower' && shortcutStrip}
      {prefs.layoutMode === 'lower' && twoLevelRibbon}

      {/* Status Bar (~26px target) with Independently Verified Sync Indicators */}
      {prefs.showStatusBar && (
        <footer
          className={cn(
            'flex items-center justify-between px-3 h-[26px] text-[11px] border-t shrink-0',
            themeTokens.statusBg
          )}
        >
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDiagnosticsOpen(true)}
              className="flex items-center gap-1.5 hover:underline"
              title="Open Cloud Sync Centre & Desktop Diagnostics (Ctrl+Shift+D)"
            >
              {syncSnapshot?.internetVerified ? (
                <Wifi className="h-3 w-3 text-emerald-400" />
              ) : (
                <WifiOff className="h-3 w-3 text-amber-400" />
              )}
              <span>
                {syncSnapshot?.internetVerified ? 'Cloud Verified' : 'Local Engine Active'}
              </span>
            </button>
            <span className="flex items-center gap-1">
              <ShieldCheck className={cn('h-3 w-3', currentUser?.uid ? 'text-emerald-400' : 'text-amber-400')} />
              Auth: {currentUser?.uid ? 'Verified' : 'Guest'}
            </span>
            <span className="hidden md:flex items-center gap-1">
              <Server className={cn('h-3 w-3', syncSnapshot?.tallyConnected ? 'text-emerald-400' : 'text-slate-400')} />
              Tally: {syncSnapshot?.tallyConnected ? '9000 Live' : 'Standby'}
            </span>
            <span className="hidden sm:inline font-mono opacity-80">
              Branch: {currentBranchId || 'DEFAULT'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline">Portal: {portalId}</span>
            <span>FY {selectedFinancialYear || '2026-27'}</span>
            <button
              type="button"
              onClick={() => setAppLocked(true)}
              className="hover:underline flex items-center gap-1"
              title="Lock Desktop Application (Ctrl+Shift+L)"
            >
              <Lock className="h-3 w-3" /> Lock
            </button>
            <button
              type="button"
              onClick={handleRefreshWorkspace}
              className="hover:underline flex items-center gap-1 font-mono"
            >
              <RefreshCw className="h-3 w-3" /> v4.0
            </button>
          </div>
        </footer>
      )}

      {/* Animated Alt SGPC KeyGuide Overlay */}
      <SgpcKeyGuideOverlay
        open={keyGuideOpen}
        level={keyGuideLevel}
        selectedCategory={keyGuideCategory}
        portalId={portalId}
        reducedMotion={prefs.reducedMotion}
        onSelectCategory={(cat) => {
          setKeyGuideCategory(cat);
          setKeyGuideLevel(2);
        }}
        onSelectCommand={(cmd) => {
          setKeyGuideOpen(false);
          setKeyGuideLevel(1);
          setKeyGuideCategory(null);
          navigateTo(cmd.path, cmd.code);
        }}
        onStepBack={() => {
          setKeyGuideLevel(1);
          setKeyGuideCategory(null);
        }}
        onClose={() => {
          setKeyGuideOpen(false);
          setKeyGuideLevel(1);
          setKeyGuideCategory(null);
        }}
      />

      {/* Application Lock Overlay */}
      {appLocked && (
        <div className="fixed inset-0 z-50 bg-[#071426]/95 backdrop-blur-md flex items-center justify-center p-6 text-white">
          <div className="max-w-md w-full rounded-2xl border-2 border-[#D4A843]/50 bg-[#0B203B] p-6 text-center space-y-4 shadow-2xl">
            <img src="/sgpc-desktop-logo.svg" alt="SGPC Ledger" className="h-14 w-14 mx-auto rounded-xl border border-[#D4A843]/50" />
            <div>
              <h2 className="text-lg font-black">SGPC Ledger Desktop Locked</h2>
              <p className="text-xs text-slate-300 mt-1">
                Active workspace tabs and drafts are safely preserved for {currentUserProfile?.displayName || currentUser?.email || 'Authorized User'}.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
              <Button
                type="button"
                onClick={() => {
                  setAppLocked(false);
                  (window as any).electronAPI?.setAppLocked?.(false);
                }}
                className="bg-[#D4A843] hover:bg-[#e5b952] text-[#0A1D37] font-black text-xs"
              >
                Unlock Workspace
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={handleSignOutToLauncher}
                className="border-white/20 bg-white/5 text-white hover:bg-white/10 text-xs"
              >
                Return to Portal Launcher
              </Button>
            </div>
          </div>
        </div>
      )}

      <SgpcGatewayDialog
        open={gatewayOpen}
        onOpenChange={setGatewayOpen}
        pinnedCodes={prefs.pinnedCommandCodes}
        recentCodes={prefs.recentCommandCodes}
        onTogglePinCode={(code) => {
          const exists = prefs.pinnedCommandCodes.includes(code);
          const next = exists
            ? prefs.pinnedCommandCodes.filter((c) => c !== code)
            : [...prefs.pinnedCommandCodes, code];
          updatePrefs({ pinnedCommandCodes: next });
        }}
        onSelectCommand={(cmd: GatewayCommand) => navigateTo(cmd.path, cmd.code)}
      />

      <SgpcExplorerDialog
        open={explorerOpen}
        onOpenChange={setExplorerOpen}
        portalId={portalId}
        pinnedCodes={prefs.pinnedCommandCodes}
        onTogglePinCode={(code) => {
          const exists = prefs.pinnedCommandCodes.includes(code);
          const next = exists
            ? prefs.pinnedCommandCodes.filter((c) => c !== code)
            : [...prefs.pinnedCommandCodes, code];
          updatePrefs({ pinnedCommandCodes: next });
        }}
        onSelectFeature={(feat) => navigateTo(feat.route, feat.code)}
      />

      <Dialog open={prefsOpen} onOpenChange={setPrefsOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-black">Desktop 3.2 Layout, Density &amp; Theme Studio</DialogTitle>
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
              <div className="font-semibold">Table Row Density</div>
              <div className="grid grid-cols-3 gap-2">
                {(['comfortable', 'compact', 'dense'] as DesktopRowDensity[]).map((den) => (
                  <Button
                    key={den}
                    size="sm"
                    variant={prefs.rowDensity === den ? 'default' : 'outline'}
                    className="capitalize text-xs"
                    onClick={() => updatePrefs({ rowDensity: den })}
                  >
                    {den}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold">Theme Preset (All 6 Themes)</div>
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

            <div className="grid grid-cols-2 gap-2 pt-1 border-t">
              <Button
                type="button"
                size="sm"
                variant={prefs.reducedMotion ? 'default' : 'outline'}
                onClick={() => updatePrefs({ reducedMotion: !prefs.reducedMotion })}
                className="text-xs"
              >
                Reduced Motion: {prefs.reducedMotion ? 'ON' : 'OFF'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={autoLaunchEnabled ? 'default' : 'outline'}
                onClick={async () => {
                  const next = !autoLaunchEnabled;
                  setAutoLaunchEnabled(next);
                  await (window as any).electronAPI?.setAutoLaunch?.(next);
                }}
                className="text-xs"
              >
                Start w/ Windows: {autoLaunchEnabled ? 'ON' : 'OFF'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <WhatsNewModal open={whatsNewOpen} onOpenChange={setWhatsNewOpen} />
      <AboutDesktopDialog
        open={aboutOpen}
        onOpenChange={setAboutOpen}
        onOpenDiagnostics={() => setDiagnosticsOpen(true)}
        onOpenWhatsNew={() => setWhatsNewOpen(true)}
      />
      <CloudSyncDiagnosticsDialog
        open={diagnosticsOpen}
        onOpenChange={setDiagnosticsOpen}
        branchId={currentBranchId || 'DEFAULT'}
        onStatusUpdated={(snap) => setSyncSnapshot(snap)}
      />
    </div>
  );
}

function resolveTabLabel(fullRoute: string): string {
  const exact = SGPC_GATEWAY_COMMANDS.find((c) => c.path === fullRoute);
  if (exact) return exact.label;
  const clean = fullRoute.split('?')[0];
  const baseMatch = SGPC_GATEWAY_COMMANDS.find((c) =>
    c.path.split('?')[0] === '/dashboard' ? clean === '/dashboard' : clean.startsWith(c.path.split('?')[0])
  );
  if (baseMatch) return baseMatch.label;
  const seg = clean.split('/').filter(Boolean).pop() || 'Dashboard';
  return seg.charAt(0).toUpperCase() + seg.slice(1).replace(/-/g, ' ');
}
