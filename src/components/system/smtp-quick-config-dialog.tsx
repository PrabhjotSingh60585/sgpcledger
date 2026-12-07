'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import {
  Server,
  Mail,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Send,
} from 'lucide-react';
import { testEmailDispatchAction } from '@/app/actions';

interface SmtpQuickConfigDialogProps {
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function SmtpQuickConfigDialog({
  trigger,
  open: controlledOpen,
  onOpenChange: setControlledOpen,
}: SmtpQuickConfigDialogProps) {
  const [internalOpen, setInternalOpen] = React.useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = isControlled ? setControlledOpen! : setInternalOpen;

  const { toast } = useToast();
  const { currentUser } = useData();

  const [testEmail, setTestEmail] = React.useState('');
  const [isTesting, setIsTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<{
    success: boolean;
    isLiveEmailSent?: boolean;
    error?: string | null;
  } | null>(null);

  React.useEffect(() => {
    if (open && !testEmail && currentUser?.email) {
      setTestEmail(currentUser.email);
    }
  }, [open, currentUser?.email, testEmail]);

  const handleTest = async () => {
    const cleanTo = testEmail.trim().toLowerCase();
    if (!cleanTo || !cleanTo.includes('@')) {
      toast({
        variant: 'destructive',
        title: 'Invalid Email',
        description: 'Please enter a valid recipient email address.',
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    try {
      let res: any = null;
      try {
        if (/Electron\//i.test(navigator.userAgent)) {
          if (!currentUser) throw new Error('Sign in again to test SMTP.');
          const response = await fetch('/api/settings/smtp', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await currentUser.getIdToken() }, body: JSON.stringify({ action: 'test', toEmail: cleanTo }) });
          res = await response.json();
        } else res = await testEmailDispatchAction({ toEmail: cleanTo });
      } catch (error: any) {
        if (/Electron\//i.test(navigator.userAgent)) throw error;
        try {
          res = await fetch('/api/settings/smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(currentUser ? { Authorization: 'Bearer ' + await currentUser.getIdToken() } : {}) },
            body: JSON.stringify({ action: 'test', toEmail: cleanTo }),
          }).then((r) => r.json());
        } catch (apiErr: any) {
          res = { success: false, isLiveEmailSent: false, error: apiErr?.message };
        }
      }

      setTestResult(res);

      if (res?.isLiveEmailSent) {
        toast({
          title: 'Live Email Delivered! 🟢',
          description: `Test email successfully sent to ${cleanTo}. Check your inbox!`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Delivery Failed',
          description: res?.error || 'SMTP gateway error. Check server logs.',
        });
      }
    } catch (e: any) {
      setTestResult({ success: false, isLiveEmailSent: false, error: e?.message });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-6 sm:p-8 bg-card text-foreground">
        <DialogHeader className="space-y-3 pb-2">
          <div className="flex items-center justify-between">
            <div className="h-12 w-12 rounded-2xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center">
              <Server className="h-6 w-6" />
            </div>
            <Badge
              variant="outline"
              className="px-3 py-1 font-mono text-[10px] font-black uppercase rounded-full border bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
            >
              SMTP Gateway
            </Badge>
          </div>
          <div>
            <DialogTitle className="text-2xl font-black tracking-tight">
              Email Gateway
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground font-medium mt-1 leading-relaxed">
              Use the test below to check whether the institutional mail gateway can deliver live email.
            </DialogDescription>
          </div>
        </DialogHeader>

        {/* Permanent config info */}
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="text-xs font-black uppercase tracking-wider">Configured Gateway (verify delivery)</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <span className="font-mono font-bold">Institutional sender</span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            smtp.gmail.com · Port 587 (STARTTLS)
          </div>
        </div>

        {/* Test section */}
        <div className="space-y-3">
          <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">
            Send Live Delivery Test
          </Label>
          <div className="flex gap-2">
            <Input
              type="email"
              placeholder="recipient@gmail.com"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              className="h-10 rounded-xl bg-muted/40 border-none font-mono text-xs"
            />
            <Button
              type="button"
              onClick={handleTest}
              disabled={isTesting}
              variant="outline"
              className="h-10 rounded-xl font-black uppercase text-[10px] tracking-wider shrink-0 gap-1.5 border"
            >
              {isTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              {isTesting ? 'Sending...' : 'Test Send'}
            </Button>
          </div>

          {testResult && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
                testResult.isLiveEmailSent
                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                  : 'bg-destructive/10 border-destructive/20 text-destructive'
              }`}
            >
              {testResult.isLiveEmailSent ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span className="font-medium text-[11px]">
                {testResult.isLiveEmailSent
                  ? 'Email delivered successfully to inbox! 🟢'
                  : testResult.error || 'Test failed. Check server logs.'}
              </span>
            </div>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(false)}
            className="w-full rounded-xl font-bold text-xs"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
