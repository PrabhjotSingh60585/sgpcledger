'use client';

import * as React from 'react';
import Link from 'next/link';
import '@/app/login/portal-gallery.css';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Monitor,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { DesktopReleaseRecord } from '@/lib/desktop-distribution';
import { CURRENT_APP_VERSION, RELEASE_MANIFEST } from '@/lib/desktop-release-manifest';

export default function DownloadDesktopPage() {
  const [release, setRelease] = React.useState<DesktopReleaseRecord | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [copiedSha, setCopiedSha] = React.useState(false);

  React.useEffect(() => {
    fetch('/api/desktop-releases', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d.activeRelease) setRelease(d.activeRelease);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const version = release?.version || CURRENT_APP_VERSION;
  const primaryDownload = release?.confirmDownloadUrl || release?.directDownloadUrl || '';
  const altDownload = release?.alternateUrl || release?.googleDriveUrl || '';
  const hasDownloadLink = Boolean(primaryDownload && /^https:\/\//i.test(primaryDownload));
  const directUpdaterUrl = '/api/ota/download?file=SGPC%20Ledger%20Update.exe';
  const githubUpdaterUrl =
    'https://github.com/PrabhjotSingh60585/sgpcledger/releases/download/v1.0.0/SGPC.Ledger.Update.exe';
  const githubRawUpdaterUrl =
    'https://github.com/PrabhjotSingh60585/sgpcledger/raw/v1.0.0/public/assets/SGPC%20Ledger%20Update.exe';

  const copyChecksum = () => {
    if (!release?.sha256Checksum) return;
    navigator.clipboard?.writeText(release.sha256Checksum);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 2000);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F5F7FA] via-white to-amber-50/30 dark:from-[#061321] dark:via-[#0b2842] dark:to-[#061321] text-[#172B45] dark:text-slate-100 relative overflow-hidden">
      <div className="sgpc-auth-orbital-stage" aria-hidden="true">
        <div className="sgpc-login-3d-ring" />
      </div>
      <header className="relative z-10 border-b border-[#d4a843]/25 bg-[#061321]/95 backdrop-blur-md text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link href="/" className="flex items-center gap-3">
            <img src="/sgpc-desktop-logo.svg" alt="SGPC Ledger" className="h-9 w-9 rounded-lg" />
            <div>
              <span className="block text-sm font-black tracking-wide">SGPC LEDGER</span>
              <span className="block text-[11px] text-slate-300">Institutional Resource Planning</span>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button size="sm" variant="outline" className="border-white/25 bg-white/10 text-white hover:bg-white/20">
                Web Portal Sign In
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-10">
        {/* Hero Download Card */}
        <section className="relative overflow-hidden rounded-3xl border border-[#D4A843]/40 bg-gradient-to-br from-[#0A1D37] via-[#102D50] to-[#1A3F6E] p-8 text-white shadow-xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D4A843]/40 bg-[#D4A843]/15 px-3 py-1 text-xs font-bold text-[#F8D26A]">
                <Sparkles className="h-3.5 w-3.5" />
                Stable 1.0 (v{version}) · Windows 64-bit
              </div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                SGPC Ledger Desktop
              </h1>
              <p className="max-w-xl text-sm text-slate-200">
                Professional institutional ERP for Windows 10 &amp; Windows 11 with offline-first ledger &amp; examination workspaces, SGPC KeyGuide 4.1, Tally Live Sync, and Biometric hardware bridge.
              </p>
              <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
                <span>Release Date: <b className="text-white">{release?.releaseDate || '2026-12-01'}</b></span>
                <span>Installer Size: <b className="text-white">{release?.installerSize || '—'}</b></span>
                <span>Min Supported: <b className="text-white">v{release?.minimumSupportedVersion || '4.0.0'}</b></span>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 shrink-0 min-w-[270px]">
              <a href={directUpdaterUrl}>
                <Button size="lg" className="w-full rounded-xl bg-[#D4A843] font-black text-[#0A1D37] hover:bg-[#e5b952]">
                  <Download className="mr-2 h-5 w-5" /> Download Stable 1.0 Updater (.exe)
                </Button>
              </a>
              <a href={githubUpdaterUrl} target="_blank" rel="noreferrer">
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20"
                >
                  <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> GitHub Release v1.0.0 Mirror
                </Button>
              </a>
              {hasDownloadLink ? (
                <>
                  <a href={primaryDownload} target="_blank" rel="noreferrer">
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20"
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" /> Full Windows Setup Installer
                    </Button>
                  </a>
                  {altDownload && (
                    <a href={altDownload} target="_blank" rel="noreferrer">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="w-full rounded-xl text-xs text-slate-200 hover:bg-white/10 hover:text-white"
                      >
                        <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Alternative Google Drive Link
                      </Button>
                    </a>
                  )}
                </>
              ) : (
                <a href={githubRawUpdaterUrl} target="_blank" rel="noreferrer">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="w-full rounded-xl text-xs text-slate-200 hover:bg-white/10 hover:text-white"
                  >
                    <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> Direct GitHub Raw Download
                  </Button>
                </a>
              )}
              <p className="text-center text-[11px] text-slate-300">
                Authenticode Signed · 88.7 MB Rapid Updater (Stable 1.0)
              </p>
            </div>
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Integrity & Signature */}
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-5 w-5 text-emerald-600" /> Digital Signature &amp; Integrity
              </CardTitle>
              <CardDescription>
                Verify installer authenticity before running on institutional Windows PCs.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl border p-3">
                <span className="text-muted-foreground">Publisher</span>
                <span className="font-semibold text-right">{release?.publisherName || 'SGPC / Prabhjot Singh'}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border p-3">
                <span className="text-muted-foreground">Code Signing</span>
                <Badge variant={release?.codeSigned ? 'default' : 'secondary'}>
                  {release?.codeSigned ? 'Authenticode Signed' : 'Standard Build'}
                </Badge>
              </div>
              <div className="rounded-xl border p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">SHA-256 Checksum</span>
                  {release?.sha256Checksum && (
                    <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={copyChecksum}>
                      {copiedSha ? <Check className="mr-1 h-3 w-3" /> : <Copy className="mr-1 h-3 w-3" />}
                      {copiedSha ? 'Copied' : 'Copy'}
                    </Button>
                  )}
                </div>
                <p className="break-all rounded bg-muted p-2 font-mono text-[11px]">
                  {release?.sha256Checksum || 'Checksum will appear once published by Developer.'}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  PowerShell verify: <code>Get-FileHash &quot;SGPC Ledger Setup.exe&quot; -Algorithm SHA256</code>
                </p>
              </div>
            </CardContent>
          </Card>

          {/* System Requirements */}
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Monitor className="h-5 w-5 text-[#102D50]" /> System Requirements &amp; Upgrade Safety
              </CardTitle>
              <CardDescription>
                Upgrading preserves all local databases, settings, authentication &amp; unsynchronized records.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex items-center gap-2.5 rounded-xl border p-3">
                <Monitor className="h-4 w-4 text-primary shrink-0" />
                <span><b>OS:</b> Windows 10 (64-bit) or Windows 11 (64-bit)</span>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border p-3">
                <HardDrive className="h-4 w-4 text-primary shrink-0" />
                <span><b>Memory &amp; Storage:</b> 4 GB RAM (8 GB recommended) · 600 MB free disk space</span>
              </div>
              <div className="rounded-xl border bg-emerald-50/60 p-3 text-emerald-900">
                <b>Safe In-Place Upgrade:</b> Close SGPC Ledger Desktop before running the new installer. Your local offline queue, encrypted backups, and branch configuration remain untouched.
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Release Notes */}
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">Release Notes — v{version}</CardTitle>
            <CardDescription>Synchronized with Desktop &amp; Website What&apos;s New</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="whitespace-pre-line text-slate-700">
              {release?.releaseNotes || RELEASE_MANIFEST[0]?.summary}
            </p>
            {RELEASE_MANIFEST[0]?.highlights && (
              <div className="grid gap-3 sm:grid-cols-3">
                {RELEASE_MANIFEST[0].highlights.map((h) => (
                  <div key={h.id} className="rounded-xl border p-3 text-xs space-y-1">
                    <Badge variant="outline">{h.category}</Badge>
                    <p className="font-bold text-slate-900">{h.title}</p>
                    <p className="text-muted-foreground">{h.description}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
