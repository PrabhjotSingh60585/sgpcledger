'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useFieldArray } from 'react-hook-form';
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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFirestore } from '@/firebase';
import { PlusCircle, Trash2, Camera, Upload, Search, Check, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Advance, Party, AdvanceProof } from '@/lib/types';
import { AddPartyDialog } from '../parties/add-party-dialog';
import { useData } from '@/context/data-context';
import { v4 as uuidv4 } from 'uuid';
import { doc, writeBatch } from 'firebase/firestore';
import { Checkbox } from '../ui/checkbox';
import { Textarea } from '../ui/textarea';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../ui/command';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const advanceProofSchema = z.object({
  dataUrl: z.string(),
  fileType: z.string(),
  fileName: z.string(),
});

const advanceRequestItemSchema = z.object({
    amount: z.coerce.number().min(0.01, 'Amount must be greater than 0.'),
    budget: z.string().min(1, 'Please select a budget head.'),
    budgetHeadId: z.string().min(1, 'Budget head ID is missing.'),
    description: z.string().min(1, 'Description is required.'),
    availableBalance: z.number().optional(),
    underPrincipalApproval: z.boolean().optional(),
    underSgpcPermission: z.boolean().optional(),
    proofs: z.array(advanceProofSchema).optional(),
});

const advanceRequestFormSchema = z.object({
  date: z.string().min(1, 'A request date is required.'),
  bankAccountId: z.string().min(1, "Please select a bank account."),
  items: z.array(advanceRequestItemSchema).min(1, 'Please add at least one advance item.'),
});


type AdvanceRequestFormValues = z.infer<typeof advanceRequestFormSchema>;

interface AddAdvanceRequestDialogProps {
  trigger?: React.ReactNode;
  preselectedBudgetHeadId?: string;
}


