
'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { sendGrantPurchasePermissionNotificationAction } from '@/app/actions';
import { useData } from '@/context/data-context';
import { PlusCircle, Trash2 } from 'lucide-react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';

const permissionItemSchema = z.object({
  id: z.string(),
  name: z.string().min(1, "Item name is required."),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1."),
  rate: z.coerce.number().min(0, "Rate cannot be negative."),
  amount: z.coerce.number(),
});

const permissionFormSchema = z.object({
  grantId: z.string().min(1, "Please select a grant."),
  purpose: z.string().min(3, "Please describe the purpose and justification."),
  department: z.string().optional(),
  permissionDate: z.string().min(1, "Date is required."),
  items: z.array(permissionItemSchema).min(1, "At least one item is required."),
  totalAmount: z.coerce.number(),
});

type PermissionFormValues = z.infer<typeof permissionFormSchema>;

export function AddPurchasePermissionDialog() {
  const { parties, currentUser, addPurchasePermission } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);

  const grants = React.useMemo(() => {
    return (parties || []).filter(p => p.type === 'Grant');
  }, [parties]);

  const form = useForm<PermissionFormValues>({
    resolver: zodResolver(permissionFormSchema),
    defaultValues: {
      grantId: '',
      purpose: '',
      department: 'General Administration',
      permissionDate: new Date().toISOString().split('T')[0],
      items: [{ id: uuidv4(), name: '', quantity: 1, rate: 0, amount: 0 }],
      totalAmount: 0,
    },
  });
  
  const { fields, append, remove, update } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const watchedItems = form.watch('items');

  React.useEffect(() => {
    let total = 0;
    watchedItems.forEach((item, index) => {
      const quantity = Number(item.quantity) || 0;
      const rate = Number(item.rate) || 0;
      const amount = quantity * rate;
      if (item.amount !== amount) {
        update(index, { ...item, amount });
      }
      total += amount;
    });
    if (form.getValues('totalAmount') !== total) {
      form.setValue('totalAmount', total);
    }
  }, [watchedItems, form, update]);

  async function onSubmit(data: PermissionFormValues) {
    try {
      await addPurchasePermission(data);
      const selectedGrant = grants.find(g => g.id === data.grantId);
      sendGrantPurchasePermissionNotificationAction({
        permissionId: `PP-${Date.now().toString().slice(-6)}`,
        grantName: selectedGrant?.name || 'Institutional Grant Scheme',
        allowedAmount: data.totalAmount,
        sanctionedBy: (currentUser as any)?.displayName || currentUser?.email || 'Branch Administrator',
      }).catch(err => console.warn('[Grant Permission Notice]:', err));
      toast({ title: 'Success', description: 'Purchase permission created.' });
      setOpen(false);
      form.reset();
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <PlusCircle className="mr-2 h-4 w-4" /> Add Permission
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New Purchase Permission</DialogTitle>
          <DialogDescription>Create a new permission to purchase against a grant.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField control={form.control} name="grantId" render={({ field }) => (
                <FormItem>
                  <FormLabel>Grant</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger><SelectValue placeholder="Select a grant" /></SelectTrigger></FormControl>
                    <SelectContent>{grants.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="permissionDate" render={({ field }) => (
                <FormItem>
                  <FormLabel>Permission Date</FormLabel>
                  <FormControl><Input type="date" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField control={form.control} name="purpose" render={({ field }) => (
                <FormItem>
                  <FormLabel>Requisition Purpose & Justification *</FormLabel>
                  <FormControl><Input placeholder="e.g. Science lab equipment & glassware" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="department" render={({ field }) => (
                <FormItem>
                  <FormLabel>Department / School Wing</FormLabel>
                  <FormControl><Input placeholder="e.g. Senior Secondary Science Wing" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <div className="space-y-2">
              <FormLabel>Items</FormLabel>
              {fields.map((field, index) => (
                <div key={field.id} className="flex items-end gap-2 p-2 border rounded-md">
                  <FormField control={form.control} name={`items.${index}.name`} render={({ field }) => <FormItem className="flex-1"><FormLabel className='sr-only'>Item Name</FormLabel><FormControl><Input placeholder="Item Name" {...field} /></FormControl><FormMessage /></FormItem>} />
                  <FormField control={form.control} name={`items.${index}.quantity`} render={({ field }) => <FormItem className="w-24"><FormLabel className='sr-only'>Qty</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>} />
                  <FormField control={form.control} name={`items.${index}.rate`} render={({ field }) => <FormItem className="w-24"><FormLabel className='sr-only'>Rate</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>} />
                  <div className="w-24 text-sm text-right pr-2">₹ {form.watch(`items.${index}.amount`)}</div>
                  <Button type="button" variant="destructive" size="icon" onClick={() => remove(index)} disabled={fields.length <= 1}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => append({ id: uuidv4(), name: '', quantity: 1, rate: 0, amount: 0 })}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Item
              </Button>
            </div>
            
            <div className="flex justify-end font-bold text-lg">Total Amount: ₹ {form.watch('totalAmount')}</div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit">Create Permission</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
