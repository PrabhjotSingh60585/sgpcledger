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
import { PackageCheck, Upload, Camera, KeyRound, CheckCircle2, X, FileText, Boxes, Loader2 } from 'lucide-react';
import type { PurchaseOrder } from '@/lib/types';
import { validateSecurityKeyMatch, formatSecurityKey } from '@/lib/purchase-security-key';
import Image from 'next/image';
import { generateFirebaseAIJson } from '@/lib/firebase-ai';
import { Checkbox } from '@/components/ui/checkbox';
import { uploadPurchaseDocument } from '@/lib/purchase-document-storage';

const storeItemSchema = z.object({
  poItemId: z.string(),
  name: z.string(),
  orderedQuantity: z.coerce.number(),
  receivedQuantity: z.coerce.number().min(0, 'Received quantity cannot be negative.'),
  notes: z.string().optional(),
});

const storeReceiptSchema = z.object({
  receivedAt: z.string().min(1, 'Received date is required.'),
  grnNumber: z.string().min(1, 'GRN or Receipt Number is required.'),
  stockRegisterFolio: z.string().min(1, 'Stock Register Page/Folio Number is required.'),
  storeLocation: z.string().optional(),
  conditionNotes: z.string().optional(),
  enteredSecurityKey: z.string().min(8, '8-digit security key written on the store receipt is mandatory.'),
  items: z.array(storeItemSchema),
  proofFront: z.object({
    dataUrl: z.string().min(1, 'Store receipt scan is required.'),
    fileType: z.string(),
    fileName: z.string(),
  }),
  proofBack: z.object({
    dataUrl: z.string().min(1, 'Back of the store receipt scan is required.'),
    fileType: z.string(),
    fileName: z.string(),
  }),
});

type FormValues = z.infer<typeof storeReceiptSchema>;
type StoreReceiptOcr = {
  grnNumber?: string;
  stockRegisterFolio?: string;
  receivedDate?: string;
  storeLocation?: string;
  conditionNotes?: string;
  items?: Array<{ poItemIndex?: number; name?: string; receivedQuantity?: number | null }>;
};
type ReceiptSide = 'front' | 'back';

