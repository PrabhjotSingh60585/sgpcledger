'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Printer, FileSpreadsheet, FileDown, ShieldCheck, Languages, Settings2, Trash2, Save, RotateCcw, HardDrive, Columns, Loader2, Maximize2, Minimize2 } from 'lucide-react';
import type {
  BudgetDocument,
  BudgetHeadRow,
  BudgetRowOverrides,
  BudgetColumnHeaderOverrides,
  BudgetMetadataOverrides
} from '@/types/budget-builder';
import type { PdfSettings, BudgetPdfColumnKey, BudgetPdfColumnFormat } from '@/lib/types';
import { exportBudgetToExcelFile, generateBudgetSummaryPdf, BUDGET_PDF_COLUMNS } from '@/lib/budget-storage';
import { uploadBudgetReportToDriveAction } from '@/app/actions';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { useReportContext } from '@/lib/reporting';
import { cn } from '@/lib/utils';

export type ReportLangMode = 'pa' | 'bilingual' | 'en';

interface BudgetReportViewProps {
  budget: BudgetDocument;
}

const defaultBudgetPdfSettings: PdfSettings = {
  fontSize: 7,
  cellPadding: 2,
  minCellHeight: 0,
  isHeaderBold: true,
  nameColumnWidth: 154,
  designationColumnWidth: 25,
  contractColumnWidth: 30,
  balanceColumnWidth: 65,
  isAllTextBold: false,
  isAllTextCentered: false,
  srNoColumnWidth: 26,
  amountColumnWidth: 50,
  pageSize: 'a4',
  orientation: 'landscape'
};


type BudgetPdfSliderField = 'widthPt' | 'heightPt' | 'paddingPt' | 'fontSizePt';

const BUDGET_PDF_SLIDER_FIELDS: ReadonlyArray<{
  key: BudgetPdfSliderField;
  label: string;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'widthPt', label: 'Width', min: 12, max: 300, step: 1 },
  { key: 'heightPt', label: 'Min Height', min: 0, max: 100, step: 1 },
  { key: 'paddingPt', label: 'Padding', min: 0, max: 20, step: 0.5 },
  { key: 'fontSizePt', label: 'Font Size', min: 4, max: 20, step: 0.5 },
];

const BUDGET_PDF_COLUMN_GROUPS: ReadonlyArray<{ label: string; keys: ReadonlyArray<BudgetPdfColumnKey> }> = [
  { label: 'S.No', keys: ['sNo'] },
  { label: 'Account Heads', keys: ['accountHead'] },
  { label: 'All Previous Years', keys: ['previousYear1', 'previousYear2', 'previousYear3'] },
  { label: 'Q1 to Q3', keys: ['q1', 'q2', 'q3'] },
  { label: 'Q1 + Q2 + Q3 Total', keys: ['q1q2q3'] },
  { label: 'Q4', keys: ['q4'] },
  { label: 'Financial Year Total', keys: ['fyTotal'] },
  { label: 'Approved Budget', keys: ['approved'] },
  { label: 'Demand Next Year', keys: ['demand'] },
];

