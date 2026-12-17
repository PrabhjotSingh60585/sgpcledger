'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Edit, Loader2, Save, X } from 'lucide-react';
import type { StudentReceipt } from '@/lib/types';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';

const receiptFormSchema = z.object({
  receiptNo: z.string().min(1, 'Receipt number is required.'),
  transactionDate: z.string().min(1, 'Date is required.'),
  mode: z.enum(['Cash', 'Cheque', 'UPI', 'Card', 'NEFT']),
  referenceNo: z.string().optional(),
  narration: z.string().optional(),
  items: z.array(z.object({
    headName: z.string(),
    paidAmount: z.coerce.number().finite().nonnegative(),
  })),
});

type FormValues = z.infer<typeof receiptFormSchema>;

export function EditReceiptDialog({ receipt }: { receipt: StudentReceipt }) {
  const { updateStudentReceipt, bankDetails, currentUser } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const form = useForm<any>({
    resolver: zodResolver(receiptFormSchema),
    defaultValues: {
      receiptNo: receipt.receiptNo,
      transactionDate: receipt.transactionDate ? receipt.transactionDate.split('T')[0] : new Date().toISOString().split('T')[0],
      mode: receipt.mode,
      referenceNo: receipt.transactionId || '',
      narration: receipt.narration || '',
      items: receipt.items.map(i => ({ headName: i.headName, paidAmount: i.paidAmount })),
    },
  });

  const { fields } = useFieldArray({
    control: form.control,
    name: "items",
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        receiptNo: receipt.receiptNo,
        transactionDate: receipt.transactionDate ? receipt.transactionDate.split('T')[0] : new Date().toISOString().split('T')[0],
        mode: receipt.mode,
        referenceNo: receipt.transactionId || '',
        narration: receipt.narration || '',
        items: receipt.items.map(i => ({ headName: i.headName, paidAmount: i.paidAmount })),
      });
    }
  }, [open, receipt, form]);

  async function onSubmit(data: FormValues) {
    setIsSubmitting(true);
    try {
      if (receipt.isLocked) throw new Error('This receipt is locked. Use the approved correction workflow.');
      if (data.items.length !== receipt.items.length || receipt.items.some((item, index) => !item.headId || item.headName !== data.items[index].headName)) {
        throw new Error('Original fee-head allocations are required for a correction.');
      }
      const totalAmount = data.items.reduce((sum, i) => sum + i.paidAmount, 0);
      
      const updates: Partial<StudentReceipt> = {
        receiptNo: data.receiptNo,
        transactionDate: new Date(data.transactionDate).toISOString(),
        mode: data.mode,
        transactionId: data.referenceNo,
        narration: data.narration,
        amount: totalAmount,
        items: receipt.items.map((item, index) => ({ ...item, paidAmount: data.items[index].paidAmount })),
      };

      await updateStudentReceipt(receipt.id, updates);
      toast({ title: 'Success', description: 'Receipt updated successfully.' });
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full border">
          <Edit className="h-3.5 w-3.5" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl rounded-[2rem] border-none shadow-2xl p-0 overflow-hidden">
        <DialogHeader className="p-8 bg-primary/5 pb-4">
          <DialogTitle className="text-2xl font-black">Correct Receipt: {receipt.receiptNo}</DialogTitle>
          <DialogDescription>Modify metadata or transaction details for this record.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col">
            <div className="p-8 pt-4 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="receiptNo" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Receipt Number</FormLabel>
                    <FormControl><Input {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-black" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="transactionDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Log Date</FormLabel>
                    <FormControl><Input type="date" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="mode" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Payment Mode</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold"><SelectValue /></SelectTrigger></FormControl>
                      <SelectContent className="rounded-2xl">
                        <SelectItem value="Cash">Cash</SelectItem>
                        <SelectItem value="UPI">UPI / GPay</SelectItem>
                        <SelectItem value="NEFT">NEFT / Transfer</SelectItem>
                        <SelectItem value="Cheque">Cheque</SelectItem>
                        <SelectItem value="Card">Card</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="referenceNo" render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Ref / ID No.</FormLabel>
                    <FormControl><Input {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-mono font-bold" /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <div className="space-y-3">
                <Label className="text-[10px] font-black uppercase text-muted-foreground">Itemized Components</Label>
                <ScrollArea className="h-48 border rounded-2xl bg-muted/20 p-4">
                  <div className="space-y-3">
                    {fields.map((field: any, index) => (
                      <div key={field.id} className="flex items-center justify-between gap-4 p-3 bg-background rounded-xl border">
                        <span className="text-xs font-bold text-slate-600 truncate flex-1">{field.headName}</span>
                        <FormField control={form.control} name={`items.${index}.paidAmount`} render={({ field: inputField }) => (
                          <FormItem className="w-32">
                            <FormControl><Input type="number" {...inputField} className="h-8 text-right font-black border-none bg-primary/5 text-primary text-xs" /></FormControl>
                          </FormItem>
                        )} />
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </div>

              <FormField control={form.control} name="narration" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Audit Remarks</FormLabel>
                  <FormControl><Textarea {...field} className="min-h-[80px] rounded-2xl bg-muted/50 border-none resize-none font-medium" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <DialogFooter className="p-8 bg-muted/5 border-t gap-3">
              <Button type="button" variant="ghost" className="rounded-xl font-bold px-8 h-12" onClick={() => setOpen(false)}>
                <X className="mr-2 h-4 w-4" /> Cancel
              </Button>
              <Button type="submit" className="rounded-xl font-black px-10 h-12 shadow-xl bg-primary text-white" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Commit Changes
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
