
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
import { formatSecurityKey } from '@/lib/purchase-security-key';
import { PurchaseOrder } from '@/lib/types';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { sendPOIndentCreatedNotificationAction } from '@/app/actions';
import { Checkbox } from '@/components/ui/checkbox';
import { uploadPurchaseDocument } from '@/lib/purchase-document-storage';
import { PlusCircle, Trash2, Upload, Camera, X, Search, Check, Edit3, CheckCircle2, Copy, KeyRound, Loader2 } from 'lucide-react';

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
  fileType: z.string().optional(),
});

const poFormSchema = z.object({
  budgetHeadId: z.string().min(1, 'Please select or enter a budget head.'),
  purpose: z.string().min(1, 'Purpose is required.'),
  items: z.array(poItemSchema).min(1, 'At least one item is required.'),
  documents: z.array(poDocumentSchema).min(1, 'Upload the completed purchase order form.'),
});

type POFormValues = z.infer<typeof poFormSchema>;
type RequisitionOcrResult = {
  orderNumber?: string;
  orderDate?: string;
  applicantName?: string;
  purpose?: string;
  budgetHead?: string;
  items: Array<{
    namePunjabi?: string;
    nameEnglish?: string;
    quantity?: number | null;
    unit?: string;
    specifications?: string;
    estimatedAmount?: number | null;
  }>;
  totalAmount?: number | null;
};

