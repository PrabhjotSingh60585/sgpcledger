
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
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { PlusCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { Party } from '@/lib/types';
import { Textarea } from '../ui/textarea';
import { sendBudgetAllocationNotificationAction, sendGrantSanctionNotificationAction } from '@/app/actions';
import { getCurrentFinancialYear, getSupportedFinancialYears } from '@/context/financial-year-context';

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

interface AddPartyDialogProps {
  trigger?: React.ReactNode;
  onSuccess?: () => void;
  preselectedType?: PartyFormValues['type'];
  allowedTypes?: PartyFormValues['type'][];
  onGrantAdvanceRequested?: (grantId: string, amount: number) => void;
}

const DEFAULT_PARTY_TYPES: PartyFormValues['type'][] = [
  'Staff',
  'Vendor',
  'Contractor',
  'Department',
  'School',
  'College',
  'Budget Head',
  'Grant',
];

export function AddPartyDialog({ trigger, onSuccess, preselectedType, allowedTypes, onGrantAdvanceRequested }: AddPartyDialogProps) {
  const { addParty, currentUser } = useData();
  const typeOptions = allowedTypes && allowedTypes.length > 0 ? allowedTypes : DEFAULT_PARTY_TYPES;
  const [open, setOpen] = React.useState(false);
  const [recordGrantAdvance, setRecordGrantAdvance] = React.useState(false);
  const [grantAdvanceAmount, setGrantAdvanceAmount] = React.useState('');
  const { toast } = useToast();
  const form = useForm<PartyFormValues>({
    resolver: zodResolver(partyFormSchema),
    defaultValues: {
      name: '',
      type: preselectedType || 'Staff',
      tabCategory: undefined,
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
    const requestedAdvanceAmount = Number(grantAdvanceAmount);
    if (data.type === 'Grant' && recordGrantAdvance && onGrantAdvanceRequested) {
      const sanctionedAmount = Number(data.preapprovedAmount ?? 0);
      if (!Number.isFinite(requestedAdvanceAmount) || requestedAdvanceAmount <= 0) {
        toast({ variant: 'destructive', title: 'Enter Advance Amount', description: 'Advance received must be greater than zero.' });
        return;
      }
      if (!Number.isFinite(sanctionedAmount) || sanctionedAmount <= 0 || requestedAdvanceAmount > sanctionedAmount) {
        toast({ variant: 'destructive', title: 'Sanction Ceiling Exceeded', description: 'Advance received cannot exceed the sanctioned grant amount.' });
        return;
      }
    }
    try {
      const category =
        data.tabCategory === 'staff_advance'
          ? 'Staff Advance'
          : data.tabCategory === 'staff'
            ? 'Staff'
            : data.tabCategory === 'contractors'
              ? 'Contractor'
              : data.tabCategory === 'vendors'
                ? 'Vendor'
                : undefined;
      const createdPartyId = await addParty(
        {
          ...data,
          ...(data.tabCategory ? { tabCategory: data.tabCategory, category } : {}),
          fiscalYear: data.type === 'Grant' ? data.fiscalYear : undefined,
        },
        currentUser.uid
      );
      if (data.type === 'Grant' && recordGrantAdvance && onGrantAdvanceRequested && !createdPartyId) {
        throw new Error('The grant was not saved; advance recording cannot begin.');
      }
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
      setRecordGrantAdvance(false);
      setGrantAdvanceAmount('');
      if (onSuccess) onSuccess();
      if (data.type === 'Grant' && recordGrantAdvance && onGrantAdvanceRequested && createdPartyId) {
        onGrantAdvanceRequested(createdPartyId, requestedAdvanceAmount);
      }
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
                        {typeOptions.map((option) => (
                          <SelectItem key={option} value={option}>
                            {option}
                          </SelectItem>
                        ))}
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
            {partyType === 'Grant' && onGrantAdvanceRequested && (
              <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900 dark:bg-blue-950/30">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="record-advance-received-with-grant"
                    checked={recordGrantAdvance}
                    onCheckedChange={(checked) => {
                      setRecordGrantAdvance(checked === true);
                      if (checked !== true) setGrantAdvanceAmount('');
                    }}
                    className="mt-0.5"
                  />
                  <div className="space-y-1">
                    <Label htmlFor="record-advance-received-with-grant" className="font-semibold">
                      Add Advance Received
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      After creating the sanctioned grant, confirm the receiving management bank account,
                      receipt date and voucher. No advance is posted until you confirm.
                    </p>
                  </div>
                </div>
                {recordGrantAdvance && (
                  <div className="space-y-1.5 pl-7">
                    <Label htmlFor="grant-initial-advance-amount">Advance Received Amount (₹)</Label>
                    <Input
                      id="grant-initial-advance-amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      max={Number(form.watch('preapprovedAmount') || 0) > 0 ? Number(form.watch('preapprovedAmount')) : undefined}
                      value={grantAdvanceAmount}
                      onChange={(event) => setGrantAdvanceAmount(event.target.value)}
                      placeholder="Amount received against this sanctioned grant"
                      required
                    />
                    <p className="text-xs text-muted-foreground">Must be within the sanctioned grant ceiling.</p>
                  </div>
                )}
              </div>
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
