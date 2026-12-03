'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { OverviewCards } from '@/components/dashboard/overview-cards';
import { DesktopLiveAnalytics } from '@/components/dashboard/desktop-live-analytics';
import { RecentActivity } from '@/components/dashboard/recent-activity-client';
import { BranchDailyOperationsMonitor } from '@/components/dashboard/branch-daily-operations-monitor';
import { BranchDashboardAuditJournal, BranchDashboardOverview } from '@/components/dashboard/branch-dashboard-overview';
import { getBranchDashboardPeriod, getBranchDashboardSlidePath } from '@/components/dashboard/branch-dashboard-data';
import { DemoEmptySetupGuide } from '@/components/dashboard/demo-empty-setup-guide';
import { useData } from '@/context/data-context';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Filter, X, LayoutGrid, Clock, Zap, Loader2, RefreshCw, ShieldCheck, Sparkles, Headphones } from 'lucide-react';
import { format, startOfMonth, endOfMonth, subMonths, startOfQuarter, endOfQuarter, min, max, isValid, parseISO } from 'date-fns';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { WhatsNewModal } from '@/components/system/whats-new-modal';
import { SuperAdminCommandCenter } from '@/components/super-admin/super-admin-command-center';
import { AdminFeaturesFooter } from '@/components/dashboard/admin-features-footer';
import { BudgetsHub } from '@/components/budgets/budgets-hub';
import { FeesHub } from '@/components/fees/fees-hub';
import { BranchApprovalDispatch } from '@/components/dashboard/branch-approval-dispatch';
import { AdminMultiBranchApprovalsHub } from '@/components/dashboard/admin-multi-branch-approvals';
import { AdminInstitutionalReadDesk } from '@/components/dashboard/admin-institutional-read-desk';
import { AdminInstitutionalControlCentre } from '@/components/dashboard/admin-institutional-control-centre';
import { AuditObjectionsDesk } from '@/components/audit/audit-objections-desk';
import { StaffSelfServiceDashboard } from '@/components/dashboard/staff-self-service-dashboard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Wallet, GraduationCap, Database } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { resolvePortalId } from '@/lib/portal-registry';
import { useLanguage } from '@/context/language-context';
import { useFinancialYear } from '@/context/financial-year-context';

