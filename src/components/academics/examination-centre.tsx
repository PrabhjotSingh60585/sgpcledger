'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { useData } from '@/context/data-context';
import { getStudentAcademicFeeClearance } from '@/lib/academic-accounts-bridge';
import {
  calculateStudentResult,
  EXAM_WORKSPACES_4,
  resolveExamWorkspaceTab,
  type BankQuestion5,
  type ExaminationBlueprint5,
  type ExamWorkspaceId,
  type TextbookDocument,
} from '@/lib/academics/examination-engine-5';
import { exportDateSheetPdf } from '@/lib/academics/exam-pdf-engine';
import {
  enqueueExamOutbox,
  getExamOutbox,
  loadExamOfflineSnapshot,
  saveExamOfflineSnapshot,
  syncExamOutboxToFirestore,
} from '@/lib/offline/modules/exam-offline-manager';
import { PaperStudioWorkspace } from './exam5/paper-studio-workspace';
import { ExamOperationsConductWorkspace } from './exam5/exam-operations-conduct-workspace';
import { ExamAnalyticsWorkspace, ExamReportsLibrary } from './exam5/exam-analytics-reports-workspace';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  AlertCircle,
  ArrowUpCircle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  FileText,
  GraduationCap,
  LockKeyhole,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  Wifi,
} from 'lucide-react';

type Exam = {
  id: string;
  name: string;
  type: string;
  academicYear: string;
  className: string;
  subject: string;
  examDate: string;
  maxMarks: number;
  passMarks: number;
  status: string;
  branchId: string;
  createdAt?: any;
};

type ResultSnapshot = {
  id: string;
  examId: string;
  examName: string;
  className: string;
  subject: string;
  academicYear: string;
  branchId: string;
  rows: {
    studentId: string;
    studentName: string;
    marks: number | null;
    attendanceStatus: 'Present' | 'Absent' | 'Exempt';
    gradeStatus: string;
  }[];
  publishedAt?: any;
};

type Mark = {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  className: string;
  section?: string;
  subject: string;
  marks: number | null;
  attendanceStatus: 'Present' | 'Absent' | 'Exempt';
  teacherId?: string;
  status: string;
  branchId: string;
};

const normalizeClassLabel = (value: unknown) =>
  String(value || '')
    .toLowerCase()
    .replace(/^class\s*/, '')
    .replace(/[\s-]/g, '');

const EXAM_TYPES = [
  'Unit Test',
  'Monthly Test',
  'Half-Yearly',
  'Annual Examination',
  'Pre-Board',
  'Practical',
  'Internal Assessment',
  'Surprise Test',
  'Project Assessment',
  'Re-Examination',
];

const WORKFLOW_STEPS = [
  '1. Textbook & Syllabus',
  '2. Extract & Verify Questions',
  '3. Select Questions',
  '4. Live A4 Preview',
  '5. AI Correction & Blueprint',
  '6. Answer Key',
  '7. Moderation & Approval',
  '8. Confidential PDF & Print',
];

