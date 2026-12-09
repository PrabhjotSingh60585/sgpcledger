'use client';

import { GoogleAiProposal } from './google-ai-proposal';
import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { usePathname } from 'next/navigation';
import dynamic from 'next/dynamic';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowUpRight, Check, ChevronLeft, ChevronRight, Copy, File as FileIcon, FileText, FolderOpen,
  LoaderCircle, Minus, Printer, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { useLanguage } from '@/context/language-context';
import { useUser } from '@/firebase/provider';
import { getActiveOfflineSession } from '@/lib/offline-auth';
import {
  DOCUMENT_WORKSPACE_CLOSE_EVENT, DOCUMENT_WORKSPACE_OPEN_EVENT, dispatchDocumentCommand,
  publishDocumentWorkspaceState, recordDocumentWorkspaceAudit,
  type DocumentWorkspaceCommandName, type DocumentWorkspaceLaunchDetail,
} from '@/lib/desktop-document-workspace';
import { decryptWorkbook, encryptWorkbook } from '@/lib/encrypted-workbook';
import type { ReportTemplatePatch } from '@/lib/report-designer/template-store';
import {
  drawPreviewPdfPage, getPreviewKind, preparePdfPrint, readPreviewDocument,
  type PreviewDocument, type PreviewKind,
} from './file-preview-document';
import './file-preview.css';

const PdfDesignerWorkspace = dynamic(() => import('./pdf-designer-workspace').then((module) => module.PdfDesignerWorkspace), { ssr: false });
const ExcelDocumentWorkspace = dynamic(() => import('./excel-document-workspace').then((module) => module.ExcelDocumentWorkspace), { ssr: false });

type CompletedDownload = { filename: string; savePath: string; mimeType?: string; size?: number };
type NativeResult = { success: boolean; error?: string; failureReason?: string };
type PreviewBridge = {
  onDownloadCompleted?: (listener: (file: CompletedDownload) => void) => () => void;
  onDesktopCommand?: (listener: (command: { type: string }) => void) => () => void;
  readFileForPreview?: (path: string) => Promise<NativeResult & { base64?: string; tooLarge?: boolean; size?: number }>;
  showInFolder?: (path: string) => Promise<NativeResult>;
  printDocument?: (options: { direct: boolean; silent: boolean }) => Promise<NativeResult>;
  openWorkbookInExcel?: (options: { fileName: string; bytes: Uint8Array }) => Promise<NativeResult & { canceled?: boolean }>;
  openGoogleSpreadsheet?: (id: string) => Promise<NativeResult>;
};
type PreviewFile = {
  name: string;
  size: number;
  kind: PreviewKind;
  savePath?: string;
} & (
  | { status: 'loading' }
  | { status: 'error'; tooLarge?: boolean }
  | { status: 'ready'; content: PreviewDocument }
);

const PREVIEW_OPEN = 'data-sgpc-file-preview-open';
const OPEN_EVENT = 'sgpc:open-file-preview';
const LOCK_EVENT = 'sgpc:desktop-locked';
const PRINT_EVENT = 'sgpc:print-file-preview';
const TOOL_BUTTON = 'h-8 gap-1.5 border-slate-700 bg-transparent px-2.5 text-slate-100 hover:bg-slate-800 hover:text-white focus-visible:ring-sky-300';
const ICON_BUTTON = 'h-8 w-8 p-0 text-slate-200 hover:bg-slate-800 hover:text-white focus-visible:ring-sky-300';
const ZOOM_LEVELS = [50, 75, 100, 125, 150, 200];

function getBridge() {
  return (window as Window & { electronAPI?: PreviewBridge }).electronAPI;
}

function isLocalFile(source: File | CompletedDownload): source is File {
  return source instanceof File;
}

function isDesktopLocked() {
  return document.documentElement.dataset.sgpcDesktopLocked === '1';
}

