'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  FileText,
  Download,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ShieldCheck,
  Calendar,
  User,
  GraduationCap,
  Trash2,
  AlertTriangle,
  FileCheck,
  Sparkles,
  Loader2,
  Maximize2
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { StaffDocument } from '@/lib/types';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { cn, isPdf, openDocument } from '@/lib/utils';
import Image from 'next/image';
import { format, parseISO, isValid } from 'date-fns';

interface StaffDocumentPreviewDialogProps {
  document: StaffDocument | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function StaffDocumentPreviewDialog({
  document,
  open,
  onOpenChange,
  onSuccess,
}: StaffDocumentPreviewDialogProps) {
  const { currentUserRole, currentUserProfile, verifyStaffDocument, deleteStaffDocument, addSystemNotification } = useData();
  const { toast } = useToast();

  const [zoom, setZoom] = React.useState(1);
  const [rotation, setRotation] = React.useState(0);
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [showVerifyModal, setShowVerifyModal] = React.useState(false);
  const [showRejectModal, setShowRejectModal] = React.useState(false);
  const [isFullscreen, setIsFullscreen] = React.useState(false);

  const [verificationRemarks, setVerificationRemarks] = React.useState('Approved and verified against institutional records.');
  const [rejectionReason, setRejectionReason] = React.useState('');

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';
  const canVerify = isAdmin || isBranch || currentUserProfile?.assignedDuties?.['canVerifyStaffDocuments'] === true;

  React.useEffect(() => {
    if (open) {
      setZoom(1);
      setRotation(0);
      setVerificationRemarks('Approved and verified against institutional records.');
      setRejectionReason('');
    }
  }, [open]);

  if (!document) return null;

  const isPdfDoc = isPdf(document.fileUrl, document.fileName, document.fileType);

  const formatDateStr = (dateStr?: string) => {
    if (!dateStr) return 'N/A';
    try {
      const d = parseISO(dateStr);
      return isValid(d) ? format(d, 'dd MMM yyyy') : dateStr;
    } catch {
      return dateStr;
    }
  };

  const handleDownload = () => {
    try {
      const a = window.document.createElement('a');
      a.href = document.fileUrl;
      a.download = document.fileName || `${document.documentTitle}.pdf`;
      window.document.body.appendChild(a);
      a.click();
      window.document.body.removeChild(a);
      toast({ title: 'Download Started', description: `Downloading ${document.fileName}` });
    } catch (e) {
      openDocument(document.fileUrl, document.fileType);
    }
  };

  const handleApprove = async () => {
    try {
      setIsProcessing(true);
      await verifyStaffDocument(document.id, 'Verified', verificationRemarks);
      
      addSystemNotification(
        'Staff Document Verified',
        `Your document "${document.documentTitle}" has been verified and approved.`,
        'success',
        document.staffUserId
      );

      toast({
        title: 'Document Verified & Approved',
        description: `"${document.documentTitle}" has been marked as officially verified.`,
      });

      setShowVerifyModal(false);
      onOpenChange(false);
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Verification Failed',
        description: err.message || 'Could not verify document.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!rejectionReason.trim()) {
      toast({
        variant: 'destructive',
        title: 'Rejection Reason Required',
        description: 'Please specify the exact reason for document rejection so the staff member can correct it.',
      });
      return;
    }

    try {
      setIsProcessing(true);
      await verifyStaffDocument(document.id, 'Rejected', rejectionReason);

      addSystemNotification(
        'Staff Document Rejected / Action Required',
        `Your document "${document.documentTitle}" requires re-upload. Reason: ${rejectionReason}`,
        'warning',
        document.staffUserId
      );

      toast({
        title: 'Document Rejected',
        description: `Feedback saved and staff notified to resubmit.`,
      });

      setShowRejectModal(false);
      onOpenChange(false);
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Action Failed',
        description: err.message || 'Could not reject document.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async () => {
    try {
      setIsProcessing(true);
      await deleteStaffDocument(document.id);
      toast({
        title: 'Document Removed',
        description: 'The credential document has been deleted from the dossier.',
      });
      onOpenChange(false);
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Delete Failed',
        description: err.message || 'Could not delete document.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={cn(
          "flex flex-col p-0 overflow-hidden border-none shadow-2xl transition-all duration-200 ease-in-out",
          isFullscreen 
            ? "max-w-none w-screen h-screen rounded-none" 
            : "max-w-7xl max-h-[95vh] h-[92vh] rounded-3xl"
        )}>
          {/* Header */}
          <div className="p-6 pb-4 border-b flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-card shrink-0">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge
                  variant="outline"
                  className="font-black text-[9px] uppercase tracking-wider px-2.5 py-0.5 bg-muted/60"
                >
                  {document.documentType}
                </Badge>
                {document.status === 'Verified' ? (
                  <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[9px] uppercase font-black px-2.5 py-0.5">
                    <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600" />
                    Verified Document
                  </Badge>
                ) : document.status === 'Rejected' ? (
                  <Badge className="bg-destructive/15 text-destructive border-destructive/30 text-[9px] uppercase font-black px-2.5 py-0.5">
                    <XCircle className="h-3 w-3 mr-1 text-destructive" />
                    Rejection / Resubmit
                  </Badge>
                ) : (
                  <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 text-[9px] uppercase font-black px-2.5 py-0.5 animate-pulse">
                    <Clock className="h-3 w-3 mr-1 text-amber-500" />
                    Pending Verification
                  </Badge>
                )}
              </div>
              <DialogTitle className="text-xl md:text-2xl font-black tracking-tight text-foreground truncate">
                {document.documentTitle}
              </DialogTitle>
              <DialogDescription className="text-xs font-semibold text-muted-foreground flex items-center gap-2 flex-wrap">
                <span className="font-bold text-foreground">{document.staffName}</span>
                {document.designation && <span>• {document.designation}</span>}
                {document.documentNumber && <span>• Ref/Roll: {document.documentNumber}</span>}
                 {document.staffId && <span className="font-black text-primary">• Staff ID: {document.staffId}</span>}
                <span>• Uploaded: {formatDateStr(document.uploadedAt)}</span>
              </DialogDescription>
            </div>

            <div className="flex items-center gap-2 shrink-0 pr-8">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="rounded-xl font-bold text-xs gap-1.5 shadow-sm hidden md:flex"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleDownload}
                className="rounded-xl font-bold text-xs gap-1.5 shadow-sm"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => openDocument(document.fileUrl, document.fileType)}
                className="rounded-xl font-bold text-xs gap-1.5 shadow-sm"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Open in Tab</span>
              </Button>

