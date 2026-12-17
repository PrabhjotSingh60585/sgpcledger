'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RotateCcw,
  FileCheck2,
  Paperclip,
  Upload,
  UserCheck,
  Building2,
  Calendar,
  X,
  ExternalLink,
  Loader2,
  Send,
  Eye,
  History,
} from 'lucide-react';
import type { DispatchLetter, OutwardDispatchDocument } from '@/lib/types';
import { format, isValid } from 'date-fns';

const HO_DEPARTMENTS = [
  'Education Directorate',
  'Accounts & Audit Department',
  'General Administration',
  'Legal & Land Cell',
  'Dharam Parchar Committee',
  'Engineering & Estate',
  'Personnel & HR Branch',
  'Secretary Secretariat',
  'Inspection & Vigilance',
];

interface HoDutyActionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dispatch: DispatchLetter | null;
  onSuccess?: () => void;
  onOpenPrint?: (dispatch: DispatchLetter) => void;
}

export function HoDutyActionDialog({
  open,
  onOpenChange,
  dispatch,
  onSuccess,
  onOpenPrint,
}: HoDutyActionDialogProps) {
  const { currentUser, currentUserProfile, currentUserRole, safeNonAdminUsers } = useData();
  const { toast } = useToast();

  const isHeadOffice = currentUserProfile?.role === 'head_office';
  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'super-admin';
  const canManageDuty = isHeadOffice || isAdmin;

  // Tabs / Active Action View
  const [activeAction, setActiveAction] = React.useState<'overview' | 'start' | 'complete' | 'reassign' | 'return' | 'reopen'>('overview');

  // Action Inputs
  const [hoDepartment, setHoDepartment] = React.useState('');
  const [assignedOfficerId, setAssignedOfficerId] = React.useState('');
  const [dueDate, setDueDate] = React.useState('');
  const [instructions, setInstructions] = React.useState('');
  const [dutyRemarks, setDutyRemarks] = React.useState('');
  const [completionRemarks, setCompletionRemarks] = React.useState('');
  const [actionTakenReport, setActionTakenReport] = React.useState('');
  const [reopenReason, setReopenReason] = React.useState('');
  const [returnRemarks, setReturnRemarks] = React.useState('');

  // Evidence upload
  const [evidenceDocs, setEvidenceDocs] = React.useState<OutwardDispatchDocument[]>([]);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (dispatch && open) {
      setHoDepartment(dispatch.hoDepartment || 'Education Directorate');
      setAssignedOfficerId(dispatch.assignedOfficerId || '');
      setDueDate(dispatch.dueDate || '');
      setInstructions(dispatch.instructions || '');
      setDutyRemarks(dispatch.dutyRemarks || '');
      setCompletionRemarks(dispatch.completionRemarks || '');
      setActionTakenReport(dispatch.actionTakenReport || '');
      setEvidenceDocs([]);
      setReturnRemarks('');
      setReopenReason('');
      setActiveAction('overview');
    }
  }, [dispatch, open]);

  if (!dispatch) return null;

  // Handle evidence file upload
  const handleEvidenceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      if (file.size > 10 * 1024 * 1024) {
        toast({ variant: 'destructive', title: 'File Too Large', description: `${file.name} exceeds 10 MB limit.` });
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        const newDoc: OutwardDispatchDocument = {
          id: `ev_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          name: file.name,
          url: dataUrl,
          size: file.size,
          type: file.type,
          uploadedAt: new Date().toISOString(),
          uploadedBy: currentUser?.uid,
          uploadedByName: currentUserProfile?.displayName || 'HO Officer',
        };
        setEvidenceDocs((prev) => [...prev, newDoc]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeEvidenceDoc = (id: string) => {
    setEvidenceDocs((prev) => prev.filter((d) => d.id !== id));
  };

  // Dispatch Action API Call
  const handleExecuteAction = async (action: 'assign_duty' | 'start_duty' | 'complete_duty' | 'return_duty' | 'reopen_duty') => {
    if (!canManageDuty) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'Branch users cannot update or complete Head Office duties. Only authorized Head Office personnel can perform this action.',
      });
      return;
    }

    if (action === 'complete_duty' && !completionRemarks.trim()) {
      toast({
        variant: 'destructive',
        title: 'Completion Remarks Mandatory',
        description: 'You must provide a clear completion remark and action-taken summary to complete this duty.',
      });
      return;
    }

    if (action === 'return_duty' && !returnRemarks.trim()) {
      toast({
        variant: 'destructive',
        title: 'Reason for Return Mandatory',
        description: 'Please describe the deficiencies or corrections required.',
      });
      return;
    }

    if (action === 'reopen_duty' && !reopenReason.trim()) {
      toast({
        variant: 'destructive',
        title: 'Reopening Reason Required',
        description: 'Provide an authorized audit rationale for reopening this completed duty.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const assignedOfficer = safeNonAdminUsers?.find((u) => u.id === assignedOfficerId);

      const payload = {
        action,
        dispatchId: dispatch.id,
        data: {
          hoDepartment,
          assignedOfficerId,
          assignedOfficerName: assignedOfficer?.displayName || undefined,
          assignedOfficerEmail: assignedOfficer?.email || undefined,
          dueDate,
          instructions,
          remarks: action === 'start_duty' ? dutyRemarks : returnRemarks,
          completionRemarks: completionRemarks.trim(),
          actionTakenReport: actionTakenReport.trim() || completionRemarks.trim(),
          dutyEvidenceDocuments: evidenceDocs,
          reopenReason: reopenReason.trim(),
        },
      };

      const token = await currentUser?.getIdToken();
      const res = await fetch('/api/communication/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to update Head Office duty.');
      }

      toast({
        title: 'Duty Status Updated',
        description: json.message || 'Operation recorded in immutable audit log.',
      });

      onOpenChange(false);
      if (onSuccess) onSuccess();
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Duty Update Failed',
        description: (err instanceof Error ? err.message : String(err)),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isOverdue =
    dispatch.dueDate &&
    new Date(dispatch.dueDate).getTime() < new Date().setHours(0, 0, 0, 0) &&
    dispatch.dutyStatus !== 'Completed';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl p-0 gap-0 border-none shadow-2xl">
        <DialogHeader className="bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-900 text-white p-6 rounded-t-3xl sticky top-0 z-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-indigo-500/20 text-indigo-300 flex items-center justify-center backdrop-blur-md">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white flex items-center gap-2">
                  Head Office Duty Tracking
                  <Badge
                    className={
                      dispatch.dutyStatus === 'Completed'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                        : dispatch.dutyStatus === 'In Progress'
                        ? 'bg-blue-500/20 text-blue-300 border-blue-400/30'
                        : isOverdue
                        ? 'bg-rose-500/20 text-rose-300 border-rose-400/30 animate-pulse'
                        : 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                    }
                  >
                    {isOverdue ? 'Overdue' : dispatch.dutyStatus || 'Pending'}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-white/70">
                  Ref: <span className="font-mono text-white font-bold">{dispatch.dispatchNo}</span> | Originated by:{' '}
                  {dispatch.senderOffice || 'Branch Office'}
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {onOpenPrint && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenPrint(dispatch)}
                  className="bg-white/10 hover:bg-white/20 text-white border-white/20 rounded-xl text-xs"
                >
                  Print Report
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="p-6 space-y-6">
          {/* Dispatch Summary Card */}
          <div className="bg-slate-50 dark:bg-slate-900/50 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Subject</span>
                <h4 className="text-base font-black text-slate-900 dark:text-slate-100">{dispatch.subject}</h4>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Letter Date</span>
                <p className="text-xs font-bold font-mono">
                  {isValid(new Date(dispatch.date)) ? format(new Date(dispatch.date), 'dd MMM yyyy') : dispatch.date}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs pt-1">
              <div>
                <span className="text-[10px] text-muted-foreground uppercase font-bold">Category</span>
                <p className="font-bold">{dispatch.category || 'General'}</p>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground uppercase font-bold">Priority</span>
                <p className="font-bold text-amber-600">{dispatch.priority || 'Normal'}</p>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground uppercase font-bold">Dispatch Method</span>
                <p className="font-bold">{dispatch.dispatchMethod || 'Speed Post'}</p>
              </div>
              <div>
                <span className="text-[10px] text-muted-foreground uppercase font-bold">Postal Tracking</span>
                <p className="font-bold font-mono text-primary truncate">
                  {dispatch.trackingNumber ? (
                    <a
                      href={dispatch.trackingUrl || `https://www.indiapost.gov.in`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:underline text-indigo-600"
                    >
                      {dispatch.trackingNumber} <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    'Not Available'
                  )}
                </p>
              </div>
            </div>

            {dispatch.content && (
              <div className="pt-2">
                <span className="text-[10px] text-muted-foreground uppercase font-bold">Description / Directive</span>
                <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed bg-white dark:bg-slate-900 p-3 rounded-xl border">
                  {dispatch.content}
                </p>
              </div>
            )}

            {/* Document Links */}
            {(dispatch.originalLetterUrl || (dispatch.supportingDocuments && dispatch.supportingDocuments.length > 0)) && (
              <div className="pt-2 flex flex-wrap items-center gap-2">
                {dispatch.originalLetterUrl && (
                  <a
                    href={dispatch.originalLetterUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={dispatch.originalLetterName || 'original-letter.pdf'}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-xs font-bold transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5" /> View Original Letter ({dispatch.originalLetterName || 'PDF'})
                  </a>
                )}
                {dispatch.supportingDocuments?.map((doc) => (
                  <a
                    key={doc.id}
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={doc.name}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-xl text-xs font-medium transition-colors"
                  >
                    <Paperclip className="h-3.5 w-3.5" /> {doc.name}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Current Duty Allocation Status */}
          <div className="bg-indigo-50/60 dark:bg-indigo-950/30 p-4 rounded-2xl border border-indigo-200 dark:border-indigo-900 space-y-3">
            <h5 className="text-xs font-black uppercase tracking-wider text-indigo-950 dark:text-indigo-200 flex items-center justify-between">
              <span>Current Allocation &amp; Compliance Target</span>
              {isOverdue && (
                <Badge className="bg-rose-600 text-white border-none text-[10px] font-black">OVERDUE DUTY</Badge>
              )}
            </h5>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border">
                <span className="text-[10px] text-muted-foreground uppercase font-bold">HO Department</span>
                <p className="font-black text-indigo-950 dark:text-indigo-200">
                  {dispatch.hoDepartment || 'General Administration'}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border">
                <span className="text-[10px] text-muted-foreground uppercase font-bold">Assigned Officer</span>
                <p className="font-black text-indigo-950 dark:text-indigo-200">
                  {dispatch.assignedOfficerName || dispatch.assignedOfficerEmail || 'Department Pool'}
                </p>
              </div>
              <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border">
                <span className="text-[10px] text-muted-foreground uppercase font-bold">Required Due Date</span>
                <p className={`font-black font-mono ${isOverdue ? 'text-rose-600' : 'text-slate-800 dark:text-slate-200'}`}>
                  {dispatch.dueDate ? format(new Date(dispatch.dueDate), 'dd MMM yyyy') : 'No Target Set'}
                </p>
              </div>
            </div>

            {dispatch.instructions && (
              <p className="text-xs text-indigo-900 dark:text-indigo-300 bg-white/70 dark:bg-slate-900/70 p-2.5 rounded-xl border border-indigo-100 dark:border-indigo-900">
                <b>Instructions:</b> {dispatch.instructions}
              </p>
            )}
          </div>

          {/* Action Navigation Tabs for Head Office / Admin */}
          {canManageDuty && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2 border-b pb-3">
                <Button
                  type="button"
                  size="sm"
                  variant={activeAction === 'overview' ? 'default' : 'outline'}
                  onClick={() => setActiveAction('overview')}
                  className="rounded-xl text-xs font-bold"
                >
                  <History className="h-3.5 w-3.5 mr-1" /> Audit History
                </Button>

                {dispatch.dutyStatus !== 'Completed' && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant={activeAction === 'start' ? 'default' : 'outline'}
                      onClick={() => setActiveAction('start')}
                      className="rounded-xl text-xs font-bold border-blue-300 text-blue-700 bg-blue-50/50 hover:bg-blue-100"
                    >
                      <Clock className="h-3.5 w-3.5 mr-1 text-blue-600" /> Mark In Progress
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant={activeAction === 'complete' ? 'default' : 'outline'}
                      onClick={() => setActiveAction('complete')}
                      className="rounded-xl text-xs font-bold border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-600" /> Execute Completion
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant={activeAction === 'reassign' ? 'default' : 'outline'}
                      onClick={() => setActiveAction('reassign')}
                      className="rounded-xl text-xs font-bold"
                    >
                      <UserCheck className="h-3.5 w-3.5 mr-1" /> Reassign Duty
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant={activeAction === 'return' ? 'default' : 'outline'}
                      onClick={() => setActiveAction('return')}
                      className="rounded-xl text-xs font-bold border-amber-300 text-amber-800 hover:bg-amber-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5 mr-1 text-amber-600" /> Return for Correction
                    </Button>
                  </>
                )}

                {dispatch.dutyStatus === 'Completed' && (
                  <Button
                    type="button"
                    size="sm"
                    variant={activeAction === 'reopen' ? 'default' : 'outline'}
                    onClick={() => setActiveAction('reopen')}
                    className="rounded-xl text-xs font-bold border-purple-300 text-purple-800 hover:bg-purple-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1 text-purple-600" /> Reopen Duty
                  </Button>
                )}
              </div>

              {/* ACTION FORM: START DUTY (IN PROGRESS) */}
              {activeAction === 'start' && (
                <div className="bg-blue-50/50 dark:bg-blue-950/20 p-4 rounded-2xl border border-blue-200 dark:border-blue-900 space-y-3">
                  <h5 className="text-xs font-black uppercase text-blue-950 dark:text-blue-200">
                    Initiate Action &amp; Mark In Progress
                  </h5>
                  <p className="text-[11px] text-blue-700 dark:text-blue-300">
                    Record that Head Office has commenced active review, file movement, or inspection.
                  </p>
                  <div>
                    <Label className="text-xs font-bold">Action Initiation Remarks</Label>
                    <Textarea
                      value={dutyRemarks}
                      onChange={(e) => setDutyRemarks(e.target.value)}
                      placeholder="e.g. File forwarded to Finance Committee for budget scrutiny..."
                      className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={() => handleExecuteAction('start_duty')}
                    disabled={isSubmitting}
                    className="rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white"
                  >
                    {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null} Set Duty In Progress
                  </Button>
                </div>
              )}

              {/* ACTION FORM: COMPLETE DUTY */}
              {activeAction === 'complete' && (
                <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-5 rounded-2xl border-2 border-emerald-300 dark:border-emerald-800 space-y-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    <div>
                      <h5 className="text-xs font-black uppercase text-emerald-950 dark:text-emerald-200">
                        Formal Duty Completion &amp; Sign-off
                      </h5>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                        <b>Critical Rule:</b> Completion requires explicit remarks and evidence. Originating branch will be notified.
                      </p>
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                      Action Taken Summary &amp; Completion Remarks <span className="text-destructive">*</span>
                    </Label>
                    <Textarea
                      value={completionRemarks}
                      onChange={(e) => setCompletionRemarks(e.target.value)}
                      placeholder="Detail the sanction issued, resolution enacted, cheque disbursed, or inspection completed..."
                      rows={3}
                      className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900 border-emerald-200"
                    />
                  </div>

                  <div>
                    <Label className="text-xs font-bold text-emerald-950 dark:text-emerald-200">
                      Upload Action-Taken Evidence / Sanction Order (Optional)
                    </Label>
                    <div className="mt-1.5 flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors">
                        <Upload className="h-3.5 w-3.5" /> Attach Order / Evidence
                        <input type="file" multiple accept=".pdf,image/*" onChange={handleEvidenceUpload} className="hidden" />
                      </label>
                      <span className="text-[11px] text-muted-foreground">PDF or scan of approval / notification</span>
                    </div>

                    {evidenceDocs.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {evidenceDocs.map((doc) => (
                          <div key={doc.id} className="bg-white dark:bg-slate-900 border rounded-xl px-3 py-1.5 flex items-center justify-between text-xs">
                            <span className="truncate">{doc.name}</span>
                            <Button type="button" variant="ghost" size="icon" onClick={() => removeEvidenceDoc(doc.id)} className="h-6 w-6 text-destructive">
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <Button
                    type="button"
                    onClick={() => handleExecuteAction('complete_duty')}
                    disabled={isSubmitting}
                    className="rounded-xl text-xs font-black shadow-lg bg-emerald-600 hover:bg-emerald-700 text-white min-w-[180px]"
                  >
                    {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <CheckCircle2 className="h-3.5 w-3.5 mr-1" />}
                    Confirm &amp; Finalize Duty
                  </Button>
                </div>
              )}

              {/* ACTION FORM: REASSIGN DUTY */}
              {activeAction === 'reassign' && (
                <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-2xl border space-y-3">
                  <h5 className="text-xs font-black uppercase">Reassign Head Office Department &amp; Officer</h5>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <Label className="text-xs font-bold">HO Department</Label>
                      <Select value={hoDepartment} onValueChange={setHoDepartment}>
                        <SelectTrigger className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          {HO_DEPARTMENTS.map((dept) => (
                            <SelectItem key={dept} value={dept} className="text-xs">
                              {dept}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label className="text-xs font-bold">Designated Officer</Label>
                      <Select value={assignedOfficerId} onValueChange={setAssignedOfficerId}>
                        <SelectTrigger className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900">
                          <SelectValue placeholder="Department Pool" />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="UNASSIGNED" className="text-xs">
                            Department Pool
                          </SelectItem>
                          {safeNonAdminUsers?.map((u) => (
                            <SelectItem key={u.id || u.uid} value={u.id || u.uid} className="text-xs">
                              {u.displayName || u.email}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Label className="text-xs font-bold">Due Date</Label>
                      <Input
                        type="date"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs font-bold">Updated Instructions</Label>
                    <Input
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Special handling instructions..."
                      className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900"
                    />
                  </div>

                  <Button
                    type="button"
                    onClick={() => handleExecuteAction('assign_duty')}
                    disabled={isSubmitting}
                    className="rounded-xl text-xs font-bold"
                  >
                    {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null} Save Assignment
                  </Button>
                </div>
              )}

              {/* ACTION FORM: RETURN FOR CORRECTION */}
              {activeAction === 'return' && (
                <div className="bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-2xl border border-amber-200 dark:border-amber-900 space-y-3">
                  <h5 className="text-xs font-black uppercase text-amber-950 dark:text-amber-200">
                    Return Dispatch to Branch for Correction
                  </h5>
                  <div>
                    <Label className="text-xs font-bold">Reason for Return / Missing Documents <span className="text-destructive">*</span></Label>
                    <Textarea
                      value={returnRemarks}
                      onChange={(e) => setReturnRemarks(e.target.value)}
                      placeholder="Explain what corrections or missing enclosures are needed from the branch..."
                      className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={() => handleExecuteAction('return_duty')}
                    disabled={isSubmitting}
                    className="rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white"
                  >
                    {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null} Return to Branch
                  </Button>
                </div>
              )}

              {/* ACTION FORM: REOPEN COMPLETED DUTY */}
              {activeAction === 'reopen' && (
                <div className="bg-purple-50/50 dark:bg-purple-950/20 p-4 rounded-2xl border border-purple-200 dark:border-purple-900 space-y-3">
                  <h5 className="text-xs font-black uppercase text-purple-950 dark:text-purple-200">
                    Reopen Completed Duty
                  </h5>
                  <p className="text-[11px] text-purple-700 dark:text-purple-300">
                    Reopening will transition the duty back to In Progress and log an authorized audit entry.
                  </p>
                  <div>
                    <Label className="text-xs font-bold">Audit Rationale for Reopening <span className="text-destructive">*</span></Label>
                    <Textarea
                      value={reopenReason}
                      onChange={(e) => setReopenReason(e.target.value)}
                      placeholder="State the audit finding or additional requirement necessitating reopening..."
                      className="mt-1 text-xs rounded-xl bg-white dark:bg-slate-900"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={() => handleExecuteAction('reopen_duty')}
                    disabled={isSubmitting}
                    className="rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white"
                  >
                    {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null} Confirm Reopen
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Completion Details Display (if already completed) */}
          {dispatch.dutyStatus === 'Completed' && (
            <div className="bg-emerald-50/80 dark:bg-emerald-950/40 p-4 rounded-2xl border border-emerald-300 dark:border-emerald-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Duty Officially Completed
                </span>
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                  {dispatch.completedAt ? format(new Date(dispatch.completedAt), 'dd MMM yyyy, HH:mm') : ''}
                </span>
              </div>
              <p className="text-xs text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 p-3 rounded-xl border">
                <b>Action Taken:</b> {dispatch.completionRemarks || dispatch.actionTakenReport}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Signed off by: <b className="text-slate-900 dark:text-slate-100">{dispatch.completedByName || 'Head Office Officer'}</b>
              </p>

              {dispatch.dutyEvidenceDocuments && dispatch.dutyEvidenceDocuments.length > 0 && (
                <div className="pt-2 flex flex-wrap gap-2">
                  {dispatch.dutyEvidenceDocuments.map((ev) => (
                    <a
                      key={ev.id}
                      href={ev.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={ev.name}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-slate-900 border rounded-lg text-[11px] font-medium text-emerald-700 hover:underline"
                    >
                      <Paperclip className="h-3 w-3" /> {ev.name}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Immutable Audit Trail Timeline */}
          <div className="space-y-3 pt-2">
            <h5 className="text-xs font-black uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <History className="h-4 w-4" />
              Immutable Audit Log &amp; Lifecycle Timeline
            </h5>

            {dispatch.auditTrail && dispatch.auditTrail.length > 0 ? (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {dispatch.auditTrail.map((log) => (
                  <div
                    key={log.id}
                    className="bg-white dark:bg-slate-900 p-3 rounded-xl border text-xs flex items-start justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[9px] font-bold uppercase">
                          {log.action}
                        </Badge>
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">{log.actorName}</span>
                        <span className="text-[10px] text-muted-foreground">({log.actorRole})</span>
                      </div>
                      {log.remarks && <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">{log.remarks}</p>}
                    </div>
                    <span className="text-[10px] text-muted-foreground shrink-0 font-mono">
                      {isValid(new Date(log.timestamp)) ? format(new Date(log.timestamp), 'dd/MM/yyyy HH:mm') : log.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border">
                Initial dispatch registered. No secondary audit events logged yet.
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-4 rounded-b-3xl">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="rounded-2xl text-xs font-bold">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
