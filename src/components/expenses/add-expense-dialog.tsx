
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
  FormDescription,
} from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectGroup,
  SelectLabel,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Camera, PlusCircle, Trash2, Upload } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import Image from 'next/image';
import { AddPartyDialog } from '../parties/add-party-dialog';
import { useUser } from '@/firebase';
import { useData } from '@/context/data-context';
import { Checkbox } from '../ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { X } from 'lucide-react';

const expenseItemSchema = z.object({
    date: z.string().min(1, 'An expense date is required.'),
    partyId: z.string().min(1, 'Please select a party or budget head.'),
    amount: z.coerce.number().min(0.01, 'Amount must be greater than 0.'),
    description: z.string().min(1, 'Please enter a description.'),
    bills: z.array(z.object({
        dataUrl: z.string(),
        fileType: z.string(),
        status: z.enum(['Pending', 'Passed', 'Rejected']),
    })).optional(),
});

const expenseFormSchema = z.object({
  paymentMode: z.enum(['Bank', 'Cash', 'To be Paid', 'Cheque']),
  billStatus: z.enum(['Passed Bill', 'Unpassed Bill']),
  bankAccountId: z.string().optional(),
  items: z.array(expenseItemSchema).min(1, 'You must add at least one expense item.'),
  autoAdjust: z.boolean().default(true).optional(),
}).refine(data => {
    if (data.paymentMode === 'Bank' || data.paymentMode === 'Cheque') {
        return !!data.bankAccountId;
    }
    return true;
}, {
    message: "Bank account is required for bank/cheque payments.",
    path: ["bankAccountId"],
});

type ExpenseFormValues = z.infer<typeof expenseFormSchema>;