export function ExaminationCentre() {
  const searchParams = useSearchParams();
  const db = useFirestore();
  const data = useData() as any;

  const students = (data.students || []) as any[];
  const staffList = ((data.staff || data.employees || []) as any[]);
  const branchId = data.currentBranchId || data.currentUserProfile?.branchId || 'main_branch';
  const uid = data.currentUser?.uid || '';
  const role = String(data.currentUserRole || data.currentUserProfile?.role || '').toLowerCase();
  const canApproveResults = ['principal', 'admin', 'branch', 'branch_manager', 'executive', 'assistant_director'].includes(role);

  const [exams, setExams] = React.useState<Exam[]>([]);
  const [marks, setMarks] = React.useState<Mark[]>([]);
  const [resultSnapshots, setResultSnapshots] = React.useState<ResultSnapshot[]>([]);
  const [questions, setQuestions] = React.useState<BankQuestion5[]>([]);
  const [paperDrafts, setPaperDrafts] = React.useState<any[]>([]);
  const [textbooks, setTextbooks] = React.useState<TextbookDocument[]>([]);
  const [blueprints, setBlueprints] = React.useState<ExaminationBlueprint5[]>([]);
  const [timetableRows, setTimetableRows] = React.useState<any[]>([]);
  const [rooms, setRooms] = React.useState<any[]>([]);
  const [seatingPlans, setSeatingPlans] = React.useState<any[]>([]);
  const [admitCards, setAdmitCards] = React.useState<any[]>([]);
  const [conductLogs, setConductLogs] = React.useState<any[]>([]);
  const [incidents, setIncidents] = React.useState<any[]>([]);
  const [promotionBatches, setPromotionBatches] = React.useState<any[]>([]);
  const [academicHistory, setAcademicHistory] = React.useState<any[]>([]);

  const [qrImages, setQrImages] = React.useState<Record<string, string>>({});
  const [reportStudentId, setReportStudentId] = React.useState('');
  const [reportSearch, setReportSearch] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');

  const [tab, setTab] = React.useState<ExamWorkspaceId>('overview');
  const [selectedExam, setSelectedExam] = React.useState('');
  const [search, setSearch] = React.useState('');

  // Online / Offline state
  const [isOnline, setIsOnline] = React.useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [outboxCount, setOutboxCount] = React.useState<number>(0);

  const [form, setForm] = React.useState({
    name: '',
    type: 'Unit Test',
    academicYear: '2026-27',
    className: '',
    subject: '',
    examDate: '',
    maxMarks: '100',
    passMarks: '33',
  });
  const [timetableForm, setTimetableForm] = React.useState({
    date: '',
    startTime: '09:00',
    endTime: '12:00',
    room: '',
    invigilator: '',
  });
  const [promotionForm, setPromotionForm] = React.useState({
    fromClass: '',
    toClass: '',
    academicYear: '2027-28',
  });
  const [selectedHistoryStudent, setSelectedHistoryStudent] = React.useState('');

  // Sync URL ?tab= into 9-workspace shell
  React.useEffect(() => {
    const requested = searchParams.get('tab');
    if (requested) setTab(resolveExamWorkspaceTab(requested));
  }, [searchParams]);

  // Desktop keyboard shortcuts Alt+1..9
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const num = Number(e.key);
      if (num >= 1 && num <= EXAM_WORKSPACES_4.length) {
        e.preventDefault();
        setTab(EXAM_WORKSPACES_4[num - 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load offline snapshot on mount & listen for online/offline transitions
  React.useEffect(() => {
    const snap = loadExamOfflineSnapshot(branchId);
    if (snap) {
      if (snap.textbooks?.length) setTextbooks((prev) => (prev.length ? prev : snap.textbooks));
      if (snap.questions?.length) setQuestions((prev) => (prev.length ? prev : snap.questions));
      if (snap.paperDrafts?.length) setPaperDrafts((prev) => (prev.length ? prev : snap.paperDrafts));
      if (snap.blueprints?.length) setBlueprints((prev) => (prev.length ? prev : snap.blueprints));
      if (snap.marks?.length) setMarks((prev) => (prev.length ? prev : snap.marks));
    }
    setOutboxCount(getExamOutbox(branchId).length);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [branchId]);

  // Persist offline snapshot whenever core data updates
  React.useEffect(() => {
    if (!branchId) return;
    saveExamOfflineSnapshot({
      branchId,
      updatedAt: new Date().toISOString(),
      textbooks,
      questions,
      paperDrafts,
      blueprints,
      marks,
    });
  }, [branchId, textbooks, questions, paperDrafts, blueprints, marks]);

  // Real-time Firestore listeners (branch-scoped)
  React.useEffect(() => {
    if (!db || !branchId) return;
    const unsub = onSnapshot(
      query(collection(db, 'examination_assessments'), where('branchId', '==', branchId)),
      (snap) => {
        setExams(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data() } as Exam))
            .sort((a, b) => (a.examDate || '').localeCompare(b.examDate || ''))
        );
        setLoading(false);
      },
      (e) => {
        setError(e.message);
        setLoading(false);
      }
    );
    return unsub;
  }, [db, branchId]);

  React.useEffect(() => {
    if (!db || !branchId) return;
    const sources: Array<[string, (rows: any[]) => void]> = [
      ['examination_marks', setMarks],
      ['examination_result_snapshots', setResultSnapshots],
      ['examination_question_bank', setQuestions],
      ['examination_question_papers', setPaperDrafts],
      ['examination_textbooks', setTextbooks],
      ['examination_blueprints', setBlueprints],
      ['examination_timetable', setTimetableRows],
      ['examination_rooms', setRooms],
      ['examination_seating_plans', setSeatingPlans],
      ['examination_admit_cards', setAdmitCards],
      ['examination_conduct_logs', setConductLogs],
      ['examination_incidents', setIncidents],
      ['student_promotion_batches', setPromotionBatches],
      ['student_academic_history', setAcademicHistory],
    ];
    const unsubs = sources.map(([colName, setter]) =>
      onSnapshot(
        query(collection(db, colName), where('branchId', '==', branchId)),
        (snap) => setter(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (e) => {
          // Non-blocking warning if an optional sub-collection hasn't been indexed yet
          console.warn(`[ExamCentre] listener ${colName}:`, e.message);
        }
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [db, branchId]);

  // Restore admit card QR images
  React.useEffect(() => {
    if (!admitCards.length) return;
    let cancelled = false;
    import('qrcode')
      .then(async (QRCode) => {
        const pairs = await Promise.all(
          admitCards.map(
            async (card) =>
              [
                card.id,
                await QRCode.toDataURL(
                  JSON.stringify({
                    issuer: 'SGPC Ledger',
                    token: card.token,
                    examId: card.examId,
                    studentId: card.studentId,
                    branchId: card.branchId,
                  }),
                  { width: 220, margin: 1 }
                ),
              ] as const
          )
        );
        if (!cancelled) setQrImages((old) => ({ ...Object.fromEntries(pairs), ...old }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [admitCards]);

  const handleSyncOfflineOutbox = React.useCallback(async () => {
    if (!db || !isOnline) {
      setError('Cannot sync while offline.');
      return;
    }
    setBusy(true);
    try {
      const res = await syncExamOutboxToFirestore({
        branchId,
        db,
        addDocFn: addDoc,
        updateDocFn: updateDoc,
        collectionFn: collection,
        docFn: doc,
        serverTimestampFn: serverTimestamp,
      });
      setOutboxCount(res.remaining);
      if (res.synced > 0) {
        setNotice(`Synchronized ${res.synced} offline record(s) to cloud.`);
      }
      if (res.failed > 0) {
        setError(`${res.failed} offline record(s) failed to sync and remain queued.`);
      }
    } finally {
      setBusy(false);
    }
  }, [db, isOnline, branchId]);

  // Auto-sync when coming back online
  React.useEffect(() => {
    if (isOnline && outboxCount > 0 && db) {
      void handleSyncOfflineOutbox();
    }
  }, [isOnline, outboxCount, db, handleSyncOfflineOutbox]);

  const getAuthToken = async () => {
    if (!data.currentUser) return null;
    try {
      return await data.currentUser.getIdToken();
    } catch {
      return null;
    }
  };

  const activeExam = exams.find((e) => e.id === selectedExam) || exams[0];
  const classStudents = students.filter((s) => {
    if (s.status === 'Transferred' || s.status === 'Withdrawn') return false;
    const target = normalizeClassLabel(activeExam?.className);
    const cls = normalizeClassLabel(s.className || s.class || s.currentClass || '');
    const sec = normalizeClassLabel(s.section || '');
    return Boolean(activeExam && (cls === target || cls + sec === target));
  });
  const examMarks = marks.filter((m) => activeExam && m.examId === activeExam.id);
  const pendingMarks = exams.filter((e) => !marks.some((m) => m.examId === e.id && m.status === 'submitted')).length;
  const published = exams.filter((e) => e.status === 'published').length;
  const presentMarksList = examMarks.filter((m) => m.marks !== null && m.attendanceStatus === 'Present');
  const avg = presentMarksList.length
    ? Math.round(presentMarksList.reduce((n, m) => n + Number(m.marks || 0), 0) / presentMarksList.length)
    : 0;

  // Persist helper with offline fallback
  const persistRecord = async (
    colName: string,
    entityType: 'question' | 'paper_draft' | 'blueprint' | 'textbook' | 'conduct_log',
    payload: Record<string, unknown>,
    localUpdater?: (id: string) => void
  ): Promise<string | null> => {
    const cleanPayload = { ...payload, branchId, createdBy: uid, schemaVersion: 1 };
    if (!isOnline || !db) {
      const offlineId = `offline_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      enqueueExamOutbox(branchId, {
        entityType,
        action: 'create',
        collection: colName,
        payload: cleanPayload,
      });
      setOutboxCount(getExamOutbox(branchId).length);
      localUpdater?.(offlineId);
      setNotice('Saved offline. Changes will sync automatically when connected.');
      return offlineId;
    }
    const ref = await addDoc(collection(db, colName), {
      ...cleanPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  };

  // Exam Planning
  const createExam = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!db || !form.name.trim() || !form.className.trim() || !form.subject.trim() || !form.examDate) {
      setError('Complete examination name, class, subject and date.');
      return;
    }
    const max = Number(form.maxMarks);
    const pass = Number(form.passMarks);
    if (!Number.isFinite(max) || !Number.isFinite(pass) || max <= 0 || pass < 0 || pass > max) {
      setError('Enter valid maximum and passing marks.');
      return;
    }
    setBusy(true);
    try {
      const ref = await addDoc(collection(db, 'examination_assessments'), {
        ...form,
        maxMarks: max,
        passMarks: pass,
        status: 'draft',
        branchId,
        teacherId: uid,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        schemaVersion: 1,
      });
      setSelectedExam(ref.id);
      setForm((f) => ({ ...f, name: '', subject: '', examDate: '' }));
      setNotice('Examination saved as draft.');
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Could not save examination.');
    } finally {
      setBusy(false);
    }
  };

  const saveTimetable = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!db || !activeExam || !timetableForm.date || !timetableForm.startTime || !timetableForm.endTime) {
      setError('Select an examination and complete date and time.');
      return;
    }
    if (timetableForm.endTime <= timetableForm.startTime) {
      setError('End time must be later than start time.');
      return;
    }
    const conflict = timetableRows.find(
      (r) =>
        r.date === timetableForm.date &&
        timetableForm.startTime < r.endTime &&
        timetableForm.endTime > r.startTime &&
        (r.className === activeExam.className ||
          (timetableForm.room.trim() && r.room === timetableForm.room.trim()) ||
          (timetableForm.invigilator.trim() &&
            r.invigilator &&
            r.invigilator.trim().toLowerCase() === timetableForm.invigilator.trim().toLowerCase()))
    );
    if (conflict) {
      const reason =
        conflict.className === activeExam.className
          ? 'class'
          : conflict.room === timetableForm.room.trim()
            ? 'room'
            : 'invigilator';
      setError(`Timetable conflict: ${reason} already assigned to ${conflict.examName || 'another exam'}.`);
      return;
    }
    setBusy(true);
    try {
      await addDoc(collection(db, 'examination_timetable'), {
        examId: activeExam.id,
        examName: activeExam.name,
        className: activeExam.className,
        subject: activeExam.subject,
        academicYear: activeExam.academicYear,
        ...timetableForm,
        branchId,
        createdBy: uid,
        createdAt: serverTimestamp(),
        status: 'scheduled',
      });
      setNotice('Examination timetable entry saved.');
      setTimetableForm((f) => ({ ...f, date: '', room: '', invigilator: '' }));
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Unable to save timetable.');
    } finally {
      setBusy(false);
    }
  };

  // Paper Studio Callbacks
  const handleSaveTextbook = async (tb: Omit<TextbookDocument, 'id'>) => {
    return persistRecord('examination_textbooks', 'textbook', tb, (id) =>
      setTextbooks((prev) => [{ id, ...tb }, ...prev])
    );
  };

  const handleSaveQuestion = async (q: Omit<BankQuestion5, 'id'>) => {
    await persistRecord('examination_question_bank', 'question', q, (id) =>
      setQuestions((prev) => [{ id, ...q }, ...prev])
    );
  };

  const handleBatchSaveQuestions = async (qs: Array<Omit<BankQuestion5, 'id'>>) => {
    for (const q of qs) {
      await handleSaveQuestion(q);
    }
  };

  const handleSaveBlueprint = async (bp: Omit<ExaminationBlueprint5, 'id'>) => {
    await persistRecord('examination_blueprints', 'blueprint', bp, (id) =>
      setBlueprints((prev) => [{ id, ...bp }, ...prev])
    );
  };

  const handleSavePaperDraft = async (paper: Record<string, unknown>) => {
    await persistRecord('examination_question_papers', 'paper_draft', paper, (id) =>
      setPaperDrafts((prev) => [{ id, ...paper }, ...prev])
    );
  };

  const handlePaperWorkflowAction = async (
    paper: any,
    action: 'submit' | 'moderate_verify' | 'return_for_correction' | 'approve' | 'lock_version' | 'log_confidential_print',
    note?: string
  ) => {
    if (!data.currentUser) return;
    setBusy(true);
    try {
      const token = await data.currentUser.getIdToken();
      const response = await fetch('/api/academics/exam-papers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ paperId: paper.id, action, note }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Paper transition denied.');
      setNotice(`Paper workflow updated: ${result.status}`);
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Paper workflow action failed.');
    } finally {
      setBusy(false);
    }
  };

  // Marks & Results
  const ensureMarks = async () => {
    if (!db || !activeExam) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const existing = new Set(examMarks.map((m) => m.studentId));
      const roster = classStudents.filter(
        (s) => !existing.has(String(s.id || s.uid || s.admissionNumber || s.admissionNo))
      );
      for (const s of roster) {
        const studentId = String(s.id || s.uid || s.admissionNumber || s.admissionNo);
        await addDoc(collection(db, 'examination_marks'), {
          examId: activeExam.id,
          studentId,
          studentName: s.name || s.studentName || s.displayName || 'Student',
          className: activeExam.className,
          section: s.section || '',
          subject: activeExam.subject,
          marks: null,
          attendanceStatus: 'Present',
          status: 'draft',
          branchId,
          createdBy: uid,
          createdAt: serverTimestamp(),
        });
      }
      setNotice(roster.length ? `Added ${roster.length} students to marks register.` : 'Marks register up to date.');
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Could not create marks register.');
    } finally {
      setBusy(false);
    }
  };

  const saveMark = async (mark: Mark, value: string) => {
    if (!activeExam) return;
    const n = value === '' ? null : Number(value);
    if (n !== null && (!Number.isFinite(n) || n < 0 || n > activeExam.maxMarks)) {
      setError(`Marks must be between 0 and ${activeExam.maxMarks}.`);
      return;
    }
    if (!isOnline || !db) {
      setMarks((prev) => prev.map((m) => (m.id === mark.id ? { ...m, marks: n } : m)));
      enqueueExamOutbox(branchId, {
        entityType: 'mark_update',
        action: 'update',
        collection: 'examination_marks',
        docId: mark.id,
        payload: { marks: n, updatedBy: uid },
      });
      setOutboxCount(getExamOutbox(branchId).length);
      return;
    }
    try {
      await updateDoc(doc(db, 'examination_marks', mark.id), {
        marks: n,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
      setError('');
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Unable to save marks.');
    }
  };

  const setAttendance = async (mark: Mark, status: Mark['attendanceStatus']) => {
    if (!db) return;
    try {
      await updateDoc(doc(db, 'examination_marks', mark.id), {
        attendanceStatus: status,
        marks: status === 'Present' ? mark.marks : null,
        updatedAt: serverTimestamp(),
        updatedBy: uid,
      });
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Unable to update attendance.');
    }
  };

  const submitMarks = async () => {
    if (!db || !activeExam) return;
    const incomplete = examMarks.filter((m) => m.attendanceStatus === 'Present' && m.marks === null);
    if (incomplete.length) {
      setError(`${incomplete.length} present students still have no marks.`);
      return;
    }
    if (!examMarks.length) {
      setError('Create the student marks register first.');
      return;
    }
    setBusy(true);
    try {
      for (const m of examMarks) {
        await updateDoc(doc(db, 'examination_marks', m.id), {
          status: 'submitted',
          submittedAt: serverTimestamp(),
          submittedBy: uid,
        });
      }
      await updateDoc(doc(db, 'examination_assessments', activeExam.id), {
        status: 'marks_submitted',
        marksSubmittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNotice('Marks submitted for verification.');
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Submission failed.');
    } finally {
      setBusy(false);
    }
  };

  const approveResults = async () => {
    if (!db || !activeExam || !canApproveResults) return;
    if (activeExam.status !== 'marks_submitted') {
      setError('Only submitted marks can be approved.');
      return;
    }
    setBusy(true);
    try {
      await updateDoc(doc(db, 'examination_assessments', activeExam.id), {
        status: 'approved',
        approvedAt: serverTimestamp(),
        approvedBy: uid,
        updatedAt: serverTimestamp(),
      });
      setNotice('Result approved. You may now publish the immutable result snapshot.');
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Result approval failed.');
    } finally {
      setBusy(false);
    }
  };

  const publishResults = async () => {
    if (!db || !activeExam) return;
    if (activeExam.status !== 'approved') {
      setError('Only an approved examination can be published.');
      return;
    }
    setBusy(true);
    try {
      const finalRows = examMarks.map((m) => ({
        studentId: m.studentId,
        studentName: m.studentName,
        marks: m.marks,
        attendanceStatus: m.attendanceStatus,
        gradeStatus:
          m.attendanceStatus === 'Absent'
            ? 'Absent'
            : m.attendanceStatus === 'Exempt'
              ? 'Exempt'
              : Number(m.marks) >= activeExam.passMarks
                ? 'Pass'
                : 'Needs Review',
      }));
      await addDoc(collection(db, 'examination_result_snapshots'), {
        examId: activeExam.id,
        examName: activeExam.name,
        className: activeExam.className,
        subject: activeExam.subject,
        academicYear: activeExam.academicYear,
        branchId,
        rows: finalRows,
        publishedBy: uid,
        publishedAt: serverTimestamp(),
        schemaVersion: 1,
      });
      await updateDoc(doc(db, 'examination_assessments', activeExam.id), {
        status: 'published',
        publishedAt: serverTimestamp(),
        publishedBy: uid,
        updatedAt: serverTimestamp(),
      });
      setNotice('Immutable result snapshot published.');
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Result publication failed.');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    if (!activeExam) return;
    const rows = [
      ['Student', 'Class', 'Subject', 'Marks', 'Maximum', 'Grade', 'Status'],
      ...examMarks.map((m) => {
        const res = calculateStudentResult({
          marks: m.marks,
          maxMarks: activeExam.maxMarks,
          passMarks: activeExam.passMarks,
          attendanceStatus: m.attendanceStatus,
        });
        return [m.studentName, m.className, m.subject, m.marks ?? '', activeExam.maxMarks, res.grade, res.outcome];
      }),
    ];
    const csv = rows.map((row) => row.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `exam-${activeExam.id}-marks.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Operations Callbacks
  const handleSaveRoom = async (room: { name: string; capacity: number; floor: string }) => {
    if (!db) return;
    await addDoc(collection(db, 'examination_rooms'), {
      ...room,
      branchId,
      createdBy: uid,
      createdAt: serverTimestamp(),
      active: true,
    });
    setNotice('Examination room registered.');
  };

  const handleGenerateSeating = async (roomId: string, invigilator: string) => {
    if (!db || !activeExam) return;
    const room = rooms.find((r) => r.id === roomId);
    if (!room) {
      setError('Selected room not found.');
      return;
    }
    if (classStudents.length > Number(room.capacity)) {
      setError(`Room capacity (${room.capacity}) is below class strength (${classStudents.length}).`);
      return;
    }
    const sorted = [...classStudents].sort((a, b) =>
      String(a.rollNo || a.rollNumber || a.name || '').localeCompare(
        String(b.rollNo || b.rollNumber || b.name || ''),
        undefined,
        { numeric: true }
      )
    );
    const seats = sorted.map((s, idx) => ({
      studentId: String(s.id || s.uid || s.admissionNumber || s.admissionNo),
      studentName: s.name || s.studentName || 'Student',
      admissionNo: s.admissionNo || s.admissionNumber || '',
      seatNumber: `${room.name}-${String(idx + 1).padStart(3, '0')}`,
    }));
    await addDoc(collection(db, 'examination_seating_plans'), {
      examId: activeExam.id,
      examName: activeExam.name,
      className: activeExam.className,
      subject: activeExam.subject,
      examDate: activeExam.examDate,
      roomId: room.id,
      roomName: room.name,
      invigilator,
      seats,
      branchId,
      createdBy: uid,
      createdAt: serverTimestamp(),
      schemaVersion: 1,
    });
    setNotice(`Seating plan generated for ${seats.length} students in ${room.name}.`);
  };

  const handleIssueAdmitCards = async () => {
    if (!db || !activeExam || !classStudents.length) {
      setError('Select an examination with an active class roster.');
      return;
    }
    setBusy(true);
    try {
      const QRCode = await import('qrcode');
      const images: Record<string, string> = {};
      for (const student of classStudents) {
        const studentId = String(student.id || student.uid || student.admissionNumber || student.admissionNo);
        if (admitCards.some((card) => card.examId === activeExam.id && card.studentId === studentId)) continue;
        const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
        const qr = await QRCode.toDataURL(
          JSON.stringify({ issuer: 'SGPC Ledger', token, examId: activeExam.id, studentId, branchId }),
          { width: 220, margin: 1 }
        );
        const clearance = getStudentAcademicFeeClearance(
          student,
          (data as any)?.studentReceipts || [],
          (data as any)?.feeStructures || []
        );
        const ref = await addDoc(collection(db, 'examination_admit_cards'), {
          examId: activeExam.id,
          examName: activeExam.name,
          examDate: activeExam.examDate,
          className: activeExam.className,
          subject: activeExam.subject,
          studentId,
          studentName: student.name || student.studentName || 'Student',
          admissionNo: student.admissionNo || student.admissionNumber || '',
          rollNo: student.rollNo || student.rollNumber || '',
          fatherName: student.fatherName || '',
          token,
          branchId,
          createdBy: uid,
          createdAt: serverTimestamp(),
          status: 'issued',
          feeClearanceStatus: clearance.isCleared ? 'Cleared' : 'Dues Pending',
          feeClearanceLabel: clearance.admitLabel,
          feePendingDues: clearance.pendingDues,
          schemaVersion: 1,
        });
        images[ref.id] = qr;
      }
      setQrImages((old) => ({ ...old, ...images }));
      setNotice(`Issued QR admit cards for ${classStudents.length} students.`);
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Unable to issue admit cards.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAdmitToken = async (scanPayload: string) => {
    if (!data.currentUser) return null;
    const token = await data.currentUser.getIdToken();
    const response = await fetch('/api/auth/student-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'verify-admit-token', qr: scanPayload }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw new Error(result.error || 'Admit card verification failed.');
    setNotice(result.alreadyCheckedIn ? 'Already checked in.' : 'Admit card verified and checked in.');
    return result;
  };

  const handleSaveConductLog = async (log: Record<string, unknown>) => {
    await persistRecord('examination_conduct_logs', 'conduct_log', log, (id) =>
      setConductLogs((prev) => [{ id, ...log }, ...prev])
    );
  };

  const handleSaveIncident = async (inc: Record<string, unknown>) => {
    await persistRecord('examination_incidents', 'conduct_log', inc, (id) =>
      setIncidents((prev) => [{ id, ...inc }, ...prev])
    );
  };

  // Administration (Promotion)
  const createPromotionBatch = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!db || !promotionForm.fromClass.trim() || !promotionForm.toClass.trim() || promotionForm.fromClass === promotionForm.toClass) {
      setError('Choose different source and destination classes.');
      return;
    }
    const candidates = students.filter((s) => {
      const cls = normalizeClassLabel(s.className || s.class || s.currentClass || '');
      const section = normalizeClassLabel(s.section || '');
      const target = normalizeClassLabel(promotionForm.fromClass);
      return cls === target || cls + section === target;
    });
    if (!candidates.length) {
      setError('No active students found in the selected source class.');
      return;
    }
    setBusy(true);
    try {
      await addDoc(collection(db, 'student_promotion_batches'), {
        ...promotionForm,
        studentIds: candidates.map((s) => String(s.id)),
        studentNames: candidates.map((s) => s.name || s.studentName || 'Student'),
        studentCount: candidates.length,
        branchId,
        status: 'pending_approval',
        createdBy: uid,
        createdAt: serverTimestamp(),
        schemaVersion: 1,
      });
      setNotice(`Promotion proposal created for ${candidates.length} students.`);
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Unable to create promotion proposal.');
    } finally {
      setBusy(false);
    }
  };

  const approvePromotion = async (batch: any) => {
    if (!db || !canApproveResults || batch.status !== 'pending_approval') return;
    const candidates = students.filter((s) => (batch.studentIds || []).includes(String(s.id)));
    if (candidates.length !== Number(batch.studentCount)) {
      setError('Current roster differs from proposal. Recreate the batch.');
      return;
    }
    if (candidates.length > 249) {
      setError('Batch exceeds safe atomic limit (249).');
      return;
    }
    setBusy(true);
    try {
      const promotionWrite = writeBatch(db);
      for (const student of candidates) {
        const studentId = String(student.id);
        promotionWrite.update(doc(db, 'students', studentId), {
          className: batch.toClass,
          currentClass: batch.toClass,
          academicYear: batch.academicYear,
          promotedAt: serverTimestamp(),
          promotedBy: uid,
        });
        promotionWrite.set(doc(collection(db, 'student_academic_history')), {
          studentId,
          studentName: student.name || student.studentName || 'Student',
          fromClass: batch.fromClass,
          toClass: batch.toClass,
          academicYear: batch.academicYear,
          eventType: 'promotion',
          branchId,
          batchId: batch.id,
          approvedBy: uid,
          createdAt: serverTimestamp(),
        });
      }
      promotionWrite.update(doc(db, 'student_promotion_batches', batch.id), {
        status: 'approved',
        approvedBy: uid,
        approvedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await promotionWrite.commit();
      setNotice(`Promotion approved for ${candidates.length} students.`);
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : String(e)) || 'Promotion failed.');
    } finally {
      setBusy(false);
    }
  };

  const filteredExams = exams.filter((e) =>
    [e.name, e.className, e.subject, e.type].join(' ').toLowerCase().includes(search.toLowerCase())
  );
  const stat = (label: string, value: React.ReactNode, icon: React.ReactNode, detail: string) => (
    <Card className="rounded-2xl">
      <CardContent className="flex items-center gap-3 p-4">
        <div className="rounded-xl bg-primary/10 p-3 text-primary">{icon}</div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-2xl font-black">{value}</p>
          <p className="text-[11px] text-muted-foreground">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="mx-auto max-w-[1620px] space-y-5 p-3 sm:p-5 lg:p-6">
      {/* Desktop 5.0 Executive Header */}
      <div className="relative overflow-hidden rounded-3xl border border-[#D4A843]/30 bg-gradient-to-br from-[#0A1D37] via-[#102D50] to-[#1A3F6E] p-5 text-white shadow-xl">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A843]/40 bg-[#D4A843]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#F8D26A]">
                <GraduationCap className="h-3.5 w-3.5" /> SGPC Ledger Examination Centre 5.0
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  isOnline ? 'bg-emerald-500/20 text-emerald-200' : 'bg-amber-500/25 text-amber-200'
                }`}
              >
                {isOnline ? <Wifi className="h-3 w-3" /> : <CloudOff className="h-3 w-3" />}
                {isOnline ? 'Online · Cloud Synced' : 'Offline Mode'}
                {outboxCount > 0 ? ` · ${outboxCount} queued` : ''}
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
              Institutional Examination &amp; Paper Studio
            </h1>
            <p className="max-w-3xl text-xs text-slate-200 sm:text-sm">
              Textbook OCR &amp; AI Question Extraction · Live 3-Panel A4 Paper Studio · Blueprint Validation ·
              Synchronized Answer Keys · Moderation &amp; Confidential PDF · Conduct, Evaluation &amp; Analytics.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {outboxCount > 0 && isOnline && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleSyncOfflineOutbox()}
                className="rounded-xl border-amber-300/40 bg-amber-400/20 text-white hover:bg-amber-400/30"
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Sync ({outboxCount})
              </Button>
            )}
            <Button
              onClick={() => setTab('paper_studio')}
              className="rounded-xl bg-[#D4A843] font-bold text-[#0A1D37] hover:bg-[#e5b952]"
            >
              <BookOpen className="mr-1.5 h-4 w-4" /> Open Paper Studio
            </Button>
            <Button
              variant="outline"
              onClick={() => setTab('planning')}
              className="rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20"
            >
              <Plus className="mr-1.5 h-4 w-4" /> Plan Exam
            </Button>
            <Button
              variant="outline"
              onClick={() => window.print()}
              className="rounded-xl border-white/25 bg-white/10 text-white hover:bg-white/20"
            >
              <Printer className="mr-1.5 h-4 w-4" /> Print
            </Button>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200"
        >
          <AlertCircle className="mr-2 inline h-4 w-4" />
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <CheckCircle2 className="mr-2 inline h-4 w-4" />
          {notice}
        </div>
      )}

      {/* 6-Card KPI Strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stat('Examinations', exams.length, <CalendarDays className="h-5 w-5" />, 'Across this branch')}
        {stat('Textbooks', textbooks.length, <BookOpen className="h-5 w-5" />, 'Indexed PDFs + OCR')}
        {stat('Question Bank', questions.length, <FileText className="h-5 w-5" />, `${paperDrafts.length} papers`)}
        {stat('Marks Pending', pendingMarks, <ClipboardCheck className="h-5 w-5" />, 'Awaiting submission')}
        {stat('Published Results', published, <ShieldCheck className="h-5 w-5" />, 'Immutable snapshots')}
        {stat('QR Admit Cards', admitCards.length, <QrCode className="h-5 w-5" />, `${classStudents.length} in active class`)}
      </div>

      {/* 9-Workspace Desktop Tabs */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as ExamWorkspaceId)} className="space-y-4">
        <TabsList className="h-auto w-full justify-start gap-1.5 overflow-x-auto rounded-2xl border bg-slate-100/80 p-1.5 dark:bg-slate-900/80">
          {EXAM_WORKSPACES_4.map((ws, idx) => (
            <TabsTrigger
              key={ws.id}
              value={ws.id}
              title={`${ws.description} (Alt+${idx + 1})`}
              className="shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold data-[state=active]:bg-[#102D50] data-[state=active]:text-white data-[state=active]:shadow-sm"
            >
              <span className="mr-1.5 opacity-60">{idx + 1}.</span>
              {ws.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {/* 1. OVERVIEW */}
        <TabsContent value="overview" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Mandatory Institutional Examination Workflow</CardTitle>
              <CardDescription>Click any stage to jump directly to its workspace (Shortcuts: Alt+1 to Alt+9).</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((label, idx) => {
                const targetTab: ExamWorkspaceId = idx < 7 ? 'paper_studio' : 'paper_studio';
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setTab(targetTab)}
                    className="rounded-xl border bg-muted/30 p-3 text-left text-xs font-semibold transition hover:border-primary hover:bg-primary/5"
                  >
                    {label}
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base">Examination Pipeline</CardTitle>
                <CardDescription>Live status across {exams.length} branch examinations</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {['draft', 'scheduled', 'marks_submitted', 'approved', 'published'].map((s) => (
                  <div key={s} className="flex items-center justify-between rounded-xl border p-3">
                    <span className="text-sm capitalize">{s.replace('_', ' ')}</span>
                    <Badge variant="secondary">{exams.filter((e) => e.status === s).length}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base">Active Examination Context</CardTitle>
                <CardDescription>Selected exam carries across Paper Studio, Operations &amp; Marks.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <select
                  aria-label="Select examination"
                  className="w-full rounded-lg border bg-background p-2 text-sm"
                  value={selectedExam || activeExam?.id || ''}
                  onChange={(e) => setSelectedExam(e.target.value)}
                >
                  <option value="">Select examination</option>
                  {exams.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} · {e.className} · {e.subject}
                    </option>
                  ))}
                </select>
                {activeExam && (
                  <div className="space-y-1.5 rounded-xl border bg-muted/30 p-3 text-sm">
                    <p className="font-bold">{activeExam.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {activeExam.type} · {activeExam.examDate} · Max {activeExam.maxMarks} marks
                    </p>
                    <Badge>{activeExam.status}</Badge>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Recent Examinations</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                'Loading examinations…'
              ) : exams.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="p-2">Examination</th>
                        <th className="p-2">Class / Subject</th>
                        <th className="p-2">Date</th>
                        <th className="p-2">Status</th>
                        <th className="p-2"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {exams.slice(0, 10).map((e) => (
                        <tr key={e.id} className="border-b last:border-0">
                          <td className="p-2 font-semibold">{e.name}</td>
                          <td className="p-2">
                            {e.className} · {e.subject}
                          </td>
                          <td className="p-2">{e.examDate}</td>
                          <td className="p-2">
                            <Badge variant="secondary">{e.status}</Badge>
                          </td>
                          <td className="p-2 space-x-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedExam(e.id);
                                setTab('paper_studio');
                              }}
                            >
                              Paper Studio
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedExam(e.id);
                                setTab('evaluation');
                              }}
                            >
                              Marks
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No examinations created yet. Start with Planning.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. PLANNING & TIMETABLE */}
        <TabsContent value="planning" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-2">
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base">Create Examination</CardTitle>
                <CardDescription>New records are saved as drafts and require approval before publication.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={createExam} className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs font-semibold sm:col-span-2">
                    Examination name
                    <Input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Half-Yearly Examination"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    Type
                    <select
                      className="w-full rounded-lg border bg-background p-2.5 text-sm"
                      value={form.type}
                      onChange={(e) => setForm({ ...form, type: e.target.value })}
                    >
                      {EXAM_TYPES.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    Academic session
                    <Input
                      required
                      value={form.academicYear}
                      onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    Class / Section
                    <Input
                      required
                      value={form.className}
                      onChange={(e) => setForm({ ...form, className: e.target.value })}
                      placeholder="e.g. Class VIII"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    Subject
                    <Input
                      required
                      value={form.subject}
                      onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    Examination date
                    <Input
                      required
                      type="date"
                      value={form.examDate}
                      onChange={(e) => setForm({ ...form, examDate: e.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    Maximum marks
                    <Input
                      required
                      type="number"
                      min="1"
                      value={form.maxMarks}
                      onChange={(e) => setForm({ ...form, maxMarks: e.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold">
                    Passing marks
                    <Input
                      required
                      type="number"
                      min="0"
                      value={form.passMarks}
                      onChange={(e) => setForm({ ...form, passMarks: e.target.value })}
                    />
                  </label>
                  <Button disabled={busy} type="submit" className="rounded-xl sm:col-span-2">
                    <Plus className="mr-2 h-4 w-4" />
                    {busy ? 'Saving…' : 'Save Examination Draft'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base">Examination Register ({filteredExams.length})</CardTitle>
                <CardDescription>Search and select an examination to continue its workflow.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    className="pl-9"
                    placeholder="Search examinations…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {filteredExams.map((e) => (
                    <button
                      key={e.id}
                      onClick={() => setSelectedExam(e.id)}
                      className={`w-full rounded-xl border p-3 text-left transition hover:bg-muted ${
                        activeExam?.id === e.id ? 'border-primary bg-primary/5' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm">{e.name}</span>
                        <Badge variant="secondary">{e.status}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {e.className} · {e.subject} · {e.examDate} · Max {e.maxMarks}
                      </p>
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="rounded-2xl">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Date Sheet &amp; Conflict-Aware Timetable</CardTitle>
                  <CardDescription>Blocks overlapping class, room, or invigilator schedules automatically.</CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!timetableRows.length}
                  onClick={() => void exportDateSheetPdf(timetableRows)}
                >
                  <Printer className="mr-2 h-4 w-4" /> Export Date Sheet PDF
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={saveTimetable} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <Input
                  required
                  type="date"
                  value={timetableForm.date}
                  onChange={(e) => setTimetableForm({ ...timetableForm, date: e.target.value })}
                />
                <Input
                  required
                  type="time"
                  value={timetableForm.startTime}
                  onChange={(e) => setTimetableForm({ ...timetableForm, startTime: e.target.value })}
                />
                <Input
                  required
                  type="time"
                  value={timetableForm.endTime}
                  onChange={(e) => setTimetableForm({ ...timetableForm, endTime: e.target.value })}
                />
                <Input
                  placeholder="Room / Hall"
                  value={timetableForm.room}
                  onChange={(e) => setTimetableForm({ ...timetableForm, room: e.target.value })}
                />
                <Button type="submit" disabled={busy || !activeExam}>
                  Schedule Slot
                </Button>
              </form>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px] text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="p-2">Date</th>
                      <th className="p-2">Class</th>
                      <th className="p-2">Subject / Exam</th>
                      <th className="p-2">Time</th>
                      <th className="p-2">Room</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...timetableRows]
                      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
                      .map((r) => (
                        <tr key={r.id} className="border-b">
                          <td className="p-2">{r.date}</td>
                          <td className="p-2">{r.className}</td>
                          <td className="p-2">
                            {r.subject}
                            <span className="block text-xs text-muted-foreground">{r.examName}</span>
                          </td>
                          <td className="p-2">
                            {r.startTime}–{r.endTime}
                          </td>
                          <td className="p-2">{r.room || '—'}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 3. PAPER STUDIO 5.0 */}
        <TabsContent value="paper_studio">
          <PaperStudioWorkspace
            exams={exams}
            activeExam={activeExam}
            onSelectExam={setSelectedExam}
            questions={questions}
            paperDrafts={paperDrafts}
            textbooks={textbooks}
            blueprints={blueprints}
            onSaveTextbook={handleSaveTextbook}
            onSaveQuestion={handleSaveQuestion}
            onBatchSaveQuestions={handleBatchSaveQuestions}
            onSaveBlueprint={handleSaveBlueprint}
            onSavePaperDraft={handleSavePaperDraft}
            onPaperWorkflowAction={handlePaperWorkflowAction}
            getAuthToken={getAuthToken}
            branchId={branchId}
            uid={uid}
            role={role}
            onNotice={setNotice}
            onError={setError}
          />
        </TabsContent>

        {/* 4. EXAM OPERATIONS & CONDUCT */}
        <TabsContent value="operations">
          <ExamOperationsConductWorkspace
            exams={exams}
            activeExam={activeExam}
            onSelectExam={setSelectedExam}
            classStudents={classStudents}
            staffList={staffList}
            rooms={rooms}
            seatingPlans={seatingPlans}
            admitCards={admitCards}
            qrImages={qrImages}
            timetableRows={timetableRows}
            conductLogs={conductLogs}
            incidents={incidents}
            onSaveRoom={handleSaveRoom}
            onGenerateSeating={handleGenerateSeating}
            onIssueAdmitCards={handleIssueAdmitCards}
            onVerifyAdmitToken={handleVerifyAdmitToken}
            onSaveConductLog={handleSaveConductLog}
            onSaveIncident={handleSaveIncident}
            busy={busy}
            onNotice={setNotice}
            onError={setError}
          />
        </TabsContent>

        {/* 5. EVALUATION (MARKS REGISTER) */}
        <TabsContent value="evaluation" className="space-y-4">
          <Card className="rounded-2xl">
            <CardHeader>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">Teacher Marks Register &amp; Grading</CardTitle>
                  <CardDescription>
                    Auto-calculates percentage &amp; CBSE/SGPC Ledger grade (A1–E). Works offline with cloud sync.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={!activeExam || busy} onClick={ensureMarks}>
                    Load Class Roster
                  </Button>
                  <Button size="sm" variant="outline" disabled={!activeExam} onClick={exportCsv}>
                    <FileText className="mr-1 h-4 w-4" /> Export CSV
                  </Button>
                  <Button size="sm" disabled={!activeExam || busy} onClick={submitMarks}>
                    Submit for Verification
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <select
                aria-label="Select examination for marks"
                className="w-full rounded-lg border bg-background p-2 text-sm"
                value={activeExam?.id || ''}
                onChange={(e) => setSelectedExam(e.target.value)}
              >
                <option value="">Select examination</option>
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} · {e.className} · {e.subject}
                  </option>
                ))}
              </select>
              {activeExam && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[700px] text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="p-2">Student</th>
                        <th className="p-2">Attendance</th>
                        <th className="p-2">Marks / {activeExam.maxMarks}</th>
                        <th className="p-2">Percentage</th>
                        <th className="p-2">Grade</th>
                        <th className="p-2">Outcome</th>
                      </tr>
                    </thead>
                    <tbody>
                      {examMarks.map((m) => {
                        const res = calculateStudentResult({
                          marks: m.marks,
                          maxMarks: activeExam.maxMarks,
                          passMarks: activeExam.passMarks,
                          attendanceStatus: m.attendanceStatus,
                        });
                        return (
                          <tr key={m.id} className="border-b">
                            <td className="p-2 font-medium">{m.studentName}</td>
                            <td className="p-2">
                              <select
                                disabled={activeExam.status === 'published' || m.status === 'submitted'}
                                className="rounded border bg-background p-1.5"
                                value={m.attendanceStatus}
                                onChange={(e) => setAttendance(m, e.target.value as Mark['attendanceStatus'])}
                              >
                                <option>Present</option>
                                <option>Absent</option>
                                <option>Exempt</option>
                              </select>
                            </td>
                            <td className="p-2">
                              <Input
                                aria-label={`Marks for ${m.studentName}`}
                                disabled={
                                  activeExam.status === 'published' ||
                                  m.status === 'submitted' ||
                                  m.attendanceStatus !== 'Present'
                                }
                                type="number"
                                min="0"
                                max={activeExam.maxMarks}
                                className="w-28"
                                defaultValue={m.marks ?? ''}
                                onBlur={(e) => saveMark(m, e.target.value)}
                              />
                            </td>
                            <td className="p-2 text-xs">
                              {res.percentage !== null ? `${res.percentage}%` : '—'}
                            </td>
                            <td className="p-2">
                              <Badge variant="outline">{res.grade}</Badge>
                            </td>
                            <td className="p-2">
                              <Badge variant={res.outcome === 'Pass' ? 'default' : 'destructive'}>
                                {res.outcome}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!examMarks.length && (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      Select an examination and load its class roster.
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 6. RESULTS & REPORT CARDS */}
        <TabsContent value="results" className="space-y-4">
          <Card className="rounded-2xl print:hidden">
            <CardHeader>
              <CardTitle className="text-base">Result Verification &amp; Publication</CardTitle>
              <CardDescription>
                Results are calculated from submitted marks. Publication is locked until authorized approval.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <select
                className="w-full rounded-lg border bg-background p-2 text-sm"
                value={activeExam?.id || ''}
                onChange={(e) => setSelectedExam(e.target.value)}
              >
                <option value="">Select examination</option>
                {exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} · {e.className} · {e.subject}
                  </option>
                ))}
              </select>
              {activeExam && (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-muted p-3">
                      <p className="text-xs text-muted-foreground">Marks recorded</p>
                      <p className="text-xl font-black">
                        {examMarks.filter((m) => m.marks !== null || m.attendanceStatus !== 'Present').length}/
                        {examMarks.length}
                      </p>
                    </div>
                    <div className="rounded-xl bg-muted p-3">
                      <p className="text-xs text-muted-foreground">Average marks</p>
                      <p className="text-xl font-black">{avg}</p>
                    </div>
                    <div className="rounded-xl bg-muted p-3">
                      <p className="text-xs text-muted-foreground">Pass</p>
                      <p className="text-xl font-black">
                        {examMarks.filter((m) => m.marks !== null && Number(m.marks) >= activeExam.passMarks).length}
                      </p>
                    </div>
                    <div className="rounded-xl bg-muted p-3">
                      <p className="text-xs text-muted-foreground">Needs review</p>
                      <p className="text-xl font-black">
                        {examMarks.filter((m) => m.marks !== null && Number(m.marks) < activeExam.passMarks).length}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">Status: {activeExam.status}</Badge>
                    {canApproveResults && activeExam.status === 'marks_submitted' && (
                      <Button disabled={busy} onClick={approveResults}>
                        <ShieldCheck className="mr-2 h-4 w-4" /> Approve Verified Result
                      </Button>
                    )}
                    <Button disabled={busy || activeExam.status !== 'approved'} onClick={publishResults}>
                      <ShieldCheck className="mr-2 h-4 w-4" /> Publish Approved Result
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    <LockKeyhole className="mr-1 inline h-3.5 w-3.5" />
                    Only an authorized academic approval process can set an assessment to approved.
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          {/* Report Card Generator */}
          <Card className="rounded-2xl print:hidden">
            <CardHeader>
              <CardTitle className="text-base">Report Card Generator</CardTitle>
              <CardDescription>Generate A4 report cards from published immutable result snapshots.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Search student by name or admission number…"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    !activeExam ||
                    !resultSnapshots.some(
                      (s) =>
                        s.className === activeExam.className &&
                        s.academicYear === activeExam.academicYear &&
                        s.branchId === branchId
                    )
                  }
                  onClick={() => {
                    setReportStudentId('');
                    window.print();
                  }}
                >
                  <Printer className="mr-2 h-4 w-4" /> Print Class Report Cards
                </Button>
                <Button size="sm" disabled={!reportStudentId} onClick={() => window.print()}>
                  <Printer className="mr-2 h-4 w-4" /> Print Selected Student
                </Button>
              </div>
              <div className="max-h-60 space-y-2 overflow-y-auto">
                {classStudents
                  .filter((s) =>
                    (String(s.name || '') + ' ' + String(s.admissionNo || ''))
                      .toLowerCase()
                      .includes(reportSearch.toLowerCase())
                  )
                  .map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setReportStudentId(s.id)}
                      className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-sm hover:bg-muted ${
                        reportStudentId === s.id ? 'border-primary bg-primary/5' : ''
                      }`}
                    >
                      <span>
                        <span className="block font-semibold">{s.name}</span>
                        <span className="text-xs text-muted-foreground">
                          Admission: {s.admissionNo || '—'} · Roll: {s.rollNo || s.rollNumber || '—'}
                        </span>
                      </span>
                      <Badge variant="secondary">{reportStudentId === s.id ? 'Selected' : 'Select'}</Badge>
                    </button>
                  ))}
              </div>
            </CardContent>
          </Card>

          <div className="hidden print:block">
            <style>{`@media print { @page { size: A4 portrait; margin: 12mm; } body { background: white !important; } body * { visibility: hidden; } #sgpc-report-print, #sgpc-report-print * { visibility: visible; } #sgpc-report-print { display: block !important; position: absolute; inset: 0; width: 100%; } .report-page { break-after: page; page-break-after: always; color: #111; font-family: Arial, sans-serif; } .report-page:last-child { break-after: auto; page-break-after: auto; } }`}</style>
          </div>
          <div id="sgpc-report-print" className="hidden print:block">
            {students
              .filter((s) => {
                const cls = normalizeClassLabel(s.className || s.class || s.currentClass || '');
                const target = normalizeClassLabel(activeExam?.className);
                return (
                  (cls === target || cls + normalizeClassLabel(s.section || '') === target) &&
                  (!reportStudentId || s.id === reportStudentId)
                );
              })
              .filter((s) =>
                resultSnapshots.some(
                  (snap) =>
                    snap.branchId === branchId &&
                    snap.className === activeExam?.className &&
                    snap.academicYear === activeExam?.academicYear &&
                    snap.rows?.some((row) => row.studentId === s.id)
                )
              )
              .map((student) => {
                const snapshots = resultSnapshots.filter(
                  (snap) =>
                    snap.branchId === branchId &&
                    snap.className === activeExam?.className &&
                    snap.academicYear === activeExam?.academicYear &&
                    snap.rows?.some((row) => row.studentId === student.id)
                );
                const entries = snapshots.flatMap((snap) =>
                  snap.rows
                    .filter((row) => row.studentId === student.id)
                    .map((row) => ({
                      ...row,
                      examName: snap.examName,
                      subject: snap.subject,
                      maxMarks: exams.find((e) => e.id === snap.examId)?.maxMarks || 0,
                    }))
                );
                const valid = entries.filter((row) => row.attendanceStatus === 'Present' && row.marks !== null);
                const obtained = valid.reduce((sum, row) => sum + Number(row.marks || 0), 0);
                const maximum = valid.reduce((sum, row) => sum + Number(row.maxMarks || 0), 0);
                const percent = maximum ? (obtained / maximum) * 100 : 0;
                return (
                  <section key={student.id} className="report-page border bg-white p-5 text-black">
                    <header className="border-b-2 border-black pb-3 text-center">
                      <h1 className="text-xl font-bold">S.G.P.C. INSTITUTION</h1>
                      <p className="text-sm font-semibold">STUDENT ACADEMIC REPORT CARD</p>
                      <p className="text-xs">Academic Session: {activeExam?.academicYear}</p>
                    </header>
                    <div className="my-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                      <p>
                        <b>Student:</b> {student.name}
                      </p>
                      <p>
                        <b>Admission No.:</b> {student.admissionNo || '—'}
                      </p>
                      <p>
                        <b>Class:</b> {student.className || student.currentClass || activeExam?.className}{' '}
                        {student.section || ''}
                      </p>
                      <p>
                        <b>Roll No.:</b> {student.rollNo || student.rollNumber || '—'}
                      </p>
                    </div>
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-gray-100">
                          <th className="border border-black p-2 text-left">Assessment</th>
                          <th className="border border-black p-2 text-left">Subject</th>
                          <th className="border border-black p-2">Max</th>
                          <th className="border border-black p-2">Obtained</th>
                          <th className="border border-black p-2">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {entries.map((row, i) => (
                          <tr key={i}>
                            <td className="border border-black p-2">{row.examName}</td>
                            <td className="border border-black p-2">{row.subject}</td>
                            <td className="border border-black p-2 text-center">{row.maxMarks || '—'}</td>
                            <td className="border border-black p-2 text-center">
                              {row.attendanceStatus === 'Present' ? row.marks ?? '—' : '—'}
                            </td>
                            <td className="border border-black p-2 text-center">
                              {row.attendanceStatus === 'Present' ? row.gradeStatus : row.attendanceStatus}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="my-4 grid grid-cols-3 gap-3 text-sm">
                      <p>
                        <b>Total:</b> {obtained} / {maximum}
                      </p>
                      <p>
                        <b>Percentage:</b> {maximum ? percent.toFixed(2) + '%' : '—'}
                      </p>
                      <p>
                        <b>Assessments:</b> {entries.length}
                      </p>
                    </div>
                    <div className="mt-16 grid grid-cols-3 gap-6 text-center text-xs">
                      <p className="border-t border-black pt-2">Class Teacher</p>
                      <p className="border-t border-black pt-2">Principal</p>
                      <p className="border-t border-black pt-2">Parent / Guardian</p>
                    </div>
                  </section>
                );
              })}
          </div>
        </TabsContent>

        {/* 7. ANALYTICS */}
        <TabsContent value="analytics">
          <ExamAnalyticsWorkspace exams={exams} marks={marks} questions={questions} />
        </TabsContent>

        {/* 8. REPORTS LIBRARY */}
        <TabsContent value="reports">
          <ExamReportsLibrary
            exams={exams}
            marks={marks}
            timetableRows={timetableRows}
            incidents={incidents}
            conductLogs={conductLogs}
            onExportActiveMarksCsv={exportCsv}
            activeExam={activeExam}
          />
        </TabsContent>

        {/* 9. ADMINISTRATION (PROMOTION, HISTORY & ARCHIVE) */}
        <TabsContent value="administration" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base">Student Promotion Workflow</CardTitle>
                <CardDescription>Student master records update only after authorized approval.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={createPromotionBatch} className="grid gap-3 sm:grid-cols-3">
                  <Input
                    required
                    value={promotionForm.fromClass}
                    onChange={(e) => setPromotionForm({ ...promotionForm, fromClass: e.target.value })}
                    placeholder="From (e.g. Class 5-A)"
                  />
                  <Input
                    required
                    value={promotionForm.toClass}
                    onChange={(e) => setPromotionForm({ ...promotionForm, toClass: e.target.value })}
                    placeholder="To (e.g. Class 6-A)"
                  />
                  <Input
                    required
                    value={promotionForm.academicYear}
                    onChange={(e) => setPromotionForm({ ...promotionForm, academicYear: e.target.value })}
                  />
                  <Button disabled={busy} type="submit" className="sm:col-span-3">
                    Prepare Promotion Proposal
                  </Button>
                </form>
                <div className="mt-4 space-y-2">
                  {promotionBatches.map((b) => (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
                      <div>
                        <b className="text-sm">
                          {b.fromClass} → {b.toClass}
                        </b>
                        <p className="text-xs text-muted-foreground">
                          {b.academicYear} · {b.studentCount} students · {b.status}
                        </p>
                      </div>
                      {b.status === 'pending_approval' && canApproveResults ? (
                        <Button size="sm" disabled={busy} onClick={() => approvePromotion(b)}>
                          <ArrowUpCircle className="mr-1 h-4 w-4" /> Approve &amp; Promote
                        </Button>
                      ) : (
                        <Badge variant="secondary">{b.status}</Badge>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle className="text-base">Student Academic History</CardTitle>
                <CardDescription>Published results and approved class progression.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <select
                  className="w-full rounded-lg border bg-background p-2 text-sm"
                  value={selectedHistoryStudent}
                  onChange={(e) => setSelectedHistoryStudent(e.target.value)}
                >
                  <option value="">Select student…</option>
                  {students.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name || s.studentName} · {s.admissionNo || s.admissionNumber || ''}
                    </option>
                  ))}
                </select>
                {selectedHistoryStudent && (
                  <div className="space-y-2">
                    {resultSnapshots
                      .filter((s) => s.branchId === branchId && s.rows?.some((r) => r.studentId === selectedHistoryStudent))
                      .map((s) => (
                        <div key={s.id} className="rounded-lg border p-3 text-sm">
                          <b>{s.examName}</b>
                          <p className="text-xs text-muted-foreground">
                            {s.academicYear} · {s.className} · {s.subject}
                          </p>
                          {s.rows
                            .filter((r) => r.studentId === selectedHistoryStudent)
                            .map((r) => (
                              <p key={r.studentId}>
                                {r.marks ?? '—'} marks · {r.gradeStatus}
                              </p>
                            ))}
                        </div>
                      ))}
                    {academicHistory
                      .filter((h) => h.studentId === selectedHistoryStudent)
                      .map((h) => (
                        <p key={h.id} className="rounded-lg border p-2 text-xs">
                          {h.fromClass} → {h.toClass} ({h.academicYear}) · {h.eventType}
                        </p>
                      ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Examination Archive &amp; Audit</CardTitle>
              <CardDescription>Published examination records retained for institutional audit.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {exams
                .filter((e) => e.status === 'published')
                .map((e) => (
                  <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
                    <div>
                      <p className="text-sm font-bold">{e.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {e.academicYear} · {e.className} · {e.subject}
                      </p>
                    </div>
                    <Badge>{e.status}</Badge>
                  </div>
                ))}
              {!exams.some((e) => e.status === 'published') && (
                <p className="text-sm text-muted-foreground">No published examination records yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <p className="text-xs text-muted-foreground">
        Branch scope: {branchId} · Shortcuts: Alt+1–Alt+9 switch workspaces · Offline-capable with encrypted cloud sync.
      </p>
    </div>
  );
}
