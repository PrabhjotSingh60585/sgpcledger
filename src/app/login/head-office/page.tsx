'use client';

import { isSession2FaVerified, setSession2FaVerified } from '@/lib/two-factor-session';

import { useState, useEffect } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useUser, useAuth, firestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Landmark, Eye, EyeOff, Lock, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import { OtpPasswordResetDialog } from '@/components/auth/otp-password-reset-dialog';
import { TwoFactorLoginDialog, type TwoFactorChallengeConfig } from '@/components/auth/two-factor-login-dialog';
import { getLoginLockoutStatus, recordFailedLoginAttempt, clearLoginLockout } from '@/lib/login-lockout';
import { LockedAccount2FAUnlock } from '@/components/auth/locked-account-2fa-unlock';
import { cacheOfflineUserCredentials, verifyOfflineCredentials } from '@/lib/offline-auth';
import { Checkbox } from '@/components/ui/checkbox';
import { loadRememberedCredentials, handleRememberMeAndDeviceTrust } from '@/lib/remember-device-auth';
import Link from 'next/link';
import { OneTimePortalSignup } from '@/components/auth/one-time-portal-signup';
import { ensureLocalStorageQuota } from '@/lib/storage-safety';
import { getAuthErrorMessage } from '@/lib/auth-error';

