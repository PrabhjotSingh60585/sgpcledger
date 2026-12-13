'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { CapabilityOffCard } from '@/components/nextgen/capability-off-card';
import {
  compareComplianceBranches,
  complianceWatchlist,
  requirementBreakdown,
  summariseCompliance,
  type ComplianceRecord,
} from '@/lib/nextgen/compliance-centre';
import { AlertTriangle, CalendarClock, ClipboardCheck, ShieldCheck } from 'lucide-react';

function metric(value: number | null, suffix = '%'): string {
  return value === null ? 'Unavailable' : `${value}${suffix}`;
}

function daysLabel(days: number | null): string {
  if (days === null) return 'No due date';
  if (days < 0) return `${Math.abs(days)} day(s) overdue`;
  if (days === 0) return 'Due today';
  return `In ${days} day(s)`;
}

export function ComplianceComparison({
  records,
  loading,
  central,
}: {
  records: ComplianceRecord[];
  loading: boolean;
  central: boolean;
}) {
  const { flags, loading: capabilityLoading, error } = useNextgenCapabilities();

  const summary = React.useMemo(() => summariseCompliance(records), [records]);
  const watchlist = React.useMemo(() => complianceWatchlist(records, new Date(), 8), [records]);
  const frameworks = React.useMemo(() => requirementBreakdown(records), [records]);
  const branches = React.useMemo(() => compareComplianceBranches(records), [records]);

  if (capabilityLoading || flags.comp !== true) {
    return (
      <CapabilityOffCard
        title="Compliance Comparison Desk"
        capabilityId="comp"
        loading={capabilityLoading}
        error={error}
      />
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-bold">
              <ClipboardCheck className="h-4 w-4 text-teal-700" /> Compliance Comparison
            </CardTitle>
            <CardDescription className="text-xs">
              Read-only view of the compliance register above: overdue work, evidence gaps and branch comparison. No
              record is written here.
            </CardDescription>
          </div>
          <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] font-bold text-amber-900">
            Phase 5 · comp off by default
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border bg-slate-50 p-3">
            <div className="text-[10px] font-bold uppercase text-slate-500">Obligations</div>
            <div className="text-lg font-black text-slate-900">{summary.total}</div>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-rose-700">
              <AlertTriangle className="h-3 w-3" /> Overdue
            </div>
            <div className="text-lg font-black text-rose-800">{summary.overdue}</div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-amber-800">
              <CalendarClock className="h-3 w-3" /> Due in 14 days
            </div>
            <div className="text-lg font-black text-amber-900">{summary.dueSoon}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
              <ShieldCheck className="h-3 w-3" /> Complete
            </div>
            <div className="text-lg font-black text-slate-900">{metric(summary.completionRate)}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
          <span>Awaiting evidence: <b>{summary.awaitingEvidence}</b></span>
          <span>Evidence missing: <b>{summary.evidenceMissing}</b></span>
          <span>No owner: <b>{summary.ownerMissing}</b></span>
          <span>No due date: <b>{summary.noDueDate}</b></span>
        </div>

        {loading ? (
          <p className="text-[11px] text-muted-foreground">Loading the compliance register...</p>
        ) : summary.total === 0 ? (
          <p className="text-[11px] text-muted-foreground">
            No compliance record in scope. Add an entry above to start the comparison.
          </p>
        ) : (
          <>
            <div className="space-y-1">
              <div className="text-[11px] font-bold text-slate-700">Watchlist</div>
              {watchlist.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">No open requirement has a due date in view.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-[10px] uppercase">Requirement</TableHead>
                      <TableHead className="text-[10px] uppercase">Owner / Evidence</TableHead>
                      <TableHead className="text-[10px] uppercase">Due</TableHead>
                      <TableHead className="text-[10px] uppercase">When</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {watchlist.map((row) => (
                      <TableRow key={row.id || `${row.branchId}-${row.title}`}>
                        <TableCell className="text-xs font-semibold">
                          {row.title}
                          <div className="text-[10px] font-normal text-slate-500">{row.framework} · {row.branchId}</div>
                        </TableCell>
                        <TableCell className="text-[10px]">
                          <div>{row.owner || <span className="text-rose-700">No owner</span>}</div>
                          <div>{row.evidenceMissing ? <span className="text-amber-800">Evidence missing</span> : 'Evidence recorded'}</div>
                        </TableCell>
                        <TableCell className="text-xs">{row.dueDate || 'Not set'}</TableCell>
                        <TableCell className="text-xs">
                          <span className={row.bucket === 'Overdue' ? 'font-bold text-rose-700' : ''}>
                            {daysLabel(row.daysUntilDue)}
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-bold text-slate-700">By framework</div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-[10px] uppercase">Framework</TableHead>
                    <TableHead className="text-[10px] uppercase">Total</TableHead>
                    <TableHead className="text-[10px] uppercase">Overdue</TableHead>
                    <TableHead className="text-[10px] uppercase">Due soon</TableHead>
                    <TableHead className="text-[10px] uppercase">Complete</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {frameworks.map((row) => (
                    <TableRow key={row.framework}>
                      <TableCell className="text-xs font-semibold">{row.framework}</TableCell>
                      <TableCell className="text-xs">{row.total}</TableCell>
                      <TableCell className="text-xs">{row.overdue}</TableCell>
                      <TableCell className="text-xs">{row.dueSoon}</TableCell>
                      <TableCell className="text-xs">{metric(row.completionRate)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-bold text-slate-700">Branch comparison</div>
              {!central ? (
                <p className="text-[11px] text-muted-foreground">
                  Comparison needs central scope. This account sees one branch, so a branch ranking is unavailable.
                </p>
              ) : branches.rows.length <= 1 ? (
                <p className="text-[11px] text-muted-foreground">
                  Only one branch is in scope. Clear the branch filter to compare institutions.
                </p>
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-[10px] uppercase">Rank</TableHead>
                        <TableHead className="text-[10px] uppercase">Branch</TableHead>
                        <TableHead className="text-[10px] uppercase">Obligations</TableHead>
                        <TableHead className="text-[10px] uppercase">Overdue</TableHead>
                        <TableHead className="text-[10px] uppercase">Due soon</TableHead>
                        <TableHead className="text-[10px] uppercase">Complete</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {branches.rows.map((row) => (
                        <TableRow key={row.branchId}>
                          <TableCell className="text-xs font-bold">{row.rank ?? '—'}</TableCell>
                          <TableCell className="text-xs font-semibold">{row.branchId}</TableCell>
                          <TableCell className="text-xs">{row.summary.total}</TableCell>
                          <TableCell className="text-xs">{row.summary.overdue}</TableCell>
                          <TableCell className="text-xs">{row.summary.dueSoon}</TableCell>
                          <TableCell className="text-xs">
                            {row.comparable ? metric(row.summary.completionRate) : 'Too few records'}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <p className="text-[11px] text-muted-foreground">
                    Median completion {metric(branches.medianCompletionRate)}.
                    {branches.suppressedCount > 0 &&
                      ` ${branches.suppressedCount} branch(es) with fewer than 3 obligations are shown but not ranked.`}
                    {branches.bestBranchId && branches.worstBranchId &&
                      ` Best: ${branches.bestBranchId}. Lowest: ${branches.worstBranchId}.`}
                  </p>
                </>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
