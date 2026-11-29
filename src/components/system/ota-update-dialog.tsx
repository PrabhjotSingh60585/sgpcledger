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
import { Progress } from '@/components/ui/progress';
import { RELEASE_CLOSING_QUOTE } from '@/lib/desktop-release-manifest';
import { CloudDownload, CheckCircle2, AlertCircle, Sparkles, Clock, Rocket } from 'lucide-react';

interface OtaInfo {
  localVersion?: string;
  cloudVersion?: string;
  releaseName?: string;
  summary?: string;
  closingQuote?: string;
  features?: string[];
}

interface OtaProgress {
  status: 'idle' | 'downloading' | 'ready' | 'error';
  cloudVersion?: string;
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  savePath?: string;
  error?: string;
}

const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export function OtaUpdateDialog() {
  const [open, setOpen] = React.useState(false);
  const [info, setInfo] = React.useState<OtaInfo | null>(null);
  const [progress, setProgress] = React.useState<OtaProgress>({
    status: 'idle',
    receivedBytes: 0,
    totalBytes: 0,
    percent: 0,
  });

  React.useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api) return;

    const unsubAvailable = typeof api.onOtaAvailable === 'function'
      ? api.onOtaAvailable((incoming: OtaInfo) => {
          setInfo(incoming);
          setProgress({ status: 'idle', receivedBytes: 0, totalBytes: 0, percent: 0 });
          setOpen(true);
        })
      : undefined;

    const unsubProgress = typeof api.onOtaProgress === 'function'
      ? api.onOtaProgress((p: OtaProgress) => {
          setProgress(p);
          if (p.status === 'downloading' || p.status === 'ready' || p.status === 'error') {
            setOpen(true);
          }
        })
      : undefined;

    return () => {
      unsubAvailable?.();
      unsubProgress?.();
    };
  }, []);

  const handleStartDownload = async () => {
    const api = (window as any).electronAPI;
    if (!api?.startOtaDownload) return;
    setProgress({ status: 'downloading', receivedBytes: 0, totalBytes: 84 * 1024 * 1024, percent: 0 });
    await api.startOtaDownload(info);
  };

  const handleInstallNow = async () => {
    const api = (window as any).electronAPI;
    if (!api?.installOtaNow) return;
    await api.installOtaNow();
  };

  const handleInstallLater = async () => {
    const api = (window as any).electronAPI;
    if (api?.installOtaLater) {
      await api.installOtaLater();
    }
    setOpen(false);
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-6 shadow-2xl">
        <DialogHeader className="space-y-2">
          <div className="flex items-center gap-3">
            <img
              src="/sgpc-desktop-logo.svg"
              alt="SGPC Ledger Desktop"
              className="h-10 w-10 rounded-xl border border-[#D4A843]/40 shadow-sm shrink-0"
            />
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge className="bg-[#D4A843] text-[#0A1D37] font-black text-[10px] uppercase tracking-wider">
                  <Sparkles className="h-3 w-3 mr-1" />
                  Desktop Update {info?.cloudVersion || progress.cloudVersion || 'Latest'}
                </Badge>
                {info?.localVersion && (
                  <span className="text-xs text-muted-foreground font-mono">
                    Installed: v{info.localVersion}
                  </span>
                )}
              </div>
              <DialogTitle className="text-xl font-black tracking-tight">
                {progress.status === 'ready'
                  ? 'Update Downloaded & Ready to Install'
                  : progress.status === 'downloading'
                  ? 'Downloading SGPC Ledger Update...'
                  : progress.status === 'error'
                  ? 'Update Download Interrupted'
                  : `SGPC Ledger v${info?.cloudVersion || '3.2.0'} Available`}
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            {info?.releaseName || 'Direct SGPC Ledger Update.exe package (~80 MB)'} · Developed by Prabhjot Singh
          </DialogDescription>
          {info?.summary && <p className="text-sm text-muted-foreground">{info.summary}</p>}
        </DialogHeader>

        {info?.features && info.features.length > 0 && progress.status === 'idle' && (
          <ul className="space-y-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3.5 text-xs text-slate-700 dark:text-slate-300 max-h-44 overflow-y-auto">
            {info.features.map((f, i) => (
              <li key={i} className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        )}

        {(progress.status === 'downloading' || progress.status === 'ready') && (
          <div className="space-y-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4">
            <div className="flex items-center justify-between text-xs font-black">
              <span className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                {progress.status === 'ready' ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Verified &amp; Ready
                  </>
                ) : (
                  <>
                    <CloudDownload className="h-4 w-4 text-blue-600 animate-bounce" />
                    Downloading from Cloud...
                  </>
                )}
              </span>
              <span className="font-mono text-sm text-emerald-700 dark:text-emerald-400">
                {progress.percent}%
              </span>
            </div>
            <Progress value={progress.percent} className="h-3" />
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
              <span>{formatMb(progress.receivedBytes)}</span>
              <span>{progress.totalBytes > 0 ? formatMb(progress.totalBytes) : '~80 MB'}</span>
            </div>
          </div>
        )}

        {progress.status === 'error' && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 p-3.5 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{progress.error || 'Could not download the update package.'}</span>
          </div>
        )}

        <p className="text-center text-xs font-semibold italic text-amber-700 dark:text-amber-300">“{info?.closingQuote || RELEASE_CLOSING_QUOTE}”</p>
        <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-2">
          {progress.status === 'idle' && (
            <>
              <Button type="button" variant="outline" onClick={handleInstallLater} className="rounded-xl font-bold text-xs gap-1.5">
                <Clock className="h-3.5 w-3.5" /> Install Later
              </Button>
              <Button type="button" onClick={handleStartDownload} className="rounded-xl font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
                <CloudDownload className="h-3.5 w-3.5" /> Download Update
              </Button>
            </>
          )}

          {progress.status === 'downloading' && (
            <>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold text-xs">
                Hide (Download in Background)
              </Button>
              <Button type="button" disabled className="rounded-xl font-black text-xs bg-blue-600 text-white gap-1.5">
                Downloading {progress.percent}%...
              </Button>
            </>
          )}

          {progress.status === 'ready' && (
            <>
              <Button type="button" variant="outline" onClick={handleInstallLater} className="rounded-xl font-bold text-xs gap-1.5">
                <Clock className="h-3.5 w-3.5" /> Install Later
              </Button>
              <Button type="button" onClick={handleInstallNow} className="rounded-xl font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
                <Rocket className="h-3.5 w-3.5" /> Install Now
              </Button>
            </>
          )}

          {progress.status === 'error' && (
            <>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold text-xs">
                Close
              </Button>
              <Button type="button" onClick={handleStartDownload} className="rounded-xl font-black text-xs bg-amber-500 hover:bg-amber-600 text-slate-950 gap-1.5">
                Retry Download
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
