'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PlusCircle, Trash2, Edit, Upload } from 'lucide-react';
import { PurchaseOrder } from '@/lib/types';
import { Label } from '@/components/ui/label';
import Image from 'next/image';

const poDocumentSchema = z.object({
  id: z.string(),
  url: z.string(),
  fileName: z.string(),
  type: z.literal('Requisition Order'),
  stage: z.literal('po'),
  uploadedAt: z.string(),
  uploadedBy: z.string(),
});

const poItemSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Item name is required.'),
  quantity: z.coerce.number().min(1, 'Quantity must be at least 1.'),
  weight: z.string().optional(),
  length: z.string().optional(),
  estimatedAmount: z.coerce.number().min(0, 'Estimated amount cannot be negative.'),
});

const poFormSchema = z.object({
  purpose: z.string().min(1, 'Purpose is required.'),
  items: z.array(poItemSchema).min(1, 'At least one item is required.'),
  documents: z.array(poDocumentSchema).optional(),
});

type POFormValues = z.infer<typeof poFormSchema>;

export function EditPurchaseOrderDialog({ po }: { po: PurchaseOrder }) {
  const { updatePurchaseOrder, currentUser } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const form = useForm<POFormValues>({
    resolver: zodResolver(poFormSchema),
    defaultValues: {
      purpose: po.purpose,
      items: po.items.map(i => ({ ...i, weight: i.weight || '', length: i.length || '' })),
      documents: po.documents.filter(d => d.stage === 'po') as any,
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'items',
  });
  
  const { fields: docFields, append: appendDoc, remove: removeDoc } = useFieldArray({
    control: form.control,
    name: 'documents',
  });

  async function onSubmit(data: POFormValues) {
    try {
      const allDocuments = [
          ...(po.documents.filter(d => d.stage !== 'po')), // keep documents from other stages
          ...(data.documents || [])
      ];

      await updatePurchaseOrder(po.id, po.branchId, {
          purpose: data.purpose,
          items: data.items,
          documents: allDocuments,
      });
      toast({ title: 'Success', description: 'Purchase Order updated.' });
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && currentUser) {
      Array.from(files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const dataUrl = e.target?.result as string;
          appendDoc({
            id: `doc_${Date.now()}_${Math.random()}`,
            url: dataUrl,
            fileName: file.name,
            type: 'Requisition Order',
            stage: 'po',
            uploadedAt: new Date().toISOString(),
            uploadedBy: currentUser.uid,
          });
        };
        reader.readAsDataURL(file);
      });
    }
  };


  React.useEffect(() => {
    if (open) {
      form.reset({
        purpose: po.purpose,
        items: po.items.map(i => ({ ...i, weight: i.weight || '', length: i.length || '' })),
        documents: po.documents.filter(d => d.stage === 'po') as any,
      });
    }
  }, [open, po, form]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon"><Edit className="h-4 w-4" /></Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl">
        <DialogHeader className="p-4 bg-primary/5 rounded-t-2xl">
          <DialogTitle className="text-2xl font-black">Modify Purchase Order</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4 text-slate-900">
            <FormField
              control={form.control}
              name="purpose"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Purpose / Subject</FormLabel>
                  <FormControl>
                    <Textarea {...field} className="rounded-2xl bg-muted/50 border-none shadow-inner p-4 font-bold" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <div className="space-y-4">
              <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Line Items</Label>
              {fields.map((field, index) => (
                <div key={field.id} className="space-y-4 p-4 border-2 border-dashed rounded-2xl bg-muted/5 group">
                  <div className="flex items-end gap-2">
                    <FormField control={form.control} name={`items.${index}.name`} render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Item Name</FormLabel>
                        <FormControl><Input placeholder="Item Name" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-bold text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <Button type="button" variant="ghost" size="icon" className="rounded-full text-destructive hover:bg-destructive/10" onClick={() => remove(index)} disabled={fields.length <= 1}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <FormField control={form.control} name={`items.${index}.quantity`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Qty</FormLabel>
                        <FormControl><Input type="number" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-black text-center text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name={`items.${index}.weight`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Weight</FormLabel>
                        <FormControl><Input placeholder="e.g. 10kg" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-bold text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name={`items.${index}.length`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Length</FormLabel>
                        <FormControl><Input placeholder="e.g. 5m" {...field} className="h-10 rounded-xl bg-white border-none shadow-sm font-bold text-xs" /></FormControl>
                      </FormItem>
                    )} />
                    <FormField control={form.control} name={`items.${index}.estimatedAmount`} render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[9px] font-black uppercase opacity-50">Est. Amount</FormLabel>
                        <FormControl><Input type="number" {...field} className="h-10 rounded-xl bg-primary/5 border-none shadow-sm font-black text-right text-xs text-primary" /></FormControl>
                      </FormItem>
                    )} />
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="w-full h-10 rounded-xl border-2 border-dashed font-black text-[10px] uppercase tracking-widest text-muted-foreground hover:bg-primary/5 hover:text-primary transition-all" onClick={() => append({ id: uuidv4(), name: '', quantity: 1, weight: '', length: '', estimatedAmount: 0 })}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Line Item
              </Button>
            </div>
            
            <div className="space-y-2">
                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Documents Archive</Label>
                 <div className="flex gap-2 mb-4">
                    <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Add Artifacts</Button>
                 </div>
                 <Input type="file" ref={fileInputRef} className="hidden" multiple accept="image/*,.pdf" onChange={handleFileChange} />
                <div className="grid grid-cols-4 gap-4">
                    {docFields.map((doc, index) => (
                         <div key={doc.id} className="relative group aspect-square rounded-2xl overflow-hidden border-2 border-primary/5 shadow-sm bg-white">
                            <Image src={doc.url} alt={doc.fileName} fill className="object-cover group-hover:scale-110 transition-transform duration-500" />
                            <Button type="button" variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => removeDoc(index)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                    ))}
                </div>
            </div>

            <DialogFooter className="gap-3 pt-4 border-t">
              <Button type="button" variant="ghost" className="rounded-2xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Discard</Button>
              <Button type="submit" className="rounded-2xl font-black px-12 h-12 shadow-xl bg-primary text-white">Save All Changes</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
