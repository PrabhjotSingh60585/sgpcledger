'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  Users,
  UserCheck,
  ShieldAlert,
  ShieldCheck,
  Mail,
  Send,
  Eye,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Clock,
  Search,
  Filter,
  Sparkles,
  Building2,
  Calendar,
  AlertCircle,
  FileText,
  BadgeAlert,
  ArrowRight,
  Lock,
  LockKeyhole,
  KeyRound,
} from 'lucide-react';
import { format } from 'date-fns';
import type { Employee, StaffDocument } from '@/lib/types';
import { cn } from '@/lib/utils';
import { StaffDossierDialog } from '@/components/staff-documents/staff-dossier-dialog';
import { useFirestore } from '@/firebase';
import { verifyBranchUnlockKey } from '@/lib/branch-unlock-key';

const STAFF_PROFILE_REVIEW_FIELDS: Array<{ keys: Array<keyof Employee>; label: string }> = [
  { keys: ['name', 'fullName'], label: 'Full name' }, { keys: ['title'], label: 'Title' }, { keys: ['dateOfBirth'], label: 'Date of birth' }, { keys: ['gender'], label: 'Gender' },
  { keys: ['fatherOrHusbandName'], label: 'Father / husband name' }, { keys: ['phoneNumber', 'mobileNumber', 'phone'], label: 'Phone number' },
  { keys: ['officialEmail', 'personalEmail', 'email'], label: 'Email address' }, { keys: ['permanentAddress', 'currentAddress'], label: 'Address' },
  { keys: ['designation'], label: 'Designation' }, { keys: ['department', 'category', 'staffCategory'], label: 'Department / category' },
  { keys: ['joiningDate', 'appointmentDate'], label: 'Joining date' }, { keys: ['appointmentType', 'contractType'], label: 'Appointment / contract type' },
  { keys: ['highestQualification', 'qualificationDetails'], label: 'Highest qualification' }, { keys: ['aadhaarNumber'], label: 'Aadhaar / identity number' },
  { keys: ['panNumber'], label: 'PAN number' }, { keys: ['bankName'], label: 'Bank name' }, { keys: ['accountNumber'], label: 'Bank account number' },
  { keys: ['ifscCode'], label: 'IFSC code' }, { keys: ['emergencyContact'], label: 'Emergency contact name' },
  { keys: ['emergencyPhone'], label: 'Emergency contact phone' }, { keys: ['branchId'], label: 'Institution / branch' }, { keys: ['staffId', 'employeeId'], label: 'Staff ID' },
];

const REQUIRED_STAFF_DOCUMENTS = [
  'DMC / Academic Transcript', 'Joining Report / Joining Letter', 'Appointment / Offer Letter',
  'Degree / Diploma Certificate', 'Identity Proof (Aadhaar / Voter ID)', 'PAN Card',
  'Bank Passbook / Cancelled Cheque', 'Experience / Relieving Certificate', 'Police Verification / Medical Clearance',
];

function getEmployeeDocuments(employee: Employee, documents: StaffDocument[]) {
  return documents.filter(document => document.employeeId === employee.id ||
    (employee.userId && document.staffUserId === employee.userId) ||
    Boolean(document.staffName && employee.name && document.staffName.trim().toLowerCase() === employee.name.trim().toLowerCase()));
}

function getStaffDataReview(employee: Employee, documents: StaffDocument[]) {
  const missingProfileFields = STAFF_PROFILE_REVIEW_FIELDS
    .filter(({ keys }) => !keys.some(key => String(employee[key] ?? '').trim()))
    .map(({ label }) => label);
  const employeeDocuments = getEmployeeDocuments(employee, documents);
  const missingDocuments = REQUIRED_STAFF_DOCUMENTS.filter(type => !employeeDocuments.some(document => document.documentType === type && document.status === 'Verified'));
  const pendingDocuments = employeeDocuments.filter(document => document.status === 'Pending').length;
  const rejectedDocuments = employeeDocuments.filter(document => document.status === 'Rejected').length;
  return { missingProfileFields, missingDocuments, pendingDocuments, rejectedDocuments, documents: employeeDocuments, complete: missingProfileFields.length === 0 && missingDocuments.length === 0 && pendingDocuments === 0 && rejectedDocuments === 0 };
}

