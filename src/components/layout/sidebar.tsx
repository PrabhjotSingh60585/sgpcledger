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
  Wallet,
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
  Palette,
  Send,
  ExternalLink,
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
  Fingerprint,
  MessageSquare,
  BookOpen,
  Contact,
  Ticket,
  ScrollText,
  FileText,
  Clock,
  Mail,
  ShieldAlert,
  HelpCircle,
  FileDown,
  AlertCircle,
  ChevronsDownUp,
  ChevronsUpDown,
} from 'lucide-react';
import { Logo } from '@/components/icons/logo';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc } from 'firebase/firestore';
import { useLanguage } from '@/context/language-context';
import { cn } from '@/lib/utils';
import { hasPermission, isFeatureAuthorized } from '@/lib/permission-presets';
import { checkGranularPermission, GRANULAR_SYSTEM_MODULES } from '@/lib/granular-permissions';
import { resolvePortalId } from '@/lib/portal-registry';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ClearCacheDialog } from '@/components/system/clear-cache-dialog';
function Icon3D({
  icon: Icon,
  colorGradient,
  isActive,
}: {
  icon: any;
  colorGradient?: string;
  isActive?: boolean;
}) {
  const gradient = colorGradient || 'bg-gradient-to-br from-amber-400 via-amber-500 to-amber-700';
  return (
    <div
      className={cn(
        'relative flex items-center justify-center p-1 rounded-2xl mr-3 shrink-0 transition-all duration-300',
        'bg-slate-900/40 border border-white/10 shadow-[inset_0_1px_2px_rgba(255,255,255,0.1),0_2px_6px_rgba(0,0,0,0.3)]',
        isActive ? 'bg-white/20 border-white/30 shadow-[0_0_15px_rgba(255,255,255,0.2)]' : 'hover:bg-white/10'
      )}
    >
      <div
        className={cn(
          'relative flex items-center justify-center h-9 w-9 rounded-xl shrink-0 transition-all duration-300',
          gradient,
          'shadow-[0_4px_10px_rgba(0,0,0,0.35),inset_0_1px_1.5px_rgba(255,255,255,0.45),inset_0_-2px_4px_rgba(0,0,0,0.35)]',
          isActive
            ? 'scale-105 rotate-2 shadow-[0_6px_16px_rgba(0,0,0,0.55),inset_0_1.5px_2px_rgba(255,255,255,0.7)] ring-2 ring-white/40'
            : 'group-hover:scale-105 group-hover:rotate-1'
        )}
      >
        {/* 3D Glass Light Sheen */}
        <div className="absolute inset-x-1.5 top-0.5 h-2.5 rounded-t-lg bg-white/35 blur-[0.4px] pointer-events-none" />
        <Icon className="h-5 w-5 text-white drop-shadow-[0_1.5px_2.5px_rgba(0,0,0,0.7)]" />
      </div>
    </div>
  );
}

