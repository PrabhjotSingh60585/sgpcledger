'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, Camera, FileText, CheckCircle2, AlertTriangle, KeyRound, X, ShoppingCart, Loader2 } from 'lucide-react';
import type { PurchaseOrder } from '@/lib/types';
import { validateSecurityKeyMatch, formatSecurityKey } from '@/lib/purchase-security-key';
import { AddPartyDialog } from '@/components/parties/add-party-dialog';
import Image from 'next/image';
import { generateFirebaseAIJson } from '@/lib/firebase-ai';
import { Checkbox } from '@/components/ui/checkbox';
import { uploadPurchaseDocument } from '@/lib/purchase-document-storage';

const committeeBillSchema = z.object({
  vendorId: z.string().min(1, 'Please select or add vendor.'),
  billNumber: z.string().min(1, 'Vendor bill / invoice number is required.'),
  purchaseDate: z.string().min(1, 'Purchase date is required.'),
  enteredSecurityKey: z.string().min(8, '8-digit security key written on the bill is mandatory.'),
  billDocument: z.object({
    dataUrl: z.string().min(1, 'Bill document scan is required.'),
    fileName: z.string(),
    fileType: z.string(),
  }),
});

type FormValues = z.infer<typeof committeeBillSchema>;
type VendorBillOcr = {
  vendorName?: string;
  billNumber?: string;
  purchaseDate?: string;
  gstin?: string;
  taxableValue?: number | null;
  cgst?: number | null;
  sgst?: number | null;
  igst?: number | null;
  cess?: number | null;
  tdsApplicable?: boolean | null;
  tdsSection?: string;
  tdsRate?: number | null;
  tdsAmount?: number | null;
  totalBillAmount?: number | null;
  taxExemptionReason?: string;
  lineItems?: Array<{
    poItemIndex?: number;
    name?: string;
    quantity?: number | null;
    rate?: number | null;
    amount?: number | null;
  }>;
};

