
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { PackageCheck, Upload, Trash2, Camera, X, HardDrive } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { scanReceiptImage, namesMatch } from '@/lib/ai/document-scan';
import { findStoreItemByName } from '@/lib/store-inventory';
import { listGoogleDriveFilesAction, getGoogleDriveFileAction, sendPOStoreReceiptNotificationAction } from '@/app/actions';
import { PurchaseOrder } from '@/lib/types';
import { Label } from '@/components/ui/label';
import Image from 'next/image';

const receiveItemSchema = z.object({
  poItemId: z.string(),
  name: z.string(),
  receivedQuantity: z.coerce.number().min(0),
  /** Store inventory item this material is received into. Auto-matched from the store master. */
  storeItemId: z.string().optional(),
  notes: z.string().optional(),
});

const receiveFormSchema = z.object({
  receivedAt: z.string().min(1, 'Date is required.'),
  grnNumber: z.string().min(1, 'GRN or Receipt Number is required.'),
  items: z.array(receiveItemSchema),
  proof: z.object({
    dataUrl: z.string(),
    fileType: z.string(),
    fileName: z.string(),
  }).optional(),
});

type FormValues = z.infer<typeof receiveFormSchema>;

export function ReceiveStoreItemsDialog({ po }: { po: PurchaseOrder }) {
  const { updatePurchaseOrder, currentUser, currentUserProfile, allUsers, employees, parties, getUserName, storeItems, addPurchaseStoreLedgerEntries } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [showDrivePicker, setShowDrivePicker] = React.useState(false);
  const [driveFiles, setDriveFiles] = React.useState<any[]>([]);
  const [isLoadingDrive, setIsLoadingDrive] = React.useState(false);
  const [isDownloadingDriveFile, setIsDownloadingDriveFile] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(receiveFormSchema),
    defaultValues: {
      receivedAt: new Date().toISOString().split('T')[0],
      grnNumber: '',
      items: po.items.map(item => ({
        poItemId: item.id,
        name: item.name,
        receivedQuantity: item.quantity,
        storeItemId: findStoreItemByName(storeItems || [], item.name)?.id || '',
        notes: '',
      })),
    },
  });

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  // Auto-extract the inventory item for every receipt line once the store master loads,
  // without overwriting a mapping the user has already chosen.
  React.useEffect(() => {
    if (!open || !storeItems?.length) return;
    const current = form.getValues('items') || [];
    let changed = false;
    const next = current.map(item => {
      if (item.storeItemId && storeItems.some(storeItem => storeItem.id === item.storeItemId)) return item;
      const match = findStoreItemByName(storeItems, item.name);
      if (!match) return item;
      changed = true;
      return { ...item, storeItemId: match.id };
    });
    if (changed) form.setValue('items', next, { shouldDirty: false });
  }, [open, storeItems, form]);

  // OCR the uploaded/captured store receipt and pre-fill GRN, date and quantities.
  const autoReadReceipt = async (blob: Blob) => {
    if (!blob.type.startsWith('image/')) return;
    try {
      const { receipt, providerUsed } = await scanReceiptImage(blob as File, { branchCode: po.branchId || 'HQ' });
      if (receipt.receiptNumber) form.setValue('grnNumber', receipt.receiptNumber, { shouldDirty: true, shouldValidate: true });
      if (receipt.receiptDate) form.setValue('receivedAt', receipt.receiptDate, { shouldDirty: true, shouldValidate: true });
      if (receipt.items.length) {
        const items = (form.getValues('items') || []).map(item => {
          const matchedLine = receipt.items.find(candidate => namesMatch(candidate.name, item.name));
          return matchedLine ? { ...item, receivedQuantity: matchedLine.quantity } : item;
        });
        form.setValue('items', items, { shouldDirty: true, shouldValidate: true });
      }
      toast({
        title: '🤖 AI store receipt pre-fill',
        description: `${providerUsed} · ${receipt.confidence}% confidence. Confirm every quantity and inventory match against the physical receipt.`,
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'AI pre-fill skipped',
        description: err instanceof Error ? err.message : 'Could not read this receipt.',
      });
    }
  };

  const handleDriveOpen = async () => {
    const accessToken = currentUserProfile?.gmailAccessToken;
    if (!accessToken || !currentUserProfile?.gmailAuthorized) {
      toast({ variant: 'destructive', title: 'Not Connected', description: 'Please connect your Google Account in the Receipt Matrix first.' });
      return;
    }
    setShowDrivePicker(true);
    setIsLoadingDrive(true);
    try {
      const { data, error } = await listGoogleDriveFilesAction({ accessToken });
      if (error) throw new Error(error);
      setDriveFiles(data || []);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) || 'Failed to list Drive files.' });
      setShowDrivePicker(false);
    } finally {
      setIsLoadingDrive(false);
    }
  };

  const handleSelectDriveFile = async (fileId: string) => {
    const accessToken = currentUserProfile?.gmailAccessToken;
    if (!accessToken) return;
    setIsDownloadingDriveFile(true);
    try {
      const { data, error } = await getGoogleDriveFileAction({ accessToken, fileId });
      if (error) throw new Error(error);
      if (data) {
        form.setValue('proof', {
          dataUrl: data.dataUrl,
          fileType: data.mimeType,
          fileName: data.name,
        });
        toast({ title: 'Success', description: `Loaded file "${data.name}" from Google Drive.` });
        setShowDrivePicker(false);
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Import Error', description: (e instanceof Error ? e.message : String(e)) || 'Failed to download file from Google Drive.' });
    } finally {
      setIsDownloadingDriveFile(false);
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        form.setValue('proof', {
          dataUrl,
          fileType: file.type,
          fileName: file.name,
        });
        void autoReadReceipt(file);
      };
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
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera.' });
    }
  };

  const handleCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      
      const fileName = `store-receipt-capture-${Date.now()}.jpg`;
      form.setValue('proof', {
        dataUrl,
        fileType: 'image/jpeg',
        fileName,
      });
      void fetch(dataUrl)
        .then(res => res.blob())
        .then(blob => autoReadReceipt(new File([blob], fileName, { type: 'image/jpeg' })))
        .catch(() => {});

      stopCamera();
    }
  };

  async function onSubmit(data: FormValues) {
    try {
      // Post received quantities into the store inventory ledger before the PO moves on.
      const storeEntries = data.items
        .filter(item => Number(item.receivedQuantity) > 0)
        .map(item => {
          const mappedStoreItem = (storeItems || []).find(storeItem => storeItem.id === item.storeItemId)
            || findStoreItemByName(storeItems || [], item.name);
          if (!mappedStoreItem) {
            throw new Error(`“${item.name}” is not mapped to a store inventory item. Select the matching inventory item before finalising the receipt.`);
          }
          return {
            itemId: mappedStoreItem.id,
            quantity: Number(item.receivedQuantity),
            remarks: `PO #${po.id.slice(0, 8)} GRN: ${data.grnNumber}`,
          };
        });
      if (storeEntries.length) {
        await addPurchaseStoreLedgerEntries(po.id, storeEntries);
      }

      const newDocs = [...po.documents];
      if (data.proof) {
        newDocs.push({
          id: `doc_${Date.now()}`,
          stage: 'store',
          type: 'Store Receipt',
          url: data.proof.dataUrl,
          fileName: data.proof.fileName,
          uploadedBy: currentUser?.uid || '',
          uploadedAt: new Date().toISOString(),
        });
      }

      await updatePurchaseOrder(po.id, po.branchId, {
        status: 'Pending Bill Review',
        storeDetails: {
          receivedAt: new Date(data.receivedAt).toISOString(),
          grnNumber: data.grnNumber,
          items: data.items.map(i => ({
              poItemId: i.poItemId,
              name: i.name,
              receivedQuantity: i.receivedQuantity,
              notes: i.notes || '',
          })),
        },
        documents: newDocs,
      });

      // Dispatch Email Notification
      try {
        const initiatorProfile = (allUsers || []).find(u => u.uid === po.createdBy);
        const initiatorEmployee = (employees || []).find(e => e.id === po.createdBy);
        const recipientEmail = initiatorProfile?.email || initiatorEmployee?.officialEmail || initiatorEmployee?.personalEmail || initiatorEmployee?.email;
        
        if (recipientEmail) {
          const vendorName = (parties || []).find(p => p.id === po.purchaseDetails?.vendorId)?.name || 'Unknown Vendor';
          const initiatorName = getUserName(po.createdBy);
          
          await sendPOStoreReceiptNotificationAction({
            recipientEmail,
            initiatorName,
            poNumber: po.id.slice(0, 8).toUpperCase(),
            vendorName,
            receivedDate: data.receivedAt,
            grnNumber: data.grnNumber,
            branchName: currentUserProfile?.branchName,
            senderGmailAccessToken: currentUserProfile?.gmailAccessToken,
            portalUrl: typeof window !== 'undefined' ? `${window.location.origin}/dashboard/bill-management` : undefined,
          });
        }
      } catch (emailErr) {
        console.warn('Failed to send store receipt email', emailErr);
      }

      toast({ title: 'Success', description: 'Items received, store inventory updated, and moved to bill review. Initiator notified.' });
      setOpen(false);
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
        <Button variant="outline" className="rounded-xl font-bold h-9 border-indigo-200 text-indigo-600 hover:bg-indigo-50">
            <PackageCheck className="mr-2 h-4 w-4" /> Receive Items
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-8 pb-4 bg-indigo-50 shrink-0 text-slate-900">
          <DialogTitle className="text-2xl font-black">Store Confirmation (GRN)</DialogTitle>
          <DialogDescription className="font-medium text-slate-600">Verify physical delivery of goods for PO: <b>{po.purpose}</b>. Material lines are auto-matched to store inventory and the confirmed quantities update the stock ledger.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-8 pt-4 space-y-6 text-slate-900">
            <div className="grid grid-cols-2 gap-6">
              <FormField control={form.control} name="receivedAt" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Receipt Date*</FormLabel><FormControl><Input type="date" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold" /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="grnNumber" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">GRN / Log No.*</FormLabel><FormControl><Input {...field} placeholder="e.g. GRN-123" className="h-11 rounded-2xl bg-muted/50 border-none font-black" /></FormControl><FormMessage /></FormItem>)} />
            </div>

            <div className="space-y-3">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Received Quantities</Label>
              {form.getValues('items').map((item, index) => {
                const mappedStoreItem = (storeItems || []).find(storeItem => storeItem.id === form.watch(`items.${index}.storeItemId`));
                return (
                <div key={item.poItemId} className="grid grid-cols-12 items-center gap-3 border-2 border-dashed rounded-2xl p-4 bg-muted/5 group">
                  <div className="col-span-12 sm:col-span-4 space-y-1">
                    <p className="text-sm font-black uppercase tracking-tight text-slate-900">{item.name}</p>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase">Expected: {po.items.find(i => i.id === item.poItemId)?.quantity}</p>
                  </div>
                  <div className="col-span-7 sm:col-span-5 space-y-1">
                    <FormField control={form.control} name={`items.${index}.storeItemId`} render={({ field }) => (
                      <FormItem>
                        <Select onValueChange={field.onChange} value={field.value || ''}>
                          <FormControl>
                            <SelectTrigger className="h-9 rounded-xl border-none bg-white text-[11px] font-bold shadow-sm">
                              <SelectValue placeholder="Auto-match store item" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {(storeItems || []).map(storeItem => (
                              <SelectItem key={storeItem.id} value={storeItem.id} className="text-xs">
                                {storeItem.name} ({Number(storeItem.quantity || 0).toLocaleString()} {storeItem.unit})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className={`text-[9px] font-bold ${mappedStoreItem ? 'text-indigo-700' : 'text-amber-700'}`}>
                          {mappedStoreItem
                            ? `Inventory: ${Number(mappedStoreItem.quantity || 0).toLocaleString()} ${mappedStoreItem.unit} in stock`
                            : 'No inventory match — select the store item to update stock'}
                        </p>
                      </FormItem>
                    )} />
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <FormField control={form.control} name={`items.${index}.receivedQuantity`} render={({ field }) => (
                      <FormItem>
                          <FormControl><Input type="number" {...field} className="h-9 rounded-xl border-none bg-white font-black text-center shadow-sm" /></FormControl>
                      </FormItem>
                    )} />
                  </div>
                </div>
                );
              })}
            </div>

            <div className="space-y-2 border-2 border-dashed rounded-[2rem] p-6 bg-indigo-50/30 border-indigo-100">
              <div className="flex items-center justify-between mb-4">
                <Label className="text-[10px] font-black uppercase tracking-widest text-indigo-700">Receipt Evidence (Scan)*</Label>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="flex-1 min-w-[80px] h-11 rounded-2xl font-bold bg-white"><Upload className="mr-2 h-4 w-4" /> Upload</Button>
                <Button type="button" variant="outline" size="sm" onClick={handleCameraOpen} className="flex-1 min-w-[80px] h-11 rounded-2xl font-bold bg-white"><Camera className="mr-2 h-4 w-4" /> Camera</Button>
                <Button type="button" variant="outline" size="sm" onClick={handleDriveOpen} className="flex-1 min-w-[110px] h-11 rounded-2xl font-bold bg-white"><HardDrive className="mr-2 h-4 w-4" /> Google Drive</Button>
              </div>
              <input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf" onChange={handleFileChange} />
              {form.watch('proof') && (
                <div className="relative group w-32 h-32 mt-6 rounded-2xl overflow-hidden border-4 border-white shadow-xl mx-auto">
                  <Image src={form.watch('proof')!.dataUrl} alt="Proof" fill className="object-cover" />
                  <Button type="button" variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100" onClick={() => form.setValue('proof', undefined)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              )}
            </div>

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

            {showDrivePicker && (
                <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl text-slate-900 flex flex-col max-h-[85vh]">
                        <div className="flex justify-between items-center">
                            <h3 className="text-xl font-black">Google Drive Files</h3>
                            <Button variant="ghost" size="icon" onClick={() => setShowDrivePicker(false)} className="rounded-full" disabled={isDownloadingDriveFile}><X className="h-5 w-5" /></Button>
                        </div>
                        <p className="text-xs text-muted-foreground">Select an invoice image or PDF file to import.</p>
                        
                        <div className="flex-1 overflow-y-auto min-h-[300px] border rounded-2xl p-2 bg-slate-50 space-y-2">
                            {isLoadingDrive ? (
                                <p className="text-center py-10 font-bold text-slate-500 animate-pulse">Loading files...</p>
                            ) : driveFiles.length === 0 ? (
                                <p className="text-center py-10 italic text-slate-400">No PDF or image files found in your Google Drive.</p>
                            ) : (
                                driveFiles.map((file) => (
                                    <button
                                        key={file.id}
                                        type="button"
                                        disabled={isDownloadingDriveFile}
                                        onClick={() => handleSelectDriveFile(file.id)}
                                        className="w-full text-left p-3 hover:bg-indigo-50 active:bg-indigo-100 rounded-xl transition-all border flex items-center gap-3 bg-white"
                                    >
                                        <div className="h-10 w-10 bg-indigo-50 border rounded-lg flex items-center justify-center font-bold text-indigo-700 text-xs shrink-0">
                                            {file.mimeType.includes('pdf') ? 'PDF' : 'IMG'}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-bold text-slate-900 truncate">{file.name}</p>
                                            <p className="text-[10px] text-muted-foreground uppercase">{file.mimeType.split('/').pop()}</p>
                                        </div>
                                    </button>
                                ))
                            )}
                        </div>
                        {isDownloadingDriveFile && (
                            <p className="text-center text-xs font-bold text-indigo-600 animate-pulse">Downloading file content from Google Drive...</p>
                        )}
                        <div className="flex justify-end gap-2 pt-2">
                            <Button variant="outline" className="rounded-2xl font-bold" onClick={() => setShowDrivePicker(false)} disabled={isDownloadingDriveFile}>Close</Button>
                        </div>
                    </div>
                </div>
            )}

            <DialogFooter className="gap-3 pt-4 border-t">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
              <Button type="submit" className="rounded-2xl font-black px-12 h-12 shadow-xl bg-indigo-600 text-white hover:bg-indigo-700 active:scale-95 transition-all">Finalize Receipt</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
