'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Printer,
  FileSpreadsheet,
  Save,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Search,
  Lock,
  Unlock,
  Upload,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { BudgetDocument } from '@/types/budget-builder';
import {
  SGPC_GRID_CATEGORIES,
  SGPC_GRID_NUMERIC_KEYS,
  SGPC_GRID_SUBHEADS,
  computeSgpcGridReport,
  computeSubheadColumns,
  createBlankSgpcBudgetGrid,
  formatGridDecimal,
  formatPrintInteger,
  formatSummaryInteger,
  getHeadsByCategory,
  getSgpcGridYearLabels,
  getSubheadsByCategorySortedForPrint,
  hydrateGridFromBudgetHeads,
  normalizeSgpcGridState,
  parseStartYearFromFY,
  type SgpcGridCategoryId,
  type SgpcGridComputedColumns,
  type SgpcGridValues,
  type SgpcOfficialGridState,
} from '@/lib/sgpc-budget-grid-schema';
import {
  exportSgpcOfficialGridToExcel,
  parseSgpcOfficialGridFromExcel,
} from '@/lib/sgpc-budget-grid-export';

type OfficialViewMode = 'grid' | 'print_full' | 'print_summary';

interface SgpcOfficialBudgetGridProps {
  budget: BudgetDocument;
  onUpdateBudget: (updated: BudgetDocument) => void;
  onSaveBudget: (overrideBudget?: BudgetDocument) => Promise<void>;
  isSaving?: boolean;
  canUnlockReadOnly?: boolean;
  initialView?: OfficialViewMode;
}

const FY_START_OPTIONS = [2025, 2026, 2027, 2028, 2029];

