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
  FileCheck2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { WhatsNewModal } from '@/components/system/whats-new-modal';
import { AboutDesktopDialog } from './about-desktop-dialog';
import { DesktopAgreementDialog } from './desktop-agreement-dialog';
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
  punjabiDescription: string;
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
    punjabiDescription: 'ਰੋਜ਼ਾਨਾ ਸੰਸਥਾਗਤ ਲੇਖਾ, ਫ਼ੀਸ, ਤਨਖ਼ਾਹ, ਬਜਟ, ਗ੍ਰਾਂਟ, ਭੰਡਾਰ, ਆਵਾਜਾਈ ਅਤੇ ਸਥਾਨਕ ਪ੍ਰਿੰਟਿੰਗ।',
    loginPath: '/login/branch',
    icon: Building2,
    accent: 'from-amber-500/20 to-amber-700/10 border-amber-400/35 text-amber-300',
  },
  {
    key: 'admin',
    name: 'Auditor Portal',
    punjabiName: 'ਆਡਿਟ ਪੋਰਟਲ',
    description: 'Cross-branch financial verification, voucher audit, BRS, period locks & discrepancy review.',
    punjabiDescription: 'ਅੰਤਰ-ਸ਼ਾਖ਼ਾ ਵਿੱਤੀ ਤਸਦੀਕ, ਵਾਊਚਰ ਆਡਿਟ, BRS, ਮਿਆਦ ਲਾਕ ਅਤੇ ਫ਼ਰਕ ਸਮੀਖਿਆ।',
    loginPath: '/login/admin',
    icon: ShieldCheck,
    accent: 'from-sky-500/20 to-blue-700/10 border-sky-400/35 text-sky-300',
  },
  {
    key: 'principal',
    name: 'Principal Portal',
    punjabiName: 'ਪ੍ਰਿੰਸੀਪਲ ਪੋਰਟਲ',
    description: 'Institutional governance, Stage-1 approvals, staff oversight, documents & academic supervision.',
    punjabiDescription: 'ਸੰਸਥਾਗਤ ਪ੍ਰਬੰਧ, ਪੜਾਅ-1 ਮਨਜ਼ੂਰੀਆਂ, ਸਟਾਫ਼ ਨਿਗਰਾਨੀ, ਦਸਤਾਵੇਜ਼ ਅਤੇ ਅਕਾਦਮਿਕ ਨਿਰੀਖਣ।',
    loginPath: '/login/principal',
    icon: GraduationCap,
    accent: 'from-indigo-500/20 to-violet-700/10 border-indigo-400/35 text-indigo-300',
  },
  {
    key: 'staff',
    name: 'Staff Portal',
    punjabiName: 'ਸਟਾਫ਼ ਪੋਰਟਲ',
    description: 'Personal attendance, leave applications, timetable, assigned classes & payslip documents.',
    punjabiDescription: 'ਨਿੱਜੀ ਹਾਜ਼ਰੀ, ਛੁੱਟੀ ਅਰਜ਼ੀਆਂ, ਸਮਾਂ-ਸਾਰਣੀ, ਨਿਰਧਾਰਤ ਜਮਾਤਾਂ ਅਤੇ ਤਨਖ਼ਾਹ ਸਲਿੱਪ ਦਸਤਾਵੇਜ਼।',
    loginPath: '/login/staff',
    icon: Users,
    accent: 'from-teal-500/20 to-emerald-700/10 border-teal-400/35 text-teal-300',
  },
  {
    key: 'executive',
    name: 'Secretary Education Portal',
    punjabiName: 'ਸਕੱਤਰ ਸਿੱਖਿਆ ਪੋਰਟਲ',
    description: 'Executive sanction authority, Rs 5,000+ final financial clearance, budgets & institutional oversight.',
    punjabiDescription: 'ਕਾਰਜਕਾਰੀ ਮਨਜ਼ੂਰੀ ਅਧਿਕਾਰ, ₹5,000+ ਅੰਤਿਮ ਵਿੱਤੀ ਪ੍ਰਵਾਨਗੀ, ਬਜਟ ਅਤੇ ਸੰਸਥਾਗਤ ਨਿਗਰਾਨੀ।',
    loginPath: '/login/executive',
    icon: Landmark,
    accent: 'from-emerald-500/20 to-teal-700/10 border-emerald-400/35 text-emerald-300',
  },
  {
    key: 'assistant-director',
    name: 'Assistant Director Portal',
    punjabiName: 'ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ ਪੋਰਟਲ',
    description: 'Academic supervision, inspections, examination analytics, and institutional oversight.',
    punjabiDescription: 'ਅਕਾਦਮਿਕ ਨਿਗਰਾਨੀ, ਨਿਰੀਖਣ, ਪ੍ਰੀਖਿਆ ਵਿਸ਼ਲੇਸ਼ਣ ਅਤੇ ਸੰਸਥਾਗਤ ਨਿਗਰਾਨੀ।',
    loginPath: '/login/assistant-director',
    icon: ClipboardCheck,
    accent: 'from-cyan-500/20 to-teal-700/10 border-cyan-400/35 text-cyan-300',
  },
];