export function StoreReceiptDialog({
  po,
  trigger,
}: {
  po: PurchaseOrder;
  trigger?: React.ReactNode;
}) {
  const { updatePurchaseOrder, currentUser, currentUserProfile, addPurchaseStoreLedgerEntries, storeItems } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const frontFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const backFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [cameraSide, setCameraSide] = React.useState<ReceiptSide>('front');
  const [receiptOcr, setReceiptOcr] = React.useState<{ front: StoreReceiptOcr | null; back: StoreReceiptOcr | null }>({ front: null, back: null });
  const [isReadingReceipt, setIsReadingReceipt] = React.useState<{ front: boolean; back: boolean }>({ front: false, back: false });
  const [receiptOcrConfirmed, setReceiptOcrConfirmed] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(storeReceiptSchema),
    defaultValues: {
      receivedAt: po.storeDetails?.receivedAt ? po.storeDetails.receivedAt.split('T')[0] : new Date().toISOString().split('T')[0],
      grnNumber: po.storeDetails?.grnNumber || `GRN-${Date.now().toString().slice(-6)}`,
      stockRegisterFolio: po.storeDetails?.stockRegisterFolio || '',
      storeLocation: po.storeDetails?.storeLocation || 'Main Store Depository',
      conditionNotes: po.storeDetails?.conditionNotes || 'All articles received in satisfactory, brand new condition.',
      enteredSecurityKey: '',
      proofFront: { dataUrl: '', fileName: '', fileType: '' },
      proofBack: { dataUrl: '', fileName: '', fileType: '' },
      items: (po.items || []).map(item => ({
        poItemId: item.id,
        name: item.name,
        orderedQuantity: item.quantity,
        receivedQuantity: item.quantity,
        notes: 'Verified against PO specs',
      })),
    },
  });

  const { fields } = useFieldArray({
    control: form.control,
    name: 'items',
  });

  React.useEffect(() => {
    const subscription = form.watch((_, change) => {
      if (['grnNumber', 'stockRegisterFolio', 'receivedAt', 'storeLocation', 'conditionNotes'].includes(change.name || '') || change.name?.startsWith('items')) {
        setReceiptOcrConfirmed(false);
      }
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

  const readReceiptSide = async (side: ReceiptSide, dataUrl: string, fileName: string, fileType: string) => {
    const field = side === 'front' ? 'proofFront' : 'proofBack';
    form.setValue(field, { dataUrl, fileName, fileType: fileType || 'image/jpeg' }, { shouldDirty: true, shouldValidate: true });
    setReceiptOcr(prev => ({ ...prev, [side]: null }));
    setReceiptOcrConfirmed(false);
    setIsReadingReceipt(prev => ({ ...prev, [side]: true }));
    try {
      const poItems = po.items.map((item, index) => `${index + 1}. ${item.name}, ordered quantity ${item.quantity}`).join('\n');
      const parsed = await generateFirebaseAIJson<StoreReceiptOcr>(
        `Read this ${side} side of an institutional goods receipt / GRN. It may be handwritten or printed in Punjabi (Gurmukhi), Hindi, or English. Extract only visible values; do not infer missing data. Approved order items:\n${poItems}\nReturn JSON: grnNumber, stockRegisterFolio, receivedDate (YYYY-MM-DD), storeLocation, conditionNotes, items [{poItemIndex (1-based), name, receivedQuantity}]. Use null for unreadable quantities and [] if there are no item rows on this side.`,
        { mediaUrl: dataUrl },
      );
      if (!parsed || typeof parsed !== 'object') throw new Error('No receipt data could be read from this side.');
      setReceiptOcr(prev => ({ ...prev, [side]: parsed }));
      toast({ title: `${side === 'front' ? 'Front' : 'Back'} Receipt OCR Complete`, description: 'Review the extracted GRN and quantities against the physical receipt.' });
    } catch (error) {
      setReceiptOcr(prev => ({ ...prev, [side]: null }));
      toast({
        variant: 'destructive',
        title: `${side === 'front' ? 'Front' : 'Back'} Receipt OCR Failed`,
        description: error instanceof Error ? error.message : 'Could not read the receipt side. Try a clearer image.',
      });
    } finally {
      setIsReadingReceipt(prev => ({ ...prev, [side]: false }));
    }
  };

  const handleFileChange = (side: ReceiptSide, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      if (file.size > 8 * 1024 * 1024 || !['image/jpeg', 'image/png'].includes(file.type)) {
        toast({ variant: 'destructive', title: 'Unsupported Receipt Image', description: 'Upload a JPEG or PNG receipt image no larger than 8 MB.' });
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        void readReceiptSide(side, dataUrl, file.name, file.type || 'image/jpeg');
      };
      reader.onerror = () => toast({ variant: 'destructive', title: 'Upload Failed', description: `Could not read the ${side} receipt image.` });
      reader.readAsDataURL(file);
    }
  };

  const handleCameraOpen = async (side: ReceiptSide) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setCameraSide(side);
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

      void readReceiptSide(cameraSide, dataUrl, `store-receipt-${cameraSide}-${Date.now()}.jpg`, 'image/jpeg');
      stopCamera();
    }
  };

  const applyReceiptOcr = () => {
    const results = [receiptOcr.front, receiptOcr.back].filter((result): result is StoreReceiptOcr => Boolean(result));
    const firstValue = (key: 'grnNumber' | 'stockRegisterFolio' | 'receivedDate' | 'storeLocation' | 'conditionNotes') =>
      results.map(result => result[key]).find(value => typeof value === 'string' && value.trim());
    const grnNumber = firstValue('grnNumber');
    const folio = firstValue('stockRegisterFolio');
    const receivedDate = firstValue('receivedDate');
    const storeLocation = firstValue('storeLocation');
    const conditionNotes = firstValue('conditionNotes');
    if (grnNumber) form.setValue('grnNumber', grnNumber, { shouldDirty: true });
    if (folio) form.setValue('stockRegisterFolio', folio, { shouldDirty: true });
    if (receivedDate && /^\d{4}-\d{2}-\d{2}$/.test(receivedDate)) form.setValue('receivedAt', receivedDate, { shouldDirty: true });
    if (storeLocation) form.setValue('storeLocation', storeLocation, { shouldDirty: true });
    if (conditionNotes) form.setValue('conditionNotes', conditionNotes, { shouldDirty: true });
    const parsedItems = results.flatMap(result => result.items || []);
    if (parsedItems.length) {
      form.setValue('items', form.getValues('items').map((item, index) => {
        const extracted = parsedItems.find(row => row.poItemIndex === index + 1) ||
          parsedItems.find(row => row.name?.trim().toLocaleLowerCase() === item.name.trim().toLocaleLowerCase());
        return extracted && typeof extracted.receivedQuantity === 'number' && Number.isFinite(extracted.receivedQuantity)
          ? { ...item, receivedQuantity: extracted.receivedQuantity }
          : item;
      }), { shouldDirty: true, shouldValidate: true });
    }
    setReceiptOcrConfirmed(false);
    toast({ title: 'Receipt OCR Suggestions Applied', description: 'Review the GRN, folio, date, and received quantities against both sides of the physical receipt.' });
  };

  async function onSubmit(data: FormValues) {
    if (!receiptOcr.front || !receiptOcr.back || !receiptOcrConfirmed) {
      toast({
        variant: 'destructive',
        title: 'Receipt Review Required',
        description: 'Upload and OCR both receipt sides, then confirm that the extracted details were checked against the originals.',
      });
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
      const uploadedAt = new Date().toISOString();
      const uploaderId = currentUser?.uid || currentUserProfile?.uid;
      if (!uploaderId) throw new Error('Sign in again before recording the store receipt.');
      const [frontUrl, backUrl] = await Promise.all([
        uploadPurchaseDocument(data.proofFront.dataUrl, data.proofFront.fileType, po.branchId, uploaderId),
        uploadPurchaseDocument(data.proofBack.dataUrl, data.proofBack.fileType, po.branchId, uploaderId),
      ]);
      const makeStoreDocument = (side: ReceiptSide, proof: FormValues['proofFront']) => ({
        id: `doc_store_${side}_${po.id}`,
        stage: 'store',
        type: `Store Receipt - ${side === 'front' ? 'Front' : 'Back'}`,
        url: side === 'front' ? frontUrl : backUrl,
        fileType: proof.fileType,
        fileName: proof.fileName,
        uploadedBy: currentUser?.uid || '',
        uploadedByName: currentUserProfile?.name || currentUser?.email || 'Store Keeper',
        uploadedAt,
        securityKeyVerified: true,
        securityKeyVerifiedAt: uploadedAt,
        securityKeyExtracted: keyValidation.cleanedKey,
      });
      const storeDocuments = [
        makeStoreDocument('front', data.proofFront),
        makeStoreDocument('back', data.proofBack),
      ];
      const existingDocs = (po.documents || []).filter(d =>
        d.type !== 'Store Receipt' && d.type !== 'Store Receipt - Front' && d.type !== 'Store Receipt - Back'
      );
      const receivedItems = data.items.filter(item => Number(item.receivedQuantity) > 0);
      if (!receivedItems.length) throw new Error('Enter a received quantity greater than zero for at least one item.');
      const ledgerEntries = receivedItems.map(item => {
        const normalizedName = item.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
        const matchedStoreItem = storeItems.find(storeItem =>
          storeItem.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase() === normalizedName
        );
        if (!matchedStoreItem) {
          throw new Error(`“${item.name}” is not mapped to a store inventory item. Create or match the inventory item before completing this receipt.`);
        }
        return {
          itemId: matchedStoreItem.id,
          quantity: Number(item.receivedQuantity),
          remarks: `PO #${po.id.slice(0, 8)} GRN: ${data.grnNumber} (Key: ${keyValidation.cleanedKey})`,
        };
      });
      await addPurchaseStoreLedgerEntries(po.id, ledgerEntries);

      await updatePurchaseOrder(po.id, po.branchId, {
        status: 'Pending Final Branch Verification',
        storeDetails: {
          receivedAt: new Date(data.receivedAt).toISOString(),
          grnNumber: data.grnNumber,
          stockRegisterFolio: data.stockRegisterFolio,
          storeLocation: data.storeLocation,
          conditionNotes: data.conditionNotes,
          verifiedSecurityKey: keyValidation.cleanedKey,
          receiptOcrReviewedAt: uploadedAt,
          receiptOcrReviewedBy: currentUser?.uid || '',
          receiptFrontDocumentId: storeDocuments[0].id,
          receiptBackDocumentId: storeDocuments[1].id,
          receivedBy: currentUser?.uid || '',
          receivedByName: currentUserProfile?.name || currentUser?.email || 'Store Keeper Incharge',
          items: data.items.map(i => ({
            poItemId: i.poItemId,
            name: i.name,
            receivedQuantity: Number(i.receivedQuantity),
            notes: i.notes || '',
          })),
        },
        documents: [...existingDocs, ...storeDocuments],
      });

      toast({
        title: 'Store Receipt & Stock Register Recorded!',
        description: `GRN: ${data.grnNumber} | Folio: ${data.stockRegisterFolio}. Security Key verified. Forwarded for Branch Final Verification & Single PDF Dossier.`,
      });
      setOpen(false);
    } catch (e) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: e instanceof Error ? e.message : 'Could not record store receipt.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  const expectedKey = formatSecurityKey(po.physicalVerificationKey);
  const proofFront = form.watch('proofFront');
  const proofBack = form.watch('proofBack');
  const renderReceiptUpload = (side: ReceiptSide, label: string) => {
    const proof = side === 'front' ? proofFront : proofBack;
    const ref = side === 'front' ? frontFileInputRef : backFileInputRef;
    return (
      <div className="space-y-2 rounded-xl border border-slate-200 p-3">
        <p className="text-[11px] font-black uppercase text-slate-700">{label}*</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => ref.current?.click()} className="rounded-lg text-xs font-bold gap-1">
            <Upload className="h-3.5 w-3.5" /> Upload
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleCameraOpen(side)} className="rounded-lg text-xs font-bold gap-1">
            <Camera className="h-3.5 w-3.5" /> Take Photo
          </Button>
        </div>
        <Input
          type="file"
          ref={ref}
          className="hidden"
          accept="image/jpeg,image/png"
          onChange={event => handleFileChange(side, event)}
        />
        {proof?.dataUrl ? (
          <div className="flex items-center gap-2 rounded-lg bg-teal-50 p-2">
            {proof.dataUrl.startsWith('data:image/') ? (
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded border">
                <Image src={proof.dataUrl} alt={`${label} preview`} fill className="object-cover" />
              </div>
            ) : <FileText className="h-8 w-8 shrink-0 text-teal-600" />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold">{proof.fileName || `${label} attached`}</p>
              {isReadingReceipt[side]
                ? <p className="text-[10px] text-teal-700">Reading receipt with OCR...</p>
                : receiptOcr[side]
                  ? <p className="text-[10px] text-teal-700">OCR complete; review extracted suggestions below.</p>
                  : <p className="text-[10px] text-amber-700">OCR required before submission.</p>}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove ${label}`}
              onClick={() => {
                form.setValue(side === 'front' ? 'proofFront' : 'proofBack', { dataUrl: '', fileName: '', fileType: '' }, { shouldDirty: true, shouldValidate: true });
                setReceiptOcr(prev => ({ ...prev, [side]: null }));
                setReceiptOcrConfirmed(false);
              }}
              className="h-8 w-8 text-destructive"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={isOpen => { setOpen(isOpen); if (!isOpen) stopCamera(); }}>
      <DialogTrigger asChild>
        {trigger || (
          <Button size="sm" className="bg-teal-600 hover:bg-teal-700 text-white font-black text-xs rounded-xl gap-1.5 shadow-sm">
            <PackageCheck className="h-3.5 w-3.5" />
            <span>Receive in Store (GRN)</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-6 bg-gradient-to-r from-teal-900 via-teal-800 to-slate-900 text-white rounded-t-[2rem]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
                <PackageCheck className="h-5 w-5 text-teal-300" />
              </div>
              <div>
                <DialogTitle className="text-xl font-black text-white">Store Keeper Receipt &amp; Inventory Entry</DialogTitle>
                <DialogDescription className="text-xs text-teal-200">
                  Record physical stock arrival, GRN, Stock Register Folio, and upload receipt with 8-digit key.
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
            {/* GRN & Date & Register Folio */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField
                control={form.control}
                name="grnNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">GRN / Receipt No.*</FormLabel>
                    <FormControl>
                      <Input {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="stockRegisterFolio"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Stock Register Folio No.*</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Vol II, Page 142" {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="receivedAt"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Physical Arrival Date*</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} className="h-10 rounded-xl border-slate-200 font-bold text-xs" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Store Location & Condition */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="storeLocation"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Store Depository Location</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Central Store Room, Rack B-4" {...field} className="h-10 rounded-xl border-slate-200 text-xs font-medium" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="conditionNotes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-black uppercase text-slate-700">Inspection &amp; Condition Note</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Inspected and found in sound condition" {...field} className="h-10 rounded-xl border-slate-200 text-xs font-medium" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Items Received Quantity Verification */}
            <div className="border border-slate-200 p-4 rounded-2xl bg-white space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-black uppercase text-slate-800 flex items-center gap-1.5">
                  <Boxes className="h-4 w-4 text-teal-600" />
                  Item Verification &amp; Received Quantity Check
                </span>
                <span className="text-[10px] font-black uppercase text-slate-400">
                  {fields.length} Items Listed
                </span>
              </div>

              <div className="space-y-2">
                {fields.map((field, idx) => (
                  <div key={field.id} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <div className="col-span-6">
                      <p className="text-xs font-bold text-slate-900 truncate">{field.name}</p>
                      <p className="text-[10px] text-slate-500">Ordered Qty: {field.orderedQuantity}</p>
                    </div>
                    <div className="col-span-3">
                      <FormField
                        control={form.control}
                        name={`items.${idx}.receivedQuantity`}
                        render={({ field: qtyField }) => (
                          <FormItem>
                            <FormControl>
                              <Input
                                type="number"
                                {...qtyField}
                                placeholder="Recv Qty"
                                className="h-8 rounded-lg bg-white border-slate-200 font-mono font-black text-xs text-center"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </div>
                    <div className="col-span-3">
                      <FormField
                        control={form.control}
                        name={`items.${idx}.notes`}
                        render={({ field: noteField }) => (
                          <FormItem>
                            <FormControl>
                              <Input
                                {...noteField}
                                placeholder="Condition note"
                                className="h-8 rounded-lg bg-white border-slate-200 text-[10px]"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                ))}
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
                    Confirm 8-Digit Security Key Written on Store Receipt*
                  </FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder={`Enter the 8 digits written on store receipt (e.g. ${po.physicalVerificationKey || '12345678'})`}
                      maxLength={8}
                      className="h-11 rounded-xl bg-white border-amber-300 font-mono font-black text-sm tracking-widest text-amber-900"
                    />
                  </FormControl>
                  <FormDescription className="text-[11px] text-amber-800 font-medium">
                    The Store Receipt / Stock Register slip must physically bear the 8-digit key [{po.physicalVerificationKey || 'N/A'}].
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
              <FormLabel className="text-xs font-black uppercase text-slate-700">Both Sides of the Physical Store Receipt / GRN*</FormLabel>
              <div className="grid gap-3 sm:grid-cols-2">
                {renderReceiptUpload('front', 'Front side')}
                {renderReceiptUpload('back', 'Back side')}
              </div>
              {(receiptOcr.front || receiptOcr.back) && (
                <div className="space-y-2 rounded-xl border border-blue-100 bg-blue-50 p-3">
                  <p className="text-xs font-black text-blue-950">OCR suggestions (not accounting approval)</p>
                  {[receiptOcr.front, receiptOcr.back].map((result, sideIndex) => result && (
                    <div key={sideIndex} className="text-[11px] text-blue-900">
                      <p className="font-bold">{sideIndex === 0 ? 'Front' : 'Back'}: GRN {result.grnNumber || 'not detected'}; folio {result.stockRegisterFolio || 'not detected'}; date {result.receivedDate || 'not detected'}</p>
                      {result.items?.map((item, index) => (
                        <p key={`${sideIndex}-${index}`}>{item.name || `Item ${item.poItemIndex || index + 1}`}: {item.receivedQuantity ?? 'quantity unreadable'}</p>
                      ))}
                    </div>
                  ))}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-[11px] font-bold"
                    disabled={!receiptOcr.front || !receiptOcr.back || isReadingReceipt.front || isReadingReceipt.back}
                    onClick={applyReceiptOcr}
                  >
                    Apply OCR Suggestions
                  </Button>
                  <label className="flex cursor-pointer items-start gap-2 text-[11px] font-semibold text-slate-800">
                    <Checkbox
                      checked={receiptOcrConfirmed}
                      disabled={!receiptOcr.front || !receiptOcr.back || isReadingReceipt.front || isReadingReceipt.back}
                      onCheckedChange={checked => setReceiptOcrConfirmed(checked === true)}
                    />
                    I compared both original receipt sides and confirmed the visible receipt details and received quantities.
                  </label>
                </div>
              )}
            </div>

            {/* Camera Overlay */}
            {showCamera && (
              <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-white p-6 rounded-[2rem] space-y-4 w-full max-w-lg shadow-2xl">
                  <div className="flex justify-between items-center text-slate-900">
                    <h3 className="text-lg font-black">Capture Store Receipt</h3>
                    <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full">
                      <X className="h-5 w-5" />
                    </Button>
                  </div>
                  <video ref={videoRef} className="w-full aspect-video rounded-xl bg-black" autoPlay muted playsInline />
                  <div className="flex gap-3 pt-2">
                    <Button type="button" className="flex-1 h-11 rounded-xl font-bold text-white bg-teal-600 hover:bg-teal-700" onClick={handleCapture}>
                      Capture Page
                    </Button>
                    <Button type="button" className="flex-1 h-11 rounded-xl font-bold" variant="outline" onClick={stopCamera}>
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
                disabled={isSubmitting || !proofFront?.dataUrl || !proofBack?.dataUrl || !receiptOcr.front || !receiptOcr.back || !receiptOcrConfirmed || isReadingReceipt.front || isReadingReceipt.back}
                className="bg-teal-600 hover:bg-teal-700 text-white font-black rounded-xl shadow-md gap-1.5"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                <span>Verify Key &amp; Confirm GRN</span>
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
