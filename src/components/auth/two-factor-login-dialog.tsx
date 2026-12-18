'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/firebase';
import { setSession2FaVerified } from '@/lib/two-factor-session';

import {
  ShieldCheck,
  KeyRound,
  Loader2,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';

export interface TwoFactorChallengeConfig {
  email: string;
  method?: 'gmail_otp' | 'google_authenticator';
  totpSecret?: string;
}

interface TwoFactorLoginDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: TwoFactorChallengeConfig | null;
  onSuccess: () => void;
  onCancel?: () => void;
}

export function TwoFactorLoginDialog({
  open,
  onOpenChange,
  config,
  onSuccess,
  onCancel,
}: TwoFactorLoginDialogProps) {
  const { toast } = useToast();
  const auth = useAuth();
  const [code, setCode] = React.useState('');
  const [isLoading, setIsLoading] = React.useState(false);
  const [isResending, setIsResending] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = React.useState(0);
  const [gmailOtpSent, setGmailOtpSent] = React.useState(false);
  const [isLiveSent, setIsLiveSent] = React.useState<boolean>(true);

  React.useEffect(() => {
    if (open) {
      setCode('');
      setErrorMessage(null);
      setGmailOtpSent(false);
      setIsLiveSent(config?.method !== 'google_authenticator');
    }
  }, [open, config?.email, config?.method]);

  // Resend cooldown timer
  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Auto-send Gmail OTP when dialog opens
  React.useEffect(() => {
    if (open && config?.email && config.method !== 'google_authenticator' && !gmailOtpSent) {
      sendGmailOtp();
    }
  }, [open, config?.email, config?.method, gmailOtpSent]);

  const sendGmailOtp = async () => {
    if (!config?.email) return;
    setIsResending(true);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send_2fa_otp', email: config.email }),
      });
      const result = await response.json();
      setIsLiveSent(Boolean(result?.isLiveEmailSent));
      if (!response.ok || !result?.success || !result?.isLiveEmailSent) {
        setGmailOtpSent(false);
        setResendCooldown(0);
        setErrorMessage(result?.error || 'Verification email delivery could not be confirmed. Please retry.');
        return;
      }

      setGmailOtpSent(true);
      setResendCooldown(30);
      toast({ title: '2-Step Verification Code Sent', description: `A 6-digit security code was sent to ${config.email}. It expires in 10 minutes.` });
    } catch (err: unknown) {
      setGmailOtpSent(false);
      setResendCooldown(0);
      setErrorMessage((err instanceof Error ? err.message : String(err)) || 'Verification service is unavailable. No bypass code is enabled; please retry shortly.');
    } finally {
      setIsResending(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanCode = code.trim().replace(/[\s-]/g, '');
    if (cleanCode.length !== 6 || !/^\d{6}$/.test(cleanCode)) {
      setErrorMessage('Please enter the complete 6-digit verification code.');
      return;
    }

    setIsLoading(true);
    try {
      if (!config?.email) {
        throw new Error('Email identifier missing for 2FA verification.');
      }

      const idToken = await auth.currentUser?.getIdToken(true);
      if (!idToken) {
        throw new Error('Your sign-in session expired. Please sign in again.');
      }

      // Verify the second factor on the server
      const completionResponse = await fetch('/api/auth/2fa/complete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ code: cleanCode }),
      });
      const completion = await completionResponse.json();
      if (!completionResponse.ok || !completion.success || !completion.verified) {
        throw new Error(completion.error || 'Second-factor verification failed. Please check the code and try again.');
      }

      const user = auth.currentUser;
      if (!user) throw new Error('Your sign-in session expired. Please sign in again.');

      // Mark the session as 2FA verified in sessionStorage
      setSession2FaVerified(user.uid, config.email);

      // The server just attached twoFactorVerifiedAt to this sign-in. Wait for
      // Firebase to mint the refreshed token before closing the dialog so the
      // next protected accounting/banking request cannot race with the old one.
      await user.getIdTokenResult(true);

      toast({
        title: '2-Step Verification Passed ✅',
        description: 'Identity authenticated successfully.',
      });

      onSuccess();
    } catch (err: unknown) {
      let msg = (err instanceof Error ? err.message : String(err)) || 'Verification failed. Please check your code.';
      if (msg.includes('Server Components render') || msg.includes('digest property')) {
        msg = 'Verification server busy. Please request a new 6-digit code.';
      }
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  if (!config) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px] p-0 overflow-hidden border-none rounded-[2.5rem] shadow-2xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        {/* Header Ribbon */}
        <div className="bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-950 p-6 text-white relative overflow-hidden">
          <div className="absolute top-[-20%] right-[-10%] w-48 h-48 rounded-full bg-primary/20 blur-3xl pointer-events-none" />
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-primary/20 border border-primary/40 flex items-center justify-center text-primary shadow-inner">
              <ShieldCheck className="h-6 w-6 text-sky-400" />
            </div>
            <div>
              <Badge variant="outline" className="text-[8px] font-black uppercase tracking-widest bg-sky-500/10 text-sky-300 border-sky-500/30">
                Institutional 2-Step Verification
              </Badge>
              <DialogTitle className="text-xl font-black tracking-tight text-white mt-1">
                Security Verification
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="text-xs text-slate-300 mt-2">
            {config.method === 'google_authenticator'
              ? 'Open Google Authenticator on your phone to retrieve your 6-digit code.'
              : `A one-time security code is required for ${config.email}.`}
          </DialogDescription>
        </div>

        <div className="p-6 md:p-8 space-y-5">
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-bold flex items-start gap-2.5 animate-in fade-in">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleVerify} className="space-y-4">
            {!errorMessage && isLiveSent && config.method !== 'google_authenticator' ? (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <span className="leading-relaxed">A 6-digit verification code was sent to <strong className="font-mono">{config.email}</strong>. Enter that code to continue.</span>
              </div>
            ) : config.method === 'google_authenticator' && !errorMessage ? (
              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-800 dark:text-sky-300 text-xs flex items-center gap-2.5">
                <KeyRound className="h-5 w-5 shrink-0" />
                <span className="leading-relaxed">Open Google Authenticator and enter the current 6-digit code for this account.</span>
              </div>
            ) : null}

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="twofactor-code" className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                  6-Digit Verification Code
                </Label>
              </div>
              <div className="relative">
                <Input
                  id="twofactor-code"
                  type="text"
                  maxLength={6}
                  placeholder="• • • • • •"
                  required
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  disabled={isLoading}
                  className="h-14 text-center tracking-[0.6em] font-mono text-2xl font-black rounded-2xl bg-muted/40 border-2 border-primary/20 focus:border-primary text-slate-900 dark:text-white"
                />
                <KeyRound className="absolute left-4 top-4.5 h-5 w-5 text-muted-foreground/60" />
              </div>
            </div>

            {config.method === 'google_authenticator' ? (
              <div className="flex items-center justify-between pt-1 px-1 text-xs">
                <span className="text-muted-foreground text-[11px]">Can&apos;t access Authenticator?</span>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  disabled={resendCooldown > 0 || isResending}
                  onClick={sendGmailOtp}
                  className="h-auto p-0 font-black uppercase text-[10px] tracking-wider text-primary"
                >
                  {isResending ? (
                    <Loader2 className="h-3 w-3 animate-spin mr-1" />
                  ) : (
                    <RefreshCw className="h-3 w-3 mr-1" />
                  )}
                  {resendCooldown > 0 ? `Email OTP in ${resendCooldown}s` : 'Send OTP to Email Instead'}
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between pt-1 px-1 text-xs">
                <span className="text-muted-foreground text-[11px]">Didn&apos;t receive email?</span>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  disabled={resendCooldown > 0 || isResending}
                  onClick={sendGmailOtp}
                  className="h-auto p-0 font-black uppercase text-[10px] tracking-wider text-primary"
                >
                  {isResending ? (
                    <Loader2 className="h-3 w-3 animate-spin mr-1" />
                  ) : (
                    <RefreshCw className="h-3 w-3 mr-1" />
                  )}
                  {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                </Button>
              </div>
            )}

            <div className="pt-2 flex flex-col gap-2.5">
              <Button
                type="submit"
                disabled={isLoading || code.length < 6}
                className="w-full h-12 rounded-2xl font-black uppercase tracking-widest text-xs shadow-xl bg-primary text-white hover:bg-primary/95 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Verifying Code...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Verify & Continue to Dashboard</span>
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  onCancel?.();
                  onOpenChange(false);
                }}
                className="w-full h-10 rounded-xl text-xs font-bold text-muted-foreground hover:text-foreground"
              >
                Cancel Login
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
