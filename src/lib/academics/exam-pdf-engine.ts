/**
 * SGPC Ledger — Examination Centre 5.0 Unified A4 Preview & PDF Engine
 *
 * Guarantees that the Live A4 Paper Preview and Exported PDF use the exact
 * same pagination, margins, section headers, question numbering, OR blocks,
 * equations, diagrams, watermarks, and footers.
 */

import type {
  AnswerKeyEntry,
  PaperFormattingConfig,
  PaperQuestionSlot,
} from './examination-engine-5';

export interface PaperRenderItem {
  kind: 'section_header' | 'question';
  sectionName: string;
  questionNumber?: number;
  slot?: PaperQuestionSlot;
}

export interface PaperLayoutPage {
  pageNumber: number;
  showHeader: boolean;
  items: PaperRenderItem[];
}

/**
 * Deterministic pagination shared by both the React A4 Live Preview
 * and the jsPDF A4 Exporter.
 */
export function computePaperLayoutPages(
  slots: PaperQuestionSlot[],
  formatting: PaperFormattingConfig
): PaperLayoutPage[] {
  const pageHeightMm = 297;
  const usableHeightMm =
    pageHeightMm - formatting.marginTopMm - formatting.marginBottomMm - 12; // 12mm reserved for footer
  const headerHeightMm = 54;
  const lineHeightMm = (formatting.fontSizePt * 0.352778) * formatting.lineHeight;
  const printableWidthMm = 210 - formatting.marginLeftMm - formatting.marginRightMm;
  const charsPerLine = Math.max(45, Math.floor(printableWidthMm * 1.95));

  const pages: PaperLayoutPage[] = [];
  let currentPage: PaperLayoutPage = { pageNumber: 1, showHeader: true, items: [] };
  let usedHeightMm = headerHeightMm;
  let lastSection = '';

  const estimateLines = (text: string) => {
    if (!text) return 0;
    return text.split(/\r?\n/).reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
  };

  slots.forEach((slot, index) => {
    const section = slot.section || 'Section A';
    const needsSectionHeader = section !== lastSection;

    let itemHeightMm = needsSectionHeader ? 10 : 0;
    itemHeightMm += estimateLines(slot.question) * lineHeightMm + 4;
    if (slot.multilingualText && formatting.bilingualMode) {
      itemHeightMm += estimateLines(slot.multilingualText) * lineHeightMm + 2;
    }
    if (slot.equationText) {
      itemHeightMm += 9;
    }
    if (slot.diagramDataUrl) {
      itemHeightMm += 36;
    }
    if (slot.options?.length) {
      itemHeightMm += Math.ceil(slot.options.length / 2) * (lineHeightMm + 2) + 2;
    }
    if (slot.orAlternative) {
      itemHeightMm += 7 + estimateLines(slot.orAlternative.question) * lineHeightMm + 3;
      if (slot.orAlternative.equationText) itemHeightMm += 8;
      if (slot.orAlternative.diagramDataUrl) itemHeightMm += 34;
    }
    if (formatting.showAnswerLines) {
      itemHeightMm += Math.min(5, Math.max(2, Math.ceil(slot.marks))) * 6;
    }

    const forceBreak = Boolean(slot.pageBreakBefore && currentPage.items.length > 0);
    if (forceBreak || (currentPage.items.length > 0 && usedHeightMm + itemHeightMm > usableHeightMm)) {
      pages.push(currentPage);
      currentPage = {
        pageNumber: pages.length + 1,
        showHeader: false,
        items: [],
      };
      usedHeightMm = 6;
    }

    if (needsSectionHeader) {
      currentPage.items.push({ kind: 'section_header', sectionName: section });
      lastSection = section;
    }

    currentPage.items.push({
      kind: 'question',
      sectionName: section,
      questionNumber: index + 1,
      slot,
    });
    usedHeightMm += itemHeightMm;
  });

  if (currentPage.items.length > 0 || pages.length === 0) {
    pages.push(currentPage);
  }

  return pages;
}

