'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Users, 
  User, 
  UserPlus, 
  Upload, 
  Search, 
  GraduationCap, 
  PhoneCall, 
  Calculator, 
  Download, 
  ArrowRight,
  BookOpen,
  Award,
  Layers,
  Sparkles,
  CheckCircle2,
  Filter,
  KeyRound,
  Loader2,
  UsersRound,
  Link2,
  Unlink,
  UserX,
  UserCheck,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { doc, updateDoc } from 'firebase/firestore';
import { firestore } from '@/firebase';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AddStudentDialog } from '@/components/fees/add-student-dialog';
import { EditStudentDialog } from '@/components/fees/edit-student-dialog';
import { ImportStudentsDialog } from '@/components/fees/import-students-dialog';
import { StudentFeeLedger } from '@/components/fees/student-fee-ledger';
import { StudentPaymentQrDialog } from '@/components/fees/student-payment-qr-dialog';
import { BulkOperationsDialog } from '@/components/fees/bulk-operations-dialog';
import { StudentHouseManagementHub } from '@/components/students/student-house-management-hub';
import { Student360Modal } from '@/components/students/student-360-modal';
import type { Student } from '@/lib/types';

type StudentPortalCredential = {
  studentId: string; studentName: string; fatherName: string; className: string;
  section: string; admissionNo: string; branchName: string; accessCode: string;
};

