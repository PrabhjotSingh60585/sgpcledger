'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useFirestore } from '@/firebase/provider';
import { doc, setDoc, query, collection, where, getDocs } from 'firebase/firestore';

import { useToast } from '@/hooks/use-toast';
import {
  ShieldAlert,
  KeyRound,
  CheckCircle2,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  ArrowRight,
  RefreshCw,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Send,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { validatePasswordPolicy } from '@/lib/password-policy';
import { PasswordPolicyChecklist } from './password-policy-checklist';
import { hashPasswordWithSalt, cacheOfflineUserCredentials, setActiveOfflineSession } from '@/lib/offline-auth';
import type { UserProfile } from '@/lib/types';
import {
  resolveRealUserProfile,
  isGenuineUid,
  syncUserIdentityToCloud,
  cleanupAccidentalEmailUserDoc,
} from '@/lib/user-identity-resolver';

interface OtpPasswordResetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialEmail?: string;
  onResetComplete?: (email: string, newPassword?: string) => void;
}

type ResetStep = 'request' | 'verify' | 'success';

export function OtpPasswordResetDialog({
  open,
  onOpenChange,
  initialEmail = '',
  onResetComplete,
}: OtpPasswordResetDialogProps) {
  const { toast } = useToast();
  const db = useFirestore();

  const [step, setStep] = React.useState<ResetStep>('request');
  const [email, setEmail] = React.useState(initialEmail);
  
  const [otp, setOtp] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);

  const [isLoading, setIsLoading] = React.useState(false);
  const [isResending, setIsResending] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string>('');
  const [requiresConfirmation, setRequiresConfirmation] = React.useState<boolean>(false);

  // Delivery status feedback
  const [isLiveDelivery, setIsLiveDelivery] = React.useState(false);

  // Timer state
  const [timeLeft, setTimeLeft] = React.useState(600); // 10 minutes in seconds
  const [resendCooldown, setResendCooldown] = React.useState(0);

  // Reset dialog state when opened
  React.useEffect(() => {
    if (open) {
      setStep('request');
      setEmail(initialEmail);
      setOtp('');
      setNewPassword('');
      setConfirmPassword('');
      setErrorMessage(null);
      setSuccessMessage('');
      setRequiresConfirmation(false);
      setTimeLeft(600);
      setResendCooldown(0);
      setIsLiveDelivery(false);
    }
  }, [open, initialEmail]);

  // Expiry countdown timer
  React.useEffect(() => {
    if (step !== 'verify' || timeLeft <= 0) return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step, timeLeft]);

  // Resend cooldown timer
  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Dispatch OTP via multi-path (Dedicated API route + standard route + Server Action fallback)
  const dispatchOtpRequest = async (targetEmail: string) => {
    // 1. Try dedicated API route first for rock-solid HTTP transport
    try {
      const apiRes = await fetch('/api/auth/otp_fallback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_reset_otp',
          email: targetEmail,
          workCategory: 'faculty_password_reset',
        }),
      });

      if (apiRes.ok) {
        const data = await apiRes.json();
        if (data && data.success) return data;
      }
    } catch (_) {}

    // 2. Secondary fallback: /api/auth/otp
    try {
      const apiRes = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_reset_otp',
          email: targetEmail,
          workCategory: 'faculty_password_reset',
        }),
      });
      if (apiRes.ok) {
        const data = await apiRes.json();
        if (data && data.success) return data;
      }
    } catch (_) {}

    // 3. Third fallback: Server Action
    try {
      const { sendPasswordResetOtpAction } = await import('@/app/actions');
      const res = await sendPasswordResetOtpAction({
        email: targetEmail,
        workCategory: 'faculty_password_reset',
      });
      return res;
    } catch (apiErr: unknown) {
      return { success: false, error: (apiErr instanceof Error ? apiErr.message : String(apiErr)) || 'Could not contact verification server.' };
    }
  };

  // Step 1: Send OTP
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Please enter a valid institutional email address.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await dispatchOtpRequest(cleanEmail);

      if (!result || !result.success) {
        throw new Error(result?.error || 'Failed to dispatch verification code via Google SMTP.');
      }

      // Pure SGPC Ledger Google SMTP dispatch - no Firebase client email dispatch
      setIsLiveDelivery(true);
      setTimeLeft(600);
      setResendCooldown(30);
      setStep('verify');

      toast({
        title: 'Google SMTP Code Dispatched 🟢',
        description: `6-digit verification code sent to ${cleanEmail}. Please check your Gmail inbox (and Spam folder).`,
      });
    } catch (error: unknown) {
      setErrorMessage((error instanceof Error ? error.message : String(error)) || 'Could not send verification code.');
      toast({
        variant: 'destructive',
        title: 'Dispatch Error',
        description: (error instanceof Error ? error.message : String(error)) || 'Could not send verification code.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Resend OTP
  const handleResendOtp = async () => {
    if (resendCooldown > 0 || isResending) return;
    setIsResending(true);
    setErrorMessage(null);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const result = await dispatchOtpRequest(cleanEmail);

      if (!result || !result.success) {
        throw new Error(result?.error || 'Failed to resend verification code via Google SMTP.');
      }

      setIsLiveDelivery(true);
      setTimeLeft(600);
      setResendCooldown(30);

      toast({
        title: 'New Code Dispatched 🟢',
        description: `A fresh 6-digit verification code has been sent to ${cleanEmail}. Please check your Gmail.`,
      });
    } catch (error: unknown) {
      setErrorMessage((error instanceof Error ? error.message : String(error)) || 'Could not resend code.');
    } finally {
      setIsResending(false);
    }
  };

  // Step 2: Verify OTP & Reset Password
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanOtp = otp.trim();
    if (!cleanOtp || cleanOtp.length < 6) {
      setErrorMessage('Please enter the complete 6-digit verification code.');
      return;
    }

    const policy = validatePasswordPolicy(newPassword);
    if (!policy.isValid) {
      setErrorMessage(policy.errors[0] || 'Password must meet the 12-character security requirements.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('New passwords do not match. Please verify and re-type.');
      return;
    }

    setIsLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      
      let result: any = null;
      try {
        const apiRes = await fetch('/api/auth/otp_fallback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'reset_password',
            email: cleanEmail,
            otp: cleanOtp,
            newPassword,
          }),
        });
        if (apiRes.ok) {
          result = await apiRes.json();
        }
      } catch (_) {}

      // Fallback 1: /api/auth/otp
      if (!result || !result.success) {
        try {
          const apiRes2 = await fetch('/api/auth/otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'reset_password',
              email: cleanEmail,
              otp: cleanOtp,
              newPassword,
            }),
          });
          if (apiRes2.ok) {
            result = await apiRes2.json();
          }
        } catch (_) {}
      }

      // Fallback 2: Server Action
      if (!result || !result.success) {
        try {
          const { resetPasswordWithOtpAction } = await import('@/app/actions');
          result = await resetPasswordWithOtpAction({
            email: cleanEmail,
            otp: cleanOtp,
            newPassword,
          });
        } catch (_) {}
      }

      if (!result || !result.success) {
        throw new Error(result?.error || 'Failed to reset password.');
      }

      // 1. Generate salt and hash the new password for offline resilience and cross-PC cloud sync
      const salt = Math.random().toString(36).substring(2) + Date.now().toString(36);
      const passwordHash = await hashPasswordWithSalt(newPassword, salt);

      // 2. Locate genuine original user profile to preserve original branch identity
      const realProfile = await resolveRealUserProfile(db, cleanEmail);

      let matchedUid = realProfile?.uid || '';
      let userProfileData: any = realProfile || null;

      if (!isGenuineUid(matchedUid) && db) {
        try {
          const usersQuery = query(collection(db, 'users'), where('email', '==', cleanEmail));
          const usersSnap = await getDocs(usersQuery);
          for (const uDoc of usersSnap.docs) {
            if (isGenuineUid(uDoc.id)) {
              matchedUid = uDoc.id;
              userProfileData = uDoc.data();
              break;
            }
          }
        } catch (_) {}
      }

      // If genuine UID identified, update the original document directly in users collection
      if (db && isGenuineUid(matchedUid)) {
        try {
          await setDoc(doc(db, 'users', matchedUid), {
            passwordHash,
            salt,
            mustChangePassword: false,
            isTemporaryPassword: false,
            temporaryPassword: '',
            passwordLastChanged: new Date().toISOString(),
          }, { merge: true });
        } catch (_) {}

        // Clean up any accidental duplicate document created with the email address as ID
        await cleanupAccidentalEmailUserDoc(db, cleanEmail, matchedUid);
      }

      const effectiveProfile: UserProfile = {
        uid: isGenuineUid(matchedUid) ? matchedUid : (isGenuineUid(realProfile?.uid) ? realProfile!.uid : cleanEmail),
        email: cleanEmail,
        displayName: userProfileData?.displayName || userProfileData?.name || cleanEmail.split('@')[0],
        role: userProfileData?.role || 'branch',
        branchId: isGenuineUid(userProfileData?.branchId) ? userProfileData.branchId : (isGenuineUid(matchedUid) ? matchedUid : cleanEmail),
        twoFactorEnabled: Boolean(userProfileData?.twoFactorEnabled),
        twoFactorSecret: userProfileData?.twoFactorSecret || '',
        designation: userProfileData?.designation,
      };

      // 3. Save to cloud Firestore otps/pwd_${cleanEmail} only if genuine account exists
      if (db && isGenuineUid(matchedUid) && userProfileData?.status !== 'deleted') {
        try {
          await setDoc(doc(db, 'otps', `pwd_${cleanEmail}`), {
            email: cleanEmail,
            passwordHash,
            salt,
            updatedAt: Date.now(),
            profile: effectiveProfile,
          }, { merge: true });
        } catch (cloudErr) {
          console.warn('Could not save password hash to otps collection:', cloudErr);
        }

        // Also register in otps/reg_${cleanEmail} for permanent cross-PC discovery
        await syncUserIdentityToCloud(db, effectiveProfile);

        // Update local offline credentials cache only for genuine accounts
        await cacheOfflineUserCredentials(cleanEmail, newPassword, effectiveProfile);
      }

      setSuccessMessage('Your SGPC LEDGER password has been updated successfully. You can now log in.');
      setRequiresConfirmation(false);
      setStep('success');

      toast({
        title: 'Password Successfully Reset 🟢',
        description: 'Your SGPC LEDGER password has been updated. You can now sign in with your new password.',
      });

      if (onResetComplete) {
        onResetComplete(cleanEmail, newPassword);
      }
    } catch (error: unknown) {
      setErrorMessage((error instanceof Error ? error.message : String(error)) || 'Could not reset password.');
      toast({
        variant: 'destructive',
        title: 'Reset Failed',
        description: (error instanceof Error ? error.message : String(error)) || 'Could not reset password.',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const isPasswordCompliant = validatePasswordPolicy(newPassword).isValid;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] p-0 overflow-hidden border-none rounded-[2rem] shadow-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 max-h-[92vh] flex flex-col">
        {/* Clean SGPC LEDGER Header Banner */}
        <div className="bg-[#0b2545] p-6 text-white relative overflow-hidden shrink-0 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black uppercase tracking-[1.5px] text-[#d97706] bg-[#d97706]/15 px-2.5 py-0.5 rounded-full border border-[#d97706]/30">
              SECURITY GATEWAY
            </span>
            <span className="text-[9px] font-bold text-slate-300 font-mono">
              &lt;babaajapalsingh@gmail.com&gt;
            </span>
          </div>
          <DialogTitle className="text-2xl font-black uppercase tracking-tight text-white mt-1.5">
            SGPC LEDGER
          </DialogTitle>
          <DialogDescription className="text-xs font-semibold text-slate-300 mt-0.5">
            {step === 'request' && 'Google SMTP No-Reply Password Recovery'}
            {step === 'verify' && 'Verify 6-Digit Code & Set New Password'}
            {step === 'success' && 'Password Successfully Reset'}
          </DialogDescription>
        </div>

        {/* Content Body */}
        <div className="p-6 md:p-7 space-y-4 overflow-y-auto">
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-bold flex items-start gap-2.5 animate-in fade-in">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* STEP 1: REQUEST CODE (Clean Email Entry) */}
          {step === 'request' && (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="reset-email" className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                  Registered Email Address (Admin, Branch, or Staff)
                </Label>
                <div className="relative">
                  <Input
                    id="reset-email"
                    type="email"
                    placeholder="user@example.com"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={isLoading}
                    className="h-11 pl-10 rounded-xl bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 font-bold text-sm"
                  />
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                </div>
              </div>

              {/* Verified Dispatch Notice */}
              <div className="p-3.5 rounded-xl bg-[#edf3fc] dark:bg-slate-800/80 border border-[#d6e4f6] dark:border-slate-700 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#0b2545] dark:text-sky-300">
                  <ShieldCheck className="h-4 w-4 text-sky-600" />
                  Google SMTP Verification Dispatch
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  An official 6-digit one-time authorization code will be generated and dispatched from Google SMTP to your registered email address.
                </p>
              </div>

              <div className="pt-2 flex flex-col gap-2.5">
                <Button
                  type="submit"
                  disabled={isLoading || !email.trim()}
                  className="w-full h-11 rounded-xl font-black uppercase tracking-wider text-xs shadow-lg bg-[#0b2545] text-white hover:bg-[#0b2545]/90 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Dispatching Code via Google SMTP...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      <span>Send 6-Digit Verification Code</span>
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onOpenChange(false)}
                  className="w-full h-8 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground"
                >
                  Cancel and Return
                </Button>
              </div>
            </form>
          )}

          {/* STEP 2: VERIFY CODE & SET PASSWORD */}
          {step === 'verify' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <span className="leading-relaxed">
                  6-digit verification code has been dispatched to <strong className="text-emerald-950 dark:text-white font-mono">{email}</strong> via Google SMTP. Check your Gmail inbox (and Spam folder).
                </span>
              </div>

              {/* Verification Code Box */}
              <div className="bg-[#edf3fc] dark:bg-slate-800/90 border border-[#d6e4f6] dark:border-slate-700 rounded-2xl p-4 text-center space-y-2">
                <div className="flex items-center justify-between px-2">
                  <span className="text-[10px] font-black uppercase tracking-[2px] text-[#1e40af] dark:text-sky-300">
                    VERIFICATION CODE
                  </span>
                  <span className={cn('text-[10px] font-mono font-bold', timeLeft < 60 ? 'text-destructive font-black animate-pulse' : 'text-slate-500 dark:text-slate-400')}>
                    ⏱ {formatTimer(timeLeft)}
                  </span>
                </div>

                <Input
                  id="reset-otp"
                  type="text"
                  maxLength={6}
                  placeholder="••••••"
                  required
                  autoFocus
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  disabled={isLoading}
                  className="text-center font-mono text-2xl tracking-[12px] h-12 bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 font-black text-[#0b2545] dark:text-white"
                />

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] text-muted-foreground">
                    Did not receive the email?
                  </span>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    disabled={isResending || resendCooldown > 0}
                    onClick={handleResendOtp}
                    className="h-auto p-0 text-[11px] font-black uppercase text-[#1e40af] dark:text-sky-400 hover:underline"
                  >
                    {isResending ? (
                      <span className="flex items-center gap-1">
                        <RefreshCw className="h-3 w-3 animate-spin" /> Sending...
                      </span>
                    ) : resendCooldown > 0 ? (
                      `Resend in ${resendCooldown}s`
                    ) : (
                      'Resend Code'
                    )}
                  </Button>
                </div>
              </div>

              {/* New Password Inputs */}
              <div className="space-y-3 pt-1">
                <div className="space-y-1">
                  <Label htmlFor="reset-new-pass" className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                    New Password (Min 12 Characters)*
                  </Label>
                  <div className="relative">
                    <Input
                      id="reset-new-pass"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Enter new 12+ char password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      disabled={isLoading}
                      className="h-10 pr-10 rounded-xl bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 font-bold text-xs"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-1 top-1 h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="reset-confirm-pass" className="text-[10px] font-black uppercase tracking-wider text-muted-foreground ml-1">
                    Confirm New Password*
                  </Label>
                  <Input
                    id="reset-confirm-pass"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Re-type new password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={isLoading}
                    className="h-10 rounded-xl bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800 font-bold text-xs"
                  />
                </div>

                {/* Password Policy Checklist */}
                {newPassword && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                    <PasswordPolicyChecklist password={newPassword} />
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <Button
                  type="submit"
                  disabled={isLoading || otp.length < 6 || !isPasswordCompliant || newPassword !== confirmPassword}
                  className="w-full h-11 rounded-xl font-black uppercase tracking-wider text-xs shadow-lg bg-[#0b2545] text-white hover:bg-[#0b2545]/90 active:scale-[0.99] transition-all flex items-center justify-center gap-2"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      <span>Verify & Reset Password</span>
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setStep('request')}
                  className="w-full h-8 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground"
                >
                  ← Back to Email
                </Button>
              </div>
            </form>
          )}

          {/* STEP 3: SUCCESS */}
          {step === 'success' && (
            <div className="py-6 text-center space-y-4">
              <div className="mx-auto h-16 w-16 rounded-full bg-emerald-500/15 border-2 border-emerald-500 flex items-center justify-center text-emerald-600 animate-in zoom-in duration-300">
                <CheckCircle2 className="h-9 w-9" />
              </div>

              <div className="space-y-2">
                <h3 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
                  Password Updated 🟢
                </h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
                  Your password has been successfully updated. You can now sign in to SGPC Ledger with your new password.
                </p>
              </div>

              <div className="pt-4">
                <Button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="w-full h-11 rounded-xl font-black uppercase tracking-wider text-xs shadow-lg bg-emerald-600 hover:bg-emerald-700 text-white active:scale-[0.99] transition-all"
                >
                  Proceed to Login
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
