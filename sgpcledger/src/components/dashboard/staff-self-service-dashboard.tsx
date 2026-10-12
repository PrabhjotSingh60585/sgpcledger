'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  UserCheck,
  Wallet,
  HandCoins,
  CalendarDays,
  GraduationCap,
  ShieldCheck,
  Clock,
  ArrowRight,
  PlusCircle,
  FileText,
  Building2,
  Download,
  AlertCircle,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { hasPermission } from '@/lib/permission-presets';
import { RequestProfileUpdateDialog } from '@/components/staff-documents/request-profile-update-dialog';

export function StaffSelfServiceDashboard() {
  const {
    currentUser,
    currentUserProfile,
    currentUserRole,
    userPermissionOverrides,
    employees,
    salaries,
    advances,
    leaveRequests,
    staffDocuments,
    holidays,
    classFees,
    students,
  } = useData();

  const userUid = currentUser?.uid || currentUserProfile?.uid;
  const userEmail = (currentUser?.email || currentUserProfile?.email || '').toLowerCase().trim();
  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';
  const assignedDuties = currentUserProfile?.assignedDuties;
  const slideOverrides = userPermissionOverrides[userUid || ''] || {};
  const isSlideVisible = (featureId: string) => slideOverrides[featureId] !== false;
  const canViewSalary = isSlideVisible('salary') && hasPermission('canManageSalary', effectiveRole, assignedDuties);
  const canViewAdvances = isSlideVisible('advance') && hasPermission('canManageAdvances', effectiveRole, assignedDuties);
  const canViewLeaves = isSlideVisible('leave') && hasPermission('canApproveLeaves', effectiveRole, assignedDuties);
  const canViewStaffDossier =
    isSlideVisible('staff_dossiers') && assignedDuties?.canRequestStaffProfileUpdates !== false;

  // The resolved employee doc (for display and the edit dialog)
  const matchedEmployee = React.useMemo(() => {
    if (!employees || employees.length === 0) return null;
    const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;
    return employees.find((employee) => {
      const rec = employee as any;
      if (linkedEmployeeId && employee.id === linkedEmployeeId) return true;
      if (userUid && String(rec.userId || '').trim() === userUid) return true;
      if (currentUserProfile?.employeeId && (employee.id === currentUserProfile.employeeId || String(rec.employeeId || '').trim() === String(currentUserProfile.employeeId).trim())) return true;
      const emails = [employee.email, employee.officialEmail, employee.personalEmail]
        .filter(Boolean)
        .map((value) => String(value).toLowerCase().trim());
      if (userEmail && emails.includes(userEmail)) return true;
      return false;
    }) || null;
  }, [employees, currentUser, currentUserProfile, userEmail, userUid]);

  const profileTargetEmployeeId = matchedEmployee?.id || currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId || currentUser?.uid || null;

  // Filter salaries for this employee only.
  // The roster already holds every detail, so self-service never leaks another
  // employee's pay (e.g. Kamaljot Kaur only sees Kamaljot Kaur).
  const mySalaries = React.useMemo(() => {
    if (!salaries) return [];
    const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;
    return salaries
      .filter((s) =>
        (linkedEmployeeId && s.employeeId === linkedEmployeeId) ||
        (linkedEmployeeId && (s as any).employeeId === linkedEmployeeId) ||
        s.employeeId === currentUserProfile?.employeeId ||
        s.employeeId === currentUserProfile?.linkedEmployeeDocId ||
        s.employeeId === userUid ||
        s.createdBy === userUid ||
        (s as any).email?.toLowerCase() === userEmail
      )
      .slice(0, 5);
  }, [salaries, currentUserProfile, userUid, userEmail]);

  // Filter advances for this employee
  const myAdvances = React.useMemo(() => {
    if (!advances) return [];
    return advances
      .filter((a) => a.userId === userUid || (a as any).employeeId === currentUserProfile?.employeeId || (a as any).employeeId === currentUserProfile?.linkedEmployeeDocId)
      .slice(0, 5);
  }, [advances, userUid, currentUserProfile]);

  // Filter leave requests for this employee only
  const myLeaves = React.useMemo(() => {
    if (!leaveRequests) return [];
    const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;
    return leaveRequests
      .filter((l) =>
        l.requestedBy === userUid ||
        (linkedEmployeeId && (l as any).employeeId === linkedEmployeeId) ||
        (l as any).employeeId === currentUserProfile?.employeeId
      )
      .slice(0, 5);
  }, [leaveRequests, userUid, currentUserProfile]);

  // Filter staff dossier documents for this employee only
  const myDocuments = React.useMemo(() => {
    if (!staffDocuments) return [];
    const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;
    return staffDocuments
      .filter((d) =>
        d.staffUserId === userUid ||
        d.uploadedBy === userUid ||
        (linkedEmployeeId && (d.employeeId === linkedEmployeeId || (d as any).staffUserId === linkedEmployeeId))
      )
      .slice(0, 5);
  }, [staffDocuments, userUid, currentUserProfile]);

  const assignedDutiesList = React.useMemo(() => {
    const duties = currentUserProfile?.assignedDuties || {};
    return Object.entries(duties).filter(([_, enabled]) => enabled === true);
  }, [currentUserProfile]);

  const assignedClasses = React.useMemo(() => {
    if (!classFees || !userUid) return [];
    return classFees.filter(cf => cf.inChargeStaffIds?.includes(userUid));
  }, [classFees, userUid]);

  const getFeesStatsForClass = (classId: string) => {
    if (!students) return { totalStudents: 0, feesCollected: 0 };
    const classStudents = students.filter(s => s.classId === classId);
    let collected = 0;
    classStudents.forEach(stu => {
      collected += ((stu as any).receipts || []).reduce((sum: number, r: any) => sum + (Number(r.amount) || 0), 0);
    });
    return {
      totalStudents: classStudents.length,
      feesCollected: collected
    };
  };

  const latestSalary = mySalaries[0];
  const totalOutstandingAdvance = React.useMemo(() => {
    return myAdvances
      .filter((a) => a.status === 'Approved' || a.status === 'IN_SUMMARY')
      .reduce((sum, a) => sum + (Number(a.amount) || 0), 0);
  }, [myAdvances]);

  return (
    <div className="space-y-6 md:space-y-10 animate-in fade-in duration-500 text-slate-900 dark:text-slate-100">
      {/* 1. EMPLOYEE WELCOME BANNER */}
      <div className="p-6 md:p-8 rounded-[2.5rem] bg-gradient-to-br from-[#081b33] via-[#0d2a4f] to-[#08182b] text-white shadow-2xl relative overflow-hidden border border-white/10">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 opacity-10 pointer-events-none">
          <UserCheck className="h-64 w-64 text-white" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-[10px] font-black uppercase tracking-wider text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Staff Personnel Self-Service Terminal</span>
            </div>
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight text-white">
              Welcome, {currentUserProfile?.displayName || currentUserProfile?.name || 'Staff Member'}
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm font-medium max-w-xl leading-relaxed">
              {currentUserProfile?.designation || 'Institutional Employee'} • {currentUserProfile?.branchName || 'SGPC Regional Unit'} • Staff ID: <span className="font-mono font-bold text-amber-400">{matchedEmployee?.id || currentUserProfile?.employeeId || currentUserProfile?.linkedEmployeeDocId || '—'}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canViewStaffDossier && (
              <RequestProfileUpdateDialog
                employee={matchedEmployee || undefined}
                trigger={
                  <Button className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg active:scale-95 transition-all">
                    <UserCheck className="h-4 w-4 mr-2" />
                    Complete Profile
                  </Button>
                }
              />
            )}
            {canViewLeaves && (
              <Link href="/dashboard/leaves">
                <Button className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg active:scale-95 transition-all">
                  <CalendarDays className="h-4 w-4 mr-2" />
                  Apply for Leave
                </Button>
              </Link>
            )}
            {canViewAdvances && (
              <Link href="/dashboard/advances">
                <Button variant="outline" className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider border-white/20 bg-white/10 hover:bg-white/20 text-white shadow-lg active:scale-95 transition-all">
                  <HandCoins className="h-4 w-4 mr-2 text-amber-300" />
                  Request Advance
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* 2. STATS AT A GLANCE */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {/* Latest Salary */}
        {canViewSalary && (
        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Latest Salary Slip</p>
              <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                ₹{latestSalary ? (Number(latestSalary.netPayable || latestSalary.netSalary || 0)).toLocaleString('en-IN') : '0'}
              </h3>
              <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                {latestSalary ? `${latestSalary.status?.toUpperCase()} • Month ${latestSalary.month}/${latestSalary.year}` : 'No active slip'}
              </p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <Wallet className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
        )}

        {/* Active Advance Balance */}
        {canViewAdvances && (
        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Outstanding Advance</p>
              <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                ₹{(Number(totalOutstandingAdvance || 0)).toLocaleString('en-IN')}
              </h3>
              <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-1">
                {myAdvances.length} Total Advance Request(s)
              </p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              <HandCoins className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
        )}

        {/* Leave Requests */}
        {canViewLeaves && (
        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">My Leave Registry</p>
              <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                {myLeaves.filter((l) => l.status === 'Approved').length} Approved
              </h3>
              <p className="text-[10px] font-bold text-sky-600 dark:text-sky-400 mt-1">
                {myLeaves.filter((l) => l.status === 'Pending').length} Pending Approval
              </p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
              <CalendarDays className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
        )}

        {/* Dossier & Documents */}
        {canViewStaffDossier && (
        <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Personnel Dossier</p>
              <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                {myDocuments.filter((d) => d.status === 'Verified').length} Verified
              </h3>
              <p className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 mt-1">
                {myDocuments.length} Uploaded Documents
              </p>
            </div>
            <div className="h-12 w-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <GraduationCap className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
        )}
      </div>

      {/* 3. CORE SELF-SERVICE MODULES */}
      {(canViewSalary || canViewAdvances) && (
      <div className={`grid grid-cols-1 ${canViewSalary && canViewAdvances ? 'lg:grid-cols-2' : ''} gap-6 md:gap-8`}>
        {/* Salary History Card */}
        {canViewSalary && (
        <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
          <CardHeader className="p-6 md:p-8 pb-4 flex flex-row items-center justify-between border-b border-slate-100 dark:border-slate-800">
            <div>
              <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                <Wallet className="h-5 w-5 text-emerald-500" />
                <span>My Salary Dispatches</span>
              </CardTitle>
              <CardDescription className="text-xs">Recent monthly payroll dispatches and verified salary slips.</CardDescription>
            </div>
            <Link href="/dashboard/salary">
              <Button variant="ghost" size="sm" className="h-9 px-3 text-xs font-bold gap-1 text-primary">
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-6 md:p-8 space-y-3">
            {mySalaries.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                <FileText className="h-8 w-8 mx-auto mb-2 opacity-40" />
                <p className="text-xs font-bold">No salary slips generated yet for this period.</p>
              </div>
            ) : (
              mySalaries.map((s, idx) => (
                <div key={idx} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-xs font-black uppercase text-slate-900 dark:text-white">
                      Month {s.month}/{s.year} • {s.branchId || 'Branch'}
                    </p>
                    <p className="text-[10px] text-muted-foreground font-medium">
                      Gross: ₹{(Number(s.grossSalary || 0)).toLocaleString('en-IN')} • Deductions: ₹{(Number(s.totalDeductions || 0)).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="text-right flex items-center gap-3">
                    <div>
                      <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                        ₹{(Number(s.netPayable || s.netSalary || 0)).toLocaleString('en-IN')}
                      </p>
                      <Badge className="text-[9px] uppercase px-2 py-0 border-none font-black bg-emerald-500/15 text-emerald-600">
                        {s.status}
                      </Badge>
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
        )}

        {/* Advance Requests Card */}
        {canViewAdvances && (
        <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
          <CardHeader className="p-6 md:p-8 pb-4 flex flex-row items-center justify-between border-b border-slate-100 dark:border-slate-800">
            <div>
              <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                <HandCoins className="h-5 w-5 text-amber-500" />
                <span>My Advance Ledger</span>
              </CardTitle>
              <CardDescription className="text-xs">Institutional salary advances and running recoveries.</CardDescription>
            </div>
            <Link href="/dashboard/advances">
              <Button variant="ghost" size="sm" className="h-9 px-3 text-xs font-bold gap-1 text-primary">
                <span>Request</span>
                <PlusCircle className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-6 md:p-8 space-y-3">
            {myAdvances.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                <HandCoins className="h-8 w-8 mx-auto mb-2 opacity-40" />
                <p className="text-xs font-bold">No active advance requests found.</p>
              </div>
            ) : (
              myAdvances.map((a, idx) => (
                <div key={idx} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <p className="text-xs font-black uppercase text-slate-900 dark:text-white">
                      {(a as any).reason || a.purpose || a.description || 'Staff Advance Request'}
                    </p>
                    <p className="text-[10px] text-muted-foreground font-medium">
                      Date: {a.date} • Repayment: {(a as any).repaymentMonths || 'Standard'} mo
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-slate-900 dark:text-white">
                      ₹{(Number(a.amount || 0)).toLocaleString('en-IN')}
                    </p>
                    <Badge
                      className={`text-[9px] uppercase px-2 py-0 border-none font-black ${
                        a.status === 'Approved'
                          ? 'bg-emerald-500 text-white'
                          : 'bg-amber-500 text-slate-950'
                      }`}
                    >
                      {a.status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
        )}
      </div>
      )}

      {/* 4. OPERATIONAL CLEARANCE & DUTIES */}
      <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
        <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800">
          <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-500" />
            <span>Assigned Operational Duties & Permissions Clearance</span>
          </CardTitle>
          <CardDescription className="text-xs">
            Institutional functions authorized by the Head Office Administrator for your account.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 md:p-8">
          {assignedDutiesList.length === 0 ? (
            <p className="text-xs text-muted-foreground font-medium">
              Standard Self-Service Clearance. Contact your Branch Manager or Administrator for extended duty delegations.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {assignedDutiesList.map(([dutyKey], idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span className="truncate">{dutyKey.replace(/^can/, '')}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 5. CLASS IN-CHARGE (IF ANY) */}
      {isSlideVisible('fee') && assignedClasses.length > 0 && (
        <Card className="rounded-[2.5rem] border-orange-200 dark:border-orange-900/50 shadow-xl bg-orange-50/30 dark:bg-orange-950/20 overflow-hidden">
          <CardHeader className="p-6 md:p-8 pb-4 border-b border-orange-100 dark:border-orange-900/50">
            <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
              <Building2 className="h-5 w-5 text-orange-500" />
              <span className="text-orange-900 dark:text-orange-100">Class In-Charge: Fee Reports</span>
            </CardTitle>
            <CardDescription className="text-xs text-orange-700/70 dark:text-orange-300/70">
              Overview of student strength and fee collections for the classes you manage.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 md:p-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {assignedClasses.map((cls) => {
                const stats = getFeesStatsForClass(cls.id);
                return (
                  <div key={cls.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-orange-100 dark:border-orange-900 shadow-sm relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none group-hover:opacity-10 transition-opacity group-hover:scale-110">
                      <Wallet className="h-16 w-16 text-orange-600" />
                    </div>
                    <div className="relative z-10">
                      <h4 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight">
                        {cls.className || cls.name} <span className="text-orange-500">Sec {cls.section}</span>
                      </h4>
                      <div className="mt-4 space-y-3">
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-slate-500 font-medium">Class Strength</span>
                          <span className="font-black text-slate-700 dark:text-slate-300">{stats.totalStudents} Students</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-slate-500 font-medium">Total Fees Collected</span>
                          <span className="font-black text-emerald-600 dark:text-emerald-400">₹{stats.feesCollected.toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
