'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useLanguage } from '@/context/language-context';
import type {
  DesktopLayoutMode,
  DesktopPreferences,
  DesktopRowDensity,
  DesktopShortcutBarPosition,
  DesktopThemePreset,
} from '@/lib/desktop-preferences';
import { cn } from '@/lib/utils';
import {
  Palette,
  Keyboard,
  Printer,
  FolderOpen,
  PlugZap,
  MonitorSmartphone,
  Sliders,
  Check,
  RefreshCw,
} from 'lucide-react';

export type PropertiesCategoryId =
  | 'appearance'
  | 'keyboard'
  | 'printers'
  | 'files'
  | 'connections'
  | 'devices'
  | 'advanced';

interface DesktopPropertiesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefs: DesktopPreferences;
  autoLaunchEnabled: boolean;
  highContrast: boolean;
  onToggleHighContrast: (enabled: boolean) => void;
  onApplyPrefs: (next: Partial<DesktopPreferences>, autoLaunch: boolean) => Promise<void> | void;
  onOpenKeyGuideManager: () => void;
  onOpenDiagnostics: () => void;
}

const CATEGORIES: Array<{ id: PropertiesCategoryId; label: string; pa: string; icon: any }> = [
  { id: 'appearance', label: 'Appearance', pa: 'ਦਿੱਖ', icon: Palette },
  { id: 'keyboard', label: 'Keyboard shortcuts', pa: 'ਕੀਬੋਰਡ', icon: Keyboard },
  { id: 'printers', label: 'Default printer', pa: 'ਪ੍ਰਿੰਟਰ', icon: Printer },
  { id: 'files', label: 'Save location', pa: 'ਫਾਈਲ ਟਿਕਾਣਾ', icon: FolderOpen },
  { id: 'connections', label: 'Tally & Cloud', pa: 'ਟੈਲੀ ਅਤੇ ਕਲਾਉਡ', icon: PlugZap },
  { id: 'devices', label: 'Biometric devices', pa: 'ਬਾਇਓਮੈਟ੍ਰਿਕ', icon: MonitorSmartphone },
  { id: 'advanced', label: 'Installation & Updates', pa: 'ਇੰਸਟਾਲੇਸ਼ਨ ਅਤੇ ਅੱਪਡੇਟ', icon: Sliders },
];

/**
 * Structured Desktop 5.1 Properties Window (Visual 07 & Module 29 + MSI Section 11).
 * Groups personal preferences cleanly with explicit Apply / Cancel and
 * separates local UI preferences from server-validated institutional configuration.
 */
