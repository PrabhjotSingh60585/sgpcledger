'use client';

import * as React from 'react';
import { ChevronLast, Search } from 'lucide-react';
import {
  findPreviewCells, parsePreviewAddress, previewAxis, previewColumnName, type PreviewCell, type PreviewSheet,
} from './spreadsheet-preview-data';

const ROW_HEIGHT = 28;
const COLUMN_WIDTH = 156;
const ROW_HEADER = 64;
const COLUMN_HEADER = 28;
const FIELD = 'h-8 rounded border border-slate-300 bg-white px-2 text-xs text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-600';
const BUTTON = `${FIELD} inline-flex items-center gap-1.5 font-medium hover:bg-sky-50 disabled:opacity-50`;

export function SpreadsheetFilePreview({ sheets, sheetIndex, onSheetChange, disabled, t }: {
  sheets: PreviewSheet[];
  sheetIndex: number;
  onSheetChange: (index: number) => void;
  disabled: boolean;
  t: (english: string, punjabi: string) => string;
}) {
  const viewport = React.useRef<HTMLDivElement>(null);
  const [area, setArea] = React.useState({ top: 0, left: 0, width: 800, height: 600 });
  const [query, setQuery] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [selected, setSelected] = React.useState<PreviewCell | null>(null);
  const [message, setMessage] = React.useState('');
  const [finding, setFinding] = React.useState(false);
  const search = React.useRef<{ query: string; matches: IterableIterator<PreviewCell | null> } | null>(null);
  const searchJob = React.useRef<AbortController | null>(null);
  const pendingJump = React.useRef<PreviewCell | null>(null);
  const sheet = sheets[sheetIndex];
  const range = sheet?.range;
  const rowCount = range ? range.e.r - range.s.r + 1 : 0;
  const columnCount = range ? range.e.c - range.s.c + 1 : 0;

  const updateViewport = React.useCallback(() => {
    const element = viewport.current;
    if (element) setArea({ top: element.scrollTop, left: element.scrollLeft, width: element.clientWidth, height: element.clientHeight });
  }, []);

  React.useLayoutEffect(() => {
    const element = viewport.current;
    if (!element || !range) return;
    const target = pendingJump.current;
    element.scrollTo(target?.sheetIndex === sheetIndex ? {
      top: (target.r - range.s.r) * ROW_HEIGHT,
      left: (target.c - range.s.c) * COLUMN_WIDTH,
    } : { top: 0, left: 0 });
    pendingJump.current = null;
    updateViewport();
    const observer = new ResizeObserver(updateViewport);
    observer.observe(element);
    return () => observer.disconnect();
  }, [range, sheetIndex, updateViewport]);

  React.useEffect(() => () => searchJob.current?.abort(), []);

  function chooseCell(point: PreviewCell, scroll = false) {
    setSelected(point);
    setAddress(`${previewColumnName(point.c)}${point.r + 1}`);
    setMessage('');
    if (point.sheetIndex !== sheetIndex) {
      pendingJump.current = point;
      onSheetChange(point.sheetIndex);
    } else if (scroll && range) {
      viewport.current?.scrollTo({ top: (point.r - range.s.r) * ROW_HEIGHT, left: (point.c - range.s.c) * COLUMN_WIDTH });
    }
  }

  function goToCell(event: React.FormEvent) {
    event.preventDefault();
    const target = parsePreviewAddress(address);
    if (!range || !target || target.r < range.s.r || target.r > range.e.r || target.c < range.s.c || target.c > range.e.c) {
      setMessage(t('Enter a cell within this worksheet’s used range.', 'ਇਸ ਸ਼ੀਟ ਦੀ ਵਰਤੀ ਹੋਈ ਸੀਮਾ ਵਿੱਚ ਸੈੱਲ ਦਰਜ ਕਰੋ।'));
      return;
    }
    chooseCell({ ...target, sheetIndex }, true);
  }

  async function findNext(event: React.FormEvent) {
    event.preventDefault();
    const term = query.trim();
    if (!term || searchJob.current) return;
    const job = new AbortController();
    searchJob.current = job;
    setFinding(true);
    setMessage('');
    try {
      let wrapped = search.current?.query !== term;
      if (!search.current || wrapped) search.current = { query: term, matches: findPreviewCells(sheets, term) };
      while (!job.signal.aborted) {
        const result = search.current.matches.next();
        if (result.done) {
          if (wrapped) break;
          wrapped = true;
          search.current.matches = findPreviewCells(sheets, term);
          continue;
        }
        if (result.value) {
          chooseCell(result.value, true);
          return;
        }
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
      if (!job.signal.aborted) setMessage(t('No matching cells in this workbook.', 'ਇਸ ਵਰਕਬੁੱਕ ਵਿੱਚ ਕੋਈ ਮੇਲ ਨਹੀਂ ਮਿਲਿਆ।'));
    } finally {
      searchJob.current = null;
      if (!job.signal.aborted) setFinding(false);
    }
  }

  const rows = previewAxis(area.top, area.height - COLUMN_HEADER, rowCount, ROW_HEIGHT);
  const columns = previewAxis(area.left, area.width - ROW_HEADER, columnCount, COLUMN_WIDTH);
  const selection = selected?.sheetIndex === sheetIndex ? selected : null;
  const selectedValue = selection ? sheet.readCell(selection.r, selection.c) : '';

  return <section className="flex min-h-0 flex-1 flex-col bg-slate-100 text-slate-900">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-300 bg-slate-50 px-3 py-2">
      <label className="flex items-center gap-2 text-xs font-medium">
        {t('Worksheet', 'ਵਰਕਸ਼ੀਟ')}
        <select className={`${FIELD} max-w-44`} value={sheetIndex} disabled={disabled || finding} onChange={(event) => {
          onSheetChange(Number(event.currentTarget.value));
          setSelected(null);
          setAddress('');
          setMessage('');
        }}>
          {sheets.map(({ name }, index) => <option key={name} value={index}>{name}</option>)}
        </select>
      </label>
      <form className="flex items-center gap-1.5" onSubmit={findNext}>
        <input aria-label={t('Search workbook', 'ਵਰਕਬੁੱਕ ਵਿੱਚ ਖੋਜੋ')} placeholder={t('Search workbook', 'ਵਰਕਬੁੱਕ ਵਿੱਚ ਖੋਜੋ')}
          className={`${FIELD} w-36`} value={query} disabled={disabled || finding} onChange={(event) => { search.current = null; setQuery(event.target.value); }} />
        <button className={BUTTON} disabled={disabled || finding || !query.trim()}>
          <Search className="h-3.5 w-3.5" aria-hidden="true" />{finding ? t('Searching…', 'ਖੋਜ ਜਾਰੀ ਹੈ…') : t('Find next', 'ਅਗਲਾ ਲੱਭੋ')}
        </button>
      </form>
      <form className="flex items-center gap-1.5" onSubmit={goToCell}>
        <input aria-label={t('Cell address', 'ਸੈੱਲ ਪਤਾ')} placeholder="A1" className={`${FIELD} w-20 uppercase`} value={address}
          disabled={disabled || !range} onChange={(event) => setAddress(event.target.value)} />
        <button className={BUTTON} disabled={disabled || !range}>{t('Go to cell', 'ਸੈੱਲ ਤੇ ਜਾਓ')}</button>
      </form>
      <button type="button" className={BUTTON} disabled={disabled || !range} onClick={() => range && chooseCell({ ...range.e, sheetIndex }, true)}>
        <ChevronLast className="h-3.5 w-3.5" aria-hidden="true" />{t('Last cell', 'ਆਖਰੀ ਸੈੱਲ')}
      </button>
      <span className="ml-auto text-xs tabular-nums text-slate-600">{rowCount.toLocaleString()} {t('rows', 'ਕਤਾਰਾਂ')} · {columnCount.toLocaleString()} {t('columns', 'ਕਾਲਮ')}</span>
    </div>
    {(message || selection) && <div role="status" className="max-h-24 overflow-auto whitespace-pre-wrap break-words border-b border-slate-200 bg-white px-3 py-1.5 text-xs">
      {message || (selection && <><strong className="mr-2 tabular-nums">{previewColumnName(selection.c)}{selection.r + 1}</strong>{selectedValue}</>)}
    </div>}
    {range ? <div ref={viewport} className="relative min-h-0 flex-1 overflow-auto overscroll-contain" onScroll={updateViewport}
      tabIndex={0} aria-label={t('Scroll worksheet', 'ਵਰਕਸ਼ੀਟ ਸਕ੍ਰੋਲ ਕਰੋ')}>
      <div role="table" aria-label={sheet.name} aria-rowcount={rowCount + 1} aria-colcount={columnCount + 1}
        className="relative bg-white" style={{ width: ROW_HEADER + columnCount * COLUMN_WIDTH, height: COLUMN_HEADER + rowCount * ROW_HEIGHT }}>
        <div role="row" aria-rowindex={1} className="sticky top-0 z-20 border-b border-slate-300 bg-slate-100" style={{ height: COLUMN_HEADER }}>
          <div role="columnheader" aria-colindex={1} className="sticky left-0 z-10 h-full border-r border-slate-300 bg-slate-200" style={{ width: ROW_HEADER }} />
          {columns.map((column) => <div key={column} role="columnheader" aria-colindex={column + 2}
            className="absolute inset-y-0 grid place-items-center border-r border-slate-300 text-xs font-semibold text-slate-600"
            style={{ left: ROW_HEADER + column * COLUMN_WIDTH, width: COLUMN_WIDTH }}>{previewColumnName(range.s.c + column)}</div>)}
        </div>
        {rows.map((row) => <div key={row} role="row" aria-rowindex={row + 2}
          className={`absolute inset-x-0 ${row % 2 ? 'bg-slate-50' : 'bg-white'}`} style={{ top: COLUMN_HEADER + row * ROW_HEIGHT, height: ROW_HEIGHT }}>
          <div role="rowheader" aria-colindex={1} className="sticky left-0 z-10 grid h-full place-items-center border-b border-r border-slate-300 bg-slate-100 text-xs tabular-nums text-slate-600"
            style={{ width: ROW_HEADER }}>{range.s.r + row + 1}</div>
          {columns.map((column) => {
            const point = { sheetIndex, r: range.s.r + row, c: range.s.c + column };
            const value = sheet.readCell(point.r, point.c);
            const current = selection?.r === point.r && selection?.c === point.c;
            return <div key={column} role="cell" aria-colindex={column + 2} title={value} onClick={() => chooseCell(point)}
              className={`absolute inset-y-0 cursor-default truncate border-b border-r border-slate-200 px-2 py-1 text-xs leading-5 tabular-nums ${current ? 'bg-sky-100 ring-2 ring-inset ring-sky-600' : ''}`}
              style={{ left: ROW_HEADER + column * COLUMN_WIDTH, width: COLUMN_WIDTH }}>{value}</div>;
          })}
        </div>)}
      </div>
    </div> : <p className="m-auto p-8 text-sm text-slate-600">{t('This sheet is empty.', 'ਇਹ ਸ਼ੀਟ ਖਾਲੀ ਹੈ।')}</p>}
  </section>;
}
