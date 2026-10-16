'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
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
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { UserCheck, Loader2, Send, Edit3, ShieldAlert, LockKeyhole, Lock, DollarSign, Wallet, Calendar, Building, Briefcase } from 'lucide-react';
import type { Employee } from '@/lib/types';
import { hasPermission } from '@/lib/permission-presets';

type SelfServiceEmployee = Pick<Employee, 'id' | 'name'> & Partial<Employee>;

type SelfServiceField = {
  key: keyof Employee;
  label: string;
  type?: string;
  multiline?: boolean;
  options?: readonly string[];
};

const selfServiceFields: readonly SelfServiceField[] = [
  { key: 'title', label: 'Title', options: ['Mr.', 'Mrs.', 'Ms.'] },
  { key: 'name', label: 'Full name' },
  { key: 'fatherOrHusbandName', label: 'Father / husband name' },
  { key: 'motherName', label: 'Mother name' },
  { key: 'spouseName', label: 'Spouse name' },
  { key: 'gender', label: 'Gender', options: ['Male', 'Female', 'Other'] },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date' },
  { key: 'maritalStatus', label: 'Marital status', options: ['Single', 'Married', 'Widowed', 'Divorced'] },
  { key: 'nationality', label: 'Nationality' },
  { key: 'socialCategory', label: 'Social category', options: ['General', 'SC', 'ST', 'OBC', 'EWS', 'Other'] },
  { key: 'differentlyAbled', label: 'Differently abled', options: ['No', 'Yes'] },
  { key: 'bloodGroup', label: 'Blood group' },
  { key: 'amritdhariStatus', label: 'Amritdhari status', options: ['Amritdhari', 'Non-Amritdhari', 'Sehajdhari'] },
  { key: 'phoneNumber', label: 'Mobile / contact number', type: 'tel' },
  { key: 'alternateMobile', label: 'Alternate mobile number', type: 'tel' },
  { key: 'personalEmail', label: 'Personal email', type: 'email' },
  { key: 'currentAddress', label: 'Current address', multiline: true },
  { key: 'permanentAddress', label: 'Permanent address', multiline: true },
  { key: 'emergencyContact', label: 'Emergency contact person' },
  { key: 'emergencyPhone', label: 'Emergency contact phone', type: 'tel' },
  { key: 'aadhaarNumber', label: 'Aadhaar number' },
  { key: 'panNumber', label: 'PAN number' },
  { key: 'highestQualification', label: 'Highest qualification' },
  { key: 'qualificationDetails', label: 'Qualification details', multiline: true },
  { key: 'bankName', label: 'Bank name' },
  { key: 'bankBranch', label: 'Bank branch' },
  { key: 'accountNumber', label: 'Bank account number' },
  { key: 'ifscCode', label: 'Bank IFSC code' },
];

interface RequestProfileUpdateDialogProps {
  employee?: Employee;
  trigger?: React.ReactNode;
  onSuccess?: () => void;
}

