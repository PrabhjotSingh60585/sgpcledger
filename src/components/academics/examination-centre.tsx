'use client';

import { getStudentAcademicFeeClearance } from '@/lib/academic-accounts-bridge';
import { resolveExamWorkspaceTab } from '@/lib/academics/examination-engine-4';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { addDoc, collection, onSnapshot, query, serverTimestamp, updateDoc, doc, where, writeBatch } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { useData } from '@/context/data-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CalendarDays, ClipboardCheck, FileText, GraduationCap, Plus, Search, ShieldCheck, Users, BookOpen, LockKeyhole, AlertCircle, Printer, QrCode, CalendarClock, DoorOpen, ArrowUpCircle, History, Save } from 'lucide-react';

type Exam = { id: string; name: string; type: string; academicYear: string; className: string; subject: string; examDate: string; maxMarks: number; passMarks: number; status: string; branchId: string; createdAt?: any };
type ResultSnapshot = { id: string; examId: string; examName: string; className: string; subject: string; academicYear: string; branchId: string; rows: { studentId: string; studentName: string; marks: number | null; attendanceStatus: 'Present' | 'Absent' | 'Exempt'; gradeStatus: string }[]; publishedAt?: any };
type Mark = { id: string; examId: string; studentId: string; studentName: string; className: string; section?: string; subject: string; marks: number | null; attendanceStatus: 'Present' | 'Absent' | 'Exempt'; teacherId?: string; status: string; branchId: string };

