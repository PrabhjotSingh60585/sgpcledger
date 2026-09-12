'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Users, Database, Mail, Save, ScrollText, Settings2, LockKeyhole, Smartphone, CheckCircle2, QrCode, AlertTriangle, KeyRound, Sparkles } from 'lucide-react';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { TwoFactorPolicyTree, defaultTwoFactorPolicyTree } from '@/lib/types';
import { Universal2FADialog } from '@/components/auth/universal-2fa-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

type SuperAdminConfig = {
  smtpHost: string;
  smtpPort: number;
  requireMfaForAdmins: boolean;
  requireMfaForBranches: boolean;
  invitationExpiryDays: number;
  sessionTimeoutMinutes: number;
  auditLogRetentionDays: number;
  logAllUserActions: boolean;
  logAuthenticationEvents: boolean;
  enabledFeatures: Record<string, boolean>;
  globalSmtpEnabled: boolean;
  twoFactorPolicies: TwoFactorPolicyTree;
};

const defaultConfig: SuperAdminConfig = {
  smtpHost: 'smtp.gmail.com',
  smtpPort: 587,
  requireMfaForAdmins: true,
  requireMfaForBranches: false,
  invitationExpiryDays: 7,
  sessionTimeoutMinutes: 60,
  auditLogRetentionDays: 365,
  logAllUserActions: true,
  logAuthenticationEvents: true,
  enabledFeatures: { staffDossiers: true, beneficiaryLedger: true, gmailDispatch: true, offlineMode: true },
  globalSmtpEnabled: true,
  twoFactorPolicies: defaultTwoFactorPolicyTree,
};

