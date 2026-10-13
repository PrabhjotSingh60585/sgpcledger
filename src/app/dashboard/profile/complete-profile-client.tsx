'use client';

import * as React from 'react';
import Link from 'next/link';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  User,
  ShieldCheck,
  Wallet,
  FileText,
  GraduationCap,
  CalendarDays,
  CreditCard,
  Landmark,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Briefcase,
  TrendingUp,
  UserCheck,
  Award,
  Phone,
  MapPin,
  Users,
} from 'lucide-react';
import { RequestProfileUpdateDialog } from '@/components/staff-documents/request-profile-update-dialog';
import { UploadStaffDocumentDialog } from '@/components/staff-documents/upload-staff-document-dialog';
import { StaffFeedbackHub } from '@/components/staff-documents/staff-feedback-hub';
import { format, parseISO, isValid } from 'date-fns';
import type { Employee } from '@/lib/types';
import { hasPermission } from '@/lib/permission-presets';
import { useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function formatDateStr(dateStr?: string) {
  if (!dateStr) return '—';
  try {
    const d = parseISO(dateStr);
    return isValid(d) ? format(d, 'dd MMM yyyy') : dateStr;
  } catch {
    return dateStr;
  }
}

function InfoRow({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value?: React.ReactNode;
  icon?: any;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
      <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-muted-foreground shrink-0 pt-0.5">
        {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
        {label}
      </span>
      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 text-right break-words">
        {value || '—'}
      </span>
    </div>
  );
}

export function CompleteProfileClient({
  preselectedEmployeeId,
}: {
  preselectedEmployeeId?: string;
}) {
  const {
    currentUser,
    currentUserProfile,
    employees,
    staffDocuments,
    salaries,
    currentUserRole,
    userPermissionOverrides,
    getGroupName,
    getShiftName,
    isLoading,
    isEmployeesLoading,
  } = useData();

  const targetEmployeeId = React.useMemo(() => {
    const cleaned = (preselectedEmployeeId || '').trim();
    return cleaned || null;
  }, [preselectedEmployeeId]);

  // Resolve the target staff member's employee record. If an employeeId/staffId is supplied,
  // we open that roster record; otherwise we show the logged-in user's profile.
  const resolvedEmployee = React.useMemo<Employee | null>(() => {
    if (!currentUser && !currentUserProfile && !targetEmployeeId) return null;
    const list = employees || [];
    if (list.length === 0) return null;

    const uid = currentUser?.uid || currentUserProfile?.uid;
    const email = (currentUser?.email || currentUserProfile?.email || '').toLowerCase().trim();
    const name = (currentUserProfile?.displayName || currentUser?.displayName || '').toLowerCase().trim();
    const empId = currentUserProfile?.employeeId;
    const linkedEmployeeDocId = currentUserProfile?.linkedEmployeeDocId;

    if (targetEmployeeId) {
      return (
        list.find((e) => {
          const rec = e as any;
          const employeeEmails = [e.email, e.officialEmail, e.personalEmail]
            .filter(Boolean)
            .map((value) => String(value).toLowerCase().trim());
          return (
            e.id === targetEmployeeId ||
            String(rec.employeeId || '').trim() === targetEmployeeId ||
            String(rec.srNo || '').trim() === targetEmployeeId ||
            String(rec.biometricId || '').trim() === targetEmployeeId ||
            String(rec.userId || '').trim() === targetEmployeeId ||
            linkedEmployeeDocId === targetEmployeeId ||
            (linkedEmployeeDocId ? e.id === linkedEmployeeDocId : false) ||
            (empId
              ? e.id === empId || String(rec.employeeId || '').trim() === String(empId).trim()
              : false) ||
            (uid ? String(rec.userId || '').trim() === uid : false) ||
            (email ? employeeEmails.includes(email) : false)
          );
        }) || null
      );
    }

    return (
      list.find((e) => {
        const rec = e as any;
        if (linkedEmployeeDocId && e.id === linkedEmployeeDocId) return true;
        if (empId && (e.id === empId || rec.employeeId === empId)) return true;
        if (uid && rec.userId === uid) return true;
        const emails = [e.email, e.officialEmail, e.personalEmail]
          .filter(Boolean)
          .map((x) => String(x).toLowerCase().trim());
        if (email && emails.includes(email)) return true;
        if (name && e.name && e.name.toLowerCase().trim() === name) return true;
        return false;
      }) || null
    );
  }, [employees, currentUser, currentUserProfile, targetEmployeeId]);

  // Staff self-service can never open another employee via URL
  // (e.g. /dashboard/profile?employeeId=<other> is forced back to self).
  const isStaffSelfService = !currentUserRole || !['admin', 'branch', 'superadmin'].includes(currentUserRole.toLowerCase());
  const effectiveEmployee = React.useMemo(() => {
    if (!isStaffSelfService || !currentUser) return resolvedEmployee;
    if (!resolvedEmployee) return resolvedEmployee;
    const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;
    if (linkedEmployeeId && resolvedEmployee.id !== linkedEmployeeId) return null;
    if (targetEmployeeId && targetEmployeeId !== resolvedEmployee.id) return null;
    return resolvedEmployee;
  }, [isStaffSelfService, currentUser, resolvedEmployee, currentUserProfile, targetEmployeeId]);
  const listEmployee = effectiveEmployee;
  // The roster subscription above is branch-scoped, so a dossier that has already been
  // linked to this login can still be absent from `employees` (branch-id mismatch, cold
  // cache, or a rules-restricted query). Resolve the mapped record straight from its
  // document id so a successful link never falls back to the empty state.
  const firestore = useFirestore();
  const [linkedFallbackEmployee, setLinkedFallbackEmployee] = React.useState<Employee | null>(null);
  const [isLinkLookupPending, setIsLinkLookupPending] = React.useState(false);

  React.useEffect(() => {
    if (listEmployee) {
      setLinkedFallbackEmployee(null);
      setIsLinkLookupPending(false);
      return;
    }
    if (isLoading || isEmployeesLoading) return;

    const fallbackDocId = (
      targetEmployeeId ||
      currentUserProfile?.linkedEmployeeDocId ||
      currentUserProfile?.employeeId ||
      ''
    ).trim();

    if (!fallbackDocId || !firestore) {
      setIsLinkLookupPending(false);
      return;
    }

    let cancelled = false;
    setIsLinkLookupPending(true);

    void (async () => {
      try {
        const snapshot = await getDoc(doc(firestore, 'employees', fallbackDocId));
        if (!cancelled && snapshot.exists()) {
          setLinkedFallbackEmployee({ ...(snapshot.data() as Employee), id: snapshot.id });
        }
      } catch {
        // Leave the standard "no linked record" state in place when the read fails.
      } finally {
        if (!cancelled) setIsLinkLookupPending(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    listEmployee,
    isLoading,
    isEmployeesLoading,
    firestore,
    targetEmployeeId,
    currentUserProfile?.linkedEmployeeDocId,
    currentUserProfile?.employeeId,
  ]);

  const myEmployee = listEmployee || linkedFallbackEmployee;

  const completeness = React.useMemo(() => {
    if (!myEmployee) return 0;
    const fields = [
      myEmployee.name,
      myEmployee.designation,
      myEmployee.amount,
      myEmployee.dateOfBirth,
      myEmployee.fatherOrHusbandName,
      myEmployee.gender,
      myEmployee.phoneNumber || (myEmployee as any).phone || (myEmployee as any).mobileNumber,
      myEmployee.aadhaarNumber,
      myEmployee.panNumber,
      myEmployee.bankName,
      myEmployee.accountNumber,
      myEmployee.ifscCode,
      myEmployee.joiningDate || myEmployee.appointmentDate,
      myEmployee.highestQualification,
    ];
    const filled = fields.filter((f) => f !== undefined && f !== null && f !== '').length;
    return Math.round((filled / fields.length) * 100);
  }, [myEmployee]);

  const isSelfProfile = React.useMemo(() => {
    if (!myEmployee) return false;
    const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId;
    const userEmployeeId = currentUserProfile?.employeeId;
    return (
      !targetEmployeeId ||
      linkedEmployeeId === myEmployee.id ||
      userEmployeeId === myEmployee.id ||
      currentUser?.uid === (myEmployee as any).userId
    );
  }, [currentUser, currentUserProfile, myEmployee, targetEmployeeId]);

  const isSalaryLocked = React.useMemo(() => {
    const isNonAdminViewer = !currentUserRole || !['admin', 'branch', 'superadmin'].includes(currentUserRole.toLowerCase());
    return Boolean(targetEmployeeId) && isNonAdminViewer && !isSelfProfile;
  }, [currentUserRole, isSelfProfile, targetEmployeeId]);
  const canViewSalary = hasPermission(
    'canManageSalary',
    currentUserRole || currentUserProfile?.role,
    currentUserProfile?.assignedDuties
  ) && userPermissionOverrides[currentUser?.uid || currentUserProfile?.uid || '']?.salary !== false;
  const canViewStaffDossier =
    currentUserProfile?.assignedDuties?.canRequestStaffProfileUpdates !== false &&
    userPermissionOverrides[currentUser?.uid || currentUserProfile?.uid || '']?.staff_dossiers !== false;

  const mySalary = React.useMemo(() => {
    if (!myEmployee || !salaries || isSalaryLocked || !canViewSalary) return null;
    const matches = salaries.filter(
      (s) =>
        s.employeeId === myEmployee.id ||
        (myEmployee as any).userId === (s as any).createdBy ||
        (s as any).email?.toLowerCase() === (myEmployee.email || '').toLowerCase()
    );
    matches.sort((a, b) => b.year * 12 + b.month - (a.year * 12 + a.month));
    return matches[0] || null;
  }, [myEmployee, salaries, isSalaryLocked, canViewSalary]);

  const myDocs = React.useMemo(() => {
    if (!staffDocuments || !myEmployee) return [];
    const uid = currentUser?.uid;
    return staffDocuments.filter(
      (d) =>
        d.employeeId === myEmployee.id ||
        d.staffUserId === uid ||
        d.uploadedBy === uid ||
        (d.staffName &&
          myEmployee.name &&
          d.staffName.toLowerCase().trim() === myEmployee.name.toLowerCase().trim())
    );
  }, [staffDocuments, myEmployee, currentUser]);

  const verifiedDocs = myDocs.filter((d) => d.status === 'Verified').length;
  const pendingDocs = myDocs.filter((d) => d.status === 'Pending').length;

  const linkedName =
    currentUserProfile?.displayName || currentUser?.displayName || currentUser?.email || 'Staff Member';
  const pageTitle = targetEmployeeId ? (myEmployee?.name || 'Staff Complete Profile') : 'My Complete Profile';

  if ((isLoading || isEmployeesLoading || isLinkLookupPending) && !myEmployee) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 animate-in fade-in duration-500 w-full max-w-none text-slate-900 dark:text-slate-100">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <UserCheck className="h-3.5 w-3.5" />
            Personnel Self-Service
          </div>
          <h1 className="text-3xl font-black tracking-tight md:text-4xl text-foreground">{pageTitle}</h1>
          <p className="text-muted-foreground font-medium text-xs md:text-sm max-w-3xl">
            {targetEmployeeId
              ? `Official SGPC personnel dossier for ${myEmployee?.name || 'the selected staff member'} — kept in sync with the Staff Data Hub.`
              : 'Your official SGPC personnel dossier, service particulars, and salary structure — kept in sync with the Staff Data Hub.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {canViewStaffDossier && (
            <>
              <RequestProfileUpdateDialog employee={myEmployee || undefined} />
              <UploadStaffDocumentDialog preselectedEmployeeId={myEmployee?.id} />
              <Link href="/dashboard/staff-documents">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 rounded-xl font-bold text-xs border-primary/30 text-primary hover:bg-primary/10 shadow-sm gap-1.5"
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>Open Staff Data Hub</span>
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>

      {!myEmployee ? (
        <Card className="rounded-3xl border-2 border-dashed">
          <CardContent className="py-16 text-center space-y-4">
            <AlertCircle className="h-14 w-14 text-amber-500/60 mx-auto" />
            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-foreground">No Linked Staff Record Found</h3>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                We could not match your login ({linkedName}) to an employee dossier in your branch. Please contact your
                Branch Manager to link your account, or open the Staff Data Hub.
              </p>
            </div>
            <Link href="/dashboard/staff-documents">
              <Button className="rounded-2xl font-black uppercase text-xs tracking-wider gap-2">
                <ArrowRight className="h-4 w-4" /> Go to Staff Data
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Identity Banner */}
          <div className="p-6 md:p-8 rounded-[2.5rem] bg-gradient-to-br from-[#081b33] via-[#0d2a4f] to-[#08182b] text-white shadow-2xl relative overflow-hidden border border-white/10">
            <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 opacity-10 pointer-events-none">
              <User className="h-64 w-64 text-white" />
            </div>

            <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center gap-6">
              <div className="h-20 w-20 rounded-3xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0 overflow-hidden">
                {myEmployee.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={myEmployee.photoUrl} alt={myEmployee.name} className="h-full w-full object-cover" />
                ) : (
                  <User className="h-10 w-10 text-white/70" />
                )}
              </div>

              <div className="flex-1 space-y-1.5">
                <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white">
                  {myEmployee.title ? `${myEmployee.title} ` : ''}
                  {myEmployee.name}
                </h2>
                <p className="text-slate-300 text-xs sm:text-sm font-medium">
                  {myEmployee.designation || 'Institutional Employee'} •{' '}
                  {currentUserProfile?.branchName || 'SGPC Regional Unit'}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[9px] font-black uppercase">
                    Reg. Sr. No: {myEmployee.srNo || 'N/A'}
                  </Badge>
                  <Badge className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-black uppercase">
                    Employee ID: {myEmployee.employeeId || myEmployee.id.slice(0, 8)}
                  </Badge>
                  <Badge className="bg-white/10 text-white/80 border border-white/20 text-[9px] font-black uppercase">
                    {myEmployee.status || 'Active'}
                  </Badge>
                </div>
              </div>

              <div className="w-full md:w-56 shrink-0 bg-white/5 border border-white/10 rounded-3xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-white/60">
                    Profile Completeness
                  </span>
                  <span className="text-sm font-black text-emerald-300">{completeness}%</span>
                </div>
                <Progress value={completeness} className="h-2 bg-white/10" />
                <p className="text-[9px] text-white/50 font-semibold">
                  {completeness >= 90
                    ? 'Dossier complete — no action needed.'
                    : 'Complete pending fields via Request Update.'}
                </p>
              </div>
            </div>
          </div>

          {/* KPI Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
            {canViewSalary && (
            <Card className="rounded-3xl border shadow-md bg-card">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  {myEmployee.calculationSource || 'Basic Salary'} Rate
                </CardTitle>
                <div className="h-8 w-8 rounded-xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                  <Wallet className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-black tracking-tight text-foreground">
                  {isSalaryLocked ? 'Locked' : currencyFormatter.format(Number(myEmployee.amount) || 0)}
                </div>
                <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">
                  {isSalaryLocked ? 'Restricted' : (myEmployee.payScaleName || myEmployee.grade || 'Standard Pay Scale')}
                </p>
              </CardContent>
            </Card>
            )}

            {canViewSalary && (
            <Card className="rounded-3xl border shadow-md bg-card">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Latest Net Pay
                </CardTitle>
                <div className="h-8 w-8 rounded-xl bg-indigo-500/15 text-indigo-600 flex items-center justify-center">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-black tracking-tight text-foreground">
                  {isSalaryLocked
                    ? 'Locked'
                    : mySalary
                      ? currencyFormatter.format(Number(mySalary.netPayable || mySalary.netSalary || 0))
                      : '—'}
                </div>
                <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">
                  {isSalaryLocked
                    ? 'Restricted by HR'
                    : mySalary
                      ? `${format(new Date(mySalary.year, mySalary.month - 1), 'MMM yyyy')} payroll`
                      : 'No payroll record'}
                </p>
              </CardContent>
            </Card>
            )}

            <Card className="rounded-3xl border shadow-md bg-card">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Credential Dossier
                </CardTitle>
                <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                  <FileText className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-black tracking-tight text-foreground">{myDocs.length}</div>
                <p className="text-[10px] font-bold text-muted-foreground mt-1">
                  {verifiedDocs} verified • {pendingDocs} pending
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-3xl border shadow-md bg-card">
              <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                <CardTitle className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Service Tenure
                </CardTitle>
                <div className="h-8 w-8 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
                  <Briefcase className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-black tracking-tight text-foreground">
                  {(() => {
                    const startStr = myEmployee.joiningDate || myEmployee.appointmentDate;
                    if (!startStr) return 'N/A';
                    const d = parseISO(startStr);
                    if (!isValid(d)) return 'N/A';
                    const years = Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000));
                    return `${Math.max(0, years)} Yrs`;
                  })()}
                </div>
                <p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">
                  Joined {formatDateStr(myEmployee.joiningDate || myEmployee.appointmentDate)}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Detailed Dossier Tabs */}
          {isSalaryLocked && (
            <div className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 shadow-sm">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Salary details are restricted for this roster record. Only authorised HR / branch personnel can view payroll figures.
            </div>
          )}

          <Card className="rounded-3xl border shadow-md overflow-hidden">
            <CardHeader className="border-b bg-muted/30">
              <CardTitle className="text-lg font-black uppercase tracking-tight">
                Personnel Dossier Particulars
              </CardTitle>
              <CardDescription className="text-xs">
                Synced with the Employee Master maintained by your Branch / HR.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 md:p-8">
              <Tabs defaultValue="personal" className="space-y-6">
                <TabsList className="h-auto flex-wrap gap-2 bg-transparent p-0">
                  <TabsTrigger
                    value="personal"
                    className="rounded-xl data-[state=active]:bg-white data-[state=active]:shadow-sm font-bold text-xs gap-1.5 h-10 px-4"
                  >
                    <User className="h-3.5 w-3.5" /> Personal &amp; Identity
                  </TabsTrigger>
                  <TabsTrigger
                    value="service"
                    className="rounded-xl data-[state=active]:bg-white data-[state=active]:shadow-sm font-bold text-xs gap-1.5 h-10 px-4"
                  >
                    <Briefcase className="h-3.5 w-3.5" /> Service &amp; Appointment
                  </TabsTrigger>
                  {canViewSalary && (
                    <TabsTrigger
                      value="salary"
                      className="rounded-xl data-[state=active]:bg-white data-[state=active]:shadow-sm font-bold text-xs gap-1.5 h-10 px-4"
                    >
                      <Wallet className="h-3.5 w-3.5" /> Salary &amp; Pay Rate
                    </TabsTrigger>
                  )}
                  {canViewStaffDossier && (
                    <TabsTrigger
                      value="documents"
                      className="rounded-xl data-[state=active]:bg-white data-[state=active]:shadow-sm font-bold text-xs gap-1.5 h-10 px-4"
                    >
                      <FileText className="h-3.5 w-3.5" /> Credentials ({myDocs.length})
                    </TabsTrigger>
                  )}
                </TabsList>

                <TabsContent value="personal" className="m-0">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                    <div>
                      <InfoRow label="Full Name" icon={User} value={`${myEmployee.title ? myEmployee.title + ' ' : ''}${myEmployee.name}`} />
                      <InfoRow label="Father's / Husband's Name" value={myEmployee.fatherOrHusbandName} />
                      <InfoRow label="Mother's Name" value={myEmployee.motherName} />
                      <InfoRow label="Date of Birth" icon={CalendarDays} value={formatDateStr(myEmployee.dateOfBirth)} />
                      <InfoRow label="Gender / Blood Group" value={`${myEmployee.gender || '—'} / ${myEmployee.bloodGroup || '—'}`} />
                      <InfoRow label="Marital / Amritdhari" value={`${myEmployee.maritalStatus || '—'} / ${myEmployee.amritdhariStatus || '—'}`} />
                    </div>
                    <div>
                      <InfoRow label="Aadhaar (UID)" icon={CreditCard} value={myEmployee.aadhaarNumber} />
                      <InfoRow label="Income Tax PAN" value={myEmployee.panNumber} />
                      <InfoRow label="Mobile" icon={Phone} value={myEmployee.phoneNumber || (myEmployee as any).mobileNumber || (myEmployee as any).phone} />
                      <InfoRow label="Personal Email" value={myEmployee.personalEmail || myEmployee.email} />
                      <InfoRow label="Current Address" icon={MapPin} value={myEmployee.currentAddress} />
                      <InfoRow label="Permanent Address" value={myEmployee.permanentAddress} />
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="service" className="m-0">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                    <div>
                      <InfoRow label="Designation" icon={Briefcase} value={myEmployee.designation} />
                      <InfoRow label="Contract Type" value={myEmployee.contractType} />
                      <InfoRow label="Appointment Type" value={myEmployee.appointmentType} />
                      <InfoRow label="Faculty Type" value={myEmployee.facultyType} />
                      <InfoRow label="Group" icon={Users} value={myEmployee.groupId ? getGroupName(myEmployee.groupId) : undefined} />
                      <InfoRow label="Shift" value={myEmployee.shiftId ? getShiftName(myEmployee.shiftId) : undefined} />
                    </div>
                    <div>
                      <InfoRow label="Joining Date" icon={CalendarDays} value={formatDateStr(myEmployee.joiningDate || myEmployee.appointmentDate)} />
                      <InfoRow label="Confirmation Date" value={formatDateStr(myEmployee.confirmationDate)} />
                      <InfoRow label="Retirement Date" value={formatDateStr(myEmployee.retirementDate)} />
                      <InfoRow label="Appointment Order No." icon={FileText} value={myEmployee.appointmentOrderNo} />
                      <InfoRow label="Order Date" value={formatDateStr(myEmployee.appointmentOrderDate)} />
                      <InfoRow label="Highest Qualification" icon={GraduationCap} value={myEmployee.highestQualification} />
                    </div>
                  </div>
                </TabsContent>

                {canViewSalary && <TabsContent value="salary" className="m-0 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
                      <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Salary Rate
                      </p>
                      <p className="text-xl font-black text-emerald-800 dark:text-emerald-300 mt-0.5">
                        {isSalaryLocked ? 'Locked' : currencyFormatter.format(Number(myEmployee.amount) || 0)}
                        {!isSalaryLocked && (
                          <span className="text-[10px] font-bold text-emerald-600/80 ml-1">
                            / {myEmployee.calculationSource === 'Daily Wage' ? 'day' : myEmployee.calculationSource === 'Monthly Rent' ? 'month (rent)' : 'month'}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-muted/40 border">
                      <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">Pay Basis</p>
                      <p className="text-sm font-black text-slate-900 dark:text-slate-100 mt-0.5">
                        {isSalaryLocked ? 'Restricted' : (myEmployee.calculationSource || 'Basic Salary')}
                      </p>
                    </div>
                    <div className="p-4 rounded-2xl bg-muted/40 border">
                      <p className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
                        Pay Scale / Grade
                      </p>
                      <p className="text-sm font-black text-slate-900 dark:text-slate-100 mt-0.5">
                        {isSalaryLocked ? 'Restricted' : (myEmployee.payScaleName || myEmployee.grade || 'Standard')}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
                    <div>
                      <InfoRow label="Latest Net Pay" icon={TrendingUp} value={isSalaryLocked ? 'Locked' : (mySalary ? currencyFormatter.format(Number(mySalary.netPayable || mySalary.netSalary || 0)) : undefined)} />
                      <InfoRow label="Latest Payroll Month" icon={CalendarDays} value={isSalaryLocked ? 'Restricted' : (mySalary ? format(new Date(mySalary.year, mySalary.month - 1), 'MMMM yyyy') : undefined)} />
                      <InfoRow label="Working Days / Month" value={isSalaryLocked ? 'Restricted' : myEmployee.workingDays} />
                      <InfoRow label="EPF UAN" value={isSalaryLocked ? 'Restricted' : myEmployee.epfUan} />
                      <InfoRow label="ESI Number" value={isSalaryLocked ? 'Restricted' : myEmployee.esiNumber} />
                    </div>
                    <div>
                      <InfoRow label="Bank Name" icon={Landmark} value={isSalaryLocked ? 'Restricted' : myEmployee.bankName} />
                      <InfoRow label="Bank Branch" value={isSalaryLocked ? 'Restricted' : myEmployee.bankBranch} />
                      <InfoRow label="Account Number" icon={CreditCard} value={isSalaryLocked ? 'Restricted' : myEmployee.accountNumber} />
                      <InfoRow label="IFSC Code" value={isSalaryLocked ? 'Restricted' : myEmployee.ifscCode} />
                      <InfoRow label="Registered Sr. No" value={myEmployee.srNo} />
                    </div>
                  </div>
                </TabsContent>}

                {canViewStaffDossier && <TabsContent value="documents" className="m-0">
                  {myDocs.length === 0 ? (
                    <div className="text-center py-14 border-2 border-dashed rounded-3xl space-y-3">
                      <GraduationCap className="h-12 w-12 text-muted-foreground/40 mx-auto" />
                      <div className="space-y-1">
                        <h4 className="text-sm font-black text-foreground">No Credentials Uploaded Yet</h4>
                        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                          Upload your 10th/12th DMC, degree certificates and duty joining report for institutional
                          records.
                        </p>
                      </div>
                      <UploadStaffDocumentDialog
                        preselectedEmployeeId={myEmployee.id}
                        trigger={
                          <Button className="rounded-2xl font-black uppercase text-xs tracking-wider gap-2">
                            <Award className="h-4 w-4" /> Upload Document
                          </Button>
                        }
                      />
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {myDocs.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-4 rounded-2xl border bg-card flex items-center justify-between gap-4"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">
                              {doc.documentTitle}
                            </p>
                            <p className="text-[10px] text-muted-foreground font-semibold">
                              {doc.documentType}
                              {doc.documentNumber ? ` • ${doc.documentNumber}` : ''}
                            </p>
                          </div>
                          {doc.status === 'Verified' ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[9px] font-black uppercase shrink-0">
                              <CheckCircle2 className="h-3 w-3 mr-1" /> Verified
                            </Badge>
                          ) : doc.status === 'Rejected' ? (
                            <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30 text-[9px] font-black uppercase shrink-0">
                              Rejected
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 text-[9px] font-black uppercase shrink-0">
                              Pending
                            </Badge>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>}
              </Tabs>
            </CardContent>
          </Card>

          {/* Staff Feedback, Grievances, Complaint Inbox & Notices */}
          <StaffFeedbackHub currentEmployee={myEmployee} />

          {/* Footer Note */}
          <div className="flex items-start gap-3 p-5 rounded-3xl bg-primary/5 border border-primary/20">
            <ShieldCheck className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            <p className="text-[11px] font-semibold text-muted-foreground">
              This profile reflects your official employee master record. To change any locked field, use{' '}
              <span className="font-black text-foreground">Request Update</span> — the change is verified by HR and
              sanctioned by your Branch before it applies.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
