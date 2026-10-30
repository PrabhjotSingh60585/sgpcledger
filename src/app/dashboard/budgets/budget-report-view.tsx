'use client';

import * as React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Printer, FileSpreadsheet, FileDown, ShieldCheck, Languages } from 'lucide-react';
import { BudgetDocument, BudgetHeadRow } from '@/types/budget-builder';
import { exportBudgetToExcelFile } from '@/lib/budget-storage';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { useReportContext } from '@/lib/reporting';
import type { UniversalReportPayload, ReportColumn, ReportKpi } from '@/lib/reporting';

export type ReportLangMode = 'pa' | 'bilingual' | 'en';

interface BudgetReportViewProps {
  budget: BudgetDocument;
}

export function BudgetReportView({ budget }: BudgetReportViewProps) {
  const { toast } = useToast();
  const { exportPdf } = useReportContext();
  const { isPunjabi, toGurmukhiDigits } = useLanguage();

  // Three-mode language support: Punjabi (Gurmukhi), Bilingual (SGPC standard), or English
  const [langMode, setLangMode] = React.useState<ReportLangMode>(isPunjabi ? 'pa' : 'bilingual');
  const [useGurmukhiDigits, setUseGurmukhiDigits] = React.useState(false);

  // Sync mode if app language changes
  React.useEffect(() => {
    if (isPunjabi && langMode === 'en') {
      setLangMode('pa');
    }
  }, [isPunjabi]);

  const historicalHeaders = budget.historicalYearHeaders && budget.historicalYearHeaders.length === 3
    ? budget.historicalYearHeaders
    : ['2022-23', '2023-24', '2024-25'];

  const incomeHeads = React.useMemo(() => {
    return budget.heads.filter(h => h.category === 'income').sort((a, b) => a.sortOrder - b.sortOrder);
  }, [budget.heads]);

  const plHeads = React.useMemo(() => {
    return budget.heads.filter(h => h.category === 'pl_support').sort((a, b) => a.sortOrder - b.sortOrder);
  }, [budget.heads]);

  const expenseHeads = React.useMemo(() => {
    return budget.heads.filter(h => h.category === 'expense').sort((a, b) => a.sortOrder - b.sortOrder);
  }, [budget.heads]);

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

  // Export handlers
  const handleExportExcel = () => {
    try {
      const buffer = exportBudgetToExcelFile(budget);
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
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
        description: langMode === 'pa' ? 'ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ ਐਕਸਲ ਫਾਈਲ ਡਾਊਨਲੋਡ ਹੋ ਗਈ ਹੈ।' : 'Generated official Budget Report Excel.'
      });
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleExportPdf = async () => {
    try {
      const columns: ReportColumn[] = [
        { id: 'headName', header: langMode === 'pa' ? 'ਮੱਦ ਦਾ ਨਾਂ' : 'Budget Head / ਮੱਦ ਦਾ ਨਾਂ', align: 'left', width: 45 },
        { id: 'y1', header: historicalHeaders[0], align: 'right', type: 'currency', width: 22 },
        { id: 'y2', header: historicalHeaders[1], align: 'right', type: 'currency', width: 22 },
        { id: 'y3', header: historicalHeaders[2], align: 'right', type: 'currency', width: 22 },
        { id: 'q1', header: 'Q1 (Apr-Jun)', align: 'right', type: 'currency', width: 20 },
        { id: 'q2', header: 'Q2 (Jul-Sep)', align: 'right', type: 'currency', width: 20 },
        { id: 'q3', header: 'Q3 (Oct-Dec)', align: 'right', type: 'currency', width: 20 },
        { id: 'q1q2q3', header: 'Total (Q1-Q3)', align: 'right', type: 'currency', width: 22 },
        { id: 'q4', header: 'Q4 (Jan-Mar)', align: 'right', type: 'currency', width: 20 },
        { id: 'fyTotal', header: 'Full Year Est.', align: 'right', type: 'currency', width: 24 },
        { id: 'approved', header: 'Approved Budget', align: 'right', type: 'currency', width: 25 },
        { id: 'demand', header: 'Demand (Next FY)', align: 'right', type: 'currency', width: 26 },
      ];

      const rows: any[][] = [];

      // Income Section
      incomeHeads.forEach(h => {
        const c = computeRow(h);
        const name = langMode === 'pa' ? (h.punjabiName || h.englishName) : `${h.englishName}${h.punjabiName ? ' (' + h.punjabiName + ')' : ''}`;
        rows.push([name, c.y1, c.y2, c.y3, c.q1, c.q2, c.q3, c.q1q2q3, c.q4, c.fyTotal, c.approved, c.demand]);
      });
      rows.push(['SUBTOTAL: REVENUE & INCOME', incomeSum.y1, incomeSum.y2, incomeSum.y3, incomeSum.q1, incomeSum.q2, incomeSum.q3, incomeSum.q1q2q3, incomeSum.q4, incomeSum.fyTotal, incomeSum.approved, incomeSum.demand]);

      // PL Support Section
      if (plHeads.length > 0) {
        plHeads.forEach(h => {
          const c = computeRow(h);
          const name = langMode === 'pa' ? (h.punjabiName || h.englishName) : `${h.englishName}${h.punjabiName ? ' (' + h.punjabiName + ')' : ''}`;
          rows.push([name, c.y1, c.y2, c.y3, c.q1, c.q2, c.q3, c.q1q2q3, c.q4, c.fyTotal, c.approved, c.demand]);
        });
        rows.push(['SUBTOTAL: PROFIT & LOSS / SGPC SUPPORT', plSum.y1, plSum.y2, plSum.y3, plSum.q1, plSum.q2, plSum.q3, plSum.q1q2q3, plSum.q4, plSum.fyTotal, plSum.approved, plSum.demand]);
      }

      rows.push(['TOTAL REVENUE & RESOURCE INFLOW', totalIncomeAndPl.y1, totalIncomeAndPl.y2, totalIncomeAndPl.y3, totalIncomeAndPl.q1, totalIncomeAndPl.q2, totalIncomeAndPl.q3, totalIncomeAndPl.q1q2q3, totalIncomeAndPl.q4, totalIncomeAndPl.fyTotal, totalIncomeAndPl.approved, totalIncomeAndPl.demand]);

      // Expense Section
      expenseHeads.forEach(h => {
        const c = computeRow(h);
        const name = langMode === 'pa' ? (h.punjabiName || h.englishName) : `${h.englishName}${h.punjabiName ? ' (' + h.punjabiName + ')' : ''}`;
        rows.push([name, c.y1, c.y2, c.y3, c.q1, c.q2, c.q3, c.q1q2q3, c.q4, c.fyTotal, c.approved, c.demand]);
      });
      rows.push(['SUBTOTAL: INSTITUTIONAL EXPENDITURE', expenseSum.y1, expenseSum.y2, expenseSum.y3, expenseSum.q1, expenseSum.q2, expenseSum.q3, expenseSum.q1q2q3, expenseSum.q4, expenseSum.fyTotal, expenseSum.approved, expenseSum.demand]);

      const kpis: ReportKpi[] = [
        { label: 'Approved Budget', value: totalIncomeAndPl.approved, color: 'blue', rawNumber: totalIncomeAndPl.approved },
        { label: 'Demand Next FY', value: totalIncomeAndPl.demand, color: 'emerald', rawNumber: totalIncomeAndPl.demand },
        { label: 'Estimated Expenses', value: expenseSum.demand, color: 'rose', rawNumber: expenseSum.demand },
        { label: 'Estimated Surplus', value: surplus.demand, color: surplus.demand >= 0 ? 'emerald' : 'rose', rawNumber: surplus.demand },
      ];

      const payload: UniversalReportPayload = {
        metadata: {
          title: `ANNUAL BUDGET ESTIMATES & COMPARATIVE MATRIX (${budget.financialYear})`,
            reportTemplateId: 'budget_allocation',
          subtitle: `ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ • Status: ${budget.status.toUpperCase()} | Budget ID: ${budget.budgetId}`,
          category: 'Institutional Budget & Finance',
          branchName: budget.institutionName || budget.budgetHead || 'SGPC Central Directorate',
          sessionOrPeriod: `FY ${budget.financialYear}`,
          generatedDate: new Date().toLocaleDateString('en-IN'),
          includeQrCode: true,
          qrPayload: `https://sgpc-ledger.web.app/verify?type=BUDGET_AUDIT&branch=${encodeURIComponent(budget.institutionName || budget.budgetHead || '')}&fy=${budget.financialYear}&id=${budget.budgetId}&demand=${totalIncomeAndPl.demand}`,
          kpis,
          signatories: [
            { title: 'Prepared by: Bursar / Accountant', designation: 'Budget Formulation Cell' },
            { title: 'Checked by: Finance Committee', designation: 'Budget Scrutiny Division' },
            { title: 'Approved by: SGPC Directorate', designation: 'Apex Approving Authority' },
          ],
        },
        tableData: {
          columns,
          rows,
          totalsRow: ['ESTIMATED NET SURPLUS / (DEFICIT)', surplus.y1, surplus.y2, surplus.y3, surplus.q1, surplus.q2, surplus.q3, surplus.q1q2q3, surplus.q4, surplus.fyTotal, surplus.approved, surplus.demand],
        },
        filename: `SGPC_Budget_Report_${budget.financialYear}_${budget.budgetId}`,
        orientation: 'landscape',
      };

      await exportPdf(payload);
      toast({
        title: langMode === 'pa' ? 'ਪੀ.ਡੀ.ਐਫ਼ ਡਾਊਨਲੋਡ ਪੂਰਾ ਹੋਇਆ' : 'PDF Export Complete',
        description: langMode === 'pa' ? 'ਅਧਿਕਾਰਤ ਬਜਟ ਰਿਪੋਰਟ ਪੀ.ਡੀ.ਐਫ਼ ਡਾਊਨਲੋਡ ਹੋ ਗਈ ਹੈ।' : 'Generated official Budget Report PDF.'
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
          {h.punjabiName || h.englishName}
        </span>
      );
    }
    if (langMode === 'en') {
      return (
        <span>
          <span className="font-semibold text-slate-900">{h.englishName}</span>{' '}
          {h.punjabiName && <span className="text-[10px] text-slate-500 font-normal">({h.punjabiName})</span>}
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

  return (
    <div className="space-y-6">
      {/* Action Bar (Hidden in Print) */}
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

      {/* Official Report Document Body */}
      <Card className="border border-slate-300 dark:border-slate-700 shadow-md bg-white text-slate-900 print:border-none print:shadow-none print:m-0">
        <CardContent className="p-8 sm:p-12 space-y-6">
          {/* Official SGPC Institutional Header */}
          <div className="text-center space-y-2 border-b border-slate-300 pb-6">
            <div className="text-2xl font-serif font-black tracking-wider text-slate-950">
              ੴ ਵਾਹਿਗੁਰੂ ਜੀ ਕੀ ਫਤਹਿ॥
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
                {langMode === 'pa' ? 'ਵਿੱਤੀ ਸਾਲ:' : 'FINANCIAL YEAR:'}{' '}
                <strong className="text-slate-900">{useGurmukhiDigits ? toGurmukhiDigits(budget.financialYear) : budget.financialYear}</strong>
              </span>
              <span>•</span>
              <span>
                {langMode === 'pa' ? 'ਬਜਟ ਆਈ.ਡੀ:' : 'BUDGET ID:'}{' '}
                <strong className="text-slate-900">{budget.budgetId}</strong>
              </span>
              <span>•</span>
              <span>
                {langMode === 'pa' ? 'ਵਰਜਨ:' : 'VERSION:'}{' '}
                <strong className="text-slate-900">{budget.version}</strong>
              </span>
              <span>•</span>
              <span>
                {langMode === 'pa' ? 'ਸਥਿਤੀ:' : 'STATUS:'}{' '}
                <strong className="uppercase text-amber-800 font-bold">{budget.status}</strong>
              </span>
            </div>
          </div>

          {/* Unified Report Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse border border-slate-400">
              <thead>
                <tr className="bg-slate-200 text-slate-900 border-b border-slate-400">
                  <th className="border border-slate-400 p-2 text-center w-12">
                    {langMode === 'pa' ? 'ਲੜੀ' : langMode === 'bilingual' ? 'ਲੜੀ (S.No)' : 'S.No'}
                  </th>
                  <th className="border border-slate-400 p-2 text-left min-w-[220px]">
                    {langMode === 'pa'
                      ? 'ਨਾਮ ਖਾਤਾ'
                      : langMode === 'bilingual'
                      ? 'ਨਾਮ ਖਾਤਾ (Account Head)'
                      : 'Account Head'}
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-20">
                    {historicalHeaders[0]}
                    <span className="block text-[9px] font-normal text-slate-600">
                      {langMode === 'pa' ? 'ਅਸਲ' : 'Actual'}
                    </span>
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-20">
                    {historicalHeaders[1]}
                    <span className="block text-[9px] font-normal text-slate-600">
                      {langMode === 'pa' ? 'ਅਸਲ' : 'Actual'}
                    </span>
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-20">
                    {historicalHeaders[2]}
                    <span className="block text-[9px] font-normal text-slate-600">
                      {langMode === 'pa' ? 'ਅਸਲ' : 'Actual'}
                    </span>
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-20">
                    {langMode === 'pa' ? 'ਤਿਮਾਹੀ ੧' : 'Q1'}
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-20">
                    {langMode === 'pa' ? 'ਤਿਮਾਹੀ ੨' : 'Q2'}
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-20">
                    {langMode === 'pa' ? 'ਤਿਮਾਹੀ ੩' : 'Q3'}
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-24 font-bold bg-slate-300/60">
                    {langMode === 'pa' ? '੯ ਮਹੀਨੇ ਜੋੜ' : 'Q1+Q2+Q3'}
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-20">
                    {langMode === 'pa' ? 'ਤਿਮਾਹੀ ੪' : 'Q4'}
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-24 font-bold bg-slate-300/80">
                    {langMode === 'pa' ? 'ਸਾਲਾਨਾ ਕੁੱਲ' : `${budget.financialYear} Total`}
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-24 font-bold bg-amber-100/50">
                    {langMode === 'pa' ? 'ਪ੍ਰਵਾਨਿਤ ਬਜਟ' : 'Approved Budget'}
                  </th>
                  <th className="border border-slate-400 p-2 text-right w-24">
                    {langMode === 'pa' ? 'ਅਗਲੇ ਸਾਲ ਮੰਗ' : 'Demand Next Year'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {/* 1. INCOME SECTION */}
                <tr className="bg-blue-100/70 font-bold border-y border-slate-400">
                  <td colSpan={13} className="p-2 text-blue-950 uppercase tracking-wide">
                    {langMode === 'pa'
                      ? '੧. ਆਮਦਨ (INCOME)'
                      : langMode === 'bilingual'
                      ? '੧. ਆਮਦਨ (INCOME HEADS)'
                      : '1. INCOME HEADS'}
                  </td>
                </tr>
                {incomeHeads.map(h => {
                  const c = computeRow(h);
                  return (
                    <tr key={h.headId} className="border-b border-slate-300 hover:bg-slate-50 transition-colors">
                      <td className="border-r border-slate-300 p-1.5 text-center font-mono">
                        {formatSortOrder(h.sortOrder)}
                      </td>
                      <td className="border-r border-slate-300 p-1.5">
                        {renderHeadTitle(h)}
                      </td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.y1)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.y2)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.y3)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q1)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q2)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q3)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono font-bold bg-slate-100">{fmt(c.q1q2q3)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q4)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono font-bold bg-slate-100">{fmt(c.fyTotal)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono font-bold text-sky-900 bg-sky-50/50">{fmt(c.approved)}</td>
                      <td className="p-1.5 text-right font-mono">{fmt(c.demand)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-200/90 font-bold border-y-2 border-slate-400">
                  <td className="border-r border-slate-400 p-2 text-center"></td>
                  <td className="border-r border-slate-400 p-2 font-black">
                    {langMode === 'pa'
                      ? 'ਆਮਦਨ ਜੋੜ'
                      : langMode === 'bilingual'
                      ? 'ਆਮਦਨ ਜੋੜ (TOTAL INCOME)'
                      : 'TOTAL INCOME'}
                  </td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(incomeSum.y1)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(incomeSum.y2)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(incomeSum.y3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(incomeSum.q1)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(incomeSum.q2)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(incomeSum.q3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-slate-300/70">{fmt(incomeSum.q1q2q3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(incomeSum.q4)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-slate-300/90">{fmt(incomeSum.fyTotal)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-amber-100/60">{fmt(incomeSum.approved)}</td>
                  <td className="p-2 text-right font-mono font-bold">{fmt(incomeSum.demand)}</td>
                </tr>

                {/* 2. P/L SUPPORT SECTION */}
                <tr className="bg-amber-100/70 font-bold border-y border-slate-400">
                  <td colSpan={13} className="p-2 text-amber-950 uppercase tracking-wide">
                    {langMode === 'pa'
                      ? '੨. ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ (P/L)'
                      : langMode === 'bilingual'
                      ? '੨. ਵਿੱਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ (P/L SUPPORT FROM SGPC FUNDS)'
                      : '2. P/L FINANCIAL SUPPORT (FROM SGPC FUNDS)'}
                  </td>
                </tr>
                {plHeads.map(h => {
                  const c = computeRow(h);
                  return (
                    <tr key={h.headId} className="border-b border-slate-300 hover:bg-slate-50 transition-colors">
                      <td className="border-r border-slate-300 p-1.5 text-center font-mono">
                        {formatSortOrder(h.sortOrder)}
                      </td>
                      <td className="border-r border-slate-300 p-1.5">
                        {renderHeadTitle(h)}
                      </td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.y1)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.y2)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.y3)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q1)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q2)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q3)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono font-bold bg-slate-100">{fmt(c.q1q2q3)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q4)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono font-bold bg-slate-100">{fmt(c.fyTotal)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono font-bold text-sky-900 bg-sky-50/50">{fmt(c.approved)}</td>
                      <td className="p-1.5 text-right font-mono">{fmt(c.demand)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-200/90 font-bold border-y border-slate-400">
                  <td className="border-r border-slate-400 p-2 text-center"></td>
                  <td className="border-r border-slate-400 p-2 font-black">
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਵਿਤੀ ਸਹਾਇਤਾ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਫੰਡਾਂ ਵਿਚੋਂ (TOTAL P/L)'
                      : 'TOTAL FINANCIAL SUPPORT (P/L)'}
                  </td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(plSum.y1)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(plSum.y2)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(plSum.y3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(plSum.q1)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(plSum.q2)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(plSum.q3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-slate-300/70">{fmt(plSum.q1q2q3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(plSum.q4)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-slate-300/90">{fmt(plSum.fyTotal)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-amber-100/60">{fmt(plSum.approved)}</td>
                  <td className="p-2 text-right font-mono font-bold">{fmt(plSum.demand)}</td>
                </tr>

                {/* Combined Income + Support */}
                <tr className="bg-emerald-100/60 font-bold border-y-2 border-slate-500">
                  <td className="border-r border-slate-400 p-2 text-center"></td>
                  <td className="border-r border-slate-400 p-2 font-black text-emerald-950">
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ)'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਜੋੜ (ਆਮਦਨ + ਸਹਾਇਤਾ) / TOTAL (INCOME + SUPPORT)'
                      : 'TOTAL (INCOME + SUPPORT)'}
                  </td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(totalIncomeAndPl.y1)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(totalIncomeAndPl.y2)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(totalIncomeAndPl.y3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(totalIncomeAndPl.q1)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(totalIncomeAndPl.q2)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(totalIncomeAndPl.q3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-emerald-200/60">{fmt(totalIncomeAndPl.q1q2q3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(totalIncomeAndPl.q4)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-emerald-200/80">{fmt(totalIncomeAndPl.fyTotal)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-amber-100/60">{fmt(totalIncomeAndPl.approved)}</td>
                  <td className="p-2 text-right font-mono font-bold">{fmt(totalIncomeAndPl.demand)}</td>
                </tr>

                {/* 3. EXPENSE SECTION */}
                <tr className="bg-rose-100/70 font-bold border-y border-slate-400">
                  <td colSpan={13} className="p-2 text-rose-950 uppercase tracking-wide">
                    {langMode === 'pa'
                      ? '੩. ਖ਼ਰਚੇ (EXPENDITURE — ੬੧ ਮੱਦਾਂ)'
                      : langMode === 'bilingual'
                      ? '੩. ਖ਼ਰਚੇ (EXPENDITURE — 61 HEADS)'
                      : '3. EXPENDITURE (61 OPERATING HEADS)'}
                  </td>
                </tr>
                {expenseHeads.map(h => {
                  const c = computeRow(h);
                  return (
                    <tr key={h.headId} className="border-b border-slate-300 hover:bg-slate-50 transition-colors">
                      <td className="border-r border-slate-300 p-1.5 text-center font-mono">
                        {formatSortOrder(h.sortOrder)}
                      </td>
                      <td className="border-r border-slate-300 p-1.5">
                        {renderHeadTitle(h)}
                      </td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.y1)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.y2)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.y3)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q1)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q2)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q3)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono font-bold bg-slate-100">{fmt(c.q1q2q3)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono">{fmt(c.q4)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono font-bold bg-slate-100">{fmt(c.fyTotal)}</td>
                      <td className="border-r border-slate-300 p-1.5 text-right font-mono font-bold text-sky-900 bg-sky-50/50">{fmt(c.approved)}</td>
                      <td className="p-1.5 text-right font-mono">{fmt(c.demand)}</td>
                    </tr>
                  );
                })}
                <tr className="bg-slate-200/90 font-bold border-y-2 border-slate-400">
                  <td className="border-r border-slate-400 p-2 text-center"></td>
                  <td className="border-r border-slate-400 p-2 font-black">
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਖ਼ਰਚਾ ਜੋੜ (TOTAL EXPENDITURE)'
                      : 'TOTAL EXPENDITURE'}
                  </td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(expenseSum.y1)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(expenseSum.y2)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(expenseSum.y3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(expenseSum.q1)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(expenseSum.q2)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(expenseSum.q3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-slate-300/70">{fmt(expenseSum.q1q2q3)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono">{fmt(expenseSum.q4)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-slate-300/90">{fmt(expenseSum.fyTotal)}</td>
                  <td className="border-r border-slate-400 p-2 text-right font-mono font-black bg-amber-100/60">{fmt(expenseSum.approved)}</td>
                  <td className="p-2 text-right font-mono font-bold">{fmt(expenseSum.demand)}</td>
                </tr>

                {/* Surplus Row */}
                <tr className="bg-amber-50 font-bold border-b border-slate-300">
                  <td className="border-r border-slate-300 p-2 text-center"></td>
                  <td className="border-r border-slate-300 p-2 text-amber-900 font-bold">
                    {langMode === 'pa'
                      ? 'ਬੱਚਤ (ਕੁੱਲ ਬੱਚਤ)'
                      : langMode === 'bilingual'
                      ? 'ਬੱਚਤ (SURPLUS) / ਘਾਟਾ (DEFICIT)'
                      : 'SURPLUS / NET SAVINGS'}
                  </td>
                  <td className="border-r border-slate-300 p-2 text-right font-mono">{fmt(surplus.y1)}</td>
                  <td className="border-r border-slate-300 p-2 text-right font-mono">{fmt(surplus.y2)}</td>
                  <td className="border-r border-slate-300 p-2 text-right font-mono">{fmt(surplus.y3)}</td>
                  <td className="border-r border-slate-300 p-2 text-right font-mono">{fmt(surplus.q1)}</td>
                  <td className="border-r border-slate-300 p-2 text-right font-mono">{fmt(surplus.q2)}</td>
                  <td className="border-r border-slate-300 p-2 text-right font-mono">{fmt(surplus.q3)}</td>
                  <td className="border-r border-slate-300 p-2 text-right font-mono font-bold">{fmt(surplus.q1q2q3)}</td>
                  <td className="border-r border-slate-300 p-2 text-right font-mono">{fmt(surplus.q4)}</td>
                  <td className="border-r border-slate-300 p-2 text-right font-mono font-bold">{fmt(surplus.fyTotal)}</td>
                  <td className="border-r border-slate-300 p-2 text-right font-mono font-bold bg-amber-100/40">{fmt(surplus.approved)}</td>
                  <td className="p-2 text-right font-mono">{fmt(surplus.demand)}</td>
                </tr>

                {/* Grand Total Balanced Row */}
                <tr className="bg-slate-300/90 font-black border-t-2 border-slate-500">
                  <td className="border-r border-slate-400 p-2.5 text-center"></td>
                  <td className="border-r border-slate-400 p-2.5 font-black text-slate-950">
                    {langMode === 'pa'
                      ? 'ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ'
                      : langMode === 'bilingual'
                      ? 'ਕੁੱਲ ਸੰਤੁਲਿਤ ਜੋੜ (GRAND TOTAL BALANCED)'
                      : 'GRAND TOTAL BALANCED'}
                  </td>
                  <td className="border-r border-slate-400 p-2.5 text-right font-mono">{fmt(totalIncomeAndPl.y1)}</td>
                  <td className="border-r border-slate-400 p-2.5 text-right font-mono">{fmt(totalIncomeAndPl.y2)}</td>
                  <td className="border-r border-slate-400 p-2.5 text-right font-mono">{fmt(totalIncomeAndPl.y3)}</td>
                  <td className="border-r border-slate-400 p-2.5 text-right font-mono">{fmt(totalIncomeAndPl.q1)}</td>
                  <td className="border-r border-slate-400 p-2.5 text-right font-mono">{fmt(totalIncomeAndPl.q2)}</td>
                  <td className="border-r border-slate-400 p-2.5 text-right font-mono">{fmt(totalIncomeAndPl.q3)}</td>
                  <td className="border-r border-slate-400 p-2.5 text-right font-mono font-black">{fmt(totalIncomeAndPl.q1q2q3)}</td>
                  <td className="border-r border-slate-400 p-2.5 text-right font-mono">{fmt(totalIncomeAndPl.q4)}</td>
                  <td className="border-r border-slate-400 p-2.5 text-right font-mono font-black">{fmt(totalIncomeAndPl.fyTotal)}</td>
                  <td className="border-r border-slate-400 p-2.5 text-right font-mono font-black bg-amber-200/60">{fmt(totalIncomeAndPl.approved)}</td>
                  <td className="p-2.5 text-right font-mono font-bold">{fmt(totalIncomeAndPl.demand)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Official SGPC Signature Certification Block */}
          <div className="pt-12 grid grid-cols-2 md:grid-cols-4 gap-6 text-center text-xs text-slate-600 border-t border-slate-300 mt-12">
            <div className="space-y-8">
              <div className="border-b border-slate-400 pb-1 font-semibold text-slate-850">
                {budget.preparedBy || 'Accounts Officer'}
              </div>
              <p className="text-[11px] font-bold text-slate-700">
                {langMode === 'pa'
                  ? 'ਤਿਆਰ ਕਰਤਾ (ਲੇਖਾਕਾਰ)'
                  : langMode === 'bilingual'
                  ? 'ਤਿਆਰ ਕਰਤਾ / Prepared By'
                  : 'Prepared By (Accountant)'}
              </p>
            </div>

            <div className="space-y-8">
              <div className="border-b border-slate-400 pb-1 font-semibold text-slate-850">
                Principal / Incharge / Manager
              </div>
              <p className="text-[11px] font-bold text-slate-700">
                {langMode === 'pa'
                  ? 'ਪੜਤਾਲ ਕਰਤਾ (ਪ੍ਰਿੰਸੀਪਲ / ਮੈਨੇਜਰ)'
                  : langMode === 'bilingual'
                  ? 'ਪੜਤਾਲ ਕਰਤਾ / Verified By'
                  : 'Verified By (Principal / Manager)'}
              </p>
            </div>

            <div className="space-y-8">
              <div className="border-b border-slate-400 pb-1 font-semibold text-slate-850">
                SGPC Internal Audit Wing
              </div>
              <p className="text-[11px] font-bold text-slate-700">
                {langMode === 'pa'
                  ? 'ਆਡਿਟ ਸ਼ਾਖਾ (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ)'
                  : langMode === 'bilingual'
                  ? 'ਆਡਿਟ ਸ਼ਾਖਾ / Internal Audit Wing'
                  : 'Audited By (Internal Audit)'}
              </p>
            </div>

            <div className="space-y-8">
              <div className="border-b border-slate-400 pb-1 font-semibold text-slate-850">
                {budget.approvedBy || 'Director / Secretary, SGPC'}
              </div>
              <p className="text-[11px] font-bold text-slate-700">
                {langMode === 'pa'
                  ? 'ਪ੍ਰਵਾਨਗੀ (ਡਾਇਰੈਕਟਰ / ਸਕੱਤਰ ਸਾਹਿਬ)'
                  : langMode === 'bilingual'
                  ? 'ਪ੍ਰਵਾਨਗੀ / Approved By (SGPC)'
                  : 'Approved By (Secretary / President)'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
