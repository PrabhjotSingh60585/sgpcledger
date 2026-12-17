'use client';

import * as React from 'react';
import { BookOpen, CheckCircle2, FileUp, Loader2, ScanText, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type {
  BankQuestion5,
  TextbookChapter,
  TextbookDocument,
  TextbookPageText,
} from '@/lib/academics/examination-engine-5';

interface TextbookLibraryPanelProps {
  textbooks: TextbookDocument[];
  onSaveTextbook: (tb: Omit<TextbookDocument, 'id'>) => Promise<string | null>;
  onBatchSaveQuestions: (questions: Array<Omit<BankQuestion5, 'id'>>) => Promise<void>;
  getAuthToken: () => Promise<string | null>;
  branchId: string;
  uid: string;
  defaultClassName?: string;
  defaultSubject?: string;
  defaultAcademicYear?: string;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

function detectChaptersFromPages(pages: TextbookPageText[]): TextbookChapter[] {
  const chapters: TextbookChapter[] = [];
  const rx = /(?:chapter|unit|lesson)\s*(\d+|[ivx]+)\s*[:\-–.]?\s*([^\n]{3,70})/gi;

  for (const page of pages) {
    let match: RegExpExecArray | null;
    while ((match = rx.exec(page.text)) !== null) {
      const title = `${match[0].trim().replace(/\s+/g, ' ')}`;
      if (!chapters.some((c) => c.title.toLowerCase() === title.toLowerCase())) {
        chapters.push({
          chapterNumber: chapters.length + 1,
          title,
          startPage: page.pageNumber,
          endPage: page.pageNumber,
          topics: [],
        });
      }
    }
  }

  for (let i = 0; i < chapters.length; i++) {
    const nextStart = chapters[i + 1]?.startPage;
    chapters[i].endPage = nextStart ? Math.max(chapters[i].startPage, nextStart - 1) : pages[pages.length - 1]?.pageNumber || chapters[i].startPage;
  }

  if (!chapters.length && pages.length) {
    chapters.push({
      chapterNumber: 1,
      title: 'Chapter 1 (General)',
      startPage: pages[0].pageNumber,
      endPage: pages[pages.length - 1].pageNumber,
      topics: [],
    });
  }

  return chapters;
}

export function TextbookLibraryPanel({
  textbooks,
  onSaveTextbook,
  onBatchSaveQuestions,
  getAuthToken,
  branchId,
  uid,
  defaultClassName = '',
  defaultSubject = '',
  defaultAcademicYear = '2026-27',
  onNotice,
  onError,
}: TextbookLibraryPanelProps) {
  const [title, setTitle] = React.useState('');
  const [className, setClassName] = React.useState(defaultClassName);
  const [subject, setSubject] = React.useState(defaultSubject);
  const [docType, setDocType] = React.useState<'Textbook' | 'Syllabus' | 'Reference'>('Textbook');
  const [startPage, setStartPage] = React.useState('1');
  const [endPage, setEndPage] = React.useState('15');
  const [enableOcr, setEnableOcr] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [progressMsg, setProgressMsg] = React.useState('');

  const [selectedTextbookId, setSelectedTextbookId] = React.useState<string>('');
  const [extractChapter, setExtractChapter] = React.useState('');
  const [aiBusy, setAiBusy] = React.useState(false);
  const [extractedCandidates, setExtractedCandidates] = React.useState<
    Array<{
      checked: boolean;
      question: string;
      type: string;
      difficulty: 'Easy' | 'Medium' | 'Hard';
      marks: number;
      answer: string;
      chapter: string;
      sourcePage: number;
    }>
  >([]);

  React.useEffect(() => {
    if (defaultClassName && !className) setClassName(defaultClassName);
    if (defaultSubject && !subject) setSubject(defaultSubject);
  }, [defaultClassName, defaultSubject, className, subject]);

  const activeTextbook = textbooks.find((t) => t.id === selectedTextbookId) || textbooks[0];

  const handleUploadAndExtract = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== 'application/pdf' || file.size > 30 * 1024 * 1024) {
      onError('Select a PDF textbook or syllabus smaller than 30 MB.');
      return;
    }
    if (!className.trim() || !subject.trim()) {
      onError('Enter Class and Subject before uploading a textbook.');
      return;
    }

    setBusy(true);
    setProgressMsg('Loading PDF document…');
    onError('');

    try {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = 'https://unpkg.com/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs';
      const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;

      const from = Math.max(1, Number(startPage) || 1);
      const to = Math.min(pdf.numPages, Math.max(from, Number(endPage) || Math.min(15, pdf.numPages)));
      const pages: TextbookPageText[] = [];
      let ocrPages = 0;

      for (let p = from; p <= to; p++) {
        setProgressMsg(`Reading page ${p} of ${to} (Total PDF pages: ${pdf.numPages})…`);
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        let text = content.items
          .map((item: any) => String(item.str || ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        let ocrUsed = false;

        // If scanned PDF page has almost no embedded text, run Tesseract.js OCR
        if (enableOcr && text.length < 40 && typeof document !== 'undefined') {
          try {
            setProgressMsg(`Running OCR on scanned page ${p} of ${to}…`);
            const viewport = page.getViewport({ scale: 1.5 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
              const Tesseract = await import('tesseract.js');
              const ocrRes = await Tesseract.recognize(canvas, 'eng');
              const ocrText = String(ocrRes?.data?.text || '').replace(/\s+/g, ' ').trim();
              if (ocrText.length > text.length) {
                text = ocrText;
                ocrUsed = true;
                ocrPages++;
              }
            }
          } catch {
            // Continue gracefully if OCR worker fails in restricted environment
          }
        }

        pages.push({ pageNumber: p, text, ocrUsed });
      }

      const chapters = detectChaptersFromPages(pages);
      const savedId = await onSaveTextbook({
        title: title.trim() || file.name.replace(/\.pdf$/i, ''),
        className: className.trim(),
        subject: subject.trim(),
        academicYear: defaultAcademicYear,
        docType,
        fileName: file.name,
        totalPages: pdf.numPages,
        pages,
        chapters,
        extractedQuestionCount: 0,
        ocrMode: ocrPages === pages.length ? 'ocr' : ocrPages > 0 ? 'mixed' : 'text',
        branchId,
        createdBy: uid,
      });

      if (savedId) setSelectedTextbookId(savedId);
      setTitle('');
      onNotice(
        `Textbook indexed: ${pages.length} page(s) processed (${ocrPages} via OCR), ${chapters.length} chapter(s) detected.`
      );
    } catch (err: unknown) {
      onError((err instanceof Error ? err.message : String(err)) || 'Unable to parse PDF textbook.');
    } finally {
      setBusy(false);
      setProgressMsg('');
    }
  };

  const runAiQuestionExtraction = async () => {
    if (!activeTextbook) {
      onError('Select a textbook from the library first.');
      return;
    }
    setAiBusy(true);
    onError('');
    try {
      const targetChapter =
        activeTextbook.chapters.find((c) => c.title === extractChapter) || activeTextbook.chapters[0];
      const pagesSlice = targetChapter
        ? activeTextbook.pages.filter(
            (p) => p.pageNumber >= targetChapter.startPage && p.pageNumber <= targetChapter.endPage
          )
        : activeTextbook.pages.slice(0, 8);

      const token = await getAuthToken();
      const res = await fetch('/api/academics/exam-ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: 'extract_questions',
          className: activeTextbook.className,
          subject: activeTextbook.subject,
          chapter: extractChapter || targetChapter?.title || 'General',
          pages: pagesSlice.length ? pagesSlice : activeTextbook.pages.slice(0, 5),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Question extraction failed.');
      }

      setExtractedCandidates(
        (json.questions || []).map((q: any) => ({
          checked: true,
          question: String(q.question || ''),
          type: String(q.type || 'Short answer'),
          difficulty: (['Easy', 'Medium', 'Hard'].includes(q.difficulty) ? q.difficulty : 'Medium') as
            | 'Easy'
            | 'Medium'
            | 'Hard',
          marks: Number(q.marks || 2),
          answer: String(q.answer || ''),
          chapter: String(q.chapter || extractChapter || 'General'),
          sourcePage: Number(q.sourcePage || pagesSlice[0]?.pageNumber || 1),
        }))
      );
      onNotice(`Extracted ${json.questions?.length || 0} candidate questions (${json.provider}). Review and save to Question Bank.`);
    } catch (err: unknown) {
      onError((err instanceof Error ? err.message : String(err)) || 'AI question extraction failed.');
    } finally {
      setAiBusy(false);
    }
  };

  const saveSelectedExtracted = async () => {
    if (!activeTextbook) return;
    const chosen = extractedCandidates.filter((c) => c.checked && c.question.trim());
    if (!chosen.length) {
      onError('Select at least one extracted question to save.');
      return;
    }

    await onBatchSaveQuestions(
      chosen.map((c) => ({
        className: activeTextbook.className,
        subject: activeTextbook.subject,
        chapter: c.chapter,
        type: c.type,
        difficulty: c.difficulty,
        marks: c.marks,
        question: c.question,
        answer: c.answer,
        textbookId: activeTextbook.id,
        sourceTitle: activeTextbook.title,
        sourcePage: c.sourcePage,
        verified: true,
        branchId,
        status: 'approved_for_internal_use',
      }))
    );

    setExtractedCandidates([]);
    onNotice(`Saved ${chosen.length} textbook-linked questions into the Question Bank.`);
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1.35fr]">
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileUp className="h-4 w-4 text-primary" /> Upload Textbook / Syllabus (PDF + OCR)
          </CardTitle>
          <CardDescription>
            Supports digital PDFs and scanned textbook pages via multi-page PDF parsing and Tesseract OCR.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Input
              placeholder="Textbook / Syllabus Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <select
              className="rounded-lg border bg-background p-2 text-sm"
              value={docType}
              onChange={(e) => setDocType(e.target.value as any)}
            >
              <option value="Textbook">Prescribed Textbook</option>
              <option value="Syllabus">Board / Institutional Syllabus</option>
              <option value="Reference">Reference Guide</option>
            </select>
            <Input
              placeholder="Class (e.g. Class VIII)"
              value={className}
              onChange={(e) => setClassName(e.target.value)}
            />
            <Input
              placeholder="Subject (e.g. Science)"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            <label className="text-xs font-medium">
              Start Page
              <Input type="number" min="1" value={startPage} onChange={(e) => setStartPage(e.target.value)} />
            </label>
            <label className="text-xs font-medium">
              End Page
              <Input type="number" min="1" value={endPage} onChange={(e) => setEndPage(e.target.value)} />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={enableOcr}
              onChange={(e) => setEnableOcr(e.target.checked)}
            />
            Automatically run OCR on scanned image pages
          </label>

          <Input
            type="file"
            accept="application/pdf,.pdf"
            disabled={busy}
            onChange={(e) => void handleUploadAndExtract(e.target.files?.[0])}
          />

          {busy && (
            <div className="flex items-center gap-2 rounded-lg bg-muted p-2.5 text-xs">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>{progressMsg || 'Processing PDF…'}</span>
            </div>
          )}

          <div className="border-t pt-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Indexed Textbooks ({textbooks.length})
            </p>
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {textbooks.map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => {
                    setSelectedTextbookId(tb.id);
                    setExtractChapter(tb.chapters[0]?.title || '');
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition hover:bg-muted ${
                    activeTextbook?.id === tb.id ? 'border-primary bg-primary/5' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{tb.title}</span>
                    <Badge variant="secondary">{tb.docType}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {tb.className} · {tb.subject} · {tb.pages?.length || 0}/{tb.totalPages} pages ·{' '}
                    {tb.chapters?.length || 0} chapters ({tb.ocrMode})
                  </p>
                </button>
              ))}
              {!textbooks.length && (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No textbooks indexed yet. Upload a PDF above to begin.
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ScanText className="h-4 w-4 text-primary" /> Chapter-Wise AI Question Extractor
          </CardTitle>
          <CardDescription>
            Select a chapter from an indexed textbook, extract questions with AI, verify them, and push to the Question Bank.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {activeTextbook ? (
            <>
              <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/40 p-3">
                <BookOpen className="h-4 w-4 text-primary" />
                <div className="flex-1 text-xs">
                  <p className="font-bold text-sm">{activeTextbook.title}</p>
                  <p className="text-muted-foreground">
                    {activeTextbook.className} · {activeTextbook.subject} · {activeTextbook.pages.length} indexed pages
                  </p>
                </div>
                <select
                  className="rounded-lg border bg-background p-2 text-xs"
                  value={extractChapter}
                  onChange={(e) => setExtractChapter(e.target.value)}
                >
                  {activeTextbook.chapters.map((ch) => (
                    <option key={ch.chapterNumber} value={ch.title}>
                      {ch.title} (pp. {ch.startPage}–{ch.endPage})
                    </option>
                  ))}
                </select>
                <Button size="sm" disabled={aiBusy} onClick={() => void runAiQuestionExtraction()}>
                  {aiBusy ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Extract Questions
                </Button>
              </div>

              {extractedCandidates.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      {extractedCandidates.filter((c) => c.checked).length} of {extractedCandidates.length} selected
                    </span>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setExtractedCandidates([])}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" /> Clear
                      </Button>
                      <Button size="sm" onClick={() => void saveSelectedExtracted()}>
                        <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" /> Save to Question Bank
                      </Button>
                    </div>
                  </div>

                  <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                    {extractedCandidates.map((cand, idx) => (
                      <div key={idx} className="rounded-xl border p-3 text-xs space-y-1.5">
                        <div className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            className="mt-1"
                            checked={cand.checked}
                            onChange={(e) =>
                              setExtractedCandidates((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, checked: e.target.checked } : x))
                              )
                            }
                          />
                          <div className="flex-1 space-y-1">
                            <Input
                              value={cand.question}
                              onChange={(e) =>
                                setExtractedCandidates((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, question: e.target.value } : x))
                                )
                              }
                            />
                            <div className="flex flex-wrap gap-2">
                              <Badge variant="outline">{cand.type}</Badge>
                              <Badge variant="secondary">{cand.difficulty}</Badge>
                              <Badge>{cand.marks}m</Badge>
                              <Badge variant="outline">Page {cand.sourcePage}</Badge>
                            </div>
                            <p className="text-muted-foreground">
                              <b>Key:</b> {cand.answer}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto rounded-xl border bg-muted/20 p-3 text-xs space-y-2">
                  <p className="font-semibold text-muted-foreground">Indexed Page Excerpts</p>
                  {activeTextbook.pages.slice(0, 6).map((p) => (
                    <div key={p.pageNumber} className="rounded-lg border bg-background p-2.5">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-bold">Page {p.pageNumber}</span>
                        {p.ocrUsed && <Badge variant="secondary">OCR</Badge>}
                      </div>
                      <p className="line-clamp-3 text-muted-foreground">{p.text || '(No text detected on page)'}</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground">
              Upload or select a textbook on the left to extract chapter-wise questions.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
