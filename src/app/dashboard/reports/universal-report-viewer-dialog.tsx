'use client';

import * as React from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, ExternalLink, FileSpreadsheet, FileText, Printer, RefreshCw, Sliders } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useData } from '@/context/data-context';
import type { ReportDefinition, ReportCustomizationTemplate } from '@/lib/report-designer/template-types';
import { getReportTemplate } from '@/lib/report-designer/template-store';
import { generateUniversalReportData } from '@/lib/reporting/universal-report-data-adapter';
import { UNIVERSAL_REPORT_PROVIDERS } from '@/lib/reporting/universal-report-providers';
import { getReportLinkage, getReportSourceHref } from '@/lib/reporting/report-linkage-registry';
import { useReportContext } from '@/lib/reporting/report-context';
import { isElectronDesktopRuntime } from '@/lib/desktop-preferences';
import { getNextDesktopGridRowIndex, shouldHandleDesktopGridKeyboardTarget } from '@/lib/desktop-grid-keyboard';
import { canOpenProductionReport, getReportInstitutionIds, resolveReportInstitutionScope } from '@/lib/reporting/report-permission-engine';
import { formatReportDate, formatReportPercentage, resolveAuthenticatedBranchName } from '@/lib/reporting/report-formatters';
import { createReportSnapshot, snapshotToReportPayload, type ReportSnapshot, type ReportSnapshotFilters } from '@/lib/reporting/report-snapshot';
import type { ReportColumn } from '@/lib/reporting/report-types';

type WorkspaceAction = 'pdf' | 'excel' | 'print';
const PAGE_SIZE = 100;

interface UniversalReportViewerDialogProps {
  report: ReportDefinition;
  isOpen: boolean;
  financialYear: string;
  requestedAction?: WorkspaceAction;
  onClose: () => void;
  onOpenDesigner?: (reportId: string) => void;
  onGenerated?: (report: ReportSnapshot) => void;
}

function formatCell(value: string | number | boolean | null | undefined, column: ReportColumn) {
  if (value == null) return '–';
  if (column.type === 'currency' && typeof value === 'number') {
    return value.toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
  }
  if (column.type === 'date') return formatReportDate(value);
  if (column.type === 'percentage' && typeof value === 'number') return formatReportPercentage(value);
  return String(value);
}

