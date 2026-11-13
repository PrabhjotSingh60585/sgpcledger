'use client';

/**
 * Tally ⇄ ERP Entry Reconciliation
 * ─────────────────────────────────────────────────────────────────────────────
 * Dedicated accounting tab: every imported Tally entry and every ERP entry on
 * one row each, paired into a single row when they are the same transaction, so
 * the same money is never counted twice. Accountants can map a Tally entry to
 * an unmatched ERP entry manually; mappings persist and show as "Manual match".
 */

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import type { DayBookEntry, JournalVoucher } from '@/lib/types';
import {
  buildEntryReconciliation,
  findEntryMatchCandidates,
  type ReconciliationEntry,
  type ReconciliationRowStatus,
  type ServerJournalInput,
  type TallyErpEntryMapping,
} from '@/lib/accounting/tally-erp-entry-reconciliation';
import {
  addEntryMapping,
  getEntryMappings,
  removeEntryMapping,
  subscribeEntryMappings,
} from '@/lib/accounting/tally-erp-entry-mappings';
import { cn } from '@/lib/utils';
import { AlertTriangle, ArrowLeftRight, CheckCircle2, Link2, Search, Unlink } from 'lucide-react';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

function EntryBlock({ entry, side }: { entry: ReconciliationEntry; side: 'tally' | 'erp' }) {
  const isTally = side === 'tally';
  return (
    <div className={cn(
      'rounded-xl border px-3 py-2',
      isTally ? 'border-amber-200 bg-amber-50/60' : 'border-sky-200 bg-sky-50/60',
    )}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={cn(
          'text-[9px] font-black uppercase tracking-wider',
          isTally ? 'text-amber-800' : 'text-sky-800',
        )}>
          {isTally ? 'Tally import' : 'ERP'}
        </span>
        <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">{entry.source}</span>
      </div>
      <p className="mt-0.5 text-xs font-bold text-slate-900">{entry.narration || 'No narration'}</p>
      <p className="text-[10px] font-semibold text-slate-500">
        Dr {entry.debitAccount} · Cr {entry.creditAccount}
      </p>
    </div>
  );
}

