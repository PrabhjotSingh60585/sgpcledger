'use client';

import { useState, useEffect, useCallback } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useUser, useAuth, firestore } from '@/firebase';
import { doc, getDoc, query, collection, where, getDocs } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Building2, Eye, EyeOff, Lock, ArrowLeft, Landmark } from 'lucide-react';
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
import { Checkbox } from '@/components/ui/checkbox';
import { loadRememberedCredentials, handleRememberMeAndDeviceTrust } from '@/lib/remember-device-auth';
import type { UserProfile } from '@/lib/types';
import Link from 'next/link';
import { cn } from '@/lib/utils';

export default function PrincipalLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [trustDevice, setTrustDevice] = useState(true);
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

  useEffect(() => {
    const remembered = loadRememberedCredentials('principal');
    if (remembered.email) {
      setEmail(remembered.email);
      if (remembered.password) {
        setPassword(remembered.password);
      }
      setTrustDevice(remembered.trustDevice);
    }
  }, []);

  const refreshLockout = useCallback((e: string) => {
    setLockoutStatus(getLoginLockoutStatus(e));
  }, []);

  useEffect(() => {
    let active = true;
    const check = async () => {
      if (!loading && user && !isTwoFactorPending) {
        try {
          const snap = await getDoc(doc(firestore, 'users', user.uid));
          if (!active) return;
          if (snap.exists()) {
            const role = snap.data()?.role;
            if (role === 'principal') {
              router.push('/dashboard/principal');
            } else {
              await import('firebase/auth').then(({ signOut }) => signOut(auth!));
              toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This account is not a Principal account. Please use the correct login portal.' });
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

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const offRes = await verifyOfflineCredentials(cleanEmail, password);
      if (offRes.success && offRes.profile) {
        if (offRes.profile.role !== 'principal') {
          toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This is the Principal Login portal only.' });
          setIsSubmitting(false);
          return;
        }
        clearLoginLockout(cleanEmail);
        toast({ title: '⚡ Offline Login', description: 'Principal access granted via cached credentials.' });
        router.push('/dashboard/principal');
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
      let profile: any = null;
      if (firestore) {
        const snap = await getDoc(doc(firestore, 'users', uid));
        if (snap.exists()) profile = snap.data();
      }
      if (!profile) {
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        toast({ variant: 'destructive', title: 'Account Not Found', description: 'No Principal profile found for this account.' });
        setIsSubmitting(false);
        return;
      }
      if (profile.role !== 'principal') {
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        toast({ variant: 'destructive', title: '🚫 Wrong Login Portal', description: `This account is registered as "${profile.role}". Please use the correct login page.` });
        setIsSubmitting(false);
        return;
      }
      try {
        await cacheOfflineUserCredentials(cleanEmail, password, { uid, email: cleanEmail, role: profile.role, displayName: profile.displayName || profile.name, branchId: profile.branchId });
      } catch (_) {}
      if (profile.twoFactorEnabled) {
        setTwoFactorConfig({ email: cleanEmail, method: 'gmail_otp', totpSecret: profile.twoFactorSecret });
        setIsTwoFactorPending(true);
        setIsTwoFactorOpen(true);
        setIsSubmitting(false);
        return;
      }
      clearLoginLockout(cleanEmail);
      handleRememberMeAndDeviceTrust({
        portalKey: 'principal',
        email: cleanEmail,
        password,
        rememberMe,
        trustDevice,
      });
      toast({ title: 'Principal Login Successful ✅', description: `Welcome, ${profile.displayName || profile.name || cleanEmail}.` });
      router.push('/dashboard/principal');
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
    const e = (twoFactorConfig?.email || '').trim().toLowerCase();
    if (typeof window !== 'undefined') sessionStorage.setItem(`sgpc_2fa_passed_${e}`, 'true');
    setIsTwoFactorPending(false);
    setIsTwoFactorOpen(false);
    clearLoginLockout(e);
    toast({ title: '2FA Verified 🟢', description: 'Principal access granted.' });
    router.push('/dashboard/principal');
  };

  if (loading && !isTwoFactorPending) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#07172c]">
        <div className="flex flex-col items-center gap-4">
          <Logo />
          <p className="text-amber-400 text-sm font-medium animate-pulse">Verifying Principal credentials...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #020b18 0%, #071428 30%, #0a1f3e 60%, #071020 100%)' }}>

      {/* Animated grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#d97706_1px,transparent_1px),linear-gradient(to_bottom,#d97706_1px,transparent_1px)] bg-[size:60px_60px] opacity-[0.04] pointer-events-none" />

      {/* Glowing orbs — BRANCH = AMBER/GOLD */}
      <div className="absolute top-[-5%] left-[10%] w-[700px] h-[700px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(217,119,6,0.18) 0%, transparent 70%)' }} />
      <div className="absolute bottom-[-10%] right-[5%] w-[500px] h-[500px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(251,191,36,0.12) 0%, transparent 70%)' }} />
      <div className="absolute top-[40%] right-[25%] w-[300px] h-[300px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(245,158,11,0.08) 0%, transparent 70%)' }} />

      {/* Floating dots */}
      <div className="absolute top-[15%] left-[8%] w-2 h-2 rounded-full bg-amber-500/40 animate-pulse" />
      <div className="absolute top-[70%] left-[15%] w-1.5 h-1.5 rounded-full bg-amber-400/30 animate-pulse" style={{ animationDelay: '0.7s' }} />
      <div className="absolute top-[30%] right-[8%] w-2 h-2 rounded-full bg-amber-600/30 animate-pulse" style={{ animationDelay: '1.2s' }} />
      <div className="absolute bottom-[20%] right-[20%] w-1 h-1 rounded-full bg-yellow-400/50 animate-pulse" style={{ animationDelay: '0.4s' }} />

      {/* Diagonal accent lines */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-[30%] w-px h-full bg-gradient-to-b from-transparent via-amber-500/10 to-transparent" />
        <div className="absolute top-0 right-[30%] w-px h-full bg-gradient-to-b from-transparent via-amber-400/8 to-transparent" />
      </div>

      <div className="relative z-10 w-full max-w-[440px]">
        {/* Top Header: Official SGPC Logo + Portal Navigation */}
        <div className="flex items-center justify-between mb-6">
          <Link href="/" className="transition-transform hover:scale-[1.02]">
            <Logo size="sm" className="shadow-lg" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-amber-400 text-xs font-bold uppercase tracking-wider transition-all group"
          >
            <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-0.5 transition-transform" />
            <span>Portals</span>
          </Link>
        </div>

        {/* Card */}
        <div className="relative rounded-[28px] overflow-hidden shadow-2xl"
          style={{ background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(24px)', border: '1px solid rgba(217,119,6,0.2)', boxShadow: '0 0 60px rgba(217,119,6,0.08), 0 32px 64px rgba(0,0,0,0.5)' }}>

          {/* Top accent bar */}
          <div className="h-1 w-full bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-500" />

          <div className="p-8 pt-7">
            {/* Header */}
            <div className="flex flex-col items-center gap-4 mb-7">
              {/* Icon badge */}
              <div className="relative">
                <div className="absolute inset-0 rounded-2xl blur-xl opacity-60"
                  style={{ background: 'radial-gradient(circle, rgba(217,119,6,0.6) 0%, transparent 70%)' }} />
                <div className="relative w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg"
                  style={{ background: 'linear-gradient(135deg, rgba(217,119,6,0.3) 0%, rgba(251,191,36,0.15) 100%)', border: '1px solid rgba(217,119,6,0.4)' }}>
                  <Building2 className="h-8 w-8 text-amber-400" />
                </div>
              </div>

              <div className="text-center space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-400 text-[10px] font-black uppercase tracking-[2px]">
                  <Landmark className="h-3 w-3" />
                  <span>Branch Clearance Portal</span>
                </div>
                <h1 className="text-3xl font-black text-white tracking-tight">Branch Access</h1>
                <p className="text-white/40 text-xs font-semibold leading-relaxed">
                  Salary · Attendance · Advances · Fee Management
                </p>
              </div>
            </div>

            {/* Lockout warning */}
            {lockoutStatus.isLocked && (
              <div className="mb-6 flex items-start gap-3 p-4 rounded-2xl"
                style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)' }}>
                <Lock className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-black text-red-300 uppercase tracking-wider">Account Locked</p>
                  <p className="text-xs text-red-400/80 mt-0.5">Unlocks in <span className="font-black text-red-300">{formatTimer(lockoutStatus.remainingSeconds)}</span></p>
                </div>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-amber-500/70">Principal Email</Label>
                <Input
                  id="principal-email"
                  name="username"
                  type="email"
                  autoComplete="username"
                  placeholder="principal@sgpc.org"
                  value={email}
                  onChange={e => { setEmail(e.target.value); refreshLockout(e.target.value); }}
                  required
                  disabled={isSubmitting || lockoutStatus.isLocked}
                  className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium"
                  style={{ background: 'rgba(217,119,6,0.06)', border: '1px solid rgba(217,119,6,0.2)', outline: 'none' }}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-amber-500/70">Password</Label>
                <div className="relative">
                  <Input
                    id="principal-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    disabled={isSubmitting || lockoutStatus.isLocked}
                    className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium pr-12"
                    style={{ background: 'rgba(217,119,6,0.06)', border: '1px solid rgba(217,119,6,0.2)' }}
                  />
                  <button type="button" onClick={() => setShowPassword(p => !p)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-amber-400 transition-colors">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="principal-remember-me"
                    checked={rememberMe}
                    onCheckedChange={(checked) => setRememberMe(!!checked)}
                    className="border-amber-500/40 data-[state=checked]:bg-amber-500 data-[state=checked]:text-slate-950"
                  />
                  <label
                    htmlFor="principal-remember-me"
                    className="text-xs font-semibold text-white/80 cursor-pointer select-none"
                  >
                    Remember Email & Password on this device
                  </label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="principal-trust-device"
                    checked={trustDevice}
                    onCheckedChange={(checked) => setTrustDevice(!!checked)}
                    className="border-amber-500/40 data-[state=checked]:bg-amber-500 data-[state=checked]:text-slate-950"
                  />
                  <label
                    htmlFor="principal-trust-device"
                    className="text-xs font-semibold text-amber-300/90 cursor-pointer select-none flex items-center gap-1.5"
                  >
                    <span>🛡️ Trust this device</span>
                    <span className="text-[10px] text-white/40 font-normal">(Fast bypass & 90-day verification)</span>
                  </label>
                </div>
              </div>

              <div className="pt-2">
                <Button
                  id="principal-login-btn"
                  type="submit"
                  disabled={isSubmitting || lockoutStatus.isLocked || !email || !password}
                  className="w-full h-12 rounded-xl font-black text-sm uppercase tracking-wider text-slate-950 transition-all active:scale-[0.98]"
                  style={{ background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 50%, #b45309 100%)', boxShadow: '0 8px 32px rgba(217,119,6,0.35)' }}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                      Verifying...
                    </span>
                  ) : 'Sign In to Principal Portal'}
                </Button>
              </div>

              <div className="text-center">
                <button type="button" onClick={() => setIsResetDialogOpen(true)}
                  className="text-[11px] text-white/25 hover:text-amber-400 font-bold uppercase tracking-wider transition-colors">
                  Forgot Password? Reset via OTP
                </button>
              </div>
            </form>

            {/* Expanded portal directory */}
            <div className="mt-7 pt-6 space-y-3" style={{ borderTop: '1px solid rgba(217,119,6,0.12)' }}>
              <div className="flex items-center justify-between gap-3">
                <p className="text-[9px] font-black uppercase tracking-[3px] text-white/35">Other login options</p>
                <Link href="/login" className="text-[10px] font-bold text-amber-300/70 hover:text-amber-300">All portals ↗</Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { label: 'Admin / Auditor', href: '/login/admin', color: 'rgba(99,102,241,0.12)', border: 'rgba(99,102,241,0.25)', text: '#c7d2fe' },
                  { label: 'Branch', href: '/login/branch', color: 'rgba(245,158,11,0.10)', border: 'rgba(245,158,11,0.24)', text: '#fcd34d' },
                  { label: 'Staff', href: '/login/staff', color: 'rgba(16,185,129,0.10)', border: 'rgba(16,185,129,0.24)', text: '#6ee7b7' },
                  { label: 'Student / Parent', href: '/login/student', color: 'rgba(59,130,246,0.10)', border: 'rgba(59,130,246,0.24)', text: '#93c5fd' },
                  { label: 'Secretary Education', href: '/login/executive', color: 'rgba(20,184,166,0.10)', border: 'rgba(20,184,166,0.24)', text: '#5eead4' },
                  { label: 'Assistant Director', href: '/login/assistant-director', color: 'rgba(6,182,212,0.10)', border: 'rgba(6,182,212,0.24)', text: '#67e8f9' },
                  { label: 'Head Office', href: '/login/head-office', color: 'rgba(139,92,246,0.10)', border: 'rgba(139,92,246,0.24)', text: '#c4b5fd' },
                  { label: 'Public Website', href: '/', color: 'rgba(255,255,255,0.04)', border: 'rgba(255,255,255,0.12)', text: '#cbd5e1' },
                ].map((portal) => (
                  <Link key={portal.href} href={portal.href}
                    className="flex min-h-10 items-center justify-center rounded-xl px-2 py-2 text-center text-[9px] sm:text-[10px] font-black uppercase tracking-wide transition-colors hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 motion-reduce:transition-none"
                    style={{ background: portal.color, border: `1px solid ${portal.border}`, color: portal.text }}>
                    {portal.label}
                  </Link>
                ))}
              </div>
            </div>
            </div>
          </div>
        </div>

        <p className="text-center text-[9px] text-white/15 font-bold uppercase tracking-[3px] mt-6">
          SGPC LedgerLink ERP · Principal Review & Approvals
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