function formatSize(size: number, language: string) {
  const unit = size >= 1024 ** 2 ? 'MB' : size >= 1024 ? 'KB' : 'B';
  const value = size / (unit === 'MB' ? 1024 ** 2 : unit === 'KB' ? 1024 : 1);
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: unit === 'B' ? 0 : 1 }).format(value)} ${unit}`;
}

function PreviewMessage({ icon: Icon, title, description, loading = false }: {
  icon: typeof FileIcon;
  title: string;
  description?: string;
  loading?: boolean;
}) {
  return (
    <div role="status" className="grid min-h-full place-items-center p-6 text-center">
      <div className="max-w-sm space-y-2">
        <Icon aria-hidden="true" className={`mx-auto mb-4 h-8 w-8 text-slate-500 ${loading ? 'motion-safe:animate-spin' : ''}`} />
        <p className="text-base font-semibold text-slate-900">{title}</p>
        {description && <p className="text-sm leading-relaxed text-slate-600">{description}</p>}
      </div>
    </div>
  );
}

function PdfPage({ pdf, pageNumber, zoom, loadingLabel, errorLabel, onReady }: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  zoom: number | null;
  loadingLabel: string;
  errorLabel: string;
  onReady: () => void;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = React.useState<'loading' | 'ready' | 'error'>('loading');

  React.useEffect(() => {
    const job = new AbortController();
    const canvas = canvasRef.current;
    if (!canvas) return;
    setStatus('loading');
    void (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        job.signal.throwIfAborted();
        const scale = ((zoom ?? 100) / 100) * (96 / 72);
        canvas.style.width = `${page.getViewport({ scale }).width}px`;
        await drawPreviewPdfPage(page, canvas, scale * Math.max(1.5, window.devicePixelRatio), job.signal);
        if (!job.signal.aborted) setStatus('ready');
      } catch {
        if (!job.signal.aborted) setStatus('error');
      }
    })();
    return () => job.abort();
  }, [pdf, pageNumber, zoom]);

  React.useLayoutEffect(() => {
    if (status === 'ready') onReady();
  }, [status, onReady]);

  return (
    <>
      {status !== 'ready' && <PreviewMessage icon={status === 'loading' ? LoaderCircle : FileText} title={status === 'loading' ? loadingLabel : errorLabel} loading={status === 'loading'} />}
      <canvas
        ref={canvasRef}
        hidden={status !== 'ready'}
        role="img"
        aria-label={`${pageNumber} / ${pdf.numPages}`}
        className={`${status === 'ready' ? 'block' : 'hidden'} mx-auto h-auto bg-white shadow-sm ring-1 ring-slate-900/10 ${zoom === null ? 'max-w-full' : 'max-w-none'}`}
      />
    </>
  );
}

export function InAppDownloaderPreviewDialog() {
  const { language } = useLanguage();
  const { user } = useUser();
  const pathname = usePathname();
  const [mode, setMode] = React.useState<'closed' | 'open' | 'minimized'>('closed');
  const [file, setFile] = React.useState<PreviewFile | null>(null);
  const [workspace, setWorkspace] = React.useState<DocumentWorkspaceLaunchDetail | null>(null);
  const [printLayout, setPrintLayout] = React.useState<Extract<DocumentWorkspaceLaunchDetail, { kind: 'pdf' }> | null>(null);
  const [revision, advanceRevision] = React.useReducer((value) => value + 1, 0);
  const [dirty, setDirty] = React.useState(false);
  const [layoutDirty, setLayoutDirty] = React.useState(false);
  const [help, setHelp] = React.useState(false);
  const [passphraseRequest, setPassphraseRequest] = React.useState<'save' | 'open' | null>(null);
  const [passphrase, setPassphrase] = React.useState('');
  const [encryptedError, setEncryptedError] = React.useState('');
  const passwordResolver = React.useRef<((password: string | null) => void) | null>(null);
  const activeWorkspace = printLayout || workspace;
  const [page, setPage] = React.useState(1);
  const [sheetIndex, setSheetIndex] = React.useState(0);
  const [zoom, setZoom] = React.useState<number | null>(null);
  const [printing, setPrinting] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [actionError, setActionError] = React.useState<'print' | 'copy' | 'location' | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  const restoreRef = React.useRef<HTMLButtonElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const paperRef = React.useRef<HTMLDivElement>(null);
  const opener = React.useRef<HTMLElement | null>(null);
  const minimizing = React.useRef(false);
  const readJob = React.useRef<AbortController | null>(null);
  const printJob = React.useRef<AbortController | null>(null);
  const pendingDownload = React.useRef<CompletedDownload | null>(null);
  const copyTimer = React.useRef<number | undefined>(undefined);
  const wasInDashboard = React.useRef(false);
  const scrollPosition = React.useRef({ left: 0, top: 0 });
  const restorePdfScrollPending = React.useRef(false);
  const open = mode === 'open';
  const content = file?.status === 'ready' ? file.content : null;
  const sheet = content?.kind === 'spreadsheet' ? content.sheets[sheetIndex] : undefined;
  const isVisual = content?.kind === 'pdf' || content?.kind === 'image';
  const printable = isVisual || Boolean(sheet?.rows.length) || (content?.kind === 'text' && content.text.length > 0);
  const bridge = typeof window === 'undefined' ? undefined : getBridge();
  const t = (english: string, punjabi: string) => language === 'pa' ? punjabi : english;
  const shortcut = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform) ? '⌘P' : 'Ctrl+P';

  const showViewer = React.useCallback(() => {
    if (isDesktopLocked()) return;
    if (!document.documentElement.hasAttribute(PREVIEW_OPEN) && document.activeElement instanceof HTMLElement && document.activeElement !== restoreRef.current) {
      opener.current = document.activeElement;
    }
    setMode('open');
  }, []);

  const discardPreview = React.useCallback(() => {
    minimizing.current = false;
    restorePdfScrollPending.current = false;
    pendingDownload.current = null;
    printJob.current?.abort();
    readJob.current?.abort();
    readJob.current = null;
    window.clearTimeout(copyTimer.current);
    setPrinting(false);
    setCopied(false);
    setFile(null);
    setWorkspace(null);
    setPrintLayout(null);
    setDirty(false);
    setLayoutDirty(false);
    setHelp(false);
    passwordResolver.current?.(null);
    passwordResolver.current = null;
    setPassphraseRequest(null);
    setPassphrase('');
    setEncryptedError('');
    setActionError(null);
    scrollPosition.current = { left: 0, top: 0 };
    setMode('closed');
  }, []);

  const confirmDiscard = React.useCallback(() => (
    (!dirty && !layoutDirty) || window.confirm('Discard unsaved document changes?')
  ), [dirty, layoutDirty]);

  const loadWorkspace = React.useCallback((detail: DocumentWorkspaceLaunchDetail) => {
    setWorkspace(detail);
    advanceRevision();
    setFile(null);
    setPrintLayout(null);
    setDirty(false);
    setLayoutDirty(false);
    setEncryptedError('');
    showViewer();
  }, [showViewer]);

  const requestPassphrase = React.useCallback((purpose: 'save' | 'open') => new Promise<string | null>((resolve) => {
    passwordResolver.current?.(null);
    passwordResolver.current = resolve;
    setPassphrase('');
    setPassphraseRequest(purpose);
  }), []);

  const openFile = React.useCallback(async (source: File | CompletedDownload) => {
    if (isDesktopLocked() || !confirmDiscard()) return;
    const local = isLocalFile(source);
    const mimeType = (local ? source.type : source.mimeType ?? '').toLowerCase();
    const name = local ? source.name : source.filename || 'File';
    const kind = getPreviewKind(name, mimeType);
    setEncryptedError('');
    if (local && name.toLowerCase().endsWith('.sgpc-workbook')) {
      showViewer();
      const owner = user?.uid || getActiveOfflineSession()?.uid;
      if (!owner) {
        setEncryptedError('Sign in to recover a saved workbook.');
        return;
      }
      let password = await requestPassphrase('open');
      while (password && !isDesktopLocked()) {
        try {
          const recovered = await decryptWorkbook(source, password, owner);
          if (isDesktopLocked()) return;
          loadWorkspace({ kind: 'excel', payload: { title: recovered.filename, fileName: recovered.filename, xlsxBytes: recovered.bytes } });
          return;
        } catch (error) {
          setEncryptedError(error instanceof Error ? error.message : 'Could not open encrypted workbook.');
          password = await requestPassphrase('open');
        }
      }
      return;
    }
    setWorkspace(null);
    setPrintLayout(null);
    setDirty(false);
    setLayoutDirty(false);
    let metadata = { name, kind, size: source.size ?? 0, savePath: local ? undefined : source.savePath };
    readJob.current?.abort();
    const job = new AbortController();
    readJob.current = job;
    window.clearTimeout(copyTimer.current);
    setCopied(false);
    setActionError(null);
    setPage(1);
    setSheetIndex(0);
    setZoom(null);
    scrollPosition.current = { left: 0, top: 0 };
    restorePdfScrollPending.current = false;
    scrollRef.current?.scrollTo(scrollPosition.current);
    setFile({ ...metadata, status: 'loading' });
    showViewer();

    try {
      if (kind === 'unsupported') {
        setFile({ ...metadata, status: 'ready', content: { kind } });
        return;
      }
      let bytes: ArrayBuffer;
      if (local) {
        bytes = await source.arrayBuffer();
      } else {
        // This branch receives save paths exclusively from the preload completion subscription.
        const result = source.savePath ? await getBridge()?.readFileForPreview?.(source.savePath) : undefined;
        job.signal.throwIfAborted();
        if (!result?.success || typeof result.base64 !== 'string') {
          setFile({ ...metadata, size: result?.size ?? metadata.size, status: 'error', tooLarge: result?.tooLarge });
          return;
        }
        bytes = Uint8Array.from(atob(result.base64), (character) => character.charCodeAt(0)).buffer;
      }
      metadata = { ...metadata, size: bytes.byteLength };
      job.signal.throwIfAborted();
      if (kind === 'pdf' || kind === 'spreadsheet') {
        if (bytes.byteLength > 20 * 1024 * 1024) {
          setFile({ ...metadata, status: 'error', tooLarge: true });
          return;
        }
        loadWorkspace(kind === 'pdf'
          ? { kind: 'pdf', payload: { title: name, fileName: name, pdfBytes: new Uint8Array(bytes) } }
          : { kind: 'excel', payload: { title: name, fileName: name, xlsxBytes: new Uint8Array(bytes) } });
        return;
      }
      const document = await readPreviewDocument(kind, name, mimeType, bytes, job.signal);
      if (!job.signal.aborted) setFile({ ...metadata, status: 'ready', content: document });
    } catch {
      if (!job.signal.aborted) setFile({ ...metadata, status: 'error' });
    }
  }, [confirmDiscard, loadWorkspace, requestPassphrase, showViewer, user?.uid]);

  React.useEffect(() => {
    const onLaunch = (event: Event) => {
      if (isDesktopLocked()) return;
      const detail = (event as CustomEvent<DocumentWorkspaceLaunchDetail>).detail;
      if (!detail) return;
      if (workspace?.kind === 'excel' && detail.kind === 'pdf' && detail.payload.fromWorkbook) {
        setPrintLayout(detail);
        setLayoutDirty(false);
      } else if (confirmDiscard()) {
        readJob.current?.abort();
        loadWorkspace(detail);
      }
    };
    const onClose = () => { if (confirmDiscard()) discardPreview(); };
    window.addEventListener(DOCUMENT_WORKSPACE_OPEN_EVENT, onLaunch);
    window.addEventListener(DOCUMENT_WORKSPACE_CLOSE_EVENT, onClose);
    return () => {
      window.removeEventListener(DOCUMENT_WORKSPACE_OPEN_EVENT, onLaunch);
      window.removeEventListener(DOCUMENT_WORKSPACE_CLOSE_EVENT, onClose);
    };
  }, [confirmDiscard, discardPreview, loadWorkspace, workspace?.kind]);

  React.useEffect(() => {
    publishDocumentWorkspaceState({
      open: open && Boolean(activeWorkspace),
      mode: activeWorkspace?.kind || null,
      title: activeWorkspace?.payload.title || '',
      reportId: activeWorkspace?.payload.reportId,
      isDirty: dirty || layoutDirty,
    });
  }, [activeWorkspace, dirty, layoutDirty, open]);

  React.useEffect(() => {
    const unsubscribe = getBridge()?.onDownloadCompleted?.((download) => {
      if (isDesktopLocked()) return;
      if (workspace) return;
      if (printJob.current) {
        if (!printJob.current.signal.aborted) pendingDownload.current = download;
        return;
      }
      void openFile(download);
    });
    const unsubscribeCommand = getBridge()?.onDesktopCommand?.((command) => {
      if (command?.type === 'lock-app') discardPreview();
    });
    window.addEventListener(OPEN_EVENT, showViewer);
    window.addEventListener(LOCK_EVENT, discardPreview);
    return () => {
      unsubscribe?.();
      unsubscribeCommand?.();
      window.removeEventListener(OPEN_EVENT, showViewer);
      window.removeEventListener(LOCK_EVENT, discardPreview);
    };
  }, [discardPreview, openFile, showViewer, workspace]);

  React.useEffect(() => () => {
    readJob.current?.abort();
    printJob.current?.abort();
    window.clearTimeout(copyTimer.current);
  }, []);

  const lastUser = React.useRef(user?.uid);
  React.useEffect(() => {
    if (lastUser.current && lastUser.current !== user?.uid) discardPreview();
    lastUser.current = user?.uid;
  }, [discardPreview, user?.uid]);

  React.useLayoutEffect(() => {
    if (!pathname) return;
    const inDashboard = pathname === '/dashboard' || pathname.startsWith('/dashboard/');
    if (wasInDashboard.current && !inDashboard) discardPreview();
    wasInDashboard.current = inDashboard;
  }, [discardPreview, pathname]);

  React.useLayoutEffect(() => {
    if (!open) return;
    document.documentElement.setAttribute(PREVIEW_OPEN, '1');
    return () => document.documentElement.removeAttribute(PREVIEW_OPEN);
  }, [open]);

  const setScrollElement = React.useCallback((element: HTMLDivElement | null) => {
    scrollRef.current = element;
    element?.scrollTo(scrollPosition.current);
  }, []);

  const restorePdfScroll = React.useCallback(() => {
    if (!restorePdfScrollPending.current || !scrollRef.current) return;
    scrollRef.current.scrollTo(scrollPosition.current);
    restorePdfScrollPending.current = false;
  }, []);

  const closeViewer = () => {
    if (!printJob.current && confirmDiscard()) discardPreview();
  };

  const minimizeViewer = () => {
    if (printJob.current || dirty || layoutDirty || passphraseRequest) return;
    minimizing.current = true;
    if (scrollRef.current) {
      scrollPosition.current = { left: scrollRef.current.scrollLeft, top: scrollRef.current.scrollTop };
    }
    restorePdfScrollPending.current = content?.kind === 'pdf';
    setMode('minimized');
  };

  const printPreview = React.useCallback(async (direct: boolean) => {
    if (!open || !printable || !content || printJob.current || isDesktopLocked()) return;
    const job = new AbortController();
    printJob.current = job;
    setPrinting(true);
    setActionError(null);
    const printRoot = document.createElement('div');
    printRoot.className = 'sgpc-file-preview-print';
    printRoot.setAttribute('aria-hidden', 'true');
    document.body.append(printRoot);

    const dispose = () => {
      if (content.kind === 'pdf') {
        printRoot.querySelectorAll('img').forEach((image) => URL.revokeObjectURL(image.src));
      }
      printRoot.remove();
    };
    job.signal.addEventListener('abort', dispose, { once: true });

    try {
      if (content.kind === 'pdf') {
        await preparePdfPrint(content.pdf, job.signal, printRoot);
      } else {
        if (!paperRef.current) throw new Error('Preview unavailable');
        printRoot.append(paperRef.current.cloneNode(true));
        await Promise.all(Array.from(printRoot.querySelectorAll('img'), (image) => image.decode()));
      }
      job.signal.throwIfAborted();
      const nativePrint = getBridge()?.printDocument;
      document.documentElement.setAttribute('data-sgpc-file-preview-printing', '1');
      if (nativePrint) {
        const result = await nativePrint({ direct, silent: direct });
        if (!result.success && !/cancel/i.test(result.failureReason ?? result.error ?? '')) throw new Error('Print failed');
      } else {
        await new Promise<void>((resolve) => {
          window.addEventListener('afterprint', () => resolve(), { once: true, signal: job.signal });
          job.signal.addEventListener('abort', () => resolve(), { once: true });
          window.print();
        });
      }
    } catch {
      if (!job.signal.aborted) setActionError('print');
    } finally {
      dispose();
      document.documentElement.removeAttribute('data-sgpc-file-preview-printing');
      printJob.current = null;
      if (!job.signal.aborted) {
        setPrinting(false);
        const download = pendingDownload.current;
        pendingDownload.current = null;
        if (download) void openFile(download);
      }
    }
  }, [content, open, openFile, printable]);

  React.useEffect(() => {
    if (!open) return;
    const onPrint = (event: Event) => {
      const direct = (event as CustomEvent<{ direct?: boolean }>).detail?.direct === true;
      if (activeWorkspace) dispatchDocumentCommand('print', { direct });
      else void printPreview(direct);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (activeWorkspace && !event.altKey && !passphraseRequest) {
        const key = event.key.toLowerCase();
        const modifier = event.ctrlKey || event.metaKey;
        const inInput = event.target instanceof HTMLElement && Boolean(event.target.closest('input, textarea, [contenteditable=true]'));
        const commands: Partial<Record<string, DocumentWorkspaceCommandName>> = {
          p: 'print', s: event.shiftKey ? 'save-as' : 'save', z: event.shiftKey ? 'redo' : 'undo', y: 'redo', f: 'find',
        };
        const command = modifier
          ? inInput && ['z', 'y'].includes(key) ? undefined : commands[key]
          : key === 'f2' ? 'edit' : key === 'f9' ? 'recalculate' : undefined;
        if (key === 'f1' || command) {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (!event.repeat) {
            if (key === 'f1') setHelp((value) => !value);
            else if (command) dispatchDocumentCommand(command, { direct: key === 'p' && event.shiftKey });
          }
        }
        return;
      }
      if (activeWorkspace) return;
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'p') return;
      if (event.shiftKey && !getBridge()?.printDocument) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) void printPreview(event.shiftKey);
    };
    window.addEventListener(PRINT_EVENT, onPrint);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener(PRINT_EVENT, onPrint);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [activeWorkspace, open, passphraseRequest, printPreview]);

  const reportId = activeWorkspace?.payload.reportId;
  const branchId = activeWorkspace?.payload.branchId;
  const [templatePermission, setTemplatePermission] = React.useState('');
  const permissionKey = activeWorkspace?.kind === 'pdf' && user && reportId && branchId
    ? JSON.stringify([user.uid, branchId, reportId]) : '';

  React.useEffect(() => {
    if (!permissionKey || !user || !reportId || !branchId) return;
    const controller = new AbortController();
    void user.getIdToken().then(async (token) => {
      const query = new URLSearchParams({ branchId, reportId });
      const response = await fetch(`/api/documents/report-layout?${query}`, {
        headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
      });
      if (response.ok && !controller.signal.aborted) setTemplatePermission(permissionKey);
    }).catch(() => {});
    return () => controller.abort();
  }, [branchId, permissionKey, reportId, user]);

  const saveTemplate = async (patch: ReportTemplatePatch, institutional: boolean) => {
    const token = await user?.getIdToken();
    const response = await fetch('/api/documents/report-layout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token || ''}` },
      body: JSON.stringify({ branchId, reportId, patch, institutional }),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new Error(result?.error || 'Could not save report layout.');
    }
  };

  const auditAction = async (action: Parameters<typeof recordDocumentWorkspaceAudit>[0]['action']) => {
    if (!activeWorkspace || !branchId) return;
    await recordDocumentWorkspaceAudit({
      action, title: activeWorkspace.payload.title, branchId, reportId, idToken: await user?.getIdToken(),
    });
  };

  const finishPassphrase = (value: string | null) => {
    const resolve = passwordResolver.current;
    passwordResolver.current = null;
    setPassphraseRequest(null);
    setPassphrase('');
    resolve?.(value);
  };

  const saveLocal = async (bytes: Uint8Array<ArrayBuffer>, fileName: string) => {
    const owner = user?.uid || getActiveOfflineSession()?.uid;
    if (!owner) throw new Error('Sign in to save an encrypted workbook.');
    const password = await requestPassphrase('save');
    if (!password || isDesktopLocked()) throw new Error('Encrypted save was cancelled.');
    const blob = await encryptWorkbook(bytes, password, owner, fileName);
    if (isDesktopLocked()) throw new Error('Unlock Ledger to save the workbook.');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName.replace(/\.[^.]+$/, '') + '.sgpc-workbook';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const openExternal = async (bytes: Uint8Array<ArrayBuffer>, fileName: string) => {
    const launch = getBridge()?.openWorkbookInExcel;
    if (!launch) throw new Error('Opening Microsoft Excel requires the Windows desktop app.');
    const result = await launch({ bytes, fileName });
    if (!result.success) throw new Error(result.error || (result.canceled ? 'Excel launch was cancelled.' : 'Could not open Microsoft Excel.'));
  };

  const openGoogleDocs = () => {
    const entered = window.prompt('Enter the link or ID of an existing Google document. Ledger will open that original document for editing.');
    if (!entered?.trim()) return;
    const documentId = entered.match(/\/document\/d\/([\w-]+)/)?.[1] || entered.trim();
    if (!/^[\w-]{10,160}$/.test(documentId)) {
      window.alert('Enter a valid link or ID for an existing Google document.');
      return;
    }
    window.open(`https://docs.google.com/document/d/${encodeURIComponent(documentId)}/edit`, '_blank', 'noopener,noreferrer');
  };

  const openGoogleSheets = async (bytes: Uint8Array<ArrayBuffer>, fileName: string) => {
    if (!user || !branchId) throw new Error('An institutional sign-in is required for Google Sheets.');
    const entered = window.prompt('Enter the link or ID of the existing Google spreadsheet to update. Ledger will keep its current spreadsheet ID.');
    if (!entered?.trim()) return;
    const spreadsheetId = entered.match(/\/spreadsheets\/d\/([\w-]+)/)?.[1] || entered.trim();
    if (!/^[\w-]{10,160}$/.test(spreadsheetId)) throw new Error('Enter a valid link or ID for an existing Google spreadsheet.');
    const token = await user.getIdToken();
    const baseline = await fetch(`/api/documents/google-sheets?id=${encodeURIComponent(spreadsheetId)}&branchId=${encodeURIComponent(branchId)}`, {
      method: 'HEAD', headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
    });
    if (!baseline.ok) {
      const result = await baseline.json().catch(() => null);
      throw new Error(result?.error || 'Could not open the selected existing Google spreadsheet.');
    }
    const expectedVersion = baseline.headers.get('X-Google-Drive-Version');
    const targetName = decodeURIComponent(baseline.headers.get('X-Google-File-Name') || 'existing spreadsheet');
    if (!window.confirm(`Update values and formulas in “${targetName}”? Its spreadsheet ID and formatting will be kept. Check that you selected the correct existing file.`)) return;
    if (!expectedVersion) throw new Error('Could not verify the selected spreadsheet revision. Reload and try again.');
    const body = new FormData();
    body.set('branchId', branchId);
    body.set('spreadsheetId', spreadsheetId);
    body.set('expectedVersion', expectedVersion);
    body.set('workbook', new Blob([bytes]), fileName);
    const response = await fetch('/api/documents/google-sheets', {
      method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.spreadsheetId !== spreadsheetId) {
      throw new Error(result?.error || 'Google Sheets is unavailable. Continue editing this workbook in Ledger.');
    }
    const openSpreadsheet = getBridge()?.openGoogleSpreadsheet;
    if (openSpreadsheet) await openSpreadsheet(spreadsheetId);
    else window.open(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`, '_blank', 'noopener,noreferrer');
  };

  const copyText = async () => {
    if (content?.kind !== 'text') return;
    const job = readJob.current;
    try {
      await navigator.clipboard.writeText(content.text);
      if (job?.signal.aborted) return;
      setActionError(null);
      setCopied(true);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      if (!job?.signal.aborted) setActionError('copy');
    }
  };

  const showInFolder = async () => {
    const path = file?.savePath;
    if (!path || printJob.current) return;
    const job = readJob.current;
    try {
      const result = await getBridge()?.showInFolder?.(path);
      if (!job?.signal.aborted) setActionError(result?.success ? null : 'location');
    } catch {
      if (!job?.signal.aborted) setActionError('location');
    }
  };

  const fileType = file && {
    pdf: 'PDF', image: t('Image', 'ਤਸਵੀਰ'), spreadsheet: t('Spreadsheet', 'ਸਪ੍ਰੈਡਸ਼ੀਟ'),
    text: t('Text', 'ਟੈਕਸਟ'), unsupported: t('File', 'ਫ਼ਾਈਲ'),
  }[file.kind];
  const title = t('File Preview', 'ਫ਼ਾਈਲ ਝਲਕ');
  const loadingLabel = t('Loading preview…', 'ਝਲਕ ਲੋਡ ਹੋ ਰਹੀ ਹੈ…');
  const errorLabel = t('This file could not be previewed.', 'ਇਸ ਫ਼ਾਈਲ ਦੀ ਝਲਕ ਨਹੀਂ ਦਿਖਾਈ ਜਾ ਸਕੀ।');
  const emptyLabel = t('The file is empty.', 'ਫ਼ਾਈਲ ਖਾਲੀ ਹੈ।');
  const openLabel = t('Open file', 'ਫ਼ਾਈਲ ਖੋਲ੍ਹੋ');
  const printLabel = t('Print', 'ਪ੍ਰਿੰਟ ਕਰੋ');
  const directPrintLabel = t('Print directly', 'ਸਿੱਧਾ ਪ੍ਰਿੰਟ ਕਰੋ');
  const minimizeLabel = t('Minimize preview', 'ਝਲਕ ਛੋਟੀ ਕਰੋ');
  const closeLabel = t('Close preview', 'ਝਲਕ ਬੰਦ ਕਰੋ');

  return (
    <Dialog open={open} onOpenChange={(next) => next ? showViewer() : closeViewer()}>
      {mode === 'minimized' && (
        <Button
          ref={restoreRef} type="button" onClick={showViewer}
          className="fixed bottom-4 right-4 z-50 h-auto max-w-[calc(100%-2rem)] justify-start gap-2.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-white shadow-lg hover:bg-slate-800 print:hidden"
          aria-label={t('Restore file preview', 'ਫ਼ਾਈਲ ਝਲਕ ਮੁੜ ਖੋਲ੍ਹੋ')}
        >
          <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-sky-300" />
          <span className="min-w-0 text-left">
            <span className="block text-xs font-semibold">{t('Restore preview', 'ਝਲਕ ਮੁੜ ਖੋਲ੍ਹੋ')}</span>
            {(activeWorkspace || file) && <span className="block max-w-56 truncate text-xs text-slate-300">{activeWorkspace?.payload.title || file?.name}</span>}
          </span>
          <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-300" />
        </Button>
      )}

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[100] bg-slate-950" />
        <DialogPrimitive.Content
          lang={language}
          className="sgpc-file-preview-dialog fixed inset-0 z-[101] flex h-dvh w-full flex-col bg-slate-100 font-body text-slate-900 outline-none"
          onEscapeKeyDown={(event) => {
            if (printJob.current || passphraseRequest) event.preventDefault();
            if (passphraseRequest) finishPassphrase(null);
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            titleRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (!isDesktopLocked()) (minimizing.current ? restoreRef.current : opener.current)?.focus();
          }}
        >
          <header className="shrink-0 border-b border-slate-700 bg-slate-950 text-slate-100">
            <div className="flex items-center gap-3 px-4 py-3 sm:px-6">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-700 bg-slate-900 text-sky-300">
                <FileText className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle ref={titleRef} tabIndex={-1} className="text-base font-semibold tracking-normal outline-none">{activeWorkspace?.payload.title || title}</DialogTitle>
                <DialogDescription className="sr-only">{t('View and print a local file or a completed download.', 'ਸਥਾਨਕ ਫ਼ਾਈਲ ਜਾਂ ਡਾਊਨਲੋਡ ਹੋਈ ਫ਼ਾਈਲ ਵੇਖੋ ਅਤੇ ਪ੍ਰਿੰਟ ਕਰੋ।')}</DialogDescription>
                {file && <p className="mt-1 truncate text-xs text-slate-300" title={file.name}>{file.name}</p>}
              </div>
              {file && <span className="hidden shrink-0 text-xs tabular-nums text-slate-300 sm:inline">{fileType} · {formatSize(file.size, language)}</span>}
              <div className="flex shrink-0 items-center gap-1 border-l border-slate-700 pl-2">
                <Button type="button" variant="ghost" size="icon" className={ICON_BUTTON} aria-label={minimizeLabel} title={minimizeLabel} onClick={minimizeViewer} disabled={printing || dirty || layoutDirty || Boolean(passphraseRequest)}>
                  <Minus aria-hidden="true" className="h-4 w-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon" className={ICON_BUTTON} aria-label={closeLabel} title={closeLabel} onClick={closeViewer} disabled={printing}>
                  <X aria-hidden="true" className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-800 px-4 py-2 sm:px-6">
              <input ref={inputRef} type="file" hidden onChange={(event) => {
                const chosen = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (chosen && !printJob.current) void openFile(chosen);
              }} />
              <Button type="button" size="sm" variant="outline" className={TOOL_BUTTON} onClick={() => inputRef.current?.click()} disabled={printing}>
                <FolderOpen aria-hidden="true" className="h-4 w-4" />{openLabel}
              </Button>
              {activeWorkspace && (
                <>
                  {printLayout && <Button variant="outline" className={TOOL_BUTTON} onClick={() => {
                    if (layoutDirty && !window.confirm('Discard this print layout?')) return;
                    setPrintLayout(null);
                    setLayoutDirty(false);
                  }}>Back to Excel</Button>}
                  {activeWorkspace.kind === 'excel' && <Button variant="outline" className={TOOL_BUTTON} onClick={() => dispatchDocumentCommand('edit')}>Edit cell</Button>}
                  <Button variant="outline" className={TOOL_BUTTON} onClick={() => dispatchDocumentCommand('save')} aria-keyshortcuts="Control+S Meta+S">Save</Button>
                  {user && branchId && <GoogleAiProposal key={branchId} branchId={branchId}/>}
                  <Button variant="outline" className={TOOL_BUTTON} onClick={openGoogleDocs}><ArrowUpRight aria-hidden="true" className="h-4 w-4" />Open existing Google Doc</Button>
                  <Button variant="outline" className={TOOL_BUTTON} onClick={() => dispatchDocumentCommand(activeWorkspace.kind === 'excel' ? 'print' : 'toggle-designer')}>PDF Layout</Button>
                  <Button variant="outline" className={TOOL_BUTTON} onClick={() => setHelp((value) => !value)} aria-keyshortcuts="F1" aria-expanded={help}>F1 Help</Button>
                </>
              )}
              <Button type="button" size="sm" className="h-8 gap-1.5 bg-sky-200 px-2.5 text-slate-950 hover:bg-sky-100 focus-visible:ring-sky-300"
                onClick={() => activeWorkspace ? dispatchDocumentCommand('print') : void printPreview(false)}
                disabled={(!activeWorkspace && !printable) || printing} aria-keyshortcuts="Control+P Meta+P" title={`${printLabel} (${shortcut})`}>
                {printing ? <LoaderCircle aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" /> : <Printer aria-hidden="true" className="h-4 w-4" />}
                {printing ? t('Preparing print…', 'ਪ੍ਰਿੰਟ ਤਿਆਰ ਹੋ ਰਿਹਾ ਹੈ…') : printLabel}
              </Button>
              {bridge?.printDocument && activeWorkspace?.kind !== 'excel' && (
                <Button
                  type="button" size="sm" variant="outline" className={TOOL_BUTTON}
                  onClick={() => activeWorkspace ? dispatchDocumentCommand('print', { direct: true }) : void printPreview(true)}
                  disabled={(!activeWorkspace && !printable) || printing}
                  aria-keyshortcuts="Control+Shift+P" title={`${directPrintLabel} (Ctrl+Shift+P)`}
                >
                  <Printer aria-hidden="true" className="h-4 w-4" />{directPrintLabel}
                </Button>
              )}
              {content?.kind === 'text' && content.text && (
                <Button type="button" size="sm" variant="outline" className={TOOL_BUTTON} onClick={() => void copyText()} disabled={printing}>
                  {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
                  <span aria-live="polite">{copied ? t('Copied', 'ਕਾਪੀ ਹੋ ਗਿਆ') : t('Copy text', 'ਟੈਕਸਟ ਕਾਪੀ ਕਰੋ')}</span>
                </Button>
              )}
              {file?.savePath && bridge?.showInFolder && (
                <Button type="button" size="sm" variant="outline" className={TOOL_BUTTON} onClick={() => void showInFolder()} disabled={printing}>
                  <FolderOpen aria-hidden="true" className="h-4 w-4" />{t('Show in folder', 'ਫੋਲਡਰ ਵਿੱਚ ਵੇਖੋ')}
                </Button>
              )}

              {(isVisual || content?.kind === 'spreadsheet') && (
                <div className="ml-auto flex max-w-full flex-wrap items-center gap-2">
                  {content?.kind === 'pdf' && (
                    <div className="flex items-center gap-0.5 rounded-md border border-slate-700">
                      <Button type="button" size="icon" variant="ghost" className={ICON_BUTTON} aria-label={t('Previous page', 'ਪਿਛਲਾ ਸਫ਼ਾ')} disabled={page === 1 || printing} onClick={() => { setPage(page - 1); scrollRef.current?.scrollTo({ top: 0 }); }}>
                        <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                      </Button>
                      <span className="whitespace-nowrap px-1 text-xs tabular-nums" aria-live="polite">{page} / {content.pdf.numPages}</span>
                      <Button type="button" size="icon" variant="ghost" className={ICON_BUTTON} aria-label={t('Next page', 'ਅਗਲਾ ਸਫ਼ਾ')} disabled={page >= content.pdf.numPages || printing} onClick={() => { setPage(page + 1); scrollRef.current?.scrollTo({ top: 0 }); }}>
                        <ChevronRight aria-hidden="true" className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  {isVisual && (
                    <select
                      className="h-8 max-w-full rounded-md border border-slate-700 bg-slate-900 px-2 text-xs text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-50"
                      aria-label={t('Zoom', 'ਜ਼ੂਮ')} value={zoom ?? ''} disabled={printing}
                      onChange={(event) => setZoom(event.target.value ? Number(event.target.value) : null)}
                    >
                      <option value="">{content?.kind === 'pdf' ? t('Fit width', 'ਚੌੜਾਈ ਅਨੁਸਾਰ') : t('Fit image', 'ਤਸਵੀਰ ਫਿੱਟ ਕਰੋ')}</option>
                      {ZOOM_LEVELS.map((percent) => <option key={percent} value={percent}>{percent}%</option>)}
                    </select>
                  )}
                  {content?.kind === 'spreadsheet' && content.sheets.length > 1 && (
                    <label className="flex min-w-0 items-center gap-2 text-xs text-slate-300">
                      {t('Sheet', 'ਸ਼ੀਟ')}
                      <select className="h-8 min-w-0 max-w-44 truncate rounded-md border border-slate-700 bg-slate-900 px-2 text-xs text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:opacity-50" value={sheetIndex} disabled={printing} onChange={(event) => { setSheetIndex(Number(event.target.value)); scrollRef.current?.scrollTo({ top: 0, left: 0 }); }}>
                        {content.sheets.map(({ name }, index) => <option key={name} value={index}>{name}</option>)}
                      </select>
                    </label>
                  )}
                </div>
              )}
            </div>
          </header>

          {help && activeWorkspace && (
            <p className="border-b bg-sky-50 px-4 py-2 text-sm text-slate-800">
              Ctrl+P Print · Ctrl+S Save · Ctrl+Shift+S Save as · Ctrl+Z Undo · Ctrl+Y Redo · Ctrl+F Find
              {activeWorkspace.kind === 'excel' && ' · F2 Edit cell · F9 Recalculate'}
            </p>
          )}
          {encryptedError && <p role="alert" className="border-b bg-rose-50 px-4 py-2 text-sm text-rose-900">{encryptedError}</p>}
          {passphraseRequest && (
            <form className="flex flex-wrap items-end gap-2 border-b border-slate-200 bg-white px-4 py-3" onSubmit={(event) => {
              event.preventDefault();
              finishPassphrase(passphrase);
            }}>
              <label className="grid gap-1 text-sm font-medium">
                {passphraseRequest === 'save' ? 'Set a workbook passphrase' : 'Enter the workbook passphrase'}
                <input autoFocus className="h-9 rounded-md border border-slate-400 px-2" type="password" required
                  autoComplete={passphraseRequest === 'save' ? 'new-password' : 'current-password'}
                  minLength={passphraseRequest === 'save' ? 12 : undefined} maxLength={256}
                  value={passphrase} onChange={(event) => setPassphrase(event.target.value)} />
              </label>
              <Button type="submit">{passphraseRequest === 'save' ? 'Save encrypted copy' : 'Unlock workbook'}</Button>
              <Button type="button" variant="outline" onClick={() => finishPassphrase(null)}>Cancel</Button>
            </form>
          )}

          {workspace?.kind === 'excel' && (
            <div key={revision} className={printLayout ? 'hidden' : 'flex min-h-0 flex-1 flex-col overflow-hidden'}>
              <ExcelDocumentWorkspace payload={workspace.payload} active={!printLayout && !passphraseRequest}
                onDirtyChange={setDirty} onAction={auditAction} onSaveLocal={saveLocal}
                onOpenExternal={bridge?.openWorkbookInExcel ? openExternal : undefined}
                onGoogleSheets={user && workspace.payload.branchId ? openGoogleSheets : undefined} />
            </div>
          )}
          {activeWorkspace?.kind === 'pdf' && (
            <div key={`pdf-${revision}`} className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <PdfDesignerWorkspace payload={activeWorkspace.payload} active={!passphraseRequest}
                onDirtyChange={printLayout ? setLayoutDirty : setDirty}
                onAction={auditAction}
                onSaveTemplate={permissionKey && templatePermission === permissionKey ? saveTemplate : undefined} />
            </div>
          )}

          {actionError && (
            <p role="alert" className="border-b border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-900 sm:px-6">
              {actionError === 'print' ? t('Could not print the file.', 'ਫ਼ਾਈਲ ਪ੍ਰਿੰਟ ਨਹੀਂ ਹੋ ਸਕੀ।') : actionError === 'copy' ? t('Could not copy the text.', 'ਟੈਕਸਟ ਕਾਪੀ ਨਹੀਂ ਹੋ ਸਕਿਆ।') : t('Could not open the saved file location.', 'ਸੰਭਾਲੀ ਫ਼ਾਈਲ ਦੀ ਥਾਂ ਨਹੀਂ ਖੋਲ੍ਹੀ ਜਾ ਸਕੀ।')}
            </p>
          )}
          {(sheet?.truncated || (content?.kind === 'text' && content.truncated)) && (
            <p role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950 sm:px-6">
              {sheet?.truncated ? t('Showing up to 500 rows and 100 columns from this sheet.', 'ਇਸ ਸ਼ੀਟ ਦੀਆਂ 500 ਤੱਕ ਕਤਾਰਾਂ ਅਤੇ 100 ਤੱਕ ਕਾਲਮ ਦਿਖਾਏ ਜਾ ਰਹੇ ਹਨ।') : t('Showing the first 250,000 characters.', 'ਪਹਿਲੇ 250,000 ਅੱਖਰ ਦਿਖਾਏ ਜਾ ਰਹੇ ਹਨ।')}
            </p>
          )}

          {!activeWorkspace && <div ref={setScrollElement} className="sgpc-file-preview-scroll min-h-0 flex-1 overflow-auto overscroll-contain" aria-busy={file?.status === 'loading' || printing}>
            {!file && <PreviewMessage icon={FileIcon} title={t('Choose a file to preview', 'ਝਲਕ ਲਈ ਫ਼ਾਈਲ ਚੁਣੋ')} description={t('Open a PDF, image, spreadsheet, or text file.', 'PDF, ਤਸਵੀਰ, ਸਪ੍ਰੈਡਸ਼ੀਟ ਜਾਂ ਟੈਕਸਟ ਫ਼ਾਈਲ ਖੋਲ੍ਹੋ।')} />}
            {file?.status === 'loading' && <PreviewMessage icon={LoaderCircle} title={loadingLabel} loading />}
            {file?.status === 'error' && <PreviewMessage icon={FileText} title={errorLabel} description={file.tooLarge ? t('The download exceeds the in-app preview size limit. Use Show in folder to locate it.', 'ਡਾਊਨਲੋਡ ਝਲਕ ਦੀ ਆਕਾਰ ਸੀਮਾ ਤੋਂ ਵੱਡਾ ਹੈ। ਫ਼ਾਈਲ ਲੱਭਣ ਲਈ ਫੋਲਡਰ ਵਿੱਚ ਵੇਖੋ।') : undefined} />}
            {content?.kind === 'unsupported' && <PreviewMessage icon={FileIcon} title={t('Preview is unavailable for this file type.', 'ਇਸ ਕਿਸਮ ਦੀ ਫ਼ਾਈਲ ਦੀ ਝਲਕ ਉਪਲਬਧ ਨਹੀਂ ਹੈ।')} />}
            {content?.kind === 'pdf' && (
              <div className={`flex min-h-full min-w-full flex-col items-center p-3 sm:p-6 ${zoom === null ? 'w-full' : 'w-max'}`}>
                <PdfPage pdf={content.pdf} pageNumber={page} zoom={zoom} loadingLabel={loadingLabel} errorLabel={errorLabel} onReady={restorePdfScroll} />
              </div>
            )}
            {content?.kind === 'image' && (
              <div ref={paperRef} className={`sgpc-file-preview-image flex min-h-full min-w-full items-center justify-center p-3 sm:p-6 ${zoom === null ? 'w-full' : 'w-max'}`}>
                {/* Local object URLs belong to the preview read job. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={content.url} alt={file?.name} style={zoom === null ? undefined : { width: `${content.width * zoom / 100}px` }} className={`h-auto bg-white shadow-sm ring-1 ring-slate-900/10 ${zoom === null ? 'sgpc-file-preview-image-fit max-w-full' : 'max-w-none'}`} />
              </div>
            )}
            {content?.kind === 'text' && (content.text ? (
              <div ref={paperRef} className="sgpc-file-preview-text mx-auto max-w-5xl p-3 sm:p-6">
                <pre className="min-h-64 whitespace-pre-wrap break-words rounded-sm border border-slate-200 bg-white p-4 font-mono text-sm leading-6 text-slate-900 shadow-sm sm:p-8">{content.text}</pre>
              </div>
            ) : <PreviewMessage icon={FileText} title={emptyLabel} />)}
            {content?.kind === 'spreadsheet' && (sheet?.rows.length ? (
              <div ref={paperRef} className="sgpc-file-preview-sheet min-w-full w-max px-3 py-4 sm:px-6 sm:py-6">
                <table aria-label={sheet.name} className="min-w-full border-collapse border border-slate-300 bg-white text-sm text-slate-900 shadow-sm">
                  <tbody>
                    {sheet.rows.map((row, rowIndex) => (
                      <tr key={rowIndex} className={rowIndex === 0 ? 'bg-slate-200 font-semibold' : 'even:bg-slate-50'}>
                        {row.map((cell, columnIndex) => <td key={columnIndex} className="whitespace-pre border border-slate-200 px-3 py-1.5">{cell}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <PreviewMessage icon={FileText} title={t('This sheet is empty.', 'ਇਹ ਸ਼ੀਟ ਖਾਲੀ ਹੈ।')} />)}
          </div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </Dialog>
  );
}
