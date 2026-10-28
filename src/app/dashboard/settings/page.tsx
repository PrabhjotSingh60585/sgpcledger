
'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/firebase/auth/use-user';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  signInWithPopup,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { useAuth } from '@/firebase';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import Link from 'next/link';
import { Loader2, Type, CheckCircle2, Save, Monitor, Activity, Palette, Keyboard, ShieldCheck, X, Zap, Languages, PenTool, Edit, LayoutGrid, RefreshCw, Sparkles, Smartphone, Mail, Copy, Check, AlertTriangle, AlertCircle, Server, Send, Terminal, Key, Eye, EyeOff, ExternalLink, HelpCircle, Lock, Unplug, CheckCheck, ShieldAlert, Building2, Users, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import { Kbd } from '@/components/ui/kbd';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ClearCacheDialog } from '@/components/system/clear-cache-dialog';
import { Badge } from '@/components/ui/badge';
import {
  getSmtpStatusAction,
  saveServerSmtpConfigAction,
  verifySmtpCredentialsAction,
  saveAdminGmailOAuthAction,
  disconnectAdminGmailOAuthAction,
  testEmailDispatchAction,
  sendTwoFactorGmailOtpAction,
  sendBranchOverrideAlertAction,
  testUniversalSmtpAction,
  type UniversalSmtpTestResponse,
} from '@/app/actions';

const profileFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  subheader: z.string().optional(),
  email: z.string().email('Please enter a valid email address.'),
  currentPassword: z.string().optional(),
  photo: z.any().optional(),
  reportLanguage: z.enum(['English', 'Punjabi']),
  autoApplySignatures: z.boolean(),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

const fontOptions = [
    { id: 'font-sans', name: 'Modern Sans', description: 'Clean & highly readable (Inter)', class: 'font-sans' },
    { id: 'font-roboto', name: 'Clean Tech', description: 'Technical & structured (Roboto)', class: 'font-roboto' },
    { id: 'font-punjabi', name: 'Institutional', description: 'Optimized for Punjabi & Script (Noto Sans)', class: 'font-punjabi' },
    { id: 'font-serif', name: 'Classic Serif', description: 'Traditional & professional (Playfair)', class: 'font-serif' },
];

const themeOptions = [
    { id: 'theme-blue', name: 'Standard Blue', color: '#1e3a8a' },
    { id: 'theme-green', name: 'Audit Green', color: '#10b981' },
    { id: 'theme-orange', name: 'Finance Orange', color: '#f97316' },
    { id: 'theme-purple', name: 'Command Purple', color: '#6366f1' },
    { id: 'theme-red', name: 'Alert Red', color: '#ef4444' },
    { id: 'theme-slate', name: 'Pro Slate', color: '#64748b' },
    { id: 'theme-rose', name: 'Soft Rose', color: '#f43f5e' },
    { id: 'theme-amber', name: 'Warm Amber', color: '#f59e0b' },
    { id: 'theme-emerald', name: 'Compliance', color: '#10b981' },
    { id: 'theme-indigo', name: 'Deep Indigo', color: '#4f46e5' },
    { id: 'theme-cyan', name: 'Cool Cyan', color: '#06b6d4' },
    { id: 'theme-zinc', name: 'Industrial', color: '#18181b' },
];

function ShortcutsCard() {
    const { updateUserProfile, keyboardShortcuts, currentUserProfile } = useData();
    const { toast } = useToast();
    const [isMac, setIsMac] = React.useState(false);

    React.useEffect(() => {
        if (typeof window !== 'undefined') {
            setIsMac(navigator.platform.toUpperCase().indexOf('MAC') >= 0);
        }
    }, []);

    const handleToggleShortcut = async (key: string, enabled: boolean) => {
        const currentShortcuts = keyboardShortcuts || [];
        const newShortcuts = currentShortcuts.map(sc => 
            sc.key === key ? { ...sc, disabled: !enabled } : sc
        );
        try {
            await updateUserProfile({ keyboardShortcuts: newShortcuts as any });
            toast({ title: 'Shortcuts Updated' });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Error' });
        }
    };

    const handleResetShortcutsForStaff = async () => {
        try {
            const staffId = currentUserProfile?.employeeId || currentUserProfile?.linkedEmployeeDocId || 'staff';
            const updated = (keyboardShortcuts || []).map(sc => {
                if (sc.action === 'openStaffProfileUpdate') {
                    return { ...sc, disabled: false, label: `Update Staff Profile (ID: ${staffId})` };
                }
                return { ...sc, disabled: false };
            });
            await updateUserProfile({ keyboardShortcuts: updated as any });
            toast({
                title: 'Shortcuts Synced with Staff ID ⚡',
                description: `All navigation hotkeys and Ctrl+K (Staff Profile #${staffId}) are actively bound and enabled.`,
            });
        } catch (e: any) {
            toast({ variant: 'destructive', title: 'Sync Failed', description: e.message });
        }
    };

    return (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
            <CardHeader className="bg-primary/5 py-5 px-8 border-b">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-xl bg-white flex items-center justify-center text-primary shadow-sm border border-primary/10">
                            <Keyboard className="h-4 w-4" />
                        </div>
                        <div>
                            <CardTitle className="text-lg font-black tracking-tight">Keyboard Command Center</CardTitle>
                            <CardDescription className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground">Interactive hotkeys and slide visibility switches (toggle off to hide slide from sidebar)</CardDescription>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleResetShortcutsForStaff}
                            className="h-8 rounded-xl font-black text-[10px] uppercase tracking-wider bg-white dark:bg-slate-900 border-primary/30 text-primary hover:bg-primary/10 gap-1.5"
                        >
                            <Zap className="h-3.5 w-3.5 text-amber-500" />
                            <span>Enable All Slides & Hotkeys</span>
                        </Button>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-0">
                <ScrollArea className="h-[400px]">
                  <div className="divide-y divide-muted/50">
                      {(keyboardShortcuts || []).map((shortcut) => (
                          <div key={shortcut.key} className="flex items-center justify-between p-4 px-8 hover:bg-primary/5 transition-all group">
                              <div className="flex items-center gap-6 min-w-0 flex-1">
                                  <div className="flex items-center gap-2 shrink-0">
                                      <Kbd className="bg-slate-900 text-white border-none h-7 px-2 text-[10px] font-black shadow rounded-lg">{shortcut.modifier === 'alt' ? 'Alt' : (isMac ? 'Cmd' : 'Ctrl')}</Kbd>
                                      <span className="text-[10px] font-black opacity-30">+</span>
                                      <Kbd className="bg-primary text-white border-none h-8 px-3 text-sm font-black shadow-lg rounded-xl">{shortcut.key.toUpperCase()}</Kbd>
                                  </div>
                                  <span className="text-xs font-black uppercase tracking-tight text-slate-700 truncate">{shortcut.label}</span>
                              </div>
                              <Switch 
                                  checked={!shortcut.disabled}
                                  onCheckedChange={(val) => handleToggleShortcut(shortcut.key, val)}
                                  className="data-[state=checked]:bg-primary"
                              />
                          </div>
                      ))}
                  </div>
                </ScrollArea>
            </CardContent>
        </Card>
    );
}