export async function exportQuestionPaperPdf(params: {
  slots: PaperQuestionSlot[];
  formatting: PaperFormattingConfig;
  paperStatus?: string;
  fileName?: string;
}): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const { slots, formatting } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pages = computePaperLayoutPages(slots, formatting);
  const totalPages = pages.length;

  const fontName =
    formatting.fontFamily === 'serif'
      ? 'times'
      : formatting.fontFamily === 'mono'
        ? 'courier'
        : 'helvetica';

  const left = formatting.marginLeftMm;
  const right = 210 - formatting.marginRightMm;
  const contentWidth = right - left;
  const lineH = (formatting.fontSizePt * 0.352778) * formatting.lineHeight;

  pages.forEach((page, pageIdx) => {
    if (pageIdx > 0) doc.addPage('a4', 'portrait');
    let y = formatting.marginTopMm;

    // Optional confidential / draft watermark
    if (formatting.showWatermark || params.paperStatus === 'draft') {
      const wm = params.paperStatus === 'draft' ? 'DRAFT COPY' : formatting.watermarkText || 'CONFIDENTIAL';
      doc.setFont(fontName, 'bold');
      doc.setFontSize(34);
      doc.setTextColor(228, 232, 240);
      doc.text(wm, 105, 155, { align: 'center', angle: 35 });
      doc.setTextColor(17, 24, 39);
    }

    if (page.showHeader) {
      doc.setFont(fontName, 'bold');
      doc.setFontSize(13);
      doc.text(formatting.institutionName || 'S.G.P.C. INSTITUTION', 105, y + 4, { align: 'center' });
      y += 6;

      doc.setFontSize(10.5);
      doc.text(
        `${formatting.examTitle || 'Examination'} (${formatting.academicYear}) — Set ${formatting.paperSetCode}`,
        105,
        y + 3,
        { align: 'center' }
      );
      y += 5;

      doc.setFont(fontName, 'normal');
      doc.setFontSize(9.5);
      doc.text(`${formatting.branchLabel} · ${formatting.paperSubtitle || 'Question Paper'}`, 105, y + 3, {
        align: 'center',
      });
      y += 6;

      doc.setDrawColor(30, 41, 59);
      doc.setLineWidth(0.4);
      doc.line(left, y, right, y);
      y += 5;

      doc.setFont(fontName, 'bold');
      doc.setFontSize(9.5);
      doc.text(`Class: ${formatting.className}`, left, y);
      doc.text(`Subject: ${formatting.subject}`, 105, y, { align: 'center' });
      doc.text(`Max Marks: ${formatting.maxMarks}`, right, y, { align: 'right' });
      y += 5;
      doc.setFont(fontName, 'normal');
      doc.text(`Time Allowed: ${formatting.durationMinutes} Minutes`, left, y);
      doc.text(`Total Questions: ${slots.length}`, right, y, { align: 'right' });
      y += 4;
      doc.line(left, y, right, y);
      y += 5;

      if (formatting.instructions.trim()) {
        doc.setFont(fontName, 'bold');
        doc.setFontSize(9);
        doc.text('General Instructions:', left, y);
        y += 4;
        doc.setFont(fontName, 'normal');
        const instLines = doc.splitTextToSize(formatting.instructions, contentWidth);
        doc.text(instLines, left, y);
        y += instLines.length * 4 + 3;
      }
    }

    for (const item of page.items) {
      if (item.kind === 'section_header') {
        y += 2;
        doc.setFillColor(241, 245, 249);
        doc.rect(left, y - 3.5, contentWidth, 6, 'F');
        doc.setFont(fontName, 'bold');
        doc.setFontSize(formatting.fontSizePt + 0.5);
        doc.text(item.sectionName.toUpperCase(), 105, y + 0.5, { align: 'center' });
        y += 6;
        continue;
      }

      const slot = item.slot!;
      const qNum = item.questionNumber!;
      doc.setFont(fontName, 'bold');
      doc.setFontSize(formatting.fontSizePt);
      const qPrefix = `Q${qNum}. `;
      const marksLabel = formatting.showMarksPerQuestion ? `[${slot.marks}]` : '';
      const qTextWidth = contentWidth - (marksLabel ? 14 : 0);
      const wrapped = doc.splitTextToSize(qPrefix + slot.question, qTextWidth);
      doc.setFont(fontName, 'normal');
      doc.text(wrapped, left, y);
      if (marksLabel) {
        doc.setFont(fontName, 'bold');
        doc.text(marksLabel, right, y, { align: 'right' });
      }
      y += wrapped.length * lineH + 1.5;

      if (formatting.bilingualMode && slot.multilingualText) {
        doc.setFont(fontName, 'italic');
        doc.setFontSize(formatting.fontSizePt - 0.5);
        const biLines = doc.splitTextToSize(slot.multilingualText, qTextWidth);
        doc.text(biLines, left + 5, y);
        y += biLines.length * lineH + 1;
      }

      if (slot.equationText) {
        doc.setFont('courier', 'normal');
        doc.setFontSize(formatting.fontSizePt - 0.5);
        doc.text(slot.equationText, left + 8, y);
        y += lineH + 2;
      }

      if (slot.diagramDataUrl && slot.diagramDataUrl.startsWith('data:image/')) {
        try {
          const imgType = slot.diagramDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
          doc.addImage(slot.diagramDataUrl, imgType, left + 8, y, 52, 30);
          y += 33;
        } catch {
          // Ignore malformed image data
        }
      }

      if (slot.options?.length) {
        doc.setFont(fontName, 'normal');
        doc.setFontSize(formatting.fontSizePt - 0.5);
        const optLabels = ['(a)', '(b)', '(c)', '(d)', '(e)', '(f)'];
        slot.options.forEach((opt, i) => {
          const colX = i % 2 === 0 ? left + 6 : left + contentWidth / 2;
          doc.text(`${optLabels[i] || '-'} ${opt}`, colX, y);
          if (i % 2 === 1 || i === slot.options!.length - 1) y += lineH + 0.5;
        });
      }

      if (slot.orAlternative) {
        doc.setFont(fontName, 'bold');
        doc.setFontSize(formatting.fontSizePt - 1);
        doc.text('— OR —', 105, y + 1, { align: 'center' });
        y += 5;
        doc.setFont(fontName, 'normal');
        doc.setFontSize(formatting.fontSizePt);
        const orWrapped = doc.splitTextToSize(slot.orAlternative.question, qTextWidth);
        doc.text(orWrapped, left + 4, y);
        y += orWrapped.length * lineH + 2;
      }

      if (formatting.showAnswerLines) {
        const lineCount = Math.min(5, Math.max(2, Math.ceil(slot.marks)));
        doc.setDrawColor(203, 213, 225);
        for (let l = 0; l < lineCount; l++) {
          doc.line(left + 4, y + 3, right, y + 3);
          y += 5.5;
        }
      }

      y += 2.5;
    }

    // Footer
    const footerY = 297 - Math.max(6, formatting.marginBottomMm - 4);
    doc.setDrawColor(203, 213, 225);
    doc.line(left, footerY - 3, right, footerY - 3);
    doc.setFont(fontName, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      formatting.confidentialFooter
        ? `${formatting.subject} · ${formatting.className} · Set ${formatting.paperSetCode} · Confidential`
        : `${formatting.subject} · ${formatting.className}`,
      left,
      footerY
    );
    doc.text(`Page ${page.pageNumber} of ${totalPages}`, right, footerY, { align: 'right' });
    doc.setTextColor(17, 24, 39);
  });

  const safeName = (params.fileName || `${formatting.subject}_${formatting.className}_Set_${formatting.paperSetCode}`)
    .replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`${safeName}.pdf`);
}

