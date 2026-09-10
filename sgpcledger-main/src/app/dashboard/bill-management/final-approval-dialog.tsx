'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { ShieldCheck, CheckSquare, XCircle } from 'lucide-react';
import { PurchaseOrder } from '@/lib/types';

const approvalFormSchema = z.object({
  remarks: z.string().optional(),
});

type FormValues = z.infer<typeof approvalFormSchema>;

export function FinalApprovalDialog({ po }: { po: PurchaseOrder }) {
  const { updatePurchaseOrder, currentUser } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(approvalFormSchema),
    defaultValues: { remarks: '' },
  });

  const handleAction = async (status: 'Approved' | 'Rejected by Branch') => {
    try {
      await updatePurchaseOrder(po.id, po.branchId, {
        status,
        approvalDetails: {
          approvedBy: currentUser?.uid || '',
          approvedAt: new Date().toISOString(),
          remarks: form.getValues('remarks') || '',
        },
      });
      toast({ title: 'Success', description: `Purchase Order ${status === 'Approved' ? 'approved' : 'rejected'}.` });
      setOpen(false);
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><ShieldCheck className="mr-2 h-4 w-4" /> Final Approval</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Authorize Purchase Order</DialogTitle>
          <DialogDescription>Provide final approval for the procurement of items listed in this PO.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form className="space-y-4">
            <FormField control={form.control} name="remarks" render={({ field }) => (
              <FormItem>
                <FormLabel>Management Remarks (Optional)</FormLabel>
                <FormControl><Textarea {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button type="button" variant="destructive" onClick={() => handleAction('Rejected by Branch')}><XCircle className="mr-2 h-4 w-4" /> Reject</Button>
              <Button type="button" onClick={() => handleAction('Approved')}><CheckSquare className="mr-2 h-4 w-4" /> Approve for Payment</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
