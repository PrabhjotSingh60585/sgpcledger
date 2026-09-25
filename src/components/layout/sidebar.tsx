'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
  LifeBuoy,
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
  Fingerprint,
  Webhook,
  ExternalLink,
  IndianRupee,
} from 'lucide-react';
import { Logo } from '@/components/icons/logo';
import { useData } from '@/context/data-context';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ClearCacheDialog } from '@/components/system/clear-cache-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export function AppSidebar() {
  const pathname = usePathname();
  const { 
    currentUserRole, currentUserProfile, currentUser, salaries, advances, leaveRequests, staffDocuments, 
    isSuperAdmin, rolePermissions, userPermissionOverrides, selectedUserIdForAdmin, setSelectedUserIdForAdmin, safeNonAdminUsers 
  } = useData();

  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
  const isAdmin = effectiveRole === 'admin';
  const isBranch = effectiveRole === 'branch';
  const roleType = (isSuperAdmin ? 'superadmin' : effectiveRole) as 'superadmin' | 'admin' | 'branch' | 'user';

  const can = (duty: string) => {
    if (isAdmin || isBranch || isSuperAdmin) return true;
    const selfServiceDuties = [
      'canManageSalary',
      'canManageAdvances',
      'canApproveLeaves',
      'canAccessSettings',
      'canAccessHelp',
      'canAccessDashboard',
      'canManageNotifications',
      'canManageStaffProfiles',
      'canViewLeaveHistory',
    ];
    if (selfServiceDuties.includes(duty)) return true;
    return currentUserProfile?.assignedDuties?.[duty] === true;
  };

  const pendingSalariesCount = React.useMemo(() => {
    if (!salaries) return 0;
    if (isAdmin || isBranch) {
      return salaries.filter(s => s.status === 'submitted').length;
    }
    return salaries.filter(s => s.createdBy === currentUser?.uid && s.status === 'submitted').length;
  }, [isAdmin, isBranch, salaries, currentUser]);

  const pendingAdvancesCount = React.useMemo(() => {
    if (!advances) return 0;
    const pendingStatuses = ['IN_SUMMARY', 'Pending'];
    if (isAdmin || isBranch) {
      return advances.filter(a => pendingStatuses.includes(a.status)).length;
    }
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

  const [openFlyoutKey, setOpenFlyoutKey] = React.useState<string | null>(null);
  const flyoutTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  const handleMouseEnter = (key: string) => {
    if (flyoutTimeoutRef.current) clearTimeout(flyoutTimeoutRef.current);
    setOpenFlyoutKey(key);
  };

  const handleMouseLeave = () => {
    flyoutTimeoutRef.current = setTimeout(() => {
      setOpenFlyoutKey(null);
    }, 250);
  };

  const navGroups = [
    {
      label: 'INSTITUTIONAL ERP SUITE',
      items: [
        { 
          href: '/dashboard/accounts', 
          label: '34. ACCOUNTS MANAGEMENT', 
          icon: IndianRupee, 
          isErpModule: true,
          featureId: 'accounts_management',
          flyoutItems: [
            { href: '/dashboard/accounts/chart-of-accounts', label: 'Chart of Accounts' },
            { href: '/dashboard/accounts/day-book', label: 'Day Book' },
            { href: '/dashboard/accounts/day-book-old', label: 'Day Book (Old)' },
            { href: '/dashboard/accounts/journal-vouchers', label: 'Journal Vouchers' },
            { href: '/dashboard/accounts/reports', label: 'Reports' },
            { href: '/dashboard/accounts/tally-integration', label: 'Tally Integration' },
          ],
        },
        { 
          href: '/dashboard/inventory', 
          label: '35. INVENTORY MANAGEMENT', 
          icon: GraduationCap, 
          isErpModule: true,
          featureId: 'inventory',
        },
      ]
    },
    {
      label: 'HUMAN RESOURCES',
      items: [
        { href: '/dashboard/salary', label: isAdmin ? 'Salary Audit' : 'Salary Hub', icon: Banknote, notificationCount: pendingSalariesCount, duty: 'canManageSalary', featureId: 'salary' },
        { href: '/dashboard/leaves', label: 'Leave Hub', icon: CalendarDays, notificationCount: pendingLeavesCount, duty: 'canApproveLeaves', featureId: 'leave' },
        { href: '/dashboard/staff-documents', label: 'Staff Dossier', icon: GraduationCap, notificationCount: pendingDocumentsCount, featureId: 'staff_dossiers' },
      ]
    },
    {
      label: 'PROCUREMENT & INVENTORY',
      items: [
        { href: '/dashboard/bill-management', label: 'Purchase Hub', icon: ClipboardCheck, duty: 'canAccessPurchaseWorkflow', featureId: 'procurement' },
        { href: '/dashboard/inventory', label: 'Store & Stock', icon: Warehouse, duty: 'canManageStock', featureId: 'inventory' },
      ]
    },
    {
      label: 'FINANCE & ACCOUNTS',
      items: [
        { href: '/dashboard/advances', label: isAdmin ? 'Advance Audit' : 'Advance Hub', icon: HandCoins, notificationCount: pendingAdvancesCount, duty: 'canManageAdvances', featureId: 'advance' },
        { href: '/dashboard/fleet', label: 'Fleet & Transport', icon: Truck, featureId: 'fleet' },
        { href: '/dashboard/fee-management', label: isAdmin ? 'Fee Audit' : 'Fee Management', icon: Receipt, featureId: 'fee' },
        { href: '/dashboard/budgets', label: 'Budget Builder', icon: PieChart, featureId: 'budgets' },
        { href: '/dashboard/grant', label: 'Grant Portfolio', icon: Award, duty: 'canManageGrants', featureId: 'grant' },
      ]
    },
    {
      label: 'BANKING & REGISTRY',
      items: [
        { href: '/dashboard/brs', label: 'BRS Terminal', icon: Scale, duty: 'canManageBRS', featureId: 'brs' },
        { href: '/dashboard/cheque-register', label: 'Instrument Registry', icon: FileCheck2, duty: 'canManageCheques', featureId: 'cheque' },
        { href: '/dashboard/my-bank-details', label: 'Bank Registry', icon: Landmark, duty: 'canManageBankDetails', featureId: 'bank' },
      ]
    },
    {
      label: 'ADMINISTRATION & DAK',
      items: [
        { 
          href: '/dashboard/dispatch', 
          label: 'Communication Hub', 
          icon: Send, 
          featureId: 'communication',
          flyoutItems: [
            { href: '/dashboard/dispatch', label: 'Official Communication Hub' },
            { href: '/dashboard/dispatch?tab=register', label: 'Outgoing Dispatch (DAK Out)' },
            { href: '/dashboard/receipt', label: 'Incoming DAK Register (DAK In)' },
            { href: '/dashboard/dispatch?tab=resolutions', label: 'Executive Circulars & Orders' },
            { href: '/dashboard/dispatch?tab=editor', label: 'Official Letter & Raavi Editor' },
          ]
        },
        { href: '/dashboard/receipt', label: 'Inward DAK Registry', icon: Inbox, featureId: 'communication' },
        { href: '/dashboard/parties', label: 'Beneficiaries', icon: Users, roles: ['admin', 'branch'], duty: 'canManageParties', featureId: 'beneficiaries' },
        { href: '/dashboard/workflows', label: 'Approval Workflows', icon: GitPullRequest, featureId: 'workflows' },
        { href: '/dashboard/reports', label: 'Audit Reports', icon: ClipboardList, duty: 'canAccessReports', featureId: 'report' },
      ]
    },
    {
      label: 'SYSTEM & SECURITY',
      items: [
        ...(isSuperAdmin ? [{ href: '/dashboard/super-admin', label: 'Super Admin Control', icon: ShieldCheck }] : []),
        { href: '/dashboard/user-management', label: 'User Permissions', icon: ShieldCheck, roles: ['admin', 'branch'], featureId: 'user_permissions' },
        { href: '/dashboard/biometric-attendance/api-integration', label: 'Biometric API', icon: Webhook, roles: ['admin', 'branch'], featureId: 'configuration' },
        { href: '/dashboard/biometric-attendance/logs', label: 'Biometric Logs', icon: Fingerprint, roles: ['admin', 'branch'], featureId: 'configuration' },
        { href: '/dashboard/settings', label: 'Configuration', icon: Settings2, featureId: 'configuration' },
        { href: '/dashboard/help', label: 'Knowledge Base', icon: LifeBuoy, featureId: 'knowledge_base' },
      ]
    }
  ];

  const visibleNavGroups = navGroups;

  const renderItem = ({ href, label, icon: Icon, notificationCount, roles, duty, featureId, isErpModule, flyoutItems }: any) => {
    if (roles && !roles.includes(effectiveRole)) return null;
    if (duty && !can(duty)) return null;

    if (featureId && !isSuperAdmin) {
      const uid = currentUser?.uid || currentUserProfile?.uid;
      // 1. Check per-user override (set by Super Admin per branch/admin)
      if (uid && userPermissionOverrides[uid] !== undefined) {
        const override = userPermissionOverrides[uid][featureId];
        if (override === false) return null;
        if (override === true) { /* explicitly allowed — skip global check */ }
      } else {
        // 2. Fall back to global role matrix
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

    if (flyoutItems) {
      return (
        <SidebarMenuItem 
          key={href} 
          onMouseEnter={() => handleMouseEnter(href)} 
          onMouseLeave={handleMouseLeave}
          className="relative"
        >
          <Popover open={openFlyoutKey === href} onOpenChange={(open) => setOpenFlyoutKey(open ? href : null)}>
            <PopoverTrigger asChild>
              <Link href={href} className="w-full block">
                <SidebarMenuButton
                  isActive={isActive}
                  tooltip={label}
                  className={cn(
                    "relative h-12 px-3 rounded-2xl transition-all duration-300 group cursor-pointer",
                    isActive
                      ? "bg-[#002833] text-white shadow-2xl scale-[1.02] border-l-4 border-l-[#f26522]"
                      : "hover:bg-white/10 text-white/80 hover:text-white"
                  )}
                >
                  <div className="flex items-center justify-center h-8 w-8 rounded-full bg-[#f26522] text-white mr-3 shrink-0 shadow-md group-hover:scale-105 transition-transform">
                    <Icon className="h-4 w-4" />
                  </div>

                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="font-black text-[11px] uppercase tracking-wider whitespace-nowrap leading-none text-white">{label}</span>
                  </div>

                  <ExternalLink className="h-3.5 w-3.5 text-[#f26522] ml-1 shrink-0 opacity-80 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                </SidebarMenuButton>
              </Link>
            </PopoverTrigger>

            <PopoverContent
              side="right"
              align="start"
              sideOffset={14}
              onMouseEnter={() => handleMouseEnter(href)}
              onMouseLeave={handleMouseLeave}
              className="z-50 w-72 p-2 rounded-2xl bg-[#002b36] border border-teal-700/60 shadow-2xl backdrop-blur-2xl text-white animate-in fade-in zoom-in-95 duration-200"
            >
              <div className="flex flex-col gap-0.5">
                {flyoutItems.map((sub: any) => {
                  const isSubActive = pathname === sub.href;
                  return (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      onClick={() => setOpenFlyoutKey(null)}
                      className={cn(
                        "flex items-center justify-between px-4 py-3 text-sm font-semibold rounded-xl transition-all group/sub",
                        isSubActive 
                          ? "bg-white/15 text-white font-bold" 
                          : "text-white/90 hover:text-white hover:bg-white/10"
                      )}
                    >
                      <span className="tracking-wide">{sub.label}</span>
                      <ExternalLink className="h-4 w-4 text-[#f26522] group-hover/sub:scale-110 group-hover/sub:translate-x-0.5 transition-all shrink-0 ml-3" />
                    </Link>
                  );
                })}
              </div>
            </PopoverContent>
          </Popover>
        </SidebarMenuItem>
      );
    }

    if (isErpModule) {
      return (
        <SidebarMenuItem key={href}>
          <Link href={href}>
            <SidebarMenuButton
              isActive={isActive}
              tooltip={label}
              className={cn(
                "relative h-12 px-3 rounded-2xl transition-all duration-300 group",
                isActive
                  ? "bg-[#002833] text-white shadow-2xl scale-[1.02] border-l-4 border-l-[#f26522]"
                  : "hover:bg-white/10 text-white/80 hover:text-white"
              )}
            >
              <div className="flex items-center justify-center h-8 w-8 rounded-full bg-[#f26522] text-white mr-3 shrink-0 shadow-md group-hover:scale-105 transition-transform">
                <Icon className="h-4 w-4" />
              </div>

              <div className="flex flex-col min-w-0 flex-1">
                <span className="font-black text-[11px] uppercase tracking-wider whitespace-nowrap leading-none text-white">{label}</span>
              </div>
            </SidebarMenuButton>
          </Link>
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
              "relative h-11 px-4 rounded-xl transition-all duration-500 group",
              isActive
                ? "bg-accent text-accent-foreground shadow-2xl scale-[1.03] border-l-4 border-l-white/20"
                : "hover:bg-white/10 text-white/60 hover:text-white"
            )}
          >
            <div className={cn(
              "flex items-center justify-center h-8 w-8 rounded-lg mr-3 shrink-0 transition-all duration-500 shadow-sm",
              isActive ? "bg-slate-900/40 rotate-6" : "bg-white/5 group-hover:bg-white/10"
            )}>
              <Icon className="h-4 w-4" />
            </div>

            <div className="flex flex-col min-w-0 flex-1">
              <span className="font-black text-[11px] uppercase tracking-wider whitespace-nowrap leading-none">{label}</span>
            </div>

            {notificationCount && notificationCount > 0 && (
              <span className={cn(
                "h-4 min-w-[16px] px-1 rounded-full text-[8px] font-black flex items-center justify-center shadow-lg shrink-0 ml-1.5",
                isActive ? "bg-slate-900 text-accent" : "bg-accent text-accent-foreground"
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
              Revert to Super Admin
            </Button>
          </div>
        </div>
      )}

      <SidebarContent className="no-scrollbar px-3 md:px-4 space-y-6 md:space-y-8 pt-2 md:pt-4">
        {visibleNavGroups.map((group) => (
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
                <span className="group-data-[collapsible=icon]:hidden font-black truncate">Clear Cache & Boost</span>
              </Button>
            }
          />
          <div className="p-4 md:p-6 rounded-[2rem] md:rounded-[2.5rem] bg-white/5 border border-white/5 backdrop-blur-md group-data-[collapsible=icon]:hidden shadow-inner relative overflow-hidden group/footer">
            <div className="absolute top-0 right-0 p-2 opacity-5 group-hover/footer:opacity-10 transition-opacity"><ShieldCheck className="h-16 w-16" /></div>
            <div className="space-y-1.5">
              <p className="text-[7px] md:text-[8px] font-black text-accent uppercase tracking-[0.3em]">Created & Developed By</p>
              <p className="text-[10px] md:text-xs font-black text-white uppercase tracking-tight">Prabhjot Singh</p>
              <p className="text-[8px] md:text-[9px] font-bold text-white/40 uppercase tracking-widest">Contact 6239760585</p>
            </div>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
