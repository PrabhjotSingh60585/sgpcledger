'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import { useData } from '@/context/data-context';
import { useFinancialYear } from '@/context/financial-year-context';
import { getStoredDayBook } from '@/lib/accounts-store';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import {
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  FileSpreadsheet,
  Printer,
  Calendar,
  Layers,
  Search,
  Filter,
  CheckCircle2,
  Building2,
  Receipt,
  ShoppingCart,
  Coins,
  ShieldCheck,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  FileText
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { resolveAuthenticatedBranchName, useReportContext } from '@/lib/reporting';
import type { UniversalReportPayload, ReportColumn, ReportKpi, ExcelSheetDefinition } from '@/lib/reporting';
import {
  buildIntegratedFinancialLedger,
  computeIncomeAndExpenditureStatement,
  FinancialTransaction,
  getFiscalYear,
  isFiscalYearMatch,
} from '@/lib/financial-integration';
import { useTallyErpMappings } from '@/hooks/use-tally-erp-mappings';
import { TallyErpReconciliationBridge } from '@/components/accounts/tally-erp-reconciliation-bridge';
import { getSuppressedErpTransactionIds } from '@/lib/tally-erp-bridge';
import { inrRoundedFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


export function IncomeExpenditureStatement() {
  const { toast } = useToast();
  const { exportPdf, exportExcel } = useReportContext();
  const {
    studentReceipts,
    donations,
    golakCounts,
    purchaseOrders,
    expenses,
    bills,
    advances,
    salaries,
    employees,
    fiscalBudgets,
    parties,
    branches,
    currentBranchId,
    currentUserProfile,
    currentUserRole,
    isSuperAdmin,
  } = useData();

  // DataContextType has no `isAdmin` flag — derive per app-wide convention
  const isAdmin = currentUserRole === 'admin';

  const { selectedFinancialYear: selectedFiscalYear, setSelectedFinancialYear: setSelectedFiscalYear } = useFinancialYear();
  const [tallyDayBookEntries, setTallyDayBookEntries] = useState<ReturnType<typeof getStoredDayBook>>([]);

  // Keep the statement synchronized with same-tab Tally imports and other tabs.
  useEffect(() => {
    const refreshDayBook = () => setTallyDayBookEntries(getStoredDayBook());
    refreshDayBook();
    window.addEventListener('sgpc:daybook-updated', refreshDayBook);
    window.addEventListener('storage', refreshDayBook);
    return () => {
      window.removeEventListener('sgpc:daybook-updated', refreshDayBook);
      window.removeEventListener('storage', refreshDayBook);
    };
  }, []);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState<string>(currentBranchId || 'ALL');
  const [auditSearchQuery, setAuditSearchQuery] = useState('');
  const [auditTypeFilter, setAuditTypeFilter] = useState<'all' | 'income' | 'expenditure'>('all');
  const [auditSourceFilter, setAuditSourceFilter] = useState<string>('all');
  const [transactionSourceFilter, setTransactionSourceFilter] = useState<'all' | 'account_management' | 'tally' | 'other_modules'>('all');
  const tallyErpMappings = useTallyErpMappings();

  // Build unified non-duplicated financial ledger
  const { allTransactions } = useMemo(() => {
    return buildIntegratedFinancialLedger({
      studentReceipts,
      donations,
      golakCounts,
      purchaseOrders,
      expenses,
      bills,
      advances,
      salaries,
      employees,
      fiscalBudgets,
      parties,
      dayBookEntries: tallyDayBookEntries,
      tallyErpMappings,
      includeReconciledPairs: true,
      branchId: selectedBranchId !== 'ALL' ? selectedBranchId : null,
    });
  }, [
    studentReceipts,
    donations,
    golakCounts,
    purchaseOrders,
    expenses,
    bills,
    advances,
    salaries,
    employees,
    fiscalBudgets,
    parties,
    tallyDayBookEntries,
    tallyErpMappings,
    selectedBranchId,
  ]);

  // Confirmed Tally↔ERP links keep the Tally accounting row and suppress only
  // its paired ERP mirror. Exact reference/date/amount matches are automatic;
  // fuzzy candidates require an explicit user confirmation in the bridge.
  const suppressedErpTransactionIds = useMemo(
    () => getSuppressedErpTransactionIds(allTransactions, tallyErpMappings),
    [allTransactions, tallyErpMappings]
  );

  // Apply source and duplicate scopes before computing any KPI, category,
  // month, quarter, export or audit total.
  const sourceFilteredTransactions = useMemo(() => allTransactions.filter((transaction) => {
    if (transaction.source !== 'day_book' && suppressedErpTransactionIds.has(transaction.id)) return false;
    const isAccountManagement = transaction.source === 'day_book';
    if (transactionSourceFilter === 'account_management') return isAccountManagement;
    if (transactionSourceFilter === 'tally') return isAccountManagement && transaction.accountingSource === 'TALLY';
    if (transactionSourceFilter === 'other_modules') return !isAccountManagement;
    return true;
  }), [allTransactions, transactionSourceFilter, suppressedErpTransactionIds]);

  const dateFilteredTransactions = useMemo(() => sourceFilteredTransactions.filter((transaction) =>
    (!dateFrom || transaction.date >= dateFrom) && (!dateTo || transaction.date <= dateTo)
  ), [sourceFilteredTransactions, dateFrom, dateTo]);
  const dateFilteredIncome = useMemo(() => dateFilteredTransactions.filter((transaction) =>
    transaction.type === 'income'
  ), [dateFilteredTransactions]);
  const dateFilteredExpenditure = useMemo(() => dateFilteredTransactions.filter((transaction) =>
    transaction.type === 'expenditure'
  ), [dateFilteredTransactions]);

  // Compute Income & Expenditure summary for the selected period
  const statement = useMemo(() => {
    return computeIncomeAndExpenditureStatement(dateFilteredTransactions, selectedFiscalYear, selectedPeriod);
  }, [dateFilteredTransactions, selectedFiscalYear, selectedPeriod]);
  const statementDateLabel = dateFrom || dateTo ? `${dateFrom || 'Start'} to ${dateTo || 'Today'}` : statement.periodLabel;

  // Fiscal-year dropdown options: current FY + two prior (derived, not hardcoded)
  const fiscalYearOptions = useMemo(() => {
    const currentStart = parseInt(getFiscalYear().split('-')[0], 10) || new Date().getFullYear();
    return [{ value: 'ALL', label: 'All Financial Years (Total)' }, ...Array.from({ length: 12 }, (_, offset) => offset).map(offset => {
      const startYear = currentStart - offset;
      const value = `${startYear}-${startYear + 1}`;
      const suffix = offset === 0 ? ' (Active)' : offset === 1 ? ' (Prior)' : ' (Archive)';
      return { value, label: `${value}${suffix}` };
    })];
  }, []);

  // Month options follow the selected fiscal year (Apr -> Mar)
  const fiscalMonthOptions = useMemo(() => {
    const startYear = parseInt(selectedFiscalYear.split('-')[0], 10) || new Date().getFullYear();
    const endYear = startYear + 1;
    const monthDefs: Array<[string, string]> = [
      ['04', 'April'], ['05', 'May'], ['06', 'June'], ['07', 'July'], ['08', 'August'], ['09', 'September'],
      ['10', 'October'], ['11', 'November'], ['12', 'December'], ['01', 'January'], ['02', 'February'], ['03', 'March'],
    ];
    return monthDefs.map(([key, name]) => {
      const year = key === '01' || key === '02' || key === '03' ? endYear : startYear;
      return { value: `${year}-${key}`, label: `${name} ${year}` };
    });
  }, [selectedFiscalYear]);

  // Reset a month filter that no longer belongs to the chosen fiscal year
  const handleFiscalYearChange = (value: string) => {
    setSelectedFiscalYear(value);
    if (value === 'ALL') {
      setSelectedPeriod('all');
      return;
    }
    const [periodYear, periodMonth] = selectedPeriod.split('-');
    if (/^\d{4}$/.test(periodYear) && periodMonth) {
      const startYear = parseInt(value.split('-')[0], 10);
      const belongs =
        periodMonth === '01' || periodMonth === '02' || periodMonth === '03'
          ? parseInt(periodYear, 10) === startYear + 1
          : parseInt(periodYear, 10) === startYear;
      if (!belongs) setSelectedPeriod('all');
    }
  };

  // Period wise monthly breakdown
  const monthlyBreakdown = useMemo(() => {
    const months = [
      { key: '04', name: 'April' },
      { key: '05', name: 'May' },
      { key: '06', name: 'June' },
      { key: '07', name: 'July' },
      { key: '08', name: 'August' },
      { key: '09', name: 'September' },
      { key: '10', name: 'October' },
      { key: '11', name: 'November' },
      { key: '12', name: 'December' },
      { key: '01', name: 'January' },
      { key: '02', name: 'February' },
      { key: '03', name: 'March' },
    ];

    const fyParts = selectedFiscalYear.split('-');
    const startYear = parseInt(fyParts[0], 10) || new Date().getFullYear();
    const endYear = parseInt(fyParts[1], 10) || 2027;

    return months.map(m => {
      const year = ['01', '02', '03'].includes(m.key) ? endYear : startYear;
      const monthKey = `${year}-${m.key}`;

      const mIncome = dateFilteredIncome
        .filter(t => selectedFiscalYear === 'ALL' ? t.date.slice(5, 7) === m.key : isFiscalYearMatch(t.fiscalYear, selectedFiscalYear) && t.monthKey === monthKey)
        .reduce((sum, t) => sum + t.amount, 0);

      const mExpense = dateFilteredExpenditure
        .filter(t => selectedFiscalYear === 'ALL' ? t.date.slice(5, 7) === m.key : isFiscalYearMatch(t.fiscalYear, selectedFiscalYear) && t.monthKey === monthKey)
        .reduce((sum, t) => sum + t.amount, 0);

      const mNet = mIncome - mExpense;

      return {
        monthKey,
        monthName: `${m.name} ${year}`,
        income: mIncome,
        expenditure: mExpense,
        netSurplus: mNet,
      };
    });
  }, [dateFilteredIncome, dateFilteredExpenditure, selectedFiscalYear]);

  // Quarterly breakdown
  const quarterlyBreakdown = useMemo(() => {
    const quarters: Array<{ quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4'; name: string }> = [
      { quarter: 'Q1', name: 'Q1 (Apr - Jun)' },
      { quarter: 'Q2', name: 'Q2 (Jul - Sep)' },
      { quarter: 'Q3', name: 'Q3 (Oct - Dec)' },
      { quarter: 'Q4', name: 'Q4 (Jan - Mar)' },
    ];

    return quarters.map(q => {
      const qIncome = dateFilteredIncome
        .filter(t => (selectedFiscalYear === 'ALL' || isFiscalYearMatch(t.fiscalYear, selectedFiscalYear)) && t.quarter === q.quarter)
        .reduce((sum, t) => sum + t.amount, 0);

      const qExpense = dateFilteredExpenditure
        .filter(t => (selectedFiscalYear === 'ALL' || isFiscalYearMatch(t.fiscalYear, selectedFiscalYear)) && t.quarter === q.quarter)
        .reduce((sum, t) => sum + t.amount, 0);

      return {
        quarter: q.quarter,
        name: q.name,
        income: qIncome,
        expenditure: qExpense,
        netSurplus: qIncome - qExpense,
      };
    });
  }, [dateFilteredIncome, dateFilteredExpenditure, selectedFiscalYear]);

  // Filtered audit transactions
  const filteredAuditTransactions = useMemo(() => {
    return statement.transactions.filter(t => {
      if (auditTypeFilter !== 'all' && t.type !== auditTypeFilter) return false;
      if (auditSourceFilter !== 'all' && t.source !== auditSourceFilter) return false;
      if (auditSearchQuery.trim()) {
        const q = auditSearchQuery.toLowerCase();
        return (
          t.particulars.toLowerCase().includes(q) ||
          t.referenceNo.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.paymentMode.toLowerCase().includes(q) ||
          (t.budgetHeadName && t.budgetHeadName.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [statement.transactions, auditTypeFilter, auditSourceFilter, auditSearchQuery]);

  const getTransactionEvidence = (transaction: FinancialTransaction) => {
    if (transaction.source !== 'expense') return [];
    const linkedBillIds = new Set<string>(Array.isArray(transaction.rawEntity?.billIds) ? transaction.rawEntity.billIds : []);
    const linkedBills = (bills || []).filter(bill => bill.expenseId === transaction.linkedEntityId || linkedBillIds.has(bill.id));
    const directEvidence = ['billProofUrl', 'proofUrl', 'receiptUrl']
      .map(key => transaction.rawEntity?.[key])
      .filter((url): url is string => typeof url === 'string' && url.length > 0)
      .map((url, index) => ({ id: url, url, fileName: `Expense evidence ${index + 1}` }));
    const billEvidence = linkedBills.flatMap(bill => [
      bill,
      ...(Array.isArray(bill.supportingDocuments) ? bill.supportingDocuments : []),
    ]);
    return Array.from(new Map([...billEvidence, ...directEvidence].map(document => [document.url, document])).values());
  };

  const resolvedBranch = useMemo(() => {
    return resolveAuthenticatedBranchName(
      currentUserProfile,
      branches,
      selectedBranchId !== 'ALL' ? selectedBranchId : currentBranchId
    );
  }, [currentUserProfile, branches, selectedBranchId, currentBranchId]);

  const resolvedBranchName = resolvedBranch.name;

  // Handle Export to Excel
  const handleExportExcel = async () => {
    try {
      const summaryColumns: ReportColumn[] = [
        { id: 'type', header: 'Account Classification', align: 'left' },
        { id: 'category', header: 'Category / Budget Head', align: 'left' },
        { id: 'count', header: 'Voucher / Tx Count', align: 'center', type: 'number' },
        { id: 'share', header: 'Revenue / Expense Share (%)', align: 'center' },
        { id: 'amount', header: 'Realized Volume (INR)', align: 'right', type: 'currency' },
      ];

      const summaryRows: any[][] = [
        ...statement.incomeCategories.map(c => ['INCOME', c.category, c.transactionCount, `${c.percentage}%`, c.amount]),
        ['SUBTOTAL', 'Total Income & Revenue', statement.incomeCategories.reduce((s, c) => s + c.transactionCount, 0), '100%', statement.totalIncome],
        ...statement.expenditureCategories.map(c => ['EXPENDITURE', c.category, c.transactionCount, `${c.percentage}%`, c.amount]),
        ['SUBTOTAL', 'Total Institutional Expenditure', statement.expenditureCategories.reduce((s, c) => s + c.transactionCount, 0), '100%', statement.totalExpenditure],
      ];

      const periodColumns: ReportColumn[] = [
        { id: 'period', header: 'Financial Period', align: 'left' },
        { id: 'income', header: 'Income (INR)', align: 'right', type: 'currency' },
        { id: 'expenditure', header: 'Expenditure (INR)', align: 'right', type: 'currency' },
        { id: 'netSurplus', header: 'Net Operational Surplus / (Deficit) (INR)', align: 'right', type: 'currency' },
      ];

      const quarterlySheetRows = quarterlyBreakdown.map(q => [q.name, q.income, q.expenditure, q.netSurplus]);
      const monthlySheetRows = monthlyBreakdown.map(m => [m.monthName, m.income, m.expenditure, m.netSurplus]);

      const auditColumns: ReportColumn[] = [
        { id: 'date', header: 'Date', align: 'center', type: 'date' },
        { id: 'type', header: 'Type', align: 'center' },
        { id: 'source', header: 'Stream', align: 'left' },
        { id: 'referenceNo', header: 'Voucher / Ref No', align: 'center' },
        { id: 'particulars', header: 'Description / Narration', align: 'left' },
        { id: 'head', header: 'Budget Head / Category', align: 'left' },
        { id: 'paymentMode', header: 'Mode', align: 'center' },
        { id: 'evidence', header: 'Bill Evidence URLs', align: 'left' },
        { id: 'amount', header: 'Amount (INR)', align: 'right', type: 'currency' },
        { id: 'status', header: 'Status', align: 'center' },
      ];

      const auditSheetRows = filteredAuditTransactions.map(t => [
        t.date,
        t.type.toUpperCase(),
        t.source.replace('_', ' ').toUpperCase(),
        t.referenceNo,
        t.particulars,
        t.budgetHeadName || t.category,
        t.paymentMode,
        getTransactionEvidence(t).map(document => document.url).join(' | ') || (t.source === 'expense' ? 'No evidence attached' : ''),
        t.amount,
        t.status,
      ]);

      const additionalSheets: ExcelSheetDefinition[] = [
        {
          name: 'Periodic_Breakdown',
          title: 'QUARTERLY & MONTHLY PROGRESSION',
          subtitle: `Session FY ${selectedFiscalYear} | Branch: ${resolvedBranchName}`,
          columns: periodColumns,
          rows: [...quarterlySheetRows, ['', '', '', ''], ...monthlySheetRows],
          freezeHeader: true,
          enableFilters: true,
        },
        {
          name: 'Audit_Transactions',
          title: 'TRANSACTION AUDIT TRAIL',
          subtitle: `Session FY ${selectedFiscalYear} | ${filteredAuditTransactions.length} Filtered Entries`,
          columns: auditColumns,
          rows: auditSheetRows,
          freezeHeader: true,
          enableFilters: true,
        },
      ];

      const kpis: ReportKpi[] = [
        { label: 'Total Revenue', value: statement.totalIncome, color: 'emerald', rawNumber: statement.totalIncome },
        { label: 'Total Expenditure', value: statement.totalExpenditure, color: 'rose', rawNumber: statement.totalExpenditure },
        { label: 'Net Surplus / Deficit', value: statement.netSurplus, color: statement.netSurplus >= 0 ? 'emerald' : 'rose', rawNumber: statement.netSurplus },
        { label: 'Operating Margin', value: `${statement.totalIncome > 0 ? ((statement.netSurplus / statement.totalIncome) * 100).toFixed(1) + '%' : '0%'}`, color: 'blue' },
      ];

      const payload: UniversalReportPayload = {
        metadata: {
          title: 'Income & Expenditure (Profit & Loss)',
          subtitle: `Financial Performance & Institutional Ledger Summary | Period: ${statement.periodLabel}`,
          category: 'Institutional Accounts',
          branchName: resolvedBranchName,
          sessionOrPeriod: `FY ${selectedFiscalYear}`,
          dateRange: statementDateLabel,
          generatedDate: new Date().toLocaleDateString('en-IN'),
          includeQrCode: true,
          qrPayload: `https://sgpc-ledger.web.app/verify?type=PL_AUDIT&branch=${encodeURIComponent(resolvedBranchName)}&fy=${selectedFiscalYear}&income=${statement.totalIncome}&expense=${statement.totalExpenditure}&surplus=${statement.netSurplus}`,
          kpis,
          signatories: [
            { title: 'Accountant / Bursar', designation: 'Accounts Directorate' },
            { title: 'Auditor / Superintendent', designation: 'Audit Section' },
            { title: 'Secretary Education / Director', designation: 'SGPC Ledger Central Office' },
          ],
        },
        tableData: {
          columns: summaryColumns,
          rows: summaryRows,
          totalsRow: ['NET OPERATIONAL SURPLUS / (DEFICIT)', statement.netSurplus >= 0 ? 'Net Operating Surplus' : 'Net Operating Deficit', '', '', statement.netSurplus],
        },
        filename: `Profit_Loss_Statement_${selectedFiscalYear}_${selectedPeriod}`,
        orientation: 'portrait',
        additionalSheets,
      };

      await exportExcel(payload);

      toast({
        title: 'Excel Export Complete 🟢',
        description: 'Comprehensive Profit & Loss workbook with multi-sheet audit details downloaded.',
      });
    } catch (err: unknown) {
      toast({
        title: 'Export Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not export Excel file.',
        variant: 'destructive',
      });
    }
  };

  // Handle Export to PDF
  const handleExportPDF = async () => {
    try {
      const columns: ReportColumn[] = [
        { id: 'type', header: 'Section', align: 'left', width: 22 },
        { id: 'category', header: 'Accounting Head / Category', align: 'left', width: 45 },
        { id: 'count', header: 'Tx Count', align: 'center', width: 15 },
        { id: 'share', header: 'Share (%)', align: 'center', width: 18 },
        { id: 'amount', header: 'Amount (INR)', align: 'right', type: 'currency', width: 28 },
      ];

      const rows: any[][] = [
        ...statement.incomeCategories.map(c => ['INCOME', c.category, c.transactionCount, `${c.percentage}%`, c.amount]),
        ['SUBTOTAL', 'Total Revenue & Fee Realization', statement.incomeCategories.reduce((s, c) => s + c.transactionCount, 0), '100%', statement.totalIncome],
        ...statement.expenditureCategories.map(c => ['EXPENDITURE', c.category, c.transactionCount, `${c.percentage}%`, c.amount]),
        ['SUBTOTAL', 'Total Operational & Payroll Expenditure', statement.expenditureCategories.reduce((s, c) => s + c.transactionCount, 0), '100%', statement.totalExpenditure],
      ];

      const kpis: ReportKpi[] = [
        { label: 'Total Revenue', value: statement.totalIncome, color: 'emerald', rawNumber: statement.totalIncome },
        { label: 'Total Expenditure', value: statement.totalExpenditure, color: 'rose', rawNumber: statement.totalExpenditure },
        { label: 'Net Surplus / (Deficit)', value: statement.netSurplus, color: statement.netSurplus >= 0 ? 'emerald' : 'rose', rawNumber: statement.netSurplus },
        { label: 'Margin', value: `${statement.totalIncome > 0 ? ((statement.netSurplus / statement.totalIncome) * 100).toFixed(1) + '%' : '0%'}`, color: 'amber' },
      ];

      const payload: UniversalReportPayload = {
        metadata: {
          title: 'PROFIT & LOSS / INCOME & EXPENDITURE STATEMENT',
          subtitle: `Verified Institutional Financial Statement | Period: ${statement.periodLabel}`,
          category: 'Institutional Accounts',
          branchName: resolvedBranchName,
          sessionOrPeriod: `FY ${selectedFiscalYear}`,
          dateRange: statementDateLabel,
          generatedDate: new Date().toLocaleDateString('en-IN'),
          includeQrCode: true,
          qrPayload: `https://sgpc-ledger.web.app/verify?type=PL_AUDIT&branch=${encodeURIComponent(resolvedBranchName)}&fy=${selectedFiscalYear}&income=${statement.totalIncome}&expense=${statement.totalExpenditure}&surplus=${statement.netSurplus}`,
          kpis,
          signatories: [
            { title: 'Accountant / Bursar', designation: 'Accounts Directorate' },
            { title: 'Auditor / Superintendent', designation: 'Audit Section' },
            { title: 'Secretary Education / Director', designation: 'SGPC Ledger Central Office' },
          ],
        },
        tableData: {
          columns,
          rows,
          totalsRow: ['NET OPERATIONAL SURPLUS / (DEFICIT)', statement.netSurplus >= 0 ? 'Net Operating Surplus' : 'Net Operating Deficit', '', '', statement.netSurplus],
        },
        filename: `Profit_Loss_Statement_${selectedFiscalYear}_${selectedPeriod}`,
        orientation: 'portrait',
      };

      await exportPdf(payload);

      toast({
        title: 'PDF Export Complete 🟢',
        description: 'Official SGPC Ledger Profit & Loss statement saved with institutional headers and signatures.',
      });
    } catch (err: unknown) {
      toast({
        title: 'Export Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not export PDF statement.',
        variant: 'destructive',
      });
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* CONTROL & FILTER BAR */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-5 rounded-3xl bg-white border border-slate-200/80 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          {/* Fiscal Year */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
              ਵਿੱਤੀ ਵਰ੍ਹਾ • Fiscal Year
            </label>
            <Select value={selectedFiscalYear} onValueChange={handleFiscalYearChange}>
              <SelectTrigger className="h-10 w-36 rounded-xl font-black text-xs bg-slate-50 border-slate-300">
                <SelectValue placeholder="Fiscal Year" />
              </SelectTrigger>
              <SelectContent>
                {fiscalYearOptions.map(option => (
                  <SelectItem key={option.value} value={option.value} className="font-bold text-xs">
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Period Selector */}
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
              ਸਮਾਂ-ਸੀਮਾ • Period Filter
            </label>
            <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
              <SelectTrigger className="h-10 w-44 rounded-xl font-black text-xs bg-slate-50 border-slate-300">
                <SelectValue placeholder="Period" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="font-bold text-xs">Full Financial Year</SelectItem>
                <SelectItem value="Q1" className="font-bold text-xs">Q1 (April - June)</SelectItem>
                <SelectItem value="Q2" className="font-bold text-xs">Q2 (July - September)</SelectItem>
                <SelectItem value="Q3" className="font-bold text-xs">Q3 (October - December)</SelectItem>
                <SelectItem value="Q4" className="font-bold text-xs">Q4 (January - March)</SelectItem>
                {fiscalMonthOptions.map(option => (
                  <SelectItem key={option.value} value={option.value} className="font-bold text-xs">
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <label htmlFor="income-report-from" className="text-[10px] font-black uppercase text-slate-500 tracking-wider">From Date</label>
            <Input id="income-report-from" type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} className="h-10 w-40 rounded-xl text-xs bg-slate-50 border-slate-300" />
          </div>
          <div className="space-y-1">
            <label htmlFor="income-report-to" className="text-[10px] font-black uppercase text-slate-500 tracking-wider">To Date</label>
            <Input id="income-report-to" type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} className="h-10 w-40 rounded-xl text-xs bg-slate-50 border-slate-300" />
          </div>
          {(dateFrom || dateTo) && <Button variant="ghost" size="sm" className="mt-4 h-9" onClick={() => { setDateFrom(''); setDateTo(''); }}>Clear Dates</Button>}

          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
              Transaction Source
            </label>
            <Select value={transactionSourceFilter} onValueChange={(value: any) => setTransactionSourceFilter(value)}>
              <SelectTrigger className="h-10 w-48 rounded-xl font-black text-xs bg-slate-50 border-slate-300">
                <SelectValue placeholder="All Sources" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="font-bold text-xs">All Sources</SelectItem>
                <SelectItem value="account_management" className="font-bold text-xs">Account Management Only</SelectItem>
                <SelectItem value="tally" className="font-bold text-xs">Tally Imported Only</SelectItem>
                <SelectItem value="other_modules" className="font-bold text-xs">Other ERP Modules</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Branch Filter (if Admin/SuperAdmin) */}
          {(isAdmin || isSuperAdmin) && (
            <div className="space-y-1">
              <label className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
                ਸ਼ਾਖਾ • Branch Scope
              </label>
              <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                <SelectTrigger className="h-10 w-48 rounded-xl font-black text-xs bg-slate-50 border-slate-300">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" className="font-bold text-xs">All Branches (Consolidated)</SelectItem>
                  {(branches || []).map(b => (
                    <SelectItem key={b.id} value={b.id} className="font-bold text-xs">
                      {b.branchName || b.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-10 px-3.5 rounded-xl font-black text-xs text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border-emerald-300 gap-1.5 shadow-sm"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            <span>Export Excel</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportPDF}
            className="h-10 px-3.5 rounded-xl font-black text-xs text-rose-800 bg-rose-50 hover:bg-rose-100 border-rose-300 gap-1.5 shadow-sm"
          >
            <Layers className="h-4 w-4 text-rose-600" />
            <span>PDF Statement</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className="h-10 px-3.5 rounded-xl font-black text-xs border-slate-300 hover:bg-slate-100 gap-1.5 shadow-sm"
          >
            <Printer className="h-4 w-4 text-slate-600" />
            <span>Print</span>
          </Button>
        </div>
      </div>

      {/* TOP KPI CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Total Income */}
        <Card className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/60 to-white shadow-sm overflow-hidden relative">
          <CardHeader className="p-5 pb-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">
                ਕੁੱਲ ਆਮਦਨ • Total Income
              </span>
              <div className="h-8 w-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
            <CardTitle className="text-2xl font-black text-slate-900 mt-2">
              {currencyFormatter.format(statement.totalIncome)}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> Auto-flowed from Fee Receipts & Collections
            </p>
          </CardContent>
        </Card>

        {/* Total Expenditure */}
        <Card className="rounded-3xl border border-rose-200/80 bg-gradient-to-br from-rose-50/60 to-white shadow-sm overflow-hidden relative">
          <CardHeader className="p-5 pb-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-rose-800 tracking-wider">
                ਕੁੱਲ ਖਰਚਾ • Total Expenditure
              </span>
              <div className="h-8 w-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-bold">
                <TrendingDown className="h-4 w-4" />
              </div>
            </div>
            <CardTitle className="text-2xl font-black text-slate-900 mt-2">
              {currencyFormatter.format(statement.totalExpenditure)}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <p className="text-[11px] font-bold text-rose-700 flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> Auto-flowed from Purchases, Bills & Payroll
            </p>
          </CardContent>
        </Card>

        {/* Net Surplus / Deficit */}
        <Card
          className={`rounded-3xl border shadow-sm overflow-hidden relative ${
            statement.netSurplus >= 0
              ? 'border-emerald-300 bg-gradient-to-br from-emerald-100/40 to-white'
              : 'border-rose-300 bg-gradient-to-br from-rose-100/40 to-white'
          }`}
        >
          <CardHeader className="p-5 pb-2">
            <div className="flex items-center justify-between">
              <span
                className={`text-[10px] font-black uppercase tracking-wider ${
                  statement.netSurplus >= 0 ? 'text-emerald-800' : 'text-rose-800'
                }`}
              >
                ਸ਼ੁੱਧ ਬੱਚਤ / ਘਾਟਾ • Net Surplus/(Deficit)
              </span>
              <Badge
                className={`text-[9px] font-black uppercase ${
                  statement.netSurplus >= 0
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-600 text-white'
                }`}
              >
                {statement.netSurplus >= 0 ? 'Surplus 🟢' : 'Deficit 🔴'}
              </Badge>
            </div>
            <CardTitle
              className={`text-2xl font-black mt-2 ${
                statement.netSurplus >= 0 ? 'text-emerald-900' : 'text-rose-900'
              }`}
            >
              {currencyFormatter.format(statement.netSurplus)}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <p className="text-[11px] font-bold text-slate-600">
              {statement.netSurplus >= 0
                ? 'Operational receipts exceed total expenditure'
                : 'Expenditure outlays exceed total realized receipts'}
            </p>
          </CardContent>
        </Card>

        {/* Integrated Transactions */}
        <Card className="rounded-3xl border border-blue-200/80 bg-gradient-to-br from-blue-50/60 to-white shadow-sm overflow-hidden relative">
          <CardHeader className="p-5 pb-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-blue-800 tracking-wider">
                ਸੰਬੰਧਿਤ ਲੇਖੇ • Integrated Transactions
              </span>
              <div className="h-8 w-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                <Receipt className="h-4 w-4" />
              </div>
            </div>
            <CardTitle className="text-2xl font-black text-slate-900 mt-2">
              {statement.transactions.length} Entries
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 pt-0">
            <p className="text-[11px] font-bold text-blue-700 flex items-center gap-1">
              <ShieldCheck className="h-3 w-3" /> One Transaction → Integrated System
            </p>
          </CardContent>
        </Card>
      </div>

      {/* DUAL PANELS: INCOME VS EXPENDITURE CATEGORIES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* INCOME PANEL */}
        <Card className="rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="p-6 pb-4 bg-emerald-50/40 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg font-black uppercase text-slate-900 flex items-center gap-2">
                  <ArrowUpRight className="h-5 w-5 text-emerald-600" />
                  <span>ਆਮਦਨ ਵੇਰਵਾ (Income Streams)</span>
                </CardTitle>
                <CardDescription className="text-xs font-semibold text-slate-500">
                  Fee Collections, Donations, Offerings & Treasury Yields
                </CardDescription>
              </div>
              <Badge className="bg-emerald-600 text-white font-black text-xs px-3 py-1">
                {currencyFormatter.format(statement.totalIncome)}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 text-[10px] font-black uppercase text-slate-500">
                  <TableHead className="pl-6">Revenue Category</TableHead>
                  <TableHead className="text-center">Entries</TableHead>
                  <TableHead className="text-right">Share</TableHead>
                  <TableHead className="text-right pr-6">Amount (INR)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {statement.incomeCategories.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="h-32 text-center text-xs text-muted-foreground font-medium">
                      No income transactions recorded for the selected period.
                    </TableCell>
                  </TableRow>
                ) : (
                  statement.incomeCategories.map((c, i) => (
                    <TableRow key={i} className="hover:bg-slate-50/60 transition-colors">
                      <TableCell className="pl-6 font-bold text-xs text-slate-800">
                        {c.category}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="secondary" className="text-[10px] font-black">
                          {c.transactionCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs font-bold text-slate-600">
                        {c.percentage}%
                      </TableCell>
                      <TableCell className="text-right pr-6 font-black text-xs text-emerald-700">
                        {currencyFormatter.format(c.amount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
              <TableFooter className="bg-emerald-50/50">
                <TableRow className="font-black text-xs text-slate-900">
                  <TableCell colSpan={3} className="pl-6 uppercase">
                    ਕੁੱਲ ਆਮਦਨ (Total Income)
                  </TableCell>
                  <TableCell className="text-right pr-6 text-emerald-800 text-sm">
                    {currencyFormatter.format(statement.totalIncome)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </CardContent>
        </Card>

        {/* EXPENDITURE PANEL */}
        <Card className="rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
          <CardHeader className="p-6 pb-4 bg-rose-50/40 border-b border-slate-100">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg font-black uppercase text-slate-900 flex items-center gap-2">
                  <ArrowDownRight className="h-5 w-5 text-rose-600" />
                  <span>ਖਰਚਾ ਵੇਰਵਾ (Expenditure Outlays)</span>
                </CardTitle>
                <CardDescription className="text-xs font-semibold text-slate-500">
                  Purchases, Expenses, Faculty Salaries, Maintenance & Fleet
                </CardDescription>
              </div>
              <Badge className="bg-rose-600 text-white font-black text-xs px-3 py-1">
                {currencyFormatter.format(statement.totalExpenditure)}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/80 text-[10px] font-black uppercase text-slate-500">
                  <TableHead className="pl-6">Expenditure Category</TableHead>
                  <TableHead className="text-center">Entries</TableHead>
                  <TableHead className="text-right">Share</TableHead>
                  <TableHead className="text-right pr-6">Amount (INR)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {statement.expenditureCategories.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="h-32 text-center text-xs text-muted-foreground font-medium">
                      No expenditure transactions recorded for the selected period.
                    </TableCell>
                  </TableRow>
                ) : (
                  statement.expenditureCategories.map((c, i) => (
                    <TableRow key={i} className="hover:bg-slate-50/60 transition-colors">
                      <TableCell className="pl-6 font-bold text-xs text-slate-800">
                        {c.category}
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="secondary" className="text-[10px] font-black">
                          {c.transactionCount}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs font-bold text-slate-600">
                        {c.percentage}%
                      </TableCell>
                      <TableCell className="text-right pr-6 font-black text-xs text-rose-700">
                        {currencyFormatter.format(c.amount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
              <TableFooter className="bg-rose-50/50">
                <TableRow className="font-black text-xs text-slate-900">
                  <TableCell colSpan={3} className="pl-6 uppercase">
                    ਕੁੱਲ ਖਰਚਾ (Total Expenditure)
                  </TableCell>
                  <TableCell className="text-right pr-6 text-rose-800 text-sm">
                    {currencyFormatter.format(statement.totalExpenditure)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* DETAILED PERIODIC PROGRESSION & AUDIT DRILL-DOWN TABS */}
      <Tabs defaultValue="periodic" className="space-y-4">
        <TabsList className="h-11 rounded-2xl bg-slate-100 p-1 border border-slate-200">
          <TabsTrigger value="periodic" className="rounded-xl font-black text-xs px-5">
            ਤਿਮਾਹੀ ਤੇ ਮਹੀਨਾਵਾਰ ਰਿਪੋਰਟ (Periodic Progressions)
          </TabsTrigger>
          <TabsTrigger value="audit" className="rounded-xl font-black text-xs px-5">
            ਅੰਡਰਲਾਈਂਗ ਟ੍ਰਾਂਜੈਕਸ਼ਨ ਆਡਿਟ (Live Underlying Transactions)
          </TabsTrigger>
          <TabsTrigger value="bridge" className="rounded-xl font-black text-xs px-5">
            Tally–ERP Reconciliation Bridge
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: PERIODIC PROGRESSIONS */}
        <TabsContent value="periodic" className="space-y-6">
          {/* Quarterly Summary */}
          <Card className="rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="p-6 pb-4 border-b">
              <CardTitle className="text-base font-black uppercase text-slate-900">
                Quarter-wise Surplus / Deficit Breakdown ({selectedFiscalYear})
              </CardTitle>
              <CardDescription className="text-xs">
                Performance across Q1, Q2, Q3, and Q4 for planned budget synchronization
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50 text-[10px] font-black uppercase text-slate-500">
                    <TableHead className="pl-6">Quarter</TableHead>
                    <TableHead className="text-right">Income (INR)</TableHead>
                    <TableHead className="text-right">Expenditure (INR)</TableHead>
                    <TableHead className="text-right pr-6">Net Surplus / (Deficit)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {quarterlyBreakdown.map((q, idx) => (
                    <TableRow key={idx} className="hover:bg-slate-50/60 font-medium">
                      <TableCell className="pl-6 font-bold text-xs text-slate-800">
                        {q.name}
                      </TableCell>
                      <TableCell className="text-right font-black text-xs text-emerald-700">
                        {currencyFormatter.format(q.income)}
                      </TableCell>
                      <TableCell className="text-right font-black text-xs text-rose-700">
                        {currencyFormatter.format(q.expenditure)}
                      </TableCell>
                      <TableCell className="text-right pr-6 font-black text-xs">
                        <span
                          className={`px-2 py-0.5 rounded-lg ${
                            q.netSurplus >= 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {currencyFormatter.format(q.netSurplus)}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Monthly Progression */}
          <Card className="rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="p-6 pb-4 border-b">
              <CardTitle className="text-base font-black uppercase text-slate-900">
                Month-by-Month Progressive Inflows & Outflows
              </CardTitle>
              <CardDescription className="text-xs">
                12-month fiscal timeline from April to March
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50 text-[10px] font-black uppercase text-slate-500">
                    <TableHead className="pl-6">Month</TableHead>
                    <TableHead className="text-right">Income (INR)</TableHead>
                    <TableHead className="text-right">Expenditure (INR)</TableHead>
                    <TableHead className="text-right pr-6">Net Surplus / (Deficit)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlyBreakdown.map((m, idx) => (
                    <TableRow key={idx} className="hover:bg-slate-50/60 font-medium">
                      <TableCell className="pl-6 font-bold text-xs text-slate-800">
                        {m.monthName}
                      </TableCell>
                      <TableCell className="text-right font-black text-xs text-emerald-700">
                        {currencyFormatter.format(m.income)}
                      </TableCell>
                      <TableCell className="text-right font-black text-xs text-rose-700">
                        {currencyFormatter.format(m.expenditure)}
                      </TableCell>
                      <TableCell className="text-right pr-6 font-black text-xs">
                        <span
                          className={`px-2 py-0.5 rounded-lg ${
                            m.netSurplus >= 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {currencyFormatter.format(m.netSurplus)}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: UNDERLYING TRANSACTIONS AUDIT */}
        <TabsContent value="audit" className="space-y-4">
          <Card className="rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <CardHeader className="p-6 pb-4 border-b">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-base font-black uppercase text-slate-900">
                    Underlying Transaction Audit Trail
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Original primary transactions powering Income & Expenditure without duplicate copies
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-3 top-3 text-muted-foreground" />
                    <Input
                      placeholder="Search vouchers, refs, payee..."
                      value={auditSearchQuery}
                      onChange={e => setAuditSearchQuery(e.target.value)}
                      className="pl-8 h-9 w-60 rounded-xl text-xs"
                    />
                  </div>

                  <Select
                    value={auditTypeFilter}
                    onValueChange={(val: any) => setAuditTypeFilter(val)}
                  >
                    <SelectTrigger className="h-9 w-32 rounded-xl text-xs font-bold">
                      <SelectValue placeholder="All Types" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all" className="text-xs font-bold">All Types</SelectItem>
                      <SelectItem value="income" className="text-xs font-bold">Income Only</SelectItem>
                      <SelectItem value="expenditure" className="text-xs font-bold">Expenditure Only</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={auditSourceFilter}
                    onValueChange={setAuditSourceFilter}
                  >
                    <SelectTrigger className="h-9 w-36 rounded-xl text-xs font-bold">
                      <SelectValue placeholder="Source Stream" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all" className="text-xs font-bold">All Sources</SelectItem>
                      <SelectItem value="student_receipt" className="text-xs font-bold">Fee Collections</SelectItem>
                      <SelectItem value="purchase_order" className="text-xs font-bold">Purchases</SelectItem>
                      <SelectItem value="expense" className="text-xs font-bold">Operational Bills</SelectItem>
                      <SelectItem value="salary" className="text-xs font-bold">Staff Salaries</SelectItem>
                      <SelectItem value="donation" className="text-xs font-bold">Donations</SelectItem>
                      <SelectItem value="golak" className="text-xs font-bold">Golak Counts</SelectItem>
                      <SelectItem value="advance" className="text-xs font-bold">Advances</SelectItem>
                      <SelectItem value="day_book" className="text-xs font-bold">Account Management / Tally</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="max-h-[550px] overflow-auto">
                <Table>
                  <TableHeader className="sticky top-0 bg-slate-50 z-10">
                    <TableRow className="text-[10px] font-black uppercase text-slate-500">
                      <TableHead className="pl-6">Date</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Stream</TableHead>
                      <TableHead>Voucher / Ref</TableHead>
                      <TableHead>Particulars</TableHead>
                      <TableHead>Category / Budget Head</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Bill Evidence</TableHead>
                      <TableHead className="text-right pr-6">Amount (INR)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAuditTransactions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="h-32 text-center text-xs text-muted-foreground font-medium">
                          No matching underlying transactions found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredAuditTransactions.map((t, idx) => {
                        const evidence = getTransactionEvidence(t);
                        return (
                        <TableRow key={idx} className="hover:bg-slate-50/60 font-medium text-xs">
                          <TableCell className="pl-6 font-bold text-slate-700 whitespace-nowrap">
                            {t.date}
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={`text-[9px] font-black uppercase ${
                                t.type === 'income'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {t.type}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[9px] font-bold uppercase">
                              {t.source.replace('_', ' ')}
                            </Badge>
                          </TableCell>
                          <TableCell className="font-mono font-bold text-slate-800 whitespace-nowrap">
                            {t.referenceNo}
                          </TableCell>
                          <TableCell className="font-medium text-slate-700 max-w-[280px] truncate" title={t.particulars}>
                            {t.particulars}
                          </TableCell>
                          <TableCell className="font-bold text-slate-600 max-w-[220px] truncate" title={t.budgetHeadName || t.category}>
                            {t.budgetHeadName || t.category}
                          </TableCell>
                          <TableCell className="font-bold text-slate-600 whitespace-nowrap">
                            {t.paymentMode}
                          </TableCell>
                          <TableCell>
                            {evidence.length ? (
                              <div className="flex min-w-32 flex-col gap-1">
                                {evidence.map((document, documentIndex) => (
                                  <a key={document.id || documentIndex} href={document.url} target="_blank" rel="noreferrer" className="inline-flex max-w-48 items-center gap-1 truncate text-[10px] font-bold text-blue-700 underline underline-offset-2" title={document.fileName || `Evidence page ${documentIndex + 1}`}>
                                    <FileText className="h-3 w-3 shrink-0" />
                                    <span className="truncate">{document.fileName || `Evidence ${documentIndex + 1}`}</span>
                                  </a>
                                ))}
                              </div>
                            ) : t.source === 'expense' ? <Badge variant="outline" className="text-[9px] text-amber-700">No evidence</Badge> : <span className="text-muted-foreground">—</span>}
                          </TableCell>
                          <TableCell
                            className={`text-right pr-6 font-black whitespace-nowrap ${
                              t.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {currencyFormatter.format(t.amount)}
                          </TableCell>
                        </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="bridge" className="space-y-4">
          <TallyErpReconciliationBridge transactions={allTransactions} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
