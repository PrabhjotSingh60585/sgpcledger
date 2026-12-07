'use client';

import * as React from 'react';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  ShieldCheck,
  GraduationCap,
  Landmark,
  ClipboardCheck,
  Users,
  Sparkles,
  Globe,
  ExternalLink,
  ArrowRight,
  Languages,
  Activity,
  Info,
  Download,
  Lock,
  Palette,
  Wifi,
  WifiOff,
  Server,
  CheckCircle2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { WhatsNewModal } from '@/components/system/whats-new-modal';
import { AboutDesktopDialog } from './about-desktop-dialog';
import { CloudSyncDiagnosticsDialog } from './cloud-sync-diagnostics-dialog';
import {
  CURRENT_APP_VERSION,
  DEVELOPER_CREDIT,
  PUBLIC_WEBSITE_URL,
  getLatestRelease,
} from '@/lib/desktop-release-manifest';
import {
  loadDesktopPreferences,
  saveDesktopPreferences,
  type DesktopThemePreset,
  resolveDesktopTheme,
} from '@/lib/desktop-preferences';
import { useUser } from '@/firebase';
import { useLanguage } from '@/context/language-context';
import { getActiveOfflineSession } from '@/lib/offline-auth';
import { cn } from '@/lib/utils';

interface LauncherPortalDef {
  index: number;
  key: string;
  name: string;
  punjabiName: string;
  description: string;
  loginPath: string;
  icon: any;
  accent: string;
}

const PORTALS: Omit<LauncherPortalDef, 'index'>[] = [
  {
    key: 'branch',
    name: 'Institutional Portal',
    punjabiName: 'ਸੰਸਥਾਗਤ ਪੋਰਟਲ',
    description: 'Daily institutional accounting, fees, salaries, budgets, grants, inventory, transport & local printing.',
    loginPath: '/login/branch',
    icon: Building2,
    accent: 'from-amber-500/20 to-amber-700/10 border-amber-400/35 text-amber-300',
  },
  {
    key: 'admin',
    name: 'Auditor Portal',
    punjabiName: 'ਆਡਿਟ ਪੋਰਟਲ',
    description: 'Cross-branch financial verification, voucher audit, BRS, period locks & discrepancy review.',
    loginPath: '/login/admin',
    icon: ShieldCheck,
    accent: 'from-sky-500/20 to-blue-700/10 border-sky-400/35 text-sky-300',
  },
  {
    key: 'principal',
    name: 'Principal Portal',
    punjabiName: 'ਪ੍ਰਿੰਸੀਪਲ ਪੋਰਟਲ',
    description: 'Institutional governance, Stage-1 approvals, staff oversight, documents & academic supervision.',
    loginPath: '/login/principal',
    icon: GraduationCap,
    accent: 'from-indigo-500/20 to-violet-700/10 border-indigo-400/35 text-indigo-300',
  },
  {
    key: 'staff',
    name: 'Staff Portal',
    punjabiName: 'ਸਟਾਫ਼ ਪੋਰਟਲ',
    description: 'Personal attendance, leave applications, timetable, assigned classes & payslip documents.',
    loginPath: '/login/staff',
    icon: Users,
    accent: 'from-teal-500/20 to-emerald-700/10 border-teal-400/35 text-teal-300',
  },
  {
    key: 'executive',
    name: 'Secretary Education Portal',
    punjabiName: 'ਸਕੱਤਰ ਸਿੱਖਿਆ ਪੋਰਟਲ',
    description: 'Executive sanction authority, Rs 5,000+ final financial clearance, budgets & institutional oversight.',
    loginPath: '/login/executive',
    icon: Landmark,
    accent: 'from-emerald-500/20 to-teal-700/10 border-emerald-400/35 text-emerald-300',
  },
  {
    key: 'assistant-director',
    name: 'Assistant Director Portal',
    punjabiName: 'ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ ਪੋਰਟਲ',
    description: 'Academic supervision, inspections, examination analytics, and institutional oversight.',
    loginPath: '/login/assistant-director',
    icon: ClipboardCheck,
    accent: 'from-cyan-500/20 to-teal-700/10 border-cyan-400/35 text-cyan-300',
  },
];

const DESKTOP_PORTALS = PORTALS.map((portal, index) => ({ ...portal, index: index + 1 }));
const PORTAL_SHORTCUT_RANGE = `1–${DESKTOP_PORTALS.length}`;

