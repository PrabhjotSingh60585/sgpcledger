'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  FileText,
  Upload,
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  ShieldCheck,
  GraduationCap,
  FileCheck,
  PlusCircle,
  User,
  Sparkles,
  AlertTriangle
} from 'lucide-react';
import type { Employee, StaffDocument } from '@/lib/types';
import { useData } from '@/context/data-context';
import { UploadStaffDocumentDialog } from './upload-staff-document-dialog';
import { StaffDocumentPreviewDialog } from './staff-document-preview-dialog';
import { StaffDossierDialog } from './staff-dossier-dialog';
import { format, parseISO, isValid } from 'date-fns';

export { StaffDossierDialog };

interface EmployeeDocumentsDialogProps {
  employee: Employee;
  trigger?: React.ReactNode;
}

const ESSENTIAL_DOCS = [
  { name: 'DMC / Academic Records', type: 'DMC / Academic Transcript', icon: GraduationCap },
  { name: 'Duty Joining Report', type: 'Joining Report / Joining Letter', icon: FileCheck },
  { name: 'Appointment Order', type: 'Appointment / Offer Letter', icon: FileText },
  { name: 'Degree / Diploma Certificate', type: 'Degree / Diploma Certificate', icon: GraduationCap },
  { name: 'Identity Proof (Aadhaar / ID)', type: 'Identity Proof (Aadhaar / Voter ID)', icon: User },
  { name: 'PAN Card', type: 'PAN Card', icon: FileText },
];