export function RequestProfileUpdateDialog({ employee, trigger, onSuccess }: RequestProfileUpdateDialogProps) {
  const {
    allUsers,
    staffProfileUpdateRequests,
    currentUser,
    currentUserProfile,
    currentUserRole,
  } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submittedRequestId, setSubmittedRequestId] = React.useState<string | null>(null);
  const [linkedEmployee, setLinkedEmployee] = React.useState<SelfServiceEmployee | null>(null);
  const [isLoadingLinkedEmployee, setIsLoadingLinkedEmployee] = React.useState(false);
  const canRequestUpdates = hasPermission(
    'canRequestStaffProfileUpdates',
    currentUserRole,
    currentUserProfile?.assignedDuties
  );

  React.useEffect(() => {
    if (employee || currentUserRole !== 'user' || !canRequestUpdates || !currentUser) {
      setLinkedEmployee(null);
      return;
    }

    let isCurrent = true;
    setIsLoadingLinkedEmployee(true);
    currentUser.getIdToken()
      .then((token) => fetch('/api/staff/profile-update-request', {
        headers: { Authorization: `Bearer ${token}` },
      }))
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'Could not load your linked staff dossier.');
        if (isCurrent && payload.profile?.id && payload.profile?.name) {
          setLinkedEmployee(payload.profile as SelfServiceEmployee);
        }
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setLinkedEmployee(null);
          toast({
            variant: 'destructive',
            title: 'Staff dossier unavailable',
            description: error instanceof Error ? error.message : 'Could not load your linked staff dossier.',
          });
        }
      })
      .finally(() => {
        if (isCurrent) setIsLoadingLinkedEmployee(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [employee, currentUserRole, canRequestUpdates, currentUser, toast]);

  const targetEmployee = employee || linkedEmployee;

  const [formValues, setFormValues] = React.useState<Record<string, string>>({});
  const [reason, setReason] = React.useState('');
  const pendingRequest = React.useMemo(
    () =>
      targetEmployee &&
      (staffProfileUpdateRequests || []).find(
        (request) =>
          request.employeeId === targetEmployee.id &&
          (request.status === 'Pending' || request.status === 'HR_Verified')
      ),
    [targetEmployee, staffProfileUpdateRequests]
  );
  const submittedRequest = (staffProfileUpdateRequests || []).find(
    (request) => request.id === submittedRequestId
  );
  const isProfileLocked = Boolean(
    pendingRequest ||
      (submittedRequestId &&
        (!submittedRequest || (submittedRequest.status !== 'Approved' && submittedRequest.status !== 'Rejected')))
  );

  React.useEffect(() => {
    if (
      submittedRequestId &&
      submittedRequest &&
      (submittedRequest.status === 'Approved' || submittedRequest.status === 'Rejected')
    ) {
      setSubmittedRequestId(null);
    }
  }, [submittedRequestId, submittedRequest]);

  // Reset values when targetEmployee changes
  React.useEffect(() => {
    if (targetEmployee && open) {
      const initialValues: Record<string, string> = {};
      selfServiceFields.forEach(({ key }) => {
        const value = targetEmployee[key];
        initialValues[key] =
          key === 'phoneNumber'
            ? String(targetEmployee.phoneNumber || targetEmployee.mobileNumber || targetEmployee.phone || '')
            : value == null
              ? ''
              : String(value);
      });
      setFormValues(initialValues);
      setReason('');
    }
  }, [targetEmployee, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEmployee) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not identify linked staff profile.' });
      return;
    }
    if (pendingRequest) {
      toast({
        variant: 'destructive',
        title: 'Profile locked',
        description: 'A profile update is already waiting for approval.',
      });
      return;
    }

    const proposed: Record<string, string> = {};
    selfServiceFields.forEach(({ key }) => {
      const nextValue = (formValues[key] || '').trim();
      const oldValue = String(targetEmployee[key] ?? '');
      if (nextValue !== oldValue) {
        proposed[key] = nextValue;
      }
    });
    if (Object.prototype.hasOwnProperty.call(proposed, 'phoneNumber')) {
      proposed.phone = proposed.phoneNumber;
      proposed.mobileNumber = proposed.phoneNumber;
    }

    if (Object.keys(proposed).length === 0) {
      toast({ variant: 'destructive', title: 'No Changes Detected', description: 'Please modify at least one field to submit a request.' });
      return;
    }

    setIsSubmitting(true);
    try {
      if (!currentUser) throw new Error('Sign in again before submitting your profile changes.');
      const token = await currentUser.getIdToken();
      const response = await fetch('/api/staff/profile-update-request', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          employeeId: targetEmployee.id,
          proposedChanges: proposed,
          reason: reason || 'Staff self-service profile information update request.',
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.requestId) {
        throw new Error(payload.error || 'Could not submit your profile update request.');
      }
      setSubmittedRequestId(payload.requestId);

      // Dispatch alert email to HR and Admin
      const alertRecipients = (allUsers || [])
        .filter(u => (u.role === 'admin' || u.role === 'branch' || u.role === 'hr' || u.role === 'payroll_officer' || u.assignedDuties?.['canVerifyStaffData'] === true) && u.email)
        .map(u => u.email as string);

      if (alertRecipients.length > 0) {
        sendStaffSubmissionAlertAction({
          recipientEmails: alertRecipients,
          staffName: targetEmployee.name,
          staffId: targetEmployee.srNo ? `#${targetEmployee.srNo}` : targetEmployee.id,
          branchName: currentUserProfile?.branchName || 'Institution Branch',
          requestType: 'Staff Profile & Dossier Update Request',
          details: {
            'Fields Modified': Object.keys(proposed).join(', '),
            'Justification': reason || 'Self-service record correction',
            'Verification Pipeline': 'Stage 1 (HR & Payroll Audit) -> Stage 2 (Admin Final Approval)',
          },
          actionUrl: typeof window !== 'undefined' ? `${window.location.origin}/dashboard/staff-documents` : undefined,
        }).catch(err => console.error('Staff profile submission notification failed:', err));
      }

      setOpen(false);
      toast({
        title: 'Profile Update Request Submitted',
        description: 'Your request has been routed to the HR & Payroll Officer for Stage 1 Verification. You will receive an email upon final clearance.'
      });
      if (onSuccess) onSuccess();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Submission Failed', description: err.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open && !isProfileLocked}
      onOpenChange={(nextOpen) => {
        if (!isProfileLocked) setOpen(nextOpen);
      }}
    >
      <DialogTrigger asChild>
        {trigger || (
          <Button
            variant="outline"
            disabled={!canRequestUpdates || !targetEmployee || isLoadingLinkedEmployee || isProfileLocked}
            className="rounded-2xl font-bold h-11 px-5 border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 shadow-sm gap-2"
          >
            {isProfileLocked ? <LockKeyhole className="h-4 w-4" /> : <Edit3 className="h-4 w-4 text-amber-600" />}
            {isProfileLocked
              ? 'Profile Locked - Awaiting Approval'
              : isLoadingLinkedEmployee
                ? 'Loading Linked Staff Dossier'
                : targetEmployee
                  ? 'View / Update Staff Dossier'
                  : 'Staff ID Mapping Required'}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-2xl max-h-[90svh] overflow-y-auto rounded-[2.5rem] border-none shadow-2xl p-0 text-slate-900">
        <DialogHeader className="p-8 bg-amber-500 text-white rounded-t-[2.5rem]">
          <div className="flex items-center gap-2 text-white/80 font-black uppercase text-[10px] tracking-widest">
            <UserCheck className="h-4 w-4" />
            Staff Self-Service Requisition
          </div>
          <DialogTitle className="text-2xl font-black text-white">Request Staff Data Update</DialogTitle>
          <DialogDescription className="text-white/80 font-medium text-xs mt-1">
            Edit your personal and staff dossier details for <strong>{targetEmployee?.name || 'Staff Member'}</strong>.
            Salary and payroll fields cannot be changed here. Submitted changes require HR and Branch approval.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          {/* Notice Banner */}
          <div className="p-4 rounded-2xl bg-amber-50 border-2 border-dashed border-amber-200 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs font-medium text-amber-800">
              <strong>Approval and verification:</strong> Submitted changes do not immediately overwrite the roster dossier. HR and the Branch Manager verify and approve them. Salary and payroll terms are locked by institutional authority and cannot be modified here.
            </div>
          </div>

          {/* 1. INSTITUTIONAL EMPLOYMENT & SALARY DETAILS (LOCKED) */}
          <div className="p-5 rounded-3xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center font-bold">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Institutional Employment & Salary Allocation</span>
                    <Badge variant="outline" className="text-[9px] font-black uppercase text-amber-700 bg-amber-100/60 border-amber-300">
                      Locked / Read-Only
                    </Badge>
                  </h4>
                  <p className="text-[10px] text-muted-foreground">
                    Regulated by Institutional Appointment Authority & Head Office Payroll Board.
                  </p>
                </div>
              </div>
              <Badge className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-mono border-none shrink-0 self-start sm:self-auto">
                Roster ID: {targetEmployee?.id || '—'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-1">
                <p className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1">
                  <Briefcase className="h-3 w-3" /> Designation
                </p>
                <p className="font-black text-slate-800 dark:text-slate-100 truncate">
                  {targetEmployee?.designation || 'Not Assigned'}
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-1">
                <p className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1">
                  <Wallet className="h-3 w-3 text-emerald-600" /> Basic / Rate
                </p>
                <p className="font-black text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  ₹{Number(targetEmployee?.amount || 0).toLocaleString('en-IN')}
                  <Lock className="h-3 w-3 text-amber-500 inline ml-0.5" />
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-1">
                <p className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1">
                  <Building className="h-3 w-3" /> Calc Source
                </p>
                <p className="font-black text-slate-800 dark:text-slate-100 truncate">
                  {targetEmployee?.calculationSource || 'Basic Salary'}
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-1">
                <p className="text-[10px] font-black uppercase text-slate-400">Scale / Grade</p>
                <p className="font-black text-slate-800 dark:text-slate-100 truncate">
                  {targetEmployee?.payScaleName || targetEmployee?.grade || 'Standard Grade'}
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-1">
                <p className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1">
                  <Calendar className="h-3 w-3" /> Appointment Date
                </p>
                <p className="font-black text-slate-800 dark:text-slate-100 truncate">
                  {targetEmployee?.appointmentDate || targetEmployee?.joiningDate || '—'}
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-1">
                <p className="text-[10px] font-black uppercase text-slate-400">Contract Type</p>
                <p className="font-black text-slate-800 dark:text-slate-100 truncate">
                  {targetEmployee?.contractType || 'Regular'}
                </p>
              </div>

              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-1">
                <p className="text-[10px] font-black uppercase text-slate-400">Roster Status</p>
                <Badge className={`text-[9px] uppercase font-black px-2 py-0 border-none ${targetEmployee?.status === 'Active' ? 'bg-emerald-500 text-white' : 'bg-slate-300 text-slate-700'}`}>
                  {targetEmployee?.status || 'Active'}
                </Badge>
              </div>

              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-1">
                <p className="text-[10px] font-black uppercase text-slate-400">Payroll Lock</p>
                <p className="text-[10px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                  <Lock className="h-3 w-3" /> Institutional Authority
                </p>
              </div>
            </div>
          </div>

          {/* 2. EDITABLE STAFF ROSTER PARTICULARS */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-1 border-b">
              <UserCheck className="h-4 w-4 text-emerald-600" />
              <h4 className="text-xs font-black uppercase tracking-tight text-slate-800 dark:text-slate-200">
                Staff Roster Dossier Data (Editable for Verification)
              </h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {selfServiceFields.map((field) => (
                <div
                  key={field.key}
                  className={`space-y-1.5 ${field.multiline ? 'md:col-span-2' : ''}`}
                >
                  <Label htmlFor={`staff-profile-${field.key}`} className="text-[10px] font-black uppercase text-slate-500">
                    {field.label}
                  </Label>
                  {field.options ? (
                    <Select
                      value={formValues[field.key] || '__unset__'}
                      onValueChange={(value) =>
                        setFormValues((previous) => ({
                          ...previous,
                          [field.key]: value === '__unset__' ? '' : value,
                        }))
                      }
                    >
                      <SelectTrigger id={`staff-profile-${field.key}`} className="h-11 rounded-2xl bg-muted/50 border-none font-bold">
                        <SelectValue placeholder={`Select ${field.label.toLowerCase()}`} />
                      </SelectTrigger>
                      <SelectContent className="rounded-2xl shadow-2xl">
                        <SelectItem value="__unset__">Not specified</SelectItem>
                        {field.options.map((option) => (
                          <SelectItem key={option} value={option}>{option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : field.multiline ? (
                    <Textarea
                      id={`staff-profile-${field.key}`}
                      value={formValues[field.key] || ''}
                      onChange={(event) =>
                        setFormValues((previous) => ({ ...previous, [field.key]: event.target.value }))
                      }
                      className="min-h-[70px] rounded-2xl bg-muted/50 border-none font-medium resize-none p-3"
                    />
                  ) : (
                    <Input
                      id={`staff-profile-${field.key}`}
                      type={field.type || 'text'}
                      value={formValues[field.key] || ''}
                      onChange={(event) =>
                        setFormValues((previous) => ({ ...previous, [field.key]: event.target.value }))
                      }
                      className="h-11 rounded-2xl bg-muted/50 border-none font-bold"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

            {/* Reason for Update */}
            <div className="space-y-1.5 md:col-span-2">
              <Label className="text-[10px] font-black uppercase text-slate-500">Reason / Justification for Correction*</Label>
              <Textarea 
                required
                value={reason} 
                onChange={e => setReason(e.target.value)}
                placeholder="e.g., Updated bank account details as requested by institutional accounts branch."
                className="min-h-[70px] rounded-2xl bg-muted/50 border-none font-medium resize-none p-3"
              />
            </div>

          <DialogFooter className="gap-2 border-t pt-6">
            <Button type="button" variant="ghost" className="rounded-xl font-bold" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" className="rounded-xl font-black bg-amber-500 hover:bg-amber-600 text-white gap-2 px-8" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Submit to HR for Verification
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
