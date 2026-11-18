'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { AccountHead } from '@/lib/types';
import { normalizeLedgerName, roundToPaise } from '@/lib/tally-matching-engine';
import { parseTallyLedgerInput } from '@/lib/tally-master-sync';
import { AlertTriangle, CheckCircle2, Loader2, Lock, RefreshCw, Scale, Unlock } from 'lucide-react';

type Props = {
  branchId: string;
  financialYear: string;
  accounts: AccountHead[];
};

type LedgerTotal = { accountId: string; debit: number; credit: number; net: number; lines: number; lastEntryDate: string | null };

type ReconRow = {
  accountId: string;
  code: string;
  name: string;
  erpNet: number;
  tallyNet: number;
  difference: number;
  source: 'both' | 'tally-only' | 'erp-only';
};

function financialYearPeriod(financialYear: string): { from: string; to: string } {
  const match = /^(\d{4})-(\d{2,4})$/.exec(String(financialYear || ''));
  if (match) {
    const startYear = Number(match[1]);
    return { from: `${startYear}-04-01`, to: `${startYear + 1}-03-31` };
  }
  const today = new Date();
  const year = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
  return { from: `${year}-04-01`, to: `${year + 1}-03-31` };
}

const formatMoney = (value: number) =>
  new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);

/**
 * Phase 5 (reconciliation) and Phase 6 (sign-off, lock, reopen) of the mapping
 * plan. Compares posted ERP ledger totals with a Tally trial balance and locks
 * the period once signed off.
 */
