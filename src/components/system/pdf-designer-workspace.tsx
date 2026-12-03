'use client';

import * as React from 'react';
import { saveAs } from 'file-saver';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowDown, ArrowUp, Download, FilePlus2, Files, LoaderCircle, PanelRight, Printer,
  Redo2, RotateCw, Scissors, Search, Settings2, Trash2, Undo2, X,
} from 'lucide-react';
import { DOCUMENT_WORKSPACE_COMMAND_EVENT, type DocumentWorkspaceCommandName, type PdfDesignerLaunchPayload } from '@/lib/desktop-document-workspace';
import type { ReportTemplatePatch } from '@/lib/report-designer/template-store';
import type { CustomColumnConfig, PdfCustomSettings } from '@/lib/report-designer/template-types';
import { buildPdfReport } from '@/lib/reporting/pdf-report-builder';
import { applyPdfReportLayout } from '@/lib/reporting/pdf-report-layout';
import {
  applyPdfPageEdits, assemblePdfPages, listPdfPages, parsePdfPageRange, readPdfPageSource,
  type PdfCrop, type PdfPageEdit, type PdfPageLayout, type PdfPageSource,
} from '@/lib/reporting/pdf-page-layout';
import { sanitizeReportFilename } from '@/lib/reporting/report-formatters';
import { drawPreviewPdfPage, readPreviewDocument } from './file-preview-document';
import { labelPdfCopy, type PdfCopyLabel } from './pdf-copy-label';
import { PdfField, pdfInput, PdfNumberField, PdfReportSettings } from './pdf-report-settings';
import { printPdfWorkspacePages } from './pdf-workspace-print';

const tool = 'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded border border-slate-600 px-2 text-xs font-medium text-slate-100 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300 disabled:cursor-not-allowed disabled:opacity-40';
const panelButton = 'inline-flex min-h-8 items-center justify-center gap-1.5 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700 disabled:opacity-40';
const emptyCrop = { top: 0, right: 0, bottom: 0, left: 0 };

interface WorkspaceValue {
  settings: Partial<PdfCustomSettings>;
  hideZeroBalance: boolean;
  output: { printAreaMode: 'all' | 'range'; printPageRange: string };
  changes: ReportTemplatePatch;
  edits: PdfPageEdit[];
}

interface History {
  past: WorkspaceValue[];
  current: WorkspaceValue;
  future: WorkspaceValue[];
}

type HistoryAction =
  | { type: 'change'; update: (value: WorkspaceValue) => WorkspaceValue }
  | { type: 'undo' | 'redo' };

function reduceHistory(history: History, action: HistoryAction): History {
  switch (action.type) {
    case 'change': {
      const current = action.update(history.current);
      return current === history.current ? history : { past: [...history.past.slice(-49), history.current], current, future: [] };
    }
    case 'undo': {
      const prior = history.past.at(-1);
      return prior ? { past: history.past.slice(0, -1), current: prior, future: [history.current, ...history.future] } : history;
    }
    case 'redo': {
      const next = history.future[0];
      return next ? { past: [...history.past, history.current], current: next, future: history.future.slice(1) } : history;
    }
  }
}

function getInitialValue(payload: PdfDesignerLaunchPayload): WorkspaceValue {
  const metadata = payload.payload?.metadata;
  const { printAreaMode, printPageRange, ...original } = {
    ...metadata?.pdfCustomization,
    ...payload.template?.pdf,
    ...(metadata?.signatories && {
      signatories: metadata.signatories.map((entry, index) => ({ ...entry, id: `report-signature-${index}`, showSignatureLine: true })),
    }),
  };
  return {
    settings: {
      ...original,
      orientation: original.orientation ?? payload.payload?.orientation,
      watermarkText: original.watermarkText ?? metadata?.watermarkText,
    },
    hideZeroBalance: payload.template?.hideZeroBalance ?? metadata?.pdfCustomization?.hideZeroBalance ?? false,
    output: { printAreaMode: printAreaMode ?? 'all', printPageRange: printPageRange ?? '' },
    changes: {},
    edits: [],
  };
}

function formattingChanged(a: WorkspaceValue, b: WorkspaceValue) {
  return a.settings !== b.settings || a.output !== b.output || a.hideZeroBalance !== b.hideZeroBalance;
}

