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
import { Edit } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Advance } from '@/lib/types';
import { useData } from '@/context/data-context';
import { Checkbox } from '../ui/checkbox';
import { Textarea } from '../ui/textarea';

const formSchema = z.object({
  amount: z.coerce.number().min(0.01, 'Amount must be greater than 0.'),
  description: z.string().min(1, 'Description is required.'),
  underPrincipalApproval: z.boolean().optional(),
  underSgpcPermission: z.boolean().optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface EditAdvanceRequestDialogProps {
  advance: Advance;
}

export function EditAdvanceRequestDialog({ advance }: EditAdvanceRequestDialogProps) {
  const { updateAdvance, currentUserRole } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      amount: advance.amount,
      description: advance.description,
      underPrincipalApproval: advance.underPrincipalApproval,
      underSgpcPermission: advance.underSgpcPermission,
    },
  });
  
  const amount = form.watch('amount');

  React.useEffect(() => {
    if (amount <= 4000) {
      if (!form.getValues('underPrincipalApproval')) {
        form.setValue('underPrincipalApproval', true);
      }
    }
  }, [amount, form]);

  React.useEffect(() => {
    if (open) {
        form.reset({
            amount: advance.amount,
            description: advance.description,
            underPrincipalApproval: advance.underPrincipalApproval,
            underSgpcPermission: advance.underSgpcPermission,
        });
    }
  }, [open, advance, form]);


  async function onSubmit(data: FormValues) {
    try {
      const updates: Partial<Advance> = { 
          amount: data.amount,
          description: data.description,
          underPrincipalApproval: data.underPrincipalApproval,
          underSgpcPermission: data.underSgpcPermission,
      };

      const isAdmin = currentUserRole === 'admin';

      // If user edits an item that was already in review for the summary,
      // it should go back to being a draft so they can re-submit it to the summary.
      // Admin edits should not change the status.
      if (!isAdmin && ((advance.status as string) === 'IN_SUMMARY' || (advance.status as string) === 'review')) {
        updates.status = 'Draft';
      }
      
      await updateAdvance(advance.id, advance.userId, updates);

      if (!isAdmin && ((advance.status as string) === 'IN_SUMMARY' || (advance.status as string) === 'review')) {
        toast({
            title: 'Advance Updated',
            description: `The request has been updated and moved back to drafts for re-submission.`,
        });
      } else {
         toast({
            title: 'Advance Updated',
            description: `The request details have been successfully updated.`,
        });
      }
      
      setOpen(false);
    } catch (error: unknown) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: 'Could not update the advance. Please try again.',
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Advance Request</DialogTitle>
          <DialogDescription>
            Modify the details for this advance request.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
             <div className="space-y-2">
              <p className="text-sm font-medium">Budget/Purpose:</p>
              <p className="text-sm text-muted-foreground font-semibold">{advance.budget}</p>
            </div>
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Amount (INR)</FormLabel>
                  <FormControl>
                    <Input type="number" {...field} />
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
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="space-y-4">
                 <FormField
                    control={form.control}
                    name="underPrincipalApproval"
                    render={({ field }) => (
                        <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                            <FormControl>
                                <Checkbox
                                    checked={field.value}
                                    onCheckedChange={(checked) => {
                                        field.onChange(checked)
                                        if (checked) {
                                            form.setValue('underSgpcPermission', false)
                                        }
                                    }}
                                    disabled={amount <= 4000}
                                />
                            </FormControl>
                            <FormLabel className="font-normal leading-none">
                                Under Principal Rights
                            </FormLabel>
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="underSgpcPermission"
                    render={({ field }) => (
                        <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                            <FormControl>
                                <Checkbox
                                    checked={field.value}
                                    onCheckedChange={(checked) => {
                                        field.onChange(checked);
                                        if (checked) {
                                            form.setValue('underPrincipalApproval', false);
                                        }
                                    }}
                                />
                            </FormControl>
                            <FormLabel className="font-normal leading-none">
                                Purchase after S.G.P.C. Permissions
                            </FormLabel>
                        </FormItem>
                    )}
                />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save Changes</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
