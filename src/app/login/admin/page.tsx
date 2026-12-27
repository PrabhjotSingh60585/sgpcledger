'use client';

import { isSession2FaVerified, setSession2FaVerified } from '@/lib/two-factor-session';

import { useState, useEffect, useCallback } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useUser, useAuth, firestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Eye, EyeOff, Lock } from 'lucide-react';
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
import { loadRememberedCredentials, handleRememberMeAndDeviceTrust } from '@/lib/remember-device-auth';
import { Checkbox } from '@/components/ui/checkbox';
import { ensureLocalStorageQuota } from '@/lib/storage-safety';
import { getAuthErrorMessage } from '@/lib/auth-error';
import Link from 'next/link';
import '@/app/login/portal-gallery.css';

export default function AdminLoginPage() {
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
    let active = true;
    const check = async () => {
      if (!loading && user && !isTwoFactorPending) {
        try {
          const snap = await getDoc(doc(firestore, 'users', user.uid));
          if (!active) return;
          if (snap.exists()) {
            const role = snap.data()?.role;
            if (role === 'admin') {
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
            router.push('/dashboard');
            } else {
              await import('firebase/auth').then(({ signOut }) => signOut(auth!));
              toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This account is not an Admin account. Please use the correct login portal.' });
            }
          }
        } catch (_) {}
      }
    };
    check();
    return () => { active = false; };
  }, [user, loading, isTwoFactorPending, router, auth, toast]);

  // Load saved credentials & trust on device
  useEffect(() => {
    const creds = loadRememberedCredentials('admin');
    if (creds.email) {
      setEmail(creds.email);
      if (creds.password) setPassword(creds.password);
      setRememberMe(creds.rememberMe);
      setTrustDevice(creds.trustDevice);
    }
  }, []);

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

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const offRes = await verifyOfflineCredentials(cleanEmail, password);
      if (offRes.success && offRes.profile) {
        if (offRes.profile.role !== 'admin') {
          toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This is the Auditor Portal only.' });
          setIsSubmitting(false);
          return;
        }
        clearLoginLockout(cleanEmail);
        toast({ title: '⚡ Offline Auditor Portal', description: 'Auditor access granted via cached credentials.' });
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
      let profile: any = null;
      if (firestore) {
        const snap = await getDoc(doc(firestore, 'users', cred.user.uid));
        if (snap.exists()) profile = snap.data();
      }
      if (!profile || profile.role !== 'admin') {
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        toast({ variant: 'destructive', title: '🚫 Wrong Login Portal', description: `This account role is "${profile?.role || 'unknown'}". Please use the correct portal.` });
        setIsSubmitting(false);
        return;
      }
      try {
        await cacheOfflineUserCredentials(cleanEmail, password, { uid: cred.user.uid, email: cleanEmail, role: 'admin', displayName: profile.displayName || profile.name, branchId: profile.branchId });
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
        portalKey: 'admin',
        email: cleanEmail,
        password,
        rememberMe,
        trustDevice,
      });
      toast({ title: 'Auditor Login Successful ✅', description: `Welcome, ${profile.displayName || cleanEmail}. Auditor clearance granted.` });
      router.push('/dashboard');
    } catch (err: unknown) {
      console.warn('Admin login notice:', err);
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
        const offRes = await verifyOfflineCredentials(cleanEmail, password);
        if (offRes.success && offRes.profile && offRes.profile.role === 'admin') {
          clearLoginLockout(cleanEmail);
          toast({ title: '⚡ Offline Admin Login', description: 'Auditor access granted via cached credentials.' });
          router.push('/dashboard');
          return;
        }
        toast({
          variant: 'destructive',
          title: authInfo.title,
          description: authInfo.message,
        });
        return;
      }

      const updated = recordFailedLoginAttempt(cleanEmail);
      setLockoutStatus(updated);
      toast({
        variant: 'destructive',
        title: authInfo.title || 'Login Failed',
        description: updated.isLocked
          ? 'Account locked for 15 minutes.'
          : `${authInfo.message || `Invalid credentials. ${updated.remainingAttempts} attempt(s) remaining.`}`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading && !isTwoFactorPending) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center" style={{ background: '#07091e' }}>
        <div className="flex flex-col items-center gap-4"><Logo /><p className="text-indigo-400 text-sm font-medium animate-pulse">Verifying admin credentials...</p></div>
      </div>
    );
  }

  return (
    <div data-portal-login="true" className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-x-hidden overflow-y-auto"
      style={{ background: 'linear-gradient(135deg, #03040f 0%, #070b24 30%, #0d1240 60%, #060814 100%)' }}>

      <div className="sgpc-auth-orbital-stage" aria-hidden="true">
        <div className="sgpc-login-3d-ring" />
        <div className="sgpc-login-3d-ring is-secondary" />
      </div>
      {/* Animated grid — indigo tinted */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#6366f1_1px,transparent_1px),linear-gradient(to_bottom,#6366f1_1px,transparent_1px)] bg-[size:60px_60px] opacity-[0.04] pointer-events-none" />

      {/* Glowing orbs — ADMIN = INDIGO/VIOLET */}
      <div className="absolute top-[-5%] right-[10%] w-[700px] h-[700px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.2) 0%, transparent 70%)' }} />
      <div className="absolute bottom-[-10%] left-[5%] w-[500px] h-[500px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.15) 0%, transparent 70%)' }} />
      <div className="absolute top-[50%] left-[40%] w-[400px] h-[400px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(79,70,229,0.1) 0%, transparent 70%)' }} />

      {/* Floating dots */}
      <div className="absolute top-[12%] right-[10%] w-2 h-2 rounded-full bg-indigo-400/40 animate-pulse" />
      <div className="absolute top-[65%] right-[18%] w-1.5 h-1.5 rounded-full bg-violet-400/30 animate-pulse" style={{ animationDelay: '0.9s' }} />
      <div className="absolute top-[35%] left-[8%] w-2 h-2 rounded-full bg-indigo-500/30 animate-pulse" style={{ animationDelay: '1.4s' }} />
      <div className="absolute bottom-[22%] left-[25%] w-1 h-1 rounded-full bg-purple-400/50 animate-pulse" style={{ animationDelay: '0.5s' }} />

      {/* Vertical accent lines */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-[25%] w-px h-full bg-gradient-to-b from-transparent via-indigo-500/12 to-transparent" />
        <div className="absolute top-0 right-[25%] w-px h-full bg-gradient-to-b from-transparent via-violet-400/10 to-transparent" />
      </div>

      <div className="relative z-10 w-full max-w-[560px]">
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
        <div className="sgpc-login-card relative rounded-[28px] overflow-hidden shadow-2xl"
          style={{ background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(24px)', border: '1px solid rgba(99,102,241,0.25)', boxShadow: '0 0 60px rgba(99,102,241,0.1), 0 32px 64px rgba(0,0,0,0.6)' }}>

          {/* Top accent bar */}
          <div className="h-1 w-full bg-gradient-to-r from-indigo-700 via-violet-500 to-indigo-600" />

          <div className="p-8 pt-7">
            {/* Header */}
            <div className="flex flex-col items-center gap-4 mb-7">
              {/* Icon badge */}
              <div className="relative">
                <div className="absolute inset-0 rounded-2xl blur-xl opacity-60"
                  style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.7) 0%, transparent 70%)' }} />
                <div className="relative w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg"
                  style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.3) 0%, rgba(139,92,246,0.2) 100%)', border: '1px solid rgba(99,102,241,0.5)' }}>
                  <ShieldCheck className="h-8 w-8 text-indigo-300" />
                </div>
              </div>

              <div className="text-center space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 text-indigo-400 text-[10px] font-black uppercase tracking-[2px]">
                  <ShieldCheck className="h-3 w-3" />
                  <span>Auditor Portal</span>
                </div>
                <h1 className="text-3xl font-black text-white tracking-tight">Auditor Login</h1>
                <p className="text-white/40 text-xs font-semibold leading-relaxed">
                  Verify Branch Data · Manage Users · Audit All Modules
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
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-indigo-400/70">Admin Email</Label>
                <Input
                  id="admin-email"
                  name="username"
                  type="email"
                  autoComplete="username"
                  placeholder="admin@sgpcledger.org"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  disabled={isSubmitting || lockoutStatus.isLocked}
                  className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium"
                  style={{ background: 'rgba(99,102,241,0.07)', border: '1px solid rgba(99,102,241,0.22)' }}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-indigo-400/70">Password</Label>
                <div className="relative">
                  <Input
                    id="admin-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    disabled={isSubmitting || lockoutStatus.isLocked}
                    className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium pr-12"
                    style={{ background: 'rgba(99,102,241,0.07)', border: '1px solid rgba(99,102,241,0.22)' }}
                  />
                  <button type="button" onClick={() => setShowPassword(p => !p)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-indigo-400 transition-colors">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Remember ID & Trust Device Options */}
              <div className="flex flex-col gap-2 pt-1 pb-1">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <Checkbox
                    id="admin-remember-me"
                    checked={rememberMe}
                    onCheckedChange={(c) => setRememberMe(Boolean(c))}
                    className="border-indigo-400/40 data-[state=checked]:bg-indigo-600 data-[state=checked]:border-indigo-600 rounded-md"
                  />
                  <span className="text-[11px] font-bold text-white/70 hover:text-white transition-colors">
                    Remember Admin Email
                  </span>
                </label>

                
              </div>

              <div className="pt-2">
                <Button
                  id="admin-login-btn"
                  type="submit"
                  disabled={isSubmitting || lockoutStatus.isLocked || !email || !password}
                  className="w-full h-12 rounded-xl text-white font-black text-sm uppercase tracking-wider transition-all active:scale-[0.98]"
                  style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 50%, #7c3aed 100%)', boxShadow: '0 8px 32px rgba(99,102,241,0.4)' }}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Verifying...
                    </span>
                  ) : 'Sign In to Auditor Portal'}
                </Button>
              </div>

              <div className="text-center">
                <button type="button" onClick={() => setIsResetDialogOpen(true)}
                  className="text-[11px] text-white/25 hover:text-indigo-400 font-bold uppercase tracking-wider transition-colors">
                  Forgot Password? Reset via OTP
                </button>
              </div>
            </form>

          </div>
        </div>

        <p className="text-center text-[9px] text-white/15 font-bold uppercase tracking-[3px] mt-6">
          SGPC Ledger · Auditor Portal
        </p>
      </div>

      <LockedAccount2FAUnlock
        email={email}
        isLocked={lockoutStatus.isLocked}
        onUnlocked={() => setLockoutStatus(getLoginLockoutStatus(email))}
      />
      <OtpPasswordResetDialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen} />
      {twoFactorConfig && (
        <TwoFactorLoginDialog open={isTwoFactorOpen} onOpenChange={setIsTwoFactorOpen} config={twoFactorConfig}
          onSuccess={() => { if (typeof window !== 'undefined') sessionStorage.setItem(`sgpc_2fa_passed_${twoFactorConfig.email}`, 'true'); setSession2FaVerified(user?.uid, twoFactorConfig?.email); setIsTwoFactorOpen(false); clearLoginLockout(twoFactorConfig.email); router.push('/dashboard'); }}
          onCancel={() => { setIsTwoFactorPending(false); setIsTwoFactorOpen(false); auth?.signOut(); }}
        />
      )}
    </div>
  );
}
