'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
} from '@/components/ui/sidebar';
import {
  LayoutDashboard,
  HandCoins,
  ClipboardList,
  Users,
  Landmark,
  Banknote,
  Award,
  ClipboardCheck,
  Scale,
  ChevronRight,
  Settings2,
  FileCheck2,
  CalendarDays,
  Target,
  Warehouse,
  ShieldCheck,
  Inbox,
  Sparkles,
  Zap,
  GraduationCap,
  Coins,
  BedDouble,
  Truck,
  PieChart,
  GitPullRequest,
  Receipt,
  FileSpreadsheet,
  Send,
  ExternalLink,
  IndianRupee,
  ChevronDown,
  Building2,
  Cpu,
  KeyRound,
  Smartphone,
  LockKeyhole,
  Terminal,
  Database,
  Radio,
  RefreshCw,
  AlertTriangle,
  Sliders,
  Mail,
  Fingerprint,
  MessageSquare,
} from 'lucide-react';
import { Logo } from '@/components/icons/logo';
import { useData } from '@/context/data-context';
import { useLanguage } from '@/context/language-context';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ClearCacheDialog } from '@/components/system/clear-cache-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export function AppSidebar() {
  const { isPunjabi, t } = useLanguage();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
    currentUserRole, currentUserProfile, currentUser, salaries, advances, leaveRequests, staffDocuments,
    isSuperAdmin, rolePermissions, userPermissionOverrides, selectedUserIdForAdmin, setSelectedUserIdForAdmin, safeNonAdminUsers
  } = useData();

  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
  const isAdmin = effectiveRole === 'admin';
  const isBranch = effectiveRole === 'branch';
  const roleType = effectiveRole as 'admin' | 'branch' | 'user';

  // Super Admin is governance-only — they never perform operational actions
  const can = (duty: string) => {
    if (isAdmin || isBranch) return true;
    const selfServiceDuties = [
      'canManageSalary', 'canManageAdvances', 'canApproveLeaves',
      'canAccessSettings', 'canAccessHelp', 'canAccessDashboard',
      'canManageNotifications', 'canManageStaffProfiles', 'canViewLeaveHistory',
    ];
    if (selfServiceDuties.includes(duty)) return true;
    return currentUserProfile?.assignedDuties?.[duty] === true;
  };

  const pendingSalariesCount = React.useMemo(() => {
    if (!salaries) return 0;
    if (isAdmin || isBranch) return salaries.filter(s => s.status === 'submitted').length;
    return salaries.filter(s => s.createdBy === currentUser?.uid && s.status === 'submitted').length;
  }, [isAdmin, isBranch, salaries, currentUser]);

  const pendingAdvancesCount = React.useMemo(() => {
    if (!advances) return 0;
    const pendingStatuses = ['IN_SUMMARY', 'Pending'];
    if (isAdmin || isBranch) return advances.filter(a => pendingStatuses.includes(a.status)).length;
    return advances.filter(a => a.userId === currentUser?.uid && pendingStatuses.includes(a.status)).length;
  }, [isAdmin, isBranch, advances, currentUser]);

  const pendingLeavesCount = React.useMemo(() => {
    if (!leaveRequests) return 0;
    return leaveRequests.filter(r => r.status === 'Pending').length;
  }, [leaveRequests]);

  const pendingDocumentsCount = React.useMemo(() => {
    if (!staffDocuments) return 0;
    if (isAdmin || isBranch || currentUserProfile?.assignedDuties?.['canVerifyStaffDocuments']) {
      return staffDocuments.filter(d => d.status === 'Pending').length;
    }
    return staffDocuments.filter(d => (d.uploadedBy === currentUser?.uid || d.staffUserId === currentUser?.uid) && d.status === 'Rejected').length;
  }, [isAdmin, isBranch, staffDocuments, currentUserProfile, currentUser]);

  const [expandedKeys, setExpandedKeys] = React.useState<Record<string, boolean>>({});
  const toggleExpand = (key: string, e: React.MouseEvent) => {
    e.preventDefault();
    setExpandedKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // ---------------------------------------------------------------------------
  // SUPER ADMIN: isolated governance-only sidebar
  // Super Admin does NOT operate any ERP module directly. All controls live
  // exclusively on /dashboard/super-admin (Command Centre).
  // ---------------------------------------------------------------------------
  if (isSuperAdmin) {
    let currentGovernanceTab = 'workflow_management';
    try {
      const sp = searchParams?.get('tab');
      if (sp) currentGovernanceTab = sp;
    } catch (_) {}

    const superAdminNavGroups = [
      {
        label: isPunjabi ? 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ' : 'CORE GOVERNANCE',
        items: [
          { tab: 'smtp_super_control', href: '/dashboard/super-admin?tab=smtp_super_control', label: isPunjabi ? 'ਕੇਂਦਰੀ ਈਮੇਲ ਗੇਟਵੇ (SMTP)' : 'Central Email Gateway (SMTP)', icon: Mail },
          { tab: 'workflow_smtp_control', href: '/dashboard/super-admin?tab=workflow_smtp_control', label: isPunjabi ? 'ਕਾਰਜ-ਪ੍ਰਣਾਲੀ ਈਮੇਲ ਸੁਨੇਹੇ' : 'Workflow Event Notifications', icon: MessageSquare },
          { tab: 'workflow_management', href: '/dashboard/super-admin?tab=workflow_management', label: isPunjabi ? 'ਪ੍ਰਵਾਨਗੀ ਅਤੇ ਅਧਿਕਾਰ ਨਿਯਮ' : 'Workflow & Approval Rules', icon: ShieldCheck },
          { tab: 'root_engine', href: '/dashboard/super-admin?tab=root_engine', label: isPunjabi ? 'ਪ੍ਰਵਾਨਗੀ ਪ੍ਰਣਾਲੀ ਅਤੇ ਕੰਟਰੋਲ' : 'Approval Engine & Controls', icon: Cpu },
          { tab: 'branches', href: '/dashboard/super-admin?tab=branches', label: isPunjabi ? 'ਸ਼ਾਖਾਵਾਂ ਅਤੇ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧ' : 'Gurdwaras & Section Offices', icon: Building2 },
          { tab: 'role_matrix', href: '/dashboard/super-admin?tab=role_matrix', label: isPunjabi ? 'ਮੌਡਿਊਲ ਅਤੇ ਸਲਾਈਡ ਅਧਿਕਾਰ' : 'Module & Slide Permissions', icon: Users },
        ],
      },
      {
        label: isPunjabi ? 'ਸੁਰੱਖਿਆ ਅਤੇ ਨਿਯਮਾਵਲੀ' : 'SECURITY & POLICIES',
        items: [
          { tab: 'auth', href: '/dashboard/super-admin?tab=auth', label: isPunjabi ? 'ਦੋਹਰੀ ਸੁਰੱਖਿਆ ਪ੍ਰਣਾਲੀ (2FA)' : 'Dual Security & 2FA Rules', icon: KeyRound },
          { tab: 'ip_tracking', href: '/dashboard/super-admin?tab=ip_tracking', label: isPunjabi ? 'ਅਧਿਕਾਰਤ ਯੰਤਰ ਅਤੇ ਲੌਗਿਨ ਸੁਰੱਖਿਆ' : 'Authorized Terminals & Security', icon: Smartphone },
          { tab: 'geo_fence', href: '/dashboard/super-admin?tab=geo_fence', label: isPunjabi ? 'ਦਫ਼ਤਰੀ ਭੂਗੋਲਿਕ ਸੀਮਾ (ਜੀਓ-ਫੈਂਸ)' : 'Office Geo-Fence Boundaries', icon: LockKeyhole },
          { tab: 'security', href: '/dashboard/super-admin?tab=security', label: isPunjabi ? 'ਸੈਸ਼ਨ ਅਤੇ ਸੁਰੱਖਿਆ ਪ੍ਰਬੰਧ' : 'Session & Security Rules', icon: Settings2 },
        ],
      },
      {
        label: isPunjabi ? 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ' : 'AUDIT & INFRASTRUCTURE',
        items: [
          { tab: 'biometric_sql_console', href: '/dashboard/super-admin?tab=biometric_sql_console', label: isPunjabi ? 'ਬਾਇਓਮੈਟ੍ਰਿਕ SQL ਵੈੱਬਹੁੱਕ' : 'Biometric Machine & SQL Webhook', icon: Fingerprint },
          { tab: 'activity_trail', href: '/dashboard/super-admin?tab=activity_trail', label: isPunjabi ? 'ਆਡਿਟ ਲੌਗ ਅਤੇ ਕਾਰਵਾਈ ਰਿਕਾਰਡ' : 'Audit Log & Activity Trail', icon: Terminal },
          { tab: 'database', href: '/dashboard/super-admin?tab=database', label: isPunjabi ? 'ਕੇਂਦਰੀ ਡਾਟਾਬੇਸ ਪ੍ਰਬੰਧਨ' : 'Central Database Console', icon: Database },
          { tab: 'broadcast', href: '/dashboard/super-admin?tab=broadcast', label: isPunjabi ? 'ਕੇਂਦਰੀ ਸੂਚਨਾ ਅਤੇ ਹੁਕਮਨਾਮੇ' : 'Central Circulars & Notices', icon: Radio },
          { tab: 'report_builder', href: '/dashboard/super-admin?tab=report_builder', label: isPunjabi ? 'ਸੰਸਥਾਗਤ ਰਿਪੋਰਟਾਂ' : 'Institutional Reports Registry', icon: FileSpreadsheet },
          { tab: 'fye_rollover', href: '/dashboard/super-admin?tab=fye_rollover', label: isPunjabi ? 'ਵਿੱਤੀ ਸਾਲ ਕਲੋਜ਼ਿੰਗ' : 'Financial Year Closing', icon: RefreshCw },
          { tab: 'disaster_recovery', href: '/dashboard/super-admin?tab=disaster_recovery', label: isPunjabi ? 'ਡਾਟਾ ਬੈਕਅੱਪ ਅਤੇ ਪੁਨਰ-ਪ੍ਰਾਪਤੀ' : 'Data Backup & Recovery', icon: AlertTriangle },
          { tab: 'features', href: '/dashboard/super-admin?tab=features', label: isPunjabi ? 'ਚਾਲੂ ਸਿਸਟਮ ਮੌਡਿਊਲ' : 'Active Institutional Modules', icon: Sparkles },
        ],
      },
    ];

    return (
      <Sidebar className="border-r-0">
        <SidebarHeader className="p-6 md:p-8">
          <Link href="/dashboard/super-admin" className="block">
            <Logo className="w-full transform hover:scale-[1.05] transition-transform duration-700 ease-out cursor-pointer" />
          </Link>
        </SidebarHeader>

        <SidebarContent className="no-scrollbar px-3 md:px-4 space-y-4 md:space-y-6 pt-2 md:pt-4">
          {superAdminNavGroups.map((group) => (
            <SidebarGroup key={group.label} className="p-0">
              <SidebarGroupLabel className="text-[8px] md:text-[9px] font-black uppercase text-white/20 tracking-[0.4em] px-4 mb-2 md:mb-3">
                {group.label}
              </SidebarGroupLabel>
              <SidebarMenu className="gap-1 md:gap-1.5">
                {group.items.map(({ tab, href, label, icon: Icon }) => {
                  const isCurrent = pathname === '/dashboard/super-admin' && currentGovernanceTab === tab;
                  return (
                    <SidebarMenuItem key={tab}>
                      <Link href={href}>
                        <SidebarMenuButton
                          isActive={isCurrent}
                          tooltip={label}
                          className={cn(
                            'relative h-10 px-3.5 rounded-xl transition-all duration-300 group',
                            isCurrent
                              ? 'bg-accent text-accent-foreground shadow-xl scale-[1.02] border-l-4 border-l-white/30 font-black'
                              : 'hover:bg-white/10 text-white/60 hover:text-white font-medium',
                          )}
                        >
                          <div className={cn(
                            'flex items-center justify-center h-7 w-7 rounded-lg mr-2.5 shrink-0 transition-all duration-300 shadow-sm',
                            isCurrent ? 'bg-slate-900/50 rotate-3' : 'bg-white/5 group-hover:bg-white/10',
                          )}>
                            <Icon className="h-3.5 w-3.5" />
                          </div>
                          <div className="flex flex-col min-w-0 flex-1">
                            <span className="text-[10.5px] uppercase tracking-wider whitespace-nowrap leading-none">{label}</span>
                          </div>
                          {isCurrent && <ChevronRight className="h-3 w-3 opacity-40 ml-1 shrink-0" />}
                        </SidebarMenuButton>
                      </Link>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          ))}

          <div className="mx-2 mt-4 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 group-data-[collapsible=icon]:hidden">
            <p className="text-[8px] font-black uppercase tracking-widest text-amber-400 mb-1">
              {isPunjabi ? 'ਕੇਂਦਰੀ ਪ੍ਰਬੰਧਕੀ ਦਫ਼ਤਰ' : 'Central Governance Office'}
            </p>
            <p className="text-[10px] text-white/60 font-medium leading-snug">
              {isPunjabi
                ? 'ਸੰਸਥਾਗਤ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮਾਵਲੀ। ਸੁਪਰ ਐਡਮਿਨ ਲਈ ਸਾਰੀਆਂ ਰੋਜ਼ਾਨਾ ਕਾਰਵਾਈਆਂ ਵੱਖਰੀਆਂ ਹਨ।'
                : 'Institutional governance engine. Operational ERP actions are isolated and disabled for Super Admin.'}
            </p>
          </div>
        </SidebarContent>

        <SidebarFooter className="p-4 md:p-6 mt-auto">
          <div className="flex flex-col gap-3">
            <ClearCacheDialog
              trigger={
                <Button
                  variant="ghost"
                  className="w-full justify-start h-11 px-3.5 rounded-2xl bg-white/5 hover:bg-amber-500/20 text-white/70 hover:text-amber-300 font-black text-[10px] uppercase tracking-wider border border-white/5 hover:border-amber-500/20 group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:justify-center active:scale-95 transition-all shadow-sm"
                  title="Purge App Cache & Boost Speed"
                >
                  <div className="flex items-center justify-center h-7 w-7 rounded-lg bg-amber-500/15 mr-2.5 shrink-0 text-amber-400">
                    <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                  </div>
                  <span className="group-data-[collapsible=icon]:hidden font-black truncate">
                    {isPunjabi ? 'ਕੈਸ਼ ਸਾਫ਼ ਕਰੋ' : 'Clear Cache & Boost'}
                  </span>
                </Button>
              }
            />
            <div className="p-4 md:p-6 rounded-[2rem] md:rounded-[2.5rem] bg-white/5 border border-white/5 backdrop-blur-md group-data-[collapsible=icon]:hidden shadow-inner relative overflow-hidden group/footer">
              <div className="absolute top-0 right-0 p-2 opacity-5 group-hover/footer:opacity-10 transition-opacity"><ShieldCheck className="h-16 w-16" /></div>
              <div className="space-y-1.5">
                <p className="text-[7px] md:text-[8px] font-black text-accent uppercase tracking-[0.3em]">
                  {isPunjabi ? 'ਤਿਆਰ ਕਰਤਾ' : 'Created & Developed By'}
                </p>
                <p className="text-[10px] md:text-xs font-black text-white uppercase tracking-tight">Prabhjot Singh</p>
                <p className="text-[8px] md:text-[9px] font-bold text-white/40 uppercase tracking-widest">
                  {isPunjabi ? 'ਸੰਪਰਕ 6239760585' : 'Contact 6239760585'}
                </p>
              </div>
            </div>
          </div>
        </SidebarFooter>
      </Sidebar>
    );
  }
  // END SUPER ADMIN SIDEBAR

  // ---------------------------------------------------------------------------
  // ADMIN / BRANCH / STAFF operational sidebar
  // ---------------------------------------------------------------------------
  const navGroups = [
    {
      label: isPunjabi ? 'ਸੰਸਥਾਗਤ ਪ੍ਰਬੰਧਨ ਸਿਸਟਮ' : 'INSTITUTIONAL ERP SUITE',
      items: [
        {
          href: '/dashboard/accounts',
          label: isPunjabi ? 'ਖਾਤਾ-ਬਹੀ ਅਤੇ ਲੇਖਾ ਪ੍ਰਬੰਧ' : 'Accounts Management',
          icon: IndianRupee,
          featureId: 'accounts_management',
          subItems: [
            { href: '/dashboard/accounts/chart-of-accounts', label: isPunjabi ? 'ਖਾਤਿਆਂ ਦੀ ਸੂਚੀ' : 'Chart of Accounts' },
            { href: '/dashboard/accounts/day-book', label: isPunjabi ? 'ਰੋਜ਼ਨਾਮਚਾ (ਕੈਸ਼ ਬੁੱਕ)' : 'Day Book (Daily Cash Book)' },
            { href: '/dashboard/accounts/day-book-old', label: isPunjabi ? 'ਪੁਰਾਣਾ ਰੋਜ਼ਨਾਮਚਾ' : 'Day Book (Old Archive)' },
            { href: '/dashboard/accounts/journal-vouchers', label: isPunjabi ? 'ਜਰਨਲ ਵਾਊਚਰ' : 'Journal Vouchers' },
            { href: '/dashboard/accounts/reports', label: isPunjabi ? 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ' : 'Financial Reports' },
            { href: '/dashboard/accounts/tally-integration', label: isPunjabi ? 'ਟੈਲੀ ਐਕਸਪੋਰਟ' : 'Tally Integration' },
          ],
        },
      ]
    },
    {
      label: isPunjabi ? 'ਮਨੁੱਖੀ ਵਸੀਲੇ (ਸਟਾਫ਼)' : 'HUMAN RESOURCES',
      items: [
        { href: '/dashboard/salary', label: isPunjabi ? 'ਤਨਖਾਹ ਪ੍ਰਬੰਧਨ (ਪੇਰੋਲ)' : (isAdmin ? 'Salary Audit' : 'Salary Management'), icon: Banknote, notificationCount: pendingSalariesCount, duty: 'canManageSalary', featureId: 'salary' },
        { href: '/dashboard/leaves', label: isPunjabi ? 'ਛੁੱਟੀਆਂ ਦਾ ਰਿਕਾਰਡ' : 'Leave Records (CL/ML)', icon: CalendarDays, notificationCount: pendingLeavesCount, duty: 'canApproveLeaves', featureId: 'leave' },
        { href: '/dashboard/staff-documents', label: isPunjabi ? 'ਕਰਮਚਾਰੀ ਸਰਵਿਸ ਰਿਕਾਰਡ' : 'Staff Service Dossier', icon: GraduationCap, notificationCount: pendingDocumentsCount, featureId: 'staff_dossiers' },
      ]
    },
    {
      label: isPunjabi ? 'ਖ਼ਰੀਦ ਅਤੇ ਸਟੋਰ ਵਸਤੂ ਸੂਚੀ' : 'PROCUREMENT & INVENTORY',
      items: [
        { href: '/dashboard/bill-management', label: isPunjabi ? 'ਖ਼ਰੀਦ ਅਤੇ ਮੰਗ ਪੱਤਰ' : 'Purchases & Store Demands', icon: ClipboardCheck, duty: 'canAccessPurchaseWorkflow', featureId: 'procurement' },
        { href: '/dashboard/inventory', label: isPunjabi ? 'ਸਟਾਕ ਅਤੇ ਵਸਤੂ ਸੂਚੀ' : 'Store Stock & Inventory', icon: Warehouse, duty: 'canManageStock', featureId: 'inventory' },
      ]
    },
    {
      label: isPunjabi ? 'ਵਿੱਤ ਅਤੇ ਲੇਖਾ ਸ਼ਾਖਾ' : 'FINANCE & ACCOUNTS',
      items: [
        {
          href: '/dashboard/accounts',
          label: isPunjabi ? 'ਵਿੱਤ ਅਤੇ ਲੇਖਾ ਸ਼ਾਖਾ' : 'Finance & Accounts Suite',
          icon: Building2,
          featureId: 'accounts',
          subItems: [
            { href: '/dashboard/accounts', label: isPunjabi ? 'ਲੇਖਾ ਕੇਂਦਰ' : 'Accounts Hub' },
            { href: '/dashboard/accounts/excel-ledger', label: isPunjabi ? '📊 ਐਕਸਲ ਸਟੂਡੀਓ' : '📊 In-App Excel Studio' },
            { href: '/dashboard/accounts/income-expenditure', label: isPunjabi ? '📈 ਆਮਦਨ-ਖ਼ਰਚਾ ਵੇਰਵਾ' : '📈 Income & Expenditure' },
            { href: '/dashboard/accounts/chart-of-accounts', label: isPunjabi ? 'ਖਾਤਿਆਂ ਦੀ ਸੂਚੀ' : 'Chart of Accounts' },
            { href: '/dashboard/accounts/day-book', label: isPunjabi ? 'ਰੋਜ਼ਨਾਮਚਾ (ਕੈਸ਼ ਬੁੱਕ)' : 'Day Book (Cash/Bank)' },
            { href: '/dashboard/accounts/day-book-old', label: isPunjabi ? 'ਪੁਰਾਤਨ ਰਿਕਾਰਡ' : 'Historical Archive' },
            { href: '/dashboard/accounts/journal-vouchers', label: isPunjabi ? 'ਜਰਨਲ ਵਾਊਚਰ' : 'Journal Vouchers' },
            { href: '/dashboard/accounts/reports', label: isPunjabi ? 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ' : 'Financial Reports' },
            { href: '/dashboard/accounts/tally-integration', label: isPunjabi ? 'ਟੈਲੀ ਗੇਟਵੇ' : 'Tally Gateway' },
          ]
        },
        { href: '/dashboard/advances', label: isPunjabi ? 'ਅਗਾਊਂ ਰਕਮ (ਐਡਵਾਂਸ)' : (isAdmin ? 'Advance Audit' : 'Staff Advances & Loans'), icon: HandCoins, notificationCount: pendingAdvancesCount, duty: 'canManageAdvances', featureId: 'advance' },
        { href: '/dashboard/fleet', label: isPunjabi ? 'ਗੱਡੀਆਂ ਅਤੇ ਬੱਸ ਪ੍ਰਬੰਧਨ' : 'Transport & Fleet Operations', icon: Truck, featureId: 'fleet' },
        { href: '/dashboard/fee-management', label: isPunjabi ? 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਸੰਸਥਾ ਫੀਸਾਂ' : (isAdmin ? 'Fee Audit' : 'Student & Institution Fees'), icon: Receipt, featureId: 'fee' },
        { href: '/dashboard/budgets', label: isPunjabi ? 'ਬਜਟ ਅਤੇ ਮੱਦਾਂ' : 'Budget Estimates & Allocation', icon: PieChart, featureId: 'budgets' },
        { href: '/dashboard/grant', label: isPunjabi ? 'ਕੇਂਦਰੀ ਸਹਾਇਤਾ ਅਤੇ ਗ੍ਰਾਂਟਾਂ' : 'Central Grants & Assistance', icon: Award, duty: 'canManageGrants', featureId: 'grant' },
      ]
    },
    {
      label: isPunjabi ? 'ਬੈਂਕਿੰਗ ਅਤੇ ਰਜਿਸਟਰ' : 'BANKING & REGISTRY',
      items: [
        { href: '/dashboard/brs', label: isPunjabi ? 'ਬੈਂਕ ਖਾਤਾ ਮਿਲਾਨ (BRS)' : 'Bank Reconciliation (BRS)', icon: Scale, duty: 'canManageBRS', featureId: 'brs' },
        { href: '/dashboard/cheque-register', label: isPunjabi ? 'ਚੈੱਕ ਅਤੇ ਡਰਾਫਟ ਰਜਿਸਟਰ' : 'Cheque & Instrument Register', icon: FileCheck2, duty: 'canManageCheques', featureId: 'cheque' },
        { href: '/dashboard/my-bank-details', label: isPunjabi ? 'ਬੈਂਕ ਖਾਤੇ ਅਤੇ ਵੇਰਵੇ' : 'Bank Accounts & Registry', icon: Landmark, duty: 'canManageBankDetails', featureId: 'bank' },
      ]
    },
    {
      label: isPunjabi ? 'ਆਮ ਪ੍ਰਸ਼ਾਸਨ ਅਤੇ ਡਾਕ ਸ਼ਾਖਾ' : 'ADMINISTRATION & DAK',
      items: [
        {
          href: '/dashboard/dispatch',
          label: isPunjabi ? 'ਸਰਕਾਰੀ ਚਿੱਠੀ-ਪੱਤਰ (ਡਾਕ)' : 'Official Communication (DAK)',
          icon: Send,
          featureId: 'communication',
          flyoutItems: [
            { href: '/dashboard/dispatch', label: isPunjabi ? 'ਕੇਂਦਰੀ ਡਾਕ ਸ਼ਾਖਾ' : 'Official Communication Hub' },
            { href: '/dashboard/dispatch?tab=register', label: isPunjabi ? 'ਡਿਸਪੈਚ ਰਜਿਸਟਰ (ਜਾਵਕ)' : 'Outgoing Dispatch (DAK Out)' },
            { href: '/dashboard/receipt', label: isPunjabi ? 'ਆਮਦ ਰਜਿਸਟਰ (ਆਵਕ)' : 'Incoming DAK Register (DAK In)' },
            { href: '/dashboard/dispatch?tab=resolutions', label: isPunjabi ? 'ਮਤੇ ਅਤੇ ਹੁਕਮਨਾਮੇ' : 'Executive Circulars & Orders' },
            { href: '/dashboard/dispatch?tab=editor', label: isPunjabi ? 'ਸਰਕਾਰੀ ਪੱਤਰ ਤੇ ਰਾਵੀ ਐਡੀਟਰ' : 'Official Letter & Raavi Editor' },
          ]
        },
        { href: '/dashboard/receipt', label: isPunjabi ? 'ਆਮਦ ਰਜਿਸਟਰ (DAK In)' : 'Incoming DAK Register', icon: Inbox, featureId: 'communication' },
        { href: '/dashboard/parties', label: isPunjabi ? 'ਪਾਰਟੀਆਂ ਅਤੇ ਸਪਲਾਇਰ' : 'Party & Vendor Directory', icon: Users, roles: ['admin', 'branch'], duty: 'canManageParties', featureId: 'beneficiaries' },
        { href: '/dashboard/workflows', label: isPunjabi ? 'ਪ੍ਰਵਾਨਗੀ ਪ੍ਰਣਾਲੀ' : 'Approval Workflows', icon: GitPullRequest, roles: ['admin'], featureId: 'workflows' },
        { href: '/dashboard/reports', label: isPunjabi ? 'ਆਡਿਟ ਅਤੇ ਜਾਂਚ ਰਿਪੋਰਟਾਂ' : 'Audit & Compliance Reports', icon: ClipboardList, duty: 'canAccessReports', featureId: 'report' },
      ]
    },
    {
      label: isPunjabi ? 'ਸਿਸਟਮ ਅਤੇ ਸੁਰੱਖਿਆ' : 'SYSTEM & SECURITY',
      items: [
        { href: '/dashboard/user-management', label: isPunjabi ? 'ਕਰਮਚਾਰੀ ਖਾਤੇ ਅਤੇ ਅਧਿਕਾਰ' : 'User Permissions & Access', icon: ShieldCheck, roles: ['admin', 'branch'], featureId: 'user_permissions' },
        { href: '/dashboard/settings', label: isPunjabi ? 'ਸਿਸਟਮ ਸੰਰਚਨਾ' : 'System Configuration', icon: Settings2, featureId: 'configuration' },
      ]
    }
  ];

  const renderItem = ({ href, label, icon: Icon, notificationCount, roles, duty, featureId, flyoutItems, subItems }: any) => {
    if (roles && !roles.includes(effectiveRole)) return null;
    if (duty && !can(duty)) return null;

    if (featureId) {
      const uid = currentUser?.uid || currentUserProfile?.uid;
      if (uid && userPermissionOverrides[uid] !== undefined) {
        const override = userPermissionOverrides[uid][featureId];
        if (override === false) return null;
      } else {
        const checkRolePerm = (perms: Record<string, boolean> | undefined) => {
          if (!perms) return true;
          if (perms[featureId] === false) return false;
          if (featureId === 'budgets' && perms['budget'] === false) return false;
          if (featureId === 'fee' && perms['feeManagement'] === false) return false;
          return true;
        };
        if (roleType === 'admin' && !checkRolePerm(rolePermissions?.admin)) return null;
        if (roleType === 'branch' && !checkRolePerm(rolePermissions?.branch)) return null;
        if (roleType === 'user' && !checkRolePerm((rolePermissions as any)?.user)) return null;
      }
    }

    const isActive = (pathname.startsWith(href) && href !== '/dashboard') || pathname === href;

    if (subItems) {
      const isAnyChildActive = subItems.some((sub: any) => pathname === sub.href);
      const isExpanded = expandedKeys[href] ?? isAnyChildActive;
      const isParentActive = isActive || isAnyChildActive;

      return (
        <SidebarMenuItem key={href} className="flex flex-col gap-1">
          <div className="flex items-center w-full">
            <Link href={href} className="flex-1">
              <SidebarMenuButton
                isActive={isParentActive}
                tooltip={label}
                className={cn(
                  'relative h-11 px-4 rounded-xl transition-all duration-500 group',
                  isParentActive
                    ? 'bg-accent text-accent-foreground shadow-2xl scale-[1.03] border-l-4 border-l-white/20'
                    : 'hover:bg-white/10 text-white/60 hover:text-white',
                )}
              >
                <div className={cn(
                  'flex items-center justify-center h-8 w-8 rounded-lg mr-3 shrink-0 transition-all duration-500 shadow-sm',
                  isParentActive ? 'bg-slate-900/40 rotate-6' : 'bg-white/5 group-hover:bg-white/10',
                )}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex flex-col min-w-0 flex-1">
                  <span className="font-black text-[11px] uppercase tracking-wider whitespace-nowrap leading-none">{label}</span>
                </div>
              </SidebarMenuButton>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => toggleExpand(href, e)}
              className="h-8 w-8 shrink-0 ml-1 rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
            >
              <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', isExpanded ? 'rotate-180' : '')} />
            </Button>
          </div>

          {isExpanded && (
            <div className="flex flex-col gap-1 pl-12 pr-2 mt-1 animate-in slide-in-from-top-2 fade-in duration-200">
              {subItems.map((sub: any) => {
                const isSubActive = pathname === sub.href;
                return (
                  <Link key={sub.href} href={sub.href}>
                    <SidebarMenuButton
                      isActive={isSubActive}
                      className={cn(
                        'h-9 px-3 rounded-xl transition-all',
                        isSubActive
                          ? 'bg-white/15 text-white font-bold'
                          : 'text-white/60 hover:text-white hover:bg-white/10',
                      )}
                    >
                      <span className="font-semibold text-[10px] uppercase tracking-wider">{sub.label}</span>
                    </SidebarMenuButton>
                  </Link>
                );
              })}
            </div>
          )}
        </SidebarMenuItem>
      );
    }

    return (
      <SidebarMenuItem key={href}>
        <Link href={href}>
          <SidebarMenuButton
            isActive={isActive}
            tooltip={label}
            className={cn(
              'relative h-11 px-4 rounded-xl transition-all duration-500 group',
              isActive
                ? 'bg-accent text-accent-foreground shadow-2xl scale-[1.03] border-l-4 border-l-white/20'
                : 'hover:bg-white/10 text-white/60 hover:text-white',
            )}
          >
            <div className={cn(
              'flex items-center justify-center h-8 w-8 rounded-lg mr-3 shrink-0 transition-all duration-500 shadow-sm',
              isActive ? 'bg-slate-900/40 rotate-6' : 'bg-white/5 group-hover:bg-white/10',
            )}>
              <Icon className="h-4 w-4" />
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-black text-[11px] uppercase tracking-wider whitespace-nowrap leading-none">{label}</span>
            </div>
            {notificationCount && notificationCount > 0 && (
              <span className={cn(
                'h-4 min-w-[16px] px-1 rounded-full text-[8px] font-black flex items-center justify-center shadow-lg shrink-0 ml-1.5',
                isActive ? 'bg-slate-900 text-accent' : 'bg-accent text-accent-foreground',
              )}>{notificationCount}</span>
            )}
            {isActive && <ChevronRight className="h-3 w-3 opacity-30 ml-1 shrink-0" />}
          </SidebarMenuButton>
        </Link>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar className="border-r-0">
      <SidebarHeader className="p-6 md:p-8">
        <Link href="/dashboard" className="block">
          <Logo className="w-full transform hover:scale-[1.05] transition-transform duration-700 ease-out cursor-pointer" />
        </Link>
      </SidebarHeader>

      {selectedUserIdForAdmin && (
        <div className="mx-4 mb-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 group-data-[collapsible=icon]:hidden">
          <div className="flex flex-col gap-2">
            <div>
              <p className="text-[9px] font-black uppercase tracking-widest text-amber-500">Impersonation Mode</p>
              <p className="text-xs font-bold text-white truncate mt-0.5">
                {safeNonAdminUsers.find(u => u.id === selectedUserIdForAdmin)?.name || 'Branch Office'}
              </p>
            </div>
            <Button
              variant="destructive"
              size="sm"
              className="h-7 w-full text-[10px] uppercase font-black tracking-wider rounded-xl bg-amber-600 hover:bg-amber-500 text-white"
              onClick={() => setSelectedUserIdForAdmin(null)}
            >
              Exit Impersonation
            </Button>
          </div>
        </div>
      )}

      <SidebarContent className="no-scrollbar px-3 md:px-4 space-y-6 md:space-y-8 pt-2 md:pt-4">
        {navGroups.map((group) => (
          <SidebarGroup key={group.label} className="p-0">
            <SidebarGroupLabel className="text-[8px] md:text-[9px] font-black uppercase text-white/20 tracking-[0.4em] px-4 mb-2 md:mb-3">
              {group.label}
            </SidebarGroupLabel>
            <SidebarMenu className="gap-1 md:gap-1.5">
              {group.items.map(renderItem)}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="p-4 md:p-6 mt-auto">
        <div className="flex flex-col gap-3">
          <ClearCacheDialog
            trigger={
              <Button
                variant="ghost"
                className="w-full justify-start h-11 px-3.5 rounded-2xl bg-white/5 hover:bg-amber-500/20 text-white/70 hover:text-amber-300 font-black text-[10px] uppercase tracking-wider border border-white/5 hover:border-amber-500/20 group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:justify-center active:scale-95 transition-all shadow-sm"
                title="Purge App Cache & Boost Speed"
              >
                <div className="flex items-center justify-center h-7 w-7 rounded-lg bg-amber-500/15 mr-2.5 shrink-0 text-amber-400">
                  <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                </div>
                <span className="group-data-[collapsible=icon]:hidden font-black truncate">
                  {isPunjabi ? 'ਕੈਸ਼ ਸਾਫ਼ ਕਰੋ' : 'Clear Cache & Boost'}
                </span>
              </Button>
            }
          />
          <div className="p-4 md:p-6 rounded-[2rem] md:rounded-[2.5rem] bg-white/5 border border-white/5 backdrop-blur-md group-data-[collapsible=icon]:hidden shadow-inner relative overflow-hidden group/footer">
            <div className="absolute top-0 right-0 p-2 opacity-5 group-hover/footer:opacity-10 transition-opacity"><ShieldCheck className="h-16 w-16" /></div>
            <div className="space-y-1.5">
              <p className="text-[7px] md:text-[8px] font-black text-accent uppercase tracking-[0.3em]">
                {isPunjabi ? 'ਤਿਆਰ ਕਰਤਾ' : 'Created & Developed By'}
              </p>
              <p className="text-[10px] md:text-xs font-black text-white uppercase tracking-tight">Prabhjot Singh</p>
              <p className="text-[8px] md:text-[9px] font-bold text-white/40 uppercase tracking-widest">
                {isPunjabi ? 'ਸੰਪਰਕ 6239760585' : 'Contact 6239760585'}
              </p>
            </div>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