export default function DashboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isPunjabi } = useLanguage();
  const data = useData();
  const { currentUserRole, currentUserProfile, selectedUserIdForAdmin, setSelectedUserIdForAdmin, safeNonAdminUsers, allUsers = [], branches = [], advances, expenses, salaries, studentReceipts = [], isLoading, isSuperAdmin } = data;
  const branchAccounts = React.useMemo(() => {
    const merged = new Map<string, any>();
    (branches || []).forEach((branch: any) => {
      const id = branch.id || branch.branchId || branch.contactEmail;
      if (id) merged.set(String(id), {
        uid: String(id),
        branchId: branch.branchId || id,
        branchCode: branch.branchCode || branch.code,
        branchName: branch.branchName || branch.name || branch.contactEmail || id,
        email: branch.contactEmail,
      });
    });
    const sourceUsers = allUsers?.length ? allUsers : safeNonAdminUsers;
    (sourceUsers || [])
      .filter((account: any) => {
        const normEmail = String(account.email || '').toLowerCase().trim();
        const role = String(account.role || account.systemRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
        return ['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(role) ||
          normEmail === 'babaajapalsingh@gmail.com' || normEmail === 'babaajapalsingh@gamil.com';
      })
      .forEach((account: any) => {
        const id = String(account.uid || account.id || account.branchId || account.email || '');
        if (id) merged.set(id, { ...(merged.get(id) || {}), ...account, uid: id });
      });

    // Ensure Baba Ajapal Singh Khalsa Public School is explicitly indexed in Admin
    if (!Array.from(merged.values()).some((b: any) => String(b.email || '').toLowerCase().includes('babaajapalsingh'))) {
      merged.set('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2', {
        uid: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
        id: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
        branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
        branchName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
        displayName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
        email: 'babaajapalsingh@gmail.com',
        role: 'branch',
      });
    }
    return Array.from(merged.values()).sort((a, b) =>
      String(a.branchName || a.displayName || a.email || a.uid).localeCompare(String(b.branchName || b.displayName || b.email || b.uid))
    );
  }, [safeNonAdminUsers, allUsers, branches]);

  // ── Canonical role resolution (single source of truth) ───────────────────
  const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
  const cleanEmail = (currentUserProfile?.email || '').toLowerCase().trim();
  const isActualSuperAdmin = (portalId as any) === 'developer' || (isSuperAdmin && portalId !== 'auditor');

  // Derived booleans kept for backward-compat with child components
  const isAdmin      = portalId === 'auditor';
  const isExecutive  = portalId === 'secretary_education' || portalId === 'assistant_director';
  const isPrincipal  = portalId === 'principal';
  const isBranch     = portalId === 'branch';
  const isCentralOversight = isSuperAdmin || isActualSuperAdmin || isAdmin || isExecutive || (portalId as any) === 'developer' || portalId === 'head_office';
  const canAccessApprovals = isCentralOversight || isPrincipal || isBranch;
  const canScopeBranch = isCentralOversight;
  const roleType = (isActualSuperAdmin ? 'superadmin' : isPrincipal ? 'principal' : (currentUserRole || 'user')) as 'superadmin' | 'admin' | 'principal' | 'branch' | 'user';
  const [activeTab, setActiveTab] = React.useState('overview');
  const [whatsNewOpen, setWhatsNewOpen] = React.useState(false);
  const branchAccess = data.permissionSettingsStatus;
  const branchPolicyReady = isBranch && branchAccess === 'ready';
  const branchCanSeeBudgets = branchPolicyReady && Boolean(getBranchDashboardSlidePath(data, 'fiscalBudgets'));
  const branchCanSeeFees = branchPolicyReady && Boolean(getBranchDashboardSlidePath(data, 'studentReceipts'));

  // Canonical Auditor routing: /dashboard/auditor is the dedicated Auditor Command Centre
  React.useEffect(() => {
    if (portalId === 'auditor') {
      const requestedTab = searchParams.get('tab');
      if (!requestedTab || requestedTab === 'overview') {
        router.replace('/dashboard/auditor');
      }
    }
  }, [portalId, searchParams, router]);

  React.useEffect(() => {
    const requestedTab = searchParams.get('tab');
    const allowedTabs = isBranch
      ? ['overview', 'approvals', ...(branchCanSeeBudgets ? ['budgets'] : []), ...(branchCanSeeFees ? ['fees'] : [])]
      : isCentralOversight
      ? ['overview', 'approvals', 'data-access', 'budgets', 'fees']
      : isPrincipal
      ? ['overview', 'approvals', 'budgets', 'fees']
      : ['overview', 'budgets', 'fees'];
    if (requestedTab && allowedTabs.includes(requestedTab)) setActiveTab(requestedTab);
    else if (!requestedTab) setActiveTab('overview');
    else setActiveTab('overview');
  }, [searchParams, isCentralOversight, isBranch, isPrincipal, branchCanSeeBudgets, branchCanSeeFees]);

  const changeDashboardTab = (tab: string) => {
    setActiveTab(tab);
    router.replace(tab === 'overview' ? '/dashboard' : `/dashboard?tab=${tab}`, { scroll: false });
  };

  const canSeeSlide = (featureId: 'budget' | 'fee') => {
    if (isBranch) return featureId === 'budget' ? branchCanSeeBudgets : branchCanSeeFees;
    return isCentralOversight;
  };
  const canSeeBudgets = (isBranch || isCentralOversight) && canSeeSlide('budget');
  const canSeeFees = (isBranch || isCentralOversight) && canSeeSlide('fee');

  const { selectedFinancialYear, financialYearStartDate, financialYearEndDate } = useFinancialYear();
  const [startDate, setStartDate] = React.useState(financialYearStartDate ?? (isBranch ? '' : '2026-04-01'));
  const [endDate, setEndDate] = React.useState(financialYearEndDate ?? (isBranch ? '' : format(new Date(), 'yyyy-MM-dd')));
  const [quickRange, setQuickRange] = React.useState(isBranch && selectedFinancialYear === 'ALL' ? 'all-time' : 'this-year');
  const branchPeriod = React.useMemo(() => getBranchDashboardPeriod(quickRange, startDate, endDate), [quickRange, startDate, endDate]);

  // Dynamically sync date range whenever Financial Year selector changes in header
  React.useEffect(() => {
    if (selectedFinancialYear === 'ALL') {
      setQuickRange('all-time');
      setStartDate(isBranch ? '' : '2020-04-01');
      setEndDate(isBranch ? '' : format(new Date(), 'yyyy-MM-dd'));
    } else if (financialYearStartDate && financialYearEndDate) {
      setQuickRange('this-year');
      setStartDate(financialYearStartDate);
      setEndDate(financialYearEndDate);
    }
  }, [selectedFinancialYear, financialYearStartDate, financialYearEndDate, isBranch]);

  React.useEffect(() => {
    if (isBranch || isLoading || quickRange !== 'all-time') return;

    const allDates: Date[] = [];
    if (advances && advances.length > 0) {
        advances.forEach(a => {
            const d = parseISO(typeof a?.date === 'string' ? a.date : '');
            if (isValid(d)) allDates.push(d);
        });
    }
    if (expenses && expenses.length > 0) {
        expenses.forEach(e => {
            const d = parseISO(typeof e?.date === 'string' ? e.date : '');
            if (isValid(d)) allDates.push(d);
        });
    }
    if (salaries && salaries.length > 0) {
        salaries.forEach(s => {
            const d = new Date(s.year, s.month - 1);
            if (isValid(d)) allDates.push(d);
        });
    }

    if (allDates.length > 0) {
        const earliestDate = '2026-04-01'; // Force start of fiscal year 2026-27
        const latestDate = format(max(allDates), 'yyyy-MM-dd');
        if (earliestDate !== startDate || latestDate !== endDate) {
            setStartDate(earliestDate);
            setEndDate(latestDate);
        }
    } else if (!startDate || !endDate) {
        setStartDate('2026-04-01');
        setEndDate(format(new Date(), 'yyyy-MM-dd'));
    }
  }, [advances, expenses, salaries, isBranch, isLoading, quickRange, startDate, endDate]);

  const handleQuickRangeChange = (value: string) => {
    setQuickRange(value);
    if (value === 'all-time') {
        setStartDate(isBranch ? '' : '2026-04-01');
        setEndDate(isBranch ? '' : format(new Date(), 'yyyy-MM-dd'));
        return;
    }
    if (isBranch && value === 'this-year' && financialYearStartDate && financialYearEndDate) {
      setStartDate(financialYearStartDate);
      setEndDate(financialYearEndDate);
      return;
    }
    const now = new Date();
    let start: Date;
    let end: Date = now;
    switch (value) {
      case 'today': start = now; end = now; break;
      case 'this-month': start = startOfMonth(now); end = endOfMonth(now); break;
      case 'last-month': start = startOfMonth(subMonths(now, 1)); end = endOfMonth(subMonths(now, 1)); break;
      case 'this-quarter': start = startOfQuarter(now); end = endOfQuarter(now); break;
      case 'this-year':
        start = new Date(2026, 3, 1);
        end = new Date(2027, 2, 31);
        break;
      default: return;
    }
    setStartDate(format(start, 'yyyy-MM-dd'));
    setEndDate(format(end, 'yyyy-MM-dd'));
  };

  // ── Portal routing: redirect every role to its dedicated portal ───────────
  React.useEffect(() => {
    if (isLoading) return;
    if (isActualSuperAdmin) {
      router.replace('/dashboard/super-admin');
    } else if (portalId === 'principal') {
      router.replace('/dashboard/principal');
    } else if (portalId === 'secretary_education') {
      router.replace('/dashboard/executive');
    } else if (portalId === 'assistant_director') {
      router.replace('/dashboard/assistant-director');
    } else if (portalId === 'head_office') {
      router.replace('/dashboard/head-office');
    }
    // auditor, branch, staff remain on /dashboard
  }, [isActualSuperAdmin, portalId, isLoading, router]);

  if (isLoading || (!isBranch && (!startDate || !endDate))) return (
    <div className="flex h-[60svh] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-slate-900">
            <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Initializing Data Stream...</p>
        </div>
    </div>
  );

  if (isActualSuperAdmin) {
    return (
      <div className="flex h-[60svh] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-slate-900 dark:text-slate-100">
          <Loader2 className="h-10 w-10 animate-spin text-primary opacity-30" />
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">
            Routing to Developer Portal...
          </p>
        </div>
      </div>
    );
  }

  if (isPrincipal) {
    return (
      <div className="flex h-[60svh] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-10 w-10 animate-spin text-violet-500 opacity-40" />
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Routing to Principal Portal…</p>
        </div>
      </div>
    );
  }

  if (portalId === 'secretary_education' || portalId === 'assistant_director') {
    return (
      <div className="flex h-[60svh] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-slate-900 dark:text-slate-100">
          <Loader2 className="h-10 w-10 animate-spin text-emerald-500 opacity-40" />
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">
            Routing to {portalId === 'assistant_director' ? 'Assistant Director' : 'Secretary Education'} Portal...
          </p>
        </div>
      </div>
    );
  }

  if (portalId === 'head_office') {
    return (
      <div className="flex h-[60svh] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-slate-900 dark:text-slate-100">
          <Loader2 className="h-10 w-10 animate-spin text-violet-500 opacity-40" />
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">
            Routing to Head Office Portal...
          </p>
        </div>
      </div>
    );
  }

  // 2. Staff / User: Dedicated Employee Self-Service Dashboard
  if (portalId === 'staff' || (roleType === 'user' && !isAdmin && !isBranch && !isCentralOversight)) {
    return <StaffSelfServiceDashboard />;
  }

  // Auditor/Admin receives a dedicated institutional control centre. Branch and other portals retain their existing workflows.
  if (isAdmin) return <AdminInstitutionalControlCentre />;

  // 3. Branch: Dedicated Branch Dashboard
  const visibleTab = ((activeTab === 'budgets' && !canSeeBudgets) || (activeTab === 'fees' && !canSeeFees)) && isBranch ? 'overview' : activeTab;
  return (
    <Tabs value={visibleTab} onValueChange={changeDashboardTab} className="w-full space-y-6 md:space-y-10 animate-in fade-in duration-500">
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <TabsList className="h-12 bg-white/40 dark:bg-slate-900/40 backdrop-blur-xl border shadow-sm rounded-2xl">
            <TabsTrigger value="overview" className="h-9 px-4 rounded-xl font-bold gap-2 text-xs">
                <LayoutGrid className="h-4 w-4" /> {isBranch && isPunjabi ? 'ਸੰਖੇਪ' : 'Overview'}
            </TabsTrigger>
            {isCentralOversight && (
              <TabsTrigger value="approvals" className="h-9 px-4 rounded-xl font-bold gap-2 text-xs">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                {isPunjabi ? 'ਮਨਜ਼ੂਰੀਆਂ ਡੈਸਕ (੫ ਡਾਟਾ ਕਿਸਮਾਂ)' : 'Multi-Branch Approvals'}
              </TabsTrigger>
            )}
            {!isCentralOversight && (isBranch || isPrincipal) && (
              <TabsTrigger value="approvals" className="h-9 px-4 rounded-xl font-bold gap-2 text-xs">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                {isPunjabi ? 'ਸ਼ਾਖਾ ਮਨਜ਼ੂਰੀਆਂ' : 'Branch Approvals'}
              </TabsTrigger>
            )}
            {isCentralOversight && (
              <TabsTrigger value="data-access" className="h-9 px-4 rounded-xl font-bold gap-2 text-xs">
                <Database className="h-4 w-4" />
                {isPunjabi ? 'ਸ਼ਾਖਾ ਰਿਕਾਰਡ (ਸਿਰਫ਼ ਪੜ੍ਹਨ ਲਈ)' : 'Branch Records (Read Only)'}
              </TabsTrigger>
            )}
            {canSeeBudgets && (
                <TabsTrigger value="budgets" className="h-9 px-4 rounded-xl font-bold gap-2 text-xs">
                    <Wallet className="h-4 w-4" /> {isBranch && isPunjabi ? 'ਬਜਟ ਵੰਡ' : 'Budget Allocation'}
                </TabsTrigger>
            )}
            {canSeeFees && (
                <TabsTrigger value="fees" className="h-9 px-4 rounded-xl font-bold gap-2 text-xs">
                    <GraduationCap className="h-4 w-4" /> {isBranch && isPunjabi ? 'ਫ਼ੀਸ ਪ੍ਰਬੰਧਨ' : 'Fee Management'}
                </TabsTrigger>
            )}
        </TabsList>
      </div>

      <TabsContent value="overview" className="space-y-6 md:space-y-10 mt-0">
      {isBranch ? (
        <BranchDashboardOverview
          access={branchAccess}
          period={branchPeriod}
          quickRange={quickRange}
          startDate={startDate}
          endDate={endDate}
          financialYear={selectedFinancialYear}
          onQuickRangeChange={handleQuickRangeChange}
          onStartDateChange={(value) => { setStartDate(value); setQuickRange('custom'); }}
          onEndDateChange={(value) => { setEndDate(value); setQuickRange('custom'); }}
          onWhatsNew={() => setWhatsNewOpen(true)}
        >
          <DemoEmptySetupGuide />
          <BranchDailyOperationsMonitor />
        </BranchDashboardOverview>
      ) : (
      <>
      <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-6 md:gap-8">
        <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[8px] md:text-[10px]">
                    <LayoutGrid className="h-3 w-3" />
                    Institutional Command Center
                </div>
                <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 font-black text-[10px] gap-1 py-0.5 px-2">
                    <Sparkles className="h-3 w-3 animate-pulse text-amber-500" /> SGPC LEDGER 2.0
                </Badge>
                <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setWhatsNewOpen(true)}
                    className="h-6 px-2 text-[10px] rounded-lg border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/10 font-bold gap-1"
                >
                    <Sparkles className="h-2.5 w-2.5 text-amber-500 animate-pulse" /> What's New 2.1
                </Button>
                <Link href="/dashboard/help">
                    <Button
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[10px] rounded-lg border-cyan-500/40 text-cyan-800 dark:text-cyan-300 hover:bg-cyan-500/10 font-bold gap-1"
                    >
                        <Headphones className="h-2.5 w-2.5 text-cyan-500" /> Help Desk
                    </Button>
                </Link>
            </div>
            <h1 className="text-3xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900 dark:text-slate-50">
                {isCentralOversight ? (isPunjabi ? 'ਸੰਸਥਾਗਤ ਕਮਾਂਡ ਹੱਬ' : 'Consolidated Hub') : (isPunjabi ? 'ਸ਼ਾਖਾ ਸੰਖੇਪ ਜਾਣਕਾਰੀ' : 'Branch Overview')}
            </h1>
            <p className="text-muted-foreground font-medium text-base md:text-lg max-w-2xl">
                Real-time financial performance and audit tracking for Fiscal {selectedFinancialYear === 'ALL' ? 'All-Time' : selectedFinancialYear}.
            </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-3 md:p-4 rounded-3xl md:rounded-[2.5rem] border shadow-xl text-slate-900">
            <div className="grid gap-1.5 px-2">
                <Label className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Quick Range</Label>
                <Select value={quickRange} onValueChange={handleQuickRangeChange}>
                    <SelectTrigger className="w-full sm:w-[160px] border-none bg-primary/5 rounded-xl h-10 text-xs font-black uppercase tracking-tighter text-slate-900">
                        <Zap className="h-3 w-3 mr-2 text-primary" />
                        <SelectValue placeholder="Period" />
                    </SelectTrigger>
                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                        <SelectItem value="all-time" className="font-bold">2026-27 All-Time</SelectItem>
                        <SelectItem value="today" className="font-bold">Today</SelectItem>
                        <SelectItem value="this-month" className="font-bold">This Month</SelectItem>
                        <SelectItem value="last-month" className="font-bold">Last Month</SelectItem>
                        <SelectItem value="this-quarter" className="font-bold">This Quarter</SelectItem>
                        <SelectItem value="this-year" className="font-bold">Financial Year</SelectItem>
                        <SelectItem value="custom" className="font-bold">Custom Range</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            <div className="grid gap-1.5 px-2 border-l">
                <Label className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Date Range</Label>
                <div className="flex items-center gap-2">
                    <Input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); setQuickRange('custom'); }} className="w-28 md:w-32 border-none bg-muted/50 rounded-xl h-10 text-[10px] md:text-xs font-bold text-slate-900" />
                    <span className="text-muted-foreground text-[8px] md:text-[10px] font-black">TO</span>
                    <Input type="date" value={endDate} onChange={e => { setEndDate(e.target.value); setQuickRange('custom'); }} className="w-28 md:w-32 border-none bg-muted/50 rounded-xl h-10 text-[10px] md:text-xs font-bold text-slate-900" />
                </div>
            </div>

            {canScopeBranch && (
                <div className="grid gap-1.5 px-2 border-l">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Branch Scope</Label>
                    <div className="flex items-center gap-2">
                        <Select value={selectedUserIdForAdmin || 'all-users'} onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}>
                            <SelectTrigger id="user-filter" className="w-[200px] border-none shadow-none h-10 bg-muted/50 rounded-xl font-bold text-xs text-slate-900"><SelectValue placeholder="All Branches" /></SelectTrigger>
                            <SelectContent className="rounded-xl shadow-2xl border-primary/10 text-slate-900">
                                <SelectItem value="all-users" className="font-bold text-primary italic">Consolidated View (All)</SelectItem>
                                {branchAccounts.map((user: any) => (<SelectItem key={user.uid} value={user.uid}>{user.branchName || user.displayName || user.email || user.uid}</SelectItem>))}
                            </SelectContent>
                        </Select>
                        {selectedUserIdForAdmin && (<Button variant="ghost" size="icon" className="h-10 w-10 rounded-xl" onClick={() => setSelectedUserIdForAdmin(null)}><X className="h-4 w-4 text-destructive" /></Button>)}
                    </div>
                </div>
            )}
        </div>
      </div>

      {/* Empty Demo Branch Setup Guide & First-Record Tracker */}
      <DemoEmptySetupGuide />

      <div className="relative pt-4">
        <div className="absolute -top-4 left-0 text-[10px] font-black uppercase text-muted-foreground tracking-widest px-4 py-1 bg-muted/30 rounded-t-xl flex items-center gap-2">
            <RefreshCw className="h-2.5 w-2.5 animate-spin" />
            Live Audit Stream 2026-27
        </div>
        <OverviewCards startDate={startDate} endDate={endDate} />
        <DesktopLiveAnalytics startDate={startDate} endDate={endDate} />
        <DashboardFlowCharts
          receipts={studentReceipts || []}
          expenses={expenses || []}
          startDate={startDate}
          endDate={endDate}
        />
      </div>
      </>
      )}

      {/* Unified bottom section for branch approvals and audit activity */}
      <section className="w-full space-y-5 pt-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl md:text-2xl font-black tracking-tight text-slate-900 dark:text-slate-50">{isBranch && isPunjabi ? 'ਰੋਜ਼ਾਨਾ ਮਨਜ਼ੂਰ ਅਤੇ ਬਕਾਇਆ' : 'Daily Approved & Pending'}</h2>
            <p className="text-xs md:text-sm text-muted-foreground font-medium">{isBranch && isPunjabi ? 'ਸ਼ਾਖਾ ਦੀਆਂ ਮਨਜ਼ੂਰੀਆਂ ਅਤੇ ਸੰਸਥਾ ਦੀ ਆਡਿਟ ਸਰਗਰਮੀ।' : 'Branch approval status and the latest institutional audit activity.'}</p>
          </div>
        </div>
        {isBranch && <BranchApprovalDispatch />}
        {isBranch && <AuditObjectionsDesk mode="branch" />}
        <Accordion type="single" collapsible className="w-full border-none" defaultValue="recent-activity">
          <AccordionItem value="recent-activity" className="border-none">
            <AccordionTrigger className="bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm px-4 md:px-8 py-4 md:py-6 rounded-3xl md:rounded-[2.5rem] border shadow-xl hover:no-underline group">
              <div className="flex items-center gap-4 md:gap-6 text-left">
                <div className="h-10 w-10 md:h-14 md:w-14 rounded-xl md:rounded-2xl bg-primary/10 flex items-center justify-center text-primary group-data-[state=open]:bg-primary group-data-[state=open]:text-white transition-all shadow-inner">
                  <Clock className="h-5 w-5 md:h-7 md:w-7" />
                </div>
                <div>
                  <h3 className="text-lg md:text-2xl font-black tracking-tight text-slate-900 dark:text-slate-50">{isBranch && isPunjabi ? 'ਆਡਿਟ ਰੋਜ਼ਨਾਮਚਾ' : 'Audit Journal'}</h3>
                  <p className="text-[10px] md:text-sm text-muted-foreground font-medium">{isBranch && isPunjabi ? 'ਚੁਣੀ ਮਿਆਦ ਦਾ ਆਡਿਟ ਰਿਕਾਰਡ।' : 'Historical audit trail for the active period selection.'}</p>
                </div>
              </div>
            </AccordionTrigger>
            <AccordionContent className="pt-6 md:pt-10 px-2 md:px-8">
              <div className="bg-white/30 dark:bg-slate-900/30 rounded-3xl md:rounded-[3rem] p-4 md:p-10 border-2 border-dashed border-muted">
                {isBranch ? (
                  <BranchDashboardAuditJournal access={branchAccess} period={branchPeriod} />
                ) : <RecentActivity startDate={startDate} endDate={endDate} />}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </section>
      </TabsContent>

      {isCentralOversight && (
        <TabsContent value="approvals" className="mt-0">
          <AdminMultiBranchApprovalsHub />
        </TabsContent>
      )}

      {!isCentralOversight && (isBranch || isPrincipal) && (
        <TabsContent value="approvals" className="mt-0">
          <div className="space-y-6">
            <BranchApprovalDispatch />
          </div>
        </TabsContent>
      )}

      {isCentralOversight && (
        <TabsContent value="data-access" className="mt-0">
          <AdminInstitutionalReadDesk />
        </TabsContent>
      )}

      {canSeeBudgets && (
          <TabsContent value="budgets" className="mt-0">
              <BudgetsHub />
          </TabsContent>
      )}

      {canSeeFees && (
          <TabsContent value="fees" className="mt-0">
              <FeesHub />
          </TabsContent>
      )}
      <WhatsNewModal open={whatsNewOpen} onOpenChange={setWhatsNewOpen} />
      <AdminFeaturesFooter />
    </Tabs>
  );
}

