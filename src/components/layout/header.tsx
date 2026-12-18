'use client';

import Link from 'next/link';
import { resolvePortalId } from '@/lib/portal-registry';
import { getAdminSlide } from '@/lib/admin-slides';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { ClientOnly } from '../client-only';
import { useData } from '@/context/data-context';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { 
  Settings, 
  LogOut, 
  Sun, 
  Moon, 
  Building2, 
  ShieldCheck, 
  Filter, 
  X, 
  Zap, 
  Maximize2, 
  Minimize, 
  Wallet, 
  Fingerprint, 
  FileText,
  Home,
  Expand,
  Shrink,
  Sliders,
  Terminal,
  Cpu,
  Languages,
  RefreshCw,
  CalendarDays,
  MessageSquare,
  HelpCircle,
  FileDown,
  BookOpen,
  StickyNote,
  Search,
} from 'lucide-react';
import { hasPermission } from '@/lib/permission-presets';
import { Button } from '../ui/button';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/firebase';
import * as React from 'react';
import { useTheme } from 'next-themes';
import { useLanguage } from '@/context/language-context';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { clearGlobalQueryCache } from '@/firebase/firestore/use-collection';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { normalizePortalRole } from '@/lib/portal-access';
import { Badge } from '../ui/badge';
import { NotificationCenter } from './notification-center';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { NetworkStatusIndicator } from '@/components/network/network-warning-banner';
import { clearActiveOfflineSession } from '@/lib/offline-auth';
import { useImmersiveMode } from '@/context/immersive-mode-context';
import { cn } from '@/lib/utils';
import { useStickyDeskHidden } from '@/lib/sticky-desk';

