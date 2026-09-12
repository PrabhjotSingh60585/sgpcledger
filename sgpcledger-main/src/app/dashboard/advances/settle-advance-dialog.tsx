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
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import type { Advance } from '@/lib/types';
import { Textarea } from '@/components/ui/textarea';
import { useData } from '@/context/data-context';
import { sendAdvanceSettlementNotificationAction } from '@/app/actions';

const settleAdvanceFormSchema = z.object({
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0.'),
  budget: z.string().min(1, 'Please enter a budget purpose.'),
  description: z.string().optional(),
});

type SettleAdvanceFormValues = z.infer<typeof settleAdvanceFormSchema>;

interface SettleAdvanceDialogProps {
    advance: Advance;
}

export function SettleAdvanceDialog({ advance }: SettleAdvanceDialogProps) {
  const { user } = useUser();
  const { addAdvance } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();

  const outstandingBalance = (advance.approvedAmount || advance.amount) - advance.adjustedAmount;
  
  const form = useForm<SettleAdvanceFormValues>({
    resolver: zodResolver(settleAdvanceFormSchema),
    defaultValues: {
      amount: outstandingBalance,
      budget: `Carried forward from '${advance.budget}'`,
      description: `Settlement for advance ${advance.id}`,
    },
  });

  async function onSubmit(data: SettleAdvanceFormValues) {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'User not logged in',
        description: 'You must be logged in to request an advance.',
      });
      return;
    }
    
    try {
        addAdvance({
            userId: user.uid,
            partyId: advance.partyId,
            date: new Date().toISOString(),
            amount: data.amount,
            budget: data.budget,
            description: data.description || '',
            requestId: `settlement_${advance.id}`,
        });
        
        sendAdvanceSettlementNotificationAction({
          employeeName: (user as any)?.displayName || user?.email || 'Staff Member',
          advanceId: advance.id,
          purpose: data.budget,
          adjustedAmount: data.amount,
          remainingBalance: Math.max(0, outstandingBalance - data.amount),
          settledBy: (user as any)?.displayName || user?.email || 'Accounts Desk',
        }).catch(err => console.warn('[Advance Settlement Notice]:', err));

        toast({
          title: 'Settlement Draft Created',
          description: `A new advance draft has been created. Please find and submit it from the 'Drafts' tab.`,
        });

        setOpen(false);
        form.reset();
    } catch (error) {
        console.error("Error submitting settlement request:", error);
        toast({
            variant: 'destructive',
            title: 'Submission Failed',
            description: 'Could not submit your settlement request.',
        });
    }
  }
  
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">Settle</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Settle Outstanding Balance</DialogTitle>
          <DialogDescription>
            Create a new advance request for the remaining balance of this advance. This will require admin approval.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Amount to Settle (INR)</FormLabel>
                  <FormControl>
                    <Input type="number" {...field} readOnly />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
              control={form.control}
              name="budget"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>New Budget / Purpose</FormLabel>
                  <FormControl>
                    <Textarea placeholder="e.g., Carried forward for project expenses" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create Draft</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