/** Fee collection & expense composition pies for the dashboard (no extra deps). */
function DashboardFlowCharts({
  receipts,
  expenses,
  startDate,
  endDate,
}: {
  receipts: any[];
  expenses: any[];
  startDate: string;
  endDate: string;
}) {
  const { receiptMix, expenseMix } = React.useMemo(() => {
    const within = (value: string) => {
      const day = String(value || '').slice(0, 10);
      if (!day) return false;
      if (startDate && day < startDate) return false;
      if (endDate && day > endDate) return false;
      return true;
    };
    let cash = 0;
    let bank = 0;
    let online = 0;
    (receipts || []).forEach((receipt: any) => {
      if (!within(receipt.date || receipt.receiptDate || receipt.paymentDate)) return;
      const amount = Number(receipt.amount) || 0;
      const mode = String(receipt.paymentMode || receipt.mode || '').toLowerCase();
      if (mode.includes('cash')) cash += amount;
      else if (/cheque|bank|neft|dd|draft/.test(mode)) bank += amount;
      else online += amount;
    });
    let expenseCash = 0;
    let expenseBank = 0;
    (expenses || []).forEach((expense: any) => {
      if (!within(expense.date)) return;
      const amount = Number(expense.amount) || 0;
      if (String(expense.paymentMode || 'cash').toLowerCase().includes('cash')) expenseCash += amount;
      else expenseBank += amount;
    });
    return {
      receiptMix: [
        { label: 'Cash', value: cash, color: '#10b981' },
        { label: 'Cheque / Bank', value: bank, color: '#3b82f6' },
        { label: 'Online / UPI', value: online, color: '#f59e0b' },
      ],
      expenseMix: [
        { label: 'Cash Expenses', value: expenseCash, color: '#f43f5e' },
        { label: 'Bank Expenses', value: expenseBank, color: '#8b5cf6' },
      ],
    };
  }, [receipts, expenses, startDate, endDate]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
      <FlowPie
        title="Fee Collection Mix"
        total={receiptMix.reduce((sum, item) => sum + item.value, 0)}
        segments={receiptMix}
      />
      <FlowPie
        title="Expense Payment Mix"
        total={expenseMix.reduce((sum, item) => sum + item.value, 0)}
        segments={expenseMix}
      />
    </div>
  );
}

