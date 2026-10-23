
'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PlusCircle, Upload, Camera, FileText, X, Loader2 } from 'lucide-react';
import Image from 'next/image';
import { generateFirebaseAIJson } from '@/lib/firebase-ai';

const receiptFormSchema = z.object({
  receiptNo: z.string().min(1, 'Receipt number is required.'),
  date: z.string().min(1, 'Date is required.'),
  sender: z.string().min(1, 'Sender information is required.'),
  subject: z.string().min(1, 'Subject is required.'),
  notes: z.string().optional(),
  file: z.object({
    dataUrl: z.string(),
    fileName: z.string(),
    fileType: z.string(),
  }).nullable().refine(val => val !== null, "A scanned copy of the letter is required.")
});

type FormValues = z.infer<typeof receiptFormSchema>;

export function UploadReceiptDialog() {
  const { addReceiptLetter, receiptLetters } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [isScanning, setIsScanning] = React.useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(receiptFormSchema),
    defaultValues: {
      receiptNo: '',
      date: new Date().toISOString().split('T')[0],
      sender: '',
      subject: '',
      notes: '',
      file: undefined,
    },
  });

  const selectedDate = form.watch('date');

  React.useEffect(() => {
    if (open && !form.getValues('receiptNo')) {
        const year = new Date(selectedDate).getFullYear();
        const lettersInYear = (receiptLetters || []).filter(l => new Date(l.date).getFullYear() === year);
        const nextNo = (lettersInYear.length + 1).toString().padStart(3, '0');
        form.setValue('receiptNo', `REC/${year}/${nextNo}`);
    }
  }, [open, receiptLetters, selectedDate, form]);

  const stopCamera = React.useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setShowCamera(false);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        form.setValue('file', {
          dataUrl: event.target?.result as string,
          fileName: file.name,
          fileType: file.type,
        });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCameraCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);
      const dataUrl = canvas.toDataURL('image/jpeg');
      form.setValue('file', {
        dataUrl,
        fileName: `capture-${Date.now()}.jpg`,
        fileType: 'image/jpeg',
      });
      stopCamera();
    }
  };

  const handleCameraOpen = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setShowCamera(true);
      setTimeout(() => { if (videoRef.current) videoRef.current.srcObject = stream; }, 100);
    } catch (err) {
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera.' });
    }
  };

  const handleAiScan = async () => {
    const file = form.getValues('file');
    if (!file) {
      toast({ variant: 'destructive', title: 'No Scan File', description: 'Please upload a letter scan or take a photo first.' });
      return;
    }
    
    setIsScanning(true);
    try {
      const data = await generateFirebaseAIJson<{
        sender?: string;
        date?: string;
        subject?: string;
        refNo?: string;
      }>(
        'Read this scanned incoming institutional letter and extract sender, letter date in YYYY-MM-DD format, subject or brief summary, and printed reference or dispatch number. Return JSON with sender, date, subject, and refNo. Use empty strings when a field is not legible.',
        { mediaUrl: file.dataUrl, systemInstruction: 'You are a document OCR assistant. Transcribe only what is visible in the supplied document. Do not infer missing sender names, dates, or reference numbers.' },
      );
      if (data) {
        if (data.sender) form.setValue('sender', data.sender);
        if (data.subject) form.setValue('subject', data.subject);
        if (data.date) form.setValue('date', data.date);
        if (data.refNo) {
          form.setValue('notes', `Letter Ref No: ${data.refNo}. ${form.getValues('notes') || ''}`);
        }
        toast({ title: 'Scan Complete', description: 'Letter metadata has been filled.' });
      }
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'AI Extraction Failed', description: err.message || 'Error occurred.' });
    } finally {
      setIsScanning(false);
    }
  };

  async function onSubmit(data: FormValues) {
    setIsSubmitting(true);
    try {
      await addReceiptLetter({
        receiptNo: data.receiptNo,
        date: new Date(data.date).toISOString(),
        sender: data.sender,
        subject: data.subject,
        notes: data.notes || '',
        fileUrl: data.file!.dataUrl,
        fileName: data.file!.fileName,
        fileType: data.file!.fileType,
      });
      toast({ title: 'Success', description: 'Incoming letter logged in receipt register.' });
      setOpen(false);
      form.reset();
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Error', description: e.message });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { setOpen(isOpen); if (!isOpen) stopCamera(); }}>
      <DialogTrigger asChild>
        <Button size="sm"><PlusCircle className="mr-2 h-4 w-4" /> Log Receipt</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Log Incoming Correspondence</DialogTitle>
          <DialogDescription>Enter metadata and upload a scan of the received letter or document.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField control={form.control} name="date" render={({ field }) => (
                <FormItem>
                  <FormLabel>Receipt Date</FormLabel>
                  <FormControl><Input type="date" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="receiptNo" render={({ field }) => (
                <FormItem>
                  <FormLabel>Receipt Number</FormLabel>
                  <FormControl><Input placeholder="REC/YYYY/NNN" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>
            <FormField control={form.control} name="sender" render={({ field }) => (
              <FormItem>
                <FormLabel>From (Sender)</FormLabel>
                <FormControl><Input placeholder="Organization / Person" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="subject" render={({ field }) => (
              <FormItem>
                <FormLabel>Subject</FormLabel>
                <FormControl><Input placeholder="Brief title of the letter" {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="notes" render={({ field }) => (
              <FormItem>
                <FormLabel>Additional Notes</FormLabel>
                <FormControl><Textarea placeholder="Any internal notes or reference..." {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            
            <div className="space-y-2 border rounded-md p-4 bg-muted/20">
              <Label>Scanned Copy (Mandatory)</Label>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}><Upload className="mr-2 h-4 w-4" /> Upload File</Button>
                <Button type="button" variant="outline" size="sm" onClick={handleCameraOpen}><Camera className="mr-2 h-4 w-4" /> Use Camera</Button>
              </div>
              <input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf" onChange={handleFileChange} />
              
              {form.watch('file') && (
                <div className="space-y-3">
                  <div className="mt-4 flex items-center gap-4 p-2 border rounded bg-background">
                    <div className="h-16 w-16 relative rounded overflow-hidden border">
                      {form.watch('file')?.fileType.includes('pdf') ? <div className="h-full w-full flex items-center justify-center bg-muted"><FileText className="h-8 w-8 text-blue-500" /></div> : <Image src={form.watch('file')!.dataUrl} fill alt="Preview" className="object-cover" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{form.watch('file')?.fileName}</p>
                      <p className="text-xs text-muted-foreground uppercase">{form.watch('file')?.fileType.split('/')[1]}</p>
                    </div>
                    <Button type="button" variant="ghost" size="icon" onClick={() => form.setValue('file', undefined as any)}><X className="h-4 w-4" /></Button>
                  </div>
                  
                  <Button 
                    type="button" 
                    onClick={handleAiScan} 
                    disabled={isScanning}
                    className="w-full h-10 rounded-xl bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 border border-amber-500/25 font-bold transition-all gap-2"
                  >
                    {isScanning ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Extracting details with Gemini...</>
                    ) : (
                      'Scan Letter Details with Gemini AI'
                    )}
                  </Button>
                </div>
              )}
              {form.formState.errors.file && <p className="text-sm font-medium text-destructive">{form.formState.errors.file.message}</p>}
            </div>

            {showCamera && (
              <div className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-4">
                <div className="bg-background p-4 rounded-lg space-y-4 w-full max-w-lg">
                  <div className="flex justify-between items-center">
                    <h3 className="font-semibold">Capture Letter Image</h3>
                    <Button variant="ghost" size="icon" onClick={stopCamera}><X className="h-4 w-4" /></Button>
                  </div>
                  <video ref={videoRef} className="w-full aspect-video rounded-md bg-muted" autoPlay muted playsInline />
                  <div className="flex gap-2">
                    <Button className="flex-1" onClick={handleCameraCapture}>Take Photo</Button>
                    <Button className="flex-1" variant="outline" onClick={stopCamera}>Cancel</Button>
                  </div>
                </div>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</> : 'Record Receipt'}</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
