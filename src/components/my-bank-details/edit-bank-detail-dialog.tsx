'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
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
import { Button } from '@/components/ui/button';
import type { BankDetail } from '@/lib/types';
import { Edit } from 'lucide-react';


const bankDetailFormSchema = z.object({
  bankName: z.string().min(1, 'Bank name is required.'),
  accountHolderName: z.string().min(1, 'Account holder name is required.'),
  accountNumber: z.string().min(1, 'Account number is required.'),
  ifscCode: z.string().min(1, 'IFSC code is required.'),
});

type BankDetailFormValues = z.infer<typeof bankDetailFormSchema>;

export function EditBankDetailDialog({ detail }: { detail: BankDetail }) {
  const { updateBankDetail } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);

  const form = useForm<BankDetailFormValues>({
    resolver: zodResolver(bankDetailFormSchema),
    defaultValues: {
      bankName: detail.bankName,
      accountHolderName: detail.accountHolderName,
      accountNumber: detail.accountNumber,
      ifscCode: detail.ifscCode,
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        bankName: detail.bankName,
        accountHolderName: detail.accountHolderName,
        accountNumber: detail.accountNumber,
        ifscCode: detail.ifscCode,
      });
    }
  }, [open, detail, form]);


  async function onSubmit(data: BankDetailFormValues) {
    await updateBankDetail(detail.id, data);
    toast({ title: 'Success', description: 'Bank account has been updated.' });
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant='outline' size='icon' className='h-8 w-8'>
          <Edit className='h-4 w-4' />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Bank Account</DialogTitle>
          <DialogDescription>
            Update the details of your bank account.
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
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
