'use client';

import * as React from 'react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import {
  Upload,
  Camera,
  FileText,
  FileCheck,
  CheckCircle2,
  Trash2,
  Sparkles,
  Loader2,
  User,
  GraduationCap,
  Calendar,
  AlertCircle,
  X,
  FileSpreadsheet
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { StaffDocumentType } from '@/lib/types';
import { cn, isPdf } from '@/lib/utils';
import Image from 'next/image';

const DOCUMENT_CATEGORIES: { label: string; value: StaffDocumentType; description: string; icon: any }[] = [
  { label: 'DMC / Academic Transcript', value: 'DMC / Academic Transcript', description: '10th, 12th, Graduation, or Post-Graduation Detailed Marks Cards', icon: GraduationCap },
  { label: 'Joining Report / Joining Letter', value: 'Joining Report / Joining Letter', description: 'Official duty assumption joining report or accepted joining letter', icon: FileCheck },
  { label: 'Appointment / Offer Letter', value: 'Appointment / Offer Letter', description: 'SGPC / Institutional appointment or sanctioned order', icon: FileText },
  { label: 'Degree / Diploma Certificate', value: 'Degree / Diploma Certificate', description: 'Official university passing certificate or diploma scroll', icon: GraduationCap },
  { label: 'Identity Proof (Aadhaar / Voter ID)', value: 'Identity Proof (Aadhaar / Voter ID)', description: 'Government issued photo identity verification document', icon: User },
  { label: 'PAN Card', value: 'PAN Card', description: 'Income Tax Department PAN identification document', icon: FileText },
  { label: 'Experience / Relieving Certificate', value: 'Experience / Relieving Certificate', description: 'Prior service credentials or previous institution relieving orders', icon: FileSpreadsheet },
  { label: 'Bank Passbook / Cancelled Cheque', value: 'Bank Passbook / Cancelled Cheque', description: 'Institutional salary credit account verification document', icon: FileText },
  { label: 'Police Verification / Medical Clearance', value: 'Police Verification / Medical Clearance', description: 'Official character or medical fitness certificates', icon: FileCheck },
  { label: 'Other Official Document', value: 'Other Official Document', description: 'Any other official administrative or service credentials', icon: FileText },
];

const uploadDocSchema = z.object({
  employeeId: z.string().optional(),
  staffName: z.string().min(1, 'Staff name is required.'),
  staffEmail: z.string().email().optional().or(z.literal('')),
  designation: z.string().optional(),
  documentType: z.string().min(1, 'Please select document category.'),
  documentTitle: z.string().min(2, 'Document title is required (e.g. 10th DMC, B.Tech Degree, Joining Report).'),
  documentNumber: z.string().optional(),
  issueDate: z.string().optional(),
  expiryDate: z.string().optional(),
  remarks: z.string().optional(),
  fileUrl: z.string().min(1, 'Please select or capture a document file.'),
  fileName: z.string().min(1, 'File name missing.'),
  fileType: z.string().min(1, 'File type missing.'),
});

type UploadDocFormValues = z.infer<typeof uploadDocSchema>;

interface UploadStaffDocumentDialogProps {
  trigger?: React.ReactNode;
  preselectedEmployeeId?: string;
  preselectedDocType?: StaffDocumentType;
  onSuccess?: () => void;
}

