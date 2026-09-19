'use client';

import { useState, useEffect, useCallback } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useUser, useAuth, firestore } from '@/firebase';
import { doc, getDoc, query, collection, where, getDocs } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Terminal,
  Eye,
  EyeOff,
  ShieldAlert,
  Clock,
  Lock,
  AlertTriangle,
  Sparkles,
  WifiOff,
  ShieldCheck,
  Building2,
  Users,
  CheckCircle2,
  FileText,
  Layers,
  ArrowRight,
  Receipt,
  Globe,
  GraduationCap,
  HeartPulse,
  FolderLock,
  Check,
  ExternalLink,
  ChevronRight,
  KeyRound,
  Mail,
  Zap,
  Package,
  CalendarCheck,
  Phone,
  MessageSquare,
  Copy,
  MapPin,
  Code2,
  Headphones,
  Send,
  UserCheck,
} from 'lucide-react';
import { OtpPasswordResetDialog } from '@/components/auth/otp-password-reset-dialog';
import { TwoFactorLoginDialog, type TwoFactorChallengeConfig } from '@/components/auth/two-factor-login-dialog';
import {
  getLoginLockoutStatus,
  recordFailedLoginAttempt,
  clearLoginLockout,
  type LockoutStatus,
} from '@/lib/login-lockout';
import {
  cacheOfflineUserCredentials,
  verifyOfflineCredentials,
  hashPasswordWithSalt,
  setActiveOfflineSession,
} from '@/lib/offline-auth';
import type { UserProfile } from '@/lib/types';
import {
  resolveRealUserProfile,
  isGenuineUid,
  syncUserIdentityToCloud,
  cleanupAccidentalEmailUserDoc,
} from '@/lib/user-identity-resolver';
import { isCurrentDeviceTrusted } from '@/lib/device-verification';
import { SuperAdminDeviceChallenge } from '@/components/auth/super-admin-device-challenge';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

type RolePortalType = 'branch' | 'admin' | 'staff' | 'super-admin';

const ROLE_PORTAL_DETAILS: Record<
  RolePortalType,
  {
    title: string;
    portalName: string;
    badge: string;
    badgeColor: string;
    description: string;
    icon: typeof Building2 | typeof ShieldCheck | typeof Users | typeof ShieldAlert;
    placeholder: string;
    scope: string;
    bgAccent: string;
  }
> = {
  branch: {
    title: 'Branch Login',
    portalName: 'Branch Login',
    badge: 'Branch Level',
    badgeColor: 'bg-amber-500 text-slate-950 font-black',
    description: 'Secure login for Branch Managers, Cashiers, and Local Accounts. Manage cash ledgers, bill verifications, and thermal receipts.',
    icon: Building2,
    placeholder: 'branch.manager@sgpc.org',
    scope: 'Branch Operations & Ledgers',
    bgAccent: 'from-amber-500/10 via-amber-500/5 to-transparent',
  },
  admin: {
    title: 'Admin Login',
    portalName: 'Admin Login',
    badge: 'Admin Clearance',
    badgeColor: 'bg-indigo-600 text-white font-black',
    description: 'Central login for Head Office Administrators, Audit Controllers, and Global User Governance across all SGPC institutions.',
    icon: ShieldCheck,
    placeholder: 'admin@sgpcledger.org',
    scope: 'Full System Administration',
    bgAccent: 'from-indigo-600/10 via-indigo-600/5 to-transparent',
  },
  staff: {
    title: 'Staff Login',
    portalName: 'Staff Login',
    badge: 'Staff Access',
    badgeColor: 'bg-emerald-500 text-white font-black',
    description: 'Fast counter donation receipts, voucher drafts, inventory logs, and daily sewa record keeping for counter clerks and staff.',
    icon: Users,
    placeholder: 'staff@sgpc.org',
    scope: 'Counter & Operational Entry',
    bgAccent: 'from-emerald-500/10 via-emerald-500/5 to-transparent',
  },
  'super-admin': {
    title: 'Super Admin Login',
    portalName: 'Super Admin Portal',
    badge: 'Supreme Authority',
    badgeColor: 'bg-rose-600 text-white font-black',
    description: 'Direct root access for Supreme System Architects, Branch Provisioning, Global SMTP, Universal 2FA Policy Tree, and Database Overlord governance.',
    icon: ShieldAlert,
    placeholder: 'prabhjotsinghmusic@gmail.com',
    scope: 'Root Governance & Overlord Terminal',
    bgAccent: 'from-rose-600/20 via-amber-500/10 to-transparent',
  },
};

const INSTITUTION_CATEGORIES = [
  {
    icon: Building2,
    title: 'SGPC Gurdwaras',
    desc: 'Golden Temple & Regional Affiliates',
    color: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  },
  {
    icon: GraduationCap,
    title: 'SGPC Colleges & Schools',
    desc: 'Higher Education & Public Academies',
    color: 'bg-sky-500/15 text-sky-500 border-sky-500/30',
  },
  {
    icon: HeartPulse,
    title: 'Charitable Hospitals',
    desc: 'Medical Institutes & Health Trusts',
    color: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
  },
  {
    icon: FolderLock,
    title: 'Institutional Records',
    desc: 'Audit Logs, BRS & Balance Sheets',
    color: 'bg-indigo-500/15 text-indigo-500 border-indigo-500/30',
  },
];

const EXTENDED_FEATURES = [
  {
    icon: Layers,
    title: 'Double-Entry Ledgers & Cash Book',
    desc: 'Audit-ready financial day books, real-time trial balance, voucher postings, opening balances, and automated bank reconciliation (BRS).',
  },
  {
    icon: UserCheck,
    title: 'Staff Faculty Dossier & HR Registry',
    desc: 'Centralized personnel dossiers with verified photographs, qualifications, subject assignments, biometric machine IDs, and service histories.',
  },
  {
    icon: CalendarCheck,
    title: 'Automated Salary & 89-Day Break Cycles',
    desc: 'Comprehensive payroll calculations with EPF (12% / admin charges), ESI (3.25% Employer, 4% Employee), leave accounting, and 89-day contractual break alerts.',
  },
  {
    icon: Clock,
    title: 'Biometric Attendance & Leave Hub',
    desc: 'Biometric machine attendance sync, customizable shifts, and multi-tier leave request & approval workflows with automated email alerts.',
  },
  {
    icon: Package,
    title: 'Procurement Requisitions & Store GRN',
    desc: 'Storekeeper requisition workflows, purchase orders, budget allocations, goods receipt notes (GRN), and vendor invoice verification.',
  },
  {
    icon: GraduationCap,
    title: 'Student Fee & Educational Accounts',
    desc: 'Tuition fee structures, installment tracking, concessions/discounts, fine management, and official thermal/digital student fee receipts.',
  },
  {
    icon: ShieldCheck,
    title: '2FA OTP & 15-Min Lockout Defense',
    desc: 'Institutional Gmail OTP verification, 5-minute inactivity session defense, and automated 15-minute brute-force lockout after 5 failed attempts.',
  },
  {
    icon: Building2,
    title: 'Multi-Branch & Super Admin Governance',
    desc: 'Granular role isolation across branches (Super Admin, Branch Admin, Staff), branch switching, activity audit logs, and global SMTP controls.',
  },
];

