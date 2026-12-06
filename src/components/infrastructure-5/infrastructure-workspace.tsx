'use client';

import * as React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Info, PanelRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DesktopDataGrid } from '@/components/desktop/desktop-data-grid';
import { CommandRibbon } from '@/components/infrastructure-5/command-ribbon';
import { cn } from '@/lib/utils';
import {
  INFRASTRUCTURE_WORKSPACES,
  buildSyntheticRecords,
  formatColumnValue,
  isStale,
  type InfrastructureWorkspace,
  type SyntheticColumn,
  type SyntheticRecord,
} from '@/lib/infrastructure-5/workspaces';

const RISK_CLASSES: Record<string, string> = {
  Low: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  Moderate: 'border-amber-300 bg-amber-50 text-amber-900',
  High: 'border-orange-300 bg-orange-50 text-orange-900',
  Critical: 'border-rose-300 bg-rose-50 text-rose-900',
};

const STATE_CLASSES: Record<string, string> = {
  Draft: 'border-slate-300 bg-slate-100 text-slate-700',
  'Pending verification': 'border-sky-300 bg-sky-50 text-sky-800',
  Verified: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  'Needs evidence': 'border-amber-300 bg-amber-50 text-amber-900',
  Closed: 'border-slate-300 bg-white text-slate-600',
};

/** Semantic colour is always paired with the text label, never used alone. */
function ToneChip({ value, tone }: { value: string; tone: 'risk' | 'state' }) {
  const palette = tone === 'risk' ? RISK_CLASSES : STATE_CLASSES;
  return (
    <Badge
      variant="outline"
      className={cn('rounded-[2px] border px-1.5 py-0 text-[10px] font-semibold', palette[value] ?? 'border-slate-300 bg-white text-slate-700')}
    >
      {value}
    </Badge>
  );
}

function cellRenderer(column: SyntheticColumn) {
  return ({ getValue }: { getValue: () => unknown }) => {
    const value = getValue();
    if (column.type === 'status') return <ToneChip value={String(value)} tone="state" />;
    if (column.type === 'risk') return <ToneChip value={String(value)} tone="risk" />;
    return (
      <span className={cn('block truncate', column.type === 'code' && 'font-mono text-[10.5px] tracking-tight')}>
        {formatColumnValue(column, value)}
      </span>
    );
  };
}