export function CommitteeBillUploadDialog({
  po,
  trigger,
}: {
  po: PurchaseOrder;
  trigger?: React.ReactNode;
}) {
  const { parties, updatePurchaseOrder, currentUser, currentUserProfile } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isReadingBill, setIsReadingBill] = React.useState(false);
  const [billOcr, setBillOcr] = React.useState<VendorBillOcr | null>(null);
  const [billOcrConfirmed, setBillOcrConfirmed] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);

  const vendorParties = React.useMemo(() => {
    return (parties || []).filter(p => p.type !== 'Budget Head' && p.type !== 'Grant');
  }, [parties]);

  const form = useForm<FormValues>({
    resolver: zodResolver(committeeBillSchema),
    defaultValues: {
      vendorId: po.purchaseDetails?.vendorId || '',
      billNumber: po.purchaseDetails?.billNumber || '',
      purchaseDate: po.purchaseDetails?.purchaseDate ? po.purchaseDetails.purchaseDate.split('T')[0] : new Date().toISOString().split('T')[0],
      enteredSecurityKey: '',
    },
  });

  React.useEffect(() => {
    const subscription = form.watch((_, change) => {
      if (['vendorId', 'billNumber', 'purchaseDate'].includes(change.name || '')) setBillOcrConfirmed(false);
    });
    return () => subscription.unsubscribe();
  }, [form]);

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const readVendorBill = async (dataUrl: string, fileName: string, fileType: string) => {
    form.setValue('billDocument', { dataUrl, fileName, fileType }, { shouldDirty: true, shouldValidate: true });
    setBillOcr(null);
    setBillOcrConfirmed(false);
    setIsReadingBill(true);
    try {
      const poItems = po.items.map((item, index) => `${index + 1}. ${item.name}, approved quantity ${item.quantity}`).join('\n');
      const parsed = await generateFirebaseAIJson<VendorBillOcr>(
        `Read this vendor tax invoice. It may be in Punjabi, Hindi, or English. Extract only values visibly printed; do not calculate or invent absent values. Map invoice rows to the closest approved purchase-order item by index and name. The approved items are:\n${poItems}\nReturn JSON: vendorName, billNumber, purchaseDate (YYYY-MM-DD), gstin, taxableValue, cgst, sgst, igst, cess, tdsApplicable, tdsSection, tdsRate, tdsAmount, totalBillAmount (gross before TDS), taxExemptionReason, lineItems [{poItemIndex (1-based), name, quantity, rate, amount}]. Use null for unreadable/missing numbers and [] if no line items are legible.`,
        { mediaUrl: dataUrl },
      );
      if (!parsed || (!parsed.billNumber && !parsed.vendorName && !parsed.lineItems?.length && parsed.taxableValue == null && parsed.totalBillAmount == null)) {
        throw new Error('No usable invoice details were read. Upload a clearer invoice image or PDF.');
      }
      setBillOcr(parsed);
      if (parsed.billNumber) form.setValue('billNumber', parsed.billNumber.trim(), { shouldDirty: true });
      if (parsed.purchaseDate && /^\d{4}-\d{2}-\d{2}$/.test(parsed.purchaseDate)) {
        form.setValue('purchaseDate', parsed.purchaseDate, { shouldDirty: true });
      }
      const vendorName = parsed.vendorName?.trim().toLocaleLowerCase();
      const matchedVendor = vendorName && vendorParties.find(v =>
        v.name.toLocaleLowerCase() === vendorName ||
        v.name.toLocaleLowerCase().includes(vendorName) ||
        vendorName.includes(v.name.toLocaleLowerCase())
      );
      if (matchedVendor) form.setValue('vendorId', matchedVendor.id, { shouldDirty: true });
      toast({ title: 'Invoice OCR Complete', description: 'Invoice and tax values were extracted where visible. Review all values and compare them with the original before confirming.' });
    } catch (error) {
      setBillOcr(null);
      toast({
        variant: 'destructive',
        title: 'Invoice OCR Failed',
        description: error instanceof Error ? error.message : 'Could not extract invoice data.',
      });
    } finally {
      setIsReadingBill(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      if (file.size > 8 * 1024 * 1024 || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
        toast({ variant: 'destructive', title: 'Unsupported Invoice File', description: 'Upload a PDF, JPEG, or PNG invoice no larger than 8 MB.' });
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        void readVendorBill(dataUrl, file.name, file.type || 'image/jpeg');
      };
      reader.onerror = () => toast({ variant: 'destructive', title: 'Upload Failed', description: 'Could not read the selected vendor invoice.' });
      reader.readAsDataURL(file);
    }
  };

  const handleCameraOpen = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setShowCamera(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access device camera.' });
    }
  };

  const handleCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');

      void readVendorBill(dataUrl, `vendor-bill-snap-${Date.now()}.jpg`, 'image/jpeg');
      stopCamera();
    }
  };

  async function onSubmit(data: FormValues) {
    if (!billOcr || !billOcrConfirmed) {
      toast({ variant: 'destructive', title: 'Invoice OCR Review Required', description: 'Upload the invoice, review its OCR results, and confirm the extracted values before forwarding it to the branch.' });
      return;
    }
    // MANDATORY SECURITY KEY CHECK
    const keyValidation = validateSecurityKeyMatch(data.enteredSecurityKey, po.physicalVerificationKey);
    if (!keyValidation.valid) {
      toast({
        variant: 'destructive',
        title: 'Security Key Verification Failed',
        description: keyValidation.error || 'The security key written on the bill does not match this Purchase Order.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const documentUrl = await uploadPurchaseDocument(
        data.billDocument.dataUrl,
        data.billDocument.fileType,
        po.branchId,
        currentUser?.uid || po.createdBy,
      );

      const billDoc = {
        id: `doc_${Date.now()}`,
        stage: 'purchase',
        type: 'Vendor Bill',
        url: documentUrl,
        fileType: data.billDocument.fileType,
        fileName: data.billDocument.fileName,
        uploadedBy: currentUser?.uid || po.createdBy,
        uploadedByName: currentUserProfile?.name || currentUser?.email || 'Committee Member',
        uploadedAt: new Date().toISOString(),
        securityKeyVerified: true,
        securityKeyVerifiedAt: new Date().toISOString(),
        securityKeyExtracted: keyValidation.cleanedKey,
      };

      const existingDocs = (po.documents || []).filter(d => d.type !== 'Vendor Bill');
      const extractedItems = po.items.map((item, index) => {
        const extracted = billOcr.lineItems?.find(line => line.poItemIndex === index + 1) ||
          billOcr.lineItems?.find(line => line.name?.trim().toLocaleLowerCase() === item.name.trim().toLocaleLowerCase());
        return {
          poItemId: item.id,
          name: extracted?.name?.trim() || item.name,
          quantity: typeof extracted?.quantity === 'number' && Number.isFinite(extracted.quantity) ? extracted.quantity : item.quantity,
          rate: typeof extracted?.rate === 'number' && Number.isFinite(extracted.rate) ? extracted.rate : 0,
        };
      });

      await updatePurchaseOrder(po.id, po.branchId, {
        status: 'Pending Branch Tax Entry',
        purchaseDetails: {
          vendorId: data.vendorId,
          billNumber: data.billNumber,
          purchaseDate: new Date(data.purchaseDate).toISOString(),
          items: extractedItems,
          gstin: billOcr.gstin || vendorParties.find(v => v.id === data.vendorId)?.gstin || '',
          ...(typeof billOcr.taxableValue === 'number' ? { taxableValue: billOcr.taxableValue } : {}),
          ...(typeof billOcr.cgst === 'number' ? { cgst: billOcr.cgst } : {}),
          ...(typeof billOcr.sgst === 'number' ? { sgst: billOcr.sgst } : {}),
          ...(typeof billOcr.igst === 'number' ? { igst: billOcr.igst } : {}),
          ...(typeof billOcr.cess === 'number' ? { cess: billOcr.cess } : {}),
          ...(typeof billOcr.tdsApplicable === 'boolean' ? { tdsApplicable: billOcr.tdsApplicable } : {}),
          ...(billOcr.tdsSection ? { tdsSection: billOcr.tdsSection } : {}),
          ...(typeof billOcr.tdsRate === 'number' ? { tdsRate: billOcr.tdsRate } : {}),
          ...(typeof billOcr.tdsAmount === 'number' ? { tdsAmount: billOcr.tdsAmount } : {}),
          ...(typeof billOcr.totalBillAmount === 'number' ? { totalBillAmount: billOcr.totalBillAmount } : {}),
          ...(billOcr.taxExemptionReason ? { taxExemptionReason: billOcr.taxExemptionReason } : {}),
        },
        documents: [...existingDocs, billDoc],
      });

      toast({
        title: 'Vendor Bill Uploaded & Key Verified!',
        description: `Bill #${data.billNumber} uploaded by Committee. Security Key verified. Forwarded for Branch Tax & TDS entry.`,
      });
      setOpen(false);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Upload Failed', description: e instanceof Error ? e.message : 'Could not save bill.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  const expectedKey = formatSecurityKey(po.physicalVerificationKey);
  const billDocValue = form.watch('billDocument');

  return (
    <Dialog open={open} onOpenChange={isOpen => { setOpen(isOpen); if (!isOpen) stopCamera(); }}>
      <DialogTrigger asChild>
        {trigger || (
          <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl gap-1.5 shadow-sm">
            <ShoppingCart className="h-3.5 w-3.5" />
            <span>Upload Bill (Committee)</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-6 bg-gradient-to-r from-emerald-900 via-emerald-800 to-slate-900 text-white rounded-t-[2rem]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                <ShoppingCart className="h-5 w-5 text-emerald-300" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white">Purchase Committee Bill Upload</DialogTitle>
                <DialogDescription className="text-xs text-emerald-200">
                  Upload vendor invoice with the mandatory 8-digit security key written on it.
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        {/* Security Key Notice Banner */}
        <div className="p-4 mx-6 mt-6 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3">
          <KeyRound className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 space-y-1">
            <p className="font-black uppercase tracking-wider text-amber-800">
              Required Security Key: <span className="font-mono text-sm underline font-black">{expectedKey}</span>
            </p>
            <p className="text-[11px] text-amber-700 font-medium">
              You must write or check that this exact 8-digit key is physically written on the invoice before uploading.
            </p>
          </div>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 space-y-5 pt-3">
            {/* Vendor Selector & Onboarding */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <FormLabel className="text-xs font-black uppercase text-slate-700">Vendor / Supplier</FormLabel>
                <AddPartyDialog
                  preselectedType="Vendor"
                  trigger={
                    <Button type="button" variant="ghost" size="sm" className="h-6 text-[10px] text-emerald-700 font-bold p-0 hover:bg-transparent">
                      + Add New Vendor
                    </Button>
                  }
                />
              </div>
              <FormField
                control={form.control}
                name="vendorId"
                render={({ field }) => (
                  <FormItem>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="h-10 rounded-xl border-slate-200 font-bold text-xs bg-white">
                          <SelectValue placeholder="Select vendor from directory" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {vendorParties.map(v => (
                          <SelectItem key={v.id} value={v.id} className="text-xs font-medium">
                            {v.name} {v.gstin ? `(GSTIN: ${v.gstin})` : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Bill Number & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="billNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Vendor Bill / Invoice No.</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. INV-2026-904" {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="purchaseDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Invoice Date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* MANDATORY 8-Digit Key Input */}
            <FormField
              control={form.control}
              name="enteredSecurityKey"
              render={({ field }) => (
                <FormItem className="bg-amber-500/10 p-4 rounded-2xl border border-amber-300">
                  <FormLabel className="text-xs font-black uppercase text-amber-900 flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4 text-amber-700" />
                    Confirm 8-Digit Security Key Written on Bill*
                  </FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder={`Enter the 8 digits written on bill (e.g. ${po.physicalVerificationKey || '12345678'})`}
                      maxLength={8}
                      className="h-11 rounded-xl bg-white border-amber-300 font-mono font-black text-sm tracking-widest text-amber-900 placeholder:text-amber-400 placeholder:tracking-normal"
                    />
                  </FormControl>
                  <FormDescription className="text-[11px] text-amber-800 font-medium">
                    Strict institutional verification: The upload will be rejected if this doesn't match the PO key ({po.physicalVerificationKey || 'N/A'}).
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Document Scan / Photo Attachment */}
            <div className="space-y-2 border border-slate-200 p-4 rounded-2xl bg-white">
              <FormLabel className="text-xs font-black uppercase text-slate-700">Original Vendor Bill Scan / Photo*</FormLabel>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl font-bold text-xs border-slate-300 gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" /> Upload Image / PDF
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCameraOpen}
                  className="rounded-xl font-bold text-xs border-slate-300 gap-1.5"
                >
                  <Camera className="h-3.5 w-3.5" /> Snap Photo
                </Button>
              </div>
              <Input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf" onChange={handleFileChange} />

              {billDocValue?.dataUrl && (
                <div className="mt-3 flex items-center gap-3 p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                  {billDocValue.dataUrl.startsWith('data:image/') ? (
                    <div className="relative h-14 w-14 rounded-lg overflow-hidden border border-emerald-300 shrink-0">
                      <Image src={billDocValue.dataUrl} alt="Bill preview" fill className="object-cover" />
                    </div>
                  ) : (
                    <FileText className="h-10 w-10 text-emerald-600 shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-emerald-950 truncate">{billDocValue.fileName}</p>
                    <p className="text-[10px] text-emerald-700 font-medium">Document attached ready for verification</p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      form.setValue('billDocument', undefined as any);
                      setBillOcr(null);
                      setBillOcrConfirmed(false);
                    }}
                    className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
            {isReadingBill && (
              <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-semibold text-blue-900">
                <Loader2 className="h-4 w-4 animate-spin" /> Reading invoice details and taxes. Keep this dialog open.
              </div>
            )}
            {billOcr && (
              <div className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
                <div>
                  <p className="text-xs font-black uppercase text-indigo-950">OCR invoice details — branch will verify amounts</p>
                  <p className="text-[11px] text-indigo-800">Compare these values and the vendor/date/number above with the original. OCR output is a draft, not an accounting approval.</p>
                </div>
                <div className="grid gap-1 text-xs text-slate-800 sm:grid-cols-2">
                  <p><b>Vendor read:</b> {billOcr.vendorName || 'Not clear'}</p>
                  <p><b>GSTIN:</b> {billOcr.gstin || 'Not clear'}</p>
                  <p><b>Taxable value:</b> {billOcr.taxableValue ?? 'Not clear'}</p>
                  <p><b>CGST / SGST:</b> {billOcr.cgst ?? 'Not clear'} / {billOcr.sgst ?? 'Not clear'}</p>
                  <p><b>IGST / Cess:</b> {billOcr.igst ?? 'Not clear'} / {billOcr.cess ?? 'Not clear'}</p>
                  <p><b>Gross total:</b> {billOcr.totalBillAmount ?? 'Not clear'}</p>
                  <p><b>TDS:</b> {billOcr.tdsApplicable ? `${billOcr.tdsSection || ''} ${billOcr.tdsRate ?? ''}% · ${billOcr.tdsAmount ?? 'amount unclear'}` : 'Not shown / not applicable'}</p>
                  {billOcr.taxExemptionReason && <p><b>Exemption note:</b> {billOcr.taxExemptionReason}</p>}
                </div>
                {billOcr.lineItems?.length ? (
                  <div className="overflow-x-auto rounded-xl border border-indigo-100 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-indigo-100/70 text-indigo-950"><tr><th className="p-2">Invoice item</th><th className="p-2">Qty</th><th className="p-2">Rate</th><th className="p-2">Amount</th></tr></thead>
                      <tbody>{billOcr.lineItems.map((item, index) => (
                        <tr key={`${index}-${item.name}`} className="border-t">
                          <td className="p-2">{item.name || `Item ${index + 1}`}</td>
                          <td className="p-2">{item.quantity ?? 'Unclear'}</td>
                          <td className="p-2">{item.rate ?? 'Unclear'}</td>
                          <td className="p-2">{item.amount ?? 'Unclear'}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                ) : <p className="text-xs text-amber-800">No item rows were confidently read; the branch must compare the original invoice with the approved order.</p>}
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-indigo-200 bg-white p-3 text-xs font-bold text-slate-800">
                  <Checkbox checked={billOcrConfirmed} onCheckedChange={(checked) => setBillOcrConfirmed(checked === true)} />
                  <span>I compared the invoice scan and the vendor, bill number, date, and extracted item/tax values with the physical invoice. Any unclear values will be verified by the branch before accounting.</span>
                </label>
              </div>
            )}

            {/* Camera Overlay */}
            {showCamera && (
              <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white p-6 rounded-[2rem] space-y-4 w-full max-w-lg shadow-2xl">
                  <div className="flex justify-between items-center text-slate-900">
                    <h3 className="text-lg font-black">Capture Vendor Invoice</h3>
                    <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full">
                      <X className="h-5 w-5" />
                    </Button>
                  </div>
                  <video ref={videoRef} className="w-full aspect-video rounded-xl bg-black" autoPlay muted playsInline />
                  <div className="flex gap-3 pt-2">
                    <Button className="flex-1 h-11 rounded-xl font-bold text-white bg-emerald-600 hover:bg-emerald-700" onClick={handleCapture}>
                      Capture Page
                    </Button>
                    <Button className="flex-1 h-11 rounded-xl font-bold" variant="outline" onClick={stopCamera}>
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <DialogFooter className="gap-2 pt-2 border-t border-slate-100">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || isReadingBill || !billDocValue || !billOcrConfirmed}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl shadow-md gap-1.5"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Verify Key &amp; Submit Bill</span>
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
