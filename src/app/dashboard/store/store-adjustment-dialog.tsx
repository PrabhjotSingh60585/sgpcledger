
'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { StoreItem } from '@/lib/types';
import { Plus, Minus, Upload, Trash2, Camera, X, ShieldAlert } from 'lucide-react';
import Image from 'next/image';
import type { AdvanceProof } from '@/lib/types';
import { Label } from '@/components/ui/label';
import { buildAvailableInventoryTransactions } from '@/lib/inventory-transaction-guard';

const adjustmentFormSchema = z.object({
  transactionKey: z.string().min(1, 'A linked transaction is required to adjust store stock.'),
  type: z.enum(['in', 'out']),
  quantity: z.coerce.number().min(0.01, 'Quantity must be positive.'),
  remarks: z.string().optional(),
  proofs: z.array(z.object({
    dataUrl: z.string(),
    fileType: z.string(),
    fileName: z.string(),
  })).optional(),
});

type AdjustmentFormValues = z.infer<typeof adjustmentFormSchema>;

export function StoreAdjustmentDialog({ item }: { item: StoreItem }) {
  const { addStoreLedgerEntry, purchaseOrders, bills, expenses, studentReceipts } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);

  const transactionOptions = React.useMemo(
    () => buildAvailableInventoryTransactions({ purchaseOrders, bills, expenses, studentReceipts }),
    [purchaseOrders, bills, expenses, studentReceipts]
  );

  const form = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentFormSchema),
    defaultValues: { transactionKey: '', type: 'in', quantity: 0, remarks: '', proofs: [] },
  });

  const proofs = form.watch('proofs');

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      const currentProofs = form.getValues('proofs') || [];
      const newProofs: AdvanceProof[] = [...currentProofs];
      
      Array.from(files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          newProofs.push({ dataUrl, fileType: file.type, fileName: file.name });
          form.setValue('proofs', newProofs);
        };
        reader.readAsDataURL(file);
      });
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
      console.error("Error accessing camera:", error);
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
      
      const currentProofs = form.getValues('proofs') || [];
      form.setValue('proofs', [...currentProofs, { dataUrl, fileType: 'image/jpeg', fileName: `store-capture-${Date.now()}.jpg` }]);
      stopCamera();
    }
  };

  const removeProof = (proofIndex: number) => {
    const currentProofs = form.getValues('proofs') || [];
    const updatedProofs = currentProofs.filter((_, i) => i !== proofIndex);
    form.setValue('proofs', updatedProofs);
  };

  async function onSubmit(data: AdjustmentFormValues) {
    const tx = transactionOptions.find(opt => opt.key === data.transactionKey);
    if (!tx) {
      toast({ variant: 'destructive', title: 'Transaction Required', description: 'Without verified transaction data, store stock cannot be updated.' });
      return;
    }
    try {
      await addStoreLedgerEntry(
        item,
        data.type,
        data.quantity,
        data.remarks || `${tx.sourceRef}`,
        data.proofs,
        {
          sourceType: tx.sourceType,
          sourceId: tx.sourceId,
          sourceRef: tx.sourceRef,
          transactionDate: tx.transactionDate,
          amount: tx.amount,
        }
      );
      toast({ title: 'Success', description: `Store stock adjusted against ${tx.sourceRef}.` });
      setOpen(false);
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
        <Button variant="outline" size="sm">Adjust Stock</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Adjust Store Stock for {item.name}</DialogTitle>
          <DialogDescription>Current Quantity: {item.quantity} {item.unit}</DialogDescription>
        </DialogHeader>
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
          <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <span>Without transaction data (PO, Bill, Expense, or Receipt), store inventory cannot be updated.</span>
        </div>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField control={form.control} name="transactionKey" render={({ field }) => <FormItem><FormLabel>Linked Transaction *</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder={transactionOptions.length ? 'Select transaction...' : 'No transactions available'} /></SelectTrigger></FormControl><SelectContent>{transactionOptions.map(tx => <SelectItem key={tx.key} value={tx.key}>{tx.label}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} />
            <FormField control={form.control} name="type" render={({ field }) => <FormItem><FormLabel>Transaction Type</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="in">Stock In (Add)</SelectItem><SelectItem value="out">Stock Out (Remove)</SelectItem></SelectContent></Select><FormMessage /></FormItem>} />
            <FormField control={form.control} name="quantity" render={({ field }) => <FormItem><FormLabel>Quantity</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>} />
            <FormField control={form.control} name="remarks" render={({ field }) => <FormItem><FormLabel>Remarks</FormLabel><FormControl><Textarea {...field} /></FormControl><FormMessage /></FormItem>} />
             <div>
                <Label>Attach Proof / Receipt</Label>
                <div className='mt-2 flex gap-2'>
                    <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="flex-1">
                        <Upload className="mr-2 h-4 w-4" /> Upload
                    </Button>
                    <Button type="button" variant="outline" size="sm" onClick={handleCameraOpen} className="flex-1">
                        <Camera className="mr-2 h-4 w-4" /> Camera
                    </Button>
                    <Input 
                        type="file" 
                        ref={fileInputRef}
                        className="hidden"
                        multiple
                        accept="image/*,.pdf"
                        onChange={handleFileChange}
                    />
                </div>
            </div>
            {(proofs?.length || 0) > 0 && (
                <div className="mt-2 grid grid-cols-4 gap-2">
                    {(proofs || []).map((proof, proofIndex) => (
                        <div key={proofIndex} className="relative group">
                            <Image src={proof.dataUrl} alt={`Proof ${proofIndex + 1}`} width={80} height={80} className="rounded-md object-cover w-full aspect-square border" />
                            <Button
                                type="button"
                                variant="destructive"
                                size="icon"
                                className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100"
                                onClick={() => removeProof(proofIndex)}
                            >
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </div>
                    ))}
                </div>
            )}

            {showCamera && (
                <div className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-4">
                    <div className="bg-background p-4 rounded-lg space-y-4 w-full max-w-lg">
                        <div className="flex justify-between items-center">
                            <h3 className="font-semibold">Capture Adjustment Proof</h3>
                            <Button variant="ghost" size="icon" onClick={stopCamera}><X className="h-4 w-4" /></Button>
                        </div>
                        <video ref={videoRef} className="w-full aspect-video rounded-md bg-muted" autoPlay muted playsInline />
                        <div className="flex gap-2">
                            <Button className="flex-1" onClick={handleCapture}>Take Photo</Button>
                            <Button className="flex-1" variant="outline" onClick={stopCamera}>Cancel</Button>
                        </div>
                    </div>
                </div>
            )}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Adjust</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