export function StaffVerificationDashboard() {
  const {
    employees = [],
    branches = [],
    safeNonAdminUsers = [],
    staffDocuments = [],
    currentUser,
    currentUserProfile,
    currentUserRole,
    currentBranchId,
    updateEmployee,
    lockAllEmployees,
    unlockAllEmployees,
  } = useData();

  const db = useFirestore();
  const { toast } = useToast();

  const STAFF_LOCK_KEY = 'sgpc_staff_verification_desk_locked';
  const [isDeskLocked, setIsDeskLocked] = React.useState<boolean>(false);
  const [unlockDialogOpen, setUnlockDialogOpen] = React.useState<boolean>(false);
  const [adminPin, setAdminPin] = React.useState<string>('');
  const [isUnlocking, setIsUnlocking] = React.useState<boolean>(false);

  // Filter state must be initialized before activeBranchId reads selectedBranchId.
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>('all');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [dateFrom, setDateFrom] = React.useState<string>('');
  const [dateTo, setDateTo] = React.useState<string>('');

  React.useEffect(() => {
    setIsDeskLocked(localStorage.getItem(STAFF_LOCK_KEY) === 'true');
  }, []);

  const setDeskLock = (locked: boolean) => {
    localStorage.setItem(STAFF_LOCK_KEY, String(locked));
    setIsDeskLocked(locked);
  };

  const activeBranchId = React.useMemo(() => {
    if (selectedBranchId && selectedBranchId !== 'all') return selectedBranchId;
    return currentBranchId || currentUserProfile?.branchId || (branches && branches[0]?.id) || 'main_branch';
  }, [selectedBranchId, currentBranchId, currentUserProfile, branches]);

  const handleVerifyAndLock = async () => {
    const unverifiedCount = (employees || []).filter(e => String(e.verificationStatus || '').toLowerCase() !== 'verified').length;
    try {
      if (lockAllEmployees) {
        await lockAllEmployees();
      }
      setDeskLock(true);
      toast({
        title: 'Staff Verification Desk Saved & Locked 🛡️',
        description: `${employees.length} staff records secured. ${unverifiedCount} record(s) still pending verification. Editing and status modifications are now locked on this station.`,
      });
    } catch (err: unknown) {
      setDeskLock(true);
      toast({
        title: 'Desk Locked',
        description: `Desk has been locked against changes. (${(err instanceof Error ? err.message : String(err)) || 'Local lock enforced'})`,
      });
    }
  };

  const handleAdminUnlock = async () => {
    const trimmed = adminPin.trim();
    if (!trimmed) {
      toast({ variant: 'destructive', title: 'Unlock Key Required', description: 'Please enter your branch unlock key or admin master passkey.' });
      return;
    }
    setIsUnlocking(true);
    try {
      const result = await verifyBranchUnlockKey(activeBranchId, trimmed, db);
      if (result.success) {
        setDeskLock(false);
        if (unlockAllEmployees) {
          await unlockAllEmployees();
        }
        setUnlockDialogOpen(false);
        setAdminPin('');
        toast({
          title: 'Staff Desk Unlocked 🟢',
          description: result.isCustomKey
            ? 'Branch authorization verified with custom unlock key. Actions enabled.'
            : 'Administrative clearance authorized. Staff verification actions enabled.',
        });
      } else {
        toast({ variant: 'destructive', title: 'Authorization Failed', description: result.reason || 'Invalid administrative credential or passkey.' });
      }
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Unlock Error', description: (err instanceof Error ? err.message : String(err)) || 'Could not verify authorization key.' });
    } finally {
      setIsUnlocking(false);
    }
  };

  const isAdmin = currentUserRole === 'admin';
  const isSuperAdmin = currentUserRole === 'superadmin';
  const isBranch = currentUserRole === 'branch';
  const isHR =
    currentUserProfile?.role === 'hr' ||
    currentUserProfile?.role === 'payroll_officer' ||
    currentUserProfile?.assignedDuties?.['canVerifyStaffData'] === true;

  // Dialog States
  const [assigningStaffIdEmp, setAssigningStaffIdEmp] = React.useState<Employee | null>(null);
  const [staffIdInput, setStaffIdInput] = React.useState<string>('');
  const [actionEmp, setActionEmp] = React.useState<Employee | null>(null);
  const [actionStage, setActionStage] = React.useState<'hr' | 'branch' | 'reject'>('hr');
  const [actionDecision, setActionDecision] = React.useState<'approve' | 'return' | 'reject'>('approve');
  const [actionRemarks, setActionRemarks] = React.useState<string>('');
  const [historyEmp, setHistoryEmp] = React.useState<Employee | null>(null);

  // Normalize staff verification status
  // Rule 1: Treat all existing staff without full verification as "Unverified"
  const normalizedEmployees = React.useMemo(() => {
    return (employees || []).map((emp, idx) => {
      let status = emp.verificationStatus;
      let stage = emp.verificationStage;

      // Backward compatibility normalization
      if (!status || status === 'unlinked' || status === 'pending_verification') {
        if (!emp.staffId && !emp.employeeId) {
          status = 'Staff ID Required';
          stage = 'Staff_ID';
        } else {
          status = 'Unverified';
          stage = 'Roster';
        }
      } else if (status === 'verified') {
        status = 'Fully Verified';
        stage = 'Fully_Verified';
      }

      return {
        ...emp,
        effectiveStatus: status,
        effectiveStage: stage || (status === 'Fully Verified' ? 'Fully_Verified' : 'Roster'),
        canonicalStaffId: emp.staffId || emp.employeeId || '',
      };
    });
  }, [employees]);

  // Compute Metrics
  const metrics = React.useMemo(() => {
    let list = normalizedEmployees;
    if (selectedBranchId !== 'all') {
      list = list.filter((e) => e.branchId === selectedBranchId || e.userId === selectedBranchId);
    }

    const total = list.length;
    const withoutStaffId = list.filter((e) => !e.canonicalStaffId).length;
    const invitationPending = list.filter((e) => e.effectiveStatus === 'Invitation Sent').length;
    const awaitingSubmission = list.filter((e) => e.effectiveStatus === 'Awaiting Staff Submission' || e.effectiveStatus === 'Unverified').length;
    const pendingHR = list.filter((e) => e.effectiveStatus === 'Pending HR Verification').length;
    const returnedByHR = list.filter((e) => e.effectiveStatus === 'Returned by HR').length;
    const pendingBranch = list.filter((e) => e.effectiveStatus === 'Pending Branch Verification').length;
    const returnedByBranch = list.filter((e) => e.effectiveStatus === 'Returned by Branch').length;
    const fullyVerified = list.filter((e) => e.effectiveStatus === 'Fully Verified').length;
    const rejected = list.filter((e) => e.effectiveStatus === 'Rejected').length;
    const needsDataReview = list.filter(e => !getStaffDataReview(e, staffDocuments).complete).length;

    return {
      total,
      withoutStaffId,
      invitationPending,
      awaitingSubmission,
      pendingHR,
      returnedByHR,
      pendingBranch,
      returnedByBranch,
      fullyVerified,
      rejected,
      needsDataReview,
    };
  }, [normalizedEmployees, selectedBranchId, staffDocuments]);

  // Filtered List
  const filteredEmployees = React.useMemo(() => {
    return normalizedEmployees.filter((emp) => {
      // Branch filter
      if (selectedBranchId !== 'all') {
        if (emp.branchId !== selectedBranchId && emp.userId !== selectedBranchId) {
          return false;
        }
      }

      // Status filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'without_id') {
          if (emp.canonicalStaffId) return false;
        } else if (statusFilter === 'needs_data_review') {
          if (getStaffDataReview(emp, staffDocuments).complete) return false;
        } else if (emp.effectiveStatus !== statusFilter) return false;
      }

      // Date Range Filter (based on updated / joining date)
      const empDate = emp.appointmentDate || emp.joiningDate || '';
      if (dateFrom && empDate && empDate.slice(0, 10) < dateFrom) return false;
      if (dateTo && empDate && empDate.slice(0, 10) > dateTo) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const name = (emp.name || '').toLowerCase();
        const id = (emp.canonicalStaffId || '').toLowerCase();
        const desig = (emp.designation || '').toLowerCase();
        if (!name.includes(q) && !id.includes(q) && !desig.includes(q)) {
          return false;
        }
      }

      return true;
    });
  }, [normalizedEmployees, selectedBranchId, statusFilter, dateFrom, dateTo, searchQuery, staffDocuments]);

  // 1. Assign Staff ID
  const handleAssignStaffId = async () => {
    if (!assigningStaffIdEmp || !staffIdInput.trim()) return;

    // Check duplicate staff ID
    const duplicate = (employees || []).find(
      (e) => (e.staffId === staffIdInput.trim() || e.employeeId === staffIdInput.trim()) && e.id !== assigningStaffIdEmp.id
    );
    if (duplicate) {
      toast({
        variant: 'destructive',
        title: 'Staff ID Duplicate',
        description: `Staff ID "${staffIdInput.trim()}" is already assigned to ${duplicate.name}.`,
      });
      return;
    }

    try {
      const auditEntry = {
        action: 'ASSIGN_STAFF_ID',
        performedBy: currentUser?.uid || 'admin',
        performedByName: currentUserProfile?.displayName || currentUser?.email || 'Administrator',
        timestamp: new Date().toISOString(),
        fromStatus: assigningStaffIdEmp.verificationStatus || 'Staff ID Required',
        toStatus: 'Pending HR Verification',
        remarks: `Assigned unique Staff ID: ${staffIdInput.trim()}`,
      };

      await updateEmployee(assigningStaffIdEmp.id, {
        staffId: staffIdInput.trim(),
        employeeId: staffIdInput.trim(),
        verificationStatus: 'Pending HR Verification',
        verificationStage: 'HR_Verification',
        verificationAuditTrail: [...(assigningStaffIdEmp.verificationAuditTrail || []), auditEntry],
      });

      toast({
        title: 'Staff ID Assigned 🟢',
        description: `Linked ${staffIdInput.trim()} to ${assigningStaffIdEmp.name} and forwarded to HR Verification queue.`,
      });
      setAssigningStaffIdEmp(null);
      setStaffIdInput('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Action Failed', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // 2. Send / Resend Invitation
  const handleSendInvitation = async (emp: Employee) => {
    try {
      const auditEntry = {
        action: 'SEND_INVITATION',
        performedBy: currentUser?.uid || 'admin',
        performedByName: currentUserProfile?.displayName || currentUser?.email || 'Officer',
        timestamp: new Date().toISOString(),
        fromStatus: emp.verificationStatus || 'Unverified',
        toStatus: 'Invitation Sent',
        remarks: `Official portal verification invitation dispatched to ${emp.officialEmail || emp.personalEmail || emp.email || 'staff contact'}.`,
      };

      await updateEmployee(emp.id, {
        invitationStatus: 'Invitation Sent',
        invitationSentAt: new Date().toISOString(),
        verificationStatus: 'Invitation Sent',
        verificationAuditTrail: [...(emp.verificationAuditTrail || []), auditEntry],
      });

      const email = emp.officialEmail || emp.personalEmail || emp.email || '';
      const portalUrl = typeof window !== 'undefined' ? `${window.location.origin}/login/staff` : '/login/staff';
      const inviteMessage = [
        `Dear ${emp.name},`,
        '',
        'You are invited to activate your SGPC Ledger staff portal account.',
        `Staff signup code: ${emp.signupCode || 'Use the code shown in your staff invitation'}`,
        `Staff login portal: ${portalUrl}`,
        '',
        'Instructions:',
        '1. Open the staff login portal using the link above.',
        '2. Choose Sign Up / Activate Account.',
        '3. Enter your invitation signup code and the email address registered with the school.',
        '4. Verify your identity and set your password.',
        '5. Sign in to view the staff information and services assigned to your account.',
        'Keep this code private and contact the school office if your code is rejected.',
      ].join('\\n');
      try {
        if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(inviteMessage);
        toast({
          title: 'Invitation Prepared',
          description: `Invitation status recorded for ${emp.name}. Instructions ${Boolean(navigator.clipboard?.writeText) ? 'were copied to your clipboard' : 'are ready to share'}${email ? ` for ${email}` : ''}. No email was sent automatically by this action.`,
        });
      } catch {
        toast({ title: 'Invitation Prepared', description: `Status recorded for ${emp.name}. Share the staff signup code and login instructions manually.` });
      }
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // 3. Process Verification Decision (HR Stage 1 or Branch Stage 2)
  const handleProcessVerification = async () => {
    if (!actionEmp) return;

    if (actionDecision === 'approve') {
      const review = getStaffDataReview(actionEmp, staffDocuments);
      if (!review.complete) {
        const issues = [
          review.missingProfileFields.length ? `${review.missingProfileFields.length} profile field(s) missing` : '',
          review.missingDocuments.length ? `${review.missingDocuments.length} required document(s) not verified` : '',
          review.pendingDocuments ? `${review.pendingDocuments} document(s) awaiting review` : '',
          review.rejectedDocuments ? `${review.rejectedDocuments} rejected document(s)` : '',
        ].filter(Boolean).join('; ');
        toast({ variant: 'destructive', title: 'Complete staff data review first', description: `${issues}. Open the staff dossier, complete the profile, and inspect/verify documents before approving.` });
        return;
      }
    }

    try {
      let newStatus: string = actionEmp.verificationStatus || 'Unverified';
      let newStage: string = actionEmp.verificationStage || 'Roster';
      const verifierName = currentUserProfile?.displayName || currentUser?.email || 'Verification Officer';
      const nowIso = new Date().toISOString();

      if (actionStage === 'hr') {
        if (actionDecision === 'approve') {
          newStatus = 'Pending Branch Verification';
          newStage = 'Branch_Verification';
        } else if (actionDecision === 'return') {
          newStatus = 'Returned by HR';
          newStage = 'HR_Verification';
        } else {
          newStatus = 'Rejected';
          newStage = 'Rejected';
        }
      } else if (actionStage === 'branch') {
        if (actionDecision === 'approve') {
          newStatus = 'Fully Verified';
          newStage = 'Fully_Verified';
        } else if (actionDecision === 'return') {
          newStatus = 'Returned by Branch';
          newStage = 'HR_Verification';
        } else {
          newStatus = 'Rejected';
          newStage = 'Rejected';
        }
      }

      const auditEntry = {
        action: `${actionStage.toUpperCase()}_${actionDecision.toUpperCase()}`,
        performedBy: currentUser?.uid || 'officer',
        performedByName: verifierName,
        timestamp: nowIso,
        fromStatus: actionEmp.verificationStatus || 'Pending',
        toStatus: newStatus,
        remarks: actionRemarks || `Action completed by ${verifierName}`,
      };

      const updatePayload: any = {
        verificationStatus: newStatus,
        verificationStage: newStage,
        verificationRemarks: actionRemarks,
        verificationAuditTrail: [...(actionEmp.verificationAuditTrail || []), auditEntry],
      };

      if (actionStage === 'hr') {
        updatePayload.hrVerifiedBy = currentUser?.uid;
        updatePayload.hrVerifiedByName = verifierName;
        updatePayload.hrVerifiedAt = nowIso;
        updatePayload.hrRemarks = actionRemarks;
      } else if (actionStage === 'branch') {
        updatePayload.branchVerifiedBy = currentUser?.uid;
        updatePayload.branchVerifiedByName = verifierName;
        updatePayload.branchVerifiedAt = nowIso;
        updatePayload.branchRemarks = actionRemarks;
      }

      await updateEmployee(actionEmp.id, updatePayload);

      toast({
        title: `Verification Updated 🟢`,
        description: `${actionEmp.name} transitioned to "${newStatus}".`,
      });
      setActionEmp(null);
      setActionRemarks('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };


  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Fully Verified':
        return <Badge className="bg-emerald-500 text-white font-black text-[10px]">Fully Verified</Badge>;
      case 'Pending HR Verification':
        return <Badge className="bg-amber-100 text-amber-800 border-amber-300 font-bold text-[10px]">Pending HR</Badge>;
      case 'Pending Branch Verification':
        return <Badge className="bg-blue-100 text-blue-800 border-blue-300 font-bold text-[10px]">Pending Branch</Badge>;
      case 'Returned by HR':
      case 'Returned by Branch':
        return <Badge className="bg-orange-100 text-orange-800 border-orange-300 font-bold text-[10px]">{status}</Badge>;
      case 'Staff ID Required':
        return <Badge variant="outline" className="border-rose-400 text-rose-700 bg-rose-50 font-black text-[10px]">ID Required</Badge>;
      case 'Invitation Sent':
        return <Badge className="bg-indigo-100 text-indigo-800 border-indigo-300 font-bold text-[10px]">Invite Sent</Badge>;
      case 'Rejected':
        return <Badge variant="destructive" className="font-black text-[10px]">Rejected</Badge>;
      default:
        return <Badge variant="outline" className="border-slate-300 text-slate-700 bg-slate-50 font-bold text-[10px]">Unverified</Badge>;
    }
  };

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-500 text-slate-900 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Institutional Governance &amp; Compliance
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900">
            Staff Profile &amp; Document Verification Desk
          </h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm">
            End-to-end verification pipeline: Staff ID Assignment → Stage 1 HR Review → Stage 2 Branch Verification Desk → Final Activation.
          </p>
        </div>

        {/* Actions & Global Branch Filter */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={handleVerifyAndLock}
            disabled={isDeskLocked}
            className="h-9 px-3 rounded-xl font-black text-xs uppercase tracking-wider border-emerald-400 text-emerald-800 hover:bg-emerald-50 shadow-xs"
          >
            <ShieldCheck className="h-4 w-4 mr-1.5" /> Save & Lock Desk
          </Button>

          {isDeskLocked && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setUnlockDialogOpen(true)}
              className="h-9 px-3 rounded-xl font-black text-xs uppercase tracking-wider border-amber-400 text-amber-800 hover:bg-amber-50 shadow-xs"
            >
              <KeyRound className="h-4 w-4 mr-1.5" /> Unlock (Admin / Branch Key)
            </Button>
          )}

          {(isAdmin || isSuperAdmin || currentUserRole === 'executive') && (
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-2.5 py-1 shadow-xs">
              <Building2 className="h-4 w-4 text-slate-500" />
              <span className="text-[10px] font-black uppercase text-slate-500">Filter Branch:</span>
              <Select value={selectedBranchId} onValueChange={setSelectedBranchId}>
                <SelectTrigger className="h-7 border-none font-bold text-xs shadow-none w-[150px] bg-transparent">
                  <SelectValue placeholder="All Branches" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-xl">
                  <SelectItem value="all" className="font-bold">All Branches Consolidated</SelectItem>
                  {safeNonAdminUsers.map((u) => (
                    <SelectItem key={u.uid} value={u.uid}>
                      {u.displayName || u.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </div>

      {isDeskLocked && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs md:text-sm font-semibold text-amber-900 shadow-xs">
          <LockKeyhole className="h-4 w-4 text-amber-700 shrink-0" />
          <span>Staff Verification Desk is verified and locked on this station. ID assignments and stage approvals are protected. Enter your branch unlock key or admin master passkey to make changes.</span>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3">
        <Card className="rounded-2xl border-slate-200 p-4 bg-white shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Total Staff Records</div>
          <div className="text-2xl font-black text-slate-900">{metrics.total}</div>
          <div className="text-[11px] text-slate-500 font-medium mt-0.5">All roster records</div>
        </Card>

        <Card className="rounded-2xl border-rose-200 p-4 bg-rose-50/50 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-rose-700 mb-1">Without Staff ID</div>
          <div className="text-2xl font-black text-rose-700">{metrics.withoutStaffId}</div>
          <div className="text-[11px] text-rose-600 font-medium mt-0.5">ID assignment pending</div>
        </Card>

        <Card className="rounded-2xl border-indigo-200 p-4 bg-indigo-50/50 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-indigo-700 mb-1">Invitation Sent</div>
          <div className="text-2xl font-black text-indigo-700">{metrics.invitationPending}</div>
          <div className="text-[11px] text-indigo-600 font-medium mt-0.5">Awaiting submission</div>
        </Card>

        <Card className="rounded-2xl border-amber-200 p-4 bg-amber-50/50 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-amber-700 mb-1">Pending HR Review</div>
          <div className="text-2xl font-black text-amber-700">{metrics.pendingHR}</div>
          <div className="text-[11px] text-amber-600 font-medium mt-0.5">Stage 1 verification</div>
        </Card>

        <Card className="rounded-2xl border-blue-200 p-4 bg-blue-50/50 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-blue-700 mb-1">Pending Branch Desk</div>
          <div className="text-2xl font-black text-blue-700">{metrics.pendingBranch}</div>
          <div className="text-[11px] text-blue-600 font-medium mt-0.5">Stage 2 verification</div>
        </Card>

        <Card className="rounded-2xl border-emerald-200 p-4 bg-emerald-50/50 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700 mb-1">Fully Verified</div>
          <div className="text-2xl font-black text-emerald-700">{metrics.fullyVerified}</div>
          <div className="text-[11px] text-emerald-600 font-medium mt-0.5">Unlocked workflows</div>
        </Card>
        <Card className="rounded-2xl border-orange-200 p-4 bg-orange-50/50 shadow-xs">
          <div className="text-[10px] font-black uppercase tracking-wider text-orange-700 mb-1">Data Review Required</div>
          <div className="text-2xl font-black text-orange-700">{metrics.needsDataReview}</div>
          <div className="text-[11px] text-orange-700 font-medium mt-0.5">Profile gaps or documents</div>
        </Card>
      </div>

      {/* Main Roster Verification Table Card */}
      <Card className="rounded-[2.5rem] border-slate-200 shadow-sm bg-white overflow-hidden">
        <CardHeader className="p-6 pb-3 border-b bg-slate-50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-lg font-black text-slate-900">
                Staff Verification Roster ({filteredEmployees.length} Records)
              </CardTitle>
              <CardDescription className="text-sm">
                Review profile details and required documents alongside Staff ID, HR, and Branch verification stages.
              </CardDescription>
            </div>

            {/* Filter Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Search name, Staff ID, designation..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-10 pl-8 text-sm w-[260px] rounded-xl bg-white"
                />
              </div>

              {/* Status Filter */}
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[170px] h-10 text-sm font-bold rounded-xl bg-white">
                  <SelectValue placeholder="All Stages" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Records</SelectItem>
                  <SelectItem value="without_id">Without Staff ID</SelectItem>
                  <SelectItem value="needs_data_review">Needs profile/document review</SelectItem>
                  <SelectItem value="Unverified">Unverified</SelectItem>
                  <SelectItem value="Invitation Sent">Invitation Sent</SelectItem>
                  <SelectItem value="Pending HR Verification">Pending HR</SelectItem>
                  <SelectItem value="Returned by HR">Returned by HR</SelectItem>
                  <SelectItem value="Pending Branch Verification">Pending Branch</SelectItem>
                  <SelectItem value="Returned by Branch">Returned by Branch</SelectItem>
                  <SelectItem value="Fully Verified">Fully Verified</SelectItem>
                  <SelectItem value="Rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <Table className="min-w-[1380px]">
            <TableHeader className="bg-slate-100/70">
              <TableRow>
                <TableHead className="w-12 text-center font-bold text-sm">Sr.</TableHead>
                <TableHead className="font-bold text-sm">Staff Name</TableHead>
                <TableHead className="font-bold text-sm">Signup Email</TableHead>
                <TableHead className="font-bold text-sm">Signup Code</TableHead>
                <TableHead className="font-bold text-sm">Staff ID</TableHead>
                <TableHead className="font-bold text-sm">Branch / Institution</TableHead>
                <TableHead className="font-bold text-sm">Designation</TableHead>
                <TableHead className="font-bold text-sm">Profile &amp; Documents</TableHead>
                <TableHead className="font-bold text-sm">Stage</TableHead>
                <TableHead className="font-bold text-sm">Status</TableHead>
                <TableHead className="text-center font-bold text-sm">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEmployees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={11} className="h-32 text-center text-slate-400 font-bold">
                    No matching staff records found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredEmployees.map((emp, idx) => (
                  <TableRow key={emp.id} className="hover:bg-slate-50/70 font-medium">
                    <TableCell className="text-center font-bold text-slate-500 text-xs">
                      {emp.srNo || idx + 1}
                    </TableCell>
                    <TableCell className="font-black text-slate-900 text-xs">
                      {emp.name}
                    </TableCell>
                    <TableCell className="text-slate-700 text-sm">
                      {(emp as any).userEmail || emp.officialEmail || emp.personalEmail || emp.email || safeNonAdminUsers.find((user) => user.employeeId === emp.id || user.uid === (emp as any).userId)?.email ? (
                        <span className="font-semibold whitespace-nowrap">
                          {(emp as any).userEmail || emp.officialEmail || emp.personalEmail || emp.email || safeNonAdminUsers.find((user) => user.employeeId === emp.id || user.uid === (emp as any).userId)?.email}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic">Not registered</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {emp.signupCode ? (
                        <Badge variant="outline" className="font-mono font-black text-indigo-700 bg-indigo-50 border-indigo-200">
                          {emp.signupCode}
                        </Badge>
                      ) : (
                        <span className="text-slate-400 font-bold italic text-[11px]">Auto</span>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {emp.canonicalStaffId ? (
                        <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-lg border">
                          {emp.canonicalStaffId}
                        </span>
                      ) : (
                        <span className="text-rose-500 font-bold italic text-[11px]">Not Assigned</span>
                      )}
                    </TableCell>
                    <TableCell className="text-slate-600 text-xs">
                      {branches?.find((b) => b.id === emp.branchId)?.branchName ||
                        safeNonAdminUsers?.find((u) => u.uid === emp.branchId)?.displayName ||
                        'Institutional Branch'}
                    </TableCell>
                    <TableCell className="text-slate-700 text-xs">
                      {emp.designation}
                    </TableCell>
                    <TableCell className="text-xs">
                      {(() => {
                        const review = getStaffDataReview(emp, staffDocuments);
                        const completedFields = STAFF_PROFILE_REVIEW_FIELDS.length - review.missingProfileFields.length;
                        return <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5">
                            <Badge variant={review.missingProfileFields.length ? 'outline' : 'default'} className={review.missingProfileFields.length ? 'border-amber-300 bg-amber-50 text-amber-800' : 'bg-emerald-600'}>
                              Profile {completedFields}/{STAFF_PROFILE_REVIEW_FIELDS.length}
                            </Badge>
                            <Badge variant={review.missingDocuments.length || review.pendingDocuments || review.rejectedDocuments ? 'outline' : 'default'} className={review.missingDocuments.length || review.pendingDocuments || review.rejectedDocuments ? 'border-amber-300 bg-amber-50 text-amber-800' : 'bg-emerald-600'}>
                              Docs {REQUIRED_STAFF_DOCUMENTS.filter(type => review.documents.some(document => document.documentType === type && document.status === 'Verified')).length}/{REQUIRED_STAFF_DOCUMENTS.length}
                            </Badge>
                          </div>
                          <div className={cn('text-[10px] font-semibold', review.complete ? 'text-emerald-700' : 'text-amber-700')}>
                            {review.complete ? 'Ready for verification' : [
                              review.missingProfileFields.length ? `${review.missingProfileFields.length} profile gaps` : '',
                              review.missingDocuments.length ? `${review.missingDocuments.length} required docs missing/unverified` : '',
                              review.pendingDocuments ? `${review.pendingDocuments} pending` : '',
                              review.rejectedDocuments ? `${review.rejectedDocuments} rejected` : '',
                            ].filter(Boolean).join(' · ')}
                          </div>
                          {!review.complete && <div className="max-w-[250px] text-[9px] text-muted-foreground" title={`Profile gaps: ${review.missingProfileFields.join(', ') || 'none'}; required documents: ${review.missingDocuments.join(', ') || 'none'}`}>
                            {review.missingProfileFields.length ? `Profile: ${review.missingProfileFields.slice(0, 2).join(', ')}${review.missingProfileFields.length > 2 ? '…' : ''}` : `Docs: ${review.missingDocuments.slice(0, 2).join(', ')}${review.missingDocuments.length > 2 ? '…' : ''}`}
                          </div>}
                        </div>;
                      })()}
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className="font-semibold text-slate-600 text-[11px]">
                        {emp.effectiveStage.replace(/_/g, ' ')}
                      </span>
                    </TableCell>
                    <TableCell className="text-xs">
                      {getStatusBadge(emp.effectiveStatus)}
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        {/* 1. Assign Staff ID Button if missing */}
                        {!emp.canonicalStaffId && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isDeskLocked}
                            onClick={() => {
                              if (isDeskLocked) {
                                toast({ variant: 'destructive', title: 'Desk Locked', description: 'Unlock staff desk with authorization passkey before assigning staff IDs.' });
                                return;
                              }
                              setAssigningStaffIdEmp(emp);
                              setStaffIdInput(`SGPC-EMP-${String(emp.srNo || idx + 1).padStart(4, '0')}`);
                            }}
                            className="h-7 px-2 text-[11px] font-bold text-rose-700 border-rose-300 bg-rose-50 hover:bg-rose-100 rounded-lg disabled:opacity-50"
                          >
                            Assign Staff ID
                          </Button>
                        )}

                        {/* 2. Send Invitation */}
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isDeskLocked}
                          onClick={() => {
                            if (isDeskLocked) {
                              toast({ variant: 'destructive', title: 'Desk Locked', description: 'Unlock staff desk with authorization passkey before sending invites.' });
                              return;
                            }
                            handleSendInvitation(emp);
                          }}
                          className="h-7 px-2 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 rounded-lg disabled:opacity-50"
                          title="Send or resend portal invitation"
                        >
                          <Send className="h-3 w-3 mr-1" />
                          {emp.invitationStatus === 'Invitation Sent' ? 'Resend Invite' : 'Send Invite'}
                        </Button>

                        {/* 3. Stage 1: HR Review Button */}
                        {(isHR || isAdmin || isSuperAdmin) && emp.canonicalStaffId && emp.effectiveStatus === 'Pending HR Verification' && (
                          <Button
                            size="sm"
                            disabled={isDeskLocked}
                            onClick={() => {
                              if (isDeskLocked) {
                                toast({ variant: 'destructive', title: 'Desk Locked', description: 'Unlock staff desk with authorization passkey before performing HR review.' });
                                return;
                              }
                              setActionEmp(emp);
                              setActionStage('hr');
                              setActionDecision('approve');
                              setActionRemarks('');
                            }}
                            className="h-7 px-2 text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg disabled:opacity-50"
                          >
                            HR Review
                          </Button>
                        )}

                        {/* 4. Stage 2: Branch Verification Desk Button */}
                        {(isBranch || isAdmin || isSuperAdmin) && emp.effectiveStatus === 'Pending Branch Verification' && (
                          <Button
                            size="sm"
                            disabled={isDeskLocked}
                            onClick={() => {
                              if (isDeskLocked) {
                                toast({ variant: 'destructive', title: 'Desk Locked', description: 'Unlock staff desk with authorization passkey before performing Branch verification.' });
                                return;
                              }
                              setActionEmp(emp);
                              setActionStage('branch');
                              setActionDecision('approve');
                              setActionRemarks('');
                            }}
                            className="h-7 px-2 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50"
                          >
                            Branch Desk
                          </Button>
                        )}

                        {/* 5. View Full Dossier */}
                        <StaffDossierDialog
                          employee={emp}
                          defaultTab="documents"
                          trigger={
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px] font-bold text-slate-600 hover:bg-slate-100 rounded-lg"
                            >
                              <Eye className="h-3 w-3 mr-1" /> Dossier
                            </Button>
                          }
                        />

                        {/* 6. Dedicated Full-Screen Permissions */}
                        <Link href={`/dashboard/user-management/permissions/${emp.userId || emp.id}`}>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-[11px] font-bold text-primary border-primary/30 hover:bg-primary/10 rounded-lg"
                            title={`Configure full-screen permissions for ${emp.name}`}
                          >
                            <ShieldCheck className="h-3 w-3 mr-1 text-primary" /> Permissions
                          </Button>
                        </Link>

                        {/* 7. View Verification Audit Trail */}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setHistoryEmp(emp)}
                          className="h-7 px-1.5 text-[11px] font-bold text-slate-500 hover:bg-slate-100 rounded-lg"
                          title="View Verification History"
                        >
                          <Clock className="h-3 w-3" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Dialog 1: Assign Staff ID */}
      <Dialog open={!!assigningStaffIdEmp} onOpenChange={(open) => !open && setAssigningStaffIdEmp(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black">Assign Canonical Staff ID</DialogTitle>
            <DialogDescription className="text-xs">
              Generate or enter a unique Staff ID for {assigningStaffIdEmp?.name}. This permanently links Staff Dossier, Salary Desk, and Leave Management.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-500">Staff Member</Label>
              <Input value={assigningStaffIdEmp?.name || ''} disabled className="h-9 font-bold bg-slate-50" />
            </div>

            <div className="space-y-1">
              <Label className="text-[10px] font-black uppercase text-slate-500">Unique Staff ID *</Label>
              <Input
                value={staffIdInput}
                onChange={(e) => setStaffIdInput(e.target.value)}
                placeholder="e.g. SGPC-EMP-1001"
                className="h-9 font-bold"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setAssigningStaffIdEmp(null)} className="h-9 text-xs font-bold">
              Cancel
            </Button>
            <Button onClick={handleAssignStaffId} className="h-9 text-xs font-black bg-primary text-white">
              Save &amp; Forward to HR
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog 2: Process Verification (HR / Branch) */}
      <Dialog open={!!actionEmp} onOpenChange={(open) => !open && setActionEmp(null)}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black">
              {actionStage === 'hr' ? 'Stage 1 — HR Verification Desk' : 'Stage 2 — Branch Verification Desk'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Reviewing staff record for <strong>{actionEmp?.name}</strong> (Staff ID: {actionEmp?.staffId || actionEmp?.employeeId || 'N/A'}).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="bg-slate-50 p-3 rounded-xl border space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Designation:</span>
                <span className="font-bold">{actionEmp?.designation}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Contract Type:</span>
                <span className="font-bold">{actionEmp?.contractType || 'Regular'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Current Status:</span>
                <span className="font-bold">{actionEmp?.verificationStatus || 'Unverified'}</span>
              </div>
              {actionEmp?.hrRemarks && (
                <div className="pt-1 border-t text-amber-800">
                  <span className="font-bold">HR Remarks:</span> {actionEmp.hrRemarks}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500">Verification Decision</Label>
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  variant={actionDecision === 'approve' ? 'default' : 'outline'}
                  onClick={() => setActionDecision('approve')}
                  className={cn('h-9 text-xs font-black', actionDecision === 'approve' && 'bg-emerald-600 text-white')}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                  {actionStage === 'hr' ? 'Approve to Branch' : 'Fully Verify'}
                </Button>

                <Button
                  type="button"
                  variant={actionDecision === 'return' ? 'default' : 'outline'}
                  onClick={() => setActionDecision('return')}
                  className={cn('h-9 text-xs font-black', actionDecision === 'return' && 'bg-amber-600 text-white')}
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1" />
                  Return for Fix
                </Button>

                <Button
                  type="button"
                  variant={actionDecision === 'reject' ? 'default' : 'outline'}
                  onClick={() => setActionDecision('reject')}
                  className={cn('h-9 text-xs font-black', actionDecision === 'reject' && 'bg-rose-600 text-white')}
                >
                  <XCircle className="h-3.5 w-3.5 mr-1" />
                  Reject
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[10px] font-black uppercase text-slate-500">Verifier Remarks *</Label>
              <Textarea
                placeholder="Enter verification observations, missing credentials, or approval remarks..."
                value={actionRemarks}
                onChange={(e) => setActionRemarks(e.target.value)}
                className="text-xs h-20 rounded-xl"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setActionEmp(null)} className="h-9 text-xs font-bold">
              Cancel
            </Button>
            <Button onClick={handleProcessVerification} className="h-9 text-xs font-black bg-primary text-white">
              Confirm Decision
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog 3: Verification History Timeline */}
      <Dialog open={!!historyEmp} onOpenChange={(open) => !open && setHistoryEmp(null)}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-black">Verification Audit Trail</DialogTitle>
            <DialogDescription className="text-xs">
              Complete history of status transitions and officer decisions for {historyEmp?.name}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 max-h-[60vh] overflow-y-auto">
            {(!historyEmp?.verificationAuditTrail || historyEmp.verificationAuditTrail.length === 0) ? (
              <div className="text-center py-8 text-xs text-slate-400">
                No formal verification transitions logged yet. Record is currently in {historyEmp?.verificationStatus || 'Unverified'} status.
              </div>
            ) : (
              <div className="space-y-2.5">
                {historyEmp.verificationAuditTrail.map((item, idx) => (
                  <div key={idx} className="p-3 bg-slate-50 rounded-xl border text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-slate-800">{item.action.replace(/_/g, ' ')}</span>
                      <span className="text-[10px] text-slate-400">{format(new Date(item.timestamp), 'dd MMM yyyy, HH:mm')}</span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      By: <span className="font-bold">{item.performedByName || item.performedBy}</span>
                    </div>
                    <div className="text-[11px]">
                      Transition: <span className="font-bold text-slate-600">{item.fromStatus || 'Initial'}</span> → <span className="font-bold text-emerald-700">{item.toStatus}</span>
                    </div>
                    {item.remarks && (
                      <div className="text-[11px] text-slate-700 italic bg-white p-1.5 rounded border mt-1">
                        &quot;{item.remarks}&quot;
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setHistoryEmp(null)} className="h-9 text-xs font-bold">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog 4: Admin Unlock Authorization Dialog */}
      <Dialog open={unlockDialogOpen} onOpenChange={setUnlockDialogOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 mb-2">
              <KeyRound className="h-6 w-6" />
            </div>
            <DialogTitle className="text-base font-black">
              Unlock Staff Verification Desk
            </DialogTitle>
            <DialogDescription className="text-xs">
              This desk is strictly locked against unauthorized changes. Enter your branch unlock passkey or central admin credentials to enable staff ID assignment, invitations, and stage reviews.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-700">Branch Authorization Passkey / Admin PIN</Label>
              <Input
                type="password"
                placeholder="Enter branch unlock key or admin master passkey..."
                value={adminPin}
                onChange={(e) => setAdminPin(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAdminUnlock();
                }}
                className="h-10 text-sm rounded-xl font-mono"
                autoFocus
              />
              <p className="text-[11px] text-muted-foreground">
                Configured in the Auditor Control Centre for this branch or central administrator.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setUnlockDialogOpen(false);
                setAdminPin('');
              }}
              className="h-9 font-bold text-xs rounded-xl"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleAdminUnlock}
              disabled={isUnlocking}
              className="h-9 font-black text-xs bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-xs"
            >
              {isUnlocking ? 'Verifying...' : 'Authorize & Unlock'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