export function UniversalReportViewerDialog({
  report, isOpen, financialYear, requestedAction, onClose, onOpenDesigner, onGenerated,
}: UniversalReportViewerDialogProps) {
  const context = useData();
  const { exportPdf, exportExcel } = useReportContext();
  const [requestedBranch, setRequestedBranch] = React.useState<string>();
  const [search, setSearch] = React.useState('');
  const deferredSearch = React.useDeferredValue(search);
  const [zeroBalanceOverride, setZeroBalanceOverride] = React.useState<boolean>();
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [sort, setSort] = React.useState<ReportSnapshotFilters['sort']>();
  const [revision, setRevision] = React.useState(0);
  const [page, setPage] = React.useState(0);
  const [focusedRowIndex, setFocusedRowIndex] = React.useState(-1);
  const reportRowsRef = React.useRef<HTMLDivElement>(null);
  const [opening, setOpening] = React.useState(false);
  const [autoOpenStarted, setAutoOpenStarted] = React.useState(false);

  const linkage = getReportLinkage(report.id);
  const sourceHref = getReportSourceHref(report.id);
  const provider = UNIVERSAL_REPORT_PROVIDERS[report.id as keyof typeof UNIVERSAL_REPORT_PROVIDERS];
  const canRead = canOpenProductionReport({ id: report.id }, context);
  const canPrint = canOpenProductionReport({ id: report.id }, context, 'print');
  const scope = resolveReportInstitutionScope(context, requestedBranch, provider?.supportsConsolidation);
  const institution = resolveAuthenticatedBranchName(context.currentUserProfile, context.branches, scope.branchId, 'Select an institution', context.allUsers);
  const selectableBranches = getReportInstitutionIds(context);
  const templateKey = scope.allowed && canRead ? `${context.currentUser?.uid}/${report.id}/${scope.branchId ?? ''}/${revision}` : '';
  const [templateState, setTemplateState] = React.useState<{ key: string; template?: ReportCustomizationTemplate; error?: string }>();
  const template = templateState?.key === templateKey ? templateState.template : undefined;
  React.useEffect(() => {
    if (!isOpen || !templateKey) return;
    let active = true;
    getReportTemplate(report.id, scope.branchId).then((next) => {
      if (active) setTemplateState({ key: templateKey, template: next });
    }, () => {
      if (active) setTemplateState({ key: templateKey, error: 'The report template could not be loaded. Refresh to retry.' });
    });
    return () => { active = false; };
  }, [isOpen, report.id, scope.branchId, templateKey]);

  const reportData = React.useMemo(() => {
    if (!isOpen || !scope.allowed || !canRead || !provider) return undefined;
    return generateUniversalReportData(report.id, context, {
      branchId: scope.branchId, financialYear,
      dateRange: provider.period === 'financial-year' && (from || to) ? { from: from || undefined, to: to || undefined } : undefined,
    });
  }, [isOpen, scope.allowed, scope.branchId, canRead, report.id, context, financialYear, provider, revision, from, to]);
  const institutionIdsKey = JSON.stringify(scope.institutionIds);
  const hideZeroBalance = zeroBalanceOverride ?? template?.hideZeroBalance ?? false;
  const snapshotInput = React.useMemo(() => {
    if (!template || !linkage || !provider || !reportData || reportData.state === 'not-implemented' || reportData.state === 'source-unavailable') return undefined;
    return {
      reportId: report.id,
      sourceFunctionId: linkage.sourceFunctionId,
      institutionIds: JSON.parse(institutionIdsKey) as string[],
      filters: {
        branchId: scope.branchId,
        financialYear: provider.period === 'current' ? 'Current records' : financialYear,
        search: deferredSearch,
        hideZeroBalance,
        dateRange: provider.period === 'financial-year' && (from || to) ? { from: from || undefined, to: to || undefined } : undefined,
        sort,
      },
      columns: reportData.columns,
      rows: reportData.rows,
      sourceRecordIds: reportData.sourceRecordIds,
      warnings: reportData.warnings,
      templateVersion: String(template.version),
    };
  }, [template, linkage, provider, reportData, report.id, institutionIdsKey, scope.branchId, financialYear, deferredSearch, hideZeroBalance, from, to, sort]);
  const [snapshotState, setSnapshotState] = React.useState<{ input: typeof snapshotInput; snapshot?: ReportSnapshot; error?: string }>();
  const activeSnapshotState = snapshotState?.input === snapshotInput ? snapshotState : undefined;
  const snapshot = activeSnapshotState?.snapshot;
  React.useEffect(() => {
    if (!snapshotInput) return;
    let active = true;
    createReportSnapshot(snapshotInput).then((next) => {
      if (!active) return;
      setSnapshotState({ input: snapshotInput, snapshot: next });
      onGenerated?.(next);
    }, () => {
      if (active) setSnapshotState({ input: snapshotInput, error: 'The report snapshot could not be generated. Refresh to retry.' });
    });
    return () => { active = false; };
  }, [snapshotInput, onGenerated]);

  const canOpen = canRead && scope.allowed && Boolean(snapshot && template && snapshot.validationStatus === 'passed' && search === deferredSearch);
  const openWorkspace = React.useCallback(async (action: WorkspaceAction) => {
    if (!canOpen || !template || !snapshot || (action === 'print' && !canPrint)) return;
    setOpening(true);
    const payload = snapshotToReportPayload(snapshot, { title: report.title, subtitle: report.description, branchName: institution.name, branchCode: institution.code, branchAddress: institution.address });
    const options = { branchId: scope.branchId, templateOverride: template, openInWorkspace: true, action: action === 'print' ? 'print' as const : 'read' as const };
    try {
      if (action === 'excel') await exportExcel(payload, options);
      else await exportPdf(payload, options);
    } finally {
      setOpening(false);
    }
  }, [canOpen, canPrint, template, snapshot, report.title, report.description, institution.name, institution.code, institution.address, scope.branchId, exportExcel, exportPdf]);
  React.useEffect(() => {
    if (!requestedAction || !canOpen || autoOpenStarted) return;
    setAutoOpenStarted(true);
    void openWorkspace(requestedAction);
  }, [requestedAction, canOpen, autoOpenStarted, openWorkspace]);

  const pageCount = Math.max(1, Math.ceil((snapshot?.recordCount ?? 0) / PAGE_SIZE));
  const activePage = Math.min(page, pageCount - 1);
  const visibleRows = snapshot?.rows.slice(activePage * PAGE_SIZE, (activePage + 1) * PAGE_SIZE) ?? [];
  React.useEffect(() => { setFocusedRowIndex(-1); }, [snapshot?.snapshotId]);
  React.useEffect(() => {
    if (!isElectronDesktopRuntime() || focusedRowIndex < 0) return;
    reportRowsRef.current?.querySelector<HTMLElement>(`[data-report-row-index="${focusedRowIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [focusedRowIndex, activePage]);
  const handleReportRowsKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!isElectronDesktopRuntime() || !shouldHandleDesktopGridKeyboardTarget(event.target as HTMLElement)) return;
    const rowCount = snapshot?.rows.length ?? 0;
    const rowHeight = reportRowsRef.current?.querySelector('tbody tr')?.getBoundingClientRect().height ?? 32;
    const pageStep = Math.max(1, Math.floor((reportRowsRef.current?.clientHeight ?? 320) / Math.max(1, rowHeight)));
    const next = getNextDesktopGridRowIndex(event.key, focusedRowIndex, rowCount, pageStep);
    if (next === null) return;
    event.preventDefault();
    setFocusedRowIndex(next);
    setPage(Math.floor(next / PAGE_SIZE));
  };
  const error = (!canRead ? 'You do not have permission to open this report.' : undefined) ||
    (templateState?.key === templateKey ? templateState.error : undefined) || activeSnapshotState?.error ||
    (reportData?.state === 'source-unavailable' ? reportData.warnings?.join(' ') || 'The source records are unavailable. Refresh to retry.' : undefined) ||
    (reportData?.state === 'not-implemented' || !provider ? 'This report has no active data provider.' : undefined);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[92vh] max-w-6xl flex-col gap-0 overflow-hidden p-0">
        <div className="space-y-4 border-b p-5 pr-10">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl space-y-1">
              <div className="text-xs font-medium text-muted-foreground">{report.moduleName}</div>
              <DialogTitle className="text-xl">{report.title}</DialogTitle>
              <DialogDescription>{report.description}</DialogDescription>
            </div>
            <div className="flex flex-wrap gap-1">
              <Button size="sm" disabled={!canOpen || opening} onClick={() => void openWorkspace('pdf')}><FileText className="mr-1.5 h-4 w-4" />PDF preview</Button>
              <Button size="sm" variant="outline" disabled={!canOpen || opening} onClick={() => void openWorkspace('excel')}><FileSpreadsheet className="mr-1.5 h-4 w-4" />Excel workspace</Button>
              {canPrint && <Button size="sm" variant="outline" disabled={!canOpen || opening} onClick={() => void openWorkspace('print')}><Printer className="mr-1.5 h-4 w-4" />Print preview</Button>}
              <Button size="icon" variant="ghost" aria-label="Refresh report" disabled={opening || !canRead} onClick={() => setRevision((value) => value + 1)}><RefreshCw className="h-4 w-4" /></Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {canRead && selectableBranches.length > 1 ? (
              <Select value={scope.branchId ?? ''} onValueChange={(value) => { setRequestedBranch(value); setPage(0); }}>
                <SelectTrigger className="h-8 w-56" aria-label="Institution"><SelectValue placeholder="Select institution" /></SelectTrigger>
                <SelectContent>{selectableBranches.map((id) => <SelectItem key={id} value={id}>{resolveAuthenticatedBranchName(context.currentUserProfile, context.branches, id, id, context.allUsers).name}</SelectItem>)}</SelectContent>
              </Select>
            ) : scope.allowed ? <span className="text-xs font-medium">{institution.name}</span> : null}
            <Badge variant="outline">{provider?.period === 'current' ? 'Current records' : `FY ${financialYear}`}</Badge>
            <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search report rows" aria-label="Search report rows" className="h-8 min-w-40 flex-1" />
            {reportData?.columns.some((column) => /balance|outstanding/i.test(column.id)) && (
              <Label className="flex items-center gap-2 text-xs"><Checkbox checked={hideZeroBalance} onCheckedChange={(checked) => { setZeroBalanceOverride(checked === true); setPage(0); }} />Hide zero balances</Label>
            )}
            {snapshot && <Badge variant="secondary">{snapshot.recordCount.toLocaleString()} records</Badge>}
          </div>
          {canRead && provider?.period === 'financial-year' && (
            <div className="flex flex-wrap items-center gap-3">
              <Label className="flex items-center gap-2 text-xs">From<Input type="date" className="h-8 w-auto" value={from} onChange={(event) => { setFrom(event.target.value); setPage(0); }} /></Label>
              <Label className="flex items-center gap-2 text-xs">To<Input type="date" className="h-8 w-auto" value={to} onChange={(event) => { setTo(event.target.value); setPage(0); }} /></Label>
              {(from || to) && <Button size="sm" variant="ghost" onClick={() => { setFrom(''); setTo(''); setPage(0); }}>Clear dates</Button>}
            </div>
          )}
        </div>

        {snapshot?.warnings.length ? <div role="status" className="flex gap-2 border-b bg-amber-500/10 px-5 py-3 text-sm"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{snapshot.warnings.join(' ')}</span></div> : null}
        <div ref={reportRowsRef} className="min-h-36 flex-1 overflow-auto" onKeyDown={handleReportRowsKeyDown} role={isElectronDesktopRuntime() ? 'region' : undefined} aria-label={isElectronDesktopRuntime() ? `${report.title} report rows` : undefined} aria-keyshortcuts={isElectronDesktopRuntime() ? 'ArrowUp ArrowDown PageUp PageDown Home End' : undefined} tabIndex={isElectronDesktopRuntime() ? 0 : undefined}>
          {snapshot && visibleRows.length ? (
            <Table className="text-xs">
              <TableHeader className="sticky top-0 bg-muted">
                <TableRow>{snapshot.columns.map((column) => {
                  const direction = sort?.columnId === column.id ? sort.direction : undefined;
                  const SortIcon = direction === 'ascending' ? ArrowUp : direction === 'descending' ? ArrowDown : ArrowUpDown;
                  return <TableHead key={column.id} aria-sort={direction} className="whitespace-nowrap" style={{ textAlign: column.align === 'justified' ? 'left' : column.align }}>
                    <button type="button" aria-label={`Sort by ${column.header}${direction === 'ascending' ? ', currently ascending' : direction === 'descending' ? ', currently descending' : ''}`} className="inline-flex items-center gap-1 py-2" onClick={() => {
                      setSort(direction === 'descending' ? undefined : { columnId: column.id, direction: direction === 'ascending' ? 'descending' : 'ascending' });
                      setPage(0);
                    }}>{column.header}<SortIcon className="h-3 w-3" aria-hidden /></button>
                  </TableHead>;
                })}</TableRow>
              </TableHeader>
              <TableBody>
                {visibleRows.map((row, index) => {
                  const rowIndex = activePage * PAGE_SIZE + index;
                  return <TableRow key={rowIndex} data-report-row-index={rowIndex} aria-selected={isElectronDesktopRuntime() ? focusedRowIndex === rowIndex : undefined} tabIndex={isElectronDesktopRuntime() ? -1 : undefined} className={isElectronDesktopRuntime() && focusedRowIndex === rowIndex ? 'bg-accent' : undefined} onClick={isElectronDesktopRuntime() ? () => { setFocusedRowIndex(rowIndex); reportRowsRef.current?.focus(); } : undefined}>{snapshot.columns.map((column) => <TableCell key={column.id} className="min-w-24" style={{ textAlign: column.align === 'justified' ? 'left' : column.align }}>{formatCell(row[column.id], column)}</TableCell>)}</TableRow>;
                })}
                {snapshot.totals && <TableRow className="sticky bottom-0 bg-muted font-semibold">{snapshot.columns.map((column) => <TableCell key={column.id} style={{ textAlign: column.align === 'justified' ? 'left' : column.align }}>{formatCell(snapshot.totals?.[column.id], column)}</TableCell>)}</TableRow>}
              </TableBody>
            </Table>
          ) : (
            <div role="status" className="px-6 py-12 text-center text-sm text-muted-foreground">
              {error || (!scope.allowed ? 'Select an authorized institution to view this report.' : snapshot ? 'No records match the selected filters.' : 'Preparing report…')}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-3">
            {snapshot && <span title={snapshot.snapshotId}>Snapshot {snapshot.snapshotId.slice(0, 8)} · {snapshot.completeness === 'partial' ? 'Incomplete' : 'Source reconciliation pending'}</span>}
            {sourceHref && canRead && <Link href={sourceHref} className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="h-3 w-3" />Open source</Link>}
            {onOpenDesigner && canRead && <button className="inline-flex items-center gap-1 text-primary hover:underline" onClick={() => { onClose(); onOpenDesigner(report.id); }}><Sliders className="h-3 w-3" />Template</button>}
          </div>
          {pageCount > 1 && <nav aria-label={`${report.title} report pages`} className="flex items-center gap-1">
            <Button size="sm" variant="ghost" aria-label="First report page" disabled={!activePage} onClick={() => setPage(0)}>First</Button>
            <Button size="sm" variant="ghost" aria-label="Previous report page" disabled={!activePage} onClick={() => setPage(activePage - 1)}>Previous</Button>
            <span aria-live="polite" aria-atomic="true" className="min-w-16 text-center">{activePage + 1} of {pageCount}</span>
            <Button size="sm" variant="ghost" aria-label="Next report page" disabled={activePage === pageCount - 1} onClick={() => setPage(activePage + 1)}>Next</Button>
            <Button size="sm" variant="ghost" aria-label="Last report page" disabled={activePage === pageCount - 1} onClick={() => setPage(pageCount - 1)}>Last</Button>
          </nav>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
