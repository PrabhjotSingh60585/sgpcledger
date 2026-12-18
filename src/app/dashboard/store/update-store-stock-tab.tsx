
'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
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
import { Plus, Minus, Upload, Camera, Trash2, Loader2, X, ShieldAlert } from 'lucide-react';
import Image from 'next/image';
import type { AdvanceProof } from '@/lib/types';
import { Label } from '@/components/ui/label';
import { AddStoreItemDialog } from './add-store-item-dialog';
import { sendStoreStockIssuanceNotificationAction, sendLowStockCriticalAlertNotificationAction } from '@/app/actions';
import { buildAvailableInventoryTransactions } from '@/lib/inventory-transaction-guard';

const updateStoreFormSchema = z.object({
  itemId: z.string().min(1, 'Please select a store item.'),
  transactionKey: z.string().min(1, 'A linked Purchase Order, Bill, Expense, or Receipt transaction is required.'),
  type: z.enum(['in', 'out']),
  quantity: z.coerce.number().min(0.01, 'Quantity must be positive.'),
  remarks: z.string().optional(),
  proofs: z.array(z.object({
    dataUrl: z.string(),
    fileType: z.string(),
    fileName: z.string(),
  })).optional(),
});

type UpdateStoreFormValues = z.infer<typeof updateStoreFormSchema>;

export default function UpdateStoreStockTab() {
  const { storeItems, addStoreLedgerEntry, purchaseOrders, bills, expenses, studentReceipts, isLoading } = useData();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);

  const transactionOptions = React.useMemo(
    () => buildAvailableInventoryTransactions({ purchaseOrders, bills, expenses, studentReceipts }),
    [purchaseOrders, bills, expenses, studentReceipts]
  );

  const form = useForm<UpdateStoreFormValues>({
    resolver: zodResolver(updateStoreFormSchema),
    defaultValues: {
      itemId: '',
      transactionKey: '',
      type: 'in',
      quantity: 0,
      remarks: '',
      proofs: [],
    },
  });

  const selectedItemId = form.watch('itemId');
  const proofs = form.watch('proofs');
  const selectedItem = React.useMemo(() => storeItems.find(i => i.id === selectedItemId), [storeItems, selectedItemId]);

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
      form.setValue('proofs', [...currentProofs, { dataUrl, fileType: 'image/jpeg', fileName: `store-update-capture-${Date.now()}.jpg` }]);
      stopCamera();
    }
  };

  const removeProof = (proofIndex: number) => {
    const currentProofs = form.getValues('proofs') || [];
    const updatedProofs = currentProofs.filter((_, i) => i !== proofIndex);
    form.setValue('proofs', updatedProofs);
  };

  async function onSubmit(data: UpdateStoreFormValues) {
    if (!selectedItem) {
        toast({ variant: 'destructive', title: 'Error', description: 'Selected store item not found.' });
        return;
    }
    const tx = transactionOptions.find(opt => opt.key === data.transactionKey);
    if (!tx) {
      toast({ variant: 'destructive', title: 'Transaction Required', description: 'Without verified transaction data, store inventory cannot be updated.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await addStoreLedgerEntry(
        selectedItem,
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
      const newBalance = data.type === 'in' ? selectedItem.quantity + data.quantity : selectedItem.quantity - data.quantity;
      if (data.type === 'out') {
        sendStoreStockIssuanceNotificationAction({
          itemName: selectedItem.name,
          quantity: data.quantity,
          issuedTo: data.remarks || 'Departmental Indent',
          balanceRemaining: newBalance,
          issuedBy: 'Storekeeper',
          remarks: data.remarks,
        }).catch(err => console.warn('[Store Issuance Notice]:', err));
      }
      if (newBalance <= (selectedItem.reorderLevel || 5)) {
        sendLowStockCriticalAlertNotificationAction({
          itemName: selectedItem.name,
          currentQuantity: newBalance,
          minStockLevel: selectedItem.reorderLevel || 5,
        }).catch(err => console.warn('[Low Stock Alert Notice]:', err));
      }
      toast({ title: 'Success', description: `Store stock updated against transaction ${tx.sourceRef}.` });
      form.reset();
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Update Store Stock (Transaction-Backed)</CardTitle>
        <CardDescription>Select a store item and link a verified transaction (Purchase Order, Bill, Expense, or Receipt). Without transaction data, inventory will not update.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <span><strong>Inventory Policy:</strong> Manual unlinked store adjustments are blocked. Select a verified financial transaction below to post store movement.</span>
        </div>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 max-w-lg">
            <FormField
              control={form.control}
              name="transactionKey"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Linked Transaction *</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder={transactionOptions.length ? 'Select PO, Bill, Expense, or Receipt...' : 'No transactions available yet'} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {transactionOptions.map(tx => (
                        <SelectItem key={tx.key} value={tx.key}>{tx.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
             <FormField
              control={form.control}
              name="itemId"
              render={({ field }) => (
                <FormItem>
                  <div className="flex justify-between items-center">
                    <FormLabel>Store Item</FormLabel>
                    <AddStoreItemDialog trigger={<Button type="button" variant="link" className="h-auto p-0 text-xs">Add new item</Button>} />
                  </div>
                   <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select an item to update" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {isLoading ? <SelectItem value="loading" disabled>Loading items...</SelectItem> : (storeItems || []).map(item => (
                        <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {selectedItem && (
                    <p className='text-sm text-muted-foreground pt-1'>Current Quantity: {selectedItem.quantity} {selectedItem.unit}</p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
               <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Transaction Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="in">Stock In (Receipt)</SelectItem>
                        <SelectItem value="out">Stock Out (Issue)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="quantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Quantity</FormLabel>
                    <FormControl><Input type="number" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Remarks</FormLabel>
                  <FormControl><Textarea placeholder="e.g., Monthly office supply purchase" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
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
                            <Image src={proof.dataUrl} alt={`Proof ${proofIndex + 1}`} width={100} height={100} className="rounded-md object-cover w-full aspect-square border" />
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
                    <div className="bg-background p-4 rounded-lg space-y-4 w-full max-lg">
                        <div className="flex justify-between items-center">
                            <h3 className="font-semibold">Capture Store Proof</h3>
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

             <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}
                Update Store Stock
             </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
