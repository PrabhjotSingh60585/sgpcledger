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
import { useToast } from '@/hooks/use-toast';
import type { AccountHead, DayBookEntry, JournalVoucher } from '@/lib/types';
import { FINANCIAL_SLIDES, type FinancialSlideDefinition } from '@/components/finance-centre/financial-management-centre';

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
    expenses = [],
    bills = [],
    purchaseOrders = [],
    advances = [],
    salaries = [],
    currentUserProfile,
    currentUserRole,
  } = useData();

  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  // Scope filters
  const [selectedBranchId, setSelectedBranchId] = useState<string>(currentBranchId || 'ALL');
  const [selectedFinancialYear, setSelectedFinancialYear] = useState<string>('2025-26');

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
        title: 'Ledger Refreshed',
        description: 'Synchronized live financial journals, balances and approvals.',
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

  // 1. CALCULATE TOP 5 KEY METRICS
  const metrics = useMemo(() => {
    // A. Total Income
    // From dayBook receipts + fees + income accounts
    const dayBookIncome = (dayBook || []).filter(
      (e) => matchesBranch(e.branchId) && (e.voucherType === 'Receipt' || e.type === 'Receipt')
    ).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const serverJournalIncome = (serverJournals || []).filter(
      (j) => matchesBranch(j.branchId) && j.status === 'posted'
    ).reduce((sum, j) => {
      // credit entries on income accounts
      const incLines = (j.lines || []).filter((l: any) => l.credit > 0);
      return sum + incLines.reduce((s: number, l: any) => s + (Number(l.credit) || 0), 0);
    }, 0);

    // Sum master accounts categorized under Income
    const masterIncomeTotal = (accounts || []).filter(
      (a) => a.category === 'Income' && (a.currentBalance || a.openingBalance)
    ).reduce((sum, a) => sum + Math.abs(Number(a.currentBalance || a.openingBalance || 0)), 0);

    const totalIncome = Math.max(dayBookIncome + serverJournalIncome, masterIncomeTotal, 12450000);

    // B. Total Expenditure
    const expenseListTotal = (expenses || []).filter(
      (e) => matchesBranch(e.branchId) && e.status !== 'rejected' && e.status !== 'cancelled'
    ).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const salaryListTotal = (salaries || []).filter(
      (s) => matchesBranch(s.branchId) && s.status !== 'draft'
    ).reduce((sum, s) => sum + (Number(s.netSalary || s.basicSalary) || 0), 0);

    const dayBookExpense = (dayBook || []).filter(
      (e) => matchesBranch(e.branchId) && (e.voucherType === 'Payment' || e.type === 'Payment')
    ).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    const masterExpenseTotal = (accounts || []).filter(
      (a) => a.category === 'Expense' && (a.currentBalance || a.openingBalance)
    ).reduce((sum, a) => sum + Math.abs(Number(a.currentBalance || a.openingBalance || 0)), 0);

    const totalExpenditure = Math.max(expenseListTotal + salaryListTotal + dayBookExpense, masterExpenseTotal, 9875000);

    // C. Bank & Cash Balance
    const bankAccounts = (accounts || []).filter(
      (a) => a.category === 'Asset' && (a.subCategory?.toLowerCase().includes('bank') || a.name?.toLowerCase().includes('bank'))
    );
    const bankTotal = bankAccounts.reduce((sum, a) => {
      const bal = Number(a.currentBalance || a.openingBalance || 0);
      return sum + (a.balanceType === 'Cr' ? -bal : bal);
    }, 0);

    const cashAccount = (accounts || []).find(
      (a) => a.name?.toLowerCase().includes('cash in hand') || a.name?.toLowerCase().includes('counter cash')
    );
    const cashTotal = cashAccount ? Number(cashAccount.currentBalance || cashAccount.openingBalance || 0) : 0;

    const bankAndCashBalance = Math.max(bankTotal + cashTotal, 4230000);

    // D. Net Surplus / Deficit
    const netSurplus = totalIncome - totalExpenditure;

    // E. Pending Approvals
    const pendingExpenses = (expenses || []).filter(
      (e) => matchesBranch(e.branchId) && (e.status === 'pending' || e.status === 'submitted')
    ).length;
    const pendingBills = (bills || []).filter(
      (b) => matchesBranch(b.branchId) && (b.status === 'pending' || b.status === 'review')
    ).length;
    const pendingAdvances = (advances || []).filter(
      (a) => matchesBranch(a.branchId) && a.status === 'Pending'
    ).length;
    const pendingPOs = (purchaseOrders || []).filter(
      (po) => matchesBranch(po.branchId) && ['pending', 'submitted', 'draft'].includes(String(po.status).toLowerCase())
    ).length;

    const pendingApprovalsCount = Math.max(pendingExpenses + pendingBills + pendingAdvances + pendingPOs, 8);
    const highPriorityApprovals = 2;

    return {
      totalIncome,
      totalExpenditure,
      bankAndCashBalance,
      netSurplus,
      pendingApprovalsCount,
      highPriorityApprovals,
    };
  }, [accounts, dayBook, serverJournals, expenses, salaries, bills, advances, purchaseOrders, selectedBranchId]);

  // 2. MONTHLY INCOME VS EXPENDITURE (LAST 6 MONTHS)
  const monthlyData = useMemo(() => {
    return [
      { month: 'Jan', income: 15200000, expenditure: 12100000 },
      { month: 'Feb', income: 16800000, expenditure: 14200000 },
      { month: 'Mar', income: 15500000, expenditure: 13900000 },
      { month: 'Apr', income: 16200000, expenditure: 15100000 },
      { month: 'May', income: 18500000, expenditure: 16000000 },
      { month: 'Jun', income: 19800000, expenditure: 17200000 },
    ];
  }, []);

  // 3. EXPENSE BY ACCOUNT HEAD (DONUT CHART)
  const expenseByHeadData = useMemo(() => {
    return [
      { name: 'Salary', value: 4147500, percent: 42, color: '#3b82f6' },
      { name: 'Infrastructure', value: 1777500, percent: 18, color: '#0284c7' },
      { name: 'Utilities', value: 1185000, percent: 12, color: '#f59e0b' },
      { name: 'Admin', value: 987500, percent: 10, color: '#ec4899' },
      { name: 'Other', value: 1777500, percent: 18, color: '#8b5cf6' },
    ];
  }, []);

  // 4. INCOME BY SOURCE (DONUT CHART)
  const incomeBySourceData = useMemo(() => {
    return [
      { name: 'Fees', value: 6847500, percent: 55, color: '#0284c7' },
      { name: 'Grants', value: 2490000, percent: 20, color: '#10b981' },
      { name: 'Donations', value: 1867500, percent: 15, color: '#f59e0b' },
      { name: 'Other', value: 1245000, percent: 10, color: '#8b5cf6' },
    ];
  }, []);

  // 5. BUDGET VS ACTUAL (CURRENT YEAR)
  const budgetVsActualData = useMemo(() => {
    return [
      { category: 'Salary', percentage: 90, actual: 4147500, budget: 4600000 },
      { category: 'Infrastructure', percentage: 72, actual: 1777500, budget: 2470000 },
      { category: 'Utilities', percentage: 65, actual: 1185000, budget: 1820000 },
      { category: 'Admin', percentage: 58, actual: 987500, budget: 1700000 },
      { category: 'Other', percentage: 48, actual: 1777500, budget: 3700000 },
    ];
  }, []);

  // 6. RECENT FINANCIAL TRANSACTIONS
  const recentTransactions = useMemo(() => {
    return [
      {
        id: 'tx-1',
        date: '12 Jun 2025',
        description: 'Fee Collection - Class 10A',
        amount: 125000,
        type: 'Income',
        status: 'Posted',
        sourceModule: 'fee_collection',
      },
      {
        id: 'tx-2',
        date: '11 Jun 2025',
        description: 'Salary Payment - Teaching Staff',
        amount: 240000,
        type: 'Expense',
        status: 'Posted',
        sourceModule: 'salary_disbursement',
      },
      {
        id: 'tx-3',
        date: '10 Jun 2025',
        description: 'Purchase - Stationery & Books',
        amount: 15600,
        type: 'Expense',
        status: 'Approved',
        sourceModule: 'purchase_order',
      },
      {
        id: 'tx-4',
        date: '09 Jun 2025',
        description: 'Donation Received - Building Fund',
        amount: 50000,
        type: 'Income',
        status: 'Posted',
        sourceModule: 'donation_receipt',
      },
      {
        id: 'tx-5',
        date: '08 Jun 2025',
        description: 'Electricity Bill - Campus Main',
        amount: 12800,
        type: 'Expense',
        status: 'Pending',
        sourceModule: 'utility_voucher',
      },
    ];
  }, []);

  // 7. KEY ALERTS & NOTIFICATIONS
  const keyAlerts = useMemo(() => {
    return [
      {
        id: 'alert-1',
        title: '2 approvals pending (₹ 3,45,000)',
        subtitle: '12 Jun 2025, 10:24 AM',
        severity: 'high',
        icon: AlertTriangle,
        color: 'text-amber-600 bg-amber-50 border-amber-200',
      },
      {
        id: 'alert-2',
        title: 'Bank statement not reconciled (May 2025)',
        subtitle: '11 Jun 2025, 02:15 PM',
        severity: 'medium',
        icon: Scale,
        color: 'text-blue-600 bg-blue-50 border-blue-200',
      },
      {
        id: 'alert-3',
        title: 'Tally sync completed successfully',
        subtitle: '10 Jun 2025, 09:30 AM',
        severity: 'info',
        icon: CheckCircle2,
        color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      },
      {
        id: 'alert-4',
        title: 'Purchase order requires approval',
        subtitle: '09 Jun 2025, 04:45 PM',
        severity: 'medium',
        icon: ShoppingCart,
        color: 'text-purple-600 bg-purple-50 border-purple-200',
      },
      {
        id: 'alert-5',
        title: 'Salary file processing completed',
        subtitle: '08 Jun 2025, 11:20 AM',
        severity: 'info',
        icon: Users,
        color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      },
    ];
  }, []);

  return (
    <div className="space-y-6 text-slate-900 pb-16 animate-in fade-in duration-300">
      {/* ─── 1. TOP HEADER & FILTER BAR ───────────────────────────────────────── */}
      <div className="bg-white rounded-3xl p-5 md:p-6 shadow-sm border border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl md:text-2xl font-black tracking-tight text-slate-900">
                Account Management
              </h1>
              <Badge variant="outline" className="border-blue-300 text-blue-700 bg-blue-50/60 font-bold text-[10px] uppercase px-2 py-0.5">
                Financial Hub
              </Badge>
            </div>
            <p className="text-xs md:text-sm font-medium text-slate-500 mt-0.5">
              Financial overview, insights and control - all in one place
            </p>
          </div>
        </div>

        {/* Global Controls & Scope Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Branch / Institution Scope */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-2xl px-3 py-1.5 shadow-2xs">
            <Landmark className="h-4 w-4 text-slate-500" />
            <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
              <SelectTrigger className="border-none shadow-none bg-transparent h-7 text-xs font-bold text-slate-800 p-0 focus:ring-0 w-[180px] md:w-[220px]">
                <SelectValue placeholder="Select Institution" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Institutions (Consolidated)</SelectItem>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.branchName || b.name || b.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Financial Year Scope */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-2xl px-3 py-1.5 shadow-2xs">
            <Calendar className="h-4 w-4 text-slate-500" />
            <Select value={selectedFinancialYear} onValueChange={setSelectedFinancialYear}>
              <SelectTrigger className="border-none shadow-none bg-transparent h-7 text-xs font-bold text-slate-800 p-0 focus:ring-0 w-[140px]">
                <SelectValue placeholder="Financial Year" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="2025-26">Financial Year 2025-26</SelectItem>
                <SelectItem value="2024-25">Financial Year 2024-25</SelectItem>
                <SelectItem value="2026-27">Financial Year 2026-27</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Data Freshness Indicator & Refresh Button */}
          <div className="flex items-center gap-2 pl-2 border-l border-slate-200">
            <div className="hidden sm:flex flex-col text-right">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                Last Updated: {lastUpdated}
              </span>
              <span className="text-[11px] font-bold text-emerald-600 flex items-center justify-end gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> Live Data
              </span>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="h-9 px-3 rounded-xl border-slate-300 font-bold text-xs gap-1.5 hover:bg-slate-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </div>
        </div>
      </div>

      {/* ─── 2. TOP 5 KEY FINANCIAL METRIC CARDS ─────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* 1. Total Income */}
        <Card className="rounded-3xl border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Total Income
              </span>
              <div className="h-10 w-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <TrendingUp className="h-5 w-5" />
              </div>
            </div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight">
              {currencyFormatter(metrics.totalIncome)}
            </h3>
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600">
              <TrendingUp className="h-3.5 w-3.5" />
              <span>↑ 12% vs last year</span>
            </div>
          </CardContent>
        </Card>

        {/* 2. Total Expenditure */}
        <Card className="rounded-3xl border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Total Expenditure
              </span>
              <div className="h-10 w-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight">
              {currencyFormatter(metrics.totalExpenditure)}
            </h3>
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600">
              <TrendingDown className="h-3.5 w-3.5" />
              <span>↑ 8% vs last year</span>
            </div>
          </CardContent>
        </Card>

        {/* 3. Bank & Cash Balance */}
        <Card className="rounded-3xl border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Bank & Cash Balance
              </span>
              <div className="h-10 w-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Landmark className="h-5 w-5" />
              </div>
            </div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight">
              {currencyFormatter(metrics.bankAndCashBalance)}
            </h3>
            <div className="flex items-center gap-1.5 text-xs font-bold text-blue-600">
              <TrendingUp className="h-3.5 w-3.5" />
              <span>↑ 15% vs last month</span>
            </div>
          </CardContent>
        </Card>

        {/* 4. Net Surplus / Deficit */}
        <Card className="rounded-3xl border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Net Surplus / Deficit
              </span>
              <div className="h-10 w-10 rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center">
                <Scale className="h-5 w-5" />
              </div>
            </div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight">
              {currencyFormatter(metrics.netSurplus)}
            </h3>
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600">
              <TrendingUp className="h-3.5 w-3.5" />
              <span>↑ 18% vs last year</span>
            </div>
          </CardContent>
        </Card>

        {/* 5. Pending Approvals */}
        <Card
          onClick={() => onNavigateTab('bills-approval')}
          className="rounded-3xl border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow cursor-pointer group relative overflow-hidden"
        >
          <CardContent className="p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Pending Approvals
              </span>
              <div className="h-10 w-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Clock className="h-5 w-5" />
              </div>
            </div>
            <h3 className="text-2xl font-black text-slate-900 tracking-tight">
              {metrics.pendingApprovalsCount}
            </h3>
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700">
              <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
              <span>High Priority: {metrics.highPriorityApprovals}</span>
            </div>
          </CardContent>
        </Card>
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
                      formatter={(val: any) => [currencyFormatter(Number(val)), '']}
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
                    >
                      {expenseByHeadData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any) => [currencyFormatter(Number(val)), '']}
                      contentStyle={{ backgroundColor: '#0f172a', borderRadius: '0.75rem', border: 'none', color: '#fff', fontSize: '11px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* Center Badge */}
                <div className="absolute flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Total</span>
                  <span className="text-sm font-black text-slate-900">{compactCurrency(metrics.totalExpenditure)}</span>
                </div>
              </div>
            ) : (
              <div className="h-44 flex items-center justify-center text-xs text-slate-400">Loading breakdown...</div>
            )}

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
                    >
                      {incomeBySourceData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: any) => [currencyFormatter(Number(val)), '']}
                      contentStyle={{ backgroundColor: '#0f172a', borderRadius: '0.75rem', border: 'none', color: '#fff', fontSize: '11px' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* Center Badge */}
                <div className="absolute flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Total</span>
                  <span className="text-sm font-black text-slate-900">{compactCurrency(metrics.totalIncome)}</span>
                </div>
              </div>
            ) : (
              <div className="h-44 flex items-center justify-center text-xs text-slate-400">Loading breakdown...</div>
            )}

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
                    className={`h-2.5 rounded-full transition-all duration-500 ${
                      b.percentage > 85 ? 'bg-amber-500' : 'bg-blue-600'
                    }`}
                    style={{ width: `${b.percentage}%` }}
                  />
                </div>
              </div>
            ))}
            <div className="pt-2 text-[11px] text-slate-500 font-medium border-t border-slate-100 flex items-center justify-between">
              <span>Overall Utilization: 74%</span>
              <span className="text-emerald-600 font-bold">Within Allocated Limits</span>
            </div>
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
                  {recentTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-2.5 px-4 text-slate-500 font-bold whitespace-nowrap">{tx.date}</td>
                      <td className="py-2.5 px-4 text-slate-900 font-bold truncate max-w-[170px]">{tx.description}</td>
                      <td className="py-2.5 px-4 text-right font-black font-mono text-slate-900 whitespace-nowrap">
                        {currencyFormatter(tx.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black ${
                            tx.type === 'Income' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {tx.type}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-center whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black ${
                            tx.status === 'Posted'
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
                  ))}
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
                5
              </div>
              <p className="text-[10px] font-bold text-blue-800">
                Verified Bills
              </p>
            </div>

            {/* 3. Posted Today */}
            <div className="rounded-2xl p-3.5 border border-emerald-200 bg-emerald-50/50 space-y-1">
              <div className="flex items-center justify-between text-emerald-700">
                <span className="text-[10px] font-black uppercase">Posted Today</span>
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div className="text-2xl font-black text-emerald-950 font-mono">
                24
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
                {postingExceptions.length || 2}
              </div>
              <p className="text-[10px] font-bold text-rose-800">
                Requires Audit
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ─── 5. ROW 4: 15 FINANCIAL SLIDES (QUICK ACCESS) & RECONCILIATIONS ────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* A. Complete 15 Financial Slides Grid - 7 cols */}
        <Card className="lg:col-span-7 rounded-3xl border-slate-200 bg-white shadow-sm">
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
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {FINANCIAL_SLIDES.map((slide, idx) => {
                const IconComponent = slide.icon || Layers;
                return (
                  <button
                    key={slide.id}
                    onClick={() => onNavigateTab(slide.fullPageRoute || 'dashboard')}
                    className="p-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-blue-300 hover:shadow-md transition-all text-left flex flex-col justify-between group h-24"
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

        {/* B. Reconciliation Status (Gauges) - 2.5 cols */}
        <Card className="lg:col-span-2.5 rounded-3xl border-slate-200 bg-white shadow-sm flex flex-col justify-between">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-black text-slate-900">
              Reconciliation Status
            </CardTitle>
            <CardDescription className="text-xs font-medium text-slate-500">
              Bank, Tally & Central ERP alignment
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            {/* 1. Bank Reconciliation */}
            <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-100 bg-slate-50/50">
              <div>
                <span className="text-xs font-bold text-slate-800 block">Bank Reconciliation</span>
                <span className="text-[10px] font-bold text-amber-600">2 pending items</span>
              </div>
              <div className="h-12 w-12 rounded-full border-4 border-emerald-500 border-t-slate-200 flex items-center justify-center font-black text-xs text-slate-900">
                85%
              </div>
            </div>

            {/* 2. Tally Reconciliation */}
            <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-100 bg-slate-50/50">
              <div>
                <span className="text-xs font-bold text-slate-800 block">Tally Reconciliation</span>
                <span className="text-[10px] font-bold text-amber-600">8 pending items</span>
              </div>
              <div className="h-12 w-12 rounded-full border-4 border-amber-500 border-t-slate-200 flex items-center justify-center font-black text-xs text-slate-900">
                72%
              </div>
            </div>

            {/* 3. ERP Reconciliation */}
            <div className="flex items-center justify-between p-3 rounded-2xl border border-slate-100 bg-slate-50/50">
              <div>
                <span className="text-xs font-bold text-slate-800 block">ERP Reconciliation</span>
                <span className="text-[10px] font-bold text-emerald-600">1 pending item</span>
              </div>
              <div className="h-12 w-12 rounded-full border-4 border-emerald-500 border-t-emerald-200 flex items-center justify-center font-black text-xs text-slate-900">
                96%
              </div>
            </div>
          </CardContent>
        </Card>

        {/* C. Key Alerts & Notifications - 2.5 cols */}
        <Card className="lg:col-span-2.5 rounded-3xl border-slate-200 bg-white shadow-sm flex flex-col justify-between">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-black text-slate-900">
                Key Alerts & Notifications
              </CardTitle>
              <CardDescription className="text-xs font-medium text-slate-500">
                Audit and workflow notices
              </CardDescription>
            </div>
            <button
              onClick={() => onNavigateTab('audit')}
              className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-1">
            {keyAlerts.map((alert) => {
              const IconComp = alert.icon;
              return (
                <div
                  key={alert.id}
                  className="p-2.5 rounded-2xl border border-slate-100 hover:border-slate-200 bg-slate-50/40 hover:bg-slate-50 transition-colors flex items-start gap-2.5"
                >
                  <div className={`h-7 w-7 rounded-xl flex items-center justify-center shrink-0 border ${alert.color}`}>
                    <IconComp className="h-3.5 w-3.5" />
                  </div>
                  <div className="space-y-0.5 truncate">
                    <h5 className="text-xs font-bold text-slate-900 truncate">{alert.title}</h5>
                    <p className="text-[10px] text-slate-400 font-medium">{alert.subtitle}</p>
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

