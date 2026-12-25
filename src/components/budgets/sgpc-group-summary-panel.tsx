'use client';

import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Printer,
  FileSpreadsheet,
  Search,
  TrendingUp,
  TrendingDown,
  Scale,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  formatSummaryInteger,
  type SgpcGridBalanceReport,
  type SgpcGridCategoryId,
  type SgpcGridYearLabels,
  type SgpcGroupSummaryCategory,
} from '@/lib/sgpc-budget-grid-schema';

interface SgpcGroupSummaryPanelProps {
  institutionName: string;
  labels: SgpcGridYearLabels;
  report: SgpcGridBalanceReport;
  groups: SgpcGroupSummaryCategory[];
  onPrint?: () => void;
  onExportExcel?: () => void;
  showActions?: boolean;
}

export function SgpcGroupSummaryPanel({
  institutionName,
  labels,
  report,
  groups,
  onPrint,
  onExportExcel,
  showActions = true,
}: SgpcGroupSummaryPanelProps) {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<'ALL' | SgpcGridCategoryId>('ALL');
  const [collapsedCategories, setCollapsedCategories] = React.useState<Record<string, boolean>>({});

  const toggleCategory = (catId: string) => {
    setCollapsedCategories((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const netFy = report.incomeTotal.fyTotal + report.plTotal.fyTotal - report.expenseTotal.fyTotal;
  const totalSubheads = groups.reduce((acc, g) => acc + g.subheadCount, 0);

  const filteredGroups = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return groups
      .filter((g) => categoryFilter === 'ALL' || g.category.id === categoryFilter)
      .map((g) => ({
        ...g,
        rows: q
          ? g.rows.filter(
              (r) =>
                r.head.displayTitle.toLowerCase().includes(q) ||
                r.head.titlePa.toLowerCase().includes(q) ||
                (r.head.titleEn || '').toLowerCase().includes(q)
            )
          : g.rows,
      }))
      .filter((g) => g.rows.length > 0 || !q);
  }, [groups, categoryFilter, searchQuery]);

  return (
    <div className="space-y-4">
      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            <span>Income (ਆਮਦਨ ਜੋੜ)</span>
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="mt-1 text-2xl font-black tabular-nums text-emerald-950 dark:text-emerald-100">
            ₹{formatSummaryInteger(report.incomeTotal.fyTotal)}
          </div>
          <div className="mt-1 text-[11px] text-emerald-800/80 dark:text-emerald-300/80 font-medium">
            Approved: ₹{formatSummaryInteger(report.incomeTotal.approved)} · Demand: ₹{formatSummaryInteger(report.incomeTotal.demandNext)}
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200 dark:border-sky-900 bg-sky-50/70 dark:bg-sky-950/30 p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-sky-800 dark:text-sky-300">
            <span>SGPC P/L Support</span>
            <Scale className="w-4 h-4" />
          </div>
          <div className="mt-1 text-2xl font-black tabular-nums text-sky-950 dark:text-sky-100">
            ₹{formatSummaryInteger(report.plTotal.fyTotal)}
          </div>
          <div className="mt-1 text-[11px] text-sky-800/80 dark:text-sky-300/80 font-medium">
            Approved: ₹{formatSummaryInteger(report.plTotal.approved)} · Demand: ₹{formatSummaryInteger(report.plTotal.demandNext)}
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-4">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            <span>Expense (ਖਰਚ ਜੋੜ)</span>
            <Wallet className="w-4 h-4" />
          </div>
          <div className="mt-1 text-2xl font-black tabular-nums text-amber-950 dark:text-amber-100">
            ₹{formatSummaryInteger(report.expenseTotal.fyTotal)}
          </div>
          <div className="mt-1 text-[11px] text-amber-800/80 dark:text-amber-300/80 font-medium">
            Approved: ₹{formatSummaryInteger(report.expenseTotal.approved)} · Demand: ₹{formatSummaryInteger(report.expenseTotal.demandNext)}
          </div>
        </div>

        <div
          className={cn(
            'rounded-2xl border p-4',
            netFy >= 0
              ? 'border-indigo-200 dark:border-indigo-900 bg-indigo-50/70 dark:bg-indigo-950/30'
              : 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30'
          )}
        >
          <div
            className={cn(
              'flex items-center justify-between text-[11px] font-bold uppercase tracking-wider',
              netFy >= 0 ? 'text-indigo-800 dark:text-indigo-300' : 'text-rose-800 dark:text-rose-300'
            )}
          >
            <span>{netFy >= 0 ? 'Net Surplus (ਬੱਚਤ)' : 'Net Deficit (ਘਾਟਾ)'}</span>
            {netFy >= 0 ? <CheckCircle2 className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
          </div>
          <div
            className={cn(
              'mt-1 text-2xl font-black tabular-nums',
              netFy >= 0 ? 'text-indigo-950 dark:text-indigo-100' : 'text-rose-950 dark:text-rose-100'
            )}
          >
            ₹{formatSummaryInteger(Math.abs(netFy))}
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            {report.isBalancedAllColumns ? 'Balanced across all 11 columns ✓' : 'Balancing discrepancy detected'}
          </div>
        </div>
      </div>

      {/* Group Summary Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="print:hidden px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Group Summary — Category &amp; Head Rollup
              </h3>
              <Badge variant="outline" className="text-[10px] font-bold">
                {groups.reduce((a, g) => a + g.rows.length, 0)} Heads · {totalSubheads} Subheads
              </Badge>
              {report.isBalancedAllColumns ? (
                <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 text-[10px] gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Balanced
                </Badge>
              ) : (
                <Badge variant="destructive" className="text-[10px] gap-1">
                  <AlertTriangle className="w-3 h-3" /> Check Balance
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              {institutionName} · FY {labels.currentFY} (% Share, Approved Variance &amp; Next-Year Demand Growth)
            </p>
          </div>
          {showActions && (
            <div className="flex flex-wrap items-center gap-2">
              {onPrint && (
                <Button size="sm" variant="outline" onClick={onPrint} className="h-8 text-xs font-bold gap-1.5">
                  <Printer className="w-3.5 h-3.5" /> Print
                </Button>
              )}
              {onExportExcel && (
                <Button
                  size="sm"
                  onClick={onExportExcel}
                  className="h-8 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> Export Excel
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Search & Filter */}
        <div className="print:hidden px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-950/40">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search head / group..."
              className="h-8 pl-8 text-xs bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'INCOME', 'PL', 'EXPENSE'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors',
                  categoryFilter === cat
                    ? 'bg-[#0056a3] text-white'
                    : 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300/70'
                )}
              >
                {cat === 'ALL' ? 'All' : cat === 'INCOME' ? 'ਆਮਦਨ' : cat === 'PL' ? 'P/L' : 'ਖਰਚ'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white">
              <tr>
                <th className="border-b border-slate-200 dark:border-slate-700 px-3 py-2.5 text-left min-w-[260px]">
                  Category / Head Group
                </th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-center">#</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right">{labels.y1}</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right">{labels.y2}</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right">{labels.y3}</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right">Q1+Q2+Q3</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right">Q4</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right font-black">
                  {labels.currentFY} Total
                </th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right">% Share</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right">
                  Approved ({labels.currentFY})
                </th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right">Variance</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right">
                  Demand ({labels.demandFY})
                </th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2.5 text-right">Growth %</th>
              </tr>
            </thead>
            <tbody>
              {filteredGroups.map((group) => {
                const isCollapsed = Boolean(collapsedCategories[group.category.id]);
                const catLabel =
                  group.category.id === 'INCOME'
                    ? 'ਆਮਦਨ (INCOME)'
                    : group.category.id === 'PL'
                    ? 'P/L (SGPC Financial Assistance)'
                    : 'ਖਰਚ (EXPENSE)';
                return (
                  <React.Fragment key={group.category.id}>
                    <tr
                      onClick={() => toggleCategory(group.category.id)}
                      className="bg-sky-100/80 dark:bg-sky-950/50 border-y border-sky-200 dark:border-sky-800 cursor-pointer hover:bg-sky-100 dark:hover:bg-sky-950/70"
                    >
                      <td colSpan={13} className="px-3 py-2 font-black text-slate-900 dark:text-sky-100">
                        <span className="inline-flex items-center gap-1.5">
                          {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          {catLabel}
                          <Badge variant="secondary" className="text-[9px] ml-1">
                            {group.rows.length} Heads · {group.subheadCount} Subheads
                          </Badge>
                        </span>
                      </td>
                    </tr>
                    {!isCollapsed &&
                      group.rows.map((r) => (
                        <tr
                          key={r.head.id}
                          className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-3 py-1.5 text-slate-800 dark:text-slate-200 font-medium">
                            <span className="inline-flex items-center gap-1.5 flex-wrap">
                              <span>{r.head.displayTitle}</span>
                              {r.head.isCustom && (
                                <Badge variant="outline" className="text-[9px] border-violet-300 text-violet-700 bg-violet-50">
                                  Custom
                                </Badge>
                              )}
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-center font-mono text-[10px] text-slate-500">
                            {r.subheadCount}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(r.totals.y1)}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(r.totals.y2)}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(r.totals.y3)}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(r.totals.q123)}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(r.totals.q4)}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums font-bold text-slate-900 dark:text-white">
                            {formatSummaryInteger(r.totals.fyTotal)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono text-[10px] text-slate-600 dark:text-slate-400">
                            {r.sharePercent.toFixed(1)}%
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(r.totals.approved)}</td>
                          <td
                            className={cn(
                              'px-2 py-1.5 text-right font-mono text-[11px] tabular-nums font-semibold',
                              r.varianceApproved < 0 ? 'text-rose-600' : r.varianceApproved > 0 ? 'text-emerald-700' : 'text-slate-400'
                            )}
                          >
                            {formatSummaryInteger(r.varianceApproved)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(r.totals.demandNext)}</td>
                          <td
                            className={cn(
                              'px-2 py-1.5 text-right font-mono text-[10px] tabular-nums',
                              r.growthPercent > 15 ? 'text-amber-700 font-bold' : 'text-slate-600 dark:text-slate-400'
                            )}
                          >
                            {r.totals.fyTotal > 0 ? `${r.growthPercent >= 0 ? '+' : ''}${r.growthPercent.toFixed(1)}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    <tr className="bg-slate-100/90 dark:bg-slate-800/90 font-black border-b-2 border-slate-300 dark:border-slate-700">
                      <td className="px-3 py-2 text-slate-950 dark:text-white">
                        {group.category.totalLabelPa}
                      </td>
                      <td className="px-2 py-2 text-center font-mono text-[10px]">{group.subheadCount}</td>
                      <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(group.totals.y1)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(group.totals.y2)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(group.totals.y3)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(group.totals.q123)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(group.totals.q4)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(group.totals.fyTotal)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[10px]">100.0%</td>
                      <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(group.totals.approved)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">
                        {formatSummaryInteger(group.totals.approved - group.totals.fyTotal)}
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">{formatSummaryInteger(group.totals.demandNext)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[10px]">
                        {group.totals.fyTotal > 0
                          ? `${(((group.totals.demandNext - group.totals.fyTotal) / group.totals.fyTotal) * 100 >= 0 ? '+' : '')}${(((group.totals.demandNext - group.totals.fyTotal) / group.totals.fyTotal) * 100).toFixed(1)}%`
                          : '—'}
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}

              {/* Balancing Footer Block */}
              <tr className="bg-rose-50 dark:bg-rose-950/30 font-bold border-b border-slate-200 dark:border-slate-700">
                <td colSpan={2} className="px-3 py-1.5 text-rose-900 dark:text-rose-200">ਘਾਟਾ (Deficit before P/L)</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficit.y1)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficit.y2)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficit.y3)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficit.q123)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficit.q4)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficit.fyTotal)}</td>
                <td />
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficit.approved)}</td>
                <td />
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficit.demandNext)}</td>
                <td />
              </tr>
              <tr className="bg-amber-50 dark:bg-amber-950/30 font-bold border-b border-slate-200 dark:border-slate-700">
                <td colSpan={2} className="px-3 py-1.5 text-amber-900 dark:text-amber-200">ਸਹਾਇਤਾ ਦੇਣ ਤੋਂ ਬਾਅਦ ਘਾਟਾ (Deficit after P/L)</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficitAfterPL.y1)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficitAfterPL.y2)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficitAfterPL.y3)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficitAfterPL.q123)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficitAfterPL.q4)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficitAfterPL.fyTotal)}</td>
                <td />
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficitAfterPL.approved)}</td>
                <td />
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.deficitAfterPL.demandNext)}</td>
                <td />
              </tr>
              <tr className="bg-emerald-50 dark:bg-emerald-950/30 font-bold border-b border-slate-200 dark:border-slate-700">
                <td colSpan={2} className="px-3 py-1.5 text-emerald-900 dark:text-emerald-200">ਬੱਚਤ (Surplus)</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.surplus.y1)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.surplus.y2)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.surplus.y3)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.surplus.q123)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.surplus.q4)}</td>
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.surplus.fyTotal)}</td>
                <td />
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.surplus.approved)}</td>
                <td />
                <td className="px-2 py-1.5 text-right font-mono text-[11px]">{formatSummaryInteger(report.surplus.demandNext)}</td>
                <td />
              </tr>
              <tr className="bg-slate-900 text-white font-black">
                <td colSpan={2} className="px-3 py-2">ਕੁੱਲ ਜੋੜ (Balanced Grand Total)</td>
                <td className="px-2 py-2 text-right font-mono text-[11px]">{formatSummaryInteger(report.incomeGrandTotal.y1)}</td>
                <td className="px-2 py-2 text-right font-mono text-[11px]">{formatSummaryInteger(report.incomeGrandTotal.y2)}</td>
                <td className="px-2 py-2 text-right font-mono text-[11px]">{formatSummaryInteger(report.incomeGrandTotal.y3)}</td>
                <td className="px-2 py-2 text-right font-mono text-[11px]">{formatSummaryInteger(report.incomeGrandTotal.q123)}</td>
                <td className="px-2 py-2 text-right font-mono text-[11px]">{formatSummaryInteger(report.incomeGrandTotal.q4)}</td>
                <td className="px-2 py-2 text-right font-mono text-[11px]">{formatSummaryInteger(report.incomeGrandTotal.fyTotal)}</td>
                <td />
                <td className="px-2 py-2 text-right font-mono text-[11px]">{formatSummaryInteger(report.incomeGrandTotal.approved)}</td>
                <td />
                <td className="px-2 py-2 text-right font-mono text-[11px]">{formatSummaryInteger(report.incomeGrandTotal.demandNext)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
