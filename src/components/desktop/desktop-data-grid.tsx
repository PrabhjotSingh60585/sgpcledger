'use client';

import * as React from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { ArrowUpDown, Columns3, Copy, Download, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export type GridRecordState = 'draft' | 'pending' | 'posted' | 'approved' | 'readonly';

export interface DesktopDataGridProps<TData extends { id?: string; status?: string }> {
  moduleId: string;
  userId?: string;
  data: TData[];
  columns: ColumnDef<TData, any>[];
  getRowId?: (row: TData, index: number) => string;
  getRowEditState?: (row: TData) => GridRecordState;
  totalServerCount?: number;
  isLoading?: boolean;
  errorMessage?: string | null;
  restrictedMessage?: string | null;
  emptyMessage?: string;
  searchPlaceholder?: string;
  onRowSelect?: (row: TData) => void;
  onRowActivate?: (row: TData) => void;
  selectedRowId?: string | null;
  onExportAuthorized?: (rows: TData[]) => void;
  enableVirtualSlice?: boolean;
  maxHeightClass?: string;
  summaryFooter?: React.ReactNode;
}

const VIRTUAL_WINDOW_STEP = 150;

/**
 * Reusable Desktop 5.1 Data Grid built on `@tanstack/react-table` v8 (Foundation 10):
 * - Sticky header & summary footer distinguishing loaded rows vs server totals
 * - Per-user, per-module column visibility persisted locally
 * - Roving keyboard focus (ArrowUp/ArrowDown/Enter) + Ctrl+C cell/row copy
 * - Visual badge distinction between editable Drafts and read-only Posted/Approved rows
 */
export function DesktopDataGrid<TData extends { id?: string; status?: string }>({
  moduleId,
  userId = 'default',
  data,
  columns,
  getRowId,
  getRowEditState,
  totalServerCount,
  isLoading = false,
  errorMessage = null,
  restrictedMessage = null,
  emptyMessage = 'No records match the current branch and financial year filters.',
  searchPlaceholder = 'Filter register rows...',
  onRowSelect,
  onRowActivate,
  selectedRowId,
  onExportAuthorized,
  enableVirtualSlice = true,
  maxHeightClass = 'max-h-[460px]',
  summaryFooter,
}: DesktopDataGridProps<TData>) {
  const storageKey = `sgpc_grid_cols_v51_${userId}_${moduleId}`;

  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = React.useState('');
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as VisibilityState) : {};
    } catch {
      return {};
    }
  });
  const [focusedRowId, setFocusedRowId] = React.useState<string | null>(null);
  const [renderLimit, setRenderLimit] = React.useState<number>(VIRTUAL_WINDOW_STEP);
  const [scrollTop, setScrollTop] = React.useState<number>(0);
  const [copiedNote, setCopiedNote] = React.useState<string>('');
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    try {
      window.localStorage?.setItem(storageKey, JSON.stringify(columnVisibility));
    } catch {}
  }, [columnVisibility, storageKey]);

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      globalFilter,
      columnVisibility,
    },
    getRowId: (row, index) => (getRowId ? getRowId(row, index) : String(row.id || index)),
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const allRows = table.getRowModel().rows;
  const ROW_ESTIMATE_PX = 34;
  const VIRTUAL_OVERSCAN = 12;
  const useWindowedVirtual = Boolean(enableVirtualSlice && allRows.length > 100);
  const startIdx = useWindowedVirtual ? Math.max(0, Math.floor(scrollTop / ROW_ESTIMATE_PX) - VIRTUAL_OVERSCAN) : 0;
  const endIdx = useWindowedVirtual
    ? Math.min(allRows.length, startIdx + 40 + VIRTUAL_OVERSCAN * 2)
    : (enableVirtualSlice ? Math.min(allRows.length, renderLimit) : allRows.length);
  const visibleRows = allRows.slice(startIdx, endIdx);
  const topSpacerPx = useWindowedVirtual ? startIdx * ROW_ESTIMATE_PX : 0;
  const bottomSpacerPx = useWindowedVirtual ? Math.max(0, (allRows.length - endIdx) * ROW_ESTIMATE_PX) : 0;
  const focusedLogicalIndex = focusedRowId ? allRows.findIndex((r) => r.id === focusedRowId) : -1;

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (!enableVirtualSlice) return;
    const el = e.currentTarget;
    if (useWindowedVirtual) {
      setScrollTop(el.scrollTop);
    } else if (el.scrollTop + el.clientHeight >= el.scrollHeight - 80 && renderLimit < allRows.length) {
      setRenderLimit((prev) => Math.min(allRows.length, prev + VIRTUAL_WINDOW_STEP));
    }
  };

  const focusLogicalRow = (nextIdx: number) => {
    const row = allRows[nextIdx];
    if (!row) return;
    setFocusedRowId(row.id);
    onRowSelect?.(row.original);
    if (useWindowedVirtual && scrollContainerRef.current && (nextIdx < startIdx || nextIdx >= endIdx)) {
      const targetScroll = Math.max(0, nextIdx * ROW_ESTIMATE_PX - ROW_ESTIMATE_PX * 4);
      scrollContainerRef.current.scrollTop = targetScroll;
      setScrollTop(targetScroll);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!allRows.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusLogicalRow(Math.min(allRows.length - 1, Math.max(0, focusedLogicalIndex + 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      focusLogicalRow(Math.max(0, focusedLogicalIndex <= 0 ? 0 : focusedLogicalIndex - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      focusLogicalRow(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      focusLogicalRow(allRows.length - 1);
    } else if (e.key === 'Enter' && focusedLogicalIndex >= 0 && allRows[focusedLogicalIndex]) {
      e.preventDefault();
      onRowActivate?.(allRows[focusedLogicalIndex].original);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && focusedLogicalIndex >= 0 && allRows[focusedLogicalIndex]) {
      const selectedRow = allRows[focusedLogicalIndex];
      const text = selectedRow
        .getVisibleCells()
        .map((c) => String(c.getValue() ?? ''))
        .join('\t');
      navigator.clipboard?.writeText(text).catch(() => {});
      setCopiedNote('Copied row');
      setTimeout(() => setCopiedNote(''), 1500);
    }
  };

  if (restrictedMessage) {
    return (
      <div className="sgpc-desktop-panel border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
        {restrictedMessage}
      </div>
    );
  }

  return (
    <div
      className="sgpc-desktop-panel border border-slate-200 bg-white flex flex-col overflow-hidden"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label={`${moduleId} data register`}
    >
      {/* Compact Grid Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-50 border-b border-slate-200">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
          <Input
            value={globalFilter ?? ''}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder={searchPlaceholder}
            className="h-7 pl-7 text-xs rounded-[2px]"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {copiedNote && (
            <Badge variant="outline" className="text-[10px] border-emerald-300 text-emerald-700 bg-emerald-50">
              <Copy className="h-2.5 w-2.5 mr-1" /> {copiedNote}
            </Badge>
          )}
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[11px] rounded-[2px]">
                <Columns3 className="h-3.5 w-3.5 mr-1" /> Columns
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-52 p-2 text-xs">
              <div className="font-semibold text-[11px] text-slate-500 mb-1.5">Visible Columns</div>
              <div className="space-y-1 max-h-60 overflow-y-auto">
                {table.getAllLeafColumns().map((col) => (
                  <label key={col.id} className="flex items-center gap-2 cursor-pointer py-0.5">
                    <input
                      type="checkbox"
                      checked={col.getIsVisible()}
                      onChange={col.getToggleVisibilityHandler()}
                    />
                    <span className="truncate">{String(col.columnDef.header || col.id)}</span>
                  </label>
                ))}
              </div>
            </PopoverContent>
          </Popover>
          {onExportAuthorized && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2 text-[11px] rounded-[2px]"
              onClick={() => onExportAuthorized(allRows.map((r) => r.original))}
            >
              <Download className="h-3.5 w-3.5 mr-1" /> Export ({allRows.length})
            </Button>
          )}
        </div>
      </div>

      {/* Scrollable Table Container with Sticky Header */}
      <div ref={scrollContainerRef} className={cn('overflow-auto flex-1', maxHeightClass)} onScroll={handleScroll}>
        {errorMessage ? (
          <div className="p-4 text-xs text-rose-700 bg-rose-50">{errorMessage}</div>
        ) : isLoading ? (
          <div className="p-6 text-center text-xs text-slate-500">Loading register records...</div>
        ) : allRows.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">{emptyMessage}</div>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-300 text-[11px] font-bold text-slate-700">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((header) => (
                    <th
                      key={header.id}
                      onClick={header.column.getCanSort() ? header.column.getToggleSortingHandler() : undefined}
                      className={cn(
                        'px-2.5 py-1.5 whitespace-nowrap select-none border-r border-slate-200 last:border-r-0',
                        header.column.getCanSort() && 'cursor-pointer hover:bg-slate-200/70'
                      )}
                    >
                      <span className="inline-flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getCanSort() && <ArrowUpDown className="h-3 w-3 opacity-45" />}
                      </span>
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-slate-200">
              {topSpacerPx > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={Math.max(1, table.getVisibleLeafColumns().length)} style={{ height: `${topSpacerPx}px`, padding: 0, border: 0 }} />
                </tr>
              )}
              {visibleRows.map((row) => {
                const editState = getRowEditState ? getRowEditState(row.original) : undefined;
                const isSelected =
                  (selectedRowId && row.id === selectedRowId) || (focusedRowId !== null && row.id === focusedRowId);
                return (
                  <tr
                    key={row.id}
                    onClick={() => {
                      setFocusedRowId(row.id);
                      onRowSelect?.(row.original);
                    }}
                    onDoubleClick={() => onRowActivate?.(row.original)}
                    aria-selected={Boolean(isSelected)}
                    data-record-state={editState || 'readonly'}
                    className={cn(
                      'cursor-pointer transition-colors h-[var(--desktop-row-height,32px)]',
                      isSelected ? 'bg-[#E6F0FA] outline outline-1 outline-[#0E7490]' : 'hover:bg-slate-50',
                      editState === 'draft' && 'bg-amber-50/35'
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        className="px-2.5 py-1 border-r border-slate-100 last:border-r-0 align-middle"
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                );
              })}
              {bottomSpacerPx > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={Math.max(1, table.getVisibleLeafColumns().length)} style={{ height: `${bottomSpacerPx}px`, padding: 0, border: 0 }} />
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Sticky Provenance & Totals Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1 bg-slate-100 border-t border-slate-300 text-[11px] text-slate-700">
        <div className="flex items-center gap-3 tabular-nums">
          <span>
            Showing <strong>{visibleRows.length}</strong> of <strong>{allRows.length}</strong> loaded rows
            {typeof totalServerCount === 'number' && totalServerCount !== allRows.length
              ? ` (Server total: ${totalServerCount})`
              : ''}
          </span>
          {!useWindowedVirtual && enableVirtualSlice && renderLimit < allRows.length && (
            <button
              type="button"
              className="text-sky-700 underline font-semibold"
              onClick={() => setRenderLimit((prev) => prev + VIRTUAL_WINDOW_STEP)}
            >
              Load more rows
            </button>
          )}
        </div>
        {summaryFooter && <div className="flex items-center gap-3 font-semibold tabular-nums">{summaryFooter}</div>}
      </div>
    </div>
  );
}
