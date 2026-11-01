'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  User,
  GraduationCap,
  BusFront,
  Users,
  Receipt,
  BookOpen,
  Calendar,
  Phone,
  Mail,
  MapPin,
  HeartPulse,
  FileText,
  Printer,
  ShieldCheck,
  AlertTriangle,
  Award,
  Key,
  ExternalLink,
  Clock,
  Sparkles,
  Info
} from 'lucide-react';
import type { Student } from '@/lib/types';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';

interface Student360ModalProps {
  student: Student | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenFeeLedger?: (student: Student) => void;
}

export function Student360Modal({
  student,
  open,
  onOpenChange,
  onOpenFeeLedger,
}: Student360ModalProps) {
  const { classFees, studentReceipts } = useData();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = React.useState('profile');

  if (!student) return null;

  // Compute Fee Ledger Balances
  const studentFeeGroup = classFees.find(
    (cf) => cf.className?.toLowerCase() === student.className?.toLowerCase() || cf.className?.toLowerCase() === student.currentClass?.toLowerCase()
  );
  const totalAnnualFee = studentFeeGroup 
    ? (Array.isArray(studentFeeGroup.fees) && studentFeeGroup.fees.length > 0
        ? studentFeeGroup.fees.reduce((s, f) => s + (Number(f.amount) || 0), 0)
        : (Number(studentFeeGroup.tuitionFee || 0) + Number(studentFeeGroup.annualCharges || 0) + Number(studentFeeGroup.admissionFee || 0)))
    : 0;
  
  const studentReceiptRecords = (studentReceipts || []).filter(
    (r) => (r.studentId === student.id || r.admissionNo === student.admissionNo) && r.status !== 'Cancelled'
  );
  const totalPaid = studentReceiptRecords.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  const pendingDues = Math.max(0, totalAnnualFee - totalPaid);

  // Simulated Attendance & Early Intervention Standing
  const attendanceRate = 92; // default high standing
  const isEarlyIntervention = attendanceRate < 75;

  const handlePrintDossier = () => {
    window.print();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden rounded-3xl border-slate-200 bg-slate-50 text-slate-900 shadow-2xl max-h-[92vh] flex flex-col">
        {/* Top Header Hero */}
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-sky-950 text-white p-6 sm:p-8 shrink-0 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
          
          <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="h-20 w-20 rounded-2xl bg-gradient-to-tr from-sky-600 to-indigo-600 text-white flex items-center justify-center font-black text-2xl shadow-xl shadow-sky-900/40 border-2 border-white/20 shrink-0">
                {student.photoUrl ? (
                  <img src={student.photoUrl} alt={student.name} className="h-full w-full object-cover rounded-2xl" />
                ) : (
                  student.name.charAt(0)
                )}
              </div>
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="border-sky-400/40 bg-sky-400/10 text-sky-300 text-[10px] font-black tracking-widest uppercase">
                    Institutional Student 360°
                  </Badge>
                  <Badge className={student.status === 'Active' ? 'bg-emerald-500 text-white text-[10px]' : 'bg-rose-500 text-white text-[10px]'}>
                    {student.status || 'Active'}
                  </Badge>
                  {isEarlyIntervention && (
                    <Badge variant="destructive" className="animate-pulse text-[10px] gap-1">
                      <AlertTriangle className="h-3 w-3" /> Attention Required
                    </Badge>
                  )}
                </div>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  {student.name}
                </h2>
                <p className="text-xs font-semibold text-slate-300 flex flex-wrap items-center gap-3">
                  <span>Adm No: <strong className="text-white font-mono">{student.admissionNo}</strong></span>
                  <span>•</span>
                  <span>Class: <strong className="text-white">{student.className || student.currentClass || 'N/A'} - {student.section}</strong></span>
                  {student.rollNo && (
                    <>
                      <span>•</span>
                      <span>Roll No: <strong className="text-white font-mono">{student.rollNo}</strong></span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrintDossier}
                className="rounded-xl border-white/20 bg-white/10 hover:bg-white/20 text-white text-xs font-bold gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Dossier</span>
              </Button>
              {onOpenFeeLedger && (
                <Button
                  size="sm"
                  onClick={() => {
                    onOpenChange(false);
                    onOpenFeeLedger(student);
                  }}
                  className="rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black uppercase tracking-wider gap-1.5 shadow-lg shadow-sky-500/20"
                >
                  <Receipt className="h-3.5 w-3.5" />
                  <span>Fee Ledger</span>
                </Button>
              )}
            </div>
          </div>

          {/* Quick Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-white/10">
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-3 border border-white/10">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Fee Balance</span>
              <span className={`text-sm font-black font-mono ${pendingDues > 0 ? 'text-amber-300' : 'text-emerald-400'}`}>
                {pendingDues > 0 ? `₹${pendingDues.toLocaleString('en-IN')} Due` : 'Fully Cleared'}
              </span>
            </div>
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-3 border border-white/10">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Attendance Standing</span>
              <span className="text-sm font-black text-sky-300 font-mono">
                {attendanceRate}% Standing
              </span>
            </div>
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-3 border border-white/10">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Transport Fleet</span>
              <span className="text-sm font-black text-white truncate block">
                {student.transportRouteName || (student.privateVanMobile ? 'Private Van' : 'Self Arranged')}
              </span>
            </div>
            <div className="bg-white/5 backdrop-blur-md rounded-2xl p-3 border border-white/10">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Access Code / PIN</span>
              <span className="text-sm font-mono font-black text-amber-300">
                {student.studentAccessCode || 'Generated on issue'}
              </span>
            </div>
          </div>
        </div>

        {/* Tabbed Dossier Contents */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
          <div className="px-6 sm:px-8 border-b border-slate-200 bg-white shrink-0">
            <TabsList className="bg-transparent h-auto p-0 gap-3 justify-start overflow-x-auto no-scrollbar">
              {[
                { id: 'profile', label: '1. Identity & Record', icon: User },
                { id: 'guardians', label: '2. Family & Logistics', icon: BusFront },
                { id: 'academic', label: '3. Academic & Growth', icon: GraduationCap },
                { id: 'financials', label: '4. Fee & Receipts', icon: Receipt },
              ].map((tab) => (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className="rounded-none border-b-2 border-transparent data-[state=active]:border-sky-600 data-[state=active]:text-sky-600 font-black text-xs uppercase tracking-wider py-4 px-2 gap-2 text-slate-500"
                >
                  <tab.icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6">
            {/* TAB 1: IDENTITY & RECORD */}
            <TabsContent value="profile" className="m-0 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="rounded-2xl border-slate-200 bg-white shadow-sm p-5 space-y-4">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <User className="h-4 w-4 text-sky-600" /> Basic Demographics
                  </h4>
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-slate-400 block">Legal Full Name</span>
                      <strong className="text-slate-900">{student.name}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Gender</span>
                      <strong className="text-slate-900">{student.gender}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Date of Birth</span>
                      <strong className="text-slate-900">{student.dateOfBirth || student.dob || 'N/A'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Enrollment Type</span>
                      <strong className="text-slate-900">{student.studentType || 'New'}</strong>
                    </div>
                  </div>
                </Card>

                <Card className="rounded-2xl border-slate-200 bg-white shadow-sm p-5 space-y-4">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-indigo-600" /> Statutory & UDISE+ Compliance
                  </h4>
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <span className="text-slate-400 block">Aadhar Number</span>
                      <strong className="text-slate-900 font-mono">{student.aadharNumber ? `•••• •••• ${student.aadharNumber.slice(-4)}` : 'Not Linked'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Admission Category</span>
                      <strong className="text-slate-900">{student.admissionCategory || 'General'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Academic Year</span>
                      <strong className="text-slate-900">{student.academicYear || '2025-2026'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Admission Date</span>
                      <strong className="text-slate-900">{student.admissionDate || 'N/A'}</strong>
                    </div>
                  </div>
                </Card>
              </div>

              {/* Address card */}
              <Card className="rounded-2xl border-slate-200 bg-white shadow-sm p-5 space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-rose-500" /> Residential Address & Communication
                </h4>
                <p className="text-xs font-bold text-slate-800">
                  {student.address || 'Address not registered'}
                </p>
                <p className="text-xs text-slate-500">
                  {student.city ? `${student.city}, ` : ''}{student.state ? `${student.state} ` : ''}{student.pincode ? `- ${student.pincode}` : ''}
                </p>
              </Card>
            </TabsContent>

            {/* TAB 2: GUARDIANS & LOGISTICS */}
            <TabsContent value="guardians" className="m-0 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="rounded-2xl border-slate-200 bg-white shadow-sm p-5 space-y-4">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <Users className="h-4 w-4 text-amber-600" /> Father / Primary Guardian
                  </h4>
                  <div className="space-y-3 text-xs">
                    <div>
                      <span className="text-slate-400 block">Full Name</span>
                      <strong className="text-slate-900">{student.fatherName || 'N/A'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Contact Phone</span>
                      <strong className="text-slate-900 font-mono">{student.fatherPhone || student.phoneNumber || 'N/A'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Email Address</span>
                      <strong className="text-slate-900">{student.fatherEmail || student.parentEmail || 'N/A'}</strong>
                    </div>
                  </div>
                </Card>

                <Card className="rounded-2xl border-slate-200 bg-white shadow-sm p-5 space-y-4">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <HeartPulse className="h-4 w-4 text-pink-600" /> Mother Details
                  </h4>
                  <div className="space-y-3 text-xs">
                    <div>
                      <span className="text-slate-400 block">Mother Name</span>
                      <strong className="text-slate-900">{student.motherName || 'N/A'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Emergency Contact</span>
                      <strong className="text-slate-900 font-mono">{student.emergencyContact || student.phoneNumber || 'N/A'}</strong>
                    </div>
                  </div>
                </Card>
              </div>

              {/* Transport Fleet & Van Logistics */}
              <Card className="rounded-2xl border-blue-200 bg-blue-50/40 p-5 space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-blue-700 flex items-center gap-2">
                  <BusFront className="h-4 w-4 text-blue-600" /> Transport & Daily Commute Logistics
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 block">Fleet Mode</span>
                    <strong className="text-slate-900">{student.transportRouteName ? 'Official SGPC Bus' : (student.privateVanMobile ? 'Private Contract Van' : 'Self / Walking')}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Vehicle / Van Number</span>
                    <strong className="text-slate-900 font-mono">{student.transportVehicleNo || 'N/A'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Private Van Staff Mobile (VSM)</span>
                    <strong className="text-blue-700 font-mono font-bold">{student.privateVanMobile || student.transportDriverContact || 'Not Recorded'}</strong>
                  </div>
                </div>
              </Card>
            </TabsContent>

            {/* TAB 3: ACADEMIC & GROWTH */}
            <TabsContent value="academic" className="m-0 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="rounded-2xl border-slate-200 bg-white shadow-sm p-5 space-y-3 md:col-span-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <GraduationCap className="h-4 w-4 text-sky-600" /> Classroom & Syllabus Allocation
                  </h4>
                  <div className="grid grid-cols-3 gap-4 text-xs">
                    <div>
                      <span className="text-slate-400 block">Class</span>
                      <strong className="text-slate-900">{student.className || student.currentClass}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Section</span>
                      <strong className="text-slate-900">{student.section}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block">Stream</span>
                      <strong className="text-slate-900">{student.stream || 'General'}</strong>
                    </div>
                  </div>
                  <Separator className="my-2" />
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Student is enrolled in standard SGPC curriculum. Progress tracking, chapter mastery, and teacher lesson evaluations synchronize with the Central Academic Planner.
                  </p>
                </Card>

                <Card className="rounded-2xl border-amber-200 bg-amber-50/50 p-5 space-y-3">
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-800 flex items-center gap-2">
                    <Award className="h-4 w-4 text-amber-600" /> Holistic Recognition
                  </h4>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="text-slate-600">House Standing:</span>
                      <strong className="text-amber-900 font-bold">Sahibzada Ajit Singh</strong>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-slate-600">Reward Points:</span>
                      <strong className="text-amber-900 font-mono font-bold">120 Pts</strong>
                    </div>
                  </div>
                </Card>
              </div>
            </TabsContent>

            {/* TAB 4: FEE & RECEIPTS */}
            <TabsContent value="financials" className="m-0 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="rounded-2xl border-slate-200 bg-white shadow-sm p-5 space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">Class Fee Structure</span>
                  <p className="text-xl font-black text-slate-900 font-mono">₹{totalAnnualFee.toLocaleString('en-IN')}</p>
                  <p className="text-[10px] text-slate-500">Applicable institutional annual fee</p>
                </Card>
                <Card className="rounded-2xl border-slate-200 bg-white shadow-sm p-5 space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 block">Total Realized Fees</span>
                  <p className="text-xl font-black text-emerald-700 font-mono">₹{totalPaid.toLocaleString('en-IN')}</p>
                  <p className="text-[10px] text-slate-500">{studentReceiptRecords.length} Official Receipt(s) recorded</p>
                </Card>
                <Card className="rounded-2xl border-slate-200 bg-white shadow-sm p-5 space-y-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 block">Outstanding Balance</span>
                  <p className="text-xl font-black text-amber-700 font-mono">₹{pendingDues.toLocaleString('en-IN')}</p>
                  <p className="text-[10px] text-slate-500">{pendingDues === 0 ? 'No balance pending' : 'Pending clearance'}</p>
                </Card>
              </div>

              {/* Recent Receipts List */}
              <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-emerald-600" /> Recorded Receipt Ledger Entries
                  </h4>
                  {onOpenFeeLedger && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        onOpenChange(false);
                        onOpenFeeLedger(student);
                      }}
                      className="text-xs font-black text-sky-600 hover:text-sky-700 gap-1 p-0 h-auto"
                    >
                      <span>Open Full Ledger</span>
                      <ExternalLink className="h-3 w-3" />
                    </Button>
                  )}
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {studentReceiptRecords.length === 0 ? (
                    <div className="p-6 text-center text-slate-400">No payment receipts recorded yet for this student.</div>
                  ) : (
                    studentReceiptRecords.map((rcpt) => (
                      <div key={rcpt.id} className="p-3.5 flex items-center justify-between hover:bg-slate-50/50">
                        <div>
                          <strong className="text-slate-900 block font-mono">{rcpt.receiptNumber || 'Receipt'}</strong>
                          <span className="text-slate-400 text-[11px]">{rcpt.receiptDate || rcpt.transactionDate || 'Recorded'} • Mode: {rcpt.mode || 'Cash/UPI'}</span>
                        </div>
                        <strong className="text-emerald-700 font-mono font-bold">₹{Number(rcpt.amount).toLocaleString('en-IN')}</strong>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
