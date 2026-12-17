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
import { PlusCircle } from 'lucide-react';
import { AddCategoryDialog } from './add-category-dialog';

const itemFormSchema = z.object({
  name: z.string().min(1, 'Item name is required.'),
  categoryId: z.string().min(1, 'Please select a category.'),
  quantity: z.coerce.number().min(0, 'Quantity cannot be negative.'),
  unit: z.string().min(1, 'Unit is required (e.g., pcs, kg, ltr).'),
  reorderLevel: z.coerce.number().min(0, 'Re-order level cannot be negative.'),
});

type ItemFormValues = z.infer<typeof itemFormSchema>;

export function AddStockItemDialog({ preselectedCategoryId, trigger }: { preselectedCategoryId?: string, trigger?: React.ReactNode }) {
  const { addStockItem, stockCategories } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);

  const form = useForm<ItemFormValues>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: { name: '', categoryId: preselectedCategoryId || '', quantity: 0, unit: '', reorderLevel: 0 },
  });

  React.useEffect(() => {
    if (preselectedCategoryId) {
      form.setValue('categoryId', preselectedCategoryId);
    }
  }, [preselectedCategoryId, form]);

  async function onSubmit(data: ItemFormValues) {
    try {
      await addStockItem(data);
      toast({ title: 'Success', description: 'Stock item created.' });
      setOpen(false);
      form.reset({ name: '', categoryId: preselectedCategoryId || '', quantity: 0, unit: '', reorderLevel: 0 });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || <Button><PlusCircle className="mr-2 h-4 w-4" /> Add Item</Button>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add New Stock Item</DialogTitle></DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField control={form.control} name="name" render={({ field }) => <FormItem><FormLabel>Item Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>} />
            <FormField control={form.control} name="categoryId" render={({ field }) => (
              <FormItem>
                <div className="flex justify-between items-center">
                  <FormLabel>Category</FormLabel>
                  <AddCategoryDialog trigger={<Button type="button" variant="link" className="h-auto p-0 text-xs">Add new category</Button>} />
                </div>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {stockCategories.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="quantity" render={({ field }) => <FormItem><FormLabel>Opening Quantity (Transaction-Backed)</FormLabel><FormControl><Input type="number" {...field} value={0} readOnly disabled /></FormControl><p className="text-[11px] text-muted-foreground">New catalog items start at 0. Quantities update exclusively via linked transactions.</p><FormMessage /></FormItem>} />
            <FormField control={form.control} name="unit" render={({ field }) => <FormItem><FormLabel>Unit</FormLabel><FormControl><Input {...field} placeholder="e.g., pcs, kg, ltr" /></FormControl><FormMessage /></FormItem>} />
            <FormField control={form.control} name="reorderLevel" render={({ field }) => <FormItem><FormLabel>Re-order Level</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>} />
            <DialogFooter><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Add Item</Button></DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
