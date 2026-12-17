'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Printer, FileSpreadsheet, FileDown, ShieldCheck, Languages, Settings2, Save, RotateCcw, HardDrive, Columns, Loader2, Maximize2, Minimize2, ZoomIn, ZoomOut, Eye, EyeOff, FileText, Table as TableIcon, Link2, Sparkles, ChevronLeft, ChevronRight } from 'lucide-react';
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
  orientation: 'landscape',
  customWidthPt: 842,
  customHeightPt: 595,
  pageMarginPt: 24,
  lineWidth: 0.35,
  showQr: true,
  showSignatures: true,
  showFooter: true,
  showWatermark: true,
  repeatTableHeaders: true,
  linkQuarterColumns: false,
  footerNote: '',
  presetName: 'SGPC Official A4 Landscape',
};


type BudgetPdfSliderField = 'widthPt' | 'heightPt' | 'paddingPt' | 'fontSizePt';

const BUDGET_PDF_SLIDER_FIELDS: ReadonlyArray<{
  key: BudgetPdfSliderField;
  label: string;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'widthPt', label: 'Column Width', min: 12, max: 300, step: 1 },
  { key: 'heightPt', label: 'Row Height', min: 0, max: 100, step: 1 },
  { key: 'paddingPt', label: 'Cell Padding', min: 0, max: 20, step: 0.5 },
  { key: 'fontSizePt', label: 'Font Size', min: 4, max: 20, step: 0.5 },
];

const BUDGET_PDF_PRESETS: ReadonlyArray<{
  name: string;
  patch: Partial<PdfSettings>;
}> = [
  {
    name: 'SGPC Official A4 Landscape',
    patch: { pageSize: 'a4', orientation: 'landscape', fontSize: 7, cellPadding: 2, minCellHeight: 0, lineWidth: 0.35, pageMarginPt: 24, isHeaderBold: true },
  },
  {
    name: 'Executive A3 Wide',
    patch: { pageSize: 'a3', orientation: 'landscape', fontSize: 8.5, cellPadding: 3, minCellHeight: 14, lineWidth: 0.45, pageMarginPt: 28, isHeaderBold: true },
  },
  {
    name: 'Legal Audit Register',
    patch: { pageSize: 'legal', orientation: 'landscape', fontSize: 7.5, cellPadding: 2.5, minCellHeight: 10, lineWidth: 0.4, pageMarginPt: 22, isHeaderBold: true },
  },
  {
    name: 'Compact Portrait Summary',
    patch: { pageSize: 'a4', orientation: 'portrait', fontSize: 5.5, cellPadding: 1.5, minCellHeight: 0, lineWidth: 0.3, pageMarginPt: 16, isHeaderBold: true },
  },
];

const QUARTER_KEYS: ReadonlyArray<BudgetPdfColumnKey> = ['q1', 'q2', 'q3', 'q4'];

type SettingsSectionId = 'layout' | 'header' | 'columns' | 'rows' | 'fonts' | 'totals' | 'signatures' | 'footer';

