'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Building2, ClipboardCheck, FileText, Search, Wallet, Users, ArrowUpRight, ShieldCheck } from 'lucide-react';
import type { Advance, Expense, LeaveRequest, PurchaseOrder, Salary } from '@/lib/types';

type ReadRow = {
  id: string;
  branchId?: string;
  title: string;
  detail: string;
  status: string;
  amount?: number;
  date?: string;
  href: string;
};

const money = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
}).format(Number.isFinite(value) ? value : 0);

const dateLabel = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase();

function statusTone(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  const value = status.toLowerCase();
  if (value.includes('reject')) return 'destructive';
  if (value.includes('approv') || value === 'paid' || value === 'closed') return 'default';
  if (value.includes('pending') || value.includes('submitted') || value.includes('review') || value.includes('branch')) return 'secondary';
  return 'outline';
}

export function AdminInstitutionalReadDesk({ scope = 'institution' }: { scope?: 'institution' | 'branch' }) {
  const {
    branches, safeNonAdminUsers, advances, expenses, salaries, purchaseOrders, leaveRequests,
  } = useData();
  const [query, setQuery] = React.useState('');
  const [branchFilter, setBranchFilter] = React.useState('all');
  const isBranchScope = scope === 'branch';

  const branchUsers = React.useMemo(() => (safeNonAdminUsers || []).filter((user: any) => {
    const role = normalize(user.role);
    const email = normalize(user.email);
    return role === 'branch' || role === 'branch_manager' || email.includes('babaajapalsingh');
  }), [safeNonAdminUsers]);

  const branchNames = React.useMemo(() => {
    const map = new Map<string, string>();
    (branches || []).forEach((branch: any) => {
      const label = branch.branchName || branch.name || branch.branchCode || branch.id;
      [branch.id, branch.branchId, branch.branchCode].filter(Boolean).forEach((key: string) => map.set(key, label));
    });
    branchUsers.forEach((branch: any) => {
      const label = branch.displayName || branch.branchName || branch.name || branch.email || branch.uid;
      [branch.uid, branch.branchId, branch.branchCode, branch.email].filter(Boolean).forEach((key: string) => map.set(key, label));
    });
    // Ensure Baba Ajapal Singh aliases map to clean institutional label
    const babaLabel = 'Baba Ajapal Singh Khalsa Public School, Nabha';
    map.set('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2', babaLabel);
    map.set('babaajapalsingh@gmail.com', babaLabel);
    map.set('babaajapalsingh@gamil.com', babaLabel);
    map.set('babaajapalsingh-branch-uid', babaLabel);
    map.set('baba-ajapal-singh-01', babaLabel);
    return map;
  }, [branches, branchUsers]);

  const rows = React.useMemo(() => {
    const result: ReadRow[] = [];
    (advances || []).forEach((item: Advance) => result.push({
      id: item.id, branchId: item.branchId, title: item.purpose || item.description || item.requestId || 'Advance',
      detail: item.requestId || item.budget || 'Advance request', status: item.status,
      amount: Number(item.approvedAmount ?? item.amount) || 0, date: item.date, href: '/dashboard/advances',
    }));
    (expenses || []).forEach((item: Expense) => result.push({
      id: item.id, branchId: item.branchId, title: item.description || item.firmName || item.billNo || 'Expense',
      detail: [item.category, item.paymentMode, item.billNo].filter(Boolean).join(' · ') || 'Expense record',
      status: item.status, amount: Number(item.amount) || 0, date: item.date, href: '/dashboard/expenses',
    }));
    (purchaseOrders || []).forEach((item: PurchaseOrder) => result.push({
      id: item.id, branchId: item.branchId, title: item.purpose || 'Purchase order',
      detail: (item.items || []).slice(0, 2).map((part) => part.name).filter(Boolean).join(', ') || item.id,
      status: item.status, amount: Number(item.purchaseDetails?.totalBillAmount) || (item.items || []).reduce((sum, part) => sum + (Number(part.estimatedAmount) || 0), 0),
      date: item.createdAt, href: '/dashboard/bill-management',
    }));
    (salaries || []).forEach((item: Salary) => result.push({
      id: item.id, branchId: item.branchId, title: item.employeeId || 'Salary record',
      detail: `Payroll · ${String(item.month).padStart(2, '0')}/${item.year}`,
      status: item.status, amount: Number(item.netPayable ?? item.netSalary) || 0,
      date: `${item.year}-${String(item.month).padStart(2, '0')}-01`, href: '/dashboard/salary',
    }));
    (leaveRequests || []).forEach((item: LeaveRequest) => result.push({
      id: item.id, branchId: item.branchId, title: item.staffSnapshot?.name || item.employeeId || 'Leave request',
      detail: [item.staffSnapshot?.designation, item.employeeId].filter(Boolean).join(' · ') || 'Staff leave request',
      status: String((item as any).status || (item as any).approvalStatus || 'Submitted'),
      date: String((item as any).createdAt || (item as any).startDate || ''), href: '/dashboard/leaves',
    }));
    return result.sort((a, b) => (Date.parse(b.date || '') || 0) - (Date.parse(a.date || '') || 0));
  }, [advances, expenses, purchaseOrders, salaries, leaveRequests]);

  const visibleRows = React.useMemo(() => {
    const q = normalize(query);
    return rows.filter((row) => {
      const selectedRegistryBranch = (branches || []).find((branch: any) => branch.id === branchFilter);
      const selectedBranchUser = branchUsers.find((branch: any) => branch.uid === branchFilter);
      const selectedAliases = [
        selectedRegistryBranch?.id,
        selectedRegistryBranch?.branchId,
        selectedRegistryBranch?.branchCode,
        selectedRegistryBranch?.contactEmail,
        selectedBranchUser?.uid,
        selectedBranchUser?.branchId,
        selectedBranchUser?.branchCode,
        selectedBranchUser?.email,
      ].filter(Boolean);

      // If branchFilter is Baba Ajapal Singh, include all known aliases
      if (branchFilter === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || String(branchFilter).includes('babaajapalsingh')) {
        selectedAliases.push('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2', 'babaajapalsingh@gmail.com', 'babaajapalsingh@gamil.com', 'babaajapalsingh-branch-uid', 'baba-ajapal-singh-01');
      }

      const matchesBranch = branchFilter === 'all' || selectedAliases.includes(row.branchId || '');
      const matchesQuery = !q || [row.title, row.detail, row.status, row.id, row.branchId, branchNames.get(row.branchId || '')]
        .some((value) => normalize(value).includes(q));
      return matchesBranch && matchesQuery;
    }).slice(0, 100);
  }, [rows, query, branchFilter, branchNames, branches, branchUsers]);

  const pendingCount = rows.filter((row) => {
    const status = normalize(row.status);
    return status.includes('pending') || status.includes('submitted') || status.includes('review') || status.includes('awaiting') || status.includes('with branch') || status.includes('with accountant');
  }).length;
  const moduleStats = [
    { label: 'Branches registered', value: String(branches?.length || branchUsers.length), icon: Building2 },
    { label: 'Advance records', value: String(advances?.length || 0), icon: Wallet },
    { label: 'Payroll records', value: String(salaries?.length || 0), icon: Users },
    { label: 'Items needing review', value: String(pendingCount), icon: ClipboardCheck },
  ];

  return (
    <Card className="overflow-hidden border shadow-sm">
      <CardHeader className="gap-3 bg-muted/20">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-primary"><ShieldCheck className="h-4 w-4" /><span className="text-xs font-bold uppercase tracking-wider">{isBranchScope ? 'Principal · Assigned Branch' : 'Institutional Oversight · Read & Review'}</span></div>
            <CardTitle className="text-xl">{isBranchScope ? 'Assigned Branch Records' : 'Institutional Data Access Desk'}</CardTitle>
            <CardDescription>{isBranchScope ? 'Read-only view of finance, payroll, procurement and leave records loaded for your assigned branch. Approval actions remain in the Principal review inbox.' : 'Consolidated read access to finance, payroll, procurement and leave records across branches. Use the approval inbox to sanction or return submitted requests.'}</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline"><Link href="/dashboard/reports">Open Reports <ArrowUpRight className="ml-1 h-3.5 w-3.5" /></Link></Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {moduleStats.map(({ label, value, icon: Icon }) => (
            <div key={label} className="rounded-xl border bg-background p-3">
              <div className="flex items-center justify-between gap-2 text-muted-foreground"><span className="text-xs">{label}</span><Icon className="h-4 w-4 shrink-0" /></div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
            </div>
          ))}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 p-4 md:p-6">
        <div className={isBranchScope ? "grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]" : "grid gap-3 md:grid-cols-[minmax(0,1fr)_240px_auto]"}>
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, record ID, status or branch…" className="pl-9" /></div>
          {!isBranchScope && <Select value={branchFilter} onValueChange={setBranchFilter}>
            <SelectTrigger aria-label="Filter records by branch"><SelectValue placeholder="All branches" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All branches</SelectItem>
              {(branches || []).map((branch: any) => <SelectItem key={branch.id} value={branch.id}>{branch.branchName || branch.name || branch.id}</SelectItem>)}
              {branchUsers.filter((branch: any) => !(branches || []).some((item: any) => [item.id, item.branchId, item.branchCode].includes(branch.uid))).map((branch: any) => <SelectItem key={branch.uid} value={branch.uid}>{branch.displayName || branch.branchName || branch.email || branch.uid}</SelectItem>)}
            </SelectContent>
          </Select>}
          <Button variant="ghost" onClick={() => { setQuery(''); setBranchFilter('all'); }}>Clear filters</Button>
        </div>
        <Tabs defaultValue="all" className="w-full">
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
            <TabsTrigger value="all">All records</TabsTrigger>
            <TabsTrigger value="finance">Finance</TabsTrigger>
            <TabsTrigger value="procurement">Procurement</TabsTrigger>
            <TabsTrigger value="payroll">Payroll</TabsTrigger>
            <TabsTrigger value="leave">Leave</TabsTrigger>
          </TabsList>
          {[
            { value: 'all', rows: visibleRows },
            { value: 'finance', rows: visibleRows.filter((row) => row.href === '/dashboard/advances' || row.href === '/dashboard/expenses') },
            { value: 'procurement', rows: visibleRows.filter((row) => row.href === '/dashboard/bill-management') },
            { value: 'payroll', rows: visibleRows.filter((row) => row.href === '/dashboard/salary') },
            { value: 'leave', rows: visibleRows.filter((row) => row.href === '/dashboard/leaves') },
          ].map(({ value, rows: tabRows }) => (
            <TabsContent key={value} value={value} className="mt-3">
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full min-w-[760px] text-sm">
                  <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                    <tr><th className="px-3 py-3 font-semibold">Record / Purpose</th><th className="px-3 py-3 font-semibold">Branch</th><th className="px-3 py-3 font-semibold">Date</th><th className="px-3 py-3 font-semibold">Amount</th><th className="px-3 py-3 font-semibold">Status</th><th className="px-3 py-3 text-right font-semibold">Access</th></tr>
                  </thead>
                  <tbody className="divide-y">
                    {tabRows.map((row) => (
                      <tr key={`${row.href}:${row.id}`} className="hover:bg-muted/30">
                        <td className="max-w-[280px] px-3 py-3"><div className="truncate font-medium" title={row.title}>{row.title}</div><div className="mt-0.5 truncate text-xs text-muted-foreground" title={row.detail}>{row.detail}</div></td>
                        <td className="px-3 py-3 text-xs">{branchNames.get(row.branchId || '') || row.branchId || 'Central'}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-xs text-muted-foreground">{dateLabel(row.date)}</td>
                        <td className="whitespace-nowrap px-3 py-3 font-medium tabular-nums">{row.amount === undefined ? '—' : money(row.amount)}</td>
                        <td className="px-3 py-3"><Badge variant={statusTone(row.status)}>{row.status}</Badge></td>
                        <td className="px-3 py-3 text-right"><span className="text-xs font-medium text-muted-foreground">Read-only summary</span></td>
                      </tr>
                    ))}
                    {tabRows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-muted-foreground"><FileText className="mx-auto mb-2 h-5 w-5" />No records match the current filters.</td></tr>}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Showing up to 100 matching records from data currently loaded for this admin session. Approval actions remain in the approval inbox; this desk is for review and navigation.</p>
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
}
