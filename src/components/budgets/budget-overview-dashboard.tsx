'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  ShieldCheck,
  TrendingUp,
  Wallet,
  Coins,
  Hourglass,
  ArrowUpRight,
  AlertTriangle,
  Building2,
  Scale,
  CheckCircle2,
  BarChart3,
  Clock,
} from 'lucide-react';
import type { BudgetDocument, BudgetRevisionRequest } from '@/types/budget-builder';
import type { BudgetControlSummary } from '@/lib/budget-analytics';
import { cn } from '@/lib/utils';

interface BudgetOverviewDashboardProps {
  activeBudget: BudgetDocument;
  allBudgets: BudgetDocument[];
  summary: BudgetControlSummary;
  revisionRequests: BudgetRevisionRequest[];
  isCentralRole: boolean;
  onNavigateTab: (tab: string) => void;
  onSelectBudget: (budgetId: string) => void;
}

const fmtINR = (val: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val || 0);

const fmtCompact = (val: number) => {
  const n = Number(val) || 0;
  if (Math.abs(n) >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`;
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
  return fmtINR(n);
};

export function BudgetOverviewDashboard({
  activeBudget,
  allBudgets,
  summary,
  revisionRequests,
  isCentralRole,
  onNavigateTab,
  onSelectBudget,
}: BudgetOverviewDashboardProps) {
  const pendingRevisionsCount = revisionRequests.filter((r) => r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW').length;
  const maxTrendVal = Math.max(
    1,
    ...summary.fiveYearTrend.map((t) => Math.max(t.income, t.expense))
  );

  // Institutional multi-branch comparative summary for Central Auditor / Oversight
  const institutionalComparison = React.useMemo(() => {
    const byInst = new Map<string, BudgetDocument>();
    allBudgets.forEach((b) => {
      if (b.status === 'VOIDED') return;
      const canonicalBranch = String(b.branchId || b.institutionId || b.budgetId || '').trim();
      if (!canonicalBranch) return;
      const key = `${canonicalBranch}__${b.financialYear || 'unknown'}`;
      const prev = byInst.get(key);
      if (!prev || (b.version || 0) >= (prev.version || 0)) {
        byInst.set(key, b);
      }
    });
    return Array.from(byInst.values()).map((b) => {
      const sanctioned = b.heads
        .filter((h) => h.category === 'expense')
        .reduce((s, h) => s + (Number(h.approvedAmount) || 0), 0);
      const actual = b.heads
        .filter((h) => h.category === 'expense')
        .reduce((s, h) => s + ((Number(h.actualQ1 ?? 0) || 0) + (Number(h.actualQ2 ?? 0) || 0) + (Number(h.actualQ3 ?? 0) || 0) + (Number(h.actualQ4 ?? 0) || 0)), 0);
      const available = sanctioned - actual;
      const pct = sanctioned > 0 ? Math.round((actual / sanctioned) * 100) : 0;
      const salaryExp = b.heads
        .filter((h) => h.category === 'expense' && /salary|salaries|ਤਨਖ਼ਾਹ/i.test(`${h.englishName} ${h.punjabiName}`))
        .reduce((s, h) => s + (Number(h.approvedAmount) || 0), 0);
      const salaryRatio = sanctioned > 0 ? Math.round((salaryExp / sanctioned) * 100) : 0;
      return {
        budgetId: b.budgetId,
        institution: b.institutionName || b.budgetHead,
        fy: b.financialYear,
        status: b.status,
        sanctioned,
        actual,
        available,
        pct,
        salaryRatio,
      };
    });
  }, [allBudgets]);

  return (
    <div className="space-y-6">
      {/* 6 EXECUTIVE FINANCIAL CONTROL KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-emerald-500 shadow-xs hover:shadow-md transition-all">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Approved Budget</span>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-black tracking-tight text-slate-900">{fmtCompact(summary.approvedBudget)}</div>
            <p className="text-[11px] font-semibold text-emerald-700">{fmtINR(summary.approvedBudget)}</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-indigo-500 shadow-xs hover:shadow-md transition-all">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Actual Expenditure</span>
              <Wallet className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-black tracking-tight text-slate-900">{fmtCompact(summary.actualExpenditure)}</div>
            <p className="text-[11px] font-semibold text-indigo-700">{fmtINR(summary.actualExpenditure)}</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-amber-500 shadow-xs hover:shadow-md transition-all">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Committed Funds</span>
              <Hourglass className="h-4 w-4 text-amber-600" />
            </div>
            <div className="text-2xl font-black tracking-tight text-slate-900">{fmtCompact(summary.committedFunds)}</div>
            <p className="text-[11px] font-semibold text-amber-700">POs / Bills / Open Adv.</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-teal-500 shadow-xs hover:shadow-md transition-all">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Available Budget</span>
              <CheckCircle2 className="h-4 w-4 text-teal-600" />
            </div>
            <div className={cn('text-2xl font-black tracking-tight', summary.availableBudget < 0 ? 'text-rose-600' : 'text-slate-900')}>
              {fmtCompact(summary.availableBudget)}
            </div>
            <p className="text-[11px] font-semibold text-teal-700">Sanctioned - Actual - Committed</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-blue-500 shadow-xs hover:shadow-md transition-all">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">Income Realised</span>
              <TrendingUp className="h-4 w-4 text-blue-600" />
            </div>
            <div className="text-2xl font-black tracking-tight text-slate-900">{fmtCompact(summary.incomeRealised)}</div>
            <p className="text-[11px] font-semibold text-blue-700">Fees, Donations &amp; Receipts</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-purple-500 shadow-xs hover:shadow-md transition-all">
          <CardContent className="p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">SGPC Ledger Assistance</span>
              <Coins className="h-4 w-4 text-purple-600" />
            </div>
            <div className="text-2xl font-black tracking-tight text-slate-900">{fmtCompact(summary.financialAssistance)}</div>
            <p className="text-[11px] font-semibold text-purple-700">Grant Ratio: {summary.grantDependencyRatioPct}%</p>
          </CardContent>
        </Card>
      </div>

      {/* ROW 2: CATEGORY UTILISATION + PENDING ACTIONS & OVERRUN ALERTS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 rounded-3xl border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
            <div>
              <CardTitle className="text-base font-black flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-indigo-600" />
                Budget Utilisation by Category
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time actual expenditure + open commitments compared against sanctioned head groups
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => onNavigateTab('utilisation')} className="text-xs font-bold rounded-xl gap-1">
              Inspect Heads <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            {summary.categories.map((cat) => (
              <div key={cat.key} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-extrabold text-slate-900">{cat.label}</span>{' '}
                    <span className="text-[11px] text-slate-500">({cat.punjabiLabel})</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    <span className="text-slate-500">Actual: <b className="text-slate-900">{fmtINR(cat.actual)}</b></span>
                    <span className="text-slate-500">Cap: <b className="text-slate-900">{fmtINR(cat.sanctioned)}</b></span>
                    <Badge
                      className={cn(
                        'text-[10px] font-black',
                        cat.utilizationPct > 100
                          ? 'bg-rose-600 text-white'
                          : cat.utilizationPct >= 80
                            ? 'bg-amber-500 text-white'
                            : 'bg-emerald-600 text-white'
                      )}
                    >
                      {cat.utilizationPct}%
                    </Badge>
                  </div>
                </div>
                <Progress
                  value={Math.min(100, cat.utilizationPct)}
                  className={cn(
                    'h-2.5 bg-slate-100',
                    cat.utilizationPct > 100
                      ? '[&>div]:bg-rose-600'
                      : cat.utilizationPct >= 80
                        ? '[&>div]:bg-amber-500'
                        : '[&>div]:bg-indigo-600'
                  )}
                />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Pending Governance Actions & Alerts */}
        <Card className="rounded-3xl border-slate-200 shadow-sm">
          <CardHeader className="border-b pb-4">
            <CardTitle className="text-base font-black flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-600" />
              Pending Actions &amp; Threshold Alerts
            </CardTitle>
            <CardDescription className="text-xs">Controls requiring verification or sanction</CardDescription>
          </CardHeader>
          <CardContent className="p-5 space-y-3 text-xs">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between">
              <div>
                <p className="font-bold text-slate-800">Working Budget Status</p>
                <p className="text-[11px] text-slate-500">{activeBudget.budgetName} (v{activeBudget.version})</p>
              </div>
              <Badge variant="outline" className="font-black text-[10px]">{activeBudget.status}</Badge>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between">
              <div>
                <p className="font-bold text-slate-800">Supplementary / Reappropriation</p>
                <p className="text-[11px] text-slate-500">{pendingRevisionsCount} request(s) awaiting review</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => onNavigateTab('revisions')} className="h-7 text-[11px] font-bold">
                Review
              </Button>
            </div>

            {summary.overrunAlerts.length === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-emerald-800 font-semibold flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>All expenditure heads within 80% utilisation threshold.</span>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-[10px] font-black uppercase text-rose-700 flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5" /> Top Overrun / Warning Heads ({summary.overrunAlerts.length})
                </p>
                {summary.overrunAlerts.slice(0, 4).map((alert) => (
                  <div key={alert.headId} className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-bold text-rose-950 truncate">{alert.headCode} · {alert.name}</span>
                    <Badge className={alert.severity === 'overrun' ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'}>
                      {alert.utilizationPct}%
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ROW 3: DETERMINISTIC FINANCIAL INTELLIGENCE & 5-YEAR YoY ANALYSIS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 rounded-3xl border-slate-200 shadow-sm">
          <CardHeader className="border-b pb-4">
            <CardTitle className="text-base font-black flex items-center gap-2">
              <Scale className="h-4 w-4 text-emerald-600" />
              5-Year Comparative Income vs Expenditure Analysis
            </CardTitle>
            <CardDescription className="text-xs">
              Deterministic multi-year trend built from historical Tally/audit columns, current execution, and Next FY demand
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5 space-y-3">
            {summary.fiveYearTrend.map((pt) => {
              const incW = Math.round((pt.income / maxTrendVal) * 100);
              const expW = Math.round((pt.expense / maxTrendVal) * 100);
              return (
                <div key={pt.year} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between font-bold">
                    <span className="font-mono text-slate-700">{pt.year}</span>
                    <span className="font-mono text-[11px] text-slate-600">
                      Inflow: <b className="text-emerald-700">{fmtCompact(pt.income)}</b> · Expense: <b className="text-rose-700">{fmtCompact(pt.expense)}</b>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${incW}%` }} />
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-rose-500 rounded-full" style={{ width: `${expW}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-slate-200 shadow-sm">
          <CardHeader className="border-b pb-4">
            <CardTitle className="text-base font-black">Deterministic Financial Ratios</CardTitle>
            <CardDescription className="text-xs">Rule-based institutional solvency &amp; forecasting metrics</CardDescription>
          </CardHeader>
          <CardContent className="p-5 space-y-3 text-xs">
            <div className="rounded-2xl border bg-slate-50 p-3 flex items-center justify-between">
              <span className="font-bold text-slate-700">Year-End Spend Forecast</span>
              <span className="font-mono font-black text-slate-900">{fmtCompact(summary.projectedYearEndSpend)}</span>
            </div>
            <div className="rounded-2xl border bg-slate-50 p-3 flex items-center justify-between">
              <span className="font-bold text-slate-700">Projected Closing Variance</span>
              <span className={cn('font-mono font-black', summary.projectedVariance < 0 ? 'text-rose-600' : 'text-emerald-700')}>
                {summary.projectedVariance >= 0 ? `+${fmtCompact(summary.projectedVariance)}` : fmtCompact(summary.projectedVariance)}
              </span>
            </div>
            <div className="rounded-2xl border bg-slate-50 p-3 flex items-center justify-between">
              <span className="font-bold text-slate-700">Salary Burden Ratio</span>
              <Badge variant="outline" className="font-mono font-black">{summary.salaryBurdenRatioPct}% of Income</Badge>
            </div>
            <div className="rounded-2xl border bg-slate-50 p-3 flex items-center justify-between">
              <span className="font-bold text-slate-700">Management / Society Grant Dependency</span>
              <Badge variant="outline" className="font-mono font-black">{summary.grantDependencyRatioPct}%</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* CENTRAL AUDITOR COMPARATIVE INSTITUTIONAL DASHBOARD */}
      {isCentralRole && institutionalComparison.length > 0 && (
        <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="bg-slate-900 text-white py-4 px-6 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                <Building2 className="h-4 w-4 text-amber-400" />
                Central Auditor Multi-Institution Comparative Budget Matrix
              </CardTitle>
              <CardDescription className="text-xs text-slate-300 mt-0.5">
                Compare sanctioned outlay, actual burn %, available headroom, and salary burden across institutions
              </CardDescription>
            </div>
            <Badge className="bg-amber-500/20 text-amber-200 border-amber-400/30 text-[10px] font-black">
              {institutionalComparison.length} Unit(s)
            </Badge>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table className="text-xs">
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="font-black">Institution</TableHead>
                  <TableHead>FY</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Sanctioned</TableHead>
                  <TableHead className="text-right">Actuals</TableHead>
                  <TableHead className="text-right">Utilisation %</TableHead>
                  <TableHead className="text-right">Salary Ratio</TableHead>
                  <TableHead className="text-right">Available</TableHead>
                  <TableHead className="text-right">Open</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {institutionalComparison.map((row) => (
                  <TableRow key={row.budgetId} className={row.budgetId === activeBudget.budgetId ? 'bg-indigo-50/40' : ''}>
                    <TableCell className="font-bold text-slate-900">{row.institution}</TableCell>
                    <TableCell className="font-mono">{row.fy}</TableCell>
                    <TableCell><Badge variant="outline" className="text-[10px] font-bold">{row.status}</Badge></TableCell>
                    <TableCell className="text-right font-mono">{fmtCompact(row.sanctioned)}</TableCell>
                    <TableCell className="text-right font-mono">{fmtCompact(row.actual)}</TableCell>
                    <TableCell className="text-right font-mono font-bold">{row.pct}%</TableCell>
                    <TableCell className="text-right font-mono">{row.salaryRatio}%</TableCell>
                    <TableCell className={cn('text-right font-mono font-bold', row.available < 0 ? 'text-rose-600' : 'text-emerald-700')}>
                      {fmtCompact(row.available)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" className="h-7 text-xs font-bold text-indigo-600" onClick={() => onSelectBudget(row.budgetId)}>
                        Inspect
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