export function DesktopPropertiesDialog({
  open,
  onOpenChange,
  prefs,
  autoLaunchEnabled,
  highContrast,
  onToggleHighContrast,
  onApplyPrefs,
  onOpenKeyGuideManager,
  onOpenDiagnostics,
}: DesktopPropertiesDialogProps) {
  const { language, setLanguage } = useLanguage();
  const [category, setCategory] = React.useState<PropertiesCategoryId>('appearance');
  const [draft, setDraft] = React.useState<DesktopPreferences>(prefs);
  const [draftAutoLaunch, setDraftAutoLaunch] = React.useState(autoLaunchEnabled);
  const [draftContrast, setDraftContrast] = React.useState(highContrast);
  const [downloadFolder, setDownloadFolder] = React.useState<string>('Configured by Desktop');
  const [printers, setPrinters] = React.useState<any[]>([]);
  const [tallyCheck, setTallyCheck] = React.useState<string>('Not checked');
  const [installState, setInstallState] = React.useState<any>(null);
  const [installNotice, setInstallNotice] = React.useState<string>('');
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setDraft(prefs);
    setDraftAutoLaunch(autoLaunchEnabled);
    setDraftContrast(highContrast);
    setInstallNotice('');
    const api = (window as any).electronAPI;
    api?.getDownloadFolder?.().then((f: string) => {
      if (f) setDownloadFolder(f);
    }).catch(() => {});
    api?.getPrinters?.().then((res: any) => {
      const list = Array.isArray(res) ? res : res?.printers || [];
      setPrinters(list);
    }).catch(() => {});
    api?.getMsiInstallState?.().then((st: any) => {
      if (st) setInstallState(st);
    }).catch(() => {});
  }, [open, prefs, autoLaunchEnabled, highContrast]);

  const handleApply = async () => {
    setSaving(true);
    try {
      onToggleHighContrast(draftContrast);
      await onApplyPrefs(draft, draftAutoLaunch);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sgpc-v6-dialog sgpc-v6-properties sm:max-w-3xl p-0 overflow-hidden gap-0">
        <DialogHeader className="sgpc-desktop-dialog-header border-b border-slate-200 px-4 py-2.5">
          <DialogTitle className="text-sm font-bold flex items-center justify-between pr-6">
            <span>Desktop Properties — Personal Preferences &amp; Device Scope</span>
            <Badge variant="outline" className="text-[10px] border-[#D4A843]/60 text-[#F8D26A] bg-[#102D50]">
              Desktop 6.0
            </Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="sgpc-v6-properties-body grid grid-cols-1 md:grid-cols-12 min-h-[380px] max-h-[72vh]">
          {/* Left Category Navigation Rail (Visual 07) */}
          <nav
            aria-label="Properties categories"
            className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50 p-2 space-y-0.5 overflow-y-auto"
          >
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  data-active={active ? "true" : undefined}
                  className={cn(
                    'sgpc-v6-property-category w-full flex items-center justify-between px-2.5 py-2 rounded-[2px] text-xs font-medium text-left transition-colors',
                    active
                      ? 'bg-[#0A1D37] text-white font-semibold'
                      : 'text-slate-700 hover:bg-slate-200/70'
                  )}
                >
                  <span className="flex items-center gap-2 truncate">
                    <Icon className={cn('h-3.5 w-3.5 shrink-0', active ? 'text-[#D4A843]' : 'text-slate-500')} />
                    <span className="truncate">{language === 'pa' ? cat.pa : cat.label}</span>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Right Scoped Property Panel */}
          <div className="sgpc-v6-properties-panel md:col-span-8 p-4 overflow-y-auto space-y-4 text-xs bg-white">
            {category === 'appearance' && (
              <div className="space-y-3">
                <div className="border-b border-slate-200 pb-1.5">
                  <div className="font-bold text-slate-900">Appearance / Personal preferences</div>
                  <p className="text-[11px] text-slate-500">
                    Stored locally for your desktop profile; does not alter institutional policies or web defaults.
                  </p>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 font-semibold text-slate-700">Theme Preset</span>
                  <div className="col-span-8 grid grid-cols-3 gap-1.5">
                    {(['navy', 'light', 'dark', 'slate', 'heritage', 'system'] as DesktopThemePreset[]).map((theme) => (
                      <Button
                        key={theme}
                        type="button"
                        size="sm"
                        variant={draft.theme === theme ? 'default' : 'outline'}
                        className="h-7 capitalize text-[11px] rounded-[2px]"
                        onClick={() => setDraft((p) => ({ ...p, theme }))}
                      >
                        {theme}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 font-semibold text-slate-700">Row &amp; Control Density</span>
                  <div className="col-span-8 grid grid-cols-3 gap-1.5">
                    {([
                      { id: 'dense' as DesktopRowDensity, label: 'Compact (28px)' },
                      { id: 'compact' as DesktopRowDensity, label: 'Standard (34px)' },
                      { id: 'comfortable' as DesktopRowDensity, label: 'Comfortable (40px)' },
                    ]).map((den) => (
                      <Button
                        key={den.id}
                        type="button"
                        size="sm"
                        variant={draft.rowDensity === den.id ? 'default' : 'outline'}
                        className="h-7 text-[11px] rounded-[2px]"
                        onClick={() => setDraft((p) => ({ ...p, rowDensity: den.id }))}
                      >
                        {den.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 font-semibold text-slate-700">Navigation Mode</span>
                  <div className="col-span-8 grid grid-cols-2 gap-1.5">
                    {(['upper', 'focus'] as DesktopLayoutMode[]).map((mode) => (
                      <Button
                        key={mode}
                        type="button"
                        size="sm"
                        variant={(draft.layoutMode === 'focus') === (mode === 'focus') ? 'default' : 'outline'}
                        className="h-7 text-[11px] rounded-[2px]"
                        onClick={() => setDraft((p) => ({ ...p, layoutMode: mode }))}
                      >
                        {mode === 'focus' ? 'Focus Mode' : 'Command Header'}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 font-semibold text-slate-700">Shortcut Strip</span>
                  <div className="col-span-8 grid grid-cols-3 gap-1.5">
                    {(['lower', 'upper', 'hidden'] as DesktopShortcutBarPosition[]).map((pos) => (
                      <Button
                        key={pos}
                        type="button"
                        size="sm"
                        variant={draft.shortcutBarPosition === pos ? 'default' : 'outline'}
                        className="h-7 capitalize text-[11px] rounded-[2px]"
                        onClick={() => setDraft((p) => ({ ...p, shortcutBarPosition: pos }))}
                      >
                        {pos}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 font-semibold text-slate-700">Language &amp; Contrast</span>
                  <div className="col-span-8 flex flex-wrap gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={language === 'en' ? 'default' : 'outline'}
                      className="h-7 text-[11px] rounded-[2px]"
                      onClick={() => setLanguage('en')}
                    >
                      English
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={language === 'pa' ? 'default' : 'outline'}
                      className="h-7 text-[11px] rounded-[2px]"
                      onClick={() => setLanguage('pa')}
                    >
                      ਪੰਜਾਬੀ (Gurmukhi)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={draftContrast ? 'default' : 'outline'}
                      className="h-7 text-[11px] rounded-[2px]"
                      onClick={() => setDraftContrast((v) => !v)}
                    >
                      High Contrast: {draftContrast ? 'ON' : 'OFF'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={draft.reducedMotion ? 'default' : 'outline'}
                      className="h-7 text-[11px] rounded-[2px]"
                      onClick={() => setDraft((p) => ({ ...p, reducedMotion: !p.reducedMotion }))}
                    >
                      Reduced Motion: {draft.reducedMotion ? 'ON' : 'OFF'}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {category === 'keyboard' && (
              <div className="space-y-3">
                <div className="font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  Keyboard Shortcuts &amp; SGPC Ledger KeyGuide
                </div>
                <p className="text-slate-600">
                  All shortcuts obey strict precedence: Modal → Focused Editor → Document → Module → Global Shell.
                </p>
                <div className="rounded border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <div><strong>Ctrl+K</strong> — SGPC Ledger Gateway 5.1 Search &amp; Filters</div>
                  <div><strong>Tap Alt</strong> — 3-Level Sequential KeyGuide Chords</div>
                  <div><strong>Ctrl+Shift+T</strong> — Restore Last Closed Workspace Tab</div>
                  <div><strong>F12</strong> — Open Desktop Properties Window</div>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={onOpenKeyGuideManager}>
                  Open KeyGuide Conflict &amp; Custom Binding Editor
                </Button>
              </div>
            )}

            {category === 'printers' && (
              <div className="space-y-3">
                <div className="font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  Connected Printers (Read-Only Hardware Inventory)
                </div>
                {printers.length === 0 ? (
                  <p className="text-slate-500">No native printers enumerated or running outside Electron runtime.</p>
                ) : (
                  <ul className="divide-y divide-slate-200 border border-slate-200 rounded-[2px]">
                    {printers.map((p: any, idx: number) => (
                      <li key={idx} className="px-3 py-1.5 flex items-center justify-between">
                        <span className="font-medium text-slate-800">{p.displayName || p.name}</span>
                        {p.isDefault && <Badge className="bg-emerald-600 text-white text-[10px]">Default</Badge>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {category === 'files' && (
              <div className="space-y-3">
                <div className="font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  Approved Save Location &amp; Exports
                </div>
                <div className="rounded border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] break-all">
                  {downloadFolder}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const res = await (window as any).electronAPI?.chooseDownloadFolder?.();
                    if (res?.filePath) setDownloadFolder(res.filePath);
                  }}
                >
                  Choose Save Folder via OS Picker
                </Button>
              </div>
            )}

            {category === 'connections' && (
              <div className="space-y-3">
                <div className="font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  TallyPrime &amp; Cloud Sync Connectors
                </div>
                <p className="text-slate-600">
                  Credentials remain strictly in server/OS protected storage and are never rendered inside property fields.
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const res = await (window as any).electronAPI?.tallyPing?.();
                      setTallyCheck(res?.connected ? 'Connected to Tally 127.0.0.1:9000' : 'Tally standby (port 9000 unreachable)');
                    }}
                  >
                    <RefreshCw className="h-3 w-3 mr-1" /> Test Tally Connection
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={onOpenDiagnostics}>
                    Open Full Cloud Sync Diagnostics
                  </Button>
                </div>
                <div className="text-[11px] font-medium text-slate-700">{tallyCheck}</div>
              </div>
            )}

            {category === 'devices' && (
              <div className="space-y-3">
                <div className="font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  Biometric Devices &amp; Hardware Queue
                </div>
                <p className="text-slate-600">
                  Biometric TCP/ADMS pulls and local attendance queues run through validated desktop IPC channels.
                </p>
                <Button type="button" size="sm" variant="outline" onClick={onOpenDiagnostics}>
                  Inspect Device &amp; Biometric Queue Diagnostics
                </Button>
              </div>
            )}

            {category === 'advanced' && (
              <div className="space-y-3">
                <div className="font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  Installation &amp; Updates (Native Windows Installer)
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                    <span className="text-slate-500 block">Current version</span>
                    <strong className="text-slate-900">{installState?.version || '6.0.0'}</strong>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                    <span className="text-slate-500 block">Installation engine</span>
                    <strong className="text-slate-900">{installState?.engine || 'Windows Installer'}</strong>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                    <span className="text-slate-500 block">Package type / Arch</span>
                    <strong className="text-slate-900">{installState?.packageType || 'Native MSI'} · {installState?.architecture || 'x64'}</strong>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                    <span className="text-slate-500 block">Installation scope</span>
                    <strong className="text-slate-900">{installState?.scope || 'All users'}</strong>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                    <span className="text-slate-500 block">Update channel</span>
                    <strong className="capitalize text-slate-900">{installState?.channel || 'stable'}</strong>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                    <span className="text-slate-500 block">Verified publisher</span>
                    <strong className="text-slate-900">{installState?.publisher || 'Prabhjot Singh'}</strong>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                    <span className="text-slate-500 block">Signature status</span>
                    <strong className="text-slate-900">{installState?.signedStatus || 'Pending verification'}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => (window as any).electronAPI?.checkOtaInteractive?.()}
                  >
                    Check for Updates
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={async () => {
                      const res = await (window as any).electronAPI?.repairMsiInstallation?.();
                      setInstallNotice(res?.message || 'MSI Repair requested.');
                    }}
                  >
                    Repair Installation
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={async () => {
                      const res = await (window as any).electronAPI?.verifyMsiIntegrity?.();
                      setInstallNotice(res?.valid ? `Integrity Verified (${res.signedStatus || 'OK'})` : (res?.error || 'Verification notice'));
                    }}
                  >
                    Verify Integrity
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={async () => {
                      const res = await (window as any).electronAPI?.openMsiLogs?.();
                      if (!res?.success) setInstallNotice(res?.error || 'No installation log found.');
                    }}
                  >
                    Installation Logs
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={async () => {
                      const res = await (window as any).electronAPI?.createEncryptedBackup?.({ createdAt: new Date().toISOString(), source: 'InstallationCentre' });
                      setInstallNotice(res?.success ? `Encrypted backup created (${res.fileName})` : (res?.error || 'Backup skipped'));
                    }}
                  >
                    Backup Data
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => (window as any).electronAPI?.openDownloadPage?.()}
                  >
                    Download Latest MSI
                  </Button>
                </div>

                <div className="flex items-center justify-between rounded border border-slate-200 px-3 py-2">
                  <span>Release Channel</span>
                  <div className="flex gap-1">
                    {(['stable', 'testing'] as const).map((ch) => (
                      <Button
                        key={ch}
                        type="button"
                        size="sm"
                        variant={(installState?.channel || 'stable') === ch ? 'default' : 'outline'}
                        className="h-6 text-[11px] capitalize"
                        onClick={async () => {
                          const res = await (window as any).electronAPI?.setMsiUpdatePolicy?.({ channel: ch, policy: installState?.policy || 'auto' });
                          if (res?.success) setInstallState((prev: any) => ({ ...prev, channel: ch }));
                        }}
                      >
                        {ch}
                      </Button>
                    ))}
                  </div>
                </div>

                {installNotice && (
                  <div className="rounded border border-sky-200 bg-sky-50 px-3 py-1.5 text-[11px] text-sky-900">
                    {installNotice}
                  </div>
                )}

                <div className="flex items-center justify-between rounded border border-slate-200 px-3 py-2">
                  <span>Start SGPC Ledger automatically with Windows</span>
                  <Button
                    type="button"
                    size="sm"
                    variant={draftAutoLaunch ? 'default' : 'outline'}
                    className="h-7 text-[11px]"
                    onClick={() => setDraftAutoLaunch((v) => !v)}
                  >
                    {draftAutoLaunch ? 'Enabled' : 'Disabled'}
                  </Button>
                </div>
                <div className="flex items-center justify-between rounded border border-slate-200 px-3 py-2">
                  <span>Restore Workspace Tabs &amp; Layout on Login</span>
                  <Button
                    type="button"
                    size="sm"
                    variant={draft.showWorkspaceTabs ? 'default' : 'outline'}
                    className="h-7 text-[11px]"
                    onClick={() => setDraft((p) => ({ ...p, showWorkspaceTabs: !p.showWorkspaceTabs }))}
                  >
                    {draft.showWorkspaceTabs ? 'Visible' : 'Hidden'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Apply / Cancel Footer matching Visual 07 */}
        <div className="sgpc-v6-dialog-footer border-t border-slate-200 bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            Changes apply immediately after clicking Apply.
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="h-7 px-4 text-xs bg-[#0E7490] hover:bg-[#0c6078] text-white"
              onClick={handleApply}
              disabled={saving}
            >
              <Check className="h-3.5 w-3.5 mr-1" /> Apply
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-4 text-xs"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
