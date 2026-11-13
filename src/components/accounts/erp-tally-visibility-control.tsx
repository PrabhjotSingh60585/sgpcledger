'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { AlertTriangle, CheckCircle2, GitCompareArrows, ShieldCheck } from 'lucide-react';
import type { DayBookEntry } from '@/lib/types';

type ErpJournal = {
  id: string;
  branchId?: string;
  accountingDate?: string;
  narration?: string;
  sourceModule?: string;
  sourceRecordId?: string;
  totalDebit?: number;
  totalCredit?: number;
  lines?: Array<{ accountId?: string; debit?: number; credit?: number; narration?: string }>;
};

type MatchDecision = 'approved' | 'rejected';

interface Props {
  branchId?: string;
  erpJournals: ErpJournal[];
  tallyEntries: DayBookEntry[];
  onModeChange: (enabled: boolean) => void;
}

const STORAGE_KEY = 'sgpc_erp_data_visibility_v1';
const DECISIONS_KEY = 'sgpc_erp_tally_reconciliation_decisions_v1';

function normalize(value: unknown) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}
function amountOf(entry: any) {
  return Number(entry?.amount ?? entry?.totalDebit ?? entry?.totalCredit ?? 0);
}
function dateOf(entry: any) {
  return String(entry?.accountingDate || entry?.date || '').slice(0, 10);
}
function voucherOf(entry: any) {
  return String(entry?.voucherNumber || entry?.voucherNo || entry?.reference || '');
}
function narrationOf(entry: any) {
  return String(entry?.narration || entry?.particulars || '');
}