function FlowPie({
  title,
  total,
  segments,
}: {
  title: string;
  total: number;
  segments: Array<{ label: string; value: number; color: string }>;
}) {
  const safeTotal = Math.max(1, total || 0);
  const stops: string[] = [];
  let cursor = 0;
  segments.forEach((segment) => {
    const share = (Math.max(0, segment.value || 0) / safeTotal) * 100;
    stops.push(`${segment.color} ${cursor}% ${cursor + share}%`);
    cursor += share;
  });
  if (cursor < 100) stops.push(`#e2e8f0 ${cursor}% 100%`);

  return (
    <Card className="border-none shadow-md bg-white dark:bg-slate-900">
      <CardHeader className="pb-2">
        <CardTitle className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex items-center gap-4">
        <div
          className="relative h-24 w-24 shrink-0 rounded-full"
          style={{ background: `conic-gradient(${stops.join(', ')})` }}
          role="img"
          aria-label={title}
        >
          <div className="absolute inset-[24%] rounded-full bg-white dark:bg-slate-900" />
        </div>
        <ul className="space-y-1 text-[11px] font-semibold min-w-0">
          {segments.map((segment) => (
            <li key={segment.label} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: segment.color }} />
              <span className="text-slate-600 dark:text-slate-300 truncate">{segment.label}</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">
                ₹{(segment.value || 0).toLocaleString('en-IN')}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