export function EmployeeDocumentsDialog({ employee, trigger }: EmployeeDocumentsDialogProps) {
  const { staffDocuments } = useData();
  const [open, setOpen] = React.useState(false);
  const [selectedDoc, setSelectedDoc] = React.useState<StaffDocument | null>(null);
  const [previewOpen, setPreviewOpen] = React.useState(false);

  // Documents matching this employee
  const employeeDocs = React.useMemo(() => {
    if (!staffDocuments) return [];
    return staffDocuments.filter(
      (d) =>
        d.employeeId === employee.id ||
        d.staffName.toLowerCase() === employee.name.toLowerCase()
    );
  }, [staffDocuments, employee]);

  const verifiedCount = employeeDocs.filter((d) => d.status === 'Verified').length;
  const pendingCount = employeeDocs.filter((d) => d.status === 'Pending').length;
  const rejectedCount = employeeDocs.filter((d) => d.status === 'Rejected').length;

  const handlePreview = (doc: StaffDocument) => {
    setSelectedDoc(doc);
    setPreviewOpen(true);
  };

  const formatDateStr = (dateStr?: string) => {
    if (!dateStr) return '';
    try {
      const d = parseISO(dateStr);
      return isValid(d) ? format(d, 'dd MMM yyyy') : dateStr;
    } catch {
      return dateStr;
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          {trigger || (
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-xl font-bold text-xs gap-1.5 shadow-sm hover:border-primary hover:text-primary"
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              <span>Dossier ({employeeDocs.length})</span>
            </Button>
          )}
        </DialogTrigger>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl border-none shadow-2xl p-6 md:p-8">
          <DialogHeader className="space-y-2 pb-4 border-b">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-primary font-black uppercase tracking-widest text-[10px]">
                <ShieldCheck className="h-4 w-4" />
                Staff Credential Dossier
              </div>
              <div className="flex items-center gap-2">
                <StaffDossierDialog
                  employee={employee}
                  trigger={
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl font-black uppercase text-[10px] tracking-wider gap-1.5 border-primary/30 text-primary hover:bg-primary/5 shadow-sm h-9"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Full SGPC Service Book</span>
                    </Button>
                  }
                />
                <UploadStaffDocumentDialog
                  preselectedEmployeeId={employee.id}
                  trigger={
                    <Button
                      size="sm"
                      className="rounded-xl font-black uppercase text-xs tracking-wider gap-1.5 bg-primary hover:bg-primary/90 text-white shadow-md h-9"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      <span>Add Document</span>
                    </Button>
                  }
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <DialogTitle className="text-2xl font-black tracking-tight text-foreground">
                  {employee.name}
                </DialogTitle>
                <DialogDescription className="text-xs font-semibold text-muted-foreground">
                  {employee.designation} • {employee.contractType || 'Regular'} • Branch Roster
                </DialogDescription>
              </div>

              {/* Dossier status summary */}
              <div className="flex items-center gap-2">
                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-black uppercase">
                  {verifiedCount} Verified
                </Badge>
                {pendingCount > 0 && (
                  <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[10px] font-black uppercase animate-pulse">
                    {pendingCount} Pending
                  </Badge>
                )}
                {rejectedCount > 0 && (
                  <Badge className="bg-destructive/15 text-destructive border border-destructive/30 text-[10px] font-black uppercase">
                    {rejectedCount} Action Req
                  </Badge>
                )}
              </div>
            </div>
          </DialogHeader>

          {/* Essential Credentials Checklist Bar */}
          <div className="space-y-2 pt-2">
            <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Institutional Checklist
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ESSENTIAL_DOCS.map((item) => {
                const Icon = item.icon;
                const found = employeeDocs.find((d) => d.documentType === item.type);
                const isVerified = found?.status === 'Verified';
                const isPending = found?.status === 'Pending';
                const isRejected = found?.status === 'Rejected';

                return (
                  <div
                    key={item.name}
                    className={`p-2.5 rounded-2xl border text-xs flex items-center justify-between gap-2 ${
                      isVerified
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : isPending
                        ? 'bg-amber-500/10 border-amber-500/30'
                        : isRejected
                        ? 'bg-destructive/10 border-destructive/30'
                        : 'bg-muted/30 border-dashed opacity-60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="font-bold text-[11px] truncate">{item.name}</span>
                    </div>
                    <div>
                      {isVerified ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : isPending ? (
                        <Clock className="h-4 w-4 text-amber-500 shrink-0" />
                      ) : isRejected ? (
                        <XCircle className="h-4 w-4 text-destructive shrink-0" />
                      ) : (
                        <span className="text-[9px] font-bold text-muted-foreground">Missing</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Uploaded Documents List */}
          <div className="space-y-3 pt-3">
            <h4 className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
              Uploaded Credentials ({employeeDocs.length})
            </h4>

            {employeeDocs.length === 0 ? (
              <div className="text-center py-10 border-2 border-dashed rounded-3xl space-y-3 bg-muted/10">
                <FileText className="h-10 w-10 text-muted-foreground/40 mx-auto" />
                <div className="space-y-1">
                  <p className="text-xs font-black uppercase text-foreground">No Documents In Dossier</p>
                  <p className="text-[11px] text-muted-foreground">
                    Upload DMC, Joining Report, or degree certificates for this staff member.
                  </p>
                </div>
                <UploadStaffDocumentDialog
                  preselectedEmployeeId={employee.id}
                  trigger={
                    <Button
                      size="sm"
                      className="rounded-xl font-black uppercase text-xs tracking-wider gap-1.5 bg-primary text-white shadow-sm"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Now</span>
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="space-y-2.5">
                {employeeDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-4 rounded-2xl border bg-card hover:bg-muted/30 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0 mt-0.5">
                        <FileText className="h-5 w-5" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h5 className="font-black text-xs text-foreground truncate">{doc.documentTitle}</h5>
                          <Badge variant="outline" className="text-[9px] font-bold uppercase py-0 px-1.5">
                            {doc.documentType}
                          </Badge>
                        </div>
                        <p className="text-[10px] text-muted-foreground font-semibold flex flex-wrap items-center gap-x-2 gap-y-1">
                          {doc.documentNumber && <span>Ref: {doc.documentNumber}</span>}
                          {doc.issueDate && <span>• Issued: {formatDateStr(doc.issueDate)}</span>}
                          <span>• Uploaded: {formatDateStr(doc.uploadedAt)}</span>
                          {doc.staffId && (
                            <span className="font-black text-primary">• Staff ID: {doc.staffId}</span>
                          )}
                        </p>
                        {doc.rejectionReason && (
                          <p className="text-[10px] font-bold text-destructive">
                            Feedback: {doc.rejectionReason}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {doc.status === 'Verified' ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          Verified
                        </Badge>
                      ) : doc.status === 'Rejected' ? (
                        <Badge className="bg-destructive/15 text-destructive border border-destructive/30 text-[9px] font-black uppercase">
                          <XCircle className="h-3 w-3 mr-1" />
                          Action Required
                        </Badge>
                      ) : (
                        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 text-[9px] font-black uppercase">
                          <Clock className="h-3 w-3 mr-1" />
                          Pending
                        </Badge>
                      )}

                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handlePreview(doc)}
                        className="rounded-xl font-bold text-xs gap-1 h-8"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Inspect</span>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <StaffDocumentPreviewDialog
        document={selectedDoc}
        open={previewOpen}
        onOpenChange={setPreviewOpen}
      />
    </>
  );
}