export function ErpTallyVisibilityControl({ branchId, erpJournals, tallyEntries, onModeChange }: Props) {
  const [enabled, setEnabled] = useState(true);
  const [decisions, setDecisions] = useState<Record<string, MatchDecision>>({});
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      const value = stored === null ? true : stored === 'true';
      setEnabled(value);
      onModeChange(value);
      const raw = localStorage.getItem(DECISIONS_KEY);
      if (raw) setDecisions(JSON.parse(raw));
    } catch {
      setEnabled(true);
      onModeChange(true);
    }
  }, [onModeChange]);

  const branchErp = useMemo(() => erpJournals.filter(j => !branchId || j.branchId === branchId), [erpJournals, branchId]);
  const branchTally = useMemo(() => tallyEntries.filter((entry: any) =>
    (!branchId || entry.branchId === branchId) && Boolean(entry.sourceId) && String(entry.sourceId).startsWith('TBATCH-')
  ), [tallyEntries, branchId]);

  const suggestions = useMemo(() => {
    const pairs = branchErp.flatMap(journal => branchTally.map(entry => {
      const amountMatch = Math.abs(amountOf(entry) - Number(journal.totalDebit || 0)) < 0.01 &&
        Math.abs(Number(journal.totalDebit || 0) - Number(journal.totalCredit || 0)) < 0.01;
      const dateMatch = dateOf(entry) === dateOf(journal);
      const voucherMatch = normalize(voucherOf(entry)) !== '' &&
        normalize(voucherOf(entry)) === normalize((journal as any).voucherNumber || journal.sourceRecordId);
      const erpNarration = normalize(journal.narration);
      const tallyNarration = normalize(narrationOf(entry));
      const narrationMatch = Boolean(erpNarration && tallyNarration &&
        (tallyNarration.includes(erpNarration) || erpNarration.includes(tallyNarration)));
      const score = (voucherMatch ? 60 : 0) + (amountMatch ? 25 : 0) + (dateMatch ? 10 : 0) + (narrationMatch ? 5 : 0);
      return { journal, entry, score, amountMatch, dateMatch, voucherMatch, narrationMatch };
    })).sort((a, b) => b.score - a.score);
    const assignedErp = new Set<string>();
    const assignedTally = new Set<string>();
    const bestByErp = new Map<string, typeof pairs[number]>();
    for (const pair of pairs) {
      if (pair.score < 35 || assignedErp.has(pair.journal.id) || assignedTally.has(pair.entry.id)) continue;
      assignedErp.add(pair.journal.id);
      assignedTally.add(pair.entry.id);
      bestByErp.set(pair.journal.id, pair);
    }
    return branchErp.map(journal => ({
      journal,
      best: bestByErp.get(journal.id),
      alternatives: pairs.filter(pair => pair.journal.id === journal.id && !assignedTally.has(pair.entry.id)).slice(0, 3),
    }));
  }, [branchErp, branchTally]);

  const unresolved = suggestions.filter(item => !decisions[item.journal.id]);
  const approvedCount = suggestions.filter(item => decisions[item.journal.id] === 'approved').length;
  const rejectedCount = suggestions.filter(item => decisions[item.journal.id] === 'rejected').length;
  const ready = suggestions.length > 0 && unresolved.length === 0 && rejectedCount === 0 &&
    suggestions.every(item => item.best && item.best.score >= 35);

  const saveDecisions = (next: Record<string, MatchDecision>) => {
    setDecisions(next);
    try { localStorage.setItem(DECISIONS_KEY, JSON.stringify(next)); } catch { /* browser storage unavailable */ }
  };

  const setVisibility = (next: boolean) => {
    if (!next) {
      setEnabled(false);
      try { localStorage.setItem(STORAGE_KEY, 'false'); } catch { /* browser storage unavailable */ }
      onModeChange(false);
      return;
    }
    setReviewOpen(true);
  };

  const approve = (journalId: string) => saveDecisions({ ...decisions, [journalId]: 'approved' });
  const reject = (journalId: string) => saveDecisions({ ...decisions, [journalId]: 'rejected' });
  const activate = () => {
    if (!ready) return;
    setEnabled(true);
    setReviewOpen(false);
    try { localStorage.setItem(STORAGE_KEY, 'true'); } catch { /* browser storage unavailable */ }
    onModeChange(true);
  };

  return (
    <Card className="border-indigo-200 shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base"><GitCompareArrows className="h-5 w-5 text-indigo-600" /> ERP Data Visibility & Tally Reconciliation</CardTitle>
            <CardDescription className="mt-1 text-xs">Control whether Account Management includes ERP-generated accounting data or displays Tally-imported entries only.</CardDescription>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={enabled ? 'default' : 'secondary'}>{enabled ? 'ERP + Tally view' : 'Tally-only view'}</Badge>
            <Switch checked={enabled} onCheckedChange={setVisibility} aria-label="Show ERP accounting data" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-xl border bg-slate-50 p-3 text-xs text-slate-700">
          {enabled
            ? 'ERP and Tally accounting data are included. Turning this off hides ERP-generated accounting data from the Account Management dashboard; it does not delete or reverse records.'
            : 'ERP-generated accounting data is hidden from the Account Management dashboard. Tally import intake remains independently controlled by the existing Tally import switch.'}
        </div>
        {!enabled && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600">To show ERP data again, complete the voucher-by-voucher reconciliation below.</p>
            <Button size="sm" onClick={() => setReviewOpen(true)}>Review reconciliation</Button>
          </div>
        )}
        {reviewOpen && (
          <div className="space-y-3 rounded-xl border border-indigo-200 p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold">ERP ↔ Tally voucher review</p>
                <p className="text-xs text-muted-foreground">Suggestions use voucher reference, amount, date and narration. Every ERP journal requires an explicit decision.</p>
              </div>
              <Badge variant="outline">{approvedCount}/{suggestions.length} approved</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] text-muted-foreground">ERP journals</p><p className="text-lg font-bold">{branchErp.length}</p></div>
              <div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] text-muted-foreground">Tally rows</p><p className="text-lg font-bold">{branchTally.length}</p></div>
              <div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] text-muted-foreground">Pending review</p><p className="text-lg font-bold">{unresolved.length}</p></div>
              <div className="rounded-lg bg-slate-50 p-2"><p className="text-[10px] text-muted-foreground">Rejected</p><p className="text-lg font-bold">{rejectedCount}</p></div>
            </div>
            {suggestions.length === 0 && <p className="text-xs text-amber-700">No ERP journals are available in this branch scope to reconcile.</p>}
            <div className="max-h-[420px] space-y-2 overflow-y-auto">
              {suggestions.map(({ journal, best }) => (
                <div key={journal.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold">ERP: {journal.sourceModule || 'ERP'} · {journal.sourceRecordId || journal.id}</p>
                      <p className="text-[11px] text-muted-foreground">{dateOf(journal) || 'Date unavailable'} · {narrationOf(journal) || 'No narration'}</p>
                    </div>
                    {decisions[journal.id] === 'approved'
                      ? <Badge className="bg-emerald-600">Approved</Badge>
                      : decisions[journal.id] === 'rejected'
                        ? <Badge variant="destructive">Rejected</Badge>
                        : <Badge variant="outline">Pending</Badge>}
                  </div>
                  {best ? (
                    <div className="mt-2 rounded-md bg-slate-50 p-2 text-[11px]">
                      <p className="font-semibold">Suggested Tally row: {voucherOf(best.entry) || best.entry.id}</p>
                      <p>{dateOf(best.entry)} · ₹{amountOf(best.entry).toLocaleString('en-IN')} · Match score {best.score}%</p>
                      <p className="text-muted-foreground">Voucher ref: {best.voucherMatch ? 'match' : 'different/unavailable'} · Amount: {best.amountMatch ? 'match' : 'difference'} · Date: {best.dateMatch ? 'match' : 'difference'}</p>
                    </div>
                  ) : <p className="mt-2 text-xs text-rose-700">No Tally candidate found. This record blocks activation.</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" disabled={!best || best.score < 35 || decisions[journal.id] === 'approved'} onClick={() => approve(journal.id)}>Approve suggested match</Button>
                    <Button size="sm" variant="ghost" disabled={decisions[journal.id] === 'rejected'} onClick={() => reject(journal.id)}>Reject / flag mismatch</Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <p className="text-xs text-muted-foreground">Activation is blocked until every ERP journal has a suggested match approved and no mismatch is rejected. No records are modified by this review.</p>
              <Button onClick={activate} disabled={!ready}><ShieldCheck className="mr-2 h-4 w-4" />Activate ERP data</Button>
            </div>
            {!ready && <p className="flex items-center gap-2 text-xs text-amber-700"><AlertTriangle className="h-4 w-4" />Resolve all pending, weak or rejected matches before activation.</p>}
          </div>
        )}
        <p className="flex items-center gap-2 text-[11px] text-muted-foreground"><CheckCircle2 className="h-3.5 w-3.5" /> Original ERP and Tally records are preserved; this control changes visibility only.</p>
      </CardContent>
    </Card>
  );
}