export function SgpcOfficialBudgetGrid({
  budget,
  onUpdateBudget,
  onSaveBudget,
  isSaving = false,
  canUnlockReadOnly = false,
  initialView = 'grid',
}: SgpcOfficialBudgetGridProps) {
  const { toast } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [viewMode, setViewMode] = React.useState<OfficialViewMode>(initialView);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<'ALL' | SgpcGridCategoryId>('ALL');
  const [unlockHistoricalAndApproved, setUnlockHistoricalAndApproved] = React.useState(false);
  const [collapsedHeads, setCollapsedHeads] = React.useState<Record<string, boolean>>({});
  const [isDirty, setIsDirty] = React.useState(false);

  const defaultFyStart = parseStartYearFromFY(budget.financialYear, 2026);
  const [gridState, setGridState] = React.useState<SgpcOfficialGridState>(() =>
    normalizeSgpcGridState(budget.officialGridData, defaultFyStart)
  );

  // Sync when switching active BudgetDocument
  React.useEffect(() => {
    setGridState(normalizeSgpcGridState(budget.officialGridData, parseStartYearFromFY(budget.financialYear, 2026)));
    setIsDirty(false);
  }, [budget.id, budget.financialYear]);

  const labels = React.useMemo(
    () => getSgpcGridYearLabels(gridState.financialYearStart),
    [gridState.financialYearStart]
  );

  const report = React.useMemo(() => computeSgpcGridReport(gridState.entries), [gridState.entries]);

  const commitGridState = React.useCallback(
    (next: SgpcOfficialGridState) => {
      const stamped: SgpcOfficialGridState = {
        ...next,
        updatedAt: new Date().toISOString(),
      };
      setGridState(stamped);
      setIsDirty(true);
      onUpdateBudget({
        ...budget,
        officialGridData: stamped,
        updatedAt: stamped.updatedAt!,
      });
    },
    [budget, onUpdateBudget]
  );

  const handleCellChange = (subheadId: string, field: keyof SgpcGridValues, rawValue: string) => {
    const parsed = rawValue === '' ? 0 : Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const current = gridState.entries[subheadId] || createBlankSgpcBudgetGrid(gridState.financialYearStart).entries[subheadId];
    commitGridState({
      ...gridState,
      entries: {
        ...gridState.entries,
        [subheadId]: {
          ...current,
          [field]: parsed,
        },
      },
    });
  };

  const handleYearChange = (val: string) => {
    const fyStart = Number(val);
    if (!Number.isFinite(fyStart)) return;
    commitGridState({ ...gridState, financialYearStart: fyStart });
  };

  const handleSaveClick = async () => {
    try {
      await onSaveBudget({
        ...budget,
        officialGridData: gridState,
        updatedAt: new Date().toISOString(),
      });
      setIsDirty(false);
    } catch {
      // Error toast already handled by parent onSaveBudget
    }
  };

  const handlePullFromBudgetHeads = () => {
    const hydrated = hydrateGridFromBudgetHeads(budget.heads || [], gridState.financialYearStart);
    commitGridState(hydrated);
    toast({
      title: 'Synced from Budget Builder',
      description: 'Matched subheads pulled from the active budget document. Review values and click Save.',
    });
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const { state, matchedCount, unmatchedNames } = parseSgpcOfficialGridFromExcel(
        buffer,
        gridState.financialYearStart
      );
      commitGridState(state);
      toast({
        title: `Imported ${matchedCount} / ${SGPC_GRID_SUBHEADS.length} Subheads`,
        description:
          unmatchedNames.length > 0
            ? `${unmatchedNames.length} rows did not match standard SGPC subheads.`
            : 'All matched values loaded into the grid. Click Save to persist.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Excel Import Failed',
        description: err instanceof Error ? err.message : 'Could not parse Excel file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleExportExcel = (mode: 'full' | 'summary') => {
    try {
      const fileName = exportSgpcOfficialGridToExcel(gridState, budget.institutionName || budget.budgetHead, mode);
      toast({
        title: 'Excel Export Ready',
        description: `Downloaded ${fileName} (includes FY ${labels.currentFY}).`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: err instanceof Error ? err.message : 'Could not export Excel file.',
      });
    }
  };

  const toggleHeadCollapse = (headId: string) => {
    setCollapsedHeads((prev) => ({ ...prev, [headId]: !prev[headId] }));
  };

  const subheadsByHead = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const map = new Map<string, typeof SGPC_GRID_SUBHEADS>();
    for (const sub of SGPC_GRID_SUBHEADS) {
      if (categoryFilter !== 'ALL' && sub.category !== categoryFilter) continue;
      if (q && !sub.namePa.toLowerCase().includes(q) && !(sub.nameEn || '').toLowerCase().includes(q) && !sub.id.toLowerCase().includes(q)) {
        continue;
      }
      const list = map.get(sub.headId) || [];
      list.push(sub);
      map.set(sub.headId, list);
    }
    return map;
  }, [searchQuery, categoryFilter]);

  const institutionDisplay = budget.institutionName || budget.budgetHead || 'SGPC Institution';

  // Render the exact 13-column official Print views (PrintBudgetReport & PrintBudgetReportSummary)
  if (viewMode === 'print_full' || viewMode === 'print_summary') {
    const isFull = viewMode === 'print_full';

    const renderNumbers = (cols: SgpcGridComputedColumns, dashIfZero = false, bold = false) =>
      SGPC_GRID_NUMERIC_KEYS.map((key) => (
        <td
          key={key}
          className={cn(
            'border border-slate-700 px-1.5 py-1 text-right font-mono text-[11px] tabular-nums whitespace-nowrap',
            bold && 'font-black'
          )}
        >
          {formatPrintInteger(cols[key], dashIfZero)}
        </td>
      ));

    return (
      <div className="space-y-4">
        {/* Print Report Top Toolbar (hidden when printing) */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setViewMode('grid')} className="h-8 text-xs font-bold gap-1.5">
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Grid
            </Button>
            <Button
              size="sm"
              variant={isFull ? 'default' : 'outline'}
              onClick={() => setViewMode('print_full')}
              className="h-8 text-xs font-bold"
            >
              Full Report (61 Expense Subheads)
            </Button>
            <Button
              size="sm"
              variant={!isFull ? 'default' : 'outline'}
              onClick={() => setViewMode('print_summary')}
              className="h-8 text-xs font-bold"
            >
              Summary Report (19 Expense Heads)
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => window.print()} className="h-8 text-xs font-bold gap-1.5">
              <Printer className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200" />
              Print Report
            </Button>
            <Button
              size="sm"
              onClick={() => handleExportExcel(isFull ? 'full' : 'summary')}
              className="h-8 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export to Excel
            </Button>
          </div>
        </div>

        {/* Printable Official Paper Sheet */}
        <style>{`@media print { @page { size: landscape; margin: 8mm; } .sgpc-official-print-sheet { font-size: 9px !important; } }`}</style>
        <div className="sgpc-official-print-sheet bg-white text-slate-950 border border-slate-300 shadow-sm p-4 sm:p-6 overflow-x-auto print:border-none print:shadow-none print:p-0">
          <div className="text-center space-y-1 mb-4">
            <div className="text-xl sm:text-2xl font-serif font-black tracking-wide">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹ ॥</div>
            <h2 className="text-base sm:text-xl font-black">{institutionDisplay}</h2>
            <h3 className="text-sm sm:text-base font-bold">
              ਬਜਟ ਸਾਲ {labels.reportTitleFY}
            </h3>
          </div>

          <table className="w-full border-collapse border border-slate-800 text-[11px]">
            <thead>
              <tr className="bg-slate-100 text-slate-950 font-black">
                <th className="border border-slate-700 px-1.5 py-1.5 text-center w-10">S.No</th>
                <th className="border border-slate-700 px-2 py-1.5 text-left min-w-[260px]">ਨਾਮ ਖਾਤਾ</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">{labels.y1}</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">{labels.y2}</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">{labels.y3}</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">Q1</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">Q2</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">Q3</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">Q1+Q2+Q3</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">Q4</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">{labels.currentFY} Total</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">Approved Budget ({labels.currentFY})</th>
                <th className="border border-slate-700 px-1.5 py-1.5 text-center">Demand {labels.demandFY}</th>
              </tr>
              <tr className="bg-slate-50 text-slate-700 font-bold text-[10px]">
                {Array.from({ length: 13 }, (_, idx) => (
                  <th key={idx} className="border border-slate-700 px-1 py-0.5 text-center">
                    {idx + 1}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {/* INCOME */}
              <tr className="bg-sky-50 font-black">
                <td colSpan={13} className="border border-slate-700 px-2 py-1 text-left uppercase tracking-wider">
                  INCOME
                </td>
              </tr>
              {isFull
                ? getSubheadsByCategorySortedForPrint('INCOME').map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{sub.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{sub.namePa}</td>
                      {renderNumbers(computeSubheadColumns(gridState.entries[sub.id]))}
                    </tr>
                  ))
                : getHeadsByCategory('INCOME').map((head) => (
                    <tr key={head.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{head.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{head.displayTitle}</td>
                      {renderNumbers(report.headTotals[head.id])}
                    </tr>
                  ))}
              <tr className="bg-slate-100 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">
                  ਆਮਦਨ ਜੋੜ
                </td>
                {renderNumbers(report.incomeTotal, false, true)}
              </tr>
              <tr className="bg-rose-100 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">
                  ਘਾਟਾ
                </td>
                {renderNumbers(report.deficit, true, true)}
              </tr>

              {/* P/L */}
              <tr className="bg-sky-50 font-black">
                <td colSpan={13} className="border border-slate-700 px-2 py-1 text-left uppercase tracking-wider">
                  P/L
                </td>
              </tr>
              {isFull
                ? getSubheadsByCategorySortedForPrint('PL').map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{sub.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{sub.namePa}</td>
                      {renderNumbers(computeSubheadColumns(gridState.entries[sub.id]))}
                    </tr>
                  ))
                : getHeadsByCategory('PL').map((head) => (
                    <tr key={head.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{head.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{head.displayTitle}</td>
                      {renderNumbers(report.headTotals[head.id])}
                    </tr>
                  ))}
              <tr className="bg-slate-100 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">
                  ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋ
                </td>
                {renderNumbers(report.plTotal, false, true)}
              </tr>
              <tr className="bg-amber-50 font-bold">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">
                  ਸਹਾਇਤਾ ਦੇਣ ਤੋਂ ਬਾਅਦ ਘਾਟਾ
                </td>
                {renderNumbers(report.deficitAfterPL, false, true)}
              </tr>
              <tr className="bg-slate-200 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1.5 text-right">
                  ਕੁੱਲ ਜੋੜ
                </td>
                {renderNumbers(report.incomeGrandTotal, false, true)}
              </tr>

              {/* EXPENSE */}
              <tr className="bg-sky-50 font-black">
                <td colSpan={13} className="border border-slate-700 px-2 py-1 text-left uppercase tracking-wider">
                  EXPENSE
                </td>
              </tr>
              {isFull
                ? getSubheadsByCategorySortedForPrint('EXPENSE').map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{sub.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{sub.namePa}</td>
                      {renderNumbers(computeSubheadColumns(gridState.entries[sub.id]))}
                    </tr>
                  ))
                : getHeadsByCategory('EXPENSE').map((head) => (
                    <tr key={head.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{head.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{head.displayTitle}</td>
                      {renderNumbers(report.headTotals[head.id])}
                    </tr>
                  ))}
              <tr className="bg-slate-100 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">
                  ਜੋੜ
                </td>
                {renderNumbers(report.expenseTotal, false, true)}
              </tr>
              <tr className="bg-emerald-50 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">
                  ਬੱਚਤ
                </td>
                {renderNumbers(report.surplus, true, true)}
              </tr>
              <tr className="bg-slate-200 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1.5 text-right">
                  ਕੁੱਲ ਜੋੜ
                </td>
                {renderNumbers(report.expenseGrandTotal, false, true)}
              </tr>
            </tbody>
          </table>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span>
              Balancing Check:{' '}
              {report.isBalancedAllColumns ? (
                <strong className="text-emerald-700">Income Grand Total = Expense Grand Total across all 11 columns ✓</strong>
              ) : (
                <strong className="text-rose-700">Discrepancy detected</strong>
              )}
            </span>
            <span>Generated from SGPC Ledger · FY {labels.currentFY}</span>
          </div>
        </div>
      </div>
    );
  }

  // Default View: CreateGrid Editor (12 Columns matching budget.sgpcaccounts.com/BudgetEntries/CreateGrid)
  const summaryKeys: Array<keyof SgpcGridComputedColumns> = [
    'y1',
    'y2',
    'y3',
    'q1',
    'q2',
    'q3',
    'q4',
    'fyTotal',
    'approved',
    'demandNext',
  ];

  const renderNumberInput = (
    subheadId: string,
    field: keyof SgpcGridValues,
    value: number,
    readOnly: boolean
  ) => (
    <input
      type="number"
      step="0.01"
      readOnly={readOnly}
      value={readOnly ? formatGridDecimal(value) : value === 0 ? '0.00' : String(value)}
      onChange={(e) => {
        if (!readOnly) handleCellChange(subheadId, field, e.target.value);
      }}
      onFocus={(e) => {
        if (!readOnly && e.target.value === '0.00') e.target.select();
      }}
      aria-label={`${subheadId} ${field}`}
      className={cn(
        'w-full min-w-[92px] h-8 rounded border px-2 text-right font-mono text-[11px] tabular-nums outline-none transition-colors',
        readOnly
          ? 'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-not-allowed'
          : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white focus:border-[#0056a3] focus:ring-1 focus:ring-[#0056a3]'
      )}
    />
  );

  return (
    <div className="space-y-4">
      {/* Hidden file input for Excel import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleImportExcel}
        className="hidden"
      />

      {/* Institute Header & Live Controls Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Budget Entries · Official SGPC CreateGrid
              </span>
              <Badge className="bg-[#0056a3] text-white text-[10px] font-bold">
                3 Categories · 28 Heads · 77 Subheads
              </Badge>
              {report.isBalancedAllColumns ? (
                <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 text-[10px] gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Balanced
                </Badge>
              ) : (
                <Badge variant="destructive" className="text-[10px] gap-1">
                  <AlertTriangle className="w-3 h-3" /> Unbalanced
                </Badge>
              )}
              {isDirty && (
                <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 text-[10px]">
                  Unsaved Changes
                </Badge>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-950 dark:text-white tracking-tight">
              {institutionDisplay}
            </h2>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              FY {labels.currentFY} · Report Title: <span className="font-bold">ਬਜਟ ਸਾਲ {labels.reportTitleFY}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Year:</span>
              <Select value={String(gridState.financialYearStart)} onValueChange={handleYearChange}>
                <SelectTrigger className="h-8 w-[125px] text-xs font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FY_START_OPTIONS.map((y) => (
                    <SelectItem key={y} value={String(y)} className="text-xs font-bold">
                      {y} ({y}-{String(y + 1).slice(-2)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {canUnlockReadOnly && (
              <Button
                size="sm"
                variant={unlockHistoricalAndApproved ? 'destructive' : 'outline'}
                onClick={() => setUnlockHistoricalAndApproved((v) => !v)}
                className="h-8 text-xs font-bold gap-1.5"
                title="Admin override to edit historical actuals and HQ-approved budget column"
              >
                {unlockHistoricalAndApproved ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {unlockHistoricalAndApproved ? 'Lock Hist./Approved' : 'Unlock Hist./Approved'}
              </Button>
            )}

            <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()} className="h-8 text-xs font-bold gap-1.5">
              <Upload className="w-3.5 h-3.5 text-sky-600" />
              Import Excel
            </Button>

            <Button size="sm" variant="outline" onClick={handlePullFromBudgetHeads} className="h-8 text-xs font-bold gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 text-indigo-600" />
              Sync from Builder
            </Button>
          </div>
        </div>

        {/* Search & Category Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Punjabi or English subhead..."
              className="h-8 pl-8 text-xs"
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
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                )}
              >
                {cat === 'ALL' ? 'All (77)' : cat === 'INCOME' ? 'ਆਮਦਨ (12)' : cat === 'PL' ? 'P/L (4)' : 'ਖਰਚ (61)'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Exact 12-Column CreateGrid Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="overflow-x-auto max-h-[72vh]">
          <table className="w-full border-collapse text-xs">
            <thead className="sticky top-0 z-20 bg-[#0056a3] text-white">
              <tr>
                <th className="sticky left-0 z-30 bg-[#0056a3] border-r border-blue-400/30 px-3 py-2.5 text-left font-black min-w-[290px]">
                  Subhead
                </th>
                <th className="px-2 py-2.5 text-center font-bold whitespace-nowrap">{labels.y1}</th>
                <th className="px-2 py-2.5 text-center font-bold whitespace-nowrap">{labels.y2}</th>
                <th className="px-2 py-2.5 text-center font-bold whitespace-nowrap">{labels.prevQ4}</th>
                <th className="px-2 py-2.5 text-center font-bold whitespace-nowrap">{labels.y3}</th>
                <th className="px-2 py-2.5 text-center font-bold whitespace-nowrap">Q1</th>
                <th className="px-2 py-2.5 text-center font-bold whitespace-nowrap">Q2</th>
                <th className="px-2 py-2.5 text-center font-bold whitespace-nowrap">Q3</th>
                <th className="px-2 py-2.5 text-center font-bold whitespace-nowrap">Q4</th>
                <th className="px-2 py-2.5 text-center font-black whitespace-nowrap">{labels.currentFY} Total</th>
                <th className="px-2 py-2.5 text-center font-bold whitespace-nowrap leading-tight">
                  Approved Budget
                  <br />
                  ({labels.currentFY})
                </th>
                <th className="px-2 py-2.5 text-center font-bold whitespace-nowrap leading-tight">
                  Demand Next Year
                  <br />
                  ({labels.demandFY})
                </th>
              </tr>
            </thead>
            <tbody>
              {SGPC_GRID_CATEGORIES.filter((c) => categoryFilter === 'ALL' || categoryFilter === c.id).map((cat) => {
                const heads = getHeadsByCategory(cat.id);
                return (
                  <React.Fragment key={cat.id}>
                    <tr className="bg-sky-100/90 dark:bg-sky-950/60 border-y border-sky-200 dark:border-sky-800">
                      <td colSpan={12} className="px-3 py-2 font-black text-slate-900 dark:text-sky-100 text-xs">
                        {cat.gridLabel}
                      </td>
                    </tr>
                    {heads.map((head) => {
                      const rows = subheadsByHead.get(head.id) || [];
                      if (rows.length === 0) return null;
                      const collapsed = Boolean(collapsedHeads[head.id]);
                      return (
                        <React.Fragment key={head.id}>
                          <tr
                            onClick={() => toggleHeadCollapse(head.id)}
                            className="bg-slate-100/90 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-200/70 dark:hover:bg-slate-800"
                          >
                            <td colSpan={12} className="px-3 py-1.5 font-extrabold text-slate-800 dark:text-slate-100 text-xs">
                              <span className="inline-flex items-center gap-1.5">
                                {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                {head.displayTitle}
                                <Badge variant="secondary" className="text-[9px] ml-1">
                                  {rows.length}
                                </Badge>
                              </span>
                            </td>
                          </tr>
                          {!collapsed &&
                            rows.map((sub) => {
                              const raw = gridState.entries[sub.id];
                              const calc = computeSubheadColumns(raw);
                              const histRO = !unlockHistoricalAndApproved;
                              return (
                                <tr
                                  key={sub.id}
                                  className="border-b border-slate-100 dark:border-slate-800 hover:bg-blue-50/40 dark:hover:bg-slate-800/40"
                                >
                                  <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 px-3 py-1.5 font-medium text-slate-900 dark:text-slate-100">
                                    <div className="text-xs leading-snug">{sub.namePa}</div>
                                    {sub.nameEn && (
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">{sub.nameEn}</div>
                                    )}
                                  </td>
                                  <td className="px-1 py-1">{renderNumberInput(sub.id, 'y1', calc.y1, histRO)}</td>
                                  <td className="px-1 py-1">{renderNumberInput(sub.id, 'y2', calc.y2, histRO)}</td>
                                  <td className="px-1 py-1">{renderNumberInput(sub.id, 'prevQ4', calc.prevQ4, false)}</td>
                                  <td className="px-1 py-1">{renderNumberInput(sub.id, 'y3', calc.y3, histRO)}</td>
                                  <td className="px-1 py-1">{renderNumberInput(sub.id, 'q1', calc.q1, false)}</td>
                                  <td className="px-1 py-1">{renderNumberInput(sub.id, 'q2', calc.q2, false)}</td>
                                  <td className="px-1 py-1">{renderNumberInput(sub.id, 'q3', calc.q3, false)}</td>
                                  <td className="px-1 py-1">{renderNumberInput(sub.id, 'q4', calc.q4, false)}</td>
                                  <td className="px-1 py-1">
                                    <input
                                      type="text"
                                      readOnly
                                      value={formatGridDecimal(calc.fyTotal)}
                                      aria-label={`${sub.id} fyTotal`}
                                      className="w-full min-w-[96px] h-8 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/90 px-2 text-right font-mono text-[11px] font-bold text-slate-900 dark:text-white cursor-not-allowed"
                                    />
                                  </td>
                                  <td className="px-1 py-1">{renderNumberInput(sub.id, 'approved', calc.approved, histRO)}</td>
                                  <td className="px-1 py-1">{renderNumberInput(sub.id, 'demandNext', calc.demandNext, false)}</td>
                                </tr>
                              );
                            })}
                        </React.Fragment>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bottom Action Bar matching CreateGrid */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={handleSaveClick}
              disabled={isSaving}
              className="h-9 bg-[#0056a3] hover:bg-[#004482] text-white font-bold gap-1.5"
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setGridState(normalizeSgpcGridState(budget.officialGridData, parseStartYearFromFY(budget.financialYear, 2026)));
                setIsDirty(false);
              }}
              className="h-9 text-xs font-bold gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Revert Unsaved
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => setViewMode('print_full')}
              className="h-9 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Full Report
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setViewMode('print_summary')}
              className="h-9 text-xs font-bold gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Summary Report
            </Button>
            <Button
              size="sm"
              onClick={() => handleExportExcel('full')}
              className="h-9 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold gap-1.5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Excel
            </Button>
          </div>
        </div>
      </div>

      {/* Bottom Summary by Category and Head (FIXES live-site bug where Head FY Total showed 0!) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Summary by Category and Head
            </h3>
            <p className="text-[11px] text-slate-500">
              Live rolled-up totals for all 3 categories &amp; 28 heads (including accurate {labels.currentFY} Total per head).
            </p>
          </div>
          <Badge variant="outline" className="text-[10px] font-bold">
            Income Grand Total ({labels.currentFY}): ₹{formatSummaryInteger(report.incomeGrandTotal.fyTotal)}
          </Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white">
              <tr>
                <th className="border-b border-slate-200 dark:border-slate-700 px-3 py-2 text-left min-w-[280px]">Category / Head</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2 text-right">{labels.y1}</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2 text-right">{labels.y2}</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2 text-right">{labels.y3}</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2 text-right">Q1</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2 text-right">Q2</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2 text-right">Q3</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2 text-right">Q4</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2 text-right font-black">{labels.currentFY} Total</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2 text-right">Approved ({labels.currentFY})</th>
                <th className="border-b border-slate-200 dark:border-slate-700 px-2 py-2 text-right">Demand ({labels.demandFY})</th>
              </tr>
            </thead>
            <tbody>
              {SGPC_GRID_CATEGORIES.map((cat) => {
                const catTotals =
                  cat.id === 'INCOME'
                    ? report.incomeTotal
                    : cat.id === 'PL'
                    ? report.plTotal
                    : report.expenseTotal;
                const catLabel =
                  cat.id === 'INCOME' ? 'ਆਮਦਨ' : cat.id === 'PL' ? 'P/L' : 'ਖਰਚ';
                return (
                  <React.Fragment key={cat.id}>
                    {getHeadsByCategory(cat.id).map((head) => (
                      <tr key={head.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-3 py-1.5 text-slate-800 dark:text-slate-200 font-medium">{head.displayTitle}</td>
                        {summaryKeys.map((key) => (
                          <td
                            key={key}
                            className={cn(
                              'px-2 py-1.5 text-right font-mono text-[11px] tabular-nums whitespace-nowrap',
                              key === 'fyTotal' && 'font-bold text-slate-900 dark:text-white'
                            )}
                          >
                            {formatSummaryInteger(report.headTotals[head.id][key])}
                          </td>
                        ))}
                      </tr>
                    ))}
                    <tr className="bg-slate-100/90 dark:bg-slate-800/90 font-black border-b-2 border-slate-300 dark:border-slate-700">
                      <td className="px-3 py-2 text-slate-950 dark:text-white">Total for {catLabel}</td>
                      {summaryKeys.map((key) => (
                        <td key={key} className="px-2 py-2 text-right font-mono text-[11px] tabular-nums whitespace-nowrap">
                          {formatSummaryInteger(catTotals[key])}
                        </td>
                      ))}
                    </tr>
                  </React.Fragment>
                );
              })}
              <tr className="bg-rose-50 dark:bg-rose-950/30 font-bold border-b border-slate-200 dark:border-slate-700">
                <td className="px-3 py-1.5 text-rose-900 dark:text-rose-200">ਘਾਟਾ (Deficit before SGPC P/L)</td>
                {summaryKeys.map((key) => (
                  <td key={key} className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums">
                    {formatSummaryInteger(report.deficit[key])}
                  </td>
                ))}
              </tr>
              <tr className="bg-amber-50 dark:bg-amber-950/30 font-bold border-b border-slate-200 dark:border-slate-700">
                <td className="px-3 py-1.5 text-amber-900 dark:text-amber-200">ਸਹਾਇਤਾ ਦੇਣ ਤੋਂ ਬਾਅਦ ਘਾਟਾ (Deficit after P/L)</td>
                {summaryKeys.map((key) => (
                  <td key={key} className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums">
                    {formatSummaryInteger(report.deficitAfterPL[key])}
                  </td>
                ))}
              </tr>
              <tr className="bg-emerald-50 dark:bg-emerald-950/30 font-bold border-b border-slate-200 dark:border-slate-700">
                <td className="px-3 py-1.5 text-emerald-900 dark:text-emerald-200">ਬੱਚਤ (Surplus)</td>
                {summaryKeys.map((key) => (
                  <td key={key} className="px-2 py-1.5 text-right font-mono text-[11px] tabular-nums">
                    {formatSummaryInteger(report.surplus[key])}
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-900 text-white font-black">
                <td className="px-3 py-2">ਕੁੱਲ ਜੋੜ (Balanced Grand Total)</td>
                {summaryKeys.map((key) => (
                  <td key={key} className="px-2 py-2 text-right font-mono text-[11px] tabular-nums">
                    {formatSummaryInteger(report.incomeGrandTotal[key])}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
