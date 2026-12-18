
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
import { useData } from '@/context/data-context';
import type { PurchaseOrder } from '@/lib/types';
import QRCode from 'qrcode';
import { Upload, Camera, Trash2, ShoppingCart, X, Printer, QrCode } from 'lucide-react';
import Image from 'next/image';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { AddPartyDialog } from '@/components/parties/add-party-dialog';
import { verifyPhysicalBillDocument } from '@/lib/verify-physical-bill-document';
import type { BillQrPrefill } from '@/lib/bill-qr';
import { scanBillImage } from '@/lib/ai/document-scan';
import { inrMinimumPaiseFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


const purchaseItemSchema = z.object({
  poItemId: z.string(),
  name: z.string(),
  quantity: z.coerce.number().min(0, 'Quantity cannot be negative.'),
  rate: z.coerce.number().min(0, 'Rate cannot be negative.'),
});

const purchaseEntryFormSchema = z.object({
  vendorId: z.string().optional(),
  billNumber: z.string().min(1, 'Vendor bill number is required.'),
  purchaseDate: z.string().min(1, 'Purchase date is required.'),
  items: z.array(purchaseItemSchema),
  billDocument: z.object({
    dataUrl: z.string().min(1, 'Bill document is required.'),
    fileType: z.string(),
    fileName: z.string(),
  }).optional(),
  bypassStore: z.boolean().default(false).optional(),
  // Budget head for accounting allocation
  budgetHeadId: z.string().optional(),
  // Auto-create vendor when a listed vendor is not selected
  autoCreateVendor: z.boolean().default(false),
  newVendorName: z.string().optional(),
  newVendorGstin: z.string().optional(),
  // GST, TDS & Tax Compliance (Section 6)
  gstin: z.string().optional(),
  gstRate: z.coerce.number().min(0).default(0),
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
  const { parties, updatePurchaseOrder, currentUser, addParty } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [isVerifyingKey, setIsVerifyingKey] = React.useState(false);
  const [billDocumentVerified, setBillDocumentVerified] = React.useState(false);

  const handlePrintBillQr = async () => {
    if (!po.physicalVerificationKey || !/^\d{8}$/.test(po.physicalVerificationKey)) {
      toast({ variant: 'destructive', title: 'Security key unavailable', description: 'This purchase order has no valid 8-digit security key. Contact the Internal Auditor.' });
      return;
    }

    const values = form.getValues();
    const vendor = vendors.find((item) => item.id === values.vendorId);
    if (!values.billNumber.trim() || !vendor) {
      toast({ variant: 'destructive', title: 'Bill details required', description: 'Select a vendor and enter the invoice number before printing its QR label.' });
      return;
    }
    const billDate = new Date(`${values.purchaseDate}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.purchaseDate) || !Number.isFinite(billDate.getTime()) || billDate.toISOString().slice(0, 10) !== values.purchaseDate) {
      toast({ variant: 'destructive', title: 'Bill date required', description: 'Enter a valid invoice date before printing its QR label.' });
      return;
    }

    const items = (values.items || []).map((item) => ({
      poItemId: item.poItemId,
      name: item.name,
      quantity: Number(item.quantity) || 0,
      rate: Number(item.rate) || 0,
      amount: (Number(item.quantity) || 0) * (Number(item.rate) || 0),
    }));
    const taxableValue = Number(values.taxableValue) || items.reduce((sum, item) => sum + item.amount, 0);
    const cgst = Number(values.cgst) || 0;
    const sgst = Number(values.sgst) || 0;
    const igst = Number(values.igst) || 0;
    const cess = Number(values.cess) || 0;
    const totalTax = cgst + sgst + igst + cess;
    const grossTotal = Number(values.totalBillAmount) || taxableValue + totalTax;
    const tdsAmount = Number(values.tdsAmount) || 0;
    const popup = window.open('', '_blank', 'width=420,height=520');

    if (!popup) {
      toast({ variant: 'destructive', title: 'Print window blocked', description: 'Allow pop-ups for this site and try printing the QR label again.' });
      return;
    }

    try {
      const payload = JSON.stringify({
        schema: 'SGPC-BILL-V1',
          p: po.id,
          k: po.physicalVerificationKey,
          v: [vendor.id, vendor.name, values.gstin || vendor.gstin || ''],
          b: [values.billNumber.trim(), values.purchaseDate],
          i: items.map((item) => [item.poItemId, item.name, item.quantity, item.rate]),
          x: [taxableValue, cgst, sgst, igst, cess, totalTax],
          d: [Boolean(values.tdsApplicable), values.tdsSection || '', Number(values.tdsRate) || 0, tdsAmount],
          t: [grossTotal, Math.max(0, grossTotal - tdsAmount)],
          e: values.taxExemptionReason || '',
      });
      const qrDataUrl = await QRCode.toDataURL(payload, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 360,
        color: { dark: '#000000', light: '#ffffff' },
      });
      popup.document.write(`<!doctype html><html><head><title></title><style>
        @page{size:auto;margin:0}*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}
        img{position:fixed;top:4mm;right:4mm;width:clamp(20mm,11vw,34mm);height:clamp(20mm,11vw,34mm);image-rendering:pixelated}
        @media screen{html,body{width:210mm;height:297mm;background:#f1f5f9}img{outline:1px dashed #64748b}}
      </style></head><body><img src="${qrDataUrl}" alt="Bill details QR code"><script>window.onload=()=>window.print()</script></body></html>`);
      popup.document.close();
      toast({ title: 'QR-only print ready', description: 'In printer settings, select the same paper size as the original bill, load the original bill, and print at 100% scale. Only the QR will be printed at the top-right.' });
    } catch (error) {
      popup.close();
      console.error('[Bill QR] Label generation failed:', error);
      toast({ variant: 'destructive', title: 'QR generation failed', description: 'Could not create the bill QR label. Please retry.' });
    }
  };

  const vendors = React.useMemo(() => parties.filter(p => p.type === 'Vendor'), [parties]);
  const budgetHeads = React.useMemo(() => parties.filter(p => p.type === 'Budget Head'), [parties]);

  // Auto-create vendor state
  const [newVendorId, setNewVendorId] = React.useState<string | null>(null);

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
      budgetHeadId: po.budgetHeadId || '',
      autoCreateVendor: false,
      newVendorName: '',
      newVendorGstin: '',
      gstin: '',
      gstRate: 0,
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
  const formItemsForSummary = form.watch('items') || [];
  const itemTotalForSummary = formItemsForSummary.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.rate || 0), 0);
  const taxableValueForSummary = Number(form.watch('taxableValue')) || itemTotalForSummary;
  const taxTotalForSummary = (Number(form.watch('cgst')) || 0) +
    (Number(form.watch('sgst')) || 0) +
    (Number(form.watch('igst')) || 0) +
    (Number(form.watch('cess')) || 0);
  const grossTotalForSummary = Number(form.watch('totalBillAmount')) || taxableValueForSummary + taxTotalForSummary;
  const tdsForSummary = Number(form.watch('tdsAmount')) || 0;

  const applyBillQrPrefill = (billData?: BillQrPrefill) => {
    if (!billData) return false;
    const matchedVendor = vendors.find((vendor) => vendor.id === billData.vendor.id) ||
      vendors.find((vendor) => vendor.name.toLowerCase() === billData.vendor.name.toLowerCase());
    if (matchedVendor) form.setValue('vendorId', matchedVendor.id, { shouldDirty: true });
    form.setValue('billNumber', billData.bill.number, { shouldDirty: true });
    form.setValue('purchaseDate', billData.bill.date, { shouldDirty: true });
    if (billData.vendor.gstin) form.setValue('gstin', billData.vendor.gstin, { shouldDirty: true });
    form.setValue('taxableValue', billData.taxes.taxableValue, { shouldDirty: true });
    form.setValue('cgst', billData.taxes.cgst, { shouldDirty: true });
    form.setValue('sgst', billData.taxes.sgst, { shouldDirty: true });
    form.setValue('igst', billData.taxes.igst, { shouldDirty: true });
    form.setValue('cess', billData.taxes.cess, { shouldDirty: true });
    form.setValue('tdsApplicable', billData.tds.applicable, { shouldDirty: true });
    form.setValue('tdsSection', billData.tds.section, { shouldDirty: true });
    form.setValue('tdsRate', billData.tds.rate, { shouldDirty: true });
    form.setValue('tdsAmount', billData.tds.amount, { shouldDirty: true });
    form.setValue('totalBillAmount', billData.total.gross, { shouldDirty: true });
    form.setValue('taxExemptionReason', billData.taxExemptionReason, { shouldDirty: true });
    form.setValue('items', form.getValues('items').map((item) => {
      const savedItem = billData.items.find((candidate) => candidate.poItemId === item.poItemId);
      return savedItem
        ? { ...item, name: savedItem.name, quantity: savedItem.quantity, rate: savedItem.rate }
        : item;
    }), { shouldDirty: true });
    return true;
  };

  // AI fallback: when the bill carries no PO QR, read the invoice itself and
  // pre-fill the header fields. Tax splits stay manual for human confirmation.
  const applyAiBillPrefill = async (dataUrl: string, fileType: string) => {
    if (!fileType.startsWith('image/')) return;
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const { bill, providerUsed } = await scanBillImage(blob, { branchCode: (po as any).branchId || 'HQ' });
      const normalise = (value: string) =>
        value.toLowerCase().replace(/[^a-z0-9\u0a00-\u0a7f]+/g, ' ').trim();
      const matchedVendor = bill.vendorName
        ? vendors.find(vendor => normalise(vendor.name) === normalise(bill.vendorName))
          || vendors.find(vendor => normalise(vendor.name).includes(normalise(bill.vendorName).slice(0, 6)))
        : undefined;
      const taxableValue = bill.taxAmount > 0
        ? Math.max(0, Math.round((bill.totalAmount - bill.taxAmount) * 100) / 100)
        : bill.totalAmount;

      if (matchedVendor) form.setValue('vendorId', matchedVendor.id, { shouldDirty: true });
      if (bill.invoiceNumber) form.setValue('billNumber', bill.invoiceNumber, { shouldDirty: true });
      if (bill.invoiceDate) form.setValue('purchaseDate', bill.invoiceDate, { shouldDirty: true });
      if (bill.gstin) form.setValue('gstin', bill.gstin, { shouldDirty: true });
      if (taxableValue > 0) form.setValue('taxableValue', taxableValue, { shouldDirty: true });
      if (bill.totalAmount > 0) form.setValue('totalBillAmount', bill.totalAmount, { shouldDirty: true });

      toast({
        title: '🤖 AI bill pre-fill',
        description: `${providerUsed} · ${bill.confidence}% confidence. Tax split stays manual — confirm CGST/SGST/IGST against the invoice.`,
      });
    } catch {
      // Security-key verification already reported its outcome; AI pre-fill is best-effort.
    }
  };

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

  // Auto-compute GST components when taxable value or GST rate changes
  const watchedTaxable = form.watch('taxableValue');
  const watchedGstRate = form.watch('gstRate');
  const watchedTdsRate = form.watch('tdsRate');
  const watchedTdsApplicable = form.watch('tdsApplicable');
  React.useEffect(() => {
    const taxable = Number(watchedTaxable) || 0;
    const gstRate = Number(watchedGstRate) || 0;
    const gstTotal = taxable * (gstRate / 100);
    // Default intra-state split: CGST + SGST each half, IGST = full for inter-state
    form.setValue('cgst', Math.round(gstTotal / 2 * 100) / 100, { shouldValidate: false, shouldDirty: true });
    form.setValue('sgst', Math.round(gstTotal / 2 * 100) / 100, { shouldValidate: false, shouldDirty: true });
    form.setValue('igst', 0, { shouldValidate: false, shouldDirty: true });
    form.setValue('cess', 0, { shouldValidate: false, shouldDirty: true });
    // Auto-compute TDS when applicable
    if (watchedTdsApplicable) {
      const tdsRate = Number(watchedTdsRate) || 0;
      form.setValue('tdsAmount', Math.round(taxable * (tdsRate / 100) * 100) / 100, { shouldValidate: false, shouldDirty: true });
    }
    // Auto-compute gross total = taxable + total GST - TDS
    const totalTax = (Number(form.getValues('cgst')) || 0) +
      (Number(form.getValues('sgst')) || 0) +
      (Number(form.getValues('igst')) || 0) +
      (Number(form.getValues('cess')) || 0);
    const tdsAmt = Number(form.getValues('tdsAmount')) || 0;
    form.setValue('totalBillAmount', Math.round((taxable + totalTax - tdsAmt) * 100) / 100, { shouldValidate: false, shouldDirty: true });
  }, [watchedTaxable, watchedGstRate, watchedTdsRate, watchedTdsApplicable, form]);

  // Recompute gross total when any tax component or TDS amount is manually overridden
  const watchedCgst = form.watch('cgst');
  const watchedSgst = form.watch('sgst');
  const watchedIgst = form.watch('igst');
  const watchedCess = form.watch('cess');
  const watchedTdsAmt = form.watch('tdsAmount');
  React.useEffect(() => {
    const taxable = Number(form.getValues('taxableValue')) || 0;
    const totalTax = (Number(watchedCgst) || 0) +
      (Number(watchedSgst) || 0) +
      (Number(watchedIgst) || 0) +
      (Number(watchedCess) || 0);
    const tdsAmt = Number(watchedTdsAmt) || 0;
    form.setValue('totalBillAmount', Math.round((taxable + totalTax - tdsAmt) * 100) / 100, { shouldValidate: false, shouldDirty: true });
  }, [watchedCgst, watchedSgst, watchedIgst, watchedCess, watchedTdsAmt, form]);

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const loadAndVerifyBillDocument = async (dataUrl: string, fileType: string, fileName: string) => {
    form.setValue('billDocument', { dataUrl, fileType, fileName }, { shouldValidate: true, shouldDirty: true });
    setBillDocumentVerified(false);
    try {
      const token = await currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in again before verifying this bill.');
      const verification = await verifyPhysicalBillDocument(dataUrl, po.id, token);
      const qrPrefilled = applyBillQrPrefill(verification.billData);
      if (!qrPrefilled) void applyAiBillPrefill(dataUrl, fileType);
      setBillDocumentVerified(true);
      toast({
        title: qrPrefilled ? 'Bill QR verified and details filled' : 'Security key matched',
        description: qrPrefilled
          ? 'Invoice, item, tax, TDS and total fields were populated from the bill QR. Compare them with the original before saving.'
          : 'The bill page matches this Purchase Order and is ready to submit.',
      });
    } catch (error: unknown) {
      toast({
        variant: 'destructive',
        title: 'Bill loaded; security key not verified',
        description: `${(error instanceof Error ? error.message : String(error)) || 'The QR/security key could not be verified.'} You may use attach this PO’s QR to the original bill and upload or scan it again before submitting.`,
      });
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsVerifyingKey(true);
    try {
      if (!currentUser) throw new Error('Please sign in again before uploading a bill.');
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Security-key scanning accepts JPG, PNG or WEBP page images. Convert PDF pages to images and upload them individually.');
      if (file.size > 4 * 1024 * 1024) throw new Error('Each page image must be smaller than 4 MB.');
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the selected file.'));
        reader.onerror = () => reject(new Error('Could not read the selected file.'));
        reader.readAsDataURL(file);
      });
      await loadAndVerifyBillDocument(dataUrl, file.type, file.name);
    } catch (error: unknown) {
      form.setValue('billDocument', undefined);
      setBillDocumentVerified(false);
      toast({ variant: 'destructive', title: 'Bill upload rejected', description: (error instanceof Error ? error.message : String(error)) || 'The security key could not be verified.' });
    } finally {
      setIsVerifyingKey(false);
      if (event.target) event.target.value = '';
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
      await loadAndVerifyBillDocument(dataUrl, 'image/jpeg', `bill-capture-${Date.now()}.jpg`);
      stopCamera();
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Bill capture rejected', description: (error instanceof Error ? error.message : String(error)) || 'The security key could not be verified.' });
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
        if (!billDocumentVerified) {
          toast({ variant: 'destructive', title: 'Bill security key required', description: 'Attach the printed PO QR or write its 8-digit key on the original bill, then upload or scan the bill again.' });
          return;
        }
        if (!currentUser) throw new Error('Please sign in again before submitting the purchase entry.');
        const token = await currentUser.getIdToken();
        // Final server OCR check prevents a bypass between preview and saving the purchase record.
        await verifyPhysicalBillDocument(data.billDocument.dataUrl, po.id, token);

        // --- Auto-create vendor if not listed ---
        let resolvedVendorId = data.vendorId || undefined;
        if (data.autoCreateVendor && data.newVendorName?.trim()) {
          const created = await addParty({
            name: data.newVendorName.trim(),
            type: 'Vendor',
            email: '',
            phoneNumber: '',
            address: '',
            preapprovedAmount: 0,
            utilizedAmount: 0,
            nature: 'Expense',
          }, currentUser.uid);
          if (created) {
            setNewVendorId(created);
            resolvedVendorId = created;
            toast({ title: 'Vendor auto-created', description: `${data.newVendorName.trim()} added to vendor directory.` });
          }
        }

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
                vendorId: resolvedVendorId || '',
                vendorName: data.newVendorName?.trim() || '',
                billNumber: data.billNumber,
                purchaseDate: new Date(data.purchaseDate).toISOString(),
                items: data.items,
                budgetHeadId: data.budgetHeadId || undefined,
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
        setBillDocumentVerified(false);
        form.reset();
    } catch (e: unknown) {
        toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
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
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">8-digit key</Badge>
                      <Button type="button" size="sm" variant="outline" className="h-8 rounded-lg bg-white" onClick={handlePrintBillQr} title="Print only the bill QR at the top-right of the paper size selected in your printer settings">
                        <QrCode className="mr-1.5 h-3.5 w-3.5" /><Printer className="mr-1.5 h-3.5 w-3.5" /> Print QR on bill
                      </Button>
                    </div>
                </div>
                <p className="font-mono text-2xl font-black tracking-[0.25em]">{po.physicalVerificationKey || 'Not available for this legacy request'}</p>
                <p className="text-xs text-muted-foreground">Complete or manual entry the invoice details and verify them against the original. Print outputs only a responsive QR at the top-right; choose the original bill’s paper size and feed that bill into the printer. Scanning the QR verifies the PO key and can refill these fields.</p>
            </div>

            <div className='space-y-2 border rounded-3xl p-6 bg-muted/20 relative group'>
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Vendor Bill Archive*</Label>
                <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Upload</Button>
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={handleCameraOpen}><Camera className="mr-2 h-4 w-4" /> Camera</Button>
                    {isVerifyingKey && <p className="mt-3 text-xs font-semibold text-amber-700">Scanning page and matching the 8-digit security key…</p>}\n                
                </div>
                <Input type="file" ref={fileInputRef} className="hidden" accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} />
                {billDocument && (
                    <div className="relative group w-32 h-32 mt-4 rounded-2xl overflow-hidden border-2 border-primary/5 shadow-sm">
                        <Image src={billDocument.dataUrl} alt="Bill preview" fill className="object-cover" />
                        <Button type="button" variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100" onClick={() => { form.setValue('billDocument', undefined); setBillDocumentVerified(false); }}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                )}
                {billDocument && (
                  <p className={`mt-2 text-xs font-semibold ${billDocumentVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
                    {billDocumentVerified
                      ? 'PO security key verified.'
                      : 'Not verified yet. Print the PO QR on the original bill and upload or scan it to verify the security key before submitting.'}
                  </p>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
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
                <FormField control={form.control} name="budgetHeadId" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Budget Head</FormLabel>
                        <FormControl>
                            <Select onValueChange={field.onChange} value={field.value || ''}>
                                <SelectTrigger><SelectValue placeholder="Select budget head" /></SelectTrigger>
                                <SelectContent className="rounded-2xl">
                                    <SelectItem value="" className="font-bold text-slate-400">None / Unallocated</SelectItem>
                                    {budgetHeads.map(bh => (
                                        <SelectItem key={bh.id} value={bh.id} className="font-bold">{bh.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )} />
                <FormField control={form.control} name="autoCreateVendor" render={({ field }) => (
                    <FormItem className="flex items-center space-x-2">
                        <FormControl>
                            <Checkbox checked={field.value} onCheckedChange={field.onChange} className="h-5 w-5 rounded-md" />
                        </FormControl>
                        <div className="space-y-1 leading-none">
                            <FormLabel className="text-xs font-black uppercase text-muted-foreground">Auto-create vendor</FormLabel>
                            <FormDescription className="text-[10px] text-slate-500">Create vendor if not listed</FormDescription>
                        </div>
                    </FormItem>
                )} />
                <FormField control={form.control} name="billNumber" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Invoice No.</FormLabel><FormControl><Input {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="purchaseDate" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Billing Date</FormLabel><FormControl><Input type="date" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold" /></FormControl><FormMessage /></FormItem>)} />
            </div>

            {form.getValues('autoCreateVendor') && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <FormField control={form.control} name="newVendorName" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">New Vendor Name *</FormLabel>
                            <FormControl><Input {...field} className="h-11 rounded-2xl bg-white text-xs font-bold shadow-inner" placeholder="Enter vendor name..." /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="newVendorGstin" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">New Vendor GSTIN</FormLabel>
                            <FormControl><Input {...field} className="h-11 rounded-2xl bg-white text-xs font-bold font-mono uppercase shadow-inner" placeholder="03AAAAA0000A1Z5" /></FormControl>
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="gstin" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Vendor GSTIN</FormLabel>
                            <FormControl><Input {...field} className="h-11 rounded-2xl bg-white text-xs font-bold font-mono uppercase" placeholder="Auto-filled from vendor" /></FormControl>
                        </FormItem>
                    )} />
                </div>
            )}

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
                      name="gstRate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[10px] font-black uppercase text-slate-500">GST Rate (%)</FormLabel>
                          <FormControl><Input type="number" step="any" placeholder="e.g. 18" {...field} className="h-9 rounded-xl bg-white text-xs font-bold font-mono" /></FormControl>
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
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-xl bg-slate-100 p-3 text-xs">
                  <p>Taxable value <strong className="block font-mono">{currencyFormatter.format(taxableValueForSummary)}</strong></p>
                  <p>Total tax <strong className="block font-mono">{currencyFormatter.format(taxTotalForSummary)}</strong></p>
                  <p>Gross total <strong className="block font-mono">{currencyFormatter.format(grossTotalForSummary)}</strong></p>
                  <p>Net payable <strong className="block font-mono">{currencyFormatter.format(Math.max(0, grossTotalForSummary - tdsForSummary))}</strong></p>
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
              <Button type="submit" disabled={!billDocumentVerified || isVerifyingKey} className="rounded-2xl font-black px-12 h-12 shadow-xl bg-primary text-white active:scale-95 transition-all">Submit Entry</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
