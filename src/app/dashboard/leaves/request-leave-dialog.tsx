'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { sendStaffSubmissionAlertAction } from '@/app/actions';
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
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { PlusCircle, Loader2, Sparkles, Camera, Upload, Trash2, X, ShieldAlert, UserCheck, AlertTriangle, ChevronRight, ArrowRight } from 'lucide-react';
import { useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import type { Employee } from '@/lib/types';
import { cn } from '@/lib/utils';
import Image from 'next/image';

const leaveFormSchema = z.object({
  employeeId: z.string().min(1, 'Please select a staff member.'),
  startDate: z.string().min(1, 'Start date is required.'),
  endDate: z.string().min(1, 'End date is required.'),
  type: z.enum(['CL', 'ML', 'LWP', 'OD', 'Unassigned']).default('Unassigned'),
  status: z.enum(['Pending', 'Approved']).default('Pending'),
  reason: z.string().min(1, 'Reason for leave is required.'),
  proofs: z.array(z.object({
    dataUrl: z.string(),
    fileType: z.string(),
    fileName: z.string(),
  })).optional(),
});

// Confirmation dialog shown after a staff member submits a leave request.
// It asks the staff member to confirm/escalate the request before the submitter
// moves on to the next action (e.g. submitting another leave, going back to hub).
function ConfirmLeaveRequestDialog({
    open,
    onOpenChange,
    employeeName,
    leaveType,
    startDate,
    endDate,
    reason,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    employeeName: string;
    leaveType: string;
    startDate: string;
    endDate: string;
    reason: string;
    onConfirm: () => void;
}) {
    const { toast } = useToast();

    const handleConfirm = () => {
        onConfirm();
        toast({
            title: 'Leave Request Escalated',
            description: `Your leave request for ${employeeName} (${leaveType}, ${startDate} to ${endDate}) has been submitted and the request flow has been initiated.`,
        });
    };

    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent className="sm:max-w-md rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
                <AlertDialogHeader className="p-8 pt-10">
                    <div className="flex gap-3">
                        <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
                        <div>
                            <AlertDialogTitle className="text-xl font-black">Confirm Leave Request</AlertDialogTitle>
                            <AlertDialogDescription className="mt-1 font-medium text-slate-600">
                                You have filled a leave requisition for <strong>{employeeName}</strong>. Would you like to confirm and escalate it for review?
                            </AlertDialogDescription>
                        </div>
                    </div>
                </AlertDialogHeader>
                <div className="p-6 space-y-4 text-sm">
                    <div className="space-y-2 rounded-2xl bg-muted/40 p-4">
                        <div className="flex items-center gap-2 font-black uppercase tracking-wider text-xs text-muted-foreground">Leave Type</div>
                        <div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">Type:</span><span className="font-black text-slate-900">{leaveType}</span></div>
                        <div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">From:</span><span className="font-black text-slate-900">{startDate}</span></div>
                        <div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">To:</span><span className="font-black text-slate-900">{endDate}</span></div>
                    </div>
                    <div className="space-y-2 rounded-2xl bg-muted/40 p-4">
                        <div className="flex items-center gap-2 font-black uppercase tracking-wider text-xs text-muted-foreground">Reason</div>
                        <p className="text-xs font-medium text-slate-800">{reason || 'No specific reason provided.'}</p>
                    </div>
                </div>
                <AlertDialogFooter className="gap-3 border-t pt-6">
                    <AlertDialogCancel className="rounded-xl font-bold h-12 px-8 border">Cancel</AlertDialogCancel>
                    <AlertDialogAction
                        className="rounded-xl font-black px-12 h-12 shadow-xl active:scale-95 transition-all bg-primary text-white"
                        onClick={handleConfirm}
                    >
                        <ArrowRight className="mr-2 h-4 w-4" />
                        Confirm & Escalate
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
type FormValues = z.infer<typeof leaveFormSchema>;

interface RequestLeaveDialogProps {
  initialEmployeeId?: string;
  triggerButton?: React.ReactNode;
}

export function RequestLeaveDialog({ initialEmployeeId, triggerButton }: RequestLeaveDialogProps = {}) {
  const { employees, salaries, allUsers, addLeaveRequest, currentUserRole, currentUserProfile, currentUser } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const isAdmin = currentUserRole === 'admin';
  const isBranch = currentUserRole === 'branch';
  const isHR = currentUserProfile?.role === 'hr' || 
               currentUserProfile?.role === 'payroll_officer' || 
               currentUserProfile?.assignedDuties?.['canManageLeaves'] === true ||
               currentUserProfile?.assignedDuties?.['canApproveLeaves'] === true;
  const canApprove = isAdmin || isBranch || currentUserProfile?.assignedDuties?.['canApproveLeaves'] === true;

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [showCamera, setShowCamera] = React.useState(false);

  const firestore = useFirestore();
  const [firestoreFallbackEmployee, setFirestoreFallbackEmployee] = React.useState<Employee | null>(null);

  // Match logged-in staff member to employee database record
  const matchedEmployeeInList = React.useMemo(() => {
    if (!employees || !currentUser) return null;
    const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;
    const userEmail = (currentUser.email || currentUserProfile?.email || '').toLowerCase().trim();
    const userName = (currentUserProfile?.displayName || currentUser.displayName || '').toLowerCase().trim();
    const userUid = currentUser.uid || currentUserProfile?.uid;

    if (linkedEmployeeId) {
      const directMatch = employees.find(e => e.id === linkedEmployeeId || (e as any).employeeId === linkedEmployeeId);
      if (directMatch) return directMatch;
    }

    return employees.find(e => {
      const rec = e as any;
      if (linkedEmployeeId && (e.id === linkedEmployeeId || rec.employeeId === linkedEmployeeId)) return true;
      if (userUid && (rec.userId === userUid || e.id === userUid)) return true;
      if (currentUserProfile?.employeeId && rec.employeeId === currentUserProfile.employeeId) return true;
      const offEmail = (e.officialEmail || '').toLowerCase().trim();
      const perEmail = (e.personalEmail || '').toLowerCase().trim();
      const genEmail = (e.email || '').toLowerCase().trim();
      if (userEmail && (offEmail === userEmail || perEmail === userEmail || genEmail === userEmail)) return true;
      if (userName && e.name && e.name.toLowerCase().trim() === userName) return true;
      return false;
    }) || null;
  }, [employees, currentUser, currentUserProfile]);

  // Fallback direct document fetch if branch filter or cold cache prevents finding employee in the list
  React.useEffect(() => {
    if (matchedEmployeeInList) {
      setFirestoreFallbackEmployee(null);
      return;
    }
    const fallbackId = (currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId || '').trim();
    if (!fallbackId || !firestore) return;

    let cancelled = false;
    void (async () => {
      try {
        const snap = await getDoc(doc(firestore, 'employees', fallbackId));
        if (!cancelled && snap.exists()) {
          setFirestoreFallbackEmployee({ ...(snap.data() as Employee), id: snap.id });
        }
      } catch (err) {
        console.error('Error loading fallback employee:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [matchedEmployeeInList, currentUserProfile?.linkedEmployeeDocId, currentUserProfile?.employeeId, firestore]);

  // Resolved staff dossier (with fallback synthesis if mapped in profile)
  const myEmployee = React.useMemo<Employee | null>(() => {
    if (matchedEmployeeInList) return matchedEmployeeInList;
    if (firestoreFallbackEmployee) return firestoreFallbackEmployee;

    // If profile has linked employee or staff credentials, synthesize a record so staff can submit leaves seamlessly
    if (currentUserProfile || currentUser) {
      const linkedId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId || currentUser?.uid;
      const displayName = currentUserProfile?.displayName || currentUser?.displayName;
      if (linkedId || displayName) {
        return {
          id: linkedId || 'staff-profile',
          name: displayName || 'Staff Member',
          email: currentUser?.email || currentUserProfile?.email || '',
          designation: currentUserProfile?.designation || 'Staff Member',
          phoneNumber: currentUserProfile?.phoneNumber || '',
          status: 'Active',
          dossierStatus: 'Draft',
          calculationSource: 'Basic Salary',
          amount: 0,
        } as Employee;
      }
    }
    return null;
  }, [matchedEmployeeInList, firestoreFallbackEmployee, currentUserProfile, currentUser]);

  const isStaffSelfService = !isAdmin && !isBranch && !isHR;

  const form = useForm<FormValues>({
    resolver: zodResolver(leaveFormSchema) as any,
    defaultValues: {
      employeeId: myEmployee ? myEmployee.id : '',
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date().toISOString().split('T')[0],
      type: canApprove ? 'CL' : 'Unassigned',
      status: canApprove ? 'Approved' : 'Pending',
      reason: '',
      proofs: [],
    },
  });

  const formValues = form.watch();
  const employeeType = formValues?.type || 'Unassigned';
  const employeeStartDate = formValues?.startDate || new Date().toISOString().split('T')[0];
  const employeeEndDate = formValues?.endDate || new Date().toISOString().split('T')[0];
  const employeeReason = formValues?.reason || '';

  const myEmployeeName = React.useMemo(() => {
    if (!myEmployee) return '';
    return `${myEmployee.srNo ? `${myEmployee.srNo}. ` : ''}${myEmployee.name}${myEmployee.designation ? ` (${myEmployee.designation})` : ''}`;
  }, [myEmployee]);

  // Keep employeeId synced when dialog opens, with initialEmployeeId priority for admins/branches
  // Staff self-service is strictly locked to the logged-in employee.
  React.useEffect(() => {
    if (open) {
      if (isStaffSelfService && myEmployee) {
        form.setValue('employeeId', myEmployee.id);
      } else if (initialEmployeeId) {
        form.setValue('employeeId', initialEmployeeId);
      } else if (myEmployee) {
        form.setValue('employeeId', myEmployee.id);
      }
    }
  }, [open, myEmployee, initialEmployeeId, isStaffSelfService, form]);

  const { fields: proofFields, append: appendProof, remove: removeProof } = useFieldArray({
    control: form.control,
    name: "proofs",
  });
  const selectedEmployeeId = form.watch('employeeId');
  const selectedEmployee = React.useMemo(
    () => employees?.find((employee) => employee.id === selectedEmployeeId),
    [employees, selectedEmployeeId]
  );
  const latestApprovedSalary = React.useMemo(() => {
    if (!selectedEmployee || !salaries) return undefined;
    return salaries
      .filter((salary) => salary.employeeId === selectedEmployee.id && salary.status === 'approved')
      .sort((a, b) => b.year - a.year || b.month - a.month)[0];
  }, [salaries, selectedEmployee]);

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
      toast({ variant: 'destructive', title: 'Camera Error', description: 'Could not access camera.' });
    }
  };

  const handleCapture = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      appendProof({ dataUrl, fileType: 'image/jpeg', fileName: `leave-capture-${Date.now()}.jpg` });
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
    if (isStaffSelfService && !myEmployee) {
      toast({
        variant: 'destructive',
        title: 'Staff dossier not mapped',
        description:
          'Ask an administrator to map your directory User ID to your staff roster entry via Staff Data → Staff Roster Matrix → Map User ID. You will then be auto-selected for every leave request.',
      });
      return;
    }
    setIsSubmitting(true);
    try {
      // Staff self-service can only ever file for the logged-in employee
      // (e.g. Kamaljot Kaur can only request for Kamaljot Kaur).
      const effectiveEmployeeId = isStaffSelfService && myEmployee ? myEmployee.id : data.employeeId;
      const targetEmp = employees?.find(e => e.id === effectiveEmployeeId);
      const empName = targetEmp?.name || currentUserProfile?.displayName || 'Staff Member';
      const isDirectApproval = canApprove && data.status === 'Approved';

      await addLeaveRequest({
        ...data,
        employeeId: effectiveEmployeeId,
        staffSnapshot: targetEmp
          ? {
              staffId: targetEmp.biometricId || targetEmp.employeeId || targetEmp.id.slice(0, 6),
              name: targetEmp.name,
              designation: targetEmp.designation || '',
              ...(targetEmp.srNo !== undefined ? { srNo: targetEmp.srNo } : {}),
            }
          : undefined,
        salarySnapshot: latestApprovedSalary
          ? {
              month: latestApprovedSalary.month,
              year: latestApprovedSalary.year,
              payableDays: Number(latestApprovedSalary.payableDays) || 0,
              totalDays: Number(latestApprovedSalary.totalDays) || 0,
              baseAmount: Number(latestApprovedSalary.baseAmount) || 0,
              basicSalary: Number(latestApprovedSalary.basicSalary) || 0,
              hra: Number(latestApprovedSalary.hra) || 0,
              da: Number(latestApprovedSalary.da) || 0,
              medicalAllowance: Number(latestApprovedSalary.medicalAllowance) || 0,
              otherAllowances: Number(latestApprovedSalary.otherAllowances) || 0,
              earnings: (latestApprovedSalary.earnings || []).map((earning) => ({
                name: earning.name,
                amount: Number(earning.value) || 0,
              })),
              grossSalary: Number(latestApprovedSalary.grossSalary) || 0,
              epfDeduction: Number(latestApprovedSalary.epfDeduction) || 0,
              esiDeduction: Number(latestApprovedSalary.esiDeduction) || 0,
              tdsDeduction: Number(latestApprovedSalary.tdsDeduction) || 0,
              professionalTax: Number(latestApprovedSalary.professionalTax) || 0,
              advanceDeduction: Number(latestApprovedSalary.advanceDeduction ?? latestApprovedSalary.advance) || 0,
              recovery: Number(latestApprovedSalary.recovery) || 0,
              otherDeductions: Number(latestApprovedSalary.otherDeductions) || 0,
              deductions: (latestApprovedSalary.deductions || []).map((deduction) => ({
                name: deduction.name,
                amount: Number(deduction.value) || 0,
              })),
              totalDeductions: Number(latestApprovedSalary.totalDeductions) || 0,
              employerEpf: Number(latestApprovedSalary.employerEpf) || 0,
              employerEsi: Number(latestApprovedSalary.employerEsi) || 0,
              netPayable: Number(latestApprovedSalary.netPayable ?? latestApprovedSalary.netSalary ?? 0),
            }
          : undefined,
        type: data.type || 'Unassigned',
        status: isDirectApproval ? 'Approved' : 'Pending',
        stage: isDirectApproval ? 'Approved' : 'HR_Review',
        approvedBy: isDirectApproval ? currentUser?.uid : undefined,
        approvedAt: isDirectApproval ? new Date().toISOString() : undefined,
      });

      if (!isDirectApproval) {
        // Collect HR and Admin emails to dispatch Stage 1 alert
        const alertRecipients = (allUsers || [])
          .filter(u => (u.role === 'admin' || u.role === 'branch' || u.role === 'hr' || u.role === 'payroll_officer' || u.assignedDuties?.canManageLeaves || u.assignedDuties?.canVerifyStaffData) && u.email)
          .map(u => u.email as string);

        if (alertRecipients.length > 0) {
          sendStaffSubmissionAlertAction({
            recipientEmails: alertRecipients,
            staffName: empName,
            staffId: targetEmp?.srNo ? `#${targetEmp.srNo}` : targetEmp?.id,
            branchName: currentUserProfile?.branchName || 'Institution Branch',
            requestType: 'Staff Leave Application',
            details: {
              'Category Requested': data.type || 'General / Unassigned',
              'Duration': `${data.startDate} to ${data.endDate}`,
              'Reason for Absence': data.reason,
              'Proof Documents': `${data.proofs?.length || 0} attached file(s)`,
            },
            actionUrl: typeof window !== 'undefined' ? `${window.location.origin}/dashboard/leaves` : undefined,
          }).catch(err => console.error('Staff submission email notification failed:', err));
        }
      }

      setOpen(false);
      setConfirmOpen(true);
      form.reset();
      toast({ 
        title: isDirectApproval ? 'Leave Authorized & Recorded' : 'Requisition Submitted for HR Verification', 
        description: isDirectApproval 
            ? 'Staff leave record has been authorized in registry.' 
            : 'Your request is forwarded to the HR & Payroll Officer for Stage 1 Verification. You will receive an automated email on status updates.' 
      });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Submission Failed', description: e.message });
    } finally {
      setIsSubmitting(false);
    }
  }

  const sortedEmployees = React.useMemo(() => {
    if (isStaffSelfService && myEmployee) return [myEmployee];
    return [...(employees || [])].sort((a,b) => (a.srNo || 999) - (b.srNo || 999));
  }, [employees, isStaffSelfService, myEmployee]);

  return (
    <Dialog open={open} onOpenChange={(val) => {
        setOpen(val);
        if (!val) stopCamera();
    }}>
      <DialogTrigger asChild>
        {triggerButton ? (
          triggerButton
        ) : (
          <Button size="lg" className="h-12 px-8 rounded-2xl font-black text-base shadow-xl active:scale-95 transition-all bg-primary text-white">
            <PlusCircle className="mr-2 h-5 w-5" /> Request Leave
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90svh] overflow-y-auto rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-8 bg-primary/5 border-b shrink-0">
          <DialogTitle className="text-2xl font-black">Staff Leave Requisition</DialogTitle>
          <DialogDescription className="font-medium text-slate-600">Submit a general request for authorization. Category will be assessed by Admin during review.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="p-8 space-y-8 text-slate-900">
            <div className="space-y-4">
                {isStaffSelfService ? (
                  myEmployee ? (
                  <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4">
                    <p className="text-[10px] font-black uppercase tracking-widest text-primary">Requesting As</p>
                    <p className="text-sm font-black text-slate-900 mt-1">
                      {myEmployee.srNo ? `${myEmployee.srNo}. ` : ''}{myEmployee.name}
                      {myEmployee.designation ? ` (${myEmployee.designation})` : ''}
                    </p>
                    <p className="text-[10px] font-medium text-muted-foreground mt-0.5">
                      Staff self-service is locked to your own dossier. Other staff cannot be selected.
                    </p>
                  </div>
                  ) : (
                  <div className="rounded-2xl border border-dashed border-amber-300 bg-amber-50 p-4 space-y-1.5">
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-700">
                      Staff Dossier Not Mapped
                    </p>
                    <p className="text-[11px] font-medium text-amber-800 leading-relaxed">
                      Your login ID is not yet mapped to a staff roster entry, so you cannot be auto-selected here.
                      Ask an administrator to open Staff Data → Staff Roster Matrix → Map User ID and map your
                      directory User ID to your dossier, then reload this page.
                    </p>
                  </div>
                  )
                ) : (
                <FormField control={form.control} name="employeeId" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Staff Member*</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                                <SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900">
                                    <SelectValue placeholder="Select staff identity..." />
                                </SelectTrigger>
                            </FormControl>
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                {sortedEmployees.map((e) => (
                                    <SelectItem key={e.id} value={e.id} className="font-bold">
                                        {e.srNo}. {e.name} ({e.designation})
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )} />
                )}

                {selectedEmployee && (
                  <div className="rounded-2xl border border-primary/15 bg-primary/5 p-4 space-y-2">
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-4 w-4 text-primary" />
                      <p className="text-[10px] font-black uppercase tracking-widest text-primary">Linked Staff Dossier</p>
                    </div>
                    <p className="text-xs font-bold text-slate-800">
                      {selectedEmployee.name} • {selectedEmployee.designation || 'Staff'}
                    </p>
                    <p className="text-[10px] font-medium text-muted-foreground">
                      Staff ID: {selectedEmployee.biometricId || selectedEmployee.employeeId || selectedEmployee.id.slice(0, 6)}
                      {selectedEmployee.srNo !== undefined ? ` • Staff No. ${selectedEmployee.srNo}` : ''}
                    </p>
                    {latestApprovedSalary ? (
                      <div className="space-y-1 border-t border-primary/10 pt-2">
                        <p className="text-[10px] font-black uppercase text-emerald-700">
                          Latest approved salary: {new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' })
                            .format(new Date(latestApprovedSalary.year, latestApprovedSalary.month - 1, 1))}
                        </p>
                        <p className="text-[10px] text-slate-700">
                          Basic ₹{Number(latestApprovedSalary.basicSalary || latestApprovedSalary.baseAmount || 0).toLocaleString('en-IN')}
                          {' • HRA ₹'}{Number(latestApprovedSalary.hra || 0).toLocaleString('en-IN')}
                          {' • DA ₹'}{Number(latestApprovedSalary.da || 0).toLocaleString('en-IN')}
                          {' • Medical ₹'}{Number(latestApprovedSalary.medicalAllowance || 0).toLocaleString('en-IN')}
                          {' • Other allowances ₹'}{Number(latestApprovedSalary.otherAllowances || 0).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[10px] font-bold text-slate-700">
                          Gross ₹{Number(latestApprovedSalary.grossSalary || 0).toLocaleString('en-IN')}
                          {' • EPF ₹'}{Number(latestApprovedSalary.epfDeduction || 0).toLocaleString('en-IN')}
                          {' • ESI ₹'}{Number(latestApprovedSalary.esiDeduction || 0).toLocaleString('en-IN')}
                          {' • TDS ₹'}{Number(latestApprovedSalary.tdsDeduction || 0).toLocaleString('en-IN')}
                        </p>
                        <p className="text-[10px] font-black text-emerald-800">
                          Net payable ₹{Number(latestApprovedSalary.netPayable ?? latestApprovedSalary.netSalary ?? 0).toLocaleString('en-IN')}
                        </p>
                      </div>
                    ) : (
                      <p className="text-[10px] font-medium text-muted-foreground">No approved salary record is linked to this staff dossier.</p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="startDate" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">From Date*</FormLabel>
                            <FormControl><Input type="date" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900" /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="endDate" render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">To Date*</FormLabel>
                            <FormControl><Input type="date" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900" /></FormControl>
                            <FormMessage />
                        </FormItem>
                    )} />
                </div>

                <FormField control={form.control} name="reason" render={({ field }) => (
                    <FormItem>
                        <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Context / Reason*</FormLabel>
                        <FormControl>
                            <Textarea placeholder="Explain the requirement for leave..." {...field} className="min-h-[100px] rounded-2xl bg-muted/50 border-none resize-none p-4 font-medium shadow-inner text-slate-900" />
                        </FormControl>
                        <FormMessage />
                    </FormItem>
                )} />

                <div className="space-y-3">
                    <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Evidence (Medical Certs / Docs)</FormLabel>
                    <div className="flex gap-2">
                        <Button type="button" variant="outline" size="sm" className="h-10 rounded-xl font-bold bg-white" onClick={() => fileInputRef.current?.click()}>
                            <Upload className="mr-2 h-3.5 w-3.5" /> Upload File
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
            </div>

            <div className="p-4 rounded-2xl bg-amber-50 border-2 border-dashed border-amber-200">
                <div className="flex gap-3">
                    <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0" />
                    <div>
                        <p className="text-[10px] font-black uppercase text-amber-800 tracking-widest">Administrative Notice</p>
                        <p className="text-[11px] font-medium text-amber-700 leading-relaxed mt-0.5">Approved leaves will be assessed and categorized (CL/ML/LWP) by the Admin during authorization.</p>
                    </div>
                </div>
            </div>

            <DialogFooter className="gap-3 border-t pt-6">
              <Button type="button" variant="ghost" className="rounded-xl font-bold h-12 px-8 border" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" className="rounded-xl font-black px-12 h-12 shadow-xl active:scale-95 transition-all bg-primary text-white" disabled={isSubmitting || (isStaffSelfService && !myEmployee)}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4 text-amber-400" />}
                Log Request
              </Button>
              <ConfirmLeaveRequestDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                employeeName={myEmployeeName}
                leaveType={employeeType}
                startDate={employeeStartDate}
                endDate={employeeEndDate}
                reason={employeeReason}
                onConfirm={() => {
                  form.handleSubmit(onSubmit)();
                }}
              />
            </DialogFooter>
          </form>
        </Form>

        {showCamera && (
            <div className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
                <div className="bg-background p-6 rounded-[2.5rem] space-y-4 w-full max-w-lg shadow-2xl text-slate-900">
                    <div className="flex justify-between items-center text-slate-900">
                        <h3 className="text-xl font-black">Lens Capture</h3>
                        <Button variant="ghost" size="icon" onClick={stopCamera} className="rounded-full"><X className="h-5 w-5" /></Button>
                    </div>
                    <video ref={videoRef} className="w-full aspect-video rounded-2xl bg-black" autoPlay muted playsInline />
                    <div className="flex gap-3 pt-2">
                        <Button className="flex-1 h-12 rounded-2xl font-bold text-white bg-primary" onClick={handleCapture}>Snap Specimen</Button>
                        <Button className="flex-1 h-12 rounded-2xl font-bold" variant="outline" onClick={stopCamera}>Discard</Button>
                    </div>
                </div>
            </div>
        )}
      </DialogContent>
    </Dialog>
  );
}