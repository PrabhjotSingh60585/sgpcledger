'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import {
  Sparkles,
  Calculator,
  Save,
  Download,
  Upload,
  RefreshCw,
  Lock,
  Unlock,
  Eye,
  Plus,
  Trash2,
  CheckCircle2,
  Layers,
  ArrowRight,
  TrendingUp,
  AlertCircle,
  RotateCcw,
  SlidersHorizontal,
  Languages,
  X,
  EyeOff,
  Send,
  Database,
  Maximize2,
  Minimize2,
  History,
  Undo2,
  Redo2
} from 'lucide-react';
import { BudgetDocument, BudgetHeadRow, BudgetCategory } from '@/types/budget-builder';
import { BudgetDemandCalculatorDialog } from '@/components/budgets/budget-demand-calculator-dialog';
import { recordBudgetCellHistory, getBudgetCellHistory } from '@/lib/budget-analytics';
import { cn } from '@/lib/utils';

export type BudgetHeadBoxKey = 'punjabiName' | 'englishName' | 'headCode' | 'subCategory' | 'notes';

export const BUDGET_HEAD_BOX_LABELS: Record<BudgetHeadBoxKey, { en: string; pa: string; placeholder: string }> = {
  punjabiName: { en: 'Punjabi Name', pa: 'ਪੰਜਾਬੀ ਨਾਮ', placeholder: 'ਨਾਮ ਖਾਤਾ (ਪੰਜਾਬੀ)' },
  englishName: { en: 'English Name', pa: 'ਅੰਗਰੇਜ਼ੀ ਨਾਮ', placeholder: 'Name (English)' },
  headCode: { en: 'Head Code', pa: 'ਕੋਡ', placeholder: 'Code (e.g. INC-01)' },
  subCategory: { en: 'Category', pa: 'ਕੈਟਾਗਰੀ', placeholder: 'Subcategory' },
  notes: { en: 'Notes / Remarks', pa: 'ਟਿੱਪਣੀ / ਨੋਟਸ', placeholder: 'Notes / remarks' },
};

const DEFAULT_VISIBLE_BOXES: Record<BudgetHeadBoxKey, boolean> = {
  punjabiName: true,
  englishName: true,
  headCode: true,
  subCategory: true,
  notes: true,
};

export type LanguageMode = 'both' | 'punjabi' | 'english' | 'custom';

interface BudgetBuilderGridProps {
  budget: BudgetDocument;
  onUpdateBudget: (updated: BudgetDocument) => void;
  onSave: () => void;
  onSendToAdmin?: () => void;
  onFetchActuals?: () => void;
  isSaving?: boolean;
  canManageLocks?: boolean;
  lockAdminId?: string;
}

