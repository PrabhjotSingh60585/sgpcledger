'use client';

import { SidebarTrigger } from '@/components/ui/sidebar';
import { Clock } from './clock';
import { ClientOnly } from '../client-only';
import { useData } from '@/context/data-context';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import Link from 'next/link';
import { Settings, LogOut, Sun, Moon, Building2, ShieldCheck, Filter, X, Zap, IndianRupee, ExternalLink, Maximize2, Minimize, Rocket } from 'lucide-react';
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
    const { currentUser, currentUserProfile, currentUserRole, safeNonAdminUsers, selectedUserIdForAdmin, setSelectedUserIdForAdmin } = useData();
    const auth = useAuth();
    const { setTheme } = useTheme();
    const isAdmin = currentUserRole === 'admin';
    const [isClearCacheOpen, setIsClearCacheOpen] = React.useState(false);
    const [isFullscreen, setIsFullscreen] = React.useState(false);

    React.useEffect(() => {
        const checkFs = () => setIsFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', checkFs);
        return () => document.removeEventListener('fullscreenchange', checkFs);
    }, []);

    const toggleFullScreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(() => {});
        } else {
            document.exitFullscreen().catch(() => {});
        }
    };

    const handleRestartApp = () => {
        if (typeof window !== 'undefined' && ((window as any).process?.type === 'renderer' || navigator.userAgent.includes('Electron'))) {
            window.location.href = 'sgpc-action://restart';
        } else {
            window.location.reload();
        }
    };

    const handleLogout = () => {
        clearActiveOfflineSession();
        auth?.signOut();
    };

    const handleUserSelect = (value: string) => {
        setSelectedUserIdForAdmin(value === 'all-users' ? null : value);
    }
    
    if (!currentUser) {
        return (
            <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-background/60 px-6 backdrop-blur-xl no-print">
                <SidebarTrigger className="hover:bg-muted rounded-full" />
            </header>
        )
    }

    return (
        <header className="sticky top-0 z-30 flex h-16 md:h-20 items-center gap-3 md:gap-6 border-b bg-background/80 px-4 md:px-8 backdrop-blur-xl no-print transition-all duration-300">
            <SidebarTrigger className="hover:bg-primary/5 rounded-xl md:rounded-2xl p-2 h-10 w-10 md:h-11 md:w-11 transition-all active:scale-95 border border-transparent hover:border-primary/10" />
            
            <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-2 md:gap-3">
                    <h2 className="font-black text-sm md:text-base tracking-tight truncate max-w-[120px] xs:max-w-[180px] md:max-w-md uppercase text-slate-900 dark:text-slate-100">
                        {currentUserProfile?.displayName}
                    </h2>
                    <Badge variant="secondary" className="text-[8px] md:text-[10px] uppercase font-black tracking-widest px-1.5 md:px-2 h-4 md:h-5 bg-primary text-white border-none shadow-md">
                        {currentUserProfile?.role}
                    </Badge>
                </div>
                <div className="flex items-center gap-1 md:gap-2 text-[8px] md:text-[10px] text-muted-foreground uppercase font-black tracking-[0.05em] md:tracking-[0.1em] mt-0.5 opacity-60">
                    <Building2 className="h-2.5 w-2.5 md:h-3 md:w-3 text-primary" />
                    <span className="truncate">{currentUserProfile?.subheader || 'Institutional Branch Terminal'}</span>
                </div>
            </div>

            <div className="flex-1" />

            <div className="flex items-center gap-3 sm:gap-4 md:gap-6">
                <NetworkStatusIndicator />

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => syncAllCloudDataToOffline?.()}
                  disabled={isSyncingCloudData}
                  className="h-9 px-3 rounded-2xl border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-bold text-[11px] flex items-center gap-1.5 shadow-sm transition-all"
                  title="Sync and cache all important Firebase data for full offline use"
                >
                  <Rocket className={`h-3.5 w-3.5 ${isSyncingCloudData ? 'animate-spin text-amber-500' : 'text-emerald-600'}`} />
                  <span className="hidden md:inline">{isSyncingCloudData ? 'Syncing Cloud...' : 'Sync Offline'}</span>
                </Button>

                {isAdmin && (
                    <div className="hidden lg:flex items-center gap-2 bg-card p-1 rounded-2xl border shadow-inner">
                        <Select onValueChange={handleUserSelect} value={selectedUserIdForAdmin || 'all-users'}>
                            <SelectTrigger className="w-[180px] h-8 border-none bg-transparent font-bold text-[10px] uppercase tracking-tighter text-foreground">
                                <Filter className="h-3 w-3 mr-2 text-primary" />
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

                 <ClientOnly>
                    <div className="hidden xl:flex items-center gap-3 px-6 py-2 rounded-2xl bg-card shadow-inner border-2 border-dashed border-primary/5">
                        <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
                        <Clock />
                        <span className="text-[10px] font-black text-primary/40 uppercase tracking-widest ml-2">Audit Ready</span>
                    </div>
                </ClientOnly>

                <ClientOnly>
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        className="h-10 px-3 rounded-2xl bg-[#002833] hover:bg-[#00323d] border-teal-700/50 text-white flex items-center gap-2 shadow-sm transition-all"
                        title="34. Accounts Management & Financial Suite"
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
                          34. ACCOUNTS MANAGEMENT
                        </span>
                        <span className="text-xs font-bold text-white">Institutional Financial Suite</span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {[
                          { href: '/dashboard/accounts', label: 'Accounts Management Hub' },
                          { href: '/dashboard/accounts/excel-ledger', label: '📊 In-App Excel Ledger Studio' },
                          { href: '/dashboard/accounts/chart-of-accounts', label: 'Chart of Accounts' },
                          { href: '/dashboard/accounts/day-book', label: 'Day Book' },
                          { href: '/dashboard/accounts/day-book-old', label: 'Day Book (Old Archive)' },
                          { href: '/dashboard/accounts/journal-vouchers', label: 'Journal Vouchers' },
                          { href: '/dashboard/accounts/reports', label: 'Financial Reports' },
                          { href: '/dashboard/accounts/tally-integration', label: 'Tally Integration' },
                        ].map(sub => (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            className="flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-white/90 hover:text-white hover:bg-white/10 rounded-xl transition-all group/sub"
                          >
                            <span>{sub.label}</span>
                            <ExternalLink className="h-3.5 w-3.5 text-[#f26522] group-hover/sub:scale-110 transition-transform shrink-0 ml-3" />
                          </Link>
                        ))}
                      </div>
                    </PopoverContent>
                  </Popover>
                </ClientOnly>

                <Button
                    variant="outline"
                    size="icon"
                    onClick={toggleFullScreen}
                    className="h-10 w-10 rounded-2xl border border-primary/20 bg-card hover:bg-primary/10 transition-all text-slate-700 dark:text-slate-200"
                    title={isFullscreen ? 'Exit Full Screen (Esc / F11)' : 'Enter Full Screen (F11)'}
                >
                    {isFullscreen ? <Minimize className="h-4 w-4 text-primary" /> : <Maximize2 className="h-4 w-4" />}
                </Button>

                <Button
                    variant="outline"
                    onClick={handleRestartApp}
                    className="h-10 px-3 rounded-2xl bg-gradient-to-r from-sky-500/10 to-indigo-600/10 hover:from-sky-500/20 hover:to-indigo-600/20 border-sky-500/30 text-sky-600 dark:text-sky-300 font-bold text-xs flex items-center gap-2 shadow-sm transition-all"
                    title="TradingView-Style Over-The-Air Update: Click to Restart Application"
                >
                    <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_#10b981]" />
                    <Rocket className="h-3.5 w-3.5 text-sky-500" />
                    <span className="hidden sm:inline font-black text-[10px] uppercase tracking-wider">
                        Restart to Apply
                    </span>
                </Button>

                <NotificationCenter />

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-12 w-12 rounded-2xl ring-4 ring-transparent hover:ring-primary/5 transition-all p-0 overflow-hidden shadow-xl border-2 border-white dark:border-slate-800">
                       <Avatar className="h-full w-full rounded-none">
                          {currentUserProfile?.photoURL && <AvatarImage src={currentUserProfile.photoURL} alt={currentUser.displayName || 'User'} />}
                          <AvatarFallback className="bg-primary text-white text-xs font-black">{currentUser.displayName?.charAt(0) || 'U'}</AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-72 mt-4 rounded-3xl shadow-2xl border-none p-2" align="end" forceMount>
                    <DropdownMenuLabel className="font-normal p-6 bg-primary/5 rounded-[1.5rem] mb-2">
                      <div className="flex flex-col space-y-4">
                        <div className="flex items-center gap-4">
                            <div className="h-12 w-12 rounded-2xl bg-primary flex items-center justify-center text-white shadow-lg">
                                <ShieldCheck className="h-6 w-6" />
                            </div>
                            <div className="flex flex-col min-w-0">
                                <p className="text-sm font-black leading-none uppercase tracking-tight truncate">{currentUserProfile?.displayName || currentUser?.displayName}</p>
                                <p className="text-[10px] font-bold leading-tight text-muted-foreground mt-1 truncate opacity-60">
                                    {currentUser?.email}
                                </p>
                            </div>
                        </div>
                      </div>
                    </DropdownMenuLabel>

                    <div className="p-3 bg-gradient-to-br from-slate-900 to-slate-950 rounded-2xl border border-sky-500/30 text-white my-1 mx-1 shadow-lg">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-black uppercase tracking-widest text-sky-400">Supreme System Architect</span>
                        <span className="text-[9px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded-full font-bold">OTA Active</span>
                      </div>
                      <p className="text-xs font-black text-white mt-1">Prabhjot Singh</p>
                      <p className="text-[9px] text-slate-400">SGPC IT &amp; Digital Systems Architecture</p>
                    </div>

                    <DropdownMenuSeparator className="mx-2" />
                    <DropdownMenuItem asChild className="cursor-pointer focus:bg-primary focus:text-white rounded-2xl mx-1 h-11 px-4 mb-1">
                      <Link href="/dashboard/settings" className="flex items-center w-full">
                        <Settings className="mr-3 h-4 w-4" />
                        <span className="font-black uppercase text-[10px] tracking-widest">Dashboard Presets</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={(e) => {
                        e.preventDefault();
                        setIsClearCacheOpen(true);
                      }}
                      className="cursor-pointer focus:bg-amber-500 focus:text-slate-950 rounded-2xl mx-1 h-11 px-4 mb-1 text-amber-700 dark:text-amber-400 font-black"
                    >
                      <Zap className="mr-3 h-4 w-4 text-amber-500 fill-current" />
                      <span className="font-black uppercase text-[10px] tracking-widest">Clear Cache & Boost</span>
                    </DropdownMenuItem>
                     <DropdownMenuSub>
                        <DropdownMenuSubTrigger className="rounded-2xl mx-1 h-11 px-4 mb-1 focus:bg-primary focus:text-white">
                            <Sun className="mr-3 h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                            <Moon className="mr-3 h-4 w-4 absolute rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                            <span className="font-black uppercase text-[10px] tracking-widest">Interface Skin</span>
                        </DropdownMenuSubTrigger>
                        <DropdownMenuPortal>
                            <DropdownMenuSubContent className="shadow-2xl border-none rounded-2xl p-2 min-w-[160px]">
                                <DropdownMenuItem onClick={() => setTheme('light')} className="font-black uppercase text-[9px] tracking-widest h-10 rounded-xl px-4">Standard Light</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setTheme('dark')} className="font-black uppercase text-[9px] tracking-widest h-10 rounded-xl px-4">Dark Audit</DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setTheme('system')} className="font-black uppercase text-[9px] tracking-widest h-10 rounded-xl px-4">Registry Auto</DropdownMenuItem>
                            </DropdownMenuSubContent>
                        </DropdownMenuPortal>
                    </DropdownMenuSub>
                    <DropdownMenuSeparator className="mx-2" />
                    <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:bg-destructive focus:text-white cursor-pointer rounded-2xl mx-1 h-11 px-4 mt-1">
                      <LogOut className="mr-3 h-4 w-4" />
                      <span className="font-black uppercase text-[10px] tracking-widest">Terminate Session</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
            </div>

            <ClearCacheDialog open={isClearCacheOpen} onOpenChange={setIsClearCacheOpen} />
        </header>
    )
}

