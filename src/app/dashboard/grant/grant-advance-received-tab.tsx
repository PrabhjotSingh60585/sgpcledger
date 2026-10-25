'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { AlertCircle, Banknote, FileCheck2, HandCoins, Search, TrendingDown, Wallet } from 'lucide-react';
import type { Advance, Bill, Expense, Party } from '@/lib/types';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

type Props = {
  grants: Party[];
  advances: Advance[];
  expenses: Expense[];
  bills: Bill[];
};

export function GrantAdvanceReceivedTab({ grants, advances, expenses, bills }: Props) {
  const [grantFilter, setGrantFilter] = React.useState('all');
  const [query, setQuery] = React.useState('');

  const rows = React.useMemo(() => {
    return advances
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
      .map(a => {
        const linkedGrant = grants.find(g =>
          (a as any).grantId === g.id ||
          a.budgetHeadId === g.id ||
          (a.isGrantAdvance && (a.budget === g.name || a.description?.toLowerCase().includes(g.name.toLowerCase())))
        );
        const relatedExpenses = expenses.filter(e =>
          (e.adjustments || []).some(adj => adj.advanceId === a.id) &&
          (!linkedGrant || e.grantId === linkedGrant.id || e.partyId === linkedGrant.id || e.adjustments.some(adj => adj.advanceId === a.id))
        );
        const utilized = relatedExpenses.reduce((sum, e) =>
          sum + (e.adjustments || []).filter(adj => adj.advanceId === a.id).reduce((sub, adj) => sub + (Number(adj.amount) || 0), 0), 0);
        const linkedBillIds = Array.from(new Set(relatedExpenses.flatMap(e => e.billIds || [])));
        const linkedBills = bills.filter(b => linkedBillIds.includes(b.id));
        const received = Number(a.approvedAmount ?? a.amount ?? 0);
        const balance = received - utilized;
        return { advance: a, grantName: linkedGrant?.name || a.budget || 'Grant advance (unmatched)', received, utilized, balance, relatedExpenses, linkedBills, linkedBillIds };
      })
      .filter(row => {
        const term = query.trim().toLowerCase();
        if (!term) return true;
        return [row.grantName, row.advance.description, row.advance.purpose, row.advance.budget, row.advance.requestId, row.advance.bankAccountId, row.advance.branchId]
          .some(v => String(v || '').toLowerCase().includes(term));
      })
      .sort((a, b) => String(b.advance.date || '').localeCompare(String(a.advance.date || '')));
  }, [advances, expenses, bills, grants, grantFilter, query]);

  const totals = rows.reduce((acc, row) => {
    acc.received += row.received;
    acc.utilized += row.utilized;
    acc.balance += row.balance;
    acc.bills += row.linkedBillIds.length;
    return acc;
  }, { received: 0, utilized: 0, balance: 0, bills: 0 });

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="rounded-xl bg-blue-100 p-2 text-blue-700"><Banknote className="h-5 w-5" /></div><div><p className="text-xs text-muted-foreground">Advance received</p><p className="text-xl font-black">{money.format(totals.received)}</p></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="rounded-xl bg-amber-100 p-2 text-amber-700"><TrendingDown className="h-5 w-5" /></div><div><p className="text-xs text-muted-foreground">Utilized against bills</p><p className="text-xl font-black">{money.format(totals.utilized)}</p></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="rounded-xl bg-emerald-100 p-2 text-emerald-700"><Wallet className="h-5 w-5" /></div><div><p className="text-xs text-muted-foreground">Unutilized advance</p><p className="text-xl font-black">{money.format(totals.balance)}</p></div></CardContent></Card>
        <Card><CardContent className="p-4 flex items-center gap-3"><div className="rounded-xl bg-violet-100 p-2 text-violet-700"><FileCheck2 className="h-5 w-5" /></div><div><p className="text-xs text-muted-foreground">Linked bill references</p><p className="text-xl font-black">{totals.bills}</p></div></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><HandCoins className="h-5 w-5" /> Advance Received — Grant Utilization</CardTitle>
          <CardDescription>Reconciles approved advance records with purchase expenses, bill references, and the remaining advance. Utilization is calculated from expense adjustments linked to each advance to avoid counting the same purchase twice.</CardDescription>
          <div className="flex flex-col gap-2 pt-2 sm:flex-row">
            <div className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search grant, advance, bank account, branch or description" /></div>
            <Select value={grantFilter} onValueChange={setGrantFilter}><SelectTrigger className="sm:w-[280px]"><SelectValue placeholder="Filter grant" /></SelectTrigger><SelectContent><SelectItem value="all">All grants</SelectItem>{grants.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent></Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex items-start gap-2 rounded-lg border p-3 text-xs text-muted-foreground"><AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><p>Only advances linked to a grant or marked as grant advances appear here. Unmatched records are not assigned to a grant automatically. Bank receipt and purchase entries remain in their original modules; this tab is a reconciliation report, not a second bank posting.</p></div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Date / Ref</TableHead><TableHead>Grant / Purpose</TableHead><TableHead>Bank Account</TableHead><TableHead className="text-right">Received</TableHead><TableHead className="text-right">Bill Utilization</TableHead><TableHead>Bills / Purchases</TableHead><TableHead className="text-right">Balance</TableHead><TableHead>Status</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {rows.map(({ advance: a, grantName, received, utilized, balance, relatedExpenses, linkedBills, linkedBillIds }) => (
                  <TableRow key={a.id}>
                    <TableCell className="whitespace-nowrap"><div className="font-medium">{a.date || '—'}</div><div className="text-xs text-muted-foreground">{a.requestId || a.id}</div></TableCell>
                    <TableCell><div className="font-semibold">{grantName}</div><div className="max-w-[260px] text-xs text-muted-foreground">{a.purpose || a.description || a.budget || '—'}</div></TableCell>
                    <TableCell className="font-mono text-xs">{a.bankAccountId || 'Not linked'}</TableCell>
                    <TableCell className="text-right font-mono">{money.format(received)}</TableCell>
                    <TableCell className="text-right font-mono">{money.format(utilized)}</TableCell>
                    <TableCell><div className="font-medium">{linkedBillIds.length} bill ref(s)</div><div className="text-xs text-muted-foreground">{relatedExpenses.length} purchase/expense(s); {linkedBills.filter(b => b.status === 'Passed').length} passed bill(s)</div></TableCell>
                    <TableCell className={'text-right font-mono font-bold ' + (balance < 0 ? 'text-destructive' : 'text-emerald-700')}>{money.format(balance)}</TableCell>
                    <TableCell><Badge variant={balance < 0 ? 'destructive' : balance === 0 ? 'secondary' : 'outline'}>{balance < 0 ? 'Over-utilized' : balance === 0 ? 'Fully utilized' : 'Balance remaining'}</Badge></TableCell>
                  </TableRow>
                ))}
                {rows.length === 0 && <TableRow><TableCell colSpan={8} className="py-10 text-center text-muted-foreground">No grant-linked advances found for the selected filters.</TableCell></TableRow>}
              </TableBody>
              {rows.length > 0 && <TableFooter><TableRow className="font-bold"><TableCell colSpan={3}>Filtered totals</TableCell><TableCell className="text-right font-mono">{money.format(totals.received)}</TableCell><TableCell className="text-right font-mono">{money.format(totals.utilized)}</TableCell><TableCell>{totals.bills} bill references</TableCell><TableCell className="text-right font-mono">{money.format(totals.balance)}</TableCell><TableCell /></TableRow></TableFooter>}
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
