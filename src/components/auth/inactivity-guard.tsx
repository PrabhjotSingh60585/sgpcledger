'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, useUser } from '@/firebase';
import { clearActiveOfflineSession, getActiveOfflineSession } from '@/lib/offline-auth';
import { clearSession2FaVerified } from '@/lib/two-factor-session';
import { purgeOfflineVault } from '@/lib/offline/desktop-local-db-5';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Clock, ShieldAlert, LogOut, Sparkles } from 'lucide-react';

// Extended to full working day (12 hours) so accountants/bursars are never kicked out mid-work
const INACTIVITY_TIMEOUT_MS = 12 * 60 * 60 * 1000; // 12 hours (43,200,000 ms)
const WARNING_THRESHOLD_SECONDS = 60; // Show warning when 60 seconds remain

export function InactivityGuard() {
  const { user } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const { toast } = useToast();

  const [remainingSeconds, setRemainingSeconds] = React.useState<number>(WARNING_THRESHOLD_SECONDS);
  const [showWarning, setShowWarning] = React.useState<boolean>(false);
  const lastActivityRef = React.useRef<number>(Date.now());
  const isLoggingOutRef = React.useRef<boolean>(false);

  // Reset the inactivity timer upon any user interaction
  const resetTimer = React.useCallback(() => {
    lastActivityRef.current = Date.now();
    setRemainingSeconds(WARNING_THRESHOLD_SECONDS);
    setShowWarning(false);
  }, []);

  // Perform logout upon reaching 0 seconds of inactivity
  const handleAutoLogout = React.useCallback(async () => {
    if (isLoggingOutRef.current) return;
    isLoggingOutRef.current = true;
    setShowWarning(false);

    try {
      if (auth) {
        await auth.signOut();
      }
    } catch (_) {}

    clearActiveOfflineSession();
    clearSession2FaVerified(user?.uid, user?.email);
    await purgeOfflineVault({ userId: user?.uid || offlineSession?.uid }).catch(() => {});
    // Only the session-scoped verification marker is cleared here. Wiping the whole
    // sessionStorage also destroyed unrelated slide state and offline/2FA markers, which made
    // the next slide open look like a fresh, unauthenticated session.

    toast({
      variant: 'destructive',
      title: 'Session Expired',
      description: 'You have been logged out after an extended period of inactivity.',
    });

    router.push('/login?reason=inactivity');
  }, [auth, router, toast, user?.uid, user?.email]);

  const offlineSession = typeof window !== 'undefined' ? getActiveOfflineSession() : null;
  const isSessionActive = Boolean(user || offlineSession);

  // Track global user interactions & tab focus/visibility
  React.useEffect(() => {
    if (!isSessionActive) return;

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click', 'wheel'];

    let lastRecord = 0;
    const handleUserActivity = () => {
      const now = Date.now();
      // Throttle activity updates to once every 500ms
      if (now - lastRecord > 500) {
        lastRecord = now;
        lastActivityRef.current = now;
        if (showWarning) {
          setShowWarning(false);
        }
      }
    };

    events.forEach((event) => {
      window.addEventListener(event, handleUserActivity, { passive: true });
    });

    // Window focus and visibility changes keep session alive when user returns to tab
    const handleFocus = () => {
      lastActivityRef.current = Date.now();
      if (showWarning) setShowWarning(false);
    };

    window.addEventListener('focus', handleFocus);
    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        lastActivityRef.current = Date.now();
        if (showWarning) setShowWarning(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Keep-alive heartbeat: periodically refresh lastActivity as long as browser tab remains open & visible
    const heartbeat = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        lastActivityRef.current = Date.now();
      }
    }, 60 * 1000);

    return () => {
      events.forEach((event) => {
        window.removeEventListener(event, handleUserActivity);
      });
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(heartbeat);
    };
  }, [isSessionActive, showWarning]);

  // Periodic inactivity check
  React.useEffect(() => {
    if (!isSessionActive) return;

    isLoggingOutRef.current = false;
    lastActivityRef.current = Date.now();

    const checkInactivity = () => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remainingMs = INACTIVITY_TIMEOUT_MS - elapsed;
      const secondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));

      if (secondsLeft <= 0) {
        handleAutoLogout();
      } else if (secondsLeft <= WARNING_THRESHOLD_SECONDS) {
        setRemainingSeconds(secondsLeft);
        setShowWarning(true);
      } else {
        setShowWarning((prev) => (prev ? false : prev));
      }
    };

    const interval = setInterval(checkInactivity, 1000);

    return () => clearInterval(interval);
  }, [isSessionActive, handleAutoLogout]);

  if (!isSessionActive || !showWarning) return null;

  return (
    <Dialog open={showWarning} onOpenChange={(open) => { if (!open) resetTimer(); }}>
      <DialogContent className="sm:max-w-[420px] p-0 overflow-hidden border-none rounded-[2rem] shadow-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 z-50">
        <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 p-6 text-white relative overflow-hidden">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-inner">
              <ShieldAlert className="h-6 w-6 text-white animate-pulse" />
            </div>
            <div>
              <Badge variant="outline" className="text-[9px] font-black uppercase tracking-widest bg-white/20 text-white border-white/30">
                Security Timeout
              </Badge>
              <DialogTitle className="text-lg font-black uppercase tracking-tight text-white mt-1">
                Extended Inactivity Warning
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="text-xs font-medium text-amber-100 mt-2">
            No active interaction detected for 12 hours. Click 'Stay Logged In' to continue your work without interruption.
          </DialogDescription>
        </div>

        <div className="p-6 space-y-4 text-center">
          <div className="flex flex-col items-center justify-center py-2">
            <div className="text-4xl font-black font-mono text-amber-600 dark:text-amber-400 animate-bounce">
              {remainingSeconds}s
            </div>
            <p className="text-xs font-semibold text-muted-foreground mt-1">
              seconds until automatic session expiration
            </p>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAutoLogout}
              className="w-full sm:w-1/2 rounded-xl text-xs font-black uppercase tracking-wider"
            >
              <LogOut className="h-3.5 w-3.5 mr-1.5" />
              Logout Now
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={resetTimer}
              className="w-full sm:w-1/2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider shadow-md"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Stay Logged In
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
