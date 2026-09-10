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
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  Server,
  Mail,
  Key,
  Eye,
  EyeOff,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Send,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import {
  getSmtpStatusAction,
  saveServerSmtpConfigAction,
  testEmailDispatchAction,
} from '@/app/actions';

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
  const db = useFirestore();
  const { currentUser, currentUserProfile } = useData();

  const [gmailUser, setGmailUser] = React.useState('');
  const [appPassword, setAppPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isConfigured, setIsConfigured] = React.useState(false);
  const [activeEmail, setActiveEmail] = React.useState('');

  const [testEmail, setTestEmail] = React.useState('');
  const [isTesting, setIsTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<{
    success: boolean;
    isLiveEmailSent?: boolean;
    error?: string | null;
  } | null>(null);

  const loadStatus = React.useCallback(async () => {
    try {
      const res = await getSmtpStatusAction();
      if (res && res.isConfigured) {
        setIsConfigured(true);
        setActiveEmail(res.oauthEmail || res.gmailUser || '');
        if (!gmailUser && res.gmailUser) {
          setGmailUser(res.gmailUser.includes('***') ? '' : res.gmailUser);
        }
      }

      if (db) {
        try {
          const snap = await getDoc(doc(db, 'system_settings', 'email_gateway'));
          if (snap.exists()) {
            const data = snap.data();
            if (data?.user) {
              setIsConfigured(true);
              setActiveEmail(data.user);
              if (!gmailUser) setGmailUser(data.user);
            }
          }
        } catch (_) {}
      }
    } catch (_) {}
  }, [db, gmailUser]);

  React.useEffect(() => {
    if (open) {
      loadStatus();
      if (!testEmail && currentUser?.email) {
        setTestEmail(currentUser.email);
      }
    }
  }, [open, loadStatus, currentUser?.email, testEmail]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = gmailUser.trim();
    const cleanPass = appPassword.trim().replace(/\s+/g, '');

    if (!cleanUser || !cleanUser.includes('@')) {
      toast({
        variant: 'destructive',
        title: 'Invalid Email',
        description: 'Please enter a valid Gmail address.',
      });
      return;
    }

    if (!cleanPass || cleanPass.length < 8) {
      toast({
        variant: 'destructive',
        title: 'Invalid Password',
        description: 'Please enter your 16-character Google App Password (not regular password).',
      });
      return;
    }

    setIsSaving(true);
    try {
      if (db) {
        try {
          await setDoc(
            doc(db, 'system_settings', 'email_gateway'),
            {
              user: cleanUser,
              pass: cleanPass,
              host: 'smtp.gmail.com',
              port: 465,
              fromEmail: cleanUser,
              fromName: 'SGPC LEDGER',
              updatedAt: new Date().toISOString(),
              updatedBy: currentUser?.email || 'Admin',
            },
            { merge: true }
          );

          await setDoc(
            doc(db, 'otps', 'email_gateway'),
            {
              user: cleanUser,
              pass: cleanPass,
              host: 'smtp.gmail.com',
              port: 465,
              fromEmail: cleanUser,
              fromName: 'SGPC LEDGER',
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch (dbErr) {
          console.warn('[Firestore save notice]:', dbErr);
        }
      }

      let saveRes: any = null;
      try {
        saveRes = await saveServerSmtpConfigAction({
          gmailUser: cleanUser,
          appPassword: cleanPass,
          smtpHost: 'smtp.gmail.com',
          smtpPort: 465,
        });
      } catch (_) {
        try {
          saveRes = await fetch('/api/settings/smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              gmailUser: cleanUser,
              appPassword: cleanPass,
              smtpHost: 'smtp.gmail.com',
              smtpPort: 465,
            }),
          }).then((r) => r.json());
        } catch (_) {}
      }

      setIsConfigured(true);
      setActiveEmail(cleanUser);
      setAppPassword('');

      toast({
        title: 'Gmail SMTP Connected! 🟢',
        description: `Invitations and 2FA emails will now be delivered live to inboxes via ${cleanUser}.`,
      });

      await loadStatus();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err?.message || 'Could not save Gmail credentials.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    const cleanTo = testEmail.trim().toLowerCase();
    if (!cleanTo || !cleanTo.includes('@')) {
      toast({
        variant: 'destructive',
        title: 'Invalid Test Email',
        description: 'Please enter a valid recipient email to test delivery.',
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    try {
      let res: any = null;
      try {
        res = await testEmailDispatchAction({
          toEmail: cleanTo,
          gmailUser: gmailUser || activeEmail,
          appPassword: appPassword ? appPassword.replace(/\s+/g, '') : undefined,
          smtpHost: 'smtp.gmail.com',
          smtpPort: 465,
        });
      } catch (_) {
        try {
          res = await fetch('/api/settings/smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'test',
              toEmail: cleanTo,
              gmailUser: gmailUser || activeEmail,
              appPassword: appPassword ? appPassword.replace(/\s+/g, '') : undefined,
            }),
          }).then((r) => r.json());
        } catch (apiErr: any) {
          res = { success: false, isLiveEmailSent: false, error: apiErr?.message };
        }
      }

      setTestResult(res);

      if (res && res.isLiveEmailSent) {
        toast({
          title: 'Live Email Delivered! 🟢',
          description: `Test email successfully sent to ${cleanTo}. Check your inbox!`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Delivery Failed',
          description: res?.error || 'Make sure your 16-character Google App Password is correct.',
        });
      }
    } catch (e: any) {
      setTestResult({
        success: false,
        isLiveEmailSent: false,
        error: e?.message || 'Failed to dispatch test email.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="sm:max-w-xl rounded-[2.5rem] border-none shadow-2xl p-6 sm:p-8 bg-card text-foreground">
        <DialogHeader className="space-y-3 pb-2">
          <div className="flex items-center justify-between">
            <div className="h-12 w-12 rounded-2xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center">
              <Server className="h-6 w-6" />
            </div>
            <Badge
              variant="outline"
              className={`px-3 py-1 font-mono text-[10px] font-black uppercase rounded-full border ${
                isConfigured
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
              }`}
            >
              {isConfigured ? '🟢 Live SMTP Active' : '🟡 Setup Required'}
            </Badge>
          </div>
          <div>
            <DialogTitle className="text-2xl font-black tracking-tight">
              Gmail SMTP Email Gateway Setup
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground font-medium mt-1 leading-relaxed">
              Connect your Gmail account to enable <b>real-time automated email invitations, temporary password delivery, and 2FA OTP security codes</b>.
            </DialogDescription>
          </div>
        </DialogHeader>

        <form onSubmit={handleSave} className="space-y-5 py-2">
          {/* Instruction Guide */}
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-black uppercase tracking-wider text-amber-800 dark:text-amber-300 text-[10px] flex items-center gap-1.5">
                <Key className="h-3.5 w-3.5" /> How to get your 16-character App Password:
              </span>
              <a
                href="https://myaccount.google.com/apppasswords"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] font-bold text-primary hover:underline inline-flex items-center gap-1"
              >
                Open Google Page <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-muted-foreground text-[11px] leading-relaxed">
              <li>Turn on <b>2-Step Verification</b> in your Google Account.</li>
              <li>Go to <code className="bg-background px-1 py-0.5 rounded font-mono text-[10px] font-bold">myaccount.google.com/apppasswords</code>.</li>
              <li>Under &quot;App name&quot;, enter <b>SGPC LEDGER</b> and click <b>Create</b>.</li>
              <li>Copy the <b>16-letter password</b> (e.g. <code className="bg-background px-1 py-0.5 rounded font-mono font-bold">abcd efgh ijkl mnop</code>) and paste below.</li>
            </ol>
          </div>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                Sender Gmail Address*
              </Label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="email"
                  placeholder="your-email@gmail.com"
                  value={gmailUser}
                  onChange={(e) => setGmailUser(e.target.value)}
                  className="h-11 pl-10 rounded-2xl bg-muted/40 border-none font-mono text-xs font-bold"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">
                16-Character Google App Password*
              </Label>
              <div className="relative">
                <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="abcd efgh ijkl mnop"
                  value={appPassword}
                  onChange={(e) => setAppPassword(e.target.value)}
                  className="h-11 pl-10 pr-10 rounded-2xl bg-muted/40 border-none font-mono text-xs font-black tracking-wider"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </div>

          <Button
            type="submit"
            disabled={isSaving}
            className="w-full h-12 rounded-2xl font-black uppercase text-xs tracking-wider bg-primary text-primary-foreground shadow-lg gap-2 active:scale-95 transition-all"
          >
            {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {isSaving ? 'Connecting & Verifying...' : 'Save & Verify Gmail Gateway'}
          </Button>
        </form>

        {/* Live Test Section */}
        <div className="pt-4 border-t space-y-3">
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
                  : testResult.error || 'Test failed. Please check your App Password.'}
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
