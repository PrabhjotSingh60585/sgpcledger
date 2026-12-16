'use client';

import * as React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import type { Advance, Expense } from '@/lib/types';
import {
  computeRollForward,
  fromPaise,
  projectAdvanceLifecycle,
  type AdvanceTreasuryProjection,
  type FundingInstructionSummary,
} from '@/lib/advance-treasury-engine';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AdvancesTable } from '@/components/advances/advances-table';
import { SettleAdvanceDialog } from '@/components/advances/settle-advance-dialog';
import { RaiseAuditObjectionButton } from '@/components/audit/audit-objection-dialog';
import {
  AlertTriangle,
  Building2,
  Clock,
  FileCheck2,
  FileSpreadsheet,
  Layers,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const AdvanceSummaryDualSignatoryPanel = React.lazy(() =>
  import('@/components/budgets/advance-summary-dual-signatory-panel').then((m) => ({
    default: m.AdvanceSummaryDualSignatoryPanel,
  }))
);

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export type AdminTreasuryTabKey =
  | 'overview'
  | 'requests'
  | 'funding'
  | 'utilization'
  | 'recovery'
  | 'reconciliation'
  | 'archive';

export type SavedAdvanceView =
  | 'all'
  | 'my-approval-queue'
  | 'awaiting-second-signature'
  | 'funds-not-released'
  | 'missing-utilization'
  | 'overdue'
  | 'missing-tally-match'
  | 'disputed'
  | 'reversed';

interface ProjectedRow {
  advance: Advance;
  projection: AdvanceTreasuryProjection;
}

interface AdminAdvanceTreasuryTabsProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  advances: Advance[];
  expenses: Expense[];
  fundingPayments: FundingInstructionSummary[];
  getEntityName: (id: string) => string;
  globalFilter: string;
  pendingAdminAdvances: Advance[];
  adminAdvanceRequestColumns: ColumnDef<Advance, unknown>[];
  manualAdvancesLoading: boolean;
  usersWithAdvanceActivity: Array<{ userId: string; periods: Set<string>; latestAdvance: Date }>;
  MonthlySummaryReportComponent: React.ComponentType<{ userId: string; targetDate: Date; isEmbedded?: boolean }>;
  approvedSummaryArchiveContent: React.ReactNode;
  approvedSummaryCount: number;
  selectedBranchScope?: string | null;
}

const LEGACY_TAB_MAP: Record<string, AdminTreasuryTabKey> = {
  summary: 'requests',
  requests: 'requests',
  'approved-summary': 'archive',
  'dual-signatory': 'funding',
  ledger: 'reconciliation',
  overview: 'overview',
  funding: 'funding',
  utilization: 'utilization',
  recovery: 'recovery',
  reconciliation: 'reconciliation',
  archive: 'archive',
};

