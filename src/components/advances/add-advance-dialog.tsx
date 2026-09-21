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
import { PlusCircle, Trash2, Camera, Upload, Search, Check } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Advance, Party, AdvanceProof } from '@/lib/types';
import { AddPartyDialog } from '../parties/add-party-dialog';
import { useData } from '@/context/data-context';
import { v4 as uuidv4 } from 'uuid';
import { setDoc, doc, writeBatch } from 'firebase/firestore';
import { Checkbox } from '../ui/checkbox';
import { Textarea } from '../ui/textarea';
import Image from 'next/image';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../ui/command';
import { cn } from '@/lib/utils';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const advanceProofSchema = z.object({
  dataUrl: z.string(),
  fileType: z.string(),
  fileName: z.string().optional(),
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

interface AddAdvanceDialogProps {
  trigger?: React.ReactNode;
  preselectedBudgetHeadId?: string;
}


export function AddAdvanceDialog({ trigger, preselectedBudgetHeadId }: AddAdvanceDialogProps) {
  const db = useFirestore();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const { parties, currentUser, bankDetails, currentBranchId } = useData();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [activeItemIndex, setActiveItemIndex] = React.useState<number | null>(null);
  const [search, setSearch] = React.useState('');
  const [popoverOpen, setPopoverOpen] = React.useState(false);


  const userBankDetails = React.useMemo(() => {
    if (!bankDetails || !currentUser) return [];
    return bankDetails.filter(bd => bd.userId === currentUser.uid);
  }, [bankDetails, currentUser]);

  const budgetHeadsAndGrants = React.useMemo(() => {
      if (!parties || !currentUser) return [];
      return parties.filter(p => (p.type === 'Budget Head' || p.type === 'Grant') && p.userId === currentUser.uid);
  }, [parties, currentUser]);
  
  const filteredBudgetHeads = React.useMemo(() => {
    return budgetHeadsAndGrants.filter(head => 
      head.name.toLowerCase().includes(search.toLowerCase())
    );
  }, [budgetHeadsAndGrants, search]);

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const getDefaultItems = React.useCallback(() => {
    if (preselectedBudgetHeadId) {
      const head = budgetHeadsAndGrants.find(h => h.id === preselectedBudgetHeadId);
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
  }, [preselectedBudgetHeadId, budgetHeadsAndGrants]);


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
      if (item.amount <= 4000) {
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
            underPrincipalApproval: item.underPrincipalApproval,
            underSgpcPermission: item.underSgpcPermission,
            proofs: (item.proofs || []).map((p: any) => ({
              dataUrl: p.dataUrl,
              fileType: p.fileType,
              fileName: p.fileName || 'upload.jpg',
            })),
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
      const selectedHead = budgetHeadsAndGrants.find(h => h.id === value);
      if (selectedHead) {
          const balance = (selectedHead.preapprovedAmount || 0) - (selectedHead.utilizedAmount || 0);
          form.setValue(`items.${index}.budget`, selectedHead.name);
          form.setValue(`items.${index}.budgetHeadId`, selectedHead.id);
          form.setValue(`items.${index}.availableBalance`, balance);
          form.clearErrors(`items.${index}.amount`);
          setPopoverOpen(false);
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
      
      const currentItemValues = form.getValues(`items.${activeItemIndex}`);
      update(activeItemIndex, {
          ...currentItemValues,
          proofs: [...(currentItemValues.proofs || []), { dataUrl, fileType: 'image/jpeg', fileName: 'captured_photo.jpg' }]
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
      <DialogContent className="sm:max-w-4xl max-h-[90svh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Request New Advance(s)</DialogTitle>
          <DialogDescription>Create a new advance request against a predefined budget head or grant.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date</FormLabel>
                    <FormControl><Input type="date" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
                <FormField
                control={form.control}
                name="bankAccountId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Deposit to Account</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                            <SelectTrigger>
                                <SelectValue placeholder="Select a bank account" />
                            </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                            {userBankDetails.map(detail => (
                                <SelectItem key={detail.id} value={detail.id}>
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

            <div className="space-y-2">
               <div className='flex items-center justify-between'>
                    <p className="text-sm font-medium">Budget Items</p>
                    <AddPartyDialog 
                        trigger={<Button type="button" variant="link" className='h-auto p-0 text-sm'>Add New Head/Grant</Button>}
                        preselectedType='Budget Head'
                    />
                </div>
              {fields.map((field, index) => {
                  const itemError = form.formState.errors.items?.[index]?.amount;
                  const availableBalance = form.getValues(`items.${index}.availableBalance`);
                  const amount = form.watch(`items.${index}.amount`);

                  return (
                    <div
                    key={field.id}
                    className="grid grid-cols-1 gap-4 rounded-md border p-4"
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                           <FormField
                                control={form.control}
                                name={`items.${index}.budgetHeadId`}
                                render={({ field: formField }) => (
                                <FormItem className='sm:col-span-5'>
                                    <FormLabel>Budget/Grant</FormLabel>
                                    <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                                        <PopoverTrigger asChild>
                                        <FormControl>
                                            <Button
                                            variant="outline"
                                            role="combobox"
                                            className={cn(
                                                "w-full justify-between",
                                                !formField.value && "text-muted-foreground"
                                            )}
                                            >
                                            {formField.value
                                                ? budgetHeadsAndGrants.find(
                                                    (head) => head.id === formField.value
                                                )?.name
                                                : "Select a budget or grant"}
                                            <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                            </Button>
                                        </FormControl>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                                            <Command>
                                                <CommandInput placeholder="Search budget..." className="h-9" onValueChange={setSearch} />
                                                <CommandList>
                                                    <CommandEmpty>No budget found.</CommandEmpty>
                                                    <CommandGroup>
                                                        {filteredBudgetHeads.map((head) => (
                                                        <CommandItem
                                                            value={head.id}
                                                            key={head.id}
                                                            onSelect={() => handleBudgetHeadChange(head.id, index)}
                                                        >
                                                            {head.name}
                                                            <Check
                                                                className={cn(
                                                                    "ml-auto h-4 w-4",
                                                                    head.id === formField.value
                                                                    ? "opacity-100"
                                                                    : "opacity-0"
                                                                )}
                                                            />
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
                                    <FormLabel>Amount (INR)</FormLabel>
                                    <FormControl>
                                    <Input type="number" placeholder="e.g., 5000" {...field} />
                                    </FormControl>
                                    {itemError ? <FormMessage /> : (
                                        availableBalance !== undefined && <p className='text-xs text-muted-foreground pt-1'>Balance: {currencyFormatter.format(availableBalance)}</p>
                                    )}
                                </FormItem>
                                )}
                            />
                             <FormField
                                control={form.control}
                                name={`items.${index}.description`}
                                render={({ field }) => (
                                <FormItem className='sm:col-span-3'>
                                    <FormLabel>Description</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Purpose of this advance item" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <div className="flex items-end sm:col-span-1">
                                <Button
                                type="button"
                                variant="destructive"
                                size="icon"
                                onClick={() => remove(index)}
                                disabled={fields.length <= 1}
                                >
                                <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>

                         <div className='sm:col-span-12 space-y-2'>
                            <FormLabel>Attach Proof</FormLabel>
                            <div className="flex gap-2">
                                <Button type="button" variant="outline" size="sm" onClick={() => {
                                    setActiveItemIndex(index);
                                    fileInputRef.current?.click()
                                }}>
                                    <Upload className="mr-2 h-4 w-4" /> Upload Files
                                </Button>
                                <Button type="button" variant="outline" size="sm" onClick={() => handleCameraOpen(index)}>
                                    <Camera className="mr-2 h-4 w-4" /> Open Camera
                                </Button>
                            </div>
                        </div>

                        {(fields[index].proofs?.length || 0) > 0 && (
                            <div className="mt-2 grid grid-cols-4 md:grid-cols-8 gap-4 sm:col-span-12">
                                {(fields[index].proofs || []).map((proof, proofIndex) => (
                                    <div key={proofIndex} className="relative group space-y-2">
                                        <Image src={proof.dataUrl} alt={`Proof ${proofIndex + 1}`} width={100} height={100} className="rounded-md object-cover w-full aspect-square" />
                                        <Button
                                            type="button"
                                            variant="destructive"
                                            size="icon"
                                            className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100"
                                            onClick={() => removeProof(index, proofIndex)}
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="flex items-center space-x-6 pt-2 sm:col-span-12">
                            <FormField
                                control={form.control}
                                name={`items.${index}.underPrincipalApproval`}
                                render={({ field }) => (
                                    <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                                        <FormControl>
                                            <Checkbox 
                                                checked={field.value} 
                                                onCheckedChange={field.onChange}
                                                disabled={amount <= 4000}
                                            />
                                        </FormControl>
                                        <FormLabel className="font-normal leading-none">
                                            Under Principal Approval
                                        </FormLabel>
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name={`items.${index}.underSgpcPermission`}
                                render={({ field }) => (
                                    <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                                        <FormControl>
                                            <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                                        </FormControl>
                                        <FormLabel className="font-normal leading-none">
                                            Under SGPC Permission
                                        </FormLabel>
                                    </FormItem>
                                )}
                            />
                        </div>
                    </div>
                  )
              })}
            </div>
             {showCamera && (
                <div className='fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-4'>
                    <div className='bg-background p-4 rounded-lg space-y-2 w-full max-w-md'>
                        <video ref={videoRef} className="w-full aspect-video rounded-md bg-muted" autoPlay muted playsInline />
                        <div className='flex gap-2'>
                            <Button type="button" onClick={handleCapture}>Capture Image</Button>
                            <Button type="button" variant="ghost" onClick={stopCamera}>Close Camera</Button>
                        </div>
                    </div>
                </div>
            )}
             <Input 
                type="file" 
                ref={fileInputRef}
                className="hidden"
                multiple
                accept="image/*"
                onChange={(e) => activeItemIndex !== null && handleFileChange(e, activeItemIndex)}
            />

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => append({ 
                  amount: 0, 
                  budget: '', 
                  budgetHeadId: '', 
                  description: '', 
                  underPrincipalApproval: false,
                  underSgpcPermission: false,
                  proofs: [],
                })}
            >
              <PlusCircle className="mr-2 h-4 w-4" />
              Add Another Item
            </Button>
            {form.formState.errors.items && typeof form.formState.errors.items === 'object' && 'message' in form.formState.errors.items && (
                 <p className="text-sm font-medium text-destructive">{form.formState.errors.items.message}</p>
            )}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save as Draft</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
