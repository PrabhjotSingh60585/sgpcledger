'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck, Users, Database, Mail, Save, ScrollText, Settings2, LockKeyhole, Smartphone, CheckCircle2, QrCode, AlertTriangle, KeyRound, Sparkles, Loader2 } from 'lucide-react';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/context/language-context';
import { TwoFactorPolicyTree, defaultTwoFactorPolicyTree } from '@/lib/types';
import { Universal2FADialog } from '@/components/auth/universal-2fa-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

import { WorkflowRoleManagement } from '@/components/super-admin/workflow-role-management';
import { RootWorkflowEngine } from '@/components/super-admin/root-workflow-engine';
import { ActivityLogStream } from '@/components/super-admin/activity-log-stream';
import { FirebaseDatabaseManager } from '@/components/super-admin/firebase-database-manager';
import { BranchOverlordManager } from '@/components/super-admin/branch-overlord-manager';
import { GlobalBroadcastManager } from '@/components/super-admin/global-broadcast-manager';
import { DeviceIpTracker } from '@/components/super-admin/device-ip-tracker';
import { FYERollover } from '@/components/super-admin/fye-rollover';
import { SecurityGeoFence } from '@/components/super-admin/security-geo-fence';
import { CustomReportBuilder } from '@/components/super-admin/custom-report-builder';
import { DisasterRecovery } from '@/components/super-admin/disaster-recovery';
import { SmtpSuperControl } from '@/components/super-admin/smtp-super-control';
import { BiometricSqlConsole } from '@/components/super-admin/biometric-sql-console';
import { WorkflowSmtpControl } from '@/components/super-admin/workflow-smtp-control';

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
  rolePermissions: Record<'admin' | 'branch' | 'user', Record<string, boolean>>;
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
  enabledFeatures: { staffDossiers: true, beneficiaryLedger: true, gmailDispatch: true, offlineMode: true, budgetBuilder: false, feeManagement: false, communicationHub: true },
  rolePermissions: {
    admin: { salary: true, advance: true, leave: true, procurement: true, inventory: true, grant: true, brs: true, cheque: true, bank: true, report: true, budget: true, fee: true, communication: true, staff_dossiers: true, user_permissions: true, beneficiaries: true, configuration: true, knowledge_base: true, fleet: true, budgets: true, workflows: true },
    branch: { salary: true, advance: true, leave: true, procurement: true, inventory: true, grant: true, brs: true, cheque: true, bank: true, report: true, budget: true, fee: true, communication: true, staff_dossiers: true, user_permissions: true, beneficiaries: true, configuration: true, knowledge_base: true, fleet: true, budgets: true, workflows: true },
    user: { salary: true, advance: true, leave: true, procurement: false, inventory: false, grant: false, brs: false, cheque: false, bank: false, report: false, budget: false, fee: true, communication: true, staff_dossiers: true, user_permissions: false, beneficiaries: false, configuration: true, knowledge_base: true, fleet: false, budgets: false, workflows: false }
  },
  globalSmtpEnabled: true,
  twoFactorPolicies: defaultTwoFactorPolicyTree,
};

