'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { useToast } from '@/hooks/use-toast';
import { doc, updateDoc } from 'firebase/firestore';
import { format } from 'date-fns';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  XCircle,
  RotateCcw,
  Building2,
  Filter,
  Search,
  Wallet,
  ShoppingCart,
  CalendarDays,
  FileText,
  UserCheck,
  Layers,
  ArrowRight,
  ChevronRight,
  TrendingUp,
  AlertCircle,
  Download,
  Eye,
  Check,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { ApprovalRequest, WorkflowDefinition, UserProfile, Branch } from '@/lib/types';
import Link from 'next/link';

type ModuleFilter = 'All' | 'Advance' | 'Procurement' | 'Leave' | 'Salary' | 'Expenditure';

export function AdminMultiBranchApprovalsHub() {
  const {
    approvalRequests,
    workflowDefinitions,
    processApprovalAction,
    deleteApprovalRequest,
    branches,
    safeNonAdminUsers,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    currentUser,
    currentUserProfile,
    salaries,
    employees,
    advances,
    expenses,
    purchaseOrders,
    leaveRequests,
    updateSalaryStatus,
    updateAdvance,
    updateExpenseStatus,
  } = useData();

  const db = useFirestore();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = React.useState<string>('my_queue');
  const [selectedModule, setSelectedModule] = React.useState<ModuleFilter>('All');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [branchFilter, setBranchFilter] = React.useState<string>('all');

  // Dialog state for approval/rejection comments
  const [actionModal, setActionModal] = React.useState<{
    open: boolean;
    request: ApprovalRequest | null;
    action: 'Approved' | 'Rejected' | 'Sent Back';
    comments: string;
  }>({
    open: false,
    request: null,
    action: 'Approved',
    comments: '',
  });

  const [isProcessing, setIsProcessing] = React.useState(false);
  const branchAccounts = React.useMemo(() => {
    const merged = new Map<string, any>();
    (branches || []).forEach((branch: any) => {
      const id = String(branch.id || branch.branchId || branch.contactEmail || '').trim();
      if (!id) return;
      merged.set(id, {
        uid: id,
        id,
        branchId: branch.branchId || id,
        branchCode: branch.branchCode || branch.code,
        displayName: branch.branchName || branch.name || branch.contactEmail || id,
        name: branch.branchName || branch.name || id,
        email: branch.contactEmail,
      });
    });

    (safeNonAdminUsers || [])
      .filter((account: any) => {
        const role = String(account.role || account.systemRole || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
        const email = String(account.email || '').toLowerCase();
        return ['branch', 'branch_manager', 'branch_head', 'branch_admin'].includes(role) || email.includes('babaajapalsingh');
      })
      .forEach((account: any) => {
        const id = String(account.uid || account.id || account.branchId || account.email || '').trim();
        if (!id) return;
        const existing = merged.get(id) || {};
        merged.set(id, {
          ...existing,
          ...account,
          uid: id,
          displayName: existing.displayName || account.branchName || account.displayName || account.name || account.email || id,
        });
      });

    return Array.from(merged.values()).sort((a, b) =>
      String(a.displayName || a.name || a.email || a.uid).localeCompare(
        String(b.displayName || b.name || b.email || b.uid)
      )
    );
  }, [branches, safeNonAdminUsers]);

  // Helper map for branch names
  const branchNameMap = React.useMemo(() => {
    const map = new Map<string, string>();
    (branches || []).forEach(b => {
      const name = b.branchName || b.id;
      map.set(b.id, name);
      if (b.branchId) map.set(b.branchId, name);
    });
    branchAccounts.forEach(u => {
      const name = u.displayName || u.email || u.uid;
      map.set(u.uid, name);
      if (u.branchId) map.set(u.branchId, name);
      if (u.branchCode) map.set(u.branchCode, name);
      if (u.email) map.set(u.email, name);
    });
    const babaLabel = 'Baba Ajapal Singh Khalsa Public School, Nabha';
    map.set('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2', babaLabel);
    map.set('babaajapalsingh@gmail.com', babaLabel);
    map.set('babaajapalsingh@gamil.com', babaLabel);
    map.set('babaajapalsingh-branch-uid', babaLabel);
    map.set('baba-ajapal-singh-01', babaLabel);
    return map;
  }, [branches, branchAccounts]);

  const getBranchLabel = React.useCallback((branchId?: string) => {
    if (!branchId) return 'Institutional Central';
    return branchNameMap.get(branchId) || branchId;
  }, [branchNameMap]);

  // Unify formal approvalRequests with branch-submitted operational records (Salaries, Advances, Expenses)
  // so that records submitted by branches are immediately visible and actionable in Admin / Auditor hub
  const allRequests = React.useMemo(() => {
    const formalList = approvalRequests || [];
    const synthesized: ApprovalRequest[] = [];

    // Helper set of already linked reference IDs to prevent duplicate listing
    const registeredRefIds = new Set<string>();
    const seenRequestKeys = new Set<string>();
    const uniqueFormalList: ApprovalRequest[] = [];

    formalList.forEach(r => {
      const dedupKey = `${r.module || ''}::${r.referenceId || r.id}::${Number(r.amount) || ''}::${r.branchId || ''}`;
      if (!seenRequestKeys.has(dedupKey) && !seenRequestKeys.has(r.id)) {
        seenRequestKeys.add(dedupKey);
        seenRequestKeys.add(r.id);
        uniqueFormalList.push(r);
      }
      if (r.referenceId) registeredRefIds.add(r.referenceId);
      if ((r as any).sourceId) registeredRefIds.add((r as any).sourceId);
    });

    // 1. Synthesize submitted salaries
    (salaries || []).forEach(s => {
      const salStatus = String(s.status || (s as any).approvalStatus || '').toLowerCase().trim();
      if ((salStatus === 'submitted' || salStatus === 'review' || salStatus === 'under_review') && !registeredRefIds.has(s.id)) {
        registeredRefIds.add(s.id);
        const emp = (employees || []).find((e: any) => e.id === s.employeeId);
        const empName = emp?.name || (s as any).employeeName || (s as any).staffName || 'Staff Member';
        const empBranch = s.branchId || emp?.branchId || (s as any).createdBy || 'babaajapalsingh@gmail.com';
        synthesized.push({
          id: `syn-sal-${s.id}`,
          referenceId: s.id,
          module: 'Salary',
          branchId: empBranch,
          amount: Number(s.netSalary || s.netPayable || 0),
          requestedBy: (s as any).createdBy || empBranch || 'Branch',
          requestedByName: (s as any).createdByName || empName,
          status: 'Pending',
          approvalStage: 'admin',
          currentStepIndex: 1,
          referenceTitle: `Salary Batch: ${empName} (${(s as any).month || (s as any).monthName || ''} ${(s as any).year || ''})`,
          createdAt: (s as any).createdAt || (s as any).updatedAt || new Date().toISOString(),
          updatedAt: (s as any).updatedAt || new Date().toISOString(),
          history: [],
          isSynthesized: true,
          sourceType: 'salary',
        } as any);
      }
    });

    // 2. Synthesize submitted advances
    (advances || []).forEach(a => {
      const aStatus = String(a.status || '').toLowerCase().trim();
      if ((aStatus === 'in_summary' || aStatus === 'pending' || aStatus === 'submitted') && !registeredRefIds.has(a.id)) {
        registeredRefIds.add(a.id);
        const advBranch = a.branchId || (a as any).userId || (a as any).createdBy || 'babaajapalsingh@gmail.com';
        synthesized.push({
          id: `syn-adv-${a.id}`,
          referenceId: a.id,
          module: 'Advance',
          branchId: advBranch,
          amount: Number(a.amount || 0),
          requestedBy: (a as any).userId || (a as any).createdBy || advBranch || 'Branch',
          requestedByName: (a as any).partyName || (a as any).requestedByName || 'Branch Custodian',
          status: 'Pending',
          approvalStage: 'admin',
          currentStepIndex: 1,
          referenceTitle: `Advance Requisition: ${(a as any).partyName || (a as any).description || (a as any).budget || 'Operational Advance'}`,
          createdAt: (a as any).date || (a as any).createdAt || new Date().toISOString(),
          updatedAt: (a as any).updatedAt || new Date().toISOString(),
          history: [],
          isSynthesized: true,
          sourceType: 'advance',
        } as any);
      }
    });

    // 3. Synthesize pending branch expenses/bills
    (expenses || []).forEach(e => {
      const eStatus = String(e.status || '').toLowerCase().trim();
      const isAlreadyCovered = registeredRefIds.has(e.id) ||
        (Array.isArray((e as any).billIds) && (e as any).billIds.some((bId: string) => registeredRefIds.has(bId)));
      if (!isAlreadyCovered && (eStatus === 'pending' || eStatus === 'with auditor' || eStatus === 'submitted')) {
        registeredRefIds.add(e.id);
        if (Array.isArray((e as any).billIds)) {
          (e as any).billIds.forEach((bId: string) => registeredRefIds.add(bId));
        }
        const expBranch = (e as any).branchId || (e as any).userId || (e as any).createdBy || 'babaajapalsingh@gmail.com';
        synthesized.push({
          id: `syn-exp-${e.id}`,
          referenceId: e.id,
          module: 'Expenditure',
          branchId: expBranch,
          amount: Number(e.amount || 0),
          requestedBy: (e as any).userId || (e as any).createdBy || expBranch || 'Branch',
          requestedByName: (e as any).partyName || (e as any).vendor || 'Branch Vendor/Staff',
          status: 'Pending',
          approvalStage: 'admin',
          currentStepIndex: 1,
          referenceTitle: `Bill/Expense: ${(e as any).description || (e as any).billNo || (e as any).title || 'Voucher Item'}`,
          createdAt: (e as any).date || (e as any).createdAt || new Date().toISOString(),
          updatedAt: (e as any).updatedAt || new Date().toISOString(),
          history: [],
          isSynthesized: true,
          sourceType: 'expense',
        } as any);
      }
    });

    return [...uniqueFormalList, ...synthesized];
  }, [approvalRequests, salaries, advances, expenses]);

  // Canonical Status Categorization
  const myQueueRequests = React.useMemo(() => {
    return allRequests.filter(r => {
      const status = String(r.status || '').toLowerCase();
      const stage = String((r as any).currentStage || (r as any).approvalStage || '').toLowerCase();
      // Admin/Auditor queue receives:
      // - status pending_auditor or stage admin/pending_admin
      // - pending status where stage is not awaiting Secretary
      // - branch-submitted records directly ready for audit sanction
      return (
        status === 'pending_auditor' ||
        stage === 'admin' ||
        stage === 'pending_admin' ||
        stage === 'auditor' ||
        (status === 'pending' && !stage.startsWith('pending_secretary') && stage !== 'secretary_education') ||
        (status === 'submitted')
      );
    });
  }, [allRequests]);

  const pendingInstitutionRequests = React.useMemo(() => {
    return allRequests.filter(r => {
      const status = String(r.status || '').toLowerCase();
      const stage = String((r as any).currentStage || (r as any).approvalStage || '').toLowerCase();
      return status === 'pending_branch_review' || status === 'pending_principal' || stage === 'pending_principal' || (status === 'pending' && stage === 'principal');
    });
  }, [allRequests]);

  const pendingSecretaryRequests = React.useMemo(() => {
    return allRequests.filter(r => {
      const status = String(r.status || '').toLowerCase();
      const stage = String((r as any).currentStage || (r as any).approvalStage || '').toLowerCase();
      return status === 'pending_secretary' || stage === 'pending_secretary_education' || (status === 'pending' && stage === 'secretary_education');
    });
  }, [allRequests]);

  const approvedUnpaidRequests = React.useMemo(() => {
    return allRequests.filter(r => {
      const status = String(r.status || '').toLowerCase();
      const disb = String((r as any).disbursementStatus || '').toLowerCase();
      return (status === 'approved' || status === 'branch_approved') &&
        (!disb || disb === 'unpaid' || disb === 'pending');
    });
  }, [allRequests]);

  const disbursementRequests = React.useMemo(() => {
    return allRequests.filter(r => {
      const disb = String((r as any).disbursementStatus || '').toLowerCase();
      return disb === 'partially_disbursed' || disb === 'disbursement_verified' || disb === 'verified';
    });
  }, [allRequests]);

  const accountingRequests = React.useMemo(() => {
    return allRequests.filter(r => {
      const acct = String((r as any).accountingStatus || '').toLowerCase();
      return acct === 'posted' || acct === 'reconciled' || acct === 'accounting_pending' || !!(r as any).postedToTally;
    });
  }, [allRequests]);

  const returnedRejectedRequests = React.useMemo(() => {
    return allRequests.filter(r => {
      const status = String(r.status || '').toLowerCase();
      return status === 'rejected' || status === 'returned_for_correction' || status === 'sent back';
    });
  }, [allRequests]);

  const pendingRequests = myQueueRequests;
  const approvedRequests = React.useMemo(() => {
    return allRequests.filter(r => String(r.status || '').toLowerCase() === 'approved');
  }, [allRequests]);

  // Generic filter for request lists
  const filterRequestList = React.useCallback((items: ApprovalRequest[]) => {
    return items.filter(req => {
      const matchMod = selectedModule === 'All' || req.module === selectedModule;
      const selectedBranch = branchAccounts.find((branch: any) => branch.uid === branchFilter);
      const selectedRegistryBranch = (branches || []).find((b: any) => b.id === branchFilter || b.branchId === branchFilter);
      const selectedBranchKeys = new Set([
        branchFilter,
        selectedBranch?.branchId,
        selectedBranch?.branchCode,
        selectedBranch?.email,
        selectedBranch?.uid,
        selectedRegistryBranch?.id,
        selectedRegistryBranch?.branchId,
        selectedRegistryBranch?.branchCode,
        selectedRegistryBranch?.contactEmail,
      ].filter(Boolean));

      if (branchFilter === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || String(branchFilter).includes('babaajapal') || selectedBranch?.email?.includes('babaajapal')) {
        selectedBranchKeys.add('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2');
        selectedBranchKeys.add('babaajapalsingh@gmail.com');
        selectedBranchKeys.add('babaajapalsingh@gamil.com');
        selectedBranchKeys.add('babaajapalsingh-branch-uid');
        selectedBranchKeys.add('baba-ajapal-singh-01');
      }

      const matchBranch = branchFilter === 'all' || selectedBranchKeys.has(req.branchId);
      const q = searchQuery.toLowerCase();
      const matchSearch =
        !q ||
        req.referenceTitle?.toLowerCase().includes(q) ||
        req.referenceId?.toLowerCase().includes(q) ||
        req.requestedByName?.toLowerCase().includes(q) ||
        getBranchLabel(req.branchId).toLowerCase().includes(q);

      return matchMod && matchBranch && matchSearch;
    });
  }, [selectedModule, branchFilter, searchQuery, getBranchLabel, branchAccounts, branches]);

  const filteredMyQueue = React.useMemo(() => filterRequestList(myQueueRequests), [filterRequestList, myQueueRequests]);
  const filteredPendingInstitutions = React.useMemo(() => filterRequestList(pendingInstitutionRequests), [filterRequestList, pendingInstitutionRequests]);
  const filteredPendingSecretary = React.useMemo(() => filterRequestList(pendingSecretaryRequests), [filterRequestList, pendingSecretaryRequests]);
  const filteredApprovedUnpaid = React.useMemo(() => filterRequestList(approvedUnpaidRequests), [filterRequestList, approvedUnpaidRequests]);
  const filteredDisbursement = React.useMemo(() => filterRequestList(disbursementRequests), [filterRequestList, disbursementRequests]);
  const filteredAccounting = React.useMemo(() => filterRequestList(accountingRequests), [filterRequestList, accountingRequests]);
  const filteredReturnedRejected = React.useMemo(() => filterRequestList(returnedRejectedRequests), [filterRequestList, returnedRejectedRequests]);
  const filteredPending = filteredMyQueue;

  // Aggregate stats across all branches
  const totalPendingAmount = React.useMemo(() => {
    return filteredPending.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  }, [filteredPending]);

  const distinctBranchesWithPending = React.useMemo(() => {
    const set = new Set<string>();
    filteredPending.forEach(r => {
      if (r.branchId) set.add(r.branchId);
    });
    return set.size;
  }, [filteredPending]);

  // Module counts
  const moduleBreakdown = React.useMemo(() => {
    const counts: Record<string, number> = {
      Advance: 0,
      Procurement: 0,
      Expenditure: 0,
      Salary: 0,
      Leave: 0,
    };
    pendingRequests.forEach(r => {
      if (counts[r.module] !== undefined) {
        counts[r.module]++;
      }
    });
    return counts;
  }, [pendingRequests]);

  // Open action modal
  const openActionDialog = (request: ApprovalRequest, action: 'Approved' | 'Rejected' | 'Sent Back') => {
    setActionModal({
      open: true,
      request,
      action,
      comments: action === 'Approved' ? 'Verified and sanctioned per SGPC governance guidelines.' : '',
    });
  };

  const handleExecuteAction = async () => {
    if (!actionModal.request) return;
    const req = actionModal.request;
    setIsProcessing(true);
    try {
      const isSyn = (req as any).isSynthesized;
      const refId = req.referenceId;
      const bId = req.branchId;

      if (isSyn) {
        // Direct operational record handling
        if (req.module === 'Salary' && refId) {
          const nextStatus = actionModal.action === 'Approved' ? 'approved' : actionModal.action === 'Rejected' ? 'rejected' : 'review';
          await updateSalaryStatus(refId, nextStatus as any);
        } else if (req.module === 'Advance' && refId && bId) {
          const nextStatus = actionModal.action === 'Approved' ? 'Approved' : actionModal.action === 'Rejected' ? 'Rejected' : 'Draft';
          await updateAdvance(refId, bId, { status: nextStatus, remarks: actionModal.comments });
        } else if (req.module === 'Expenditure' && refId && bId) {
          const nextStatus = actionModal.action === 'Approved' ? 'Approved' : actionModal.action === 'Rejected' ? 'Rejected' : 'Draft';
          await updateExpenseStatus(refId, bId, nextStatus, actionModal.comments);
        }
      } else {
        await processApprovalAction(req.id, actionModal.action, actionModal.comments);
      }

      toast({
        title: `Sanction Updated: ${actionModal.action}`,
        description: `Request "${req.referenceTitle}" has been processed.`,
      });
      setActionModal(prev => ({ ...prev, open: false, request: null }));
    } catch (err: any) {
      toast({
        title: 'Action Failed',
        description: err?.message || 'Could not process sanction action.',
        variant: 'destructive',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const moduleColors: Record<string, { bg: string; text: string; border: string; icon: React.ElementType }> = {
    Advance: { bg: 'bg-teal-50 dark:bg-teal-950/40', text: 'text-teal-700 dark:text-teal-300', border: 'border-teal-200 dark:border-teal-800', icon: Wallet },
    Procurement: { bg: 'bg-purple-50 dark:bg-purple-950/40', text: 'text-purple-700 dark:text-purple-300', border: 'border-purple-200 dark:border-purple-800', icon: ShoppingCart },
    Expenditure: { bg: 'bg-amber-50 dark:bg-amber-950/40', text: 'text-amber-700 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-800', icon: FileText },
    Salary: { bg: 'bg-emerald-50 dark:bg-emerald-950/40', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-800', icon: UserCheck },
    Leave: { bg: 'bg-sky-50 dark:bg-sky-950/40', text: 'text-sky-700 dark:text-sky-300', border: 'border-sky-200 dark:border-sky-800', icon: CalendarDays },
  };

  return (
    <div className="space-y-6">
      {/* Executive Hero Banner & KPI Ribbon */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-6 md:p-8 shadow-2xl border border-white/10">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <ShieldCheck className="h-64 w-64 text-white" />
        </div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-[10px] md:text-xs font-black uppercase tracking-wider text-indigo-300">
              <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-400" />
              Central Multi-Branch Sanction Command
            </div>
            <h2 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-tight text-white">
              Institutional Approvals & Cross-Branch Oversight
            </h2>
            <p className="text-xs md:text-sm text-slate-300 leading-relaxed font-medium">
              Review, sanction, and audit high-value requisitions, salary batches, advances, and procurements submitted across all active SGPC branches in real time.
            </p>
          </div>

          {/* Quick Branch Scope Indicator / Switcher */}
          <div className="bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/15 flex flex-col gap-2 shrink-0 min-w-[260px]">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Current Scope Filter</span>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-white truncate">
                {selectedUserIdForAdmin ? getBranchLabel(selectedUserIdForAdmin) : 'Consolidated View (All Branches)'}
              </span>
              {selectedUserIdForAdmin && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedUserIdForAdmin(null)}
                  className="h-7 px-2 text-[10px] font-bold text-amber-300 hover:text-white hover:bg-white/10"
                >
                  Clear Scope
                </Button>
              )}
            </div>
            <p className="text-[10px] text-slate-400">
              {selectedUserIdForAdmin
                ? 'Filtered to selected branch. Click Clear Scope to view all branches globally.'
                : 'Showing all live branch requests in a single aggregated desk.'}
            </p>
          </div>
        </div>

        {/* Live Executive KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mt-6 pt-6 border-t border-white/10">
          <div className="bg-white/5 backdrop-blur-sm p-4 rounded-2xl border border-white/5">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span>Pending Sanctions</span>
              <Clock className="h-4 w-4 text-amber-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black text-amber-300 mt-1">
              {filteredPending.length}
            </div>
            <span className="text-[10px] text-slate-400 font-medium">Across {distinctBranchesWithPending} branch(es)</span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm p-4 rounded-2xl border border-white/5">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span>Total Sanction Value</span>
              <Wallet className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black text-emerald-300 mt-1 truncate">
              ₹{totalPendingAmount.toLocaleString('en-IN')}
            </div>
            <span className="text-[10px] text-slate-400 font-medium">Awaiting disbursement clearance</span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm p-4 rounded-2xl border border-white/5">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span>Cleared Historical</span>
              <CheckCircle2 className="h-4 w-4 text-sky-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black text-sky-300 mt-1">
              {approvedRequests.length}
            </div>
            <span className="text-[10px] text-slate-400 font-medium">Audited & approved orders</span>
          </div>

          <div className="bg-white/5 backdrop-blur-sm p-4 rounded-2xl border border-white/5">
            <div className="flex items-center justify-between text-slate-400 text-xs">
              <span>Configured Rules</span>
              <Layers className="h-4 w-4 text-purple-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black text-purple-300 mt-1">
              {workflowDefinitions?.length || 0}
            </div>
            <span className="text-[10px] text-slate-400 font-medium">Tiered sanction policies</span>
          </div>
        </div>
      </div>

      {/* Main Command Workspace */}
      <Tabs value={activeTab} onValueChange={(val: any) => setActiveTab(val)} className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md p-2 rounded-2xl border shadow-sm">
          <TabsList className="bg-slate-100 dark:bg-slate-800/80 p-1 rounded-xl h-auto flex flex-wrap gap-1">
            <TabsTrigger value="my_queue" className="gap-2 text-xs font-bold rounded-lg py-2">
              <Clock className="h-3.5 w-3.5 text-amber-500" />
              My Approval Queue ({filteredMyQueue.length})
            </TabsTrigger>
            <TabsTrigger value="pending_institutions" className="gap-2 text-xs font-bold rounded-lg py-2">
              <Building2 className="h-3.5 w-3.5 text-blue-500" />
              Pending at Institutions ({filteredPendingInstitutions.length})
            </TabsTrigger>
            <TabsTrigger value="pending_secretary" className="gap-2 text-xs font-bold rounded-lg py-2">
              <ShieldCheck className="h-3.5 w-3.5 text-purple-500" />
              Pending at Secretary ({filteredPendingSecretary.length})
            </TabsTrigger>
            <TabsTrigger value="approved_unpaid" className="gap-2 text-xs font-bold rounded-lg py-2">
              <Wallet className="h-3.5 w-3.5 text-emerald-500" />
              Approved – Unpaid ({filteredApprovedUnpaid.length})
            </TabsTrigger>
            <TabsTrigger value="disbursement" className="gap-2 text-xs font-bold rounded-lg py-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-teal-500" />
              Disbursement Verification ({filteredDisbursement.length})
            </TabsTrigger>
            <TabsTrigger value="accounting" className="gap-2 text-xs font-bold rounded-lg py-2">
              <Layers className="h-3.5 w-3.5 text-indigo-500" />
              Accounting & Reconciliation ({filteredAccounting.length})
            </TabsTrigger>
            <TabsTrigger value="returned_rejected" className="gap-2 text-xs font-bold rounded-lg py-2">
              <XCircle className="h-3.5 w-3.5 text-rose-500" />
              Returned & Rejected ({filteredReturnedRejected.length})
            </TabsTrigger>
            <TabsTrigger value="history" className="gap-2 text-xs font-bold rounded-lg py-2">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
              Complete Audit History ({approvedRequests.length})
            </TabsTrigger>
            <TabsTrigger value="source_records" className="gap-2 text-xs font-bold rounded-lg py-2">
              <FileText className="h-3.5 w-3.5" />
              Salary & Advance Source Records
            </TabsTrigger>
            <TabsTrigger value="cross_branch" className="gap-2 text-xs font-bold rounded-lg py-2">
              <Building2 className="h-3.5 w-3.5 text-indigo-500" />
              All Branches Overview
            </TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="gap-1.5 text-xs font-bold rounded-xl h-9">
              <Link href="/dashboard/workflows">
                <Layers className="h-3.5 w-3.5" />
                Configure Approval Policies
              </Link>
            </Button>
          </div>
        </div>

        {/* Source records remain visible even if the branch has not yet generated
            an approval_requests document. Never allow a source record to bypass
            the existing staged approval workflow. */}
        <TabsContent value="source_records" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Institutional salary and advance submissions</CardTitle>
              <CardDescription>
                Direct view of existing branch records. An absent workflow reference is
                flagged for investigation, not treated as authorization to approve.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border p-3"><div className="text-xs text-muted-foreground">Salary records loaded</div><div className="text-2xl font-bold">{salaries.length}</div></div>
                <div className="rounded-lg border p-3"><div className="text-xs text-muted-foreground">Advance records loaded</div><div className="text-2xl font-bold">{advances.length}</div></div>
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Source</TableHead><TableHead>Branch</TableHead><TableHead>Reference</TableHead><TableHead>Status</TableHead><TableHead>Approval workflow</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {[
                      ...salaries.map((r: any) => ({ ...r, sourceType: 'Salary' })),
                      ...advances.map((r: any) => ({ ...r, sourceType: 'Advance' })),
                    ].filter((r: any) => {
                      if (branchFilter === 'all') return true;
                      const selectedBranch = branchAccounts.find((b: any) => b.uid === branchFilter);
                      const selectedRegistryBranch = (branches || []).find((b: any) => b.id === branchFilter || b.branchId === branchFilter);
                      const selectedKeys = new Set([
                        branchFilter,
                        selectedBranch?.branchId,
                        selectedBranch?.branchCode,
                        selectedBranch?.email,
                        selectedBranch?.uid,
                        selectedRegistryBranch?.id,
                        selectedRegistryBranch?.branchId,
                        selectedRegistryBranch?.branchCode,
                        selectedRegistryBranch?.contactEmail,
                      ].filter(Boolean));
                      if (branchFilter === 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2' || String(branchFilter).includes('babaajapal') || selectedBranch?.email?.includes('babaajapal')) {
                        selectedKeys.add('YoRUUJ06Y8gtoi4HhnyLHUWjY7o2');
                        selectedKeys.add('babaajapalsingh@gmail.com');
                        selectedKeys.add('babaajapalsingh@gamil.com');
                        selectedKeys.add('babaajapalsingh-branch-uid');
                        selectedKeys.add('baba-ajapal-singh-01');
                      }
                      return selectedKeys.has(r.branchId);
                    })
                      .slice(0, 200).map((r: any, index: number) => {
                        const linked = allRequests.filter((request: any) =>
                          request.branchId === r.branchId &&
                          (request.referenceId === r.id || request.referenceId === r.batchId ||
                            request.sourceId === r.id || request.relatedId === r.id)
                        );
                        return <TableRow key={r.sourceType + '-' + (r.id || index)}>
                          <TableCell>{r.sourceType}</TableCell>
                          <TableCell>{getBranchLabel(r.branchId)}</TableCell>
                          <TableCell>{r.referenceNumber || r.batchId || r.id || 'Not recorded'}</TableCell>
                          <TableCell><Badge variant="outline">{r.status || 'Not recorded'}</Badge></TableCell>
                          <TableCell>{linked.length ? linked.map((req: any) => req.status + ' (' + (req.approvalStage || 'legacy') + ')').join(', ') : <span className="text-amber-700">No matching workflow reference</span>}</TableCell>
                        </TableRow>;
                      })}
                  </TableBody>
                </Table>
              </div>
              <p className="text-xs text-muted-foreground">This view reports only records successfully loaded from Firestore. Missing branch data or denied queries must be investigated at the data-source and security-rule level. Approval actions remain in the Pending Queue.</p>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Helper filter toolbar for all workflow tabs */}
        {(() => {
          const filterToolbar = (
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border shadow-sm">
              <div className="flex items-center gap-1.5 flex-wrap">
                {(['All', 'Advance', 'Procurement', 'Expenditure', 'Salary', 'Leave'] as ModuleFilter[]).map((mod) => {
                  const count = mod === 'All' ? allRequests.length : (allRequests.filter(r => r.module === mod).length);
                  const isSelected = selectedModule === mod;
                  return (
                    <Button
                      key={mod}
                      size="sm"
                      variant={isSelected ? 'default' : 'outline'}
                      onClick={() => setSelectedModule(mod)}
                      className={cn(
                        'rounded-xl text-xs font-bold h-8 transition-all',
                        isSelected ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      )}
                    >
                      {mod} {count > 0 && <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">{count}</span>}
                    </Button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <Select value={branchFilter} onValueChange={setBranchFilter}>
                  <SelectTrigger className="w-[180px] h-9 text-xs rounded-xl font-bold bg-slate-50 dark:bg-slate-800 border">
                    <SelectValue placeholder="All Branches" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Branches</SelectItem>
                    {branchAccounts.map((b: any) => (
                      <SelectItem key={b.uid} value={b.uid}>
                        {b.displayName || b.name || b.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <div className="relative w-full sm:w-56">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search reference, title..."
                    className="pl-8 text-xs h-9 rounded-xl font-medium bg-slate-50 dark:bg-slate-800 border"
                  />
                </div>
              </div>
            </div>
          );

          const renderItemsList = (items: ApprovalRequest[], emptyMsg: string, canSanction: boolean) => (
            <div className="space-y-4">
              {filterToolbar}
              {items.length === 0 ? (
                <Card className="rounded-3xl border-dashed border-2 p-12 text-center bg-slate-50/50 dark:bg-slate-900/50">
                  <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto mb-3 opacity-60" />
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Queue Cleared</h3>
                  <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">{emptyMsg}</p>
                </Card>
              ) : (
                <div className="space-y-3">
                  {items.map((req) => {
                    const def = workflowDefinitions?.find(w => w.module === req.module && w.isActive);
                    const totalSteps = def?.steps.length || 3;
                    const currentStep = (req.currentStepIndex || 0) + 1;
                    const currentRole = def?.steps[req.currentStepIndex || 0]?.role || req.status || 'Reviewing Authority';
                    const modStyle = moduleColors[req.module] || moduleColors.Advance;
                    const ModIcon = modStyle.icon;
                    const branchLabel = getBranchLabel(req.branchId);

                    return (
                      <Card
                        key={req.id}
                        className="rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow-md transition-all overflow-hidden bg-white dark:bg-slate-900"
                      >
                        <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="space-y-2 flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Badge className={cn('text-[10px] font-black uppercase px-2 py-0.5 rounded-lg border gap-1', modStyle.bg, modStyle.text, modStyle.border)}>
                                <ModIcon className="h-3 w-3" />
                                {req.module}
                              </Badge>
                              <Badge variant="outline" className="text-[10px] font-bold rounded-lg border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 gap-1">
                                <Building2 className="h-3 w-3 text-indigo-500" />
                                {branchLabel}
                              </Badge>
                              <span className="font-mono text-[10px] text-muted-foreground font-semibold">Ref: {req.referenceId}</span>
                              <span className="text-[10px] text-muted-foreground">• {format(new Date(req.createdAt), 'dd MMM yyyy, hh:mm a')}</span>
                              <Badge variant="secondary" className="text-[10px] font-bold">{req.status}</Badge>
                            </div>
                            <div>
                              <h4 className="text-base font-black text-slate-900 dark:text-slate-50 tracking-tight leading-snug">{req.referenceTitle}</h4>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                Initiated by: <span className="font-semibold text-slate-700 dark:text-slate-300">{req.requestedByName}</span>
                              </p>
                            </div>
                            <div className="flex items-center gap-2 pt-1 max-w-md">
                              <span className="text-[10px] font-bold uppercase text-slate-500 shrink-0">Stage:</span>
                              <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0 truncate max-w-[200px]">{currentRole}</span>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-3 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                            <div className="text-left lg:text-right">
                              <span className="text-[10px] font-black uppercase text-muted-foreground tracking-wider block">Sanction Amount</span>
                              <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-slate-100 font-mono">₹{Number(req.amount || 0).toLocaleString('en-IN')}</span>
                            </div>

                            {canSanction ? (
                              <div className="flex items-center gap-2 flex-wrap">
                                <Button size="sm" variant="outline" onClick={() => openActionDialog(req, 'Rejected')} className="h-8 px-2.5 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl border-rose-200">
                                  <XCircle className="h-3.5 w-3.5 mr-1" />Reject
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => openActionDialog(req, 'Sent Back')} className="h-8 px-2.5 text-xs font-bold text-amber-700 hover:text-amber-800 hover:bg-amber-50 rounded-xl border-amber-200">
                                  <RotateCcw className="h-3.5 w-3.5 mr-1" />Send Back
                                </Button>
                                <Button size="sm" onClick={() => openActionDialog(req, 'Approved')} className="h-8 px-3 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm">
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />Approve Sanction
                                </Button>
                              </div>
                            ) : (
                              <Badge variant="outline" className="text-xs font-bold px-3 py-1 bg-slate-50 border-slate-200">
                                Stage Monitored
                              </Badge>
                            )}
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          );

          return (
            <>
              <TabsContent value="my_queue" className="space-y-4">
                {renderItemsList(filteredMyQueue, 'No items are currently awaiting your sanction.', true)}
              </TabsContent>
              <TabsContent value="pending" className="space-y-4">
                {renderItemsList(filteredMyQueue, 'No items are currently awaiting your sanction.', true)}
              </TabsContent>
              <TabsContent value="pending_institutions" className="space-y-4">
                {renderItemsList(filteredPendingInstitutions, 'No items currently pending at branch or principal review.', false)}
              </TabsContent>
              <TabsContent value="pending_secretary" className="space-y-4">
                {renderItemsList(filteredPendingSecretary, 'No high-value items (>= ₹5,000) currently pending at Secretary Education.', false)}
              </TabsContent>
              <TabsContent value="approved_unpaid" className="space-y-4">
                {renderItemsList(filteredApprovedUnpaid, 'No approved items currently awaiting disbursement.', false)}
              </TabsContent>
              <TabsContent value="disbursement" className="space-y-4">
                {renderItemsList(filteredDisbursement, 'No items currently in disbursement verification.', false)}
              </TabsContent>
              <TabsContent value="accounting" className="space-y-4">
                {renderItemsList(filteredAccounting, 'No items currently pending accounting reconciliation or posting.', false)}
              </TabsContent>
              <TabsContent value="returned_rejected" className="space-y-4">
                {renderItemsList(filteredReturnedRejected, 'No returned or rejected submissions.', false)}
              </TabsContent>
            </>
          );
        })()}

        {/* TAB 2: CROSS-BRANCH INVENTORY & EXPENDITURE CONSOLIDATION */}
        <TabsContent value="cross_branch" className="space-y-4">
          <Card className="rounded-3xl border shadow-sm p-6 bg-white dark:bg-slate-900">
            <CardHeader className="p-0 pb-4">
              <div className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-indigo-600" />
                <CardTitle className="text-lg font-black">Consolidated Cross-Branch Operational Matrix</CardTitle>
              </div>
              <CardDescription className="text-xs">
                Real-time breakdown of operational activity and pending approvals across all registered SGPC branches.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                {branchAccounts.map((branch: any) => {
                  const branchReqs = pendingRequests.filter(r => [branch.uid, branch.branchId, branch.branchCode].filter(Boolean).includes(r.branchId));
                  const branchPendingValue = branchReqs.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

                  return (
                    <div
                      key={branch.uid}
                      className="p-4 rounded-2xl border bg-slate-50/60 dark:bg-slate-800/40 space-y-3 hover:border-indigo-300 dark:hover:border-indigo-700 transition-all"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h5 className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                            {branch.displayName || branch.name || branch.email}
                          </h5>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            ID: {branch.branchCode || branch.uid.slice(0, 10)}
                          </span>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px] font-black',
                            branchReqs.length > 0 ? 'bg-amber-100 text-amber-800 border-amber-300' : 'bg-slate-100 text-slate-600'
                          )}
                        >
                          {branchReqs.length} Pending
                        </Badge>
                      </div>

                      <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-xs">
                        <span className="text-muted-foreground font-medium">Pending Value:</span>
                        <span className="font-bold text-slate-900 dark:text-slate-100 font-mono">
                          ₹{branchPendingValue.toLocaleString('en-IN')}
                        </span>
                      </div>

                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setSelectedUserIdForAdmin(branch.uid);
                          toast({
                            title: 'Branch Scoped',
                            description: `Scoped data view to ${branch.displayName || branch.email}.`,
                          });
                        }}
                        className="w-full h-8 text-[11px] font-bold rounded-xl gap-1.5"
                      >
                        <Eye className="h-3.5 w-3.5 text-indigo-600" />
                        Focus Branch Data
                      </Button>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: AUDITED DECISION LOG */}
        <TabsContent value="history" className="space-y-4">
          <Card className="rounded-3xl border shadow-sm p-6 bg-white dark:bg-slate-900">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-lg font-black">Historical Sanction Registry</CardTitle>
              <CardDescription className="text-xs">
                Audited history of approved, rejected, and cleared financial orders across all branches.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="space-y-2">
                {allRequests
                  .filter(r => r.status !== 'Pending')
                  .slice(0, 20)
                  .map(req => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-slate-50/50 dark:bg-slate-800/30"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Badge
                            className={cn(
                              'text-[9px] font-bold',
                              req.status === 'Approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                            )}
                          >
                            {req.status}
                          </Badge>
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {req.referenceTitle}
                          </span>
                        </div>
                        <span className="text-[10px] text-muted-foreground">
                          Branch: {getBranchLabel(req.branchId)} • Ref: {req.referenceId} • Updated {format(new Date(req.updatedAt || req.createdAt), 'dd MMM yyyy')}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 justify-between sm:justify-end">
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          ₹{Number(req.amount || 0).toLocaleString('en-IN')}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          asChild
                          className="h-7 px-2 text-[11px] font-bold text-indigo-600 hover:text-indigo-700"
                        >
                          <Link href={`/dashboard/workflows?tab=history`}>
                            View Roster
                          </Link>
                        </Button>
                      </div>
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Confirmation & Justification Modal */}
      <Dialog open={actionModal.open} onOpenChange={(open) => setActionModal(prev => ({ ...prev, open }))}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-black">
              {actionModal.action === 'Approved' ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              ) : actionModal.action === 'Rejected' ? (
                <XCircle className="h-5 w-5 text-rose-600" />
              ) : (
                <RotateCcw className="h-5 w-5 text-amber-600" />
              )}
              Confirm Governance Verdict: {actionModal.action}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Provide formal justification or administrative remarks for the sanction order.
            </DialogDescription>
          </DialogHeader>

          {actionModal.request && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border text-xs space-y-1">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  {actionModal.request.referenceTitle}
                </div>
                <div className="flex items-center justify-between text-muted-foreground text-[11px]">
                  <span>Branch: {getBranchLabel(actionModal.request.branchId)}</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    ₹{Number(actionModal.request.amount || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Official Audit Remarks / Justification
                </label>
                <Textarea
                  value={actionModal.comments}
                  onChange={(e) => setActionModal(prev => ({ ...prev, comments: e.target.value }))}
                  placeholder="Enter remarks recorded in the permanent institutional ledger..."
                  rows={3}
                  className="text-xs rounded-xl"
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              disabled={isProcessing}
              onClick={() => setActionModal(prev => ({ ...prev, open: false }))}
              className="rounded-xl text-xs font-bold"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isProcessing}
              onClick={handleExecuteAction}
              className={cn(
                'rounded-xl text-xs font-bold text-white',
                actionModal.action === 'Approved'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : actionModal.action === 'Rejected'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-amber-600 hover:bg-amber-700'
              )}
            >
              {isProcessing ? 'Recording...' : `Confirm ${actionModal.action}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
