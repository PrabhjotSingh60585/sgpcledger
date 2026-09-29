'use client';

import { SidebarTrigger } from '@/components/ui/sidebar';
import { Clock } from './clock';
import { ClientOnly } from '../client-only';
import { useData } from '@/context/data-context';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import Link from 'next/link';
import { 
  Home, 
  Printer, 
  Settings, 
  LogOut, 
  Sun, 
  Moon, 
  Building2, 
  ShieldCheck, 
  Filter, 
  X, 
  Zap, 
  IndianRupee, 
  ExternalLink, 
  Maximize2, 
  Minimize, 
  CloudDownload, 
  Loader2, 
  CheckCircle2, 
  Banknote, 
  Fingerprint, 
  FileText 
} from 'lucide-react';
import { Button } from '../ui/button';
import { useAuth } from '@/firebase';
import * as React from 'react';
import { useTheme } from 'next-themes';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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
import { Badge } from '../ui/badge';
import { NotificationCenter } from './notification-center';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { ClearCacheDialog } from '@/components/system/clear-cache-dialog';
import { NetworkStatusIndicator } from '@/components/network/network-warning-banner';
import { clearActiveOfflineSession } from '@/lib/offline-auth';

export function Header() {
    const { 
      currentUser, 
      currentUserProfile, 
      currentUserRole, 
      safeNonAdminUsers, 
      selectedUserIdForAdmin, 
      setSelectedUserIdForAdmin,
      syncAllCloudDataToOffline 
    } = useData();
    const auth = useAuth();
    const { setTheme } = useTheme();
    const isAdmin = currentUserRole === 'admin';
    const [isClearCacheOpen, setIsClearCacheOpen] = React.useState(false);
    const [isFullscreen, setIsFullscreen] = React.useState(false);
    const [isSyncing, setIsSyncing] = React.useState(false);

    // Full-screen state must reflect BOTH activation paths:
    //  1. Browser/DOM fullscreen (web deployment + header toggle) -> fullscreenchange
    //  2. Native OS fullscreen (Electron F11 / menu / auto-launch) -> sgpc-fullscreen-change
    //     (the desktop engine tags <html data-sgpc-fullscreen="1"> because DOM fullscreen
    //      is not used when Electron itself puts the window into full screen)
    React.useEffect(() => {
        const checkFs = () => {
            const nativeFs = document.documentElement.dataset.sgpcFullscreen === '1';
            setIsFullscreen(!!document.fullscreenElement || nativeFs);
        };
        document.addEventListener('fullscreenchange', checkFs);
        document.addEventListener('webkitfullscreenchange', checkFs);
        document.addEventListener('sgpc-fullscreen-change', checkFs);
        checkFs();
        return () => {
            document.removeEventListener('fullscreenchange', checkFs);
            document.removeEventListener('webkitfullscreenchange', checkFs);
            document.removeEventListener('sgpc-fullscreen-change', checkFs);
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

    const handleSyncOffline = async () => {
        if (isSyncing || !syncAllCloudDataToOffline) return;
        setIsSyncing(true);
        try {
            await syncAllCloudDataToOffline();
        } catch (_) {
        } finally {
            setTimeout(() => setIsSyncing(false), 800);
        }
    };

    const handleLogout = () => {
        clearActiveOfflineSession();
        auth?.signOut();
    };

    const handleUserSelect = (value: string) => {
        setSelectedUserIdForAdmin(value === 'all-users' ? null : value);
    };
    
    if (!currentUser) {
        return (
            <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-background/60 px-6 backdrop-blur-xl no-print">
                <SidebarTrigger className="hover:bg-muted rounded-full" />
            </header>
        );
    }

    return (
        <header className="sticky top-0 z-30 flex h-16 md:h-20 items-center gap-3 md:gap-5 border-b bg-background/90 px-4 md:px-8 backdrop-blur-xl no-print transition-all duration-300 shadow-sm">
            {/* Left: Sidebar Toggle + Institution identity */}
            <SidebarTrigger className="hover:bg-primary/5 rounded-xl md:rounded-2xl p-2 h-10 w-10 md:h-11 md:w-11 transition-all active:scale-95 border border-transparent hover:border-primary/10" />
            
            <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2 md:gap-3">
                    <h2 className="font-black text-sm md:text-base tracking-tight truncate max-w-[120px] xs:max-w-[180px] md:max-w-md uppercase text-slate-900 dark:text-slate-100">
                        {currentUserProfile?.displayName || 'SGPC Staff'}
                    </h2>
                    <Badge variant="secondary" className="text-[8px] md:text-[10px] uppercase font-black tracking-widest px-1.5 md:px-2 h-4 md:h-5 bg-primary text-white border-none shadow-md">
                        {currentUserProfile?.role || 'Staff'}
                    </Badge>
                </div>
                <div className="flex items-center gap-1 md:gap-2 text-[8px] md:text-[10px] text-muted-foreground uppercase font-black tracking-[0.05em] md:tracking-[0.1em] mt-0.5 opacity-70">
                    <Building2 className="h-2.5 w-2.5 md:h-3 md:w-3 text-primary" />
                    <span className="truncate">{currentUserProfile?.subheader || 'Shiromani Gurdwara Parbandhak Committee'}</span>
                </div>
            </div>

            <div className="flex-1" />

            {/* Right: Redesigned Action Suite & Upper Corner Controls */}
            <div className="flex items-center gap-2 sm:gap-3 md:gap-4">
                {/* 1. BACK TO MAIN HOME PAGE BUTTON */}
                <Link href="/dashboard">
                    <Button
                        variant="outline"
                        className="h-10 px-3.5 rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/40 text-amber-800 dark:text-amber-300 font-black text-xs flex items-center gap-2 shadow-sm transition-all active:scale-95"
                        title="Return to Main Home / Executive Dashboard"
                    >
                        <Home className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        <span className="hidden sm:inline uppercase tracking-wider">Main Home</span>
                    </Button>
                </Link>

                {/* 2. UNIVERSAL REPORT / DOCUMENT PRINT BUTTON */}
                <Button
                    variant="outline"
                    onClick={handlePrint}
                    className="h-10 px-3.5 rounded-2xl bg-sky-500/10 hover:bg-sky-500/20 border-sky-500/40 text-sky-800 dark:text-sky-300 font-black text-xs flex items-center gap-2 shadow-sm transition-all active:scale-95"
                    title="Print Active Report or Document (Ctrl+P)"
                >
                    <Printer className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                    <span className="hidden md:inline uppercase tracking-wider">Print Report</span>
                </Button>

                {/* 3. NETWORK STATUS & LOCAL STANDALONE CACHE SYNC */}
                <NetworkStatusIndicator />

                <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSyncOffline}
                    disabled={isSyncing}
                    className="h-10 px-3 rounded-2xl border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-black text-[11px] flex items-center gap-1.5 shadow-sm transition-all"
                    title="Synchronize & cache data packages locally inside application"
                >
                    {isSyncing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                    ) : (
                        <CloudDownload className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    <span className="hidden lg:inline">{isSyncing ? 'Syncing...' : 'Local Cache'}</span>
                </Button>

                {/* 4. ADMIN BRANCH FILTER (Compact & Sleek) */}
                {isAdmin && (
                    <div className="hidden xl:flex items-center gap-1.5 bg-card px-2 py-1 rounded-2xl border border-primary/20 shadow-inner">
                        <Filter className="h-3.5 w-3.5 text-primary ml-1" />
                        <Select onValueChange={handleUserSelect} value={selectedUserIdForAdmin || 'all-users'}>
                            <SelectTrigger className="w-[150px] h-8 border-none bg-transparent font-bold text-[10px] uppercase tracking-tighter text-foreground p-1">
                                <SelectValue placeholder="All Branches" />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl shadow-2xl">
                                <SelectItem value="all-users" className="font-bold text-primary">Global Hub (All)</SelectItem>
                                {safeNonAdminUsers.map(user => (
                                    <SelectItem key={user.uid} value={user.uid}>
                                        {user.displayName || user.email}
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

                {/* 5. ACCOUNTS & FINANCIAL SUITE DROPDOWN */}
                <ClientOnly>
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button
                                variant="outline"
                                className="h-10 px-3 rounded-2xl bg-[#002833] hover:bg-[#00323d] border-teal-700/50 text-white flex items-center gap-2 shadow-sm transition-all"
                                title="Accounts Management & Financial Suite"
                            >
                                <div className="h-6 w-6 rounded-full bg-[#f26522] text-white flex items-center justify-center shadow-md">
                                    <IndianRupee className="h-3.5 w-3.5" />
                                </div>
                                <span className="hidden sm:inline font-black text-[11px] uppercase tracking-wider text-white">
                                    Accounts
                                </span>
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent
                            align="end"
                            sideOffset={8}
                            className="z-50 w-72 p-2 rounded-2xl bg-[#002b36] border border-teal-700/60 shadow-2xl backdrop-blur-2xl text-white"
                        >
                            <div className="px-3 py-2 border-b border-white/10 mb-1">
                                <span className="text-[10px] font-black uppercase tracking-wider text-[#f26522] block">
                                    INSTITUTIONAL ACCOUNTS
                                </span>
                                <span className="text-xs font-bold text-white">Financial & Ledger Gateway</span>
                            </div>
                            <div className="flex flex-col gap-0.5">
                                {[
                                    { href: '/dashboard/accounts', label: 'Accounts Management Hub' },
                                    { href: '/dashboard/accounts/excel-ledger', label: '📊 In-App Excel Studio' },
                                    { href: '/dashboard/accounts/income-expenditure', label: '📈 Income & Expenditure' },
                                    { href: '/dashboard/accounts/chart-of-accounts', label: 'Chart of Accounts' },
                                    { href: '/dashboard/accounts/day-book', label: 'Day Book (Cash/Bank)' },
                                    { href: '/dashboard/accounts/journal-vouchers', label: 'Journal Vouchers' },
                                    { href: '/dashboard/accounts/reports', label: 'Financial Reports' },
                                    { href: '/dashboard/accounts/tally-integration', label: 'Tally Integration' },
                                ].map(sub => (
                                    <Link
                                        key={sub.href}
                                        href={sub.href}
                                        className="flex items-center justify-between px-3.5 py-2 text-xs font-semibold text-white/90 hover:text-white hover:bg-white/10 rounded-xl transition-all group/sub"
                                    >
                                        <span>{sub.label}</span>
                                        <ExternalLink className="h-3.5 w-3.5 text-[#f26522] group-hover/sub:scale-110 transition-transform shrink-0 ml-3" />
                                    </Link>
                                ))}
                            </div>
                        </PopoverContent>
                    </Popover>
                </ClientOnly>

                {/* 6. FULLSCREEN TOGGLE */}
                <Button
                    variant="outline"
                    size="icon"
                    onClick={toggleFullScreen}
                    className="h-10 w-10 rounded-2xl border border-primary/20 bg-card hover:bg-primary/10 transition-all text-slate-700 dark:text-slate-200"
                    title={isFullscreen ? 'Exit Full Screen (Esc / F11)' : 'Enter Full Screen (F11)'}
                >
                    {isFullscreen ? <Minimize className="h-4 w-4 text-primary" /> : <Maximize2 className="h-4 w-4" />}
                </Button>

                {/* 7. NOTIFICATION CENTER */}
                <NotificationCenter />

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
                        <div className="px-1 py-1">
                            <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground px-3 py-1">Quick Navigation</p>
                            
                            <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                <Link href="/dashboard" className="flex items-center w-full">
                                    <Home className="mr-3 h-4 w-4 text-amber-500" />
                                    <span className="font-black uppercase text-[10px] tracking-wider">Main Home Dashboard</span>
                                </Link>
                            </DropdownMenuItem>

                            <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                <Link href="/dashboard/salary" className="flex items-center w-full">
                                    <Banknote className="mr-3 h-4 w-4 text-emerald-500" />
                                    <span className="font-black uppercase text-[10px] tracking-wider">Staff & Salary Matrix</span>
                                </Link>
                            </DropdownMenuItem>

                            <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                <Link href="/biometric" className="flex items-center w-full">
                                    <Fingerprint className="mr-3 h-4 w-4 text-indigo-500" />
                                    <span className="font-black uppercase text-[10px] tracking-wider">Biometric Punch Terminal</span>
                                </Link>
                            </DropdownMenuItem>

                            <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                <Link href="/dashboard/reports" className="flex items-center w-full">
                                    <FileText className="mr-3 h-4 w-4 text-sky-500" />
                                    <span className="font-black uppercase text-[10px] tracking-wider">Audit Reports Hub</span>
                                </Link>
                            </DropdownMenuItem>

                            <DropdownMenuItem asChild className="cursor-pointer rounded-xl h-10 px-3">
                                <Link href="/dashboard/settings" className="flex items-center w-full">
                                    <Settings className="mr-3 h-4 w-4 text-slate-500" />
                                    <span className="font-black uppercase text-[10px] tracking-wider">System Configuration</span>
                                </Link>
                            </DropdownMenuItem>
                        </div>

                        <DropdownMenuSeparator className="my-1.5" />

                        {/* System Utilities */}
                        <DropdownMenuItem
                            onSelect={(e) => {
                                e.preventDefault();
                                setIsClearCacheOpen(true);
                            }}
                            className="cursor-pointer focus:bg-amber-500 focus:text-slate-950 rounded-xl h-10 px-3 text-amber-700 dark:text-amber-400 font-black"
                        >
                            <Zap className="mr-3 h-4 w-4 text-amber-500 fill-current" />
                            <span className="font-black uppercase text-[10px] tracking-wider">Clear Cache & Boost Speed</span>
                        </DropdownMenuItem>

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

            <ClearCacheDialog open={isClearCacheOpen} onOpenChange={setIsClearCacheOpen} />
        </header>
    );
}
