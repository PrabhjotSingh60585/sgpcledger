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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import type { Advance } from '@/lib/types';
import { Textarea } from '../ui/textarea';
import { useData } from '@/context/data-context';

const settleAdvanceFormSchema = z.object({
  settlementType: z.enum(['refund', 'payroll_recovery', 'carry_forward']),
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0.'),
  referenceNumber: z.string().min(1, 'Receipt / UTR / Payroll reference is required.'),
  description: z.string().optional(),
});

type SettleAdvanceFormValues = z.infer<typeof settleAdvanceFormSchema>;

interface SettleAdvanceDialogProps {
  advance: Advance;
}

export function SettleAdvanceDialog({ advance }: SettleAdvanceDialogProps) {
  const { user } = useUser();
  const { updateAdvance, addAdvance } = useData();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const { toast } = useToast();

  const advExtra = advance as Advance & Record<string, unknown>;
  const releasedBase = Number(advExtra.disbursedAmount ?? advance.approvedAmount ?? advance.amount ?? 0);
  const adjusted = Number(advance.adjustedAmount || 0);
  const refunded = Number(advExtra.verifiedRefundAmount || 0);
  const recovered = Number(advExtra.verifiedPayrollRecoveryAmount || 0);
  const outstandingBalance = Math.max(0, Math.round((releasedBase - adjusted - refunded - recovered) * 100) / 100);

  const form = useForm<SettleAdvanceFormValues>({
    resolver: zodResolver(settleAdvanceFormSchema),
    defaultValues: {
      settlementType: 'refund',
      amount: outstandingBalance > 0 ? outstandingBalance : 0,
      referenceNumber: '',
      description: `Settlement against advance ${advance.id}`,
    },
  });

  async function onSubmit(data: SettleAdvanceFormValues) {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'User not logged in',
        description: 'You must be logged in to record a settlement.',
      });
      return;
    }

    if (outstandingBalance <= 0) {
      toast({
        variant: 'destructive',
        title: 'No Outstanding Balance',
        description: 'This advance has zero remaining outstanding balance to settle.',
      });
      return;
    }

    if (data.amount > outstandingBalance) {
      toast({
        variant: 'destructive',
        title: 'Amount Exceeds Outstanding',
        description: `Settlement amount (₹${data.amount.toLocaleString('en-IN')}) cannot exceed remaining outstanding (₹${outstandingBalance.toLocaleString('en-IN')}).`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const now = new Date().toISOString();
      if (data.settlementType === 'refund') {
        const nextRefund = Math.round((refunded + data.amount) * 100) / 100;
        const remainingAfter = Math.round((outstandingBalance - data.amount) * 100) / 100;
        await updateAdvance(advance.id, advance.userId, {
          verifiedRefundAmount: nextRefund,
          lastSettlementRef: data.referenceNumber.trim(),
          lastSettlementAt: now,
          lastSettlementBy: user.uid,
          status: remainingAfter === 0 ? 'Settled' : advance.status,
        });
        toast({
          title: 'Refund Recorded',
          description: `Recorded ₹${data.amount.toLocaleString('en-IN')} refund (Ref: ${data.referenceNumber.trim()}) against advance ${advance.id}.`,
        });
      } else if (data.settlementType === 'payroll_recovery') {
        const nextScheduled = Math.round((Number(advExtra.scheduledPayrollRecoveryAmount || 0) + data.amount) * 100) / 100;
        await updateAdvance(advance.id, advance.userId, {
          scheduledPayrollRecoveryAmount: nextScheduled,
          recoveryScheduleRef: data.referenceNumber.trim(),
          recoveryScheduledAt: now,
          recoveryScheduledBy: user.uid,
        });
        toast({
          title: 'Payroll Recovery Scheduled',
          description: `Scheduled ₹${data.amount.toLocaleString('en-IN')} payroll recovery (Ref: ${data.referenceNumber.trim()}). Outstanding reduces once payroll posting is verified.`,
        });
      } else {
        await addAdvance({
          userId: user.uid,
          partyId: advance.partyId,
          budgetHeadId: advance.budgetHeadId,
          date: now,
          amount: data.amount,
          budget: `Carry Forward from '${advance.budget}'`,
          description: data.description || `Authorized carry-forward for advance ${advance.id} (Ref: ${data.referenceNumber.trim()})`,
          requestId: `carry_forward_${advance.id}`,
          carriedForwardFromId: advance.id,
        });
        toast({
          title: 'Carry-Forward Draft Created',
          description: `Linked carry-forward draft created for ₹${data.amount.toLocaleString('en-IN')}. Original advance liability remains open until approved.`,
        });
      }

      setOpen(false);
      form.reset();
    } catch (error: unknown) {
      console.error('Error recording advance settlement:', error);
      toast({
        variant: 'destructive',
        title: 'Settlement Failed',
        description: error instanceof Error ? error.message : 'Could not record advance settlement.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={outstandingBalance <= 0}>Settle</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Record Advance Settlement / Recovery</DialogTitle>
          <DialogDescription>
            Link a verified cash/bank refund, schedule a payroll recovery, or request an explicit carry-forward against remaining outstanding (₹{outstandingBalance.toLocaleString('en-IN')}).
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="settlementType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Settlement Action</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select settlement type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="refund">Verified Refund Receipt</SelectItem>
                      <SelectItem value="payroll_recovery">Schedule Payroll Recovery</SelectItem>
                      <SelectItem value="carry_forward">Explicit Carry-Forward Draft</SelectItem>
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
                    <Input type="number" step="0.01" max={outstandingBalance} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="referenceNumber"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Receipt / UTR / Payroll Reference</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. RCPT-2026-041 or UTR..." {...field} />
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
                  <FormLabel>Audit Notes</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting || outstandingBalance <= 0}>
                {isSubmitting ? 'Recording...' : 'Commit Settlement'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
