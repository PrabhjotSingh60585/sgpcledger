'use client';

import * as React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { TwoFactorLoginDialog, type TwoFactorChallengeConfig } from '@/components/auth/two-factor-login-dialog';
import { clearLoginLockout } from '@/lib/login-lockout';

type LockedAccount2FAUnlockProps = {
  email: string;
  isLocked: boolean;
  onUnlocked: () => void;
};

/**
 * Clears this browser's timed login lockout only after the existing email OTP
 * verification succeeds. It does not sign the user in or bypass password auth.
 */
export function LockedAccount2FAUnlock({ email, isLocked, onUnlocked }: LockedAccount2FAUnlockProps) {
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const cleanEmail = email.trim().toLowerCase();
  const config = React.useMemo<TwoFactorChallengeConfig | null>(() => (
    cleanEmail ? { email: cleanEmail, method: 'gmail_otp' } : null
  ), [cleanEmail]);

  if (!isLocked || !cleanEmail) return null;

  const handleSuccess = () => {
    clearLoginLockout(cleanEmail);
    setOpen(false);
    onUnlocked();
    toast({
      title: 'Lockout Cleared',
      description: '2FA verified. You can try signing in again with your password.',
    });
  };

  return (
    <>
      <div className="mt-3 flex flex-col items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          className="w-full gap-2 border-amber-500/50 font-bold"
          onClick={() => setOpen(true)}
        >
          <ShieldCheck className="h-4 w-4" />
          Unlock timer with 2FA code
        </Button>
        <p className="text-center text-[11px] text-muted-foreground">
          Verify the code sent to your email. You will still need your password to sign in.
        </p>
      </div>
      <TwoFactorLoginDialog
        open={open}
        onOpenChange={setOpen}
        config={config}
        onSuccess={handleSuccess}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
