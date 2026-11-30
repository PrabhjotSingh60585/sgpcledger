'use client';

import * as React from 'react';
import * as XLSX from 'xlsx';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useToast } from '@/hooks/use-toast';
import {
  FileDown,
  Eye,
  FolderOpen,
  ExternalLink,
  Trash2,
  Upload,
  Download,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  FileCode2,
  Package,
  Copy,
  Check,
  X,
  Printer,
  RefreshCw,
  Save,
  Pencil,
  ExternalLink as OpenExternalIcon,
} from 'lucide-react';

export interface InAppDownloadItem {
  id: string;
  filename: string;
  url?: string;
  savePath?: string;
  mimeType?: string;
  receivedBytes: number;
  totalBytes: number;
  percent: number;
  state: 'progressing' | 'completed' | 'interrupted' | 'cancelled' | 'local';
  createdAt: string;
  blobUrl?: string;
  fileObj?: File;
}

interface PreviewState {
  itemId: string;
  filename: string;
  kind: 'pdf' | 'image' | 'spreadsheet' | 'text' | 'binary';
  blobUrl?: string;
  textContent?: string;
  sheets?: Array<{ name: string; rows: string[][] }>;
  activeSheetIdx?: number;
  sizeBytes?: number;
  error?: string;
  activeCell?: { row: number; col: number };
}

const MAX_LOCAL_HISTORY = 30;
const HISTORY_KEY = 'sgpc_in_app_downloads_v1';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function spreadsheetColumnName(index: number): string {
  let value = index + 1;
  let label = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    label = String.fromCharCode(65 + remainder) + label;
    value = Math.floor((value - 1) / 26);
  }
  return label;
}

function detectFileKind(filename: string, mimeType = ''): PreviewState['kind'] {
  const lower = filename.toLowerCase();
  const mime = mimeType.toLowerCase();
  if (lower.endsWith('.pdf') || mime.includes('pdf')) return 'pdf';
  if (/\.(png|jpe?g|gif|webp|bmp|svg|ico)$/.test(lower) || mime.startsWith('image/')) return 'image';
  if (/\.(xlsx|xls|csv|tsv|ods)$/.test(lower) || mime.includes('spreadsheet') || mime.includes('csv')) return 'spreadsheet';
  if (/\.(txt|log|json|md|xml|html?|sql|dat|js|ts|css)$/.test(lower) || mime.startsWith('text/') || mime.includes('json')) {
    return 'text';
  }
  return 'binary';
}

function getKindIcon(kind: PreviewState['kind']) {
  switch (kind) {
    case 'pdf':
      return <FileText className="h-4 w-4 text-rose-600" />;
    case 'image':
      return <ImageIcon className="h-4 w-4 text-sky-600" />;
    case 'spreadsheet':
      return <FileSpreadsheet className="h-4 w-4 text-emerald-600" />;
    case 'text':
      return <FileCode2 className="h-4 w-4 text-indigo-600" />;
    default:
      return <Package className="h-4 w-4 text-amber-600" />;
  }
}

