'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import type { CustomColumnConfig, PdfCustomSettings } from '@/lib/report-designer/template-types';

export const pdfInput = 'h-8 w-full rounded border border-slate-300 bg-white px-2 text-xs text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600';
const miniButton = 'inline-flex h-6 w-6 items-center justify-center rounded text-slate-600 hover:bg-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600 disabled:opacity-30';

export function PdfField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid min-w-0 gap-1 text-xs font-medium text-slate-700">{label}{children}</label>;
}

export function PdfNumberField({ label, value, min = 0, max = 400, step = 1, onChange }: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = React.useState(String(value));
  React.useEffect(() => setDraft(String(value)), [value]);
  return (
    <PdfField label={label}>
      <input className={pdfInput} type="number" value={draft} min={min} max={max} step={step}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          const number = draft.trim() ? Number(draft) : value;
          const next = Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : value;
          setDraft(String(next));
          if (next !== value) onChange(next);
        }}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
      />
    </PdfField>
  );
}

function PdfSelect<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (value: T) => void;
}) {
  return <PdfField label={label}>
    <select className={pdfInput} value={value} onChange={(event) => onChange(event.target.value as T)}>
      {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  </PdfField>;
}

export function PdfCheck({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex items-center gap-2 py-0.5 text-xs font-medium text-slate-700">
    <input type="checkbox" checked={checked} className="h-3.5 w-3.5 accent-sky-700" onChange={(event) => onChange(event.target.checked)} />{label}
  </label>;
}

function PdfSection({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = React.useState(defaultOpen);
  return <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="border-b border-slate-200">
    <summary className="cursor-pointer select-none px-4 py-3 text-xs font-semibold text-slate-900 hover:bg-slate-100 focus-visible:outline-sky-600">{title}</summary>
    <div className="grid gap-3 px-4 pb-4">{children}</div>
  </details>;
}

export function PdfReportSettings({
  settings, columns, hideZeroBalance, hasAuthorizedQr, fallbackTitle, fallbackInstitution,
  update, onColumns, onHideZeroBalance,
}: {
  settings: Partial<PdfCustomSettings>;
  columns: CustomColumnConfig[];
  hideZeroBalance: boolean;
  hasAuthorizedQr: boolean;
  fallbackTitle: string;
  fallbackInstitution: string;
  update: <Key extends keyof PdfCustomSettings>(key: Key, value: PdfCustomSettings[Key]) => void;
  onColumns: (columns: CustomColumnConfig[]) => void;
  onHideZeroBalance: (value: boolean) => void;
}) {
  const [dragged, setDragged] = React.useState<number | null>(null);
  const [selectedColumnIds, setSelectedColumnIds] = React.useState<Set<string>>(new Set());
  const toggleSelectedColumn = (id: string) => setSelectedColumnIds((previous) => {
    const next = new Set(previous);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const applySelectedFormatting = (patch: Partial<CustomColumnConfig>) => {
    if (selectedColumnIds.size === 0) return;
    onColumns(columns.map((column) => selectedColumnIds.has(column.id) ? { ...column, ...patch } : column));
  };
  const mergeSelectedColumns = () => {
    const selectedIndexes = columns
      .map((column, index) => ({ column, index }))
      .filter(({ column }) => selectedColumnIds.has(column.id));
    if (selectedIndexes.length < 2) return;
    const indexes = selectedIndexes.map(({ index }) => index);
    const first = Math.min(...indexes);
    const last = Math.max(...indexes);
    if (indexes.some((index) => index < first || index > last) || !indexes.every((index, offset) => index === first + offset)) return;
    onColumns(columns.map((column, index) => ({
      ...column,
      mergeWithNext: index >= first && index < last ? true : false,
    })));
  };
  const moveColumn = (from: number, to: number) => {
    if (to < 0 || to >= columns.length || from === to) return;
    const next = [...columns];
    const [column] = next.splice(from, 1);
    next.splice(to, 0, column);
    onColumns(next.map((entry, order) => ({ ...entry, order })));
  };
  const changeColumn = (index: number, patch: Partial<CustomColumnConfig>) =>
    onColumns(columns.map((column, idx) => idx === index ? { ...column, ...patch } : column));
  const signatureTitles = settings.signatories?.map((signatory) => signatory.title).join(' | ') ?? '';
  const [breakInput, setBreakInput] = React.useState('');
  const [breakError, setBreakError] = React.useState('');
  React.useEffect(() => setBreakInput(settings.manualPageBreaks?.join(', ') || ''), [settings.manualPageBreaks]);
  return <>
    <PdfSection title="Paper and margins" defaultOpen>
      <div className="grid grid-cols-2 gap-2">
        <PdfSelect label="Paper" value={settings.paperSize || 'A4'}
          options={['A3', 'A4', 'A5', 'Legal', 'Letter', 'Custom'].map((name) => [name as PdfCustomSettings['paperSize'], name] as const)}
          onChange={(value) => update('paperSize', value)} />
        <PdfSelect label="Orientation" value={settings.orientation || 'auto'}
          options={[[ 'auto', 'Automatic' ], [ 'portrait', 'Portrait' ], [ 'landscape', 'Landscape' ]]}
          onChange={(value) => update('orientation', value)} />
        {settings.paperSize === 'Custom' && <>
          <PdfNumberField label="Width (mm)" value={settings.customWidthMm ?? 210} min={50} max={1000} onChange={(value) => update('customWidthMm', value)} />
          <PdfNumberField label="Height (mm)" value={settings.customHeightMm ?? 297} min={50} max={1000} onChange={(value) => update('customHeightMm', value)} />
        </>}
        <PdfSelect label="Scaling" value={settings.scaleMode || 'fit_width'}
          options={[[ 'fit_width', 'Fit width' ], [ 'fit_page', 'Fit page' ], [ 'custom', 'Custom' ]]}
          onChange={(value) => update('scaleMode', value)} />
        {settings.scaleMode === 'custom' &&
          <PdfNumberField label="Scale (%)" value={settings.scalePercent ?? 100} min={25} max={200} onChange={(value) => update('scalePercent', value)} />}
      </div>
      <fieldset className="grid grid-cols-4 gap-1.5">
        <legend className="mb-1.5 text-xs font-medium text-slate-700">Margins (pt)</legend>
        {([
          ['marginTop', 'Top', 20], ['marginRight', 'Right', 40], ['marginBottom', 'Bottom', 50], ['marginLeft', 'Left', 40],
        ] as const).map(([key, label, fallback]) =>
          <PdfNumberField key={key} label={label} value={settings[key] ?? fallback} max={120} onChange={(value) => update(key, value)} />)}
      </fieldset>
    </PdfSection>
    <PdfSection title="Typography and table">
      <div className="grid grid-cols-2 gap-2">
        <PdfSelect label="Font" value={settings.fontFamily || 'gurmukhi'}
          options={[[ 'gurmukhi', 'Gurmukhi' ], [ 'helvetica', 'Helvetica' ], [ 'times', 'Times' ], [ 'courier', 'Courier' ]]}
          onChange={(value) => update('fontFamily', value)} />
        <PdfSelect label="Weight" value={settings.fontWeight || 'normal'}
          options={[[ 'normal', 'Normal' ], [ 'bold', 'Bold' ]]} onChange={(value) => update('fontWeight', value)} />
        <PdfNumberField label="Font size (pt)" value={settings.fontSize ?? 8} min={4} max={30} onChange={(value) => update('fontSize', value)} />
        <PdfNumberField label="Row height (pt)" value={settings.rowHeight ?? 14} min={5} max={100} onChange={(value) => update('rowHeight', value)} />
        <PdfField label="Text color"><input className={pdfInput} type="color" value={settings.fontColor || '#0f172a'}
          onChange={(event) => update('fontColor', event.target.value)} /></PdfField>
        <PdfField label="Border color"><input className={pdfInput} type="color" value={settings.tableBorderColor || '#cbd5e1'}
          onChange={(event) => update('tableBorderColor', event.target.value)} /></PdfField>
        <PdfNumberField label="Border width (pt)" value={settings.tableBorderWidth ?? 0.35} max={4} step={0.05}
          onChange={(value) => update('tableBorderWidth', value)} />
      </div>
      <div className="grid gap-1">
        <PdfCheck label="Wrap text" checked={settings.textWrap !== false} onChange={(value) => update('textWrap', value)} />
        <PdfCheck label="Repeat column headings" checked={settings.repeatHeaders !== false} onChange={(value) => update('repeatHeaders', value)} />
        <PdfCheck label="Hide empty columns" checked={Boolean(settings.hideEmptyColumns)} onChange={(value) => update('hideEmptyColumns', value)} />
        <PdfCheck label="Hide zero-balance rows" checked={hideZeroBalance} onChange={onHideZeroBalance} />
      </div>
      <div>
        <PdfField label="Break before data rows">
          <input className={pdfInput} placeholder="Automatic" value={breakInput}
            onChange={(event) => { setBreakInput(event.target.value); setBreakError(''); }}
            onBlur={() => {
              if (breakInput.trim() && !/^\s*[1-9]\d*(?:\s*,\s*[1-9]\d*)*\s*$/.test(breakInput)) {
                setBreakError('Enter row numbers separated by commas.');
                return;
              }
              const next = breakInput.trim() ? breakInput.split(',').map(Number) : [];
              if (next.length > 100) {
                setBreakError('Enter up to 100 row breaks.');
                return;
              }
              if (next.join(', ') !== (settings.manualPageBreaks?.join(', ') || '')) update('manualPageBreaks', next);
            }}
            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
          />
        </PdfField>
        {breakError && <p className="pt-1 text-xs text-red-700" role="alert">{breakError}</p>}
      </div>
    </PdfSection>
    {columns.length > 0 && <PdfSection title="Columns">
      <div className="grid gap-2">
        {selectedColumnIds.size > 0 && <div className="sticky top-0 z-10 flex flex-wrap items-center gap-1 rounded border border-sky-200 bg-sky-50 p-2">
          <span className="mr-1 text-[11px] font-bold text-sky-900">Selected: {selectedColumnIds.size}</span>
          {(['left', 'center', 'right'] as const).map((align) => <button key={align} type="button" className="rounded border border-sky-200 bg-white px-2 py-1 text-[11px] font-bold capitalize text-sky-900 hover:bg-sky-100"
            onClick={() => applySelectedFormatting({ align })}>{align}</button>)}
          <button type="button" className="rounded border border-sky-200 bg-white px-2 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
            onClick={() => applySelectedFormatting({ wrapText: true })}>Wrap</button>
          <button type="button" className="rounded border border-sky-200 bg-white px-2 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
            onClick={() => applySelectedFormatting({ wrapText: false })}>No wrap</button>
          <label className="flex items-center gap-1 text-[11px] font-bold text-sky-900">Font
            <input type="number" min={4} max={30} className="h-7 w-14 rounded border border-sky-200 px-1 text-right"
              defaultValue={settings.fontSize ?? 8}
              onBlur={(event) => {
                const value = Math.max(4, Math.min(30, Number(event.target.value) || 8));
                applySelectedFormatting({ fontSize: value });
              }} /> pt
          </label>
          <button type="button" className="rounded border border-sky-200 bg-white px-2 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100"
            onClick={mergeSelectedColumns}>Merge cells</button>
        </div>}
        {columns.map((column, index) => (
          <div key={column.id} className="border border-slate-200 bg-white px-2 py-1.5"
            onDragOver={(event) => { if (dragged !== null) event.preventDefault(); }}
            onDrop={(event) => { event.preventDefault(); if (dragged !== null) moveColumn(dragged, index); setDragged(null); }}>
            <div className="flex min-w-0 items-center gap-1">
              <span className="cursor-grab text-slate-400" title="Drag to reorder" draggable
                onDragStart={(event) => { setDragged(index); event.dataTransfer.setData('text/plain', column.id); }}
                onDragEnd={() => setDragged(null)}><GripVertical className="h-4 w-4" /></span>
              <input type="checkbox" aria-label={`Select ${column.customHeader} for formatting`} className="accent-sky-700"
                checked={selectedColumnIds.has(column.id)} onChange={() => toggleSelectedColumn(column.id)} />
              <label className="flex min-w-0 flex-1 items-center gap-1.5" title={column.customHeader}>
                <input type="checkbox" className="accent-sky-700" checked={column.visible}
                  disabled={column.visible && columns.filter((item) => item.visible).length === 1}
                  onChange={(event) => changeColumn(index, { visible: event.target.checked })} />
                <span className="truncate text-xs font-medium text-slate-800">{column.customHeader}</span>
              </label>
              <button className={miniButton} type="button" disabled={index === 0} title="Move up"
                aria-label={`Move ${column.customHeader} up`} onClick={() => moveColumn(index, index - 1)}><ArrowUp className="h-3.5 w-3.5" /></button>
              <button className={miniButton} type="button" disabled={index === columns.length - 1} title="Move down"
                aria-label={`Move ${column.customHeader} down`} onClick={() => moveColumn(index, index + 1)}><ArrowDown className="h-3.5 w-3.5" /></button>
            </div>
            {column.visible && <div className="mt-1 grid grid-cols-2 gap-2">
              <PdfField label="Width weight">
                <input className="h-8 w-full accent-sky-700" type="range" min={1} max={Math.max(100, column.width)}
                  defaultValue={column.width} key={column.width} title={String(column.width)}
                  onPointerUp={(event) => changeColumn(index, { width: Number(event.currentTarget.value) })}
                  onKeyUp={(event) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) changeColumn(index, { width: Number(event.currentTarget.value) }); }} />
              </PdfField>
              <PdfSelect label="Alignment" value={column.align}
                options={[[ 'left', 'Left' ], [ 'center', 'Center' ], [ 'right', 'Right' ], [ 'justified', 'Justified' ]]}
                onChange={(value) => changeColumn(index, { align: value })} />
              <PdfNumberField label="Font size (pt)" value={column.fontSize ?? settings.fontSize ?? 8} min={4} max={30}
                onChange={(value) => changeColumn(index, { fontSize: value })} />
              <div className="flex flex-col gap-1 pt-1">
                <PdfCheck label="Wrap text" checked={column.wrapText !== false}
                  onChange={(value) => changeColumn(index, { wrapText: value })} />
                <PdfCheck label="Merge with next" checked={Boolean(column.mergeWithNext)}
                  onChange={(value) => {
                    const isLast = index === columns.length - 1;
                    if (isLast && value) return;
                    changeColumn(index, { mergeWithNext: value });
                  }} />
              </div>
            </div>}
          </div>
        ))}
      </div>
    </PdfSection>}
    <PdfSection title="Header and footer">
      <PdfCheck label="Institution header" checked={settings.showHeader !== false} onChange={(value) => update('showHeader', value)} />
      <PdfField label="Institution name">
        <input className={pdfInput} value={settings.schoolName ?? fallbackInstitution} maxLength={160}
          onChange={(event) => update('schoolName', event.target.value)} />
      </PdfField>
      <PdfField label="Report title">
        <input className={pdfInput} value={settings.reportTitle ?? fallbackTitle} maxLength={160}
          onChange={(event) => update('reportTitle', event.target.value)} />
      </PdfField>
      <PdfCheck label="Show institution logo" checked={Boolean(settings.showLogo)} onChange={(value) => update('showLogo', value)} />
      {settings.showLogo && <PdfField label="Logo URL (PNG or JPEG)">
        <input className={pdfInput} value={settings.logoUrl || ''} placeholder="https://…" maxLength={1500}
          onChange={(event) => update('logoUrl', event.target.value)} />
      </PdfField>}
      <PdfCheck label="Footer" checked={settings.showFooter !== false} onChange={(value) => update('showFooter', value)} />
      <PdfCheck label="Page numbers" checked={settings.showPageNumber !== false} onChange={(value) => update('showPageNumber', value)} />
      <PdfField label="Footer text"><input className={pdfInput} value={settings.customFooterText || ''} maxLength={160}
        onChange={(event) => update('customFooterText', event.target.value)} /></PdfField>
      <PdfField label="Signature area labels (separate with |)">
        <input className={pdfInput} placeholder="Prepared by | Approved by" defaultValue={signatureTitles} key={signatureTitles} maxLength={200}
          onBlur={(event) => {
            if (event.target.value === signatureTitles) return;
            update('signatories', event.target.value.split('|').map((title) => title.trim()).filter(Boolean).slice(0, 8)
              .map((title, index) => ({ id: `layout-signature-${index}`, title, showSignatureLine: true })));
          }} />
      </PdfField>
      <PdfField label="Stamp area label"><input className={pdfInput} value={settings.stampText || ''} maxLength={60}
        onChange={(event) => update('stampText', event.target.value)} /></PdfField>
      {hasAuthorizedQr && <PdfCheck label="Show verification QR" checked={settings.qrCodeEnabled !== false} onChange={(value) => update('qrCodeEnabled', value)} />}
    </PdfSection>
    <PdfSection title="Watermark">
      <div className="flex flex-wrap gap-1">
        {['Draft', 'Approved', 'Confidential'].map((watermark) => (
          <button className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-sky-100" type="button"
            key={watermark} onClick={() => update('watermarkText', watermark)}>{watermark}</button>
        ))}
      </div>
      <PdfField label="Watermark text"><input className={pdfInput} value={settings.watermarkText || ''} maxLength={80}
        onChange={(event) => update('watermarkText', event.target.value)} /></PdfField>
      <PdfNumberField label="Opacity (%)" value={Math.round((settings.watermarkOpacity ?? 0.1) * 100)} max={100}
        onChange={(value) => update('watermarkOpacity', value / 100)} />
    </PdfSection>
  </>;
}
