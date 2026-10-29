import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { v4 as uuidv4 } from 'uuid';
import { format } from 'date-fns';
import { generateQrDataUrl } from '@/lib/qr-code';
import {
  UniversalReportPayload,
  ReportColumn,
  ReportKpi,
} from './report-types';
import { REPORT_THEME } from './report-styles';
import {
  formatReportCurrency,
  formatReportDate,
  parseNumericValue,
  sanitizeReportFilename,
} from './report-formatters';

/**
 * jsPDF's built-in Helvetica font does not contain Punjabi/other complex-script glyphs.
 * Strip unsupported glyphs before drawing so headings show clean English text rather
 * than replacement characters or random-looking symbols.
 */
function safePdfText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .replace(/[^\\x20-\\x7E]/g, ' ')
    .replace(/[\\t\\r\\n]+/g, ' ')
    .replace(/\\s{2,}/g, ' ')
    .trim();
}

function safePdfCell(value: any): any {
  if (value && typeof value === 'object' && 'content' in value) {
    return { ...value, content: safePdfText(value.content) };
  }
  return typeof value === 'string' ? safePdfText(value) : value;
}

function hexToRgb(hex: string, fallback: [number, number, number] = [30, 58, 138]): [number, number, number] {
  const clean = String(hex || '').replace('#', '').trim();
  const normalized = clean.length === 3 ? clean.split('').map((part) => part + part).join('') : clean;
  const value = Number.parseInt(normalized, 16);
  if (!Number.isFinite(value) || normalized.length !== 6) return fallback;
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export async function buildPdfReport(payload: UniversalReportPayload): Promise<jsPDF> {
  const { metadata, tableData, orientation: explicitOrientation } = payload;
  const custom = metadata.pdfCustomization;

  // Auto-detect orientation: landscape if more than 7 columns or wide headers
  const isWide =
    explicitOrientation === 'landscape' ||
    (!explicitOrientation &&
      (tableData.columns.length > 7 ||
        tableData.columns.some((c) => (c.width || 0) > 25)));

  const orientation = explicitOrientation && explicitOrientation !== 'auto'
    ? explicitOrientation
    : isWide ? 'landscape' : 'portrait';
  const formatSize = String(custom?.paperSize || 'A4').toLowerCase();

  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format: formatSize,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginLeft = Math.max(0, Number(custom?.marginLeft ?? 40));
  const marginRight = Math.max(0, Number(custom?.marginRight ?? 40));
  const marginBottom = Math.max(20, Number(custom?.marginBottom ?? 50));
  const printableWidth = Math.max(80, pageWidth - marginLeft - marginRight);

  // Generate unique document tracking ID
  const docId = metadata.documentRef || uuidv4();
  const dateStr = metadata.generatedDate || format(new Date(), 'dd-MMM-yyyy HH:mm:ss');
  const institutionName = safePdfText(custom?.schoolName || metadata.branchName || REPORT_THEME.institution.fullName);
  const branchName = safePdfText(metadata.branchName || custom?.schoolName || 'School').toUpperCase();

  // 1. Generate QR Code
  let qrDataUrl: string | null = null;
  if (metadata.includeQrCode !== false) {
    try {
      const payloadString =
        metadata.qrPayload ||
        `https://www.sgpcledger.org/verify?id=${docId}&report=${encodeURIComponent(
          metadata.title
        )}&branch=${encodeURIComponent(branchName)}&date=${encodeURIComponent(dateStr)}`;
      qrDataUrl = await generateQrDataUrl(payloadString, 160);
    } catch (e) {
      console.warn('QR Code generation failed for PDF:', e);
    }
  }

  // 2. Draw Institutional Header Banner
  const headerHeight = custom?.showHeader === false ? 0 : 72;
  if (custom?.showHeader !== false) {
    doc.setFillColor(...hexToRgb(custom?.headerBgColor || '#1e3a8a', REPORT_THEME.colors.headerBg));
    doc.rect(0, 0, pageWidth, headerHeight, 'F');
    doc.setFillColor(...hexToRgb(custom?.headerAccentColor || '#f59e0b', REPORT_THEME.colors.goldAccent));
    doc.rect(0, headerHeight, pageWidth, 3.5, 'F');
  }

  // Institution & Header typography
  doc.setTextColor(...hexToRgb(custom?.headerTextColor || '#ffffff', REPORT_THEME.colors.headerText));
  doc.setFontSize(custom?.headerFontSize || 8.5);
  doc.setFont('helvetica', 'bold');
  if (custom?.showHeader !== false) doc.text(institutionName, marginLeft, 20);

  doc.setTextColor(...REPORT_THEME.colors.goldText);
  doc.setFont('helvetica', 'bold');
  // Fit the full school name without colliding with the QR/document metadata.
  let schoolNameFontSize = 14;
  doc.setFontSize(schoolNameFontSize);
  while (doc.getTextWidth(branchName) > pageWidth - 170 && schoolNameFontSize > 8) {
    schoolNameFontSize -= 0.5;
    doc.setFontSize(schoolNameFontSize);
  }
  if (custom?.showHeader !== false) doc.text(branchName, marginLeft, 40);

  doc.setFontSize(8.5);
  doc.setTextColor(...REPORT_THEME.colors.headerSubtitle);
  doc.setFont('helvetica', 'normal');
  const subtext = [
    safePdfText(metadata.title).toUpperCase(),
    custom?.showReportingPeriod === false ? null : metadata.sessionOrPeriod ? `PERIOD: ${safePdfText(metadata.sessionOrPeriod)}` : null,
    metadata.status ? `STATUS: [${safePdfText(metadata.status).toUpperCase()}]` : null,
  ]
    .filter(Boolean)
    .join('  |  ');
  if (custom?.showHeader !== false) {
    const headerLine = safePdfText([custom?.customHeaderText, custom?.address, custom?.phone, custom?.email].filter(Boolean).join(' | '));
    doc.text(subtext, marginLeft, 56);
    if (headerLine) { doc.setFontSize(7.5); doc.text(doc.splitTextToSize(headerLine, printableWidth).slice(0, 2), marginLeft, 67); }
  }

  // Top-right Document Reference & QR Code
  if (qrDataUrl) {
    try {
      doc.addImage(qrDataUrl, 'PNG', pageWidth - 70, 7, 56, 56);
    } catch {}
  }

  doc.setFontSize(6.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`DOC ID: ${docId.substring(0, 18).toUpperCase()}...`, pageWidth - (qrDataUrl ? 80 : 40), 20, {
    align: 'right',
  });
  if (custom?.showGeneratedDate !== false) doc.text(`DATE: ${dateStr}`, pageWidth - (qrDataUrl ? 80 : 40), 32, { align: 'right' });

  // 3. Subheader Title & KPI Cards
  let currentY = Math.max(0, Number(custom?.marginTop) || 0) + headerHeight + 20;

  doc.setTextColor(...REPORT_THEME.colors.textPrimary);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text(safePdfText(metadata.title).toUpperCase(), 40, currentY);

  if (metadata.subtitle) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...REPORT_THEME.colors.textMuted);
    doc.text(safePdfText(metadata.subtitle), 40, currentY + 12);
    currentY += 14;
  }
  currentY += 12;

  // Render KPI highlight blocks if provided
  if (metadata.kpis && metadata.kpis.length > 0) {
    const kpiCount = Math.min(metadata.kpis.length, 5);
    const totalGap = (kpiCount - 1) * 8;
    const availableWidth = pageWidth - 80;
    const cardWidth = (availableWidth - totalGap) / kpiCount;
    const cardHeight = 36;

    metadata.kpis.slice(0, kpiCount).forEach((kpi, idx) => {
      const cardX = 40 + idx * (cardWidth + 8);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(cardX, currentY, cardWidth, cardHeight, 3, 3, 'FD');

      doc.setFontSize(6.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(100, 116, 139);
      doc.text(safePdfText(kpi.label).toUpperCase(), cardX + 6, currentY + 13);

      doc.setFontSize(10.5);
      const colorTuple =
        REPORT_THEME.kpiColors[kpi.color || 'blue'] || REPORT_THEME.kpiColors.blue;
      doc.setTextColor(colorTuple[0], colorTuple[1], colorTuple[2]);
      doc.text(safePdfText(kpi.value), cardX + 6, currentY + 28);
    });

    currentY += cardHeight + 16;
  }

  // 4. Prepare Table Structure
  const headHeaders = tableData.columns.map((c) =>
    safePdfText(c.header.replace(/₹/g, 'Rs.')).toUpperCase()
  );
  const columnStyles: Record<number, any> = {};

  // Normalize configured width weights to the printable page width so wide reports do not clip columns.
  const columnWidthWeights = tableData.columns.map((col) => {
    const isCurrency = col.type === 'currency';
    const minWeight = isCurrency ? 18 : 8;
    return Math.max(minWeight, Number(col.width) || Math.max(minWeight, col.header.replace(/₹/g, 'Rs.').length));
  });
  const totalColumnWidthWeight = columnWidthWeights.reduce((sum, width) => sum + width, 0) || 1;

  tableData.columns.forEach((col, idx) => {
    const align = col.align || (col.type === 'currency' || col.type === 'number' ? 'right' : 'left');
    columnStyles[idx] = {
      halign: align,
      cellWidth: (printableWidth * columnWidthWeights[idx]) / totalColumnWidthWeight,
      overflow: 'linebreak',
    };
  });

  // Transform rows to match columns
  const bodyRows: any[][] = tableData.rows.map((row) => {
    if (Array.isArray(row)) {
      return row.map((cell, cIdx) => {
        const colDef = tableData.columns[cIdx];
        if (colDef?.type === 'currency' && typeof cell === 'number') {
          return formatReportCurrency(cell, true);
        }
        if (colDef?.type === 'date') {
          return formatReportDate(cell);
        }
        return safePdfText(cell !== null && cell !== undefined ? String(cell) : '-');
      });
    }

    return tableData.columns.map((col) => {
      const val = row[col.id];
      if (col.type === 'currency') {
        const num = parseNumericValue(val);
        return formatReportCurrency(num, true);
      }
      if (col.type === 'date') {
        return formatReportDate(val);
      }
      return safePdfText(val !== null && val !== undefined ? String(val) : '-');
    });
  });

  // Add Totals row if provided
  if (tableData.totalsRow) {
    const isArrayTotals = Array.isArray(tableData.totalsRow);
    const totalsObj = isArrayTotals ? null : (tableData.totalsRow as Record<string, any>);
    const totalRowCells = isArrayTotals
      ? (tableData.totalsRow as any[]).map((cell, cIdx) => {
          const colDef = tableData.columns[cIdx];
          if (colDef?.type === 'currency' && typeof cell === 'number') {
            return formatReportCurrency(cell, true);
          }
          return safePdfText(cell !== null && cell !== undefined ? String(cell) : '');
        })
      : tableData.columns.map((col, idx) => {
          if (idx === 0 && (!totalsObj || !totalsObj[col.id])) return 'GRAND TOTAL';
          const val = totalsObj?.[col.id];
          if (val === undefined || val === null || val === '') return '';
          if (col.type === 'currency') return formatReportCurrency(parseNumericValue(val), true);
          return safePdfText(val);
        });

    bodyRows.push(
      totalRowCells.map((content) => ({
        content: safePdfText(content),
        styles: {
          fontStyle: 'bold',
          fillColor: hexToRgb(custom?.totalsBgColor || '#f1f5f9', REPORT_THEME.colors.totalRowBg),
          textColor: hexToRgb(custom?.totalsTextColor || '#0f172a', REPORT_THEME.colors.textPrimary),
        },
      }))
    );
  }

  // Calculate font sizes according to column density
  const colCount = tableData.columns.length;
  const tableFontSize = custom?.fontSize || (colCount > 12 ? 6 : colCount > 8 ? 7 : 8);
  const cellPadding = colCount > 12 ? 2.5 : 3.5;

  // 5. Render autoTable
  (doc as any).autoTable({
    head: [headHeaders],
    body: bodyRows,
    startY: currentY,
    theme: 'grid',
    styles: {
      fontSize: tableFontSize,
      cellPadding,
      minCellHeight: Math.max(8, Number(custom?.rowHeight) || 14),
      overflow: 'linebreak',
      valign: 'middle',
      textColor: REPORT_THEME.colors.textPrimary,
      lineColor: hexToRgb(custom?.tableBorderColor || '#cbd5e1', REPORT_THEME.colors.rowBorder),
      lineWidth: Math.max(0.1, Number(custom?.tableBorderWidth) || 0.35),
      font: 'helvetica',
    },
    headStyles: {
      fillColor: hexToRgb(custom?.tableHeaderBgColor || '#1e3a8a', REPORT_THEME.colors.headerBg),
      textColor: hexToRgb(custom?.tableHeaderTextColor || '#ffffff', [255, 255, 255]),
      fontStyle: 'bold',
      fontSize: tableFontSize,
      halign: 'center',
    },
    columnStyles,
    ...(custom?.zebraStriping === false ? {} : { alternateRowStyles: { fillColor: hexToRgb(custom?.zebraColor || '#f8fafc', REPORT_THEME.colors.rowAlternate) } }),
    margin: { left: marginLeft, right: marginRight, bottom: marginBottom },
    didDrawPage: (data: any) => {
      // Watermark if status is Draft or Unverified
      const watermark =
        safePdfText(metadata.watermarkText) ||
        (metadata.status?.toLowerCase().includes('draft')
          ? 'DRAFT - PRELIMINARY ESTIMATE'
          : metadata.status?.toLowerCase().includes('pending')
          ? 'PENDING VERIFICATION'
          : '');

      if (watermark) {
        doc.saveGraphicsState();
        doc.setFontSize(32);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(240, 240, 246);
        try {
          doc.text(safePdfText(watermark), pageWidth / 2, pageHeight / 2, {
            align: 'center',
            angle: 25,
          });
        } catch {
          doc.text(watermark, pageWidth / 2, pageHeight / 2, { align: 'center' });
        }
        doc.restoreGraphicsState();
      }

      // Footer: Page Number & Verification Stamp
      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'normal');
      if (custom?.showFooter !== false) {
        doc.setTextColor(...hexToRgb(custom?.tableBorderColor || '#94a3b8', [148, 163, 184]));
        const footerText = [custom?.customFooterText, custom?.confidentialityNotice].filter(Boolean).join(' | ');
        if (footerText) doc.text(doc.splitTextToSize(safePdfText(footerText), printableWidth).slice(0, 1), marginLeft, pageHeight - 20);
        if (custom?.showPageNumber !== false) {
          const pageLabel = custom?.pageNumberFormat === 'X / Y' ? `${data.pageNumber} / ${doc.getNumberOfPages()}` : custom?.pageNumberFormat === 'Page X' ? `Page ${data.pageNumber}` : `Page ${data.pageNumber} of ${doc.getNumberOfPages()}`;
          doc.text(pageLabel, pageWidth - marginRight, pageHeight - 20, { align: 'right' });
        }
      }
    },
  });

  // 6. Signatories Block on Final Page
  const finalY = (doc as any).lastAutoTable.finalY + 28;
  const signatories = metadata.signatories || REPORT_THEME.defaultSignatories;

  if (finalY < pageHeight - 55 && signatories.length > 0) {
    const sigCount = signatories.length;
    const availableSigWidth = pageWidth - 80;
    const sigColWidth = availableSigWidth / sigCount;

    signatories.forEach((sig, idx) => {
      const sigX = 40 + idx * sigColWidth;
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.5);
      doc.line(sigX + 10, finalY + 16, sigX + sigColWidth - 10, finalY + 16);

      doc.setFontSize(7.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(safePdfText(sig.title), sigX + sigColWidth / 2, finalY + 28, { align: 'center' });

      if (sig.name) {
        doc.setFontSize(7);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 116, 139);
        doc.text(safePdfText(sig.name), sigX + sigColWidth / 2, finalY + 38, { align: 'center' });
      }
    });
  }

  return doc;
}

/**
 * Convenience helper to build and immediately trigger download of PDF
 */
export async function downloadPdfReport(payload: UniversalReportPayload): Promise<void> {
  const doc = await buildPdfReport(payload);
  const safeName = sanitizeReportFilename(payload.filename, 'pdf');
  doc.save(safeName);
}