export function CreatePurchaseOrderDialog({ 
  trigger, 
  preselectedBudgetHeadId,
  preselectedBudgetName,
}: { 
  trigger?: React.ReactNode;
  preselectedBudgetHeadId?: string;
  preselectedBudgetName?: string;
}) {
  const { addPurchaseOrder, currentUser, currentBranchId, parties, fiscalBudgets } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [popoverOpen, setPopoverOpen] = React.useState(false);
  const [isManualBudget, setIsManualBudget] = React.useState(false);

  
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [createdKeyInfo, setCreatedKeyInfo] = React.useState<{ key: string; poId: string } | null>(null);

  const budgetHeadsAndGrants = React.useMemo(() => {
    const list: Array<{ id: string; name: string; category?: string }> = [];
    const seenNames = new Set<string>();

    if (parties) {
      parties
        .filter(p => (p.type === 'Budget Head' || p.type === 'Grant' || p.nature === 'Expense') && (p.isActive !== false))
        .forEach(p => {
          const key = p.name.toLowerCase().trim();
          if (!seenNames.has(key)) {
            seenNames.add(key);
            list.push({ id: p.id, name: p.name, category: p.type || 'Party' });
          }
        });
    }

    if (fiscalBudgets) {
      fiscalBudgets.forEach(b => {
        const bName = b.budgetHeadName || (b as any).budgetHead || (b as any).name;
        if (bName) {
          const key = bName.toLowerCase().trim();
          if (!seenNames.has(key)) {
            seenNames.add(key);
            list.push({ id: bName, name: bName, category: 'Fiscal Budget' });
          }
        }
      });
    }

    return list;
  }, [parties, fiscalBudgets]);

  const filteredBudgets = React.useMemo(() => {
    if (!search || !search.trim()) return budgetHeadsAndGrants;
    const q = search.toLowerCase().trim();
    return budgetHeadsAndGrants.filter(b => 
        b.name.toLowerCase().includes(q)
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

  const selectedBudgetName = React.useMemo(() => {
    const val = form.watch('budgetHeadId');
    if (!val) return '';
    const found = budgetHeadsAndGrants.find(h => h.id === val);
    if (found) return found.name;
    if (preselectedBudgetName && (val === preselectedBudgetHeadId || val === preselectedBudgetName)) return preselectedBudgetName;
    return val;
  }, [form.watch('budgetHeadId'), budgetHeadsAndGrants, preselectedBudgetName, preselectedBudgetHeadId]);

  // Keep form in sync when dialog opens with a preselected budget
  React.useEffect(() => {
    if (open) {
      if (preselectedBudgetHeadId) {
        form.setValue('budgetHeadId', preselectedBudgetHeadId);
      }
    } else {
      setIsManualBudget(false);
    }
  }, [open, preselectedBudgetHeadId, form]);

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'items',
  });
  
  const { fields: docFields, remove: removeDoc } = useFieldArray({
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

  const processRequisitionDocument = async (dataUrl: string, fileName: string, fileType: string) => {
    if (!currentUser) throw new Error('Sign in again before uploading the purchase order form.');
    const type = fileType || 'image/jpeg';
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(type)) throw new Error('Upload the purchase order form as a PDF, JPEG, or PNG.');
    const storageUrl = await uploadPurchaseDocument(dataUrl, type, currentBranchId || currentUser.uid, currentUser.uid);
    form.setValue('documents', [{ id: 'doc_' + Date.now(), url: storageUrl, fileName, type: 'Requisition Order', stage: 'po', uploadedAt: new Date().toISOString(), uploadedBy: currentUser.uid, fileType: type }], { shouldValidate: true, shouldDirty: true });
    toast({ title: 'Order Form Attached', description: 'Enter the purpose, budget head, items, quantities, and estimates in the form.' });
  };

  const handleSave = async (status: 'Draft' | 'Submitted') => {
    if (!form.getValues('documents')?.length) {
      toast({ variant: 'destructive', title: 'Order Form Required', description: 'Upload the completed purchase order form before saving.' });
      return;
    }

    const isValid = await form.trigger();
    if (!isValid) {
      toast({ variant: 'destructive', title: 'Invalid Form', description: 'Please check all fields and try again.' });
      return;
    }
    
    const data = form.getValues();
    try {
      const res = await addPurchaseOrder({
        purpose: data.purpose,
        items: data.items,
        documents: data.documents || [],
      }, status === 'Submitted' ? 'With Branch Manager' : 'Draft', data.budgetHeadId);
      const generatedKey = res?.physicalVerificationKey;
      if (status !== 'Draft') {
        const totalEst = (data.items || []).reduce((sum, item) => sum + (Number(item.estimatedAmount) || 0), 0);
        sendPOIndentCreatedNotificationAction({
          poNumber: `PO-${Date.now().toString().slice(-6)}`,
          vendorName: data.purpose || 'Institutional Vendor',
          estimatedTotal: totalEst,
          itemsCount: (data.items || []).length,
          createdBy: (currentUser as any)?.displayName || currentUser?.email || 'Store Incharge',
        }).catch(err => console.warn('[PO Indent Created Notice]:', err));
      }
      toast({ 
        title: status === 'Draft' ? 'Draft Saved' : 'Requisition Order Submitted!', 
        description: generatedKey 
          ? `Physical Verification Security Key: ${generatedKey}. Please record this 8-digit key on physical bills.`
          : `Purchase Order ${status === 'Draft' ? 'saved as draft' : 'submitted for approval'}.`
      });
      if (generatedKey) {
        setCreatedKeyInfo({ key: generatedKey, poId: res?.id || '' });
      } else {
        setOpen(false);
      }
      form.reset({
        budgetHeadId: '',
        purpose: '',
        items: [{ id: uuidv4(), name: '', quantity: 1, weight: '', length: '', estimatedAmount: 0 }],
        documents: [],
      });
      setIsManualBudget(false);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      toast({ variant: 'destructive', title: 'File Too Large', description: 'Order form must be 6 MB or smaller.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = async (e) => {
      const dataUrl = e.target?.result;
      if (typeof dataUrl !== 'string') {
        toast({ variant: 'destructive', title: 'Upload Failed', description: 'Could not read the selected order form.' });
        return;
      }
      await processRequisitionDocument(dataUrl, file.name, file.type);
    };
    reader.onerror = () => toast({ variant: 'destructive', title: 'Upload Failed', description: 'Could not read the selected order form.' });
    reader.readAsDataURL(file);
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
      
      stopCamera();
      void processRequisitionDocument(dataUrl, `camera-capture-${Date.now()}.jpg`, 'image/jpeg');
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
        {createdKeyInfo ? (
          <div className="p-8 text-center space-y-6 bg-white rounded-[2rem]">
            <div className="h-16 w-16 mx-auto rounded-3xl bg-amber-500/10 text-amber-700 flex items-center justify-center border border-amber-300 shadow-inner">
              <KeyRound className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Requisition Initialized!</h3>
              <p className="text-xs text-slate-500 font-medium">Order submitted to Branch for approval and 3-member committee assignment.</p>
            </div>
            <div className="p-6 bg-amber-50 rounded-2xl border-2 border-dashed border-amber-300 space-y-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-800">MANDATORY 8-DIGIT SECURITY KEY</span>
              <p className="font-mono text-4xl font-black tracking-widest text-amber-950">{formatSecurityKey(createdKeyInfo.key)}</p>
              <p className="text-xs text-amber-800 font-medium max-w-md mx-auto pt-2">
                CRITICAL INSTITUTIONAL RULE: You MUST write or stamp this exact 8-digit key on all physical bills, receipts, and store vouchers. Uploads without this matching key will be rejected.
              </p>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <Button
                variant="outline"
                className="rounded-xl font-bold gap-1.5"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    navigator.clipboard.writeText(createdKeyInfo.key);
                    toast({ title: 'Key Copied!', description: `Key ${createdKeyInfo.key} copied to clipboard.` });
                  }
                }}
              >
                <Copy className="h-4 w-4" /> Copy Key
              </Button>
              <Button
                className="bg-primary hover:bg-primary/90 text-white font-bold rounded-xl px-8 shadow-md"
                onClick={() => {
                  setCreatedKeyInfo(null);
                  setOpen(false);
                }}
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <>
            <DialogHeader className="p-8 bg-primary/5 rounded-t-2xl text-slate-900">
          <DialogTitle className="text-2xl font-black">Requisition Order Creator</DialogTitle>
          <DialogDescription className="font-medium text-slate-600">Prepare written requests and verify them for institutional submission.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={(e) => e.preventDefault()} className="p-8 space-y-6 pt-4 text-slate-900">
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Fund Allocation / Budget Head*</Label>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                            const next = !isManualBudget;
                            setIsManualBudget(next);
                            if (next && search.trim() && !form.getValues('budgetHeadId')) {
                                form.setValue('budgetHeadId', search.trim());
                            }
                        }}
                        className="h-6 text-[10px] font-bold text-primary hover:bg-primary/10 px-2 rounded-lg"
                    >
                        <Edit3 className="h-3 w-3 mr-1" />
                        {isManualBudget ? 'Select from Registered Funds' : 'Type Custom Budget Head'}
                    </Button>
                </div>

                <FormField
                    control={form.control}
                    name="budgetHeadId"
                    render={({ field }) => (
                        <FormItem className="flex flex-col">
                            {isManualBudget ? (
                                <FormControl>
                                    <div className="relative flex items-center">
                                        <Input
                                            placeholder="Type custom budget head (e.g. PRIVATE SECURITY EXP, Lab Repairs)..."
                                            value={field.value}
                                            onChange={(e) => field.onChange(e.target.value)}
                                            className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner pr-10"
                                            autoFocus
                                        />
                                        {field.value && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => field.onChange('')}
                                                className="absolute right-2 h-7 w-7 text-muted-foreground hover:text-foreground"
                                            >
                                                <X className="h-3.5 w-3.5" />
                                            </Button>
                                        )}
                                    </div>
                                </FormControl>
                            ) : (
                                <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                                    <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                                variant="outline"
                                                role="combobox"
                                                className={cn(
                                                    "w-full justify-between h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-left",
                                                    !field.value && "text-muted-foreground"
                                                )}
                                            >
                                                <span className="truncate">{selectedBudgetName || "Find allocation or enter custom head..."}</span>
                                                <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-2xl shadow-2xl border-none" align="start">
                                        <Command shouldFilter={false}>
                                            <CommandInput 
                                                placeholder="Search budget heads or type custom..." 
                                                value={search}
                                                onValueChange={setSearch} 
                                            />
                                            <CommandList>
                                                {search.trim().length > 0 && (
                                                    <div className="p-2 border-b border-slate-100 dark:border-slate-800">
                                                        <button
                                                            type="button"
                                                            onMouseDown={(e) => {
                                                                e.preventDefault();
                                                                const val = search.trim();
                                                                field.onChange(val);
                                                                setIsManualBudget(true);
                                                                setPopoverOpen(false);
                                                            }}
                                                            className="w-full flex items-center gap-2 p-2.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-xs font-black text-left transition-colors cursor-pointer"
                                                        >
                                                            <PlusCircle className="h-4 w-4 shrink-0" />
                                                            <span className="truncate">Use &ldquo;{search.trim()}&rdquo; as Custom Budget Head</span>
                                                        </button>
                                                    </div>
                                                )}
                                                {filteredBudgets.length === 0 && search.trim().length === 0 && (
                                                    <CommandEmpty>
                                                        <div className="p-4 text-center">
                                                            <p className="text-xs text-muted-foreground font-semibold">No registered funds identified.</p>
                                                        </div>
                                                    </CommandEmpty>
                                                )}
                                                {filteredBudgets.length > 0 && (
                                                    <CommandGroup heading="Registered Funds &amp; Heads">
                                                        {filteredBudgets.map((b) => (
                                                            <CommandItem
                                                                key={b.id}
                                                                value={b.name}
                                                                onSelect={() => {
                                                                    field.onChange(b.id);
                                                                    setIsManualBudget(false);
                                                                    setPopoverOpen(false);
                                                                }}
                                                                className="font-bold cursor-pointer flex items-center justify-between"
                                                            >
                                                                <div className="flex items-center">
                                                                    <Check className={cn("mr-2 h-4 w-4", (b.id === field.value || b.name === field.value) ? "opacity-100" : "opacity-0")} />
                                                                    <span>{b.name}</span>
                                                                </div>
                                                                {b.category && <span className="text-[9px] text-muted-foreground font-bold uppercase tracking-wider">{b.category}</span>}
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                )}
                                                <div className="p-2 border-t border-slate-100 dark:border-slate-800">
                                                    <button
                                                        type="button"
                                                        onMouseDown={(e) => {
                                                            e.preventDefault();
                                                            setIsManualBudget(true);
                                                            if (search.trim()) field.onChange(search.trim());
                                                            setPopoverOpen(false);
                                                        }}
                                                        className="w-full flex items-center gap-2 p-2 rounded-xl text-primary hover:bg-primary/5 text-xs font-bold text-left transition-colors cursor-pointer"
                                                    >
                                                        <Edit3 className="h-3.5 w-3.5" />
                                                        <span>+ Type Custom Budget Manually</span>
                                                    </button>
                                                </div>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            )}
                            <FormMessage />
                        </FormItem>
                    )}
                />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Requisition Purpose / Description*</Label>
              </div>

              <FormField
                control={form.control}
                name="purpose"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Textarea 
                        placeholder="e.g., Replacement of classroom furniture for Senior Wing; or Langar grocery supply: wheat flour, ghee, sugar..." 
                        {...field} 
                        className="rounded-2xl bg-muted/50 border-none shadow-inner p-4 font-bold" 
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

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

            <div className="space-y-3 border rounded-3xl p-6 bg-muted/20">
                <div>
                  <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Supporting Purchase Order Form</Label>
                  <p className="text-xs text-slate-600 mt-1">Attach the completed form for the audit trail, then enter the purpose and each line item manually.</p>
                </div>
                <div className="flex gap-2 mb-4">
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Upload</Button>
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={handleCameraOpen}><Camera className="mr-2 h-4 w-4" /> Open Lens</Button>
                </div>
                <Input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf" onChange={handleFileChange} />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {docFields.map((doc, index) => (
                        <div key={doc.id} className="relative group aspect-square rounded-2xl overflow-hidden border-2 border-primary/5 shadow-sm bg-white">
                            {doc.url.startsWith('data:image/') ? (
                              <Image src={doc.url} alt={doc.fileName} fill className="object-cover" />
                            ) : (
                              <div className="h-full flex flex-col items-center justify-center gap-2 p-3 text-center text-slate-600">
                                <span className="text-2xl font-black">PDF</span>
                                <span className="text-[10px] break-all">{doc.fileName}</span>
                              </div>
                            )}
                            <Button
                              type="button"
                              variant="destructive"
                              size="icon"
                              className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={() => {
                                removeDoc(index);
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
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
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