export function AddExpenseDialog() {
  const { user: currentUser } = useUser();
  const { addExpense, addCheque, parties, currentUserRole, bankDetails } = useData();
  const { toast } = useToast();
  
  const [open, setOpen] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [activeItemIndex, setActiveItemIndex] = React.useState<number | null>(null);
  
  const relevantParties = React.useMemo(() => {
    return parties.filter(p => p.type !== 'Budget Head' && (currentUserRole === 'admin' || p.userId === currentUser?.uid));
  }, [parties, currentUserRole, currentUser]);
  
  const budgetHeads = React.useMemo(() => {
    return parties.filter(p => p.type === 'Budget Head' && (currentUserRole === 'admin' || p.userId === currentUser?.uid));
  }, [parties, currentUserRole, currentUser]);
   
  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      paymentMode: 'Bank',
      billStatus: 'Passed Bill',
      autoAdjust: true,
      items: [{
          date: new Date().toISOString().split('T')[0],
          partyId: '',
          amount: 0,
          description: '',
          bills: [],
      }]
    },
  });

  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const paymentMode = form.watch('paymentMode');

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
        toast({ variant: 'destructive', title: 'Camera Error' });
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
          bills: [...(currentItemValues.bills || []), { dataUrl, fileType: 'image/jpeg', status: 'Pending'}]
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
           const newBills = [...(currentItemValues.bills || []), { dataUrl, fileType: file.type, status: 'Pending' as const }];
           update(index, { ...currentItemValues, bills: newBills });
        };
        reader.readAsDataURL(file);
      });
    }
  };
  
  const removeBill = (itemIndex: number, billIndex: number) => {
      const currentItemValues = form.getValues(`items.${itemIndex}`);
      const updatedBills = (currentItemValues.bills || []).filter((_, i) => i !== billIndex);
      update(itemIndex, { ...currentItemValues, bills: updatedBills });
  };


  async function onSubmit(data: ExpenseFormValues) {
    if (!currentUser?.uid) return;
    
    let totalAmount = 0;
    const allParties = [...relevantParties, ...budgetHeads];
    
    for (const item of data.items) {
        const party = allParties.find(p => p.id === item.partyId);
        const dateWithTime = `${item.date}T00:00:00`;
        await addExpense({
            partyId: item.partyId,
            date: new Date(dateWithTime).toISOString(),
            amount: item.amount,
            description: item.description,
            billIds: item.bills as any,
            paymentMode: data.paymentMode === 'Cheque' ? 'Bank' : data.paymentMode,
            billStatus: data.billStatus,
            bankAccountId: data.bankAccountId || null,
            autoAdjust: data.autoAdjust,
        }, party || null);

        if (data.paymentMode === 'Cheque') {
          const bank = bankDetails?.find((b: any) => b.id === data.bankAccountId);
          await addCheque({
            type: 'Outbound',
            chequeNo: 'N/A',
            date: new Date(dateWithTime).toISOString(),
            amount: item.amount,
            partyId: item.partyId,
            bankName: bank?.bankName || 'Institutional Bank Account',
            status: 'Cleared',
            description: item.description || 'Expense disbursement via cheque',
          } as any);
        }

        totalAmount += item.amount;
    }

    toast({ title: 'Expenses Recorded', description: `Finalized ${data.items.length} records totaling ${totalAmount}.` });
    setOpen(false);
    form.reset();
    stopCamera();
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
        setOpen(isOpen);
        if (!isOpen) { form.reset(); stopCamera(); }
    }}>
      <DialogTrigger asChild>
        <Button className="rounded-xl font-bold shadow-lg">
          <PlusCircle className="mr-2 h-4 w-4" />
          Book Expense
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl p-0">
        <DialogHeader className="p-4 bg-primary/5 rounded-t-2xl">
          <DialogTitle className="text-2xl font-black">Institutional Ledger Entry</DialogTitle>
          <DialogDescription className="font-medium">Record expenses and perform automated reconciliation.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4 text-slate-900">
             <div className="p-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
               <FormField control={form.control} name="paymentMode" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Payment Mode</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent className="rounded-2xl">
                                <SelectItem value="Bank" className="font-bold">Bank Transfer</SelectItem>
                                <SelectItem value="Cheque" className="font-bold">Institutional Cheque</SelectItem>
                                <SelectItem value="Cash" className="font-bold">Cash Payment</SelectItem>
                                <SelectItem value="To be Paid" className="font-bold text-destructive">Credit (Pay Later)</SelectItem>
                            </SelectContent>
                        </Select><FormMessage />
                    </FormItem>
                )} />
                 {(paymentMode === 'Bank' || paymentMode === 'Cheque') && (
                    <FormField control={form.control} name="bankAccountId" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Source Account</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue placeholder="Select account" /></SelectTrigger></FormControl>
                            <SelectContent className="rounded-2xl">{(bankDetails || []).map(detail => (<SelectItem key={detail.id} value={detail.id} className='font-bold'>{detail.bankName}</SelectItem>))}</SelectContent>
                        </Select><FormMessage />
                    </FormItem>
                    )} />
                 )}
                 <FormField control={form.control} name="billStatus" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Status</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent className="rounded-2xl">
                                <SelectItem value="Passed Bill" className="font-bold">Passed (Audited)</SelectItem>
                                <SelectItem value="Unpassed Bill" className="font-bold">Unpassed (Pending)</SelectItem>
                            </SelectContent>
                        </Select><FormMessage />
                    </FormItem>
                )} />
            </div>
            
            <div className="px-6 space-y-6">
                {fields.map((field, index) => (
                    <div key={field.id} className="space-y-6 rounded-[2rem] border-2 border-dashed p-6 bg-muted/5 relative group/item">
                        <div className="flex justify-between items-center mb-2">
                             <Badge variant="outline" className="font-black text-[9px] uppercase border-primary/20 bg-white">Line Item #{index + 1}</Badge>
                             <Button type="button" variant="ghost" size="icon" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10" onClick={() => remove(index)} disabled={fields.length <= 1}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                             <FormField control={form.control} name={`items.${index}.date`} render={({ field }) => (
                                  <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Expense Date</FormLabel>
                                  <FormControl><Input type='date' {...field} className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold" /></FormControl><FormMessage /></FormItem>
                             )} />
                            <FormField control={form.control} name={`items.${index}.partyId`} render={({ field }) => (
                                <FormItem>
                                    <div className='flex items-center justify-between'><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Beneficiary</FormLabel></div>
                                    <Select onValueChange={field.onChange} value={field.value || ''}>
                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold"><SelectValue placeholder="Target head" /></SelectTrigger></FormControl>
                                    <SelectContent className="rounded-2xl shadow-2xl">
                                        <SelectGroup><SelectLabel className="text-[9px] font-black uppercase opacity-50">Parties</SelectLabel>{relevantParties.map((p) => (<SelectItem key={p.id} value={p.id} className='font-bold'>{p.name}</SelectItem>))}</SelectGroup>
                                        <SelectGroup><SelectLabel className="text-[9px] font-black uppercase opacity-50">Budget Allotments</SelectLabel>{budgetHeads.map((p) => (<SelectItem key={p.id} value={p.id} className='font-bold'>{p.name}</SelectItem>))}</SelectGroup>
                                    </SelectContent></Select><FormMessage />
                                </FormItem>
                            )} />
                            <FormField control={form.control} name={`items.${index}.amount`} render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Amount (INR)*</FormLabel><FormControl><Input type="number" {...field} className="h-11 rounded-2xl bg-primary/5 border-none font-black text-primary text-lg" /></FormControl><FormMessage /></FormItem>
                            )} />
                        </div>
                         <FormField control={form.control} name={`items.${index}.description`} render={({ field }) => (
                                <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Description</FormLabel><FormControl><Textarea placeholder="Explain nature of spend..." {...field} className="rounded-2xl bg-white border-none shadow-inner resize-none font-medium p-4" rows={2} /></FormControl><FormMessage /></FormItem>
                            )} />
                         <div className="space-y-4">
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Evidence Archive (Bills)</FormLabel>
                            <div className="flex gap-2">
                                <Button type="button" variant="outline" size="sm" className="h-9 rounded-xl font-bold bg-white" onClick={() => { setActiveItemIndex(index); fileInputRef.current?.click() }}><Upload className="mr-2 h-3.5 w-3.5" /> Upload</Button>
                                <Button type="button" variant="outline" size="sm" className="h-9 rounded-xl font-bold bg-white" onClick={() => handleCameraOpen(index)}><Camera className="mr-2 h-3.5 w-3.5" /> Lens</Button>
                            </div>
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-4">
                                {(fields[index].bills || []).map((bill, bIdx) => (
                                    <div key={bIdx} className="relative group aspect-square rounded-2xl overflow-hidden border-2 border-primary/5 shadow-sm">
                                        <Image src={bill.dataUrl} alt="Bill" fill className="object-cover" />
                                        <Button type="button" variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100" onClick={() => removeBill(index, bIdx)}><Trash2 className="h-3 w-3" /></Button>
                                    </div>
                                ))}
                            </div>
                         </div>
                    </div>
                ))}
            </div>
            
            <div className="px-6">
              <Button type="button" variant="outline" size="sm" className="w-full h-12 rounded-2xl border-2 border-dashed font-black text-[10px] uppercase tracking-widest text-muted-foreground hover:bg-primary/5 hover:text-primary transition-all" onClick={() => append({ date: new Date().toISOString().split('T')[0], partyId: '', amount: 0, description: '', bills: [] })}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Line Item
              </Button>
            </div>
            
            <div className="px-6 pt-4 border-t">
                <FormField control={form.control} name="autoAdjust" render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-2xl border-2 border-dashed p-6 bg-primary/5 border-primary/10">
                        <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} className="h-5 w-5 rounded-md" /></FormControl>
                        <div className="space-y-1 leading-none"><FormLabel className="text-sm font-black text-slate-900 cursor-pointer">Auto-Reconciliation Protocol</FormLabel><FormDescription className="text-xs font-medium text-slate-600">Adjust spend against existing outstanding advances for the beneficiary.</FormDescription></div>
                    </FormItem>
                )} />
            </div>

            <DialogFooter className="p-6 gap-3 pt-4 border-t">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-8 h-12" onClick={() => { setOpen(false); }}>Discard</Button>
              <Button type="submit" className="rounded-2xl font-black px-12 h-12 shadow-xl bg-primary text-white">Record to Ledger</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
      {showCamera && (
          <div className='fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm'>
              <div className='bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl'>
                  <div className="flex justify-between items-center text-slate-900">
                      <h3 className="text-xl font-black">Lens Capture</h3>
                      <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full"><X className="h-5 w-5" /></Button>
                  </div>
                  <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
                  <div className='flex gap-3 pt-2'>
                      <Button className="flex-1 h-12 rounded-2xl font-bold text-white bg-primary" onClick={handleCapture}>Take Snap</Button>
                      <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
                  </div>
              </div>
          </div>
      )}
      <input type="file" ref={fileInputRef} className="hidden" multiple accept="image/*,.pdf" onChange={(e) => activeItemIndex !== null && handleFileChange(e, activeItemIndex)} />
    </Dialog>
  );
}
