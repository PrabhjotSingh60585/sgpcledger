'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  FileText,
  Send,
  Printer,
  FileDown,
  CheckCircle2,
  XCircle,
  RotateCcw,
  History as HistoryIcon,
  Clock,
  Save,
  Loader2,
} from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

export interface WorkflowHistoryStep {
  stepIndex?: number;
  stepRole?: string;
  action?: string;
  actionByName?: string;
  timestamp?: string;
  comments?: string;
}

export interface WorkflowActionBarProps {
  recordId: string;
  recordTitle?: string;
  status: string;
  stage?: string;
  canEdit?: boolean;
  canSubmit?: boolean;
  canApprove?: boolean;
  canReject?: boolean;
  canReturn?: boolean;
  canPrint?: boolean;
  canExport?: boolean;
  onSaveDraft?: () => void | Promise<void>;
  onSubmit?: () => void | Promise<void>;
  onApprove?: (comments?: string) => void | Promise<void>;
  onReject?: (comments?: string) => void | Promise<void>;
  onReturn?: (comments?: string) => void | Promise<void>;
  onPrint?: () => void;
  onExport?: () => void;
  history?: WorkflowHistoryStep[];
  isSubmitting?: boolean;
  compact?: boolean;
  className?: string;
}

export function WorkflowActionBar({
  recordId,
  recordTitle,
  status,
  stage,
  canEdit = false,
  canSubmit = false,
  canApprove = false,
  canReject = false,
  canReturn = false,
  canPrint = true,
  canExport = true,
  onSaveDraft,
  onSubmit,
  onApprove,
  onReject,
  onReturn,
  onPrint,
  onExport,
  history = [],
  isSubmitting = false,
  compact = false,
  className,
}: WorkflowActionBarProps) {
  const [commentModal, setCommentModal] = React.useState<{
    action: 'Approve' | 'Reject' | 'Return';
    open: boolean;
  }>({ action: 'Approve', open: false });
  const [actionComments, setActionComments] = React.useState('');
  const [isHistoryOpen, setIsHistoryOpen] = React.useState(false);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);

  const normalizedStatus = String(status || '').trim().toLowerCase();
  const isDraftOrReturned = normalizedStatus === 'draft' || normalizedStatus === 'sent back' || normalizedStatus === 'sent_back';
  const isPending = normalizedStatus === 'pending' || normalizedStatus === 'submitted';

  const handleActionConfirm = async () => {
    const act = commentModal.action;
    setBusyAction(act);
    try {
      if (act === 'Approve' && onApprove) {
        await onApprove(actionComments);
      } else if (act === 'Reject' && onReject) {
        await onReject(actionComments);
      } else if (act === 'Return' && onReturn) {
        await onReturn(actionComments);
      }
      setCommentModal({ action: 'Approve', open: false });
      setActionComments('');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrintClick = () => {
    if (onPrint) {
      onPrint();
    } else if (typeof window !== 'undefined') {
      window.print();
    }
  };

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50/80 dark:bg-slate-900/80 border p-2 backdrop-blur-sm',
        compact ? 'p-1.5 text-xs' : 'p-3',
        className
      )}
    >
      {/* Status & Stage indicators */}
      <div className="flex items-center gap-2">
        <Badge
          variant="outline"
          className={cn(
            'font-black uppercase tracking-wider text-[10px] px-2.5 py-0.5 rounded-lg border',
            normalizedStatus === 'approved' && 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300',
            normalizedStatus === 'rejected' && 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/40 dark:text-rose-300',
            isDraftOrReturned && 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-300',
            isPending && 'bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/40 dark:text-blue-300'
          )}
        >
          {status}
        </Badge>
        {stage && (
          <span className="text-[10px] text-muted-foreground font-bold tracking-tight">
            Stage: <span className="text-foreground uppercase">{stage}</span>
          </span>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-1.5 ml-auto">
        {/* 1. Save Draft (available in draft/returned state with edit permission) */}
        {isDraftOrReturned && canEdit && onSaveDraft && (
          <Button
            variant="outline"
            size="sm"
            onClick={onSaveDraft}
            disabled={isSubmitting || Boolean(busyAction)}
            className="h-8 rounded-xl font-bold text-xs"
          >
            <Save className="h-3.5 w-3.5 mr-1" />
            Save Draft
          </Button>
        )}

        {/* 2. Submit (available in draft/returned state with submit permission) */}
        {isDraftOrReturned && canSubmit && onSubmit && (
          <Button
            variant="default"
            size="sm"
            onClick={onSubmit}
            disabled={isSubmitting || Boolean(busyAction)}
            className="h-8 rounded-xl font-bold text-xs bg-primary text-white shadow-sm"
          >
            {isSubmitting ? (
              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5 mr-1" />
            )}
            Submit
          </Button>
        )}

        {/* 3. Approve (only authorized approver at current workflow stage) */}
        {canApprove && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setActionComments('');
              setCommentModal({ action: 'Approve', open: true });
            }}
            disabled={isSubmitting || Boolean(busyAction)}
            className="h-8 rounded-xl font-bold text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            Approve
          </Button>
        )}

        {/* 4. Return for Correction (only authorized approver at current stage) */}
        {canReturn && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setActionComments('');
              setCommentModal({ action: 'Return', open: true });
            }}
            disabled={isSubmitting || Boolean(busyAction)}
            className="h-8 rounded-xl font-bold text-xs border-orange-300 text-orange-700 hover:bg-orange-50 dark:border-orange-700 dark:text-orange-300"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1 text-orange-600" />
            Return
          </Button>
        )}

        {/* 5. Reject (only authorized approver at current stage) */}
        {canReject && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setActionComments('');
              setCommentModal({ action: 'Reject', open: true });
            }}
            disabled={isSubmitting || Boolean(busyAction)}
            className="h-8 rounded-xl font-bold text-xs border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:text-rose-300"
          >
            <XCircle className="h-3.5 w-3.5 mr-1 text-rose-600" />
            Reject
          </Button>
        )}

        {/* 6. Print (never submits or approves) */}
        {canPrint && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handlePrintClick}
            className="h-8 rounded-xl font-bold text-xs"
            title="Print-ready document"
          >
            <Printer className="h-3.5 w-3.5 mr-1" />
            Print
          </Button>
        )}

        {/* 7. Export / PDF */}
        {canExport && onExport && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onExport}
            className="h-8 rounded-xl font-bold text-xs"
            title="Export official PDF"
          >
            <FileDown className="h-3.5 w-3.5 mr-1" />
            Export
          </Button>
        )}

        {/* 8. View History */}
        {history.length > 0 && (
          <Dialog open={isHistoryOpen} onOpenChange={setIsHistoryOpen}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 rounded-xl font-bold text-xs"
                title="View Approval History"
              >
                <HistoryIcon className="h-3.5 w-3.5 mr-1" />
                History
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md rounded-3xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-lg font-black">
                  <HistoryIcon className="h-5 w-5 text-primary" />
                  Workflow Action History
                </DialogTitle>
                <DialogDescription className="text-xs">
                  {recordTitle ? `Audit trail for ${recordTitle}` : `Record ID: ${recordId}`}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                {history.map((step, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-2xl border bg-muted/30 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="text-foreground">{step.stepRole || 'Reviewer'}</span>
                      <Badge variant="outline" className="text-[9px] uppercase font-black">
                        {step.action}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                      <span>By: {step.actionByName || 'Unknown'}</span>
                      {step.timestamp && (
                        <span>
                          <Clock className="inline h-3 w-3 mr-1" />
                          {format(new Date(step.timestamp), 'dd MMM yyyy, p')}
                        </span>
                      )}
                    </div>
                    {step.comments && (
                      <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300 italic pt-1 border-t border-dashed">
                        &ldquo;{step.comments}&rdquo;
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsHistoryOpen(false)} className="rounded-xl">
                  Close
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Decision Dialog (Approve / Reject / Return) */}
      <Dialog
        open={commentModal.open}
        onOpenChange={(open) => !open && setCommentModal((prev) => ({ ...prev, open: false }))}
      >
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-black">
              {commentModal.action === 'Approve' && 'Authorize Submission'}
              {commentModal.action === 'Reject' && 'Reject Submission'}
              {commentModal.action === 'Return' && 'Return for Correction'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {commentModal.action === 'Approve' && 'Confirm approval for this record. It will proceed to the next workflow stage.'}
              {commentModal.action === 'Reject' && 'Specify the reason for halting this request. The decision will be recorded in the audit trail.'}
              {commentModal.action === 'Return' && 'Provide instructions for the creator to correct and resubmit this record.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <label className="text-xs font-bold text-muted-foreground">
              Remarks / Comments {commentModal.action !== 'Approve' && <span className="text-rose-500">*</span>}
            </label>
            <Textarea
              placeholder={
                commentModal.action === 'Approve'
                  ? 'Optional approval remarks…'
                  : 'Enter specific reason or correction needed…'
              }
              value={actionComments}
              onChange={(e) => setActionComments(e.target.value)}
              className="rounded-xl min-h-[90px] text-sm"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setCommentModal({ action: 'Approve', open: false })}
              className="rounded-xl"
              disabled={Boolean(busyAction)}
            >
              Cancel
            </Button>
            <Button
              variant={commentModal.action === 'Reject' ? 'destructive' : 'default'}
              onClick={handleActionConfirm}
              disabled={
                Boolean(busyAction) ||
                (commentModal.action !== 'Approve' && !actionComments.trim())
              }
              className={cn(
                'rounded-xl font-bold',
                commentModal.action === 'Approve' && 'bg-emerald-600 hover:bg-emerald-700 text-white'
              )}
            >
              {busyAction ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : null}
              Confirm {commentModal.action}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