export function UploadStaffDocumentDialog({
  trigger,
  preselectedEmployeeId,
  preselectedDocType,
  onSuccess,
}: UploadStaffDocumentDialogProps) {
  const { currentUser, currentUserProfile, currentUserRole, employees, addStaffDocument, addSystemNotification } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);
  const [stream, setStream] = React.useState<MediaStream | null>(null);
  const [fileSize, setFileSize] = React.useState<number | undefined>(undefined);

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';
  const canSelectStaff = isAdmin || isBranch || currentUserProfile?.assignedDuties?.['canVerifyStaffDocuments'] === true;

  // Matched employee if current user is regular staff
  const userMatchedEmployee = React.useMemo(() => {
    if (!employees || !currentUser) return null;
    return (
      employees.find(e => e.id === preselectedEmployeeId) ||
      employees.find(e => e.name.toLowerCase() === (currentUserProfile?.displayName || '').toLowerCase()) ||
      employees.find(e => currentUser.email && e.description?.includes(currentUser.email)) ||
      null
    );
  }, [employees, currentUser, currentUserProfile, preselectedEmployeeId]);

  const defaultValues: Partial<UploadDocFormValues> = React.useMemo(() => {
    const selectedEmp = employees.find(e => e.id === preselectedEmployeeId) || userMatchedEmployee;
    const name = selectedEmp?.name || currentUserProfile?.displayName || currentUser?.displayName || currentUser?.email?.split('@')[0] || '';
    const email = currentUserProfile?.email || currentUser?.email || '';
    const desig = selectedEmp?.designation || currentUserProfile?.designation || '';

    return {
      employeeId: selectedEmp?.id || preselectedEmployeeId || '',
      staffName: name,
      staffEmail: email,
      designation: desig,
      documentType: preselectedDocType || 'DMC / Academic Transcript',
      documentTitle: '',
      documentNumber: '',
      issueDate: '',
      expiryDate: '',
      remarks: '',
      fileUrl: '',
      fileName: '',
      fileType: '',
    };
  }, [preselectedEmployeeId, userMatchedEmployee, currentUserProfile, currentUser, preselectedDocType, employees]);

  const form = useForm<UploadDocFormValues>({
    resolver: zodResolver(uploadDocSchema),
    defaultValues,
  });

  React.useEffect(() => {
    if (open) {
      form.reset(defaultValues);
      setFileSize(undefined);
    }
  }, [open, defaultValues, form]);

  const handleEmployeeChange = (empId: string) => {
    const emp = employees.find(e => e.id === empId);
    if (emp) {
      form.setValue('employeeId', emp.id);
      form.setValue('staffName', emp.name);
      form.setValue('designation', emp.designation || '');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 8 * 1024 * 1024) {
        toast({
          variant: 'destructive',
          title: 'File Too Large',
          description: 'Maximum permitted file upload size is 8MB.',
        });
        return;
      }
      setFileSize(file.size);
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        form.setValue('fileUrl', result, { shouldValidate: true });
        form.setValue('fileName', file.name, { shouldValidate: true });
        form.setValue('fileType', file.type || 'application/octet-stream', { shouldValidate: true });
        
        // Auto suggest title if empty
        if (!form.getValues('documentTitle')) {
          const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
          form.setValue('documentTitle', cleanName);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const startCamera = async () => {
    try {
      setShowCamera(true);
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Camera Access Error',
        description: 'Could not access device camera. Please check browser permissions.',
      });
      setShowCamera(false);
    }
  };

  const stopCamera = React.useCallback(() => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
    setShowCamera(false);
  }, [stream]);

  const capturePhoto = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth || 1280;
      canvas.height = videoRef.current.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        form.setValue('fileUrl', dataUrl, { shouldValidate: true });
        form.setValue('fileName', `snapshot_${Date.now()}.jpg`, { shouldValidate: true });
        form.setValue('fileType', 'image/jpeg', { shouldValidate: true });
        setFileSize(Math.round((dataUrl.length * 3) / 4));
      }
      stopCamera();
    }
  };

  React.useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, [stream]);

  const onSubmit = async (values: UploadDocFormValues) => {
    try {
      setIsSubmitting(true);
      // Map the roster's staff ID (srNo / roster register number) onto the document so it is retained
      // alongside the Firestore employeeId linkage.
      const staffId =
        (employees && values.employeeId
          ? employees.find((e) => e.id === values.employeeId)?.srNo?.toString() || undefined
          : undefined) ||
        values.employeeId ||
        undefined;
      await addStaffDocument({
        employeeId: values.employeeId || undefined,
        staffId,
        staffUserId: currentUser?.uid,
        staffName: values.staffName,
        staffEmail: values.staffEmail || undefined,
        designation: values.designation || undefined,
        documentType: values.documentType,
        documentTitle: values.documentTitle,
        documentNumber: values.documentNumber || undefined,
        issueDate: values.issueDate || undefined,
        expiryDate: values.expiryDate || undefined,
        remarks: values.remarks || undefined,
        fileUrl: values.fileUrl,
        fileName: values.fileName,
        fileType: values.fileType,
        fileSize: fileSize,
      });

      // Send alert notification
      addSystemNotification(
        'New Document Uploaded for Verification',
        `${values.staffName} submitted "${values.documentTitle}" (${values.documentType}) for institutional verification.`,
        'info'
      );

      toast({
        title: 'Document Uploaded Successfully',
        description: `"${values.documentTitle}" is now logged in the dossier and queued for administrator verification.`,
      });

      setOpen(false);
      if (onSuccess) onSuccess();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Upload Failed',
        description: error.message || 'An error occurred while saving the document.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const fileUrl = form.watch('fileUrl');
  const fileName = form.watch('fileName');
  const fileType = form.watch('fileType');

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button
            className="rounded-2xl font-black uppercase text-xs tracking-wider gap-2 shadow-lg bg-primary hover:bg-primary/90 text-white h-11 px-5 active:scale-95 transition-all"
          >
            <Upload className="h-4 w-4" />
            <span>Upload Staff Document</span>
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border-none shadow-2xl p-6 md:p-8">
        <DialogHeader className="space-y-2 pb-2 border-b">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-widest text-[10px]">
            <Sparkles className="h-3.5 w-3.5" />
            Institutional Dossier Desk
          </div>
          <DialogTitle className="text-2xl font-black tracking-tight text-foreground">
            Upload Staff Credentials
          </DialogTitle>
          <DialogDescription className="text-xs font-medium text-muted-foreground">
            Upload verified academic DMCs, joining reports, appointment orders, and identity proofs for administrative verification.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-3">
            {/* Staff Member Selection (if admin/manager) */}
            {canSelectStaff && employees && employees.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-muted/40 p-4 rounded-2xl border">
                <FormField
                  control={form.control}
                  name="employeeId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-bold uppercase tracking-wider">Select Staff Member</FormLabel>
                      <Select
                        value={field.value || 'none'}
                        onValueChange={(val) => {
                          field.onChange(val === 'none' ? '' : val);
                          if (val !== 'none') handleEmployeeChange(val);
                        }}
                      >
                        <FormControl>
                          <SelectTrigger className="rounded-xl font-bold bg-background">
                            <SelectValue placeholder="Choose employee from roster" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="max-h-60 rounded-xl">
                          <SelectItem value="none">-- Select from Employee Roster --</SelectItem>
                          {employees.map(emp => (
                            <SelectItem key={emp.id} value={emp.id}>
                              {emp.name} ({emp.designation || 'Staff'})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="staffName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-bold uppercase tracking-wider">Staff Full Name</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="e.g. Gurpreet Singh"
                          className="rounded-xl font-bold bg-background"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            ) : (
              <div className="bg-primary/5 p-4 rounded-2xl border border-primary/20 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary font-black">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black uppercase text-foreground">{form.getValues('staffName') || currentUserProfile?.displayName || 'Staff Member'}</h4>
                    <p className="text-[11px] text-muted-foreground font-medium">{currentUserProfile?.designation || 'SGPC Registered Personnel'}</p>
                  </div>
                </div>
                <Badge variant="outline" className="text-[9px] font-black uppercase tracking-wider px-2.5 py-1">
                  Personal Dossier
                </Badge>
              </div>
            )}

            {/* Document Category & Custom Title */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="documentType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-wider">Document Category</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="rounded-xl font-bold">
                          <SelectValue placeholder="Select document type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="max-h-72 rounded-xl">
                        {DOCUMENT_CATEGORIES.map(cat => (
                          <SelectItem key={cat.value} value={cat.value} className="py-2">
                            <div className="flex flex-col">
                              <span className="font-bold text-xs">{cat.label}</span>
                              <span className="text-[10px] text-muted-foreground">{cat.description}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="documentTitle"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-wider">
                      Document Title <span className="text-destructive">*</span>
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. 10th DMC, B.Sc Degree, Joining Letter 2024"
                        className="rounded-xl font-bold"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Quick Title Tags */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] font-black uppercase text-muted-foreground mr-1">Suggestions:</span>
              {[
                '10th Matriculation DMC',
                '12th Senior Secondary DMC',
                'Graduation Degree Certificate',
                'Duty Joining Report',
                'Appointment Sanction Order',
                'Aadhaar Photo ID',
                'PAN Card Copy',
                'Experience Certificate',
              ].map(tag => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => form.setValue('documentTitle', tag, { shouldValidate: true })}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-muted hover:bg-primary hover:text-white transition-colors border text-muted-foreground"
                >
                  {tag}
                </button>
              ))}
            </div>

            {/* Document Number & Dates */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField
                control={form.control}
                name="documentNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-wider">Roll / Ref / Reg No.</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. 2018/DMC/4921"
                        className="rounded-xl font-bold"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="issueDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-wider">Date of Issue</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        className="rounded-xl font-bold"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="expiryDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-wider">Expiry / Valid Till (If any)</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        className="rounded-xl font-bold"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Remarks */}
            <FormField
              control={form.control}
              name="remarks"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold uppercase tracking-wider">Notes / Additional Particulars</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="e.g. First division with distinction, original submitted to branch storekeeper, etc."
                      className="rounded-xl font-medium resize-none min-h-[60px]"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* File Upload / Camera Section */}
            <div className="space-y-3">
              <FormLabel className="text-xs font-bold uppercase tracking-wider flex items-center justify-between">
                <span>Upload Document File (PDF or Image) <span className="text-destructive">*</span></span>
                {fileSize && (
                  <span className="text-[10px] text-muted-foreground font-mono">
                    Size: {(fileSize / 1024).toFixed(1)} KB
                  </span>
                )}
              </FormLabel>

              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/*,application/pdf"
                onChange={handleFileChange}
              />

              {showCamera ? (
                <div className="rounded-2xl overflow-hidden border bg-black relative flex flex-col items-center p-4">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    className="w-full max-h-72 rounded-xl object-contain bg-black"
                  />
                  <div className="flex items-center gap-4 mt-4">
                    <Button
                      type="button"
                      onClick={capturePhoto}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black uppercase text-xs"
                    >
                      <Camera className="h-4 w-4 mr-2" />
                      Take Photo
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={stopCamera}
                      className="rounded-xl font-bold"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : fileUrl ? (
                <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-12 w-12 rounded-xl bg-primary/20 flex items-center justify-center text-primary shrink-0">
                      {isPdf(fileType, fileName) ? (
                        <FileText className="h-6 w-6 text-red-500" />
                      ) : (
                        <div className="relative h-12 w-12 rounded-xl overflow-hidden border">
                          <Image src={fileUrl} alt="Preview" fill className="object-cover" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-black text-xs text-foreground truncate max-w-xs">{fileName}</span>
                      <span className="text-[10px] text-muted-foreground font-mono uppercase">{fileType}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-xl font-bold text-xs"
                    >
                      Replace File
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      onClick={() => {
                        form.setValue('fileUrl', '');
                        form.setValue('fileName', '');
                        form.setValue('fileType', '');
                        setFileSize(undefined);
                      }}
                      className="h-8 w-8 rounded-xl"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-2xl border-muted-foreground/25 hover:border-primary hover:bg-primary/5 transition-all text-center gap-2 group cursor-pointer"
                  >
                    <div className="h-12 w-12 rounded-2xl bg-muted group-hover:bg-primary/10 flex items-center justify-center text-muted-foreground group-hover:text-primary transition-colors">
                      <Upload className="h-6 w-6" />
                    </div>
                    <span className="font-black text-xs text-foreground">Choose PDF or Image</span>
                    <span className="text-[10px] text-muted-foreground">Click to browse from your device (Max 8MB)</span>
                  </button>

                  <button
                    type="button"
                    onClick={startCamera}
                    className="flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-2xl border-muted-foreground/25 hover:border-primary hover:bg-primary/5 transition-all text-center gap-2 group cursor-pointer"
                  >
                    <div className="h-12 w-12 rounded-2xl bg-muted group-hover:bg-primary/10 flex items-center justify-center text-muted-foreground group-hover:text-primary transition-colors">
                      <Camera className="h-6 w-6" />
                    </div>
                    <span className="font-black text-xs text-foreground">Capture with Camera</span>
                    <span className="text-[10px] text-muted-foreground">Snap a clear photo of physical certificate</span>
                  </button>
                </div>
              )}
              {form.formState.errors.fileUrl && (
                <p className="text-xs font-bold text-destructive">
                  {form.formState.errors.fileUrl.message}
                </p>
              )}
            </div>

            <DialogFooter className="pt-4 border-t gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                className="rounded-2xl font-bold"
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="rounded-2xl font-black uppercase text-xs tracking-wider bg-primary hover:bg-primary/90 text-white shadow-lg px-6 gap-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Submitting to Dossier...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Submit for Verification</span>
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