const normalizeClassLabel = (value: unknown) => String(value || '').toLowerCase().replace(/^class\s*/, '').replace(/[\s-]/g, '');
const EXAM_TYPES = ['Unit Test', 'Monthly Test', 'Half-Yearly', 'Annual Examination', 'Pre-Board', 'Practical', 'Internal Assessment', 'Surprise Test', 'Project Assessment', 'Re-Examination'];
const NAV = [
  ['overview', 'Dashboard'], ['planning', 'Exam Planning'], ['timetable', 'Exam Timetable'], ['marks', 'Marks Entry'], ['results', 'Result Processing'],
  ['cards', 'Report Cards'], ['analytics', 'Performance Analytics'], ['duty', 'Invigilation & Seating'], ['papers', 'Question Bank & Papers'], ['admit', 'QR Admit Cards'], ['promotion', 'Student Promotion'], ['history', 'Academic History'], ['archive', 'Archive & Audit'],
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
  const [questions, setQuestions] = React.useState<any[]>([]);
  const [paperDrafts, setPaperDrafts] = React.useState<any[]>([]);
  const [resourceBusy, setResourceBusy] = React.useState(false);
  const [resourceText, setResourceText] = React.useState('');
  const [resourcePage, setResourcePage] = React.useState(1);
  const [timetableRows, setTimetableRows] = React.useState<any[]>([]);
  const [rooms, setRooms] = React.useState<any[]>([]);
  const [seatingPlans, setSeatingPlans] = React.useState<any[]>([]);
  const [admitCards, setAdmitCards] = React.useState<any[]>([]);
  const [promotionBatches, setPromotionBatches] = React.useState<any[]>([]);
  const [academicHistory, setAcademicHistory] = React.useState<any[]>([]);
  const [questionSelection, setQuestionSelection] = React.useState<string[]>([]);
  const [questionForm, setQuestionForm] = React.useState({ className: '', subject: '', chapter: '', topic: '', type: 'Short answer', difficulty: 'Medium', marks: '2', question: '', answer: '', sourceTitle: '', sourcePdfUrl: '', sourcePage: '' });
  const [paperForm, setPaperForm] = React.useState({ title: '', instructions: 'Attempt all questions as directed.', duration: '180' });
  const [timetableForm, setTimetableForm] = React.useState({ date: '', startTime: '09:00', endTime: '12:00', room: '', invigilator: '' });
  const [roomForm, setRoomForm] = React.useState({ name: '', capacity: '30', floor: '' });
  const [dutyForm, setDutyForm] = React.useState({ roomId: '', invigilator: '' });
  const [promotionForm, setPromotionForm] = React.useState({ fromClass: '', toClass: '', academicYear: '2027-28' });
  const [selectedHistoryStudent, setSelectedHistoryStudent] = React.useState('');
  const [qrImages, setQrImages] = React.useState<Record<string, string>>({});
  const [scanToken, setScanToken] = React.useState('');
  const [scanResult, setScanResult] = React.useState<any>(null);
  const [scanBusy, setScanBusy] = React.useState(false);

  const [reportStudentId, setReportStudentId] = React.useState('');
  const [reportSearch, setReportSearch] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [tab, setTab] = React.useState('overview');
  React.useEffect(() => {
    const requested = searchParams.get('tab');
    if (!requested) return;
    if (NAV.some(([value]) => value === requested)) {
      setTab(requested);
      return;
    }
    const mapped = resolveExamWorkspaceTab(requested);
    const fallbackMap: Record<string, string> = {
      paper_studio: 'papers',
      operations: 'duty',
      evaluation: 'marks',
      administration: 'promotion',
    };
    setTab(fallbackMap[mapped] || mapped);
  }, [searchParams]);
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


  React.useEffect(() => {
    if (!db || !branchId) return;
    const sources: [string, (rows: any[]) => void][] = [
      ['examination_question_bank', setQuestions], ['examination_question_papers', setPaperDrafts],
      ['examination_timetable', setTimetableRows], ['examination_rooms', setRooms],
      ['examination_seating_plans', setSeatingPlans], ['examination_admit_cards', setAdmitCards],
      ['student_promotion_batches', setPromotionBatches], ['student_academic_history', setAcademicHistory],
    ];
    const unsubs = sources.map(([name, setter]) => onSnapshot(query(collection(db, name), where('branchId', '==', branchId)),
      snap => setter(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      e => setError(e.message)));
    return () => unsubs.forEach(unsub => unsub());
  }, [db, branchId]);

  React.useEffect(() => {
    if (!admitCards.length) return;
    let cancelled = false;
    import('qrcode').then(async QRCode => {
      const pairs = await Promise.all(admitCards.map(async card => [card.id, await QRCode.toDataURL(JSON.stringify({ issuer: 'SGPC Ledger', token: card.token, examId: card.examId, studentId: card.studentId, branchId: card.branchId }), { width: 220, margin: 1 })] as const));
      if (!cancelled) setQrImages(old => ({ ...Object.fromEntries(pairs), ...old }));
    }).catch(e => setError(e?.message || 'Unable to restore admit card QR codes.'));
    return () => { cancelled = true; };
  }, [admitCards]);

  const activeExam = exams.find(e => e.id === selectedExam) || exams[0];
  const classStudents = students.filter(s => {
    if (s.status === 'Transferred' || s.status === 'Withdrawn') return false;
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


  const uploadExamResource = async (file: File | undefined) => {
    if (!file || !db || !uid) return;
    if (file.type !== 'application/pdf' || file.size > 20 * 1024 * 1024) { setError('Choose a PDF smaller than 20 MB.'); return; }
    setResourceBusy(true); setError('');
    try {
      const storage = getStorage(db.app);
      const path = 'exam-resources/' + encodeURIComponent(branchId) + '/' + uid + '/' + crypto.randomUUID() + '.pdf';
      const uploaded = await uploadBytes(storageRef(storage, path), file, { contentType: 'application/pdf', customMetadata: { branchId, uploadedBy: uid } });
      const url = await getDownloadURL(uploaded.ref);
      setQuestionForm(f => ({ ...f, sourceTitle: file.name, sourcePdfUrl: url }));
      // Text extraction is a teacher-reviewed suggestion, never an automatically approved question.
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs';
      const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      const page = await pdf.getPage(1);
      const textContent = await page.getTextContent();
      const extracted = textContent.items.map((item: any) => String(item.str || '')).join(' ').slice(0, 8000);
      setResourceText(extracted);
      setResourcePage(1);
      setNotice('PDF uploaded. Review the extracted text and write or adapt questions before saving.');
    } catch (e: any) { setError(e?.message || 'PDF upload or extraction failed. Check storage permissions and PDF worker deployment.'); }
    finally { setResourceBusy(false); }
  };

  const updatePaperStatus = async (paper: any, action: 'submit' | 'approve') => {
    if (!data.currentUser) return;
    setBusy(true);
    try {
      const token = await data.currentUser.getIdToken();
      const response = await fetch('/api/academics/exam-papers', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ paperId: paper.id, action }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Paper transition denied.');
      setNotice(action === 'submit' ? 'Paper submitted for moderation.' : 'Paper approved and locked for printing.');
    } catch (e: any) { setError(e?.message || 'Paper approval action failed.'); }
    finally { setBusy(false); }
  };

  const printDateSheet = () => {
    const rows = [...timetableRows].sort((a,b) => String(a.date).localeCompare(String(b.date)));
    if (!rows.length) { setError('Schedule exams before printing a date sheet.'); return; }
    const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
    const html = '<!doctype html><html><head><title>Examination Date Sheet</title><style>body{font-family:Arial;padding:28px}h1{text-align:center}table{width:100%;border-collapse:collapse}td,th{border:1px solid #888;padding:9px;text-align:left}</style></head><body><h1>SGPC Examination Date Sheet</h1><table><thead><tr><th>Date</th><th>Class</th><th>Subject</th><th>Examination</th><th>Time</th><th>Room</th></tr></thead><tbody>' + rows.map(r => '<tr>' + [r.date,r.className,r.subject,r.examName,String(r.startTime || '') + '–' + String(r.endTime || ''),r.room || '—'].map(v => '<td>' + escape(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table></body></html>';
    const win = window.open('', '_blank'); if (!win) { setError('Allow popups to print the date sheet.'); return; }
    win.document.write(html); win.document.close(); win.print();
  };

  const saveQuestion = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!db || !questionForm.question.trim() || !questionForm.subject.trim() || !questionForm.className.trim()) { setError('Enter class, subject and question text.'); return; }
    const marksValue = Number(questionForm.marks);
    if (!Number.isFinite(marksValue) || marksValue <= 0) { setError('Question marks must be greater than zero.'); return; }
    if (questionForm.sourcePdfUrl && !/^https:\/\//i.test(questionForm.sourcePdfUrl)) { setError('Use an HTTPS URL for an uploaded teacher resource.'); return; }
    if (questionForm.sourcePage && (!Number.isInteger(Number(questionForm.sourcePage)) || Number(questionForm.sourcePage) < 1)) { setError('Source page must be a positive whole number.'); return; }
    setBusy(true);
    try {
      const { answer, ...questionRecord } = questionForm;
      const ref = await addDoc(collection(db, 'examination_question_bank'), { ...questionRecord, marks: marksValue, branchId, status: 'approved_for_internal_use', createdBy: uid, createdAt: serverTimestamp(), schemaVersion: 1 });
      if (answer.trim()) await addDoc(collection(db, 'examination_question_answer_keys'), { questionId: ref.id, answer, branchId, createdBy: uid, createdAt: serverTimestamp() });
      setQuestionSelection(old => [...old, ref.id]);
      setQuestionForm(f => ({ ...f, question: '', answer: '' }));
      setNotice('Question saved to this branch question bank.');
    } catch (e: any) { setError(e?.message || 'Unable to save question.'); } finally { setBusy(false); }
  };

  const createQuestionPaper = async () => {
    if (!db || !activeExam || !paperForm.title.trim() || !questionSelection.length) { setError('Select an examination, enter a paper title and choose questions.'); return; }
    const selected = questions.filter(q => questionSelection.includes(q.id) && normalizeClassLabel(q.className) === normalizeClassLabel(activeExam.className) && String(q.subject || '').trim().toLowerCase() === activeExam.subject.trim().toLowerCase());
    if (!selected.length) { setError('Selected questions must match the examination class and subject.'); return; }
    const totalMarks = selected.reduce((sum, q) => sum + Number(q.marks || 0), 0);
    const durationMinutes = Number(paperForm.duration);
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 480) { setError('Paper duration must be between 1 and 480 minutes.'); return; }
    if (selected.length !== questionSelection.length) { setError('All selected questions must belong to the examination class and subject.'); return; }
    if (selected.some(q => !Number.isFinite(Number(q.marks)) || Number(q.marks) <= 0)) { setError('Every question requires valid marks.'); return; }
    if (Math.abs(totalMarks - Number(activeExam.maxMarks)) > 0.005) { setError(`Paper total ${totalMarks} must equal examination maximum ${activeExam.maxMarks}.`); return; }
    setBusy(true);
    try {
      await addDoc(collection(db, 'examination_question_papers'), { examId: activeExam.id, examName: activeExam.name, className: activeExam.className, subject: activeExam.subject, academicYear: activeExam.academicYear, title: paperForm.title, instructions: paperForm.instructions, durationMinutes, questionIds: selected.map(q => q.id), questions: selected.map(({ question, marks, type, chapter, difficulty, sourceTitle, sourcePdfUrl, sourcePage }, index) => ({ number: index + 1, question, marks, type, chapter, difficulty, sourceTitle: sourceTitle || '', sourcePdfUrl: sourcePdfUrl || '', sourcePage: sourcePage || '' })), totalMarks, status: 'draft', branchId, createdBy: uid, createdAt: serverTimestamp(), schemaVersion: 1 });
      setNotice(`Paper draft saved with ${selected.length} questions and ${totalMarks} marks. It remains a draft until moderated.`);
      setQuestionSelection([]);
    } catch (e: any) { setError(e?.message || 'Unable to create paper.'); } finally { setBusy(false); }
  };

  const saveTimetable = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!db || !activeExam || !timetableForm.date || !timetableForm.startTime || !timetableForm.endTime) { setError('Select an examination and complete the date and time.'); return; }
    if (timetableForm.endTime <= timetableForm.startTime) { setError('End time must be later than start time.'); return; }
    const conflict = timetableRows.find(r => r.date === timetableForm.date && timetableForm.startTime < r.endTime && timetableForm.endTime > r.startTime && (
      r.className === activeExam.className || (timetableForm.room.trim() && r.room === timetableForm.room.trim()) ||
      (timetableForm.invigilator.trim() && r.invigilator && r.invigilator.trim().toLowerCase() === timetableForm.invigilator.trim().toLowerCase())
    ));
    if (conflict) { const reason = conflict.className === activeExam.className ? 'class' : conflict.room === timetableForm.room.trim() ? 'room' : 'invigilator'; setError(`Timetable conflict: the selected ${reason} is already assigned to ${conflict.examName || 'another exam'} during this time.`); return; }
    setBusy(true);
    try {
      await addDoc(collection(db, 'examination_timetable'), { examId: activeExam.id, examName: activeExam.name, className: activeExam.className, subject: activeExam.subject, academicYear: activeExam.academicYear, ...timetableForm, branchId, createdBy: uid, createdAt: serverTimestamp(), status: 'scheduled' });
      setNotice('Examination timetable entry saved.');
      setTimetableForm(f => ({ ...f, date: '', room: '', invigilator: '' }));
    } catch (e: any) { setError(e?.message || 'Unable to save timetable.'); } finally { setBusy(false); }
  };

  const saveRoom = async (event: React.FormEvent) => {
    event.preventDefault();
    const capacity = Number(roomForm.capacity);
    if (!db || !roomForm.name.trim() || !Number.isInteger(capacity) || capacity < 1) { setError('Enter a room name and a valid positive capacity.'); return; }
    try {
      await addDoc(collection(db, 'examination_rooms'), { ...roomForm, capacity, branchId, createdBy: uid, createdAt: serverTimestamp(), active: true });
      setRoomForm({ name: '', capacity: '30', floor: '' }); setNotice('Examination room registered.');
    } catch (e: any) { setError(e?.message || 'Unable to save room.'); }
  };

  const generateSeating = async () => {
    if (!db || !activeExam || !dutyForm.roomId) { setError('Select an examination and a room.'); return; }
    const room = rooms.find(r => r.id === dutyForm.roomId);
    if (!room) { setError('Selected room is not available.'); return; }
    if (classStudents.length > Number(room.capacity)) { setError(`Room capacity ${room.capacity} is below the class strength of ${classStudents.length}.`); return; }
    const studentsForSeats = [...classStudents].sort((a,b) => String(a.rollNo || a.rollNumber || a.name || '').localeCompare(String(b.rollNo || b.rollNumber || b.name || ''), undefined, { numeric: true }));
    const seats = studentsForSeats.map((s, index) => ({ studentId: String(s.id || s.uid || s.admissionNumber || s.admissionNo), studentName: s.name || s.studentName || 'Student', admissionNo: s.admissionNo || s.admissionNumber || '', seatNumber: `${room.name}-${String(index + 1).padStart(3, '0')}` }));
    setBusy(true);
    try {
      await addDoc(collection(db, 'examination_seating_plans'), { examId: activeExam.id, examName: activeExam.name, className: activeExam.className, subject: activeExam.subject, examDate: activeExam.examDate, roomId: room.id, roomName: room.name, invigilator: dutyForm.invigilator, seats, branchId, createdBy: uid, createdAt: serverTimestamp(), schemaVersion: 1 });
      setNotice(`Seating plan created for ${seats.length} students in ${room.name}.`);
    } catch (e: any) { setError(e?.message || 'Unable to create seating plan.'); } finally { setBusy(false); }
  };

  const issueAdmitCards = async () => {
    if (!db || !activeExam || !classStudents.length) { setError('Select an examination with an available class roster.'); return; }
    setBusy(true); setError('');
    try {
      const QRCode = await import('qrcode');
      const images: Record<string, string> = {};
      for (const student of classStudents) {
        const studentId = String(student.id || student.uid || student.admissionNumber || student.admissionNo);
        if (admitCards.some(card => card.examId === activeExam.id && card.studentId === studentId)) continue;
        const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
        const qr = await QRCode.toDataURL(JSON.stringify({ issuer: 'SGPC Ledger', token, examId: activeExam.id, studentId, branchId }), { width: 220, margin: 1 });
        const clearance = getStudentAcademicFeeClearance(student, (data as any)?.studentReceipts || [], (data as any)?.feeStructures || []);
        const ref = await addDoc(collection(db, 'examination_admit_cards'), { examId: activeExam.id, examName: activeExam.name, examDate: activeExam.examDate, className: activeExam.className, subject: activeExam.subject, studentId, studentName: student.name || student.studentName || 'Student', admissionNo: student.admissionNo || student.admissionNumber || '', rollNo: student.rollNo || student.rollNumber || '', fatherName: student.fatherName || '', token, branchId, createdBy: uid, createdAt: serverTimestamp(), status: 'issued', feeClearanceStatus: clearance.isCleared ? 'Cleared' : 'Dues Pending', feeClearanceLabel: clearance.admitLabel, feePendingDues: clearance.pendingDues, schemaVersion: 1 });
        images[ref.id] = qr;
      }
      setQrImages(images); setNotice(`Issued ${classStudents.length} QR admit cards. Use Print cards to print the generated batch.`);
    } catch (e: any) { setError(e?.message || 'Unable to issue admit cards.'); } finally { setBusy(false); }
  };

  const verifyAdmitToken = async () => {
    if (!scanToken.trim() || !data.currentUser) { setError('Scan or paste an admit-card QR code first.'); return; }
    setScanBusy(true); setScanResult(null); setError('');
    try {
      const token = await data.currentUser.getIdToken();
      const response = await fetch('/api/auth/student-access', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ action: 'verify-admit-token', qr: scanToken.trim() }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || 'Admit card verification failed.');
      setScanResult(result); setScanToken('');
      setNotice(result.alreadyCheckedIn ? 'This admit card was already checked in. Duplicate scan recorded.' : 'Admit card verified. Student entry checked in successfully.');
    } catch (e: any) { setError(e?.message || 'Could not verify QR code.'); }
    finally { setScanBusy(false); }
  };
  const createPromotionBatch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!db || !promotionForm.fromClass.trim() || !promotionForm.toClass.trim() || promotionForm.fromClass === promotionForm.toClass) { setError('Choose different source and destination classes.'); return; }
    const candidates = students.filter(s => { const cls = normalizeClassLabel(s.className || s.class || s.currentClass || ''); const section = normalizeClassLabel(s.section || ''); const target = normalizeClassLabel(promotionForm.fromClass); return cls === target || cls + section === target; });
    if (!candidates.length) { setError('No active students found in the selected source class.'); return; }
    setBusy(true);
    try {
      await addDoc(collection(db, 'student_promotion_batches'), { ...promotionForm, studentIds: candidates.map(s => String(s.id)), studentNames: candidates.map(s => s.name || s.studentName || 'Student'), studentCount: candidates.length, branchId, status: 'pending_approval', createdBy: uid, createdAt: serverTimestamp(), schemaVersion: 1 });
      setNotice(`Promotion proposal created for ${candidates.length} students. Student master records remain unchanged until approval.`);
    } catch (e: any) { setError(e?.message || 'Unable to create promotion proposal.'); } finally { setBusy(false); }
  };

  const approvePromotion = async (batch: any) => {
    if (!db || !canApproveResults || batch.status !== 'pending_approval') return;
    const candidates = students.filter(s => (batch.studentIds || []).includes(String(s.id)));
    if (candidates.length !== Number(batch.studentCount)) { setError('Promotion stopped: the current student roster differs from the proposal. Recreate and review the batch.'); return; }
    if (candidates.length > 249) { setError('This promotion batch exceeds the safe atomic limit. Split it into smaller class groups before approval.'); return; }
    setBusy(true);
    try {
      const promotionWrite = writeBatch(db);
      for (const student of candidates) {
        const studentId = String(student.id);
        promotionWrite.update(doc(db, 'students', studentId), { className: batch.toClass, currentClass: batch.toClass, academicYear: batch.academicYear, promotedAt: serverTimestamp(), promotedBy: uid });
        promotionWrite.set(doc(collection(db, 'student_academic_history')), { studentId, studentName: student.name || student.studentName || 'Student', fromClass: batch.fromClass, toClass: batch.toClass, academicYear: batch.academicYear, eventType: 'promotion', branchId, batchId: batch.id, approvedBy: uid, createdAt: serverTimestamp() });
      }
      promotionWrite.update(doc(db, 'student_promotion_batches', batch.id), { status: 'approved', approvedBy: uid, approvedAt: serverTimestamp(), updatedAt: serverTimestamp() });
      await promotionWrite.commit();
      setNotice(`Promotion approved for ${candidates.length} students.`);
    } catch (e: any) { setError(e?.message || 'Promotion could not be completed. Check student write permissions.'); } finally { setBusy(false); }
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

  return <div className="mx-auto max-w-[1550px] space-y-6 p-3 sm:p-5 lg:p-7">
    {/* Redesigned Examination Centre Hero Header */}
    <div className="relative overflow-hidden rounded-3xl border border-[#D4A843]/30 bg-gradient-to-br from-[#0A1D37] via-[#102D50] to-[#1A3F6E] p-6 text-white shadow-xl">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#D4A843]/40 bg-[#D4A843]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#F8D26A]">
            <GraduationCap className="h-3.5 w-3.5" /> SGPC Academic &amp; Assessment Control Centre
          </div>
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Examination Centre</h1>
          <p className="max-w-2xl text-xs sm:text-sm text-slate-200">
            End-to-end examination lifecycle: planning, timetable conflict checks, marks entry, moderation, QR admit cards, seating plans, question bank, report cards &amp; student promotions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button onClick={() => setTab('planning')} className="rounded-xl bg-[#D4A843] font-bold text-[#0A1D37] hover:bg-[#e5b952]">
            <Plus className="mr-1.5 h-4 w-4" /> Create Examination
          </Button>
          <Button variant="outline" onClick={exportCsv} disabled={!activeExam} className="rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20">
            <FileText className="mr-1.5 h-4 w-4" /> Export Marks CSV
          </Button>
          <Button variant="outline" onClick={() => window.print()} className="rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20">
            <Printer className="mr-1.5 h-4 w-4" /> Print View
          </Button>
        </div>
      </div>
    </div>

    {error && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200"><AlertCircle className="mr-2 inline h-4 w-4"/>{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</div>}

    {/* 6-Card Executive KPI Strip */}
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {stat('Examinations', exams.length, <CalendarDays className="h-5 w-5"/>, 'Across this branch')}
      {stat('Marks Pending', pendingMarks, <ClipboardCheck className="h-5 w-5"/>, 'Awaiting submission')}
      {stat('Published Results', published, <ShieldCheck className="h-5 w-5"/>, 'Officially released')}
      {stat('QR Admit Cards', admitCards.length, <QrCode className="h-5 w-5"/>, 'Issued with fee check')}
      {stat('Question Bank', questions.length, <BookOpen className="h-5 w-5"/>, `${paperDrafts.length} paper drafts`)}
      {stat('Active Strength', activeExam ? classStudents.length : students.length, <Users className="h-5 w-5"/>, activeExam ? activeExam.className : 'All active students')}
    </div>

    <Tabs value={tab} onValueChange={setTab} className="space-y-4">
      <TabsList className="h-auto w-full justify-start gap-1.5 overflow-x-auto rounded-2xl border bg-slate-100/80 dark:bg-slate-900/80 p-1.5">
        {NAV.map(([value,label]) => <TabsTrigger key={value} value={value} className="shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-[#102D50] data-[state=active]:text-white data-[state=active]:shadow-sm">{label}</TabsTrigger>)}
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
        <div className="hidden print:block"><style>{`@media print { @page { size: A4 portrait; margin: 12mm; } body { background: white !important; } body * { visibility: hidden; } #sgpc-report-print, #sgpc-report-print * { visibility: visible; } #sgpc-report-print { display: block !important; position: absolute; inset: 0; width: 100%; } .report-page { break-after: page; page-break-after: always; color: #111; font-family: Arial, sans-serif; } .report-page:last-child { break-after: auto; page-break-after: auto; } }`}</style></div>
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
      
      <TabsContent value="timetable" className="space-y-4">
        <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Examination timetable & conflict checks</CardTitle><CardDescription>Schedule the selected examination. Overlapping sessions for the same class are blocked.</CardDescription></CardHeader><CardContent className="space-y-3">
          <select aria-label="Timetable examination" className="w-full rounded-lg border bg-background p-2 text-sm" value={activeExam?.id || ''} onChange={e=>setSelectedExam(e.target.value)}><option value="">Select examination</option>{exams.map(e=><option key={e.id} value={e.id}>{e.name} · {e.className} · {e.subject}</option>)}</select>
          <form onSubmit={saveTimetable} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-xs font-semibold">Date<Input required type="date" value={timetableForm.date} onChange={e=>setTimetableForm({...timetableForm,date:e.target.value})}/></label>
            <label className="text-xs font-semibold">Start time<Input required type="time" value={timetableForm.startTime} onChange={e=>setTimetableForm({...timetableForm,startTime:e.target.value})}/></label>
            <label className="text-xs font-semibold">End time<Input required type="time" value={timetableForm.endTime} onChange={e=>setTimetableForm({...timetableForm,endTime:e.target.value})}/></label>
            <label className="text-xs font-semibold">Room<Input value={timetableForm.room} onChange={e=>setTimetableForm({...timetableForm,room:e.target.value})} placeholder="Room / Hall"/></label>
            <label className="text-xs font-semibold">Invigilator<Input value={timetableForm.invigilator} onChange={e=>setTimetableForm({...timetableForm,invigilator:e.target.value})}/></label>
            <Button type="submit" disabled={busy || !activeExam} className="self-end">Save timetable</Button>
          </form>
          <Button type="button" variant="outline" disabled={!timetableRows.length} onClick={printDateSheet}><Printer className="mr-2 h-4 w-4"/>Print / Save date sheet as PDF</Button>
          <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead><tr className="border-b text-left"><th className="p-2">Date</th><th className="p-2">Class</th><th className="p-2">Subject / Exam</th><th className="p-2">Time</th><th className="p-2">Room</th></tr></thead><tbody>{[...timetableRows].sort((a,b)=>String(a.date).localeCompare(String(b.date))).map(r=><tr key={r.id} className="border-b"><td className="p-2">{r.date}</td><td className="p-2">{r.className}</td><td className="p-2">{r.subject}<span className="block text-xs text-muted-foreground">{r.examName}</span></td><td className="p-2">{r.startTime}–{r.endTime}</td><td className="p-2">{r.room || '—'}</td></tr>)}</tbody></table>{!timetableRows.length&&<p className="p-5 text-center text-sm text-muted-foreground">No timetable entries yet.</p>}</div>
        </CardContent></Card>
      </TabsContent>
      <TabsContent value="duty" className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Room register</CardTitle><CardDescription>Register room capacity before allocating students.</CardDescription></CardHeader><CardContent><form onSubmit={saveRoom} className="grid gap-2 sm:grid-cols-3"><Input required placeholder="Room name" value={roomForm.name} onChange={e=>setRoomForm({...roomForm,name:e.target.value})}/><Input required type="number" min="1" placeholder="Capacity" value={roomForm.capacity} onChange={e=>setRoomForm({...roomForm,capacity:e.target.value})}/><Input placeholder="Floor / Block" value={roomForm.floor} onChange={e=>setRoomForm({...roomForm,floor:e.target.value})}/><Button disabled={busy} type="submit" className="sm:col-span-3">Add examination room</Button></form><div className="mt-3 space-y-2">{rooms.map(r=><div key={r.id} className="flex justify-between rounded-lg border p-3 text-sm"><span>{r.name} · {r.floor || 'Floor not set'}</span><Badge>{r.capacity} seats</Badge></div>)}</div></CardContent></Card>
          <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Generate seating & invigilation</CardTitle><CardDescription>Creates a numbered seat for every student in the selected class. Room capacity is enforced.</CardDescription></CardHeader><CardContent className="space-y-3"><select className="w-full rounded-lg border bg-background p-2 text-sm" value={activeExam?.id || ''} onChange={e=>setSelectedExam(e.target.value)}><option value="">Select examination</option>{exams.map(e=><option key={e.id} value={e.id}>{e.name} · {e.className}</option>)}</select><select className="w-full rounded-lg border bg-background p-2 text-sm" value={dutyForm.roomId} onChange={e=>setDutyForm({...dutyForm,roomId:e.target.value})}><option value="">Select room</option>{rooms.map(r=><option key={r.id} value={r.id}>{r.name} · {r.capacity} seats</option>)}</select><Input placeholder="Invigilator name / staff ID" value={dutyForm.invigilator} onChange={e=>setDutyForm({...dutyForm,invigilator:e.target.value})}/><Button disabled={busy || !activeExam || !dutyForm.roomId} onClick={generateSeating}>Generate seating plan</Button></CardContent></Card>
        </div>
        <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Saved seating plans</CardTitle></CardHeader><CardContent className="space-y-2">{seatingPlans.map(p=><div key={p.id} className="rounded-xl border p-3"><div className="flex flex-wrap justify-between gap-2"><div className="font-semibold text-sm">{p.examName} · {p.roomName}</div><Badge>{p.seats?.length || 0} seats</Badge></div><p className="text-xs text-muted-foreground">{p.examDate} · {p.className} · Invigilator: {p.invigilator || 'Unassigned'}</p><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{(p.seats || []).map((seat:any)=><div key={seat.studentId} className="rounded border p-2 text-xs">{seat.seatNumber}<span className="block font-semibold">{seat.studentName}</span></div>)}</div></div>)}{!seatingPlans.length&&<p className="text-sm text-muted-foreground">No seating plans created yet.</p>}</CardContent></Card>
      </TabsContent>
      <TabsContent value="papers" className="space-y-4">
        <div className="grid gap-4 xl:grid-cols-2">
          <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Question bank</CardTitle><CardDescription>Store reusable questions by class, subject, chapter, type and difficulty.</CardDescription></CardHeader><CardContent className="space-y-3">
            <div className="space-y-2 rounded-xl border p-3"><label className="block text-sm font-semibold">Upload teacher resource or textbook PDF (20 MB max)</label><Input type="file" accept="application/pdf,.pdf" disabled={resourceBusy} onChange={e=>void uploadExamResource(e.target.files?.[0])}/><p className="text-xs text-muted-foreground">Text from page 1 is extracted as a drafting reference; teachers must verify questions against the book.</p>{resourceBusy && <p className="text-xs">Uploading and reading PDF…</p>}{resourceText && <><textarea readOnly className="min-h-32 w-full rounded border p-2 text-xs" value={resourceText}/><Button size="sm" variant="outline" type="button" onClick={()=>setQuestionForm(f=>({...f,question:resourceText.slice(0,1800),sourcePage:String(resourcePage)}))}>Use excerpt as question draft</Button></>}</div>
            <form onSubmit={saveQuestion} className="grid gap-2 sm:grid-cols-2">
              <Input required placeholder="Class / Section" value={questionForm.className} onChange={e=>setQuestionForm({...questionForm,className:e.target.value})}/>
              <Input required placeholder="Subject" value={questionForm.subject} onChange={e=>setQuestionForm({...questionForm,subject:e.target.value})}/>
              <Input placeholder="Chapter" value={questionForm.chapter} onChange={e=>setQuestionForm({...questionForm,chapter:e.target.value})}/>
              <Input placeholder="Topic" value={questionForm.topic} onChange={e=>setQuestionForm({...questionForm,topic:e.target.value})}/>
              <Input placeholder="Teacher resource / PDF textbook title" value={questionForm.sourceTitle} onChange={e=>setQuestionForm({...questionForm,sourceTitle:e.target.value})}/>
              <Input type="url" placeholder="Uploaded PDF resource URL (https://...)" value={questionForm.sourcePdfUrl} onChange={e=>setQuestionForm({...questionForm,sourcePdfUrl:e.target.value})}/>
              <Input type="number" min="1" placeholder="Source PDF page" value={questionForm.sourcePage} onChange={e=>setQuestionForm({...questionForm,sourcePage:e.target.value})}/>
              <select className="rounded-lg border bg-background p-2 text-sm" value={questionForm.type} onChange={e=>setQuestionForm({...questionForm,type:e.target.value})}>{['MCQ','Multiple select','True / False','Fill in the blanks','Match the following','Very short answer','Short answer','Long answer','Numerical','Diagram based','Comprehension','Practical'].map(t=><option key={t}>{t}</option>)}</select>
              <select className="rounded-lg border bg-background p-2 text-sm" value={questionForm.difficulty} onChange={e=>setQuestionForm({...questionForm,difficulty:e.target.value})}>{['Easy','Medium','Hard'].map(t=><option key={t}>{t}</option>)}</select>
              <Input required type="number" min="1" placeholder="Marks" value={questionForm.marks} onChange={e=>setQuestionForm({...questionForm,marks:e.target.value})}/>
              <textarea required className="min-h-20 rounded-lg border bg-background p-2 text-sm sm:col-span-2" placeholder="Question text" value={questionForm.question} onChange={e=>setQuestionForm({...questionForm,question:e.target.value})}/>
              <textarea className="min-h-16 rounded-lg border bg-background p-2 text-sm sm:col-span-2" placeholder="Answer key (staff-only)" value={questionForm.answer} onChange={e=>setQuestionForm({...questionForm,answer:e.target.value})}/>
              <Button disabled={busy} type="submit" className="sm:col-span-2">Save question</Button>
            </form>
            <div className="max-h-72 space-y-2 overflow-y-auto">{questions.filter(q=>!activeExam || (normalizeClassLabel(q.className)===normalizeClassLabel(activeExam.className) && String(q.subject||'').trim().toLowerCase()===activeExam.subject.trim().toLowerCase())).map(q=><label key={q.id} className="flex gap-2 rounded-lg border p-3 text-sm"><input type="checkbox" checked={questionSelection.includes(q.id)} onChange={e=>setQuestionSelection(old=>e.target.checked?[...old,q.id]:old.filter(id=>id!==q.id))}/><span className="min-w-0 flex-1"><b>{q.subject}</b> · {q.className} · {q.chapter || 'General'}<span className="block">{q.question}</span><span className="text-xs text-muted-foreground">{q.type} · {q.difficulty} · {q.marks} marks</span></span></label>)}{!questions.length&&<p className="text-xs text-muted-foreground">No questions in this branch bank.</p>}</div>
          </CardContent></Card>
          <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Question paper designer</CardTitle><CardDescription>Compose a paper from selected bank questions. Answer keys are stored separately in the restricted paper draft.</CardDescription></CardHeader><CardContent className="space-y-3"><select className="w-full rounded-lg border bg-background p-2 text-sm" value={activeExam?.id || ''} onChange={e=>setSelectedExam(e.target.value)}><option value="">Select examination</option>{exams.map(e=><option key={e.id} value={e.id}>{e.name} · {e.className} · {e.subject}</option>)}</select><Input placeholder="Paper title" value={paperForm.title} onChange={e=>setPaperForm({...paperForm,title:e.target.value})}/><Input placeholder="Duration in minutes" type="number" min="1" value={paperForm.duration} onChange={e=>setPaperForm({...paperForm,duration:e.target.value})}/><textarea className="min-h-16 w-full rounded-lg border bg-background p-2 text-sm" value={paperForm.instructions} onChange={e=>setPaperForm({...paperForm,instructions:e.target.value})}/><p className="text-xs text-muted-foreground">{questionSelection.length} questions selected · {questions.filter(q=>questionSelection.includes(q.id)).reduce((sum,q)=>sum+Number(q.marks||0),0)} total marks</p><Button disabled={busy || !activeExam || !questionSelection.length} onClick={createQuestionPaper}>Save paper draft</Button><div className="space-y-2 border-t pt-3">{paperDrafts.map(p=><div key={p.id} className="rounded-lg border p-3 text-sm"><b>{p.title}</b><span className="block text-xs text-muted-foreground">{p.className} · {p.subject} · {p.totalMarks} marks · {p.status}</span>{p.status === 'draft' && p.createdBy === uid && <Button size="sm" variant="outline" className="mt-2 mr-2" disabled={busy} onClick={()=>void updatePaperStatus(p,'submit')}>Submit for moderation</Button>}{p.status === 'submitted' && ['principal','admin','executive','assistant_director'].includes(role) && p.createdBy !== uid && <Button size="sm" className="mt-2 mr-2" disabled={busy} onClick={()=>void updatePaperStatus(p,'approve')}>Approve paper</Button>}<Button size="sm" variant="outline" className="mt-2" disabled={p.status !== 'approved'} onClick={()=>{const w=window.open('','_blank');if(w){w.document.write('<html><body style="font-family:Arial;padding:32px"><h2>'+String(p.title).replace(/</g,'&lt;')+'</h2><p>'+String(p.instructions||'').replace(/</g,'&lt;')+'</p>'+(p.questions||[]).map((q:any)=>'<p><b>'+q.number+'. ('+q.marks+' marks)</b> '+String(q.question).replace(/</g,'&lt;')+'</p>').join('')+'</body></html>');w.document.close();w.print();}}}>Print question paper</Button></div>)}</div></CardContent></Card>
        </div>
      </TabsContent>
      <TabsContent value="admit" className="space-y-4">
        <Card className="rounded-2xl print:hidden"><CardHeader><CardTitle className="text-base">QR admit card issuance</CardTitle><CardDescription>Issue a unique verification token and QR code for every student in the selected exam roster.</CardDescription></CardHeader><CardContent className="space-y-3"><select className="w-full rounded-lg border bg-background p-2 text-sm" value={activeExam?.id || ''} onChange={e=>setSelectedExam(e.target.value)}><option value="">Select examination</option>{exams.map(e=><option key={e.id} value={e.id}>{e.name} · {e.className}</option>)}</select><div className="flex flex-wrap gap-2"><Button disabled={busy || !activeExam} onClick={issueAdmitCards}><QrCode className="mr-2 h-4 w-4"/>Issue QR admit cards</Button><Button variant="outline" disabled={!Object.keys(qrImages).length} onClick={()=>window.print()}><Printer className="mr-2 h-4 w-4"/>Print generated batch</Button></div><p className="text-xs text-muted-foreground">Each QR uses a cryptographically random token. Verification checks the server-issued record, branch authorization and one-time entry status.</p>
<div className="rounded-xl border p-4 space-y-3">
  <div><h3 className="font-bold text-sm">Staff QR scanner / token verifier</h3><p className="text-xs text-muted-foreground">Use a QR scanner keyboard, camera scanner app, or paste the decoded QR text here.</p></div>
  <textarea className="min-h-20 w-full rounded-lg border bg-background p-2 text-sm" value={scanToken} onChange={e=>setScanToken(e.target.value)} placeholder="Paste QR payload or 64-character token…"/>
  <Button disabled={scanBusy || !scanToken.trim()} onClick={verifyAdmitToken}>{scanBusy ? "Verifying…" : "Verify QR & Check In"}</Button>
  {scanResult && <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100"><b>{scanResult.status}</b><p>{scanResult.studentName} · {scanResult.className}</p><p>{scanResult.examName} · {scanResult.examDate}</p><p className="text-xs">Admission: {scanResult.admissionNo || "—"}</p></div>}
</div></CardContent></Card>
        <div id="admit-card-print" className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">{admitCards.filter(c=>qrImages[c.id]).map(c=><div key={c.id} className="rounded-xl border-2 border-dashed p-4 text-center text-sm print:break-after-page"><h2 className="font-black">S.G.P.C. INSTITUTION</h2><b>EXAMINATION ADMIT CARD</b><p>{c.examName} · {c.examDate}</p><p className="mt-2 text-left">Student: {c.studentName}<br/>Admission: {c.admissionNo || '—'}<br/>Class: {c.className}<br/>Roll No.: {c.rollNo || '—'}<br/>Father: {c.fatherName || '—'}</p><img src={qrImages[c.id]} alt="Admit card QR code" className="mx-auto mt-3 h-36 w-36"/><p className="break-all text-[9px] text-muted-foreground">{c.token}</p></div>)}</div>
        {!admitCards.length&&<p className="text-sm text-muted-foreground">No admit cards issued yet for this branch.</p>}
      </TabsContent>
      <TabsContent value="promotion" className="space-y-4">
        <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Student promotion workflow</CardTitle><CardDescription>Prepare a class promotion proposal. Student master records change only after authorized approval.</CardDescription></CardHeader><CardContent><form onSubmit={createPromotionBatch} className="grid gap-3 sm:grid-cols-3"><label className="text-xs font-semibold">Promote from<Input required value={promotionForm.fromClass} onChange={e=>setPromotionForm({...promotionForm,fromClass:e.target.value})} placeholder="Class 5-A"/></label><label className="text-xs font-semibold">Promote to<Input required value={promotionForm.toClass} onChange={e=>setPromotionForm({...promotionForm,toClass:e.target.value})} placeholder="Class 6-A"/></label><label className="text-xs font-semibold">Academic session<Input required value={promotionForm.academicYear} onChange={e=>setPromotionForm({...promotionForm,academicYear:e.target.value})}/></label><Button disabled={busy} type="submit" className="sm:col-span-3">Prepare promotion proposal</Button></form><div className="mt-4 space-y-2">{promotionBatches.map(b=><div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"><div><b className="text-sm">{b.fromClass} → {b.toClass}</b><p className="text-xs text-muted-foreground">{b.academicYear} · {b.studentCount} students · {b.status}</p></div>{b.status==='pending_approval'&&canApproveResults?<Button size="sm" disabled={busy} onClick={()=>approvePromotion(b)}><ArrowUpCircle className="mr-1 h-4 w-4"/>Approve & promote</Button>:<Badge variant="secondary">{b.status}</Badge>}</div>)}</div></CardContent></Card>
      </TabsContent>
      <TabsContent value="history" className="space-y-4">
        <Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Student academic history</CardTitle><CardDescription>Consolidated published assessments and approved class progression for a selected student.</CardDescription></CardHeader><CardContent className="space-y-3"><select className="w-full rounded-lg border bg-background p-2 text-sm" value={selectedHistoryStudent} onChange={e=>setSelectedHistoryStudent(e.target.value)}><option value="">Select student</option>{students.map(s=><option key={s.id} value={String(s.id)}>{s.name || s.studentName} · {s.admissionNo || s.admissionNumber || ''}</option>)}</select>{selectedHistoryStudent&&<><div className="grid gap-2 sm:grid-cols-2">{resultSnapshots.filter(s=>s.branchId===branchId&&s.rows?.some(r=>r.studentId===selectedHistoryStudent)).map(s=><div key={s.id} className="rounded-lg border p-3 text-sm"><b>{s.examName}</b><p className="text-xs text-muted-foreground">{s.academicYear} · {s.className} · {s.subject}</p>{s.rows.filter(r=>r.studentId===selectedHistoryStudent).map(r=><p key={r.studentId}>{r.marks ?? '—'} marks · {r.gradeStatus}</p>)}</div>)}</div><div className="border-t pt-3"><b className="text-sm">Class progression</b>{academicHistory.filter(h=>h.studentId===selectedHistoryStudent).map(h=><p key={h.id} className="mt-2 text-sm">{h.fromClass} → {h.toClass} · {h.academicYear} · {h.eventType}</p>)}</div></>}</CardContent></Card>
      </TabsContent>
      <TabsContent value="archive"><Card className="rounded-2xl"><CardHeader><CardTitle className="text-base">Examination archive & audit</CardTitle><CardDescription>Historical records remain searchable by session, class, subject and examination.</CardDescription></CardHeader><CardContent><div className="space-y-2">{exams.filter(e=>e.status==='published').map(e=><div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"><div><p className="text-sm font-bold">{e.name}</p><p className="text-xs text-muted-foreground">{e.academicYear} · {e.className} · {e.subject}</p></div><Badge>{e.status}</Badge></div>)}{!exams.some(e=>e.status==='published')&&<p className="text-sm text-muted-foreground">No published examination records yet.</p>}</div></CardContent></Card></TabsContent>
    </Tabs>
    <p className="text-xs text-muted-foreground">Branch scope: {branchId} · Examination data is stored separately from student master records and published result snapshots are retained separately from editable marks.</p>
  </div>;
}
