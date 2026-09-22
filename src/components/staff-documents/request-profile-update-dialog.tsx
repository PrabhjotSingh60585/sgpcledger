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
import { UserCheck, Sparkles, Loader2, Send, Edit3, ShieldAlert, Phone, Mail, Building, CreditCard, Award, HeartHandshake } from 'lucide-react';
import type { Employee, StaffProfileUpdateRequest } from '@/lib/types';

interface RequestProfileUpdateDialogProps {
  employee?: Employee;
  trigger?: React.ReactNode;
  onSuccess?: () => void;
}

export function RequestProfileUpdateDialog({ employee, trigger, onSuccess }: RequestProfileUpdateDialogProps) {
  const { employees, allUsers, addStaffProfileUpdateRequest, currentUser, currentUserProfile, currentUserRole } = useData();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Match current user to employee record if not passed in
  const targetEmployee = React.useMemo(() => {
    if (employee) return employee;
    if (!employees || !currentUser) return null;
    const userEmail = (currentUser.email || currentUserProfile?.email || '').toLowerCase().trim();
    const userName = (currentUserProfile?.displayName || currentUser.displayName || '').toLowerCase().trim();
    return employees.find(e => {
      const offEmail = (e.officialEmail || '').toLowerCase().trim();
      const perEmail = (e.personalEmail || '').toLowerCase().trim();
      const genEmail = (e.email || '').toLowerCase().trim();
      if (userEmail && (offEmail === userEmail || perEmail === userEmail || genEmail === userEmail)) return true;
      if (userName && e.name && e.name.toLowerCase().trim() === userName) return true;
      return false;
    }) || null;
  }, [employee, employees, currentUser, currentUserProfile]);

  // Form State for proposed updates
  const [phone, setPhone] = React.useState(targetEmployee?.phoneNumber || targetEmployee?.phone || targetEmployee?.mobileNumber || '');
  const [personalEmail, setPersonalEmail] = React.useState(targetEmployee?.personalEmail || targetEmployee?.email || '');
  const [permanentAddress, setPermanentAddress] = React.useState(targetEmployee?.permanentAddress || '');
  const [bankName, setBankName] = React.useState(targetEmployee?.bankName || '');
  const [accountNumber, setAccountNumber] = React.useState(targetEmployee?.accountNumber || '');
  const [ifscCode, setIfscCode] = React.useState(targetEmployee?.ifscCode || '');
  const [maritalStatus, setMaritalStatus] = React.useState<'Single' | 'Married' | 'Widowed' | 'Divorced'>(targetEmployee?.maritalStatus || 'Married');
  const [emergencyContact, setEmergencyContact] = React.useState(targetEmployee?.emergencyContact || '');
  const [emergencyPhone, setEmergencyPhone] = React.useState(targetEmployee?.emergencyPhone || '');
  const [highestQualification, setHighestQualification] = React.useState(targetEmployee?.highestQualification || '');
  const [reason, setReason] = React.useState('');

  // Reset values when targetEmployee changes
  React.useEffect(() => {
    if (targetEmployee && open) {
      setPhone(targetEmployee.phoneNumber || targetEmployee.phone || targetEmployee.mobileNumber || '');
      setPersonalEmail(targetEmployee.personalEmail || targetEmployee.email || '');
      setPermanentAddress(targetEmployee.permanentAddress || '');
      setBankName(targetEmployee.bankName || '');
      setAccountNumber(targetEmployee.accountNumber || '');
      setIfscCode(targetEmployee.ifscCode || '');
      setMaritalStatus(targetEmployee.maritalStatus || 'Married');
      setEmergencyContact(targetEmployee.emergencyContact || '');
      setEmergencyPhone(targetEmployee.emergencyPhone || '');
      setHighestQualification(targetEmployee.highestQualification || '');
      setReason('');
    }
  }, [targetEmployee, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetEmployee) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not identify linked staff profile.' });
      return;
    }

    // Build diff
    const proposed: Record<string, any> = {};
    const previous: Record<string, any> = {};

    if (phone !== (targetEmployee.phoneNumber || targetEmployee.phone || targetEmployee.mobileNumber || '')) {
      proposed.phone = phone;
      proposed.mobileNumber = phone;
      previous.phone = targetEmployee.phoneNumber || targetEmployee.phone || targetEmployee.mobileNumber || 'N/A';
    }
    if (personalEmail !== (targetEmployee.personalEmail || targetEmployee.email || '')) {
      proposed.personalEmail = personalEmail;
      previous.personalEmail = targetEmployee.personalEmail || targetEmployee.email || 'N/A';
    }
    if (permanentAddress !== (targetEmployee.permanentAddress || '')) {
      proposed.permanentAddress = permanentAddress;
      previous.permanentAddress = targetEmployee.permanentAddress || 'N/A';
    }
    if (bankName !== (targetEmployee.bankName || '')) {
      proposed.bankName = bankName;
      previous.bankName = targetEmployee.bankName || 'N/A';
    }
    if (accountNumber !== (targetEmployee.accountNumber || '')) {
      proposed.accountNumber = accountNumber;
      previous.accountNumber = targetEmployee.accountNumber || 'N/A';
    }
    if (ifscCode !== (targetEmployee.ifscCode || '')) {
      proposed.ifscCode = ifscCode;
      previous.ifscCode = targetEmployee.ifscCode || 'N/A';
    }
    if (maritalStatus !== (targetEmployee.maritalStatus || 'Married')) {
      proposed.maritalStatus = maritalStatus;
      previous.maritalStatus = targetEmployee.maritalStatus || 'Married';
    }
    if (emergencyContact !== (targetEmployee.emergencyContact || '')) {
      proposed.emergencyContact = emergencyContact;
      previous.emergencyContact = targetEmployee.emergencyContact || 'N/A';
    }
    if (emergencyPhone !== (targetEmployee.emergencyPhone || '')) {
      proposed.emergencyPhone = emergencyPhone;
      previous.emergencyPhone = targetEmployee.emergencyPhone || 'N/A';
    }
    if (highestQualification !== (targetEmployee.highestQualification || '')) {
      proposed.highestQualification = highestQualification;
      previous.highestQualification = targetEmployee.highestQualification || 'N/A';
    }

    if (Object.keys(proposed).length === 0) {
      toast({ variant: 'destructive', title: 'No Changes Detected', description: 'Please modify at least one field to submit a request.' });
      return;
    }

    setIsSubmitting(true);
    try {
      await addStaffProfileUpdateRequest({
        employeeId: targetEmployee.id,
        employeeName: targetEmployee.name,
        requesterEmail: currentUser?.email || targetEmployee.officialEmail || targetEmployee.personalEmail || '',
        proposedChanges: proposed,
        previousValues: previous,
        reason: reason || 'Staff self-service profile information update request.',
      });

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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" className="rounded-2xl font-bold h-11 px-5 border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 shadow-sm gap-2">
            <Edit3 className="h-4 w-4 text-amber-600" />
            Request Data Correction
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
            Propose updates to personal, contact, banking, or qualification records for <strong>{targetEmployee?.name || 'Staff Member'}</strong>.
            All edits route through HR verification and Branch Admin approval.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          {/* Notice Banner */}
          <div className="p-4 rounded-2xl bg-amber-50 border-2 border-dashed border-amber-200 flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs font-medium text-amber-800">
              <strong>Multi-Tier Audit Protocol:</strong> Submitted changes do not immediately overwrite the database. They route to the <strong>HR &amp; Payroll Officer (Stage 1)</strong> for verification, and then to the <strong>Branch Admin (Stage 2)</strong> for final sanction.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Phone Number */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1.5">
                <Phone className="h-3 w-3" /> Mobile / Contact Number
              </Label>
              <Input 
                value={phone} 
                onChange={e => setPhone(e.target.value)}
                placeholder="e.g., +91 9876543210"
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold"
              />
            </div>

            {/* Email Address */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1.5">
                <Mail className="h-3 w-3" /> Personal / Correspondence Email
              </Label>
              <Input 
                type="email"
                value={personalEmail} 
                onChange={e => setPersonalEmail(e.target.value)}
                placeholder="e.g., name@gmail.com"
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold"
              />
            </div>

            {/* Marital Status */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1.5">
                <HeartHandshake className="h-3 w-3" /> Marital Status
              </Label>
              <Select value={maritalStatus} onValueChange={(val) => setMaritalStatus(val as any)}>
                <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-2xl shadow-2xl">
                  <SelectItem value="Married" className="font-bold">Married</SelectItem>
                  <SelectItem value="Unmarried" className="font-bold">Unmarried</SelectItem>
                  <SelectItem value="Widowed" className="font-bold">Widowed</SelectItem>
                  <SelectItem value="Divorced" className="font-bold">Divorced</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Highest Qualification */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1.5">
                <Award className="h-3 w-3" /> Highest Academic / Professional Degree
              </Label>
              <Input 
                value={highestQualification} 
                onChange={e => setHighestQualification(e.target.value)}
                placeholder="e.g., M.A., B.Ed., Ph.D."
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold"
              />
            </div>

            {/* Bank Name */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1.5">
                <Building className="h-3 w-3" /> Salary Bank Name
              </Label>
              <Input 
                value={bankName} 
                onChange={e => setBankName(e.target.value)}
                placeholder="e.g., HDFC Bank, State Bank of India"
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold"
              />
            </div>

            {/* Bank Account Number */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1.5">
                <CreditCard className="h-3 w-3" /> Bank Account Number
              </Label>
              <Input 
                value={accountNumber} 
                onChange={e => setAccountNumber(e.target.value)}
                placeholder="e.g., 50100234567890"
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold font-mono"
              />
            </div>

            {/* IFSC Code */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500">Bank IFSC Code</Label>
              <Input 
                value={ifscCode} 
                onChange={e => setIfscCode(e.target.value.toUpperCase())}
                placeholder="e.g., HDFC0001234"
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold font-mono"
              />
            </div>

            {/* Emergency Contact Name */}
            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500">Emergency Contact Person</Label>
              <Input 
                value={emergencyContact} 
                onChange={e => setEmergencyContact(e.target.value)}
                placeholder="e.g., Spouse / Parent Name"
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold"
              />
            </div>

            {/* Emergency Phone */}
            <div className="space-y-1.5 md:col-span-2">
              <Label className="text-[10px] font-black uppercase text-slate-500">Emergency Contact Phone</Label>
              <Input 
                value={emergencyPhone} 
                onChange={e => setEmergencyPhone(e.target.value)}
                placeholder="e.g., +91 9876543210"
                className="h-11 rounded-2xl bg-muted/50 border-none font-bold"
              />
            </div>

            {/* Permanent Address */}
            <div className="space-y-1.5 md:col-span-2">
              <Label className="text-[10px] font-black uppercase text-slate-500">Permanent Residential Address</Label>
              <Textarea 
                value={permanentAddress} 
                onChange={e => setPermanentAddress(e.target.value)}
                placeholder="e.g., House No, Street, Village/City, District, State, PIN"
                className="min-h-[70px] rounded-2xl bg-muted/50 border-none font-medium resize-none p-3"
              />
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