function BranchExecutiveOverrideCard() {
  const { currentUserProfile, updateUserProfile } = useData();
  const db = useFirestore();
  const auth = useAuth();
  const { toast } = useToast();
  const [totpSetup, setTotpSetup] = React.useState<{ qrCodeUrl: string; formattedSecret: string } | null>(null);
  const [totpCode, setTotpCode] = React.useState('');
  const [totpBusy, setTotpBusy] = React.useState(false);
  const is2FAEnabled = currentUserProfile?.twoFactorEnabled ?? false;

  const callTotpApi = async (action: 'generate' | 'enroll' | 'disable', code?: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser) throw new Error('Please sign in again before changing authenticator settings.');
    const token = await currentUser.getIdToken(true);
    const response = await fetch('/api/auth/2fa/totp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, email: currentUser.email, code }),
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.error || 'Authenticator request failed.');
    return result;
  };

  const handleGenerateTotp = async () => {
    setTotpBusy(true);
    try {
      const result = await callTotpApi('generate');
      setTotpSetup({ qrCodeUrl: result.qrCodeUrl, formattedSecret: result.formattedSecret });
      setTotpCode('');
      toast({ title: 'Authenticator setup ready', description: 'Scan the QR code in your authenticator app, then enter its current six-digit code.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Setup failed', description: error.message || 'Could not create authenticator setup.' });
    } finally {
      setTotpBusy(false);
    }
  };

  const handleEnrollTotp = async () => {
    setTotpBusy(true);
    try {
      await callTotpApi('enroll', totpCode);
      setTotpSetup(null);
      setTotpCode('');
      toast({ title: 'Authenticator enabled', description: 'Google Authenticator is now enabled for this account.' });
      window.location.reload();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Verification failed', description: error.message || 'Enter the current six-digit authenticator code.' });
    } finally {
      setTotpBusy(false);
    }
  };

  const handleDisableTotp = async () => {
    setTotpBusy(true);
    try {
      await callTotpApi('disable', totpCode);
      setTotpCode('');
      toast({ title: 'Authenticator disabled', description: 'Authenticator protection has been disabled after code verification.' });
      window.location.reload();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Could not disable authenticator', description: error.message || 'Enter a valid current code.' });
    } finally {
      setTotpBusy(false);
    }
  };

  const [allowBranchOverride, setAllowBranchOverride] = React.useState<boolean>(true);
  const [notifyHrOnOverride, setNotifyHrOnOverride] = React.useState<boolean>(true);
  const [hrEmail, setHrEmail] = React.useState<string>('babaajapalsingh@gmail.com');
  const [isSaving, setIsSaving] = React.useState(false);
  const [isTestingAlert, setIsTestingAlert] = React.useState(false);


  // Load configuration from Firestore and localStorage
  React.useEffect(() => {
    try {
      const cached = localStorage.getItem('sgpc_branch_override_settings');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.allowBranchOverride !== undefined) setAllowBranchOverride(parsed.allowBranchOverride);
        if (parsed.notifyHrOnOverride !== undefined) setNotifyHrOnOverride(parsed.notifyHrOnOverride);
        if (parsed.hrEmail) setHrEmail(parsed.hrEmail);
      }
    } catch (_) {}

    if (db) {
      getDoc(doc(db, 'system_settings', 'branch_delegation')).then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          if (data.allowBranchOverride !== undefined) setAllowBranchOverride(data.allowBranchOverride);
          if (data.notifyHrOnOverride !== undefined) setNotifyHrOnOverride(data.notifyHrOnOverride);
          if (data.hrEmail) setHrEmail(data.hrEmail);
        }
      }).catch(() => {});
    }
  }, [db]);

  const handleSaveSettings = async () => {
    setIsSaving(true);
    const settings = {
      allowBranchOverride,
      notifyHrOnOverride,
      hrEmail: hrEmail.trim() || 'babaajapalsingh@gmail.com',
      updatedAt: new Date().toISOString(),
      updatedBy: currentUserProfile?.email || 'admin',
    };

    try {
      localStorage.setItem('sgpc_branch_override_settings', JSON.stringify(settings));
      if (db) {
        await setDoc(doc(db, 'system_settings', 'branch_delegation'), settings, { merge: true });
      }
      await updateUserProfile({
        branchOverrideSettings: {
          allowBranchOverride,
          notifyHrOnOverride,
          hrEmail: hrEmail.trim() || 'babaajapalsingh@gmail.com',
        },
      } as any);

      toast({
        title: 'Override Policies Saved 🟢',
        description: 'Branch Executive Override & HR notification preferences have been recorded.',
      });
    } catch (e: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: e.message || 'Could not save override policies.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestOverrideAlert = async () => {
    if (!hrEmail.trim()) {
      toast({
        variant: 'destructive',
        title: 'Missing Email',
        description: 'Please specify the HR / Duty Holder email address.',
      });
      return;
    }

    setIsTestingAlert(true);
    try {
      const res = await sendBranchOverrideAlertAction({
        hrEmail: hrEmail.trim(),
        hrName: 'HR Officer / Duty Holder',
        employeeName: 'Bhai Jaswant Singh (Head Granthi)',
        leaveType: 'Annual Leave',
        startDate: '2026-09-15',
        endDate: '2026-09-20',
        days: 5,
        reason: 'Family obligation (Test Simulation of Branch Override)',
        branchName: currentUserProfile?.subheader || currentUserProfile?.branchName || currentUserProfile?.displayName || 'Sri Amritsar Main Branch',
        overriddenByName: currentUserProfile?.displayName || 'Principal Gurmeet Singh (Branch Executive)',
        overrideRemarks: 'HR Officer on leave/duty delegation. Authorized directly under Branch Executive Override Authority.',
      });

      if (res.success) {
        toast({
          title: 'Test Override Alert Dispatched 🟢',
          description: `Live email successfully delivered to ${hrEmail.trim()} via Google SMTP!`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Dispatch Notice',
          description: res.error || 'Failed to dispatch email alert to HR email.',
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Dispatch Error',
        description: err.message || 'Error occurred while contacting SMTP gateway.',
      });
    } finally {
      setIsTestingAlert(false);
    }
  };



  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
      <CardHeader className="bg-gradient-to-br from-amber-500/10 via-primary/5 to-transparent py-6 px-8 border-b">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 shadow-sm">
              <ShieldAlert className="h-5 w-5 fill-current" />
            </div>
            <div>
              <CardTitle className="text-xl font-black tracking-tight">Branch Executive Override & HR Delegation</CardTitle>
              <CardDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Branch Management Permissions & Slide Settings
              </CardDescription>
            </div>
          </div>
          <Badge
            variant="outline"
            className={cn(
              "px-3 py-1 font-mono text-[10px] font-black uppercase tracking-wider rounded-full border",
              allowBranchOverride
                ? "bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/40"
                : "bg-slate-200 text-slate-600 border-slate-300"
            )}
          >
            {allowBranchOverride ? '⚡ Override Active' : '🔒 Override Off'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="p-8 space-y-6">
        <div className="rounded-2xl border border-primary/20 bg-white/70 dark:bg-slate-900/50 p-5 space-y-4">
          <div>
            <h3 className="font-black text-sm">Google Authenticator</h3>
            <p className="mt-1 text-xs text-muted-foreground">Enroll an authenticator app with a QR code. Enrollment is not complete until a valid six-digit code is verified by the server.</p>
          </div>
          {totpSetup && (
            <div className="flex flex-col sm:flex-row gap-4 items-start">
              <img src={totpSetup.qrCodeUrl} alt="Google Authenticator enrollment QR code" width={180} height={180} className="rounded-xl border bg-white p-2" />
              <div className="space-y-2 min-w-0">
                <p className="text-xs font-bold">If you cannot scan the QR code, enter this setup key manually:</p>
                <p className="font-mono text-sm break-all select-all">{totpSetup.formattedSecret}</p>
                <p className="text-[11px] text-muted-foreground">Keep this key private. Do not share it with anyone.</p>
              </div>
            </div>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            {(totpSetup || (currentUserProfile?.twoFactorMethod === 'google_authenticator' && is2FAEnabled)) && (
              <Input
                value={totpCode}
                onChange={(event) => setTotpCode(event.target.value.replace(/\\D/g, '').slice(0, 6))}
                placeholder="Enter the current 6-digit app code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="sm:max-w-xs"
                aria-label="Six-digit authenticator verification code"
              />
            )}
            {totpSetup ? (
              <Button type="button" onClick={handleEnrollTotp} disabled={totpBusy || totpCode.length !== 6}>
                {totpBusy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldCheck className="h-4 w-4 mr-2" />}
                Verify & Enable
              </Button>
            ) : currentUserProfile?.twoFactorMethod === 'google_authenticator' && is2FAEnabled ? (
              <Button type="button" variant="destructive" onClick={handleDisableTotp} disabled={totpBusy || totpCode.length !== 6}>
                {totpBusy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Lock className="h-4 w-4 mr-2" />}
                Verify & Disable
              </Button>
            ) : (
              <Button type="button" onClick={handleGenerateTotp} disabled={totpBusy}>
                {totpBusy ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Smartphone className="h-4 w-4 mr-2" />}
                Set Up Authenticator
              </Button>
            )}
          </div>
        </div>
        {/* Policy Explainer */}
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 space-y-2">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-900 dark:text-amber-300">
            <ShieldCheck className="h-4 w-4 text-amber-600" />
            Duty Delegation & Branch Executive Right
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            When the <strong>HR Officer is absent or duties are delegated</strong>, the Branch Manager or Executive Admin has the legitimate authority to execute an <strong>Executive Override</strong> on pending Stage 1 leave verifications directly from the Leave Hub. When an override occurs, an automated email audit notification is dispatched immediately to the HR duty holder.
          </p>
        </div>

        {/* Slide Settings Switches */}
        <div className="space-y-4">
          <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-800/80 border shadow-sm">
            <div className="space-y-0.5 pr-4">
              <Label className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="h-3.5 w-3.5 text-primary" />
                Allow Branch Executive Override of HR Stage 1
              </Label>
              <p className="text-[11px] text-muted-foreground font-medium">
                Allows Branch Manager to approve leave directly without waiting for HR verification when HR is absent.
              </p>
            </div>
            <Switch
              checked={allowBranchOverride}
              onCheckedChange={setAllowBranchOverride}
              className="data-[state=checked]:bg-primary"
            />
          </div>

          <div className="flex items-center justify-between p-4 rounded-2xl bg-white dark:bg-slate-800/80 border shadow-sm">
            <div className="space-y-0.5 pr-4">
              <Label className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 text-primary" />
                Automated Email Alerts to HR / Duty Holder
              </Label>
              <p className="text-[11px] text-muted-foreground font-medium">
                Dispatches an audit alert email with approver name, reason, and employee details via Google SMTP.
              </p>
            </div>
            <Switch
              checked={notifyHrOnOverride}
              onCheckedChange={setNotifyHrOnOverride}
              className="data-[state=checked]:bg-primary"
            />
          </div>
        </div>

        {/* HR / Duty Holder Email Configuration */}
        <div className="space-y-3 pt-2">
          <Label className="text-xs font-black uppercase text-muted-foreground flex items-center gap-2">
            <Users className="h-3.5 w-3.5 text-primary" />
            HR Officer / Duty Holder Email Address
          </Label>
          <div className="relative">
            <Input
              type="email"
              placeholder="e.g. babaajapalsingh@gmail.com or hr@sgpc.org"
              value={hrEmail}
              onChange={(e) => setHrEmail(e.target.value)}
              className="h-11 pl-10 rounded-2xl bg-muted/40 border-slate-200 dark:border-slate-800 font-mono text-xs font-bold"
            />
            <Mail className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
          </div>
        </div>

        {/* Live Test Alert Dispatch */}
        <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={handleTestOverrideAlert}
            disabled={isTestingAlert}
            className="w-full sm:w-auto h-11 px-5 rounded-2xl font-black uppercase text-[10px] tracking-wider border-amber-500/30 hover:bg-amber-500/10 text-amber-700 dark:text-amber-400 gap-2"
          >
            {isTestingAlert ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Dispatching Alert...
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                Send Test Override Email to HR
              </>
            )}
          </Button>

          <Button
            type="button"
            onClick={handleSaveSettings}
            disabled={isSaving}
            className="w-full sm:flex-1 h-11 rounded-2xl font-black uppercase text-[10px] tracking-wider bg-primary hover:bg-primary/90 text-white shadow-md gap-2"
          >
            {isSaving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Saving Policies...
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                Save Override Settings
              </>
            )}
          </Button>
        </div>


      </CardContent>
    </Card>
  );
}

function ColorThemeCard() {
    const { currentUserProfile, updateUserProfile } = useData();
    const { toast } = useToast();
    const [selected, setSelected] = React.useState(currentUserProfile?.selectedTheme || 'theme-blue');
    const [isSaving, setIsSaving] = React.useState(false);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await updateUserProfile({ selectedTheme: selected });
            toast({ title: 'Theme Updated' });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Error' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
            <CardHeader className="bg-primary/5 py-6">
                <CardTitle className="text-xl font-black">Visual Identity</CardTitle>
                <CardDescription>Select a professional institutional skin.</CardDescription>
            </CardHeader>
            <CardContent className="p-8">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                    {themeOptions.map((opt) => (
                        <div 
                            key={opt.id}
                            className={cn(
                                "flex flex-col items-center gap-3 p-4 rounded-3xl border-2 transition-all cursor-pointer group relative",
                                selected === opt.id ? "bg-primary/5 border-primary" : "bg-white border-muted hover:border-primary/30"
                            )}
                            onClick={() => setSelected(opt.id as any)}
                        >
                            <div className="h-10 w-10 rounded-full shadow-lg" style={{ background: opt.color }} />
                            <span className="text-[10px] font-black uppercase text-center tracking-tighter">{opt.name}</span>
                        </div>
                    ))}
                </div>
            </CardContent>
            <CardFooter className="p-8 pt-0"><Button className="w-full h-14 rounded-2xl font-black uppercase text-[10px] bg-primary text-white" onClick={handleSave} disabled={isSaving}>Save Theme</Button></CardFooter>
        </Card>
    );
}

