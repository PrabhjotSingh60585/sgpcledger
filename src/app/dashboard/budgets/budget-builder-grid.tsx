'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import {
  Sparkles,
  Calculator,
  Save,
  Download,
  Upload,
  RefreshCw,
  Sliders,
  Eye,
  Plus,
  Trash2,
  CheckCircle2,
  Layers,
  ArrowRight,
  TrendingUp,
  AlertCircle
} from 'lucide-react';
import { BudgetDocument, BudgetHeadRow, BudgetCategory } from '@/types/budget-builder';

interface BudgetBuilderGridProps {
  budget: BudgetDocument;
  onUpdateBudget: (updated: BudgetDocument) => void;
  onSave: () => void;
  isSaving?: boolean;
}

export function BudgetBuilderGrid({
  budget,
  onUpdateBudget,
  onSave,
  isSaving = false
}: BudgetBuilderGridProps) {
  const isReadOnly = budget.status === 'APPROVED' || budget.status === 'ACTIVE' || budget.status === 'CLOSED';
  const historicalHeaders = budget.historicalYearHeaders && budget.historicalYearHeaders.length === 3
    ? budget.historicalYearHeaders
    : ['2022-23', '2023-24', '2024-25'];

  const [activeCategory, setActiveCategory] = React.useState<'all' | 'income' | 'pl_support' | 'expense'>('all');
  const [searchFilter, setSearchFilter] = React.useState('');
  const [openingHeadToEdit, setOpeningHeadToEdit] = React.useState<BudgetHeadRow | null>(null);

  // Group heads
  const incomeHeads = React.useMemo(() => {
    return budget.heads.filter(h => h.category === 'income').sort((a, b) => a.sortOrder - b.sortOrder);
  }, [budget.heads]);

  const plHeads = React.useMemo(() => {
    return budget.heads.filter(h => h.category === 'pl_support').sort((a, b) => a.sortOrder - b.sortOrder);
  }, [budget.heads]);

  const expenseHeads = React.useMemo(() => {
    return budget.heads.filter(h => h.category === 'expense').sort((a, b) => a.sortOrder - b.sortOrder);
  }, [budget.heads]);

  // Handle cell modification
  const handleCellChange = (
    headId: string,
    field: keyof BudgetHeadRow | 'historicalY1' | 'historicalY2' | 'historicalY3',
    value: any
  ) => {
    if (isReadOnly) return;

    const updatedHeads = budget.heads.map(h => {
      if (h.headId !== headId) return h;

      const numVal = Math.max(0, Number(value) || 0);

      if (field === 'historicalY1') {
        return {
          ...h,
          historicalYears: { ...h.historicalYears, [historicalHeaders[0]]: numVal }
        };
      }
      if (field === 'historicalY2') {
        return {
          ...h,
          historicalYears: { ...h.historicalYears, [historicalHeaders[1]]: numVal }
        };
      }
      if (field === 'historicalY3') {
        return {
          ...h,
          historicalYears: { ...h.historicalYears, [historicalHeaders[2]]: numVal }
        };
      }

      const updatedRow = { ...h, [field]: numVal };

      // Auto update proposed amount if user edited quarters and proposed was 0
      const totalQ = (Number(updatedRow.q1) || 0) + (Number(updatedRow.q2) || 0) + (Number(updatedRow.q3) || 0) + (Number(updatedRow.q4) || 0);
      if ((field === 'q1' || field === 'q2' || field === 'q3' || field === 'q4') && (!updatedRow.proposedAmount || updatedRow.proposedAmount === 0)) {
        updatedRow.proposedAmount = totalQ;
      }

      return updatedRow;
    });

    onUpdateBudget({
      ...budget,
      heads: updatedHeads
    });
  };

  // Quick Distribute FY Target to Q1-Q4 (25% each)
  const handleDistributeEqually = (headId: string) => {
    if (isReadOnly) return;
    const targetHead = budget.heads.find(h => h.headId === headId);
    if (!targetHead) return;

    const baseAmount = targetHead.proposedAmount || targetHead.approvedAmount || 100000;
    const perQuarter = Math.round(baseAmount / 4);
    const remainder = baseAmount - (perQuarter * 3);

    const updatedHeads = budget.heads.map(h => {
      if (h.headId !== headId) return h;
      return {
        ...h,
        q1: perQuarter,
        q2: perQuarter,
        q3: perQuarter,
        q4: remainder
      };
    });

    onUpdateBudget({ ...budget, heads: updatedHeads });
  };

  // Summary calculations
  const calculateTotals = (heads: BudgetHeadRow[]) => {
    let y1 = 0, y2 = 0, y3 = 0, q1 = 0, q2 = 0, q3 = 0, q4 = 0, proposed = 0, approved = 0, demand = 0, opening = 0;
    heads.forEach(h => {
      y1 += h.historicalYears[historicalHeaders[0]] || 0;
      y2 += h.historicalYears[historicalHeaders[1]] || 0;
      y3 += h.historicalYears[historicalHeaders[2]] || 0;
      opening += Number(h.openingAmount) || 0;
      q1 += Number(h.q1) || 0;
      q2 += Number(h.q2) || 0;
      q3 += Number(h.q3) || 0;
      q4 += Number(h.q4) || 0;
      proposed += Number(h.proposedAmount) || 0;
      approved += Number(h.approvedAmount) || 0;
      demand += Number(h.demandNextYear) || 0;
    });

    const q1q2q3 = q1 + q2 + q3;
    const fyTotal = q1q2q3 + q4;
    return { y1, y2, y3, opening, q1, q2, q3, q1q2q3, q4, fyTotal, proposed, approved, demand };
  };

  const incomeTotals = React.useMemo(() => calculateTotals(incomeHeads), [incomeHeads, historicalHeaders]);
  const plTotals = React.useMemo(() => calculateTotals(plHeads), [plHeads, historicalHeaders]);
  const expenseTotals = React.useMemo(() => calculateTotals(expenseHeads), [expenseHeads, historicalHeaders]);

  const totalAvailableFunds = incomeTotals.fyTotal + plTotals.fyTotal;
  const netSurplusDeficit = totalAvailableFunds - expenseTotals.fyTotal;

  // Filter rows by search
  const filterRows = (heads: BudgetHeadRow[]) => {
    if (!searchFilter.trim()) return heads;
    const query = searchFilter.toLowerCase();
    return heads.filter(
      h =>
        h.punjabiName.toLowerCase().includes(query) ||
        h.englishName.toLowerCase().includes(query) ||
        h.headCode.toLowerCase().includes(query)
    );
  };

  const renderSectionTable = (
    title: string,
    punjabiTitle: string,
    heads: BudgetHeadRow[],
    category: BudgetCategory,
    badgeColor: string,
    totals: ReturnType<typeof calculateTotals>
  ) => {
    const displayedHeads = filterRows(heads);

    return (
      <div className="space-y-2 mb-8">
        <div className="flex items-center justify-between bg-slate-100/80 dark:bg-slate-800/80 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <Badge className={`${badgeColor} font-semibold text-xs`}>{category.toUpperCase()}</Badge>
            <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span>{punjabiTitle}</span>
              <span className="text-xs font-normal text-muted-foreground">({title})</span>
            </h3>
            <Badge variant="outline" className="text-[10px] ml-2">
              {displayedHeads.length} Heads
            </Badge>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-muted-foreground">FY Outlay:</span>
            <span className="font-mono font-bold text-brand-900 dark:text-brand-200">
              ₹{totals.fyTotal.toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-x-auto shadow-sm">
          <Table className="text-xs">
            <TableHeader className="bg-slate-50 dark:bg-slate-900">
              <TableRow className="divide-x divide-slate-200 dark:divide-slate-800">
                <TableHead className="w-12 text-center font-bold">S.No</TableHead>
                <TableHead className="min-w-[200px] font-bold">Budget Head (ਨਾਮ ਖਾਤਾ)</TableHead>
                <TableHead className="w-24 text-right font-medium text-muted-foreground">{historicalHeaders[0]}</TableHead>
                <TableHead className="w-24 text-right font-medium text-muted-foreground">{historicalHeaders[1]}</TableHead>
                <TableHead className="w-24 text-right font-medium text-muted-foreground">{historicalHeaders[2]}</TableHead>
                <TableHead className="w-24 text-right font-bold text-blue-700 dark:text-blue-400 bg-blue-50/40 dark:bg-blue-950/20">Opening Data</TableHead>
                <TableHead className="w-24 text-right font-bold text-indigo-700 dark:text-indigo-400">Q1 (Apr–Jun)</TableHead>
                <TableHead className="w-24 text-right font-bold text-indigo-700 dark:text-indigo-400">Q2 (Jul–Sep)</TableHead>
                <TableHead className="w-24 text-right font-bold text-indigo-700 dark:text-indigo-400">Q3 (Oct–Dec)</TableHead>
                <TableHead className="w-28 text-right font-black text-purple-700 dark:text-purple-400 bg-purple-50/50 dark:bg-purple-950/30">
                  Q1+Q2+Q3 (Auto)
                </TableHead>
                <TableHead className="w-24 text-right font-bold text-indigo-700 dark:text-indigo-400">Q4 (Jan–Mar)</TableHead>
                <TableHead className="w-32 text-right font-black text-emerald-800 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/40">
                  FY Total (Auto)
                </TableHead>
                <TableHead className="w-28 text-right font-bold text-amber-700 dark:text-amber-400">Proposed Budget</TableHead>
                <TableHead className="w-28 text-right font-bold text-sky-700 dark:text-sky-400 bg-sky-50/40 dark:bg-sky-950/20">Approved Budget</TableHead>
                <TableHead className="w-24 text-right font-medium text-muted-foreground">Demand</TableHead>
                {!isReadOnly && <TableHead className="w-16 text-center">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
              {displayedHeads.map(h => {
                const y1 = h.historicalYears[historicalHeaders[0]] || 0;
                const y2 = h.historicalYears[historicalHeaders[1]] || 0;
                const y3 = h.historicalYears[historicalHeaders[2]] || 0;
                const q1 = Number(h.q1) || 0;
                const q2 = Number(h.q2) || 0;
                const q3 = Number(h.q3) || 0;
                const q1q2q3 = q1 + q2 + q3;
                const q4 = Number(h.q4) || 0;
                const fyTotal = q1q2q3 + q4;

                return (
                  <TableRow key={h.headId} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/60 divide-x divide-slate-100 dark:divide-slate-800">
                    <TableCell className="text-center font-mono font-medium text-muted-foreground">{h.sortOrder}</TableCell>
                    <TableCell className="font-medium">
                      <div className="flex flex-col">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{h.punjabiName}</span>
                        <span className="text-[10px] text-muted-foreground">{h.englishName}</span>
                      </div>
                    </TableCell>

                    {/* Historical Years */}
                    <TableCell className="text-right font-mono p-1">
                      {isReadOnly ? (
                        <span>{y1 ? y1.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          value={y1 || ''}
                          placeholder="0"
                          onChange={e => handleCellChange(h.headId, 'historicalY1', e.target.value)}
                          className="h-7 text-right text-xs font-mono px-1.5"
                        />
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono p-1">
                      {isReadOnly ? (
                        <span>{y2 ? y2.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          value={y2 || ''}
                          placeholder="0"
                          onChange={e => handleCellChange(h.headId, 'historicalY2', e.target.value)}
                          className="h-7 text-right text-xs font-mono px-1.5"
                        />
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono p-1">
                      {isReadOnly ? (
                        <span>{y3 ? y3.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          value={y3 || ''}
                          placeholder="0"
                          onChange={e => handleCellChange(h.headId, 'historicalY3', e.target.value)}
                          className="h-7 text-right text-xs font-mono px-1.5"
                        />
                      )}
                    </TableCell>

                    {/* Opening Amount */}
                    <TableCell className="text-right font-mono p-1 bg-blue-50/20 dark:bg-blue-950/10">
                      <div className="flex items-center justify-end gap-1">
                        {isReadOnly ? (
                          <span className="text-blue-800 dark:text-blue-300 font-semibold">{h.openingAmount ? h.openingAmount.toLocaleString('en-IN') : '-'}</span>
                        ) : (
                          <Input
                            type="number"
                            value={h.openingAmount || ''}
                            placeholder="0"
                            onChange={e => handleCellChange(h.headId, 'openingAmount', e.target.value)}
                            className="h-7 text-right text-xs font-mono px-1.5 border-blue-200"
                          />
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-blue-600 hover:text-blue-800"
                          onClick={() => setOpeningHeadToEdit(h)}
                          title="Detailed Opening Data & Remarks"
                        >
                          <Sliders className="w-3 h-3" />
                        </Button>
                      </div>
                    </TableCell>

                    {/* Q1 */}
                    <TableCell className="text-right font-mono p-1">
                      {isReadOnly ? (
                        <span>{q1 ? q1.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          value={q1 || ''}
                          placeholder="0"
                          onChange={e => handleCellChange(h.headId, 'q1', e.target.value)}
                          className="h-7 text-right text-xs font-mono px-1.5 font-medium"
                        />
                      )}
                    </TableCell>

                    {/* Q2 */}
                    <TableCell className="text-right font-mono p-1">
                      {isReadOnly ? (
                        <span>{q2 ? q2.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          value={q2 || ''}
                          placeholder="0"
                          onChange={e => handleCellChange(h.headId, 'q2', e.target.value)}
                          className="h-7 text-right text-xs font-mono px-1.5 font-medium"
                        />
                      )}
                    </TableCell>

                    {/* Q3 */}
                    <TableCell className="text-right font-mono p-1">
                      {isReadOnly ? (
                        <span>{q3 ? q3.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          value={q3 || ''}
                          placeholder="0"
                          onChange={e => handleCellChange(h.headId, 'q3', e.target.value)}
                          className="h-7 text-right text-xs font-mono px-1.5 font-medium"
                        />
                      )}
                    </TableCell>

                    {/* Q1+Q2+Q3 (Auto Calculated) */}
                    <TableCell className="text-right font-mono font-bold text-purple-900 dark:text-purple-300 bg-purple-50/40 dark:bg-purple-950/20 px-2">
                      ₹{q1q2q3.toLocaleString('en-IN')}
                    </TableCell>

                    {/* Q4 */}
                    <TableCell className="text-right font-mono p-1">
                      {isReadOnly ? (
                        <span>{q4 ? q4.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          value={q4 || ''}
                          placeholder="0"
                          onChange={e => handleCellChange(h.headId, 'q4', e.target.value)}
                          className="h-7 text-right text-xs font-mono px-1.5 font-medium"
                        />
                      )}
                    </TableCell>

                    {/* FY Total (Auto Calculated: Q1+Q2+Q3+Q4) */}
                    <TableCell className="text-right font-mono font-black text-emerald-800 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/30 px-2">
                      ₹{fyTotal.toLocaleString('en-IN')}
                    </TableCell>

                    {/* Proposed Budget */}
                    <TableCell className="text-right font-mono p-1">
                      {isReadOnly ? (
                        <span className="font-semibold text-amber-800 dark:text-amber-300">{h.proposedAmount ? h.proposedAmount.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          value={h.proposedAmount || ''}
                          placeholder={String(fyTotal || 0)}
                          onChange={e => handleCellChange(h.headId, 'proposedAmount', e.target.value)}
                          className="h-7 text-right text-xs font-mono px-1.5 font-semibold text-amber-900 dark:text-amber-200 border-amber-200"
                        />
                      )}
                    </TableCell>

                    {/* Approved Budget */}
                    <TableCell className="text-right font-mono p-1 bg-sky-50/30 dark:bg-sky-950/10">
                      {isReadOnly ? (
                        <span className="font-bold text-sky-800 dark:text-sky-300">{h.approvedAmount ? h.approvedAmount.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          value={h.approvedAmount || ''}
                          placeholder={String(h.proposedAmount || fyTotal || 0)}
                          onChange={e => handleCellChange(h.headId, 'approvedAmount', e.target.value)}
                          className="h-7 text-right text-xs font-mono px-1.5 font-bold text-sky-900 dark:text-sky-200 border-sky-200"
                        />
                      )}
                    </TableCell>

                    {/* Demand Next Year */}
                    <TableCell className="text-right font-mono p-1">
                      {isReadOnly ? (
                        <span>{h.demandNextYear ? h.demandNextYear.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          value={h.demandNextYear || ''}
                          placeholder="0"
                          onChange={e => handleCellChange(h.headId, 'demandNextYear', e.target.value)}
                          className="h-7 text-right text-xs font-mono px-1.5"
                        />
                      )}
                    </TableCell>

                    {!isReadOnly && (
                      <TableCell className="text-center p-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6 text-muted-foreground hover:text-slate-900"
                          onClick={() => handleDistributeEqually(h.headId)}
                          title="Distribute 25% each to Q1-Q4"
                        >
                          <Calculator className="w-3 h-3" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}

              {/* Subtotal Summary Row */}
              <TableRow className="bg-slate-100/90 dark:bg-slate-900/90 font-bold border-t-2 border-slate-300 dark:border-slate-700 divide-x divide-slate-200 dark:divide-slate-800">
                <TableCell className="text-center"></TableCell>
                <TableCell className="font-black text-slate-900 dark:text-slate-100">
                  {category === 'income' ? 'ਆਮਦਨ ਜੋੜ (TOTAL INCOME)' : category === 'pl_support' ? 'ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ (TOTAL SUPPORT)' : 'ਕੁੱਲ ਖਰਚ ਜੋੜ (TOTAL EXPENSE)'}
                </TableCell>
                <TableCell className="text-right font-mono font-semibold">{totals.y1 ? totals.y1.toLocaleString('en-IN') : '-'}</TableCell>
                <TableCell className="text-right font-mono font-semibold">{totals.y2 ? totals.y2.toLocaleString('en-IN') : '-'}</TableCell>
                <TableCell className="text-right font-mono font-semibold">{totals.y3 ? totals.y3.toLocaleString('en-IN') : '-'}</TableCell>
                <TableCell className="text-right font-mono font-bold text-blue-900 dark:text-blue-300 bg-blue-100/40">₹{totals.opening.toLocaleString('en-IN')}</TableCell>
                <TableCell className="text-right font-mono font-bold">₹{totals.q1.toLocaleString('en-IN')}</TableCell>
                <TableCell className="text-right font-mono font-bold">₹{totals.q2.toLocaleString('en-IN')}</TableCell>
                <TableCell className="text-right font-mono font-bold">₹{totals.q3.toLocaleString('en-IN')}</TableCell>
                <TableCell className="text-right font-mono font-black text-purple-900 dark:text-purple-300 bg-purple-100/50">
                  ₹{totals.q1q2q3.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="text-right font-mono font-bold">₹{totals.q4.toLocaleString('en-IN')}</TableCell>
                <TableCell className="text-right font-mono font-black text-emerald-900 dark:text-emerald-300 bg-emerald-100/60">
                  ₹{totals.fyTotal.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="text-right font-mono font-bold text-amber-900 dark:text-amber-300">₹{totals.proposed.toLocaleString('en-IN')}</TableCell>
                <TableCell className="text-right font-mono font-bold text-sky-900 dark:text-sky-300 bg-sky-100/40">₹{totals.approved.toLocaleString('en-IN')}</TableCell>
                <TableCell className="text-right font-mono font-semibold">{totals.demand ? totals.demand.toLocaleString('en-IN') : '-'}</TableCell>
                {!isReadOnly && <TableCell></TableCell>}
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Financial Position Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="border-indigo-100 dark:border-indigo-900/40 bg-gradient-to-br from-indigo-50/50 to-white dark:from-indigo-950/20 dark:to-slate-900">
          <CardHeader className="pb-1 pt-3">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              1. Revenue Income
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 pb-3">
            <div className="text-xl font-bold font-mono text-indigo-700 dark:text-indigo-300">
              ₹{incomeTotals.fyTotal.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Proposed: ₹{incomeTotals.proposed.toLocaleString('en-IN')}</p>
          </CardContent>
        </Card>

        <Card className="border-amber-100 dark:border-amber-900/40 bg-gradient-to-br from-amber-50/50 to-white dark:from-amber-950/20 dark:to-slate-900">
          <CardHeader className="pb-1 pt-3">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              2. SGPC Financial Support (P/L)
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 pb-3">
            <div className="text-xl font-bold font-mono text-amber-700 dark:text-amber-300">
              ₹{plTotals.fyTotal.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Available Funds: ₹{totalAvailableFunds.toLocaleString('en-IN')}</p>
          </CardContent>
        </Card>

        <Card className="border-rose-100 dark:border-rose-900/40 bg-gradient-to-br from-rose-50/50 to-white dark:from-rose-950/20 dark:to-slate-900">
          <CardHeader className="pb-1 pt-3">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              3. Operating Expenditure
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 pb-3">
            <div className="text-xl font-bold font-mono text-rose-700 dark:text-rose-300">
              ₹{expenseTotals.fyTotal.toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">Approved Cap: ₹{expenseTotals.approved.toLocaleString('en-IN')}</p>
          </CardContent>
        </Card>

        <Card className={`border-emerald-100 dark:border-emerald-900/40 bg-gradient-to-br ${netSurplusDeficit >= 0 ? 'from-emerald-50/50 to-white dark:from-emerald-950/20' : 'from-rose-50/50 to-white dark:from-rose-950/20'} dark:to-slate-900`}>
          <CardHeader className="pb-1 pt-3">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
              Net Financial Position
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 pb-3">
            <div className={`text-xl font-bold font-mono ${netSurplusDeficit >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
              {netSurplusDeficit >= 0 ? `+ ₹${netSurplusDeficit.toLocaleString('en-IN')} (Surplus)` : `- ₹${Math.abs(netSurplusDeficit).toLocaleString('en-IN')} (Deficit)`}
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {netSurplusDeficit >= 0 ? 'Available surplus funds balanced' : 'Requires SGPC central grant assistance'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Control Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant={activeCategory === 'all' ? 'default' : 'outline'}
            className="text-xs h-8"
            onClick={() => setActiveCategory('all')}
          >
            All Sections (77 Heads)
          </Button>
          <Button
            size="sm"
            variant={activeCategory === 'income' ? 'default' : 'outline'}
            className="text-xs h-8"
            onClick={() => setActiveCategory('income')}
          >
            1. Income (12)
          </Button>
          <Button
            size="sm"
            variant={activeCategory === 'pl_support' ? 'default' : 'outline'}
            className="text-xs h-8"
            onClick={() => setActiveCategory('pl_support')}
          >
            2. P/L Support (4)
          </Button>
          <Button
            size="sm"
            variant={activeCategory === 'expense' ? 'default' : 'outline'}
            className="text-xs h-8"
            onClick={() => setActiveCategory('expense')}
          >
            3. Expenses (61)
          </Button>
        </div>

        <div className="flex items-center gap-3">
          <Input
            placeholder="Search account head..."
            value={searchFilter}
            onChange={e => setSearchFilter(e.target.value)}
            className="h-8 text-xs w-48 sm:w-64"
          />

          {!isReadOnly && (
            <Button
              onClick={onSave}
              disabled={isSaving}
              className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8"
            >
              <Save className="w-3.5 h-3.5" />
              {isSaving ? 'Saving...' : 'Save Draft Changes'}
            </Button>
          )}
        </div>
      </div>

      {/* Sections */}
      {(activeCategory === 'all' || activeCategory === 'income') &&
        renderSectionTable('Institutional Revenue', 'ਆਮਦਨ ਸੈਕਸ਼ਨ', incomeHeads, 'income', 'bg-indigo-100 text-indigo-800', incomeTotals)}

      {(activeCategory === 'all' || activeCategory === 'pl_support') &&
        renderSectionTable('SGPC Central Assistance', 'ਵਿੱਤੀ ਸਹਾਇਤਾ (P/L)', plHeads, 'pl_support', 'bg-amber-100 text-amber-800', plTotals)}

      {(activeCategory === 'all' || activeCategory === 'expense') &&
        renderSectionTable('Institutional Expenditures', 'ਖਰਚੇ ਸੈਕਸ਼ਨ', expenseHeads, 'expense', 'bg-rose-100 text-rose-800', expenseTotals)}

      {/* Opening Data Modal */}
      {openingHeadToEdit && (
        <Dialog open={!!openingHeadToEdit} onOpenChange={() => setOpeningHeadToEdit(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <Sliders className="w-4 h-4 text-blue-600" />
                Opening Data Configuration
              </DialogTitle>
              <DialogDescription className="text-xs">
                Bring existing current-year figures into budget for <strong>{openingHeadToEdit.punjabiName}</strong> ({openingHeadToEdit.englishName}).
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Opening Amount Incurred / Received (₹)</Label>
                <Input
                  type="number"
                  value={openingHeadToEdit.openingAmount || 0}
                  onChange={e => {
                    const val = Number(e.target.value) || 0;
                    setOpeningHeadToEdit(prev => prev ? { ...prev, openingAmount: val } : null);
                  }}
                  className="font-mono"
                />
                <p className="text-[11px] text-muted-foreground">
                  Captures existing spent/received money before current budget implementation.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Opening Adjustment (₹)</Label>
                <Input
                  type="number"
                  value={openingHeadToEdit.openingAdjustment || 0}
                  onChange={e => {
                    const val = Number(e.target.value) || 0;
                    setOpeningHeadToEdit(prev => prev ? { ...prev, openingAdjustment: val } : null);
                  }}
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Opening Remarks / Audit Notes</Label>
                <Input
                  placeholder="e.g. Incurred in Q1 before budget approval resolution"
                  value={openingHeadToEdit.openingRemarks || ''}
                  onChange={e => {
                    const val = e.target.value;
                    setOpeningHeadToEdit(prev => prev ? { ...prev, openingRemarks: val } : null);
                  }}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" size="sm" onClick={() => setOpeningHeadToEdit(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                className="bg-blue-600 hover:bg-blue-700 text-white"
                onClick={() => {
                  if (openingHeadToEdit) {
                    const updated = budget.heads.map(h => h.headId === openingHeadToEdit.headId ? openingHeadToEdit : h);
                    onUpdateBudget({ ...budget, heads: updated });
                    setOpeningHeadToEdit(null);
                  }
                }}
              >
                Apply Opening Data
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