export function BudgetReportView({ budget }: BudgetReportViewProps) {
  const { toast } = useToast();
  const { exportPdf } = useReportContext();
  const { isPunjabi, toGurmukhiDigits } = useLanguage();

  // Language & digit preference
  const [langMode, setLangMode] = React.useState<ReportLangMode>(isPunjabi ? 'pa' : 'bilingual');
  const [useGurmukhiDigits, setUseGurmukhiDigits] = React.useState(false);

  // Authoritative Preview controls — Data Sheet is first option by default
  const [previewMode, setPreviewMode] = React.useState<'table' | 'pdf'>('table');
  const [zoomPct, setZoomPct] = React.useState<number>(100);
  const [fitMode, setFitMode] = React.useState<'width' | 'page'>('width');
  const [pdfPageCount, setPdfPageCount] = React.useState<number>(1);
  const [currentPage, setCurrentPage] = React.useState<number>(1);
  const [activeSettingsSection, setActiveSettingsSection] = React.useState<SettingsSectionId>('layout');
  const [selectedColumnKey, setSelectedColumnKey] = React.useState<BudgetPdfColumnKey>('accountHead');
  const [metadataOverrides, setMetadataOverrides] = React.useState<BudgetMetadataOverrides>(() => {
    try {
      const key = `sgpc_approved_budget_metadata_${budget.budgetId}`;
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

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

  // Column Header overrides (kept for saved legacy override compatibility)
  const [columnHeaderOverrides, setColumnHeaderOverrides] = React.useState<BudgetColumnHeaderOverrides>(() => {
    try {
      const key = `sgpc_approved_budget_col_headers_${budget.budgetId}`;
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  const updateColumnFormat = (
    columnKey: BudgetPdfColumnKey,
    field: keyof BudgetPdfColumnFormat,
    value: number | BudgetPdfColumnFormat['align'] | boolean
  ) => {
    setPdfSettings(previous => {
      const budgetColumns = { ...(previous.budgetColumns ?? {}) };
      const shouldLinkQuarters = Boolean(previous.linkQuarterColumns) && QUARTER_KEYS.includes(columnKey) && field !== 'visible';
      const targets = shouldLinkQuarters ? QUARTER_KEYS : [columnKey];
      targets.forEach(key => {
        budgetColumns[key] = { ...(budgetColumns[key] ?? {}), [field]: value };
      });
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

  const [isUploadingToDrive, setIsUploadingToDrive] = React.useState(false);

  // Unified PDF Settings drawer open state
  const [showSettingsPanel, setShowSettingsPanel] = React.useState<boolean>(false);
  const [isBudgetFullScreen, setIsBudgetFullScreen] = React.useState(false);
  const [livePdfUrl, setLivePdfUrl] = React.useState<string | null>(null);
  const [livePdfLoading, setLivePdfLoading] = React.useState(false);
  const [livePdfError, setLivePdfError] = React.useState<string | null>(null);
  const livePdfUrlRef = React.useRef<string | null>(null);
  const livePdfRequestRef = React.useRef(0);
  const pdfIframeRef = React.useRef<HTMLIFrameElement | null>(null);

  // Always render the authoritative jsPDF document used for Preview, Print, and Download.
  React.useEffect(() => {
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
        const totalPages = Math.max(1, (doc as any).internal?.pages?.length ? (doc as any).internal.pages.length - 1 : 1);
        const url = URL.createObjectURL(doc.output('blob'));
        if (request !== livePdfRequestRef.current) {
          URL.revokeObjectURL(url);
          return;
        }
        const previousUrl = livePdfUrlRef.current;
        livePdfUrlRef.current = url;
        setPdfPageCount(totalPages);
        setCurrentPage(prev => Math.min(Math.max(1, prev), totalPages));
        setLivePdfUrl(url);
        setLivePdfLoading(false);
        if (previousUrl) window.setTimeout(() => URL.revokeObjectURL(previousUrl), 1000);
      } catch (error) {
        if (request !== livePdfRequestRef.current) return;
        setLivePdfError(error instanceof Error ? error.message : 'PDF preview could not be generated.');
        setLivePdfLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timeout);
      livePdfRequestRef.current += 1;
    };
  }, [budget, langMode, useGurmukhiDigits, pdfSettings, rowOverrides, columnHeaderOverrides, metadataOverrides]);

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
        window.localStorage.setItem(`sgpc_approved_budget_metadata_${budget.budgetId}`, JSON.stringify(metadataOverrides));
      }
      toast({
        title: isPunjabi ? 'ਪੀ.ਡੀ.ਐਫ਼ ਸੈਟਿੰਗਾਂ ਸੁਰੱਖਿਅਤ' : 'PDF Settings Saved',
        description: isPunjabi
          ? 'ਪੀ.ਡੀ.ਐਫ਼ ਲੇਆਊਟ, ਕਾਲਮ, ਫੌਂਟ ਅਤੇ ਪ੍ਰਿੰਟ ਸੈਟਿੰਗਾਂ ਸੁਰੱਖਿਅਤ ਹੋ ਗਈਆਂ ਹਨ।'
          : 'Unified PDF layout, typography, column matrix, and header/footer settings saved. Approved figures remain immutable.'
      });
    } catch (err: unknown) {
      toast({ title: 'Save Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Reset all overrides & format settings
  const handleResetAllSettings = () => {
    setPdfSettings(defaultBudgetPdfSettings);
    setColumnHeaderOverrides({});
    setMetadataOverrides({});
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('sgpc_approved_budget_pdf_settings');
        window.localStorage.removeItem(`sgpc_approved_budget_col_headers_${budget.budgetId}`);
        window.localStorage.removeItem(`sgpc_approved_budget_metadata_${budget.budgetId}`);
      }
      toast({ title: 'PDF Format Reset', description: 'All unified PDF formatting settings restored to official defaults.' });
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
      a.remove();
      URL.revokeObjectURL(url);
      toast({
        title: langMode === 'pa' ? 'ਐਕਸਲ ਡਾਊਨਲੋਡ ਪੂਰਾ ਹੋਇਆ' : 'Excel Export Complete',
        description: langMode === 'pa' ? 'ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ ਐਕਸਲ ਫਾਈਲ ਡਾਊਨਲੋਡ ਹੋ ਗਈ ਹੈ।' : 'Generated official Budget Report Excel with active format & overrides.'
      });
    } catch (err: unknown) {
      toast({ title: 'Export Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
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
    } catch (err: unknown) {
      toast({ title: 'Export Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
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
    } catch (err: unknown) {
      toast({ title: 'Drive Save Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    } finally {
      setIsUploadingToDrive(false);
    }
  };

  const handlePrint = () => {
    if (previewMode === 'pdf' && livePdfUrl && pdfIframeRef.current?.contentWindow) {
      try {
        pdfIframeRef.current.contentWindow.focus();
        pdfIframeRef.current.contentWindow.print();
        return;
      } catch {}
    }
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

  const settingsSections: ReadonlyArray<{ id: SettingsSectionId; label: string }> = [
    { id: 'layout', label: 'Page Layout' },
    { id: 'header', label: 'Header' },
    { id: 'columns', label: 'Columns (13)' },
    { id: 'rows', label: 'Row Formatting' },
    { id: 'fonts', label: 'Punjabi Fonts' },
    { id: 'totals', label: 'Totals' },
    { id: 'signatures', label: 'Signatures' },
    { id: 'footer', label: 'Footer & Presets' },
  ];

  const selectedColConfig = allBudgetColumnsConfig.find(c => c.key === selectedColumnKey) || allBudgetColumnsConfig[1];
  const selectedColFormat = pdfSettings.budgetColumns?.[selectedColConfig.key] || {};
  const visibleColumnsCount = allBudgetColumnsConfig.filter(c => pdfSettings.budgetColumns?.[c.key]?.visible !== false).length;
  const pdfViewerSrc = livePdfUrl
    ? `${livePdfUrl}#page=${currentPage}&zoom=${zoomPct !== 100 ? zoomPct : fitMode === 'page' ? 'page-fit' : 'page-width'}&toolbar=0`
    : undefined;

  const budgetWorkspace = (
    <div
      data-budget-fullscreen={isBudgetFullScreen ? 'true' : undefined}
      className={cn(
        'space-y-5',
        isBudgetFullScreen &&
          'fixed inset-0 z-[45] h-[100dvh] w-screen overflow-y-auto overscroll-contain bg-slate-100 p-3 dark:bg-slate-950 sm:p-5 print:static print:h-auto print:w-auto print:overflow-visible print:bg-white print:p-0'
      )}
    >
      {/* Upper Action Bar (Hidden in Print) */}
      <div className={cn(
        "flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm print:hidden",
        isBudgetFullScreen && "sticky top-0 z-20 shadow-lg"
      )}>
        <div>
          <h2 className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            {langMode === 'pa'
              ? 'ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਅਧਿਕਾਰਤ ਬਜਟ ਪ੍ਰੀਵਿਊ'
              : langMode === 'bilingual'
              ? 'Official Budget Preview (ਅਧਿਕਾਰਤ ਬਜਟ ਪ੍ਰੀਵਿਊ)'
              : 'Official SGPC Budget Preview'}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {previewMode === 'pdf'
              ? 'Authoritative print-exact PDF viewer — identical output across Preview, Direct Print, and Downloaded PDF.'
              : 'Data Sheet inspector matching the authoritative 13-column SGPC comparative matrix.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Data Sheet (First Option) vs PDF Preview toggle */}
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
            <Button
              type="button"
              size="sm"
              variant={previewMode === 'table' ? 'default' : 'ghost'}
              onClick={() => setPreviewMode('table')}
              className={cn('h-7 px-2.5 text-xs font-black rounded-lg gap-1.5', previewMode === 'table' && 'bg-slate-900 text-white')}
            >
              <TableIcon className="w-3.5 h-3.5" />
              <span>Data Sheet</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={previewMode === 'pdf' ? 'default' : 'ghost'}
              onClick={() => setPreviewMode('pdf')}
              className={cn('h-7 px-2.5 text-xs font-bold rounded-lg gap-1.5', previewMode === 'pdf' && 'bg-slate-900 text-white')}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>PDF Preview</span>
            </Button>
          </div>

          {/* Language Switcher Pills */}
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
            <Languages className="w-3.5 h-3.5 text-slate-500 mx-1.5 shrink-0" />
            <Button type="button" variant={langMode === 'pa' ? 'default' : 'ghost'} size="sm" className="h-7 px-2.5 text-xs font-bold rounded-lg" onClick={() => setLangMode('pa')}>ਪੰਜਾਬੀ</Button>
            <Button type="button" variant={langMode === 'bilingual' ? 'default' : 'ghost'} size="sm" className="h-7 px-2.5 text-xs font-bold rounded-lg" onClick={() => setLangMode('bilingual')}>ਦੋਭਾਸ਼ੀ</Button>
            <Button type="button" variant={langMode === 'en' ? 'default' : 'ghost'} size="sm" className="h-7 px-2.5 text-xs font-bold rounded-lg" onClick={() => setLangMode('en')}>English</Button>
            <div className="h-4 w-[1px] bg-slate-300 dark:bg-slate-700 mx-1" />
            <Button
              type="button"
              variant={useGurmukhiDigits ? 'default' : 'ghost'}
              size="sm"
              className="h-7 px-2 text-xs font-mono font-bold rounded-lg"
              onClick={() => setUseGurmukhiDigits(prev => !prev)}
            >
              {useGurmukhiDigits ? '੧੨੩' : '123'}
            </Button>
          </div>

          <Button
            type="button"
            variant={showSettingsPanel ? 'default' : 'outline'}
            size="sm"
            onClick={() => setShowSettingsPanel(v => !v)}
            className={cn(
              'gap-1.5 text-xs rounded-xl h-9 font-bold',
              showSettingsPanel
                ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-sm'
                : 'border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100'
            )}
          >
            <Settings2 className="w-4 h-4" />
            <span>PDF Settings</span>
          </Button>

          <Button
            type="button"
            size="sm"
            variant={isBudgetFullScreen ? 'default' : 'outline'}
            aria-pressed={isBudgetFullScreen}
            onClick={() => setIsBudgetFullScreen(previous => !previous)}
            className={cn('gap-1.5 text-xs rounded-xl h-9 font-bold', isBudgetFullScreen && 'bg-slate-800 hover:bg-slate-700 text-white')}
          >
            {isBudgetFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span>{isBudgetFullScreen ? 'Exit Full Screen' : 'Full Screen'}</span>
          </Button>

          <Button variant="outline" size="sm" onClick={handleExportExcel} className="gap-1.5 text-xs rounded-xl h-9 font-bold">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            <span className="hidden sm:inline">Excel</span>
          </Button>

          <Button variant="outline" size="sm" onClick={handleExportPdf} className="gap-1.5 text-xs rounded-xl h-9 font-bold">
            <FileDown className="w-4 h-4 text-rose-600" />
            <span className="hidden sm:inline">Download PDF</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleSaveToDrive}
            disabled={isUploadingToDrive}
            className="gap-1.5 text-xs rounded-xl h-9 border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100 font-bold"
          >
            {isUploadingToDrive ? <Loader2 className="w-4 h-4 animate-spin" /> : <HardDrive className="w-4 h-4 text-sky-600" />}
            <span className="hidden lg:inline">Drive</span>
          </Button>

          <Button size="sm" onClick={handlePrint} className="gap-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs rounded-xl h-9 font-black shadow-sm">
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </Button>
        </div>
      </div>

      {/* UNIFIED SINGLE PDF FORMATTING MATRIX */}
      {showSettingsPanel && (
        <Card className="no-print overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <CardHeader className="bg-slate-950 text-white py-3.5 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Settings2 className="h-4 w-4 text-amber-400" />
              <CardTitle className="text-xs font-black uppercase tracking-wider">
                Unified PDF Formatting Matrix ({visibleColumnsCount}/13 Columns Active)
              </CardTitle>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={handleResetAllSettings} className="h-8 text-xs font-bold text-slate-300 hover:text-white hover:bg-white/10 gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
              </Button>
              <Button type="button" size="sm" onClick={handleSaveAllSettings} className="rounded-xl font-black text-xs h-8 px-4 bg-emerald-600 hover:bg-emerald-500 text-white gap-1.5">
                <Save className="h-3.5 w-3.5" /> Save Settings
              </Button>
            </div>
          </CardHeader>

          <CardContent className="p-4 sm:p-6 space-y-5">
            {/* 8 Settings Section Navigation Pills */}
            <div className="flex flex-wrap gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
              {settingsSections.map(sec => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSettingsSection(sec.id)}
                  className={cn(
                    'px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all',
                    activeSettingsSection === sec.id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                  )}
                >
                  {sec.label}
                </button>
              ))}
            </div>

            {activeSettingsSection === 'layout' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                <div className="space-y-2">
                  <Label className="text-[11px] font-black uppercase text-slate-600">Paper Size</Label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['a4', 'a3', 'legal', 'custom'] as const).map(size => (
                      <Button
                        key={size}
                        type="button"
                        size="sm"
                        variant={(pdfSettings.pageSize || 'a4') === size ? 'default' : 'outline'}
                        onClick={() => setPdfSettings(p => ({ ...p, pageSize: size }))}
                        className="h-8 text-xs font-black uppercase rounded-xl"
                      >
                        {size}
                      </Button>
                    ))}
                  </div>
                  {(pdfSettings.pageSize || 'a4') === 'custom' && (
                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <div>
                        <Label className="text-[10px] font-bold">Width (pt)</Label>
                        <Input
                          type="number"
                          min={300}
                          max={2000}
                          value={pdfSettings.customWidthPt || 842}
                          onChange={e => setPdfSettings(p => ({ ...p, customWidthPt: Number(e.target.value) || 842 }))}
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] font-bold">Height (pt)</Label>
                        <Input
                          type="number"
                          min={300}
                          max={2000}
                          value={pdfSettings.customHeightPt || 595}
                          onChange={e => setPdfSettings(p => ({ ...p, customHeightPt: Number(e.target.value) || 595 }))}
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="text-[11px] font-black uppercase text-slate-600">Orientation &amp; Table Flow</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={(pdfSettings.orientation || 'landscape') === 'landscape' ? 'default' : 'outline'}
                      onClick={() => setPdfSettings(p => ({ ...p, orientation: 'landscape' }))}
                      className="h-8 text-xs font-bold rounded-xl"
                    >
                      Landscape
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={pdfSettings.orientation === 'portrait' ? 'default' : 'outline'}
                      onClick={() => setPdfSettings(p => ({ ...p, orientation: 'portrait' }))}
                      className="h-8 text-xs font-bold rounded-xl"
                    >
                      Portrait
                    </Button>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border bg-white p-2.5 mt-2">
                    <Label htmlFor="repeat-headers-sw" className="text-xs font-bold cursor-pointer">Repeat Headers Every Page</Label>
                    <Switch
                      id="repeat-headers-sw"
                      checked={pdfSettings.repeatTableHeaders !== false}
                      onCheckedChange={v => setPdfSettings(p => ({ ...p, repeatTableHeaders: v }))}
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex justify-between text-xs font-bold">
                    <span>Page Margins</span>
                    <span className="font-mono text-amber-700">{pdfSettings.pageMarginPt ?? 24} pt</span>
                  </div>
                  <Slider
                    value={[pdfSettings.pageMarginPt ?? 24]}
                    onValueChange={v => setPdfSettings(p => ({ ...p, pageMarginPt: v[0] }))}
                    min={12}
                    max={48}
                    step={2}
                  />
                  <p className="text-[11px] text-emerald-700 font-semibold">
                    Account-head row-split protection &amp; automatic Gurmukhi wrapping active.
                  </p>
                </div>
              </div>
            )}

            {activeSettingsSection === 'header' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Institution Header Override (Optional)</Label>
                  <Input
                    value={metadataOverrides.institutionName || ''}
                    onChange={e => setMetadataOverrides(p => ({ ...p, institutionName: e.target.value || undefined }))}
                    placeholder={budget.institutionName || budget.budgetHead}
                    className="h-9 text-xs bg-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Budget Title Override (Optional)</Label>
                  <Input
                    value={metadataOverrides.budgetName || ''}
                    onChange={e => setMetadataOverrides(p => ({ ...p, budgetName: e.target.value || undefined }))}
                    placeholder={budget.budgetName}
                    className="h-9 text-xs bg-white"
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border bg-white p-3">
                  <Label htmlFor="show-qr-sw" className="text-xs font-bold cursor-pointer">Show Audit Verification QR Code</Label>
                  <Switch id="show-qr-sw" checked={pdfSettings.showQr !== false} onCheckedChange={v => setPdfSettings(p => ({ ...p, showQr: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-xl border bg-white p-3">
                  <Label htmlFor="show-wm-sw" className="text-xs font-bold cursor-pointer">Show Draft Watermark (when non-approved)</Label>
                  <Switch id="show-wm-sw" checked={pdfSettings.showWatermark !== false} onCheckedChange={v => setPdfSettings(p => ({ ...p, showWatermark: v }))} />
                </div>
              </div>
            )}

            {activeSettingsSection === 'columns' && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                <div className="lg:col-span-2 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                      <Columns className="h-4 w-4 text-amber-600" /> Select Column (13 Authoritative Columns)
                    </span>
                    <div className="flex items-center gap-2 rounded-xl border bg-white px-3 py-1.5">
                      <Link2 className="h-3.5 w-3.5 text-indigo-600" />
                      <Label htmlFor="link-q-sw" className="text-[11px] font-bold cursor-pointer">Link Q1–Q4 Formatting</Label>
                      <Switch
                        id="link-q-sw"
                        checked={Boolean(pdfSettings.linkQuarterColumns)}
                        onCheckedChange={v => setPdfSettings(p => ({ ...p, linkQuarterColumns: v }))}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                    {allBudgetColumnsConfig.map(col => {
                      const colFmt = pdfSettings.budgetColumns?.[col.key];
                      const isVis = colFmt?.visible !== false;
                      const isSel = selectedColumnKey === col.key;
                      return (
                        <div
                          key={col.key}
                          onClick={() => setSelectedColumnKey(col.key)}
                          className={cn(
                            'flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl border cursor-pointer transition-all text-xs',
                            isSel ? 'border-amber-500 bg-amber-50 text-amber-950 font-black shadow-xs' : 'border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700',
                            !isVis && 'opacity-50'
                          )}
                        >
                          <span className="truncate">{col.label}</span>
                          <button
                            type="button"
                            title={isVis ? 'Hide column in PDF' : 'Show column in PDF'}
                            onClick={e => {
                              e.stopPropagation();
                              updateColumnFormat(col.key, 'visible', !isVis);
                            }}
                            className="p-1 rounded-lg hover:bg-slate-200/70 shrink-0"
                          >
                            {isVis ? <Eye className="h-3.5 w-3.5 text-emerald-600" /> : <EyeOff className="h-3.5 w-3.5 text-slate-400" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Interactive Inspector for Selected Column */}
                <div className="rounded-2xl border border-amber-200 bg-white p-4 space-y-3">
                  <div className="flex items-center justify-between border-b pb-2">
                    <div>
                      <p className="text-xs font-black text-slate-900">{selectedColConfig.label}</p>
                      <p className="text-[10px] text-slate-500">{langMode === 'pa' ? selectedColConfig.defaultHeaderPa : selectedColConfig.defaultHeaderEn}</p>
                    </div>
                    <Button type="button" variant="ghost" size="sm" className="h-7 text-[11px] font-bold" onClick={() => resetSingleColumn(selectedColConfig.key, selectedColConfig.headerKey)}>
                      <RotateCcw className="h-3 w-3 mr-1" /> Reset
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span>Column Width</span>
                      <span className="font-mono text-amber-700">{selectedColFormat.widthPt ?? selectedColConfig.defaultWidth} pt</span>
                    </div>
                    <Slider min={12} max={300} step={1} value={[selectedColFormat.widthPt ?? selectedColConfig.defaultWidth]} onValueChange={v => updateColumnFormat(selectedColConfig.key, 'widthPt', v[0])} />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span>Font Size</span>
                      <span className="font-mono text-amber-700">{selectedColFormat.fontSizePt ?? pdfSettings.fontSize} pt</span>
                    </div>
                    <Slider min={4} max={20} step={0.5} value={[selectedColFormat.fontSizePt ?? pdfSettings.fontSize]} onValueChange={v => updateColumnFormat(selectedColConfig.key, 'fontSizePt', v[0])} />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span>Cell Padding</span>
                      <span className="font-mono text-amber-700">{selectedColFormat.paddingPt ?? pdfSettings.cellPadding} pt</span>
                    </div>
                    <Slider min={0} max={20} step={0.5} value={[selectedColFormat.paddingPt ?? pdfSettings.cellPadding]} onValueChange={v => updateColumnFormat(selectedColConfig.key, 'paddingPt', v[0])} />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span>Row Height</span>
                      <span className="font-mono text-amber-700">{selectedColFormat.heightPt ?? (pdfSettings.minCellHeight || 0)} pt</span>
                    </div>
                    <Slider min={0} max={100} step={1} value={[selectedColFormat.heightPt ?? (pdfSettings.minCellHeight || 0)]} onValueChange={v => updateColumnFormat(selectedColConfig.key, 'heightPt', v[0])} />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="grid grid-cols-3 gap-1 flex-1">
                      {(['left', 'center', 'right'] as const).map(al => {
                        const cur = selectedColFormat.align ?? (selectedColConfig.key === 'sNo' ? 'center' : selectedColConfig.key === 'accountHead' ? 'left' : 'right');
                        return (
                          <Button key={al} type="button" size="sm" variant={cur === al ? 'default' : 'outline'} className="h-7 text-[10px] font-bold capitalize" onClick={() => updateColumnFormat(selectedColConfig.key, 'align', al)}>
                            {al}
                          </Button>
                        );
                      })}
                    </div>
                    <Button type="button" size="sm" variant={selectedColFormat.bold ? 'default' : 'outline'} className="h-7 text-[10px] font-black px-2.5" onClick={() => updateColumnFormat(selectedColConfig.key, 'bold', !selectedColFormat.bold)}>
                      B
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {activeSettingsSection === 'rows' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-bold">
                    <span>Global Padding</span>
                    <span className="font-mono text-amber-700">{pdfSettings.cellPadding} pt</span>
                  </div>
                  <Slider value={[pdfSettings.cellPadding]} onValueChange={v => setPdfSettings(p => ({ ...p, cellPadding: v[0] }))} min={0} max={10} step={0.2} />
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-bold">
                    <span>Minimum Row Height</span>
                    <span className="font-mono text-amber-700">{pdfSettings.minCellHeight || 0} pt</span>
                  </div>
                  <Slider value={[pdfSettings.minCellHeight || 0]} onValueChange={v => setPdfSettings(p => ({ ...p, minCellHeight: v[0] }))} min={0} max={50} step={1} />
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-bold">
                    <span>Border Line Thickness</span>
                    <span className="font-mono text-amber-700">{pdfSettings.lineWidth ?? 0.35} pt</span>
                  </div>
                  <Slider value={[pdfSettings.lineWidth ?? 0.35]} onValueChange={v => setPdfSettings(p => ({ ...p, lineWidth: v[0] }))} min={0.1} max={1.5} step={0.05} />
                </div>
              </div>
            )}

            {activeSettingsSection === 'fonts' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-bold">
                    <span>Base Body Font Size</span>
                    <span className="font-mono text-amber-700">{pdfSettings.fontSize} pt</span>
                  </div>
                  <Slider value={[pdfSettings.fontSize]} onValueChange={v => setPdfSettings(p => ({ ...p, fontSize: v[0] }))} min={4} max={14} step={0.5} />
                </div>
                <div className="flex items-center justify-between rounded-xl border bg-white p-3">
                  <Label htmlFor="bold-headers-switch" className="text-xs font-bold cursor-pointer">Bold Table Headers</Label>
                  <Switch id="bold-headers-switch" checked={pdfSettings.isHeaderBold} onCheckedChange={v => setPdfSettings(p => ({ ...p, isHeaderBold: v }))} />
                </div>
                <div className="flex items-center justify-between rounded-xl border bg-white p-3">
                  <Label htmlFor="bold-all-data-switch" className="text-xs font-bold cursor-pointer">All Body Text Bold</Label>
                  <Switch id="bold-all-data-switch" checked={pdfSettings.isAllTextBold} onCheckedChange={v => setPdfSettings(p => ({ ...p, isAllTextBold: v }))} />
                </div>
              </div>
            )}

            {activeSettingsSection === 'totals' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                <div className="flex items-center justify-between rounded-xl border bg-white p-3">
                  <Label htmlFor="center-numbers-switch" className="text-xs font-bold cursor-pointer">Center Align All Numeric Columns</Label>
                  <Switch id="center-numbers-switch" checked={pdfSettings.isAllTextCentered} onCheckedChange={v => setPdfSettings(p => ({ ...p, isAllTextCentered: v }))} />
                </div>
                <div className="rounded-xl border bg-white p-3 text-xs text-slate-600 flex items-center justify-between">
                  <span className="font-bold text-slate-800">Section Subtotals &amp; Grand Balanced Double-Underline</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[10px]">Locked Official</span>
                </div>
              </div>
            )}

            {activeSettingsSection === 'signatures' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                <div className="flex items-center justify-between rounded-xl border bg-white p-3">
                  <Label htmlFor="show-sigs-sw" className="text-xs font-bold cursor-pointer">Include 4 Statutory Signature Blocks on Final Page</Label>
                  <Switch id="show-sigs-sw" checked={pdfSettings.showSignatures !== false} onCheckedChange={v => setPdfSettings(p => ({ ...p, showSignatures: v }))} />
                </div>
                <div className="rounded-xl border bg-white p-3 text-xs text-slate-600">
                  Signatories: <strong>Accountant</strong> · <strong>Principal</strong> · <strong>Internal Audit Wing</strong> · <strong>SGPC Directorate</strong>
                </div>
              </div>
            )}

            {activeSettingsSection === 'footer' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-xl border bg-white p-3">
                    <Label htmlFor="show-footer-sw" className="text-xs font-bold cursor-pointer">Show Page Numbering &amp; Institutional Footer</Label>
                    <Switch id="show-footer-sw" checked={pdfSettings.showFooter !== false} onCheckedChange={v => setPdfSettings(p => ({ ...p, showFooter: v }))} />
                  </div>
                  <Input
                    value={pdfSettings.footerNote || ''}
                    onChange={e => setPdfSettings(p => ({ ...p, footerNote: e.target.value }))}
                    placeholder="Custom institutional footer line (optional)"
                    className="h-9 text-xs bg-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[11px] font-black uppercase text-slate-600 flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-600" /> Saved Institutional Presets
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {BUDGET_PDF_PRESETS.map(preset => (
                      <Button
                        key={preset.name}
                        type="button"
                        size="sm"
                        variant={pdfSettings.presetName === preset.name ? 'default' : 'outline'}
                        onClick={() => setPdfSettings(p => ({ ...p, ...preset.patch, presetName: preset.name }))}
                        className="h-8 text-xs font-bold justify-start truncate"
                      >
                        {preset.name}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* AUTHORITATIVE GENERATED PDF DOCUMENT PREVIEW */}
      {previewMode === 'pdf' && (
        <Card className="overflow-hidden rounded-3xl border border-slate-300 bg-slate-900 text-white shadow-xl print:hidden">
          {/* PDF Reader Control Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-950/90 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span className={cn(
                'rounded-full px-2.5 py-0.5 text-[10px] font-black',
                livePdfError ? 'bg-rose-500/20 text-rose-300'
                  : livePdfLoading ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              )}>
                {livePdfError ? 'Render Error' : livePdfLoading ? 'Rendering Authoritative PDF…' : `Live PDF Ready · ${(pdfSettings.pageSize || 'a4').toUpperCase()} ${(pdfSettings.orientation || 'landscape')}`}
              </span>
              {pdfPageCount > 1 && (
                <div className="flex items-center gap-1 ml-2 bg-slate-800 rounded-lg p-0.5">
                  <Button type="button" size="sm" variant="ghost" disabled={currentPage <= 1} onClick={() => setCurrentPage(p => Math.max(1, p - 1))} className="h-6 w-6 p-0 text-slate-200 hover:bg-slate-700">
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>
                  <span className="px-2 text-[11px] font-mono font-bold text-slate-200">
                    Page {currentPage} / {pdfPageCount}
                  </span>
                  <Button type="button" size="sm" variant="ghost" disabled={currentPage >= pdfPageCount} onClick={() => setCurrentPage(p => Math.min(pdfPageCount, p + 1))} className="h-6 w-6 p-0 text-slate-200 hover:bg-slate-700">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>

            {/* Zoom & Fit Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Button type="button" size="sm" variant="ghost" onClick={() => setZoomPct(z => Math.max(25, z - 25))} className="h-7 w-7 p-0 text-slate-300 hover:text-white hover:bg-slate-800" title="Zoom Out">
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="text-[11px] font-mono font-bold w-12 text-center">{zoomPct}%</span>
              <Button type="button" size="sm" variant="ghost" onClick={() => setZoomPct(z => Math.min(200, z + 25))} className="h-7 w-7 p-0 text-slate-300 hover:text-white hover:bg-slate-800" title="Zoom In">
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
              <Button type="button" size="sm" variant={fitMode === 'width' && zoomPct === 100 ? 'secondary' : 'ghost'} onClick={() => { setFitMode('width'); setZoomPct(100); }} className="h-7 px-2 text-[11px] font-bold">
                Fit Width
              </Button>
              <Button type="button" size="sm" variant={fitMode === 'page' && zoomPct === 100 ? 'secondary' : 'ghost'} onClick={() => { setFitMode('page'); setZoomPct(100); }} className="h-7 px-2 text-[11px] font-bold">
                Fit Page
              </Button>
              {livePdfUrl && (
                <Button type="button" size="sm" variant="outline" onClick={() => window.open(livePdfUrl, '_blank', 'noopener,noreferrer')} className="h-7 px-2.5 text-[11px] font-bold border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700">
                  Open Tab
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-col lg:flex-row">
            {/* Page Thumbnails Sidebar */}
            {pdfPageCount > 1 && (
              <div className="lg:w-36 border-b lg:border-b-0 lg:border-r border-slate-800 bg-slate-950/60 p-2.5 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto max-h-[780px]">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 hidden lg:block px-1">Pages ({pdfPageCount})</span>
                {Array.from({ length: pdfPageCount }, (_, idx) => idx + 1).map(pg => (
                  <button
                    key={pg}
                    type="button"
                    onClick={() => setCurrentPage(pg)}
                    className={cn(
                      'shrink-0 px-3 py-2 rounded-xl border text-left transition-all text-xs font-bold',
                      currentPage === pg
                        ? 'border-amber-400 bg-amber-500/20 text-amber-200 shadow-xs'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white hover:border-slate-700'
                    )}
                  >
                    Page {pg}
                  </button>
                ))}
              </div>
            )}

            {/* Embedded Live Authoritative PDF Frame */}
            <div className="flex-1 bg-slate-800/70 min-h-[620px]">
              {livePdfError && (
                <div className="p-6 text-sm text-rose-300">{livePdfError}</div>
              )}
              {pdfViewerSrc ? (
                <iframe
                  ref={pdfIframeRef}
                  key={`${pdfViewerSrc}`}
                  title="Official SGPC Budget Authoritative PDF Preview"
                  src={pdfViewerSrc}
                  className={cn(
                    'w-full bg-white transition-all',
                    isBudgetFullScreen ? 'h-[calc(100dvh-195px)]' : 'h-[760px]'
                  )}
                />
              ) : (
                <div className="flex h-[620px] items-center justify-center gap-2 text-sm text-slate-300">
                  <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
                  <span>Generating official SGPC PDF preview…</span>
                </div>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Official Report Document Body (Data Sheet Inspector + Fallback Window Print) */}
      <Card className={cn(
        'border border-slate-300 dark:border-slate-700 shadow-md bg-white text-slate-900 print:border-none print:shadow-none print:m-0',
        previewMode === 'pdf' && 'hidden print:block'
      )}>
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
                      <td style={getColStyle('previousYear1')} className="border-r-2 border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(c.y1)}</td>
                      <td style={getColStyle('previousYear2')} className="border-r-2 border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(c.y2)}</td>
                      <td style={getColStyle('previousYear3')} className="border-r-2 border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(c.y3)}</td>
                      <td style={getColStyle('q1')} className="border-r-2 border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(c.q1)}</td>
                      <td style={getColStyle('q2')} className="border-r-2 border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(c.q2)}</td>
                      <td style={getColStyle('q3')} className="border-r-2 border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(c.q3)}</td>
                      <td style={getColStyle('q1q2q3')} className="border-r-2 border-slate-400 font-mono tabular-nums font-bold bg-slate-100 whitespace-nowrap">{fmt(c.q1q2q3)}</td>
                      <td style={getColStyle('q4')} className="border-r-2 border-slate-400 font-mono tabular-nums whitespace-nowrap">{fmt(c.q4)}</td>
                      <td style={getColStyle('fyTotal')} className="border-r-2 border-slate-400 font-mono tabular-nums font-bold bg-slate-100 whitespace-nowrap">{fmt(c.fyTotal)}</td>
                      <td style={getColStyle('approved')} className="border-r-2 border-slate-400 font-mono tabular-nums font-bold text-sky-900 bg-sky-50/50 whitespace-nowrap">{fmt(c.approved)}</td>
                      <td style={getColStyle('demand')} className="p-1.5 border-r border-slate-300 font-mono tabular-nums whitespace-nowrap">{fmt(c.demand)}</td>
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