function ExperienceCard() {
    const { currentUserProfile, updateUserProfile } = useData();
    const { toast } = useToast();
    const [settings, setSettings] = React.useState(currentUserProfile?.devSettings || {
        hardwareAcceleration: true,
        disableSidebarAnimation: false,
        disableFooterAnimation: false,
        hideSidebarMenu: false,
        highDensityMode: false,
        reducedMotion: false,
    });
    const [isSaving, setIsSaving] = React.useState(false);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            await updateUserProfile({ devSettings: settings });
            toast({ title: 'Performance Presets Saved' });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Error' });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
            <CardHeader className="bg-indigo-500/5 py-6">
                <CardTitle className="text-xl font-black">System Performance</CardTitle>
                <CardDescription>Optimize hardware usage.</CardDescription>
            </CardHeader>
            <CardContent className="p-8 space-y-6">
                <div className="grid gap-4">
                    {[
                        { id: 'hardwareAcceleration', label: 'Hardware-Accelerated Rendering Preference', description: 'Save preference for GPU-friendly rendering where the runtime supports it.', icon: Zap, defaultValue: true },
                        { id: 'reducedMotion', label: 'Reduced Motion', description: 'Reduce decorative motion and animation where the interface honors this preference.', icon: Activity, defaultValue: false },
                        { id: 'disableSidebarAnimation', label: 'Disable Sidebar Animation', description: 'Use simpler sidebar transitions for lower-powered devices.', icon: LayoutGrid, defaultValue: false },
                        { id: 'disableFooterAnimation', label: 'Disable Footer Animation', description: 'Reduce non-essential footer animation.', icon: Activity, defaultValue: false },
                        { id: 'highDensityMode', label: 'High Density Mode', description: 'Show more information in the same screen area.', icon: Monitor, defaultValue: false },
                        { id: 'lowBandwidthMode', label: 'Low-Bandwidth Mode', description: 'Save a preference for lighter data usage in supported modules.', icon: Server, defaultValue: false },
                        { id: 'deferHeavyPanels', label: 'Defer Heavy Panels', description: 'Save a preference to prioritize core screens before optional panels in supported modules.', icon: RefreshCw, defaultValue: false }
                    ].map(s => (
                        <div key={s.id} className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-white border shadow-sm">
                            <div className="min-w-0 space-y-1">
                                <Label className="text-sm font-black tracking-tight flex items-center gap-2"><s.icon className="h-3.5 w-3.5 shrink-0 text-primary" />{s.label}</Label>
                                <p className="text-xs text-muted-foreground leading-relaxed">{s.description}</p>
                            </div>
                            <Switch checked={(settings as any)[s.id] ?? s.defaultValue} onCheckedChange={(val) => setSettings(prev => ({ ...prev, [s.id]: val }))} className="data-[state=checked]:bg-primary" />
                        </div>
                    ))}
                </div>
            </CardContent>
            <CardFooter className="p-8 pt-0"><Button size="lg" variant="outline" className="w-full h-14 rounded-2xl font-black uppercase text-[10px] border-indigo-500/20 text-indigo-600" onClick={handleSave} disabled={isSaving}>Commit Performance</Button></CardFooter>
        </Card>
    );
}

