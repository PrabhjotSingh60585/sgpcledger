'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { evaluateWorkflowRuleDryRun, type WorkflowRuleId } from '@/lib/workflows/policy-evaluator';
import {
  Activity,
  AlertTriangle,
  Bot,
  Briefcase,
  CheckCircle2,
  Cpu,
  Database,
  FileSpreadsheet,
  HardDriveDownload,
  Inbox,
  Layers,
  Lock,
  Printer,
  RefreshCw,
  Scan,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useData } from '@/context/data-context';
import { resolvePortalIdSafe } from '@/lib/portal-registry';
import {
  INTELLIGENT_WORKSPACE_PROFILES,
  SGPC_OFFICE_SUITE_APPS,
  type IntelligentWorkspaceProfile,
} from '@/lib/desktop-workspaces-5';
import {
  buildInstitutionalTaskInbox,
  runContinuousAuditIntelligence,
} from '@/lib/desktop-audit-intelligence-5';
import {
  listEncryptedLocalSnapshots,
  listEncryptedOfflineDrafts,
  purgeOfflineVault,
  saveEncryptedLocalSnapshot,
} from '@/lib/offline/desktop-local-db-5';
import { loadDesktopPreferences, saveDesktopPreferences } from '@/lib/desktop-preferences';
import { useToast } from '@/hooks/use-toast';