export function AdminAdvanceTreasuryTabs({
  activeTab,
  onTabChange,
  advances,
  expenses,
  fundingPayments,
  getEntityName,
  globalFilter,
  pendingAdminAdvances,
  adminAdvanceRequestColumns,
  manualAdvancesLoading,
  usersWithAdvanceActivity,
  MonthlySummaryReportComponent,
  approvedSummaryArchiveContent,
  approvedSummaryCount,
  selectedBranchScope,
}: AdminAdvanceTreasuryTabsProps) {
  const normalizedTab: AdminTreasuryTabKey = LEGACY_TAB_MAP[activeTab] || 'overview';
  const [savedView, setSavedView] = React.useState<SavedAdvanceView>('all');
  const [selectedRow, setSelectedRow] = React.useState<ProjectedRow | null>(null);
  const [summaryPage, setSummaryPage] = React.useState(1);
  const summariesPerPage = 5;

  // Clear inspector selection when branch scope changes
  React.useEffect(() => {
    setSelectedRow(null);
    setSummaryPage(1);
  }, [selectedBranchScope]);

  // Escape closes inspector
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedRow) {
        setSelectedRow(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRow]);

  const projectedRows = React.useMemo<ProjectedRow[]>(() => {
    const q = globalFilter.trim().toLowerCase();
    return (advances || [])
      .filter((a) => !a.isDeleted && !a.deleted)
      .map((advance) => {
        const linkedExpenses = (expenses || []).filter(
          (e) =>
            e.id === `exp_tally_${advance.id}` ||
            e.id === `exp-tally-${advance.id}` ||
            (Array.isArray(e.adjustments) && e.adjustments.some((adj) => (adj as Record<string, unknown>)?.advanceId === advance.id))
        );
        const projection = projectAdvanceLifecycle(advance, {
          fundingPayments,
          linkedExpenses,
        });
        return { advance, projection };
      })
      .filter(({ advance, projection }) => {
        if (projection.isManualCreditOrOpening) return false;
        if (!q) return true;
        const haystack = [
          advance.id,
          advance.requestId,
          advance.budget,
          advance.purpose,
          advance.description,
          getEntityName(advance.userId),
          advance.branchId,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
  }, [advances, expenses, fundingPayments, globalFilter, getEntityName]);

  const filteredBySavedView = React.useMemo(() => {
    return projectedRows.filter(({ advance, projection }) => {
      if (savedView === 'my-approval-queue') {
        return projection.requestState === 'Submitted' || projection.requestState === 'Under Review';
      }
      if (savedView === 'awaiting-second-signature') {
        return projection.fundingState === 'First signed';
      }
      if (savedView === 'funds-not-released') {
        return projection.sanctionedNotReleasedPaise > 0;
      }
      if (savedView === 'missing-utilization') {
        return projection.releasedPaise > 0 && projection.utilizationState === 'Not submitted';
      }
      if (savedView === 'overdue') {
        return projection.recoveryState === 'Overdue';
      }
      if (savedView === 'missing-tally-match') {
        return projection.reconciliationState === 'Posted unmatched' || projection.reconciliationState === 'Discrepancy';
      }
      if (savedView === 'disputed') {
        return projection.utilizationState === 'Disputed' || advance.auditObjectionStatus === 'Open';
      }
      if (savedView === 'reversed') {
        return projection.reconciliationState === 'Reversed' || projection.requestState === 'Cancelled';
      }
      return true;
    });
  }, [projectedRows, savedView]);

  const rollForward = React.useMemo(
    () => computeRollForward(projectedRows.map((r) => r.projection)),
    [projectedRows]
  );

  const kpiStats = React.useMemo(() => {
    let pendingUtilPaise = 0;
    let overduePaise = 0;
    let unreconciledCount = 0;
    for (const { projection } of projectedRows) {
      pendingUtilPaise += projection.pendingUtilizationPaise;
      if (projection.recoveryState === 'Overdue') {
        overduePaise += Math.max(0, projection.outstandingPaise);
      }
      if (
        projection.releasedPaise > 0 &&
        (projection.reconciliationState === 'Unposted' ||
          projection.reconciliationState === 'Posted unmatched' ||
          projection.reconciliationState === 'Discrepancy')
      ) {
        unreconciledCount += 1;
      }
    }
    return {
      sanctionedNotReleased: fromPaise(rollForward.sanctionedNotReleasedPaise),
      released: fromPaise(rollForward.releasedPaise),
      pendingUtil: fromPaise(pendingUtilPaise),
      outstanding: fromPaise(rollForward.closingOutstandingPaise),
      overdue: fromPaise(overduePaise),
      unreconciledCount,
      negativeExceptions: rollForward.negativeExceptionCount,
    };
  }, [projectedRows, rollForward]);

  const branchSummaryRows = React.useMemo(() => {
    const byBranch = new Map<
      string,
      {
        branchId: string;
        branchName: string;
        sanctionedPending: number;
        released: number;
        adjusted: number;
        recovered: number;
        outstanding: number;
        overdue: number;
        unreconciled: number;
      }
    >();
    for (const { projection } of projectedRows) {
      const key = projection.branchId || 'unassigned';
      const cur = byBranch.get(key) || {
        branchId: key,
        branchName: getEntityName(key),
        sanctionedPending: 0,
        released: 0,
        adjusted: 0,
        recovered: 0,
        outstanding: 0,
        overdue: 0,
        unreconciled: 0,
      };
      cur.sanctionedPending += Math.max(0, fromPaise(projection.sanctionedNotReleasedPaise));
      cur.released += fromPaise(projection.releasedPaise);
      cur.adjusted += fromPaise(projection.eligibleUtilizationPaise);
      cur.recovered += fromPaise(projection.verifiedRefundPaise + projection.verifiedPayrollRecoveryPaise);
      cur.outstanding += fromPaise(projection.outstandingPaise);
      if (projection.recoveryState === 'Overdue') {
        cur.overdue += Math.max(0, fromPaise(projection.outstandingPaise));
      }
      if (
        projection.releasedPaise > 0 &&
        projection.reconciliationState !== 'Matched'
      ) {
        cur.unreconciled += 1;
      }
      byBranch.set(key, cur);
    }
    return Array.from(byBranch.values()).sort((a, b) => b.outstanding - a.outstanding);
  }, [projectedRows, getEntityName]);

  const totalSummaryPages = Math.max(1, Math.ceil(usersWithAdvanceActivity.length / summariesPerPage));
  const pagedSummaries = usersWithAdvanceActivity.slice(
    (summaryPage - 1) * summariesPerPage,
    summaryPage * summariesPerPage
  );

  return (
    <div className="space-y-5">
      {/* Compact Pinned KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => {
            setSavedView('funds-not-released');
            onTabChange('funding');
          }}
          className="text-left rounded-2xl border bg-white p-3.5 shadow-xs hover:border-indigo-400 transition-colors"
        >
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Sanctioned Not Released</p>
          <p className="text-lg font-black text-indigo-700 mt-1">{currencyFormatter.format(kpiStats.sanctionedNotReleased)}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setSavedView('all');
            onTabChange('reconciliation');
          }}
          className="text-left rounded-2xl border bg-white p-3.5 shadow-xs hover:border-emerald-400 transition-colors"
        >
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Released in Scope</p>
          <p className="text-lg font-black text-emerald-700 mt-1">{currencyFormatter.format(kpiStats.released)}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setSavedView('missing-utilization');
            onTabChange('utilization');
          }}
          className="text-left rounded-2xl border bg-white p-3.5 shadow-xs hover:border-amber-400 transition-colors"
        >
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Pending Utilization</p>
          <p className="text-lg font-black text-amber-700 mt-1">{currencyFormatter.format(kpiStats.pendingUtil)}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setSavedView('all');
            onTabChange('recovery');
          }}
          className="text-left rounded-2xl border bg-white p-3.5 shadow-xs hover:border-slate-400 transition-colors"
        >
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Outstanding As-Of</p>
          <p className="text-lg font-black text-slate-900 mt-1">{currencyFormatter.format(kpiStats.outstanding)}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setSavedView('overdue');
            onTabChange('recovery');
          }}
          className="text-left rounded-2xl border bg-white p-3.5 shadow-xs hover:border-rose-400 transition-colors"
        >
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Overdue Outstanding</p>
          <p className="text-lg font-black text-rose-700 mt-1">{currencyFormatter.format(kpiStats.overdue)}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setSavedView('missing-tally-match');
            onTabChange('reconciliation');
          }}
          className="text-left rounded-2xl border bg-white p-3.5 shadow-xs hover:border-purple-400 transition-colors"
        >
          <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Unreconciled Posting</p>
          <p className="text-lg font-black text-purple-700 mt-1">{kpiStats.unreconciledCount} item(s)</p>
        </button>
      </div>

      {/* Saved Views Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white p-2 rounded-2xl border shadow-xs">
        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-2">Saved Views:</span>
        {(
          [
            ['all', 'All Records'],
            ['my-approval-queue', 'My Approval Queue'],
            ['awaiting-second-signature', 'Awaiting 2nd Signature'],
            ['funds-not-released', 'Funds Not Released'],
            ['missing-utilization', 'Missing Utilization'],
            ['overdue', 'Overdue'],
            ['missing-tally-match', 'Missing Tally Match'],
            ['disputed', 'Disputed'],
            ['reversed', 'Reversed'],
          ] as Array<[SavedAdvanceView, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSavedView(key)}
            className={cn(
              'px-2.5 py-1 rounded-xl text-[11px] font-bold transition-colors',
              savedView === key
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            )}
          >
            {label}
          </button>
        ))}
        {kpiStats.negativeExceptions > 0 && (
          <Badge variant="destructive" className="ml-auto text-[10px] font-black">
            <AlertTriangle className="h-3 w-3 mr-1" />
            {kpiStats.negativeExceptions} Negative Balance Exception(s)
          </Badge>
        )}
      </div>

      <div className={cn('grid gap-5', selectedRow ? 'xl:grid-cols-[1fr_380px]' : 'grid-cols-1')}>
        <Tabs value={normalizedTab} onValueChange={onTabChange} className="w-full space-y-4">
          <div className="w-full overflow-x-auto no-scrollbar py-1">
            <TabsList className="h-auto w-full bg-white/95 p-1.5 rounded-2xl border grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-1.5 shadow-sm">
              <TabsTrigger value="overview" className="h-10 px-2.5 rounded-xl text-xs font-extrabold">
                <Building2 className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                <span className="truncate">1. Overview</span>
              </TabsTrigger>
              <TabsTrigger value="requests" className="h-10 px-2.5 rounded-xl text-xs font-extrabold">
                <Layers className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                <span className="truncate">2. Requests ({pendingAdminAdvances.length})</span>
              </TabsTrigger>
              <TabsTrigger value="funding" className="h-10 px-2.5 rounded-xl text-xs font-extrabold">
                <ShieldCheck className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                <span className="truncate">3. Funding</span>
              </TabsTrigger>
              <TabsTrigger value="utilization" className="h-10 px-2.5 rounded-xl text-xs font-extrabold">
                <FileCheck2 className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                <span className="truncate">4. Utilization</span>
              </TabsTrigger>
              <TabsTrigger value="recovery" className="h-10 px-2.5 rounded-xl text-xs font-extrabold">
                <Clock className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                <span className="truncate">5. Recovery</span>
              </TabsTrigger>
              <TabsTrigger value="reconciliation" className="h-10 px-2.5 rounded-xl text-xs font-extrabold">
                <Scale className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                <span className="truncate">6. Reconcile</span>
              </TabsTrigger>
              <TabsTrigger value="archive" className="h-10 px-2.5 rounded-xl text-xs font-extrabold">
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5 shrink-0" />
                <span className="truncate">7. Archive ({approvedSummaryCount})</span>
              </TabsTrigger>
            </TabsList>
          </div>

          {/* Tab 1: Treasury Overview */}
          <TabsContent value="overview" className="m-0">
            <Card className="rounded-3xl border shadow-sm overflow-hidden">
              <CardHeader>
                <CardTitle className="text-lg font-black">1. Treasury Overview — Institution Comparison</CardTitle>
                <CardDescription>
                  Sanctioned pending release, verified releases, utilization, recoveries, and overdue balances by branch.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="font-black text-[11px] uppercase">Branch</TableHead>
                      <TableHead className="text-right font-black text-[11px] uppercase">Sanctioned Pending</TableHead>
                      <TableHead className="text-right font-black text-[11px] uppercase">Released</TableHead>
                      <TableHead className="text-right font-black text-[11px] uppercase">Adjusted</TableHead>
                      <TableHead className="text-right font-black text-[11px] uppercase">Recovered</TableHead>
                      <TableHead className="text-right font-black text-[11px] uppercase">Outstanding</TableHead>
                      <TableHead className="text-right font-black text-[11px] uppercase">Overdue</TableHead>
                      <TableHead className="text-center font-black text-[11px] uppercase">Unreconciled</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {branchSummaryRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-10 text-muted-foreground">
                          No advance records in current scope.
                        </TableCell>
                      </TableRow>
                    ) : (
                      branchSummaryRows.map((row) => (
                        <TableRow key={row.branchId} className="hover:bg-slate-50">
                          <TableCell className="font-bold">{row.branchName}</TableCell>
                          <TableCell className="text-right font-semibold">{currencyFormatter.format(row.sanctionedPending)}</TableCell>
                          <TableCell className="text-right font-semibold">{currencyFormatter.format(row.released)}</TableCell>
                          <TableCell className="text-right">{currencyFormatter.format(row.adjusted)}</TableCell>
                          <TableCell className="text-right">{currencyFormatter.format(row.recovered)}</TableCell>
                          <TableCell className="text-right font-black">{currencyFormatter.format(row.outstanding)}</TableCell>
                          <TableCell className="text-right text-rose-700 font-bold">{currencyFormatter.format(row.overdue)}</TableCell>
                          <TableCell className="text-center">
                            <Badge variant={row.unreconciled > 0 ? 'destructive' : 'secondary'}>{row.unreconciled}</Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 2: Requests & Sanctions */}
          <TabsContent value="requests" className="m-0 space-y-6">
            <Card className="rounded-3xl border shadow-sm overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-black">2A. Monthly Summaries Queue (Paginated)</CardTitle>
                  <CardDescription>Showing {pagedSummaries.length} of {usersWithAdvanceActivity.length} active branch summary group(s).</CardDescription>
                </div>
                {totalSummaryPages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" disabled={summaryPage <= 1} onClick={() => setSummaryPage((p) => p - 1)}>Prev</Button>
                    <span className="text-xs font-bold">Page {summaryPage} / {totalSummaryPages}</span>
                    <Button size="sm" variant="outline" disabled={summaryPage >= totalSummaryPages} onClick={() => setSummaryPage((p) => p + 1)}>Next</Button>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                {pagedSummaries.length === 0 ? (
                  <div className="py-10 text-center text-muted-foreground border-2 border-dashed rounded-2xl">
                    No monthly summaries awaiting review.
                  </div>
                ) : (
                  pagedSummaries.map(({ userId, periods }) => (
                    <div key={userId} className="space-y-3">
                      <h4 className="font-bold text-sm">{getEntityName(userId)}</h4>
                      {Array.from(periods).sort().reverse().map((period) => (
                        <MonthlySummaryReportComponent
                          key={`${userId}-${period}`}
                          userId={userId}
                          targetDate={new Date(`${period}-02`)}
                          isEmbedded={true}
                        />
                      ))}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="rounded-3xl border shadow-sm overflow-hidden">
              <CardHeader>
                <CardTitle className="text-lg font-black">2B. Individual Applications Queue</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <AdvancesTable
                  columns={adminAdvanceRequestColumns}
                  data={pendingAdminAdvances}
                  isLoading={manualAdvancesLoading}
                  globalFilter={globalFilter}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 3: Funding & Disbursement */}
          <TabsContent value="funding" className="m-0 space-y-6">
            <React.Suspense fallback={<div className="p-8 text-center text-sm text-muted-foreground">Loading dual-signatory funding desk...</div>}>
              <AdvanceSummaryDualSignatoryPanel />
            </React.Suspense>
          </TabsContent>

          {/* Tab 4: Utilization & Adjustment */}
          <TabsContent value="utilization" className="m-0">
            <Card className="rounded-3xl border shadow-sm overflow-hidden">
              <CardHeader>
                <CardTitle className="text-lg font-black">4. Utilization & Adjustment Verification</CardTitle>
                <CardDescription>Verify expenditure allocations, unadjusted balances, and raise audit objections.</CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-[11px] font-black uppercase">Advance / Branch</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Released</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Eligible Util.</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Pending Util.</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Outstanding</TableHead>
                      <TableHead className="text-center text-[11px] font-black uppercase">Util. State</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredBySavedView.map((row) => (
                      <TableRow key={row.advance.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setSelectedRow(row)}>
                        <TableCell>
                          <p className="font-bold text-xs">{row.advance.budget || row.advance.purpose || row.advance.id}</p>
                          <p className="text-[11px] text-muted-foreground">{getEntityName(row.projection.branchId)}</p>
                        </TableCell>
                        <TableCell className="text-right font-semibold">{currencyFormatter.format(fromPaise(row.projection.releasedPaise))}</TableCell>
                        <TableCell className="text-right text-emerald-700 font-semibold">{currencyFormatter.format(fromPaise(row.projection.eligibleUtilizationPaise))}</TableCell>
                        <TableCell className="text-right text-amber-700">{currencyFormatter.format(fromPaise(row.projection.pendingUtilizationPaise))}</TableCell>
                        <TableCell className="text-right font-black">{currencyFormatter.format(fromPaise(row.projection.outstandingPaise))}</TableCell>
                        <TableCell className="text-center"><Badge variant="outline">{row.projection.utilizationState}</Badge></TableCell>
                        <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                          <RaiseAuditObjectionButton
                            preset={{
                              branchId: row.projection.branchId,
                              branchName: getEntityName(row.projection.branchId),
                              module: 'Advances',
                              transactionId: row.advance.id,
                              transactionRef: row.advance.requestId || row.advance.id,
                              amount: fromPaise(row.projection.outstandingPaise),
                              observation: `Advance utilization review for ${row.advance.budget || row.advance.id}`,
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 5: Outstanding & Recovery */}
          <TabsContent value="recovery" className="m-0">
            <Card className="rounded-3xl border shadow-sm overflow-hidden">
              <CardHeader>
                <CardTitle className="text-lg font-black">5. Outstanding & Recovery Tracking</CardTitle>
                <CardDescription>Open verified releases, aging buckets, refund/payroll recovery status (no new advance generated).</CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-[11px] font-black uppercase">Payee / Branch</TableHead>
                      <TableHead className="text-[11px] font-black uppercase">Due Date</TableHead>
                      <TableHead className="text-[11px] font-black uppercase">Aging Bucket</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Outstanding</TableHead>
                      <TableHead className="text-center text-[11px] font-black uppercase">Recovery State</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Settle / Recover</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredBySavedView
                      .filter((r) => r.projection.outstandingPaise !== 0)
                      .map((row) => (
                        <TableRow key={row.advance.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setSelectedRow(row)}>
                          <TableCell>
                            <p className="font-bold text-xs">{row.advance.budget || row.advance.id}</p>
                            <p className="text-[11px] text-muted-foreground">{getEntityName(row.projection.branchId)}</p>
                          </TableCell>
                          <TableCell className="text-xs">{row.advance.dueDate || 'Missing'}</TableCell>
                          <TableCell>
                            <Badge variant={row.projection.recoveryState === 'Overdue' ? 'destructive' : 'outline'}>
                              {row.projection.agingBucket}
                            </Badge>
                          </TableCell>
                          <TableCell className={cn('text-right font-black', row.projection.isNegativeException && 'text-rose-700')}>
                            {currencyFormatter.format(fromPaise(row.projection.outstandingPaise))}
                          </TableCell>
                          <TableCell className="text-center"><Badge variant="secondary">{row.projection.recoveryState}</Badge></TableCell>
                          <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                            <SettleAdvanceDialog advance={row.advance} />
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 6: Settlement & Reconciliation */}
          <TabsContent value="reconciliation" className="m-0">
            <Card className="rounded-3xl border shadow-sm overflow-hidden">
              <CardHeader>
                <CardTitle className="text-lg font-black">6. Settlement & Reconciliation Ledger</CardTitle>
                <CardDescription>Full lifecycle projection: Sanction, Release, Utilization, Refund, Payroll Recovery, Tally/BRS & Closure.</CardDescription>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-[11px] font-black uppercase">Advance / FY</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Sanctioned</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Released</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Utilized</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Refund/Rec.</TableHead>
                      <TableHead className="text-right text-[11px] font-black uppercase">Outstanding</TableHead>
                      <TableHead className="text-center text-[11px] font-black uppercase">Reconciliation</TableHead>
                      <TableHead className="text-center text-[11px] font-black uppercase">Closure</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredBySavedView.map((row) => (
                      <TableRow key={row.advance.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setSelectedRow(row)}>
                        <TableCell>
                          <p className="font-bold text-xs">{row.advance.requestId || row.advance.id.slice(0, 10)}</p>
                          <p className="text-[11px] text-muted-foreground">{row.projection.financialYear} · {getEntityName(row.projection.branchId)}</p>
                        </TableCell>
                        <TableCell className="text-right">{currencyFormatter.format(fromPaise(row.projection.sanctionedPaise))}</TableCell>
                        <TableCell className="text-right">{currencyFormatter.format(fromPaise(row.projection.releasedPaise))}</TableCell>
                        <TableCell className="text-right">{currencyFormatter.format(fromPaise(row.projection.eligibleUtilizationPaise))}</TableCell>
                        <TableCell className="text-right">{currencyFormatter.format(fromPaise(row.projection.verifiedRefundPaise + row.projection.verifiedPayrollRecoveryPaise))}</TableCell>
                        <TableCell className="text-right font-black">{currencyFormatter.format(fromPaise(row.projection.outstandingPaise))}</TableCell>
                        <TableCell className="text-center"><Badge variant="outline">{row.projection.reconciliationState}</Badge></TableCell>
                        <TableCell className="text-center"><Badge variant="secondary">{row.projection.closureState}</Badge></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 7: Reports & Audit Archive */}
          <TabsContent value="archive" className="m-0">
            {approvedSummaryArchiveContent}
          </TabsContent>
        </Tabs>

        {/* Right Detail Inspector */}
        {selectedRow && (
          <Card className="rounded-3xl border shadow-lg h-fit sticky top-4">
            <CardHeader className="flex flex-row items-start justify-between pb-3 border-b">
              <div>
                <CardTitle className="text-base font-black">Advance Detail Inspector</CardTitle>
                <CardDescription className="text-xs">{selectedRow.advance.requestId || selectedRow.advance.id}</CardDescription>
              </div>
              <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setSelectedRow(null)} aria-label="Close inspector">
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="p-4 space-y-4 text-xs">
              <div>
                <p className="font-bold text-slate-500 uppercase text-[10px]">Institution & Period</p>
                <p className="font-black text-slate-900">{getEntityName(selectedRow.projection.branchId)} · {selectedRow.projection.financialYear}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl">
                <div><span className="text-slate-500">Sanctioned:</span> <strong className="block">{currencyFormatter.format(fromPaise(selectedRow.projection.sanctionedPaise))}</strong></div>
                <div><span className="text-slate-500">Released:</span> <strong className="block">{currencyFormatter.format(fromPaise(selectedRow.projection.releasedPaise))}</strong></div>
                <div><span className="text-slate-500">Reserved:</span> <strong className="block">{currencyFormatter.format(fromPaise(selectedRow.projection.reservedPaise))}</strong></div>
                <div><span className="text-slate-500">Outstanding:</span> <strong className="block">{currencyFormatter.format(fromPaise(selectedRow.projection.outstandingPaise))}</strong></div>
              </div>
              <div className="space-y-1.5">
                <p className="font-bold text-slate-500 uppercase text-[10px]">Lifecycle Dimensions</p>
                <div className="flex justify-between"><span>Request:</span><Badge variant="outline">{selectedRow.projection.requestState}</Badge></div>
                <div className="flex justify-between"><span>Funding:</span><Badge variant="outline">{selectedRow.projection.fundingState}</Badge></div>
                <div className="flex justify-between"><span>Utilization:</span><Badge variant="outline">{selectedRow.projection.utilizationState}</Badge></div>
                <div className="flex justify-between"><span>Recovery:</span><Badge variant="outline">{selectedRow.projection.recoveryState}</Badge></div>
                <div className="flex justify-between"><span>Reconciliation:</span><Badge variant="outline">{selectedRow.projection.reconciliationState}</Badge></div>
                <div className="flex justify-between"><span>Closure:</span><Badge variant="secondary">{selectedRow.projection.closureState}</Badge></div>
              </div>
              <div className="pt-2 border-t flex items-center justify-between gap-2">
                <SettleAdvanceDialog advance={selectedRow.advance} />
                <RaiseAuditObjectionButton
                  preset={{
                    branchId: selectedRow.projection.branchId,
                    branchName: getEntityName(selectedRow.projection.branchId),
                    module: 'Advances',
                    transactionId: selectedRow.advance.id,
                    transactionRef: selectedRow.advance.requestId || selectedRow.advance.id,
                    amount: fromPaise(selectedRow.projection.outstandingPaise),
                    observation: `Advance audit review for ${selectedRow.advance.budget || selectedRow.advance.id}`,
                  }}
                />
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
