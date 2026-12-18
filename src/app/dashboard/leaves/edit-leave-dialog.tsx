'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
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
import { Textarea } from '@/components/ui/textarea';
import { Edit, Save, Loader2, CalendarDays, Upload, Camera, Trash2, X } from 'lucide-react';
import type { LeaveRequest } from '@/lib/types';
import Image from 'next/image';

const leaveFormSchema = z.object({
  startDate: z.string().min(1, 'Start date is required.'),
  endDate: z.string().min(1, 'End date is required.'),
  type: z.enum(['CL', 'ML', 'LWP', 'OD', 'Unassigned']),
  reason: z.string().min(1, 'Reason for leave is required.'),
  proofs: z.array(z.object({
    dataUrl: z.string(),
    fileType: z.string(),
    fileName: z.string(),
  })).optional(),
});

type FormValues = z.infer<typeof leaveFormSchema>;

export function EditLeaveDialog({ leave }: { leave: LeaveRequest }) {
  const { updateLeaveRequest, employees } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);

  const employee = employees.find(e => e.id === leave.employeeId);

  const form = useForm<FormValues>({
    resolver: zodResolver(leaveFormSchema) as any,
    defaultValues: {
      startDate: leave.startDate ? leave.startDate.split('T')[0] : '',
      endDate: leave.endDate ? leave.endDate.split('T')[0] : '',
      type: leave.type || 'CL',
      reason: leave.reason || '',
      proofs: leave.proofs || [],
    },
  });

  const { fields: proofFields, append: appendProof, remove: removeProof } = useFieldArray({
    control: form.control,
    name: "proofs",
  });

  React.useEffect(() => {
    if (open) {
      form.reset({
        startDate: leave.startDate ? leave.startDate.split('T')[0] : '',
        endDate: leave.endDate ? leave.endDate.split('T')[0] : '',
        type: leave.type === 'Unassigned' ? undefined : leave.type,
        reason: leave.reason,
        proofs: leave.proofs || [],
      });
    }
  }, [open, leave, form]);

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleCameraOpen = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setShowCamera(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch (error) {
      toast({ variant: 'destructive', title: 'Camera Error' });
    }
  };

  const handleCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);
      const dataUrl = canvas.toDataURL('image/jpeg');
      appendProof({ dataUrl, fileType: 'image/jpeg', fileName: `edit-capture-${Date.now()}.jpg` });
      stopCamera();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      Array.from(files).forEach(file => {
        const reader = new FileReader();
        reader.onload = (event) => {
          appendProof({ dataUrl: event.target?.result as string, fileType: file.type, fileName: file.name });
        };
        reader.readAsDataURL(file);
      });
    }
    if (e.target) e.target.value = '';
  };

  async function onSubmit(data: FormValues) {
    setIsSubmitting(true);
    try {
      await updateLeaveRequest(leave.id, {
        startDate: new Date(data.startDate).toISOString(),
        endDate: new Date(data.endDate).toISOString(),
        type: data.type,
        reason: data.reason,
        proofs: data.proofs,
      });
      toast({ title: 'Record Updated', description: 'Staff leave details have been corrected.' });
      setOpen(false);
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Update Failed', description: (e instanceof Error ? e.message : String(e)) });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(val) => {
        setOpen(val);
        if (!val) stopCamera();
    }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" className="h-8 w-8 rounded-xl border-primary/20 text-primary hover:bg-primary/5">
          <Edit className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90svh] overflow-y-auto rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-8 bg-primary/5 border-b">
          <DialogTitle className="text-2xl font-black">Edit Leave Record</DialogTitle>
          <DialogDescription className="font-medium">Modify dates or classification for <b>{employee?.name}</b>.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-8 space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="startDate" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">From Date</FormLabel>
                  <FormControl><Input type="date" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="endDate" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">To Date</FormLabel>
                  <FormControl><Input type="date" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            <FormField control={form.control} name="type" render={({ field }) => (
              <FormItem>
                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Leave Type</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-black text-slate-900">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent className="rounded-2xl shadow-2xl">
                    <SelectItem value="CL" className="font-black">Casual Leave (CL)</SelectItem>
                    <SelectItem value="ML" className="font-black">Medical Leave (ML)</SelectItem>
                    <SelectItem value="LWP" className="font-black text-destructive">Leave Without Pay (LWP)</SelectItem>
                    <SelectItem value="OD" className="font-black text-amber-600">On Duty / Official (OD)</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )} />

            <FormField control={form.control} name="reason" render={({ field }) => (
              <FormItem>
                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Reason</FormLabel>
                <FormControl>
                  <Textarea {...field} rows={3} className="rounded-2xl bg-muted/50 border-none resize-none p-4 font-medium shadow-inner" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />

            <div className="space-y-4">
                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Update Evidence Documents</FormLabel>
                <div className="flex gap-2">
                    <Button type="button" variant="outline" size="sm" className="h-10 rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}>
                        <Upload className="mr-2 h-3.5 w-3.5" /> Upload New
                    </Button>
                    <Button type="button" variant="outline" size="sm" className="h-10 rounded-xl font-bold bg-white" onClick={handleCameraOpen}>
                        <Camera className="mr-2 h-3.5 w-3.5" /> Use Camera
                    </Button>
                    <input type="file" ref={fileInputRef} className="hidden" multiple accept="image/*,.pdf" onChange={handleFileChange} />
                </div>
                
                {proofFields.length > 0 && (
                    <div className="grid grid-cols-4 md:grid-cols-6 gap-3 mt-4">
                        {proofFields.map((field, idx) => (
                            <div key={field.id} className="relative aspect-square rounded-xl overflow-hidden border-2 border-primary/5 bg-white shadow-sm group">
                                <Image src={field.dataUrl} alt="Evidence" fill className="object-cover transition-transform group-hover:scale-110" />
                                <Button type="button" variant="destructive" size="icon" className="absolute top-1 right-1 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => removeProof(idx)}>
                                    <X className="h-3 w-3" />
                                </Button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <DialogFooter className="pt-4 gap-3 border-t">
              <Button type="button" variant="ghost" className="rounded-xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" className="rounded-xl font-black px-12 h-12 shadow-xl bg-primary text-white" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </Form>

        {showCamera && (
            <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl text-slate-900">
                    <h3 className="text-xl font-black">Audit Lens</h3>
                    <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
                    <div className="flex gap-3">
                        <Button className="flex-1 h-12 rounded-2xl font-bold text-white bg-primary" onClick={handleCapture}>Take Snap</Button>
                        <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Cancel</Button>
                    </div>
                </div>
            </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
