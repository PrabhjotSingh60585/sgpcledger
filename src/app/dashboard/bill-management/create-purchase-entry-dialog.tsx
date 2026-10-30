
'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { generateFirebaseAIJson } from '@/lib/firebase-ai';
import { useData } from '@/context/data-context';
import type { PurchaseOrder } from '@/lib/types';
import { Upload, Camera, ScanLine, Trash2, ShoppingCart, X, Sparkles, Loader2 } from 'lucide-react';
import Image from 'next/image';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { AddPartyDialog } from '@/components/parties/add-party-dialog';
import { verifyPhysicalBillDocument } from '@/lib/verify-physical-bill-document';

const purchaseItemSchema = z.object({
  poItemId: z.string(),
  name: z.string(),
  quantity: z.coerce.number().min(0, 'Quantity cannot be negative.'),
  rate: z.coerce.number().min(0, 'Rate cannot be negative.'),
});

const purchaseEntryFormSchema = z.object({
  vendorId: z.string().min(1, 'Please select a vendor.'),
  billNumber: z.string().min(1, 'Vendor bill number is required.'),
  purchaseDate: z.string().min(1, 'Purchase date is required.'),
  items: z.array(purchaseItemSchema),
  billDocument: z.object({
    dataUrl: z.string().min(1, 'Bill document is required.'),
    fileType: z.string(),
    fileName: z.string(),
  }).optional(),
  bypassStore: z.boolean().default(false).optional(),
  // GST, TDS & Tax Compliance (Section 6)
  gstin: z.string().optional(),
  taxableValue: z.coerce.number().min(0).default(0),
  cgst: z.coerce.number().min(0).default(0),
  sgst: z.coerce.number().min(0).default(0),
  igst: z.coerce.number().min(0).default(0),
  cess: z.coerce.number().min(0).default(0),
  tdsApplicable: z.boolean().default(false),
  tdsSection: z.string().optional(),
  tdsRate: z.coerce.number().min(0).default(0),
  tdsAmount: z.coerce.number().min(0).default(0),
  totalBillAmount: z.coerce.number().min(0).default(0),
  taxExemptionReason: z.string().optional(),
});

type PurchaseEntryFormValues = z.infer<typeof purchaseEntryFormSchema>;

