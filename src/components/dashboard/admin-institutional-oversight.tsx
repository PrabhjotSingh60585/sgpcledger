'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ArrowUpRight,
  Building2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  Users,
  Wallet,
  CalendarClock,
  ShieldCheck,
} from 'lucide-react';

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);

const normalized = (value?: string | null) => String(value || '').trim().toLowerCase();

type AdminReadSummary = {
  branchCount: number;
  branches: Array<{
    branchId: string;
    branchName: string;
    status: string;
    counts: {
      advances: number;
      pendingAdvances: number;
      expenses: number;
      openExpenses: number;
      bills: number;
      bankAccounts: number;
      parties: number;
    };
    totals: { advances: number; expenses: number; unpaidExpenses: number };
  }>;
  totals: {
    advances: number;
    expenses: number;
    unpaidExpenses: number;
    pendingAdvances: number;
    openExpenses: number;
    bills: number;
    bankAccounts: number;
    parties: number;
    payroll: number;
    allocatedBudget: number;
    feeCollections: number;
    employees: number;
    payrollRecords: number;
    pendingPayroll: number;
    purchaseOrders: number;
    openPurchaseOrders: number;
    leaveRequests: number;
    pendingLeave: number;
    approvalRequests: number;
    pendingApprovals: number;
    budgets: number;
    students: number;
    feeReceipts: number;
    profileUpdates: number;
    staffDocuments: number;
  };
  recentRecords: Array<{
    id: string;
    branchId: string;
    branchName: string;
    module: string;
    date: string;
    title: string;
    amount: number;
    status: string;
  }>;
};

