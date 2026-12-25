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
import { calculateStudentFeeSummary } from '@/lib/fee-calculation';
import { inrRoundedFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


export default function StudentParentPortalPage() {
  const { user, loading: userLoading } = useUser();
  const { students, classFees, feeStructures, feeDiscounts, studentReceipts, transportRoutes, deleteStudentReceipt, currentUserRole } = useData();
  const { toast } = useToast();

  const [userProfile, setUserProfile] = useState<any>(null);
  const [portalPassword, setPortalPassword] = useState('');
  const [portalPasswordConfirm, setPortalPasswordConfirm] = useState('');
  const [isSavingPortalPassword, setIsSavingPortalPassword] = useState(false);
  const [showPortalPasswordSetup, setShowPortalPasswordSetup] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'overview' | 'history' | 'academic'>('overview');
  const [activeService, setActiveService] = useState<'timetable' | 'diary' | 'id_card' | 'bus_pass' | 'attendance' | 'learning' | 'academic' | null>(null);
  const [serviceRefreshKey, setServiceRefreshKey] = useState(0);
  const [studentServiceData, setStudentServiceData] = useState<{ loading: boolean; error: string; records: any[] }>({ loading: false, error: '', records: [] });
  const servicePanelRef = React.useRef<HTMLDivElement | null>(null);
  const [academicRecords, setAcademicRecords] = useState<{ results: any[]; progression: any[]; loading: boolean; error: string }>({ results: [], progression: [], loading: false, error: '' });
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
    } catch (error: unknown) {
      toast({ variant: 'destructive', title: 'Password not saved', description: (error instanceof Error ? error.message : String(error)) || 'Please try again.' });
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
        const cleanUserPhone = userPhone.replace(/\D/g, '');
        const cleanFatherPhone = (s.fatherPhone || '').replace(/\D/g, '');
        const cleanParentPhone = (s.parentPhone || '').replace(/\D/g, '');
        const cleanContact = (s.phoneNumber || s.contactNumber || '').replace(/\D/g, '');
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

  useEffect(() => {
    let cancelled = false;
    const loadAcademicRecords = async () => {
      if (activeTab !== 'academic' || !user || !currentStudent) return;
      setAcademicRecords(previous => ({ ...previous, loading: true, error: '' }));
      try {
        const token = await user.getIdToken();
        const response = await fetch('/api/auth/student-access', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'student-academic-history', studentId: currentStudent.id }), cache: 'no-store',
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.success) throw new Error(payload.error || 'Unable to load academic history.');
        if (!cancelled) setAcademicRecords({ results: payload.results || [], progression: payload.progression || [], loading: false, error: '' });
      } catch (error: unknown) {
        if (!cancelled) setAcademicRecords(previous => ({ ...previous, loading: false, error: (error instanceof Error ? error.message : String(error)) || 'Academic history is unavailable.' }));
      }
    };
    loadAcademicRecords();
    return () => { cancelled = true; };
  }, [activeTab, user, currentStudent?.id]);

  useEffect(() => {
    let cancelled = false;
    const loadService = async () => {
      if (!activeService || !currentStudent || !user) return;
      setStudentServiceData({ loading: true, error: '', records: [] });
      try {
        const token = await user.getIdToken();
        const request = async (url: string) => {
          const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok || !payload.success) throw new Error(payload.error || 'Unable to load this student service.');
          return payload.records || [];
        };
        let records: any[] = [];
        if (activeService === 'diary') {
          records = await request(`/api/academics/workflow?module=diary&studentId=${encodeURIComponent(currentStudent.id)}`);
        } else if (activeService === 'learning') {
          const [assignments, materials] = await Promise.all([
            request(`/api/academics/workflow?module=assignments&studentId=${encodeURIComponent(currentStudent.id)}`),
            request(`/api/academics/workflow?module=materials&studentId=${encodeURIComponent(currentStudent.id)}`),
          ]);
          records = [...assignments.map((item: any) => ({ ...item, _kind: 'assignment' })), ...materials.map((item: any) => ({ ...item, _kind: 'material' }))];
        } else if (activeService === 'academic') {
          setActiveService(null);
          setActiveTab('academic');
          return;
        } else {
          const response = await fetch('/api/auth/student-access', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ action: 'student-dashboard-service', service: activeService, studentId: currentStudent.id }),
            cache: 'no-store',
          });
          const payload = await response.json().catch(() => ({}));
          if (!response.ok || !payload.success) throw new Error(payload.error || 'Unable to load this student service.');
          records = payload.records || [];
        }
        if (!cancelled) setStudentServiceData({ loading: false, error: '', records });
      } catch (error: unknown) {
        if (!cancelled) setStudentServiceData({ loading: false, error: (error instanceof Error ? error.message : String(error)) || 'Unable to load this student service.', records: [] });
      }
    };
    loadService();
    return () => { cancelled = true; };
  }, [activeService, currentStudent?.id, user, serviceRefreshKey]);

  useEffect(() => {
    if (activeService && activeService !== 'academic') {
      servicePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeService]);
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
  const filteredReceipts = useMemo(() => receiptsInDateRange.filter((receipt) =>
    !searchTerm ||
    receipt.receiptNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    receipt.mode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    receipt.referenceNo?.toLowerCase().includes(searchTerm.toLowerCase())
  ), [receiptsInDateRange, searchTerm]);

  const receiptsGroupedByMonth = useMemo(() => {
    const groups = new Map<string, { label: string; receipts: StudentReceipt[]; total: number }>();
    filteredReceipts.forEach((receipt) => {
      const rawDate = receipt.receivedOn || receipt.transactionDate || '';
      const parsed = rawDate ? new Date(rawDate) : null;
      const validDate = parsed && !Number.isNaN(parsed.getTime());
      const key = validDate ? format(parsed as Date, 'yyyy-MM') : 'undated';
      const label = validDate ? format(parsed as Date, 'MMMM yyyy') : 'Date not recorded';
      const group = groups.get(key) || { label, receipts: [], total: 0 };
      group.receipts.push(receipt);
      group.total += Number(receipt.amount) || 0;
      groups.set(key, group);
    });
    return Array.from(groups.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredReceipts]);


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

    const feeSummary = calculateStudentFeeSummary({
      student: currentStudent,
      studentReceipts: currentStudentReceipts,
      feeStructures: feeStructures || [],
      feeDiscounts: feeDiscounts || [],
    });

    // Transport calculation
    let transportMonthly = Number(currentStudent.transportFare) || 0;
    if (!transportMonthly && currentStudent.transportRouteId && transportRoutes) {
      const route = transportRoutes.find(r => r.id === currentStudent.transportRouteId);
      if (route) {
        transportMonthly = currentStudent.transportTripType === 'One Side' ? route.fareOneSide : route.fareTwoSide;
      }
    }
    return {
      totalDemand: Math.max(0, feeSummary.grossDues - feeSummary.approvedDiscount + feeSummary.effectiveFine),
      totalPaid: feeSummary.paidAmount,
      totalDues: feeSummary.netOutstanding,
      headBreakdown: feeSummary.heads.map((head) => ({
        name: head.headName,
        due: head.dueAmount,
        paid: head.paidAmount,
      })),
      transportFare: transportMonthly
    };
  }, [currentStudent, currentStudentReceipts, feeStructures, feeDiscounts, transportRoutes]);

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
                  <span>SGPC Ledger Parent & Student Portal</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white mt-1">
                  Family Educational Hub
                </h2>
              </div>
            </div>

            {/* Quick Sibling / Student Switcher with Class Filter & Duplicate-Name Disambiguation */}
            {myStudents.length > 1 && (() => {
              const getStudentClassName = (s: Student) =>
                s.className || classFees.find(cf => cf.id === s.classId)?.name || 'Class not assigned';

              const availableClasses = Array.from(new Set(myStudents.map(getStudentClassName))).sort();
              const visibleStudents = selectedClassFilter === 'ALL'
                ? myStudents
                : myStudents.filter(s => getStudentClassName(s) === selectedClassFilter);

              const nameCounts = new Map<string, number>();
              for (const s of myStudents) {
                const k = String(s.name || '').trim().toLowerCase();
                if (k) nameCounts.set(k, (nameCounts.get(k) || 0) + 1);
              }

              const getDuplicateHint = (s: Student) => {
                const isDup = (nameCounts.get(String(s.name || '').trim().toLowerCase()) || 0) > 1;
                if (!isDup) return '';
                if (s.fatherName) return `S/O ${s.fatherName}`;
                if (s.rollNo) return `Roll #${s.rollNo}`;
                if (s.admissionNo) return `Adm #${s.admissionNo}`;
                const digits = String((s as any).phone || (s as any).mobileNumber || '').replace(/\D/g, '');
                if (digits.length >= 4) return `••${digits.slice(-4)}`;
                return '';
              };

              return (
                <div className="flex flex-col gap-2 bg-white/5 backdrop-blur-md p-2.5 rounded-2xl border border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <span className="text-[11px] font-black uppercase tracking-wider text-blue-200 flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-blue-400" />
                      Students ({visibleStudents.length}{selectedClassFilter !== 'ALL' ? ` of ${myStudents.length}` : ''}):
                    </span>
                    {availableClasses.length > 1 && (
                      <select
                        value={selectedClassFilter}
                        onChange={(e) => setSelectedClassFilter(e.target.value)}
                        aria-label="Filter students by class"
                        className="h-7 rounded-lg bg-slate-900/90 border border-white/20 px-2 text-[11px] font-bold text-white outline-none focus:border-blue-400"
                      >
                        <option value="ALL">All Classes ({myStudents.length})</option>
                        {availableClasses.map((cls) => (
                          <option key={cls} value={cls}>{cls}</option>
                        ))}
                      </select>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {visibleStudents.map(s => {
                      const isSelected = s.id === currentStudent?.id;
                      const dupHint = getDuplicateHint(s);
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
                          <User className="h-3 w-3 shrink-0" />
                          <span>{s.name}</span>
                          {dupHint && (
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-200">
                              {dupHint}
                            </span>
                          )}
                          <span className="text-[9px] opacity-75">({getStudentClassName(s)})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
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
                  onClick={() => setActiveTab('history')}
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

          <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2">
            <Button variant={activeTab === 'overview' ? 'default' : 'outline'} onClick={() => setActiveTab('overview')} className="rounded-xl gap-2"><Wallet className="h-4 w-4" /> Fee Overview</Button>
            <Button variant={activeTab === 'history' ? 'default' : 'outline'} onClick={() => setActiveTab('history')} className="rounded-xl gap-2"><Receipt className="h-4 w-4" /> Payment History ({currentStudentReceipts.length})</Button>
            <Button variant={activeTab === 'academic' ? 'default' : 'outline'} onClick={() => setActiveTab('academic')} className="rounded-xl gap-2"><BookOpen className="h-4 w-4" /> Academic History</Button>
          </div>
          {activeTab === 'overview' ? (
            <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div><CardTitle className="text-base">Fee Overview</CardTitle><CardDescription className="mt-1">Review outstanding dues and total payments. Open Payment History to view receipts grouped by month.</CardDescription></div>
                <Button onClick={() => setActiveTab('history')} variant="outline" className="rounded-xl gap-2"><Receipt className="h-4 w-4" /> View Payment History</Button>
              </CardContent>
            </Card>
          ) : activeTab === 'academic' ? (
            <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><BookOpen className="h-5 w-5 text-indigo-600"/> Academic History</CardTitle><CardDescription>Official published examination results and approved class progression for {currentStudent?.name || 'the selected student'}.</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                {academicRecords.loading && <p className="text-sm text-muted-foreground">Loading verified academic records…</p>}
                {academicRecords.error && <div role="alert" className="rounded-lg border border-red-300 p-3 text-sm text-red-700">{academicRecords.error}</div>}
                {!academicRecords.loading && !academicRecords.error && <>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Published assessments</p><p className="text-2xl font-black">{academicRecords.results.length}</p></div>
                    <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Academic progressions</p><p className="text-2xl font-black">{academicRecords.progression.length}</p></div>
                    <div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Current class</p><p className="text-lg font-black">{currentStudent?.className || currentStudent?.currentClass || '—'} {currentStudent?.section || ''}</p></div>
                  </div>
                  <div className="space-y-2"><h3 className="text-sm font-bold">Published examination results</h3>
                    {academicRecords.results.map((item:any)=><div key={item.id} className="rounded-xl border p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><b className="text-sm">{item.examName}</b><p className="text-xs text-muted-foreground">{item.academicYear} · {item.className} · {item.subject}</p></div><Badge variant={item.gradeStatus === 'Pass' ? 'default' : 'secondary'}>{item.gradeStatus || item.attendanceStatus}</Badge></div><p className="mt-2 text-sm font-semibold">{item.attendanceStatus === 'Present' ? (item.marks ?? '—') + ' marks' : item.attendanceStatus}</p></div>)}
                    {!academicRecords.results.length && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No published examination results are available yet.</p>}
                  </div>
                  <div className="space-y-2 border-t pt-4"><h3 className="text-sm font-bold">Class progression</h3>
                    {academicRecords.progression.map((item:any)=><div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm"><span className="font-semibold">{item.fromClass} <span className="text-muted-foreground">→</span> {item.toClass}</span><span className="text-xs text-muted-foreground">{item.academicYear} · {item.eventType}</span></div>)}
                    {!academicRecords.progression.length && <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No approved class progression records are available yet.</p>}
                  </div>
                </>}
              </CardContent>
            </Card>
          ) : (
            <>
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
                <CardContent className="p-4 md:p-6 space-y-3">
                  {receiptsGroupedByMonth.length === 0 ? (
                    <div className="p-12 text-center text-muted-foreground rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-dashed">
                      <Receipt className="h-10 w-10 mx-auto mb-2 opacity-30 text-blue-500" />
                      <p className="text-sm font-bold">No payments found for this period.</p>
                      <p className="text-xs text-slate-400 mt-1">Verified payments and issued receipts will appear here.</p>
                    </div>
                  ) : receiptsGroupedByMonth.map(([monthKey, group], index) => (
                    <details key={monthKey} open={index === 0} className="group rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                      <summary className="list-none cursor-pointer p-4 bg-slate-50 dark:bg-slate-800/70 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3"><Calendar className="h-5 w-5 text-blue-600" /><div><p className="font-black text-sm text-slate-900 dark:text-white">{group.label}</p><p className="text-xs text-muted-foreground">{group.receipts.length} payment(s) · Tap to expand or collapse</p></div></div>
                        <div className="text-right"><p className="font-black text-emerald-600 dark:text-emerald-400">{currencyFormatter.format(group.total)}</p><p className="text-[10px] text-muted-foreground">Monthly total</p></div>
                      </summary>
                      <div className="p-3 space-y-3">
                        {group.receipts.map((r) => (
                          <div key={r.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-black text-slate-900 dark:text-white">Receipt #{r.receiptNo || 'Pending'}</span><Badge className="text-[10px] uppercase font-bold bg-emerald-500/15 text-emerald-600 border-none">{r.mode || 'Online'}</Badge>{r.referenceNo && <Badge variant="outline" className="text-[9px]">Ref: {r.referenceNo}</Badge>}</div>
                              <p className="text-xs text-muted-foreground">Paid on <b>{formatDateStr(r.receivedOn || r.transactionDate)}</b> · Period: <b>{r.period || 'General'}</b></p>
                              {r.narration && <p className="text-xs text-muted-foreground italic">{r.narration}</p>}
                            </div>
                            <div className="flex items-center justify-between sm:justify-end gap-3"><div className="text-right"><p className="font-black text-emerald-600 dark:text-emerald-400">{currencyFormatter.format(Number(r.amount) || 0)}</p><p className="text-[10px] text-emerald-600 flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Recorded</p></div><Button onClick={() => handleOpenPrint(r)} className="rounded-xl h-9 px-3 text-xs font-bold gap-2 bg-blue-600 hover:bg-blue-700 text-white"><Printer className="h-4 w-4" /><span>View & Print</span></Button></div>
                          </div>
                        ))}
                      </div>
                    </details>
                  ))}
                </CardContent>
              </Card>
          </div>
            </>
          )}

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
                  Class schedule, daily homework, digital ID badges, bus passes, attendance and learning resources
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {/* Timetable card */}
              <Link href="/dashboard/timetable?tab=class" onClick={(event) => { event.preventDefault(); setActiveService('timetable'); }} className="block group">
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
              <Link href="/dashboard/digital-diary" onClick={(event) => { event.preventDefault(); setActiveService('diary'); }} className="block group">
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
              <Link href="/dashboard/id-cards" onClick={(event) => { event.preventDefault(); setActiveService('id_card'); }} className="block group">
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
              <Link href="/dashboard/bus-pass" onClick={(event) => { event.preventDefault(); setActiveService('bus_pass'); }} className="block group">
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
              <Link href="/dashboard/attendance" onClick={(event) => { event.preventDefault(); setActiveService('attendance'); }} className="block group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-rose-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2"><div className="h-10 w-10 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-600"><Calendar className="h-5 w-5" /></div><h3 className="font-bold text-sm text-slate-900 dark:text-white">Attendance</h3><p className="text-xs text-muted-foreground">Review attendance and absence records.</p></div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-rose-600"><span>View Attendance</span><ChevronRight className="h-3.5 w-3.5" /></div>
                </Card>
              </Link>
              <Link href="/dashboard/e-learning" onClick={(event) => { event.preventDefault(); setActiveService('learning'); }} className="block group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-cyan-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2"><div className="h-10 w-10 rounded-xl bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center text-cyan-600"><BookOpen className="h-5 w-5" /></div><h3 className="font-bold text-sm text-slate-900 dark:text-white">E-learning Resources</h3><p className="text-xs text-muted-foreground">Open published class materials and assignments.</p></div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-cyan-600"><span>View Learning Work</span><ChevronRight className="h-3.5 w-3.5" /></div>
                </Card>
              </Link>
              <Link href="/dashboard/student-ranking" onClick={(event) => { event.preventDefault(); setActiveService('academic'); }} className="block group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-amber-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2"><div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center text-amber-600"><Award className="h-5 w-5" /></div><h3 className="font-bold text-sm text-slate-900 dark:text-white">Academic Progress</h3><p className="text-xs text-muted-foreground">Explore available rankings and progress records.</p></div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-amber-600"><span>View Progress</span><ChevronRight className="h-3.5 w-3.5" /></div>
                </Card>
              </Link>
              <button type="button" onClick={() => { setActiveService(null); setActiveTab('academic'); }} className="block w-full text-left group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-indigo-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2"><div className="h-10 w-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-600"><BookOpen className="h-5 w-5" /></div><h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-indigo-600 transition-colors">Class Academics</h3><p className="text-xs text-muted-foreground">View published subject results, assessments and class progression.</p></div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-indigo-600"><span>View Class Academics</span><ChevronRight className="h-3.5 w-3.5" /></div>
                </Card>
              </button>
              <button type="button" onClick={() => { setActiveService(null); setActiveTab('history'); }} className="block w-full text-left group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-emerald-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2"><div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-600"><Receipt className="h-5 w-5" /></div><h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">Fee Receipts &amp; History</h3><p className="text-xs text-muted-foreground">Review verified payments, filter dates, and reprint receipts.</p></div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-emerald-600"><span>Open Receipts</span><ChevronRight className="h-3.5 w-3.5" /></div>
                </Card>
              </button>
              <button type="button" onClick={exportFeeReport} className="block w-full text-left group">
                <Card className="rounded-2xl border-slate-200 dark:border-slate-800 hover:border-teal-500/50 shadow-sm hover:shadow-md transition-all p-4 bg-white dark:bg-slate-900 h-full flex flex-col justify-between">
                  <div className="space-y-2"><div className="h-10 w-10 rounded-xl bg-teal-500/15 border border-teal-500/25 flex items-center justify-center text-teal-600"><Download className="h-5 w-5" /></div><h3 className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-teal-600 transition-colors">Download Fee Statement</h3><p className="text-xs text-muted-foreground">Export your complete fee receipt history as CSV.</p></div>
                  <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-teal-600"><span>Export CSV</span><ChevronRight className="h-3.5 w-3.5" /></div>
                </Card>
              </button>
            </div>
            {/* Quick Student Profile Summary Card */}
            <Card className="rounded-2xl border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-bold">Student Profile Summary</h3>
                </div>
                <Badge variant="outline" className="text-[10px]">
                  <ShieldCheck className="mr-1 h-3 w-3 text-emerald-600" /> Verified School Record
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-3 text-xs sm:grid-cols-4">
                <div><p className="text-[10px] font-bold uppercase text-muted-foreground">Admission No.</p><p className="mt-0.5 font-mono font-bold">{currentStudent.admissionNo || '—'}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-muted-foreground">Class &amp; Section</p><p className="mt-0.5 font-bold">{currentStudent.className || currentStudent.currentClass || '—'} {currentStudent.section || ''}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-muted-foreground">Father / Guardian</p><p className="mt-0.5 font-bold">{currentStudent.fatherName || '—'}</p></div>
                <div><p className="text-[10px] font-bold uppercase text-muted-foreground">Transport</p><p className="mt-0.5 font-bold">{currentStudent.transportEnrolled || currentStudent.transportRouteId ? 'Enrolled' : 'Not Assigned'}</p></div>
              </div>
            </Card>
            {activeService && activeService !== 'academic' && (
              <div ref={servicePanelRef} className="scroll-mt-6">
              <Card className="rounded-2xl border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between gap-3 border-b bg-indigo-50/70 dark:bg-indigo-950/30">
                  <div>
                    <CardTitle className="text-base">{{ timetable: 'Class Timetable', diary: 'Digital Diary & Homework', id_card: 'Student ID Card', bus_pass: 'Transit Bus Pass', attendance: 'Attendance', learning: 'E-learning Resources' }[activeService]}</CardTitle>
                    <CardDescription>Student records for {currentStudent.name} · {currentStudent.className || currentStudent.currentClass || 'Class not assigned'} {currentStudent.section || ''}</CardDescription>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button variant="outline" size="sm" onClick={() => setServiceRefreshKey((key) => key + 1)} disabled={studentServiceData.loading}>
                      {studentServiceData.loading ? 'Loading…' : 'Refresh'}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setActiveService(null)}>Close</Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 p-4 md:p-6">
                  {studentServiceData.loading && <p className="text-sm text-muted-foreground">Loading your records…</p>}
                  {studentServiceData.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{studentServiceData.error}</p>}
                  {!studentServiceData.loading && !studentServiceData.error && studentServiceData.records.length === 0 && (
                    <div className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
                      {activeService === 'bus_pass' && (currentStudent.transportEnrolled || currentStudent.transportRouteId) ? (
                        <div className="space-y-1 text-slate-700 dark:text-slate-200">
                          <p className="font-bold">Transport is assigned to your account.</p>
                          <p>Route: {transportRoutes.find((route) => route.id === currentStudent.transportRouteId)?.routeName || currentStudent.transportRouteId || 'Assigned'}</p>
                          <p>Trip: {currentStudent.transportTripType || 'As assigned'} · Monthly fare: {currencyFormatter.format(feeFinancials.transportFare)}</p>
                        </div>
                      ) : 'No published records are available for this service yet.'}
                    </div>
                  )}
                  {!studentServiceData.loading && !studentServiceData.error && studentServiceData.records.map((record: any, index: number) => (
                    <div key={record.id || `${activeService}-${index}`} className="rounded-xl border p-3">
                      {activeService === 'timetable' ? (
                        <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">{record.day || record.weekday || 'Class'} · {record.periodName || `Period ${record.periodNumber || index + 1}`}</p><p className="text-sm text-muted-foreground">{record.subject || 'Subject not set'}{record.teacherName ? ` · ${record.teacherName}` : ''}{record.roomNumber ? ` · Room ${record.roomNumber}` : ''}</p></div><Badge variant="outline">{record.startTime || '—'}–{record.endTime || '—'}</Badge></div>
                      ) : activeService === 'attendance' ? (
                        <div className="flex flex-wrap justify-between gap-2"><div><p className="font-bold">{formatDateStr(record.date || record.attendanceDate || record.createdAt)}</p><p className="text-sm text-muted-foreground">{record.remarks || record.note || ''}</p></div><Badge>{record.status || record.attendanceStatus || 'Recorded'}</Badge></div>
                      ) : activeService === 'diary' ? (
                        <div><div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{record.subject || 'Class update'} · {record.date || ''}</p><Badge variant="outline">{record.class || record.className || ''}</Badge></div><p className="mt-2 text-sm">{record.topicCovered || record.description || ''}</p><p className="mt-1 text-sm text-muted-foreground"><b>Homework:</b> {record.homeworkAssigned || 'No homework assigned'}</p></div>
                      ) : activeService === 'learning' ? (
                        <div><div className="flex flex-wrap justify-between gap-2"><p className="font-bold">{record.title || record.name || record.chapterTitle || (record._kind === 'material' ? 'Learning material' : 'Assignment')}</p><Badge variant="outline">{record._kind === 'material' ? 'Material' : 'Assignment'}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{record.instructions || record.description || record.subjectName || ''}</p>{record.dueAt && <p className="mt-2 text-xs">Due {formatDateStr(record.dueAt)}</p>}{record.url && <a className="mt-2 inline-flex text-sm font-semibold text-indigo-600 underline" href={record.url} target="_blank" rel="noreferrer">Open learning resource</a>}</div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-bold">{record.cardType || record.passType || record.title || (activeService === 'bus_pass' ? 'Student Bus Pass' : 'Student ID Card')}</p><p className="text-sm text-muted-foreground">{record.cardNumber || record.passNumber || record.routeName || record.issuedAt || record.createdAt || ''}</p></div>{(record.url || record.fileUrl || record.downloadUrl) && <Button asChild size="sm" variant="outline"><a href={record.url || record.fileUrl || record.downloadUrl} target="_blank" rel="noreferrer"><Download className="mr-2 h-4 w-4" />Open / Download</a></Button>}</div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
              </div>
            )}
          </div>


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
