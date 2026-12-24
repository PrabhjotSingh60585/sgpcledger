'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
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
  Upload,
  Receipt,
  FileSpreadsheet,
  Send,
  Eye,
  FileCheck,
  ExternalLink,
  MessageSquare,
  HelpCircle,
  Calendar,
  BookOpen,
  CreditCard,
  Bus,
  Award,
} from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { hasPermission, isFeatureAuthorized } from '@/lib/permission-presets';
import { RequestProfileUpdateDialog } from '@/components/staff-documents/request-profile-update-dialog';
import { AddStaffDossierDialog } from '@/components/staff-documents/add-staff-dossier-dialog';
import { VendorAdvanceRequestDialog } from '@/components/advances/vendor-advance-request-dialog';
import { ClearAdvanceBillDialog } from '@/components/advances/clear-advance-bill-dialog';
import { useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import type { AdvanceProof, Salary, LeaveRequest, Advance, Employee } from '@/lib/types';
import { exportSingleSalaryToPdf } from '@/lib/salary-export-helpers';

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
    parties,
  } = useData();

  const [activeTab, setActiveTab] = React.useState('overview');
  const [selectedProofPreview, setSelectedProofPreview] = React.useState<AdvanceProof | null>(null);

  const userUid = currentUser?.uid || currentUserProfile?.uid;
  const userEmail = (currentUser?.email || currentUserProfile?.email || '').toLowerCase().trim();
  const effectiveRole = currentUserRole || currentUserProfile?.role || 'user';

  const firestore = useFirestore();
  const [firestoreFallbackEmployee, setFirestoreFallbackEmployee] = React.useState<Employee | null>(null);

  // The resolved employee doc (for display and the edit dialog)
  const matchedEmployeeInList = React.useMemo(() => {
    if (!employees || employees.length === 0) return null;
    const linkedEmployeeId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;
    const nameMatch = (currentUserProfile?.displayName || currentUserProfile?.name || currentUser?.displayName || '').toLowerCase().trim();
    const signupCodeMatch = (currentUserProfile?.signupCode || '').trim().toUpperCase();

    return (
      employees.find((employee: any) => {
        const rec = employee as any;
        if (linkedEmployeeId && employee.id === linkedEmployeeId) return true;
        if (userUid && String(rec.userId || '').trim() === userUid) return true;
        if (signupCodeMatch && String(rec.signupCode || '').trim().toUpperCase() === signupCodeMatch) return true;
        if (
          currentUserProfile?.employeeId &&
          (employee.id === currentUserProfile.employeeId ||
            String(rec.employeeId || '').trim() === String(currentUserProfile.employeeId).trim())
        )
          return true;
        const emails = [employee.email, employee.officialEmail, employee.personalEmail, rec.userEmail]
          .filter(Boolean)
          .map((value: any) => String(value).toLowerCase().trim());
        if (userEmail && emails.includes(userEmail)) return true;
        if (nameMatch && employee.name && employee.name.toLowerCase().trim() === nameMatch) return true;
        return false;
      }) || null
    );
  }, [employees, currentUserProfile, currentUser, userUid, userEmail]);

  // Inherit permissions and duties from either userProfile or the linked Staff Dossier record
  const assignedDuties = React.useMemo(() => {
    return (
      currentUserProfile?.assignedDuties ||
      matchedEmployeeInList?.assignedDuties ||
      firestoreFallbackEmployee?.assignedDuties ||
      {}
    );
  }, [currentUserProfile?.assignedDuties, matchedEmployeeInList?.assignedDuties, firestoreFallbackEmployee?.assignedDuties]);

  const slideOverrides = React.useMemo(() => {
    const directUidOverrides = userUid ? userPermissionOverrides[userUid] : undefined;
    const linkedDocOverrides = currentUserProfile?.linkedEmployeeDocId ? userPermissionOverrides[currentUserProfile.linkedEmployeeDocId] : undefined;
    const empIdOverrides = currentUserProfile?.employeeId ? userPermissionOverrides[currentUserProfile.employeeId] : undefined;
    const matchedIdOverrides = matchedEmployeeInList?.id ? userPermissionOverrides[matchedEmployeeInList.id] : undefined;
    return directUidOverrides || linkedDocOverrides || empIdOverrides || matchedIdOverrides || {};
  }, [userPermissionOverrides, userUid, currentUserProfile?.linkedEmployeeDocId, currentUserProfile?.employeeId, matchedEmployeeInList?.id]);

  const isSlideVisible = (featureId: string) => {
    if (slideOverrides[featureId] === false) return false;
    if (slideOverrides[featureId] === true) return true;
    return isFeatureAuthorized(featureId, currentUserProfile?.designation || matchedEmployeeInList?.designation || effectiveRole, assignedDuties);
  };

  // A successful signup-code redemption links the login to one staff dossier.
  // Give that linked staff member read-only access to their own salary history,
  // leave balances/history, and leave-request workflow by default. Explicitly
  // revoked slide overrides still take precedence; this does not grant payroll
  // processing, editing, or approval permissions.
  const isLinkedStaffAccount = Boolean(
    currentUserProfile?.linkedEmployeeDocId ||
    currentUserProfile?.employeeId ||
    matchedEmployeeInList ||
    firestoreFallbackEmployee
  );

  // Salary slips must be available to ALL staff, personnel, and institutional accounts unless explicitly revoked by slideOverrides
  const canViewSalary = slideOverrides.salary !== false;
  // Linked staff can see and submit their own advance requests without receiving
  // the branch's advance-management, disbursement, or settlement privileges.
  const canViewAdvances =
    slideOverrides.advance !== false &&
    assignedDuties?.canManageAdvances !== false &&
    (isLinkedStaffAccount || isSlideVisible('advance'));
  const canViewLeaves = slideOverrides.leave !== false && (isLinkedStaffAccount || isSlideVisible('leave'));
  // Profile completion is a staff self-service capability, not HR administration.
  const canViewStaffDossier =
    slideOverrides.staff_dossiers !== false &&
    assignedDuties?.canRequestStaffProfileUpdates !== false &&
    (isLinkedStaffAccount || isSlideVisible('staff_dossiers'));
  const canViewTimetable = isSlideVisible('timetable');
  const canViewDiary = isSlideVisible('digital_diary');
  const canViewIdCards = isSlideVisible('id_cards');
  const canViewBusPass = isSlideVisible('bus_pass');
  const canViewCertificates = isSlideVisible('certificates');

  // Fallback direct doc read if branch filter or cold cache prevents finding employee in the list
  React.useEffect(() => {
    if (matchedEmployeeInList) {
      setFirestoreFallbackEmployee(null);
      return;
    }
    const fallbackId = (currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId || '').trim();
    const signupCode = (currentUserProfile?.signupCode || '').trim().toUpperCase();
    if (!firestore) return;

    let cancelled = false;
    void (async () => {
      try {
        // 1. Try by doc ID
        if (fallbackId) {
          const snap = await getDoc(doc(firestore, 'employees', fallbackId));
          if (!cancelled && snap.exists()) {
            setFirestoreFallbackEmployee({ ...(snap.data() as Employee), id: snap.id });
            return;
          }
        }
        // 2. Try querying employees where userId == userUid
        if (userUid) {
          const { query, collection, where, getDocs } = await import('firebase/firestore');
          const uidQuery = query(collection(firestore, 'employees'), where('userId', '==', userUid));
          const uidSnap = await getDocs(uidQuery);
          if (!cancelled && !uidSnap.empty) {
            const firstDoc = uidSnap.docs[0];
            setFirestoreFallbackEmployee({ ...(firstDoc.data() as Employee), id: firstDoc.id });
            return;
          }
        }
        // 3. Try querying employees by signupCode
        if (signupCode) {
          const { query, collection, where, getDocs } = await import('firebase/firestore');
          const codeQuery = query(collection(firestore, 'employees'), where('signupCode', '==', signupCode));
          const codeSnap = await getDocs(codeQuery);
          if (!cancelled && !codeSnap.empty) {
            const firstDoc = codeSnap.docs[0];
            setFirestoreFallbackEmployee({ ...(firstDoc.data() as Employee), id: firstDoc.id });
            return;
          }
        }
        // 4. Try querying employees by userEmail / personalEmail
        if (userEmail) {
          const { query, collection, where, getDocs } = await import('firebase/firestore');
          const emailQuery = query(collection(firestore, 'employees'), where('userEmail', '==', userEmail));
          const emailSnap = await getDocs(emailQuery);
          if (!cancelled && !emailSnap.empty) {
            const firstDoc = emailSnap.docs[0];
            setFirestoreFallbackEmployee({ ...(firstDoc.data() as Employee), id: firstDoc.id });
            return;
          }
        }
      } catch (err) {
        console.error('Error loading fallback employee:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [matchedEmployeeInList, currentUserProfile?.linkedEmployeeDocId, currentUserProfile?.employeeId, currentUserProfile?.signupCode, userUid, userEmail, firestore]);

  // If still not matched, synthesize a fallback employee object from currentUserProfile so form fields are pre-filled!
  const matchedEmployee = React.useMemo<Employee | null>(() => {
    if (matchedEmployeeInList) return matchedEmployeeInList;
    if (firestoreFallbackEmployee) return firestoreFallbackEmployee;

    if (currentUserProfile || currentUser) {
      const displayName = currentUserProfile?.displayName || currentUserProfile?.name || currentUser?.displayName || '';
      const email = currentUserProfile?.email || currentUser?.email || '';
      return {
        id: currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId || currentUser?.uid || 'staff-profile',
        name: displayName || 'Staff Member',
        email: email,
        designation: currentUserProfile?.designation || 'Institutional Employee',
        phoneNumber: currentUserProfile?.phoneNumber || '',
        status: 'Active',
        dossierStatus: 'Draft',
        calculationSource: 'Basic Salary',
        amount: 0,
      } as Employee;
    }
    return null;
  }, [matchedEmployeeInList, firestoreFallbackEmployee, currentUserProfile, currentUser]);

  const targetEmpId = matchedEmployee?.id || currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId || null;

  // Filter salaries for this employee only.
  const mySalaries = React.useMemo(() => {
    if (!salaries) return [];
    const employeeTokens = new Set([
      targetEmpId,
      currentUserProfile?.employeeId,
      currentUserProfile?.linkedEmployeeDocId,
      (currentUserProfile as any)?.staffId,
      matchedEmployee?.id,
      matchedEmployee?.employeeId,
      matchedEmployee?.staffId,
      matchedEmployee?.biometricId,
      (matchedEmployee as any)?.srNo,
      currentUserProfile?.signupCode,
      matchedEmployeeInList?.id,
      matchedEmployeeInList?.staffId,
      matchedEmployeeInList?.employeeId,
      firestoreFallbackEmployee?.id,
      firestoreFallbackEmployee?.staffId,
      firestoreFallbackEmployee?.employeeId,
    ].map((value) => String(value || '').trim().toLowerCase()).filter(Boolean));

    const matchedNames = new Set([
      matchedEmployee?.name,
      currentUserProfile?.displayName,
      currentUserProfile?.name,
      currentUser?.displayName,
    ].map((v) => String(v || '').trim().toLowerCase()).filter(Boolean));

    return salaries
      .filter((salary) => {
        const salaryEmployeeId = String(salary.employeeId || '').trim().toLowerCase();
        if (salaryEmployeeId && employeeTokens.has(salaryEmployeeId)) return true;
        if (userUid && salary.employeeId === userUid) return true;
        if (userEmail && String((salary as any).email || '').toLowerCase().trim() === userEmail) return true;
        const sName = String((salary as any).employeeName || (salary as any).name || '').trim().toLowerCase();
        if (sName && matchedNames.has(sName)) return true;
        return false;
      })
      .sort((a, b) => (b.year * 12 + b.month) - (a.year * 12 + a.month));
  }, [salaries, targetEmpId, currentUserProfile, matchedEmployee, matchedEmployeeInList, firestoreFallbackEmployee, userUid, userEmail, currentUser?.displayName]);

  // Staff identifier tokens to match against advance records
  const staffTokens = React.useMemo(() => {
    const list: string[] = [];
    if (userUid) list.push(userUid.toLowerCase());
    if (targetEmpId) list.push(targetEmpId.toLowerCase());
    if (currentUserProfile?.employeeId) list.push(currentUserProfile.employeeId.toLowerCase());
    if (currentUserProfile?.linkedEmployeeDocId) list.push(currentUserProfile.linkedEmployeeDocId.toLowerCase());
    if ((currentUserProfile as any)?.staffId) list.push(String((currentUserProfile as any).staffId).toLowerCase());
    if (matchedEmployee?.staffId) list.push(matchedEmployee.staffId.toLowerCase());
    if (matchedEmployee?.id) list.push(matchedEmployee.id.toLowerCase());
    if (matchedEmployee?.name) list.push(matchedEmployee.name.toLowerCase().trim());
    if (currentUserProfile?.displayName) list.push(currentUserProfile.displayName.toLowerCase().trim());
    if (currentUserProfile?.name) list.push(currentUserProfile.name.toLowerCase().trim());
    if (userEmail) list.push(userEmail);
    return Array.from(new Set(list.filter(Boolean)));
  }, [userUid, targetEmpId, currentUserProfile, matchedEmployee, userEmail]);

  // Filter advances for this staff member (including vendor advances requisitioned by/under this staff)
  const myAdvances = React.useMemo(() => {
    if (!advances) return [];
    return advances
      .filter((a) => {
        // Direct UID/employeeId match
        if (userUid && a.userId === userUid) return true;
        if (targetEmpId && (a as any).employeeId === targetEmpId) return true;
        if (currentUserProfile?.employeeId && (a as any).employeeId === currentUserProfile.employeeId) return true;
        if (currentUserProfile?.linkedEmployeeDocId && (a as any).employeeId === currentUserProfile.linkedEmployeeDocId) return true;

        // Check if staff name or ID is assigned under partyId, employeeName, or description
        const empName = String((a as any).employeeName || '').toLowerCase().trim();
        const desc = String(a.description || a.purpose || '').toLowerCase();
        const budget = String(a.budget || '').toLowerCase();

        return staffTokens.some((tok) => {
          if (!tok || tok.length < 3) return false;
          return empName.includes(tok) || desc.includes(tok) || budget.includes(tok);
        });
      })
      .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  }, [advances, userUid, targetEmpId, currentUserProfile, staffTokens]);

  // Filter leave requests for this employee only
  const myLeaves = React.useMemo(() => {
    if (!leaveRequests) return [];
    const employeeTokens = new Set([
      targetEmpId,
      currentUserProfile?.employeeId,
      currentUserProfile?.linkedEmployeeDocId,
      currentUserProfile?.signupCode,
      matchedEmployee?.id,
      matchedEmployee?.employeeId,
      matchedEmployee?.staffId,
      matchedEmployee?.biometricId,
    ].map((value) => String(value || '').trim().toLowerCase()).filter(Boolean));
    return leaveRequests
      .filter((leave) => {
        if (userUid && leave.requestedBy === userUid) return true;
        const leaveEmployeeId = String((leave as any).employeeId || '').trim().toLowerCase();
        if (leaveEmployeeId && employeeTokens.has(leaveEmployeeId)) return true;
        return false;
      })
      .sort((a, b) => new Date(b.startDate || 0).getTime() - new Date(a.startDate || 0).getTime());
  }, [leaveRequests, userUid, targetEmpId, currentUserProfile, matchedEmployee]);

  // Leave balances calculation
  const leaveStats = React.useMemo(() => {
    const allowedCL = Number(matchedEmployee?.allowedCL ?? 12);
    const allowedML = Number(matchedEmployee?.allowedML ?? 10);
    const carriedForward = Number(matchedEmployee?.carriedForwardLeaves ?? 0);
    const totalCL = allowedCL + carriedForward;

    const approvedLeaves = myLeaves.filter((l) => l.status === 'Approved');
    const usedCL =
      matchedEmployee?.usedCL !== undefined && matchedEmployee?.usedCL !== null
        ? Number(matchedEmployee.usedCL)
        : approvedLeaves.filter((l) => l.type === 'CL').length;
    const usedML =
      matchedEmployee?.usedML !== undefined && matchedEmployee?.usedML !== null
        ? Number(matchedEmployee.usedML)
        : approvedLeaves.filter((l) => l.type === 'ML').length;

    return {
      totalCL,
      usedCL,
      remainingCL: Math.max(0, totalCL - usedCL),
      allowedML,
      usedML,
      remainingML: Math.max(0, allowedML - usedML),
      pendingLeaves: myLeaves.filter((l) => l.status === 'Pending').length,
      totalApproved: approvedLeaves.length,
    };
  }, [matchedEmployee, myLeaves]);

  // Filter staff dossier documents for this employee only
  const myDocuments = React.useMemo(() => {
    if (!staffDocuments) return [];
    return staffDocuments
      .filter((d) => {
        if (userUid && (d.staffUserId === userUid || d.uploadedBy === userUid)) return true;
        if (targetEmpId && (d.employeeId === targetEmpId || (d as any).staffUserId === targetEmpId)) return true;
        return false;
      })
      .slice(0, 5);
  }, [staffDocuments, userUid, targetEmpId]);

  const assignedDutiesList = React.useMemo(() => {
    const duties = currentUserProfile?.assignedDuties || {};
    return Object.entries(duties).filter(([_, enabled]) => enabled === true);
  }, [currentUserProfile]);

  const assignedClasses = React.useMemo(() => {
    if (!classFees) return [];
    return classFees.filter((cf) => {
      const inChargeList = cf.inChargeStaffIds || [];
      return (userUid && inChargeList.includes(userUid)) || (targetEmpId && inChargeList.includes(targetEmpId));
    });
  }, [classFees, userUid, targetEmpId]);

  const [selectedClassForRoster, setSelectedClassForRoster] = React.useState<any | null>(null);

  const getFeesStatsForClass = (classId: string) => {
    if (!students) return { totalStudents: 0, feesCollected: 0, totalDue: 0 };
    const classStudents = students.filter((s) => s.classId === classId);
    let collected = 0;
    let totalFee = 0;
    classStudents.forEach((stu) => {
      const stuFee = Number((stu as any).netFee || (stu as any).totalFee || (stu as any).annualFee || 0);
      totalFee += stuFee;
      collected += ((stu as any).receipts || []).reduce(
        (sum: number, r: any) => sum + (Number(r.amount) || 0),
        0
      );
    });
    return {
      totalStudents: classStudents.length,
      feesCollected: collected,
      totalDue: Math.max(0, totalFee - collected),
    };
  };

  const latestSalary = mySalaries[0];
  const totalOutstandingAdvance = React.useMemo(() => {
    return myAdvances
      .filter((a) => a.status === 'Approved' || a.status === 'IN_SUMMARY')
      .reduce((sum, a) => {
        const sanctioned = Number(a.approvedAmount || a.amount || 0);
        const settled = Number(a.adjustedAmount || 0);
        return sum + Math.max(0, sanctioned - settled);
      }, 0);
  }, [myAdvances]);

  const totalAdvanceRequests = myAdvances.length;
  const pendingBranchAdvances = myAdvances.filter((a) => a.status === 'Draft' || a.status === 'Pending').length;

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
              Welcome, {currentUserProfile?.displayName || currentUserProfile?.name || matchedEmployee?.name || 'Staff Member'}
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm font-medium max-w-xl leading-relaxed">
              {matchedEmployee?.designation || currentUserProfile?.designation || 'Institutional Employee'} •{' '}
              {currentUserProfile?.branchName || 'SGPC Ledger Regional Unit'} • Staff ID:{' '}
              <span className="font-mono font-bold text-amber-400">
                {matchedEmployee?.employeeId || (matchedEmployee?.srNo ? `#${matchedEmployee.srNo}` : matchedEmployee?.biometricId) || currentUserProfile?.employeeId || matchedEmployee?.id || '—'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {canViewStaffDossier && (
              <AddStaffDossierDialog
                employeeToEdit={matchedEmployee || null}
                isSelfService={true}
                trigger={
                  <Button className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg active:scale-95 transition-all">
                    <UserCheck className="h-4 w-4 mr-2" />
                    Complete Profile
                  </Button>
                }
              />
            )}
            {/* Vendor Advance Requisition & Bill Upload Trigger */}
            <VendorAdvanceRequestDialog
              employee={matchedEmployee || undefined}
              trigger={
                <Button className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg active:scale-95 transition-all">
                  <HandCoins className="h-4 w-4 mr-2" />
                  Vendor Advance & Bill Upload
                </Button>
              }
            />
            {canViewLeaves && (
              <Link href="/dashboard/leaves">
                <Button variant="outline" className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider border-white/20 bg-white/10 hover:bg-white/20 text-white shadow-lg active:scale-95 transition-all">
                  <CalendarDays className="h-4 w-4 mr-2 text-sky-300" />
                  Leaves & Balance
                </Button>
              </Link>
            )}
            <Link href="/dashboard/feedback">
              <Button variant="outline" className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider border-rose-400/30 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 shadow-lg active:scale-95 transition-all">
                <MessageSquare className="h-4 w-4 mr-2 text-rose-300" />
                Feedback & Grievance
              </Button>
            </Link>
            <Link href="/dashboard/help">
              <Button variant="outline" className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider border-sky-400/30 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 shadow-lg active:scale-95 transition-all">
                <HelpCircle className="h-4 w-4 mr-2 text-sky-300" />
                Help Desk & Manual
              </Button>
            </Link>
          </div>
        </div>

        {/* Verification Alert Banner if staff record is not linked or pending verification */}
        {(!currentUserProfile?.linkedEmployeeDocId && !matchedEmployee && currentUserProfile?.verificationStatus !== 'verified') && (
          <div className="relative z-10 mt-5 p-4 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <AlertCircle className="h-5 w-5 text-amber-400 shrink-0" />
              <div className="text-xs">
                <span className="font-bold uppercase tracking-wider">Account Pending Staff Dossier Verification:</span>{' '}
                Your user login has not been linked to a verified Branch Staff Dossier record yet. Please contact your Branch Manager or Institutional Administrator to link your Staff ID.
              </div>
            </div>
            <Badge className="bg-amber-500 text-slate-950 font-black text-[9px] uppercase px-2 py-0.5 shrink-0">
              Needs Verification
            </Badge>
          </div>
        )}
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
                  ₹{latestSalary ? Number(latestSalary.netPayable || latestSalary.netSalary || 0).toLocaleString('en-IN') : '0'}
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

        {/* Vendor & Staff Advances */}
        {canViewAdvances && (
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Outstanding Advances</p>
                <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                  ₹{Number(totalOutstandingAdvance || 0).toLocaleString('en-IN')}
                </h3>
                <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-1">
                  {pendingBranchAdvances > 0 ? `${pendingBranchAdvances} Pending Branch Verification` : `${totalAdvanceRequests} Total Requisitions`}
                </p>
              </div>
              <div className="h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                <HandCoins className="h-6 w-6" />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Leave Balances */}
        {canViewLeaves && (
          <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-lg bg-white dark:bg-slate-900">
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Leave Balances</p>
                <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                  {leaveStats.remainingCL} CL <span className="text-xs font-normal text-muted-foreground">/ {leaveStats.remainingML} ML</span>
                </h3>
                <p className="text-[10px] font-bold text-sky-600 dark:text-sky-400 mt-1">
                  {leaveStats.pendingLeaves} Pending Approval • {leaveStats.totalApproved} Taken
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

      {/* 3. INTERACTIVE STAFF SELF-SERVICE TABS (Salary, Leaves, Advances & Bill Upload) */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
          <TabsList className="bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl h-auto gap-1">
            <TabsTrigger
              value="overview"
              className="rounded-xl font-black text-xs uppercase tracking-wider py-2.5 px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm"
            >
              Overview
            </TabsTrigger>
            {canViewSalary && (
              <TabsTrigger
                value="salary"
                className="rounded-xl font-black text-xs uppercase tracking-wider py-2.5 px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
              >
                <Wallet className="h-3.5 w-3.5 text-emerald-500" />
                <span>Salary Slips ({mySalaries.length})</span>
              </TabsTrigger>
            )}
            {canViewLeaves && (
              <TabsTrigger
                value="leaves"
                className="rounded-xl font-black text-xs uppercase tracking-wider py-2.5 px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
              >
                <CalendarDays className="h-3.5 w-3.5 text-sky-500" />
                <span>Leaves & Balances</span>
              </TabsTrigger>
            )}
            {canViewAdvances && (
              <TabsTrigger
                value="advances"
                className="rounded-xl font-black text-xs uppercase tracking-wider py-2.5 px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
              >
                <HandCoins className="h-3.5 w-3.5 text-amber-500" />
                <span>Vendor Advances & Bills ({myAdvances.length})</span>
              </TabsTrigger>
            )}
            {canViewTimetable && (
              <TabsTrigger
                value="timetable"
                className="rounded-xl font-black text-xs uppercase tracking-wider py-2.5 px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
              >
                <Calendar className="h-3.5 w-3.5 text-blue-500" />
                <span>My Timetable & Substitution</span>
              </TabsTrigger>
            )}
            {canViewDiary && (
              <TabsTrigger
                value="diary"
                className="rounded-xl font-black text-xs uppercase tracking-wider py-2.5 px-4 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:shadow-sm flex items-center gap-1.5"
              >
                <BookOpen className="h-3.5 w-3.5 text-emerald-500" />
                <span>Digital Diary</span>
              </TabsTrigger>
            )}
          </TabsList>

          <div className="flex items-center gap-2">
            <VendorAdvanceRequestDialog
              employee={matchedEmployee || undefined}
              trigger={
                <Button size="sm" className="h-9 rounded-xl font-black text-xs uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-sm">
                  <Upload className="h-3.5 w-3.5 mr-1.5" />
                  Submit Advance Requisition
                </Button>
              }
            />
          </div>
        </div>

        {/* TAB 1: OVERVIEW */}
        <TabsContent value="overview" className="space-y-6 mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            {/* Quick Salary Card */}
            {canViewSalary && (
              <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="p-6 md:p-8 pb-4 flex flex-row items-center justify-between border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                      <Wallet className="h-5 w-5 text-emerald-500" />
                      <span>Recent Salary Dispatches</span>
                    </CardTitle>
                    <CardDescription className="text-xs">Your verified salary slips and disbursement ledger.</CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" className="h-9 px-3 text-xs font-bold text-primary" onClick={() => setActiveTab('salary')}>
                    <span>View Details</span>
                    <ArrowRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </CardHeader>
                <CardContent className="p-6 md:p-8 space-y-3">
                  {mySalaries.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                      <FileText className="h-8 w-8 mx-auto mb-2 opacity-40" />
                      <p className="text-xs font-bold">No salary slips generated yet for your account.</p>
                    </div>
                  ) : (
                    mySalaries.slice(0, 3).map((s, idx) => (
                      <div key={idx} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <div className="space-y-0.5">
                          <p className="text-xs font-black uppercase text-slate-900 dark:text-white">
                            Month {s.month}/{s.year} • {s.branchId || 'Branch Unit'}
                          </p>
                          <p className="text-[10px] text-muted-foreground font-medium">
                            Gross: ₹{Number(s.grossSalary || 0).toLocaleString('en-IN')} • Deductions: ₹{Number(s.totalDeductions || 0).toLocaleString('en-IN')}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                            ₹{Number(s.netPayable || s.netSalary || 0).toLocaleString('en-IN')}
                          </p>
                          <Badge className="text-[9px] uppercase px-2 py-0 border-none font-black bg-emerald-500/15 text-emerald-600">
                            {s.status}
                          </Badge>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            )}

            {/* Quick Vendor Advance & Bill Card */}
            {canViewAdvances && (
              <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="p-6 md:p-8 pb-4 flex flex-row items-center justify-between border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                      <HandCoins className="h-5 w-5 text-amber-500" />
                      <span>Vendor Advances & Bill Verifications</span>
                    </CardTitle>
                    <CardDescription className="text-xs">Advances requisitioned against vendors and attached bill proofs.</CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" className="h-9 px-3 text-xs font-bold text-primary" onClick={() => setActiveTab('advances')}>
                    <span>View All</span>
                    <ArrowRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </CardHeader>
                <CardContent className="p-6 md:p-8 space-y-3">
                  {myAdvances.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                      <HandCoins className="h-8 w-8 mx-auto mb-2 opacity-40" />
                      <p className="text-xs font-bold">No active advance requisitions found.</p>
                      <VendorAdvanceRequestDialog
                        employee={matchedEmployee || undefined}
                        trigger={
                          <Button variant="outline" size="sm" className="mt-3 rounded-xl text-xs font-bold">
                            <PlusCircle className="h-3.5 w-3.5 mr-1.5" />
                            Request Advance from Vendor
                          </Button>
                        }
                      />
                    </div>
                  ) : (
                    myAdvances.slice(0, 3).map((a, idx) => (
                      <div key={idx} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <div className="space-y-0.5 max-w-[65%]">
                          <p className="text-xs font-black uppercase text-slate-900 dark:text-white truncate">
                            {(a as any).vendorName || a.budget || (a as any).purpose || 'Vendor Requisition'}
                          </p>
                          <p className="text-[10px] text-muted-foreground font-medium truncate">
                            {a.description || a.purpose || 'Institutional Requisition'}
                          </p>
                          <div className="flex items-center gap-2 mt-1">
                            {a.proofs && a.proofs.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                                <Receipt className="h-3 w-3" />
                                {a.proofs.length} Bill Proof(s)
                              </span>
                            )}
                            <span className="text-[10px] text-muted-foreground">
                              {a.date ? new Date(a.date).toLocaleDateString('en-IN') : '—'}
                            </span>
                          </div>
                        </div>
                        <div className="text-right space-y-1">
                          <p className="text-sm font-black text-slate-900 dark:text-white">
                            ₹{Number(a.amount || 0).toLocaleString('en-IN')}
                          </p>
                          <div className="flex items-center justify-end gap-1.5">
                            <Badge
                              className={`text-[9px] uppercase px-2 py-0 border-none font-black ${
                                a.status === 'Approved'
                                  ? 'bg-emerald-500 text-white'
                                  : a.status === 'Draft' || a.status === 'Pending'
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {a.status === 'Draft' ? 'Pending Branch' : a.status}
                            </Badge>
                          </div>
                          {(() => {
                            const sanctioned = Number(a.approvedAmount || a.amount || 0);
                            const settled = Number(a.adjustedAmount || 0);
                            const outstanding = Math.max(0, sanctioned - settled);
                            if (outstanding > 0 && !(a as any).clearanceRequested) {
                              return (
                                <ClearAdvanceBillDialog
                                  advance={a}
                                  employee={matchedEmployee || undefined}
                                  trigger={
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-6 px-2 text-[10px] font-bold text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 p-0"
                                    >
                                      Clear ₹{outstanding.toLocaleString('en-IN')}
                                    </Button>
                                  }
                                />
                              );
                            }
                            return null;
                          })()}
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* TAB 2: DETAILED SALARY SLIPS */}
        {canViewSalary && (
          <TabsContent value="salary" className="space-y-6 mt-0">
            <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 md:p-8 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                    <Wallet className="h-5 w-5 text-emerald-500" />
                    <span>Comprehensive Salary & Payroll Slips</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    View complete breakdown of Basic, Allowances (DA/HRA), Provident Fund, Advance Recoveries & Net Pay.
                  </CardDescription>
                </div>
                <Link href="/dashboard/salary">
                  <Button variant="outline" size="sm" className="h-9 px-3 text-xs font-bold gap-1 rounded-xl">
                    <ExternalLink className="h-3.5 w-3.5 mr-1" />
                    <span>Open Full Payroll Module</span>
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-6 md:p-8">
                {mySalaries.length === 0 ? (
                  <div className="p-12 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                    <FileText className="h-10 w-10 mx-auto mb-3 opacity-40" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No salary slips found for your account.</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Salary slips will appear here as soon as the monthly payroll batch is generated and sanctioned by the Branch Administrator.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {mySalaries.map((s) => {
                      const money = (value: unknown) => `₹${(Number(value) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
                      const basic = Number((s as any).basicSalary ?? (s as any).basicPay ?? s.baseAmount ?? 0);
                      const hra = Number((s as any).hra ?? 0);
                      const da = Number((s as any).da ?? 0);
                      const medical = Number((s as any).medicalAllowance ?? 0);
                      const otherAllowances = Number((s as any).otherAllowances ?? 0);
                      const gross = Number(s.grossSalary ?? (basic + hra + da + medical + otherAllowances));
                      const epf = Number((s as any).epfDeduction ?? 0);
                      const esi = Number((s as any).esiDeduction ?? 0);
                      const tds = Number((s as any).tdsDeduction ?? 0);
                      const professionalTax = Number((s as any).professionalTax ?? 0);
                      const recovery = Number((s as any).recovery ?? 0);
                      const advanceRecovery = Number((s as any).advanceDeduction ?? (s as any).advanceRecovery ?? 0);
                      const otherDeductions = Number((s as any).otherDeductions ?? 0);
                      const calculatedDeductions = epf + esi + tds + professionalTax + recovery + advanceRecovery + otherDeductions;
                      const deductions = Number(s.totalDeductions ?? calculatedDeductions);
                      const net = Number(s.netPayable ?? s.netSalary ?? Math.max(0, gross - deductions));
                      const earningsRows = [
                        { label: 'Basic salary', amount: basic },
                        { label: 'House Rent Allowance (HRA)', amount: hra },
                        { label: 'Dearness Allowance (DA)', amount: da },
                        { label: 'Medical allowance', amount: medical },
                        { label: 'Other allowances', amount: otherAllowances },
                      ].filter((row) => row.amount !== 0);
                      const deductionRows = [
                        { label: 'EPF contribution (employee)', amount: epf },
                        { label: 'ESI contribution (employee)', amount: esi },
                        { label: 'TDS / income tax', amount: tds },
                        { label: 'Professional tax', amount: professionalTax },
                        { label: 'Advance recovery', amount: advanceRecovery },
                        { label: 'Other recovery', amount: recovery },
                        { label: 'Other deductions', amount: otherDeductions },
                      ].filter((row) => row.amount !== 0);
                      const status = String(s.status || 'pending').replaceAll('_', ' ');

                      return (
                        <div
                          key={s.id}
                          className="p-5 md:p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/30 transition-all space-y-4"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/60 dark:border-slate-700/60 pb-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-sm md:text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                                  Salary statement: {new Date(Number(s.year), Number(s.month) - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                                </h4>
                                <Badge className={`text-[9px] uppercase px-2 py-0 border-none font-black ${['approved', 'paid', 'sanctioned'].includes(status.toLowerCase()) ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}>
                                  {status}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground font-medium">
                                {matchedEmployee?.name || currentUserProfile?.displayName || 'Staff'} · Staff ID: {matchedEmployee?.staffId || matchedEmployee?.employeeId || matchedEmployee?.id || currentUserProfile?.employeeId || '—'} · Branch: {s.branchId || currentUserProfile?.branchName || '—'}
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                Payable days: {Number(s.payableDays || 0)} / {Number(s.totalDays || 0)} days
                                {Number((s as any).lwp || 0) > 0 ? ` · Leave without pay: ${Number((s as any).lwp)} day(s)` : ''}
                              </p>
                            </div>
                            <div className="flex flex-col sm:items-end gap-2">
                              <div className="text-left sm:text-right rounded-xl bg-emerald-500/10 px-4 py-3 border border-emerald-500/20">
                                <p className="text-[10px] text-muted-foreground font-black uppercase tracking-wider">Net salary payable</p>
                                <p className="text-xl md:text-2xl font-black text-emerald-600 dark:text-emerald-400">{money(net)}</p>
                              </div>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-9 rounded-xl font-bold gap-2"
                                onClick={async () => {
                                  try {
                                    await exportSingleSalaryToPdf(
                                      s,
                                      matchedEmployee ? [matchedEmployee] : [],
                                      [],
                                      {
                                        periodText: new Date(Number(s.year), Number(s.month) - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
                                        branchName: currentUserProfile?.branchName || matchedEmployee?.branchName || 'SGPC',
                                        filename: `Salary_Slip_${String(matchedEmployee?.staffId || matchedEmployee?.employeeId || matchedEmployee?.id || 'Staff').replace(/[^a-zA-Z0-9_-]/g, '_')}_${s.year}_${String(s.month).padStart(2, '0')}.pdf`,
                                      }
                                    );
                                  } catch (error) {
                                    console.error('Unable to download salary slip', error);
                                  }
                                }}
                              >
                                <Download className="h-4 w-4" />
                                Download Salary Slip (PDF)
                              </Button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                              <div className="px-4 py-3 flex items-center justify-between bg-emerald-500/10 border-b border-slate-200 dark:border-slate-800">
                                <h5 className="text-xs font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Earnings</h5>
                                <span className="text-sm font-black text-emerald-700 dark:text-emerald-300">{money(gross)}</span>
                              </div>
                              <div className="p-4 space-y-3">
                                {earningsRows.map((row) => (
                                  <div key={row.label} className="flex items-center justify-between gap-3 text-xs">
                                    <span className="text-muted-foreground">{row.label}</span>
                                    <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">{money(row.amount)}</span>
                                  </div>
                                ))}
                                {earningsRows.length === 0 && (
                                  <p className="text-xs text-muted-foreground">Detailed earning components were not stored for this salary record.</p>
                                )}
                                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs font-black">
                                  <span>Gross earnings</span><span>{money(gross)}</span>
                                </div>
                              </div>
                            </div>

                            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
                              <div className="px-4 py-3 flex items-center justify-between bg-rose-500/10 border-b border-slate-200 dark:border-slate-800">
                                <h5 className="text-xs font-black uppercase tracking-wide text-rose-700 dark:text-rose-300">Deductions</h5>
                                <span className="text-sm font-black text-rose-700 dark:text-rose-300">{money(deductions)}</span>
                              </div>
                              <div className="p-4 space-y-3">
                                {deductionRows.map((row) => (
                                  <div key={row.label} className="flex items-center justify-between gap-3 text-xs">
                                    <span className="text-muted-foreground">{row.label}</span>
                                    <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400">−{money(row.amount)}</span>
                                  </div>
                                ))}
                                {deductionRows.length === 0 && (
                                  <p className="text-xs text-muted-foreground">No itemised deductions are recorded for this salary statement.</p>
                                )}
                                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs font-black">
                                  <span>Total deductions</span><span className="text-rose-600 dark:text-rose-400">{money(deductions)}</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                              <p className="text-[10px] font-bold text-muted-foreground uppercase">Gross earnings</p>
                              <p className="text-sm font-black mt-1">{money(gross)}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                              <p className="text-[10px] font-bold text-muted-foreground uppercase">Total deductions</p>
                              <p className="text-sm font-black mt-1 text-rose-600 dark:text-rose-400">{money(deductions)}</p>
                            </div>
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                              <p className="text-[10px] font-bold text-muted-foreground uppercase">Employer EPF</p>
                              <p className="text-sm font-black mt-1">{money((s as any).employerEpf)}</p>
                              <p className="text-[9px] text-muted-foreground mt-1">Shown separately; not deducted from net pay</p>
                            </div>
                            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                              <p className="text-[10px] font-bold text-muted-foreground uppercase">Employer ESI</p>
                              <p className="text-sm font-black mt-1">{money((s as any).employerEsi)}</p>
                              <p className="text-[9px] text-muted-foreground mt-1">Shown separately; not deducted from net pay</p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* TAB 3: LEAVES & BALANCES */}
        {canViewLeaves && (
          <TabsContent value="leaves" className="space-y-6 mt-0">
            {/* Balances Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-5 rounded-3xl bg-gradient-to-br from-sky-500/10 via-sky-500/5 to-transparent border border-sky-500/20">
                <p className="text-xs font-black uppercase text-sky-700 dark:text-sky-300">Casual Leave (CL)</p>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">{leaveStats.remainingCL}</span>
                  <span className="text-xs text-muted-foreground font-bold">Remaining / {leaveStats.totalCL} Entitled</span>
                </div>
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mt-1">
                  Used: {leaveStats.usedCL} days this session
                </p>
              </div>

              <div className="p-5 rounded-3xl bg-gradient-to-br from-indigo-500/10 via-indigo-500/5 to-transparent border border-indigo-500/20">
                <p className="text-xs font-black uppercase text-indigo-700 dark:text-indigo-300">Medical Leave (ML)</p>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-3xl font-black text-slate-900 dark:text-white">{leaveStats.remainingML}</span>
                  <span className="text-xs text-muted-foreground font-bold">Remaining / {leaveStats.allowedML} Entitled</span>
                </div>
                <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mt-1">
                  Used: {leaveStats.usedML} days this session
                </p>
              </div>

              <div className="p-5 rounded-3xl bg-gradient-to-br from-emerald-500/10 via-emerald-500/5 to-transparent border border-emerald-500/20 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-black uppercase text-emerald-700 dark:text-emerald-300">Leave Applications</p>
                  <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                    {leaveStats.totalApproved} Approved
                  </p>
                  <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                    {leaveStats.pendingLeaves} Awaiting Verification
                  </p>
                </div>
                <Link href="/dashboard/leaves">
                  <Button size="sm" className="w-full mt-3 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white">
                    Apply for New Leave
                  </Button>
                </Link>
              </div>
            </div>

            {/* Leave Applications History */}
            <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 md:p-8 pb-4 flex flex-row items-center justify-between border-b border-slate-100 dark:border-slate-800">
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                    <CalendarDays className="h-5 w-5 text-sky-500" />
                    <span>My Leave Application History</span>
                  </CardTitle>
                  <CardDescription className="text-xs">All submitted leaves, dates, medical proofs and approval status.</CardDescription>
                </div>
                <Link href="/dashboard/leaves">
                  <Button variant="outline" size="sm" className="h-9 px-3 text-xs font-bold gap-1 rounded-xl">
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span>New Leave</span>
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-6 md:p-8">
                {myLeaves.length === 0 ? (
                  <div className="p-12 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                    <CalendarDays className="h-10 w-10 mx-auto mb-3 opacity-40" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No leave applications registered yet.</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Apply for Casual Leave (CL), Medical Leave (ML) or Duty Leave when required.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {myLeaves.map((l, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline" className="font-mono text-xs font-black uppercase px-2 py-0.5">
                              {l.type}
                            </Badge>
                            <span className="text-xs font-black text-slate-900 dark:text-white">
                              {l.startDate} {l.endDate && l.endDate !== l.startDate ? `→ ${l.endDate}` : ''}
                            </span>
                            <Badge
                              className={`text-[9px] uppercase px-2 py-0 border-none font-black ${
                                l.status === 'Approved'
                                  ? 'bg-emerald-500 text-white'
                                  : l.status === 'Pending'
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-rose-500 text-white'
                              }`}
                            >
                              {l.status}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground font-medium">
                            Reason: {l.reason || 'Personal / Academic duty'}
                          </p>
                        </div>
                        <div className="text-left sm:text-right text-xs">
                          <p className="font-bold text-slate-700 dark:text-slate-300">
                            Duration: {l.daysCount || l.leaveCount || 1} day(s)
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            Applied: {l.createdAt ? new Date(l.createdAt).toLocaleDateString('en-IN') : 'Recent'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* TAB 4: VENDOR ADVANCES, BILL UPLOAD & BRANCH VERIFICATION */}
        {canViewAdvances && (
          <TabsContent value="advances" className="space-y-6 mt-0">
            {/* Header Action Banner */}
            <div className="p-6 rounded-[2rem] bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-black uppercase tracking-wider">
                  <FileCheck className="h-3 w-3" />
                  <span>Institutional Procurement & Requisition Desk</span>
                </div>
                <h3 className="text-lg md:text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  Vendor Advance Requisitions & Attached Bills
                </h3>
                <p className="text-xs text-muted-foreground max-w-xl">
                  Requisition advances directly against authorized vendors, attach quotation/tax invoices, and submit straight to Branch Manager & Accounts Desk for verification.
                </p>
              </div>

              <VendorAdvanceRequestDialog
                employee={matchedEmployee || undefined}
                trigger={
                  <Button className="h-11 px-5 rounded-2xl font-black text-xs uppercase tracking-wider bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg active:scale-95 transition-all shrink-0">
                    <PlusCircle className="h-4 w-4 mr-2" />
                    New Advance & Bill Requisition
                  </Button>
                }
              />
            </div>

            {/* Advance Ledger Table / List */}
            <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800">
                <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                  <HandCoins className="h-5 w-5 text-amber-500" />
                  <span>Requisition History & Verification Status</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Real-time status of advance sanctions, bill documents, and branch verification.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 md:p-8">
                {myAdvances.length === 0 ? (
                  <div className="p-12 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                    <HandCoins className="h-10 w-10 mx-auto mb-3 opacity-40 text-amber-500" />
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-300">No advance requisitions found.</p>
                    <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                      Use the button above to request an advance against an institutional vendor or supplier and attach supporting bills.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {myAdvances.map((adv, idx) => {
                      const proofsList = adv.proofs || [];
                      const isPendingBranch = adv.status === 'Draft' || adv.status === 'Pending';

                      return (
                        <div
                          key={idx}
                          className="p-5 md:p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 hover:border-amber-500/30 transition-all space-y-4"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-1 max-w-xl">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-sm md:text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                                  {(adv as any).vendorName || adv.budget || (adv as any).purpose || 'Vendor Requisition'}
                                </h4>
                                <Badge
                                  className={`text-[9px] uppercase px-2 py-0 border-none font-black ${
                                    adv.status === 'Approved'
                                      ? 'bg-emerald-500 text-white'
                                      : isPendingBranch
                                      ? 'bg-amber-500 text-slate-950'
                                      : 'bg-slate-300 text-slate-900'
                                  }`}
                                >
                                  {isPendingBranch ? 'Submitted to Branch for Verification' : adv.status}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground font-medium leading-relaxed">
                                {adv.description || adv.purpose || 'Institutional Advance Requisition'}
                              </p>
                              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mt-1">
                                <span>Date: {adv.date ? new Date(adv.date).toLocaleDateString('en-IN') : '—'}</span>
                                {(adv as any).billInvoiceNumber && (
                                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                                    Bill #{ (adv as any).billInvoiceNumber }
                                  </span>
                                )}
                                <span>Request ID: <span className="font-mono">{adv.requestId || adv.id}</span></span>
                              </div>
                            </div>

                            <div className="text-left sm:text-right shrink-0 space-y-1.5">
                              <div>
                                <p className="text-xs text-muted-foreground font-bold uppercase tracking-wider">Sanction Amount</p>
                                <p className="text-xl md:text-2xl font-black text-slate-900 dark:text-white">
                                  ₹{Number(adv.amount || 0).toLocaleString('en-IN')}
                                </p>
                              </div>
                              {adv.adjustedAmount > 0 && (
                                <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                  Adjusted: ₹{Number(adv.adjustedAmount).toLocaleString('en-IN')}
                                </p>
                              )}
                              {/* Outstanding Balance */}
                              {(() => {
                                const sanctioned = Number(adv.approvedAmount || adv.amount || 0);
                                const settled = Number(adv.adjustedAmount || 0);
                                const outstanding = Math.max(0, sanctioned - settled);

                                if (outstanding <= 0) {
                                  return (
                                    <Badge className="bg-emerald-500/15 text-emerald-600 text-[10px] font-black uppercase border-none">
                                      Fully Cleared
                                    </Badge>
                                  );
                                }

                                return (
                                  <div className="space-y-1">
                                    <p className="text-[11px] font-black text-amber-600 dark:text-amber-400">
                                      Outstanding: ₹{outstanding.toLocaleString('en-IN')}
                                    </p>
                                    {(adv as any).clearanceRequested ? (
                                      <Badge className="bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[9px] font-black uppercase border-none">
                                        Clearance Bill Awaiting Branch
                                      </Badge>
                                    ) : (
                                      <ClearAdvanceBillDialog
                                        advance={adv}
                                        employee={matchedEmployee || undefined}
                                        trigger={
                                          <Button
                                            size="sm"
                                            className="h-7 px-2.5 rounded-lg font-black text-[10px] uppercase tracking-wider bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm"
                                          >
                                            <Receipt className="h-3 w-3 mr-1" />
                                            Clear with Bill
                                          </Button>
                                        }
                                      />
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          </div>

                          {/* Attached Bill Documents */}
                          {proofsList.length > 0 && (
                            <div className="pt-3 border-t border-slate-200/60 dark:border-slate-700/60">
                              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-1.5">
                                <Receipt className="h-3.5 w-3.5 text-amber-600" />
                                <span>Attached Bill Proofs ({proofsList.length})</span>
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {proofsList.map((proof, pIdx) => (
                                  <Button
                                    key={pIdx}
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 rounded-xl text-xs font-bold gap-1.5 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                                    onClick={() => setSelectedProofPreview(proof)}
                                  >
                                    <FileText className="h-3.5 w-3.5 text-amber-500" />
                                    <span className="truncate max-w-[140px]">{proof.fileName || `Bill ${pIdx + 1}`}</span>
                                    <Eye className="h-3 w-3 ml-1 text-muted-foreground" />
                                  </Button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* TAB 5: MY TIMETABLE & LECTURE TRACKING */}
        {canViewTimetable && (
          <TabsContent value="timetable" className="space-y-6 mt-0">
            <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-blue-500" />
                    <span>My Teaching Schedule & Lecture Substitution</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Your assigned class periods, substitute duties, and daily workload allocation.
                  </CardDescription>
                </div>
                <Link href="/dashboard/timetable?tab=teacher">
                  <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs font-bold">
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Full Timetable Studio</span>
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-6 md:p-8">
                <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center bg-slate-50/50 dark:bg-slate-800/30">
                  <Calendar className="h-10 w-10 text-blue-500 mx-auto mb-2 opacity-80" />
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Assigned Schedule: {matchedEmployee?.name || 'Faculty Member'}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                    Manage daily period breakdowns, log substitute classes, and review assigned academic slots directly in the Timetable Studio.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <Link href="/dashboard/timetable?tab=teacher">
                      <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        <span>View My Teacher Schedule</span>
                      </Button>
                    </Link>
                    <Link href="/dashboard/timetable?tab=substitution">
                      <Button size="sm" variant="outline" className="font-bold text-xs gap-1.5">
                        <UserCheck className="h-3.5 w-3.5 text-amber-500" />
                        <span>Check Proxy & Substitution</span>
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* TAB 6: DIGITAL DIARY & HOMEWORK */}
        {canViewDiary && (
          <TabsContent value="diary" className="space-y-6 mt-0">
            <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
              <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-emerald-500" />
                    <span>My Classroom Digital Diary</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Post daily lecture topics covered, assignments, and homework deadlines to students.
                  </CardDescription>
                </div>
                <Link href="/dashboard/digital-diary">
                  <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs font-bold">
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open Digital Diary Hub</span>
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-6 md:p-8">
                <div className="rounded-2xl border border-dashed border-emerald-500/30 p-6 text-center bg-emerald-50/20 dark:bg-emerald-950/10">
                  <BookOpen className="h-10 w-10 text-emerald-500 mx-auto mb-2 opacity-80" />
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    Daily Homework & Lecture Diary
                  </h4>
                  <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                    Keep students and parents aligned on daily classroom lectures, pending homework, and upcoming submission dates.
                  </p>
                  <div className="mt-4">
                    <Link href="/dashboard/digital-diary">
                      <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs gap-1.5">
                        <PlusCircle className="h-3.5 w-3.5" />
                        <span>Post New Diary Entry</span>
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-orange-500" />
                  <span className="text-orange-900 dark:text-orange-100">Class In-Charge: Fee & Student Roster</span>
                </CardTitle>
                <CardDescription className="text-xs text-orange-700/70 dark:text-orange-300/70">
                  Overview of student strength, fee collections, dues, and student details for your assigned classes.
                </CardDescription>
              </div>
              <Link href="/dashboard/fee-management">
                <Button variant="outline" size="sm" className="h-8 rounded-xl text-xs font-bold border-orange-200 dark:border-orange-800 bg-white dark:bg-slate-900 hover:bg-orange-50 dark:hover:bg-orange-950/40 text-orange-700 dark:text-orange-300">
                  <span>Open Full Fee Hub</span>
                  <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                </Button>
              </Link>
            </div>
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
                    <div className="relative z-10 space-y-3">
                      <div className="flex items-start justify-between">
                        <h4 className="text-lg font-black text-slate-900 dark:text-white uppercase tracking-tight">
                          {cls.className || cls.name} <span className="text-orange-500">Sec {cls.section}</span>
                        </h4>
                        <Badge className="bg-orange-100 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border-none text-[10px] font-black uppercase">
                          In-Charge
                        </Badge>
                      </div>
                      <div className="space-y-2 text-sm pt-1">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 font-medium">Class Strength</span>
                          <span className="font-black text-slate-700 dark:text-slate-300">{stats.totalStudents} Students</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 font-medium">Fees Collected</span>
                          <span className="font-black text-emerald-600 dark:text-emerald-400">₹{stats.feesCollected.toLocaleString('en-IN')}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 font-medium">Outstanding Dues</span>
                          <span className="font-black text-amber-600 dark:text-amber-400">₹{stats.totalDue.toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full mt-2 h-8 rounded-xl text-xs font-bold border-orange-200 dark:border-orange-800 text-orange-700 dark:text-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950/40"
                        onClick={() => setSelectedClassForRoster(cls)}
                      >
                        <Eye className="h-3.5 w-3.5 mr-1.5" />
                        View Student Roster ({stats.totalStudents})
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* CLASS ROSTER MODAL FOR IN-CHARGE */}
      <Dialog open={!!selectedClassForRoster} onOpenChange={(open) => !open && setSelectedClassForRoster(null)}>
        <DialogContent className="sm:max-w-4xl max-h-[85vh] overflow-y-auto rounded-3xl p-6">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-6 w-6 text-orange-500" />
              <div>
                <DialogTitle className="text-lg font-black uppercase">
                  {selectedClassForRoster?.className || selectedClassForRoster?.name} Section {selectedClassForRoster?.section} — Student Roster
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Detailed student roster and fee payment status for this class.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            {(() => {
              if (!selectedClassForRoster) return null;
              const classStudents = (students || []).filter((s) => s.classId === selectedClassForRoster.id);
              if (classStudents.length === 0) {
                return (
                  <div className="p-8 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-900 border border-dashed">
                    <GraduationCap className="h-8 w-8 mx-auto mb-2 opacity-40 text-orange-500" />
                    <p className="text-xs font-bold">No students registered in this class yet.</p>
                  </div>
                );
              }
              return (
                <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase font-black text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="px-4 py-3">Adm No / Roll</th>
                          <th className="px-4 py-3">Student Name</th>
                          <th className="px-4 py-3">Father / Guardian</th>
                          <th className="px-4 py-3">Contact</th>
                          <th className="px-4 py-3 text-right">Fee Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                        {classStudents.map((stu) => {
                          const paid = ((stu as any).receipts || []).reduce((sum: number, r: any) => sum + (Number(r.amount) || 0), 0);
                          const total = Number((stu as any).netFee || (stu as any).totalFee || (stu as any).annualFee || 0);
                          const due = Math.max(0, total - paid);
                          return (
                            <tr key={stu.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                              <td className="px-4 py-3 font-mono font-bold text-slate-600 dark:text-slate-400">
                                {stu.admissionNo || (stu as any).admissionNumber || (stu as any).rollNumber || '—'}
                              </td>
                              <td className="px-4 py-3 font-black text-slate-900 dark:text-white">
                                {stu.name || (stu as any).studentName}
                              </td>
                              <td className="px-4 py-3 text-slate-600 dark:text-slate-300 font-medium">
                                {stu.fatherName || '—'}
                              </td>
                              <td className="px-4 py-3 font-mono text-slate-500">
                                {(stu as any).phone || (stu as any).phoneNumber || (stu as any).emergencyContact || '—'}
                              </td>
                              <td className="px-4 py-3 text-right">
                                {due <= 0 && total > 0 ? (
                                  <Badge className="bg-emerald-500/15 text-emerald-600 border-none font-black text-[10px] uppercase">
                                    Paid (₹{paid.toLocaleString('en-IN')})
                                  </Badge>
                                ) : due > 0 ? (
                                  <div className="space-y-0.5">
                                    <Badge className="bg-amber-500/15 text-amber-600 border-none font-black text-[10px] uppercase">
                                      Due ₹{due.toLocaleString('en-IN')}
                                    </Badge>
                                    <div className="text-[10px] text-muted-foreground">Paid: ₹{paid.toLocaleString('en-IN')}</div>
                                  </div>
                                ) : (
                                  <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-none font-bold text-[10px]">
                                    ₹{paid.toLocaleString('en-IN')}
                                  </Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </div>
        </DialogContent>
      </Dialog>

      {/* PROOF / BILL PREVIEW DIALOG */}
      <Dialog open={!!selectedProofPreview} onOpenChange={(open) => !open && setSelectedProofPreview(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-black uppercase">
              {selectedProofPreview?.fileName || 'Attached Bill Document'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Supporting bill/invoice uploaded for institutional branch verification.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex items-center justify-center bg-slate-50 dark:bg-slate-900 rounded-2xl p-4 border border-dashed border-slate-200 dark:border-slate-800 min-h-[300px]">
            {selectedProofPreview?.dataUrl && (
              selectedProofPreview.fileType?.includes('pdf') ? (
                <iframe
                  src={selectedProofPreview.dataUrl}
                  className="w-full h-[500px] rounded-xl border-none"
                  title="PDF Document"
                />
              ) : (
                <div className="relative w-full max-h-[500px] flex items-center justify-center">
                  <img
                    src={selectedProofPreview.dataUrl}
                    alt={selectedProofPreview.fileName}
                    className="max-h-[500px] w-auto object-contain rounded-xl shadow-md"
                  />
                </div>
              )
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
