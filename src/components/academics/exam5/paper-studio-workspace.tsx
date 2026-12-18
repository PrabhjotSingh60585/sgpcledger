'use client';

import * as React from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Download,
  FileCheck2,
  GripVertical,
  ImagePlus,
  KeyRound,
  Lock,
  Plus,
  RotateCcw,
  Scissors,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  assemblePaperFromBlueprint,
  buildSynchronizedAnswerKey,
  DEFAULT_PAPER_FORMATTING,
  runPaperQualityControl,
  validatePaperAgainstBlueprint,
  type BankQuestion5,
  type ExaminationBlueprint5,
  type PaperFormattingConfig,
  type PaperQuestionSlot,
  type TextbookDocument,
} from '@/lib/academics/examination-engine-5';
import { exportAnswerKeyPdf, exportQuestionPaperPdf } from '@/lib/academics/exam-pdf-engine';
import { PaperA4Preview } from './paper-a4-preview';
import { TextbookLibraryPanel } from './textbook-library-panel';

interface PaperStudioWorkspaceProps {
  exams: any[];
  activeExam: any;
  onSelectExam: (examId: string) => void;
  questions: BankQuestion5[];
  paperDrafts: any[];
  textbooks: TextbookDocument[];
  blueprints: ExaminationBlueprint5[];
  onSaveTextbook: (tb: Omit<TextbookDocument, 'id'>) => Promise<string | null>;
  onSaveQuestion: (q: Omit<BankQuestion5, 'id'>) => Promise<void>;
  onBatchSaveQuestions: (qs: Array<Omit<BankQuestion5, 'id'>>) => Promise<void>;
  onSaveBlueprint: (bp: Omit<ExaminationBlueprint5, 'id'>) => Promise<void>;
  onSavePaperDraft: (paper: Record<string, unknown>) => Promise<void>;
  onPaperWorkflowAction: (
    paper: any,
    action: 'submit' | 'moderate_verify' | 'return_for_correction' | 'approve' | 'lock_version' | 'log_confidential_print',
    note?: string
  ) => Promise<void>;
  getAuthToken: () => Promise<string | null>;
  branchId: string;
  uid: string;
  role: string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

const normalizeClass = (v: unknown) =>
  String(v || '')
    .toLowerCase()
    .replace(/^class\s*/, '')
    .replace(/[\s-]/g, '');

export function PaperStudioWorkspace({
  exams,
  activeExam,
  onSelectExam,
  questions,
  paperDrafts,
  textbooks,
  blueprints,
  onSaveTextbook,
  onSaveQuestion,
  onBatchSaveQuestions,
  onSaveBlueprint,
  onSavePaperDraft,
  onPaperWorkflowAction,
  getAuthToken,
  branchId,
  uid,
  role,
  onNotice,
  onError,
}: PaperStudioWorkspaceProps) {
  const [studioTab, setStudioTab] = React.useState<'studio' | 'textbooks' | 'bank' | 'blueprint' | 'moderation'>('studio');

  // Paper composition state
  const [paperTitle, setPaperTitle] = React.useState('');
  const [slots, setSlots] = React.useState<PaperQuestionSlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = React.useState<string | null>(null);
  const [dragIndex, setDragIndex] = React.useState<number | null>(null);
  const [zoom, setZoom] = React.useState(0.75);
  const [formatting, setFormatting] = React.useState<PaperFormattingConfig>(DEFAULT_PAPER_FORMATTING);
  const [activeBlueprintId, setActiveBlueprintId] = React.useState<string>('');
  const [activePaperId, setActivePaperId] = React.useState<string>('');

  // Question Bank filters & form
  const [bankSearch, setBankSearch] = React.useState('');
  const [bankDifficulty, setBankDifficulty] = React.useState('ALL');
  const [bankType, setBankType] = React.useState('ALL');
  const [qForm, setQForm] = React.useState({
    className: '',
    subject: '',
    chapter: '',
    topic: '',
    type: 'Short answer',
    difficulty: 'Medium',
    marks: '2',
    question: '',
    answer: '',
    equationText: '',
    multilingualText: '',
    sourceTitle: '',
    sourcePage: '',
  });
  const [aiCorrectionBusy, setAiCorrectionBusy] = React.useState(false);
  const [aiCorrectionResult, setAiCorrectionResult] = React.useState<{
    issues: Array<{ kind: string; detail: string }>;
    suggestedQuestion: string;
    suggestedAnswer: string;
    matchedPageNumber: number | null;
    matchedExcerpt: string;
    provider?: string;
  } | null>(null);

  // Blueprint form
  const [bpForm, setBpForm] = React.useState({
    name: '',
    className: '',
    subject: '',
    maxMarks: '80',
    durationMinutes: '180',
    easyPct: '30',
    mediumPct: '50',
    hardPct: '20',
    chapterRows: 'Chapter 1:20\nChapter 2:30\nChapter 3:30',
    patternRows: 'MCQ:10:1\nShort answer:10:2\nLong answer:10:5',
  });

  // Moderation & Answer Key state
  const [moderationNote, setModerationNote] = React.useState('');
  const [aiKeyBusy, setAiKeyBusy] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  // Sync formatting metadata with selected activeExam
  React.useEffect(() => {
    if (!activeExam) return;
    setFormatting((prev) => ({
      ...prev,
      examTitle: activeExam.name || prev.examTitle,
      className: activeExam.className || prev.className,
      subject: activeExam.subject || prev.subject,
      academicYear: activeExam.academicYear || prev.academicYear,
      maxMarks: Number(activeExam.maxMarks || prev.maxMarks),
      branchLabel: branchId,
    }));
    if (!paperTitle) {
      setPaperTitle(`${activeExam.name} — ${activeExam.subject} (${activeExam.className})`);
    }
    setQForm((f) => ({
      ...f,
      className: f.className || activeExam.className || '',
      subject: f.subject || activeExam.subject || '',
    }));
  }, [activeExam, branchId, paperTitle]);

  const filteredQuestions = React.useMemo(() => {
    return questions.filter((q) => {
      if (activeExam) {
        const sameCls = normalizeClass(q.className) === normalizeClass(activeExam.className);
        const sameSub = String(q.subject || '').trim().toLowerCase() === String(activeExam.subject || '').trim().toLowerCase();
        if (!sameCls || !sameSub) return false;
      }
      if (bankDifficulty !== 'ALL' && String(q.difficulty).toLowerCase() !== bankDifficulty.toLowerCase()) return false;
      if (bankType !== 'ALL' && String(q.type).toLowerCase() !== bankType.toLowerCase()) return false;
      if (bankSearch.trim()) {
        const hay = `${q.question} ${q.chapter || ''} ${q.topic || ''} ${q.type}`.toLowerCase();
        if (!hay.includes(bankSearch.toLowerCase())) return false;
      }
      return true;
    });
  }, [questions, activeExam, bankDifficulty, bankType, bankSearch]);

  const totalPaperMarks = React.useMemo(
    () => slots.reduce((sum, s) => sum + Number(s.marks || 0), 0),
    [slots]
  );

  const activeBlueprint = blueprints.find((b) => b.id === activeBlueprintId) || null;
  const blueprintReport = React.useMemo(
    () => (activeBlueprint ? validatePaperAgainstBlueprint(slots, activeBlueprint) : null),
    [slots, activeBlueprint]
  );

  const qcReport = React.useMemo(
    () =>
      runPaperQualityControl({
        questions: slots.map((s) => ({
          id: s.questionId,
          className: formatting.className,
          subject: formatting.subject,
          chapter: s.chapter,
          difficulty: s.difficulty,
          marks: s.marks,
          question: s.question,
          answer: s.answer,
        })),
        expectedMaxMarks: Number(activeExam?.maxMarks || formatting.maxMarks),
        durationMinutes: formatting.durationMinutes,
      }),
    [slots, activeExam, formatting.className, formatting.subject, formatting.maxMarks, formatting.durationMinutes]
  );

  const answerKeyEntries = React.useMemo(() => buildSynchronizedAnswerKey(slots), [slots]);

  const addQuestionToPaper = (q: BankQuestion5) => {
    if (slots.some((s) => s.questionId === q.id)) {
      onError('This question is already in the paper.');
      return;
    }
    const sectionGuess =
      Number(q.marks) <= 1 ? 'Section A (Objective / 1 Mark)' : Number(q.marks) <= 3 ? 'Section B (Short Answer)' : 'Section C (Long Answer)';
    const newSlot: PaperQuestionSlot = {
      slotId: `slot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      questionId: q.id,
      section: sectionGuess,
      order: slots.length + 1,
      question: q.question,
      type: q.type || 'Short answer',
      difficulty: q.difficulty || 'Medium',
      chapter: q.chapter,
      marks: Number(q.marks || 1),
      answer: q.answer,
      stepwiseScheme: q.stepwiseScheme,
      options: q.options,
      equationText: q.equationText,
      diagramDataUrl: q.diagramDataUrl,
      multilingualText: q.multilingualText,
      sourceTitle: q.sourceTitle,
      sourcePage: q.sourcePage,
    };
    setSlots((prev) => [...prev, newSlot]);
    setSelectedSlotId(newSlot.slotId);
  };

  const removeSlot = (slotId: string) => {
    setSlots((prev) => prev.filter((s) => s.slotId !== slotId).map((s, i) => ({ ...s, order: i + 1 })));
    if (selectedSlotId === slotId) setSelectedSlotId(null);
  };

  const moveSlot = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= slots.length) return;
    setSlots((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy.map((s, i) => ({ ...s, order: i + 1 }));
    });
  };

  const handleDropReorder = (dropIndex: number) => {
    if (dragIndex === null || dragIndex === dropIndex) return;
    setSlots((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(dragIndex, 1);
      copy.splice(dropIndex, 0, moved);
      return copy.map((s, i) => ({ ...s, order: i + 1 }));
    });
    setDragIndex(null);
  };

  const selectedSlot = slots.find((s) => s.slotId === selectedSlotId) || null;
  const updateSelectedSlot = (patch: Partial<PaperQuestionSlot>) => {
    if (!selectedSlot) return;
    setSlots((prev) => prev.map((s) => (s.slotId === selectedSlot.slotId ? { ...s, ...patch } : s)));
  };

  const handleSlotDiagramUpload = (file: File | undefined) => {
    if (!file || !selectedSlot) return;
    if (file.size > 1.5 * 1024 * 1024) {
      onError('Diagram image must be under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateSelectedSlot({ diagramDataUrl: String(reader.result || '') });
    };
    reader.readAsDataURL(file);
  };

  const runAiQuestionCorrection = async () => {
    if (!qForm.question.trim()) {
      onError('Enter a question first to run AI Textbook Correction.');
      return;
    }
    setAiCorrectionBusy(true);
    setAiCorrectionResult(null);
    onError('');
    try {
      const matchingBooks = textbooks.filter(
        (t) =>
          (!qForm.subject || t.subject.toLowerCase() === qForm.subject.trim().toLowerCase()) &&
          (!qForm.className || normalizeClass(t.className) === normalizeClass(qForm.className))
      );
      const pages = (matchingBooks.length ? matchingBooks : textbooks).flatMap((t) => t.pages || []).slice(0, 30);

      const token = await getAuthToken();
      const res = await fetch('/api/academics/exam-ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'correct_question',
          question: qForm.question,
          answer: qForm.answer,
          subject: qForm.subject,
          pages,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'AI verification failed.');
      setAiCorrectionResult(json);
    } catch (err: unknown) {
      onError((err instanceof Error ? err.message : String(err)) || 'Unable to verify question.');
    } finally {
      setAiCorrectionBusy(false);
    }
  };

  const handleSaveQuestionForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qForm.className.trim() || !qForm.subject.trim() || !qForm.question.trim()) {
      onError('Class, subject and question text are required.');
      return;
    }
    const marks = Number(qForm.marks);
    if (!Number.isFinite(marks) || marks <= 0) {
      onError('Marks must be greater than 0.');
      return;
    }
    setBusy(true);
    try {
      await onSaveQuestion({
        className: qForm.className.trim(),
        subject: qForm.subject.trim(),
        chapter: qForm.chapter.trim() || 'General',
        topic: qForm.topic.trim(),
        type: qForm.type,
        difficulty: qForm.difficulty,
        marks,
        question: qForm.question.trim(),
        answer: qForm.answer.trim(),
        equationText: qForm.equationText.trim() || undefined,
        multilingualText: qForm.multilingualText.trim() || undefined,
        sourceTitle: qForm.sourceTitle.trim() || undefined,
        sourcePage: qForm.sourcePage ? Number(qForm.sourcePage) : undefined,
        verified: Boolean(aiCorrectionResult),
        branchId,
        status: 'approved_for_internal_use',
      });
      setQForm((f) => ({ ...f, question: '', answer: '', equationText: '', multilingualText: '' }));
      setAiCorrectionResult(null);
      onNotice('Question saved to Question Bank.');
    } catch (err: unknown) {
      onError((err instanceof Error ? err.message : String(err)) || 'Failed to save question.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBlueprint = async (e: React.FormEvent) => {
    e.preventDefault();
    const maxMarks = Number(bpForm.maxMarks);
    const easyPct = Number(bpForm.easyPct);
    const mediumPct = Number(bpForm.mediumPct);
    const hardPct = Number(bpForm.hardPct);
    if (Math.abs(easyPct + mediumPct + hardPct - 100) > 0.01) {
      onError('Difficulty percentages (Easy + Medium + Hard) must sum to 100%.');
      return;
    }
    const chapterWeightages = bpForm.chapterRows
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [ch, m] = l.split(':');
        return { chapter: (ch || 'General').trim(), targetMarks: Number(m || 0) };
      });
    const patternRules = bpForm.patternRows
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [t, c, m] = l.split(':');
        return { type: (t || 'Short answer').trim(), count: Number(c || 1), marksEach: Number(m || 2) };
      });

    await onSaveBlueprint({
      name: bpForm.name.trim() || `${bpForm.subject} Blueprint (${maxMarks}m)`,
      className: bpForm.className.trim() || activeExam?.className || 'Class VIII',
      subject: bpForm.subject.trim() || activeExam?.subject || 'Mathematics',
      maxMarks,
      durationMinutes: Number(bpForm.durationMinutes || 180),
      easyPct,
      mediumPct,
      hardPct,
      chapterWeightages,
      patternRules,
      branchId,
    });
    onNotice('Examination Blueprint saved.');
  };

  const autoAssembleFromBlueprint = (bp: ExaminationBlueprint5) => {
    const bankItems = filteredQuestions.map((q) => ({
      id: q.id,
      className: q.className,
      subject: q.subject,
      chapter: q.chapter,
      difficulty: q.difficulty,
      marks: Number(q.marks),
      question: q.question,
      answer: q.answer,
    }));
    const res = assemblePaperFromBlueprint({ blueprint: bp, bank: bankItems });
    if (!res.selected.length) {
      onError(`Blueprint auto-assembly could not match enough questions: ${res.unmetConstraints.join('; ')}`);
      return;
    }
    const nextSlots: PaperQuestionSlot[] = res.selected.map((item, idx) => {
      const full = questions.find((q) => q.id === item.id);
      return {
        slotId: `bp_${Date.now()}_${idx}`,
        questionId: item.id,
        section: item.marks <= 1 ? 'Section A' : item.marks <= 3 ? 'Section B' : 'Section C',
        order: idx + 1,
        question: item.question,
        type: full?.type || 'Short answer',
        difficulty: item.difficulty,
        chapter: item.chapter,
        marks: item.marks,
        answer: item.answer,
        equationText: full?.equationText,
        diagramDataUrl: full?.diagramDataUrl,
        multilingualText: full?.multilingualText,
      };
    });
    setSlots(nextSlots);
    setActiveBlueprintId(bp.id);
    setStudioTab('studio');
    if (!res.success) {
      onNotice(`Partial assembly (${res.totalMarks}/${bp.maxMarks} marks): ${res.unmetConstraints.join('; ')}`);
    } else {
      onNotice(`Assembled ${nextSlots.length} questions matching ${bp.name} (${res.totalMarks} marks).`);
    }
  };

  const handleSavePaperDraft = async () => {
    if (!activeExam) {
      onError('Select an examination before saving the question paper.');
      return;
    }
    if (!slots.length) {
      onError('Add at least one question to the paper.');
      return;
    }
    if (Math.abs(totalPaperMarks - Number(activeExam.maxMarks)) > 0.01) {
      onError(`Paper total (${totalPaperMarks} marks) must equal examination maximum (${activeExam.maxMarks} marks).`);
      return;
    }

    setBusy(true);
    try {
      await onSavePaperDraft({
        examId: activeExam.id,
        examName: activeExam.name,
        className: activeExam.className,
        subject: activeExam.subject,
        academicYear: activeExam.academicYear,
        title: paperTitle.trim() || `${activeExam.name} — ${activeExam.subject}`,
        instructions: formatting.instructions,
        durationMinutes: formatting.durationMinutes,
        formatting,
        blueprintId: activeBlueprintId || null,
        questionIds: slots.map((s) => s.questionId),
        questions: slots.map((s, idx) => ({
          number: idx + 1,
          section: s.section,
          questionId: s.questionId,
          question: s.question,
          marks: s.marks,
          type: s.type,
          chapter: s.chapter || 'General',
          difficulty: s.difficulty,
          answer: s.answer || '',
          equationText: s.equationText || '',
          diagramDataUrl: s.diagramDataUrl || '',
          multilingualText: s.multilingualText || '',
          pageBreakBefore: Boolean(s.pageBreakBefore),
          orAlternative: s.orAlternative || null,
        })),
        answerKey: answerKeyEntries,
        totalMarks: totalPaperMarks,
        status: 'draft',
        version: 1,
        branchId,
        createdBy: uid,
      });
      onNotice('Question paper & synchronized answer key saved as draft.');
    } catch (err: unknown) {
      onError((err instanceof Error ? err.message : String(err)) || 'Unable to save question paper.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnhanceAnswerKeyWithAi = async () => {
    if (!slots.length) {
      onError('Add questions to the paper first.');
      return;
    }
    setAiKeyBusy(true);
    try {
      const token = await getAuthToken();
      const res = await fetch('/api/academics/exam-ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'generate_answer_key',
          subject: formatting.subject,
          questions: slots.map((s) => ({ question: s.question, marks: s.marks, answer: s.answer })),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Answer key generation failed.');
      const entryMap = new Map<number, any>((json.entries || []).map((e: any) => [Number(e.index), e]));
      setSlots((prev) =>
        prev.map((s, idx) => {
          const hit = entryMap.get(idx);
          if (!hit) return s;
          return {
            ...s,
            answer: hit.modelAnswer || s.answer,
            stepwiseScheme: Array.isArray(hit.stepwiseScheme) ? hit.stepwiseScheme : s.stepwiseScheme,
          };
        })
      );
      onNotice(`Synchronized Answer Key updated (${json.provider}).`);
    } catch (err: unknown) {
      onError((err instanceof Error ? err.message : String(err)) || 'Unable to generate AI answer key.');
    } finally {
      setAiKeyBusy(false);
    }
  };

  const loadDraftIntoEditor = (paper: any) => {
    setActivePaperId(paper.id);
    setPaperTitle(paper.title || '');
    if (paper.formatting) setFormatting((f) => ({ ...f, ...paper.formatting }));
    const loadedSlots: PaperQuestionSlot[] = (paper.questions || []).map((q: any, idx: number) => ({
      slotId: `loaded_${paper.id}_${idx}`,
      questionId: q.questionId || paper.questionIds?.[idx] || `q_${idx}`,
      section: q.section || 'Section A',
      order: idx + 1,
      question: q.question || '',
      type: q.type || 'Short answer',
      difficulty: q.difficulty || 'Medium',
      chapter: q.chapter || 'General',
      marks: Number(q.marks || 1),
      answer: q.answer || '',
      equationText: q.equationText || '',
      diagramDataUrl: q.diagramDataUrl || '',
      multilingualText: q.multilingualText || '',
      pageBreakBefore: Boolean(q.pageBreakBefore),
      orAlternative: q.orAlternative || null,
    }));
    setSlots(loadedSlots);
    setStudioTab('studio');
    onNotice(`Loaded "${paper.title}" (${paper.status}) into Paper Studio.`);
  };

  const activePaperRecord = paperDrafts.find((p) => p.id === activePaperId);
  const canModerate = ['principal', 'admin', 'executive', 'assistant_director', 'secretary_education', 'exam_incharge', 'examination_incharge', 'branch', 'branch_manager', 'hod'].includes(role);
  const canApprove = ['principal', 'admin', 'executive', 'assistant_director', 'secretary_education'].includes(role);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Paper Studio Examination"
            className="rounded-lg border bg-background p-2 text-sm font-medium"
            value={activeExam?.id || ''}
            onChange={(e) => onSelectExam(e.target.value)}
          >
            <option value="">Select examination…</option>
            {exams.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.name} · {ex.className} · {ex.subject} ({ex.maxMarks}m)
              </option>
            ))}
          </select>
          <Badge variant={totalPaperMarks === Number(activeExam?.maxMarks || formatting.maxMarks) ? 'default' : 'destructive'}>
            Paper Marks: {totalPaperMarks} / {activeExam?.maxMarks || formatting.maxMarks}
          </Badge>
          {blueprintReport && (
            <Badge variant={blueprintReport.valid ? 'default' : 'destructive'}>
              Blueprint: {blueprintReport.valid ? 'Compliant' : `${blueprintReport.errors.length} Mismatch`}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!slots.length}
            onClick={() =>
              void exportQuestionPaperPdf({
                slots,
                formatting,
                paperStatus: activePaperRecord?.status || 'draft',
                fileName: paperTitle || `${formatting.subject}_${formatting.className}`,
              })
            }
          >
            <Download className="mr-1.5 h-3.5 w-3.5" /> Export Identical A4 PDF
          </Button>
          <Button size="sm" disabled={busy || !activeExam || !slots.length} onClick={() => void handleSavePaperDraft()}>
            <FileCheck2 className="mr-1.5 h-3.5 w-3.5" /> Save Paper Draft
          </Button>
        </div>
      </div>

      <Tabs value={studioTab} onValueChange={(v) => setStudioTab(v as any)} className="space-y-4">
        <TabsList className="h-auto w-full justify-start gap-1.5 overflow-x-auto rounded-xl border bg-muted/50 p-1">
          <TabsTrigger value="studio" className="text-xs font-semibold">
            3-Panel Paper Studio (Live A4)
          </TabsTrigger>
          <TabsTrigger value="textbooks" className="text-xs font-semibold">
            Textbook & Syllabus Library ({textbooks.length})
          </TabsTrigger>
          <TabsTrigger value="bank" className="text-xs font-semibold">
            Question Bank & AI Correction ({questions.length})
          </TabsTrigger>
          <TabsTrigger value="blueprint" className="text-xs font-semibold">
            Blueprint Designer ({blueprints.length})
          </TabsTrigger>
          <TabsTrigger value="moderation" className="text-xs font-semibold">
            Answer Key & Moderation ({paperDrafts.length})
          </TabsTrigger>
        </TabsList>

        {/* 1. THREE-PANEL WORKSPACE */}
        <TabsContent value="studio" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[340px_minmax(0,1fr)_320px]">
            {/* LEFT PANEL: Question Bank */}
            <Card className="rounded-2xl flex flex-col max-h-[820px]">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">1. Question Bank</CardTitle>
                <CardDescription className="text-xs">
                  Click + to add directly into the live A4 preview.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1 space-y-2.5 overflow-hidden flex flex-col">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    className="h-8 pl-8 text-xs"
                    placeholder="Search chapter, topic, question…"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    className="rounded border bg-background p-1.5 text-xs"
                    value={bankDifficulty}
                    onChange={(e) => setBankDifficulty(e.target.value)}
                  >
                    <option value="ALL">All Difficulty</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                  <select
                    className="rounded border bg-background p-1.5 text-xs"
                    value={bankType}
                    onChange={(e) => setBankType(e.target.value)}
                  >
                    <option value="ALL">All Types</option>
                    {['MCQ', 'Short answer', 'Long answer', 'Numerical', 'Diagram based'].map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                {blueprints.length > 0 && (
                  <select
                    className="rounded border bg-background p-1.5 text-xs"
                    value={activeBlueprintId}
                    onChange={(e) => setActiveBlueprintId(e.target.value)}
                  >
                    <option value="">Validate against blueprint (optional)</option>
                    {blueprints.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.maxMarks}m)
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                  {filteredQuestions.map((q) => {
                    const added = slots.some((s) => s.questionId === q.id);
                    return (
                      <div key={q.id} className="rounded-xl border p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-[11px] text-primary">
                            {q.chapter || 'General'} · {q.marks}m
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {q.difficulty}
                          </Badge>
                        </div>
                        <p className="line-clamp-3 text-foreground">{q.question}</p>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[10px] text-muted-foreground">{q.type}</span>
                          <Button
                            size="sm"
                            variant={added ? 'secondary' : 'default'}
                            className="h-6 px-2 text-[11px]"
                            disabled={added}
                            onClick={() => addQuestionToPaper(q)}
                          >
                            {added ? 'Added' : '+ Add'}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                  {!filteredQuestions.length && (
                    <p className="py-6 text-center text-xs text-muted-foreground">
                      No matching questions. Add questions in the Question Bank or Textbook tab.
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* CENTRE PANEL: Live A4 Preview + Drag-and-Drop Sequence */}
            <Card className="rounded-2xl flex flex-col max-h-[820px]">
              <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
                <div>
                  <CardTitle className="text-sm">2. Live A4 Paper Preview</CardTitle>
                  <CardDescription className="text-xs">
                    Identical pagination, margins &amp; layout to exported PDF.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1.5">
                  {[0.65, 0.75, 0.9].map((z) => (
                    <Button
                      key={z}
                      size="sm"
                      variant={zoom === z ? 'default' : 'outline'}
                      className="h-7 px-2 text-[11px]"
                      onClick={() => setZoom(z)}
                    >
                      {Math.round(z * 100)}%
                    </Button>
                  ))}
                </div>
              </CardHeader>
              <CardContent className="flex-1 overflow-y-auto bg-slate-200/70 dark:bg-slate-900/60 p-3 rounded-b-2xl">
                <PaperA4Preview
                  slots={slots}
                  formatting={formatting}
                  paperStatus={activePaperRecord?.status || 'draft'}
                  zoom={zoom}
                  selectedSlotId={selectedSlotId}
                  onSelectSlot={setSelectedSlotId}
                />
              </CardContent>
            </Card>

            {/* RIGHT PANEL: Formatting & Slot Editor */}
            <Card className="rounded-2xl flex flex-col max-h-[820px]">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">3. Formatting &amp; Paper Editor</CardTitle>
                <CardDescription className="text-xs">
                  Reorder questions, add OR choices, equations, diagrams &amp; page layout.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1 space-y-3 overflow-y-auto pr-2 text-xs">
                <div className="space-y-2 rounded-xl border p-2.5">
                  <p className="font-bold uppercase tracking-wider text-[10px] text-muted-foreground">
                    Paper Metadata &amp; Layout
                  </p>
                  <Input
                    className="h-8 text-xs"
                    placeholder="Paper Title"
                    value={paperTitle}
                    onChange={(e) => setPaperTitle(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      className="rounded border bg-background p-1.5 text-xs"
                      value={formatting.paperSetCode}
                      onChange={(e) =>
                        setFormatting((f) => ({ ...f, paperSetCode: e.target.value as 'A' | 'B' | 'C' | 'D' }))
                      }
                    >
                      <option value="A">Set A</option>
                      <option value="B">Set B</option>
                      <option value="C">Set C</option>
                      <option value="D">Set D</option>
                    </select>
                    <select
                      className="rounded border bg-background p-1.5 text-xs"
                      value={formatting.fontFamily}
                      onChange={(e) => setFormatting((f) => ({ ...f, fontFamily: e.target.value as any }))}
                    >
                      <option value="serif">Serif (Classic Exam)</option>
                      <option value="sans">Sans-Serif (Modern)</option>
                      <option value="mono">Monospace</option>
                    </select>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-muted-foreground">Font (pt)</span>
                      <Input
                        type="number"
                        min="8"
                        max="14"
                        step="0.5"
                        className="h-7 text-xs"
                        value={formatting.fontSizePt}
                        onChange={(e) => setFormatting((f) => ({ ...f, fontSizePt: Number(e.target.value || 10.5) }))}
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-muted-foreground">Duration (min)</span>
                      <Input
                        type="number"
                        min="15"
                        max="300"
                        className="h-7 text-xs"
                        value={formatting.durationMinutes}
                        onChange={(e) =>
                          setFormatting((f) => ({ ...f, durationMinutes: Number(e.target.value || 180) }))
                        }
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-muted-foreground">Margin L/R (mm)</span>
                      <Input
                        type="number"
                        min="8"
                        max="30"
                        className="h-7 text-xs"
                        value={formatting.marginLeftMm}
                        onChange={(e) => {
                          const v = Number(e.target.value || 14);
                          setFormatting((f) => ({ ...f, marginLeftMm: v, marginRightMm: v }));
                        }}
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-muted-foreground">Margin T/B (mm)</span>
                      <Input
                        type="number"
                        min="8"
                        max="30"
                        className="h-7 text-xs"
                        value={formatting.marginTopMm}
                        onChange={(e) => {
                          const v = Number(e.target.value || 14);
                          setFormatting((f) => ({ ...f, marginTopMm: v, marginBottomMm: v }));
                        }}
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-1">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={formatting.bilingualMode}
                        onChange={(e) => setFormatting((f) => ({ ...f, bilingualMode: e.target.checked }))}
                      />
                      Bilingual
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={formatting.showAnswerLines}
                        onChange={(e) => setFormatting((f) => ({ ...f, showAnswerLines: e.target.checked }))}
                      />
                      Answer lines
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={formatting.showWatermark}
                        onChange={(e) => setFormatting((f) => ({ ...f, showWatermark: e.target.checked }))}
                      />
                      Watermark
                    </label>
                  </div>
                  <textarea
                    className="min-h-14 w-full rounded border bg-background p-1.5 text-[11px]"
                    value={formatting.instructions}
                    onChange={(e) => setFormatting((f) => ({ ...f, instructions: e.target.value }))}
                  />
                </div>

                {/* Selected Slot Editor */}
                {selectedSlot && (
                  <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50/40 dark:bg-amber-950/20 p-2.5">
                    <p className="font-bold text-[11px]">Editing Selected Question</p>
                    <Input
                      className="h-7 text-xs"
                      placeholder="Section Name (e.g. Section A)"
                      value={selectedSlot.section}
                      onChange={(e) => updateSelectedSlot({ section: e.target.value })}
                    />
                    <Input
                      className="h-7 font-mono text-xs"
                      placeholder="Equation / Formula (e.g. E = mc² or ∫ x dx)"
                      value={selectedSlot.equationText || ''}
                      onChange={(e) => updateSelectedSlot({ equationText: e.target.value })}
                    />
                    {formatting.bilingualMode && (
                      <Input
                        className="h-7 text-xs"
                        placeholder="Bilingual / Punjabi / Hindi translation"
                        value={selectedSlot.multilingualText || ''}
                        onChange={(e) => updateSelectedSlot({ multilingualText: e.target.value })}
                      />
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded border bg-background px-2 py-1 text-[11px] hover:bg-muted">
                        <ImagePlus className="h-3 w-3" /> Diagram
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleSlotDiagramUpload(e.target.files?.[0])}
                        />
                      </label>
                      <Button
                        size="sm"
                        variant={selectedSlot.pageBreakBefore ? 'default' : 'outline'}
                        className="h-7 px-2 text-[11px]"
                        onClick={() => updateSelectedSlot({ pageBreakBefore: !selectedSlot.pageBreakBefore })}
                      >
                        <Scissors className="mr-1 h-3 w-3" /> Page Break
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => {
                          const alt = filteredQuestions.find(
                            (q) => q.id !== selectedSlot.questionId && Number(q.marks) === Number(selectedSlot.marks)
                          );
                          if (!alt) {
                            onError('No equal-marks question available in bank for internal OR choice.');
                            return;
                          }
                          updateSelectedSlot({
                            orAlternative: {
                              questionId: alt.id,
                              question: alt.question,
                              marks: Number(alt.marks),
                              answer: alt.answer,
                              equationText: alt.equationText,
                            },
                          });
                        }}
                      >
                        + Add OR Choice
                      </Button>
                    </div>
                  </div>
                )}

                {/* Drag & Drop Question Sequence */}
                <div className="space-y-1.5">
                  <p className="font-bold uppercase tracking-wider text-[10px] text-muted-foreground">
                    Question Sequence (Drag to Reorder)
                  </p>
                  {slots.map((s, idx) => (
                    <div
                      key={s.slotId}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropReorder(idx)}
                      onClick={() => setSelectedSlotId(s.slotId)}
                      className={`flex items-center gap-1.5 rounded-lg border p-1.5 cursor-pointer ${
                        selectedSlotId === s.slotId ? 'border-primary bg-primary/5' : ''
                      }`}
                    >
                      <GripVertical className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="flex-1 truncate text-[11px]">
                        <b>Q{idx + 1}.</b> {s.question}
                      </span>
                      <Badge variant="outline" className="text-[10px]">
                        {s.marks}m
                      </Badge>
                      <button type="button" onClick={() => moveSlot(idx, -1)} className="p-0.5 hover:text-primary">
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button type="button" onClick={() => moveSlot(idx, 1)} className="p-0.5 hover:text-primary">
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button type="button" onClick={() => removeSlot(s.slotId)} className="p-0.5 text-red-500">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Quality & Blueprint Alerts */}
                {(!qcReport.passed || qcReport.warnings.length > 0 || (blueprintReport && !blueprintReport.valid)) && (
                  <div className="space-y-1 rounded-xl border border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 text-[11px]">
                    <p className="font-bold flex items-center gap-1">
                      <ShieldAlert className="h-3.5 w-3.5 text-amber-600" /> Quality &amp; Blueprint Checks
                    </p>
                    {qcReport.blockers.map((b, i) => (
                      <p key={i} className="text-red-700 dark:text-red-300">
                        • {b}
                      </p>
                    ))}
                    {blueprintReport?.errors.map((e, i) => (
                      <p key={`bp-${i}`} className="text-red-700 dark:text-red-300">
                        • {e}
                      </p>
                    ))}
                    {qcReport.warnings.slice(0, 3).map((w, i) => (
                      <p key={`w-${i}`} className="text-amber-800 dark:text-amber-200">
                        • {w}
                      </p>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 2. TEXTBOOK & SYLLABUS LIBRARY */}
        <TabsContent value="textbooks">
          <TextbookLibraryPanel
            textbooks={textbooks}
            onSaveTextbook={onSaveTextbook}
            onBatchSaveQuestions={onBatchSaveQuestions}
            getAuthToken={getAuthToken}
            branchId={branchId}
            uid={uid}
            defaultClassName={activeExam?.className || ''}
            defaultSubject={activeExam?.subject || ''}
            defaultAcademicYear={activeExam?.academicYear || '2026-27'}
            onNotice={onNotice}
            onError={onError}
          />
        </TabsContent>

        {/* 3. QUESTION BANK & AI CORRECTION */}
        <TabsContent value="bank" className="grid gap-4 xl:grid-cols-2">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Add &amp; AI-Verify Question Against Textbook</CardTitle>
              <CardDescription>
                Check grammar, spelling, and factual accuracy against prescribed textbooks with page citations.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveQuestionForm} className="grid gap-2.5 sm:grid-cols-2">
                <Input
                  required
                  placeholder="Class (e.g. Class VIII)"
                  value={qForm.className}
                  onChange={(e) => setQForm({ ...qForm, className: e.target.value })}
                />
                <Input
                  required
                  placeholder="Subject"
                  value={qForm.subject}
                  onChange={(e) => setQForm({ ...qForm, subject: e.target.value })}
                />
                <Input
                  placeholder="Chapter"
                  value={qForm.chapter}
                  onChange={(e) => setQForm({ ...qForm, chapter: e.target.value })}
                />
                <Input
                  placeholder="Topic"
                  value={qForm.topic}
                  onChange={(e) => setQForm({ ...qForm, topic: e.target.value })}
                />
                <select
                  className="rounded-lg border bg-background p-2 text-sm"
                  value={qForm.type}
                  onChange={(e) => setQForm({ ...qForm, type: e.target.value })}
                >
                  {[
                    'MCQ',
                    'Multiple select',
                    'True / False',
                    'Fill in the blanks',
                    'Match the following',
                    'Very short answer',
                    'Short answer',
                    'Long answer',
                    'Numerical',
                    'Diagram based',
                    'Comprehension',
                    'Practical',
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    className="rounded-lg border bg-background p-2 text-sm"
                    value={qForm.difficulty}
                    onChange={(e) => setQForm({ ...qForm, difficulty: e.target.value })}
                  >
                    <option>Easy</option>
                    <option>Medium</option>
                    <option>Hard</option>
                  </select>
                  <Input
                    required
                    type="number"
                    min="1"
                    placeholder="Marks"
                    value={qForm.marks}
                    onChange={(e) => setQForm({ ...qForm, marks: e.target.value })}
                  />
                </div>
                <textarea
                  required
                  className="min-h-20 rounded-lg border bg-background p-2 text-sm sm:col-span-2"
                  placeholder="Question text…"
                  value={qForm.question}
                  onChange={(e) => setQForm({ ...qForm, question: e.target.value })}
                />
                <Input
                  className="font-mono text-xs sm:col-span-2"
                  placeholder="Mathematical equation / formula (optional)"
                  value={qForm.equationText}
                  onChange={(e) => setQForm({ ...qForm, equationText: e.target.value })}
                />
                <Input
                  className="text-xs sm:col-span-2"
                  placeholder="Bilingual / Punjabi / Hindi text (optional)"
                  value={qForm.multilingualText}
                  onChange={(e) => setQForm({ ...qForm, multilingualText: e.target.value })}
                />
                <textarea
                  className="min-h-16 rounded-lg border bg-background p-2 text-sm sm:col-span-2"
                  placeholder="Model Answer / Key (staff-only)"
                  value={qForm.answer}
                  onChange={(e) => setQForm({ ...qForm, answer: e.target.value })}
                />
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={aiCorrectionBusy}
                    onClick={() => void runAiQuestionCorrection()}
                  >
                    <Wand2 className="mr-1.5 h-4 w-4" />
                    {aiCorrectionBusy ? 'Checking Textbook…' : 'AI Textbook Correction'}
                  </Button>
                  <Button type="submit" disabled={busy}>
                    <Plus className="mr-1.5 h-4 w-4" /> Save to Question Bank
                  </Button>
                </div>
              </form>

              {aiCorrectionResult && (
                <div className="mt-4 space-y-2 rounded-xl border border-blue-300 bg-blue-50/60 dark:bg-blue-950/30 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">AI Textbook Verification ({aiCorrectionResult.provider})</span>
                    {aiCorrectionResult.matchedPageNumber && (
                      <Badge>Textbook Page {aiCorrectionResult.matchedPageNumber}</Badge>
                    )}
                  </div>
                  {aiCorrectionResult.issues.length ? (
                    <ul className="list-disc pl-4 space-y-1">
                      {aiCorrectionResult.issues.map((iss, i) => (
                        <li key={i}>
                          <b>{iss.kind}:</b> {iss.detail}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-emerald-700 font-medium">No grammatical, spelling, or factual issues detected.</p>
                  )}
                  <p className="rounded border bg-background p-2">
                    <b>Suggested Question:</b> {aiCorrectionResult.suggestedQuestion}
                  </p>
                  {aiCorrectionResult.matchedExcerpt && (
                    <p className="text-muted-foreground italic">
                      <b>Textbook Excerpt (p.{aiCorrectionResult.matchedPageNumber}):</b> “
                      {aiCorrectionResult.matchedExcerpt}”
                    </p>
                  )}
                  <Button
                    size="sm"
                    onClick={() => {
                      setQForm((f) => ({
                        ...f,
                        question: aiCorrectionResult.suggestedQuestion || f.question,
                        answer: aiCorrectionResult.suggestedAnswer || f.answer,
                        sourcePage: aiCorrectionResult.matchedPageNumber
                          ? String(aiCorrectionResult.matchedPageNumber)
                          : f.sourcePage,
                      }));
                      onNotice('Applied suggested correction and textbook page reference.');
                    }}
                  >
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Apply Suggested Correction
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Branch Question Bank ({filteredQuestions.length})</CardTitle>
              <CardDescription>Categorized by class, subject, chapter, difficulty &amp; textbook reference.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 max-h-[600px] overflow-y-auto">
              {filteredQuestions.map((q) => (
                <div key={q.id} className="rounded-xl border p-3 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">
                      {q.className} · {q.subject} · {q.chapter || 'General'}
                    </span>
                    <div className="flex gap-1">
                      <Badge variant="outline">{q.type}</Badge>
                      <Badge variant="secondary">{q.difficulty}</Badge>
                      <Badge>{q.marks}m</Badge>
                    </div>
                  </div>
                  <p className="text-sm">{q.question}</p>
                  {q.sourceTitle && (
                    <p className="text-[11px] text-muted-foreground">
                      <BookOpen className="mr-1 inline h-3 w-3" />
                      {q.sourceTitle} {q.sourcePage ? `(p. ${q.sourcePage})` : ''}
                    </p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. BLUEPRINT DESIGNER */}
        <TabsContent value="blueprint" className="grid gap-4 xl:grid-cols-2">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Create Examination Blueprint</CardTitle>
              <CardDescription>
                Define chapter-wise weightage, difficulty distribution, and question pattern counts.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveBlueprint} className="grid gap-2.5 sm:grid-cols-2">
                <Input
                  className="sm:col-span-2"
                  placeholder="Blueprint Name (e.g. Class VIII Math Term-1)"
                  value={bpForm.name}
                  onChange={(e) => setBpForm({ ...bpForm, name: e.target.value })}
                />
                <Input
                  placeholder="Class"
                  value={bpForm.className}
                  onChange={(e) => setBpForm({ ...bpForm, className: e.target.value })}
                />
                <Input
                  placeholder="Subject"
                  value={bpForm.subject}
                  onChange={(e) => setBpForm({ ...bpForm, subject: e.target.value })}
                />
                <Input
                  type="number"
                  placeholder="Max Marks"
                  value={bpForm.maxMarks}
                  onChange={(e) => setBpForm({ ...bpForm, maxMarks: e.target.value })}
                />
                <Input
                  type="number"
                  placeholder="Duration (min)"
                  value={bpForm.durationMinutes}
                  onChange={(e) => setBpForm({ ...bpForm, durationMinutes: e.target.value })}
                />
                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  <label className="text-xs">
                    Easy %
                    <Input
                      type="number"
                      value={bpForm.easyPct}
                      onChange={(e) => setBpForm({ ...bpForm, easyPct: e.target.value })}
                    />
                  </label>
                  <label className="text-xs">
                    Medium %
                    <Input
                      type="number"
                      value={bpForm.mediumPct}
                      onChange={(e) => setBpForm({ ...bpForm, mediumPct: e.target.value })}
                    />
                  </label>
                  <label className="text-xs">
                    Hard %
                    <Input
                      type="number"
                      value={bpForm.hardPct}
                      onChange={(e) => setBpForm({ ...bpForm, hardPct: e.target.value })}
                    />
                  </label>
                </div>
                <label className="text-xs sm:col-span-2">
                  Chapter Weightage (one per line: <code>Chapter Name:Marks</code>)
                  <textarea
                    className="mt-1 min-h-20 w-full rounded-lg border bg-background p-2 font-mono text-xs"
                    value={bpForm.chapterRows}
                    onChange={(e) => setBpForm({ ...bpForm, chapterRows: e.target.value })}
                  />
                </label>
                <label className="text-xs sm:col-span-2">
                  Question Pattern (one per line: <code>Type:Count:MarksEach</code>)
                  <textarea
                    className="mt-1 min-h-20 w-full rounded-lg border bg-background p-2 font-mono text-xs"
                    value={bpForm.patternRows}
                    onChange={(e) => setBpForm({ ...bpForm, patternRows: e.target.value })}
                  />
                </label>
                <Button type="submit" className="sm:col-span-2">
                  Save Blueprint
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-base">Saved Blueprints &amp; Auto-Assembly</CardTitle>
              <CardDescription>Assemble a paper automatically or validate your current draft.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {blueprints.map((bp) => (
                <div key={bp.id} className="rounded-xl border p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">{bp.name}</span>
                    <Badge>{bp.maxMarks} marks</Badge>
                  </div>
                  <p className="text-muted-foreground">
                    {bp.className} · {bp.subject} · Easy {bp.easyPct}% / Med {bp.mediumPct}% / Hard {bp.hardPct}%
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => autoAssembleFromBlueprint(bp)}>
                      <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Auto-Assemble Paper
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setActiveBlueprintId(bp.id)}>
                      Validate Current Paper
                    </Button>
                  </div>
                </div>
              ))}
              {!blueprints.length && (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No blueprints saved yet. Create one on the left.
                </p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. SYNCHRONIZED ANSWER KEY & MODERATION */}
        <TabsContent value="moderation" className="grid gap-4 xl:grid-cols-2">
          <Card className="rounded-2xl">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <KeyRound className="h-4 w-4 text-primary" /> Synchronized Answer Key &amp; Marking Scheme
                  </CardTitle>
                  <CardDescription>
                    Automatically stays in sync with question edits, reordering, and OR choices.
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={aiKeyBusy || !slots.length} onClick={() => void handleEnhanceAnswerKeyWithAi()}>
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" /> {aiKeyBusy ? 'Generating…' : 'AI Stepwise Key'}
                  </Button>
                  <Button
                    size="sm"
                    disabled={!answerKeyEntries.length}
                    onClick={() =>
                      void exportAnswerKeyPdf({
                        title: paperTitle || formatting.examTitle,
                        className: formatting.className,
                        subject: formatting.subject,
                        entries: answerKeyEntries,
                      })
                    }
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" /> Export Answer Key PDF
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="max-h-[520px] space-y-2.5 overflow-y-auto">
              {answerKeyEntries.map((entry) => (
                <div key={entry.questionNumber} className="rounded-xl border p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">
                      Q{entry.questionNumber} · {entry.section}
                    </span>
                    <Badge>{entry.marks} marks</Badge>
                  </div>
                  <p className="text-muted-foreground">{entry.questionPreview}</p>
                  <p>
                    <b>Model Answer:</b> {entry.modelAnswer}
                  </p>
                  <div className="rounded bg-muted/50 p-2 space-y-0.5">
                    <p className="font-semibold text-[11px]">Stepwise Marking Scheme:</p>
                    {entry.stepwiseScheme.map((st, idx) => (
                      <p key={idx}>
                        • {st.step} — <b>{st.marks}m</b>
                      </p>
                    ))}
                  </div>
                </div>
              ))}
              {!answerKeyEntries.length && (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Add questions in Paper Studio to generate a synchronized answer key.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-primary" /> Moderation, Version Locking &amp; Confidential Print
              </CardTitle>
              <CardDescription>
                Teacher submission → Moderator verification → Principal approval → Version lock → Audited PDF print.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Input
                placeholder="Moderation / revision note (recorded in audit trail)…"
                value={moderationNote}
                onChange={(e) => setModerationNote(e.target.value)}
              />
              <div className="max-h-[460px] space-y-2.5 overflow-y-auto">
                {paperDrafts.map((p) => (
                  <div key={p.id} className="rounded-xl border p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm">{p.title}</p>
                        <p className="text-muted-foreground">
                          {p.className} · {p.subject} · {p.totalMarks}m · v{p.version || 1} · Prints: {p.printCount || 0}
                        </p>
                      </div>
                      <Badge variant={p.status === 'locked' || p.status === 'approved' ? 'default' : 'secondary'}>
                        {p.status}
                      </Badge>
                    </div>
                    {p.moderationNote && (
                      <p className="rounded bg-muted p-2 text-[11px]">
                        <b>Note:</b> {p.moderationNote}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => loadDraftIntoEditor(p)}>
                        Open in Studio
                      </Button>
                      {p.status === 'draft' && p.createdBy === uid && (
                        <Button size="sm" onClick={() => void onPaperWorkflowAction(p, 'submit', moderationNote)}>
                          <Send className="mr-1 h-3 w-3" /> Submit
                        </Button>
                      )}
                      {p.status === 'submitted' && canModerate && p.createdBy !== uid && (
                        <Button size="sm" variant="outline" onClick={() => void onPaperWorkflowAction(p, 'moderate_verify', moderationNote)}>
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Moderator Verify
                        </Button>
                      )}
                      {['submitted', 'moderated'].includes(p.status) && canModerate && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void onPaperWorkflowAction(p, 'return_for_correction', moderationNote)}
                        >
                          <RotateCcw className="mr-1 h-3 w-3" /> Return
                        </Button>
                      )}
                      {['submitted', 'moderated'].includes(p.status) && canApprove && p.createdBy !== uid && (
                        <Button size="sm" onClick={() => void onPaperWorkflowAction(p, 'approve', moderationNote)}>
                          <ShieldCheck className="mr-1 h-3 w-3" /> Principal Approve
                        </Button>
                      )}
                      {p.status === 'approved' && canApprove && (
                        <Button size="sm" variant="secondary" onClick={() => void onPaperWorkflowAction(p, 'lock_version', moderationNote)}>
                          <Lock className="mr-1 h-3 w-3" /> Lock Version
                        </Button>
                      )}
                      {['approved', 'locked'].includes(p.status) && (
                        <Button
                          size="sm"
                          onClick={async () => {
                            await onPaperWorkflowAction(p, 'log_confidential_print', 'Confidential A4 PDF Print');
                            const loaded: PaperQuestionSlot[] = (p.questions || []).map((q: any, idx: number) => ({
                              slotId: `print_${idx}`,
                              questionId: q.questionId || `q_${idx}`,
                              section: q.section || 'Section A',
                              order: idx + 1,
                              question: q.question,
                              type: q.type || 'Short answer',
                              difficulty: q.difficulty || 'Medium',
                              marks: Number(q.marks || 1),
                              equationText: q.equationText,
                              diagramDataUrl: q.diagramDataUrl,
                              multilingualText: q.multilingualText,
                              pageBreakBefore: q.pageBreakBefore,
                              orAlternative: q.orAlternative,
                            }));
                            await exportQuestionPaperPdf({
                              slots: loaded,
                              formatting: p.formatting || { ...DEFAULT_PAPER_FORMATTING, subject: p.subject, className: p.className, maxMarks: p.totalMarks },
                              paperStatus: p.status,
                              fileName: p.title,
                            });
                          }}
                        >
                          <Download className="mr-1 h-3 w-3" /> Confidential PDF
                        </Button>
                      )}
                    </div>
                    {Array.isArray(p.accessHistory) && p.accessHistory.length > 0 && (
                      <div className="border-t pt-1.5 text-[10px] text-muted-foreground">
                        <b>Access History:</b>{' '}
                        {p.accessHistory
                          .slice(-3)
                          .map((h: any) => `${h.action} by ${h.actorName || h.actorRole}`)
                          .join(' · ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
