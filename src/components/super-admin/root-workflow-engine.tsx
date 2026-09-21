'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  Sliders,
  Banknote,
  Receipt,
  ShoppingCart,
  Users,
  ShieldAlert,
  Power,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Calendar,
  Sparkles,
  RefreshCw
} from 'lucide-react';

export interface RootWorkflowRules {
  treasury: {
    maxLocalAdvanceLimit: number;
    requireSecretariatAboveLimit: boolean;
    blockNewAdvanceIfUnsettled: boolean;
    requireDualVoucherSignOff: boolean;
    enableAutoBRSMatching: boolean;
  };
  payroll: {
    salaryAutoLockDay: number;
    allowRetroArrearsWindowDays: number;
    mandatoryBiometricVerification: boolean;
    autoHaltSalaryOnNegativeDays: boolean;
    requireAdminCommitApproval: boolean;
  };
  procurement: {
    threeQuoteThreshold: number;
    committeeQuorumThreshold: number;
    strictGRNBeforeBillPayment: boolean;
    allowUrgentDirectBooking: boolean;
    maxSingleBillWithoutPO: number;
  };
  hr: {
    maxConsecutiveCasualLeaves: number;
    requireMedicalCertificateDays: number;
    allowSelfServiceProfileUpdates: boolean;
    mandatoryDocumentVerificationForPromotions: boolean;
  };
  systemKillSwitches: {
    offlineModeEnabled: boolean;
    gmailSyncEnabled: boolean;
    biometricIngestEnabled: boolean;
    advanceDisbursementHalted: boolean;
    salaryGenerationHalted: boolean;
    procurementCommitteesHalted: boolean;
  };
}

export const defaultRootWorkflowRules: RootWorkflowRules = {
  treasury: {
    maxLocalAdvanceLimit: 25000,
    requireSecretariatAboveLimit: true,
    blockNewAdvanceIfUnsettled: true,
    requireDualVoucherSignOff: true,
    enableAutoBRSMatching: true,
  },
  payroll: {
    salaryAutoLockDay: 7,
    allowRetroArrearsWindowDays: 90,
    mandatoryBiometricVerification: false,
    autoHaltSalaryOnNegativeDays: true,
    requireAdminCommitApproval: true,
  },
  procurement: {
    threeQuoteThreshold: 10000,
    committeeQuorumThreshold: 50000,
    strictGRNBeforeBillPayment: true,
    allowUrgentDirectBooking: true,
    maxSingleBillWithoutPO: 5000,
  },
  hr: {
    maxConsecutiveCasualLeaves: 3,
    requireMedicalCertificateDays: 2,
    allowSelfServiceProfileUpdates: true,
    mandatoryDocumentVerificationForPromotions: true,
  },
  systemKillSwitches: {
    offlineModeEnabled: true,
    gmailSyncEnabled: true,
    biometricIngestEnabled: true,
    advanceDisbursementHalted: false,
    salaryGenerationHalted: false,
    procurementCommitteesHalted: false,
  },
};