function InspectorRow({ label, value, withheldReason }: { label: string; value: React.ReactNode; withheldReason?: string }) {
  return (
    <div className="rounded-[2px] border border-slate-200 bg-white px-2.5 py-1.5">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-0.5 text-xs font-medium text-slate-900">
        {withheldReason ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
            Withheld — {withheldReason}
          </span>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

export function InfrastructureWorkspacePrototype() {
  const [workspaceId, setWorkspaceId] = React.useState(INFRASTRUCTURE_WORKSPACES[0].id);
  const workspace = React.useMemo(
    () => INFRASTRUCTURE_WORKSPACES.find((item) => item.id === workspaceId) ?? INFRASTRUCTURE_WORKSPACES[0],
    [workspaceId],
  );

  const [variant, setVariant] = React.useState(0);
  const [rows, setRows] = React.useState<SyntheticRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [filter, setFilter] = React.useState('');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [helpOpen, setHelpOpen] = React.useState(false);
  const [inspectorOpen, setInspectorOpen] = React.useState(true);

  React.useEffect(() => {
    setLoading(true);
    setSelectedId(null);
    setFilter('');
    const timer = window.setTimeout(() => {
      setRows(buildSyntheticRecords(workspace, variant));
      setLoading(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [workspace, variant]);

  const filteredRows = React.useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      Object.entries(row).some(([key, value]) => key !== 'id' && String(value).toLowerCase().includes(needle)),
    );
  }, [rows, filter]);

  const selected = React.useMemo(
    () => filteredRows.find((row) => row.id === selectedId) ?? filteredRows[0] ?? null,
    [filteredRows, selectedId],
  );

  const columns = React.useMemo<ColumnDef<SyntheticRecord, any>[]>(
    () =>
      workspace.columns.map((column) => ({
        id: column.key,
        accessorKey: column.key,
        header: column.label,
        cell: cellRenderer(column),
      })),
    [workspace],
  );

  const exportRows = React.useCallback(() => {
    if (!filteredRows.length) return;
    const header = workspace.columns.map((column) => column.label);
    const body = filteredRows.map((row) =>
      workspace.columns.map((column) => {
        const value = row[column.key];
        return column.restricted ? 'withheld' : String(value ?? '');
      }),
    );
    const csv = [header, ...body]
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `infrastructure-5-${workspace.id}-sample.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, [filteredRows, workspace]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F1') {
        event.preventDefault();
        setHelpOpen(true);
      } else if (event.key === 'F5') {
        event.preventDefault();
        setVariant((prev) => prev + 1);
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'e') {
        event.preventDefault();
        exportRows();
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        const input = document.getElementById('infrastructure-5-search') as HTMLInputElement | null;
        input?.focus();
        input?.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exportRows]);

  const staleSelected = selected ? isStale(selected) : false;

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-2 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#0E7490]">
            SGPC Ledger / Infrastructure 5.0
          </div>
          <h1 className="mt-0.5 text-[22px] font-bold leading-tight text-[#0A1D37]">{workspace.title}</h1>
          <p className="text-[13px] text-slate-600">{workspace.strap}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge variant="outline" className="rounded-[2px] border-amber-300 bg-amber-50 text-[10px] font-semibold text-amber-900">
            Design prototype · synthetic data
          </Badge>
          <span className="text-[11px] text-slate-500">{workspace.layout}</span>
        </div>
      </div>

      <CommandRibbon
        workspace={workspace}
        onWorkspaceChange={setWorkspaceId}
        filter={filter}
        onFilterChange={setFilter}
        onRefresh={() => setVariant((prev) => prev + 1)}
        onExport={exportRows}
        onHelp={() => setHelpOpen(true)}
        exportDisabledReason={filteredRows.length ? undefined : 'No rows match the current filter'}
      />

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-12">
        <section className="lg:col-span-8 xl:col-span-9">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-[11px] font-black uppercase tracking-wide text-slate-600">
              {workspace.title} register
            </h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setInspectorOpen((prev) => !prev)}
              className="h-7 gap-1 rounded-[2px] text-[11px] lg:hidden"
            >
              <PanelRight className="h-3.5 w-3.5" /> Inspector
            </Button>
          </div>
          {loading ? (
            <div className="space-y-1 border border-slate-200 bg-white p-2" aria-busy="true" aria-live="polite">
              <div className="h-6 w-full animate-pulse bg-slate-100" />
              {Array.from({ length: 12 }).map((_, index) => (
                <div key={index} className="h-5 w-full animate-pulse bg-slate-50" />
              ))}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="border border-dashed border-slate-300 bg-white px-4 py-10 text-center">
              <p className="text-sm font-semibold text-slate-700">No records match “{filter}”</p>
              <p className="mt-1 text-xs text-slate-500">
                Clear the filter to return to the full sample register. Empty states are part of the design contract.
              </p>
              <Button type="button" variant="outline" size="sm" className="mt-3 h-7 rounded-[2px] text-[11px]" onClick={() => setFilter('')}>
                Clear filter
              </Button>
            </div>
          ) : (
            <DesktopDataGrid
              moduleId={`infrastructure-5-${workspace.id}`}
              data={filteredRows}
              columns={columns}
              getRowId={(row) => row.id}
              selectedRowId={selected?.id ?? null}
              onRowSelect={(row) => setSelectedId(row.id)}
              onExportAuthorized={exportRows}
              maxHeightClass="max-h-[calc(100vh-360px)] min-h-[280px]"
            />
          )}
        </section>

        <aside
          className={cn(
            'lg:col-span-4 xl:col-span-3',
            inspectorOpen ? 'block' : 'hidden lg:block',
          )}
          aria-label="Record inspector"
        >
          <div className="mb-1 flex items-center justify-between">
            <h2 className="text-[11px] font-black uppercase tracking-wide text-slate-600">Record inspector</h2>
            {selected && (
              <span className="font-mono text-[10px] text-slate-500">{selected.id}</span>
            )}
          </div>
          {selected ? (
            <div className="space-y-2 border border-slate-200 bg-slate-50/70 p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <ToneChip value={selected.status} tone="state" />
                {staleSelected && (
                  <Badge variant="outline" className="rounded-[2px] border-amber-400 bg-amber-50 px-1.5 py-0 text-[10px] font-semibold text-amber-900">
                    Stale evidence
                  </Badge>
                )}
              </div>
              <dl className="space-y-1.5">
                {workspace.columns.map((column) => (
                  <InspectorRow
                    key={column.key}
                    label={column.label}
                    value={formatColumnValue(column, selected[column.key])}
                    withheldReason={
                      column.restricted
                        ? 'role-scoped field, withheld in this workspace'
                        : undefined
                    }
                  />
                ))}
                <InspectorRow label="Last verified" value={formatColumnValue({ key: 'lastVerified', label: 'Last verified', type: 'date' }, selected.lastVerified)} />
              </dl>
              <div className="rounded-[2px] border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Acceptance gate</div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-800">{workspace.acceptance}</p>
              </div>
              <div className="rounded-[2px] border border-slate-200 bg-white px-2.5 py-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Source</div>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-800">
                  Institutional portal maintains this record; Principal or delegated specialist verifies the evidence.
                  Head Office access is department-scoped.
                </p>
              </div>
            </div>
          ) : (
            <div className="border border-dashed border-slate-300 bg-white px-3 py-6 text-center text-[11px] text-slate-500">
              Select a row to inspect it.
            </div>
          )}
        </aside>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border border-slate-200 bg-slate-100 px-2 py-1 text-[11px] text-slate-700">
        <span>
          <strong className="tabular-nums">{filteredRows.length}</strong> of{' '}
          <strong className="tabular-nums">{rows.length}</strong> sample records
        </span>
        <span>{workspace.inspectorFields.length} inspector fields</span>
        <span className="flex items-center gap-1 text-slate-600">
          <Info className="h-3 w-3" /> Prototype data — no institutional record is read or written
        </span>
        <span className="ml-auto text-[10px] text-slate-500">Keyboard: ↑ ↓ select · Enter open · Ctrl+F filter · F5 refresh · F1 help</span>
      </div>

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{workspace.title} — design contract</DialogTitle>
            <DialogDescription>Infrastructure 5.0 professional UI addendum, workspace specification.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Layout</div>
              <p>{workspace.layout}</p>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Primary workflow</div>
              <p>{workspace.workflow.join(' → ')}</p>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Inspector and register fields</div>
              <p>{workspace.inspectorFields.join(', ')}</p>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Acceptance gate</div>
              <p>{workspace.acceptance}</p>
            </div>
            <p className="border-t border-slate-200 pt-2 text-xs text-slate-600">
              New, Edit and Verify stay disabled until this workspace is connected to an authorised server command with
              permission checks, server validation and an audit event. No placeholder action is enabled.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
