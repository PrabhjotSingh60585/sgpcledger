'use client';

import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Search, Eye, CheckCircle2, AlertTriangle, Hourglass, Wallet, ArrowUpRight } from 'lucide-react';
import type { BudgetControlSummary, HeadFinancialDetail } from '@/lib/budget-analytics';
import { cn } from '@/lib/utils';

interface BudgetUtilisationDrawerProps {
  summary: BudgetControlSummary;
}

const fmtINR = (val: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);

export function BudgetUtilisationDrawer({ summary }: BudgetUtilisationDrawerProps) {
  const focus = useSearchParams().get('focus');
  const [search, setSearch] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<'all' | 'expense' | 'income' | 'pl_support'>('expense');
  const [selectedHead, setSelectedHead] = React.useState<HeadFinancialDetail | null>(null);

  React.useEffect(() => {
    setCategoryFilter(focus === 'heads' ? 'all' : 'expense');
    setSelectedHead(null);
  }, [focus]);

  const filteredHeads = React.useMemo(() => {
    const q = search.toLowerCase().trim();
    return summary.headDetails.filter((h) => {
      if (categoryFilter !== 'all' && h.category !== categoryFilter) return false;
      if (h.sanctioned === 0 && h.actual === 0 && h.committed === 0) return false;
      if (focus === 'committed' && !h.committed) return false;
      if (focus === 'heads' && !h.sanctioned) return false;
      if (!q) return true;
      return (
        h.punjabiName.toLowerCase().includes(q) ||
        h.englishName.toLowerCase().includes(q) ||
        h.headCode.toLowerCase().includes(q)
      );
    });
  }, [summary.headDetails, categoryFilter, search, focus]);

  return (
    <div className="space-y-4">
      <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="bg-slate-50/80 border-b pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base font-black flex items-center gap-2 text-slate-900">
                <Wallet className="h-4 w-4 text-indigo-600" />
                {focus === 'committed' ? 'Outstanding commitments' : focus === 'heads' ? 'Sanctioned allocations by head' : 'Budget utilisation and commitments'}
              </CardTitle>
              <CardDescription className="text-xs">
                Separate live tracking of Sanctioned Budget, Actual Expenditure, Open Commitments, and Available Allocation. Click any head row to inspect supporting vouchers, bills, and salary transactions.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex bg-slate-200/70 p-1 rounded-xl">
                {(['expense', 'income', 'pl_support', 'all'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-xs font-extrabold transition-all',
                      categoryFilter === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {cat === 'expense' ? 'Expenditure' : cat === 'income' ? 'Income' : cat === 'pl_support' ? 'P/L Support' : 'All'}
                  </button>
                ))}
              </div>
              <div className="relative w-56">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="Search head or code..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 h-8 text-xs rounded-xl bg-white"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <Table className="text-xs">
            <TableHeader className="bg-slate-100/80">
              <TableRow>
                <TableHead className="w-24 font-black">Code</TableHead>
                <TableHead className="min-w-[240px] font-black">Budget Head</TableHead>
                <TableHead className="text-right font-black">Sanctioned</TableHead>
                <TableHead className="text-right font-black">Actual Exp.</TableHead>
                <TableHead className="text-right font-black">Committed</TableHead>
                <TableHead className="text-right font-black">Available</TableHead>
                <TableHead className="w-40 font-black">Utilisation</TableHead>
                <TableHead className="text-right font-black">Drill-Down</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredHeads.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-slate-500">
                    No active budget heads match this filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredHeads.map((h) => (
                  <TableRow
                    key={h.headId}
                    onClick={() => setSelectedHead(h)}
                    className="cursor-pointer hover:bg-indigo-50/40 transition-colors"
                  >
                    <TableCell className="font-mono font-bold text-indigo-700">{h.headCode}</TableCell>
                    <TableCell>
                      <div className="font-bold text-slate-900">{h.punjabiName}</div>
                      <div className="text-[11px] text-slate-500">{h.englishName}</div>
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold">{fmtINR(h.sanctioned)}</TableCell>
                    <TableCell className="text-right font-mono font-semibold text-indigo-700">{fmtINR(h.actual)}</TableCell>
                    <TableCell className="text-right font-mono text-amber-700">{fmtINR(h.committed)}</TableCell>
                    <TableCell className={cn('text-right font-mono font-black', h.available < 0 ? 'text-rose-600' : 'text-emerald-700')}>
                      {fmtINR(h.available)}
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] font-black">
                          <span>{h.utilizationPct}%</span>
                          {h.utilizationPct > 100 && <span className="text-rose-600">Overrun</span>}
                        </div>
                        <Progress
                          value={Math.min(100, h.utilizationPct)}
                          className={cn(
                            'h-1.5',
                            h.utilizationPct > 100 ? '[&>div]:bg-rose-600' : h.utilizationPct >= 80 ? '[&>div]:bg-amber-500' : '[&>div]:bg-emerald-600'
                          )}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs font-bold text-indigo-600 gap-1">
                        <Eye className="h-3.5 w-3.5" />
                        <span>{h.transactions.length}</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* DEDICATED HEAD FINANCIAL DETAIL DRAWER DIALOG */}
      <Dialog open={Boolean(selectedHead)} onOpenChange={(open) => !open && setSelectedHead(null)}>
        <DialogContent className="max-w-4xl max-h-[88vh] overflow-y-auto">
          {selectedHead && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <Badge className="font-mono bg-indigo-600 text-white">{selectedHead.headCode}</Badge>
                  <Badge variant="outline" className="uppercase text-[10px] font-black">{selectedHead.category}</Badge>
                </div>
                <DialogTitle className="text-lg font-black text-slate-900 pt-1">
                  {selectedHead.punjabiName} · {selectedHead.englishName}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Real-time head utilisation breakdown with released commitments excluded to avoid double counting.
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-2">
                <div className="rounded-2xl border p-3 bg-slate-50">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Sanctioned Budget</p>
                  <p className="text-lg font-black font-mono text-slate-900">{fmtINR(selectedHead.sanctioned)}</p>
                </div>
                <div className="rounded-2xl border p-3 bg-indigo-50/70 border-indigo-200">
                  <p className="text-[10px] font-bold uppercase text-indigo-700">Actual Expenditure</p>
                  <p className="text-lg font-black font-mono text-indigo-950">{fmtINR(selectedHead.actual)}</p>
                </div>
                <div className="rounded-2xl border p-3 bg-amber-50/70 border-amber-200">
                  <p className="text-[10px] font-bold uppercase text-amber-700">Open Commitments</p>
                  <p className="text-lg font-black font-mono text-amber-950">{fmtINR(selectedHead.committed)}</p>
                  {selectedHead.releasedCommitments > 0 && (
                    <p className="text-[10px] text-emerald-700 font-bold mt-0.5">
                      Released: {fmtINR(selectedHead.releasedCommitments)}
                    </p>
                  )}
                </div>
                <div className={cn('rounded-2xl border p-3', selectedHead.available < 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50/70 border-emerald-200')}>
                  <p className="text-[10px] font-bold uppercase text-slate-600">Available Budget</p>
                  <p className={cn('text-lg font-black font-mono', selectedHead.available < 0 ? 'text-rose-700' : 'text-emerald-800')}>
                    {fmtINR(selectedHead.available)}
                  </p>
                </div>
              </div>

              {/* Quarterly Expenditure Strip */}
              <div className="grid grid-cols-4 gap-2 rounded-2xl border bg-slate-50 p-3 text-xs">
                {(['q1', 'q2', 'q3', 'q4'] as const).map((q) => (
                  <div key={q} className="text-center">
                    <span className="text-[10px] font-black uppercase text-slate-500">{q.toUpperCase()}</span>
                    <p className="font-mono font-bold text-slate-900">{fmtINR(selectedHead.quarterlyActuals[q])}</p>
                  </div>
                ))}
              </div>

              {/* Transactions / Vouchers / Bills / Salary Drill-Down */}
              <div className="space-y-2 pt-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center justify-between">
                  <span>Supporting Vouchers, Bills, Salaries &amp; Commitments</span>
                  <span className="font-mono text-slate-500">{selectedHead.transactions.length} record(s)</span>
                </h4>
                <div className="rounded-2xl border overflow-x-auto">
                  <Table className="text-xs">
                    <TableHeader className="bg-slate-50">
                      <TableRow>
                        <TableHead>Date / Ref</TableHead>
                        <TableHead>Source / Type</TableHead>
                        <TableHead>Payee / Account</TableHead>
                        <TableHead>Particulars</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedHead.transactions.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className="py-6 text-center text-slate-500">
                            No posted transactions or open commitments linked directly to this head yet.
                          </TableCell>
                        </TableRow>
                      ) : (
                        selectedHead.transactions.map((tx) => (
                          <TableRow key={tx.id}>
                            <TableCell className="whitespace-nowrap font-mono text-[11px]">
                              <div>{tx.date || '—'}</div>
                              <div className="text-[10px] text-slate-500">{tx.reference}</div>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={cn(
                                  'text-[10px] font-bold',
                                  tx.kind === 'committed'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : tx.kind === 'released'
                                      ? 'bg-slate-100 text-slate-600'
                                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                )}
                              >
                                {tx.source}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-semibold">{tx.payee}</TableCell>
                            <TableCell>{tx.particulars}</TableCell>
                            <TableCell className="text-right font-mono font-bold">{fmtINR(tx.amount)}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
