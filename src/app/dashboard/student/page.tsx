'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useUser, firestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  GraduationCap, 
  Wallet, 
  Receipt, 
  Printer, 
  ExternalLink, 
  CreditCard, 
  Users, 
  CheckCircle2, 
  AlertCircle, 
  Phone, 
  Mail, 
  User, 
  Calendar, 
  Bus, 
  ChevronRight, 
  Search, 
  ArrowUpRight,
  ShieldCheck,
  Building,
  Clock,
  Sparkles,
  Info,
  Trash2,
  BookOpen,
  Award,
  Download
} from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { PrintReceiptDialog } from '@/components/fees/print-receipt-dialog';
import { StudentGrievancePortal } from '@/components/student/student-grievance-portal';
import type { Student, StudentReceipt, ClassFee } from '@/lib/types';
import { format, parseISO, isValid } from 'date-fns';

const MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September', 
  'October', 'November', 'December', 'January', 'February', 'March'
];

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function StudentParentPortalPage() {
  const { user, loading: userLoading } = useUser();
  const { students, classFees, feeStructures, studentReceipts, transportRoutes, deleteStudentReceipt, currentUserRole } = useData();
  const { toast } = useToast();

  const [userProfile, setUserProfile] = useState<any>(null);
  const [portalPassword, setPortalPassword] = useState('');
  const [portalPasswordConfirm, setPortalPasswordConfirm] = useState('');
  const [isSavingPortalPassword, setIsSavingPortalPassword] = useState(false);
  const [showPortalPasswordSetup, setShowPortalPasswordSetup] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'receipts'>('receipts');
  const [feeDateFrom, setFeeDateFrom] = useState('');
  const [feeDateTo, setFeeDateTo] = useState('');

  const canDeleteReceipt = (currentUserRole as string) === 'admin' || (currentUserRole as string) === 'superadmin' || userProfile?.role === 'admin' || userProfile?.role === 'superadmin';

  // Receipt printing modal state
  const [selectedReceiptForPrint, setSelectedReceiptForPrint] = useState<StudentReceipt | null>(null);
  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);

  // Fetch parent / user profile document
  useEffect(() => {
    if (user?.uid && firestore) {
      getDoc(doc(firestore, 'users', user.uid)).then(snap => {
        if (snap.exists()) {
          setUserProfile(snap.data());
        }
      }).catch(err => {
        console.error('Failed to load user profile in student portal:', err);
      });
    }
  }, [user]);

  const needsPortalPassword = userProfile?.role === 'student' && userProfile?.studentPasswordSet !== true;

  const handleSetPortalPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || portalPassword.length < 8 || portalPassword !== portalPasswordConfirm) {
      toast({ variant: 'destructive', title: 'Password not saved', description: 'Use at least 8 characters and make both passwords match.' });
      return;
    }
    setIsSavingPortalPassword(true);
    try {
      const token = await user.getIdToken(true);
      const response = await fetch('/api/auth/student-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'set-password', password: portalPassword }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to save password.');
      setUserProfile((previous: any) => ({ ...previous, studentPasswordSet: true, mustSetStudentPassword: false }));
      setPortalPassword('');
      setPortalPasswordConfirm('');
      toast({ title: 'Dashboard Lock Enabled', description: 'Your password is separate from your student access code and protects future dashboard access.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Password not saved', description: error?.message || 'Please try again.' });
    } finally {
      setIsSavingPortalPassword(false);
    }
  };

  // Find all students linked to this parent/account (Supports siblings!)
  const myStudents = useMemo(() => {
    if (!students || students.length === 0) return [];

    const userEmail = (user?.email || '').trim().toLowerCase();
    const userPhone = (userProfile?.phone || userProfile?.phoneNumber || '').trim();
    const branchCode = userProfile?.branchCode || userProfile?.branchId;
    const classId = userProfile?.classId;
    const section = userProfile?.section?.toLowerCase();
    const admissionNo = (userProfile?.admissionNo || '').trim().toLowerCase();

    // Matching criteria:
    const directMatches = students.filter(s => {
      const profileStudentId = String(userProfile?.studentId || '');
      if (profileStudentId && s.id === profileStudentId) return true;
      if (user?.uid && (s.portalUserId === user.uid || s.userId === user.uid)) return true;
      if (admissionNo && s.admissionNo?.toLowerCase() === admissionNo) return true;
      if (userEmail && ((s.fatherEmail || '').toLowerCase() === userEmail || (s.parentEmail || '').toLowerCase() === userEmail)) return true;
      if (userPhone && userPhone.length >= 7) {
        const cleanUserPhone = userPhone.replace(/\\D/g, '');
        const cleanFatherPhone = (s.fatherPhone || '').replace(/\\D/g, '');
        const cleanParentPhone = (s.parentPhone || '').replace(/\\D/g, '');
        const cleanContact = (s.phoneNumber || s.contactNumber || '').replace(/\\D/g, '');
        if ([cleanFatherPhone, cleanParentPhone, cleanContact].some(phone => phone && phone.endsWith(cleanUserPhone.slice(-10)))) return true;
      }
      return false;
    });
    const verifiedSiblingGroups = new Set(directMatches.filter(s => s.siblingGroupVerified && s.siblingGroupId).map(s => s.siblingGroupId as string));
    const matched = students.filter(s => {
      // A branch-verified sibling link may extend access only from an already-linked child.
      if (s.siblingGroupVerified && s.siblingGroupId && verifiedSiblingGroups.has(s.siblingGroupId)) return true;
      // 1. Direct admission number match (if set in parent profile)
      if (admissionNo && s.admissionNo?.toLowerCase() === admissionNo) return true;

      // 2. Email matching: Father email or parent email
      if (userEmail) {
        if (s.fatherEmail && s.fatherEmail.toLowerCase() === userEmail) return true;
        if (s.parentEmail && s.parentEmail.toLowerCase() === userEmail) return true;
      }

      // 3. Phone matching: Father phone or contact number or parent phone
      if (userPhone && userPhone.length >= 7) {
        const cleanUserPhone = userPhone.replace(/\D/g, '');
        const cleanFatherPhone = (s.fatherPhone || '').replace(/\D/g, '');
        const cleanParentPhone = (s.parentPhone || '').replace(/\D/g, '');
        const cleanContact = (s.phoneNumber || s.contactNumber || '').replace(/\D/g, '');

        if (cleanFatherPhone && cleanFatherPhone.endsWith(cleanUserPhone.slice(-10))) return true;
        if (cleanParentPhone && cleanParentPhone.endsWith(cleanUserPhone.slice(-10))) return true;
        if (cleanContact && cleanContact.endsWith(cleanUserPhone.slice(-10))) return true;
      }

      // 4. Branch + Class + Section match (signup link)
      if (branchCode && s.branchId === branchCode && classId && (s.classId === classId || s.className === classId)) {
        if (!section || (s.section && s.section.toLowerCase() === section)) {
          return true;
        }
      }

      return false;
    });

    // Deduplicate by ID
    const uniqueMap = new Map<string, Student>();
    matched.forEach(s => uniqueMap.set(s.id, s));
    return Array.from(uniqueMap.values());
  }, [students, user, userProfile]);

  // Default selection to first student or previously selected
  useEffect(() => {
    if (myStudents.length > 0) {
      if (!selectedStudentId || !myStudents.some(s => s.id === selectedStudentId)) {
        setSelectedStudentId(myStudents[0].id);
      }
    }
  }, [myStudents, selectedStudentId]);

  // Current active student
  const currentStudent = useMemo(() => {
    return myStudents.find(s => s.id === selectedStudentId) || myStudents[0] || null;
  }, [myStudents, selectedStudentId]);

  // Class fee info for current student
  const studentClass = useMemo(() => {
    if (!currentStudent || !classFees) return null;
    return classFees.find(cf => cf.id === currentStudent.classId || cf.name?.toLowerCase() === currentStudent.className?.toLowerCase()) || null;
  }, [currentStudent, classFees]);

  // Verified receipts for current student
  const currentStudentReceipts = useMemo(() => {
    if (!currentStudent || !studentReceipts) return [];
    return studentReceipts
      .filter(r => r.studentId === currentStudent.id)
      .sort((a, b) => {
        const timeA = new Date(a.receivedOn || a.transactionDate || 0).getTime();
        const timeB = new Date(b.receivedOn || b.transactionDate || 0).getTime();
        return timeB - timeA;
      });
  }, [currentStudent, studentReceipts]);

  const receiptsInDateRange = useMemo(() => currentStudentReceipts.filter((receipt) => {
    const rawDate = receipt.receivedOn || receipt.transactionDate || '';
    const date = rawDate.slice(0, 10);
    if (feeDateFrom && (!date || date < feeDateFrom)) return false;
    if (feeDateTo && (!date || date > feeDateTo)) return false;
    return true;
  }), [currentStudentReceipts, feeDateFrom, feeDateTo]);

  const paidInDateRange = useMemo(
    () => receiptsInDateRange.reduce((sum, receipt) => sum + (Number(receipt.amount) || 0), 0),
    [receiptsInDateRange]
  );

  const exportFeeReport = () => {
    const rows = [
      ['Student', currentStudent?.name || ''],
      ['Admission Number', currentStudent?.admissionNo || ''],
      ['From Date', feeDateFrom || 'All dates'],
      ['To Date', feeDateTo || 'All dates'],
      ['Payment Date', 'Receipt Number', 'Payment Mode', 'Period', 'Amount'],
      ...receiptsInDateRange.map((receipt) => [
        receipt.receivedOn || receipt.transactionDate || '',
        receipt.receiptNo || '',
        receipt.mode || '',
        receipt.period || '',
        Number(receipt.amount) || 0,
      ]),
      [],
      ['Paid in selected range', paidInDateRange],
      ['Current outstanding dues', feeFinancials.totalDues],
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\\r\\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `fee-report-${currentStudent?.admissionNo || 'student'}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  // Compute live fee financials: Total Demand, Total Paid, and Outstanding Balance
  const feeFinancials = useMemo(() => {
    if (!currentStudent) {
      return { totalDemand: 0, totalPaid: 0, totalDues: 0, headBreakdown: [] as any[], transportFare: 0 };
    }

    // 1. Calculate paid amount
    const totalPaid = currentStudentReceipts.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    // 2. Locate applicable fee structure
    const structure = (currentStudent.feeStructureId && feeStructures?.find(fs => fs.id === currentStudent.feeStructureId))
      || feeStructures?.find(fs => fs.classId === currentStudent.classId && (fs.section === currentStudent.section || fs.section === 'All' || !fs.section))
      || feeStructures?.find(fs => fs.classId === currentStudent.classId);

    // Calculate demand up to current month (SGPC academic year starts April)
    const currentMonthIndex = new Date().getMonth(); // 0 is Jan, 3 is Apr
    // Map current calendar month to academic months (April = index 0)
    let academicMonthCount = 12;
    // Calculate months elapsed in academic session (April -> March)
    if (currentMonthIndex >= 3) {
      // April (3) to Dec (11) => 1 to 9 months
      academicMonthCount = currentMonthIndex - 2;
    } else {
      // Jan (0) to March (2) => 10 to 12 months
      academicMonthCount = currentMonthIndex + 10;
    }
    const monthsToCalculate = MONTHS.slice(0, Math.min(12, Math.max(1, academicMonthCount)));

    let totalDemand = 0;
    const headBreakdown: { name: string; due: number; paid: number }[] = [];

    if (structure && structure.heads) {
      structure.heads.forEach(head => {
        let headDue = 0;
        monthsToCalculate.forEach(m => {
          headDue += head.monthlyAmounts?.[m] || 0;
        });
        totalDemand += headDue;

        // Calculate paid for this head
        let headPaid = 0;
        currentStudentReceipts.forEach(rc => {
          rc.items?.forEach(item => {
            if (item.headName?.toLowerCase() === head.name?.toLowerCase()) {
              headPaid += (Number(item.paidAmount) || 0);
            }
          });
        });

        headBreakdown.push({
          name: head.name,
          due: headDue,
          paid: headPaid
        });
      });
    }

    // Transport calculation
    let transportMonthly = Number(currentStudent.transportFare) || 0;
    if (!transportMonthly && currentStudent.transportRouteId && transportRoutes) {
      const route = transportRoutes.find(r => r.id === currentStudent.transportRouteId);
      if (route) {
        transportMonthly = currentStudent.transportTripType === 'One Side' ? route.fareOneSide : route.fareTwoSide;
      }
    }
    if (transportMonthly > 0) {
      const transportTotalDue = transportMonthly * monthsToCalculate.length;
      totalDemand += transportTotalDue;

      let transportPaid = 0;
      currentStudentReceipts.forEach(rc => {
        rc.items?.forEach(item => {
          if (item.headId === 'transport-fee' || item.headName?.toLowerCase().includes('transport') || item.headName?.toLowerCase().includes('fleet')) {
            transportPaid += (Number(item.paidAmount) || 0);
          }
        });
      });

      headBreakdown.push({
        name: 'Transport / Bus Fee',
        due: transportTotalDue,
        paid: transportPaid
      });
    }

    // Apply concession/discount if any
    let discountDeduction = 0;
    if (currentStudent.discountValue && currentStudent.discountValue > 0) {
      if (currentStudent.discountType === 'Percentage') {
        discountDeduction = (totalDemand * currentStudent.discountValue) / 100;
      } else {
        discountDeduction = currentStudent.discountValue;
      }
    }

    const netDemand = Math.max(0, totalDemand - discountDeduction);
    const outstandingDues = Math.max(0, netDemand - totalPaid);

    return {
      totalDemand: netDemand,
      totalPaid,
      totalDues: outstandingDues,
      headBreakdown,
      transportFare: transportMonthly
    };
  }, [currentStudent, currentStudentReceipts, feeStructures, transportRoutes]);

  const handleOpenPrint = (receipt: StudentReceipt) => {
    setSelectedReceiptForPrint(receipt);
    setIsPrintDialogOpen(true);
  };

  const formatDateStr = (dateStr?: string) => {
    if (!dateStr) return '—';
    try {
      const d = parseISO(dateStr);
      return isValid(d) ? format(d, 'dd MMM yyyy') : dateStr;
    } catch {
      return dateStr;
    }
  };

  if (userLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="h-10 w-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-bold text-slate-500 animate-pulse">Connecting to Parent Portal...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 animate-in fade-in duration-500 text-slate-900 dark:text-slate-100 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
      {needsPortalPassword && showPortalPasswordSetup && (
        <Card className="rounded-3xl border-blue-300 bg-blue-50 shadow-lg dark:border-blue-900 dark:bg-blue-950/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-blue-900 dark:text-blue-100"><ShieldCheck className="h-5 w-5" /> Add a dashboard lock</CardTitle>
            <CardDescription className="text-blue-800/70 dark:text-blue-200/70">This optional password is separate from your student access code and protects future dashboard access.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSetPortalPassword} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
              <Input type="password" value={portalPassword} onChange={(event) => setPortalPassword(event.target.value)} placeholder="New password (8+ characters)" minLength={8} required />
              <Input type="password" value={portalPasswordConfirm} onChange={(event) => setPortalPasswordConfirm(event.target.value)} placeholder="Confirm password" minLength={8} required />
              <Button type="submit" disabled={isSavingPortalPassword}>{isSavingPortalPassword ? 'Saving…' : 'Create Password'}</Button>
              <Button type="button" variant="outline" onClick={() => setShowPortalPasswordSetup(false)}>Skip for now</Button>
            </form>
          </CardContent>
        </Card>
      )}
      
      {/* 1. TOP HEADER & SIBLING / MULTI-STUDENT SELECTOR */}
      <div className="rounded-[2.5rem] bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 text-white shadow-2xl relative overflow-hidden border border-white/10 p-6 sm:p-8 lg:p-10">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 opacity-10 pointer-events-none">
          <GraduationCap className="h-80 w-80 text-white" />
        </div>

        <div className="relative z-10 flex flex-col gap-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-blue-500 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/30">
                <GraduationCap className="h-6 w-6 text-white" />
              </div>
              <div>
                <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-[10px] font-black uppercase tracking-wider text-blue-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>SGPC Parent & Student Portal</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white mt-1">
                  Family Educational Hub
                </h2>
              </div>
            </div>

            {/* Quick Sibling Badges / Switcher */}
            {myStudents.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 bg-white/5 backdrop-blur-md p-2 rounded-2xl border border-white/10">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-200 px-2 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-blue-400" />
                  Your Children ({myStudents.length}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {myStudents.map(s => {
                    const isSelected = s.id === currentStudent?.id;
                    return (
                      <button
                        key={s.id}
                        onClick={() => setSelectedStudentId(s.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                          isSelected 
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/40 scale-105' 
                            : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                        }`}
                      >
                        <User className="h-3 w-3" />
                        <span>{s.name}</span>
                        <span className="text-[9px] opacity-75">({s.className || (classFees.find(cf => cf.id === s.classId)?.name) || "Class not assigned"})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Student Banner details */}
          {currentStudent ? (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pt-2">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight text-white">
                    {currentStudent.name}
                  </h1>
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-xs px-2.5 py-0.5">
                    Active Student
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-200/90">
                  <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10">
                    Class: <b className="text-white">{studentClass?.name || currentStudent.className || "Class not assigned"} {currentStudent.section || ""}</b>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10">
                    Roll No: <b className="text-white">{currentStudent.rollNo || 'N/A'}</b>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10">
                    Admission No: <b className="text-white">{currentStudent.admissionNo}</b>
                  </span>
                  {currentStudent.fatherName && (
                    <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10">
                      Father: <b className="text-white">{currentStudent.fatherName}</b>
                    </span>
                  )}
                </div>
              </div>

              {/* Pay Fee Direct Button */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <Button 
                  asChild
                  size="lg"
                  className="rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-sm shadow-xl shadow-emerald-500/25 px-6 h-12 gap-2"
                >
                  <Link href={`/pay/${currentStudent.id}`}>
                    <CreditCard className="h-5 w-5" />
                    <span>Pay Online ({currencyFormatter.format(feeFinancials.totalDues)})</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </Button>

                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => setActiveTab('receipts')}
                  className="rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-sm backdrop-blur-md h-12 gap-2"
                >
                  <Receipt className="h-4 w-4 text-blue-300" />
                  <span>Fee Receipts ({currentStudentReceipts.length})</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center bg-white/5 rounded-2xl border border-white/10">
              <AlertCircle className="h-10 w-10 text-amber-400 mx-auto mb-2" />
              <h3 className="text-xl font-bold text-white">No Linked Student Record Found</h3>
              <p className="text-sm text-blue-200 mt-2 max-w-lg mx-auto">
                We could not find students registered with your account ({user?.email}). If you are a parent, please verify that your registered email or phone number matches the school records, or contact the administration.
              </p>
            </div>
          )}
        </div>
      </div>

      {currentStudent && (
        <>
          {/* 2. STATS & SUMMARY TILES */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            
            {/* Outstanding Balance */}
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-md hover:shadow-lg transition-all bg-white dark:bg-slate-900 overflow-hidden relative group">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 to-amber-500" />
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Outstanding Dues</p>
                  <h3 className={`text-2xl font-black mt-1 ${feeFinancials.totalDues > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {currencyFormatter.format(feeFinancials.totalDues)}
                  </h3>
                  <p className="text-[10px] font-bold mt-1 flex items-center gap-1 text-slate-500">
                    {feeFinancials.totalDues > 0 ? (
                      <span className="text-rose-500 flex items-center gap-1"><AlertCircle className="h-3 w-3" /> Due for Current Term</span>
                    ) : (
                      <span className="text-emerald-600 flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> All Dues Cleared</span>
                    )}
                  </p>
                </div>
                <div className={`h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                  feeFinancials.totalDues > 0 
                    ? 'bg-rose-500/15 border-rose-500/25 text-rose-600 dark:text-rose-400' 
                    : 'bg-emerald-500/15 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                }`}>
                  <Wallet className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            {/* Total Paid */}
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-md hover:shadow-lg transition-all bg-white dark:bg-slate-900 overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500" />
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total Realized Fees</p>
                  <h3 className="text-2xl font-black mt-1 text-emerald-600 dark:text-emerald-400">
                    {currencyFormatter.format(feeFinancials.totalPaid)}
                  </h3>
                  <p className="text-[10px] font-bold text-slate-500 mt-1">
                    {currentStudentReceipts.length} Receipt(s) Issued
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Receipt className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            {/* Total Demand */}
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-md hover:shadow-lg transition-all bg-white dark:bg-slate-900 overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500" />
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total Annual Demand</p>
                  <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                    {currencyFormatter.format(feeFinancials.totalDemand)}
                  </h3>
                  <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 mt-1">
                    Academic Cycle 2026-27
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                  <Building className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            {/* Transport / Van Details */}
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-md hover:shadow-lg transition-all bg-white dark:bg-slate-900 overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 to-orange-500" />
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Transport Service</p>
                  <h3 className="text-xl font-black mt-1 text-slate-900 dark:text-white">
                    {currentStudent.transportEnrolled || feeFinancials.transportFare > 0 ? 'Enrolled' : 'Not Opted'}
                  </h3>
                  <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-1">
                    {feeFinancials.transportFare > 0 ? `₹${feeFinancials.transportFare}/mo` : 'No Transport Dues'}
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  <Bus className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

          </div>

          {/* 3. FEE DASHBOARD - RECEIPTS ONLY */}
          <div className="space-y-6">
            {/* Section Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/30">
                  <Receipt className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">Fee Dashboard</h2>
                  <p className="text-[11px] text-muted-foreground font-medium">Official fee receipts &amp; outstanding dues</p>
                </div>
              </div>
              <Button 
                asChild
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-9 px-4 gap-1.5 shadow-md shadow-emerald-600/30"
              >
                <Link href={`/pay/${currentStudent.id}`}>
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>Pay Online — {currencyFormatter.format(feeFinancials.totalDues)}</span>
                </Link>
              </Button>
            </div>


              <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <CardContent className="p-4 md:p-5">
                  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">Fee Report Date Range</h3>
                      <p className="text-xs text-muted-foreground mt-1">Paid amount reflects the selected dates; outstanding dues show the current ledger balance.</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="text-xs font-semibold text-muted-foreground">From date
                        <Input type="date" value={feeDateFrom} max={feeDateTo || undefined} onChange={(event) => setFeeDateFrom(event.target.value)} className="mt-1 h-10 rounded-xl" />
                      </label>
                      <label className="text-xs font-semibold text-muted-foreground">To date
                        <Input type="date" value={feeDateTo} min={feeDateFrom || undefined} onChange={(event) => setFeeDateTo(event.target.value)} className="mt-1 h-10 rounded-xl" />
                      </label>
                    </div>
                    <Button variant="outline" onClick={exportFeeReport} className="rounded-xl font-bold"><Download className="h-4 w-4 mr-2" /> Export Fee Report</Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-3"><p className="text-[10px] uppercase font-black tracking-wide text-emerald-700 dark:text-emerald-300">Paid in range</p><p className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1">{currencyFormatter.format(paidInDateRange)}</p></div>
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 p-3"><p className="text-[10px] uppercase font-black tracking-wide text-rose-700 dark:text-rose-300">Current due</p><p className="text-xl font-black text-rose-700 dark:text-rose-300 mt-1">{currencyFormatter.format(feeFinancials.totalDues)}</p></div>
                    <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 p-3"><p className="text-[10px] uppercase font-black tracking-wide text-blue-700 dark:text-blue-300">Receipts in range</p><p className="text-xl font-black text-blue-700 dark:text-blue-300 mt-1">{receiptsInDateRange.length}</p></div>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                      <Receipt className="h-5 w-5 text-blue-500" />
                      <span>Official Fee Receipts & Archives</span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      All verified payments with instant print and digital download support.
                    </CardDescription>
                  </div>
                  <div className="w-full sm:w-64">
                    <Input
                      placeholder="Search by receipt no..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-9 rounded-xl text-xs bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                </CardHeader>
                <CardContent className="p-6 md:p-8 space-y-3">
                  {receiptsInDateRange
                    .filter(r => !searchTerm || r.receiptNo?.toLowerCase().includes(searchTerm.toLowerCase()) || r.mode?.toLowerCase().includes(searchTerm.toLowerCase()))
                    .length === 0 ? (
                    <div className="p-12 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                      <Receipt className="h-10 w-10 mx-auto mb-2 opacity-30 text-blue-500" />
                      <p className="text-sm font-bold">No receipts match your search criteria.</p>
                      <p className="text-xs text-slate-400 mt-1">Once payments are recorded, receipts are preserved permanently.</p>
                    </div>
                  ) : (
                    receiptsInDateRange
                      .filter(r => !searchTerm || r.receiptNo?.toLowerCase().includes(searchTerm.toLowerCase()) || r.mode?.toLowerCase().includes(searchTerm.toLowerCase()))
                      .map((r) => (
                        <div
                          key={r.id}
                          className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-black text-slate-900 dark:text-white">
                                Receipt #{r.receiptNo}
                              </span>
                              <Badge className="text-[10px] uppercase font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-none">
                                {r.mode || 'Online'}
                              </Badge>
                              {r.referenceNo && (
                                <Badge variant="outline" className="text-[9px] text-slate-500 border-slate-300">
                                  Ref: {r.referenceNo}
                                </Badge>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground font-medium">
                              <span>Payment Date: <b className="text-slate-700 dark:text-slate-300">{formatDateStr(r.receivedOn || r.transactionDate)}</b></span>
                              <span>•</span>
                              <span>Term / Period: <b className="text-slate-700 dark:text-slate-300">{r.period || 'General'}</b></span>
                              {r.narration && (
                                <>
                                  <span>•</span>
                                  <span className="italic">"{r.narration}"</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-0 pt-3 sm:pt-0">
                            <div className="text-left sm:text-right">
                              <div className="text-base font-black text-emerald-600 dark:text-emerald-400">
                                {currencyFormatter.format(Number(r.amount) || 0)}
                              </div>
                              <span className="text-[10px] text-emerald-500 font-bold flex items-center gap-1 sm:justify-end">
                                <CheckCircle2 className="h-3 w-3" /> Fully Settled
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <Button
                                onClick={() => handleOpenPrint(r)}
                                className="rounded-xl h-9 px-4 text-xs font-bold gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/30"
                              >
                                <Printer className="h-4 w-4" />
                                <span>View & Print</span>
                              </Button>

                              {canDeleteReceipt && (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-9 w-9 rounded-xl border text-rose-500 hover:bg-rose-50 hover:text-rose-600"
                                      title="Delete Receipt"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                                    <AlertDialogHeader>
                                      <AlertDialogTitle className="text-xl font-black">Archive Receipt #{r.receiptNo}?</AlertDialogTitle>
                                      <AlertDialogDescription className="font-medium text-sm text-slate-600">
                                        Permanently remove this payment record. The student's fee dues and ledger balance will automatically recalculate.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel className="rounded-2xl font-bold h-11 px-6">Keep Receipt</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={async () => {
                                          try {
                                            await deleteStudentReceipt(r.id);
                                            toast({
                                              title: 'Receipt Deleted 🟢',
                                              description: `Receipt #${r.receiptNo} has been removed and ledger updated.`,
                                            });
                                          } catch (err: any) {
                                            toast({
                                              variant: 'destructive',
                                              title: 'Delete Failed',
                                              description: err?.message || 'Could not delete receipt.',
                                            });
                                          }
                                        }}
                                        className="rounded-2xl font-black bg-rose-600 hover:bg-rose-700 text-white h-11 px-8 shadow-lg border-none"
                                      >
                                        Delete Record
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                  )}
                </CardContent>
              </Card>
          </div>

          {/* Student portal is intentionally dashboard-only; secondary academic slides removed. */}

State, useMemo, useEffect } from 'react';
import { useUser, firestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  GraduationCap, 
  Wallet, 
  Receipt, 
  Printer, 
  ExternalLink, 
  CreditCard, 
  Users, 
  CheckCircle2, 
  AlertCircle, 
  Phone, 
  Mail, 
  User, 
  Calendar, 
  Bus, 
  ChevronRight, 
  Search, 
  ArrowUpRight,
  ShieldCheck,
  Building,
  Clock,
  Sparkles,
  Info,
  Trash2,
  BookOpen,
  Award,
  Download
} from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { PrintReceiptDialog } from '@/components/fees/print-receipt-dialog';
import { StudentGrievancePortal } from '@/components/student/student-grievance-portal';
import type { Student, StudentReceipt, ClassFee } from '@/lib/types';
import { format, parseISO, isValid } from 'date-fns';

const MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September', 
  'October', 'November', 'December', 'January', 'February', 'March'
];

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function StudentParentPortalPage() {
  const { user, loading: userLoading } = useUser();
  const { students, classFees, feeStructures, studentReceipts, transportRoutes, deleteStudentReceipt, currentUserRole } = useData();
  const { toast } = useToast();

  const [userProfile, setUserProfile] = useState<any>(null);
  const [portalPassword, setPortalPassword] = useState('');
  const [portalPasswordConfirm, setPortalPasswordConfirm] = useState('');
  const [isSavingPortalPassword, setIsSavingPortalPassword] = useState(false);
  const [showPortalPasswordSetup, setShowPortalPasswordSetup] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'receipts'>('receipts');
  const [feeDateFrom, setFeeDateFrom] = useState('');
  const [feeDateTo, setFeeDateTo] = useState('');

  const canDeleteReceipt = (currentUserRole as string) === 'admin' || (currentUserRole as string) === 'superadmin' || userProfile?.role === 'admin' || userProfile?.role === 'superadmin';

  // Receipt printing modal state
  const [selectedReceiptForPrint, setSelectedReceiptForPrint] = useState<StudentReceipt | null>(null);
  const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);

  // Fetch parent / user profile document
  useEffect(() => {
    if (user?.uid && firestore) {
      getDoc(doc(firestore, 'users', user.uid)).then(snap => {
        if (snap.exists()) {
          setUserProfile(snap.data());
        }
      }).catch(err => {
        console.error('Failed to load user profile in student portal:', err);
      });
    }
  }, [user]);

  const needsPortalPassword = userProfile?.role === 'student' && userProfile?.studentPasswordSet !== true;

  const handleSetPortalPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || portalPassword.length < 8 || portalPassword !== portalPasswordConfirm) {
      toast({ variant: 'destructive', title: 'Password not saved', description: 'Use at least 8 characters and make both passwords match.' });
      return;
    }
    setIsSavingPortalPassword(true);
    try {
      const token = await user.getIdToken(true);
      const response = await fetch('/api/auth/student-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'set-password', password: portalPassword }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to save password.');
      setUserProfile((previous: any) => ({ ...previous, studentPasswordSet: true, mustSetStudentPassword: false }));
      setPortalPassword('');
      setPortalPasswordConfirm('');
      toast({ title: 'Dashboard Lock Enabled', description: 'Your password is separate from your student access code and protects future dashboard access.' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Password not saved', description: error?.message || 'Please try again.' });
    } finally {
      setIsSavingPortalPassword(false);
    }
  };

  // Find all students linked to this parent/account (Supports siblings!)
  const myStudents = useMemo(() => {
    if (!students || students.length === 0) return [];

    const userEmail = (user?.email || '').trim().toLowerCase();
    const userPhone = (userProfile?.phone || userProfile?.phoneNumber || '').trim();
    const branchCode = userProfile?.branchCode || userProfile?.branchId;
    const classId = userProfile?.classId;
    const section = userProfile?.section?.toLowerCase();
    const admissionNo = (userProfile?.admissionNo || '').trim().toLowerCase();

    // Matching criteria:
    const directMatches = students.filter(s => {
      const profileStudentId = String(userProfile?.studentId || '');
      if (profileStudentId && s.id === profileStudentId) return true;
      if (user?.uid && (s.portalUserId === user.uid || s.userId === user.uid)) return true;
      if (admissionNo && s.admissionNo?.toLowerCase() === admissionNo) return true;
      if (userEmail && ((s.fatherEmail || '').toLowerCase() === userEmail || (s.parentEmail || '').toLowerCase() === userEmail)) return true;
      if (userPhone && userPhone.length >= 7) {
        const cleanUserPhone = userPhone.replace(/\\D/g, '');
        const cleanFatherPhone = (s.fatherPhone || '').replace(/\\D/g, '');
        const cleanParentPhone = (s.parentPhone || '').replace(/\\D/g, '');
        const cleanContact = (s.phoneNumber || s.contactNumber || '').replace(/\\D/g, '');
        if ([cleanFatherPhone, cleanParentPhone, cleanContact].some(phone => phone && phone.endsWith(cleanUserPhone.slice(-10)))) return true;
      }
      return false;
    });
    const verifiedSiblingGroups = new Set(directMatches.filter(s => s.siblingGroupVerified && s.siblingGroupId).map(s => s.siblingGroupId as string));
    const matched = students.filter(s => {
      // A branch-verified sibling link may extend access only from an already-linked child.
      if (s.siblingGroupVerified && s.siblingGroupId && verifiedSiblingGroups.has(s.siblingGroupId)) return true;
      // 1. Direct admission number match (if set in parent profile)
      if (admissionNo && s.admissionNo?.toLowerCase() === admissionNo) return true;

      // 2. Email matching: Father email or parent email
      if (userEmail) {
        if (s.fatherEmail && s.fatherEmail.toLowerCase() === userEmail) return true;
        if (s.parentEmail && s.parentEmail.toLowerCase() === userEmail) return true;
      }

      // 3. Phone matching: Father phone or contact number or parent phone
      if (userPhone && userPhone.length >= 7) {
        const cleanUserPhone = userPhone.replace(/\D/g, '');
        const cleanFatherPhone = (s.fatherPhone || '').replace(/\D/g, '');
        const cleanParentPhone = (s.parentPhone || '').replace(/\D/g, '');
        const cleanContact = (s.phoneNumber || s.contactNumber || '').replace(/\D/g, '');

        if (cleanFatherPhone && cleanFatherPhone.endsWith(cleanUserPhone.slice(-10))) return true;
        if (cleanParentPhone && cleanParentPhone.endsWith(cleanUserPhone.slice(-10))) return true;
        if (cleanContact && cleanContact.endsWith(cleanUserPhone.slice(-10))) return true;
      }

      // 4. Branch + Class + Section match (signup link)
      if (branchCode && s.branchId === branchCode && classId && (s.classId === classId || s.className === classId)) {
        if (!section || (s.section && s.section.toLowerCase() === section)) {
          return true;
        }
      }

      return false;
    });

    // Deduplicate by ID
    const uniqueMap = new Map<string, Student>();
    matched.forEach(s => uniqueMap.set(s.id, s));
    return Array.from(uniqueMap.values());
  }, [students, user, userProfile]);

  // Default selection to first student or previously selected
  useEffect(() => {
    if (myStudents.length > 0) {
      if (!selectedStudentId || !myStudents.some(s => s.id === selectedStudentId)) {
        setSelectedStudentId(myStudents[0].id);
      }
    }
  }, [myStudents, selectedStudentId]);

  // Current active student
  const currentStudent = useMemo(() => {
    return myStudents.find(s => s.id === selectedStudentId) || myStudents[0] || null;
  }, [myStudents, selectedStudentId]);

  // Class fee info for current student
  const studentClass = useMemo(() => {
    if (!currentStudent || !classFees) return null;
    return classFees.find(cf => cf.id === currentStudent.classId || cf.name?.toLowerCase() === currentStudent.className?.toLowerCase()) || null;
  }, [currentStudent, classFees]);

  // Verified receipts for current student
  const currentStudentReceipts = useMemo(() => {
    if (!currentStudent || !studentReceipts) return [];
    return studentReceipts
      .filter(r => r.studentId === currentStudent.id)
      .sort((a, b) => {
        const timeA = new Date(a.receivedOn || a.transactionDate || 0).getTime();
        const timeB = new Date(b.receivedOn || b.transactionDate || 0).getTime();
        return timeB - timeA;
      });
  }, [currentStudent, studentReceipts]);

  const receiptsInDateRange = useMemo(() => currentStudentReceipts.filter((receipt) => {
    const rawDate = receipt.receivedOn || receipt.transactionDate || '';
    const date = rawDate.slice(0, 10);
    if (feeDateFrom && (!date || date < feeDateFrom)) return false;
    if (feeDateTo && (!date || date > feeDateTo)) return false;
    return true;
  }), [currentStudentReceipts, feeDateFrom, feeDateTo]);

  const paidInDateRange = useMemo(
    () => receiptsInDateRange.reduce((sum, receipt) => sum + (Number(receipt.amount) || 0), 0),
    [receiptsInDateRange]
  );

  const exportFeeReport = () => {
    const rows = [
      ['Student', currentStudent?.name || ''],
      ['Admission Number', currentStudent?.admissionNo || ''],
      ['From Date', feeDateFrom || 'All dates'],
      ['To Date', feeDateTo || 'All dates'],
      ['Payment Date', 'Receipt Number', 'Payment Mode', 'Period', 'Amount'],
      ...receiptsInDateRange.map((receipt) => [
        receipt.receivedOn || receipt.transactionDate || '',
        receipt.receiptNo || '',
        receipt.mode || '',
        receipt.period || '',
        Number(receipt.amount) || 0,
      ]),
      [],
      ['Paid in selected range', paidInDateRange],
      ['Current outstanding dues', feeFinancials.totalDues],
    ];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\\r\\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `fee-report-${currentStudent?.admissionNo || 'student'}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  // Compute live fee financials: Total Demand, Total Paid, and Outstanding Balance
  const feeFinancials = useMemo(() => {
    if (!currentStudent) {
      return { totalDemand: 0, totalPaid: 0, totalDues: 0, headBreakdown: [] as any[], transportFare: 0 };
    }

    // 1. Calculate paid amount
    const totalPaid = currentStudentReceipts.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);

    // 2. Locate applicable fee structure
    const structure = (currentStudent.feeStructureId && feeStructures?.find(fs => fs.id === currentStudent.feeStructureId))
      || feeStructures?.find(fs => fs.classId === currentStudent.classId && (fs.section === currentStudent.section || fs.section === 'All' || !fs.section))
      || feeStructures?.find(fs => fs.classId === currentStudent.classId);

    // Calculate demand up to current month (SGPC academic year starts April)
    const currentMonthIndex = new Date().getMonth(); // 0 is Jan, 3 is Apr
    // Map current calendar month to academic months (April = index 0)
    let academicMonthCount = 12;
    // Calculate months elapsed in academic session (April -> March)
    if (currentMonthIndex >= 3) {
      // April (3) to Dec (11) => 1 to 9 months
      academicMonthCount = currentMonthIndex - 2;
    } else {
      // Jan (0) to March (2) => 10 to 12 months
      academicMonthCount = currentMonthIndex + 10;
    }
    const monthsToCalculate = MONTHS.slice(0, Math.min(12, Math.max(1, academicMonthCount)));

    let totalDemand = 0;
    const headBreakdown: { name: string; due: number; paid: number }[] = [];

    if (structure && structure.heads) {
      structure.heads.forEach(head => {
        let headDue = 0;
        monthsToCalculate.forEach(m => {
          headDue += head.monthlyAmounts?.[m] || 0;
        });
        totalDemand += headDue;

        // Calculate paid for this head
        let headPaid = 0;
        currentStudentReceipts.forEach(rc => {
          rc.items?.forEach(item => {
            if (item.headName?.toLowerCase() === head.name?.toLowerCase()) {
              headPaid += (Number(item.paidAmount) || 0);
            }
          });
        });

        headBreakdown.push({
          name: head.name,
          due: headDue,
          paid: headPaid
        });
      });
    }

    // Transport calculation
    let transportMonthly = Number(currentStudent.transportFare) || 0;
    if (!transportMonthly && currentStudent.transportRouteId && transportRoutes) {
      const route = transportRoutes.find(r => r.id === currentStudent.transportRouteId);
      if (route) {
        transportMonthly = currentStudent.transportTripType === 'One Side' ? route.fareOneSide : route.fareTwoSide;
      }
    }
    if (transportMonthly > 0) {
      const transportTotalDue = transportMonthly * monthsToCalculate.length;
      totalDemand += transportTotalDue;

      let transportPaid = 0;
      currentStudentReceipts.forEach(rc => {
        rc.items?.forEach(item => {
          if (item.headId === 'transport-fee' || item.headName?.toLowerCase().includes('transport') || item.headName?.toLowerCase().includes('fleet')) {
            transportPaid += (Number(item.paidAmount) || 0);
          }
        });
      });

      headBreakdown.push({
        name: 'Transport / Bus Fee',
        due: transportTotalDue,
        paid: transportPaid
      });
    }

    // Apply concession/discount if any
    let discountDeduction = 0;
    if (currentStudent.discountValue && currentStudent.discountValue > 0) {
      if (currentStudent.discountType === 'Percentage') {
        discountDeduction = (totalDemand * currentStudent.discountValue) / 100;
      } else {
        discountDeduction = currentStudent.discountValue;
      }
    }

    const netDemand = Math.max(0, totalDemand - discountDeduction);
    const outstandingDues = Math.max(0, netDemand - totalPaid);

    return {
      totalDemand: netDemand,
      totalPaid,
      totalDues: outstandingDues,
      headBreakdown,
      transportFare: transportMonthly
    };
  }, [currentStudent, currentStudentReceipts, feeStructures, transportRoutes]);

  const handleOpenPrint = (receipt: StudentReceipt) => {
    setSelectedReceiptForPrint(receipt);
    setIsPrintDialogOpen(true);
  };

  const formatDateStr = (dateStr?: string) => {
    if (!dateStr) return '—';
    try {
      const d = parseISO(dateStr);
      return isValid(d) ? format(d, 'dd MMM yyyy') : dateStr;
    } catch {
      return dateStr;
    }
  };

  if (userLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <div className="h-10 w-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm font-bold text-slate-500 animate-pulse">Connecting to Parent Portal...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8 animate-in fade-in duration-500 text-slate-900 dark:text-slate-100 max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
      {needsPortalPassword && showPortalPasswordSetup && (
        <Card className="rounded-3xl border-blue-300 bg-blue-50 shadow-lg dark:border-blue-900 dark:bg-blue-950/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-blue-900 dark:text-blue-100"><ShieldCheck className="h-5 w-5" /> Add a dashboard lock</CardTitle>
            <CardDescription className="text-blue-800/70 dark:text-blue-200/70">This optional password is separate from your student access code and protects future dashboard access.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSetPortalPassword} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
              <Input type="password" value={portalPassword} onChange={(event) => setPortalPassword(event.target.value)} placeholder="New password (8+ characters)" minLength={8} required />
              <Input type="password" value={portalPasswordConfirm} onChange={(event) => setPortalPasswordConfirm(event.target.value)} placeholder="Confirm password" minLength={8} required />
              <Button type="submit" disabled={isSavingPortalPassword}>{isSavingPortalPassword ? 'Saving…' : 'Create Password'}</Button>
              <Button type="button" variant="outline" onClick={() => setShowPortalPasswordSetup(false)}>Skip for now</Button>
            </form>
          </CardContent>
        </Card>
      )}
      
      {/* 1. TOP HEADER & SIBLING / MULTI-STUDENT SELECTOR */}
      <div className="rounded-[2.5rem] bg-gradient-to-br from-slate-950 via-blue-950 to-indigo-950 text-white shadow-2xl relative overflow-hidden border border-white/10 p-6 sm:p-8 lg:p-10">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 opacity-10 pointer-events-none">
          <GraduationCap className="h-80 w-80 text-white" />
        </div>

        <div className="relative z-10 flex flex-col gap-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-6">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl bg-gradient-to-tr from-blue-500 to-indigo-500 flex items-center justify-center shadow-lg shadow-blue-500/30">
                <GraduationCap className="h-6 w-6 text-white" />
              </div>
              <div>
                <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-[10px] font-black uppercase tracking-wider text-blue-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>SGPC Parent & Student Portal</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white mt-1">
                  Family Educational Hub
                </h2>
              </div>
            </div>

            {/* Quick Sibling Badges / Switcher */}
            {myStudents.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 bg-white/5 backdrop-blur-md p-2 rounded-2xl border border-white/10">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-200 px-2 flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-blue-400" />
                  Your Children ({myStudents.length}):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {myStudents.map(s => {
                    const isSelected = s.id === currentStudent?.id;
                    return (
                      <button
                        key={s.id}
                        onClick={() => setSelectedStudentId(s.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                          isSelected 
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-600/40 scale-105' 
                            : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                        }`}
                      >
                        <User className="h-3 w-3" />
                        <span>{s.name}</span>
                        <span className="text-[9px] opacity-75">({s.className || s.classId})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Student Banner details */}
          {currentStudent ? (
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pt-2">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black uppercase tracking-tight text-white">
                    {currentStudent.name}
                  </h1>
                  <Badge className="bg-emerald-500/20 text-emerald-300 border-emerald-500/40 text-xs px-2.5 py-0.5">
                    Active Student
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-200/90">
                  <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10">
                    Class: <b className="text-white">{currentStudent.className || currentStudent.classId} {currentStudent.section}</b>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10">
                    Roll No: <b className="text-white">{currentStudent.rollNo || 'N/A'}</b>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10">
                    Admission No: <b className="text-white">{currentStudent.admissionNo}</b>
                  </span>
                  {currentStudent.fatherName && (
                    <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/10">
                      Father: <b className="text-white">{currentStudent.fatherName}</b>
                    </span>
                  )}
                </div>
              </div>

              {/* Pay Fee Direct Button */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <Button 
                  asChild
                  size="lg"
                  className="rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-black text-sm shadow-xl shadow-emerald-500/25 px-6 h-12 gap-2"
                >
                  <Link href={`/pay/${currentStudent.id}`}>
                    <CreditCard className="h-5 w-5" />
                    <span>Pay Online ({currencyFormatter.format(feeFinancials.totalDues)})</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                </Button>

                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => setActiveTab('receipts')}
                  className="rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-sm backdrop-blur-md h-12 gap-2"
                >
                  <Receipt className="h-4 w-4 text-blue-300" />
                  <span>Fee Receipts ({currentStudentReceipts.length})</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center bg-white/5 rounded-2xl border border-white/10">
              <AlertCircle className="h-10 w-10 text-amber-400 mx-auto mb-2" />
              <h3 className="text-xl font-bold text-white">No Linked Student Record Found</h3>
              <p className="text-sm text-blue-200 mt-2 max-w-lg mx-auto">
                We could not find students registered with your account ({user?.email}). If you are a parent, please verify that your registered email or phone number matches the school records, or contact the administration.
              </p>
            </div>
          )}
        </div>
      </div>

      {currentStudent && (
        <>
          {/* 2. STATS & SUMMARY TILES */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            
            {/* Outstanding Balance */}
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-md hover:shadow-lg transition-all bg-white dark:bg-slate-900 overflow-hidden relative group">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 to-amber-500" />
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Outstanding Dues</p>
                  <h3 className={`text-2xl font-black mt-1 ${feeFinancials.totalDues > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {currencyFormatter.format(feeFinancials.totalDues)}
                  </h3>
                  <p className="text-[10px] font-bold mt-1 flex items-center gap-1 text-slate-500">
                    {feeFinancials.totalDues > 0 ? (
                      <span className="text-rose-500 flex items-center gap-1"><AlertCircle className="h-3 w-3" /> Due for Current Term</span>
                    ) : (
                      <span className="text-emerald-600 flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> All Dues Cleared</span>
                    )}
                  </p>
                </div>
                <div className={`h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 border ${
                  feeFinancials.totalDues > 0 
                    ? 'bg-rose-500/15 border-rose-500/25 text-rose-600 dark:text-rose-400' 
                    : 'bg-emerald-500/15 border-emerald-500/25 text-emerald-600 dark:text-emerald-400'
                }`}>
                  <Wallet className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            {/* Total Paid */}
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-md hover:shadow-lg transition-all bg-white dark:bg-slate-900 overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500" />
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total Realized Fees</p>
                  <h3 className="text-2xl font-black mt-1 text-emerald-600 dark:text-emerald-400">
                    {currencyFormatter.format(feeFinancials.totalPaid)}
                  </h3>
                  <p className="text-[10px] font-bold text-slate-500 mt-1">
                    {currentStudentReceipts.length} Receipt(s) Issued
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Receipt className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            {/* Total Demand */}
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-md hover:shadow-lg transition-all bg-white dark:bg-slate-900 overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 to-indigo-500" />
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Total Annual Demand</p>
                  <h3 className="text-2xl font-black mt-1 text-slate-900 dark:text-white">
                    {currencyFormatter.format(feeFinancials.totalDemand)}
                  </h3>
                  <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 mt-1">
                    Academic Cycle 2026-27
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                  <Building className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

            {/* Transport / Van Details */}
            <Card className="rounded-3xl border-slate-200 dark:border-slate-800 shadow-md hover:shadow-lg transition-all bg-white dark:bg-slate-900 overflow-hidden relative">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 to-orange-500" />
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Transport Service</p>
                  <h3 className="text-xl font-black mt-1 text-slate-900 dark:text-white">
                    {currentStudent.transportEnrolled || feeFinancials.transportFare > 0 ? 'Enrolled' : 'Not Opted'}
                  </h3>
                  <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-1">
                    {feeFinancials.transportFare > 0 ? `₹${feeFinancials.transportFare}/mo` : 'No Transport Dues'}
                  </p>
                </div>
                <div className="h-12 w-12 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  <Bus className="h-6 w-6" />
                </div>
              </CardContent>
            </Card>

          </div>

          {/* 3. FEE DASHBOARD - RECEIPTS ONLY */}
          <div className="space-y-6">
            {/* Section Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/30">
                  <Receipt className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">Fee Dashboard</h2>
                  <p className="text-[11px] text-muted-foreground font-medium">Official fee receipts &amp; outstanding dues</p>
                </div>
              </div>
              <Button 
                asChild
                className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-9 px-4 gap-1.5 shadow-md shadow-emerald-600/30"
              >
                <Link href={`/pay/${currentStudent.id}`}>
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>Pay Online — {currencyFormatter.format(feeFinancials.totalDues)}</span>
                </Link>
              </Button>
            </div>


              <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <CardContent className="p-4 md:p-5">
                  <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">Fee Report Date Range</h3>
                      <p className="text-xs text-muted-foreground mt-1">Paid amount reflects the selected dates; outstanding dues show the current ledger balance.</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="text-xs font-semibold text-muted-foreground">From date
                        <Input type="date" value={feeDateFrom} max={feeDateTo || undefined} onChange={(event) => setFeeDateFrom(event.target.value)} className="mt-1 h-10 rounded-xl" />
                      </label>
                      <label className="text-xs font-semibold text-muted-foreground">To date
                        <Input type="date" value={feeDateTo} min={feeDateFrom || undefined} onChange={(event) => setFeeDateTo(event.target.value)} className="mt-1 h-10 rounded-xl" />
                      </label>
                    </div>
                    <Button variant="outline" onClick={exportFeeReport} className="rounded-xl font-bold"><Download className="h-4 w-4 mr-2" /> Export Fee Report</Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-3"><p className="text-[10px] uppercase font-black tracking-wide text-emerald-700 dark:text-emerald-300">Paid in range</p><p className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1">{currencyFormatter.format(paidInDateRange)}</p></div>
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 p-3"><p className="text-[10px] uppercase font-black tracking-wide text-rose-700 dark:text-rose-300">Current due</p><p className="text-xl font-black text-rose-700 dark:text-rose-300 mt-1">{currencyFormatter.format(feeFinancials.totalDues)}</p></div>
                    <div className="rounded-xl bg-blue-50 dark:bg-blue-950/30 p-3"><p className="text-[10px] uppercase font-black tracking-wide text-blue-700 dark:text-blue-300">Receipts in range</p><p className="text-xl font-black text-blue-700 dark:text-blue-300 mt-1">{receiptsInDateRange.length}</p></div>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                      <Receipt className="h-5 w-5 text-blue-500" />
                      <span>Official Fee Receipts & Archives</span>
                    </CardTitle>
                    <CardDescription className="text-xs">
                      All verified payments with instant print and digital download support.
                    </CardDescription>
                  </div>
                  <div className="w-full sm:w-64">
                    <Input
                      placeholder="Search by receipt no..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-9 rounded-xl text-xs bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                </CardHeader>
                <CardContent className="p-6 md:p-8 space-y-3">
                  {receiptsInDateRange
                    .filter(r => !searchTerm || r.receiptNo?.toLowerCase().includes(searchTerm.toLowerCase()) || r.mode?.toLowerCase().includes(searchTerm.toLowerCase()))
                    .length === 0 ? (
                    <div className="p-12 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                      <Receipt className="h-10 w-10 mx-auto mb-2 opacity-30 text-blue-500" />
                      <p className="text-sm font-bold">No receipts match your search criteria.</p>
                      <p className="text-xs text-slate-400 mt-1">Once payments are recorded, receipts are preserved permanently.</p>
                    </div>
                  ) : (
                    receiptsInDateRange
                      .filter(r => !searchTerm || r.receiptNo?.toLowerCase().includes(searchTerm.toLowerCase()) || r.mode?.toLowerCase().includes(searchTerm.toLowerCase()))
                      .map((r) => (
                        <div
                          key={r.id}
                          className="p-4 sm:p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-black text-slate-900 dark:text-white">
                                Receipt #{r.receiptNo}
                              </span>
                              <Badge className="text-[10px] uppercase font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-none">
                                {r.mode || 'Online'}
                              </Badge>
                              {r.referenceNo && (
                                <Badge variant="outline" className="text-[9px] text-slate-500 border-slate-300">
                                  Ref: {r.referenceNo}
                                </Badge>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground font-medium">
                              <span>Payment Date: <b className="text-slate-700 dark:text-slate-300">{formatDateStr(r.receivedOn || r.transactionDate)}</b></span>
                              <span>•</span>
                              <span>Term / Period: <b className="text-slate-700 dark:text-slate-300">{r.period || 'General'}</b></span>
                              {r.narration && (
                                <>
                                  <span>•</span>
                                  <span className="italic">"{r.narration}"</span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-4 border-t sm:border-0 pt-3 sm:pt-0">
                            <div className="text-left sm:text-right">
                              <div className="text-base font-black text-emerald-600 dark:text-emerald-400">
                                {currencyFormatter.format(Number(r.amount) || 0)}
                              </div>
                              <span className="text-[10px] text-emerald-500 font-bold flex items-center gap-1 sm:justify-end">
                                <CheckCircle2 className="h-3 w-3" /> Fully Settled
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <Button
                                onClick={() => handleOpenPrint(r)}
                                className="rounded-xl h-9 px-4 text-xs font-bold gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/30"
                              >
                                <Printer className="h-4 w-4" />
                                <span>View & Print</span>
                              </Button>

                              {canDeleteReceipt && (
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-9 w-9 rounded-xl border text-rose-500 hover:bg-rose-50 hover:text-rose-600"
                                      title="Delete Receipt"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent className="rounded-3xl border-none shadow-2xl">
                                    <AlertDialogHeader>
                                      <AlertDialogTitle className="text-xl font-black">Archive Receipt #{r.receiptNo}?</AlertDialogTitle>
                                      <AlertDialogDescription className="font-medium text-sm text-slate-600">
                                        Permanently remove this payment record. The student's fee dues and ledger balance will automatically recalculate.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel className="rounded-2xl font-bold h-11 px-6">Keep Receipt</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={async () => {
                                          try {
                                            await deleteStudentReceipt(r.id);
                                            toast({
                                              title: 'Receipt Deleted 🟢',
                                              description: `Receipt #${r.receiptNo} has been removed and ledger updated.`,
                                            });
                                          } catch (err: any) {
                                            toast({
                                              variant: 'destructive',
                                              title: 'Delete Failed',
                                              description: err?.message || 'Could not delete receipt.',
                                            });
                                          }
                                        }}
                                        className="rounded-2xl font-black bg-rose-600 hover:bg-rose-700 text-white h-11 px-8 shadow-lg border-none"
                                      >
                                        Delete Record
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                  )}
                </CardContent>
              </Card>
          </div>

          {/* 4. ACADEMICS & STUDENT CREDENTIALS STUDIO */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="h-9 w-9 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-600/30">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  Academic Services & Credentials
                </h2>
                <p className="text-[11px] text-muted-foreground font-medium">
                  Class schedule, daily homework diary, digital ID badges, bus passes &amp; verified certificates
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {/* Timetable card */}
              <Link href="/dashboard/timetable?tab=class" className="block group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-blue-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="h-10 w-10 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-600">
                      <Calendar className="h-5 w-5" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-blue-600 transition-colors">
                      Class Timetable
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Daily lecture periods, timings, and faculty schedules.
                    </p>
                  </div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-blue-600">
                    <span>View Schedule</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </Card>
              </Link>

              {/* Digital Diary */}
              <Link href="/dashboard/digital-diary" className="block group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600">
                      <BookOpen className="h-5 w-5" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                      Digital Diary
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Daily homework, lectures covered &amp; project deadlines.
                    </p>
                  </div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-emerald-600">
                    <span>Check Homework</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </Card>
              </Link>

              {/* Student ID Card */}
              <Link href="/dashboard/id-cards" className="block group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="h-10 w-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-600">
                      <CreditCard className="h-5 w-5" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-indigo-600 transition-colors">
                      Student ID Card
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Digital QR-enabled identity badge &amp; emergency card.
                    </p>
                  </div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-indigo-600">
                    <span>Print Card</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </Card>
              </Link>

              {/* Bus Pass */}
              <Link href="/dashboard/bus-pass" className="block group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-amber-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600">
                      <Bus className="h-5 w-5" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-amber-600 transition-colors">
                      Transit Bus Pass
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Route allocation, stop location &amp; conductor transit QR.
                    </p>
                  </div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-amber-600">
                    <span>View Bus Pass</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </Card>
              </Link>

              {/* Attendance, assessments and learning resources */}
              <Link href="/dashboard/attendance" className="block group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-rose-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2"><div className="h-10 w-10 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-600"><Calendar className="h-5 w-5" /></div><h3 className="font-bold text-sm text-slate-900 dark:text-white">Attendance</h3><p className="text-xs text-muted-foreground">Review attendance and absence records.</p></div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-rose-600"><span>View Attendance</span><ChevronRight className="h-3.5 w-3.5" /></div>
                </Card>
              </Link>
              <Link href="/dashboard/student-ranking" className="block group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-amber-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2"><div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600"><Award className="h-5 w-5" /></div><h3 className="font-bold text-sm text-slate-900 dark:text-white">Academic Progress</h3><p className="text-xs text-muted-foreground">Explore available rankings and progress records.</p></div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-amber-600"><span>View Progress</span><ChevronRight className="h-3.5 w-3.5" /></div>
                </Card>
              </Link>
              {/* Certificates */}
              <Link href="/dashboard/certificates?tab=manage" className="block group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-purple-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="h-10 w-10 rounded-xl bg-purple-500/15 border border-purple-500/25 flex items-center justify-center text-purple-600">
                      <Award className="h-5 w-5" />
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-purple-600 transition-colors">
                      Certificates
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Bonafide, Character, and Transfer Certificate records.
                    </p>
                  </div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-purple-600">
                    <span>Download Docs</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </Card>
              </Link>
            </div>
          </div>

          {/* Student Feedback & Academic Grievance Portal */}
          <StudentGrievancePortal
            currentStudent={currentStudent}
            userEmail={user?.email || undefined}
            userUid={user?.uid || undefined}
          />

        </>
      )}

      {/* PRINT RECEIPT MODAL */}
      {selectedReceiptForPrint && currentStudent && (
        <PrintReceiptDialog
          open={isPrintDialogOpen}
          onOpenChange={setIsPrintDialogOpen}
          receipt={selectedReceiptForPrint}
          student={currentStudent}
          studentClass={studentClass}
        />
      )}

    </div>
  );
}
