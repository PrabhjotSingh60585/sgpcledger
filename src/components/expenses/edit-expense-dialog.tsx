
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectGroup,
  SelectLabel
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Edit } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { Expense } from '@/lib/types';
import { AddPartyDialog } from '../parties/add-party-dialog';

const expenseFormSchema = z.object({
    date: z.string().min(1, 'An expense date is required.'),
    partyId: z.string().min(1, 'Please select a party or budget head.'),
    amount: z.coerce.number().min(0.01, 'Amount must be greater than 0.'),
    description: z.string().min(1, 'Please enter a description.'),
});

type ExpenseFormValues = z.infer<typeof expenseFormSchema>;

export function EditExpenseDialog({ expense }: { expense: Expense }) {
    const { updateExpense, parties, currentUserRole, currentUser } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);

    const relevantParties = React.useMemo(() => {
        return parties.filter(p => p.type !== 'Budget Head' && (currentUserRole === 'admin' || p.userId === currentUser?.uid));
    }, [parties, currentUserRole, currentUser]);
  
    const budgetHeads = React.useMemo(() => {
        return parties.filter(p => p.type === 'Budget Head' && (currentUserRole === 'admin' || p.userId === currentUser?.uid));
    }, [parties, currentUserRole, currentUser]);

    const form = useForm<ExpenseFormValues>({
        resolver: zodResolver(expenseFormSchema),
        defaultValues: {
            date: new Date(expense.date).toISOString().split('T')[0],
            partyId: expense.partyId,
            amount: expense.amount,
            description: expense.description,
        },
    });
    
    React.useEffect(() => {
        if (open) {
            form.reset({
                date: new Date(expense.date).toISOString().split('T')[0],
                partyId: expense.partyId,
                amount: expense.amount,
                description: expense.description,
            });
        }
    }, [open, expense, form]);

    async function onSubmit(data: ExpenseFormValues) {
        try {
            await updateExpense(expense.id, expense.userId, {
                date: new Date(`${data.date}T00:00:00`).toISOString(),
                partyId: data.partyId,
                amount: data.amount,
                description: data.description,
            }, { requireUnlocked: true, branchId: expense.branchId || expense.userId });
            toast({
                title: 'Expense Updated',
                description: 'The expense record has been successfully updated.',
            });
            setOpen(false);
        } catch (error: unknown) {
            toast({
                variant: 'destructive',
                title: 'Update Failed',
                description: error instanceof Error ? (error instanceof Error ? error.message : String(error)) : 'Could not update the expense. Please try again.',
            });
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" size="icon" className="h-8 w-8">
                    <Edit className="h-4 w-4" />
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Edit Expense</DialogTitle>
                    <DialogDescription>Modify the details of your recorded expense.</DialogDescription>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="date"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Expense Date</FormLabel>
                                    <FormControl>
                                        <Input type='date' {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="partyId"
                            render={({ field }) => (
                                <FormItem>
                                    <div className='flex items-center justify-between'>
                                        <FormLabel>Expense For (Party/Budget)</FormLabel>
                                        <AddPartyDialog trigger={<Button type="button" variant="link" className='h-auto p-0 text-sm'>Add New</Button>} />
                                    </div>
                                    <Select onValueChange={field.onChange} value={field.value || ''}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select a party or budget" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {relevantParties.length > 0 && (
                                                <SelectGroup>
                                                    <SelectLabel>Parties (Staff, Vendors)</SelectLabel>
                                                    {relevantParties.map((party) => (
                                                        <SelectItem key={party.id} value={party.id}>{party.name} ({party.type})</SelectItem>
                                                    ))}
                                                </SelectGroup>
                                            )}
                                            {budgetHeads.length > 0 && (
                                                <SelectGroup>
                                                    <SelectLabel>Budget Heads</SelectLabel>
                                                    {budgetHeads.map((party) => (
                                                        <SelectItem key={party.id} value={party.id}>{party.name}</SelectItem>
                                                    ))}
                                                </SelectGroup>
                                            )}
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
                            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                            <Button type="submit">Save Changes</Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
