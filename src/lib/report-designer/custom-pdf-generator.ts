import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { format } from 'date-fns';
import { ensureGurmukhiPdfFonts, getGurmukhiFontName } from '@/lib/pdf-gurmukhi-fonts';
import {
  ReportDefinition,
  ReportCustomizationTemplate,
  CustomColumnConfig,
  PaperSize,
  PageOrientation,
} from './template-types';

function safePdfText(value: unknown): string {
  return String(value ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/[`'’]/g, '')
    // Preserve Punjabi/Gurmukhi Unicode; bundled PDF fonts handle the glyphs.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function isZeroBalanceRow(row: Record<string, any>): boolean {
  const balanceKeys = Object.keys(row).filter((key) => /balance|outstanding|availablefunds|closingfunds/i.test(key.replace(/[ _-]/g, '')));
  if (balanceKeys.length === 0) return false;
  return balanceKeys.every((key) => {
    const value = row[key];
    if (value === null || value === undefined || value === '') return true;
    const numeric = typeof value === 'number' ? value : Number(String(value).replace(/[₹,\s]/g, '').replace(/^Rs\.?/i, ''));
    return Number.isFinite(numeric) && numeric === 0;
  });
}

export interface CustomPdfExportOptions {
  schoolName?: string;
  branchName?: string;
  reportingPeriod?: string;
  logoDataUrl?: string;
  filename?: string;
}

function hexToRgb(hex: string, fallback: [number, number, number] = [30, 58, 138]): [number, number, number] {
  if (!hex) return fallback;
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  const num = parseInt(clean, 16);
  if (isNaN(num)) return fallback;
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Generate a customized PDF adhering to all user-defined settings in the Report Designer
 */
export async function generateCustomPdf(
  template: ReportCustomizationTemplate,
  reportDef: ReportDefinition,
  data: Array<Record<string, any>>,
  options: CustomPdfExportOptions = {}
): Promise<jsPDF> {
  const pdfConfig = template.pdf;
  const exportData = template.hideZeroBalance ? data.filter((row) => !isZeroBalanceRow(row)) : data;

  // 1. Columns configuration
  const activeColumns: CustomColumnConfig[] = [...pdfConfig.columns]
    .filter((c) => c.visible)
    .sort((a, b) => a.order - b.order);

  const finalColumns: CustomColumnConfig[] =
    activeColumns.length > 0
      ? activeColumns
      : reportDef.fields.map((f, idx) => ({
          id: f.id,
          visible: true,
          customHeader: f.label,
          width: f.defaultWidth || 15,
          align: f.defaultAlign || 'left',
          type: f.type,
          numberFormat: (f.type === 'currency' ? 'currency_inr' : f.type === 'date' ? 'date_dmy' : 'standard') as any,
          order: idx,
        }));

  // Determine Orientation
  let orientation: 'portrait' | 'landscape' = 'portrait';
  if (pdfConfig.orientation === 'landscape') {
    orientation = 'landscape';
  } else if (pdfConfig.orientation === 'portrait') {
    orientation = 'portrait';
  } else {
    // Auto-detect: default to landscape when 7 or more columns or wide headers exist to prevent truncation
    orientation = finalColumns.length >= 7 ? 'landscape' : 'portrait';
  }

  // Paper Format
  const customDimension = (mm: number | undefined, fallback: number) =>
    Math.min(1000, Math.max(50, Number(mm) || fallback)) * 72 / 25.4;
  const formatSize = pdfConfig.paperSize === 'Custom'
    ? [customDimension(pdfConfig.customWidthMm, 210), customDimension(pdfConfig.customHeightMm, 297)]
    : (pdfConfig.paperSize || 'A4').toLowerCase();

  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format: formatSize,
  });

  const hasGurmukhi = await ensureGurmukhiPdfFonts(doc);
  const baseFont = hasGurmukhi ? getGurmukhiFontName(doc) : 'helvetica';

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const marginLeft = pdfConfig.marginLeft || 36;
  const marginRight = pdfConfig.marginRight || 36;
  const marginTop = pdfConfig.marginTop || 36;
  const marginBottom = pdfConfig.marginBottom || 45;
  const printableWidth = pageWidth - marginLeft - marginRight;

  const schoolName = safePdfText((options.schoolName || pdfConfig.schoolName || 'SGPC EDUCATIONAL INSTITUTION').replace(/₹/g, 'Rs.'));
  const reportTitle = safePdfText((pdfConfig.reportTitle || reportDef.title).replace(/₹/g, 'Rs.'));
  const reportSubtitle = safePdfText((pdfConfig.reportSubtitle || reportDef.description || '').replace(/₹/g, 'Rs.'));
  const period = safePdfText(options.reportingPeriod || 'Session 2026-27');
  const dateStr = format(new Date(), 'dd-MMM-yyyy HH:mm:ss');

  const headerRgb = hexToRgb(pdfConfig.headerBgColor, [30, 58, 138]);
  const headerTextRgb = hexToRgb(pdfConfig.headerTextColor, [255, 255, 255]);
  const accentRgb = hexToRgb(pdfConfig.headerAccentColor, [59, 130, 246]);
  const zebraRgb = hexToRgb(pdfConfig.zebraColor, [248, 250, 252]);
  const totalsBgRgb = hexToRgb(pdfConfig.totalsBgColor, [241, 245, 249]);
  const totalsTextRgb = hexToRgb(pdfConfig.totalsTextColor, [15, 23, 42]);

  let currentY = marginTop;

  // 2. Render Header (Page 1)
  if (pdfConfig.showHeader) {
    // Header Banner
    doc.setFillColor(headerRgb[0], headerRgb[1], headerRgb[2]);
    doc.rect(marginLeft, currentY, printableWidth, 68, 'F');

    // Accent line below banner
    doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.rect(marginLeft, currentY + 68, printableWidth, 3, 'F');

    // Header Content
    doc.setTextColor(headerTextRgb[0], headerTextRgb[1], headerTextRgb[2]);
    doc.setFont(baseFont, 'bold');
    doc.setFontSize(14);

    const textX = marginLeft + 14;
    doc.text(schoolName.toUpperCase(), textX, currentY + 18);

    doc.setFont(baseFont, 'normal');
    doc.setFontSize(8.5);
    // Do not print internal branch IDs or affiliation boilerplate in report branding.
    if (pdfConfig.customHeaderText) {
      doc.setFontSize(8.5);
      doc.text(doc.splitTextToSize(safePdfText(pdfConfig.customHeaderText.replace(/₹/g, 'Rs.')), printableWidth - 28).slice(0, 2), textX, currentY + 31);
    }

    if (pdfConfig.address || pdfConfig.phone || pdfConfig.email) {
      const contactInfo = safePdfText([pdfConfig.address, pdfConfig.phone, pdfConfig.email].filter(Boolean).join(' | '));
      doc.setFontSize(7.5);
      doc.text(contactInfo, textX, currentY + 43);
    }

    doc.setFont(baseFont, 'bold');
    doc.setFontSize(9.5);
    doc.text(`REPORT: ${reportTitle.toUpperCase()}`, textX, currentY + 58);

    // Right-aligned header metadata (Period, Date)
    doc.setFont(baseFont, 'normal');
    doc.setFontSize(8);
    const rightAlignX = marginLeft + printableWidth - 14;

    if (pdfConfig.showReportingPeriod) {
      doc.text(`Period: ${period}`, rightAlignX, currentY + 22, { align: 'right' });
    }
    if (pdfConfig.showGeneratedDate) {
      doc.text(`Generated: ${dateStr}`, rightAlignX, currentY + 36, { align: 'right' });
    }
    // Keep the header free of hard-coded affiliation and branch-identifier text.

    currentY += 78;

    // Optional Subtitle / Note
    if (reportSubtitle) {
      doc.setTextColor(71, 85, 105);
      doc.setFont(baseFont, 'italic');
      doc.setFontSize(8);
      doc.text(reportSubtitle, marginLeft, currentY);
      currentY += 14;
    }
  }

  // 3. Prepare Table Headers and Column Styles (sanitizing ₹ to Rs. to prevent ¹ in PDF)
  const headHeaders = finalColumns.map((col) => {
    const raw = col.customHeader || col.id;
    return safePdfText(raw.replace(/₹/g, 'Rs.'));
  });
  const mergeRowForPdf = (cells: any[], columns: CustomColumnConfig[]) => {
    const merged: any[] = [];
    for (let index = 0; index < cells.length; index += 1) {
      if (columns[index]?.mergeWithNext && index + 1 < cells.length) {
        const first = cells[index];
        merged.push(typeof first === 'object' && first !== null
          ? { ...first, colSpan: 2 }
          : { content: String(first ?? ''), colSpan: 2 });
        index += 1;
      } else {
        merged.push(cells[index]);
      }
    }
    return merged;
  };
  const headRow = mergeRowForPdf(headHeaders, finalColumns);
  const columnStyles: Record<number, any> = {};

  // Auto-fit calculation: measure header & content lengths, allocate generous weights to Currency & Running Balance
  const widthWeights = finalColumns.map((col, idx) => {
    const headerLen = headHeaders[idx].length;
    let minWeight = Math.max(10, headerLen);
    const isCurrency = col.type === 'currency' || col.numberFormat === 'currency_inr';
    if (isCurrency) {
      minWeight = Math.max(minWeight, 26);
    } else if (col.type === 'date') {
      minWeight = Math.max(minWeight, 13);
    } else if (col.id === 'particulars' || col.id === 'narration' || col.id === 'description') {
      minWeight = Math.max(minWeight, 28);
    } else if (col.id === 'accountHead' || col.id === 'account') {
      minWeight = Math.max(minWeight, 22);
    }
    const userConfigured = Number(col.width) || 0;
    return Math.max(minWeight, userConfigured);
  });
  const totalWidthWeight = widthWeights.reduce((sum, width) => sum + width, 0) || 1;

  finalColumns.forEach((col, idx) => {
    const isCurrency = col.type === 'currency' || col.numberFormat === 'currency_inr';
    columnStyles[idx] = {
      halign: col.align || (isCurrency ? 'right' : 'left'),
      cellWidth: Math.max(isCurrency ? 76 : 24, (printableWidth * widthWeights[idx]) / totalWidthWeight),
      minCellWidth: isCurrency ? 76 : 24,
      overflow: col.wrapText === false ? 'ellipsize' : 'linebreak',
      ...(Number(col.fontSize) > 0 ? { fontSize: Number(col.fontSize) } : {}),
    };
  });

  // Calculate totals and format cell values
  const numericTotals: Record<string, number> = {};
  const bodyRows: any[][] = [];

  exportData.forEach((row) => {
    const rowCells = finalColumns.map((col) => {
      const val = row[col.id];
      if (val === null || val === undefined) return '';

      // Tally for numeric columns
      if (typeof val === 'number') {
        numericTotals[col.id] = (numericTotals[col.id] || 0) + val;
        // Format as Indian Rupee or standard number
        if (col.numberFormat === 'currency_inr' || col.type === 'currency') {
          return `Rs. ${val.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(val) ? 0 : 2, maximumFractionDigits: 2 })}`;
        }
        return val.toLocaleString('en-IN');
      }

      if (typeof val === 'string' && /^-?\d+(\.\d+)?$/.test(val.trim())) {
        const num = parseFloat(val);
        numericTotals[col.id] = (numericTotals[col.id] || 0) + num;
        if (col.numberFormat === 'currency_inr' || col.type === 'currency') {
          return `Rs. ${num.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(num) ? 0 : 2, maximumFractionDigits: 2 })}`;
        }
        return num.toLocaleString('en-IN');
      }

      return safePdfText(String(val).replace(/₹/g, 'Rs.'));
    });
    bodyRows.push(mergeRowForPdf(rowCells, finalColumns));
  });

  // Add Grand Totals Row if enabled
  if (pdfConfig.showGrandTotals && exportData.length > 0) {
    const totalRowCells = finalColumns.map((col, idx) => {
      if (idx === 0) return 'GRAND TOTAL';
      if (numericTotals[col.id] !== undefined) {
        const sum = numericTotals[col.id];
        if (col.numberFormat === 'currency_inr' || col.type === 'currency') {
          return `Rs. ${sum.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(sum) ? 0 : 2, maximumFractionDigits: 2 })}`;
        }
        return sum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }
      return '';
    });

    bodyRows.push(mergeRowForPdf(
      totalRowCells.map((content) => ({
        content,
        styles: {
          fontStyle: 'bold',
          fillColor: [totalsBgRgb[0], totalsBgRgb[1], totalsBgRgb[2]],
          textColor: [totalsTextRgb[0], totalsTextRgb[1], totalsTextRgb[2]],
        },
      })),
      finalColumns
    ));
  }

  // 4. Render Table with autoTable
  (doc as any).autoTable({
    head: [headRow],
    body: bodyRows,
    startY: currentY,
    theme: 'grid',
    showHead: pdfConfig.repeatHeaders ? 'everyPage' : 'firstPage',
    margin: {
      top: marginTop,
      bottom: marginBottom + 30, // leave space for footer & signatories
      left: marginLeft,
      right: marginRight,
    },
    styles: {
      fontSize: finalColumns.length >= 8 && orientation === 'portrait' ? 7 : (pdfConfig.fontSize || 8),
      cellPadding: finalColumns.length >= 8 && orientation === 'portrait' ? 2.5 : 3.5,
      minCellHeight: Math.max(10, Number(pdfConfig.rowHeight) || 16),
      overflow: 'linebreak',
      textColor: [30, 41, 59],
      lineColor: hexToRgb(pdfConfig.tableBorderColor || '#e2e8f0', [226, 232, 240]),
      lineWidth: Math.max(0.1, Number(pdfConfig.tableBorderWidth) || 0.4),
      font: baseFont,
    },
    headStyles: {
      fillColor: hexToRgb(pdfConfig.tableHeaderBgColor || pdfConfig.headerBgColor, headerRgb),
      textColor: hexToRgb(pdfConfig.tableHeaderTextColor || pdfConfig.headerTextColor, headerTextRgb),
      fontStyle: 'bold',
      fontSize: pdfConfig.headerFontSize || 8.5,
      halign: 'center',
    },
    columnStyles,
    alternateRowStyles: pdfConfig.zebraStriping
      ? {
          fillColor: [zebraRgb[0], zebraRgb[1], zebraRgb[2]],
        }
      : undefined,
  });

  // 5. Signatories on final page
  const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 24 : currentY + 50;
  let signatoryY = finalY;

  // If table ran close to bottom, add a new page for signatures
  if (signatoryY > pageHeight - marginBottom - 50) {
    doc.addPage();
    signatoryY = marginTop + 40;
  }

  if (pdfConfig.signatories && pdfConfig.signatories.length > 0) {
    const sigCount = pdfConfig.signatories.length;
    const colWidth = printableWidth / sigCount;

    pdfConfig.signatories.forEach((sig, idx) => {
      const sigX = marginLeft + idx * colWidth + 10;
      const lineLen = colWidth - 25;

      if (sig.showSignatureLine) {
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.8);
        doc.line(sigX, signatoryY + 30, sigX + lineLen, signatoryY + 30);
      }

      doc.setFont(baseFont, 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      doc.text(sig.title, sigX + lineLen / 2, signatoryY + 43, { align: 'center' });

      if (sig.designation) {
        doc.setFont(baseFont, 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(sig.designation, sigX + lineLen / 2, signatoryY + 53, { align: 'center' });
      }

      if (sig.name) {
        doc.setFont(baseFont, 'italic');
        doc.setFontSize(7.5);
        doc.setTextColor(51, 65, 85);
        doc.text(`(${sig.name})`, sigX + lineLen / 2, signatoryY + 63, { align: 'center' });
      }
    });
  }

  // 6. Multi-page Watermark and Footers
  const totalPages = doc.getNumberOfPages();

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);

    // Watermark
    if (pdfConfig.watermarkText) {
      doc.saveGraphicsState();
      doc.setTextColor(203, 213, 225);
      doc.setFont(baseFont, 'bold');
      doc.setFontSize(42);
      // Angle diagonally across center
      doc.text(pdfConfig.watermarkText.replace(/₹/g, 'Rs.'), pageWidth / 2, pageHeight / 2, {
        align: 'center',
        angle: 35,
      });
      doc.restoreGraphicsState();
    }

    // Footers
    if (pdfConfig.showFooter) {
      const footerY = pageHeight - marginBottom + 16;

      // Divider line
      if (pdfConfig.showFooterDivider) {
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.5);
        doc.line(marginLeft, footerY - 8, marginLeft + printableWidth, footerY - 8);
      }

      doc.setFont(baseFont, 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);

      // Left: Confidentiality or School Identity
      const leftNote = (pdfConfig.confidentialityNotice || schoolName).replace(/₹/g, 'Rs.');
      doc.text(leftNote, marginLeft, footerY);

      // Center: Custom footer text if provided
      if (pdfConfig.customFooterText) {
        doc.text(pdfConfig.customFooterText.replace(/₹/g, 'Rs.'), pageWidth / 2, footerY, { align: 'center' });
      }

      // Right: Page numbering
      if (pdfConfig.showPageNumber) {
        let pageStr = `Page ${p} of ${totalPages}`;
        if (pdfConfig.pageNumberFormat === 'X / Y') pageStr = `${p} / ${totalPages}`;
        if (pdfConfig.pageNumberFormat === 'Page X') pageStr = `Page ${p}`;

        doc.text(pageStr, marginLeft + printableWidth, footerY, { align: 'right' });
      }
    }
  }

  return doc;
}

/**
 * Triggers instant download of custom PDF in browser
 */
export async function downloadCustomPdfFile(
  template: ReportCustomizationTemplate,
  reportDef: ReportDefinition,
  data: Array<Record<string, any>>,
  options: CustomPdfExportOptions = {}
): Promise<void> {
  const doc = await generateCustomPdf(template, reportDef, data, options);
  const baseName = (options.filename || `${reportDef.id}_custom_report`).replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${baseName}_${new Date().toISOString().slice(0, 10)}.pdf`;

  doc.save(filename);
}
