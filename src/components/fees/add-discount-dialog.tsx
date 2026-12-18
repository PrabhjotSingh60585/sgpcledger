'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PlusCircle, Loader2 } from 'lucide-react';
import type { FeeDiscount } from '@/lib/types';

const discountFormSchema = z.object({
  name: z.string().min(1, 'Concession name is required.'),
  admissionType: z.enum(['New', 'Old', 'All']),
  discountType: z.enum(['Percentage', 'Fixed']),
  value: z.coerce.number().min(0.01, 'Discount value must be greater than zero.'),
});

type FormValues = z.infer<typeof discountFormSchema>;

export function AddDiscountDialog({ discount, trigger }: { discount?: FeeDiscount, trigger?: React.ReactNode }) {
  const { addFeeDiscount, updateFeeDiscount } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(discountFormSchema),
    defaultValues: discount ? {
      name: discount.name,
      admissionType: discount.admissionType,
      discountType: discount.discountType,
      value: discount.value,
    } : {
      name: '',
      admissionType: 'All',
      discountType: 'Percentage',
      value: 0,
    },
  });

  React.useEffect(() => {
    if (open && discount) {
        form.reset({
            name: discount.name,
            admissionType: discount.admissionType,
            discountType: discount.discountType,
            value: discount.value,
        });
    } else if (open) {
        form.reset({
            name: '',
            admissionType: 'All',
            discountType: 'Percentage',
            value: 0,
        });
    }
  }, [open, discount, form]);

  async function onSubmit(data: FormValues) {
    setIsSubmitting(true);
    try {
      if (discount) {
        await updateFeeDiscount(discount.id, data);
        toast({ title: 'Success', description: 'Discount rule updated.' });
      } else {
        await addFeeDiscount({
          ...data,
          isActive: true,
        });
        toast({ title: 'Success', description: 'New discount rule created.' });
      }
      setOpen(false);
      form.reset();
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" className="rounded-xl border-orange-200 text-orange-600 hover:bg-orange-50">
            <PlusCircle className="mr-2 h-4 w-4" /> ADD DISCOUNT
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-[2rem] border-none shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-black">{discount ? 'Modify' : 'Create'} Discount Rule</DialogTitle>
          <DialogDescription>Set up concessions for specific student groups.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
            <FormField control={form.control} name="name" render={({ field }) => (
              <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Concession Name*</FormLabel>
                <FormControl><Input {...field} placeholder="e.g., Sibling Discount" className="h-11 rounded-2xl bg-muted/50 border-none font-bold" /></FormControl><FormMessage /></FormItem>
            )} />
            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="admissionType" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Admission Type*</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold"><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent className="rounded-2xl"><SelectItem value="New">New</SelectItem><SelectItem value="Old">Old</SelectItem><SelectItem value="All">All</SelectItem></SelectContent>
                  </Select><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="discountType" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Value Type*</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold"><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent className="rounded-2xl"><SelectItem value="Percentage">Percentage (%)</SelectItem><SelectItem value="Fixed">Fixed Amount</SelectItem></SelectContent>
                  </Select><FormMessage /></FormItem>
              )} />
            </div>
            <FormField control={form.control} name="value" render={({ field }) => (
              <FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Discount Value*</FormLabel>
                <FormControl><Input type="number" step="0.01" {...field} className="h-14 rounded-2xl bg-muted/50 border-none font-black text-2xl" /></FormControl><FormMessage /></FormItem>
            )} />
            <DialogFooter>
              <Button type="button" variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" className="rounded-xl font-black px-8 shadow-lg bg-orange-500 hover:bg-orange-600 text-white" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {discount ? 'Update Rule' : 'Save Discount'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
