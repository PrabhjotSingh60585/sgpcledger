'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  CURRENT_APP_VERSION,
  CURRENT_BUILD_NUMBER,
  DEVELOPER_CREDIT,
  PRODUCT_EDITION,
  PRODUCT_SUBTITLE,
  PRODUCT_TITLE,
  PUBLIC_WEBSITE_URL,
  RELEASE_MANIFEST,
  RELEASE_CLOSING_QUOTE,
  VERIFIED_COPYRIGHT,
} from '@/lib/desktop-release-manifest';
import {
  ExternalLink,
  ShieldCheck,
  Activity,
  History,
  FileText,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';

interface AboutDesktopDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenDiagnostics?: () => void;
  onOpenWhatsNew?: () => void;
}

export function AboutDesktopDialog({
  open,
  onOpenChange,
  onOpenDiagnostics,
  onOpenWhatsNew,
}: AboutDesktopDialogProps) {
  const [desktopInfo, setDesktopInfo] = React.useState<any>(null);

  React.useEffect(() => {
    if (!open) return;
    const api = (window as any).electronAPI;
    if (api?.getDesktopInfo) {
      api.getDesktopInfo().then((info: any) => setDesktopInfo(info)).catch(() => {});
    }
  }, [open]);

  const handleOpenWebsite = () => {
    const api = (window as any).electronAPI;
    if (api?.openPublicWebsite) {
      api.openPublicWebsite();
    } else {
      window.open(PUBLIC_WEBSITE_URL, '_blank', 'noopener,noreferrer');
    }
  };

  const version = desktopInfo?.version || CURRENT_APP_VERSION;
  const buildNumber = desktopInfo?.buildNumber || CURRENT_BUILD_NUMBER;
  const releaseDate = desktopInfo?.releaseDate
    ? String(desktopInfo.releaseDate).slice(0, 10)
    : RELEASE_MANIFEST[0].releaseDate;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden border-[#D4A843]/40 bg-[#0A1D37] text-slate-100 rounded-2xl shadow-2xl">
        <div className="px-6 py-5 bg-gradient-to-r from-[#071426] via-[#102D50] to-[#0A1D37] border-b border-[#D4A843]/30 flex items-center gap-4">
          <img
            src="/sgpc-desktop-logo.svg"
            alt="SGPC Ledger Concept C Logo"
            className="h-16 w-16 rounded-2xl border border-[#D4A843]/50 shadow-lg shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <DialogTitle className="text-xl font-black tracking-tight text-white">
                {PRODUCT_TITLE}
              </DialogTitle>
              <Badge className="bg-[#D4A843] text-[#0A1D37] font-black text-[10px] uppercase">
                v{version}
              </Badge>
            </div>
            <DialogDescription className="text-xs font-semibold text-[#F8D26A] mt-0.5">
              {PRODUCT_SUBTITLE} · {PRODUCT_EDITION}
            </DialogDescription>
            <p className="text-xs font-bold text-slate-300 mt-1">{DEVELOPER_CREDIT}</p>
          </div>
        </div>

        <Tabs defaultValue="identity" className="p-6 space-y-4">
          <TabsList className="bg-[#071426] border border-white/10 p-1 rounded-xl">
            <TabsTrigger value="identity" className="text-xs data-[state=active]:bg-[#D4A843] data-[state=active]:text-[#0A1D37] font-bold">
              Application Info
            </TabsTrigger>
            <TabsTrigger value="history" className="text-xs data-[state=active]:bg-[#D4A843] data-[state=active]:text-[#0A1D37] font-bold">
              Release History
            </TabsTrigger>
            <TabsTrigger value="legal" className="text-xs data-[state=active]:bg-[#D4A843] data-[state=active]:text-[#0A1D37] font-bold">
              Privacy &amp; Licenses
            </TabsTrigger>
          </TabsList>

          <TabsContent value="identity" className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#071426]/80 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Installed Version</div>
                <div className="font-mono font-bold text-white mt-0.5">v{version}</div>
              </div>
              <div className="rounded-xl bg-[#071426]/80 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Build Number</div>
                <div className="font-mono font-bold text-[#F8D26A] mt-0.5">{buildNumber}</div>
              </div>
              <div className="rounded-xl bg-[#071426]/80 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Release Date</div>
                <div className="font-mono font-bold text-white mt-0.5">{releaseDate}</div>
              </div>
              <div className="rounded-xl bg-[#071426]/80 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Update Channel</div>
                <div className="font-bold text-emerald-300 mt-0.5">{desktopInfo?.channel || 'ota-live'}</div>
              </div>
              <div className="rounded-xl bg-[#071426]/80 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Desktop Engine</div>
                <div className="font-mono font-bold text-white mt-0.5">
                  Electron {desktopInfo?.electronVersion || 'Web Runtime'}
                </div>
              </div>
              <div className="rounded-xl bg-[#071426]/80 border border-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Architecture</div>
                <div className="font-mono font-bold text-white mt-0.5">
                  {desktopInfo ? `${desktopInfo.arch} (${desktopInfo.platform})` : 'Next.js 15 + Web'}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#071426]/70 border border-[#D4A843]/25 p-3.5 text-xs space-y-1">
              <div className="font-bold text-[#F8D26A] flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" /> Security &amp; Ownership Notice
              </div>
              <p className="text-slate-300">{VERIFIED_COPYRIGHT}</p>
              <p className="text-slate-400 text-[11px]">
                All operational actions preserve Firebase Authentication, mandatory 2FA verification, branch isolation, and period locks. No runtime secrets or user credentials are shown in diagnostics.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap gap-2">
                {onOpenDiagnostics && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onOpenChange(false);
                      onOpenDiagnostics();
                    }}
                    className="border-white/20 bg-white/5 text-white hover:bg-white/10 text-xs gap-1.5"
                  >
                    <Activity className="h-3.5 w-3.5 text-emerald-400" />
                    Desktop Diagnostics
                  </Button>
                )}
                {onOpenWhatsNew && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onOpenChange(false);
                      onOpenWhatsNew();
                    }}
                    className="border-[#D4A843]/40 bg-[#D4A843]/10 text-[#F8D26A] hover:bg-[#D4A843]/20 text-xs gap-1.5"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    What&apos;s New
                  </Button>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleOpenWebsite}
                className="bg-[#D4A843] hover:bg-[#e2b855] text-[#0A1D37] font-black text-xs gap-1.5"
              >
                Visit sgpcledger.org
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="history" className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {RELEASE_MANIFEST.map((rel) => (
              <div key={rel.version} className="rounded-xl bg-[#071426]/80 border border-white/10 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-white flex items-center gap-2">
                    <History className="h-3.5 w-3.5 text-[#D4A843]" />
                    v{rel.version} — {rel.releaseName}
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">{rel.releaseDate}</span>
                </div>
                <p className="text-slate-300 mt-1 text-[11px]">{rel.summary}</p>
                <p className="mt-2 italic text-[#F8D26A]">“{RELEASE_CLOSING_QUOTE}”</p>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="legal" className="space-y-3 text-xs text-slate-300 max-h-64 overflow-y-auto">
            <div className="rounded-xl bg-[#071426]/80 border border-white/10 p-3.5 space-y-1.5">
              <div className="font-bold text-white flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 text-[#D4A843]" /> Privacy &amp; Local Data Handling
              </div>
              <p className="text-[11px] leading-relaxed">
                Financial vouchers, student fee records, attendance matrices, and encrypted local backups stay isolated per authorized branch and institutional workspace. Tally HTTP/XML synchronization operates strictly over localhost (127.0.0.1:9000) or authorized private LAN endpoints and is never exposed publicly.
              </p>
            </div>
            <div className="rounded-xl bg-[#071426]/80 border border-white/10 p-3.5 space-y-1.5">
              <div className="font-bold text-white flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> Software Components &amp; Licenses
              </div>
              <p className="text-[11px] leading-relaxed">
                Built with Electron, Next.js, React, Tailwind CSS, Lucide Icons, jsPDF, SheetJS (xlsx), and Firebase SDK under their respective open-source licenses. Support inquiries: prabhjotsinghmusic@gmail.com.
              </p>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
