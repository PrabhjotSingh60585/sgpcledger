'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ExternalLink, Sparkles, Clock, Download, ShieldCheck, CheckCircle2, RefreshCw } from 'lucide-react';

interface UpdateNotificationInfo {
  localVersion?: string;
  cloudVersion?: string;
  releaseName?: string;
  releaseDate?: string;
  releaseNotes?: string;
  features?: string[];
  downloadPageUrl?: string;
  downloadUrl?: string;
  sha256?: string;
  manifestVerified?: boolean;
}

export function OtaUpdateDialog() {
  const [open, setOpen] = React.useState(false);
  const [info, setInfo] = React.useState<UpdateNotificationInfo | null>(null);
  const [progress, setProgress] = React.useState<{
    status?: string;
    percent?: number;
    error?: string;
    signedStatus?: string;
  } | null>(null);

  React.useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api) return;

    const unsubAvailable =
      typeof api.onOtaAvailable === 'function'
        ? api.onOtaAvailable((incoming: UpdateNotificationInfo) => {
            setInfo(incoming);
            setProgress(null);
            setOpen(true);
          })
        : undefined;

    const unsubProgress =
      typeof api.onOtaProgress === 'function'
        ? api.onOtaProgress((p: any) => {
            setProgress(p || null);
          })
        : undefined;

    return () => {
      unsubAvailable?.();
      unsubProgress?.();
    };
  }, []);

  const handleOpenDownloadPage = async () => {
    const api = (window as any).electronAPI;
    if (api?.openDownloadPage) {
      await api.openDownloadPage();
    } else if (typeof window !== 'undefined') {
      window.open(info?.downloadPageUrl || 'https://sgpcledger.org/download', '_blank', 'noopener,noreferrer');
    }
    setOpen(false);
  };

  const handleDownloadMsi = async () => {
    const api = (window as any).electronAPI;
    if (!api?.downloadMsiUpdate) {
      await handleOpenDownloadPage();
      return;
    }
    setProgress({ status: 'downloading', percent: 0 });
    const res = await api.downloadMsiUpdate(info);
    if (!res?.success) {
      setProgress({ status: 'error', error: res?.error || 'Failed to download verified MSI update.' });
    }
  };

  const handleInstallUpgradeNow = async () => {
    const api = (window as any).electronAPI;
    await api?.installMsiUpgrade?.();
  };

  const handleUpdateOnExit = async () => {
    const api = (window as any).electronAPI;
    await api?.installMsiOnExit?.();
    setOpen(false);
  };

  const handleRemindLater = async () => {
    const api = (window as any).electronAPI;
    if (api?.installOtaLater) {
      await api.installOtaLater();
    }
    setOpen(false);
  };

  if (!open) return null;

  const isDownloading = progress?.status === 'downloading';
  const isReady = progress?.status === 'ready';

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 shadow-2xl">
        <DialogHeader className="space-y-2">
          <div className="flex items-center gap-3">
            <img
              src="/sgpc-desktop-logo.svg"
              alt="SGPC Ledger Desktop"
              className="h-10 w-10 rounded-md border border-[#D4A843]/40 shadow-sm shrink-0"
            />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-[#D4A843] text-[#0A1D37] font-black text-[10px] uppercase tracking-wider">
                  <Sparkles className="h-3 w-3 mr-1" />
                  Native MSI Update Available
                </Badge>
                {info?.localVersion && (
                  <span className="text-xs text-muted-foreground font-mono">
                    Installed: v{info.localVersion}
                  </span>
                )}
                {info?.manifestVerified && (
                  <Badge variant="outline" className="text-[10px] border-emerald-300 text-emerald-700 bg-emerald-50">
                    <ShieldCheck className="h-3 w-3 mr-1" /> Signed Manifest
                  </Badge>
                )}
              </div>
              <DialogTitle className="text-xl font-black tracking-tight">
                SGPC Ledger Desktop {info?.cloudVersion || 'Latest'} (x64 MSI)
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300">
            {info?.releaseNotes ||
              'A new Native Windows Installer (.msi) release is ready. Local Firebase auth, encrypted backups, offline database, and biometric configs are preserved.'}
          </DialogDescription>
        </DialogHeader>

        {progress && (
          <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between font-semibold">
              <span>
                {isDownloading
                  ? 'Downloading verified MSI installer...'
                  : isReady
                  ? 'MSI Verified (SHA-256 & Authenticode checked)'
                  : progress.error || 'Status update'}
              </span>
              {typeof progress.percent === 'number' && <span>{progress.percent}%</span>}
            </div>
            {(isDownloading || isReady) && (
              <div className="h-2 w-full bg-slate-200 rounded overflow-hidden">
                <div
                  className="h-full bg-[#0E7490] transition-all"
                  style={{ width: `${Math.min(100, Math.max(0, progress.percent || 0))}%` }}
                />
              </div>
            )}
          </div>
        )}

        {info?.features && info.features.length > 0 && (
          <div className="rounded border bg-slate-50 dark:bg-slate-900 p-3 text-xs space-y-1">
            <p className="font-bold text-slate-700 dark:text-slate-200">Release Highlights:</p>
            <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
              {info.features.slice(0, 5).map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        <DialogFooter className="flex flex-wrap sm:justify-end gap-2 pt-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void handleRemindLater()}>
            <Clock className="mr-1.5 h-3.5 w-3.5" /> Later
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleOpenDownloadPage()}>
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Download Page
          </Button>
          {isReady ? (
            <>
              <Button type="button" variant="secondary" size="sm" onClick={() => void handleUpdateOnExit()}>
                Update on Exit
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleInstallUpgradeNow()}
                className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
              >
                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Install MSI Now
              </Button>
            </>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={isDownloading}
              onClick={() => void handleDownloadMsi()}
              className="bg-[#102D50] hover:bg-[#173B66] text-white font-bold"
            >
              {isDownloading ? <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Download className="mr-1.5 h-3.5 w-3.5" />}
              Download Latest MSI
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
