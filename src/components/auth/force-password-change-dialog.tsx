'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useAuth } from '@/firebase';
import { updatePassword } from 'firebase/auth';
import {
  ShieldAlert,
  KeyRound,
  CheckCircle2,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { validatePasswordPolicy } from '@/lib/password-policy';
import { PasswordPolicyChecklist } from './password-policy-checklist';

export function ForcePasswordChangeDialog() {
  const { currentUser, currentUserProfile, updateUserProfile } = useData();
  const auth = useAuth();
  const { toast } = useToast();

  const mustChange = Boolean(
    currentUserProfile?.mustChangePassword || currentUserProfile?.isTemporaryPassword
  );

  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSuccess, setIsSuccess] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  if (!mustChange || !currentUser) {
    return null;
  }

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const policy = validatePasswordPolicy(newPassword);
    if (!policy.isValid) {
      setErrorMessage(policy.errors[0] || 'Password does not meet 12-character security requirements.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please re-enter.');
      return;
    }

    if (!auth?.currentUser) {
      setErrorMessage('Authentication session not found. Please log in again.');
      return;
    }

    setIsLoading(true);
    try {
      // 1. Update Firebase Auth Password
      await updatePassword(auth.currentUser, newPassword);

      // 2. Update Firestore User Profile flags
      await updateUserProfile({
        mustChangePassword: false,
        isTemporaryPassword: false,
        temporaryPassword: '',
        inviteStatus: 'active',
      });

      setIsSuccess(true);
      toast({
        title: 'Permanent Password Configured',
        description: 'Your security password has been saved. Welcome to the Institutional Hub!',
      });
    } catch (error: unknown) {
      console.error('Password update error:', error);
      let desc = (error as { message?: string; code?: string }).message || 'Could not update password.';
      if ((error as { message?: string; code?: string }).code === 'auth/requires-recent-login') {
        desc = 'For security, please log out and log in again before setting your password.';
      }
      setErrorMessage(desc);
      toast({
        variant: 'destructive',
        title: 'Password Update Failed',
        description: desc,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={mustChange && !isSuccess} onOpenChange={() => {}}>
      <DialogContent
        className="sm:max-w-lg rounded-[2.5rem] border-none shadow-2xl p-0 overflow-hidden bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        <DialogHeader className="p-8 pb-6 bg-gradient-to-br from-amber-500/10 via-primary/5 to-transparent border-b">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shadow-md">
              <KeyRound className="h-7 w-7 animate-bounce" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <DialogTitle className="text-2xl font-black uppercase tracking-tight text-foreground">
                  Security Activation
                </DialogTitle>
                <Badge className="bg-amber-500 text-slate-950 font-black text-[9px] uppercase px-2 py-0.5 border-none">
                  Required
                </Badge>
              </div>
              <DialogDescription className="text-xs font-medium text-muted-foreground mt-1">
                You logged in with a temporary invite password. Please create your permanent password.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handlePasswordSubmit} className="p-8 space-y-6">
          <div className="p-4 rounded-2xl bg-primary/5 border border-primary/10 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-black uppercase tracking-wider text-[10px] text-primary">
                Mandatory Onboarding Policy
              </p>
              <p className="text-muted-foreground font-medium text-[11px] leading-relaxed">
                To safeguard institutional financial ledgers, invited branch accounts must replace temporary access keys with a secure permanent password.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                Create New Permanent Password (12+ Chars, Upper, Lower, Number & Symbol)*
              </Label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="e.g. Waheguru@2026!Sec"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  className="h-12 rounded-2xl bg-muted/40 border-none font-bold pr-12 shadow-inner text-slate-900 dark:text-white"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            {newPassword && (
              <PasswordPolicyChecklist password={newPassword} />
            )}

            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
                Confirm Permanent Password*
              </Label>
              <Input
                type={showPassword ? 'text' : 'password'}
                placeholder="Re-type your new 12+ character password..."
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="h-12 rounded-2xl bg-muted/40 border-none font-bold shadow-inner text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-destructive/10 border border-destructive/20 text-destructive text-xs font-bold animate-in fade-in">
              {errorMessage}
            </div>
          )}

          <DialogFooter className="pt-4 border-t">
            <Button
              type="submit"
              disabled={isLoading || !validatePasswordPolicy(newPassword).isValid || newPassword !== confirmPassword}
              className="w-full h-14 rounded-2xl font-black text-xs uppercase tracking-wider bg-primary text-white shadow-xl gap-2 active:scale-95 transition-all"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Committing Security Credentials...
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" /> Save Permanent Password & Enter Dashboard
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