export function CreatePurchaseEntryDialog({ po }: { po: PurchaseOrder }) {
  const { parties, updatePurchaseOrder, currentUser } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [isExtracting, setIsExtracting] = React.useState(false);
  const [isScanning, setIsScanning] = React.useState(false);
  const [isVerifyingKey, setIsVerifyingKey] = React.useState(false);

  const handleAIAutoFill = async () => {
    if (!billDocument?.dataUrl) return;
    setIsExtracting(true);
    try {
      const parsed = await generateFirebaseAIJson<{
        vendorName?: string;
        billNumber?: string;
        purchaseDate?: string;
        estimatedRates?: number[];
      }>(
        "Analyze this invoice document and extract billing details. Return vendorName (string matching one of the provided vendors if possible), billNumber (string), purchaseDate (YYYY-MM-DD string), and estimatedRates (array of numbers corresponding to line items).",
        { mediaUrl: billDocument.dataUrl },
      );

      if (parsed.billNumber) {
        form.setValue('billNumber', parsed.billNumber);
      }
      if (parsed.purchaseDate) {
        form.setValue('purchaseDate', parsed.purchaseDate);
      }
      
      if (parsed.vendorName) {
        const vendorName = parsed.vendorName.toLowerCase();
        const matchedVendor = vendors.find(v => v.name.toLowerCase().includes(vendorName) || vendorName.includes(v.name.toLowerCase()));
        if (matchedVendor) {
          form.setValue('vendorId', matchedVendor.id);
        }
      }

      if (Array.isArray(parsed.estimatedRates)) {
        const currentItems = form.getValues('items') || [];
        const estimatedRates = parsed.estimatedRates;
        const updatedItems = currentItems.map((item, idx) => ({
          ...item,
          rate: estimatedRates[idx] !== undefined ? estimatedRates[idx] : item.rate
        }));
        form.setValue('items', updatedItems);
      }

      toast({ title: "AI Auto-Fill Successful", description: "Invoice details populated from document." });
    } catch (err) {
      console.error(err);
      toast({ variant: "destructive", title: "Extraction Failed", description: "Could not read invoice content." });
    } finally {
      setIsExtracting(false);
    }
  };

  const vendors = React.useMemo(() => parties.filter(p => p.type === 'Vendor'), [parties]);

  const form = useForm<PurchaseEntryFormValues>({
    resolver: zodResolver(purchaseEntryFormSchema),
    defaultValues: {
      vendorId: '',
      billNumber: '',
      purchaseDate: new Date().toISOString().split('T')[0],
      items: po.items.map(item => ({
        poItemId: item.id,
        name: item.name,
        quantity: item.quantity,
        rate: 0,
      })),
      bypassStore: false,
      gstin: '',
      taxableValue: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      cess: 0,
      tdsApplicable: false,
      tdsSection: '194C',
      tdsRate: 0,
      tdsAmount: 0,
      totalBillAmount: 0,
      taxExemptionReason: '',
    },
  });

  const billDocument = form.watch('billDocument');

  // Auto-fill vendor GSTIN when vendor changes
  const watchedVendorId = form.watch('vendorId');
  React.useEffect(() => {
    if (watchedVendorId) {
      const v = vendors.find(x => x.id === watchedVendorId);
      if (v?.gstin) {
        form.setValue('gstin', v.gstin);
      }
    }
  }, [watchedVendorId, vendors, form]);

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsVerifyingKey(true);
    try {
      if (!currentUser) throw new Error('Please sign in again before uploading a bill.');
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Security-key scanning accepts JPG, PNG or WEBP page images. Convert PDF pages to images and upload them individually.');
      if (file.size > 4 * 1024 * 1024) throw new Error('Each page image must be smaller than 8 MB.');
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the selected file.'));
        reader.onerror = () => reject(new Error('Could not read the selected file.'));
        reader.readAsDataURL(file);
      });
      const token = await currentUser.getIdToken();
      await verifyPhysicalBillDocument(dataUrl, po.physicalVerificationKey, token);
      form.setValue('billDocument', { dataUrl, fileType: file.type, fileName: file.name }, { shouldValidate: true, shouldDirty: true });
      toast({ title: 'Security key matched', description: 'The uploaded bill page matches this Purchase Order and is ready to submit.' });
    } catch (error: any) {
      form.setValue('billDocument', undefined);
      toast({ variant: 'destructive', title: 'Bill upload rejected', description: error?.message || 'The security key could not be verified.' });
    } finally {
      setIsVerifyingKey(false);
      if (event.target) event.target.value = '';
    }
  };

  const handlePrinterScan = async () => {
    const scanDocument = (window as any).sgpcApi?.scanDocument;
    if (typeof scanDocument !== 'function') {
      toast({ variant: 'destructive', title: 'Desktop Scanner Required', description: 'Connect the printer/scanner and use the Windows SGPC Ledger desktop app. Web mode cannot directly access a TWAIN/WIA scanner.' });
      return;
    }
    setIsScanning(true);
    try {
      const result = await scanDocument();
      if (!result?.success || !result.dataUrl) throw new Error(result?.error || 'Scanner did not return a document.');
      const token = await currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in again before scanning a bill.');
      await verifyPhysicalBillDocument(result.dataUrl, po.physicalVerificationKey, token);
      form.setValue('billDocument', {
        dataUrl: result.dataUrl,
        fileType: result.fileType || 'image/jpeg',
        fileName: result.fileName || `scanned-bill-${Date.now()}.jpg`,
      }, { shouldValidate: true, shouldDirty: true });
      toast({ title: 'Security key matched', description: 'Scanned bill accepted for this Purchase Order.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Scan Failed', description: error?.message || 'Could not scan from the connected printer/scanner.' });
    } finally {
      setIsScanning(false);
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
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera.' });
    }
  };

  const handleCapture = async () => {
    if (!videoRef.current) return;
    setIsVerifyingKey(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      const token = await currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in again before scanning a bill.');
      await verifyPhysicalBillDocument(dataUrl, po.physicalVerificationKey, token);
      form.setValue('billDocument', { dataUrl, fileType: 'image/jpeg', fileName: `bill-capture-${Date.now()}.jpg` });
      toast({ title: 'Security key matched', description: 'Camera capture accepted for this Purchase Order.' });
      stopCamera();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Bill capture rejected', description: error?.message || 'The security key could not be verified.' });
    } finally {
      setIsVerifyingKey(false);
    }
  };

  async function onSubmit(data: PurchaseEntryFormValues) {
    try {
        if (!data.billDocument) {
            toast({ variant: 'destructive', title: 'Missing Bill', description: 'Please upload or capture the vendor bill.'});
            return;
        }
        if (!currentUser) throw new Error('Please sign in again before submitting the purchase entry.');
        const token = await currentUser.getIdToken();
        // Final server OCR check prevents a bypass between preview and saving the purchase record.
        await verifyPhysicalBillDocument(data.billDocument.dataUrl, po.physicalVerificationKey, token);

        const newDocument: any = {
            id: `doc_${Date.now()}`,
            stage: 'purchase',
            type: 'Vendor Bill',
            url: data.billDocument.dataUrl,
            fileName: data.billDocument.fileName,
            uploadedBy: po.createdBy,
            uploadedAt: new Date().toISOString(),
            securityKeyVerified: true,
            securityKeyVerifiedAt: new Date().toISOString(),
            securityKeyExtracted: po.physicalVerificationKey,
        }

        const newStatus = data.bypassStore ? 'Pending Bill Review' : 'With Store';

        // Auto compute total items base if taxableValue is 0
        const itemsTotal = (data.items || []).reduce((sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.rate) || 0), 0);
        const effectiveTaxable = Number(data.taxableValue) > 0 ? Number(data.taxableValue) : itemsTotal;
        const totalTax = (Number(data.cgst) || 0) + (Number(data.sgst) || 0) + (Number(data.igst) || 0) + (Number(data.cess) || 0);
        const finalTotal = Number(data.totalBillAmount) > 0 ? Number(data.totalBillAmount) : (effectiveTaxable + totalTax);

        await updatePurchaseOrder(po.id, po.branchId, {
            status: newStatus,
            purchaseDetails: {
                vendorId: data.vendorId,
                billNumber: data.billNumber,
                purchaseDate: new Date(data.purchaseDate).toISOString(),
                items: data.items,
                gstin: data.gstin?.trim() || undefined,
                taxableValue: effectiveTaxable,
                cgst: Number(data.cgst) || 0,
                sgst: Number(data.sgst) || 0,
                igst: Number(data.igst) || 0,
                cess: Number(data.cess) || 0,
                tdsApplicable: !!data.tdsApplicable,
                tdsSection: data.tdsSection || undefined,
                tdsRate: Number(data.tdsRate) || 0,
                tdsAmount: Number(data.tdsAmount) || 0,
                totalBillAmount: finalTotal,
                taxExemptionReason: data.taxExemptionReason?.trim() || undefined,
            },
            documents: [...po.documents, newDocument],
        });

        toast({ title: 'Success', description: `Purchase entry with Tax & TDS details recorded.` });
        setOpen(false);
        form.reset();
    } catch (e: any) {
        toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
        setOpen(isOpen);
        if(!isOpen) stopCamera();
    }}>
      <DialogTrigger asChild>
        <Button><ShoppingCart className="mr-2 h-4 w-4" /> Create Purchase Entry</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl">
        <DialogHeader className="p-4 bg-primary/5 rounded-t-2xl text-slate-900">
          <DialogTitle className="text-2xl font-black">Purchase Registry Entry</DialogTitle>
          <DialogDescription className="font-medium text-slate-600">
            Record actual invoice details for the approved requisition: <b>{po.purpose}</b>.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4 text-slate-900">
            
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-primary">Permanent physical audit key</Label>
                    <Badge variant="outline">8-digit key</Badge>
                </div>
                <p className="font-mono text-2xl font-black tracking-[0.25em]">{po.physicalVerificationKey || 'Not available for this legacy request'}</p>
                <p className="text-xs text-muted-foreground">Before scanning or uploading the final vendor bill, write this exact key clearly on every page of the original bill and each supporting paper. Keep the key unchanged for post-payment Internal Auditor verification.</p>
            </div>

            <div className='space-y-2 border rounded-3xl p-6 bg-muted/20 relative group'>
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Vendor Bill Archive*</Label>
                <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Upload</Button>
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={handleCameraOpen}><Camera className="mr-2 h-4 w-4" /> Camera</Button>
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={handlePrinterScan} disabled={isScanning}>{isScanning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanLine className="mr-2 h-4 w-4" />}{isScanning ? 'Scanning…' : 'Scan Bill'}</Button>
                    {isVerifyingKey && <p className="mt-3 text-xs font-semibold text-amber-700">Scanning page and matching the 8-digit security key…</p>}\n                {billDocument && (
                      <Button 
                        type="button" 
                        variant="default" 
                        size="sm" 
                        className="rounded-xl font-black bg-primary text-white text-[10px] uppercase tracking-wider flex items-center gap-1.5 shadow-md active:scale-95 transition-all"
                        onClick={handleAIAutoFill}
                        disabled={isExtracting}
                      >
                        {isExtracting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 animate-pulse text-white" />}
                        AI Auto-Fill
                      </Button>
                    )}
                </div>
                <Input type="file" ref={fileInputRef} className="hidden" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} />
                {billDocument && (
                    <div className="relative group w-32 h-32 mt-4 rounded-2xl overflow-hidden border-2 border-primary/5 shadow-sm">
                        <Image src={billDocument.dataUrl} alt="Bill preview" fill className="object-cover" />
                        <Button type="button" variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100" onClick={() => form.setValue('billDocument', undefined)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField control={form.control} name="vendorId" render={({ field }) => (
                    <FormItem>
                        <div className="flex items-center justify-between">
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Vendor Entity</FormLabel>
                            <AddPartyDialog 
                                preselectedType="Vendor"
                                trigger={<Button type="button" variant="link" className="h-auto p-0 text-[10px] font-black text-primary uppercase">+ NEW</Button>}
                            />
                        </div>
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold"><SelectValue placeholder="Select vendor" /></SelectTrigger></FormControl>
                            <SelectContent className="rounded-2xl">{vendors.map(v => <SelectItem key={v.id} value={v.id} className="font-bold">{v.name}</SelectItem>)}</SelectContent>
                        </Select><FormMessage />
                    </FormItem>
                )} />
                <FormField control={form.control} name="billNumber" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Invoice No.</FormLabel><FormControl><Input {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="purchaseDate" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Billing Date</FormLabel><FormControl><Input type="date" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold" /></FormControl><FormMessage /></FormItem>)} />
            </div>

            {/* ─── GST, TDS & TAX COMPLIANCE MATRIX (Section 6) ─── */}
            <div className="space-y-4 p-5 rounded-3xl bg-slate-50 border border-slate-200">
                <div className="flex items-center justify-between">
                    <div>
                        <Label className="text-xs font-black uppercase tracking-wider text-slate-800">GST, TDS & Tax Compliance</Label>
                        <p className="text-[10px] text-muted-foreground">Invoice breakdown, GST components, and statutory tax deductions</p>
                    </div>
                    <span className="text-[10px] font-mono font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-md">GST / TDS</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    <FormField
                      control={form.control}
                      name="gstin"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">Vendor GSTIN</FormLabel>
                          <FormControl><Input placeholder="03AAAAA0000A1Z5" {...field} className="h-9 rounded-xl bg-white text-xs font-bold font-mono uppercase" /></FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="taxableValue"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">Taxable Value (₹)</FormLabel>
                          <FormControl><Input type="number" step="any" placeholder="0" {...field} className="h-9 rounded-xl bg-white text-xs font-bold" /></FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="cgst"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">CGST (₹)</FormLabel>
                          <FormControl><Input type="number" step="any" placeholder="0" {...field} className="h-9 rounded-xl bg-white text-xs font-bold" /></FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="sgst"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">SGST (₹)</FormLabel>
                          <FormControl><Input type="number" step="any" placeholder="0" {...field} className="h-9 rounded-xl bg-white text-xs font-bold" /></FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="igst"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">IGST (₹)</FormLabel>
                          <FormControl><Input type="number" step="any" placeholder="0" {...field} className="h-9 rounded-xl bg-white text-xs font-bold" /></FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="cess"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">Cess (₹)</FormLabel>
                          <FormControl><Input type="number" step="any" placeholder="0" {...field} className="h-9 rounded-xl bg-white text-xs font-bold" /></FormControl>
                        </FormItem>
                      )}
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200">
                    <FormField
                      control={form.control}
                      name="tdsSection"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">TDS Section</FormLabel>
                          <Select value={field.value || '194C'} onValueChange={field.onChange}>
                            <FormControl><SelectTrigger className="h-9 rounded-xl bg-white text-xs font-bold"><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="none">None / Exempt</SelectItem>
                              <SelectItem value="194C">194C (Contractor 1%/2%)</SelectItem>
                              <SelectItem value="194J">194J (Professional 2%/10%)</SelectItem>
                              <SelectItem value="194I">194I (Rent Land/Building 10%)</SelectItem>
                              <SelectItem value="194Q">194Q (Purchase of Goods 0.1%)</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="tdsRate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">TDS Rate (%)</FormLabel>
                          <FormControl><Input type="number" step="any" placeholder="e.g. 2" {...field} className="h-9 rounded-xl bg-white text-xs font-bold" /></FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="tdsAmount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">TDS Deducted (₹)</FormLabel>
                          <FormControl><Input type="number" step="any" placeholder="0" {...field} className="h-9 rounded-xl bg-white text-xs font-bold text-rose-600" /></FormControl>
                        </FormItem>
                      )}
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                    <FormField
                      control={form.control}
                      name="totalBillAmount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-700">Gross Invoice Total (₹)</FormLabel>
                          <FormControl><Input type="number" step="any" placeholder="Final invoice value" {...field} className="h-9 rounded-xl bg-white text-xs font-black text-emerald-700" /></FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="taxExemptionReason"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">Exemption Note / Reason</FormLabel>
                          <FormControl><Input placeholder="e.g. Registered Under 12AA / Nil GST Goods" {...field} className="h-9 rounded-xl bg-white text-xs" /></FormControl>
                        </FormItem>
                      )}
                    />
                </div>
            </div>

            <FormField
              control={form.control}
              name="bypassStore"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-[1.5rem] border-2 border-dashed p-6 bg-primary/5 border-primary/10">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      className="h-5 w-5 rounded-md"
                    />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel className="text-sm font-black text-slate-900 cursor-pointer">
                      Institutional Service Bypass (Direct to Review)
                    </FormLabel>
                    <FormDescription className="text-xs font-medium text-slate-600">
                      Check this if the procurement involves repairs, services, or items that do not require physical storekeeper confirmation (GRN).
                    </FormDescription>
                  </div>
                </FormItem>
              )}
            />

            {showCamera && (
                <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl text-slate-900">
                        <div className="flex justify-between items-center">
                            <h3 className="text-xl font-black">Lens Capture</h3>
                            <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full"><X className="h-5 w-5" /></Button>
                        </div>
                        <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
                        <div className="flex gap-3 pt-2">
                            <Button className="flex-1 h-12 rounded-2xl font-bold bg-primary text-white" onClick={handleCapture}>Take Photo</Button>
                            <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
                        </div>
                    </div>
                </div>
            )}

            <DialogFooter className="gap-3 pt-4 border-t">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
              <Button type="submit" className="rounded-2xl font-black px-12 h-12 shadow-xl bg-primary text-white active:scale-95 transition-all">Submit Entry</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