const LAST_PORTAL_KEY = 'sgpc_desktop_last_portal_v32';
const READ_RELEASES_KEY = 'sgpc_desktop_read_releases_v32';

const LAUNCHER_BG_BY_THEME: Record<DesktopThemePreset, string> = {
  navy: 'bg-[#071426] text-white',
  dark: 'bg-slate-950 text-slate-100',
  slate: 'bg-slate-900 text-slate-100',
  heritage: 'bg-[#121D2E] text-[#FAF6EE]',
  light: 'bg-[#EEF3F9] text-slate-900',
  system: 'bg-[#071426] text-white',
};

export function DesktopPortalLauncher() {
  const router = useRouter();
  const { user } = useUser();
  const { language: lang, toggleLanguage } = useLanguage();
  const [prefs, setPrefs] = useState(() => loadDesktopPreferences());
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);
  const [lastPortal, setLastPortal] = useState<string>('');
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [hasUnreadRelease, setHasUnreadRelease] = useState(false);
  const [statusData, setStatusData] = useState<{
    internetReachable: boolean;
    localEngineRunning: boolean;
    tallyConnected: boolean;
    version: string;
    otaAvailable: boolean;
    otaVersion: string;
  }>({
    internetReachable: false,
    localEngineRunning: true,
    tallyConnected: false,
    version: CURRENT_APP_VERSION,
    otaAvailable: false,
    otaVersion: '',
  });
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const effectiveTheme = resolveDesktopTheme(prefs.theme, systemPrefersDark);
  const isLightTheme = effectiveTheme === 'light';
  const latestRelease = getLatestRelease();

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const syncSystemTheme = () => setSystemPrefersDark(media.matches);
    syncSystemTheme();
    media.addEventListener('change', syncSystemTheme);
    return () => media.removeEventListener('change', syncSystemTheme);
  }, []);

  useEffect(() => {
    try {
      const remembered = localStorage.getItem(LAST_PORTAL_KEY) || '';
      const validRemembered = DESKTOP_PORTALS.some((portal) => portal.key === remembered) ? remembered : '';
      setLastPortal(validRemembered);
      if (remembered && !validRemembered) localStorage.removeItem(LAST_PORTAL_KEY);
      const readList: string[] = JSON.parse(localStorage.getItem(READ_RELEASES_KEY) || '[]');
      setHasUnreadRelease(!readList.includes(latestRelease.version));
    } catch { }
  }, [latestRelease.version]);

  // Run verified desktop connectivity & OTA checks on mount
  useEffect(() => {
    let cancelled = false;
    async function verifyEnvironment() {
      const api = (window as any).electronAPI;
      let internetReachable = false;
      let localEngineRunning = true;
      let tallyConnected = false;
      let version = CURRENT_APP_VERSION;
      let otaAvailable = false;
      let otaVersion = '';

      if (api?.runDiagnostics) {
        try {
          const d = await api.runDiagnostics();
          internetReachable = Boolean(d?.internetReachable);
          localEngineRunning = Boolean(d?.localEngineRunning);
          tallyConnected = Boolean(d?.tallyConnected);
          if (d?.version) version = String(d.version);
        } catch { }
      }
      if (api?.checkOta) {
        try {
          const ota = await api.checkOta();
          otaAvailable = Boolean(ota?.available);
          if (ota?.version || ota?.latestVersion) {
            otaVersion = String(ota.version || ota.latestVersion);
          }
        } catch { }
      }
      if (!cancelled) {
        setStatusData({ internetReachable, localEngineRunning, tallyConnected, version, otaAvailable, otaVersion });
      }
    }
    verifyEnvironment();
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen to Electron native menu commands
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api?.onDesktopCommand) return;
    return api.onDesktopCommand((cmd: { type?: string }) => {
      if (cmd?.type === 'open-about') setAboutOpen(true);
      if (cmd?.type === 'open-diagnostics') setDiagnosticsOpen(true);
      if (cmd?.type === 'open-whats-new') setWhatsNewOpen(true);
    });
  }, []);

  const handleSelectPortal = (portal: LauncherPortalDef) => {
    try {
      localStorage.setItem(LAST_PORTAL_KEY, portal.key);
      setLastPortal(portal.key);
    } catch { }
    // Selection is ONLY navigation to the verified portal login page — never grants access automatically.
    router.push(portal.loginPath);
  };

  const handleOpenWebsite = () => {
    const api = (window as any).electronAPI;
    if (api?.openPublicWebsite) {
      api.openPublicWebsite();
    } else {
      window.open(PUBLIC_WEBSITE_URL, '_blank', 'noopener,noreferrer');
    }
  };

  const handleCycleTheme = () => {
    const order: DesktopThemePreset[] = ['navy', 'heritage', 'dark', 'slate', 'light', 'system'];
    const idx = order.indexOf(prefs.theme);
    const nextTheme = order[(idx + 1) % order.length];
    const nextPrefs = { ...prefs, theme: nextTheme };
    setPrefs(nextPrefs);
    saveDesktopPreferences(nextPrefs);
  };

  // Portal number shortcuts plus diagnostics and updates.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || whatsNewOpen || aboutOpen || diagnosticsOpen ||
          document.documentElement.dataset.sgpcFilePreviewOpen === '1') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[1-9]$/.test(e.key)) {
        const idx = Number(e.key);
        const match = DESKTOP_PORTALS.find((p) => p.index === idx);
        if (match) {
          e.preventDefault();
          handleSelectPortal(match);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setDiagnosticsOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        handleOpenWebsite();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        (window as any).electronAPI?.checkOtaInteractive?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleCheckUpdates = async () => {
    const api = (window as any).electronAPI;
    setCheckingUpdate(true);
    try {
      if (api?.checkOtaInteractive) {
        await api.checkOtaInteractive();
      } else if (api?.checkOta) {
        const ota = await api.checkOta();
        setStatusData((prev) => ({
          ...prev,
          otaAvailable: Boolean(ota?.available),
          otaVersion: ota?.version || ota?.latestVersion ? String(ota.version || ota.latestVersion) : prev.otaVersion,
        }));
      }
    } catch { } finally {
      setCheckingUpdate(false);
    }
  };

  const hasActiveSession = Boolean(user || getActiveOfflineSession());

  return (
    <div
      className={cn(
        'min-h-screen flex flex-col justify-between relative overflow-x-hidden transition-colors',
        LAUNCHER_BG_BY_THEME[effectiveTheme] || LAUNCHER_BG_BY_THEME.navy
      )}
      style={{ fontFamily: "'Noto Sans Gurmukhi', 'Raavi', 'Segoe UI', sans-serif" }}
    >
      {/* Subtle Navy & Gold Ambient Layer */}
      {!isLightTheme && (
        <div className="fixed inset-0 pointer-events-none z-0">
          <div className="absolute -top-36 -left-36 w-[30rem] h-[30rem] rounded-full bg-[#D4A843]/10 blur-[120px]" />
          <div className="absolute -bottom-36 -right-36 w-[30rem] h-[30rem] rounded-full bg-sky-500/10 blur-[120px]" />
        </div>
      )}

      {/* Top Desktop Launcher Bar */}
      <header
        className={cn(
          'relative z-10 border-b px-5 sm:px-8 py-3.5 backdrop-blur-md',
          isLightTheme
            ? 'bg-white/90 border-slate-200 text-slate-900'
            : 'bg-[#08172C]/90 border-[#D4A843]/25 text-white'
        )}
      >
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <img
              src="/sgpc-desktop-logo.svg"
              alt="SGPC Ledger Desktop"
              className="h-11 w-11 rounded-xl border border-[#D4A843]/50 shadow-md shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-black tracking-wide">SGPC LEDGER</span>
                <Badge className="bg-[#D4A843] text-[#0A1D37] font-black text-[10px]">
                  v{statusData.version}
                </Badge>
              </div>
              <p className={cn('text-[11px] font-semibold', isLightTheme ? 'text-slate-600' : 'text-[#F8D26A]')}>
                {lang === 'pa' ? 'ਪੇਸ਼ੇਵਰ ਡੈਸਕਟਾਪ ERP' : 'Professional Desktop ERP'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live Verified Status Chips */}
            <div
              className={cn(
                'hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[11px] font-semibold',
                isLightTheme ? 'bg-slate-100 border-slate-200 text-slate-700' : 'bg-[#0B203B] border-white/10 text-slate-200'
              )}
            >
              {statusData.internetReachable ? (
                <Wifi className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span>{statusData.internetReachable ? 'Cloud Ready' : 'Offline Standalone'}</span>
              <span className="opacity-30">|</span>
              <Server className={cn('h-3.5 w-3.5', statusData.tallyConnected ? 'text-emerald-400' : 'text-slate-400')} />
              <span>{statusData.tallyConnected ? 'Tally 9000 Live' : 'Tally Standby'}</span>
            </div>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={toggleLanguage}
              className={cn(
                'h-8 px-2.5 text-xs gap-1.5',
                isLightTheme ? 'border-slate-300' : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
              )}
            >
              <Languages className="h-3.5 w-3.5 text-[#D4A843]" />
              <span>{lang === 'pa' ? 'English' : 'ਪੰਜਾਬੀ'}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCycleTheme}
              title={`Theme: ${prefs.theme} (click to cycle all 6 themes)`}
              className={cn(
                'h-8 px-2.5 text-xs gap-1.5 capitalize',
                isLightTheme ? 'border-slate-300' : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
              )}
            >
              <Palette className="h-3.5 w-3.5 text-[#D4A843]" />
              <span>{prefs.theme}</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setDiagnosticsOpen(true)}
              className={cn(
                'h-8 px-2.5 text-xs gap-1.5',
                isLightTheme ? 'border-slate-300' : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
              )}
            >
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Diagnostics</span>
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setWhatsNewOpen(true);
                setHasUnreadRelease(false);
                try {
                  localStorage.setItem(READ_RELEASES_KEY, JSON.stringify([latestRelease.version]));
                } catch { }
              }}
              className={cn(
                'h-8 px-2.5 text-xs gap-1.5 relative',
                isLightTheme ? 'border-amber-400 bg-amber-50 text-amber-900' : 'border-[#D4A843]/40 bg-[#D4A843]/15 text-[#F8D26A] hover:bg-[#D4A843]/25'
              )}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>What&apos;s New</span>
              {hasUnreadRelease && (
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              )}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAboutOpen(true)}
              className={cn(
                'h-8 px-2.5 text-xs gap-1.5',
                isLightTheme ? 'border-slate-300' : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
              )}
            >
              <Info className="h-3.5 w-3.5 text-sky-400" />
              <span className="hidden sm:inline">About</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Launcher Workspace */}
      <main className="desktop-portal-content relative z-10 flex-1 max-w-7xl w-full mx-auto px-5 sm:px-8 py-6 space-y-6">
        {/* Version & Live Update Banner */}
        <section
          aria-label="Desktop Version and Release Status"
          className={cn(
            'rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm',
            isLightTheme
              ? 'bg-gradient-to-r from-slate-50 via-white to-amber-50/60 border-slate-200 text-slate-900'
              : 'bg-gradient-to-r from-[#0B203B]/95 via-[#102D50]/90 to-[#0C2442]/95 border-[#D4A843]/35 text-white'
          )}
        >
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-[#D4A843] text-[#0A1D37] font-black text-[11px] px-2.5 py-0.5">
                v{statusData.version}
              </Badge>
              <span className={cn('text-[11px] font-mono font-semibold', isLightTheme ? 'text-slate-500' : 'text-[#F8D26A]')}>
                Build {latestRelease.buildNumber}
              </span>
              <span className={cn('text-[11px] font-semibold', isLightTheme ? 'text-slate-400' : 'text-slate-400')}>·</span>
              <span className={cn('text-xs font-bold truncate', isLightTheme ? 'text-slate-800' : 'text-slate-100')}>
                {latestRelease.releaseName}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {latestRelease.highlights.slice(0, 3).map((item) => (
                <span
                  key={item.id}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold',
                    isLightTheme
                      ? 'bg-white border-slate-200 text-slate-700'
                      : 'bg-[#071426]/80 border-white/12 text-slate-200'
                  )}
                >
                  <Sparkles className="h-3 w-3 text-[#D4A843]" />
                  {item.title}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold',
                statusData.otaAvailable
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : isLightTheme
                    ? 'border-slate-200 bg-white text-slate-600'
                    : 'border-white/10 bg-[#071426]/70 text-slate-300'
              )}
            >
              <CheckCircle2 className={cn('h-3.5 w-3.5', statusData.otaAvailable ? 'text-emerald-400' : 'text-sky-400')} />
              <span>
                {statusData.otaAvailable
                  ? `Update ready${statusData.otaVersion ? `: v${statusData.otaVersion}` : ''}`
                  : `Running latest v${statusData.version}`}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant={statusData.otaAvailable ? 'default' : 'outline'}
              disabled={checkingUpdate}
              onClick={() => void handleCheckUpdates()}
              className={cn(
                'h-8 text-xs font-bold gap-1.5',
                statusData.otaAvailable
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : isLightTheme
                    ? 'border-slate-300 text-slate-800'
                    : 'border-[#D4A843]/40 bg-[#D4A843]/15 text-[#F8D26A] hover:bg-[#D4A843]/25'
              )}
              title="Check for Desktop Updates (Ctrl+Shift+U)"
            >
              <Download className="h-3.5 w-3.5" />
              {checkingUpdate
                ? 'Checking…'
                : statusData.otaAvailable
                  ? `Install Update${statusData.otaVersion ? ` v${statusData.otaVersion}` : ''}`
                  : 'Check for Updates'}
            </Button>
          </div>
        </section>

        {/* Heading & Verified Active Session Prompt */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              {lang === 'pa' ? 'ਤੁਹਾਡੀ ਸੰਸਥਾ। ਇੱਕ ਕਾਰਜ-ਖੇਤਰ।' : 'Your institution. One workspace.'}
            </h1>
            <p className={cn('text-xs sm:text-sm font-medium', isLightTheme ? 'text-slate-600' : 'text-slate-300')}>
              {lang === 'pa'
                ? `ਸੁਰੱਖਿਅਤ ਲੌਗਇਨ ਲਈ ਆਪਣਾ ਅਧਿਕਾਰਤ ਪੋਰਟਲ ਚੁਣੋ (ਕੀਬੋਰਡ: ${PORTAL_SHORTCUT_RANGE} ਦਬਾਓ)।`
                : `Select a portal to continue securely. Press ${PORTAL_SHORTCUT_RANGE} to open a portal.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusData.otaAvailable && (
              <Button
                type="button"
                size="sm"
                onClick={() => (window as any).electronAPI?.checkOtaInteractive?.()}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                Update Available
              </Button>
            )}
            {hasActiveSession && (
              <Button
                type="button"
                size="sm"
                onClick={() => router.push('/dashboard')}
                className="bg-[#D4A843] hover:bg-[#e5b952] text-[#0A1D37] font-black text-xs gap-1.5 shadow-md"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Resume Authorized Session
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        {/* Institutional Portal Cards */}
        <section aria-label="Institutional Desktop Portals" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DESKTOP_PORTALS.map((portal) => {
            const Icon = portal.icon;
            const isRemembered = lastPortal === portal.key;
            return (
              <button
                key={portal.key}
                type="button"
                onClick={() => handleSelectPortal(portal)}
                className={cn(
                  'group text-left rounded-2xl border p-4 transition-all duration-200 flex flex-col justify-between gap-3 relative overflow-hidden focus:outline-none focus:ring-2 focus:ring-[#D4A843]',
                  isLightTheme
                    ? 'bg-white border-slate-200 hover:border-[#102D50] shadow-sm hover:shadow-md text-slate-900'
                    : 'bg-[#0C213E]/90 border-white/12 hover:border-[#D4A843]/70 hover:bg-[#102D50] shadow-lg text-white',
                  isRemembered && 'ring-1 ring-[#D4A843]/60'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        'h-11 w-11 rounded-xl border bg-gradient-to-br flex items-center justify-center shrink-0 transition-transform group-hover:scale-105',
                        portal.accent
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-black tracking-tight truncate group-hover:text-[#F8D26A] transition-colors">
                        {lang === 'pa' ? portal.punjabiName : portal.name}
                      </h2>
                      <p className={cn('text-[11px] font-medium truncate', isLightTheme ? 'text-slate-500' : 'text-slate-400')}>
                        {lang === 'pa' ? portal.name : portal.punjabiName}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isRemembered && (
                      <Badge className="bg-[#D4A843]/20 text-[#F8D26A] border border-[#D4A843]/40 text-[9px]">
                        Last
                      </Badge>
                    )}
                    <span
                      className={cn(
                        'h-6 w-6 rounded-md font-mono text-xs font-black flex items-center justify-center border',
                        isLightTheme
                          ? 'bg-slate-100 border-slate-300 text-slate-700'
                          : 'bg-[#071426] border-[#D4A843]/40 text-[#F8D26A]'
                      )}
                    >
                      {portal.index}
                    </span>
                  </div>
                </div>

                <p className={cn('text-xs leading-relaxed line-clamp-2', isLightTheme ? 'text-slate-600' : 'text-slate-300')}>
                  {portal.description}
                </p>

                <div
                  className={cn(
                    'pt-2.5 border-t flex items-center justify-between text-[11px] font-bold',
                    isLightTheme ? 'border-slate-100 text-[#102D50]' : 'border-white/10 text-[#F8D26A]'
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    <Lock className="h-3 w-3" />
                    Secure Login (2FA Enforced)
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </button>
            );
          })}
        </section>

        {/* Bottom Cards: What's New & Animated Visit Public Website Card */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => {
              setWhatsNewOpen(true);
              setHasUnreadRelease(false);
              try {
                localStorage.setItem(READ_RELEASES_KEY, JSON.stringify([latestRelease.version]));
              } catch { }
            }}
            className={cn(
              'group text-left rounded-2xl border p-4 transition-all flex items-center justify-between gap-4',
              isLightTheme
                ? 'bg-white border-slate-200 hover:border-amber-500 text-slate-900 shadow-sm'
                : 'bg-[#0B203B]/90 border-white/12 hover:border-[#D4A843]/60 text-white'
            )}
          >
            <div className="flex items-center gap-3.5">
              <div className="h-11 w-11 rounded-xl bg-[#D4A843]/15 border border-[#D4A843]/40 flex items-center justify-center text-[#F8D26A] shrink-0">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-black flex items-center gap-2">
                  What&apos;s New in v{latestRelease.version}
                  {hasUnreadRelease && (
                    <Badge className="bg-emerald-500 text-slate-950 font-black text-[9px]">NEW</Badge>
                  )}
                </div>
                <p className={cn('text-xs mt-0.5 line-clamp-2', isLightTheme ? 'text-slate-600' : 'text-slate-300')}>
                  {latestRelease.summary}
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#D4A843] shrink-0 transition-transform group-hover:translate-x-1" />
          </button>

          {/* Animated Visit Public Website Card */}
          <button
            type="button"
            onClick={handleOpenWebsite}
            className={cn(
              'group text-left rounded-2xl border p-4 transition-all duration-300 flex items-center justify-between gap-4 relative overflow-hidden',
              isLightTheme
                ? 'bg-gradient-to-r from-[#102D50] to-[#173B66] border-[#D4A843] text-white shadow-md hover:shadow-xl'
                : 'bg-gradient-to-r from-[#0B203B] via-[#102D50] to-[#0C2442] border-[#D4A843]/55 hover:border-[#F8D26A] text-white shadow-lg'
            )}
          >
            {/* Hover Illumination Sweep */}
            <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 motion-reduce:hidden bg-gradient-to-r from-transparent via-[#F8D26A]/15 to-transparent pointer-events-none" />

            <div className="relative z-10 flex items-center gap-3.5">
              <div className="h-11 w-11 rounded-xl bg-[#D4A843]/20 border border-[#F8D26A]/50 flex items-center justify-center text-[#F8D26A] shrink-0">
                <Globe className="h-5 w-5 animate-spin motion-reduce:animate-none" style={{ animationDuration: '14s' }} />
              </div>
              <div>
                <div className="text-sm font-black flex items-center gap-2 text-white">
                  Visit Public Website
                  <Badge className="bg-[#D4A843]/25 text-[#F8D26A] border border-[#D4A843]/40 text-[9px] font-mono">
                    sgpcledger.org
                  </Badge>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  Explore sgpcledger.org in your default external web browser.
                </p>
              </div>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 text-[#F8D26A] font-bold text-xs shrink-0">
              <ExternalLink className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none" />
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transform-none" />
            </div>
          </button>
        </section>
      </main>

      {/* Footer */}
      <footer
        className={cn(
          'relative z-10 border-t px-5 sm:px-8 py-3 text-xs',
          isLightTheme
            ? 'bg-white border-slate-200 text-slate-600'
            : 'bg-[#061222] border-white/10 text-slate-400'
        )}
      >
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            SGPC Ledger Desktop ERP · Build {latestRelease.buildNumber} · Press <kbd className="font-mono text-[#D4A843]">{PORTAL_SHORTCUT_RANGE}</kbd> for Portal, <kbd className="font-mono text-[#D4A843]">Ctrl+Shift+D</kbd> Diagnostics
          </span>
          <span className={cn('font-bold', isLightTheme ? 'text-[#102D50]' : 'text-[#F8D26A]')}>
            {DEVELOPER_CREDIT}
          </span>
        </div>
      </footer>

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
      />
    </div>
  );
}