export function SuperAdminPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentTabParam = searchParams?.get('tab') || 'workflow_management';
  const [activeTab, setActiveTab] = useState(currentTabParam);

  const db = useFirestore();
  const { toast } = useToast();
  const { currentUserProfile, allUsers, isSuperAdmin, executeSecureAction } = useData();
  const { isPunjabi, t } = useLanguage();
  const [config, setConfig] = useState<SuperAdminConfig>(defaultConfig);
  const [isSaving, setIsSaving] = useState(false);
  const [test2FaOpen, setTest2FaOpen] = useState(false);

  // Sync tab if URL changes (e.g. from sidebar clicks)
  useEffect(() => {
    if (currentTabParam && currentTabParam !== activeTab) {
      setActiveTab(currentTabParam);
    }
  }, [currentTabParam]);

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    router.replace(`/dashboard/super-admin?tab=${val}`, { scroll: false });
  };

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
        title: isPunjabi ? 'ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ ਪ੍ਰਵਾਨਗੀ' : 'Super Admin Policy Authorization',
        description: isPunjabi
          ? 'ਦੋਹਰੀ ਸੁਰੱਖਿਆ ਨਿਯਮਾਵਲੀ ਅਤੇ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮਾਂ ਵਿੱਚ ਤਬਦੀਲੀ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ।'
          : 'Authorize changes to the Universal 2FA Policy Tree and governance rules.',
      },
      async () => {
        setIsSaving(true);
        try {
          await setDoc(doc(db, 'system_settings', 'super_admin_config'), { ...config, updatedAt: new Date().toISOString(), updatedBy: currentUserProfile?.uid }, { merge: true });
          toast({
            title: isPunjabi ? 'ਸੰਰਚਨਾ ਸੁਰੱਖਿਅਤ ਕੀਤੀ ਗਈ' : 'Configuration saved',
            description: isPunjabi
              ? 'ਕੇਂਦਰੀ ਸੁਰੱਖਿਆ ਨਿਯਮ ਸਫਲਤਾਪੂਰਵਕ ਲਾਗੂ ਹੋ ਗਏ ਹਨ।'
              : 'Super Admin Universal 2FA policies are now active across the institution.'
          });
        } catch (error: any) {
          toast({
            variant: 'destructive',
            title: isPunjabi ? 'ਸੁਰੱਖਿਅਤ ਨਹੀਂ ਹੋ ਸਕਿਆ' : 'Save failed',
            description: error?.message || 'Could not save configuration.'
          });
        } finally { setIsSaving(false); }
      }
    );
  };

  const tabs: [string, string][] = [
    ['smtp_super_control', isPunjabi ? 'ਕੇਂਦਰੀ ਈਮੇਲ ਗੇਟਵੇ (SMTP)' : 'Central Email Gateway (SMTP)'],
    ['workflow_smtp_control', isPunjabi ? 'ਕਾਰਜ-ਪ੍ਰਣਾਲੀ ਈਮੇਲ ਸੁਨੇਹੇ (Workflow SMTP)' : 'Workflow Event Notifications (SMTP)'],
    ['biometric_sql_console', isPunjabi ? 'ਬਾਇਓਮੈਟ੍ਰਿਕ SQL ਵੈੱਬਹੁੱਕ' : 'Biometric Machine & SQL Webhook'],
    ['workflow_management', isPunjabi ? 'ਪ੍ਰਵਾਨਗੀ ਅਤੇ ਅਧਿਕਾਰ ਨਿਯਮ' : 'Workflow & Approval Rules'],
    ['root_engine', isPunjabi ? 'ਪ੍ਰਵਾਨਗੀ ਪ੍ਰਣਾਲੀ ਅਤੇ ਕੰਟਰੋਲ' : 'Approval Engine & Controls'],
    ['branches', isPunjabi ? 'ਸ਼ਾਖਾਵਾਂ ਅਤੇ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧ' : 'Gurdwaras & Section Offices'],
    ['activity_trail', isPunjabi ? 'ਆਡਿਟ ਲੌਗ ਅਤੇ ਕਾਰਵਾਈ ਰਿਕਾਰਡ' : 'Audit Log & Activity Trail'],
    ['database', isPunjabi ? 'ਕੇਂਦਰੀ ਡਾਟਾਬੇਸ ਪ੍ਰਬੰਧਨ' : 'Central Database Console'],
    ['broadcast', isPunjabi ? 'ਕੇਂਦਰੀ ਸੂਚਨਾ ਅਤੇ ਹੁਕਮਨਾਮੇ' : 'Central Circulars & Notices'],
    ['ip_tracking', isPunjabi ? 'ਅਧਿਕਾਰਤ ਯੰਤਰ ਅਤੇ ਲੌਗਿਨ ਸੁਰੱਖਿਆ' : 'Authorized Terminals & Security'],
    ['fye_rollover', isPunjabi ? 'ਵਿੱਤੀ ਸਾਲ ਕਲੋਜ਼ਿੰਗ' : 'Financial Year Closing'],
    ['geo_fence', isPunjabi ? 'ਦਫ਼ਤਰੀ ਭੂਗੋਲਿਕ ਸੀਮਾ (ਜੀਓ-ਫੈਂਸ)' : 'Office Geo-Fence Boundaries'],
    ['report_builder', isPunjabi ? 'ਸੰਸਥਾਗਤ ਰਿਪੋਰਟਾਂ' : 'Institutional Reports Registry'],
    ['disaster_recovery', isPunjabi ? 'ਡਾਟਾ ਬੈਕਅੱਪ ਅਤੇ ਪੁਨਰ-ਪ੍ਰਾਪਤੀ' : 'Data Backup & Recovery'],
    ['auth', isPunjabi ? 'ਦੋਹਰੀ ਸੁਰੱਖਿਆ ਪ੍ਰਣਾਲੀ (2FA)' : 'Dual Security & 2FA Rules'],
    ['features', isPunjabi ? 'ਚਾਲੂ ਸਿਸਟਮ ਮੌਡਿਊਲ' : 'Active Institutional Modules'],
    ['role_matrix', isPunjabi ? 'ਮੌਡਿਊਲ ਅਤੇ ਸਲਾਈਡ ਅਧਿਕਾਰ' : 'Module & Slide Permissions'],
    ['security', isPunjabi ? 'ਸੈਸ਼ਨ ਅਤੇ ਸੁਰੱਖਿਆ ਪ੍ਰਬੰਧ' : 'Session & Security Rules'],
  ];

  return (
    <div className="space-y-8">
      <div className="flex items-start gap-4">
        <div className="rounded-2xl bg-slate-900 p-3 text-white shadow-lg">
          <ShieldCheck className="h-7 w-7 text-amber-400" />
        </div>
        <div>
          <p className="text-xs font-black uppercase tracking-[0.25em] text-primary">
            {isPunjabi ? 'ਕੇਂਦਰੀ ਪ੍ਰਬੰਧਕੀ ਦਫ਼ਤਰ' : 'Central Governance Office'}
          </p>
          <h1 className="text-3xl font-black tracking-tight">
            {isPunjabi ? 'ਕੇਂਦਰੀ ਪ੍ਰਬੰਧਕੀ ਕੰਟਰੋਲ (Super Admin)' : 'Central Institutional Governance'}
          </h1>
          <p className="text-muted-foreground">
            {isPunjabi
              ? 'ਸੰਸਥਾਗਤ ਪ੍ਰਬੰਧਕੀ ਨਿਯਮ, ਕੇਂਦਰੀ ਆਡਿਟ ਲੌਗ, ਡਾਟਾਬੇਸ ਅਤੇ ਅਧਿਕਾਰ ਪ੍ਰਣਾਲੀ।'
              : 'Institutional Governance Rules, Central Audit Log, Database Console & System Permissions.'}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        {[
          [isPunjabi ? 'ਮੁੱਖ ਪ੍ਰਬੰਧਕ' : 'Central Administrators', admins.length, Users],
          [isPunjabi ? 'ਸ਼ਾਖਾਵਾਂ / ਗੁਰਦੁਆਰਾ ਦਫ਼ਤਰ' : 'Gurdwaras & Section Offices', branches.length, Users],
          [isPunjabi ? 'ਰੋਕੇ ਗਏ ਖਾਤੇ' : 'Suspended Accounts', suspended.length, LockKeyhole],
          [isPunjabi ? 'ਬਕਾਇਆ ਸੱਦੇ' : 'Pending Invitations', pending.length, Mail],
        ].map(([label, count, Icon]: any) => (
          <div key={label} className="rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-2xl font-black">{count}</span>
              <Icon className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <TabsList className="flex flex-wrap gap-2 h-auto bg-transparent p-0">
          {tabs.map(([value, label]) => (
            <TabsTrigger key={value} value={value} className="min-h-10 text-[11px] font-black border bg-card shadow-sm px-4 rounded-xl">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="rounded-3xl border bg-card p-6 shadow-sm">
          {/* TAB: CENTRAL SMTP ROOT CONTROL */}
          <TabsContent value="smtp_super_control" className="mt-0">
            <SmtpSuperControl />
          </TabsContent>

          {/* TAB: WORKFLOW EVENT SMTP CONTROL */}
          <TabsContent value="workflow_smtp_control" className="mt-0">
            <WorkflowSmtpControl />
          </TabsContent>

          {/* TAB: BIOMETRIC SQL WEBHOOK & DATA TABLE */}
          <TabsContent value="biometric_sql_console" className="mt-0">
            <BiometricSqlConsole />
          </TabsContent>

          {/* TAB 0: CENTRAL WORKFLOW & ROLE MANAGEMENT */}
          <TabsContent value="workflow_management" className="mt-0">
            <WorkflowRoleManagement />
          </TabsContent>

          {/* TAB 1: ROOT WORKFLOW ENGINE */}
          <TabsContent value="root_engine" className="mt-0">
            <RootWorkflowEngine />
          </TabsContent>

          {/* TAB 2: BRANCH OVERLORD */}
          <TabsContent value="branches" className="mt-0">
            <BranchOverlordManager />
          </TabsContent>

          {/* TAB 3: UNIFIED REAL-TIME ACTIVITY TRAIL */}
          <TabsContent value="activity_trail" className="mt-0">
            <ActivityLogStream />
          </TabsContent>

          {/* TAB 4: ROOT FIRESTORE DATABASE CONSOLE */}
          <TabsContent value="database" className="mt-0">
            <FirebaseDatabaseManager />
          </TabsContent>

          {/* TAB 5: GLOBAL BROADCAST */}
          <TabsContent value="broadcast" className="mt-0">
            <GlobalBroadcastManager />
          </TabsContent>

          <TabsContent value="ip_tracking" className="mt-0">
            <DeviceIpTracker />
          </TabsContent>

          <TabsContent value="fye_rollover" className="mt-0">
            <FYERollover />
          </TabsContent>

          <TabsContent value="geo_fence" className="mt-0">
            <SecurityGeoFence />
          </TabsContent>

          <TabsContent value="report_builder" className="mt-0">
            <CustomReportBuilder />
          </TabsContent>

          <TabsContent value="disaster_recovery" className="mt-0">
            <DisasterRecovery />
          </TabsContent>

          {/* TAB: ROLE MATRIX */}
          <TabsContent value="role_matrix" className="mt-0 space-y-5 overflow-x-auto">
            <Heading icon={ShieldCheck} title="Role Slide Permissions (Global Master)" />
            <p className="text-xs text-muted-foreground mb-4">
              Select which slides (modules) are available for the Institutional Admin and Branch Manager roles globally. Super Admin implicitly has access to all.
            </p>
            <div className="border rounded-2xl overflow-hidden bg-white dark:bg-slate-950">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="px-4 py-3 font-black uppercase text-xs tracking-wider text-muted-foreground">Slide / Module</th>
                    <th className="px-4 py-3 font-black uppercase text-xs tracking-wider text-center text-indigo-600">Institutional Admin</th>
                    <th className="px-4 py-3 font-black uppercase text-xs tracking-wider text-center text-teal-600">Branch Manager</th>
                    <th className="px-4 py-3 font-black uppercase text-xs tracking-wider text-center text-emerald-600">Staff / User</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {[
                    { id: 'salary', label: 'Salary Desk & Audit' },
                    { id: 'advance', label: 'Advance Hub & Audit' },
                    { id: 'leave', label: 'Leave Hub' },
                    { id: 'procurement', label: 'Procurement Hub' },
                    { id: 'inventory', label: 'Inventory Management' },
                    { id: 'grant', label: 'Grant Portfolio' },
                    { id: 'brs', label: 'BRS Terminal' },
                    { id: 'cheque', label: 'Instrument Registry' },
                    { id: 'bank', label: 'Bank Registry' },
                    { id: 'report', label: 'Audit Reports' },
                    { id: 'budgets', label: 'Budget Builder' },
                    { id: 'fee', label: 'Fee Management' },
                    { id: 'communication', label: 'Communication Hub' },
                    { id: 'staff_dossiers', label: 'Staff Dossier' },
                    { id: 'user_permissions', label: 'User Permissions' },
                    { id: 'beneficiaries', label: 'Beneficiaries (Parties)' },
                    { id: 'configuration', label: 'Configuration (Settings)' },
                    { id: 'knowledge_base', label: 'Knowledge Base (Help)' }
                  ].map((slide) => (
                    <tr key={slide.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 font-bold text-slate-800 dark:text-slate-200">{slide.label}</td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-indigo-600 rounded border-slate-300 cursor-pointer"
                          checked={config.rolePermissions?.admin?.[slide.id] !== false && (slide.id !== 'budgets' || config.rolePermissions?.admin?.['budget'] !== false)}
                          onChange={(e) => {
                            const newAdminPerms = { ...(config.rolePermissions?.admin || {}) };
                            newAdminPerms[slide.id] = e.target.checked;
                            if (slide.id === 'budgets') newAdminPerms['budget'] = e.target.checked;
                            if (slide.id === 'fee') newAdminPerms['feeManagement'] = e.target.checked;
                            updateConfig('rolePermissions', { ...config.rolePermissions, admin: newAdminPerms });
                          }}
                        />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-teal-600 rounded border-slate-300 cursor-pointer"
                          checked={config.rolePermissions?.branch?.[slide.id] !== false && (slide.id !== 'budgets' || config.rolePermissions?.branch?.['budget'] !== false)}
                          onChange={(e) => {
                            const newBranchPerms = { ...(config.rolePermissions?.branch || {}) };
                            newBranchPerms[slide.id] = e.target.checked;
                            if (slide.id === 'budgets') newBranchPerms['budget'] = e.target.checked;
                            if (slide.id === 'fee') newBranchPerms['feeManagement'] = e.target.checked;
                            updateConfig('rolePermissions', { ...config.rolePermissions, branch: newBranchPerms });
                          }}
                        />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-emerald-600 rounded border-slate-300 cursor-pointer"
                          checked={config.rolePermissions?.user?.[slide.id] !== false && (slide.id !== 'budgets' || config.rolePermissions?.user?.['budget'] !== false)}
                          onChange={(e) => {
                            const newUserPerms = { ...(config.rolePermissions?.user || {}) };
                            newUserPerms[slide.id] = e.target.checked;
                            if (slide.id === 'budgets') newUserPerms['budget'] = e.target.checked;
                            if (slide.id === 'fee') newUserPerms['feeManagement'] = e.target.checked;
                            updateConfig('rolePermissions', { ...config.rolePermissions, user: newUserPerms });
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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

          {/* TAB 6: FEATURE FLAGS */}
          <TabsContent value="features" className="mt-0 space-y-4">
            <Heading icon={Settings2} title="System Feature Flags" />
            <div className="grid gap-3 sm:grid-cols-2">
              {Object.entries(config.enabledFeatures).map(([key, value]) => (
                <Toggle key={key} label={key.replace(/[A-Z]/g, (l) => ` ${l}`).replace(/^./, (l) => l.toUpperCase())} checked={value} onChange={(v) => updateFeature(key, v)} />
              ))}
            </div>
          </TabsContent>

          {/* TAB 7: SECURITY & SESSIONS */}
          <TabsContent value="security" className="mt-0 space-y-5">
            <Heading icon={LockKeyhole} title="System Security & Session Governance" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Audit Retention Period (Days)">
                <Input type="number" value={config.auditLogRetentionDays} onChange={(e) => updateConfig('auditLogRetentionDays', Number(e.target.value))} />
              </Field>
              <Field label="Session Inactivity Timeout (Minutes)">
                <Input type="number" min="5" value={config.sessionTimeoutMinutes} onChange={(e) => updateConfig('sessionTimeoutMinutes', Number(e.target.value))} />
              </Field>
            </div>
            <Toggle label="Log authentication and biometric event telemetry" checked={config.logAuthenticationEvents} onChange={(v) => updateConfig('logAuthenticationEvents', v)} />
            <Toggle label="Log all administrative and institutional user lifecycle actions" checked={config.logAllUserActions} onChange={(v) => updateConfig('logAllUserActions', v)} />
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

export default function SuperAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
          <div className="flex flex-col items-center gap-4 text-slate-900 dark:text-slate-100">
            <Loader2 className="h-10 w-10 animate-spin text-primary opacity-30" />
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">
              Loading Super Admin Control Plane...
            </p>
          </div>
        </div>
      }
    >
      <SuperAdminPageContent />
    </Suspense>
  );
}
