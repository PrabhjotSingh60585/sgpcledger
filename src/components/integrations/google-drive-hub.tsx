'use client';

import * as React from 'react';
import {
  HardDrive,
  CloudUpload,
  RefreshCw,
  FileText,
  FileSpreadsheet,
  FileJson,
  Trash2,
  ExternalLink,
  Loader2,
  Search,
  Mail,
  ShieldCheck,
  AlertCircle,
  FolderOpen,
  CheckCircle2,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { AuthorizeGmailDialog } from '@/app/dashboard/receipt/authorize-gmail-dialog';
import { googleIntegrationFetch } from '@/lib/desktop-google-oauth';
import {
  APP_DRIVE_FOLDER,
  type DriveFile,
  type DriveQuota,
  deleteDriveFile,
  ensureDriveFolder,
  formatDriveSize,
  getDriveQuota,
  listDriveFiles,
  uploadFileToDrive,
} from '@/lib/google-drive';

const ACCEPTED_TYPES = '.pdf,.json,.csv,.xlsx,.xls,.doc,.docx,.jpg,.jpeg,.png,.zip';

function fileIcon(mimeType: string) {
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || mimeType.includes('csv')) {
    return <FileSpreadsheet className="h-4 w-4 text-emerald-600" />;
  }
  if (mimeType.includes('json')) return <FileJson className="h-4 w-4 text-amber-600" />;
  return <FileText className="h-4 w-4 text-rose-600" />;
}

