'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import type { BankDetail, UserProfile, Advance, Expense } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Wallet, Edit, FileDown, PlusCircle, Trash2, HandCoins, AlertCircle, Filter, Star, X } from 'lucide-react';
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
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { AddManualCreditDialog } from '@/components/bank/add-manual-credit-dialog';
import { EditBankDetailDialog } from '@/components/my-bank-details/edit-bank-detail-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';


const bankDetailFormSchema = z.object({
  bankName: z.string().min(1, 'Bank name is required.'),
  accountHolderName: z.string().min(1, 'Account holder name is required.'),
  accountNumber: z.string().min(1, 'Account number is required.'),
  ifscCode: z.string().min(1, 'IFSC code is required.'),
  openingBalance: z.coerce.number().optional(),
});

type BankDetailFormValues = z.infer<typeof bankDetailFormSchema>;

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function AddBankDetailDialog() {
  const { addBankDetail } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const form = useForm<BankDetailFormValues>({
    resolver: zodResolver(bankDetailFormSchema),
    defaultValues: {
      bankName: '',
      accountHolderName: '',
      accountNumber: '',
      ifscCode: '',
      openingBalance: 0,
    },
  });

  function onSubmit(data: BankDetailFormValues) {
    addBankDetail(data);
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
            Enter the details of your bank account. This will be used for payments and reporting.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="accountHolderName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Account Holder Name</FormLabel>
                  <FormControl><Input {...field} /></FormControl><FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="bankName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Bank Name</FormLabel>
                  <FormControl><Input {...field} /></FormControl><FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="accountNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Account Number</FormLabel>
                  <FormControl><Input {...field} /></FormControl><FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="ifscCode"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>IFSC Code</FormLabel>
                  <FormControl><Input {...field} /></FormControl><FormMessage />
                </FormItem>
              )}
            />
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


export function MyBankDetailsPage() {
    const { bankDetails, deleteBankDetail, currentUser, currentUserProfile, advances, expenses, currentUserRole, updateUserProfile, safeNonAdminUsers, selectedUserIdForAdmin, setSelectedUserIdForAdmin } = useData();
    const { toast } = useToast();
    
    const isAdmin = currentUserRole === 'admin';
    
    const userBankDetails = React.useMemo(() => {
        // Data from context is already filtered based on admin's selection or current user.
        return (bankDetails || []).filter(bd => bd.userId !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
    }, [bankDetails]);
    
    const calculateBalance = React.useCallback((bankDetail: BankDetail) => {
        const allTxsForBank = (advances || []).filter(a => a.bankAccountId === bankDetail.id && a.status === 'Approved');
        
        const totalCredits = allTxsForBank
            .filter(a => a.type === 'manual_credit')
            .reduce((sum, tx) => sum + (tx.approvedAmount || tx.amount || 0), 0);
        
        const totalAdvanceDebits = allTxsForBank
            .filter(a => a.type !== 'manual_credit')
            .reduce((sum, tx) => sum + (tx.approvedAmount || tx.amount || 0), 0);
            
        const totalExpenseDebits = (expenses || [])
            .filter(e => e.bankAccountId === bankDetail.id && e.status === 'Approved')
            .reduce((sum, tx) => sum + tx.amount, 0);

        return totalCredits - totalAdvanceDebits - totalExpenseDebits;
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
                        {isAdmin ? 'Manage all user bank accounts.' : 'Manage your bank accounts and opening balances.'}
                    </p>
                </div>
                 {isAdmin ? (
                    <div className="flex items-center gap-2 mt-4 sm:mt-0">
                        <Filter className="h-4 w-4 text-muted-foreground" />
                        <Select
                            value={selectedUserIdForAdmin || 'all-users'}
                            onValueChange={(val) => setSelectedUserIdForAdmin(val === 'all-users' ? null : val)}
                        >
                            <SelectTrigger id="user-filter" className="w-[220px]">
                                <SelectValue placeholder="All Users" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all-users">All Users</SelectItem>
                                {safeNonAdminUsers.map(user => (
                                    <SelectItem key={user.uid} value={user.uid}>
                                        {user.displayName || user.email}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        {selectedUserIdForAdmin && (
                            <Button variant="ghost" size="icon" onClick={() => setSelectedUserIdForAdmin(null)}>
                                <X className="h-4 w-4" />
                                <span className="sr-only">Clear filter</span>
                            </Button>
                        )}
                    </div>
                 ) : (
                    <div className="mt-4 flex items-center gap-2 sm:mt-0">
                        <AddManualCreditDialog trigger={<Button variant="outline"><HandCoins className="mr-2 h-4 w-4" /> Add Opening Credit</Button>} />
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
                            <Wallet className='h-12 w-12 text-muted-foreground/50' />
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

export { MyBankDetailsPage as MyBankDetailsClient };
export default MyBankDetailsPage;