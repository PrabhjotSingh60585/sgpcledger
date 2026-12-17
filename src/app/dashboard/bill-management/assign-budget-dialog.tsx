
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Wallet, Send, User, Edit } from 'lucide-react';
import { PurchaseOrder } from '@/lib/types';
import { ScrollArea } from '@/components/ui/scroll-area';

const assignBudgetFormSchema = z.object({
  budgetHeadId: z.string().min(1, 'Please select a budget head.'),
  assignedToUserIds: z.array(z.string()).min(1, 'Please select at least one committee member.').max(3, 'You can select up to 3 members.'),
});

type FormValues = z.infer<typeof assignBudgetFormSchema>;

export function AssignBudgetDialog({ po, mode = 'assign' }: { po: PurchaseOrder, mode?: 'assign' | 'update' }) {
  const { parties, updatePurchaseOrder, teamMembers } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);

  const budgetHeads = React.useMemo(() => parties.filter(p => p.type === 'Budget Head' || p.type === 'Grant'), [parties]);
  
  const committeeMembers = React.useMemo(() => {
      return (teamMembers || []);
  }, [teamMembers]);

  const isBudgetPreselected = !!po.budgetHeadId;

  const form = useForm<FormValues>({
    resolver: zodResolver(assignBudgetFormSchema),
    defaultValues: {
      budgetHeadId: po.budgetHeadId || '',
      assignedToUserIds: po.assignedToUserIds || [],
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({ 
          budgetHeadId: po.budgetHeadId || '',
          assignedToUserIds: po.assignedToUserIds || [],
      });
    }
  }, [open, po, form]);

  async function onSubmit(data: FormValues) {
    try {
      await updatePurchaseOrder(po.id, po.branchId, {
        budgetHeadId: data.budgetHeadId,
        assignedToUserIds: data.assignedToUserIds,
        status: 'With Purchase Committee',
      });
      toast({ title: 'Success', description: mode === 'assign' ? 'Purchase Order sent to the committee.' : 'Committee assignment updated.' });
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {mode === 'assign' ? (
            <Button size="sm"><Wallet className="mr-2 h-4 w-4" /> {isBudgetPreselected ? 'Assign Committee' : 'Assign Budget'}</Button>
        ) : (
            <Button size="sm" variant="outline"><Edit className="mr-2 h-4 w-4" /> Update Assignment</Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isBudgetPreselected ? 'Assign Committee' : (mode === 'assign' ? 'Assign Budget & Committee' : 'Update Assignment')}</DialogTitle>
          <DialogDescription>
            {isBudgetPreselected 
              ? `Budget is already pre-selected. Assign up to 3 committee members to handle this purchase.`
              : `Select a budget head and up to 3 committee members to handle this purchase.`}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {!isBudgetPreselected && (
                <FormField
                control={form.control}
                name="budgetHeadId"
                render={({ field }) => (
                    <FormItem>
                    <FormLabel>Budget Head</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                        <SelectTrigger>
                            <SelectValue placeholder="Select a budget head" />
                        </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                        {budgetHeads.map(b => (
                            <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                        ))}
                        </SelectContent>
                    </Select>
                    <FormMessage />
                    </FormItem>
                )}
                />
            )}

            <FormField
              control={form.control}
              name="assignedToUserIds"
              render={() => (
                <FormItem>
                  <FormLabel>Committee Members (Select 1-3)</FormLabel>
                  <ScrollArea className="h-48 rounded-md border p-4">
                    <div className="space-y-2">
                      {committeeMembers.length > 0 ? (
                        committeeMembers.map((member) => (
                          <FormField
                            key={member.id}
                            control={form.control}
                            name="assignedToUserIds"
                            render={({ field }) => {
                              return (
                                <FormItem
                                  key={member.id}
                                  className="flex flex-row items-start space-x-3 space-y-0"
                                >
                                  <FormControl>
                                    <Checkbox
                                      checked={field.value?.includes(member.id)}
                                      onCheckedChange={(checked) => {
                                        return checked
                                          ? field.onChange([...field.value, member.id])
                                          : field.onChange(
                                              field.value?.filter(
                                                (value) => value !== member.id
                                              )
                                            )
                                      }}
                                    />
                                  </FormControl>
                                  <FormLabel className="text-sm font-normal">
                                    {member.name} ({member.email})
                                  </FormLabel>
                                </FormItem>
                              )
                            }}
                          />
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground italic">No team members found. Add them in User Management.</p>
                      )}
                    </div>
                  </ScrollArea>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">
                <Send className="mr-2 h-4 w-4" /> {mode === 'assign' ? 'Send to Committee' : 'Update Assignment'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
