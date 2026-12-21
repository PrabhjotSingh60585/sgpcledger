
'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/layout/sidebar';
import { UniversalCopilot } from '@/components/system/universal-copilot';
import { DataProvider, useData } from '@/context/data-context';
import { FinancialYearProvider, FinancialYearSelector } from '@/context/financial-year-context';
import { useUser, useAuth } from '@/firebase';
import { isSession2FaVerified, setSession2FaVerified } from '@/lib/two-factor-session';
import { TwoFactorLoginDialog } from '@/components/auth/two-factor-login-dialog';
import { useFirestore } from '@/firebase/provider';
import { useRouter } from 'next/navigation';
import { usePathname, useSearchParams } from 'next/navigation';
import { ClientOnly } from '@/components/client-only';
import { Header } from '@/components/layout/header';
import { AdminTaskMenu } from '@/components/layout/admin-task-menu';
import { resolvePortalId } from '@/lib/portal-registry';
import { StickyNotesPopover } from '@/components/office/sticky-notes-popover';
import { createSyntheticOfflineFirebaseUser, getActiveOfflineSession } from '@/lib/offline-auth';
import { Button } from '@/components/ui/button';
import { Bot, Calculator, Compass, Loader2, Mic, Minimize } from 'lucide-react';
import { FloatingCalculator } from '@/components/calculator/floating-calculator';
import { AppFloatingHelper } from '@/components/system/app-floating-helper';
import { FloatingAiAssistant } from '@/components/system/floating-ai-assistant';
import { FloatingVoiceControl } from '@/components/system/floating-voice-control';
import { VoiceWakeListener } from '@/components/system/voice-wake-listener';
import { VOICE_OPEN_EVENT } from '@/lib/nextgen/voice-prefs';
import { useNextgenCapabilities } from '@/hooks/use-nextgen-capabilities';
import { KeyboardShortcuts } from '@/components/layout/keyboard-shortcuts';
import { ForcePasswordChangeDialog } from '@/components/auth/force-password-change-dialog';
import { InactivityGuard } from '@/components/auth/inactivity-guard';
import { cn } from '@/lib/utils';
import { prefetchCoreRoutes } from '@/lib/cache-boost';
import { GlobalBroadcastBanner } from '@/components/layout/global-broadcast-banner';
import { ImmersiveModeProvider, useImmersiveMode } from '@/context/immersive-mode-context';
import { slideForDashboardRoute, isDashboardSlideHidden } from '@/lib/dashboard-route-access';
import { normalizePortalRole } from '@/lib/portal-access';
import { initServerAccountingSync } from '@/lib/server-accounting-sync';
import { setCachePrincipal } from '@/firebase/firestore/cache-identity';
import { DesktopAppShell } from '@/components/desktop/desktop-app-shell';
import { isElectronDesktopRuntime } from '@/lib/desktop-preferences';

