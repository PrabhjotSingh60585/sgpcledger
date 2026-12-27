'use client';

import { useState, useEffect } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useUser, useAuth, firestore } from '@/firebase';
import { doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Users, Eye, EyeOff, Lock, UserPlus, CheckCircle2, AlertCircle, Loader2, Sparkles, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import { OtpPasswordResetDialog } from '@/components/auth/otp-password-reset-dialog';
import { TwoFactorLoginDialog, type TwoFactorChallengeConfig } from '@/components/auth/two-factor-login-dialog';
import { getLoginLockoutStatus, recordFailedLoginAttempt, clearLoginLockout } from '@/lib/login-lockout';
import { LockedAccount2FAUnlock } from '@/components/auth/locked-account-2fa-unlock';
import { cacheOfflineUserCredentials, verifyOfflineCredentials, setActiveOfflineSession } from '@/lib/offline-auth';
import { Checkbox } from '@/components/ui/checkbox';
import { loadRememberedCredentials, handleRememberMeAndDeviceTrust } from '@/lib/remember-device-auth';
import { ensureLocalStorageQuota } from '@/lib/storage-safety';
import { getAuthErrorMessage } from '@/lib/auth-error';
import Link from 'next/link';
import '@/app/login/portal-gallery.css';

export default function StaffLoginPage() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [isCodeVerified, setIsCodeVerified] = useState(false);
  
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
    branchId?: string;
    branchName?: string;
    branchCode?: string;
    email?: string;
    staffId?: string;
    employeeId?: string;
    employeeDocId?: string;
    biometricId?: string;
    groupId?: string;
    groupName?: string;
    contractType?: string;
    photoUrl?: string;
    fatherOrHusbandName?: string;
    dateOfBirth?: string;
    appointmentDate?: string;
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

  // Support direct entry to signup mode via URL query parameter ?signup=true
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('signup') === 'true' || params.get('register') === 'true') {
        setIsSignUp(true);
      }
      const initialCode = params.get('code');
      if (initialCode) {
        setSignupCode(initialCode.toUpperCase());
      }
    }
  }, []);

  useEffect(() => {
    ensureLocalStorageQuota();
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
  }, []);

  useEffect(() => {
    if (email) setLockoutStatus(getLoginLockoutStatus(email));
  }, [email]);

  useEffect(() => {
    if (!lockoutStatus.isLocked || lockoutStatus.remainingSeconds <= 0) return;
    const iv = setInterval(() => { if (email) setLockoutStatus(getLoginLockoutStatus(email)); }, 1000);
    return () => clearInterval(iv);
  }, [lockoutStatus.isLocked, lockoutStatus.remainingSeconds, email]);

  const handleVerifyCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = signupCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean || clean.length < 3) {
      setCodeLookupError('Please enter a valid signup code (at least 3 characters).');
      return;
    }

    setIsValidatingCode(true);
    setCodeLookupError(null);

    try {
      const res = await fetch(`/api/auth/staff-signup?code=${encodeURIComponent(clean)}`, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });

      const contentType = res.headers.get('content-type') || '';
      let data: any = null;
      if (contentType.includes('application/json')) {
        data = await res.json().catch(() => null);
      } else {
        const responseText = await res.text().catch(() => '');
        console.error('[Staff Signup Verification] Expected JSON from API.', {
          status: res.status,
          contentType,
          responsePreview: responseText.slice(0, 160),
        });
        throw new Error(
          res.status >= 500
            ? 'The staff verification service is temporarily unavailable. Please try again shortly.'
            : 'The verification endpoint returned an unexpected response. Please refresh and try again.'
        );
      }

      if (res.ok && data?.success) {
        setVerifiedStaffInfo({
          officialName: data.officialName || data.name,
          designation: data.designation,
          branchId: data.branchId,
          branchName: data.branchName || data.branchId,
          branchCode: data.branchCode || '',
          email: data.email,
          staffId: data.staffId || data.code,
          employeeId: data.employeeId || data.staffId || data.code,
          employeeDocId: data.employeeDocId || '',
          biometricId: data.biometricId || '',
          groupId: data.groupId || '',
          groupName: data.groupName || '',
          contractType: data.contractType || '',
          photoUrl: data.photoUrl || '',
          fatherOrHusbandName: data.fatherOrHusbandName || '',
          dateOfBirth: data.dateOfBirth || '',
          appointmentDate: data.appointmentDate || '',
        });
        if (data.officialName || data.name) setName(data.officialName || data.name);
        if (data.email) setEmail(data.email);
        setIsCodeVerified(true);
        setCodeLookupError(null);
        toast({
          title: 'Code Verified Successfully',
          description: `Welcome, ${data.officialName || 'Staff Member'}! Please create your credentials to complete registration.`,
        });
        return;
      }

      // If code was already redeemed by an active account, notify user
      if (data && data.isRedeemed) {
        setVerifiedStaffInfo(null);
        setIsCodeVerified(false);
        setCodeLookupError(data.error);
        return;
      }

      // Client-side Firestore fallback check if API was unreachable or didn't match
      if (firestore) {
        try {
          const matchCode = clean.match(/^([A-Z0-9]+?)0*(\d+)$/);
          const prefixPart = matchCode ? matchCode[1] : '';
          const seqNum = matchCode ? parseInt(matchCode[2], 10) : null;
          const unpadded = matchCode ? `${prefixPart}${matchCode[2]}` : clean;
          const padded2 = matchCode && seqNum !== null ? `${prefixPart}${String(seqNum).padStart(2, '0')}` : clean;
          const padded3 = matchCode && seqNum !== null ? `${prefixPart}${String(seqNum).padStart(3, '0')}` : clean;
          const candidates = Array.from(new Set([clean, clean.toLowerCase(), unpadded, padded2, padded3]));

          const empColl = collection(firestore, 'employees');
          let empSnap: any = { empty: true, docs: [] };

          for (const cand of candidates) {
            let snap = await getDocs(query(empColl, where('signupCode', '==', cand)));
            if (!snap.empty) { empSnap = snap; break; }
            snap = await getDocs(query(empColl, where('employeeId', '==', cand)));
            if (!snap.empty) { empSnap = snap; break; }
            snap = await getDocs(query(empColl, where('staffId', '==', cand)));
            if (!snap.empty) { empSnap = snap; break; }
          }

          if (empSnap.empty) {
            const allEmp = await getDocs(empColl);
            let matchedDoc = allEmp.docs.find(d => {
              const data = d.data();
              const normalizeCode = (value: unknown) => String(value ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
              const c = normalizeCode(data?.signupCode);
              const eid = normalizeCode(data?.employeeId);
              const sid = normalizeCode(data?.staffId);
              const bid = normalizeCode(data?.biometricId);
              const did = normalizeCode(d.id);
              return (
                candidates.some(cand => {
                  const normalizedCandidate = normalizeCode(cand);
                  return normalizedCandidate === c || normalizedCandidate === eid || normalizedCandidate === sid || normalizedCandidate === bid || normalizedCandidate === did;
                })
              );
            });

            if (!matchedDoc && prefixPart && seqNum !== null) {
              const branchEmployees = allEmp.docs.filter(d => {
                const data = d.data();
                const bId = String(data?.branchId || '').trim().toUpperCase();
                const bName = String(data?.branchName || '').trim().toUpperCase();
                const sc = String(data?.signupCode || '').trim().toUpperCase();
                if (prefixPart === 'YORU' || prefixPart === 'BAS') {
                  return (
                    bId.includes('YORU') ||
                    bId.includes('BABA') ||
                    bName.includes('NABHA') ||
                    bName.includes('AJAPAL') ||
                    sc.startsWith('YORU') ||
                    sc.startsWith('BAS')
                  );
                }
                return bId.startsWith(prefixPart) || sc.startsWith(prefixPart);
              });

              matchedDoc = branchEmployees.find((d, idx) => {
                const data = d.data();
                const sr = Number(data?.srNo || data?.serialNo || data?.order);
                if (sr === seqNum) return true;
                if (idx + 1 === seqNum) return true;
                return false;
              });
            }

            if (matchedDoc) {
              empSnap = { empty: false, docs: [matchedDoc] } as any;
            }
          }

          if (!empSnap.empty) {
            const empData = empSnap.docs[0].data();
            if (empData.status && String(empData.status).toLowerCase() === 'inactive') {
              setVerifiedStaffInfo(null);
              setIsCodeVerified(false);
              setCodeLookupError('This staff record is currently inactive.');
              return;
            }
            if (empData.signupCodeConsumed === true || empData.signupRedeemedAt || empData.signupRedeemedBy) {
              setVerifiedStaffInfo(null);
              setIsCodeVerified(false);
              setCodeLookupError('This signup code has already been used and cannot be reused. Contact your Branch Administrator for a new code.');
              return;
            }
            if (empData.signupCodeExpiresAt) {
              const expTime = new Date(empData.signupCodeExpiresAt).getTime();
              if (Number.isFinite(expTime) && Date.now() > expTime) {
                setVerifiedStaffInfo(null);
                setIsCodeVerified(false);
                setCodeLookupError('This signup code has expired. Request a newly generated code from an administrator.');
                return;
              }
            }
            const offName = empData.name || '';
            const empDocId = empSnap.docs[0].id;
            setVerifiedStaffInfo({
              officialName: offName,
              designation: empData.designation || 'Staff Member',
              branchId: empData.branchId,
              branchName: empData.branchName || empData.branchId || '',
              branchCode: empData.branchCode || '',
              email: empData.userEmail || empData.personalEmail || empData.officialEmail || empData.email || '',
              staffId: empData.employeeId || empData.staffId || clean,
              employeeId: empData.employeeId || empData.empCode || '',
              employeeDocId: empDocId,
              biometricId: empData.biometricId || '',
              groupId: empData.groupId || '',
              groupName: empData.groupName || '',
              contractType: empData.contractType || '',
              photoUrl: empData.photoUrl || '',
              fatherOrHusbandName: empData.fatherOrHusbandName || '',
              dateOfBirth: empData.dateOfBirth || '',
              appointmentDate: empData.appointmentDate || '',
            });
            if (offName) setName(offName);
            if (empData.userEmail || empData.personalEmail || empData.email) {
              setEmail(empData.userEmail || empData.personalEmail || empData.email);
            }
            setIsCodeVerified(true);
            setCodeLookupError(null);
            toast({
              title: 'Code Verified Successfully',
              description: `Welcome, ${offName || 'Staff Member'}! Please create your credentials to complete registration.`,
            });
            return;
          }
        } catch (fsErr) {
          console.warn('[Client Firestore Code Verification Notice]:', fsErr);
        }
      }

      setVerifiedStaffInfo(null);
      setIsCodeVerified(false);
      setCodeLookupError(
        data?.error ||
        (res.status === 404
          ? `Signup code "${clean}" not found in staff registry.`
          : `Verification failed (HTTP ${res.status}). Please try again.`)
      );
      return;
    } catch (err: unknown) {
      setVerifiedStaffInfo(null);
      setIsCodeVerified(false);
      setCodeLookupError((err instanceof Error ? err.message : String(err)) || 'Error validating signup code.');
    } finally {
      setIsValidatingCode(false);
    }
  };

  const resetVerification = () => {
    setIsCodeVerified(false);
    setVerifiedStaffInfo(null);
    setCodeLookupError(null);
    setPassword('');
  };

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
    let cleanEmail = email.trim().toLowerCase();

    // If signing in (not signup) and the identifier does not contain '@', resolve Staff ID to registered email
    if (!isSignUp && !cleanEmail.includes('@')) {
      const rawIdentifier = email.trim();
      try {
        const lookupRes = await fetch('/api/auth/staff-lookup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: rawIdentifier }),
        });
        const lookupData = await lookupRes.json();
        if (!lookupRes.ok || !lookupData?.success || !lookupData?.email) {
          toast({
            variant: 'destructive',
            title: 'Staff Identifier Not Found',
            description: lookupData?.error || `No staff account found matching "${rawIdentifier}". Please check your Staff ID or enter your registered email.`,
          });
          setIsSubmitting(false);
          return;
        }
        cleanEmail = lookupData.email.toLowerCase();
      } catch (lookupErr: unknown) {
        toast({
          variant: 'destructive',
          title: 'Lookup Error',
          description: 'Could not resolve Staff ID. Please sign in with your registered email.',
        });
        setIsSubmitting(false);
        return;
      }
    }

    if (isSignUp) {
        const normalizedSignupCode = signupCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!normalizedSignupCode) {
            toast({ variant: 'destructive', title: 'Staff Signup Code Required', description: 'Please enter your unique Staff Signup Code (e.g. BAS01, NAB02).' });
            setIsSubmitting(false);
            return;
        }

        try {
            let userUid = '';
            let staffProfileData: any = null;
            let apiMessage = '';

            // Step 1: The server is the single source of truth for signup-code redemption.
            // Do not create a client-side account if the API fails: that bypasses atomic
            // code redemption and leaves orphaned accounts that never appear in Branch Users.
            let res: Response;
            try {
              res = await fetch('/api/auth/staff-signup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  signupCode: normalizedSignupCode,
                  email: cleanEmail,
                  password,
                  name: (name || verifiedStaffInfo?.officialName || '').trim() || undefined,
                }),
              });
            } catch {
              throw new Error('Staff registration service could not be reached. Please try again; no client-side account was created.');
            }

            const data: any = await res.json().catch(() => null);
            if (!res.ok || !data?.success) {
              throw new Error(data?.error || `Staff registration failed (HTTP ${res.status}). Please retry or contact your Branch Manager.`);
            }
            apiMessage = data.message || 'Staff registration successful.';
            staffProfileData = data.staff || null;

            // Step 2: API has already created the Auth account and atomically linked the
            // staff dossier. Only sign in here; never create a second account as fallback.
            let cred: any;
            try {
              cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
            } catch {
              throw new Error('The signup code was processed, but automatic sign-in failed. Please sign in with the same email and password instead of registering again.');
            }

            if (!cred?.user?.uid) {
              throw new Error('Could not establish staff authentication session.');
            }

            userUid = cred.user.uid;

            // Step 3: Ensure Firestore users/{uid} document is created and has role: 'user'
            const officialDisplayName = (name || verifiedStaffInfo?.officialName || cred.user.displayName || cleanEmail.split('@')[0]).trim();
            const staffDesignation = verifiedStaffInfo?.designation || staffProfileData?.designation || 'Staff Member';
            const staffBranchId = verifiedStaffInfo?.branchId || staffProfileData?.branchId || verifiedStaffInfo?.branchName || '';
            const staffBranchCode = verifiedStaffInfo?.branchCode || staffProfileData?.branchCode || normalizedSignupCode.replace(/\d+$/, '');
            const staffEmployeeId = verifiedStaffInfo?.staffId || staffProfileData?.employeeId || normalizedSignupCode;
            const staffBiometricId = verifiedStaffInfo?.biometricId || staffProfileData?.biometricId || '';
            const staffGroupId = verifiedStaffInfo?.groupId || staffProfileData?.groupId || '';
            const staffGroupName = verifiedStaffInfo?.groupName || staffProfileData?.groupName || '';
            const staffContractType = verifiedStaffInfo?.contractType || staffProfileData?.contractType || '';
            const staffPhotoUrl = verifiedStaffInfo?.photoUrl || staffProfileData?.photoUrl || '';
            const linkedEmpDocId = verifiedStaffInfo?.employeeDocId || staffProfileData?.employeeDocId || '';

            const profileToSave: Record<string, any> = {
              uid: userUid,
              email: cleanEmail,
              name: officialDisplayName,
              displayName: officialDisplayName,
              role: 'user', // Staff canonical role
              status: 'active',
              branchId: staffBranchId,
              branchCode: staffBranchCode,
              designation: staffDesignation,
              employeeId: staffEmployeeId,
              signupCode: normalizedSignupCode,
              linkedEmployeeDocId: linkedEmpDocId,
              verificationStatus: 'verified',
              updatedAt: new Date().toISOString(),
              createdAt: new Date().toISOString(),
            };

            // Map all dossier fields automatically
            if (staffBiometricId) profileToSave.biometricId = staffBiometricId;
            if (staffGroupId) profileToSave.groupId = staffGroupId;
            if (staffGroupName) profileToSave.groupName = staffGroupName;
            if (staffContractType) profileToSave.contractType = staffContractType;
            if (staffPhotoUrl) profileToSave.photoUrl = staffPhotoUrl;
            if (verifiedStaffInfo?.fatherOrHusbandName) profileToSave.fatherOrHusbandName = verifiedStaffInfo.fatherOrHusbandName;
            if (verifiedStaffInfo?.dateOfBirth) profileToSave.dateOfBirth = verifiedStaffInfo.dateOfBirth;
            if (verifiedStaffInfo?.appointmentDate) profileToSave.appointmentDate = verifiedStaffInfo.appointmentDate;

            if (firestore) {
              try {
                await setDoc(doc(firestore, 'users', userUid), profileToSave, { merge: true });
                
                // Also update top-level teamMembers document
                const teamMemberPayload: Record<string, any> = {
                  id: userUid,
                  name: officialDisplayName,
                  email: cleanEmail,
                  role: staffDesignation,
                  branchId: staffBranchId,
                  branchCode: staffBranchCode,
                  employeeId: staffEmployeeId,
                  signupCode: normalizedSignupCode,
                  linkedEmployeeDocId: linkedEmpDocId,
                  status: 'active',
                  verificationStatus: 'verified',
                  createdAt: new Date().toISOString(),
                };
                if (staffBiometricId) teamMemberPayload.biometricId = staffBiometricId;
                if (staffGroupId) teamMemberPayload.groupId = staffGroupId;
                if (staffContractType) teamMemberPayload.contractType = staffContractType;

                await setDoc(doc(firestore, 'teamMembers', userUid), teamMemberPayload, { merge: true });

                // Also update branch subcollection users/{branchId}/team_members/{userUid}
                if (staffBranchId) {
                  try {
                    await setDoc(doc(firestore, 'users', staffBranchId, 'team_members', userUid), teamMemberPayload, { merge: true });
                  } catch (_) {}
                }

                // Update matching employee record — prefer stored employeeDocId to avoid extra query
                let empDocRef: any = null;
                if (linkedEmpDocId) {
                  empDocRef = doc(firestore, 'employees', linkedEmpDocId);
                } else {
                  const empQuery = query(collection(firestore, 'employees'), where('signupCode', '==', normalizedSignupCode));
                  const empSnap = await getDocs(empQuery);
                  if (!empSnap.empty) {
                    empDocRef = doc(firestore, 'employees', empSnap.docs[0].id);
                  }
                }
                if (empDocRef) {
                  await updateDoc(empDocRef, {
                    userId: userUid,
                    userEmail: cleanEmail,
                    hasUserAccount: true,
                    signupStatus: 'Registered',
                    signupRedeemedAt: new Date().toISOString(),
                    signupRedeemedBy: userUid,
                  });
                }
              } catch (fsErr) {
                console.warn('[Firestore Staff Profile Sync Notice]:', fsErr);
              }
            }

            // Step 4: Cache credentials & active offline session
            try {
              await cacheOfflineUserCredentials(cleanEmail, password, {
                uid: userUid,
                email: cleanEmail,
                role: 'user',
                displayName: officialDisplayName,
                branchId: staffBranchId,
              });
              setActiveOfflineSession(profileToSave as any);
            } catch (_) {}

            handleRememberMeAndDeviceTrust({
              portalKey: 'staff',
              email: cleanEmail,
              password,
              rememberMe,
              trustDevice,
            });

            toast({
              title: 'Staff Registration Successful ✅',
              description: apiMessage || `Welcome to SGPC Ledger, ${officialDisplayName}.`,
            });
            router.push('/dashboard');
        } catch (err: unknown) {
            let friendlyError = (err as { message?: string; code?: string }).message || 'Could not create account.';
            if (friendlyError.includes('email-already-in-use') || friendlyError.includes('email already exists') || (err as { message?: string; code?: string })?.code === 'auth/email-already-in-use') {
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
        const r = (offRes.profile.role || '').toLowerCase();
        const nonStaffRoles = ['superadmin', 'super-admin', 'admin', 'branch', 'branch_manager'];
        if (nonStaffRoles.includes(r)) {
          toast({ variant: 'destructive', title: 'Wrong Portal', description: 'This is the Staff Portal portal only.' });
          setIsSubmitting(false);
          return;
        }
        clearLoginLockout(cleanEmail);
        setActiveOfflineSession(offRes.profile);
        toast({ title: '⚡ Offline Staff Portal', description: 'Staff access granted.' });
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
      let matchedEmpDocId: string | null = null;
      let matchedEmpData: any = null;

      if (firestore) {
        try {
          const snap = await getDoc(doc(firestore, 'users', cred.user.uid));
          if (snap.exists()) {
            profile = snap.data();
          }
        } catch (readErr) {
          console.warn('[Staff Portal Profile Read Notice]:', readErr);
        }

        // Verify that a valid linked employee dossier exists in Firestore
        try {
          const empColl = collection(firestore, 'employees');
          const empSnap = await getDocs(query(empColl, where('userId', '==', cred.user.uid)));
          if (!empSnap.empty) {
            matchedEmpDocId = empSnap.docs[0].id;
            matchedEmpData = empSnap.docs[0].data();
          }
        } catch (empErr) {
          console.warn('[Staff Employee Lookup Notice]:', empErr);
        }
        // If profile or employee dossier mapping is missing, attempt automatic branch linking recovery
        if (!profile || !matchedEmpData) {
          try {
            const repairRes = await fetch('/api/auth/staff-repair', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: cleanEmail, uid: cred.user.uid }),
            });
            if (repairRes.ok) {
              const repairData = await repairRes.json();
              if (repairData.success) {
                // Re-fetch profile and employee after repair
                const updatedSnap = await getDoc(doc(firestore, 'users', cred.user.uid));
                if (updatedSnap.exists()) {
                  profile = updatedSnap.data();
                }
                const empSnap = await getDocs(query(collection(firestore, 'employees'), where('userId', '==', cred.user.uid)));
                if (!empSnap.empty) {
                  matchedEmpDocId = empSnap.docs[0].id;
                  matchedEmpData = empSnap.docs[0].data();
                }
              }
            }
          } catch (repairErr) {
            console.warn('[Staff Auto-Repair Attempt Notice]:', repairErr);
          }
        }
      }

      if (!matchedEmpData && profile) {
        matchedEmpData = {
          name: profile.name || profile.displayName || cleanEmail.split('@')[0],
          designation: profile.designation || profile.role || 'Staff Member',
          branchId: profile.branchId || '',
          branchCode: profile.branchCode || 'SGPC',
          employeeId: profile.employeeId || profile.staffId || '',
          status: 'Active',
        };
      }

      // STRICT SERVER-SIDE AUTHORIZATION:
      // Password, 2FA, or OTP alone must NEVER grant access when no valid staff account exists.
      // If user profile is missing, status is deleted/suspended, or account is inactive:
      if (
        !profile ||
        profile.status === 'deleted' ||
        profile.status === 'suspended' ||
        profile.status === 'inactive' ||
        (matchedEmpData?.status && String(matchedEmpData.status).toLowerCase() === 'inactive')
      ) {
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        toast({
          variant: 'destructive',
          title: 'Access Denied 🚫',
          description: 'No active staff account is linked to this login. Contact your branch administrator to check your account status.',
        });
        setIsSubmitting(false);
        return;
      }

      // Check role authorization for Staff Portal:
      // Only Institutional Admins, SuperAdmins, and Branch Managers belong to separate portals
      const nonStaffAdminRoles = ['superadmin', 'super-admin', 'admin', 'branch', 'branch_manager'];
      const userRole = (profile?.role || '').toLowerCase();

      if (nonStaffAdminRoles.includes(userRole)) {
        await import('firebase/auth').then(({ signOut }) => signOut(auth));
        const portalName = userRole.includes('admin') ? 'Admin' : 'Branch';
        toast({
          variant: 'destructive',
          title: '🚫 Wrong Login Portal',
          description: `This account is registered as "${profile.role}". Please sign in at the ${portalName} Portal.`,
        });
        setIsSubmitting(false);
        return;
      }

      try {
        await cacheOfflineUserCredentials(cleanEmail, password, {
          uid: cred.user.uid,
          email: cleanEmail,
          role: profile.role || 'user',
          displayName: profile.displayName || profile.name || cleanEmail.split('@')[0],
          branchId: profile.branchId,
        });
      } catch (_) {}

      if (profile.twoFactorEnabled === true) {
        setTwoFactorConfig({ email: cleanEmail, method: profile.twoFactorMethod === 'google_authenticator' ? 'google_authenticator' : 'gmail_otp', totpSecret: profile.twoFactorSecret });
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
      toast({ title: 'Staff Portal Successful ✅', description: `Welcome, ${profile.displayName || cleanEmail}.` });
      router.push('/dashboard');
    } catch (err: unknown) {
      console.warn('Staff login notice:', err);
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
      <div className="flex min-h-screen w-full items-center justify-center" style={{ background: '#040f07' }}>
        <div className="flex flex-col items-center gap-4"><Logo /><p className="text-emerald-400 text-sm font-medium animate-pulse">Verifying staff credentials...</p></div>
      </div>
    );
  }

  return (
    <div data-portal-login="true" className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-x-hidden overflow-y-auto"
      style={{ background: 'linear-gradient(135deg, #020c05 0%, #051209 30%, #091f10 60%, #030a05 100%)' }}>

      <div className="sgpc-auth-orbital-stage" aria-hidden="true">
        <div className="sgpc-login-3d-ring" />
        <div className="sgpc-login-3d-ring is-secondary" />
      </div>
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

      <div className="relative z-10 w-full max-w-[620px] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-6 motion-safe:duration-700 motion-reduce:animate-none">
        {/* Top Header: SGPC Ledger logo + return to login portal selector */}
        <div className="flex items-center justify-between gap-3 mb-6">
          <Link href="/login" aria-label="SGPC Ledger home of all login portals" className="transition-transform hover:scale-[1.02]">
            <Logo size="sm" className="shadow-lg" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-200 shadow-sm transition-all duration-200 hover:-translate-x-0.5 hover:border-emerald-400/50 hover:bg-emerald-500/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 motion-reduce:transform-none"
            aria-label="Back to login and all portals"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Login · All Portals
          </Link>
        </div>

        {/* Card */}
        <div className="sgpc-login-card relative rounded-[32px] overflow-hidden shadow-2xl motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-500 motion-reduce:animate-none"
          style={{ background: 'rgba(255,255,255,0.04)', backdropFilter: 'blur(24px)', border: '1px solid rgba(16,185,129,0.22)', boxShadow: '0 0 60px rgba(16,185,129,0.09), 0 32px 64px rgba(0,0,0,0.55)' }}>

          {/* Top accent bar */}
          <div className="h-1.5 w-full bg-gradient-to-r from-emerald-700 via-teal-400 to-emerald-500" />

          <div className="p-8 sm:p-10 pt-8">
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
                  <span>{isSignUp ? 'Staff Portal · Registration' : 'Staff Portal'}</span>
                </div>
                <h1 className="text-3xl font-black text-white tracking-tight">{isSignUp ? 'Staff Signup' : 'Staff Access'}</h1>
                <p className="text-slate-300 text-xs font-semibold leading-relaxed">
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
            {isSignUp && !isCodeVerified ? (
              /* =======================================================
                 STAGE 1: VERIFY SIGNUP CODE (Registration form hidden)
                 ======================================================= */
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-200/90 leading-relaxed">
                  <div className="font-bold flex items-center gap-1.5 text-emerald-300 mb-1">
                    <Sparkles className="h-4 w-4" /> Authorized Verification Required
                  </div>
                  Please enter the authorized signup code issued by your Branch Administrator or Central HR to unlock staff registration.
                </div>

                <form onSubmit={handleVerifyCode} className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-[2px] text-emerald-400/70">
                      Authorized Staff Signup Code *
                    </Label>
                    <div className="relative">
                      <Input
                        type="text"
                        placeholder="e.g. BAS01, NAB02"
                        value={signupCode}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          setSignupCode(e.target.value.toUpperCase());
                          if (codeLookupError) setCodeLookupError(null);
                        }}
                        required
                        disabled={isValidatingCode}
                        className="h-12 rounded-xl text-white placeholder:text-slate-400 font-mono font-bold tracking-wider pr-10"
                        style={{
                          background: 'rgba(16,185,129,0.07)',
                          border: codeLookupError ? '1px solid rgba(239,68,68,0.5)' : '1px solid rgba(16,185,129,0.22)',
                        }}
                      />
                      {isValidatingCode && (
                        <Loader2 className="h-4 w-4 text-emerald-400 absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin" />
                      )}
                    </div>
                    {codeLookupError ? (
                      <p className="text-[11px] text-red-400 font-semibold flex items-center gap-1.5 pt-1">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {codeLookupError}
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-300/80 font-medium">
                        Signup is strictly single-use and tied to your official employee dossier.
                      </p>
                    )}
                  </div>

                  <div className="pt-2">
                    <Button
                      type="submit"
                      disabled={isValidatingCode || !signupCode.trim() || signupCode.trim().length < 3}
                      className="w-full h-12 rounded-xl text-white font-black text-sm uppercase tracking-wider transition-all active:scale-[0.98]"
                      style={{
                        background: 'linear-gradient(135deg, #059669 0%, #10b981 50%, #0d9488 100%)',
                        boxShadow: '0 8px 32px rgba(16,185,129,0.35)',
                      }}
                    >
                      {isValidatingCode ? (
                        <span className="flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Verifying Code...
                        </span>
                      ) : (
                        'Verify Signup Code'
                      )}
                    </Button>
                  </div>

                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setIsSignUp(false);
                        resetVerification();
                      }}
                      className="text-[11px] text-emerald-400/80 hover:text-emerald-300 font-bold uppercase tracking-wider transition-colors"
                    >
                      Already have an account? Sign In
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              /* =======================================================
                 STAGE 2: REGISTRATION (or SIGN IN)
                 ======================================================= */
              <form onSubmit={handleAuth} className="space-y-4">
                {isSignUp && isCodeVerified && verifiedStaffInfo && (
                  <div className="space-y-3">
                    {/* Verified Staff Card (Non-editable official dossier details) */}
                    <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-white space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-300">
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          Code Verified & Staff Mapped
                        </span>
                        <button
                          type="button"
                          onClick={resetVerification}
                          className="text-[10px] text-emerald-300/70 hover:text-white underline font-semibold uppercase tracking-wider"
                        >
                          Change Code
                        </button>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-emerald-500/20">
                        <div>
                          <p className="text-[9px] uppercase tracking-wider text-slate-300 font-bold">Official Name</p>
                          <p className="font-black text-white truncate">{verifiedStaffInfo.officialName}</p>
                        </div>
                        <div>
                          <p className="text-[9px] uppercase tracking-wider text-slate-300 font-bold">Designation</p>
                          <p className="font-semibold text-emerald-200 truncate">{verifiedStaffInfo.designation || 'Staff'}</p>
                        </div>
                        {verifiedStaffInfo.branchName && (
                          <div className="col-span-2">
                            <p className="text-[9px] uppercase tracking-wider text-slate-300 font-bold">Assigned Branch</p>
                            <p className="font-semibold text-emerald-200 truncate">{verifiedStaffInfo.branchName}</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-[10px] font-black uppercase tracking-[2px] text-emerald-400/70">Official Full Name</Label>
                        <span className="text-[9px] text-emerald-400/80 uppercase font-black tracking-wider flex items-center gap-1">
                          <Sparkles className="h-2.5 w-2.5" /> Locked from Official Dossier
                        </span>
                      </div>
                      <Input
                        type="text"
                        value={name || verifiedStaffInfo.officialName}
                        disabled={true}
                        className="h-12 rounded-xl text-white font-bold opacity-80 cursor-not-allowed"
                        style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.4)' }}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-[2px] text-emerald-400/70">
                    {isSignUp ? 'Staff Account Email *' : 'Staff Email or Staff ID'}
                  </Label>
                  <Input
                    id="staff-email"
                    name="username"
                    type={isSignUp ? 'email' : 'text'}
                    autoComplete="username"
                    placeholder={isSignUp ? 'staff@institution.org' : 'staff@institution.org or Staff ID (e.g. BAS01, EMP101)'}
                    value={email}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                    required
                    disabled={isSubmitting || (!isSignUp && lockoutStatus.isLocked)}
                    className="h-12 rounded-xl text-white placeholder:text-slate-400 font-medium"
                    style={{ background: 'rgba(16,185,129,0.07)', border: '1px solid rgba(16,185,129,0.22)' }}
                  />
                  {isSignUp ? (
                    <p className="text-[11px] text-slate-300/80 font-medium">
                      This email will be linked permanently to your official Staff Dossier.
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-300/80 font-medium">
                      Enter your registered Email address, Employee ID, or Staff Signup Code.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-[2px] text-emerald-400/70">
                    {isSignUp ? 'Create Password *' : 'Password'}
                  </Label>
                  <div className="relative">
                    <Input
                      id="staff-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSignUp ? 'new-password' : 'current-password'}
                      placeholder="••••••••••••"
                      value={password}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      disabled={isSubmitting || (!isSignUp && lockoutStatus.isLocked)}
                      className="h-12 rounded-xl text-white placeholder:text-slate-400 font-medium pr-12"
                      style={{ background: 'rgba(16,185,129,0.07)', border: '1px solid rgba(16,185,129,0.22)' }}
                    />
                    <button type="button" onClick={() => setShowPassword((p: boolean) => !p)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 hover:text-emerald-400 transition-colors">
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {isSignUp && (
                    <p className="text-[11px] text-slate-300/80 font-medium">
                      Minimum 6 characters. Use letters and numbers for higher security.
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2.5 pt-1">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="staff-remember-me"
                      checked={rememberMe}
                      onCheckedChange={(checked: boolean | 'indeterminate') => setRememberMe(!!checked)}
                      className="border-emerald-500/40 data-[state=checked]:bg-emerald-500 data-[state=checked]:text-white"
                    />
                    <label
                      htmlFor="staff-remember-me"
                      className="text-xs font-semibold text-white/80 cursor-pointer select-none"
                    >
                      Remember Email
                    </label>
                  </div>
                  
                </div>

                <div className="pt-2">
                  <Button
                    id="staff-auth-btn"
                    type="submit"
                    disabled={isSubmitting || (!isSignUp && lockoutStatus.isLocked) || !email || !password || (isSignUp && (!isCodeVerified || !signupCode.trim()))}
                    className="w-full h-12 rounded-xl text-white font-black text-sm uppercase tracking-wider transition-all active:scale-[0.98]"
                    style={{ background: 'linear-gradient(135deg, #059669 0%, #10b981 50%, #0d9488 100%)', boxShadow: '0 8px 32px rgba(16,185,129,0.35)' }}
                  >
                    {isSubmitting ? (
                      <span className="flex items-center gap-2">
                        <span className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        {isSignUp ? 'Activating Account...' : 'Verifying...'}
                      </span>
                    ) : (isSignUp ? 'Complete Registration & Activate' : 'Sign In to Staff Portal')}
                  </Button>
                </div>

                <div className="flex items-center justify-between pt-2">
                  {!isSignUp && (
                    <button type="button" onClick={() => setIsResetDialogOpen(true)}
                      className="text-[11px] text-slate-300 hover:text-emerald-400 font-bold uppercase tracking-wider transition-colors">
                      Forgot Password? Reset
                    </button>
                  )}
                  
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isSignUp;
                      setIsSignUp(next);
                      if (!next) resetVerification();
                    }}
                    className="text-[11px] text-emerald-400/80 hover:text-emerald-300 font-bold uppercase tracking-wider transition-colors mx-auto"
                  >
                    {isSignUp ? 'Already have an account? Sign In' : 'New Staff? Verify Code & Sign Up'}
                  </button>
                </div>
              </form>
            )}

          </div>
        </div>

        <p className="text-center text-[10px] text-slate-400 font-bold uppercase tracking-[3px] mt-6">
          SGPC Ledger · Staff Portal
        </p>
      </div>

      <LockedAccount2FAUnlock
        email={email}
        isLocked={!isSignUp && lockoutStatus.isLocked}
        onUnlocked={() => setLockoutStatus(getLoginLockoutStatus(email))}
      />
      <OtpPasswordResetDialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen} />
      {twoFactorConfig && (
        <TwoFactorLoginDialog open={isTwoFactorOpen} onOpenChange={setIsTwoFactorOpen} config={twoFactorConfig}
          onSuccess={() => { if (typeof window !== 'undefined') sessionStorage.setItem(`sgpc_2fa_passed_${twoFactorConfig.email}`, 'true'); setIsTwoFactorOpen(false); clearLoginLockout(twoFactorConfig.email); router.push('/dashboard'); }}
          onCancel={() => { setIsTwoFactorPending(false); setIsTwoFactorOpen(false); auth?.signOut(); }}
        />
      )}
    </div>
  );
}
