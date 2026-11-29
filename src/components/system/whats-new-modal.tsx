'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Sparkles,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Check,
  Keyboard,
  Compass,
  History,
  Filter,
} from 'lucide-react';
import Link from 'next/link';
import {
  CURRENT_APP_VERSION,
  DEVELOPER_CREDIT,
  RELEASE_MANIFEST,
  RELEASE_CLOSING_QUOTE,
  filterReleasesForScope,
  type ReleaseScopeTag,
} from '@/lib/desktop-release-manifest';

const READ_STORAGE_KEY = 'sgpc_desktop_read_releases_v32';
const DISMISSED_FIRST_LAUNCH_KEY = 'sgpc_dismissed_v40_banner';

const ALL_SCOPES: Array<ReleaseScopeTag | 'All'> = [
  'All',
  'Desktop',
  'Web',
  'Institutional',
  'Auditor',
  'Principal',
  'Head Office',
  'Secretary Education',
  'Assistant Director',
  'Staff',
  'Student',
  'Developer',
];

interface WhatsNewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultScope?: ReleaseScopeTag | 'All';
}

export function WhatsNewModal({
  open,
  onOpenChange,
  defaultScope = 'All',
}: WhatsNewModalProps) {
  const [selectedScope, setSelectedScope] = React.useState<ReleaseScopeTag | 'All'>(defaultScope);
  const [selectedVersion, setSelectedVersion] = React.useState<string>(CURRENT_APP_VERSION);
  const [activeSection, setActiveSection] = React.useState<'highlights' | 'walkthroughs' | 'shortcuts' | 'history'>('highlights');
  const [readVersions, setReadVersions] = React.useState<string[]>([]);
  const [dismissedAnnouncement, setDismissedAnnouncement] = React.useState(false);
  const [otaChecking, setOtaChecking] = React.useState(false);
  const [otaStatus, setOtaStatus] = React.useState<{
    checked: boolean;
    updateAvailable: boolean;
    version: string;
    releaseDate?: string;
  } | null>(null);

  React.useEffect(() => {
    setSelectedScope(defaultScope);
  }, [defaultScope]);

  React.useEffect(() => {
    if (!open) return;
    try {
      const readList = JSON.parse(localStorage.getItem(READ_STORAGE_KEY) || '[]');
      setReadVersions(Array.isArray(readList) ? readList : []);
      setDismissedAnnouncement(localStorage.getItem(DISMISSED_FIRST_LAUNCH_KEY) === '1');
    } catch { }
  }, [open]);

  const filteredReleases = React.useMemo(
    () => filterReleasesForScope(selectedScope),
    [selectedScope]
  );

  const activeRelease = React.useMemo(
    () =>
      filteredReleases.find((r) => r.version === selectedVersion) ||
      filteredReleases[0] ||
      RELEASE_MANIFEST[0],
    [filteredReleases, selectedVersion]
  );

  const unreadCount = React.useMemo(
    () => RELEASE_MANIFEST.filter((r) => !readVersions.includes(r.version)).length,
    [readVersions]
  );

  const handleMarkAsRead = (version: string) => {
    const next = Array.from(new Set([...readVersions, version]));
    setReadVersions(next);
    try {
      localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(next));
    } catch { }
  };

  const handleMarkAllRead = () => {
    const all = RELEASE_MANIFEST.map((r) => r.version);
    setReadVersions(all);
    try {
      localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(all));
    } catch { }
  };

  const handleDismissAnnouncement = () => {
    setDismissedAnnouncement(true);
    try {
      localStorage.setItem(DISMISSED_FIRST_LAUNCH_KEY, '1');
    } catch { }
  };

  const handleCheckOta = async () => {
    setOtaChecking(true);
    try {
      const api = (window as any).electronAPI;
      if (api?.checkOta) {
        const res = await api.checkOta();
        setOtaStatus({
          checked: true,
          updateAvailable: Boolean(res?.available),
          version: res?.cloudVersion || res?.localVersion || CURRENT_APP_VERSION,
        });
      } else {
        const res = await fetch(`/api/ota/check?version=${CURRENT_APP_VERSION}`, { cache: 'no-store' });
        const data = await res.json();
        setOtaStatus({
          checked: true,
          updateAvailable: Boolean(data?.updateAvailable),
          version: data?.latestVersion || CURRENT_APP_VERSION,
          releaseDate: data?.releaseDate,
        });
      }
    } catch {
      setOtaStatus({
        checked: true,
        updateAvailable: false,
        version: CURRENT_APP_VERSION,
      });
    } finally {
      setOtaChecking(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex min-w-0 w-[calc(100vw_-_1rem)] max-w-4xl max-h-[90dvh] flex-col gap-0 p-0 sm:p-0 overflow-y-auto overflow-x-hidden border-[#D4A843]/40 bg-[#0A1D37] text-white shadow-2xl rounded-2xl">
        {/* Header */}
        <div className="px-3 py-4 sm:px-6 pr-10 sm:pr-10 border-b border-[#D4A843]/30 bg-gradient-to-r from-[#071426] via-[#102D50] to-[#0A1D37] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <img
              src="/sgpc-desktop-logo.svg"
              alt="SGPC Ledger"
              className="h-11 w-11 rounded-xl border border-[#D4A843]/50 shadow-md shrink-0"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <DialogTitle className="font-black tracking-tight text-white text-base sm:text-lg leading-snug break-words">
                  SGPC Ledger — What’s New {CURRENT_APP_VERSION}
                </DialogTitle>
                <Badge className="bg-[#D4A843] text-[#0A1D37] font-black text-[10px] uppercase">
                  v{CURRENT_APP_VERSION}
                </Badge>
                {unreadCount > 0 && (
                  <Badge className="bg-emerald-500 text-slate-950 font-black text-[10px]">
                    {unreadCount} Unread
                  </Badge>
                )}
              </div>
              <DialogDescription className="text-xs text-slate-300 font-medium mt-0.5 break-words">
                Build {RELEASE_MANIFEST[0].buildNumber} · {DEVELOPER_CREDIT}
              </DialogDescription>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleMarkAllRead}
                className="min-h-10 px-2.5 text-xs border-white/20 bg-white/5 text-white hover:bg-white/10 gap-1"
              >
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Mark All Read
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleCheckOta}
              disabled={otaChecking}
              className="min-h-10 px-2.5 text-xs border-[#D4A843]/40 text-[#F8D26A] bg-[#D4A843]/10 hover:bg-[#D4A843]/20 font-bold gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${otaChecking ? 'animate-spin' : ''}`} />
              <span>{otaChecking ? 'Checking...' : 'Check OTA Update'}</span>
            </Button>
          </div>
        </div>

        {/* Dismissible First-Launch Announcement Banner */}
        {!dismissedAnnouncement && (
          <div className="px-3 sm:px-6 py-2.5 bg-[#D4A843]/15 border-b border-[#D4A843]/30 flex flex-wrap items-center justify-between gap-3 text-sm text-[#F8D26A]">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                <strong>New in 4.0:</strong> From the dashboard, press <kbd className="font-mono bg-black/30 px-1.5 py-0.5 rounded">Ctrl+K</kbd>, type a slide code, and press Enter.
              </span>
            </div>
            <button
              type="button"
              onClick={handleDismissAnnouncement}
              className="text-[11px] font-bold underline hover:text-white shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* OTA Result Bar */}
        {otaStatus?.checked && (
          <div className="px-3 sm:px-6 py-2 bg-emerald-950/60 border-b border-emerald-500/30 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-200">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              {otaStatus.updateAvailable
                ? `New version v${otaStatus.version} is available for in-place OTA update.`
                : `You are running the latest verified release (v${otaStatus.version}).`}
            </span>
            {otaStatus.updateAvailable && (
              <Button
                type="button"
                size="sm"
                onClick={() => (window as any).electronAPI?.checkOtaInteractive?.()}
                className="h-6 px-2.5 text-[10px] bg-emerald-500 text-slate-950 font-black"
              >
                Download Update
              </Button>
            )}
          </div>
        )}

        {/* Scope Filter & Section Switcher */}
        <div className="px-3 sm:px-6 py-3 bg-[#071426] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5 max-w-full">
            <Filter className="h-3.5 w-3.5 text-[#D4A843] shrink-0 mr-1" />
            {ALL_SCOPES.map((scope) => (
              <button
                key={scope}
                type="button"
                onClick={() => setSelectedScope(scope)}
                className={`px-2.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${selectedScope === scope
                    ? 'bg-[#D4A843] text-[#0A1D37]'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
              >
                {scope}
              </button>
            ))}
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-1">
            {[
              { id: 'highlights', label: 'Release Notes', icon: Sparkles },
              { id: 'walkthroughs', label: 'Walkthroughs', icon: Compass },
              { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
              { id: 'history', label: 'History', icon: History },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id as any)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ${activeSection === tab.id
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                      : 'text-slate-400 hover:text-white'
                    }`}
                >
                  <Icon className="h-3 w-3" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Body */}
        <div className="min-w-0 p-3 sm:p-6 space-y-4 break-words">
          {activeSection === 'highlights' && (
            <>
              <div className="rounded-xl bg-[#071426] border border-[#D4A843]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge className="bg-[#D4A843]/20 text-[#F8D26A] border border-[#D4A843]/40 text-[10px]">
                      v{activeRelease.version}
                    </Badge>
                    <span className="text-[11px] font-mono text-slate-400">
                      {activeRelease.releaseDate} · Build {activeRelease.buildNumber}
                    </span>
                  </div>
                  <h3 className="text-base font-black text-white mt-1">{activeRelease.releaseName}</h3>
                  <p className="text-sm text-slate-300 mt-1">{activeRelease.summary}</p>
                </div>
                {!readVersions.includes(activeRelease.version) && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleMarkAsRead(activeRelease.version)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0"
                  >
                    Mark v{activeRelease.version} Read
                  </Button>
                )}
              </div>

              <div className="grid min-w-0 grid-cols-1 md:grid-cols-2 gap-3">
                {activeRelease.highlights.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/10 bg-[#081930] p-4 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge className="bg-white/10 text-[#F8D26A] border-none text-[10px]">
                          {item.category}
                        </Badge>
                        {item.shortcutHint && (
                          <span className="text-[10px] font-mono text-sky-300">{item.shortcutHint}</span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-white mt-2">{item.title}</h4>
                      <p className="text-sm text-slate-300 mt-1 leading-relaxed">{item.description}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <div className="flex flex-wrap gap-1">
                        {item.scopes.slice(0, 4).map((s) => (
                          <span key={s} className="text-[9px] px-1.5 py-0.5 rounded bg-white/5 text-slate-300">
                            {s}
                          </span>
                        ))}
                        {item.scopes.length > 4 && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/5 text-slate-400">
                            +{item.scopes.length - 4}
                          </span>
                        )}
                      </div>
                      {item.actionHref && (
                        <Link
                          href={item.actionHref}
                          onClick={() => onOpenChange(false)}
                          className="text-[11px] font-bold text-[#F8D26A] hover:underline flex items-center gap-1 shrink-0"
                        >
                          Open <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeSection === 'walkthroughs' && (
            <div className="space-y-3">
              {RELEASE_MANIFEST[0].walkthroughs.map((wt) => (
                <div key={wt.title} className="rounded-xl border border-white/10 bg-[#081930] p-4 space-y-2">
                  <h4 className="text-sm font-black text-[#F8D26A]">{wt.title}</h4>
                  <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-200">
                    {wt.steps.map((st, idx) => (
                      <li key={idx}>{st}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'shortcuts' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {RELEASE_MANIFEST[0].shortcutTips.map((tip) => (
                <div
                  key={tip.keys}
                  className="rounded-xl border border-white/10 bg-[#081930] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <span className="text-slate-200">{tip.description}</span>
                  <kbd className="font-mono font-bold text-[#F8D26A] bg-[#071426] border border-[#D4A843]/40 px-2 py-1 rounded shrink-0">
                    {tip.keys}
                  </kbd>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'history' && (
            <div className="space-y-2.5">
              {filteredReleases.map((rel) => (
                <button
                  key={rel.version}
                  type="button"
                  onClick={() => {
                    setSelectedVersion(rel.version);
                    setActiveSection('highlights');
                  }}
                  className="w-full text-left rounded-xl border border-white/10 bg-[#081930] hover:border-[#D4A843]/50 p-4 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black text-sm text-white">
                      v{rel.version} — {rel.releaseName}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">{rel.releaseDate}</span>
                  </div>
                  <p className="text-sm text-slate-300 mt-1">{rel.summary}</p>
                </button>
              ))}
            </div>
          )}
          <p className="border-t border-white/10 pt-3 text-center text-sm font-semibold italic text-[#F8D26A]">“{RELEASE_CLOSING_QUOTE}”</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
