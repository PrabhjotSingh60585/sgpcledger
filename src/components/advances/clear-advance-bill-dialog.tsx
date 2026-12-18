'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { scanBillImage } from '@/lib/ai/document-scan';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { v4 as uuidv4 } from 'uuid';
import { doc, writeBatch, updateDoc } from 'firebase/firestore';
import type { Advance, AdvanceProof, Employee } from '@/lib/types';
import {
  Upload,
  FileText,
  Trash2,
  Send,
  Building2,
  HandCoins,
  CheckCircle2,
  FileCheck,
  Receipt,
  Loader2,
  ShieldCheck,
} from 'lucide-react';

const clearAdvanceSchema = z.object({
  billInvoiceNumber: z.string().min(1, 'Invoice / Bill number is required to clear advance.'),
  billDate: z.string().min(1, 'Bill date is required.'),
  billAmount: z.coerce.number().min(0.01, 'Bill amount must be greater than zero.'),
  description: z.string().min(3, 'Settlement / clearance details required.'),
  remarks: z.string().optional(),
});

type ClearAdvanceFormValues = z.infer<typeof clearAdvanceSchema>;

interface ClearAdvanceBillDialogProps {
  advance: Advance;
  employee?: Employee | null;
  trigger?: React.ReactNode;
  onSuccess?: () => void;
}

