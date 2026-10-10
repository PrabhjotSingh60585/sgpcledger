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
  Info
} from 'lucide-react';
import Link from 'next/link';
import { PrintReceiptDialog } from '@/components/fees/print-receipt-dialog';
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
  const { students, classFees, feeStructures, studentReceipts, transportRoutes } = useData();

  const [userProfile, setUserProfile] = useState<any>(null);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'overview' | 'fees' | 'receipts' | 'profile'>('overview');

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
    const matched = students.filter(s => {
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

          {/* 3. MAIN TABS INTERFACE */}
          <Tabs value={activeTab} onValueChange={(val: any) => setActiveTab(val)} className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
              <TabsList className="bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200 dark:border-slate-700 h-auto">
                <TabsTrigger value="overview" className="rounded-xl px-4 py-2 text-xs font-bold gap-2">
                  <Sparkles className="h-4 w-4" />
                  <span>Overview & Pay</span>
                </TabsTrigger>
                <TabsTrigger value="fees" className="rounded-xl px-4 py-2 text-xs font-bold gap-2">
                  <Wallet className="h-4 w-4" />
                  <span>Fee Structure</span>
                </TabsTrigger>
                <TabsTrigger value="receipts" className="rounded-xl px-4 py-2 text-xs font-bold gap-2">
                  <Receipt className="h-4 w-4" />
                  <span>Receipts ({currentStudentReceipts.length})</span>
                </TabsTrigger>
                <TabsTrigger value="profile" className="rounded-xl px-4 py-2 text-xs font-bold gap-2">
                  <User className="h-4 w-4" />
                  <span>Student Profile</span>
                </TabsTrigger>
              </TabsList>

              {/* Online Pay Shortcut */}
              <div className="flex items-center gap-2">
                <Button 
                  asChild
                  className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs h-9 px-4 gap-1.5 shadow-md shadow-blue-600/30"
                >
                  <Link href={`/pay/${currentStudent.id}`}>
                    <CreditCard className="h-3.5 w-3.5" />
                    <span>Pay Fee Gateway</span>
                  </Link>
                </Button>
              </div>
            </div>

            {/* TAB 1: OVERVIEW & PAY */}
            <TabsContent value="overview" className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Pay Fees Quick Box */}
                <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-gradient-to-br from-blue-50/70 via-white to-indigo-50/70 dark:from-slate-900 dark:to-slate-850 overflow-hidden lg:col-span-1">
                  <CardHeader className="p-6 md:p-8 pb-4">
                    <div className="h-10 w-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center mb-3 shadow-md shadow-blue-600/30">
                      <CreditCard className="h-5 w-5" />
                    </div>
                    <CardTitle className="text-xl font-black uppercase tracking-tight">
                      Instant Fee Payment
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Secure payment with UPI, QR Code, Net Banking, or Debit/Credit Cards.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="p-6 md:p-8 pt-0 space-y-5">
                    <div className="p-4 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm space-y-2">
                      <div className="flex justify-between items-center text-xs text-muted-foreground font-semibold">
                        <span>Current Due Balance</span>
                        <Badge variant="outline" className="border-rose-400/40 text-rose-500 font-bold text-[10px]">
                          Payable Now
                        </Badge>
                      </div>
                      <div className="text-3xl font-black text-slate-900 dark:text-white">
                        {currencyFormatter.format(feeFinancials.totalDues)}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Student: <span className="font-bold text-slate-700 dark:text-slate-300">{currentStudent.name}</span> ({currentStudent.admissionNo})
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <Button
                        asChild
                        className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-lg shadow-emerald-600/30 gap-2"
                      >
                        <Link href={`/pay/${currentStudent.id}`}>
                          <Sparkles className="h-4 w-4" />
                          <span>Proceed to Pay Online</span>
                          <ChevronRight className="h-4 w-4 ml-auto" />
                        </Link>
                      </Button>

                      <div className="flex items-center gap-2 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-[11px] text-blue-700 dark:text-blue-300">
                        <ShieldCheck className="h-4 w-4 shrink-0 text-blue-500" />
                        <span>Instant digital receipt generated immediately after payment confirmation.</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Recent Receipts & Activity */}
                <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden lg:col-span-2">
                  <CardHeader className="p-6 md:p-8 pb-4 flex flex-row items-center justify-between border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                        <Receipt className="h-5 w-5 text-blue-500" />
                        <span>Recent Payment Receipts</span>
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Official fee receipts issued for {currentStudent.name}.
                      </CardDescription>
                    </div>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => setActiveTab('receipts')}
                      className="rounded-xl text-xs font-bold"
                    >
                      View All
                    </Button>
                  </CardHeader>
                  <CardContent className="p-6 md:p-8 space-y-3">
                    {currentStudentReceipts.length === 0 ? (
                      <div className="p-8 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                        <Receipt className="h-8 w-8 mx-auto mb-2 opacity-40" />
                        <p className="text-xs font-bold">No payment receipts on record yet.</p>
                        <p className="text-[11px] text-slate-400 mt-1">Paid receipts will be instantly downloadable here.</p>
                      </div>
                    ) : (
                      currentStudentReceipts.slice(0, 4).map((r) => (
                        <div 
                          key={r.id} 
                          className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-600 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-black uppercase text-slate-900 dark:text-white">
                                Receipt #{r.receiptNo || 'N/A'}
                              </span>
                              <Badge className="text-[9px] uppercase px-2 py-0 font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-none">
                                {r.mode || 'Online'}
                              </Badge>
                            </div>
                            <p className="text-[11px] text-muted-foreground font-medium flex items-center gap-2">
                              <span>Date: {formatDateStr(r.receivedOn || r.transactionDate)}</span>
                              <span>•</span>
                              <span>Period: {r.period || 'General'}</span>
                            </p>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 border-t sm:border-0 pt-2 sm:pt-0">
                            <div className="text-left sm:text-right">
                              <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                                {currencyFormatter.format(Number(r.amount) || 0)}
                              </p>
                              <p className="text-[9px] text-slate-400 font-semibold">Verified Payment</p>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenPrint(r)}
                              className="rounded-xl h-8 px-3 text-xs font-bold gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-800 text-blue-600 dark:text-blue-400"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>Print / PDF</span>
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>

              </div>
            </TabsContent>

            {/* TAB 2: DETAILED FEE STRUCTURE BREAKDOWN */}
            <TabsContent value="fees" className="space-y-6">
              <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                        <Wallet className="h-5 w-5 text-blue-500" />
                        <span>Curriculum & Facility Fee Heads</span>
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Itemized breakdown for Class {currentStudent.className || currentStudent.classId} ({currentStudent.academicYear || '2026-27'}).
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="px-3 py-1 font-bold text-xs bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-300 border-blue-200">
                      Annual Structure: {currentStudent.studentType || 'General'}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-6 md:p-8 space-y-6">
                  {feeFinancials.headBreakdown.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                      <Info className="h-8 w-8 mx-auto mb-2 opacity-40 text-blue-500" />
                      <p className="text-xs font-bold">Standard fee structure being synchronized by administration.</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-2xl overflow-hidden">
                      <div className="bg-slate-50 dark:bg-slate-800/80 p-4 text-[10px] font-black uppercase tracking-wider text-slate-500 grid grid-cols-12 gap-2">
                        <div className="col-span-6 sm:col-span-5">Fee Head Name</div>
                        <div className="col-span-3 text-right">Standard Demand</div>
                        <div className="col-span-3 sm:col-span-2 text-right">Paid Amount</div>
                        <div className="hidden sm:block col-span-2 text-right">Status</div>
                      </div>

                      {feeFinancials.headBreakdown.map((head, idx) => {
                        const balance = Math.max(0, head.due - head.paid);
                        const isCleared = balance === 0 && head.due > 0;
                        return (
                          <div key={idx} className="p-4 grid grid-cols-12 gap-2 items-center text-xs hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                            <div className="col-span-6 sm:col-span-5 font-bold text-slate-900 dark:text-white">
                              {head.name}
                            </div>
                            <div className="col-span-3 text-right font-semibold text-slate-600 dark:text-slate-300">
                              {currencyFormatter.format(head.due)}
                            </div>
                            <div className="col-span-3 sm:col-span-2 text-right font-bold text-emerald-600 dark:text-emerald-400">
                              {currencyFormatter.format(head.paid)}
                            </div>
                            <div className="hidden sm:block col-span-2 text-right">
                              {isCleared ? (
                                <Badge className="text-[9px] bg-emerald-500/15 text-emerald-600 border-none font-bold">
                                  Settled
                                </Badge>
                              ) : balance > 0 ? (
                                <Badge variant="outline" className="text-[9px] border-amber-500/30 text-amber-600 dark:text-amber-400 font-bold">
                                  ₹{balance} due
                                </Badge>
                              ) : (
                                <span className="text-[10px] text-slate-400">—</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Summary Footer */}
                  <div className="p-5 rounded-2xl bg-gradient-to-r from-slate-50 to-blue-50/50 dark:from-slate-850 dark:to-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="text-sm font-black text-slate-900 dark:text-white">
                        Outstanding Fee Total: <span className="text-rose-600 dark:text-rose-400">{currencyFormatter.format(feeFinancials.totalDues)}</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Includes tuition, examinations, laboratory facilities, and optional transport fees.
                      </p>
                    </div>
                    <Button 
                      asChild 
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-10 px-5 gap-2 shadow-md shadow-emerald-600/30"
                    >
                      <Link href={`/pay/${currentStudent.id}`}>
                        <CreditCard className="h-4 w-4" />
                        <span>Pay Online Now</span>
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB 3: ALL RECEIPTS & PRINT */}
            <TabsContent value="receipts" className="space-y-6">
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
                  {currentStudentReceipts
                    .filter(r => !searchTerm || r.receiptNo?.toLowerCase().includes(searchTerm.toLowerCase()) || r.mode?.toLowerCase().includes(searchTerm.toLowerCase()))
                    .length === 0 ? (
                    <div className="p-12 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                      <Receipt className="h-10 w-10 mx-auto mb-2 opacity-30 text-blue-500" />
                      <p className="text-sm font-bold">No receipts match your search criteria.</p>
                      <p className="text-xs text-slate-400 mt-1">Once payments are recorded, receipts are preserved permanently.</p>
                    </div>
                  ) : (
                    currentStudentReceipts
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

                            <Button
                              onClick={() => handleOpenPrint(r)}
                              className="rounded-xl h-9 px-4 text-xs font-bold gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-600/30"
                            >
                              <Printer className="h-4 w-4" />
                              <span>View & Print</span>
                            </Button>
                          </div>
                        </div>
                      ))
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB 4: STUDENT PROFILE & CONTACT DETAILS */}
            <TabsContent value="profile" className="space-y-6">
              <Card className="rounded-[2.5rem] border-slate-200 dark:border-slate-800 shadow-xl bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="p-6 md:p-8 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <CardTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                    <User className="h-5 w-5 text-blue-500" />
                    <span>Registered Student & Guardian Profile</span>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Information recorded with the institution registrar.
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-6 md:p-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    
                    {/* Student Info Box */}
                    <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 space-y-3">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 border-b pb-2 flex items-center gap-2">
                        <GraduationCap className="h-4 w-4 text-blue-500" />
                        <span>Academic Registration</span>
                      </h4>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                          <span className="text-muted-foreground">Full Name:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{currentStudent.name}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                          <span className="text-muted-foreground">Admission Number:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{currentStudent.admissionNo}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                          <span className="text-muted-foreground">Class & Section:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{currentStudent.className || currentStudent.classId} {currentStudent.section}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                          <span className="text-muted-foreground">Roll Number:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{currentStudent.rollNo || 'Not Assigned'}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                          <span className="text-muted-foreground">Academic Year:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{currentStudent.academicYear || '2026-2027'}</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-muted-foreground">Date of Birth:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{formatDateStr(currentStudent.dateOfBirth)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Guardian & Contact Box */}
                    <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700 space-y-3">
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 border-b pb-2 flex items-center gap-2">
                        <Users className="h-4 w-4 text-emerald-500" />
                        <span>Guardian & Communication</span>
                      </h4>
                      <div className="space-y-2 text-xs">
                        <div className="flex justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                          <span className="text-muted-foreground">Father's Name:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{currentStudent.fatherName || '—'}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                          <span className="text-muted-foreground">Mother's Name:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{currentStudent.motherName || '—'}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                          <span className="text-muted-foreground">Guardian Phone:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{currentStudent.fatherPhone || currentStudent.parentPhone || currentStudent.phoneNumber || '—'}</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-200/50 dark:border-slate-700/50">
                          <span className="text-muted-foreground">Guardian Email:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{currentStudent.fatherEmail || currentStudent.parentEmail || user?.email || '—'}</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-muted-foreground">Residential Address:</span>
                          <span className="font-bold text-slate-900 dark:text-white text-right max-w-[200px] truncate">{currentStudent.address || 'On File'}</span>
                        </div>
                      </div>
                    </div>

                  </div>
                </CardContent>
              </Card>
            </TabsContent>

          </Tabs>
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
