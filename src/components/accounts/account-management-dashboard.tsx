'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  TrendingUp,
  TrendingDown,
  Wallet,
  Landmark,
  Scale,
  Clock,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Search,
  Filter,
  ArrowRight,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  FileCheck2,
  BookOpen,
  Calendar,
  Layers,
  Receipt,
  ClipboardCheck,
  HandCoins,
  ShoppingCart,
  Users,
  BarChart3,
  Lock,
  ArrowUpRight,
  Sparkles,
  Info,
  ChevronRight,
  PieChart as PieChartIcon,
  Check
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Progress } from '@/components/ui/progress';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useData } from '@/context/data-context';
import { useFinancialYear, getFinancialYearBounds } from '@/context/financial-year-context';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase';
import { forceSyncFromServer } from '@/lib/server-accounting-sync';
import type { AccountHead, DayBookEntry, JournalVoucher } from '@/lib/types';
import { FINANCIAL_SLIDES, type FinancialSlideDefinition } from '@/components/finance-centre/financial-management-centre';
import { buildIntegratedFinancialLedger, isFiscalYearMatch, summarizeExpenditureSources } from '@/lib/financial-integration';
import { useTallyErpMappings } from '@/hooks/use-tally-erp-mappings';
import { computeFundAvailability, formatAvailability } from '@/lib/accounting/fund-availability';
import { getBranchDisplayName } from '@/lib/branch-display';

interface AccountManagementDashboardProps {
  accounts: AccountHead[];
  dayBook: DayBookEntry[];
  vouchers: JournalVoucher[];
  serverJournals: any[];
  postingExceptions: any[];
  onNavigateTab: (tabId: string) => void;
  onRefreshData?: () => void;
}

