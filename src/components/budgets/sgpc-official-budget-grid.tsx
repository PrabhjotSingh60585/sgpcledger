'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  Plus,
  Trash2,
  LayoutList,
  Edit3,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { BudgetDocument } from '@/types/budget-builder';
import {
  SGPC_GRID_CATEGORIES,
  SGPC_GRID_NUMERIC_KEYS,
  addCustomHead,
  addCustomSubhead,
  computeGroupSummary,
  computeSgpcGridReport,
  computeSubheadColumns,
  formatGridDecimal,
  formatPrintInteger,
  getHeadsByCategory,
  getMergedHeads,
  getMergedSubheads,
  getSgpcGridYearLabels,
  getSubheadsByCategorySortedForPrint,
  hydrateGridFromBudgetHeads,
  normalizeSgpcGridState,
  parseStartYearFromFY,
  removeCustomHead,
  removeCustomSubhead,
  type SgpcGridCategoryId,
  type SgpcGridComputedColumns,
  type SgpcGridSubheadDef,
  type SgpcGridValues,
  type SgpcOfficialGridState,
} from '@/lib/sgpc-budget-grid-schema';
import {
  exportSgpcOfficialGridToExcel,
  parseSgpcOfficialGridFromExcel,
} from '@/lib/sgpc-budget-grid-export';
import { SgpcGroupSummaryPanel } from './sgpc-group-summary-panel';

export type OfficialViewMode = 'grid' | 'print_full' | 'print_summary' | 'group_summary';

interface SgpcOfficialBudgetGridProps {
  budget: BudgetDocument;
  onUpdateBudget: (updated: BudgetDocument) => void;
  onSaveBudget: (overrideBudget?: BudgetDocument) => Promise<void>;
  isSaving?: boolean;
  canUnlockReadOnly?: boolean;
  initialView?: OfficialViewMode;
  onEditInPreparation?: () => void;
  isPreviewTab?: boolean;
}

const FY_START_OPTIONS = [2025, 2026, 2027, 2028, 2029];

interface SubheadRowProps {
  sub: SgpcGridSubheadDef;
  raw: SgpcGridValues | undefined;
  histRO: boolean;
  onCellChange: (subheadId: string, field: keyof SgpcGridValues, value: string) => void;
  onDeleteCustom?: (subheadId: string) => void;
}

