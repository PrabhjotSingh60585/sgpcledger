'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, AlertTriangle, CheckCircle2, Clock3, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type MonthlyActivity = { month: string; voucherCount: number; postedValue: number };
type ModuleActivity = { module: string; eventCount: number; postedValue: number };
type EngineSummary = {
  eventsReceived: number;
  posted: number;
  awaitingMapping: number;
  pending: number;
  unpostedEvents: number;
  postedJournals: number;
  openExceptions: number;
  debitTotal: number;
  creditTotal: number;
  monthlyActivity: MonthlyActivity[];
  sourceModuleTotals: ModuleActivity[];
};
type EngineResponse = { success: boolean; summary?: EngineSummary; generatedAt?: string; error?: string };

const COLORS = ['#2563eb', '#0f766e', '#d97706', '#7c3aed', '#db2777', '#64748b', '#0891b2'];
const currency = (value: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(value);
const compactCurrency = (value: number) => {
  if (value >= 10000000) return `₹${(value / 10000000).toFixed(1)}Cr`;
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(0)}K`;
  return `₹${Math.round(value)}`;
};

export function AccountManagementAnalytics() {
  const [data, setData] = useState<EngineResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/accounting/engine?limit=100', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { 'Cache-Control': 'no-cache' },
      });
      const payload = await response.json() as EngineResponse;
      if (!response.ok || !payload.success || !payload.summary) {
        throw new Error(payload.error || 'Financial analytics could not be loaded.');
      }
      setData(payload);
      setLastUpdated(payload.generatedAt || new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Financial analytics could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = data?.summary;
  const monthly = useMemo(() => summary?.monthlyActivity || [], [summary]);
  const modules = useMemo(
    () => (summary?.sourceModuleTotals || []).filter((item) => item.postedValue > 0),
    [summary],
  );

  return (
    <section className="space-y-4" aria-label="Account management financial analytics">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-black text-slate-900">Financial Performance & Posting Control</h2>
            <Badge variant="outline" className="text-[10px]">Server-posted data</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-500">Visual summaries use the branch-scoped accounting engine, not demo values or unposted vouchers.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-500">
            {lastUpdated ? `Updated ${new Date(lastUpdated).toLocaleString('en-IN')}` : 'Waiting for data'}
          </span>
          <Button size="sm" variant="outline" onClick={() => void load(true)} disabled={refreshing} className="h-8 rounded-lg">
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div><strong>Live refresh unavailable.</strong> {error} {data ? 'The figures shown are the last successful snapshot.' : 'No financial figures are being substituted.'}</div>
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((item) => <div key={item} className="h-24 animate-pulse rounded-2xl bg-slate-100" />)}
        </div>
      ) : summary ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Posted journals</p>
                <p className="mt-1 text-2xl font-black tabular-nums text-slate-900">{summary.postedJournals.toLocaleString('en-IN')}</p>
                <p className="mt-1 text-[10px] text-slate-500">Approved source events successfully posted</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Posted journal value</p>
                <p className="mt-1 text-xl font-black tabular-nums text-slate-900">{currency(summary.debitTotal)}</p>
                <p className="mt-1 text-[10px] text-slate-500">Debit-side voucher value; not added to credits</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Awaiting mapping</p>
                <p className="mt-1 text-2xl font-black tabular-nums text-amber-700">{summary.awaitingMapping.toLocaleString('en-IN')}</p>
                <p className="mt-1 text-[10px] text-slate-500">Source events needing account mapping</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Open exceptions</p>
                <p className="mt-1 text-2xl font-black tabular-nums text-rose-700">{summary.openExceptions.toLocaleString('en-IN')}</p>
                <p className="mt-1 text-[10px] text-slate-500">Posting issues requiring review</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
            <Card className="rounded-2xl border-slate-200 shadow-sm xl:col-span-3">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-black">Monthly posted journal activity</CardTitle>
                <CardDescription className="text-xs">Voucher count and posted value by accounting month. Value uses one side of each balanced journal.</CardDescription>
              </CardHeader>
              <CardContent className="h-[280px] p-3 pt-0">
                {monthly.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthly} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                      <YAxis yAxisId="value" tick={{ fontSize: 10 }} tickFormatter={compactCurrency} width={58} />
                      <YAxis yAxisId="count" orientation="right" allowDecimals={false} tick={{ fontSize: 10 }} width={34} />
                      <Tooltip formatter={(value, name) => name === 'Posted value' ? currency(Number(value)) : Number(value).toLocaleString('en-IN')} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar yAxisId="value" dataKey="postedValue" name="Posted value" fill="#2563eb" radius={[5, 5, 0, 0]} />
                      <Bar yAxisId="count" dataKey="voucherCount" name="Voucher count" fill="#0f766e" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <div className="flex h-full items-center justify-center text-xs text-slate-500">No posted journals in the selected date range.</div>}
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-slate-200 shadow-sm xl:col-span-2">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-black">Posted value by source module</CardTitle>
                <CardDescription className="text-xs">Share of posted source-event value across connected modules.</CardDescription>
              </CardHeader>
              <CardContent className="h-[280px] p-3 pt-0">
                {modules.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={modules} dataKey="postedValue" nameKey="module" cx="50%" cy="46%" outerRadius={88} innerRadius={48} paddingAngle={2}>
                        {modules.map((entry, index) => <Cell key={entry.module} fill={COLORS[index % COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(value) => currency(Number(value))} />
                      <Legend verticalAlign="bottom" height={38} wrapperStyle={{ fontSize: 10 }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : <div className="flex h-full items-center justify-center text-xs text-slate-500">No posted source-module values available.</div>}
              </CardContent>
            </Card>
          </div>

          <Card className="rounded-2xl border-slate-200 shadow-sm">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-black"><ShieldCheck className="h-4 w-4 text-indigo-600" /> Accounting workflow health</CardTitle>
              <CardDescription className="text-xs">Source-event pipeline and double-entry posting checks. Approval decisions remain governed by the originating module.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3"><p className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500"><Activity className="h-3 w-3" /> Source events</p><p className="mt-1 text-xl font-black">{summary.eventsReceived.toLocaleString('en-IN')}</p></div>
              <div className="rounded-xl bg-emerald-50 p-3"><p className="flex items-center gap-1 text-[10px] font-bold uppercase text-emerald-700"><CheckCircle2 className="h-3 w-3" /> Posted events</p><p className="mt-1 text-xl font-black text-emerald-800">{summary.posted.toLocaleString('en-IN')}</p></div>
              <div className="rounded-xl bg-amber-50 p-3"><p className="flex items-center gap-1 text-[10px] font-bold uppercase text-amber-700"><Clock3 className="h-3 w-3" /> Unposted events</p><p className="mt-1 text-xl font-black text-amber-800">{summary.unpostedEvents.toLocaleString('en-IN')}</p></div>
              <div className="rounded-xl bg-indigo-50 p-3"><p className="text-[10px] font-bold uppercase text-indigo-700">Dr / Cr variance</p><p className="mt-1 text-xl font-black text-indigo-900">{currency(Math.abs(summary.debitTotal - summary.creditTotal))}</p></div>
            </CardContent>
          </Card>
        </>
      ) : (
        <Card className="rounded-2xl border-slate-200"><CardContent className="p-8 text-center text-sm text-slate-500">Financial analytics are not available for this account or role.</CardContent></Card>
      )}
    </section>
  );
}
