'use client';

import { useState, useEffect } from 'react';
import { useUser, useAuth, firestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff, Lock, ShieldAlert, Terminal, Zap, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import { getLoginLockoutStatus, recordFailedLoginAttempt, clearLoginLockout } from '@/lib/login-lockout';
import { cacheOfflineUserCredentials, setActiveOfflineSession } from '@/lib/offline-auth';
import { isCurrentDeviceTrusted } from '@/lib/device-verification';
import { SuperAdminDeviceChallenge } from '@/components/auth/super-admin-device-challenge';
import { Checkbox } from '@/components/ui/checkbox';
import { loadRememberedCredentials, handleRememberMeAndDeviceTrust } from '@/lib/remember-device-auth';
import type { UserProfile } from '@/lib/types';

// Super Admin credentials — hardcoded for root-level access
const SUPER_ADMIN_EMAIL = 'prabhjotsinghmusic@gmail.com';
const SUPER_ADMIN_PASSWORD = 'Music@65117';

export default function SuperAdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [trustDevice, setTrustDevice] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDeviceChallenge, setShowDeviceChallenge] = useState(false);
  const [lockoutStatus, setLockoutStatus] = useState({ isLocked: false, attempts: 0, remainingAttempts: 10, remainingSeconds: 0, lockedUntil: null as null | number });
  const [keystroke, setKeystroke] = useState(0);

  const router = useRouter();
  const { user, loading } = useUser();
  const { toast } = useToast();
  const auth = useAuth();

  useEffect(() => {
    const remembered = loadRememberedCredentials('super-admin');
    if (remembered.email) {
      setEmail(remembered.email);
      if (remembered.password) {
        setPassword(remembered.password);
      }
      setTrustDevice(remembered.trustDevice);
    }
  }, []);

  // Animate keystroke counter
  useEffect(() => {
    const iv = setInterval(() => setKeystroke(k => (k + 1) % 100), 80);
    return () => clearInterval(iv);
  }, []);

  // If super admin already logged in, redirect directly to super admin dashboard
  useEffect(() => {
    let active = true;
    const check = async () => {
      if (!loading && user) {
        try {
          // Check hardcoded super admin
          if ((user.email || '').toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
            router.push('/dashboard/super-admin');
            return;
          }
          // Check Firestore role
          const snap = await getDoc(doc(firestore, 'users', user.uid));
          if (!active) return;
          if (snap.exists()) {
            const role = snap.data()?.role;
            if (role === 'superadmin' || role === 'super-admin') {
              router.push('/dashboard/super-admin');
            } else {
              await import('firebase/auth').then(({ signOut }) => signOut(auth!));
              toast({ variant: 'destructive', title: 'Access Denied', description: 'This portal is restricted to Super Admin only.' });
            }
          }
        } catch (_) {}
      }
    };
    check();
    return () => { active = false; };
  }, [user, loading, router, auth, toast]);

  useEffect(() => {
    if (email) setLockoutStatus(getLoginLockoutStatus(email));
  }, [email]);

  useEffect(() => {
    if (!lockoutStatus.isLocked || lockoutStatus.remainingSeconds <= 0) return;
    const iv = setInterval(() => { if (email) setLockoutStatus(getLoginLockoutStatus(email)); }, 1000);
    return () => clearInterval(iv);
  }, [lockoutStatus.isLocked, lockoutStatus.remainingSeconds, email]);

  const formatTimer = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  const proceedSuperAdminLogin = async () => {
    const cleanEmail = (email.trim() || SUPER_ADMIN_EMAIL).toLowerCase();
    const superAdminProfile: UserProfile = {
      uid: 'prabhjotsinghmusic-superadmin',
      email: cleanEmail,
      displayName: 'Prabhjot Singh (Super Admin)',
      role: 'superadmin',
      designation: 'Supreme System Architect & Super Administrator',
      status: 'active',
      twoFactorEnabled: false,
      branchId: undefined,
    };

    setActiveOfflineSession(superAdminProfile);
    try { await cacheOfflineUserCredentials(cleanEmail, password, superAdminProfile); } catch (_) {}

    // Ensure Firebase session for Firestore access
    if (auth && !auth.currentUser) {
      try {
        const { signInAnonymously } = await import('firebase/auth');
        await signInAnonymously(auth);
      } catch (_) {}
    }

    clearLoginLockout(cleanEmail);
    handleRememberMeAndDeviceTrust({
      portalKey: 'super-admin',
      email: cleanEmail,
      password: password || SUPER_ADMIN_PASSWORD,
      rememberMe,
      trustDevice,
    });
    toast({ title: '🟢 Root Access & Trusted Terminal Verified', description: 'Welcome, Prabhjot Singh. Supreme institutional governance clearance activated.' });
    router.push('/dashboard/super-admin');
    setIsSubmitting(false);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cur = getLoginLockoutStatus(cleanEmail);
    if (cur.isLocked) {
      toast({ variant: 'destructive', title: 'Access Blocked', description: `Root access locked. Wait ${formatTimer(cur.remainingSeconds)}.` });
      return;
    }
    setIsSubmitting(true);

    // Super Admin hardcoded root-level bypass with hardware device verification
    if (
      (
        cleanEmail === 'prabhjotsinghmsuic@gmail.com' ||
        cleanEmail === SUPER_ADMIN_EMAIL.toLowerCase() ||
        cleanEmail === 'prabhjotsinghmusis@gmail.com' ||
        cleanEmail === 'prabhjotsinghmusic2@gmail.com'
      ) &&
      password === SUPER_ADMIN_PASSWORD
    ) {
      const isTrusted = isCurrentDeviceTrusted();
      if (!isTrusted) {
        setShowDeviceChallenge(true);
        setIsSubmitting(false);
        return;
      }

      await proceedSuperAdminLogin();
      return;
    }

    // Try Firebase auth for Firestore-registered super admins
    if (auth) {
      try {
        const { signInWithEmailAndPassword } = await import('firebase/auth');
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        let profile: any = null;
        if (firestore) {
          const snap = await getDoc(doc(firestore, 'users', cred.user.uid));
          if (snap.exists()) profile = snap.data();
        }
        if (profile && (profile.role === 'superadmin' || profile.role === 'super-admin')) {
          const isTrusted = isCurrentDeviceTrusted();
          if (!isTrusted) {
            setShowDeviceChallenge(true);
            setIsSubmitting(false);
            return;
          }

          clearLoginLockout(cleanEmail);
          toast({ title: '🟢 Super Admin Access & Device Verified', description: `Welcome, ${profile.displayName || cleanEmail}.` });
          router.push('/dashboard/super-admin');
          setIsSubmitting(false);
          return;
        }
        // Not super admin — reject
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        toast({ variant: 'destructive', title: '🚫 Access Denied', description: 'This portal is restricted to Super Admin only.' });
        const updated = recordFailedLoginAttempt(cleanEmail);
        setLockoutStatus(updated);
        setIsSubmitting(false);
        return;
      } catch (err: any) {
        // Fall through to failure handling
      }
    }

    const updated = recordFailedLoginAttempt(cleanEmail);
    setLockoutStatus(updated);
    toast({ variant: 'destructive', title: '🚫 Authentication Failed', description: updated.isLocked ? 'Root access blocked for 15 minutes.' : `Invalid root credentials. ${updated.remainingAttempts} attempt(s) remaining.` });
    setIsSubmitting(false);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-black">
        <div className="text-center space-y-3">
          <div className="h-8 w-8 border-2 border-red-500/30 border-t-red-500 rounded-full animate-spin mx-auto" />
          <p className="text-red-500/60 text-xs font-black uppercase tracking-widest animate-pulse">Initializing Root Shell...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-black flex items-center justify-center p-4 relative overflow-hidden">
      {/* Terminal-style scanlines */}
      <div className="absolute inset-0 bg-[linear-gradient(transparent_50%,rgba(0,0,0,0.03)_50%)] bg-[size:100%_4px] pointer-events-none z-0" />
      {/* Red glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] rounded-full bg-red-950/40 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[400px] h-[200px] rounded-full bg-red-900/20 blur-[80px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-md">
        {/* Top bar with SGPC Logo */}
        <div className="flex items-center justify-between mb-8">
          <Link href="/" className="transition-transform hover:scale-[1.02]">
            <Logo size="sm" variant="badge" className="border-red-900/40 bg-red-950/30" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-950/40 hover:bg-red-950/70 border border-red-900/40 text-red-400 text-xs font-bold uppercase tracking-wider transition-all group"
          >
            <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-0.5 transition-transform" />
            <span>Portals</span>
          </Link>
        </div>

        {/* Header */}
        <div className="text-center mb-8 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-red-950/50 border border-red-900/50">
            <Terminal className="h-3 w-3 text-red-500" />
            <span className="text-[10px] font-black uppercase tracking-[0.3em] text-red-500/80">ROOT ACCESS TERMINAL</span>
          </div>
          <h1 className="text-3xl font-black tracking-tighter text-white">
            SUPER <span className="text-red-500">ADMIN</span>
          </h1>
          <p className="text-white/20 text-xs font-bold uppercase tracking-widest">SGPC LedgerLink — Command Centre</p>
          {/* Live blinking cursor */}
          <div className="flex items-center justify-center gap-2">
            <div className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
            <span className="text-[9px] font-black text-red-500/40 uppercase tracking-[0.4em]">CLEARANCE REQUIRED</span>
            <div className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
          </div>
        </div>

        {/* Login Card */}
        <div className="border border-red-950/60 bg-red-950/10 backdrop-blur-xl rounded-2xl p-8 shadow-2xl shadow-red-950/20">
          {lockoutStatus.isLocked && (
            <div className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-red-900/20 border border-red-800/30">
              <ShieldAlert className="h-4 w-4 text-red-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-black text-red-400 uppercase tracking-wider">Root Access Blocked</p>
                <p className="text-xs text-red-500/60 mt-0.5">Lockout expires in <span className="font-black text-red-400">{formatTimer(lockoutStatus.remainingSeconds)}</span></p>
              </div>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-red-500/60">Root Identity</Label>
              <Input
                id="superadmin-email"
                type="email"
                placeholder="superadmin@sgpcledger.org"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                disabled={isSubmitting || lockoutStatus.isLocked}
                className="h-12 rounded-xl bg-black/50 border-red-900/40 text-white placeholder:text-white/15 focus:border-red-500/50 focus:ring-red-500/10 font-mono text-sm"
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-[0.3em] text-red-500/60">Root Passphrase</Label>
              <div className="relative">
                <Input
                  id="superadmin-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  disabled={isSubmitting || lockoutStatus.isLocked}
                  className="h-12 rounded-xl bg-black/50 border-red-900/40 text-white placeholder:text-white/15 focus:border-red-500/50 focus:ring-red-500/10 font-mono text-sm pr-12"
                  autoComplete="new-password"
                />
                <button type="button" onClick={() => setShowPassword(p => !p)} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/20 hover:text-red-400 transition-colors">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="superadmin-remember-me"
                  checked={rememberMe}
                  onCheckedChange={(checked) => setRememberMe(!!checked)}
                  className="border-red-500/50 data-[state=checked]:bg-red-600 data-[state=checked]:text-white"
                />
                <label
                  htmlFor="superadmin-remember-me"
                  className="text-xs font-semibold text-white/80 cursor-pointer select-none"
                >
                  Remember Root Identity & Passphrase
                </label>
              </div>
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="superadmin-trust-device"
                  checked={trustDevice}
                  onCheckedChange={(checked) => setTrustDevice(!!checked)}
                  className="border-red-500/50 data-[state=checked]:bg-red-600 data-[state=checked]:text-white"
                />
                <label
                  htmlFor="superadmin-trust-device"
                  className="text-xs font-semibold text-red-300/90 cursor-pointer select-none flex items-center gap-1.5"
                >
                  <span>🛡️ Trust this device</span>
                  <span className="text-[10px] text-white/40 font-normal">(90-day root hardware bypass)</span>
                </label>
              </div>
            </div>

            <Button
              id="superadmin-login-btn"
              type="submit"
              disabled={isSubmitting || lockoutStatus.isLocked || !email || !password}
              className="w-full h-12 rounded-xl bg-red-900/80 hover:bg-red-800 border border-red-700/50 text-red-100 font-black text-xs uppercase tracking-[0.25em] shadow-lg shadow-red-950/30 active:scale-[0.98] transition-all"
            >
              {isSubmitting ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 border-2 border-red-400/30 border-t-red-400 rounded-full animate-spin" />
                  Authenticating Root Session...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Zap className="h-4 w-4" />
                  Authorize Root Access
                </span>
              )}
            </Button>
          </form>

          <div className="mt-6 pt-5 border-t border-red-950/40 text-center space-y-2">
            <p className="text-[9px] text-red-900/60 font-black uppercase tracking-[0.3em]">⚠ Restricted System Access</p>
            <p className="text-[9px] text-white/10 font-bold">Unauthorized access attempts are logged and reported.</p>
          </div>
        </div>

        <p className="text-center text-[9px] text-white/8 font-black uppercase tracking-[0.4em] mt-6">
          SGPC LedgerLink · Root Command Shell · v2.0
        </p>
      </div>

      {/* Hardware Device Authorization Modal */}
      <SuperAdminDeviceChallenge
        isOpen={showDeviceChallenge}
        onClose={() => setShowDeviceChallenge(false)}
        onAuthorized={() => {
          setShowDeviceChallenge(false);
          proceedSuperAdminLogin();
        }}
        targetEmail={email.trim().toLowerCase() || SUPER_ADMIN_EMAIL}
      />
    </div>
  );
}
