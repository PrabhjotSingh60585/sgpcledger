'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase/provider';
import {
  addDoc, collection, onSnapshot, query, where, writeBatch, doc, serverTimestamp,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { ExamResultsManager } from './exam-results-manager';
import { CalendarCheck, ClipboardList, Download, FileSpreadsheet, GraduationCap, Loader2, Save, BarChart3, Search, Check, X, Clock, RotateCcw } from 'lucide-react';

type AttendanceStatus = 'Present' | 'Absent' | 'Late' | 'Excused';
type StudentAttendanceRecord = {
  id: string; branchId: string; studentId: string; classId: string; date: string;
  status: AttendanceStatus; note?: string; markedBy?: string; studentName?: string; admissionNo?: string; className?: string;
};
type AcademicExam = {
  id: string; branchId: string; examName: string; academicYear: string; term: string;
  classId: string; className?: string; subject: string; examDate: string; maxMarks: number; passingMarks: number;
  durationMinutes: number; room?: string; instructions?: string; status: string;
};

const todayISO = () => new Date().toISOString().slice(0, 10);

export function StudentAttendanceExamReports() {
  const db = useFirestore();
  const { students = [], classFees = [], currentUser, currentUserProfile, currentUserRole, currentBranchId, branches = [], selectedUserIdForAdmin } = useData();
  const isInstitutionAdmin = currentUserRole === 'admin' || currentUserRole === 'superadmin';
  const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || currentUserProfile?.uid || currentUser?.uid || '';
  const branchIds = React.useMemo(() => {
    const selectedBranch = branches.find(branch => branch.id === branchId || branch.branchId === branchId);
    return Array.from(new Set([
      branchId,
      currentUserProfile?.branchId,
      currentUserProfile?.branchCode,
      selectedBranch?.id,
      selectedBranch?.branchId,
    ].filter((value): value is string => Boolean(value))));
  }, [branchId, branches, currentUserProfile?.branchCode, currentUserProfile?.branchId]);
  const [classId, setClassId] = React.useState('all');
  const [studentSearch, setStudentSearch] = React.useState('');
  const [attendanceDate, setAttendanceDate] = React.useState(todayISO());
  const [attendance, setAttendance] = React.useState<Record<string, AttendanceStatus>>({});
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [records, setRecords] = React.useState<StudentAttendanceRecord[]>([]);
  const [exams, setExams] = React.useState<AcademicExam[]>([]);
  const [savingAttendance, setSavingAttendance] = React.useState(false);
  const [savingExam, setSavingExam] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState('');
  const [fromDate, setFromDate] = React.useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10));
  const [toDate, setToDate] = React.useState(todayISO());
  const [reportType, setReportType] = React.useState('attendance');
  const [examForm, setExamForm] = React.useState({
    examName: '', academicYear: '2026-2027', term: 'Term 1', classId: '', subject: '',
    examDate: todayISO(), maxMarks: '100', passingMarks: '33', durationMinutes: '180',
    room: '', instructions: '',
  });

  const visibleStudents = React.useMemo(() => {
    const needle = studentSearch.trim().toLocaleLowerCase();
    return (students || [])
      .filter((s: any) => s.status !== 'Transferred' && s.status !== 'Withdrawn')
      .filter((s: any) => classId === 'all' || s.classId === classId)
      .filter((s: any) => !needle || [s.name, s.admissionNo, s.section, s.fatherName]
        .some(value => String(value || '').toLocaleLowerCase().includes(needle)))
      .slice().sort((a: any, b: any) => (a.name || '').localeCompare(b.name || ''));
  }, [students, classId, studentSearch]);

  React.useEffect(() => {
    if (!db || !branchId) return;
    setAttendance({});
    setNotes({});
    const attendanceQuery = isInstitutionAdmin && !selectedUserIdForAdmin
      ? collection(db, 'student_attendance')
      : branchIds.length > 1
        ? query(collection(db, 'student_attendance'), where('branchId', 'in', branchIds.slice(0, 10)))
        : query(collection(db, 'student_attendance'), where('branchId', '==', branchId));
    const examsQuery = isInstitutionAdmin && !selectedUserIdForAdmin
      ? collection(db, 'academic_exams')
      : branchIds.length > 1
        ? query(collection(db, 'academic_exams'), where('branchId', 'in', branchIds.slice(0, 10)))
        : query(collection(db, 'academic_exams'), where('branchId', '==', branchId));
     const stopAttendance = onSnapshot(attendanceQuery, snapshot => {
      const next = snapshot.docs.map(item => ({ id: item.id, ...item.data() } as StudentAttendanceRecord));
      setRecords(next);
      const todays = next.filter(item => item.date === attendanceDate);
      setAttendance(previous => {
        const updated = { ...previous };
        todays.forEach(item => { updated[item.studentId] = item.status; });
        return updated;
      });
      setNotes(previous => {
        const updated = { ...previous };
        todays.forEach(item => { updated[item.studentId] = item.note || ''; });
        return updated;
      });
    }, error => setStatusMessage(error.message || 'Unable to load student attendance.'));
    const stopExams = onSnapshot(examsQuery, snapshot => {
      setExams(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as AcademicExam))
        .sort((a, b) => a.examDate.localeCompare(b.examDate)));
    }, error => setStatusMessage(error.message || 'Unable to load exam schedule.'));
    return () => { stopAttendance(); stopExams(); };
  }, [db, branchId, branchIds, attendanceDate, isInstitutionAdmin, selectedUserIdForAdmin]);

  const setAllStatus = (status: AttendanceStatus) => {
    setAttendance(previous => {
      const next = { ...previous };
      visibleStudents.forEach((student: any) => { next[student.id] = status; });
      return next;
    });
  };

  const saveAttendance = async () => {
    if (!db || !branchId || !attendanceDate || !visibleStudents.length) {
      setStatusMessage('Choose a class and date with students before saving attendance.');
      return;
    }
    setSavingAttendance(true);
    setStatusMessage('');
    try {
      const batch = writeBatch(db);
      visibleStudents.forEach((student: any) => {
        const recordId = `${student.id}_${attendanceDate}`;
        batch.set(doc(db, 'student_attendance', recordId), {
          id: recordId, branchId: student.branchId || branchId, studentId: student.id, studentName: student.name || '',
          admissionNo: student.admissionNo || '', classId: student.classId || '',
          className: classFees.find((c: any) => c.id === student.classId)?.name || '',
          date: attendanceDate, status: attendance[student.id] || 'Present',
          note: notes[student.id] || '', markedBy: currentUser?.uid || '',
          markedAt: serverTimestamp(), updatedAt: serverTimestamp(),
        }, { merge: true });
      });
      await batch.commit();
      setStatusMessage(`Attendance saved for ${visibleStudents.length} students on ${attendanceDate}.`);
    } catch (error: unknown) {
      setStatusMessage((error instanceof Error ? error.message : String(error)) || 'Attendance could not be saved. Check Firestore permissions.');
    } finally { setSavingAttendance(false); }
  };

  const createExam = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!db || !branchId || !examForm.examName.trim() || !examForm.classId || !examForm.subject.trim() || !examForm.examDate) {
      setStatusMessage('Complete exam name, class, subject and date.');
      return;
    }
    const maxMarks = Number(examForm.maxMarks);
    const passingMarks = Number(examForm.passingMarks);
    const durationMinutes = Number(examForm.durationMinutes);
    if (!(maxMarks > 0) || passingMarks < 0 || passingMarks > maxMarks || !(durationMinutes > 0)) {
      setStatusMessage('Check marks and duration: maximum marks must be positive, pass marks cannot exceed maximum marks, and duration must be positive.');
      return;
    }
    setSavingExam(true);
    setStatusMessage('');
    try {
      const selectedClass = classFees.find((item: any) => item.id === examForm.classId);
      const examBranchId = selectedClass?.branchId || branchId;
      await addDoc(collection(db, 'academic_exams'), {
        branchId: examBranchId, examName: examForm.examName.trim(), academicYear: examForm.academicYear,
        term: examForm.term, classId: examForm.classId,
        className: classFees.find((c: any) => c.id === examForm.classId)?.name || '',
        subject: examForm.subject.trim(), examDate: examForm.examDate, maxMarks,
        passingMarks, durationMinutes, room: examForm.room.trim(),
        instructions: examForm.instructions.trim(), status: 'Scheduled',
        createdBy: currentUser?.uid || '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      setStatusMessage('Exam added to the academic calendar.');
      setExamForm(previous => ({ ...previous, examName: '', subject: '', room: '', instructions: '' }));
    } catch (error: unknown) {
      setStatusMessage((error instanceof Error ? error.message : String(error)) || 'Exam could not be saved. Check Firestore permissions.');
    } finally { setSavingExam(false); }
  };

  const exportReport = () => {
    const rangeRecords = records.filter(record => record.date >= fromDate && record.date <= toDate);
    const rangeExams = exams.filter(exam => exam.examDate >= fromDate && exam.examDate <= toDate);
    let rows: Record<string, string | number>[] = [];
    let sheetName = 'Report';
    if (reportType === 'attendance') {
      rows = rangeRecords.map(record => ({
        Date: record.date, 'Admission No': record.admissionNo || '',
        Student: record.studentName || students.find((s: any) => s.id === record.studentId)?.name || '',
        Class: record.className || classFees.find((c: any) => c.id === record.classId)?.name || '',
        Status: record.status, Note: record.note || '',
      }));
      sheetName = 'Attendance Report';
    } else if (reportType === 'absentees') {
      rows = rangeRecords.filter(record => record.status === 'Absent').map(record => ({
        Date: record.date, 'Admission No': record.admissionNo || '',
        Student: record.studentName || students.find((s: any) => s.id === record.studentId)?.name || '',
        Class: record.className || classFees.find((c: any) => c.id === record.classId)?.name || '',
        Status: record.status, Note: record.note || '',
      }));
      sheetName = 'Absentee List';
    } else if (reportType === 'attendance_summary') {
      const studentIds = Array.from(new Set(rangeRecords.map(record => record.studentId)));
      rows = studentIds.map(studentId => {
        const studentRecords = rangeRecords.filter(record => record.studentId === studentId);
        const student = students.find((item: any) => item.id === studentId);
        const present = studentRecords.filter(record => record.status === 'Present').length;
        const absent = studentRecords.filter(record => record.status === 'Absent').length;
        const late = studentRecords.filter(record => record.status === 'Late').length;
        const excused = studentRecords.filter(record => record.status === 'Excused').length;
        return {
          'Admission No': studentRecords[0]?.admissionNo || student?.admissionNo || '',
          Student: studentRecords[0]?.studentName || student?.name || '',
          Class: studentRecords[0]?.className || classFees.find((item: any) => item.id === studentRecords[0]?.classId)?.name || '',
          'Days Recorded': studentRecords.length, Present: present, Absent: absent, Late: late, Excused: excused,
          'Attendance %': studentRecords.length ? Math.round(present / studentRecords.length * 10000) / 100 : 0,
        };
      });
      sheetName = 'Attendance Summary';
    } else if (reportType === 'exams') {
      rows = rangeExams.map(exam => ({
        'Exam Name': exam.examName, 'Academic Year': exam.academicYear, Term: exam.term,
        Class: exam.className || classFees.find((c: any) => c.id === exam.classId)?.name || '',
        Subject: exam.subject, Date: exam.examDate, 'Maximum Marks': exam.maxMarks,
        'Passing Marks': exam.passingMarks, 'Duration (minutes)': exam.durationMinutes,
        Room: exam.room || '', Status: exam.status, Instructions: exam.instructions || '',
      }));
      sheetName = 'Exam Schedule';
    } else {
      rows = visibleStudents.map((student: any) => ({
        'Admission No': student.admissionNo || '', Student: student.name || '',
        Class: classFees.find((c: any) => c.id === student.classId)?.name || '',
        Section: student.section || '', Guardian: student.fatherName || '',
        Phone: student.phoneNumber || '', 'Admission Date': student.admissionDate || '',
      }));
      sheetName = 'Student Roster';
    }
    if (!rows.length) {
      setStatusMessage('No rows match this report and date range.');
      return;
    }
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), sheetName.slice(0, 31));
    XLSX.writeFile(workbook, `Academic_${reportType}_${fromDate}_to_${toDate}.xlsx`);
    setStatusMessage(`${rows.length} report rows exported.`);
  };

  const dateRecords = records.filter(record => record.date >= fromDate && record.date <= toDate);
  const attendanceStats = {
    present: dateRecords.filter(record => record.status === 'Present').length,
    absent: dateRecords.filter(record => record.status === 'Absent').length,
    late: dateRecords.filter(record => record.status === 'Late').length,
    excused: dateRecords.filter(record => record.status === 'Excused').length,
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Students', value: students.length, icon: GraduationCap },
          { label: 'Attendance records', value: records.length, icon: CalendarCheck },
          { label: 'Scheduled exams', value: exams.filter(exam => exam.status === 'Scheduled').length, icon: ClipboardList },
          { label: 'Attendance % (range)', value: dateRecords.length ? `${Math.round(attendanceStats.present / dateRecords.length * 100)}%` : '—', icon: BarChart3 },
        ].map(metric => (
          <Card key={metric.label} className="rounded-2xl">
            <CardContent className="p-4 flex items-center gap-3">
              <metric.icon className="h-5 w-5 text-primary" />
              <div><p className="text-xs text-muted-foreground">{metric.label}</p><p className="text-xl font-black">{metric.value}</p></div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="attendance" className="space-y-5">
        <TabsList className="h-auto flex flex-wrap justify-start gap-1 rounded-xl p-1">
          <TabsTrigger value="attendance">Student Attendance</TabsTrigger>
          <TabsTrigger value="exams">Exam Maker</TabsTrigger>
          <TabsTrigger value="reports">Report Maker</TabsTrigger>
        </TabsList>

        <TabsContent value="attendance" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader><CardTitle>Daily Student Attendance</CardTitle><CardDescription>Mark each student present, absent, late or excused; records are stored by date and student.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr_2fr] gap-3 rounded-2xl border bg-muted/20 p-3">
                <div className="space-y-1"><Label>Attendance date</Label><Input type="date" value={attendanceDate} onChange={e => setAttendanceDate(e.target.value)} /></div>
                <div className="space-y-1"><Label>Class / section</Label><Select value={classId} onValueChange={setClassId}><SelectTrigger><SelectValue placeholder="Choose class" /></SelectTrigger><SelectContent><SelectItem value="all">All classes</SelectItem>{classFees.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}{c.section ? ` — ${c.section}` : ''}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label>Find student</Label><div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" value={studentSearch} onChange={e => setStudentSearch(e.target.value)} placeholder="Search name or admission number…" /></div></div>
              </div>
              <div className="flex flex-col gap-3 rounded-2xl border p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2 text-xs">
                  {(['Present', 'Absent', 'Late', 'Excused'] as AttendanceStatus[]).map(status => <Badge key={status} variant="outline" className="px-2.5 py-1">{status}: {visibleStudents.filter((s: any) => (attendance[s.id] || 'Present') === status).length}</Badge>)}
                  <Badge variant="secondary" className="px-2.5 py-1">Showing {visibleStudents.length}</Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => setAllStatus('Present')}><Check className="mr-1.5 h-4 w-4 text-emerald-600" />All present</Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setAllStatus('Absent')}><X className="mr-1.5 h-4 w-4 text-rose-600" />All absent</Button>
                </div>
              </div>
              <div className="space-y-2">
                {visibleStudents.map((student: any) => {
                  const status = attendance[student.id] || 'Present';
                  const statusStyles: Record<AttendanceStatus, string> = {
                    Present: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200',
                    Absent: 'border-rose-200 bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-200',
                    Late: 'border-amber-200 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-200',
                    Excused: 'border-sky-200 bg-sky-50 text-sky-800 dark:bg-sky-950/30 dark:text-sky-200',
                  };
                  return <div key={student.id} className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{student.name}</span><Badge variant="outline" className="font-mono text-[10px]">{student.admissionNo || 'No admission no.'}</Badge></div>
                      <p className="mt-1 text-xs text-muted-foreground">{classFees.find((c: any) => c.id === student.classId)?.name || '—'} {student.section || ''}</p>
                      <Input className="mt-2 h-8 max-w-lg" value={notes[student.id] || ''} onChange={e => setNotes(previous => ({ ...previous, [student.id]: e.target.value }))} placeholder="Optional note (e.g. late arrival)" />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Attendance for ${student.name}`}>
                      {(['Present', 'Absent', 'Late', 'Excused'] as AttendanceStatus[]).map(option => <Button key={option} type="button" size="sm" variant={status === option ? 'default' : 'outline'} className={`h-9 min-w-[76px] ${status === option ? statusStyles[option] : ''}`} aria-pressed={status === option} onClick={() => setAttendance(previous => ({ ...previous, [student.id]: option }))}>{option === 'Present' ? <Check className="mr-1 h-3.5 w-3.5" /> : option === 'Absent' ? <X className="mr-1 h-3.5 w-3.5" /> : option === 'Late' ? <Clock className="mr-1 h-3.5 w-3.5" /> : <RotateCcw className="mr-1 h-3.5 w-3.5" />}{option}</Button>)}
                    </div>
                  </div>;
                })}
                {!visibleStudents.length && <div className="rounded-2xl border border-dashed p-10 text-center"><GraduationCap className="mx-auto h-8 w-8 text-muted-foreground" /><p className="mt-2 font-semibold">No students found</p><p className="text-sm text-muted-foreground">Try another class or search term.</p></div>}
              </div>
              <div className="sticky bottom-2 flex justify-end rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur"><Button onClick={saveAttendance} disabled={savingAttendance || !visibleStudents.length}>{savingAttendance ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save attendance for {visibleStudents.length} students</Button></div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="exams" className="space-y-4">
          <Card className="rounded-2xl"><CardHeader><CardTitle>Exam Maker & Schedule</CardTitle><CardDescription>Create an exam with year, term, class, subject, date, marks, duration, room and instructions.</CardDescription></CardHeader>
            <CardContent>
              <form onSubmit={createExam} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                <div className="space-y-1"><Label>Exam name *</Label><Input required value={examForm.examName} onChange={e => setExamForm(p => ({ ...p, examName: e.target.value }))} placeholder="e.g. Mid-term Examination" /></div>
                <div className="space-y-1"><Label>Academic year *</Label><Input required value={examForm.academicYear} onChange={e => setExamForm(p => ({ ...p, academicYear: e.target.value }))} /></div>
                <div className="space-y-1"><Label>Term / session *</Label><Select value={examForm.term} onValueChange={value => setExamForm(p => ({ ...p, term: value }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{['Term 1', 'Term 2', 'Term 3', 'Annual', 'Unit Test', 'Practical', 'Re-test', 'Other'].map(term => <SelectItem key={term} value={term}>{term}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label>Class / section *</Label><Select required value={examForm.classId} onValueChange={value => setExamForm(p => ({ ...p, classId: value }))}><SelectTrigger><SelectValue placeholder="Select class" /></SelectTrigger><SelectContent>{classFees.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.name}{c.section ? ` — ${c.section}` : ''}</SelectItem>)}</SelectContent></Select></div>
                <div className="space-y-1"><Label>Subject *</Label><Input required value={examForm.subject} onChange={e => setExamForm(p => ({ ...p, subject: e.target.value }))} placeholder="e.g. English" /></div>
                <div className="space-y-1"><Label>Exam date *</Label><Input type="date" required value={examForm.examDate} onChange={e => setExamForm(p => ({ ...p, examDate: e.target.value }))} /></div>
                <div className="space-y-1"><Label>Maximum marks *</Label><Input type="number" min="1" required value={examForm.maxMarks} onChange={e => setExamForm(p => ({ ...p, maxMarks: e.target.value }))} /></div>
                <div className="space-y-1"><Label>Passing marks *</Label><Input type="number" min="0" required value={examForm.passingMarks} onChange={e => setExamForm(p => ({ ...p, passingMarks: e.target.value }))} /></div>
                <div className="space-y-1"><Label>Duration (minutes) *</Label><Input type="number" min="1" required value={examForm.durationMinutes} onChange={e => setExamForm(p => ({ ...p, durationMinutes: e.target.value }))} /></div>
                <div className="space-y-1"><Label>Room / venue</Label><Input value={examForm.room} onChange={e => setExamForm(p => ({ ...p, room: e.target.value }))} /></div>
                <div className="space-y-1 md:col-span-2"><Label>Instructions / notes</Label><Input value={examForm.instructions} onChange={e => setExamForm(p => ({ ...p, instructions: e.target.value }))} placeholder="Bring stationery, reporting time, syllabus notes…" /></div>
                <div className="md:col-span-2 xl:col-span-3 flex justify-end"><Button type="submit" disabled={savingExam}>{savingExam ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ClipboardList className="mr-2 h-4 w-4" />}Create exam</Button></div>
              </form>
            </CardContent>
          </Card>
          <Card className="rounded-2xl"><CardHeader><CardTitle>Exam Calendar</CardTitle><CardDescription>{exams.length} scheduled exams in this branch.</CardDescription></CardHeader><CardContent className="overflow-x-auto">
            <table className="w-full text-sm"><thead className="bg-muted/60"><tr><th className="p-3 text-left">Date</th><th className="p-3 text-left">Exam</th><th className="p-3 text-left">Class</th><th className="p-3 text-left">Subject</th><th className="p-3 text-right">Marks</th><th className="p-3 text-left">Duration</th><th className="p-3 text-left">Room</th></tr></thead><tbody>{exams.map(exam => <tr key={exam.id} className="border-t"><td className="p-3">{exam.examDate}</td><td className="p-3 font-semibold">{exam.examName}<div className="text-xs text-muted-foreground">{exam.academicYear} · {exam.term}</div></td><td className="p-3">{exam.className || classFees.find((c: any) => c.id === exam.classId)?.name || '—'}</td><td className="p-3">{exam.subject}</td><td className="p-3 text-right">{exam.passingMarks}/{exam.maxMarks}</td><td className="p-3">{exam.durationMinutes} min</td><td className="p-3">{exam.room || '—'}</td></tr>)}</tbody></table>
          </CardContent></Card>
          <ExamResultsManager />
        </TabsContent>

        <TabsContent value="reports" className="space-y-4">
          <Card className="rounded-2xl"><CardHeader><CardTitle>Academic Report Maker</CardTitle><CardDescription>Export date-range attendance, exam schedules or the current student roster to Excel. Use Marks Entry above for exam marksheets.</CardDescription></CardHeader><CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div className="space-y-1"><Label>Report type</Label><Select value={reportType} onValueChange={setReportType}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="attendance">Daily attendance register</SelectItem><SelectItem value="attendance_summary">Student attendance summary</SelectItem><SelectItem value="absentees">Absentee list</SelectItem><SelectItem value="exams">Exam schedule</SelectItem><SelectItem value="students">Student roster</SelectItem></SelectContent></Select></div>
              <div className="space-y-1"><Label>From date</Label><Input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></div>
              <div className="space-y-1"><Label>To date</Label><Input type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></div>
              <div className="flex items-end"><Button className="w-full" onClick={exportReport}><Download className="mr-2 h-4 w-4" />Generate Excel report</Button></div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {Object.entries(attendanceStats).map(([label, value]) => <div key={label} className="rounded-xl border p-3"><p className="text-xs capitalize text-muted-foreground">{label}</p><p className="text-xl font-black">{value}</p></div>)}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground"><FileSpreadsheet className="h-4 w-4" /> Reports are generated from the current branch’s records and the selected date range.</div>
          </CardContent></Card>
        </TabsContent>
      </Tabs>
      {statusMessage && <p role="status" className="rounded-xl border bg-muted/30 p-3 text-sm">{statusMessage}</p>}
    </div>
  );
}