const MemoSubheadRow = React.memo(function MemoSubheadRow({
  sub,
  raw,
  histRO,
  onCellChange,
  onDeleteCustom,
}: SubheadRowProps) {
  const calc = computeSubheadColumns(raw);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const col = e.currentTarget.dataset.col;
      const tr = e.currentTarget.closest('tr');
      let nextTr = tr?.nextElementSibling as HTMLElement | null;
      while (nextTr && !nextTr.querySelector(`input[data-col="${col}"]:not([readonly])`)) {
        nextTr = nextTr.nextElementSibling as HTMLElement | null;
      }
      const nextInput = nextTr?.querySelector(`input[data-col="${col}"]:not([readonly])`) as HTMLInputElement | null;
      nextInput?.focus();
      nextInput?.select();
    }
  };

  const renderInput = (field: keyof SgpcGridValues, value: number, readOnly: boolean) => (
    <input
      type="number"
      step="0.01"
      data-col={field}
      readOnly={readOnly}
      value={readOnly ? formatGridDecimal(value) : value === 0 ? '0.00' : String(value)}
      onChange={(e) => {
        if (!readOnly) onCellChange(sub.id, field, e.target.value);
      }}
      onFocus={(e) => {
        if (!readOnly && e.target.value === '0.00') e.target.select();
      }}
      onKeyDown={handleKeyDown}
      aria-label={`${sub.id} ${field}`}
      className={cn(
        'w-full min-w-[90px] h-8 rounded border px-2 text-right font-mono text-[11px] tabular-nums outline-none transition-colors',
        readOnly
          ? 'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-not-allowed'
          : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white focus:border-[#0056a3] focus:ring-1 focus:ring-[#0056a3]'
      )}
    />
  );

  return (
    <tr className="border-b border-slate-100 dark:border-slate-800 hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
      <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 px-3 py-1.5 font-medium text-slate-900 dark:text-slate-100">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap text-xs leading-snug">
              <span>{sub.namePa}</span>
              {sub.isCustom && (
                <Badge variant="outline" className="text-[9px] border-violet-300 text-violet-700 bg-violet-50">
                  Custom
                </Badge>
              )}
            </div>
            {sub.nameEn && (
              <div className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">{sub.nameEn}</div>
            )}
          </div>
          {sub.isCustom && onDeleteCustom && (
            <button
              type="button"
              onClick={() => onDeleteCustom(sub.id)}
              title="Delete custom subhead"
              className="shrink-0 p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </td>
      <td className="px-1 py-1">{renderInput('y1', calc.y1, histRO)}</td>
      <td className="px-1 py-1">{renderInput('y2', calc.y2, histRO)}</td>
      <td className="px-1 py-1">{renderInput('prevQ4', calc.prevQ4, false)}</td>
      <td className="px-1 py-1">{renderInput('y3', calc.y3, histRO)}</td>
      <td className="px-1 py-1">{renderInput('q1', calc.q1, false)}</td>
      <td className="px-1 py-1">{renderInput('q2', calc.q2, false)}</td>
      <td className="px-1 py-1">{renderInput('q3', calc.q3, false)}</td>
      <td className="px-1 py-1">{renderInput('q4', calc.q4, false)}</td>
      <td className="px-1 py-1">
        <input
          type="text"
          readOnly
          value={formatGridDecimal(calc.fyTotal)}
          aria-label={`${sub.id} fyTotal`}
          className="w-full min-w-[94px] h-8 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/90 px-2 text-right font-mono text-[11px] font-bold text-slate-900 dark:text-white cursor-not-allowed"
        />
      </td>
      <td className="px-1 py-1">{renderInput('approved', calc.approved, histRO)}</td>
      <td className="px-1 py-1">{renderInput('demandNext', calc.demandNext, false)}</td>
    </tr>
  );
});

export function SgpcOfficialBudgetGrid({
  budget,
  onUpdateBudget,
  onSaveBudget,
  isSaving = false,
  canUnlockReadOnly = false,
  initialView = 'grid',
  onEditInPreparation,
  isPreviewTab = false,
}: SgpcOfficialBudgetGridProps) {
  const { toast } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const [viewMode, setViewMode] = React.useState<OfficialViewMode>(initialView);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState<'ALL' | SgpcGridCategoryId>('ALL');
  const [unlockHistoricalAndApproved, setUnlockHistoricalAndApproved] = React.useState(false);
  const [collapsedHeads, setCollapsedHeads] = React.useState<Record<string, boolean>>({});
  const [isDirty, setIsDirty] = React.useState(false);

  // Add Head Dialog State
  const [isAddHeadOpen, setIsAddHeadOpen] = React.useState(false);
  const [newHeadCat, setNewHeadCat] = React.useState<SgpcGridCategoryId>('EXPENSE');
  const [newHeadPa, setNewHeadPa] = React.useState('');
  const [newHeadEn, setNewHeadEn] = React.useState('');

  // Add Subhead Dialog State
  const [isAddSubOpen, setIsAddSubOpen] = React.useState(false);
  const [newSubHeadId, setNewSubHeadId] = React.useState('EXP_H11');
  const [newSubPa, setNewSubPa] = React.useState('');
  const [newSubEn, setNewSubEn] = React.useState('');

  const defaultFyStart = parseStartYearFromFY(budget.financialYear, 2026);
  const [gridState, setGridState] = React.useState<SgpcOfficialGridState>(() =>
    normalizeSgpcGridState(budget.officialGridData, defaultFyStart)
  );

  // Sync cleanly when switching active BudgetDocument or when Preview tab receives fresh edits
  React.useEffect(() => {
    setGridState(normalizeSgpcGridState(budget.officialGridData, parseStartYearFromFY(budget.financialYear, 2026)));
    setIsDirty(false);
  }, [budget.id, budget.financialYear, isPreviewTab ? budget.officialGridData?.updatedAt : '']);

  const labels = React.useMemo(
    () => getSgpcGridYearLabels(gridState.financialYearStart),
    [gridState.financialYearStart]
  );

  const allHeads = React.useMemo(() => getMergedHeads(gridState.customHeads), [gridState.customHeads]);
  const allSubheads = React.useMemo(() => getMergedSubheads(gridState.customSubheads), [gridState.customSubheads]);

  const report = React.useMemo(
    () => computeSgpcGridReport(gridState.entries, gridState.customHeads, gridState.customSubheads),
    [gridState.entries, gridState.customHeads, gridState.customSubheads]
  );

  const groupSummary = React.useMemo(
    () => computeGroupSummary(report, gridState.customHeads, gridState.customSubheads),
    [report, gridState.customHeads, gridState.customSubheads]
  );

  const budgetRef = React.useRef(budget);
  budgetRef.current = budget;
  const onUpdateRef = React.useRef(onUpdateBudget);
  onUpdateRef.current = onUpdateBudget;

  const commitGridState = React.useCallback((next: SgpcOfficialGridState) => {
    const stamped: SgpcOfficialGridState = {
      ...next,
      updatedAt: new Date().toISOString(),
    };
    setGridState(stamped);
    setIsDirty(true);
    onUpdateRef.current({
      ...budgetRef.current,
      officialGridData: stamped,
      updatedAt: stamped.updatedAt!,
    });
  }, []);

  const handleCellChange = React.useCallback(
    (subheadId: string, field: keyof SgpcGridValues, rawValue: string) => {
      const parsed = rawValue === '' ? 0 : Number(rawValue);
      if (!Number.isFinite(parsed)) return;
      setGridState((prev) => {
        const current = prev.entries[subheadId] || {
          y1: 0, y2: 0, prevQ4: 0, y3: 0, q1: 0, q2: 0, q3: 0, q4: 0, approved: 0, demandNext: 0,
        };
        const stamped: SgpcOfficialGridState = {
          ...prev,
          entries: {
            ...prev.entries,
            [subheadId]: {
              ...current,
              [field]: parsed,
            },
          },
          updatedAt: new Date().toISOString(),
        };
        onUpdateRef.current({
          ...budgetRef.current,
          officialGridData: stamped,
          updatedAt: stamped.updatedAt!,
        });
        return stamped;
      });
      setIsDirty(true);
    },
    []
  );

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
      // Error toast already handled by parent
    }
  };

  const handleAddHeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHeadPa.trim()) {
      toast({ variant: 'destructive', title: 'Required', description: 'Enter a Head / Group name (Punjabi or English).' });
      return;
    }
    const { state, head } = addCustomHead(gridState, {
      category: newHeadCat,
      titlePa: newHeadPa,
      titleEn: newHeadEn,
    });
    commitGridState(state);
    setNewHeadPa('');
    setNewHeadEn('');
    setIsAddHeadOpen(false);
    setNewSubHeadId(head.id);
    toast({ title: 'Custom Head Added', description: `Added "${head.displayTitle}". Click Save to persist.` });
  };

  const handleDeleteCustomHead = (headId: string, headName: string) => {
    commitGridState(removeCustomHead(gridState, headId));
    toast({ title: 'Custom Head Removed', description: `Removed "${headName}" and its custom subheads.` });
  };

  const handleAddSubheadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubPa.trim() || !newSubHeadId) {
      toast({ variant: 'destructive', title: 'Required', description: 'Select a parent Head and enter a Subhead name.' });
      return;
    }
    try {
      const { state, subhead } = addCustomSubhead(gridState, {
        headId: newSubHeadId,
        namePa: newSubPa,
        nameEn: newSubEn,
      });
      commitGridState(state);
      setCollapsedHeads((prev) => ({ ...prev, [newSubHeadId]: false }));
      setNewSubPa('');
      setNewSubEn('');
      setIsAddSubOpen(false);
      toast({ title: 'Custom Subhead Added', description: `Added "${subhead.namePa}". Click Save to persist.` });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Add Subhead Failed',
        description: err instanceof Error ? err.message : 'Unable to add subhead.',
      });
    }
  };

  const handleDeleteCustomSubhead = React.useCallback((subheadId: string) => {
    setGridState((prev) => {
      const next = {
        ...removeCustomSubhead(prev, subheadId),
        updatedAt: new Date().toISOString(),
      };
      onUpdateRef.current({
        ...budgetRef.current,
        officialGridData: next,
        updatedAt: next.updatedAt!,
      });
      return next;
    });
    setIsDirty(true);
  }, []);

  const handlePullFromBudgetHeads = () => {
    const hydrated = hydrateGridFromBudgetHeads(budget.heads || [], gridState.financialYearStart);
    commitGridState({
      ...hydrated,
      customHeads: gridState.customHeads,
      customSubheads: gridState.customSubheads,
    });
    toast({
      title: 'Synced from Budget Builder',
      description: 'Matched subheads pulled from the active budget document. Review and click Save.',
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
        title: `Imported ${matchedCount} Subheads`,
        description:
          unmatchedNames.length > 0
            ? `${unmatchedNames.length} rows did not match standard SGPC subheads.`
            : 'All matched values & custom rows loaded into the grid. Click Save to persist.',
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

  const handleExportExcel = (mode: 'full' | 'summary' | 'group') => {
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
    const map = new Map<string, SgpcGridSubheadDef[]>();
    for (const sub of allSubheads) {
      if (categoryFilter !== 'ALL' && sub.category !== categoryFilter) continue;
      if (q && !sub.namePa.toLowerCase().includes(q) && !(sub.nameEn || '').toLowerCase().includes(q) && !sub.id.toLowerCase().includes(q)) {
        continue;
      }
      const list = map.get(sub.headId) || [];
      list.push(sub);
      map.set(sub.headId, list);
    }
    return map;
  }, [allSubheads, searchQuery, categoryFilter]);

  const institutionDisplay = budget.institutionName || budget.budgetHead || 'SGPC Institution';
  const catCounts = React.useMemo(() => ({
    all: allSubheads.length,
    inc: allSubheads.filter((s) => s.category === 'INCOME').length,
    pl: allSubheads.filter((s) => s.category === 'PL').length,
    exp: allSubheads.filter((s) => s.category === 'EXPENSE').length,
  }), [allSubheads]);

  const renderReportSwitcher = () => (
    <div className="print:hidden flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        {isPreviewTab && onEditInPreparation ? (
          <Button size="sm" variant="outline" onClick={onEditInPreparation} className="h-8 text-xs font-bold gap-1.5">
            <Edit3 className="w-3.5 h-3.5 text-[#0056a3]" />
            Edit in Preparation Grid
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setViewMode('grid')} className="h-8 text-xs font-bold gap-1.5">
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Grid
          </Button>
        )}
        <Button
          size="sm"
          variant={viewMode === 'print_full' ? 'default' : 'outline'}
          onClick={() => setViewMode('print_full')}
          className="h-8 text-xs font-bold"
        >
          Full Report ({catCounts.exp} Exp Subheads)
        </Button>
        <Button
          size="sm"
          variant={viewMode === 'print_summary' ? 'default' : 'outline'}
          onClick={() => setViewMode('print_summary')}
          className="h-8 text-xs font-bold"
        >
          Summary Report ({allHeads.filter((h) => h.category === 'EXPENSE').length} Exp Heads)
        </Button>
        <Button
          size="sm"
          variant={viewMode === 'group_summary' ? 'default' : 'outline'}
          onClick={() => setViewMode('group_summary')}
          className="h-8 text-xs font-bold gap-1"
        >
          <LayoutList className="w-3.5 h-3.5" />
          Group Summary
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => window.print()} className="h-8 text-xs font-bold gap-1.5">
          <Printer className="w-3.5 h-3.5" />
          Print
        </Button>
        <Button
          size="sm"
          onClick={() =>
            handleExportExcel(
              viewMode === 'group_summary' ? 'group' : viewMode === 'print_summary' ? 'summary' : 'full'
            )
          }
          className="h-8 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Export Excel
        </Button>
      </div>
    </div>
  );

  // VIEW: GROUP SUMMARY
  if (viewMode === 'group_summary') {
    return (
      <div className="space-y-4">
        <style>{`@media print { @page { size: landscape; margin: 8mm; } }`}</style>
        {renderReportSwitcher()}
        <SgpcGroupSummaryPanel
          institutionName={institutionDisplay}
          labels={labels}
          report={report}
          groups={groupSummary}
          showActions={false}
        />
      </div>
    );
  }

  // VIEW: OFFICIAL 13-COLUMN PRINT FULL / SUMMARY REPORT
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
        {renderReportSwitcher()}

        <style>{`@media print { @page { size: landscape; margin: 8mm; } .sgpc-official-print-sheet { font-size: 9px !important; } }`}</style>
        <div className="sgpc-official-print-sheet bg-white text-slate-950 border border-slate-300 shadow-sm p-4 sm:p-6 overflow-x-auto print:border-none print:shadow-none print:p-0">
          <div className="text-center space-y-1 mb-4">
            <div className="text-xl sm:text-2xl font-serif font-black tracking-wide">ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫ਼ਤਹ ॥</div>
            <h2 className="text-base sm:text-xl font-black">{institutionDisplay}</h2>
            <h3 className="text-sm sm:text-base font-bold">ਬਜਟ ਸਾਲ {labels.reportTitleFY}</h3>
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
                <td colSpan={13} className="border border-slate-700 px-2 py-1 text-left uppercase tracking-wider">INCOME</td>
              </tr>
              {isFull
                ? getSubheadsByCategorySortedForPrint('INCOME', gridState.customSubheads).map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{sub.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{sub.namePa}</td>
                      {renderNumbers(computeSubheadColumns(gridState.entries[sub.id]))}
                    </tr>
                  ))
                : getHeadsByCategory('INCOME', gridState.customHeads).map((head) => (
                    <tr key={head.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{head.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{head.displayTitle}</td>
                      {renderNumbers(report.headTotals[head.id])}
                    </tr>
                  ))}
              <tr className="bg-slate-100 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">ਆਮਦਨ ਜੋੜ</td>
                {renderNumbers(report.incomeTotal, false, true)}
              </tr>
              <tr className="bg-rose-100 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">ਘਾਟਾ</td>
                {renderNumbers(report.deficit, true, true)}
              </tr>

              {/* P/L */}
              <tr className="bg-sky-50 font-black">
                <td colSpan={13} className="border border-slate-700 px-2 py-1 text-left uppercase tracking-wider">P/L</td>
              </tr>
              {isFull
                ? getSubheadsByCategorySortedForPrint('PL', gridState.customSubheads).map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{sub.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{sub.namePa}</td>
                      {renderNumbers(computeSubheadColumns(gridState.entries[sub.id]))}
                    </tr>
                  ))
                : getHeadsByCategory('PL', gridState.customHeads).map((head) => (
                    <tr key={head.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{head.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{head.displayTitle}</td>
                      {renderNumbers(report.headTotals[head.id])}
                    </tr>
                  ))}
              <tr className="bg-slate-100 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋ</td>
                {renderNumbers(report.plTotal, false, true)}
              </tr>
              <tr className="bg-amber-50 font-bold">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">ਸਹਾਇਤਾ ਦੇਣ ਤੋਂ ਬਾਅਦ ਘਾਟਾ</td>
                {renderNumbers(report.deficitAfterPL, false, true)}
              </tr>
              <tr className="bg-slate-200 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1.5 text-right">ਕੁੱਲ ਜੋੜ</td>
                {renderNumbers(report.incomeGrandTotal, false, true)}
              </tr>

              {/* EXPENSE */}
              <tr className="bg-sky-50 font-black">
                <td colSpan={13} className="border border-slate-700 px-2 py-1 text-left uppercase tracking-wider">EXPENSE</td>
              </tr>
              {isFull
                ? getSubheadsByCategorySortedForPrint('EXPENSE', gridState.customSubheads).map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{sub.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{sub.namePa}</td>
                      {renderNumbers(computeSubheadColumns(gridState.entries[sub.id]))}
                    </tr>
                  ))
                : getHeadsByCategory('EXPENSE', gridState.customHeads).map((head) => (
                    <tr key={head.id} className="hover:bg-slate-50">
                      <td className="border border-slate-700 px-1.5 py-1 text-center">{head.printSNo}</td>
                      <td className="border border-slate-700 px-2 py-1 font-medium">{head.displayTitle}</td>
                      {renderNumbers(report.headTotals[head.id])}
                    </tr>
                  ))}
              <tr className="bg-slate-100 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">ਜੋੜ</td>
                {renderNumbers(report.expenseTotal, false, true)}
              </tr>
              <tr className="bg-emerald-50 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1 text-right">ਬੱਚਤ</td>
                {renderNumbers(report.surplus, true, true)}
              </tr>
              <tr className="bg-slate-200 font-black">
                <td colSpan={2} className="border border-slate-700 px-2 py-1.5 text-right">ਕੁੱਲ ਜੋੜ</td>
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
            <span>Generated from SGPC Ledger · FY {labels.currentFY} · {allHeads.length} Heads · {allSubheads.length} Subheads</span>
          </div>
        </div>
      </div>
    );
  }

  // DEFAULT VIEW: OPTIMIZED 12-COLUMN CREATEGRID EDITOR
  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleImportExcel}
        className="hidden"
      />

      {/* Institute Header & Live Controls */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Budget Entries · Official SGPC CreateGrid
              </span>
              <Badge className="bg-[#0056a3] text-white text-[10px] font-bold">
                3 Categories · {allHeads.length} Heads · {allSubheads.length} Subheads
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
              FY {labels.currentFY} · Report Title: <span className="font-bold">ਬਜਟ ਸਾਲ {labels.reportTitleFY}</span> · Press <kbd className="rounded border px-1 font-mono text-[10px]">Enter</kbd> to jump down a column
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

            <Button size="sm" variant="outline" onClick={() => setIsAddHeadOpen(true)} className="h-8 text-xs font-bold gap-1 border-violet-300 text-violet-700 hover:bg-violet-50">
              <Plus className="w-3.5 h-3.5" /> Add Head / Group
            </Button>
            <Button size="sm" variant="outline" onClick={() => setIsAddSubOpen(true)} className="h-8 text-xs font-bold gap-1 border-sky-300 text-sky-700 hover:bg-sky-50">
              <Plus className="w-3.5 h-3.5" /> Add Subhead
            </Button>

            {canUnlockReadOnly && (
              <Button
                size="sm"
                variant={unlockHistoricalAndApproved ? 'destructive' : 'outline'}
                onClick={() => setUnlockHistoricalAndApproved((v) => !v)}
                className="h-8 text-xs font-bold gap-1.5"
              >
                {unlockHistoricalAndApproved ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {unlockHistoricalAndApproved ? 'Lock Hist./Approved' : 'Unlock Hist./Approved'}
              </Button>
            )}

            <Button size="sm" variant="outline" onClick={() => fileInputRef.current?.click()} className="h-8 text-xs font-bold gap-1.5">
              <Upload className="w-3.5 h-3.5 text-sky-600" /> Import Excel
            </Button>

            <Button size="sm" variant="outline" onClick={handlePullFromBudgetHeads} className="h-8 text-xs font-bold gap-1.5">
              <RefreshCw className="w-3.5 h-3.5 text-indigo-600" /> Sync from Builder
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
                {cat === 'ALL' ? `All (${catCounts.all})` : cat === 'INCOME' ? `ਆਮਦਨ (${catCounts.inc})` : cat === 'PL' ? `P/L (${catCounts.pl})` : `ਖਰਚ (${catCounts.exp})`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Exact 12-Column CreateGrid Table (Memoized Rows) */}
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
                const heads = getHeadsByCategory(cat.id, gridState.customHeads);
                return (
                  <React.Fragment key={cat.id}>
                    <tr className="bg-sky-100/90 dark:bg-sky-950/60 border-y border-sky-200 dark:border-sky-800">
                      <td colSpan={12} className="px-3 py-2 font-black text-slate-900 dark:text-sky-100 text-xs">
                        {cat.gridLabel}
                      </td>
                    </tr>
                    {heads.map((head) => {
                      const rows = subheadsByHead.get(head.id) || [];
                      if (rows.length === 0 && !head.isCustom) return null;
                      const collapsed = Boolean(collapsedHeads[head.id]);
                      return (
                        <React.Fragment key={head.id}>
                          <tr
                            onClick={() => toggleHeadCollapse(head.id)}
                            className="bg-slate-100/90 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-200/70 dark:hover:bg-slate-800"
                          >
                            <td colSpan={12} className="px-3 py-1.5 font-extrabold text-slate-800 dark:text-slate-100 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 flex-wrap">
                                  {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                  {head.displayTitle}
                                  <Badge variant="secondary" className="text-[9px] ml-1">{rows.length}</Badge>
                                  {head.isCustom && (
                                    <Badge variant="outline" className="text-[9px] border-violet-300 text-violet-700 bg-violet-50">
                                      Custom Head
                                    </Badge>
                                  )}
                                </span>
                                <span
                                  className="inline-flex items-center gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNewSubHeadId(head.id);
                                      setIsAddSubOpen(true);
                                    }}
                                    title={`Add subhead under ${head.titlePa}`}
                                    className="px-2 py-0.5 rounded text-[10px] font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-sky-700 dark:text-sky-300 hover:bg-sky-50"
                                  >
                                    + Subhead
                                  </button>
                                  {head.isCustom && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCustomHead(head.id, head.titlePa)}
                                      title="Delete custom head"
                                      className="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </span>
                              </div>
                            </td>
                          </tr>
                          {!collapsed &&
                            rows.map((sub) => (
                              <MemoSubheadRow
                                key={sub.id}
                                sub={sub}
                                raw={gridState.entries[sub.id]}
                                histRO={!unlockHistoricalAndApproved}
                                onCellChange={handleCellChange}
                                onDeleteCustom={handleDeleteCustomSubhead}
                              />
                            ))}
                        </React.Fragment>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bottom Action Bar */}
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
              variant="outline"
              onClick={() => setViewMode('group_summary')}
              className="h-9 text-xs font-bold gap-1.5"
            >
              <LayoutList className="w-3.5 h-3.5" />
              Group Summary
            </Button>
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

      {/* Live Group Summary Panel directly below CreateGrid */}
      <SgpcGroupSummaryPanel
        institutionName={institutionDisplay}
        labels={labels}
        report={report}
        groups={groupSummary}
        onPrint={() => setViewMode('group_summary')}
        onExportExcel={() => handleExportExcel('group')}
      />

      {/* Dialog: Add Custom Head / Group */}
      <Dialog open={isAddHeadOpen} onOpenChange={setIsAddHeadOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Custom Head / Group</DialogTitle>
            <DialogDescription>
              Create a new Head/Group under INCOME, P/L, or EXPENSE. It appears automatically in CreateGrid, Print Reports, Group Summary, and Excel exports.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddHeadSubmit} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Category</Label>
              <Select value={newHeadCat} onValueChange={(v) => setNewHeadCat(v as SgpcGridCategoryId)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="INCOME" className="text-xs">INCOME (ਆਮਦਨ)</SelectItem>
                  <SelectItem value="PL" className="text-xs">P/L (SGPC Financial Assistance)</SelectItem>
                  <SelectItem value="EXPENSE" className="text-xs">EXPENSE (ਖਰਚ)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Head Name (Punjabi / Primary) *</Label>
              <Input
                value={newHeadPa}
                onChange={(e) => setNewHeadPa(e.target.value)}
                placeholder="e.g. ਸੋਲਰ ਪੈਨਲ ਅਤੇ ਊਰਜਾ ਖਰਚ"
                className="h-9 text-xs"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">English Subtitle (Optional)</Label>
              <Input
                value={newHeadEn}
                onChange={(e) => setNewHeadEn(e.target.value)}
                placeholder="e.g. Solar & Energy Maintenance"
                className="h-9 text-xs"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsAddHeadOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" className="bg-[#0056a3] text-white">Add Head / Group</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Add Custom Subhead */}
      <Dialog open={isAddSubOpen} onOpenChange={setIsAddSubOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Custom Subhead</DialogTitle>
            <DialogDescription>
              Add a new line item under any built-in or custom Head/Group.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddSubheadSubmit} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Parent Head / Group</Label>
              <Select value={newSubHeadId} onValueChange={setNewSubHeadId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Select parent head" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {allHeads.map((h) => (
                    <SelectItem key={h.id} value={h.id} className="text-xs">
                      [{h.category}] {h.titlePa}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Subhead Name (Punjabi / Primary) *</Label>
              <Input
                value={newSubPa}
                onChange={(e) => setNewSubPa(e.target.value)}
                placeholder="e.g. ਸੋਲਰ ਬੈਟਰੀ ਮੁਰੰਮਤ"
                className="h-9 text-xs"
                required
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">English Description (Optional)</Label>
              <Input
                value={newSubEn}
                onChange={(e) => setNewSubEn(e.target.value)}
                placeholder="e.g. Solar Battery Repair"
                className="h-9 text-xs"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsAddSubOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" className="bg-[#0056a3] text-white">Add Subhead</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
