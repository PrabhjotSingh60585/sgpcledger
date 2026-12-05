'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, FileSearch, GitCompare, Link2, ShieldAlert } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { computeThreeWayReconciliation } from '@/lib/accounting/accounting-relationship-matrix';
import { useData } from '@/context/data-context';

export function ThreeWayReconciliation5Panel() {
  const router = useRouter();
  const data = useData() as any;
  const [filterStatus, setFilterStatus] = React.useState('ALL');
  const [search, setSearch] = React.useState('');
  const [inspectingReconId, setInspectingReconId] = React.useState<string | null>(null);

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
        kind: 'expense',
        ref: e.billNumber || e.utrNumber || '',
        particulars: e.description || e.vendorName || 'ERP Expense',
        date: String(e.date || ''),
        amount: Number(e.amount || 0),
      })),
      ...((data.salaries || []) as any[]).slice(0, 50).map((s) => ({
        id: String(s.id),
        kind: 'salary',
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

  const inspectingRecon = React.useMemo(
    () => reconRows.find((row) => row.id === inspectingReconId) || null,
    [reconRows, inspectingReconId]
  );
  const inspectedSources = React.useMemo(() => {
    if (!inspectingRecon) return [];
    const records = [
      ...inspectingRecon.sourceIds.tally.flatMap(({ id }) => {
        const record = ((data.vouchers || []) as any[]).find((item) => String(item.id) === id);
        return record ? [{ source: 'Tally voucher', id, reference: record.voucherNumber || record.referenceNo || '', particulars: record.narration || record.partyName || record.ledgerName || 'Tally Voucher', date: String(record.date || ''), amount: Number(record.amount || record.totalDebit || 0) }] : [];
      }),
      ...inspectingRecon.sourceIds.erp.flatMap(({ id, kind }) => {
        if (kind === 'salary') {
          const record = ((data.salaries || []) as any[]).find((item) => String(item.id) === id);
          return record ? [{ source: 'Salary disbursement', id, reference: record.utrNumber || '', particulars: `Salary — ${record.employeeName || record.staffName || 'Staff'}`, date: String(record.paidDate || record.month || ''), amount: Number(record.netSalary || record.amount || 0) }] : [];
        }
        const record = ((data.expenses || []) as any[]).find((item) => String(item.id) === id);
        return record ? [{ source: 'ERP expense', id, reference: record.billNumber || record.utrNumber || '', particulars: record.description || record.vendorName || 'ERP Expense', date: String(record.date || ''), amount: Number(record.amount || 0) }] : [];
      }),
      ...inspectingRecon.sourceIds.bank.flatMap(({ id }) => {
        const record = ((data.bankTransactions || []) as any[]).find((item) => String(item.id) === id);
        return record ? [{ source: 'Bank statement line', id, reference: record.utrNumber || record.reference || '', particulars: record.description || record.narration || 'Bank Statement Line', date: String(record.date || ''), amount: Number(record.amount || record.debit || record.credit || 0) }] : [];
      }),
    ];
    return records;
  }, [data.bankTransactions, data.expenses, data.salaries, data.vouchers, inspectingRecon]);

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
                <th className="p-2 text-right">Result / Details</th>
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
                    <div className="flex items-center justify-end gap-2">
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
                      <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={() => setInspectingReconId(row.id)} aria-label={`Inspect related records for ${row.reference}`}>
                        Inspect
                      </Button>
                    </div>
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
      <Sheet open={Boolean(inspectingRecon)} onOpenChange={(open) => { if (!open) setInspectingReconId(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl" aria-label="Related reconciliation records">
          <SheetHeader>
            <SheetTitle>Related records · {inspectingRecon?.reference || 'Reconciliation'}</SheetTitle>
            <SheetDescription>
              Existing source records grouped by this reconciliation reference. Values and status remain read-only here.
            </SheetDescription>
          </SheetHeader>
          {inspectingRecon && (
            <Tabs defaultValue="overview" className="mt-5">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="sources">Source records ({inspectedSources.length})</TabsTrigger>
              </TabsList>
              <TabsContent value="overview" className="space-y-3">
                <section className="rounded-lg border bg-muted/30 p-3 text-xs" aria-label="Reconciliation overview">
                  <div className="font-semibold">{inspectingRecon.particulars}</div>
                  <div className="mt-1 text-muted-foreground">{inspectingRecon.date || 'Date unavailable'} · {inspectingRecon.status}</div>
                  <dl className="mt-3 grid grid-cols-3 gap-2">
                    {([
                      ['Tally', inspectingRecon.tallyAmount],
                      ['ERP', inspectingRecon.erpAmount],
                      ['Bank', inspectingRecon.bankAmount],
                    ] as const).map(([label, amount]) => (
                      <div key={label} className="rounded-md border bg-background p-2">
                        <dt className="text-[10px] font-medium uppercase text-muted-foreground">{label}</dt>
                        <dd className="mt-1 font-mono font-semibold">{amount === null ? '—' : `₹${amount.toLocaleString('en-IN')}`}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-3 text-[11px] text-muted-foreground">Values are the existing reconciliation amounts. The inspector does not recalculate or change the result.</p>
                </section>
              </TabsContent>
              <TabsContent value="sources" className="space-y-3">
                {inspectedSources.map((record) => (
                  <article key={`${record.source}:${record.id}`} className="rounded-lg border p-3 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold">{record.source}</div>
                        <div className="mt-1">{record.particulars}</div>
                        <div className="mt-1 break-all font-mono text-muted-foreground">{record.reference || record.id}</div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono font-semibold">₹{record.amount.toLocaleString('en-IN')}</div>
                        <div className="mt-1 text-muted-foreground">{record.date || 'Date unavailable'}</div>
                      </div>
                    </div>
                  </article>
                ))}
                {!inspectedSources.length && (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    The source rows are no longer present in the currently loaded authorized data. Refresh the workspace to check again.
                  </p>
                )}
              </TabsContent>
            </Tabs>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
