'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileBarChart,
  History,
  Lock,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { inrRoundedFormatter as inr } from '@/lib/indian-number-formatters';
import SalaryAuditTab from '@/app/dashboard/salary/salary-audit-tab';
import FullReviewTab from '@/app/dashboard/salary/full-review-tab';
import { SalaryDisbursementDesk } from '@/components/salary/salary-disbursement-desk';

import { useRouter, useSearchParams } from 'next/navigation';
import { getAdminSlide } from '@/lib/admin-slides';
import { isSalaryInPayrollYear, knownTotal, payrollPeriodKey, resolveSalaryTab } from '@/lib/admin-salary-navigation';

const tabs = getAdminSlide('/dashboard/salary')!.tabs.flatMap(({ titleEn, href }) => {
  const id = href && new URL(href, 'https://ledger.invalid').searchParams.get('tab');
  return id ? [{ id, label: titleEn }] : [];
});

function total(values: number[]) {
  const amount = knownTotal(values);
  return amount === null ? 'Unavailable' : inr.format(amount);
}

export function AdminSalaryApprovalCentre() {
  const { salaries, branches, approvalRequests, getEntityName, branchRecordStatuses,
    salaryStructures, selectedUserIdForAdmin, currentBranchId } = useData();
  const { selectedFinancialYear } = useFinancialYear();
  const router = useRouter();
  const params = useSearchParams();
  const raw = params.get('tab');
  const activeTab = resolveSalaryTab(raw, tabs.map(t => t.id));
  const setActiveTab = (tab: string) => {
    const next = new URLSearchParams(params.toString());
    next.set('tab', tab);
    router.push('/dashboard/salary?' + next.toString(), { scroll: false });
  };
  const pendingReport = ['pending-salary', 'pending_salary', 'pending'].includes(raw ?? '');
  React.useEffect(() => {
    if (pendingReport) router.replace('/dashboard/reports/pending-salaries');
  }, [pendingReport, router]);

  const [month, setSelectedMonth] = React.useState('ALL');
  const selectedBranchId = selectedUserIdForAdmin ? currentBranchId || selectedUserIdForAdmin : 'ALL';
  const matches = (id: string) => selectedBranchId === 'ALL' || id === selectedBranchId;
  const annual = salaries.filter(s => matches(s.branchId) && isSalaryInPayrollYear(s, selectedFinancialYear));
  const period = (s: typeof salaries[number]) => payrollPeriodKey(s) ?? 'Unknown period';
  const months = Array.from(new Set(annual.map(period))).sort().reverse();
  const selectedMonth = months.includes(month) ? month : 'ALL';
  const scopedSalaries = annual.filter(s => selectedMonth === 'ALL' || period(s) === selectedMonth);
  const records = new Map(salaries.map(s => [s.id, s]));
  const salaryApprovals = approvalRequests.filter(r => {
    if (String(r.module).toLowerCase() !== 'salary' || !matches(r.branchId)) return false;
    const source = records.get(r.referenceId);
    if (source && source.branchId === r.branchId) {
      return isSalaryInPayrollYear(source, selectedFinancialYear) &&
        (selectedMonth === 'ALL' || period(source) === selectedMonth);
    }
    // Keep unlinked batches discoverable without assigning them a payroll month.
    return selectedMonth === 'ALL' && selectedFinancialYear === 'ALL';
  });
  const adjustments = scopedSalaries.filter(s => s.pendingReason || s.salaryAdjustment ||
    s.arrearsAmount || s.arrearsRemarks || s.status === 'returned_for_correction');
  const structures = salaryStructures.filter(s => matches(s.branchId));
  if (pendingReport || branchRecordStatuses.salaries === 'loading') return <p role="status">Loading Salary Approval…</p>;
  if (branchRecordStatuses.salaries === 'error') return <p role="alert">Salary Approval records could not be loaded.</p>;

  const pendingApprovals = salaryApprovals.filter((r) => String(r.status || '').toLowerCase() === 'pending');
  const returnedOrRejected = salaryApprovals.filter((r) =>
    ['returned_for_correction', 'sent back', 'rejected'].includes(String(r.status || '').toLowerCase())
  );
  const approvedSalaries = scopedSalaries.filter((s) =>
    ['approved', 'disbursed', 'paid'].includes(String(s.status || '').toLowerCase())
  );
  const lockedSalaries = scopedSalaries.filter((s) => Boolean(s.isLocked));

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 pb-10">
      <div className="rounded-3xl border bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-6 text-white shadow-lg">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-sky-300">
              <ShieldCheck className="h-4 w-4" /> Central Salary Verification &amp; Approval Centre
            </div>
            <h1 className="mt-1 text-2xl font-black tracking-tight md:text-3xl">Salary Approval</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              Institution-wide payroll verification, attendance audit, lock governance, and approval queue. Branch-level salary preparation remains restricted to each institution&apos;s Salary Desk.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs">Summary and workflow month</span>
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger aria-label="Summary and workflow month" className="w-[160px] bg-white/10 border-white/20 text-white">
                <SelectValue placeholder="All Months" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Months ({selectedFinancialYear})</SelectItem>
                {months.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        Salary records and linked workflow requests · {selectedBranchId === 'ALL' ? 'All authorized institutions' : getEntityName(selectedBranchId)} · FY {selectedFinancialYear}.
        Unlinked requests appear under all years and months. Audit, review and payment tools have separate period controls.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="rounded-2xl">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">Pending across stages</p>
              <p className="text-2xl font-black">{pendingApprovals.length}</p>
            </div>
            <ClipboardCheck className="h-5 w-5 text-amber-600" />
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">Returned / Rejected</p>
              <p className="text-2xl font-black">{returnedOrRejected.length}</p>
            </div>
            <AlertTriangle className="h-5 w-5 text-rose-600" />
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">Approved Salaries</p>
              <p className="text-2xl font-black">{approvedSalaries.length}</p>
            </div>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">Locked Records</p>
              <p className="text-2xl font-black">{lockedSalaries.length}</p>
            </div>
            <Lock className="h-5 w-5 text-sky-600" />
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex h-auto min-w-full justify-start gap-1.5 rounded-2xl border bg-card p-1.5 shadow-sm">
            {tabs.map((t) => {
              const count =
                t.id === 'pending' || t.id === 'pending-approvals'
                  ? pendingApprovals.length
                  : t.id === 'returned' || t.id === 'returned-rejected'
                    ? returnedOrRejected.length
                    : t.id === 'approved' || t.id === 'approved-salaries'
                      ? approvedSalaries.length
                      : t.id === 'locks' || t.id === 'salary-locks'
                        ? lockedSalaries.length
                        : null;
              return (
                <TabsTrigger
                  key={t.id}
                  value={t.id}
                  className="gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
                >
                  <span>{t.label}</span>
                  {count !== null && count > 0 && (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-foreground group-data-[state=active]:bg-white/20">
                      {count}
                    </span>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>

        <TabsContent value="overview" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-4 w-4" /> Institution-wise Salary Processing Status
              </CardTitle>
              <CardDescription>Scoped to {selectedBranchId === 'ALL' ? 'All Authorized Institutions' : getEntityName(selectedBranchId)} · FY {selectedFinancialYear}</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Institution</TableHead>
                    <TableHead>Total Records</TableHead>
                    <TableHead>Submitted</TableHead><TableHead>Approved</TableHead>
                    <TableHead>Locked</TableHead>
                    <TableHead className="text-right">Total Net Payable</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {branches
                    .filter((b) => selectedBranchId === 'ALL' || [b.id, b.branchId, b.branchCode].includes(selectedBranchId))
                    .map((b) => {
                      const rows = scopedSalaries.filter((s) => [b.id, b.branchId, b.branchCode].includes(s.branchId));
                      const netTotal = total(rows.map(s => s.netSalary));
                      return (
                        <TableRow key={b.id}>
                          <TableCell className="font-medium">{b.name || b.branchName || b.id}</TableCell>
                          {!rows.length ? <TableCell colSpan={5}>No payroll records in scope</TableCell> : <>
                          <TableCell>{rows.length}</TableCell><TableCell>{rows.filter(r => String(r.status || '').toLowerCase() === 'submitted').length}</TableCell>
                          <TableCell>{rows.filter((r) => String(r.status || '').toLowerCase() === 'approved').length}</TableCell>
                          <TableCell>{rows.filter((r) => Boolean(r.isLocked)).length}</TableCell>
                          <TableCell className="text-right font-mono">{netTotal}</TableCell></>}
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="drafts" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Pending Salary Approvals</CardTitle>
              <CardDescription>Pending requests across approval stages. Central Approvals checks your eligibility.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingApprovals.length === 0 ? (
                <p className="text-sm text-muted-foreground">No pending salary approval requests for the selected scope.</p>
              ) : (
                pendingApprovals.map((req) => (
                  <div key={req.id} className="flex items-center justify-between rounded-xl border p-3">
                    <div>
                      <p className="font-semibold">{req.referenceTitle || req.id}</p>
                      <p className="text-xs text-muted-foreground">{getEntityName(req.branchId)} · Stage: {req.approvalStage || 'pending'}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant="secondary">{total([req.amount])}</Badge>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/dashboard?tab=approvals&queue=salary&request=${encodeURIComponent(req.id)}`}>Review in Approvals</Link>
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Returned &amp; Rejected Salary Batches</CardTitle>
            </CardHeader>
            <CardContent>
              {returnedOrRejected.length === 0 ? (
                <p className="text-sm text-muted-foreground">No returned or rejected salary batches in the selected scope.</p>
              ) : (
                <div className="space-y-2">
                  {returnedOrRejected.map((r) => (
                    <div key={r.id} className="flex items-center justify-between rounded-xl border p-3">
                      <span className="font-medium">{r.referenceTitle || r.id}</span>
                      <Badge variant="destructive">{r.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit" className="space-y-4">
          <Button asChild variant="outline">
            <Link href="/dashboard/attendance?tab=detailed-report">Review attendance matrix</Link>
          </Button>
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4" /> Salary Structure &amp; Lock Verification
              </CardTitle>
              <CardDescription>Read-only verification of institution-configured salary structures.</CardDescription>
            </CardHeader>
            <CardContent>
              {structures.length ? structures.map(s => (
                <p key={s.id} className="border-b py-2 text-sm">
                  {getEntityName(s.branchId)} · {s.name} · {s.paymentMode} · {s.isLocked ? 'Locked' : 'No lock recorded'}
                </p>
              )) : 'No salary structures available.'}
            </CardContent>
          </Card>
          <SalaryAuditTab />
        </TabsContent>

        <TabsContent value="review" className="space-y-4">
          <FullReviewTab selectedUser={null} />
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Banknote className="h-4 w-4" /> Approved Salaries ({approvedSalaries.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Total approved net payable: {total(approvedSalaries.map(s => s.netSalary))}
              </p>
            </CardContent>
          </Card>
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Lock className="h-4 w-4" /> Salary Lock Management ({lockedSalaries.length} Locked)
              </CardTitle>
              <CardDescription>Authorized lock/unlock governance preserving audit trails.</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                {lockedSalaries.length} of {scopedSalaries.length} scoped salary records are currently locked.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="disbursement" className="space-y-4">
          <SalaryDisbursementDesk />
        </TabsContent>

        <TabsContent value="revisions_claims" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Payroll corrections and holds</CardTitle>
              <CardDescription>Read-only payroll adjustments, arrears and pending reasons. Separate settlement records are unavailable in this source.</CardDescription>
            </CardHeader>
            <CardContent>
              {adjustments.length ? adjustments.map(s => (
                <div key={s.id} className="border-b py-2 text-sm">
                  <strong>{getEntityName(s.branchId)} · {s.employeeId} · {period(s)}</strong>
                  <p>{s.status} · {s.pendingReason || s.auditRemarks || s.arrearsRemarks}</p>
                  {s.salaryAdjustment && <p>{s.salaryAdjustment.type} · {total([s.salaryAdjustment.amount])}</p>}
                  {s.arrearsAmount != null && <p>Arrears · {total([s.arrearsAmount])}</p>}
                </div>
              )) : 'No payroll corrections or holds in scope.'}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reports" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileBarChart className="h-4 w-4" /> Consolidated Salary Reports
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/dashboard/reports/salary-bill">Open Salary Bill Report</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/dashboard/reports/pending-salaries">Open Pending Salaries Report</Link>
              </Button>
            </CardContent>
          </Card>
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="h-4 w-4" /> Salary Approval Audit Trail
              </CardTitle>
            </CardHeader>
            <CardContent>
              {salaryApprovals.length ? salaryApprovals.map(r => (
                <details key={r.id} className="border-b py-2 text-sm">
                  <summary className="cursor-pointer">{getEntityName(r.branchId)} · {r.referenceTitle || r.id} · {r.status}</summary>
                  {r.history?.length ? r.history.map((event, i) => (
                    <p key={i}>{event.timestamp} · {event.stepRole} · {event.actionByName} · {event.action} {event.comments}</p>
                  )) : 'No workflow history recorded.'}
                </details>
              )) : 'No salary requests in scope.'}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
