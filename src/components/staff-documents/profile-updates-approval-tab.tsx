'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { sendHRVerificationAlertAction, sendProfileUpdateStatusNotificationAction } from '@/app/actions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { format, parseISO, isValid } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { 
  UserCheck, 
  ShieldCheck, 
  Clock, 
  History, 
  AlertCircle, 
  CheckCircle2, 
  XCircle, 
  Loader2, 
  Send, 
  Sparkles, 
  Trash2,
  ArrowRight,
  Eye,
  FileText,
  Building
} from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import type { StaffProfileUpdateRequest, Employee } from '@/lib/types';
import { cn } from '@/lib/utils';

export function ProfileUpdatesApprovalTab() {
  const { 
    staffProfileUpdateRequests, 
    employees, 
    allUsers,
    currentUser, 
    currentUserProfile, 
    currentUserRole,
    verifyStaffProfileUpdateRequestByHR,
    approveStaffProfileUpdateRequestFinal,
    rejectStaffProfileUpdateRequest,
    deleteStaffProfileUpdateRequest
  } = useData();

  const { toast } = useToast();

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';
  const isHR = currentUserProfile?.role === 'hr' || 
               currentUserProfile?.role === 'payroll_officer' || 
               currentUserProfile?.assignedDuties?.['canVerifyStaffData'] === true;
  const canApprove = isAdmin || isBranch || isHR;

  const defaultTab = (isAdmin || isBranch) ? 'stage2-branch' : isHR ? 'stage1-hr' : 'my-submissions';
  const [activeTab, setActiveTab] = React.useState<string>(defaultTab);

  const allReqs = staffProfileUpdateRequests || [];

  // Stage 1: Pending HR Review
  const stage1Pending = React.useMemo(() => {
    return allReqs.filter(r => r.status === 'Pending' || r.stage === 'HR_Review');
  }, [allReqs]);

  // Stage 2: Pending Admin Review
  const stage2Pending = React.useMemo(() => {
    return allReqs.filter(r => r.status === 'HR_Verified' || r.stage === 'Branch_Review');
  }, [allReqs]);

  // My submissions
  const mySubmissions = React.useMemo(() => {
    if (!currentUser) return [];
    return allReqs.filter(r => 
      r.requestedBy === currentUser.uid ||
      (r.requesterEmail && currentUser.email && r.requesterEmail.toLowerCase() === currentUser.email.toLowerCase())
    );
  }, [allReqs, currentUser]);

  // History (Approved / Rejected)
  const historyReqs = React.useMemo(() => {
    return allReqs.filter(r => r.status === 'Approved' || r.status === 'Rejected');
  }, [allReqs]);

  // Handle Stage 1 HR Verification & Forwarding
  const handleHRVerification = async (id: string, hrRemarks: string) => {
    try {
      const req = allReqs.find(r => r.id === id);
      const emp = req ? employees?.find(e => e.id === req.employeeId) : null;
      const hrName = currentUserProfile?.displayName || currentUser?.displayName || currentUser?.email || 'HR & Payroll Officer';

      await verifyStaffProfileUpdateRequestByHR(id, hrRemarks, hrName);

      // Dispatch alert email to Branch Admin
      const adminRecipients = (allUsers || [])
        .filter(u => (u.role === 'admin' || u.role === 'branch') && u.email)
        .map(u => u.email as string);

      if (adminRecipients.length > 0) {
        sendHRVerificationAlertAction({
          recipientEmails: adminRecipients,
          staffName: req?.employeeName || emp?.name || 'Staff Member',
          staffId: emp?.srNo ? `#${emp.srNo}` : emp?.id,
          branchName: currentUserProfile?.branchName || 'Institution Branch',
          requestType: 'Staff Profile Data Correction Requisition',
          hrVerifierName: hrName,
          hrRemarks: hrRemarks || 'Verified against submitted documentation and forwarded for final sanction.',
          details: {
            'Fields Modified': Object.keys(req?.proposedChanges || {}).join(', '),
            'Staff Justification': req?.reason || 'N/A',
            'Verification Status': 'Stage 1 Complete - Forwarded for Final Sanction',
          },
          actionUrl: typeof window !== 'undefined' ? `${window.location.origin}/dashboard/staff-documents` : undefined,
        }).catch(err => console.error('HR verification forward email error:', err));
      }

      toast({
        title: 'Stage 1 Complete: HR Verified & Forwarded',
        description: `Profile updates for ${req?.employeeName || 'staff'} have been forwarded to the Branch Admin for final database update.`
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Verification Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Handle Stage 2 Branch Admin Final Approval
  const handleFinalApproval = async (id: string, adminRemarks: string) => {
    try {
      const req = allReqs.find(r => r.id === id);
      const emp = req ? employees?.find(e => e.id === req.employeeId) : null;
      const adminName = currentUserProfile?.displayName || currentUser?.displayName || 'Branch Administration';
      const targetEmail = req?.requesterEmail || emp?.officialEmail || emp?.personalEmail || emp?.email;

      await approveStaffProfileUpdateRequestFinal(id, adminRemarks, adminName);

      if (targetEmail && req) {
        try {
          await sendProfileUpdateStatusNotificationAction({
            employeeName: req.employeeName || emp?.name || 'Staff Member',
            recipientEmail: targetEmail,
            fieldsUpdated: Object.keys(req.proposedChanges || {}),
            status: 'Approved',
            remarks: adminRemarks || 'Authorized and applied to institutional registry.',
            approverName: adminName,
            branchName: currentUserProfile?.branchName || 'Institutional Branch',
          });
        } catch (emailErr) {
          console.warn('[Profile Update Email Error]:', emailErr);
        }
      }

      toast({
        title: 'Profile Updates Authorized & Live',
        description: `Employee database updated successfully for ${req?.employeeName || 'staff'}. Email notice dispatched.`
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Approval Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Handle Rejection
  const handleRejection = async (id: string, rejectionReason: string) => {
    try {
      const req = allReqs.find(r => r.id === id);
      const emp = req ? employees?.find(e => e.id === req.employeeId) : null;
      const rejectedBy = currentUserProfile?.displayName || currentUser?.displayName || 'Institutional Administration';
      const targetEmail = req?.requesterEmail || emp?.officialEmail || emp?.personalEmail || emp?.email;

      await rejectStaffProfileUpdateRequest(id, rejectionReason, rejectedBy);

      if (targetEmail && req) {
        try {
          await sendProfileUpdateStatusNotificationAction({
            employeeName: req.employeeName || emp?.name || 'Staff Member',
            recipientEmail: targetEmail,
            fieldsUpdated: Object.keys(req.proposedChanges || {}),
            status: 'Rejected',
            remarks: rejectionReason || 'Requisition was declined during verification.',
            approverName: rejectedBy,
            branchName: currentUserProfile?.branchName || 'Institutional Branch',
          });
        } catch (emailErr) {
          console.warn('[Profile Rejection Email Error]:', emailErr);
        }
      }

      toast({
        title: 'Requisition Declined',
        description: `Profile update declined. Notice emailed to ${req?.employeeName || 'staff'}.`
      });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Rejection Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  return (
    <div className="space-y-6">
      {/* Navigation Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
        <div className="flex justify-center border-b">
          <TabsList className="bg-transparent h-auto p-0 gap-6 flex-wrap">
            {(isHR || isAdmin) && !isBranch && (
              <TabsTrigger value="stage1-hr" className="rounded-none border-b-2 border-transparent data-[state=active]:border-amber-500 data-[state=active]:bg-transparent px-3 pb-3 font-black uppercase text-xs tracking-widest flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-amber-500" />
                Stage 1: HR Verification
                {stage1Pending.length > 0 && (
                  <Badge variant="destructive" className="ml-1 h-5 px-1.5 font-black text-[10px] bg-amber-500 text-white animate-pulse">
                    {stage1Pending.length}
                  </Badge>
                )}
              </TabsTrigger>
            )}
            {(isAdmin || isBranch) && (
              <TabsTrigger value="stage2-branch" className="rounded-none border-b-2 border-transparent data-[state=active]:border-blue-600 data-[state=active]:bg-transparent px-3 pb-3 font-black uppercase text-xs tracking-widest flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-blue-600" />
                Stage 2: Branch Approval
                {stage2Pending.length > 0 && (
                  <Badge variant="destructive" className="ml-1 h-5 px-1.5 font-black text-[10px] bg-blue-600 text-white animate-pulse">
                    {stage2Pending.length}
                  </Badge>
                )}
              </TabsTrigger>
            )}
            {!isBranch && (
              <TabsTrigger value="my-submissions" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-3 pb-3 font-black uppercase text-xs tracking-widest flex items-center gap-2">
                <Clock className="h-4 w-4" />
                My Update Requests ({mySubmissions.length})
              </TabsTrigger>
            )}
            <TabsTrigger value="history" className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent px-3 pb-3 font-black uppercase text-xs tracking-widest flex items-center gap-2">
              <History className="h-4 w-4" />
              Audit Trail ({historyReqs.length})
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="pt-2">
          {/* Stage 1: HR Verification */}
          {(isHR || isAdmin) && !isBranch && (
            <TabsContent value="stage1-hr" className="m-0 focus-visible:ring-0">
              <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
                <CardHeader className="bg-amber-50/50 border-b py-6 px-10 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-xl font-black text-amber-900 flex items-center gap-2">
                      <UserCheck className="h-5 w-5 text-amber-600" />
                      Stage 1: HR &amp; Payroll Officer Verification Desk
                    </CardTitle>
                    <CardDescription className="font-medium text-amber-700">
                      Audit proposed staff profile updates, verify supporting evidence, add remarks, and forward to Branch.
                    </CardDescription>
                  </div>
                  <div className="text-xs font-black text-amber-800 uppercase tracking-widest bg-amber-100 px-3 py-1.5 rounded-xl">
                    {stage1Pending.length} Pending HR Review
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <ProfileUpdatesTable 
                    requests={stage1Pending}
                    stageMode="hr"
                    onHRVerify={handleHRVerification}
                    onFinalApprove={handleFinalApproval}
                    onReject={handleRejection}
                    onDelete={deleteStaffProfileUpdateRequest}
                    canApprove={canApprove}
                  />
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Stage 2: Branch Approval */}
          {(isAdmin || isBranch) && (
            <TabsContent value="stage2-branch" className="m-0 focus-visible:ring-0">
              <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
                <CardHeader className="bg-blue-50/50 border-b py-6 px-10 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-2xl font-black uppercase tracking-tighter text-blue-900 mb-1">
                      Stage 2: Branch Final Approval Desk
                    </CardTitle>
                    <CardDescription className="font-medium text-blue-700">
                      Sanction verified staff profile changes to automatically apply updates directly to the employee database record.
                    </CardDescription>
                  </div>
                  <div className="text-xs font-black text-blue-800 uppercase tracking-widest bg-blue-100 px-3 py-1.5 rounded-xl">
                    {stage2Pending.length} Ready for Final Sanction
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <ProfileUpdatesTable 
                    requests={stage2Pending}
                    stageMode="admin"
                    onHRVerify={handleHRVerification}
                    onFinalApprove={handleFinalApproval}
                    onReject={handleRejection}
                    onDelete={deleteStaffProfileUpdateRequest}
                    canApprove={canApprove}
                  />
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* My Submissions */}
          <TabsContent value="my-submissions" className="m-0 focus-visible:ring-0">
            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
              <CardHeader className="bg-muted/30 border-b py-6 px-10">
                <CardTitle className="text-xl font-black text-slate-900 flex items-center gap-2">
                  <Clock className="h-5 w-5 text-primary" />
                  My Profile Update Requisitions
                </CardTitle>
                <CardDescription className="font-medium">
                  Track the multi-tier approval progress of your submitted profile correction requests.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <ProfileUpdatesTable 
                  requests={mySubmissions}
                  stageMode="my-submissions"
                  onHRVerify={handleHRVerification}
                  onFinalApprove={handleFinalApproval}
                  onReject={handleRejection}
                  onDelete={deleteStaffProfileUpdateRequest}
                  canApprove={canApprove}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* History */}
          <TabsContent value="history" className="m-0 focus-visible:ring-0">
            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white">
              <CardHeader className="bg-muted/30 border-b py-6 px-10 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-xl font-black text-slate-900">Historical Profile Update Records</CardTitle>
                  <CardDescription className="font-medium">Audit logs of all processed and finalized profile updates.</CardDescription>
                </div>
                <div className="text-xs font-black text-muted-foreground uppercase">
                  {historyReqs.length} Archived Logs
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <ProfileUpdatesTable 
                  requests={historyReqs}
                  stageMode="history"
                  onHRVerify={handleHRVerification}
                  onFinalApprove={handleFinalApproval}
                  onReject={handleRejection}
                  onDelete={deleteStaffProfileUpdateRequest}
                  canApprove={canApprove}
                />
              </CardContent>
            </Card>
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
}

// Subcomponent: Profile Updates Table
function ProfileUpdatesTable({
  requests,
  stageMode,
  onHRVerify,
  onFinalApprove,
  onReject,
  onDelete,
  canApprove,
}: {
  requests: StaffProfileUpdateRequest[];
  stageMode: 'hr' | 'admin' | 'my-submissions' | 'history';
  onHRVerify: (id: string, hrRemarks: string) => Promise<void>;
  onFinalApprove: (id: string, branchRemarks: string) => Promise<void>;
  onReject: (id: string, reason: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  canApprove: boolean;
}) {
  if (requests.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-muted-foreground opacity-50 p-20 text-center">
        <AlertCircle className="h-12 w-12 mb-4 text-slate-400" />
        <p className="font-black uppercase text-xs tracking-widest leading-relaxed">
          {stageMode === 'hr' ? 'No profile update requests awaiting HR verification.' :
           stageMode === 'admin' ? 'No requests awaiting final admin authorization.' :
           stageMode === 'my-submissions' ? 'You have not submitted any profile correction requests.' :
           'No historical records found.'}
        </p>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader className="bg-muted/50 border-none">
        <TableRow className="border-none text-[10px] font-black uppercase tracking-widest py-4">
          <TableHead className="pl-10 py-4">Staff Member</TableHead>
          <TableHead className="text-[10px] font-black uppercase tracking-widest">Proposed Changes (Diff)</TableHead>
          <TableHead className="text-[10px] font-black uppercase tracking-widest">Reason / Notes</TableHead>
          <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Status &amp; Stage</TableHead>
          <TableHead className="text-right pr-10 text-[10px] font-black uppercase tracking-widest">Audit Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {requests.map(r => (
          <TableRow key={r.id} className="border-muted/50 hover:bg-muted/5 transition-colors">
            <TableCell className="pl-10 py-5">
              <div className="font-black text-sm uppercase tracking-tight text-slate-900">{r.employeeName}</div>
              <div className="text-[9px] font-bold text-muted-foreground uppercase">
                {r.requesterEmail || 'Staff Member'} • {r.createdAt ? format(new Date(r.createdAt), 'dd MMM yyyy HH:mm') : ''}
              </div>
            </TableCell>
            <TableCell className="max-w-[400px]">
              <div className="space-y-1.5">
                {Object.entries(r.proposedChanges || {}).map(([key, val]) => {
                  const prev = (r.previousValues as Record<string, unknown>)?.[key] ?? 'N/A';
                  return (
                    <div key={key} className="text-xs font-mono p-2 rounded-xl bg-slate-50 border border-slate-200">
                      <span className="font-bold text-slate-600 uppercase text-[9px] block tracking-wider">{key}:</span>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-red-600 line-through truncate max-w-[150px]">{String(prev)}</span>
                        <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                        <span className="text-green-700 font-bold truncate max-w-[180px]">{String(val)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </TableCell>
            <TableCell className="max-w-[260px]">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-600 italic">&quot;{r.reason}&quot;</p>
                {r.hrRemarks && (
                  <div className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                    HR Note: {r.hrRemarks} ({r.hrVerifiedBy})
                  </div>
                )}
                {r.rejectionReason && (
                  <div className="text-[10px] font-bold text-red-700 bg-red-50 px-2 py-0.5 rounded-md border border-red-200">
                    Declined Reason: {r.rejectionReason}
                  </div>
                )}
              </div>
            </TableCell>
            <TableCell className="text-center">
              {r.status === 'Approved' ? (
                <Badge className="bg-green-600 text-white font-black text-[9px] uppercase px-2 py-0.5">
                  ✓ Authorized Live
                </Badge>
              ) : r.status === 'Rejected' ? (
                <Badge variant="destructive" className="font-black text-[9px] uppercase px-2 py-0.5">
                  ✕ Declined
                </Badge>
              ) : r.status === 'HR_Verified' || r.stage === 'Branch_Review' ? (
                <Badge className="bg-blue-600 text-white font-black text-[9px] uppercase px-2 py-0.5 animate-pulse">
                  Stage 2: Pending Branch
                </Badge>
              ) : (
                <Badge className="bg-amber-500 text-white font-black text-[9px] uppercase px-2 py-0.5">
                  Stage 1: Pending HR
                </Badge>
              )}
            </TableCell>
            <TableCell className="text-right pr-10">
              <div className="flex items-center justify-end gap-2">
                {/* Stage 1 Actions */}
                {(stageMode === 'hr' || (canApprove && (r.status === 'Pending' || r.stage === 'HR_Review'))) && (
                  <>
                    <HRVerifyProfileDialog request={r} onVerify={onHRVerify} />
                    <RejectProfileDialog request={r} onReject={onReject} />
                  </>
                )}

                {/* Stage 2 Actions */}
                {(stageMode === 'admin' || (canApprove && (r.status === 'HR_Verified' || r.stage === 'Branch_Review'))) && (
                  <>
                    <BranchApproveProfileDialog request={r} onApprove={onFinalApprove} />
                    <RejectProfileDialog request={r} onReject={onReject} />
                  </>
                )}

                {canApprove && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                      <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl font-black">Archive Requisition?</AlertDialogTitle>
                        <AlertDialogDescription className="font-medium text-sm">This will permanently remove this profile update log.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => onDelete(r.id)} className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg px-8">Delete Permanently</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// Stage 1 HR Verification Dialog for Profile Updates
function HRVerifyProfileDialog({
  request,
  onVerify
}: {
  request: StaffProfileUpdateRequest;
  onVerify: (id: string, hrRemarks: string) => Promise<void>;
}) {
  const [open, setOpen] = React.useState(false);
  const [hrRemarks, setHrRemarks] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleConfirm = async () => {
    setIsSubmitting(true);
    try {
      await onVerify(request.id, hrRemarks);
      setOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-8 rounded-xl font-black text-[9px] uppercase shadow-md bg-amber-500 hover:bg-amber-600 text-white gap-1.5">
          <UserCheck className="h-3.5 w-3.5" /> Verify &amp; Forward
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-6 bg-amber-500 text-white rounded-t-[2.5rem]">
          <DialogTitle className="text-xl font-black text-white">Stage 1: HR Profile Verification</DialogTitle>
          <DialogDescription className="text-white/80 font-medium text-xs">
            Verify proposed changes for {request.employeeName} and forward to Branch Admin.
          </DialogDescription>
        </DialogHeader>
        <div className="p-6 space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-black uppercase text-slate-500">HR Verification Remarks</Label>
            <Textarea 
              placeholder="e.g., Bank passbook copy verified. Changes recommended for approval." 
              value={hrRemarks} 
              onChange={e => setHrRemarks(e.target.value)}
              className="min-h-[80px] rounded-2xl bg-muted/50 border-none font-medium resize-none p-3"
            />
          </div>
        </div>
        <DialogFooter className="p-6 border-t gap-2">
          <Button variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
          <Button className="rounded-xl font-black bg-amber-500 hover:bg-amber-600 text-white gap-2" onClick={handleConfirm} disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Verify &amp; Forward to Branch
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Stage 2 Branch Approval Dialog for Profile Updates
function BranchApproveProfileDialog({
  request,
  onApprove
}: {
  request: StaffProfileUpdateRequest;
  onApprove: (id: string, branchRemarks: string) => Promise<void>;
}) {
  const [open, setOpen] = React.useState(false);
  const [branchRemarks, setBranchRemarks] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleConfirm = async () => {
    setIsSubmitting(true);
    try {
      await onApprove(request.id, branchRemarks);
      setOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-8 rounded-xl font-black text-[9px] uppercase shadow-md bg-green-600 hover:bg-green-700 text-white gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5" /> Sanction &amp; Apply
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-6 bg-green-600 text-white rounded-t-[2.5rem]">
          <DialogTitle className="text-xl font-black text-white">Stage 2: Final Sanction &amp; Sync</DialogTitle>
          <DialogDescription className="text-white/80 font-medium text-xs">
            Authorize changes for {request.employeeName}. Changes will immediately update the official employee record.
          </DialogDescription>
        </DialogHeader>
        <div className="p-6 space-y-4">
          {request.hrRemarks && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
              <p className="text-[10px] font-black uppercase tracking-wider">HR Officer Remarks</p>
              <p className="text-xs font-medium mt-0.5">&quot;{request.hrRemarks}&quot;</p>
              {request.hrVerifiedBy && (
                <p className="text-[9px] font-bold text-amber-700 mt-1">Verified by: {request.hrVerifiedBy}</p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-black uppercase text-slate-500">Branch Approval Remarks (Optional)</Label>
            <Textarea 
              placeholder="e.g., Authorized by Branch. Updated in system." 
              value={branchRemarks} 
              onChange={e => setBranchRemarks(e.target.value)}
              className="min-h-[80px] rounded-2xl bg-muted/50 border-none font-medium resize-none p-3"
            />
          </div>
        </div>
        <DialogFooter className="p-6 border-t gap-2">
          <Button variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
          <Button className="rounded-xl font-black bg-green-600 hover:bg-green-700 text-white gap-2" onClick={handleConfirm} disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Apply Live &amp; Alert Staff
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Decline / Reject Dialog for Profile Updates
function RejectProfileDialog({
  request,
  onReject
}: {
  request: StaffProfileUpdateRequest;
  onReject: (id: string, reason: string) => Promise<void>;
}) {
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleConfirm = async () => {
    if (!reason.trim()) return;
    setIsSubmitting(true);
    try {
      await onReject(request.id, reason);
      setOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="h-8 rounded-xl font-black text-[9px] uppercase text-red-600 hover:bg-red-50 gap-1">
          <XCircle className="h-3.5 w-3.5" /> Decline
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-6 bg-red-600 text-white rounded-t-[2.5rem]">
          <DialogTitle className="text-xl font-black text-white">Decline Profile Update</DialogTitle>
          <DialogDescription className="text-white/80 font-medium text-xs">
            Specify reason for rejection. This will be emailed to {request.employeeName}.
          </DialogDescription>
        </DialogHeader>
        <div className="p-6 space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-black uppercase text-slate-500">Reason for Declining*</Label>
            <Textarea 
              placeholder="e.g., IFSC code does not match bank branch. Please provide updated bank passbook copy." 
              value={reason} 
              onChange={e => setReason(e.target.value)}
              className="min-h-[100px] rounded-2xl bg-muted/50 border-none font-medium resize-none p-3"
            />
          </div>
        </div>
        <DialogFooter className="p-6 border-t gap-2">
          <Button variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
          <Button className="rounded-xl font-black bg-red-600 hover:bg-red-700 text-white gap-2" onClick={handleConfirm} disabled={isSubmitting || !reason.trim()}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
            Decline &amp; Send Notice
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
