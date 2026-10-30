
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { FileSearch, CheckCircle, Upload, Trash2, Camera, ScanLine, X, Loader2 } from 'lucide-react';
import { PurchaseOrder } from '@/lib/types';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { verifyPhysicalBillDocument } from '@/lib/verify-physical-bill-document';

const reviewDocumentSchema = z.object({
  id: z.string(),
  url: z.string(),
  fileName: z.string(),
  type: z.enum(['Final Bill Form', 'Supporting Document']),
  stage: z.literal('review'),
  uploadedAt: z.string(),
  uploadedBy: z.string(),
  securityKeyVerified: z.boolean().optional(),
  securityKeyVerifiedAt: z.string().optional(),
  securityKeyExtracted: z.string().optional(),
});

const reviewFormSchema = z.object({
  notes: z.string().min(1, 'Review notes are required.'),
  documents: z.array(reviewDocumentSchema).min(1, 'At least one document is required.')
    .refine(docs => docs.some(d => d.type === 'Final Bill Form'), {
      message: "Please upload the 'Final Bill Form' at minimum."
    }),
});

type FormValues = z.infer<typeof reviewFormSchema>;

export function BillReviewDialog({ po }: { po: PurchaseOrder }) {
  const { updatePurchaseOrder, currentUser } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [isScanning, setIsScanning] = React.useState(false);
  const [isVerifyingKeys, setIsVerifyingKeys] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(reviewFormSchema),
    defaultValues: { 
        notes: '',
        documents: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'documents',
  });

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    setIsVerifyingKeys(true);
    let accepted = 0;
    try {
      if (!currentUser) throw new Error('Please sign in again before uploading documents.');
      const token = await currentUser.getIdToken();
      for (const file of files) {
        try {
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error(`${file.name}: upload JPG, PNG or WEBP page images only; convert PDF pages to images.`);
          if (file.size > 8 * 1024 * 1024) throw new Error(`${file.name}: page image must be smaller than 8 MB.`);
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read file.'));
            reader.onerror = () => reject(new Error('Could not read file.'));
            reader.readAsDataURL(file);
          });
          await verifyPhysicalBillDocument(dataUrl, po.physicalVerificationKey, token);
          append({
            id: `review_doc_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            url: dataUrl,
            fileName: file.name,
            type: 'Final Bill Form',
            stage: 'review',
            uploadedAt: new Date().toISOString(),
            uploadedBy: currentUser.uid,
            securityKeyVerified: true,
            securityKeyVerifiedAt: new Date().toISOString(),
            securityKeyExtracted: po.physicalVerificationKey,
          });
          accepted += 1;
        } catch (error: any) {
          toast({ variant: 'destructive', title: 'Document rejected', description: error?.message || `${file.name}: security key could not be verified.` });
        }
      }
      if (accepted) toast({ title: 'Security key matched', description: `${accepted} page image(s) accepted after OCR verification.` });
    } finally {
      setIsVerifyingKeys(false);
      if (event.target) event.target.value = '';
    }
  };

  const handlePrinterScan = async (documentType: 'Final Bill Form' | 'Supporting Document') => {
    const scanDocument = (window as any).sgpcApi?.scanDocument;
    if (typeof scanDocument !== 'function') {
      toast({ variant: 'destructive', title: 'Desktop Scanner Required', description: 'Use the Windows SGPC Ledger desktop app to scan from a connected printer/scanner. Web mode cannot directly access a TWAIN/WIA scanner.' });
      return;
    }
    setIsScanning(true);
    try {
      const result = await scanDocument();
      if (!result?.success || !result.dataUrl) throw new Error(result?.error || 'Scanner did not return a document.');
      const token = await currentUser?.getIdToken();
      if (!token) throw new Error('Please sign in again before scanning a document.');
      await verifyPhysicalBillDocument(result.dataUrl, po.physicalVerificationKey, token);
      append({
        id: `review_scan_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        url: result.dataUrl,
        fileName: result.fileName || `scanned-${documentType === 'Final Bill Form' ? 'bill' : 'letter'}-${Date.now()}.jpg`,
        type: documentType,
        stage: 'review',
        uploadedAt: new Date().toISOString(),
        uploadedBy: currentUser?.uid || '',
        securityKeyVerified: true,
        securityKeyVerifiedAt: new Date().toISOString(),
        securityKeyExtracted: po.physicalVerificationKey,
      });
      toast({ title: 'Security key matched', description: 'Scanned page accepted for this Purchase Order.' });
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
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera. Please check permissions.' });
    }
  };

  const handleCapture = async () => {
    if (!videoRef.current || !currentUser) return;
    setIsVerifyingKeys(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      const token = await currentUser.getIdToken();
      await verifyPhysicalBillDocument(dataUrl, po.physicalVerificationKey, token);
      append({
        id: `review_doc_${Date.now()}_${Math.random()}`,
        url: dataUrl,
        fileName: `final-bill-capture-${Date.now()}.jpg`,
        type: 'Final Bill Form',
        stage: 'review',
        uploadedAt: new Date().toISOString(),
        uploadedBy: currentUser.uid,
        securityKeyVerified: true,
        securityKeyVerifiedAt: new Date().toISOString(),
        securityKeyExtracted: po.physicalVerificationKey,
      });
      toast({ title: 'Security key matched', description: 'Camera page accepted for this Purchase Order.' });
      stopCamera();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Document rejected', description: error?.message || 'Security key verification failed.' });
    } finally {
      setIsVerifyingKeys(false);
    }
  };

  async function onSubmit(data: FormValues) {
    try {
      if (!currentUser) throw new Error('Please sign in again before submitting the bill review.');
      const token = await currentUser.getIdToken();
      // Re-check every document at final submission; never trust client-side upload state alone.
      for (const document of data.documents) {
        await verifyPhysicalBillDocument(document.url, po.physicalVerificationKey, token);
      }
      await updatePurchaseOrder(po.id, po.branchId, {
        status: 'Awaiting Final Approval',
        reviewDetails: {
          reviewedBy: currentUser?.uid || '',
          reviewedAt: new Date().toISOString(),
          notes: data.notes,
        },
        documents: [...po.documents, ...data.documents],
      });
      toast({ title: 'Success', description: 'Bill reviewed and sent for final approval.' });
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
        <Button variant="outline" className="rounded-xl font-bold h-9 border-primary/20 text-primary hover:bg-primary/5">
            <FileSearch className="mr-2 h-4 w-4" /> Review Bill
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-[2.5rem] border-none shadow-2xl p-0">
        <DialogHeader className="p-8 pb-4 bg-primary/5 shrink-0 text-slate-900">
          <DialogTitle className="text-2xl font-black">Final Auditor Review</DialogTitle>
          <DialogDescription className="font-medium">Verify physical bill form and signatures against digital records.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-8 pt-4 space-y-8 text-slate-900">
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-primary">Permanent physical audit key</p>
                <p className="font-mono text-2xl font-black tracking-[0.25em]">{po.physicalVerificationKey || 'Legacy bill – no key'}</p>
                <p className="text-xs text-muted-foreground mt-1">The same key must be written on every page of the original bill and supporting papers. Physical verification takes place after payment and does not affect online approval.</p>
            </div>

            <div className="space-y-6">
                <FormField control={form.control} name="notes" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Auditor Remarks*</FormLabel>
                    <FormControl><Textarea {...field} placeholder="Confirm physical receipt, price verification, and bill accuracy..." className="min-h-[120px] rounded-2xl bg-muted/50 border-none resize-none p-4 font-medium" /></FormControl>
                    <FormMessage />
                </FormItem>
                )} />

                <div className="space-y-4 border-2 border-dashed rounded-[2rem] p-6 bg-muted/5">
                    <div className="flex items-center justify-between">
                        <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Final Bill Artifacts*</Label>
                        <div className="flex gap-2">
                            <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Upload</Button>
                            <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={handleCameraOpen}><Camera className="mr-2 h-4 w-4" /> Lens</Button>
                            <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={() => void handlePrinterScan('Final Bill Form')} disabled={isScanning || isVerifyingKeys}>{isScanning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanLine className="mr-2 h-4 w-4" />}Scan Bill</Button>
                            <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={() => void handlePrinterScan('Supporting Document')} disabled={isScanning}>{isScanning ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ScanLine className="mr-2 h-4 w-4" />}Scan Letter</Button>
                        </div>
                        {isVerifyingKeys && <p className="text-xs font-semibold text-amber-700">Scanning every page and checking the Purchase Order security key…</p>}\n                        <input type="file" ref={fileInputRef} className="hidden" multiple accept="image/jpeg,image/png,image/webp" onChange={handleFileChange} />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        {fields.map((field, index) => (
                            <div key={field.id} className="relative group rounded-2xl overflow-hidden border-2 border-primary/5 shadow-sm bg-white">
                                <Image src={field.url} alt="Artifact" width={200} height={200} className="object-cover aspect-video" />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity p-2 flex flex-col justify-between">
                                    <Badge variant="secondary" className="w-fit text-[8px] font-black">{field.type}</Badge>
                                    <Button type="button" variant="destructive" size="icon" className="h-7 v-7 rounded-full self-end" onClick={() => remove(index)}><Trash2 className="h-4 w-4" /></Button>
                                </div>
                            </div>
                        ))}
                    </div>
                    {form.formState.errors.documents && (
                        <p className="text-xs font-bold text-destructive px-2 mt-2">{form.formState.errors.documents.message}</p>
                    )}
                </div>
            </div>

            {showCamera && (
                <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl">
                        <div className="flex justify-between items-center">
                            <h3 className="text-xl font-black text-slate-900">Lens Capture</h3>
                            <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full"><X className="h-5 w-5" /></Button>
                        </div>
                        <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
                        <div className="flex gap-3 pt-2">
                            <Button className="flex-1 h-12 rounded-2xl font-bold" onClick={handleCapture}>Snap Artifact</Button>
                            <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
                        </div>
                    </div>
                </div>
            )}

            <DialogFooter className="gap-3 pt-4 border-t">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
              <Button type="submit" className="rounded-2xl font-black px-12 h-12 shadow-xl bg-primary text-white active:scale-95 transition-all">
                <CheckCircle className="mr-2 h-5 w-5" /> Finalize Review
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