const DESKTOP_PORTALS = PORTALS.map((portal, index) => ({ ...portal, index: index + 1 }));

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
  const [lastPortal, setLastPortal] = useState<string>('');
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [agreementOpen, setAgreementOpen] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [hasUnreadRelease, setHasUnreadRelease] = useState(false);
  const [statusData, setStatusData] = useState<{
    internetReachable: boolean;
    engineStatus: 'checking' | 'verified' | 'unavailable' | 'error';
    tallyConnected: boolean;
    version: string;
    otaAvailable: boolean;
  }>({
    internetReachable: false,
    engineStatus: 'checking',
    tallyConnected: false,
    version: CURRENT_APP_VERSION,
    otaAvailable: false,
  });

  const isLightTheme = prefs.theme === 'light';
  const latestRelease = getLatestRelease();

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
      let engineStatus: 'checking' | 'verified' | 'unavailable' | 'error' = 'unavailable';
      let tallyConnected = false;
      let version = CURRENT_APP_VERSION;
      let otaAvailable = false;

      if (api?.runDiagnostics) {
        try {
          const d = await api.runDiagnostics();
          internetReachable = Boolean(d?.internetReachable);
          engineStatus = d?.localEngineRunning ? 'verified' : 'unavailable';
          tallyConnected = Boolean(d?.tallyConnected);
          if (d?.version) version = String(d.version);
        } catch {
          engineStatus = 'error';
        }
      }
      if (api?.checkOta) {
        try {
          const ota = await api.checkOta();
          otaAvailable = Boolean(ota?.available);
        } catch { }
      }
      if (!cancelled) {
        setStatusData({ internetReachable, engineStatus, tallyConnected, version, otaAvailable });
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

  const hasActiveSession = Boolean(user || getActiveOfflineSession());

  return (
    <div
      className={cn(
        'sgpc-v6-launcher min-h-screen flex flex-col justify-between relative overflow-x-hidden transition-colors',
        LAUNCHER_BG_BY_THEME[prefs.theme] || LAUNCHER_BG_BY_THEME.navy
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
              className="sgpc-launcher-crest-glow h-11 w-11 rounded-xl border border-[#D4A843]/60 shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-black tracking-wide">SGPC LEDGER</span>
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
              <span>
                {statusData.internetReachable
                  ? (lang === 'pa' ? 'ਕਲਾਉਡ ਤਿਆਰ' : 'Cloud Ready')
                  : (lang === 'pa' ? 'ਆਫ਼ਲਾਈਨ ਸਟੈਂਡਅਲੋਨ' : 'Offline Standalone')}
              </span>
              <span className="opacity-30">|</span>
              <Server className={cn('h-3.5 w-3.5', statusData.tallyConnected ? 'text-emerald-400' : 'text-slate-400')} />
              <span>
                {statusData.tallyConnected
                  ? (lang === 'pa' ? 'ਟੈਲੀ 9000 ਲਾਈਵ' : 'Tally 9000 Live')
                  : (lang === 'pa' ? 'ਟੈਲੀ ਸਟੈਂਡਬਾਏ' : 'Tally Standby')}
              </span>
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
              title={
                lang === 'pa'
                  ? `ਥੀਮ: ${prefs.theme} (ਸਾਰੇ 6 ਥੀਮ ਬਦਲਣ ਲਈ ਕਲਿੱਕ ਕਰੋ)`
                  : `Theme: ${prefs.theme} (click to cycle all 6 themes)`
              }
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
              <span className="hidden sm:inline">{lang === 'pa' ? 'ਜਾਂਚ' : 'Diagnostics'}</span>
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
              <span>{lang === 'pa' ? 'ਨਵਾਂ ਕੀ ਹੈ' : "What's New"}</span>
              {hasUnreadRelease && (
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
              )}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAgreementOpen(true)}
              className={cn(
                'h-8 px-2.5 text-xs gap-1.5',
                isLightTheme ? 'border-slate-300' : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
              )}
              title={lang === 'pa' ? 'ਸਾਫਟਵੇਅਰ ਲਾਇਸੈਂਸ ਅਤੇ ਵਰਤੋਂ ਸਮਝੌਤਾ' : 'Institutional License & Governance Agreement'}
            >
              <FileCheck2 className="h-3.5 w-3.5 text-[#D4A843]" />
              <span className="hidden sm:inline">{lang === 'pa' ? 'ਸਮਝੌਤਾ' : 'Agreement'}</span>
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
              <span className="hidden sm:inline">{lang === 'pa' ? 'ਬਾਰੇ' : 'About'}</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Launcher Workspace */}
      <main className="desktop-portal-content relative z-10 flex-1 max-w-7xl w-full mx-auto px-5 sm:px-8 py-6 space-y-6">
        {/* Heading & Verified Active Session Prompt */}
        <div className="sgpc-launcher-hero-in flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className={cn('text-[11px] font-bold uppercase tracking-[0.16em]', isLightTheme ? 'text-[#102D50]/75' : 'text-[#F8D26A]/90')}>
              {lang === 'pa'
                ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ · ਸੰਸਥਾਗਤ ERP'
                : 'Shiromani Gurdwara Parbandhak Committee · Institutional ERP'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              {lang === 'pa' ? 'ਤੁਹਾਡੀ ਸੰਸਥਾ। ਇੱਕ ਕਾਰਜ-ਖੇਤਰ।' : 'Your institution. One workspace.'}
            </h1>
            <p className={cn('text-xs sm:text-sm font-medium', isLightTheme ? 'text-slate-600' : 'text-slate-300')}>
              {lang === 'pa'
                ? 'ਸੁਰੱਖਿਅਤ ਲੌਗਇਨ ਲਈ ਆਪਣਾ ਅਧਿਕਾਰਤ SGPC ਲੈਜਰ ਪੋਰਟਲ ਚੁਣੋ।'
                : 'Select an authorized SGPC Ledger portal to continue securely.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Startup Phase Health Readiness Strip (Foundation 05) */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <Badge
                variant="outline"
                className={cn(
                  'gap-1',
                  statusData.engineStatus === 'verified'
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                    : statusData.engineStatus === 'checking'
                      ? 'border-sky-400/40 bg-sky-500/10 text-sky-200'
                      : 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                )}
              >
                {statusData.engineStatus === 'verified'
                  ? (lang === 'pa' ? 'ਇੰਜਣ ਤਿਆਰ' : 'Engine Healthy')
                  : statusData.engineStatus === 'checking'
                    ? (lang === 'pa' ? 'ਇੰਜਣ ਜਾਂਚ…' : 'Engine Checking…')
                    : statusData.engineStatus === 'error'
                      ? (lang === 'pa' ? 'ਇੰਜਣ ਗਲਤੀ' : 'Engine Error')
                      : (lang === 'pa' ? 'ਇੰਜਣ ਉਪਲਬਧ ਨਹੀਂ' : 'Engine Unavailable')}
              </Badge>
              <Badge variant="outline" className="border-sky-400/40 bg-sky-500/10 text-sky-200">
                {lang === 'pa' ? 'ਪ੍ਰਮਾਣਿਕਤਾ ਤੇ 2FA ਲਾਗੂ' : 'Auth & 2FA Enforced'}
              </Badge>
            </div>

            {statusData.otaAvailable && (
              <Button
                type="button"
                size="sm"
                onClick={() => (window as any).electronAPI?.checkOtaInteractive?.()}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                {lang === 'pa' ? 'ਅੱਪਡੇਟ ਉਪਲਬਧ' : 'Update Available'}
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
                {lang === 'pa' ? 'ਪ੍ਰਮਾਣਿਤ ਸੈਸ਼ਨ ਮੁੜ ਸ਼ੁਰੂ ਕਰੋ' : 'Resume Authorized Session'}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        {/* Institutional Portal Cards */}
        <section aria-label={lang === 'pa' ? 'ਸੰਸਥਾਗਤ ਡੈਸਕਟਾਪ ਪੋਰਟਲ' : 'Institutional Desktop Portals'} className="sgpc-v6-portals grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {DESKTOP_PORTALS.map((portal, idx) => {
            const Icon = portal.icon;
            const isRemembered = lastPortal === portal.key;
            return (
              <button
                key={portal.key}
                type="button"
                style={{ '--sgpc-card-idx': idx } as React.CSSProperties}
                onClick={() => handleSelectPortal(portal)}
                className={cn(
                  'sgpc-v6-portal sgpc-launcher-card group text-left rounded-2xl border p-4 flex flex-col justify-between gap-3 relative overflow-hidden focus:outline-none focus:ring-2 focus:ring-[#D4A843]',
                  isLightTheme
                    ? 'bg-white border-slate-200 hover:border-[#102D50] shadow-sm hover:shadow-md text-slate-900'
                    : 'bg-[#0C213E]/90 border-white/12 hover:border-[#D4A843]/75 hover:bg-[#102D50] shadow-lg text-white',
                  isRemembered && 'ring-1 ring-[#D4A843]/60'
                )}
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-[#D4A843] to-transparent opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                />
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        'h-11 w-11 rounded-xl border bg-gradient-to-br flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.03] motion-reduce:transform-none',
                        portal.accent
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-black tracking-tight transition-colors">
                        {lang === 'pa' ? portal.punjabiName : portal.name}
                      </h2>
                      <p className={cn('text-[11px] font-medium', isLightTheme ? 'text-slate-500' : 'text-slate-400')}>
                        {lang === 'pa' ? portal.name : portal.punjabiName}
                      </p>
                    </div>
                  </div>
                  {isRemembered && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Badge className={cn("border text-[9px]", isLightTheme ? "bg-amber-50 text-amber-900 border-amber-300" : "bg-[#D4A843]/20 text-[#F8D26A] border-[#D4A843]/40")}>
                        {lang === 'pa' ? 'ਪਿਛਲਾ' : 'Last'}
                      </Badge>
                    </div>
                  )}
                </div>

                <p className={cn('text-xs leading-relaxed', isLightTheme ? 'text-slate-600' : 'text-slate-300')}>
                  {lang === 'pa' ? portal.punjabiDescription : portal.description}
                </p>

                <div
                  className={cn(
                    'pt-2.5 border-t flex items-center justify-between text-[11px] font-bold',
                    isLightTheme ? 'border-slate-100 text-[#102D50]' : 'border-white/10 text-[#F8D26A]'
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    <Lock className="h-3 w-3" />
                    {lang === 'pa' ? 'ਸੁਰੱਖਿਅਤ ਲੌਗਇਨ (2FA ਲਾਗੂ)' : 'Secure Login (2FA Enforced)'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none" />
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
                  {lang === 'pa' ? `v${latestRelease.version} ਵਿੱਚ ਨਵਾਂ ਕੀ ਹੈ` : `What's New in v${latestRelease.version}`}
                  {hasUnreadRelease && (
                    <Badge className="bg-emerald-500 text-slate-950 font-black text-[9px]">
                      {lang === 'pa' ? 'ਨਵਾਂ' : 'NEW'}
                    </Badge>
                  )}
                </div>
                <p className={cn('text-xs mt-0.5', isLightTheme ? 'text-slate-600' : 'text-slate-300')}>
                  {lang === 'pa'
                    ? `v${latestRelease.version} ਵਿੱਚ ਕੀ-ਗਾਈਡ ਸ਼ਾਰਟਕੱਟ, ਸਿੱਧੀ ਰਿਪੋਰਟ ਝਲਕ ਅਤੇ ਸੰਸਥਾਗਤ ਕਾਰਜ-ਖੇਤਰ ਵੇਖੋ।`
                    : `See what’s new in v${latestRelease.version}, including KeyGuide shortcuts, direct Report Centre preview, and the institutional workspace.`}
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#D4A843] shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none" />
          </button>

          {/* Visit Public Website Card */}
          <button
            type="button"
            onClick={handleOpenWebsite}
            className={cn(
              'group text-left rounded-2xl border p-4 transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none flex items-center justify-between gap-4 relative overflow-hidden',
              isLightTheme
                ? 'bg-gradient-to-r from-[#102D50] to-[#173B66] border-[#D4A843] text-white shadow-md hover:shadow-xl'
                : 'bg-gradient-to-r from-[#0B203B] via-[#102D50] to-[#0C2442] border-[#D4A843]/55 hover:border-[#F8D26A] text-white shadow-lg'
            )}
          >
            <div className="relative z-10 flex items-center gap-3.5">
              <div className="h-11 w-11 rounded-xl bg-[#D4A843]/20 border border-[#F8D26A]/50 flex items-center justify-center text-[#F8D26A] shrink-0">
                <Globe className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-black flex items-center gap-2 text-white">
                  {lang === 'pa' ? 'ਜਨਤਕ ਵੈੱਬਸਾਈਟ ਵੇਖੋ' : 'Visit Public Website'}
                  <Badge className="bg-[#D4A843]/25 text-[#F8D26A] border border-[#D4A843]/40 text-[9px] font-mono">
                    sgpcledger.org
                  </Badge>
                </div>
                <p className="text-xs text-slate-300 mt-0.5">
                  {lang === 'pa'
                    ? 'ਆਪਣੇ ਡਿਫਾਲਟ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ sgpcledger.org ਖੋਲ੍ਹੋ।'
                    : 'Explore sgpcledger.org in your default external web browser.'}
                </p>
              </div>
            </div>
            <div className="relative z-10 flex items-center gap-1.5 text-[#F8D26A] font-bold text-xs shrink-0">
              <ExternalLink className="h-4 w-4" />
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transform-none" />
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
            {lang === 'pa'
              ? <>SGPC ਲੈਜਰ ਡੈਸਕਟਾਪ ERP · ਸਟੇਬਲ 1.0 (v{latestRelease.version}) · ਬਿਲਡ {latestRelease.buildNumber} · ਜਾਂਚ ਲਈ <kbd className="font-mono text-[#D4A843]">Ctrl+Shift+D</kbd> ਦਬਾਓ</>
              : <>SGPC Ledger Desktop ERP · Stable 1.0 (v{latestRelease.version}) · Build {latestRelease.buildNumber} · Press <kbd className="font-mono text-[#D4A843]">Ctrl+Shift+D</kbd> for Diagnostics</>}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setAgreementOpen(true)}
              className="hover:underline text-left"
            >
              {lang === 'pa' ? 'ਲਾਇਸੈਂਸ ਸਮਝੌਤਾ' : 'License Agreement'}
            </button>
            <span className={cn('font-bold', isLightTheme ? 'text-[#102D50]' : 'text-[#F8D26A]')}>
              {DEVELOPER_CREDIT}
            </span>
          </div>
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
      <DesktopAgreementDialog
        open={agreementOpen}
        onOpenChange={setAgreementOpen}
      />
    </div>
  );
}
