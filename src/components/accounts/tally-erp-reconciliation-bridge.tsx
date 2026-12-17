'use client';

import { useMemo, useState } from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useTallyErpMappings } from '@/hooks/use-tally-erp-mappings';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { FinancialTransaction } from '@/lib/financial-integration';
import {
  getAutomaticTallyErpMatches,
  getActiveTallyErpMappings,
  TALLY_ERP_MAPPINGS_UPDATED_EVENT,
} from '@/lib/tally-erp-bridge';
import { ArrowLeftRight, CheckCircle2, Link2, Search, Unlink } from 'lucide-react';
import { inrPaiseFormatter as money } from '@/lib/indian-number-formatters';

const dayMs = 24 * 60 * 60 * 1000;

function dateDistance(a: string, b: string): number {
  const left = new Date(a + 'T00:00:00').getTime();
  const right = new Date(b + 'T00:00:00').getTime();
  return Number.isFinite(left) && Number.isFinite(right) ? Math.abs(left - right) / dayMs : 9999;
}

export function TallyErpReconciliationBridge({ transactions }: { transactions: FinancialTransaction[] }) {
  const { currentUser } = useData();
  const { toast } = useToast();
  const mappings = useTallyErpMappings();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Record<string, string>>({});

  const tallyRows = useMemo(() => transactions
    .filter(t => t.source === 'day_book' && t.accountingSource === 'TALLY')
    .sort((a, b) => b.date.localeCompare(a.date)), [transactions]);
  const erpRows = useMemo(() => transactions.filter(t => t.source !== 'day_book'), [transactions]);
  const activeMappings = useMemo(() => getActiveTallyErpMappings(transactions, mappings), [transactions, mappings]);
  const autoMatches = useMemo(() => getAutomaticTallyErpMatches(transactions), [transactions]);
  const mappedByTally = useMemo(() => {
    const map = new Map<string, { erpId: string; kind: 'manual' | 'automatic' }>();
    autoMatches.forEach(m => map.set(m.tallyTransactionId, { erpId: m.erpTransactionId, kind: 'automatic' }));
    activeMappings.forEach(m => map.set(m.tallyTransactionId, { erpId: m.erpTransactionId, kind: 'manual' }));
    return map;
  }, [autoMatches, activeMappings]);

  const filteredTallyRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return tallyRows;
    return tallyRows.filter(t =>
      [t.referenceNo, t.voucherNumber, t.particulars, t.narration, t.category, t.branchId]
        .some(value => String(value || '').toLowerCase().includes(query))
    );
  }, [tallyRows, search]);

  const linkedErpIds = useMemo(() => new Set([
    ...autoMatches.map(m => m.erpTransactionId),
    ...activeMappings.map(m => m.erpTransactionId),
  ]), [autoMatches, activeMappings]);

  const linkTransaction = async (tally: FinancialTransaction) => {
    const erpId = selected[tally.id];
    const erp = erpRows.find(row => row.id === erpId);
    if (!erp || erp.branchId !== tally.branchId || erp.type !== tally.type) return;
    if (linkedErpIds.has(erp.id) || !currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/accounting/tally-erp-reconciliation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'link',
          branchId: tally.branchId,
          tallyTransactionId: tally.id,
          erpTransactionId: erp.id,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not save reconciliation link.');
      window.dispatchEvent(new CustomEvent(TALLY_ERP_MAPPINGS_UPDATED_EVENT));
      setSelected(current => ({ ...current, [tally.id]: '' }));
      toast({ title: 'Reconciliation saved', description: 'This one-to-one link is now shared across authorized users.' });
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Could not link transactions', description: (error instanceof Error ? error.message : String(error)) || 'Try again.' });
    }
  };

  const unlinkTransaction = async (tallyId: string) => {
    const mapping = activeMappings.find(item => item.tallyTransactionId === tallyId);
    if (!mapping || !currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/accounting/tally-erp-reconciliation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'unlink',
          branchId: mapping.branchId,
          tallyTransactionId: mapping.tallyTransactionId,
          erpTransactionId: mapping.erpTransactionId,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not remove reconciliation link.');
      window.dispatchEvent(new CustomEvent(TALLY_ERP_MAPPINGS_UPDATED_EVENT));
      toast({ title: 'Reconciliation removed', description: 'The transactions are no longer linked.' });
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Could not unlink transactions', description: (error instanceof Error ? error.message : String(error)) || 'Try again.' });
    }
  };

  const getCandidates = (tally: FinancialTransaction) => erpRows
    .filter(erp => erp.branchId === tally.branchId && erp.type === tally.type &&
      dateDistance(erp.date, tally.date) <= 7 &&
      (!linkedErpIds.has(erp.id) || activeMappings.some(m => m.tallyTransactionId === tally.id && m.erpTransactionId === erp.id)))
    .sort((a, b) => {
      const score = (row: FinancialTransaction) =>
        Math.abs(row.amount - tally.amount) / Math.max(tally.amount, 1) * 100 +
        dateDistance(row.date, tally.date) * 2;
      return score(a) - score(b);
    }).slice(0, 30);

  const autoCount = autoMatches.length;
  const manualCount = activeMappings.length;
  const pendingCount = tallyRows.length - new Set([
    ...autoMatches.map(m => m.tallyTransactionId),
    ...activeMappings.map(m => m.tallyTransactionId),
  ]).size;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Tally voucher lines</p><p className="text-2xl font-black">{tallyRows.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Linked / auto-matched</p><p className="text-2xl font-black text-emerald-700">{autoCount + manualCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Awaiting mapping</p><p className="text-2xl font-black text-amber-700">{pendingCount}</p></CardContent></Card>
      </div>

      <Card className="rounded-2xl border-slate-200">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base"><ArrowLeftRight className="h-4 w-4" /> Tally ↔ ERP Transaction Bridge</CardTitle>
              <CardDescription>Link imported Tally voucher lines to their existing ERP transactions. Confirmed links count once in financial reports; source records are never moved, copied, or overwritten. Unmapped rows remain separate until reviewed.</CardDescription>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search voucher, narration, branch..." className="pl-9 h-9" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {filteredTallyRows.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No Tally-imported receipt/payment lines in the current branch and date scope.</div>
          ) : filteredTallyRows.slice(0, 100).map(tally => {
            const link = mappedByTally.get(tally.id);
            const erp = link ? erpRows.find(row => row.id === link.erpId) : undefined;
            const candidates = getCandidates(tally);
            const chosen = selected[tally.id] || '';
            const variance = erp ? erp.amount - tally.amount : 0;
            return (
              <div key={tally.id} className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 rounded-xl border p-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">TALLY</Badge>
                    {link?.kind === 'automatic' ? <Badge className="bg-emerald-600 text-white">Exact auto-match</Badge> : null}
                    {link?.kind === 'manual' ? <Badge className="bg-blue-600 text-white">Manually linked</Badge> : null}
                    {!link ? <Badge variant="secondary">Unmapped</Badge> : null}
                  </div>
                  <p className="mt-2 text-sm font-bold break-words">{tally.voucherNumber || tally.referenceNo}</p>
                  <p className="text-xs text-muted-foreground">{tally.date} · {tally.branchId}</p>
                  <p className="mt-1 text-xs line-clamp-2">{tally.narration || tally.particulars}</p>
                  <p className="mt-2 text-sm font-black">{money.format(tally.amount)}</p>
                </div>
                <div className="min-w-0">
                  {erp ? (
                    <>
                      <p className="text-xs font-semibold text-muted-foreground">Linked ERP transaction</p>
                      <p className="mt-1 text-sm font-bold break-words">{erp.referenceNo || erp.id}</p>
                      <p className="text-xs text-muted-foreground">{erp.date} · {erp.source.replace('_', ' ')}</p>
                      <p className="mt-1 text-xs line-clamp-2">{erp.particulars}</p>
                      <p className="mt-2 text-sm font-black">{money.format(erp.amount)}</p>
                      {Math.abs(variance) > 0.01 ? <p className="mt-1 text-xs font-semibold text-amber-700">Amount variance: {money.format(variance)}</p> : <p className="mt-1 text-xs text-emerald-700">Amount agrees</p>}
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-muted-foreground">Select existing ERP transaction</p>
                      <Select value={chosen} onValueChange={value => setSelected(current => ({ ...current, [tally.id]: value }))}>
                        <SelectTrigger className="mt-2 h-9 text-xs"><SelectValue placeholder={candidates.length ? 'Choose matching ERP entry' : 'No nearby candidate found'} /></SelectTrigger>
                        <SelectContent>
                          {candidates.map(candidate => (
                            <SelectItem key={candidate.id} value={candidate.id}>
                              {candidate.date} · {money.format(candidate.amount)} · {candidate.referenceNo || candidate.source} · {candidate.particulars.slice(0, 48)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {chosen ? <p className="mt-1 text-xs text-muted-foreground">Variance: {money.format((erpRows.find(row => row.id === chosen)?.amount || 0) - tally.amount)}</p> : null}
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2 xl:flex-col xl:items-end xl:justify-center">
                  {link?.kind === 'manual' ? (
                    <Button variant="outline" size="sm" onClick={() => unlinkTransaction(tally.id)}><Unlink className="mr-1 h-3.5 w-3.5" /> Unlink</Button>
                  ) : link?.kind === 'automatic' ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Counted once</span>
                  ) : (
                    <Button size="sm" disabled={!chosen} onClick={() => linkTransaction(tally)}><Link2 className="mr-1 h-3.5 w-3.5" /> Confirm link</Button>
                  )}
                </div>
              </div>
            );
          })}
          {filteredTallyRows.length > 100 ? <p className="text-xs text-muted-foreground text-center">Showing first 100 results. Refine the search to find a specific voucher.</p> : null}
        </CardContent>
      </Card>
    </div>
  );
}