export function AppSidebar() {
  const { isPunjabi, t } = useLanguage();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const {
    currentUserRole, currentUserProfile, currentUser, salaries, advances, leaveRequests, staffDocuments,
    approvalRequests, isSuperAdmin, rolePermissions, userPermissionOverrides, branchPermissionBoundaries, selectedUserIdForAdmin, setSelectedUserIdForAdmin, safeNonAdminUsers, keyboardShortcuts, currentBranchId
  } = useData();
  const firestore = useFirestore();
  const [branchBranding, setBranchBranding] = React.useState<{ schoolName?: string; logoUrl?: string; schoolCode?: string } | null>(null);
  const brandingBranchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';
  React.useEffect(() => {
    let cancelled = false;
    async function loadBranchBranding() {
      if (!firestore || !brandingBranchId) { setBranchBranding(null); return; }
      try {
        const snapshot = await getDoc(doc(firestore, 'system_settings', 'school_customization_' + brandingBranchId));
        if (!cancelled) setBranchBranding(snapshot.exists() ? (snapshot.data().settings || null) : null);
      } catch (error) {
        // Branding is optional; never block the dashboard if settings are unavailable.
        if (!cancelled) setBranchBranding(null);
      }
    }
    loadBranchBranding();
    return () => { cancelled = true; };
  }, [firestore, brandingBranchId]);

  const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
  const isAdmin = portalId === 'auditor';
  const isPrincipal = portalId === 'principal';
  const isBranch = portalId === 'branch';
  const isExecutive = portalId === 'secretary_education' || portalId === 'assistant_director';
  const isAssistantDirector = portalId === 'assistant_director';
  const isHeadOffice = portalId === 'head_office';
  const executivePortalPath = isAssistantDirector ? '/dashboard/assistant-director' : '/dashboard/executive';
  const roleType = effectiveRole as 'admin' | 'executive' | 'branch' | 'user';

  // Evaluate permissions via root permission engine with assignedDuties precedence
  const can = (duty: string) => {
    const assignedDuties = currentUserProfile?.assignedDuties;
    if (
      duty === 'canRequestStaffProfileUpdates' &&
      (!assignedDuties || !Object.prototype.hasOwnProperty.call(assignedDuties, duty))
    ) {
      return true;
    }
    return hasPermission(duty, currentUserProfile?.designation || effectiveRole, assignedDuties);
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

  const pendingApprovalsCount = React.useMemo(() => {
    if (!approvalRequests) return 0;
    return approvalRequests.filter(r => r.status === 'Pending').length;
  }, [approvalRequests]);

  const [expandedKeys, setExpandedKeys] = React.useState<Record<string, boolean>>({});
  const toggleExpand = (key: string, e: React.MouseEvent) => {
    e.preventDefault();
    setExpandedKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  // Group collapse state (all slides open/expanded by default)
  const [collapsedGroups, setCollapsedGroups] = React.useState<Record<string, boolean>>({});
  const isAllGroupsCollapsed = React.useMemo(() => {
    return Object.keys(collapsedGroups).length > 0 && Object.values(collapsedGroups).every(Boolean);
  }, [collapsedGroups]);

  const toggleGroupCollapse = (label: string) => {
    setCollapsedGroups(prev => ({ ...prev, [label]: !prev[label] }));
  };

  const handleToggleAllGroups = () => {
    if (isAllGroupsCollapsed) {
      // Expand all groups
      setCollapsedGroups({});
    } else {
      // Collapse all groups
      const allCollapsed: Record<string, boolean> = {};
      organizedNavGroups.forEach(g => {
        allCollapsed[g.label] = true;
      });
      setCollapsedGroups(allCollapsed);
    }
  };

  // ---------------------------------------------------------------------------
  // SUPER ADMIN: isolated governance-only sidebar
  // Developer does NOT operate any ERP module directly. All controls live
  // exclusively on /dashboard/super-admin (Command Centre).
  const cleanEmail = (currentUser?.email || currentUserProfile?.email || '').toLowerCase().trim();
  const isAuditorAdmin = isAdmin && (
    String(currentUserProfile?.displayName || '').toUpperCase().includes('INTERNAL AUDITOR') ||
    String(currentUserProfile?.designation || '').toUpperCase().includes('INTERNAL AUDITOR')
  );
  const isActualSuperAdmin = isSuperAdmin && cleanEmail !== 'iadesgpc@gmail.com';

  if (isActualSuperAdmin) {
    let currentGovernanceTab = 'workflow_management';
    try {
      const sp = searchParams?.get('tab');
      if (sp) currentGovernanceTab = sp;
    } catch (_) {}

    const superAdminNavGroups = [
      {
        label: isPunjabi ? 'ਮੁੱਖ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ' : 'CORE GOVERNANCE',
        items: [
          { tab: 'smtp_super_control', href: '/dashboard/super-admin?tab=smtp_super_control', label: isPunjabi ? 'ਈਮੇਲ ਗੇਟਵੇ' : 'Email Gateway', icon: Mail, color: 'bg-gradient-to-br from-amber-400 via-amber-500 to-amber-700' },
          { tab: 'workflow_smtp_control', href: '/dashboard/super-admin?tab=workflow_smtp_control', label: isPunjabi ? 'ਕਾਰਜ ਸੂਚਨਾਵਾਂ' : 'Workflow Alerts', icon: MessageSquare, color: 'bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800' },
          { tab: 'workflow_management', href: '/dashboard/super-admin?tab=workflow_management', label: isPunjabi ? 'ਪ੍ਰਵਾਨਗੀਆਂ' : 'Approvals', icon: ShieldCheck, color: 'bg-gradient-to-br from-blue-500 via-indigo-600 to-blue-800' },
          { tab: 'root_engine', href: '/dashboard/super-admin?tab=root_engine', label: isPunjabi ? 'ਰੂਟ ਇੰਜਣ' : 'Root Engine', icon: Cpu, color: 'bg-gradient-to-br from-fuchsia-500 via-purple-600 to-pink-700' },
          { tab: 'branches', href: '/dashboard/super-admin?tab=branches', label: isPunjabi ? 'ਸ਼ਾਖਾਵਾਂ' : 'Branches', icon: Building2, color: 'bg-gradient-to-br from-emerald-400 via-teal-600 to-green-800' },
          { tab: 'role_matrix', href: '/dashboard/super-admin?tab=role_matrix', label: isPunjabi ? 'ਅਧਿਕਾਰ' : 'Permissions', icon: Users, color: 'bg-gradient-to-br from-orange-400 via-rose-500 to-red-700' },
        ],
      },
      {
        label: isPunjabi ? 'ਸੁਰੱਖਿਆ ਅਤੇ ਨਿਯਮਾਵਲੀ' : 'SECURITY & POLICIES',
        items: [
          { tab: 'auth', href: '/dashboard/super-admin?tab=auth', label: isPunjabi ? 'ਦੋਹਰੀ 2FA' : 'Dual 2FA', icon: KeyRound, color: 'bg-gradient-to-br from-rose-500 via-red-600 to-amber-700' },
          { tab: 'ip_tracking', href: '/dashboard/super-admin?tab=ip_tracking', label: isPunjabi ? 'ਅਧਿਕਾਰਤ ਯੰਤਰ' : 'Terminals', icon: Smartphone, color: 'bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-700' },
          { tab: 'geo_fence', href: '/dashboard/super-admin?tab=geo_fence', label: isPunjabi ? 'ਜੀਓ-ਫੈਂਸ' : 'Geo-Fence', icon: LockKeyhole, color: 'bg-gradient-to-br from-lime-400 via-emerald-500 to-teal-800' },
          { tab: 'security', href: '/dashboard/super-admin?tab=security', label: isPunjabi ? 'ਸੈਸ਼ਨ' : 'Sessions', icon: Settings2, color: 'bg-gradient-to-br from-slate-400 via-zinc-600 to-slate-800' },
        ],
      },
      {
        label: isPunjabi ? 'ਆਡਿਟ ਅਤੇ ਸਿਸਟਮ ਰਿਕਾਰਡ' : 'AUDIT & INFRASTRUCTURE',
        items: [
          { tab: 'activity_trail', href: '/dashboard/super-admin?tab=activity_trail', label: isPunjabi ? 'ਆਡਿਟ ਲੌਗ' : 'Audit Trail', icon: Terminal, color: 'bg-gradient-to-br from-amber-500 via-orange-600 to-yellow-800' },
          { tab: 'database', href: '/dashboard/super-admin?tab=database', label: isPunjabi ? 'ਡਾਟਾਬੇਸ' : 'Database', icon: Database, color: 'bg-gradient-to-br from-blue-600 via-indigo-700 to-violet-900' },
          { tab: 'broadcast', href: '/dashboard/super-admin?tab=broadcast', label: isPunjabi ? 'ਹੁਕਮਨਾਮੇ' : 'Circulars', icon: Radio, color: 'bg-gradient-to-br from-rose-500 via-red-600 to-pink-800' },
          { tab: 'surveys', href: '/dashboard/surveys', label: isPunjabi ? 'ਸਰਵੇਖਣ / ਫਾਰਮ' : 'Surveys & Forms', icon: ClipboardList, color: 'bg-gradient-to-br from-indigo-500 via-purple-600 to-pink-700' },
          { tab: 'report_builder', href: '/dashboard/super-admin?tab=report_builder', label: isPunjabi ? 'ਰਿਪੋਰਟਾਂ' : 'Reports', icon: FileSpreadsheet, color: 'bg-gradient-to-br from-teal-400 via-emerald-600 to-green-800' },
          { tab: 'fye_rollover', href: '/dashboard/super-admin?tab=fye_rollover', label: isPunjabi ? 'ਵਿੱਤੀ ਕਲੋਜ਼ਿੰਗ' : 'FYE Closing', icon: RefreshCw, color: 'bg-gradient-to-br from-yellow-400 via-amber-600 to-orange-800' },
          { tab: 'disaster_recovery', href: '/dashboard/super-admin?tab=disaster_recovery', label: isPunjabi ? 'ਡਾਟਾ ਬੈਕਅੱਪ' : 'Recovery', icon: AlertTriangle, color: 'bg-gradient-to-br from-orange-500 via-red-600 to-rose-800' },
          { tab: 'features', href: '/dashboard/super-admin?tab=features', label: isPunjabi ? 'ਮੌਡਿਊਲ' : 'Modules', icon: Sparkles, color: 'bg-gradient-to-br from-purple-400 via-violet-600 to-indigo-800' },
          { tab: 'help', href: '/dashboard/help', label: isPunjabi ? 'ਸਹਾਇਤਾ ਡੈਸਕ ਅਤੇ ਨਿਯਮਾਵਲੀ' : 'Help Desk & Manual', icon: HelpCircle, color: 'bg-gradient-to-br from-sky-400 via-indigo-600 to-blue-800' },
        ],
      },
    ];

    return (
      <Sidebar className="hidden md:flex border-r-0">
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
                {group.items.map(({ tab, href, label, icon: Icon, color }) => {
                  const isCurrent = pathname === '/dashboard/super-admin' && currentGovernanceTab === tab;
                  return (
                    <SidebarMenuItem key={tab}>
                      <Link href={href}>
                        <SidebarMenuButton
                          isActive={isCurrent}
                          tooltip={label}
                          className={cn(
                            'relative h-11 px-3 rounded-2xl transition-all duration-300 group',
                            isCurrent
                              ? 'bg-white/15 text-white shadow-xl scale-[1.02] border border-white/20 font-black'
                              : 'hover:bg-white/10 text-white/70 hover:text-white font-medium',
                          )}
                        >
                          <Icon3D icon={Icon} colorGradient={color} isActive={isCurrent} />
                          <div className="flex flex-col min-w-0 flex-1">
                            <span className="text-[11px] font-bold tracking-wide whitespace-nowrap leading-none truncate">{label}</span>
                          </div>
                          {isCurrent && <ChevronRight className="h-3.5 w-3.5 text-amber-300 ml-1 shrink-0" />}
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
                : 'Institutional governance engine. Operational ERP actions are isolated and disabled for Developer.'}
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

  if (isHeadOffice) {
    const headOfficeItems = [
      { href: '/dashboard/head-office?tab=approvals', tab: 'approvals', label: isPunjabi ? 'ਸ਼ਾਖਾ ਪ੍ਰਵਾਨਗੀਆਂ' : 'Branch Approvals', icon: ShieldCheck, color: 'bg-gradient-to-br from-amber-500 via-orange-600 to-yellow-800' },
      { href: '/dashboard/head-office?tab=records', tab: 'records', label: isPunjabi ? 'ਸ਼ਾਖਾ ਰਿਕਾਰਡ' : 'Branch Records', icon: ClipboardList, color: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-green-800' },
      { href: '/dashboard/head-office?tab=notes', tab: 'notes', label: isPunjabi ? 'ਦਫ਼ਤਰੀ ਨੋਟ' : 'Office Notes', icon: FileText, color: 'bg-gradient-to-br from-violet-500 via-indigo-600 to-blue-800' },
      { href: '/dashboard/head-office?tab=communication', tab: 'communication', label: isPunjabi ? 'ਸਾਰਾ ਸੰਚਾਰ' : 'All Communication', icon: Mail, color: 'bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-800' },
    ];
    return (
      <Sidebar className="hidden md:flex border-r-0">
        <SidebarHeader className="p-6 md:p-8">
          <Link href="/dashboard/head-office" className="block"><Logo className="w-full" /></Link>
          <div className="px-2 pt-3 text-xs font-black uppercase tracking-widest text-violet-500">Head Office Portal</div>
        </SidebarHeader>
        <SidebarContent className="no-scrollbar px-3 md:px-4 space-y-4 pt-2">
          <SidebarGroup className="p-0">
            <SidebarGroupLabel className="px-4 mb-2 text-[9px] font-black uppercase tracking-[0.3em]">Office Workflow</SidebarGroupLabel>
            <SidebarMenu>{headOfficeItems.map(({ href, tab, label, icon: Icon, color }) => (
              <SidebarMenuItem key={tab}><SidebarMenuButton asChild isActive={pathname === '/dashboard/head-office' && (searchParams?.get('tab') || 'approvals') === tab} className="h-11 rounded-xl"><Link href={href}><span className={`mr-3 rounded-lg p-2 text-white ${color}`}><Icon className="h-4 w-4" /></span><span>{label}</span></Link></SidebarMenuButton></SidebarMenuItem>
            ))}</SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
    );
  }

  // ---------------------------------------------------------------------------
  // SECRETARY EDUCATION: approval and financial monitoring sidebar
  // Secretary Education and Assistant Director see approvals, salary audits, advances, budgets, POs (> ₹5,000), and consolidated reports
  // ---------------------------------------------------------------------------
  if (isPrincipal) {
    const principalActive = pathname === '/dashboard/principal';
    return (
      <Sidebar className="hidden md:flex border-r-0">
        <SidebarHeader className="p-6"><Logo /></SidebarHeader>
        <SidebarContent className="px-3">
          <SidebarGroup>
            <SidebarGroupLabel className="text-white/50 text-[10px] font-black tracking-[0.2em]">PRINCIPAL PORTAL</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={principalActive} tooltip="Principal Portal" className={cn('h-11 rounded-2xl px-3', principalActive ? 'bg-white/15 text-white font-black' : 'text-white/70 hover:text-white')}>
                  <Link href="/dashboard/principal">
                    <Icon3D icon={GraduationCap} colorGradient="bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800" isActive={principalActive} />
                    <span className="text-[11px] font-bold">Branch Approvals</span>
                    <ChevronRight className="ml-auto h-3.5 w-3.5" />
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
      </Sidebar>
    );
  }

  if (isExecutive) {
    let currentExecutiveTab = 'dashboard';
    try {
      const sp = searchParams?.get('tab');
      if (sp) currentExecutiveTab = sp;
    } catch (_) {}

    const executiveNavGroups = [
      {
        label: isPunjabi ? 'ਸਕੱਤਰੇਤ ਪ੍ਰਬੰਧਨ' : 'SECRETARY EDUCATION',
        items: [
          {
            tab: 'dashboard',
            href: `${executivePortalPath}?tab=dashboard`,
            label: isPunjabi ? 'ਡੈਸ਼ਬੋਰਡ' : 'Dashboard',
            icon: LayoutDashboard,
            color: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-slate-900',
          },
          {
            tab: 'approvals',
            href: `${executivePortalPath}?tab=approvals`,
            label: isPunjabi ? 'ਬਕਾਇਆ ਪ੍ਰਵਾਨਗੀਆਂ' : 'Pending Approvals',
            icon: ShieldCheck,
            color: 'bg-gradient-to-br from-amber-500 via-orange-600 to-yellow-800',
            notificationCount: pendingApprovalsCount,
          },
          {
            tab: 'salary-audit',
            href: `${executivePortalPath}?tab=salary-audit`,
            label: isPunjabi ? 'ਤਨਖਾਹ ਆਡਿਟ' : 'Salary Audit',
            icon: Wallet,
            color: 'bg-gradient-to-br from-emerald-400 via-emerald-600 to-teal-800',
            notificationCount: pendingSalariesCount,
          },
          {
            tab: 'advances',
            href: `${executivePortalPath}?tab=advances`,
            label: isPunjabi ? 'ਪੇਸ਼ਗੀ ਪ੍ਰਬੰਧਨ' : 'Advances',
            icon: HandCoins,
            color: 'bg-gradient-to-br from-teal-400 via-emerald-500 to-green-700',
            notificationCount: pendingAdvancesCount,
          },
          {
            tab: 'budgets',
            href: `${executivePortalPath}?tab=budgets`,
            label: isPunjabi ? 'ਬਜਟ ਪ੍ਰਵਾਨਗੀਆਂ' : 'Budget Approvals',
            icon: PieChart,
            color: 'bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800',
          },
          {
            tab: 'purchase-orders',
            href: `${executivePortalPath}?tab=purchase-orders`,
            label: isPunjabi ? 'ਖ਼ਰੀਦ ਆਰਡਰ (> ₹5,000)' : 'Purchase Orders',
            icon: ClipboardCheck,
            color: 'bg-gradient-to-br from-rose-500 via-red-600 to-amber-700',
          },
          {
            tab: 'notices',
            href: `${executivePortalPath}?tab=notices`,
            label: isPunjabi ? 'ਸਰਕਾਰੀ ਨੋਟਿਸ ਅਤੇ ਸਰਕੂਲਰ' : 'Notices & Circulars',
            icon: Send,
            color: 'bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-800',
          },
          {
            tab: 'compliance',
            href: `${executivePortalPath}?tab=compliance`,
            label: isPunjabi ? 'ਪਾਲਣਾ ਅਤੇ ਕਾਨੂੰਨੀ ਹਵਾਲੇ' : 'Compliance & Legal Referrals',
            icon: ShieldAlert,
            color: 'bg-gradient-to-br from-rose-500 via-red-600 to-rose-800',
          },
          {
            tab: 'records',
            href: `${executivePortalPath}?tab=records`,
            label: isPunjabi ? 'ਸ਼ਾਖਾ ਰਿਕਾਰਡ' : 'Branch Records',
            icon: Building2,
            color: 'bg-gradient-to-br from-cyan-500 via-blue-600 to-indigo-800',
          },
        ],
      },
      {
        label: isPunjabi ? 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ' : 'CONSOLIDATED REPORTS',
        items: [
          {
            tab: 'help',
            href: '/dashboard/help',
            label: isPunjabi ? 'ਸਹਾਇਤਾ ਡੈਸਕ ਅਤੇ ਨਿਯਮਾਵਲੀ' : 'Help Desk & Manual',
            icon: HelpCircle,
            color: 'bg-gradient-to-br from-sky-400 via-indigo-600 to-blue-800',
          },
        ],
      },
    ];

    return (
      <Sidebar className="hidden md:flex border-r-0">
        <SidebarHeader className="p-6 md:p-8">
          <Link href={executivePortalPath} className="block">
            <Logo className="w-full transform hover:scale-[1.05] transition-transform duration-700 ease-out cursor-pointer" />
          </Link>
        </SidebarHeader>

        <SidebarContent className="no-scrollbar px-3 md:px-4 space-y-4 md:space-y-6 pt-2 md:pt-4">
          {executiveNavGroups.map((group) => (
            <SidebarGroup key={group.label} className="p-0">
              <SidebarGroupLabel className="text-[8px] md:text-[9px] font-black uppercase text-white/20 tracking-[0.4em] px-4 mb-2 md:mb-3">
                {group.label}
              </SidebarGroupLabel>
              <SidebarMenu className="gap-1 md:gap-1.5">
                {group.items.map(({ tab, href, label, icon: Icon, color, notificationCount }: any) => {
                  const isCurrent = pathname === executivePortalPath && currentExecutiveTab === tab;
                  return (
                    <SidebarMenuItem key={tab}>
                      <SidebarMenuButton
                        asChild
                        isActive={isCurrent}
                        tooltip={label}
                        className={cn(
                          'relative h-11 px-3 rounded-2xl transition-all duration-300 group',
                          isCurrent
                            ? 'bg-white/15 text-white shadow-xl scale-[1.02] border border-white/20 font-black'
                            : 'hover:bg-white/10 text-white/70 hover:text-white font-medium',
                        )}
                      >
                        <Link href={href} aria-current={isCurrent ? 'page' : undefined}>
                          <Icon3D icon={Icon} colorGradient={color} isActive={isCurrent} />
                          <div className="flex flex-col min-w-0 flex-1">
                            <span className="text-[11px] font-bold tracking-wide whitespace-nowrap leading-none truncate">{label}</span>
                          </div>
                          {notificationCount !== undefined && notificationCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[9px] font-black mr-1 shadow-sm shrink-0">
                              {notificationCount}
                            </span>
                          )}
                          {isCurrent && <ChevronRight className="h-3.5 w-3.5 text-amber-300 ml-1 shrink-0" />}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          ))}

          <div className="mx-2 mt-4 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 group-data-[collapsible=icon]:hidden">
            <p className="text-[8px] font-black uppercase tracking-widest text-emerald-400 mb-1">
              {isPunjabi ? 'ਕਾਰਜਕਾਰੀ ਸਕੱਤਰੇਤ ਪੋਰਟਲ' : 'Secretary Education'}
            </p>
            <p className="text-[10px] text-white/60 font-medium leading-snug">
              {isPunjabi
                ? 'ਸਿਰਫ਼ ਪ੍ਰਵਾਨਗੀਆਂ, ਤਨਖਾਹ ਆਡਿਟ ਅਤੇ ਸਾਂਝੀਆਂ ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ ਲਈ ਸਮਰਪਿਤ।'
                : 'Dedicated oversight: approvals, salary audits, budget variance, and consolidated institutional financials.'}
            </p>
          </div>
        </SidebarContent>

        <SidebarFooter className="p-4 md:p-6 mt-auto">
          <div className="flex flex-col gap-3">
            <ClearCacheDialog
              trigger={
                <Button
                  variant="ghost"
                  className="w-full justify-start h-11 px-3.5 rounded-2xl bg-white/5 hover:bg-emerald-500/20 text-white/70 hover:text-emerald-300 font-black text-[10px] uppercase tracking-wider border border-white/5 hover:border-emerald-500/20 group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:justify-center active:scale-95 transition-all shadow-sm"
                  title="Purge App Cache & Boost Speed"
                >
                  <div className="flex items-center justify-center h-7 w-7 rounded-lg bg-emerald-500/15 mr-2.5 shrink-0 text-emerald-400">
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
  // END EXECUTIVE SIDEBAR

  // ---------------------------------------------------------------------------
  // ADMIN / BRANCH / STAFF operational sidebar
  // ---------------------------------------------------------------------------
  const navGroups = [
    ...(isAdmin ? [{
      label: isPunjabi ? 'ਸ਼ਾਖਾ ਨਿਗਰਾਨੀ' : 'BRANCH OVERSIGHT',
      items: [
        { href: '/dashboard/auditor', label: isPunjabi ? 'ਆਡੀਟਰ ਕੰਟਰੋਲ ਸੈਂਟਰ' : 'Auditor Control Centre', icon: LayoutDashboard, color: 'bg-gradient-to-br from-indigo-500 via-blue-600 to-slate-800' },
        { href: '/dashboard?tab=approvals', label: isPunjabi ? 'ਸ਼ਾਖਾ ਮਨਜ਼ੂਰੀਆਂ' : 'Branch Approvals', icon: ShieldCheck, color: 'bg-gradient-to-br from-amber-500 via-orange-600 to-yellow-800', notificationCount: pendingApprovalsCount },
        { href: '/dashboard?tab=data-access', label: isPunjabi ? 'ਸ਼ਾਖਾ ਰਿਕਾਰਡ (ਸਿਰਫ਼ ਪੜ੍ਹਨ ਲਈ)' : 'Branch Records (Read Only)', icon: ClipboardList, color: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-green-800' },
      ],
    }] : []),
    {
      label: isPunjabi ? 'ਮਨੁੱਖੀ ਵਸੀਲੇ' : 'HUMAN RESOURCES',
      items: [
        { href: '/dashboard/salary', label: isPunjabi ? 'ਤਨਖਾਹ ਡੈਸਕ' : 'Salary Desk', icon: Wallet, color: 'bg-gradient-to-br from-emerald-400 via-emerald-600 to-teal-800', notificationCount: pendingSalariesCount, duty: 'canManageSalary', featureId: 'salary' },
        { href: '/dashboard/leaves', label: isPunjabi ? 'ਛੁੱਟੀ ਪ੍ਰਬੰਧਨ' : 'Leave Management', icon: CalendarDays, color: 'bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-700', notificationCount: pendingLeavesCount, duty: 'canViewLeaveHistory', featureId: 'leave' },
        { href: '/dashboard/user-management', label: isPunjabi ? 'ਯੂਜ਼ਰ ਪ੍ਰਬੰਧ' : 'Users & Access', icon: ShieldCheck, color: 'bg-gradient-to-br from-indigo-500 via-blue-600 to-slate-800', roles: ['admin', 'branch'], featureId: 'user_permissions' },
        { href: '/dashboard/staff-documents', label: isPunjabi ? 'ਸਟਾਫ਼ ਪ੍ਰਬੰਧਨ' : 'Staff Management', icon: GraduationCap, color: 'bg-gradient-to-br from-indigo-400 via-purple-600 to-violet-800', notificationCount: pendingDocumentsCount, duty: 'canRequestStaffProfileUpdates', featureId: 'staff_dossiers' },
      ]
    },
    {
      label: isPunjabi ? 'ਵਿੱਤੀ ਪ੍ਰਬੰਧਨ' : 'FINANCE MANAGEMENT',
      items: [
        {
          href: '/dashboard/accounts',
          label: isPunjabi ? 'ਖਾਤਾ ਪ੍ਰਬੰਧਨ' : 'Account Management',
          icon: Building2,
          color: 'bg-gradient-to-br from-blue-500 via-indigo-700 to-slate-900',
          duty: 'canManageBankDetails',
          featureId: 'accounts',
          subItems: [
            { href: '/dashboard/accounts/chart-of-accounts', label: isPunjabi ? 'ਚਾਰਟ ਆਫ਼ ਅਕਾਊਂਟਸ' : 'Chart of Accounts', icon: Building2 },
            { href: '/dashboard/accounts/day-book', label: isPunjabi ? 'ਰੋਜ਼ਨਾਮਚਾ' : 'Day Book', icon: CalendarDays },
            { href: '/dashboard/accounts/journal-vouchers', label: isPunjabi ? 'ਜਰਨਲ ਵਾਊਚਰ' : 'Journal Vouchers', icon: FileCheck2 },
            { href: '/dashboard/accounts/tally-integration', label: isPunjabi ? 'ਟੈਲੀ ਪ੍ਰਾਈਮ ਸਿੰਕ' : 'TallyPrime Sync', icon: FileSpreadsheet },
            { href: '/dashboard/banking?tab=accounts', label: isPunjabi ? 'ਬੈਂਕ ਖਾਤੇ' : 'Bank Accounts', icon: Landmark, featureId: 'bank_accounts' },
            { href: '/dashboard/banking?tab=cheques', label: isPunjabi ? 'ਚੈੱਕ ਰਜਿਸਟਰ' : 'Cheque Register', icon: FileCheck2, featureId: 'cheque' },
            { href: '/dashboard/banking?tab=brs', label: isPunjabi ? 'ਬੈਂਕ ਮਿਲਾਨ' : 'Bank Reconciliation (BRS)', icon: Scale, featureId: 'brs' },
          ]
        },
        { href: '/dashboard/fee-management', label: isPunjabi ? 'ਫੀਸ ਪ੍ਰਬੰਧਨ' : 'Fee Management', icon: Receipt, color: 'bg-gradient-to-br from-rose-400 via-pink-500 to-rose-700', duty: 'canManageFees', featureId: 'fee' },
        { href: '/dashboard/advances', label: isPunjabi ? 'ਐਡਵਾਂਸ ਪ੍ਰਬੰਧਨ' : 'Advance Management', icon: HandCoins, color: 'bg-gradient-to-br from-teal-400 via-emerald-500 to-green-700', notificationCount: pendingAdvancesCount, duty: 'canManageAdvances', featureId: 'advance' },
        { href: '/dashboard/budgets', label: isPunjabi ? 'ਬਜਟ ਪ੍ਰਬੰਧਨ' : 'Budget Management', icon: PieChart, color: 'bg-gradient-to-br from-violet-400 via-purple-600 to-indigo-800', duty: 'canManageBudgets', featureId: 'budgets' },
        { href: '/dashboard/grant', label: isPunjabi ? 'ਗ੍ਰਾਂਟ ਬਜਟ' : 'Grant Budget', icon: Award, color: 'bg-gradient-to-br from-yellow-400 via-amber-500 to-yellow-700', duty: 'canManageGrants', featureId: 'grant' },
      ]
    },
    {
      label: isPunjabi ? 'ਖਰੀਦ ਅਤੇ ਸੰਚਾਲਨ ਪ੍ਰਬੰਧਨ' : 'PROCUREMENT & OPERATIONS',
      items: [
        { href: '/dashboard/bill-management', label: isPunjabi ? 'ਖ਼ਰੀਦ ਪ੍ਰਬੰਧਨ' : 'Purchase Management', icon: ClipboardCheck, color: 'bg-gradient-to-br from-amber-400 via-orange-500 to-amber-700', duty: 'canAccessPurchaseWorkflow', featureId: 'procurement' },
        ...(isAdmin ? [{ href: '/dashboard/bills-approval', label: isPunjabi ? 'ਬਿੱਲ ਮਨਜ਼ੂਰੀਆਂ' : 'Bills Approval', icon: ShieldCheck, color: 'bg-gradient-to-br from-rose-500 via-red-600 to-amber-700', roles: ['admin'], featureId: 'procurement' }] : []),
        { href: '/dashboard/inventory', label: isPunjabi ? 'ਇਨਵੈਂਟਰੀ ਪ੍ਰਬੰਧਨ' : 'Inventory Management', icon: Warehouse, color: 'bg-gradient-to-br from-orange-400 via-amber-600 to-orange-800', duty: 'canManageStock', featureId: 'inventory' },
        { href: '/dashboard/fleet', label: isPunjabi ? 'ਵਾਹਨ ਤੇ ਤੇਲ ਲੌਜਿਸਟਿਕਸ' : 'Fleet & Fuel Logistics', icon: Truck, color: 'bg-gradient-to-br from-orange-500 via-red-500 to-rose-700', roles: ['admin', 'branch'], featureId: 'fleet' },
      ]
    },
    {
      label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਅਤੇ ਵਿਦਿਆਰਥੀ ਸੇਵਾਵਾਂ' : 'ACADEMICS & STUDENT SERVICES',
      items: [
        {
          href: '/dashboard/student-management',
          label: isPunjabi ? 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਜਮਾਤ ਪ੍ਰਬੰਧਨ' : 'Students & Classes',
          icon: Users,
          color: 'bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-800',
          roles: ['admin', 'branch'],
          duty: 'canManageFees',
          featureId: 'student_management',
        },
        {
          href: '/dashboard/udise-preparation',
          label: isPunjabi ? 'ਯੂਡਾਈਸ+ ਡਾਟਾ ਤਿਆਰੀ' : 'UDISE+ Data Preparation',
          icon: FileSpreadsheet,
          color: 'bg-gradient-to-br from-cyan-500 via-blue-600 to-indigo-800',
          roles: ['admin', 'branch'],
        },
        {
          href: '/dashboard/timetable',
          label: isPunjabi ? 'ਟਾਈਮ ਟੇਬਲ ਅਤੇ ਡਾਇਰੀ' : 'Timetable & Digital Diary',
          icon: CalendarDays,
          color: 'bg-gradient-to-br from-indigo-500 via-blue-600 to-cyan-700',
          roles: ['admin', 'branch'],
          duty: 'canManageTimetable',
          featureId: 'timetable',
          subItems: [
            { href: '/dashboard/timetable?tab=substitution', label: isPunjabi ? 'ਅਧਿਆਪਕ ਤਬਦੀਲੀ' : "Teacher's Substitution", icon: Sparkles },
            { href: '/dashboard/timetable?tab=workload', label: isPunjabi ? 'ਕੰਮ ਦਾ ਬੋਝ' : 'Teacher Workload', icon: Target },
            { href: '/dashboard/timetable?tab=lectures', label: isPunjabi ? 'ਲੈਕਚਰ ਟ੍ਰੈਕਿੰਗ' : 'Lecture Tracking', icon: Clock },
            { href: '/dashboard/timetable?tab=class', label: isPunjabi ? 'ਜਮਾਤ ਵਾਰ ਟਾਈਮ ਟੇਬਲ' : 'Class Time Table', icon: CalendarDays },
            { href: '/dashboard/timetable?tab=teacher', label: isPunjabi ? 'ਅਧਿਆਪਕ ਟਾਈਮ ਟੇਬਲ' : 'Teacher Time Table', icon: Users },
            { href: '/dashboard/timetable?tab=diary', label: isPunjabi ? 'ਡਿਜੀਟਲ ਡਾਇਰੀ' : 'Digital Diary & Homework', icon: BookOpen },
          ]
        },
        {
          href: '/dashboard/academic-planner',
          label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਲਰਨਿੰਗ ਹੱਬ' : 'Academic Learning Hub',
          icon: Target,
          color: 'bg-gradient-to-br from-blue-500 via-indigo-600 to-cyan-800',
          roles: ['admin', 'branch'],
          featureId: 'academic_planner',
          subItems: [
            { href: '/dashboard/academic-planner?tab=syllabus', label: isPunjabi ? 'ਸਿਲੇਬਸ ਵੰਡ' : 'Syllabus Distribution', icon: BookOpen },
            { href: '/dashboard/academic-planner?tab=plans', label: isPunjabi ? 'ਪਾਠ ਯੋਜਨਾਵਾਂ' : 'Lesson Plans', icon: CalendarDays },
            { href: '/dashboard/academic-planner?tab=substitute', label: isPunjabi ? 'ਤਬਦੀਲ ਅਧਿਆਪਕ ਹੈਂਡਓਵਰ' : 'Substitute Handover', icon: Sparkles },
            { href: '/dashboard/academic-planner?tab=reports', label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਰਿਪੋਰਟਾਂ' : 'Completion Reports', icon: ClipboardList },
            { href: '/dashboard/academic-planner?tab=chapters', label: isPunjabi ? 'ਅਧਿਆਇ ਸਿੱਖਿਆ' : 'Chapter Lessons', icon: BookOpen },
            { href: '/dashboard/academic-planner?tab=videos', label: isPunjabi ? 'ਸਿੱਖਿਆ ਵੀਡੀਓਜ਼' : 'Curated Videos', icon: Zap },
            { href: '/dashboard/academic-planner?tab=worksheets', label: isPunjabi ? 'ਵਰਕਸ਼ੀਟਾਂ ਅਤੇ ਨੋਟਸ' : 'Worksheets & Notes', icon: FileSpreadsheet },
            { href: '/dashboard/academic-planner?tab=quizzes', label: isPunjabi ? 'ਕਵਿਜ਼ ਅਤੇ ਦੁਹਰਾਈ' : 'Quizzes & Revision', icon: Target },
          ]
        },
        {
          href: '/dashboard/student-ranking',
          label: isPunjabi ? 'ਵਿਦਿਆਰਥੀ ਦਰਜਾਬੰਦੀ ਅਤੇ ਅਵਾਰਡ' : 'Student Ranking & Awards',
          icon: Award,
          color: 'bg-gradient-to-br from-yellow-400 via-amber-500 to-yellow-700',
          roles: ['admin', 'branch'],
          featureId: 'student_ranking',
          subItems: [
            { href: '/dashboard/student-ranking?tab=rankings', label: isPunjabi ? 'ਜਮਾਤ-ਵਾਰ ਰੈਂਕਿੰਗ' : 'Class Rankings', icon: Award },
            { href: '/dashboard/student-ranking?tab=sotm', label: isPunjabi ? 'ਮਹੀਨੇ ਦਾ ਵਿਦਿਆਰਥੀ' : 'Student of the Month', icon: Sparkles },
            { href: '/dashboard/student-ranking?tab=evaluations', label: isPunjabi ? 'ਮਾਸਿਕ ਮੁਲਾਂਕਣ' : 'Monthly Evaluations', icon: ClipboardList },
            { href: '/dashboard/student-ranking?tab=adaptive', label: isPunjabi ? 'ਅਨੁਕੂਲ ਸਿੱਖਿਆ' : 'Adaptive Learning Paths', icon: Target },
          ]
        },
        {
          href: '/dashboard/id-cards',
          label: isPunjabi ? 'ਆਈ.ਡੀ ਕਾਰਡ, ਬੱਸ ਪਾਸ ਤੇ ਸਰਟੀਫਿਕੇਟ' : 'ID Cards, Bus Pass & Certificates',
          icon: Contact,
          color: 'bg-gradient-to-br from-amber-500 via-orange-600 to-rose-700',
          roles: ['admin', 'branch'],
          duty: 'canIssueIdCards',
          featureId: 'id_cards',
          subItems: [
            { href: '/dashboard/id-cards?tab=id_cards', label: isPunjabi ? 'ਆਈ.ਡੀ ਕਾਰਡ ਟੈਂਪਲੇਟਸ' : 'ID Card Templates', icon: Contact },
            { href: '/dashboard/id-cards?tab=bus_pass', label: isPunjabi ? 'ਬੱਸ ਪਾਸ ਟੈਂਪਲੇਟਸ' : 'Bus Pass Templates', icon: Ticket },
            { href: '/dashboard/id-cards?tab=certificates', label: isPunjabi ? 'ਸਰਟੀਫਿਕੇਟ ਟੈਂਪਲੇਟਸ' : 'Certificate Templates', icon: ScrollText },
          ]
        },
      ]
    },
    {
      label: isPunjabi ? 'ਆਮ ਪ੍ਰਸ਼ਾਸਨ' : 'ADMINISTRATION & DAK',
      items: [
        {
          href: '/dashboard/reception',
          label: isPunjabi ? 'ਰਿਸੈਪਸ਼ਨ ਅਤੇ ਪੁੱਛਗਿੱਛ' : 'Reception & Front Desk',
          icon: Contact,
          color: 'bg-gradient-to-br from-emerald-400 via-teal-600 to-cyan-800',
          roles: ['admin', 'branch'],
          duty: 'canManageEnquiries',
          featureId: 'reception',
        },
        {
          href: '/dashboard/library',
          label: isPunjabi ? 'ਕੇਂਦਰੀ ਲਾਇਬ੍ਰੇਰੀ' : 'Central Library',
          icon: BookOpen,
          color: 'bg-gradient-to-br from-amber-400 via-amber-600 to-yellow-800',
          roles: ['admin', 'branch'],
          duty: 'canManageLibraryCatalogue',
          featureId: 'library',
        },
        {
          href: '/dashboard/messaging',
          label: isPunjabi ? 'ਮੈਸੇਜਿੰਗ ਅਤੇ ਐੱਸ.ਐੱਮ.ਐੱਸ.' : 'SMS, Email & Messaging',
          icon: Send,
          color: 'bg-gradient-to-br from-purple-500 via-indigo-600 to-blue-700',
          roles: ['admin', 'branch'],
          duty: 'canSendBroadcastMessages',
          featureId: 'messaging',
        },
        {
          href: '/dashboard/dispatch',
          label: isPunjabi ? 'ਸੰਚਾਰ ਅਤੇ ਡਾਕ' : 'Communication',
          icon: Send,
          color: 'bg-gradient-to-br from-sky-400 via-indigo-500 to-purple-700',
          duty: 'canManageDispatch',
          featureId: 'communication',
        },
        { href: '/dashboard/feedback', label: isPunjabi ? 'ਫੀਡਬੈਕ ਅਤੇ ਸ਼ਿਕਾਇਤ' : 'Feedback & Grievance', icon: MessageSquare, color: 'bg-gradient-to-br from-rose-400 via-pink-600 to-purple-800', featureId: 'feedback' },
        { href: '/dashboard/workflows', label: isPunjabi ? 'ਪ੍ਰਵਾਨਗੀ ਅਤੇ ਕਾਰਜ-ਪ੍ਰਣਾਲੀ' : (isAdmin ? 'Approvals & Workflows' : 'Workflows'), icon: GitPullRequest, color: 'bg-gradient-to-br from-purple-500 via-indigo-600 to-violet-800', notificationCount: pendingApprovalsCount, roles: ['admin'], featureId: 'workflows' },
      ]
    },
  ];

  // Organize operational slides into clear task-based groups for Admin & Branch.
  // Reuse the original item objects so permissions, links, alerts and submenus remain intact.
  const allOperationalItems = navGroups.flatMap(group => group.items);
  const itemsFor = (paths: string[]) =>
    allOperationalItems.filter(item => paths.includes(item.href));
  const organizedNavGroups = [
    ...(isAdmin ? [{
      label: isPunjabi ? 'ਸ਼ਾਖਾ ਨਿਗਰਾਨੀ' : 'BRANCH OVERSIGHT',
      items: itemsFor(['/dashboard?tab=approvals', '/dashboard?tab=data-access']),
    }] : []),
    {
      label: isPunjabi ? 'ਮਨੁੱਖੀ ਵਸੀਲੇ ਅਤੇ ਸਟਾਫ਼' : 'HUMAN RESOURCES & STAFF',
      items: itemsFor([
        '/dashboard/salary', '/dashboard/salary?tab=pending-salary', '/dashboard/reports/salary-audit', '/dashboard/staff-documents',
        '/dashboard/user-management', '/dashboard/leaves',
      ]),
    },
    {
      label: isPunjabi ? 'ਵਿੱਤੀ ਪ੍ਰਬੰਧਨ' : 'FINANCE MANAGEMENT',
      items: itemsFor([
        '/dashboard/accounts',
        '/dashboard/fee-management',
        '/dashboard/advances',
        '/dashboard/budgets',
        '/dashboard/grant',
      ]),
    },
    {
      label: isPunjabi ? 'ਖਰੀਦ, ਸਟਾਕ ਅਤੇ ਵਾਹਨ' : 'PURCHASES, INVENTORY & FLEET',
      items: itemsFor(['/dashboard/bill-management', '/dashboard/bills-approval', '/dashboard/inventory', '/dashboard/fleet']),
    },
    {
      label: isPunjabi ? 'ਰਿਸੈਪਸ਼ਨ ਅਤੇ ਲਾਇਬ੍ਰੇਰੀ' : 'RECEPTION & LIBRARY',
      items: itemsFor(['/dashboard/reception', '/dashboard/library']),
    },
    {
      label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਅਤੇ ਵਿਦਿਆਰਥੀ ਸੇਵਾਵਾਂ' : 'ACADEMICS & STUDENT SERVICES',
      items: itemsFor([
        '/dashboard/student-management',
        '/dashboard/udise-preparation',
        '/dashboard/student-ranking',
        '/dashboard/id-cards',
        '/dashboard/timetable',
        '/dashboard/academic-planner',
      ]),
    },
    {
      label: isPunjabi ? 'ਸੰਚਾਰ, ਮੈਸੇਜਿੰਗ ਅਤੇ ਸ਼ਿਕਾਇਤਾਂ' : 'COMMUNICATION, MESSAGING & GRIEVANCES',
      items: itemsFor(['/dashboard/messaging', '/dashboard/dispatch', '/dashboard/feedback']),
    },
    {
      label: isPunjabi ? 'ਮਨਜ਼ੂਰੀਆਂ ਅਤੇ ਕਾਰਜ-ਪ੍ਰਣਾਲੀ' : 'APPROVALS & WORKFLOWS',
      items: itemsFor(['/dashboard/workflows']),
    },
    {
      label: isPunjabi ? 'ਸੰਸਥਾ ਸੈਟਅੱਪ' : 'INSTITUTIONAL SETUP',
      items: [{ href: '/dashboard/school-customization', label: isPunjabi ? 'ਸੰਸਥਾ ਪ੍ਰੋਫ਼ਾਈਲ ਅਤੇ ਸੈਟਅੱਪ' : 'Institution Profile & Setup', icon: Palette, color: 'bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800', roles: ['admin', 'branch'] }],
    },
    {
      label: isPunjabi ? 'ਰਿਪੋਰਟ ਕੇਂਦਰ' : 'REPORT CENTRE',
      items: [
        { href: '/dashboard/reports?category=Salary%20%26%20Staff', label: isPunjabi ? 'ਤਨਖਾਹ ਅਤੇ ਸਟਾਫ਼' : 'Salary & Staff', icon: Wallet, color: 'bg-gradient-to-br from-emerald-400 via-emerald-600 to-teal-800', duty: 'canAccessReports', featureId: 'report' },
        { href: '/dashboard/reports?category=Advances%20%26%20Finance', label: isPunjabi ? 'ਐਡਵਾਂਸ ਅਤੇ ਵਿੱਤ' : 'Advances & Finance', icon: Coins, color: 'bg-gradient-to-br from-teal-400 via-emerald-500 to-green-700', duty: 'canAccessReports', featureId: 'report' },
        { href: '/dashboard/reports?category=Surveys%20%26%20Governance', label: isPunjabi ? 'ਸਰਵੇਖਣ ਅਤੇ ਪ੍ਰਸ਼ਾਸਨ' : 'Surveys & Governance', icon: ClipboardCheck, color: 'bg-gradient-to-br from-blue-500 via-indigo-600 to-blue-800', duty: 'canAccessReports', featureId: 'report' },
        { href: '/dashboard/reports?category=Academic%20%26%20Revenue', label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਅਤੇ ਆਮਦਨ' : 'Academic & Revenue', icon: GraduationCap, color: 'bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800', duty: 'canAccessReports', featureId: 'report' },
        { href: '/dashboard/reports?category=Audit%20%26%20Inventory', label: isPunjabi ? 'ਆਡਿਟ ਅਤੇ ਸਟਾਕ' : 'Audit & Inventory', icon: Scale, color: 'bg-gradient-to-br from-amber-400 via-orange-600 to-yellow-800', duty: 'canAccessReports', featureId: 'report' },
      ],
    },
  ].filter(group => group.items.length > 0);

  const renderItem = ({ href, label, icon: Icon, color, notificationCount, roles, duty, featureId, flyoutItems, subItems }: any) => {
    // Branch accounts must not inherit the admin-only Workflows slide through
    // the branch operational access defaults below.
    if (isBranch && href === '/dashboard/workflows') return null;
    // Regular Admin needs access to audit and approval slides (Salary Audit,
    // Advance Audit, Bills Approval, and workflows). Restrict operational slides
    // only for an explicitly identified Internal Auditor account.
    if (isAuditorAdmin && featureId && featureId !== 'user_permissions') return null;
    if (isAuditorAdmin && ['/dashboard/bills-approval', '/dashboard/reports/salary-audit'].includes(href)) return null;
    if (!isBranch && cleanEmail === 'babaajapalsingh@gmail.com' && (href === '/dashboard/user-management' || featureId === 'user_permissions')) return null;
    const uid = currentUser?.uid || currentUserProfile?.uid;
    const linkedEmpId = (currentUserProfile as any)?.linkedEmployeeDocId;
    const empId = currentUserProfile?.employeeId;
    const candidateIds = [uid, linkedEmpId, empId].filter(Boolean) as string[];

    let override: boolean | undefined = undefined;
    if (featureId) {
      for (const id of candidateIds) {
        if (userPermissionOverrides[id]?.[featureId] !== undefined) {
          override = userPermissionOverrides[id][featureId];
          break;
        }
      }
    }

    // 1. Explicit per-user override takes precedence if configured, but cannot breach Admin branch boundary
    // Keep Users & Access visible in the Branch portal; other explicitly revoked slides remain hidden.
    if (override === false && !(isBranch && featureId === 'user_permissions')) return null;

    // Check if slide visibility is turned off via Keyboard Command Center switch
    const matchingShortcut = (keyboardShortcuts || []).find((sc: any) => sc.path === href || (href.split('?')[0] && sc.path === href.split('?')[0]));
    // Users & Access must remain visible in the Branch portal even if a shortcut
    // toggle or stale per-user override was configured separately.
    if (
      matchingShortcut &&
      matchingShortcut.disabled &&
      !(featureId === 'user_permissions' && isBranch)
    ) {
      return null;
    }

    // Check Admin Branch Boundary Ceiling: If Admin revoked read access on the branch ceiling, hide module immediately
    if (featureId && !isAdmin && !isSuperAdmin && !isExecutive) {
      const branchCand = [
        // Admin boundaries may be keyed by the branch account UID, branchId, or branchCode.
        currentUser?.uid,
        currentUserProfile?.uid,
        currentUserProfile?.branchId,
        currentUserProfile?.branchCode,
        currentUserProfile?.email,
        currentUser?.email,
      ].filter(Boolean) as string[];

      let effectiveBoundary: any = null;
      for (const bCand of branchCand) {
        if (branchPermissionBoundaries[bCand]) {
          effectiveBoundary = branchPermissionBoundaries[bCand];
          break;
        }
      }

      // Granular boundaries apply to mapped operational modules. Slide-only modules are
      // governed by explicit Admin/Branch slide assignments below.
      const boundaryModule = GRANULAR_SYSTEM_MODULES.find((module) => module.featureId === featureId);
      if (boundaryModule && effectiveBoundary && !isBranch) {
        // Missing saved boundary means the Admin has not customized a ceiling yet.
        // Do not treat that absence as an explicit deny; explicit slide grants below
        // still control Branch visibility, and a saved boundary can revoke Read.
        const moduleBoundary = effectiveBoundary[boundaryModule.id] || effectiveBoundary[featureId];
        if (moduleBoundary && !Object.values(moduleBoundary).some((sub: any) => sub?.read === true)) return null;
      }

      // Branch accounts inherit the operational slide defaults when no per-slide
      // override exists. Explicit Admin/Branch revocations (override === false)
      // are handled above, and saved Admin branch boundaries can still revoke Read.
      // This keeps newly created Branch IDs functional without erasing legacy grants.
    }

    if (override === true) {
      // Explicitly enabled by branch manager or admin for this user
    } else {
      // 2. Compute whether the user has duty access or role-level clearance for this feature
      const isFeaturePermitted = featureId
        ? (isFeatureAuthorized(featureId, effectiveRole, currentUserProfile?.assignedDuties) ||
           (currentUserProfile?.designation ? isFeatureAuthorized(featureId, currentUserProfile.designation, currentUserProfile?.assignedDuties) : false))
        : false;

      const hasSpecificDutyAccess = duty ? can(duty) : false;
      const hasAnyDutyAccess = isFeaturePermitted || hasSpecificDutyAccess;

      // 3. Role restriction check:
      // If the user has explicit duty clearance or preset clearance for this slide, bypass the generic role restriction
      if (roles && !roles.includes(effectiveRole) && !hasAnyDutyAccess) {
        return null;
      }

      // 4. Operational duty check:
      // If a specific duty is configured, check it, but if the whole feature is authorized by other duties in its category, permit access
      if (duty && !hasSpecificDutyAccess && !isFeaturePermitted) {
        return null;
      }

      // 5. Role default feature toggle check (rolePermissions)
      if (featureId) {
        const checkRolePerm = (perms: Record<string, boolean> | undefined) => {
          if (!perms) return true;
          if (perms[featureId] === false) return false;
          if (featureId === 'budgets' && perms['budget'] === false) return false;
          if (featureId === 'fee' && perms['feeManagement'] === false) return false;
          return true;
        };

        // If user does not have operational duty granted for this feature, check rolePermissions
        if (!hasAnyDutyAccess) {
          if (roleType === 'admin' && !checkRolePerm(rolePermissions?.admin)) return null;
          if (roleType === 'branch' && !checkRolePerm(rolePermissions?.branch)) return null;
          // Staff must always be able to open Feedback & Grievance to submit issues; this does not grant access to other modules.
          if (roleType === 'user' && featureId !== 'feedback') return null;
        }
      }
    }

    const currentFullUrl = searchParams?.toString() ? `${pathname}?${searchParams.toString()}` : pathname;
    const isActive = href.includes('?')
      ? (currentFullUrl === href || currentFullUrl.startsWith(href + '&'))
      : ((pathname.startsWith(href) && href !== '/dashboard' && !pathname.includes('?')) || pathname === href);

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
                  'relative min-h-[3rem] h-auto py-2 px-3.5 rounded-2xl transition-all duration-300 group',
                  isParentActive
                    ? 'bg-white/15 text-white shadow-xl scale-[1.02] border border-white/20 font-black'
                    : 'hover:bg-white/10 text-white/70 hover:text-white font-medium',
                )}
              >
                <Icon3D icon={Icon} colorGradient={color} isActive={isParentActive} />
                <div className="flex flex-col min-w-0 flex-1 py-0.5">
                  <span className="font-bold text-xs md:text-[13px] tracking-wide leading-snug break-words">{label}</span>
                </div>
              </SidebarMenuButton>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => toggleExpand(href, e)}
              className="h-8 w-8 shrink-0 ml-1 rounded-lg text-white/50 hover:bg-white/10 hover:text-white self-center"
            >
              <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', isExpanded ? 'rotate-180' : '')} />
            </Button>
          </div>

          {isExpanded && (
            <div className="flex flex-col gap-1 pl-11 pr-2 mt-1 animate-in slide-in-from-top-2 fade-in duration-200">
              {subItems.filter((sub: any) => {
                if (!sub.featureId) return true;
                const uid = currentUser?.uid || currentUserProfile?.uid;
                return !uid || userPermissionOverrides[uid]?.[sub.featureId] !== false;
              }).map((sub: any) => {
                const isSubActive = pathname === sub.href;
                return (
                  <Link key={sub.href} href={sub.href}>
                    <SidebarMenuButton
                      isActive={isSubActive}
                      className={cn(
                        'min-h-[2.25rem] h-auto py-1.5 px-3.5 rounded-xl transition-all',
                        isSubActive
                          ? 'bg-white/15 text-white font-bold'
                          : 'text-white/60 hover:text-white hover:bg-white/10',
                      )}
                    >
                      <span className="font-semibold text-xs tracking-wide leading-snug break-words">{sub.label}</span>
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
              'relative min-h-[3rem] h-auto py-2 px-3.5 rounded-2xl transition-all duration-300 group',
              isActive
                ? 'bg-white/15 text-white shadow-xl scale-[1.02] border border-white/20 font-black'
                : 'hover:bg-white/10 text-white/70 hover:text-white font-medium',
            )}
          >
            <Icon3D icon={Icon} colorGradient={color} isActive={isActive} />
            <div className="flex flex-col min-w-0 flex-1 py-0.5">
              <span className="font-bold text-xs md:text-[13px] tracking-wide leading-snug break-words">{label}</span>
            </div>
            {notificationCount && notificationCount > 0 && (
              <span className={cn(
                'h-4 min-w-[16px] px-1 rounded-full text-[8px] font-black flex items-center justify-center shadow-lg shrink-0 ml-1.5',
                isActive ? 'bg-slate-900 text-accent' : 'bg-accent text-accent-foreground',
              )}>{notificationCount}</span>
            )}
            {isActive && <ChevronRight className="h-3.5 w-3.5 text-amber-300 ml-1 shrink-0" />}
          </SidebarMenuButton>
        </Link>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar className="hidden md:flex border-r-0">
      <SidebarHeader className="p-6 md:p-8">
        <Link href="/dashboard" className="block">
          <Logo className="w-full transform hover:scale-[1.05] transition-transform duration-700 ease-out cursor-pointer" />
        </Link>
        {branchBranding?.schoolName && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-2.5">
            {branchBranding.logoUrl && (
              <img src={branchBranding.logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg bg-white object-contain p-1" />
            )}
            <div className="min-w-0">
              <p className="truncate text-[10px] font-black uppercase tracking-wide text-white">{branchBranding.schoolName}</p>
              {branchBranding.schoolCode && <p className="truncate text-[9px] text-white/50">{branchBranding.schoolCode}</p>}
            </div>
          </div>
        )}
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

      <SidebarContent className="no-scrollbar px-3 md:px-4 space-y-5 md:space-y-6 pt-2 md:pt-4">
        {/* Quick Collapse All / Expand All Action Button */}
        <div className="px-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleToggleAllGroups}
            className="w-full h-8 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white font-black text-[9px] uppercase tracking-wider flex items-center justify-between border border-white/5 transition-all"
            title={isAllGroupsCollapsed ? "Expand all slide groups" : "Collapse all slide groups into one view"}
          >
            <span className="flex items-center gap-1.5">
              {isAllGroupsCollapsed ? (
                <ChevronsUpDown className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <ChevronsDownUp className="h-3.5 w-3.5 text-sky-400" />
              )}
              <span>{isAllGroupsCollapsed ? (isPunjabi ? 'ਸਾਰੇ ਗਰੁੱਪ ਖੋਲ੍ਹੋ' : 'Expand All Slides') : (isPunjabi ? 'ਸਾਰੇ ਗਰੁੱਪ ਸਮੇਟੋ' : 'Collapse All Slides')}</span>
            </span>
            <Badge variant="outline" className="text-[8px] font-bold border-white/10 bg-white/5 text-white/50 px-1.5 py-0 h-4">
              {organizedNavGroups.length}
            </Badge>
          </Button>
        </div>

        {organizedNavGroups.map((group) => {
          const visibleItems = group.items.map(renderItem).filter(Boolean);
          if (visibleItems.length === 0) return null;
          const isCollapsed = Boolean(collapsedGroups[group.label]);

          return (
            <SidebarGroup key={group.label} className="p-0">
              <SidebarGroupLabel 
                onClick={() => toggleGroupCollapse(group.label)}
                className="cursor-pointer select-none text-[10px] md:text-[11px] font-extrabold uppercase text-white/90 hover:text-white tracking-[0.12em] px-3.5 py-3 mb-2 flex items-center justify-between gap-2 group transition-all rounded-xl border border-white/15 bg-white/[0.07] hover:bg-white/[0.12] hover:border-amber-400/40 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
              >
                <span>{group.label}</span>
                <ChevronDown className={cn(
                  "h-3 w-3 text-white/30 group-hover:text-white/70 transition-transform duration-200",
                  isCollapsed ? "-rotate-90" : "rotate-0"
                )} />
              </SidebarGroupLabel>
              {!isCollapsed && (
                <SidebarMenu className="gap-1 md:gap-1.5 animate-in fade-in duration-200">
                  {visibleItems}
                </SidebarMenu>
              )}
            </SidebarGroup>
          );
        })}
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