function downloadStudentCredentialsPdf(records: StudentPortalCredential[]) {
  if (!records.length) return;
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const cardX = 12, cardWidth = pageWidth - 24, cardHeight = 112;
  records.forEach((record, index) => {
    if (index > 0 && index % 2 === 0) pdf.addPage();
    const y = 14 + (index % 2) * 137;
    pdf.setDrawColor(190, 205, 225); pdf.setFillColor(250, 252, 255);
    pdf.roundedRect(cardX, y, cardWidth, cardHeight, 4, 4, 'FD');
    pdf.setFillColor(24, 63, 110); pdf.roundedRect(cardX, y, cardWidth, 19, 4, 4, 'F'); pdf.rect(cardX, y + 13, cardWidth, 6, 'F');
    pdf.setTextColor(255, 255, 255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(13);
    pdf.text('SGPC LEDGER - PARENT PORTAL', cardX + 7, y + 8);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.text(record.branchName || 'School / Branch', cardX + 7, y + 14);
    pdf.setTextColor(25, 35, 50); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.text('Student details for verification', cardX + 7, y + 29);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10);
    [
      `Student: ${record.studentName || '-'}`,
      `Father's name: ${record.fatherName || '-'}`,
      `Class / Section: ${record.className || '-'} ${record.section ? `/ ${record.section}` : ''}`,
      `Admission No.: ${record.admissionNo || '-'}`,
    ].forEach((line, lineIndex) => pdf.text(line, cardX + 7, y + 38 + lineIndex * 7));
    pdf.setDrawColor(215, 225, 238); pdf.line(cardX + 7, y + 68, cardX + cardWidth - 7, y + 68);
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(75, 90, 110); pdf.text('STUDENT ACCESS CODE', cardX + 7, y + 78);
    pdf.setFont('courier', 'bold'); pdf.setFontSize(13); pdf.setTextColor(24, 63, 110); pdf.text(record.accessCode, cardX + 7, y + 87);
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.setTextColor(75, 90, 110); pdf.text('DASHBOARD PASSCODE', cardX + 7, y + 99);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(45, 65, 85);
    pdf.text('Parents create their own 6-digit passcode during first login. No separate parent code is issued.', cardX + 7, y + 107, { maxWidth: cardWidth - 14 });
  });
  pdf.save(`SGPC_Parent_Portal_Credentials_${new Date().toISOString().slice(0, 10)}.pdf`);
}
export function StudentManagementHub() {
  const { students, classFees, currentUserRole, currentUser, currentUserProfile, currentBranchId, employees, allUsers, updateStudentsBatch, updateStudent } = useData();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = React.useState<'matrix' | 'admission' | 'bulk-admission' | 'siblings' | 'access-codes' | 'houses'>('matrix');
  const [selectedStudentId, setSelectedStudentId] = React.useState<string | null>(null);
  const [student360Target, setStudent360Target] = React.useState<Student | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedClassId, setSelectedClassId] = React.useState<string>('all');
  const [selectedSection, setSelectedSection] = React.useState<string>('all');
  const [selectedStudentType, setSelectedStudentType] = React.useState<string>('all');
  const [selectedStatus, setSelectedStatus] = React.useState<string>('all');
  const [deactivatingStudent, setDeactivatingStudent] = React.useState<Student | null>(null);
  const [deactivationReason, setDeactivationReason] = React.useState<string>('Transfer Certificate (TC) Issued');
  const [deactivationNotes, setDeactivationNotes] = React.useState<string>('');
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false);
  const [openAction, setOpenAction] = React.useState<'admission' | 'bulk-admission' | null>(null);
  const [isGeneratingAccessCodes, setIsGeneratingAccessCodes] = React.useState(false);
  const [issuedCredentials, setIssuedCredentials] = React.useState<StudentPortalCredential[]>([]);
  const [accessCodeClassFilter, setAccessCodeClassFilter] = React.useState('all');
  const [accessCodeGroupFilter, setAccessCodeGroupFilter] = React.useState('all');
  const [accessCodeSearch, setAccessCodeSearch] = React.useState('');
  const [siblingClassA, setSiblingClassA] = React.useState('all');
  const [siblingClassB, setSiblingClassB] = React.useState('all');
  const [siblingStudentA, setSiblingStudentA] = React.useState('');
  const [siblingStudentB, setSiblingStudentB] = React.useState('');
  const [siblingSaveState, setSiblingSaveState] = React.useState('');
  const [siblingSearch, setSiblingSearch] = React.useState('');

  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin';
  const isBranch = currentUserRole === 'branch' || (currentUserRole as string) === 'branch_manager';

  const userUid = currentUser?.uid;
  const targetEmpId = currentUserProfile?.linkedEmployeeDocId || currentUserProfile?.employeeId;

  // Classes where current user is mapped as In-Charge
  const staffInChargeClasses = React.useMemo(() => {
    if (!classFees || !userUid) return [];
    return classFees.filter(cf => {
      const inChargeList = cf.inChargeStaffIds || [];
      return inChargeList.includes(userUid) || (targetEmpId && inChargeList.includes(targetEmpId));
    });
  }, [classFees, userUid, targetEmpId]);

  const staffInChargeClassIds = React.useMemo(() => {
    return new Set(staffInChargeClasses.map(c => c.id));
  }, [staffInChargeClasses]);

  const stats = React.useMemo(() => {
    const list = students || [];
    const active = list.filter(s => (s.status || 'Active').toLowerCase() === 'active').length;
    const inactive = list.filter(s => (s.status || 'Active').toLowerCase() === 'inactive').length;
    const regular = list.filter(s => s.studentType !== 'New').length;
    const newStudents = list.filter(s => s.studentType === 'New').length;
    const transport = list.filter(s => s.transportEnrolled).length;
    return {
      total: list.length,
      active,
      inactive,
      regular,
      newStudents,
      transport,
    };
  }, [students]);

  const filteredStudents = React.useMemo(() => {
    let list = [...(students || [])];

    // Default to in-charge class for staff if not all
    if (!isAdmin && !isBranch && staffInChargeClassIds.size > 0 && selectedClassId === 'all') {
      list = list.filter(s => staffInChargeClassIds.has(s.classId));
    }

    if (selectedClassId !== 'all') {
      list = list.filter(s => s.classId === selectedClassId);
    }

    if (selectedSection !== 'all') {
      list = list.filter(s => String(s.section || 'A').trim() === selectedSection);
    }

    if (selectedStudentType !== 'all') {
      list = list.filter(s => s.studentType === selectedStudentType);
    }

    if (selectedStatus !== 'all') {
      list = list.filter(s => (s.status || 'Active').toLowerCase() === selectedStatus.toLowerCase());
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(s => 
        (s.name || '').toLowerCase().includes(q) || 
        (s.admissionNo || '').toLowerCase().includes(q) ||
        (s.fatherName && s.fatherName.toLowerCase().includes(q)) ||
        (s.phoneNumber && s.phoneNumber.includes(q))
      );
    }
    return list.sort((a, b) => {
      const itemA = classFees?.find(item => item.id === a.classId);
      const itemB = classFees?.find(item => item.id === b.classId);
      const srA = itemA?.srNo ?? 9999;
      const srB = itemB?.srNo ?? 9999;
      if (srA !== srB) return srA - srB;
      const classA = itemA?.name || a.className || '';
      const classB = itemB?.name || b.className || '';
      return classA.localeCompare(classB, undefined, { numeric: true, sensitivity: 'base' })
        || String(a.section || 'A').localeCompare(String(b.section || 'A'), undefined, { numeric: true, sensitivity: 'base' })
        || String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });
    });
  }, [students, classFees, searchQuery, selectedClassId, selectedSection, selectedStudentType, selectedStatus, isAdmin, isBranch, staffInChargeClassIds]);

  const sortedClasses = React.useMemo(() => [...(classFees || [])].sort((a, b) => {
    const srA = a.srNo ?? 9999;
    const srB = b.srNo ?? 9999;
    if (srA !== srB) return srA - srB;
    return String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' });
  }), [classFees]);

  const availableSections = React.useMemo(() => {
    const roster = (students || []).filter(student => selectedClassId === 'all' || student.classId === selectedClassId);
    return Array.from(new Set(roster.map(student => String(student.section || 'A').trim()).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  }, [students, selectedClassId]);

  const selectedStudent = React.useMemo(() => 
    students?.find(s => s.id === selectedStudentId) || null, 
  [students, selectedStudentId]);

  // Sibling options filtered by their respective class selections
  const siblingCandidatesA = React.useMemo(() => {
    return (students || []).filter((s) => {
      if (s.status === 'Inactive') return false;
      if (siblingClassA === 'all') return true;
      return s.classId === siblingClassA;
    });
  }, [students, siblingClassA]);

  const siblingCandidatesB = React.useMemo(() => {
    return (students || []).filter((s) => {
      if (s.status === 'Inactive') return false;
      if (s.id === siblingStudentA) return false;
      if (siblingClassB === 'all') return true;
      return s.classId === siblingClassB;
    });
  }, [students, siblingStudentA, siblingClassB]);

  // Group verified siblings into clusters
  const verifiedSiblingGroups = React.useMemo(() => {
    const groups: { [key: string]: Student[] } = {};
    (students || []).forEach((st) => {
      if (st.siblingGroupId && st.status !== 'Inactive') {
        if (!groups[st.siblingGroupId]) groups[st.siblingGroupId] = [];
        groups[st.siblingGroupId].push(st);
      }
    });
    return Object.entries(groups)
      .filter(([_, members]) => members.length > 0)
      .map(([groupId, members]) => ({
        groupId,
        members,
        verified: members.some((m) => m.siblingGroupVerified),
      }));
  }, [students]);

  const handleUnlinkSibling = async (studentToUnlink: Student) => {
    if (!studentToUnlink) return;
    try {
      await updateStudent(studentToUnlink.id, {
        siblingGroupId: '',
        siblingGroupVerified: false,
      });
      // Also update linked user profile if exists
      const targetUid = studentToUnlink.portalUserId || studentToUnlink.userId;
      if (firestore && targetUid) {
        await updateDoc(doc(firestore, 'users', targetUid), {
          siblingGroupId: '',
          siblingGroupVerified: false,
        });
      }
      toast({
        title: 'Sibling Unlinked',
        description: `${studentToUnlink.name} has been removed from the sibling group.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Unlink Failed',
        description: err?.message || 'Could not unlink student.',
      });
    }
  };

  const handleConfirmDeactivation = async () => {
    if (!deactivatingStudent) return;
    setIsUpdatingStatus(true);
    try {
      const fullReason = deactivationNotes ? `${deactivationReason} - ${deactivationNotes}` : deactivationReason;
      await updateStudent(deactivatingStudent.id, {
        status: 'Inactive',
        deactivationReason: fullReason,
        deactivationDate: new Date().toISOString(),
        deactivatedBy: currentUser?.email || 'Authorized Staff',
      });
      toast({
        title: 'Student Deactivated',
        description: `${deactivatingStudent.name} has been archived as Inactive (${deactivationReason}).`,
      });
      setDeactivatingStudent(null);
      setDeactivationNotes('');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Deactivation Failed',
        description: error?.message || 'Could not update student status.',
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleReactivateStudent = async (student: Student) => {
    setIsUpdatingStatus(true);
    try {
      await updateStudent(student.id, {
        status: 'Active',
        deactivationReason: '',
        deactivationDate: '',
        deactivatedBy: '',
      });
      toast({
        title: 'Student Reactivated',
        description: `${student.name} restored to Active enrollment roster.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Reactivation Failed',
        description: error?.message || 'Could not restore student.',
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleExportRoster = () => {
    if (!filteredStudents.length) return;
    const exportData = filteredStudents.map(student => {
      const className = classFees?.find(cf => cf.id === student.classId)?.name || 'N/A';
      return {
        'Admission No': student.admissionNo || '',
        'Student Name': student.name || '',
        'Father Name': student.fatherName || '',
        'Class': className,
        'Section': student.section || 'A',
        'Status': student.status || 'Active',
        'Deactivation Reason': student.deactivationReason || '',
        'House': student.houseName || '',
        'Admission Type': student.studentType || 'Regular',
        'Academic Year': student.academicYear || '',
        'UDISE+ Student National Code (PEN)': (student as any).udiseStudentNationalCode || '',
        'Name as per Aadhaar': (student as any).udiseNameAsPerAadhaar || '',
        'UDISE+ Data Completeness': [
          (student as any).udiseStudentNationalCode,
          (student as any).udiseNameAsPerAadhaar,
          (student as any).udiseSocialCategory,
          (student as any).udiseMinorityGroup,
        ].every(value => String(value || '').trim()) ? 'Core fields present' : 'Review required',
        'Phone': student.phoneNumber || '',
        'Van Contact': student.privateVanMobile || '',
        'Student Portal Access Code': student.studentAccessCode || '',
      };
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Student Roster');
    XLSX.writeFile(wb, `Student_Roster_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const issueStudentCredentials = async (studentIds: string[]) => {
    if (!currentUser) throw new Error('Please sign in again before issuing portal credentials.');
    const token = await currentUser.getIdToken();
    const allRecords: StudentPortalCredential[] = [];
    for (let offset = 0; offset < studentIds.length; offset += 150) {
      const response = await fetch('/api/auth/student-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'issue-passcodes', studentIds: studentIds.slice(offset, offset + 150) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not issue portal credentials.');
      allRecords.push(...(result.records || []));
    }
    if (!allRecords.length) throw new Error('No active students were eligible for portal credentials.');
    setIssuedCredentials(allRecords);
    downloadStudentCredentialsPdf(allRecords);
    return allRecords;
  };

  const filteredAccessCodeStudents = React.useMemo(() => (students || [])
    .filter(student => {
      // This list and its downloads include registered students with an issued code only.
      if (!student.studentAccessCode || String(student.status || 'Active').toLowerCase() !== 'active') return false;
      if (accessCodeClassFilter !== 'all' && student.classId !== accessCodeClassFilter) return false;
      if (accessCodeGroupFilter !== 'all' && String(student.section || 'A').trim() !== accessCodeGroupFilter) return false;
      const q = accessCodeSearch.trim().toLowerCase();
      return !q || [student.name, student.fatherName, student.admissionNo, student.studentAccessCode]
        .some(value => String(value || '').toLowerCase().includes(q));
    })
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
  [students, accessCodeClassFilter, accessCodeGroupFilter, accessCodeSearch]);

  const downloadFilteredAccessCodePdf = () => {
    // Build the PDF from the current filtered roster, not just the last generated batch.
    // filteredAccessCodeStudents already excludes inactive, unregistered, and code-less students.
    const records: StudentPortalCredential[] = filteredAccessCodeStudents.map(student => ({
      studentId: student.id,
      studentName: student.name || '',
      fatherName: student.fatherName || '',
      className: classFees?.find(item => item.id === student.classId)?.name || '—',
      section: String(student.section || 'A'),
      admissionNo: student.admissionNo || '',
      branchName: String(currentUserProfile?.branchName || currentUserProfile?.schoolName || 'School / Branch'),
      accessCode: String(student.studentAccessCode || ''),
    })).filter(record => Boolean(record.accessCode));

    if (!records.length) {
      toast({ title: 'No matching credentials', description: 'No active registered students with issued access codes match the selected class, group and search filters.' });
      return;
    }
    downloadStudentCredentialsPdf(records);
  };

  const handleGenerateMissingAccessCodes = async () => {
    const missingStudents = (students || []).filter((student) =>
      String(student.status || 'Active').toLowerCase() === 'active' &&
      !student.studentAccessCode
    );
    if (missingStudents.length === 0) {
      toast({ title: 'Credentials Already Issued', description: 'All active students already have access codes. Use an individual row action only when you need to reissue a student access code.' });
      return;
    }
    setIsGeneratingAccessCodes(true);
    try {
      const records = await issueStudentCredentials(missingStudents.map(student => student.id));
      toast({ title: 'Credentials PDF Downloaded', description: `Created short access codes for ${records.length} student(s). Share each student's code securely with their parent/guardian.` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Credential Generation Failed', description: error?.message || 'Could not issue student portal credentials.' });
    } finally { setIsGeneratingAccessCodes(false); }
  };

  const handleGenerateStudentAccessCode = async (student: Student) => {
    setIsGeneratingAccessCodes(true);
    try {
      const records = await issueStudentCredentials([student.id]);
      toast({ title: 'Student PDF Downloaded', description: `Short access code generated for ${records[0]?.studentName || student.name}.` });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Credential Generation Failed', description: error?.message || 'Could not issue student portal credentials.' });
    } finally { setIsGeneratingAccessCodes(false); }
  };

  if (selectedStudentId) {
    return (
      <StudentFeeLedger
        student={selectedStudent}
        onBack={() => {
          setSelectedStudentId(null);
        }}
      />
    );
  }

  return (
    <div className="space-y-8 max-w-[1600px] mx-auto text-slate-900 pb-16 animate-in fade-in duration-500">
      {/* Dialog Workflows */}
      <ImportStudentsDialog
        hideTrigger
        open={openAction === 'bulk-admission'}
        onOpenChange={isOpen => setOpenAction(isOpen ? 'bulk-admission' : null)}
      />
      <AddStudentDialog
        hideTrigger
        open={openAction === 'admission'}
        onOpenChange={isOpen => setOpenAction(isOpen ? 'admission' : null)}
      />
      <Student360Modal
        student={student360Target}
        open={Boolean(student360Target)}
        onOpenChange={(open) => !open && setStudent360Target(null)}
        onOpenFeeLedger={(s) => setSelectedStudentId(s.id)}
      />

      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6 bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 text-white p-8 rounded-3xl shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="space-y-2 relative z-10">
          <div className="flex items-center gap-2 text-sky-400 font-black uppercase tracking-[0.2em] text-[11px]">
            <Users className="h-4 w-4" />
            SGPC Institutional Student Registry
          </div>
          <h1 className="text-3xl md:text-4xl font-black tracking-tight text-white">
            Student Management Hub
          </h1>
          <p className="text-slate-300 text-sm max-w-2xl font-medium">
            Central repository for student admissions, profile dossiers, class assignments, promotions, and academic record tracking.
          </p>
        </div>

        <div className="flex items-center gap-3 relative z-10 flex-wrap">
          <Button
            onClick={() => setOpenAction('admission')}
            className="h-11 rounded-2xl bg-sky-600 hover:bg-sky-500 font-black text-xs uppercase tracking-wider text-white px-5 shadow-lg shadow-sky-600/30"
          >
            <UserPlus className="h-4 w-4 mr-2" /> New Admission
          </Button>
          <Button
            onClick={() => setOpenAction('bulk-admission')}
            variant="outline"
            className="h-11 rounded-2xl bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs uppercase tracking-wider px-5"
          >
            <Upload className="h-4 w-4 mr-2 text-amber-400" /> Bulk Excel
          </Button>
          <Link href="/dashboard/class-management">
            <Button variant="outline" className="h-11 rounded-2xl bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs uppercase tracking-wider px-4">
              <GraduationCap className="h-4 w-4 mr-1.5 text-indigo-400" /> Classes
            </Button>
          </Link>
          <Link href="/dashboard/student-ranking">
            <Button variant="outline" className="h-11 rounded-2xl bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs uppercase tracking-wider px-4">
              <Award className="h-4 w-4 mr-1.5 text-yellow-400" /> Rankings
            </Button>
          </Link>
          <Link href="/dashboard/udise-preparation">
            <Button variant="outline" className="h-11 rounded-2xl bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs uppercase tracking-wider px-4">
              <BookOpen className="h-4 w-4 mr-1.5 text-emerald-300" /> UDISE+
            </Button>
          </Link>
          <Link href="/dashboard/id-cards">
            <Button variant="outline" className="h-11 rounded-2xl bg-white/10 hover:bg-white/20 border-white/20 text-white font-bold text-xs uppercase tracking-wider px-4">
              <Sparkles className="h-4 w-4 mr-1.5 text-rose-400" /> ID Cards
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Enrolled</span>
            <div className="h-9 w-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm shadow-sky-200">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-slate-900 mt-3">
            {stats.total} <span className="text-xs font-bold text-slate-400">Students</span>
          </div>
          <div className="text-xs text-slate-500 font-medium mt-1">
            Active in database registry
          </div>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Regular Students</span>
            <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-slate-900 mt-3">
            {stats.regular} <span className="text-xs font-bold text-slate-400">Continuing</span>
          </div>
          <div className="text-xs text-slate-500 font-medium mt-1">
            Promoted / returning scholars
          </div>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">New Admissions</span>
            <div className="h-9 w-9 rounded-xl bg-orange-500 text-white flex items-center justify-center shadow-sm shadow-orange-200">
              <UserPlus className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-slate-900 mt-3">
            {stats.newStudents} <span className="text-xs font-bold text-slate-400">Fresh Enrollees</span>
          </div>
          <div className="text-xs text-orange-600 font-bold mt-1">
            Current academic session
          </div>
        </Card>

        <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 hover:shadow-md transition-all">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Van / Transport</span>
            <div className="h-9 w-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-sm shadow-purple-200">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-slate-900 mt-3">
            {stats.transport} <span className="text-xs font-bold text-slate-400">Bus / Van</span>
          </div>
          <div className="text-xs text-slate-500 font-medium mt-1">
            Linked to fleet management
          </div>
        </Card>
      </div>

      {/* Tabs Layout */}
      <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as any)} className="w-full space-y-6">
        <div className="bg-white border border-slate-200/80 p-1.5 rounded-2xl shadow-sm inline-flex flex-wrap gap-2">
          <TabsList className="bg-transparent h-auto p-0 flex flex-wrap gap-2">
            <TabsTrigger value="matrix" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-sky-600 data-[state=active]:text-white">
              Student Matrix Roster
            </TabsTrigger>
            <TabsTrigger value="admission" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-sky-600 data-[state=active]:text-white">
              Single Admission
            </TabsTrigger>
            <TabsTrigger value="bulk-admission" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-sky-600 data-[state=active]:text-white">
              Bulk Upload (Excel)
            </TabsTrigger>
            {(isAdmin || isBranch) && (
              <TabsTrigger value="siblings" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-indigo-600 data-[state=active]:text-white flex items-center gap-2">
                <UsersRound className="h-3.5 w-3.5" />
                <span>Siblings &amp; Family Linking</span>
                {verifiedSiblingGroups.length > 0 && (
                  <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-black bg-indigo-200 text-indigo-950">
                    {verifiedSiblingGroups.length}
                  </span>
                )}
              </TabsTrigger>
            )}
            <TabsTrigger value="houses" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-rose-600 data-[state=active]:text-white">
              Houses &amp; Points Leaderboard
            </TabsTrigger>
            {isBranch && (
              <TabsTrigger value="access-codes" className="px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider data-[state=active]:bg-sky-600 data-[state=active]:text-white">
                Student Access Codes
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        {/* Tab 1: Student Matrix Roster Table */}
        <TabsContent value="matrix" className="m-0 focus-visible:ring-0 space-y-5">
          {/* Filters & Search Toolbar */}
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-4">
            <div className="flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="relative w-full md:w-96">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input 
                  placeholder="Search student by name, admission no, father..." 
                  className="pl-10 h-11 rounded-xl bg-slate-50 border-slate-200 text-xs font-medium text-slate-900 focus:border-sky-500"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-slate-400" />
                  <Select value={selectedClassId} onValueChange={setSelectedClassId}>
                    <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold text-slate-700 min-w-[150px]">
                      <SelectValue placeholder="All Classes" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="all">All Classes</SelectItem>
                      {sortedClasses.map(cf => (
                        <SelectItem key={cf.id} value={cf.id} className="font-medium text-xs">
                          {cf.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-slate-400" />
                  <Select value={selectedSection} onValueChange={setSelectedSection}>
                    <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold text-slate-700 min-w-[130px]">
                      <SelectValue placeholder="All Sections" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="all">All Sections</SelectItem>
                      {availableSections.map(section => <SelectItem key={section} value={section}>Section {section}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                <Select value={selectedStudentType} onValueChange={setSelectedStudentType}>
                  <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold text-slate-700 min-w-[130px]">
                    <SelectValue placeholder="All Types" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all">All Enrollees</SelectItem>
                    <SelectItem value="Regular">Regular</SelectItem>
                    <SelectItem value="New">New Admission</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                  <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold text-slate-700 min-w-[140px]">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="all">All Statuses ({stats.total})</SelectItem>
                    <SelectItem value="active">Active Only ({stats.active})</SelectItem>
                    <SelectItem value="inactive">Inactive / TC ({stats.inactive})</SelectItem>
                  </SelectContent>
                </Select>

                <BulkOperationsDialog />
              </div>
            </div>
          </Card>

          {/* Students Table */}
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Institutional Student Roster</CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Showing {filteredStudents.length} of {students?.length || 0} registered students {selectedStatus !== 'all' ? `(${selectedStatus} filter)` : ''}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportRoster}
                  disabled={filteredStudents.length === 0}
                  className="h-9 rounded-xl font-bold text-xs uppercase gap-2 border-slate-200 text-slate-700 hover:bg-slate-100"
                >
                  <Download className="h-3.5 w-3.5 text-sky-600" /> Export Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateMissingAccessCodes}
                  disabled={isGeneratingAccessCodes}
                  className="h-9 rounded-xl font-bold text-xs uppercase gap-2 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                >
                  {isGeneratingAccessCodes ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                  {isGeneratingAccessCodes ? 'Generating...' : 'Generate Missing + PDF'}
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50 border-b border-slate-100">
                  <TableRow className="border-none text-slate-500">
                    <TableHead className="pl-6 text-[10px] font-black uppercase tracking-wider py-3.5">Adm No</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-wider">Student Profile</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-wider">Class Context</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-wider text-center">Status</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-wider text-center">Admission</TableHead>
                    <TableHead className="text-[10px] font-black uppercase tracking-wider">Portal Code</TableHead>
                    <TableHead className="text-right pr-6 text-[10px] font-black uppercase tracking-wider">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredStudents.length > 0 ? (
                    filteredStudents.map(student => {
                      const studentClassName = classFees?.find(cf => cf.id === student.classId)?.name || 'N/A';
                      const isInactive = String(student.status || 'Active').toLowerCase() === 'inactive';
                      const initials = (student.name || 'S')
                        .split(' ')
                        .map(n => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase();

                      return (
                        <TableRow 
                          key={student.id} 
                          className={`border-b border-slate-100 hover:bg-sky-50/30 transition-colors cursor-pointer group text-slate-900 ${isInactive ? 'bg-slate-50/50 opacity-80' : ''}`}
                          onClick={() => setStudent360Target(student)}
                        >
                          <TableCell className="pl-6 py-4 font-mono text-xs font-black text-sky-600">
                            {student.admissionNo}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <div className="h-9 w-9 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center font-black text-xs text-slate-700 shrink-0 group-hover:bg-sky-600 group-hover:text-white transition-colors">
                                {initials}
                              </div>
                              <div>
                                <div className="font-black text-xs uppercase tracking-tight text-slate-800 group-hover:text-sky-600 transition-colors">
                                  {student.name}
                                </div>
                                <div className="text-[10px] text-slate-500 uppercase">
                                  S/O {student.fatherName || 'Guardian'} {student.houseName ? `· 🏠 ${student.houseName}` : ''}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-bold text-[10px] border-slate-200 bg-slate-50 text-slate-700">
                              {studentClassName} - {student.section || 'A'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-center">
                            {isInactive ? (
                              <div className="flex flex-col items-center">
                                <Badge variant="destructive" className="text-[9px] font-black uppercase bg-rose-500 text-white">
                                  Inactive
                                </Badge>
                                {student.deactivationReason && (
                                  <span className="text-[9px] text-slate-500 font-medium max-w-[120px] truncate mt-0.5" title={student.deactivationReason}>
                                    {student.deactivationReason}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <Badge variant="outline" className="text-[9px] font-black uppercase border-emerald-300 bg-emerald-50 text-emerald-700">
                                Active
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge 
                              variant={student.studentType === 'New' ? 'default' : 'secondary'} 
                              className={student.studentType === 'New' ? "text-[9px] font-black uppercase bg-orange-500 text-white" : "text-[9px] font-black uppercase bg-slate-100 text-slate-700"}
                            >
                              {student.studentType || 'Regular'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="text-[10px] font-mono font-black text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-2 py-1 inline-flex items-center gap-1.5">
                              <KeyRound className="h-3 w-3" />
                              {student.studentAccessCode || 'Missing — generate'}
                            </div>
                            <div className="text-[9px] text-slate-500 mt-0.5">PHONE: {student.phoneNumber || '—'}</div>
                            {student.privateVanMobile && (
                              <div className="text-[9px] font-black uppercase text-blue-600 mt-0.5">
                                VAN: {student.privateVanMobile}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right pr-6" onClick={e => e.stopPropagation()}>
                            <div className="flex items-center justify-end gap-2">
                              <StudentPaymentQrDialog student={student} />
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setStudent360Target(student);
                                }}
                                className="h-8 rounded-xl border-sky-200 text-sky-700 hover:bg-sky-50 font-black text-[10px] uppercase tracking-wider px-2.5 gap-1"
                              >
                                <User className="h-3 w-3" /> 360°
                              </Button>
                              <Button
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedStudentId(student.id);
                                }}
                                className="h-8 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-[10px] uppercase tracking-wider px-3 gap-1"
                              >
                                <Calculator className="h-3 w-3" /> Ledger
                              </Button>
                              <EditStudentDialog student={student} />
                              {(isAdmin || isBranch) && (
                                isInactive ? (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    title="Restore student to active rolls"
                                    onClick={() => handleReactivateStudent(student)}
                                    disabled={isUpdatingStatus}
                                    className="h-8 rounded-xl border-emerald-200 text-emerald-700 hover:bg-emerald-50 font-bold text-[10px] px-2 gap-1"
                                  >
                                    <UserCheck className="h-3 w-3" /> Reactivate
                                  </Button>
                                ) : (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    title="Deactivate Student (TC / Exit)"
                                    onClick={() => {
                                      setDeactivatingStudent(student);
                                      setDeactivationReason('Transfer Certificate (TC) Issued');
                                      setDeactivationNotes('');
                                    }}
                                    disabled={isUpdatingStatus}
                                    className="h-8 rounded-xl border-rose-200 text-rose-600 hover:bg-rose-50 font-bold text-[10px] px-2 gap-1"
                                  >
                                    <UserX className="h-3 w-3" /> Deactivate
                                  </Button>
                                )
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="h-64 text-center text-slate-400 text-xs">
                        No students matched the selected filters.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {isBranch && (
          <TabsContent value="access-codes" className="m-0 focus-visible:ring-0 space-y-5">
            <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
              <CardHeader className="bg-indigo-50/70 border-b border-indigo-100 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base font-black text-indigo-950">Student Portal Access Codes</CardTitle>
                  <CardDescription className="text-xs text-indigo-900/70">Generate a short access code for each student. Parents create their own 6-digit dashboard passcode at first login.</CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" disabled={filteredAccessCodeStudents.length === 0} onClick={downloadFilteredAccessCodePdf} className="rounded-xl font-black text-xs uppercase"><Download className="mr-2 h-4 w-4" />Download Filtered PDF</Button>
                  <Button onClick={handleGenerateMissingAccessCodes} disabled={isGeneratingAccessCodes || !students?.length} className="rounded-xl bg-indigo-600 hover:bg-indigo-700 font-black text-xs uppercase">
                    {isGeneratingAccessCodes ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
                    Generate Missing + PDF
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Input value={accessCodeSearch} onChange={event => setAccessCodeSearch(event.target.value)} placeholder="Search registered students..." className="rounded-xl" />
                  <Select value={accessCodeClassFilter} onValueChange={setAccessCodeClassFilter}>
                    <SelectTrigger className="rounded-xl"><SelectValue placeholder="Filter by class" /></SelectTrigger>
                    <SelectContent><SelectItem value="all">All classes</SelectItem>{sortedClasses.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent>
                  </Select>
                  <Select value={accessCodeGroupFilter} onValueChange={setAccessCodeGroupFilter}>
                    <SelectTrigger className="rounded-xl"><SelectValue placeholder="Filter by section / group" /></SelectTrigger>
                    <SelectContent><SelectItem value="all">All sections / groups</SelectItem>{Array.from(new Set((students || []).filter(student => Boolean(student.studentAccessCode)).map(student => String(student.section || "A").trim()).filter(Boolean))).sort().map(group => <SelectItem key={group} value={group}>{group}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <p className="text-xs text-slate-500">Only active registered students with an issued access code are shown. Use “Generate Missing + PDF” above to issue codes to eligible students who are not registered yet.</p>
                <div className="overflow-x-auto"><Table>
                  <TableHeader className="bg-slate-50"><TableRow><TableHead>Admission No.</TableHead><TableHead>Student</TableHead><TableHead>Class</TableHead><TableHead>Section / Group</TableHead><TableHead>Portal Access Code</TableHead><TableHead className="text-right">Credentials / PDF</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {filteredAccessCodeStudents.map(student => <TableRow key={student.id}>
                      <TableCell className="font-mono text-xs">{student.admissionNo || "—"}</TableCell><TableCell className="font-bold">{student.name}</TableCell>
                      <TableCell>{classFees?.find(item => item.id === student.classId)?.name || "—"}</TableCell><TableCell>{student.section || "A"}</TableCell>
                      <TableCell className="font-mono font-black text-indigo-700">{student.studentAccessCode}</TableCell>
                      <TableCell className="text-right"><Button size="sm" variant="outline" disabled={isGeneratingAccessCodes} onClick={() => void handleGenerateStudentAccessCode(student)}><Download className="mr-1.5 h-3.5 w-3.5" />{student.parentPasscodeSet ? "Reissue + PDF" : "Download PDF"}</Button></TableCell>
                    </TableRow>)}
                    {filteredAccessCodeStudents.length === 0 && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No registered students with issued access codes match these filters.</TableCell></TableRow>}
                  </TableBody></Table></div>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Tab 2: Single Admission Banner */}
        <TabsContent value="admission" className="m-0 focus-visible:ring-0 space-y-6">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 sm:p-8">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="h-14 w-14 rounded-2xl bg-sky-600 flex items-center justify-center text-white shrink-0 shadow-lg shadow-sky-200">
                  <UserPlus className="h-7 w-7" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-sky-600 bg-sky-50 px-2.5 py-1 rounded-md">Individual Enrollment</span>
                  <h3 className="text-2xl font-black tracking-tight text-slate-900 mt-2">New Student Admission Registry</h3>
                  <p className="text-sm text-slate-500 max-w-2xl mt-1">Register a new student with admission number, class assignment, parent details, van transport requirements, and initial fee category.</p>
                </div>
              </div>
              <Button
                onClick={() => setOpenAction('admission')}
                className="h-12 rounded-2xl bg-sky-600 hover:bg-sky-700 font-black text-xs uppercase tracking-wider text-white px-6 shadow-md shadow-sky-200"
              >
                Register New Student <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          </Card>
        </TabsContent>

        {/* Tab 3: Bulk Admission Banner */}
        <TabsContent value="bulk-admission" className="m-0 focus-visible:ring-0 space-y-6">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 sm:p-8">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="h-14 w-14 rounded-2xl bg-amber-500 flex items-center justify-center text-white shrink-0 shadow-lg shadow-amber-200">
                  <Upload className="h-7 w-7" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 bg-amber-50 px-2.5 py-1 rounded-md">Batch Enrollment</span>
                  <h3 className="text-2xl font-black tracking-tight text-slate-900 mt-2">Bulk Student Admission by Excel</h3>
                  <p className="text-sm text-slate-500 max-w-2xl mt-1">Import hundreds of student records, assign sections, roll numbers, and parent contacts in bulk using official Excel templates.</p>
                </div>
              </div>
              <Button
                onClick={() => setOpenAction('bulk-admission')}
                className="h-12 rounded-2xl bg-amber-500 hover:bg-amber-600 font-black text-xs uppercase tracking-wider text-white px-6 shadow-md shadow-amber-200"
              >
                Upload Admission Workbook <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          </Card>
        </TabsContent>

        {/* Tab: Dedicated Siblings & Family Linking */}
        {(isAdmin || isBranch) && (
          <TabsContent value="siblings" className="m-0 focus-visible:ring-0 space-y-6">
            {/* Interactive Sibling Linker Card */}
            <Card className="rounded-3xl border-indigo-200 bg-gradient-to-br from-indigo-50/90 via-white to-blue-50/50 shadow-sm p-6">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-indigo-100/80">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                      <UsersRound className="h-4 w-4" />
                    </div>
                    <h3 className="text-lg font-black text-indigo-950">
                      Link Sibling Scholars (Cross-Class Filtering)
                    </h3>
                  </div>
                  <p className="text-xs text-indigo-900/70 max-w-2xl">
                    Filter by class for both scholars independently to quickly find and connect siblings in different grades (e.g. Nursery + 5th Grade). Linking unifies parent fee dashboards and family receipts.
                  </p>
                </div>
                <Badge variant="outline" className="border-indigo-200 text-indigo-800 bg-white font-mono text-xs">
                  {verifiedSiblingGroups.length} Active Family Groups
                </Badge>
              </div>

              <div className="grid gap-4 md:grid-cols-2 pt-5">
                {/* Scholar A Selector */}
                <div className="p-4 rounded-2xl bg-white border border-indigo-100 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-indigo-700">
                      First Student (Scholar A)
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      {siblingCandidatesA.length} available
                    </span>
                  </div>

                  {/* Class Filter A */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-500">Filter By Class</label>
                    <Select value={siblingClassA} onValueChange={(val) => { setSiblingClassA(val); setSiblingStudentA(''); }}>
                      <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-slate-200 text-xs">
                        <SelectValue placeholder="All Classes" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="all">All Classes &amp; Grades</SelectItem>
                        {sortedClasses.map((c) => (
                          <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Student Select A */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-500">Select Student *</label>
                    <Select value={siblingStudentA} onValueChange={setSiblingStudentA}>
                      <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold">
                        <SelectValue placeholder="Choose First Student..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl max-h-60">
                        {siblingCandidatesA.map((st) => (
                          <SelectItem key={st.id} value={st.id}>
                            {st.name} · {st.admissionNo} ({st.className || 'Class N/A'})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Scholar B Selector */}
                <div className="p-4 rounded-2xl bg-white border border-indigo-100 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-indigo-700">
                      Second Student (Sibling / Scholar B)
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">
                      {siblingCandidatesB.length} available
                    </span>
                  </div>

                  {/* Class Filter B */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-500">Filter By Class</label>
                    <Select value={siblingClassB} onValueChange={(val) => { setSiblingClassB(val); setSiblingStudentB(''); }}>
                      <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-slate-200 text-xs">
                        <SelectValue placeholder="All Classes" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="all">All Classes &amp; Grades</SelectItem>
                        {sortedClasses.map((c) => (
                          <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Student Select B */}
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-500">Select Sibling *</label>
                    <Select value={siblingStudentB} onValueChange={setSiblingStudentB}>
                      <SelectTrigger className="h-11 rounded-xl bg-slate-50 border-slate-200 text-xs font-bold">
                        <SelectValue placeholder="Choose Sibling Student..." />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl max-h-60">
                        {siblingCandidatesB.map((st) => (
                          <SelectItem key={st.id} value={st.id}>
                            {st.name} · {st.admissionNo} ({st.className || 'Class N/A'})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-indigo-100/80 mt-4">
                <div>
                  {siblingSaveState ? (
                    <p className="text-xs font-bold text-indigo-950 flex items-center gap-1.5" role="status">
                      <Sparkles className="h-3.5 w-3.5 text-indigo-600" /> {siblingSaveState}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Both scholars will be designated with verified sibling status across the ERP.
                    </p>
                  )}
                </div>
                <Button
                  className="h-11 rounded-xl font-black text-xs uppercase tracking-wider bg-indigo-600 hover:bg-indigo-700 text-white px-6 shadow-md shadow-indigo-200"
                  disabled={!siblingStudentA || !siblingStudentB || siblingStudentA === siblingStudentB}
                  onClick={async () => {
                    const first = (students || []).find((student) => student.id === siblingStudentA);
                    const second = (students || []).find((student) => student.id === siblingStudentB);
                    if (!first || !second || first.branchId !== second.branchId) {
                      setSiblingSaveState('Choose two students belonging to the same branch.');
                      return;
                    }
                    try {
                      setSiblingSaveState('Saving verified sibling link…');
                      const groupId = first.siblingGroupId || second.siblingGroupId || `family-${first.branchId}-${[first.id, second.id].sort().join('-')}`;
                      await updateStudentsBatch([
                        { id: first.id, data: { siblingGroupId: groupId, siblingGroupVerified: true } },
                        { id: second.id, data: { siblingGroupId: groupId, siblingGroupVerified: true } },
                      ]);
                      const linkedStudents = [first, second];
                      const linkedPortalIds = new Set<string>();
                      for (const student of linkedStudents) {
                        if (student.portalUserId) linkedPortalIds.add(student.portalUserId);
                        if (student.userId) linkedPortalIds.add(student.userId);
                        (allUsers || []).filter((profile: any) => profile.studentId === student.id).forEach((profile: any) => {
                          if (profile.uid) linkedPortalIds.add(profile.uid);
                        });
                      }
                      if (firestore && linkedPortalIds.size) {
                        await Promise.all(Array.from(linkedPortalIds).map((uid) =>
                          updateDoc(doc(firestore, 'users', uid), { siblingGroupId: groupId, siblingGroupVerified: true })
                        ));
                      }
                      setSiblingSaveState(`Verified sibling link saved for ${first.name} and ${second.name}.`);
                      setSiblingStudentA('');
                      setSiblingStudentB('');
                    } catch (error: any) {
                      setSiblingSaveState(error?.message || 'Could not save sibling link.');
                    }
                  }}
                >
                  <Link2 className="h-4 w-4 mr-2" /> Mark as Siblings
                </Button>
              </div>
            </Card>

            {/* List of Existing Verified Sibling Groups */}
            <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm p-6 space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h4 className="text-base font-black text-slate-900">
                    Existing Linked Sibling Groups ({verifiedSiblingGroups.length})
                  </h4>
                  <p className="text-xs text-slate-500">
                    Manage established sibling pairs and families. You can remove individual scholars from a group if needed.
                  </p>
                </div>
                <div className="w-full sm:w-72">
                  <Input
                    placeholder="Search by student name or admission..."
                    value={siblingSearch}
                    onChange={(e) => setSiblingSearch(e.target.value)}
                    className="h-10 text-xs rounded-xl bg-slate-50 border-slate-200"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {verifiedSiblingGroups
                  .filter((group) => {
                    if (!siblingSearch.trim()) return true;
                    const q = siblingSearch.toLowerCase();
                    return group.members.some(
                      (m) =>
                        m.name.toLowerCase().includes(q) ||
                        m.admissionNo.toLowerCase().includes(q) ||
                        (m.fatherName && m.fatherName.toLowerCase().includes(q))
                    );
                  })
                  .map((group) => (
                    <div
                      key={group.groupId}
                      className="p-4 rounded-2xl border border-indigo-100 bg-indigo-50/30 hover:bg-indigo-50/60 transition-all space-y-3"
                    >
                      <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
                        <div className="flex items-center gap-2">
                          <UsersRound className="h-4 w-4 text-indigo-700" />
                          <span className="text-xs font-black text-indigo-950">
                            Family Group: {group.members[0]?.fatherName ? `Ward of ${group.members[0].fatherName}` : group.groupId.slice(-8)}
                          </span>
                        </div>
                        <Badge className="bg-emerald-600 text-white text-[10px] font-black px-2 py-0.5">
                          Verified Sibling
                        </Badge>
                      </div>

                      <div className="space-y-2">
                        {group.members.map((member) => (
                          <div
                            key={member.id}
                            className="flex items-center justify-between p-2 rounded-xl bg-white border border-indigo-100/70 text-xs"
                          >
                            <div className="space-y-0.5">
                              <p className="font-bold text-slate-900">
                                {member.name}
                                <span className="ml-2 font-mono text-[10px] text-slate-500">
                                  ({member.admissionNo})
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-500 font-medium">
                                Class: <strong className="text-slate-800">{member.className || 'N/A'}</strong>
                                {member.section && ` · Sec ${member.section}`}
                                {member.fatherName && ` · F: ${member.fatherName}`}
                              </p>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleUnlinkSibling(member)}
                              className="h-8 px-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 text-[11px] font-bold rounded-lg"
                              title="Unlink this scholar from the family group"
                            >
                              <Unlink className="h-3.5 w-3.5 mr-1" /> Unlink
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                {verifiedSiblingGroups.length === 0 && (
                  <div className="col-span-2 py-10 text-center text-xs text-slate-400">
                    No sibling groups linked yet. Select scholars above to link them.
                  </div>
                )}
              </div>
            </Card>
          </TabsContent>
        )}

        {/* Tab 4: Student Houses & Leaderboard */}
        <TabsContent value="houses" className="m-0 focus-visible:ring-0 space-y-6">
          <StudentHouseManagementHub />
        </TabsContent>
      </Tabs>

      {/* Student Deactivation Dialog */}
      <Dialog open={!!deactivatingStudent} onOpenChange={(open) => !open && setDeactivatingStudent(null)}>
        <DialogContent className="sm:max-w-[480px] rounded-3xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-black flex items-center gap-2 text-rose-700">
              <UserX className="h-5 w-5" /> Deactivate Student Record
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Record deactivation reason and date for <strong className="text-slate-900">{deactivatingStudent?.name}</strong> ({deactivatingStudent?.admissionNo}). The student will be archived from active attendance and fee rolls.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">Official Deactivation Reason *</label>
              <Select value={deactivationReason} onValueChange={setDeactivationReason}>
                <SelectTrigger className="h-10 rounded-xl">
                  <SelectValue placeholder="Select reason" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Transfer Certificate (TC) Issued">Transfer Certificate (TC) Issued</SelectItem>
                  <SelectItem value="Family Relocation / Migration">Family Relocation / Migration</SelectItem>
                  <SelectItem value="Dropped Out / Discontinued">Dropped Out / Discontinued</SelectItem>
                  <SelectItem value="Prolonged Absenteeism">Prolonged Absenteeism</SelectItem>
                  <SelectItem value="Fee Non-Compliance / Defaulter">Fee Non-Compliance / Defaulter</SelectItem>
                  <SelectItem value="Disciplinary Expulsion">Disciplinary Expulsion</SelectItem>
                  <SelectItem value="Other Official Reason">Other Official Reason</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">Dispatch / TC Reference Notes</label>
              <Input
                placeholder="e.g., TC Book No. 14 / Folio 289, issued on request"
                value={deactivationNotes}
                onChange={(e) => setDeactivationNotes(e.target.value)}
                className="h-10 rounded-xl"
              />
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setDeactivatingStudent(null)} className="rounded-xl font-bold text-xs">
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmDeactivation}
              disabled={isUpdatingStatus}
              className="rounded-xl font-bold text-xs uppercase bg-rose-600 hover:bg-rose-700"
            >
              {isUpdatingStatus ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <UserX className="h-4 w-4 mr-1" />}
              Confirm Deactivation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
