'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useUser } from '@/firebase';
import { useFirestore } from '@/firebase/provider';
import { collection, doc, onSnapshot, query, where, setDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  Contact,
  UserPlus,
  Users,
  Search,
  Plus,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Phone,
  Mail,
  FileSpreadsheet,
  Building2,
  ShieldCheck,
  UserCheck,
  LogOut,
  AlertCircle,
  HelpCircle,
  Sparkles,
  FileText,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { cleanFirestoreData } from '@/lib/utils';
import type { AdmissionEnquiry, VisitorLog, GatePass, CallLog, PostalRecord, FrontDeskComplaint } from '@/lib/types';
import { downloadGatePassPdf } from '@/lib/gate-pass-pdf';
import { getOrderedClassList } from '@/lib/class-order-helper';

export function ReceptionHub() {
  const db = useFirestore();
  const { user } = useUser();
  const { currentBranchId, currentUserProfile, currentUserRole, selectedUserIdForAdmin, addStudent, classFees, students = [], employees = [] } = useData();
  const { toast } = useToast();

  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || 'main_branch';
  const isAdmin = currentUserRole === 'admin' || (currentUserRole as string) === 'superadmin';

  const [activeTab, setActiveTab] = React.useState<'enquiries' | 'visitors' | 'gate_pass' | 'calls' | 'postal' | 'complaints'>('enquiries');

  // Firestore collections state
  const [enquiries, setEnquiries] = React.useState<AdmissionEnquiry[]>([]);
  const [visitors, setVisitors] = React.useState<VisitorLog[]>([]);
  const [gatePasses, setGatePasses] = React.useState<GatePass[]>([]);
  const [callLogs, setCallLogs] = React.useState<CallLog[]>([]);
  const [postalRecords, setPostalRecords] = React.useState<PostalRecord[]>([]);
  const [complaints, setComplaints] = React.useState<FrontDeskComplaint[]>([]);
  const [publicSchoolEnquiries, setPublicSchoolEnquiries] = React.useState<any[]>([]);
  const [publicEnquiriesLoading, setPublicEnquiriesLoading] = React.useState(false);
  const [publicEnquiriesError, setPublicEnquiriesError] = React.useState('');

  // Search & filter
  const [searchQuery, setSearchQuery] = React.useState('');

  // Dialog states
  const [isNewEnquiryOpen, setIsNewEnquiryOpen] = React.useState(false);
  const [isNewVisitorOpen, setIsNewVisitorOpen] = React.useState(false);
  const [isNewGatePassOpen, setIsNewGatePassOpen] = React.useState(false);
  const [isNewCallOpen, setIsNewCallOpen] = React.useState(false);
  const [isNewComplaintOpen, setIsNewComplaintOpen] = React.useState(false);

  // Form states - Enquiry
  const [candidateName, setCandidateName] = React.useState('');
  const [fatherName, setFatherName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [classApplying, setClassApplying] = React.useState('Class 1st');
  const [academicSession, setAcademicSession] = React.useState('2026-2027');
  const [previousSchool, setPreviousSchool] = React.useState('');
  const [enquiryNotes, setEnquiryNotes] = React.useState('');
  const [motherName, setMotherName] = React.useState('');
  const [studentGender, setStudentGender] = React.useState<'Male' | 'Female' | 'Other'>('Male');
  const [studentDob, setStudentDob] = React.useState('');
  const [studentAddress, setStudentAddress] = React.useState('');
  const [studentCity, setStudentCity] = React.useState('');
  const [studentState, setStudentState] = React.useState('Punjab');
  const [studentPincode, setStudentPincode] = React.useState('');
  const [studentSection, setStudentSection] = React.useState('A');

  // Form states - Visitor
  const [visitorName, setVisitorName] = React.useState('');
  const [visitorPhone, setVisitorPhone] = React.useState('');
  const [visitorPurpose, setVisitorPurpose] = React.useState('');
  const [whomToMeet, setWhomToMeet] = React.useState('');
  const [whomToMeetType, setWhomToMeetType] = React.useState<'Staff' | 'Principal' | 'Student' | 'Office'>('Staff');

  // Quick Database Selectors
  const [gatePassClassFilter, setGatePassClassFilter] = React.useState('ALL');
  const [gatePassSelectedStudentId, setGatePassSelectedStudentId] = React.useState('');
  const [visitorWhomMeetType, setVisitorWhomMeetType] = React.useState<'Staff' | 'Student'>('Staff');
  const [visitorClassFilter, setVisitorClassFilter] = React.useState('ALL');
  const [visitorSelectedStudentId, setVisitorSelectedStudentId] = React.useState('');
  const [complaintClassFilter, setComplaintClassFilter] = React.useState('ALL');
  const [callClassFilter, setCallClassFilter] = React.useState('ALL');

  const availableClasses = React.useMemo(() => {
    const fromStudents = (students || []).map(s => s.className || s.currentClass || '').filter(Boolean);
    return getOrderedClassList(classFees, fromStudents);
  }, [classFees, students]);

  // Form states - Gate Pass
  const [passPersonName, setPassPersonName] = React.useState('');
  const [passType, setPassType] = React.useState<'Student' | 'Staff' | 'Visitor'>('Student');
  const [passClassName, setPassClassName] = React.useState('');
  const [passReason, setPassReason] = React.useState('');
  const [passReturnTime, setPassReturnTime] = React.useState('');

  // Form states - Call Log
  const [callerName, setCallerName] = React.useState('');
  const [callPhone, setCallPhone] = React.useState('');
  const [callType, setCallType] = React.useState<'Incoming' | 'Outgoing'>('Incoming');
  const [callPurpose, setCallPurpose] = React.useState('');
  const [callNotes, setCallNotes] = React.useState('');

  // Form states - Complaint
  const [compName, setCompName] = React.useState('');
  const [compPhone, setCompPhone] = React.useState('');
  const [compCategory, setCompCategory] = React.useState<'Academic' | 'Transport' | 'Facilities' | 'Staff' | 'Fee' | 'General'>('General');
  const [compDesc, setCompDesc] = React.useState('');

  // Subscribe to collections
  React.useEffect(() => {
    if (!db || !branchId) return;

    const enqQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'reception_enquiries')
      : query(collection(db, 'reception_enquiries'), where('branchId', '==', branchId));

    const visQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'reception_visitors')
      : query(collection(db, 'reception_visitors'), where('branchId', '==', branchId));

    const gpQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'reception_gate_passes')
      : query(collection(db, 'reception_gate_passes'), where('branchId', '==', branchId));

    const clQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'reception_calls')
      : query(collection(db, 'reception_calls'), where('branchId', '==', branchId));

    const compQ = isAdmin && !selectedUserIdForAdmin
      ? collection(db, 'reception_complaints')
      : query(collection(db, 'reception_complaints'), where('branchId', '==', branchId));

    const unsubEnq = onSnapshot(enqQ, snap => {
      setEnquiries(snap.docs.map(d => ({ id: d.id, ...d.data() } as AdmissionEnquiry)));
    });
    const unsubVis = onSnapshot(visQ, snap => {
      setVisitors(snap.docs.map(d => ({ id: d.id, ...d.data() } as VisitorLog)));
    });
    const unsubGp = onSnapshot(gpQ, snap => {
      setGatePasses(snap.docs.map(d => ({ id: d.id, ...d.data() } as GatePass)));
    });
    const unsubCl = onSnapshot(clQ, snap => {
      setCallLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as CallLog)));
    });
    const unsubComp = onSnapshot(compQ, snap => {
      setComplaints(snap.docs.map(d => ({ id: d.id, ...d.data() } as FrontDeskComplaint)));
    });

    return () => {
      unsubEnq();
      unsubVis();
      unsubGp();
      unsubCl();
      unsubComp();
    };
  }, [db, branchId, isAdmin, selectedUserIdForAdmin]);

  const loadPublicSchoolEnquiries = React.useCallback(async () => {
    if (!user) return;
    setPublicEnquiriesLoading(true); setPublicEnquiriesError('');
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/school-inquiries', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Unable to load school enquiries');
      setPublicSchoolEnquiries(data.inquiries || []);
    } catch (error: unknown) { setPublicEnquiriesError((error instanceof Error ? error.message : String(error)) || 'Unable to load school enquiries'); }
    finally { setPublicEnquiriesLoading(false); }
  }, [user]);
  React.useEffect(() => { loadPublicSchoolEnquiries(); }, [loadPublicSchoolEnquiries]);

  const updatePublicEnquiryStatus = async (item: any, status: string) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/school-inquiries', { method: 'PATCH', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: item.id, status, notes: item.notes || '' }) });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Unable to update enquiry');
      setPublicSchoolEnquiries(rows => rows.map(row => row.id === item.id ? { ...row, status } : row));
      toast({ title: 'Enquiry updated', description: (item.inquiryNo || item.studentName) + ': ' + status });
    } catch (error: unknown) { toast({ variant: 'destructive', title: 'Update failed', description: (error instanceof Error ? error.message : String(error)) || 'Unable to update enquiry' }); }
  };

  // Handle Create Enquiry
  const handleCreateEnquiry = async () => {
    if (!candidateName.trim() || !fatherName.trim() || !phone.trim()) {
      toast({ variant: 'destructive', title: 'Missing details', description: 'Please provide student name, father/guardian name and contact number.' });
      return;
    }
    if (!db) return;

    try {
      const id = `enq-${Date.now()}`;
      const record: any = {
        id,
        branchId,
        candidateName: candidateName.trim(),
        fatherName: fatherName.trim(),
        phone: phone.trim(),
        gender: studentGender,
        classApplyingFor: classApplying,
        academicSession,
        status: 'Enquired',
        enquiryDate: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      };
      if (motherName.trim()) record.motherName = motherName.trim();
      if (studentDob) record.dateOfBirth = studentDob;
      if (studentAddress.trim()) record.address = studentAddress.trim();
      if (studentCity.trim()) record.city = studentCity.trim();
      if (studentState.trim()) record.state = studentState.trim();
      if (studentPincode.trim()) record.pincode = studentPincode.trim();
      if (studentSection.trim()) record.section = studentSection.trim();
      if (email.trim()) record.email = email.trim();
      if (previousSchool.trim()) record.previousSchool = previousSchool.trim();
      if (enquiryNotes.trim()) record.notes = enquiryNotes.trim();

      await setDoc(doc(db, 'reception_enquiries', id), cleanFirestoreData(record));
      toast({ title: 'Admission Enquiry Saved', description: `Enquiry logged for ${candidateName}.` });
      setIsNewEnquiryOpen(false);
      setCandidateName('');
      setFatherName('');
      setMotherName('');
      setPhone('');
      setStudentGender('Male');
      setStudentDob('');
      setStudentAddress('');
      setStudentCity('');
      setStudentState('Punjab');
      setStudentPincode('');
      setStudentSection('A');
      setEmail('');
      setPreviousSchool('');
      setEnquiryNotes('');
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Failed to save', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  // Convert approved enquiry to canonical Student record
  const handleConvertEnquiryToStudent = async (enquiry: AdmissionEnquiry) => {
    if (!db) return;
    if (enquiry.registeredStudentId) {
      toast({ title: 'Already registered', description: `This enquiry is linked to admission number ${enquiry.registeredStudentId}.` });
      return;
    }
    const matchedClass = classFees?.find(c => c.name?.trim().toLowerCase() === enquiry.classApplyingFor.trim().toLowerCase() || c.className?.trim().toLowerCase() === enquiry.classApplyingFor.trim().toLowerCase());
    const missing = [
      !matchedClass ? 'a matching class master' : '',
      !enquiry.fatherName?.trim() ? 'father/guardian name' : '',
      !enquiry.gender ? 'gender' : '',
      !enquiry.dateOfBirth ? 'date of birth' : '',
      !enquiry.address?.trim() ? 'address' : '',
      !enquiry.city?.trim() ? 'city' : '',
      !enquiry.state?.trim() ? 'state' : '',
      !enquiry.pincode?.trim() ? 'PIN code' : '',
      !enquiry.section?.trim() ? 'section' : '',
    ].filter(Boolean);
    if (missing.length) {
      toast({ variant: 'destructive', title: 'Admission details incomplete', description: `Update the enquiry with: ${missing.join(', ')}. No student record was created.` });
      return;
    }
    try {
      const admissionNo = `SGPC-${enquiry.id.replace(/^enq-/, '')}`;
      const existingStudent = students.find(student => student.admissionNo === admissionNo);
      if (!existingStudent) {
        await addStudent({
          name: enquiry.candidateName,
          fatherName: enquiry.fatherName.trim(),
          motherName: enquiry.motherName || '',
          phoneNumber: enquiry.phone,
          email: enquiry.email || '',
          classId: matchedClass!.id,
          className: matchedClass!.name || matchedClass!.className || enquiry.classApplyingFor,
          section: enquiry.section!.trim(),
          admissionNo,
          studentType: 'New',
          academicYear: enquiry.academicSession,
          status: 'Active',
          gender: enquiry.gender,
          address: enquiry.address!.trim(),
          city: enquiry.city!.trim(),
          state: enquiry.state!.trim(),
          pincode: enquiry.pincode!.trim(),
          dateOfBirth: enquiry.dateOfBirth!,
          admissionDate: new Date().toISOString().slice(0, 10),
          admissionCategory: 'General',
          photoUrl: null,
        });
      }
      await updateDoc(doc(db, 'reception_enquiries', enquiry.id), {
        status: 'Approved',
        registeredStudentId: admissionNo,
      });
      toast({
        title: existingStudent ? 'Admission link repaired' : 'Student record created',
        description: `${enquiry.candidateName} is linked to admission number ${admissionNo}.`,
      });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Enrollment Error', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  // Handle New Visitor
  const handleCreateVisitor = async () => {
    if (!visitorName.trim() || !whomToMeet.trim()) {
      toast({ variant: 'destructive', title: 'Required Fields', description: 'Enter visitor name and person to meet.' });
      return;
    }
    if (!db) return;
    try {
      const id = `vis-${Date.now()}`;
      const record: VisitorLog = {
        id,
        branchId,
        visitorName: visitorName.trim(),
        phone: visitorPhone.trim(),
        purpose: visitorPurpose.trim(),
        whomToMeet: whomToMeet.trim(),
        whomToMeetType,
        checkInTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        passNumber: `VP-${Date.now().toString().slice(-4)}`,
        status: 'Checked-In',
        recordedBy: currentUserProfile?.displayName || 'Receptionist',
        date: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'reception_visitors', id), cleanFirestoreData(record));
      toast({ title: 'Visitor Checked In', description: `Issued Pass #${record.passNumber}` });
      setIsNewVisitorOpen(false);
      setVisitorName('');
      setVisitorPhone('');
      setVisitorPurpose('');
      setWhomToMeet('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Check out visitor
  const handleCheckOutVisitor = async (id: string) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'reception_visitors', id), {
        status: 'Checked-Out',
        checkOutTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      toast({ title: 'Visitor Checked Out' });
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Handle Create Gate Pass
  const handleCreateGatePass = async () => {
    if (!passPersonName.trim() || !passReason.trim()) {
      toast({ variant: 'destructive', title: 'Required Fields', description: 'Enter person name and reason for departure.' });
      return;
    }
    if (!db) return;
    try {
      const id = `gp-${Date.now()}`;
      const record: any = {
        id,
        branchId,
        passNumber: `GP-${Date.now().toString().slice(-4)}`,
        passType,
        personName: passPersonName.trim(),
        reason: passReason.trim(),
        outTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: 'Active',
        approvedBy: currentUserProfile?.uid || 'security',
        approvedByName: currentUserProfile?.displayName || 'Gate Security',
        date: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      };
      if (passClassName.trim()) {
        record.className = passClassName.trim();
      }
      if (passReturnTime.trim()) {
        record.expectedReturnTime = passReturnTime.trim();
      }
      await setDoc(doc(db, 'reception_gate_passes', id), cleanFirestoreData(record));
      toast({ title: 'Gate Pass Issued', description: `Pass #${record.passNumber} generated.` });
      setIsNewGatePassOpen(false);
      setPassPersonName('');
      setPassReason('');
      setPassClassName('');
      setPassReturnTime('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Handle Create Call Log
  const handleCreateCall = async () => {
    if (!callerName.trim() || !callPhone.trim()) {
      toast({ variant: 'destructive', title: 'Required Fields', description: 'Enter contact name and phone number.' });
      return;
    }
    if (!db) return;
    try {
      const id = `cl-${Date.now()}`;
      const record: CallLog = {
        id,
        branchId,
        callerName: callerName.trim(),
        phone: callPhone.trim(),
        callType,
        purpose: callPurpose.trim(),
        notes: callNotes.trim(),
        recordedBy: currentUserProfile?.displayName || 'Reception',
        date: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'reception_calls', id), cleanFirestoreData(record));
      toast({ title: 'Call Log Recorded' });
      setIsNewCallOpen(false);
      setCallerName('');
      setCallPhone('');
      setCallPurpose('');
      setCallNotes('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Handle Create Complaint
  const handleCreateComplaint = async () => {
    if (!compName.trim() || !compDesc.trim()) {
      toast({ variant: 'destructive', title: 'Required Fields', description: 'Enter complainant name and details.' });
      return;
    }
    if (!db) return;
    try {
      const id = `comp-${Date.now()}`;
      const record: FrontDeskComplaint = {
        id,
        branchId,
        complaintNumber: `CMP-${Date.now().toString().slice(-4)}`,
        complainantName: compName.trim(),
        phone: compPhone.trim(),
        category: compCategory,
        description: compDesc.trim(),
        status: 'Pending',
        date: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'reception_complaints', id), cleanFirestoreData(record));
      toast({ title: 'Complaint Ticket Created', description: `Docket #${record.complaintNumber}` });
      setIsNewComplaintOpen(false);
      setCompName('');
      setCompPhone('');
      setCompDesc('');
    } catch (e: unknown) {
      toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
    }
  };

  // Export Enquiries to Excel
  const handleExportEnquiries = () => {
    if (!enquiries.length) return;
    const data = enquiries.map(e => ({
      'Candidate Name': e.candidateName,
      'Father Name': e.fatherName,
      'Contact Phone': e.phone,
      'Class': e.classApplyingFor,
      'Academic Session': e.academicSession,
      'Status': e.status,
      'Enquiry Date': e.enquiryDate,
      'Enrolled Admission No': e.registeredStudentId || 'N/A',
      'Notes': e.notes || '',
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Admission Enquiries');
    XLSX.writeFile(wb, `Admission_Enquiries_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border border-teal-500/20 bg-gradient-to-r from-slate-950 via-teal-950 to-slate-900 p-6 md:p-8 text-white shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Badge className="bg-teal-500/20 text-teal-300 border border-teal-500/30 text-xs font-bold">
              Reception & Front Desk Management
            </Badge>
            <Badge className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1">
              <ShieldCheck className="h-3 w-3" /> Real-time Registry
            </Badge>
          </div>
          <h1 className="text-2xl md:text-3xl font-black tracking-tight text-white">
            Reception Desk & Admission Enquiries
          </h1>
          <p className="text-xs md:text-sm text-white/80 max-w-2xl font-medium">
            Streamlined front-office operations: Admission enquiry lead tracking, visitor badges, gate passes, call registers, and parent grievance dockets.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            onClick={() => setIsNewEnquiryOpen(true)}
            className="h-10 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700 text-white font-bold text-xs gap-2 shadow-lg"
          >
            <UserPlus className="h-4 w-4" />
            <span>New Admission Enquiry</span>
          </Button>
          <Button
            onClick={() => setIsNewVisitorOpen(true)}
            variant="outline"
            className="h-10 rounded-2xl border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold text-xs gap-2"
          >
            <Contact className="h-4 w-4" />
            <span>Log Visitor</span>
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="space-y-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-1.5 rounded-2xl shadow-sm overflow-x-auto">
          <TabsList className="bg-transparent h-auto w-full flex justify-start gap-1 p-0">
            <TabsTrigger value="enquiries" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-teal-600 data-[state=active]:text-white">
              <UserPlus className="w-4 h-4" /> Enquiries & Leads ({enquiries.length})
            </TabsTrigger>
            <TabsTrigger value="public_school_enquiries" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-teal-600 data-[state=active]:text-white" onClick={loadPublicSchoolEnquiries}>
              <Building2 className="w-4 h-4" /> School Website Enquiries ({publicSchoolEnquiries.length})
            </TabsTrigger>
            <TabsTrigger value="visitors" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-teal-600 data-[state=active]:text-white">
              <Users className="w-4 h-4" /> Visitors ({visitors.filter(v => v.status === 'Checked-In').length} Active)
            </TabsTrigger>
            <TabsTrigger value="gate_pass" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-teal-600 data-[state=active]:text-white">
              <LogOut className="w-4 h-4" /> Gate Passes ({gatePasses.length})
            </TabsTrigger>
            <TabsTrigger value="calls" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-teal-600 data-[state=active]:text-white">
              <Phone className="w-4 h-4" /> Call Logs ({callLogs.length})
            </TabsTrigger>
            <TabsTrigger value="complaints" className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-teal-600 data-[state=active]:text-white">
              <AlertCircle className="w-4 h-4" /> Grievance Dockets ({complaints.length})
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="public_school_enquiries" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between gap-3">
              <div><CardTitle className="text-base font-black text-slate-900">School Website Enquiry Register</CardTitle><CardDescription className="text-xs text-slate-500">Registered-branch enquiries appear in that branch reception desk. Enquiries for schools without a registered branch account remain visible to central Admin and Secretary Education.</CardDescription></div>
              <Button size="sm" variant="outline" onClick={loadPublicSchoolEnquiries} disabled={publicEnquiriesLoading} className="gap-2"><Sparkles className={publicEnquiriesLoading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} /> Refresh</Button>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {publicEnquiriesError && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">{publicEnquiriesError}</div>}
              {publicEnquiriesLoading ? <div className="py-12 text-center text-sm text-slate-500">Loading website enquiries…</div> : publicSchoolEnquiries.length === 0 ? <div className="py-12 text-center text-sm text-slate-500">No website enquiries are available for this account.</div> : publicSchoolEnquiries.map(item => (
                <div key={item.id} className="rounded-2xl border border-slate-200 p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 space-y-1"><div className="flex flex-wrap items-center gap-2"><span className="font-black text-slate-900">{item.studentName}</span><Badge variant="outline">{item.status || 'New'}</Badge><Badge className="bg-sky-100 text-sky-800">{item.inquiryNo || 'Website enquiry'}</Badge></div>
                    <p className="text-xs text-slate-600">Parent: <b>{item.parentName}</b> · Class: <b>{item.classApplyingFor}</b> · Phone: <b>{item.phone}</b></p>
                    <p className="text-xs text-slate-500"><b>{item.schoolName}</b>{item.city ? ' · ' + item.city : ''}{item.branchId ? ' · Branch ' + item.branchId : ''} · {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}</p>
                    {item.message && <p className="text-xs text-slate-600 rounded-lg bg-slate-50 p-2">{item.message}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2"><Button asChild size="sm" className="bg-emerald-600 text-white"><a href={'tel:' + item.phone}><Phone className="mr-1 h-4 w-4" /> Call</a></Button>
                    <Select value={item.status || 'New'} onValueChange={value => updatePublicEnquiryStatus(item, value)}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent>{['New', 'Contacted', 'Visit Scheduled', 'Admitted', 'Not Interested', 'Closed'].map(status => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent></Select>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 1: ENQUIRIES */}
        <TabsContent value="enquiries" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Admission Enquiries & Lead Pipeline</CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Track prospective student leads. Approved leads convert into enrolled student profiles automatically.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportEnquiries}
                  className="h-9 rounded-xl font-bold text-xs gap-2 border-slate-200"
                >
                  <Download className="h-3.5 w-3.5 text-teal-600" /> Export Excel
                </Button>
                <Button
                  size="sm"
                  onClick={() => setIsNewEnquiryOpen(true)}
                  className="h-9 rounded-xl font-bold text-xs gap-2 bg-teal-600 hover:bg-teal-700 text-white"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Enquiry
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50 border-b border-slate-100">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Candidate</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Guardian / Father</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Contact</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Target Class</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right pr-6">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {enquiries.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-32 text-center text-slate-400 text-xs">
                        No admission enquiries recorded yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    enquiries.map((enq) => (
                      <TableRow key={enq.id} className="hover:bg-teal-50/20">
                        <TableCell className="pl-6 font-bold text-xs text-slate-900">
                          {enq.candidateName}
                          <div className="text-[10px] text-muted-foreground font-normal">Date: {enq.enquiryDate}</div>
                        </TableCell>
                        <TableCell className="text-xs">{enq.fatherName}</TableCell>
                        <TableCell className="text-xs font-mono">{enq.phone}</TableCell>
                        <TableCell className="text-xs font-bold">{enq.classApplyingFor} ({enq.academicSession})</TableCell>
                        <TableCell className="text-center">
                          <Badge className={
                            enq.status === 'Approved' ? 'bg-emerald-500 text-white text-[9px]' :
                            enq.status === 'Follow-up' ? 'bg-amber-500 text-white text-[9px]' :
                            'bg-slate-200 text-slate-800 text-[9px]'
                          }>
                            {enq.status}
                          </Badge>
                          {enq.registeredStudentId && (
                            <div className="text-[9px] font-mono font-bold text-emerald-700 mt-0.5">Adm: {enq.registeredStudentId}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-right pr-6">
                          {enq.status !== 'Approved' ? (
                            <Button
                              size="sm"
                              onClick={() => handleConvertEnquiryToStudent(enq)}
                              className="h-8 rounded-xl font-bold text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white gap-1"
                            >
                              <UserCheck className="h-3.5 w-3.5" /> Approve &amp; Enroll
                            </Button>
                          ) : (
                            <Badge variant="outline" className="text-[10px] border-emerald-300 text-emerald-700 bg-emerald-50 font-bold">
                              Enrolled Student ✓
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: VISITORS */}
        <TabsContent value="visitors" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Campus Visitor Register</CardTitle>
                <CardDescription className="text-xs text-slate-500">Security gate logging with authorized check-in & check-out time tracking.</CardDescription>
              </div>
              <Button size="sm" onClick={() => setIsNewVisitorOpen(true)} className="h-9 rounded-xl font-bold text-xs gap-2 bg-teal-600 text-white">
                <Plus className="h-3.5 w-3.5" /> Log Visitor
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Pass #</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Visitor Name</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Contact</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Meeting With</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Purpose</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Timings</TableHead>
                    <TableHead className="text-right pr-6 text-[10px] font-black uppercase">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visitors.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="h-32 text-center text-slate-400 text-xs">No active campus visitors logged today.</TableCell></TableRow>
                  ) : (
                    visitors.map(v => (
                      <TableRow key={v.id}>
                        <TableCell className="pl-6 font-mono font-bold text-xs text-teal-700">{v.passNumber}</TableCell>
                        <TableCell className="font-bold text-xs">{v.visitorName}</TableCell>
                        <TableCell className="text-xs font-mono">{v.phone || '—'}</TableCell>
                        <TableCell className="text-xs">{v.whomToMeet} ({v.whomToMeetType})</TableCell>
                        <TableCell className="text-xs">{v.purpose}</TableCell>
                        <TableCell className="text-center text-xs">
                          In: {v.checkInTime} {v.checkOutTime ? `· Out: ${v.checkOutTime}` : ''}
                        </TableCell>
                        <TableCell className="text-right pr-6">
                          {v.status === 'Checked-In' ? (
                            <Button size="sm" variant="outline" onClick={() => handleCheckOutVisitor(v.id)} className="h-8 rounded-xl text-xs font-bold text-rose-600 border-rose-200">
                              Check Out
                            </Button>
                          ) : (
                            <Badge variant="outline" className="text-[9px] bg-slate-100">Checked Out</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: GATE PASS */}
        <TabsContent value="gate_pass" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Official Gate Passes</CardTitle>
                <CardDescription className="text-xs text-slate-500">Authorized exit permits for students and faculty.</CardDescription>
              </div>
              <Button size="sm" onClick={() => setIsNewGatePassOpen(true)} className="h-9 rounded-xl font-bold text-xs gap-2 bg-teal-600 text-white">
                <Plus className="h-3.5 w-3.5" /> Issue Gate Pass
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Pass #</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Person Name</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Type</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Reason</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Departure</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right pr-6">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {gatePasses.length === 0 ? (
                    <TableRow><TableCell colSpan={7} className="h-32 text-center text-slate-400 text-xs">No gate passes issued.</TableCell></TableRow>
                  ) : (
                    gatePasses.map(gp => (
                      <TableRow key={gp.id}>
                        <TableCell className="pl-6 font-mono font-bold text-xs text-teal-700">{gp.passNumber}</TableCell>
                        <TableCell className="font-bold text-xs">{gp.personName} {gp.className ? `(${gp.className})` : ''}</TableCell>
                        <TableCell className="text-xs"><Badge variant="outline">{gp.passType}</Badge></TableCell>
                        <TableCell className="text-xs">{gp.reason}</TableCell>
                        <TableCell className="text-xs font-mono">{gp.outTime}</TableCell>
                        <TableCell className="text-center"><Badge className="bg-emerald-600 text-white text-[9px]">{gp.status}</Badge></TableCell>
                        <TableCell className="text-right pr-6">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 px-2.5 rounded-xl font-bold text-xs gap-1.5 border-teal-300 text-teal-700 hover:bg-teal-50 shadow-2xs"
                            onClick={() => downloadGatePassPdf(gp, {
                              institutionName: currentUserProfile?.branchName,
                              branchAddress: (currentUserProfile as any)?.address,
                            })}
                          >
                            <FileText className="h-3.5 w-3.5 text-teal-600" />
                            <span>PDF</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: CALL LOGS */}
        <TabsContent value="calls" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Telephone Call Log</CardTitle>
                <CardDescription className="text-xs text-slate-500">Official incoming and outgoing telephony registers.</CardDescription>
              </div>
              <Button size="sm" onClick={() => setIsNewCallOpen(true)} className="h-9 rounded-xl font-bold text-xs gap-2 bg-teal-600 text-white">
                <Plus className="h-3.5 w-3.5" /> Log Call
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Caller / Contact</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Type</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Purpose</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Notes</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-right pr-6">Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {callLogs.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="h-32 text-center text-slate-400 text-xs">No telephony logs recorded.</TableCell></TableRow>
                  ) : (
                    callLogs.map(c => (
                      <TableRow key={c.id}>
                        <TableCell className="pl-6 font-bold text-xs">{c.callerName} ({c.phone})</TableCell>
                        <TableCell className="text-xs"><Badge variant={c.callType === 'Incoming' ? 'default' : 'secondary'}>{c.callType}</Badge></TableCell>
                        <TableCell className="text-xs font-semibold">{c.purpose}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{c.notes}</TableCell>
                        <TableCell className="text-right pr-6 text-xs font-mono">{c.date}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: COMPLAINTS */}
        <TabsContent value="complaints" className="space-y-4 m-0">
          <Card className="rounded-3xl border-slate-200/80 bg-white shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/80 border-b border-slate-100 py-4 px-6 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900">Front Desk Grievance Dockets</CardTitle>
                <CardDescription className="text-xs text-slate-500">Record visitor and parent concerns with tracked resolution.</CardDescription>
              </div>
              <Button size="sm" onClick={() => setIsNewComplaintOpen(true)} className="h-9 rounded-xl font-bold text-xs gap-2 bg-teal-600 text-white">
                <Plus className="h-3.5 w-3.5" /> File Complaint
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="pl-6 text-[10px] font-black uppercase">Docket #</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Complainant</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Category</TableHead>
                    <TableHead className="text-[10px] font-black uppercase">Details</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {complaints.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="h-32 text-center text-slate-400 text-xs">No grievances logged.</TableCell></TableRow>
                  ) : (
                    complaints.map(comp => (
                      <TableRow key={comp.id}>
                        <TableCell className="pl-6 font-mono font-bold text-xs text-rose-700">{comp.complaintNumber}</TableCell>
                        <TableCell className="font-bold text-xs">{comp.complainantName} ({comp.phone})</TableCell>
                        <TableCell className="text-xs"><Badge variant="outline">{comp.category}</Badge></TableCell>
                        <TableCell className="text-xs text-muted-foreground">{comp.description}</TableCell>
                        <TableCell className="text-center"><Badge className="bg-amber-500 text-white text-[9px]">{comp.status}</Badge></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* DIALOG: NEW ADMISSION ENQUIRY */}
      <Dialog open={isNewEnquiryOpen} onOpenChange={setIsNewEnquiryOpen}>
        <DialogContent className="max-w-lg rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">New Admission Enquiry</DialogTitle>
            <DialogDescription className="text-xs">Record prospective student information for upcoming academic intake.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-[10px] font-black uppercase">Candidate Name *</Label>
              <Input value={candidateName} onChange={e => setCandidateName(e.target.value)} placeholder="Student full name" className="rounded-xl h-10 mt-1" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Father / Guardian Name *</Label>
              <Input value={fatherName} onChange={e => setFatherName(e.target.value)} placeholder="Father name" className="rounded-xl h-10 mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] font-black uppercase">Mother Name</Label>
                <Input value={motherName} onChange={e => setMotherName(e.target.value)} placeholder="Mother name" className="rounded-xl h-10 mt-1" />
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase">Date of Birth</Label>
                <Input type="date" value={studentDob} onChange={e => setStudentDob(e.target.value)} className="rounded-xl h-10 mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] font-black uppercase">Gender</Label>
                <Select value={studentGender} onValueChange={(value: 'Male' | 'Female' | 'Other') => setStudentGender(value)}>
                  <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="Male">Male</SelectItem><SelectItem value="Female">Female</SelectItem><SelectItem value="Other">Other</SelectItem></SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase">Section</Label>
                <Input value={studentSection} onChange={e => setStudentSection(e.target.value)} placeholder="e.g. A" className="rounded-xl h-10 mt-1" />
              </div>
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Address</Label>
              <Input value={studentAddress} onChange={e => setStudentAddress(e.target.value)} placeholder="Residential address" className="rounded-xl h-10 mt-1" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div><Label className="text-[10px] font-black uppercase">City</Label><Input value={studentCity} onChange={e => setStudentCity(e.target.value)} className="rounded-xl h-10 mt-1" /></div>
              <div><Label className="text-[10px] font-black uppercase">State</Label><Input value={studentState} onChange={e => setStudentState(e.target.value)} className="rounded-xl h-10 mt-1" /></div>
              <div><Label className="text-[10px] font-black uppercase">PIN Code</Label><Input value={studentPincode} onChange={e => setStudentPincode(e.target.value)} inputMode="numeric" className="rounded-xl h-10 mt-1" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] font-black uppercase">Phone Number *</Label>
                <Input value={phone} onChange={e => setPhone(e.target.value)} placeholder="10-digit mobile" className="rounded-xl h-10 mt-1" />
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase">Class Applying For</Label>
                <Select value={classApplying} onValueChange={setClassApplying}>
                  <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    {(classFees?.map(c => c.name || c.className) || ['Class 1st', 'Class 2nd', 'Class 3rd', 'Class 4th', 'Class 5th', 'Class 6th', 'Class 7th', 'Class 8th', 'Class 9th', 'Class 10th', 'Class 11th', 'Class 12th']).map((cName, idx) => (
                      <SelectItem key={idx} value={cName || `Class ${idx + 1}`}>{cName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Previous School</Label>
              <Input value={previousSchool} onChange={e => setPreviousSchool(e.target.value)} placeholder="Previous institution name" className="rounded-xl h-10 mt-1" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Notes &amp; Requirements</Label>
              <Textarea value={enquiryNotes} onChange={e => setEnquiryNotes(e.target.value)} placeholder="Transport required, concession enquiry, hostel..." className="rounded-xl mt-1" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewEnquiryOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleCreateEnquiry} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold">Save Enquiry</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: NEW VISITOR */}
      <Dialog open={isNewVisitorOpen} onOpenChange={setIsNewVisitorOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">Log Campus Visitor</DialogTitle>
            <DialogDescription className="text-xs">Generate visitor entry badge and record arrival details.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-[10px] font-black uppercase">Visitor Name *</Label>
              <Input value={visitorName} onChange={e => setVisitorName(e.target.value)} placeholder="Full name" className="rounded-xl h-10 mt-1" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Phone Number</Label>
              <Input value={visitorPhone} onChange={e => setVisitorPhone(e.target.value)} placeholder="Mobile number" className="rounded-xl h-10 mt-1" />
            </div>
            <div className="space-y-2 p-3 bg-teal-50/50 border border-teal-200/60 rounded-2xl">
              <div className="flex items-center justify-between">
                <Label className="text-[10px] font-black uppercase text-teal-900">Whom to Meet (Quick Select from DB)</Label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setVisitorWhomMeetType('Staff')}
                    className={`px-2 py-0.5 rounded-lg text-[9px] font-bold ${visitorWhomMeetType === 'Staff' ? 'bg-teal-700 text-white' : 'bg-white text-slate-600 border'}`}
                  >
                    Faculty / Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisitorWhomMeetType('Student')}
                    className={`px-2 py-0.5 rounded-lg text-[9px] font-bold ${visitorWhomMeetType === 'Student' ? 'bg-teal-700 text-white' : 'bg-white text-slate-600 border'}`}
                  >
                    Student
                  </button>
                </div>
              </div>
              {visitorWhomMeetType === 'Staff' ? (
                <Select onValueChange={(empId) => {
                  const emp = employees.find(e => e.id === empId);
                  if (emp) setWhomToMeet(`${emp.name || emp.firstName || ''} (${emp.designation || 'Staff'})`.trim());
                }}>
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white"><SelectValue placeholder="Choose Staff / Faculty..." /></SelectTrigger>
                  <SelectContent className="rounded-xl max-h-48">
                    {(employees || []).map(emp => (
                      <SelectItem key={emp.id} value={emp.id}>{emp.name || emp.firstName} · {emp.designation || 'Staff'}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Select value={visitorClassFilter} onValueChange={(v) => { setVisitorClassFilter(v); setVisitorSelectedStudentId(''); }}>
                    <SelectTrigger className="h-9 rounded-xl text-xs bg-white"><SelectValue placeholder="All Classes" /></SelectTrigger>
                    <SelectContent className="rounded-xl max-h-48">
                      <SelectItem value="ALL">All Classes</SelectItem>
                      {availableClasses.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={visitorSelectedStudentId} onValueChange={(stId) => {
                    setVisitorSelectedStudentId(stId);
                    const st = students.find(s => s.id === stId);
                    if (st) setWhomToMeet(`${st.name} (Class: ${st.className || st.currentClass || 'N/A'}${st.section ? ` - ${st.section}` : ''})`);
                  }}>
                    <SelectTrigger className="h-9 rounded-xl text-xs bg-white font-bold"><SelectValue placeholder="Choose Student (Name & Class)..." /></SelectTrigger>
                    <SelectContent className="rounded-xl max-h-56">
                      {(students || [])
                        .filter(st => visitorClassFilter === 'ALL' || (st.className || st.currentClass || '') === visitorClassFilter)
                        .slice(0, 100)
                        .map(st => (
                          <SelectItem key={st.id} value={st.id} className="text-xs font-bold py-1.5">
                            <div className="flex flex-col">
                              <span className="text-slate-900">{st.name}</span>
                              <span className="text-[10px] text-teal-700 font-normal">
                                Class: {st.className || st.currentClass || 'N/A'}{st.section ? ` - ${st.section}` : ''} • Adm: {st.admissionNo || st.id}
                              </span>
                            </div>
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <Input value={whomToMeet} onChange={e => setWhomToMeet(e.target.value)} placeholder="Or type custom Person / Department..." className="rounded-xl h-9 mt-1 bg-white" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Purpose of Visit</Label>
              <Input value={visitorPurpose} onChange={e => setVisitorPurpose(e.target.value)} placeholder="Fee payment, meeting, inspection..." className="rounded-xl h-10 mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewVisitorOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleCreateVisitor} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold">Check In Visitor</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: NEW GATE PASS */}
      <Dialog open={isNewGatePassOpen} onOpenChange={(open) => { setIsNewGatePassOpen(open); if (!open) setGatePassSelectedStudentId(''); }}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">Issue Gate Pass</DialogTitle>
            <DialogDescription className="text-xs">Security gate release permit.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div>
              <Label className="text-[10px] font-black uppercase">Pass Type</Label>
              <Select value={passType} onValueChange={(v: any) => setPassType(v)}>
                <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-xl">
                  <SelectItem value="Student">Student Exit Pass</SelectItem>
                  <SelectItem value="Staff">Staff Duty Exit</SelectItem>
                  <SelectItem value="Visitor">Visitor Exit</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {passType === 'Student' && (
              <div className="space-y-2 p-3 bg-teal-50/50 border border-teal-200/60 rounded-2xl">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-black uppercase text-teal-900">Auto-Fill Enrolled Student</Label>
                  <Badge variant="outline" className="text-[9px] bg-white text-teal-700 border-teal-200">Zero Manual Typing</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Select value={gatePassClassFilter} onValueChange={(val) => { setGatePassClassFilter(val); setGatePassSelectedStudentId(''); }}>
                    <SelectTrigger className="h-9 rounded-xl text-xs bg-white font-bold"><SelectValue placeholder="All Classes" /></SelectTrigger>
                    <SelectContent className="rounded-xl max-h-48">
                      <SelectItem value="ALL">All Classes</SelectItem>
                      {availableClasses.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Select value={gatePassSelectedStudentId} onValueChange={(studentId) => {
                    setGatePassSelectedStudentId(studentId);
                    const s = students.find(st => st.id === studentId);
                    if (s) {
                      setPassPersonName(s.name);
                      setPassClassName(`${s.className || s.currentClass || ''}${s.section ? ` - ${s.section}` : ''}`.trim());
                    }
                  }}>
                    <SelectTrigger className="h-9 rounded-xl text-xs bg-white font-bold"><SelectValue placeholder="Select Student (Name & Class)..." /></SelectTrigger>
                    <SelectContent className="rounded-xl max-h-56">
                      {(students || [])
                        .filter(st => gatePassClassFilter === 'ALL' || (st.className || st.currentClass || '') === gatePassClassFilter)
                        .slice(0, 150)
                        .map(st => {
                          const cls = st.className || st.currentClass || 'Class';
                          const sec = st.section ? ` - ${st.section}` : '';
                          const adm = st.admissionNo ? ` • Adm: ${st.admissionNo}` : '';
                          return (
                            <SelectItem key={st.id} value={st.id} className="text-xs font-bold py-1.5">
                              <div className="flex flex-col">
                                <span className="text-slate-900 font-black">{st.name}</span>
                                <span className="text-[10px] text-teal-700 font-semibold">
                                  Class: {cls}{sec}{adm}
                                </span>
                              </div>
                            </SelectItem>
                          );
                        })}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {passType === 'Staff' && (
              <div className="space-y-1 p-3 bg-indigo-50/50 border border-indigo-200/60 rounded-2xl">
                <Label className="text-[10px] font-black uppercase text-indigo-900">Auto-Fill Faculty / Staff Member</Label>
                <Select onValueChange={(empId) => {
                  const emp = employees.find(e => e.id === empId);
                  if (emp) setPassPersonName(emp.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim());
                }}>
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white mt-1"><SelectValue placeholder="Select Staff Member..." /></SelectTrigger>
                  <SelectContent className="rounded-xl max-h-48">
                    {(employees || []).map(emp => (
                      <SelectItem key={emp.id} value={emp.id}>
                        {emp.name || emp.firstName} ({emp.designation || 'Staff'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div>
              <Label className="text-[10px] font-black uppercase">Person Name *</Label>
              <Input value={passPersonName} onChange={e => setPassPersonName(e.target.value)} placeholder="Full name (auto-filled or manual)" className="rounded-xl h-10 mt-1" />
            </div>
            {passType === 'Student' && (
              <div>
                <Label className="text-[10px] font-black uppercase">Class &amp; Section</Label>
                <Input value={passClassName} onChange={e => setPassClassName(e.target.value)} placeholder="e.g. 10th - A (auto-filled)" className="rounded-xl h-10 mt-1" />
              </div>
            )}
            <div>
              <Label className="text-[10px] font-black uppercase">Reason for Leaving Campus *</Label>
              <Input value={passReason} onChange={e => setPassReason(e.target.value)} placeholder="Medical appointment, family emergency, official duty..." className="rounded-xl h-10 mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewGatePassOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleCreateGatePass} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold">Issue Permit</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: NEW CALL */}
      <Dialog open={isNewCallOpen} onOpenChange={setIsNewCallOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">Log Telephony Call</DialogTitle>
            <DialogDescription className="text-xs">Record incoming enquiry or outgoing institutional call.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1 p-3 bg-teal-50/50 border border-teal-200/60 rounded-2xl">
              <Label className="text-[10px] font-black uppercase text-teal-900">Auto-Select Student / Guardian Contact</Label>
              <div className="grid grid-cols-2 gap-2">
                <Select value={callClassFilter} onValueChange={setCallClassFilter}>
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white"><SelectValue placeholder="All Classes" /></SelectTrigger>
                  <SelectContent className="rounded-xl max-h-48">
                    <SelectItem value="ALL">All Classes</SelectItem>
                    {availableClasses.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select onValueChange={(stId) => {
                  const s = students.find(st => st.id === stId);
                  if (s) {
                    setCallerName(`${s.fatherName || s.name} (P/O ${s.name}, ${s.className || s.currentClass}-${s.section})`);
                    setCallPhone(s.phoneNumber || s.fatherPhone || '');
                  }
                }}>
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white"><SelectValue placeholder="Select Student / Parent..." /></SelectTrigger>
                  <SelectContent className="rounded-xl max-h-48">
                    {(students || [])
                      .filter(st => callClassFilter === 'ALL' || (st.className || st.currentClass || '') === callClassFilter)
                      .slice(0, 100)
                      .map(st => (
                        <SelectItem key={st.id} value={st.id}>{st.name} ({st.admissionNo})</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] font-black uppercase">Caller / Contact Name *</Label>
                <Input value={callerName} onChange={e => setCallerName(e.target.value)} placeholder="Name (auto-filled or manual)" className="rounded-xl h-10 mt-1" />
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase">Call Type</Label>
                <Select value={callType} onValueChange={(v: any) => setCallType(v)}>
                  <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Incoming">Incoming Call</SelectItem>
                    <SelectItem value="Outgoing">Outgoing Call</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Phone Number *</Label>
              <Input value={callPhone} onChange={e => setCallPhone(e.target.value)} placeholder="Phone" className="rounded-xl h-10 mt-1" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Purpose</Label>
              <Input value={callPurpose} onChange={e => setCallPurpose(e.target.value)} placeholder="Fee query, syllabus enquiry, transport..." className="rounded-xl h-10 mt-1" />
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Notes</Label>
              <Textarea value={callNotes} onChange={e => setCallNotes(e.target.value)} placeholder="Summary of discussion" className="rounded-xl mt-1" rows={2} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewCallOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleCreateCall} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold">Save Call</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG: NEW COMPLAINT */}
      <Dialog open={isNewComplaintOpen} onOpenChange={setIsNewComplaintOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle className="font-black text-xl">File Grievance / Complaint</DialogTitle>
            <DialogDescription className="text-xs">Log visitor or parent issue for institutional follow-up.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="space-y-1 p-3 bg-teal-50/50 border border-teal-200/60 rounded-2xl">
              <Label className="text-[10px] font-black uppercase text-teal-900">Auto-Select Student / Guardian</Label>
              <div className="grid grid-cols-2 gap-2">
                <Select value={complaintClassFilter} onValueChange={setComplaintClassFilter}>
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white"><SelectValue placeholder="All Classes" /></SelectTrigger>
                  <SelectContent className="rounded-xl max-h-48">
                    <SelectItem value="ALL">All Classes</SelectItem>
                    {availableClasses.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select onValueChange={(stId) => {
                  const s = students.find(st => st.id === stId);
                  if (s) {
                    setCompName(`${s.fatherName || s.name} (Parent of ${s.name}, ${s.className || s.currentClass} - ${s.section})`);
                    setCompPhone(s.phoneNumber || s.fatherPhone || '');
                  }
                }}>
                  <SelectTrigger className="h-9 rounded-xl text-xs bg-white"><SelectValue placeholder="Select Student / Parent..." /></SelectTrigger>
                  <SelectContent className="rounded-xl max-h-48">
                    {(students || [])
                      .filter(st => complaintClassFilter === 'ALL' || (st.className || st.currentClass || '') === complaintClassFilter)
                      .slice(0, 100)
                      .map(st => (
                        <SelectItem key={st.id} value={st.id}>{st.name} ({st.admissionNo})</SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="text-[10px] font-black uppercase">Complainant Name *</Label>
              <Input value={compName} onChange={e => setCompName(e.target.value)} placeholder="Name (auto-filled or manual)" className="rounded-xl h-10 mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] font-black uppercase">Phone Number</Label>
                <Input value={compPhone} onChange={e => setCompPhone(e.target.value)} placeholder="Contact" className="rounded-xl h-10 mt-1" />
              </div>
              <div>
                <Label className="text-[10px] font-black uppercase">Category</Label>
                <Select value={compCategory} onValueChange={(v: any) => setCompCategory(v)}>
                  <SelectTrigger className="rounded-xl h-10 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="Academic">Academic</SelectItem>
                    <SelectItem value="Transport">Transport</SelectItem>
                    <SelectItem value="Facilities">Facilities</SelectItem>
                    <SelectItem value="Staff">Staff</SelectItem>
                    <SelectItem value="Fee">Fee</SelectItem>
                    <SelectItem value="General">General</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-[10px] font-black uppercase">Grievance Description *</Label>
              <Textarea value={compDesc} onChange={e => setCompDesc(e.target.value)} placeholder="Describe the concern in detail..." className="rounded-xl mt-1" rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewComplaintOpen(false)} className="rounded-xl">Cancel</Button>
            <Button onClick={handleCreateComplaint} className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold">Submit Ticket</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