const STATUS_BADGE: Record<ReconciliationRowStatus, { label: string; className: string }> = {
  matched: { label: 'Matched', className: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  tally_only: { label: 'Tally only', className: 'border-amber-300 bg-amber-50 text-amber-800' },
  erp_only: { label: 'ERP only', className: 'border-sky-300 bg-sky-50 text-sky-800' },
};

export function TallyErpEntryReconciliationTab({
  journalVouchers,
  dayBookEntries,
  serverJournals,
}: {
  journalVouchers: JournalVoucher[];
  dayBookEntries: DayBookEntry[];
  serverJournals: ServerJournalInput[];
}) {
  const { toast } = useToast();
  const [mappings, setMappings] = React.useState<TallyErpEntryMapping[]>([]);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | ReconciliationRowStatus>('ALL');
  const [sideFilter, setSideFilter] = React.useState<'ALL' | 'TALLY' | 'ERP'>('ALL');

  React.useEffect(() => {
    setMappings(getEntryMappings());
    return subscribeEntryMappings(() => setMappings(getEntryMappings()));
  }, []);

  const reconciliation = React.useMemo(
    () => buildEntryReconciliation({ journalVouchers, dayBookEntries, serverJournals, mappings }),
    [journalVouchers, dayBookEntries, serverJournals, mappings],
  );

  const filteredRows = React.useMemo(() => {
    const query = search.trim().toLowerCase();
    return reconciliation.rows.filter(row => {
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (sideFilter === 'TALLY' && !row.tally) return false;
      if (sideFilter === 'ERP' && !row.erp) return false;
      if (!query) return true;
      return [row.tally, row.erp].some(entry => entry && [
        entry.date,
        entry.voucherNumber,
        entry.narration,
        entry.debitAccount,
        entry.creditAccount,
        entry.source,
      ].some(value => String(value || '').toLowerCase().includes(query)));
    });
  }, [reconciliation.rows, search, statusFilter, sideFilter]);

  const filteredTotals = React.useMemo(() => filteredRows.reduce(
    (totals, row) => ({
      tallyAmount: totals.tallyAmount + (row.tally?.amount || 0),
      erpAmount: totals.erpAmount + (row.erp?.amount || 0),
      matchedValue: totals.matchedValue + (row.status === 'matched' ? Math.min(row.tally?.amount || 0, row.erp?.amount || 0) : 0),
    }),
    { tallyAmount: 0, erpAmount: 0, matchedValue: 0 },
  ), [filteredRows]);

  const handleMap = (tallyKey: string, erpKey: string) => {
    setMappings(addEntryMapping(tallyKey, erpKey));
    toast({ title: 'Entries mapped', description: 'Both entries now count as a single transaction in the statements.' });
  };

  const handleUnmap = (tallyKey: string) => {
    setMappings(removeEntryMapping(tallyKey));
    toast({ title: 'Mapping removed', description: 'The entries are counted separately again.' });
  };

  const summary = reconciliation.summary;
  const kpis = [
    { label: 'Imported (Tally)', value: summary.tallyCount, amount: summary.tallyAmount, tone: 'border-amber-200 bg-amber-50/70 text-amber-900' },
    { label: 'ERP entries', value: summary.erpCount, amount: summary.erpAmount, tone: 'border-sky-200 bg-sky-50/70 text-sky-900' },
    { label: 'Mapped as one entry', value: summary.matchedCount, amount: summary.matchedAmount, tone: 'border-emerald-200 bg-emerald-50/70 text-emerald-900' },
    { label: 'Still unmatched', value: summary.tallyOnlyCount + summary.erpOnlyCount, amount: summary.tallyOnlyAmount + summary.erpOnlyAmount, tone: 'border-rose-200 bg-rose-50/70 text-rose-900' },
  ];

  return (
    <div className="space-y-4">
      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardHeader className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between md:p-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
              <ArrowLeftRight className="h-4 w-4 text-indigo-600" /> Tally ⇄ ERP Reconciliation Ledger
            </div>
            <CardTitle className="text-lg font-black uppercase">Imported vs ERP Entries</CardTitle>
            <CardDescription className="text-xs font-medium">
              Every imported Tally entry and every ERP entry listed, paired into one row when they are the same transaction.
              Mapped pairs are counted once in the Trial Balance, Balance Sheet and Group Summary.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-slate-300 text-[10px] font-black uppercase">
              Auto matches {summary.autoMatchedCount}
            </Badge>
            <Badge variant="outline" className="border-indigo-300 bg-indigo-50 text-[10px] font-black uppercase text-indigo-800">
              Manual matches {summary.manualMatchedCount}
            </Badge>
            <Badge variant="outline" className="border-slate-300 text-[10px] font-black uppercase">
              Double entries avoided {money.format(summary.matchedAmount)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {kpis.map(kpi => (
              <div key={kpi.label} className={cn('rounded-2xl border p-4', kpi.tone)}>
                <p className="text-[10px] font-black uppercase tracking-wider opacity-70">{kpi.label}</p>
                <p className="mt-1 text-2xl font-black tabular-nums">{kpi.value}</p>
                <p className="text-[11px] font-bold opacity-80">{money.format(kpi.amount)}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-md">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                aria-label="Search reconciliation entries"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search date, voucher, narration, ledger or amount…"
                className="h-10 rounded-xl pl-9 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={statusFilter} onValueChange={value => setStatusFilter(value as typeof statusFilter)}>
                <SelectTrigger className="h-9 w-[170px] rounded-xl text-xs" aria-label="Filter by match status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All statuses</SelectItem>
                  <SelectItem value="matched">Matched</SelectItem>
                  <SelectItem value="tally_only">Tally only</SelectItem>
                  <SelectItem value="erp_only">ERP only</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sideFilter} onValueChange={value => setSideFilter(value as typeof sideFilter)}>
                <SelectTrigger className="h-9 w-[170px] rounded-xl text-xs" aria-label="Filter by ledger side">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Both sides</SelectItem>
                  <SelectItem value="TALLY">Has Tally entry</SelectItem>
                  <SelectItem value="ERP">Has ERP entry</SelectItem>
                </SelectContent>
              </Select>
              <Badge variant="outline" className="text-xs">Showing {filteredRows.length} / {reconciliation.rows.length}</Badge>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="w-[110px] text-[10px] font-black uppercase">Date</TableHead>
                  <TableHead className="w-[140px] text-[10px] font-black uppercase">Voucher</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Entry detail</TableHead>
                  <TableHead className="w-[130px] text-right text-[10px] font-black uppercase">Amount ₹</TableHead>
                  <TableHead className="w-[130px] text-[10px] font-black uppercase">Status</TableHead>
                  <TableHead className="w-[210px] text-[10px] font-black uppercase">Mapping</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map(row => {
                  const primary = row.tally || row.erp!;
                  const badge = STATUS_BADGE[row.status];
                  const candidates = row.tally ? findEntryMatchCandidates(reconciliation, row.tally) : [];
                  return (
                    <TableRow key={row.id} className="align-top hover:bg-slate-50/60">
                      <TableCell className="font-mono text-xs text-slate-700">{primary.date || '—'}</TableCell>
                      <TableCell className="font-mono text-xs font-black text-slate-800">{primary.voucherNumber || '—'}</TableCell>
                      <TableCell className="space-y-2 py-2">
                        <div className={cn('grid gap-2', row.tally && row.erp ? 'md:grid-cols-2' : 'grid-cols-1')}>
                          {row.tally && <EntryBlock entry={row.tally} side="tally" />}
                          {row.erp && <EntryBlock entry={row.erp} side="erp" />}
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs font-black text-slate-900">
                        <span className="block">{money.format(primary.amount)}</span>
                        {row.status === 'matched' && row.amountDifference !== 0 && (
                          <span className="block text-[10px] font-bold text-amber-700">
                            Diff {money.format(Math.abs(row.amountDifference))}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={cn('text-[9px] font-black uppercase', badge.className)}>
                          {badge.label}
                        </Badge>
                        {row.matchKind && (
                          <span className="mt-1 block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            {row.matchKind === 'manual' ? 'Manual match' : 'Auto match'}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        {row.status === 'matched' && row.matchKind === 'manual' && row.tally && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-lg text-[10px] font-black uppercase text-rose-700"
                            onClick={() => handleUnmap(row.tally!.key)}
                          >
                            <Unlink className="mr-1 h-3 w-3" /> Unmap
                          </Button>
                        )}
                        {row.status === 'tally_only' && row.tally && candidates.length > 0 && (
                          <Select value="" onValueChange={value => handleMap(row.tally!.key, value)}>
                            <SelectTrigger className="h-8 w-[200px] rounded-lg text-[10px]" aria-label="Map this Tally entry to an ERP entry">
                              <SelectValue placeholder="Map to ERP entry…" />
                            </SelectTrigger>
                            <SelectContent className="max-h-64">
                              {candidates.map(candidate => (
                                <SelectItem key={candidate.key} value={candidate.key} className="text-[10px]">
                                  {candidate.date || 'No date'} · {money.format(candidate.amount)} · {candidate.voucherNumber || candidate.narration.slice(0, 24) || candidate.source}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                        {row.status === 'tally_only' && row.tally && candidates.length === 0 && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">No ERP candidate</span>
                        )}
                        {row.status === 'erp_only' && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Awaiting Tally entry</span>
                        )}
                        {row.status === 'matched' && row.matchKind === 'automatic' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> Same transaction
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filteredRows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="h-28 text-center text-sm text-muted-foreground">
                      No entries match this filter.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
              <TableFooter className="bg-slate-100 font-black text-xs">
                <TableRow>
                  <TableCell colSpan={3} className="uppercase tracking-wider">
                    Filtered totals · {filteredRows.length} rows
                  </TableCell>
                  <TableCell className="text-right font-mono text-slate-900">
                    <span className="block text-[10px] font-bold text-amber-800">Tally {money.format(filteredTotals.tallyAmount)}</span>
                    <span className="block text-[10px] font-bold text-sky-800">ERP {money.format(filteredTotals.erpAmount)}</span>
                  </TableCell>
                  <TableCell colSpan={2} className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                    Counted once {money.format(filteredTotals.matchedValue)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-[11px] font-semibold text-indigo-900">
            {summary.tallyOnlyCount + summary.erpOnlyCount > 0 ? (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            ) : (
              <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            )}
            <p>
              {summary.tallyOnlyCount + summary.erpOnlyCount > 0
                ? `${summary.tallyOnlyCount} imported and ${summary.erpOnlyCount} ERP entries are still unpaired. Map them here to stop the same transaction being counted twice in the statements.`
                : 'Every imported entry is paired with its ERP entry — the statements count each transaction exactly once.'}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default TallyErpEntryReconciliationTab;