export function TallyReconciliationPanel({ branchId, financialYear, accounts }: Props) {
  const { toast } = useToast();
  const { currentUser } = useData();
  const period = React.useMemo(() => financialYearPeriod(financialYear), [financialYear]);

  const [from, setFrom] = React.useState(period.from);
  const [to, setTo] = React.useState(period.to);
  const [totals, setTotals] = React.useState<LedgerTotal[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [loadNote, setLoadNote] = React.useState('');
  const [tallyText, setTallyText] = React.useState('');
  const [tolerance, setTolerance] = React.useState('1');
  const [acknowledge, setAcknowledge] = React.useState(false);
  const [isSigning, setIsSigning] = React.useState(false);
  const [signedOff, setSignedOff] = React.useState<{ digest: string; at: string } | null>(null);
  const [reopenReason, setReopenReason] = React.useState('');

  React.useEffect(() => {
    setFrom(period.from);
    setTo(period.to);
  }, [period]);

  const loadTotals = React.useCallback(async () => {
    setIsLoading(true);
    setLoadNote('');
    try {
      const token = currentUser ? await currentUser.getIdToken() : null;
      const query = new URLSearchParams({ from, to });
      if (branchId) query.set('branchId', branchId);
      const res = await fetch(`/api/accounting/tally-reconciliation?${query.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setTotals([]);
        setLoadNote(data?.error || 'Could not read ERP ledger totals.');
        return;
      }
      setTotals(Array.isArray(data.totals) ? data.totals : []);
      if (data.truncated) setLoadNote('The period has more posted entries than one read can cover — narrow the dates for a complete comparison.');
    } catch (error: any) {
      setTotals([]);
      setLoadNote(error?.message || 'Network error while reading ERP totals.');
    } finally {
      setIsLoading(false);
    }
  }, [branchId, currentUser, from, to]);

  React.useEffect(() => {
    void loadTotals();
  }, [loadTotals]);

  const reconRows = React.useMemo<ReconRow[]>(() => {
    const byAccount = new Map<string, LedgerTotal>();
    totals.forEach(total => byAccount.set(total.accountId, total));
    const erpAccountIds = new Set<string>();
    const rows: ReconRow[] = [];

    parseTallyLedgerInput(tallyText).forEach(entry => {
      const target =
        accounts.find(account => entry.code && String(account.code).toLowerCase() === entry.code.toLowerCase()) ||
        accounts.find(account => normalizeLedgerName(account.name) === normalizeLedgerName(entry.name));
      if (!target) {
        rows.push({
          accountId: `tally:${entry.name}`,
          code: entry.code || '—',
          name: entry.name,
          erpNet: 0,
          tallyNet: 0,
          difference: 0,
          source: 'tally-only',
        });
        return;
      }
      erpAccountIds.add(target.id);
      const total = byAccount.get(target.id);
      const erpNet = roundToPaise(total?.net || 0);
      const signed = entry.openingType === 'Cr' ? -Math.abs(entry.openingBalance || 0) : Math.abs(entry.openingBalance || 0);
      const tallyNet = roundToPaise(signed);
      rows.push({
        accountId: target.id,
        code: target.code,
        name: target.name,
        erpNet,
        tallyNet,
        difference: roundToPaise(tallyNet - erpNet),
        source: 'both',
      });
    });

    totals.forEach(total => {
      if (erpAccountIds.has(total.accountId)) return;
      const account = accounts.find(item => item.id === total.accountId);
      if (!account) return;
      rows.push({
        accountId: account.id,
        code: account.code,
        name: account.name,
        erpNet: roundToPaise(total.net),
        tallyNet: 0,
        difference: roundToPaise(-total.net),
        source: 'erp-only',
      });
    });

    return rows;
  }, [accounts, tallyText, totals]);

  const totalAbsDifference = roundToPaise(reconRows.reduce((sum, row) => sum + Math.abs(row.difference), 0));
  const toleranceValue = Number(tolerance) || 0;
  const canSignOff = reconRows.length > 0 && (totalAbsDifference <= toleranceValue || acknowledge);

  const handleSignOff = async () => {
    if (!canSignOff) return;
    setIsSigning(true);
    try {
      const token = currentUser ? await currentUser.getIdToken() : null;
      const res = await fetch('/api/accounting/tally-reconciliation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          branchId,
          financialYear,
          from,
          to,
          rows: reconRows.filter(row => row.source !== 'tally-only'),
          tolerance: toleranceValue,
          acknowledgeDifferences: acknowledge,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        toast({ variant: 'destructive', title: 'Sign-off refused', description: data?.error || 'The period could not be signed off.' });
        return;
      }
      setSignedOff({ digest: String(data.digest || ''), at: new Date().toISOString() });
      toast({ title: 'Period signed off and locked', description: `Difference ₹${formatMoney(data.totalAbsDifference || 0)} recorded.` });
    } finally {
      setIsSigning(false);
    }
  };

  const handleReopen = async () => {
    if (!reopenReason.trim()) {
      toast({ variant: 'destructive', title: 'Reason required', description: 'State why the locked period should be reopened.' });
      return;
    }
    setIsSigning(true);
    try {
      const token = currentUser ? await currentUser.getIdToken() : null;
      const res = await fetch('/api/accounting/tally-reconciliation', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ branchId, financialYear, reason: reopenReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        toast({ variant: 'destructive', title: 'Reopen refused', description: data?.error || 'The period stays locked.' });
        return;
      }
      setSignedOff(null);
      setReopenReason('');
      toast({ title: 'Period reopened', description: 'Mappings can be edited again; the sign-off record is retained for audit.' });
    } finally {
      setIsSigning(false);
    }
  };

  return (
    <Card className="rounded-2xl border">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
          <Scale className="h-4 w-4 text-indigo-600" /> Tally ↔ ERP reconciliation
        </CardTitle>
        <CardDescription className="text-[11px]">
          Compare posted ERP ledger balances with the Tally trial balance for {financialYear || 'the selected year'}, then
          sign off to lock the period. A signed-off period cannot receive new mapping changes until it is reopened by a
          central finance role.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">From</label>
            <Input type="date" value={from} onChange={event => setFrom(event.target.value)} className="h-8 text-[11px] rounded-lg w-[140px]" />
          </div>
          <div>
            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">To</label>
            <Input type="date" value={to} onChange={event => setTo(event.target.value)} className="h-8 text-[11px] rounded-lg w-[140px]" />
          </div>
          <Button size="sm" variant="outline" onClick={() => void loadTotals()} disabled={isLoading} className="h-8 rounded-lg text-[10px] font-black uppercase gap-1.5">
            {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} ERP balances
          </Button>
          {signedOff && (
            <Badge className="bg-emerald-100 text-emerald-800 border-none text-[9px] font-black uppercase gap-1">
              <Lock className="h-3 w-3" /> Signed off
            </Badge>
          )}
        </div>

        {loadNote && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[10px] text-amber-900 flex items-start gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" /> {loadNote}
          </div>
        )}

        <div>
          <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Tally trial balance (name, group, code, closing balance)</label>
          <Textarea
            value={tallyText}
            onChange={event => setTallyText(event.target.value)}
            placeholder={'Electricity Charges\tIndirect Expenses\t1101\t12500 Dr\nSchool Fees\tDirect Income\t1201\t850000 Cr'}
            className="min-h-[90px] text-[11px] font-mono rounded-xl"
          />
        </div>

        <div className="rounded-xl border overflow-hidden max-h-[320px] overflow-y-auto">
          <table className="w-full text-left">
            <thead className="bg-slate-50 sticky top-0">
              <tr className="text-[9px] font-black uppercase text-slate-500">
                <th className="px-3 py-2">Code</th>
                <th className="px-3 py-2">Account</th>
                <th className="px-3 py-2 text-right">ERP net (Dr − Cr)</th>
                <th className="px-3 py-2 text-right">Tally</th>
                <th className="px-3 py-2 text-right">Difference</th>
                <th className="px-3 py-2">State</th>
              </tr>
            </thead>
            <tbody>
              {reconRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-8 text-center text-[11px] text-slate-500">
                    {isLoading ? 'Reading posted ERP entries…' : 'Paste the Tally trial balance to compare it with the ERP ledger.'}
                  </td>
                </tr>
              ) : (
                reconRows.map(row => (
                  <tr key={row.accountId} className="border-t border-slate-100">
                    <td className="px-3 py-1.5 font-mono text-[10px] text-slate-600">{row.code}</td>
                    <td className="px-3 py-1.5 text-[11px] font-bold text-slate-800">{row.name}</td>
                    <td className="px-3 py-1.5 text-right text-[10px] text-slate-700">{formatMoney(row.erpNet)}</td>
                    <td className="px-3 py-1.5 text-right text-[10px] text-slate-700">{formatMoney(row.tallyNet)}</td>
                    <td className={`px-3 py-1.5 text-right text-[10px] font-black ${Math.abs(row.difference) > 0.01 ? 'text-rose-700' : 'text-emerald-700'}`}>
                      {formatMoney(row.difference)}
                    </td>
                    <td className="px-3 py-1.5 text-[9px] font-black uppercase">
                      {row.source === 'tally-only' ? (
                        <span className="text-amber-700">No ERP head</span>
                      ) : row.source === 'erp-only' ? (
                        <span className="text-sky-700">Missing in Tally</span>
                      ) : Math.abs(row.difference) > 0.01 ? (
                        <span className="text-rose-700">Difference</span>
                      ) : (
                        <span className="text-emerald-700">Matched</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Tolerance (₹)</label>
            <Input value={tolerance} onChange={event => setTolerance(event.target.value)} className="h-8 text-[11px] rounded-lg w-[100px]" />
          </div>
          <div className="text-[10px] font-semibold text-slate-600">
            Total absolute difference: <b className={totalAbsDifference > toleranceValue ? 'text-rose-700' : 'text-emerald-700'}>₹{formatMoney(totalAbsDifference)}</b>
            {totalAbsDifference > toleranceValue && (
              <label className="ml-3 inline-flex items-center gap-1.5 text-[10px] text-rose-700 font-bold">
                <input type="checkbox" checked={acknowledge} onChange={event => setAcknowledge(event.target.checked)} className="h-3.5 w-3.5" />
                Acknowledge differences
              </label>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button
              size="sm"
              onClick={handleSignOff}
              disabled={!canSignOff || isSigning || Boolean(signedOff)}
              className="h-8 rounded-lg text-[10px] font-black uppercase gap-1.5 bg-emerald-600 hover:bg-emerald-500"
            >
              {isSigning ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />} Sign off &amp; lock
            </Button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[9px] font-black uppercase text-slate-500">
            <Unlock className="h-3 w-3" /> Reopen a locked period
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={reopenReason}
              onChange={event => setReopenReason(event.target.value)}
              placeholder="Reason for reopening (recorded in the audit trail)"
              className="h-8 text-[11px] rounded-lg flex-1 min-w-[240px]"
            />
            <Button size="sm" variant="outline" onClick={handleReopen} disabled={isSigning} className="h-8 rounded-lg text-[10px] font-black uppercase">
              Reopen
            </Button>
          </div>
          <p className="text-[10px] text-slate-500">Central finance roles only. Reopening keeps the sign-off and audit record intact.</p>
        </div>
      </CardContent>
    </Card>
  );
}
