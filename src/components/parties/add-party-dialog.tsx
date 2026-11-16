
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
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PlusCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { Party } from '@/lib/types';
import { Textarea } from '../ui/textarea';
import { sendBudgetAllocationNotificationAction, sendGrantSanctionNotificationAction } from '@/app/actions';
import { getCurrentFinancialYear, getSupportedFinancialYears } from '@/context/financial-year-context';

const partyFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  type: z.enum(['Staff', 'Vendor', 'Department', 'Budget Head', 'Grant', 'School', 'College']),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phoneNumber: z.string().optional(),
  address: z.string().optional(),
  preapprovedAmount: z.coerce.number().optional(),
  utilizedAmount: z.coerce.number().optional(),
  nature: z.enum(['Income', 'Expense']).optional(),
  fiscalYear: z.string().optional(),
});

type PartyFormValues = z.infer<typeof partyFormSchema>;

interface AddPartyDialogProps {
  trigger?: React.ReactNode;
  onSuccess?: () => void;
  preselectedType?: PartyFormValues['type'];
}

export function AddPartyDialog({ trigger, onSuccess, preselectedType }: AddPartyDialogProps) {
  const { addParty, currentUser } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  const form = useForm<PartyFormValues>({
    resolver: zodResolver(partyFormSchema),
    defaultValues: {
      name: '',
      type: preselectedType || 'Staff',
      email: '',
      phoneNumber: '',
      address: '',
      preapprovedAmount: 0,
      utilizedAmount: 0,
      nature: 'Expense',
      fiscalYear: getCurrentFinancialYear(),
    },
  });
  
  const partyType = form.watch('type');

  async function onSubmit(data: PartyFormValues) {
    if (!currentUser) {
        toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in.' });
        return;
    }
    try {
      await addParty(
        { ...data, fiscalYear: data.type === 'Grant' ? data.fiscalYear : undefined },
        currentUser.uid
      );
      if (data.type === 'Budget Head') {
        sendBudgetAllocationNotificationAction({
          headName: data.name,
          category: data.nature || 'Expense',
          preapprovedAmount: Number(data.preapprovedAmount) || 0,
          allocatingAuthority: (currentUser as any)?.displayName || currentUser?.email || 'Central Administration',
        }).catch(err => console.warn('[Budget Allocation Email Notice]:', err));
      } else if (data.type === 'Grant') {
        sendGrantSanctionNotificationAction({
          grantName: data.name,
          sanctionedAmount: Number(data.preapprovedAmount) || 0,
          sanctionedBy: (currentUser as any)?.displayName || currentUser?.email || 'Central Administration',
        }).catch(err => console.warn('[Grant Sanction Email Notice]:', err));
      }
      toast({
        title: 'Beneficiary Created',
        description: `"${data.name}" has been successfully created.`,
      });
      setOpen(false);
      form.reset();
      if (onSuccess) onSuccess();
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not create beneficiary. Please try again.',
      });
    }
  }

  const dialogTrigger = trigger || (
    <Button>
      <PlusCircle className="mr-2 h-4 w-4" />
      Add Beneficiary
    </Button>
  );
  
  const isBudgetOrGrant = partyType === 'Budget Head' || partyType === 'Grant';

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{dialogTrigger}</DialogTrigger>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create New Beneficiary</DialogTitle>
          <DialogDescription>
            Add a new staff member, vendor, department, or budget head.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Full Name / Title</FormLabel>
                    <FormControl>
                        <Input placeholder="e.g., John Doe" {...field} />
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />
                <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Type</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                        <SelectItem value="Staff">Staff</SelectItem>
                        <SelectItem value="Vendor">Vendor</SelectItem>
                        <SelectItem value="Department">Department</SelectItem>
                        <SelectItem value="School">School</SelectItem>
                        <SelectItem value="College">College</SelectItem>
                        <SelectItem value="Budget Head">Budget Head</SelectItem>
                        <SelectItem value="Grant">Grant</SelectItem>
                        </SelectContent>
                    </Select>
                    <FormMessage />
                    </FormItem>
                )}
                />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Email (Optional)</FormLabel>
                    <FormControl>
                        <Input type="email" placeholder="email@example.com" {...field} />
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />
                <FormField
                control={form.control}
                name="phoneNumber"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Phone Number</FormLabel>
                    <FormControl>
                        <Input placeholder="+91 ..." {...field} />
                    </FormControl>
                    <FormMessage />
                    </FormItem>
                )}
                />
            </div>

            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Physical Address (Optional)</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Full postal address for correspondence..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {isBudgetOrGrant && (
               <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t">
                <FormField
                  control={form.control}
                  name="preapprovedAmount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Opening Budget</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="e.g., 50000" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="utilizedAmount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Opening Utilization</FormLabel>
                      <FormControl>
                        <Input type="number" placeholder="e.g., 10000" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                 <FormField
                    control={form.control}
                    name="nature"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Nature</FormLabel>
                         <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select nature" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Income">Income</SelectItem>
                            <SelectItem value="Expense">Expense</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
               </div>
            )}

            {partyType === 'Grant' && (
              <FormField
                control={form.control}
                name="fiscalYear"
                render={({ field }) => (
                  <FormItem className="pt-2 border-t">
                    <FormLabel>Financial Year</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select financial year" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {getSupportedFinancialYears({ includeAll: false, pastYears: 8, futureYears: 2 }).map((year) => (
                          <SelectItem key={year} value={year}>{year}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create Beneficiary</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
