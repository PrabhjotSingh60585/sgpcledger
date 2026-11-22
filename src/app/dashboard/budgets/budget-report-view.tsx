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
  RotateCcw
} from 'lucide-react';
import type { BudgetDocument, BudgetHeadRow, BudgetRowOverrides, BudgetHeadRowOverride } from '@/types/budget-builder';
import type { PdfSettings } from '@/lib/types';
import { exportBudgetToExcelFile, generateBudgetSummaryPdf } from '@/lib/budget-storage';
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

  // Audit control panel open state
  const [showSettingsPanel, setShowSettingsPanel] = React.useState<boolean>(false);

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

  // Save PDF Settings & Overrides to localStorage
  const handleSaveAllSettings = () => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('sgpc_approved_budget_pdf_settings', JSON.stringify(pdfSettings));
        window.localStorage.setItem(`sgpc_approved_budget_overrides_${budget.budgetId}`, JSON.stringify(rowOverrides));
      }
      toast({
        title: isPunjabi ? 'ਪੀ.ਡੀ.ਐਫ਼ ਫਾਰਮੈਟ ਸੈਟਿੰਗਾਂ ਸੁਰੱਖਿਅਤ' : 'PDF Format Settings Saved',
        description: isPunjabi
          ? 'ਸਾਰੇ ਕਾਲਮਾਂ, ਕਤਾਰਾਂ ਅਤੇ ਪ੍ਰਿੰਟ ਸਕੇਲਿੰਗ ਦੇ ਨਿਯਮ ਸਫਲਤਾਪੂਰਵਕ ਸੁਰੱਖਿਅਤ ਹੋ ਗਏ ਹਨ।'
          : 'PDF & table format settings, column/row overrides, and scaling saved with zero compromise.'
      });
    } catch (err: any) {
      toast({ title: 'Save Failed', description: err.message, variant: 'destructive' });
    }
  };

  // Reset all overrides & format settings
  const handleResetAllSettings = () => {
    setPdfSettings(defaultBudgetPdfSettings);
    setRowOverrides({});
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem('sgpc_approved_budget_pdf_settings');
        window.localStorage.removeItem(`sgpc_approved_budget_overrides_${budget.budgetId}`);
      }
      toast({
        title: 'Settings Reset',
        description: 'PDF format settings and overrides restored to default.'
      });
    } catch {}
  };

  const handleApplyOverrides = (newOverrides: BudgetRowOverrides) => {
    setRowOverrides(newOverrides);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(`sgpc_approved_budget_overrides_${budget.budgetId}`, JSON.stringify(newOverrides));
      }
      toast({
        title: isPunjabi ? 'ਕਾਲਮ ਅਤੇ ਕਤਾਰ ਸੋਧਾਂ ਲਾਗੂ' : 'Overrides Applied',
        description: isPunjabi
          ? 'ਬਜਟ ਮੱਦਾਂ ਦੇ ਨਵੇਂ ਮੁੱਲ ਰਿਪੋਰਟ, ਪੀ.ਡੀ.ਐਫ਼ ਅਤੇ ਐਕਸਲ ਵਿੱਚ ਲਾਗੂ ਹੋ ਗਏ ਹਨ।'
          : 'All column and row overrides applied to Table, PDF & Excel.'
      });
    } catch {}
  };

  const handleResetOverrides = () => {
    setRowOverrides({});
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(`sgpc_approved_budget_overrides_${budget.budgetId}`);
      }
      toast({
        title: 'Overrides Cleared',
        description: 'All manual column and row overrides have been cleared.'
      });
    } catch {}
  };

  // Export handlers
  const handleExportExcel = () => {
    try {
      const buffer = exportBudgetToExcelFile(budget, { langMode, overrides: rowOverrides });
      const excelArrayBuffer = new ArrayBuffer(buffer.byteLength);
      new Uint8Array(excelArrayBuffer).set(buffer);
      const blob = new Blob([excelArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SGPC_Budget_Report_${budget.financialYear}_${budget.budgetId}.xlsx`;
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
      });
      const filename = `SGPC_Budget_Report_${budget.financialYear}_${budget.budgetId}.pdf`;
      doc.save(filename);
      toast({
        title: langMode === 'pa' ? 'ਪੀ.ਡੀ.ਐਫ਼ ਡਾਊਨਲੋਡ ਪੂਰਾ ਹੋਇਆ' : 'PDF Export Complete',
        description: langMode === 'pa' ? 'ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ ਪੀ.ਡੀ.ਐਫ਼ ਡਾਊਨਲੋਡ ਹੋ ਗਈ ਹੈ।' : 'Generated official Budget Report PDF with custom settings.'
      });
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message, variant: 'destructive' });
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

  const activeOverridesCount = Object.keys(rowOverrides).length;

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
          <CardContent className="p-6 md:p-8 grid grid-cols-1 md:grid-cols-3 gap-8 text-slate-900 dark:text-slate-100">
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
                    {activeOverridesCount} Heads Overridden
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
              {budget.institutionName || budget.budgetHead}
            </div>
            <div className="text-sm font-semibold tracking-wide text-slate-800">
              {langMode === 'pa' ? (
                <>
                  ਬਜਟ ਦਾ ਨਾਮ: <span className="font-black text-slate-950">{budget.budgetName.toUpperCase()}</span>
                  {' • '}
                  ਬਜਟ ਮੱਦ: <span className="font-black text-slate-950">{budget.budgetHead.toUpperCase()}</span>
                </>
              ) : langMode === 'bilingual' ? (
                <>
                  ਬਜਟ ਨਾਮ / BUDGET: <span className="font-black text-slate-950">{budget.budgetName.toUpperCase()}</span>
                  {' • '}
                  ਮੱਦ / HEAD: <span className="font-black text-slate-950">{budget.budgetHead.toUpperCase()}</span>
                </>
              ) : (
                <>
                  BUDGET NAME: <span className="font-black text-slate-950">{budget.budgetName.toUpperCase()}</span>
                  {' • '}
                  BUDGET HEAD: <span className="font-black text-slate-950">{budget.budgetHead.toUpperCase()}</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-mono font-medium text-slate-600 pt-2">
              <span>
                {reportLabel('ਵਿੱਤੀ ਸਾਲ:', 'FINANCIAL YEAR:')}{' '}
                <strong className="text-slate-900">{useGurmukhiDigits ? toGurmukhiDigits(budget.financialYear) : budget.financialYear}</strong>
              </span>
              <span>•</span>
              <span>
                {reportLabel('ਬਜਟ ਆਈ.ਡੀ:', 'BUDGET ID:')}{' '}
                <strong className="text-slate-900">{budget.budgetId}</strong>
              </span>
              <span>•</span>
              <span>
                {reportLabel('ਵਰਜਨ:', 'VERSION:')}{' '}
                <strong className="text-slate-900">{budget.version}</strong>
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
                    {langMode === 'pa' ? 'ਲੜੀ' : langMode === 'bilingual' ? 'ਲੜੀ (S.No)' : 'S.No'}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-left w-[155px] min-w-[155px] max-w-[155px] truncate">
                    {langMode === 'pa'
                      ? 'ਨਾਮ ਖਾਤਾ'
                      : langMode === 'bilingual'
                      ? 'ਨਾਮ ਖਾਤਾ (Head)'
                      : 'Account Head'}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {historicalHeaders[0]}
                    <span className="block text-[9px] font-normal text-slate-600">
                      {reportLabel('ਅਸਲ', 'Actual')}
                    </span>
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {historicalHeaders[1]}
                    <span className="block text-[9px] font-normal text-slate-600">
                      {reportLabel('ਅਸਲ', 'Actual')}
                    </span>
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {historicalHeaders[2]}
                    <span className="block text-[9px] font-normal text-slate-600">
                      {reportLabel('ਅਸਲ', 'Actual')}
                    </span>
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {reportLabel('ਤਿਮਾਹੀ ੧', 'Q1')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {reportLabel('ਤਿਮਾਹੀ ੨', 'Q2')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {reportLabel('ਤਿਮਾਹੀ ੩', 'Q3')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[155px] min-w-[155px] whitespace-nowrap font-bold bg-slate-300/60">
                    {reportLabel('੯ ਮਹੀਨੇ ਜੋੜ', 'Q1+Q2+Q3')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[140px] min-w-[140px] whitespace-nowrap">
                    {reportLabel('ਤਿਮਾਹੀ ੪', 'Q4')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[155px] min-w-[155px] whitespace-nowrap font-bold bg-slate-300/80">
                    {reportLabel('ਸਾਲਾਨਾ ਕੁੱਲ', `${budget.financialYear} Total`)}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[150px] min-w-[150px] whitespace-nowrap font-bold bg-amber-100/50">
                    {reportLabel('ਪ੍ਰਵਾਨਿਤ ਬਜਟ', 'Approved Budget')}
                  </th>
                  <th style={headerCellStyle} className="border border-slate-400 text-right w-[150px] min-w-[150px] whitespace-nowrap">
                    {reportLabel('ਅਗਲੇ ਸਾਲ ਮੰਗ', 'Demand Next Year')}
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
  onApplyOverrides,
  onResetOverrides,
}: {
  budget: BudgetDocument;
  historicalHeaders: string[];
  currentOverrides: BudgetRowOverrides;
  onApplyOverrides: (o: BudgetRowOverrides) => void;
  onResetOverrides: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [draftOverrides, setDraftOverrides] = React.useState<BudgetRowOverrides>(currentOverrides);
  const [searchQuery, setSearchQuery] = React.useState('');

  React.useEffect(() => {
    if (open) {
      setDraftOverrides(JSON.parse(JSON.stringify(currentOverrides || {})));
    }
  }, [open, currentOverrides]);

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

  const activeCount = Object.keys(draftOverrides).length;

  const handleSave = () => {
    onApplyOverrides(draftOverrides);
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
              Approved Budget Override Control Hub (Every Column &amp; Row)
            </DialogTitle>
            <DialogDescription className="font-medium text-slate-600 dark:text-slate-400 mt-1 text-xs">
              Directly override any historical year actual, quarterly forecast, approved allocation, or future demand for any budget head. Modified values override table display, PDF, and Excel.
            </DialogDescription>
          </div>
          <Badge className="bg-amber-600 text-white text-xs font-black px-3 py-1">
            {activeCount} Heads Modified
          </Badge>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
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

          <div className="border rounded-2xl overflow-hidden shadow-sm max-h-[56vh] overflow-y-auto">
            <Table>
              <TableHeader className="bg-slate-900 text-white sticky top-0 z-20">
                <TableRow className="border-none text-[9px] uppercase tracking-wider font-black">
                  <TableHead className="text-white w-12 text-center">Sr</TableHead>
                  <TableHead className="text-white min-w-[200px]">Head Name</TableHead>
                  <TableHead className="text-white min-w-[100px] text-right">{historicalHeaders[0]}</TableHead>
                  <TableHead className="text-white min-w-[100px] text-right">{historicalHeaders[1]}</TableHead>
                  <TableHead className="text-white min-w-[100px] text-right">{historicalHeaders[2]}</TableHead>
                  <TableHead className="text-white min-w-[90px] text-right">Q1</TableHead>
                  <TableHead className="text-white min-w-[90px] text-right">Q2</TableHead>
                  <TableHead className="text-white min-w-[90px] text-right">Q3</TableHead>
                  <TableHead className="text-white min-w-[90px] text-right">Q4</TableHead>
                  <TableHead className="text-white min-w-[110px] text-right bg-amber-900/60">Approved</TableHead>
                  <TableHead className="text-white min-w-[110px] text-right">Demand</TableHead>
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
