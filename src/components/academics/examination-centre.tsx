'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { addDoc, collection, onSnapshot, query, serverTimestamp, updateDoc, doc, where } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CalendarDays, ClipboardCheck, FileText, GraduationCap, Plus, Search, ShieldCheck, Users, BookOpen, LockKeyhole, AlertCircle } from 'lucide-react';

type Exam = { id: string; name: string; type: string; academicYear: string; className: string; subject: string; examDate: string; maxMarks: number; passMarks: number; status: string; branchId: string; createdAt?: any };
type ResultSnapshot = { id: string; examId: string; examName: string; className: string; subject: string; academicYear: string; branchId: string; rows: { studentId: string; studentName: string; marks: number | null; attendanceStatus: 'Present' | 'Absent' | 'Exempt'; gradeStatus: string }[]; publishedAt?: any };
type Mark = { id: string; examId: string; studentId: string; studentName: string; className: string; section?: string; subject: string; marks: number | null; attendanceStatus: 'Present' | 'Absent' | 'Exempt'; teacherId?: string; status: string; branchId: string };

const normalizeClassLabel = (value: unknown) => String(value || '').toLowerCase().replace(/^class\\s*/, '').replace(/[\\s-]/g, '');
const EXAM_TYPES = ['Unit Test', 'Monthly Test', 'Half-Yearly', 'Annual Examination', 'Pre-Board', 'Practical', 'Internal Assessment', 'Surprise Test', 'Project Assessment', 'Re-Examination'];
const NAV = [
  ['overview', 'Dashboard'], ['planning', 'Exam Planning'], ['marks', 'Marks Entry'], ['results', 'Result Processing'],
  ['cards', 'Report Cards'], ['analytics', 'Performance Analytics'], ['duty', 'Invigilation & Rooms'], ['papers', 'Question Papers'], ['archive', 'Archive & Audit'],
] as const;

