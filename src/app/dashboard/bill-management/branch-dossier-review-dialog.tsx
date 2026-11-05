'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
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
  FormDescription,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  FileSearch,
  FileCheck2,
  Upload,
  Download,
  Eye,
  KeyRound,
  CheckCircle2,
  Send,
  ShieldCheck,
  AlertCircle,
  FileText,
  Trash2,
  PlusCircle,
  ExternalLink,
} from 'lucide-react';
import type { PurchaseOrder } from '@/lib/types';
import { validateSecurityKeyMatch, formatSecurityKey } from '@/lib/purchase-security-key';
import { generatePurchaseDossierPdf } from '@/lib/purchase-dossier-pdf';
import { Badge } from '@/components/ui/badge';
import { openDocument } from '@/lib/utils';
import { uploadPurchaseDocument } from '@/lib/purchase-document-storage';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
});

const branchDossierSchema = z.object({
  reviewNotes: z.string().min(1, 'Branch verification notes are required.'),
  enteredSecurityKey: z.string().min(8, '8-digit security key verification is required.'),
  billFormFile: z.object({
    dataUrl: z.string(),
    fileName: z.string(),
  }).optional(),
});

type FormValues = z.infer<typeof branchDossierSchema>;

export function BranchDossierReviewDialog({
  po,
  trigger,
}: {
  po: PurchaseOrder;
  trigger?: React.ReactNode;
}) {
  const { updatePurchaseOrder, currentUser, currentUserProfile, getEntityName, branches } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isCompilingPdf, setIsCompilingPdf] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [compiledPdfUrl, setCompiledPdfUrl] = React.useState<string | null>(null);
  const [documentRecords, setDocumentRecords] = React.useState(po.documents || []);

  const supportingFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const billFormInputRef = React.useRef<HTMLInputElement | null>(null);

  const branchName = React.useMemo(() => {
    return (branches || []).find((b: any) => b.id === po.branchId)?.name || currentUserProfile?.branchName || 'SGPC Institutional Branch';
  }, [branches, po.branchId, currentUserProfile]);

  const budgetHeadName = React.useMemo(() => {
    return po.budgetHeadId ? getEntityName(po.budgetHeadId) : 'General Institutional Budget';
  }, [po.budgetHeadId, getEntityName]);

  const form = useForm<FormValues>({
    resolver: zodResolver(branchDossierSchema),
    defaultValues: {
      reviewNotes: po.reviewDetails?.notes || 'All 6 stages audited. Physical vouchers checked with 8-digit security key, store entries verified, and compiled into serial single PDF dossier.',
      enteredSecurityKey: '',
      billFormFile: (() => {
        const billForm = (po.documents || []).find(document => document.type === 'Final Bill Form');
        return billForm ? { dataUrl: billForm.url, fileName: billForm.fileName } : { dataUrl: '', fileName: '' };
      })(),
    },
  });

  React.useEffect(() => {
    setDocumentRecords(po.documents || []);
  }, [po.documents]);

  const tax: any = po.branchTaxDetails || po.purchaseDetails;
  const taxable = Number(tax?.taxableValue || 0);
  const totalTax = Number(tax?.totalTax || (Number(tax?.cgst || 0) + Number(tax?.sgst || 0) + Number(tax?.igst || 0) + Number(tax?.cess || 0)));
  const grossTotal = Number(tax?.totalBillAmount || (taxable + totalTax));
  const tdsDeducted = Number(tax?.tdsAmount || 0);
  const netPayable = tax?.netPayableAmount !== undefined ? Number(tax.netPayableAmount) : (grossTotal - tdsDeducted);

  const isExceedingThreshold = grossTotal >= 5000;

  // Compile Single Consolidated PDF in Serial Order
  const handleCompilePdf = async () => {
    setIsCompilingPdf(true);
    try {
      const { dataUrl } = await generatePurchaseDossierPdf({ ...po, documents: documentRecords }, {
        branchName,
        budgetHeadName,
      });
      if (!currentUser?.uid) throw new Error('Sign in again before compiling the purchase dossier.');
      const pdfUrl = await uploadPurchaseDocument(dataUrl, 'application/pdf', po.branchId, currentUser.uid);
      setCompiledPdfUrl(pdfUrl);
      toast({
        title: 'Single Serial PDF Dossier Compiled!',
        description: `Successfully compiled 6-section dossier: PO -> Committee -> Bill -> Store -> Tax -> Bill Form.`,
      });
    } catch (e) {
      toast({
        variant: 'destructive',
        title: 'Compilation Failed',
        description: e instanceof Error ? e.message : 'Could not compile single PDF dossier.',
      });
    } finally {
      setIsCompilingPdf(false);
    }
  };

  // Upload Supporting Document with Security Key check
  const handleAddSupportingDoc = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024 || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      toast({ variant: 'destructive', title: 'Unsupported Supporting File', description: 'Upload a PDF, JPEG, or PNG file no larger than 8 MB.' });
      return;
    }

    const enteredKey = form.getValues('enteredSecurityKey');
    const keyValidation = validateSecurityKeyMatch(enteredKey, po.physicalVerificationKey);
    if (!keyValidation.valid) {
      toast({
        variant: 'destructive',
        title: 'Security Key Required',
        description: `Please enter the matching 8-digit key (${formatSecurityKey(po.physicalVerificationKey)}) in the security field before attaching supporting documents.`,
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string;
      if (!currentUser?.uid) {
        toast({ variant: 'destructive', title: 'Upload Failed', description: 'Sign in again before uploading supporting documents.' });
        return;
      }
      try {
        const documentUrl = await uploadPurchaseDocument(dataUrl, file.type, po.branchId, currentUser.uid);
        const newDoc = {
          id: `doc_supp_${Date.now()}`,
          stage: 'review',
          type: 'Supporting Document',
          url: documentUrl,
          fileType: file.type,
          fileName: file.name,
          uploadedBy: currentUser.uid,
          uploadedByName: currentUserProfile?.name || currentUser.email || 'Branch Officer',
          uploadedAt: new Date().toISOString(),
          securityKeyVerified: true,
          securityKeyVerifiedAt: new Date().toISOString(),
          securityKeyExtracted: keyValidation.cleanedKey,
        };
        const updatedDocs = [...documentRecords.filter(document => document.id !== newDoc.id), newDoc];
        await updatePurchaseOrder(po.id, po.branchId, { documents: updatedDocs });
        setDocumentRecords(updatedDocs);
        setCompiledPdfUrl(null);
        toast({ title: 'Supporting Document Attached', description: `Attached "${file.name}" with Security Key verified.` });
      } catch (error) {
        toast({ variant: 'destructive', title: 'Upload Failed', description: error instanceof Error ? error.message : 'Could not save the supporting document.' });
      }
    };
    reader.onerror = () => toast({ variant: 'destructive', title: 'Upload Failed', description: 'Could not read the supporting document.' });
    reader.readAsDataURL(file);
  };

  // Upload Bill Form with Security Key check
  const handleUploadBillForm = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024 || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
      toast({ variant: 'destructive', title: 'Unsupported Bill Form', description: 'Upload a PDF, JPEG, or PNG file no larger than 8 MB.' });
      return;
    }

    const enteredKey = form.getValues('enteredSecurityKey');
    const keyValidation = validateSecurityKeyMatch(enteredKey, po.physicalVerificationKey);
    if (!keyValidation.valid) {
      toast({
        variant: 'destructive',
        title: 'Security Key Required',
        description: `Please enter the matching 8-digit key (${formatSecurityKey(po.physicalVerificationKey)}) in the security field before attaching the Bill Form.`,
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result as string;
      if (!currentUser?.uid) {
        toast({ variant: 'destructive', title: 'Upload Failed', description: 'Sign in again before uploading the final bill form.' });
        return;
      }
      try {
        const documentUrl = await uploadPurchaseDocument(dataUrl, file.type, po.branchId, currentUser.uid);
        form.setValue('billFormFile', { dataUrl: documentUrl, fileName: file.name });
        const newDoc = {
          id: `doc_form_${Date.now()}`,
          stage: 'review',
          type: 'Final Bill Form',
          url: documentUrl,
          fileType: file.type,
          fileName: file.name,
          uploadedBy: currentUser.uid,
          uploadedByName: currentUserProfile?.name || currentUser.email || 'Branch Officer',
          uploadedAt: new Date().toISOString(),
          securityKeyVerified: true,
          securityKeyVerifiedAt: new Date().toISOString(),
          securityKeyExtracted: keyValidation.cleanedKey,
        };
        const existing = documentRecords.filter(d => d.type !== 'Final Bill Form');
        const updatedDocs = [...existing, newDoc];
        await updatePurchaseOrder(po.id, po.branchId, { documents: updatedDocs });
        setDocumentRecords(updatedDocs);
        setCompiledPdfUrl(null);
        toast({ title: 'Bill Form Uploaded', description: `Attached "${file.name}" with Security Key verified.` });
      } catch (error) {
        toast({ variant: 'destructive', title: 'Upload Failed', description: error instanceof Error ? error.message : 'Could not save the final bill form.' });
      }
    };
    reader.onerror = () => toast({ variant: 'destructive', title: 'Upload Failed', description: 'Could not read the final bill form.' });
    reader.readAsDataURL(file);
  };

  async function onSubmit(data: FormValues) {
    if (!data.billFormFile?.dataUrl || !documentRecords.some(document => document.type === 'Final Bill Form')) {
      toast({ variant: 'destructive', title: 'Final Bill Form Required', description: 'Upload the completed and signed final bill form before transmitting the dossier.' });
      return;
    }
    if (!documentRecords.some(document => document.type === 'Supporting Document')) {
      toast({ variant: 'destructive', title: 'Supporting Document Required', description: 'Upload at least one supporting quotation, sanction order, voucher, or challan before transmitting.' });
      return;
    }

    // SECURITY KEY VALIDATION
    const keyValidation = validateSecurityKeyMatch(data.enteredSecurityKey, po.physicalVerificationKey);
    if (!keyValidation.valid) {
      toast({
        variant: 'destructive',
        title: 'Security Key Verification Failed',
        description: keyValidation.error,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      // Auto-compile PDF if not compiled yet
      let finalDossierUrl = compiledPdfUrl;
      if (!finalDossierUrl) {
        const generated = await generatePurchaseDossierPdf({ ...po, documents: documentRecords }, { branchName, budgetHeadName });
        if (!currentUser?.uid) throw new Error('Sign in again before transmitting the purchase dossier.');
        finalDossierUrl = await uploadPurchaseDocument(generated.dataUrl, 'application/pdf', po.branchId, currentUser.uid);
      }

      const dossierDoc: any = {
        id: `doc_dossier_${Date.now()}`,
        stage: 'compiled_dossier',
        type: 'Consolidated Single PDF Dossier',
        url: finalDossierUrl,
        fileType: 'application/pdf',
        fileName: `SGPC_Purchase_Dossier_PO-${po.id.slice(0, 8)}_Key_${keyValidation.cleanedKey}.pdf`,
        uploadedBy: currentUser?.uid || '',
        uploadedByName: currentUserProfile?.name || currentUser?.email || 'Branch Principal',
        uploadedAt: new Date().toISOString(),
        securityKeyVerified: true,
        securityKeyVerifiedAt: new Date().toISOString(),
        securityKeyExtracted: keyValidation.cleanedKey,
      };

      const existingDocs = documentRecords.filter(d => d.type !== 'Consolidated Single PDF Dossier');

      await updatePurchaseOrder(po.id, po.branchId, {
        status: 'Awaiting Final Approval',
        reviewDetails: {
          reviewedBy: currentUser?.uid || '',
          reviewedAt: new Date().toISOString(),
          notes: data.reviewNotes,
        },
        compiledDossier: {
          compiledAt: new Date().toISOString(),
          compiledBy: currentUser?.uid || '',
          compiledByName: currentUserProfile?.name || currentUser?.email || 'Branch Principal',
          dossierPdfUrl: finalDossierUrl,
          documentSerialOrder: [
            '1. Official Purchase Order (Requisition) with 8-digit Key',
            '2. 3-Member Purchase Committee Sanction Note',
            '3. Vendor Tax Invoice & Bill Document',
            '4. Store Keeper GRN & Stock Register Entry',
            '5. Statutory Tax, GST & TDS Assessment ("Adat")',
            '6. Supporting Quotations & Comparative Vouchers',
            '7. Consolidated Bill Form & Transmittal Certificate',
          ],
          verifiedByBranch: true,
          verifiedByBranchAt: new Date().toISOString(),
          verifiedByBranchName: currentUserProfile?.name || currentUser?.email || 'Branch Principal',
          forwardedToAdminAt: new Date().toISOString(),
          adminApprovalThreshold: isExceedingThreshold ? '>= ₹5,000' : '< ₹5,000',
        },
        documents: [...existingDocs, dossierDoc],
      });

      toast({
        title: 'Dossier Verified & Transmitted to Admin!',
        description: isExceedingThreshold
          ? `Transmitted to Secretary Education (Head Office) Approval Queue (>= ₹5,000).`
          : `Transmitted to Internal Auditor & Central Admin Approval Queue (< ₹5,000).`,
      });
      setOpen(false);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Transmittal Failed', description: e instanceof Error ? e.message : 'Could not transmit dossier.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  const expectedKey = formatSecurityKey(po.physicalVerificationKey);
  const supportingDocs = documentRecords.filter(d => d.type === 'Supporting Document');
  const billFormDoc = documentRecords.find(d => d.type === 'Final Bill Form');

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button size="sm" className="bg-purple-600 hover:bg-purple-700 text-white font-black text-xs rounded-xl gap-1.5 shadow-sm">
            <FileSearch className="h-3.5 w-3.5" />
            <span>Verify &amp; Compile Dossier (Branch)</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-6 bg-gradient-to-r from-purple-950 via-purple-900 to-slate-900 text-white rounded-t-[2rem]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                <FileCheck2 className="h-5 w-5 text-purple-300" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white">Branch Verification &amp; Single PDF Dossier</DialogTitle>
                <DialogDescription className="text-xs text-purple-200">
                  Verify all 6 serial stages, attach supporting docs/bill form, and compile publication-ready Single PDF.
                </DialogDescription>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">Security Key</span>
              <p className="font-mono font-black text-sm text-white">{expectedKey}</p>
            </div>
          </div>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 space-y-5">
            {/* 6-Stage Institutional Verification Summary Grid */}
            <div className="border border-slate-200 rounded-2xl p-4 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="text-xs font-black uppercase text-slate-800">
                  Serial Verification Checkpoint Summary
                </span>
                <Badge
                  variant="outline"
                  className={isExceedingThreshold ? 'border-amber-500 text-amber-800 bg-amber-50 font-black' : 'border-emerald-500 text-emerald-800 bg-emerald-50 font-black'}
                >
                  {isExceedingThreshold ? 'Threshold: >= ₹5,000 (Secretary Education)' : 'Threshold: < ₹5,000 (Central Admin)'}
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">1. PO Requisition:</span>
                  <span className="font-bold text-slate-800 font-mono">{po.purpose}</span>
                </div>
                <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">2. 3-Member Committee:</span>
                  <span className="font-bold text-indigo-700">
                    {po.committeeDetails?.members?.length || po.assignedToUserIds?.length || 3} Members Assigned
                  </span>
                </div>
                <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">3. Vendor Invoice:</span>
                  <span className="font-bold text-emerald-700">{tax?.billNumber || 'Attached'}</span>
                </div>
                <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">4. Store Receipt / GRN:</span>
                  <span className="font-bold text-teal-700">{po.storeDetails?.grnNumber || 'Logged'}</span>
                </div>
                <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">5. Gross Bill Amount:</span>
                  <span className="font-black text-slate-900 font-mono">{currencyFormatter.format(grossTotal)}</span>
                </div>
                <div className="p-2.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between">
                  <span className="text-slate-500">6. Net Payable (Less TDS):</span>
                  <span className="font-black text-emerald-700 font-mono">{currencyFormatter.format(netPayable)}</span>
                </div>
              </div>
            </div>

            {/* MANDATORY 8-Digit Key Input */}
            <FormField
              control={form.control}
              name="enteredSecurityKey"
              render={({ field }) => (
                <FormItem className="bg-amber-500/10 p-4 rounded-2xl border border-amber-300">
                  <FormLabel className="text-xs font-black uppercase text-amber-900 flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4 text-amber-700" />
                    Confirm 8-Digit Security Key for Dossier Verification*
                  </FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder={`Enter the 8 digits written on all vouchers (e.g. ${po.physicalVerificationKey || '12345678'})`}
                      maxLength={8}
                      className="h-11 rounded-xl bg-white border-amber-300 font-mono font-black text-sm tracking-widest text-amber-900"
                    />
                  </FormControl>
                  <FormDescription className="text-[11px] text-amber-800 font-medium">
                    Strict institutional rule: Every document attached must have the exact key [{po.physicalVerificationKey || 'N/A'}] written on it.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Bill Form & Supporting Documents Attachment */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Bill Form Upload */}
              <div className="border border-slate-200 p-4 rounded-2xl bg-white space-y-2">
                <FormLabel className="text-xs font-black uppercase text-slate-800 flex items-center justify-between">
                  <span>Consolidated Bill Form*</span>
                  {billFormDoc && <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 text-[9px] font-black">Attached</Badge>}
                </FormLabel>
                <p className="text-[11px] text-slate-500 font-medium">
                  Upload signed branch institutional bill summary form.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => billFormInputRef.current?.click()}
                  className="w-full rounded-xl font-bold text-xs border-slate-300 gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" /> Attach Bill Form
                </Button>
                <Input type="file" ref={billFormInputRef} className="hidden" accept="image/jpeg,image/png,application/pdf" onChange={handleUploadBillForm} />
                {billFormDoc && (
                  <p className="text-[10px] text-emerald-700 font-bold truncate">✓ {billFormDoc.fileName}</p>
                )}
                {!billFormDoc && <p className="text-[10px] font-semibold text-amber-700">Required before dossier compilation.</p>}
              </div>

              {/* Supporting Documents (Quotations / Vouchers) */}
              <div className="border border-slate-200 p-4 rounded-2xl bg-white space-y-2">
                <FormLabel className="text-xs font-black uppercase text-slate-800 flex items-center justify-between">
                  <span>Supporting Documents ({supportingDocs.length})</span>
                  <PlusCircle className="h-3.5 w-3.5 text-purple-600 cursor-pointer" onClick={() => supportingFileInputRef.current?.click()} />
                </FormLabel>
                <p className="text-[11px] text-slate-500 font-medium">
                  Attach comparative quotations, sanction order, or challans.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => supportingFileInputRef.current?.click()}
                  className="w-full rounded-xl font-bold text-xs border-slate-300 gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" /> Add Supporting Voucher
                </Button>
                <Input type="file" ref={supportingFileInputRef} className="hidden" accept="image/jpeg,image/png,application/pdf" onChange={handleAddSupportingDoc} />
                {supportingDocs.length > 0 && (
                  <div className="space-y-1">
                    {supportingDocs.map(d => (
                      <p key={d.id} className="text-[10px] text-slate-600 truncate">📄 {d.fileName}</p>
                    ))}
                  </div>
                )}
                {supportingDocs.length === 0 && <p className="text-[10px] font-semibold text-amber-700">At least one supporting document is required.</p>}
              </div>
            </div>

            {/* Single Serial PDF Dossier Generation & Preview Box */}
            <div className="bg-purple-50 dark:bg-slate-800/80 border border-purple-200 p-4 rounded-2xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-purple-950">
                    <FileCheck2 className="h-4 w-4 text-purple-700" />
                    Consolidated Single PDF Dossier (Serial Order)
                  </div>
                  <p className="text-[11px] text-purple-800 font-medium">
                    Order: PO &rarr; Committee Sanction &rarr; Vendor Bill &rarr; Store GRN &rarr; Tax/TDS &rarr; Supporting &rarr; Bill Form.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isCompilingPdf || !billFormDoc || supportingDocs.length === 0}
                    onClick={handleCompilePdf}
                    className="rounded-xl border-purple-300 text-purple-700 hover:bg-purple-100 font-bold text-xs gap-1.5"
                  >
                    <FileSearch className="h-3.5 w-3.5" />
                    <span>{compiledPdfUrl ? 'Re-Compile Single PDF' : 'Compile Single PDF'}</span>
                  </Button>
                  {compiledPdfUrl && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => openDocument(compiledPdfUrl)}
                      className="bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs rounded-xl gap-1.5"
                    >
                      <Eye className="h-3.5 w-3.5" /> Preview PDF
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Branch Verification Notes */}
            <FormField
              control={form.control}
              name="reviewNotes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-black uppercase text-slate-700">Branch Verification &amp; Audit Notes*</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Enter branch audit findings and transmittal notes..."
                      className="rounded-xl border-slate-200 text-xs font-medium min-h-[65px]"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="gap-2 pt-2 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || !billFormDoc || supportingDocs.length === 0}
                className="bg-purple-600 hover:bg-purple-700 text-white font-black rounded-xl shadow-md gap-1.5"
              >
                <Send className="h-4 w-4" />
                <span>Verify &amp; Transmit to Admin (as per rules)</span>
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
