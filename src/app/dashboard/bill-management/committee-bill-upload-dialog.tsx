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
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import {
  Upload,
  Camera,
  FileText,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  X,
  ShoppingCart,
  Loader2,
  ScanLine,
  Sparkles,
  ShieldCheck,
  Building2,
  CalendarDays,
  Hash,
  IndianRupee,
  RefreshCw,
  FileCheck2,
} from 'lucide-react';
import type { PurchaseOrder } from '@/lib/types';
import { validateSecurityKeyMatch, formatSecurityKey } from '@/lib/purchase-security-key';
import { AddPartyDialog } from '@/components/parties/add-party-dialog';
import Image from 'next/image';
import { Checkbox } from '@/components/ui/checkbox';
import { uploadPurchaseDocument } from '@/lib/purchase-document-storage';
import { scanBillImage, type ExtractedBill } from '@/lib/ai/document-scan';
import { cn } from '@/lib/utils';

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

type OcrState = {
  status: 'idle' | 'reading' | 'done' | 'failed' | 'skipped';
  progress: number;
  message: string;
  provider: string | null;
  extracted: ExtractedBill | null;
  vendorMatched: boolean;
  error: string | null;
};

const IDLE_OCR: OcrState = {
  status: 'idle',
  progress: 0,
  message: 'Attach a JPEG/PNG invoice scan to auto-read the vendor, invoice number, date and tax totals.',
  provider: null,
  extracted: null,
  vendorMatched: false,
  error: null,
};