function DashboardContent({ children }: { children: React.ReactNode }) {
  const {
    currentUser,
    currentUserProfile,
    currentUserRole,
    isExecutive,
    userPermissionOverrides,
    branchPermissionBoundaries,
    isProfileLoading,
    isSuperAdmin,
    currentBranchId,
    selectedUserIdForAdmin,
    allUsers = [],
    branches = [],
  } = useData();
  const db = useFirestore();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [activeFloatingTool, setActiveFloatingTool] = useState<'none' | 'calculator' | 'voice' | 'helper' | 'assistant'>('none');
  const isCalculatorOpen = activeFloatingTool === 'calculator';
  const isVoiceOpen = activeFloatingTool === 'voice';
  const isHelperOpen = activeFloatingTool === 'helper';
  const isAssistantOpen = activeFloatingTool === 'assistant';
  const auth = useAuth();
  const [session2FaChallengeOpen, setSession2FaChallengeOpen] = useState(false);

  // Bind the Firestore cache to the authenticated principal/permission epoch.
  // A principal change increments the epoch and hides data from the old login.
  useEffect(() => {
    // Profile data is briefly hidden while a new cache scope is loading.
    // Never reset the epoch to '1' during that gap: doing so would invalidate
    // the very profile subscription that is trying to finish loading.
    const permissionEpoch = currentUserProfile
      ? String((currentUserProfile as any).permissionVersion ?? currentUserProfile.role ?? '1')
      : undefined;
    setCachePrincipal(currentUser?.uid, permissionEpoch);
  }, [currentUser?.uid, currentUserProfile]);

  // Resolve the selected Admin record to its canonical institution branch.
  // Never use the selected user UID as a branch key.
  const syncBranchId = React.useMemo(() => {
    if (selectedUserIdForAdmin) {
      const selected = (allUsers || []).find(
        (account: any) => account.uid === selectedUserIdForAdmin || account.id === selectedUserIdForAdmin,
      ) as any;
      const raw = selected?.branchId || selected?.branchCode || '';
      const clean = String(raw || '').trim();
      if (!clean || clean.includes('@')) return '';
      const branch = (branches || []).find(
        (candidate: any) =>
          candidate.id === clean || candidate.branchId === clean || candidate.branchCode === clean,
      ) as any;
      return String(branch?.branchId || branch?.id || clean).trim();
    }
    return String(currentBranchId || currentUserProfile?.branchId || '').trim();
  }, [selectedUserIdForAdmin, allUsers, branches, currentBranchId, currentUserProfile?.branchId]);

  // Real-Time Server-Side Accounting Sync for one explicit institution only.
  // Central/all-institution scope stays read-only here: no shared cache push.
  useEffect(() => {
    if (!db || isProfileLoading) return;
    const email = currentUser?.email || currentUserProfile?.email || '';
    const cleanup = initServerAccountingSync(db, syncBranchId, email, currentUser?.uid);
    return () => cleanup();
  }, [db, isProfileLoading, syncBranchId, currentUser?.email, currentUserProfile?.email, currentUser?.uid]);

  // Mandatory Session 2FA Verification:
  // Even if device is trusted or remembered, user MUST enter the 2FA code to access the dashboard.
  useEffect(() => {
    if (isProfileLoading || !currentUserProfile) return;
    if (currentUserProfile.twoFactorEnabled) {
      const verified = isSession2FaVerified(
        currentUserProfile.id || (currentUser as any)?.uid,
        currentUserProfile.email || (currentUser as any)?.email
      );
      if (!verified) {
        setSession2FaChallengeOpen(true);
      } else {
        setSession2FaChallengeOpen(false);
      }
    } else {
      setSession2FaChallengeOpen(false);
    }
  }, [isProfileLoading, currentUserProfile, currentUser]);

  const portalRedirect = React.useMemo(() => {
    if (isProfileLoading || !currentUserProfile || !pathname) return null;

    // Settings must remain accessible
    if (pathname === '/dashboard/settings' || pathname.startsWith('/dashboard/settings/')) return null;

    const profileRole = normalizePortalRole(currentUserProfile.role);
    const effectiveRole = isSuperAdmin
      ? 'superadmin'
      : isExecutive
        ? 'executive'
        : currentUserRole === 'admin'
          ? 'admin'
          : (currentUserRole === 'branch' || String(currentUserRole) === 'branch_manager' || profileRole === 'branch' || String(profileRole) === 'branch_manager')
            ? 'branch'
            : profileRole === 'student'
              ? 'student'
              : 'staff';

    // 1. Students are strictly confined to the Student Portal
    if (effectiveRole === 'student') {
      return pathname === '/dashboard/student' ? null : '/dashboard/student';
    }
    if (pathname === '/dashboard/student') return '/dashboard';

    // 2. Protect dedicated portal routes: prevent unauthorized cross-portal entry
    if (pathname === '/dashboard/assistant-director' && profileRole !== 'assistant_director') {
      return '/dashboard';
    }
    if (pathname === '/dashboard/head-office' && profileRole !== 'head_office') {
      return '/dashboard';
    }
    if (pathname === '/dashboard/super-admin' && effectiveRole !== 'superadmin') {
      return '/dashboard';
    }
    if (pathname === '/dashboard/executive' && effectiveRole !== 'executive') {
      return '/dashboard';
    }

    // 3. Initial landing page redirect: ONLY when user navigates directly to root '/dashboard'
    if (pathname === '/dashboard') {
      if (effectiveRole === 'superadmin') return '/dashboard/super-admin';
      if (effectiveRole === 'executive') return '/dashboard/executive';
      if (profileRole === 'assistant_director') return '/dashboard/assistant-director';
      if (profileRole === 'head_office') return '/dashboard/head-office';
      return null;
    }

    // All other slides (/dashboard/budgets, /dashboard/salary, /dashboard/reports, etc.) are accessible!
    return null;
  }, [currentUserProfile, currentUserRole, isExecutive, isProfileLoading, isSuperAdmin, pathname]);

  useEffect(() => {
    if (portalRedirect && portalRedirect !== pathname) router.replace(portalRedirect);
  }, [pathname, portalRedirect, router]);

  // Super Admin strict governance isolation: cannot access any operational routes (never applies to Central Admin iadesgpc@gmail.com)
  useEffect(() => {
    const userEmail = (currentUserProfile?.email || '').toLowerCase().trim();
    if (!isProfileLoading && isSuperAdmin && userEmail !== 'iadesgpc@gmail.com' && pathname && pathname !== '/dashboard/super-admin' && pathname !== '/dashboard/help' && pathname !== '/dashboard/surveys') {
      router.replace('/dashboard/super-admin');
    }
  }, [isSuperAdmin, isProfileLoading, pathname, router, currentUserProfile]);

  const staffSlideForRoute = slideForDashboardRoute(pathname, searchParams);
  const isStaffSlideHidden = isDashboardSlideHidden(staffSlideForRoute, {
    currentUser, currentUserRole, currentUserProfile, userPermissionOverrides, branchPermissionBoundaries,
    isProfileLoading, isSuperAdmin, isExecutive,
  });

  useEffect(() => {
    if (!isProfileLoading && isStaffSlideHidden) {
      router.replace('/dashboard');
    }
  }, [isProfileLoading, isStaffSlideHidden, router]);

  // Immersive ("Slide Full Screen"): hides the sidebar + header chrome so the
  // CURRENT slide expands edge-to-edge. Because this layout wraps every
  // /dashboard/** slide, one toggle covers all modules - no per-page wiring.
  const immersiveMode = useImmersiveMode();
  // Students and parents use the dashboard as a continuous mobile-friendly page.
  // Slide toggle is blocked to prevent app freeze / navigation loss.
  const isStudentRoute = pathname === '/dashboard/student' || pathname?.startsWith('/dashboard/student/');
  const isStudentPortal = isStudentRoute || normalizePortalRole(currentUserProfile?.role) === 'student' || String(currentUserRole || '').toLowerCase() === 'student' || Boolean((currentUserProfile as any)?.studentId);
  const isImmersive = false;
  const exitImmersive = immersiveMode.exitImmersive;


  // Auto-sync SMTP gateway credentials from Firestore to this PC if missing
  useEffect(() => {
    let isCancelled = false;
    async function syncSmtpToLocalMachine() {
      try {
        const checkRes = await fetch('/api/settings/smtp').then(r => r.json()).catch(() => ({}));
        if (!checkRes?.isConfigured && db) {
          const { doc, getDoc } = await import('firebase/firestore');
          const smtpSnap = await getDoc(doc(db, 'system_settings', 'email_gateway'));
          if (smtpSnap.exists() && !isCancelled) {
            const sd = smtpSnap.data();
            if (sd.user && sd.pass) {
              const token =
                currentUser && typeof (currentUser as any).getIdToken === 'function'
                  ? await (currentUser as any).getIdToken().catch(() => '')
                  : '';
              if (!token) return;
              await fetch('/api/settings/smtp', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  gmailUser: sd.user,
                  appPassword: sd.pass,
                  smtpHost: sd.host || 'smtp.gmail.com',
                  smtpPort: sd.port || 465,
                }),
              });
              console.log('[SMTP Cloud Sync]: Auto-configured local machine from Firestore email gateway!');
            }
          }
        }
      } catch (_) {}
    }
    syncSmtpToLocalMachine();
    return () => { isCancelled = true; };
  }, [db]);

  useEffect(() => {
    // Terminating a session is a destructive security action, so it must never be driven by a
    // transient gap in the profile snapshot (a listener re-subscribe, an offline cache miss or a
    // permission blip while a slide is loading). A `null` profile is re-read from Firestore first
    // and the session is only ended when the account is confirmed removed or suspended.
    if (isProfileLoading) return;
    const uid = currentUser?.uid;
    if (!uid) return;

    const confirmedTerminated =
      currentUserProfile?.status === 'deleted' || currentUserProfile?.status === 'suspended';
    if (currentUserProfile && !confirmedTerminated) return;

    let cancelled = false;

    const terminateSession = async () => {
      try {
        const { getAuth, signOut } = await import('firebase/auth');
        const auth = getAuth();
        if (!auth.currentUser || auth.currentUser.uid !== uid) return;
        console.warn('[Security]: User account is unlinked or has been deleted. Terminating protected session.');
        await signOut(auth);
        router.push('/login');
      } catch (_) {}
    };

    const verifyProfileBeforeLogout = async () => {
      const { doc: readDoc, getDoc } = await import('firebase/firestore');
      if (!db) return;

      if (confirmedTerminated) {
        await new Promise(resolve => setTimeout(resolve, 1200));
        if (cancelled) return;
        await terminateSession();
        return;
      }

      for (let attempt = 0; attempt < 3; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 1200 * (attempt + 1)));
        if (cancelled) return;
        try {
          const snapshot = await getDoc(readDoc(db, 'users', uid));
          if (cancelled) return;
          if (snapshot.exists()) {
            const status = String((snapshot.data() as any)?.status || '').toLowerCase();
            if (status !== 'deleted' && status !== 'suspended') return; // profile is healthy - keep working
            await terminateSession();
            return;
          }
          // Cache-only "document does not exist" results are not proof of deletion on their own.
          if (snapshot.metadata?.fromCache) continue;
        } catch (_) {
          // Network/permission blip - retry instead of ending the session.
        }
      }

      if (cancelled) return;
      await terminateSession();
    };

    verifyProfileBeforeLogout().catch(() => {});
    return () => { cancelled = true; };
  }, [currentUserProfile, isProfileLoading, currentUser?.uid, db, router]);

  useEffect(() => {
    prefetchCoreRoutes(router);
  }, [router]);

  const [position, setPosition] = React.useState({ x: 24, y: 24 });
  const [isMobileLauncher, setIsMobileLauncher] = React.useState(false);
  const { flags: nextgenFlags } = useNextgenCapabilities();
  const [isDragging, setIsDragging] = React.useState(false);
  const dragInfo = React.useRef({ startX: 0, startY: 0, initialX: position.x, initialY: position.y });
  const hasMoved = React.useRef(false);

  const handleMouseDown = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(true);
    hasMoved.current = false;
    dragInfo.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialX: position.x,
      initialY: position.y,
    };
  };

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!isDragging) return;
    if (!hasMoved.current) {
        const dx = e.clientX - dragInfo.current.startX;
        const dy = e.clientY - dragInfo.current.startY;
        if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
            hasMoved.current = true;
        }
    }
    const dx = e.clientX - dragInfo.current.startX;
    const dy = e.clientY - dragInfo.current.startY;
    const newX = dragInfo.current.initialX - dx;
    const newY = dragInfo.current.initialY - dy;
    setPosition({ x: newX, y: newY });
  }, [isDragging]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleCalcClick = () => {
    if (hasMoved.current) return;
    setActiveFloatingTool(prev => (prev === 'calculator' ? 'none' : 'calculator'));
  }

  const handleVoiceClick = () => {
    if (hasMoved.current) return;
    setActiveFloatingTool(prev => (prev === 'voice' ? 'none' : 'voice'));
  }

  const handleHelperClick = () => {
    if (hasMoved.current) return;
    setActiveFloatingTool(prev => (prev === 'helper' ? 'none' : 'helper'));
  }

  const handleAssistantClick = () => {
    if (hasMoved.current) return;
    setActiveFloatingTool(prev => (prev === 'assistant' ? 'none' : 'assistant'));
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.code === 'Space') {
        e.preventDefault();
        setActiveFloatingTool(prev => (prev === 'assistant' ? 'none' : 'assistant'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // The background wake word asks for the assistant; open it.
  useEffect(() => {
    const openVoice = () => setActiveFloatingTool('voice');
    window.addEventListener(VOICE_OPEN_EVENT, openVoice);
    return () => window.removeEventListener(VOICE_OPEN_EVENT, openVoice);
  }, []);

  // Phones place the voice button beside the quick-action button, above the bottom dock.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileLauncher(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const classList = document.body.classList;
    const textSize = currentUserProfile?.selectedFontSize || 'standard';
    document.documentElement.dataset.appTextSize = textSize;
    classList.remove('font-sans', 'font-roboto', 'font-punjabi', 'font-serif');
    if (currentUserProfile?.selectedFont) {
        classList.add(currentUserProfile.selectedFont);
    }
    Array.from(classList).forEach(c => {
        if (c.startsWith('theme-')) {
            classList.remove(c);
        }
    });
    if (currentUserProfile?.selectedTheme) {
        classList.add(currentUserProfile.selectedTheme);
    }
  }, [currentUserProfile?.selectedFont, currentUserProfile?.selectedFontSize, currentUserProfile?.selectedTheme]);

  const devSettings = currentUserProfile?.devSettings || {};
  const isSidebarHidden = devSettings.hideSidebarMenu ?? false;
  const isInfrastructureWorkspace = pathname === '/dashboard/infrastructure';
  const hideWorkspaceNavigation = isSidebarHidden || isInfrastructureWorkspace;

  useEffect(() => {
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp]);

  const adminTasks = !isProfileLoading && !isSuperAdmin && !isStudentPortal &&
    resolvePortalId(currentUserRole, currentUserProfile?.role) === 'auditor' ? (
      <AdminTaskMenu key={JSON.stringify([pathname, searchParams?.toString(), selectedUserIdForAdmin])} />
    ) : null;

  if (portalRedirect) {
    return (
      <div className="flex h-svh w-full items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary opacity-30" />
      </div>
    );
  }

  if (isProfileLoading && !currentUserProfile) {
    return (
      <div className="flex flex-col h-svh w-full items-center justify-center bg-background/95 backdrop-blur-md space-y-6 animate-in fade-in duration-300">
        <div className="relative flex items-center justify-center">
          <div className="absolute h-24 w-24 rounded-full border-4 border-amber-500/20 animate-ping pointer-events-none" />
          <div className="h-20 w-20 rounded-full border-4 border-amber-500 border-t-transparent animate-spin" />
          <div className="absolute flex items-center justify-center">
            <Loader2 className="h-8 w-8 text-amber-600 animate-spin" />
          </div>
        </div>
        <div className="flex flex-col items-center gap-1.5 text-center">
          <p className="text-xs font-black uppercase tracking-[0.25em] text-amber-700 dark:text-amber-400">
            Initializing SGPC Ledger
          </p>
          <p className="text-[11px] font-medium text-muted-foreground animate-pulse">
            Authenticating credentials & synchronizing institutional ledger...
          </p>
        </div>
      </div>
    );
  }

  return (
    isStaffSlideHidden ? (
      <div className="flex h-[60svh] w-full items-center justify-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary opacity-30" />
      </div>
    ) : (
    <SidebarProvider className={cn("h-svh text-slate-900", devSettings.disableSidebarAnimation && "sidebar-animation-disabled")}>
        {!isElectronDesktopRuntime() && <KeyboardShortcuts />}
        {isElectronDesktopRuntime() ? (
          <>
            <DesktopAppShell>{adminTasks}{children}</DesktopAppShell>
            <ClientOnly>
              {currentUserProfile?.twoFactorEnabled && (
                <TwoFactorLoginDialog
                  open={session2FaChallengeOpen}
                  onOpenChange={setSession2FaChallengeOpen}
                  config={{
                    email: currentUserProfile.email || (currentUser as any)?.email || '',
                    method: currentUserProfile.twoFactorMethod === 'google_authenticator' ? 'google_authenticator' : 'gmail_otp',
                    totpSecret: currentUserProfile.twoFactorSecret,
                  }}
                  onSuccess={() => {
                    setSession2FaVerified(
                      currentUserProfile.id || (currentUser as any)?.uid,
                      currentUserProfile.email || (currentUser as any)?.email
                    );
                    setSession2FaChallengeOpen(false);
                  }}
                  onCancel={async () => {
                    try {
                      if (auth) await auth.signOut();
                    } catch (_) {}
                    router.push('/login');
                  }}
                />
              )}
              <InactivityGuard />
              <ForcePasswordChangeDialog />
            </ClientOnly>
          </>
        ) : (
        <div className={cn("flex h-full w-full bg-background overflow-hidden", (devSettings.hardwareAcceleration !== false) ? "gpu-accelerate" : "")}>
          {!hideWorkspaceNavigation && !isImmersive && !isStudentPortal && <AppSidebar />}
          <SidebarInset className={cn("flex-1 flex flex-col min-w-0 bg-background/50 h-full relative overflow-hidden", (hideWorkspaceNavigation || isStudentPortal) && "ml-0")}>
            {!isImmersive && <Header />}
            {!isImmersive && !isStudentPortal && !isSuperAdmin && (
              <div className="no-print flex flex-wrap items-center justify-end gap-2 border-b bg-background/70 px-4 py-2 md:px-6">
                {adminTasks}
                <FinancialYearSelector />
              </div>
            )}
            <GlobalBroadcastBanner />
            <main className="flex-1 overflow-auto custom-scrollbar min-h-0 relative">
                <div className={cn(
                    "app-content-shell w-full mx-auto pb-32 animate-in fade-in slide-in-from-bottom-4 duration-700 ease-out",
                    isImmersive 
                        ? "p-2 md:p-4 lg:p-6 max-w-none" 
                        : "p-4 md:p-6 lg:p-8 2xl:p-10 max-w-none 3xl:max-w-none"
                )}>
                    {children}
                </div>
            </main>
            <ClientOnly>
              {currentUserProfile?.twoFactorEnabled && (
                <TwoFactorLoginDialog
                  open={session2FaChallengeOpen}
                  onOpenChange={setSession2FaChallengeOpen}
                  config={{
                    email: currentUserProfile.email || (currentUser as any)?.email || '',
                    method: currentUserProfile.twoFactorMethod === 'google_authenticator' ? 'google_authenticator' : 'gmail_otp',
                    totpSecret: currentUserProfile.twoFactorSecret,
                  }}
                  onSuccess={() => {
                    setSession2FaVerified(
                      currentUserProfile.id || (currentUser as any)?.uid,
                      currentUserProfile.email || (currentUser as any)?.email
                    );
                    setSession2FaChallengeOpen(false);
                  }}
                  onCancel={async () => {
                    try {
                      if (auth) await auth.signOut();
                    } catch (_) {}
                    router.push('/login');
                  }}
                />
              )}
              <InactivityGuard />
              {/* Floating paper note replaces the removed Tasks & Office Notes slide. */}
              {!isStudentPortal && <StickyNotesPopover />}
              <ForcePasswordChangeDialog />
              {/* Immersive mode hides the header, so keep an always-reachable exit */}
              {isImmersive && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exitImmersive}
                  title="Exit Slide Full Screen (Esc / Alt+F)"
                  className="no-print fixed right-4 top-4 z-50 h-9 gap-2 rounded-2xl border border-primary/20 bg-card/90 px-3 font-black text-[10px] uppercase tracking-widest shadow-xl backdrop-blur-xl hover:bg-primary/10 animate-in fade-in slide-in-from-top-2 duration-300"
                >
                  <Minimize className="h-3.5 w-3.5 text-primary" />
                  Exit Full Screen
                </Button>
              )}
              <FloatingCalculator isOpen={isCalculatorOpen} onClose={() => setActiveFloatingTool('none')} position={position} />
              <VoiceWakeListener />
              <FloatingVoiceControl isOpen={isVoiceOpen} onClose={() => setActiveFloatingTool('none')} position={position} />
              <AppFloatingHelper isOpen={isHelperOpen} onClose={() => setActiveFloatingTool('none')} position={position} />
              <FloatingAiAssistant isOpen={isAssistantOpen} onClose={() => setActiveFloatingTool('none')} position={position} />
              <div 
                className={cn("no-print fixed z-40 flex flex-col gap-3 pointer-events-none", devSettings.disableFooterAnimation && "footer-animation-disabled")}
                style={isMobileLauncher ? { bottom: 84, right: 84 } : { bottom: `${position.y}px`, right: `${position.x}px` }}
              >
                  {!isSuperAdmin && (
                    <>
                      <Button 
                          variant="default" size="icon" className={cn("h-14 w-14 rounded-full shadow-xl pointer-events-auto cursor-grab active:cursor-grabbing border-4 border-white text-white animate-in zoom-in duration-300", isAssistantOpen ? "bg-emerald-600" : "bg-gradient-to-br from-emerald-600 to-teal-800 hover:from-emerald-500 hover:to-teal-700")}
                          onMouseDown={handleMouseDown} onClick={handleAssistantClick}
                          title="SGPC AI Assistant (Ctrl+Shift+Space)"
                          aria-label="SGPC AI Assistant"
                      ><Bot className="h-6 w-6" /></Button>

                      <Button 
                          variant="default" size="icon" className="hidden md:inline-flex h-14 w-14 rounded-full shadow-xl pointer-events-auto cursor-grab active:cursor-grabbing border-4 border-white bg-gradient-to-br from-indigo-700 to-indigo-900 text-amber-300 hover:text-white animate-in zoom-in duration-300"
                          onMouseDown={handleMouseDown} onClick={handleHelperClick}
                          title="Workspace Knowledge Navigator"
                      ><Compass className="h-6 w-6" /></Button>

                      <Button 
                          variant="default" size="icon" className={cn("hidden md:inline-flex h-14 w-14 rounded-full shadow-lg pointer-events-auto cursor-grab active:cursor-grabbing border-4 border-white text-white animate-in zoom-in duration-300", isCalculatorOpen ? "bg-amber-600" : "bg-slate-700")}
                          onMouseDown={handleMouseDown} onClick={handleCalcClick}
                          title="Smart Calculator"
                      ><Calculator className="h-6 w-6" /></Button>
                    </>
                  )}

                  {/* Voice is available to every authorised role and on phones. */}
                  {nextgenFlags.voice !== false && (
                    <Button 
                        variant="default" size="icon" className={cn("h-14 w-14 rounded-full shadow-xl pointer-events-auto border-4 border-white text-white animate-in zoom-in duration-300", isVoiceOpen ? "bg-rose-600" : "bg-blue-700 hover:bg-blue-600", isMobileLauncher ? "" : "cursor-grab active:cursor-grabbing")}
                        onMouseDown={isMobileLauncher ? undefined : handleMouseDown} onClick={handleVoiceClick}
                        title="Voice Control (EN / PA / HI)"
                        aria-label="Voice Control"
                    ><Mic className="h-6 w-6" /></Button>
                  )}
              </div>
            </ClientOnly>
          </SidebarInset>
        </div>
        )}
      </SidebarProvider>
      )
  )
}