export function BudgetReportView({ budget }: BudgetReportViewProps) {
  const { toast } = useToast();
  const { exportPdf } = useReportContext();
  const { isPunjabi, toGurmukhiDigits } = useLanguage();

  // Language & digit preference
  const [langMode, setLangMode] = React.useState<ReportLangMode>(isPunjabi ? 'pa' : 'bilingual');
  const [useGurmukhiDigits, setUseGurmukhiDigits] = React.useState(false);

  // PDF format settings
  const [pdfSettings, setPdfSettings] = React.useState<PdfSettings>(() => {
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem('sgpc_approved_budget_pdf_settings') : null;
      if (saved) return { ...defaultBudgetPdfSettings, ...JSON.parse(saved) };
    } catch {}
    return defaultBudgetPdfSettings;
  });

  // Column and Row overrides
  const [rowOverrides] = React.useState<BudgetRowOverrides>(() => {
    try {
      const key = `sgpc_approved_budget_overrides_${budget.budgetId}`;
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  // Column Header overrides (Previous Years, Quarters Q1-Q4, Final Total, Approved, Demand)
  const [columnHeaderOverrides, setColumnHeaderOverrides] = React.useState<BudgetColumnHeaderOverrides>(() => {
    try {
      const key = `sgpc_approved_budget_col_headers_${budget.budgetId}`;
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  const updateColumnHeader = (key: keyof BudgetColumnHeaderOverrides, value: string) => {
    setColumnHeaderOverrides(previous => {
      const updated = { ...previous };
      if (!value || !value.trim()) {
        delete updated[key];
      } else {
        updated[key] = value;
      }
      return updated;
    });
  };

  const updateColumnFormat = (
    columnKey: BudgetPdfColumnKey,
    field: keyof BudgetPdfColumnFormat,
    value: number | BudgetPdfColumnFormat['align']
  ) => {
    setPdfSettings(previous => {
      const budgetColumns = { ...(previous.budgetColumns ?? {}) };
      budgetColumns[columnKey] = { ...(budgetColumns[columnKey] ?? {}), [field]: value };
      return { ...previous, budgetColumns };
    });
  };

  const resetSingleColumn = (columnKey: BudgetPdfColumnKey, headerKey: keyof BudgetColumnHeaderOverrides) => {
    setColumnHeaderOverrides(previous => {
      const updated = { ...previous };
      delete updated[headerKey];
      return updated;
    });
    setPdfSettings(previous => {
      const budgetColumns = { ...(previous.budgetColumns ?? {}) };
      delete budgetColumns[columnKey];
      return { ...previous, budgetColumns };
    });
  };

  // Institutional and Budget metadata overrides
  const [metadataOverrides] = React.useState<BudgetMetadataOverrides>(() => {
    try {
      const key = `sgpc_approved_budget_metadata_${budget.budgetId}`;
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  // Grouped controls update PDF-only formatting for each underlying column.
  const updateBudgetPdfGroup = (
    columns: ReadonlyArray<BudgetPdfColumnKey>,
    field: keyof BudgetPdfColumnFormat,
    value: number | BudgetPdfColumnFormat['align']
  ) => {
    setPdfSettings(previous => {
      const budgetColumns = { ...(previous.budgetColumns ?? {}) };
      columns.forEach(column => {
        budgetColumns[column] = { ...(budgetColumns[column] ?? {}), [field]: value };
      });
      return { ...previous, budgetColumns };
    });
  };

  const [activeColumnControl, setActiveColumnControl] = React.useState<BudgetPdfSliderField>('widthPt');

  const [isUploadingToDrive, setIsUploadingToDrive] = React.useState(false);

  // Audit control panel open state
  const [showSettingsPanel, setShowSettingsPanel] = React.useState<boolean>(false);
  const [isBudgetFullScreen, setIsBudgetFullScreen] = React.useState(false);
  const [livePdfUrl, setLivePdfUrl] = React.useState<string | null>(null);
  const [livePdfLoading, setLivePdfLoading] = React.useState(false);
  const [livePdfError, setLivePdfError] = React.useState<string | null>(null);
  const livePdfUrlRef = React.useRef<string | null>(null);
  const livePdfRequestRef = React.useRef(0);

  // Render the *same* PDF used by Print/Save; debounce slider changes and
  // discard stale async renders so the newest edit always wins.
  React.useEffect(() => {
    if (!showSettingsPanel) return;
    const request = ++livePdfRequestRef.current;
    setLivePdfLoading(true);
    setLivePdfError(null);
    const timeout = window.setTimeout(async () => {
      try {
        const doc = await generateBudgetSummaryPdf(budget, {
          langMode,
          useGurmukhiDigits,
          pdfSettings,
          overrides: rowOverrides,
          columnHeaderOverrides,
          metadataOverrides,
        });
        const url = URL.createObjectURL(doc.output('blob'));
        if (request !== livePdfRequestRef.current) {
          URL.revokeObjectURL(url);
          return;
        }
        const previousUrl = livePdfUrlRef.current;
        livePdfUrlRef.current = url;
        setLivePdfUrl(url);
        setLivePdfLoading(false);
        if (previousUrl) window.setTimeout(() => URL.revokeObjectURL(previousUrl), 1000);
      } catch (error) {
        if (request !== livePdfRequestRef.current) return;
        setLivePdfError(error instanceof Error ? error.message : 'PDF preview could not be generated.');
        setLivePdfLoading(false);
      }
    }, 550);

    return () => {
      window.clearTimeout(timeout);
      livePdfRequestRef.current += 1;
    };
  }, [showSettingsPanel, budget, langMode, useGurmukhiDigits, pdfSettings, rowOverrides, columnHeaderOverrides, metadataOverrides]);

  React.useEffect(() => () => {
    if (livePdfUrlRef.current) URL.revokeObjectURL(livePdfUrlRef.current);
  }, []);


  // The dashboard itself clips its scrollable content; full screen is portaled to
  // document.body instead of using a fixed element inside that clipped shell.
  React.useEffect(() => {
    if (!isBudgetFullScreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleEscape = (event: KeyboardEvent) => {
      // Do not exit the report if a modal dialog is open.
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"][data-state="open"]')) {
        setIsBudgetFullScreen(false);
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isBudgetFullScreen]);

  const effectiveInstitutionName = metadataOverrides.institutionName || budget.institutionName || budget.budgetHead;
  const effectiveBudgetName = metadataOverrides.budgetName || budget.budgetName;
  const effectiveBudgetHead = metadataOverrides.budgetHead || budget.budgetHead;
  const effectiveFinancialYear = metadataOverrides.financialYear || budget.financialYear;
  const effectiveVersion = metadataOverrides.version !== undefined ? metadataOverrides.version : budget.version;
  const effectiveStatus = metadataOverrides.status || budget.status;

  const reportLabel = (punjabi: string, english: string) =>
    langMode === 'pa' ? punjabi : langMode === 'en' ? english : `${punjabi} / ${english}`;

  const statusLabel = (() => {
    const punjabiStatus = ({
      DRAFT: 'ਮਸੌਦਾ',
      SUBMITTED: 'ਜਮ੍ਹਾਂ',
      'UNDER REVIEW': 'ਸਮੀਖਿਆ ਅਧੀਨ',
      'CHANGES REQUESTED': 'ਸੋਧਾਂ ਦੀ ਬੇਨਤੀ',
      APPROVED: 'ਪ੍ਰਵਾਨਿਤ',
      REGISTERED: 'ਦਰਜ',
      ACTIVE: 'ਚਾਲੂ',
      SUPERSEDED: 'ਬਦਲਿਆ ਗਿਆ',
      CLOSED: 'ਬੰਦ',
      VOIDED: 'ਰੱਦ ਕੀਤਾ ਗਿਆ',
    } as Record<string, string>)[budget.status];
    return reportLabel(punjabiStatus || '', budget.status);
  })();

  // Sync mode if app language changes
  React.useEffect(() => {
    if (isPunjabi && langMode === 'en') {
      setLangMode('pa');
    }
  }, [isPunjabi]);

  const historicalHeaders = budget.historicalYearHeaders && budget.historicalYearHeaders.length === 3
    ? budget.historicalYearHeaders
    : ['2022-23', '2023-24', '2024-25'];

  const allBudgetColumnsConfig = React.useMemo(() => [
    { key: 'sNo' as BudgetPdfColumnKey, headerKey: 'sNo' as keyof BudgetColumnHeaderOverrides, label: 'S.No', defaultHeaderPa: 'ਲੜੀ (S.No)', defaultHeaderEn: 'S.No', defaultWidth: 26 },
    { key: 'accountHead' as BudgetPdfColumnKey, headerKey: 'accountHead' as keyof BudgetColumnHeaderOverrides, label: 'Account Head', defaultHeaderPa: 'ਨਾਮ ਖਾਤਾ (Head)', defaultHeaderEn: 'Account Head', defaultWidth: 154 },
    { key: 'previousYear1' as BudgetPdfColumnKey, headerKey: 'previousYear1' as keyof BudgetColumnHeaderOverrides, label: `Previous Year 1 (${historicalHeaders[0]})`, defaultHeaderPa: `${historicalHeaders[0]} ਅਸਲ`, defaultHeaderEn: `${historicalHeaders[0]} Actual`, defaultWidth: 50 },
    { key: 'previousYear2' as BudgetPdfColumnKey, headerKey: 'previousYear2' as keyof BudgetColumnHeaderOverrides, label: `Previous Year 2 (${historicalHeaders[1]})`, defaultHeaderPa: `${historicalHeaders[1]} ਅਸਲ`, defaultHeaderEn: `${historicalHeaders[1]} Actual`, defaultWidth: 50 },
    { key: 'previousYear3' as BudgetPdfColumnKey, headerKey: 'previousYear3' as keyof BudgetColumnHeaderOverrides, label: `Previous Year 3 (${historicalHeaders[2]})`, defaultHeaderPa: `${historicalHeaders[2]} ਅਸਲ`, defaultHeaderEn: `${historicalHeaders[2]} Actual`, defaultWidth: 50 },
    { key: 'q1' as BudgetPdfColumnKey, headerKey: 'q1' as keyof BudgetColumnHeaderOverrides, label: 'Q1 (Quarter 1)', defaultHeaderPa: 'ਤਿਮਾਹੀ ੧', defaultHeaderEn: 'Q1', defaultWidth: 46 },
    { key: 'q2' as BudgetPdfColumnKey, headerKey: 'q2' as keyof BudgetColumnHeaderOverrides, label: 'Q2 (Quarter 2)', defaultHeaderPa: 'ਤਿਮਾਹੀ ੨', defaultHeaderEn: 'Q2', defaultWidth: 46 },
    { key: 'q3' as BudgetPdfColumnKey, headerKey: 'q3' as keyof BudgetColumnHeaderOverrides, label: 'Q3 (Quarter 3)', defaultHeaderPa: 'ਤਿਮਾਹੀ ੩', defaultHeaderEn: 'Q3', defaultWidth: 46 },
    { key: 'q1q2q3' as BudgetPdfColumnKey, headerKey: 'q1q2q3' as keyof BudgetColumnHeaderOverrides, label: 'Q1 + Q2 + Q3 Total', defaultHeaderPa: '੯ ਮਹੀਨੇ ਜੋੜ', defaultHeaderEn: 'Q1+Q2+Q3', defaultWidth: 56 },
    { key: 'q4' as BudgetPdfColumnKey, headerKey: 'q4' as keyof BudgetColumnHeaderOverrides, label: 'Q4 (Quarter 4)', defaultHeaderPa: 'ਤਿਮਾਹੀ ੪', defaultHeaderEn: 'Q4', defaultWidth: 46 },
    { key: 'fyTotal' as BudgetPdfColumnKey, headerKey: 'fyTotal' as keyof BudgetColumnHeaderOverrides, label: `FY Total (${effectiveFinancialYear})`, defaultHeaderPa: 'ਸਾਲਾਨਾ ਕੁੱਲ', defaultHeaderEn: `${effectiveFinancialYear} Total`, defaultWidth: 62 },
    { key: 'approved' as BudgetPdfColumnKey, headerKey: 'approved' as keyof BudgetColumnHeaderOverrides, label: 'Approved Budget', defaultHeaderPa: 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ', defaultHeaderEn: 'Approved Budget', defaultWidth: 65 },
    { key: 'demand' as BudgetPdfColumnKey, headerKey: 'demand' as keyof BudgetColumnHeaderOverrides, label: 'Demand Next Year', defaultHeaderPa: 'ਅਗਲੇ ਸਾਲ ਮੰਗ', defaultHeaderEn: 'Demand Next Year', defaultWidth: 65 },
  ], [historicalHeaders, effectiveFinancialYear]);

  // Apply row overrides to a single head
  const getEffectiveHead = React.useCallback((h: BudgetHeadRow): BudgetHeadRow => {
    const ov = rowOverrides[h.headId];
    if (!ov) return h;
    return {
      ...h,
      sortOrder: ov.sortOrder !== undefined ? ov.sortOrder : h.sortOrder,
      punjabiName: ov.punjabiName !== undefined ? ov.punjabiName : h.punjabiName,
      englishName: ov.englishName !== undefined ? ov.englishName : h.englishName,
      historicalYears: ov.historicalYears ? { ...h.historicalYears, ...ov.historicalYears } : h.historicalYears,
      q1: ov.q1 !== undefined ? ov.q1 : h.q1,
      q2: ov.q2 !== undefined ? ov.q2 : h.q2,
      q3: ov.q3 !== undefined ? ov.q3 : h.q3,
      q4: ov.q4 !== undefined ? ov.q4 : h.q4,
      approvedAmount: ov.approvedAmount !== undefined ? ov.approvedAmount : h.approvedAmount,
      demandNextYear: ov.demandNextYear !== undefined ? ov.demandNextYear : h.demandNextYear,
      proposedAmount: ov.demandNextYear !== undefined ? ov.demandNextYear : h.proposedAmount,
    };
  }, [rowOverrides]);

  const incomeHeads = React.useMemo(() => {
    return budget.heads
      .filter(h => h.category === 'income')
      .map(getEffectiveHead)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [budget.heads, getEffectiveHead]);

  const plHeads = React.useMemo(() => {
    return budget.heads
      .filter(h => h.category === 'pl_support')
      .map(getEffectiveHead)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [budget.heads, getEffectiveHead]);

  const expenseHeads = React.useMemo(() => {
    return budget.heads
      .filter(h => h.category === 'expense')
      .map(getEffectiveHead)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [budget.heads, getEffectiveHead]);

  // Compute row values
  const computeRow = (h: BudgetHeadRow) => {
    const y1 = h.historicalYears[historicalHeaders[0]] || 0;
    const y2 = h.historicalYears[historicalHeaders[1]] || 0;
    const y3 = h.historicalYears[historicalHeaders[2]] || 0;
    const q1 = Number(h.q1) || 0;
    const q2 = Number(h.q2) || 0;
    const q3 = Number(h.q3) || 0;
    const q1q2q3 = q1 + q2 + q3;
    const q4 = Number(h.q4) || 0;
    const fyTotal = q1q2q3 + q4;
    const approved = Number(h.approvedAmount) || 0;
    const demand = Number(h.demandNextYear) || Number(h.proposedAmount) || 0;

    return { y1, y2, y3, q1, q2, q3, q1q2q3, q4, fyTotal, approved, demand };
  };

  const calculateSum = (heads: BudgetHeadRow[]) => {
    let y1 = 0, y2 = 0, y3 = 0, q1 = 0, q2 = 0, q3 = 0, q4 = 0, approved = 0, demand = 0;
    heads.forEach(h => {
      const c = computeRow(h);
      y1 += c.y1;
      y2 += c.y2;
      y3 += c.y3;
      q1 += c.q1;
      q2 += c.q2;
      q3 += c.q3;
      q4 += c.q4;
      approved += c.approved;
      demand += c.demand;
    });
    const q1q2q3 = q1 + q2 + q3;
    const fyTotal = q1q2q3 + q4;
    return { y1, y2, y3, q1, q2, q3, q1q2q3, q4, fyTotal, approved, demand };
  };

  const incomeSum = React.useMemo(() => calculateSum(incomeHeads), [incomeHeads, historicalHeaders]);
  const plSum = React.useMemo(() => calculateSum(plHeads), [plHeads, historicalHeaders]);
  const expenseSum = React.useMemo(() => calculateSum(expenseHeads), [expenseHeads, historicalHeaders]);

  const totalIncomeAndPl = {
    y1: incomeSum.y1 + plSum.y1,
    y2: incomeSum.y2 + plSum.y2,
    y3: incomeSum.y3 + plSum.y3,
    q1: incomeSum.q1 + plSum.q1,
    q2: incomeSum.q2 + plSum.q2,
    q3: incomeSum.q3 + plSum.q3,
    q1q2q3: incomeSum.q1q2q3 + plSum.q1q2q3,
    q4: incomeSum.q4 + plSum.q4,
    fyTotal: incomeSum.fyTotal + plSum.fyTotal,
    approved: incomeSum.approved + plSum.approved,
    demand: incomeSum.demand + plSum.demand
  };

  const surplus = {
    y1: Math.max(0, totalIncomeAndPl.y1 - expenseSum.y1),
    y2: Math.max(0, totalIncomeAndPl.y2 - expenseSum.y2),
    y3: Math.max(0, totalIncomeAndPl.y3 - expenseSum.y3),
    q1: Math.max(0, totalIncomeAndPl.q1 - expenseSum.q1),
    q2: Math.max(0, totalIncomeAndPl.q2 - expenseSum.q2),
    q3: Math.max(0, totalIncomeAndPl.q3 - expenseSum.q3),
    q1q2q3: Math.max(0, totalIncomeAndPl.q1q2q3 - expenseSum.q1q2q3),
    q4: Math.max(0, totalIncomeAndPl.q4 - expenseSum.q4),
    fyTotal: Math.max(0, totalIncomeAndPl.fyTotal - expenseSum.fyTotal),
    approved: Math.max(0, totalIncomeAndPl.approved - expenseSum.approved),
    demand: Math.max(0, totalIncomeAndPl.demand - expenseSum.demand)
  };

  // Formatter respecting number system preference
  const fmt = (n: number) => {
    if (!n) return '-';
    const standard = n.toLocaleString('en-IN');
    return useGurmukhiDigits ? toGurmukhiDigits(standard) : standard;
  };

  const formatSortOrder = (sortOrder: number) => {
    return useGurmukhiDigits ? toGurmukhiDigits(sortOrder) : String(sortOrder);
  };

  // Persist PDF layout preferences only; never rewrite approved budget data.
  const handleSaveAllSettings = () => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('sgpc_approved_budget_pdf_settings', JSON.stringify(pdfSettings));
        window.localStorage.setItem(`sgpc_approved_budget_col_headers_${budget.budgetId}`, JSON.stringify(columnHeaderOverrides));
      }
      toast({
        title: isPunjabi ? 'ਪੀ.ਡੀ.ਐਫ਼ ਅਤੇ ਕਾਲਮ ਸੈਟਿੰਗਾਂ ਸੁਰੱਖਿਅਤ' : 'PDF Format & Column Settings Saved',
        description: isPunjabi
          ? 'ਪੀ.ਡੀ.ਐਫ਼ ਕਾਲਮਾਂ, ਕਾਲਮ ਹੈੱਡਰਾਂ ਅਤੇ ਪ੍ਰਿੰਟ ਫਾਰਮੈਟ ਦੀਆਂ ਸੈਟਿੰਗਾਂ ਸੁਰੱਖਿਅਤ ਹੋ ਗਈਆਂ ਹਨ।'
          : 'PDF layout, typography, column headers, and geometry settings saved. Budget records remain unchanged.'
      });
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
    }
  };

  // Reset all overrides & format settings
  const handleResetAllSettings = () => {
    // Reset formatting without changing manually entered or approved budget data.
    setPdfSettings(defaultBudgetPdfSettings);
    setColumnHeaderOverrides({});
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('sgpc_approved_budget_pdf_settings');
        window.localStorage.removeItem(`sgpc_approved_budget_col_headers_${budget.budgetId}`);
      }
      toast({ title: 'PDF Format Reset', description: 'Budget format and custom column headers restored to default.' });
    } catch {}
  };


  // Export handlers
  const handleExportExcel = () => {
    try {
      const buffer = exportBudgetToExcelFile(budget, {
        langMode,
        overrides: rowOverrides,
        columnHeaderOverrides,
        metadataOverrides,
      });
      const excelArrayBuffer = new ArrayBuffer(buffer.byteLength);
      new Uint8Array(excelArrayBuffer).set(buffer);
      const blob = new Blob([excelArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SGPC_Budget_Report_${effectiveFinancialYear}_${budget.budgetId}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({
        title: langMode === 'pa' ? 'ਐਕਸਲ ਡਾਊਨਲੋਡ ਪੂਰਾ ਹੋਇਆ' : 'Excel Export Complete',
        description: langMode === 'pa' ? 'ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ ਐਕਸਲ ਫਾਈਲ ਡਾਊਨਲੋਡ ਹੋ ਗਈ ਹੈ।' : 'Generated official Budget Report Excel with active format & overrides.'
      });
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleExportPdf = async () => {
    try {
      const doc = await generateBudgetSummaryPdf(budget, {
        langMode,
        useGurmukhiDigits,
        pdfSettings,
        overrides: rowOverrides,
        columnHeaderOverrides,
        metadataOverrides,
      });
      const filename = `SGPC_Budget_Report_${effectiveFinancialYear}_${budget.budgetId}.pdf`;
      doc.save(filename);
      toast({
        title: langMode === 'pa' ? 'ਪੀ.ਡੀ.ਐਫ਼ ਡਾਊਨਲੋਡ ਪੂਰਾ ਹੋਇਆ' : 'PDF Export Complete',
        description: langMode === 'pa' ? 'ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ ਪੀ.ਡੀ.ਐਫ਼ ਡਾਊਨਲੋਡ ਹੋ ਗਈ ਹੈ।' : 'Generated official Budget Report PDF with custom settings.'
      });
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleSaveToDrive = async () => {
    try {
      setIsUploadingToDrive(true);
      const doc = await generateBudgetSummaryPdf(budget, {
        langMode,
        useGurmukhiDigits,
        pdfSettings,
        overrides: rowOverrides,
        columnHeaderOverrides,
        metadataOverrides,
      });
      const filename = `SGPC_Approved_Budget_${effectiveFinancialYear}_${budget.budgetId}.pdf`;
      const pdfDataUri = doc.output('datauristring');
      const pdfBase64 = pdfDataUri.split(',')[1];

      const result = await uploadBudgetReportToDriveAction({
        budgetId: budget.budgetId,
        budgetName: effectiveBudgetName,
        fileName: filename,
        mimeType: 'application/pdf',
        fileBase64: pdfBase64,
      });

      if (result.success) {
        toast({
          title: langMode === 'pa' ? 'ਗੂਗਲ ਡਰਾਈਵ ਤੇ ਸੇਵ ਹੋ ਗਿਆ' : 'Saved to Google Drive',
          description: langMode === 'pa'
            ? `ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ ਗੂਗਲ ਡਰਾਈਵ ਵਿੱਚ ਸਫਲਤਾਪੂਰਵਕ ਸੁਰੱਖਿਅਤ ਹੋ ਗਈ: ${filename}`
            : `Official Approved Budget report saved to Google Drive: ${filename}`,
        });
        if (result.fileUrl) {
          window.open(result.fileUrl, '_blank');
        }
      } else {
        // Fallback: download locally and inform user
        doc.save(filename);
        toast({
          title: 'Google Drive Notice',
          description: `${result.error || 'Drive sync unavailable'}. Downloaded locally to your device instead.`,
        });
      }
    } catch (err: any) {
      toast({ title: 'Drive Save Failed', description: err.message, variant: 'destructive' });
    } finally {
      setIsUploadingToDrive(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Render Head Title according to selected language mode
  const renderHeadTitle = (h: BudgetHeadRow) => {
    if (langMode === 'pa') {
      return (
        <span className="font-semibold text-slate-900">
          {h.punjabiName}
        </span>
      );
    }
    if (langMode === 'en') {
      return (
        <span>
          <span className="font-semibold text-slate-900">{h.englishName}</span>
        </span>
      );
    }
    // Bilingual mode
    return (
      <span>
        <span className="font-bold text-slate-950">{h.punjabiName}</span>{' '}
        <span className="text-[10px] text-slate-500 font-medium">({h.englishName})</span>
      </span>
    );
  };

  // On-screen table cell styles dynamically bound to pdfSettings
  const getColStyle = React.useCallback((colKey: BudgetPdfColumnKey, isHeader = false): React.CSSProperties => {
    const colDef = pdfSettings.budgetColumns?.[colKey];
    const widthPx = colDef?.widthPt ? Math.round(colDef.widthPt * 1.5) : undefined;
    const paddingPx = colDef?.paddingPt !== undefined
      ? Math.max(2, colDef.paddingPt * 2)
      : (isHeader ? Math.max(4, pdfSettings.cellPadding * 2.5) : Math.max(3, pdfSettings.cellPadding * 2));
    const fontSize = colDef?.fontSizePt !== undefined
      ? `${colDef.fontSizePt + 2}pt`
      : (isHeader ? `${pdfSettings.fontSize + 2.5}pt` : `${pdfSettings.fontSize + 2}pt`);
    const defaultAlign = colKey === 'sNo' ? 'center' : colKey === 'accountHead' ? 'left' : 'right';
    const textAlign = colDef?.align || (isHeader ? defaultAlign : (pdfSettings.isAllTextCentered ? 'center' : defaultAlign));
    const fontWeight = isHeader
      ? (pdfSettings.isHeaderBold ? 'bold' : 'normal')
      : (pdfSettings.isAllTextBold ? 'bold' : undefined);
    const minHeight = !isHeader && (colDef?.heightPt || pdfSettings.minCellHeight > 0)
      ? `${Math.max(colDef?.heightPt || 0, pdfSettings.minCellHeight)}px`
      : undefined;

    return {
      width: widthPx ? `${widthPx}px` : undefined,
      minWidth: widthPx ? `${widthPx}px` : undefined,
      maxWidth: widthPx ? `${widthPx}px` : undefined,
      padding: `${paddingPx}px`,
      fontSize,
      textAlign,
      fontWeight,
      minHeight,
    };
  }, [pdfSettings]);

  const headerCellStyle: React.CSSProperties = {
    fontWeight: pdfSettings.isHeaderBold ? 'bold' : 'normal',
    padding: `${Math.max(4, pdfSettings.cellPadding * 2.5)}px`,
    fontSize: `${pdfSettings.fontSize + 2.5}pt`,
  };

  const bodyCellStyle: React.CSSProperties = {
    fontWeight: pdfSettings.isAllTextBold ? 'bold' : 'normal',
    textAlign: pdfSettings.isAllTextCentered ? 'center' : undefined,
    padding: `${Math.max(3, pdfSettings.cellPadding * 2)}px`,
    minHeight: pdfSettings.minCellHeight > 0 ? `${pdfSettings.minCellHeight}px` : undefined,
    fontSize: `${pdfSettings.fontSize + 2}pt`,
  };

  const budgetWorkspace = (
    <div
      data-budget-fullscreen={isBudgetFullScreen ? 'true' : undefined}
      className={cn(
        'space-y-6',
        isBudgetFullScreen &&
          'fixed inset-0 z-[45] h-[100dvh] w-screen overflow-y-auto overscroll-contain bg-slate-50 p-3 dark:bg-slate-950 sm:p-6 print:static print:h-auto print:w-auto print:overflow-visible print:bg-white print:p-0'
      )}
    >
      {/* Upper Action Bar (Hidden in Print) */}
      <div className={cn(
        "flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm print:hidden",
        isBudgetFullScreen && "sticky top-0 z-20 shadow-lg"
      )}>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            {langMode === 'pa'
              ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ ਬਜਟ ਰਿਪੋਰਟ'
              : langMode === 'bilingual'
              ? 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਬਜਟ ਰਿਪੋਰਟ (Official SGPC Budget Report)'
              : 'Official Dynamic SGPC Budget Report'}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {langMode === 'pa'
              ? 'ਵਿੱਤ ਅਤੇ ਲੇਖਾ ਵਿਭਾਗ ਦੇ ਮਿਆਰੀ ਨਿਯਮਾਂ ਅਨੁਸਾਰ ਤਿਆਰ ਕੀਤੀ ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ।'
              : 'Print-ready report template formatted according to official Directorate of Education SGPC standards.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Language Switcher Pills */}
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 shadow-inner">
            <Languages className="w-3.5 h-3.5 text-slate-500 mx-2 shrink-0" />
            <Button
              type="button"
              variant={langMode === 'pa' ? 'default' : 'ghost'}
              size="sm"
              className="h-7 px-3 text-xs font-bold rounded-lg transition-all"
              onClick={() => setLangMode('pa')}
            >
              ਪੰਜਾਬੀ
            </Button>
            <Button
              type="button"
              variant={langMode === 'bilingual' ? 'default' : 'ghost'}
              size="sm"
              className="h-7 px-3 text-xs font-bold rounded-lg transition-all"
              onClick={() => setLangMode('bilingual')}
            >
              ਦੋਭਾਸ਼ੀ
            </Button>
            <Button
              type="button"
              variant={langMode === 'en' ? 'default' : 'ghost'}
              size="sm"
              className="h-7 px-3 text-xs font-bold rounded-lg transition-all"
              onClick={() => setLangMode('en')}
            >
              English
            </Button>
            <div className="h-4 w-[1px] bg-slate-300 dark:bg-slate-700 mx-1.5" />
            <Button
              type="button"
              variant={useGurmukhiDigits ? 'default' : 'ghost'}
              size="sm"
              className="h-7 px-2.5 text-xs font-mono font-bold rounded-lg transition-all"
              onClick={() => setUseGurmukhiDigits((prev) => !prev)}
              title={useGurmukhiDigits ? 'Switch to Standard Digits (1,234)' : 'Switch to Gurmukhi Digits (੧,੨੩੪)'}
            >
              {useGurmukhiDigits ? '੧੨੩ (Gurmukhi)' : '123 (Standard)'}
            </Button>
          </div>

          {/* Full Screen opens this same report with all layout and override controls accessible. */}
          <Button
            type="button"
            size="sm"
            variant={isBudgetFullScreen ? 'default' : 'outline'}
            aria-pressed={isBudgetFullScreen}
            title={isBudgetFullScreen ? 'Exit Budget Full Screen (Esc)' : 'Open Budget Full Screen with all settings'}
            onClick={() => {
              if (!isBudgetFullScreen) setShowSettingsPanel(true);
              setIsBudgetFullScreen(previous => !previous);
            }}
            className={cn(
              'gap-1.5 text-xs rounded-xl h-9 font-bold',
              isBudgetFullScreen && 'bg-slate-800 hover:bg-slate-700 text-white'
            )}
          >
            {isBudgetFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span>{isBudgetFullScreen ? 'Exit Full Screen' : 'Full Screen'}</span>
          </Button>

          {/* Upper Header PDF Settings Control Toggle */}
          <Button
            type="button"
            variant={showSettingsPanel ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowSettingsPanel(v => !v)}
            className={cn(
              "gap-1.5 text-xs rounded-xl h-9 font-bold transition-all",
              showSettingsPanel
                ? "bg-amber-600 hover:bg-amber-700 text-white shadow-sm"
                : "border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 shadow-sm"
            )}
          >
            <Settings2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>{isPunjabi ? 'ਪੀ.ਡੀ.ਐਫ਼ ਫਾਰਮੈਟ ਸੈਟਿੰਗਾਂ' : 'PDF Format Settings'}</span>
          </Button>
          

          <Button variant="outline" size="sm" onClick={handleExportExcel} className="gap-1.5 text-xs rounded-xl h-9">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">
              {langMode === 'pa' ? 'ਐਕਸਲ ਡਾਊਨਲੋਡ' : 'Download Excel'}
            </span>
          </Button>

          <Button variant="outline" size="sm" onClick={handleExportPdf} className="gap-1.5 text-xs rounded-xl h-9">
            <FileDown className="w-4 h-4 text-rose-600" />
            <span className="hidden sm:inline">
              {langMode === 'pa' ? 'ਪੀ.ਡੀ.ਐਫ਼ ਸੰਭਾਲੋ' : 'Print / Save PDF'}
            </span>
          </Button>

          {/* Google Drive Save Action */}
          <Button
            variant="outline"
            size="sm"
            onClick={handleSaveToDrive}
            disabled={isUploadingToDrive}
            className="gap-1.5 text-xs rounded-xl h-9 border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100 dark:bg-sky-950/30 dark:border-sky-800 dark:text-sky-300 font-bold"
            title="Save approved budget to institutional Google Drive"
          >
            {isUploadingToDrive ? (
              <Loader2 className="w-4 h-4 text-sky-600 animate-spin" />
            ) : (
              <HardDrive className="w-4 h-4 text-sky-600" />
            )}
            <span className="hidden sm:inline">
              {isUploadingToDrive
                ? (langMode === 'pa' ? 'ਡਰਾਈਵ ਤੇ ਸੇਵ ਹੋ ਰਿਹਾ...' : 'Saving to Drive...')
                : (langMode === 'pa' ? 'ਗੂਗਲ ਡਰਾਈਵ ਤੇ ਸੇਵ' : 'Save to Drive')}
            </span>
          </Button>

          <Button size="sm" onClick={handlePrint} className="gap-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs rounded-xl h-9 shadow-sm">
            <Printer className="w-4 h-4" />
            <span>{langMode === 'pa' ? 'ਪ੍ਰਿੰਟ ਕਰੋ' : 'Print Official Report'}</span>
          </Button>
        </div>
      </div>

      {/* Unified PDF format matrix: upper header control panel as in advance summary */}
      {showSettingsPanel && (
        <Card className="no-print overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="bg-slate-900 text-white py-4 px-6 sm:px-8 flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2.5 text-xs font-black uppercase tracking-wider">
              <Settings2 className="h-4 w-4 text-amber-400" />
              {isPunjabi ? 'ਆਡਿਟ ਕੰਟਰੋਲ ਪੈਨਲ ਅਤੇ ਪੀ.ਡੀ.ਐਫ਼ ਫਾਰਮੈਟਿੰਗ ਮੈਟ੍ਰਿਕਸ' : 'AUDIT CONTROL PANEL & PDF FORMATTING MATRIX'}
            </CardTitle>
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                onClick={handleSaveAllSettings}
                className="rounded-xl font-black text-xs h-9 px-5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-md gap-2"
              >
                <Save className="h-4 w-4" />
                {isPunjabi ? 'ਸੈਟਿੰਗਾਂ ਸੇਵ ਕਰੋ' : 'Save PDF Format Settings'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-6 p-4 text-slate-900 dark:text-slate-100 sm:p-6">
            {/* Upper 3 Core Hubs: Scaling Matrix, Typography & Alignment, Save & Reset Control Hub */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 rounded-2xl border border-slate-200 p-5 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
              {/* Column 1: Scaling Matrix & Cell Density */}
              <div className="space-y-5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Scaling Matrix &amp; Cell Density
                </Label>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-bold">
                      <span>Grid Font Size</span>
                      <span className="font-mono text-amber-700 dark:text-amber-400 font-bold">{pdfSettings.fontSize} pt</span>
                    </div>
                    <Slider
                      aria-label="Overall PDF font size"
                      value={[pdfSettings.fontSize]}
                      onValueChange={v => setPdfSettings(previous => ({ ...previous, fontSize: v[0] }))}
                      min={4}
                      max={14}
                      step={0.5}
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-bold">
                      <span>Row Breathing (Padding)</span>
                      <span className="font-mono text-amber-700 dark:text-amber-400 font-bold">{pdfSettings.cellPadding} pt</span>
                    </div>
                    <Slider
                      aria-label="Overall PDF row padding"
                      value={[pdfSettings.cellPadding]}
                      onValueChange={v => setPdfSettings(previous => ({ ...previous, cellPadding: v[0] }))}
                      min={0}
                      max={10}
                      step={0.1}
                    />
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-bold">
                      <span>Min Cell Height</span>
                      <span className="font-mono text-amber-700 dark:text-amber-400 font-bold">{pdfSettings.minCellHeight || 0} pt</span>
                    </div>
                    <Slider
                      aria-label="Overall PDF minimum cell height"
                      value={[pdfSettings.minCellHeight || 0]}
                      onValueChange={v => setPdfSettings(previous => ({ ...previous, minCellHeight: v[0] }))}
                      min={0}
                      max={50}
                      step={1}
                    />
                  </div>
                </div>
              </div>

              {/* Column 2: Typography & Alignment Overrides */}
              <div className="space-y-5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Typography &amp; Alignment Overrides
                </Label>
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <Label htmlFor="bold-headers-switch" className="text-xs font-bold cursor-pointer">Emphasize Headers (Bold)</Label>
                    <Switch
                      id="bold-headers-switch"
                      aria-label="Emphasize PDF table headers"
                      checked={pdfSettings.isHeaderBold}
                      onCheckedChange={value => setPdfSettings(previous => ({ ...previous, isHeaderBold: value }))}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <Label htmlFor="bold-all-data-switch" className="text-xs font-bold cursor-pointer">All Data Text Bold</Label>
                    <Switch
                      id="bold-all-data-switch"
                      aria-label="Bold all PDF data text"
                      checked={pdfSettings.isAllTextBold}
                      onCheckedChange={value => setPdfSettings(previous => ({ ...previous, isAllTextBold: value }))}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <Label htmlFor="center-numbers-switch" className="text-xs font-bold cursor-pointer">Center / Align All Numbers</Label>
                    <Switch
                      id="center-numbers-switch"
                      aria-label="Center all PDF numbers"
                      checked={pdfSettings.isAllTextCentered}
                      onCheckedChange={value => setPdfSettings(previous => ({ ...previous, isAllTextCentered: value }))}
                    />
                  </div>
                </div>
              </div>

              {/* Column 3: Save & Reset Control Hub */}
              <div className="space-y-5">
                <Label className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Save &amp; Reset Control Hub
                </Label>
                <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700 bg-white dark:bg-slate-800 space-y-4">
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    All slider adjustments, typography toggles, and column formatting take immediate effect on screen, and are burned into generated PDF and Excel exports.
                  </p>
                  <div className="space-y-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSaveAllSettings}
                      className="w-full gap-2 rounded-xl bg-emerald-600 text-xs font-black text-white hover:bg-emerald-700 shadow-sm h-9"
                    >
                      <Save className="h-4 w-4" /> Save PDF Format Settings
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleResetAllSettings}
                      className="w-full gap-2 rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold h-9"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset to Default Format
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Lower Layout: Left = Column Settings & Header Names (Every Column), Right = Live PDF Preview */}
            <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-5">
              <div className="min-w-0 space-y-6 2xl:col-span-3">
                <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-700 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Label className="text-sm font-black text-amber-800 dark:text-amber-400 flex items-center gap-2">
                        <Columns className="h-4 w-4" /> Column Settings &amp; Custom Head Names (Every Column)
                      </Label>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Customize column header names and PDF formatting for all 13 columns: Previous Years (1-3), Quarters (Q1-Q4), 9-Month Total, Final Annual Total, Approved Budget, Demand Next Year, S.No, and Account Head.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-xs font-bold h-8 gap-1.5"
                      onClick={() => {
                        setColumnHeaderOverrides({});
                        setPdfSettings(prev => ({ ...prev, budgetColumns: {} }));
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset All Columns
                    </Button>
                  </div>

                  {/* Active Geometry Property Switcher */}
                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground mr-1">Active Geometry:</span>
                    {BUDGET_PDF_SLIDER_FIELDS.map(control => (
                      <Button
                        type="button"
                        key={control.key}
                        size="sm"
                        variant={activeColumnControl === control.key ? 'default' : 'outline'}
                        className={cn('rounded-xl text-xs font-bold h-7 px-3', activeColumnControl === control.key && 'bg-amber-600 hover:bg-amber-700 text-white')}
                        onClick={() => setActiveColumnControl(control.key)}
                      >
                        {control.label}
                      </Button>
                    ))}
                  </div>

                  {/* 13 Column Settings Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[620px] overflow-y-auto pr-1 custom-scrollbar">
                    {allBudgetColumnsConfig.map(col => {
                      const control = BUDGET_PDF_SLIDER_FIELDS.find(item => item.key === activeColumnControl)!;
                      const currentFormat = pdfSettings.budgetColumns?.[col.key];
                      const currentVal = currentFormat?.[activeColumnControl] ?? (
                        activeColumnControl === 'widthPt' ? col.defaultWidth
                          : activeColumnControl === 'heightPt' ? (pdfSettings.minCellHeight || 0)
                          : activeColumnControl === 'paddingPt' ? pdfSettings.cellPadding
                          : pdfSettings.fontSize
                      );
                      const currentAlign = currentFormat?.align ?? (col.key === 'sNo' ? 'center' : col.key === 'accountHead' ? 'left' : 'right');
                      const customHeader = columnHeaderOverrides[col.headerKey] ?? '';
                      const defaultName = langMode === 'pa' ? col.defaultHeaderPa : col.defaultHeaderEn;

                      return (
                        <div key={col.key} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-black text-slate-900 dark:text-slate-100">{col.label}</span>
                                {customHeader && (
                                  <span className="text-[9px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 px-1.5 py-0.5 rounded-full">
                                    Custom
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] text-muted-foreground block truncate">
                                Default: {defaultName}
                              </span>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-slate-400 hover:text-slate-700 shrink-0"
                              title={`Reset ${col.label}`}
                              onClick={() => resetSingleColumn(col.key, col.headerKey)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          </div>

                          {/* Header Name Override Input */}
                          <div className="space-y-1">
                            <Label className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                              Column Head Name
                            </Label>
                            <Input
                              value={customHeader}
                              onChange={e => updateColumnHeader(col.headerKey, e.target.value)}
                              placeholder={defaultName}
                              className="h-8 text-xs font-bold bg-white dark:bg-slate-900 rounded-lg"
                            />
                          </div>

                          {/* Active Geometry Slider */}
                          <div className="space-y-1.5">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span>{control.label}</span>
                              <span className="font-mono text-amber-700 dark:text-amber-400 font-bold">{currentVal} pt</span>
                            </div>
                            <Slider
                              aria-label={`${col.label} ${control.label}`}
                              min={control.min}
                              max={control.max}
                              step={control.step}
                              value={[currentVal]}
                              onValueChange={values => updateColumnFormat(col.key, activeColumnControl, values[0])}
                            />
                          </div>

                          {/* Alignment Dropdown */}
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <Label className="text-[10px] font-bold text-slate-600 dark:text-slate-300">Alignment</Label>
                            <select
                              aria-label={`${col.label} alignment`}
                              className="h-7 rounded-lg border border-input bg-background px-2 text-xs font-bold"
                              value={currentAlign}
                              onChange={event => updateColumnFormat(col.key, 'align', event.target.value as BudgetPdfColumnFormat['align'])}
                            >
                              <option value="left">Left</option>
                              <option value="center">Center</option>
                              <option value="right">Right</option>
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Exact Live PDF Preview, generated from current in-memory settings */}
              <div className="min-w-0 space-y-3 2xl:sticky 2xl:top-20 2xl:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-black">
                      <FileDown className="h-4 w-4 text-amber-600" /> Live PDF Preview
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Updates automatically after each adjustment
                    </p>
                  </div>
                  <span aria-live="polite" className={cn(
                    'rounded-full px-2.5 py-1 text-[10px] font-bold',
                    livePdfError ? 'bg-rose-100 text-rose-700'
                      : livePdfLoading ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-700'
                  )}>
                    {livePdfError ? 'Preview error' : livePdfLoading ? 'Updating…' : livePdfUrl ? 'Preview ready' : 'Preparing…'}
                  </span>
                </div>
                {livePdfError && (
                  <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                    {livePdfError}. You can still download the PDF using the report toolbar.
                  </p>
                )}
                <div className="min-h-[360px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-inner dark:border-slate-700 dark:bg-slate-800 sm:min-h-[500px]">
                  {livePdfUrl ? (
                    <iframe title="Live Approved Budget PDF Preview" src={livePdfUrl}
                      className="h-[420px] w-full bg-white sm:h-[640px] 2xl:h-[740px]" />
                  ) : (
                    <div className="flex h-[420px] items-center justify-center gap-2 text-sm text-slate-500">
                      {livePdfLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileDown className="h-5 w-5" />}
                      {livePdfLoading ? 'Rendering approved budget PDF…' : 'Open settings to generate a preview'}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" disabled={!livePdfUrl}
                    className="gap-1.5 rounded-xl text-xs font-bold"
                    onClick={() => { if (livePdfUrl) window.open(livePdfUrl, '_blank', 'noopener,noreferrer'); }}>
                    <Maximize2 className="h-3.5 w-3.5" /> Open Full PDF Preview
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={handleExportPdf}
                    className="gap-1.5 rounded-xl text-xs font-bold">
                    <FileDown className="h-3.5 w-3.5" /> Download PDF
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Official Report Document Body */}
      <Card className="border border-slate-300 dark:border-slate-700 shadow-md bg-white text-slate-900 print:border-none print:shadow-none print:m-0">
        <CardContent className="p-8 sm:p-12 space-y-6">
          {/* Official SGPC Institutional Header */}
          <div className="text-center space-y-2 border-b border-slate-300 pb-6">
            <div className="text-2xl font-serif font-black tracking-wider text-slate-950">
              {reportLabel('ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥', 'IK ONKAR WAHEGURU JI KI FATEH')}
            </div>
            <div className="text-sm font-bold uppercase tracking-widest text-slate-700">
              {langMode === 'pa'
                ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ, ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ'
                : langMode === 'bilingual'
                ? 'ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ, ਸ੍ਰੀ ਅੰਮ੍ਰਿਤਸਰ (Shiromani Gurdwara Parbandhak Committee)'
                : 'Shiromani Gurdwara Parbandhak Committee, Sri Amritsar'}
            </div>
            <div className="text-2xl font-black tracking-tight uppercase text-amber-950 pt-1">
              {effectiveInstitutionName}
            </div>
            <div className="text-sm font-semibold tracking-wide text-slate-800">
              {langMode === 'pa' ? (
                <>
                  ਬਜਟ ਦਾ ਨਾਮ: <span className="font-black text-slate-950">{effectiveBudgetName.toUpperCase()}</span>
                  {' • '}
                  ਬਜਟ ਮੱਦ: <span className="font-black text-slate-950">{effectiveBudgetHead.toUpperCase()}</span>
                </>
              ) : langMode === 'bilingual' ? (
                <>
                  ਬਜਟ ਨਾਮ / BUDGET: <span className="font-black text-slate-950">{effectiveBudgetName.toUpperCase()}</span>
                  {' • '}
                  ਮੱਦ / HEAD: <span className="font-black text-slate-950">{effectiveBudgetHead.toUpperCase()}</span>
                </>
              ) : (
                <>
                  BUDGET NAME: <span className="font-black text-slate-950">{effectiveBudgetName.toUpperCase()}</span>
                  {' • '}
                  BUDGET HEAD: <span className="font-black text-slate-950">{effectiveBudgetHead.toUpperCase()}</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-mono font-medium text-slate-600 pt-2">
              <span>
                {reportLabel('ਵਿੱਤੀ ਸਾਲ:', 'FINANCIAL YEAR:')}{' '}
                <strong className="text-slate-900">{useGurmukhiDigits ? toGurmukhiDigits(effectiveFinancialYear) : effectiveFinancialYear}</strong>
              </span>
              <span>•</span>
              <span>
                {reportLabel('ਬਜਟ ਆਈ.ਡੀ:', 'BUDGET ID:')}{' '}
                <strong className="text-slate-900">{budget.budgetId}</strong>
              </span>
              <span>•</span>
              <span>
                {reportLabel('ਵਰਜਨ:', 'VERSION:')}{' '}
                <strong className="text-slate-900">{effectiveVersion}</strong>
              </span>
              <span>•</span>
              <span>
                {reportLabel('ਸਥਿਤੀ:', 'STATUS:')}{' '}
                <strong className="uppercase text-amber-800 font-bold">{statusLabel}</strong>
              </span>
            </div>
          </div>

          {/* Unified Report Table with dynamic formatting */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-slate-400 min-w-max border-separate border-spacing-0">
              <thead>
                <tr className="bg-slate-200 text-slate-900 border-b border-slate-400">
                  <th style={getColStyle('sNo', true)} className="border border-slate-400">
                    {columnHeaderOverrides.sNo || (langMode === 'pa' ? 'ਲੜੀ' : langMode === 'bilingual' ? 'ਲੜੀ (S.No)' : 'S.No')}
                  </th>
                  <th style={getColStyle('accountHead', true)} className="border border-slate-400 truncate">
                    {columnHeaderOverrides.accountHead || (langMode === 'pa'
                      ? 'ਨਾਮ ਖਾਤਾ'
                      : langMode === 'bilingual'
                      ? 'ਨਾਮ ਖਾਤਾ (Head)'
                      : 'Account Head')}
                  </th>
                  <th style={getColStyle('previousYear1', true)} className="border border-slate-400 whitespace-nowrap">
                    {columnHeaderOverrides.previousYear1 || (
                      <>
                        {historicalHeaders[0]}
                        <span className="block text-[9px] font-normal text-slate-600">
                          {reportLabel('ਅਸਲ', 'Actual')}
                        </span>
                      </>
                    )}
                  </th>
                  <th style={getColStyle('previousYear2', true)} className="border border-slate-400 whitespace-nowrap">
                    {columnHeaderOverrides.previousYear2 || (
                      <>
                        {historicalHeaders[1]}
                        <span className="block text-[9px] font-normal text-slate-600">
                          {reportLabel('ਅਸਲ', 'Actual')}
                        </span>
                      </>
                    )}
                  </th>
                  <th style={getColStyle('previousYear3', true)} className="border border-slate-400 whitespace-nowrap">
                    {columnHeaderOverrides.previousYear3 || (
                      <>
                        {historicalHeaders[2]}
                        <span className="block text-[9px] font-normal text-slate-600">
                          {reportLabel('ਅਸਲ', 'Actual')}
                        </span>
                      </>
                    )}
                  </th>
                  <th style={getColStyle('q1', true)} className="border border-slate-400 whitespace-nowrap">
                    {columnHeaderOverrides.q1 || reportLabel('ਤਿਮਾਹੀ ੧', 'Q1')}
                  </th>
                  <th style={getColStyle('q2', true)} className="border border-slate-400 whitespace-nowrap">
                    {columnHeaderOverrides.q2 || reportLabel('ਤਿਮਾਹੀ ੨', 'Q2')}
                  </th>
                  <th style={getColStyle('q3', true)} className="border border-slate-400 whitespace-nowrap">
                    {columnHeaderOverrides.q3 || reportLabel('ਤਿਮਾਹੀ ੩', 'Q3')}
                  </th>
                  <th style={getColStyle('q1q2q3', true)} className="border border-slate-400 whitespace-nowrap font-bold bg-slate-300/60">
                    {columnHeaderOverrides.q1q2q3 || reportLabel('੯ ਮਹੀਨੇ ਜੋੜ', 'Q1+Q2+Q3')}
                  </th>
                  <th style={getColStyle('q4', true)} className="border border-slate-400 whitespace-nowrap">
                    {columnHeaderOverrides.q4 || reportLabel('ਤਿਮਾਹੀ ੪', 'Q4')}
                  </th>
                  <th style={getColStyle('fyTotal', true)} className="border border-slate-400 whitespace-nowrap font-bold bg-slate-300/80">
                    {columnHeaderOverrides.fyTotal || reportLabel('ਸਾਲਾਨਾ ਕੁੱਲ', `${effectiveFinancialYear} Total`)}
                  </th>
                  <th style={getColStyle('approved', true)} className="border border-slate-400 whitespace-nowrap font-bold bg-amber-100/50">
                    {columnHeaderOverrides.approved || reportLabel('ਪ੍ਰਵਾਨਿਤ ਬਜਟ', 'Approved Budget')}
                  </th>
                  <th style={getColStyle('demand', true)} className="border border-slate-400 whitespace-nowrap">
                    {columnHeaderOverrides.demand || reportLabel('ਅਗਲੇ ਸਾਲ ਮੰਗ', 'Demand Next Year')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* 1. INCOME SECTION */}
                <tr className="bg-blue-100/70 font-bold border-y border-slate-400">
                  <td colSpan={13} style={bodyCellStyle} className="p-2 text-blue-950 uppercase tracking-wide">
                    {langMode === 'pa'
                      ? '੧. ਆਮਦਨ (INCOME)'
                      : langMode === 'bilingual'
                      ? '੧. ਆਮਦਨ (INCOME HEADS)'
                      : '1. INCOME HEADS'}
                  </td>
                </tr>
                {incomeHeads.map(h => {
                  const c = computeRow(h);
                  const isModified = Boolean(rowOverrides[h.headId]);
                  return (
                    <tr key={h.headId} className={cn("border-b border-slate-300 hover:bg-slate-50 transition-colors", isModified && "bg-amber-50/30")}>
                      <td style={getColStyle('sNo')} className="border-r border-slate-300 font-mono">
                        {formatSortOrder(h.sortOrder)}
                      </td>
                      <td style={getColStyle('accountHead')} className="border-r border-slate-300 truncate">
                        {renderHeadTitle(h)}
                      </td>
                      <td style={getColStyle('previousYear1')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.y1)}</td>
                      <td style={getColStyle('previousYear2')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.y2)}</td>
                      <td style={getColStyle('previousYear3')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.y3)}</td>
                      <td style={getColStyle('q1')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q1)}</td>
                      <td style={getColStyle('q2')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q2)}</td>
                      <td style={getColStyle('q3')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q3)}</td>
                      <td style={getColStyle('q1q2q3')} className="border-r border-slate-300 font-mono tabular-nums font-bold bg-slate-100 whitespace-nowrap">{fmt(c.q1q2q3)}</td>
                      <td style={getColStyle('q4')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q4)}</td>
                      <td style={getColStyle('fyTotal')} className="border-r border-slate-300 font-mono tabular-nums font-bold bg-slate-100 whitespace-nowrap">{fmt(c.fyTotal)}</td>
                      <td style={getColStyle('approved')} className="border-r border-slate-300 font-mono tabular-nums font-bold text-sky-900 bg-sky-50/50 whitespace-nowrap">{fmt(c.approved)}</td>
                      <td style={getColStyle('demand')} className="p-1.5 font-mono tabular-nums whitespace-nowrap">{fmt(c.demand)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-200/90 font-bold border-y-2 border-slate-400">
                  <td style={getColStyle('sNo')} className="border-r border-slate-400"></td>
                  <td style={getColStyle('accountHead')} className="border-r border-slate-400 font-black truncate" title={langMode === 'pa' ? 'ਆਮਦਨ ਜੋੜ' : langMode === 'bilingual' ? 'ਆਮਦਨ ਜੋੜ (TOTAL INCOME)' : 'TOTAL INCOME'}>
                    {langMode === 'pa'
                      ? 'ਆਮਦਨ ਜੋੜ'
                      : langMode === 'bilingual'
                      ? 'ਆਮਦਨ ਜੋੜ (TOTAL INCOME)'
                      : 'TOTAL INCOME'}
                  </td>
                  <td style={getColStyle('previousYear1')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(incomeSum.y1)}</td>
                  <td style={getColStyle('previousYear2')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(incomeSum.y2)}</td>
                  <td style={getColStyle('previousYear3')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(incomeSum.y3)}</td>
                  <td style={getColStyle('q1')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(incomeSum.q1)}</td>
                  <td style={getColStyle('q2')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(incomeSum.q2)}</td>
                  <td style={getColStyle('q3')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(incomeSum.q3)}</td>
                  <td style={getColStyle('q1q2q3')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-slate-300/70 whitespace-nowrap">{fmt(incomeSum.q1q2q3)}</td>
                  <td style={getColStyle('q4')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(incomeSum.q4)}</td>
                  <td style={getColStyle('fyTotal')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-slate-300/90 whitespace-nowrap">{fmt(incomeSum.fyTotal)}</td>
                  <td style={getColStyle('approved')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-amber-100/60 whitespace-nowrap">{fmt(incomeSum.approved)}</td>
                  <td style={getColStyle('demand')} className="p-2 font-mono tabular-nums font-bold whitespace-nowrap">{fmt(incomeSum.demand)}</td>
                </tr>

                {/* 2. P/L SUPPORT SECTION */}
                <tr className="bg-amber-100/70 font-bold border-y border-slate-400">
                  <td colSpan={13} style={bodyCellStyle} className="p-2 text-amber-950 uppercase tracking-wide">
                    {langMode === 'pa'
                      ? '੨. ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ (P/L)'
                      : langMode === 'bilingual'
                      ? '੨. ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ (P/L SUPPORT FROM SGPC FUNDS)'
                      : '2. P/L FINANCIAL SUPPORT (FROM SGPC FUNDS)'}
                  </td>
                </tr>
                {plHeads.map(h => {
                  const c = computeRow(h);
                  const isModified = Boolean(rowOverrides[h.headId]);
                  return (
                    <tr key={h.headId} className={cn("border-b border-slate-300 hover:bg-slate-50 transition-colors", isModified && "bg-amber-50/30")}>
                      <td style={getColStyle('sNo')} className="border-r border-slate-300 font-mono">
                        {formatSortOrder(h.sortOrder)}
                      </td>
                      <td style={getColStyle('accountHead')} className="border-r border-slate-300 truncate">
                        {renderHeadTitle(h)}
                      </td>
                      <td style={getColStyle('previousYear1')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.y1)}</td>
                      <td style={getColStyle('previousYear2')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.y2)}</td>
                      <td style={getColStyle('previousYear3')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.y3)}</td>
                      <td style={getColStyle('q1')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q1)}</td>
                      <td style={getColStyle('q2')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q2)}</td>
                      <td style={getColStyle('q3')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q3)}</td>
                      <td style={getColStyle('q1q2q3')} className="border-r border-slate-300 font-mono tabular-nums font-bold bg-slate-100 whitespace-nowrap">{fmt(c.q1q2q3)}</td>
                      <td style={getColStyle('q4')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q4)}</td>
                      <td style={getColStyle('fyTotal')} className="border-r border-slate-300 font-mono tabular-nums font-bold bg-slate-100 whitespace-nowrap">{fmt(c.fyTotal)}</td>
                      <td style={getColStyle('approved')} className="border-r border-slate-300 font-mono tabular-nums font-bold text-amber-900 bg-amber-50/50 whitespace-nowrap">{fmt(c.approved)}</td>
                      <td style={getColStyle('demand')} className="p-1.5 font-mono tabular-nums whitespace-nowrap">{fmt(c.demand)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-amber-100/90 font-bold border-y-2 border-slate-400">
                  <td style={getColStyle('sNo')} className="border-r border-slate-400"></td>
                  <td style={getColStyle('accountHead')} className="border-r border-slate-400 font-black truncate" title={langMode === 'pa' ? 'ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ' : langMode === 'bilingual' ? 'ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ (TOTAL P/L SUPPORT)' : 'TOTAL P/L SUPPORT'}>
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ (TOTAL P/L SUPPORT)'
                      : 'TOTAL P/L SUPPORT'}
                  </td>
                  <td style={getColStyle('previousYear1')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(plSum.y1)}</td>
                  <td style={getColStyle('previousYear2')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(plSum.y2)}</td>
                  <td style={getColStyle('previousYear3')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(plSum.y3)}</td>
                  <td style={getColStyle('q1')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(plSum.q1)}</td>
                  <td style={getColStyle('q2')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(plSum.q2)}</td>
                  <td style={getColStyle('q3')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(plSum.q3)}</td>
                  <td style={getColStyle('q1q2q3')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-amber-200/70 whitespace-nowrap">{fmt(plSum.q1q2q3)}</td>
                  <td style={getColStyle('q4')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(plSum.q4)}</td>
                  <td style={getColStyle('fyTotal')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-amber-200/90 whitespace-nowrap">{fmt(plSum.fyTotal)}</td>
                  <td style={getColStyle('approved')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-amber-200 whitespace-nowrap">{fmt(plSum.approved)}</td>
                  <td style={getColStyle('demand')} className="p-2 font-mono tabular-nums font-bold whitespace-nowrap">{fmt(plSum.demand)}</td>
                </tr>

                {/* Combined Inflow Row */}
                <tr className="bg-emerald-100/90 font-black border-y-2 border-slate-500 text-emerald-950">
                  <td style={getColStyle('sNo')} className="border-r border-slate-400"></td>
                  <td style={getColStyle('accountHead')} className="border-r border-slate-400 font-black truncate" title={langMode === 'pa' ? 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ)' : langMode === 'bilingual' ? 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ) / TOTAL INFLOW' : 'TOTAL (INCOME + SUPPORT)'}>
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ)'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ) / TOTAL INFLOW'
                      : 'TOTAL (INCOME + SUPPORT)'}
                  </td>
                  <td style={getColStyle('previousYear1')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.y1)}</td>
                  <td style={getColStyle('previousYear2')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.y2)}</td>
                  <td style={getColStyle('previousYear3')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.y3)}</td>
                  <td style={getColStyle('q1')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.q1)}</td>
                  <td style={getColStyle('q2')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.q2)}</td>
                  <td style={getColStyle('q3')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.q3)}</td>
                  <td style={getColStyle('q1q2q3')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-emerald-200/70 whitespace-nowrap">{fmt(totalIncomeAndPl.q1q2q3)}</td>
                  <td style={getColStyle('q4')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.q4)}</td>
                  <td style={getColStyle('fyTotal')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-emerald-200/90 whitespace-nowrap">{fmt(totalIncomeAndPl.fyTotal)}</td>
                  <td style={getColStyle('approved')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-emerald-200 whitespace-nowrap">{fmt(totalIncomeAndPl.approved)}</td>
                  <td style={getColStyle('demand')} className="p-2 font-mono tabular-nums font-bold whitespace-nowrap">{fmt(totalIncomeAndPl.demand)}</td>
                </tr>

                {/* 3. EXPENSES SECTION */}
                <tr className="bg-rose-100/70 font-bold border-y border-slate-400">
                  <td colSpan={13} style={bodyCellStyle} className="p-2 text-rose-950 uppercase tracking-wide">
                    {langMode === 'pa'
                      ? '੩. ਖ਼ਰਚੇ (੬੧ ਮੱਦਾਂ)'
                      : langMode === 'bilingual'
                      ? '੩. ਖ਼ਰਚੇ (੬੧ ਮੱਦਾਂ) / INSTITUTIONAL OPERATING EXPENDITURE'
                      : '3. INSTITUTIONAL OPERATING EXPENDITURE (61 HEADS)'}
                  </td>
                </tr>
                {expenseHeads.map(h => {
                  const c = computeRow(h);
                  const isModified = Boolean(rowOverrides[h.headId]);
                  return (
                    <tr key={h.headId} className={cn("border-b border-slate-300 hover:bg-slate-50 transition-colors", isModified && "bg-amber-50/30")}>
                      <td style={getColStyle('sNo')} className="border-r border-slate-300 font-mono">
                        {formatSortOrder(h.sortOrder)}
                      </td>
                      <td style={getColStyle('accountHead')} className="border-r border-slate-300 truncate">
                        {renderHeadTitle(h)}
                      </td>
                      <td style={getColStyle('previousYear1')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.y1)}</td>
                      <td style={getColStyle('previousYear2')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.y2)}</td>
                      <td style={getColStyle('previousYear3')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.y3)}</td>
                      <td style={getColStyle('q1')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q1)}</td>
                      <td style={getColStyle('q2')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q2)}</td>
                      <td style={getColStyle('q3')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q3)}</td>
                      <td style={getColStyle('q1q2q3')} className="border-r border-slate-300 font-mono tabular-nums font-bold bg-slate-100 whitespace-nowrap">{fmt(c.q1q2q3)}</td>
                      <td style={getColStyle('q4')} className="border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.q4)}</td>
                      <td style={getColStyle('fyTotal')} className="border-r border-slate-300 font-mono tabular-nums font-bold bg-slate-100 whitespace-nowrap">{fmt(c.fyTotal)}</td>
                      <td style={getColStyle('approved')} className="border-r border-slate-300 font-mono tabular-nums font-bold text-rose-900 bg-rose-50/50 whitespace-nowrap">{fmt(c.approved)}</td>
                      <td style={getColStyle('demand')} className="p-1.5 font-mono tabular-nums whitespace-nowrap">{fmt(c.demand)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-rose-100/90 font-bold border-y-2 border-slate-400">
                  <td style={getColStyle('sNo')} className="border-r border-slate-400"></td>
                  <td style={getColStyle('accountHead')} className="border-r border-slate-400 font-black truncate" title={langMode === 'pa' ? 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ' : langMode === 'bilingual' ? 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ (TOTAL EXPENDITURE)' : 'TOTAL EXPENDITURE'}>
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ (TOTAL EXPENDITURE)'
                      : 'TOTAL EXPENDITURE'}
                  </td>
                  <td style={getColStyle('previousYear1')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(expenseSum.y1)}</td>
                  <td style={getColStyle('previousYear2')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(expenseSum.y2)}</td>
                  <td style={getColStyle('previousYear3')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(expenseSum.y3)}</td>
                  <td style={getColStyle('q1')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(expenseSum.q1)}</td>
                  <td style={getColStyle('q2')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(expenseSum.q2)}</td>
                  <td style={getColStyle('q3')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(expenseSum.q3)}</td>
                  <td style={getColStyle('q1q2q3')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-rose-200/70 whitespace-nowrap">{fmt(expenseSum.q1q2q3)}</td>
                  <td style={getColStyle('q4')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(expenseSum.q4)}</td>
                  <td style={getColStyle('fyTotal')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-rose-200/90 whitespace-nowrap">{fmt(expenseSum.fyTotal)}</td>
                  <td style={getColStyle('approved')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-rose-200 whitespace-nowrap">{fmt(expenseSum.approved)}</td>
                  <td style={getColStyle('demand')} className="p-2 font-mono tabular-nums font-bold whitespace-nowrap">{fmt(expenseSum.demand)}</td>
                </tr>

                {/* Surplus / Deficit Row */}
                <tr className="bg-amber-100/90 font-black border-y border-slate-400 text-amber-950">
                  <td style={getColStyle('sNo')} className="border-r border-slate-400"></td>
                  <td style={getColStyle('accountHead')} className="border-r border-slate-400 font-black truncate" title={langMode === 'pa' ? 'ਬੱਚਤ / ਘਾਟਾ' : langMode === 'bilingual' ? 'ਬੱਚਤ / ਘਾਟਾ (SURPLUS / DEFICIT)' : 'SURPLUS / DEFICIT'}>
                    {langMode === 'pa'
                      ? 'ਬੱਚਤ / ਘਾਟਾ'
                      : langMode === 'bilingual'
                      ? 'ਬੱਚਤ / ਘਾਟਾ (SURPLUS / DEFICIT)'
                      : 'SURPLUS / DEFICIT'}
                  </td>
                  <td style={getColStyle('previousYear1')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(surplus.y1)}</td>
                  <td style={getColStyle('previousYear2')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(surplus.y2)}</td>
                  <td style={getColStyle('previousYear3')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(surplus.y3)}</td>
                  <td style={getColStyle('q1')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(surplus.q1)}</td>
                  <td style={getColStyle('q2')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(surplus.q2)}</td>
                  <td style={getColStyle('q3')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(surplus.q3)}</td>
                  <td style={getColStyle('q1q2q3')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-amber-200/70 whitespace-nowrap">{fmt(surplus.q1q2q3)}</td>
                  <td style={getColStyle('q4')} className="border-r border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(surplus.q4)}</td>
                  <td style={getColStyle('fyTotal')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-amber-200/90 whitespace-nowrap">{fmt(surplus.fyTotal)}</td>
                  <td style={getColStyle('approved')} className="border-r border-slate-400 font-mono tabular-nums font-black bg-amber-200 whitespace-nowrap">{fmt(surplus.approved)}</td>
                  <td style={getColStyle('demand')} className="p-2 font-mono tabular-nums font-bold whitespace-nowrap">{fmt(surplus.demand)}</td>
                </tr>

                {/* Grand Total Balanced */}
                <tr className="bg-slate-300 font-black border-t-2 border-slate-700 text-slate-950">
                  <td style={getColStyle('sNo')} className="border-r border-slate-500"></td>
                  <td style={getColStyle('accountHead')} className="border-r border-slate-500 font-black truncate" title={langMode === 'pa' ? 'ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ' : langMode === 'bilingual' ? 'ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ / GRAND TOTAL BALANCED' : 'GRAND TOTAL BALANCED'}>
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ / GRAND TOTAL BALANCED'
                      : 'GRAND TOTAL BALANCED'}
                  </td>
                  <td style={getColStyle('previousYear1')} className="border-r border-slate-500 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.y1)}</td>
                  <td style={getColStyle('previousYear2')} className="border-r border-slate-500 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.y2)}</td>
                  <td style={getColStyle('previousYear3')} className="border-r border-slate-500 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.y3)}</td>
                  <td style={getColStyle('q1')} className="border-r border-slate-500 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.q1)}</td>
                  <td style={getColStyle('q2')} className="border-r border-slate-500 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.q2)}</td>
                  <td style={getColStyle('q3')} className="border-r border-slate-500 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.q3)}</td>
                  <td style={getColStyle('q1q2q3')} className="border-r border-slate-500 font-mono tabular-nums font-black bg-slate-400/70 whitespace-nowrap">{fmt(totalIncomeAndPl.q1q2q3)}</td>
                  <td style={getColStyle('q4')} className="border-r border-slate-500 font-mono tabular-nums whitespace-nowrap">{fmt(totalIncomeAndPl.q4)}</td>
                  <td style={getColStyle('fyTotal')} className="border-r border-slate-500 font-mono tabular-nums font-black bg-slate-400/90 whitespace-nowrap">{fmt(totalIncomeAndPl.fyTotal)}</td>
                  <td style={getColStyle('approved')} className="border-r border-slate-500 font-mono tabular-nums font-black bg-amber-200 whitespace-nowrap">{fmt(totalIncomeAndPl.approved)}</td>
                  <td style={getColStyle('demand')} className="p-2 font-mono tabular-nums font-bold whitespace-nowrap">{fmt(totalIncomeAndPl.demand)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Institutional Sign-off Footer */}
          <div className="pt-10 border-t border-slate-300 print:pt-14">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center text-xs font-semibold text-slate-700">
              <div className="space-y-6">
                <div className="border-b-2 border-slate-400 pb-1 font-bold text-slate-800 tracking-wide min-h-[28px] flex items-end justify-center">
                  Accountant / Cashier
                </div>
                <p className="text-[11px] font-black uppercase text-slate-800 tracking-wider">
                  {langMode === 'pa'
                    ? 'ਤਿਆਰ ਕਰਤਾ (ਲੇਖਾਕਾਰ)'
                    : langMode === 'bilingual'
                    ? 'ਤਿਆਰ ਕਰਤਾ / Prepared By'
                    : 'Prepared By (Accountant)'}
                </p>
                <p className="text-[9px] text-slate-400 font-medium">Internal Ledger Verification</p>
              </div>

              <div className="space-y-6">
                <div className="border-b-2 border-slate-400 pb-1 font-bold text-slate-800 tracking-wide min-h-[28px] flex items-end justify-center">
                  Principal / Incharge / Manager
                </div>
                <p className="text-[11px] font-black uppercase text-slate-800 tracking-wider">
                  {langMode === 'pa'
                    ? 'ਪੜਤਾਲ ਕਰਤਾ (ਪ੍ਰਿੰਸੀਪਲ / ਮੈਨੇਜਰ)'
                    : langMode === 'bilingual'
                    ? 'ਪੜਤਾਲ ਕਰਤਾ / Verified By'
                    : 'Verified By (Principal / Manager)'}
                </p>
                <p className="text-[9px] text-slate-400 font-medium">Institutional Authority</p>
              </div>

              <div className="space-y-6">
                <div className="border-b-2 border-slate-400 pb-1 font-bold text-slate-800 tracking-wide min-h-[28px] flex items-end justify-center">
                  SGPC Internal Audit Wing
                </div>
                <p className="text-[11px] font-black uppercase text-slate-800 tracking-wider">
                  {langMode === 'pa'
                    ? 'ਆਡਿਟ ਸ਼ਾਖਾ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ)'
                    : langMode === 'bilingual'
                    ? 'ਆਡਿਟ ਸ਼ਾਖਾ / Internal Audit Wing'
                    : 'Audited By (Internal Audit)'}
                </p>
                <p className="text-[9px] text-slate-400 font-medium">Head Office Inspection</p>
              </div>

              <div className="space-y-6">
                <div className="border-b-2 border-slate-400 pb-1 font-bold text-slate-800 tracking-wide min-h-[28px] flex items-end justify-center">
                  {budget.approvedBy || 'Director / Secretary, SGPC'}
                </div>
                <p className="text-[11px] font-black uppercase text-slate-800 tracking-wider">
                  {langMode === 'pa'
                    ? 'ਪ੍ਰਵਾਨਗੀ (ਡਾਇਰੈਕਟਰ / ਸਕੱਤਰ ਸਾਹਿਬ)'
                    : langMode === 'bilingual'
                    ? 'ਪ੍ਰਵਾਨਗੀ / Approved By (SGPC)'
                    : 'Approved By (Secretary / President)'}
                </p>
                <p className="text-[9px] text-slate-400 font-medium">Directorate of Education</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  // Portaling is needed so full screen is not clipped by the dashboard layout.
  return isBudgetFullScreen && typeof document !== 'undefined'
    ? createPortal(budgetWorkspace, document.body)
    : budgetWorkspace;
}
