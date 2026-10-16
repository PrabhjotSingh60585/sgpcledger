
'use client';

import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useFieldArray } from 'react-hook-form';
import { z } from 'zod';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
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
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useData } from '@/context/data-context';
import { cn } from '@/lib/utils';
import { CalendarIcon, PlusCircle, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

const advanceFormSchema = z.object({
  date: z.date({ required_error: 'A date is required.' }),
  items: z
    .array(
      z.object({
        amount: z.coerce.number().min(0.01, 'Amount must be greater than 0.'),
        budget: z.string().min(1, 'Please enter a purpose.'),
      })
    )
    .min(1, 'Please add at least one item.'),
  userId: z.string().optional(),
});

type AdvanceFormValues = z.infer<typeof advanceFormSchema>;

export function AddAdvanceSheet() {
  const { addParty, allUsers, currentUser, currentUserRole } = useData();
  const [open, setOpen] = React.useState(false);
  const { toast } = useToast();
  
  const isAdmin = currentUserRole === 'admin';
  
  const form = useForm<AdvanceFormValues>({
    resolver: zodResolver(advanceFormSchema),
    defaultValues: {
      date: new Date(),
      items: [{ amount: 0, budget: '' }],
      userId: '',
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'items',
  });

  function onSubmit(data: AdvanceFormValues) {
    let usersToUpdate: { uid: string }[] = [];
    let toastMessage = '';
    
    if (isAdmin) {
        if (data.userId) {
            if(data.userId === 'all') {
                usersToUpdate = allUsers.filter(u => u.uid !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
                toastMessage = `Budget(s) have been added for all ${usersToUpdate.length} users.`;
            } else {
                usersToUpdate = allUsers.filter(u => u.uid === data.userId);
                toastMessage = `Budget(s) have been added for the selected user.`;
            }
        }
    } else if (currentUser) {
        usersToUpdate = [{ uid: currentUser.uid }];
        toastMessage = 'Your new budget(s) have been added.';
    }


    if (usersToUpdate.length > 0) {
        usersToUpdate.forEach(user => {
            data.items.forEach((item) => {
                addParty({
                  name: item.budget,
                  type: 'Budget Head',
                  preapprovedAmount: item.amount,
                  utilizedAmount: 0,
                }, user.uid);
            });
        });
        toast({ title: 'Budgets Added', description: toastMessage });
    } else {
        toast({ variant: 'destructive', title: 'Target Required', description: 'Please select a user.' });
        return;
    }

    setOpen(false);
    form.reset({
      date: new Date(),
      items: [{ amount: 0, budget: '' }],
      userId: '',
    });
  }
  
  const nonAdminUsers = allUsers.filter(u => u.uid !== '8zH7VYp5CzOTFTowKJiwcPf9f023');

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Budget
        </Button>
      </SheetTrigger>
      <SheetContent className="sm:max-w-xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Add Manual Budget</SheetTitle>
          <SheetDescription>
             {isAdmin 
                ? 'Create pre-approved budgets for one or all users. This will create new "Budget Head" items for them.'
                : 'Create new budgets for yourself. These will appear as "Budget Heads".'
             }
          </SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col h-full">
            <div className="space-y-6 py-6 flex-1">
              
                {isAdmin && (
                  <div className="space-y-4 rounded-md border p-4">
                    <p className='text-sm font-medium'>Target User</p>
                    <p className='text-xs text-muted-foreground'>Assign this budget to a specific user or all users.</p>
                    <FormField
                        control={form.control}
                        name="userId"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Assign Budget to User</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || ''}>
                            <FormControl>
                                <SelectTrigger>
                                <SelectValue placeholder="Select a user" />
                                </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                                <SelectItem value="all">All Users (Non-Admins)</SelectItem>
                                {nonAdminUsers.map((user) => (
                                <SelectItem key={user.uid} value={user.uid}>
                                    {user.displayName || user.email}
                                </SelectItem>
                                ))}
                            </SelectContent>
                            </Select>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                   </div>
                )}
              
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant={'outline'}
                            className={cn(
                              'w-full pl-3 text-left font-normal',
                              !field.value && 'text-muted-foreground'
                            )}
                          >
                            {field.value ? format(field.value, 'PPP') : <span>Pick a date</span>}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="space-y-4">
                <p className="text-sm font-medium">Budget Items</p>
                {fields.map((field, index) => (
                  <div
                    key={field.id}
                    className="grid grid-cols-1 gap-4 rounded-md border p-4 sm:grid-cols-12"
                  >
                    <FormField
                      control={form.control}
                      name={`items.${index}.amount`}
                      render={({ field }) => (
                        <FormItem className="sm:col-span-5">
                          <FormLabel>Amount (INR)</FormLabel>
                          <FormControl>
                            <Input type="number" placeholder="e.g., 5000" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`items.${index}.budget`}
                      render={({ field }) => (
                        <FormItem className="sm:col-span-6">
                          <FormLabel>Budget Name</FormLabel>
                          <FormControl>
                            <Textarea placeholder="e.g., Annual Function" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="flex items-end sm:col-span-1">
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        onClick={() => remove(index)}
                        disabled={fields.length <= 1}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => append({ amount: 0, budget: '' })}
              >
                <PlusCircle className="mr-2 h-4 w-4" />
                Add Another Item
              </Button>
            </div>

            <SheetFooter className="mt-auto">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
