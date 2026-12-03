'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type ExcelJS from 'exceljs';
import {
  BarChart3, ClipboardCopy, ClipboardPaste, CloudUpload, Download, ExternalLink, Filter,
  FolderOpen, Grid2X2, LockKeyhole, Plus, Printer, Redo2, Save, Search, Undo2,
} from 'lucide-react';
import {
  DOCUMENT_WORKSPACE_COMMAND_EVENT, openPdfDesignerWorkspace,
  type DocumentWorkspaceCommandName, type ExcelWorkspaceLaunchPayload,
} from '@/lib/desktop-document-workspace';
import { buildExcelReport } from '@/lib/reporting/excel-report-builder';
import {
  calculateWorkbook, cellInput, displayCell, exportWorkbook, formulaResult,
  initializeFormulaEngine, loadWorkbook, offsetFormula, parseCellInput, workbookFileName,
  type CalculationResults,
} from '@/lib/spreadsheet/excel-formula-engine';
import {
  cellAt, cellsInRect, cellValidationOptions, columnName, getAddress, inRect, MAX_COLS, MAX_ROWS,
  parseClipboard, parseRange, rangeAddress, selectionRect, sheetIsProtected, sheetPrintTable,
  validateCellInput, visibleMergedCells, workbookClipboardText,
  type Point, type Rect,
} from '@/lib/spreadsheet/excel-workspace-grid';
import { WorkbookChart, type WorkbookChartData } from './excel-workspace-chart';
import { SpreadsheetFilePreview } from './spreadsheet-file-preview';
import { createPreviewSheets, type PreviewSheet } from './spreadsheet-preview-data';

type WorkbookAction = 'excel_export' | 'excel_local_save' | 'excel_open_external';
type SalaryComparison = Awaited<ReturnType<NonNullable<ExcelWorkspaceLaunchPayload['salaryActions']>['compare']>>;
type Session = Awaited<ReturnType<typeof loadWorkbook>>;
type Edit = { undo: () => void; redo: () => void; version: number };
type Highlight = { ref: Rect; kind: 'errors' | 'negative' };
type Panel = 'format' | 'data' | 'layout' | 'chart' | 'salary' | 'demo';

interface Props {
  payload: ExcelWorkspaceLaunchPayload;
  active?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onAction?: (action: WorkbookAction) => Promise<void>;
  onSaveLocal?: (bytes: Uint8Array<ArrayBuffer>, fileName: string) => Promise<void>;
  onOpenExternal?: (bytes: Uint8Array<ArrayBuffer>, fileName: string) => Promise<void>;
  onGoogleSheets?: (bytes: Uint8Array<ArrayBuffer>, fileName: string) => Promise<void>;
}

const FIRST_CELL = { row: 1, col: 1 };
const ROWS_PER_VIEW = 50;
const COLS_PER_VIEW = 16;
const ROW_HEIGHT = 26;
const HEADER_WIDTH = 44;
const TOOL = 'inline-flex h-8 shrink-0 items-center gap-1.5 rounded border border-transparent px-2 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-40';
const FIELD = 'h-8 min-w-0 rounded border border-slate-300 bg-white px-2 text-xs text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600';
const NUMBER_FORMATS = [
  ['General', 'General'], ['Text', '@'], ['Rupees', '"₹"#,##0.00'], ['Percentage', '0.00%'],
  ['Date', 'yyyy-mm-dd'], ['Decimal', '#,##0.00'], ['Whole number', '#,##0'],
] as const;

