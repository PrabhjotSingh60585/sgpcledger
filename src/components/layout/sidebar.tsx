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
  Activity,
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
  HardDrive,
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
  Layers,
  MessageSquare,
  BookOpen,
  Video,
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
  Wrench,
  Briefcase,
  UserCheck,
  BarChart3,
  LayoutGrid,
  TrendingUp,
  ShoppingCart,
  Lock,
  Pencil,
  Globe,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  Check,
  X,
  Mic,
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
import { ADMIN_SLIDES, getAdminSlide } from '@/lib/admin-slides';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const adminGroupNamesPa: Record<string, string> = {
  'Command & Institutions': 'ਕੇਂਦਰੀ ਨਿਗਰਾਨੀ ਅਤੇ ਸੰਸਥਾਵਾਂ',
  'Finance & Accounting': 'ਵਿੱਤ ਅਤੇ ਲੇਖਾ',
  'Assets & Operations': 'ਸੰਪਤੀਆਂ ਅਤੇ ਸੰਚਾਲਨ',
  'Human Resources': 'ਮਨੁੱਖੀ ਵਸੀਲੇ',
  'Governance & Reporting': 'ਪ੍ਰਬੰਧ ਅਤੇ ਰਿਪੋਰਟਾਂ',
  'AI & Support': 'ਏਆਈ ਅਤੇ ਸਹਾਇਤਾ',
};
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
        'relative flex items-center justify-center p-1 rounded-2xl mr-3 shrink-0 transition-all duration-300 group-data-[collapsible=icon]:mr-0 group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:p-0 group-data-[collapsible=icon]:shadow-none',
        'bg-slate-900/40 border border-white/10 shadow-[inset_0_1px_2px_rgba(255,255,255,0.1),0_2px_6px_rgba(0,0,0,0.3)]',
        isActive ? 'bg-white/20 border-white/30 shadow-[0_0_15px_rgba(255,255,255,0.2)]' : 'hover:bg-white/10'
      )}
    >
      <div
        className={cn(
          'relative flex items-center justify-center h-9 w-9 rounded-xl shrink-0 transition-all duration-300 group-data-[collapsible=icon]:h-4 group-data-[collapsible=icon]:w-4 group-data-[collapsible=icon]:rounded-md group-data-[collapsible=icon]:shadow-none',
          gradient,
          'shadow-[0_4px_10px_rgba(0,0,0,0.35),inset_0_1px_1.5px_rgba(255,255,255,0.45),inset_0_-2px_4px_rgba(0,0,0,0.35)]',
          isActive
            ? 'scale-105 rotate-2 shadow-[0_6px_16px_rgba(0,0,0,0.55),inset_0_1.5px_2px_rgba(255,255,255,0.7)] ring-2 ring-white/40'
            : 'group-hover:scale-105 group-hover:rotate-1'
        )}
      >
        {/* 3D Glass Light Sheen */}
        <div className="absolute inset-x-1.5 top-0.5 h-2.5 rounded-t-lg bg-white/35 blur-[0.4px] pointer-events-none" />
        <Icon className="h-5 w-5 text-white drop-shadow-[0_1.5px_2.5px_rgba(0,0,0,0.7)] group-data-[collapsible=icon]:h-4 group-data-[collapsible=icon]:w-4" />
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
  const isStudentPortal = portalId === 'student' || pathname === '/dashboard/student' || pathname?.startsWith('/dashboard/student/') || String(currentUserRole || '').toLowerCase() === 'student';
  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
  const cleanEmail = (currentUser?.email || currentUserProfile?.email || '').toLowerCase().trim();
  const isActualSuperAdmin = isSuperAdmin && cleanEmail !== 'iadesgpc@gmail.com';
  const isAdmin = portalId === 'auditor';
  const isPrincipal = portalId === 'principal';
  const isBranch = portalId === 'branch';
  const isExecutive = portalId === 'secretary_education' || portalId === 'assistant_director';
  const isAssistantDirector = portalId === 'assistant_director';
  const isHeadOffice = portalId === 'head_office';
  const isBranchScoped =
    isBranch ||
    isPrincipal ||
    Boolean(currentBranchId && currentBranchId !== 'central' && currentBranchId !== 'ALL') ||
    Boolean(currentUserProfile?.branchId && currentUserProfile?.branchId !== 'central' && currentUserProfile?.branchId !== 'ALL');
  const canAccessApprovals = isAdmin || isSuperAdmin || isActualSuperAdmin || isExecutive || portalId === 'developer' || portalId === 'head_office' || String(effectiveRole).toLowerCase().includes('admin') || cleanEmail === 'iadesgpc@gmail.com';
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
    const isCentral = isSuperAdmin || isActualSuperAdmin || isAdmin || isExecutive || isHeadOffice;
    if (isCentral || isBranch) {
      return salaries.filter(s => {
        const st = String(s.status || (s as any).approvalStatus || '').toLowerCase().trim();
        return st === 'submitted' || st === 'review' || st === 'under_review';
      }).length;
    }
    return salaries.filter(s => s.createdBy === currentUser?.uid && (s.status === 'submitted' || s.status === 'review')).length;
  }, [isSuperAdmin, isActualSuperAdmin, isAdmin, isExecutive, isHeadOffice, isBranch, salaries, currentUser]);

  const pendingAdvancesCount = React.useMemo(() => {
    if (!advances) return 0;
    const isCentral = isSuperAdmin || isActualSuperAdmin || isAdmin || isExecutive || isHeadOffice;
    const pendingStatuses = ['in_summary', 'pending', 'submitted'];
    if (isCentral || isBranch) return advances.filter(a => pendingStatuses.includes(String(a.status || '').toLowerCase())).length;
    return advances.filter(a => a.userId === currentUser?.uid && pendingStatuses.includes(String(a.status || '').toLowerCase())).length;
  }, [isSuperAdmin, isActualSuperAdmin, isAdmin, isExecutive, isHeadOffice, isBranch, advances, currentUser]);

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

  // Individual navigation groups remain independently collapsible.
  const [collapsedGroups, setCollapsedGroups] = React.useState<Record<string, boolean>>({});
  const toggleGroupCollapse = (label: string) => {
    setCollapsedGroups(prev => ({ ...prev, [label]: !prev[label] }));
  };

  // User customizable group names and slide ordering preferences
  const [customGroupNames, setCustomGroupNames] = React.useState<Record<string, string>>({});
  const [editingGroupKey, setEditingGroupKey] = React.useState<string | null>(null);
  const [editingGroupInput, setEditingGroupInput] = React.useState<string>('');
  const [customSlideOrder, setCustomSlideOrder] = React.useState<Record<string, string[]>>({});
  const [customSlideNames, setCustomSlideNames] = React.useState<Record<string, string>>({});
  const [editingSlideHref, setEditingSlideHref] = React.useState<string | null>(null);
  const [editingSlideInput, setEditingSlideInput] = React.useState<string>('');
  const [reorderModeGroup, setReorderModeGroup] = React.useState<string | null>(null);

  React.useEffect(() => {
    try {
      const storedGroupNames = localStorage.getItem('sgpc_custom_group_names');
      if (storedGroupNames) setCustomGroupNames(JSON.parse(storedGroupNames));
      const storedSlideOrder = localStorage.getItem('sgpc_custom_slide_order');
      if (storedSlideOrder) setCustomSlideOrder(JSON.parse(storedSlideOrder));
      const storedSlideNames = localStorage.getItem('sgpc_custom_slide_names');
      if (storedSlideNames) setCustomSlideNames(JSON.parse(storedSlideNames));
    } catch (e) {
      console.warn('Failed to load navigation preferences:', e);
    }
  }, []);

  if (isStudentPortal) {
    return null;
  }

  const handleSaveGroupName = (groupKey: string, newName: string) => {
    const updated = { ...customGroupNames, [groupKey]: newName.trim() || groupKey };
    setCustomGroupNames(updated);
    setEditingGroupKey(null);
    try {
      localStorage.setItem('sgpc_custom_group_names', JSON.stringify(updated));
    } catch (_) {}
  };

  const handleSaveSlideName = (href: string, newName: string) => {
    const updated = { ...customSlideNames, [href]: newName.trim() };
    setCustomSlideNames(updated);
    setEditingSlideHref(null);
    try {
      localStorage.setItem('sgpc_custom_slide_names', JSON.stringify(updated));
    } catch (_) {}
  };

  const handleMoveSlide = (groupKey: string, currentItemHref: string, direction: 'up' | 'down', allHrefs: string[]) => {
    const currentOrder = customSlideOrder[groupKey] && customSlideOrder[groupKey].length > 0
      ? [...customSlideOrder[groupKey]]
      : [...allHrefs];
    
    // Ensure all current hrefs exist in order
    allHrefs.forEach(h => {
      if (!currentOrder.includes(h)) currentOrder.push(h);
    });

    const index = currentOrder.indexOf(currentItemHref);
    if (index === -1) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= currentOrder.length) return;

    // Swap
    const temp = currentOrder[index];
    currentOrder[index] = currentOrder[targetIndex];
    currentOrder[targetIndex] = temp;

    const updated = { ...customSlideOrder, [groupKey]: currentOrder };
    setCustomSlideOrder(updated);
    try {
      localStorage.setItem('sgpc_custom_slide_order', JSON.stringify(updated));
    } catch (_) {}
  };

  // ---------------------------------------------------------------------------
  // SUPER ADMIN: isolated governance-only sidebar
  // Developer does NOT operate any ERP module directly. All controls live
  // exclusively on /dashboard/super-admin (Command Centre).
  const isAuditorAdmin = isAdmin && (
    String(currentUserProfile?.displayName || '').toUpperCase().includes('INTERNAL AUDITOR') ||
    String(currentUserProfile?.designation || '').toUpperCase().includes('INTERNAL AUDITOR')
  );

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
          { tab: 'ai_gateway_settings', href: '/dashboard/super-admin?tab=ai_gateway_settings', label: isPunjabi ? 'AI ਗੇਟਵੇ ਸੈਟਿੰਗਾਂ' : 'AI Gateway Settings', icon: Cpu, color: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700' },
          { tab: 'workflow_smtp_control', href: '/dashboard/super-admin?tab=workflow_smtp_control', label: isPunjabi ? 'ਕਾਰਜ ਸੂਚਨਾਵਾਂ' : 'Workflow Alerts', icon: MessageSquare, color: 'bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800' },
          { tab: 'workflow_management', href: '/dashboard/super-admin?tab=workflow_management', label: isPunjabi ? 'ਪ੍ਰਵਾਨਗੀਆਂ ਨੀਤੀਆਂ' : 'Approval Policies', icon: ShieldCheck, color: 'bg-gradient-to-br from-blue-500 via-indigo-600 to-blue-800' },
          { tab: 'multi_branch_approvals', href: '/dashboard?tab=approvals', label: isPunjabi ? 'ਮਨਜ਼ੂਰੀਆਂ (੫ ਡਾਟਾ ਕਿਸਮਾਂ)' : 'Approvals Desk (5 Data Types)', icon: ShieldCheck, color: 'bg-gradient-to-br from-amber-500 via-orange-600 to-yellow-800' },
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
          { tab: 'surveys', href: '/dashboard/surveys', label: isPunjabi ? 'ਗੂਗਲ ਫਾਰਮ' : 'Google Forms', icon: ClipboardList, color: 'bg-gradient-to-br from-indigo-500 via-purple-600 to-pink-700' },
          { tab: 'report_builder', href: '/dashboard/super-admin?tab=report_builder', label: isPunjabi ? 'ਰਿਪੋਰਟਾਂ' : 'Reports', icon: FileSpreadsheet, color: 'bg-gradient-to-br from-teal-400 via-emerald-600 to-green-800' },
          { tab: 'fye_rollover', href: '/dashboard/super-admin?tab=fye_rollover', label: isPunjabi ? 'ਵਿੱਤੀ ਕਲੋਜ਼ਿੰਗ' : 'FYE Closing', icon: RefreshCw, color: 'bg-gradient-to-br from-yellow-400 via-amber-600 to-orange-800' },
          { tab: 'disaster_recovery', href: '/dashboard/super-admin?tab=disaster_recovery', label: isPunjabi ? 'ਡਾਟਾ ਬੈਕਅੱਪ' : 'Recovery', icon: AlertTriangle, color: 'bg-gradient-to-br from-orange-500 via-red-600 to-rose-800' },
          { tab: 'features', href: '/dashboard/super-admin?tab=features', label: isPunjabi ? 'ਮੌਡਿਊਲ' : 'Modules', icon: Sparkles, color: 'bg-gradient-to-br from-purple-400 via-violet-600 to-indigo-800' },
          { tab: 'user_manual', href: '/dashboard/user-manual', label: isPunjabi ? 'ਯੂਜ਼ਰ ਮੈਨੂਅਲ' : 'User Operations Manual', icon: BookOpen, color: 'bg-gradient-to-br from-amber-400 via-amber-600 to-amber-800' },
          { tab: 'help', href: '/dashboard/help', label: isPunjabi ? 'ਸਹਾਇਤਾ ਡੈਸਕ ਅਤੇ ਨਿਯਮਾਵਲੀ' : 'Help Desk & Manual', icon: HelpCircle, color: 'bg-gradient-to-br from-sky-400 via-indigo-600 to-blue-800' },
        ],
      },
    ];

    return (
      <Sidebar className="hidden md:flex border-r-0">
        <SidebarHeader className="p-6 md:p-8">
          <Link href="/dashboard/super-admin" className="block group-data-[collapsible=icon]:hidden">
            <Logo theme="dark" className="w-full transform hover:scale-[1.03] transition-transform duration-500 ease-out cursor-pointer" />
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
                          <div className="flex flex-col min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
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

        <SidebarFooter className="mt-auto shrink-0 p-4 md:p-6 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <div className="flex flex-col gap-3">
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
      { href: '/dashboard/head-office?tab=directorate', tab: 'directorate', label: isPunjabi ? 'ਕਮਾਂਡ ਡੈੱਕ (ਸਮੀਖਿਆ ਤੇ ਨੋਟਿਸ)' : 'Command Deck & Inquiries', icon: Activity, color: 'bg-gradient-to-br from-indigo-500 via-purple-600 to-indigo-800' },
      { href: '/dashboard/head-office?tab=approvals', tab: 'approvals', label: isPunjabi ? 'ਸ਼ਾਖਾ ਪ੍ਰਵਾਨਗੀਆਂ' : 'Branch Approvals', icon: ShieldCheck, color: 'bg-gradient-to-br from-amber-500 via-orange-600 to-yellow-800' },
      { href: '/dashboard/head-office?tab=records', tab: 'records', label: isPunjabi ? 'ਸ਼ਾਖਾ ਰਿਕਾਰਡ' : 'Branch Records', icon: ClipboardList, color: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-green-800' },
      { href: '/dashboard/head-office?tab=notes', tab: 'notes', label: isPunjabi ? 'ਦਫ਼ਤਰੀ ਨੋਟ' : 'Office Notes', icon: FileText, color: 'bg-gradient-to-br from-violet-500 via-indigo-600 to-blue-800' },
      { href: '/dashboard/head-office?tab=communication', tab: 'communication', label: isPunjabi ? 'ਸਾਰਾ ਸੰਚਾਰ' : 'All Communication', icon: Mail, color: 'bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-800' },
    ];
    return (
      <Sidebar className="hidden md:flex border-r-0">
        <SidebarHeader className="p-6 md:p-8">
          <Link href="/dashboard/head-office" className="block group-data-[collapsible=icon]:hidden"><Logo theme="dark" className="w-full" /></Link>
          <div className="px-2 pt-3 text-xs font-black uppercase tracking-widest text-violet-500 group-data-[collapsible=icon]:hidden">Head Office Portal</div>
        </SidebarHeader>
        <SidebarContent className="no-scrollbar px-3 md:px-4 space-y-4 pt-2">
          <SidebarGroup className="p-0">
            <SidebarGroupLabel className="px-4 mb-2 text-[9px] font-black uppercase tracking-[0.3em]">Office Workflow</SidebarGroupLabel>
            <SidebarMenu>{headOfficeItems.map(({ href, tab, label, icon: Icon, color }) => (
              <SidebarMenuItem key={tab}><SidebarMenuButton asChild isActive={pathname === '/dashboard/head-office' && (searchParams?.get('tab') || 'approvals') === tab} className="h-11 rounded-xl"><Link href={href}><span className={`mr-3 rounded-lg p-2 text-white group-data-[collapsible=icon]:mr-0 group-data-[collapsible=icon]:p-0 ${color}`}><Icon className="h-4 w-4" /></span><span className="group-data-[collapsible=icon]:hidden">{label}</span></Link></SidebarMenuButton></SidebarMenuItem>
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
        <SidebarHeader className="p-6"><div className="group-data-[collapsible=icon]:hidden"><Logo theme="dark" /></div></SidebarHeader>
        <SidebarContent className="px-3">
          <SidebarGroup>
            <SidebarGroupLabel className="text-white/50 text-[10px] font-black tracking-[0.2em]">PRINCIPAL PORTAL</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={principalActive} tooltip="Principal Portal" className={cn('h-11 rounded-2xl px-3', principalActive ? 'bg-white/15 text-white font-black' : 'text-white/70 hover:text-white')}>
                  <Link href="/dashboard/principal">
                    <Icon3D icon={GraduationCap} colorGradient="bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800" isActive={principalActive} />
                    <span className="text-[11px] font-bold group-data-[collapsible=icon]:hidden">Branch Approvals</span>
                    <ChevronRight className="ml-auto h-3.5 w-3.5 group-data-[collapsible=icon]:hidden" />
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
        label: isPunjabi ? (currentUserProfile?.role === 'assistant_director' ? 'ਸਹਾਇਕ ਡਾਇਰੈਕਟਰ ਦਫ਼ਤਰ' : 'ਸਕੱਤਰ ਵਿੱਦਿਆ ਸਕੱਤਰੇਤ') : (currentUserProfile?.role === 'assistant_director' ? 'ASSISTANT DIRECTOR' : 'SECRETARY EDUCATION'),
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
        label: isPunjabi ? 'ਸੰਸਥਾਗਤ ਮਾਡਿਊਲ ਤੇ ਸਲਾਈਡਾਂ' : 'INSTITUTIONAL MODULES & SLIDES',
        items: [
          {
            tab: 'accounts',
            href: '/dashboard/accounts',
            label: isPunjabi ? 'ਖਾਤੇ ਅਤੇ ਲੇਖਾ ਜੋਖਾ' : 'Accounts & General Ledger',
            icon: Landmark,
            color: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-indigo-800',
          },
          {
            tab: 'salary',
            href: '/dashboard/salary',
            label: isPunjabi ? 'ਤਨਖਾਹ ਪ੍ਰਬੰਧਨ' : 'Salary Management Desk',
            icon: Wallet,
            color: 'bg-gradient-to-br from-blue-500 via-indigo-600 to-violet-800',
          },
          {
            tab: 'advances_desk',
            href: '/dashboard/advances',
            label: isPunjabi ? 'ਪੇਸ਼ਗੀ ਸਲਾਈਡ' : 'Advances Management',
            icon: HandCoins,
            color: 'bg-gradient-to-br from-teal-400 via-emerald-500 to-green-700',
          },
          {
            tab: 'budgets_desk',
            href: '/dashboard/budgets',
            label: isPunjabi ? 'ਸਾਲਾਨਾ ਬਜਟ' : 'Approved Budget Heads',
            icon: PieChart,
            color: 'bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800',
          },
          {
            tab: 'bills',
            href: '/dashboard/bill-management',
            label: isPunjabi ? 'ਬਿੱਲ ਤੇ ਖ਼ਰੀਦ' : 'Bills & Procurement',
            icon: ClipboardCheck,
            color: 'bg-gradient-to-br from-rose-500 via-red-600 to-amber-700',
          },
          {
            tab: 'fee_management',
            href: '/dashboard/fee-management',
            label: isPunjabi ? 'ਫੀਸ ਪ੍ਰਬੰਧਨ' : 'Fee Management',
            icon: Receipt,
            color: 'bg-gradient-to-br from-amber-400 via-amber-600 to-amber-800',
          },
          {
            tab: 'staff_directory',
            href: '/dashboard/staff-documents',
            label: isPunjabi ? 'ਸਟਾਫ਼ ਡਾਇਰੈਕਟਰ' : 'Staff Directory & Dossiers',
            icon: Users,
            color: 'bg-gradient-to-br from-cyan-500 via-blue-600 to-indigo-800',
          },
          {
            tab: 'leaves',
            href: '/dashboard/leaves',
            label: isPunjabi ? 'ਛੁੱਟੀਆਂ' : 'Leaves & Attendance',
            icon: CalendarDays,
            color: 'bg-gradient-to-br from-teal-500 via-teal-700 to-slate-900',
          },
          {
            tab: 'reports',
            href: '/dashboard/reports',
            label: isPunjabi ? 'ਰਿਪੋਰਟ ਕੇਂਦਰ' : 'Central Report Hub',
            icon: BarChart3,
            color: 'bg-gradient-to-br from-indigo-500 via-purple-600 to-pink-700',
          },
        ],
      },
      {
        label: isPunjabi ? 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ' : 'CONSOLIDATED REPORTS',
        items: [
          {
            tab: 'user_manual',
            href: '/dashboard/user-manual',
            label: isPunjabi ? 'ਯੂਜ਼ਰ ਮੈਨੂਅਲ' : 'User Operations Manual',
            icon: BookOpen,
            color: 'bg-gradient-to-br from-amber-400 via-amber-600 to-amber-800',
          },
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
          <Link href={executivePortalPath} className="block group-data-[collapsible=icon]:hidden">
            <Logo theme="dark" className="w-full transform hover:scale-[1.03] transition-transform duration-500 ease-out cursor-pointer" />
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
                          <div className="flex flex-col min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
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

        <SidebarFooter className="mt-auto shrink-0 p-4 md:p-6 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
          <div className="flex flex-col gap-3">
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
    ...(canAccessApprovals ? [{
      label: isPunjabi ? 'ਸ਼ਾਖਾ ਨਿਗਰਾਨੀ ਅਤੇ ਮਨਜ਼ੂਰੀਆਂ' : 'BRANCH OVERSIGHT & APPROVALS',
      items: [
        { href: '/dashboard/auditor', label: isPunjabi ? 'ਆਡੀਟਰ ਕੰਟਰੋਲ ਸੈਂਟਰ' : 'Auditor Control Centre', icon: LayoutDashboard, color: 'bg-gradient-to-br from-indigo-500 via-blue-600 to-slate-800' },
        { href: '/dashboard?tab=approvals', label: isPunjabi ? 'ਸ਼ਾਖਾ ਮਨਜ਼ੂਰੀਆਂ' : 'Branch Approvals', icon: ShieldCheck, color: 'bg-gradient-to-br from-amber-500 via-orange-600 to-yellow-800', notificationCount: pendingApprovalsCount },
        { href: '/dashboard?tab=data-access', label: isPunjabi ? 'ਸ਼ਾਖਾ ਰਿਕਾਰਡ (ਸਿਰਫ਼ ਪੜ੍ਹਨ ਲਈ)' : 'Branch Records (Read Only)', icon: ClipboardList, color: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-green-800' },
      ],
    }] : []),
    {
      label: isPunjabi ? 'ਵਿੱਤੀ ਪ੍ਰਬੰਧਨ' : 'FINANCE MANAGEMENT',
      items: [
        {
          href: '/dashboard/accounting-integration',
          label: isPunjabi ? 'ਲੇਖਾ ਏਕੀਕਰਣ (੧੫ ਸਲਾਈਡਾਂ)' : 'Accounting Integration',
          icon: Layers,
          color: 'bg-gradient-to-br from-emerald-400 via-teal-600 to-cyan-800',
          duty: 'canManageBankDetails',
          featureId: 'accounts',
        },
        {
          href: '/dashboard/accounts',
          label: isPunjabi ? 'ਖਾਤਾ ਪ੍ਰਬੰਧਨ' : 'Account Management',
          icon: Building2,
          color: 'bg-gradient-to-br from-blue-500 via-indigo-700 to-slate-900',
          duty: 'canManageBankDetails',
          featureId: 'accounts',
        },
        { href: '/dashboard/fee-management', label: isPunjabi ? 'ਫੀਸ ਪ੍ਰਬੰਧਨ' : 'Fee Management', icon: Receipt, color: 'bg-gradient-to-br from-rose-400 via-pink-500 to-rose-700', duty: 'canManageFees', featureId: 'fee' },
        { href: '/dashboard/budgets', label: isPunjabi ? 'ਬਜਟ ਪ੍ਰਬੰਧਨ' : 'Budget Management', icon: PieChart, color: 'bg-gradient-to-br from-violet-400 via-purple-600 to-indigo-800', duty: 'canManageBudgets', featureId: 'budgets' },
        { href: '/dashboard/grant', label: isPunjabi ? 'ਗ੍ਰਾਂਟ ਪ੍ਰਬੰਧਨ' : 'Grant Management', icon: Award, color: 'bg-gradient-to-br from-yellow-400 via-amber-500 to-yellow-700', duty: 'canManageGrants', featureId: 'grant' },
        { href: '/dashboard/advances', label: isPunjabi ? 'ਐਡਵਾਂਸ ਪ੍ਰਬੰਧਨ' : 'Advance Management', icon: HandCoins, color: 'bg-gradient-to-br from-teal-400 via-emerald-500 to-green-700', notificationCount: pendingAdvancesCount, duty: 'canManageAdvances', featureId: 'advance' },
        { href: '/dashboard/bill-management', label: isPunjabi ? 'ਖ਼ਰੀਦ ਪ੍ਰਬੰਧਨ' : 'Purchase Management', icon: ClipboardCheck, color: 'bg-gradient-to-br from-amber-400 via-orange-500 to-amber-700', duty: 'canAccessPurchaseWorkflow', featureId: 'procurement' },
        { href: '/dashboard/inventory', label: isPunjabi ? 'ਇਨਵੈਂਟਰੀ ਪ੍ਰਬੰਧਨ' : 'Inventory Management', icon: Warehouse, color: 'bg-gradient-to-br from-orange-400 via-amber-600 to-orange-800', duty: 'canManageStock', featureId: 'inventory' },
        { href: '/dashboard/infrastructure', label: isPunjabi ? 'ਬੁਨਿਆਦੀ ਢਾਂਚਾ ਪ੍ਰਬੰਧਨ' : 'Infrastructure Management', icon: Building2, color: 'bg-gradient-to-br from-teal-400 via-cyan-600 to-blue-800' },
        { href: '/dashboard/fleet', label: isPunjabi ? 'ਟ੍ਰਾਂਸਪੋਰਟ ਪ੍ਰਬੰਧਨ' : 'Transport Management', icon: Truck, color: 'bg-gradient-to-br from-orange-500 via-red-500 to-rose-700', roles: ['admin', 'branch'], featureId: 'fleet' }

      ]
    },
    {
      label: isPunjabi ? 'ਮਨੁੱਖੀ ਵਸੀਲੇ' : 'HUMAN RESOURCES',
      items: [
        { href: '/dashboard/hr-command-centre', label: isPunjabi ? 'ਐਚ.ਆਰ. ਕਮਾਂਡ ਸੈਂਟਰ' : 'HR Command Centre', icon: LayoutDashboard, color: 'bg-gradient-to-br from-violet-500 via-indigo-600 to-blue-800', duty: 'canManageEmployees', featureId: 'salary' },
        { href: '/dashboard/salary', label: isPunjabi ? 'ਤਨਖਾਹ ਪ੍ਰਬੰਧਨ' : 'Salary Management', icon: Wallet, color: 'bg-gradient-to-br from-emerald-400 via-emerald-600 to-teal-800', notificationCount: pendingSalariesCount, duty: 'canManageSalary', featureId: 'salary' },
        { href: '/dashboard/attendance', label: isPunjabi ? 'ਹਾਜ਼ਰੀ ਡੈਸਕ' : 'Attendance Desk', icon: Fingerprint, color: 'bg-gradient-to-br from-cyan-400 via-teal-600 to-emerald-800', notificationCount: pendingLeavesCount, duty: 'canManageAttendance', featureId: 'salary' },
        { href: '/dashboard/user-management', label: isPunjabi ? 'ਯੂਜ਼ਰ ਪ੍ਰਬੰਧ' : 'Users & Access', icon: ShieldCheck, color: 'bg-gradient-to-br from-indigo-500 via-blue-600 to-slate-800', roles: ['admin', 'branch'], featureId: 'user_permissions' },
        {
          href: '/dashboard/staff-documents',
          label: isPunjabi ? 'ਸਟਾਫ਼ ਪ੍ਰਬੰਧਨ' : 'Staff Management',
          icon: GraduationCap,
          color: 'bg-gradient-to-br from-indigo-400 via-purple-600 to-violet-800',
          notificationCount: pendingDocumentsCount,
          duty: 'canRequestStaffProfileUpdates',
          featureId: 'staff_dossiers',
          subItems: [
            { href: '/dashboard/staff-documents?tab=overview', label: isPunjabi ? 'ਐਚ.ਆਰ. ਸੰਖੇਪ' : 'HR Overview', icon: BarChart3 },
            { href: '/dashboard/staff-documents?tab=directory', label: isPunjabi ? 'ਸਟਾਫ਼ ਡਾਇਰੈਕਟਰੀ' : 'Staff Directory', icon: Users },
            { href: '/dashboard/staff-documents?tab=non-teaching-duties', label: isPunjabi ? 'ਗੈਰ-ਅਧਿਆਪਨ ਡਿਊਟੀਆਂ' : 'Non-Teaching Duties', icon: Briefcase },
            { href: '/dashboard/staff-documents?tab=tasks', label: isPunjabi ? 'ਕੰਮ ਅਤੇ ਜ਼ਿੰਮੇਵਾਰੀਆਂ' : 'Duty & Task Allocation', icon: Target },
            { href: '/dashboard/staff-documents?tab=service-book', label: isPunjabi ? 'ਸਰਵਿਸ ਬੁੱਕ' : 'Employee Service Book', icon: BookOpen },
            { href: '/dashboard/staff-documents?tab=verification', label: isPunjabi ? 'ਦਸਤਾਵੇਜ਼ ਤਸਦੀਕ' : 'Verification Desk', icon: ShieldCheck },
            { href: '/dashboard/staff-documents?tab=beneficiaries', label: isPunjabi ? 'ਸਟਾਫ਼ ਲਾਭਪਾਤਰੀ' : 'Staff Beneficiaries', icon: UserCheck },
            { href: '/dashboard/staff-documents?tab=reports', label: isPunjabi ? 'ਵਰਕਫੋਰਸ ਰਿਪੋਰਟਾਂ' : 'Workforce Reports', icon: FileText },
          ],
        },
      ]
    },
    {
      label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਪ੍ਰਬੰਧਨ' : 'ACADEMIC MANAGEMENT',
      items: [
        {
          href: '/dashboard/academics',
          label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਪ੍ਰਬੰਧਨ' : 'Academic Management',
          icon: GraduationCap,
          color: 'bg-gradient-to-br from-fuchsia-500 via-purple-600 to-pink-700',
          roles: ['branch'],
          duty: 'canManageTimetable',
          featureId: 'timetable',
          subItems: [
            { href: '/dashboard/academics?tab=overview', label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਸੰਖੇਪ' : 'Academic Overview', icon: BarChart3, color: 'from-indigo-400 to-indigo-600' },
            { href: '/dashboard/academics?tab=students', label: isPunjabi ? 'ਵਿਦਿਆਰਥੀ ਅਤੇ ਦਾਖ਼ਲਾ' : 'Students & Admissions', icon: Users, color: 'from-emerald-400 to-emerald-600' },
            { href: '/dashboard/academics?tab=promotions_credentials', label: isPunjabi ? 'ਤਰੱਕੀ ਅਤੇ ਸਰਟੀਫਿਕੇਟ' : 'Promotions & Certificates', icon: Award, color: 'from-violet-400 to-violet-600' },
            { href: '/dashboard/academics?tab=classes', label: isPunjabi ? 'ਜਮਾਤਾਂ ਅਤੇ ਸੈਕਸ਼ਨ' : 'Classes & Sections', icon: Layers, color: 'from-blue-400 to-blue-600' },
            { href: '/dashboard/academics?tab=mapping', label: isPunjabi ? 'ਅਧਿਆਪਕ-ਵਿਸ਼ਾ ਮੈਪਿੰਗ' : 'Teacher–Subject Mapping', icon: BookOpen, color: 'from-fuchsia-400 to-fuchsia-600' },
            { href: '/dashboard/academics?tab=workload', label: isPunjabi ? 'ਅਧਿਆਪਨ ਕੰਮ ਦਾ ਬੋਝ' : 'Teaching Workload', icon: Target, color: 'from-orange-400 to-orange-600' },
            { href: '/dashboard/academics?tab=timetable-editor', label: isPunjabi ? 'ਟਾਈਮ ਟੇਬਲ ਅਤੇ ਪੀਰੀਅਡ' : 'Timetable & Period Allocation', icon: CalendarDays, color: 'from-amber-400 to-amber-600' },
            { href: '/dashboard/academics?tab=substitution', label: isPunjabi ? 'ਅਧਿਆਪਕ ਬਦਲੀ ਤੇ ਰਾਹਤ' : 'Substitution & Relief', icon: Sparkles, color: 'from-cyan-400 to-cyan-600' },
            { href: '/dashboard/timetable?tab=diary', label: isPunjabi ? 'ਡਿਜੀਟਲ ਡਾਇਰੀ' : 'Digital Diary & Homework', icon: BookOpen, color: 'from-rose-400 to-rose-600' },
            { href: '/dashboard/udise-preparation', label: isPunjabi ? 'ਯੂਡਾਈਸ+ ਡਾਟਾ ਤਿਆਰੀ' : 'UDISE+ Data Preparation', icon: FileSpreadsheet, color: 'from-teal-400 to-teal-600' },
            { href: '/dashboard/id-cards', label: isPunjabi ? 'ਆਈ.ਡੀ ਕਾਰਡ, ਬੱਸ ਪਾਸ ਤੇ ਸਰਟੀਫਿਕੇਟ' : 'ID Cards, Bus Pass & Certificates', icon: Contact, duty: 'canIssueIdCards', featureId: 'id_cards', color: 'from-pink-400 to-pink-600' },
            { href: '/dashboard/academics?tab=reports', label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਰਿਪੋਰਟਾਂ' : 'Academic Reports', icon: FileText, color: 'from-slate-400 to-slate-600' },
            { href: '/dashboard/academics?tab=teacher-availability', label: isPunjabi ? 'ਅਧਿਆਪਕ ਉਪਲਬਧਤਾ' : 'Teacher Availability', icon: Clock, color: 'from-rose-400 to-rose-600' },
            { href: '/dashboard/academics?tab=workload-reports', label: isPunjabi ? 'ਵਰਕਲੋਡ ਰਿਪੋਰਟ' : 'Workload Reports', icon: Target, color: 'from-orange-400 to-orange-600' },
            { href: '/dashboard/academics?tab=enrichment', label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਪ੍ਰੋਗਰਾਮ' : 'Academic Enrichment', icon: Award, color: 'from-rose-400 to-rose-600' },
            { href: '/dashboard/academics?tab=services', label: isPunjabi ? 'ਕੈਂਪਸ ਅਤੇ ਵਿਦਿਆਰਥੀ ਸੇਵਾਵਾਂ' : 'Campus & Student Services', icon: Building2, color: 'from-orange-400 to-orange-600' },
            { href: '/dashboard/academics?tab=services&service=laboratory', label: isPunjabi ? 'ਪ੍ਰਯੋਗਸ਼ਾਲਾ ਪ੍ਰਬੰਧ' : 'Laboratory', icon: Layers, color: 'from-indigo-400 to-indigo-600' },
            { href: '/dashboard/academics?tab=services&service=sports', label: isPunjabi ? 'ਖੇਡਾਂ ਤੇ ਫਿਕਸਚਰ' : 'Sports & PE', icon: Layers, color: 'from-orange-400 to-orange-600' },
            { href: '/dashboard/academics?tab=services&service=career', label: isPunjabi ? 'ਕੈਰੀਅਰ ਮਾਰਗਦਰਸ਼ਨ' : 'Career Guidance', icon: Layers, color: 'from-emerald-400 to-emerald-600' },
            { href: '/dashboard/academics?tab=services&service=scholarships', label: isPunjabi ? 'ਵਜ਼ੀਫ਼ੇ' : 'Scholarships', icon: Layers, color: 'from-amber-400 to-amber-600' },
            { href: '/dashboard/academics?tab=services&service=discipline', label: isPunjabi ? 'ਵਿਦਿਆਰਥੀ ਅਨੁਸ਼ਾਸਨ' : 'Student Discipline', icon: Layers, color: 'from-rose-400 to-rose-600' },
            { href: '/dashboard/academics?tab=services&service=lost_found', label: isPunjabi ? 'ਗੁਆਚਿਆ ਅਤੇ ਲੱਭਿਆ' : 'Lost & Found', icon: Layers, color: 'from-slate-400 to-slate-600' },
            { href: '/dashboard/academics?tab=services&service=events', label: isPunjabi ? 'ਸਕੂਲ ਸਮਾਗਮ' : 'School Events', icon: CalendarDays, color: 'from-fuchsia-400 to-fuchsia-600' },
            { href: '/dashboard/academics?tab=services&service=canteen', label: isPunjabi ? 'ਕੰਟੀਨ ਤੇ ਪੋਸ਼ਣ' : 'Canteen', icon: Layers, color: 'from-teal-400 to-teal-600' },
            { href: '/dashboard/academics?tab=services&service=volunteering', label: isPunjabi ? 'ਸਮਾਜ ਸੇਵਾ' : 'Community Service', icon: Layers, color: 'from-sky-400 to-sky-600' },
            { href: '/dashboard/academics?tab=alumni', label: isPunjabi ? 'ਸਾਬਕਾ ਵਿਦਿਆਰਥੀ ਡੈਸਕ' : 'Alumni Desk', icon: Contact, color: 'from-cyan-400 to-cyan-600' },
          ]
        },
        {
          href: '/dashboard/examinations',
          label: isPunjabi ? 'ਪ੍ਰੀਖਿਆ ਕੇਂਦਰ' : 'Examination Centre',
          icon: ClipboardCheck,
          color: 'bg-gradient-to-br from-violet-500 via-indigo-600 to-blue-800',
          roles: ['branch', 'staff', 'principal', 'executive', 'assistant_director', 'head_office', 'student'],
          featureId: 'examinations',
          subItems: [
            { href: '/dashboard/examinations?tab=overview', label: isPunjabi ? 'ਡੈਸ਼ਬੋਰਡ' : 'Examination Dashboard', icon: LayoutDashboard },
            { href: '/dashboard/examinations?tab=planning', label: isPunjabi ? 'ਪ੍ਰੀਖਿਆ ਯੋਜਨਾ' : 'Exam Planning', icon: CalendarDays },
            { href: '/dashboard/examinations?tab=marks', label: isPunjabi ? 'ਅੰਕ ਦਰਜ' : 'Marks Entry', icon: ClipboardCheck },
            { href: '/dashboard/examinations?tab=results', label: isPunjabi ? 'ਨਤੀਜਾ ਪ੍ਰਕਿਰਿਆ' : 'Result Processing', icon: FileCheck2 },
            { href: '/dashboard/examinations?tab=cards', label: isPunjabi ? 'ਰਿਪੋਰਟ ਕਾਰਡ' : 'Report Cards', icon: FileText },
            { href: '/dashboard/examinations?tab=analytics', label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਵਿਸ਼ਲੇਸ਼ਣ' : 'Performance Analytics', icon: Target },
            { href: '/dashboard/examinations?tab=duty', label: isPunjabi ? 'ਪ੍ਰੀਖਿਆ ਡਿਊਟੀ ਅਤੇ ਕਮਰੇ' : 'Invigilation & Rooms', icon: Users },
            { href: '/dashboard/examinations?tab=papers', label: isPunjabi ? 'ਪ੍ਰਸ਼ਨ ਪੱਤਰ' : 'Question Papers', icon: BookOpen },
            { href: '/dashboard/examinations?tab=archive', label: isPunjabi ? 'ਆਰਕਾਈਵ ਅਤੇ ਆਡਿਟ' : 'Archive & Audit', icon: ScrollText },
          ],
        },
        {
          href: '/dashboard/academic-planner',
          label: isPunjabi ? 'ਅਕਾਦਮਿਕ ਲਰਨਿੰਗ ਹੱਬ' : 'Academic Learning Hub',
          icon: Target,
          color: 'bg-gradient-to-br from-blue-500 via-indigo-600 to-cyan-800',
          roles: ['branch'],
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
            { href: '/dashboard/academic-planner?tab=zoom', label: isPunjabi ? 'ਲਾਈਵ ਕਲਾਸਾਂ (ਮੀਟ / ਜ਼ੂਮ)' : 'Live Classes (Meet / Zoom)', icon: Video },
          ]
        },
        {
          href: '/dashboard/student-ranking',
          label: isPunjabi ? 'ਵਿਦਿਆਰਥੀ ਦਰਜਾਬੰਦੀ ਅਤੇ ਅਵਾਰਡ' : 'Student Ranking & Awards',
          icon: Award,
          color: 'bg-gradient-to-br from-yellow-400 via-amber-500 to-yellow-700',
          roles: ['branch'],
          featureId: 'student_ranking',
          subItems: [
            { href: '/dashboard/student-ranking?tab=rankings', label: isPunjabi ? 'ਜਮਾਤ-ਵਾਰ ਰੈਂਕਿੰਗ' : 'Class Rankings', icon: Award },
            { href: '/dashboard/student-ranking?tab=sotm', label: isPunjabi ? 'ਮਹੀਨੇ ਦਾ ਵਿਦਿਆਰਥੀ' : 'Student of the Month', icon: Sparkles },
            { href: '/dashboard/student-ranking?tab=evaluations', label: isPunjabi ? 'ਮਾਸਿਕ ਮੁਲਾਂਕਣ' : 'Monthly Evaluations', icon: ClipboardList },
            { href: '/dashboard/student-ranking?tab=adaptive', label: isPunjabi ? 'ਅਨੁਕੂਲ ਸਿੱਖਿਆ' : 'Adaptive Learning Paths', icon: Target },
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
          href: '/dashboard/institutional-operations',
          label: isPunjabi ? 'ਸੰਸਥਾਗਤ ਕਾਰਜ' : 'Institutional Operations',
          icon: Wrench,
          color: 'bg-gradient-to-br from-cyan-500 via-blue-600 to-indigo-800',
          roles: ['admin', 'branch'],
          featureId: 'institutional_operations',
        },
        {
          href: '/dashboard/contracts',
          label: isPunjabi ? 'ਇਕਰਾਰਨਾਮੇ' : 'Contract Register',
          icon: ScrollText,
          color: 'bg-gradient-to-br from-teal-400 via-emerald-600 to-green-800',
          roles: ['admin', 'branch'],
        },
        {
          href: '/dashboard/knowledge',
          label: isPunjabi ? 'ਗਿਆਨ ਕੇਂਦਰ' : 'Knowledge Centre',
          icon: BookOpen,
          color: 'bg-gradient-to-br from-indigo-400 via-blue-600 to-slate-800',
          roles: ['admin', 'branch'],
        },
        {
          href: '/dashboard/communication',
          label: isPunjabi ? 'ਸੰਚਾਰ' : 'Communication',
          icon: Send,
          color: 'bg-gradient-to-br from-sky-400 via-indigo-500 to-purple-700',
          duty: 'canManageDispatch',
          featureId: 'communication',
          subItems: [
            { href: '/dashboard/communication?tab=messages', label: isPunjabi ? 'SMS ਅਤੇ ਪ੍ਰਸਾਰਣ ਸੁਨੇਹੇ' : 'SMS & WhatsApp Messaging' },
            { href: '/dashboard/communication?tab=permissions_duties', label: isPunjabi ? 'ਪਰਮਿਸ਼ਨ ਆਦੇਸ਼ ਤੇ ਡਿਊਟੀਆਂ' : 'Permissions & Duty Orders' },
            { href: '/dashboard/communication?tab=dispatch', label: isPunjabi ? 'ਡਾਕ ਤੇ ਡਿਸਪੈਚ ਰਜਿਸਟਰ' : 'DAK & Dispatch Register' },
            { href: '/dashboard/communication?tab=surveys', label: isPunjabi ? 'ਗੂਗਲ ਫਾਰਮ' : 'Google Forms' },
            { href: '/dashboard/communication?tab=feedback', label: isPunjabi ? 'ਫੀਡਬੈਕ ਤੇ ਸ਼ਿਕਾਇਤਾਂ' : 'Feedback & Grievances' },
            { href: '/dashboard/communication?tab=email_integration', label: isPunjabi ? 'ਈਮੇਲ ਇੰਟੀਗ੍ਰੇਸ਼ਨ ਕੰਟਰੋਲ ਸੈਂਟਰ' : 'Gmail Integration' },
          ]
        },
        {
          href: '/dashboard/google-integrations',
          label: isPunjabi ? 'ਗੂਗਲ ਇੰਟੀਗ੍ਰੇਸ਼ਨ' : 'Google Integration',
          icon: Globe,
          color: 'bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-800',
          roles: ['admin', 'branch'],
          featureId: 'communication',
        },
        {
          href: '/dashboard/google-drive',
          label: isPunjabi ? 'ਗੂਗਲ ਡਰਾਈਵ ਸਟੋਰੇਜ' : 'Google Drive Storage',
          icon: HardDrive,
          color: 'bg-gradient-to-br from-emerald-400 via-teal-600 to-emerald-800',
          roles: ['admin', 'branch'],
          featureId: 'communication',
        },
      ]
    },
  ];

  // Organize operational slides into clear task-based groups for Admin & Branch.
  // Reuse the original item objects so permissions, links, alerts and submenus remain intact.
  const allOperationalItems = navGroups.flatMap(group => group.items);
  const itemsFor = (paths: string[]) =>
    allOperationalItems.filter(item => paths.includes(item.href));
  const operationalGroups = [
    ...(canAccessApprovals ? [{
      label: isPunjabi ? 'ਸ਼ਾਖਾ ਨਿਗਰਾਨੀ ਅਤੇ ਮਨਜ਼ੂਰੀਆਂ' : 'CENTRAL OVERSIGHT & AUDIT',
      items: [
        {
          href: '/dashboard/auditor',
          label: isPunjabi ? 'ਆਡਿਟ ਡੈਸ਼ਬੋਰਡ' : 'Audit Dashboard',
          icon: LayoutDashboard,
          color: 'bg-gradient-to-br from-indigo-500 via-blue-600 to-slate-800',
          subItems: [
            { href: '/dashboard/auditor?tab=overview', label: isPunjabi ? 'ਮੁੱਖ ਝਲਕ' : 'Overview' },
            { href: '/dashboard/auditor?tab=institutions', label: isPunjabi ? 'ਸੰਸਥਾ ਡਾਇਰੈਕਟਰੀ' : 'Institutions' },
            { href: '/dashboard/auditor?tab=fee_reconciliation', label: isPunjabi ? 'ਫੀਸ ਮਿਲਾਨ' : 'Fee Reconciliation' },
            { href: '/dashboard/auditor?tab=objections', label: isPunjabi ? 'ਆਡਿਟ ਇਤਰਾਜ਼' : 'Audit Objections' },
            { href: '/dashboard/auditor?tab=rules', label: isPunjabi ? 'ਨਿਯਮ ਇੰਜਣ' : 'Rules Engine' },
            { href: '/dashboard/auditor?tab=inspections', label: isPunjabi ? 'ਨਿਰੀਖਣ' : 'Inspections' },
            { href: '/dashboard/auditor?tab=keys', label: isPunjabi ? 'ਆਡਿਟ ਕੁੰਜੀਆਂ' : 'Audit Keys' },
          ],
        },
        { href: '/dashboard/auditor?tab=institutions', label: isPunjabi ? 'ਸੰਸਥਾ ਡਾਇਰੈਕਟਰੀ' : 'Institution Directory', icon: Building2, color: 'bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-800' },
        { href: '/dashboard/auditor?tab=fee_reconciliation', label: isPunjabi ? 'ਫੀਸ ਮਿਲਾਨ ਆਡਿਟ' : 'Fee Reconciliation Audit', icon: FileSpreadsheet, color: 'bg-gradient-to-br from-teal-500 via-emerald-600 to-cyan-800' },
        ...itemsFor(['/dashboard?tab=approvals', '/dashboard/bills-approval', '/dashboard/workflows', '/dashboard?tab=data-access']),
        { href: '/dashboard/auditor?tab=objections', label: isPunjabi ? 'ਆਡਿਟ ਇਤਰਾਜ਼' : 'Audit Objections', icon: ShieldAlert, color: 'bg-gradient-to-br from-rose-500 via-red-600 to-rose-800' },
        { href: '/dashboard/auditor?tab=inspections', label: isPunjabi ? 'ਨਿਰੀਖਣ ਤੇ ਕੈਲੰਡਰ' : 'Inspection & Compliance', icon: CalendarDays, color: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-green-800' },
        { href: '/dashboard/auditor?tab=rules', label: isPunjabi ? 'ਆਡਿਟ ਨਿਯਮ ਇੰਜਣ' : 'Audit Rules Engine', icon: SlidersHorizontal, color: 'bg-gradient-to-br from-amber-500 via-orange-600 to-yellow-800' },
        { href: '/dashboard/auditor?tab=keys', label: isPunjabi ? 'ਆਡਿਟ ਕੁੰਜੀਆਂ ਅਤੇ ਪਹੁੰਚ' : 'Audit Access Keys', icon: KeyRound, color: 'bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-900' },
        ...itemsFor(['/dashboard/reports/salary-audit']),
      ],
    }] : []),
    {
      label: isPunjabi ? 'ਵਿੱਤੀ ਪ੍ਰਬੰਧਨ' : 'FINANCE MANAGEMENT',
      items: itemsFor([
        '/dashboard/accounting-integration',
        '/dashboard/accounts',
        '/dashboard/salary',
        '/dashboard/fee-management',
        '/dashboard/advances',
        '/dashboard/budgets',
        '/dashboard/grant',
        '/dashboard/bill-management',
        '/dashboard/inventory',
        '/dashboard/fleet',
      ]),
    },
    {
      label: isPunjabi ? 'ਮਨੁੱਖੀ ਵਸੀਲੇ ਅਤੇ ਸਟਾਫ਼' : 'HUMAN RESOURCES & STAFF',
      items: itemsFor([
        '/dashboard/attendance', '/dashboard/salary?tab=pending-salary', '/dashboard/reports/salary-audit', '/dashboard/staff-documents',
        '/dashboard/user-management', '/dashboard/leaves', '/dashboard/communication', '/dashboard/surveys', '/dashboard/feedback',
      ]),
    },
    ...(isAdmin ? [] : [{
      label: isPunjabi ? 'ਕੈਂਪਸ ਅਤੇ ਅਕਾਦਮਿਕ ਸੇਵਾਵਾਂ' : 'CAMPUS & ACADEMIC SERVICES',
      items: itemsFor([
        '/dashboard/academics',
        '/dashboard/reception',
        '/dashboard/library',
        '/dashboard/student-management',
        '/dashboard/udise-preparation',
        '/dashboard/student-ranking',
        '/dashboard/id-cards',
        '/dashboard/timetable',
        '/dashboard/academic-planner',
      ]),
    }]),
    {
      label: isPunjabi ? 'ਕਲਾਉਡ ਸਟੋਰੇਜ ਅਤੇ ਪੁਰਾਲੇਖ' : 'CLOUD STORAGE & ARCHIVE',
      items: itemsFor(['/dashboard/google-integrations', '/dashboard/google-drive']),
    },
    {
      label: isPunjabi ? 'ਰਿਪੋਰਟ ਕੇਂਦਰ' : 'REPORT CENTRE',
      items: [
        { href: '/dashboard/reports', label: isPunjabi ? 'ਰਿਪੋਰਟ ਕੇਂਦਰ' : 'Report Centre (ਰਿਪੋਰਟ ਕੇਂਦਰ)', icon: BarChart3, color: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-indigo-800', duty: 'canAccessReports', featureId: 'report' },
        { href: '/dashboard/school-customization', label: isPunjabi ? 'ਰਿਪੋਰਟ ਟੈਂਪਲੇਟਸ' : 'Reports Templates', icon: Palette, color: 'bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-800', roles: ['admin', 'branch'] },
        { href: '/dashboard/reports/benchmark', label: isPunjabi ? 'ਸੰਸਥਾਗਤ ਤੁਲਨਾ' : 'Institutional Benchmarking', icon: BarChart3, color: 'bg-gradient-to-br from-emerald-400 via-teal-600 to-cyan-800' },
      ],
    },
    {
      label: isPunjabi ? 'ਯੂਜ਼ਰ ਮੈਨੂਅਲ ਤੇ ਗਾਈਡ' : 'USER MANUAL & GUIDES',
      items: [
        { href: '/dashboard/user-manual', label: isPunjabi ? 'ਸੰਚਾਲਨ ਯੂਜ਼ਰ ਮੈਨੂਅਲ' : 'User Operations Manual', icon: BookOpen, color: 'bg-gradient-to-br from-amber-400 via-amber-600 to-amber-800' },
        { href: '/dashboard/help', label: isPunjabi ? 'ਸਹਾਇਤਾ ਡੈਸਕ' : 'Help Desk & Support', icon: HelpCircle, color: 'bg-gradient-to-br from-sky-400 via-indigo-600 to-blue-800' },
        { href: '/dashboard/ai-connect', label: isPunjabi ? 'ਏਆਈ ਕਨੈਕਟ ਸੈਂਟਰ' : 'AI Connect Centre', icon: Cpu, color: 'bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-800' },
        { href: '/dashboard/voice', label: isPunjabi ? 'ਆਵਾਜ਼ ਕਮਾਂਡ' : 'Voice Commands', icon: Mic, color: 'bg-gradient-to-br from-indigo-400 via-blue-600 to-cyan-700' },
      ],
    },
  ].filter(group => group.items.length > 0);

  // Preserve the operational permission metadata and badges. A new registry
  // entry without a matching menu definition must never bypass renderItem.
  const menuDefinitions = [
    ...allOperationalItems,
    ...operationalGroups.flatMap(group => group.items),
    { href: '/dashboard', icon: LayoutDashboard },
    { href: '/dashboard/schools-directory', icon: Building2 },
  ];
  const activeAdminSlide = isAdmin ? getAdminSlide(pathname, searchParams?.get('tab')) : undefined;
  const organizedNavGroups = !isAdmin ? operationalGroups : Array.from(
    new Set(ADMIN_SLIDES.map(slide => slide.group)),
    label => ({
      label,
      items: ADMIN_SLIDES.filter(slide => slide.group === label).flatMap(slide => {
        const definition = menuDefinitions.find(item => item.href === slide.href);
        if (!definition) return [];
        return [{
          ...definition,
          color: 'bg-slate-700',
          label: isPunjabi ? slide.titlePa : slide.titleEn,
          subItems: undefined,
          flyoutItems: undefined,
        }];
      }),
    }),
  );

  const renderItem = ({ href, label: initialLabel, icon: Icon, color, notificationCount, roles, duty, featureId, flyoutItems, subItems }: any) => {
    const label = customSlideNames[href] || initialLabel;
    // Central Admins need the finance slides available for cross-branch review
    // even when an older profile snapshot explicitly denied its operational duty.
    const isCentralAdminRole = [currentUserRole, currentUserProfile?.role]
      .some((role) => String(role || '').trim().toLowerCase() === 'admin');
    const isAdminFinanceSlide = isCentralAdminRole && [
      'accounts', 'fee', 'budgets', 'grant', 'advance', 'procurement', 'inventory', 'salary',
    ].includes(String(featureId || ''));
    // Examination Centre is an authorised standalone slide for every operational
    // education portal. Use the resolved portal rather than the legacy raw role
    // because branch profiles may still store branch_manager/branch_head aliases.
    const isExaminationCentre = featureId === 'examinations';
    const canSeeExaminationCentre = isExaminationCentre && [
      'branch', 'staff', 'principal', 'secretary_education',
      'assistant_director', 'head_office',
    ].includes(String(portalId || ''));
    // Branch accounts must not inherit the admin-only Workflows slide through
    // the branch operational access defaults below.
    if (isBranchScoped && href === '/dashboard/workflows') return null;
    if (isBranchScoped && (href === '/dashboard/schools-directory' || href.startsWith('/dashboard/schools-directory'))) return null;
    const isAcademicFeature = ['examinations', 'timetable', 'academic_planner', 'student_ranking'].includes(featureId || '') ||
      href.startsWith('/dashboard/examinations') ||
      href.startsWith('/dashboard/academics') ||
      href.startsWith('/dashboard/academic-planner') ||
      href.startsWith('/dashboard/student-ranking');
    if (isAcademicFeature && (isAdmin || roleType === 'admin' || (portalId as any) === 'auditor' || isCentralAdminRole)) {
      return null;
    }
    // Regular Admin & Auditor must ALWAYS retain access to audit, approval, and governance slides:
    const isApprovalOrAuditSlide = [
      '/dashboard/bills-approval',
      '/dashboard/workflows',
      '/dashboard/reports/salary-audit',
      '/dashboard/auditor',
      '/dashboard?tab=approvals',
      '/dashboard?tab=data-access',
      '/dashboard/user-management',
      '/dashboard/reports',
      '/dashboard/advances',
      '/dashboard/bill-management',
      '/dashboard/salary',
      '/dashboard/leaves',
    ].some(allowed => href.startsWith(allowed));

    // Auditor / Admin retains access to all institutional management, finance, HR, workflow, and report slides
    // without restrictive narrowing.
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
    if (override === false && !(isBranch && featureId === 'user_permissions') && !isAdminFinanceSlide) return null;

    // Check if slide visibility is turned off via Keyboard Command Center switch
    const matchingShortcut = (keyboardShortcuts || []).find((sc: any) => sc.path === href || (href.split('?')[0] && sc.path === href.split('?')[0]));
    // Users & Access must remain visible in the Branch portal even if a shortcut
    // toggle or stale per-user override was configured separately.
    if (
      matchingShortcut &&
      matchingShortcut.disabled &&
      !(featureId === 'user_permissions' && isBranch) &&
      !isAdminFinanceSlide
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

    if (override === true || isAdminFinanceSlide) {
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
      if (roles && !roles.includes(effectiveRole) && !hasAnyDutyAccess && !canSeeExaminationCentre) {
        return null;
      }

      // 4. Operational duty check:
      // If a specific duty is configured, check it, but if the whole feature is authorized by other duties in its category, permit access
      if (duty && !hasSpecificDutyAccess && !isFeaturePermitted && !canSeeExaminationCentre) {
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
        if (!hasAnyDutyAccess && !canSeeExaminationCentre) {
          if (roleType === 'admin' && !checkRolePerm(rolePermissions?.admin)) return null;
          if (roleType === 'branch' && !checkRolePerm(rolePermissions?.branch)) return null;
          // Staff must always be able to open Feedback & Grievance to submit issues; this does not grant access to other modules.
          if (roleType === 'user' && featureId !== 'feedback') return null;
        }
      }
    }

    const currentFullUrl = searchParams?.toString() ? `${pathname}?${searchParams.toString()}` : pathname;
    const isActive = isAdmin ? activeAdminSlide?.href === href : href.includes('?')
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
                <div className="flex flex-col min-w-0 flex-1 py-0.5 group-data-[collapsible=icon]:hidden">
                  <span className="font-bold text-xs md:text-[13px] tracking-wide leading-snug break-words group-data-[collapsible=icon]:hidden">{label}</span>
                </div>
              </SidebarMenuButton>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => toggleExpand(href, e)}
              className="h-8 w-8 shrink-0 ml-1 rounded-lg text-white/50 hover:bg-white/10 hover:text-white self-center group-data-[collapsible=icon]:hidden"
            >
              <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', isExpanded ? 'rotate-180' : '')} />
            </Button>
          </div>

          {isExpanded && (
            <div className="flex flex-col gap-1 pl-11 pr-2 mt-1 animate-in slide-in-from-top-2 fade-in duration-200 group-data-[collapsible=icon]:hidden">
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
        <SidebarMenuButton
            asChild
            isActive={isActive}
            tooltip={label}
            className={cn(
              'relative min-h-[3rem] h-auto py-2 px-3.5 rounded-2xl transition-all duration-300 group',
              isAdmin && 'rounded-lg focus-visible:ring-amber-300',
              isAdmin && isActive && 'border-l-4 border-l-amber-300',
              isActive
                ? 'bg-white/15 text-white shadow-xl scale-[1.02] border border-white/20 font-black'
                : 'hover:bg-white/10 text-white/70 hover:text-white font-medium',
            )}
          >
          <Link href={href} aria-current={isActive ? 'page' : undefined}>
            <Icon3D icon={Icon} colorGradient={color} isActive={isActive} />
            <div className="flex flex-col min-w-0 flex-1 py-0.5">
              <span className="font-bold text-xs md:text-[13px] tracking-wide leading-snug break-words">{label}</span>
            </div>
            {notificationCount && notificationCount > 0 && (
              <span className={cn(
                'h-4 min-w-[16px] px-1 rounded-full text-[8px] font-black flex items-center justify-center shadow-lg shrink-0 ml-1.5',
                'group-data-[collapsible=icon]:hidden',
                isActive ? 'bg-slate-900 text-accent' : 'bg-accent text-accent-foreground',
              )}>{notificationCount}</span>
            )}
            {isActive && <ChevronRight className="h-3.5 w-3.5 text-amber-300 ml-1 shrink-0 group-data-[collapsible=icon]:hidden" />}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar className="hidden md:flex border-r-0">
      <SidebarHeader className="p-6 md:p-8">
        <Link href="/dashboard" className="block group-data-[collapsible=icon]:hidden">
          <Logo theme="dark" className="w-full transform hover:scale-[1.03] transition-transform duration-500 ease-out cursor-pointer" />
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

      <SidebarContent className="no-scrollbar px-3 md:px-4 space-y-3 md:space-y-4 pt-2 md:pt-3">
        {organizedNavGroups.map((group) => {
          const groupKey = group.label;
          const displayLabel = customGroupNames[groupKey] || (isAdmin && isPunjabi && adminGroupNamesPa[groupKey]) || groupKey;
          const order = customSlideOrder[groupKey];
          const sortedItems = [...group.items].sort((a, b) => {
            if (!order || order.length === 0) return 0;
            const idxA = order.indexOf(a.href);
            const idxB = order.indexOf(b.href);
            if (idxA === -1 && idxB === -1) return 0;
            if (idxA === -1) return 1;
            if (idxB === -1) return -1;
            return idxA - idxB;
          });
          const allItemHrefs = sortedItems.map((i) => i.href);
          const isCollapsed = Boolean(collapsedGroups[groupKey]);
          const isReorderActive = reorderModeGroup === groupKey;
          const isEditing = editingGroupKey === groupKey;

          const renderedElements = sortedItems.map((item, idx) => {
            const isEditingSlide = editingSlideHref === item.href;
            const currentItemLabel = customSlideNames[item.href] || item.label;

            if (isEditingSlide) {
              return (
                <div key={item.href} className="flex items-center gap-1.5 p-2 rounded-xl bg-white/10 border border-amber-400/50 my-1">
                  <input
                    type="text"
                    value={editingSlideInput}
                    onChange={(e) => setEditingSlideInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveSlideName(item.href, editingSlideInput);
                      if (e.key === 'Escape') setEditingSlideHref(null);
                    }}
                    autoFocus
                    placeholder="Enter slide name..."
                    className="flex-1 bg-black/50 border border-amber-400/60 rounded px-2 py-1 text-xs text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveSlideName(item.href, editingSlideInput)}
                    className="p-1 hover:bg-emerald-500/20 text-emerald-400 rounded cursor-pointer"
                    title={isPunjabi ? 'ਸੰਭਾਲੋ' : 'Save'}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSlideHref(null)}
                    className="p-1 hover:bg-rose-500/20 text-rose-400 rounded cursor-pointer"
                    title={isPunjabi ? 'ਰੱਦ ਕਰੋ' : 'Cancel'}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            }

            const rendered = renderItem(item);
            if (!rendered) return null;
            if (!isReorderActive) return <React.Fragment key={item.href}>{rendered}</React.Fragment>;
            return (
              <div key={item.href} className="relative group/reorder flex items-center gap-1">
                <div className="flex-1 min-w-0">
                  {rendered}
                </div>
                <div className="flex items-center gap-0.5 shrink-0 pr-1 z-20">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setEditingSlideHref(item.href);
                      setEditingSlideInput(currentItemLabel);
                    }}
                    className="p-1 rounded bg-white/10 hover:bg-amber-400 hover:text-slate-900 text-white/80 cursor-pointer transition-colors"
                    title={isPunjabi ? 'ਸਲਾਈਡ ਦਾ ਨਾਮ ਬਦਲੋ' : 'Rename Slide'}
                  >
                    <Pencil className="h-2.5 w-2.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleMoveSlide(groupKey, item.href, 'up', allItemHrefs);
                    }}
                    className="p-1 rounded bg-white/10 hover:bg-amber-400 hover:text-slate-900 text-white disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    title={isPunjabi ? 'ਉੱਪਰ ਭੇਜੋ' : 'Move Slide Up'}
                  >
                    <ArrowUp className="h-2.5 w-2.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sortedItems.length - 1}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleMoveSlide(groupKey, item.href, 'down', allItemHrefs);
                    }}
                    className="p-1 rounded bg-white/10 hover:bg-amber-400 hover:text-slate-900 text-white disabled:opacity-20 cursor-pointer disabled:cursor-not-allowed transition-colors"
                    title={isPunjabi ? 'ਹੇਠਾਂ ਭੇਜੋ' : 'Move Slide Down'}
                  >
                    <ArrowDown className="h-2.5 w-2.5" />
                  </button>
                </div>
              </div>
            );
          }).filter(Boolean);

          if (renderedElements.length === 0) return null;

          return (
            <SidebarGroup key={groupKey} className="p-0">
              <SidebarGroupLabel 
                className="h-auto select-none text-[10px] md:text-[11px] font-extrabold uppercase text-white/90 hover:text-white tracking-[0.12em] px-3.5 py-2 mb-1 flex items-center justify-between gap-2 group transition-all rounded-xl border border-white/15 bg-white/[0.07] hover:bg-white/[0.12] hover:border-amber-400/40 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 group-data-[collapsible=icon]:hidden"
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5 w-full" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="text"
                      value={editingGroupInput}
                      onChange={(e) => setEditingGroupInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveGroupName(groupKey, editingGroupInput);
                        if (e.key === 'Escape') setEditingGroupKey(null);
                      }}
                      autoFocus
                      className="flex-1 bg-black/40 border border-amber-400/60 rounded px-2 py-0.5 text-xs text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveGroupName(groupKey, editingGroupInput)}
                      className="p-1 hover:bg-emerald-500/20 text-emerald-400 rounded cursor-pointer"
                      title={isPunjabi ? 'ਸੰਭਾਲੋ' : 'Save Name'}
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingGroupKey(null)}
                      className="p-1 hover:bg-rose-500/20 text-rose-400 rounded cursor-pointer"
                      title={isPunjabi ? 'ਰੱਦ ਕਰੋ' : 'Cancel'}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleGroupCollapse(groupKey)}
                      className="text-left uppercase cursor-pointer whitespace-normal break-words flex-1"
                      title={displayLabel}
                    >
                      {displayLabel}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      {/* Rename Group Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingGroupKey(groupKey);
                          setEditingGroupInput(displayLabel);
                        }}
                        className="opacity-40 hover:opacity-100 p-1 rounded hover:bg-white/10 text-white/80 transition-opacity cursor-pointer"
                        title={isPunjabi ? 'ਗਰੁੱਪ ਦਾ ਨਾਮ ਬਦਲੋ' : 'Rename Group'}
                      >
                        <Pencil className="h-2.5 w-2.5" />
                      </button>
                      {/* Slide Reorder Toggle Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReorderModeGroup(isReorderActive ? null : groupKey);
                        }}
                        className={cn(
                          "p-1 rounded transition-all cursor-pointer",
                          isReorderActive ? "bg-amber-400 text-slate-900 font-bold" : "opacity-40 hover:opacity-100 hover:bg-white/10 text-white/80"
                        )}
                        title={isPunjabi ? 'ਸਲਾਈਡ ਕ੍ਰਮ ਬਦਲੋ' : 'Reorder / Move Slides'}
                      >
                        <SlidersHorizontal className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleGroupCollapse(groupKey)}
                        aria-expanded={!isCollapsed}
                        aria-label={displayLabel}
                        className="p-1 cursor-pointer"
                        title={isCollapsed ? 'Expand' : 'Collapse'}
                      >
                        <ChevronDown className={cn(
                          "h-3 w-3 text-white/50 group-hover:text-white/80 transition-transform duration-200",
                          isCollapsed ? "-rotate-90" : "rotate-0"
                        )} />
                      </button>
                    </div>
                  </>
                )}
              </SidebarGroupLabel>
              {!isCollapsed && (
                <SidebarMenu className="gap-1 md:gap-1.5 animate-in fade-in duration-200">
                  {renderedElements}
                </SidebarMenu>
              )}
            </SidebarGroup>
          );
        })}
      </SidebarContent>

      <SidebarFooter className="mt-auto shrink-0 p-4 md:p-6 pb-[calc(env(safe-area-inset-bottom)+1rem)]">
        <div className="flex flex-col gap-3">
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
