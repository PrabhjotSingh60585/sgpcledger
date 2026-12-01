'use client';

import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Workbook, type WorkbookInstance } from '@fortune-sheet/react';
import type { Sheet } from '@fortune-sheet/core';
import { transformExcelToFortune, transformFortuneToExcel } from '@corbe30/fortune-excel/dist/common/Transform';
import { IFileType } from '@corbe30/fortune-excel/dist/common/ICommon';
import '@fortune-sheet/react/dist/index.css';
import { Button } from '@/components/ui/button';
import { spreadsheetCompatibility } from './spreadsheet-compatibility';

type Native = {
  spreadsheetAction?: (action: string, options: object) => Promise<{ok: boolean; error?: string; handle?: string; bytes?: Uint8Array; sheets?: {id:string;name:string}[]}>;
};

export default function SpreadsheetEditor({source, dirty, onPreview}: {
  source: File; dirty: MutableRefObject<boolean>; onPreview: (file: File) => void;
}) {
  const ref = useRef<WorkbookInstance>(null);
  const [sheets, setSheets] = useState<Sheet[]>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [handle, setHandle] = useState('');
  const [online, setOnline] = useState<{id:string; name:string}[]>([]);
  const [sheetId, setSheetId] = useState('');
  const connection = useRef('');
  const native = (window as Window & {electronAPI?: Native}).electronAPI?.spreadsheetAction;
  const base = source.name.replace(/\.[^.]+$/, '');
  useEffect(() => {
    let active = true;
    async function load() {
      const reason = await spreadsheetCompatibility(source);
      if (reason) throw new Error(reason);
      let file = source;
      if (/\.(csv|tsv)$/i.test(file.name)) {
        const xlsx = await import('xlsx');
        const book = xlsx.read(await file.text(), {type:'string', raw:true, FS:/\.tsv$/i.test(file.name) ? '\t' : ','});
        file = new File([xlsx.write(book, {type:'array', bookType:'xlsx'})], 'table.xlsx');
      }
      await transformExcelToFortune(file, (next: Sheet[]) => { if (active) setSheets(next); }, () => {}, ref);
    }
    void load().catch(e => { if (active) setMessage(e instanceof Error ? e.message : 'Workbook could not be opened.'); });
    return () => { active = false; if(connection.current) void native?.('close', {handle:connection.current}); };
  }, [source, native]);
  useEffect(() => {
    const preventLoss = (event: BeforeUnloadEvent) => { if (dirty.current) event.preventDefault(); };
    window.addEventListener('beforeunload', preventLoss);
    return () => window.removeEventListener('beforeunload', preventLoss);
  }, [dirty]);
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try { await task(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Operation failed.'); }
    finally { setBusy(false); }
  }
  async function save(format: IFileType, preview = false) {
    if (!ref.current) return;
    const blob = await transformFortuneToExcel(ref, format, false);
    const file = new File([blob], base + '-edited.' + format, {type:blob.type});
    if (preview) { onPreview(file); return; }
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    if (format === IFileType.XLSX) dirty.current = false;
  }
  async function call(action:string, options:object = {}) {
    const result = await native?.(action, {handle, ...options});
    if (!result?.ok) throw new Error(result?.error || 'Desktop operation unavailable.');
    return result;
  }
  return <section className="flex h-full min-h-96 flex-col bg-white" aria-label="Spreadsheet editor"
    onKeyDownCapture={event => {
      if ((event.ctrlKey || event.metaKey) && ['s','p'].includes(event.key.toLowerCase())) {
        event.preventDefault(); event.stopPropagation();
        void run(() => save(IFileType.XLSX, event.key.toLowerCase() === 'p'));
      }
    }}>
    <div className="flex flex-wrap items-center gap-2 border-b p-2">
      {sheets && <>
        <Button size="sm" disabled={busy} onClick={() => run(() => save(IFileType.XLSX))}>Save XLSX copy</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => save(IFileType.CSV))}>Export CSV</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => save(IFileType.XLSX,true))}>Print preview</Button>
      </>}
      {native && <>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => run(async () => {
          await call('excel',{name:source.name, bytes:new Uint8Array(await source.arrayBuffer())});
          setMessage('Opened a separate copy. Select the saved workbook in File Preview to review changes.');
        })}>Open original in Excel</Button>
        {!handle ? <Button size="sm" variant="outline" disabled={busy} onClick={() => run(async () => {
          const result = await call('connect');
          connection.current = result.handle || ''; setHandle(connection.current); setOnline(result.sheets || []);
        })}>Connect Google Sheets</Button> : <>
          <Button size="sm" disabled={busy} onClick={() => run(async () => {
            if (!window.confirm('Upload a separate copy of '+source.name+' to the connected Google Drive account?')) return;
            const blob = ref.current ? await transformFortuneToExcel(ref,IFileType.XLSX,false) : source;
            const result = await call('upload',{name:base, bytes:new Uint8Array(await blob.arrayBuffer()), mime:ref.current ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : source.type, filename:source.name});
            setOnline(result.sheets || []); setSheetId(result.sheets?.[0]?.id || '');
          })}>Upload copy to Sheets</Button>
          <select aria-label="Google spreadsheet" value={sheetId} onChange={e => setSheetId(e.target.value)}><option value="">Choose a spreadsheet</option>{online.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <Button size="sm" disabled={busy || !sheetId} onClick={() => run(async () => { await call('open',{id:sheetId}); })}>Open in Sheets</Button>
          <Button size="sm" disabled={busy || !sheetId} onClick={() => run(async () => {
            if (dirty.current && !window.confirm('Discard unsaved edits and review the Google Sheets version?')) return;
            const result = await call('export',{id:sheetId});
            if(result.bytes) onPreview(new File([new Uint8Array(result.bytes).buffer],(online.find(s => s.id === sheetId)?.name || base)+'-from-sheets.xlsx'));
          })}>Retrieve XLSX</Button>
          <Button size="sm" disabled={busy} onClick={() => run(async () => {await call('disconnect');connection.current='';setHandle('');setOnline([]);setSheetId('');})}>Disconnect</Button>
        </>}
      </>}
    </div>
    {message && <p role="status" className="p-2 text-sm">{message}</p>}
    {sheets ? <div className="relative min-h-0 flex-1"><Workbook ref={ref} data={sheets} onOp={() => { dirty.current = true; }}/></div> : !message && <p className="p-3">Opening workbook...</p>}
  </section>;
}