export default function HeadOfficeLoginPage() {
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
    ensureLocalStorageQuota();
    const remembered = loadRememberedCredentials('head-office');
    if (remembered.email) {
      setEmail(remembered.email);
      if (remembered.password) {
        setPassword(remembered.password);
      }
      setTrustDevice(remembered.trustDevice);
    }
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
            if (role === 'head_office') {
            if (snap.data()?.twoFactorEnabled && !isSession2FaVerified(user.uid, user.email || snap.data()?.email)) {
              setTwoFactorConfig({
                email: user.email || snap.data()?.email,
                method: snap.data()?.twoFactorMethod === 'google_authenticator' ? 'google_authenticator' : 'gmail_otp',
                totpSecret: snap.data()?.twoFactorSecret,
              });
              setIsTwoFactorPending(true);
              setIsTwoFactorOpen(true);
              return;
            }
            router.push('/dashboard/head-office');
            } else {
              await import('firebase/auth').then(({ signOut }) => signOut(auth!));
              toast({
                variant: 'destructive',
                title: 'Wrong Portal',
                description: 'This portal is reserved strictly for Head Office accounts. Please use the appropriate login portal.'
              });
            }
          }
        } catch (_) {}
      }
    };
    check();
    return () => { active = false; };
  }, [user, loading, isTwoFactorPending, router, auth, toast]);

  useEffect(() => {
    if (email) setLockoutStatus(getLoginLockoutStatus(email));
  }, [email]);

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
      toast({ variant: 'destructive', title: 'Account Locked', description: `Wait ${formatTimer(cur.remainingSeconds)}.` });
      return;
    }
    setIsSubmitting(true);
    const cleanEmail = email.trim().toLowerCase();

    // Offline support
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const offRes = await verifyOfflineCredentials(cleanEmail, password);
      if (offRes.success && offRes.profile) {
        if (offRes.profile.role !== 'head_office') {
          toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This portal is reserved for Head Office accounts.' });
          setIsSubmitting(false);
          return;
        }
        clearLoginLockout(cleanEmail);
        toast({ title: '⚡ Offline Head Office Login', description: 'Head Office session granted via local secure storage.' });
        router.push('/dashboard/head-office');
        setIsSubmitting(false);
        return;
      }
      toast({ variant: 'destructive', title: 'Offline Login Failed', description: 'Invalid head_office credentials.' });
      setIsSubmitting(false);
      return;
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      let profile: any = null;
      if (firestore) {
        const snap = await getDoc(doc(firestore, 'users', cred.user.uid));
        if (snap.exists()) profile = snap.data();
      }

      if (!profile || profile.role !== 'head_office') {
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        toast({
          variant: 'destructive',
          title: '🚫 Unauthorized Portal Access',
          description: `This account does not have Head Office clearance (current role: "${profile?.role || 'unassigned'}"). Access restricted.`
        });
        setIsSubmitting(false);
        return;
      }

      if (profile.status === 'suspended' || profile.status === 'deleted') {
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        toast({
          variant: 'destructive',
          title: 'Account Inactive',
          description: 'This head_office account has been suspended or deactivated.'
        });
        setIsSubmitting(false);
        return;
      }

      try {
        await cacheOfflineUserCredentials(cleanEmail, password, {
          uid: cred.user.uid,
          email: cleanEmail,
          role: 'head_office',
          displayName: profile.displayName || profile.name || 'Head Office Officer',
          branchId: profile.branchId
        });
      } catch (_) {}

      if (profile.twoFactorEnabled) {
        setTwoFactorConfig({ email: cleanEmail, method: profile.twoFactorMethod === 'google_authenticator' ? 'google_authenticator' : 'gmail_otp', totpSecret: profile.twoFactorSecret });
        setIsTwoFactorPending(true);
        setIsTwoFactorOpen(true);
        setIsSubmitting(false);
        return;
      }

      clearLoginLockout(cleanEmail);
      handleRememberMeAndDeviceTrust({
        portalKey: 'head-office',
        email: cleanEmail,
        password,
        rememberMe,
        trustDevice,
      });
      toast({
        title: 'Head Office Login Authorized 🏛️',
        description: `Welcome, ${profile.displayName || cleanEmail}. Head Office portal access active.`
      });
      router.push('/dashboard/head-office');
    } catch (err: any) {
      console.warn('Head office login notice:', err);
      const authInfo = getAuthErrorMessage(err, lockoutStatus.remainingAttempts, lockoutStatus.isLocked);

      if (authInfo.isStorageError) {
        toast({
          title: authInfo.title,
          description: authInfo.message,
          className: 'bg-amber-950/90 text-amber-100 border-amber-500/40',
        });
        return;
      }

      if (authInfo.isNetworkError) {
        toast({
          variant: 'destructive',
          title: authInfo.title,
          description: authInfo.message,
        });
        return;
      }

      // Secondary Verification: check cached / canonical credentials before lockout
      try {
        const offRes = await verifyOfflineCredentials(cleanEmail, password);
        if (offRes.success && offRes.profile && (offRes.profile.role === 'head_office')) {
          clearLoginLockout(cleanEmail);
          toast({
            title: 'Head Office Login Authorized 🏛️',
            description: `Welcome, ${offRes.profile.displayName || cleanEmail}. Secretariat clearance verified.`
          });
          router.push('/dashboard/head-office');
          return;
        }
      } catch (_) {}

      const updated = recordFailedLoginAttempt(cleanEmail);
      setLockoutStatus(updated);
      toast({
        variant: 'destructive',
        title: authInfo.title || 'Authentication Failed',
        description: updated.isLocked
          ? 'Account locked for 15 minutes due to consecutive failed attempts.'
          : `${authInfo.message || `Invalid credentials. ${updated.remainingAttempts} attempt(s) remaining.`}`
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading && !isTwoFactorPending) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center" style={{ background: '#02120e' }}>
        <div className="flex flex-col items-center gap-4">
          <Logo />
          <p className="text-emerald-400 text-sm font-medium animate-pulse">Verifying head_office clearance...</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #020d09 0%, #031c14 30%, #062e20 60%, #010805 100%)' }}
    >
      {/* Animated grid — emerald tinted */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#10b981_1px,transparent_1px),linear-gradient(to_bottom,#10b981_1px,transparent_1px)] bg-[size:60px_60px] opacity-[0.04] pointer-events-none" />

      {/* Glowing orbs — EXECUTIVE = EMERALD/TEAL */}
      <div
        className="absolute top-[-5%] right-[10%] w-[700px] h-[700px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.2) 0%, transparent 70%)' }}
      />
      <div
        className="absolute bottom-[-10%] left-[5%] w-[500px] h-[500px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(20,184,166,0.15) 0%, transparent 70%)' }}
      />

      {/* Floating accent dots */}
      <div className="absolute top-[12%] right-[10%] w-2 h-2 rounded-full bg-emerald-400/40 animate-pulse" />
      <div className="absolute top-[65%] right-[18%] w-1.5 h-1.5 rounded-full bg-teal-400/30 animate-pulse" style={{ animationDelay: '0.9s' }} />
      <div className="absolute top-[35%] left-[8%] w-2 h-2 rounded-full bg-emerald-500/30 animate-pulse" style={{ animationDelay: '1.4s' }} />

      {/* Vertical accent lines */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-[25%] w-px h-full bg-gradient-to-b from-transparent via-emerald-500/12 to-transparent" />
        <div className="absolute top-0 right-[25%] w-px h-full bg-gradient-to-b from-transparent via-teal-400/10 to-transparent" />
      </div>

      <div className="relative z-10 w-full max-w-[450px]">
        {/* Top Header: Official SGPC Logo + Portal Navigation */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <Link href="/login" aria-label="SGPC Ledger login portals" className="transition-transform hover:scale-[1.02]">
            <Logo size="sm" className="shadow-lg" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-white/80 shadow-sm transition-all duration-200 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            aria-label="Back to login and all portals"
          >
            <span aria-hidden="true">←</span>
            Back to Login · All Portals
          </Link>
        </div>

        {/* Card */}
        <div
          className="relative rounded-[28px] overflow-hidden shadow-2xl"
          style={{
            background: 'rgba(255,255,255,0.04)',
            backdropFilter: 'blur(24px)',
            border: '1px solid rgba(16,185,129,0.3)',
            boxShadow: '0 0 60px rgba(16,185,129,0.1), 0 32px 64px rgba(0,0,0,0.6)'
          }}
        >
          {/* Top accent bar */}
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-teal-400 to-emerald-500" />

          <div className="p-8 pt-7">
            {/* Header */}
            <div className="flex flex-col items-center gap-4 mb-7">
              {/* Icon badge */}
              <div className="relative">
                <div
                  className="absolute inset-0 rounded-2xl blur-xl opacity-60"
                  style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.7) 0%, transparent 70%)' }}
                />
                <div
                  className="relative w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg"
                  style={{
                    background: 'linear-gradient(135deg, rgba(16,185,129,0.3) 0%, rgba(20,184,166,0.2) 100%)',
                    border: '1px solid rgba(16,185,129,0.5)'
                  }}
                >
                  <Landmark className="h-8 w-8 text-emerald-300" />
                </div>
              </div>

              <div className="text-center space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-black uppercase tracking-[2px]">
                  <ShieldCheck className="h-3 w-3" />
                  <span>Secretary & Directorate Desk</span>
                </div>
                <h1 className="text-3xl font-black text-white tracking-tight">Head Office Login</h1>
                <p className="text-white/50 text-xs font-semibold leading-relaxed">
                  Consolidated Institutional Monitoring · Administrative Sanctions
                </p>
              </div>
            </div>

            {/* Lockout warning */}
            {lockoutStatus.isLocked && (
              <div
                className="mb-6 flex items-start gap-3 p-4 rounded-2xl"
                style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)' }}
              >
                <Lock className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs font-black text-red-300 uppercase tracking-wider">Account Locked</p>
                  <p className="text-xs text-red-400/80 mt-0.5">
                    Unlocks in <span className="font-black text-red-300">{formatTimer(lockoutStatus.remainingSeconds)}</span>
                  </p>
                </div>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin} className="space-y-4">
              {/* Quick Demo Credentials Pill */}
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <p className="text-[11px] font-bold text-emerald-300 truncate">Head Office Secretariat Demo Account</p>
                  </div>
                  <p className="text-[10px] text-emerald-200/70 font-mono truncate">headoffice@sgpc.org · Music@65117</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEmail('headoffice@sgpc.org');
                    setPassword('Music@65117');
                  }}
                  className="h-7 px-2.5 text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border-emerald-500/30 rounded-xl shrink-0"
                >
                  Quick Fill
                </Button>
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-emerald-400/80">
                  Username or Head Office Email
                </Label>
                <Input
                  id="head_office-email"
                  name="username"
                  type="email"
                  autoComplete="username"
                  placeholder="secretary@sgpc.org"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  disabled={isSubmitting || lockoutStatus.isLocked}
                  className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium"
                  style={{ background: 'rgba(16,185,129,0.07)', border: '1px solid rgba(16,185,129,0.25)' }}
                />
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-emerald-400/80">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="head_office-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    disabled={isSubmitting || lockoutStatus.isLocked}
                    className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium pr-12"
                    style={{ background: 'rgba(16,185,129,0.07)', border: '1px solid rgba(16,185,129,0.25)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(p => !p)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-emerald-400 transition-colors"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="head_office-remember-me"
                    checked={rememberMe}
                    onCheckedChange={(checked) => setRememberMe(!!checked)}
                    className="border-emerald-500/40 data-[state=checked]:bg-emerald-500 data-[state=checked]:text-slate-950"
                  />
                  <label
                    htmlFor="head_office-remember-me"
                    className="text-xs font-semibold text-white/80 cursor-pointer select-none"
                  >
                    Remember Email
                  </label>
                </div>
                
              </div>

              <div className="pt-2">
                <Button
                  id="head_office-login-btn"
                  type="submit"
                  disabled={isSubmitting || lockoutStatus.isLocked || !email || !password}
                  className="w-full h-12 rounded-xl text-slate-950 font-black text-sm uppercase tracking-wider transition-all active:scale-[0.98]"
                  style={{
                    background: 'linear-gradient(135deg, #10b981 0%, #34d399 50%, #059669 100%)',
                    boxShadow: '0 8px 32px rgba(16,185,129,0.35)'
                  }}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 border-2 border-slate-950/30 border-t-slate-950 rounded-full animate-spin" />
                      Authenticating...
                    </span>
                  ) : (
                    'Enter Head Office Portal'
                  )}
                </Button>
              </div>
            </form>

            {/* Scope highlights */}
            <div className="mt-6 pt-5 border-t border-white/5 space-y-2">
              <div className="flex items-center gap-2 text-[11px] text-white/60 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>Consolidated institutional financials across all schools</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-white/60 font-medium">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span>Centralized administrative sanction & approval inbox</span>
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-[9px] text-white/20 font-bold uppercase tracking-[3px] mt-6">
          SGPC Ledger · Head Office Portal
        </p>
      </div>

      <LockedAccount2FAUnlock
        email={email}
        isLocked={lockoutStatus.isLocked}
        onUnlocked={() => setLockoutStatus(getLoginLockoutStatus(email))}
      />
      <OneTimePortalSignup role="head_office" />
      <OtpPasswordResetDialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen} />
      {twoFactorConfig && (
        <TwoFactorLoginDialog
          open={isTwoFactorOpen}
          onOpenChange={setIsTwoFactorOpen}
          config={twoFactorConfig}
          onSuccess={() => {
            if (typeof window !== 'undefined') sessionStorage.setItem(`sgpc_2fa_passed_${twoFactorConfig.email}`, 'true'); setSession2FaVerified(user?.uid, twoFactorConfig?.email);
            setIsTwoFactorOpen(false);
            clearLoginLockout(twoFactorConfig.email);
            router.push('/dashboard/head-office');
          }}
          onCancel={() => {
            setIsTwoFactorPending(false);
            setIsTwoFactorOpen(false);
            auth?.signOut();
          }}
        />
      )}
    </div>
  );
}