export function InAppDownloaderPreviewDialog() {
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<InAppDownloadItem[]>([]);
  const [customUrl, setCustomUrl] = React.useState('');
  const [isFetchingUrl, setIsFetchingUrl] = React.useState(false);
  const [preview, setPreview] = React.useState<PreviewState | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = React.useState(false);
  const [copiedText, setCopiedText] = React.useState(false);
  const [spreadsheetEditMode, setSpreadsheetEditMode] = React.useState(false);
  const [spreadsheetDirty, setSpreadsheetDirty] = React.useState(false);
  const workbookRef = React.useRef<{ itemId: string; workbook: XLSX.WorkBook } | null>(null);
  const localFileInputRef = React.useRef<HTMLInputElement>(null);
  const blobUrlsRef = React.useRef<string[]>([]);

  // Restore history metadata
  React.useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setItems(parsed.slice(0, MAX_LOCAL_HISTORY));
        }
      }
    } catch (_) {}

    return () => {
      blobUrlsRef.current.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch (_) {}
      });
    };
  }, []);

  const persistHistory = React.useCallback((next: InAppDownloadItem[]) => {
    try {
      const serializable = next.slice(0, MAX_LOCAL_HISTORY).map(({ blobUrl: _b, fileObj: _f, ...rest }) => rest);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(serializable));
    } catch (_) {}
  }, []);

  const upsertItem = React.useCallback(
    (incoming: InAppDownloadItem) => {
      setItems((prev) => {
        const idx = prev.findIndex((i) => i.id === incoming.id);
        const next = idx >= 0
          ? prev.map((item, i) => (i === idx ? { ...item, ...incoming } : item))
          : [incoming, ...prev].slice(0, MAX_LOCAL_HISTORY);
        persistHistory(next);
        return next;
      });
    },
    [persistHistory]
  );

  // Build preview from bytes/ArrayBuffer or File
  const buildPreviewFromBuffer = React.useCallback(
    async (item: InAppDownloadItem, buffer: ArrayBuffer, mimeHint = '') => {
      const kind = detectFileKind(item.filename, mimeHint || item.mimeType);
      const mime =
        mimeHint ||
        item.mimeType ||
        (kind === 'pdf'
          ? 'application/pdf'
          : kind === 'image'
          ? 'image/*'
          : kind === 'text'
          ? 'text/plain'
          : 'application/octet-stream');

      if (kind === 'pdf' || kind === 'image') {
        const blob = new Blob([buffer], { type: mime });
        const blobUrl = URL.createObjectURL(blob);
        blobUrlsRef.current.push(blobUrl);
        setPreview({
          itemId: item.id,
          filename: item.filename,
          kind,
          blobUrl,
          sizeBytes: buffer.byteLength,
        });
        return;
      }

      if (kind === 'spreadsheet') {
        try {
          const wb = XLSX.read(buffer, { type: 'array' });
          workbookRef.current = { itemId: item.id, workbook: wb };
          const sheets = wb.SheetNames.map((name) => {
            const ws = wb.Sheets[name];
            const rows = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' }) as string[][];
            return {
              name,
              rows: rows.slice(0, 500).map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : [String(r ?? '')])),
            };
          });
          setPreview({
            itemId: item.id,
            filename: item.filename,
            kind: 'spreadsheet',
            sheets,
            activeSheetIdx: 0,
            activeCell: { row: 0, col: 0 },
            sizeBytes: buffer.byteLength,
          });
          return;
        } catch (err: any) {
          setPreview({
            itemId: item.id,
            filename: item.filename,
            kind: 'spreadsheet',
            error: err?.message || 'Could not parse spreadsheet.',
            sizeBytes: buffer.byteLength,
          });
          return;
        }
      }

      if (kind === 'text') {
        const rawText = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
        let formatted = rawText;
        if (item.filename.toLowerCase().endsWith('.json')) {
          try {
            formatted = JSON.stringify(JSON.parse(rawText), null, 2);
          } catch (_) {}
        }
        setPreview({
          itemId: item.id,
          filename: item.filename,
          kind: 'text',
          textContent: formatted.slice(0, 250000),
          sizeBytes: buffer.byteLength,
        });
        return;
      }

      setPreview({
        itemId: item.id,
        filename: item.filename,
        kind: 'binary',
        sizeBytes: buffer.byteLength,
      });
    },
    []
  );

  const handlePreviewItem = React.useCallback(
    async (item: InAppDownloadItem) => {
      if (spreadsheetDirty && !window.confirm('Discard the unsaved spreadsheet edits? The original file is unchanged.')) return;
      setSpreadsheetDirty(false);
      setSpreadsheetEditMode(false);
      setIsLoadingPreview(true);
      try {
        // 1. Direct in-memory File object
        if (item.fileObj) {
          const buf = await item.fileObj.arrayBuffer();
          await buildPreviewFromBuffer(item, buf, item.fileObj.type);
          return;
        }

        // 2. Existing blob URL
        if (item.blobUrl) {
          const res = await fetch(item.blobUrl);
          const buf = await res.arrayBuffer();
          await buildPreviewFromBuffer(item, buf, item.mimeType);
          return;
        }

        // 3. Desktop IPC local file read
        const electronAPI = typeof window !== 'undefined' ? (window as any).electronAPI : null;
        if (item.savePath && electronAPI?.readFileForPreview) {
          const res = await electronAPI.readFileForPreview(item.savePath);
          if (!res?.success) {
            setPreview({
              itemId: item.id,
              filename: item.filename,
              kind: 'binary',
              sizeBytes: item.totalBytes || item.receivedBytes,
              error: res?.error || 'Preview unavailable on disk.',
            });
            return;
          }
          const binaryStr = atob(res.base64);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) bytes[i] = binaryStr.charCodeAt(i);
          await buildPreviewFromBuffer(item, bytes.buffer, item.mimeType);
          return;
        }

        // 4. Remote HTTP/HTTPS URL fetch
        if (item.url && /^https?:|^blob:|^data:/i.test(item.url)) {
          const res = await fetch(item.url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const buf = await res.arrayBuffer();
          await buildPreviewFromBuffer(item, buf, res.headers.get('content-type') || item.mimeType || '');
          return;
        }

        setPreview({
          itemId: item.id,
          filename: item.filename,
          kind: 'binary',
          sizeBytes: item.totalBytes || item.receivedBytes,
          error: 'Select the file from disk or re-download to preview.',
        });
      } catch (err: any) {
        setPreview({
          itemId: item.id,
          filename: item.filename,
          kind: detectFileKind(item.filename, item.mimeType),
          error: err?.message || 'Failed to preview file.',
          sizeBytes: item.totalBytes || item.receivedBytes,
        });
      } finally {
        setIsLoadingPreview(false);
      }
    },
    [buildPreviewFromBuffer, spreadsheetDirty]
  );

  // Listen to Electron download progress + global window open/preview events
  React.useEffect(() => {
    const electronAPI = typeof window !== 'undefined' ? (window as any).electronAPI : null;
    const unsubProgress = electronAPI?.onDownloadProgress
      ? electronAPI.onDownloadProgress((p: any) => {
          upsertItem({
            id: String(p.id),
            filename: String(p.filename || 'file'),
            url: p.url,
            savePath: p.savePath,
            mimeType: p.mimeType,
            receivedBytes: Number(p.receivedBytes) || 0,
            totalBytes: Number(p.totalBytes) || 0,
            percent: Number(p.percent) || 0,
            state: p.state || 'progressing',
            createdAt: new Date().toISOString(),
          });
        })
      : undefined;

    const onOpenDownloader = (ev: Event) => {
      const detail = (ev as CustomEvent<any>).detail;
      setOpen(true);
      if (detail && detail.filename) {
        const newItem: InAppDownloadItem = {
          id: detail.id || `evt_${Date.now()}`,
          filename: String(detail.filename),
          url: detail.url,
          savePath: detail.savePath,
          mimeType: detail.mimeType,
          receivedBytes: Number(detail.size) || 0,
          totalBytes: Number(detail.size) || 0,
          percent: 100,
          state: 'completed',
          createdAt: new Date().toISOString(),
          blobUrl: detail.blobUrl,
          fileObj: detail.fileObj,
        };
        upsertItem(newItem);
        void handlePreviewItem(newItem);
      }
    };

    window.addEventListener('sgpc:open-downloader-preview', onOpenDownloader);
    return () => {
      if (unsubProgress) unsubProgress();
      window.removeEventListener('sgpc:open-downloader-preview', onOpenDownloader);
    };
  }, [upsertItem, handlePreviewItem]);

  // Download URL directly inside app
  const handleStartUrlDownload = async () => {
    const url = customUrl.trim();
    if (!url) return;
    setIsFetchingUrl(true);

    try {
      const electronAPI = typeof window !== 'undefined' ? (window as any).electronAPI : null;
      if (electronAPI?.downloadUrl) {
        await electronAPI.downloadUrl(url);
        toast({ title: 'Download Started', description: 'Tracking download progress inside SGPC Downloader.' });
        setCustomUrl('');
        return;
      }

      // Browser fetch with streaming progress
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status} while downloading`);
      const contentType = response.headers.get('content-type') || 'application/octet-stream';
      const total = Number(response.headers.get('content-length') || 0);
      const rawName = decodeURIComponent(url.split('?')[0].split('/').pop() || 'downloaded-file');
      const id = `web_${Date.now()}`;

      const reader = response.body?.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            upsertItem({
              id,
              filename: rawName,
              url,
              mimeType: contentType,
              receivedBytes: received,
              totalBytes: total || received,
              percent: total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 50,
              state: 'progressing',
              createdAt: new Date().toISOString(),
            });
          }
        }
      }

      const merged = new Blob(chunks as BlobPart[], { type: contentType });
      const blobUrl = URL.createObjectURL(merged);
      blobUrlsRef.current.push(blobUrl);

      const doneItem: InAppDownloadItem = {
        id,
        filename: rawName,
        url,
        mimeType: contentType,
        receivedBytes: merged.size,
        totalBytes: merged.size,
        percent: 100,
        state: 'completed',
        createdAt: new Date().toISOString(),
        blobUrl,
      };
      upsertItem(doneItem);
      setCustomUrl('');
      await handlePreviewItem(doneItem);
      toast({ title: 'Downloaded & Ready', description: `${rawName} (${formatBytes(merged.size)})` });
    } catch (err: any) {
      toast({
        title: 'Download Failed',
        description: err?.message || 'Could not download the requested URL.',
        variant: 'destructive',
      });
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleOpenLocalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const localPath = (window as any).electronAPI?.getPathForFile?.(file);
    const blobUrl = URL.createObjectURL(file);
    blobUrlsRef.current.push(blobUrl);
    const localItem: InAppDownloadItem = {
      id: `local_${Date.now()}`,
      filename: file.name,
      savePath: typeof localPath === 'string' ? localPath : undefined,
      mimeType: file.type,
      receivedBytes: file.size,
      totalBytes: file.size,
      percent: 100,
      state: 'local',
      createdAt: new Date().toISOString(),
      blobUrl,
      fileObj: file,
    };
    upsertItem(localItem);
    await handlePreviewItem(localItem);
    e.target.value = '';
  };

  const handleTriggerBrowserSave = (item: InAppDownloadItem) => {
    const href = item.blobUrl || item.url;
    if (!href) return;
    const a = document.createElement('a');
    a.href = href;
    a.download = item.filename;
    a.click();
  };

  const getActiveSpreadsheetSheet = () => {
    if (!preview?.sheets) return null;
    const index = preview.activeSheetIdx || 0;
    return { sheet: preview.sheets[index], index };
  };

  const updateSpreadsheetCell = (row: number, col: number, value: string) => {
    const active = getActiveSpreadsheetSheet();
    if (!active || !preview) return;
    const nextRows = active.sheet.rows.map((cells) => [...cells]);
    while (nextRows.length <= row) nextRows.push([]);
    nextRows[row][col] = value;
    const nextSheets = preview.sheets!.map((sheet, index) => index === active.index ? { ...sheet, rows: nextRows } : sheet);
    setPreview({ ...preview, sheets: nextSheets, activeCell: { row, col } });
    const holder = workbookRef.current;
    if (holder?.itemId === preview.itemId) {
      const worksheet = holder.workbook.Sheets[active.sheet.name];
      const address = XLSX.utils.encode_cell({ r: row, c: col });
      if (!worksheet[address]) worksheet[address] = { t: 's', v: value };
      else {
        worksheet[address].v = value;
        worksheet[address].t = value === '' ? 'z' : 's';
        delete worksheet[address].f;
      }
      const range = worksheet['!ref'] ? XLSX.utils.decode_range(worksheet['!ref']) : { s: { r: row, c: col }, e: { r: row, c: col } };
      range.e.r = Math.max(range.e.r, row);
      range.e.c = Math.max(range.e.c, col);
      worksheet['!ref'] = XLSX.utils.encode_range(range);
    }
    setSpreadsheetDirty(true);
  };

  const saveSpreadsheetCopy = () => {
    if (!preview || workbookRef.current?.itemId !== preview.itemId) return;
    try {
      const output = XLSX.write(workbookRef.current.workbook, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([output], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const base = preview.filename.replace(/\.(xlsx|xls|csv|tsv|ods)$/i, '');
      anchor.download = `${base}-edited.xlsx`;
      anchor.click();
      URL.revokeObjectURL(url);
      setSpreadsheetDirty(false);
      toast({ title: 'Edited copy downloaded', description: 'The source file is unchanged. Review the exported copy before replacing or reimporting any institutional data.' });
    } catch (error: any) {
      toast({ title: 'Could not export spreadsheet', description: error?.message || 'Spreadsheet export failed.', variant: 'destructive' });
    }
  };

  const openSpreadsheetInExcel = async () => {
    const item = items.find((entry) => entry.id === preview?.itemId);
    const api = typeof window !== 'undefined' ? (window as any).electronAPI : null;
    if (item?.savePath && api?.openExternal) {
      const result = await api.openExternal(item.savePath);
      if (result?.success) return;
      toast({ title: 'Could not open file', description: result?.error || 'The file could not be opened by the operating system.', variant: 'destructive' });
      return;
    }
    toast({ title: 'Local Excel file required', description: 'This file is not saved to a local desktop path. Download it first, then open the downloaded copy in Excel.' });
  };

  const closePreview = () => {
    if (spreadsheetDirty && !window.confirm('Discard the unsaved spreadsheet edits? The original file is unchanged.')) return;
    setSpreadsheetDirty(false);
    setSpreadsheetEditMode(false);
    setPreview(null);
  };

  const handleClearHistory = () => {
    setItems([]);
    setPreview(null);
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch (_) {}
  };

  const electronAPI = typeof window !== 'undefined' ? (window as any).electronAPI : null;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => {
      if (!nextOpen && spreadsheetDirty && !window.confirm('Discard the unsaved spreadsheet edits? The original file is unchanged.')) return;
      if (!nextOpen) { setSpreadsheetDirty(false); setSpreadsheetEditMode(false); }
      setOpen(nextOpen);
    }}>
      <DialogContent className="max-w-6xl w-[96vw] h-[88vh] p-0 overflow-hidden flex flex-col rounded-3xl border border-slate-200 bg-white">
        <DialogHeader className="px-6 py-4 bg-slate-900 text-white shrink-0 border-b border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <FileDown className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-black text-white">
                  In-App File Downloader &amp; Universal Previewer
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-300">
                  Download files with live progress and preview PDFs, images, Excel/CSV sheets, logs, JSON, and documents inside SGPC Ledger.
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={localFileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.svg,.xlsx,.xls,.csv,.tsv,.txt,.log,.json,.md,.xml,.html,.dat"
                onChange={handleOpenLocalFile}
                className="hidden"
              />
              <Button
                type="button"
                size="sm"
                onClick={() => localFileInputRef.current?.click()}
                className="h-8 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold gap-1.5 rounded-xl"
              >
                <Upload className="h-3.5 w-3.5" />
                Open Local File to Preview
              </Button>
            </div>
          </div>

          {/* URL Downloader Input */}
          <div className="flex gap-2 pt-3">
            <Input
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleStartUrlDownload()}
              placeholder="Paste file URL to download & preview (e.g. /assets/SGPC_Ledger_Enterprise_User_Manual.pdf or https://...)"
              className="h-9 bg-slate-950 border-slate-700 text-xs text-white placeholder:text-slate-400 font-mono"
            />
            <Button
              type="button"
              size="sm"
              disabled={isFetchingUrl || !customUrl.trim()}
              onClick={handleStartUrlDownload}
              className="h-9 px-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black gap-1.5 rounded-xl shrink-0"
            >
              {isFetchingUrl ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              Download
            </Button>
          </div>
        </DialogHeader>

        {/* Split Layout: Left Downloads List | Right Live Multi-File Preview */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[360px_1fr]">
          {/* Left Queue/History */}
          <div className="border-r border-slate-200 bg-slate-50/70 flex flex-col min-h-0">
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-slate-700">
                Files &amp; Downloads ({items.length})
              </span>
              {items.length > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={handleClearHistory} className="h-7 text-[11px] text-rose-600 px-2">
                  <Trash2 className="h-3 w-3 mr-1" /> Clear
                </Button>
              )}
            </div>
            <ScrollArea className="flex-1">
              <div className="p-3 space-y-2">
                {items.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 space-y-1">
                    <FileDown className="h-7 w-7 text-slate-300 mx-auto" />
                    <p className="font-bold text-slate-700">No downloads yet</p>
                    <p>Download any report/file or click &ldquo;Open Local File to Preview&rdquo; above.</p>
                  </div>
                ) : (
                  items.map((item) => {
                    const kind = detectFileKind(item.filename, item.mimeType);
                    const selected = preview?.itemId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`p-3 rounded-2xl border transition-all space-y-2 ${
                          selected ? 'bg-white border-indigo-400 shadow-sm ring-1 ring-indigo-300' : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {getKindIcon(kind)}
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate" title={item.filename}>
                                {item.filename}
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono">
                                {formatBytes(item.totalBytes || item.receivedBytes)} · {item.state}
                              </p>
                            </div>
                          </div>
                          <Badge variant="outline" className="text-[9px] uppercase font-bold shrink-0">
                            {kind}
                          </Badge>
                        </div>

                        {item.state === 'progressing' && (
                          <div className="space-y-1">
                            <Progress value={item.percent} className="h-1.5" />
                            <div className="text-[10px] text-slate-500 font-mono text-right">{item.percent}%</div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handlePreviewItem(item)}
                            className="h-7 px-2.5 text-[11px] font-bold gap-1"
                          >
                            <Eye className="h-3 w-3" /> Preview
                          </Button>
                          {(item.blobUrl || item.url) && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => handleTriggerBrowserSave(item)}
                              className="h-7 px-2 text-[11px] font-semibold"
                              title="Save copy"
                            >
                              <Download className="h-3 w-3" />
                            </Button>
                          )}
                          {item.savePath && electronAPI?.showInFolder && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => electronAPI.showInFolder(item.savePath)}
                              className="h-7 px-2 text-[11px]"
                              title="Show in Folder"
                            >
                              <FolderOpen className="h-3 w-3" />
                            </Button>
                          )}
                          {item.savePath && electronAPI?.openExternal && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => electronAPI.openExternal(item.savePath)}
                              className="h-7 px-2 text-[11px]"
                              title="Open with OS app"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </ScrollArea>
          </div>

          {/* Right Multi-File Preview Pane */}
          <div className="flex flex-col min-h-0 bg-white">
            {preview ? (
              <>
                <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50">
                  <div className="flex items-center gap-2 min-w-0">
                    {getKindIcon(preview.kind)}
                    <span className="text-sm font-black text-slate-900 truncate">{preview.filename}</span>
                    {preview.sizeBytes !== undefined && (
                      <Badge variant="secondary" className="text-[10px] font-mono">
                        {formatBytes(preview.sizeBytes)}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {preview.kind === 'text' && preview.textContent && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          navigator.clipboard.writeText(preview.textContent || '');
                          setCopiedText(true);
                          setTimeout(() => setCopiedText(false), 1500);
                        }}
                        className="h-7 text-xs font-bold gap-1"
                      >
                        {copiedText ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                        {copiedText ? 'Copied' : 'Copy Text'}
                      </Button>
                    )}
                    {preview.kind === 'pdf' && preview.blobUrl && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => window.open(preview.blobUrl, '_blank')}
                        className="h-7 text-xs font-bold gap-1"
                      >
                        <Printer className="h-3 w-3" /> Print / Popout
                      </Button>
                    )}
                    {preview.kind === 'spreadsheet' && preview.sheets && (
                      <>
                        <Button type="button" size="sm" variant={spreadsheetEditMode ? 'default' : 'outline'} onClick={() => setSpreadsheetEditMode((value) => !value)} className="h-7 text-xs font-bold gap-1">
                          <Pencil className="h-3 w-3" />{spreadsheetEditMode ? 'Done Editing' : 'Edit in App'}
                        </Button>
                        {spreadsheetDirty && <Button type="button" size="sm" variant="outline" onClick={saveSpreadsheetCopy} className="h-7 text-xs font-bold gap-1"><Save className="h-3 w-3" />Save Copy</Button>}
                        {items.find((item) => item.id === preview.itemId)?.savePath && <Button type="button" size="sm" variant="outline" onClick={openSpreadsheetInExcel} className="h-7 text-xs font-bold gap-1"><OpenExternalIcon className="h-3 w-3" />Open with desktop app</Button>}
                      </>
                    )}
                    <Button type="button" size="sm" variant="ghost" onClick={closePreview} className="h-7 w-7 p-0">
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-auto p-4 bg-slate-100/50">
                  {isLoadingPreview ? (
                    <div className="h-full flex items-center justify-center text-xs text-slate-500 gap-2">
                      <RefreshCw className="h-4 w-4 animate-spin" /> Loading preview...
                    </div>
                  ) : preview.error ? (
                    <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
                      {preview.error}
                    </div>
                  ) : preview.kind === 'pdf' && preview.blobUrl ? (
                    <iframe src={preview.blobUrl} title={preview.filename} className="w-full h-full min-h-[480px] rounded-xl border border-slate-200 bg-white" />
                  ) : preview.kind === 'image' && preview.blobUrl ? (
                    <div className="h-full flex items-center justify-center p-4">
                      <img src={preview.blobUrl} alt={preview.filename} className="max-w-full max-h-full object-contain rounded-xl shadow-md border border-slate-200 bg-white" />
                    </div>
                  ) : preview.kind === 'spreadsheet' && preview.sheets ? (
                    <div className="space-y-3">
                      {spreadsheetEditMode && <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900"><span>Edits export to a separate XLSX copy. The original is preserved; advanced Excel features and formulas should be reviewed in Excel before use.</span><span className="shrink-0 font-mono">{String.fromCharCode(65 + ((preview.activeCell?.col || 0) % 26))}{(preview.activeCell?.row || 0) + 1}</span></div>}
                      {spreadsheetEditMode && <div className="flex items-center gap-2 rounded-lg border bg-white px-2 py-1.5 text-xs"><span className="min-w-12 rounded border bg-slate-50 px-2 py-1 text-center font-mono">{spreadsheetColumnName(preview.activeCell?.col || 0)}{(preview.activeCell?.row || 0) + 1}</span><span className="font-bold text-slate-400">fx</span><span className="truncate font-mono text-slate-700">{(() => { const sheet = preview.sheets?.[preview.activeSheetIdx || 0]; const activeCell = preview.activeCell || { row: 0, col: 0 }; const cell = sheet ? workbookRef.current?.workbook.Sheets[sheet.name]?.[XLSX.utils.encode_cell({ r: activeCell.row, c: activeCell.col })] : null; return cell?.f ? `=${cell.f}` : sheet?.rows[activeCell.row]?.[activeCell.col] || ''; })()}</span></div>}
                      {preview.sheets.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                          {preview.sheets.map((s, idx) => (
                            <Button
                              key={s.name}
                              type="button"
                              size="sm"
                              variant={preview.activeSheetIdx === idx ? 'default' : 'outline'}
                              onClick={() => setPreview((p) => (p ? { ...p, activeSheetIdx: idx, activeCell: { row: 0, col: 0 } } : p))}
                              className="h-7 text-xs font-bold"
                            >
                              {s.name}
                            </Button>
                          ))}
                        </div>
                      )}
                      <div className="overflow-auto max-h-[60vh] rounded-xl border border-slate-200 bg-white">
                        <table className="w-full text-xs border-collapse">
                          <tbody>
                            {(preview.sheets[preview.activeSheetIdx || 0]?.rows || []).map((row, rIdx) => (
                              <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-100 font-bold sticky top-0' : 'border-t border-slate-100 hover:bg-slate-50'}>
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx} className="px-2.5 py-1.5 border-r border-slate-100 whitespace-nowrap">
                                    {spreadsheetEditMode ? (
                                      <input
                                        aria-label={`${preview.sheets?.[preview.activeSheetIdx || 0]?.name} row ${rIdx + 1} column ${cIdx + 1}`}
                                        className="w-32 min-w-20 bg-transparent outline-none focus:bg-blue-50 focus:ring-1 focus:ring-blue-400 rounded px-1"
                                        value={cell}
                                        onFocus={() => setPreview((p) => p ? { ...p, activeCell: { row: rIdx, col: cIdx } } : p)}
                                        onChange={(event) => updateSpreadsheetCell(rIdx, cIdx, event.target.value)}
                                        onKeyDown={(event) => {
                                          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); saveSpreadsheetCopy(); }
                                          if (event.key === 'F2') { event.preventDefault(); event.currentTarget.focus(); }
                                        }}
                                      />
                                    ) : cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : preview.kind === 'text' ? (
                    <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 font-mono text-xs overflow-auto h-full whitespace-pre-wrap break-words">
                      {preview.textContent}
                    </pre>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-2 text-slate-600">
                      <Package className="h-10 w-10 text-amber-500" />
                      <p className="text-sm font-black text-slate-900">{preview.filename}</p>
                      <p className="text-xs">Binary / executable / archive file ({formatBytes(preview.sizeBytes || 0)}). Use Open or Show in Folder on the left.</p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 text-slate-500 space-y-2">
                <Eye className="h-10 w-10 text-slate-300" />
                <p className="text-sm font-black text-slate-700">In-App File Previewer</p>
                <p className="text-xs max-w-md">
                  Select any downloaded file on the left, paste a URL above, or open a local PDF, image, Excel/CSV spreadsheet, or text/JSON log to preview it right here inside the app.
                </p>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