export async function exportAnswerKeyPdf(params: {
  title: string;
  className: string;
  subject: string;
  entries: AnswerKeyEntry[];
}): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('S.G.P.C. INSTITUTION — OFFICIAL ANSWER KEY & MARKING SCHEME', 105, 16, { align: 'center' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`${params.title} · ${params.className} · ${params.subject}`, 105, 23, { align: 'center' });

  const body = params.entries.map((e) => [
    `Q${e.questionNumber} (${e.section})`,
    `${e.marks}`,
    e.modelAnswer +
      (e.orAlternative ? `\n\n[OR Alternative]: ${e.orAlternative.modelAnswer}` : ''),
    e.stepwiseScheme.map((s) => `• ${s.step} (${s.marks}m)`).join('\n'),
  ]);

  autoTable(doc, {
    startY: 29,
    head: [['Q.No', 'Marks', 'Model Answer / Solution', 'Stepwise Marking Scheme']],
    body,
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [16, 45, 80] },
    columnStyles: { 0: { cellWidth: 26 }, 1: { cellWidth: 16 }, 2: { cellWidth: 75 }, 3: { cellWidth: 65 } },
  });

  doc.save(`Answer_Key_${params.subject}_${params.className}.pdf`.replace(/[^a-zA-Z0-9_.-]+/g, '_'));
}

export async function exportDateSheetPdf(rows: Array<{
  date: string;
  className: string;
  subject: string;
  examName: string;
  startTime: string;
  endTime: string;
  room?: string;
}>): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('S.G.P.C. INSTITUTION — EXAMINATION DATE SHEET', 105, 16, { align: 'center' });
  autoTable(doc, {
    startY: 24,
    head: [['Date', 'Class', 'Subject', 'Examination', 'Timing', 'Room']],
    body: rows.map((r) => [r.date, r.className, r.subject, r.examName, `${r.startTime} - ${r.endTime}`, r.room || '—']),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [16, 45, 80] },
  });
  doc.save('SGPC_Examination_Date_Sheet.pdf');
}