              {canVerify && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 rounded-xl text-destructive hover:bg-destructive/10"
                      title="Delete Document"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                    <AlertDialogHeader>
                      <AlertDialogTitle className="font-black text-xl">Delete Document?</AlertDialogTitle>
                      <AlertDialogDescription className="font-medium text-sm">
                        Are you sure you want to remove <b>{document.documentTitle}</b> for <b>{document.staffName}</b>? This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={handleDelete}
                        className="rounded-2xl font-black bg-destructive text-white border-none shadow-lg"
                      >
                        Confirm Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          </div>

          {/* Main Body (Split into Viewport & Meta Panel) */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden bg-muted/20">
            {/* Document Preview Viewport */}
            <div className="lg:col-span-8 flex flex-col h-full border-b lg:border-b-0 lg:border-r overflow-hidden relative bg-slate-950/5 dark:bg-slate-950/40">
              {/* Image Controls Toolbar */}
              {!isPdfDoc && (
                <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5 bg-background/90 backdrop-blur-md p-1.5 rounded-2xl shadow-lg border">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-xl"
                    onClick={() => setZoom(z => Math.min(z + 0.25, 3))}
                    title="Zoom In"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-xl"
                    onClick={() => setZoom(z => Math.max(z - 0.25, 0.5))}
                    title="Zoom Out"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-xl"
                    onClick={() => setRotation(r => (r + 90) % 360)}
                    title="Rotate"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}

              {/* Viewport content */}
              <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[300px]">
                {isPdfDoc ? (
                  <iframe
                    src={document.fileUrl}
                    className="w-full h-full min-h-[450px] rounded-2xl border bg-white shadow-inner"
                    title={document.documentTitle}
                  />
                ) : (
                  <div
                    className="transition-transform duration-200 flex items-center justify-center max-w-full max-h-full"
                    style={{
                      transform: `scale(${zoom}) rotate(${rotation}deg)`,
                      transformOrigin: 'center center',
                    }}
                  >
                    <img
                      src={document.fileUrl}
                      alt={document.documentTitle}
                      className="max-h-[60vh] max-w-full rounded-2xl object-contain shadow-2xl border"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Metadata & Audit Panel */}
            <div className="lg:col-span-4 p-6 flex flex-col justify-between overflow-y-auto space-y-6 bg-card">
              <div className="space-y-5">
                <div>
                  <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-3">
                    Credential Particulars
                  </h4>
                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between py-1 border-b">
                      <span className="text-muted-foreground font-medium">Staff Member</span>
                      <span className="font-bold text-foreground text-right">{document.staffName}</span>
                    </div>
                    {document.designation && (
                      <div className="flex justify-between py-1 border-b">
                        <span className="text-muted-foreground font-medium">Designation</span>
                        <span className="font-bold text-foreground text-right">{document.designation}</span>
                      </div>
                    )}
                    <div className="flex justify-between py-1 border-b">
                      <span className="text-muted-foreground font-medium">Category</span>
                      <span className="font-bold text-foreground text-right">{document.documentType}</span>
                    </div>
                    {document.documentNumber && (
                      <div className="flex justify-between py-1 border-b">
                        <span className="text-muted-foreground font-medium">Roll / Ref No.</span>
                        <span className="font-mono font-bold text-foreground text-right">{document.documentNumber}</span>
                      </div>
                    )}
                    {document.staffId && (
                      <div className="flex justify-between py-1 border-b">
                        <span className="text-muted-foreground font-medium">Staff ID (Roster)</span>
                        <span className="font-black font-mono text-foreground text-right">{document.staffId}</span>
                      </div>
                    )}
                    {document.issueDate && (
                      <div className="flex justify-between py-1 border-b">
                        <span className="text-muted-foreground font-medium">Issue Date</span>
                        <span className="font-bold text-foreground text-right">{formatDateStr(document.issueDate)}</span>
                      </div>
                    )}
                    {document.expiryDate && (
                      <div className="flex justify-between py-1 border-b">
                        <span className="text-muted-foreground font-medium">Valid Till</span>
                        <span className="font-bold text-foreground text-right">{formatDateStr(document.expiryDate)}</span>
                      </div>
                    )}
                    <div className="flex justify-between py-1 border-b">
                      <span className="text-muted-foreground font-medium">Uploaded By</span>
                      <span className="font-bold text-foreground text-right">{document.uploadedByName}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b">
                      <span className="text-muted-foreground font-medium">File Name</span>
                      <span className="font-mono text-[11px] text-foreground text-right truncate max-w-[150px]">{document.fileName}</span>
                    </div>
                  </div>
                </div>

                {document.remarks && (
                  <div className="p-3.5 rounded-2xl bg-muted/40 border">
                    <span className="text-[10px] font-black uppercase text-muted-foreground block mb-1">Staff Remarks</span>
                    <p className="text-xs font-medium text-foreground">{document.remarks}</p>
                  </div>
                )}

                {/* Verification Status Audit Box */}
                {document.status === 'Verified' && (
                  <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-black text-xs uppercase">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      <span>Verified Credential</span>
                    </div>
                    <p className="text-xs font-medium text-emerald-950 dark:text-emerald-200">
                      {document.verificationRemarks || 'Verified against institutional ledger.'}
                    </p>
                    <div className="text-[10px] font-bold text-emerald-700/80 dark:text-emerald-400 pt-1 border-t border-emerald-500/20">
                      Verified by {document.verifiedByName} on {formatDateStr(document.verifiedAt)}
                    </div>
                  </div>
                )}

                {document.status === 'Rejected' && (
                  <div className="p-4 rounded-2xl bg-destructive/10 border border-destructive/20 space-y-2">
                    <div className="flex items-center gap-2 text-destructive font-black text-xs uppercase">
                      <AlertTriangle className="h-4 w-4 text-destructive" />
                      <span>Action Required / Rejected</span>
                    </div>
                    <p className="text-xs font-bold text-destructive">
                      Reason: {document.rejectionReason}
                    </p>
                    <div className="text-[10px] font-medium text-muted-foreground pt-1 border-t border-destructive/20">
                      Reviewed by {document.verifiedByName} on {formatDateStr(document.verifiedAt)}
                    </div>
                  </div>
                )}
              </div>

              {/* Verification Action Buttons for Verifiers */}
              {canVerify && (
                <div className="pt-4 border-t space-y-2">
                  <div className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                    Administrative Review
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      onClick={() => setShowVerifyModal(true)}
                      className="rounded-2xl font-black uppercase text-xs tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg h-11"
                    >
                      <CheckCircle2 className="h-4 w-4 mr-1.5" />
                      Verify
                    </Button>

                    <Button
                      type="button"
                      variant="destructive"
                      onClick={() => setShowRejectModal(true)}
                      className="rounded-2xl font-black uppercase text-xs tracking-wider shadow-lg h-11"
                    >
                      <XCircle className="h-4 w-4 mr-1.5" />
                      Reject
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Verify & Approve Sub-Modal */}
      <Dialog open={showVerifyModal} onOpenChange={setShowVerifyModal}>
        <DialogContent className="max-w-md rounded-3xl border-none shadow-2xl p-6">
          <DialogHeader className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-600 font-black uppercase tracking-widest text-[10px]">
              <ShieldCheck className="h-4 w-4" />
              Official Verification
            </div>
            <DialogTitle className="text-xl font-black text-foreground">
              Confirm Document Verification
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-muted-foreground">
              This will mark <b>{document.documentTitle}</b> as authentic and verified in the SGPC institutional personnel archive.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <Label className="text-xs font-bold uppercase tracking-wider">Verification Remarks / Seal</Label>
            <Textarea
              value={verificationRemarks}
              onChange={(e) => setVerificationRemarks(e.target.value)}
              placeholder="e.g. Verified with original DMC certificate and entry recorded in service book."
              className="rounded-2xl font-medium resize-none min-h-[80px]"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowVerifyModal(false)}
              className="rounded-2xl font-bold"
              disabled={isProcessing}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleApprove}
              disabled={isProcessing}
              className="rounded-2xl font-black uppercase text-xs tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg gap-2"
            >
              {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              <span>Approve & Verify</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Sub-Modal */}
      <Dialog open={showRejectModal} onOpenChange={setShowRejectModal}>
        <DialogContent className="max-w-md rounded-3xl border-none shadow-2xl p-6">
          <DialogHeader className="space-y-1">
            <div className="flex items-center gap-2 text-destructive font-black uppercase tracking-widest text-[10px]">
              <AlertTriangle className="h-4 w-4" />
              Correction Requisition
            </div>
            <DialogTitle className="text-xl font-black text-foreground">
              Reject Staff Document
            </DialogTitle>
            <DialogDescription className="text-xs font-medium text-muted-foreground">
              Please explain why <b>{document.documentTitle}</b> is rejected so the staff member can re-upload a compliant copy.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <Label className="text-xs font-bold uppercase tracking-wider">
              Rejection Reason <span className="text-destructive">*</span>
            </Label>
            <Textarea
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="e.g. Unclear / blurred scan of marks sheet. Please upload a clear color scan or gazetted copy."
              className="rounded-2xl font-medium resize-none min-h-[90px]"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[
                'Blurry / unreadable scan',
                'Missing signature on joining report',
                'Incomplete document / missing back page',
                'Name mismatch with roster records',
              ].map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setRejectionReason(reason)}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-muted hover:bg-destructive hover:text-white transition-colors border text-muted-foreground"
                >
                  {reason}
                </button>
              ))}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowRejectModal(false)}
              className="rounded-2xl font-bold"
              disabled={isProcessing}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleReject}
              disabled={isProcessing}
              className="rounded-2xl font-black uppercase text-xs tracking-wider shadow-lg gap-2"
            >
              {isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
              <span>Confirm Rejection</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