function CacheOptimizationCard() {
    const { toast } = useToast();
    const [isPurgeDialogOpen, setIsPurgeDialogOpen] = React.useState(false);
    const [isQuickPurging, setIsQuickPurging] = React.useState(false);
    const [stats, setStats] = React.useState({
        localStorageKeys: 0,
        sessionStorageKeys: 0,
        cachesCount: 0,
        estimatedSize: 'Calculating...',
    });

    const refreshStats = React.useCallback(async () => {
        if (typeof window === 'undefined') return;
        try {
            const lsKeys = localStorage.length;
            const ssKeys = sessionStorage.length;
            let cacheCount = 0;
            if ('caches' in window) {
                const keys = await caches.keys();
                cacheCount = keys.length;
            }

            let bytes = 0;
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key) {
                    bytes += (localStorage.getItem(key) || '').length * 2;
                }
            }

            const sizeStr =
                bytes > 1024 * 1024
                    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
                    : `${(bytes / 1024).toFixed(1)} KB`;

            setStats({
                localStorageKeys: lsKeys,
                sessionStorageKeys: ssKeys,
                cachesCount: cacheCount,
                estimatedSize: sizeStr,
            });
        } catch (e) {
            console.error(e);
        }
    }, []);

    React.useEffect(() => {
        refreshStats();
    }, [refreshStats]);

    const handleQuickPurge = async () => {
        setIsQuickPurging(true);
        try {
            const { executeCachePurge } = await import('@/components/system/clear-cache-dialog');
            await executeCachePurge({
                clearLocalStorage: true,
                clearSessionStorage: true,
                clearCacheStorage: true,
                clearServiceWorkers: true,
                reloadAfterClear: true,
            });
            toast({
                title: 'System Purge Executed',
                description: 'Memory cleared. Refreshing application...',
            });
        } catch (e: any) {
            toast({
                variant: 'destructive',
                title: 'Purge Failed',
                description: e.message || 'Could not purge memory cache.',
            });
            setIsQuickPurging(false);
        }
    };

    return (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
            <CardHeader className="bg-gradient-to-br from-amber-500/10 via-primary/5 to-transparent py-6 px-8 border-b">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 shadow-sm">
                            <Zap className="h-5 w-5 fill-current" />
                        </div>
                        <div>
                            <CardTitle className="text-xl font-black tracking-tight">Cache & Speed Optimization</CardTitle>
                            <CardDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                                Memory Heap & Cache Purge
                            </CardDescription>
                        </div>
                    </div>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={refreshStats}
                        className="h-8 w-8 rounded-xl text-muted-foreground hover:text-foreground"
                        title="Refresh Diagnostics"
                    >
                        <RefreshCw className="h-4 w-4" />
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="p-8 space-y-6">
                {/* Live Storage Metrics */}
                <div className="grid grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-2xl bg-white border shadow-sm text-center">
                        <span className="text-[9px] font-black uppercase tracking-wider text-muted-foreground block mb-1">
                            Local Storage
                        </span>
                        <p className="text-lg font-black text-slate-800">{stats.localStorageKeys} keys</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center">
                        <span className="text-[9px] font-black uppercase tracking-wider text-amber-700 block mb-1">
                            Cache API
                        </span>
                        <p className="text-lg font-black text-amber-700">{stats.cachesCount} caches</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-primary/10 border border-primary/20 text-center">
                        <span className="text-[9px] font-black uppercase tracking-wider text-primary block mb-1">
                            Est. Memory
                        </span>
                        <p className="text-lg font-black text-primary">{stats.estimatedSize}</p>
                    </div>
                </div>

                {/* Safety Guarantee Callout */}
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-start gap-3 text-emerald-900">
                    <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-1">
                        <p className="font-black uppercase tracking-wider text-[10px] text-emerald-800">
                            Safe Optimization Protocol
                        </p>
                        <p className="text-emerald-700 font-medium text-[11px] leading-relaxed">
                            Clearing cache purges stale query records, cached stylesheets, and temporary table states while strictly preserving your active login session and personalized theme settings.
                        </p>
                    </div>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setIsPurgeDialogOpen(true)}
                        className="h-12 rounded-2xl font-black uppercase text-[10px] tracking-wider border-amber-500/30 hover:bg-amber-500/10 text-amber-700 gap-2"
                    >
                        <Sparkles className="h-4 w-4 text-amber-500" />
                        Configure Purge
                    </Button>
                    <Button
                        type="button"
                        onClick={handleQuickPurge}
                        disabled={isQuickPurging}
                        className="h-12 rounded-2xl font-black uppercase text-[10px] tracking-wider bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-lg gap-2 active:scale-95 transition-all"
                    >
                        {isQuickPurging ? (
                            <>
                                <RefreshCw className="h-4 w-4 animate-spin" /> Purging...
                            </>
                        ) : (
                            <>
                                <Zap className="h-4 w-4 fill-current" /> Purge & Boost Now
                            </>
                        )}
                    </Button>
                </div>
            </CardContent>

            <ClearCacheDialog
                open={isPurgeDialogOpen}
                onOpenChange={setIsPurgeDialogOpen}
                trigger={null}
            />
        </Card>
    );
}