export function ClearAdvanceBillDialog({
  advance,
  employee,
  trigger,
  onSuccess,
}: ClearAdvanceBillDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [proofs, setProofs] = React.useState<AdvanceProof[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const db = useFirestore();
  const { toast } = useToast();
  const { currentUser, currentUserProfile, currentBranchId, parties } = useData();

  // Outstanding advance calculation
  const totalSanctioned = Number(advance.approvedAmount || advance.amount || 0);
  const adjusted = Number(advance.adjustedAmount || 0);
  const outstandingAmount = Math.max(0, totalSanctioned - adjusted);

  const vendorName =
    (advance as any).vendorName ||
    advance.budget ||
    parties?.find((p) => p.id === advance.partyId)?.name ||
    'Vendor / Supplier';

  const form = useForm<ClearAdvanceFormValues>({
    resolver: zodResolver(clearAdvanceSchema),
    defaultValues: {
      billInvoiceNumber: '',
      billDate: new Date().toISOString().split('T')[0],
      billAmount: outstandingAmount,
      description: `Bill submission to clear outstanding advance of ₹${outstandingAmount.toLocaleString('en-IN')}`,
      remarks: '',
    },
  });

  // Keep billAmount default updated if advance changes
  React.useEffect(() => {
    if (open) {
      form.setValue('billAmount', outstandingAmount);
      form.setValue(
        'description',
        `Bill submission to clear outstanding advance of ₹${outstandingAmount.toLocaleString('en-IN')}`
      );
    }
  }, [open, outstandingAmount, form]);

  // AI pass: read the attached vendor bill and pre-fill the settlement form.
  const applyAiBillPrefill = async (image: File) => {
    try {
      const { bill, providerUsed } = await scanBillImage(image, { branchCode: currentBranchId || 'HQ' });

      if (bill.invoiceNumber) form.setValue('billInvoiceNumber', bill.invoiceNumber, { shouldDirty: true, shouldValidate: true });
      if (bill.invoiceDate) form.setValue('billDate', bill.invoiceDate, { shouldDirty: true, shouldValidate: true });
      if (bill.totalAmount > 0) {
        form.setValue('billAmount', Math.min(bill.totalAmount, outstandingAmount), { shouldDirty: true, shouldValidate: true });
      }
      if (bill.narration) form.setValue('description', bill.narration, { shouldDirty: true, shouldValidate: true });

      toast({
        title: '🤖 AI bill pre-fill',
        description: `${providerUsed} · ${bill.confidence}% confidence. Amount is capped at the outstanding advance — verify it against the bill.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'AI pre-fill skipped',
        description: err instanceof Error ? err.message : 'Could not read this bill.',
      });
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file, index) => {
      if (file.size > 5 * 1024 * 1024) {
        toast({
          variant: 'destructive',
          title: 'File Too Large',
          description: `${file.name} exceeds 5MB limit.`,
        });
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        setProofs((prev) => [
          ...prev,
          {
            dataUrl,
            fileType: file.type || 'application/pdf',
            fileName: file.name,
          },
        ]);
        if (index === 0 && file.type.startsWith('image/')) {
          void applyAiBillPrefill(file);
        }
      };
      reader.readAsDataURL(file);
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const removeProof = (index: number) => {
    setProofs((prev) => prev.filter((_, i) => i !== index));
  };

  const onSubmit = async (values: ClearAdvanceFormValues) => {
    if (!currentUser || !currentBranchId || !db) {
      toast({
        variant: 'destructive',
        title: 'Authentication Required',
        description: 'You must be signed in to submit bills for advance clearance.',
      });
      return;
    }

    if (proofs.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Bill Attachment Required',
        description: 'Please upload at least one supporting bill document (PDF or Photo) to request advance clearance.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const batch = writeBatch(db);
      const staffName =
        employee?.name || currentUserProfile?.displayName || currentUserProfile?.name || 'Staff Member';
      const staffEmpId = employee?.id || currentUserProfile?.employeeId || currentUser.uid;

      // 1. Update the existing advance doc: append proofs and flag pending clearance verification
      const targetBranch = advance.branchId || currentBranchId;
      const advanceRef = doc(db, 'users', targetBranch, 'advances', advance.id);

      const combinedProofs = [...(advance.proofs || []), ...proofs];

      batch.update(advanceRef, {
        proofs: combinedProofs,
        clearanceRequested: true,
        clearanceStatus: 'Pending Verification',
        clearanceBillInvoiceNumber: values.billInvoiceNumber,
        clearanceBillDate: values.billDate,
        clearanceBillAmount: Number(values.billAmount),
        clearanceDescription: values.description,
        clearanceRemarks: values.remarks || '',
        clearanceRequestedAt: new Date().toISOString(),
        clearanceRequestedBy: currentUser.uid,
        clearanceStaffName: staffName,
        clearanceStaffId: staffEmpId,
      });

      // 2. Also register a formal settlement request expense record in draft/review state for branch approval
      const newExpenseId = uuidv4();
      const expenseRef = doc(db, 'users', targetBranch, 'expenses', newExpenseId);

      const billIds: string[] = [];
      for (const proof of proofs) {
        const bid = uuidv4();
        const billRef = doc(db, 'users', targetBranch, 'bills', bid);
        batch.set(billRef, {
          id: bid,
          expenseId: newExpenseId,
          advanceId: advance.id,
          userId: currentUser.uid,
          branchId: targetBranch,
          url: proof.dataUrl,
          fileType: proof.fileType,
          fileName: proof.fileName,
          uploadDate: new Date().toISOString(),
          uploadedBy: currentUser.uid,
          status: 'Pending',
        });
        billIds.push(bid);
      }

      batch.set(expenseRef, {
        id: newExpenseId,
        partyId: advance.partyId || advance.budgetHeadId || currentUser.uid,
        vendorName: vendorName,
        date: new Date(`${values.billDate}T00:00:00`).toISOString(),
        amount: Number(values.billAmount),
        description: `Advance Settlement: ${values.description} (Ref Advance: ${advance.requestId || advance.id})`,
        billNo: values.billInvoiceNumber,
        billIds: billIds,
        adjustments: [{ advanceId: advance.id, amount: Number(values.billAmount) }],
        billStatus: 'Passed Bill',
        status: 'With Branch Manager', // Submitted for branch verification
        userId: currentUser.uid,
        branchId: targetBranch,
        createdBy: currentUser.uid,
        employeeId: staffEmpId,
        employeeName: staffName,
        createdAt: new Date().toISOString(),
      });

      await batch.commit();

      toast({
        title: 'Clearance Request Submitted',
        description: `Bill for ₹${Number(values.billAmount).toLocaleString('en-IN')} submitted to Branch to clear outstanding advance.`,
      });

      setOpen(false);
      form.reset();
      setProofs([]);
      if (onSuccess) onSuccess();
    } catch (error: unknown) {
      console.error('Error submitting advance clearance bill:', error);
      toast({
        variant: 'destructive',
        title: 'Submission Failed',
        description: (error instanceof Error ? error.message : String(error)) || 'Failed to submit clearance request. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            size="sm"
            className="h-8 rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm"
          >
            <Receipt className="h-3.5 w-3.5 mr-1.5" />
            Clear by Bill Upload
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-[2rem] p-0 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 shadow-2xl">
        <DialogHeader className="p-6 md:p-8 bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <Receipt className="h-6 w-6" />
            </div>
            <div>
              <DialogTitle className="text-xl md:text-2xl font-black uppercase tracking-tight">
                Clear Outstanding Advance
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Upload final purchase bills or vouchers to clear this outstanding advance and submit to Branch for verification.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 md:p-8 space-y-6">
            {/* Advance Target Card */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-muted-foreground font-medium">Vendor / Budget: </span>
                  <span className="font-black text-slate-900 dark:text-white uppercase">{vendorName}</span>
                </div>
                <Badge variant="outline" className="font-mono text-[10px] font-bold">
                  Req #{advance.requestId || advance.id.slice(0, 8)}
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/60 text-xs">
                <div>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase">Sanctioned</p>
                  <p className="font-black text-slate-900 dark:text-white mt-0.5">
                    ₹{totalSanctioned.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground font-bold uppercase">Settled</p>
                  <p className="font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                    ₹{adjusted.toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-amber-700 dark:text-amber-400 font-bold uppercase">Outstanding</p>
                  <p className="text-base font-black text-amber-600 dark:text-amber-400 mt-0.5">
                    ₹{outstandingAmount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>

            {/* Bill Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="billInvoiceNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Bill / Tax Invoice No. *
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. GST-INV-2026-901"
                        className="h-11 rounded-xl text-xs font-bold"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-[11px]" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="billAmount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Settlement Amount (₹) *
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min="1"
                        step="any"
                        placeholder={String(outstandingAmount)}
                        className="h-11 rounded-xl text-xs font-bold"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-[11px]" />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="billDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Bill Date *
                    </FormLabel>
                    <FormControl>
                      <Input type="date" className="h-11 rounded-xl text-xs font-medium" {...field} />
                    </FormControl>
                    <FormMessage className="text-[11px]" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Items / Spend Description *
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. Science equipment delivery and invoice voucher"
                        className="h-11 rounded-xl text-xs font-medium"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-[11px]" />
                  </FormItem>
                )}
              />
            </div>

            {/* Bill Document Upload */}
            <div className="space-y-3 p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                    Upload Vendor Bill / Voucher Proof *
                  </h4>
                  <p className="text-[10px] text-muted-foreground mt-0.5">
                    Attach signed vendor cash memo, GST tax invoice, or receipt.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 px-3 rounded-xl text-xs font-bold gap-1.5"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Choose File</span>
                </Button>
              </div>

              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/*,application/pdf"
                multiple
                onChange={handleFileUpload}
              />

              {proofs.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                  {proofs.map((proof, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shadow-sm"
                    >
                      <div className="flex items-center gap-2 truncate min-w-0">
                        <FileText className="h-4 w-4 text-emerald-500 shrink-0" />
                        <span className="text-xs font-bold truncate">{proof.fileName}</span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-rose-500 hover:text-rose-600 rounded-lg shrink-0"
                        onClick={() => removeProof(idx)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="p-6 border-2 border-dashed border-emerald-500/30 rounded-2xl text-center cursor-pointer hover:border-emerald-500 hover:bg-emerald-50/20 transition-all"
                >
                  <Upload className="h-6 w-6 mx-auto mb-1 text-emerald-600 opacity-60" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Click to attach bill proof (PDF, JPG, PNG)
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">Mandatory for branch verification</p>
                </div>
              )}
            </div>

            {/* Remarks */}
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Additional Clearance Notes for Branch Verifier
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Add any verification notes, adjustment balance remarks, or purchase committee reference..."
                      className="min-h-[70px] rounded-xl text-xs font-medium resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className="text-[11px]" />
                </FormItem>
              )}
            />

            {/* Verification Notice */}
            <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-start gap-3 text-xs text-indigo-900 dark:text-indigo-200">
              <ShieldCheck className="h-5 w-5 text-indigo-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-black uppercase tracking-tight">Branch Verification & Clearance Gate</p>
                <p className="text-[11px] leading-relaxed text-indigo-800/80 dark:text-indigo-300/80">
                  Submitting this bill forwards it straight to the <strong>Branch Accounts Officer</strong> and <strong>Branch Manager</strong>. Once verified, the outstanding balance on this advance is automatically settled.
                </p>
              </div>
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl text-xs font-bold"
                onClick={() => setOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="h-11 px-6 rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Submitting Bill...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-2" />
                    Submit Bill to Branch for Clearance
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
