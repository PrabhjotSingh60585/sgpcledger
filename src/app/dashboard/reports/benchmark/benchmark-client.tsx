'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import {
  BENCHMARK_KPIS,
  buildInstitutionalBenchmark,
  type BenchmarkBranchInput,
  type BenchmarkKpiId,
} from '@/lib/nextgen/institutional-benchmark';
import {
  AdminInstitutionBenchmarking,
  isAdminBenchmarkRole,
} from '@/components/dashboard/admin-institution-benchmarking';
import { BarChart3, Info, ShieldAlert } from 'lucide-react';

const EXCLUDED_ORDER_STATUSES = new Set([
  'Draft',
  'Rejected by Branch',
  'Rejected by Admin',
  'Returned for Correction',
]);

function rupee(value: number | null): string {
  return value === null ? 'Unavailable' : `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function kpiValue(id: BenchmarkKpiId, value: number | null): string {
  if (value === null) return 'Unavailable';
  if (id === 'spendPerStudent') return rupee(value);
  return String(value);
}

export function BenchmarkClient() {
  const {
    currentUserRole,
    currentUserProfile,
    branches = [],
    students = [],
    employees = [],
    fixedAssets = [],
    purchaseOrders = [],
    currentBranchId,
  } = useData();
  const { flags, loading: capabilityLoading, error } = useNextgenCapabilities();
  const isAdmin = isAdminBenchmarkRole(currentUserProfile?.role || currentUserRole);

  const inputs = React.useMemo<BenchmarkBranchInput[]>(() => {
    const aliasToCanonical = new Map<string, string>();
    const registerAliases = (canonical: string, values: Array<string | null | undefined>) => {
      values.forEach((value) => {
        const raw = String(value || '').trim();
        if (raw) aliasToCanonical.set(raw.toLowerCase(), canonical);
      });
    };
    (branches || []).forEach((branch) => {
      const canonical = String(branch?.branchId || branch?.id || '').trim() || 'Unassigned';
      registerAliases(canonical, [branch?.id, branch?.branchId, branch?.branchCode, branch?.code, branch?.branchName, branch?.name, branch?.contactEmail]);
    });
    const canonicalKey = (raw: string | null | undefined): string => {
      const value = String(raw || '').trim();
      if (!value) return 'Unassigned';
      return aliasToCanonical.get(value.toLowerCase()) || value;
    };
    const aggregate = new Map<string, { students: number; staff: number; assets: number; billedSpend: number; estimatedCommitments: number }>();
    const ensure = (key: string) => {
      const existing = aggregate.get(key);
      if (existing) return existing;
      const created = { students: 0, staff: 0, assets: 0, billedSpend: 0, estimatedCommitments: 0 };
      aggregate.set(key, created);
      return created;
    };

    (branches || []).forEach((branch) => {
      ensure(canonicalKey(branch?.branchId || branch?.id));
    });

    (students || []).forEach((student) => {
      if (String(student.status || 'Active') !== 'Active') return;
      ensure(canonicalKey(student?.branchId)).students += 1;
    });

    (employees || []).forEach((employee) => {
      if (String(employee.status || 'Active') !== 'Active') return;
      ensure(canonicalKey(employee?.branchId || employee?.branchCode)).staff += 1;
    });

    (fixedAssets || []).forEach((asset) => {
      if (['Disposed / Sold', 'Written Off'].includes(String(asset.status || ''))) return;
      ensure(canonicalKey(asset?.branchId)).assets += 1;
    });

    (purchaseOrders || []).forEach((order) => {
      if (EXCLUDED_ORDER_STATUSES.has(String(order.status || ''))) return;
      const total = Number(order.purchaseDetails?.totalBillAmount);
      const bucket = ensure(canonicalKey(order?.branchId));
      if (Number.isFinite(total) && total > 0) {
        bucket.billedSpend += total;
      } else {
        const est = (order.items || []).reduce((sum, item) => sum + (Number(item.estimatedAmount) || 0), 0);
        bucket.estimatedCommitments += est;
      }
    });

    const resolveName = (key: string): string => {
      const branch = (branches || []).find((candidate) =>
        [candidate.id, candidate.branchId, candidate.code, candidate.branchCode, candidate.name]
          .filter(Boolean)
          .some((alias) => String(alias).toLowerCase() === key.toLowerCase())
      );
      if (branch) return String(branch.branchName || branch.name || branch.branchId || key);
      return key === 'Unassigned' ? 'Institution not assigned' : key;
    };

    return Array.from(aggregate.entries()).map(([key, value]) => {
      const branch = (branches || []).find((candidate) =>
        [candidate?.id, candidate?.branchId, candidate?.branchCode, candidate?.code, candidate?.branchName, candidate?.name]
          .filter(Boolean)
          .some((alias) => String(alias).toLowerCase() === String(key).toLowerCase())
      );
      const aliases = (branch
        ? [branch.id, branch.branchId, branch.branchCode, branch.code, branch.branchName, branch.name, branch.contactEmail].filter(Boolean)
        : [key]) as string[];
      return {
        branchId: key,
        branchName: resolveName(key),
        branchCode: branch?.branchCode || branch?.code || null,
        aliases,
        students: value.students,
        staff: value.staff,
        assets: value.assets,
        purchaseSpend: value.billedSpend,
      };
    });
  }, [branches, students, employees, fixedAssets, purchaseOrders]);

  const spendBreakdown = React.useMemo(() => {
    const map = new Map<string, { billed: number; estimated: number }>();
    (purchaseOrders || []).forEach((order) => {
      if (EXCLUDED_ORDER_STATUSES.has(String(order.status || ''))) return;
      const key = String(order?.branchId || 'Unassigned').trim();
      const row = map.get(key) || { billed: 0, estimated: 0 };
      const total = Number(order.purchaseDetails?.totalBillAmount);
      if (Number.isFinite(total) && total > 0) row.billed += total;
      else row.estimated += (order.items || []).reduce((sum, item) => sum + (Number(item.estimatedAmount) || 0), 0);
      map.set(key, row);
    });
    return map;
  }, [purchaseOrders]);

  const result = React.useMemo(() => buildInstitutionalBenchmark(inputs), [inputs]);

  if (!isAdmin) {
    return (
      <Card className="rounded-xl border border-amber-200 bg-amber-50/60 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-amber-900">
            <ShieldAlert className="h-5 w-5" /> Admin Portal Only
          </CardTitle>
          <CardDescription className="text-amber-800">
            Cross-institution benchmarking is restricted to Admin, Super Admin, and Auditor accounts.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (capabilityLoading || flags.bench !== true) {
    return (
      <div className="space-y-5">
        <AdminInstitutionBenchmarking />
        <CapabilityOffCard
          title="Institutional Benchmarking"
          capabilityId="bench"
          loading={capabilityLoading}
          error={error}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <AdminInstitutionBenchmarking />
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
          <BarChart3 className="h-6 w-6 text-teal-700" /> Institutional Benchmarking
        </h1>
        <p className="mt-1 text-xs font-medium text-muted-foreground">
          Normalised KPI comparison inside a student-size cohort. This is an internal planning view, not a statutory
          rating. It reads existing student, staff, asset and purchase records and writes nothing.
        </p>
      </div>

      <div className="flex flex-wrap items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-3 text-[11px] text-sky-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          A cohort needs at least 4 branch records to show a median. A branch with fewer than 20 students hides its
          ratios so a small group cannot be identified. A missing count shows as unavailable, not zero.
          {currentBranchId && ' This account is scoped to one branch, so cohorts may not be comparable.'}
        </p>
      </div>

      {result.cohorts.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-xs text-muted-foreground">
            No branch record to compare yet.
          </CardContent>
        </Card>
      ) : (
        result.cohorts.map((cohort) => (
          <Card key={cohort.band}>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold">{cohort.band === 'Unknown' ? 'Size not available' : `${cohort.band} cohort`}</CardTitle>
                  <CardDescription className="text-[11px]">
                    {cohort.branchCount} branch record(s).
                    {!cohort.comparable && ' Median and rank are hidden because the cohort has fewer than 4 branches.'}
                    {cohort.band === 'Unknown' && ' Student count is missing, so no ratio is computed.'}
                  </CardDescription>
                </div>
                <Badge variant="outline" className="text-[9px]">
                  {cohort.comparable ? 'Comparable' : 'Not comparable'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-[10px] uppercase">Rank</TableHead>
                      <TableHead className="text-[10px] uppercase">Branch</TableHead>
                      <TableHead className="text-right text-[10px] uppercase">Students</TableHead>
                      {BENCHMARK_KPIS.map((kpi) => (
                        <TableHead key={kpi.id} className="text-right text-[10px] uppercase">{kpi.label}</TableHead>
                      ))}
                      <TableHead className="text-right text-[10px] uppercase">Est. Commitments</TableHead>
                      <TableHead className="text-right text-[10px] uppercase">Score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cohort.comparable && (
                      <TableRow className="bg-slate-50">
                        <TableCell className="text-[10px] text-slate-500">—</TableCell>
                        <TableCell className="text-[10px] font-bold uppercase text-slate-500">Cohort median</TableCell>
                        <TableCell className="text-right text-[10px] text-slate-500">—</TableCell>
                        {BENCHMARK_KPIS.map((kpi) => (
                          <TableCell key={kpi.id} className="text-right text-[10px] text-slate-500">
                            {kpiValue(kpi.id, cohort.medians[kpi.id])}
                          </TableCell>
                        ))}
                        <TableCell className="text-right text-[10px] text-slate-500">—</TableCell>
                        <TableCell className="text-right text-[10px] text-slate-500">—</TableCell>
                      </TableRow>
                    )}
                    {cohort.rows.map((row) => (
                      <TableRow key={row.branchId}>
                        <TableCell className="text-xs font-bold">{row.rank ?? '—'}</TableCell>
                        <TableCell className="text-xs font-semibold">
                          {row.branchName}
                          {row.suppressed && (
                            <div className="text-[10px] font-normal text-amber-800">Small group: ratios hidden</div>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs">{row.metrics.students ?? 'Unavailable'}</TableCell>
                        {BENCHMARK_KPIS.map((kpi) => (
                          <TableCell key={kpi.id} className="text-right text-xs">
                            {kpiValue(kpi.id, row.metrics[kpi.id])}
                            {row.percentiles[kpi.id] !== null && (
                              <div className="text-[9px] text-slate-400">P{row.percentiles[kpi.id]}</div>
                            )}
                          </TableCell>
                        ))}
                        <TableCell className="text-right text-xs text-slate-500">
                          {row.suppressed ? 'Hidden' : rupee(spendBreakdown.get(row.branchId)?.estimated ?? 0)}
                        </TableCell>
                        <TableCell className="text-right text-xs">{row.score === null ? 'Unavailable' : `${row.score}`}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {cohort.rows.some((row) => row.suppressed) && (
                <p className="mt-2 text-[10px] text-muted-foreground">
                  {cohort.rows.filter((row) => row.suppressed).map((row) => row.branchName).join(', ')} hidden for a small group.
                </p>
              )}
              {cohort.comparable && (
                <p className="mt-2 text-[10px] text-muted-foreground">
                  Percentile (P) is inside this cohort only. 100 is best for that KPI. KPI direction:{' '}
                  {BENCHMARK_KPIS.map((kpi) => `${kpi.label} — ${kpi.direction} is better`).join('; ')}.
                </p>
              )}
            </CardContent>
          </Card>
        ))
      )}

      <p className="text-[11px] text-muted-foreground">
        Comparable branches: {result.comparableBranchCount}. Small-group branches hidden: {result.suppressedBranchCount}.
      </p>
    </div>
  );
}