export function DesktopOs5Hub() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const data = useData() as any;

  const branchId = data.currentBranchId || data.currentUserProfile?.branchId || 'main_branch';
  const uid = data.currentUser?.uid || 'default';
  const portalId = resolvePortalIdSafe(data.currentUserProfile?.role || data.currentUserRole, data.currentUser?.email);

  const [tab, setTab] = React.useState<string>(() => searchParams?.get('tab') || 'copilot');
  React.useEffect(() => {
    const req = searchParams?.get('tab');
    if (req) setTab(req);
  }, [searchParams]);

  // Live Continuous Audit Intelligence & Task Inbox
  const auditSummary = React.useMemo(
    () =>
      runContinuousAuditIntelligence({
        accounts: data.accounts,
        expenses: data.expenses,
        purchases: data.purchases,
        vouchers: data.vouchers || data.journalVouchers,
        bankTransactions: data.bankTransactions,
        advances: data.advances,
        studentReceipts: data.studentReceipts,
      }),
    [data.accounts, data.expenses, data.purchases, data.vouchers, data.journalVouchers, data.bankTransactions, data.advances, data.studentReceipts]
  );

  // Local Encrypted Vault & Electron Backups
  const [vaultRecords, setVaultRecords] = React.useState<any[]>([]);
  const [vaultDrafts, setVaultDrafts] = React.useState<any[]>([]);
  const [electronBackups, setElectronBackups] = React.useState<any[]>([]);
  const [devices, setDevices] = React.useState<{ printers: any[]; scanners: any[]; tallyStatus: string; biometricQueue: any }>({
    printers: [],
    scanners: [],
    tallyStatus: 'Not tested',
    biometricQueue: null,
  });
  const [diagnostics, setDiagnostics] = React.useState<any>(null);

  const refreshLocalState = React.useCallback(async () => {
    try {
      const [snaps, drafts] = await Promise.all([
        listEncryptedLocalSnapshots(branchId, uid),
        listEncryptedOfflineDrafts(branchId, uid),
      ]);
      setVaultRecords(snaps);
      setVaultDrafts(drafts);
    } catch {}
    const api = (window as any).electronAPI;
    if (api?.listLocalBackups) {
      try {
        const res = await api.listLocalBackups();
        setElectronBackups(Array.isArray(res?.backups) ? res.backups : Array.isArray(res) ? res : []);
      } catch {}
    }
    if (api?.getPrinters) {
      try {
        const p = await api.getPrinters();
        const s = api.getScanners ? await api.getScanners() : [];
        const bq = api.getBiometricQueueStatus ? await api.getBiometricQueueStatus() : null;
        setDevices((prev) => ({
          ...prev,
          printers: Array.isArray(p) ? p : p?.printers || [],
          scanners: Array.isArray(s) ? s : s?.scanners || [],
          biometricQueue: bq,
        }));
      } catch {}
    }
    if (api?.runDiagnostics) {
      try {
        setDiagnostics(await api.runDiagnostics());
      } catch {}
    }
  }, [branchId]);

  React.useEffect(() => {
    void refreshLocalState();
  }, [refreshLocalState]);

  const tasks = React.useMemo(
    () =>
      buildInstitutionalTaskInbox({
        auditSummary,
        pendingLeavesCount: (data.leaves || []).filter((l: any) => l.status === 'Pending' || l.status === 'pending').length,
        pendingSalariesCount: (data.salaries || []).filter((s: any) => s.status !== 'Paid' && s.status !== 'paid').length,
        pendingPurchasesCount: (data.purchases || []).filter((p: any) => p.status === 'Pending' || p.status === 'submitted').length,
        pendingPapersCount: 0,
        localBackupCount: electronBackups.length + vaultRecords.length,
      }),
    [auditSummary, data.leaves, data.salaries, data.purchases, electronBackups.length, vaultRecords.length]
  );

  // SGPC Copilot state
  const [copilotInput, setCopilotInput] = React.useState('');
  const [copilotBusy, setCopilotBusy] = React.useState(false);
  const [copilotHistory, setCopilotHistory] = React.useState<
    Array<{
      role: 'user' | 'assistant';
      text: string;
      links?: Array<{ label: string; route: string }>;
      provider?: string;
      model?: string;
      fallbackReason?: string;
    }>
  >([
    {
      role: 'assistant',
      text: 'Hello! I am SGPC Copilot. Ask about salary vouchers, bank reconciliation, examination paper moderation, backups, or report exports. All guidance respects your portal permissions.',
    },
  ]);

  const askCopilot = async (customPrompt?: string) => {
    const q = (customPrompt ?? copilotInput).trim();
    if (!q) return;
    setCopilotHistory((prev) => [...prev, { role: 'user', text: q }]);
    if (!customPrompt) setCopilotInput('');
    setCopilotBusy(true);
    try {
      const token = data.currentUser ? await data.currentUser.getIdToken() : '';
      const res = await fetch('/api/desktop-copilot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          query: q,
          context: {
            branchId,
            criticalCount: auditSummary.criticalCount,
            reviewCount: auditSummary.reviewCount,
            evidencePct: auditSummary.evidenceCompletenessPct,
            bankPct: auditSummary.bankReconciliationPct,
            mappingPct: auditSummary.mappingCompletenessPct,
            totalTasks: tasks.length,
            pendingSalaries: (data.salaries || []).filter((s: any) => s.status !== 'Paid' && s.status !== 'paid' && s.status !== 'approved').length,
          },
        }),
      });
      const json = await res.json();
      setCopilotHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: json.answer || json.error || 'No response available.',
          links: json.links || [],
          provider: json.provider,
          model: json.model,
          fallbackReason: json.fallbackReason,
        },
      ]);
    } catch (err: any) {
      setCopilotHistory((prev) => [
        ...prev,
        { role: 'assistant', text: err?.message || 'Copilot unreachable right now.' },
      ]);
    } finally {
      setCopilotBusy(false);
    }
  };

  // Intelligent Workspace activation
  const activateWorkspaceProfile = (profile: IntelligentWorkspaceProfile) => {
    const prefs = loadDesktopPreferences(uid);
    saveDesktopPreferences(
      {
        ...prefs,
        savedTabs: profile.tabs.map((t) => ({ path: t.path, label: t.label, pinned: true })),
        splitScreenPath: profile.defaultSplitRoute,
      },
      uid
    );
    toast({
      title: `${profile.name} Activated`,
      description: `Loaded ${profile.tabs.length} pinned tabs & split workspace.`,
    });
    router.push(profile.defaultPrimaryRoute);
  };

  // Encrypted Vault Snapshot save
  const handleSyncVault = async () => {
    await saveEncryptedLocalSnapshot(
      branchId,
      'institutional_core',
      {
        studentsCount: (data.students || []).length,
        staffCount: (data.employees || data.staff || []).length,
        accounts: (data.accounts || []).slice(0, 500),
        vouchers: (data.vouchers || []).slice(0, 500),
      },
      (data.accounts || []).length + (data.vouchers || []).length,
      uid
    );
    const api = (window as any).electronAPI;
    if (api?.createEncryptedBackup) {
      await api.createEncryptedBackup({
        branchId,
        createdAt: new Date().toISOString(),
        summary: {
          students: (data.students || []).length,
          accounts: (data.accounts || []).length,
          vouchers: (data.vouchers || []).length,
        },
      });
    }
    await refreshLocalState();
    toast({
      title: 'Encrypted Vault & Recovery Checkpoint Created',
      description: `Saved AES-GCM snapshot for ${branchId} (72h offline expiry enforced).`,
    });
  };

  // Device test handlers
  const handleTestTally = async () => {
    const api = (window as any).electronAPI;
    if (!api?.tallyPing) {
      setDevices((d) => ({ ...d, tallyStatus: 'Web Mode — Launch Desktop App for localhost:9000' }));
      return;
    }
    try {
      const res = await api.tallyPing();
      setDevices((d) => ({
        ...d,
        tallyStatus: res?.connected ? `Connected (${res.companyName || 'Port 9000'})` : 'Standby / Offline',
      }));
    } catch {
      setDevices((d) => ({ ...d, tallyStatus: 'Ping failed' }));
    }
  };

  const [workflowSimLog, setWorkflowSimLog] = React.useState<string>('');

  return (
    <div className="mx-auto max-w-[1620px] space-y-5 p-3 sm:p-5">
      {/* Desktop 6.0 Executive Workspace */}
      <div className="rounded-3xl border border-[#D4A843]/30 bg-gradient-to-br from-[#071426] via-[#102D50] to-[#1A3F6E] p-5 text-white shadow-xl">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <Badge className="bg-[#D4A843] text-[#0A1D37] font-black text-[10px] uppercase tracking-widest">
              SGPC Ledger Desktop 6.0 — Professional Desktop Edition
            </Badge>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
              Institutional OS &amp; Command Environment
            </h1>
            <p className="text-xs text-slate-200 max-w-3xl">
              Professional Workspaces · SGPC Copilot · Encrypted Local-First Vault · Continuous Audit Intelligence · Workflow Studio · Office Suite · Device &amp; Disaster Recovery Centre.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() => void handleSyncVault()}
              className="rounded-xl bg-[#D4A843] font-bold text-[#0A1D37] hover:bg-[#e5b952]"
            >
              <HardDriveDownload className="mr-1.5 h-4 w-4" /> Create Recovery Checkpoint
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void refreshLocalState()}
              className="rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20"
            >
              <RefreshCw className="mr-1.5 h-4 w-4" /> Refresh Health
            </Button>
          </div>
        </div>
      </div>

      {/* Live Health & Audit KPI Strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Continuous Audit Verified</p>
            <p className="text-2xl font-black text-emerald-700">{auditSummary.verifiedCount}</p>
            <p className="text-[11px] text-muted-foreground">
              {auditSummary.reviewCount} review · {auditSummary.criticalCount} critical
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Evidence Completeness</p>
            <p className="text-2xl font-black">{auditSummary.evidenceCompletenessPct}%</p>
            <p className="text-[11px] text-muted-foreground">
              Approval compliance: {auditSummary.approvalCompliancePct}%
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Institutional Task Inbox</p>
            <p className="text-2xl font-black">{tasks.length}</p>
            <p className="text-[11px] text-muted-foreground">Pending action items</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Encrypted Vault &amp; Backups</p>
            <p className="text-2xl font-black">{vaultRecords.length + electronBackups.length}</p>
            <p className="text-[11px] text-muted-foreground">Branch: {branchId}</p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-2xl border bg-muted/50 p-1.5">
          <TabsTrigger value="copilot" className="text-xs font-semibold">SGPC Copilot</TabsTrigger>
          <TabsTrigger value="workspaces" className="text-xs font-semibold">Workspace Manager</TabsTrigger>
          <TabsTrigger value="tasks" className="text-xs font-semibold">Task Inbox ({tasks.length})</TabsTrigger>
          <TabsTrigger value="audit" className="text-xs font-semibold">Continuous Audit</TabsTrigger>
          <TabsTrigger value="workflows" className="text-xs font-semibold">Workflow Studio</TabsTrigger>
          <TabsTrigger value="office" className="text-xs font-semibold">Office Suite</TabsTrigger>
          <TabsTrigger value="devices" className="text-xs font-semibold">Device Centre</TabsTrigger>
          <TabsTrigger value="backup" className="text-xs font-semibold">Backup &amp; Health</TabsTrigger>
        </TabsList>

        {/* 1. SGPC COPILOT */}
        <TabsContent value="copilot">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Bot className="h-5 w-5 text-[#102D50]" /> SGPC Copilot — Permission-Aware Assistant
              </CardTitle>
              <CardDescription>
                Advisory only: explains discrepancies and cites records, never approves salaries or posts unverified journals.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Why is salary payment voucher blocked?',
                  'Show Tally & bank reconciliation status',
                  'Check duplicate bills & audit exceptions',
                  'How does Examination Centre 5.0 moderation work?',
                ].map((prompt) => (
                  <Button key={prompt} size="sm" variant="outline" className="text-xs h-7" onClick={() => void askCopilot(prompt)}>
                    <Sparkles className="mr-1 h-3 w-3 text-[#D4A843]" /> {prompt}
                  </Button>
                ))}
              </div>
              <div className="max-h-72 space-y-2.5 overflow-y-auto rounded-xl border bg-muted/20 p-3 text-xs">
                {copilotHistory.map((m, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl p-3 ${
                      m.role === 'user' ? 'ml-8 bg-[#102D50] text-white' : 'mr-8 border bg-background'
                    }`}
                  >
                    <p className="whitespace-pre-line">{m.text}</p>
                    {m.links && m.links.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.links.map((l) => (
                          <Button key={l.route} size="sm" variant="secondary" className="h-6 text-[11px]" onClick={() => router.push(l.route)}>
                            {l.label}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Ask SGPC Copilot about accounts, reconciliation, approvals, exams, or backups…"
                  value={copilotInput}
                  onChange={(e) => setCopilotInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void askCopilot()}
                />
                <Button disabled={copilotBusy || !copilotInput.trim()} onClick={() => void askCopilot()}>
                  <Send className="mr-1.5 h-4 w-4" /> Ask
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. INTELLIGENT WORKSPACE MANAGER */}
        <TabsContent value="workspaces">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {INTELLIGENT_WORKSPACE_PROFILES.filter(
              (p) => !p.allowedPortals || p.allowedPortals.includes(portalId as any) || portalId === 'unknown'
            ).map((profile) => (
              <Card key={profile.id} className="rounded-2xl flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Badge variant="outline">{profile.roleTitle}</Badge>
                    <span className="text-[11px] text-muted-foreground">{profile.tabs.length} tabs</span>
                  </div>
                  <CardTitle className="text-base">{profile.name}</CardTitle>
                  <CardDescription className="text-xs">{profile.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap gap-1">
                    {profile.tabs.map((t) => (
                      <Badge key={t.path} variant="secondary" className="text-[10px]">
                        {t.label}
                      </Badge>
                    ))}
                  </div>
                  <Button className="w-full" size="sm" onClick={() => activateWorkspaceProfile(profile)}>
                    <Briefcase className="mr-1.5 h-3.5 w-3.5" /> Launch Workspace
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 3. INSTITUTIONAL TASK INBOX */}
        <TabsContent value="tasks">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Inbox className="h-4 w-4 text-primary" /> Institutional Task &amp; Notification Centre
              </CardTitle>
              <CardDescription>Live pending approvals, financial exceptions, academic deadlines &amp; system checkpoints.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {tasks.map((task) => (
                <div key={task.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant={task.priority === 'High' ? 'destructive' : 'secondary'}>{task.priority}</Badge>
                      <Badge variant="outline">{task.category}</Badge>
                      <span className="font-bold text-sm">{task.title}</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">{task.detail}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>{task.count} item(s)</Badge>
                    <Button size="sm" variant="outline" onClick={() => router.push(task.route)}>
                      Open
                    </Button>
                  </div>
                </div>
              ))}
              {!tasks.length && (
                <p className="py-8 text-center text-xs text-muted-foreground">All caught up! No pending action items detected.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. CONTINUOUS AUDIT INTELLIGENCE */}
        <TabsContent value="audit">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-primary" /> Continuous Audit Control Dashboard
              </CardTitle>
              <CardDescription>
                Real-time reviewable findings across expenses, sanctions, account mappings &amp; bank reconciliation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-xl border p-3">Evidence: <b>{auditSummary.evidenceCompletenessPct}%</b></div>
                <div className="rounded-xl border p-3">Approvals: <b>{auditSummary.approvalCompliancePct}%</b></div>
                <div className="rounded-xl border p-3">Bank Recon: <b>{auditSummary.bankReconciliationPct}%</b></div>
                <div className="rounded-xl border p-3">Mappings: <b>{auditSummary.mappingCompletenessPct}%</b></div>
              </div>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {auditSummary.findings.map((f) => (
                  <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant={f.severity === 'Critical' ? 'destructive' : 'secondary'}>{f.severity}</Badge>
                        <span className="font-bold">{f.title}</span>
                      </div>
                      <p className="text-muted-foreground mt-0.5">{f.detail}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => router.push(f.sourceRoute)}>
                      Inspect Source
                    </Button>
                  </div>
                ))}
                {!auditSummary.findings.length && (
                  <p className="py-6 text-center text-xs text-muted-foreground">No active audit findings detected.</p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. WORKFLOW AUTOMATION STUDIO */}
        <TabsContent value="workflows">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Workflow className="h-4 w-4 text-primary" /> Workflow Automation Studio
              </CardTitle>
              <CardDescription>Configure &amp; simulate policy-guarded institutional workflows.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {[
                { id: 'bank_utr_to_journal' as WorkflowRuleId, name: 'Bank Payment Confirmation → Accounting Event', trigger: 'UTR Verified + Approval Sanctioned', action: 'Queue Authoritative Journal Event & Notify Accountant' },
                { id: 'fee_cash_deposit_threshold' as WorkflowRuleId, name: 'Fee Cash Collection ≥ ₹50,000 → Deposit Reminder', trigger: 'Counter Cash Threshold Reached', action: 'Notify Cashier & Create Bank Deposit Task' },
                { id: 'exam_paper_moderator_routing' as WorkflowRuleId, name: 'Exam Paper Submitted → Moderator Routing', trigger: 'Teacher Submits Paper Draft', action: 'Assign Examiner Moderator & Lock Draft Editing' },
              ].map((wf) => (
                <div key={wf.name} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
                  <div>
                    <p className="font-bold text-sm">{wf.name}</p>
                    <p className="text-muted-foreground">Trigger: {wf.trigger} → Action: {wf.action}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const today = new Date().toISOString().slice(0, 10);
                      const cashToday = (data.studentReceipts || [])
                        .filter((r: any) => String(r.date || r.createdAt || '').slice(0, 10) === today && String(r.paymentMode || r.mode || '').toLowerCase() === 'cash')
                        .reduce((s: number, r: any) => s + (Number(r.amountPaid ?? r.amount) || 0), 0);
                      const res = evaluateWorkflowRuleDryRun({
                        ruleId: wf.id,
                        userRole: data.currentUserRole || undefined,
                        cashReceiptsToday: cashToday,
                        unmatchedBankTxns: (data.bankStatementTransactions || []).filter((t: any) => !t.matched).length,
                        pendingApprovals: auditSummary.criticalCount,
                        draftExamPapers: 0,
                      });
                      setWorkflowSimLog(`[${new Date().toLocaleTimeString()}] ${res.summary}`);
                    }}
                  >
                    Simulate Rule
                  </Button>
                </div>
              ))}
              {workflowSimLog && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-emerald-900">
                  <CheckCircle2 className="mr-1.5 inline h-4 w-4" />
                  {workflowSimLog}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. SGPC OFFICE SUITE */}
        <TabsContent value="office">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {SGPC_OFFICE_SUITE_APPS.map((app) => (
              <Card key={app.id} className="rounded-2xl">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <FileSpreadsheet className="h-5 w-5 text-[#102D50]" />
                    <Badge variant="outline">{app.desktopFeature}</Badge>
                  </div>
                  <CardTitle className="text-base">{app.name}</CardTitle>
                  <CardDescription className="text-xs">{app.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button size="sm" className="w-full" onClick={() => router.push(app.route)}>
                    Open Application
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 7. DEVICE CONTROL CENTRE */}
        <TabsContent value="devices">
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Server className="h-4 w-4 text-primary" /> Tally Local Server &amp; Biometric Bridge
                </CardTitle>
                <CardDescription>Direct Electron hardware &amp; TallyPrime XML connectivity.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex items-center justify-between rounded-xl border p-3">
                  <span><b>TallyPrime Local (127.0.0.1:9000):</b> {devices.tallyStatus}</span>
                  <Button size="sm" variant="outline" onClick={() => void handleTestTally()}>Test Ping</Button>
                </div>
                <div className="flex items-center justify-between rounded-xl border p-3">
                  <span><b>Biometric Direct Queue:</b> {devices.biometricQueue ? `${devices.biometricQueue.pending || 0} queued` : 'Standby'}</span>
                  <Button size="sm" variant="outline" onClick={() => router.push('/dashboard/attendance')}>Open Attendance</Button>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Printer className="h-4 w-4 text-primary" /> Printers &amp; WIA Scanners
                </CardTitle>
                <CardDescription>Detected Windows printers &amp; TWAIN/WIA document scanners.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p><b>Printers detected:</b> {devices.printers.length}</p>
                <p><b>Scanners detected:</b> {devices.scanners.length}</p>
                <div className="flex flex-wrap gap-1.5">
                  {devices.printers.slice(0, 4).map((p: any, i: number) => (
                    <Badge key={i} variant="secondary">{p.displayName || p.name || `Printer ${i + 1}`}</Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 8. BACKUP, LOCAL VAULT & HEALTH */}
        <TabsContent value="backup">
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lock className="h-4 w-4 text-primary" /> Encrypted Local Vault &amp; Disaster Recovery
                </CardTitle>
                <CardDescription>
                  OS/WebCrypto non-extractable AES-GCM vault ({vaultRecords.length} snapshots · {vaultDrafts.length} encrypted drafts) &amp; Electron checkpoints ({electronBackups.length}).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => void handleSyncVault()}>
                    <Database className="mr-1.5 h-4 w-4" /> Create Encrypted Snapshot &amp; Backup
                  </Button>
                  <Button
                    variant="outline"
                    onClick={async () => {
                      await purgeOfflineVault({ branchId, userId: uid });
                      await refreshLocalState();
                      toast({ title: 'Local Vault Purged', description: 'Cleared encrypted snapshots, offline drafts, and scoped keys for this user/branch.' });
                    }}
                  >
                    Purge Session Vault
                  </Button>
                </div>
                <div className="space-y-1.5">
                  {vaultRecords.map((r) => (
                    <div key={r.key} className="rounded-lg border p-2.5 flex justify-between">
                      <span><b>{r.namespace}</b> ({r.recordCount} items)</span>
                      <span className="text-muted-foreground">{r.updatedAt?.slice(0, 19)}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Activity className="h-4 w-4 text-primary" /> System Health &amp; Integrity
                </CardTitle>
                <CardDescription>Sanitized diagnostics — no credentials or unmasked bank details exported.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="rounded-xl border p-3">
                  <b>Application Integrity:</b> SGPC Ledger Desktop 6.0 · Context Isolation Enabled
                </div>
                {diagnostics && (
                  <pre className="max-h-48 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] text-slate-100">
                    {JSON.stringify(diagnostics, null, 2)}
                  </pre>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
