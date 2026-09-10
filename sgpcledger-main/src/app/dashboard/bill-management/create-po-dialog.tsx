
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PlusCircle, Trash2, Upload, Camera, X, Search, Check } from 'lucide-react';
import { PurchaseOrder } from '@/lib/types';
import { Label } from '@/components/ui/label';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';

const poItemSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Item name is required.'),
  quantity: z.coerce.number().min(1, 'Quantity must be at least 1.'),
  weight: z.string().optional(),
  length: z.string().optional(),
  estimatedAmount: z.coerce.number().min(0, 'Estimated amount cannot be negative.'),
});

const poDocumentSchema = z.object({
  id: z.string(),
  url: z.string(),
  fileName: z.string(),
  type: z.literal('Requisition Order'),
  stage: z.literal('po'),
  uploadedAt: z.string(),
  uploadedBy: z.string(),
});

const poFormSchema = z.object({
  budgetHeadId: z.string().min(1, 'Please select a budget head or grant.'),
  purpose: z.string().min(1, 'Purpose is required.'),
  items: z.array(poItemSchema).min(1, 'At least one item is required.'),
  documents: z.array(poDocumentSchema).optional(),
});

type POFormValues = z.infer<typeof poFormSchema>;

export function CreatePurchaseOrderDialog({ trigger, preselectedBudgetHeadId }: { trigger?: React.ReactNode, preselectedBudgetHeadId?: string }) {
  const { addPurchaseOrder, currentUser, parties } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [popoverOpen, setPopoverOpen] = React.useState(false);
  
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);

  const budgetHeadsAndGrants = React.useMemo(() => {
    if (!parties) return [];
    return parties.filter(p => (p.type === 'Budget Head' || p.type === 'Grant') && (p.isActive !== false));
  }, [parties]);

  const filteredBudgets = React.useMemo(() => {
    if (!search) return budgetHeadsAndGrants;
    return budgetHeadsAndGrants.filter(b => 
        b.name.toLowerCase().includes(search.toLowerCase())
    );
  }, [budgetHeadsAndGrants, search]);

  const form = useForm<POFormValues>({
    resolver: zodResolver(poFormSchema),
    defaultValues: {
      budgetHeadId: preselectedBudgetHeadId || '',
      purpose: '',
      items: [{ id: uuidv4(), name: '', quantity: 1, weight: '', length: '', estimatedAmount: 0 }],
      documents: [],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'items',
  });
  
  const { fields: docFields, append: appendDoc, remove: removeDoc } = useFieldArray({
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

  const handleSave = async (status: 'Draft' | 'Submitted') => {
    const isValid = await form.trigger();
    if (!isValid) {
      toast({ variant: 'destructive', title: 'Invalid Form', description: 'Please check all fields and try again.' });
      return;
    }
    
    const data = form.getValues();
    try {
      await addPurchaseOrder({
        purpose: data.purpose,
        items: data.items,
        documents: data.documents || [],
      }, status, data.budgetHeadId);
      toast({ title: 'Success', description: `Purchase Order ${status === 'Draft' ? 'saved as draft' : 'submitted for approval'}.` });
      setOpen(false);
      form.reset({
        budgetHeadId: '',
        purpose: '',
        items: [{ id: uuidv4(), name: '', quantity: 1, weight: '', length: '', estimatedAmount: 0 }],
        documents: [],
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && currentUser) {
      Array.from(files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          appendDoc({
            id: `doc_${Date.now()}_${Math.random()}`,
            url: dataUrl,
            fileName: file.name,
            type: 'Requisition Order',
            stage: 'po',
            uploadedAt: new Date().toISOString(),
            uploadedBy: currentUser.uid,
          });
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
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera.' });
    }
  };

  const handleCapture = () => {
    if (videoRef.current && currentUser) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      
      appendDoc({
        id: `doc_${Date.now()}_${Math.random()}`,
        url: dataUrl,
        fileName: `camera-capture-${Date.now()}.jpg`,
        type: 'Requisition Order',
        stage: 'po',
        uploadedAt: new Date().toISOString(),
        uploadedBy: currentUser.uid,
      });

      stopCamera();
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
        setOpen(isOpen);
        if(!isOpen) stopCamera();
    }}>
      <DialogTrigger asChild>
        {trigger || <Button><PlusCircle className="mr-2 h-4 w-4" /> New Purchase Order</Button>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-8 bg-primary/5 rounded-t-2xl text-slate-900">
          <DialogTitle className="text-2xl font-black">Requisition Order Creator</DialogTitle>
          <DialogDescription className="font-medium text-slate-600">Prepare written requests and verify them for institutional submission.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={(e) => e.preventDefault()} className="p-8 space-y-6 pt-4 text-slate-900">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                    control={form.control}
                    name="budgetHeadId"
                    render={({ field }) => (
                        <FormItem className="flex flex-col">
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Fund Allocation*</FormLabel>
                            <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                                <PopoverTrigger asChild>
                                    <FormControl>
                                        <Button
                                            variant="outline"
                                            role="combobox"
                                            className={cn(
                                                "w-full justify-between h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner",
                                                !field.value && "text-muted-foreground"
                                            )}
                                        >
                                            {field.value
                                                ? budgetHeadsAndGrants.find(h => h.id === field.value)?.name
                                                : "Find allocation..."}
                                            <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </FormControl>
                                </PopoverTrigger>
                                <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-2xl shadow-2xl border-none">
                                    <Command>
                                        <CommandInput placeholder="Search budget heads..." onValueChange={setSearch} />
                                        <CommandList>
                                            <CommandEmpty>No funds identified.</CommandEmpty>
                                            <CommandGroup>
                                                {filteredBudgets.map((b) => (
                                                    <CommandItem
                                                        key={b.id}
                                                        value={b.name}
                                                        onSelect={() => {
                                                            field.onChange(b.id);
                                                            setPopoverOpen(false);
                                                        }}
                                                        className="font-bold cursor-pointer"
                                                    >
                                                        <Check className={cn("mr-2 h-4 w-4", b.id === field.value ? "opacity-100" : "opacity-0")} />
                                                        {b.name}
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>

            <FormField
              control={form.control}
              name="purpose"
              render={({ field }) => (
                  <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Requisition Purpose*</FormLabel>
                  <FormControl>
                      <Textarea placeholder="e.g., Replacement of classroom furniture..." {...field} className="rounded-2xl bg-muted/50 border-none shadow-inner p-4 font-bold" />
                  </FormControl>
                  <FormMessage />
                  </FormItem>
              )}
            />
            
            <div className="space-y-4">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Items & Specifications</Label>
              {fields.map((field, index) => (
                <div key={field.id} className="space-y-4 p-4 border-2 border-dashed rounded-2xl bg-muted/5 group">
                  <div className="flex items-end gap-2">
                    <FormField control={form.control} name={`items.${index}.name`} render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Item Name</FormLabel>
                        <FormControl><Input placeholder="e.g. Iron Rods" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-bold text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <Button type="button" variant="ghost" size="icon" className="rounded-full text-destructive hover:bg-destructive/10" onClick={() => remove(index)} disabled={fields.length <= 1}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <FormField control={form.control} name={`items.${index}.quantity`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Qty</FormLabel>
                        <FormControl><Input type="number" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-black text-center text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name={`items.${index}.weight`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Weight</FormLabel>
                        <FormControl><Input placeholder="e.g. 50kg" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-bold text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name={`items.${index}.length`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Length</FormLabel>
                        <FormControl><Input placeholder="e.g. 10m" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-bold text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name={`items.${index}.estimatedAmount`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Est. Amount</FormLabel>
                        <FormControl><Input type="number" {...field} className="h-10 rounded-xl bg-primary/5 border-none shadow-sm font-black text-right text-xs text-primary" /></FormControl>
                      </FormItem>
                    )} />
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="w-full h-10 rounded-xl border-2 border-dashed font-black text-[10px] uppercase tracking-widest text-muted-foreground hover:bg-primary/5 hover:text-primary transition-all" onClick={() => append({ id: uuidv4(), name: '', quantity: 1, weight: '', length: '', estimatedAmount: 0 })}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Line Item
              </Button>
            </div>

            <div className="space-y-2 border rounded-3xl p-6 bg-muted/20">
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Requisition Evidence (Scans)*</Label>
                <div className="flex gap-2 mb-4">
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Upload</Button>
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={handleCameraOpen}><Camera className="mr-2 h-4 w-4" /> Open Lens</Button>
                </div>
                <Input type="file" ref={fileInputRef} className="hidden" multiple accept="image/*,.pdf" onChange={handleFileChange} />
                <div className="grid grid-cols-4 gap-4">
                    {docFields.map((doc, index) => (
                        <div key={doc.id} className="relative group aspect-square rounded-2xl overflow-hidden border-2 border-primary/5 shadow-sm bg-white">
                            <Image src={doc.url} alt={doc.fileName} fill className="object-cover" />
                            <Button type="button" variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => removeDoc(index)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                    ))}
                </div>
            </div>

            {showCamera && (
                <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl">
                        <div className="flex justify-between items-center text-slate-900">
                            <h3 className="text-xl font-black">Lens Capture</h3>
                            <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full"><X className="h-5 w-5" /></Button>
                        </div>
                        <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
                        <div className="flex gap-3 pt-2">
                            <Button className="flex-1 h-12 rounded-2xl font-bold text-white bg-primary" onClick={handleCapture}>Snap Document</Button>
                            <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
                        </div>
                    </div>
                </div>
            )}

            <DialogFooter className="gap-3 pt-4 border-t">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
              <Button type="button" variant="outline" className="rounded-2xl font-black px-10 h-12 border-primary/20 text-primary hover:bg-primary/5 shadow-sm" onClick={form.handleSubmit(() => handleSave('Draft'))}>Save Draft</Button>
              <Button type="button" className="rounded-2xl font-black px-12 h-12 shadow-xl bg-primary text-white active:scale-95 transition-all" onClick={form.handleSubmit(() => handleSave('Submitted'))}>
                Submit for Audit
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