function getColumns(payload: PdfDesignerLaunchPayload, settings: Partial<PdfCustomSettings>): CustomColumnConfig[] {
  const originals = payload.payload?.tableData.columns || [];
  const saved = [...settings.columns || []].sort((a, b) => a.order - b.order);
  const matching = saved.filter((field) => originals.some((column) => column.id === field.id));
  const hasMatchingVisible = matching.some((field) => field.visible);
  return [
    ...matching.map((field) => ({ ...field, visible: field.visible || !hasMatchingVisible })),
    ...originals.filter((column) => !matching.some((field) => field.id === column.id)).map((column) => ({
      id: column.id,
      customHeader: column.header,
      visible: !hasMatchingVisible,
      width: Number(column.width) || Math.max(column.type === 'currency' ? 22 : 8, column.header.length),
      align: column.align || (column.type === 'currency' || column.type === 'number' ? 'right' : 'left') as CustomColumnConfig['align'],
      order: 0,
    })),
  ].map((column, order) => ({ ...column, order }));
}

type BaseResult = { source: PdfPageSource; warnings: string[]; settings: WorkspaceValue['settings']; hideZeroBalance: boolean; copyLabel?: PdfCopyLabel };
type Preview = { base: BaseResult; edits: PdfPageEdit[]; pdf: PDFDocumentProxy; bytes: Uint8Array<ArrayBuffer>; pages: PdfPageLayout[]; copyLabel?: PdfCopyLabel };
type RangePreview = Pick<Preview, 'pdf' | 'bytes' | 'copyLabel'> & { preview: Preview; range: string; numbers: number[] };

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function PageCanvas({ pdf, pageNumber, scale, thumbnail = false }: {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  thumbnail?: boolean;
}) {
  const holder = React.useRef<HTMLDivElement>(null);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = React.useState(!thumbnail);
  const [status, setStatus] = React.useState<'loading' | 'ready' | 'error'>('loading');
  React.useEffect(() => {
    if (visible || !holder.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '180px' });
    observer.observe(holder.current);
    return () => observer.disconnect();
  }, [visible]);
  React.useEffect(() => {
    if (!visible || !canvas.current) return;
    const job = new AbortController();
    const element = canvas.current;
    setStatus('loading');
    void (async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        job.signal.throwIfAborted();
        const { width } = page.getViewport({ scale: 1 });
        const cssScale = thumbnail ? scale / width : scale;
        await drawPreviewPdfPage(page, element, cssScale * Math.min(window.devicePixelRatio || 1, 2), job.signal);
        const size = page.getViewport({ scale: cssScale });
        element.style.width = `${size.width}px`;
        element.style.height = `${size.height}px`;
        if (!job.signal.aborted) setStatus('ready');
      } catch {
        if (!job.signal.aborted) setStatus('error');
      }
    })();
    return () => job.abort();
  }, [pageNumber, pdf, scale, thumbnail, visible]);
  return <div ref={holder} className={thumbnail
    ? 'grid min-h-[4.5rem] min-w-0 place-items-center bg-white text-slate-500'
    : 'mx-auto grid min-h-32 min-w-48 place-items-center bg-white text-slate-600 shadow-lg'}>
    {status === 'loading' && <LoaderCircle aria-label="Rendering PDF page" className={`animate-spin ${thumbnail ? 'h-3 w-3' : 'h-5 w-5'}`} />}
    {status === 'error' && <span className="p-2 text-xs">Page unavailable</span>}
    <canvas ref={canvas} hidden={status !== 'ready'} className="max-w-none" role={thumbnail ? 'presentation' : 'img'}
      aria-label={thumbnail ? undefined : `PDF page ${pageNumber}`} />
  </div>;
}