export function Header() {
    const { 
      currentUser, 
      currentUserProfile, 
      currentUserRole, 
      safeNonAdminUsers, 
      selectedUserIdForAdmin, 
      setSelectedUserIdForAdmin,
      isSuperAdmin,
      isExecutive: isExecutiveScope,
      isHeadOffice: isHeadOfficeScope,
      branches,
    } = useData();
    const { language, setLanguage, toggleLanguage, isPunjabi, t } = useLanguage();
    const auth = useAuth();
    const { setTheme } = useTheme();
    const { toast } = useToast();
    const isAdmin = currentUserRole === 'admin';
    const isAuditorPortal = resolvePortalId(currentUserRole, currentUserProfile?.role) === 'auditor';
    const salarySlide = isAuditorPortal ? getAdminSlide('/dashboard/salary') : undefined;
    const salaryLabel = salarySlide ? (isPunjabi ? salarySlide.titlePa : salarySlide.titleEn)
        : currentUserRole === 'branch' ? (isPunjabi ? 'ਤਨਖਾਹ ਡੈਸਕ' : 'Salary Desk') : 'Staff & Salary Matrix';
    const isExecutive = currentUserRole === 'executive';
    // Central oversight desks that may scope the institution to a single branch.
    // iadesgpc@gmail.com is the canonical Central Admin (Operational ERP Auditor)
    // and must get exactly the same global hub filter as the Secretary Education desk.
    const cleanUserEmail = (currentUserProfile?.email || '').toLowerCase().trim();
    const isCanonicalCentralAdmin = cleanUserEmail === 'iadesgpc@gmail.com';
    const canFilterBranches =
        isSuperAdmin ||
        isCanonicalCentralAdmin ||
        isAdmin ||
        isExecutive ||
        isExecutiveScope ||
        isHeadOfficeScope ||
        String(currentUserRole || '').toLowerCase().includes('admin');

    // Hub filter options: every branch record, then any branch account that is not
    // already represented. Keyed by the genuine UID/branchId so the
    // selection actually scopes and filters all subcollections for oversight roles.
    const branchFilterOptions = React.useMemo(() => {
        if (!isAuditorPortal) {
            const emailToUid = new Map<string, string>();
            (safeNonAdminUsers || []).forEach(account => {
                const uid = String(account.uid || account.id || '').trim();
                const email = String(account.email || '').toLowerCase().trim();
                if (uid && email) emailToUid.set(email, uid);
            });
            emailToUid.set('babaajapalsingh@gmail.com', 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2');

            const merged = new Map<string, string>();
            // Always include canonical Baba Ajapal Singh Khalsa Public School
            merged.set('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2', 'Baba Ajapal Singh Khalsa Public School, Nabha');

            (safeNonAdminUsers || []).forEach(account => {
                const role = String(account.role || '').toLowerCase();
                if (!['branch', 'branch_manager', 'principal'].includes(role)) return;
                const id = String(account.branchId || account.uid || account.id || '').trim();
                if (!id) return;
                if (id !== 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2') {
                    merged.set(id, account.displayName || account.name || account.email || id);
                }
            });
            (branches || []).forEach((branch: any) => {
                const email = String(branch?.contactEmail || '').toLowerCase().trim();
                const resolvedUid = emailToUid.get(email) || String(branch?.branchId || branch?.id || '').trim();
                const id = resolvedUid || email;
                if (!id) return;
                if (id !== 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2') {
                    merged.set(id, branch?.branchName || branch?.name || branch?.contactEmail || id);
                }
            });
            // Preserve the designated branch even when account lists are delayed or
            // the stored profile has an unexpected role or incomplete name.
            merged.set('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2', 'Baba Ajapal Singh Khalsa Public School, Nabha');
            return Array.from(merged.entries())
                .map(([uid, label]) => ({ uid, label }))
                .sort((a, b) => a.label.localeCompare(b.label));
        }

        // Only directory records and branch accounts returned for this session may supply Admin options.
        const emailToBranch = new Map<string, string>();
        const merged = new Map<string, string>();
        (safeNonAdminUsers || []).forEach(account => {
            const role = String(account.role || '').toLowerCase();
            if (!['branch', 'branch_manager', 'principal'].includes(role)) return;
            const id = String(account.branchId || (role === 'branch' ? account.uid || account.id : '') || '').trim();
            if (!id || id.includes('@')) return;
            const email = String(account.email || '').toLowerCase().trim();
            if (email) emailToBranch.set(email, id);
            if (role === 'branch' || !merged.has(id)) merged.set(id, account.displayName || account.name || account.email || id);
        });
        (branches || []).forEach((branch: any) => {
            const email = String(branch?.contactEmail || '').toLowerCase().trim();
            const id = String(branch?.branchId || emailToBranch.get(email) || branch?.id || '').trim();
            if (!id || id.includes('@')) return;
            merged.set(id, branch?.branchName || branch?.name || branch?.contactEmail || id);
        });
        return Array.from(merged.entries())
            .map(([uid, label]) => ({ uid, label }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [branches, safeNonAdminUsers, isAuditorPortal]);
    const [isFullscreen, setIsFullscreen] = React.useState(false);
    const [isRefreshing, setIsRefreshing] = React.useState(false);
    const { isImmersive, toggleImmersive } = useImmersiveMode();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const currentSlide = isAuditorPortal ? getAdminSlide(pathname, searchParams?.get('tab')) : undefined;
    const [stickyDeskHidden, setStickyDeskHidden] = useStickyDeskHidden();

    const handleRefreshSlide = React.useCallback(async () => {
        if (isRefreshing) return;
        setIsRefreshing(true);
        // Clear L1 in-memory cache + L2 localStorage cache for all queries
        clearGlobalQueryCache();
        // Flush relevant localStorage cache keys
        if (typeof window !== 'undefined') {
            try {
                const keysToRemove = Object.keys(localStorage).filter(k => k.startsWith('sgpc_l2_q_'));
                keysToRemove.forEach(k => localStorage.removeItem(k));
            } catch (_) {}
        }
        // Soft router refresh re-fetches server components and re-mounts onSnapshot listeners
        router.refresh();
        setTimeout(() => setIsRefreshing(false), 1200);
    }, [isRefreshing, router]);

    // Keep the button state in sync with browser fullscreen controls and shortcuts.
    React.useEffect(() => {
        const checkFs = () => {
            setIsFullscreen(!!document.fullscreenElement);
        };
        document.addEventListener('fullscreenchange', checkFs);
        document.addEventListener('webkitfullscreenchange', checkFs);
        checkFs();
        return () => {
            document.removeEventListener('fullscreenchange', checkFs);
            document.removeEventListener('webkitfullscreenchange', checkFs);
        };
    }, []);

    const toggleFullScreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
        } else {
            document.exitFullscreen().catch(() => {});
        }
    };

    const handlePrint = () => {
        if (typeof window !== 'undefined') {
            window.print();
        }
    };

    const handleLogout = async () => {
        clearActiveOfflineSession();
        try {
            await auth?.signOut();
        } finally {
            router.replace('/login');
        }
    };

    const handleUserSelect = (value: string) => {
        setSelectedUserIdForAdmin(value === 'all-users' ? null : value);
    };

    const isStudentPortal = pathname === '/dashboard/student' || pathname?.startsWith('/dashboard/student/') || 
        normalizePortalRole(currentUserProfile?.role) === 'student' || 
        String(currentUserRole || '').toLowerCase() === 'student' || 
        Boolean((currentUserProfile as any)?.studentId);
    
    if (!currentUser) {
        return (
            <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-background/60 px-6 backdrop-blur-xl no-print">
                {!isStudentPortal && <SidebarTrigger className="hover:bg-muted rounded-full" />}
            </header>
        );
    }

    return (
        <header className="sticky top-0 z-30 flex h-16 md:h-20 items-center gap-3 md:gap-5 border-b bg-background/90 px-4 md:px-8 backdrop-blur-xl no-print transition-all duration-300 shadow-sm">
            {/* Left: Sidebar Toggle + Institution identity */}
            {!isStudentPortal && (
                <SidebarTrigger className="hover:bg-primary/5 rounded-xl md:rounded-2xl p-2 h-10 w-10 md:h-11 md:w-11 transition-all active:scale-95 border border-transparent hover:border-primary/10" />
            )}
            
            <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2 md:gap-3">
                    <h2 className="font-black text-sm md:text-base tracking-tight truncate max-w-[120px] xs:max-w-[180px] md:max-w-md uppercase text-slate-900 dark:text-slate-100">
                        {currentUserProfile?.displayName || (isStudentPortal ? 'Student / Parent Portal' : 'SGPC Staff')}
                    </h2>
                    <Badge variant="secondary" className="text-[8px] md:text-[10px] uppercase font-black tracking-widest px-1.5 md:px-2 h-4 md:h-5 bg-primary text-white border-none shadow-md">
                        {currentUserProfile?.role || (isStudentPortal ? 'Student' : 'Staff')}
                    </Badge>
                </div>
                <div className="flex items-center gap-1 md:gap-2 text-[8px] md:text-[10px] text-muted-foreground uppercase font-black tracking-[0.05em] md:tracking-[0.1em] mt-0.5 opacity-70">
                    <Building2 className="h-2.5 w-2.5 md:h-3 md:w-3 text-primary" />
                    <span className="truncate">{currentSlide
                        ? (isPunjabi ? currentSlide.titlePa : currentSlide.titleEn)
                        : currentUserProfile?.subheader || 'Shiromani Gurdwara Parbandhak Committee'}</span>
                </div>
            </div>

            <div className="flex-1" />

            {/* Right: Redesigned Action Suite & Upper Corner Controls */}
            <div className="flex items-center gap-1 sm:gap-2 md:gap-3">
                {/* 0. UNIVERSAL SEARCH BAR (matches Desktop Ctrl+K Gateway) */}
                {!isStudentPortal && (
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => window.dispatchEvent(new CustomEvent('sgpc:open-universal-search'))}
                        className="h-10 px-2.5 md:px-3.5 rounded-2xl border border-primary/20 bg-card hover:bg-primary/5 text-slate-600 dark:text-slate-200 gap-2 shadow-sm"
                        title="Universal Search — Go To / Search anything (Ctrl+K)"
                        aria-label="Universal Search"
                    >
                        <Search className="h-4 w-4 text-primary shrink-0" />
                        <span className="hidden lg:inline text-xs font-semibold text-muted-foreground">Search anything...</span>
                        <kbd className="hidden md:inline-flex h-5 items-center rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-bold text-muted-foreground">Ctrl+K</kbd>
                    </Button>
                )}

                {/* 1. LIVE SYNC / NETWORK STATUS INDICATOR */}
                <NetworkStatusIndicator />

                {/* 2. ADMIN / EXECUTIVE BRANCH FILTER (Compact & Sleek) */}
                {canFilterBranches && (
                    <div className="flex items-center gap-1.5 bg-card px-2 py-1 rounded-2xl border border-primary/20 shadow-inner">
                        <Filter className="h-3.5 w-3.5 text-primary ml-1 shrink-0" />
                        <Select onValueChange={handleUserSelect} value={selectedUserIdForAdmin || 'all-users'}>
                            <SelectTrigger className="w-[130px] sm:w-[170px] h-8 border-none bg-transparent font-bold text-[10px] uppercase tracking-tighter text-foreground p-1">
                                <SelectValue placeholder="All Branches" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-2xl max-h-80">
                                <SelectItem value="all-users" className="font-bold text-primary">
                                    {isAuditorPortal ? (isPunjabi ? 'ਸਾਰੀਆਂ ਅਧਿਕਾਰਤ ਸੰਸਥਾਵਾਂ' : 'All Authorized Institutions') : 'Global Hub (All)'}
                                </SelectItem>
                                {branchFilterOptions.map(option => (
                                    <SelectItem key={option.uid} value={option.uid}>
                                        {option.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {selectedUserIdForAdmin && (
                            <Button variant="ghost" size="icon" className="h-6 w-6 rounded-lg text-destructive" onClick={() => setSelectedUserIdForAdmin(null)}>
                                <X className="h-3 w-3" />
                            </Button>
                        )}
                    </div>
                )}

                {/* 5b. LANGUAGE SWITCHER (English / ਪੰਜਾਬੀ) */}
                <Button
                    variant="outline"
                    onClick={toggleLanguage}
                    className="h-10 px-3 rounded-2xl border border-primary/20 bg-card hover:bg-primary/10 transition-all font-black text-xs gap-1.5 shadow-sm text-slate-800 dark:text-slate-100"
                    title={isPunjabi ? 'Switch interface to English' : 'ਪੰਜਾਬੀ ਭਾਸ਼ਾ ਚੁਣੋ (Switch to Gurmukhi Punjabi)'}
                >
                    <Languages className="h-4 w-4 text-primary" />
                    <span className="hidden sm:inline font-bold tracking-tight">
                        {isPunjabi ? 'ਪੰਜਾਬੀ' : 'English'}
                    </span>
                    <Badge variant="secondary" className="text-[9px] px-1 py-0 h-4 uppercase font-mono ml-0.5 bg-primary/10 text-primary border-none">
                        {isPunjabi ? 'PA' : 'EN'}
                    </Badge>
                </Button>

                {(isAdmin || currentUserRole === 'branch' || hasPermission('canAccessSettings', currentUserRole, currentUserProfile?.assignedDuties)) && (
                    <Button
                        variant="outline"
                        size="icon"
                        asChild
                        className="hidden md:inline-flex h-10 w-10 rounded-2xl border border-primary/20 bg-card text-slate-700 hover:bg-primary/10 dark:text-slate-200"
                        title="Settings"
                        aria-label="Settings"
                    >
                        <Link href="/dashboard/settings"><Settings className="h-4 w-4 text-primary" /></Link>
                    </Button>
                )}

                {/* 5c. REFRESH SLIDE — clears cache and re-fetches all data on this slide */}
                <Button
                    variant="outline"
                    size="icon"
                    onClick={handleRefreshSlide}
                    disabled={isRefreshing}
                    className={cn(
                        "hidden sm:inline-flex h-10 w-10 rounded-2xl border transition-all",
                        isRefreshing
                            ? "border-emerald-400/50 bg-emerald-500/10 text-emerald-500"
                            : "border-primary/20 bg-card hover:bg-emerald-500/10 hover:border-emerald-400/40 text-slate-700 dark:text-slate-200"
                    )}
                    title="Refresh Slide — clear cache & re-fetch all data on this page"
                >
                    <RefreshCw className={cn("h-4 w-4", isRefreshing && "animate-spin text-emerald-500")} />
                </Button>

                {/* 6. FULLSCREEN TOGGLE */}
                <Button
                    variant="outline"
                    size="icon"
                    onClick={toggleFullScreen}
                    className="hidden lg:inline-flex h-10 w-10 rounded-2xl border border-primary/20 bg-card hover:bg-primary/10 transition-all text-slate-700 dark:text-slate-200"
                    title={isFullscreen ? 'Exit Full Screen (Esc / F11)' : 'Enter Full Screen (F11)'}
                >
                    {isFullscreen ? <Minimize className="h-4 w-4 text-primary" /> : <Maximize2 className="h-4 w-4" />}
                </Button>

                {/* 6d. STICKY DESK — shown only while the floating paper is hidden */}
                {stickyDeskHidden && !isStudentPortal && (
                    <Button
                        variant="outline"
                        size="icon"
                        onClick={() => {
                            setStickyDeskHidden(false);
                            window.dispatchEvent(new CustomEvent('open-sticky-desk'));
                        }}
                        className="h-10 w-10 rounded-2xl border border-amber-400/50 bg-[linear-gradient(160deg,#FFFBEB_0%,#FEF3C7_55%,#FDE68A_100%)] text-amber-900 shadow-sm transition-all hover:ring-2 hover:ring-amber-400/40"
                        title="Show the sticky desk paper"
                        aria-label="Show the sticky desk paper"
                    >
                        <StickyNote className="h-4 w-4" />
                    </Button>
                )}

                {/* File preview */}
                <Button
                    variant="outline"
                    size="icon"
                    onClick={() => window.dispatchEvent(new CustomEvent('sgpc:open-file-preview'))}
                    className="hidden sm:inline-flex h-10 w-10 rounded-2xl border border-emerald-500/25 bg-card hover:bg-emerald-500/10 hover:border-emerald-500/40 transition-all text-slate-700 dark:text-slate-200"
                    title={isPunjabi ? 'ਫ਼ਾਈਲ ਦੀ ਝਲਕ' : 'File Preview'}
                    aria-label={isPunjabi ? 'ਫ਼ਾਈਲ ਦੀ ਝਲਕ' : 'File Preview'}
                >
                    <FileDown className="h-4 w-4 text-emerald-600" />
                </Button>

                {/* 7. NOTIFICATION CENTER */}
                <NotificationCenter />

                {/* Always-visible logout action in the top bar */}
                <Button
                    variant="outline"
                    onClick={handleLogout}
                    className="hidden md:inline-flex h-10 rounded-2xl border-red-500/25 bg-red-500/5 px-3 text-red-600 hover:bg-red-500/10 hover:border-red-500/40 gap-2"
                    title="Log out of SGPC Ledger"
                    aria-label="Log out"
                >
                    <LogOut className="h-4 w-4" />
                    <span className="hidden sm:inline text-xs font-black uppercase tracking-wide">Logout</span>
                </Button>

                {/* 8. REDESIGNED USER AVATAR & MAIN MENU ON UPPER CORNER */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="relative h-11 w-11 rounded-2xl ring-2 ring-primary/20 hover:ring-primary/40 transition-all p-0 overflow-hidden shadow-lg border border-white dark:border-slate-800">
                            <Avatar className="h-full w-full rounded-none">
                                {currentUserProfile?.photoURL && <AvatarImage src={currentUserProfile.photoURL} alt={currentUser.displayName || 'User'} />}
                                <AvatarFallback className="bg-primary text-white text-xs font-black">{currentUser.displayName?.charAt(0) || 'U'}</AvatarFallback>
                            </Avatar>
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-80 mt-3 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-2.5 bg-background/95 backdrop-blur-xl" align="end" forceMount>
                        {/* Profile Header */}
                        <DropdownMenuLabel className="font-normal p-4 bg-primary/5 rounded-2xl mb-2 border border-primary/10">
                            <div className="flex items-center gap-3">
                                <div className="h-11 w-11 rounded-2xl bg-primary flex items-center justify-center text-white shadow-md shrink-0">
                                    <ShieldCheck className="h-6 w-6" />
                                </div>
                                <div className="flex flex-col min-w-0">
                                    <p className="text-sm font-black leading-none uppercase tracking-tight truncate text-slate-900 dark:text-slate-100">
                                        {currentUserProfile?.displayName || currentUser?.displayName}
                                    </p>
                                    <p className="text-[10px] font-bold leading-tight text-muted-foreground mt-1 truncate opacity-70">
                                        {currentUser?.email}
                                    </p>
                                    <Badge variant="outline" className="w-fit mt-1.5 text-[8px] font-black uppercase px-2 py-0.5 border-primary/30 text-primary">
                                        {currentUserProfile?.role || 'User'}
                                    </Badge>
                                </div>
                            </div>
                        </DropdownMenuLabel>

                        {/* Quick Navigation Links */}
                        {false && <div className="px-1 py-1">
                            <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground px-3 py-1">
                              {isSuperAdmin ? 'Governance Slides' : 'Quick Navigation'}
                            </p>
                            
                            {isSuperAdmin ? (
                              <>
                                <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                    <Link href="/dashboard/super-admin" className="flex items-center w-full">
                                        <ShieldCheck className="mr-3 h-4 w-4 text-amber-500" />
                                        <span className="font-black uppercase text-[10px] tracking-wider">Control Plane Home</span>
                                    </Link>
                                </DropdownMenuItem>

                                <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                    <Link href="/dashboard/super-admin?tab=workflow_management" className="flex items-center w-full">
                                        <Sliders className="mr-3 h-4 w-4 text-emerald-500" />
                                        <span className="font-black uppercase text-[10px] tracking-wider">
                                          {isPunjabi ? 'ਪ੍ਰਵਾਨਗੀ ਅਤੇ ਅਧਿਕਾਰ ਨਿਯਮ' : 'Workflow & Approval Rules'}
                                        </span>
                                    </Link>
                                </DropdownMenuItem>

                                <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                    <Link href="/dashboard/super-admin?tab=branches" className="flex items-center w-full">
                                        <Building2 className="mr-3 h-4 w-4 text-cyan-400" />
                                        <span className="font-black uppercase text-[10px] tracking-wider">
                                          {isPunjabi ? 'ਸ਼ਾਖਾਵਾਂ ਅਤੇ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧ' : 'Gurdwaras & Section Offices'}
                                        </span>
                                    </Link>
                                </DropdownMenuItem>

                                <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                    <Link href="/dashboard/super-admin?tab=activity_trail" className="flex items-center w-full">
                                        <Terminal className="mr-3 h-4 w-4 text-purple-400" />
                                        <span className="font-black uppercase text-[10px] tracking-wider">
                                          {isPunjabi ? 'ਆਡਿਟ ਲੌਗ ਅਤੇ ਕਾਰਵਾਈ ਰਿਕਾਰਡ' : 'Audit Log & Activity Trail'}
                                        </span>
                                    </Link>
                                </DropdownMenuItem>

                                <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                    <Link href="/dashboard/super-admin?tab=auth" className="flex items-center w-full">
                                        <ShieldCheck className="mr-3 h-4 w-4 text-sky-400" />
                                        <span className="font-black uppercase text-[10px] tracking-wider">
                                          {isPunjabi ? 'ਦੋਹਰੀ ਸੁਰੱਖਿਆ ਪ੍ਰਣਾਲੀ (2FA)' : 'Dual Security & 2FA Rules'}
                                        </span>
                                    </Link>
                                </DropdownMenuItem>
                              </>
                            ) : (
                                <>
                                  <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                      <Link href="/dashboard" className="flex items-center w-full">
                                          <Home className="mr-3 h-4 w-4 text-amber-500" />
                                          <span className="font-black uppercase text-[10px] tracking-wider">Main Home Dashboard</span>
                                      </Link>
                                  </DropdownMenuItem>

                                  {(isAdmin || currentUserRole === 'branch' || hasPermission('canManageSalary', currentUserRole, currentUserProfile?.assignedDuties)) && (
                                    <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                        <Link href="/dashboard/salary" className="flex items-center w-full">
                                            <Wallet className="mr-3 h-4 w-4 text-emerald-500" />
                                            <span className="font-black uppercase text-[10px] tracking-wider">
                                                {salaryLabel}
                                            </span>
                                        </Link>
                                    </DropdownMenuItem>
                                  )}

                                  <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                      <Link href="/dashboard/leaves" className="flex items-center w-full">
                                          <CalendarDays className="mr-3 h-4 w-4 text-sky-500" />
                                          <span className="font-black uppercase text-[10px] tracking-wider">
                                            {currentUserRole === 'admin' ? 'Leave Sanctions' : currentUserRole === 'branch' ? 'Leave Desk' : 'Leaves & Balance'}
                                          </span>
                                      </Link>
                                  </DropdownMenuItem>

                                  <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                      <Link href="/dashboard/feedback" className="flex items-center w-full">
                                          <MessageSquare className="mr-3 h-4 w-4 text-rose-500" />
                                          <span className="font-black uppercase text-[10px] tracking-wider">Feedback & Grievance</span>
                                      </Link>
                                  </DropdownMenuItem>

                                  <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                      <Link href="/biometric" className="flex items-center w-full">
                                          <Fingerprint className="mr-3 h-4 w-4 text-indigo-500" />
                                          <span className="font-black uppercase text-[10px] tracking-wider">Biometric Punch Terminal</span>
                                      </Link>
                                  </DropdownMenuItem>

                                  {(isAdmin || currentUserRole === 'branch' || hasPermission('canAccessSalaryReports', currentUserRole, currentUserProfile?.assignedDuties)) && (
                                    <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                        <Link href="/dashboard/reports" className="flex items-center w-full">
                                            <FileText className="mr-3 h-4 w-4 text-sky-500" />
                                            <span className="font-black uppercase text-[10px] tracking-wider">Audit Reports Hub</span>
                                        </Link>
                                    </DropdownMenuItem>
                                  )}

                                  <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                      <Link href="/dashboard/user-manual" className="flex items-center w-full text-primary font-black">
                                          <BookOpen className="mr-3 h-4 w-4 text-amber-500" />
                                          <span className="font-black uppercase text-[10px] tracking-wider">
                                            {isPunjabi ? 'ਸੰਚਾਲਨ ਯੂਜ਼ਰ ਮੈਨੂਅਲ (ਆਨਲਾਈਨ)' : 'Operations User Manual (Online)'}
                                          </span>
                                      </Link>
                                  </DropdownMenuItem>

                                  <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                      <Link href="/dashboard/help" className="flex items-center w-full">
                                          <HelpCircle className="mr-3 h-4 w-4 text-sky-500" />
                                          <span className="font-black uppercase text-[10px] tracking-wider">
                                            {isPunjabi ? 'ਸਹਾਇਤਾ ਡੈਸਕ' : 'Help Desk & Support'}
                                          </span>
                                      </Link>
                                  </DropdownMenuItem>

                                  <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                      <a href="/api/user-manual" download="SGPC_Ledger_Enterprise_User_Manual.pdf" className="flex items-center w-full text-primary font-black">
                                          <FileDown className="mr-3 h-4 w-4 text-amber-500" />
                                          <span className="font-black uppercase text-[10px] tracking-wider">
                                            {isPunjabi ? 'ਯੂਜ਼ਰ ਮੈਨੂਅਲ ਡਾਊਨਲੋਡ ਕਰੋ' : 'Download User Manual (PDF)'}
                                          </span>
                                      </a>
                                  </DropdownMenuItem>
                                </>
                            )}
                        </div>}

                        <DropdownMenuSeparator className="my-1.5" />

                        
                        {/* Mobile quick tools */}
                        <DropdownMenuItem asChild className="md:hidden cursor-pointer rounded-xl h-10 px-3">
                            <Link href="/dashboard/settings" className="flex items-center w-full">
                                <Settings className="mr-3 h-4 w-4 text-primary" />
                                <span className="font-black uppercase text-[10px] tracking-wider">Settings & Preferences</span>
                            </Link>
                        </DropdownMenuItem>

                        <DropdownMenuItem onClick={handleRefreshSlide} className="sm:hidden cursor-pointer rounded-xl h-10 px-3">
                            <RefreshCw className={cn("mr-3 h-4 w-4 text-emerald-500", isRefreshing && "animate-spin")} />
                            <span className="font-black uppercase text-[10px] tracking-wider">Refresh Slide (Re-sync)</span>
                        </DropdownMenuItem>

                        <DropdownMenuItem asChild className="xl:hidden cursor-pointer rounded-xl h-10 px-3">
                            <Link href="/dashboard/help" className="flex items-center w-full">
                                <HelpCircle className="mr-3 h-4 w-4 text-sky-500" />
                                <span className="font-black uppercase text-[10px] tracking-wider">Help Desk & User Manual</span>
                            </Link>
                        </DropdownMenuItem>

                        <DropdownMenuSeparator className="md:hidden my-1.5" />
                        <DropdownMenuSub>
                            <DropdownMenuSubTrigger className="rounded-xl h-10 px-3 focus:bg-primary focus:text-white">
                                <Sun className="mr-3 h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                                <Moon className="mr-3 h-4 w-4 absolute rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                                <span className="font-black uppercase text-[10px] tracking-wider">Interface Skin</span>
                            </DropdownMenuSubTrigger>
                            <DropdownMenuPortal>
                                <DropdownMenuSubContent className="shadow-2xl border rounded-2xl p-2 min-w-[160px]">
                                    <DropdownMenuItem onClick={() => setTheme('light')} className="font-black uppercase text-[9px] tracking-widest h-10 rounded-xl px-4">Standard Light</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setTheme('dark')} className="font-black uppercase text-[9px] tracking-widest h-10 rounded-xl px-4">Dark Audit</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setTheme('system')} className="font-black uppercase text-[9px] tracking-widest h-10 rounded-xl px-4">System Auto</DropdownMenuItem>
                                </DropdownMenuSubContent>
                            </DropdownMenuPortal>
                        </DropdownMenuSub>

                        <DropdownMenuSub>
                            <DropdownMenuSubTrigger className="rounded-xl h-10 px-3 focus:bg-primary focus:text-white">
                                <Languages className="mr-3 h-4 w-4 text-primary" />
                                <span className="font-black uppercase text-[10px] tracking-wider">
                                  {isPunjabi ? 'ਭਾਸ਼ਾ (Language)' : 'Language / ਭਾਸ਼ਾ'}
                                </span>
                            </DropdownMenuSubTrigger>
                            <DropdownMenuPortal>
                                <DropdownMenuSubContent className="shadow-2xl border rounded-2xl p-2 min-w-[170px]">
                                    <DropdownMenuItem onClick={() => setLanguage('en')} className="font-bold text-[10px] h-10 rounded-xl px-4 flex items-center justify-between">
                                        <span>English (Institutional)</span>
                                        {language === 'en' && <span className="text-primary font-black">✓</span>}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setLanguage('pa')} className="font-bold text-[11px] h-10 rounded-xl px-4 flex items-center justify-between">
                                        <span>ਪੰਜਾਬੀ (ਗੁਰਮੁਖੀ)</span>
                                        {language === 'pa' && <span className="text-primary font-black">✓</span>}
                                    </DropdownMenuItem>
                                </DropdownMenuSubContent>
                            </DropdownMenuPortal>
                        </DropdownMenuSub>

                        {/* Institutional Engine Badge */}
                        <div className="p-2.5 bg-gradient-to-br from-slate-900 to-slate-950 rounded-2xl border border-slate-800 text-white my-1 shadow-inner">
                            <div className="flex items-center justify-between">
                                <span className="text-[9px] font-black uppercase tracking-widest text-amber-400">SGPC Ledger ERP</span>
                                <span className="text-[8px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full font-bold">Offline Local Engine</span>
                            </div>
                            <p className="text-[10px] font-bold text-slate-300 mt-1">Supreme Architect: Prabhjot Singh</p>
                        </div>

                        <DropdownMenuSeparator className="my-1.5" />

                        {/* Logout */}
                        <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:bg-destructive focus:text-white cursor-pointer rounded-xl h-10 px-3">
                            <LogOut className="mr-3 h-4 w-4" />
                            <span className="font-black uppercase text-[10px] tracking-widest">Terminate Session</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </header>
    );
}