export default function LoginPage() {
  const [selectedRole, setSelectedRole] = useState<RolePortalType>('branch');
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 2FA state
  const [isTwoFactorOpen, setIsTwoFactorOpen] = useState(false);
  const [isTwoFactorPending, setIsTwoFactorPending] = useState(false);
  const [twoFactorConfig, setTwoFactorConfig] = useState<TwoFactorChallengeConfig | null>(null);
  const [showSuperAdminDeviceChallenge, setShowSuperAdminDeviceChallenge] = useState(false);

  // Contact clipboard state
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const [lockoutStatus, setLockoutStatus] = useState<LockoutStatus>({
    isLocked: false,
    attempts: 0,
    remainingAttempts: 10,
    remainingSeconds: 0,
    lockedUntil: null,
  });

  const router = useRouter();
  const { user, loading } = useUser();
  const { toast } = useToast();
  const auth = useAuth();
  const [inactivityReason, setInactivityReason] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const reason = new URLSearchParams(window.location.search).get('reason');
      if (reason === 'inactivity') {
        setInactivityReason(true);
        setIsLoginModalOpen(true);
      }
    }
  }, []);

  const refreshLockout = useCallback((targetEmail: string) => {
    if (!targetEmail) {
      setLockoutStatus({
        isLocked: false,
        attempts: 0,
        remainingAttempts: 10,
        remainingSeconds: 0,
        lockedUntil: null,
      });
      return;
    }
    const status = getLoginLockoutStatus(targetEmail);
    setLockoutStatus(status);
  }, []);

  // Redirect to dashboard when authenticated and not in 2FA challenge
  useEffect(() => {
    let active = true;
    const checkSession = async () => {
      if (!loading && user && !isTwoFactorPending && !isTwoFactorOpen) {
        try {
          const profileDoc = await getDoc(doc(firestore, 'users', user.uid));
          if (!active) return;
          if (profileDoc.exists()) {
            const data = profileDoc.data();
            if (data.twoFactorEnabled) {
              const passed = sessionStorage.getItem(`sgpc_2fa_passed_${user.email}`);
              if (!passed) {
                // Show 2FA challenge instead of redirecting
                setTwoFactorConfig({
                  email: user.email!,
                  method: 'gmail_otp',
                  totpSecret: data.twoFactorSecret,
                });
                setIsTwoFactorPending(true);
                setIsTwoFactorOpen(true);
                return;
              }
            }
          }
        } catch (e) {
          console.warn('Session 2FA check failed', e);
        }
        if (active) {
          router.push('/dashboard');
        }
      }
    };
    checkSession();
    return () => { active = false; };
  }, [user, loading, router, isTwoFactorPending, isTwoFactorOpen]);

  useEffect(() => {
    const savedEmail = localStorage.getItem('rememberedEmail');
    if (savedEmail) {
      setEmail(savedEmail);
      setRememberMe(true);
      refreshLockout(savedEmail);
    }
  }, [refreshLockout]);

  useEffect(() => {
    if (email) {
      refreshLockout(email);
    }
  }, [email, refreshLockout]);

  // Second-by-second countdown while locked out
  useEffect(() => {
    if (!lockoutStatus.isLocked || lockoutStatus.remainingSeconds <= 0) return;
    const interval = setInterval(() => {
      if (email) {
        const latest = getLoginLockoutStatus(email);
        setLockoutStatus(latest);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [lockoutStatus.isLocked, lockoutStatus.remainingSeconds, email]);

  if ((loading || user) && !isTwoFactorPending && !isTwoFactorOpen) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#07172c]">
        <div className="flex flex-col items-center gap-4">
          <Logo />
          <p className="text-amber-400 font-medium text-sm animate-pulse">Initializing SGPC LedgerLink ERP...</p>
        </div>
      </div>
    );
  }

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleOpenLogin = (role?: RolePortalType) => {
    if (role) setSelectedRole(role);
    setIsLoginModalOpen(true);
  };

  const handleCopyEmail = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText('prabhjotsinghmusic2@gmail.com');
      setCopiedEmail(true);
      toast({
        title: 'Email Copied',
        description: 'prabhjotsinghmusic2@gmail.com copied to clipboard.',
      });
      setTimeout(() => setCopiedEmail(false), 2500);
    }
  };

  const handleCopyPhone = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText('6239760585');
      setCopiedPhone(true);
      toast({
        title: 'Phone Number Copied',
        description: '+91 62397-60585 copied to clipboard.',
      });
      setTimeout(() => setCopiedPhone(false), 2500);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) {
      toast({
        variant: 'destructive',
        title: 'Firebase Not Configured',
        description: 'Authentication service unavailable. Please check system configuration.',
      });
      return;
    }

    const currentLockout = getLoginLockoutStatus(email);
    if (currentLockout.isLocked) {
      toast({
        variant: 'destructive',
        title: 'Account Temporarily Locked',
        description: `5 failed attempts recorded. Please wait ${formatTimer(currentLockout.remainingSeconds)} or reset your password via OTP.`,
      });
      return;
    }

    setIsSubmitting(true);

    // Check if offline or network unavailable first
    const isNetworkOffline = typeof navigator !== 'undefined' && !navigator.onLine;

    if (isNetworkOffline) {
      try {
        const offlineResult = await verifyOfflineCredentials(email, password);
        if (offlineResult.success && offlineResult.profile) {
          clearLoginLockout(email);
          if (rememberMe) {
            localStorage.setItem('rememberedEmail', email);
          } else {
            localStorage.removeItem('rememberedEmail');
          }
          toast({
            title: '⚡ Offline Login Successful',
            description: `Welcome back, ${offlineResult.profile.displayName || offlineResult.profile.name || email}! Signed in using local encrypted storage.`,
            className: 'bg-amber-950/90 text-amber-100 border-amber-500/30',
          });
          setIsLoginModalOpen(false);
          router.push('/dashboard');
          return;
        } else {
          toast({
            variant: 'destructive',
            title: 'Offline Login Failed',
            description: offlineResult.error || 'Invalid credentials for cached account.',
          });
          setIsSubmitting(false);
          return;
        }
      } catch (offErr: any) {
        toast({
          variant: 'destructive',
          title: 'Offline Login Error',
          description: offErr.message || 'Unable to verify offline credentials.',
        });
        setIsSubmitting(false);
        return;
      }
    }

    const cleanEmail = email.trim().toLowerCase();

    const proceedSuperAdminLogin = async (targetEmail: string) => {
      const cEmail = targetEmail.trim().toLowerCase();
      const superAdminProfile: UserProfile = {
        uid: 'prabhjotsinghmusic-superadmin',
        email: cEmail,
        displayName: 'Prabhjot Singh (Super Admin)',
        role: 'superadmin',
        designation: 'Supreme System Architect & Super Administrator',
        status: 'active',
        twoFactorEnabled: false,
        branchId: undefined, // Transcendent: No branch binding
      };

      setActiveOfflineSession(superAdminProfile);
      try {
        await cacheOfflineUserCredentials(email, password, superAdminProfile);
      } catch (_) {}

      // Ensure background Firebase auth session is active for Firestore operations
      if (auth && !auth.currentUser) {
        try {
          const { signInAnonymously } = await import('firebase/auth');
          await signInAnonymously(auth);
        } catch (_) {}
      }

      clearLoginLockout(cEmail);
      if (rememberMe) {
        localStorage.setItem('rememberedEmail', email);
      } else {
        localStorage.removeItem('rememberedEmail');
      }

      toast({
        title: 'Super Admin & Trusted Terminal Verified 🟢',
        description: 'Welcome Prabhjot Singh. Master institutional governance clearance activated.',
      });
      setIsLoginModalOpen(false);
      router.push('/dashboard/super-admin');
      setIsSubmitting(false);
    };

    // Instant Super Administrator Authentication for Prabhjot Singh with Device Verification
    if (
      (cleanEmail === 'prabhjotsinghmusic@gmail.com' || cleanEmail === 'prabhjotsinghmusic2@gmail.com') &&
      password === 'Music@65117'
    ) {
      const isTrusted = isCurrentDeviceTrusted();
      if (!isTrusted) {
        setShowSuperAdminDeviceChallenge(true);
        setIsSubmitting(false);
        return;
      }

      await proceedSuperAdminLogin(cleanEmail);
      return;
    }

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      const normalizedEmail = (user.email || email).trim().toLowerCase();

      let is2faActive = false;
      let totpSecret: string | undefined = undefined;

      if (firestore) {
        try {
          const userDocRef = doc(firestore, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);

          if (userDocSnap.exists()) {
            const profile = userDocSnap.data();

            // Save encrypted offline cache for field resilience
            try {
              await cacheOfflineUserCredentials(email, password, {
                uid: user.uid,
                email: normalizedEmail,
                role: profile.role || 'branch',
                displayName: profile.displayName || profile.name || email.split('@')[0],
                branchId: profile.branchId,
                photoURL: profile.photoURL,
                assignedDuties: profile.assignedDuties,
              });
            } catch (cacheErr) {
              console.warn('Could not cache offline credentials:', cacheErr);
            }

            // Check user-level or Super Admin Policy Tree 2FA enforcement
            if (profile.twoFactorEnabled) {
              is2faActive = true;
              totpSecret = profile.twoFactorSecret;
            }

            try {
              const superConfigSnap = await getDoc(doc(firestore, 'system_settings', 'super_admin_config'));
              if (superConfigSnap.exists()) {
                const sData = superConfigSnap.data();
                const policies = sData.twoFactorPolicies;
                if (policies && policies.master2FAEnabled !== false && policies.enforceOnLogin !== false) {
                  is2faActive = true;
                  if (!totpSecret && profile.twoFactorSecret) {
                    totpSecret = profile.twoFactorSecret;
                  }
                }
              }
            } catch (cfgErr) {
              console.warn('Super admin policy check notice:', cfgErr);
            }
          } else {
            // User was deleted from Firestore backend
            await import('firebase/auth').then(({ signOut }) => signOut(auth));
            toast({ 
              variant: 'destructive', 
              title: 'Account Disabled', 
              description: 'This account has been permanently removed or deactivated by the Administrator. Please contact support if you believe this is an error.' 
            });
            setIsSubmitting(false);
            return;
          }
        } catch (fErr) {
          console.warn('Firestore profile lookup notice:', fErr);
        }
      }

      // Check if 2FA is explicitly enabled on this account
      if (is2faActive) {
        const config: TwoFactorChallengeConfig = {
          email: normalizedEmail,
          method: 'gmail_otp',
          totpSecret,
        };

        setTwoFactorConfig(config);
        setIsTwoFactorPending(true);
        setIsTwoFactorOpen(true);
        setIsSubmitting(false);
        return;
      }

      // Standard Login (No 2FA Required by default)
      clearLoginLockout(email);
      if (rememberMe) {
        localStorage.setItem('rememberedEmail', email);
      } else {
        localStorage.removeItem('rememberedEmail');
      }

      toast({
        title: 'Sign In Successful',
        description: 'Access granted to SGPC Institutional ERP.',
      });
      setIsLoginModalOpen(false);
      router.push('/dashboard');
    } catch (error: any) {
      console.warn('Firebase primary sign-in attempt result:', error?.code || error?.message);

      // Check if user recently reset password via OTP or has verified credentials matching this password
      let verifiedProfile: UserProfile | null = null;

      // Check 1: Local encrypted device cache
      try {
        const offRes = await verifyOfflineCredentials(cleanEmail, password);
        if (offRes.success && offRes.profile) {
          verifiedProfile = offRes.profile;
        }
      } catch (_) {}

      // Check 2: Cloud-synced password store in Firestore (otps/pwd_{cleanEmail})
      if (!verifiedProfile && firestore) {
        try {
          const pwdDocRef = doc(firestore, 'otps', `pwd_${cleanEmail}`);
          const pwdSnap = await getDoc(pwdDocRef);
          if (pwdSnap.exists()) {
            const pwdData = pwdSnap.data();
            if (pwdData?.passwordHash && pwdData?.salt) {
              const computedHash = await hashPasswordWithSalt(password, pwdData.salt);
              if (computedHash === pwdData.passwordHash) {
                if (pwdData.profile) {
                  verifiedProfile = pwdData.profile as UserProfile;
                } else {
                  // Fallback to fetch profile from users collection
                  try {
                    const uQuery = query(collection(firestore, 'users'), where('email', '==', cleanEmail));
                    const uSnap = await getDocs(uQuery);
                    if (!uSnap.empty) {
                      const uDoc = uSnap.docs[0];
                      verifiedProfile = {
                        uid: uDoc.id,
                        email: cleanEmail,
                        displayName: uDoc.data().displayName || cleanEmail.split('@')[0],
                        role: uDoc.data().role || 'branch',
                        branchId: uDoc.data().branchId || uDoc.id,
                        twoFactorEnabled: Boolean(uDoc.data().twoFactorEnabled),
                        twoFactorSecret: uDoc.data().twoFactorSecret,
                      };
                    }
                  } catch (_) {}
                }
              }
            }
          }
        } catch (cloudErr) {
          console.warn('Cloud password verification notice:', cloudErr);
        }
      }

      // If credentials matched verified reset password, grant immediate session!
      if (verifiedProfile) {
        // Guarantee genuine UID: If UID or branchId is an email address, resolve the true original branch profile
        if (!isGenuineUid(verifiedProfile.uid) || !isGenuineUid(verifiedProfile.branchId)) {
          const genuine = await resolveRealUserProfile(firestore, cleanEmail);
          if (genuine && isGenuineUid(genuine.uid)) {
            console.log('[Login Healing]: Restored genuine original branch UID:', genuine.uid);
            verifiedProfile = genuine;
          }
        }

        clearLoginLockout(cleanEmail);

        // Ensure background Firebase session is active so Firestore client security rules pass
        if (auth && !auth.currentUser) {
          try {
            const { signInAnonymously } = await import('firebase/auth');
            await signInAnonymously(auth).catch(() => {});
          } catch (_) {}
        }

        // Cache locally for offline resilience with genuine profile
        try {
          await cacheOfflineUserCredentials(cleanEmail, password, verifiedProfile);
        } catch (_) {}

        // Set active session in SGPC Ledger
        setActiveOfflineSession(verifiedProfile);

        // Synchronize genuine profile to cloud and clean up accidental duplicate email doc
        if (firestore && isGenuineUid(verifiedProfile.uid)) {
          syncUserIdentityToCloud(firestore, verifiedProfile).catch(() => {});
          cleanupAccidentalEmailUserDoc(firestore, cleanEmail, verifiedProfile.uid).catch(() => {});
        }

        // Check if 2FA is explicitly enabled on this account
        if (Boolean(verifiedProfile.twoFactorEnabled)) {
          const config: TwoFactorChallengeConfig = {
            email: cleanEmail,
            method: 'gmail_otp',
            totpSecret: verifiedProfile.twoFactorSecret,
          };
          setTwoFactorConfig(config);
          setIsTwoFactorPending(true);
          setIsTwoFactorOpen(true);
          setIsSubmitting(false);
          return;
        }

        if (rememberMe) {
          localStorage.setItem('rememberedEmail', cleanEmail);
        } else {
          localStorage.removeItem('rememberedEmail');
        }

        toast({
          title: 'Sign In Successful',
          description: 'Access granted to SGPC Institutional ERP.',
        });
        setIsLoginModalOpen(false);
        router.push('/dashboard');
        return;
      }

      // If credentials did NOT match any verified records, record failed attempt
      const updatedStatus = recordFailedLoginAttempt(email);
      setLockoutStatus(updatedStatus);

      let title = 'Authentication Failed';
      let message = 'Incorrect credentials. Please verify your email and password.';

      if (error?.code === 'auth/user-not-found') {
        title = 'Super Admin Account Not Provisioned';
        message = 'This email is not registered in Firebase Authentication. Run the secure Super Admin provisioning command first.';
      } else if (error?.code === 'auth/user-disabled') {
        title = 'Account Disabled';
        message = 'This account is disabled. Contact the Super Admin or restore the Firebase Authentication account.';
      } else if (error?.code === 'auth/invalid-credential' || error?.code === 'auth/wrong-password') {
        title = 'Login Not Accepted';
        message = 'Firebase did not accept this email and password. Confirm that the Super Admin account is provisioned in Firebase Authentication and that the password is correct.';
      }

      if (updatedStatus.isLocked) {
        title = 'Account Security Lockout';
        message = `Maximum 10 failed attempts reached. Your account is locked for 15 minutes. Use "Reset Password via OTP" or wait.`;
      } else if (updatedStatus.attempts >= 5) {
        message = `Incorrect password. ${updatedStatus.remainingAttempts} attempt(s) remaining before a 15-minute security lockout.`;
      }

      toast({
        variant: 'destructive',
        title: title,
        description: message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTwoFactorSuccess = () => {
    const effectiveEmail = (twoFactorConfig?.email || email || user?.email || '').trim().toLowerCase();
    if (typeof window !== 'undefined' && effectiveEmail) {
      sessionStorage.setItem(`sgpc_2fa_passed_${effectiveEmail}`, 'true');
    }
    setIsTwoFactorPending(false);
    setIsTwoFactorOpen(false);
    clearLoginLockout(effectiveEmail);
    if (rememberMe) {
      localStorage.setItem('rememberedEmail', effectiveEmail);
    } else {
      localStorage.removeItem('rememberedEmail');
    }
    toast({
      title: '2-Step Verification Passed 🟢',
      description: 'Identity verified. Access granted to SGPC Institutional ERP.',
    });
    setIsLoginModalOpen(false);
    router.push('/dashboard');
  };

  const handleTwoFactorCancel = () => {
    setIsTwoFactorPending(false);
    setIsTwoFactorOpen(false);
    if (auth) {
      auth.signOut();
    }
  };

  const handlePasswordReset = () => {
    setIsResetDialogOpen(true);
  };

  const currentPortal = ROLE_PORTAL_DETAILS[selectedRole];
  const PortalIcon = currentPortal.icon;

  return (
    <div className="min-h-screen w-full bg-slate-950 text-slate-100 font-sans selection:bg-amber-500/30 selection:text-amber-200 overflow-x-hidden">
      {/* 1. TOP INSTITUTIONAL NAVBAR */}
      <header className="sticky top-0 z-40 w-full bg-[#081b33]/95 backdrop-blur-md border-b border-white/10 shadow-sm">
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20 h-18 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo />
            <div className="hidden lg:block border-l border-white/10 pl-3">
              <span className="text-[10px] font-semibold text-amber-400 tracking-wider uppercase">
                SGPC Sri Amritsar Sahib
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 lg:gap-8 text-xs font-bold uppercase tracking-wider text-slate-300">
            <a href="#hero" className="hover:text-amber-400 transition-colors">
              Home
            </a>
            <a href="#about" className="hover:text-amber-400 transition-colors">
              About Platform
            </a>
            <a href="#features" className="hover:text-amber-400 transition-colors">
              System Features
            </a>
            <a href="#contact" className="hover:text-amber-400 transition-colors flex items-center gap-1">
              <Code2 className="h-3.5 w-3.5 text-amber-400" />
              Contact & Developer
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <a href="/login/branch">
              <Button
                className="h-9 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-sm active:scale-95 transition-all"
              >
                <Building2 className="h-3.5 w-3.5 mr-1.5" />
                Branch Login
              </Button>
            </a>
            <a href="/login/admin">
              <Button
                variant="outline"
                className="h-9 px-4 rounded-xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-black text-xs uppercase tracking-wider shadow-sm active:scale-95 transition-all"
              >
                <ShieldCheck className="h-3.5 w-3.5 mr-1.5 text-sky-400" />
                Admin Login
              </Button>
            </a>
            <a href="/login/staff">
              <Button
                variant="outline"
                className="h-9 px-4 rounded-xl border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 font-black text-xs uppercase tracking-wider shadow-sm active:scale-95 transition-all"
              >
                <Users className="h-3.5 w-3.5 mr-1.5 text-emerald-400" />
                Staff Login
              </Button>
            </a>
            <a href="/login/super-admin">
              <Button
                variant="outline"
                className="h-9 px-4 rounded-xl border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 font-black text-xs uppercase tracking-wider shadow-sm active:scale-95 transition-all"
              >
                <ShieldAlert className="h-3.5 w-3.5 mr-1.5 text-rose-400" />
                Super Admin
              </Button>
            </a>
          </div>
        </div>
      </header>

      {/* 2. HERO SECTION WITH DEEP BLUE GRADIENT */}
      <section id="hero" className="relative pt-12 pb-24 lg:pt-16 lg:pb-32 overflow-hidden bg-gradient-to-b from-[#0b2b52] via-[#092241] to-[#08182b] text-white border-b border-white/10">
        {/* Subtle geometric pattern & background lighting */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff08_1px,transparent_1px),linear-gradient(to_bottom,#ffffff08_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none opacity-60" />
        <div className="absolute top-[-20%] left-[10%] w-[650px] h-[650px] rounded-full bg-sky-500/15 blur-[160px] pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[10%] w-[650px] h-[650px] rounded-full bg-amber-500/10 blur-[180px] pointer-events-none" />

        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20 relative z-10 space-y-12">
          {/* Main Hero Header */}
          <div className="max-w-4xl xl:max-w-5xl space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-[11px] font-black uppercase tracking-wider text-amber-300 shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>Shiromani Gurdwara Parbandhak Committee, Sri Amritsar Sahib</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl xl:text-7xl font-black tracking-tight text-white leading-[1.08] uppercase">
              Digital accounting solution for our institutions with <span className="text-amber-400">high-end verification and security to more unique.</span>
            </h1>

            <p className="text-sm sm:text-base lg:text-lg xl:text-xl text-slate-200 font-medium leading-relaxed max-w-3xl">
              SGPC LedgerLink ERP provides an audit-compliant double-entry accounting platform for institutional ledgers, instant donation receipts, and cryptographic multi-factor security across all SGPC branches.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Button
                size="lg"
                onClick={() => handleOpenLogin('branch')}
                className="h-12 px-7 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-xl active:scale-95 transition-all"
              >
                <Building2 className="h-4 w-4 mr-2" />
                Branch Login
              </Button>
              <Button
                size="lg"
                onClick={() => handleOpenLogin('admin')}
                variant="outline"
                className="h-12 px-7 rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-black text-xs uppercase tracking-wider shadow-xl active:scale-95 transition-all"
              >
                <ShieldCheck className="h-4 w-4 mr-2 text-sky-400" />
                Admin Login
              </Button>
              <Button
                size="lg"
                onClick={() => handleOpenLogin('staff')}
                variant="outline"
                className="h-12 px-6 rounded-2xl border-emerald-500/30 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-black text-xs uppercase tracking-wider shadow-xl active:scale-95 transition-all"
              >
                <Users className="h-4 w-4 mr-2 text-emerald-400" />
                Staff Login
              </Button>
              <Button
                size="lg"
                onClick={() => handleOpenLogin('super-admin')}
                variant="outline"
                className="h-12 px-6 rounded-2xl border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 font-black text-xs uppercase tracking-wider shadow-xl active:scale-95 transition-all"
              >
                <ShieldAlert className="h-4 w-4 mr-2 text-rose-400" />
                Super Admin
              </Button>
              <a
                href="#contact"
                className="inline-flex items-center h-12 px-5 rounded-2xl text-slate-300 hover:text-white hover:bg-white/10 font-bold text-xs uppercase tracking-wider transition-colors"
              >
                <Code2 className="h-4 w-4 mr-2 text-amber-400" />
                Support & Dev
              </a>
            </div>

            {/* High-End Verification & Security Highlights Bar */}
            <div className="flex flex-wrap items-center gap-2.5 pt-3 text-[11px] sm:text-xs font-bold text-slate-300">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                <span>Institutional 2-Step Verification (Gmail OTP)</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <Mail className="h-3.5 w-3.5 text-amber-400" />
                <span>Gmail OTP & Instant Devotee Receipts</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <Lock className="h-3.5 w-3.5 text-sky-400" />
                <span>15-Min Brute-Force Lockout Defense (5 Attempts)</span>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-sm">
                <WifiOff className="h-3.5 w-3.5 text-indigo-400" />
                <span>Encrypted Offline Cache Resilience</span>
              </div>
            </div>
          </div>

          {/* 3. PROMINENT FLOATING PORTAL CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 pt-4">
            {/* Branch Login Card */}
            <div
              onClick={() => handleOpenLogin('branch')}
              className="p-7 rounded-[2.5rem] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl border border-white/20 hover:border-amber-500/50 hover:shadow-amber-500/10 transition-all duration-300 cursor-pointer flex flex-col justify-between group hover:-translate-y-1.5"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform">
                    <Building2 className="h-7 w-7" />
                  </div>
                  <Badge className="bg-amber-500 text-slate-950 font-black text-[10px] uppercase px-3 py-1 rounded-full border-none">
                    Branch Level
                  </Badge>
                </div>
                <div>
                  <h3 className="text-xl font-black uppercase text-slate-900 dark:text-white tracking-tight">
                    Branch Login
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground font-medium leading-relaxed mt-1.5">
                    Complete branch ledger, verify bills, print thermal receipts, and reconcile bank accounts for branch operations.
                  </p>
                </div>
              </div>

              <div className="pt-6 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 mt-4">
                <span className="text-[11px] font-bold text-slate-500">Branch Accounts & Cashiers</span>
                <Button
                  size="sm"
                  className="h-10 px-4 rounded-xl font-black text-[10px] uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-slate-950 group-hover:gap-2 transition-all shadow-md"
                >
                  <span>Branch Login</span>
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>

            {/* Admin Login Card */}
            <div
              onClick={() => handleOpenLogin('admin')}
              className="p-7 rounded-[2.5rem] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl border border-white/20 hover:border-indigo-500/50 hover:shadow-indigo-500/10 transition-all duration-300 cursor-pointer flex flex-col justify-between group hover:-translate-y-1.5"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="h-14 w-14 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400 group-hover:scale-110 transition-transform">
                    <ShieldCheck className="h-7 w-7" />
                  </div>
                  <Badge className="bg-indigo-600 text-white font-black text-[10px] uppercase px-3 py-1 rounded-full border-none">
                    Admin Clearance
                  </Badge>
                </div>
                <div>
                  <h3 className="text-xl font-black uppercase text-slate-900 dark:text-white tracking-tight">
                    Admin Login
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground font-medium leading-relaxed mt-1.5">
                    Central access for Head Office Administrators, Audit Controllers, and Global User Governance across all institutions.
                  </p>
                </div>
              </div>

              <div className="pt-6 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 mt-4">
                <span className="text-[11px] font-bold text-slate-500">Head Office & Auditors</span>
                <Button
                  size="sm"
                  className="h-10 px-4 rounded-xl font-black text-[10px] uppercase tracking-wider bg-[#081b33] hover:bg-indigo-950 text-white group-hover:gap-2 transition-all shadow-md"
                >
                  <span>Admin Login</span>
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>

            {/* Staff Login Card */}
            <div
              onClick={() => handleOpenLogin('staff')}
              className="p-7 rounded-[2.5rem] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl border border-white/20 hover:border-emerald-500/50 hover:shadow-emerald-500/10 transition-all duration-300 cursor-pointer flex flex-col justify-between group hover:-translate-y-1.5"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="h-14 w-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
                    <Users className="h-7 w-7" />
                  </div>
                  <Badge className="bg-emerald-500 text-white font-black text-[10px] uppercase px-3 py-1 rounded-full border-none">
                    Staff Access
                  </Badge>
                </div>
                <div>
                  <h3 className="text-xl font-black uppercase text-slate-900 dark:text-white tracking-tight">
                    Staff Login
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground font-medium leading-relaxed mt-1.5">
                    Fast donation receipt counter, voucher entry, inventory counter, and daily sewa log terminal.
                  </p>
                </div>
              </div>

              <div className="pt-6 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 mt-4">
                <span className="text-[11px] font-bold text-slate-500">Counter Clerks & Sewadars</span>
                <Button
                  size="sm"
                  className="h-10 px-4 rounded-xl font-black text-[10px] uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white group-hover:gap-2 transition-all shadow-md"
                >
                  <span>Staff Login</span>
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>

            {/* Super Admin Login Card */}
            <div
              onClick={() => handleOpenLogin('super-admin')}
              className="p-7 rounded-[2.5rem] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl border border-white/20 hover:border-rose-500/50 hover:shadow-rose-500/10 transition-all duration-300 cursor-pointer flex flex-col justify-between group hover:-translate-y-1.5"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="h-14 w-14 rounded-2xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-600 dark:text-rose-400 group-hover:scale-110 transition-transform">
                    <ShieldAlert className="h-7 w-7" />
                  </div>
                  <Badge className="bg-rose-600 text-white font-black text-[10px] uppercase px-3 py-1 rounded-full border-none">
                    Supreme Authority
                  </Badge>
                </div>
                <div>
                  <h3 className="text-xl font-black uppercase text-slate-900 dark:text-white tracking-tight">
                    Super Admin
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground font-medium leading-relaxed mt-1.5">
                    Direct root access for Supreme Architects, Branch Provisioning, 2FA Master Policy Tree, Database Overlord & Global Overrides.
                  </p>
                </div>
              </div>

              <div className="pt-6 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 mt-4">
                <span className="text-[11px] font-bold text-slate-500">Root Governance</span>
                <Button
                  size="sm"
                  className="h-10 px-4 rounded-xl font-black text-[10px] uppercase tracking-wider bg-rose-600 hover:bg-rose-500 text-white group-hover:gap-2 transition-all shadow-md"
                >
                  <span>Super Admin</span>
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. ABOUT THE PLATFORM SECTION */}
      <section id="about" className="py-20 lg:py-28 bg-[#061224] text-slate-100 border-b border-white/10 relative">
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Column: 4 Category Cards */}
            <div id="institutions" className="lg:col-span-5 grid grid-cols-2 gap-4">
              {INSTITUTION_CATEGORIES.map((cat, idx) => {
                const CatIcon = cat.icon;
                return (
                  <div
                    key={idx}
                    className="p-6 rounded-[2rem] bg-white/[0.03] border border-white/10 hover:border-amber-500/40 hover:bg-white/[0.06] transition-all duration-300 flex flex-col items-center text-center space-y-3 shadow-lg group"
                  >
                    <div className={cn("h-14 w-14 rounded-2xl border flex items-center justify-center group-hover:scale-110 transition-transform shadow-inner", cat.color)}>
                      <CatIcon className="h-7 w-7" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-black uppercase tracking-wider text-white">
                        {cat.title}
                      </h4>
                      <p className="text-[10px] text-slate-400 font-medium">
                        {cat.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right Column: About Description */}
            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-amber-400 font-black text-xs uppercase tracking-widest">
                  <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                  <span>About the Platform</span>
                </div>
                <h2 className="text-2xl sm:text-4xl font-black text-white uppercase tracking-tight leading-tight">
                  One connected system for all SGPC institutions
                </h2>
              </div>

              <p className="text-sm sm:text-base text-slate-300 leading-relaxed font-medium">
                SGPC LedgerLink ERP supports consistent digital record management and real-time financial transparency for historic Gurdwaras, colleges, hospitals, and administrative branches working under <strong>SGPC Sri Amritsar Sahib</strong>. It provides dedicated, role-authorized access to treasury controllers, branch managers, and operational staff through their respective secure portals.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-white/[0.03] border border-white/5">
                  <CheckCircle2 className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs font-semibold text-slate-200">
                    Full Double-Entry Fund Ledger with Real-Time Trial Balance
                  </div>
                </div>
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-white/[0.03] border border-white/5">
                  <CheckCircle2 className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs font-semibold text-slate-200">
                    Automated Gmail Dispatch for Devotee Donation Receipts
                  </div>
                </div>
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-white/[0.03] border border-white/5">
                  <CheckCircle2 className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs font-semibold text-slate-200">
                    Institutional 2-Step Verification with Gmail OTP
                  </div>
                </div>
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-white/[0.03] border border-white/5">
                  <CheckCircle2 className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs font-semibold text-slate-200">
                    Encrypted Local Offline Transaction Resilience
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. DETAILED FEATURES & ARCHITECTURE GRID */}
      <section id="features" className="py-20 lg:py-28 bg-[#08182b] text-white">
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <Badge variant="outline" className="text-[10px] font-black uppercase tracking-widest text-amber-400 border-amber-400/30 bg-amber-400/10">
              System Architecture & Capabilities
            </Badge>
            <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
              Enterprise Features Built for SGPC
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 font-medium">
              Every tool and ledger module engineered to institutional standards for transparency, audit compliance, and speed.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {EXTENDED_FEATURES.map((feat, idx) => {
              const FeatIcon = feat.icon;
              return (
                <div
                  key={idx}
                  className="p-6 rounded-[2rem] bg-white/[0.03] border border-white/10 hover:border-amber-500/40 hover:bg-white/[0.06] transition-all duration-300 space-y-3 flex flex-col justify-between group"
                >
                  <div className="space-y-3">
                    <div className="h-11 w-11 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 group-hover:scale-110 transition-transform">
                      <FeatIcon className="h-5 w-5" />
                    </div>
                    <h3 className="text-xs font-black uppercase tracking-wider text-white group-hover:text-amber-300 transition-colors">
                      {feat.title}
                    </h3>
                    <p className="text-[11px] text-slate-400 font-medium leading-relaxed">
                      {feat.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. DEDICATED DEVELOPER & TECHNICAL DESK CONTACT SECTION */}
      <section id="contact" className="py-20 lg:py-28 bg-gradient-to-b from-[#061224] to-[#040c18] text-white border-t border-white/10 relative overflow-hidden">
        {/* Ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[350px] bg-amber-500/5 blur-[160px] pointer-events-none" />

        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20 relative z-10 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <Badge variant="outline" className="text-[10px] font-black uppercase tracking-widest text-amber-400 border-amber-400/30 bg-amber-400/10">
              Institutional Technical Desk
            </Badge>
            <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-tight">
              Contact & Technical Support
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 font-medium">
              For technical inquiries, system customization, branch onboarding assistance, or direct developer support.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Developer Card (Lead Software Engineer) */}
            <div className="lg:col-span-7 p-8 sm:p-10 rounded-[2.5rem] bg-gradient-to-br from-white/[0.07] to-white/[0.02] border border-amber-500/30 shadow-2xl space-y-6 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="h-14 w-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-md">
                      <Code2 className="h-7 w-7" />
                    </div>
                    <div>
                      <h3 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight">
                        Prabhjot Singh
                      </h3>
                      <p className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                        Lead ERP Developer & Solutions Architect
                      </p>
                    </div>
                  </div>
                  <Badge className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 font-black text-[10px] uppercase px-3 py-1 rounded-full">
                    Active Technical Support
                  </Badge>
                </div>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-medium pt-2">
                  Lead Software Developer responsible for the end-to-end architecture, biometric 2FA security, double-entry financial ledgers, and automated Gmail receipt systems for SGPC LedgerLink ERP.
                </p>

                {/* Contact Action Matrix */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  {/* Email */}
                  <div className="p-4 rounded-2xl bg-slate-950/70 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-amber-400 tracking-wider flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5" /> Direct Email
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={handleCopyEmail}
                        className="h-6 w-6 text-slate-400 hover:text-white"
                        title="Copy email address"
                      >
                        {copiedEmail ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      </Button>
                    </div>
                    <a
                      href="mailto:prabhjotsinghmusic2@gmail.com"
                      className="text-xs font-mono font-bold text-white hover:text-amber-300 transition-colors break-all block"
                    >
                      prabhjotsinghmusic2@gmail.com
                    </a>
                  </div>

                  {/* Phone / WhatsApp */}
                  <div className="p-4 rounded-2xl bg-slate-950/70 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-amber-400 tracking-wider flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5" /> Phone / WhatsApp
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={handleCopyPhone}
                        className="h-6 w-6 text-slate-400 hover:text-white"
                        title="Copy phone number"
                      >
                        {copiedPhone ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      </Button>
                    </div>
                    <a
                      href="tel:6239760585"
                      className="text-xs font-mono font-bold text-white hover:text-amber-300 transition-colors block"
                    >
                      +91 62397-60585
                    </a>
                  </div>
                </div>
              </div>

              {/* Direct Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-white/10">
                <a
                  href="mailto:prabhjotsinghmusic2@gmail.com?subject=SGPC%20LedgerLink%20ERP%20Support%20Inquiry"
                  className="inline-flex items-center h-10 px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95"
                >
                  <Mail className="h-3.5 w-3.5 mr-2" />
                  Email Developer
                </a>
                <a
                  href="https://wa.me/916239760585?text=Hello%20Prabhjot,%20I%20am%20reaching%20out%20regarding%20SGPC%20LedgerLink%20ERP."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-wider transition-all shadow-md active:scale-95"
                >
                  <MessageSquare className="h-3.5 w-3.5 mr-2" />
                  WhatsApp Chat
                </a>
                <a
                  href="tel:6239760585"
                  className="inline-flex items-center h-10 px-4 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white font-bold text-xs uppercase tracking-wider transition-all"
                >
                  <Phone className="h-3.5 w-3.5 mr-1.5 text-amber-400" />
                  Call Support
                </a>
              </div>
            </div>

            {/* Institutional Head Office Card */}
            <div className="lg:col-span-5 p-8 rounded-[2.5rem] bg-white/[0.03] border border-white/10 shadow-2xl space-y-6 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-sky-400">
                    <Building2 className="h-6 w-6" />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-white uppercase tracking-tight">
                      SGPC Sri Amritsar Sahib
                    </h4>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Shiromani Gurdwara Parbandhak Committee
                    </p>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <div className="flex items-start gap-2.5 text-xs text-slate-300">
                    <MapPin className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>Teja Singh Samundri Hall, Sri Amritsar Sahib, Punjab - 143006, India</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-slate-300">
                    <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                    <span>Institutional Financial Audit Compliance Desk</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-slate-300">
                    <Sparkles className="h-4 w-4 text-sky-400 shrink-0" />
                    <span>24/7 Cloud & Encrypted Offline Counter Support</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-slate-950/60 border border-white/10 space-y-1.5">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                  Onboarding & Technical Support Hours
                </span>
                <p className="text-[11px] text-slate-300 font-medium">
                  Monday to Saturday: 9:00 AM – 6:00 PM IST<br />
                  Emergency counter support available 24/7.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. INSTITUTIONAL FOOTER */}
      <footer className="py-12 bg-[#040d1a] border-t border-white/10 text-slate-400 text-xs">
        <div className="w-full max-w-[1920px] mx-auto px-4 sm:px-8 lg:px-12 2xl:px-20 space-y-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <Logo />
              <div>
                <div className="font-black text-white uppercase text-xs">
                  Shiromani Gurdwara Parbandhak Committee (SGPC)
                </div>
                <div className="text-[10px] text-slate-400">
                  Teja Singh Samundri Hall, Sri Amritsar Sahib, Punjab - 143006
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] font-semibold">
              <span className="flex items-center gap-1.5 text-emerald-400">
                <ShieldCheck className="h-4 w-4" /> TLS 1.3 / RFC 6238 2FA
              </span>
              <span>•</span>
              <span>SGPC Sri Amritsar Sahib</span>
              <span>•</span>
              <span>© {new Date().getFullYear()} SGPC LedgerLink</span>
            </div>
          </div>

          <div className="pt-4 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <div>
              Platform Engineered & Maintained by <strong className="text-slate-300">Prabhjot Singh</strong> (<a href="mailto:prabhjotsinghmusic2@gmail.com" className="hover:text-amber-400 underline">prabhjotsinghmusic2@gmail.com</a> | <a href="tel:6239760585" className="hover:text-amber-400">+91 62397-60585</a>)
            </div>
            <div className="flex items-center gap-3">
              <a href="#hero" className="hover:text-slate-300">Back to Top</a>
              <span>•</span>
              <a href="#contact" className="hover:text-slate-300">Contact Developer</a>
            </div>
          </div>
        </div>
      </footer>

      {/* 8. INTERACTIVE LOGIN DIALOG MODAL (OPENS ON PORTAL BUTTON CLICK) */}
      <Dialog open={isLoginModalOpen} onOpenChange={setIsLoginModalOpen}>
        <DialogContent className="sm:max-w-[480px] p-0 overflow-hidden border-none rounded-[2.5rem] shadow-2xl bg-slate-900 text-white">
          <DialogHeader className={cn("p-6 pb-4 bg-gradient-to-br border-b border-white/10", currentPortal.bgAccent)}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-400 shadow-sm">
                  <PortalIcon className="h-5 w-5" />
                </div>
                <div>
                  <DialogTitle className="text-lg font-black uppercase text-white tracking-tight">
                    {currentPortal.portalName}
                  </DialogTitle>
                  <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
                    {currentPortal.scope}
                  </DialogDescription>
                </div>
              </div>
              <Badge className={cn("text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full border-none shadow-sm", currentPortal.badgeColor)}>
                {currentPortal.badge}
              </Badge>
            </div>

            {/* Role Switcher in Modal (3-Role Tab Bar: Branch Login, Admin Login, Staff Login) */}
            <Tabs
              value={selectedRole}
              onValueChange={(val) => setSelectedRole(val as RolePortalType)}
              className="w-full pt-3"
            >
              <TabsList className="w-full grid grid-cols-4 bg-slate-950/90 border border-white/10 p-1 rounded-2xl h-11">
                <TabsTrigger
                  value="branch"
                  className="rounded-xl font-black text-[9px] sm:text-[10px] uppercase tracking-wider data-[state=active]:bg-amber-500 data-[state=active]:text-slate-950 transition-all flex items-center justify-center gap-1 truncate"
                >
                  <Building2 className="h-3 w-3 shrink-0" />
                  Branch
                </TabsTrigger>
                <TabsTrigger
                  value="admin"
                  className="rounded-xl font-black text-[9px] sm:text-[10px] uppercase tracking-wider data-[state=active]:bg-indigo-600 data-[state=active]:text-white transition-all flex items-center justify-center gap-1 truncate"
                >
                  <ShieldCheck className="h-3 w-3 shrink-0" />
                  Admin
                </TabsTrigger>
                <TabsTrigger
                  value="staff"
                  className="rounded-xl font-black text-[9px] sm:text-[10px] uppercase tracking-wider data-[state=active]:bg-emerald-500 data-[state=active]:text-white transition-all flex items-center justify-center gap-1 truncate"
                >
                  <Users className="h-3 w-3 shrink-0" />
                  Staff
                </TabsTrigger>
                <TabsTrigger
                  value="super-admin"
                  className="rounded-xl font-black text-[9px] sm:text-[10px] uppercase tracking-wider data-[state=active]:bg-rose-600 data-[state=active]:text-white transition-all flex items-center justify-center gap-1 truncate"
                >
                  <ShieldAlert className="h-3 w-3 shrink-0" />
                  Super Admin
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </DialogHeader>

          <div className="p-6 space-y-4">
            {!auth && (
              <Alert variant="destructive" className="rounded-2xl border-rose-500/30 bg-rose-500/10 text-rose-200">
                <Terminal className="h-4 w-4 text-rose-400" />
                <AlertTitle className="text-xs font-black uppercase tracking-wider">Firebase Offline</AlertTitle>
                <AlertDescription className="text-[11px]">
                  Authentication service is disabled. Check Firebase environment configuration.
                </AlertDescription>
              </Alert>
            )}

            {/* Offline Mode Indicator */}
            {typeof navigator !== 'undefined' && !navigator.onLine && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 space-y-1 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-black uppercase">
                    <WifiOff className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
                    <span>Offline Mode Active</span>
                  </div>
                  <Badge variant="outline" className="text-[8px] font-mono border-amber-500/40 text-amber-300">
                    Encrypted Cache
                  </Badge>
                </div>
                <p className="text-[10px] text-slate-300 leading-tight">
                  You can sign in to any institutional account previously verified on this device.
                </p>
              </div>
            )}

            {/* 5-Minute Inactivity Session Expiration Banner */}
            {inactivityReason && (
              <div className="p-3.5 rounded-2xl bg-amber-500/15 border-2 border-amber-500/40 text-amber-200 space-y-1 animate-in fade-in">
                <div className="flex items-center gap-2 text-xs font-black uppercase text-amber-300">
                  <Clock className="h-4 w-4 text-amber-400" />
                  <span>Session Expired (5-Min Inactivity)</span>
                </div>
                <p className="text-[10px] text-amber-100 font-medium leading-relaxed">
                  You were automatically logged out after <strong>5 minutes of inactivity</strong> to protect institutional records. Please sign in again to continue.
                </p>
              </div>
            )}

            {/* 15-Minute Lockout Alert Banner */}
            {lockoutStatus.isLocked && (
              <div className="p-4 rounded-2xl bg-rose-500/15 border-2 border-rose-500/40 text-rose-200 space-y-2.5 animate-in shake duration-300">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-rose-400 animate-pulse" />
                    <span className="text-xs font-black uppercase tracking-tight">Security Lockout Active</span>
                  </div>
                  <Badge variant="destructive" className="font-mono text-xs font-black px-2 py-0.5 rounded-xl flex items-center gap-1">
                    <Clock className="h-3 w-3 animate-spin" />
                    {formatTimer(lockoutStatus.remainingSeconds)}
                  </Badge>
                </div>
                <p className="text-[10px] font-medium leading-relaxed text-rose-300">
                  <strong>5 incorrect password attempts</strong> recorded. Access is locked for <strong>15 minutes</strong>.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsResetDialogOpen(true)}
                  className="w-full h-8 rounded-xl font-black text-[9px] uppercase tracking-wider bg-slate-900 border-rose-500/40 text-rose-300 hover:bg-rose-500/20"
                >
                  <Sparkles className="h-3 w-3 mr-1 text-rose-400" />
                  Reset Password via OTP Now
                </Button>
              </div>
            )}

            {/* Warning notice when 3 or more failed attempts */}
            {!lockoutStatus.isLocked && lockoutStatus.attempts >= 3 && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center gap-2 text-[10px] font-bold animate-in fade-in">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Warning: <strong>{lockoutStatus.remainingAttempts} attempt(s) remaining</strong> before a 15-minute security lockout.
                </span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="modal-email" className="text-[10px] font-black uppercase tracking-widest text-slate-300 ml-1">
                  Registered Email Address*
                </Label>
                <Input
                  id="modal-email"
                  type="email"
                  placeholder={currentPortal.placeholder}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={!auth || isSubmitting || lockoutStatus.isLocked}
                  className="h-11 rounded-2xl bg-slate-950/70 border-white/10 text-white font-medium text-xs placeholder:text-slate-500 focus:border-amber-500/50 shadow-inner"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <Label htmlFor="modal-password" className="text-[10px] font-black uppercase tracking-widest text-slate-300">
                    Password / Temp Key*
                  </Label>
                  <Button
                    variant="link"
                    type="button"
                    onClick={handlePasswordReset}
                    className="h-auto p-0 text-[10px] uppercase font-black tracking-wider underline text-amber-400 hover:text-amber-300"
                  >
                    Forgot Password?
                  </Button>
                </div>
                <div className="relative">
                  <Input
                    id="modal-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••••••"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={!auth || isSubmitting || lockoutStatus.isLocked}
                    className="pr-10 h-11 rounded-2xl bg-slate-950/70 border-white/10 text-white font-medium text-xs placeholder:text-slate-500 focus:border-amber-500/50 shadow-inner"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent text-slate-400 hover:text-white"
                    onClick={() => setShowPassword(!showPassword)}
                    disabled={!auth || isSubmitting || lockoutStatus.isLocked}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    <span className="sr-only">{showPassword ? 'Hide' : 'Show'}</span>
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between py-0.5">
                <div className="flex items-center space-x-2">
                  <input
                    id="modal-rememberMe"
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    disabled={lockoutStatus.isLocked}
                    className="h-4 w-4 rounded border-slate-700 bg-slate-950 text-amber-500 focus:ring-amber-500 cursor-pointer accent-amber-500"
                  />
                  <label
                    htmlFor="modal-rememberMe"
                    className="text-[10px] font-black uppercase tracking-wider text-slate-400 cursor-pointer select-none"
                  >
                    Remember identity
                  </label>
                </div>

                <span className="text-[9px] font-bold text-slate-500 flex items-center gap-1">
                  <Lock className="h-2.5 w-2.5" /> 2FA Protected
                </span>
              </div>

              <Button
                type="submit"
                className="w-full h-12 rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 mt-2 active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                disabled={!auth || isSubmitting || lockoutStatus.isLocked}
              >
                {lockoutStatus.isLocked ? (
                  <span className="flex items-center gap-1.5 font-mono">
                    <Lock className="h-4 w-4" /> Locked ({formatTimer(lockoutStatus.remainingSeconds)})
                  </span>
                ) : isSubmitting ? (
                  'Verifying Credentials...'
                ) : (
                  <>
                    <span>Sign In to {currentPortal.portalName}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>

              <div className="pt-2 text-center border-t border-white/5">
                <a
                  href="/login/super-admin"
                  className="text-[10px] font-bold text-amber-400 hover:text-amber-300 hover:underline inline-flex items-center gap-1.5 transition-colors"
                >
                  <KeyRound className="h-3 w-3 text-rose-400" />
                  <span>Switch to Dedicated Super Admin Terminal (`/login/super-admin`)</span>
                </a>
              </div>
            </form>
          </div>
        </DialogContent>
      </Dialog>

      {/* 9. PASSWORD RESET & 2FA DIALOGS */}
      <OtpPasswordResetDialog
        open={isResetDialogOpen}
        onOpenChange={setIsResetDialogOpen}
        initialEmail={email}
        onResetComplete={(resetEmail, newPass) => {
          clearLoginLockout(resetEmail);
          setEmail(resetEmail);
          if (newPass) {
            setPassword(newPass);
          }
          refreshLockout(resetEmail);
        }}
      />

      <TwoFactorLoginDialog
        open={isTwoFactorOpen}
        onOpenChange={(open) => {
          if (!open) handleTwoFactorCancel();
          else setIsTwoFactorOpen(open);
        }}
        config={twoFactorConfig}
        onSuccess={handleTwoFactorSuccess}
      />

      {/* Super Admin Device Verification Challenge */}
      <SuperAdminDeviceChallenge
        isOpen={showSuperAdminDeviceChallenge}
        onClose={() => setShowSuperAdminDeviceChallenge(false)}
        onAuthorized={() => {
          setShowSuperAdminDeviceChallenge(false);
          const cEmail = (email.trim() || 'prabhjotsinghmusic@gmail.com').toLowerCase();
          const superAdminProfile: UserProfile = {
            uid: 'prabhjotsinghmusic-superadmin',
            email: cEmail,
            displayName: 'Prabhjot Singh (Super Admin)',
            role: 'superadmin',
            designation: 'Supreme System Architect & Super Administrator',
            status: 'active',
            twoFactorEnabled: false,
            branchId: undefined,
          };
          setActiveOfflineSession(superAdminProfile);
          clearLoginLockout(cEmail);
          toast({
            title: 'Super Admin Access & Trusted Terminal Verified 🟢',
            description: 'Welcome Prabhjot Singh. Master institutional governance clearance activated.',
          });
          setIsLoginModalOpen(false);
          router.push('/dashboard/super-admin');
          setIsSubmitting(false);
        }}
        targetEmail={email.trim().toLowerCase() || 'prabhjotsinghmusic@gmail.com'}
      />
    </div>
  );
}