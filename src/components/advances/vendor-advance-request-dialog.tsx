'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { useFirestore } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { v4 as uuidv4 } from 'uuid';
import { doc, writeBatch } from 'firebase/firestore';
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
  AlertCircle,
  Eye,
  Loader2,
} from 'lucide-react';

const vendorAdvanceSchema = z.object({
  vendorPartyId: z.string().min(1, 'Please select the vendor/supplier.'),
  amount: z.coerce.number().min(1, 'Advance amount must be greater than zero.'),
  purpose: z.string().min(3, 'Purpose or reason is required.'),
  date: z.string().min(1, 'Date is required.'),
  billInvoiceNumber: z.string().optional(),
  billAmount: z.coerce.number().optional(),
  bankAccountId: z.string().optional(),
  remarks: z.string().optional(),
});

type VendorAdvanceFormValues = z.infer<typeof vendorAdvanceSchema>;

interface VendorAdvanceRequestDialogProps {
  employee?: Employee | null;
  trigger?: React.ReactNode;
  onSuccess?: () => void;
}

export function VendorAdvanceRequestDialog({
  employee,
  trigger,
  onSuccess,
}: VendorAdvanceRequestDialogProps) {
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [proofs, setProofs] = React.useState<AdvanceProof[]>([]);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const db = useFirestore();
  const { toast } = useToast();
  const { parties, currentUser, currentUserProfile, currentBranchId, bankDetails } = useData();

  // Filter parties to find vendors/suppliers
  const vendorParties = React.useMemo(() => {
    if (!parties) return [];
    return parties
      .filter((p) => (p.type === 'Vendor' || p.type === 'Budget Head') && p.isActive !== false)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [parties]);

  const form = useForm<VendorAdvanceFormValues>({
    resolver: zodResolver(vendorAdvanceSchema),
    defaultValues: {
      vendorPartyId: '',
      amount: 0,
      purpose: '',
      date: new Date().toISOString().split('T')[0],
      billInvoiceNumber: '',
      billAmount: 0,
      bankAccountId: bankDetails?.[0]?.id || '',
      remarks: '',
    },
  });

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      // Validate file size (max 5MB)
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

  const onSubmit = async (values: VendorAdvanceFormValues) => {
    if (!currentUser || !currentBranchId || !db) {
      toast({
        variant: 'destructive',
        title: 'Authentication Required',
        description: 'You must be signed in to submit an advance requisition.',
      });
      return;
    }

    const selectedVendor = vendorParties.find((v) => v.id === values.vendorPartyId);
    const vendorName = selectedVendor?.name || 'Authorized Vendor';

    setIsSubmitting(true);
    try {
      const batch = writeBatch(db);
      const newAdvanceId = uuidv4();
      const requestId = `vadv_${Date.now()}`;
      const advanceRef = doc(db, 'users', currentBranchId, 'advances', newAdvanceId);

      const staffName =
        employee?.name || currentUserProfile?.displayName || currentUserProfile?.name || 'Staff Member';
      const staffEmpId = employee?.id || currentUserProfile?.employeeId || currentUser?.uid;

      const descriptionText = [
        `Vendor Requisition: ${vendorName}`,
        values.purpose,
        values.billInvoiceNumber ? `Invoice/Bill #${values.billInvoiceNumber}` : null,
        `Requisitioned by: ${staffName} (${staffEmpId})`,
      ]
        .filter(Boolean)
        .join(' • ');

      const newAdvanceRecord: Omit<Advance, 'adjustedAmount'> = {
        id: newAdvanceId,
        requestId: requestId,
        partyId: values.vendorPartyId, // The vendor's party record
        date: new Date(`${values.date}T00:00:00`).toISOString(),
        budget: vendorName,
        purpose: values.purpose,
        description: descriptionText,
        budgetHeadId: values.vendorPartyId,
        amount: Number(values.amount),
        status: 'Draft', // Queued in Draft/Pending for branch verification
        userId: currentUser.uid,
        branchId: currentBranchId,
        bankAccountId: values.bankAccountId || undefined,
        type: 'advance',
        proofs: proofs,
        underPrincipalApproval: true,
        underSgpcPermission: false,
      };

      batch.set(advanceRef, {
        ...newAdvanceRecord,
        employeeId: staffEmpId,
        employeeName: staffName,
        vendorName: vendorName,
        billInvoiceNumber: values.billInvoiceNumber || '',
        billAmount: Number(values.billAmount || values.amount),
        submittedToBranchAt: new Date().toISOString(),
        submissionNotes: values.remarks || '',
      });

      await batch.commit();

      toast({
        title: 'Advance Requisition Submitted',
        description: `₹${Number(values.amount).toLocaleString('en-IN')} advance from ${vendorName} submitted to Branch for verification.`,
      });

      setOpen(false);
      form.reset();
      setProofs([]);
      if (onSuccess) onSuccess();
    } catch (error: unknown) {
      console.error('Error submitting vendor advance:', error);
      toast({
        variant: 'destructive',
        title: 'Submission Failed',
        description: (error instanceof Error ? error.message : String(error)) || 'Failed to submit advance. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md">
            <HandCoins className="h-4 w-4 mr-2" />
            Request Vendor Advance
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-[2rem] p-0 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 shadow-2xl">
        <DialogHeader className="p-6 md:p-8 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <HandCoins className="h-6 w-6" />
            </div>
            <div>
              <DialogTitle className="text-xl md:text-2xl font-black uppercase tracking-tight">
                Vendor Advance Requisition & Bill Upload
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Submit vendor advance requisition with attached purchase bills/estimates to Branch for verification & disbursement.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 md:p-8 space-y-6">
            {/* Staff Header Badge */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" />
                <span className="font-bold text-slate-600 dark:text-slate-300">Staff Requisitioner:</span>
                <span className="font-black text-slate-900 dark:text-white">
                  {employee?.name || currentUserProfile?.displayName || 'Logged In Staff'}
                </span>
              </div>
              <Badge variant="outline" className="font-mono text-[10px] uppercase font-bold">
                ID: {employee?.id || currentUserProfile?.employeeId || '—'}
              </Badge>
            </div>

            {/* Vendor & Amount */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="vendorPartyId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Target Vendor / Supplier *
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="h-11 rounded-xl">
                          <SelectValue placeholder="Select vendor from master" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-60">
                        {vendorParties.length === 0 ? (
                          <div className="p-3 text-xs text-center text-muted-foreground">
                            No vendors registered in party master.
                          </div>
                        ) : (
                          vendorParties.map((vendor) => (
                            <SelectItem key={vendor.id} value={vendor.id} className="text-xs font-bold">
                              {vendor.name} ({vendor.type})
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                    <FormMessage className="text-[11px]" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Requisition Amount (₹) *
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min="1"
                        step="any"
                        placeholder="e.g. 15000"
                        className="h-11 rounded-xl font-bold"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-[11px]" />
                  </FormItem>
                )}
              />
            </div>

            {/* Purpose & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="purpose"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Purpose / Item Requisition *
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. Science Lab Supplies, Hardware Repair"
                        className="h-11 rounded-xl text-xs font-medium"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className="text-[11px]" />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      Requisition Date *
                    </FormLabel>
                    <FormControl>
                      <Input type="date" className="h-11 rounded-xl text-xs font-medium" {...field} />
                    </FormControl>
                    <FormMessage className="text-[11px]" />
                  </FormItem>
                )}
              />
            </div>

            {/* Bill Details */}
            <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-4">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                <FileCheck className="h-4 w-4 shrink-0" />
                <h4 className="text-xs font-black uppercase tracking-wider">
                  Vendor Bill / Estimate Details (Optional for Advance, Mandatory for Reimbursement)
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="billInvoiceNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-400">
                        Bill / Invoice / Quotation No.
                      </FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g. INV-2026-089"
                          className="h-10 rounded-xl text-xs font-medium bg-white dark:bg-slate-900"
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
                      <FormLabel className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-400">
                        Invoice Total (₹)
                      </FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          placeholder="e.g. 15000"
                          className="h-10 rounded-xl text-xs font-medium bg-white dark:bg-slate-900"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />
              </div>

              {/* Upload Bill Attachments */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Upload Supporting Bill / Estimate Documents
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 px-3 rounded-xl text-xs font-bold gap-1.5"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5 text-amber-600" />
                    <span>Attach Bill (PDF/Image)</span>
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {proofs.map((proof, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shadow-sm"
                      >
                        <div className="flex items-center gap-2 truncate min-w-0">
                          <FileText className="h-4 w-4 text-amber-500 shrink-0" />
                          <span className="text-xs font-bold truncate">{proof.fileName}</span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg shrink-0"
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
                    className="p-6 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl text-center cursor-pointer hover:border-amber-400 hover:bg-amber-50/20 transition-all"
                  >
                    <Upload className="h-6 w-6 mx-auto mb-1 text-muted-foreground opacity-50" />
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Click to upload vendor bill or quotation proof
                    </p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Accepts JPG, PNG, and PDF receipts (Max 5MB per file)
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Additional Remarks */}
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Submission Notes for Branch Verification
                  </FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Add any specific requisition notes, urgency remarks, or delivery references for the Branch Manager / Accounts branch..."
                      className="min-h-[80px] rounded-xl text-xs font-medium resize-none"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage className="text-[11px]" />
                </FormItem>
              )}
            />

            {/* Branch Verification Workflow Notice */}
            <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-start gap-3 text-xs text-indigo-900 dark:text-indigo-200">
              <CheckCircle2 className="h-5 w-5 text-indigo-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-black uppercase tracking-tight">Institutional Branch Verification Pipeline</p>
                <p className="text-[11px] leading-relaxed text-indigo-800/80 dark:text-indigo-300/80">
                  Upon submission, this requisition is dispatched directly to the <strong>Branch Accounts Desk</strong> and <strong>Branch Manager</strong> for verification against institutional purchase allocations before sanction and voucher disbursement.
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
                className="h-11 px-6 rounded-xl font-black text-xs uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    Submitting to Branch...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-2" />
                    Submit to Branch for Verification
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