function confidenceTone(confidence: number): { label: string; className: string } {
  if (confidence >= 80) return { label: 'High confidence', className: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  if (confidence >= 55) return { label: 'Review carefully', className: 'bg-amber-100 text-amber-800 border-amber-200' };
  return { label: 'Low confidence', className: 'bg-rose-100 text-rose-800 border-rose-200' };
}

function readableSize(dataUrl: string): string {
  const bytes = Math.round((dataUrl.length * 3) / 4);
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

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
  const [ocr, setOcr] = React.useState<OcrState>(IDLE_OCR);
  const [ocrConfirmed, setOcrConfirmed] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);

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
    setOcrConfirmed(false);

    if (!sourceFile || !fileType.startsWith('image/')) {
      setOcr({
        ...IDLE_OCR,
        status: 'skipped',
        message: 'PDF attached. OCR pre-fill runs on page images — enter the vendor, invoice number and date manually.',
      });
      toast({
        title: 'PDF attached',
        description: 'AI pre-fill works on page images. Upload a JPEG/PNG scan to auto-fill the vendor, invoice number and date.',
      });
      return;
    }

    setOcr({
      ...IDLE_OCR,
      status: 'reading',
      progress: 2,
      message: 'Starting document intelligence engine…',
    });

    try {
      const { bill, providerUsed } = await scanBillImage(sourceFile, {
        branchCode: 'HQ',
        onProgress: update => setOcr(previous => ({
          ...previous,
          status: 'reading',
          progress: Math.max(previous.progress, Math.min(99, update.progress || 0)),
          message: update.status || previous.message,
        })),
      });

      const normalise = (value: string) =>
        value.toLowerCase().replace(/[^a-z0-9\u0a00-\u0a7f]+/g, ' ').trim();
      const vendorMatch = bill.vendorName
        ? vendorParties.find(vendor => normalise(vendor.name) === normalise(bill.vendorName))
          || vendorParties.find(vendor => normalise(vendor.name).includes(normalise(bill.vendorName).slice(0, 6)))
        : undefined;

      if (bill.invoiceNumber) form.setValue('billNumber', bill.invoiceNumber, { shouldDirty: true, shouldValidate: true });
      if (bill.invoiceDate) form.setValue('purchaseDate', bill.invoiceDate, { shouldDirty: true, shouldValidate: true });
      if (vendorMatch) form.setValue('vendorId', vendorMatch.id, { shouldDirty: true, shouldValidate: true });

      setOcr({
        status: 'done',
        progress: 100,
        message: 'Extraction complete. Compare every value with the original invoice.',
        provider: providerUsed,
        extracted: bill,
        vendorMatched: Boolean(vendorMatch),
        error: null,
      });

      toast({
        title: '🤖 AI Invoice Pre-fill',
        description: `${providerUsed} · ${bill.confidence}% confidence. Verify vendor, invoice number and date against the original bill.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not read this invoice.';
      setOcr({
        status: 'failed',
        progress: 0,
        message: 'Automatic reading stopped. Enter the invoice details manually.',
        provider: null,
        extracted: null,
        vendorMatched: false,
        error: message,
      });
      toast({
        variant: 'destructive',
        title: 'AI pre-fill skipped',
        description: message,
      });
    }
  };

  const attachFile = (file: File) => {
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
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) attachFile(file);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) attachFile(file);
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

    if (ocr.status === 'done' && !ocrConfirmed) {
      toast({
        variant: 'destructive',
        title: 'Confirm the extracted values',
        description: 'Tick the review confirmation after comparing the OCR values with the original invoice.',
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
  const enteredKey = form.watch('enteredSecurityKey') || '';
  const keyMatches = enteredKey.length === 8 && validateSecurityKeyMatch(enteredKey, po.physicalVerificationKey).valid;
  const extracted = ocr.extracted;
  const confidence = extracted?.confidence ?? 0;
  const confidenceMeta = confidenceTone(confidence);

  const steps = [
    { key: 'attach', label: 'Attach invoice', done: Boolean(billDocValue?.dataUrl), active: !billDocValue?.dataUrl },
    { key: 'read', label: 'AI extraction', done: ocr.status === 'done', active: ocr.status === 'reading' },
    { key: 'review', label: 'Human review', done: ocrConfirmed, active: ocr.status === 'done' && !ocrConfirmed },
    { key: 'submit', label: 'Key & submit', done: false, active: Boolean(billDocValue?.dataUrl) && ocrConfirmed },
  ];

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
      <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-6 bg-gradient-to-r from-emerald-900 via-emerald-800 to-slate-900 text-white rounded-t-[2rem]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="h-11 w-11 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                <ShoppingCart className="h-5 w-5 text-emerald-300" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white flex items-center gap-2">
                  Purchase Committee Bill Upload
                  <Badge className="bg-white/10 text-emerald-200 border-white/20 text-[9px] font-black uppercase tracking-wider gap-1">
                    <Sparkles className="h-3 w-3" /> OCR assist
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-200">
                  Scan the vendor invoice — the AI reads vendor, invoice number, date and tax totals, then you confirm each value.
                </DialogDescription>
              </div>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/5 px-4 py-2 text-right">
              <span className="text-[9px] font-black uppercase tracking-wider text-amber-300">Security Key</span>
              <p className="font-mono font-black text-base text-white leading-tight">{expectedKey}</p>
            </div>
          </div>
        </DialogHeader>

        {/* Pipeline Steps */}
        <div className="mx-6 mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {steps.map((step, index) => (
            <div
              key={step.key}
              className={cn(
                'flex items-center gap-2 rounded-xl border px-3 py-2 text-[10px] font-black uppercase tracking-wider',
                step.done
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : step.active
                    ? 'border-emerald-500 bg-white text-emerald-700 shadow-sm'
                    : 'border-slate-200 bg-slate-50 text-slate-500'
              )}
            >
              <span className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-black',
                step.done ? 'bg-emerald-600 text-white' : step.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'
              )}>
                {step.done ? <CheckCircle2 className="h-3 w-3" /> : index + 1}
              </span>
              {step.label}
            </div>
          ))}
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 space-y-5">
            {/* Document Dropzone */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <FormLabel className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                  <FileCheck2 className="h-4 w-4 text-emerald-600" /> Original Vendor Bill Scan / Photo*
                </FormLabel>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">PDF · JPG · PNG up to 8 MB</span>
              </div>

              <Input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf" onChange={handleFileChange} />

              {!billDocValue?.dataUrl ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') fileInputRef.current?.click(); }}
                  onDragOver={event => { event.preventDefault(); setIsDragging(true); }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={cn(
                    'cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all',
                    isDragging ? 'border-emerald-500 bg-emerald-50 scale-[1.01]' : 'border-slate-300 bg-slate-50 hover:border-emerald-400 hover:bg-emerald-50/40'
                  )}
                >
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600/10 text-emerald-700">
                    <ScanLine className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-black text-slate-800">Drop the invoice here or click to browse</p>
                  <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                    JPEG/PNG scans are read by the OCR engine; PDFs are attached without pre-fill.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold text-xs border-slate-300 gap-1.5 pointer-events-none">
                      <Upload className="h-3.5 w-3.5" /> Upload file
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={event => { event.stopPropagation(); void handleCameraOpen(); }}
                      className="rounded-xl font-bold text-xs border-slate-300 gap-1.5"
                    >
                      <Camera className="h-3.5 w-3.5" /> Snap photo
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,180px)_1fr]">
                  <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900/5">
                    {billDocValue.dataUrl.startsWith('data:image/') ? (
                      <div className="relative h-44 w-full">
                        <Image src={billDocValue.dataUrl} alt="Bill preview" fill className="object-cover" unoptimized />
                        {ocr.status === 'reading' && (
                          <div className="absolute inset-0 bg-emerald-900/30">
                            <div className="animate-scanline absolute inset-x-0 top-0 h-1 bg-emerald-400 shadow-[0_0_18px_4px_rgba(16,185,129,0.7)]" />
                            <div className="absolute inset-0 flex items-center justify-center">
                              <span className="rounded-full bg-white/95 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-800 shadow">
                                Scanning…
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex h-44 flex-col items-center justify-center gap-2 text-emerald-700">
                        <FileText className="h-10 w-10" />
                        <span className="text-[10px] font-black uppercase tracking-wider">PDF document</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-black text-emerald-950">{billDocValue.fileName}</p>
                        <p className="text-[10px] font-semibold text-emerald-700">
                          {readableSize(billDocValue.dataUrl)} · {billDocValue.fileType.includes('pdf') ? 'PDF' : 'Image'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Replace invoice"
                          onClick={() => fileInputRef.current?.click()}
                          className="h-8 w-8 rounded-full text-emerald-700 hover:bg-emerald-100"
                        >
                          <RefreshCw className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Remove invoice"
                          onClick={() => {
                            form.setValue('billDocument', undefined as any);
                            form.setValue('enteredSecurityKey', '');
                            setOcr(IDLE_OCR);
                            setOcrConfirmed(false);
                          }}
                          className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {ocr.status === 'reading' && (
                      <div className="rounded-2xl border border-emerald-200 bg-white p-3 space-y-2">
                        <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-emerald-800">
                          <span className="flex items-center gap-1.5"><Loader2 className="h-3 w-3 animate-spin" /> Reading invoice</span>
                          <span>{ocr.progress}%</span>
                        </div>
                        <Progress value={ocr.progress} className="h-1.5" />
                        <p className="text-[10px] font-medium text-slate-500">{ocr.message}</p>
                      </div>
                    )}

                    {ocr.status === 'failed' && (
                      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-[11px] font-medium text-rose-800 flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{ocr.error || ocr.message}</span>
                      </div>
                    )}

                    {ocr.status === 'skipped' && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-medium text-amber-900 flex items-start gap-2">
                        <FileText className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{ocr.message}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* OCR Review Panel */}
            {ocr.status === 'done' && extracted && (
              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-slate-50 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-[11px] font-black uppercase tracking-wider text-slate-800">Extracted invoice intelligence</p>
                      <p className="text-[10px] font-medium text-slate-500">{ocr.provider || 'AI engine'} · 2-pass OCR + field mapping</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={cn('text-[9px] font-black uppercase', confidenceMeta.className)}>
                      {confidenceMeta.label} · {confidence}%
                    </Badge>
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200">
                      <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, confidence)}%` }} />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">
                  {[
                    { icon: Building2, label: 'Vendor', value: extracted.vendorName || 'Not detected', tone: ocr.vendorMatched ? 'text-emerald-700' : 'text-amber-700' },
                    { icon: Hash, label: 'Invoice no.', value: extracted.invoiceNumber || 'Not detected', tone: 'text-slate-800' },
                    { icon: CalendarDays, label: 'Invoice date', value: extracted.invoiceDate || 'Not detected', tone: 'text-slate-800' },
                    { icon: IndianRupee, label: 'Total amount', value: extracted.totalAmount ? `₹${Number(extracted.totalAmount).toLocaleString('en-IN')}` : 'Not detected', tone: 'text-slate-800' },
                  ].map(cell => (
                    <div key={cell.label} className="bg-white p-3">
                      <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-slate-400">
                        <cell.icon className="h-3 w-3" /> {cell.label}
                      </p>
                      <p className={cn('mt-1 truncate text-[11px] font-bold', cell.tone)} title={cell.value}>{cell.value}</p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t bg-slate-50/60 px-4 py-2.5">
                  {extracted.gstin && (
                    <Badge variant="outline" className="text-[9px] font-bold border-slate-300 text-slate-700">GSTIN {extracted.gstin}</Badge>
                  )}
                  {extracted.taxAmount > 0 && (
                    <Badge variant="outline" className="text-[9px] font-bold border-slate-300 text-slate-700">Tax ₹{Number(extracted.taxAmount).toLocaleString('en-IN')}</Badge>
                  )}
                  <Badge variant="outline" className={cn('text-[9px] font-bold', ocr.vendorMatched ? 'border-emerald-300 text-emerald-700' : 'border-amber-300 text-amber-800')}>
                    {ocr.vendorMatched ? 'Vendor matched to directory' : 'Vendor not matched — select manually'}
                  </Badge>
                  <Badge variant="outline" className="text-[9px] font-bold border-slate-300 text-slate-700">
                    {po.items.length} PO line(s) carried forward
                  </Badge>
                </div>

                <label className="flex cursor-pointer items-start gap-3 border-t bg-emerald-50/50 px-4 py-3">
                  <Checkbox
                    checked={ocrConfirmed}
                    onCheckedChange={value => setOcrConfirmed(Boolean(value))}
                    className="mt-0.5 border-emerald-500 data-[state=checked]:bg-emerald-600"
                  />
                  <span className="text-[11px] font-semibold leading-snug text-emerald-950">
                    I compared the vendor, invoice number, date and tax totals with the original invoice.
                    <span className="block text-[10px] font-medium text-emerald-700">Required before the bill can be forwarded for tax entry.</span>
                  </span>
                </label>
              </div>
            )}

            <Separator />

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
                    <FormLabel className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                      Vendor Bill / Invoice No.
                      {ocr.status === 'done' && extracted?.invoiceNumber && (
                        <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-[8px] font-black uppercase text-emerald-700">AI</Badge>
                      )}
                    </FormLabel>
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
                    <FormLabel className="text-xs font-black uppercase text-slate-700 flex items-center gap-1.5">
                      Invoice Date
                      {ocr.status === 'done' && extracted?.invoiceDate && (
                        <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-[8px] font-black uppercase text-emerald-700">AI</Badge>
                      )}
                    </FormLabel>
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
                <FormItem className={cn(
                  'rounded-2xl border p-4 transition-colors',
                  keyMatches ? 'border-emerald-300 bg-emerald-50/60' : 'border-amber-300 bg-amber-500/10'
                )}>
                  <FormLabel className="text-xs font-black uppercase text-amber-900 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <KeyRound className="h-4 w-4 text-amber-700" />
                      Confirm 8-Digit Security Key Written on Bill*
                    </span>
                    <span className="flex items-center gap-1 text-[10px] font-black uppercase tracking-wider">
                      {keyMatches ? (
                        <><ShieldCheck className="h-3.5 w-3.5 text-emerald-700" /><span className="text-emerald-700">Key matched</span></>
                      ) : (
                        <span className="text-amber-700">{enteredKey.length}/8 digits</span>
                      )}
                    </span>
                  </FormLabel>
                  <FormControl>
                    <div className="flex items-center gap-2">
                      <Input
                        {...field}
                        placeholder="Enter the 8 digits written on bill"
                        maxLength={8}
                        inputMode="numeric"
                        className={cn(
                          'h-11 rounded-xl bg-white font-mono font-black text-base tracking-[0.35em] text-amber-900 placeholder:text-amber-400 placeholder:tracking-normal placeholder:text-sm',
                          keyMatches ? 'border-emerald-400' : 'border-amber-300'
                        )}
                      />
                      {enteredKey.length === 8 && (
                        <span className={cn(
                          'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl',
                          keyMatches ? 'bg-emerald-600 text-white' : 'bg-rose-100 text-rose-600'
                        )}>
                          {keyMatches ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
                        </span>
                      )}
                    </div>
                  </FormControl>
                  <FormDescription className="text-[11px] text-amber-800 font-medium">
                    Strict institutional verification: the upload is rejected if this doesn&apos;t match the PO key ({expectedKey}).
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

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

            <DialogFooter className="gap-2 pt-2 border-t border-slate-100 sm:items-center">
              <div className="mr-auto flex flex-wrap items-center gap-2">
                <Badge variant="outline" className={cn('text-[9px] font-black uppercase', billDocValue?.dataUrl ? 'border-emerald-300 text-emerald-700' : 'border-slate-300 text-slate-500')}>
                  Invoice {billDocValue?.dataUrl ? 'attached' : 'pending'}
                </Badge>
                <Badge variant="outline" className={cn('text-[9px] font-black uppercase', ocr.status === 'done' ? 'border-emerald-300 text-emerald-700' : 'border-slate-300 text-slate-500')}>
                  OCR {ocr.status === 'done' ? 'reviewed' : ocr.status === 'reading' ? 'running' : ocr.status === 'failed' ? 'failed' : 'optional'}
                </Badge>
                <Badge variant="outline" className={cn('text-[9px] font-black uppercase', keyMatches ? 'border-emerald-300 text-emerald-700' : 'border-slate-300 text-slate-500')}>
                  Key {keyMatches ? 'verified' : 'unverified'}
                </Badge>
              </div>
              <Button type="button" variant="outline" onClick={() => setOpen(false)} className="rounded-xl font-bold">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || !billDocValue?.dataUrl || (ocr.status === 'done' && !ocrConfirmed)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl shadow-md gap-1.5"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                <span>Verify Key &amp; Submit Bill</span>
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