function axisWindow(start: number, count: number, frozen: number, limit: number) {
  const indexes = Array.from({ length: frozen }, (_, index) => index + 1);
  for (let index = Math.max(start, frozen + 1); index < start + count && index <= limit; index++) indexes.push(index);
  return indexes;
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function samePoint(a: Point, b: Point) {
  return a.row === b.row && a.col === b.col;
}

function fileDownload(bytes: Uint8Array<ArrayBuffer>, name: string) {
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  try { link.click(); } finally { window.setTimeout(() => URL.revokeObjectURL(url), 10_000); }
}

export function ExcelDocumentWorkspace(props: Props) {
  return props.payload.reportPayload?.snapshot && !props.payload.editableCells
    ? <SnapshotExcelWorkspace {...props} />
    : <EditableExcelWorkspace {...props} />;
}

function SnapshotExcelWorkspace({ payload, active, onAction, onSaveLocal, onOpenExternal, onGoogleSheets }: Props) {
  const report = payload.reportPayload!;
  const filename = workbookFileName(payload.fileName ?? report.filename);
  const [artifact, setArtifact] = useState<{ sheets: PreviewSheet[]; bytes: Uint8Array<ArrayBuffer> }>();
  const [sheetIndex, setSheetIndex] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current = true;
    void import('xlsx').then((xlsx) => {
      if (!current) return;
      const workbook = buildExcelReport(report);
      const bytes = new Uint8Array(xlsx.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
      setArtifact({ sheets: createPreviewSheets(workbook, xlsx.utils), bytes });
    }).catch((failure) => { if (current) setError(errorText(failure)); });
    return () => { current = false; };
  }, [report]);

  function print() {
    if (payload.canPrint === false) return;
    try {
      payload.authorize?.('print');
      openPdfDesignerWorkspace({
        fromWorkbook: true, title: payload.title, reportId: payload.reportId, branchId: payload.branchId,
        payload: report, canPrint: payload.canPrint, authorize: payload.authorize,
      });
    } catch (failure) { setError(errorText(failure)); }
  }

  async function save(kind: 'download' | 'local' | 'excel' | 'sheets') {
    if (!artifact || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      payload.authorize?.('read');
      if (kind === 'local' && onSaveLocal) {
        await onAction?.('excel_local_save');
        await onSaveLocal(artifact.bytes, filename);
        setNotice('Workbook saved to the encrypted vault.');
      } else if (kind === 'excel' && onOpenExternal) {
        await onAction?.('excel_open_external');
        await onOpenExternal(artifact.bytes, filename);
        setNotice('Opened the report workbook in Excel.');
      } else if (kind === 'sheets' && onGoogleSheets) {
        await onAction?.('excel_export');
        await onGoogleSheets(artifact.bytes, filename);
        setNotice('Report workbook sent to Google Sheets.');
      } else {
        await onAction?.('excel_export');
        fileDownload(artifact.bytes, filename);
        setNotice('Workbook download started.');
      }
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const commandRef = useRef<(command: DocumentWorkspaceCommandName) => void>(() => {});
  commandRef.current = (command) => {
    if (command === 'save' || command === 'save-as') void save(command === 'save' ? 'local' : 'download');
    if (command === 'print' || command === 'switch-pdf') print();
    if (command === 'find') panel.current?.querySelector<HTMLInputElement>('input[aria-label="Search workbook"]')?.focus();
  };
  useEffect(() => {
    if (active === false) return;
    const onCommand = (event: Event) => commandRef.current((event as CustomEvent<{ command: DocumentWorkspaceCommandName }>).detail.command);
    window.addEventListener(DOCUMENT_WORKSPACE_COMMAND_EVENT, onCommand);
    return () => window.removeEventListener(DOCUMENT_WORKSPACE_COMMAND_EVENT, onCommand);
  }, [active]);

  return <div ref={panel} className="flex min-h-0 flex-1 flex-col bg-slate-50 text-slate-900">
    <div className="flex flex-wrap items-center gap-1 border-b border-slate-300 bg-white px-3 py-1.5">
      <span className="mr-2 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"><LockKeyhole size={14} /> Report snapshot · Read-only</span>
      {payload.canPrint !== false && <button type="button" className={TOOL} disabled={!artifact || busy} onClick={print}><Printer size={15} /> Print report</button>}
      <button type="button" className={TOOL} disabled={!artifact || busy} onClick={() => void save('download')}><Download size={15} /> Save XLSX</button>
      {onSaveLocal && <button type="button" className={TOOL} disabled={!artifact || busy} onClick={() => void save('local')}><Save size={15} /> Save locally</button>}
      {onOpenExternal && <button type="button" className={TOOL} disabled={!artifact || busy} onClick={() => void save('excel')}><ExternalLink size={15} /> Open in Excel</button>}
      {onGoogleSheets && <button type="button" className={TOOL} disabled={!artifact || busy} onClick={() => void save('sheets')}><CloudUpload size={15} /> Google Sheets</button>}
    </div>
    {error && <p role="alert" className="border-b border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">{error}</p>}
    {notice && <p role="status" className="border-b border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">{notice}</p>}
    {artifact ? <SpreadsheetFilePreview sheets={artifact.sheets} sheetIndex={sheetIndex} onSheetChange={setSheetIndex} disabled={busy} t={(english) => english} />
      : !error && <p role="status" className="m-auto text-sm text-slate-600">Preparing report workbook…</p>}
  </div>;
}

function EditableExcelWorkspace({
  payload, active = true, onDirtyChange, onAction, onSaveLocal, onOpenExternal, onGoogleSheets,
}: Props) {
  const [session, setSession] = useState<Session>();
  const [loadError, setLoadError] = useState('');
  const [sheetId, setSheetId] = useState<number>();
  const [cursor, setCursor] = useState<Point>(FIRST_CELL);
  const [anchor, setAnchor] = useState<Point>(FIRST_CELL);
  const [rowStart, setRowStart] = useState(1);
  const [colStart, setColStart] = useState(1);
  const [version, setVersion] = useState(0);
  const [savedVersion, setSavedVersion] = useState(0);
  const [results, setResults] = useState<CalculationResults>(() => new Map());
  const [formula, setFormula] = useState('');
  const [address, setAddress] = useState('A1');
  const [find, setFind] = useState('');
  const [filter, setFilter] = useState(false);
  const [panel, setPanel] = useState<Panel>();
  const [showFind, setShowFind] = useState(false);
  const [editError, setEditError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [lightProtection, setLightProtection] = useState<ReadonlySet<number>>(new Set());
  const [highlights, setHighlights] = useState<Record<number, Highlight[]>>({});
  const [chart, setChart] = useState<{ sheetId: number; range: Rect; type: 'bar' | 'line' | 'pie' }>();
  const [validationType, setValidationType] = useState<'list' | 'whole' | 'decimal'>('list');
  const [validationValues, setValidationValues] = useState('');
  const [comparison, setComparison] = useState<{ value: SalaryComparison; version: number; bytes: Uint8Array<ArrayBuffer> }>();
  const [imported, setImported] = useState(false);
  const formulaRef = useRef<HTMLInputElement>(null);
  const findRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const salaryFileRef = useRef<HTMLInputElement>(null);
  const timeline = useRef({ edits: [] as Edit[], index: -1, nextVersion: 1, baseVersion: 0 });
  const clipboard = useRef<{ text: string; origin: Point } | undefined>(undefined);
  const inFlight = useRef(false);
  const dragAnchor = useRef<Point | undefined>(undefined);

  const sheet = sheetId === undefined ? undefined : session?.book.getWorksheet(sheetId);
  const merges = useMemo(() => sheet?.model.merges ?? [], [sheet]);
  const blockEdits = useMemo(() => {
    if (!payload.editableCells) return undefined;
    return new Set((sheet ? payload.editableCells[sheet.name] ?? [] : []).map((value) => value.toUpperCase()));
  }, [payload.editableCells, sheet]);
  const rect = selectionRect(anchor, cursor);
  const selected = sheet && cellAt(sheet, cursor);
  const frozen = sheet?.views.find((view) => view.state === 'frozen');
  const frozenRows = Math.min(10, (frozen as any)?.ySplit ?? 0);
  const frozenCols = Math.min(8, (frozen as any)?.xSplit ?? 0);
  const dirty = version !== savedVersion;
  const filename = workbookFileName(payload.fileName ?? payload.sourceFile?.name ?? payload.title);

  useEffect(() => {
    let alive = true;
    Promise.all([
      initializeFormulaEngine(),
      loadWorkbook(payload, () => buildExcelReport(payload.reportPayload!)),
    ]).then(([, loaded]) => {
      if (!alive) return;
      const values = calculateWorkbook(loaded.book);
      setSession(loaded);
      setSheetId(loaded.book.worksheets.find((tab) => tab.state === 'visible')!.id);
      setResults(values);
    }).catch((error: unknown) => { if (alive) setLoadError(errorText(error)); });
    return () => { alive = false; };
  }, [payload]);

  useEffect(() => {
    setFormula(selected ? cellInput(selected) : '');
    setAddress(rangeAddress(selectionRect(anchor, cursor)));
  }, [sheet, selected, anchor, cursor, version, results]);

  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { if (showFind) findRef.current?.focus(); }, [showFind]);

  const [demoInputs, setDemoInputs] = useState({ basic: 25000, allowances: 5000, days: 30, lwp: 2, otherDed: 1500 });
  const demoCalc = useMemo(() => {
    const gross = demoInputs.basic + demoInputs.allowances;
    const lwpDeduction = demoInputs.days > 0 ? Math.round(((gross / demoInputs.days) * demoInputs.lwp) * 100) / 100 : 0;
    const net = Math.round((gross - lwpDeduction - demoInputs.otherDed) * 100) / 100;
    return { gross, lwpDeduction, net };
  }, [demoInputs]);

  function reportError(error: unknown) {
    setEditError(errorText(error));
    setNotice('');
  }

  function recalculate() {
    if (session) setResults(calculateWorkbook(session.book));
  }

  function ensureAvailable() {
    if (inFlight.current) throw new Error('Wait for the current workbook operation to finish.');
  }

  function commit(redo: () => void, undo: () => void, evaluate = true) {
    ensureAvailable();
    setEditError('');
    setNotice('');
    redo();
    try {
      if (evaluate) recalculate();
    } catch (error) {
      undo();
      throw error;
    }
    const state = timeline.current;
    state.edits.splice(state.index + 1);
    const edit = { redo, undo, version: state.nextVersion++ };
    state.edits.push(edit);
    state.index = state.edits.length - 1;
    if (state.edits.length > 100) {
      state.baseVersion = state.edits.shift()!.version;
      state.index--;
    }
    setVersion(edit.version);
  }

  function moveHistory(change: -1 | 1) {
    try {
      ensureAvailable();
      const state = timeline.current;
      const edit = state.edits[state.index + (change === 1 ? 1 : 0)];
      if (!edit) return;
      if (change === 1) edit.redo();
      else edit.undo();
      state.index += change;
      setVersion(state.edits[state.index]?.version ?? state.baseVersion);
      setEditError('');
      setNotice('');
      recalculate();
    } catch (error) { reportError(error); }
  }

  function selectCell(point: Point, extend = false, focus = true) {
    const next = { row: Math.min(MAX_ROWS, Math.max(1, point.row)), col: Math.min(MAX_COLS, Math.max(1, point.col)) };
    if (!extend) setAnchor(next);
    setCursor(next);
    if (next.row > frozenRows && (next.row < rowStart || next.row >= rowStart + ROWS_PER_VIEW)) {
      setRowStart(Math.max(frozenRows + 1, Math.floor((next.row - 1) / ROWS_PER_VIEW) * ROWS_PER_VIEW + 1));
    }
    if (next.col > frozenCols && (next.col < colStart || next.col >= colStart + COLS_PER_VIEW)) {
      setColStart(Math.max(frozenCols + 1, Math.floor((next.col - 1) / COLS_PER_VIEW) * COLS_PER_VIEW + 1));
    }
    if (focus) gridRef.current?.focus({ preventScroll: true });
  }

  function changeSheet(nextId: number) {
    setSheetId(nextId);
    setCursor(FIRST_CELL);
    setAnchor(FIRST_CELL);
    setRowStart(1);
    setColStart(1);
    setEditError('');
    setFilter(false);
    setFind('');
    gridRef.current?.scrollTo({ left: 0, top: 0 });
  }

  function canEditCell(cell: ExcelJS.Cell) {
    return (!blockEdits || blockEdits.has(cell.address)) &&
      (!sheetIsProtected(cell.worksheet) || cell.protection?.locked === false) &&
      !(cell.isMerged && cell.master.address !== cell.address) &&
      (cell.model as { shareType?: string }).shareType !== 'array';
  }

  function updateCells(data: { point: Point; text: string }[]) {
    if (!sheet) return false;
    try {
      const entries = data.map(({ point, text }) => {
        if (point.row > MAX_ROWS || point.col > MAX_COLS) throw new Error('The edit extends beyond worksheet boundaries.');
        const cell = sheet.getCell(point.row, point.col);
        if (!canEditCell(cell)) throw new Error(`${cell.address} is locked.`);
        if (blockEdits && text.startsWith('=')) throw new Error('Enter an input value in this authorized salary draft cell.');
        const value = parseCellInput(text, cell);
        validateCellInput(cell, value, results);
        const format = cell.numFmt;
        const typedFormat = !format || format === 'General'
          ? value instanceof Date ? 'yyyy-mm-dd' : typeof value === 'number' && text.endsWith('%') ? '0.00%' : format
          : format;
        return { cell, value, previous: cell.value, format, typedFormat };
      });
      commit(
        () => entries.forEach(({ cell, value, typedFormat }) => { cell.value = value; cell.numFmt = typedFormat; }),
        () => entries.forEach(({ cell, previous, format }) => { cell.value = previous; cell.numFmt = format; }),
      );
      return true;
    } catch (error) { reportError(error); return false; }
  }

  function styleCells(update: (cell: ExcelJS.Cell) => void) {
    if (!sheet) return;
    try {
      const cells = cellsInRect(sheet, rect);
      if (cells.some((cell) => !canEditCell(cell))) throw new Error('The selection contains a locked cell.');
      const previous = cells.map((cell) => ({ ...cell.style }));
      commit(() => cells.forEach(update), () => cells.forEach((cell, index) => { cell.style = previous[index]; }), false);
    } catch (error) { reportError(error); }
  }

  function addSheet() {
    if (!session || blockEdits) return;
    try {
      const book = session.book;
      const oldId = sheetId;
      let index = 1;
      while (book.worksheets.some((tab) => tab.name.toLowerCase() === `sheet${index}`)) index++;
      let tab: ExcelJS.Worksheet;
      commit(() => {
        tab = book.addWorksheet(`Sheet${index}`);
        changeSheet(tab.id);
      }, () => {
        book.removeWorksheet(tab.id);
        if (oldId !== undefined) changeSheet(oldId);
      });
    } catch (error) { reportError(error); }
  }

  function pasteText(text: string) {
    try {
      const rows = parseClipboard(text);
      const width = Math.max(...rows.map((row) => row.length));
      const origin = clipboard.current?.text === text ? clipboard.current.origin : undefined;
      const data = rows.flatMap((row, rowOffset) => row.map((input, colOffset) => {
        const point = { row: rect.start.row + rowOffset, col: rect.start.col + colOffset };
        return { point, text: origin ? offsetFormula(input, rect.start.row - origin.row, rect.start.col - origin.col) : input };
      }));
      if (updateCells(data)) {
        setAnchor(rect.start);
        selectCell({ row: rect.start.row + rows.length - 1, col: rect.start.col + width - 1 }, true);
      }
    } catch (error) { reportError(error); }
  }

  function copyText() {
    if (!sheet) return '';
    const text = workbookClipboardText(sheet, rect);
    clipboard.current = { text, origin: rect.start };
    return text;
  }

  function fillDown() {
    if (!sheet || rect.start.row === rect.end.row) return;
    try {
      const edits = cellsInRect(sheet, rect)
        .filter((cell) => Number(cell.row) !== rect.start.row)
        .map((cell) => ({
          point: { row: Number(cell.row), col: Number(cell.col) },
          text: offsetFormula(cellInput(sheet.getCell(rect.start.row, Number(cell.col))), Number(cell.row) - rect.start.row, 0),
        }));
      updateCells(edits);
    } catch (error) { reportError(error); }
  }

  function setValidation() {
    if (!sheet) return;
    try {
      let rule: ExcelJS.DataValidation;
      if (validationType === 'list') {
        const values = validationValues.split(',').map((item) => item.trim()).filter(Boolean).join(',');
        if (!values || values.length > 253 || /["\r\n]/.test(values)) throw new Error('Enter comma-separated choices, up to 253 characters.');
        rule = { type: 'list', formulae: [`"${values}"`] };
      } else {
        const values = validationValues.split(',').map((value) => value.trim());
        const bounds = values.map(Number);
        if (values.length !== 2 || values.some((value) => value === '') || bounds.some((value) => !Number.isFinite(value)) || bounds[0] > bounds[1]) {
          throw new Error('Enter a minimum and maximum, separated by a comma.');
        }
        rule = { type: validationType, operator: 'between', formulae: bounds };
      }
      const cells = cellsInRect(sheet, rect);
      if (cells.some((cell) => !canEditCell(cell))) throw new Error('The selection contains a locked cell.');
      const before = cells.map((cell) => cell.dataValidation);
      commit(
        () => cells.forEach((cell) => { cell.dataValidation = { ...rule, allowBlank: true, showErrorMessage: true }; }),
        () => cells.forEach((cell, index) => { cell.dataValidation = before[index]; }),
        false,
      );
      setNotice(`Validation applied to ${rangeAddress(rect)}.`);
    } catch (error) { reportError(error); }
  }

  function highlightCells(kind: Highlight['kind']) {
    if (!sheet || blockEdits || sheetIsProtected(sheet)) return;
    try {
      const ref = rangeAddress(rect);
      const priority = Date.now() % 2_147_483_647;
      const before = highlights;
      const style = { fill: { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFFEE2E2' } }, font: { color: { argb: 'FF991B1B' } } };
      const rule: ExcelJS.ConditionalFormattingRule = kind === 'errors'
        ? { type: 'expression', priority, formulae: [`ISERROR(${getAddress(rect.start)})`], style }
        : { type: 'cellIs', priority, operator: 'lessThan', formulae: [0], style };
      const formatting = { ref, rules: [rule] };
      commit(
        () => {
          sheet.addConditionalFormatting(formatting);
          setHighlights({ ...before, [sheet.id]: [...(before[sheet.id] ?? []), { ref: rect, kind }] });
        },
        () => {
          sheet.removeConditionalFormatting((item: unknown) => item === formatting);
          setHighlights(before);
        },
        false,
      );
    } catch (error) { reportError(error); }
  }

  function toggleProtection() {
    if (!sheet || blockEdits) return;
    const protectedNow = sheetIsProtected(sheet);
    if (protectedNow && !lightProtection.has(sheet.id)) {
      reportError('This imported sheet is protected. Unlock it in the original workbook to change protection.');
      return;
    }
    try {
      const before = lightProtection;
      const after = new Set(lightProtection);
      if (protectedNow) after.delete(sheet.id);
      else after.add(sheet.id);
      commit(
        () => {
          if (protectedNow) sheet.unprotect();
          else void sheet.protect('', {});
          setLightProtection(after);
        },
        () => {
          if (protectedNow) void sheet.protect('', {});
          else sheet.unprotect();
          setLightProtection(before);
        },
        false,
      );
    } catch (error) { reportError(error); }
  }

  function setFrozen(direction: 'rows' | 'columns', value: number) {
    if (!sheet) return;
    try {
      const previous = sheet.views;
      const xSplit = direction === 'columns' ? value : frozenCols;
      const ySplit = direction === 'rows' ? value : frozenRows;
      commit(
        () => { sheet.views = xSplit || ySplit ? [{ state: 'frozen', xSplit, ySplit }] : [{ state: 'normal' }]; },
        () => { sheet.views = previous; },
        false,
      );
    } catch (error) { reportError(error); }
  }

  function changePageSetup(values: Partial<ExcelJS.PageSetup>) {
    if (!sheet) return;
    try {
      const previous = sheet.pageSetup;
      commit(() => { sheet.pageSetup = { ...previous, ...values }; }, () => { sheet.pageSetup = previous; }, false);
    } catch (error) { reportError(error); }
  }

  function openPrint() {
    if (!sheet || payload.canPrint === false) return;
    try {
      ensureAvailable();
      payload.authorize?.('print');
      const pageSetup = sheet.pageSetup;
      const title = `${payload.title} · ${sheet.name}`;
      const scaleMode = pageSetup.fitToPage ? (pageSetup.fitToHeight === 1 ? 'fit_page' : 'fit_width') : 'custom';
      openPdfDesignerWorkspace({
        fromWorkbook: true,
        title, reportId: payload.reportId, branchId: payload.branchId, canPrint: payload.canPrint, authorize: payload.authorize,
        payload: {
          filename: filename.replace(/\.xlsx$/i, ''),
          orientation: pageSetup.orientation,
          metadata: {
            title,
            branchName: payload.reportPayload?.metadata.branchName,
            status: 'Worksheet preview',
            includeQrCode: false,
            pdfCustomization: {
              paperSize: pageSetup.paperSize === 5 ? 'Legal' : pageSetup.paperSize === 11 ? 'A5' : pageSetup.paperSize === 9 ? 'A4' : 'Letter',
              scaleMode, scalePercent: pageSetup.scale ?? 100, repeatHeaders: true,
              ...(pageSetup.margins ? {
                marginTop: pageSetup.margins.top * 72, marginBottom: pageSetup.margins.bottom * 72,
                marginLeft: pageSetup.margins.left * 72, marginRight: pageSetup.margins.right * 72,
              } : {}),
            },
          },
          tableData: sheetPrintTable(sheet, results),
        },
      });
    } catch (error) { reportError(error); }
  }

  async function operation(task: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setEditError('');
    setNotice('');
    try { await task(); } catch (error) { reportError(error); }
    finally { inFlight.current = false; setBusy(false); }
  }

  function save(kind: 'local' | 'export' | 'external' | 'cloud') {
    if (!session) return;
    void operation(async () => {
      payload.authorize?.('read');
      const bytes = await exportWorkbook(session.book, results);
      if (kind === 'local' && onSaveLocal) {
        await onAction?.('excel_local_save');
        await onSaveLocal(bytes, filename);
        setNotice('Saved to the encrypted workbook vault.');
      } else if (kind === 'external' && onOpenExternal) {
        await onAction?.('excel_open_external');
        await onOpenExternal(bytes, filename);
        setNotice('Opened a workbook copy in Excel.');
      } else if (kind === 'cloud' && onGoogleSheets) {
        await onGoogleSheets(bytes, filename);
        setNotice('Workbook sent to Google Sheets.');
      } else {
        await onAction?.('excel_export');
        fileDownload(bytes, filename);
        setNotice(`Saved ${filename}.`);
      }
      if (kind === 'local' || kind === 'export') setSavedVersion(version);
    });
  }

  function validateSalary() {
    if (!payload.salaryActions || !session) return;
    const actions = payload.salaryActions;
    void operation(async () => {
      const bytes = await exportWorkbook(session.book, results);
      const value = await actions.compare(bytes);
      setComparison({ value, version, bytes });
      setImported(false);
      setPanel('salary');
      if (!value.issues.length && !value.rows.length) setNotice('Workbook inputs match the current ERP draft.');
    });
  }

  function importSalary() {
    if (!payload.salaryActions || !comparison || comparison.version !== version || comparison.value.issues.length || imported) return;
    const actions = payload.salaryActions;
    void operation(async () => {
      await actions.importDraft(comparison.bytes);
      setImported(true);
      setNotice('Validated inputs imported into salary drafts.');
    });
  }

  function openSalaryCopy(file: File) {
    if (!payload.salaryActions) return;
    if (!/\.xlsx$/i.test(file.name)) { reportError('Choose the edited .xlsx salary workbook.'); return; }
    if (dirty && !window.confirm('Replace the current worksheet and its unsaved edits with this workbook?')) return;
    void operation(async () => {
      const loaded = await loadWorkbook({ ...payload, xlsxBytes: undefined, workbook: undefined, sourceFile: file }, () => buildExcelReport(payload.reportPayload!));
      const nextSheet = loaded.book.worksheets.find((tab) => tab.state === 'visible');
      if (!nextSheet) throw new Error('The edited workbook has no visible worksheets.');
      if (payload.editableCells && !loaded.book.worksheets.some((tab) => payload.editableCells?.[tab.name]?.length)) {
        throw new Error('This workbook has no matching editable salary worksheets.');
      }
      const values = calculateWorkbook(loaded.book);
      timeline.current = { edits: [], index: -1, nextVersion: 1, baseVersion: 0 };
      clipboard.current = undefined;
      setResults(values);
      setSession(loaded);
      changeSheet(nextSheet.id);
      setVersion(0);
      setSavedVersion(0);
      setLightProtection(new Set());
      setHighlights({});
      setChart(undefined);
      setComparison(undefined);
      setImported(false);
      setNotice('Opened the edited copy. Validate it before importing.');
    });
  }

  const commandRef = useRef<(command: DocumentWorkspaceCommandName) => void>(() => {});
  commandRef.current = (command) => {
    switch (command) {
      case 'edit': formulaRef.current?.focus(); formulaRef.current?.select(); break;
      case 'undo': moveHistory(-1); break;
      case 'redo': moveHistory(1); break;
      case 'save': save('local'); break;
      case 'save-as': save('export'); break;
      case 'find': setShowFind(true); findRef.current?.focus(); break;
      case 'print':
      case 'switch-pdf': openPrint(); break;
      case 'recalculate':
        try { recalculate(); setNotice('Workbook recalculated.'); setEditError(''); } catch (error) { reportError(error); }
        break;
    }
  };
  useEffect(() => {
    if (!active) return;
    const onCommand = (event: Event) => commandRef.current((event as CustomEvent<{ command: DocumentWorkspaceCommandName }>).detail.command);
    window.addEventListener(DOCUMENT_WORKSPACE_COMMAND_EVENT, onCommand);
    return () => window.removeEventListener(DOCUMENT_WORKSPACE_COMMAND_EVENT, onCommand);
  }, [active]);

  const query = find.trim().toLocaleLowerCase();
  const searchMatches = useMemo(() => {
    const matching: Point[] = [];
    if (!query || !sheet) return matching;
    sheet.eachRow((row) => row.eachCell((cell) => {
      if (displayCell(cell, results).toLocaleLowerCase().includes(query) || (cell.formula && cellInput(cell).toLocaleLowerCase().includes(query))) {
        matching.push({ row: Number(cell.row), col: Number(cell.col) });
      }
    }));
    return matching;
  }, [sheet, query, results, version]);
  const matchingRows = useMemo(() => new Set(searchMatches.map(({ row }) => row)), [searchMatches]);
  const chartData = useMemo(() => {
    if (!chart || !sheet || chart.sheetId !== sheet.id) return undefined;
    const rows: WorkbookChartData[] = [];
    for (let row = chart.range.start.row; row <= chart.range.end.row; row++) {
      const label = cellAt(sheet, { row, col: chart.range.start.col });
      const cell = cellAt(sheet, { row, col: chart.range.start.col + 1 });
      const value = cell?.formula ? formulaResult(cell, results) : cell?.value;
      if (typeof value === 'number' && Number.isFinite(value)) {
        rows.push({ name: label ? displayCell(label, results) : String(row), value });
      }
    }
    return rows;
  }, [chart, sheet, results, version]);

  function findNext() {
    if (!searchMatches.length) return;
    const index = searchMatches.findIndex((point) => samePoint(point, cursor));
    selectCell(searchMatches[(index + 1) % searchMatches.length], false, false);
  }

  if (loadError) return (
    <section className="grid min-h-48 flex-1 place-items-center p-8" role="alert">
      <div className="max-w-md text-center"><p className="font-semibold">Workbook could not be opened</p><p className="mt-1 text-sm text-slate-600">{loadError}</p></div>
    </section>
  );
  if (!session || !sheet) return <p className="p-8 text-sm text-slate-600" role="status">Opening workbook…</p>;

  const selectedReadOnly = selected ? !canEditCell(selected) : !!blockEdits && !blockEdits.has(getAddress(cursor)) || sheetIsProtected(sheet);
  const tabList = session.book.worksheets.filter((tab) => tab.state === 'visible');
  const rowNumbers = axisWindow(rowStart, ROWS_PER_VIEW, frozenRows, MAX_ROWS)
    .filter((row) => !sheet.findRow(row)?.hidden && (!filter || !query || row <= frozenRows || matchingRows.has(row)));
  const columnNumbers = axisWindow(colStart, COLS_PER_VIEW, frozenCols, MAX_COLS).filter((column) => !sheet.getColumn(column).hidden);
  const mergedCells = visibleMergedCells(merges, rowNumbers, columnNumbers);
  const widths = columnNumbers.map((column) => Math.max(72, Math.min(320, Math.round((sheet.getColumn(column).width || 14) * 7 + 12))));
  const lefts = widths.map((_, index) => HEADER_WIDTH + widths.slice(0, index).reduce((total, width) => total + width, 0));
  const choices = cellValidationOptions(sheet, selected?.dataValidation, results);
  const activeMatch = searchMatches.findIndex((point) => samePoint(point, cursor));
  const selectedNumberFormat = NUMBER_FORMATS.some(([, format]) => format === selected?.numFmt) ? selected?.numFmt : 'General';

  return (
    <section aria-label="Excel workspace" className="flex min-h-0 flex-1 flex-col bg-slate-100 text-slate-900">
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-200 bg-slate-100 px-2 py-1">
        <button type="button" className={TOOL} title="Undo" aria-label="Undo" disabled={busy || timeline.current.index < 0} onClick={() => moveHistory(-1)}><Undo2 size={16} /></button>
        <button type="button" className={TOOL} title="Redo" aria-label="Redo" disabled={busy || timeline.current.index + 1 >= timeline.current.edits.length} onClick={() => moveHistory(1)}><Redo2 size={16} /></button>
        <div className="mx-1 h-5 w-px shrink-0 bg-slate-300" />
        <button type="button" className={TOOL} title="Copy selection" aria-label="Copy selection" onClick={() => void navigator.clipboard.writeText(copyText()).catch(reportError)}><ClipboardCopy size={16} /></button>
        <button type="button" className={TOOL} title="Paste from clipboard" aria-label="Paste from clipboard" disabled={busy || selectedReadOnly} onClick={() => void navigator.clipboard.readText().then(pasteText).catch(reportError)}><ClipboardPaste size={16} /></button>
        <button type="button" className={TOOL} onClick={fillDown} disabled={busy || rect.start.row === rect.end.row}>Fill down</button>
        <div className="mx-1 h-5 w-px shrink-0 bg-slate-300" />
        {(['format', 'data', 'layout', 'chart', 'demo'] as const).map((name) => (
          <button key={name} type="button" className={`${TOOL} capitalize aria-pressed:border-emerald-300 aria-pressed:bg-emerald-50 aria-pressed:text-emerald-800`} aria-pressed={panel === name} onClick={() => setPanel(panel === name ? undefined : name)}>{name === 'demo' ? 'Salary demo' : name}</button>
        ))}
        {payload.salaryActions && <>
          <input ref={salaryFileRef} type="file" accept=".xlsx" hidden onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) openSalaryCopy(file);
          }} />
          <button type="button" className={TOOL} disabled={busy} onClick={() => salaryFileRef.current?.click()}><FolderOpen size={15} />Open edited copy</button>
          <button type="button" className={TOOL} disabled={busy} onClick={validateSalary}>Validate &amp; compare draft</button>
        </>}
        <span className="flex-1" />
        <button type="button" className={TOOL} title="Find in worksheet" aria-label="Find in worksheet" onClick={() => setShowFind(!showFind)}><Search size={16} /></button>
        {payload.canPrint !== false && <button type="button" className={TOOL} title="Print worksheet" aria-label="Print worksheet" disabled={busy} onClick={openPrint}><Printer size={16} /></button>}
        {onSaveLocal && <button type="button" className={TOOL} disabled={busy} onClick={() => save('local')}><Save size={15} />Save locally</button>}
        <button type="button" className={TOOL} disabled={busy} onClick={() => save('export')}><Download size={15} />Save XLSX</button>
        {onOpenExternal && <button type="button" className={TOOL} disabled={busy} onClick={() => save('external')}><ExternalLink size={15} />Open in Excel</button>}
        {onGoogleSheets && <button type="button" className={TOOL} disabled={busy} onClick={() => save('cloud')}><CloudUpload size={15} />Google Sheets</button>}
      </div>

      {panel === 'format' && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
          <select aria-label="Number format" className={FIELD} value={selectedNumberFormat} onChange={(event) => styleCells((cell) => { cell.numFmt = event.target.value; })}>
            {NUMBER_FORMATS.map(([label, format]) => <option key={format} value={format}>{label}</option>)}
          </select>
          <select aria-label="Font family" className={FIELD} value={selected?.font?.name ?? 'Calibri'} onChange={(event) => styleCells((cell) => { cell.font = { ...cell.font, name: event.target.value }; })}>
            {[...new Set([selected?.font?.name ?? 'Calibri', 'Calibri', 'Arial', 'Georgia', 'Courier New'])].map((font) => <option key={font}>{font}</option>)}
          </select>
          <select aria-label="Font size" className={FIELD} value={selected?.font?.size ?? 11} onChange={(event) => styleCells((cell) => { cell.font = { ...cell.font, size: Number(event.target.value) }; })}>
            {[...new Set([selected?.font?.size ?? 11, 9, 10, 11, 12, 14, 16, 18, 24])].sort((a, b) => a - b).map((font) => <option key={font}>{font}</option>)}
          </select>
          <button type="button" className={TOOL} aria-pressed={!!selected?.font?.bold} onClick={() => styleCells((cell) => { cell.font = { ...cell.font, bold: !selected?.font?.bold }; })}>Bold</button>
          <label className="flex items-center gap-1 text-xs">Text <input type="color" aria-label="Text colour" defaultValue="#0f172a" onBlur={(event) => { const color = event.target.value; styleCells((cell) => { cell.font = { ...cell.font, color: { argb: `FF${color.slice(1)}` } }; }); }} /></label>
          <label className="flex items-center gap-1 text-xs">Fill <input type="color" aria-label="Fill colour" defaultValue="#dcfce7" onBlur={(event) => { const color = event.target.value; styleCells((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${color.slice(1)}` } }; }); }} /></label>
          <select aria-label="Alignment" className={FIELD} value={selected?.alignment?.horizontal ?? 'general'} onChange={(event) => styleCells((cell) => { cell.alignment = { ...cell.alignment, horizontal: event.target.value as ExcelJS.Alignment['horizontal'] }; })}>
            {['general', 'left', 'center', 'right', 'justify'].map((align) => <option key={align}>{align}</option>)}
          </select>
          <button type="button" className={TOOL} onClick={() => styleCells((cell) => {
            const side = { style: 'thin' as const, color: { argb: 'FF64748B' } };
            cell.border = { top: side, right: side, bottom: side, left: side };
          })}><Grid2X2 size={14} />Borders</button>
        </div>
      )}
      {panel === 'data' && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
          <select aria-label="Validation rule" className={FIELD} value={validationType} onChange={(event) => setValidationType(event.target.value as typeof validationType)}>
            <option value="list">Dropdown list</option><option value="whole">Whole number limits</option><option value="decimal">Decimal limits</option>
          </select>
          <input aria-label={validationType === 'list' ? 'Dropdown choices' : 'Number limits'} className={FIELD} value={validationValues} placeholder={validationType === 'list' ? 'Choice 1, Choice 2' : 'Minimum, maximum'} onChange={(event) => setValidationValues(event.target.value)} />
          <button type="button" className={TOOL} disabled={busy || !!blockEdits} onClick={setValidation}>Apply validation</button>
          <button type="button" className={TOOL} disabled={busy || !!blockEdits} onClick={() => highlightCells('errors')}>Highlight errors</button>
          <button type="button" className={TOOL} disabled={busy || !!blockEdits} onClick={() => highlightCells('negative')}>Highlight negatives</button>
          <button type="button" className={TOOL} aria-pressed={filter} onClick={() => { setFilter(!filter); setShowFind(true); }}><Filter size={14} />Filter by text</button>
          <button type="button" className={TOOL} disabled={busy || !!blockEdits || sheetIsProtected(sheet)} onClick={() => styleCells((cell) => { cell.protection = { ...cell.protection, locked: false }; })}>Unlock selection</button>
          <button type="button" className={TOOL} disabled={busy || !!blockEdits || sheetIsProtected(sheet)} onClick={() => styleCells((cell) => { cell.protection = { ...cell.protection, locked: true }; })}>Lock selection</button>
          <button type="button" className={TOOL} disabled={busy || !!blockEdits} onClick={toggleProtection}><LockKeyhole size={14} />{sheetIsProtected(sheet) ? 'Unprotect sheet' : 'Protect sheet'}</button>
        </div>
      )}
      {panel === 'layout' && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
          <label className="flex items-center gap-1 text-xs">Freeze rows <select className={FIELD} value={frozenRows} onChange={(event) => setFrozen('rows', Number(event.target.value))}>{Array.from({ length: 11 }, (_, index) => <option key={index}>{index}</option>)}</select></label>
          <label className="flex items-center gap-1 text-xs">Freeze columns <select className={FIELD} value={frozenCols} onChange={(event) => setFrozen('columns', Number(event.target.value))}>{Array.from({ length: 9 }, (_, index) => <option key={index}>{index}</option>)}</select></label>
          <select className={FIELD} aria-label="Print orientation" value={sheet.pageSetup.orientation ?? 'portrait'} onChange={(event) => changePageSetup({ orientation: event.target.value as ExcelJS.PageSetup['orientation'] })}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select>
          <select className={FIELD} aria-label="Print paper size" value={sheet.pageSetup.paperSize ?? 1} onChange={(event) => changePageSetup({ paperSize: Number(event.target.value) })}><option value={1}>Letter</option><option value={9}>A4</option><option value={11}>A5</option><option value={5}>Legal</option></select>
          <select className={FIELD} aria-label="Print scaling" value={sheet.pageSetup.fitToPage ? (sheet.pageSetup.fitToHeight === 1 ? 'page' : 'width') : 'actual'} onChange={(event) => changePageSetup({ fitToPage: event.target.value !== 'actual', fitToWidth: 1, fitToHeight: event.target.value === 'page' ? 1 : 0, scale: 100 })}>
            <option value="actual">Actual size</option><option value="width">Fit width</option><option value="page">Fit page</option>
          </select>
          <button type="button" className={TOOL} onClick={() => changePageSetup({ printArea: rangeAddress(rect) })}>Set print area</button>
          {sheet.pageSetup.printArea && <button type="button" className={TOOL} onClick={() => changePageSetup({ printArea: '' })}>Clear {sheet.pageSetup.printArea}</button>}
        </div>
      )}
      {panel === 'chart' && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
          <span className="text-xs text-slate-600">Select labels and values in two adjacent columns.</span>
          {(['bar', 'line', 'pie'] as const).map((type) => (
            <button key={type} type="button" className={`${TOOL} capitalize`} disabled={rect.end.col - rect.start.col !== 1 || rect.end.row - rect.start.row >= 100} onClick={() => setChart({ sheetId: sheet.id, range: rect, type })}><BarChart3 size={14} />{type}</button>
          ))}
          {chart && <button type="button" className={TOOL} onClick={() => setChart(undefined)}>Hide chart</button>}
        </div>
      )}
      {panel === 'demo' && (
        <div className="shrink-0 border-b border-amber-300/60 bg-amber-50/70 px-3 py-2.5 text-xs">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-bold text-[#102D50]">Live Salary Formula Demonstration (Illustrative Auto-Recalculation)</span>
            <button type="button" className={TOOL} onClick={() => setDemoInputs({ basic: 25000, allowances: 5000, days: 30, lwp: 2, otherDed: 1500 })}>Reset example</button>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-9 items-end">
            <label className="flex flex-col gap-0.5 text-[11px]">Basic salary (₹)<input type="number" className={FIELD} value={demoInputs.basic} onChange={(e) => setDemoInputs((d) => ({ ...d, basic: Number(e.target.value) || 0 }))} /></label>
            <label className="flex flex-col gap-0.5 text-[11px]">Allowances (₹)<input type="number" className={FIELD} value={demoInputs.allowances} onChange={(e) => setDemoInputs((d) => ({ ...d, allowances: Number(e.target.value) || 0 }))} /></label>
            <label className="flex flex-col gap-0.5 text-[11px]">Calc days<input type="number" min={1} className={FIELD} value={demoInputs.days} onChange={(e) => setDemoInputs((d) => ({ ...d, days: Math.max(1, Number(e.target.value) || 1) }))} /></label>
            <label className="flex flex-col gap-0.5 text-[11px]">LWP days<input type="number" min={0} className={FIELD} value={demoInputs.lwp} onChange={(e) => setDemoInputs((d) => ({ ...d, lwp: Math.max(0, Number(e.target.value) || 0) }))} /></label>
            <label className="flex flex-col gap-0.5 text-[11px]">Other deductions (₹)<input type="number" min={0} className={FIELD} value={demoInputs.otherDed} onChange={(e) => setDemoInputs((d) => ({ ...d, otherDed: Math.max(0, Number(e.target.value) || 0) }))} /></label>
            <div className="rounded border bg-white px-2 py-1"><div className="text-[10px] text-slate-500">Gross salary</div><div className="font-bold">₹{demoCalc.gross.toLocaleString('en-IN')}</div></div>
            <div className="rounded border bg-white px-2 py-1"><div className="text-[10px] text-slate-500">LWP deduction</div><div className="font-bold text-rose-700">₹{demoCalc.lwpDeduction.toLocaleString('en-IN')}</div></div>
            <div className="rounded bg-[#102D50] px-2 py-1 text-white"><div className="text-[10px] text-[#F8D26A]">Calculated net</div><div className="text-sm font-black">₹{demoCalc.net.toLocaleString('en-IN')}</div></div>
            <div className="rounded border bg-white px-2 py-1 font-mono text-[10px]" title="Equivalent Excel formula">=ROUND(B2+C2-((B2+C2)/D2)*E2-F2,2)</div>
          </div>
        </div>
      )}
      {panel === 'salary' && comparison && (
        <div className="max-h-44 shrink-0 overflow-auto border-b border-slate-300 bg-white p-3 text-xs">
          {comparison.value.issues.length > 0 && <ul className="list-disc space-y-1 pl-4 text-red-800">{comparison.value.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
          {comparison.value.rows.length > 0 && (
            <table className="w-full text-left text-xs">
              <thead><tr className="text-slate-600"><th className="pb-1">Employee</th><th>Field</th><th>ERP draft</th><th>Workbook</th></tr></thead>
              <tbody>{comparison.value.rows.map((row, index) => (
                <tr key={index} className="border-b border-slate-100"><td className="py-1 pr-3">{row.employee}</td><td>{row.field}</td><td>{row.previous ?? '—'}</td><td>{row.proposed ?? '—'}</td></tr>
              ))}</tbody>
            </table>
          )}
          <div className="mt-2 flex items-center gap-2">
            <button type="button" className={TOOL} onClick={importSalary} disabled={busy || imported || comparison.version !== version || !!comparison.value.issues.length || !comparison.value.rows.length}>Import changes into drafts</button>
            {imported && payload.salaryActions?.onApproval && <button type="button" className={TOOL} onClick={payload.salaryActions.onApproval}>Open approval workflow</button>}
            {comparison.version !== version && <span className="text-amber-800">Validate again after editing.</span>}
          </div>
        </div>
      )}

      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-300 bg-white px-3 py-2">
        <form onSubmit={(event) => {
          event.preventDefault();
          const range = parseRange(address);
          if (!range) { reportError('Enter a cell address or range, for example A1 or A1:B5.'); return; }
          setAnchor(range.start);
          selectCell(range.end, true);
        }}>
          <input aria-label="Cell address or selection" className={`${FIELD} w-[6.5rem] font-mono font-semibold`} value={address} onChange={(event) => setAddress(event.target.value)} />
        </form>
        <form className="flex min-w-[14rem] flex-1 items-center gap-2" onSubmit={(event) => {
          event.preventDefault();
          if (updateCells([{ point: cursor, text: formula }])) selectCell({ row: cursor.row + 1, col: cursor.col });
        }}>
          <span className="select-none font-serif text-base font-semibold italic text-emerald-800" aria-hidden="true">ƒx</span>
          <input ref={formulaRef} aria-label="Formula bar" className={`${FIELD} flex-1 font-mono read-only:bg-slate-50`} value={formula} readOnly={selectedReadOnly || busy} onChange={(event) => setFormula(event.target.value)} onKeyDown={(event) => {
            if (event.key === 'Escape') { setFormula(selected ? cellInput(selected) : ''); gridRef.current?.focus(); event.stopPropagation(); }
          }} />
          {choices && !selectedReadOnly && <select aria-label="Choose validated value" className={`${FIELD} max-w-36`} value="" disabled={busy} onChange={(event) => updateCells([{ point: cursor, text: event.target.value }])}><option value="">Choose…</option>{choices.map((choice) => <option key={choice}>{choice}</option>)}</select>}
        </form>
        {showFind && (
          <form className="flex items-center gap-1" onSubmit={(event) => { event.preventDefault(); findNext(); }}>
            <input ref={findRef} aria-label={filter ? 'Filter worksheet rows' : 'Find in worksheet'} className={`${FIELD} w-36`} placeholder={filter ? 'Filter rows' : 'Find in sheet'} value={find} onChange={(event) => { setFind(event.target.value); if (filter) setRowStart(1); }} />
            <button className={TOOL} disabled={!searchMatches.length} type="submit">Next</button>
            {query && <span className="text-xs tabular-nums text-slate-600">{activeMatch < 0 ? searchMatches.length : `${activeMatch + 1} / ${searchMatches.length}`}</span>}
            <button className={TOOL} type="button" onClick={() => { setShowFind(false); setFind(''); setFilter(false); }}>Close</button>
          </form>
        )}
      </div>

      {session.warnings.length > 0 && <p className="shrink-0 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-950">{session.warnings.join(' ')}</p>}
      {editError && <p className="shrink-0 border-b border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-900" role="alert">{editError}</p>}

      <div className="flex min-h-0 flex-1">
        <div ref={gridRef} tabIndex={0} aria-label="Worksheet cells" className="min-w-0 flex-1 overflow-auto bg-slate-50 outline-none" onPointerUp={() => { dragAnchor.current = undefined; }} onPointerLeave={() => { dragAnchor.current = undefined; }} onCopy={(event) => {
          try { event.clipboardData.setData('text/plain', copyText()); event.preventDefault(); }
          catch (error) { reportError(error); }
        }} onPaste={(event) => { event.preventDefault(); pasteText(event.clipboardData.getData('text/plain')); }} onKeyDown={(event) => {
          const steps: Record<string, Point> = { ArrowUp: { row: -1, col: 0 }, ArrowDown: { row: 1, col: 0 }, ArrowLeft: { row: 0, col: -1 }, ArrowRight: { row: 0, col: 1 }, Tab: { row: 0, col: event.shiftKey ? -1 : 1 }, Enter: { row: event.shiftKey ? -1 : 1, col: 0 } };
          const step = steps[event.key];
          if (step && event.key !== 'Tab') {
            event.preventDefault();
            selectCell({ row: cursor.row + step.row, col: cursor.col + step.col }, event.shiftKey && event.key !== 'Enter');
          } else if ((event.key === 'Delete' || event.key === 'Backspace') && !selectedReadOnly) {
            event.preventDefault();
            try { updateCells(cellsInRect(sheet, rect).map((cell) => ({ point: { row: Number(cell.row), col: Number(cell.col) }, text: '' }))); }
            catch (error) { reportError(error); }
          } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && !selectedReadOnly && !busy) {
            event.preventDefault();
            setFormula(event.key);
            formulaRef.current?.focus();
          }
        }}>
          <table role="grid" aria-label={sheet.name} aria-rowcount={MAX_ROWS} aria-colcount={MAX_COLS} className="border-separate border-spacing-0 text-xs tabular-nums" style={{ tableLayout: 'fixed', width: HEADER_WIDTH + widths.reduce((sum, width) => sum + width, 0) }}>
            <colgroup><col style={{ width: HEADER_WIDTH }} />{columnNumbers.map((column, index) => <col key={column} style={{ width: widths[index] }} />)}</colgroup>
            <thead className="sticky top-0 z-30">
              <tr className="h-[26px] bg-slate-100 text-slate-600">
                <th scope="col" className="sticky left-0 z-30 border-b border-r border-slate-300 bg-slate-100" aria-label="Row number" />
                {columnNumbers.map((column, index) => <th scope="col" key={column} className={`border-b border-r border-slate-300 font-medium ${column >= rect.start.col && column <= rect.end.col ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100'}`} style={column <= frozenCols ? { position: 'sticky', left: lefts[index], zIndex: 25 } : undefined}>{columnName(column)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rowNumbers.map((row) => (
                <tr key={row} className="h-[26px]" style={row <= frozenRows ? { position: 'sticky', top: (rowNumbers.filter((item) => item < row).length + 1) * ROW_HEIGHT, zIndex: 20 } : undefined}>
                  <th scope="row" className={`sticky left-0 z-10 border-b border-r border-slate-300 text-center font-medium ${row >= rect.start.row && row <= rect.end.row ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-600'}`}>{row}</th>
                  {columnNumbers.map((col, index) => {
                    const merged = mergedCells.get(row)?.get(col);
                    if (merged === null) return null;
                    const point = merged?.master ?? { row, col };
                    const cell = cellAt(sheet, point);
                    const value = cell ? displayCell(cell, results) : '';
                    const isActive = samePoint(cursor, point);
                    const isSelected = inRect(rect, point);
                    const actual = cell?.formula ? formulaResult(cell, results) : cell?.value;
                    const hasError = !!actual && typeof actual === 'object' && 'error' in actual;
                    const highlighted = highlights[sheet.id]?.some((rule) => inRect(rule.ref, point) && (rule.kind === 'errors' ? hasError : typeof actual === 'number' && actual < 0));
                    const style: React.CSSProperties = {
                      maxWidth: merged ? widths.slice(index, index + merged.colSpan).reduce((sum, width) => sum + width, 0) : widths[index], fontWeight: cell?.font?.bold ? 700 : undefined, fontFamily: cell?.font?.name, fontSize: cell?.font?.size ? `${cell.font.size}pt` : undefined,
                      color: cell?.font?.color?.argb ? `#${cell.font.color.argb.slice(-6)}` : undefined,
                      backgroundColor: isSelected ? undefined : highlighted ? '#fee2e2' : cell?.fill?.type === 'pattern' && cell.fill.fgColor?.argb ? `#${cell.fill.fgColor.argb.slice(-6)}` : undefined,
                      textAlign: ((cell?.alignment?.horizontal as string) === 'general' ? undefined : cell?.alignment?.horizontal as React.CSSProperties['textAlign']) ?? (typeof actual === 'number' ? 'right' : 'left'),
                      borderTopColor: cell?.border?.top?.color?.argb ? `#${cell.border.top.color.argb.slice(-6)}` : undefined,
                      borderRightColor: cell?.border?.right?.color?.argb ? `#${cell.border.right.color.argb.slice(-6)}` : undefined,
                      borderBottomColor: cell?.border?.bottom?.color?.argb ? `#${cell.border.bottom.color.argb.slice(-6)}` : undefined,
                      borderLeftColor: cell?.border?.left?.color?.argb ? `#${cell.border.left.color.argb.slice(-6)}` : undefined,
                      ...(columnNumbers[index + (merged?.colSpan ?? 1) - 1] <= frozenCols ? { position: 'sticky', left: lefts[index], zIndex: 5 } : {}),
                    };
                    return (
                      <td key={col} role="gridcell" aria-selected={isSelected} aria-rowindex={row} aria-colindex={col} rowSpan={merged?.rowSpan} colSpan={merged?.colSpan} data-cell={getAddress(point)} title={value || getAddress(point)}
                        className={`select-none truncate border-b border-r border-slate-200 px-1.5 ${cell?.border?.top ? 'border-t' : ''} ${cell?.border?.left ? 'border-l' : ''} ${isActive ? 'bg-emerald-50 ring-2 ring-inset ring-emerald-600' : isSelected ? 'bg-emerald-50' : 'bg-white'} ${hasError ? 'text-red-800' : 'text-slate-900'}`}
                        style={style}
                        onPointerDown={(event) => {
                          if (event.button !== 0) return;
                          dragAnchor.current = event.shiftKey ? anchor : point;
                          selectCell(point, event.shiftKey);
                        }}
                        onPointerEnter={(event) => { if (dragAnchor.current && event.buttons === 1) setCursor(point); }}
                        onDoubleClick={() => { formulaRef.current?.focus(); formulaRef.current?.select(); }}
                      >{value}</td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {rowNumbers.length === 0 && <p className="p-4 text-sm text-slate-600">No matching rows in this view.</p>}
        </div>
        {chart && chartData && <WorkbookChart type={chart.type} data={chartData} onClose={() => setChart(undefined)} />}
      </div>

      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-t border-slate-300 bg-slate-100 px-2">
        <div role="tablist" aria-label="Worksheets" className="flex min-w-0 shrink items-center gap-1 overflow-x-auto">
          {tabList.map((tab) => (
            <button type="button" role="tab" aria-selected={sheetId === tab.id} className="flex h-8 shrink-0 items-center gap-1 border-b-2 border-transparent px-2.5 text-xs text-slate-700 hover:bg-white aria-selected:border-emerald-700 aria-selected:bg-white aria-selected:font-semibold aria-selected:text-emerald-900" key={tab.id} onClick={() => changeSheet(tab.id)}>
              {tab.name}{sheetIsProtected(tab) && <LockKeyhole size={12} aria-label="Protected" />}
            </button>
          ))}
        </div>
        <button type="button" className={TOOL} title="Add worksheet" aria-label="Add worksheet" disabled={busy || !!blockEdits} onClick={addSheet}><Plus size={15} /></button>
        <span className="flex-1" />
        <button type="button" className={TOOL} disabled={rowStart === 1} onClick={() => { setRowStart(Math.max(1, rowStart - ROWS_PER_VIEW)); gridRef.current?.scrollTo({ top: 0 }); }}>Previous rows</button>
        <button type="button" className={TOOL} disabled={rowStart + ROWS_PER_VIEW > MAX_ROWS} onClick={() => { setRowStart(rowStart + ROWS_PER_VIEW); gridRef.current?.scrollTo({ top: 0 }); }}>Next rows</button>
        <button type="button" className={TOOL} disabled={colStart === 1} onClick={() => { setColStart(Math.max(1, colStart - COLS_PER_VIEW)); gridRef.current?.scrollTo({ left: 0 }); }}>Previous columns</button>
        <button type="button" className={TOOL} disabled={colStart + COLS_PER_VIEW > MAX_COLS} onClick={() => { setColStart(colStart + COLS_PER_VIEW); gridRef.current?.scrollTo({ left: 0 }); }}>Next columns</button>
      </div>
      <footer className="flex shrink-0 flex-wrap gap-x-4 gap-y-0.5 border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-xs tabular-nums text-slate-600">
        <span>{sheet.name} · {rangeAddress(rect)}</span>
        <span>{dirty ? 'Unsaved edits' : 'Workbook ready'}</span>
        {selectedReadOnly && <span className="inline-flex items-center gap-1"><LockKeyhole size={11} />Locked cell</span>}
        {busy && <span role="status">Working…</span>}
        {notice && <span role="status" className="text-emerald-800">{notice}</span>}
      </footer>
    </section>
  );
}