export function PdfDesignerWorkspace({ payload, active = true, onSaveTemplate, onAction, onDirtyChange }: {
  payload: PdfDesignerLaunchPayload;
  active?: boolean;
  onSaveTemplate?: (patch: ReportTemplatePatch, institutional: boolean) => Promise<void>;
  onAction?: (action: 'pdf_print' | 'pdf_export') => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [initial] = React.useState(() => getInitialValue(payload));
  const [history, dispatch] = React.useReducer(reduceHistory, initial, (current) => ({ current, past: [], future: [] }));
  const value = history.current;
  const [saved, setSaved] = React.useState(initial);
  const dirty = formattingChanged(saved, value) || (saved.edits !== value.edits && Boolean(saved.edits.length || value.edits.length));
  const [base, setBase] = React.useState<BaseResult | null>(null);
  const [preview, setPreview] = React.useState<Preview | null>(null);
  const [rangePreview, setRangePreview] = React.useState<RangePreview | null>(null);
  const [rangeError, setRangeError] = React.useState('');
  const [renderError, setRenderError] = React.useState('');
  const [operationError, setOperationError] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [panel, setPanel] = React.useState(true);
  const [tab, setTab] = React.useState<'layout' | 'pages' | 'print'>(payload.payload ? 'layout' : 'pages');
  const [pageId, setPageId] = React.useState('base-0');
  const [scale, setScale] = React.useState<number | null>(null);
  const [displayWidth, setDisplayWidth] = React.useState(680);
  const [showFind, setShowFind] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [searchStatus, setSearchStatus] = React.useState('');
  const [fileName, setFileName] = React.useState(() => (payload.fileName || payload.payload?.filename || payload.title).replace(/\.pdf$/i, ''));
  const [draggedPage, setDraggedPage] = React.useState<string | null>(null);
  const savedLayout = React.useRef(initial);
  const sources = React.useRef(new Map<string, PdfPageSource>());
  const mergeInput = React.useRef<HTMLInputElement>(null);
  const findInput = React.useRef<HTMLInputElement>(null);
  const nameInput = React.useRef<HTMLInputElement>(null);
  const paper = React.useRef<HTMLElement>(null);
  const operation = React.useRef<AbortController | null>(null);
  const displayedJob = React.useRef<AbortController | null>(null);
  const baseReady = base?.settings === value.settings && base.hideZeroBalance === value.hideZeroBalance;
  const ready = baseReady && preview?.base === base && preview.edits === value.edits;
  const pageCount = preview?.pages.length || 0;
  const selectedRange = value.output.printAreaMode === 'range';
  const output = selectedRange ? (rangePreview?.preview === preview && rangePreview.range === value.output.printPageRange ? rangePreview : null) : preview;
  const outputReady = ready && Boolean(output);
  const outputNumbers = output && 'numbers' in output ? output.numbers : null;
  const requestedIndex = Math.max(0, preview?.pages.findIndex(({ id }) => id === pageId) ?? 0);
  const currentIndex = outputNumbers && !outputNumbers.includes(requestedIndex + 1) ? outputNumbers[0] - 1 : requestedIndex;
  const currentPage = preview?.pages[currentIndex];
  const outputPage = outputNumbers ? outputNumbers.indexOf(currentIndex + 1) + 1 : currentIndex + 1;
  const columns = React.useMemo(() => getColumns(payload, value.settings), [payload, value.settings]);

  React.useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);
  React.useEffect(() => () => {
    operation.current?.abort();
    displayedJob.current?.abort();
  }, []);
  React.useEffect(() => {
    setPanel(window.matchMedia('(min-width: 1024px)').matches);
    const canvasHolder = paper.current;
    if (!canvasHolder) return;
    const observer = new ResizeObserver(([entry]) => setDisplayWidth(Math.max(100, entry.contentRect.width - 28)));
    observer.observe(canvasHolder);
    return () => observer.disconnect();
  }, []);
  React.useEffect(() => {
    const job = new AbortController();
    setRenderError('');
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const warnings: string[] = [];
          let bytes: Uint8Array<ArrayBuffer>;
          let copyLabel: PdfCopyLabel | undefined;
          if (payload.payload) {
            const report = applyPdfReportLayout(payload.payload, value.settings, value.hideZeroBalance);
            if (report.tableData.rows.length !== payload.payload.tableData.rows.length ||
              report.tableData.columns.length !== payload.payload.tableData.columns.length ||
              (!report.tableData.totalsRow && payload.payload.tableData.totalsRow)) copyLabel = 'Data extract';
            else if (report.metadata.title !== payload.payload.metadata.title || report.metadata.status === 'Edited copy') copyLabel = 'Edited copy';
            if (copyLabel) report.metadata = { ...report.metadata, includeQrCode: false, qrPayload: undefined, status: copyLabel };
            const pdf = await buildPdfReport(report, { authorizedQrOnly: true, warnings });
            bytes = new Uint8Array(pdf.output('arraybuffer'));
          } else {
            if (!payload.pdfBytes && !payload.sourceFile) throw new Error('Select a PDF file to open the page editor.');
            bytes = payload.pdfBytes ? Uint8Array.from(payload.pdfBytes) : new Uint8Array(await payload.sourceFile!.arrayBuffer());
          }
          if (job.signal.aborted) return;
          const source = await readPdfPageSource('base', bytes);
          if (!job.signal.aborted) setBase({ source, warnings, settings: value.settings, hideZeroBalance: value.hideZeroBalance, copyLabel });
        } catch (error) {
          if (!job.signal.aborted) setRenderError(errorMessage(error, 'The PDF could not be opened.'));
        }
      })();
    }, payload.payload ? 140 : 0);
    return () => { window.clearTimeout(timer); job.abort(); };
  }, [payload, value.hideZeroBalance, value.settings]);
  React.useEffect(() => {
    if (!base || !baseReady) return;
    const job = new AbortController();
    setRenderError('');
    setSearchStatus('');
    void (async () => {
      try {
        const pages = applyPdfPageEdits(base.source, value.edits);
        const copyLabel = value.edits.length ? 'Edited copy' : base.copyLabel;
        const assembled = value.edits.length ? await assemblePdfPages(new Map([...sources.current, ['base', base.source]]), pages) : base.source.bytes;
        const bytes = copyLabel ? await labelPdfCopy(assembled, copyLabel) : assembled;
        const document = await readPreviewDocument('pdf', 'preview.pdf', 'application/pdf', bytes.slice().buffer, job.signal);
        if (document.kind === 'pdf' && !job.signal.aborted) {
          displayedJob.current?.abort();
          displayedJob.current = job;
          setPreview({ pdf: document.pdf, pages, bytes, base, edits: value.edits, copyLabel });
        }
      } catch (error) {
        if (!job.signal.aborted) setRenderError(errorMessage(error, 'The page layout could not be rendered.'));
      }
    })();
    return () => { if (displayedJob.current !== job) job.abort(); };
  }, [base, baseReady, value.edits]);

  React.useEffect(() => {
    setRangePreview(null);
    setRangeError('');
    if (!preview || !ready || !selectedRange) return;
    const job = new AbortController();
    const range = value.output.printPageRange;
    void (async () => {
      try {
        const numbers = parsePdfPageRange(range, preview.pages.length);
        if (numbers.length === preview.pages.length) {
          setRangePreview({ preview, range, numbers, pdf: preview.pdf, bytes: preview.bytes, copyLabel: preview.copyLabel });
          return;
        }
        const assembled = await assemblePdfPages(new Map([...sources.current, ['base', preview.base.source]]),
          numbers.map((number) => preview.pages[number - 1]));
        const bytes = await labelPdfCopy(assembled, 'Page extract');
        const document = await readPreviewDocument('pdf', 'extract.pdf', 'application/pdf', bytes.slice().buffer, job.signal);
        if (document.kind === 'pdf' && !job.signal.aborted) setRangePreview({ preview, range, numbers, pdf: document.pdf, bytes, copyLabel: 'Page extract' });
      } catch (error) {
        if (!job.signal.aborted) setRangeError(errorMessage(error, 'The extract could not be prepared.'));
      }
    })();
    return () => job.abort();
  }, [preview, ready, selectedRange, value.output.printPageRange]);

  const change = React.useCallback((update: (value: WorkspaceValue) => WorkspaceValue) => dispatch({ type: 'change', update }), []);
  const update = <Key extends keyof PdfCustomSettings>(key: Key, next: PdfCustomSettings[Key]) => change((previous) =>
    Object.is(previous.settings[key], next) ? previous : {
      ...previous, settings: { ...previous.settings, [key]: next },
      changes: { ...previous.changes, pdf: { ...previous.changes.pdf, [key]: next } },
    },
  );
  const updateOutput = <Key extends keyof WorkspaceValue['output']>(key: Key, next: WorkspaceValue['output'][Key]) =>
    change((previous) => Object.is(previous.output[key], next) ? previous : {
      ...previous, output: { ...previous.output, [key]: next },
      changes: { ...previous.changes, pdf: { ...previous.changes.pdf, [key]: next } },
    });
  const addEdit = (edit: PdfPageEdit) => change((previous) => ({ ...previous, edits: [...previous.edits, edit] }));
  const selectPage = (index: number) => {
    const requested = preview?.pages[index];
    if (requested) setPageId(requested.id);
  };
  const changeColumns = (updated: CustomColumnConfig[]) => {
    const ids = new Set(updated.map(({ id }) => id));
    const unmapped = value.settings.columns?.filter(({ id }) => !ids.has(id)) || [];
    update('columns', [...updated, ...unmapped.map((field, index) => ({ ...field, order: updated.length + index }))]);
  };
  const run = React.useCallback(async (action: (signal: AbortSignal) => Promise<void>) => {
    if (operation.current || !active) return;
    const job = new AbortController();
    operation.current = job;
    setBusy(true);
    setOperationError('');
    setMessage('');
    try { await action(job.signal); }
    catch (error) {
      if (!job.signal.aborted) setOperationError(errorMessage(error, 'The operation could not be completed.'));
    } finally {
      operation.current = null;
      if (!job.signal.aborted) setBusy(false);
    }
  }, [active]);

  const exportPdf = React.useCallback((split = false) => {
    if (!output || !outputReady) return;
    void run(async (signal) => {
      if (split && output.copyLabel !== 'Page extract') throw new Error('Enter a page range smaller than the complete document.');
      payload.authorize?.('read');
      await onAction?.('pdf_export');
      signal.throwIfAborted();
      payload.authorize?.('read');
      const suffix = output.copyLabel ? ` - ${output.copyLabel}` : '';
      saveAs(new Blob([output.bytes], { type: 'application/pdf' }), sanitizeReportFilename(fileName + suffix, 'pdf'));
      if (output.copyLabel !== 'Page extract') setSaved(value);
      setMessage(output.copyLabel === 'Page extract' ? 'Page extract exported.' : 'PDF exported.');
    });
  }, [fileName, onAction, output, outputReady, payload, run, value]);

  const print = React.useCallback((direct = false) => {
    if (!output || !outputReady || payload.canPrint === false) return;
    const numbers = Array.from({ length: output.pdf.numPages }, (_, index) => index + 1);
    void run(async (signal) => {
      payload.authorize?.('print');
      await printPdfWorkspacePages(output.pdf, numbers, direct, signal, async () => {
        await onAction?.('pdf_print');
        payload.authorize?.('print');
      });
    });
  }, [onAction, output, outputReady, payload, run]);

  const { columns: _columns, reportTitle, reportSubtitle, signatories, stampText, manualPageBreaks, printAreaMode, printPageRange, ...sharedPdf } = value.changes.pdf || {};
  const reportOnlyFields = [value.changes.pdf?.columns, reportTitle, reportSubtitle, signatories, stampText, manualPageBreaks, printAreaMode, printPageRange];
  const hasSharedChanges = Object.keys(sharedPdf).length > 0 || value.changes.hideZeroBalance !== undefined;
  const saveTemplate = (institutional: boolean) => {
    if (!onSaveTemplate || !ready) return;
    void run(async (signal) => {
      await onSaveTemplate(value.changes, institutional);
      signal.throwIfAborted();
      if (!institutional || reportOnlyFields.every((field) => field === undefined)) {
        savedLayout.current = { ...value, changes: {}, edits: [] };
        if (!value.edits.length) setSaved(value);
      }
      setMessage(institutional ? 'Institutional default saved.' : 'Report template saved.');
    });
  };

  const focusSaveAs = React.useCallback(() => {
    setPanel(true);
    setTab('print');
    window.requestAnimationFrame(() => {
      nameInput.current?.focus();
      nameInput.current?.select();
    });
  }, []);
  const focusFind = React.useCallback(() => {
    setShowFind(true);
    window.requestAnimationFrame(() => findInput.current?.focus());
  }, []);
  React.useEffect(() => {
    if (!active) return;
    const handler = (event: Event) => {
      const { command, direct } = (event as CustomEvent<{ command: DocumentWorkspaceCommandName; direct?: boolean }>).detail;
      switch (command) {
        case 'save': exportPdf(); break;
        case 'save-as': focusSaveAs(); break;
        case 'print': print(direct === true); break;
        case 'undo': dispatch({ type: 'undo' }); break;
        case 'redo': dispatch({ type: 'redo' }); break;
        case 'find': focusFind(); break;
        case 'edit':
        case 'toggle-designer': setPanel((visible) => !visible); break;
      }
    };
    window.addEventListener(DOCUMENT_WORKSPACE_COMMAND_EVENT, handler);
    return () => window.removeEventListener(DOCUMENT_WORKSPACE_COMMAND_EVENT, handler);
  }, [active, exportPdf, focusFind, focusSaveAs, print]);

  const find = () => {
    if (!output || !outputReady || !search.trim()) return;
    void run(async (signal) => {
      const needle = search.trim().toLocaleLowerCase();
      for (let offset = 1; offset <= output.pdf.numPages; offset += 1) {
        const index = (outputPage - 1 + offset) % output.pdf.numPages;
        const page = await output.pdf.getPage(index + 1);
        const content = await page.getTextContent();
        signal.throwIfAborted();
        if (content.items.map((item) => 'str' in item ? item.str : '').join(' ').toLocaleLowerCase().includes(needle)) {
          selectPage(outputNumbers ? outputNumbers[index] - 1 : index);
          setSearchStatus(`Found on page ${index + 1}.`);
          return;
        }
      }
      setSearchStatus('No matching text.');
    });
  };

  const movePage = (id: string, target: string) => {
    if (id !== target) addEdit({ kind: 'move', id, target });
    setPageId(id);
  };
  const insertBlank = () => {
    if (!preview || !currentPage || !ready) return;
    void run(async (signal) => {
      const page = await preview.pdf.getPage(currentIndex + 1);
      const { width, height } = page.getViewport({ scale: 1 });
      signal.throwIfAborted();
      const id = crypto.randomUUID();
      addEdit({ kind: 'insert', after: currentPage.id, pages: [{ id, sourcePage: 0, dimensions: [width, height] }] });
      setPageId(id);
    });
  };
  const mergeFile = (file: File) => {
    void run(async (signal) => {
      const source = await readPdfPageSource(crypto.randomUUID(), new Uint8Array(await file.arrayBuffer()));
      signal.throwIfAborted();
      sources.current.set(source.id, source);
      const pages = listPdfPages(source);
      addEdit({ kind: 'insert', pages });
      setPageId(pages[0].id);
    });
  };
  const updateCrop = (side: keyof PdfCrop, number: number) => {
    if (currentPage) addEdit({ kind: 'crop', id: currentPage.id, crop: { ...currentPage.crop ?? emptyCrop, [side]: number } });
  };

  const [fitScale, setFitScale] = React.useState(1);
  React.useEffect(() => {
    if (!output || !outputReady) return;
    let valid = true;
    void output.pdf.getPage(outputPage).then((page) => {
      if (valid) setFitScale(Math.min(1.5, displayWidth / page.getViewport({ scale: 1 }).width));
    }).catch(() => {});
    return () => { valid = false; };
  }, [displayWidth, output, outputPage, outputReady]);
  const hasTemplateChanges = Object.keys(value.changes).length > 0 && formattingChanged(savedLayout.current, value);

  return <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-slate-100 text-slate-900">
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-200 sm:px-3">
      <button type="button" className={tool} aria-label="Undo" title="Undo" disabled={!history.past.length || busy} onClick={() => dispatch({ type: 'undo' })}><Undo2 className="h-4 w-4" /></button>
      <button type="button" className={tool} aria-label="Redo" title="Redo" disabled={!history.future.length || busy} onClick={() => dispatch({ type: 'redo' })}><Redo2 className="h-4 w-4" /></button>
      <button type="button" className={tool} disabled={!formattingChanged(savedLayout.current, value) || busy}
        onClick={() => change((previous) => ({ ...savedLayout.current, edits: previous.edits }))}>Reset layout</button>
      <button type="button" className={tool} aria-label="Find text" title="Find text" onClick={focusFind}><Search className="h-4 w-4" /></button>
      <select aria-label="Preview zoom" value={scale ?? 'fit'} className="h-8 rounded border border-slate-600 bg-slate-900 px-1 text-xs focus-visible:outline-sky-300"
        onChange={(event) => setScale(event.target.value === 'fit' ? null : Number(event.target.value))}>
        <option value="fit">Fit width</option>
        {[0.5, 0.75, 1, 1.25, 1.5, 2].map((zoom) => <option key={zoom} value={zoom}>{zoom * 100}%</option>)}
      </select>
      <div className="ml-auto flex items-center gap-1.5">
        <button type="button" className={tool} disabled={!outputReady || busy} onClick={() => exportPdf()}><Download className="h-4 w-4" /><span>Export PDF</span></button>
        {payload.canPrint !== false && <button type="button" className={`${tool} border-sky-600 bg-sky-700 hover:bg-sky-600`} disabled={!outputReady || busy}
          onClick={() => print()}><Printer className="h-4 w-4" /><span>Print</span></button>}
        <button type="button" className={tool} aria-label="Toggle PDF controls" aria-pressed={panel} title="Toggle PDF controls" onClick={() => setPanel(!panel)}>
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </div>
    {showFind && <form className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-2 py-1.5"
      onSubmit={(event) => { event.preventDefault(); find(); }}>
      <input aria-label="Find in PDF" ref={findInput} className={`${pdfInput} max-w-56`} value={search} onChange={(event) => setSearch(event.target.value)} />
      <button type="submit" className={panelButton} disabled={!outputReady || busy || !search.trim()}>Find next</button>
      <span className="text-xs text-slate-600" aria-live="polite">{searchStatus}</span>
      <button type="button" className="ml-auto rounded p-1 text-slate-600 hover:bg-slate-100" aria-label="Close find" onClick={() => setShowFind(false)}><X className="h-4 w-4" /></button>
    </form>}
    <div className="relative flex min-h-0 flex-1 overflow-hidden">
      <nav aria-label="PDF pages" className="w-[5.25rem] shrink-0 overflow-y-auto border-r border-slate-300 bg-slate-200/70 p-1.5 sm:w-[6.75rem] sm:p-2">
        {preview?.pages.map((page, index) => <button type="button" key={page.id} aria-current={currentIndex === index ? 'page' : undefined}
          aria-label={`Page ${index + 1}`} disabled={!ready || busy || Boolean(outputNumbers && !outputNumbers.includes(index + 1))} draggable={ready && !busy && !outputNumbers}
          className={`mb-2 grid w-full justify-items-center gap-1 rounded border px-0.5 pb-1 pt-0.5 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700 ${currentIndex === index ? 'border-sky-600 bg-sky-100 text-sky-800' : 'border-transparent text-slate-700 hover:bg-white'}`}
          onClick={() => selectPage(index)}
          onDragStart={(event) => { setDraggedPage(page.id); event.dataTransfer.setData('text/plain', page.id); }}
          onDragOver={(event) => { if (draggedPage) event.preventDefault(); }}
          onDragEnd={() => setDraggedPage(null)}
          onDrop={(event) => { event.preventDefault(); if (draggedPage) movePage(draggedPage, page.id); setDraggedPage(null); }}>
          <PageCanvas thumbnail pdf={preview.pdf} pageNumber={index + 1} scale={54} />
          {index + 1}
        </button>)}
      </nav>
      <main ref={paper} aria-label="Live PDF preview" className="flex min-w-0 flex-1 overflow-auto bg-slate-300/60 p-3">
        {output ? <div className={`m-auto ${outputReady ? '' : 'opacity-70'}`}><PageCanvas pdf={output.pdf} pageNumber={outputPage} scale={scale ?? fitScale} /></div>
          : <div className="m-auto flex max-w-sm items-center gap-2 rounded border border-slate-300 bg-white p-4 text-sm text-slate-700" role={rangeError || renderError ? 'alert' : 'status'}>
            {rangeError || renderError || <><LoaderCircle className="h-4 w-4 animate-spin" /> Updating preview…</>}
          </div>}
      </main>
      {panel && <aside aria-label="PDF layout controls" className="absolute inset-y-0 right-0 z-10 flex w-[min(19.5rem,80%)] min-w-0 shrink-0 flex-col border-l border-slate-300 bg-slate-50 shadow-xl lg:static lg:w-[19.5rem] lg:shadow-none">
        <div className="flex shrink-0 items-center border-b border-slate-200 px-2" aria-label="PDF control panels">
          {([...(payload.payload ? [['layout', 'Layout']] : []), ['pages', 'Pages'], ['print', 'Output']] as const).map(([id, label]) => (
            <button type="button" key={id} aria-pressed={tab === id}
              className={`border-b-2 px-3 py-2.5 text-xs font-semibold ${tab === id ? 'border-sky-700 text-sky-800' : 'border-transparent text-slate-600 hover:text-slate-950'}`}
              onClick={() => setTab(id as typeof tab)}>{label}</button>
          ))}
          <button className="ml-auto p-2 text-slate-600 lg:hidden" aria-label="Close PDF controls" onClick={() => setPanel(false)}><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {tab === 'layout' && payload.payload && <PdfReportSettings
            settings={value.settings} columns={columns}
            fallbackTitle={payload.payload.metadata.title} fallbackInstitution={payload.payload.metadata.branchName || ''}
            hasAuthorizedQr={Boolean(payload.payload.metadata.qrPayload)}
            hideZeroBalance={value.hideZeroBalance}
            update={update} onColumns={changeColumns}
            onHideZeroBalance={(hideZeroBalance) => change((previous) => ({ ...previous, hideZeroBalance, changes: { ...previous.changes, hideZeroBalance } }))}
          />}
          {tab === 'pages' && <div className="grid gap-4 p-4">
            <p className="text-xs font-semibold text-slate-800">{currentPage ? `Page ${currentIndex + 1} of ${pageCount}` : 'Page tools'}</p>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" className={panelButton} disabled={!currentPage || !ready || busy}
                onClick={() => currentPage && addEdit({ kind: 'rotate', id: currentPage.id })}><RotateCw className="h-3.5 w-3.5" /> Rotate right</button>
              <button type="button" className={panelButton} disabled={pageCount < 2 || !ready || busy}
                onClick={() => {
                  if (!currentPage) return;
                  const neighbor = preview?.pages[currentIndex + 1] || preview?.pages[currentIndex - 1];
                  if (neighbor) setPageId(neighbor.id);
                  addEdit({ kind: 'remove', id: currentPage.id });
                }}><Trash2 className="h-3.5 w-3.5" /> Remove</button>
              <button type="button" className={panelButton} disabled={currentIndex === 0 || !ready || busy}
                onClick={() => currentPage && preview && movePage(currentPage.id, preview.pages[currentIndex - 1].id)}><ArrowUp className="h-3.5 w-3.5" /> Move up</button>
              <button type="button" className={panelButton} disabled={currentIndex + 1 >= pageCount || !ready || busy}
                onClick={() => currentPage && preview && movePage(currentPage.id, preview.pages[currentIndex + 1].id)}><ArrowDown className="h-3.5 w-3.5" /> Move down</button>
              <button type="button" className={panelButton} disabled={!ready || busy} onClick={insertBlank}><FilePlus2 className="h-3.5 w-3.5" /> Blank page</button>
              <button type="button" className={panelButton} disabled={!ready || busy} onClick={() => mergeInput.current?.click()}><Files className="h-3.5 w-3.5" /> Merge PDF</button>
              <input ref={mergeInput} type="file" accept="application/pdf,.pdf" hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) mergeFile(file);
                  event.target.value = '';
                }} />
            </div>
            {currentPage && <fieldset disabled={!ready || busy} className="grid grid-cols-2 gap-2">
              <legend className="pb-1 text-xs font-semibold text-slate-800">Crop page edges (pt)</legend>
              {(['top', 'right', 'bottom', 'left'] as const).map((side) =>
                <PdfNumberField key={`${currentPage.id}-${side}`} label={side.charAt(0).toUpperCase() + side.slice(1)}
                  value={currentPage.crop?.[side] ?? 0} onChange={(number) => updateCrop(side, number)} />)}
              <p className="col-span-2 text-xs text-slate-600">Crop changes the visible area along the original page edges.</p>
            </fieldset>}
            {currentPage && <PdfField label="Printed page note">
              <textarea className={`${pdfInput} min-h-16 resize-y py-2`} key={`${currentPage.id}:${currentPage.note || ''}`} defaultValue={currentPage.note || ''}
                disabled={!ready || busy} maxLength={160} onBlur={(event) => {
                  const note = event.target.value.trim();
                  if (note !== (currentPage.note || '')) addEdit({ kind: 'note', id: currentPage.id, note });
                }} />
            </PdfField>}
            {value.edits.length > 0 && <button type="button" className={panelButton} onClick={() => change((previous) => ({ ...previous, edits: [] }))}>Reset page edits</button>}
          </div>}
          {tab === 'print' && <div className="grid gap-3 p-4">
            <PdfField label="Print and export area">
              <select className={pdfInput} value={selectedRange ? 'range' : 'all'}
                onChange={(event) => updateOutput('printAreaMode', event.target.value === 'range' ? 'range' : 'all')}>
                <option value="all">Complete document</option>
                <option value="range">Selected pages</option>
              </select>
            </PdfField>
            {selectedRange && <PdfField label="Page range">
              <input className={pdfInput} value={value.output.printPageRange} placeholder="1, 3–5" maxLength={240}
                onChange={(event) => updateOutput('printPageRange', event.target.value.replace(/[–—]/g, '-'))} />
            </PdfField>}
            <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); exportPdf(); }}>
              <PdfField label="Save as">
                <input className={pdfInput} ref={nameInput} value={fileName} maxLength={160} onChange={(event) => setFileName(event.target.value)} />
              </PdfField>
              <button type="submit" className={panelButton} disabled={!outputReady || busy}><Download className="h-3.5 w-3.5" /> Export PDF</button>
              <button type="button" className={panelButton} disabled={!outputReady || busy || output?.copyLabel !== 'Page extract'}
                onClick={() => exportPdf(true)}><Scissors className="h-3.5 w-3.5" /> Split selected pages</button>
            </form>
            {value.edits.length > 0 && <p className="text-xs text-slate-600">Page editing produces a copy with flattened form fields. Digital signatures apply to the original PDF.</p>}
          </div>}
        </div>
        {payload.payload && <div className="grid gap-1.5 border-t border-slate-200 p-2.5">
          <button type="button" className={`${panelButton} justify-start`} disabled={!ready || busy} onClick={() => {
            setMessage('Layout applied to this document.');
            setPanel(false);
          }}><Settings2 className="h-3.5 w-3.5" /> Apply once</button>
          {onSaveTemplate && <>
            <button type="button" className={panelButton} disabled={!ready || busy || !hasTemplateChanges} onClick={() => saveTemplate(false)}>Save for this report</button>
            <button type="button" className={panelButton} disabled={!ready || busy || !hasTemplateChanges || !hasSharedChanges}
              onClick={() => saveTemplate(true)}>Set as institutional default</button>
          </>}
        </div>}
      </aside>}
    </div>
    <footer className="flex min-h-7 shrink-0 flex-wrap items-center gap-2 border-t border-slate-300 bg-white px-3 py-1 text-xs text-slate-600">
      <span>{output ? `Page ${outputPage} of ${output.pdf.numPages}` : 'PDF'}</span>
      {output?.copyLabel && <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-900">{output.copyLabel}</span>}
      {busy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-label="Working" />}
      {ready && [...new Set(preview?.base.warnings)].map((warning) => <span className="text-amber-800" role="status" key={warning}>{warning}</span>)}
      {preview && !ready && !renderError && <span role="status">Updating preview…</span>}
      {preview && renderError && <span role="alert" className="text-red-700">{renderError}</span>}
      {message && <span role="status" className="text-sky-800">{message}</span>}
      {operationError && <span role="alert" className="text-red-700">{operationError}</span>}
      {dirty && <span className="ml-auto text-slate-600">Unsaved layout</span>}
    </footer>
  </div>;
}
