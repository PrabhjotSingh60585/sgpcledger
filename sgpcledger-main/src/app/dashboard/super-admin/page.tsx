'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Users, Database, Mail, Save, ScrollText, Settings2, LockKeyhole } from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';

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
};

const defaultConfig: SuperAdminConfig = {
  smtpHost: 'smtp.gmail.com', smtpPort: 587, requireMfaForAdmins: true,
  requireMfaForBranches: false, invitationExpiryDays: 7, sessionTimeoutMinutes: 60,
  auditLogRetentionDays: 365, logAllUserActions: true, logAuthenticationEvents: true,
  enabledFeatures: { staffDossiers: true, beneficiaryLedger: true, gmailDispatch: true, offlineMode: true },
  globalSmtpEnabled: true,
};

export default function SuperAdminPage() {
  const router = useRouter();
  const db = useFirestore();
  const { toast } = useToast();
  const { currentUserProfile, allUsers, isSuperAdmin } = useData();
  const [config, setConfig] = useState<SuperAdminConfig>(defaultConfig);
  const [isSaving, setIsSaving] = useState(false);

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

  const saveConfig = async () => {
    if (!db) return;
    setIsSaving(true);
    try {
      await setDoc(doc(db, 'system_settings', 'super_admin_config'), { ...config, updatedAt: new Date().toISOString(), updatedBy: currentUserProfile?.uid }, { merge: true });
      toast({ title: 'Configuration saved', description: 'Super Admin policies are now active.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Save failed', description: error?.message || 'Could not save configuration.' });
    } finally { setIsSaving(false); }
  };

  const tabs: [string, string][] = [
    ['smtp', 'SMTP Configuration'], ['auth', 'Authentication'], ['users', 'User Workflow'], ['branches', 'Branch Workflow'],
    ['permissions', 'Permissions'], ['navigation', 'Navigation/Tabs'], ['features', 'Feature Flags'], ['security', 'Security'],
    ['invitations', 'Invitations'], ['session', 'Session Settings'], ['audit', 'Audit Logs'],
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4"><div className="rounded-2xl bg-slate-900 p-3 text-white shadow-lg"><ShieldCheck className="h-7 w-7" /></div><div><p className="text-xs font-black uppercase tracking-[0.25em] text-primary">Restricted Control Plane</p><h1 className="text-3xl font-black tracking-tight">Super Admin Dashboard</h1><p className="text-muted-foreground">Global policies, identity governance, and security controls.</p></div></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[
        { label: 'Administrators', value: admins.length, icon: ShieldCheck }, { label: 'Branches', value: branches.length, icon: Database }, { label: 'Pending Invitations', value: pending.length, icon: Mail }, { label: 'Suspended Users', value: suspended.length, icon: Users },
      ].map(({ label, value, icon: Icon }) => <div key={label} className="rounded-2xl border bg-card p-5 shadow-sm"><Icon className="mb-4 h-5 w-5 text-primary" /><p className="text-3xl font-black">{value}</p><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p></div>)}</div>

      <Tabs defaultValue="smtp" className="space-y-6">
        <TabsList className="grid h-auto grid-cols-2 gap-2 bg-transparent md:grid-cols-5 lg:grid-cols-10">{tabs.map(([value, label]) => <TabsTrigger key={value} value={value} className="min-h-10 text-[10px] font-black">{label}</TabsTrigger>)}</TabsList>
        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          <TabsContent value="smtp" className="mt-0 space-y-5"><Heading icon={Mail} title="SMTP Configuration" /><Toggle label="Enable SMTP Globally Across Application" checked={config.globalSmtpEnabled !== false} onChange={(v) => updateConfig('globalSmtpEnabled', v)} /><div className="grid gap-4 md:grid-cols-2"><Field label="SMTP Host"><Input value={config.smtpHost} onChange={(e) => updateConfig('smtpHost', e.target.value)} /></Field><Field label="SMTP Port"><Input type="number" value={config.smtpPort} onChange={(e) => updateConfig('smtpPort', Number(e.target.value))} /></Field></div><p className="text-xs text-muted-foreground">Master toggle ensures 2FA gracefully falls back to simulation mode if disabled. Credentials remain deployment secrets.</p></TabsContent>
          <TabsContent value="auth" className="mt-0 space-y-4"><Heading icon={LockKeyhole} title="Authentication Configuration" /><Toggle label="Require MFA for Admins" checked={config.requireMfaForAdmins} onChange={(v) => updateConfig('requireMfaForAdmins', v)} /><Toggle label="Require MFA for Branch Managers" checked={config.requireMfaForBranches} onChange={(v) => updateConfig('requireMfaForBranches', v)} /></TabsContent>
          <TabsContent value="users" className="mt-0 space-y-4"><Heading icon={Users} title="User Workflow" /><Toggle label="Log all user lifecycle actions" checked={config.logAllUserActions} onChange={(v) => updateConfig('logAllUserActions', v)} /><p className="text-sm text-muted-foreground">Create, suspend, reactivate, invite, permission, and deletion events are recorded for every user.</p></TabsContent>
          <TabsContent value="branches" className="mt-0 space-y-4"><Heading icon={Database} title="Branch Workflow" /><p className="text-sm text-muted-foreground">Admins govern explicit branch IDs. Branch invitations inherit the branch manager&apos;s branch and cannot create Admin or Branch accounts.</p></TabsContent>
          <TabsContent value="permissions" className="mt-0 space-y-4"><Heading icon={ShieldCheck} title="Permission Configuration" /><p className="text-sm text-muted-foreground">Permission presets are managed from User Permissions. Super Admin policies cannot be changed by branch users.</p></TabsContent>
          <TabsContent value="navigation" className="mt-0 space-y-4"><Heading icon={Settings2} title="Navigation/Tabs" /><p className="text-sm text-muted-foreground">Super Admin navigation is governance-only. Salary, advances, beneficiaries, and operational accounting menus are hidden.</p></TabsContent>
          <TabsContent value="features" className="mt-0 space-y-4"><Heading icon={Settings2} title="Feature Flags" />{Object.entries(config.enabledFeatures).map(([key, value]) => <Toggle key={key} label={key.replace(/[A-Z]/g, (l) => ` ${l}`).replace(/^./, (l) => l.toUpperCase())} checked={value} onChange={(v) => updateFeature(key, v)} />)}</TabsContent>
          <TabsContent value="security" className="mt-0 space-y-5"><Heading icon={LockKeyhole} title="Security Settings" /><Field label="Audit retention days"><Input type="number" value={config.auditLogRetentionDays} onChange={(e) => updateConfig('auditLogRetentionDays', Number(e.target.value))} /></Field><Field label="Session timeout minutes"><Input type="number" value={config.sessionTimeoutMinutes} onChange={(e) => updateConfig('sessionTimeoutMinutes', Number(e.target.value))} /></Field><Toggle label="Log authentication events" checked={config.logAuthenticationEvents} onChange={(v) => updateConfig('logAuthenticationEvents', v)} /></TabsContent>
          <TabsContent value="invitations" className="mt-0 space-y-5"><Heading icon={Mail} title="Invitation Settings" /><Field label="Invitation expiry days"><Input type="number" min="1" value={config.invitationExpiryDays} onChange={(e) => updateConfig('invitationExpiryDays', Number(e.target.value))} /></Field><Toggle label="Enable Gmail invitation dispatch" checked={config.enabledFeatures.gmailDispatch} onChange={(v) => updateFeature('gmailDispatch', v)} /></TabsContent>
          <TabsContent value="session" className="mt-0 space-y-5"><Heading icon={LockKeyhole} title="Session Settings" /><Field label="Session timeout minutes"><Input type="number" min="5" value={config.sessionTimeoutMinutes} onChange={(e) => updateConfig('sessionTimeoutMinutes', Number(e.target.value))} /></Field><p className="text-sm text-muted-foreground">Session revocation and inactivity policies apply to elevated accounts first.</p></TabsContent>
          <TabsContent value="audit" className="mt-0 space-y-5"><Heading icon={ScrollText} title="Audit Log Settings" /><Toggle label="Record all user activity" checked={config.logAllUserActions} onChange={(v) => updateConfig('logAllUserActions', v)} /><p className="text-sm text-muted-foreground">Audit logs are append-only. Admins see governed events; Super Admin sees all events.</p></TabsContent>
        </div>
      </Tabs>
      <Button onClick={saveConfig} disabled={isSaving} className="gap-2"><Save className="h-4 w-4" />{isSaving ? 'Saving...' : 'Save Super Admin Configuration'}</Button>
    </div>
  );
}

function Heading({ icon: Icon, title }: { icon: typeof Mail; title: string }) { return <div className="flex items-center gap-3"><Icon className="h-5 w-5 text-primary" /><h2 className="text-lg font-black">{title}</h2></div>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label className="text-xs font-black uppercase tracking-wider">{label}</Label>{children}</div>; }
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) { return <div className="flex items-center justify-between rounded-xl border p-4"><Label className="font-bold">{label}</Label><Switch checked={checked} onCheckedChange={onChange} /></div>; }
