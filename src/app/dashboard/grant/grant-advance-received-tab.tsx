'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  AlertCircle,
  Banknote,
  FileCheck2,
  HandCoins,
  Search,
  TrendingDown,
  Wallet,
  ShieldCheck,
  CheckCircle2,
  Eye,
  FileText,
  Clock,
  Landmark,
} from 'lucide-react';
import type { Advance, Bill, Expense, Party } from '@/lib/types';
import { RecordGrantAdvanceDialog } from './record-grant-advance-dialog';
import { calculateGrantAdvancePosition, isDateInGrantPeriod } from '@/lib/grant-financial-engine';
import { getFinancialYearBounds, useFinancialYear } from '@/context/financial-year-context';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

type Props = {
  grants: Party[];
  advances: Advance[];
  expenses: Expense[];
  bills: Bill[];
};

export function GrantAdvanceReceivedTab({ grants, advances, expenses, bills }: Props) {
  const { selectedFinancialYear } = useFinancialYear();
  const period = React.useMemo(() => {
    const bounds = selectedFinancialYear === 'ALL' ? null : getFinancialYearBounds(selectedFinancialYear);
    return bounds ? { from: bounds.start, to: bounds.end } : undefined;
  }, [selectedFinancialYear]);
  const periodLabel = selectedFinancialYear === 'ALL' ? 'all financial years' : `FY ${selectedFinancialYear}`;
  const [grantFilter, setGrantFilter] = React.useState('all');
  const [query, setQuery] = React.useState('');
  const [inspectingAdvance, setInspectingAdvance] = React.useState<any | null>(null);

  // Filtered Grants based on dropdown
  const filteredGrants = React.useMemo(() => {
    return (grants || []).filter(g => g.type === 'Grant' && (grantFilter === 'all' || g.id === grantFilter));
  }, [grants, grantFilter]);

  // Total Sanctioned Amount across selected grants
  const totalSanctioned = React.useMemo(() => {
    return filteredGrants.reduce((sum, g) => sum + Number(g.sanctionedAmount ?? g.preapprovedAmount ?? 0), 0);
  }, [filteredGrants]);

  // Reconciled Rows with Finance & Voucher Linkage
  const rows = React.useMemo(() => {
    // 1. Filter valid grant advances
    const grantAdvances = advances
      .filter(a => a.status !== 'Draft' && a.status !== 'Rejected')
      .filter(a => {
        const linkedGrant = grants.find(g =>
          (a as any).grantId === g.id ||
          a.budgetHeadId === g.id ||
          (a.isGrantAdvance && (a.budget === g.name || a.description?.toLowerCase().includes(g.name.toLowerCase())))
        );
        return Boolean(a.isGrantAdvance || linkedGrant);
      })
      .filter(a => {
        const linkedGrant = grants.find(g =>
          (a as any).grantId === g.id ||
          a.budgetHeadId === g.id ||
          (a.isGrantAdvance && (a.budget === g.name || a.description?.toLowerCase().includes(g.name.toLowerCase())))
        );
        return grantFilter === 'all' || linkedGrant?.id === grantFilter || (a as any).grantId === grantFilter;
      })
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))); // Sort chronological for bill allocation

    // 2. Pre-index expenses and bills by grant
    const grantBillsMap = new Map<string, { expenses: Expense[]; bills: Bill[] }>();
    grants.forEach(g => {
      const gExpenses = expenses.filter(e =>
        !['Draft', 'Rejected'].includes(e.status) &&
        (e.partyId === g.id || e.grantId === g.id || (e as any).budgetHeadId === g.id)
      );
      const expIds = new Set(gExpenses.map(e => e.id));
      const expBillIds = new Set(gExpenses.flatMap(e => e.billIds || []));
      const gBills = bills.filter(b =>
        b.status !== 'Rejected' &&
        ((b.expenseId && expIds.has(b.expenseId)) || expBillIds.has(b.id) || (b as any).grantId === g.id || (b as any).partyId === g.id)
      );
      grantBillsMap.set(g.id, { expenses: gExpenses, bills: gBills });
    });

    // 3. Track cumulative unallocated bills per grant to distribute sequentially across advances
    const unallocatedBillsPool = new Map<string, number>();
    grants.forEach(g => {
      const { expenses: gExpenses, bills: gBills } = grantBillsMap.get(g.id) || { expenses: [], bills: [] };
      const passedExp = gExpenses.filter(e => e.billStatus === 'Passed Bill' || (e as any).status === 'Passed' || (e as any).status === 'Approved')
        .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      const passedBillsTotal = gBills.filter(b => b.status === 'Passed' || b.status === 'Approved')
        .reduce((sum, b) => sum + (Number(b.totalAmount ?? b.amount) || 0), 0);
      unallocatedBillsPool.set(g.id, Math.max(passedExp, passedBillsTotal));
    });

    // 4. Map each advance with its bill utilization
    return grantAdvances.map(a => {
      const linkedGrant = grants.find(g =>
        (a as any).grantId === g.id ||
        a.budgetHeadId === g.id ||
        (a.isGrantAdvance && (a.budget === g.name || a.description?.toLowerCase().includes(g.name.toLowerCase())))
      );

      const grantId = linkedGrant?.id || 'unknown';
      const received = Number(a.approvedAmount ?? a.amount ?? 0);

      // Check direct adjustments explicitly linked to this advance
      const relatedExpenses = expenses.filter(e =>
        (e.adjustments || []).some(adj => adj.advanceId === a.id)
      );
      const directAdjusted = relatedExpenses.reduce((sum, e) =>
        sum + (e.adjustments || []).filter(adj => adj.advanceId === a.id).reduce((sub, adj) => sub + (Number(adj.amount) || 0), 0),
        0
      );

      // Check bills entered into system for this grant (finance & voucher linkage)
      const { bills: allGrantBills, expenses: allGrantExpenses } = grantBillsMap.get(grantId) || { bills: [], expenses: [] };
      
      let utilized = directAdjusted;
      if (utilized === 0 && linkedGrant) {
        // Allocate from available verified bills in the pool up to the advance amount
        const poolAvailable = unallocatedBillsPool.get(grantId) || 0;
        const allocated = Math.min(received, poolAvailable);
        utilized = allocated;
        unallocatedBillsPool.set(grantId, Math.max(0, poolAvailable - allocated));
      }

      // Balance = Advance Received - Bills Utilized
      const balance = Math.max(0, received - utilized);

      // Collect linked bills for this row
      const linkedBillIds = Array.from(new Set([
        ...relatedExpenses.flatMap(e => e.billIds || []),
        ...allGrantBills.map(b => b.id),
      ]));
      const linkedBills = bills.filter(b => linkedBillIds.includes(b.id));

      return {
        advance: a,
        grantName: linkedGrant?.name || a.budget || 'Grant advance',
        sanctionedAmount: Number(linkedGrant?.sanctionedAmount ?? linkedGrant?.preapprovedAmount ?? 0),
        received,
        utilized,
        balance,
        relatedExpenses,
        linkedBills,
        linkedBillIds,
      };
    })
    .filter(row => selectedFinancialYear === 'ALL' || isDateInGrantPeriod(row.advance.date, period))
    .filter(row => {
      const term = query.trim().toLowerCase();
      if (!term) return true;
      return [row.grantName, row.advance.description, row.advance.purpose, row.advance.budget, row.advance.requestId, row.advance.bankAccountId, row.advance.branchId]
        .some(v => String(v || '').toLowerCase().includes(term));
    })
    .sort((a, b) => String(b.advance.date || '').localeCompare(String(a.advance.date || '')));
  }, [advances, expenses, bills, grants, grantFilter, query, selectedFinancialYear, period]);

  // Aggregated Totals
  const totals = React.useMemo(() => {
    return rows.reduce((acc, row) => {
      acc.received += row.received;
      acc.utilized += row.utilized;
      acc.balance += row.balance;
      acc.bills += row.linkedBills.length;
      return acc;
    }, { received: 0, utilized: 0, balance: 0, bills: 0 });
  }, [rows]);

  // Headroom is a lifetime ceiling check, so it ignores the period filter on advance rows.
  const lifetimeReceived = React.useMemo(() => {
    return (advances || [])
      .filter(a => a.status !== 'Draft' && a.status !== 'Rejected')
      .filter(a => filteredGrants.some(g =>
        (a as any).grantId === g.id ||
        a.budgetHeadId === g.id ||
        (a.isGrantAdvance && (a.budget === g.name || a.description?.toLowerCase().includes(g.name.toLowerCase())))
      ))
      .reduce((sum, a) => sum + (Number(a.approvedAmount ?? a.amount) || 0), 0);
  }, [advances, filteredGrants]);

  const availableHeadroom = Math.max(0, totalSanctioned - lifetimeReceived);

  return (
    <div className="space-y-5">
      {/* 1. TOP KPI DASHBOARD */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="rounded-2xl border bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-purple-100 p-2.5 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Sanctioned Ceiling (Lifetime)</p>
              <p className="text-xl font-black font-mono text-purple-700 dark:text-purple-300">{money.format(totalSanctioned)}</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-100 p-2.5 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              <Banknote className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Advance Received ({periodLabel})</p>
              <p className="text-xl font-black font-mono text-blue-700 dark:text-blue-300">{money.format(totals.received)}</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <TrendingDown className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Bills Utilized ({periodLabel})</p>
              <p className="text-xl font-black font-mono text-amber-700 dark:text-amber-300">{money.format(totals.utilized)}</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Unutilized Advance ({periodLabel})</p>
              <p className="text-xl font-black font-mono text-emerald-700 dark:text-emerald-300">{money.format(totals.balance)}</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-slate-100 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Advance Headroom (Lifetime)</p>
              <p className="text-xl font-black font-mono text-slate-900 dark:text-slate-100">{money.format(availableHeadroom)}</p>
            </div>
          </div>
        </Card>
      </div>

      {/* 2. MAIN TABLE CARD WITH RECORD ADVANCE ACTION */}
      <Card className="rounded-3xl border shadow-sm">
        <CardHeader className="p-6 pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl font-black">
                <HandCoins className="h-5 w-5 text-blue-600" />
                Advance Received — Grant Utilization & Bill Linkage
              </CardTitle>
              <CardDescription className="text-xs">
                Reconciles approved advance disbursements with bills entered into the system. Advance rows and their utilization follow {periodLabel}; the sanctioned ceiling and advance headroom are lifetime positions.
              </CardDescription>
            </div>

            {/* ACTION: RECORD GRANT ADVANCE */}
            <div className="flex items-center gap-2">
              <RecordGrantAdvanceDialog
                grants={grants}
                advances={advances}
                defaultGrantId={grantFilter !== 'all' ? grantFilter : undefined}
              />
            </div>
          </div>

          {/* SEARCH & FILTERS */}
          <div className="flex flex-col gap-2 pt-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9 h-10 rounded-xl text-xs"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search grant, advance voucher, bank account, branch or description..."
              />
            </div>
            <Select value={grantFilter} onValueChange={setGrantFilter}>
              <SelectTrigger className="sm:w-[300px] h-10 rounded-xl text-xs font-bold">
                <SelectValue placeholder="Filter grant" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Grants (Institutional View)</SelectItem>
                {grants.filter(g => g.type === 'Grant').map(g => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="p-6 pt-0">
          <div className="mb-4 flex items-start gap-2 rounded-xl bg-blue-50/70 border border-blue-200 p-3 text-xs text-blue-900 dark:bg-blue-950/40 dark:border-blue-900 dark:text-blue-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-blue-600" />
            <div>
              <strong>Institutional Accounting Guard:</strong> Advance received cannot exceed the actual sanctioned grant ceiling. Total advance balance increases with every received advance and automatically reduces as bills are entered, passed, and posted against the grant.
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border">
            <Table>
              <TableHeader className="bg-slate-50 dark:bg-slate-800">
                <TableRow>
                  <TableHead className="text-xs font-bold">Date / Voucher Ref</TableHead>
                  <TableHead className="text-xs font-bold">Grant / Purpose</TableHead>
                  <TableHead className="text-xs font-bold">Bank Account</TableHead>
                  <TableHead className="text-right text-xs font-bold">Sanctioned Limit (Lifetime)</TableHead>
                  <TableHead className="text-right text-xs font-bold">Advance Received</TableHead>
                  <TableHead className="text-right text-xs font-bold">Bill Utilization</TableHead>
                  <TableHead className="text-xs font-bold">Bills & Vouchers</TableHead>
                  <TableHead className="text-right text-xs font-bold">Remaining Balance</TableHead>
                  <TableHead className="text-center text-xs font-bold">Status</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {rows.map(({ advance: a, grantName, sanctionedAmount, received, utilized, balance, relatedExpenses, linkedBills, linkedBillIds }) => {
                  const isFullyUtilized = received > 0 && balance === 0;
                  const isOverUtilized = balance < 0;

                  return (
                    <TableRow key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                      <TableCell className="whitespace-nowrap">
                        <div className="font-bold text-xs">{a.date || '—'}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">{a.requestId || a.id}</div>
                      </TableCell>

                      <TableCell>
                        <div className="font-black text-xs text-slate-900 dark:text-slate-100">{grantName}</div>
                        <div className="max-w-[240px] truncate text-[11px] text-muted-foreground">
                          {a.purpose || a.description || a.budget || '—'}
                        </div>
                      </TableCell>

                      <TableCell className="font-mono text-xs">
                        {a.bankAccountId || 'Management Bank'}
                      </TableCell>

                      <TableCell className="text-right font-mono text-xs text-slate-500 font-bold">
                        {sanctionedAmount > 0 ? money.format(sanctionedAmount) : '—'}
                      </TableCell>

                      <TableCell className="text-right font-mono text-xs font-black text-blue-700 dark:text-blue-400">
                        {money.format(received)}
                      </TableCell>

                      <TableCell className="text-right font-mono text-xs font-black text-amber-700 dark:text-amber-400">
                        {money.format(utilized)}
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div>
                            <div className="font-bold text-xs">{linkedBills.length} Bill(s)</div>
                            <div className="text-[10px] text-muted-foreground">
                              {linkedBills.filter(b => b.status === 'Passed').length} passed voucher(s)
                            </div>
                          </div>
                          {linkedBills.length > 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 rounded-lg text-slate-500 hover:text-blue-600"
                              onClick={() => setInspectingAdvance({ advance: a, grantName, received, utilized, balance, linkedBills })}
                              title="Inspect linked bills & vouchers"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className={`text-right font-mono text-xs font-black ${isOverUtilized ? 'text-destructive' : 'text-emerald-700 dark:text-emerald-400'}`}>
                        {money.format(balance)}
                      </TableCell>

                      <TableCell className="text-center">
                        <Badge
                          variant={isOverUtilized ? 'destructive' : isFullyUtilized ? 'secondary' : 'outline'}
                          className="text-[10px] font-bold"
                        >
                          {isOverUtilized ? 'Over-utilized' : isFullyUtilized ? 'Fully Settled' : 'Active Balance'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}

                {rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={9} className="py-12 text-center text-muted-foreground text-xs">
                      No grant-linked advances found for {periodLabel} with the selected filter. Click <strong>"Record Grant Advance"</strong> to receive an advance, or switch the financial year.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>

              {rows.length > 0 && (
                <TableFooter className="bg-slate-100/80 dark:bg-slate-800 font-bold">
                  <TableRow>
                    <TableCell colSpan={3}>Reconciled Totals ({periodLabel})</TableCell>
                    <TableCell className="text-right font-mono text-xs">{money.format(totalSanctioned)}</TableCell>
                    <TableCell className="text-right font-mono text-xs text-blue-700">{money.format(totals.received)}</TableCell>
                    <TableCell className="text-right font-mono text-xs text-amber-700">{money.format(totals.utilized)}</TableCell>
                    <TableCell>{totals.bills} bills linked</TableCell>
                    <TableCell className="text-right font-mono text-xs text-emerald-700">{money.format(totals.balance)}</TableCell>
                    <TableCell />
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* 3. INSPECT LINKED BILLS DIALOG */}
      {inspectingAdvance && (
        <Dialog open={Boolean(inspectingAdvance)} onOpenChange={() => setInspectingAdvance(null)}>
          <DialogContent className="sm:max-w-xl max-h-[80vh] overflow-y-auto rounded-3xl p-6">
            <DialogHeader className="pb-3 border-b">
              <DialogTitle className="flex items-center gap-2 text-base font-black">
                <FileCheck2 className="h-5 w-5 text-blue-600" />
                Linked Bills & Vouchers for {inspectingAdvance.grantName}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Advance Voucher: <span className="font-mono font-bold text-slate-900">{inspectingAdvance.advance.requestId || inspectingAdvance.advance.id}</span> • Received: {money.format(inspectingAdvance.received)} • Utilized: {money.format(inspectingAdvance.utilized)}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 pt-3">
              <div className="overflow-x-auto rounded-xl border">
                <Table>
                  <TableHeader className="bg-slate-50 text-[11px]">
                    <TableRow>
                      <TableHead>Bill No / Ref</TableHead>
                      <TableHead>Vendor / Party</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inspectingAdvance.linkedBills.map((b: Bill) => (
                      <TableRow key={b.id} className="text-xs">
                        <TableCell className="font-mono font-bold">{b.billNumber || b.id}</TableCell>
                        <TableCell>{b.vendorName || 'Grant Vendor'}</TableCell>
                        <TableCell className="text-right font-mono font-bold">
                          {money.format(Number(b.totalAmount ?? b.amount ?? 0))}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge variant={b.status === 'Passed' ? 'default' : 'secondary'} className="text-[10px]">
                            {b.status || 'Passed'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