function AppFinancialYearBridge({ children }: { children: React.ReactNode }) {
  const { currentUserProfile, currentUser } = useData();
  const profileYear = currentUserProfile?.defaultFinancialYear || null;

  return (
    <FinancialYearProvider initialFinancialYear={profileYear} uid={currentUser?.uid}>
      {children}
    </FinancialYearProvider>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode; }) {
  const { user, loading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeUser = React.useMemo(() => {
    if (user) return user;
    if (typeof window !== 'undefined') {
      try {
        const offline = getActiveOfflineSession();
        if (offline) return createSyntheticOfflineFirebaseUser(offline);
      } catch (_) {}
    }
    return null;
  }, [user]);

  useEffect(() => {
    if (!mounted || loading || activeUser) return;

    // Do not bounce to /login the moment Firebase reports no user in memory: the persisted
    // session may still be restoring after a reload, chunk recovery or slide navigation.
    let cancelled = false;
    const authReadyFallback = new Promise<void>(resolve => setTimeout(resolve, 2500));

    const settle = async () => {
      try {
        const ready = (auth as any)?.authStateReady;
        if (typeof ready === 'function') {
          await Promise.race([ready.call(auth), authReadyFallback]);
        } else {
          await authReadyFallback;
        }
      } catch (_) {}

      if (cancelled || activeUser) return;
      if (auth?.currentUser) return; // restored - the provider will publish the user shortly
      if (getActiveOfflineSession()) return; // offline session still valid
      router.push('/login');
    };

    settle();
    return () => { cancelled = true; };
  }, [activeUser, loading, router, mounted, auth]);
  
  if (!mounted || (loading && !activeUser) || !activeUser) {
    return (
      <div className="flex flex-col h-svh w-full items-center justify-center bg-background space-y-6">
        <div className="relative flex items-center justify-center">
          <div className="absolute h-24 w-24 rounded-full border-4 border-amber-500/20 animate-ping pointer-events-none" />
          <div className="h-20 w-20 rounded-full border-4 border-amber-500 border-t-transparent animate-spin" />
          <div className="absolute flex items-center justify-center">
            <Loader2 className="h-8 w-8 text-amber-600 animate-spin" />
          </div>
        </div>
        <div className="flex flex-col items-center gap-1.5 text-center">
          <p className="text-xs font-black uppercase tracking-[0.25em] text-amber-700 dark:text-amber-400">
            SGPC Institutional Ledger
          </p>
          <p className="text-[11px] font-medium text-muted-foreground animate-pulse">
            Connecting to secure financial ledger & loading records...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-svh w-full bg-background">
        <DataProvider key={activeUser.uid} user={activeUser}>
          <AppFinancialYearBridge>
            <ImmersiveModeProvider>
                <DashboardContent>{children}<UniversalCopilot key={activeUser.uid}/></DashboardContent>
            </ImmersiveModeProvider>
          </AppFinancialYearBridge>
        </DataProvider>
    </div>
  );
}