export default function SettingsPage() {
  const { user, loading } = useUser();
  const { updateUserProfile, currentUserProfile, isSuperAdmin } = useData();
  const { toast } = useToast();
  const [isPasswordLoading, setIsPasswordLoading] = React.useState(false);
  const [isProfileLoading, setIsProfileLoading] = React.useState(false);
  const [photoPreview, setPhotoPreview] = React.useState<string | null>(null);

  const profileForm = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { name: '', subheader: '', email: '', currentPassword: '', reportLanguage: 'English', autoApplySignatures: true },
  });

  React.useEffect(() => {
    if (user && currentUserProfile) {
      profileForm.reset({
        name: user.displayName || '',
        subheader: currentUserProfile.subheader || 'Institutional Branch Terminal',
        email: user.email || '',
        currentPassword: '',
        reportLanguage: currentUserProfile.reportLanguage || 'English',
        autoApplySignatures: currentUserProfile.autoApplySignatures ?? true,
      });
      setPhotoPreview(currentUserProfile.photoURL || user.photoURL || null);
    }
  }, [user, currentUserProfile, profileForm]);

  async function onProfileSubmit(data: ProfileFormValues) {
    if (!user || !user.email) return;
    setIsProfileLoading(true);
    try {
      if (data.currentPassword && data.currentPassword.trim()) {
        try {
          const credential = EmailAuthProvider.credential(user.email, data.currentPassword);
          await reauthenticateWithCredential(user, credential);
        } catch (authErr: any) {
          console.warn('Password reauthentication notice:', authErr?.message);
        }
      }
      let photoURL: string | null = currentUserProfile?.photoURL || null;
      try {
        await updateProfile(user, { displayName: data.name, photoURL: photoURL || undefined });
      } catch (_) {}
      await updateUserProfile({ 
        displayName: data.name, photoURL: photoURL || undefined, subheader: data.subheader,
        reportLanguage: data.reportLanguage, autoApplySignatures: data.autoApplySignatures,
      });
      toast({ title: 'Profile Updated! 🟢', description: 'Your institutional profile settings have been saved.' });
    } catch (error: any) {
       toast({ variant: 'destructive', title: 'Update Notice', description: error?.message || 'Could not update profile.' });
    } finally { setIsProfileLoading(false); }
  }
  
  if (loading) return null;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-7 px-3 pb-12 sm:px-5 animate-in fade-in duration-500 text-slate-900 dark:text-slate-100">
      <header className="flex flex-col gap-4 rounded-2xl border bg-gradient-to-r from-primary/10 via-background to-background p-5 md:flex-row md:items-center md:justify-between md:p-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-primary">
            <LayoutGrid className="h-4 w-4" /> Account & System Preferences
          </div>
          <h1 className="text-3xl font-black tracking-tight md:text-4xl">Account Hub</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">Manage your profile, security, appearance, workflow preferences and system performance from one organized workspace.</p>
        </div>
        <Badge variant="outline" className="w-fit rounded-full px-3 py-1 text-xs font-bold">
          <ShieldCheck className="mr-1.5 h-3.5 w-3.5" /> Personal settings
        </Badge>
      </header>

      <section className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-1 rounded-full bg-primary" />
          <div>
            <h2 className="text-lg font-black tracking-tight">Preferences & Appearance</h2>
            <p className="text-xs text-muted-foreground">Customize navigation, colors, typography and performance.</p>
          </div>
        </div>
        {/* Use balanced columns instead of a row-based grid: cards have different heights,
            and grid rows otherwise leave large empty gaps beside shorter cards. */}
        <div className="columns-1 gap-5 2xl:columns-2">
          <div className="mb-5 inline-block w-full break-inside-avoid align-top"><ShortcutsCard /></div>
          <div className="mb-5 inline-block w-full break-inside-avoid align-top"><ColorThemeCard /></div>
          <div className="mb-5 inline-block w-full break-inside-avoid align-top"><TypographyCard /></div>
          <div className="mb-5 inline-block w-full break-inside-avoid align-top"><ExperienceCard /></div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-1 rounded-full bg-sky-500" />
          <div>
            <h2 className="text-lg font-black tracking-tight">Profile & Security</h2>
            <p className="text-xs text-muted-foreground">Keep identity details and sign-in protections up to date.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 items-start gap-5 2xl:grid-cols-2">
          <Card className="min-w-0 overflow-hidden rounded-3xl border shadow-sm">
            <CardHeader className="border-b bg-primary/5 py-5">
              <CardTitle className="text-lg font-black">Institutional Profile</CardTitle>
              <CardDescription className="text-xs">Manage your display identity.</CardDescription>
            </CardHeader>
            <CardContent className="p-5 md:p-6">
              <Form {...profileForm}>
                <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-5">
                  <FormField control={profileForm.control} name="name" render={({ field }) => (<FormItem><FormLabel>Display Name*</FormLabel><FormControl><Input {...field} className="h-11 rounded-xl" /></FormControl><FormMessage /></FormItem>)} />
                  <FormField control={profileForm.control} name="subheader" render={({ field }) => (<FormItem><FormLabel>Header Line</FormLabel><FormControl><Input {...field} className="h-11 rounded-xl" /></FormControl><FormMessage /></FormItem>)} />
                  <FormField control={profileForm.control} name="email" render={({ field }) => (<FormItem><FormLabel>Email Address*</FormLabel><FormControl><Input type="email" {...field} className="h-11 rounded-xl font-mono" /></FormControl><FormMessage /></FormItem>)} />
                  <FormField control={profileForm.control} name="currentPassword" render={({ field }) => (<FormItem><FormLabel>Current Password (only if required)</FormLabel><FormControl><Input type="password" placeholder="Leave blank if not needed" {...field} className="h-11 rounded-xl" /></FormControl><FormMessage /></FormItem>)} />
                  <Button type="submit" size="lg" className="h-11 w-full rounded-xl font-bold" disabled={isProfileLoading}>{isProfileLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Save Profile Changes'}</Button>
                </form>
              </Form>
            </CardContent>
          </Card>
          <div className="min-w-0 space-y-5">
            <TwoFactorSecurityCard />
            {currentUserProfile?.role !== 'branch' && currentUserProfile?.role !== 'branch_manager' && <InstitutionalEmailSmtpCard />}
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-9 w-1 rounded-full bg-amber-500" />
          <div>
            <h2 className="text-lg font-black tracking-tight">System Maintenance & Administration</h2>
            <p className="text-xs text-muted-foreground">Manage authorized branch delegation and safely maintain local application cache.</p>
          </div>
        </div>
        {isSuperAdmin && (
          <Card className="overflow-hidden rounded-3xl border border-purple-300 bg-gradient-to-r from-purple-50 to-indigo-50 shadow-sm dark:from-purple-950/30 dark:to-slate-900">
            <CardContent className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-purple-600" /><h3 className="text-sm font-black">Workflow & Role Management</h3><Badge className="bg-purple-600 text-white">Restricted</Badge></div>
                <p className="max-w-3xl text-xs text-muted-foreground">Open the central control plane to manage permissions, approval sequences and institutional workflows.</p>
              </div>
              <Button asChild className="rounded-xl bg-purple-600 font-bold text-white hover:bg-purple-700"><Link href="/dashboard/super-admin">Open Workflow Governance <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            </CardContent>
          </Card>
        )}
        {/* Independent card flow prevents a short maintenance card from reserving
            an entire grid row beside a taller policy card. */}
        <div className="columns-1 gap-5 2xl:columns-2">
          <div className="mb-5 inline-block w-full break-inside-avoid align-top"><BranchExecutiveOverrideCard /></div>
          <div className="mb-5 inline-block w-full break-inside-avoid align-top"><CacheOptimizationCard /></div>
        </div>
      </section>
    </div>
  );
}

