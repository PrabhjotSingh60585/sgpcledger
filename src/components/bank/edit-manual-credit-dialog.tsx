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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Edit } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Advance } from '@/lib/types';
import { useData } from '@/context/data-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '../ui/textarea';
import { runTransaction, doc } from 'firebase/firestore';
import { firestore } from '@/firebase/firebase';
import { useUser } from '@/firebase';

const formSchema = z.object({
  amount: z.coerce.number().min(0.01, 'Amount must be greater than zero.'),
  description: z.string().optional(),
  date: z.string().min(1, 'Date is required.'),
  budgetHeadId: z.string().min(1, 'Please select a budget head.'),
});

type FormValues = z.infer<typeof formSchema>;

interface EditManualCreditDialogProps {
  advance: Advance;
}

export function EditManualCreditDialog({ advance }: EditManualCreditDialogProps) {
  const { parties, currentUser } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();

  const budgetHeads = React.useMemo(() => {
    if (!parties || !currentUser) return [];
    return parties.filter(p => (p.type === 'Budget Head' || p.type === 'Grant') && p.userId === currentUser.uid);
  }, [parties, currentUser]);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      amount: advance.amount,
      description: advance.description,
      date: new Date(advance.date).toISOString().split('T')[0],
      budgetHeadId: advance.budgetHeadId || '',
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        amount: advance.amount,
        description: advance.description,
        date: new Date(advance.date).toISOString().split('T')[0],
        budgetHeadId: advance.budgetHeadId || '',
      });
    }
  }, [open, advance, form]);


  async function onSubmit(data: FormValues) {
    if (!currentUser || !firestore) {
        toast({ variant: 'destructive', title: 'Error', description: 'User not authenticated.' });
        return;
    }
    const budgetHead = budgetHeads.find(b => b.id === data.budgetHeadId);
    if (!budgetHead) {
        toast({ variant: 'destructive', title: 'Error', description: 'Could not find selected budget head.' });
        return;
    }

    try {
        await runTransaction(firestore, async (transaction) => {
            const advanceRef = doc(firestore, 'users', currentUser.uid, 'advances', advance.id);
            const amountDifference = data.amount - advance.amount;

            if (data.budgetHeadId !== advance.budgetHeadId) {
                if (advance.budgetHeadId) {
                    const oldBudgetHeadRef = doc(firestore, 'users', currentUser.uid, 'parties', advance.budgetHeadId);
                    const oldBudgetHeadDoc = await transaction.get(oldBudgetHeadRef);
                    if (oldBudgetHeadDoc.exists()) {
                        const currentAmount = oldBudgetHeadDoc.data().preapprovedAmount || 0;
                        transaction.update(oldBudgetHeadRef, { preapprovedAmount: Math.max(0, currentAmount - advance.amount) });
                    }
                }
                const newBudgetHeadRef = doc(firestore, 'users', currentUser.uid, 'parties', data.budgetHeadId);
                const newBudgetHeadDoc = await transaction.get(newBudgetHeadRef);
                if (newBudgetHeadDoc.exists()) {
                    const currentAmount = newBudgetHeadDoc.data().preapprovedAmount || 0;
                    transaction.update(newBudgetHeadRef, { preapprovedAmount: currentAmount + data.amount });
                }
            } else {
                if (amountDifference !== 0 && advance.budgetHeadId) {
                     const budgetHeadRef = doc(firestore, 'users', currentUser.uid, 'parties', advance.budgetHeadId);
                     const budgetHeadDoc = await transaction.get(budgetHeadRef);
                     if (budgetHeadDoc.exists()) {
                        const currentAmount = budgetHeadDoc.data().preapprovedAmount || 0;
                        transaction.update(budgetHeadRef, { preapprovedAmount: currentAmount + amountDifference });
                     }
                }
            }

            const updates: Partial<Advance> = {
                amount: data.amount,
                approvedAmount: data.amount,
                description: data.description,
                date: new Date(data.date).toISOString(),
                budgetHeadId: data.budgetHeadId,
                budget: budgetHead.name,
            };

            transaction.update(advanceRef, updates);
        });

        toast({
            title: 'Opening Advance Updated',
            description: `The opening advance has been successfully updated.`,
        });
        
        setOpen(false);

    } catch (e: unknown) {
        console.error("Error updating manual credit:", e);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not update opening advance.' });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" className="h-8 w-8">
          <Edit className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Opening Advance</DialogTitle>
          <DialogDescription>
            Modify the details for this opening advance record.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
             <FormField
                control={form.control}
                name="budgetHeadId"
                render={({ field }) => (
                    <FormItem>
                        <FormLabel>Budget Head</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="Select head"/></SelectTrigger></FormControl>
                            <SelectContent>
                                {budgetHeads.map(b => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )}
            />
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Amount (INR)</FormLabel>
                  <FormControl>
                    <Input type="number" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
             <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
