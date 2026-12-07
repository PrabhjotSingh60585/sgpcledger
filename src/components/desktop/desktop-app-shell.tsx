'use client';

import * as React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  getAuthorizedCategories,
  getModulesForCategory,
  getContextualFunctionKeys,
  SGPC_GATEWAY_COMMANDS,
  type DesktopCategoryDef,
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
  resolveDesktopTheme,
  restoreWorkspaceTabs,
  sanitizeDesktopInternalPath,
} from '@/lib/desktop-preferences';
import {
  dispatchDesktopAction,
  getDirtyWorkspaces,
  isWorkspaceDirty,
  runDefaultDomActionFallback,
} from '@/lib/desktop-command-engine';
import {
  DOCUMENT_WORKSPACE_STATE_EVENT,
  dispatchDocumentCommand,
  type ActiveDocumentWorkspaceState,
} from '@/lib/desktop-document-workspace';
import { SgpcGatewayDialog } from './sgpc-gateway-dialog';
import { SgpcExplorerDialog } from './sgpc-explorer-dialog';
import { SgpcKeyGuideOverlay } from './sgpc-keyguide';
import { SgpcKeyGuideManagerDialog } from './sgpc-keyguide-manager-dialog';
import { DesktopWorkspaceCommands, type DesktopWorkspaceCommandGroup } from './desktop-workspace-commands';
import { AboutDesktopDialog } from './about-desktop-dialog';
import { CloudSyncDiagnosticsDialog, type CloudSyncStatusSnapshot } from './cloud-sync-diagnostics-dialog';
import { WhatsNewModal } from '@/components/system/whats-new-modal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Kbd } from '@/components/ui/kbd';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  X,
  RefreshCw,
  Pin,
  ExternalLink,
  Lock,
  ShieldCheck,
  Wifi,
  WifiOff,
  Server,
  Columns2,
  Keyboard,
  FilePlus2,
  Pencil,
  Save,
  Search,
  Printer,
  Download,
  Bot,
  Briefcase,
  Settings,
  DatabaseBackup,
  MonitorSmartphone,
  FolderOpen,
  LayoutTemplate,
  Wrench,
  DownloadCloud,
} from 'lucide-react';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase';
import { FinancialYearSelector, useFinancialYear } from '@/context/financial-year-context';
import { useLanguage } from '@/context/language-context';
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
  Exclude<DesktopThemePreset, 'system'>,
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
};

