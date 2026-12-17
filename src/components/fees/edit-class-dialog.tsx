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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { PlusCircle, Loader2, Landmark, Edit3 } from 'lucide-react';
import type { ClassFee } from '@/lib/types';

const classFormSchema = z.object({
  name: z.string().min(1, 'Class name is required (e.g. 10th).'),
  section: z.string().min(1, 'Section is required (e.g. A).'),
  numberOfStudents: z.coerce.number().min(1, 'At least 1 student required.'),
  srNo: z.coerce.number().optional(),
  inChargeStaffId: z.string().optional(),
});

type FormValues = z.infer<typeof classFormSchema>;

interface EditClassDialogProps {
  classItem: ClassFee;
  trigger?: React.ReactNode;
}

export function EditClassDialog({ classItem, trigger }: EditClassDialogProps) {
  const { updateClassFee, safeNonAdminUsers, allUsers, employees } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Compile full staff roster for in-charge mapping
  const staffList = React.useMemo(() => {
    const listMap = new Map<string, { id: string; name: string; designation?: string }>();

    (safeNonAdminUsers || []).forEach(u => {
      listMap.set(u.uid, {
        id: u.uid,
        name: u.displayName || u.email || 'Staff Member',
        designation: (u as any).designation || 'Staff',
      });
    });

    (allUsers || []).forEach(u => {
      if (!listMap.has(u.uid)) {
        listMap.set(u.uid, {
          id: u.uid,
          name: u.displayName || u.email || 'Staff Member',
          designation: u.designation || 'Staff',
        });
      }
    });

    (employees || []).forEach(emp => {
      const matchId = emp.userId || emp.id;
      if (!listMap.has(matchId)) {
        listMap.set(matchId, {
          id: matchId,
          name: emp.name,
          designation: emp.designation,
        });
      }
    });

    return Array.from(listMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [safeNonAdminUsers, allUsers, employees]);

  const existingInChargeId = classItem.inChargeStaffIds?.[0] || 'none';

  const form = useForm<FormValues>({
    resolver: zodResolver(classFormSchema),
    defaultValues: {
      name: classItem.name || classItem.className || '',
      section: classItem.section || '',
      numberOfStudents: classItem.numberOfStudents || 0,
      srNo: classItem.srNo || 1,
      inChargeStaffId: existingInChargeId,
    },
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        name: classItem.name || classItem.className || '',
        section: classItem.section || '',
        numberOfStudents: classItem.numberOfStudents || 0,
        srNo: classItem.srNo || 1,
        inChargeStaffId: classItem.inChargeStaffIds?.[0] || 'none',
      });
    }
  }, [open, classItem, form]);

  async function onSubmit(data: FormValues) {
    setIsSubmitting(true);
    try {
      const inChargeIds = data.inChargeStaffId && data.inChargeStaffId !== 'none' ? [data.inChargeStaffId] : [];
      await updateClassFee(classItem.id, {
        name: data.name,
        className: data.name,
        section: data.section,
        numberOfStudents: data.numberOfStudents,
        srNo: data.srNo,
        inChargeStaffIds: inChargeIds,
      });

      const assignedStaff = staffList.find(s => s.id === data.inChargeStaffId);
      toast({
        title: 'Class Updated 🟢',
        description: `Class ${data.name}-${data.section} assigned to ${assignedStaff ? assignedStaff.name : 'No In-Charge'}.`,
      });
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error Updating Class', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className="h-8 rounded-xl font-bold text-xs gap-1.5 border-orange-200 text-orange-600 hover:bg-orange-50">
            <Edit3 className="h-3.5 w-3.5" />
            <span>Map In-Charge</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md rounded-[2rem] border-none shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-black">Edit Class & Staff In-Charge</DialogTitle>
          <DialogDescription>
            Map staff member as Class In-Charge to grant them fee reports and student details for {classItem.name || classItem.className} Sec {classItem.section}.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 pt-3">
            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Class Name*</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="e.g. 10th" className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="section" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Section*</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="e.g. A" className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="numberOfStudents" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Strength*</FormLabel>
                  <FormControl>
                    <Input type="number" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="srNo" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Sort Order (SR)</FormLabel>
                  <FormControl>
                    <Input type="number" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <FormField control={form.control} name="inChargeStaffId" render={({ field }) => (
              <FormItem>
                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Class In-Charge (Staff Member)*</FormLabel>
                <Select onValueChange={field.onChange} value={field.value || 'none'}>
                  <FormControl>
                    <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-black shadow-inner">
                      <SelectValue placeholder="Select Staff Member" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent className="rounded-xl border-none shadow-2xl max-h-72">
                    <SelectItem value="none" className="font-semibold text-muted-foreground">
                      No In-Charge Assigned
                    </SelectItem>
                    {staffList.map(staff => (
                      <SelectItem key={staff.id} value={staff.id} className="font-bold">
                        {staff.name} {staff.designation ? `(${staff.designation})` : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )} />

            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl font-black px-8 shadow-lg bg-orange-500 hover:bg-orange-600 text-white" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Landmark className="mr-2 h-4 w-4" />}
                Save In-Charge Mapping
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