export function GoogleDriveHub() {
  const { currentUserProfile, currentUser, currentBranchId, disconnectGmail } = useData();
  const { toast } = useToast();

  const [authOpen, setAuthOpen] = React.useState(false);
  const [resolvedToken, setResolvedToken] = React.useState<string>(currentUserProfile?.gmailAccessToken || '');
  const [resolvedEmail, setResolvedEmail] = React.useState<string>(currentUserProfile?.gmailEmail || '');
  const [tokenResolving, setTokenResolving] = React.useState(false);

  // Auto-resolve Google Drive access token from Profile, Branch Gmail Connection or System OAuth
  React.useEffect(() => {
    let isCancelled = false;
    async function loadToken() {
      // If already present in profile, use it
      if (currentUserProfile?.gmailAccessToken) {
        setResolvedToken(currentUserProfile.gmailAccessToken);
        setResolvedEmail(currentUserProfile.gmailEmail || 'Connected Google Account');
        return;
      }
      if (!currentUser) return;
      // Otherwise fetch from the centralized /api/google-drive/token endpoint
      try {
        setTokenResolving(true);
        const token = await currentUser.getIdToken();
        const resolvedBranch = currentBranchId || currentUserProfile?.branchId || 'central';
        const res = await googleIntegrationFetch(`/api/google-drive/token?branchId=${encodeURIComponent(resolvedBranch)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await res.json();
        if (!isCancelled && data.success && data.accessToken) {
          setResolvedToken(data.accessToken);
          setResolvedEmail(data.email || 'Connected Google Account');
        }
      } catch (err) {
        console.warn('Could not auto-resolve Google Drive token from Gmail integration:', err);
      } finally {
        if (!isCancelled) setTokenResolving(false);
      }
    }
    loadToken();
    return () => { isCancelled = true; };
  }, [currentUserProfile?.gmailAccessToken, currentUserProfile?.gmailEmail, currentUserProfile?.branchId, currentBranchId, currentUser]);

  const accessToken = resolvedToken;
  const connectedEmail = resolvedEmail;
  const isConnected = Boolean(accessToken);

  const [folder, setFolder] = React.useState<{ id: string; name: string; webViewLink?: string } | null>(null);
  const [files, setFiles] = React.useState<DriveFile[]>([]);
  const [quota, setQuota] = React.useState<DriveQuota | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [uploadQueue, setUploadQueue] = React.useState<string[]>([]);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const refresh = React.useCallback(
    async (searchTerm: string = '') => {
      if (!accessToken) return;
      setIsLoading(true);
      setError(null);
      try {
        const targetFolder = await ensureDriveFolder(accessToken, APP_DRIVE_FOLDER);
        setFolder(targetFolder);
        const [storedFiles, storage] = await Promise.all([
          listDriveFiles(accessToken, targetFolder.id, searchTerm),
          getDriveQuota(accessToken).catch(() => null),
        ]);
        setFiles(storedFiles);
        if (storage) setQuota(storage);
      } catch (e: unknown) {
        setError((e instanceof Error ? e.message : String(e)) || 'Could not reach Google Drive.');
      } finally {
        setIsLoading(false);
      }
    },
    [accessToken]
  );

  React.useEffect(() => {
    if (isConnected) void refresh();
  }, [isConnected, refresh]);

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const selected = Array.from(fileList);
    setUploadQueue(selected.map((file) => file.name));
    let uploaded = 0;
    try {
      let targetFolderId = folder?.id;
      if (!targetFolderId) {
        const targetFolder = await ensureDriveFolder(accessToken, APP_DRIVE_FOLDER);
        setFolder(targetFolder);
        targetFolderId = targetFolder.id;
      }
      for (const file of selected) {
        await uploadFileToDrive(accessToken, {
          file,
          fileName: file.name,
          folderId: targetFolderId,
        });
        uploaded += 1;
      }
      toast({
        title: 'Stored in Google Drive',
        description: `${uploaded} file(s) saved to “${APP_DRIVE_FOLDER}” using ${connectedEmail || 'your Google account'}.`,
      });
      await refresh(search);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Drive upload failed', description: (e instanceof Error ? e.message : String(e)) || 'Could not upload to Google Drive.' });
    } finally {
      setUploadQueue([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (file: DriveFile) => {
    if (!window.confirm(`Delete “${file.name}” from Google Drive?`)) return;
    setDeletingId(file.id);
    try {
      await deleteDriveFile(accessToken, file.id);
      setFiles((prev) => prev.filter((item) => item.id !== file.id));
      toast({ title: 'File deleted', description: `${file.name} was removed from Drive.` });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Delete failed', description: (e instanceof Error ? e.message : String(e)) || 'Could not delete the Drive file.' });
    } finally {
      setDeletingId(null);
    }
  };

  const handleDisconnect = async () => {
    await disconnectGmail();
    setFolder(null);
    setFiles([]);
    setQuota(null);
    toast({ title: 'Google account disconnected', description: 'Drive storage is no longer linked to this ledger.' });
  };

  const usedBytes = Number(quota?.usage || 0);
  const limitBytes = Number(quota?.limit || 0);
  const usedPercent = limitBytes > 0 ? Math.min(100, Math.round((usedBytes / limitBytes) * 100)) : 0;

  return (
    <div className="space-y-6">
      <AuthorizeGmailDialog open={authOpen} onOpenChange={setAuthOpen} />

      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-2xl bg-gradient-to-br from-emerald-400 via-teal-600 to-emerald-800 p-3 text-white shadow">
              <HardDrive className="h-6 w-6" />
            </div>
            <div>
              <CardTitle className="text-base font-black uppercase tracking-wide">Google Drive Storage</CardTitle>
              <CardDescription className="text-[11px] font-medium">
                PDFs, data exports and communication attachments are stored in your own Google Drive — using the same
                Gmail account already connected for receipts, dispatch and the holiday calendar.
              </CardDescription>
            </div>
          </div>
          {isConnected ? (
            <Badge className="bg-emerald-600 text-white text-[10px] font-black uppercase gap-1 self-start sm:self-auto">
              <CheckCircle2 className="h-3 w-3" /> Connected · {connectedEmail}
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[10px] font-black uppercase self-start sm:self-auto">
              Not connected
            </Badge>
          )}
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {!isConnected ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-3 dark:bg-slate-900/40">
              <Mail className="mx-auto h-8 w-8 text-slate-400" />
              <p className="text-sm font-bold text-slate-800">Connect your institutional Gmail account</p>
              <p className="mx-auto max-w-xl text-[11px] font-medium text-slate-600">
                One consent links Gmail (receipts, letters, notices), Google Calendar (holiday sync) and Google Drive
                (file storage). Nothing is uploaded until you connect.
              </p>
              <Button onClick={() => setAuthOpen(true)} className="font-black uppercase text-[11px]">
                <ShieldCheck className="mr-2 h-4 w-4" /> Connect Google Account
              </Button>
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:bg-slate-900">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Storage used</p>
                  <p className="mt-1 text-lg font-black text-slate-800 dark:text-slate-100">
                    {formatDriveSize(usedBytes)}
                    <span className="ml-1 text-[10px] font-bold text-slate-400">/ {formatDriveSize(limitBytes)}</span>
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${usedPercent}%` }} />
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:bg-slate-900">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Stored in app folder</p>
                  <p className="mt-1 text-lg font-black text-slate-800 dark:text-slate-100">{files.length} file(s)</p>
                  <button
                    type="button"
                    onClick={() => folder?.webViewLink && window.open(folder.webViewLink, '_blank', 'noopener')}
                    disabled={!folder?.webViewLink}
                    className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:underline disabled:opacity-40"
                  >
                    <FolderOpen className="h-3 w-3" /> {APP_DRIVE_FOLDER}
                  </button>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:bg-slate-900">
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Account</p>
                  <p className="mt-1 truncate text-[11px] font-bold text-slate-800 dark:text-slate-100">{connectedEmail || '—'}</p>
                  <Button
                    variant="link"
                    onClick={handleDisconnect}
                    className="mt-1 h-auto p-0 text-[10px] font-bold text-rose-600 hover:text-rose-700"
                  >
                    Disconnect Google
                  </Button>
                </div>
              </div>

              <div
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  void handleUpload(event.dataTransfer?.files || null);
                }}
                className="rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/50 p-5 text-center dark:bg-emerald-950/20"
              >
                <CloudUpload className="mx-auto h-7 w-7 text-emerald-600" />
                <p className="mt-2 text-xs font-black uppercase tracking-wide text-slate-800 dark:text-slate-100">
                  Drop PDFs or data files here
                </p>
                <p className="mt-1 text-[10px] font-medium text-slate-500">
                  Uploads land in the “{APP_DRIVE_FOLDER}” folder of your own Drive — nothing is sent to a third party.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={ACCEPTED_TYPES}
                  className="hidden"
                  onChange={(event) => void handleUpload(event.target.files)}
                />
                <Button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadQueue.length > 0}
                  className="mt-3 bg-emerald-600 font-black uppercase text-[10px] hover:bg-emerald-700"
                >
                  {uploadQueue.length > 0 ? (
                    <>
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> Uploading {uploadQueue.length} file(s)
                    </>
                  ) : (
                    <>
                      <CloudUpload className="mr-2 h-3.5 w-3.5" /> Select files
                    </>
                  )}
                </Button>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative w-full sm:max-w-xs">
                  <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void refresh(search);
                    }}
                    placeholder="Search stored files…"
                    className="h-9 pl-8 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void refresh(search)}
                    disabled={isLoading}
                    className="text-[10px] font-black uppercase"
                  >
                    {isLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="mr-1.5 h-3.5 w-3.5" />}
                    Refresh
                  </Button>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p className="text-[11px] font-semibold">{error}</p>
                </div>
              )}

              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-[9px] font-black uppercase tracking-widest text-slate-500 dark:bg-slate-900">
                    <tr>
                      <th className="px-3 py-2">File</th>
                      <th className="px-3 py-2">Size</th>
                      <th className="px-3 py-2">Modified</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoading && files.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-8 text-center text-[11px] font-semibold text-slate-500">
                          <Loader2 className="mx-auto mb-2 h-4 w-4 animate-spin" /> Loading Drive files…
                        </td>
                      </tr>
                    )}
                    {!isLoading && files.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-3 py-8 text-center text-[11px] font-semibold text-slate-500">
                          No files stored yet. Upload a PDF or data export to start using Drive as the institutional archive.
                        </td>
                      </tr>
                    )}
                    {files.map((file) => (
                      <tr key={file.id} className="border-t border-slate-100 text-xs">
                        <td className="px-3 py-2 font-bold text-slate-700 dark:text-slate-200">
                          <div className="flex items-center gap-2">
                            {fileIcon(file.mimeType || '')}
                            <span className="truncate">{file.name}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-slate-500">{formatDriveSize(file.size)}</td>
                        <td className="px-3 py-2 text-slate-500">
                          {file.modifiedTime ? new Date(file.modifiedTime).toLocaleString() : '—'}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-slate-500 hover:text-emerald-700"
                              title="Open in Google Drive"
                              onClick={() => file.webViewLink && window.open(file.webViewLink, '_blank', 'noopener')}
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-slate-500 hover:text-rose-600"
                              title="Delete from Drive"
                              disabled={deletingId === file.id}
                              onClick={() => void handleDelete(file)}
                            >
                              {deletingId === file.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
