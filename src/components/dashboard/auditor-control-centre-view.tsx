'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import { useFinancialYear, getSupportedFinancialYears } from '@/context/financial-year-context';
import { useFirestore } from '@/firebase';
import { collection, onSnapshot, addDoc, query, where, limit } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  FileSearch,
  Landmark,
  Wallet,
  ShieldAlert,
  Send,
  CheckCircle2,
  Search,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Key,
  Copy,
  Check,
  Sparkles,
  ShieldCheck,
  Lock,
  Unlock,
  GitCommitHorizontal,
  Gauge,
  Clock,
  Receipt,
  CalendarDays,
  SlidersHorizontal,
  Scale,
  FileSpreadsheet,
} from 'lucide-react';
import {
  ENHANCED_FEE_REPORT_DEFINITIONS,
  type EnhancedFeeReportId,
} from '@/lib/fee-receipt-reconciliation-engine';
import { FeeReconciliationReportsPanel } from '@/components/fees/fee-reconciliation-reports-panel';
import { cn } from '@/lib/utils';
import {
  saveBranchUnlockKey,
  generateSuggestedBranchKey,
  verifyBranchUnlockKey,
  setBranchDirectUnlockStatus,
  BranchUnlockKeyRecord,
} from '@/lib/branch-unlock-key';
import { resolvePortalId } from '@/lib/portal-registry';
import {
  computeConsolidatedAuditSnapshot,
  buildTransactionTraceChain,
  type InstitutionHealthScore,
  type TransactionTraceStep,
} from '@/lib/internal-audit-engine';
import type { AuditObjection, AuditRuleConfig } from '@/lib/types';
import { RaiseAuditObjectionButton } from '@/components/audit/audit-objection-dialog';
import { AuditObjectionsDesk } from '@/components/audit/audit-objections-desk';
import {
  AuditInspectionCalendarComplianceDesk,
  AuditRulesEngineDesk,
  TransactionTraceabilityDialog,
} from '@/components/audit/audit-governance-desks';

const INR = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

type AuditorCentreTab = 'overview' | 'institutions' | 'fee_reconciliation' | 'objections' | 'rules' | 'inspections' | 'keys';
const VALID_AUDITOR_TABS = new Set<AuditorCentreTab>(['overview', 'institutions', 'fee_reconciliation', 'objections', 'rules', 'inspections', 'keys']);

/**
 * Internal Audit & Financial Control Centre.
 * Preserves existing Forensic Inspector, Unlock Key Terminal, Data Health Monitor, and Approval Queue
 * while integrating Rule-Based Health Scoring, Objections Management, Inspection Desk, and 15-Rule Engine.
 */
export function AuditorControlCentreView() {
  return <AuditorControlCentrePage />;
}