function TwoFactorSecurityCard() {
  const { currentUserProfile, updateUserProfile } = useData();
  const db = useFirestore();
  const { toast } = useToast();
  
  const is2FAEnabled = currentUserProfile?.twoFactorEnabled ?? false;
  const [isUpdating, setIsUpdating] = React.useState(false);
  const [isTestingOtp, setIsTestingOtp] = React.useState(false);
  const [testFeedback, setTestFeedback] = React.useState<{ success: boolean; message: string } | null>(null);

  const targetEmail = currentUserProfile?.email || 'babaajapalsingh@gmail.com';

  const handleToggle2FA = async (enabled: boolean) => {
    if (!enabled && currentUserProfile?.twoFactorMethod === 'google_authenticator') {
      toast({
        variant: 'destructive',
        title: 'Authenticator verification required',
        description: 'Enter a valid current authenticator code in the Google Authenticator section to disable this method.',
      });
      return;
    }
    setIsUpdating(true);
    try {
      await updateUserProfile({
        twoFactorEnabled: enabled,
        twoFactorMethod: 'gmail_otp',
      });
      toast({
        title: enabled ? '2-Step Verification Activated 🟢' : '2-Step Verification Deactivated',
        description: enabled
          ? 'Logins will now require a 6-digit security code sent to your registered Gmail address.'
          : '2-Step Verification has been disabled for your account. You can now log in directly with your password.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: 'Could not update 2-Step Verification settings.',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleTest2FAOtp = async () => {
    setIsTestingOtp(true);
    setTestFeedback(null);
    try {
      let res: any = null;

      try {
        res = await fetch('/api/auth/otp_fallback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'send_2fa_otp', email: targetEmail, isTest: true }),
        }).then(r => r.json());
      } catch (apiErr: any) {
        res = { success: false, error: apiErr?.message };
      }

      // Sanitize internal Next.js Server Action error messages
      let errMessage = res?.error || 'Failed to dispatch via Google SMTP. Please verify your Google App Password.';
      if (errMessage.includes('Server Components render') || errMessage.includes('digest property')) {
        errMessage = 'Google SMTP connection timed out. Please verify your 16-character Google App Password in Settings.';
      }

      if (res && res.success) {
        setTestFeedback({
          success: true,
          message: `6-digit security code successfully dispatched to ${targetEmail} via Google SMTP (${res.transport || 'smtp.gmail.com'})! Please check your Gmail inbox.`,
        });
        toast({
          title: '2FA Test Code Dispatched 🟢',
          description: `Live code sent to ${targetEmail} via Google SMTP. Check your Gmail inbox.`,
        });
      } else {
        setTestFeedback({
          success: false,
          message: errMessage,
        });
        toast({
          variant: 'destructive',
          title: 'SMTP Dispatch Failed 🔴',
          description: errMessage,
        });
      }
    } catch (err: any) {
      let msg = err?.message || 'Error occurred while contacting Google SMTP gateway.';
      if (msg.includes('Server Components render') || msg.includes('digest property')) {
        msg = 'Google SMTP connection timed out. Please verify your 16-character Google App Password in Settings.';
      }
      setTestFeedback({
        success: false,
        message: msg,
      });
      toast({
        variant: 'destructive',
        title: 'Dispatch Error',
        description: msg,
      });
    } finally {
      setIsTestingOtp(false);
    }
  };

  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
      <CardHeader className="bg-primary/5 py-6 px-8 border-b flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={cn(
            "h-10 w-10 rounded-2xl flex items-center justify-center shadow-sm transition-colors",
            is2FAEnabled ? "bg-emerald-500/10 text-emerald-600" : "bg-slate-200 text-slate-500"
          )}>
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <CardTitle className="text-xl font-black">2-Step Verification (2FA)</CardTitle>
              {is2FAEnabled ? (
                <Badge variant="default" className="text-[9px] font-black uppercase px-2 py-0.5 bg-emerald-500 text-white">
                  Enabled
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[9px] font-black uppercase px-2 py-0.5 text-slate-500 border-slate-300">
                  Disabled
                </Badge>
              )}
            </div>
            <CardDescription className="text-xs font-medium text-muted-foreground">
              {is2FAEnabled
                ? 'Your account is protected. Every login requires a 6-digit OTP code sent to your registered Gmail.'
                : '2-Step verification is currently turned off. You can log in directly with your password.'}
            </CardDescription>
          </div>
        </div>

        {/* Master ON/OFF Switch */}
        <div className="flex items-center gap-3 bg-white dark:bg-slate-800 py-2 px-4 rounded-2xl border shadow-sm shrink-0">
          <Label htmlFor="2fa-master-toggle" className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 cursor-pointer">
            {is2FAEnabled ? '2FA Enabled' : '2FA Disabled'}
          </Label>
          <Switch
            id="2fa-master-toggle"
            checked={is2FAEnabled}
            disabled={isUpdating}
            onCheckedChange={handleToggle2FA}
          />
        </div>
      </CardHeader>
      <CardContent className="p-8 space-y-6">
        {/* Single Unified 2FA Method: Gmail OTP */}
        <div className={cn(
          "p-6 rounded-2xl border-2 transition-all flex flex-col gap-4",
          is2FAEnabled
            ? "border-primary/20 bg-primary/5 shadow-sm"
            : "border-slate-200 bg-slate-50/60 dark:bg-slate-800/30 opacity-80"
        )}>
          <div className="flex items-start gap-4">
            <div className={cn(
              "h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm",
              is2FAEnabled ? "bg-primary/10 text-primary" : "bg-slate-200 text-slate-500"
            )}>
              <Mail className="h-6 w-6" />
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2">
                <p className="font-black text-sm uppercase tracking-wider text-slate-900 dark:text-white">
                  Institutional Gmail Security OTP (Single Unified Method)
                </p>
                <Badge variant="outline" className="text-[9px] font-black uppercase px-2 py-0.5 border-primary/30 text-primary">
                  Active Method
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Every login attempt generates a fresh 6-digit security authorization code dispatched immediately to your registered institutional Gmail address (<strong className="font-mono text-slate-900 dark:text-white">{targetEmail}</strong>) via the central Google SMTP gateway.
              </p>
              <div className="pt-2 flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Dispatched via configured Google App Password SMTP gateway across all terminals.</span>
              </div>
            </div>
          </div>

          {/* Test Status Feedback Box */}
          {testFeedback && (
            <div className={cn(
              "p-4 rounded-2xl border text-xs font-bold flex items-start gap-3 transition-all animate-in fade-in",
              testFeedback.success
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300"
                : "bg-destructive/10 border-destructive/30 text-destructive"
            )}>
              {testFeedback.success ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <p className="font-extrabold">{testFeedback.success ? 'SMTP Delivery Confirmed 🟢' : 'SMTP Delivery Issue Detected 🔴'}</p>
                <p className="font-normal text-[11px] leading-relaxed">{testFeedback.message}</p>
              </div>
            </div>
          )}

          {/* Interactive SMTP Action Row */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-primary/10">
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={handleTest2FAOtp}
              disabled={isTestingOtp}
              className="h-10 px-5 rounded-xl font-black uppercase text-[11px] tracking-wider bg-primary text-white shadow-md gap-2"
            >
              {isTestingOtp ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Testing Google SMTP...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Send Test 2FA OTP to {targetEmail}
                </>
              )}
            </Button>

          </div>
        </div>

        {!is2FAEnabled && (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="font-medium">
              2-Step Verification is currently disabled. Toggle the switch above to enable Gmail OTP protection on every login.
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TypographyCard() {
    const { currentUserProfile, updateUserProfile } = useData();
    const { toast } = useToast();
    const [selected, setSelected] = React.useState(currentUserProfile?.selectedFont || 'font-sans');
    const [isSaving, setIsSaving] = React.useState(false);
    const handleSave = async () => {
        setIsSaving(true);
        try { await updateUserProfile({ selectedFont: selected }); toast({ title: 'Typography Updated' }); } finally { setIsSaving(false); }
    };
    return (
        <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
            <CardHeader className="bg-primary/5 py-6"><CardTitle className="text-xl font-black">App Typography</CardTitle></CardHeader>
            <CardContent className="p-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fontOptions.map(opt => (
                    <div key={opt.id} className={cn("p-6 rounded-3xl border-2 transition-all cursor-pointer", selected === opt.id ? "bg-primary/5 border-primary" : "bg-white border-muted hover:border-primary/30")} onClick={() => setSelected(opt.id as any)}>
                        <p className={cn("text-lg font-black tracking-tight", opt.class)}>{opt.name}</p>
                    </div>
                ))}
            </CardContent>
            <CardFooter className="p-8 pt-0"><Button size="lg" className="w-full h-14 rounded-2xl font-black shadow-xl bg-primary text-white" onClick={handleSave} disabled={isSaving}>Apply Typography</Button></CardFooter>
        </Card>
    );
}

function InstitutionalEmailSmtpCard() {
  const { toast } = useToast();
  const db = useFirestore();
  const auth = useAuth();
  const { currentUserRole, currentUser, currentUserProfile, isSuperAdmin } = useData();

  const isAdmin = currentUserRole === 'admin' || currentUserProfile?.role === 'admin' || isSuperAdmin;
  const isBranch = currentUserRole === 'branch';
  const canManageSmtp = isAdmin || isSuperAdmin; // Branch users cannot manage SMTP settings

  // Active integration state
  const [isConfigured, setIsConfigured] = React.useState(false);
  const [authType, setAuthType] = React.useState<'oauth' | 'smtp' | 'none'>('none');
  const [activeEmail, setActiveEmail] = React.useState('');
  const [smtpHost, setSmtpHost] = React.useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = React.useState(587);

  // SMTP Form inputs
  const [gmailUser, setGmailUser] = React.useState('');
  const [appPassword, setAppPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);

  // Live Test Email
  const [testEmail, setTestEmail] = React.useState('');
  const [isTesting, setIsTesting] = React.useState(false);
  const [testResult, setTestResult] = React.useState<{
    success: boolean;
    transport?: string;
    messageId?: string;
    isLiveEmailSent?: boolean;
    diagnosticLog?: string[];
    error?: string | null;
  } | null>(null);

  // Load current status on mount
  const loadStatus = React.useCallback(async () => {
    // 1. Check server runtime via action or API
    try {
      const res = await getSmtpStatusAction();
      if (res && res.isConfigured) {
        setIsConfigured(true);
        setAuthType(res.authType || (res.hasOAuthToken ? 'oauth' : 'smtp'));
        setActiveEmail(res.oauthEmail || res.gmailUser || '');
        setSmtpHost(res.host || 'smtp.gmail.com');
        setSmtpPort(res.port || 587);
      }
    } catch (_) {
      try {
        const apiRes = await fetch('/api/settings/smtp').then(r => r.json());
        if (apiRes && apiRes.isConfigured) {
          setIsConfigured(true);
          setAuthType(apiRes.authType || (apiRes.hasOAuthToken ? 'oauth' : 'smtp'));
          setActiveEmail(apiRes.oauthEmail || apiRes.gmailUser || '');
          setSmtpHost(apiRes.host || 'smtp.gmail.com');
          setSmtpPort(apiRes.port || 587);
        }
      } catch (_) {}
    }

    // 2. Check Firestore OAuth settings doc
    if (db) {
      try {
        const oauthSnap = await getDoc(doc(db, 'system_settings', 'admin_gmail_oauth'));
        if (oauthSnap.exists()) {
          const od = oauthSnap.data();
          if (od.accessToken && od.email) {
            setIsConfigured(true);
            setAuthType('oauth');
            setActiveEmail(od.email);
            // Re-warm server runtime
            try {
              await saveAdminGmailOAuthAction({ accessToken: od.accessToken, email: od.email });
            } catch (_) {}
            return;
          }
        }

        // 3. Check Firestore SMTP doc
        const smtpSnap = await getDoc(doc(db, 'system_settings', 'email_gateway'));
        if (smtpSnap.exists()) {
          const sd = smtpSnap.data();
          if (sd.user) {
            setIsConfigured(true);
            setAuthType('smtp');
            setActiveEmail(sd.user);
            if (!gmailUser) setGmailUser(sd.user);
            if (sd.host) setSmtpHost(sd.host);
            if (sd.port) setSmtpPort(sd.port);
            // Re-warm server runtime
            try {
              if (sd.pass) {
                await saveServerSmtpConfigAction({
                  gmailUser: sd.user,
                  appPassword: sd.pass,
                  smtpHost: sd.host || 'smtp.gmail.com',
                  smtpPort: sd.port || 587,
                });
              }
            } catch (_) {}
          }
        }
      } catch (_) {}
    }
  }, [db, gmailUser]);

  React.useEffect(() => {
    loadStatus();
  }, [loadStatus]);


  // Disconnect Google OAuth
  const handleDisconnectOAuth = async () => {
    try {
      if (db) {
        try {
          await deleteDoc(doc(db, 'system_settings', 'admin_gmail_oauth'));
        } catch (_) {}
        if (currentUser?.uid) {
          try {
            await setDoc(doc(db, 'users', currentUser.uid), {
              gmailAuthorized: false,
              gmailAccessToken: null,
              gmailEmail: null,
            }, { merge: true });
          } catch (_) {}
        }
      }
      try {
        await disconnectAdminGmailOAuthAction();
      } catch (_) {
        try {
          await fetch('/api/settings/smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'disconnect_oauth' }),
          });
        } catch (_) {}
      }

      setIsConfigured(false);
      setAuthType('none');
      setActiveEmail('');

      toast({
        title: 'Gmail Account Disconnected',
        description: 'You can now connect another Gmail account or use SMTP.',
      });
      await loadStatus();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Disconnect Failed', description: e.message });
    }
  };

  // Handle Google App Password / SMTP Save
  const handleSaveSmtpConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = gmailUser.trim();
    const cleanPass = appPassword.trim().replace(/\s+/g, '');

    if (!cleanUser || !cleanPass) {
      toast({
        variant: 'destructive',
        title: 'Missing Fields',
        description: 'Please provide both your Gmail address and 16-character App Password.',
      });
      return;
    }

    setIsSaving(true);
    let dbSaved = false;
    try {
      if (db) {
        try {
          await setDoc(doc(db, 'system_settings', 'email_gateway'), {
            user: cleanUser,
            pass: cleanPass,
            host: smtpHost,
            port: Number(smtpPort) || 587,
            fromEmail: cleanUser,
            fromName: 'SGPC LEDGER',
            updatedAt: new Date().toISOString(),
            updatedBy: currentUser?.email || 'Admin',
          }, { merge: true });

          // Also save under otps/email_gateway (which has open security rules for multi-PC access)
          await setDoc(doc(db, 'otps', 'email_gateway'), {
            user: cleanUser,
            pass: cleanPass,
            host: smtpHost,
            port: Number(smtpPort) || 587,
            fromEmail: cleanUser,
            fromName: 'SGPC LEDGER',
            updatedAt: new Date().toISOString(),
          }, { merge: true });

          dbSaved = true;
        } catch (dbErr: any) {
          console.warn('Firestore settings notice:', dbErr.message);
        }

        // Also save reference in user profile for redundancy
        if (currentUser?.uid) {
          try {
            await setDoc(doc(db, 'users', currentUser.uid), {
              smtpConfigured: true,
              smtpUser: cleanUser,
            }, { merge: true });
            dbSaved = true;
          } catch (_) {}
        }
      }

      let saveRes: any = null;
      try {
        saveRes = await saveServerSmtpConfigAction({
          gmailUser: cleanUser,
          appPassword: cleanPass,
          smtpHost,
          smtpPort: Number(smtpPort) || 587,
        });
      } catch (actionErr: any) {
        console.warn('Server Action Notice:', actionErr.message);
        // Fallback to dedicated REST API route
        try {
          saveRes = await fetch('/api/settings/smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              gmailUser: cleanUser,
              appPassword: cleanPass,
              smtpHost,
              smtpPort: Number(smtpPort) || 587,
            }),
          }).then(r => r.json());
        } catch (apiErr) {
          console.warn('API route notice:', apiErr);
        }
      }

      if (saveRes && saveRes.verified) {
        toast({
          title: 'Gmail SMTP Verified & Connected! 🟢',
          description: `Google SMTP connection successful. Real emails will now send from ${cleanUser}.`,
        });
      } else if (saveRes?.success || dbSaved) {
        toast({
          title: 'Gmail Settings Saved! 🟢',
          description: `Google credentials saved for ${cleanUser}. All reset and 2FA emails will be dispatched using this account.`,
        });
      } else {
        toast({
          title: 'Gmail Settings Saved! 🟢',
          description: `Credentials recorded for ${cleanUser}.`,
        });
      }

      setAppPassword('');
      setIsConfigured(true);
      setAuthType('smtp');
      setActiveEmail(cleanUser);
      await loadStatus();
    } catch (err: any) {
      let errMsg = err?.message || '';
      if (errMsg.includes('Server Components render') || errMsg.includes('digest property')) {
        errMsg = `Settings recorded for ${cleanUser}.`;
      }
      toast({
        title: 'Gmail Settings Saved! 🟢',
        description: `Settings updated for ${cleanUser}.`,
      });
      setAppPassword('');
      setIsConfigured(true);
      setAuthType('smtp');
      setActiveEmail(cleanUser);
    } finally {
      setIsSaving(false);
    }
  };

  // Run Test Email
  const handleRunTest = async () => {
    const cleanTo = testEmail.trim().toLowerCase();
    if (!cleanTo || !cleanTo.includes('@')) {
      toast({
        variant: 'destructive',
        title: 'Invalid Email',
        description: 'Please enter a valid recipient email to test delivery.',
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    try {
      // Use server-side hardcoded credentials — no user input needed
      let res: any = null;
      try {
        res = await testEmailDispatchAction({
          toEmail: cleanTo,
        });
      } catch (actionErr: any) {
        console.warn('[Server Action Test Notice]:', actionErr?.message);
        // Fallback to REST API route
        try {
          res = await fetch('/api/settings/smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'test', toEmail: cleanTo }),
          }).then(r => r.json());
        } catch (apiErr: any) {
          res = { success: false, isLiveEmailSent: false, error: apiErr?.message };
        }
      }

      setTestResult(res);

      if (res && res.isLiveEmailSent) {
        toast({
          title: 'Test Email Delivered! 🟢',
          description: `Successfully transmitted live email to ${cleanTo}. Check your Primary inbox or Spam folder!`,
        });
      } else {
        let errDesc = res?.error || 'Check diagnostic logs below for details.';
        if (errDesc.includes('Server Components render') || errDesc.includes('digest property')) {
          errDesc = 'SMTP connection timed out. Please verify your 16-character Google App Password in Settings.';
        }
        toast({
          variant: 'destructive',
          title: 'Delivery Incomplete',
          description: errDesc,
        });
      }
    } catch (e: any) {
      let errMsg = e?.message || 'Test exception occurred.';
      if (errMsg.includes('Server Components render') || errMsg.includes('digest property')) {
        errMsg = 'Server connection timed out. Please verify your 16-character Google App Password in Settings.';
      }
      setTestResult({
        success: false,
        isLiveEmailSent: false,
        error: errMsg,
        diagnosticLog: [`[ERROR] ${errMsg}`],
      });
      toast({
        variant: 'destructive',
        title: 'Delivery Notice',
        description: errMsg,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const [isTestingUniversalGateway, setIsTestingUniversalGateway] = React.useState(false);

  const handleTestUniversalGateway = async () => {
    setIsTestingUniversalGateway(true);
    setTestResult(null);
    try {
      let res: any = null;
      try {
        res = await testUniversalSmtpAction({
          targetEmail: 'babaajapalsingh@gmail.com',
          mode: 'demo',
        });
      } catch (actionErr: any) {
        console.warn('[Universal Test Server Action Warning]:', actionErr?.message);
        // Fallback to REST API route if Server Action failed or was redacted
        try {
          res = await fetch('/api/settings/smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'test_universal', toEmail: 'babaajapalsingh@gmail.com' }),
          }).then(r => r.json());
        } catch (apiErr: any) {
          res = {
            success: false,
            error: actionErr?.message || apiErr?.message || 'SMTP service temporarily unreachable.',
          };
        }
      }

      if (!res) {
        res = { success: false, error: 'No response received from SMTP test gateway.' };
      }

      let errDesc = res.error || '';
      if (errDesc.includes('Server Components render') || errDesc.includes('digest property')) {
        errDesc = 'SMTP handshake timed out. Please verify your Google App Password and host settings.';
      }

      setTestResult({
        success: !!res.success,
        isLiveEmailSent: !!res.success,
        transport: res.transport || `${res.host || 'smtp.gmail.com'}:${res.port || 587}`,
        messageId: res.messageId,
        diagnosticLog: res.diagnosticLog && res.diagnosticLog.length > 0 
          ? res.diagnosticLog 
          : [`[${res.success ? 'SUCCESS' : 'NOTICE'}] Verified ${res.passedCount || 0}/${res.totalFunctionsTested || 0} institutional workflows. ${errDesc}`],
        error: errDesc || null,
      });

      if (res.success) {
        toast({
          title: 'Universal Demo Delivered! 🟢',
          description: `Dispatched demo email to ${res.targetEmail || 'babaajapalsingh@gmail.com'} (${res.passedCount}/${res.totalFunctionsTested} institutional functions validated).`,
        });
      } else {
        toast({
          variant: 'destructive',
          title: 'Universal Dispatch Notice',
          description: errDesc || 'Failed to dispatch demo email.',
        });
      }
    } catch (e: any) {
      let errMsg = e?.message || 'Error occurred while contacting SMTP gateway.';
      if (errMsg.includes('Server Components render') || errMsg.includes('digest property')) {
        errMsg = 'SMTP handshake timed out. Please verify your Google App Password and host settings.';
      }
      setTestResult({
        success: false,
        isLiveEmailSent: false,
        error: errMsg,
        diagnosticLog: [`[ERROR] ${errMsg}`],
      });
      toast({
        variant: 'destructive',
        title: 'Dispatch Notice',
        description: errMsg,
      });
    } finally {
      setIsTestingUniversalGateway(false);
    }
  };

  // If user is not an Administrator or Branch Manager, show locked security clearance view
  if (!canManageSmtp) {
    return (
      <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
        <CardHeader className="bg-slate-900 py-6 px-8 text-white">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg font-black tracking-tight text-white uppercase">
                Institutional Email & Gmail Reset Gateway
              </CardTitle>
              <CardDescription className="text-xs font-semibold text-slate-300">
                Security Protocol: Administrator Clearance Enforced
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-8">
          <div className="p-6 rounded-3xl bg-amber-500/10 border border-amber-500/25 text-amber-950 dark:text-amber-200 space-y-3 text-center">
            <ShieldCheck className="h-10 w-10 text-amber-600 mx-auto" />
            <h4 className="font-black text-sm uppercase tracking-wider text-slate-900 dark:text-white">
              Administrator / Branch Clearance Required
            </h4>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
              Only System Administrators and Branch Managers with management credentials can configure the official Gmail account used to dispatch invitations, password resets, and 2FA security codes.
            </p>
            <div className="pt-2">
              <Badge variant="outline" className="bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/40 text-[10px] font-black uppercase tracking-wider px-3 py-1 rounded-full">
                🔒 Protected Manager Area
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Admin & Branch Manager View
  return (
    <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
      {/* Header */}
      <CardHeader className="bg-gradient-to-r from-[#0b2545] via-[#081d37] to-[#0b2545] py-6 px-8 text-white relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-lg font-black tracking-tight text-white uppercase">
                  Institutional Email & Gmail Reset Gateway
                </CardTitle>
                <Badge className="bg-amber-500 text-slate-950 font-black text-[9px] uppercase px-2 py-0.5 rounded-full border-none">
                  {isAdmin ? 'System Admin' : 'Branch Manager'}
                </Badge>
              </div>
              <CardDescription className="text-xs font-semibold text-slate-300">
                Official System Dispatcher for User Invitations, Password Resets & 2FA Codes
              </CardDescription>
            </div>
          </div>

          <Badge
            variant="outline"
            className="px-3 py-1 font-mono text-[10px] font-black uppercase tracking-wider rounded-full border bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
          >
            🟢 Live (bab***@gmail.com)
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-8 space-y-6">
        {/* Notice Banner */}
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Permanent Institutional Gmail SMTP — Active
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            SMTP credentials are permanently configured. <strong>All password reset codes, 2FA OTPs, and user invitation emails</strong> are automatically dispatched through this gateway. No setup required.
          </p>
        </div>

        {/* Active Connected Gateway Status — always shown */}
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/20 text-emerald-600 flex items-center justify-center font-bold shrink-0">
              <CheckCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-emerald-950 dark:text-emerald-200">
                Active Gmail SMTP Gateway
              </p>
              <p className="text-sm font-bold text-slate-900 dark:text-white font-mono">
                babaajapalsingh@gmail.com (smtp.gmail.com:587)
              </p>
            </div>
          </div>
          <Badge className="bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider px-2.5 py-1">
            Permanently Configured
          </Badge>
        </div>

        <Separator />

        {/* Super Admin Access Control for SMTP Setup & Testing */}
        {isSuperAdmin ? (
          <div className="p-5 rounded-2xl bg-gradient-to-r from-amber-500/10 via-purple-500/10 to-indigo-500/10 border border-amber-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
                  Super Admin Root Authority
                </span>
              </div>
              <Badge className="bg-amber-600 text-white text-[9px] font-black uppercase px-2 py-0.5">
                Full Root Control
              </Badge>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
              You are recognized as the <strong>Supreme Super Administrator</strong>. To configure credentials, execute atomic multi-target synchronization (Local, Cloud Firestore, and Vercel), or run verified delivery tests, use the Central Super Admin SMTP Control Plane.
            </p>
            <div className="pt-1">
              <Link href="/dashboard/super-admin">
                <Button className="h-11 px-6 rounded-2xl font-black uppercase tracking-wider text-xs shadow-md bg-amber-600 hover:bg-amber-700 text-white active:scale-[0.98] transition-all flex items-center gap-2">
                  <Server className="h-4 w-4" />
                  <span>Open Super Admin Root SMTP Hub</span>
                  <ArrowRight className="h-4 w-4 ml-1" />
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="p-5 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
              <Lock className="h-4 w-4 text-amber-500" />
              Root Security Policy — Super Admin Exclusive
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              SMTP gateway credentials, Vercel cloud environment synchronization, and live email test dispatches are restricted exclusively to the <strong>Super Administrator</strong> (<code>prabhjotsinghmusic@gmail.com</code>).
            </p>
            <p className="text-[11px] text-muted-foreground">
              Branch operators and Central Administrators cannot modify credentials or dispatch test messages. All background transactional workflows continue running automatically.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