export function ExaminationCentre() {
  const searchParams = useSearchParams();
  const db = useFirestore();
  const data = useData() as any;
  const students = (data.students || []) as any[];
  const branchId = data.currentBranchId || data.currentUserProfile?.branchId || 'main_branch';
  const uid = data.currentUser?.uid || '';
  const role = String(data.currentUserRole || data.currentUserProfile?.role || '').toLowerCase();
  const canApproveResults = ['principal', 'admin', 'branch', 'branch_manager', 'executive', 'assistant_director'].includes(role);
  const [exams, setExams] = React.useState<Exam[]>([]);
  const [marks, setMarks] = React.useState<Mark[]>([]);
  const [resultSnapshots, setResultSnapshots] = React.useState<ResultSnapshot[]>([]);
  const [reportStudentId, setReportStudentId] = React.useState('');
  const [reportSearch, setReportSearch] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [tab, setTab] = React.useState('overview');
  React.useEffect(() => { const requested = searchParams.get('tab'); if (requested && NAV.some(([value]) => value === requested)) setTab(requested); }, [searchParams]);
  const [selectedExam, setSelectedExam] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [form, setForm] = React.useState({ name: '', type: 'Unit Test', academicYear: '2026-27', className: '', subject: '', examDate: '', maxMarks: '100', passMarks: '33' });

  React.useEffect(() => {
    if (!db || !branchId) return;
    const q = query(collection(db, 'examination_assessments'), where('branchId', '==', branchId));
    const unsub = onSnapshot(q, snap => {
      setExams(snap.docs.map(d => ({ id: d.id, ...d.data() } as Exam)).sort((a,b) => (a.examDate || '').localeCompare(b.examDate || '')));
      setLoading(false);
    }, e => { setError(e.message); setLoading(false); });
    return unsub;
  }, [db, branchId]);

  React.useEffect(() => {
    if (!db || !branchId) return;
    const q = query(collection(db, 'examination_marks'), where('branchId', '==', branchId));
    return onSnapshot(q, snap => setMarks(snap.docs.map(d => ({ id: d.id, ...d.data() } as Mark))), e => setError(e.message));
  }, [db, branchId]);

  React.useEffect(() => {
    if (!db || !branchId) return;
    const q = query(collection(db, 'examination_result_snapshots'), where('branchId', '==', branchId));
    return onSnapshot(q, snap => setResultSnapshots(snap.docs.map(d => ({ id: d.id, ...d.data() } as ResultSnapshot))), e => setError(e.message));
  }, [db, branchId]);

  const activeExam = exams.find(e => e.id === selectedExam) || exams[0];
  const classStudents = students.filter(s => {
    const target = normalizeClassLabel(activeExam?.className);
    const cls = normalizeClassLabel(s.className || s.class || s.currentClass || '');
    const sec = normalizeClassLabel(s.section || '');
    return Boolean(activeExam && (cls === target || cls + sec === target));
  });
  const examMarks = marks.filter(m => activeExam && m.examId === activeExam.id);
  const pendingMarks = exams.filter(e => !marks.some(m => m.examId === e.id && m.status === 'submitted')).length;
  const published = exams.filter(e => e.status === 'published').length;
  const avg = examMarks.filter(m => m.marks !== null && m.attendanceStatus === 'Present').length
    ? Math.round(examMarks.filter(m => m.marks !== null && m.attendanceStatus === 'Present').reduce((n,m) => n + Number(m.marks || 0), 0) / examMarks.filter(m => m.marks !== null && m.attendanceStatus === 'Present').length) : 0;

  const createExam = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setNotice('');
    if (!db || !form.name.trim() || !form.className.trim() || !form.subject.trim() || !form.examDate) { setError('Complete examination name, class, subject and date.'); return; }
    const max = Number(form.maxMarks), pass = Number(form.passMarks);
    if (!Number.isFinite(max) || !Number.isFinite(pass) || max <= 0 || pass < 0 || pass > max) { setError('Enter valid maximum and passing marks.'); return; }
    setBusy(true);
    try {
      const ref = await addDoc(collection(db, 'examination_assessments'), { ...form, maxMarks: max, passMarks: pass, status: 'draft', branchId, teacherId: uid, createdBy: uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), schemaVersion: 1 });
      setSelectedExam(ref.id); setForm(f => ({ ...f, name: '', subject: '', examDate: '' })); setNotice('Examination saved as draft. Submit it through the approval workflow before conducting it.');
      setTab('planning');
    } catch (e: any) { setError(e?.message || 'Could not save examination. Check your access permissions.'); }
    finally { setBusy(false); }
  };

  const ensureMarks = async () => {
    if (!db || !activeExam) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const existing = new Set(examMarks.map(m => m.studentId));
      const roster = classStudents.filter(s => !existing.has(String(s.id || s.uid || s.admissionNumber || s.admissionNo)));
      for (const s of roster) {
        const studentId = String(s.id || s.uid || s.admissionNumber || s.admissionNo);
        await addDoc(collection(db, 'examination_marks'), { examId: activeExam.id, studentId, studentName: s.name || s.studentName || s.displayName || 'Student', className: activeExam.className, section: s.section || '', subject: activeExam.subject, marks: null, attendanceStatus: 'Present', status: 'draft', branchId, createdBy: uid, createdAt: serverTimestamp() });
      }
      setNotice(roster.length ? `Added ${roster.length} students to the marks register.` : 'Marks register is already up to date.');
    } catch (e: any) { setError(e?.message || 'Could not create marks register.'); }
    finally { setBusy(false); }
  };

  const saveMark = async (mark: Mark, value: string) => {
    if (!db || !activeExam) return;
    const n = value === '' ? null : Number(value);
    if (n !== null && (!Number.isFinite(n) || n < 0 || n > activeExam.maxMarks)) { setError(`Marks must be between 0 and ${activeExam.maxMarks}.`); return; }
    try { await updateDoc(doc(db, 'examination_marks', mark.id), { marks: n, updatedAt: serverTimestamp(), updatedBy: uid }); setError(''); }
    catch (e: any) { setError(e?.message || 'Unable to save marks.'); }
  };

  const setAttendance = async (mark: Mark, status: Mark['attendanceStatus']) => {
    if (!db) return;
    try { await updateDoc(doc(db, 'examination_marks', mark.id), { attendanceStatus: status, marks: status === 'Present' ? mark.marks : null, updatedAt: serverTimestamp(), updatedBy: uid }); }
    catch (e: any) { setError(e?.message || 'Unable to update attendance.'); }
  };

  const submitMarks = async () => {
    if (!db || !activeExam) return;
    const incomplete = examMarks.filter(m => m.attendanceStatus === 'Present' && m.marks === null);
    if (incomplete.length) { setError(`${incomplete.length} present students still have no marks.`); return; }
    if (!examMarks.length) { setError('Create the student marks register first.'); return; }
    setBusy(true);
    try {
      for (const m of examMarks) await updateDoc(doc(db, 'examination_marks', m.id), { status: 'submitted', submittedAt: serverTimestamp(), submittedBy: uid });
      await updateDoc(doc(db, 'examination_assessments', activeExam.id), { status: 'marks_submitted', marksSubmittedAt: serverTimestamp(), updatedAt: serverTimestamp() });
      setNotice('Marks submitted for verification. Result publication remains locked until authorized approval.');
    } catch (e: any) { setError(e?.message || 'Submission failed.'); }
    finally { setBusy(false); }
  };

  const approveResults = async () => {
    if (!db || !activeExam || !canApproveResults) return;
    if (activeExam.status !== 'marks_submitted') { setError('Only submitted marks can be approved.'); return; }
    if (examMarks.some(m => m.attendanceStatus === 'Present' && m.marks === null)) { setError('Resolve all missing marks before approval.'); return; }
    setBusy(true);
    try {
      await updateDoc(doc(db, 'examination_assessments', activeExam.id), { status: 'approved', approvedAt: serverTimestamp(), approvedBy: uid, updatedAt: serverTimestamp() });
      setNotice('Result approved. You may now publish the immutable result snapshot.');
    } catch (e: any) { setError(e?.message || 'Result approval failed.'); }
    finally { setBusy(false); }
  };

  const publishResults = async () => {
    if (!db || !activeExam) return;
    if (activeExam.status !== 'approved') { setError('Only an examination approved by the authorized academic authority can be published.'); return; }
    setBusy(true);
    try {
      const finalRows = examMarks.map(m => ({ studentId: m.studentId, studentName: m.studentName, marks: m.marks, attendanceStatus: m.attendanceStatus, gradeStatus: m.attendanceStatus === 'Absent' ? 'Absent' : m.attendanceStatus === 'Exempt' ? 'Exempt' : Number(m.marks) >= activeExam.passMarks ? 'Pass' : 'Needs Review' }));
      await addDoc(collection(db, 'examination_result_snapshots'), { examId: activeExam.id, examName: activeExam.name, className: activeExam.className, subject: activeExam.subject, academicYear: activeExam.academicYear, branchId, rows: finalRows, publishedBy: uid, publishedAt: serverTimestamp(), schemaVersion: 1 });
      await updateDoc(doc(db, 'examination_assessments', activeExam.id), { status: 'published', publishedAt: serverTimestamp(), publishedBy: uid, updatedAt: serverTimestamp() });
      setNotice('Result snapshot published. The published snapshot is retained separately from editable marks.');
    } catch (e: any) { setError(e?.message || 'Result publication failed.'); }
    finally { setBusy(false); }
  };

  const exportCsv = () => {
    if (!activeExam) return;
    const rows = [['Student', 'Class', 'Subject', 'Marks', 'Maximum', 'Status'], ...examMarks.map(m => [m.studentName, m.className, m.subject, m.marks ?? '', activeExam.maxMarks, m.attendanceStatus === 'Present' ? (m.marks === null ? 'Pending' : Number(m.marks) >= activeExam.passMarks ? 'Pass' : 'Needs Review') : m.attendanceStatus])];
    const csv = rows.map(row => row.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `exam-${activeExam.id}-marks.csv`; a.click(); URL.revokeObjectURL(url);
  };

  const filteredExams = exams.filter(e => [e.name,e.className,e.subject,e.type].join(' ').toLowerCase().includes(search.toLowerCase()));
  const stat = (label: string, value: React.ReactNode, icon: React.ReactNode, detail: string) => <Card className="rounded-2xl"><CardContent className="p-4 flex items-center gap-3"><div className="rounded-xl bg-primary/10 p-3 text-primary">{icon}</div><div className="min-w-0"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-black">{value}</p><p className="text-[11px] text-muted-foreground">{detail}</p></div></CardContent></Card>;

  return <div className="mx-auto max-w-[1500px] space-y-5 p-3 sm:p-5 lg:p-7">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary"><GraduationCap className="h-4 w-4"/> Academic Management</div><h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Examination Centre</h1><p className="mt-1 text-sm text-muted-foreground">Plan examinations, manage marks, verify results and publish academic records.</p></div>
      <Button onClick={() => setTab('planning')} className="rounded-xl"><Plus className="mr-2 h-4 w-4"/> Create Examination</Button>
    </div>
    {error && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200"><AlertCircle className="mr-2 inline h-4 w-4"/>{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</div>}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {stat('Examinations', exams.length, <CalendarDays className="h-5 w-5"/>, 'Across this branch')}
      {stat('Marks Pending', pendingMarks, <ClipboardCheck className="h-5 w-5"/>, 'Awaiting marks submission')}
      {stat('Published Results', published, <ShieldCheck className="h-5 w-5"/>, 'Officially released')}
      {stat('Registered Students', activeExam ? classStudents.length : students.length, <Users className="h-5 w-5"/>, activeExam ? activeExam.className : 'All active students')}
    </div>
    <Tabs value={tab} onValueChange={setTab} className="space-y-4">
      <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl p-1">
        {NAV.map(([value,label]) => <TabsTrigger key={value} value={value} className="shrink-0 rounded-lg text-xs">{label}</TabsTrigger>)}
      </TabsList>
      <TabsContent value="overview" className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Examination pipeline</CardTitle><CardDescription>Live status of branch examinations</CardDescription></CardHeader><CardContent className="space-y-3">{['draft','scheduled','marks_submitted','approved','published'].map(s => <div key={s} className="flex items-center justify-between rounded-xl border p-3"><span className="text-sm capitalize">{s.replace('_',' ')}</span><Badge variant="secondary">{exams.filter(e=>e.status===s).length}</Badge></div>)}</CardContent></Card>
          <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Selected examination</CardTitle><CardDescription>Choose an examination to manage its marks and results</CardDescription></CardHeader><CardContent className="space-y-3"><select aria-label="Select examination" className="w-full rounded-lg border bg-background p-2 text-sm" value={selectedExam || activeExam?.id || ''} onChange={e=>setSelectedExam(e.target.value)}><option value="">Select examination</option>{exams.map(e=><option key={e.id} value={e.id}>{e.name} · {e.className} · {e.subject}</option>)}</select>{activeExam && <div className="space-y-1 text-sm"><p className="font-bold">{activeExam.name}</p><p className="text-muted-foreground">{activeExam.type} · {activeExam.examDate} · {activeExam.maxMarks} marks</p><Badge>{activeExam.status}</Badge></div>}</CardContent></Card>
        </div>
        <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Recent examinations</CardTitle></CardHeader><CardContent>{loading ? 'Loading examinations…' : exams.length ? <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="p-2">Examination</th><th className="p-2">Class / Subject</th><th className="p-2">Date</th><th className="p-2">Status</th><th className="p-2"></th></tr></thead><tbody>{exams.slice(0,8).map(e=><tr key={e.id} className="border-b last:border-0"><td className="p-2 font-semibold">{e.name}</td><td className="p-2">{e.className} · {e.subject}</td><td className="p-2">{e.examDate}</td><td className="p-2"><Badge variant="secondary">{e.status}</Badge></td><td className="p-2"><Button size="sm" variant="outline" onClick={()=>{setSelectedExam(e.id);setTab('marks')}}>Open</Button></td></tr>)}</tbody></table></div> : <p className="py-8 text-center text-sm text-muted-foreground">No examinations created yet. Start with Exam Planning.</p>}</CardContent></Card>
      </TabsContent>
      <TabsContent value="planning" className="space-y-4">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(300px,1fr)]">
          <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Create examination</CardTitle><CardDescription>New records are saved as drafts and require approval before result publication.</CardDescription></CardHeader><CardContent><form onSubmit={createExam} className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold sm:col-span-2">Examination name<Input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="e.g. First Term Examination"/></label>
            <label className="space-y-1 text-xs font-semibold">Type<select className="w-full rounded-lg border bg-background p-2.5 text-sm" value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>{EXAM_TYPES.map(t=><option key={t}>{t}</option>)}</select></label>
            <label className="space-y-1 text-xs font-semibold">Academic session<Input required value={form.academicYear} onChange={e=>setForm({...form,academicYear:e.target.value})}/></label>
            <label className="space-y-1 text-xs font-semibold">Class / Section<Input required value={form.className} onChange={e=>setForm({...form,className:e.target.value})} placeholder="e.g. Class 5-A"/></label>
            <label className="space-y-1 text-xs font-semibold">Subject<Input required value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})}/></label>
            <label className="space-y-1 text-xs font-semibold">Examination date<Input required type="date" value={form.examDate} onChange={e=>setForm({...form,examDate:e.target.value})}/></label>
            <label className="space-y-1 text-xs font-semibold">Maximum marks<Input required type="number" min="1" value={form.maxMarks} onChange={e=>setForm({...form,maxMarks:e.target.value})}/></label>
            <label className="space-y-1 text-xs font-semibold">Passing marks<Input required type="number" min="0" value={form.passMarks} onChange={e=>setForm({...form,passMarks:e.target.value})}/></label>
            <Button disabled={busy} type="submit" className="rounded-xl sm:col-span-2"><Plus className="mr-2 h-4 w-4"/>{busy?'Saving…':'Save examination draft'}</Button>
          </form></CardContent></Card>
          <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Examination register</CardTitle><CardDescription>Search and select an examination to continue its workflow.</CardDescription></CardHeader><CardContent className="space-y-3"><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><Input className="pl-9" placeholder="Search examinations…" value={search} onChange={e=>setSearch(e.target.value)}/></div>{filteredExams.map(e=><button key={e.id} onClick={()=>setSelectedExam(e.id)} className={`w-full rounded-xl border p-3 text-left transition hover:bg-muted ${activeExam?.id===e.id?'border-primary bg-primary/5':''}`}><div className="flex items-center justify-between gap-2"><span className="font-bold text-sm">{e.name}</span><Badge variant="secondary">{e.status}</Badge></div><p className="mt-1 text-xs text-muted-foreground">{e.className} · {e.subject} · {e.examDate}</p></button>)}</CardContent></Card>
        </div>
      </TabsContent>
      <TabsContent value="marks" className="space-y-4"><Card className="rounded-2xl"><CardHeader><div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle className="text-base">Teacher marks register</CardTitle><CardDescription>Marks are validated against the configured maximum. Submission locks the register for review.</CardDescription></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={!activeExam||busy} onClick={ensureMarks}>Load class roster</Button><Button size="sm" variant="outline" disabled={!activeExam} onClick={exportCsv}><FileText className="mr-1 h-4 w-4"/>Export CSV</Button><Button size="sm" disabled={!activeExam||busy} onClick={submitMarks}>Submit for verification</Button></div></div></CardHeader><CardContent className="space-y-3"><select aria-label="Select examination for marks" className="w-full rounded-lg border bg-background p-2 text-sm" value={activeExam?.id||''} onChange={e=>setSelectedExam(e.target.value)}><option value="">Select examination</option>{exams.map(e=><option key={e.id} value={e.id}>{e.name} · {e.className} · {e.subject}</option>)}</select>{activeExam && <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="p-2">Student</th><th className="p-2">Attendance</th><th className="p-2">Marks / {activeExam.maxMarks}</th><th className="p-2">Result check</th></tr></thead><tbody>{examMarks.map(m=><tr key={m.id} className="border-b"><td className="p-2 font-medium">{m.studentName}</td><td className="p-2"><select disabled={activeExam.status==='published'||m.status==='submitted'} className="rounded border bg-background p-1.5" value={m.attendanceStatus} onChange={e=>setAttendance(m,e.target.value as Mark['attendanceStatus'])}><option>Present</option><option>Absent</option><option>Exempt</option></select></td><td className="p-2"><Input aria-label={`Marks for ${m.studentName}`} disabled={activeExam.status==='published'||m.status==='submitted'||m.attendanceStatus!=='Present'} type="number" min="0" max={activeExam.maxMarks} className="w-28" defaultValue={m.marks ?? ''} onBlur={e=>saveMark(m,e.target.value)}/></td><td className="p-2">{m.attendanceStatus!=='Present'?m.attendanceStatus:m.marks===null?<Badge variant="destructive">Pending</Badge>:Number(m.marks)>=activeExam.passMarks?<Badge>Pass</Badge>:<Badge variant="destructive">Needs review</Badge>}</td></tr>)}</tbody></table>{!examMarks.length&&<p className="py-8 text-center text-sm text-muted-foreground">Select an examination and load its class roster.</p>}</div>}</CardContent></Card></TabsContent>
      <TabsContent value="results" className="space-y-4"><Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Result verification & publication</CardTitle><CardDescription>Results are calculated from submitted marks. Publication is blocked until the assessment has an approved status.</CardDescription></CardHeader><CardContent className="space-y-3"><select className="w-full rounded-lg border bg-background p-2 text-sm" value={activeExam?.id||''} onChange={e=>setSelectedExam(e.target.value)}><option value="">Select examination</option>{exams.map(e=><option key={e.id} value={e.id}>{e.name} · {e.className}</option>)}</select>{activeExam&&<><div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Marks recorded</p><p className="text-xl font-black">{examMarks.filter(m=>m.marks!==null||m.attendanceStatus!=='Present').length}/{examMarks.length}</p></div><div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Average marks</p><p className="text-xl font-black">{avg}</p></div><div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Pass</p><p className="text-xl font-black">{examMarks.filter(m=>m.marks!==null&&Number(m.marks)>=activeExam.passMarks).length}</p></div><div className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">Needs review</p><p className="text-xl font-black">{examMarks.filter(m=>m.marks!==null&&Number(m.marks)<activeExam.passMarks).length}</p></div></div><div className="flex flex-wrap items-center gap-2"><Badge variant="secondary">Status: {activeExam.status}</Badge>{canApproveResults && activeExam.status==='marks_submitted' && <Button disabled={busy} onClick={approveResults}><ShieldCheck className="mr-2 h-4 w-4"/>Approve verified result</Button>}<Button disabled={busy||activeExam.status!=='approved'} onClick={publishResults}><ShieldCheck className="mr-2 h-4 w-4"/>Publish approved result</Button></div><p className="text-xs text-muted-foreground"><LockKeyhole className="mr-1 inline h-3.5 w-3.5"/>Only an authorized academic approval process can set an assessment to approved. This screen does not self-approve results.</p></>}</CardContent></Card></TabsContent>
      <TabsContent value="cards" className="space-y-4">
        <Card className="rounded-2xl print:hidden"><CardHeader><CardTitle className="text-base">Report card generator</CardTitle><CardDescription>Generate student report cards only from published, immutable examination result snapshots.</CardDescription></CardHeader><CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold">Class / Section<select className="w-full rounded-lg border bg-background p-2.5 text-sm" value={activeExam?.className || ''} onChange={e=>{const found=exams.find(x=>x.className===e.target.value);if(found)setSelectedExam(found.id);}}><option value="">Select class from examination</option>{Array.from(new Set(resultSnapshots.filter(s=>s.branchId===branchId).map(s=>s.className))).map(v=><option key={v}>{v}</option>)}</select></label>
            <label className="space-y-1 text-xs font-semibold">Academic session<select className="w-full rounded-lg border bg-background p-2.5 text-sm" value={activeExam?.academicYear || ''} onChange={e=>{const found=exams.find(x=>x.academicYear===e.target.value && x.className===activeExam?.className);if(found)setSelectedExam(found.id);}}><option value="">Select session</option>{Array.from(new Set(resultSnapshots.filter(s=>s.className===activeExam?.className).map(s=>s.academicYear))).map(v=><option key={v}>{v}</option>)}</select></label>
          </div>
          <div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground"/><Input className="pl-9" placeholder="Search student by name or admission number…" value={reportSearch} onChange={e=>setReportSearch(e.target.value)}/></div>
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted-foreground">{resultSnapshots.filter(s=>s.className===activeExam?.className && s.academicYear===activeExam?.academicYear && s.branchId===branchId).length} published assessment(s) for this class and session</p><div className="flex gap-2"><Button variant="outline" size="sm" disabled={!activeExam || !resultSnapshots.some(s=>s.className===activeExam.className && s.academicYear===activeExam.academicYear && s.branchId===branchId)} onClick={()=>{setReportStudentId('');window.print();}}><Printer className="mr-2 h-4 w-4"/>Print class report cards</Button><Button size="sm" disabled={!reportStudentId} onClick={()=>window.print()}><Printer className="mr-2 h-4 w-4"/>Print selected student</Button></div></div>
          <div className="max-h-72 space-y-2 overflow-y-auto">{students.filter(s=>{const cls=normalizeClassLabel(s.className||s.class||s.currentClass||'');const target=normalizeClassLabel(activeExam?.className);return cls===target || (cls+normalizeClassLabel(s.section||''))===target;}).filter(s=>(String(s.name||'')+' '+String(s.admissionNo||'')).toLowerCase().includes(reportSearch.toLowerCase())).map(s=><button key={s.id} onClick={()=>setReportStudentId(s.id)} className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-sm hover:bg-muted ${reportStudentId===s.id?'border-primary bg-primary/5':''}`}><span><span className="block font-semibold">{s.name}</span><span className="text-xs text-muted-foreground">Admission: {s.admissionNo || '—'} · Roll: {s.rollNo || s.rollNumber || '—'}</span></span><Badge variant="secondary">{reportStudentId===s.id?'Selected':'Select'}</Badge></button>)}</div>
          {!resultSnapshots.some(s=>s.className===activeExam?.className && s.academicYear===activeExam?.academicYear && s.branchId===branchId) && <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">No published results for this class and session. Approve and publish examination results first.</p>}
        </CardContent></Card>
        <div className="hidden print:block"><style>{`@media print { @page { size: A4 portrait; margin: 12mm; } body { background: white !important; } body * { visibility: hidden; } #sgpc-report-print, #sgpc-report-print * { visibility: visible; } #sgpc-report-print { display: block !important; position: absolute; inset: 0; width: 100%; } .report-page { break-after: page; page-break-after: always; color: #111; font-family: Arial, sans-serif; } .report-page:last-child { break-after: auto; page-break-after: auto; } } }`}</style></div>
        <div id="sgpc-report-print" className="hidden print:block">
          {students.filter(s=>{const cls=normalizeClassLabel(s.className||s.class||s.currentClass||'');const target=normalizeClassLabel(activeExam?.className);return (cls===target || (cls+normalizeClassLabel(s.section||''))===target) && (!reportStudentId || s.id===reportStudentId);}).filter(s=>resultSnapshots.some(snap=>snap.branchId===branchId && snap.className===activeExam?.className && snap.academicYear===activeExam?.academicYear && snap.rows?.some(row=>row.studentId===s.id))).map(student=>{
            const snapshots=resultSnapshots.filter(snap=>snap.branchId===branchId && snap.className===activeExam?.className && snap.academicYear===activeExam?.academicYear && snap.rows?.some(row=>row.studentId===student.id));
            const entries=snapshots.flatMap(snap=>snap.rows.filter(row=>row.studentId===student.id).map(row=>({...row,examName:snap.examName,subject:snap.subject,maxMarks:exams.find(e=>e.id===snap.examId)?.maxMarks || 0})));
            const valid=entries.filter(row=>row.attendanceStatus==='Present' && row.marks!==null);
            const obtained=valid.reduce((sum,row)=>sum+Number(row.marks||0),0);
            const maximum=valid.reduce((sum,row)=>sum+Number(row.maxMarks||0),0);
            const percent=maximum?obtained/maximum*100:0;
            return <section key={student.id} className="report-page rounded-none border bg-white p-5 text-black">
              <header className="border-b-2 border-black pb-3 text-center"><h1 className="text-xl font-bold">S.G.P.C. INSTITUTION</h1><p className="text-sm font-semibold">STUDENT ACADEMIC REPORT CARD</p><p className="text-xs">Academic Session: {activeExam?.academicYear}</p></header>
              <div className="my-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm"><p><b>Student:</b> {student.name}</p><p><b>Admission No.:</b> {student.admissionNo || '—'}</p><p><b>Class:</b> {student.className || student.currentClass || activeExam?.className} {student.section || ''}</p><p><b>Roll No.:</b> {student.rollNo || student.rollNumber || '—'}</p><p><b>Father:</b> {student.fatherName || '—'}</p><p><b>Date of Birth:</b> {student.dateOfBirth || student.dob || '—'}</p></div>
              <table className="w-full border-collapse text-xs"><thead><tr className="bg-gray-100"><th className="border border-black p-2 text-left">Assessment</th><th className="border border-black p-2 text-left">Subject</th><th className="border border-black p-2">Max</th><th className="border border-black p-2">Obtained</th><th className="border border-black p-2">Status</th></tr></thead><tbody>{entries.map((row,i)=><tr key={i}><td className="border border-black p-2">{row.examName}</td><td className="border border-black p-2">{row.subject}</td><td className="border border-black p-2 text-center">{row.maxMarks || '—'}</td><td className="border border-black p-2 text-center">{row.attendanceStatus==='Present' ? row.marks ?? '—' : '—'}</td><td className="border border-black p-2 text-center">{row.attendanceStatus==='Present' ? row.gradeStatus : row.attendanceStatus}</td></tr>)}</tbody></table>
              <div className="my-4 grid grid-cols-3 gap-3 text-sm"><p><b>Total:</b> {obtained} / {maximum}</p><p><b>Percentage:</b> {maximum?percent.toFixed(2)+'%':'—'}</p><p><b>Assessments:</b> {entries.length}</p></div>
              <p className="text-xs"><b>Result:</b> {valid.length===0?'Insufficient published marks':entries.some(row=>row.gradeStatus==='Needs Review')?'Needs Academic Review':'Based on published assessments'}</p>
              <div className="mt-16 grid grid-cols-3 gap-6 text-center text-xs"><p className="border-t border-black pt-2">Class Teacher</p><p className="border-t border-black pt-2">Principal</p><p className="border-t border-black pt-2">Parent / Guardian</p></div>
              <p className="mt-6 text-center text-[9px] text-gray-600">Generated from published academic records · Branch: {branchId}</p>
            </section>;
          })}
        </div>
      </TabsContent>
      <TabsContent value="analytics"><Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Academic performance analytics</CardTitle><CardDescription>Current examination statistics from saved marks.</CardDescription></CardHeader><CardContent>{activeExam?<div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border p-4"><p className="text-xs text-muted-foreground">Average</p><p className="text-3xl font-black">{avg}</p></div><div className="rounded-xl border p-4"><p className="text-xs text-muted-foreground">Pass rate</p><p className="text-3xl font-black">{examMarks.length?Math.round(examMarks.filter(m=>m.marks!==null&&Number(m.marks)>=activeExam.passMarks).length/examMarks.length*100):0}%</p></div><div className="rounded-xl border p-4"><p className="text-xs text-muted-foreground">Marks completion</p><p className="text-3xl font-black">{examMarks.length?Math.round(examMarks.filter(m=>m.marks!==null||m.attendanceStatus!=='Present').length/examMarks.length*100):0}%</p></div></div>:<p className="text-sm text-muted-foreground">Select an examination to view analytics.</p>}</CardContent></Card></TabsContent>
      <TabsContent value="duty"><Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Invigilation & examination rooms</CardTitle><CardDescription>Duty roster, room capacity, seating plan and incident register.</CardDescription></CardHeader><CardContent><p className="text-sm text-muted-foreground">This slide is reserved for the next delivery layer. No invigilation assignments or room capacities are assumed until configured by the branch.</p></CardContent></Card></TabsContent>
      <TabsContent value="papers"><Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Question bank & paper setting</CardTitle><CardDescription>Subject, chapter, difficulty, question sets, answer keys and moderation.</CardDescription></CardHeader><CardContent><p className="text-sm text-muted-foreground">Question paper authoring and secure moderation will be connected as a separate permission-controlled workflow.</p></CardContent></Card></TabsContent>
      <TabsContent value="archive"><Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Examination archive & audit</CardTitle><CardDescription>Historical records remain searchable by session, class, subject and examination.</CardDescription></CardHeader><CardContent><div className="space-y-2">{exams.filter(e=>e.status==='published').map(e=><div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"><div><p className="text-sm font-bold">{e.name}</p><p className="text-xs text-muted-foreground">{e.academicYear} · {e.className} · {e.subject}</p></div><Badge>{e.status}</Badge></div>)}{!exams.some(e=>e.status==='published')&&<p className="text-sm text-muted-foreground">No published examination records yet.</p>}</div></CardContent></Card></TabsContent>
    </Tabs>
    <p className="text-xs text-muted-foreground">Branch scope: {branchId} · Examination data is stored separately from student master records and published result snapshots are retained separately from editable marks.</p>
  </div>;
}