export function AuditorControlCentrePage() {
  const { toast } = useToast();
  const db = useFirestore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { selectedFinancialYear, setSelectedFinancialYear } = useFinancialYear();
  const {
    currentUserRole,
    currentUserProfile,
    approvalRequests = [],
    salaries = [],
    advances = [],
    branches = [],
    allUsers = [],
    expenses = [],
    bills = [],
    purchaseOrders = [],
    students = [],
    studentReceipts = [],
    fiscalBudgets = [],
    bankDetails = [],
    bankStatementTransactions = [],
    isProfileLoading,
  } = useData();

  const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
  const isDeveloperReadOnly = portalId === 'developer';
  const canPerformAuditActions = portalId === 'auditor' || portalId === 'secretary_education';
  const isAdmin =
    canPerformAuditActions ||
    isDeveloperReadOnly ||
    portalId === 'head_office' ||
    String(currentUserRole || '').toLowerCase().includes('admin');

  const traceRequested = searchParams.get('focus') === 'trace';
  const [activeTab, setActiveTab] = React.useState<AuditorCentreTab>('overview');
  React.useEffect(() => {
    const reqTab = searchParams.get('tab') as AuditorCentreTab | null;
    setActiveTab(reqTab && VALID_AUDITOR_TABS.has(reqTab) ? reqTab : 'overview');
  }, [searchParams]);

  const handleTabChange = (next: string) => {
    if (!VALID_AUDITOR_TABS.has(next as AuditorCentreTab)) return;
    const t = next as AuditorCentreTab;
    setActiveTab(t);
    router.replace(t === 'overview' ? '/dashboard/auditor' : `/dashboard/auditor?tab=${t}`, { scroll: false });
  };

  // Filters
  const [selectedBranchFilter, setSelectedBranchFilter] = React.useState<string>('ALL');
  const [institutionTypeFilter, setInstitutionTypeFilter] = React.useState<'ALL' | 'School' | 'College'>('ALL');
  const [startDate, setStartDate] = React.useState<string>('');
  const [endDate, setEndDate] = React.useState<string>('');
  const [inaccuracySearch, setInaccuracySearch] = React.useState<string>('');
  const [showAll, setShowAll] = React.useState(false);

  // Server & Audit Listeners
  const [postingExceptions, setPostingExceptions] = React.useState<any[]>([]);
  const [serverJournals, setServerJournals] = React.useState<any[]>([]);
  const [auditObjections, setAuditObjections] = React.useState<AuditObjection[]>([]);
  const [ruleConfigs, setRuleConfigs] = React.useState<AuditRuleConfig[]>([]);
  const [cashCustodyRecords, setCashCustodyRecords] = React.useState<any[]>([]);
  const [branchUnlockKeys, setBranchUnlockKeys] = React.useState<Record<string, BranchUnlockKeyRecord>>({});

  // Inspecting Modals
  const [selectedHealthDetail, setSelectedHealthDetail] = React.useState<InstitutionHealthScore | null>(null);
  const [traceState, setTraceState] = React.useState<{ open: boolean; title: string; steps: TransactionTraceStep[] }>({
    open: false,
    title: '',
    steps: [],
  });

  // Notice Dispatch State
  const [noticeTarget, setNoticeTarget] = React.useState<any | null>(null);
  const [noticeSubject, setNoticeSubject] = React.useState<string>('');
  const [noticeRemarks, setNoticeRemarks] = React.useState<string>('');
  const [isDispatchingNotice, setIsDispatchingNotice] = React.useState<boolean>(false);
  const [auditorFeeReportId, setAuditorFeeReportId] = React.useState<EnhancedFeeReportId>('cash-online-reconciliation');
  const [consolidatedBranchFees, setConsolidatedBranchFees] = React.useState<Array<{
    branchId: string;
    branchName: string;
    uniqueReceipts: number;
    cancelledCount: number;
    cashCollected: number;
    onlineCollected: number;
    totalCollected: number;
    depositedTotal: number;
    cashInHandClosing: number;
    reconciliationVariance: number;
    exceptionCount: number;
  }>>([]);
  const [isLoadingFeeAudit, setIsLoadingFeeAudit] = React.useState<boolean>(false);

  // Branch Unlock Key Terminal State
  const [selectedKeyBranchId, setSelectedKeyBranchId] = React.useState<string>('');
  const [customKeyInput, setCustomKeyInput] = React.useState<string>('');
  const [showKeySecret, setShowKeySecret] = React.useState<boolean>(false);
  const [isSavingKey, setIsSavingKey] = React.useState<boolean>(false);
  const [copiedKey, setCopiedKey] = React.useState<boolean>(false);
  const [testKeyInput, setTestKeyInput] = React.useState<string>('');
  const [testResult, setTestResult] = React.useState<{ verified: boolean; text: string } | null>(null);
  const [keyFilterSearch, setKeyFilterSearch] = React.useState<string>('');

  const needsJournals = activeTab === 'overview' || activeTab === 'institutions' || activeTab === 'fee_reconciliation' || activeTab === 'objections';
  const needsCashCustody = activeTab === 'overview' || activeTab === 'fee_reconciliation';
  const needsRules = activeTab === 'rules';
  const needsKeys = activeTab === 'keys';

  const buildBranchScopedQuery = React.useCallback((colName: string, branchField = 'branchId') => {
    const base = collection(db!, colName);
    if (selectedBranchFilter && selectedBranchFilter !== 'ALL') {
      return query(base, where(branchField, '==', selectedBranchFilter), limit(500));
    }
    return query(base, limit(1000));
  }, [db, selectedBranchFilter]);

  // Core overview/audit listeners (posting exceptions + objections)
  React.useEffect(() => {
    if (!db) return;
    const unsubEx = onSnapshot(buildBranchScopedQuery('accounting_posting_exceptions'), (snap) => {
      setPostingExceptions(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (err) => console.warn('[Auditor] Exceptions listener:', err));

    const unsubObj = onSnapshot(buildBranchScopedQuery('audit_objections'), (snap) => {
      setAuditObjections(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditObjection)));
    }, (err) => console.warn('[Auditor] Objections listener:', err));

    return () => {
      unsubEx();
      unsubObj();
    };
  }, [db, buildBranchScopedQuery]);

  // Lazy listener: Journals (skipped on rules, inspections, keys tabs)
  React.useEffect(() => {
    if (!db || !needsJournals) return;
    return onSnapshot(buildBranchScopedQuery('accounting_journal_entries'), (snap) => {
      setServerJournals(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (err) => console.warn('[Auditor] Journals listener:', err));
  }, [db, needsJournals, buildBranchScopedQuery]);

  // Lazy listener: Cash Custody (only overview & fee_reconciliation tabs)
  React.useEffect(() => {
    if (!db || !needsCashCustody) return;
    return onSnapshot(buildBranchScopedQuery('fee_cash_handovers'), (snap) => {
      setCashCustodyRecords(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (err) => console.warn('[Auditor] Cash custody listener:', err));
  }, [db, needsCashCustody, buildBranchScopedQuery]);

  // Lazy listener: Rule Configs (only rules tab)
  React.useEffect(() => {
    if (!db || !needsRules) return;
    return onSnapshot(query(collection(db, 'audit_rule_configs'), limit(200)), (snap) => {
      setRuleConfigs(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditRuleConfig)));
    }, (err) => console.warn('[Auditor] Rule configs listener:', err));
  }, [db, needsRules]);

  // Lazy listener: Unlock Keys (only keys tab)
  React.useEffect(() => {
    if (!db || !needsKeys) return;
    return onSnapshot(query(collection(db, 'branch_unlock_keys'), limit(200)), (snap) => {
      const map: Record<string, BranchUnlockKeyRecord> = {};
      snap.docs.forEach((d) => {
        map[d.id] = { branchId: d.id, ...d.data() } as BranchUnlockKeyRecord;
      });
      setBranchUnlockKeys(map);
    }, (err) => console.warn('[Auditor] Unlock keys listener:', err));
  }, [db, needsKeys]);

  // Consolidated Deterministic Audit Snapshot (Real Data Only, Zero Demo Figures)
  const snapshot = React.useMemo(
    () =>
      computeConsolidatedAuditSnapshot({
        branches,
        allUsers,
        students,
        studentReceipts,
        expenses,
        bills,
        purchaseOrders,
        salaries,
        advances,
        budgets: fiscalBudgets,
        bankDetails,
        bankTransactions: bankStatementTransactions,
        cashCustodyRecords,
        approvalRequests,
        postingExceptions,
        serverJournals,
        objections: auditObjections,
        ruleConfigs,
        scopeInstitutionId: selectedBranchFilter,
        institutionTypeFilter,
        financialYear: selectedFinancialYear,
        startDate,
        endDate,
      }),
    [
      branches,
      allUsers,
      students,
      studentReceipts,
      expenses,
      bills,
      purchaseOrders,
      salaries,
      advances,
      fiscalBudgets,
      bankDetails,
      bankStatementTransactions,
      cashCustodyRecords,
      approvalRequests,
      postingExceptions,
      serverJournals,
      auditObjections,
      ruleConfigs,
      selectedBranchFilter,
      institutionTypeFilter,
      selectedFinancialYear,
      startDate,
      endDate,
    ]
  );

  // Preserved Institutional Workflow Reconciliation Monitor
  const branchHealthMetrics = React.useMemo(() => {
    return snapshot.institutions.map((inst) => {
      const effectiveAliases = new Set(inst.aliases);
      const matchesBranch = (rec: any) =>
        Boolean(
          rec &&
            (effectiveAliases.has(rec.branchId) ||
              effectiveAliases.has(rec.branchCode) ||
              effectiveAliases.has(rec.userId) ||
              effectiveAliases.has(rec.createdBy))
        );
      const bSalaries = salaries.filter(matchesBranch);
      const bAdvances = advances.filter(matchesBranch);
      const bRequests = approvalRequests.filter(matchesBranch);

      const totalSourceRecords = bSalaries.length + bAdvances.length;
      let missingWorkflows = 0;
      let matchedWorkflows = 0;
      [...bSalaries, ...bAdvances].forEach((rec: any) => {
        const found = bRequests.some(
          (r: any) =>
            r.referenceId === rec.id ||
            r.referenceId === rec.batchId ||
            r.sourceId === rec.id ||
            r.relatedId === rec.id
        );
        if (found) matchedWorkflows++;
        else missingWorkflows++;
      });

      const syncPct = totalSourceRecords === 0 ? 0 : Math.round((matchedWorkflows / totalSourceRecords) * 100);
      const status: 'Healthy' | 'Attention' | 'Critical' =
        totalSourceRecords === 0 ? 'Attention' : missingWorkflows === 0 ? 'Healthy' : missingWorkflows > 5 ? 'Critical' : 'Attention';

      return {
        branchId: inst.branchId,
        branchName: inst.branchName,
        totalSourceRecords,
        salaryCount: bSalaries.length,
        advanceCount: bAdvances.length,
        approvalRequestsCount: bRequests.length,
        matchedWorkflows,
        missingWorkflows,
        syncPct,
        status,
      };
    });
  }, [snapshot.institutions, salaries, advances, approvalRequests]);

  React.useEffect(() => {
    if (!selectedKeyBranchId && branches && branches.length > 0) {
      const firstId = (branches[0] as any)?.id || (branches[0] as any)?.branchId || '';
      if (firstId) setSelectedKeyBranchId(firstId);
    }
  }, [branches, selectedKeyBranchId]);

  React.useEffect(() => {
    if (selectedKeyBranchId) {
      const existing = branchUnlockKeys[selectedKeyBranchId]?.unlockKey || '';
      setCustomKeyInput(existing);
      setTestResult(null);
      setTestKeyInput('');
    }
  }, [selectedKeyBranchId, branchUnlockKeys]);

  // Filtered Exceptions for Forensic Table
  const filteredExceptions = React.useMemo(() => {
    const q = inaccuracySearch.toLowerCase().trim();
    if (!q) return snapshot.ruleExceptions;
    return snapshot.ruleExceptions.filter(
      (item) =>
        item.ruleName.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.branchName.toLowerCase().includes(q) ||
        item.module.toLowerCase().includes(q) ||
        item.sourceRef.toLowerCase().includes(q)
    );
  }, [snapshot.ruleExceptions, inaccuracySearch]);

  React.useEffect(() => {
    if (traceRequested && activeTab === 'overview') document.getElementById('exception-trace')?.scrollIntoView({ block: 'center' });
  }, [traceRequested, activeTab]);

  const handleOpenTraceForException = (ex: any) => {
    const sourceCollections: Record<string, any[]> = {
      bill: bills,
      purchase_order: purchaseOrders,
      expense: expenses,
      salary: salaries,
      advance: advances,
      student_receipt: studentReceipts,
      journal: serverJournals,
    };
    const matched = (sourceCollections[ex.sourceType] || []).find((r: any) => r.id === ex.sourceId) || {
      id: ex.sourceId,
      branchId: ex.branchId,
      amount: ex.amount,
      receiptNo: ex.sourceRef,
      status: 'Flagged',
    };
    const mappedType =
      ex.sourceType === 'student_receipt'
        ? 'fee_receipt'
        : ex.sourceType === 'salary' || ex.sourceType === 'expense' || ex.sourceType === 'bill' || ex.sourceType === 'advance' || ex.sourceType === 'journal'
        ? ex.sourceType
        : 'expense';

    setTraceState({
      open: true,
      title: `${ex.branchName} · ${ex.ruleName} (${ex.sourceRef})`,
      steps: buildTransactionTraceChain({ sourceType: mappedType, record: matched, journals: serverJournals }),
    });
  };

  // Notice Dispatch Handlers
  const handleOpenNoticeDialog = (item: any) => {
    if (!canPerformAuditActions) return;
    setNoticeTarget(item);
    setNoticeSubject(`AUDIT OBSERVATION: ${item.ruleName || item.category} [Ref: ${item.sourceRef}]`);
    setNoticeRemarks(
      `Internal Audit Inspection detected an exception in your institutional records:\n\n` +
        `• Rule / Issue: ${item.ruleName || item.title}\n` +
        `• Module: ${item.module || item.category}\n` +
        `• Reference #: ${item.sourceRef}\n` +
        `• Details: ${item.summary || item.description}\n\n` +
        `Please reconcile this entry in Institutional Accounts and submit corrective documentation.`
    );
  };

  const handleExecuteDispatchNotice = async () => {
    if (!noticeTarget || !db || !canPerformAuditActions) return;
    setIsDispatchingNotice(true);
    try {
      const noticeId = `AUDIT-NOTICE-${Date.now().toString().slice(-6)}`;
      const payload = {
        noticeId,
        branchId: noticeTarget.branchId,
        branchName: noticeTarget.branchName,
        recipientType: 'Branch Desk',
        recipientContact: noticeTarget.branchName,
        subject: noticeSubject.trim(),
        message: noticeRemarks.trim(),
        status: 'Sent',
        triggerType: 'Audit_Inaccuracy_Inspection',
        inaccuracyId: noticeTarget.id,
        severity: noticeTarget.severity,
        category: noticeTarget.module || noticeTarget.category,
        sourceRef: noticeTarget.sourceRef,
        issuedBy: currentUserProfile?.name || currentUserProfile?.displayName || 'Internal Auditor',
        issuedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      await addDoc(collection(db, 'communication_queue'), payload);
      await addDoc(collection(db, 'audit_directives'), { ...payload, status: 'DISPATCHED_TO_BRANCH' });
      toast({
        title: 'Audit Notice Dispatched',
        description: `Official discrepancy notice sent to ${noticeTarget.branchName}.`,
      });
      setNoticeTarget(null);
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Dispatch Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsDispatchingNotice(false);
    }
  };

  // Unlock Key Terminal Handlers
  const selectedBranchObj: any = branches.find((b: any) => (b.id || b.branchId) === selectedKeyBranchId);
  const selectedBranchDisplayName =
    selectedBranchObj?.name || selectedBranchObj?.schoolName || selectedBranchObj?.branchName || selectedKeyBranchId || 'Selected Branch';

  const handleSaveBranchKey = async () => {
    if (!canPerformAuditActions) return;
    if (!selectedKeyBranchId) {
      toast({ variant: 'destructive', title: 'Select Branch', description: 'Please select an institutional branch first.' });
      return;
    }
    const cleanKey = customKeyInput.trim();
    if (!cleanKey || cleanKey.length < 4) {
      toast({ variant: 'destructive', title: 'Passkey Too Short', description: 'Key must be at least 4 characters.' });
      return;
    }
    setIsSavingKey(true);
    try {
      await saveBranchUnlockKey(selectedKeyBranchId, cleanKey, {
        branchName: selectedBranchDisplayName,
        updatedBy: currentUserProfile?.email || 'Auditor',
        updatedByName: currentUserProfile?.name || currentUserProfile?.displayName || 'Internal Auditor',
        notes: `Configured via Auditor Terminal for ${selectedBranchDisplayName}`,
        db,
      });
      toast({ title: 'Branch Unlock Key Deployed', description: `Custom key saved for ${selectedBranchDisplayName}.` });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Could Not Deploy Key', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleTestKey = async () => {
    if (!selectedKeyBranchId || !testKeyInput.trim()) return;
    const res = await verifyBranchUnlockKey(selectedKeyBranchId, testKeyInput.trim(), db);
    setTestResult({
      verified: res.success,
      text: res.success
        ? res.isCustomKey
          ? `Verified ✅ Key matches the custom passkey configured for ${selectedBranchDisplayName}.`
          : 'Verified ✅ Matches central administrative master passkey.'
        : 'Verification Failed ❌ Key does not match this branch record.',
    });
  };

  const handleCopyKey = () => {
    if (!customKeyInput) return;
    navigator.clipboard.writeText(customKeyInput);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
    toast({ title: 'Copied to Clipboard', description: 'Branch unlock passkey copied.' });
  };

  const handleToggleDirectUnlock = async (targetBranchId: string, currentUnlocked: boolean) => {
    if (!targetBranchId || !canPerformAuditActions) return;
    try {
      await setBranchDirectUnlockStatus(targetBranchId, !currentUnlocked, {
        db,
        adminName: currentUserProfile?.displayName || currentUserProfile?.email || 'Internal Auditor',
      });
      toast({
        title: !currentUnlocked ? 'Branch Directly Unlocked' : 'Direct Unlock Revoked',
        description: 'Remote unlock status updated.',
      });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Action Failed', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  if (isProfileLoading) {
    return (
      <main className="p-6">
        <p className="text-sm text-muted-foreground">Loading Internal Audit Control Centre…</p>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <Card>
          <CardHeader>
            <CardTitle>Internal Auditor Access Required</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            This workspace is reserved for authorised Internal Auditor and Directorate oversight roles.
          </CardContent>
        </Card>
      </main>
    );
  }

  const pendingApprovals = approvalRequests.filter((item: any) =>
    ['pending', 'submitted', 'under_review'].includes(String(item.status || '').toLowerCase())
  );
  const visibleApprovals = showAll ? pendingApprovals : pendingApprovals.slice(0, 8);

  return (
    <main className="mx-auto w-full max-w-[1650px] space-y-6 p-4 md:p-8 pb-16">
      {/* Executive Header Banner + Scope Controls (Section 3) */}
      <section className="rounded-3xl border bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-6 text-white shadow-xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-300">
                SGPC Ledger · Central Directorate
              </span>
              <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-bold">
                Rule-Based Audit Sentinel Active
              </Badge>
              {isDeveloperReadOnly && (
                <Badge className="bg-rose-500/20 text-rose-200 border border-rose-400/30 text-[10px] font-bold">
                  Developer View (Read-Only · Zero Financial Approval)
                </Badge>
              )}
            </div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight">Internal Audit Control Centre</h1>
            <p className="text-xs md:text-sm text-slate-300 max-w-3xl">
              Multi-institutional financial control, supporting-evidence verification, objection tracking, and deterministic audit compliance across {snapshot.institutions.length} institution(s).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canPerformAuditActions && <RaiseAuditObjectionButton label="Raise Audit Objection" size="default" />}
            <Badge variant="outline" className="border-white/20 text-slate-200 text-[11px] px-3 py-1.5 font-mono">
              Last Sync:{' '}
              {snapshot.lastSyncTimestamp
                ? new Date(snapshot.lastSyncTimestamp).toLocaleDateString('en-IN')
                : 'Awaiting Branch Sync'}
            </Badge>
          </div>
        </div>

        {/* Multi-Institution, Type & Period Filters */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 pt-2 border-t border-white/10">
          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Institution Scope</Label>
            <Select value={selectedBranchFilter} onValueChange={setSelectedBranchFilter}>
              <SelectTrigger className="h-9 rounded-xl bg-white/10 border-white/15 text-white text-xs font-bold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value="ALL" className="font-bold">All Assigned Institutions ({snapshot.institutions.length})</SelectItem>
                {snapshot.institutions.map((inst) => (
                  <SelectItem key={inst.branchId} value={inst.branchId} className="text-xs font-medium">
                    {inst.branchName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Institution Type</Label>
            <Select value={institutionTypeFilter} onValueChange={(v: any) => setInstitutionTypeFilter(v)}>
              <SelectTrigger className="h-9 rounded-xl bg-white/10 border-white/15 text-white text-xs font-bold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All (Schools &amp; Colleges)</SelectItem>
                <SelectItem value="School">Schools Only</SelectItem>
                <SelectItem value="College">Colleges Only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Financial Year</Label>
            <Select value={selectedFinancialYear} onValueChange={setSelectedFinancialYear}>
              <SelectTrigger className="h-9 rounded-xl bg-white/10 border-white/15 text-amber-300 text-xs font-black">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Financial Years</SelectItem>
                {getSupportedFinancialYears({ includeAll: false, pastYears: 8, futureYears: 2 }).map((fy) => (
                  <SelectItem key={fy} value={fy}>FY {fy}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Period From</Label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-9 rounded-xl bg-white/10 border-white/15 text-white text-xs"
            />
          </div>

          <div className="space-y-1">
            <Label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Period To</Label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 rounded-xl bg-white/10 border-white/15 text-white text-xs"
            />
          </div>
        </div>
      </section>

      {/* Group A Navigation Tabs */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
        <div className="overflow-x-auto pb-1">
          <TabsList className="inline-flex h-auto min-w-full justify-start gap-1 rounded-2xl border bg-card p-1.5 shadow-2xs md:min-w-0">
            <TabsTrigger value="overview" className="rounded-xl px-4 py-2 text-xs font-bold gap-1.5">
              <Gauge className="h-3.5 w-3.5 text-indigo-600" /> Audit Dashboard
            </TabsTrigger>
            <TabsTrigger value="institutions" className="rounded-xl px-4 py-2 text-xs font-bold gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-blue-600" /> Institution Directory ({snapshot.institutions.length})
            </TabsTrigger>
            <TabsTrigger value="fee_reconciliation" className="rounded-xl px-4 py-2 text-xs font-bold gap-1.5">
              <Scale className="h-3.5 w-3.5 text-emerald-600" /> Fee &amp; Deposit Reconciliation
            </TabsTrigger>
            <TabsTrigger value="objections" className="rounded-xl px-4 py-2 text-xs font-bold gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-600" /> Audit Objections ({snapshot.kpis.openAuditObjections})
            </TabsTrigger>
            <TabsTrigger value="rules" className="rounded-xl px-4 py-2 text-xs font-bold gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-amber-600" /> Audit Engine &amp; Rules ({snapshot.ruleExceptions.length})
            </TabsTrigger>
            <TabsTrigger value="inspections" className="rounded-xl px-4 py-2 text-xs font-bold gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-emerald-600" /> Inspection, Calendar &amp; Compliance
            </TabsTrigger>
            <TabsTrigger value="keys" className="rounded-xl px-4 py-2 text-xs font-bold gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-slate-600" /> Unlock Keys &amp; Sync Monitor
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: AUDIT DASHBOARD OVERVIEW */}
        <TabsContent value="overview" className="mt-0 space-y-6">
          {/* 6 Clickable Executive KPIs (Section 3) */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Link href="/dashboard/fee-management" className="group block">
              <Card className="h-full rounded-2xl border-slate-200 border-l-4 border-l-emerald-500 transition-all hover:shadow-md">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider">Fee Realised</span>
                    <Receipt className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-black font-mono tabular-nums text-emerald-700">{INR(snapshot.kpis.feeRealised)}</div>
                  <p className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                    <span>Click to inspect Fee Hub</span>
                    <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </p>
                </CardContent>
              </Card>
            </Link>

            <Link href="/dashboard/accounts" className="group block">
              <Card className="h-full rounded-2xl border-slate-200 border-l-4 border-l-blue-600 transition-all hover:shadow-md">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider">Verified Expenditure</span>
                    <Wallet className="h-4 w-4 text-blue-600" />
                  </div>
                  <div className="text-2xl font-black font-mono tabular-nums text-slate-900">{INR(snapshot.kpis.verifiedExpenditure)}</div>
                  <p className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                    <span>Approved bills &amp; payroll</span>
                    <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </p>
                </CardContent>
              </Card>
            </Link>

            <Link href="/dashboard?tab=approvals" className="group block">
              <Card className="h-full rounded-2xl border-slate-200 border-l-4 border-l-amber-500 transition-all hover:shadow-md">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider">Pending Approvals</span>
                    <ClipboardCheck className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="text-2xl font-black font-mono tabular-nums text-amber-700">{snapshot.kpis.pendingApprovals}</div>
                  <p className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                    <span>Open Central Approvals</span>
                    <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </p>
                </CardContent>
              </Card>
            </Link>

            <button type="button" onClick={() => handleTabChange('objections')} className="text-left group block">
              <Card className="h-full rounded-2xl border-slate-200 border-l-4 border-l-rose-600 transition-all hover:shadow-md">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider">Open Audit Objections</span>
                    <ShieldAlert className="h-4 w-4 text-rose-600" />
                  </div>
                  <div className="text-2xl font-black font-mono tabular-nums text-rose-700">{snapshot.kpis.openAuditObjections}</div>
                  <p className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                    <span>Review &amp; resolve cases</span>
                    <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </p>
                </CardContent>
              </Card>
            </button>

            <Link href="/dashboard/fee-management" className="group block">
              <Card className="h-full rounded-2xl border-slate-200 border-l-4 border-l-orange-500 transition-all hover:shadow-md">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider">Cash in Custody</span>
                    <Landmark className="h-4 w-4 text-orange-600" />
                  </div>
                  <div className="text-2xl font-black font-mono tabular-nums text-slate-900">{INR(snapshot.kpis.cashInCustody)}</div>
                  <p className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                    <span>Undeposited counter cash</span>
                    <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </p>
                </CardContent>
              </Card>
            </Link>

            <Link href="/dashboard/accounts" className="group block">
              <Card className="h-full rounded-2xl border-slate-200 border-l-4 border-l-violet-600 transition-all hover:shadow-md">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between text-slate-500 mb-1">
                    <span className="text-[10px] font-black uppercase tracking-wider">Bank Reconciliation</span>
                    <CheckCircle2 className="h-4 w-4 text-violet-600" />
                  </div>
                  <div className="text-2xl font-black font-mono tabular-nums text-violet-700">{snapshot.kpis.bankReconciliationPct}%</div>
                  <p className="text-[10px] text-slate-500 mt-1 flex items-center justify-between">
                    <span>Open BRS Desk</span>
                    <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </p>
                </CardContent>
              </Card>
            </Link>
          </section>

          {/* Institutional Health Scoreboard + Priority Action Centre (Sections 3 & 6) */}
          <section className="grid gap-6 lg:grid-cols-12">
            {/* Institutional Financial Health Scores */}
            <Card className="lg:col-span-7 rounded-3xl border bg-card shadow-sm overflow-hidden">
              <CardHeader className="p-5 border-b bg-slate-50/70">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base font-black">Institutional Financial Health Score (0–100)</CardTitle>
                    <CardDescription className="text-xs">
                      Deterministic compliance score (Fee /15 · Salary /15 · Accounting /20 · BRS /15 · Budget /15 · Purchase /10 · Audit /10). Missing data is never treated as compliance.
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="text-[10px] font-bold shrink-0">Rule-Based · No AI</Badge>
                </div>
              </CardHeader>
              <CardContent className="p-4 space-y-2.5 max-h-96 overflow-y-auto">
                {snapshot.healthScores.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">No institutions in selected filter scope.</p>
                ) : (
                  snapshot.healthScores.map((hs) => (
                    <button
                      key={hs.branchId}
                      type="button"
                      onClick={() => setSelectedHealthDetail(hs)}
                      className="w-full text-left rounded-2xl border p-3.5 hover:border-indigo-300 hover:bg-indigo-50/30 transition-all space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-xs text-slate-900">{hs.branchName}</p>
                          <p className="text-[10px] text-slate-500">
                            {hs.institutionType} · {hs.metrics.ruleExceptionCount} exception(s) · {hs.metrics.openObjections} open objection(s)
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            className={cn(
                              'text-[10px] font-black',
                              hs.totalScore >= 90
                                ? 'bg-emerald-600 text-white'
                                : hs.totalScore >= 75
                                ? 'bg-blue-600 text-white'
                                : hs.totalScore >= 60
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-rose-600 text-white'
                            )}
                          >
                            {hs.classification}
                          </Badge>
                          <span className="font-mono font-black text-sm tabular-nums text-slate-900">{hs.totalScore}/100</span>
                        </div>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all',
                            hs.totalScore >= 75 ? 'bg-emerald-500' : hs.totalScore >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                          )}
                          style={{ width: `${hs.totalScore}%` }}
                        />
                      </div>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Priority Action Centre + Bank Balance Truth Table */}
            <div className="lg:col-span-5 space-y-4">
              <Card className="rounded-3xl border bg-card shadow-sm">
                <CardHeader className="p-5 pb-3 border-b bg-amber-50/40">
                  <CardTitle className="text-base font-black">Priority Action Centre</CardTitle>
                  <CardDescription className="text-xs">Click any queue to open its underlying records.</CardDescription>
                </CardHeader>
                <CardContent className="p-4 space-y-2 text-xs">
                  {[
                    { label: 'Salary Approvals Waiting', count: snapshot.priorityActions.salaryApprovals, href: '/dashboard/salary', color: 'text-amber-700 bg-amber-100' },
                    { label: 'Unverified / Overdue Cash Deposits', count: snapshot.priorityActions.unverifiedBankDeposits, href: '/dashboard/fee-management', color: 'text-orange-700 bg-orange-100' },
                    { label: 'Budget Overruns Detected', count: snapshot.priorityActions.budgetOverruns, href: '/dashboard/budgets', color: 'text-rose-700 bg-rose-100' },
                    { label: 'Overdue Audit Objection Responses', count: snapshot.priorityActions.overdueAuditResponses, onClick: () => handleTabChange('objections'), color: 'text-red-700 bg-red-100' },
                    { label: 'Accounting / Journal Mismatches', count: snapshot.priorityActions.accountingMismatches, onClick: () => handleTabChange('rules'), color: 'text-purple-700 bg-purple-100' },
                  ].map((item) =>
                    item.href ? (
                      <Link key={item.label} href={item.href} className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 hover:bg-slate-50 transition-colors">
                        <span className="font-bold text-slate-800">{item.label}</span>
                        <Badge className={cn('font-mono font-black border-none', item.color)}>{item.count}</Badge>
                      </Link>
                    ) : (
                      <button key={item.label} type="button" onClick={item.onClick} className="w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 hover:bg-slate-50 transition-colors text-left">
                        <span className="font-bold text-slate-800">{item.label}</span>
                        <Badge className={cn('font-mono font-black border-none', item.color)}>{item.count}</Badge>
                      </button>
                    )
                  )}
                </CardContent>
              </Card>

              {/* 5-Way Bank Balance Distinction (Section 4G) */}
              <Card className="rounded-3xl border bg-card shadow-sm">
                <CardHeader className="p-4 pb-2 border-b bg-slate-50/70">
                  <CardTitle className="text-sm font-black">Banking &amp; Book Balance Distinction</CardTitle>
                  <CardDescription className="text-[11px]">
                    ERP book balances are never represented as live bank-reported balances without bank integration/statement confirmation.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Actual Bank-Reported Balance</span>
                    <span className="font-mono font-bold">
                      {snapshot.bankBalanceComparison.actualBankReportedBalance !== null
                        ? INR(snapshot.bankBalanceComparison.actualBankReportedBalance)
                        : 'Not Connected (N/A)'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Last Imported Statement Balance</span>
                    <span className="font-mono font-bold">
                      {snapshot.bankBalanceComparison.lastImportedStatementBalance !== null
                        ? INR(snapshot.bankBalanceComparison.lastImportedStatementBalance)
                        : 'No Statement Imported'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">ERP Book Balance</span>
                    <span className="font-mono font-bold text-blue-700">{INR(snapshot.bankBalanceComparison.erpBookBalance)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Tally Ledger Balance</span>
                    <span className="font-mono font-bold">
                      {snapshot.bankBalanceComparison.tallyLedgerBalance !== null
                        ? INR(snapshot.bankBalanceComparison.tallyLedgerBalance)
                        : 'Pending Tally Sync'}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t font-bold">
                    <span className="text-slate-800">Unreconciled Difference</span>
                    <span className={cn('font-mono', snapshot.bankBalanceComparison.unreconciledDifference !== 0 ? 'text-rose-600' : 'text-emerald-700')}>
                      {INR(snapshot.bankBalanceComparison.unreconciledDifference)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* ─── FORENSIC ACCOUNTING INSPECTOR & TRACEABILITY ─── */}
          <Card className="rounded-3xl border-2 border-rose-500/20 bg-white shadow-sm overflow-hidden">
            <CardHeader className="p-5 sm:p-6 bg-gradient-to-r from-rose-50/70 via-slate-50 to-amber-50/50 border-b border-rose-100">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xs">
                    <ShieldAlert className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle className="text-lg font-black text-slate-900">
                      <span id="exception-trace">Accounting Inspector, Exception Trace &amp; Branch Error Reporter</span>
                    </CardTitle>
                    <CardDescription className="text-xs font-semibold text-slate-500">
                      Scans transactions, trial balances &amp; compliance thresholds — inspect 5-step transaction lineage or issue official audit objections.
                    </CardDescription>
                  </div>
                </div>

                <div className="relative min-w-[240px]">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    value={inaccuracySearch}
                    onChange={(e) => setInaccuracySearch(e.target.value)}
                    placeholder="Search exception, branch, ref..."
                    className="h-8 pl-8 text-xs bg-background rounded-xl border"
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredExceptions.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                  <h4 className="text-base font-black text-slate-900">Zero Exceptions Detected</h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    All scanned branch records and posting queues in this scope satisfy double-entry &amp; threshold policies.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50/80 text-slate-600 font-black uppercase text-[10px] border-b">
                      <tr>
                        <th className="p-3.5 pl-6">Severity &amp; Rule</th>
                        <th className="p-3.5">Institution</th>
                        <th className="p-3.5">Discrepancy Details</th>
                        <th className="p-3.5">Ref</th>
                        <th className="p-3.5 text-right">Amount</th>
                        <th className="p-3.5 pr-6 text-right">Audit Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredExceptions.slice(0, 20).map((item) => (
                        <tr key={item.id} className="hover:bg-rose-50/30 transition-colors">
                          <td className="p-3.5 pl-6">
                            <Badge
                              className={cn(
                                'font-mono text-[9px] font-black uppercase',
                                item.severity === 'Critical' ? 'bg-red-600 text-white' : item.severity === 'Major' ? 'bg-rose-500 text-white' : 'bg-amber-500 text-slate-950'
                              )}
                            >
                              {item.severity}
                            </Badge>
                            <div className="font-bold text-slate-800 mt-1">{item.ruleName}</div>
                          </td>
                          <td className="p-3.5 font-bold text-slate-900">{item.branchName}</td>
                          <td className="p-3.5 max-w-md">
                            <p className="font-semibold text-slate-900">{item.summary}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{item.policyNote}</p>
                          </td>
                          <td className="p-3.5 font-mono text-[11px] font-bold text-slate-700">{item.sourceRef}</td>
                          <td className="p-3.5 text-right font-mono font-black tabular-nums">{INR(item.amount)}</td>
                          <td className="p-3.5 pr-6 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenTraceForException(item)}
                                className="h-8 rounded-xl text-xs font-bold gap-1"
                              >
                                <GitCommitHorizontal className="h-3.5 w-3.5 text-indigo-600" /> Trace
                              </Button>
                              {canPerformAuditActions && (
                                <Button
                                  size="sm"
                                  onClick={() => handleOpenNoticeDialog(item)}
                                  className="h-8 rounded-xl font-bold text-xs bg-rose-600 hover:bg-rose-700 text-white"
                                >
                                  <Send className="h-3 w-3 mr-1" /> Notice
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Pending Approval Queue (Preserved) */}
          <Card className="rounded-2xl border-slate-200">
            <CardHeader className="flex flex-row items-center justify-between gap-3 p-5 border-b">
              <div>
                <CardTitle className="text-base font-black">Pending Approval Queue</CardTitle>
                <p className="mt-0.5 text-xs text-muted-foreground">Central ledger submissions requiring Principal / Auditor / Secretary review.</p>
              </div>
              <button type="button" onClick={() => setShowAll((v) => !v)} className="text-xs font-bold text-indigo-600 hover:underline">
                {showAll ? 'Show fewer' : 'Show all'}
              </button>
            </CardHeader>
            <CardContent className="p-5">
              {visibleApprovals.length === 0 ? (
                <div className="flex items-center gap-3 rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
                  <AlertTriangle className="h-5 w-5 shrink-0" /> No pending items are present in the currently loaded approval data.
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleApprovals.map((item: any, index: number) => (
                    <div key={String(item.id || item.requestId || index)} className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-semibold text-xs text-slate-900">{String(item.referenceTitle || item.title || item.module || 'Approval request')}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {[item.branchName || item.branchId, item.requestedByName || item.createdBy, item.referenceId || item.id].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                      <Badge variant="secondary" className="font-bold text-[10px] w-fit">{String(item.status || 'Unknown')}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: INSTITUTION DIRECTORY */}
        <TabsContent value="institutions" className="mt-0">
          <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="p-6 bg-slate-50/70 border-b">
              <CardTitle className="text-lg font-black">Assigned Institution Directory &amp; Compliance Matrix</CardTitle>
              <CardDescription className="text-xs">
                Switch directly into an institution&apos;s audit scope without logging into branch accounts, inspect health scores, or request records.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] border-b">
                  <tr>
                    <th className="p-3.5 pl-6">Institution</th>
                    <th className="p-3.5">Type</th>
                    <th className="p-3.5 text-right">Fee Realised</th>
                    <th className="p-3.5 text-right">Verified Exp</th>
                    <th className="p-3.5 text-right">Cash Custody</th>
                    <th className="p-3.5 text-right">Open Objections</th>
                    <th className="p-3.5 text-right">Health Score</th>
                    <th className="p-3.5 pr-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {snapshot.healthScores.map((hs) => (
                    <tr key={hs.branchId} className="hover:bg-slate-50/70">
                      <td className="p-3.5 pl-6">
                        <div className="font-bold text-slate-900">{hs.branchName}</div>
                        <div className="font-mono text-[10px] text-slate-400">{hs.branchId}</div>
                      </td>
                      <td className="p-3.5"><Badge variant="outline" className="text-[10px]">{hs.institutionType}</Badge></td>
                      <td className="p-3.5 text-right font-mono font-bold text-emerald-700">{INR(hs.metrics.feeRealised)}</td>
                      <td className="p-3.5 text-right font-mono font-bold">{INR(hs.metrics.verifiedExpenditure)}</td>
                      <td className="p-3.5 text-right font-mono font-bold text-amber-700">{INR(hs.metrics.cashInCustody)}</td>
                      <td className="p-3.5 text-right font-mono font-bold text-rose-700">{hs.metrics.openObjections}</td>
                      <td className="p-3.5 text-right">
                        <Button variant="ghost" size="sm" onClick={() => setSelectedHealthDetail(hs)} className="h-7 font-mono font-black text-xs">
                          {hs.totalScore}/100 ({hs.classification})
                        </Button>
                      </td>
                      <td className="p-3.5 pr-6 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedBranchFilter(hs.branchId);
                              handleTabChange('overview');
                            }}
                            className="h-7 rounded-lg text-[11px] font-bold"
                          >
                            Scope Dashboard
                          </Button>
                          {canPerformAuditActions && (
                            <RaiseAuditObjectionButton label="Objection" preset={{ branchId: hs.branchId, branchName: hs.branchName }} />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: AUDIT OBJECTIONS */}
        <TabsContent value="objections" className="mt-0">
          <AuditObjectionsDesk mode="auditor" scopeBranchId={selectedBranchFilter} />
        </TabsContent>

        {/* TAB 4: DETERMINISTIC AUDIT RULES ENGINE */}
        <TabsContent value="rules" className="mt-0">
          <AuditRulesEngineDesk ruleExceptions={snapshot.ruleExceptions} ruleConfigs={ruleConfigs} />
        </TabsContent>

        {/* TAB 5: INSPECTIONS, CALENDAR & COMPLIANCE */}
        <TabsContent value="inspections" className="mt-0">
          <AuditInspectionCalendarComplianceDesk institutions={snapshot.institutions} scopeBranchId={selectedBranchFilter} />
        </TabsContent>

        {/* TAB 6: UNLOCK KEYS & SYNC MONITOR (Preserved Existing Features) */}
        <TabsContent value="keys" className="mt-0 space-y-6">
          <Card className="rounded-3xl border-2 border-indigo-500/20 bg-white shadow-sm overflow-hidden">
            <CardHeader className="p-6 bg-gradient-to-r from-indigo-50/70 via-slate-50 to-amber-50/40 border-b border-indigo-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle className="text-lg font-black text-slate-900">Branch Admin Unlock Key Terminal</CardTitle>
                    <CardDescription className="text-xs font-semibold text-slate-500">
                      Configure per-branch authorization keys for Chart of Accounts &amp; Tally Desk.
                    </CardDescription>
                  </div>
                </div>
                <Badge variant="outline" className="w-fit font-bold border-indigo-300 text-indigo-800 bg-indigo-50">
                  Per-Branch Scoped 🔒
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-6 space-y-6">
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7 space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-indigo-600" /> Select Target Branch
                      </Label>
                      <select
                        value={selectedKeyBranchId}
                        onChange={(e) => setSelectedKeyBranchId(e.target.value)}
                        className="w-full h-10 px-3 text-xs font-bold bg-white border border-slate-300 rounded-xl"
                      >
                        {branches.map((b: any) => {
                          const bId = b.id || b.branchId;
                          const hasCustom = Boolean(branchUnlockKeys[bId]?.unlockKey);
                          return (
                            <option key={bId} value={bId}>
                              {b.name || b.schoolName || b.branchName || bId} {hasCustom ? '✓ (Custom Key)' : '(Default)'}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Key className="h-3.5 w-3.5 text-slate-500" /> Custom Authorization Passkey
                      </Label>
                      {canPerformAuditActions && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setCustomKeyInput(generateSuggestedBranchKey(selectedBranchDisplayName))}
                          className="h-7 px-2 text-[10px] font-bold rounded-lg border-indigo-200 text-indigo-700"
                        >
                          <Sparkles className="h-3 w-3 mr-1" /> Suggest Strong Key
                        </Button>
                      )}
                    </div>
                    <div className="relative">
                      <Input
                        type={showKeySecret ? 'text' : 'password'}
                        value={customKeyInput}
                        disabled={!canPerformAuditActions}
                        onChange={(e) => setCustomKeyInput(e.target.value)}
                        placeholder="Enter private unlock key for this branch..."
                        className="h-10 pr-20 font-mono text-xs rounded-xl border-slate-300"
                      />
                      <div className="absolute right-2 top-2 flex items-center gap-1">
                        <button type="button" onClick={() => setShowKeySecret(!showKeySecret)} className="p-1 text-slate-400">
                          {showKeySecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        </button>
                        <button type="button" onClick={handleCopyKey} className="p-1 text-slate-400">
                          {copiedKey ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {canPerformAuditActions && (
                    <Button
                      type="button"
                      onClick={handleSaveBranchKey}
                      disabled={isSavingKey || !customKeyInput.trim()}
                      className="w-full h-10 rounded-xl font-black text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                    >
                      {isSavingKey ? 'Saving & Deploying...' : 'Save & Deploy Custom Unlock Key'}
                    </Button>
                  )}
                </div>

                <div className="lg:col-span-5 p-4 rounded-2xl bg-slate-50 border flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-indigo-600" />
                      <h4 className="text-xs font-black uppercase text-slate-900">Live Key Verification Sandbox</h4>
                    </div>
                    <Input
                      type="password"
                      value={testKeyInput}
                      onChange={(e) => {
                        setTestKeyInput(e.target.value);
                        if (testResult) setTestResult(null);
                      }}
                      placeholder="Enter passkey to test..."
                      className="h-9 text-xs font-mono bg-white rounded-xl"
                    />
                    <Button type="button" size="sm" variant="outline" onClick={handleTestKey} disabled={!testKeyInput.trim()} className="w-full h-8 text-xs font-bold rounded-xl">
                      Test Passkey Verification
                    </Button>
                    {testResult && (
                      <div className={cn('p-2.5 rounded-xl border text-xs font-bold', testResult.verified ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200')}>
                        {testResult.text}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto rounded-2xl border border-slate-200">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] sticky top-0">
                    <tr>
                      <th className="p-2.5 pl-4">Branch Institution</th>
                      <th className="p-2.5">Key Status</th>
                      <th className="p-2.5 pr-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {branches
                      .filter((b: any) => !keyFilterSearch || String(b.name || b.branchName || '').toLowerCase().includes(keyFilterSearch.toLowerCase()))
                      .map((b: any) => {
                        const bId = b.id || b.branchId;
                        const record = branchUnlockKeys[bId];
                        const isDirectlyUnlocked = Boolean(record?.isUnlockedDirectly);
                        return (
                          <tr key={bId}>
                            <td className="p-2.5 pl-4 font-bold">{b.name || b.schoolName || b.branchName || bId}</td>
                            <td className="p-2.5">
                              <Badge variant="outline" className="text-[9px] font-bold">
                                {record?.unlockKey ? 'Custom Key Active' : 'Default Fallback'}
                              </Badge>
                            </td>
                            <td className="p-2.5 pr-4 text-right">
                              {canPerformAuditActions && (
                                <Button
                                  size="sm"
                                  variant={isDirectlyUnlocked ? 'default' : 'outline'}
                                  onClick={() => handleToggleDirectUnlock(bId, isDirectlyUnlocked)}
                                  className="h-6 px-2 text-[10px] font-bold rounded-lg"
                                >
                                  {isDirectlyUnlocked ? <><Unlock className="h-3 w-3 mr-1" /> Re-lock</> : <><Lock className="h-3 w-3 mr-1" /> Direct Unlock</>}
                                </Button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Workflow Reconciliation Monitor */}
          <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="p-6 bg-slate-50/80 border-b">
              <CardTitle className="text-lg font-black">{'Institutional Data Health & Workflow Reconciliation'}</CardTitle>
              <CardDescription className="text-xs">
                Cross-references branch payroll &amp; advance submissions against central approval index.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-bold uppercase text-[10px] text-slate-500 border-b">
                  <tr>
                    <th className="p-3">Institution</th>
                    <th className="p-3">Salaries</th>
                    <th className="p-3">Advances</th>
                    <th className="p-3">Index</th>
                    <th className="p-3">Sync %</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {branchHealthMetrics.map((bh) => (
                    <tr key={bh.branchId}>
                      <td className="p-3 font-bold">{bh.branchName}</td>
                      <td className="p-3">{bh.salaryCount}</td>
                      <td className="p-3">{bh.advanceCount}</td>
                      <td className="p-3">{bh.approvalRequestsCount}</td>
                      <td className="p-3 font-mono font-bold">{bh.syncPct}%</td>
                      <td className="p-3">
                        <Badge variant="outline" className="text-[10px] font-bold">{bh.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 7: CONSOLIDATED BRANCH FEE & CASH DEPOSIT RECONCILIATION */}
        <TabsContent value="fee_reconciliation" className="mt-0 space-y-6">
          <Card className="rounded-3xl border-slate-200 shadow-xs">
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-black flex items-center gap-2">
                  <Scale className="h-4 w-4 text-emerald-600" /> Multi-Branch Fee Receipt, Cash Custody &amp; Bank Deposit Consolidation
                </CardTitle>
                <CardDescription className="text-xs">
                  Consolidated read-only oversight across all authorized SGPC Ledger institutions ({selectedFinancialYear}). Unreconciled differences require verification and never auto-penalize staff.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLoadingFeeAudit}
                onClick={async () => {
                  setIsLoadingFeeAudit(true);
                  try {
                    const { getAuth } = await import('firebase/auth');
                    const user = getAuth().currentUser;
                    if (!user) return;
                    const token = await user.getIdToken();
                    const res = await fetch(
                      `/api/fees/reconciliation-reports?branchId=${encodeURIComponent(selectedBranchFilter)}&session=${encodeURIComponent(selectedFinancialYear)}&reportId=${encodeURIComponent(auditorFeeReportId)}`,
                      { headers: { Authorization: `Bearer ${token}` } }
                    );
                    if (res.ok) {
                      const json = await res.json();
                      if (Array.isArray(json?.branchSummaries)) {
                        setConsolidatedBranchFees(json.branchSummaries);
                      }
                    }
                  } finally {
                    setIsLoadingFeeAudit(false);
                  }
                }}
                className="h-8 text-xs font-bold gap-1.5"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                {isLoadingFeeAudit ? 'Syncing Server Ledger...' : 'Sync Server Cross-Branch Audit'}
              </Button>
            </CardHeader>
            {consolidatedBranchFees.length > 0 && (
              <CardContent className="pt-0 overflow-x-auto">
                <table className="w-full text-left text-xs border rounded-xl overflow-hidden">
                  <thead className="bg-slate-900 text-white uppercase text-[10px] font-bold">
                    <tr>
                      <th className="p-2.5">Institution / Branch</th>
                      <th className="p-2.5 text-right">Receipts</th>
                      <th className="p-2.5 text-right">Cancelled</th>
                      <th className="p-2.5 text-right">Cash Collected</th>
                      <th className="p-2.5 text-right">Online Collected</th>
                      <th className="p-2.5 text-right">Deposited</th>
                      <th className="p-2.5 text-right">Closing Cash</th>
                      <th className="p-2.5 text-right">Variance</th>
                      <th className="p-2.5 text-center">Audit Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {consolidatedBranchFees.map((bSum) => (
                      <tr key={bSum.branchId} className="hover:bg-slate-50">
                        <td className="p-2.5 font-bold">{bSum.branchName}</td>
                        <td className="p-2.5 text-right font-mono">{bSum.uniqueReceipts}</td>
                        <td className="p-2.5 text-right font-mono">{bSum.cancelledCount}</td>
                        <td className="p-2.5 text-right font-mono">{INR(bSum.cashCollected)}</td>
                        <td className="p-2.5 text-right font-mono">{INR(bSum.onlineCollected)}</td>
                        <td className="p-2.5 text-right font-mono text-emerald-700 font-bold">{INR(bSum.depositedTotal)}</td>
                        <td className="p-2.5 text-right font-mono">{INR(bSum.cashInHandClosing)}</td>
                        <td className="p-2.5 text-right font-mono font-bold">
                          <Badge className={Math.abs(bSum.reconciliationVariance) > 0 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}>
                            {Math.abs(bSum.reconciliationVariance) > 0 ? `${INR(bSum.reconciliationVariance)} (Review Required)` : 'Matched'}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-center">
                          {canPerformAuditActions && (
                            <RaiseAuditObjectionButton
                              preset={{
                                branchId: bSum.branchId,
                                branchName: bSum.branchName,
                                module: 'Fee Management',
                                amount: Math.abs(bSum.reconciliationVariance),
                                transactionRef: `Fee Recon ${selectedFinancialYear}`,
                                observation: `Cross-branch fee/deposit variance in ${bSum.branchName}: ₹${bSum.reconciliationVariance.toLocaleString('en-IN')}.`,
                              }}
                              label="Flag"
                            />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            )}
          </Card>

          <FeeReconciliationReportsPanel
            activeReportId={auditorFeeReportId}
            onSelectReport={setAuditorFeeReportId}
            forcedBranchId={selectedBranchFilter}
          />
        </TabsContent>
      </Tabs>

      {/* Institution Health Score Evidence Breakdown Modal */}
      <Dialog open={Boolean(selectedHealthDetail)} onOpenChange={(o) => !o && setSelectedHealthDetail(null)}>
        <DialogContent className="max-w-xl rounded-3xl p-6">
          {selectedHealthDetail && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg font-black">{selectedHealthDetail.branchName}</DialogTitle>
                <DialogDescription className="text-xs">
                  Rule-Based Financial Health Score: <strong>{selectedHealthDetail.totalScore}/100 ({selectedHealthDetail.classification})</strong>
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2.5 py-2">
                {selectedHealthDetail.domains.map((dom) => (
                  <div key={dom.key} className="rounded-xl border p-3 bg-slate-50/70 space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{dom.label}</span>
                      <span className="font-mono">
                        {dom.score}/{dom.maxScore} {dom.isMissingData ? '(Missing Data)' : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">{dom.evidence}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* 5-Step Transaction Traceability Dialog */}
      <TransactionTraceabilityDialog
        open={traceState.open}
        onOpenChange={(o) => setTraceState((prev) => ({ ...prev, open: o }))}
        title={traceState.title}
        steps={traceState.steps}
      />

      {/* Dispatch Audit Notice Dialog */}
      <Dialog open={Boolean(noticeTarget)} onOpenChange={(o) => !o && setNoticeTarget(null)}>
        <DialogContent className="max-w-lg rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black flex items-center gap-2">
              <Send className="h-5 w-5 text-rose-600" /> Dispatch Audit Inaccuracy Notice
            </DialogTitle>
            <DialogDescription className="text-xs">
              Transmit official discrepancy report to {noticeTarget?.branchName}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-xs font-bold">Subject</Label>
              <Input value={noticeSubject} onChange={(e) => setNoticeSubject(e.target.value)} className="h-9 rounded-xl text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-bold">Directive / Remarks</Label>
              <textarea value={noticeRemarks} onChange={(e) => setNoticeRemarks(e.target.value)} rows={6} className="w-full rounded-2xl border p-3 text-xs font-mono" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNoticeTarget(null)} className="rounded-xl text-xs font-bold">Cancel</Button>
            <Button onClick={handleExecuteDispatchNotice} disabled={isDispatchingNotice} className="rounded-xl text-xs font-bold bg-rose-600 text-white">
              {isDispatchingNotice ? 'Dispatching...' : 'Dispatch Notice'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
