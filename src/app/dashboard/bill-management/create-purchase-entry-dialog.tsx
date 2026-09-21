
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
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { PurchaseOrder } from '@/lib/types';
import { Upload, Camera, Trash2, ShoppingCart, X, Sparkles, Loader2 } from 'lucide-react';
import Image from 'next/image';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { AddPartyDialog } from '@/components/parties/add-party-dialog';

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
});

type PurchaseEntryFormValues = z.infer<typeof purchaseEntryFormSchema>;

export function CreatePurchaseEntryDialog({ po }: { po: PurchaseOrder }) {
  const { parties, updatePurchaseOrder } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [isExtracting, setIsExtracting] = React.useState(false);

  const handleAIAutoFill = async () => {
    if (!billDocument?.dataUrl) return;
    setIsExtracting(true);
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: "Analyze this invoice document and extract the billing details. Return ONLY a valid JSON object in raw text format, containing these keys: vendorName (string matching one of the vendors if possible), billNumber (string), purchaseDate (string in YYYY-MM-DD format), and estimatedRates (array of numbers corresponding to estimated rates for each line-item). Do not wrap the JSON object in markdown formatting or backticks.",
          mediaUrl: billDocument.dataUrl
        })
      });

      if (!response.ok) throw new Error("AI extraction failed");

      const text = await response.text();
      const cleanJson = text.replace(/```json/g, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleanJson);

      if (parsed.billNumber) {
        form.setValue('billNumber', parsed.billNumber);
      }
      if (parsed.purchaseDate) {
        form.setValue('purchaseDate', parsed.purchaseDate);
      }
      
      if (parsed.vendorName) {
        const matchedVendor = vendors.find(v => v.name.toLowerCase().includes(parsed.vendorName.toLowerCase()) || parsed.vendorName.toLowerCase().includes(v.name.toLowerCase()));
        if (matchedVendor) {
          form.setValue('vendorId', matchedVendor.id);
        }
      }

      if (Array.isArray(parsed.estimatedRates)) {
        const currentItems = form.getValues('items') || [];
        const updatedItems = currentItems.map((item, idx) => ({
          ...item,
          rate: parsed.estimatedRates[idx] !== undefined ? parsed.estimatedRates[idx] : item.rate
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
    },
  });

  const billDocument = form.watch('billDocument');

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        form.setValue('billDocument', { dataUrl, fileType: file.type, fileName: file.name });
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
      
      form.setValue('billDocument', {
        dataUrl,
        fileType: 'image/jpeg',
        fileName: `bill-capture-${Date.now()}.jpg`,
      });

      stopCamera();
    }
  };

  async function onSubmit(data: PurchaseEntryFormValues) {
    try {
        if (!data.billDocument) {
            toast({ variant: 'destructive', title: 'Missing Bill', description: 'Please upload or capture the vendor bill.'});
            return;
        }

        const newDocument: any = {
            id: `doc_${Date.now()}`,
            stage: 'purchase',
            type: 'Vendor Bill',
            url: data.billDocument.dataUrl,
            fileName: data.billDocument.fileName,
            uploadedBy: po.createdBy,
            uploadedAt: new Date().toISOString(),
        }

        const newStatus = data.bypassStore ? 'Pending Bill Review' : 'With Store';

        await updatePurchaseOrder(po.id, po.branchId, {
            status: newStatus,
            purchaseDetails: {
                vendorId: data.vendorId,
                billNumber: data.billNumber,
                purchaseDate: new Date(data.purchaseDate).toISOString(),
                items: data.items,
            },
            documents: [...po.documents, newDocument],
        });

        toast({ title: 'Success', description: `Purchase entry recorded.` });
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
            
            <div className='space-y-2 border rounded-3xl p-6 bg-muted/20 relative group'>
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Vendor Bill Archive*</Label>
                <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Upload</Button>
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={handleCameraOpen}><Camera className="mr-2 h-4 w-4" /> Camera</Button>
                    {billDocument && (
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
                <Input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf" onChange={handleFileChange} />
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

            <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Actual Realized Items</Label>
                {form.getValues('items').map((item, index) => (
                    <div key={item.poItemId} className="flex items-end gap-3 p-4 border-2 border-dashed rounded-2xl bg-muted/5 group">
                        <div className="flex-1 space-y-1">
                            <p className="text-sm font-black uppercase tracking-tight text-slate-900">{item.name}</p>
                            <p className="text-[9px] font-black uppercase text-muted-foreground tracking-widest">Linked to PO SKU</p>
                        </div>
                        <FormField control={form.control} name={`items.${index}.quantity`} render={({ field }) => (<FormItem className="w-24"><FormLabel className='text-[9px] font-black uppercase opacity-50'>Qty Recd</FormLabel><FormControl><Input type="number" {...field} className="h-9 rounded-xl border-none bg-white font-black text-center" /></FormControl></FormItem>)} />
                        <FormField control={form.control} name={`items.${index}.rate`} render={({ field }) => (<FormItem className="w-28"><FormLabel className='text-[9px] font-black uppercase opacity-50'>Rate (INR)</FormLabel><FormControl><Input type="number" {...field} className="h-9 rounded-xl border-none bg-primary/5 font-black text-right text-primary" /></FormControl></FormItem>)} />
                    </div>
                ))}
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
