'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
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
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, PlusCircle, Trash2 } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import Link from 'next/link';
import { ScrollArea } from '../ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

// Schema for budget head advances
const manualCreditItemSchema = z.object({
    targetId: z.string().min(1, 'Please select a budget head.'),
    amount: z.coerce.number().min(0.01, 'Amount must be greater than zero.'),
    description: z.string().optional(),
});

const budgetHeadFormSchema = z.object({
  items: z.array(manualCreditItemSchema).min(1, 'Please add at least one item.'),
  date: z.string().min(1, 'A date is required.'),
  bankAccountId: z.string().optional(),
});
type BudgetHeadFormValues = z.infer<typeof budgetHeadFormSchema>;


// Schema for bank opening balance
const bankOpeningFormSchema = z.object({
  bankAccountId: z.string().min(1, 'Please select a bank account.'),
  amount: z.coerce.number().min(0, 'Opening balance cannot be negative.'),
  date: z.string().min(1, 'A date is required.'),
});
type BankOpeningFormValues = z.infer<typeof bankOpeningFormSchema>;

// Form component for Bank Opening Balance
function BankOpeningBalanceTab({ setOpen }: { setOpen: (open: boolean) => void }) {
    const { addOpeningBalanceCredit, bankDetails, currentUser } = useData();
    const { toast } = useToast();
    
    const userBankDetails = React.useMemo(() => {
        if (!bankDetails || !currentUser) return [];
        return bankDetails.filter(bd => bd.userId === currentUser.uid);
    }, [bankDetails, currentUser]);

    const form = useForm<BankOpeningFormValues>({
        resolver: zodResolver(bankOpeningFormSchema),
        defaultValues: { 
            bankAccountId: '', 
            amount: 0,
            date: new Date().toISOString().split('T')[0],
        },
    });

    async function onSubmit(data: BankOpeningFormValues) {
        await addOpeningBalanceCredit(data);
        setOpen(false);
    }

    if (userBankDetails.length === 0) {
        return (
            <Alert variant="destructive" className="mt-4">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>No Bank Accounts</AlertTitle>
                <AlertDescription>
                    You must have at least one <Link href="/dashboard/my-bank-details" className="underline">Bank Account</Link> to set an opening balance.
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                 <FormField
                    control={form.control}
                    name="bankAccountId"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Bank Account</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger><SelectValue placeholder="Select bank"/></SelectTrigger></FormControl>
                                <SelectContent>
                                    {userBankDetails.map(b => <SelectItem key={b.id} value={b.id}>{b.bankName} - {b.accountNumber}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField control={form.control} name="date" render={({ field }) => (<FormItem><FormLabel>Opening Balance Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField
                    control={form.control}
                    name="amount"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Opening Balance Amount</FormLabel>
                            <FormControl><Input type="number" step="0.01" {...field} /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <DialogFooter>
                    <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                    <Button type="submit">Set Opening Balance</Button>
                </DialogFooter>
            </form>
        </Form>
    );
}

// Form component for Budget Head Opening Advances
function BudgetHeadOpeningAdvancesForm({ setOpen, bankAccountId }: { setOpen: (open: boolean) => void; bankAccountId?: string; }) {
  const { addManualCredit, parties, currentUser, bankDetails } = useData();
  const { toast } = useToast();

  const budgetHeads = React.useMemo(() => {
    if (!parties || !currentUser) return [];
    return parties.filter(p => (p.type === 'Budget Head' || p.type === 'Grant') && p.userId === currentUser.uid);
  }, [parties, currentUser]);
  
  const userBankDetails = React.useMemo(() => {
    if (!bankDetails || !currentUser) return [];
    return bankDetails.filter(bd => bd.userId === currentUser.uid);
  }, [bankDetails, currentUser]);

  const formSchemaWithBank = budgetHeadFormSchema.refine(data => {
        if (!bankAccountId) {
            return !!data.bankAccountId;
        }
        return true;
    }, {
        message: "Bank account is required.",
        path: ["bankAccountId"],
    });

  const form = useForm<BudgetHeadFormValues>({
    resolver: zodResolver(formSchemaWithBank),
    defaultValues: {
      date: new Date().toISOString().split('T')[0],
      items: [{ targetId: '', amount: 0, description: 'Opening Advance' }],
      bankAccountId: bankAccountId || '',
    },
  });
  
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });
  
   async function onSubmit(data: BudgetHeadFormValues) {
    const finalBankAccountId = bankAccountId || data.bankAccountId;
    if (!finalBankAccountId) {
        toast({ variant: 'destructive', title: 'Error', description: 'A bank account must be selected.' });
        return;
    }
    
    if (data.items) {
       const itemsToCreate = data.items.map(item => ({
          budgetHeadId: item.targetId,
          amount: item.amount,
          description: item.description || 'Opening Advance',
          date: data.date,
          bankAccountId: finalBankAccountId
       }));

       await addManualCredit(itemsToCreate);
    }
    setOpen(false);
  }

  if (budgetHeads.length === 0) {
      return (
          <Alert variant="destructive" className="mt-4">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>No Budget Heads Found</AlertTitle>
              <AlertDescription>
                  You must have at least one <Link href="/dashboard/budgets" className="underline">Budget Head</Link> to add an opening advance.
              </AlertDescription>
          </Alert>
      );
  }
  
  return (
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="date" render={({ field }) => (<FormItem><FormLabel>Date for Balances</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>)} />
                {!bankAccountId && (
                    <FormField
                        control={form.control}
                        name="bankAccountId"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Credit to Bank Account</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl><SelectTrigger><SelectValue placeholder="Select bank"/></SelectTrigger></FormControl>
                                    <SelectContent>
                                        {userBankDetails.map(b => <SelectItem key={b.id} value={b.id}>{b.bankName} - {b.accountNumber}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                )}
            </div>
          
            <ScrollArea className="h-64 pr-4">
             <div className='space-y-4'>
                {fields.map((item, index) => (
                    <div key={item.id} className="grid grid-cols-12 gap-2 items-end border p-2 rounded-md">
                        <FormField
                            control={form.control}
                            name={`items.${index}.targetId`}
                            render={({ field }) => (
                                <FormItem className='col-span-6'>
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
                            name={`items.${index}.amount`}
                            render={({ field }) => (
                                <FormItem className='col-span-4'>
                                    <FormLabel>Amount</FormLabel>
                                    <FormControl><Input type="number" {...field}/></FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <div className='col-span-2 flex justify-end'>
                            <Button type="button" variant="destructive" size="icon" onClick={() => remove(index)} disabled={fields.length <= 1}>
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </div>
                    </div>
                ))}
             </div>
            </ScrollArea>
            <Button type="button" variant="outline" size="sm" onClick={() => append({ targetId: '', amount: 0, description: 'Opening Advance' })}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Another
            </Button>
          
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit">Save Opening Advances</Button>
          </DialogFooter>
        </form>
      </Form>
  )
}

interface AddManualCreditDialogProps {
  trigger: React.ReactNode;
  bankAccountId?: string;
}

export function AddManualCreditDialog({ trigger, bankAccountId }: AddManualCreditDialogProps) {
  const [open, setOpen] = React.useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add Opening Credits</DialogTitle>
          <DialogDescription>
            Set opening balances for bank accounts or add opening advances for budget heads.
          </DialogDescription>
        </DialogHeader>
         <Tabs defaultValue="bank-balance" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="bank-balance">Bank Opening Balance</TabsTrigger>
                <TabsTrigger value="budget-heads">Budget Head Opening</TabsTrigger>
            </TabsList>
            <TabsContent value="bank-balance">
                <BankOpeningBalanceTab setOpen={setOpen} />
            </TabsContent>
            <TabsContent value="budget-heads">
                <BudgetHeadOpeningAdvancesForm setOpen={setOpen} bankAccountId={bankAccountId} />
            </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
