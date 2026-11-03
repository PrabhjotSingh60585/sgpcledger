'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Landmark, ArrowUpRight, CheckCircle2, AlertCircle, FileText, Download } from 'lucide-react';
import { Expense, Party, PurchaseOrder } from '@/lib/types';
import { format } from 'date-fns';
import Link from 'next/link';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
});

export function GrantFinanceLinkageTab({
  grants,
  dateRange,
}: {
  grants: Party[];
  dateRange?: { from: string; to: string };
}) {
  const { expenses, purchaseOrders, bankDetails, getEntityName } = useData();
  const [selectedGrantFilter, setSelectedGrantFilter] = React.useState<string>('All');
  const [selectedStatusFilter, setSelectedStatusFilter] = React.useState<string>('All');

  // Filter expenses and purchase orders that are posted or linked to grants
  const grantExpenses = React.useMemo(() => {
    return (expenses || []).filter(e => {
      if (dateRange && !(String(e.date || '').slice(0, 10) >= dateRange.from && String(e.date || '').slice(0, 10) <= dateRange.to)) return false;
      const isGrantParty = grants.some(g => g.id === e.partyId);
      const hasGrantLink = Boolean(e.grantId);
      return isGrantParty || hasGrantLink;
    });
  }, [expenses, grants, dateRange?.from, dateRange?.to]);

  const filteredExpenses = React.useMemo(() => {
    return grantExpenses.filter(e => {
      const matchGrant = selectedGrantFilter === 'All' || e.partyId === selectedGrantFilter || e.grantId === selectedGrantFilter;
      const matchStatus = selectedStatusFilter === 'All' || e.billStatus === selectedStatusFilter;
      return matchGrant && matchStatus;
    });
  }, [grantExpenses, selectedGrantFilter, selectedStatusFilter]);

  const totalPostedExpense = filteredExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const totalPassedBills = filteredExpenses.filter(e => e.billStatus === 'Passed Bill').reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const totalUnpassedBills = filteredExpenses.filter(e => e.billStatus === 'Unpassed Bill').reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="rounded-[2.5rem] border-none shadow-md bg-white dark:bg-slate-900 p-6">
          <div className="text-[10px] font-black uppercase text-muted-foreground tracking-widest mb-1">
            Total Posted Grant Expenditure
          </div>
          <div className="text-3xl font-black text-slate-900 dark:text-slate-50">
            {currencyFormatter.format(totalPostedExpense)}
          </div>
          <p className="text-xs text-muted-foreground mt-1">Official ledger transactions linked to grants</p>
        </Card>

        <Card className="rounded-[2.5rem] border-none shadow-md bg-white dark:bg-slate-900 p-6">
          <div className="text-[10px] font-black uppercase text-emerald-600 tracking-widest mb-1">
            Passed & Disbursed Bills
          </div>
          <div className="text-3xl font-black text-emerald-600">
            {currencyFormatter.format(totalPassedBills)}
          </div>
          <p className="text-xs text-muted-foreground mt-1">Authorized for payment / paid from bank</p>
        </Card>

        <Card className="rounded-[2.5rem] border-none shadow-md bg-white dark:bg-slate-900 p-6">
          <div className="text-[10px] font-black uppercase text-amber-600 tracking-widest mb-1">
            Unpassed Bills / Pending Audit
          </div>
          <div className="text-3xl font-black text-amber-600">
            {currencyFormatter.format(totalUnpassedBills)}
          </div>
          <p className="text-xs text-muted-foreground mt-1">Awaiting authorized accountant verification</p>
        </Card>
      </div>

      <Card className="rounded-[2.5rem] border-none shadow-xl bg-white/70 dark:bg-slate-900/70 backdrop-blur-md">
        <CardHeader className="bg-muted/30 border-b py-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-xl font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Landmark className="w-5 h-5 text-indigo-600" />
              Finance Ledger Postings & Voucher Reconciliation
            </CardTitle>
            <CardDescription className="text-sm font-medium">
              Only authorized finance transactions from the official finance module appear here. Grant utilization reconciles 1-to-1 with posted bank and cash book vouchers.
            </CardDescription>
          </div>

          <div className="flex items-center gap-3">
            <Select value={selectedGrantFilter} onValueChange={setSelectedGrantFilter}>
              <SelectTrigger className="w-[200px] rounded-xl h-9 text-xs">
                <SelectValue placeholder="All Grants" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All" className="text-xs">All Grants</SelectItem>
                {grants.map(g => (
                  <SelectItem key={g.id} value={g.id} className="text-xs">
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={selectedStatusFilter} onValueChange={setSelectedStatusFilter}>
              <SelectTrigger className="w-[150px] rounded-xl h-9 text-xs">
                <SelectValue placeholder="Bill Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All" className="text-xs">All Statuses</SelectItem>
                <SelectItem value="Passed Bill" className="text-xs">Passed Bill</SelectItem>
                <SelectItem value="Unpassed Bill" className="text-xs">Unpassed Bill</SelectItem>
              </SelectContent>
            </Select>

            <Link href="/dashboard/expenses">
              <Button size="sm" variant="outline" className="h-9 rounded-xl text-xs font-bold gap-1">
                <ArrowUpRight className="w-3.5 h-3.5" />
                Open Finance Ledger
              </Button>
            </Link>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="pl-6 text-[10px] font-black uppercase">Voucher ID & Date</TableHead>
                <TableHead className="text-[10px] font-black uppercase">Grant Head</TableHead>
                <TableHead className="text-[10px] font-black uppercase">Payee / Vendor</TableHead>
                <TableHead className="text-[10px] font-black uppercase">Particulars / Bill Ref</TableHead>
                <TableHead className="text-[10px] font-black uppercase">Payment Mode</TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase">Amount Posted</TableHead>
                <TableHead className="text-center pr-6 text-[10px] font-black uppercase">Audit Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredExpenses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-12 text-muted-foreground italic">
                    No finance vouchers currently recorded for this grant portfolio.
                  </TableCell>
                </TableRow>
              ) : (
                filteredExpenses.map(exp => {
                  const grant = grants.find(g => g.id === exp.partyId || g.id === exp.grantId);

                  return (
                    <TableRow key={exp.id} className="hover:bg-muted/10 border-b">
                      <TableCell className="pl-6">
                        <div className="font-mono font-bold text-xs text-foreground">
                          {exp.letterNo || `EXP-${exp.id.slice(0, 8)}`}
                        </div>
                        <div className="text-[10px] text-muted-foreground">{exp.date?.slice(0, 10)}</div>
                      </TableCell>
                      <TableCell className="font-bold text-xs text-foreground">
                        {grant?.name || getEntityName(exp.partyId)}
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-semibold text-foreground">{exp.firmName || 'Vendor / Contractor'}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">Bill #{exp.billNo || 'Direct'}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-xs font-medium text-foreground max-w-[260px] truncate">
                          {exp.description}
                        </div>
                        {exp.verifiedGrnNumber && (
                          <div className="text-[10px] text-emerald-600 font-mono">GRN: {exp.verifiedGrnNumber}</div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] font-mono">
                          {exp.paymentMode}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono font-black text-sm text-foreground">
                        {currencyFormatter.format(exp.amount)}
                      </TableCell>
                      <TableCell className="text-center pr-6">
                        <Badge
                          className={
                            exp.billStatus === 'Passed Bill'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }
                        >
                          {exp.billStatus}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
            {filteredExpenses.length > 0 && (
              <TableFooter className="bg-slate-900 text-white font-bold">
                <TableRow className="border-none">
                  <TableCell colSpan={5} className="pl-6 py-4 uppercase text-xs tracking-wider text-slate-300">
                    Total Grant Utilization in Finance Ledger
                  </TableCell>
                  <TableCell className="text-right font-mono text-base text-emerald-400">
                    {currencyFormatter.format(totalPostedExpense)}
                  </TableCell>
                  <TableCell className="pr-6"></TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