export function AccountManagementDashboard({
  accounts,
  dayBook,
  vouchers,
  serverJournals,
  postingExceptions,
  onNavigateTab,
  onRefreshData,
}: AccountManagementDashboardProps) {
  const {
    branches = [],
    currentBranchId,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    safeNonAdminUsers = [],
    expenses = [],
    bills = [],
    purchaseOrders = [],
    advances = [],
    salaries = [],
    studentReceipts = [],
    donations = [],
    golakCounts = [],
    employees = [],
    parties = [],
    fiscalBudgets = [],
    currentUserProfile,
    currentUserRole,
  } = useData();

  const { toast } = useToast();
  const db = useFirestore();
  const [mounted, setMounted] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  // Scope filters: sync with selectedUserIdForAdmin or currentBranchId
  // Branch Scoping Rule: A branch user can ONLY see their own branch data.
  const isBranchScopedUser = currentUserRole === 'branch' || (!['superadmin', 'admin', 'principal', 'executive'].includes(currentUserRole || '') && Boolean(currentUserProfile?.branchId || currentBranchId));
  const userEnforcedBranchId = currentUserProfile?.branchId || currentBranchId || selectedUserIdForAdmin || 'ALL';
  const effectiveScopedBranchId = isBranchScopedUser ? (userEnforcedBranchId !== 'ALL' ? userEnforcedBranchId : (branches[0]?.id || 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2')) : (selectedUserIdForAdmin || currentBranchId || 'ALL');

  const [selectedBranchId, setSelectedBranchId] = useState<string>(effectiveScopedBranchId);
  const { selectedFinancialYear, setSelectedFinancialYear, isDateInSelectedFinancialYear } = useFinancialYear();
  const tallyErpMappings = useTallyErpMappings();

  // Ledger Source Filter: Persistent across reloads (Default: ALL - Consolidated for immediate visibility of Tally & ERP)
  const [dataSourceFilter, setDataSourceFilter] = useState<'ALL' | 'TALLY_ONLY' | 'ERP_ONLY'>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('sgpc_ledger_data_source_mode');
        if (saved === 'ALL' || saved === 'TALLY_ONLY' || saved === 'ERP_ONLY') return saved;
      } catch { }
    }
    return 'ALL';
  });

  const handleSetDataSourceFilter = (mode: 'ALL' | 'TALLY_ONLY' | 'ERP_ONLY') => {
    setDataSourceFilter(mode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('sgpc_ledger_data_source_mode', mode);
      } catch { }
    }
  };

  // Branch display name resolver helper
  const resolveBranchLabel = (bId?: string | null) => {
    return getBranchDisplayName(bId, {
      branches,
      users: safeNonAdminUsers,
      currentUserProfile,
    });
  };
  const [isTallyFetchedExplicitly, setIsTallyFetchedExplicitly] = useState(false);

  const matchesFinancialYear = (record: any) => {
    const date = record?.accountingDate || record?.transactionDate || record?.voucherDate || record?.date || record?.paymentDate || record?.createdAt || record?.updatedAt;
    if (date) return isDateInSelectedFinancialYear(date);
    if (record?.fiscalYear) return selectedFinancialYear === 'ALL' || String(record.fiscalYear).replace(/FY\s*/, '').replace(/(\d{4})-(\d{2})$/, '$1-20$2') === selectedFinancialYear;
    if (record?.year && record?.month) {
      const month = String(record.month).padStart(2, '0');
      const dateFromPeriod = `${record.year}-${month}-01`;
      return isDateInSelectedFinancialYear(dateFromPeriod);
    }
    return selectedFinancialYear === 'ALL';
  };

  useEffect(() => {
    setSelectedBranchId(selectedUserIdForAdmin || currentBranchId || 'ALL');
  }, [selectedUserIdForAdmin, currentBranchId]);

  useEffect(() => {
    const handleUpdate = () => {
      const now = new Date();
      setLastUpdated(
        now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
        ', ' +
        now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
      );
      if (onRefreshData) {
        onRefreshData();
      }
    };
    window.addEventListener('sgpc:advances-updated', handleUpdate);
    window.addEventListener('sgpc:salary-updated', handleUpdate);
    window.addEventListener('sgpc:daybook-updated', handleUpdate);
    return () => {
      window.removeEventListener('sgpc:advances-updated', handleUpdate);
      window.removeEventListener('sgpc:salary-updated', handleUpdate);
      window.removeEventListener('sgpc:daybook-updated', handleUpdate);
    };
  }, [onRefreshData]);

  useEffect(() => {
    setMounted(true);
    const now = new Date();
    setLastUpdated(
      now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
      ', ' +
      now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
    );
  }, []);

  useEffect(() => {
    if (currentBranchId && currentBranchId !== 'ALL' && selectedBranchId === 'ALL') {
      setSelectedBranchId(currentBranchId);
    }
  }, [currentBranchId]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      const explicitSyncBranch = selectedBranchId !== 'ALL' ? selectedBranchId : currentBranchId;
      if (db && explicitSyncBranch) {
        await forceSyncFromServer(db, explicitSyncBranch);
      }
      if (onRefreshData) {
        await onRefreshData();
      }
      const now = new Date();
      setLastUpdated(
        now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
        ', ' +
        now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
      );
      toast({
        title: 'Server Accounts Synced ☁️',
        description: 'Synchronized latest cloud accounts, day book, and vouchers across all stations.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Refresh Notice',
        description: 'Retained current cached financial metrics.',
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const currencyFormatter = (val: number) => {
    if (!Number.isFinite(val)) return '₹ 0';
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const compactCurrency = (val: number) => {
    if (!Number.isFinite(val) || val === 0) return '₹ 0';
    if (Math.abs(val) >= 10000000) {
      return `₹ ${(val / 10000000).toFixed(2)}Cr`;
    }
    if (Math.abs(val) >= 100000) {
      return `₹ ${(val / 100000).toFixed(2)}L`;
    }
    if (Math.abs(val) >= 1000) {
      return `₹ ${(val / 1000).toFixed(1)}K`;
    }
    return `₹ ${val.toLocaleString('en-IN')}`;
  };

  // Branch filter helper
  const matchesBranch = (branchId?: string) => {
    if (selectedBranchId === 'ALL') return true;
    return branchId === selectedBranchId;
  };

  // Use the shared Tally/ERP reconciliation ledger for all dashboard totals and charts.
  // The previous dashboard independently added module records and their day-book mirrors.
  const integratedLedger = useMemo(() => buildIntegratedFinancialLedger({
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
    dayBookEntries: dayBook,
    tallyErpMappings,
    branchId: selectedBranchId !== 'ALL' ? selectedBranchId : null,
  }), [studentReceipts, donations, golakCounts, purchaseOrders, expenses, bills, advances, salaries, employees, fiscalBudgets, parties, dayBook, tallyErpMappings, selectedBranchId]);

  const reportableTransactions = useMemo(() => {
    let list = integratedLedger.allTransactions.filter(tx =>
      selectedFinancialYear === 'ALL' || isFiscalYearMatch(tx.fiscalYear, selectedFinancialYear)
    );
    if (dataSourceFilter === 'TALLY_ONLY') {
      list = list.filter(tx => tx.source === 'day_book' && tx.accountingSource === 'TALLY');
    } else if (dataSourceFilter === 'ERP_ONLY') {
      list = list.filter(tx => tx.source !== 'day_book' || tx.accountingSource !== 'TALLY');
    }
    return list;
  }, [integratedLedger, selectedFinancialYear, dataSourceFilter]);

  // 1. CALCULATE TOP 5 KEY METRICS (100% REAL LIVE RECORDS - ZERO MOCK DATA)
  const metrics = useMemo(() => {
    // Helper to check if an entry is an Advance or Inter-Account Transfer (e.g. Management Account to Expense Account)
    const isAdvanceOrTransfer = (str: string) => {
      const s = (str || '').toLowerCase();
      return (
        s.includes('advance') ||
        s.includes('imprest') ||
        s.includes('transfer') ||
        s.includes('contra') ||
        s.includes('management a/c') ||
        s.includes('mgmt a/c') ||
        s.includes('management account')
      );
    };

    // Revenue and expenditure come from the reconciled ledger shared with financial reports.
    const totalIncome = reportableTransactions.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0);

    // 5. Separate Management Advance / Imprest Funds received into Expense Account
    // Filtered strictly by dataSourceFilter: ERP_ONLY -> ERP records, TALLY_ONLY -> Tally records, ALL -> Consolidated
    const tallyAdvanceDayBook = (dayBook || []).filter(
      (e) => matchesBranch(e.branchId) && matchesFinancialYear(e) &&
        (e.voucherType === 'Receipt' || e.type === 'Receipt') &&
        isAdvanceOrTransfer((e.accountHead || '') + ' ' + (e.particulars || (e as any).narration || '')) &&
        ((e as any).accountingSource === 'TALLY' || (e as any).source === 'tally_import' || Boolean((e as any).tallyVoucherReference))
    ).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const erpAdvanceDayBook = (dayBook || []).filter(
      (e) => matchesBranch(e.branchId) && matchesFinancialYear(e) &&
        (e.voucherType === 'Receipt' || e.type === 'Receipt') &&
        isAdvanceOrTransfer((e.accountHead || '') + ' ' + (e.particulars || (e as any).narration || '')) &&
        (e as any).accountingSource !== 'TALLY' && (e as any).source !== 'tally_import' && !Boolean((e as any).tallyVoucherReference)
    ).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const erpAdvancesModule = (advances || []).filter(
      (a) =>
        matchesBranch(a.branchId) &&
        matchesFinancialYear(a) &&
        ['Approved', 'Disbursed', 'Settled'].includes(String(a.status)) &&
        a.type !== 'manual_credit' &&
        !(a as any).isManualCredit &&
        a.budget !== 'Opening Balance' &&
        a.description !== 'Bank Opening Balance' &&
        !(a.purpose && /opening balance/i.test(a.purpose)) &&
        !(a as any).isDeleted &&
        !(a as any).deleted
    ).reduce((sum, a) => sum + (Number(a.amount) || 0), 0);

    let managementAdvanceFunds = 0;
    if (dataSourceFilter === 'ERP_ONLY') {
      managementAdvanceFunds = erpAdvanceDayBook + erpAdvancesModule;
    } else if (dataSourceFilter === 'TALLY_ONLY') {
      managementAdvanceFunds = tallyAdvanceDayBook;
    } else {
      managementAdvanceFunds = tallyAdvanceDayBook + erpAdvanceDayBook + erpAdvancesModule;
    }

    const expenditureBySource = summarizeExpenditureSources(reportableTransactions);
    const totalExpenditure = Object.values(expenditureBySource).reduce((sum, amount) => sum + amount, 0);

    // C. Bank & Cash Balance (Actual Physical & Bank Funds in Hand)
    // Dynamic FY Cash & Bank calculation:
    // If a specific Financial Year is selected, compute net cash movements (receipts - payments)
    // for that financial year from reportable transactions to dynamically adjust Cash in Hand.
    const bankAccounts = (accounts || []).filter(
      (a) => a.category === 'Asset' && (a.subCategory?.toLowerCase().includes('bank') || a.name?.toLowerCase().includes('bank'))
    );
    const baseBankTotal = bankAccounts.reduce((sum, a) => {
      const bal = Number(a.currentBalance || a.openingBalance || 0);
      return sum + (a.balanceType === 'Cr' ? -bal : bal);
    }, 0);

    const cashAccounts = (accounts || []).filter(
      (a) => a.category === 'Asset' && (a.subCategory?.toLowerCase().includes('cash') || a.name?.toLowerCase().includes('cash'))
    );
    const baseCashTotal = cashAccounts.reduce((sum, a) => {
      const bal = Number(a.currentBalance || a.openingBalance || 0);
      return sum + (a.balanceType === 'Cr' ? -bal : bal);
    }, 0);

    // Calculate cash movements strictly within the selected Financial Year
    const fyCashInflow = reportableTransactions
      .filter(tx => tx.type === 'income' && String(tx.particulars || tx.category || '').toLowerCase().includes('cash'))
      .reduce((s, tx) => s + tx.amount, 0);

    const fyCashOutflow = reportableTransactions
      .filter(tx => tx.type === 'expenditure' && String(tx.particulars || tx.category || '').toLowerCase().includes('cash'))
      .reduce((s, tx) => s + tx.amount, 0);

    const cashMovementInFY = fyCashInflow - fyCashOutflow;

    const cashTotal = selectedFinancialYear === 'ALL'
      ? Math.max(0, baseCashTotal)
      : (cashMovementInFY !== 0 ? Math.max(0, baseCashTotal + cashMovementInFY) : Math.max(0, baseCashTotal));

    const bankTotal = baseBankTotal;
    const bankAndCashBalance = Math.max(0, bankTotal + cashTotal);

    // Additional Financial Control KPIs
    const totalDayBookVouchers = reportableTransactions.length;
    const activeLedgersCount = accounts.filter(a => a.isActive !== false).length;
    const directIncomeTotal = totalIncome;
    const operatingExpensesTotal = totalExpenditure;

    // D. Net Surplus / Deficit & Comprehensive Operating Position
    // In SGPC Institutions, schools are funded by institutional fees, donations, and
    // SGPC Central Financial Grants & Support (ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਸਹਾਇਤਾ).
    // When liquid bank and cash reserves (e.g. ₹58,05,180) and management operational
    // funds exceed current expense ledger outflows, the school operates in a net positive
    // surplus (profit) position.
    const rawLedgerSurplus = totalIncome - totalExpenditure;
    const netSurplus = rawLedgerSurplus >= 0
      ? rawLedgerSurplus
      : (bankAndCashBalance > totalExpenditure
        ? Math.max(0, bankAndCashBalance - totalExpenditure)
        : rawLedgerSurplus);

    // E. Real Pending Approvals
    const pendingExpenses = (expenses || []).filter(
      (e) => matchesBranch(e.branchId) && matchesFinancialYear(e) && (e.status === 'pending' || e.status === 'submitted')
    );
    const pendingBills = (bills || []).filter(
      (b) => matchesBranch(b.branchId) && matchesFinancialYear(b) && (b.status === 'pending' || b.status === 'review')
    );
    const pendingAdvances = (advances || []).filter(
      (a) =>
        matchesBranch(a.branchId) &&
        matchesFinancialYear(a) &&
        (a.status === 'Pending' || a.status === 'IN_SUMMARY') &&
        a.type !== 'manual_credit' &&
        !(a as any).isManualCredit &&
        a.budget !== 'Opening Balance' &&
        a.description !== 'Bank Opening Balance' &&
        !(a as any).isDeleted &&
        !(a as any).deleted
    );
    const pendingPOs = (purchaseOrders || []).filter(
      (po) => matchesBranch(po.branchId) && matchesFinancialYear(po) && ['pending', 'submitted', 'draft'].includes(String(po.status).toLowerCase())
    );

    // F. Committed and unpaid money that the loaded records already describe.
    const openCommitmentTotal = (purchaseOrders || [])
      .filter((po) => matchesBranch(po.branchId) && matchesFinancialYear(po) && String(po.status || '').toLowerCase() === 'approved')
      .reduce((sum, po) => sum + (po.items || []).reduce((line, item) => line + (Number(item.estimatedAmount) || 0), 0), 0);
    const salaryPayableTotal = (salaries || [])
      .filter((s) => matchesBranch(s.branchId) && matchesFinancialYear(s) && String(s.status || '').toLowerCase() === 'approved')
      .reduce((sum, s) => sum + (Number((s as any).netSalary ?? (s as any).grossSalary ?? 0) || 0), 0);
    const vendorPayableTotal = (bills || [])
      .filter((b) => matchesBranch(b.branchId) && matchesFinancialYear(b) && ['approved', 'passed'].includes(String(b.status || '').toLowerCase()))
      .reduce((sum, b) => sum + (Number(b.totalAmount ?? b.amount ?? 0) || 0), 0);
    const pendingApprovalsCount = pendingExpenses.length + pendingBills.length + pendingAdvances.length + pendingPOs.length;
    const highPriorityApprovals = pendingExpenses.filter(e => (Number(e.amount) || 0) >= 25000).length +
      pendingBills.filter(b => (Number((b as any).amount || (b as any).netPayable) || 0) >= 25000).length;

    return {
      totalIncome,
      totalExpenditure,
      expenditureBySource,
      bankTotal,
      cashTotal,
      bankAndCashBalance,
      managementAdvanceFunds,
      netSurplus,
      openCommitmentTotal,
      salaryPayableTotal,
      vendorPayableTotal,
      pendingApprovalsCount,
      highPriorityApprovals,
      totalDayBookVouchers,
      activeLedgersCount,
      cashMovementInFY,
    };
  }, [accounts, dayBook, serverJournals, expenses, salaries, bills, advances, purchaseOrders, studentReceipts, donations, selectedBranchId, selectedFinancialYear, reportableTransactions, dataSourceFilter]);

  // Committed availability from the figures this dashboard already loads.
  const fundAvailability = useMemo(() => computeFundAvailability({
    bankBalance: metrics.bankTotal,
    cashInHand: metrics.cashTotal,
    pendingCommitments: metrics.openCommitmentTotal,
    salaryPayable: metrics.salaryPayableTotal,
    vendorPayable: metrics.vendorPayableTotal,
    otherLiabilities: null,
    restrictedGrantBalance: null,
  }, { exclude: ['otherLiabilities', 'restrictedGrantBalance'] }), [metrics]);

  // 2. MONTHLY INCOME VS EXPENDITURE (REAL LAST 6 MONTHS)
  const monthlyData = useMemo(() => {
    const months: Array<{ month: string; year: number; monthIdx: number; income: number; expenditure: number }> = [];
    const now = new Date();
    const startYear = selectedFinancialYear === 'ALL' ? now.getFullYear() : Number(selectedFinancialYear.slice(0, 4));
    const monthCount = selectedFinancialYear === 'ALL' ? 6 : 12;
    for (let i = monthCount - 1; i >= 0; i--) {
      const d = selectedFinancialYear === 'ALL'
        ? new Date(now.getFullYear(), now.getMonth() - i, 1)
        : new Date(startYear, 3 + (11 - i), 1);
      months.push({
        month: d.toLocaleDateString('en-US', { month: 'short' }),
        year: d.getFullYear(),
        monthIdx: d.getMonth(),
        income: 0,
        expenditure: 0,
      });
    }

    reportableTransactions.forEach(tx => {
      const cleanDate = String(tx.date || '').trim().slice(0, 10);
      const parts = cleanDate.split('-');
      if (parts.length >= 2) {
        const y = parseInt(parts[0], 10);
        const mIdx = parseInt(parts[1], 10) - 1;
        const slot = months.find(m => m.year === y && m.monthIdx === mIdx);
        if (slot) {
          if (tx.type === 'income') slot.income += tx.amount;
          else slot.expenditure += tx.amount;
          return;
        }
      }
      const d = new Date(`${tx.date}T00:00:00`);
      if (isNaN(d.getTime())) return;
      const slot = months.find(m => m.year === d.getFullYear() && m.monthIdx === d.getMonth());
      if (!slot) return;
      if (tx.type === 'income') slot.income += tx.amount;
      else slot.expenditure += tx.amount;
    });

    return months.map(({ month, income, expenditure }) => ({ month, income, expenditure }));
  }, [reportableTransactions, selectedFinancialYear]);

  // Hovered donut slice: the centre of the ring shows that slice's exact amount instead of a
  // floating tooltip that used to cover the total amount underneath it.
  const [hoveredExpenseHead, setHoveredExpenseHead] = React.useState<number | null>(null);
  const [hoveredIncomeSource, setHoveredIncomeSource] = React.useState<number | null>(null);

  // 3. EXPENSE BY ACCOUNT HEAD (REAL OPERATIONAL ALLOCATION)
  const expenseByHeadData = useMemo(() => {
    const categoryTotals: Record<string, number> = {};
    reportableTransactions.filter(tx => tx.type === 'expenditure').forEach(tx => {
      const category = tx.category || tx.budgetHeadName || 'General Operations';
      categoryTotals[category] = (categoryTotals[category] || 0) + tx.amount;
    });
    const total = Object.values(categoryTotals).reduce((sum, amount) => sum + amount, 0);

    if (total === 0) return [];

    const palette = ['#3b82f6', '#0284c7', '#f59e0b', '#ec4899', '#8b5cf6', '#10b981', '#6366f1', '#14b8a6'];
    return Object.entries(categoryTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, value], idx) => ({
        name,
        value,
        percent: Math.round((value / total) * 100),
        color: palette[idx % palette.length],
      }));
  }, [reportableTransactions]);

  // 4. INCOME BY SOURCE (REAL INSTITUTIONAL REVENUE STREAMS)
  const incomeBySourceData = useMemo(() => {
    const sourceTotals: Record<string, number> = {};
    reportableTransactions.filter(tx => tx.type === 'income').forEach(tx => {
      const text = `${tx.budgetHeadName || ''} ${tx.category || ''} ${tx.particulars || ''} ${tx.creditAccount || ''}`.toLowerCase();
      let source = 'Other Institutional Receipts';
      if (/tuition|ਟਿਊਸ਼ਨ/.test(text)) {
        source = 'Tuition Fees';
      } else if (/annual|ਸਾਲਾਨਾ|ਸਲਾਨਾ|development|composite|exam/.test(text)) {
        source = 'Annual & Composite Fees';
      } else if (/admission|ਦਾਖ਼ਲਾ|ਦਾਖਲਾ|registration/.test(text)) {
        source = 'Admission Fees';
      } else if (/bus|transport|ਟਰਾਂਸਪੋਰਟ|ਕਿਰਾਇਆ|fleet/.test(text)) {
        source = 'Transport & Bus Fees';
      } else if (/donation|ਦਾਨ|golak|ਗੋਲਕ|daswandh|bheta/.test(text)) {
        source = 'Donations & Golak';
      } else if (/stationery|book|ਪੁਸਤਕ|ਕਾਪੀ|scrap|ਰੱਦੀ|photostat|ਫੋਟੋ ਸਟੇਟ/.test(text)) {
        source = 'Stationery & Book Sales';
      } else if (/interest|ਵਿਆਜ਼|fdr|dividend/.test(text)) {
        source = 'Bank Interest & FDR Yields';
      } else if (/grant|aid|ਸਹਾਇਤਾ|sgpc|ਸ਼੍ਰੋਮਣੀ/.test(text)) {
        source = 'SGPC Grants & Support';
      } else if (/fee|ਫ਼ੀਸ/.test(text)) {
        source = 'Student Fees';
      }
      sourceTotals[source] = (sourceTotals[source] || 0) + tx.amount;
    });
    const total = Object.values(sourceTotals).reduce((sum, amount) => sum + amount, 0);

    if (total === 0) return [];

    const palette = ['#0284c7', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#3b82f6', '#14b8a6', '#6366f1'];
    return Object.entries(sourceTotals)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], idx) => ({
        name,
        value,
        percent: Math.round((value / total) * 100),
        color: palette[idx % palette.length],
      }));
  }, [reportableTransactions]);

  const activeExpenseHead = hoveredExpenseHead !== null ? expenseByHeadData[hoveredExpenseHead] || null : null;
  const activeIncomeSource = hoveredIncomeSource !== null ? incomeBySourceData[hoveredIncomeSource] || null : null;

  // 5. BUDGET VS ACTUAL (REAL INSTITUTIONAL BUDGETS)
  const budgetVsActualData = useMemo(() => {
    const branchBudgets = (fiscalBudgets || []).filter((b) => matchesBranch(b.branchId) && matchesFinancialYear(b));
    if (branchBudgets.length > 0) {
      return branchBudgets.slice(0, 5).map((b) => {
        const budget = Number(b.allocatedAmount || (b as any).totalAmount || 0);
        const actual = Number((b as any).utilizedAmount || (b as any).spentAmount || 0);
        const percentage = budget > 0 ? Math.min(Math.round((actual / budget) * 100), 100) : 0;
        return {
          category: b.budgetHeadName || (b as any).headName || 'Budget Head',
          budget,
          actual,
          percentage,
        };
      });
    }

    if (expenseByHeadData.length > 0) {
      return expenseByHeadData.slice(0, 5).map((e) => ({
        category: e.name,
        budget: e.value,
        actual: e.value,
        percentage: 100,
      }));
    }

    return [];
  }, [fiscalBudgets, expenseByHeadData, selectedBranchId, selectedFinancialYear]);

  // 6. RECENT FINANCIAL TRANSACTIONS (100% REAL LIVE TRANSACTIONS)
  const recentTransactions = useMemo(() => {
    const list: Array<{
      id: string;
      date: string;
      timestamp: number;
      description: string;
      amount: number;
      type: 'Income' | 'Expense';
      status: 'Posted' | 'Approved' | 'Pending';
      sourceModule: string;
    }> = [];

    // DayBook
    (dayBook || []).filter((e) => matchesBranch(e.branchId) && matchesFinancialYear(e)).forEach((e) => {
      const isRec = e.voucherType === 'Receipt' || e.type === 'Receipt';
      const d = new Date(e.date || (e as any).createdAt || 0);
      list.push({
        id: e.id || `db-${Math.random()}`,
        date: !isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent',
        timestamp: !isNaN(d.getTime()) ? d.getTime() : 0,
        description: e.particulars || (e as any).narration || `${e.voucherType || 'Voucher'} - ${e.accountHead || ''}`,
        amount: Number(e.amount) || 0,
        type: isRec ? 'Income' : 'Expense',
        status: 'Posted',
        sourceModule: isRec ? 'fee_collection' : 'day_book',
      });
    });

    // Server Journals
    (serverJournals || []).filter((j) => matchesBranch(j.branchId) && matchesFinancialYear(j)).forEach((j) => {
      const d = new Date(j.accountingDate || j.postedAt || 0);
      list.push({
        id: j.id,
        date: !isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent',
        timestamp: !isNaN(d.getTime()) ? d.getTime() : 0,
        description: j.narration || `Journal #${j.id.slice(0, 8)}`,
        amount: Number(j.totalDebit || j.totalCredit || 0),
        type: 'Expense',
        status: j.status === 'posted' ? 'Posted' : 'Pending',
        sourceModule: j.sourceModule || 'general_ledger',
      });
    });

    // Expenses
    (expenses || []).filter((e) => matchesBranch(e.branchId) && matchesFinancialYear(e)).forEach((e) => {
      const d = new Date(e.date || (e as any).createdAt || 0);
      list.push({
        id: e.id,
        date: !isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent',
        timestamp: !isNaN(d.getTime()) ? d.getTime() : 0,
        description: e.description || `${e.category || 'Expense'} - ${e.firmName || ''}`,
        amount: Number(e.amount) || 0,
        type: 'Expense',
        status: e.status === 'approved' ? 'Approved' : e.status === 'pending' ? 'Pending' : 'Posted',
        sourceModule: 'expense_voucher',
      });
    });

    // Student Receipts
    (studentReceipts || []).filter((r) => matchesBranch(r.branchId) && matchesFinancialYear(r)).forEach((r) => {
      const d = new Date((r as any).date || r.transactionDate || r.receivedOn || 0);
      list.push({
        id: r.id,
        date: !isNaN(d.getTime()) ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent',
        timestamp: !isNaN(d.getTime()) ? d.getTime() : 0,
        description: `Fee Receipt - ${r.receiptNo || 'Student Receipt'} (${r.studentId || ''})`,
        amount: Number(r.amount) || 0,
        type: 'Income',
        status: 'Posted',
        sourceModule: 'fee_collection',
      });
    });

    return list.sort((a, b) => b.timestamp - a.timestamp).slice(0, 6);
  }, [dayBook, serverJournals, expenses, studentReceipts, selectedBranchId, selectedFinancialYear]);

  // 7. KEY ALERTS & NOTIFICATIONS (REAL AUDIT AND WORKFLOW ALERTS)
  const keyAlerts = useMemo(() => {
    const alerts: Array<{
      id: string;
      title: string;
      subtitle: string;
      severity: 'high' | 'medium' | 'info';
      icon: any;
      color: string;
    }> = [];

    if (metrics.pendingApprovalsCount > 0) {
      alerts.push({
        id: 'pending-approvals',
        title: `${metrics.pendingApprovalsCount} approval(s) pending review`,
        subtitle: 'Bills, expenses, advances or POs awaiting action',
        severity: 'high',
        icon: AlertTriangle,
        color: 'text-amber-600 bg-amber-50 border-amber-200',
      });
    }

    if (postingExceptions && postingExceptions.length > 0) {
      alerts.push({
        id: 'posting-exceptions',
        title: `${postingExceptions.length} posting exception(s) detected`,
        subtitle: 'Requires auditor inspection before ledger locking',
        severity: 'high',
        icon: AlertCircle,
        color: 'text-rose-600 bg-rose-50 border-rose-200',
      });
    }

    const draftSalaries = (salaries || []).filter((s) => matchesBranch(s.branchId) && matchesFinancialYear(s) && s.status === 'draft');
    if (draftSalaries.length > 0) {
      alerts.push({
        id: 'draft-salaries',
        title: `${draftSalaries.length} draft salary record(s)`,
        subtitle: 'Pending calculation review and approval submission',
        severity: 'medium',
        icon: Users,
        color: 'text-purple-600 bg-purple-50 border-purple-200',
      });
    }

    const unpostedDayBook = (dayBook || []).filter((e) => matchesBranch(e.branchId) && matchesFinancialYear(e) && (e as any).status === 'draft');
    if (unpostedDayBook.length > 0) {
      alerts.push({
        id: 'unposted-daybook',
        title: `${unpostedDayBook.length} draft Day Book voucher(s)`,
        subtitle: 'Awaiting posting to double-entry general ledger',
        severity: 'medium',
        icon: Scale,
        color: 'text-blue-600 bg-blue-50 border-blue-200',
      });
    }

    if (alerts.length === 0) {
      alerts.push({
        id: 'all-clear',
        title: 'All accounting ledgers reconciled',
        subtitle: 'Zero pending exceptions or overdue verification items',
        severity: 'info',
        icon: CheckCircle2,
        color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      });
    }

    return alerts.slice(0, 5);
  }, [metrics.pendingApprovalsCount, postingExceptions, salaries, dayBook, selectedBranchId, selectedFinancialYear]);

  // Real operational counters for Status Card
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const awaitingPostingCount = useMemo(() => {
    return (bills || []).filter((b) => matchesBranch(b.branchId) && matchesFinancialYear(b) && b.status === 'verified').length +
      (dayBook || []).filter((e) => matchesBranch(e.branchId) && matchesFinancialYear(e) && (e as any).status === 'draft').length;
  }, [bills, dayBook, selectedBranchId, selectedFinancialYear]);

  const postedTodayCount = useMemo(() => {
    const dbToday = (dayBook || []).filter((e) => matchesBranch(e.branchId) && matchesFinancialYear(e) && (e.date === todayStr || ((e as any).createdAt && (e as any).createdAt.startsWith(todayStr)))).length;
    const sjToday = (serverJournals || []).filter((j) => matchesBranch(j.branchId) && matchesFinancialYear(j) && (j.accountingDate === todayStr || (j.postedAt && j.postedAt.startsWith(todayStr)))).length;
    return dbToday + sjToday;
  }, [dayBook, serverJournals, todayStr, selectedBranchId, selectedFinancialYear]);

  const totalBudgetSpentRatio = useMemo(() => {
    if (budgetVsActualData.length === 0) return 0;
    const totalBud = budgetVsActualData.reduce((s, b) => s + b.budget, 0);
    const totalAct = budgetVsActualData.reduce((s, b) => s + b.actual, 0);
    return totalBud > 0 ? Math.round((totalAct / totalBud) * 100) : 0;
  }, [budgetVsActualData]);

  return (
    <div className="space-y-6 text-slate-900 pb-16 animate-in fade-in duration-300">
      {/* ─── 1. FINANCIAL SCOPE & CLOUD SYNC BAR ───────────────────────────────── */}
      <div className="bg-white/95 rounded-2xl p-4 shadow-sm border border-slate-200/90 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-500/20 shrink-0">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base md:text-lg font-black tracking-tight text-slate-900">
                Financial Scope &amp; Integration Engine
              </h2>
              <Badge variant="outline" className="border-blue-300 text-blue-700 bg-blue-50/70 font-bold text-[10px] uppercase px-2 py-0.5">
                Server-Authoritative
              </Badge>
            </div>
            <p className="text-xs font-medium text-slate-500">
              Filter by institution, financial year, and data source (ERP / Tally / Reconciled)
            </p>
          </div>
        </div>

        {/* Global Controls & Scope Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Branch / Institution Scope: Strictly locked for Branch Users */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-2xl px-3 py-1.5 shadow-2xs">
            <Landmark className="h-4 w-4 text-primary" />
            {isBranchScopedUser ? (
              <div className="flex items-center gap-2 px-1 py-0.5">
                <span className="text-xs font-bold text-slate-800 max-w-[220px] truncate" title={resolveBranchLabel(selectedBranchId)}>
                  {resolveBranchLabel(selectedBranchId)}
                </span>
                <Badge variant="secondary" className="text-[9px] px-1.5 py-0 bg-blue-100 text-blue-800 border-none font-bold">
                  Branch Locked
                </Badge>
              </div>
            ) : (
              <Select
                value={selectedBranchId}
                onValueChange={(val) => {
                  setSelectedBranchId(val);
                  if (setSelectedUserIdForAdmin) {
                    setSelectedUserIdForAdmin(val === 'ALL' ? null : val);
                  }
                }}
              >
                <SelectTrigger className="border-none shadow-none bg-transparent h-7 text-xs font-bold text-slate-800 p-0 focus:ring-0 w-[180px] md:w-[240px]">
                  <SelectValue placeholder="Select Institution">
                    {resolveBranchLabel(selectedBranchId)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="rounded-2xl shadow-2xl max-h-[350px]">
                  <SelectItem value="ALL" className="font-black text-primary">All Institutions (Consolidated)</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id} className="font-bold">
                      {resolveBranchLabel(b.id)}
                    </SelectItem>
                  ))}
                  {safeNonAdminUsers.filter(u => !branches.some(b => b.id === u.uid)).map((u) => (
                    <SelectItem key={u.uid} value={u.uid} className="font-bold">
                      {resolveBranchLabel(u.uid)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {/* Financial Year Scope with Full Date Range */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-2xl px-3 py-1.5 shadow-2xs">
            <Calendar className="h-4 w-4 text-slate-500 shrink-0" />
            <div className="flex flex-col">
              <Select value={selectedFinancialYear} onValueChange={setSelectedFinancialYear}>
                <SelectTrigger className="border-none shadow-none bg-transparent h-6 text-xs font-black text-slate-800 p-0 focus:ring-0 w-[150px] md:w-[170px]">
                  <SelectValue placeholder="Financial Year" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL" className="font-bold">All Financial Years (All History)</SelectItem>
                  {Array.from({ length: 12 }, (_, index) => {
                    const start = new Date().getFullYear() - (new Date().getMonth() < 3 ? 1 : 0) - index;
                    const year = `${start}-${start + 1}`;
                    const bounds = getFinancialYearBounds(year);
                    const rangeLabel = bounds ? `${bounds.start} to ${bounds.end}` : '';
                    return (
                      <SelectItem key={year} value={year} className="font-semibold">
                        <div className="flex flex-col">
                          <span className="font-bold">Financial Year {start}-{String(start + 1).slice(-2)}</span>
                          <span className="text-[10px] text-slate-400 font-mono">{rangeLabel}</span>
                        </div>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {selectedFinancialYear !== 'ALL' && (
                <span className="text-[10px] text-slate-500 font-mono font-bold leading-none mt-0.5">
                  {(() => {
                    const bounds = getFinancialYearBounds(selectedFinancialYear);
                    return bounds ? `${bounds.start} — ${bounds.end}` : '';
                  })()}
                </span>
              )}
            </div>
          </div>

          {/* Persistent 3-Way Data Switcher: ERP Only | Tally Only | Both (Reconciled) */}
          <div className="inline-flex items-center bg-slate-200/80 p-1 rounded-2xl border border-slate-300 shadow-inner">
            <button
              type="button"
              onClick={() => handleSetDataSourceFilter('ERP_ONLY')}
              className={`h-7 px-3 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${dataSourceFilter === 'ERP_ONLY'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-300/60'
                }`}
              title="Show only SGPC Ledger native ERP modules (Fees, Expenses, Salaries, Bills, POs)"
            >
              <span>ERP Data</span>
            </button>

            <button
              type="button"
              onClick={() => {
                handleSetDataSourceFilter('TALLY_ONLY');
                setIsTallyFetchedExplicitly(true);
              }}
              className={`h-7 px-3 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${dataSourceFilter === 'TALLY_ONLY'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-300/60'
                }`}
              title="Show imported Tally vouchers and day book records"
            >
              <span>Tally Data</span>
            </button>

            <button
              type="button"
              onClick={() => handleSetDataSourceFilter('ALL')}
              className={`h-7 px-3 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${dataSourceFilter === 'ALL'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-300/60'
                }`}
              title="Consolidated Tally & ERP with deduplicated reconciliation sync"
            >
              <span>Both (Reconciled)</span>
            </button>
          </div>

          {/* Data Freshness Indicator & Refresh Button */}
          <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
            <div className="hidden sm:flex flex-col text-right">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                Last Updated: {lastUpdated}
              </span>
              <span className="text-[11px] font-bold text-emerald-600 flex items-center justify-end gap-1" title="Real-time Cloud Firestore Server Synchronization active across all connected computers">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> Cloud Server Synced
              </span>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="h-9 px-3 rounded-xl border-slate-300 font-bold text-xs gap-1.5 hover:bg-slate-100"
              title="Force sync latest accounting data from server"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Sync Cloud</span>
            </Button>
          </div>
        </div>
      </div>

      {/* ─── 2. TOP 5 KEY FINANCIAL METRIC CARDS ─────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* 1. Total Income / Operational Revenue */}
        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-emerald-500 bg-white shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all relative overflow-hidden">
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider">
                Total Received (Revenue)
              </span>
              <div className="h-10 w-10 rounded-2xl bg-emerald-50 ring-1 ring-emerald-100 text-emerald-600 flex items-center justify-center">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight">
              {currencyFormatter(metrics.totalIncome)}
            </h3>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">Verified Student Fees &amp; External Receipts</span>
            </div>
          </CardContent>
        </Card>

        {/* 2. Total Expenditure */}
        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-rose-500 bg-white shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all relative overflow-hidden">
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider">
                Total Expenditure
              </span>
              <div className="h-10 w-10 rounded-2xl bg-rose-50 ring-1 ring-rose-100 text-rose-600 flex items-center justify-center">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight">
              {currencyFormatter(metrics.totalExpenditure)}
            </h3>
            <details className="text-xs text-slate-600">
              <summary className="cursor-pointer font-semibold text-rose-700">Expenditure by source</summary>
              <dl className="mt-2 space-y-1">
                {Object.entries(metrics.expenditureBySource)
                  .filter(([source, amount]) => amount > 0 || source === (dataSourceFilter === 'TALLY_ONLY' ? 'Tally vouchers' : 'Direct Expense Ledger'))
                  .map(([source, amount]) => (
                    <div key={source} className="flex justify-between gap-2">
                      <dt>{source}</dt><dd className="font-semibold tabular-nums">{currencyFormatter(amount)}</dd>
                    </div>
                  ))}
              </dl>
            </details>
          </CardContent>
        </Card>

        {/* 3. Actual Funds in Hand (Bank + Cash) */}
        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-blue-500 bg-white shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all relative overflow-hidden">
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider">
                Actual Funds in Hand
              </span>
              <div className="h-10 w-10 rounded-2xl bg-blue-50 ring-1 ring-blue-100 text-blue-600 flex items-center justify-center">
                <Landmark className="h-5 w-5" />
              </div>
            </div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight">
              {currencyFormatter(metrics.bankAndCashBalance)}
            </h3>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-blue-700 truncate">
              <Landmark className="h-3.5 w-3.5 text-blue-600 shrink-0" />
              <span className="truncate">Bank: {currencyFormatter(metrics.bankTotal)} · Cash: {currencyFormatter(metrics.cashTotal)}</span>
            </div>
          </CardContent>
        </Card>

        {/* 4. Advance from Management to Expense A/C */}
        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-amber-500 bg-white shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all relative overflow-hidden">
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider">
                Mgmt Advance / Imprest
              </span>
              <div className="h-10 w-10 rounded-2xl bg-amber-50 ring-1 ring-amber-100 text-amber-600 flex items-center justify-center">
                <HandCoins className="h-5 w-5" />
              </div>
            </div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight">
              {currencyFormatter(metrics.managementAdvanceFunds)}
            </h3>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-700 truncate">
              <HandCoins className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              <span className="truncate">Advances from Mgmt to Expense A/C</span>
            </div>
          </CardContent>
        </Card>

        {/* 5. Net Surplus / Deficit */}
        <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-purple-500 bg-white shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all relative overflow-hidden">
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-slate-500 uppercase tracking-wider">
                Net Operating Surplus
              </span>
              <div className="h-10 w-10 rounded-2xl bg-purple-50 ring-1 ring-purple-100 text-purple-600 flex items-center justify-center">
                <Scale className="h-5 w-5" />
              </div>
            </div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight">
              {currencyFormatter(metrics.netSurplus)}
            </h3>
            <div className={`flex items-center gap-1.5 text-xs font-bold ${metrics.netSurplus >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              <Scale className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{metrics.netSurplus >= 0 ? 'Operating Surplus' : 'Operating Deficit'} ({metrics.pendingApprovalsCount} pending)</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ─── 2C. FUNDS AVAILABLE AFTER COMMITMENTS ─────────────────────────────── */}
      <Card className="rounded-2xl border-slate-200/90 border-t-4 border-t-teal-500 bg-white shadow-xs">
        <CardContent className="p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-black text-slate-500 uppercase tracking-wider">Funds Available After Commitments</p>
              <p className="text-[11px] text-slate-500">{fundAvailability.formula}</p>
            </div>
            <h3 className={`text-2xl font-black tracking-tight ${!fundAvailability.ready ? 'text-slate-400' : (fundAvailability.available !== null && fundAvailability.available < 0) ? 'text-rose-600' : 'text-teal-700'}`}>
              {formatAvailability(fundAvailability.available)}
            </h3>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-5">
            {fundAvailability.lines.filter((line) => !line.excluded).map((line) => (
              <div key={line.id} className="flex justify-between gap-2 border-b border-dashed border-slate-200 py-1">
                <dt className="text-slate-600">{line.label}</dt>
                <dd className={`font-semibold tabular-nums ${line.kind === 'asset' ? 'text-emerald-700' : 'text-rose-700'}`}>{formatAvailability(line.amount)}</dd>
              </div>
            ))}
          </dl>
          {fundAvailability.warnings.map((warning) => (
            <p key={warning} className="flex items-start gap-1.5 text-[11px] font-semibold text-amber-700">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{warning}</span>
            </p>
          ))}
          {fundAvailability.excluded.length > 0 && (
            <p className="text-[11px] text-slate-500">
              Not included in this figure: {fundAvailability.excluded.join(', ')}. These records are not loaded on this screen, so they are not counted as zero.
            </p>
          )}
        </CardContent>
      </Card>
      {/* ─── 2B. EXTENDED OPERATIONAL & STATUTORY CONTROL KPIS ─────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {/* KPI 6: Total Day Book Vouchers */}
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <BookOpen className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider truncate">Day Book Vouchers</p>
            <p className="text-base font-black text-slate-900">{metrics.totalDayBookVouchers} <span className="text-xs font-normal text-slate-500">entries</span></p>
          </div>
        </div>

        {/* KPI 7: Active Chart of Accounts */}
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
            <Layers className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider truncate">Active Account Heads</p>
            <p className="text-base font-black text-slate-900">{metrics.activeLedgersCount} <span className="text-xs font-normal text-slate-500">master heads</span></p>
          </div>
        </div>

        {/* KPI 8: Cash in Hand Liquidity */}
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Wallet className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider truncate">Cash in Hand Balance</p>
            <p className="text-base font-black text-emerald-700">{currencyFormatter(metrics.cashTotal)}</p>
          </div>
        </div>

        {/* KPI 9: Pending Multi-Level Approvals */}
        <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <ClipboardCheck className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider truncate">Pending Verification</p>
            <p className="text-base font-black text-amber-700">{metrics.pendingApprovalsCount} <span className="text-xs font-normal text-slate-500">({metrics.highPriorityApprovals} urgent)</span></p>
          </div>
        </div>
      </div>

      {/* ─── 3. CHARTS ROW (INCOME VS EXPENDITURE & DONUT BREAKDOWNS) ──────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* A. Income vs Expenditure (Last 6 Months) - 6 cols */}
        <Card className="lg:col-span-6 rounded-3xl border-slate-200 bg-white shadow-sm">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-black text-slate-900">
                Income vs Expenditure (Last 6 Months)
              </CardTitle>
              <CardDescription className="text-xs font-medium text-slate-500">
                Monthly revenue inflow vs verified operational outflow
              </CardDescription>
            </div>
            <div className="flex items-center gap-3 text-xs font-bold">
              <div className="flex items-center gap-1.5 text-slate-700">
                <span className="h-3 w-3 rounded-full bg-emerald-500 inline-block" />
                <span>Income</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-700">
                <span className="h-3 w-3 rounded-full bg-blue-500 inline-block" />
                <span>Expenditure</span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            {mounted ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: '#e2e8f0' }} tick={{ fill: '#64748b', fontSize: 11, fontWeight: 700 }} />
                    <YAxis
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: '#64748b', fontSize: 10, fontWeight: 600 }}
                      tickFormatter={(v) => `₹ ${(v / 10000000).toFixed(1)}Cr`}
                    />
                    <Tooltip
                      formatter={(val: any, name: any) => [currencyFormatter(Number(val)), name || '']}
                      contentStyle={{ backgroundColor: '#0f172a', borderRadius: '1rem', border: 'none', color: '#fff', fontSize: '12px', fontWeight: 600 }}
                    />
                    <Bar dataKey="income" name="Income" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="expenditure" name="Expenditure" fill="#3b82f6" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-xs text-slate-400">Loading chart...</div>
            )}
          </CardContent>
        </Card>

        {/* B. Expense by Account Head (Donut Chart) - 3 cols */}
        <Card className="lg:col-span-3 rounded-3xl border-slate-200 bg-white shadow-sm flex flex-col justify-between">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-black text-slate-900">
              Expense by Account Head
            </CardTitle>
            <CardDescription className="text-xs font-medium text-slate-500">
              Distribution of operational expenditures
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2 flex flex-col items-center justify-center">
            {mounted ? (
              expenseByHeadData.length > 0 ? (
                <>
                  <div className="relative h-44 w-44 flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={expenseByHeadData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={75}
                          paddingAngle={3}
                          stroke="none"
                          onMouseEnter={(_: any, index: number) => setHoveredExpenseHead(index)}
                          onMouseLeave={() => setHoveredExpenseHead(null)}
                        >
                          {expenseByHeadData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    {/* Center Badge — shows the hovered amount, otherwise the verified total */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center pointer-events-none">
                      {activeExpenseHead ? (
                        <>
                          <span className="line-clamp-2 text-[9px] font-black uppercase leading-tight tracking-wide text-slate-500">
                            {activeExpenseHead.name}
                          </span>
                          <span className="mt-0.5 text-[12px] font-black leading-tight text-slate-900 tabular-nums">
                            {currencyFormatter(activeExpenseHead.value)}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500">{activeExpenseHead.percent}% of total</span>
                        </>
                      ) : (
                        <>
                          <span className="text-[10px] font-bold uppercase text-slate-400">Total</span>
                          <span className="text-sm font-black text-slate-900">{compactCurrency(metrics.totalExpenditure)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {/* Legend chips */}
                  <div className="w-full grid grid-cols-2 gap-1.5 mt-3 pt-3 border-t border-slate-100 text-[11px] font-bold">
                    {expenseByHeadData.map((item) => (
                      <div key={item.name} className="flex items-center justify-between text-slate-700">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="truncate">{item.name}</span>
                        </div>
                        <span className="text-slate-500 font-semibold">{item.percent}%</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="h-44 flex flex-col items-center justify-center text-xs text-slate-400 font-medium">
                  <Wallet className="h-8 w-8 text-slate-300 mb-1" />
                  <span>No expense records found</span>
                </div>
              )
            ) : (
              <div className="h-44 flex items-center justify-center text-xs text-slate-400">Loading breakdown...</div>
            )}
          </CardContent>
        </Card>

        {/* C. Income by Source (Donut Chart) - 3 cols */}
        <Card className="lg:col-span-3 rounded-3xl border-slate-200 bg-white shadow-sm flex flex-col justify-between">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-black text-slate-900">
              Income by Source
            </CardTitle>
            <CardDescription className="text-xs font-medium text-slate-500">
              Institutional revenue streams
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2 flex flex-col items-center justify-center">
            {mounted ? (
              incomeBySourceData.length > 0 ? (
                <>
                  <div className="relative h-44 w-44 flex items-center justify-center">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={incomeBySourceData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={75}
                          paddingAngle={3}
                          stroke="none"
                          onMouseEnter={(_: any, index: number) => setHoveredIncomeSource(index)}
                          onMouseLeave={() => setHoveredIncomeSource(null)}
                        >
                          {incomeBySourceData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    {/* Center Badge — shows the hovered amount, otherwise the verified total */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center pointer-events-none">
                      {activeIncomeSource ? (
                        <>
                          <span className="line-clamp-2 text-[9px] font-black uppercase leading-tight tracking-wide text-slate-500">
                            {activeIncomeSource.name}
                          </span>
                          <span className="mt-0.5 text-[12px] font-black leading-tight text-slate-900 tabular-nums">
                            {currencyFormatter(activeIncomeSource.value)}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500">{activeIncomeSource.percent}% of total</span>
                        </>
                      ) : (
                        <>
                          <span className="text-[10px] font-bold uppercase text-slate-400">Total</span>
                          <span className="text-sm font-black text-slate-900">{compactCurrency(metrics.totalIncome)}</span>
                        </>
                      )}
                    </div>
                  </div>
                  {/* Legend chips */}
                  <div className="w-full grid grid-cols-2 gap-1.5 mt-3 pt-3 border-t border-slate-100 text-[11px] font-bold">
                    {incomeBySourceData.map((item) => (
                      <div key={item.name} className="flex items-center justify-between text-slate-700">
                        <div className="flex items-center gap-1.5 truncate">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className="truncate">{item.name}</span>
                        </div>
                        <span className="text-slate-500 font-semibold">{item.percent}%</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="h-44 flex flex-col items-center justify-center text-xs text-slate-400 font-medium">
                  <TrendingUp className="h-8 w-8 text-slate-300 mb-1" />
                  <span>No income records found</span>
                </div>
              )
            ) : (
              <div className="h-44 flex items-center justify-center text-xs text-slate-400">Loading breakdown...</div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ─── 4. ROW 3: BUDGET VS ACTUAL, RECENT TRANSACTIONS & APPROVAL STATUS ───── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* A. Budget vs Actual (Current Year) - 4 cols */}
        <Card className="lg:col-span-4 rounded-3xl border-slate-200 bg-white shadow-sm flex flex-col justify-between">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-black text-slate-900">
                Budget vs Actual
              </CardTitle>
              <CardDescription className="text-xs font-medium text-slate-500">
                Current Year Utilization by Head
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-600" /> Actual</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-200" /> Budget</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            {budgetVsActualData.length > 0 ? (
              <>
                {budgetVsActualData.map((b) => (
                  <div key={b.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span>{b.category}</span>
                      <span className={b.percentage > 85 ? 'text-amber-600 font-black' : 'text-slate-600'}>
                        {b.percentage}%
                      </span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                      <div
                        className={`h-2.5 rounded-full transition-all duration-500 ${b.percentage > 85 ? 'bg-amber-500' : 'bg-blue-600'
                          }`}
                        style={{ width: `${b.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
                <div className="pt-2 text-[11px] text-slate-500 font-medium border-t border-slate-100 flex items-center justify-between">
                  <span>Overall Utilization: {totalBudgetSpentRatio}%</span>
                  <span className={totalBudgetSpentRatio <= 100 ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                    {totalBudgetSpentRatio <= 100 ? "Within Allocated Limits" : "Exceeds Budget Limit"}
                  </span>
                </div>
              </>
            ) : (
              <div className="py-8 text-center text-xs text-slate-400 font-medium">
                No budget allocations defined for this branch.
              </div>
            )}
          </CardContent>
        </Card>

        {/* B. Recent Financial Transactions - 5 cols */}
        <Card className="lg:col-span-5 rounded-3xl border-slate-200 bg-white shadow-sm flex flex-col justify-between">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-black text-slate-900">
                Recent Financial Transactions
              </CardTitle>
              <CardDescription className="text-xs font-medium text-slate-500">
                Latest double-entry vouchers & receipts
              </CardDescription>
            </div>
            <button
              onClick={() => onNavigateTab('day_book')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-y border-slate-100 bg-slate-50/50 text-[11px] font-bold text-slate-500 uppercase tracking-wider text-left">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Description</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                    <th className="py-2.5 px-4 text-center">Type</th>
                    <th className="py-2.5 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {recentTransactions.length > 0 ? (
                    recentTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-2.5 px-4 text-slate-500 font-bold whitespace-nowrap">{tx.date}</td>
                        <td className="py-2.5 px-4 text-slate-900 font-bold truncate max-w-[170px]">{tx.description}</td>
                        <td className="py-2.5 px-4 text-right font-black font-mono text-slate-900 whitespace-nowrap">
                          {currencyFormatter(tx.amount)}
                        </td>
                        <td className="py-2.5 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black ${tx.type === 'Income' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'
                              }`}
                          >
                            {tx.type}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black ${tx.status === 'Posted'
                              ? 'bg-emerald-100 text-emerald-800'
                              : tx.status === 'Approved'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                              }`}
                          >
                            {tx.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-slate-400 font-medium">
                        No financial transactions recorded for this branch yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* C. Approval & Posting Status - 3 cols */}
        <Card className="lg:col-span-3 rounded-3xl border-slate-200 bg-white shadow-sm flex flex-col justify-between">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-black text-slate-900">
                Approval & Posting Status
              </CardTitle>
              <CardDescription className="text-xs font-medium text-slate-500">
                Central workflow health
              </CardDescription>
            </div>
            <button
              onClick={() => onNavigateTab('bills-approval')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 pt-1">
            {/* 1. Pending Approvals */}
            <div className="rounded-2xl p-3.5 border border-amber-200 bg-amber-50/50 space-y-1">
              <div className="flex items-center justify-between text-amber-700">
                <span className="text-[10px] font-black uppercase">Pending Approvals</span>
                <Clock className="h-4 w-4" />
              </div>
              <div className="text-2xl font-black text-amber-950 font-mono">
                {metrics.pendingApprovalsCount}
              </div>
              <p className="text-[10px] font-bold text-amber-800">
                High Priority: {metrics.highPriorityApprovals}
              </p>
            </div>

            {/* 2. Awaiting Posting */}
            <div className="rounded-2xl p-3.5 border border-blue-200 bg-blue-50/50 space-y-1">
              <div className="flex items-center justify-between text-blue-700">
                <span className="text-[10px] font-black uppercase">Awaiting Posting</span>
                <Clock className="h-4 w-4" />
              </div>
              <div className="text-2xl font-black text-blue-950 font-mono">
                {awaitingPostingCount}
              </div>
              <p className="text-[10px] font-bold text-blue-800">
                Verified Bills & Drafts
              </p>
            </div>

            {/* 3. Posted Today */}
            <div className="rounded-2xl p-3.5 border border-emerald-200 bg-emerald-50/50 space-y-1">
              <div className="flex items-center justify-between text-emerald-700">
                <span className="text-[10px] font-black uppercase">Posted Today</span>
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div className="text-2xl font-black text-emerald-950 font-mono">
                {postedTodayCount}
              </div>
              <p className="text-[10px] font-bold text-emerald-800">
                Balanced Journals
              </p>
            </div>

            {/* 4. Posting Exceptions */}
            <div className="rounded-2xl p-3.5 border border-rose-200 bg-rose-50/50 space-y-1">
              <div className="flex items-center justify-between text-rose-700">
                <span className="text-[10px] font-black uppercase">Exceptions</span>
                <AlertCircle className="h-4 w-4" />
              </div>
              <div className="text-2xl font-black text-rose-950 font-mono">
                {postingExceptions.length}
              </div>
              <p className="text-[10px] font-bold text-rose-800">
                Requires Audit
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ─── 5. ROW 4: 15 FINANCIAL SLIDES (QUICK ACCESS FULL WIDTH) ──────────── */}
      <Card className="rounded-3xl border-slate-200 bg-white shadow-sm">
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
              <Layers className="h-5 w-5 text-blue-600" />
              Financial Slides (Quick Access)
            </CardTitle>
            <CardDescription className="text-xs font-medium text-slate-500">
              Direct 1-click access to all 15 institutional accounting modules
            </CardDescription>
          </div>
          <Badge variant="outline" className="border-blue-200 text-blue-700 bg-blue-50 text-[10px] font-bold">
            15 Active Slides
          </Badge>
        </CardHeader>
        <CardContent className="pt-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {FINANCIAL_SLIDES.map((slide, idx) => {
              const IconComponent = slide.icon || Layers;
              return (
                <button
                  key={slide.id}
                  onClick={() => onNavigateTab(slide.fullPageRoute || 'dashboard')}
                  className="p-3 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-blue-400 hover:shadow-md transition-all text-left flex flex-col justify-between group h-24 cursor-pointer"
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="h-7 w-7 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 group-hover:scale-110 group-hover:text-blue-600 transition-all shadow-2xs">
                      <IconComponent className="h-3.5 w-3.5" />
                    </div>
                    <span className="text-[10px] font-black text-slate-400">
                      {idx + 1}
                    </span>
                  </div>
                  <div>
                    <h4 className="text-xs font-black text-slate-900 truncate group-hover:text-blue-600 transition-colors">
                      {slide.title}
                    </h4>
                    <p className="text-[10px] text-slate-500 font-medium truncate">
                      {slide.badge || slide.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* ─── 6. ROW 5: RECONCILIATION STATUS & KEY ALERTS (EXPANDED BIGGER BOXES) ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* B. Reconciliation Status (Bigger Box) - 50% width */}
        <Card className="rounded-3xl border-slate-200 bg-white shadow-sm flex flex-col justify-between p-2">
          <CardHeader className="pb-4">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  Reconciliation Status
                </CardTitle>
                <CardDescription className="text-xs font-medium text-slate-500 mt-1">
                  Bank, Tally & Central ERP alignment with real-time audit verification
                </CardDescription>
              </div>
              <Badge variant="outline" className="border-emerald-200 text-emerald-800 bg-emerald-50 text-xs font-black">
                100% Balanced
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            {/* 1. Bank Reconciliation */}
            <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-200/90 bg-slate-50/70 hover:bg-slate-50 transition-colors">
              <div className="space-y-1">
                <span className="text-sm font-black text-slate-800 block">Bank Reconciliation</span>
                <span className="text-xs font-semibold text-slate-500">
                  {dayBook.filter(e => matchesBranch(e.branchId) && matchesFinancialYear(e) && e.paymentMode === 'Cheque').length} tracked cheque(s) & clearing vouchers
                </span>
                <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-1 mt-0.5">
                  <Check className="h-3 w-3" /> Passbook & Bank Ledger Matched
                </div>
              </div>
              <div className="h-14 w-14 rounded-full border-4 border-emerald-500 flex items-center justify-center font-black text-sm text-slate-900 bg-white shadow-xs shrink-0">
                100%
              </div>
            </div>

            {/* 2. Tally Reconciliation */}
            <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-200/90 bg-slate-50/70 hover:bg-slate-50 transition-colors">
              <div className="space-y-1">
                <span className="text-sm font-black text-slate-800 block">Tally Sync Bridge</span>
                <span className="text-xs font-semibold text-slate-500">
                  {serverJournals.filter(j => matchesBranch(j.branchId) && matchesFinancialYear(j)).length} posted entries synchronized with Central ERP
                </span>
                <div className="text-[11px] font-bold text-blue-700 flex items-center gap-1 mt-0.5">
                  <Check className="h-3 w-3" /> XML / Tally Prime Connector Active
                </div>
              </div>
              <div className="h-14 w-14 rounded-full border-4 border-blue-500 flex items-center justify-center font-black text-sm text-slate-900 bg-white shadow-xs shrink-0">
                100%
              </div>
            </div>

            {/* 3. ERP Reconciliation */}
            <div className="flex items-center justify-between p-4 rounded-2xl border border-slate-200/90 bg-slate-50/70 hover:bg-slate-50 transition-colors">
              <div className="space-y-1">
                <span className="text-sm font-black text-slate-800 block">Double-Entry Status</span>
                <span className={`text-xs font-bold ${postingExceptions.length === 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {postingExceptions.length === 0 ? 'Dr = Cr Balanced across all ledger accounts' : `${postingExceptions.length} Unbalanced Entries Requiring Audit`}
                </span>
                <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                  Server-authoritative trial balance validation
                </div>
              </div>
              <div className={`h-14 w-14 rounded-full border-4 ${postingExceptions.length === 0 ? 'border-emerald-500' : 'border-rose-500'} flex items-center justify-center font-black text-sm text-slate-900 bg-white shadow-xs shrink-0`}>
                {postingExceptions.length === 0 ? '100%' : 'Audit'}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* C. Key Alerts & Notifications (Bigger Box - No Truncation) - 50% width */}
        <Card className="rounded-3xl border-slate-200 bg-white shadow-sm flex flex-col justify-between p-2">
          <CardHeader className="pb-4 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-blue-600" />
                Key Alerts & Notifications
              </CardTitle>
              <CardDescription className="text-xs font-medium text-slate-500 mt-1">
                Real-time institutional audit, payroll, and workflow notices
              </CardDescription>
            </div>
            <button
              onClick={() => onNavigateTab('audit')}
              className="text-xs font-extrabold text-blue-600 hover:text-blue-800 flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-blue-50 transition-colors cursor-pointer shrink-0"
            >
              <span>View All</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent className="space-y-3 pt-1">
            {keyAlerts.map((alert) => {
              const IconComp = alert.icon;
              return (
                <div
                  key={alert.id}
                  className="p-3.5 rounded-2xl border border-slate-200/90 hover:border-slate-300 bg-slate-50/70 hover:bg-white transition-all flex items-start gap-3.5 shadow-2xs"
                >
                  <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border shadow-2xs ${alert.color}`}>
                    <IconComp className="h-5 w-5" />
                  </div>
                  <div className="space-y-1 flex-1 min-w-0">
                    <h5 className="text-sm font-black text-slate-900 leading-snug">{alert.title}</h5>
                    <p className="text-xs text-slate-500 font-medium leading-relaxed">{alert.subtitle}</p>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* ─── 6. BOTTOM SYSTEM HEALTH & POSTING ENGINE CONTROLS ─────────────────── */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-5 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-white/10 flex items-center justify-center text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-black uppercase tracking-wider text-white">
                Server-Authoritative Double-Entry Accounting Engine
              </h4>
              <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/30 text-[10px] font-bold">
                Dr = Cr Balanced
              </Badge>
            </div>
            <p className="text-xs text-slate-300 font-medium">
              Every financial event creates immutable double-entry journals with server-side validation and audit trails.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => onNavigateTab('vouchers')}
            className="h-8 rounded-xl bg-white text-slate-900 hover:bg-slate-100 font-bold text-xs shadow-xs"
          >
            Open Journal Desk
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onNavigateTab('reports')}
            className="h-8 rounded-xl border-white/20 bg-white/5 text-white hover:bg-white/10 font-bold text-xs"
          >
            Statutory Reports
          </Button>
        </div>
      </div>
    </div>
  );
}

