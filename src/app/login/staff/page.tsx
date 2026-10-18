'use client';

import { useState, useEffect } from 'react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { useUser, useAuth, firestore } from '@/firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Users, Eye, EyeOff, Lock, ArrowLeft, UserPlus, CheckCircle2, AlertCircle, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import { OtpPasswordResetDialog } from '@/components/auth/otp-password-reset-dialog';
import { TwoFactorLoginDialog, type TwoFactorChallengeConfig } from '@/components/auth/two-factor-login-dialog';
import { getLoginLockoutStatus, recordFailedLoginAttempt, clearLoginLockout } from '@/lib/login-lockout';
import { cacheOfflineUserCredentials, verifyOfflineCredentials } from '@/lib/offline-auth';
import { Checkbox } from '@/components/ui/checkbox';
import { loadRememberedCredentials, handleRememberMeAndDeviceTrust } from '@/lib/remember-device-auth';
import Link from 'next/link';

export default function StaffLoginPage() {
  const [isSignUp, setIsSignUp] = useState(false);
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [trustDevice, setTrustDevice] = useState(true);
  const [name, setName] = useState('');
  const [signupCode, setSignupCode] = useState('');
  const [isValidatingCode, setIsValidatingCode] = useState(false);
  const [verifiedStaffInfo, setVerifiedStaffInfo] = useState<{
    officialName: string;
    designation: string;
    branchName?: string;
    email?: string;
  } | null>(null);
  const [codeLookupError, setCodeLookupError] = useState<string | null>(null);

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
    const remembered = loadRememberedCredentials('staff');
    if (remembered.email) {
      setEmail(remembered.email);
      if (remembered.password) {
        setPassword(remembered.password);
      }
      setTrustDevice(remembered.trustDevice);
    }
  }, []);

  // Only prefill credentials from remembered storage; DO NOT auto-redirect into dashboard without user clicking Sign In
  useEffect(() => {
    // If the user is already authenticated and actively navigates back, do not auto-force push
    // We let them view the portal or explicitly click sign in
  }, []);

  useEffect(() => {
    if (email) setLockoutStatus(getLoginLockoutStatus(email));
  }, [email]);

  useEffect(() => {
    if (!lockoutStatus.isLocked || lockoutStatus.remainingSeconds <= 0) return;
    const iv = setInterval(() => { if (email) setLockoutStatus(getLoginLockoutStatus(email)); }, 1000);
    return () => clearInterval(iv);
  }, [lockoutStatus.isLocked, lockoutStatus.remainingSeconds, email]);

  useEffect(() => {
    if (!isSignUp) {
      setVerifiedStaffInfo(null);
      setCodeLookupError(null);
      return;
    }

    const clean = signupCode.trim().toUpperCase();
    if (!clean || clean.length < 3) {
      setVerifiedStaffInfo(null);
      setCodeLookupError(null);
      setIsValidatingCode(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsValidatingCode(true);
      setCodeLookupError(null);
      try {
        let data: any = null;
        try {
          const res = await fetch(`/api/auth/staff-signup?code=${encodeURIComponent(clean)}`);
          const text = await res.text();
          try {
            data = JSON.parse(text);
          } catch (_) {
            data = null;
          }
        } catch (_) {
          data = null;
        }

        // If API returned valid response
        if (data && data.success) {
          setVerifiedStaffInfo({
            officialName: data.officialName || data.name,
            designation: data.designation,
            branchName: data.branchName,
            email: data.email,
          });
          if (data.officialName || data.name) {
            setName(data.officialName || data.name);
          }
          if (data.email && !email) {
            setEmail(data.email);
          }
          setCodeLookupError(null);
          return;
        }

        if (data && !data.success && data.error && !data.error.includes('Server returned')) {
          setVerifiedStaffInfo(null);
          setCodeLookupError(data.error);
          return;
        }

        // Resilient Client-Side Firestore Fallback if API returned non-JSON / 500 error
        if (firestore) {
          try {
            const { collection, query, where, getDocs } = await import('firebase/firestore');
            const empQuery = query(collection(firestore, 'employees'), where('signupCode', '==', clean));
            const empSnap = await getDocs(empQuery);

            if (!empSnap.empty) {
              const empData = empSnap.docs[0].data();
              if (empData.signupStatus === 'Registered' || empData.userId) {
                setVerifiedStaffInfo(null);
                setCodeLookupError(`Signup code "${clean}" has already been redeemed. Please sign in instead.`);
                return;
              }
              if (empData.status && String(empData.status).toLowerCase() === 'inactive') {
                setVerifiedStaffInfo(null);
                setCodeLookupError('This staff record is currently inactive.');
                return;
              }
              const offName = empData.name || '';
              setVerifiedStaffInfo({
                officialName: offName,
                designation: empData.designation || 'Staff',
                branchName: empData.branchName || '',
                email: empData.userEmail || empData.personalEmail || empData.officialEmail || '',
              });
              if (offName) setName(offName);
              if ((empData.userEmail || empData.personalEmail) && !email) {
                setEmail(empData.userEmail || empData.personalEmail);
              }
              setCodeLookupError(null);
              return;
            } else {
              setVerifiedStaffInfo(null);
              setCodeLookupError(`Signup code "${clean}" not found in staff registry.`);
              return;
            }
          } catch (clientFsErr: any) {
            // Unauthenticated users cannot query employees collection directly by design (restricted in firestore.rules)
            // If the server API returned an error, display that instead of raw 'Missing or insufficient permissions'
            setVerifiedStaffInfo(null);
            setCodeLookupError(data?.error || `Signup code "${clean}" could not be verified. Please check with your branch administrator.`);
            return;
          }
        }

        setVerifiedStaffInfo(null);
        setCodeLookupError(data?.error || `Signup code "${clean}" could not be verified.`);
      } catch (err: any) {
        setVerifiedStaffInfo(null);
        const msg = err?.message || 'Error validating signup code.';
        setCodeLookupError(msg.includes('insufficient permissions') ? `Signup code "${clean}" could not be verified.` : msg);
      } finally {
        setIsValidatingCode(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [signupCode, isSignUp, email]);

  const formatTimer = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) return;
    
    if (!isSignUp) {
        const cur = getLoginLockoutStatus(email);
        if (cur.isLocked) {
          toast({ variant: 'destructive', title: 'Account Locked', description: `Wait ${formatTimer(cur.remainingSeconds)}.` });
          return;
        }
    }

    setIsSubmitting(true);
    const cleanEmail = email.trim().toLowerCase();

    if (isSignUp) {
        const normalizedSignupCode = signupCode.trim().toUpperCase();
        if (!normalizedSignupCode) {
            toast({ variant: 'destructive', title: 'Staff Signup Code Required', description: 'Please enter your unique Staff Signup Code (e.g. BAS01, NAB02).' });
            setIsSubmitting(false);
            return;
        }

        try {
            const res = await fetch('/api/auth/staff-signup', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                signupCode: normalizedSignupCode,
                email: cleanEmail,
                password,
                name: name.trim() || undefined,
              }),
            });

            let data: any = null;
            try {
              const text = await res.text();
              data = JSON.parse(text);
            } catch (_) {
              data = null;
            }

            if (!res.ok || !data?.success) {
              throw new Error(data?.error || `Staff registration failed (Server returned status ${res.status}).`);
            }

            // Sign in with the created credentials to establish client session
            await signInWithEmailAndPassword(auth, cleanEmail, password);

            handleRememberMeAndDeviceTrust({
              portalKey: 'staff',
              email: cleanEmail,
              password,
              rememberMe,
              trustDevice,
            });

            toast({ title: 'Staff Registration Successful ✅', description: data.message || `Welcome to SGPC LedgerLink.` });
            router.push('/dashboard');
        } catch (err: any) {
            let friendlyError = err.message || 'Could not create account.';
            if (friendlyError.includes('email-already-in-use') || friendlyError.includes('email already exists') || err?.code === 'auth/email-already-in-use') {
              friendlyError = 'An account with this email address already exists. Please sign in instead.';
            } else {
              friendlyError = friendlyError.replace(/Firebase.*?: /ig, '');
            }
            toast({ variant: 'destructive', title: 'Signup Failed', description: friendlyError });
        } finally {
            setIsSubmitting(false);
        }
        return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const offRes = await verifyOfflineCredentials(cleanEmail, password);
      if (offRes.success && offRes.profile) {
        const r = offRes.profile.role;
        if (r !== 'user' && r !== 'hr' && r !== 'payroll_officer') {
          toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This is the Staff Login portal only.' });
          setIsSubmitting(false);
          return;
        }
        clearLoginLockout(cleanEmail);
        toast({ title: '⚡ Offline Staff Login', description: 'Staff access granted.' });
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
      const staffRoles = ['user', 'hr', 'payroll_officer'];
      if (!profile || !staffRoles.includes(profile.role)) {
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        toast({ variant: 'destructive', title: '🚫 Wrong Login Portal', description: `This account role is "${profile?.role || 'unknown'}". Staff portal is for counter clerks and sewa staff only.` });
        setIsSubmitting(false);
        return;
      }
      try {
        await cacheOfflineUserCredentials(cleanEmail, password, { uid: cred.user.uid, email: cleanEmail, role: profile.role, displayName: profile.displayName || profile.name, branchId: profile.branchId });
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
        portalKey: 'staff',
        email: cleanEmail,
        password,
        rememberMe,
        trustDevice,
      });
      toast({ title: 'Staff Login Successful ✅', description: `Welcome, ${profile.displayName || cleanEmail}.` });
      router.push('/dashboard');
    } catch (err: any) {
      const updated = recordFailedLoginAttempt(cleanEmail);
      setLockoutStatus(updated);
      toast({ variant: 'destructive', title: 'Login Failed', description: updated.isLocked ? 'Account locked for 15 minutes.' : `Invalid credentials. ${updated.remainingAttempts} attempt(s) remaining.` });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading && !isTwoFactorPending) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center" style={{ background: '#040f07' }}>
        <div className="flex flex-col items-center gap-4"><Logo /><p className="text-emerald-400 text-sm font-medium animate-pulse">Verifying staff credentials...</p></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #020c05 0%, #051209 30%, #091f10 60%, #030a05 100%)' }}>

      {/* Animated grid — emerald tinted */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#10b981_1px,transparent_1px),linear-gradient(to_bottom,#10b981_1px,transparent_1px)] bg-[size:60px_60px] opacity-[0.035] pointer-events-none" />

      {/* Glowing orbs — STAFF = EMERALD/TEAL */}
      <div className="absolute top-[-5%] left-[15%] w-[700px] h-[700px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.18) 0%, transparent 70%)' }} />
      <div className="absolute bottom-[-10%] right-[8%] w-[500px] h-[500px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(20,184,166,0.15) 0%, transparent 70%)' }} />
      <div className="absolute top-[45%] right-[30%] w-[350px] h-[350px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(5,150,105,0.1) 0%, transparent 70%)' }} />

      {/* Floating dots */}
      <div className="absolute top-[18%] left-[7%] w-2 h-2 rounded-full bg-emerald-400/40 animate-pulse" />
      <div className="absolute top-[72%] left-[20%] w-1.5 h-1.5 rounded-full bg-teal-400/30 animate-pulse" style={{ animationDelay: '0.8s' }} />
      <div className="absolute top-[28%] right-[9%] w-2 h-2 rounded-full bg-emerald-500/30 animate-pulse" style={{ animationDelay: '1.3s' }} />
      <div className="absolute bottom-[18%] right-[22%] w-1 h-1 rounded-full bg-teal-300/50 animate-pulse" style={{ animationDelay: '0.3s' }} />

      {/* Vertical accent lines */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-[28%] w-px h-full bg-gradient-to-b from-transparent via-emerald-500/10 to-transparent" />
        <div className="absolute top-0 right-[28%] w-px h-full bg-gradient-to-b from-transparent via-teal-400/8 to-transparent" />
      </div>

      <div className="relative z-10 w-full max-w-[440px]">
        {/* Top Header: Official SGPC Logo + Portal Navigation */}
        <div className="flex items-center justify-between mb-6">
          <Link href="/" className="transition-transform hover:scale-[1.02]">
            <Logo size="sm" className="shadow-lg" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-emerald-400 text-xs font-bold uppercase tracking-wider transition-all group"
          >
            <ArrowLeft className="h-3.5 w-3.5 group-hover:-translate-x-0.5 transition-transform" />
            <span>Portals</span>
          </Link>
        </div>

        {/* Card */}
        <div className="relative rounded-[28px] overflow-hidden shadow-2xl"
          style={{ background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(24px)', border: '1px solid rgba(16,185,129,0.22)', boxShadow: '0 0 60px rgba(16,185,129,0.09), 0 32px 64px rgba(0,0,0,0.55)' }}>

          {/* Top accent bar */}
          <div className="h-1 w-full bg-gradient-to-r from-emerald-700 via-teal-400 to-emerald-500" />

          <div className="p-8 pt-7">
            {/* Header */}
            <div className="flex flex-col items-center gap-4 mb-7">
              {/* Icon badge */}
              <div className="relative">
                <div className="absolute inset-0 rounded-2xl blur-xl opacity-60"
                  style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.7) 0%, transparent 70%)' }} />
                <div className="relative w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg"
                  style={{ background: 'linear-gradient(135deg, rgba(16,185,129,0.3) 0%, rgba(20,184,166,0.2) 100%)', border: '1px solid rgba(16,185,129,0.45)' }}>
                  {isSignUp ? <UserPlus className="h-8 w-8 text-emerald-300" /> : <Users className="h-8 w-8 text-emerald-300" />}
                </div>
              </div>

              <div className="text-center space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 text-[10px] font-black uppercase tracking-[2px]">
                  {isSignUp ? <UserPlus className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                  <span>{isSignUp ? 'Staff Signup Portal' : 'Staff Access Portal'}</span>
                </div>
                <h1 className="text-3xl font-black text-white tracking-tight">{isSignUp ? 'Staff Signup' : 'Staff Access'}</h1>
                <p className="text-white/40 text-xs font-semibold leading-relaxed">
                  {isSignUp ? 'Register to get Staff Access' : 'Self Service · Leaves · Profiles · Salary Slips'}
                </p>
              </div>
            </div>

            {/* Lockout warning */}
            {!isSignUp && lockoutStatus.isLocked && (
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
            <form onSubmit={handleAuth} className="space-y-4">
              
              {isSignUp && (
                  <>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-[10px] font-black uppercase tracking-[2px] text-emerald-400/70">Staff Signup Code *</Label>
                          {isValidatingCode && (
                            <span className="flex items-center gap-1 text-[10px] text-emerald-400 animate-pulse font-bold">
                              <Loader2 className="h-3 w-3 animate-spin" /> Verifying...
                            </span>
                          )}
                        </div>
                        <div className="relative">
                          <Input
                            type="text"
                            placeholder="e.g. BAS01, NAB02"
                            value={signupCode}
                            onChange={e => setSignupCode(e.target.value.toUpperCase())}
                            required
                            disabled={isSubmitting}
                            className="h-12 rounded-xl text-white placeholder:text-white/20 font-mono font-bold tracking-wider pr-10"
                            style={{ background: 'rgba(16,185,129,0.07)', border: verifiedStaffInfo ? '1px solid rgba(16,185,129,0.6)' : codeLookupError ? '1px solid rgba(239,68,68,0.5)' : '1px solid rgba(16,185,129,0.22)' }}
                          />
                          {verifiedStaffInfo && (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                          )}
                          {codeLookupError && (
                            <AlertCircle className="h-4 w-4 text-red-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                          )}
                        </div>
                        
                        {verifiedStaffInfo ? (
                          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] flex items-center justify-between">
                            <span className="font-semibold">
                              Verified: <b className="text-white uppercase">{verifiedStaffInfo.officialName}</b> ({verifiedStaffInfo.designation})
                            </span>
                            <span className="text-[10px] bg-emerald-500/20 px-2 py-0.5 rounded text-emerald-200 font-mono font-bold">
                              {verifiedStaffInfo.branchName || 'Authorized'}
                            </span>
                          </div>
                        ) : codeLookupError ? (
                          <p className="text-[10px] text-red-400 font-semibold flex items-center gap-1">
                            <AlertCircle className="h-3 w-3 shrink-0" /> {codeLookupError}
                          </p>
                        ) : (
                          <p className="text-[10px] text-emerald-400/80 font-medium">
                            Enter your unique branch-prefixed signup code (e.g. BAS01). Your official name will auto-fill automatically.
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-[10px] font-black uppercase tracking-[2px] text-emerald-400/70">Official Full Name</Label>
                          {verifiedStaffInfo && (
                            <span className="text-[9px] text-emerald-400/80 uppercase font-black tracking-wider flex items-center gap-1">
                              <Sparkles className="h-2.5 w-2.5" /> Auto-filled from Dossier
                            </span>
                          )}
                        </div>
                        <Input
                          type="text"
                          placeholder="Your official name"
                          value={name}
                          onChange={e => setName(e.target.value)}
                          disabled={isSubmitting}
                          className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium"
                          style={{ background: 'rgba(16,185,129,0.07)', border: verifiedStaffInfo ? '1px solid rgba(16,185,129,0.4)' : '1px solid rgba(16,185,129,0.22)' }}
                        />
                      </div>
                  </>
              )}

              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-emerald-400/70">Staff Email</Label>
                <Input
                  id="staff-email"
                  name="username"
                  type="email"
                  autoComplete="username"
                  placeholder="staff@sgpc.org"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  disabled={isSubmitting || (!isSignUp && lockoutStatus.isLocked)}
                  className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium"
                  style={{ background: 'rgba(16,185,129,0.07)', border: '1px solid rgba(16,185,129,0.22)' }}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase tracking-[2px] text-emerald-400/70">Password</Label>
                <div className="relative">
                  <Input
                    id="staff-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isSignUp ? 'new-password' : 'current-password'}
                    placeholder="••••••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    disabled={isSubmitting || (!isSignUp && lockoutStatus.isLocked)}
                    className="h-12 rounded-xl text-white placeholder:text-white/20 font-medium pr-12"
                    style={{ background: 'rgba(16,185,129,0.07)', border: '1px solid rgba(16,185,129,0.22)' }}
                  />
                  <button type="button" onClick={() => setShowPassword(p => !p)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-emerald-400 transition-colors">
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="staff-remember-me"
                    checked={rememberMe}
                    onCheckedChange={(checked) => setRememberMe(!!checked)}
                    className="border-emerald-500/40 data-[state=checked]:bg-emerald-500 data-[state=checked]:text-white"
                  />
                  <label
                    htmlFor="staff-remember-me"
                    className="text-xs font-semibold text-white/80 cursor-pointer select-none"
                  >
                    Remember Email & Password on this device
                  </label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="staff-trust-device"
                    checked={trustDevice}
                    onCheckedChange={(checked) => setTrustDevice(!!checked)}
                    className="border-emerald-500/40 data-[state=checked]:bg-emerald-500 data-[state=checked]:text-white"
                  />
                  <label
                    htmlFor="staff-trust-device"
                    className="text-xs font-semibold text-emerald-300/90 cursor-pointer select-none flex items-center gap-1.5"
                  >
                    <span>🛡️ Trust this device</span>
                    <span className="text-[10px] text-white/40 font-normal">(90-day fast access)</span>
                  </label>
                </div>
              </div>

              <div className="pt-2">
                <Button
                  id="staff-auth-btn"
                  type="submit"
                  disabled={isSubmitting || (!isSignUp && lockoutStatus.isLocked) || !email || !password || (isSignUp && !signupCode.trim())}
                  className="w-full h-12 rounded-xl text-white font-black text-sm uppercase tracking-wider transition-all active:scale-[0.98]"
                  style={{ background: 'linear-gradient(135deg, #059669 0%, #10b981 50%, #0d9488 100%)', boxShadow: '0 8px 32px rgba(16,185,129,0.35)' }}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {isSignUp ? 'Creating...' : 'Verifying...'}
                    </span>
                  ) : (isSignUp ? 'Create Staff Account' : 'Sign In to Staff Portal')}
                </Button>
              </div>

              <div className="flex items-center justify-between pt-2">
                {!isSignUp && (
                  <button type="button" onClick={() => setIsResetDialogOpen(true)}
                    className="text-[11px] text-white/25 hover:text-emerald-400 font-bold uppercase tracking-wider transition-colors">
                    Forgot Password? Reset
                  </button>
                )}
                
                <button type="button" onClick={() => setIsSignUp(!isSignUp)}
                  className="text-[11px] text-emerald-400/80 hover:text-emerald-300 font-bold uppercase tracking-wider transition-colors mx-auto">
                  {isSignUp ? 'Already have an account? Sign In' : 'New Staff? Sign Up'}
                </button>
              </div>
            </form>

            {/* Divider + other portals */}
            <div className="mt-7 pt-6 space-y-3" style={{ borderTop: '1px solid rgba(16,185,129,0.12)' }}>
              <p className="text-center text-[9px] font-black uppercase tracking-[3px] text-white/20">Other Portals</p>
              <div className="grid grid-cols-2 gap-2">
                <Link href="/login/branch"
                  className="flex items-center justify-center h-9 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all"
                  style={{ background: 'rgba(217,119,6,0.08)', border: '1px solid rgba(217,119,6,0.15)', color: 'rgba(251,191,36,0.6)' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(217,119,6,0.15)'; (e.currentTarget as HTMLElement).style.color = 'rgba(251,191,36,1)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(217,119,6,0.08)'; (e.currentTarget as HTMLElement).style.color = 'rgba(251,191,36,0.6)'; }}>
                  Branch Portal
                </Link>
                <Link href="/login/admin"
                  className="flex items-center justify-center h-9 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all"
                  style={{ background: 'rgba(99,102,241,0.08)', border: '1px solid rgba(99,102,241,0.15)', color: 'rgba(165,180,252,0.6)' }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(99,102,241,0.15)'; (e.currentTarget as HTMLElement).style.color = 'rgba(165,180,252,1)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(99,102,241,0.08)'; (e.currentTarget as HTMLElement).style.color = 'rgba(165,180,252,0.6)'; }}>
                  Admin Portal
                </Link>
              </div>
            </div>
          </div>
        </div>

        <p className="text-center text-[9px] text-white/15 font-bold uppercase tracking-[3px] mt-6">
          SGPC LedgerLink ERP · Staff Operations
        </p>
      </div>

      <OtpPasswordResetDialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen} />
      {twoFactorConfig && (
        <TwoFactorLoginDialog open={isTwoFactorOpen} onOpenChange={setIsTwoFactorOpen} config={twoFactorConfig}
          onSuccess={() => { if (typeof window !== 'undefined') sessionStorage.setItem(`sgpc_2fa_passed_${twoFactorConfig.email}`, 'true'); setIsTwoFactorPending(false); setIsTwoFactorOpen(false); clearLoginLockout(twoFactorConfig.email); router.push('/dashboard'); }}
          onCancel={() => { setIsTwoFactorPending(false); setIsTwoFactorOpen(false); auth?.signOut(); }}
        />
      )}
    </div>
  );
}
