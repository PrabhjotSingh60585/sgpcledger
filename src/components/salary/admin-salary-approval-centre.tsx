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
import DetailedAttendanceReport from '@/app/dashboard/salary/detailed-attendance-report';
import FullReviewTab from '@/app/dashboard/salary/full-review-tab';
import { SalaryDisbursementDesk } from '@/components/salary/salary-disbursement-desk';

const ADMIN_SALARY_TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'pending-approvals', label: 'Pending Approvals' },
  { id: 'attendance-verification', label: 'Attendance Verification' },
  { id: 'salary-structure', label: 'Salary Structure' },
  { id: 'salary-audit', label: 'Salary Audit' },
  { id: 'salary-verification', label: 'Salary Verification' },
  { id: 'returned-rejected', label: 'Returned & Rejected' },
  { id: 'approved-salaries', label: 'Approved Salaries' },
  { id: 'disbursement-verification', label: 'Disbursement Verification' },
  { id: 'lock-management', label: 'Salary Lock Management' },
  { id: 'consolidated-reports', label: 'Consolidated Reports' },
  { id: 'audit-trail', label: 'Audit Trail' },
] as const;

export function AdminSalaryApprovalCentre() {
  const { salaries = [], branches = [], approvalRequests = [], getEntityName } = useData();
  const { selectedFinancialYear } = useFinancialYear();
  const [activeTab, setActiveTab] = React.useState<string>('overview');
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = React.useState<string>('ALL');

  const months = React.useMemo(() => {
    const set = new Set<string>();
    salaries.forEach((s) => {
      if (s.month && s.year) set.add(`${s.month}-${s.year}`);
    });
    return Array.from(set).sort();
  }, [salaries]);

  const scopedSalaries = React.useMemo(() => {
    return salaries.filter((s) => {
      if (selectedBranchId !== 'ALL' && s.branchId !== selectedBranchId) return false;
      if (selectedMonth !== 'ALL' && `${s.month}-${s.year}` !== selectedMonth) return false;
      return true;
    });
  }, [salaries, selectedBranchId, selectedMonth]);

  const salaryApprovals = React.useMemo(
    () =>
      approvalRequests.filter(
        (r) =>
          String(r.module || '').toLowerCase() === 'salary' &&
          (selectedBranchId === 'ALL' || r.branchId === selectedBranchId)
      ),
    [approvalRequests, selectedBranchId]
  );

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
            <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
              <SelectTrigger className="w-[210px] bg-white/10 border-white/20 text-white">
                <SelectValue placeholder="All Institutions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Authorized Institutions</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name || b.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger className="w-[160px] bg-white/10 border-white/20 text-white">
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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="rounded-2xl">
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">Pending Approvals</p>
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
          <TabsList className="inline-flex h-auto min-w-full justify-start gap-1 rounded-2xl border bg-card p-1">
            {ADMIN_SALARY_TABS.map((t) => (
              <TabsTrigger key={t.id} value={t.id} className="rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap">
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="overview">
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
                    <TableHead>Approved</TableHead>
                    <TableHead>Locked</TableHead>
                    <TableHead className="text-right">Total Net Payable</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {branches
                    .filter((b) => selectedBranchId === 'ALL' || b.id === selectedBranchId)
                    .map((b) => {
                      const rows = scopedSalaries.filter((s) => s.branchId === b.id);
                      const netTotal = rows.reduce((sum, s) => sum + (Number(s.netSalary) || 0), 0);
                      return (
                        <TableRow key={b.id}>
                          <TableCell className="font-medium">{b.name || b.id}</TableCell>
                          <TableCell>{rows.length}</TableCell>
                          <TableCell>{rows.filter((r) => String(r.status || '').toLowerCase() === 'approved').length}</TableCell>
                          <TableCell>{rows.filter((r) => Boolean(r.isLocked)).length}</TableCell>
                          <TableCell className="text-right font-mono">{inr.format(netTotal)}</TableCell>
                        </TableRow>
                      );
                    })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="pending-approvals">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Pending Salary Approvals</CardTitle>
              <CardDescription>Batches awaiting Auditor/Admin review through the canonical approval workflow.</CardDescription>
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
                      <Badge variant="secondary">{inr.format(Number(req.amount) || 0)}</Badge>
                      <Button asChild size="sm" variant="outline">
                        <Link href="/dashboard?tab=approvals">Review in Approvals</Link>
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendance-verification">
          <DetailedAttendanceReport />
        </TabsContent>

        <TabsContent value="salary-structure">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4" /> Salary Structure &amp; Lock Verification
              </CardTitle>
              <CardDescription>Read-only verification of institution-configured salary structures.</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Showing {scopedSalaries.length} salary records across {selectedBranchId === 'ALL' ? branches.length : 1} institution(s).
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="salary-audit">
          <SalaryAuditTab />
        </TabsContent>

        <TabsContent value="salary-verification">
          <FullReviewTab selectedUser={null} />
        </TabsContent>

        <TabsContent value="returned-rejected">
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

        <TabsContent value="approved-salaries">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Banknote className="h-4 w-4" /> Approved Salaries ({approvedSalaries.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Total approved net payable: {inr.format(approvedSalaries.reduce((s, r) => s + (Number(r.netSalary) || 0), 0))}
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="disbursement-verification">
          <SalaryDisbursementDesk />
        </TabsContent>

        <TabsContent value="lock-management">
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

        <TabsContent value="consolidated-reports">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileBarChart className="h-4 w-4" /> Consolidated Salary Reports
              </CardTitle>
            </CardHeader>
            <CardContent className="flex gap-2">
              <Button asChild variant="outline">
                <Link href="/dashboard/reports/salary-bill">Open Salary Bill Report</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/dashboard/reports/pending-salaries">Open Pending Salaries Report</Link>
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit-trail">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="h-4 w-4" /> Salary Approval Audit Trail
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Tracking {salaryApprovals.length} salary approval workflow record(s) with immutable actor/timestamp history.
              </p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
