'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { format } from 'date-fns';
import Link from 'next/link';
import {
  GitPullRequest,
  CheckCircle2,
  Clock,
  XCircle,
  RotateCcw,
  Plus,
  Search,
  FileDown,
  ShieldCheck,
  ShieldAlert,
  Layers,
  ArrowRight,
  UserCheck,
  History,
  AlertCircle,
  FileText,
  Workflow,
  Pencil,
  Trash2,
  Power
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { generateSecurePdf } from '@/lib/secure-export';
import { useToast } from '@/hooks/use-toast';
import { WorkflowDefinition, ApprovalRequest } from '@/lib/types';
import { AutomationBuilder } from '@/components/workflows/automation-builder';
import { FormRegisterBuilder } from '@/components/workflows/form-register-builder';

export function WorkflowsClient() {
  const {
    workflowDefinitions,
    approvalRequests,
    addWorkflowDefinition,
    updateWorkflowDefinition,
    deleteWorkflowDefinition,
    createApprovalRequest,
    processApprovalAction,
    deleteApprovalRequest,
    currentUser,
    currentUserProfile,
    currentBranchId,
    branches,
    safeNonAdminUsers,
    selectedUserIdForAdmin,
    setSelectedUserIdForAdmin,
    employees,
    isSuperAdmin,
  } = useData();

  const db = useFirestore();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = React.useState('inbox');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [workflowBranchFilter, setWorkflowBranchFilter] = React.useState<string>('all');
  const [workflowGroupFilter, setWorkflowGroupFilter] = React.useState<string>('all');
  const [workflowStaffFilter, setWorkflowStaffFilter] = React.useState<string>('all');
  const [workflowDateFrom, setWorkflowDateFrom] = React.useState<string>('');
  const [workflowDateTo, setWorkflowDateTo] = React.useState<string>('');

  // Dialog States
  const [isNewPolicyOpen, setIsNewPolicyOpen] = React.useState(false);
  const [isNewRequestOpen, setIsNewRequestOpen] = React.useState(false);

  // Edit Policy Dialog State
  const [editingPolicy, setEditingPolicy] = React.useState<WorkflowDefinition | null>(null);
  const [editModule, setEditModule] = React.useState<'Advance' | 'Procurement' | 'Leave' | 'Salary' | 'Expenditure' | 'Budget' | 'Grant' | 'Other'>('Advance');
  const [editTitle, setEditTitle] = React.useState('');
  const [editMinAmount, setEditMinAmount] = React.useState<number>(0);
  const [editMaxAmount, setEditMaxAmount] = React.useState<number>(0);
  const [editIsActive, setEditIsActive] = React.useState<boolean>(true);
  const [editStep1Role, setEditStep1Role] = React.useState('');
  const [editStep2Role, setEditStep2Role] = React.useState('');
  const [editStep3Role, setEditStep3Role] = React.useState('');

  // Delete Confirmation States
  const [deletingPolicy, setDeletingPolicy] = React.useState<WorkflowDefinition | null>(null);
  const [deletingRequest, setDeletingRequest] = React.useState<ApprovalRequest | null>(null);

  // Policy Form State
  const [policyModule, setPolicyModule] = React.useState<'Advance' | 'Procurement' | 'Leave' | 'Salary' | 'Expenditure' | 'Budget' | 'Grant' | 'Other'>('Advance');
  const [policyTitle, setPolicyTitle] = React.useState('Tiered Advance Sanction');
  const [minAmount, setMinAmount] = React.useState<number>(10000);
  const [maxAmount, setMaxAmount] = React.useState<number>(500000);
  const [step1Role, setStep1Role] = React.useState('Internal Auditor / Accountant');
  const [step2Role, setStep2Role] = React.useState('Branch Manager / Secretary');
  const [step3Role, setStep3Role] = React.useState('President / General Secretary');

  // Request Form State
  const [reqModule, setReqModule] = React.useState<'Advance' | 'Procurement' | 'Leave' | 'Salary' | 'Expenditure' | 'Budget' | 'Grant' | 'Other'>('Advance');
  const [reqTitle, setReqTitle] = React.useState('');
  const [reqAmount, setReqAmount] = React.useState<number>(25000);
  const [reqRefId, setReqRefId] = React.useState('');

  // Metrics
  const rawPendingRequests = approvalRequests?.filter(r => r.status === 'Pending') || [];
  const approvedRequests = approvalRequests?.filter(r => r.status === 'Approved') || [];
  const rejectedRequests = approvalRequests?.filter(r => r.status === 'Rejected') || [];
  const activePoliciesCount = workflowDefinitions?.filter(w => w.isActive).length || 0;

  // Filtered Pending Requests based on branch, date range, group/module, staff, and search query
  const branchOptions = React.useMemo(() => {
    const map = new Map<string, { id: string; label: string; keys: Set<string> }>();
    (branches || []).forEach((b: any) => {
      const id = String(b.id || b.branchId || '').trim();
      if (!id) return;
      const keys = new Set<string>([id, b.branchId, b.branchCode, b.contactEmail].filter(Boolean).map(String));
      map.set(id, { id, label: b.branchName || b.name || id, keys });
    });
    (safeNonAdminUsers || []).forEach((u: any) => {
      const id = String(u.uid || u.branchId || '').trim();
      if (!id) return;
      const existing = Array.from(map.values()).find((opt) =>
        [u.uid, u.branchId, u.branchCode, u.email].filter(Boolean).some((k) => opt.keys.has(String(k)))
      );
      if (existing) {
        [u.uid, u.branchId, u.branchCode, u.email].filter(Boolean).forEach((k) => existing.keys.add(String(k)));
      } else {
        const keys = new Set<string>([id, u.branchId, u.branchCode, u.email].filter(Boolean).map(String));
        map.set(id, { id, label: u.branchName || u.displayName || u.name || u.email || id, keys });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [branches, safeNonAdminUsers]);

  const getBranchDisplayLabel = React.useCallback((branchId?: string) => {
    if (!branchId) return 'Central Office';
    if (branchId === 'central') return 'All Branches (Central Policy)';
    const matched = branchOptions.find((opt) => opt.keys.has(branchId));
    return matched?.label || branchId;
  }, [branchOptions]);

  const pendingRequests = React.useMemo(() => {
    const selectedBranchOpt = workflowBranchFilter === 'all'
      ? null
      : branchOptions.find((opt) => opt.id === workflowBranchFilter);
    return rawPendingRequests.filter(req => {
      if (selectedBranchOpt && !selectedBranchOpt.keys.has(req.branchId || '')) {
        return false;
      }
      // Group / Module Filter
      if (workflowGroupFilter !== 'all' && req.module !== workflowGroupFilter) {
        return false;
      }
      // Staff Filter
      if (workflowStaffFilter !== 'all') {
        if (req.requestedBy !== workflowStaffFilter && req.requestedByName !== workflowStaffFilter) {
          return false;
        }
      }
      // Date Range Filter
      if (workflowDateFrom) {
        const d = (req.createdAt || '').slice(0, 10);
        if (d && d < workflowDateFrom) return false;
      }
      if (workflowDateTo) {
        const d = (req.createdAt || '').slice(0, 10);
        if (d && d > workflowDateTo) return false;
      }
      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const title = (req.referenceTitle || '').toLowerCase();
        const ref = (req.referenceId || '').toLowerCase();
        const by = (req.requestedByName || '').toLowerCase();
        const mod = (req.module || '').toLowerCase();
        const branchLabel = getBranchDisplayLabel(req.branchId).toLowerCase();
        if (!title.includes(q) && !ref.includes(q) && !by.includes(q) && !mod.includes(q) && !branchLabel.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [rawPendingRequests, workflowBranchFilter, branchOptions, workflowGroupFilter, workflowStaffFilter, workflowDateFrom, workflowDateTo, searchQuery, getBranchDisplayLabel]);

  // Handle Add Policy
  const handleAddPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addWorkflowDefinition({
        module: policyModule,
        title: policyTitle,
        minAmount: Number(minAmount) || 0,
        maxAmount: Number(maxAmount) || undefined,
        isActive: true,
        steps: [
          { stepNumber: 1, role: step1Role, actionName: 'Initial Audit & Verification' },
          { stepNumber: 2, role: step2Role, actionName: 'Departmental Sanction' },
          { stepNumber: 3, role: step3Role, actionName: 'Final Executive Approval' }
        ]
      });

      toast({ title: 'Policy Created', description: `Workflow chain configured for ${policyModule}.` });
      setIsNewPolicyOpen(false);
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Handle Create Request
  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqTitle || !reqAmount) {
      toast({ title: 'Validation Error', description: 'Title and amount are required.', variant: 'destructive' });
      return;
    }

    try {
      await createApprovalRequest({
        module: reqModule,
        referenceId: reqRefId || `REQ-${Date.now().toString().slice(-6)}`,
        referenceTitle: reqTitle,
        amount: Number(reqAmount),
        requestedBy: currentUser?.uid || 'user',
        requestedByName: currentUserProfile?.displayName || currentUser?.email || 'Officer'
      });

      toast({ title: 'Request Submitted', description: 'Placed into sequential approval queue.' });
      setIsNewRequestOpen(false);
      setReqTitle('');
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Handle Approval Action
  const handleApprovalAction = async (requestId: string, action: 'Approved' | 'Rejected' | 'Sent Back') => {
    const comments = prompt(`Enter comments or justification for ${action}:`);
    if (comments === null) return; // cancelled

    try {
      await processApprovalAction(requestId, action, comments);
      toast({
        title: `Action Recorded: ${action}`,
        description: `Approval request was updated successfully.`
      });
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Open Edit Policy Modal
  const openEditPolicy = (policy: WorkflowDefinition) => {
    setEditingPolicy(policy);
    setEditModule(policy.module);
    setEditTitle(policy.title);
    setEditMinAmount(policy.minAmount || 0);
    setEditMaxAmount(policy.maxAmount || 0);
    setEditIsActive(policy.isActive !== false);
    setEditStep1Role(policy.steps?.[0]?.role || 'Internal Auditor / Accountant');
    setEditStep2Role(policy.steps?.[1]?.role || 'Branch Manager / Secretary');
    setEditStep3Role(policy.steps?.[2]?.role || 'President / General Secretary');
  };

  // Handle Update Policy
  const handleUpdatePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPolicy) return;
    try {
      await updateWorkflowDefinition(editingPolicy.id, {
        module: editModule,
        title: editTitle,
        minAmount: Number(editMinAmount) || 0,
        maxAmount: Number(editMaxAmount) || undefined,
        isActive: editIsActive,
        steps: [
          { stepNumber: 1, role: editStep1Role, actionName: editingPolicy.steps?.[0]?.actionName || 'Initial Audit & Verification' },
          { stepNumber: 2, role: editStep2Role, actionName: editingPolicy.steps?.[1]?.actionName || 'Departmental Sanction' },
          { stepNumber: 3, role: editStep3Role, actionName: editingPolicy.steps?.[2]?.actionName || 'Final Executive Approval' }
        ]
      });
      toast({ title: 'Policy Updated', description: `Workflow rule "${editTitle}" has been saved.` });
      setEditingPolicy(null);
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Handle Delete Policy
  const handleDeletePolicy = async () => {
    if (!deletingPolicy) return;
    try {
      await deleteWorkflowDefinition(deletingPolicy.id);
      toast({ title: 'Policy Deleted', description: `Workflow rule "${deletingPolicy.title}" removed.` });
      setDeletingPolicy(null);
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Handle Delete Request
  const handleDeleteRequest = async () => {
    if (!deletingRequest) return;
    try {
      await deleteApprovalRequest(deletingRequest.id);
      toast({ title: 'Request Removed', description: `Sanction request "${deletingRequest.referenceTitle}" deleted.` });
      setDeletingRequest(null);
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Toggle Policy Status
  const togglePolicyStatus = async (policy: WorkflowDefinition) => {
    try {
      await updateWorkflowDefinition(policy.id, { isActive: !policy.isActive });
      toast({
        title: policy.isActive ? 'Policy Deactivated' : 'Policy Activated',
        description: `Workflow rule is now ${policy.isActive ? 'inactive' : 'active'}.`
      });
    } catch (err: unknown) {
      toast({ title: 'Error', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Export Governance Audit Slip with Anti-Fake QR Code
  const handleDownloadApprovalSlip = async (req: ApprovalRequest) => {
    try {
      const doc = new jsPDF();

      doc.setFontSize(18);
      doc.setTextColor(30, 41, 59);
      doc.text('SGPC Ledger MULTI-TIER SANCTION ORDER', 105, 25, { align: 'center' });

      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text('Official Sequential Governance Approval • Anti-Counterfeit Stamped', 105, 32, { align: 'center' });

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.5);
      doc.line(20, 38, 190, 38);

      const requestDetails = [
        ['Sanction Request ID', req.id],
        ['Voucher / Reference', req.referenceId],
        ['Department / Category', req.module.toUpperCase()],
        ['Title / Purpose', req.referenceTitle],
        ['Sanctioned Amount', `INR ${Number(req.amount || 0).toLocaleString()}`],
        ['Initiated By', req.requestedByName],
        ['Current Governance Status', req.status.toUpperCase()],
        ['Initiation Date', format(new Date(req.createdAt), 'dd MMM yyyy, hh:mm a')]
      ];

      (doc as any).autoTable({
        startY: 45,
        head: [['Specification', 'Sanction Parameters']],
        body: requestDetails,
        theme: 'striped',
        headStyles: { fillColor: [30, 58, 138], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 4 }
      });

      // Chain of Custody Table
      const historyRows = req.history.map((h, i) => [
        `Tier ${h.stepIndex + 1}: ${h.stepRole}`,
        h.action.toUpperCase(),
        h.actionByName,
        format(new Date(h.timestamp), 'dd MMM yyyy, hh:mm a'),
        h.comments || 'No remarks'
      ]);

      (doc as any).autoTable({
        startY: (doc as any).lastAutoTable.finalY + 10,
        head: [['Governance Tier & Authority', 'Verdict', 'Signatory Name', 'Timestamp', 'Official Remarks']],
        body: historyRows,
        theme: 'grid',
        headStyles: { fillColor: [51, 65, 85], textColor: 255 },
        styles: { fontSize: 8, cellPadding: 3 }
      });

      // Stamp with QR code
      await generateSecurePdf(
        db,
        doc,
        `Sanction Order - ${req.referenceTitle} - INR ${req.amount}`,
        currentUser?.uid || 'system',
        currentBranchId || 'main',
        {
          creatorName: currentUserProfile?.displayName || currentUserProfile?.name || 'Workflow Officer',
          creatorEmail: currentUserProfile?.email || currentUser?.email || undefined,
          creatorRole: currentUserProfile?.role || 'Admin',
          branchName: currentUserProfile?.branchName || currentBranchId || 'SGPC Ledger Central Office',
          approvalStatus: 'Admin Sanctioned',
          isApproved: true,
          approverName: currentUserProfile?.displayName || 'Chief Sanctioning Authority',
          signatoryAuthority: 'SGPC Ledger Executive Committee / Finance Controller',
        }
      );

      doc.save(`SGPC_Sanction_${req.referenceId}_${req.id.slice(0, 6)}.pdf`);
      toast({ title: 'Slip Downloaded', description: 'Sanction slip generated with anti-fake verification code.' });
    } catch (err: unknown) {
      toast({ title: 'Export Failed', description: (err instanceof Error ? err.message : String(err)), variant: 'destructive' });
    }
  };

  // Operational workflow configuration belongs to Admin / Auditor; Super Admin is excluded.
  const userRole = String(currentUserProfile?.role || '').toLowerCase().trim().replace(/[\s-]+/g, '_');
  const cleanEmail = String(currentUserProfile?.email || currentUser?.email || '').toLowerCase().trim();
  const isAdmin =
    !isSuperAdmin &&
    (['admin', 'auditor', 'internal_auditor'].includes(userRole) || cleanEmail === 'iadesgpc@gmail.com');

  if (!isAdmin) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-4">
        <Card className="max-w-lg w-full border-rose-200 dark:border-rose-900/60 shadow-xl bg-gradient-to-b from-white to-rose-50/20 dark:from-slate-900 dark:to-rose-950/20">
          <CardHeader className="text-center pb-2">
            <div className="w-16 h-16 rounded-2xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto mb-4 ring-8 ring-rose-50 dark:ring-rose-950/30">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <CardTitle className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">
              Administrative Clearance Required
            </CardTitle>
            <CardDescription className="text-sm mt-2 text-muted-foreground">
              Multi-Tier Approval Workflow Engine and Governance Control is restricted to the Institutional Admin.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-2 text-center">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Your institutional profile (<strong>{currentUserProfile?.role || 'Staff / Branch'}</strong>) does not have authorization to configure sequential approval policies or define sanction tiers. Super Admin accounts are outside this operational workflow.
            </p>
            <div className="pt-2">
              <Button asChild className="bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs uppercase tracking-wider h-10 px-6 shadow-md">
                <Link href="/dashboard">
                  Return to Operational Dashboard
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-3xl font-bold tracking-tight text-brand-900 dark:text-brand-100">
              Multi-Tier Approval Workflow Engine
            </h2>
            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
              Governance Control
            </Badge>
          </div>
          <p className="text-muted-foreground mt-1 text-sm sm:text-base">
            Establish institutional governance rules, sequential sanction chains, and review pending approval queues.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Dialog open={isNewPolicyOpen} onOpenChange={setIsNewPolicyOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="gap-2 text-xs">
                <Layers className="w-4 h-4" /> New Workflow Rule
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>Configure Approval Workflow Chain</DialogTitle>
                <DialogDescription>
                  Define mandatory sequential approval tiers based on amount and department.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddPolicy} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="polMod">Operational Module</Label>
                    <Select value={policyModule} onValueChange={(v: any) => setPolicyModule(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Advance">Advance Disbursements</SelectItem>
                        <SelectItem value="Procurement">Purchase Orders (Procurement)</SelectItem>
                        <SelectItem value="Expenditure">Direct Expenses</SelectItem>
                        <SelectItem value="Leave">Staff Leave Applications</SelectItem>
                        <SelectItem value="Salary">Payroll Batch Approval</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="polTitle">Workflow Policy Title</Label>
                    <Input id="polTitle" value={policyTitle} onChange={(e) => setPolicyTitle(e.target.value)} required />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="minAmt">Minimum Threshold (₹)</Label>
                    <Input id="minAmt" type="number" value={minAmount} onChange={(e) => setMinAmount(Number(e.target.value))} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="maxAmt">Maximum Threshold (₹)</Label>
                    <Input id="maxAmt" type="number" value={maxAmount} onChange={(e) => setMaxAmount(Number(e.target.value))} />
                  </div>
                </div>

                <div className="space-y-3 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg border">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Sequential Sanction Tiers
                  </h4>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold w-12">Tier 1:</span>
                      <Input value={step1Role} onChange={(e) => setStep1Role(e.target.value)} placeholder="Audit Officer" className="text-xs h-8" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold w-12">Tier 2:</span>
                      <Input value={step2Role} onChange={(e) => setStep2Role(e.target.value)} placeholder="Branch Manager" className="text-xs h-8" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold w-12">Tier 3:</span>
                      <Input value={step3Role} onChange={(e) => setStep3Role(e.target.value)} placeholder="General Secretary" className="text-xs h-8" />
                    </div>
                  </div>
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsNewPolicyOpen(false)}>Cancel</Button>
                  <Button type="submit">Activate Policy</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={isNewRequestOpen} onOpenChange={setIsNewRequestOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 bg-brand-600 hover:bg-brand-700 text-white text-xs">
                <Plus className="w-4 h-4" /> Submit for Sanction
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Submit Request for Multi-Tier Sanction</DialogTitle>
                <DialogDescription>
                  Enter expenditure details to route through the authorized approval hierarchy.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateRequest} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="reqModule">Department / Module</Label>
                  <Select value={reqModule} onValueChange={(v: any) => setReqModule(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Advance">Staff Advance</SelectItem>
                      <SelectItem value="Procurement">Vendor Purchase Order</SelectItem>
                      <SelectItem value="Expenditure">Emergency Repair Expense</SelectItem>
                      <SelectItem value="Salary">Salary Adjustment</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reqTitle">Request Title / Purpose *</Label>
                  <Input
                    id="reqTitle"
                    placeholder="e.g. Bulk Wheat Procurement for Langar"
                    value={reqTitle}
                    onChange={(e) => setReqTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="reqAmount">Total Amount (₹) *</Label>
                    <Input
                      id="reqAmount"
                      type="number"
                      value={reqAmount}
                      onChange={(e) => setReqAmount(Number(e.target.value))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="reqRef">Voucher / PO Ref #</Label>
                    <Input
                      id="reqRef"
                      placeholder="PO-2026-089"
                      value={reqRefId}
                      onChange={(e) => setReqRefId(e.target.value)}
                    />
                  </div>
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setIsNewRequestOpen(false)}>Cancel</Button>
                  <Button type="submit">Submit Request</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          {/* Edit Workflow Policy Dialog */}
          <Dialog open={!!editingPolicy} onOpenChange={(open) => { if (!open) setEditingPolicy(null); }}>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>Edit Approval Workflow Chain</DialogTitle>
                <DialogDescription>
                  Modify approval thresholds, operational module, and sequential sanction tiers.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleUpdatePolicy} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="editPolMod">Operational Module</Label>
                    <Select value={editModule} onValueChange={(v: any) => setEditModule(v)}>
                      <SelectTrigger id="editPolMod"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Advance">Advance Disbursements</SelectItem>
                        <SelectItem value="Procurement">Purchase Orders (Procurement)</SelectItem>
                        <SelectItem value="Expenditure">Direct Expenses</SelectItem>
                        <SelectItem value="Leave">Staff Leave Applications</SelectItem>
                        <SelectItem value="Salary">Payroll Batch Approval</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="editPolTitle">Workflow Policy Title</Label>
                    <Input id="editPolTitle" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="editMinAmt">Minimum Threshold (₹)</Label>
                    <Input id="editMinAmt" type="number" value={editMinAmount} onChange={(e) => setEditMinAmount(Number(e.target.value))} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="editMaxAmt">Maximum Threshold (₹)</Label>
                    <Input id="editMaxAmt" type="number" value={editMaxAmount} onChange={(e) => setEditMaxAmount(Number(e.target.value))} />
                  </div>
                </div>

                <div className="space-y-3 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg border">
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Sequential Sanction Tiers
                  </h4>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold w-12">Tier 1:</span>
                      <Input value={editStep1Role} onChange={(e) => setEditStep1Role(e.target.value)} placeholder="Audit Officer" className="text-xs h-8" required />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold w-12">Tier 2:</span>
                      <Input value={editStep2Role} onChange={(e) => setEditStep2Role(e.target.value)} placeholder="Branch Manager" className="text-xs h-8" required />
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold w-12">Tier 3:</span>
                      <Input value={editStep3Role} onChange={(e) => setEditStep3Role(e.target.value)} placeholder="General Secretary" className="text-xs h-8" required />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg border bg-slate-50 dark:bg-slate-900">
                  <div className="space-y-0.5">
                    <Label className="text-sm font-semibold">Policy Status</Label>
                    <p className="text-xs text-muted-foreground">Active rules are automatically enforced on new requests.</p>
                  </div>
                  <Button
                    type="button"
                    variant={editIsActive ? "default" : "outline"}
                    size="sm"
                    onClick={() => setEditIsActive(!editIsActive)}
                    className={editIsActive ? "bg-emerald-600 hover:bg-emerald-700 text-white" : ""}
                  >
                    {editIsActive ? "Active" : "Inactive"}
                  </Button>
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setEditingPolicy(null)}>Cancel</Button>
                  <Button type="submit" className="bg-brand-600 hover:bg-brand-700 text-white">Save Changes</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          {/* Delete Policy Confirmation Dialog */}
          <Dialog open={!!deletingPolicy} onOpenChange={(open) => { if (!open) setDeletingPolicy(null); }}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-rose-600 flex items-center gap-2">
                  <AlertCircle className="w-5 h-5" /> Delete Workflow Rule
                </DialogTitle>
                <DialogDescription>
                  Are you sure you want to permanently delete the workflow rule <strong>&quot;{deletingPolicy?.title}&quot;</strong>?
                </DialogDescription>
              </DialogHeader>
              <div className="text-xs text-muted-foreground bg-rose-50 dark:bg-rose-950/30 p-3 rounded-lg border border-rose-200 dark:border-rose-900">
                This will permanently remove this approval chain from the institutional registry.
              </div>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button type="button" variant="outline" onClick={() => setDeletingPolicy(null)}>Cancel</Button>
                <Button type="button" variant="destructive" onClick={handleDeletePolicy}>Confirm Delete</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Delete Request Confirmation Dialog */}
          <Dialog open={!!deletingRequest} onOpenChange={(open) => { if (!open) setDeletingRequest(null); }}>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-rose-600 flex items-center gap-2">
                  <Trash2 className="w-5 h-5" /> Delete Sanction Request
                </DialogTitle>
                <DialogDescription>
                  Are you sure you want to delete sanction request <strong>&quot;{deletingRequest?.referenceTitle}&quot;</strong> (Ref: {deletingRequest?.referenceId})?
                </DialogDescription>
              </DialogHeader>
              <div className="text-xs text-muted-foreground bg-slate-50 dark:bg-slate-900 p-3 rounded-lg border">
                Amount: <strong>₹{Number(deletingRequest?.amount || 0).toLocaleString()}</strong> • Module: <strong>{deletingRequest?.module}</strong>
              </div>
              <DialogFooter className="gap-2 sm:gap-0">
                <Button type="button" variant="outline" onClick={() => setDeletingRequest(null)}>Cancel</Button>
                <Button type="button" variant="destructive" onClick={handleDeleteRequest}>Delete Request</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pending Action</CardTitle>
            <Clock className="w-5 h-5 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">{pendingRequests.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Awaiting officer sanction</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Approved Orders</CardTitle>
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">{approvedRequests.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Fully signed by all tiers</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Rejected / Revoked</CardTitle>
            <XCircle className="w-5 h-5 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600">{rejectedRequests.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Declined or sent back</p>
          </CardContent>
        </Card>

        <Card className="border-brand-100 dark:border-brand-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Chains</CardTitle>
            <Layers className="w-5 h-5 text-brand-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-brand-600">{activePoliciesCount} Rules</div>
            <p className="text-xs text-muted-foreground mt-1">Multi-tier governance active</p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-brand-50/60 dark:bg-brand-900/20 p-1 border border-brand-100/50 flex flex-wrap h-auto">
          <TabsTrigger value="inbox" className="gap-2">
            <Clock className="w-4 h-4" /> Pending Sanctions ({pendingRequests.length})
          </TabsTrigger>
          <TabsTrigger value="policies" className="gap-2">
            <Layers className="w-4 h-4" /> Approval Policies
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-2">
            <History className="w-4 h-4" /> Audit Roster
          </TabsTrigger>
          <TabsTrigger value="automation" className="gap-2">
            <Workflow className="w-4 h-4" /> Automation Builder
          </TabsTrigger>
          <TabsTrigger value="forms" className="gap-2">
            <FileText className="w-4 h-4" /> Forms &amp; Registers
          </TabsTrigger>
        </TabsList>

        <TabsContent value="automation" className="space-y-4">
          <AutomationBuilder />
        </TabsContent>

        <TabsContent value="forms" className="space-y-4">
          <FormRegisterBuilder />
        </TabsContent>

        {/* Tab 1: Pending Sanctions Inbox */}
        <TabsContent value="inbox" className="space-y-4">
          {/* Filter Bar: Group, Staff, Date Range, Search */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-2xl border shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search reference, officer..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-xs w-[170px] rounded-xl"
                />
              </div>

              {/* Branch Filter */}
              <Select value={workflowBranchFilter} onValueChange={setWorkflowBranchFilter}>
                <SelectTrigger className="w-[170px] h-8 text-xs font-bold rounded-xl">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Branches</SelectItem>
                  {branchOptions.map((opt) => (
                    <SelectItem key={opt.id} value={opt.id}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Group / Module Filter */}
              <Select value={workflowGroupFilter} onValueChange={setWorkflowGroupFilter}>
                <SelectTrigger className="w-[130px] h-8 text-xs font-bold rounded-xl">
                  <SelectValue placeholder="All Groups" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Groups</SelectItem>
                  <SelectItem value="Advance">Advances</SelectItem>
                  <SelectItem value="Procurement">Procurement</SelectItem>
                  <SelectItem value="Salary">Salaries</SelectItem>
                  <SelectItem value="Leave">Leaves</SelectItem>
                  <SelectItem value="Expenditure">Expenditures</SelectItem>
                  <SelectItem value="Budget">Budgets</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>

              {/* Staff Selection Filter */}
              <Select value={workflowStaffFilter} onValueChange={setWorkflowStaffFilter}>
                <SelectTrigger className="w-[140px] h-8 text-xs font-bold rounded-xl">
                  <SelectValue placeholder="All Staff" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Staff Members</SelectItem>
                  {(employees || []).slice(0, 50).map((emp) => (
                    <SelectItem key={emp.id} value={emp.name || emp.id}>
                      {emp.name || emp.designation}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Date Range: From & To */}
              <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border rounded-xl px-2 py-0.5">
                <span className="text-[10px] text-muted-foreground font-bold">From:</span>
                <Input
                  type="date"
                  value={workflowDateFrom}
                  onChange={(e) => setWorkflowDateFrom(e.target.value)}
                  className="h-7 w-[110px] text-[11px] p-1 border-none shadow-none bg-transparent"
                />
                <span className="text-[10px] text-muted-foreground font-bold">To:</span>
                <Input
                  type="date"
                  value={workflowDateTo}
                  onChange={(e) => setWorkflowDateTo(e.target.value)}
                  className="h-7 w-[110px] text-[11px] p-1 border-none shadow-none bg-transparent"
                />
                {(workflowDateFrom || workflowDateTo) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => { setWorkflowDateFrom(''); setWorkflowDateTo(''); }}
                    className="h-5 w-5 text-muted-foreground hover:text-foreground"
                    title="Clear Dates"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </Button>
                )}
              </div>
            </div>

            <div className="text-xs text-muted-foreground font-semibold">
              Showing <strong>{pendingRequests.length}</strong> of <strong>{rawPendingRequests.length}</strong> pending requests
            </div>
          </div>

          {pendingRequests.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center text-muted-foreground">
                <CheckCircle2 className="w-12 h-12 mx-auto mb-3 opacity-20 text-emerald-600" />
                <p>No matching requests found for the selected filters.</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {pendingRequests.map(req => {
                const def = workflowDefinitions?.find(w => w.module === req.module && w.isActive);
                const totalSteps = def?.steps.length || 3;
                const currentStep = req.currentStepIndex + 1;
                const currentRole = def?.steps[req.currentStepIndex]?.role || 'Reviewing Officer';

                return (
                  <Card key={req.id} className="border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-all">
                    <CardHeader className="pb-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <Badge variant="outline" className="font-semibold text-brand-900 bg-brand-50 border-brand-200">
                              {req.module}
                            </Badge>
                            <Badge variant="secondary" className="font-bold text-xs bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
                              {getBranchDisplayLabel(req.branchId)}
                            </Badge>
                            <span className="font-mono text-xs text-muted-foreground font-medium">
                              Ref: {req.referenceId}
                            </span>
                          </div>
                          <CardTitle className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                            {req.referenceTitle}
                          </CardTitle>
                          <CardDescription className="text-xs">
                            Submitted by {req.requestedByName} on {format(new Date(req.createdAt), 'dd MMM yyyy')}
                          </CardDescription>
                        </div>
                        <div className="text-right">
                          <div className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                            ₹{Number(req.amount || 0).toLocaleString()}
                          </div>
                          <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[11px] gap-1">
                            <Clock className="w-3 h-3" /> Tier {currentStep} of {totalSteps}: {currentRole}
                          </Badge>
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4 pt-1">
                      {/* Visual Stepper Pipeline */}
                      <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-lg border border-slate-200/80 dark:border-slate-800">
                        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                          Sequential Sanction Pipeline
                        </div>
                        <div className="flex items-center justify-between relative">
                          {Array.from({ length: totalSteps }).map((_, idx) => {
                            const stepRoleName = def?.steps[idx]?.role || `Tier ${idx + 1}`;
                            const isCompleted = idx < req.currentStepIndex;
                            const isCurrent = idx === req.currentStepIndex;

                            return (
                              <div key={idx} className="flex-1 flex flex-col items-center text-center relative z-10">
                                <div
                                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                                    isCompleted
                                      ? 'bg-emerald-600 text-white shadow-sm'
                                      : isCurrent
                                      ? 'bg-brand-600 text-white ring-4 ring-brand-100 dark:ring-brand-900 animate-pulse'
                                      : 'bg-slate-200 text-slate-500 dark:bg-slate-800'
                                  }`}
                                >
                                  {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                                </div>
                                <span className={`text-[10px] mt-1.5 font-medium max-w-[90px] truncate ${isCurrent ? 'text-brand-900 dark:text-brand-200 font-bold' : 'text-muted-foreground'}`}>
                                  {stepRoleName}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t">
                        <div className="text-xs text-muted-foreground">
                          Action Required: <span className="font-semibold text-slate-800 dark:text-slate-200">{currentRole}</span>
                        </div>
                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                            onClick={() => handleApprovalAction(req.id, 'Rejected')}
                          >
                            <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs text-amber-700 hover:text-amber-800 hover:bg-amber-50"
                            onClick={() => handleApprovalAction(req.id, 'Sent Back')}
                          >
                            <RotateCcw className="w-3.5 h-3.5 mr-1" /> Send Back
                          </Button>
                          <Button
                            size="sm"
                            className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                            onClick={() => handleApprovalAction(req.id, 'Approved')}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                            {currentStep === totalSteps ? 'Final Sanction' : 'Approve Tier'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 dark:border-rose-900"
                            onClick={() => setDeletingRequest(req)}
                            title="Delete Request"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Workflow Policies */}
        <TabsContent value="policies" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {workflowDefinitions?.length === 0 ? (
              <Card className="col-span-2 border-dashed">
                <CardContent className="py-12 text-center text-muted-foreground">
                  <Layers className="w-12 h-12 mx-auto mb-3 opacity-20" />
                  <p>No workflow policies configured yet.</p>
                </CardContent>
              </Card>
            ) : (
              workflowDefinitions?.map(policy => (
                <Card key={policy.id} className="border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                  <div>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <Badge variant="outline" className="text-brand-900 bg-brand-50 border-brand-200 font-semibold">
                          {policy.module}
                        </Badge>
                        <Badge
                          className={`text-[10px] cursor-pointer ${
                            policy.isActive !== false
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                          onClick={() => togglePolicyStatus(policy)}
                          title="Click to toggle active status"
                        >
                          {policy.isActive !== false ? '● Active Rule' : '○ Inactive Rule'}
                        </Badge>
                      </div>
                      <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100 mt-1">
                        {policy.title}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Threshold: ₹{Number(policy.minAmount || 0).toLocaleString()} {policy.maxAmount ? `to ₹${Number(policy.maxAmount || 0).toLocaleString()}` : 'and above'}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 pt-1">
                      <div className="text-xs font-semibold text-muted-foreground">Configured Sequential Tiers:</div>
                      <div className="space-y-1.5">
                        {policy.steps.map((step, idx) => (
                          <div key={idx} className="flex items-center gap-2 text-xs bg-slate-50 dark:bg-slate-900 p-2 rounded border">
                            <span className="w-5 h-5 rounded-full bg-brand-600 text-white flex items-center justify-center font-bold text-[10px]">
                              {idx + 1}
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">{step.role}</span>
                            <span className="text-muted-foreground text-[11px]">({step.actionName})</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </div>
                  <div className="px-6 py-3 border-t bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-xs h-8 text-slate-600 dark:text-slate-300 hover:text-brand-700 hover:bg-brand-50 gap-1.5"
                      onClick={() => togglePolicyStatus(policy)}
                    >
                      <Power className="w-3.5 h-3.5" />
                      {policy.isActive !== false ? 'Disable' : 'Enable'}
                    </Button>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs h-8 gap-1.5 border-slate-300 dark:border-slate-700"
                        onClick={() => openEditPolicy(policy)}
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit Rule
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs h-8 gap-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200 dark:border-rose-900"
                        onClick={() => setDeletingPolicy(policy)}
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Delete
                      </Button>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* Tab 3: Completed Audit Roster */}
        <TabsContent value="history" className="space-y-4">
          <Card className="border-brand-100/60 dark:border-brand-800/60 shadow-md">
            <CardHeader className="bg-gradient-to-r from-brand-50/50 to-transparent dark:from-brand-900/20">
              <CardTitle>Governance Sanction Roster</CardTitle>
              <CardDescription>Audited historical approval decisions, signatory timestamps, and anti-fake slips.</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-brand-50/30 dark:bg-brand-900/10">
                  <TableRow>
                    <TableHead>Voucher / Title</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Requester</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {approvalRequests?.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                        No historical requests logged.
                      </TableCell>
                    </TableRow>
                  ) : (
                    approvalRequests?.map(req => (
                      <TableRow key={req.id}>
                        <TableCell>
                          <div className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                            {req.referenceTitle}
                          </div>
                          <div className="text-[10px] text-muted-foreground font-mono">Ref: {req.referenceId}</div>
                        </TableCell>
                        <TableCell><Badge variant="outline">{req.module}</Badge></TableCell>
                        <TableCell className="font-bold text-xs font-mono">₹{Number(req.amount || 0).toLocaleString()}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{req.requestedByName}</TableCell>
                        <TableCell>
                          <Badge
                            className={`text-[10px] ${
                              req.status === 'Approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : req.status === 'Pending'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {req.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-xs h-7 gap-1 text-brand-700 hover:text-brand-800"
                              onClick={() => handleDownloadApprovalSlip(req)}
                            >
                              <FileDown className="w-3.5 h-3.5" /> Sanction Slip
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-xs h-7 w-7 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                              onClick={() => setDeletingRequest(req)}
                              title="Delete Request"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
