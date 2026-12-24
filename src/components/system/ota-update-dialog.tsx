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
import { ExternalLink, Sparkles, Clock } from 'lucide-react';

interface UpdateNotificationInfo {
  localVersion?: string;
  cloudVersion?: string;
  releaseName?: string;
  releaseDate?: string;
  releaseNotes?: string;
  features?: string[];
  downloadPageUrl?: string;
}

export function OtaUpdateDialog() {
  const [open, setOpen] = React.useState(false);
  const [info, setInfo] = React.useState<UpdateNotificationInfo | null>(null);

  React.useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api) return;

    const unsubAvailable =
      typeof api.onOtaAvailable === 'function'
        ? api.onOtaAvailable((incoming: UpdateNotificationInfo) => {
            setInfo(incoming);
            setOpen(true);
          })
        : undefined;

    return () => {
      unsubAvailable?.();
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

  const handleRemindLater = async () => {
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
                  New Desktop Update Available
                </Badge>
                {info?.localVersion && (
                  <span className="text-xs text-muted-foreground font-mono">
                    Installed: v{info.localVersion}
                  </span>
                )}
              </div>
              <DialogTitle className="text-xl font-black tracking-tight">
                SGPC Ledger Desktop {info?.cloudVersion || 'Latest'}
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300">
            {info?.releaseNotes ||
              'A new version of SGPC Ledger Desktop is available with improved navigation, advanced shortcuts, and redesigned workspaces. Your local settings, databases, and unsynchronized records are preserved during upgrade.'}
          </DialogDescription>
        </DialogHeader>

        {info?.features && info.features.length > 0 && (
          <div className="rounded-xl border bg-slate-50 dark:bg-slate-900 p-3 text-xs space-y-1">
            <p className="font-bold text-slate-700 dark:text-slate-200">Highlights:</p>
            <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-300">
              {info.features.slice(0, 5).map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </div>
        )}

        <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => void handleRemindLater()}>
            <Clock className="mr-1.5 h-4 w-4" /> Remind Me Later
          </Button>
          <Button
            type="button"
            onClick={() => void handleOpenDownloadPage()}
            className="bg-[#102D50] hover:bg-[#173B66] text-white font-bold"
          >
            <ExternalLink className="mr-1.5 h-4 w-4" /> Download Update
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
