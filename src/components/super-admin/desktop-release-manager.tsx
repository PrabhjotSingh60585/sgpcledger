'use client';

import * as React from 'react';
import { getAuth } from 'firebase/auth';
import { getStorage, ref as storageRef, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import {
  CheckCircle2,
  CloudUpload,
  ExternalLink,
  FileUp,
  History,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  normalizeGoogleDriveLinks,
  type DesktopReleaseRecord,
} from '@/lib/desktop-distribution';
import { CURRENT_APP_VERSION } from '@/lib/desktop-release-manifest';

export function DesktopReleaseManager() {
  const [activeRelease, setActiveRelease] = React.useState<DesktopReleaseRecord | null>(null);
  const [history, setHistory] = React.useState<DesktopReleaseRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [uploadedFileName, setUploadedFileName] = React.useState('');
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [form, setForm] = React.useState({
    version: CURRENT_APP_VERSION,
    googleDriveUrl: '',
    releaseDate: new Date().toISOString().slice(0, 10),
    installerSize: '300 MB',
    sha256Checksum: '',
    minimumSupportedVersion: '4.0.0',
    publisherName: 'Shiromani Gurdwara Parbandhak Committee / Prabhjot Singh',
    codeSigned: true,
    releaseNotes: '',
  });

  const loadReleases = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/desktop-releases', { cache: 'no-store' });
      const data = await res.json();
      if (data.activeRelease) {
        setActiveRelease(data.activeRelease);
        setForm((f) => ({
          ...f,
          version: data.activeRelease.version || f.version,
          googleDriveUrl: data.activeRelease.googleDriveUrl || '',
          releaseDate: data.activeRelease.releaseDate || f.releaseDate,
          installerSize: data.activeRelease.installerSize || f.installerSize,
          sha256Checksum: data.activeRelease.sha256Checksum || '',
          minimumSupportedVersion: data.activeRelease.minimumSupportedVersion || '4.0.0',
          publisherName: data.activeRelease.publisherName || f.publisherName,
          codeSigned: Boolean(data.activeRelease.codeSigned),
          releaseNotes: data.activeRelease.releaseNotes || f.releaseNotes,
        }));
      }
      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Unable to load desktop releases.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadReleases();
  }, [loadReleases]);

  const previewLinks = React.useMemo(
    () => normalizeGoogleDriveLinks(form.googleDriveUrl),
    [form.googleDriveUrl]
  );

  const handleInstallerUpload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setNotice('');
    if (!/\.(exe|msi|zip)$/i.test(file.name)) {
      setError('Select a valid Windows installer (.exe, .msi) or portable archive (.zip).');
      return;
    }
    const user = getAuth().currentUser;
    if (!user) {
      setError('Developer authentication required before uploading an installer.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setUploadedFileName(file.name);
    try {
      const sizeMb = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
      let sha256Hex = '';
      try {
        const buffer = await file.arrayBuffer();
        const digest = await crypto.subtle.digest('SHA-256', buffer);
        sha256Hex = Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      } catch {
        sha256Hex = '';
      }

      const targetVersion = (form.version || CURRENT_APP_VERSION).trim() || CURRENT_APP_VERSION;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
      const objectRef = storageRef(getStorage(), `desktop-releases/${targetVersion}/${Date.now()}-${safeName}`);
      const task = uploadBytesResumable(objectRef, file, {
        contentType: file.type || 'application/octet-stream',
      });

      const downloadUrl = await new Promise<string>((resolve, reject) => {
        task.on(
          'state_changed',
          (snapshot) => {
            if (snapshot.totalBytes > 0) {
              setUploadProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
            }
          },
          (uploadErr) => reject(uploadErr),
          async () => {
            try {
              resolve(await getDownloadURL(task.snapshot.ref));
            } catch (urlErr) {
              reject(urlErr);
            }
          }
        );
      });

      setForm((prev) => ({
        ...prev,
        version: targetVersion,
        googleDriveUrl: downloadUrl,
        installerSize: sizeMb,
        sha256Checksum: sha256Hex || prev.sha256Checksum,
        releaseDate: new Date().toISOString().slice(0, 10),
      }));
      setUploadProgress(100);
      setNotice(
        `Uploaded ${file.name} (${sizeMb}${sha256Hex ? `, SHA-256: ${sha256Hex.slice(0, 12)}…` : ''}). Click "Publish Release" below to make it live.`
      );
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Installer upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const user = getAuth().currentUser;
      if (!user) throw new Error('Developer authentication required.');
      const token = await user.getIdToken();
      const res = await fetch('/api/desktop-releases', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'publish', ...form }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Publish failed.');
      setNotice(`Published SGPC Ledger Desktop v${json.activeRelease.version} to sgpcledger.org/download and desktop notifications.`);
      await loadReleases();
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Unable to publish release.');
    } finally {
      setBusy(false);
    }
  };

  const handleRollback = async (historyId: string) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const user = getAuth().currentUser;
      if (!user) throw new Error('Developer authentication required.');
      const token = await user.getIdToken();
      const res = await fetch('/api/desktop-releases', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'rollback', historyId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Rollback failed.');
      setNotice(`Rolled back active download to v${json.activeRelease.version}.`);
      await loadReleases();
    } catch (err: unknown) {
      setError((err instanceof Error ? err.message : String(err)) || 'Rollback failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="rounded-2xl border-2 border-[#D4A843]/40">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <CloudUpload className="h-5 w-5 text-[#102D50]" />
              Developer Portal — Desktop Release Manager
            </CardTitle>
            <CardDescription>
              Publish signed Windows installer releases hosted on Google Drive. Syncs live to sgpcledger.org/download and desktop update notifications.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {activeRelease && (
              <Badge className="bg-[#102D50] text-white">
                <Sparkles className="mr-1 h-3 w-3" /> Live: v{activeRelease.version}
              </Badge>
            )}
            <a
              href="/download"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
            >
              Preview Download Page <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {error && (
          <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-800">{error}</div>
        )}
        {notice && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-800">
            <CheckCircle2 className="mr-1.5 inline h-4 w-4" />
            {notice}
          </div>
        )}

        <form onSubmit={handlePublish} className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2 rounded-xl border border-dashed border-[#102D50]/35 bg-slate-50 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[#102D50]">
                  Upload Latest Installer (.exe / .msi / .zip)
                </div>
                <p className="text-[11px] text-slate-600">
                  Uploads directly to Firebase Storage and auto-fills the download URL, file size, and SHA-256 hash.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".exe,.msi,.zip"
                className="hidden"
                onChange={(e) => {
                  const chosen = e.currentTarget.files?.[0];
                  e.currentTarget.value = '';
                  void handleInstallerUpload(chosen);
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={uploading || busy}
                onClick={() => fileInputRef.current?.click()}
                className="border-[#102D50]/30 bg-white font-semibold text-[#102D50] hover:bg-slate-100"
              >
                {uploading ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Uploading {uploadProgress}%…
                  </>
                ) : (
                  <>
                    <FileUp className="mr-1.5 h-3.5 w-3.5" />
                    Select Installer File
                  </>
                )}
              </Button>
            </div>
            {(uploading || uploadedFileName) && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-medium text-slate-700">
                  <span className="truncate">{uploadedFileName}</span>
                  <span className="font-mono">{uploadProgress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full bg-[#102D50] transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <label className="space-y-1 text-xs font-semibold">
            Latest Version (SemVer)
            <Input
              required
              placeholder="4.1.0"
              value={form.version}
              onChange={(e) => setForm({ ...form, version: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-xs font-semibold">
            Minimum Supported Version
            <Input
              required
              placeholder="4.0.0"
              value={form.minimumSupportedVersion}
              onChange={(e) => setForm({ ...form, minimumSupportedVersion: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-xs font-semibold md:col-span-2">
            Google Drive Shareable Installer Link (Anyone with the link can view)
            <Input
              required
              type="url"
              placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
              value={form.googleDriveUrl}
              onChange={(e) => setForm({ ...form, googleDriveUrl: e.target.value })}
            />
            {form.googleDriveUrl && previewLinks.fileId && (
              <span className="block text-[11px] font-normal text-emerald-700">
                Normalized Google Drive File ID: <code>{previewLinks.fileId}</code> (Direct + Confirm bypass ready)
              </span>
            )}
          </label>
          <label className="space-y-1 text-xs font-semibold">
            Release Date
            <Input
              required
              type="date"
              value={form.releaseDate}
              onChange={(e) => setForm({ ...form, releaseDate: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-xs font-semibold">
            Installer Size
            <Input
              required
              placeholder="e.g. 298 MB"
              value={form.installerSize}
              onChange={(e) => setForm({ ...form, installerSize: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-xs font-semibold md:col-span-2">
            SHA-256 Checksum (64-hex verification hash)
            <Input
              className="font-mono text-xs"
              placeholder="Optional 64-character SHA-256 hash from Get-FileHash"
              value={form.sha256Checksum}
              onChange={(e) => setForm({ ...form, sha256Checksum: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-xs font-semibold">
            Publisher Identity
            <Input
              value={form.publisherName}
              onChange={(e) => setForm({ ...form, publisherName: e.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={form.codeSigned}
              onChange={(e) => setForm({ ...form, codeSigned: e.target.checked })}
            />
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Authenticode Digitally Signed Installer
          </label>
          <label className="space-y-1 text-xs font-semibold md:col-span-2">
            Release Notes / What&apos;s New
            <textarea
              required
              className="min-h-24 w-full rounded-lg border bg-background p-2.5 text-xs"
              placeholder="Describe new features, shortcuts, and fixes in this release…"
              value={form.releaseNotes}
              onChange={(e) => setForm({ ...form, releaseNotes: e.target.value })}
            />
          </label>
          <div className="md:col-span-2 flex justify-end">
            <Button type="submit" disabled={busy} className="bg-[#102D50] hover:bg-[#173B66]">
              <CloudUpload className="mr-2 h-4 w-4" />
              {busy ? 'Publishing…' : 'Publish Update'}
            </Button>
          </div>
        </form>

        <div className="border-t pt-4 space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <History className="h-3.5 w-3.5" /> Release History &amp; Rollback ({history.length})
          </p>
          {loading ? (
            <p className="text-xs text-muted-foreground">Loading release history…</p>
          ) : history.length ? (
            <div className="max-h-60 space-y-2 overflow-y-auto">
              {history.map((rel) => (
                <div
                  key={rel.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">v{rel.version}</span>
                      <Badge variant="outline">{rel.installerSize}</Badge>
                      <span className="text-muted-foreground">{rel.releaseDate}</span>
                    </div>
                    <p className="line-clamp-1 text-muted-foreground mt-0.5">{rel.releaseNotes}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleRollback(rel.id)}
                  >
                    <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Rollback to v{rel.version}
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No previous releases archived yet.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
