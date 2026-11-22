'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table';
import {
  Printer,
  FileSpreadsheet,
  FileDown,
  ShieldCheck,
  Languages,
  Settings2,
  Edit3,
  Trash2,
  Check,
  Search,
  Save,
  RotateCcw,
  CloudUpload,
  HardDrive,
  Building2,
  Columns,
  Layers,
  Loader2
} from 'lucide-react';
import type {
  BudgetDocument,
  BudgetHeadRow,
  BudgetRowOverrides,
  BudgetHeadRowOverride,
  BudgetColumnHeaderOverrides,
  BudgetMetadataOverrides
} from '@/types/budget-builder';
import type { PdfSettings, BudgetPdfColumnKey, BudgetPdfColumnFormat } from '@/lib/types';
import { exportBudgetToExcelFile, generateBudgetSummaryPdf, BUDGET_PDF_COLUMNS } from '@/lib/budget-storage';
import { uploadBudgetReportToDriveAction } from '@/app/actions';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  const [rowOverrides, setRowOverrides] = React.useState<BudgetRowOverrides>(() => {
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

  // Institutional and Budget metadata overrides
  const [metadataOverrides, setMetadataOverrides] = React.useState<BudgetMetadataOverrides>(() => {
    try {
      const key = `sgpc_approved_budget_metadata_${budget.budgetId}`;
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
      if (saved) return JSON.parse(saved);
    } catch {}
    return {};
  });

  // Per-column adjustments affect PDF geometry only; budget records stay untouched.
  const updateBudgetPdfColumn = (
    column: BudgetPdfColumnKey,
    field: keyof BudgetPdfColumnFormat,
    value: number | BudgetPdfColumnFormat['align'] | undefined
  ) => {
    setPdfSettings(previous => {
      const next: Record<string, number | string | undefined> = { ...(previous.budgetColumns?.[column] ?? {}) };
      if (value === undefined) delete next[field];
      else next[field] = value;
      return { ...previous, budgetColumns: { ...(previous.budgetColumns ?? {}), [column]: next as BudgetPdfColumnFormat } };
    });
  };

  const [isUploadingToDrive, setIsUploadingToDrive] = React.useState(false);

  // Audit control panel open state
  const [showSettingsPanel, setShowSettingsPanel] = React.useState<boolean>(false);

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

  // Save PDF Settings, Column Headers & Overrides to localStorage
  const handleSaveAllSettings = () => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('sgpc_approved_budget_pdf_settings', JSON.stringify(pdfSettings));
        window.localStorage.setItem(`sgpc_approved_budget_overrides_${budget.budgetId}`, JSON.stringify(rowOverrides));
        window.localStorage.setItem(`sgpc_approved_budget_col_headers_${budget.budgetId}`, JSON.stringify(columnHeaderOverrides));
        window.localStorage.setItem(`sgpc_approved_budget_metadata_${budget.budgetId}`, JSON.stringify(metadataOverrides));
      }
      toast({
        title: isPunjabi ? 'ਪੀ.ਡੀ.ਐਫ਼ ਅਤੇ ਕਾਲਮ ਸੈਟਿੰਗਾਂ ਸੁਰੱਖਿਅਤ' : 'PDF Format & Column Settings Saved',
        description: isPunjabi
          ? 'ਸਾਰੇ ਕਾਲਮ ਹੈਡਰਾਂ, ਕਤਾਰਾਂ ਅਤੇ ਪ੍ਰਿੰਟ ਸਕੇਲਿੰਗ ਦੇ ਨਿਯਮ ਸਫਲਤਾਪੂਰਵਕ ਸੁਰੱਖਿਅਤ ਹੋ ਗਏ ਹਨ।'
          : 'PDF & table format settings, custom column headers, and row overrides saved with zero compromise.'
      });
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
    }
  };

  // Reset all overrides & format settings
  const handleResetAllSettings = () => {
    // Reset formatting without changing manually entered or approved budget data.
    setPdfSettings(defaultBudgetPdfSettings);
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem('sgpc_approved_budget_pdf_settings');
      toast({ title: 'PDF Format Reset', description: 'Budget data, column headings and approval history remain unchanged.' });
    } catch {}
  };


  const handleApplyOverrides = (
    newOverrides: BudgetRowOverrides,
    newColHeaders?: BudgetColumnHeaderOverrides,
    newMeta?: BudgetMetadataOverrides
  ) => {
    setRowOverrides(newOverrides);
    if (newColHeaders) setColumnHeaderOverrides(newColHeaders);
    if (newMeta) setMetadataOverrides(newMeta);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(`sgpc_approved_budget_overrides_${budget.budgetId}`, JSON.stringify(newOverrides));
        if (newColHeaders) {
          window.localStorage.setItem(`sgpc_approved_budget_col_headers_${budget.budgetId}`, JSON.stringify(newColHeaders));
        }
        if (newMeta) {
          window.localStorage.setItem(`sgpc_approved_budget_metadata_${budget.budgetId}`, JSON.stringify(newMeta));
        }
      }
      toast({
        title: isPunjabi ? 'ਕਾਲਮ ਅਤੇ ਕਤਾਰ ਸੋਧਾਂ ਲਾਗੂ' : 'Overrides Applied',
        description: isPunjabi
          ? 'ਬਜਟ ਮੱਦਾਂ ਅਤੇ ਕਾਲਮ ਹੈਡਰਾਂ ਦੇ ਨਵੇਂ ਮੁੱਲ ਰਿਪੋਰਟ, ਪੀ.ਡੀ.ਐਫ਼ ਅਤੇ ਐਕਸਲ ਵਿੱਚ ਲਾਗੂ ਹੋ ਗਏ ਹਨ।'
          : 'All column headers, row figures, and details applied to Table, PDF & Excel.'
      });
    } catch {}
  };

  const handleResetOverrides = () => {
    setRowOverrides({});
    setColumnHeaderOverrides({});
    setMetadataOverrides({});
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(`sgpc_approved_budget_overrides_${budget.budgetId}`);
        window.localStorage.removeItem(`sgpc_approved_budget_col_headers_${budget.budgetId}`);
        window.localStorage.removeItem(`sgpc_approved_budget_metadata_${budget.budgetId}`);
      }
      toast({
        title: 'Overrides Cleared',
        description: 'All manual column headers, row figures, and details have been cleared.'
      });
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

  const activeOverridesCount =
    Object.keys(rowOverrides).length +
    Object.keys(columnHeaderOverrides).filter(k => Boolean((columnHeaderOverrides as any)[k])).length +
    Object.keys(metadataOverrides).filter(k => Boolean((metadataOverrides as any)[k])).length;

  // On-screen table cell styles dynamically bound to pdfSettings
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

  return (
    <div className="space-y-6">
      {/* Upper Action Bar (Hidden in Print) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm print:hidden">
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
            {activeOverridesCount > 0 && (
              <Badge className="bg-amber-500 text-white text-[9px] h-4 px-1.5 ml-0.5 rounded-full font-black">
                {activeOverridesCount}
              </Badge>
            )}
          </Button>

          {/* Override All Details Dialog Button */}
          <OverrideBudgetDetailsDialog
            budget={budget}
            historicalHeaders={historicalHeaders}
            currentOverrides={rowOverrides}
            columnHeaderOverrides={columnHeaderOverrides}
            metadataOverrides={metadataOverrides}
            onApplyOverrides={handleApplyOverrides}
            onResetOverrides={handleResetOverrides}
          />

          {/* Save Button on Upper Header (No Compromise) */}
          <Button
            size="sm"
            onClick={handleSaveAllSettings}
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl h-9 shadow-sm"
            title={isPunjabi ? 'ਸੈਟਿੰਗਾਂ ਸੁਰੱਖਿਅਤ ਕਰੋ' : 'Save PDF & Table Settings'}
          >
            <Save className="w-4 h-4" />
            <span className="hidden sm:inline">{isPunjabi ? 'ਸੈਟਿੰਗਾਂ ਸੇਵ ਕਰੋ' : 'Save PDF Settings'}</span>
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

      {/* Audit Control Panel & PDF Format Settings (Upper Header Dropdown/Card) */}
      {showSettingsPanel && (
        <Card className="no-print rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
          <CardHeader className="bg-slate-900 text-white py-4 px-8 flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2.5 font-black uppercase text-xs tracking-wider">
              <Settings2 className="h-4 w-4 text-amber-400" />
              {isPunjabi ? 'ਆਡਿਟ ਕੰਟਰੋਲ ਪੈਨਲ ਅਤੇ ਪੀ.ਡੀ.ਐਫ਼ ਫਾਰਮੈਟਿੰਗ ਮੈਟ੍ਰਿਕਸ' : 'Audit Control Panel & PDF Formatting Matrix'}
            </CardTitle>
            <div className="flex items-center gap-3">
              <OverrideBudgetDetailsDialog
                budget={budget}
                historicalHeaders={historicalHeaders}
                currentOverrides={rowOverrides}
                columnHeaderOverrides={columnHeaderOverrides}
                metadataOverrides={metadataOverrides}
                onApplyOverrides={handleApplyOverrides}
                onResetOverrides={handleResetOverrides}
              />
              <Button
                size="sm"
                onClick={handleSaveAllSettings}
                className="rounded-xl font-black text-xs h-8 px-4 bg-emerald-600 hover:bg-emerald-700 text-white shadow-md gap-1.5"
              >
                <Save className="h-3.5 w-3.5" />
                {isPunjabi ? 'ਸੈਟਿੰਗਾਂ ਸੇਵ ਕਰੋ' : 'Save PDF Format Settings'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-6 md:p-8 space-y-8 text-slate-900 dark:text-slate-100">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Column 1: Scaling Matrix */}
              <div className="space-y-6">
                <Label className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Scaling Matrix &amp; Cell Height
                </Label>
                <div className="space-y-5">
                  <div className="grid gap-2">
                    <div className="flex justify-between font-black text-[10px] uppercase tracking-tighter">
                      <span>Grid Font Size</span>
                      <span className="text-amber-600 font-mono font-bold">{pdfSettings.fontSize}pt</span>
                    </div>
                    <Slider
                      value={[pdfSettings.fontSize]}
                      onValueChange={v => setPdfSettings(s => ({ ...s, fontSize: v[0] }))}
                      max={12}
                      min={4}
                      step={0.5}
                    />
                  </div>
                  <div className="grid gap-2">
                    <div className="flex justify-between font-black text-[10px] uppercase tracking-tighter">
                      <span>Row Breathing (Padding)</span>
                      <span className="text-amber-600 font-mono font-bold">{pdfSettings.cellPadding}mm</span>
                    </div>
                    <Slider
                      value={[pdfSettings.cellPadding]}
                      onValueChange={v => setPdfSettings(s => ({ ...s, cellPadding: v[0] }))}
                      max={5}
                      min={0.1}
                      step={0.1}
                    />
                  </div>
                  <div className="grid gap-2">
                    <div className="flex justify-between font-black text-[10px] uppercase tracking-tighter">
                      <span>Min Cell Height</span>
                      <span className="text-amber-600 font-mono font-bold">{pdfSettings.minCellHeight || 0}px</span>
                    </div>
                    <Slider
                      value={[pdfSettings.minCellHeight || 0]}
                      onValueChange={v => setPdfSettings(s => ({ ...s, minCellHeight: v[0] }))}
                      max={40}
                      min={0}
                      step={2}
                    />
                  </div>
                </div>
              </div>

              {/* Column 2: UI & Typography Logic */}
              <div className="space-y-6">
                <Label className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Typography &amp; Alignment Overrides
                </Label>
                <div className="flex flex-col gap-4">
                  <div className="flex items-center space-x-3 bg-muted/30 p-3.5 rounded-2xl border">
                    <Switch
                      checked={pdfSettings.isHeaderBold}
                      onCheckedChange={v => setPdfSettings(s => ({ ...s, isHeaderBold: v }))}
                      className="data-[state=checked]:bg-amber-600"
                    />
                    <Label className="text-xs font-bold uppercase tracking-tight cursor-pointer">
                      Emphasize Headers (Bold)
                    </Label>
                  </div>
                  <div className="flex items-center space-x-3 bg-muted/30 p-3.5 rounded-2xl border">
                    <Switch
                      checked={pdfSettings.isAllTextBold}
                      onCheckedChange={v => setPdfSettings(s => ({ ...s, isAllTextBold: v }))}
                      className="data-[state=checked]:bg-amber-600"
                    />
                    <Label className="text-xs font-bold uppercase tracking-tight cursor-pointer">
                      All Data Text Bold
                    </Label>
                  </div>
                  <div className="flex items-center space-x-3 bg-muted/30 p-3.5 rounded-2xl border">
                    <Switch
                      checked={pdfSettings.isAllTextCentered}
                      onCheckedChange={v => setPdfSettings(s => ({ ...s, isAllTextCentered: v }))}
                      className="data-[state=checked]:bg-amber-600"
                    />
                    <Label className="text-xs font-bold uppercase tracking-tight cursor-pointer">
                      Center-Align All Numbers
                    </Label>
                  </div>
                </div>
              </div>

              {/* Column 3: Persistence & Quick Actions */}
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    Save &amp; Reset Control Hub
                  </Label>
                  {activeOverridesCount > 0 && (
                    <Badge className="bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[10px]">
                      {activeOverridesCount} Modified
                    </Badge>
                  )}
                </div>
                <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                    All slider adjustments, typography toggles, and row/column overrides take immediate effect on screen, and are burned into generated PDF and Excel exports.
                  </p>
                  <div className="pt-2 flex flex-col gap-2.5">
                    <Button
                      onClick={handleSaveAllSettings}
                      className="w-full h-10 rounded-xl font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md gap-2"
                    >
                      <Save className="h-4 w-4" /> Save PDF Format Settings
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleResetAllSettings}
                      className="w-full h-9 rounded-xl font-bold text-xs text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700 gap-1.5"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Reset to Default Format
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            {/* Custom Column Header Names Setting for Every Column */}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <Label className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center gap-2">
                    <Columns className="h-4 w-4 text-amber-600" />
                    {isPunjabi ? 'ਕਾਲਮ ਹੈਡਰ ਨਾਮ ਸੈਟਿੰਗਾਂ (ਸਾਰੇ ਕਾਲਮ)' : 'Custom Column Header Names (Every Column)'}
                  </Label>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {isPunjabi
                      ? 'ਪਿਛਲੇ ਸਾਲਾਂ (Historical Years), ਤਿਮਾਹੀਆਂ (Q1-Q4), ੯ ਮਹੀਨੇ ਜੋੜ, ਸਾਲਾਨਾ ਕੁੱਲ, ਪ੍ਰਵਾਨਿਤ ਬਜਟ ਅਤੇ ਅਗਲੇ ਸਾਲ ਮੰਗ ਦੇ ਕਾਲਮ ਹੈਡਰ ਬਦਲੋ।'
                      : 'Customize column header titles across Historical Years, Quarters (Q1–Q4), 9-Month Total, Final Total, Approved Budget & Demand Next Year.'}
                  </p>
                </div>
                {Object.keys(columnHeaderOverrides).filter(k => Boolean((columnHeaderOverrides as any)[k])).length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setColumnHeaderOverrides({})}
                    className="text-[10px] font-bold text-red-600 hover:text-red-700 h-7"
                  >
                    <RotateCcw className="h-3 w-3 mr-1" /> Reset Column Names
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">S.No / ਲੜੀ</Label>
                  <Input
                    placeholder="S.No / ਲੜੀ"
                    value={columnHeaderOverrides.sNo || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, sNo: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Account Head / ਨਾਮ ਖਾਤਾ</Label>
                  <Input
                    placeholder="Account Head / ਨਾਮ ਖਾਤਾ"
                    value={columnHeaderOverrides.accountHead || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, accountHead: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Previous Year 1 ({historicalHeaders[0]})</Label>
                  <Input
                    placeholder={historicalHeaders[0]}
                    value={columnHeaderOverrides.previousYear1 || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, previousYear1: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Previous Year 2 ({historicalHeaders[1]})</Label>
                  <Input
                    placeholder={historicalHeaders[1]}
                    value={columnHeaderOverrides.previousYear2 || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, previousYear2: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Previous Year 3 ({historicalHeaders[2]})</Label>
                  <Input
                    placeholder={historicalHeaders[2]}
                    value={columnHeaderOverrides.previousYear3 || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, previousYear3: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Q1 Header</Label>
                  <Input
                    placeholder="Q1 / ਤਿਮਾਹੀ ੧"
                    value={columnHeaderOverrides.q1 || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, q1: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Q2 Header</Label>
                  <Input
                    placeholder="Q2 / ਤਿਮਾਹੀ ੨"
                    value={columnHeaderOverrides.q2 || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, q2: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Q3 Header</Label>
                  <Input
                    placeholder="Q3 / ਤਿਮਾਹੀ ੩"
                    value={columnHeaderOverrides.q3 || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, q3: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Q1+Q2+Q3 Header</Label>
                  <Input
                    placeholder="Q1+Q2+Q3 / ੯ ਮਹੀਨੇ ਜੋੜ"
                    value={columnHeaderOverrides.q1q2q3 || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, q1q2q3: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Q4 Header</Label>
                  <Input
                    placeholder="Q4 / ਤਿਮਾਹੀ ੪"
                    value={columnHeaderOverrides.q4 || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, q4: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Final Total Header</Label>
                  <Input
                    placeholder={`${budget.financialYear} Total / ਸਾਲਾਨਾ ਕੁੱਲ`}
                    value={columnHeaderOverrides.fyTotal || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, fyTotal: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Approved Budget Header</Label>
                  <Input
                    placeholder="Approved Budget / ਪ੍ਰਵਾਨਿਤ ਬਜਟ"
                    value={columnHeaderOverrides.approved || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, approved: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] font-bold uppercase text-slate-500">Demand Next Year Header</Label>
                  <Input
                    placeholder="Demand Next Year / ਅਗਲੇ ਸਾਲ ਮੰਗ"
                    value={columnHeaderOverrides.demand || ''}
                    onChange={e => setColumnHeaderOverrides(prev => ({ ...prev, demand: e.target.value }))}
                    className="h-8 text-xs font-bold bg-white dark:bg-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* All thirteen columns are configurable independently in the PDF renderer. */}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <Label className="text-sm font-black text-amber-800 dark:text-amber-400 flex items-center gap-2">
                    <Columns className="h-4 w-4" /> All Column PDF Formatting
                  </Label>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Configure all 13 columns: width, minimum cell height, padding, font size and alignment.
                    Units are PDF points (pt). Row height expands if text needs more space; oversized widths fit to page.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" className="text-xs font-bold h-8"
                  onClick={() => setPdfSettings(previous => ({ ...previous, budgetColumns: {} }))}>
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Reset Column Layouts
                </Button>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full min-w-[900px] text-xs">
                  <thead className="bg-slate-900 text-white">
                    <tr>
                      <th className="text-left px-3 py-3">Column</th>
                      <th className="text-left px-3 py-3">Width (pt)</th>
                      <th className="text-left px-3 py-3">Min Height (pt)</th>
                      <th className="text-left px-3 py-3">Padding (pt)</th>
                      <th className="text-left px-3 py-3">Font Size (pt)</th>
                      <th className="text-left px-3 py-3">Alignment</th>
                      <th className="px-2 py-3">Reset</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                    {BUDGET_PDF_COLUMNS.map((column, index) => {
                      const format = pdfSettings.budgetColumns?.[column.key];
                      const fields = [
                        { key: 'widthPt', value: column.width, min: 12, max: 300, step: 1 },
                        { key: 'heightPt', value: pdfSettings.minCellHeight || 0, min: 0, max: 100, step: 1 },
                        { key: 'paddingPt', value: pdfSettings.cellPadding, min: 0, max: 20, step: 0.5 },
                        { key: 'fontSizePt', value: pdfSettings.fontSize, min: 4, max: 20, step: 0.5 },
                      ] as const;
                      return (
                        <tr key={column.key} className={index % 2 ? 'bg-slate-50 dark:bg-slate-800/30' : 'bg-white dark:bg-slate-900'}>
                          <th scope="row" className="px-3 py-2 font-bold whitespace-nowrap text-left">{column.label}</th>
                          {fields.map(field => (
                            <td key={field.key} className="px-2 py-2">
                              <Input type="number" aria-label={`${column.label} ${field.key}`} min={field.min}
                                max={field.max} step={field.step}
                                value={format?.[field.key] ?? field.value}
                                onChange={e => {
                                  const raw = e.target.value;
                                  updateBudgetPdfColumn(column.key, field.key,
                                    raw === '' ? undefined : Math.max(field.min, Math.min(field.max, Number(raw))));
                                }}
                                className="h-8 w-24 bg-white dark:bg-slate-950 text-xs font-mono" />
                            </td>
                          ))}
                          <td className="px-2 py-2">
                            <select aria-label={`${column.label} alignment`}
                              className="h-8 rounded-md border border-input bg-background px-2 w-full text-xs"
                              value={format?.align ?? (pdfSettings.isAllTextCentered ? 'center' : column.align)}
                              onChange={e => updateBudgetPdfColumn(column.key, 'align', e.target.value as BudgetPdfColumnFormat['align'])}>
                              <option value="left">Left</option>
                              <option value="center">Center</option>
                              <option value="right">Right</option>
                            </select>
                          </td>
                          <td className="px-2 py-2 text-center">
                            <Button type="button" variant="ghost" size="sm" className="h-8 px-2"
                              title={`Reset ${column.label}`}
                              onClick={() => setPdfSettings(previous => {
                                const budgetColumns = { ...(previous.budgetColumns ?? {}) };
                                delete budgetColumns[column.key];
                                return { ...previous, budgetColumns };
                              })}>
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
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
                  <th style={headerCellStyle} className="border border-slate-400 text-center w-12">
                    {columnHeaderOverrides.sNo || (langMode === 'pa' ? 'ਲੜੀ' : langMode === 'bilingual' ? 'ਲੜੀ (S.No)' : 'S.No')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-left w-[155px] min-w-[155px] max-w-[155px] truncate">
                    {columnHeaderOverrides.accountHead || (langMode === 'pa'
                      ? 'ਨਾਮ ਖਾਤਾ'
                      : langMode === 'bilingual'
                      ? 'ਨਾਮ ਖਾਤਾ (Head)'
                      : 'Account Head')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {columnHeaderOverrides.previousYear1 || (
                      <>
                        {historicalHeaders[0]}
                        <span className="block text-[9px] font-normal text-slate-600">
                          {reportLabel('ਅਸਲ', 'Actual')}
                        </span>
                      </>
                    )}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {columnHeaderOverrides.previousYear2 || (
                      <>
                        {historicalHeaders[1]}
                        <span className="block text-[9px] font-normal text-slate-600">
                          {reportLabel('ਅਸਲ', 'Actual')}
                        </span>
                      </>
                    )}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {columnHeaderOverrides.previousYear3 || (
                      <>
                        {historicalHeaders[2]}
                        <span className="block text-[9px] font-normal text-slate-600">
                          {reportLabel('ਅਸਲ', 'Actual')}
                        </span>
                      </>
                    )}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {columnHeaderOverrides.q1 || reportLabel('ਤਿਮਾਹੀ ੧', 'Q1')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {columnHeaderOverrides.q2 || reportLabel('ਤਿਮਾਹੀ ੨', 'Q2')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {columnHeaderOverrides.q3 || reportLabel('ਤਿਮਾਹੀ ੩', 'Q3')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[155px] min-w-[155px] whitespace-nowrap font-bold bg-slate-300/60">
                    {columnHeaderOverrides.q1q2q3 || reportLabel('੯ ਮਹੀਨੇ ਜੋੜ', 'Q1+Q2+Q3')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {columnHeaderOverrides.q4 || reportLabel('ਤਿਮਾਹੀ ੪', 'Q4')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[155px] min-w-[155px] whitespace-nowrap font-bold bg-slate-300/80">
                    {columnHeaderOverrides.fyTotal || reportLabel('ਸਾਲਾਨਾ ਕੁੱਲ', `${effectiveFinancialYear} Total`)}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[150px] min-w-[150px] whitespace-nowrap font-bold bg-amber-100/50">
                    {columnHeaderOverrides.approved || reportLabel('ਪ੍ਰਵਾਨਿਤ ਬਜਟ', 'Approved Budget')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[150px] min-w-[150px] whitespace-nowrap">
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
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-center font-mono">
                        {formatSortOrder(h.sortOrder)}
                      </td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 w-[155px] min-w-[155px] max-w-[155px] truncate">
                        {renderHeadTitle(h)}
                      </td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.y1)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.y2)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.y3)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q1)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q2)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q3)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums font-bold bg-slate-100 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(c.q1q2q3)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q4)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums font-bold bg-slate-100 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(c.fyTotal)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums font-bold text-sky-900 bg-sky-50/50 w-[150px] min-w-[150px] whitespace-nowrap">{fmt(c.approved)}</td>
                      <td style={bodyCellStyle} className="p-1.5 text-right font-mono tabular-nums w-[150px] min-w-[150px] whitespace-nowrap">{fmt(c.demand)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-200/90 font-bold border-y-2 border-slate-400">
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-center"></td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 font-black w-[155px] min-w-[155px] max-w-[155px] truncate" title={langMode === 'pa' ? 'ਆਮਦਨ ਜੋੜ' : langMode === 'bilingual' ? 'ਆਮਦਨ ਜੋੜ (TOTAL INCOME)' : 'TOTAL INCOME'}>
                    {langMode === 'pa'
                      ? 'ਆਮਦਨ ਜੋੜ'
                      : langMode === 'bilingual'
                      ? 'ਆਮਦਨ ਜੋੜ (TOTAL INCOME)'
                      : 'TOTAL INCOME'}
                  </td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(incomeSum.y1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(incomeSum.y2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(incomeSum.y3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(incomeSum.q1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(incomeSum.q2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(incomeSum.q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-slate-300/70 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(incomeSum.q1q2q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(incomeSum.q4)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-slate-300/90 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(incomeSum.fyTotal)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-amber-100/60 w-[150px] min-w-[150px] whitespace-nowrap">{fmt(incomeSum.approved)}</td>
                  <td style={bodyCellStyle} className="p-2 text-right font-mono tabular-nums font-bold w-[150px] min-w-[150px] whitespace-nowrap">{fmt(incomeSum.demand)}</td>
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
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-center font-mono">
                        {formatSortOrder(h.sortOrder)}
                      </td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 w-[155px] min-w-[155px] max-w-[155px] truncate">
                        {renderHeadTitle(h)}
                      </td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.y1)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.y2)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.y3)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q1)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q2)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q3)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums font-bold bg-slate-100 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(c.q1q2q3)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q4)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums font-bold bg-slate-100 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(c.fyTotal)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums font-bold text-amber-900 bg-amber-50/50 w-[150px] min-w-[150px] whitespace-nowrap">{fmt(c.approved)}</td>
                      <td style={bodyCellStyle} className="p-1.5 text-right font-mono tabular-nums w-[150px] min-w-[150px] whitespace-nowrap">{fmt(c.demand)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-amber-100/90 font-bold border-y-2 border-slate-400">
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-center"></td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 font-black w-[155px] min-w-[155px] max-w-[155px] truncate" title={langMode === 'pa' ? 'ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ' : langMode === 'bilingual' ? 'ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ (TOTAL P/L SUPPORT)' : 'TOTAL P/L SUPPORT'}>
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ (TOTAL P/L SUPPORT)'
                      : 'TOTAL P/L SUPPORT'}
                  </td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(plSum.y1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(plSum.y2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(plSum.y3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(plSum.q1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(plSum.q2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(plSum.q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-amber-200/70 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(plSum.q1q2q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(plSum.q4)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-amber-200/90 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(plSum.fyTotal)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-amber-200 w-[150px] min-w-[150px] whitespace-nowrap">{fmt(plSum.approved)}</td>
                  <td style={bodyCellStyle} className="p-2 text-right font-mono tabular-nums font-bold w-[150px] min-w-[150px] whitespace-nowrap">{fmt(plSum.demand)}</td>
                </tr>

                {/* Combined Inflow Row */}
                <tr className="bg-emerald-100/90 font-black border-y-2 border-slate-500 text-emerald-950">
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-center"></td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 font-black w-[155px] min-w-[155px] max-w-[155px] truncate" title={langMode === 'pa' ? 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ)' : langMode === 'bilingual' ? 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ) / TOTAL INFLOW' : 'TOTAL (INCOME + SUPPORT)'}>
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ)'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ) / TOTAL INFLOW'
                      : 'TOTAL (INCOME + SUPPORT)'}
                  </td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.y1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.y2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.y3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.q1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.q2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-emerald-200/70 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(totalIncomeAndPl.q1q2q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.q4)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-emerald-200/90 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(totalIncomeAndPl.fyTotal)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-emerald-200 w-[150px] min-w-[150px] whitespace-nowrap">{fmt(totalIncomeAndPl.approved)}</td>
                  <td style={bodyCellStyle} className="p-2 text-right font-mono tabular-nums font-bold w-[150px] min-w-[150px] whitespace-nowrap">{fmt(totalIncomeAndPl.demand)}</td>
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
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-center font-mono">
                        {formatSortOrder(h.sortOrder)}
                      </td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 w-[155px] min-w-[155px] max-w-[155px] truncate">
                        {renderHeadTitle(h)}
                      </td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.y1)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.y2)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.y3)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q1)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q2)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q3)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums font-bold bg-slate-100 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(c.q1q2q3)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(c.q4)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums font-bold bg-slate-100 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(c.fyTotal)}</td>
                      <td style={bodyCellStyle} className="border-r border-slate-300 text-right font-mono tabular-nums font-bold text-rose-900 bg-rose-50/50 w-[150px] min-w-[150px] whitespace-nowrap">{fmt(c.approved)}</td>
                      <td style={bodyCellStyle} className="p-1.5 text-right font-mono tabular-nums w-[150px] min-w-[150px] whitespace-nowrap">{fmt(c.demand)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-rose-100/90 font-bold border-y-2 border-slate-400">
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-center"></td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 font-black w-[155px] min-w-[155px] max-w-[155px] truncate" title={langMode === 'pa' ? 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ' : langMode === 'bilingual' ? 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ (TOTAL EXPENDITURE)' : 'TOTAL EXPENDITURE'}>
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ (TOTAL EXPENDITURE)'
                      : 'TOTAL EXPENDITURE'}
                  </td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(expenseSum.y1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(expenseSum.y2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(expenseSum.y3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(expenseSum.q1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(expenseSum.q2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(expenseSum.q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-rose-200/70 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(expenseSum.q1q2q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(expenseSum.q4)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-rose-200/90 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(expenseSum.fyTotal)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-rose-200 w-[150px] min-w-[150px] whitespace-nowrap">{fmt(expenseSum.approved)}</td>
                  <td style={bodyCellStyle} className="p-2 text-right font-mono tabular-nums font-bold w-[150px] min-w-[150px] whitespace-nowrap">{fmt(expenseSum.demand)}</td>
                </tr>

                {/* Surplus / Deficit Row */}
                <tr className="bg-amber-100/90 font-black border-y border-slate-400 text-amber-950">
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-center"></td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 font-black w-[155px] min-w-[155px] max-w-[155px] truncate" title={langMode === 'pa' ? 'ਬੱਚਤ / ਘਾਟਾ' : langMode === 'bilingual' ? 'ਬੱਚਤ / ਘਾਟਾ (SURPLUS / DEFICIT)' : 'SURPLUS / DEFICIT'}>
                    {langMode === 'pa'
                      ? 'ਬੱਚਤ / ਘਾਟਾ'
                      : langMode === 'bilingual'
                      ? 'ਬੱਚਤ / ਘਾਟਾ (SURPLUS / DEFICIT)'
                      : 'SURPLUS / DEFICIT'}
                  </td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(surplus.y1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(surplus.y2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(surplus.y3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(surplus.q1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(surplus.q2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(surplus.q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-amber-200/70 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(surplus.q1q2q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(surplus.q4)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-amber-200/90 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(surplus.fyTotal)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-400 text-right font-mono tabular-nums font-black bg-amber-200 w-[150px] min-w-[150px] whitespace-nowrap">{fmt(surplus.approved)}</td>
                  <td style={bodyCellStyle} className="p-2 text-right font-mono tabular-nums font-bold w-[150px] min-w-[150px] whitespace-nowrap">{fmt(surplus.demand)}</td>
                </tr>

                {/* Grand Total Balanced */}
                <tr className="bg-slate-300 font-black border-t-2 border-slate-700 text-slate-950">
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-center"></td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 font-black w-[155px] min-w-[155px] max-w-[155px] truncate" title={langMode === 'pa' ? 'ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ' : langMode === 'bilingual' ? 'ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ / GRAND TOTAL BALANCED' : 'GRAND TOTAL BALANCED'}>
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ / GRAND TOTAL BALANCED'
                      : 'GRAND TOTAL BALANCED'}
                  </td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.y1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.y2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.y3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.q1)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.q2)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-right font-mono tabular-nums font-black bg-slate-400/70 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(totalIncomeAndPl.q1q2q3)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-right font-mono tabular-nums w-[140px] min-w-[140px] whitespace-nowrap">{fmt(totalIncomeAndPl.q4)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-right font-mono tabular-nums font-black bg-slate-400/90 w-[155px] min-w-[155px] whitespace-nowrap">{fmt(totalIncomeAndPl.fyTotal)}</td>
                  <td style={bodyCellStyle} className="border-r border-slate-500 text-right font-mono tabular-nums font-black bg-amber-200 w-[150px] min-w-[150px] whitespace-nowrap">{fmt(totalIncomeAndPl.approved)}</td>
                  <td style={bodyCellStyle} className="p-2 text-right font-mono tabular-nums font-bold w-[150px] min-w-[150px] whitespace-nowrap">{fmt(totalIncomeAndPl.demand)}</td>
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
}

// Full Interactive Column & Row Overrides Dialog (Matches Advance Summary OverrideAllDetailsDialog)
function OverrideBudgetDetailsDialog({
  budget,
  historicalHeaders,
  currentOverrides,
  columnHeaderOverrides,
  metadataOverrides,
  onApplyOverrides,
  onResetOverrides,
}: {
  budget: BudgetDocument;
  historicalHeaders: string[];
  currentOverrides: BudgetRowOverrides;
  columnHeaderOverrides: BudgetColumnHeaderOverrides;
  metadataOverrides: BudgetMetadataOverrides;
  onApplyOverrides: (
    o: BudgetRowOverrides,
    c?: BudgetColumnHeaderOverrides,
    m?: BudgetMetadataOverrides
  ) => void;
  onResetOverrides: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [draftOverrides, setDraftOverrides] = React.useState<BudgetRowOverrides>(currentOverrides);
  const [draftColHeaders, setDraftColHeaders] = React.useState<BudgetColumnHeaderOverrides>(columnHeaderOverrides);
  const [draftMeta, setDraftMeta] = React.useState<BudgetMetadataOverrides>(metadataOverrides);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [activeTab, setActiveTab] = React.useState<'rows' | 'headers' | 'metadata'>('rows');

  React.useEffect(() => {
    if (open) {
      setDraftOverrides(JSON.parse(JSON.stringify(currentOverrides || {})));
      setDraftColHeaders(JSON.parse(JSON.stringify(columnHeaderOverrides || {})));
      setDraftMeta(JSON.parse(JSON.stringify(metadataOverrides || {})));
    }
  }, [open, currentOverrides, columnHeaderOverrides, metadataOverrides]);

  const handleFieldChange = (headId: string, field: keyof BudgetHeadRowOverride, val: any) => {
    setDraftOverrides(prev => {
      const next = { ...(prev || {}) };
      const current = { ...(next[headId] || {}) };
      (current as any)[field] = val;
      next[headId] = current;
      return next;
    });
  };

  const handleHistoricalYearChange = (headId: string, yearKey: string, val: any) => {
    setDraftOverrides(prev => {
      const next = { ...(prev || {}) };
      const current = { ...(next[headId] || {}) };
      const curYears = { ...(current.historicalYears || {}) };
      if (val === undefined || val === '') {
        delete curYears[yearKey];
      } else {
        curYears[yearKey] = Number(val);
      }
      current.historicalYears = curYears;
      next[headId] = current;
      return next;
    });
  };

  const allHeads = React.useMemo(() => {
    return (budget.heads || []).slice().sort((a, b) => a.sortOrder - b.sortOrder);
  }, [budget.heads]);

  const filteredHeads = React.useMemo(() => {
    if (!searchQuery.trim()) return allHeads;
    const q = searchQuery.toLowerCase();
    return allHeads.filter(h =>
      h.punjabiName.toLowerCase().includes(q) ||
      h.englishName.toLowerCase().includes(q) ||
      String(h.sortOrder).includes(q) ||
      h.category.toLowerCase().includes(q)
    );
  }, [allHeads, searchQuery]);

  const activeCount =
    Object.keys(draftOverrides).length +
    Object.keys(draftColHeaders).filter(k => Boolean((draftColHeaders as any)[k])).length +
    Object.keys(draftMeta).filter(k => Boolean((draftMeta as any)[k])).length;

  const handleSave = () => {
    onApplyOverrides(draftOverrides, draftColHeaders, draftMeta);
    setOpen(false);
  };

  const handleClear = () => {
    onResetOverrides();
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="rounded-xl font-bold h-9 px-4 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 shadow-sm gap-2 text-xs"
        >
          <Edit3 className="h-3.5 w-3.5 text-amber-600" />
          <span>Override All Details</span>
          {activeCount > 0 && (
            <Badge className="bg-amber-600 text-white text-[9px] h-4 px-1.5 ml-0.5 font-black">
              {activeCount}
            </Badge>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[96vw] lg:max-w-[1450px] max-h-[92vh] flex flex-col rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900 bg-white dark:bg-slate-900 dark:text-slate-100">
        <DialogHeader className="p-6 md:p-8 bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 dark:from-slate-800 dark:via-slate-800 dark:to-slate-800 border-b shrink-0 flex flex-row items-center justify-between">
          <div>
            <DialogTitle className="text-xl md:text-2xl font-black flex items-center gap-3 text-amber-950 dark:text-amber-400">
              <Edit3 className="h-6 w-6 text-amber-600" />
              Approved Budget Override Control Hub (Every Column, Row &amp; Detail)
            </DialogTitle>
            <DialogDescription className="font-medium text-slate-600 dark:text-slate-400 mt-1 text-xs">
              Override column header names, historical year actuals, quarterly allocations, approved totals, and institutional metadata.
            </DialogDescription>
          </div>
          <Badge className="bg-amber-600 text-white text-xs font-black px-3 py-1">
            {activeCount} Items Modified
          </Badge>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          <Tabs defaultValue="rows" className="w-full">
            <TabsList className="grid grid-cols-3 max-w-md h-10 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 mb-4">
              <TabsTrigger value="rows" className="rounded-lg text-xs font-bold gap-1.5">
                <Layers className="h-3.5 w-3.5" />
                Row Figures
              </TabsTrigger>
              <TabsTrigger value="headers" className="rounded-lg text-xs font-bold gap-1.5">
                <Columns className="h-3.5 w-3.5" />
                Column Headers
              </TabsTrigger>
              <TabsTrigger value="metadata" className="rounded-lg text-xs font-bold gap-1.5">
                <Building2 className="h-3.5 w-3.5" />
                Budget Details
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: ROW FIGURES */}
            <TabsContent value="rows" className="space-y-4 m-0">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search budget head by name or S.No..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="pl-9 h-10 rounded-xl bg-muted/40 border-none font-bold text-xs"
                  />
                </div>
                <div className="text-xs font-bold text-muted-foreground">
                  Showing {filteredHeads.length} of {allHeads.length} budget heads. Leave blank to retain calculated value.
                </div>
              </div>

              <div className="border rounded-2xl overflow-hidden shadow-sm max-h-[50vh] overflow-y-auto">
                <Table>
                  <TableHeader className="bg-slate-900 text-white sticky top-0 z-20">
                    <TableRow className="border-none text-[9px] uppercase tracking-wider font-black">
                      <TableHead className="text-white w-12 text-center">Sr</TableHead>
                      <TableHead className="text-white min-w-[200px]">Head Name</TableHead>
                      <TableHead className="text-white min-w-[100px] text-right">{draftColHeaders.previousYear1 || historicalHeaders[0]}</TableHead>
                      <TableHead className="text-white min-w-[100px] text-right">{draftColHeaders.previousYear2 || historicalHeaders[1]}</TableHead>
                      <TableHead className="text-white min-w-[100px] text-right">{draftColHeaders.previousYear3 || historicalHeaders[2]}</TableHead>
                      <TableHead className="text-white min-w-[90px] text-right">{draftColHeaders.q1 || 'Q1'}</TableHead>
                      <TableHead className="text-white min-w-[90px] text-right">{draftColHeaders.q2 || 'Q2'}</TableHead>
                      <TableHead className="text-white min-w-[90px] text-right">{draftColHeaders.q3 || 'Q3'}</TableHead>
                      <TableHead className="text-white min-w-[90px] text-right">{draftColHeaders.q4 || 'Q4'}</TableHead>
                      <TableHead className="text-white min-w-[110px] text-right bg-amber-900/60">{draftColHeaders.approved || 'Approved'}</TableHead>
                      <TableHead className="text-white min-w-[110px] text-right">{draftColHeaders.demand || 'Demand'}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="text-xs font-medium">
                    {filteredHeads.map(h => {
                      const ov = draftOverrides[h.headId] || {};
                      const y1Orig = h.historicalYears[historicalHeaders[0]] || 0;
                      const y2Orig = h.historicalYears[historicalHeaders[1]] || 0;
                      const y3Orig = h.historicalYears[historicalHeaders[2]] || 0;

                      return (
                        <TableRow key={h.headId} className="hover:bg-amber-50/40 dark:hover:bg-slate-800/50 border-b">
                          <TableCell className="font-bold text-center text-slate-500">
                            <Input
                              type="number"
                              placeholder={String(h.sortOrder)}
                              value={ov.sortOrder !== undefined ? ov.sortOrder : ''}
                              onChange={e => handleFieldChange(h.headId, 'sortOrder', e.target.value === '' ? undefined : Number(e.target.value))}
                              className="h-8 w-14 text-center text-xs font-mono font-bold bg-white dark:bg-slate-800"
                            />
                          </TableCell>
                          <TableCell className="font-black text-slate-900 dark:text-slate-100 text-xs">
                            <div className="font-bold">{h.punjabiName}</div>
                            <div className="text-[10px] text-slate-500 font-normal">{h.englishName}</div>
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              placeholder={String(y1Orig)}
                              value={ov.historicalYears?.[historicalHeaders[0]] !== undefined ? ov.historicalYears[historicalHeaders[0]] : ''}
                              onChange={e => handleHistoricalYearChange(h.headId, historicalHeaders[0], e.target.value)}
                              className="h-8 w-24 text-right text-xs font-mono font-bold bg-white dark:bg-slate-800"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              placeholder={String(y2Orig)}
                              value={ov.historicalYears?.[historicalHeaders[1]] !== undefined ? ov.historicalYears[historicalHeaders[1]] : ''}
                              onChange={e => handleHistoricalYearChange(h.headId, historicalHeaders[1], e.target.value)}
                              className="h-8 w-24 text-right text-xs font-mono font-bold bg-white dark:bg-slate-800"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              placeholder={String(y3Orig)}
                              value={ov.historicalYears?.[historicalHeaders[2]] !== undefined ? ov.historicalYears[historicalHeaders[2]] : ''}
                              onChange={e => handleHistoricalYearChange(h.headId, historicalHeaders[2], e.target.value)}
                              className="h-8 w-24 text-right text-xs font-mono font-bold bg-white dark:bg-slate-800"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              placeholder={String(h.q1 || 0)}
                              value={ov.q1 !== undefined ? ov.q1 : ''}
                              onChange={e => handleFieldChange(h.headId, 'q1', e.target.value === '' ? undefined : Number(e.target.value))}
                              className="h-8 w-20 text-right text-xs font-mono font-bold bg-white dark:bg-slate-800"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              placeholder={String(h.q2 || 0)}
                              value={ov.q2 !== undefined ? ov.q2 : ''}
                              onChange={e => handleFieldChange(h.headId, 'q2', e.target.value === '' ? undefined : Number(e.target.value))}
                              className="h-8 w-20 text-right text-xs font-mono font-bold bg-white dark:bg-slate-800"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              placeholder={String(h.q3 || 0)}
                              value={ov.q3 !== undefined ? ov.q3 : ''}
                              onChange={e => handleFieldChange(h.headId, 'q3', e.target.value === '' ? undefined : Number(e.target.value))}
                              className="h-8 w-20 text-right text-xs font-mono font-bold bg-white dark:bg-slate-800"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              placeholder={String(h.q4 || 0)}
                              value={ov.q4 !== undefined ? ov.q4 : ''}
                              onChange={e => handleFieldChange(h.headId, 'q4', e.target.value === '' ? undefined : Number(e.target.value))}
                              className="h-8 w-20 text-right text-xs font-mono font-bold bg-white dark:bg-slate-800"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              placeholder={String(h.approvedAmount || 0)}
                              value={ov.approvedAmount !== undefined ? ov.approvedAmount : ''}
                              onChange={e => handleFieldChange(h.headId, 'approvedAmount', e.target.value === '' ? undefined : Number(e.target.value))}
                              className="h-8 w-24 text-right text-xs font-mono font-bold bg-amber-50/60 dark:bg-slate-800 text-amber-900 dark:text-amber-400 border-amber-300"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              placeholder={String(h.demandNextYear || h.proposedAmount || 0)}
                              value={ov.demandNextYear !== undefined ? ov.demandNextYear : ''}
                              onChange={e => handleFieldChange(h.headId, 'demandNextYear', e.target.value === '' ? undefined : Number(e.target.value))}
                              className="h-8 w-24 text-right text-xs font-mono font-bold bg-white dark:bg-slate-800"
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            {/* TAB 2: COLUMN HEADER NAMES */}
            <TabsContent value="headers" className="space-y-4 m-0">
              <div className="p-4 bg-amber-50/60 dark:bg-slate-800/50 rounded-2xl border border-amber-200/60 dark:border-slate-700">
                <p className="text-xs text-amber-950 dark:text-amber-300 font-medium">
                  Customize the exact labels printed across each column header in the on-screen table, PDF exports, and Excel workbooks.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">S.No Column Header</Label>
                  <Input
                    placeholder="S.No / ਲੜੀ"
                    value={draftColHeaders.sNo || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, sNo: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Account Head Column Header</Label>
                  <Input
                    placeholder="Account Head / ਨਾਮ ਖਾਤਾ"
                    value={draftColHeaders.accountHead || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, accountHead: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Previous Year 1 Header</Label>
                  <Input
                    placeholder={historicalHeaders[0]}
                    value={draftColHeaders.previousYear1 || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, previousYear1: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Previous Year 2 Header</Label>
                  <Input
                    placeholder={historicalHeaders[1]}
                    value={draftColHeaders.previousYear2 || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, previousYear2: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Previous Year 3 Header</Label>
                  <Input
                    placeholder={historicalHeaders[2]}
                    value={draftColHeaders.previousYear3 || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, previousYear3: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Q1 Header</Label>
                  <Input
                    placeholder="Q1 / ਤਿਮਾਹੀ ੧"
                    value={draftColHeaders.q1 || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, q1: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Q2 Header</Label>
                  <Input
                    placeholder="Q2 / ਤਿਮਾਹੀ ੨"
                    value={draftColHeaders.q2 || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, q2: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Q3 Header</Label>
                  <Input
                    placeholder="Q3 / ਤਿਮਾਹੀ ੩"
                    value={draftColHeaders.q3 || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, q3: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Q1+Q2+Q3 (9 Months) Header</Label>
                  <Input
                    placeholder="Q1+Q2+Q3 / ੯ ਮਹੀਨੇ ਜੋੜ"
                    value={draftColHeaders.q1q2q3 || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, q1q2q3: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Q4 Header</Label>
                  <Input
                    placeholder="Q4 / ਤਿਮਾਹੀ ੪"
                    value={draftColHeaders.q4 || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, q4: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Final Total Header</Label>
                  <Input
                    placeholder={`${budget.financialYear} Total / ਸਾਲਾਨਾ ਕੁੱਲ`}
                    value={draftColHeaders.fyTotal || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, fyTotal: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Approved Budget Header</Label>
                  <Input
                    placeholder="Approved Budget / ਪ੍ਰਵਾਨਿਤ ਬਜਟ"
                    value={draftColHeaders.approved || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, approved: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Demand Next Year Header</Label>
                  <Input
                    placeholder="Demand Next Year / ਅਗਲੇ ਸਾਲ ਮੰਗ"
                    value={draftColHeaders.demand || ''}
                    onChange={e => setDraftColHeaders(prev => ({ ...prev, demand: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
            </TabsContent>

            {/* TAB 3: INSTITUTIONAL & BUDGET DETAILS */}
            <TabsContent value="metadata" className="space-y-4 m-0">
              <div className="p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700">
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                  Override top-level institutional identifiers printed on official headers, verification records, and reports.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Institution Name</Label>
                  <Input
                    placeholder={budget.institutionName || budget.budgetHead}
                    value={draftMeta.institutionName || ''}
                    onChange={e => setDraftMeta(prev => ({ ...prev, institutionName: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Budget Name</Label>
                  <Input
                    placeholder={budget.budgetName}
                    value={draftMeta.budgetName || ''}
                    onChange={e => setDraftMeta(prev => ({ ...prev, budgetName: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Budget Head</Label>
                  <Input
                    placeholder={budget.budgetHead}
                    value={draftMeta.budgetHead || ''}
                    onChange={e => setDraftMeta(prev => ({ ...prev, budgetHead: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Financial Year</Label>
                  <Input
                    placeholder={budget.financialYear}
                    value={draftMeta.financialYear || ''}
                    onChange={e => setDraftMeta(prev => ({ ...prev, financialYear: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Version</Label>
                  <Input
                    placeholder={String(budget.version)}
                    value={draftMeta.version !== undefined ? String(draftMeta.version) : ''}
                    onChange={e => setDraftMeta(prev => ({ ...prev, version: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 dark:text-slate-300">Official Status</Label>
                  <Input
                    placeholder={budget.status}
                    value={draftMeta.status || ''}
                    onChange={e => setDraftMeta(prev => ({ ...prev, status: e.target.value }))}
                    className="h-9 text-xs font-bold bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </div>

        <DialogFooter className="p-6 bg-muted/20 dark:bg-slate-800/40 border-t shrink-0 flex flex-row items-center justify-between">
          <Button
            variant="ghost"
            className="rounded-xl font-black text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
            onClick={handleClear}
          >
            <Trash2 className="h-4 w-4 mr-1.5" /> Reset All Overrides
          </Button>
          <div className="flex gap-3">
            <Button variant="outline" className="rounded-xl font-bold px-6" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button className="rounded-xl font-black px-8 shadow-xl bg-amber-600 hover:bg-amber-700 text-white" onClick={handleSave}>
              <Check className="h-4 w-4 mr-1.5" /> Commit &amp; Apply Overrides
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