export function BudgetBuilderGrid({
  budget,
  onUpdateBudget,
  onSave,
  onSendToAdmin,
  onFetchActuals,
  isSaving = false,
  canManageLocks = false,
  lockAdminId,
}: BudgetBuilderGridProps) {
  const isReadOnly = budget.status === 'APPROVED' || budget.status === 'ACTIVE' || budget.status === 'CLOSED';
  const historicalHeaders = budget.historicalYearHeaders && budget.historicalYearHeaders.length === 3
    ? budget.historicalYearHeaders
    : ['2022-23', '2023-24', '2024-25'];

  const [activeCategory, setActiveCategory] = React.useState<'all' | 'income' | 'pl_support' | 'expense'>('all');
  const [searchFilter, setSearchFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | 'with_values' | 'locked' | 'empty'>('all');
  const [isGridFullScreen, setIsGridFullScreen] = React.useState(false);
  const [headColWidth, setHeadColWidth] = React.useState<number>(275);
  const [rowDensity, setRowDensity] = React.useState<'compact' | 'normal'>('normal');
  const [isDemandCalcOpen, setIsDemandCalcOpen] = React.useState(false);
  const [demandCalcInitialHeadId, setDemandCalcInitialHeadId] = React.useState<string | undefined>(undefined);
  const [isHistoryOpen, setIsHistoryOpen] = React.useState(false);
  const [autoSavedAt, setAutoSavedAt] = React.useState<string>('');
  const [numericUndoStack, setNumericUndoStack] = React.useState<BudgetHeadRow[][]>([]);
  const [numericRedoStack, setNumericRedoStack] = React.useState<BudgetHeadRow[][]>([]);
  const lockedRows = budget.lockedRows || [];
  const lockedColumns = budget.lockedColumns || [];
  const isHeadLocked = (headId: string) => lockedRows.includes(headId);
  const isColumnLocked = (column: string) => lockedColumns.includes(column);

  // Auto-save draft snapshot locally whenever budget heads change in draft mode
  React.useEffect(() => {
    if (isReadOnly || typeof window === 'undefined') return;
    const t = window.setTimeout(() => {
      try {
        window.localStorage.setItem(
          `sgpc_budget_draft_autosave_${budget.budgetId}`,
          JSON.stringify({ savedAt: new Date().toISOString(), heads: budget.heads })
        );
        setAutoSavedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
      } catch {}
    }, 800);
    return () => window.clearTimeout(t);
  }, [budget.budgetId, budget.heads, isReadOnly]);

  const handleNumericUndo = () => {
    if (numericUndoStack.length === 0 || isReadOnly) return;
    const [prevHeads, ...rest] = numericUndoStack;
    setNumericRedoStack(r => [budget.heads, ...r.slice(0, 19)]);
    setNumericUndoStack(rest);
    onUpdateBudget({ ...budget, heads: prevHeads });
  };

  const handleNumericRedo = () => {
    if (numericRedoStack.length === 0 || isReadOnly) return;
    const [nextHeads, ...rest] = numericRedoStack;
    setNumericUndoStack(u => [budget.heads, ...u.slice(0, 19)]);
    setNumericRedoStack(rest);
    onUpdateBudget({ ...budget, heads: nextHeads });
  };

  // 5-Box Visibility & Language Selection State with Undo Stack
  const [visibleBoxes, setVisibleBoxes] = React.useState<Record<BudgetHeadBoxKey, boolean>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('sgpc_budget_builder_visible_boxes');
        if (saved) {
          const parsed = JSON.parse(saved);
          return { ...DEFAULT_VISIBLE_BOXES, ...parsed };
        }
      } catch (_) {}
    }
    return DEFAULT_VISIBLE_BOXES;
  });

  const [languageMode, setLanguageMode] = React.useState<LanguageMode>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('sgpc_budget_builder_language_mode');
        if (saved && (saved === 'both' || saved === 'punjabi' || saved === 'english' || saved === 'custom')) {
          return saved as LanguageMode;
        }
      } catch (_) {}
    }
    return 'both';
  });

  const [undoStack, setUndoStack] = React.useState<Array<{
    boxes: Record<BudgetHeadBoxKey, boolean>;
    langMode: LanguageMode;
    actionDescription: string;
  }>>([]);

  const visibleBoxCount = Object.values(visibleBoxes).filter(Boolean).length;
  const hiddenBoxKeys = (Object.keys(visibleBoxes) as BudgetHeadBoxKey[]).filter(k => !visibleBoxes[k]);

  const pushUndoState = (actionDescription: string) => {
    setUndoStack(prev => [{ boxes: { ...visibleBoxes }, langMode: languageMode, actionDescription }, ...prev.slice(0, 19)]);
  };

  // Dialog State: Manual Add Budget Head
  const [isAddHeadOpen, setIsAddHeadOpen] = React.useState(false);
  const [newHeadCategory, setNewHeadCategory] = React.useState<BudgetCategory>('expense');
  const [newHeadPunjabi, setNewHeadPunjabi] = React.useState('');
  const [newHeadEnglish, setNewHeadEnglish] = React.useState('');
  const [newHeadCode, setNewHeadCode] = React.useState('');
  const [newHeadSubCategory, setNewHeadSubCategory] = React.useState('');
  const [newHeadProposed, setNewHeadProposed] = React.useState<number | ''>('');
  const [newHeadApproved, setNewHeadApproved] = React.useState<number | ''>('');
  const [newHeadQ1, setNewHeadQ1] = React.useState<number | ''>('');
  const [newHeadQ2, setNewHeadQ2] = React.useState<number | ''>('');
  const [newHeadQ3, setNewHeadQ3] = React.useState<number | ''>('');
  const [newHeadQ4, setNewHeadQ4] = React.useState<number | ''>('');
  const [newHeadY1, setNewHeadY1] = React.useState<number | ''>('');
  const [newHeadY2, setNewHeadY2] = React.useState<number | ''>('');
  const [newHeadY3, setNewHeadY3] = React.useState<number | ''>('');
  const [newHeadNotes, setNewHeadNotes] = React.useState('');

  const handleOpenAddHeadModal = (category: BudgetCategory = 'expense') => {
    if (!canManageLocks) {
      return;
    }
    setNewHeadCategory(category);
    setNewHeadPunjabi('');
    setNewHeadEnglish('');
    setNewHeadCode('');
    setNewHeadSubCategory('');
    setNewHeadProposed('');
    setNewHeadApproved('');
    setNewHeadQ1('');
    setNewHeadQ2('');
    setNewHeadQ3('');
    setNewHeadQ4('');
    setNewHeadY1('');
    setNewHeadY2('');
    setNewHeadY3('');
    setNewHeadNotes('');
    setIsAddHeadOpen(true);
  };

  const handleSaveManualHead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageLocks) {
      return;
    }
    if (!newHeadPunjabi.trim() && !newHeadEnglish.trim()) {
      return;
    }
    const cleanId = `head_manual_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const hasExplicitQuarters = newHeadQ1 !== '' || newHeadQ2 !== '' || newHeadQ3 !== '' || newHeadQ4 !== '';
    const q1Val = newHeadQ1 === '' ? 0 : Number(newHeadQ1);
    const q2Val = newHeadQ2 === '' ? 0 : Number(newHeadQ2);
    const q3Val = newHeadQ3 === '' ? 0 : Number(newHeadQ3);
    const q4Val = newHeadQ4 === '' ? 0 : Number(newHeadQ4);
    const sumQuarters = q1Val + q2Val + q3Val + q4Val;
    const proposedVal = newHeadProposed === '' ? sumQuarters : Number(newHeadProposed);
    // Demand must never auto-populate approvedAmount unless Admin explicitly enters it
    const approvedVal = newHeadApproved === '' ? 0 : Number(newHeadApproved);

    const quarterSplitBase = Math.floor(proposedVal / 4);
    const newRow: BudgetHeadRow = {
      headId: cleanId,
      headCode: newHeadCode.trim() || `MAN-${budget.heads.length + 1}`,
      category: newHeadCategory,
      subCategory: newHeadSubCategory.trim() || 'Manual Entry',
      punjabiName: newHeadPunjabi.trim() || newHeadEnglish.trim(),
      englishName: newHeadEnglish.trim() || newHeadPunjabi.trim(),
      historicalYears: {
        [historicalHeaders[0]]: Number(newHeadY1) || 0,
        [historicalHeaders[1]]: Number(newHeadY2) || 0,
        [historicalHeaders[2]]: Number(newHeadY3) || 0,
      },
      q1: hasExplicitQuarters ? q1Val : quarterSplitBase,
      q2: hasExplicitQuarters ? q2Val : quarterSplitBase,
      q3: hasExplicitQuarters ? q3Val : quarterSplitBase,
      q4: hasExplicitQuarters ? q4Val : proposedVal - quarterSplitBase * 3,
      openingAmount: 0,
      proposedAmount: proposedVal,
      approvedAmount: approvedVal,
      demandNextYear: 0,
      notes: newHeadNotes.trim() || 'Manually added in Budget Builder',
      sortOrder: budget.heads.length + 1,
    };

    onUpdateBudget({
      ...budget,
      heads: [...budget.heads, newRow],
    });
    setIsAddHeadOpen(false);
  };

  const handleDeleteHead = (headId: string) => {
    if (!canManageLocks || isReadOnly || isHeadLocked(headId)) return;
    onUpdateBudget({
      ...budget,
      heads: budget.heads.filter(h => h.headId !== headId),
    });
  };

  const handleSetLanguageMode = (mode: 'both' | 'punjabi' | 'english') => {
    pushUndoState(`Switched to ${mode === 'both' ? 'Both Languages' : mode === 'punjabi' ? 'Punjabi Only' : 'English Only'}`);
    setLanguageMode(mode);

    const nextBoxes = { ...visibleBoxes };
    if (mode === 'punjabi') {
      nextBoxes.punjabiName = true;
      nextBoxes.englishName = false;
    } else if (mode === 'english') {
      nextBoxes.punjabiName = false;
      nextBoxes.englishName = true;
    } else {
      nextBoxes.punjabiName = true;
      nextBoxes.englishName = true;
    }

    setVisibleBoxes(nextBoxes);
    try {
      localStorage.setItem('sgpc_budget_builder_visible_boxes', JSON.stringify(nextBoxes));
      localStorage.setItem('sgpc_budget_builder_language_mode', mode);
    } catch (_) {}
  };

  const handleHideBox = (boxKey: BudgetHeadBoxKey, label?: string) => {
    // Prevent hiding all three primary identifiers
    if (boxKey === 'punjabiName' && !visibleBoxes.englishName && !visibleBoxes.headCode) {
      alert('At least one identifier (Punjabi name, English name, or Code) must remain visible.');
      return;
    }
    if (boxKey === 'englishName' && !visibleBoxes.punjabiName && !visibleBoxes.headCode) {
      alert('At least one identifier (Punjabi name, English name, or Code) must remain visible.');
      return;
    }

    const boxLabel = label || BUDGET_HEAD_BOX_LABELS[boxKey].en;
    pushUndoState(`Hidden ${boxLabel} box (${BUDGET_HEAD_BOX_LABELS[boxKey].pa})`);

    const nextBoxes = { ...visibleBoxes, [boxKey]: false };
    setVisibleBoxes(nextBoxes);

    let nextLang: LanguageMode = languageMode;
    if (!nextBoxes.englishName && nextBoxes.punjabiName) nextLang = 'punjabi';
    else if (!nextBoxes.punjabiName && nextBoxes.englishName) nextLang = 'english';
    else if (nextBoxes.punjabiName && nextBoxes.englishName) nextLang = 'both';
    else nextLang = 'custom';
    setLanguageMode(nextLang);

    try {
      localStorage.setItem('sgpc_budget_builder_visible_boxes', JSON.stringify(nextBoxes));
      localStorage.setItem('sgpc_budget_builder_language_mode', nextLang);
    } catch (_) {}
  };

  const handleToggleBox = (boxKey: BudgetHeadBoxKey) => {
    if (visibleBoxes[boxKey]) {
      handleHideBox(boxKey);
    } else {
      const boxLabel = BUDGET_HEAD_BOX_LABELS[boxKey].en;
      pushUndoState(`Restored ${boxLabel} box (${BUDGET_HEAD_BOX_LABELS[boxKey].pa})`);
      const nextBoxes = { ...visibleBoxes, [boxKey]: true };
      setVisibleBoxes(nextBoxes);

      let nextLang: LanguageMode = languageMode;
      if (nextBoxes.punjabiName && nextBoxes.englishName) nextLang = 'both';
      else if (nextBoxes.punjabiName && !nextBoxes.englishName) nextLang = 'punjabi';
      else if (!nextBoxes.punjabiName && nextBoxes.englishName) nextLang = 'english';
      setLanguageMode(nextLang);

      try {
        localStorage.setItem('sgpc_budget_builder_visible_boxes', JSON.stringify(nextBoxes));
        localStorage.setItem('sgpc_budget_builder_language_mode', nextLang);
      } catch (_) {}
    }
  };

  const handleUndoDelete = () => {
    if (undoStack.length === 0) return;
    const [top, ...rest] = undoStack;
    setVisibleBoxes(top.boxes);
    setLanguageMode(top.langMode);
    setUndoStack(rest);

    try {
      localStorage.setItem('sgpc_budget_builder_visible_boxes', JSON.stringify(top.boxes));
      localStorage.setItem('sgpc_budget_builder_language_mode', top.langMode);
    } catch (_) {}
  };

  const handleRestoreAllBoxes = () => {
    pushUndoState('Restored all 5 boxes to visible');
    const allBoxes: Record<BudgetHeadBoxKey, boolean> = {
      punjabiName: true,
      englishName: true,
      headCode: true,
      subCategory: true,
      notes: true,
    };
    setVisibleBoxes(allBoxes);
    setLanguageMode('both');

    try {
      localStorage.setItem('sgpc_budget_builder_visible_boxes', JSON.stringify(allBoxes));
      localStorage.setItem('sgpc_budget_builder_language_mode', 'both');
    } catch (_) {}
  };

  const toggleLock = (kind: 'row' | 'column', key: string) => {
    if (!canManageLocks || isReadOnly) return;
    const currentLocks = kind === 'row' ? lockedRows : lockedColumns;
    const nextLocks = currentLocks.includes(key)
      ? currentLocks.filter((item) => item !== key)
      : [...currentLocks, key];
    onUpdateBudget({
      ...budget,
      [kind === 'row' ? 'lockedRows' : 'lockedColumns']: nextLocks,
      lockedByAdminId: lockAdminId,
    });
  };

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

  const GRID_NUMERIC_COLUMNS = [
    'historicalY1',
    'historicalY2',
    'historicalY3',
    'q1',
    'q2',
    'q3',
    'q4',
    'proposedAmount',
    'approvedAmount',
    'demandNextYear',
  ] as const;

  type GridNumericField = typeof GRID_NUMERIC_COLUMNS[number];

  // Handle cell modification + Undo tracking + Change History Audit Trail
  const handleCellChange = (
    headId: string,
    field: keyof BudgetHeadRow | 'historicalY1' | 'historicalY2' | 'historicalY3',
    value: any
  ) => {
    const columnKey = field === 'historicalY1' || field === 'historicalY2' || field === 'historicalY3'
      ? field
      : String(field);
    if (isReadOnly || isHeadLocked(headId) || isColumnLocked(columnKey)) return;

    const existingHead = budget.heads.find(h => h.headId === headId);
    if (existingHead) {
      const prevVal =
        field === 'historicalY1' ? (existingHead.historicalYears[historicalHeaders[0]] || 0)
        : field === 'historicalY2' ? (existingHead.historicalYears[historicalHeaders[1]] || 0)
        : field === 'historicalY3' ? (existingHead.historicalYears[historicalHeaders[2]] || 0)
        : (existingHead as any)[field] ?? '';
      if (String(prevVal) !== String(value)) {
        setNumericUndoStack(prev => [budget.heads, ...prev.slice(0, 19)]);
        setNumericRedoStack([]);
        recordBudgetCellHistory({
          id: `chg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          budgetId: budget.budgetId,
          headId: existingHead.headId,
          headCode: existingHead.headCode,
          headName: existingHead.englishName || existingHead.punjabiName,
          field: String(field),
          previousValue: prevVal,
          modifiedValue: value,
          modifiedBy: budget.preparedBy || 'Accounts User',
          modifiedAt: new Date().toISOString(),
        });
      }
    }

    const updatedHeads = budget.heads.map(h => {
      if (h.headId !== headId) return h;

      if (field === 'englishName' || field === 'punjabiName' || field === 'headCode' || field === 'subCategory' || field === 'notes' || field === 'openingRemarks') {
        return { ...h, [field]: String(value) };
      }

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
      if (
        (field === 'q1' || field === 'q2' || field === 'q3' || field === 'q4') &&
        !isColumnLocked('proposedAmount') &&
        (!updatedRow.proposedAmount || updatedRow.proposedAmount === 0)
      ) {
        updatedRow.proposedAmount = totalQ;
      }

      return updatedRow;
    });

    onUpdateBudget({
      ...budget,
      heads: updatedHeads
    });
  };

  const handleSpreadsheetKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    displayedHeads: BudgetHeadRow[],
    rowIdx: number,
    colKey: GridNumericField
  ) => {
    const colIdx = GRID_NUMERIC_COLUMNS.indexOf(colKey);
    let nextRow = rowIdx;
    let nextCol = colIdx;

    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      nextRow = Math.min(displayedHeads.length - 1, rowIdx + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      nextRow = Math.max(0, rowIdx - 1);
    } else if (e.key === 'ArrowRight') {
      const input = e.currentTarget;
      if (input.selectionStart === input.value.length || !input.value) {
        e.preventDefault();
        nextCol = Math.min(GRID_NUMERIC_COLUMNS.length - 1, colIdx + 1);
      } else {
        return;
      }
    } else if (e.key === 'ArrowLeft') {
      const input = e.currentTarget;
      if (input.selectionStart === 0 || !input.value) {
        e.preventDefault();
        nextCol = Math.max(0, colIdx - 1);
      } else {
        return;
      }
    } else {
      return;
    }

    const targetHead = displayedHeads[nextRow];
    const targetCol = GRID_NUMERIC_COLUMNS[nextCol];
    if (!targetHead || !targetCol) return;
    const el = document.querySelector<HTMLInputElement>(`[data-cell-coord="${targetHead.headId}:${targetCol}"]`);
    if (el) {
      el.focus();
      el.select();
    }
  };

  const handleSpreadsheetPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    displayedHeads: BudgetHeadRow[],
    startRowIdx: number,
    startColKey: GridNumericField
  ) => {
    const text = e.clipboardData?.getData('text');
    if (!text || (!text.includes('\t') && !text.includes('\n'))) return;
    e.preventDefault();
    const startColIdx = GRID_NUMERIC_COLUMNS.indexOf(startColKey);
    const rows = text.trimEnd().split(/\r?\n/).map(line => line.split('\t'));
    setNumericUndoStack(prev => [budget.heads, ...prev.slice(0, 19)]);

    const updatesByHead = new Map<string, Partial<Record<GridNumericField, number>>>();
    rows.forEach((cols, rOffset) => {
      const targetHead = displayedHeads[startRowIdx + rOffset];
      if (!targetHead || isHeadLocked(targetHead.headId)) return;
      cols.forEach((rawCell, cOffset) => {
        const colKey = GRID_NUMERIC_COLUMNS[startColIdx + cOffset];
        if (!colKey || isColumnLocked(colKey)) return;
        const parsed = Number(String(rawCell).replace(/[₹,\s]/g, ''));
        if (!Number.isFinite(parsed) || parsed < 0) return;
        const cur = updatesByHead.get(targetHead.headId) || {};
        cur[colKey] = parsed;
        updatesByHead.set(targetHead.headId, cur);
      });
    });

    const updatedHeads = budget.heads.map(h => {
      const patch = updatesByHead.get(h.headId);
      if (!patch) return h;
      const nextHist = { ...h.historicalYears };
      if (patch.historicalY1 !== undefined) nextHist[historicalHeaders[0]] = patch.historicalY1;
      if (patch.historicalY2 !== undefined) nextHist[historicalHeaders[1]] = patch.historicalY2;
      if (patch.historicalY3 !== undefined) nextHist[historicalHeaders[2]] = patch.historicalY3;
      return {
        ...h,
        historicalYears: nextHist,
        q1: patch.q1 ?? h.q1,
        q2: patch.q2 ?? h.q2,
        q3: patch.q3 ?? h.q3,
        q4: patch.q4 ?? h.q4,
        proposedAmount: patch.proposedAmount ?? h.proposedAmount,
        approvedAmount: patch.approvedAmount ?? h.approvedAmount,
        demandNextYear: patch.demandNextYear ?? h.demandNextYear,
      };
    });

    onUpdateBudget({ ...budget, heads: updatedHeads });
  };

  // Quick Distribute FY Target to Q1-Q4 (25% each)
  const handleDistributeEqually = (headId: string) => {
    if (isReadOnly || isHeadLocked(headId) || ['q1', 'q2', 'q3', 'q4'].some(isColumnLocked)) return;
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
    let y1 = 0, y2 = 0, y3 = 0, q1 = 0, q2 = 0, q3 = 0, q4 = 0, proposed = 0, approved = 0, demand = 0;
    heads.forEach(h => {
      y1 += h.historicalYears[historicalHeaders[0]] || 0;
      y2 += h.historicalYears[historicalHeaders[1]] || 0;
      y3 += h.historicalYears[historicalHeaders[2]] || 0;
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
    return { y1, y2, y3, q1, q2, q3, q1q2q3, q4, fyTotal, proposed, approved, demand };
  };

  const incomeTotals = React.useMemo(() => calculateTotals(incomeHeads), [incomeHeads, historicalHeaders]);
  const plTotals = React.useMemo(() => calculateTotals(plHeads), [plHeads, historicalHeaders]);
  const expenseTotals = React.useMemo(() => calculateTotals(expenseHeads), [expenseHeads, historicalHeaders]);

  const totalAvailableFunds = incomeTotals.fyTotal + plTotals.fyTotal;
  const netSurplusDeficit = totalAvailableFunds - expenseTotals.fyTotal;

  // Filter rows by search & status
  const filterRows = (heads: BudgetHeadRow[]) => {
    return heads.filter(h => {
      if (searchFilter.trim()) {
        const query = searchFilter.toLowerCase();
        const match =
          h.punjabiName.toLowerCase().includes(query) ||
          h.englishName.toLowerCase().includes(query) ||
          h.headCode.toLowerCase().includes(query) ||
          (h.subCategory || '').toLowerCase().includes(query);
        if (!match) return false;
      }
      if (statusFilter === 'locked') return isHeadLocked(h.headId);
      const totalAmt = (Number(h.q1) || 0) + (Number(h.q2) || 0) + (Number(h.q3) || 0) + (Number(h.q4) || 0) + (Number(h.proposedAmount) || 0) + (Number(h.approvedAmount) || 0) + (Number(h.demandNextYear) || 0);
      if (statusFilter === 'with_values') return totalAmt > 0;
      if (statusFilter === 'empty') return totalAmt === 0;
      return true;
    });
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

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-auto max-h-[68vh] shadow-sm">
          <Table className="text-xs min-w-max border-separate border-spacing-0">
            <TableHeader className="bg-slate-100 dark:bg-slate-900 sticky top-0 z-30 shadow-xs">
              <TableRow className="divide-x divide-slate-200 dark:divide-slate-800">
                <TableHead className="w-12 min-w-[48px] text-center font-bold sticky left-0 z-40 bg-slate-100 dark:bg-slate-900">S.No</TableHead>
                <TableHead style={{ minWidth: `${headColWidth}px`, width: `${headColWidth}px` }} className="font-bold sticky left-12 z-40 bg-slate-100 dark:bg-slate-900 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate">Head (ਖਾਤਾ)</span>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-5 w-5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          title="Customise 5 Boxes (ਖਾਨੇ ਚੁਣੋ)"
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-60 text-xs">
                        <DropdownMenuLabel className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          Customise Head Boxes ({visibleBoxCount}/5)
                        </DropdownMenuLabel>
                        <DropdownMenuCheckboxItem
                          checked={visibleBoxes.punjabiName}
                          onCheckedChange={() => handleToggleBox('punjabiName')}
                        >
                          1. ਪੰਜਾਬੀ ਨਾਮ (Punjabi Name)
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuCheckboxItem
                          checked={visibleBoxes.englishName}
                          onCheckedChange={() => handleToggleBox('englishName')}
                        >
                          2. English Name
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuCheckboxItem
                          checked={visibleBoxes.headCode}
                          onCheckedChange={() => handleToggleBox('headCode')}
                        >
                          3. Head Code (ਕੋਡ)
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuCheckboxItem
                          checked={visibleBoxes.subCategory}
                          onCheckedChange={() => handleToggleBox('subCategory')}
                        >
                          4. Category (ਕੈਟਾਗਰੀ)
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuCheckboxItem
                          checked={visibleBoxes.notes}
                          onCheckedChange={() => handleToggleBox('notes')}
                        >
                          5. Notes / Remarks (ਟਿੱਪਣੀ)
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuSeparator />
                        {hiddenBoxKeys.length > 0 && (
                          <DropdownMenuItem onClick={handleRestoreAllBoxes} className="font-bold text-brand-600 cursor-pointer">
                            Restore All 5 Boxes (ਸਾਰੇ 5 ਖਾਨੇ ਦਿਖਾਓ)
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableHead>
                {([
                  [historicalHeaders[0], 'historicalY1'],
                  [historicalHeaders[1], 'historicalY2'],
                  [historicalHeaders[2], 'historicalY3'],
                  ['Q1 (Apr–Jun)', 'q1'],
                  ['Q2 (Jul–Sep)', 'q2'],
                  ['Q3 (Oct–Dec)', 'q3'],
                ] as const).map(([label, column]) => (
                  <TableHead key={column} className="min-w-[120px] whitespace-nowrap text-right font-medium text-muted-foreground">
                    <span>{label}</span>
                    {canManageLocks && !isReadOnly && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="ml-1 h-5 w-5"
                        title={`${isColumnLocked(column) ? 'Unlock' : 'Lock'} ${label} column`}
                        aria-label={`${isColumnLocked(column) ? 'Unlock' : 'Lock'} ${label} column`}
                        onClick={() => toggleLock('column', column)}
                      >
                        {isColumnLocked(column) ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                      </Button>
                    )}
                  </TableHead>
                ))}
                <TableHead className="min-w-[130px] whitespace-nowrap text-right font-black text-purple-700 dark:text-purple-400 bg-purple-50/50 dark:bg-purple-950/30">
                  Q1+Q2+Q3 (Auto)
                </TableHead>
                <TableHead className="min-w-[120px] whitespace-nowrap text-right font-bold text-indigo-700 dark:text-indigo-400">
                  Q4 (Jan–Mar)
                  {canManageLocks && !isReadOnly && (
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="ml-1 h-5 w-5"
                      title={`${isColumnLocked('q4') ? 'Unlock' : 'Lock'} Q4 column`}
                      aria-label={`${isColumnLocked('q4') ? 'Unlock' : 'Lock'} Q4 column`}
                      onClick={() => toggleLock('column', 'q4')}
                    >
                      {isColumnLocked('q4') ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    </Button>
                  )}
                </TableHead>
                <TableHead className="min-w-[130px] whitespace-nowrap text-right font-black text-emerald-800 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/40">
                  FY Total (Auto)
                </TableHead>
                {([
                  ['Proposed Budget', 'proposedAmount'],
                  ['Approved Budget', 'approvedAmount'],
                  ['Demand', 'demandNextYear'],
                ] as const).map(([label, column]) => (
                  <TableHead key={column} className="min-w-[125px] whitespace-nowrap text-right font-medium text-muted-foreground">
                    <span>{label}</span>
                    {canManageLocks && !isReadOnly && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="ml-1 h-5 w-5"
                        title={`${isColumnLocked(column) ? 'Unlock' : 'Lock'} ${label} column`}
                        aria-label={`${isColumnLocked(column) ? 'Unlock' : 'Lock'} ${label} column`}
                        onClick={() => toggleLock('column', column)}
                      >
                        {isColumnLocked(column) ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                      </Button>
                    )}
                  </TableHead>
                ))}
                {!isReadOnly && <TableHead className="w-16 text-center">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
              {displayedHeads.map((h, rowIndex) => {
                const y1 = h.historicalYears[historicalHeaders[0]] || 0;
                const y2 = h.historicalYears[historicalHeaders[1]] || 0;
                const y3 = h.historicalYears[historicalHeaders[2]] || 0;
                const q1 = Number(h.q1) || 0;
                const q2 = Number(h.q2) || 0;
                const q3 = Number(h.q3) || 0;
                const q1q2q3 = q1 + q2 + q3;
                const q4 = Number(h.q4) || 0;
                const fyTotal = q1q2q3 + q4;
                const rowLocked = isHeadLocked(h.headId);

                return (
                  <TableRow key={h.headId} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/60 divide-x divide-slate-100 dark:divide-slate-800">
                    <TableCell className={cn('text-center font-mono font-medium text-muted-foreground sticky left-0 z-20 bg-white dark:bg-slate-950 w-12 min-w-[48px]', rowDensity === 'compact' ? 'py-1' : 'py-2')}>{h.sortOrder}</TableCell>
                    
                    {/* Frozen Budget Head Cell with 5 Modular Boxes (Hide / Delete / Language View) */}
                    <TableCell style={{ minWidth: `${headColWidth}px`, width: `${headColWidth}px` }} className={cn('font-medium px-2 sticky left-12 z-20 bg-white dark:bg-slate-950 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.06)]', rowDensity === 'compact' ? 'py-1' : 'py-1.5')}>
                      <div className="flex w-full min-w-0 flex-col gap-1">
                        
                        {/* Box 1: Punjabi Name */}
                        {visibleBoxes.punjabiName && (
                          <div className="group/box relative flex items-center min-w-0">
                            {isReadOnly || rowLocked || isColumnLocked('punjabiName') ? (
                              <span className="font-semibold text-slate-900 dark:text-slate-100 flex-1 truncate text-xs" title={h.punjabiName}>{h.punjabiName}</span>
                            ) : (
                              <Input
                                aria-label={`Punjabi budget head ${h.headCode}`}
                                value={h.punjabiName || ''}
                                onChange={e => handleCellChange(h.headId, 'punjabiName', e.target.value)}
                                className="h-7 text-xs font-semibold px-1.5 pr-5 w-full"
                                placeholder={BUDGET_HEAD_BOX_LABELS.punjabiName.placeholder}
                              />
                            )}
                            {!isReadOnly && !rowLocked && (
                              <button
                                type="button"
                                onClick={() => handleHideBox('punjabiName', 'ਪੰਜਾਬੀ ਨਾਮ')}
                                title="Hide Punjabi box (ਪੰਜਾਬੀ ਖਾਨਾ ਲੁਕਾਓ)"
                                className="opacity-0 group-hover/box:opacity-100 transition-opacity absolute right-1 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}

                        {/* Box 2: English Name */}
                        {visibleBoxes.englishName && (
                          <div className="group/box relative flex items-center min-w-0">
                            {isReadOnly || rowLocked || isColumnLocked('englishName') ? (
                              <span className="text-[10px] text-muted-foreground flex-1 truncate" title={h.englishName}>{h.englishName}</span>
                            ) : (
                              <Input
                                aria-label={`English budget head ${h.headCode}`}
                                value={h.englishName || ''}
                                onChange={e => handleCellChange(h.headId, 'englishName', e.target.value)}
                                className="h-7 text-[10px] px-1.5 pr-5 w-full"
                                placeholder={BUDGET_HEAD_BOX_LABELS.englishName.placeholder}
                              />
                            )}
                            {!isReadOnly && !rowLocked && (
                              <button
                                type="button"
                                onClick={() => handleHideBox('englishName', 'English Name')}
                                title="Hide English box (ਅੰਗਰੇਜ਼ੀ ਖਾਨਾ ਲੁਕਾਓ)"
                                className="opacity-0 group-hover/box:opacity-100 transition-opacity absolute right-1 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}

                        {/* Box 3: Head Code */}
                        {visibleBoxes.headCode && (
                          <div className="group/box relative flex items-center min-w-0">
                            {isReadOnly || rowLocked || isColumnLocked('headCode') ? (
                              <span className="text-[10px] font-mono text-muted-foreground flex-1 truncate">Code: {h.headCode}</span>
                            ) : (
                              <Input
                                aria-label={`Budget head code ${h.headCode}`}
                                value={h.headCode || ''}
                                onChange={e => handleCellChange(h.headId, 'headCode', e.target.value)}
                                className="h-7 text-[10px] font-mono px-1.5 pr-5 w-full"
                                placeholder={BUDGET_HEAD_BOX_LABELS.headCode.placeholder}
                              />
                            )}
                            {!isReadOnly && !rowLocked && (
                              <button
                                type="button"
                                onClick={() => handleHideBox('headCode', 'Head Code')}
                                title="Hide Head Code box (ਕੋਡ ਖਾਨਾ ਲੁਕਾਓ)"
                                className="opacity-0 group-hover/box:opacity-100 transition-opacity absolute right-1 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}

                        {/* Box 4: Subcategory */}
                        {visibleBoxes.subCategory && (
                          <div className="group/box relative flex items-center min-w-0">
                            {isReadOnly || rowLocked || isColumnLocked('subCategory') ? (
                              <span className="text-[10px] text-muted-foreground flex-1 truncate" title={h.subCategory || '—'}>Cat: {h.subCategory || '—'}</span>
                            ) : (
                              <Input
                                aria-label={`Subcategory for ${h.headCode}`}
                                value={h.subCategory || ''}
                                onChange={e => handleCellChange(h.headId, 'subCategory', e.target.value)}
                                placeholder={BUDGET_HEAD_BOX_LABELS.subCategory.placeholder}
                                className="h-7 text-[10px] px-1.5 pr-5 w-full"
                              />
                            )}
                            {!isReadOnly && !rowLocked && (
                              <button
                                type="button"
                                onClick={() => handleHideBox('subCategory', 'Category')}
                                title="Hide Category box (ਕੈਟਾਗਰੀ ਖਾਨਾ ਲੁਕਾਓ)"
                                className="opacity-0 group-hover/box:opacity-100 transition-opacity absolute right-1 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}

                        {/* Box 5: Notes */}
                        {visibleBoxes.notes && (
                          <div className="group/box relative flex items-center min-w-0">
                            {isReadOnly || rowLocked || isColumnLocked('notes') ? (
                              h.notes ? <span className="text-[10px] text-muted-foreground flex-1 truncate" title={h.notes}>Note: {h.notes}</span> : null
                            ) : (
                              <Input
                                aria-label={`Notes for ${h.headCode}`}
                                value={h.notes || ''}
                                onChange={e => handleCellChange(h.headId, 'notes', e.target.value)}
                                placeholder={BUDGET_HEAD_BOX_LABELS.notes.placeholder}
                                className="h-7 text-[10px] px-1.5 pr-5 w-full"
                              />
                            )}
                            {!isReadOnly && !rowLocked && (
                              <button
                                type="button"
                                onClick={() => handleHideBox('notes', 'Notes')}
                                title="Hide Notes box (ਟਿੱਪਣੀ ਖਾਨਾ ਲੁਕਾਓ)"
                                className="opacity-0 group-hover/box:opacity-100 transition-opacity absolute right-1 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}

                        {/* Quick inline restore helper if any boxes are hidden */}
                        {hiddenBoxKeys.length > 0 && (
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              onClick={handleRestoreAllBoxes}
                              className="text-[9px] text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-0.5 font-medium truncate"
                              title={`Click to show ${hiddenBoxKeys.map(k => BUDGET_HEAD_BOX_LABELS[k].en).join(', ')}`}
                            >
                              <RotateCcw className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">Restore ({hiddenBoxKeys.length})</span>
                            </button>
                          </div>
                        )}

                      </div>
                    </TableCell>

                    {/* Historical Years (Excel Navigation + Paste) */}
                    {([
                      ['historicalY1', y1],
                      ['historicalY2', y2],
                      ['historicalY3', y3],
                    ] as const).map(([colKey, cellVal]) => (
                      <TableCell key={colKey} className="w-[145px] min-w-[145px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">
                        {isReadOnly || rowLocked || isColumnLocked(colKey) ? (
                          <span title="Locked / Read-Only Historical Actual">{cellVal ? cellVal.toLocaleString('en-IN') : '-'}</span>
                        ) : (
                          <Input
                            type="number"
                            data-cell-coord={`${h.headId}:${colKey}`}
                            value={cellVal || ''}
                            placeholder="0"
                            onChange={e => handleCellChange(h.headId, colKey, e.target.value)}
                            onKeyDown={e => handleSpreadsheetKeyDown(e, displayedHeads, rowIndex, colKey)}
                            onPaste={e => handleSpreadsheetPaste(e, displayedHeads, rowIndex, colKey)}
                            className="h-7 text-right text-xs font-mono px-1.5"
                          />
                        )}
                      </TableCell>
                    ))}

                    {/* Q1–Q3 */}
                    {([
                      ['q1', q1],
                      ['q2', q2],
                      ['q3', q3],
                    ] as const).map(([colKey, cellVal]) => (
                      <TableCell key={colKey} className="w-[145px] min-w-[145px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">
                        {isReadOnly || rowLocked || isColumnLocked(colKey) ? (
                          <span>{cellVal ? cellVal.toLocaleString('en-IN') : '-'}</span>
                        ) : (
                          <Input
                            type="number"
                            data-cell-coord={`${h.headId}:${colKey}`}
                            value={cellVal || ''}
                            placeholder="0"
                            onChange={e => handleCellChange(h.headId, colKey, e.target.value)}
                            onKeyDown={e => handleSpreadsheetKeyDown(e, displayedHeads, rowIndex, colKey)}
                            onPaste={e => handleSpreadsheetPaste(e, displayedHeads, rowIndex, colKey)}
                            className="h-7 text-right text-xs font-mono px-1.5 font-medium"
                          />
                        )}
                      </TableCell>
                    ))}

                    {/* Q1+Q2+Q3 (Auto Calculated Formula) */}
                    <TableCell className="w-[160px] min-w-[160px] whitespace-nowrap text-right font-mono font-bold text-purple-900 dark:text-purple-300 bg-purple-50/40 dark:bg-purple-950/20 px-2" title="Formula: Q1 + Q2 + Q3">
                      ₹{q1q2q3.toLocaleString('en-IN')}
                    </TableCell>

                    {/* Q4 */}
                    <TableCell className="w-[145px] min-w-[145px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">
                      {isReadOnly || rowLocked || isColumnLocked('q4') ? (
                        <span>{q4 ? q4.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          data-cell-coord={`${h.headId}:q4`}
                          value={q4 || ''}
                          placeholder="0"
                          onChange={e => handleCellChange(h.headId, 'q4', e.target.value)}
                          onKeyDown={e => handleSpreadsheetKeyDown(e, displayedHeads, rowIndex, 'q4')}
                          onPaste={e => handleSpreadsheetPaste(e, displayedHeads, rowIndex, 'q4')}
                          className="h-7 text-right text-xs font-mono px-1.5 font-medium"
                        />
                      )}
                    </TableCell>

                    {/* FY Total (Auto Calculated Formula: Q1+Q2+Q3+Q4) */}
                    <TableCell className="w-[160px] min-w-[160px] whitespace-nowrap text-right font-mono font-black text-emerald-800 dark:text-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/30 px-2" title="Formula: Q1 + Q2 + Q3 + Q4">
                      ₹{fyTotal.toLocaleString('en-IN')}
                    </TableCell>

                    {/* Proposed Budget */}
                    <TableCell className="w-[155px] min-w-[155px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">
                      {isReadOnly || rowLocked || isColumnLocked('proposedAmount') ? (
                        <span className="font-semibold text-amber-800 dark:text-amber-300">{h.proposedAmount ? h.proposedAmount.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          data-cell-coord={`${h.headId}:proposedAmount`}
                          value={h.proposedAmount || ''}
                          placeholder={String(fyTotal || 0)}
                          onChange={e => handleCellChange(h.headId, 'proposedAmount', e.target.value)}
                          onKeyDown={e => handleSpreadsheetKeyDown(e, displayedHeads, rowIndex, 'proposedAmount')}
                          onPaste={e => handleSpreadsheetPaste(e, displayedHeads, rowIndex, 'proposedAmount')}
                          className="h-7 text-right text-xs font-mono px-1.5 font-semibold text-amber-900 dark:text-amber-200 border-amber-200"
                        />
                      )}
                    </TableCell>

                    {/* Approved Budget */}
                    <TableCell className="w-[155px] min-w-[155px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1 bg-sky-50/30 dark:bg-sky-950/10">
                      {isReadOnly || rowLocked || isColumnLocked('approvedAmount') ? (
                        <span className="font-bold text-sky-800 dark:text-sky-300">{h.approvedAmount ? h.approvedAmount.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <Input
                          type="number"
                          data-cell-coord={`${h.headId}:approvedAmount`}
                          value={h.approvedAmount || ''}
                          placeholder={String(h.proposedAmount || fyTotal || 0)}
                          onChange={e => handleCellChange(h.headId, 'approvedAmount', e.target.value)}
                          onKeyDown={e => handleSpreadsheetKeyDown(e, displayedHeads, rowIndex, 'approvedAmount')}
                          onPaste={e => handleSpreadsheetPaste(e, displayedHeads, rowIndex, 'approvedAmount')}
                          className="h-7 text-right text-xs font-mono px-1.5 font-bold text-sky-900 dark:text-sky-200 border-sky-200"
                        />
                      )}
                    </TableCell>

                    {/* Demand Next Year (supports Demand Calculator + Excel navigation) */}
                    <TableCell className="w-[165px] min-w-[165px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">
                      {isReadOnly || rowLocked || isColumnLocked('demandNextYear') ? (
                        <span>{h.demandNextYear ? h.demandNextYear.toLocaleString('en-IN') : '-'}</span>
                      ) : (
                        <div className="flex items-center gap-1">
                          <Input
                            type="number"
                            data-cell-coord={`${h.headId}:demandNextYear`}
                            value={h.demandNextYear || ''}
                            placeholder="0"
                            onChange={e => handleCellChange(h.headId, 'demandNextYear', e.target.value)}
                            onKeyDown={e => handleSpreadsheetKeyDown(e, displayedHeads, rowIndex, 'demandNextYear')}
                            onPaste={e => handleSpreadsheetPaste(e, displayedHeads, rowIndex, 'demandNextYear')}
                            className="h-7 text-right text-xs font-mono px-1.5"
                          />
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 shrink-0 text-indigo-600 hover:bg-indigo-50"
                            title="Calculate Next FY Demand for this head"
                            onClick={() => {
                              setDemandCalcInitialHeadId(h.headId);
                              setIsDemandCalcOpen(true);
                            }}
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </TableCell>

                    {!isReadOnly && (
                      <TableCell className="text-center p-1">
                        <div className="flex items-center justify-center">
                          {canManageLocks && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-6 w-6"
                              title={`${rowLocked ? 'Unlock' : 'Lock'} this budget row`}
                              aria-label={`${rowLocked ? 'Unlock' : 'Lock'} this budget row`}
                              onClick={() => toggleLock('row', h.headId)}
                            >
                              {rowLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                            </Button>
                          )}
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-muted-foreground hover:text-slate-900 dark:hover:text-slate-100"
                            onClick={() => handleDistributeEqually(h.headId)}
                            disabled={rowLocked || ['q1', 'q2', 'q3', 'q4'].some(isColumnLocked)}
                            title="Distribute 25% each to Q1-Q4"
                          >
                            <Calculator className="w-3 h-3" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 text-rose-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            onClick={() => handleDeleteHead(h.headId)}
                            disabled={rowLocked}
                            title="Delete this budget head"
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}

              {/* Frozen Subtotal Summary Row */}
              <TableRow className="bg-slate-100/95 dark:bg-slate-900/95 font-bold border-t-2 border-slate-300 dark:border-slate-700 divide-x divide-slate-200 dark:divide-slate-800">
                <TableCell className="text-center sticky left-0 z-20 bg-slate-100 dark:bg-slate-900 w-12 min-w-[48px]"></TableCell>
                <TableCell style={{ minWidth: `${headColWidth}px`, width: `${headColWidth}px` }} className="font-bold text-slate-800 dark:text-slate-200 px-2 truncate sticky left-12 z-20 bg-slate-100 dark:bg-slate-900 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]" title={`TOTAL: ${punjabiTitle} (${title})`}>
                  TOTAL: {punjabiTitle} ({title})
                </TableCell>
                <TableCell className="w-[145px] min-w-[145px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">₹{totals.y1.toLocaleString('en-IN')}</TableCell>
                <TableCell className="w-[145px] min-w-[145px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">₹{totals.y2.toLocaleString('en-IN')}</TableCell>
                <TableCell className="w-[145px] min-w-[145px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">₹{totals.y3.toLocaleString('en-IN')}</TableCell>
                <TableCell className="w-[145px] min-w-[145px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">₹{totals.q1.toLocaleString('en-IN')}</TableCell>
                <TableCell className="w-[145px] min-w-[145px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">₹{totals.q2.toLocaleString('en-IN')}</TableCell>
                <TableCell className="w-[145px] min-w-[145px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">₹{totals.q3.toLocaleString('en-IN')}</TableCell>
                <TableCell className="w-[160px] min-w-[160px] whitespace-nowrap text-right font-mono text-purple-900 dark:text-purple-300 bg-purple-100/60 dark:bg-purple-950/40 px-2">
                  ₹{totals.q1q2q3.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="w-[145px] min-w-[145px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">₹{totals.q4.toLocaleString('en-IN')}</TableCell>
                <TableCell className="w-[160px] min-w-[160px] whitespace-nowrap text-right font-mono text-emerald-900 dark:text-emerald-300 bg-emerald-100/70 dark:bg-emerald-950/50 px-2 font-black">
                  ₹{totals.fyTotal.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="w-[155px] min-w-[155px] whitespace-nowrap text-right font-mono text-amber-900 dark:text-amber-300 px-2 py-1 font-semibold">
                  ₹{totals.proposed.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="w-[155px] min-w-[155px] whitespace-nowrap text-right font-mono text-sky-900 dark:text-sky-300 px-2 py-1 font-bold bg-sky-100/50 dark:bg-sky-950/30">
                  ₹{totals.approved.toLocaleString('en-IN')}
                </TableCell>
                <TableCell className="w-[155px] min-w-[155px] whitespace-nowrap text-right font-mono tabular-nums px-2 py-1">₹{totals.demand.toLocaleString('en-IN')}</TableCell>
                {!isReadOnly && <TableCell></TableCell>}
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </div>
    );
  };

  return (
    <div className={cn(
      'space-y-6',
      isGridFullScreen && 'fixed inset-0 z-50 h-[100dvh] w-screen overflow-y-auto bg-slate-50 dark:bg-slate-950 p-4 sm:p-6'
    )}>
      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
              2. SGPC Ledger Financial Support (P/L)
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
              {netSurplusDeficit >= 0 ? 'Available surplus funds balanced' : 'Requires SGPC Ledger central grant assistance'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Control Bar & Excel-like Spreadsheet Toolbar */}
      <div className="space-y-2">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button size="sm" variant={activeCategory === 'all' ? 'default' : 'outline'} className="text-xs h-8 font-semibold" onClick={() => setActiveCategory('all')}>
              All Sections ({budget.heads.length})
            </Button>
            <Button size="sm" variant={activeCategory === 'income' ? 'default' : 'outline'} className="text-xs h-8" onClick={() => setActiveCategory('income')}>
              1. Income ({incomeHeads.length})
            </Button>
            <Button size="sm" variant={activeCategory === 'pl_support' ? 'default' : 'outline'} className="text-xs h-8" onClick={() => setActiveCategory('pl_support')}>
              2. P/L Support ({plHeads.length})
            </Button>
            <Button size="sm" variant={activeCategory === 'expense' ? 'default' : 'outline'} className="text-xs h-8" onClick={() => setActiveCategory('expense')}>
              3. Expenses ({expenseHeads.length})
            </Button>
            <select
              aria-label="Filter rows by status"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as any)}
              className="h-8 rounded-lg border border-input bg-slate-50 px-2 text-xs font-bold"
            >
              <option value="all">Filter: All Heads</option>
              <option value="with_values">With Amounts</option>
              <option value="empty">Zero / Empty</option>
              <option value="locked">Locked Rows</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <Input
              placeholder="Search Punjabi / English / Code..."
              value={searchFilter}
              onChange={e => setSearchFilter(e.target.value)}
              className="h-8 text-xs w-44 sm:w-52"
            />

            {!isReadOnly && (
              <>
                <Button type="button" size="sm" variant="outline" onClick={handleNumericUndo} disabled={numericUndoStack.length === 0} title="Undo cell edit" className="h-8 px-2 text-xs gap-1">
                  <Undo2 className="w-3.5 h-3.5" />
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={handleNumericRedo} disabled={numericRedoStack.length === 0} title="Redo cell edit" className="h-8 px-2 text-xs gap-1">
                  <Redo2 className="w-3.5 h-3.5" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setDemandCalcInitialHeadId(undefined);
                    setIsDemandCalcOpen(true);
                  }}
                  className="gap-1 bg-indigo-50 border-indigo-200 text-indigo-800 hover:bg-indigo-100 text-xs h-8 font-bold"
                >
                  <Calculator className="w-3.5 h-3.5" />
                  Demand Calculator
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleOpenAddHeadModal(activeCategory === 'all' ? 'expense' : activeCategory)}
                  className="gap-1 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs h-8 font-semibold shadow-sm hover:bg-slate-100"
                >
                  <Plus className="w-3.5 h-3.5 text-blue-600" />
                  Add Head
                </Button>

                {onFetchActuals && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onFetchActuals}
                    className="gap-1 bg-white dark:bg-slate-900 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 text-xs h-8 font-semibold shadow-sm hover:bg-indigo-50"
                    title="Fetch and populate actual figures from verified financial transactions"
                  >
                    <Database className="w-3.5 h-3.5 text-indigo-600" />
                    Fetch Data
                  </Button>
                )}

                <Button
                  onClick={onSave}
                  disabled={isSaving}
                  className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  {isSaving ? 'Saving...' : 'Save Draft'}
                </Button>

                {onSendToAdmin && (
                  <Button
                    type="button"
                    onClick={onSendToAdmin}
                    disabled={isSaving}
                    className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 font-semibold shadow-sm"
                    title="Save current allocations and submit to Central Directorate / Admin"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Submit
                  </Button>
                )}
              </>
            )}

            <Button type="button" size="sm" variant="outline" onClick={() => setIsHistoryOpen(true)} className="h-8 px-2.5 text-xs font-bold gap-1" title="View edit history">
              <History className="w-3.5 h-3.5 text-slate-600" />
            </Button>

            <Button type="button" size="sm" variant={isGridFullScreen ? 'default' : 'outline'} onClick={() => setIsGridFullScreen(v => !v)} className="h-8 px-2.5 text-xs font-bold gap-1" title="Toggle Full Screen Spreadsheet">
              {isGridFullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </Button>
          </div>
        </div>

        {/* Excel Workspace Tips, Resize & Auto-Save Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 bg-indigo-50/60 dark:bg-slate-900 rounded-xl border border-indigo-100 dark:border-slate-800 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-slate-300 font-medium">
            <span><strong className="text-indigo-900 dark:text-indigo-300">Excel Mode:</strong> Frozen Sr. No. &amp; Head · Arrow / Tab / Enter navigation · Direct Excel Paste</span>
            {autoSavedAt && !isReadOnly && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                Auto-saved draft at {autoSavedAt}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 font-bold text-slate-600">
              <span>Head Width:</span>
              <input type="range" min={210} max={420} step={5} value={headColWidth} onChange={e => setHeadColWidth(Number(e.target.value))} className="w-20 accent-indigo-600" />
              <span className="font-mono text-[10px]">{headColWidth}px</span>
            </label>
            <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[10px] font-bold" onClick={() => setRowDensity(d => d === 'normal' ? 'compact' : 'normal')}>
              Density: {rowDensity === 'compact' ? 'Compact' : 'Standard'}
            </Button>
          </div>
        </div>

        {/* Dedicated 5-Box Customizer & Language Selector Sub-bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/90 dark:border-slate-800 text-xs">
          
          {/* Left: Language Selection (Both / Punjabi Only / English Only) */}
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Languages className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
              <span>ਭਾਸ਼ਾ (Language):</span>
            </span>
            <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-950 shadow-sm">
              <button
                type="button"
                onClick={() => handleSetLanguageMode('both')}
                className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition-all ${
                  languageMode === 'both' && visibleBoxes.punjabiName && visibleBoxes.englishName
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Show both Punjabi and English head names"
              >
                ਦੋਵੇਂ (Both)
              </button>
              <button
                type="button"
                onClick={() => handleSetLanguageMode('punjabi')}
                className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition-all ${
                  languageMode === 'punjabi' || (visibleBoxes.punjabiName && !visibleBoxes.englishName)
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Show only Punjabi head name (hides English name)"
              >
                ਸਿਰਫ਼ ਪੰਜਾਬੀ (Punjabi Only)
              </button>
              <button
                type="button"
                onClick={() => handleSetLanguageMode('english')}
                className={`px-2.5 py-1 rounded-md font-semibold text-[11px] transition-all ${
                  languageMode === 'english' || (!visibleBoxes.punjabiName && visibleBoxes.englishName)
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
                title="Show only English head name (hides Punjabi name)"
              >
                English Only
              </button>
            </div>
          </div>

          {/* Right: Boxes Customizer & Undo Delete Button */}
          <div className="flex items-center gap-2 flex-wrap">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1.5 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                  <span>Boxes: {visibleBoxCount}/5 visible (ਖਾਨੇ)</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 p-1 text-xs">
                <DropdownMenuLabel className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Select Visible Boxes (5 ਖਾਨੇ)
                </DropdownMenuLabel>
                <DropdownMenuCheckboxItem
                  checked={visibleBoxes.punjabiName}
                  onCheckedChange={() => handleToggleBox('punjabiName')}
                >
                  1. ਪੰਜਾਬੀ ਨਾਮ (Punjabi Name)
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleBoxes.englishName}
                  onCheckedChange={() => handleToggleBox('englishName')}
                >
                  2. English Name
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleBoxes.headCode}
                  onCheckedChange={() => handleToggleBox('headCode')}
                >
                  3. Head Code (ਕੋਡ)
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleBoxes.subCategory}
                  onCheckedChange={() => handleToggleBox('subCategory')}
                >
                  4. Category (ਕੈਟਾਗਰੀ)
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={visibleBoxes.notes}
                  onCheckedChange={() => handleToggleBox('notes')}
                >
                  5. Notes / Remarks (ਟਿੱਪਣੀ)
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleRestoreAllBoxes} className="font-bold text-brand-600 cursor-pointer">
                  Restore All 5 Boxes (ਸਾਰੇ 5 ਖਾਨੇ ਦਿਖਾਓ)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {undoStack.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleUndoDelete}
                className="h-7 text-xs font-bold gap-1.5 border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 shadow-sm"
                title={undoStack[0]?.actionDescription ? `Undo: ${undoStack[0].actionDescription}` : 'Undo last delete/hide'}
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                <span>Undo Delete ({undoStack.length})</span>
              </Button>
            )}

            {visibleBoxCount < 5 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleRestoreAllBoxes}
                className="h-7 text-xs text-slate-600 dark:text-slate-400 hover:text-brand-600 font-semibold gap-1"
                title="Restore all 5 boxes to visible"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Restore All (ਸਾਰੇ 5)</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Sections */}
      {(activeCategory === 'all' || activeCategory === 'income') &&
        renderSectionTable('Institutional Revenue', 'ਆਮਦਨ ਸੈਕਸ਼ਨ', incomeHeads, 'income', 'bg-indigo-100 text-indigo-800', incomeTotals)}

      {(activeCategory === 'all' || activeCategory === 'pl_support') &&
        renderSectionTable('SGPC Ledger Central Assistance', 'ਵਿੱਤੀ ਸਹਾਇਤਾ (P/L)', plHeads, 'pl_support', 'bg-amber-100 text-amber-800', plTotals)}

      {(activeCategory === 'all' || activeCategory === 'expense') &&
        renderSectionTable('Institutional Expenditures', 'ਖਰਚੇ ਸੈਕਸ਼ਨ', expenseHeads, 'expense', 'bg-rose-100 text-rose-800', expenseTotals)}

      {/* MANUAL ADD BUDGET HEAD MODAL */}
      <Dialog open={isAddHeadOpen} onOpenChange={setIsAddHeadOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Plus className="w-5 h-5 text-blue-600" />
              Add Budget Head Manually (ਨਵੀਂ ਮੱਦ ਦਰਜ ਕਰੋ)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Directly add custom heads or special allocations to the institutional budget matrix.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveManualHead} className="space-y-4 py-2 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Category (ਸੈਕਸ਼ਨ) *</Label>
                <select
                  value={newHeadCategory}
                  onChange={e => setNewHeadCategory(e.target.value as BudgetCategory)}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="expense">3. Institutional Expense (ਖਰਚੇ)</option>
                  <option value="income">1. Institutional Income (ਆਮਦਨ)</option>
                  <option value="pl_support">2. Central Assistance / P&L (ਵਿੱਤੀ ਸਹਾਇਤਾ)</option>
                </select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-semibold">Head Code (ਮੱਦ ਕੋਡ)</Label>
                <Input
                  placeholder="e.g. EXP-62 or SCH-09"
                  value={newHeadCode}
                  onChange={e => setNewHeadCode(e.target.value)}
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Punjabi Name (ਨਾਮ ਖਾਤਾ - ਪੰਜਾਬੀ) *</Label>
              <Input
                required
                placeholder="ਮੱਦ ਦਾ ਪੰਜਾਬੀ ਨਾਮ (ਜਿਵੇਂ ਕਿ: ਵਿਸ਼ੇਸ਼ ਪ੍ਰਯੋਗਸ਼ਾਲਾ ਖਰਚ)"
                value={newHeadPunjabi}
                onChange={e => setNewHeadPunjabi(e.target.value)}
                className="h-8 text-xs font-semibold"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">English Name (Account Head Title)</Label>
              <Input
                placeholder="e.g. Special Lab Equipment & Chemical Expense"
                value={newHeadEnglish}
                onChange={e => setNewHeadEnglish(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Subcategory / Group (ਉਪ-ਸ਼੍ਰੇਣੀ)</Label>
              <Input
                placeholder="e.g. Science Laboratory or Academic Consumables"
                value={newHeadSubCategory}
                onChange={e => setNewHeadSubCategory(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold">Q1 Amount (₹)</Label>
                <Input
                  type="number"
                  placeholder="0"
                  value={newHeadQ1}
                  onChange={e => setNewHeadQ1(e.target.value ? Number(e.target.value) : '')}
                  className="h-7 text-xs font-mono text-right"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold">Q2 Amount (₹)</Label>
                <Input
                  type="number"
                  placeholder="0"
                  value={newHeadQ2}
                  onChange={e => setNewHeadQ2(e.target.value ? Number(e.target.value) : '')}
                  className="h-7 text-xs font-mono text-right"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold">Q3 Amount (₹)</Label>
                <Input
                  type="number"
                  placeholder="0"
                  value={newHeadQ3}
                  onChange={e => setNewHeadQ3(e.target.value ? Number(e.target.value) : '')}
                  className="h-7 text-xs font-mono text-right"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] font-semibold">Q4 Amount (₹)</Label>
                <Input
                  type="number"
                  placeholder="0"
                  value={newHeadQ4}
                  onChange={e => setNewHeadQ4(e.target.value ? Number(e.target.value) : '')}
                  className="h-7 text-xs font-mono text-right"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Proposed Target (₹)</Label>
                <Input
                  type="number"
                  placeholder="Total Proposed Amount"
                  value={newHeadProposed}
                  onChange={e => setNewHeadProposed(e.target.value ? Number(e.target.value) : '')}
                  className="h-8 text-xs font-mono text-right font-semibold"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Approved Sanction (₹)</Label>
                <Input
                  type="number"
                  placeholder="Total Approved Amount"
                  value={newHeadApproved}
                  onChange={e => setNewHeadApproved(e.target.value ? Number(e.target.value) : '')}
                  className="h-8 text-xs font-mono text-right font-bold text-emerald-700 dark:text-emerald-300"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Notes & Justification</Label>
              <Input
                placeholder="Institutional purpose, resolution reference, or remarks"
                value={newHeadNotes}
                onChange={e => setNewHeadNotes(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <DialogFooter className="pt-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setIsAddHeadOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" className="bg-blue-600 hover:bg-blue-700 text-white font-bold gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                Add Head to Budget
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* RULE-BASED DEMAND CALCULATION ENGINE */}
      <BudgetDemandCalculatorDialog
        open={isDemandCalcOpen}
        onOpenChange={setIsDemandCalcOpen}
        heads={budget.heads}
        initialHeadId={demandCalcInitialHeadId}
        onApplyDemandToHead={(headId, demandAmount, justificationNote) => {
          setNumericUndoStack(prev => [budget.heads, ...prev.slice(0, 19)]);
          const targetHead = budget.heads.find(h => h.headId === headId);
          if (targetHead) {
            recordBudgetCellHistory({
              id: `calc-${Date.now()}`,
              budgetId: budget.budgetId,
              headId,
              headCode: targetHead.headCode,
              headName: targetHead.englishName || targetHead.punjabiName,
              field: 'demandNextYear (Calculator)',
              previousValue: targetHead.demandNextYear || 0,
              modifiedValue: demandAmount,
              modifiedBy: budget.preparedBy || 'Demand Calculator',
              modifiedAt: new Date().toISOString(),
            });
          }
          onUpdateBudget({
            ...budget,
            heads: budget.heads.map(h =>
              h.headId === headId
                ? { ...h, demandNextYear: demandAmount, proposedAmount: demandAmount, notes: justificationNote }
                : h
            ),
          });
        }}
      />

      {/* CELL CHANGE AUDIT HISTORY DIALOG */}
      <Dialog open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2">
              <History className="h-4 w-4 text-indigo-600" />
              Spreadsheet Edit History ({budget.budgetId})
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tracks previous and modified values recorded during budget preparation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {getBudgetCellHistory(budget.budgetId).length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">No cell modifications recorded yet in this session.</p>
            ) : (
              <Table className="text-xs">
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Head</TableHead>
                    <TableHead>Field</TableHead>
                    <TableHead className="text-right">Previous</TableHead>
                    <TableHead className="text-right">Modified</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {getBudgetCellHistory(budget.budgetId).slice(0, 40).map(entry => (
                    <TableRow key={entry.id}>
                      <TableCell className="text-[10px] font-mono text-slate-500">
                        {new Date(entry.modifiedAt).toLocaleString('en-IN')}
                      </TableCell>
                      <TableCell className="font-semibold">
                        <span className="font-mono text-[10px] text-slate-500 mr-1">{entry.headCode}</span>
                        {entry.headName}
                      </TableCell>
                      <TableCell className="font-mono text-[11px]">{entry.field}</TableCell>
                      <TableCell className="text-right font-mono text-rose-700">{String(entry.previousValue)}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700">{String(entry.modifiedValue)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
