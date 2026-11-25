'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase';
import { collection, onSnapshot, query, where, addDoc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  Filter,
  RefreshCw,
  Search,
  Building2,
  FileText,
  AlertCircle,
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
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  fetchBranchUnlockKey,
  saveBranchUnlockKey,
  generateSuggestedBranchKey,
  verifyBranchUnlockKey,
  setBranchDirectUnlockStatus,
  isBranchDirectlyUnlocked,
  BranchUnlockKeyRecord,
} from '@/lib/branch-unlock-key';
import { resolvePortalId } from '@/lib/portal-registry';

/**
 * Read-first institutional audit landing page & Accounting Inspector.
 * The authenticated portal role remains "admin"; Auditor is the portal label.
 */
export function AuditorControlCentreView() {
  return <AuditorControlCentrePage />;
}

export function AuditorControlCentrePage() {
  const { toast } = useToast();
  const db = useFirestore();
  const {
    currentUserRole,
    currentUserProfile,
    approvalRequests = [],
    salaries = [],
    advances = [],
    employees = [],
    branches = [],
    expenses = [],
    isProfileLoading,
  } = useData();

  const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
  const isAdmin = portalId === 'auditor' || portalId === 'developer' || String(currentUserRole || '').toLowerCase().includes('admin');
  const [showAll, setShowAll] = React.useState(false);
  const [selectedBranchFilter, setSelectedBranchFilter] = React.useState<string>('ALL');
  const [inaccuracySearch, setInaccuracySearch] = React.useState<string>('');
  const [postingExceptions, setPostingExceptions] = React.useState<any[]>([]);
  const [serverJournals, setServerJournals] = React.useState<any[]>([]);

  // Institutional Data Health & Workflow Reconciliation Engine
  const branchHealthMetrics = React.useMemo(() => {
    const rawBranches = [...(branches || [])];
    const hasAjapal = rawBranches.some((b: any) =>
      b.id === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' ||
      String(b.email || b.contactEmail || '').toLowerCase().includes('babaajapal') ||
      String(b.name || b.branchName || '').toLowerCase().includes('ajapal')
    );
    if (!hasAjapal) {
      rawBranches.push({
        id: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
        branchId: 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2',
        branchCode: 'baba-ajapal-singh-01',
        name: 'Baba Ajapal Singh Khalsa Public School, Nabha',
        branchName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
        schoolName: 'Baba Ajapal Singh Khalsa Public School, Nabha',
        email: 'babaajapalsingh@gmail.com',
      } as any);
    }

    return rawBranches.map((b: any) => {
      const bId = b.id || b.branchId || b.branchCode;
      const bName = b.branchName || b.name || b.schoolName || bId;
      const branchAliases = new Set([
        bId,
        b.id,
        b.branchId,
        b.branchCode,
        b.contactEmail,
        b.email,
        b.uid,
      ].filter(Boolean));
      if (
        String(b.email || '').includes('babaajapal') ||
        String(b.contactEmail || '').includes('babaajapal') ||
        String(bName).toLowerCase().includes('ajapal') ||
        bId === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2'
      ) {
        branchAliases.add('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2');
        branchAliases.add('babaajapalsingh@gmail.com');
        branchAliases.add('babaajapalsingh@gamil.com');
        branchAliases.add('babaajapalsingh-branch-uid');
        branchAliases.add('baba-ajapal-singh-01');
      }

      const matchesBranch = (rec: any) => {
        if (!rec) return false;
        return (
          branchAliases.has(rec.branchId) ||
          branchAliases.has(rec.branchCode) ||
          branchAliases.has(rec.userId) ||
          branchAliases.has(rec.createdBy)
        );
      };

      const bSalaries = salaries.filter(matchesBranch);
      const bAdvances = advances.filter(matchesBranch);
      const bRequests = approvalRequests.filter(matchesBranch);

      const totalSourceRecords = bSalaries.length + bAdvances.length;
      let missingWorkflows = 0;
      let matchedWorkflows = 0;
      [...bSalaries, ...bAdvances].forEach((rec: any) => {
        const found = bRequests.some((r: any) =>
          r.referenceId === rec.id || r.referenceId === rec.batchId ||
          r.sourceId === rec.id || r.relatedId === rec.id
        );
        if (found) matchedWorkflows++;
        else missingWorkflows++;
      });

      const syncPct = totalSourceRecords === 0 ? 100 : Math.round((matchedWorkflows / totalSourceRecords) * 100);
      const status: 'Healthy' | 'Attention' | 'Critical' =
        missingWorkflows === 0 ? 'Healthy' : missingWorkflows > 5 ? 'Critical' : 'Attention';

      return {
        branchId: bId,
        branchName: bName,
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
  }, [branches, salaries, advances, approvalRequests]);

  // Dispatch Notice to Branch State
  const [noticeTarget, setNoticeTarget] = React.useState<any | null>(null);
  const [noticeSubject, setNoticeSubject] = React.useState<string>('');
  const [noticeRemarks, setNoticeRemarks] = React.useState<string>('');
  const [isDispatchingNotice, setIsDispatchingNotice] = React.useState<boolean>(false);

  // Branch Unlock Key Terminal State (Per-Branch Custom Passkeys)
  const [branchUnlockKeys, setBranchUnlockKeys] = React.useState<Record<string, BranchUnlockKeyRecord>>({});
  const [selectedKeyBranchId, setSelectedKeyBranchId] = React.useState<string>('');
  const [customKeyInput, setCustomKeyInput] = React.useState<string>('');
  const [showKeySecret, setShowKeySecret] = React.useState<boolean>(false);
  const [isSavingKey, setIsSavingKey] = React.useState<boolean>(false);
  const [copiedKey, setCopiedKey] = React.useState<boolean>(false);
  const [testKeyInput, setTestKeyInput] = React.useState<string>('');
  const [testResult, setTestResult] = React.useState<{ verified: boolean; text: string } | null>(null);
  const [keyFilterSearch, setKeyFilterSearch] = React.useState<string>('');

  // Listen to server posting exceptions & journals
  React.useEffect(() => {
    if (!db) return;
    const unsubEx = onSnapshot(collection(db, 'accounting_posting_exceptions'), (snap) => {
      setPostingExceptions(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (err) => console.warn('[Auditor] Exceptions listener:', err));

    const unsubJ = onSnapshot(collection(db, 'accounting_journal_entries'), (snap) => {
      setServerJournals(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (err) => console.warn('[Auditor] Journals listener:', err));

    const unsubKeys = onSnapshot(collection(db, 'branch_unlock_keys'), (snap) => {
      const map: Record<string, BranchUnlockKeyRecord> = {};
      snap.docs.forEach((d) => {
        map[d.id] = { branchId: d.id, ...d.data() } as BranchUnlockKeyRecord;
      });
      setBranchUnlockKeys(map);
    }, (err) => console.warn('[Auditor] Unlock keys listener:', err));

    return () => {
      unsubEx();
      unsubJ();
      unsubKeys();
    };
  }, [db]);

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

  // 1. AUTOMATED SCANNER: Detect Accounting Inaccuracies Across All Branches
  const detectedInaccuracies = React.useMemo(() => {
    const list: Array<{
      id: string;
      branchId: string;
      branchName: string;
      category: 'Unbalanced Journal' | 'Posting Exception' | 'Unreconciled Advance' | 'Approval Ceiling Breach' | 'Negative Balance';
      severity: 'High' | 'Medium' | 'Critical';
      title: string;
      description: string;
      sourceRef: string;
      amount?: number;
      detectedAt: string;
    }> = [];

    const getBranchName = (bId: string) => {
      const isAjapal = bId === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || String(bId).includes('babaajapal');
      if (isAjapal) return 'Baba Ajapal Singh Khalsa Public School, Nabha';
      const found: any = branches.find((b: any) => b.id === bId || b.branchId === bId || b.branchCode === bId || b.contactEmail === bId || b.email === bId);
      return found?.name || found?.schoolName || found?.branchName || bId || 'Central Institution';
    };

    // A. Posting Exceptions from Server Ledger
    postingExceptions.forEach((ex: any) => {
      list.push({
        id: `EX-${ex.id}`,
        branchId: ex.branchId || 'central',
        branchName: getBranchName(ex.branchId),
        category: 'Posting Exception',
        severity: 'High',
        title: ex.errorMessage || ex.reason || 'Server Journal Posting Blocked',
        description: `Unresolved posting exception on source event ${ex.sourceEventId || ex.id}. Requires chart of account mapping or transaction audit.`,
        sourceRef: ex.sourceEventId || ex.id,
        amount: Number(ex.amount) || undefined,
        detectedAt: ex.createdAt || ex.updatedAt || new Date().toISOString(),
      });
    });

    // B. Unbalanced Server Journals (Debit != Credit)
    serverJournals.forEach((j: any) => {
      const debit = Number(j.totalDebit) || 0;
      const credit = Number(j.totalCredit) || 0;
      const diff = Math.abs(debit - credit);
      if (diff > 0.01) {
        list.push({
          id: `J-UNB-${j.id}`,
          branchId: j.branchId || 'central',
          branchName: getBranchName(j.branchId),
          category: 'Unbalanced Journal',
          severity: 'Critical',
          title: `Trial Balance Imbalance: Variance of Rs. ${diff.toLocaleString('en-IN')}`,
          description: `Journal #${j.voucherNumber || j.id} has Dr: Rs. ${debit.toLocaleString('en-IN')} vs Cr: Rs. ${credit.toLocaleString('en-IN')}. Violated server-authoritative double-entry guarantee.`,
          sourceRef: j.voucherNumber || j.id,
          amount: diff,
          detectedAt: j.createdAt || new Date().toISOString(),
        });
      }
    });

    // C. Overdue or Negative/Irregular Advances
    (advances || []).forEach((adv: any) => {
      const amt = Number(adv.amount || adv.advanceAmount) || 0;
      const advBranch = adv.branchId || adv.userId || adv.createdBy || 'central';
      if (amt <= 0) {
        list.push({
          id: `ADV-ZERO-${adv.id}`,
          branchId: advBranch,
          branchName: getBranchName(advBranch),
          category: 'Unreconciled Advance',
          severity: 'Medium',
          title: `Zero/Negative Advance Amount Recorded`,
          description: `Advance request #${adv.id} for employee ${adv.employeeName || adv.staffName || 'Staff'} contains irregular zero/negative amount (Rs. ${amt}).`,
          sourceRef: adv.id,
          amount: amt,
          detectedAt: adv.date || adv.createdAt || new Date().toISOString(),
        });
      }
    });

    // D. Unapproved High-Value Expenses / Approval Ceiling Breaches (> Rs. 5,000 without Stage-3 Clearance)
    (expenses || []).forEach((exp: any) => {
      const amt = Number(exp.amount) || 0;
      const expBranch = exp.branchId || exp.userId || exp.createdBy || 'central';
      if (amt >= 5000 && (!exp.status || exp.status === 'Draft' || exp.status === 'Pending')) {
        list.push({
          id: `EXP-CEIL-${exp.id}`,
          branchId: expBranch,
          branchName: getBranchName(expBranch),
          category: 'Approval Ceiling Breach',
          severity: 'High',
          title: `Expense >= Rs. 5,000 Pending Multi-Tier Sanction`,
          description: `Expense record #${exp.id} of Rs. ${amt.toLocaleString('en-IN')} under "${exp.category || exp.accountHead || 'General'}" has not completed mandatory Auditor/Secretary Education approval.`,
          sourceRef: exp.id,
          amount: amt,
          detectedAt: exp.date || exp.createdAt || new Date().toISOString(),
        });
      }
    });

    return list;
  }, [postingExceptions, serverJournals, advances, expenses, branches]);

  // Filtered inaccuracies
  const filteredInaccuracies = React.useMemo(() => {
    return detectedInaccuracies.filter((item) => {
      const isAjapalFilter = selectedBranchFilter === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || String(selectedBranchFilter).includes('babaajapal');
      const isAjapalItem = item.branchId === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || String(item.branchId).includes('babaajapal');
      const matchesBranch = selectedBranchFilter === 'ALL' || (isAjapalFilter && isAjapalItem) || item.branchId === selectedBranchFilter;
      const q = inaccuracySearch.toLowerCase();
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.branchName.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.sourceRef.toLowerCase().includes(q);
      return matchesBranch && matchesQuery;
    });
  }, [detectedInaccuracies, selectedBranchFilter, inaccuracySearch]);

  // Open Dispatch Dialog
  const handleOpenNoticeDialog = (item: any) => {
    setNoticeTarget(item);
    setNoticeSubject(`AUDIT OBSERVATION: Discrepancy Found in ${item.category} [Ref: ${item.sourceRef}]`);
    setNoticeRemarks(
      `An internal audit inspection detected the following inaccuracy in your branch records:\n\n` +
      `• Issue: ${item.title}\n` +
      `• Category: ${item.category}\n` +
      `• Reference #: ${item.sourceRef}\n` +
      `• Details: ${item.description}\n\n` +
      `Please reconcile this voucher immediately in the Branch Accounts desk and submit corrective documentation to the Internal Auditor.`
    );
  };

  // Dispatch Audit Notice to Branch Inbox
  const handleExecuteDispatchNotice = async () => {
    if (!noticeTarget || !db) return;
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
        category: noticeTarget.category,
        sourceRef: noticeTarget.sourceRef,
        issuedBy: currentUserProfile?.name || currentUserProfile?.displayName || 'Internal Auditor',
        issuedAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };

      // 1. Dispatch into communication queue
      await addDoc(collection(db, 'communication_queue'), payload);

      // 2. Also record in audit directives
      await addDoc(collection(db, 'audit_directives'), {
        ...payload,
        status: 'DISPATCHED_TO_BRANCH',
      });

      toast({
        title: 'Audit Report Dispatched to Branch 🚀',
        description: `Official discrepancy notice successfully delivered to ${noticeTarget.branchName} communications register.`,
      });

      setNoticeTarget(null);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Dispatch Failed',
        description: err.message || 'Could not dispatch notice to branch.',
      });
    } finally {
      setIsDispatchingNotice(false);
    }
  };

  const selectedBranchObj: any = branches.find(
    (b: any) => (b.id || b.branchId) === selectedKeyBranchId
  );
  const selectedBranchDisplayName =
    selectedBranchObj?.name ||
    selectedBranchObj?.schoolName ||
    selectedBranchObj?.branchName ||
    selectedKeyBranchId ||
    'Selected Branch';

  const handleSaveBranchKey = async () => {
    if (!selectedKeyBranchId) {
      toast({ variant: 'destructive', title: 'Select Branch', description: 'Please select an institutional branch first.' });
      return;
    }
    const cleanKey = customKeyInput.trim();
    if (!cleanKey || cleanKey.length < 4) {
      toast({
        variant: 'destructive',
        title: 'Passkey Too Short',
        description: 'Branch authorization key must be at least 4 characters long.',
      });
      return;
    }

    setIsSavingKey(true);
    try {
      await saveBranchUnlockKey(selectedKeyBranchId, cleanKey, {
        branchName: selectedBranchDisplayName,
        updatedBy: currentUserProfile?.email || 'Auditor',
        updatedByName: currentUserProfile?.name || currentUserProfile?.displayName || 'Internal Auditor',
        notes: `Configured via Auditor Admin Terminal for ${selectedBranchDisplayName}`,
        db,
      });

      toast({
        title: 'Branch Unlock Key Deployed 🔑',
        description: `Custom authorization key for ${selectedBranchDisplayName} is now live. Modules for this branch can now be unlocked using this private key.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could Not Deploy Key',
        description: err.message || 'Error saving branch unlock key.',
      });
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleTestKey = async () => {
    if (!selectedKeyBranchId || !testKeyInput.trim()) return;
    const res = await verifyBranchUnlockKey(selectedKeyBranchId, testKeyInput.trim(), db);
    if (res.success) {
      setTestResult({
        verified: true,
        text: res.isCustomKey
          ? `Verified ✅ Key matches the custom passkey configured for ${selectedBranchDisplayName}.`
          : 'Verified ✅ Matches central administrative master passkey.',
      });
    } else {
      setTestResult({
        verified: false,
        text: 'Verification Failed ❌ Key does not match this branch\'s authorization record.',
      });
    }
  };

  const handleCopyKey = () => {
    if (!customKeyInput) return;
    navigator.clipboard.writeText(customKeyInput);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
    toast({ title: 'Copied to Clipboard', description: 'Branch unlock passkey copied.' });
  };

  const handleToggleDirectUnlock = async (targetBranchId: string, currentUnlocked: boolean) => {
    if (!targetBranchId) return;
    const targetBranch: any = branches.find((b: any) => (b.id || b.branchId) === targetBranchId);
    const bName = targetBranch?.name || targetBranch?.schoolName || targetBranch?.branchName || targetBranchId;
    const newStatus = !currentUnlocked;

    try {
      await setBranchDirectUnlockStatus(targetBranchId, newStatus, {
        db,
        adminName: currentUserProfile?.displayName || currentUserProfile?.email || 'Admin Auditor',
      });
      toast({
        title: newStatus ? 'Branch Directly Unlocked 🔓' : 'Direct Unlock Revoked 🔒',
        description: newStatus
          ? `${bName} is now directly unlocked from Admin Desk. Staff can access locked desks without entering a PIN.`
          : `${bName} direct unlock removed. Branch requires configured key/PIN to unlock.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Action Failed',
        description: err.message || 'Could not update direct unlock status.',
      });
    }
  };

  if (isProfileLoading) {
    return <main className="p-6"><p className="text-sm text-muted-foreground">Loading Auditor Control Centre…</p></main>;
  }

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <Card><CardHeader><CardTitle>Auditor access required</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">This workspace is available to accounts assigned the existing admin authentication role.</CardContent>
        </Card>
      </main>
    );
  }

  const pendingApprovals = approvalRequests.filter((item: any) => ['pending', 'submitted', 'under_review'].includes(String(item.status || '').toLowerCase()));
  const submittedSalaries = salaries.filter((item: any) => ['submitted', 'pending', 'in_summary', 'pending_approval', 'under_review', 'awaiting_approval', 'sent_to_admin', 'principal_approved'].includes(String(item.status || '').toLowerCase().replace(/[\s-]+/g, '_')));
  const pendingAdvances = advances.filter((item: any) => ['pending', 'in_summary', 'submitted', 'pending_approval', 'under_review', 'awaiting_approval', 'sent_to_admin', 'principal_approved'].includes(String(item.status || '').toLowerCase().replace(/[\s-]+/g, '_')));
  const visibleApprovals = showAll ? pendingApprovals : pendingApprovals.slice(0, 8);

  const links = [
    { title: 'Accounting Centre', description: 'Inspect 15 financial slides, live derivative balances, and General Ledger.', href: '/dashboard/accounts', icon: Landmark },
    { title: 'Branch approvals', description: 'Review records at the current workflow stage.', href: '/dashboard?tab=approvals', icon: ClipboardCheck },
    { title: 'Salary audit', description: 'Compare payroll submissions and employee records.', href: '/dashboard/reports/salary-audit', icon: Wallet },
    { title: 'Advance review', description: 'Inspect pending advance requests and recoveries.', href: '/dashboard/advances', icon: FileSearch },
  ];

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-8">
      {/* Header Banner */}
      <section className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">Central oversight · Forensic Audit Inspector</p>
          <h1 className="mt-2 text-2xl font-black tracking-tight md:text-3xl">Auditor Control Centre</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Automated accounting inspector for error detection, trial balance discrepancy isolation, and instantaneous dispatch of audit notices to branch desks.
          </p>
        </div>
        <Badge variant="outline" className="w-fit font-bold border-indigo-300 text-indigo-800 bg-indigo-50">
          Accounting Sentinel Active 🟢
        </Badge>
      </section>

      {/* Top Telemetry Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="rounded-2xl border-slate-200 bg-white shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-semibold">Detected Inaccuracies</CardTitle>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className={`text-3xl font-black tabular-nums ${detectedInaccuracies.length > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
              {detectedInaccuracies.length}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Exceptions & audit discrepancies found</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 bg-white shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-semibold">Posting Exceptions</CardTitle>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black tabular-nums text-slate-900">{postingExceptions.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">Server journal posting blocks</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 bg-white shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-semibold">Pending Workflow Items</CardTitle>
            <ClipboardCheck className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black tabular-nums text-slate-900">{pendingApprovals.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">Multi-tier sanction requests</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 bg-white shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-semibold">Payroll to Inspect</CardTitle>
            <Wallet className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-black tabular-nums text-slate-900">{submittedSalaries.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">Submitted branch salary batches</p>
          </CardContent>
        </Card>
      </section>

      {/* ─── FORENSIC ACCOUNTING INSPECTOR & DISCREPANCY DISPATCH TO BRANCH ─── */}
      <Card className="rounded-3xl border-2 border-rose-500/20 bg-white shadow-sm overflow-hidden">
        <CardHeader className="p-6 bg-gradient-to-r from-rose-50/70 via-slate-50 to-amber-50/50 border-b border-rose-100">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xs">
                  <ShieldAlert className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                    Accounting Inspector &amp; Branch Error Reporter
                  </CardTitle>
                  <CardDescription className="text-xs font-semibold text-slate-500">
                    ਲੇਖਾ ਨਿਰੀਖਕ • Scans all transactions, trial balances &amp; posting queues for errors, generating instant notices to branch desks
                  </CardDescription>
                </div>
              </div>
            </div>

            {/* Filter by Branch & Search */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative min-w-[200px]">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={inaccuracySearch}
                  onChange={(e) => setInaccuracySearch(e.target.value)}
                  placeholder="Search inaccuracy or ref..."
                  className="h-8 pl-8 text-xs bg-white rounded-xl border-slate-200"
                />
              </div>

              <select
                value={selectedBranchFilter}
                onChange={(e) => setSelectedBranchFilter(e.target.value)}
                className="h-8 px-2.5 text-xs font-bold bg-white border border-slate-200 rounded-xl focus:outline-none"
              >
                <option value="ALL">All Branches ({detectedInaccuracies.length})</option>
                {branches.map((b: any) => (
                  <option key={b.id || b.branchId} value={b.id || b.branchId}>
                    {b.name || b.schoolName || b.branchId}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredInaccuracies.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="h-12 w-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h4 className="text-base font-black text-slate-900">Zero Accounting Inaccuracies Detected</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                All branch records, server journals, trial balances, and posting queues are in full double-entry equilibrium (`Dr = Cr Balanced`).
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/80 text-slate-600 font-black uppercase text-[10px] border-b">
                  <tr>
                    <th className="p-3.5 pl-6">Severity &amp; Category</th>
                    <th className="p-3.5">Branch Account</th>
                    <th className="p-3.5">Discrepancy Details</th>
                    <th className="p-3.5">Source Ref</th>
                    <th className="p-3.5 text-right">Variance / Amount</th>
                    <th className="p-3.5 pr-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredInaccuracies.map((item) => (
                    <tr key={item.id} className="hover:bg-rose-50/40 transition-colors">
                      <td className="p-3.5 pl-6">
                        <div className="flex items-center gap-2">
                          <Badge
                            className={`font-mono text-[9px] font-black uppercase ${
                              item.severity === 'Critical'
                                ? 'bg-red-600 text-white'
                                : item.severity === 'High'
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-amber-500 text-white'
                            }`}
                          >
                            {item.severity}
                          </Badge>
                          <span className="font-bold text-slate-700">{item.category}</span>
                        </div>
                      </td>
                      <td className="p-3.5 font-bold text-slate-900 flex items-center gap-1.5 mt-1">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        {item.branchName}
                      </td>
                      <td className="p-3.5 max-w-md">
                        <p className="font-black text-slate-900">{item.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{item.description}</p>
                      </td>
                      <td className="p-3.5 font-mono text-[11px] font-bold text-slate-700">
                        {item.sourceRef}
                      </td>
                      <td className="p-3.5 text-right font-mono font-black text-slate-900">
                        {item.amount !== undefined ? `₹${item.amount.toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="p-3.5 pr-6 text-right">
                        <Button
                          size="sm"
                          onClick={() => handleOpenNoticeDialog(item)}
                          className="h-8 rounded-xl font-bold text-xs bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
                        >
                          <Send className="h-3 w-3 mr-1" /> Report to Branch
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ─── BRANCH ADMIN UNLOCK KEY TERMINAL (NOT PREDEFINED • SCOPED PER BRANCH) ─── */}
      <Card className="rounded-3xl border-2 border-indigo-500/20 bg-white shadow-sm overflow-hidden">
        <CardHeader className="p-6 bg-gradient-to-r from-indigo-50/70 via-slate-50 to-amber-50/40 border-b border-indigo-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                  <KeyRound className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
                    Branch Admin Unlock Key Terminal
                  </CardTitle>
                  <CardDescription className="text-xs font-semibold text-slate-500">
                    ਸ਼ਾਖਾ ਅਨਲੌਕ ਕੁੰਜੀ ਟਰਮੀਨਲ • Configure private branch authorization keys for Chart of Accounts &amp; Tally Desk (Not predefined)
                  </CardDescription>
                </div>
              </div>
            </div>
            <Badge variant="outline" className="w-fit font-bold border-indigo-300 text-indigo-800 bg-indigo-50">
              Per-Branch Scoped 🔒
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Key Configuration Editor (Left: 7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Building2 className="h-3.5 w-3.5 text-indigo-600" /> Select Target Branch
                  </Label>
                  <select
                    value={selectedKeyBranchId}
                    onChange={(e) => setSelectedKeyBranchId(e.target.value)}
                    className="w-full h-10 px-3 text-xs font-bold bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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

                {/* Key Status Row */}
                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="font-bold text-slate-600">Active Key Status:</span>
                  <Badge
                    variant="outline"
                    className={`font-bold text-[10px] ${
                      branchUnlockKeys[selectedKeyBranchId]?.unlockKey
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-amber-50 text-amber-800 border-amber-300'
                    }`}
                  >
                    {branchUnlockKeys[selectedKeyBranchId]?.unlockKey
                      ? 'Custom Branch Key Active 🟢'
                      : 'Predefined Global Fallback'}
                  </Badge>
                </div>
              </div>

              {/* Passkey Input & Generator */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Key className="h-3.5 w-3.5 text-slate-500" /> Custom Authorization Passkey / Secret
                  </Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setCustomKeyInput(generateSuggestedBranchKey(selectedBranchDisplayName))}
                    className="h-7 px-2 text-[10px] font-bold rounded-lg border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                  >
                    <Sparkles className="h-3 w-3 mr-1" /> Suggest Strong Key
                  </Button>
                </div>

                <div className="relative">
                  <Input
                    type={showKeySecret ? 'text' : 'password'}
                    value={customKeyInput}
                    onChange={(e) => setCustomKeyInput(e.target.value)}
                    placeholder="Enter private unlock key for this branch..."
                    className="h-10 pr-20 font-mono text-xs rounded-xl border-slate-300"
                  />
                  <div className="absolute right-2 top-2 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowKeySecret(!showKeySecret)}
                      className="p-1 rounded text-slate-400 hover:text-slate-600"
                      title={showKeySecret ? 'Hide secret' : 'Reveal secret'}
                    >
                      {showKeySecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyKey}
                      className="p-1 rounded text-slate-400 hover:text-slate-600"
                      title="Copy key"
                    >
                      {copiedKey ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 leading-relaxed">
                  This custom key is unique to <strong>{selectedBranchDisplayName}</strong>. Staff or auditors unlocking the Chart of Accounts or Tally Desk for this branch will authorize with this exact key.
                </p>
              </div>

              <Button
                type="button"
                onClick={handleSaveBranchKey}
                disabled={isSavingKey || !customKeyInput.trim()}
                className="w-full h-10 rounded-xl font-black text-xs bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs"
              >
                {isSavingKey ? 'Saving & Deploying...' : 'Save & Deploy Custom Unlock Key'}
              </Button>
            </div>

            {/* Live Verification Test Sandbox (Right: 5 cols) */}
            <div className="lg:col-span-5 p-4 rounded-2xl bg-gradient-to-br from-slate-50 to-indigo-50/40 border border-indigo-100 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  <h4 className="text-xs font-black uppercase text-slate-900">
                    Live Key Verification Sandbox
                  </h4>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Test your passkey against this branch&apos;s authorization policy before distributing it to branch staff.
                </p>

                <div className="pt-2 space-y-2">
                  <Input
                    type="password"
                    value={testKeyInput}
                    onChange={(e) => {
                      setTestKeyInput(e.target.value);
                      if (testResult) setTestResult(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleTestKey();
                    }}
                    placeholder="Enter passkey to test..."
                    className="h-9 text-xs font-mono bg-white rounded-xl border-slate-300"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleTestKey}
                    disabled={!testKeyInput.trim()}
                    className="w-full h-8 text-xs font-bold rounded-xl border-indigo-200 text-indigo-900 hover:bg-indigo-50"
                  >
                    Test Passkey Verification
                  </Button>
                </div>

                {testResult && (
                  <div
                    className={`mt-2 p-2.5 rounded-xl border text-xs font-bold leading-relaxed ${
                      testResult.verified
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}
                  >
                    {testResult.text}
                  </div>
                )}
              </div>

              <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-[10px] text-slate-600 space-y-1">
                <p className="font-bold uppercase tracking-wider text-slate-700">Security Guarantee</p>
                <p>• Not predefined: Replaces global hardcoded PINs with branch-owned secrets.</p>
                <p>• Multi-station sync: Automatically synchronizes across all staff and auditor stations.</p>
              </div>
            </div>
          </div>

          {/* Quick Registry Table for All Branches */}
          <div className="space-y-2 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                Network Branches Key Registry ({branches.length} Institutions)
              </h4>
              <div className="relative min-w-[200px]">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <Input
                  value={keyFilterSearch}
                  onChange={(e) => setKeyFilterSearch(e.target.value)}
                  placeholder="Filter branch..."
                  className="h-7 pl-8 text-xs bg-slate-50 rounded-lg border-slate-200"
                />
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-2xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-black uppercase text-[10px] sticky top-0">
                  <tr>
                    <th className="p-2.5 pl-4">Branch Institution</th>
                    <th className="p-2.5">Key Status</th>
                    <th className="p-2.5">Passkey</th>
                    <th className="p-2.5 pr-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {branches
                    .filter((b: any) => {
                      const name = (b.name || b.schoolName || b.branchName || '').toLowerCase();
                      return !keyFilterSearch || name.includes(keyFilterSearch.toLowerCase());
                    })
                    .slice(0, 15)
                    .map((b: any) => {
                      const bId = b.id || b.branchId;
                      const record = branchUnlockKeys[bId];
                      const hasKey = Boolean(record?.unlockKey);
                      const isDirectlyUnlocked = Boolean(record?.isUnlockedDirectly);
                      return (
                        <tr key={bId} className="hover:bg-slate-50/60 transition-colors">
                          <td className="p-2.5 pl-4 font-bold text-slate-900">
                            <div className="flex items-center gap-1.5">
                              <span>{b.name || b.schoolName || b.branchName || bId}</span>
                              {isDirectlyUnlocked && (
                                <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white text-[9px] font-black uppercase px-1.5 py-0">
                                  Unlocked Live 🔓
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="p-2.5">
                            <Badge
                              variant="outline"
                              className={`text-[9px] font-bold ${
                                hasKey
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                  : 'bg-amber-50 text-amber-800 border-amber-300'
                              }`}
                            >
                              {hasKey ? 'Custom Key Active' : 'Default Fallback'}
                            </Badge>
                          </td>
                          <td className="p-2.5 font-mono text-[11px] text-slate-600">
                            {hasKey ? '••••••••' : '(predefined)'}
                          </td>
                          <td className="p-2.5 pr-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant={isDirectlyUnlocked ? 'default' : 'outline'}
                                onClick={() => handleToggleDirectUnlock(bId, isDirectlyUnlocked)}
                                className={`h-6 px-2 text-[10px] font-bold rounded-lg ${
                                  isDirectlyUnlocked
                                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                    : 'border-slate-300 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300'
                                }`}
                                title={isDirectlyUnlocked ? 'Click to re-lock branch remotely' : 'Click to directly unlock branch without PIN'}
                              >
                                {isDirectlyUnlocked ? (
                                  <>
                                    <Unlock className="h-3 w-3 mr-1" /> Re-lock Branch
                                  </>
                                ) : (
                                  <>
                                    <Lock className="h-3 w-3 mr-1" /> Direct Unlock
                                  </>
                                )}
                              </Button>

                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setSelectedKeyBranchId(bId);
                                  window.scrollTo({ top: 400, behavior: 'smooth' });
                                }}
                                className="h-6 px-2 text-[10px] font-bold text-indigo-700 hover:bg-indigo-50 rounded-lg"
                              >
                                Manage Key
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ─── INSTITUTIONAL DATA HEALTH & WORKFLOW RECONCILIATION MONITOR ─── */}
      <Card className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <CardHeader className="p-6 bg-slate-50/80 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-indigo-600" />
                <CardTitle className="text-lg font-black text-slate-900">
                  Institutional Data Health & Workflow Reconciliation
                </CardTitle>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Cross-references branch source records against central approval index to prevent orphaned financial entries.
              </p>
            </div>
            <Badge variant="outline" className="w-fit text-xs font-bold border-indigo-200 text-indigo-700 bg-indigo-50">
              {branchHealthMetrics.filter(b => b.status === 'Healthy').length} of {branchHealthMetrics.length || branches.length} Institutions Healthy
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 font-bold uppercase tracking-wider text-[10px] text-slate-500 border-b">
                <tr>
                  <th className="p-3">Institution / Branch</th>
                  <th className="p-3">Source Payroll Records</th>
                  <th className="p-3">Source Advance Records</th>
                  <th className="p-3">Central Approval Index</th>
                  <th className="p-3">Sync Fidelity</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {branchHealthMetrics.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-muted-foreground">
                      No branch institutional records currently registered.
                    </td>
                  </tr>
                ) : (
                  branchHealthMetrics.map((bh) => (
                    <tr key={bh.branchId} className="hover:bg-slate-50/50">
                      <td className="p-3">
                        <div className="font-bold text-slate-900">{bh.branchName}</div>
                        <div className="font-mono text-[10px] text-slate-400">{bh.branchId}</div>
                      </td>
                      <td className="p-3 font-semibold text-slate-700">{bh.salaryCount}</td>
                      <td className="p-3 font-semibold text-slate-700">{bh.advanceCount}</td>
                      <td className="p-3 font-semibold text-slate-700">{bh.approvalRequestsCount}</td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-20 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={cn(
                                'h-full transition-all',
                                bh.syncPct >= 90 ? 'bg-emerald-500' : bh.syncPct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                              )}
                              style={{ width: `${bh.syncPct}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-800 tabular-nums">{bh.syncPct}%</span>
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px] font-black uppercase px-2 py-0.5 rounded-lg border',
                            bh.status === 'Healthy'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : bh.status === 'Attention'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          )}
                        >
                          {bh.status === 'Healthy' ? 'Synced (Healthy)' : bh.status === 'Attention' ? `${bh.missingWorkflows} Unindexed` : 'Action Required'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Navigation Quick Links */}
      <section className="grid gap-4 lg:grid-cols-2">
        {links.map(({ title, description, href, icon: Icon }) => (
          <Card key={href} className="transition-shadow hover:shadow-md rounded-2xl border-slate-200">
            <CardContent className="flex items-center gap-4 p-5">
              <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-600"><Icon className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1"><h2 className="font-bold text-sm text-slate-900">{title}</h2><p className="mt-1 text-xs text-muted-foreground">{description}</p></div>
              <Link href={href} aria-label={`Open ${title}`} className="rounded-lg p-2 hover:bg-muted"><ArrowRight className="h-4 w-4" /></Link>
            </CardContent>
          </Card>
        ))}
      </section>

      {/* Pending Approval Queue */}
      <Card className="rounded-2xl border-slate-200">
        <CardHeader className="flex flex-row items-center justify-between gap-3 p-5 border-b">
          <div>
            <CardTitle className="text-base font-black">Pending Approval Queue</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">Central ledger submissions requiring multi-tier Auditor and Executive review.</p>
          </div>
          <button type="button" onClick={() => setShowAll(value => !value)} className="text-xs font-bold text-indigo-600 hover:underline">
            {showAll ? 'Show fewer' : 'Show all'}
          </button>
        </CardHeader>
        <CardContent className="p-5">
          {visibleApprovals.length === 0 ? (
            <div className="flex items-center gap-3 rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
              <AlertTriangle className="h-5 w-5 shrink-0" />No pending items are present in the currently loaded approval data.
            </div>
          ) : (
            <div className="space-y-2">
              {visibleApprovals.map((item: any, index: number) => (
                <div key={String(item.id || item.requestId || index)} className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold text-xs text-slate-900">{String(item.title || item.type || item.module || 'Approval request')}</p>
                    <p className="text-[11px] text-muted-foreground">{[item.branchName || item.branchId, item.createdByName || item.createdBy, item.reference || item.id].filter(Boolean).join(' · ') || 'Branch/reference details not provided in loaded record'}</p>
                  </div>
                  <Badge variant="secondary" className="font-bold text-[10px] w-fit">{String(item.status || 'Unknown')}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* DISPATCH AUDIT DISCREPANCY NOTICE DIALOG */}
      <Dialog open={Boolean(noticeTarget)} onOpenChange={(open) => !open && setNoticeTarget(null)}>
        <DialogContent className="max-w-lg rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black text-slate-900 flex items-center gap-2">
              <Send className="h-5 w-5 text-rose-600" /> Dispatch Audit Inaccuracy Notice
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Transmit official discrepancy report and corrective directive directly to {noticeTarget?.branchName}.
            </DialogDescription>
          </DialogHeader>

          {noticeTarget && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-600">Target Branch:</span>
                  <span className="font-black text-slate-900">{noticeTarget.branchName}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-600">Category:</span>
                  <Badge variant="outline" className="text-[10px] font-bold">{noticeTarget.category}</Badge>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-600">Reference:</span>
                  <span className="font-mono text-slate-800">{noticeTarget.sourceRef}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Notice Subject</Label>
                <Input
                  value={noticeSubject}
                  onChange={(e) => setNoticeSubject(e.target.value)}
                  className="h-9 rounded-xl text-xs font-semibold"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-700">Official Auditor Directive / Remarks</Label>
                <textarea
                  value={noticeRemarks}
                  onChange={(e) => setNoticeRemarks(e.target.value)}
                  rows={6}
                  className="w-full rounded-2xl border border-slate-200 p-3 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setNoticeTarget(null)}
              className="rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleExecuteDispatchNotice}
              disabled={isDispatchingNotice || !noticeRemarks.trim()}
              className="rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
            >
              {isDispatchingNotice ? 'Dispatching...' : 'Dispatch Notice to Branch Inbox'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
