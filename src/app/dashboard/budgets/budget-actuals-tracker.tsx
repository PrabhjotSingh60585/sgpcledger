'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  PieChart,
  Calendar,
  Search,
  ArrowUpRight,
  ShieldAlert,
  Download,
  Filter
} from 'lucide-react';
import { BudgetDocument, BudgetHeadRow, BudgetCategory } from '@/types/budget-builder';

interface BudgetActualsTrackerProps {
  budget: BudgetDocument;
}

export function BudgetActualsTracker({ budget }: BudgetActualsTrackerProps) {
  const [activeCategory, setActiveCategory] = React.useState<'all' | 'income' | 'pl_support' | 'expense'>('all');
  const [searchFilter, setSearchFilter] = React.useState('');

  const calculateActualsRow = (h: BudgetHeadRow) => {
    const approved = Number(h.approvedAmount) || Number(h.proposedAmount) || 0;
    const opening = Number(h.actualOpening) || Number(h.openingAmount) || 0;
    const q1 = Number(h.actualQ1) || 0;
    const q2 = Number(h.actualQ2) || 0;
    const q3 = Number(h.actualQ3) || 0;
    const q4 = Number(h.actualQ4) || 0;

    const currentActual = opening + q1 + q2 + q3 + q4;
    const remaining = approved - currentActual;
    const variance = approved - currentActual;
    const utilisationPct = approved > 0 ? (currentActual / approved) * 100 : 0;

    const isOverrun = approved > 0 && currentActual > approved;
    const isWarning = approved > 0 && utilisationPct >= 80 && utilisationPct <= 100;

    return {
      ...h,
      approved,
      opening,
      q1,
      q2,
      q3,
      q4,
      currentActual,
      remaining,
      variance,
      utilisationPct: Math.round(utilisationPct * 100) / 100,
      isOverrun,
      isWarning
    };
  };

  const processedRows = React.useMemo(() => {
    return budget.heads.map(calculateActualsRow);
  }, [budget.heads]);

  const incomeRows = processedRows.filter(r => r.category === 'income').sort((a, b) => a.sortOrder - b.sortOrder);
  const plRows = processedRows.filter(r => r.category === 'pl_support').sort((a, b) => a.sortOrder - b.sortOrder);
  const expenseRows = processedRows.filter(r => r.category === 'expense').sort((a, b) => a.sortOrder - b.sortOrder);

  // Aggregations
  const aggregateCategory = (rows: ReturnType<typeof calculateActualsRow>[]) => {
    let approved = 0, opening = 0, q1 = 0, q2 = 0, q3 = 0, q4 = 0, actual = 0, remaining = 0;
    rows.forEach(r => {
      approved += r.approved;
      opening += r.opening;
      q1 += r.q1;
      q2 += r.q2;
      q3 += r.q3;
      q4 += r.q4;
      actual += r.currentActual;
      remaining += r.remaining;
    });
    const utilisation = approved > 0 ? (actual / approved) * 100 : 0;
    return { approved, opening, q1, q2, q3, q4, actual, remaining, utilisation: Math.round(utilisation * 100) / 100 };
  };

  const incomeSummary = aggregateCategory(incomeRows);
  const plSummary = aggregateCategory(plRows);
  const expenseSummary = aggregateCategory(expenseRows);

  const totalAvailableFunds = incomeSummary.actual + plSummary.actual;
  const netActualSurplusDeficit = totalAvailableFunds - expenseSummary.actual;

  const overrunCount = expenseRows.filter(r => r.isOverrun).length;
  const warningCount = expenseRows.filter(r => r.isWarning).length;

  const filterRows = (rows: ReturnType<typeof calculateActualsRow>[]) => {
    if (!searchFilter.trim()) return rows;
    const q = searchFilter.toLowerCase();
    return rows.filter(
      r =>
        r.punjabiName.toLowerCase().includes(q) ||
        r.englishName.toLowerCase().includes(q) ||
        r.headCode.toLowerCase().includes(q)
    );
  };

  const renderActualsTable = (
    title: string,
    punjabiTitle: string,
    rows: ReturnType<typeof calculateActualsRow>[],
    category: BudgetCategory,
    summary: ReturnType<typeof aggregateCategory>,
    badgeColor: string
  ) => {
    const displayed = filterRows(rows);

    return (
      <div className="space-y-2 mb-8">
        <div className="flex items-center justify-between bg-slate-100/90 dark:bg-slate-800/90 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <Badge className={`${badgeColor} font-semibold text-xs`}>{category.toUpperCase()}</Badge>
            <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span>{punjabiTitle}</span>
              <span className="text-xs font-normal text-muted-foreground">({title})</span>
            </h3>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div>
              <span className="text-muted-foreground">Budget: </span>
              <span className="font-mono font-bold">₹{summary.approved.toLocaleString('en-IN')}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Actual: </span>
              <span className="font-mono font-bold text-brand-700 dark:text-brand-300">₹{summary.actual.toLocaleString('en-IN')}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Utilisation: </span>
              <span className="font-mono font-black">{summary.utilisation}%</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-x-auto shadow-sm">
          <Table className="text-xs min-w-max border-separate border-spacing-0">
            <TableHeader className="bg-slate-50 dark:bg-slate-900">
              <TableRow className="divide-x divide-slate-200 dark:divide-slate-800">
                <TableHead className="w-12 text-center font-bold">S.No</TableHead>
                <TableHead className="w-[150px] min-w-[150px] max-w-[150px] font-bold">
                  <span className="truncate">Head (ਖਾਤਾ)</span>
                </TableHead>
                <TableHead className="w-[150px] min-w-[150px] whitespace-nowrap text-right font-bold text-sky-800 dark:text-sky-300 bg-sky-50/40">Approved Budget</TableHead>
                <TableHead className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-medium text-muted-foreground">Opening Actual</TableHead>
                <TableHead className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-medium">Q1 Actual</TableHead>
                <TableHead className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-medium">Q2 Actual</TableHead>
                <TableHead className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-medium">Q3 Actual</TableHead>
                <TableHead className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-medium">Q4 Actual</TableHead>
                <TableHead className="w-[155px] min-w-[155px] whitespace-nowrap text-right font-black text-indigo-900 dark:text-indigo-300 bg-indigo-50/50">
                  Current Actual
                </TableHead>
                <TableHead className="w-[155px] min-w-[155px] whitespace-nowrap text-right font-bold text-emerald-800 dark:text-emerald-300">
                  Remaining Budget
                </TableHead>
                <TableHead className="w-[140px] min-w-[140px] whitespace-nowrap text-right font-bold">Variance</TableHead>
                <TableHead className="w-[130px] min-w-[130px] whitespace-nowrap text-center font-bold">Utilisation %</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
              {displayed.map(r => {
                const progressColor = r.isOverrun ? 'bg-rose-600' : r.isWarning ? 'bg-amber-500' : 'bg-emerald-600';

                return (
                  <TableRow key={r.headId} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/60 divide-x divide-slate-100 dark:divide-slate-800">
                    <TableCell className="text-center font-mono text-muted-foreground">{r.sortOrder}</TableCell>
                    <TableCell className="w-[150px] min-w-[150px] max-w-[150px] font-medium p-1.5">
                      <div className="flex flex-col min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate text-xs" title={r.punjabiName}>{r.punjabiName}</span>
                        <span className="text-[10px] text-muted-foreground truncate" title={r.englishName}>{r.englishName}</span>
                      </div>
                    </TableCell>

                    <TableCell className="w-[150px] min-w-[150px] whitespace-nowrap text-right font-mono font-bold text-sky-900 dark:text-sky-300 bg-sky-50/20 px-2 py-1">
                      ₹{r.approved ? r.approved.toLocaleString('en-IN') : '-'}
                    </TableCell>
                    <TableCell className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-mono text-muted-foreground px-2 py-1">
                      {r.opening ? r.opening.toLocaleString('en-IN') : '-'}
                    </TableCell>
                    <TableCell className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-mono px-2 py-1">
                      {r.q1 ? r.q1.toLocaleString('en-IN') : '-'}
                    </TableCell>
                    <TableCell className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-mono px-2 py-1">
                      {r.q2 ? r.q2.toLocaleString('en-IN') : '-'}
                    </TableCell>
                    <TableCell className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-mono px-2 py-1">
                      {r.q3 ? r.q3.toLocaleString('en-IN') : '-'}
                    </TableCell>
                    <TableCell className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-mono px-2 py-1">
                      {r.q4 ? r.q4.toLocaleString('en-IN') : '-'}
                    </TableCell>

                    <TableCell className="w-[155px] min-w-[155px] whitespace-nowrap text-right font-mono font-black text-indigo-900 dark:text-indigo-300 bg-indigo-50/30 px-2 py-1">
                      ₹{r.currentActual.toLocaleString('en-IN')}
                    </TableCell>

                    <TableCell className={`w-[155px] min-w-[155px] whitespace-nowrap text-right font-mono font-bold px-2 py-1 ${r.remaining >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {r.remaining >= 0 ? `₹${r.remaining.toLocaleString('en-IN')}` : `-₹${Math.abs(r.remaining).toLocaleString('en-IN')}`}
                    </TableCell>

                    <TableCell className={`w-[140px] min-w-[140px] whitespace-nowrap text-right font-mono font-semibold px-2 py-1 ${r.variance >= 0 ? 'text-slate-700 dark:text-slate-300' : 'text-rose-600'}`}>
                      ₹{r.variance.toLocaleString('en-IN')}
                    </TableCell>

                    <TableCell className="w-[130px] min-w-[130px] whitespace-nowrap text-center px-3 py-1">
                      <div className="flex flex-col items-center gap-1">
                        <div className="flex items-center justify-between w-full text-[10px] font-mono">
                          <span className={r.isOverrun ? 'text-rose-600 font-bold' : r.isWarning ? 'text-amber-600 font-bold' : 'text-slate-600'}>
                            {r.utilisationPct}%
                          </span>
                          <span className="text-muted-foreground">
                            {r.isOverrun ? 'OVERRUN' : r.isWarning ? 'WARNING' : 'HEALTHY'}
                          </span>
                        </div>
                        <Progress value={Math.min(100, r.utilisationPct)} className={`h-1.5 ${progressColor}`} />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}

              {/* Subtotal Summary Row */}
              <TableRow className="bg-slate-100/90 dark:bg-slate-900/90 font-bold border-t-2 border-slate-300 dark:border-slate-700 divide-x divide-slate-200 dark:divide-slate-800">
                <TableCell></TableCell>
                <TableCell className="w-[150px] min-w-[150px] max-w-[150px] font-black text-slate-900 dark:text-slate-100 px-2 truncate" title={category === 'income' ? 'ਕੁੱਲ ਆਮਦਨ ਜੋੜ' : category === 'pl_support' ? 'ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ' : 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ'}>
                  {category === 'income' ? 'ਕੁੱਲ ਆਮਦਨ ਜੋੜ' : category === 'pl_support' ? 'ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ' : 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ'}
                </TableCell>
                <TableCell className="w-[150px] min-w-[150px] whitespace-nowrap text-right font-mono font-black text-sky-900 dark:text-sky-300 bg-sky-100/40 px-2 py-1">
                  ₹{summary.approved.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-mono font-semibold px-2 py-1">{summary.opening ? summary.opening.toLocaleString('en-IN') : '-'}</TableCell>
                <TableCell className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-mono font-semibold px-2 py-1">{summary.q1 ? summary.q1.toLocaleString('en-IN') : '-'}</TableCell>
                <TableCell className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-mono font-semibold px-2 py-1">{summary.q2 ? summary.q2.toLocaleString('en-IN') : '-'}</TableCell>
                <TableCell className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-mono font-semibold px-2 py-1">{summary.q3 ? summary.q3.toLocaleString('en-IN') : '-'}</TableCell>
                <TableCell className="w-[135px] min-w-[135px] whitespace-nowrap text-right font-mono font-semibold px-2 py-1">{summary.q4 ? summary.q4.toLocaleString('en-IN') : '-'}</TableCell>
                <TableCell className="w-[155px] min-w-[155px] whitespace-nowrap text-right font-mono font-black text-indigo-900 dark:text-indigo-300 bg-indigo-100/40 px-2 py-1">
                  ₹{summary.actual.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className={`w-[155px] min-w-[155px] whitespace-nowrap text-right font-mono font-black px-2 py-1 ${summary.remaining >= 0 ? 'text-emerald-800 dark:text-emerald-300' : 'text-rose-600'}`}>
                  ₹{summary.remaining.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="w-[140px] min-w-[140px] whitespace-nowrap text-right font-mono font-bold px-2 py-1">
                  ₹{(summary.approved - summary.actual).toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="w-[130px] min-w-[130px] whitespace-nowrap text-center font-mono font-black text-brand-900 dark:text-brand-200 px-2 py-1">
                  {summary.utilisation}%
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* 4 Financial Gauge Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="border-sky-100 dark:border-sky-900/40 bg-gradient-to-br from-sky-50/50 to-white dark:from-sky-950/20 dark:to-slate-900">
          <CardHeader className="pb-1 pt-3">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Total Approved Budget
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 pb-3">
            <div className="text-2xl font-bold font-mono text-sky-700 dark:text-sky-300">
              ₹{expenseSummary.approved.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Sanctioned fiscal allocation cap</p>
          </CardContent>
        </Card>

        <Card className="border-indigo-100 dark:border-indigo-900/40 bg-gradient-to-br from-indigo-50/50 to-white dark:from-indigo-950/20 dark:to-slate-900">
          <CardHeader className="pb-1 pt-3">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Total Incurred Actuals
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 pb-3">
            <div className="text-2xl font-bold font-mono text-indigo-700 dark:text-indigo-300">
              ₹{expenseSummary.actual.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Utilisation: <strong className="text-slate-900 dark:text-slate-100">{expenseSummary.utilisation}%</strong>
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-100 dark:border-emerald-900/40 bg-gradient-to-br from-emerald-50/50 to-white dark:from-emerald-950/20 dark:to-slate-900">
          <CardHeader className="pb-1 pt-3">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Treasury Balance Remaining
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 pb-3">
            <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-300">
              ₹{expenseSummary.remaining.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Unutilized balance remaining</p>
          </CardContent>
        </Card>

        <Card className={`border-slate-200 dark:border-slate-800 bg-gradient-to-br ${netActualSurplusDeficit >= 0 ? 'from-emerald-50/50 to-white' : 'from-rose-50/50 to-white'} dark:from-slate-900 dark:to-slate-950`}>
          <CardHeader className="pb-1 pt-3">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Net Actual Financial Position
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 pb-3">
            <div className={`text-2xl font-bold font-mono ${netActualSurplusDeficit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
              {netActualSurplusDeficit >= 0 ? `+ ₹${netActualSurplusDeficit.toLocaleString('en-IN')}` : `- ₹${Math.abs(netActualSurplusDeficit).toLocaleString('en-IN')}`}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Available Funds: ₹{totalAvailableFunds.toLocaleString('en-IN')}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Threshold Alert Banner */}
      {(overrunCount > 0 || warningCount > 0) && (
        <div className="flex items-center justify-between p-3.5 rounded-xl border border-amber-200 bg-amber-50/90 dark:bg-amber-950/30 dark:border-amber-900 text-amber-900 dark:text-amber-200 text-xs">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <strong>Budget Variance Alert: </strong>
              <span>
                {overrunCount > 0 && `${overrunCount} head(s) in OVERRUN (>100% spent). `}
                {warningCount > 0 && `${warningCount} head(s) approaching limit (>80% spent). `}
                All future payment vouchers require approval under Institutional Audit rules.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant={activeCategory === 'all' ? 'default' : 'outline'}
            className="text-xs h-8"
            onClick={() => setActiveCategory('all')}
          >
            All Sections
          </Button>
          <Button
            size="sm"
            variant={activeCategory === 'income' ? 'default' : 'outline'}
            className="text-xs h-8"
            onClick={() => setActiveCategory('income')}
          >
            Income ({incomeRows.length})
          </Button>
          <Button
            size="sm"
            variant={activeCategory === 'pl_support' ? 'default' : 'outline'}
            className="text-xs h-8"
            onClick={() => setActiveCategory('pl_support')}
          >
            P/L Support ({plRows.length})
          </Button>
          <Button
            size="sm"
            variant={activeCategory === 'expense' ? 'default' : 'outline'}
            className="text-xs h-8"
            onClick={() => setActiveCategory('expense')}
          >
            Expense ({expenseRows.length})
          </Button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search account head or code..."
            value={searchFilter}
            onChange={e => setSearchFilter(e.target.value)}
            className="pl-8 h-8 text-xs"
          />
        </div>
      </div>

      {/* Render tables */}
      {(activeCategory === 'all' || activeCategory === 'income') &&
        renderActualsTable('Revenue Income Heads', 'ਆਮਦਨ ਸੈਕਸ਼ਨ (Actuals)', incomeRows, 'income', incomeSummary, 'bg-indigo-100 text-indigo-800')}

      {(activeCategory === 'all' || activeCategory === 'pl_support') &&
        renderActualsTable('P/L & Central Grants', 'ਵਿੱਤੀ ਸਹਾਇਤਾ (Actuals)', plRows, 'pl_support', plSummary, 'bg-amber-100 text-amber-800')}

      {(activeCategory === 'all' || activeCategory === 'expense') &&
        renderActualsTable('Operating Expenditure', 'ਖਰਚੇ ਸੈਕਸ਼ਨ (Actuals)', expenseRows, 'expense', expenseSummary, 'bg-rose-100 text-rose-800')}
    </div>
  );
}
