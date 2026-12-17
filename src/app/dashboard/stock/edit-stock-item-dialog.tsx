'use client';

import * as React from 'react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import type { StockItem } from '@/lib/types';
import { Edit } from 'lucide-react';

const itemFormSchema = z.object({
  name: z.string().min(1, 'Item name is required.'),
  categoryId: z.string().min(1, 'Please select a category.'),
  quantity: z.coerce.number().min(0, 'Quantity cannot be negative.'),
  unit: z.string().min(1, 'Unit is required (e.g., pcs, kg, ltr).'),
  reorderLevel: z.coerce.number().min(0, 'Re-order level cannot be negative.'),
});

type ItemFormValues = z.infer<typeof itemFormSchema>;

export function EditStockItemDialog({ item }: { item: StockItem }) {
    const { updateStockItem, stockCategories } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
  
    const form = useForm<ItemFormValues>({
      resolver: zodResolver(itemFormSchema),
      defaultValues: { name: item.name, categoryId: item.categoryId, quantity: item.quantity, unit: item.unit, reorderLevel: item.reorderLevel },
    });
  
    async function onSubmit(data: ItemFormValues) {
      try {
        await updateStockItem(item.id, data);
        toast({ title: 'Success', description: 'Stock item updated.' });
        setOpen(false);
      } catch (e: unknown) {
        toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
      }
    }
  
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild><Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button></DialogTrigger>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Stock Item</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => <FormItem><FormLabel>Item Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>} />
              <FormField control={form.control} name="categoryId" render={({ field }) => <FormItem><FormLabel>Category</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select a category" /></SelectTrigger></FormControl><SelectContent>{stockCategories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} />
              <FormField control={form.control} name="quantity" render={({ field }) => <FormItem><FormLabel>Current Quantity</FormLabel><FormControl><Input type="number" {...field} readOnly /></FormControl><FormMessage /></FormItem>} />
              <FormField control={form.control} name="unit" render={({ field }) => <FormItem><FormLabel>Unit</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>} />
              <FormField control={form.control} name="reorderLevel" render={({ field }) => <FormItem><FormLabel>Re-order Level</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>} />
              <DialogFooter><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Save Changes</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    );
  }
