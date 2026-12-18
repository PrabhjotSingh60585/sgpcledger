'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormMessage, FormLabel } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { z } from 'zod';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useToast } from '@/hooks/use-toast';
import { PlusCircle } from 'lucide-react';
import type { Party } from '@/lib/types';


const expenseFormSchema = z.object({
  srNo: z.coerce.number().optional(),
  date: z.string().min(1, 'Date is required.'),
  firmName: z.string().optional(),
  billNo: z.string().optional(),
  letterNo: z.string().optional(),
  description: z.string().min(1, 'Purpose is required.'),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0.'),
});

type ExpenseFormValues = z.infer<typeof expenseFormSchema>;

export function AddExpenseToGrantDialog({ grant, onAdd }: { grant: Party; onAdd: () => void }) {
  const { addExpense, currentUser } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      srNo: undefined,
      date: new Date().toISOString().split('T')[0],
      firmName: '',
      billNo: '',
      letterNo: '',
      description: '',
      amount: 0,
    },
  });

  async function onSubmit(data: ExpenseFormValues) {
    if (!currentUser) return;
    try {
      await addExpense({
        ...data,
        partyId: grant.id,
        date: new Date(data.date).toISOString(),
        billIds: [], // Manual entries don't have bills attached this way
        paymentMode: 'Cash', // Default for historical expenses
        billStatus: 'Unpassed Bill',
        autoAdjust: false,
        bankAccountId: null,
      }, grant);
      toast({ title: 'Success', description: 'Expense added to grant.' });
      onAdd();
      setOpen(false);
      form.reset();
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (error instanceof Error ? error.message : String(error)) });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <PlusCircle className="mr-2 h-4 w-4" /> Add Previous Expense
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Expense to &quot;{grant.name}&quot;</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="srNo" render={({ field }) => (<FormItem><FormLabel>Sr. No.</FormLabel><FormControl><Input type="number" {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="date" render={({ field }) => (<FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>)} />
            </div>
             <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="firmName" render={({ field }) => (<FormItem><FormLabel>Firm Name</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="billNo" render={({ field }) => (<FormItem><FormLabel>Bill No.</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
            </div>
            <FormField control={form.control} name="letterNo" render={({ field }) => (<FormItem><FormLabel>Letter No.</FormLabel><FormControl><Input {...field} value={field.value ?? ''} /></FormControl><FormMessage /></FormItem>)} />
            <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel>Purpose</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
            <FormField control={form.control} name="amount" render={({ field }) => (<FormItem><FormLabel>Amount</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>)} />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Add Expense</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
