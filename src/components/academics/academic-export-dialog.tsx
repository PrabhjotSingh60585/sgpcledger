'use client';

import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Download,
  FileText,
  FileSpreadsheet,
  Layers,
  ChevronDown,
  Printer,
  Sparkles,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';
import { ChapterResourceBundle, LearningGroupTier } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';

interface AcademicExportProps {
  classNameTitle: string;
  subjectName: string;
  chapterNumber: number;
  chapterTitle: string;
  punjabiTitle?: string;
  selectedGroupTier: 'All' | LearningGroupTier;
  activeSection: string;
  bundle: ChapterResourceBundle;
  buttonVariant?: 'default' | 'outline' | 'secondary' | 'ghost';
  buttonSize?: 'default' | 'sm' | 'lg' | 'icon';
  className?: string;
  label?: string;
}

export function AcademicExportDropdown({
  classNameTitle,
  subjectName,
  chapterNumber,
  chapterTitle,
  punjabiTitle,
  selectedGroupTier,
  activeSection,
  bundle,
  buttonVariant = 'outline',
  buttonSize = 'sm',
  className = '',
  label = 'Download & Export',
}: AcademicExportProps) {
  const { toast } = useToast();
  const [isExporting, setIsExporting] = useState(false);

  // Helper: Section Name to readable title
  const getSectionTitle = (sec: string) => {
    switch (sec) {
      case 'overview': return 'Overview & Objectives';
      case 'remedial': return 'Learning Groups & Remedial Classes';
      case 'notes': return 'Notes & Classwork Topics';
      case 'videos': return 'Curated Video Lessons';
      case 'textbook': return 'Textbook Exercises & Q&A';
      case 'worksheets': return 'Practice Worksheets';
      case 'quiz': return 'Adaptive Practice & Quizzes';
      case 'mastery': return 'Concept Mastery Map';
      case 'revision': return 'Personalized Revision Schedule';
      case 'alignment': return 'Syllabus Alignment Audit';
      default: return 'Curriculum Material';
    }
  };

  // Helper: Generate Clean PDF (Portrait or Landscape)
  const generatePdf = (orientation: 'portrait' | 'landscape', allSections: boolean = false) => {
    setIsExporting(true);
    try {
      const doc = new jsPDF({
        orientation,
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 14;
      const contentWidth = pageWidth - margin * 2;
      let y = margin;

      const checkPageBreak = (neededHeight: number) => {
        if (y + neededHeight > pageHeight - margin - 10) {
          doc.addPage();
          y = margin;
          renderHeader(false);
        }
      };

      const renderHeader = (isFirstPage: boolean) => {
        // SGPC Directorate Brand Banner
        doc.setFillColor(24, 63, 110); // Navy Blue
        doc.roundedRect(margin, y, contentWidth, isFirstPage ? 26 : 14, 2, 2, 'F');

        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(isFirstPage ? 11 : 9);
        doc.text('SHIROMANI GURDWARA PARBANDHAK COMMITTEE • DIRECTORATE OF EDUCATION', margin + 6, y + (isFirstPage ? 8 : 6));

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(isFirstPage ? 8 : 7);
        doc.text(`E-Learning Syllabus Portal • Academic Session 2026-27 • ${new Date().toLocaleDateString('en-GB')}`, margin + 6, y + (isFirstPage ? 14 : 10));

        if (isFirstPage) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.text(`Class: ${classNameTitle} | Subject: ${subjectName} | Tier: ${selectedGroupTier} Mode`, margin + 6, y + 21);
          y += 32;
        } else {
          y += 18;
        }
      };

      // Start Document Header
      renderHeader(true);

      // Chapter Title Block
      doc.setTextColor(20, 30, 45);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text(`Chapter ${chapterNumber}: ${chapterTitle}`, margin, y);
      y += 6;

      if (punjabiTitle) {
        doc.setTextColor(79, 70, 229); // Indigo
        doc.setFontSize(10);
        doc.text(punjabiTitle, margin, y);
        y += 6;
      }

      doc.setDrawColor(210, 220, 235);
      doc.line(margin, y, margin + contentWidth, y);
      y += 6;

      const sectionsToPrint = allSections
        ? ['overview', 'remedial', 'notes', 'videos', 'textbook', 'worksheets', 'quiz', 'mastery', 'revision', 'alignment']
        : [activeSection];

      for (let sIdx = 0; sIdx < sectionsToPrint.length; sIdx++) {
        const sec = sectionsToPrint[sIdx];
        checkPageBreak(25);

        // Section Title Pill
        doc.setFillColor(240, 245, 255);
        doc.setDrawColor(190, 210, 245);
        doc.roundedRect(margin, y, contentWidth, 9, 2, 2, 'FD');
        doc.setTextColor(24, 63, 110);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text(`${sIdx + 1}. ${getSectionTitle(sec).toUpperCase()}`, margin + 4, y + 6);
        y += 13;

        // SECTION CONTENT DISPATCH
        if (sec === 'overview') {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(30, 41, 59);
          doc.text('Chapter Summary & Pedagogical Context:', margin, y);
          y += 5;

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          const summaryLines = doc.splitTextToSize(bundle.summary.summaryText || 'Curriculum unit.', contentWidth);
          doc.text(summaryLines, margin, y);
          y += summaryLines.length * 4.2 + 4;

          if (bundle.summary.learningOutcomes?.length) {
            checkPageBreak(20);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.text('Prescribed Learning Outcomes:', margin, y);
            y += 5;

            bundle.summary.learningOutcomes.forEach((outcome) => {
              checkPageBreak(8);
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(8);
              const lines = doc.splitTextToSize(`• ${outcome}`, contentWidth - 4);
              doc.text(lines, margin + 2, y);
              y += lines.length * 4 + 1.5;
            });
            y += 3;
          }

          if (bundle.summary.keyDefinitions?.length) {
            checkPageBreak(20);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.text('Essential Terminology & Definitions:', margin, y);
            y += 5;

            bundle.summary.keyDefinitions.forEach((def) => {
              checkPageBreak(8);
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(8);
              const lines = doc.splitTextToSize(`• ${def}`, contentWidth - 4);
              doc.text(lines, margin + 2, y);
              y += lines.length * 4 + 1.5;
            });
            y += 3;
          }
        } else if (sec === 'notes') {
          bundle.notebookWork.forEach((nb, i) => {
            checkPageBreak(25);
            doc.setFillColor(248, 250, 252);
            doc.rect(margin, y, contentWidth, 6, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(15, 23, 42);
            doc.text(`Topic ${i + 1}: ${nb.topic} ${nb.important ? '★ [Exam Focus]' : ''}`, margin + 2, y + 4.5);
            y += 8;

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            const noteLines = doc.splitTextToSize(nb.notes, contentWidth - 4);
            doc.text(noteLines, margin + 3, y);
            y += noteLines.length * 3.8 + 4;
          });
        } else if (sec === 'textbook') {
          bundle.textbookQA.forEach((qa, i) => {
            checkPageBreak(30);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(24, 63, 110);
            doc.text(`Q${i + 1} (Page ${qa.pageNumber} • ${qa.difficulty} Level • ${qa.conceptName}):`, margin, y);
            y += 4.5;

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.setTextColor(30, 41, 59);
            const qLines = doc.splitTextToSize(qa.question, contentWidth - 4);
            doc.text(qLines, margin + 2, y);
            y += qLines.length * 4 + 2;

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(51, 65, 85);
            const aLines = doc.splitTextToSize(`Model Solution: ${qa.answer}`, contentWidth - 4);
            doc.text(aLines, margin + 2, y);
            y += aLines.length * 3.8 + 5;
          });
        } else if (sec === 'worksheets') {
          bundle.worksheets.forEach((ws, i) => {
            checkPageBreak(18);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(24, 63, 110);
            doc.text(`Worksheet ${i + 1}: ${ws.title}`, margin, y);
            y += 4.5;

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(71, 85, 105);
            doc.text(`Target Difficulty: ${ws.difficulty || 'Standard'} | Questions: ${ws.questionCount || 10} | Description: ${ws.description}`, margin + 2, y);
            y += 7;
          });
        } else if (sec === 'quiz') {
          (bundle.adaptiveQuestions || []).forEach((q, i) => {
            checkPageBreak(30);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(24, 63, 110);
            doc.text(`Practice Drill ${i + 1} [${q.difficulty} Level]: ${q.question}`, margin, y);
            y += 5;

            if (q.options?.length) {
              q.options.forEach((opt, optIdx) => {
                checkPageBreak(6);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(7.5);
                doc.setTextColor(51, 65, 85);
                doc.text(`   ${String.fromCharCode(65 + optIdx)}) ${opt}`, margin + 2, y);
                y += 4;
              });
            }

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(16, 185, 129); // Emerald
            doc.text(`Correct Answer: ${q.correctAnswer}`, margin + 2, y);
            y += 4;

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7);
            doc.setTextColor(100, 116, 139);
            const expLines = doc.splitTextToSize(`Rationale: ${q.explanation}`, contentWidth - 4);
            doc.text(expLines, margin + 2, y);
            y += expLines.length * 3.5 + 4;
          });
        } else if (sec === 'mastery') {
          (bundle.masteryMap || []).forEach((m) => {
            checkPageBreak(15);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.setTextColor(30, 41, 59);
            doc.text(`• ${m.conceptName}: ${m.status} (${m.evidenceScore}%) - Source: ${m.evidenceSource}`, margin, y);
            y += 4;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            const expl = doc.splitTextToSize(m.explanation, contentWidth - 4);
            doc.text(expl, margin + 4, y);
            y += expl.length * 3.5 + 3;
          });
        } else if (sec === 'remedial') {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.5);
          doc.setTextColor(24, 63, 110);
          doc.text(`Pedagogy Strategy: 3-Tier Multi-Ability Grouping Active for ${classNameTitle}`, margin, y);
          y += 5;

          const tiers = [
            { tier: 'Beginner', mode: 'Foundation Difficulty', role: 'Remedial Class Enabled (Zero Period doubt clearing)' },
            { tier: 'Intermediate', mode: 'Standard Difficulty', role: 'Core Syllabus On-Grade Curriculum Progression' },
            { tier: 'Advanced', mode: 'Advanced HOTS Difficulty', role: 'Olympiad & Competitive Higher-Order Thinking Skills' },
          ];

          tiers.forEach((t) => {
            checkPageBreak(10);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.setTextColor(15, 23, 42);
            doc.text(`• ${t.tier} Tier (${t.mode}):`, margin + 2, y);
            y += 4;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(71, 85, 105);
            doc.text(`  ${t.role}`, margin + 4, y);
            y += 5;
          });
        } else if (sec === 'videos') {
          (bundle.curatedVideos || []).forEach((vid, i) => {
            checkPageBreak(18);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(24, 63, 110);
            doc.text(`Video ${i + 1}: ${vid.title}`, margin + 2, y);
            y += 4.5;

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(71, 85, 105);
            doc.text(`Platform: ${vid.platform.toUpperCase()} | Duration: ${vid.durationSec ? `${Math.round(vid.durationSec / 60)} mins` : 'Standard'} | URL: ${vid.url}`, margin + 2, y);
            y += 4;
            if (vid.description) {
              const vDesc = doc.splitTextToSize(vid.description, contentWidth - 4);
              doc.text(vDesc, margin + 4, y);
              y += vDesc.length * 3.5 + 3;
            }
          });
        } else if (sec === 'revision') {
          (bundle.revisionSchedule || []).forEach((rev, i) => {
            checkPageBreak(18);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.5);
            doc.setTextColor(225, 29, 72); // Rose
            doc.text(`[${rev.urgency.toUpperCase()} PRIORITY] ${rev.conceptName}`, margin + 2, y);
            y += 4.5;

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(51, 65, 85);
            doc.text(`Reason: ${rev.reason} | Recommended Resource: ${rev.suggestedResource} | Retest: ${rev.recommendedRetestDate}`, margin + 4, y);
            y += 5;
          });
        } else if (sec === 'alignment') {
          checkPageBreak(25);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(16, 185, 129); // Emerald
          doc.text(`Curriculum Alignment Score: ${bundle.alignmentReport?.overallScore || 96}% (Verified Syllabus Coverage)`, margin + 2, y);
          y += 6;

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(51, 65, 85);
          (bundle.alignmentReport?.alignedOutcomes || []).forEach((ao) => {
            checkPageBreak(8);
            const aLines = doc.splitTextToSize(`✓ ${ao}`, contentWidth - 4);
            doc.text(aLines, margin + 4, y);
            y += aLines.length * 3.5 + 2;
          });
        }
        y += 6;
      }

      // Add Page Numbering on all pages
      const totalPages = (doc as any).internal.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(140, 150, 165);
        doc.text(
          `SGPC Ledger • Directorate of Education • Page ${p} of ${totalPages} • Generated in ${orientation.toUpperCase()} orientation`,
          pageWidth / 2,
          pageHeight - 6,
          { align: 'center' }
        );
      }

      const fileSuffix = allSections ? 'Complete_Compendium' : activeSection;
      doc.save(`SGPC_${classNameTitle.replace(/\s+/g, '_')}_Ch${chapterNumber}_${fileSuffix}_${orientation}_${new Date().toISOString().slice(0, 10)}.pdf`);

      toast({
        title: 'PDF Downloaded',
        description: `Exported ${allSections ? 'all chapter slides/tabs' : getSectionTitle(activeSection)} in ${orientation} format.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Export Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not create PDF file.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Helper: Export to Excel (.xlsx)
  const generateExcel = (allSections: boolean = false) => {
    setIsExporting(true);
    try {
      const wb = XLSX.utils.book_new();

      const exportOverview = () => {
        const rows = [
          { Section: 'Chapter Title', Content: `Chapter ${chapterNumber}: ${chapterTitle}` },
          { Section: 'Punjabi Title', Content: punjabiTitle || '—' },
          { Section: 'Class', Content: classNameTitle },
          { Section: 'Subject', Content: subjectName },
          { Section: 'Learning Tier', Content: selectedGroupTier },
          { Section: 'Summary Text', Content: bundle.summary.summaryText || '—' },
          { Section: 'Punjabi Summary', Content: bundle.summary.punjabiSummary || '—' },
          ...(bundle.summary.learningOutcomes || []).map((out, idx) => ({ Section: `Outcome ${idx + 1}`, Content: out })),
          ...(bundle.summary.keyDefinitions || []).map((def, idx) => ({ Section: `Definition ${idx + 1}`, Content: def })),
        ];
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Overview');
      };

      const exportNotes = () => {
        const rows = bundle.notebookWork.map((nb, idx) => ({
          'Item': idx + 1,
          'Topic': nb.topic,
          'Concept': nb.conceptName || 'General',
          'Exam Focus': nb.important ? 'Yes (★ Focus)' : 'Standard',
          'Notes Content': nb.notes,
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Classwork Notes');
      };

      const exportTextbook = () => {
        const rows = bundle.textbookQA.map((qa, idx) => ({
          'Q No': idx + 1,
          'Page No': qa.pageNumber,
          'Difficulty Level': qa.difficulty,
          'Concept': qa.conceptName,
          'Question': qa.question,
          'Model Solution': qa.answer,
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Textbook Q&A');
      };

      const exportWorksheets = () => {
        const rows = bundle.worksheets.map((wsItem, idx) => ({
          'Worksheet No': idx + 1,
          'Title': wsItem.title,
          'Difficulty': wsItem.difficulty,
          'Question Count': wsItem.questionCount,
          'Description': wsItem.description,
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Worksheets');
      };

      const exportQuizzes = () => {
        const rows = (bundle.adaptiveQuestions || []).map((q, idx) => ({
          'Question No': idx + 1,
          'Difficulty': q.difficulty,
          'Question': q.question,
          'Option A': q.options?.[0] || '',
          'Option B': q.options?.[1] || '',
          'Option C': q.options?.[2] || '',
          'Option D': q.options?.[3] || '',
          'Correct Answer': q.correctAnswer,
          'Explanation': q.explanation,
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Quizzes & Drills');
      };

      const exportMastery = () => {
        const rows = (bundle.masteryMap || []).map((m, idx) => ({
          'Concept No': idx + 1,
          'Concept Name': m.conceptName,
          'Punjabi Name': m.punjabiName || '',
          'Status': m.status,
          'Evidence Score (%)': m.evidenceScore,
          'Evidence Source': m.evidenceSource,
          'Explanation': m.explanation,
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Concept Mastery');
      };

      const exportRemedial = () => {
        const rows = [
          { Tier: 'Beginner / Foundation', 'Curriculum Mode': 'Foundation Difficulty', 'Remedial Support': 'Enabled (Zero Period Clinic)' },
          { Tier: 'Intermediate / Standard', 'Curriculum Mode': 'Standard Difficulty', 'Remedial Support': 'Regular On-Grade' },
          { Tier: 'Advanced / Enrichment', 'Curriculum Mode': 'Advanced HOTS Difficulty', 'Remedial Support': 'Olympiad & NTSE Challenge' },
        ];
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Learning Groups');
      };

      const exportVideos = () => {
        const rows = (bundle.curatedVideos || []).map((v, idx) => ({
          'Video No': idx + 1,
          'Title': v.title,
          'Platform': v.platform,
          'Duration (Mins)': v.durationSec ? Math.round(v.durationSec / 60) : 'Standard',
          'URL': v.url,
          'Language': v.language || 'English',
          'Approved': v.approvedByTeacher ? 'Yes' : 'Pending',
          'Description': v.description || '',
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Curated Videos');
      };

      const exportRevision = () => {
        const rows = (bundle.revisionSchedule || []).map((r, idx) => ({
          'Item No': idx + 1,
          'Concept': r.conceptName,
          'Priority': r.urgency,
          'Trigger Reason': r.reason,
          'Recommended Resource': r.suggestedResource,
          'Retest Date': r.recommendedRetestDate,
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Revision Schedule');
      };

      const exportAlignment = () => {
        const rows = [
          { Parameter: 'Curriculum Alignment Score', Value: `${bundle.alignmentReport?.overallScore || 96}%` },
          { Parameter: 'Class Level', Value: classNameTitle },
          { Parameter: 'Subject', Value: subjectName },
          ...(bundle.alignmentReport?.alignedOutcomes || []).map((ao, idx) => ({
            Parameter: `Aligned Outcome ${idx + 1}`,
            Value: ao,
          })),
        ];
        const ws = XLSX.utils.json_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, 'Syllabus Alignment');
      };

      if (allSections) {
        exportOverview();
        exportRemedial();
        exportNotes();
        exportVideos();
        exportTextbook();
        exportWorksheets();
        exportQuizzes();
        exportMastery();
        exportRevision();
        exportAlignment();
      } else {
        switch (activeSection) {
          case 'overview': exportOverview(); break;
          case 'remedial': exportRemedial(); break;
          case 'notes': exportNotes(); break;
          case 'videos': exportVideos(); break;
          case 'textbook': exportTextbook(); break;
          case 'worksheets': exportWorksheets(); break;
          case 'quiz': exportQuizzes(); break;
          case 'mastery': exportMastery(); break;
          case 'revision': exportRevision(); break;
          case 'alignment': exportAlignment(); break;
          default: exportOverview(); break;
        }
      }

      const fileSuffix = allSections ? 'Complete_Compendium' : activeSection;
      XLSX.writeFile(wb, `SGPC_${classNameTitle.replace(/\s+/g, '_')}_Ch${chapterNumber}_${fileSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`);

      toast({
        title: 'Excel Workbook Downloaded',
        description: `Exported ${allSections ? 'all slides/tabs into a multi-sheet workbook' : getSectionTitle(activeSection)} successfully.`,
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Excel Export Failed',
        description: (err instanceof Error ? err.message : String(err)) || 'Could not generate spreadsheet.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={buttonVariant}
          size={buttonSize}
          disabled={isExporting}
          className={`rounded-xl font-bold text-xs gap-1.5 shadow-sm ${className}`}
        >
          <Download className="h-3.5 w-3.5 text-indigo-600" />
          <span>{label}</span>
          <ChevronDown className="h-3.5 w-3.5 opacity-60 ml-0.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 rounded-2xl p-2 shadow-xl border-slate-200">
        <DropdownMenuLabel className="text-[10px] uppercase font-black tracking-wider text-slate-400">
          Current Tab: {getSectionTitle(activeSection)}
        </DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => generatePdf('portrait', false)}
            className="rounded-xl text-xs font-semibold cursor-pointer py-2 gap-2"
          >
            <FileText className="h-4 w-4 text-rose-600" />
            <div className="flex flex-col">
              <span>PDF Document (Portrait)</span>
              <span className="text-[10px] text-slate-400 font-normal">Standard A4 vertical study handout</span>
            </div>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => generatePdf('landscape', false)}
            className="rounded-xl text-xs font-semibold cursor-pointer py-2 gap-2"
          >
            <Layers className="h-4 w-4 text-indigo-600" />
            <div className="flex flex-col">
              <span>PDF Presentation (Landscape)</span>
              <span className="text-[10px] text-slate-400 font-normal">Wide horizontal slide presentation</span>
            </div>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => generateExcel(false)}
            className="rounded-xl text-xs font-semibold cursor-pointer py-2 gap-2"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            <div className="flex flex-col">
              <span>Excel Spreadsheet (.xlsx)</span>
              <span className="text-[10px] text-slate-400 font-normal">Structured tabular data format</span>
            </div>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="my-1" />

        <DropdownMenuLabel className="text-[10px] uppercase font-black tracking-wider text-slate-400 flex items-center justify-between">
          <span>Complete Chapter (All Slides)</span>
          <Sparkles className="h-3 w-3 text-amber-500" />
        </DropdownMenuLabel>
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => generatePdf('portrait', true)}
            className="rounded-xl text-xs font-bold cursor-pointer py-2 gap-2 bg-slate-50/50 hover:bg-slate-100"
          >
            <BookOpen className="h-4 w-4 text-indigo-700" />
            <div className="flex flex-col">
              <span>All Tabs PDF (Portrait Booklet)</span>
              <span className="text-[10px] text-slate-500 font-normal">Full multi-page comprehensive guide</span>
            </div>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => generatePdf('landscape', true)}
            className="rounded-xl text-xs font-bold cursor-pointer py-2 gap-2 bg-slate-50/50 hover:bg-slate-100"
          >
            <Layers className="h-4 w-4 text-indigo-700" />
            <div className="flex flex-col">
              <span>All Tabs PDF (Landscape Slides)</span>
              <span className="text-[10px] text-slate-500 font-normal">Complete chapter slide deck</span>
            </div>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => generateExcel(true)}
            className="rounded-xl text-xs font-bold cursor-pointer py-2 gap-2 bg-emerald-50/50 hover:bg-emerald-100/50 text-emerald-950"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            <div className="flex flex-col">
              <span>All Tabs Excel (Multi-Sheet)</span>
              <span className="text-[10px] text-emerald-700/80 font-normal">Separate sheet for each slide/tab</span>
            </div>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
