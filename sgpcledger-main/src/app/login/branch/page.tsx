'use client';

import { useState, useEffect, useCallback } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useUser, useAuth, firestore } from '@/firebase';
import { doc, getDoc, query, collection, where, getDocs } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Building2, Eye, EyeOff, Lock, ShieldAlert, Clock, AlertTriangle, WifiOff, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import { OtpPasswordResetDialog } from '@/components/auth/otp-password-reset-dialog';
import { TwoFactorLoginDialog, type TwoFactorChallengeConfig } from '@/components/auth/two-factor-login-dialog';
import { getLoginLockoutStatus, recordFailedLoginAttempt, clearLoginLockout } from '@/lib/login-lockout';
import { cacheOfflineUserCredentials, verifyOfflineCredentials, setActiveOfflineSession } from '@/lib/offline-auth';
import { resolveRealUserProfile, isGenuineUid, syncUserIdentityToCloud, cleanupAccidentalEmailUserDoc } from '@/lib/user-identity-resolver';
import type { UserProfile } from '@/lib/types';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export default function BranchLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [isTwoFactorOpen, setIsTwoFactorOpen] = useState(false);
  const [isTwoFactorPending, setIsTwoFactorPending] = useState(false);
  const [twoFactorConfig, setTwoFactorConfig] = useState<TwoFactorChallengeConfig | null>(null);
  const [lockoutStatus, setLockoutStatus] = useState({ isLocked: false, attempts: 0, remainingAttempts: 10, remainingSeconds: 0, lockedUntil: null as null | number });

  const router = useRouter();
  const { user, loading } = useUser();
  const { toast } = useToast();
  const auth = useAuth();

  const refreshLockout = useCallback((e: string) => {
    setLockoutStatus(getLoginLockoutStatus(e));
  }, []);

  // If already logged in, verify role then redirect
  useEffect(() => {
    let active = true;
    const check = async () => {
      if (!loading && user && !isTwoFactorPending) {
        try {
          const snap = await getDoc(doc(firestore, 'users', user.uid));
          if (!active) return;
          if (snap.exists()) {
            const role = snap.data()?.role;
            if (role === 'branch') {
              router.push('/dashboard');
            } else {
              // Wrong role — sign out
              await import('firebase/auth').then(({ signOut }) => signOut(auth!));
              toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This account is not a Branch account. Please use the correct login portal.' });
            }
          }
        } catch (_) {}
      }
    };
    check();
    return () => { active = false; };
  }, [user, loading, isTwoFactorPending, router, auth, toast]);

  useEffect(() => {
    if (email) refreshLockout(email);
  }, [email, refreshLockout]);

  useEffect(() => {
    if (!lockoutStatus.isLocked || lockoutStatus.remainingSeconds <= 0) return;
    const iv = setInterval(() => { if (email) setLockoutStatus(getLoginLockoutStatus(email)); }, 1000);
    return () => clearInterval(iv);
  }, [lockoutStatus.isLocked, lockoutStatus.remainingSeconds, email]);

  const formatTimer = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) return;
    const cur = getLoginLockoutStatus(email);
    if (cur.isLocked) {
      toast({ variant: 'destructive', title: 'Account Locked', description: `Wait ${formatTimer(cur.remainingSeconds)} or reset your password.` });
      return;
    }
    setIsSubmitting(true);
    const cleanEmail = email.trim().toLowerCase();

    // Offline mode
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const offRes = await verifyOfflineCredentials(cleanEmail, password);
      if (offRes.success && offRes.profile) {
        if (offRes.profile.role !== 'branch') {
          toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This is the Branch Login portal only.' });
          setIsSubmitting(false);
          return;
        }
        clearLoginLockout(cleanEmail);
        toast({ title: '⚡ Offline Login', description: 'Branch access granted via cached credentials.' });
        router.push('/dashboard');
        setIsSubmitting(false);
        return;
      }
      toast({ variant: 'destructive', title: 'Offline Login Failed', description: 'Invalid credentials.' });
      setIsSubmitting(false);
      return;
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const uid = cred.user.uid;

      // Verify this is a branch account
      let profile: any = null;
      if (firestore) {
        const snap = await getDoc(doc(firestore, 'users', uid));
        if (snap.exists()) {
          profile = snap.data();
        }
      }

      if (!profile) {
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        toast({ variant: 'destructive', title: 'Account Not Found', description: 'No branch profile found for this account.' });
        setIsSubmitting(false);
        return;
      }

      if (profile.role !== 'branch') {
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        const portalMap: Record<string, string> = { admin: '/login/admin', user: '/login/staff', superadmin: '/login/super-admin' };
        toast({ variant: 'destructive', title: '🚫 Wrong Login Portal', description: `This account is registered as "${profile.role}". Please use the correct login page.` });
        setIsSubmitting(false);
        return;
      }

      // Cache for offline
      try {
        await cacheOfflineUserCredentials(cleanEmail, password, { uid, email: cleanEmail, role: profile.role, displayName: profile.displayName || profile.name, branchId: profile.branchId });
      } catch (_) {}

      // 2FA check
      if (profile.twoFactorEnabled) {
        setTwoFactorConfig({ email: cleanEmail, method: 'gmail_otp', totpSecret: profile.twoFactorSecret });
        setIsTwoFactorPending(true);
        setIsTwoFactorOpen(true);
        setIsSubmitting(false);
        return;
      }

      clearLoginLockout(cleanEmail);
      toast({ title: 'Branch Login Successful ✅', description: `Welcome, ${profile.displayName || profile.name || cleanEmail}. Branch portal access granted.` });
      router.push('/dashboard');
    } catch (err: any) {
      const updated = recordFailedLoginAttempt(cleanEmail);
      setLockoutStatus(updated);
      const msg = updated.isLocked
        ? `10 failed attempts. Account locked for 15 minutes.`
        : `Invalid credentials. ${updated.remainingAttempts} attempt(s) remaining.`;
      toast({ variant: 'destructive', title: 'Login Failed', description: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handle2FASuccess = () => {
    const e = (twoFactorConfig?.email || email).trim().toLowerCase();
    if (typeof window !== 'undefined') sessionStorage.setItem(`sgpc_2fa_passed_${e}`, 'true');
    setIsTwoFactorPending(false);
    setIsTwoFactorOpen(false);
    clearLoginLockout(e);
    toast({ title: '2FA Verified 🟢', description: 'Branch access granted.' });
    router.push('/dashboard');
  };

  if (loading && !isTwoFactorPending) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#07172c]">
        <div className="flex flex-col items-center gap-4">
          <Logo />
          <p className="text-amber-400 text-sm font-medium animate-pulse">Verifying branch credentials...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-[#0a1628] via-[#0d1f38] to-[#071020] flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background effects */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff06_1px,transparent_1px),linear-gradient(to_bottom,#ffffff06_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none" />
      <div className="absolute top-[-10%] left-[20%] w-[500px] h-[500px] rounded-full bg-amber-500/10 blur-[140px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[10%] w-[400px] h-[400px] rounded-full bg-amber-600/8 blur-[120px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-md">
        {/* Back */}
        <Link href="/login" className="inline-flex items-center gap-2 text-white/40 hover:text-amber-400 text-xs font-bold uppercase tracking-widest mb-8 transition-colors group">
          <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-1 transition-transform" />
          All Portals
        </Link>

        {/* Card */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">
          {/* Header */}
          <div className="flex flex-col items-center gap-4 mb-8">
            <Logo className="w-32" />
            <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30">
              <Building2 className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-[11px] font-black uppercase tracking-widest text-amber-400">Branch Login Portal</span>
            </div>
            <div className="text-center space-y-1">
              <h1 className="text-2xl font-black text-white tracking-tight">Branch Access</h1>
              <p className="text-white/40 text-sm font-medium">Salary · Attendance · Advances · Fee Management · Procurement</p>
            </div>
          </div>

          {/* Lockout warning */}
          {lockoutStatus.isLocked && (
            <div className="mb-6 flex items-start gap-3 p-4 rounded-2xl bg-red-500/10 border border-red-500/20">
              <Lock className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-black text-red-300 uppercase tracking-wider">Account Locked</p>
                <p className="text-xs text-red-400/80 mt-0.5">Unlocks in <span className="font-black text-red-300">{formatTimer(lockoutStatus.remainingSeconds)}</span></p>
              </div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-2">
              <Label className="text-[11px] font-black uppercase tracking-widest text-white/50">Branch Email</Label>
              <Input
                id="branch-email"
                type="email"
                placeholder="branch@sgpc.org"
                value={email}
                onChange={e => { setEmail(e.target.value); refreshLockout(e.target.value); }}
                required
                disabled={isSubmitting || lockoutStatus.isLocked}
                className="h-12 rounded-2xl bg-white/5 border-white/10 text-white placeholder:text-white/20 focus:border-amber-500/50 focus:ring-amber-500/20 font-medium"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[11px] font-black uppercase tracking-widest text-white/50">Password</Label>
              <div className="relative">
                <Input
                  id="branch-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  disabled={isSubmitting || lockoutStatus.isLocked}
                  className="h-12 rounded-2xl bg-white/5 border-white/10 text-white placeholder:text-white/20 focus:border-amber-500/50 focus:ring-amber-500/20 font-medium pr-12"
                />
                <button type="button" onClick={() => setShowPassword(p => !p)} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-amber-400 transition-colors">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              id="branch-login-btn"
              type="submit"
              disabled={isSubmitting || lockoutStatus.isLocked || !email || !password}
              className="w-full h-12 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm uppercase tracking-wider shadow-lg shadow-amber-500/20 active:scale-[0.98] transition-all"
            >
              {isSubmitting ? (
                <span className="flex items-center gap-2"><span className="h-4 w-4 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" /> Verifying...</span>
              ) : 'Sign In to Branch Portal'}
            </Button>

            <div className="text-center">
              <button type="button" onClick={() => setIsResetDialogOpen(true)} className="text-xs text-white/30 hover:text-amber-400 font-bold uppercase tracking-wider transition-colors">
                Forgot Password? Reset via OTP
              </button>
            </div>
          </form>

          {/* Divider + other portals */}
          <div className="mt-8 pt-6 border-t border-white/8 space-y-2">
            <p className="text-center text-[10px] font-black uppercase tracking-widest text-white/20 mb-3">Other Portals</p>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/login/admin" className="flex items-center justify-center gap-1.5 h-9 rounded-xl bg-white/5 hover:bg-indigo-500/10 border border-white/8 hover:border-indigo-500/20 text-white/40 hover:text-indigo-300 text-[10px] font-black uppercase tracking-wider transition-all">
                Admin Portal
              </Link>
              <Link href="/login/staff" className="flex items-center justify-center gap-1.5 h-9 rounded-xl bg-white/5 hover:bg-emerald-500/10 border border-white/8 hover:border-emerald-500/20 text-white/40 hover:text-emerald-300 text-[10px] font-black uppercase tracking-wider transition-all">
                Staff Portal
              </Link>
            </div>
          </div>
        </div>

        <p className="text-center text-[10px] text-white/15 font-bold uppercase tracking-widest mt-6">
          SGPC LedgerLink ERP · Branch Operations
        </p>
      </div>

      <OtpPasswordResetDialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen} />
      {twoFactorConfig && (
        <TwoFactorLoginDialog
          open={isTwoFactorOpen}
          onOpenChange={setIsTwoFactorOpen}
          config={twoFactorConfig}
          onSuccess={handle2FASuccess}
          onCancel={() => { setIsTwoFactorPending(false); setIsTwoFactorOpen(false); auth?.signOut(); }}
        />
      )}
    </div>
  );
}