export function RootWorkflowEngine() {
  const db = useFirestore();
  const { toast } = useToast();
  const { currentUserProfile, executeSecureAction } = useData();
  const [rules, setRules] = React.useState<RootWorkflowRules>(defaultRootWorkflowRules);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [lastUpdated, setLastUpdated] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!db) return;
    setIsLoading(true);
    getDoc(doc(db, 'system_settings', 'workflow_rules'))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setRules({
            treasury: { ...defaultRootWorkflowRules.treasury, ...(data.treasury || {}) },
            payroll: { ...defaultRootWorkflowRules.payroll, ...(data.payroll || {}) },
            procurement: { ...defaultRootWorkflowRules.procurement, ...(data.procurement || {}) },
            hr: { ...defaultRootWorkflowRules.hr, ...(data.hr || {}) },
            systemKillSwitches: { ...defaultRootWorkflowRules.systemKillSwitches, ...(data.systemKillSwitches || {}) },
          });
          if (data.updatedAt) setLastUpdated(data.updatedAt);
        }
      })
      .catch((err) => console.warn('Could not load root workflow rules:', err))
      .finally(() => setIsLoading(false));
  }, [db]);

  const handleSave = async () => {
    if (!db) return;
    await executeSecureAction(
      'superAdminPolicyChange',
      {
        title: 'Authorize Root Workflow Engine Updates',
        description: 'Applying systemic business rule modifications across all SGPC ERP institutional branches.',
      },
      async () => {
        setIsSaving(true);
        try {
          const now = new Date().toISOString();
          await setDoc(doc(db, 'system_settings', 'workflow_rules'), {
            ...rules,
            updatedAt: now,
            updatedBy: currentUserProfile?.email || 'Super Administrator',
          }, { merge: true });

          // Also record in audit log
          try {
            await setDoc(doc(db, 'system_logs', `audit_${Date.now()}`), {
              action: 'ROOT_WORKFLOW_RULES_UPDATED',
              category: 'ROOT_CONFIG',
              actor: currentUserProfile?.email || 'Super Admin',
              timestamp: now,
              details: 'Updated global treasury, payroll, procurement, and emergency kill switches.',
            });
          } catch (_) {}

          setLastUpdated(now);
          toast({
            title: 'Root Workflow Rules Enforced 🟢',
            description: 'All institutional branch operations will now immediately observe these root guidelines.',
          });
        } catch (err: any) {
          toast({
            variant: 'destructive',
            title: 'Save Failed',
            description: err?.message || 'Could not update root workflow engine.',
          });
        } finally {
          setIsSaving(false);
        }
      }
    );
  };

  const updateTreasury = (field: keyof RootWorkflowRules['treasury'], value: any) => {
    setRules((prev) => ({ ...prev, treasury: { ...prev.treasury, [field]: value } }));
  };

  const updatePayroll = (field: keyof RootWorkflowRules['payroll'], value: any) => {
    setRules((prev) => ({ ...prev, payroll: { ...prev.payroll, [field]: value } }));
  };

  const updateProcurement = (field: keyof RootWorkflowRules['procurement'], value: any) => {
    setRules((prev) => ({ ...prev, procurement: { ...prev.procurement, [field]: value } }));
  };

  const updateHR = (field: keyof RootWorkflowRules['hr'], value: any) => {
    setRules((prev) => ({ ...prev, hr: { ...prev.hr, [field]: value } }));
  };

  const updateKillSwitch = (field: keyof RootWorkflowRules['systemKillSwitches'], value: boolean) => {
    setRules((prev) => ({ ...prev, systemKillSwitches: { ...prev.systemKillSwitches, [field]: value } }));
  };

  const handleResetToDefaults = () => {
    setRules(defaultRootWorkflowRules);
    toast({
      title: 'Reset to SGPC Standard Defaults',
      description: 'Click "Deploy Rules to Institution" to commit defaults to cloud.',
    });
  };

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <RefreshCw className="h-8 w-8 animate-spin text-primary opacity-30" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-3xl border-2 border-primary/20 bg-gradient-to-r from-primary/10 via-slate-900/5 to-primary/5 p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sliders className="h-5 w-5 text-primary" />
            <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
              Root Workflow & Business Rules Engine
            </h2>
            <Badge className="bg-primary/20 text-primary border-primary/30 text-[10px] font-black">
              Zero-Code Governance
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Configure dynamic thresholds, mandatory checks, and operational limits enforced across all branches in real time.
          </p>
          {lastUpdated && (
            <p className="text-[10px] text-muted-foreground/80 font-mono">
              Last synced to institution: {new Date(lastUpdated).toLocaleString()}
            </p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={handleResetToDefaults}
            className="rounded-xl border font-bold text-xs h-10 gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Defaults
          </Button>
          <Button
            onClick={handleSave}
            disabled={isSaving}
            className="rounded-xl font-black text-xs h-10 px-5 gap-2 bg-primary text-white shadow-lg hover:shadow-primary/25"
          >
            {isSaving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Deploy Rules to Institution
          </Button>
        </div>
      </div>

      {/* EMERGENCY SYSTEM KILL SWITCHES */}
      <Card className="rounded-3xl border-rose-500/20 bg-rose-500/5 shadow-sm overflow-hidden">
        <CardHeader className="p-5 pb-3 border-b border-rose-500/10">
          <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <Power className="h-5 w-5" />
            <CardTitle className="text-base font-black uppercase tracking-wider">
              Emergency Module Kill Switches
            </CardTitle>
          </div>
          <CardDescription className="text-xs">
            Instantly freeze or reactivate mission-critical branches and subsystems across the entire organization.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-slate-900 border shadow-xs">
            <div className="space-y-0.5 pr-2">
              <Label className="text-xs font-black">Halt Advance Disbursements</Label>
              <p className="text-[10px] text-muted-foreground">Freezes new advance payouts instantly</p>
            </div>
            <Switch
              checked={rules.systemKillSwitches.advanceDisbursementHalted}
              onCheckedChange={(v) => updateKillSwitch('advanceDisbursementHalted', v)}
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-slate-900 border shadow-xs">
            <div className="space-y-0.5 pr-2">
              <Label className="text-xs font-black">Halt Salary Computation</Label>
              <p className="text-[10px] text-muted-foreground">Locks payroll generation across branches</p>
            </div>
            <Switch
              checked={rules.systemKillSwitches.salaryGenerationHalted}
              onCheckedChange={(v) => updateKillSwitch('salaryGenerationHalted', v)}
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-slate-900 border shadow-xs">
            <div className="space-y-0.5 pr-2">
              <Label className="text-xs font-black">Halt Procurement Quorums</Label>
              <p className="text-[10px] text-muted-foreground">Suspends PO committee approvals</p>
            </div>
            <Switch
              checked={rules.systemKillSwitches.procurementCommitteesHalted}
              onCheckedChange={(v) => updateKillSwitch('procurementCommitteesHalted', v)}
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-slate-900 border shadow-xs">
            <div className="space-y-0.5 pr-2">
              <Label className="text-xs font-black">Offline Local Mode</Label>
              <p className="text-[10px] text-muted-foreground">Allow device-level fallback when offline</p>
            </div>
            <Switch
              checked={rules.systemKillSwitches.offlineModeEnabled}
              onCheckedChange={(v) => updateKillSwitch('offlineModeEnabled', v)}
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-slate-900 border shadow-xs">
            <div className="space-y-0.5 pr-2">
              <Label className="text-xs font-black">Gmail Ingestion Sync</Label>
              <p className="text-[10px] text-muted-foreground">Background correspondence listener</p>
            </div>
            <Switch
              checked={rules.systemKillSwitches.gmailSyncEnabled}
              onCheckedChange={(v) => updateKillSwitch('gmailSyncEnabled', v)}
            />
          </div>

          <div className="flex items-center justify-between p-3 rounded-2xl bg-white dark:bg-slate-900 border shadow-xs">
            <div className="space-y-0.5 pr-2">
              <Label className="text-xs font-black">Biometric Ingest Pipe</Label>
              <p className="text-[10px] text-muted-foreground">Hardware clock sync listeners</p>
            </div>
            <Switch
              checked={rules.systemKillSwitches.biometricIngestEnabled}
              onCheckedChange={(v) => updateKillSwitch('biometricIngestEnabled', v)}
            />
          </div>
        </CardContent>
      </Card>

      {/* 4 CORE GOVERNANCE PILLARS */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* PILLAR 1: TREASURY & ADVANCES */}
        <Card className="rounded-3xl border shadow-sm">
          <CardHeader className="p-5 pb-3 border-b flex flex-row items-center gap-3 space-y-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Banknote className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-sm font-black">Treasury & Advance Thresholds</CardTitle>
              <CardDescription className="text-xs">Limits on staff requisitions and disbursement rules</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-black">Branch Local Advance Cap (₹)</Label>
              <Input
                type="number"
                value={rules.treasury.maxLocalAdvanceLimit}
                onChange={(e) => updateTreasury('maxLocalAdvanceLimit', Number(e.target.value))}
                className="h-10 rounded-xl font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                Requisitions above this amount require Central Secretariat counter-signature.
              </p>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
              <div className="pr-3">
                <p className="text-xs font-bold">Freeze Unsettled Advances</p>
                <p className="text-[10px] text-muted-foreground">Block new requests if previous balance is unadjusted</p>
              </div>
              <Switch
                checked={rules.treasury.blockNewAdvanceIfUnsettled}
                onCheckedChange={(v) => updateTreasury('blockNewAdvanceIfUnsettled', v)}
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
              <div className="pr-3">
                <p className="text-xs font-bold">Mandatory Dual Voucher Sign-Off</p>
                <p className="text-[10px] text-muted-foreground">Requires Accountant + Incharge verification</p>
              </div>
              <Switch
                checked={rules.treasury.requireDualVoucherSignOff}
                onCheckedChange={(v) => updateTreasury('requireDualVoucherSignOff', v)}
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
              <div className="pr-3">
                <p className="text-xs font-bold">Automated BRS Match Engine</p>
                <p className="text-[10px] text-muted-foreground">Auto-reconcile matching cheque numbers & amounts</p>
              </div>
              <Switch
                checked={rules.treasury.enableAutoBRSMatching}
                onCheckedChange={(v) => updateTreasury('enableAutoBRSMatching', v)}
              />
            </div>
          </CardContent>
        </Card>

        {/* PILLAR 2: PAYROLL & SALARY */}
        <Card className="rounded-3xl border shadow-sm">
          <CardHeader className="p-5 pb-3 border-b flex flex-row items-center gap-3 space-y-0">
            <div className="h-9 w-9 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-sm font-black">Payroll & Salary Engine</CardTitle>
              <CardDescription className="text-xs">Schedule locks, arrears windows and computation policies</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-black">Monthly Payroll Auto-Lock Day</Label>
              <Input
                type="number"
                min="1"
                max="31"
                value={rules.payroll.salaryAutoLockDay}
                onChange={(e) => updatePayroll('salaryAutoLockDay', Number(e.target.value))}
                className="h-10 rounded-xl font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                Day of the month after which previous month drafts cannot be modified without Super Admin unlock.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black">Arrears Retroactive Window (Days)</Label>
              <Input
                type="number"
                value={rules.payroll.allowRetroArrearsWindowDays}
                onChange={(e) => updatePayroll('allowRetroArrearsWindowDays', Number(e.target.value))}
                className="h-10 rounded-xl font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                Maximum past duration allowed for automated retroactive pay difference calculation.
              </p>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
              <div className="pr-3">
                <p className="text-xs font-bold">Auto-Halt on Negative Working Days</p>
                <p className="text-[10px] text-muted-foreground">Prevent payroll generation if attendance formula yields &lt; 0</p>
              </div>
              <Switch
                checked={rules.payroll.autoHaltSalaryOnNegativeDays}
                onCheckedChange={(v) => updatePayroll('autoHaltSalaryOnNegativeDays', v)}
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
              <div className="pr-3">
                <p className="text-xs font-bold">Require Admin Commit Review</p>
                <p className="text-[10px] text-muted-foreground">Secretariat must commit batch before bank disbursement</p>
              </div>
              <Switch
                checked={rules.payroll.requireAdminCommitApproval}
                onCheckedChange={(v) => updatePayroll('requireAdminCommitApproval', v)}
              />
            </div>
          </CardContent>
        </Card>

        {/* PILLAR 3: PROCUREMENT & PURCHASE */}
        <Card className="rounded-3xl border shadow-sm">
          <CardHeader className="p-5 pb-3 border-b flex flex-row items-center gap-3 space-y-0">
            <div className="h-9 w-9 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
              <ShoppingCart className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-sm font-black">Procurement & Order Thresholds</CardTitle>
              <CardDescription className="text-xs">Quotation tiers and goods arrival verification rules</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-black">Mandatory 3-Quote Threshold (₹)</Label>
              <Input
                type="number"
                value={rules.procurement.threeQuoteThreshold}
                onChange={(e) => updateProcurement('threeQuoteThreshold', Number(e.target.value))}
                className="h-10 rounded-xl font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                Purchase orders above this amount require competitive quotes before authorization.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black">Purchase Committee Quorum Limit (₹)</Label>
              <Input
                type="number"
                value={rules.procurement.committeeQuorumThreshold}
                onChange={(e) => updateProcurement('committeeQuorumThreshold', Number(e.target.value))}
                className="h-10 rounded-xl font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                Major capital expenditures above this amount require formal Committee Member sign-off.
              </p>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
              <div className="pr-3">
                <p className="text-xs font-bold">Strict GRN Before Bill Payment</p>
                <p className="text-[10px] text-muted-foreground">Goods Receipt Note required before disbursement</p>
              </div>
              <Switch
                checked={rules.procurement.strictGRNBeforeBillPayment}
                onCheckedChange={(v) => updateProcurement('strictGRNBeforeBillPayment', v)}
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
              <div className="pr-3">
                <p className="text-xs font-bold">Allow Urgent Direct Booking</p>
                <p className="text-[10px] text-muted-foreground">Allow branch expense memos for petty supplies without PO</p>
              </div>
              <Switch
                checked={rules.procurement.allowUrgentDirectBooking}
                onCheckedChange={(v) => updateProcurement('allowUrgentDirectBooking', v)}
              />
            </div>
          </CardContent>
        </Card>

        {/* PILLAR 4: HR & LEAVES */}
        <Card className="rounded-3xl border shadow-sm">
          <CardHeader className="p-5 pb-3 border-b flex flex-row items-center gap-3 space-y-0">
            <div className="h-9 w-9 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-sm font-black">Human Resources & Leaves</CardTitle>
              <CardDescription className="text-xs">Leave duration escalations and credential audit rules</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-black">Max Consecutive Casual Leaves (Days)</Label>
              <Input
                type="number"
                value={rules.hr.maxConsecutiveCasualLeaves}
                onChange={(e) => updateHR('maxConsecutiveCasualLeaves', Number(e.target.value))}
                className="h-10 rounded-xl font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                Leaves exceeding this duration are escalated directly to Branch Head.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-black">Medical Certificate Requirement (Days)</Label>
              <Input
                type="number"
                value={rules.hr.requireMedicalCertificateDays}
                onChange={(e) => updateHR('requireMedicalCertificateDays', Number(e.target.value))}
                className="h-10 rounded-xl font-bold"
              />
              <p className="text-[10px] text-muted-foreground">
                Sick leave beyond these days requires registered practitioner certificate upload.
              </p>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
              <div className="pr-3">
                <p className="text-xs font-bold">Self-Service Profile Edit Memos</p>
                <p className="text-[10px] text-muted-foreground">Allow employees to propose bank and address updates</p>
              </div>
              <Switch
                checked={rules.hr.allowSelfServiceProfileUpdates}
                onCheckedChange={(v) => updateHR('allowSelfServiceProfileUpdates', v)}
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl border bg-muted/20">
              <div className="pr-3">
                <p className="text-xs font-bold">Mandatory Dossier Audit for Increments</p>
                <p className="text-[10px] text-muted-foreground">Verified academic & joining credentials required</p>
              </div>
              <Switch
                checked={rules.hr.mandatoryDocumentVerificationForPromotions}
                onCheckedChange={(v) => updateHR('mandatoryDocumentVerificationForPromotions', v)}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
