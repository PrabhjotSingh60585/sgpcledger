'use client';

import * as React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
  getFilteredRowModel,
} from '@tanstack/react-table';
import { Input } from '../ui/input';
import { cn } from '@/lib/utils';

const DEFAULT_PAGE_SIZE = 10;

interface PartiesTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  isLoading?: boolean;
  noResultsMessage?: string;
  onRowClick?: (row: TData) => void;
  selectedRowId?: string;
  hideSearch?: boolean;
  /** Optional controlled column visibility state from the parent */
  columnVisibility?: VisibilityState;
  /** Called when internal column visibility changes (only used when uncontrolled) */
  onColumnVisibilityChange?: (state: VisibilityState) => void;
  /** How many rows to show initially. Defaults to 10. Pass Infinity to show all. */
  pageSize?: number;
}

export function PartiesTable<TData, TValue>({
  columns,
  data,
  isLoading,
  noResultsMessage = 'No parties found.',
  onRowClick,
  selectedRowId,
  hideSearch = false,
  columnVisibility: externalVisibility,
  onColumnVisibilityChange,
  pageSize = DEFAULT_PAGE_SIZE,
}: PartiesTableProps<TData, TValue>) {
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = React.useState('');
  const [internalVisibility, setInternalVisibility] = React.useState<VisibilityState>({});
  const [visibleCount, setVisibleCount] = React.useState(pageSize);

  // Use controlled visibility if provided, otherwise use internal state
  const columnVisibility = externalVisibility ?? internalVisibility;
  const setColumnVisibility = (updater: VisibilityState | ((old: VisibilityState) => VisibilityState)) => {
    const next = typeof updater === 'function' ? updater(columnVisibility) : updater;
    if (externalVisibility === undefined) {
      setInternalVisibility(next);
    }
    onColumnVisibilityChange?.(next);
  };

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    onSortingChange: setSorting,
    getSortedRowModel: getSortedRowModel(),
    onGlobalFilterChange: setGlobalFilter,
    getFilteredRowModel: getFilteredRowModel(),
    onColumnVisibilityChange: setColumnVisibility as any,
    state: {
      sorting,
      globalFilter,
      columnVisibility,
    },
  });

  const allRows = table.getRowModel().rows;
  const visibleRows = allRows.slice(0, visibleCount);
  const hasMore = visibleCount < allRows.length;

  // Reset visible count when data/filter changes
  React.useEffect(() => {
    setVisibleCount(pageSize);
  }, [data, globalFilter, pageSize]);

  return (
    <div>
      {!hideSearch && (
        <div className="py-4">
          <Input
            placeholder="Search all columns..."
            value={globalFilter ?? ''}
            onChange={(event) => setGlobalFilter(event.target.value)}
            className="max-w-sm"
          />
        </div>
      )}
      <div className="w-full overflow-x-auto">
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    return (
                      <TableHead key={header.id}>
                        {header.isPlaceholder
                          ? null
                          : flexRender(
                              header.column.columnDef.header,
                              header.getContext()
                            )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isLoading ? (
                  <TableRow>
                      <TableCell colSpan={columns.length} className="h-24 text-center">
                      Loading...
                      </TableCell>
                  </TableRow>
              ) : visibleRows.length ? (
                visibleRows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() && 'selected'}
                    onClick={() => onRowClick?.(row.original)}
                    className={cn(
                        onRowClick && "cursor-pointer hover:bg-muted/50 transition-colors",
                        selectedRowId === (row.original as any).id && "bg-muted font-medium"
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={columns.length} className="h-24 text-center">
                    {noResultsMessage}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Show More / Show Less controls */}
      {allRows.length > pageSize && (
        <div className="flex items-center justify-between mt-4 px-1">
          <span className="text-[11px] font-bold text-muted-foreground">
            Showing {Math.min(visibleCount, allRows.length)} of {allRows.length} records
          </span>
          <div className="flex items-center gap-2">
            {hasMore && (
              <button
                type="button"
                onClick={() => setVisibleCount((v) => v + pageSize)}
                className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider border border-primary/30 text-primary hover:bg-primary/10 transition-all shadow-sm"
              >
                Show More ({Math.min(pageSize, allRows.length - visibleCount)} more)
              </button>
            )}
            {visibleCount > pageSize && (
              <button
                type="button"
                onClick={() => setVisibleCount(pageSize)}
                className="h-9 px-4 rounded-xl text-xs font-black uppercase tracking-wider border border-muted-foreground/20 text-muted-foreground hover:bg-muted/40 transition-all shadow-sm"
              >
                Collapse
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
