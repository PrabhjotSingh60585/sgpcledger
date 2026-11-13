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
import { Checkbox } from '@/components/ui/checkbox';
import { uploadPurchaseDocument } from '@/lib/purchase-document-storage';
import { scanBillImage } from '@/lib/ai/document-scan';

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

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const readVendorBill = async (dataUrl: string, fileName: string, fileType: string, sourceFile?: File) => {
    form.setValue('billDocument', { dataUrl, fileName, fileType }, { shouldDirty: true, shouldValidate: true });
    toast({ title: 'Invoice Attached', description: 'Reading the invoice, then compare every field with the original.' });

    if (!sourceFile || !fileType.startsWith('image/')) {
      toast({
        title: 'PDF attached',
        description: 'AI pre-fill works on page images. Upload a JPEG/PNG scan to auto-fill the vendor, invoice number and date.',
      });
      return;
    }

    try {
      const { bill, providerUsed } = await scanBillImage(sourceFile, { branchCode: 'HQ' });
      const normalise = (value: string) =>
        value.toLowerCase().replace(/[^a-z0-9\u0a00-\u0a7f]+/g, ' ').trim();
      const vendorMatch = bill.vendorName
        ? vendorParties.find(vendor => normalise(vendor.name) === normalise(bill.vendorName))
          || vendorParties.find(vendor => normalise(vendor.name).includes(normalise(bill.vendorName).slice(0, 6)))
        : undefined;

      if (bill.invoiceNumber) form.setValue('billNumber', bill.invoiceNumber, { shouldDirty: true, shouldValidate: true });
      if (bill.invoiceDate) form.setValue('purchaseDate', bill.invoiceDate, { shouldDirty: true, shouldValidate: true });
      if (vendorMatch) form.setValue('vendorId', vendorMatch.id, { shouldDirty: true, shouldValidate: true });

      toast({
        title: '🤖 AI Invoice Pre-fill',
        description: `${providerUsed} · ${bill.confidence}% confidence. Verify vendor, invoice number and date against the original bill.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'AI pre-fill skipped',
        description: err instanceof Error ? err.message : 'Could not read this invoice.',
      });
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
        void readVendorBill(dataUrl, file.name, file.type || 'image/jpeg', file);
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

      const snapName = `vendor-bill-snap-${Date.now()}.jpg`;
      void fetch(dataUrl)
        .then(res => res.blob())
        .then(blob => readVendorBill(dataUrl, snapName, 'image/jpeg', new File([blob], snapName, { type: 'image/jpeg' })))
        .catch(() => {});
      stopCamera();
    }
  };

  async function onSubmit(data: FormValues) {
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
      const extractedItems = po.items.map(item => ({ poItemId: item.id, name: item.name, quantity: item.quantity, rate: 0 }));

      await updatePurchaseOrder(po.id, po.branchId, {
        status: 'Pending Branch Tax Entry',
        purchaseDetails: {
          vendorId: data.vendorId,
          billNumber: data.billNumber,
          purchaseDate: new Date(data.purchaseDate).toISOString(),
          items: extractedItems,
          gstin: vendorParties.find(v => v.id === data.vendorId)?.gstin || '',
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
                    }}
                    className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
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
                disabled={isSubmitting || !billDocValue}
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