export function AddAdvanceRequestDialog({ trigger, preselectedBudgetHeadId }: AddAdvanceRequestDialogProps) {
  const db = useFirestore();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const { parties, currentUser, bankDetails, currentBranchId } = useData();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [activeItemIndex, setActiveItemIndex] = React.useState<number | null>(null);
  const [popoverOpen, setPopoverOpen] = React.useState<Record<number, boolean>>({});


  const userBankDetails = React.useMemo(() => {
    if (!bankDetails || !currentBranchId) return [];
    return bankDetails;
  }, [bankDetails, currentBranchId]);

  const allBudgetHeadsAndGrants = React.useMemo(() => {
    if (!parties || !currentBranchId) return [];
    return parties
      .filter(p => (p.type === 'Budget Head' || p.type === 'Grant') && (p.isActive !== false))
      .sort((a,b) => a.name.localeCompare(b.name));
  }, [parties, currentBranchId]);
  
  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const getDefaultItems = React.useCallback(() => {
    if (preselectedBudgetHeadId) {
      const head = allBudgetHeadsAndGrants.find(h => h.id === preselectedBudgetHeadId);
      if (head) {
        return [{
          amount: 0,
          budget: head.name,
          budgetHeadId: head.id,
          description: '',
          availableBalance: (head.preapprovedAmount || 0) - (head.utilizedAmount || 0),
          underPrincipalApproval: false,
          underSgpcPermission: false,
          proofs: [],
        }];
      }
    }
    return [{ 
        amount: 0, 
        budget: '', 
        budgetHeadId: '', 
        description: '',
        underPrincipalApproval: false,
        underSgpcPermission: false,
        proofs: [],
    }];
  }, [preselectedBudgetHeadId, allBudgetHeadsAndGrants]);


  const form = useForm<AdvanceRequestFormValues>({
    resolver: zodResolver(advanceRequestFormSchema),
    defaultValues: {
      date: new Date().toISOString().split('T')[0],
      bankAccountId: '',
      items: getDefaultItems(),
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        date: new Date().toISOString().split('T')[0],
        bankAccountId: userBankDetails.length > 0 ? userBankDetails[0].id : '',
        items: getDefaultItems(),
      });
    } else {
        stopCamera();
    }
  }, [open, getDefaultItems, userBankDetails, form, stopCamera]);


  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: 'items',
  });
  
  const watchedItems = form.watch('items');

  React.useEffect(() => {
    watchedItems.forEach((item, index) => {
      if (item.amount <= 4000 && !item.underSgpcPermission) {
        if (item.underPrincipalApproval === false || item.underPrincipalApproval === undefined) {
           form.setValue(`items.${index}.underPrincipalApproval`, true, { shouldValidate: true });
        }
      }
    });
  }, [watchedItems, form]);


  async function onSubmit(data: AdvanceRequestFormValues) {
    if (!currentUser || !db || !currentBranchId) {
      toast({
        variant: 'destructive',
        title: 'Authentication Error',
        description: 'You must be logged in to request an advance.',
      });
      return;
    }
    
    try {
        const batch = writeBatch(db);
        const requestId = `req_${Date.now()}`;
        
        const dateWithTime = `${data.date}T00:00:00`;

        for (const item of data.items) {
          const newAdvanceId = uuidv4();
          const advanceRef = doc(db, 'users', currentBranchId, 'advances', newAdvanceId);
          
          const isSalary = item.budget.toLowerCase().includes('salary') || 
                           item.budget.toLowerCase().includes('staff advance') ||
                           item.description.toLowerCase().includes('salary') ||
                           item.description.toLowerCase().includes('staff advance');

          const newAdvance: Omit<Advance, 'adjustedAmount'> = {
            id: newAdvanceId,
            requestId: requestId,
            partyId: currentUser.uid,
            date: new Date(dateWithTime).toISOString(),
            budget: item.budget,
            description: item.description,
            budgetHeadId: item.budgetHeadId,
            amount: item.amount,
            status: 'Draft',
            userId: currentUser.uid,
            branchId: currentBranchId,
            bankAccountId: data.bankAccountId,
            type: isSalary ? 'salary_advance' : 'advance',
            underPrincipalApproval: item.underPrincipalApproval,
            underSgpcPermission: item.underSgpcPermission,
            proofs: item.proofs || [],
          };

          batch.set(advanceRef, newAdvance);
        }

        await batch.commit();

        toast({
            title: 'Advance Request Saved',
            description: `Your request with ${data.items.length} item(s) has been saved as a draft.`,
        });

        setOpen(false);
        form.reset();

    } catch (error) {
        console.error("Error adding advance request: ", error);
        toast({
            variant: 'destructive',
            title: 'Save Failed',
            description: 'Could not save your advance request draft. Please try again.',
        });
    }
  }

  const handleBudgetHeadChange = (value: string, index: number) => {
      const selectedHead = allBudgetHeadsAndGrants.find(h => h.id === value);
      if (selectedHead) {
          const balance = (selectedHead.preapprovedAmount || 0) - (selectedHead.utilizedAmount || 0);
          form.setValue(`items.${index}.budget`, selectedHead.name, { shouldValidate: true });
          form.setValue(`items.${index}.budgetHeadId`, selectedHead.id, { shouldValidate: true });
          form.setValue(`items.${index}.availableBalance`, balance);
          form.clearErrors(`items.${index}.amount`);
          setPopoverOpen(prev => ({ ...prev, [index]: false }));
      }
  };

  const handleCameraOpen = async (index: number) => {
      setActiveItemIndex(index);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        setShowCamera(true);
        setTimeout(() => {
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
        }, 100)
      } catch (error) {
        console.error("Error accessing camera:", error);
        toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera. Please check permissions.' });
      }
    };
    
   const handleCapture = () => {
    if (videoRef.current && activeItemIndex !== null) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      const fileName = `capture-${new Date().toISOString()}.jpg`;
      
      const currentItemValues = form.getValues(`items.${activeItemIndex}`);
      update(activeItemIndex, {
          ...currentItemValues,
          proofs: [...(currentItemValues.proofs || []), { dataUrl, fileType: 'image/jpeg', fileName }]
      });

      stopCamera();
      setActiveItemIndex(null);
    }
  };
  
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>, index: number) => {
    const files = event.target.files;
    if (files) {
      const currentItemValues = form.getValues(`items.${index}`);
      
      Array.from(files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
           const newProofs = [...(currentItemValues.proofs || []), { dataUrl, fileType: file.type, fileName: file.name }];
           update(index, {
                ...currentItemValues,
                proofs: newProofs
            });
        };
        reader.readAsDataURL(file);
      });
    }
  };
  
  const removeProof = (itemIndex: number, proofIndex: number) => {
      const currentItemValues = form.getValues(`items.${itemIndex}`);
      const updatedProofs = (currentItemValues.proofs || []).filter((_, i) => i !== proofIndex);
      update(itemIndex, { ...currentItemValues, proofs: updatedProofs });
  };


  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || <Button><PlusCircle className="mr-2 h-4 w-4" />Request Advance</Button>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-4xl max-h-[90svh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-8 bg-primary/5 border-b shrink-0">
          <DialogTitle className="text-2xl font-black">Request Institutional Advance</DialogTitle>
          <DialogDescription className="font-medium text-slate-600">Create a new advance requisition against a predefined budget head or grant.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-8 space-y-8 text-slate-900">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Request Date*</FormLabel>
                    <FormControl><Input type="date" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
                <FormField
                control={form.control}
                name="bankAccountId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Receiving Bank Account*</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                            <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900">
                                <SelectValue placeholder="Select a bank account" />
                            </SelectTrigger>
                        </FormControl>
                        <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                            {userBankDetails.map(detail => (
                                <SelectItem key={detail.id} value={detail.id} className='font-bold'>
                                    {detail.bankName} - {detail.accountNumber}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="space-y-6">
               <div className='flex items-center justify-between'>
                    <p className="text-xs font-black uppercase tracking-widest text-primary">Itemized Requirements</p>
                    <AddPartyDialog 
                        trigger={<Button type="button" variant="link" className='h-auto p-0 text-[10px] font-black uppercase text-primary tracking-widest hover:no-underline'>+ ADD NEW HEAD</Button>}
                        preselectedType='Budget Head'
                    />
                </div>
              {fields.map((field, index) => {
                  const itemError = form.formState.errors.items?.[index]?.amount;
                  const availableBalance = form.getValues(`items.${index}.availableBalance`);

                  return (
                    <div key={field.id} className="grid grid-cols-1 gap-6 rounded-[2rem] border-2 border-dashed p-6 bg-muted/5 relative group/item">
                        <div className="grid grid-cols-1 gap-6 sm:grid-cols-12 text-slate-900">
                           <FormField
                                control={form.control}
                                name={`items.${index}.budgetHeadId`}
                                render={({ field: formField }) => (
                                <FormItem className='sm:col-span-5'>
                                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Fund Allotment*</FormLabel>
                                    <Popover open={popoverOpen[index]} onOpenChange={(v) => setPopoverOpen(prev => ({ ...prev, [index]: v }))}>
                                        <PopoverTrigger asChild>
                                            <FormControl>
                                                <Button
                                                    variant="outline"
                                                    role="combobox"
                                                    className={cn(
                                                        "w-full justify-between h-11 rounded-2xl bg-white border-none shadow-sm font-bold text-slate-900",
                                                        !formField.value && "text-muted-foreground"
                                                    )}
                                                >
                                                    {formField.value
                                                        ? allBudgetHeadsAndGrants.find((h) => h.id === formField.value)?.name
                                                        : "Select allotment..."}
                                                    <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                                </Button>
                                            </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[400px] p-0 rounded-2xl shadow-2xl border-none">
                                            <Command>
                                                <CommandInput placeholder="Search heads & grants..." />
                                                <CommandList>
                                                    <CommandEmpty>No funds found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {allBudgetHeadsAndGrants.map((head) => (
                                                            <CommandItem
                                                                key={head.id}
                                                                value={head.name}
                                                                onSelect={() => handleBudgetHeadChange(head.id, index)}
                                                                className="cursor-pointer font-bold"
                                                            >
                                                                <Check className={cn("mr-2 h-4 w-4", head.id === formField.value ? "opacity-100" : "opacity-0")} />
                                                                <div className="flex flex-col">
                                                                    <span>{head.name}</span>
                                                                    <span className="text-[8px] font-black uppercase opacity-40">{head.type}</span>
                                                                </div>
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
                            <FormField
                                control={form.control}
                                name={`items.${index}.amount`}
                                render={({ field }) => (
                                <FormItem className="sm:col-span-3">
                                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Amount (INR)*</FormLabel>
                                    <FormControl>
                                    <Input type="number" placeholder="0" {...field} className="h-11 rounded-2xl bg-primary/5 border-none font-black text-primary text-lg" />
                                    </FormControl>
                                    {itemError ? <FormMessage /> : (
                                        availableBalance !== undefined && <p className='text-[10px] font-black uppercase text-muted-foreground pt-1 ml-1 opacity-60'>Cap: {currencyFormatter.format(availableBalance)}</p>
                                    )}
                                </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name={`items.${index}.description`}
                                render={({ field }) => (
                                <FormItem className='sm:col-span-3'>
                                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Internal Note*</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Explain the purpose..." {...field} className="h-11 min-h-[44px] rounded-2xl bg-white border-none shadow-sm font-medium p-3 resize-none text-xs text-slate-900" />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <div className="flex items-end sm:col-span-1 justify-end">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-9 w-9 rounded-full text-destructive hover:bg-destructive/10"
                                    onClick={() => remove(index)}
                                    disabled={fields.length <= 1}
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>

                         <div className='sm:col-span-12 space-y-3 pt-2 text-slate-900'>
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Evidence Archive (Optional)</Label>
                            <div className="flex gap-2">
                                <Button type="button" variant="outline" size="sm" className="h-9 rounded-xl font-bold bg-white" onClick={() => {
                                    setActiveItemIndex(index);
                                    fileInputRef.current?.click()
                                }}>
                                    <Upload className="mr-2 h-3.5 w-3.5" /> Upload Scans
                                </Button>
                                <Button type="button" variant="outline" size="sm" className="h-9 rounded-xl font-bold bg-white" onClick={() => handleCameraOpen(index)}>
                                    <Camera className="mr-2 h-3.5 w-3.5" /> Direct Lens
                                </Button>
                            </div>
                        </div>

                        {(fields[index].proofs?.length || 0) > 0 && (
                            <div className="mt-2 grid grid-cols-4 md:grid-cols-8 gap-4 sm:col-span-12">
                                {(fields[index].proofs || []).map((proof, proofIndex) => (
                                    <div key={proofIndex} className="relative group aspect-square rounded-2xl overflow-hidden border-2 border-primary/5 shadow-sm">
                                        <Image src={proof.dataUrl} alt={`Proof ${proofIndex + 1}`} fill className="object-cover group-hover:scale-110 transition-transform duration-500" />
                                        <Button
                                            type="button"
                                            variant="destructive"
                                            size="icon"
                                            className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                                            onClick={() => removeProof(index, proofIndex)}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="flex items-center space-x-8 pt-4 border-t border-muted/50 sm:col-span-12">
                            <FormField
                                control={form.control}
                                name={`items.${index}.underPrincipalApproval`}
                                render={({ field }) => (
                                    <FormItem className="flex flex-row items-center space-x-2.5 space-y-0">
                                        <FormControl>
                                            <Checkbox 
                                                checked={field.value} 
                                                onCheckedChange={field.onChange}
                                                disabled={watchedItems[index].amount <= 4000}
                                                className="h-5 w-5 rounded-md"
                                            />
                                        </FormControl>
                                        <FormLabel className="text-xs font-black text-slate-700 cursor-pointer">
                                            Under Principal Rights
                                        </FormLabel>
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name={`items.${index}.underSgpcPermission`}
                                render={({ field }) => (
                                    <FormItem className="flex flex-row items-center space-x-2.5 space-y-0">
                                        <FormControl>
                                            <Checkbox 
                                                checked={field.value} 
                                                onCheckedChange={(checked) => {
                                                    field.onChange(checked);
                                                    if (checked) {
                                                        form.setValue(`items.${index}.underPrincipalApproval`, false);
                                                    }
                                                }}
                                                className="h-5 w-5 rounded-md"
                                            />
                                        </FormControl>
                                        <FormLabel className="text-xs font-black text-indigo-700 cursor-pointer">
                                            S.G.P.C. Special Permission
                                        </FormLabel>
                                    </FormItem>
                                )}
                            />
                        </div>
                    </div>
                  )
              })}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full h-12 rounded-2xl border-2 border-dashed font-black text-[10px] uppercase tracking-widest text-muted-foreground hover:bg-primary/5 hover:text-primary transition-all"
              onClick={() => append({ 
                  amount: 0, budget: '', budgetHeadId: '', description: '', 
                  underPrincipalApproval: false, underSgpcPermission: false, proofs: [],
                })}
            >
              <PlusCircle className="mr-2 h-4 w-4" />
              Add Another Line Item
            </Button>

            <DialogFooter className="gap-3 pt-6 border-t">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
              <Button type="submit" className="rounded-2xl font-black px-12 h-12 shadow-xl active:scale-95 transition-all bg-primary text-white">Save as Draft</Button>
            </DialogFooter>
          </form>
        </Form>

        {showCamera && (
            <div className='fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm'>
                <div className='bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl'>
                    <div className="flex justify-between items-center text-slate-900">
                        <h3 className="text-xl font-black">Lens Capture</h3>
                        <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full"><X className="h-5 w-5" /></Button>
                    </div>
                    <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
                    <div className='flex gap-3 pt-2'>
                        <Button className="flex-1 h-12 rounded-2xl font-bold" onClick={handleCapture}>Snap Artifact</Button>
                        <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
                    </div>
                </div>
            </div>
        )}
        <input 
            type="file" 
            ref={fileInputRef}
            className="hidden"
            multiple
            accept="image/*"
            onChange={(e) => activeItemIndex !== null && handleFileChange(e, activeItemIndex)}
        />
      </DialogContent>
    </Dialog>
  );
}