export function DesktopAppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const auth = useAuth();
  const { toast } = useToast();
  const { isPunjabi, toggleLanguage } = useLanguage();
  const pathname = usePathname() || '/dashboard';
  const searchParams = useSearchParams();
  const searchStr = searchParams?.toString();
  const fullRoute = searchStr ? `${pathname}?${searchStr}` : pathname;

  const { currentUser, currentUserProfile, currentUserRole, currentBranchId } = useData();
  const { selectedFinancialYear } = useFinancialYear();

  const portalId = resolvePortalIdSafe(currentUserRole, currentUserProfile?.role);
  const userId = currentUser?.uid || currentUserProfile?.id;
  const tabOwnerRef = React.useRef(userId);
  const userIdChanged = tabOwnerRef.current !== userId;
  const [prefs, setPrefs] = useState<DesktopPreferences>(() => loadDesktopPreferences(userId));
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);
  const [previousLayoutMode, setPreviousLayoutMode] = useState<'upper' | 'lower'>('upper');
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const [workspaceCommandsOpen, setWorkspaceCommandsOpen] = useState(false);
  const [workspaceCommandsPanel, setWorkspaceCommandsPanel] = useState<'file' | 'navigate' | 'reports' | 'view' | 'tools' | 'help'>('file');
  const [activeDocument, setActiveDocument] = useState<ActiveDocumentWorkspaceState>({ open: false, mode: null, title: '' });
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [keyGuideManagerOpen, setKeyGuideManagerOpen] = useState(false);
  const [appLocked, setAppLocked] = useState(false);
  const [autoLaunchEnabled, setAutoLaunchEnabled] = useState(false);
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
    return restoreWorkspaceTabs(loaded.savedTabs, fullRoute, resolveTabLabel);
  });
  const [closedTabs, setClosedTabs] = useState<WorkspaceTab[]>([]);
  const skipClosedRouteRef = React.useRef<string | null>(null);

  useEffect(() => {
    tabOwnerRef.current = userId;
    const loaded = loadDesktopPreferences(userId);
    setPrefs(loaded);
    setOpenTabs(restoreWorkspaceTabs(loaded.savedTabs, fullRoute, resolveTabLabel));
    setClosedTabs([]);
    setTabContextPath(null);
  }, [userId]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const syncSystemTheme = () => setSystemPrefersDark(media.matches);
    syncSystemTheme();
    media.addEventListener('change', syncSystemTheme);
    return () => media.removeEventListener('change', syncSystemTheme);
  }, []);

  // Apply desktop scope, theme, row density & reduced motion attributes to <html>
  const resolvedShellTheme = resolveDesktopTheme(prefs.theme, systemPrefersDark);
  useEffect(() => {
    document.documentElement.dataset.sgpcDesktop = '1';
    document.documentElement.dataset.sgpcTheme = resolvedShellTheme;
    document.documentElement.dataset.desktopDensity = prefs.rowDensity || 'comfortable';
    document.documentElement.dataset.desktopReducedMotion = prefs.reducedMotion ? '1' : '0';
    return () => {
      delete document.documentElement.dataset.sgpcDesktop;
      delete document.documentElement.dataset.sgpcTheme;
    };
  }, [resolvedShellTheme, prefs.rowDensity, prefs.reducedMotion]);

  useEffect(() => {
    const onDirty = () => setDirtyTick((t) => t + 1);
    const onDocState = (e: Event) => {
      const detail = (e as CustomEvent<ActiveDocumentWorkspaceState>).detail;
      if (detail) setActiveDocument(detail);
    };
    window.addEventListener('sgpc:dirty-state-changed', onDirty);
    window.addEventListener(DOCUMENT_WORKSPACE_STATE_EVENT, onDocState);
    return () => {
      window.removeEventListener('sgpc:dirty-state-changed', onDirty);
      window.removeEventListener(DOCUMENT_WORKSPACE_STATE_EVENT, onDocState);
    };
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

  useEffect(() => {
    if (appLocked) {
      document.documentElement.dataset.sgpcDesktopLocked = '1';
      setWorkspaceCommandsOpen(false);
      window.dispatchEvent(new Event('sgpc:close-file-preview'));
    }
    return () => { delete document.documentElement.dataset.sgpcDesktopLocked; };
  }, [appLocked]);

  // Track open tabs while NEVER discarding pinned tabs
  useEffect(() => {
    if (userIdChanged) return;
    if (skipClosedRouteRef.current) {
      const skippedPath = skipClosedRouteRef.current;
      skipClosedRouteRef.current = null;
      if (skippedPath === fullRoute) return;
    }
    setOpenTabs((prev) => {
      if (prev.some((t) => t.path === fullRoute)) return prev;
      const next = [...prev, { path: fullRoute, label: resolveTabLabel(fullRoute) }];
      const pinned = next.filter((t) => t.pinned);
      const unpinned = next.filter((t) => !t.pinned).slice(-MAX_UNPINNED_TABS);
      const combined = [...pinned, ...unpinned];
      saveDesktopPreferences({ ...prefs, savedTabs: combined }, userId);
      return combined;
    });
  }, [fullRoute, prefs, userId, userIdChanged]);

  const updatePrefs = (patch: Partial<DesktopPreferences>) => {
    setPrefs((prev) => {
      if (patch.layoutMode === 'focus' && prev.layoutMode !== 'focus') {
        setPreviousLayoutMode(prev.layoutMode);
      }
      const next = {
        ...prev,
        ...patch,
        ...(Object.prototype.hasOwnProperty.call(patch, 'splitScreenPath')
          ? { splitScreenPath: patch.splitScreenPath ? sanitizeDesktopInternalPath(patch.splitScreenPath) : null }
          : {}),
      };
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

  const openFilePreview = () => {
    window.dispatchEvent(new CustomEvent('sgpc:open-file-preview'));
  };

  const openCommandPanel = (panel: 'file' | 'navigate' | 'reports' | 'view' | 'tools' | 'help') => {
    setWorkspaceCommandsPanel(panel);
    setWorkspaceCommandsOpen(true);
  };

  const toggleFocusMode = () => {
    updatePrefs({ layoutMode: prefs.layoutMode === 'focus' ? previousLayoutMode : 'focus' });
  };

  const lockDesktop = () => {
    setAppLocked(true);
    (window as any).electronAPI?.setAppLocked?.(true);
  };

  const exportPageAsPdf = () => {
    const api = (window as any).electronAPI;
    if (api?.printToPdf) api.printToPdf({});
    else if (!runDefaultDomActionFallback('export_pdf')) window.print();
  };

  const runWorkspaceAction = (actionId: string, key: string, source: 'keyboard' | 'menu') => {
    dispatchDesktopAction({ actionId, key, source });
    runDefaultDomActionFallback(actionId);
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
      const fyTrigger = document.querySelector<HTMLElement>('[data-fy-selector] [role="combobox"], [aria-label*="Financial Year" i]');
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

    // F2 / F4 / F6-F9 / Ctrl+F / Ctrl+P / Ctrl+E / Ctrl+Shift+X / Ctrl+S: contextual workspace actions
    if (fk.targetPath && fullRoute !== fk.targetPath) {
      navigateTo(fk.targetPath);
    }
    if (fk.actionId === 'search') {
      runWorkspaceAction('search', fk.key, source === 'strip' ? 'menu' : source);
      return;
    }
    if (fk.actionId === 'print') {
      window.print();
      return;
    }
    if (fk.actionId === 'export') {
      dispatchDesktopAction({ actionId: 'export', key: fk.key, source, targetPath: fk.targetPath });
      if (!runDefaultDomActionFallback('export_pdf')) exportPageAsPdf();
      return;
    }
    if (fk.actionId === 'export_excel') {
      runWorkspaceAction('export_excel', fk.key, source === 'strip' ? 'menu' : source);
      return;
    }
    if (fk.actionId === 'preview') {
      openFilePreview();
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
      skipClosedRouteRef.current = tabPath;
      navigateTo(remaining[0].path);
    }
  };

  const closeOtherTabsSafely = (keepPath: string) => {
    const closing = openTabs.filter((tab) => tab.path !== keepPath && !tab.pinned);
    const dirty = closing.filter((tab) => isWorkspaceDirty(tab.path));
    if (dirty.length > 0) {
      const names = dirty.slice(0, 3).map((tab) => `"${tab.label}"`).join(', ');
      const additional = dirty.length > 3 ? ` and ${dirty.length - 3} more` : '';
      const confirmed = window.confirm(`${names}${additional} ${dirty.length === 1 ? 'has' : 'have'} unsaved changes. Close these tabs anyway?`);
      if (!confirmed) return;
    }

    const removed = openTabs.filter((tab) => tab.path !== keepPath && !tab.pinned);
    const next = openTabs.filter((tab) => tab.path === keepPath || tab.pinned);
    setClosedTabs((previous) => [...removed, ...previous].slice(0, 12));
    setOpenTabs(next);
    updatePrefs({ savedTabs: next });
    setTabContextPath(null);
    if (fullRoute !== keepPath && !next.some((tab) => tab.path === fullRoute)) {
      skipClosedRouteRef.current = fullRoute;
      navigateTo(keepPath);
    }
  };

  const togglePinTab = (tabPath: string) => {
    const next = openTabs.map((t) => (t.path === tabPath ? { ...t, pinned: !t.pinned } : t));
    setOpenTabs(next);
    updatePrefs({ savedTabs: next });
  };

  const authorizedCategories = useMemo(() => getAuthorizedCategories(portalId), [portalId]);
  const functionKeys = useMemo(() => getContextualFunctionKeys(pathname), [pathname]);
  const effectiveTheme = resolveDesktopTheme(prefs.theme, systemPrefersDark);
  const themeTokens = THEME_STYLES[effectiveTheme] ?? THEME_STYLES.navy;

  // Unified Global Keyboard + KeyGuide Engine
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.documentElement.hasAttribute('data-sgpc-file-preview-open') || workspaceCommandsOpen) {
        altTapState.current = { pressingAlt: false, cancelledByCombo: false };
        return;
      }
      if (e.defaultPrevented || e.isComposing) return;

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

      const key = e.key.toLowerCase();
      const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey;

      // System-wide Ctrl shortcuts (even inside inputs where safe)
      if (ctrl && !e.shiftKey && key === 'o') {
        e.preventDefault();
        openFilePreview();
        return;
      }
      if (ctrl && !e.shiftKey && key === 'k') {
        e.preventDefault();
        setGatewayOpen((o) => !o);
        return;
      }
      if (ctrl && !e.shiftKey && key === 'g') {
        e.preventDefault();
        setGatewayOpen(true);
        return;
      }
      if (ctrl && !e.shiftKey && e.key === 'F1') {
        e.preventDefault();
        toggleFocusMode();
        return;
      }
      if (ctrl && !e.shiftKey && key === '/') {
        e.preventDefault();
        setKeyGuideManagerOpen((o) => !o);
        return;
      }
      if (ctrl && e.shiftKey && key === 'e') {
        e.preventDefault();
        setExplorerOpen((o) => !o);
        return;
      }
      if (ctrl && e.shiftKey && key === 'l') {
        e.preventDefault();
        lockDesktop();
        return;
      }
      if (ctrl && e.shiftKey && key === 'd') {
        e.preventDefault();
        setDiagnosticsOpen(true);
        return;
      }
      if (ctrl && e.shiftKey && key === 'u') {
        e.preventDefault();
        (window as any).electronAPI?.checkOtaInteractive?.();
        return;
      }
      if (ctrl && e.shiftKey && key === 'w') {
        e.preventDefault();
        navigateTo('/dashboard/desktop-os?tab=workspaces', 'OS');
        return;
      }
      if (ctrl && e.shiftKey && key === 'a') {
        e.preventDefault();
        navigateTo('/dashboard/desktop-os?tab=copilot', 'OS');
        return;
      }
      if (ctrl && e.shiftKey && key === 'b') {
        e.preventDefault();
        navigateTo('/dashboard/desktop-os?tab=backup', 'OS');
        return;
      }
      if (ctrl && e.shiftKey && key === 'r') {
        e.preventDefault();
        navigateTo('/dashboard/reports', 'RC');
        return;
      }
      if (ctrl && key === 's') {
        e.preventDefault();
        if (e.shiftKey) runWorkspaceAction('save_draft', 'Ctrl+Shift+S', 'keyboard');
        else runWorkspaceAction('save', 'Ctrl+S', 'keyboard');
        return;
      }
      if (ctrl && !e.shiftKey && key === 'p') {
        e.preventDefault();
        window.print();
        return;
      }
      if (ctrl && e.shiftKey && key === 'y') {
        e.preventDefault();
        exportPageAsPdf();
        return;
      }
      if (ctrl && !e.shiftKey && key === 'e') {
        e.preventDefault();
        exportPageAsPdf();
        return;
      }
      if (ctrl && e.shiftKey && key === 'x') {
        e.preventDefault();
        runWorkspaceAction('export_excel', 'Ctrl+Shift+X', 'keyboard');
        return;
      }
      if (ctrl && !e.shiftKey && key === 'n') {
        e.preventDefault();
        runWorkspaceAction('new', 'Ctrl+N', 'keyboard');
        return;
      }
      if (ctrl && !e.shiftKey && key === 'f') {
        e.preventDefault();
        runWorkspaceAction('search', 'Ctrl+F', 'keyboard');
        return;
      }
      if (ctrl && (e.key === '=' || e.key === '+' || e.key === '-' || e.key === '0')) {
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

      // Contextual F1 - F12 Keys
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && /^F([1-9]|1[0-2])$/.test(e.key)) {
        const fk = functionKeys.find((f) => f.key === e.key);
        e.preventDefault();
        if (fk) {
          executeFunctionKey(fk, 'keyboard');
        } else {
          executeFunctionKey({ key: e.key as any, label: e.key, actionId: e.key.toLowerCase() }, 'keyboard');
        }
        return;
      }

      // Function keys are commands, not text input. Keep them global so an
      // active form field cannot swallow F1-F12 actions.
      if (isInput) return;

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

      if (e.ctrlKey && !e.shiftKey && !e.altKey && key === 'w') {
        e.preventDefault();
        closeTabSafely(fullRoute);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (document.documentElement.hasAttribute('data-sgpc-file-preview-open') || workspaceCommandsOpen) {
        altTapState.current = { pressingAlt: false, cancelledByCombo: false };
        return;
      }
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
    workspaceCommandsOpen,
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

  const showOperationalTools = portalId !== 'developer' && portalId !== 'student';
  const workspaceCommandGroups: DesktopWorkspaceCommandGroup[] = [
    {
      panel: 'file',
      label: 'Active workspace',
      pa: 'ਮੌਜੂਦਾ ਵਰਕਸਪੇਸ',
      items: [
        { id: 'launcher', label: 'Portal Launcher', pa: 'ਪੋਰਟਲ ਚੋਣ', run: () => router.push('/desktop-launcher') },
        { id: 'new', label: 'New Record', pa: 'ਨਵਾਂ ਰਿਕਾਰਡ', shortcut: 'Ctrl+N', run: () => runWorkspaceAction('new', 'Ctrl+N', 'menu') },
        { id: 'save', label: 'Save Active Record', pa: 'ਮੌਜੂਦਾ ਰਿਕਾਰਡ ਸੰਭਾਲੋ', shortcut: 'Ctrl+S', run: () => runWorkspaceAction('save', 'Ctrl+S', 'menu') },
        { id: 'save-draft', label: 'Save Draft', pa: 'ਖਰੜਾ ਸੰਭਾਲੋ', shortcut: 'Ctrl+Shift+S', run: () => runWorkspaceAction('save_draft', 'Ctrl+Shift+S', 'menu') },
        { id: 'print', label: 'Print Active View', pa: 'ਮੌਜੂਦਾ ਦ੍ਰਿਸ਼ ਛਾਪੋ', shortcut: 'Ctrl+P', run: () => window.print() },
        { id: 'pdf', label: 'Export Page as PDF', pa: 'ਪੰਨਾ PDF ਵਜੋਂ ਸੰਭਾਲੋ', shortcut: 'Ctrl+Shift+Y', run: exportPageAsPdf },
        { id: 'spreadsheet', label: 'Export Spreadsheet', pa: 'ਸਪ੍ਰੈੱਡਸ਼ੀਟ ਨਿਰਯਾਤ ਕਰੋ', shortcut: 'Ctrl+Shift+X', run: () => runWorkspaceAction('export_excel', 'Ctrl+Shift+X', 'menu') },
        { id: 'lock', label: 'Lock Desktop', pa: 'ਡੈਸਕਟਾਪ ਲਾਕ ਕਰੋ', shortcut: 'Ctrl+Shift+L', run: lockDesktop },
        { id: 'sign-out', label: 'Switch Portal / Sign Out', pa: 'ਪੋਰਟਲ ਬਦਲੋ / ਸਾਈਨ ਆਉਟ', destructive: true, run: handleSignOutToLauncher },
      ],
    },
    {
      panel: 'navigate',
      label: 'Go To',
      pa: 'ਇੱਥੇ ਜਾਓ',
      items: [
        { id: 'gateway', label: 'Open SGPC Gateway 3.0', pa: 'SGPC ਗੇਟਵੇ 3.0 ਖੋਲ੍ਹੋ', shortcut: 'Ctrl+K', run: () => setGatewayOpen(true) },
        { id: 'key-guide', label: 'KeyGuide', pa: 'ਕੀਬੋਰਡ ਗਾਈਡ', shortcut: 'Tap Alt', run: () => { setKeyGuideLevel(1); setKeyGuideCategory(null); setKeyGuideOpen(true); } },
        ...SGPC_GATEWAY_COMMANDS
          .filter((command) => getModulesForCategory(command.category, portalId).some((item) => item.code === command.code))
          .map((command) => ({
            id: command.code,
            label: `${command.code} · ${command.label}`,
            pa: command.punjabiLabel ? `${command.code} · ${command.punjabiLabel}` : undefined,
            shortcut: command.shortcut,
            run: () => navigateTo(command.path, command.code),
          })),
      ],
    },
    {
      panel: 'navigate',
      label: 'Edit',
      pa: 'ਸੋਧ',
      items: [
        { id: 'edit', label: 'Edit Selected Record', pa: 'ਚੁਣਿਆ ਰਿਕਾਰਡ ਸੋਧੋ', shortcut: 'F2', run: () => executeFunctionKey({ key: 'F2', actionId: 'edit' }, 'menu') },
        { id: 'find', label: 'Find in Workspace', pa: 'ਵਰਕਸਪੇਸ ਵਿੱਚ ਲੱਭੋ', shortcut: 'Ctrl+F', run: () => runWorkspaceAction('search', 'Ctrl+F', 'menu') },
        { id: 'copy', label: 'Copy Selection', pa: 'ਚੋਣ ਕਾਪੀ ਕਰੋ', shortcut: 'Ctrl+C', run: () => document.execCommand?.('copy') },
      ],
    },
    {
      panel: 'reports',
      label: 'Workspace reports',
      pa: 'ਵਰਕਸਪੇਸ ਰਿਪੋਰਟਾਂ',
      items: [
        { id: 'reports-hub', label: 'Reports Hub', pa: 'ਰਿਪੋਰਟ ਕੇਂਦਰ', shortcut: 'F10', run: () => executeFunctionKey({ key: 'F10', actionId: 'reports' }, 'menu') },
      ],
    },
    {
      panel: 'view',
      label: 'Workspace layout',
      pa: 'ਵਰਕਸਪੇਸ ਲੇਆਉਟ',
      items: [
        { id: 'focus', label: 'Focus Mode', pa: 'ਫੋਕਸ ਮੋਡ', shortcut: 'Ctrl+F1', checked: prefs.layoutMode === 'focus', run: toggleFocusMode },
        {
          id: 'new-window',
          label: 'Open Current Workspace in New Window',
          pa: 'ਮੌਜੂਦਾ ਵਰਕਸਪੇਸ ਨਵੀਂ ਵਿੰਡੋ ਵਿੱਚ ਖੋਲ੍ਹੋ',
          run: () => (window as any).electronAPI?.openWorkspaceWindow?.(fullRoute),
        },
        ...([
          { value: 'comfortable', label: 'Density: Comfortable', pa: 'ਘਣਤਾ: ਆਰਾਮਦਾਇਕ' },
          { value: 'compact', label: 'Density: Compact', pa: 'ਘਣਤਾ: ਸੰਖੇਪ' },
          { value: 'dense', label: 'Density: Dense Grid', pa: 'ਘਣਤਾ: ਸੰਘਣਾ ਗ੍ਰਿਡ' },
        ] as const).map(({ value, label, pa }) => ({
          id: value,
          label,
          pa,
          checked: prefs.rowDensity === value,
          run: () => updatePrefs({ rowDensity: value }),
        })),
        { id: 'fullscreen', label: 'Toggle Full Screen', pa: 'ਪੂਰੀ ਸਕ੍ਰੀਨ ਬਦਲੋ', shortcut: 'F11', run: () => executeFunctionKey({ key: 'F11', actionId: 'fullscreen' }, 'menu') },
        { id: 'theme', label: 'Layout & Theme Studio', pa: 'ਲੇਆਉਟ ਅਤੇ ਥੀਮ ਸਟੂਡੀਓ', shortcut: 'F12', run: () => setPrefsOpen(true) },
      ],
    },
    {
      panel: 'tools',
      label: 'Workspace tools',
      pa: 'ਵਰਕਸਪੇਸ ਟੂਲ',
      items: [
        { id: 'diagnostics', label: 'Cloud Sync & Diagnostics', pa: 'ਕਲਾਉਡ ਸਿੰਕ ਅਤੇ ਜਾਂਚ', shortcut: 'Ctrl+Shift+D', run: () => setDiagnosticsOpen(true) },
        { id: 'explorer', label: 'SGPC Explorer — All Functions', pa: 'SGPC ਐਕਸਪਲੋਰਰ — ਸਾਰੇ ਕੰਮ', shortcut: 'Ctrl+Shift+E', run: () => setExplorerOpen(true) },
        { id: 'updates', label: 'Check for Updates', pa: 'ਅੱਪਡੇਟ ਜਾਂਚੋ', shortcut: 'Ctrl+Shift+U', run: () => (window as any).electronAPI?.checkOtaInteractive?.() },
        { id: 'refresh', label: 'Refresh Cache & Data', pa: 'ਕੈਸ਼ ਅਤੇ ਡੇਟਾ ਤਾਜ਼ਾ ਕਰੋ', shortcut: 'F5', run: handleRefreshWorkspace },
      ],
    },
    {
      panel: 'help',
      label: 'Help and support',
      pa: 'ਮਦਦ ਅਤੇ ਸਹਾਇਤਾ',
      items: [
        { id: 'manual', label: 'Operations Manual', pa: 'ਕੰਮਕਾਜ ਦੀ ਹਦਾਇਤ ਪੁਸਤਕ', shortcut: 'F1', run: () => navigateTo('/dashboard/user-manual') },
        { id: 'help-desk', label: 'Institutional Help Desk', pa: 'ਸੰਸਥਾ ਦਾ ਮਦਦ ਕੇਂਦਰ', run: () => navigateTo('/dashboard/help') },
        { id: 'whats-new', label: "What's New in Desktop 4.0", pa: 'ਡੈਸਕਟਾਪ 4.0 ਵਿੱਚ ਨਵਾਂ ਕੀ ਹੈ', run: () => setWhatsNewOpen(true) },
        { id: 'website', label: 'Public Website (sgpcledger.org)', pa: 'ਜਨਤਕ ਵੈੱਬਸਾਈਟ (sgpcledger.org)', shortcut: 'Ctrl+Shift+W', run: () => (window as any).electronAPI?.openPublicWebsite?.() },
        { id: 'about', label: 'About SGPC Ledger Desktop', pa: 'SGPC ਲੈਜਰ ਡੈਸਕਟਾਪ ਬਾਰੇ', run: () => setAboutOpen(true) },
      ],
    },
  ];
  if (showOperationalTools) {
    workspaceCommandGroups.push({
      panel: 'navigate',
      label: 'Registers',
      pa: 'ਰਜਿਸਟਰ',
      items: [
        { id: 'inventory', label: 'All 18 Inventory Registers', pa: 'ਸਾਰੇ 18 ਭੰਡਾਰ ਰਜਿਸਟਰ', run: () => navigateTo('/dashboard/inventory?tab=digital-registers') },
        ...INVENTORY_18_REGISTERS.slice(0, 6).map((register) => ({
          id: `inventory-${register.id}`,
          label: `${register.number}. ${register.title}`,
          run: () => navigateTo(`/dashboard/inventory?tab=digital-registers&register=${register.id}`),
        })),
        { id: 'transport', label: 'All 13 Transport Registers', pa: 'ਸਾਰੇ 13 ਆਵਾਜਾਈ ਰਜਿਸਟਰ', run: () => navigateTo('/dashboard/fleet?tab=logbook_registers') },
        ...TRANSPORT_13_REGISTERS.slice(0, 5).map((register) => ({
          id: `transport-${register.id}`,
          label: `${register.number}. ${register.title}`,
          run: () => navigateTo(`/dashboard/fleet?tab=logbook_registers&register=${register.id}`),
        })),
      ],
    });
  }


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
      style={{ fontFamily: "'Noto Sans Gurmukhi', 'Raavi', 'Segoe UI', sans-serif" }}
    >
      <nav
        aria-label="Desktop categories"
        className={cn('no-print flex min-h-11 shrink-0 items-center gap-1.5 overflow-x-auto border-b px-2 py-1.5', themeTokens.ribbonBg)}
      >
        <div className="mr-1 flex shrink-0 items-center gap-2 rounded-md bg-[#102D50] px-2.5 py-1.5 shadow-sm" aria-label="SGPC Ledger Desktop 6.0">
          <span className="grid h-7 w-7 place-items-center rounded-md border border-[#F8D26A]/50 bg-[#D4A843] text-[9px] font-black tracking-tight text-[#102D50] shadow-sm" aria-hidden="true">SG</span>
          <span className="flex flex-col leading-none">
            <span className="text-[11px] font-black tracking-wide text-white">SGPC LEDGER</span>
            <span className="mt-1 text-[9px] font-semibold tracking-[0.16em] text-[#F8D26A]">DESKTOP 6.0</span>
          </span>
        </div>
        {authorizedCategories.map((category) => {
          const categoryPathMap: Record<string, string> = {
            integration: 'accounting-integration',
            people: 'salary',
            resources: 'inventory',
            purchase: 'bill-management',
            transport: 'fleet',
            students: 'student-management',
            examination: 'examinations',
            planning: 'budgets',
            fees: 'fee-management',
            governance: 'workflows',
            system: 'settings',
          };
          const categoryPath = categoryPathMap[category.id] ?? category.id;
          const categoryModules = getModulesForCategory(category.id, portalId);
          const active = category.id === 'home'
            ? pathname === '/dashboard' || categoryModules.some((module) => pathname === module.path.split('?')[0])
            : categoryModules.some((module) => pathname === module.path.split('?')[0])
              || pathname.startsWith(`/dashboard/${categoryPath}`);
          return (
            <button
              key={category.id}
              type="button"
              title={`${category.label} (${category.keyGuideLetter})`}
              aria-label={isPunjabi ? category.punjabiLabel : category.label}
              aria-current={active ? 'page' : undefined}
              onClick={() => {
                setKeyGuideCategory(category);
                setKeyGuideLevel(2);
                setKeyGuideOpen(true);
              }}
              className={cn(
                'inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F8D26A]',
                active
                  ? 'border-[#E5BA55] bg-[#D4A843] text-[#102D50] shadow-sm'
                  : effectiveTheme === 'light'
                    ? 'border-slate-300 bg-slate-100 text-[#173B66] hover:border-slate-400 hover:bg-white'
                    : 'border-white/15 bg-white/5 text-white hover:border-white/35 hover:bg-white/15'
              )}
            >
              <span className="rounded bg-black/15 px-1 font-mono text-[10px]">{category.keyGuideLetter}</span>
              {isPunjabi ? category.punjabiLabel : category.label}
            </button>
          );
        })}
        <button
          type="button"
          title="More desktop commands"
          aria-label="More desktop commands"
          aria-haspopup="dialog"
          aria-expanded={workspaceCommandsOpen}
          data-desktop-more
          onClick={() => openCommandPanel('file')}
          className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border border-[#D4A843]/60 bg-[#173B66] px-2.5 text-xs font-semibold text-[#F8D26A] transition-colors hover:border-[#F8D26A] hover:bg-[#234D7A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F8D26A]"
        >
          <span className="rounded bg-[#D4A843] px-1 font-mono text-[10px] font-black text-[#102D50]">…</span>
          More
        </button>
        <button
          type="button"
          title="Go To / Search anything... (Ctrl+K)"
          aria-label="Go To / Search anything"
          aria-keyshortcuts="Control+K"
          onClick={() => setGatewayOpen(true)}
          className="ml-auto inline-flex min-h-8 min-w-[205px] shrink-0 items-center justify-between gap-2 rounded-md border border-[#C7D4E4] bg-white/95 px-3 text-xs font-semibold text-[#173B66] shadow-sm transition-colors hover:border-[#9FB3CC] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F8D26A]"
        >
          <span className="truncate">Go To / Search anything...</span>
          <Kbd className="h-4 border-[#BDCDDE] bg-[#EDF3FA] text-[10px] text-[#173B66]">Ctrl+K</Kbd>
        </button>
      </nav>

      <DesktopWorkspaceCommands
        showBar={false}
        initialPanel={workspaceCommandsPanel}
        compact={prefs.layoutMode === 'focus'}
        open={workspaceCommandsOpen}
        onOpenChange={setWorkspaceCommandsOpen}
        onOpenFilePreview={openFilePreview}
        groups={workspaceCommandGroups}
        functionKeys={prefs.shortcutBarPosition === 'hidden' ? [] : functionKeys}
        onFunctionKey={(fk) => {
          const match = functionKeys.find((item) => item.key === fk.key);
          if (match) executeFunctionKey(match, 'strip');
        }}
      />

      {/* Row 2: Active Slide Heading + Contextual Slide / Document Functions */}
      <div
        aria-label="Active workspace header and contextual functions"
        className="no-print flex items-center justify-between gap-3 px-3 h-9 bg-[#F4F7FA] border-b border-[#D5DFE9] text-[#172B45] overflow-x-auto shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <h1 className="text-sm font-black tracking-tight text-[#102D50] truncate">
            {activeDocument.open ? activeDocument.title : resolveTabLabel(fullRoute)}
          </h1>
          {activeDocument.open && (
            <Badge className="h-5 bg-[#D4A843]/20 text-[#102D50] border-[#D4A843]/50 text-[10px] font-bold uppercase">
              {activeDocument.mode === 'excel' ? 'Excel 2.0' : 'PDF Designer'}
            </Badge>
          )}
          {prefs.layoutMode === 'focus' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-keyshortcuts="Control+F1"
              className="h-6 gap-1.5 border-[#C7D4E4] bg-white px-2 text-[11px] text-[#173B66] hover:bg-[#E2E9F2]"
              onClick={toggleFocusMode}
            >
              {isPunjabi ? 'ਫੋਕਸ ਤੋਂ ਬਾਹਰ' : 'Exit Focus'}
              <Kbd className="hidden h-4 border-[#BDCDDE] bg-[#EDF3FA] text-[#173B66] sm:inline-flex">Ctrl+F1</Kbd>
            </Button>
          )}
        </div>
        {activeDocument.open ? (
          <div aria-label="Contextual document commands" className="flex items-center gap-1.5 overflow-x-auto shrink-0">
            {[
              { key: 'F2', label: 'Edit', cmd: 'edit' as const },
              { key: 'Ctrl+S', label: 'Save', cmd: 'save' as const },
              { key: 'Ctrl+Shift+S', label: 'Save As', cmd: 'save-as' as const },
              ...(activeDocument.mode === 'excel'
                ? [{ key: 'F9', label: 'Recalc', cmd: 'recalculate' as const }, { key: 'PDF', label: 'PDF Layout', cmd: 'switch-pdf' as const }]
                : [{ key: 'Layout', label: 'PDF Layout', cmd: 'toggle-designer' as const }]),
              { key: 'Ctrl+P', label: 'Print', cmd: 'print' as const },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => dispatchDocumentCommand(item.cmd)}
                className="inline-flex items-center gap-1.5 h-7 rounded-md border border-[#C7D4E4] bg-white px-2 text-xs font-semibold text-[#102D50] shrink-0 transition-colors hover:border-[#9FB3CC] hover:bg-[#EAF1FA]"
              >
                <span className="rounded bg-[#102D50]/10 px-1 py-0.5 font-mono text-[10px] font-black text-[#102D50]">{item.key}</span>
                <span>{item.label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => executeFunctionKey({ key: 'F1', label: 'Help', actionId: 'help' }, 'strip')}
              className="inline-flex items-center gap-1.5 h-7 rounded-md border border-[#C7D4E4] bg-white px-2 text-xs font-semibold text-[#102D50] shrink-0 transition-colors hover:border-[#9FB3CC] hover:bg-[#EAF1FA]"
            >
              <span className="rounded bg-[#102D50]/10 px-1 py-0.5 font-mono text-[10px] font-black text-[#102D50]">F1</span>
              <span>Help</span>
            </button>
          </div>
        ) : prefs.shortcutBarPosition !== 'hidden' && functionKeys.length > 0 && (
          <div aria-label="Contextual function commands" className="flex items-center gap-1.5 overflow-x-auto shrink-0">
            {functionKeys.map((fk) => (
              <button
                key={fk.key}
                type="button"
                disabled={fk.disabled}
                title={fk.disabled ? fk.disabledReason : fk.description || `${fk.key}: ${fk.label}`}
                aria-label={`${fk.key} ${fk.label}`}
                onClick={() => executeFunctionKey(fk, 'strip')}
                className={cn(
                  'inline-flex items-center gap-1.5 h-7 rounded-md border border-[#C7D4E4] bg-white px-2 text-xs font-semibold text-[#102D50] shrink-0 transition-colors hover:border-[#9FB3CC] hover:bg-[#EAF1FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#102D50]',
                  fk.disabled && 'opacity-45 cursor-not-allowed'
                )}
              >
                <span className="rounded bg-[#102D50]/10 px-1 py-0.5 font-mono text-[10px] font-black text-[#102D50]">
                  {fk.key}
                </span>
                <span>{fk.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Workspace Tabs (32px target) with Pinning, Drag-and-Drop & Context Menu */}
      {prefs.layoutMode !== 'focus' && prefs.showWorkspaceTabs && openTabs.length > 0 && (
        <div className="flex items-center justify-between gap-1 px-2 h-8 bg-[#E6ECF4] border-b border-[#D5DFE9] shrink-0">
          <div role="tablist" aria-label="Open workspaces" className="flex items-center gap-1 overflow-x-auto flex-1">
            {openTabs.map((tab) => {
              const active = tab.path === fullRoute;
              const dirty = isWorkspaceDirty(tab.path);
              return (
                <div
                  key={tab.path}
                  role="presentation"
                  className="relative flex shrink-0 items-center"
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
                >
                  <button
                    type="button"
                    role="tab"
                    id={workspaceTabDomId(tab.path)}
                    aria-controls="desktop-workspace-panel"
                    aria-selected={active}
                    aria-label={`${tab.label}${dirty ? ', unsaved changes' : ''}${active ? ', current workspace' : ''}`}
                    aria-keyshortcuts="ArrowLeft ArrowRight Home End Enter Space"
                    tabIndex={active ? 0 : -1}
                    onClick={() => navigateTo(tab.path)}
                    onKeyDown={(event) => {
                      const tabList = event.currentTarget.closest('[role="tablist"]');
                      const tabs = Array.from(tabList?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
                      const currentIndex = tabs.indexOf(event.currentTarget);
                      let targetIndex = -1;
                      if (event.key === 'ArrowRight') targetIndex = (currentIndex + 1) % tabs.length;
                      else if (event.key === 'ArrowLeft') targetIndex = (currentIndex - 1 + tabs.length) % tabs.length;
                      else if (event.key === 'Home') targetIndex = 0;
                      else if (event.key === 'End') targetIndex = tabs.length - 1;
                      if (targetIndex >= 0 && tabs[targetIndex]) {
                        event.preventDefault();
                        tabs[targetIndex].focus();
                      } else if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        navigateTo(tab.path);
                      }
                    }}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-t-[4px] border border-b-0 px-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#102D50]',
                      active
                        ? 'bg-white border-[#D4A843] border-t-2 border-t-[#D4A843] font-semibold text-[#102D50] shadow-[0_-1px_0_rgba(212,168,67,0.12)]'
                        : 'bg-[#DDE5F0] border-transparent text-slate-600 hover:bg-white/70'
                    )}
                  >
                    {tab.pinned && <Pin className="h-3 w-3 text-[#D4A843]" aria-hidden="true" />}
                    <span className="truncate max-w-[150px]">{tab.label}</span>
                    {dirty && <span className="h-2 w-2 rounded-full bg-amber-500" title="Unsaved changes" aria-hidden="true" />}
                  </button>
                  {!tab.pinned && openTabs.length > 1 && (
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        closeTabSafely(tab.path);
                      }}
                      aria-label={`Close ${tab.label}`}
                      title={`Close ${tab.label}`}
                      className="rounded p-0.5 opacity-60 hover:bg-slate-200 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#102D50]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}

                  {tabContextPath === tab.path && (
                    <div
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
                        onClick={() => closeOtherTabsSafely(tab.path)}
                      >
                        Close Other Tabs
                      </button>
                      <button
                        type="button"
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-100"
                        onClick={() => {
                          updatePrefs({ splitScreenPath: tab.path });
                          setTabContextPath(null);
                        }}
                      >
                        Open in Split View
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

        </div>
      )}

      {/* Main Workspace (supports Single & Side-by-Side Split-Screen Mode) */}
      <div className="flex-1 flex min-h-0 overflow-hidden bg-white select-text">
        <main
          id="desktop-workspace-panel"
          role={prefs.layoutMode !== 'focus' && prefs.showWorkspaceTabs && openTabs.length > 0 ? 'tabpanel' : undefined}
          aria-labelledby={prefs.layoutMode !== 'focus' && prefs.showWorkspaceTabs && openTabs.length > 0 ? workspaceTabDomId(fullRoute) : undefined}
          tabIndex={prefs.layoutMode !== 'focus' && prefs.showWorkspaceTabs && openTabs.length > 0 ? 0 : undefined}
          className="flex-1 w-full max-w-none overflow-y-auto p-3 md:p-4 text-[#172B45] focus-visible:outline-none"
        >
          {children}
        </main>
        {prefs.layoutMode !== 'focus' && prefs.splitScreenPath && (
          <aside className="hidden lg:flex w-[44%] flex-col border-l-2 border-[#D5DFE9] bg-slate-50">
            <div className="flex items-center justify-between gap-2 border-b bg-[#E6ECF4] px-2.5 py-1.5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Columns2 className="h-3.5 w-3.5 text-[#102D50] shrink-0" />
                <select
                  aria-label="Split View Workspace"
                  className="rounded border border-[#C7D4E4] bg-white px-2 py-0.5 text-xs font-semibold text-[#102D50] max-w-[240px]"
                  value={prefs.splitScreenPath}
                  onChange={(e) => updatePrefs({ splitScreenPath: e.target.value })}
                >
                  {openTabs.map((t) => (
                    <option key={t.path} value={t.path}>
                      {t.label}
                    </option>
                  ))}
                  {!openTabs.some((t) => t.path === prefs.splitScreenPath) && (
                    <option value={prefs.splitScreenPath}>{prefs.splitScreenPath}</option>
                  )}
                </select>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => navigateTo(prefs.splitScreenPath!)}
                  className="rounded px-2 py-0.5 text-[11px] font-semibold text-[#102D50] hover:bg-white"
                >
                  Focus
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ splitScreenPath: null })}
                  className="rounded p-0.5 text-slate-600 hover:bg-white"
                  title="Close Split View"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <iframe
              title="Split Screen Workspace"
              src={prefs.splitScreenPath}
              className="flex-1 w-full border-0 bg-white"
            />
          </aside>
        )}
      </div>

      {/* Bottom Desktop Utility Bar (directly above System Status Bar) */}
      {prefs.layoutMode !== 'focus' && (
        <div
          aria-label="Desktop utility bar"
          className="no-print flex items-center justify-between gap-2 px-2.5 h-9 bg-[#E6ECF4] border-t border-[#D5DFE9] text-xs text-[#172B45] overflow-x-auto shrink-0"
        >
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => openCommandPanel('file')}
              title="File commands & workspace export"
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold hover:bg-white"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[#102D50]" /> File
            </button>
            <button
              type="button"
              onClick={() => openCommandPanel('view')}
              title="View, Focus Mode & Density options"
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold hover:bg-white"
            >
              <LayoutTemplate className="h-3.5 w-3.5 text-[#102D50]" /> View
            </button>
            <button
              type="button"
              onClick={() => openCommandPanel('tools')}
              title="Explorer, Cloud Diagnostics & Tools"
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold hover:bg-white"
            >
              <Wrench className="h-3.5 w-3.5 text-[#102D50]" /> Tools
            </button>
            <button
              type="button"
              onClick={() => setPrefsOpen(true)}
              title="Desktop Layout, Density & Theme Settings (F12)"
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold hover:bg-white"
            >
              <Settings className="h-3.5 w-3.5 text-[#102D50]" /> Settings
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/dashboard/desktop-os?tab=backup', 'OS')}
              title="Encrypted Local Backup & Snapshot Vault (Ctrl+Shift+B)"
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold hover:bg-white"
            >
              <DatabaseBackup className="h-3.5 w-3.5 text-[#102D50]" /> Backup
            </button>
            <button
              type="button"
              onClick={() => {
                handleRefreshWorkspace();
                (window as any).electronAPI?.showNotification?.({
                  title: 'SGPC Ledger Desktop 6.0',
                  body: 'Workspace cache refreshed and cloud sync triggered.',
                });
              }}
              title="Sync & Refresh (F5)"
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold hover:bg-white"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#102D50]" /> Sync
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/dashboard/desktop-os?tab=devices', 'OS')}
              title="Biometric, Tally & Device Centre"
              className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs font-semibold hover:bg-white"
            >
              <MonitorSmartphone className="h-3.5 w-3.5 text-[#102D50]" /> Devices
            </button>
            <button
              type="button"
              onClick={() => setKeyGuideManagerOpen(true)}
              title="SGPC KeyGuide — 3-Level Shortcuts & Conflict Editor (Ctrl+/)"
              className="inline-flex h-7 items-center gap-1 rounded border border-[#D4A843]/60 bg-[#FAF6EE] px-2 text-xs font-semibold text-[#102D50] hover:bg-[#F5E6C4]"
            >
              <Keyboard className="h-3.5 w-3.5 text-[#B4851E]" /> KeyGuide
            </button>
            <button
              type="button"
              onClick={() =>
                updatePrefs({
                  splitScreenPath: prefs.splitScreenPath
                    ? null
                    : openTabs.find((t) => t.path !== fullRoute)?.path || '/dashboard/examinations',
                })
              }
              title="Toggle Split-Screen Side-by-Side Workspace"
              className={cn(
                'inline-flex h-7 items-center gap-1 rounded border px-2 text-xs font-semibold transition-colors',
                prefs.splitScreenPath
                  ? 'border-[#102D50] bg-[#102D50] text-white'
                  : 'border-[#C7D4E4] bg-white text-[#102D50] hover:bg-slate-50'
              )}
            >
              <Columns2 className="h-3.5 w-3.5" /> Split View
            </button>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-desktop-language-toggle
              onClick={toggleLanguage}
              title={isPunjabi ? 'Switch to English' : 'ਪੰਜਾਬੀ ਵਿੱਚ ਬਦਲੋ'}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#C7D4E4] bg-white px-2 text-xs font-bold text-[#102D50] hover:bg-slate-50"
            >
              <span data-no-translate="true">{isPunjabi ? 'ਪੰਜਾਬੀ | EN' : 'EN | ਪੰਜਾਬੀ'}</span>
            </button>
            <div
              data-fy-selector
              title="Switch Active Financial Year (F3)"
              className="inline-flex h-7 items-center rounded border border-[#102D50]/25 bg-white px-2 text-xs font-semibold text-[#173B66]"
            >
              <FinancialYearSelector compact />
            </div>
            <button
              type="button"
              onClick={() => {
                const api = (window as any).electronAPI;
                if (api?.checkOtaInteractive) api.checkOtaInteractive();
                else setAboutOpen(true);
              }}
              title="Check for Desktop Updates (Ctrl+Shift+U)"
              className="inline-flex h-7 items-center gap-1 rounded border border-[#C7D4E4] bg-white px-2 text-xs font-semibold text-[#102D50] hover:bg-slate-50"
            >
              <DownloadCloud className="h-3.5 w-3.5 text-[#102D50]" /> Updates
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/dashboard/desktop-os?tab=copilot', 'OS')}
              title="SGPC Copilot — Institutional Assistant (Ctrl+Shift+A)"
              className="inline-flex h-7 items-center gap-1 rounded border border-[#102D50]/30 bg-[#102D50] px-2.5 text-xs font-semibold text-white hover:bg-[#173B66]"
            >
              <Bot className="h-3.5 w-3.5 text-[#F8D26A]" /> Copilot
            </button>
          </div>
        </div>
      )}

      {/* Status Bar (~26px) with Independently Verified Sync Indicators */}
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
                {syncSnapshot?.internetVerified ? 'Online · Synced' : 'Local Engine Active'}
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
            <button
              type="button"
              onClick={() => {
                const fyTrigger = document.querySelector<HTMLElement>('[aria-label="Desktop utility bar"] [data-fy-selector] [role="combobox"], [data-fy-selector] [role="combobox"]');
                fyTrigger?.click();
              }}
              title="Change Financial Year (F3)"
              className="rounded bg-[#D4A843]/20 px-1.5 py-0.5 font-mono font-bold text-[#F8D26A] hover:bg-[#D4A843]/30"
            >
              FY {selectedFinancialYear || '2026-27'}
            </button>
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
              <RefreshCw className="h-3 w-3" /> Desktop 6.0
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
        onOpenManager={() => setKeyGuideManagerOpen(true)}
      />

      <SgpcKeyGuideManagerDialog
        open={keyGuideManagerOpen}
        onOpenChange={setKeyGuideManagerOpen}
        portalId={portalId}
        customShortcuts={prefs.customShortcuts || {}}
        onUpdateCustomShortcuts={(next) => updatePrefs({ customShortcuts: next })}
        onNavigate={(route) => navigateTo(route)}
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
            <DialogTitle className="text-base font-black">Desktop 6.0 Layout, Density &amp; Theme Studio</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold">Navigation Layout</div>
              <div className="grid grid-cols-2 gap-2">
                {(['upper', 'focus'] as DesktopLayoutMode[]).map((mode) => (
                  <Button
                    key={mode}
                    size="sm"
                    variant={(prefs.layoutMode === 'focus') === (mode === 'focus') ? 'default' : 'outline'}
                    className="capitalize text-xs"
                    onClick={() => updatePrefs({ layoutMode: mode })}
                  >
                    {mode === 'focus' ? 'Focus Mode' : 'Command Header'}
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
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                System follows the Windows light or dark appearance and updates when the setting changes.
              </p>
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

function workspaceTabDomId(path: string): string {
  return `desktop-workspace-tab-${encodeURIComponent(path)}`;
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
