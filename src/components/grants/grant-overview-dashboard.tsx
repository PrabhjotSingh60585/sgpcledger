'use client';

import { useLanguage } from '@/context/language-context';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertTriangle, CheckCircle2, Clock, Coins, FileWarning, ShieldAlert, Sparkles, TrendingUp } from 'lucide-react';
import type { GrantBalanceBreakdown, Party } from '@/lib/types';
import {
  SGPC_ASSISTANCE_CATEGORIES,
  resolveGrantCategoryMeta,
  type GrantIntelligenceReport,
} from '@/lib/grant-management-service';

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

interface GrantOverviewDashboardProps {
  grants: Party[];
  breakdowns: GrantBalanceBreakdown[];
  intelligence: GrantIntelligenceReport;
  periodLabel: string;
  onJumpToTab?: (tab: string) => void;
}

export function GrantOverviewDashboard({
  grants,
  breakdowns,
  intelligence,
  periodLabel,
  onJumpToTab,
}: GrantOverviewDashboardProps) {
  const { isPunjabi } = useLanguage();
  const [selectedGrantId, setSelectedGrantId] = React.useState<string>('');

  React.useEffect(() => {
    if (!selectedGrantId && breakdowns.length > 0) {
      setSelectedGrantId(breakdowns[0].grantId);
    }
  }, [breakdowns, selectedGrantId]);

  const activeBreakdown = breakdowns.find(b => b.grantId === selectedGrantId) || breakdowns[0];
  const grantById = React.useMemo(() => new Map(grants.map(g => [g.id, g])), [grants]);

  // Rollup across 5 official SGPC grant categories
  const categoryStats = React.useMemo(() => {
    return SGPC_ASSISTANCE_CATEGORIES.map(cat => {
      const matching = breakdowns.filter(b => {
        const g = grantById.get(b.grantId);
        const resolved = resolveGrantCategoryMeta(g?.grantCategoryCode || g?.category || g?.name);
        return resolved.code === cat.code;
      });
      const sanctioned = matching.reduce((s, b) => s + b.sanctionedAmount, 0);
      const received = matching.reduce((s, b) => s + b.receivedAmount, 0);
      const actual = matching.reduce((s, b) => s + b.actualExpenditure, 0);
      const available = matching.reduce((s, b) => s + b.availableUncommittedBalance, 0);
      const denom = received > 0 ? received : sanctioned;
      const pct = denom > 0 ? Math.min(100, Math.round((actual / denom) * 100)) : 0;
      return {
        ...cat,
        count: matching.length,
        sanctioned,
        received,
        actual,
        available,
        pct,
      };
    });
  }, [breakdowns, grantById]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT: Category-Wise Utilisation Bars */}
        <Card className="lg:col-span-7 rounded-2xl border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-600" />
              Grant-Wise Category Utilisation ({periodLabel})
            </CardTitle>
            <CardDescription className="text-xs">
              Verified utilisation grouped across official SGPC institutional financial assistance heads.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {categoryStats.map(cat => (
              <div key={cat.code} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-slate-100">{isPunjabi ? cat.punjabiTitle || cat.title : cat.title}</span>
                    <Badge variant="outline" className="ml-2 text-[10px] font-mono">
                      {cat.sgpcHeadCode} • {cat.count} grant(s)
                    </Badge>
                  </div>
                  <div className="font-mono font-bold text-slate-700 dark:text-slate-300">
                    {money.format(cat.actual)} / {money.format(cat.received || cat.sanctioned)} ({cat.pct}%)
                  </div>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      cat.pct >= 95 ? 'bg-amber-600' : cat.pct >= 70 ? 'bg-blue-600' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.max(cat.pct > 0 ? 4 : 0, cat.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* RIGHT: Deterministic Financial Intelligence Panel */}
        <Card className="lg:col-span-5 rounded-2xl border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Grant Controls &amp; Financial Intelligence
            </CardTitle>
            <CardDescription className="text-xs">
              Automated audit checks across expiry, duplicate funding, unverified receipts &amp; UC compliance.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border bg-slate-50/70 dark:bg-slate-900 p-3">
                <div className="text-[11px] text-muted-foreground">UC Compliance Score</div>
                <div className="text-xl font-black text-emerald-700">{intelligence.ucComplianceScorePct}%</div>
                <div className="text-[10px] text-muted-foreground">{intelligence.pendingUcCount} grant(s) pending UC</div>
              </div>
              <div className="rounded-xl border bg-slate-50/70 dark:bg-slate-900 p-3">
                <div className="text-[11px] text-muted-foreground">SGPC Grant Dependency</div>
                <div className="text-xl font-black text-blue-700">{intelligence.grantDependencyRatioPct}%</div>
                <div className="text-[10px] text-muted-foreground">of institutional budget income</div>
              </div>
            </div>

            {intelligence.negativeCashGrants.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-2.5 text-rose-900">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                <div>
                  <div className="font-bold">Negative Cash / Overcommitted Grants ({intelligence.negativeCashGrants.length})</div>
                  <div className="text-[11px]">
                    {intelligence.negativeCashGrants.map(g => `${g.grantName} (${money.format(g.unspentCashBalance)})`).join(', ')}
                  </div>
                </div>
              </div>
            )}

            {intelligence.duplicateFundingConflicts.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50/80 p-2.5 text-rose-900">
                <FileWarning className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                <div>
                  <div className="font-bold">Duplicate Funding Alert ({intelligence.duplicateFundingConflicts.length})</div>
                  <div className="text-[11px]">
                    {intelligence.duplicateFundingConflicts.map(c => `${c.referenceLabel} claimed under ${c.grantNames.join(' + ')}`).join('; ')}
                  </div>
                </div>
              </div>
            )}

            {intelligence.pendingVerificationReceiptsCount > 0 && (
              <button
                type="button"
                onClick={() => onJumpToTab?.('receipts')}
                className="w-full text-left flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 text-amber-900 hover:bg-amber-100/70 transition-colors"
              >
                <Clock className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <div className="font-bold">
                    {intelligence.pendingVerificationReceiptsCount} Bank Receipt(s) Pending Verification
                  </div>
                  <div className="text-[11px]">
                    {money.format(intelligence.pendingVerificationReceiptsAmount)} awaiting bank statement/UTR confirmation. Click to verify.
                  </div>
                </div>
              </button>
            )}

            {(intelligence.expiredGrants.length > 0 || intelligence.expiringSoon.length > 0) && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <div className="font-bold">Grant Validity &amp; Expiry Alerts</div>
                  <div className="text-[11px]">
                    {intelligence.expiredGrants.length} expired with unspent balance; {intelligence.expiringSoon.length} expiring within 45 days.
                  </div>
                </div>
              </div>
            )}

            {intelligence.negativeCashGrants.length === 0 &&
              intelligence.duplicateFundingConflicts.length === 0 &&
              intelligence.pendingVerificationReceiptsCount === 0 &&
              intelligence.expiredGrants.length === 0 && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>All active grants pass cash-reconciliation, deduplication, and validity checks.</span>
                </div>
              )}
          </CardContent>
        </Card>
      </div>

      {/* Exact Grant Balance Inspector */}
      {activeBreakdown && (
        <Card className="rounded-2xl border shadow-sm">
          <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Coins className="h-4 w-4 text-emerald-600" />
                Grant Balance Position Breakdown (Transaction-ID Reconciled)
              </CardTitle>
              <CardDescription className="text-xs">
                True unmasked balances: Sanctioned &rarr; Verified Received &rarr; Committed &rarr; Recognised Spend &rarr; Paid &rarr; Available.
              </CardDescription>
            </div>
            <Select value={activeBreakdown.grantId} onValueChange={setSelectedGrantId}>
              <SelectTrigger className="sm:w-[300px] h-9 rounded-xl text-xs font-bold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {breakdowns.map(b => (
                  <SelectItem key={b.grantId} value={b.grantId}>
                    {b.grantName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
            <div className="rounded-xl border p-3 bg-slate-50/60">
              <div className="text-[10px] uppercase font-bold text-muted-foreground">Sanctioned</div>
              <div className="font-mono font-black text-sm mt-0.5">{money.format(activeBreakdown.sanctionedAmount)}</div>
            </div>
            <div className="rounded-xl border p-3 bg-blue-50/60">
              <div className="text-[10px] uppercase font-bold text-blue-700">Verified Received</div>
              <div className="font-mono font-black text-sm text-blue-800 mt-0.5">{money.format(activeBreakdown.receivedAmount)}</div>
            </div>
            <div className="rounded-xl border p-3 bg-slate-50/60">
              <div className="text-[10px] uppercase font-bold text-muted-foreground">Pending Receivable</div>
              <div className="font-mono font-black text-sm mt-0.5">{money.format(activeBreakdown.receivableAssistance ?? 0)}</div>
            </div>
            <div className="rounded-xl border p-3 bg-amber-50/60">
              <div className="text-[10px] uppercase font-bold text-amber-700">Committed</div>
              <div className="font-mono font-black text-sm text-amber-800 mt-0.5">{money.format(activeBreakdown.committedAmount)}</div>
            </div>
            <div className="rounded-xl border p-3 bg-purple-50/60">
              <div className="text-[10px] uppercase font-bold text-purple-700">Recognised Spend</div>
              <div className="font-mono font-black text-sm text-purple-800 mt-0.5">{money.format(activeBreakdown.actualExpenditure)}</div>
            </div>
            <div className={`rounded-xl border p-3 ${activeBreakdown.unspentCashBalance < 0 ? 'bg-rose-50 border-rose-300' : 'bg-slate-50/60'}`}>
              <div className="text-[10px] uppercase font-bold text-muted-foreground">Unspent Cash</div>
              <div className={`font-mono font-black text-sm mt-0.5 ${activeBreakdown.unspentCashBalance < 0 ? 'text-rose-700' : ''}`}>
                {money.format(activeBreakdown.unspentCashBalance)}
              </div>
            </div>
            <div className={`rounded-xl border p-3 ${activeBreakdown.availableUncommittedBalance < 0 ? 'bg-rose-50 border-rose-300' : 'bg-emerald-50/70 border-emerald-200'}`}>
              <div className="text-[10px] uppercase font-bold text-emerald-700">Available Funds</div>
              <div className={`font-mono font-black text-sm mt-0.5 ${activeBreakdown.availableUncommittedBalance < 0 ? 'text-rose-700' : 'text-emerald-800'}`}>
                {money.format(activeBreakdown.availableUncommittedBalance)}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
