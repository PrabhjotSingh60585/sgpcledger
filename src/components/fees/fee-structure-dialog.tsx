'use client';

import * as React from 'react';
import { format } from 'date-fns';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PlusCircle, Trash2, Loader2 } from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import type { FeeStructure } from '@/lib/types';

const MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September', 
  'October', 'November', 'December', 'January', 'February', 'March'
];

const feeHeadSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Head name required'),
  collectionType: z.string().min(1, 'Type required'),
  monthlyAmounts: z.record(z.coerce.number().min(0)),
});

const feeStructureFormSchema = z.object({
  studentCategory: z.string().min(1, 'Required'),
  classId: z.string().min(1, 'Required'),
  section: z.string().min(1, 'Required'),
  stream: z.string().min(1, 'Required'),
  admissionType: z.string().min(1, 'Required'),
  heads: z.array(feeHeadSchema).min(1, 'At least one fee head required'),
});

type FormValues = z.infer<typeof feeStructureFormSchema>;

const DEFAULT_HEADS = [
  'Admission Fee', 'Annual Charges', 'Tuition Fee', 'Books', 
  'Notebooks', 'Non Receivable fee', 'Non-Recoverd Fees', 'Last Year Dues'
];

export function FeeStructureDialog({ structure, trigger }: { structure?: FeeStructure; trigger?: React.ReactNode }) {
  const { addFeeStructure, updateFeeStructure, deleteFeeStructure, classFees, currentBranchId } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(feeStructureFormSchema),
    defaultValues: {
      studentCategory: 'Regular',
      classId: '',
      section: '',
      stream: 'Select Stream',
      admissionType: '',
      heads: DEFAULT_HEADS.map(name => ({
        id: uuidv4(),
        name,
        collectionType: 'Monthly',
        monthlyAmounts: MONTHS.reduce((acc, month) => ({ ...acc, [month]: 0 }), {}),
      })),
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'heads',
  });

  React.useEffect(() => {
    if (open && structure) {
      form.reset({
        studentCategory: structure.studentCategory || 'Regular',
        classId: structure.classId || '',
        section: structure.section || '',
        stream: structure.stream || 'Select Stream',
        admissionType: structure.admissionType || '',
        heads: (structure.heads || []).map(h => ({
          id: h.id || uuidv4(),
          name: h.name || '',
          collectionType: h.collectionType || 'Monthly',
          monthlyAmounts: MONTHS.reduce((acc, month) => ({ ...acc, [month]: Number(h.monthlyAmounts?.[month]) || 0 }), {}),
        })),
      });
    } else if (open && !structure) {
      form.reset({
        studentCategory: 'Regular',
        classId: '',
        section: '',
        stream: 'Select Stream',
        admissionType: '',
        heads: DEFAULT_HEADS.map(name => ({
          id: uuidv4(),
          name,
          collectionType: 'Monthly',
          monthlyAmounts: MONTHS.reduce((acc, month) => ({ ...acc, [month]: 0 }), {}),
        })),
      });
    }
    setConfirmDelete(false);
  }, [open, structure, form]);

  async function onSubmit(data: FormValues) {
    if (structure?.isLocked) {
      toast({ variant: 'destructive', title: 'Template is locked', description: 'Unlock this fee structure before editing it.' });
      return;
    }
    setIsSubmitting(true);
    try {
      if (structure) {
        await updateFeeStructure(structure.id, data);
        toast({ title: 'Fee structure saved', description: 'Template changes have been saved.' });
      } else {
        await addFeeStructure({ ...data, branchId: currentBranchId || undefined });
        toast({ title: 'Success', description: 'Fee structure master template saved.' });
      }
      setOpen(false);
      form.reset();
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function onDelete() {
    if (!structure) return;
    if (structure.isLocked) {
      toast({ variant: 'destructive', title: 'Template is locked', description: 'Unlock this fee structure before deleting it.' });
      return;
    }
    setIsSubmitting(true);
    try {
      await deleteFeeStructure(structure.id);
      toast({ title: 'Deleted', description: 'Fee structure template removed.' });
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || <Button className="rounded-2xl font-black shadow-xl bg-orange-500 hover:bg-orange-600 text-white">
          <PlusCircle className="mr-2 h-4 w-4" /> Setup Fee Structure
        </Button>}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[95vw] w-full max-h-[95vh] overflow-y-auto rounded-[2rem] border-none shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-black">{structure ? 'Edit Fee Structure Template' : 'Fee Structure Master'}</DialogTitle>
          <DialogDescription>{structure?.isLocked ? 'This template is locked. Unlock it in the fee structure list to edit or delete it.' : 'Define monthly fee expectations for specific student categories and classes.'}</DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <FormField control={form.control} name="studentCategory" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Student Category*</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent><SelectItem value="Regular">Regular</SelectItem><SelectItem value="Scholarship">Scholarship</SelectItem></SelectContent>
                  </Select></FormItem>
              )} />
              <FormField control={form.control} name="classId" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Class*</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-xl"><SelectValue placeholder="Select" /></SelectTrigger></FormControl>
                    <SelectContent>{classFees.map(cf => <SelectItem key={cf.id} value={cf.id}>{cf.name}</SelectItem>)}</SelectContent>
                  </Select></FormItem>
              )} />
              <FormField control={form.control} name="section" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Section*</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-xl"><SelectValue placeholder="Select" /></SelectTrigger></FormControl>
                    <SelectContent><SelectItem value="A">Section A</SelectItem><SelectItem value="B">Section B</SelectItem><SelectItem value="C">Section C</SelectItem></SelectContent>
                  </Select></FormItem>
              )} />
              <FormField control={form.control} name="stream" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Stream*</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent><SelectItem value="Select Stream">Select Stream</SelectItem><SelectItem value="Medical">Medical</SelectItem><SelectItem value="Non-Medical">Non-Medical</SelectItem><SelectItem value="Commerce">Commerce</SelectItem><SelectItem value="Arts">Arts</SelectItem></SelectContent>
                  </Select></FormItem>
              )} />
              <FormField control={form.control} name="admissionType" render={({ field }) => (
                <FormItem><FormLabel className="text-[10px] font-black uppercase">Admission Type*</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="rounded-xl"><SelectValue placeholder="Nothing Selected" /></SelectTrigger></FormControl>
                    <SelectContent><SelectItem value="New">New Admission</SelectItem><SelectItem value="Old">Re-Admission (Old)</SelectItem></SelectContent>
                  </Select></FormItem>
              )} />
            </div>

            <div className="rounded-xl border overflow-hidden">
              <Table className="border-collapse">
                <TableHeader className="bg-orange-100">
                  <TableRow className="border-none">
                    <TableHead className="w-10 text-orange-900 font-bold">#</TableHead>
                    <TableHead className="w-48 text-orange-900 font-bold">Head Name</TableHead>
                    <TableHead className="w-32 text-orange-900 font-bold">Collection Type</TableHead>
                    {MONTHS.map(m => <TableHead key={m} className="w-20 text-orange-900 font-bold text-center">{m}</TableHead>)}
                    <TableHead className="w-10"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fields.map((field, index) => (
                    <TableRow key={field.id} className="hover:bg-muted/30">
                      <TableCell className="font-bold text-xs">{index + 1}</TableCell>
                      <TableCell>
                        <FormField control={form.control} name={`heads.${index}.name`} render={({ field }) => (
                          <FormControl><Input {...field} className="h-8 text-xs font-bold border-none bg-transparent" /></FormControl>
                        )} />
                      </TableCell>
                      <TableCell>
                        <FormField control={form.control} name={`heads.${index}.collectionType`} render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent><SelectItem value="Monthly">Monthly</SelectItem><SelectItem value="One Time">One Time</SelectItem><SelectItem value="Quarterly">Quarterly</SelectItem></SelectContent>
                          </Select>
                        )} />
                      </TableCell>
                      {MONTHS.map(month => (
                        <TableCell key={month} className="p-1">
                          <FormField control={form.control} name={`heads.${index}.monthlyAmounts.${month}`} render={({ field }) => (
                            <FormControl><Input type="number" {...field} className="h-8 text-center text-xs border bg-background" /></FormControl>
                          )} />
                        </TableCell>
                      ))}
                      <TableCell>
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => remove(index)}><Trash2 className="h-4 w-4" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <Button type="button" variant="outline" size="sm" className="rounded-xl font-bold" onClick={() => append({ id: uuidv4(), name: '', collectionType: 'Monthly', monthlyAmounts: MONTHS.reduce((acc, month) => ({ ...acc, [month]: 0 }), {}) })}>
              <PlusCircle className="mr-2 h-4 w-4" /> Add Custom Head
            </Button>

            <div className="flex flex-wrap justify-between gap-3 pt-6">
              <div>
                {structure && !confirmDelete && <Button type="button" variant="outline" className="rounded-xl font-bold text-destructive border-destructive/30" disabled={isSubmitting || structure.isLocked} onClick={() => {
                  // Check if counter is closed
                  const todayStr = format(new Date(), 'yyyy-MM-dd');
                  const counterClosed = localStorage.getItem(`sgpc_fee_counter_closed_${currentBranchId || 'central'}_${todayStr}`);
                  if (counterClosed) {
                    toast({ 
                      variant: 'destructive', 
                      title: 'Counter Closed - Deletion Restricted', 
                      description: 'Cannot delete fee structure after counter settlement. Contact admin for permission.' 
                    });
                    return;
                  }
                  setConfirmDelete(true);
                }}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete Template
                </Button>}
                {structure && confirmDelete && <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-destructive">Delete this template?</span>
                  <Button type="button" variant="destructive" className="rounded-xl font-bold" disabled={isSubmitting || structure.isLocked} onClick={onDelete}>Confirm Delete</Button>
                  <Button type="button" variant="ghost" className="rounded-xl" onClick={() => setConfirmDelete(false)}>Cancel</Button>
                </div>}
              </div>
              <Button type="submit" className="rounded-xl font-black px-12 h-12 shadow-xl bg-orange-500 hover:bg-orange-600 text-white" disabled={isSubmitting || structure?.isLocked}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {structure ? 'Save Changes' : 'Save Template'}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
