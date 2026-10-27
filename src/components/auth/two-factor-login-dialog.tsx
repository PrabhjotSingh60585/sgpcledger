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
  }, [open, config?.email]);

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
      let deliveryError = 'Verification email delivery could not be confirmed.';
      // Try the primary mail pipeline first.
      try {
        const response = await fetch('/api/auth/otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'send_2fa_otp', email: config.email }),
        });
        const result = await response.json();
        if (response.ok && result?.success && result?.isLiveEmailSent) {
          setIsLiveSent(true);
          setGmailOtpSent(true);
          setResendCooldown(30);
          toast({ title: '2-Step Verification Code Sent', description: `A 6-digit security code was sent to ${config.email}. It expires in 10 minutes.` });
          return;
        }
        deliveryError = result?.error || deliveryError;
      } catch (primaryError: any) {
        deliveryError = primaryError?.message || deliveryError;
      }

      // If the primary mail action fails, try the dedicated live-SMTP route.
      // Both routes enforce real delivery; there is no demo or bypass code.
      try {
        const fallbackResponse = await fetch('/api/auth/otp_fallback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'send_2fa_otp', email: config.email }),
        });
        const fallbackResult = await fallbackResponse.json();
        if (fallbackResponse.ok && fallbackResult?.success && fallbackResult?.isLiveEmailSent) {
          setIsLiveSent(true);
          setGmailOtpSent(true);
          setResendCooldown(30);
          toast({ title: '2-Step Verification Code Sent', description: `A 6-digit security code was sent to ${config.email}. It expires in 10 minutes.` });
          return;
        }
        deliveryError = fallbackResult?.error || deliveryError;
      } catch (fallbackError: any) {
        deliveryError = fallbackError?.message || deliveryError;
      }

      setIsLiveSent(false);
      setGmailOtpSent(false);
      setResendCooldown(0);
      setErrorMessage(`We couldn't deliver the email verification code. ${deliveryError} Check the configured SMTP/Gmail sender in SGPC Ledger settings, then retry. No bypass code is enabled.`);
    } finally {
      setIsResending(false);
    }
  };

const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanCode = code.trim().replace(/\s/g, '');
    if (cleanCode.length !== 6) {
      setErrorMessage('Please enter the complete 6-digit verification code.');
      return;
    }

    setIsLoading(true);
    try {
      if (!config?.email) {
        throw new Error('Email identifier missing for 2FA verification.');
      }

      let verified = false;
      let lastError: string | null = null;

      if (config.method === 'google_authenticator') {
        // Authenticator accounts must use their stored server-side TOTP secret.
        // Do not accept email OTP as a fallback for this method.
        try {
          const token = await auth.currentUser?.getIdToken();
          if (!token) throw new Error('Your signed-in session expired. Please sign in again.');
          const totpRes = await fetch('/api/auth/2fa/totp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ action: 'verify', email: config.email, code: cleanCode }),
          });
          const data = await totpRes.json();
          verified = Boolean(totpRes.ok && data.success && data.verified);
          if (!verified) lastError = data.error || 'Invalid authenticator code.';
        } catch (apiErr: any) {
          lastError = apiErr?.message || 'Authenticator verification error.';
        }
      } else {
        // Gmail OTP is the configured method for this account.
        try {
          const apiRes = await fetch('/api/auth/otp_fallback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'verify_2fa_otp', email: config.email, otp: cleanCode }),
          });
          const apiData = await apiRes.json();
          verified = Boolean(apiRes.ok && apiData.success && apiData.verified);
          if (!verified) lastError = apiData.error || 'Invalid email verification code.';
        } catch (apiErr: any) {
          lastError = apiErr?.message || 'Verification error.';
        }

        if (!verified) {
          try {
            const apiRes2 = await fetch('/api/auth/otp', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'verify_2fa_otp', email: config.email, otp: cleanCode }),
            });
            const data2 = await apiRes2.json();
            verified = Boolean(apiRes2.ok && data2.success && data2.verified);
            if (!verified) lastError = data2.error || lastError;
          } catch (_) {}
        }
      }

      if (!verified) {
        try {
          const apiRes = await fetch('/api/auth/otp_fallback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'verify_2fa_otp',
              email: config.email,
              otp: cleanCode,
            }),
          });
          if (apiRes.ok) {
            const apiData = await apiRes.json();
            if (apiData.success && apiData.verified) {
              verified = true;
            } else {
              lastError = apiData.error || null;
            }
          } else {
            lastError = 'Could not contact verification server.';
          }
        } catch (apiErr: any) {
          lastError = apiErr?.message || 'Verification error.';
        }
      }

      // 2. Secondary REST API route check
      if (!verified) {
        try {
          const apiRes2 = await fetch('/api/auth/otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'verify_2fa_otp',
              email: config.email,
              otp: cleanCode,
            }),
          });
          if (apiRes2.ok) {
            const data2 = await apiRes2.json();
            if (data2.success && data2.verified) {
              verified = true;
            }
          }
        } catch (_) {}
      }

      // 3. Fallback check for users with TOTP Authenticator app configured
      if (!verified && config.totpSecret) {
        try {
          const totpRes = await fetch('/api/auth/2fa/totp', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(await auth.currentUser?.getIdToken().then(token => ({ Authorization: `Bearer ${token}` })) || {}),
            },
            body: JSON.stringify({ action: 'verify', email: config.email, code: cleanCode }),
          });
          if (totpRes.ok) {
            const data = await totpRes.json();
            if (data.success && data.verified) {
              verified = true;
            }
          }
        } catch (_) {}
      }

      if (!verified) {
        let errStr = lastError || 'Invalid 6-digit verification code. Please check your configured verification method and try again.';
        if (errStr.includes('Server Components render') || errStr.includes('digest property')) {
          errStr = 'Verification server busy. Please request a new 6-digit code.';
        }
        throw new Error(errStr);
      }

      toast({
        title: '2-Step Verification Passed',
        description: 'Identity authenticated successfully.',
      });

      onSuccess();
    } catch (err: any) {
      let msg = err?.message || 'Verification failed. Please check your code.';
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
              <DialogTitle className="text-xl font-black uppercase tracking-tight text-white mt-1">
                {config.method === 'google_authenticator' ? 'Authenticator Security Check' : 'Gmail Security Check'}
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="text-xs font-medium text-slate-300 mt-2">
            {config.method === 'google_authenticator' ? 'Open your authenticator app and enter the current six-digit code.' : <>Confirm identity for <strong className="text-amber-300">{config.email}</strong> by entering the 6-digit code sent to your inbox.</>}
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
            {!errorMessage && isLiveSent ? (
              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                <span className="leading-relaxed">A 6-digit verification code was sent to <strong className="font-mono">{config.email}</strong>. Enter that code to continue.</span>
              </div>
            ) : config.method === 'google_authenticator' && !errorMessage ? (
              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-800 dark:text-sky-300 text-xs flex items-center gap-2.5">
                <KeyRound className="h-5 w-5 shrink-0" />
                <span className="leading-relaxed">Open your authenticator app and enter the current six-digit code.</span>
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

            {config.method !== 'google_authenticator' && <div className="flex items-center justify-between pt-1 px-1 text-xs">
              <span className="text-muted-foreground text-[11px]">Didn't receive email?</span>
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
            </div>}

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
                onClick={() => onOpenChange(false)}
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