export function AdminInstitutionalOversight() {
  const {
    selectedUserIdForAdmin,
    currentUser,
    salaries = [],
    employees = [],
    purchaseOrders = [],
    leaveRequests = [],
    approvalRequests = [],
  } = useData();

  const [ledgerSummary, setLedgerSummary] = React.useState<AdminReadSummary | null>(null);
  const [ledgerLoading, setLedgerLoading] = React.useState(false);
  const [ledgerError, setLedgerError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    if (!currentUser) {
      setLedgerSummary(null);
      return;
    }

    const loadLedgerSummary = async () => {
      setLedgerLoading(true);
      setLedgerError(null);
      try {
        const token = await currentUser.getIdToken();
        const queryString = selectedUserIdForAdmin
          ? '?branchId=' + encodeURIComponent(selectedUserIdForAdmin)
          : '';
        const response = await fetch('/api/admin/institutional-read' + queryString, {
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok || !result?.success) {
          throw new Error(result?.error || 'Could not load authorized branch financial records.');
        }
        if (!cancelled) setLedgerSummary(result as AdminReadSummary);
      } catch (error) {
        if (!cancelled) {
          setLedgerSummary(null);
          setLedgerError(error instanceof Error ? error.message : 'Could not load branch financial records.');
        }
      } finally {
        if (!cancelled) setLedgerLoading(false);
      }
    };

    void loadLedgerSummary();
    return () => { cancelled = true; };
  }, [currentUser, selectedUserIdForAdmin]);

  const isForBranch = React.useCallback((record: { branchId?: string; userId?: string }, ids: Set<string>) => {
    const recordBranch = normalized(record.branchId);
    const recordUser = normalized(record.userId);
    return Boolean((recordBranch && ids.has(recordBranch)) || (recordUser && ids.has(recordUser)));
  }, []);

  const branchRows = React.useMemo(() => {
    return (ledgerSummary?.branches || []).map((branch) => {
      const identifiers = new Set([normalized(branch.branchId)]);
      return {
        key: branch.branchId,
        label: branch.branchName || branch.branchId,
        identifiers,
        status: branch.status,
        advances: branch.counts.advances,
        expenses: branch.counts.expenses,
        bills: branch.counts.bills,
        staff: employees.filter((record) => isForBranch(record, identifiers)).length,
        payroll: salaries.filter((record) => isForBranch(record, identifiers)).length,
        purchaseOrders: purchaseOrders.filter((record) => isForBranch(record, identifiers)).length,
        pendingLeave: leaveRequests.filter((record) => isForBranch(record, identifiers) && record.status !== 'Approved' && record.status !== 'Rejected').length,
        pendingApprovals: approvalRequests.filter((record) => isForBranch(record, identifiers) && record.status === 'Pending').length,
      };
    }).sort((a, b) => (b.pendingApprovals + b.pendingLeave) - (a.pendingApprovals + a.pendingLeave));
  }, [ledgerSummary, employees, salaries, purchaseOrders, leaveRequests, approvalRequests, isForBranch]);

  const rows = React.useMemo(() => branchRows.map((branch) => ({
    ...branch,
    staff: employees.filter((record) => isForBranch(record, branch.identifiers)).length,
    payroll: salaries.filter((record) => isForBranch(record, branch.identifiers)).length,
    purchaseOrders: purchaseOrders.filter((record) => isForBranch(record, branch.identifiers)).length,
    pendingLeave: leaveRequests.filter((record) => isForBranch(record, branch.identifiers) && record.status !== 'Approved' && record.status !== 'Rejected').length,
    pendingApprovals: approvalRequests.filter((record) => isForBranch(record, branch.identifiers) && record.status === 'Pending').length,
  })).sort((a, b) => (b.pendingApprovals + b.pendingLeave) - (a.pendingApprovals + a.pendingLeave)), [
    branchRows, employees, salaries, purchaseOrders, leaveRequests, approvalRequests, isForBranch,
  ]);

  const pendingApprovals = approvalRequests.filter((request) => request.status === 'Pending');
  const pendingPayroll = salaries.filter((salary) => ['draft', 'review', 'submitted', 'pending', 'returned_for_correction'].includes(String(salary.status).toLowerCase()));
  const pendingLeave = leaveRequests.filter((request) => !['Approved', 'Rejected'].includes(request.status));
  const openPurchaseOrders = purchaseOrders.filter((order) => !['Paid', 'Closed', 'Rejected by Admin', 'Rejected by Branch'].includes(order.status));
  const payrollValue = salaries.reduce((total, salary) => total + Number(salary.netPayable ?? salary.netSalary ?? 0), 0);
  const procurementValue = openPurchaseOrders.reduce((total, order) => {
    const itemsValue = (order.items || []).reduce((sum, item) => sum + Number(item.estimatedAmount || 0), 0);
    return total + Number(order.purchaseDetails?.totalBillAmount ?? itemsValue);
  }, 0);

  const links = [
    { href: '/dashboard/workflows', label: 'Approval policies', icon: ClipboardCheck, detail: 'Workflow stages and approval routing' },
    { href: '/dashboard/salary', label: 'Payroll review', icon: Wallet, detail: 'Salary status and payroll records' },
    { href: '/dashboard/bill-management', label: 'Procurement & bills', icon: FileText, detail: 'Purchase orders and bill verification' },
    { href: '/dashboard/leaves', label: 'Leave register', icon: CalendarClock, detail: 'Pending and completed leave requests' },
    { href: '/dashboard/reports', label: 'Financial reports', icon: GraduationCap, detail: 'Reports, statements, and audit outputs' },
    { href: '/dashboard/user-management', label: 'Access delegation', icon: ShieldCheck, detail: 'Admin → Branch → Staff permissions' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary text-xs font-black uppercase tracking-[0.18em]">
            <ShieldCheck className="h-4 w-4" /> Admin-only read and review workspace
          </div>
          <h2 className="text-2xl md:text-3xl font-black tracking-tight">Institutional Oversight</h2>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Review available branch, payroll, procurement, leave, and approval records from one place. This workspace is read-only; operational changes stay in their dedicated modules.
          </p>
        </div>
        <Badge variant="outline" className="w-fit rounded-full px-3 py-1">
          {selectedUserIdForAdmin ? 'Selected branch scope' : 'Consolidated authorized scope'}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>Branches in directory</CardDescription>
            <Building2 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tabular-nums">{branchRows.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">{branchRows.filter((branch) => branch.status === 'active').length} marked active</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>Pending approvals</CardDescription>
            <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tabular-nums">{pendingApprovals.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">Workflow requests awaiting a decision</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>Payroll records</CardDescription>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tabular-nums">{salaries.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">{money(payrollValue)} total net payable represented</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardDescription>Open procurement</CardDescription>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tabular-nums">{openPurchaseOrders.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">{money(procurementValue)} estimated / recorded value</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" /> Cross-branch financial ledger read access</CardTitle>
          <CardDescription>
            Advances, expenses, uploaded bills, bank-account register counts, and party register counts loaded through a server-verified Admin scope.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {ledgerLoading && <p className="text-sm text-muted-foreground">Loading authorized branch ledgers…</p>}
          {ledgerError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{ledgerError}</p>}
          {!ledgerLoading && !ledgerError && ledgerSummary && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Advances total</p><p className="mt-1 text-lg font-black tabular-nums">{money(ledgerSummary.totals.advances)}</p><p className="text-xs text-muted-foreground">{ledgerSummary.totals.pendingAdvances} pending / draft</p></div>
                <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Expenses total</p><p className="mt-1 text-lg font-black tabular-nums">{money(ledgerSummary.totals.expenses)}</p><p className="text-xs text-muted-foreground">{ledgerSummary.totals.openExpenses} open / not finalized</p></div>
                <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Unpaid / unapproved</p><p className="mt-1 text-lg font-black tabular-nums">{money(ledgerSummary.totals.unpaidExpenses)}</p><p className="text-xs text-muted-foreground">Requires ledger verification</p></div>
                <div className="rounded-xl border p-3"><p className="text-xs text-muted-foreground">Fee collections</p><p className="mt-1 text-lg font-black tabular-nums">{money(ledgerSummary.totals.feeCollections)}</p><p className="text-xs text-muted-foreground">{ledgerSummary.totals.feeReceipts} receipts · {ledgerSummary.totals.students} students</p></div>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Budget allocated</p><p className="mt-1 font-bold tabular-nums">{money(ledgerSummary.totals.allocatedBudget)}</p><p className="text-xs text-muted-foreground">{ledgerSummary.totals.budgets} budget lines</p></div>
                <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Payroll review</p><p className="mt-1 font-bold tabular-nums">{ledgerSummary.totals.pendingPayroll}</p><p className="text-xs text-muted-foreground">Pending payroll records</p></div>
                <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Leave review</p><p className="mt-1 font-bold tabular-nums">{ledgerSummary.totals.pendingLeave}</p><p className="text-xs text-muted-foreground">Unfinalized requests</p></div>
                <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Approval queue</p><p className="mt-1 font-bold tabular-nums">{ledgerSummary.totals.pendingApprovals}</p><p className="text-xs text-muted-foreground">Workflow requests</p></div>
                <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">HR updates</p><p className="mt-1 font-bold tabular-nums">{ledgerSummary.totals.profileUpdates}</p><p className="text-xs text-muted-foreground">Profile update requests</p></div>
                <div className="rounded-xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">Staff dossiers</p><p className="mt-1 font-bold tabular-nums">{ledgerSummary.totals.staffDocuments}</p><p className="text-xs text-muted-foreground">Document records</p></div>
              </div>
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full min-w-[680px] text-sm">
                  <thead className="bg-muted/50 text-left"><tr><th className="px-3 py-3 font-bold">Date</th><th className="px-3 py-3 font-bold">Branch</th><th className="px-3 py-3 font-bold">Register</th><th className="px-3 py-3 font-bold">Reference</th><th className="px-3 py-3 font-bold">Amount</th><th className="px-3 py-3 font-bold">Status</th></tr></thead>
                  <tbody>
                    {ledgerSummary.recentRecords.map((record) => (
                      <tr key={record.branchId + '-' + record.module + '-' + record.id} className="border-t">
                        <td className="whitespace-nowrap px-3 py-3">{record.date || '—'}</td>
                        <td className="px-3 py-3">{record.branchName}</td>
                        <td className="px-3 py-3">{record.module}</td>
                        <td className="max-w-[260px] truncate px-3 py-3" title={record.title}>{record.title}</td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums">{record.amount ? money(record.amount) : '—'}</td>
                        <td className="px-3 py-3"><Badge variant={['Approved', 'Paid', 'Passed'].includes(record.status) ? 'default' : 'secondary'}>{record.status}</Badge></td>
                      </tr>
                    ))}
                    {ledgerSummary.recentRecords.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No recent advance, expense, or bill records were found in the authorized branch scope.</td></tr>}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground">Showing up to 20 recent ledger references. Bank-account details are intentionally not returned by this summary endpoint; only the authorized register count is shown.</p>
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" /> Branch review matrix</CardTitle>
            <CardDescription>Read-only record counts for data currently available to this Admin session.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[680px] text-sm">
                <thead className="bg-muted/50 text-left">
                  <tr>
                    <th className="px-3 py-3 font-bold">Branch</th>
                    <th className="px-3 py-3 font-bold">Staff</th>
                    <th className="px-3 py-3 font-bold">Payroll</th>
                    <th className="px-3 py-3 font-bold">Advances</th>
                    <th className="px-3 py-3 font-bold">Expenses</th>
                    <th className="px-3 py-3 font-bold">Bills</th>
                    <th className="px-3 py-3 font-bold">Open leave</th>
                    <th className="px-3 py-3 font-bold">Approvals</th>
                    <th className="px-3 py-3 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((branch) => (
                    <tr key={branch.key} className="border-t">
                      <td className="px-3 py-3">
                        <div className="font-semibold">{branch.label}</div>
                        <div className="text-xs text-muted-foreground">{branch.key}</div>
                      </td>
                      <td className="px-3 py-3 tabular-nums">{branch.staff}</td>
                      <td className="px-3 py-3 tabular-nums">{branch.payroll}</td>
                      <td className="px-3 py-3 tabular-nums">{branch.advances}</td>
                      <td className="px-3 py-3 tabular-nums">{branch.expenses}</td>
                      <td className="px-3 py-3 tabular-nums">{branch.bills}</td>
                      <td className="px-3 py-3 tabular-nums">{branch.pendingLeave}</td>
                      <td className="px-3 py-3 tabular-nums">{branch.pendingApprovals}</td>
                      <td className="px-3 py-3"><Badge variant={branch.status === 'active' ? 'default' : 'secondary'}>{branch.status || 'registered'}</Badge></td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr><td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">{ledgerLoading ? 'Loading authorized branch directory…' : 'No branch records are available in this Admin account’s authorized scope.'}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Counts reflect the records loaded and authorized by the current session; they are not a substitute for a finalized financial statement.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><ClipboardCheck className="h-5 w-5" /> Review priorities</CardTitle>
            <CardDescription>Items to inspect before approving or escalating.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Link href="/dashboard/workflows" className="flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50">
              <span><span className="block font-semibold">Approval queue</span><span className="text-xs text-muted-foreground">{pendingApprovals.length} pending request(s)</span></span>
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </Link>
            <Link href="/dashboard/salary" className="flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50">
              <span><span className="block font-semibold">Payroll status</span><span className="text-xs text-muted-foreground">{pendingPayroll.length} draft / review / submitted record(s)</span></span>
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </Link>
            <Link href="/dashboard/leaves" className="flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50">
              <span><span className="block font-semibold">Leave decisions</span><span className="text-xs text-muted-foreground">{pendingLeave.length} request(s) not finalized</span></span>
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </Link>
            <Link href="/dashboard/bill-management" className="flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors hover:bg-muted/50">
              <span><span className="block font-semibold">Procurement review</span><span className="text-xs text-muted-foreground">{openPurchaseOrders.length} order(s) not closed</span></span>
              <ArrowUpRight className="h-4 w-4 shrink-0" />
            </Link>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" /> Read and review shortcuts</CardTitle>
          <CardDescription>Jump directly to the appropriate module instead of performing branch-level operational work from the Admin overview.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <Button key={item.href} asChild variant="outline" className="h-auto min-h-20 justify-start whitespace-normal rounded-xl p-4 text-left">
                <Link href={item.href}>
                  <Icon className="mr-3 h-5 w-5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">{item.label}</span>
                    <span className="mt-1 block text-xs font-normal text-muted-foreground">{item.detail}</span>
                  </span>
                  <ArrowUpRight className="ml-2 h-4 w-4 shrink-0" />
                </Link>
              </Button>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