export default function SuperAdminPage() {
  const router = useRouter();
  const db = useFirestore();
  const { toast } = useToast();
  const { currentUserProfile, allUsers, isSuperAdmin, executeSecureAction } = useData();
  const [config, setConfig] = useState<SuperAdminConfig>(defaultConfig);
  const [isSaving, setIsSaving] = useState(false);
  const [test2FaOpen, setTest2FaOpen] = useState(false);

  // Load existing config on mount
  useEffect(() => {
    if (!db) return;
    getDoc(doc(db, 'system_settings', 'super_admin_config'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setConfig((prev) => ({
            ...prev,
            ...data,
            twoFactorPolicies: {
              ...defaultTwoFactorPolicyTree,
              ...(data.twoFactorPolicies || {}),
            },
          }));
        }
      })
      .catch((err) => console.warn('Could not load super_admin_config:', err));
  }, [db]);

  useEffect(() => {
    if (currentUserProfile && !isSuperAdmin) router.replace('/dashboard');
  }, [currentUserProfile, isSuperAdmin, router]);

  if (!isSuperAdmin) return null;

  const admins = allUsers.filter((user) => user.role === 'admin');
  const branches = allUsers.filter((user) => user.role === 'branch');
  const suspended = allUsers.filter((user) => user.status === 'suspended');
  const pending = allUsers.filter((user) => user.inviteStatus === 'pending');
  const updateConfig = <K extends keyof SuperAdminConfig>(key: K, value: SuperAdminConfig[K]) => setConfig((current) => ({ ...current, [key]: value }));
  const updateFeature = (key: string, value: boolean) => setConfig((current) => ({ ...current, enabledFeatures: { ...current.enabledFeatures, [key]: value } }));
  const update2FaPolicy = <K extends keyof TwoFactorPolicyTree>(key: K, value: TwoFactorPolicyTree[K]) => {
    setConfig((current) => ({
      ...current,
      twoFactorPolicies: {
        ...(current.twoFactorPolicies || defaultTwoFactorPolicyTree),
        [key]: value,
      },
    }));
  };

  const saveConfig = async () => {
    if (!db) return;
    await executeSecureAction(
      'superAdminPolicyChange',
      {
        title: 'Super Admin Policy Authorization',
        description: 'Authorize changes to the Universal 2FA Policy Tree and governance rules.',
      },
      async () => {
        setIsSaving(true);
        try {
          await setDoc(doc(db, 'system_settings', 'super_admin_config'), { ...config, updatedAt: new Date().toISOString(), updatedBy: currentUserProfile?.uid }, { merge: true });
          toast({ title: 'Configuration saved', description: 'Super Admin Universal 2FA policies are now active across the institution.' });
        } catch (error: any) {
          toast({ variant: 'destructive', title: 'Save failed', description: error?.message || 'Could not save configuration.' });
        } finally { setIsSaving(false); }
      }
    );
  };

  const tabs: [string, string][] = [
    ['smtp', 'SMTP Gateway'], ['auth', 'Dual 2FA Tree'], ['users', 'User Workflow'], ['branches', 'Branch Workflow'],
    ['permissions', 'Permissions'], ['navigation', 'Navigation/Tabs'], ['features', 'Feature Flags'], ['security', 'Security'],
    ['invitations', 'Invitations'], ['session', 'Session Settings'], ['audit', 'Audit Logs'],
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
        <div className="rounded-2xl bg-slate-900 p-3 text-white shadow-lg">
          <ShieldCheck className="h-7 w-7 text-amber-400" />
        </div>
        <div>
          <p className="text-xs font-black uppercase tracking-[0.25em] text-primary">Restricted Control Plane</p>
          <h1 className="text-3xl font-black tracking-tight">Super Admin Dashboard</h1>
          <p className="text-muted-foreground">Universal Dual 2FA Policy Tree, Identity Governance, and High-Security Protocols.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Administrators', value: admins.length, icon: ShieldCheck },
          { label: 'Branches', value: branches.length, icon: Database },
          { label: 'Pending Invitations', value: pending.length, icon: Mail },
          { label: 'Suspended Users', value: suspended.length, icon: Users },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-2xl border bg-card p-5 shadow-sm">
            <Icon className="mb-4 h-5 w-5 text-primary" />
            <p className="text-3xl font-black">{value}</p>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <Tabs defaultValue="auth" className="space-y-6">
        <TabsList className="grid h-auto grid-cols-2 gap-2 bg-transparent md:grid-cols-5 lg:grid-cols-11">
          {tabs.map(([value, label]) => (
            <TabsTrigger key={value} value={value} className="min-h-10 text-[10px] font-black">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          {/* TAB 1: SMTP CONFIG */}
          <TabsContent value="smtp" className="mt-0 space-y-5">
            <Heading icon={Mail} title="Institutional SMTP Gateway" />
            <Toggle label="Enable SMTP Globally Across Application" checked={config.globalSmtpEnabled !== false} onChange={(v) => updateConfig('globalSmtpEnabled', v)} />
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="SMTP Host">
                <Input value={config.smtpHost} onChange={(e) => updateConfig('smtpHost', e.target.value)} />
              </Field>
              <Field label="SMTP Port">
                <Input type="number" value={config.smtpPort} onChange={(e) => updateConfig('smtpPort', Number(e.target.value))} />
              </Field>
            </div>
            <p className="text-xs text-muted-foreground">
              Master gateway uses Google TLS Port 587 with verified App Password credentials for <span className="font-mono font-bold text-slate-800 dark:text-slate-200">babaajapalsingh@gmail.com</span>.
            </p>
          </TabsContent>

          {/* TAB 2: UNIVERSAL DUAL 2FA SECURITY TREE */}
          <TabsContent value="auth" className="mt-0 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
              <div>
                <Heading icon={LockKeyhole} title="Universal Dual 2FA Policy Tree" />
                <p className="text-xs text-muted-foreground mt-1">
                  Enforce Google SMTP OTP and Google Authenticator TOTP across sensitive operations in every module.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTest2FaOpen(true)}
                className="rounded-xl border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950 font-bold gap-2 self-start text-xs shadow-sm"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Test Dual 2FA Dialog
              </Button>
            </div>

            {/* MASTER SYSTEM TOGGLE */}
            <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-5 flex items-center justify-between shadow-sm">
              <div className="space-y-1 pr-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black uppercase tracking-wider text-primary">Master System Switch</span>
                  <Badge className="bg-primary text-white text-[9px] font-bold">Universal Security</Badge>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Enforce Universal Dual 2FA Engine Across SGPC Ledger
                </p>
                <p className="text-xs text-muted-foreground">
                  When enabled, functions selected below require dual verification (Gmail OTP or Google Authenticator TOTP).
                </p>
              </div>
              <Switch
                checked={config.twoFactorPolicies?.master2FAEnabled !== false}
                onCheckedChange={(v) => update2FaPolicy('master2FAEnabled', v)}
              />
            </div>

            {/* SESSION GRACE WINDOW */}
            <div className="rounded-2xl border p-4 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <Label className="text-xs font-black uppercase tracking-wider">Session Security Grace Period</Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Remember authorization so verified administrators do not have to re-enter OTP for each rapid sub-action.
                </p>
              </div>
              <Select
                value={String(config.twoFactorPolicies?.sessionGraceMinutes ?? 10)}
                onValueChange={(v) => update2FaPolicy('sessionGraceMinutes', Number(v))}
              >
                <SelectTrigger className="w-[200px] rounded-xl font-bold text-xs bg-card">
                  <SelectValue placeholder="Grace period" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="0" className="text-xs font-bold">Require 2FA Every Action</SelectItem>
                  <SelectItem value="5" className="text-xs font-bold">5 Minutes Grace</SelectItem>
                  <SelectItem value="10" className="text-xs font-bold">10 Minutes (Recommended)</SelectItem>
                  <SelectItem value="15" className="text-xs font-bold">15 Minutes Grace</SelectItem>
                  <SelectItem value="30" className="text-xs font-bold">30 Minutes Grace</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* THE HIERARCHICAL FUNCTION TREE */}
            <div className="space-y-3 pt-2">
              <p className="text-xs font-black uppercase tracking-widest text-muted-foreground">
                Function-Level Verification Branches (The 2FA Tree)
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                {/* Branch 1: Login */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <KeyRound className="h-4 w-4 text-primary" /> Session Login Dual 2FA
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require Gmail OTP or Google Authenticator when logging in to protected accounts.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.enforceOnLogin !== false}
                    onCheckedChange={(v) => update2FaPolicy('enforceOnLogin', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>

                {/* Branch 2: Payroll */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" /> Payroll & Salary Disbursal
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require 2FA authorization before approving monthly salary bills or releasing payroll.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.payrollSalaryDisbursal !== false}
                    onCheckedChange={(v) => update2FaPolicy('payrollSalaryDisbursal', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>

                {/* Branch 3: Procurement */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <ShieldCheck className="h-4 w-4 text-blue-600" /> Purchase Orders & Payment Release
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require 2FA authorization when approving Purchase Orders (PO) or releasing vendor funds.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.procurementPOApproval !== false}
                    onCheckedChange={(v) => update2FaPolicy('procurementPOApproval', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>

                {/* Branch 4: Leave Override */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <ShieldCheck className="h-4 w-4 text-amber-600" /> Branch Executive Override of Leaves
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require 2FA authorization when a Branch Manager overrides HR duties on Stage 1 leaves.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.leaveExecutiveOverride !== false}
                    onCheckedChange={(v) => update2FaPolicy('leaveExecutiveOverride', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>

                {/* Branch 5: User Management */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Users className="h-4 w-4 text-rose-600" /> User Account Deletion & Suspension
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require 2FA authorization before permanently deleting or suspending any user account.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.userAccountDeletion !== false}
                    onCheckedChange={(v) => update2FaPolicy('userAccountDeletion', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>

                {/* Branch 6: Super Admin Settings */}
                <div className="rounded-2xl border p-4 bg-card hover:border-primary/40 transition-all flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <Settings2 className="h-4 w-4 text-purple-600" /> Super Admin Policy Modification
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Require 2FA authorization before committing changes to Super Admin policies or SMTP settings.
                    </p>
                  </div>
                  <Switch
                    checked={config.twoFactorPolicies?.superAdminPolicyChange !== false}
                    onCheckedChange={(v) => update2FaPolicy('superAdminPolicyChange', v)}
                    disabled={!config.twoFactorPolicies?.master2FAEnabled}
                  />
                </div>
              </div>
            </div>
          </TabsContent>

          {/* OTHER EXISTING TABS */}
          <TabsContent value="users" className="mt-0 space-y-4">
            <Heading icon={Users} title="User Workflow" />
            <Toggle label="Log all user lifecycle actions" checked={config.logAllUserActions} onChange={(v) => updateConfig('logAllUserActions', v)} />
            <p className="text-sm text-muted-foreground">Create, suspend, reactivate, invite, permission, and deletion events are recorded for every user.</p>
          </TabsContent>

          <TabsContent value="branches" className="mt-0 space-y-4">
            <Heading icon={Database} title="Branch Workflow" />
            <p className="text-sm text-muted-foreground">Admins govern explicit branch IDs. Branch invitations inherit the branch manager&apos;s branch and cannot create Admin or Branch accounts.</p>
          </TabsContent>

          <TabsContent value="permissions" className="mt-0 space-y-4">
            <Heading icon={ShieldCheck} title="Permission Configuration" />
            <p className="text-sm text-muted-foreground">Permission presets are managed from User Permissions. Super Admin policies cannot be changed by branch users.</p>
          </TabsContent>

          <TabsContent value="navigation" className="mt-0 space-y-4">
            <Heading icon={Settings2} title="Navigation/Tabs" />
            <p className="text-sm text-muted-foreground">Super Admin navigation is governance-only. Salary, advances, beneficiaries, and operational accounting menus are hidden.</p>
          </TabsContent>

          <TabsContent value="features" className="mt-0 space-y-4">
            <Heading icon={Settings2} title="Feature Flags" />
            {Object.entries(config.enabledFeatures).map(([key, value]) => (
              <Toggle key={key} label={key.replace(/[A-Z]/g, (l) => ` ${l}`).replace(/^./, (l) => l.toUpperCase())} checked={value} onChange={(v) => updateFeature(key, v)} />
            ))}
          </TabsContent>

          <TabsContent value="security" className="mt-0 space-y-5">
            <Heading icon={LockKeyhole} title="Security Settings" />
            <Field label="Audit retention days">
              <Input type="number" value={config.auditLogRetentionDays} onChange={(e) => updateConfig('auditLogRetentionDays', Number(e.target.value))} />
            </Field>
            <Field label="Session timeout minutes">
              <Input type="number" value={config.sessionTimeoutMinutes} onChange={(e) => updateConfig('sessionTimeoutMinutes', Number(e.target.value))} />
            </Field>
            <Toggle label="Log authentication events" checked={config.logAuthenticationEvents} onChange={(v) => updateConfig('logAuthenticationEvents', v)} />
          </TabsContent>

          <TabsContent value="invitations" className="mt-0 space-y-5">
            <Heading icon={Mail} title="Invitation Settings" />
            <Field label="Invitation expiry days">
              <Input type="number" min="1" value={config.invitationExpiryDays} onChange={(e) => updateConfig('invitationExpiryDays', Number(e.target.value))} />
            </Field>
            <Toggle label="Enable Gmail invitation dispatch" checked={config.enabledFeatures.gmailDispatch} onChange={(v) => updateFeature('gmailDispatch', v)} />
          </TabsContent>

          <TabsContent value="session" className="mt-0 space-y-5">
            <Heading icon={LockKeyhole} title="Session Settings" />
            <Field label="Session timeout minutes">
              <Input type="number" min="5" value={config.sessionTimeoutMinutes} onChange={(e) => updateConfig('sessionTimeoutMinutes', Number(e.target.value))} />
            </Field>
            <p className="text-sm text-muted-foreground">Session revocation and inactivity policies apply to elevated accounts first.</p>
          </TabsContent>

          <TabsContent value="audit" className="mt-0 space-y-5">
            <Heading icon={ScrollText} title="Audit Log Settings" />
            <Toggle label="Record all user activity" checked={config.logAllUserActions} onChange={(v) => updateConfig('logAllUserActions', v)} />
            <p className="text-sm text-muted-foreground">Audit logs are append-only. Admins see governed events; Super Admin sees all events.</p>
          </TabsContent>
        </div>
      </Tabs>

      <div className="flex items-center gap-4">
        <Button onClick={saveConfig} disabled={isSaving} className="gap-2 h-11 px-6 rounded-xl font-bold bg-primary text-white shadow-md">
          <Save className="h-4 w-4" />
          {isSaving ? 'Saving Policies...' : 'Save Super Admin Configuration'}
        </Button>
      </div>

      {/* Live Test Modal */}
      <Universal2FADialog
        open={test2FaOpen}
        onOpenChange={setTest2FaOpen}
        actionTitle="Super Admin Security Verification Test"
        actionDescription="Testing live Google SMTP OTP & Authenticator TOTP verification pipeline."
        targetEmail={currentUserProfile?.email || 'babaajapalsingh@gmail.com'}
        totpSecret={currentUserProfile?.twoFactorSecret}
        onSuccess={() => {
          toast({
            title: 'Test Verification Succeeded 🟢',
            description: 'The Universal Dual 2FA verification pipeline is fully operational!',
          });
        }}
      />
    </div>
  );
}

function Heading({ icon: Icon, title }: { icon: typeof Mail; title: string }) { return <div className="flex items-center gap-3"><Icon className="h-5 w-5 text-primary" /><h2 className="text-lg font-black">{title}</h2></div>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label className="text-xs font-black uppercase tracking-wider">{label}</Label>{children}</div>; }
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) { return <div className="flex items-center justify-between rounded-xl border p-4"><Label className="font-bold">{label}</Label><Switch checked={checked} onCheckedChange={onChange} /></div>; }
