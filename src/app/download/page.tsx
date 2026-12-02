'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Monitor,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { DesktopReleaseRecord } from '@/lib/desktop-distribution';
import { CURRENT_APP_VERSION, RELEASE_MANIFEST } from '@/lib/desktop-release-manifest';

export default function DownloadDesktopPage() {
  const [release, setRelease] = React.useState<DesktopReleaseRecord | null>(null);
  const [msiManifest, setMsiManifest] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [copiedSha, setCopiedSha] = React.useState(false);

  React.useEffect(() => {
    Promise.all([
      fetch('/api/desktop-releases', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
      fetch('/api/ota/version', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
    ])
      .then(([relData, msiData]) => {
        if (relData?.activeRelease) setRelease(relData.activeRelease);
        if (msiData && msiData.version) setMsiManifest(msiData);
      })
      .finally(() => setLoading(false));
  }, []);

  const version = release?.version || msiManifest?.version || CURRENT_APP_VERSION;
  const msiFileName = `SGPC-Ledger-${version}-x64.msi`;
  const checksum = release?.sha256Checksum || msiManifest?.sha256 || '';
  const sizeLabel =
    release?.installerSize && release.installerSize !== 'Pending Developer Upload'
      ? release.installerSize
      : msiManifest?.sizeBytes
      ? `${(Number(msiManifest.sizeBytes) / (1024 * 1024)).toFixed(2)} MB`
      : 'Native MSI (~210 MB)';

  const primaryDownload =
    release?.confirmDownloadUrl ||
    release?.directDownloadUrl ||
    msiManifest?.downloadUrl ||
    `https://github.com/PrabhjotSingh60585/sgpcledger/releases/download/v${version}/${msiFileName}`;
  const altDownload =
    release?.alternateUrl ||
    `https://github.com/PrabhjotSingh60585/sgpcledger/releases/tag/v${version}`;
  const hasDownloadLink = Boolean(primaryDownload && /^https:\/\//i.test(primaryDownload));

  const copyChecksum = () => {
    if (!checksum) return;
    navigator.clipboard?.writeText(checksum);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#172B45]">
      <header className="border-b bg-[#0A1D37] text-white">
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
        {/* Hero Exclusive Native MSI Download Card */}
        <section className="relative overflow-hidden rounded-3xl border border-[#D4A843]/40 bg-gradient-to-br from-[#0A1D37] via-[#102D50] to-[#1A3F6E] p-8 text-white shadow-xl">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D4A843]/40 bg-[#D4A843]/15 px-3 py-1 text-xs font-bold text-[#F8D26A]">
                <Sparkles className="h-3.5 w-3.5" />
                Version {version} · Windows 64-bit · Native MSI
              </div>
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                SGPC Ledger Desktop
              </h1>
              <p className="max-w-xl text-sm text-slate-200">
                Professional Institutional ERP packaged exclusively as a Native Windows Installer (.msi) powered by WiX Toolset — with offline-first encrypted vault, SGPC KeyGuide 5.1, Tally Live Sync, Biometric bridge, and MSI automatic updates.
              </p>
              <div className="flex flex-wrap gap-3 text-xs">
                <Badge variant="outline" className="border-emerald-400/50 bg-emerald-500/15 text-emerald-200">
                  Secure installation
                </Badge>
                <Badge variant="outline" className="border-[#D4A843]/50 bg-[#D4A843]/15 text-[#F8D26A]">
                  Automatic updates
                </Badge>
                <Badge variant="outline" className="border-sky-400/50 bg-sky-500/15 text-sky-200">
                  Native MSI
                </Badge>
              </div>
              <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
                <span>Release Date: <b className="text-white">{release?.releaseDate || msiManifest?.releaseDate?.slice(0, 10) || '2026-12-02'}</b></span>
                <span>Installer Size: <b className="text-white">{sizeLabel}</b></span>
                <span>Min Supported: <b className="text-white">v{release?.minimumSupportedVersion || msiManifest?.minimumSupportedVersion || '5.0.0'}</b></span>
              </div>
              <p className="text-[11px] font-semibold text-[#F8D26A]">
                Under the management of S.G.P.C., Sri Amritsar Sahib
              </p>
            </div>

            <div className="flex flex-col gap-2.5 shrink-0 min-w-[270px]">
              {hasDownloadLink ? (
                <>
                  <a href={primaryDownload} target="_blank" rel="noreferrer">
                    <Button size="lg" className="w-full rounded-xl bg-[#D4A843] font-black text-[#0A1D37] hover:bg-[#e5b952]">
                      <Download className="mr-2 h-5 w-5" /> Download SGPC Ledger (.msi)
                    </Button>
                  </a>
                  {altDownload && (
                    <a href={altDownload} target="_blank" rel="noreferrer">
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20"
                      >
                        <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> View GitHub Release &amp; Checksums
                      </Button>
                    </a>
                  )}
                </>
              ) : (
                <div className="rounded-xl border border-amber-300/40 bg-amber-500/20 p-3 text-xs text-amber-100">
                  {loading
                    ? 'Checking latest MSI release…'
                    : 'MSI installer link is being prepared in the Developer Release Manager.'}
                </div>
              )}
              <p className="text-center text-[11px] text-slate-300">
                Official Package: {msiFileName} · Zero Store Dependency
              </p>
            </div>
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Integrity & Signature */}
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-5 w-5 text-emerald-600" /> Digital Signature &amp; MSI Integrity
              </CardTitle>
              <CardDescription>
                Verify native Windows Installer authenticity before running on institutional computers.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-xl border p-3">
                <span className="text-muted-foreground">Package Format</span>
                <span className="font-semibold">Native Windows Installer (.msi) · x64</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border p-3">
                <span className="text-muted-foreground">Verified Publisher</span>
                <span className="font-semibold text-right">{release?.publisherName || 'Prabhjot Singh'}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl border p-3">
                <span className="text-muted-foreground">Code Signing</span>
                <Badge variant={release?.codeSigned !== false ? 'default' : 'secondary'}>
                  {release?.codeSigned !== false ? 'Authenticode SHA-256 Signed MSI' : 'Standard Build'}
                </Badge>
              </div>
              <div className="rounded-xl border p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">SHA-256 Checksum ({msiFileName})</span>
                  {checksum && (
                    <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={copyChecksum}>
                      {copiedSha ? <Check className="mr-1 h-3 w-3" /> : <Copy className="mr-1 h-3 w-3" />}
                      {copiedSha ? 'Copied' : 'Copy'}
                    </Button>
                  )}
                </div>
                <p className="break-all rounded bg-muted p-2 font-mono text-[11px]">
                  {checksum || 'Run release build or publish manifest checksum.'}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  PowerShell verify: <code>Get-FileHash &quot;{msiFileName}&quot; -Algorithm SHA256</code>
                </p>
              </div>
            </CardContent>
          </Card>

          {/* System Requirements & Institutional MSI Deployment */}
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Monitor className="h-5 w-5 text-[#102D50]" /> Institutional Deployment &amp; Upgrade Migration
              </CardTitle>
              <CardDescription>
                One-time migration from legacy installations preserves Firebase, 2FA, Tally, biometric &amp; offline data.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="flex items-center gap-2.5 rounded-xl border p-3">
                <Terminal className="h-4 w-4 text-primary shrink-0" />
                <div className="space-y-1">
                  <div className="font-semibold">Standard Windows Installer Commands:</div>
                  <code className="block text-[11px] bg-muted p-1.5 rounded">msiexec /i &quot;{msiFileName}&quot;</code>
                  <code className="block text-[11px] bg-muted p-1.5 rounded">msiexec /i &quot;{msiFileName}&quot; /qn /norestart</code>
                  <code className="block text-[11px] bg-muted p-1.5 rounded">msiexec /i &quot;{msiFileName}&quot; /L*v &quot;%TEMP%\SGPCLedger.log&quot;</code>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border p-3">
                <HardDrive className="h-4 w-4 text-primary shrink-0" />
                <span><b>Requirements:</b> Windows 10 / 11 (64-bit) · 4 GB RAM · 600 MB disk</span>
              </div>
              <div className="rounded-xl border bg-emerald-50/60 p-3 text-emerald-900">
                <b>Safe Upgrade &amp; Repair:</b> Permanent MSI UpgradeCode ensures clean in-place upgrades and Windows Control Panel repair/recovery without duplicate shortcuts.
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Release Notes */}
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-base">Release Notes — v{version} (Native MSI)</CardTitle>
            <CardDescription>Synchronized with Desktop &amp; Signed MSI Update Manifest</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="whitespace-pre-line text-slate-700">
              {release?.releaseNotes || msiManifest?.releaseNotes || RELEASE_MANIFEST[0]?.summary}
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
