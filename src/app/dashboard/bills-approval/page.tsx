'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ExpensesTable } from '@/components/expenses/expenses-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getBillApprovalColumns } from './columns';
import { Landmark, ArrowLeft, ShieldCheck, AlertCircle } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RaiseAuditObjectionButton } from '@/components/audit/audit-objection-dialog';

export default function BillsApprovalPage() {
  const { expenses = [], currentUserRole, currentUserProfile, isSuperAdmin, selectedUserIdForAdmin, setSelectedUserIdForAdmin, safeNonAdminUsers = [] } = useData();
  const [filter, setFilter] = React.useState<'pending' | 'all'>('pending');

  const role = String(currentUserRole || currentUserProfile?.role || '').toLowerCase();
  const isAuthorized = isSuperAdmin || ['admin', 'auditor', 'internal_auditor', 'accountant', 'executive', 'branch', 'branch_manager', 'superadmin', 'super-admin', 'super_admin', 'developer', 'head_office', 'principal'].includes(role);

  const columns = React.useMemo(() => getBillApprovalColumns(), []);

  const data = React.useMemo(() => {
    const list = expenses || [];
    if (filter === 'pending') {
      return list.filter((e) => e.status !== 'Approved' && e.status !== 'Rejected');
    }
    return list;
  }, [expenses, filter]);

  if (!isAuthorized) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <Card className="rounded-2xl border-amber-200 bg-amber-50/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-900">
              <AlertCircle className="h-5 w-5 text-amber-600" />
              Approval Authorization Required
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-amber-800">
            You do not have the required permissions to review or approve bills. Please contact your administrator.
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-8">
      {/* HEADER */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b pb-5">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center font-black">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900">
              Bills Approval Desk
            </h1>
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
              Institutional Bill & Expense Vouching Queue
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <RaiseAuditObjectionButton
            preset={{
              module: 'Purchase & Bills',
              observation: 'Bill invoice / quotation / ₹5,000 threshold discrepancy observed in Bills Approval queue.',
            }}
          />
          {currentUserRole === 'admin' && (
            <Select value={selectedUserIdForAdmin || 'all-branches'} onValueChange={(value) => setSelectedUserIdForAdmin(value === 'all-branches' ? null : value)}>
              <SelectTrigger className="w-[260px] text-xs font-bold"><SelectValue placeholder="All Branches" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all-branches">All branches</SelectItem>
                {safeNonAdminUsers.map((branch: any) => <SelectItem key={branch.uid} value={branch.uid}>{branch.displayName || branch.email} · {branch.uid}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button
            variant={filter === 'pending' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('pending')}
            className="text-xs font-bold"
          >
            Pending Review
          </Button>
          <Button
            variant={filter === 'all' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter('all')}
            className="text-xs font-bold"
          >
            All Bills
          </Button>
          <Link href="/dashboard/auditor">
            <Button variant="ghost" size="sm" className="text-xs gap-1.5">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Auditor Desk
            </Button>
          </Link>
        </div>
      </div>

      {/* SUMMARY BANNER */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="rounded-2xl border-slate-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase">Pending Invoices</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tabular-nums text-slate-900">
              {expenses.filter((e) => e.status !== 'Approved' && e.status !== 'Rejected').length}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Awaiting authorized action</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase">Approved This Period</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black tabular-nums text-emerald-600">
              {expenses.filter((e) => e.status === 'Approved').length}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Passed audit verification</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase">Compliance Gate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> CA ₹5,000 Threshold
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Secretary Education gate enforced on &gt; ₹5,000</p>
          </CardContent>
        </Card>
      </div>

      {/* BILLS TABLE */}
      <Card className="rounded-2xl border-slate-200 overflow-hidden">
        <CardHeader className="border-b bg-slate-50/50 p-4">
          <CardTitle className="text-sm font-bold text-slate-800">
            {filter === 'pending' ? 'Pending Bills Requiring Action' : 'All Institutional Bills'}
          </CardTitle>
          <CardDescription className="text-xs">
            Review supplier attachments, amounts, and forward or approve according to established workflow stages.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4">
          <ExpensesTable columns={columns} data={data} />
        </CardContent>
      </Card>
    </div>
  );
}
