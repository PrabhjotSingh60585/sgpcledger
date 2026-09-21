'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import type { BankDetail, UserProfile, Advance, Expense } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Banknote, Edit, FileDown, PlusCircle, Trash2, Wallet, HandCoins, AlertCircle, Filter, Star } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { AddManualCreditDialog } from '@/components/bank/add-manual-credit-dialog';
import { EditBankDetailDialog } from '@/components/my-bank-details/edit-bank-detail-dialog';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});


export default function MyBankDetailsPage() {
    const { bankDetails, deleteBankDetail, currentUser, currentUserProfile, advances, expenses, currentUserRole, allUsers, updateUserProfile } = useData();
    const { toast } = useToast();

    const isAdmin = currentUserRole === 'admin';
    
    const userBankDetails = React.useMemo(() => {
        if (isAdmin) {
            return (bankDetails || []).filter(bd => bd.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
        }
        if (!currentUser) return [];
        return (bankDetails || []).filter(bd => bd.userId === currentUser.uid);
    }, [bankDetails, currentUser, isAdmin]);
    
    const calculateBalance = React.useCallback((bankDetail: BankDetail) => {
        const allTxs = (advances || []).filter(a => a.bankAccountId === bankDetail.id && a.status === 'Approved');
        
        const openingBalance = allTxs.find(a => a.budget === 'Opening Balance')?.amount || 0;

        const totalCredits = allTxs
            .filter(a => a.type === 'manual_credit' && a.budget !== 'Opening Balance')
            .reduce((sum, tx) => sum + (tx.approvedAmount || tx.amount || 0), 0);
        
        const totalDebitsFromAdvances = allTxs
            .filter(a => a.type !== 'manual_credit')
            .reduce((sum, tx) => sum + (tx.approvedAmount || tx.amount || 0), 0);
            
        const totalDebitsFromExpenses = (expenses || [])
            .filter(e => e.bankAccountId === bankDetail.id && e.status === 'Approved')
            .reduce((sum, tx) => sum + tx.amount, 0);

        return openingBalance + totalCredits - totalDebitsFromAdvances - totalDebitsFromExpenses;
    }, [advances, expenses]);
    
    const handleSetDefault = async (bankAccountId: string) => {
        if (!currentUser) return;
        try {
            await updateUserProfile({ defaultBankAccountIdForSummary: bankAccountId });
            toast({ title: 'Default Account Set', description: 'This bank account will now be used for summary reports.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not set default bank account.' });
        }
    };
    
    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                        {isAdmin ? 'All Bank Accounts' : 'My Bank Accounts'}
                    </h1>
                    <p className="text-muted-foreground">
                        {isAdmin ? 'Manage all user bank accounts.' : 'Manage your bank accounts for payments and reporting.'}
                    </p>
                </div>
                 {!isAdmin && (
                    <div className="mt-4 flex items-center gap-2 sm:mt-0">
                        <AddManualCreditDialog trigger={<Button variant="outline"><HandCoins className="mr-2 h-4 w-4" /> Add Opening Balance</Button>} />
                        <AddBankDetailDialog />
                    </div>
                 )}
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>{isAdmin ? 'All Linked Accounts' : 'Your Linked Accounts'}</CardTitle>
                    <CardDescription>
                        {isAdmin ? 'These are all the bank accounts in the system.' : 'These accounts will be used for processing advance payments.'}
                    </CardDescription>
                </CardHeader>
                <CardContent className='space-y-4'>
                    {userBankDetails.length === 0 ? (
                        <div className='flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-muted-foreground/30 p-8 text-center'>
                            <Banknote className='h-12 w-12 text-muted-foreground/50' />
                            <p className='mt-4 text-muted-foreground'>No bank accounts found.</p>
                        </div>
                    ) : (
                        userBankDetails.map((detail) => {
                            const currentBalance = calculateBalance(detail);
                            const isDefault = currentUserProfile?.defaultBankAccountIdForSummary === detail.id;
                            return (
                            <div key={detail.id} className='flex items-start justify-between rounded-md border p-4'>
                                <div className="flex-1">
                                    <div className='flex items-center gap-2'>
                                        <p className='font-semibold'>{detail.accountHolderName}</p>
                                        {isDefault && <Badge variant="default"><Star className='h-3 w-3 mr-1'/> Default</Badge>}
                                    </div>
                                    <p className='text-sm text-muted-foreground'>{detail.bankName}</p>
                                    <p className='text-sm font-bold text-muted-foreground'>A/C No: {detail.accountNumber}</p>
                                    <p className='text-sm text-muted-foreground'>IFSC: {detail.ifscCode}</p>

                                    <div className='mt-2 md:hidden'>
                                        <p className='text-xs text-muted-foreground'>Current Balance</p>
                                        <p className='text-lg font-bold flex items-center gap-2'>
                                            <Wallet className='h-4 w-4' />
                                            {currencyFormatter.format(currentBalance)}
                                        </p>
                                    </div>
                                </div>
                                <div className='flex items-center gap-4'>
                                    <div className='text-right hidden md:block'>
                                        <p className='text-xs text-muted-foreground'>Current Balance</p>
                                        <p className='text-lg font-bold flex items-center gap-2 justify-end'>
                                            <Wallet className='h-4 w-4' />
                                            {currencyFormatter.format(currentBalance)}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button variant='outline' size='sm' asChild>
                                            <Link href={`/dashboard/bank-statement?id=${detail.id}`}>
                                                <FileDown className='mr-2 h-4 w-4' />
                                                Statement
                                            </Link>
                                        </Button>
                                        {!isAdmin && (
                                            <>
                                                <Button variant="outline" size="sm" onClick={() => handleSetDefault(detail.id)} disabled={isDefault}>
                                                    <Star className="mr-2 h-4 w-4" /> Set as Default
                                                </Button>
                                                <EditBankDetailDialog detail={detail} />
                                                <Button variant='destructive' size='icon' className='h-8 w-8' onClick={() => deleteBankDetail(detail.id)}>
                                                    <Trash2 className='h-4 w-4' />
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )})
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

function AddBankDetailDialog() {
  const { addBankDetail } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const form = useForm<Omit<BankDetail, 'id'|'userId'|'branchId'>>({
    resolver: zodResolver(z.object({
      bankName: z.string().min(1, 'Bank name is required.'),
      accountHolderName: z.string().min(1, 'Account holder name is required.'),
      accountNumber: z.string().min(1, 'Account number is required.'),
      ifscCode: z.string().min(1, 'IFSC code is required.'),
    })),
    defaultValues: {
      bankName: '',
      accountHolderName: '',
      accountNumber: '',
      ifscCode: '',
    },
  });

  function onSubmit(data: Omit<BankDetail, 'id'|'userId'|'branchId'>) {
    addBankDetail(data as any);
    toast({ title: 'Success', description: 'Bank account has been added.' });
    form.reset();
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <PlusCircle className="mr-2 h-4 w-4" />
          Add New Account
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Bank Account</DialogTitle>
          <DialogDescription>
            Enter the details of your bank account.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField control={form.control} name="accountHolderName" render={({ field }) => (<FormItem><FormLabel>Account Holder Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
            <FormField control={form.control} name="bankName" render={({ field }) => (<FormItem><FormLabel>Bank Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
            <FormField control={form.control} name="accountNumber" render={({ field }) => (<FormItem><FormLabel>Account Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
            <FormField control={form.control} name="ifscCode" render={({ field }) => (<FormItem><FormLabel>IFSC Code</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Save Account</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
