'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, FileSearch, GitCompare, Link2, ShieldAlert } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { computeThreeWayReconciliation } from '@/lib/accounting/accounting-relationship-matrix';
import { useData } from '@/context/data-context';

export function ThreeWayReconciliation5Panel() {
  const router = useRouter();
  const data = useData() as any;
  const [filterStatus, setFilterStatus] = React.useState('ALL');
  const [search, setSearch] = React.useState('');

  const reconRows = React.useMemo(() => {
    const tallyRows = ((data.vouchers || []) as any[])
      .filter((v) => v.source === 'tally' || v.tallyGuid)
      .slice(0, 150)
      .map((v) => ({
        id: String(v.id),
        ref: v.voucherNumber || v.referenceNo || '',
        particulars: v.narration || v.partyName || v.ledgerName || 'Tally Voucher',
        date: String(v.date || ''),
        amount: Number(v.amount || v.totalDebit || 0),
      }));

    const erpRows = [
      ...((data.expenses || []) as any[]).slice(0, 100).map((e) => ({
        id: String(e.id),
        ref: e.billNumber || e.utrNumber || '',
        particulars: e.description || e.vendorName || 'ERP Expense',
        date: String(e.date || ''),
        amount: Number(e.amount || 0),
      })),
      ...((data.salaries || []) as any[]).slice(0, 50).map((s) => ({
        id: String(s.id),
        ref: s.utrNumber || '',
        particulars: `Salary — ${s.employeeName || s.staffName || 'Staff'}`,
        date: String(s.paidDate || s.month || ''),
        amount: Number(s.netSalary || s.amount || 0),
      })),
    ];

    const bankRows = ((data.bankTransactions || []) as any[]).slice(0, 150).map((b) => ({
      id: String(b.id),
      ref: b.utrNumber || b.reference || '',
      particulars: b.description || b.narration || 'Bank Statement Line',
      date: String(b.date || ''),
      amount: Number(b.amount || b.debit || b.credit || 0),
    }));

    return computeThreeWayReconciliation({ tallyRows, erpRows, bankRows });
  }, [data.vouchers, data.expenses, data.salaries, data.bankTransactions]);

  const filtered = React.useMemo(() => {
    return reconRows.filter((r) => {
      if (filterStatus !== 'ALL' && r.status !== filterStatus) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return r.particulars.toLowerCase().includes(q) || r.reference.toLowerCase().includes(q);
      }
      return true;
    });
  }, [reconRows, filterStatus, search]);

  const relationshipChain = [
    { label: 'Approved Budget Head', detail: `${(data.budgets || data.budgetHeads || []).length} heads`, route: '/dashboard/budgets' },
    { label: 'Purchase Requisition & PO', detail: `${(data.purchases || []).length} orders`, route: '/dashboard/purchases' },
    { label: 'Vendor Bill & Payable', detail: `${(data.expenses || []).length} bills`, route: '/dashboard/expenses' },
    { label: 'Bank Payment & BRS', detail: `${(data.bankAccounts || data.masterBankAccounts || []).length} banks`, route: '/dashboard/bank-reconciliation' },
    { label: 'Posted Journal Voucher', detail: `${(data.vouchers || []).length} vouchers`, route: '/dashboard/accounts' },
  ];

  return (
    <div className="space-y-6">
      {/* Transaction Relationship Explorer */}
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Link2 className="h-4 w-4 text-[#102D50]" /> Transaction Relationship Explorer
          </CardTitle>
          <CardDescription>
            Double-click or click any stage in the institutional financial chain to open its source workspace.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          {relationshipChain.map((node, idx) => (
            <React.Fragment key={node.label}>
              <button
                type="button"
                onDoubleClick={() => router.push(node.route)}
                onClick={() => router.push(node.route)}
                className="rounded-xl border bg-muted/40 px-3.5 py-2.5 text-left text-xs transition hover:border-primary hover:bg-primary/5"
              >
                <span className="block font-bold text-slate-900">{node.label}</span>
                <span className="text-[11px] text-muted-foreground">{node.detail}</span>
              </button>
              {idx < relationshipChain.length - 1 && (
                <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
              )}
            </React.Fragment>
          ))}
        </CardContent>
      </Card>

      {/* 3-Way Tally–ERP–Bank Comparison */}
      <Card className="rounded-2xl">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <GitCompare className="h-4 w-4 text-[#102D50]" /> Three-Way Tally · ERP · Bank Reconciliation
              </CardTitle>
              <CardDescription>
                Detects matched entries, unpaid/pending bills, missing bank-charge entries, differences, and duplicates.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                className="h-8 w-48 text-xs"
                placeholder="Search ref or particulars…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                className="h-8 rounded-lg border bg-background px-2 text-xs"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="ALL">All Statuses ({reconRows.length})</option>
                <option value="Matched">Matched</option>
                <option value="Unpaid or Pending">Unpaid or Pending</option>
                <option value="Missing Entry">Missing Entry</option>
                <option value="Difference">Difference</option>
                <option value="Duplicate">Duplicate</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-xs">
            <thead>
              <tr className="border-b text-left text-[11px] uppercase text-muted-foreground">
                <th className="p-2">Transaction / Ref</th>
                <th className="p-2">Date</th>
                <th className="p-2 text-right">Tally</th>
                <th className="p-2 text-right">ERP</th>
                <th className="p-2 text-right">Bank</th>
                <th className="p-2 text-right">Result</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 60).map((row) => (
                <tr key={row.id} className="border-b last:border-0">
                  <td className="p-2">
                    <span className="font-semibold">{row.particulars}</span>
                    <span className="block font-mono text-[10px] text-muted-foreground">{row.reference}</span>
                  </td>
                  <td className="p-2">{row.date || '—'}</td>
                  <td className="p-2 text-right font-mono">
                    {row.tallyAmount !== null ? `₹${row.tallyAmount.toLocaleString('en-IN')}` : '—'}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {row.erpAmount !== null ? `₹${row.erpAmount.toLocaleString('en-IN')}` : '—'}
                  </td>
                  <td className="p-2 text-right font-mono">
                    {row.bankAmount !== null ? `₹${row.bankAmount.toLocaleString('en-IN')}` : '—'}
                  </td>
                  <td className="p-2 text-right">
                    <Badge
                      variant={
                        row.status === 'Matched'
                          ? 'default'
                          : row.status === 'Difference' || row.status === 'Duplicate'
                            ? 'destructive'
                            : 'secondary'
                      }
                    >
                      {row.status}
                    </Badge>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted-foreground">
                    No reconciliation rows match the current filter. Import Tally or Bank transactions to compare.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
