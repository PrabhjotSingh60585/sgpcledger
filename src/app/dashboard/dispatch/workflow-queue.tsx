'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { 
  ShieldCheck, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  XCircle, 
  FileText, 
  Upload, 
  Eye, 
  ArrowRight, 
  Search, 
  Filter, 
  RefreshCw, 
  Building2, 
  DollarSign, 
  Calendar, 
  UserCheck, 
  FileCheck2,
  ExternalLink
} from 'lucide-react';
import type { OfficialWorkflowRequest, OfficialWorkflowStatus, CommunicationRequestPurpose } from '@/lib/types';

interface WorkflowQueueProps {
  mode: 'executive_approvals' | 'my_requests';
  onRefreshKpis?: () => void;
}

export function WorkflowQueue({ mode, onRefreshKpis }: WorkflowQueueProps) {
  const { currentUserProfile, currentUserRole, currentUser, safeNonAdminUsers } = useData();
  const { toast } = useToast();

  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'super-admin' || currentUserRole === 'superadmin';
  const branchId = currentUserProfile?.branchId || currentUser?.uid || '';

  const [requests, setRequests] = React.useState<OfficialWorkflowRequest[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [purposeFilter, setPurposeFilter] = React.useState<string>('all');

  // Decision Modal State
  const [selectedRequest, setSelectedRequest] = React.useState<OfficialWorkflowRequest | null>(null);
  const [decisionModalOpen, setDecisionModalOpen] = React.useState(false);
  const [decisionAction, setDecisionAction] = React.useState<'Approved' | 'Rejected' | 'Returned for Correction'>('Approved');
  const [decisionRemarks, setDecisionRemarks] = React.useState('');
  const [responseRefNumber, setResponseRefNumber] = React.useState('');
  const [responseIssuingAuthority, setResponseIssuingAuthority] = React.useState('');
  const [responseDocumentUrl, setResponseDocumentUrl] = React.useState('');
  const [isVerifyingResponse, setIsVerifyingResponse] = React.useState(false);

  // Completion Modal State
  const [completionModalOpen, setCompletionModalOpen] = React.useState(false);
  const [completionRemarks, setCompletionRemarks] = React.useState('');
  const [completionEvidenceUrl, setCompletionEvidenceUrl] = React.useState('');
  const [isSubmittingCompletion, setIsSubmittingCompletion] = React.useState(false);

  // Verify Completion Modal State
  const [verifyCompletionModalOpen, setVerifyCompletionModalOpen] = React.useState(false);
  const [verifyCompletionRemarks, setVerifyCompletionRemarks] = React.useState('');
  const [isVerifyingCompletion, setIsVerifyingCompletion] = React.useState(false);

  const fetchWorkflow = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const url = mode === 'executive_approvals' 
        ? '/api/communication/workflow?mode=executive_approvals'
        : `/api/communication/workflow?mode=my_requests&branchId=${encodeURIComponent(branchId)}`;
      const res = await fetch(url);
      const json = await res.json();
      if (json.success && Array.isArray(json.requests)) {
        setRequests(json.requests);
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) || 'Failed to fetch workflow requests' });
    } finally {
      setIsLoading(false);
    }
  }, [mode, branchId, toast]);

  React.useEffect(() => {
    fetchWorkflow();
  }, [fetchWorkflow]);

  const handleDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;

    if (!responseRefNumber.trim()) {
      toast({ variant: 'destructive', title: 'Validation Failed', description: 'Official Decision Letter Reference Number is mandatory.' });
      return;
    }

    setIsVerifyingResponse(true);
    try {
      const res = await fetch('/api/communication/workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify_decision_letter',
          requestId: selectedRequest.id,
          decision: decisionAction,
          responseRefNumber,
          issuingAuthority: responseIssuingAuthority || currentUserProfile?.branchName || 'SGPC Ledger Executive Authority',
          documentUrl: responseDocumentUrl || 'https://placehold.co/800x1000/png?text=Verified+Official+Decision+Letter',
          remarks: decisionRemarks,
          verifiedBy: currentUserProfile?.name || currentUser?.displayName || 'Authorized Executive Officer',
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to record decision');

      toast({
        title: 'Decision Letter Verified',
        description: `Official response recorded: Request ${decisionAction}. Audit trail logged.`,
      });
      setDecisionModalOpen(false);
      fetchWorkflow();
      onRefreshKpis?.();
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Verification Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsVerifyingResponse(false);
    }
  };

  const handleCompletionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;

    setIsSubmittingCompletion(true);
    try {
      const res = await fetch('/api/communication/workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_completion',
          requestId: selectedRequest.id,
          completionRemarks,
          evidenceUrl: completionEvidenceUrl || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to submit completion');

      toast({
        title: 'Completion Submitted',
        description: 'Work execution report submitted for Executive verification and final closure.',
      });
      setCompletionModalOpen(false);
      fetchWorkflow();
      onRefreshKpis?.();
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Submission Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsSubmittingCompletion(false);
    }
  };

  const handleVerifyCompletionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;

    setIsVerifyingCompletion(true);
    try {
      const res = await fetch('/api/communication/workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'verify_completion_and_close',
          requestId: selectedRequest.id,
          verifiedBy: currentUserProfile?.name || currentUser?.displayName || 'Authorized Executive Verifier',
          verificationRemarks: verifyCompletionRemarks,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to verify completion');

      toast({
        title: 'Work Completed & Closed',
        description: 'Official institutional request verified and permanently closed.',
      });
      setVerifyCompletionModalOpen(false);
      fetchWorkflow();
      onRefreshKpis?.();
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Close Failed', description: (err instanceof Error ? err.message : String(err)) });
    } finally {
      setIsVerifyingCompletion(false);
    }
  };

  const filteredRequests = React.useMemo(() => {
    return requests.filter((r) => {
      const matchesSearch =
        (r.referenceNumber || r.referenceNo || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (r.subject || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (r.branchName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (r.requesterName || r.senderName || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
      const matchesPurpose = purposeFilter === 'all' || r.purpose === purposeFilter;

      return matchesSearch && matchesStatus && matchesPurpose;
    });
  }, [requests, searchQuery, statusFilter, purposeFilter]);

  const getStatusBadge = (status: OfficialWorkflowStatus) => {
    switch (status) {
      case 'Pending Approval':
        return <Badge variant="outline" className="border-amber-500 text-amber-600 bg-amber-50 font-black text-[10px] uppercase">Official Response Awaited</Badge>;
      case 'Under Review':
        return <Badge variant="outline" className="border-blue-500 text-blue-600 bg-blue-50 font-black text-[10px] uppercase">Under Review</Badge>;
      case 'Approved':
      case 'Execution Pending':
        return <Badge variant="outline" className="border-indigo-500 text-indigo-600 bg-indigo-50 font-black text-[10px] uppercase">Approved — Execution Pending</Badge>;
      case 'Work in Progress':
        return <Badge variant="outline" className="border-purple-500 text-purple-600 bg-purple-50 font-black text-[10px] uppercase">Work In Progress</Badge>;
      case 'Completion Submitted':
        return <Badge variant="outline" className="border-teal-500 text-teal-600 bg-teal-50 font-black text-[10px] uppercase">Awaiting Completion Verification</Badge>;
      case 'Completed':
        return <Badge variant="outline" className="border-emerald-500 text-emerald-700 bg-emerald-50 font-black text-[10px] uppercase">Verified &amp; Closed</Badge>;
      case 'Rejected':
        return <Badge variant="destructive" className="font-black text-[10px] uppercase">Rejected With Decision Letter</Badge>;
      case 'Returned for Correction':
        return <Badge variant="outline" className="border-orange-500 text-orange-600 bg-orange-50 font-black text-[10px] uppercase">Returned for Correction</Badge>;
      default:
        return <Badge variant="secondary" className="font-black text-[10px] uppercase">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header controls & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <div className="flex items-center gap-2 text-primary font-black uppercase text-xs tracking-wider">
            <ShieldCheck className="h-4 w-4" />
            {mode === 'executive_approvals' ? 'Executive & Admin Approval Matrix' : 'Institutional Permission & Duty Tracker'}
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight mt-1">
            {mode === 'executive_approvals' ? 'Pending Approvals & Official Decisions' : 'My Requests & Execution Tracking'}
          </h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-2xl font-medium">
            Rule Enforced: Sending or acknowledging a request does not grant approval. Every request remains pending until the official decision response letter is registered, verified, and signed by executive authority.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchWorkflow}
            className="rounded-2xl h-10 px-4 text-xs font-bold gap-2"
          >
            <RefreshCw className={isLoading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
            Refresh Queue
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border shadow-sm">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ref no, subject, branch or requester..."
            className="pl-9 h-9 text-xs rounded-xl"
          />
        </div>

        <Select value={purposeFilter} onValueChange={setPurposeFilter}>
          <SelectTrigger className="w-[180px] h-9 text-xs font-bold rounded-xl">
            <SelectValue placeholder="All Categories" />
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            <SelectItem value="all">All Request Purposes</SelectItem>
            <SelectItem value="permission_request">Permission Request</SelectItem>
            <SelectItem value="purchase_approval">Purchase Approval</SelectItem>
            <SelectItem value="duty_assignment">Duty Assignment</SelectItem>
            <SelectItem value="survey_assignment">Survey / Form</SelectItem>
            <SelectItem value="action_required">Action Required</SelectItem>
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px] h-9 text-xs font-bold rounded-xl">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            <SelectItem value="all">All Lifecycle Stages</SelectItem>
            <SelectItem value="Pending Approval">Pending Approval</SelectItem>
            <SelectItem value="Under Review">Under Review</SelectItem>
            <SelectItem value="Execution Pending">Execution Pending</SelectItem>
            <SelectItem value="Work in Progress">Work in Progress</SelectItem>
            <SelectItem value="Completion Submitted">Completion Submitted</SelectItem>
            <SelectItem value="Completed">Verified & Closed</SelectItem>
            <SelectItem value="Rejected">Rejected</SelectItem>
            <SelectItem value="Returned for Correction">Returned</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Requests Table */}
      <Card className="rounded-3xl border shadow-md bg-white dark:bg-slate-900 overflow-hidden">
        <Table>
          <TableHeader className="bg-slate-50/60 dark:bg-slate-800/40">
            <TableRow>
              <TableHead className="text-[10px] font-black uppercase">Ref Number &amp; Date</TableHead>
              <TableHead className="text-[10px] font-black uppercase">Branch &amp; Requester</TableHead>
              <TableHead className="text-[10px] font-black uppercase">Purpose &amp; Subject</TableHead>
              <TableHead className="text-[10px] font-black uppercase">Details</TableHead>
              <TableHead className="text-[10px] font-black uppercase">Current Stage</TableHead>
              <TableHead className="text-[10px] font-black uppercase text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-xs font-bold text-muted-foreground">
                  <RefreshCw className="h-4 w-4 animate-spin inline-block mr-2" /> Loading institutional requests...
                </TableCell>
              </TableRow>
            ) : filteredRequests.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-12 text-xs font-bold text-muted-foreground">
                  No requests matching the selected filters.
                </TableCell>
              </TableRow>
            ) : (
              filteredRequests.map((req) => (
                <TableRow key={req.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                  <TableCell className="font-mono text-xs font-bold">
                    <div className="text-slate-900 dark:text-white">{req.referenceNumber}</div>
                    <div className="text-[10px] text-muted-foreground font-normal">
                      {new Date(req.createdAt).toLocaleDateString()}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="font-bold text-slate-800 dark:text-slate-200">{req.branchName}</div>
                    <div className="text-[10px] text-muted-foreground">{req.requesterName}</div>
                  </TableCell>
                  <TableCell className="text-xs max-w-[280px]">
                    <div className="font-black text-primary capitalize text-[11px]">
                      {req.purpose.replace(/_/g, ' ')}
                    </div>
                    <div className="font-medium text-slate-700 dark:text-slate-300 truncate">
                      {req.subject}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">
                    {req.purchaseDetails && (
                      <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md inline-block">
                        ₹{req.purchaseDetails.estimatedAmount?.toLocaleString()} • {req.purchaseDetails.itemDescription}
                      </div>
                    )}
                    {req.dutyDetails && (
                      <div className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md inline-block">
                        {req.dutyDetails.dutyType} • {req.dutyDetails.staffInvolved?.length || 0} Staff
                      </div>
                    )}
                    {!req.purchaseDetails && !req.dutyDetails && (
                      <span className="text-[10px] text-muted-foreground">General institutional workflow</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {getStatusBadge(req.status)}
                    {req.officialResponse?.responseRefNumber && (
                      <div className="text-[9px] text-muted-foreground font-mono mt-1">
                        Decision Ref: {req.officialResponse.responseRefNumber}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    {mode === 'executive_approvals' && (req.status === 'Pending Approval' || req.status === 'Under Review') && (
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedRequest(req);
                          setResponseRefNumber('');
                          setDecisionRemarks('');
                          setDecisionModalOpen(true);
                        }}
                        className="h-8 rounded-xl text-xs font-black bg-primary text-white shadow-sm"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                        Receive Official Decision
                      </Button>
                    )}

                    {/* Completion submission for approved requests */}
                    {(req.status === 'Execution Pending' || req.status === 'Work in Progress') && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelectedRequest(req);
                          setCompletionRemarks('');
                          setCompletionModalOpen(true);
                        }}
                        className="h-8 rounded-xl text-xs font-bold border-indigo-300 text-indigo-700 bg-indigo-50/50"
                      >
                        <FileCheck2 className="h-3.5 w-3.5 mr-1" />
                        Submit Completion Evidence
                      </Button>
                    )}

                    {/* Executive verification of submitted completion */}
                    {mode === 'executive_approvals' && req.status === 'Completion Submitted' && (
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedRequest(req);
                          setVerifyCompletionRemarks('');
                          setVerifyCompletionModalOpen(true);
                        }}
                        className="h-8 rounded-xl text-xs font-black bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                        Verify Completion &amp; Close
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Decision Modal */}
      <Dialog open={decisionModalOpen} onOpenChange={setDecisionModalOpen}>
        <DialogContent className="max-w-xl rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-black flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Register &amp; Verify Official Decision Letter
            </DialogTitle>
            <DialogDescription className="text-xs">
              Every permission or purchase approval legally requires registering the official decision letter reference, issuing authority, and verifying officer.
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <form onSubmit={handleDecisionSubmit} className="space-y-4 pt-2">
              <div className="p-3 rounded-2xl bg-muted/40 border text-xs space-y-1">
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  Request Ref: <span className="font-mono text-primary">{selectedRequest.referenceNumber}</span>
                </div>
                <div>Subject: <span className="font-semibold">{selectedRequest.subject}</span></div>
                <div>Requesting Branch: <span className="font-semibold">{selectedRequest.branchName}</span></div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Executive Decision</Label>
                <Select value={decisionAction} onValueChange={(val: any) => setDecisionAction(val)}>
                  <SelectTrigger className="rounded-xl h-9 text-xs font-bold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl font-bold">
                    <SelectItem value="Approved" className="text-emerald-700">Approve Request</SelectItem>
                    <SelectItem value="Rejected" className="text-red-700">Reject Request (Retain Decision Record)</SelectItem>
                    <SelectItem value="Returned for Correction" className="text-amber-700">Return for Correction</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Decision Letter Reference No. *</Label>
                  <Input
                    required
                    value={responseRefNumber}
                    onChange={(e) => setResponseRefNumber(e.target.value)}
                    placeholder="e.g. SGPC Ledger/SEC/2026/8492"
                    className="rounded-xl h-9 text-xs font-mono font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Issuing Authority / Officer</Label>
                  <Input
                    value={responseIssuingAuthority}
                    onChange={(e) => setResponseIssuingAuthority(e.target.value)}
                    placeholder="Secretary / Executive Committee"
                    className="rounded-xl h-9 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Official Decision Remarks &amp; Conditions</Label>
                <Textarea
                  value={decisionRemarks}
                  onChange={(e) => setDecisionRemarks(e.target.value)}
                  placeholder="Specify sanctioned amount, duty terms, or correction instructions..."
                  className="rounded-xl text-xs h-20"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Signed Official Letter Attachment URL / Scan</Label>
                <Input
                  value={responseDocumentUrl}
                  onChange={(e) => setResponseDocumentUrl(e.target.value)}
                  placeholder="https://... or Inward DAK file reference"
                  className="rounded-xl h-9 text-xs"
                />
              </div>

              <DialogFooter className="pt-3">
                <Button type="button" variant="outline" onClick={() => setDecisionModalOpen(false)} className="rounded-xl text-xs font-bold">
                  Cancel
                </Button>
                <Button type="submit" disabled={isVerifyingResponse} className="rounded-xl text-xs font-black bg-primary text-white">
                  {isVerifyingResponse ? 'Verifying & Recording...' : 'Verify Official Decision'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Submit Completion Modal */}
      <Dialog open={completionModalOpen} onOpenChange={setCompletionModalOpen}>
        <DialogContent className="max-w-lg rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-black flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-indigo-600" />
              Submit Work Execution &amp; Completion Evidence
            </DialogTitle>
            <DialogDescription className="text-xs">
              Approved requests are not automatically completed. The assigned branch officer must submit completion remarks and evidence.
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <form onSubmit={handleCompletionSubmit} className="space-y-4 pt-2">
              <div className="p-3 rounded-2xl bg-muted/40 border text-xs">
                <div className="font-bold">Work: {selectedRequest.subject}</div>
                <div className="text-muted-foreground text-[10px]">Decision Ref: {selectedRequest.officialResponse?.responseRefNumber}</div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Execution Report / Completion Remarks *</Label>
                <Textarea
                  required
                  value={completionRemarks}
                  onChange={(e) => setCompletionRemarks(e.target.value)}
                  placeholder="Describe goods received, duty completed, or compliance executed..."
                  className="rounded-xl text-xs h-24"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Completion Evidence / Invoice Scan URL</Label>
                <Input
                  value={completionEvidenceUrl}
                  onChange={(e) => setCompletionEvidenceUrl(e.target.value)}
                  placeholder="Attachment URL or document identifier"
                  className="rounded-xl h-9 text-xs"
                />
              </div>

              <DialogFooter className="pt-3">
                <Button type="button" variant="outline" onClick={() => setCompletionModalOpen(false)} className="rounded-xl text-xs font-bold">
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmittingCompletion} className="rounded-xl text-xs font-black bg-indigo-600 text-white hover:bg-indigo-700">
                  {isSubmittingCompletion ? 'Submitting...' : 'Submit for Verification'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Verify Completion Modal */}
      <Dialog open={verifyCompletionModalOpen} onOpenChange={setVerifyCompletionModalOpen}>
        <DialogContent className="max-w-lg rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-xl font-black flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              Verify Work Completion &amp; Final Close
            </DialogTitle>
            <DialogDescription className="text-xs">
              Authorized Authority Verification: Confirm that the approved task has been executed in accordance with SGPC Ledger institutional guidelines.
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <form onSubmit={handleVerifyCompletionSubmit} className="space-y-4 pt-2">
              <div className="p-3 rounded-2xl bg-muted/40 border text-xs space-y-1">
                <div className="font-bold">Subject: {selectedRequest.subject}</div>
                <div>Submitted Remarks: {selectedRequest.completionEvidence?.completionRemarks}</div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Verification Note / Closure Order</Label>
                <Textarea
                  value={verifyCompletionRemarks}
                  onChange={(e) => setVerifyCompletionRemarks(e.target.value)}
                  placeholder="Execution verified satisfactorily against official sanction..."
                  className="rounded-xl text-xs h-20"
                />
              </div>

              <DialogFooter className="pt-3">
                <Button type="button" variant="outline" onClick={() => setVerifyCompletionModalOpen(false)} className="rounded-xl text-xs font-bold">
                  Cancel
                </Button>
                <Button type="submit" disabled={isVerifyingCompletion} className="rounded-xl text-xs font-black bg-emerald-600 text-white hover:bg-emerald-700">
                  {isVerifyingCompletion ? 'Closing...' : 'Confirm Verification & Close Request'}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
