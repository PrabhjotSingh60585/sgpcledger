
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
import { Edit } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Party } from '@/lib/types';
import { useData } from '@/context/data-context';
import { Textarea } from '../ui/textarea';
import { getSupportedFinancialYears } from '@/context/financial-year-context';

const partyFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  type: z.enum(['Staff', 'Vendor', 'Contractor', 'Department', 'Budget Head', 'Grant', 'School', 'College']),
  tabCategory: z.enum(['vendors', 'contractors', 'staff', 'staff_advance']).optional(),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phoneNumber: z.string().optional(),
  address: z.string().optional(),
  preapprovedAmount: z.coerce.number().optional(),
  utilizedAmount: z.coerce.number().optional(),
  nature: z.enum(['Income', 'Expense']).optional(),
  fiscalYear: z.string().optional(),
});

type PartyFormValues = z.infer<typeof partyFormSchema>;

interface EditPartyDialogProps {
  party: Party;
}

export function EditPartyDialog({ party }: EditPartyDialogProps) {
  const { updateParty } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  
  const form = useForm<PartyFormValues>({
    resolver: zodResolver(partyFormSchema),
    defaultValues: {
      name: party.name,
      type: party.type as any,
      tabCategory: party.tabCategory,
      email: party.email || '',
      phoneNumber: party.phoneNumber || '',
      address: party.address || '',
      preapprovedAmount: party.preapprovedAmount || 0,
      utilizedAmount: party.utilizedAmount || 0,
      nature: party.nature || 'Expense',
      fiscalYear: party.fiscalYear || '',
    },
  });

  const partyType = form.watch('type');
  const isBudgetOrGrant = partyType === 'Budget Head' || partyType === 'Grant';

  React.useEffect(() => {
    if (open) {
        form.reset({
            name: party.name,
            type: party.type as any,
            tabCategory: party.tabCategory,
            email: party.email || '',
            phoneNumber: party.phoneNumber || '',
            address: party.address || '',
            preapprovedAmount: party.preapprovedAmount || 0,
            utilizedAmount: party.utilizedAmount || 0,
            nature: party.nature || 'Expense',
            fiscalYear: party.fiscalYear || '',
        });
    }
  }, [open, party, form]);

  async function onSubmit(data: PartyFormValues) {
    try {
      const updates: Partial<Party> = {
        name: data.name,
        type: data.type,
        email: data.email,
        phoneNumber: data.phoneNumber,
        address: data.address,
      };
      if (data.tabCategory) {
        updates.tabCategory = data.tabCategory;
        updates.category =
          data.tabCategory === 'staff_advance'
            ? 'Staff Advance'
            : data.tabCategory === 'staff'
              ? 'Staff'
              : data.tabCategory === 'contractors'
                ? 'Contractor'
                : 'Vendor';
      }

      if (isBudgetOrGrant) {
        updates.preapprovedAmount = data.preapprovedAmount;
        updates.utilizedAmount = data.utilizedAmount;
        updates.nature = data.nature;
      }

      if (data.type === 'Grant') {
        updates.fiscalYear = data.fiscalYear || '';
      }

      await updateParty(party.id, party.userId, updates);
      toast({
        title: 'Beneficiary Updated',
        description: `"${data.name}" has been successfully updated.`,
      });
      setOpen(false);
    } catch (error) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not update beneficiary. Please try again.',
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
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Beneficiary</DialogTitle>
          <DialogDescription>Update the details for {party.name}.</DialogDescription>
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
                        <Input {...field} />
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
                    <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                        <SelectTrigger>
                            <SelectValue placeholder="Select a type" />
                        </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                        <SelectItem value="Staff">Staff</SelectItem>
                        <SelectItem value="Vendor">Vendor</SelectItem>
                        <SelectItem value="Contractor">Contractor</SelectItem>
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

            {!isBudgetOrGrant && (
                <FormField
                control={form.control}
                name="tabCategory"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Directory Tab Category</FormLabel>
                    <Select
                      onValueChange={(val) => field.onChange(val === 'auto' ? undefined : val)}
                      value={field.value || 'auto'}
                    >
                        <FormControl>
                        <SelectTrigger>
                            <SelectValue placeholder="Auto (Match by Type & Staff Name)" />
                        </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                        <SelectItem value="auto">Auto (Match by Type & Staff Name)</SelectItem>
                        <SelectItem value="vendors">Vendors</SelectItem>
                        <SelectItem value="contractors">Contractors</SelectItem>
                        <SelectItem value="staff">Staff</SelectItem>
                        <SelectItem value="staff_advance">Staff Advance</SelectItem>
                        </SelectContent>
                    </Select>
                    <FormMessage />
                    </FormItem>
                )}
                />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Email</FormLabel>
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
                  <FormLabel>Physical Address</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Full postal address..." {...field} />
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
                      <FormLabel>Current Allotment</FormLabel>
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
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
