import jsPDF from 'jspdf';
import 'jspdf-autotable';
import { v4 as uuidv4 } from 'uuid';
import { format } from 'date-fns';
import { generateQrDataUrl } from '@/lib/qr-code';
import { ensureGurmukhiPdfFonts, getGurmukhiFontName } from '@/lib/pdf-gurmukhi-fonts';
import {
  UniversalReportPayload,
  ReportColumn,
  ReportKpi,
} from './report-types';
import { REPORT_THEME } from './report-styles';
import {
  formatReportCurrency,
  formatReportDate,
  sanitizeReportFilename,
} from './report-formatters';

/**
 * jsPDF's built-in Helvetica font does not contain Punjabi/other complex-script glyphs.
 * Strip unsupported glyphs before drawing so headings show clean English text rather
 * than replacement characters or random-looking symbols.
 */
function sanitizePdfText(value: unknown, allowGurmukhi: boolean): string {
  const str = String(value ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/[’‘]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');

  if (allowGurmukhi) {
    return str
      .replace(/[^\x20-\x7E\u0A00-\u0A7F]/g, ' ')
      .replace(/[\t\r\n]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  return str
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/[\t\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function hexToRgb(hex: string, fallback: [number, number, number] = [30, 58, 138]): [number, number, number] {
  const clean = String(hex || '').replace('#', '').trim();
  const normalized = clean.length === 3 ? clean.split('').map((part) => part + part).join('') : clean;
  const value = Number.parseInt(normalized, 16);
  if (!Number.isFinite(value) || normalized.length !== 6) return fallback;
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export interface PdfReportBuildOptions {
  /** A print layout cannot establish a new verification record. */
  authorizedQrOnly?: boolean;
  warnings?: string[];
}

export async function buildPdfReport(payload: UniversalReportPayload, options: PdfReportBuildOptions = {}): Promise<jsPDF> {
  const custom = payload.metadata.pdfCustomization;
  const customScale = Math.min(2, Math.max(0.25, (Number(custom?.scalePercent) || 100) / 100));
  const initialScale = custom?.scaleMode === 'custom' ? customScale : 1;
  const doc = await renderPdfReport(payload, options, initialScale);
  if (custom?.scaleMode !== 'fit_page' || doc.getNumberOfPages() === 1) return doc;

  // Keep page geometry and margins unchanged and reduce table density to fit.
  for (const scale of [0.75, 0.5, 0.35]) {
    const attemptWarnings: string[] = [];
    const fitted = await renderPdfReport(payload, { ...options, warnings: attemptWarnings }, scale);
    if (fitted.getNumberOfPages() === 1) {
      options.warnings?.push(...attemptWarnings);
      return fitted;
    }
  }
  options.warnings?.push('This report needs more than one page at the minimum readable scale.');
  return doc;
}

async function loadReportLogo(url: string): Promise<string | Uint8Array | undefined> {
  if (/^data:image\/(?:png|jpeg);base64,/i.test(url) && url.length < 2_000_000) return url;
  if (typeof window === 'undefined') return;
  const source = new URL(url, window.location.href);
  if (!['http:', 'https:'].includes(source.protocol)) return;
  const response = await fetch(source, {
    credentials: 'same-origin',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok || !/^image\/(?:png|jpeg)(?:;|$)/i.test(response.headers.get('content-type') || '')) return;
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength < 2_000_000) return bytes;
}

async function renderPdfReport(
  payload: UniversalReportPayload,
  options: PdfReportBuildOptions,
  scale: number,
): Promise<jsPDF> {
  const { metadata, tableData, orientation: explicitOrientation } = payload;
  const custom = metadata.pdfCustomization;

  const isTallyLayout = Boolean(
    metadata.isTallyLayout ||
    custom?.isTallyLayout ||
    custom?.useTallyFormat ||
    metadata.reportTemplateId?.startsWith('accounting_') ||
    metadata.category?.toLowerCase().includes('accounting') ||
    metadata.category?.toLowerCase().includes('ledger') ||
    metadata.category?.toLowerCase().includes('financial') ||
    metadata.title?.toLowerCase().includes('trial balance') ||
    metadata.title?.toLowerCase().includes('balance sheet') ||
    metadata.title?.toLowerCase().includes('general ledger') ||
    metadata.title?.toLowerCase().includes('day book') ||
    metadata.title?.toLowerCase().includes('cash book') ||
    metadata.title?.toLowerCase().includes('profit & loss') ||
    metadata.title?.toLowerCase().includes('income and expenditure')
  );

  // Auto-detect orientation: landscape if more than 7 columns or wide headers
  const isWide =
    explicitOrientation === 'landscape' ||
    ((!explicitOrientation || explicitOrientation === 'auto') &&
      (tableData.columns.length > 7 ||
        tableData.columns.some((c) => (c.width || 0) > 25)));

  const orientation = explicitOrientation && explicitOrientation !== 'auto'
    ? explicitOrientation
    : isWide ? 'landscape' : 'portrait';
  const mmToPoints = (mm: number) => (72 / 25.4) * mm;
  const customDimension = (value: number | undefined, fallback: number) =>
    mmToPoints(Math.min(1000, Math.max(40, Number(value) || fallback)));
  const formatSize = custom?.paperSize === 'Custom'
    ? [customDimension(custom.customWidthMm, 210), customDimension(custom.customHeightMm, 297)]
    : String(custom?.paperSize || 'A4').toLowerCase();

  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format: formatSize,
    putOnlyUsedFonts: true,
    compress: true,
  });

  const selectedFont = custom?.fontFamily;
  const feeLayout = metadata.category === 'Fee Collection & Audit';
  const containsPunjabi = /[\u0A00-\u0A7F]/.test(JSON.stringify([metadata.title, metadata.branchName, tableData.columns, tableData.rows]));
  const hasGurmukhi = (!selectedFont || selectedFont === 'gurmukhi' || (feeLayout && containsPunjabi)) && await ensureGurmukhiPdfFonts(doc);
  if (feeLayout && containsPunjabi && !hasGurmukhi) throw new Error('Punjabi report font could not be loaded; export stopped to avoid missing names and labels.');
  const baseFont = hasGurmukhi ? getGurmukhiFontName(doc) : selectedFont === 'gurmukhi' ? 'helvetica' : selectedFont || 'helvetica';
  const safePdfText = (value: unknown, allowGurmukhi = hasGurmukhi) => sanitizePdfText(value, allowGurmukhi);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginLeft = Math.max(0, Number(custom?.marginLeft ?? 40));
  const marginRight = Math.max(0, Number(custom?.marginRight ?? 40));
  const requestedBottom = Math.max(0, Number(custom?.marginBottom ?? 50));
  const marginBottom = Math.max(custom?.showFooter === false ? 0 : 26, requestedBottom);
  const marginTop = Math.max(0, Number(custom?.marginTop ?? 20));
  const printableWidth = pageWidth - marginLeft - marginRight;
  if (!Number.isFinite(printableWidth + marginBottom + marginTop) ||
      printableWidth < 40 || pageHeight - marginTop - marginBottom < 40) {
    throw new Error('The page margins leave too little printable space.');
  }

  // Generate unique document tracking ID
  const docId = metadata.documentRef || uuidv4();
  const dateStr = metadata.generatedDate || format(new Date(), 'dd-MMM-yyyy HH:mm:ss');
  const institutionName = safePdfText(custom?.schoolName || metadata.branchName || REPORT_THEME.institution.fullName, hasGurmukhi);
  const branchName = safePdfText(metadata.branchName || custom?.schoolName || 'School', hasGurmukhi).toUpperCase();

  // 1. Generate QR Code
  let qrDataUrl: string | null = null;
  if (metadata.includeQrCode !== false && custom?.qrCodeEnabled !== false &&
      (!options.authorizedQrOnly || Boolean(metadata.qrPayload))) {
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

  // Reserve a small, stable corner for verification. The QR is deliberately
  // rendered smaller than its source bitmap so it cannot cover report text.
  const qrBoxSize = isTallyLayout ? 28 : 36;
  const qrReservedWidth = qrDataUrl ? qrBoxSize + 10 : 0;
  let logo: Awaited<ReturnType<typeof loadReportLogo>>;
  if (custom?.showHeader !== false && custom?.showLogo !== false && custom?.logoUrl) {
    try {
      logo = await loadReportLogo(custom.logoUrl);
    } catch {
      options.warnings?.push('The institution logo could not be loaded.');
    }
  }

  // 2. Draw Header (Tally Layout or Modern Institutional Banner)
  let currentY = marginTop;

  if (isTallyLayout && custom?.showHeader !== false) {
    // ----------------------------------------------------
    // AUTHENTIC TALLY ACCOUNTING REPORT HEADER
    // ----------------------------------------------------
    // Company / Institution Name (Centered, Bold Uppercase)
    doc.setFont(baseFont, 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    const institutionLines = doc.splitTextToSize(institutionName.toUpperCase(), Math.max(30, printableWidth - 2 * qrReservedWidth));
    doc.text(institutionLines, pageWidth / 2, currentY + 10, { align: 'center' });
    currentY += 13 + institutionLines.length * 14;

    // Sub-title / Branch Location (Centered)
    const branchLine = [
      branchName && branchName !== institutionName ? branchName : null,
      custom?.address || metadata.branchAddress,
      metadata.branchCode ? `Code: ${metadata.branchCode}` : null,
      metadata.branchPhone,
      metadata.branchEmail,
    ].filter(Boolean).join(' · ');
    if (branchLine) {
      doc.setFont(baseFont, 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const lines = doc.splitTextToSize(safePdfText(branchLine), Math.max(30, printableWidth - 2 * qrReservedWidth));
      doc.text(lines, pageWidth / 2, currentY, { align: 'center' });
      currentY += lines.length * 11;
    }

    // Report Title (Centered, Bold Uppercase)
    doc.setFont(baseFont, 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    const reportLines = doc.splitTextToSize(safePdfText(metadata.title).toUpperCase(), printableWidth);
    doc.text(reportLines, pageWidth / 2, currentY, { align: 'center' });
    currentY += reportLines.length * 13;

    // Period / Date Range (Centered, Italic/Normal)
    const periodText = custom?.showReportingPeriod === false ? '' : metadata.sessionOrPeriod || metadata.dateRange || dateStr;
    doc.setFont(baseFont, 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    if (periodText) {
      doc.text(doc.splitTextToSize(safePdfText(`For ${periodText}`), printableWidth).slice(0, 1), pageWidth / 2, currentY, { align: 'center' });
      currentY += 10;
    }

    if (metadata.subtitle) {
      doc.setFont(baseFont, 'normal'); doc.setFontSize(8);
      const noteLines = doc.splitTextToSize(safePdfText(metadata.subtitle), printableWidth);
      doc.text(noteLines, marginLeft, currentY); currentY += noteLines.length * 10 + 6;
    }

    // Top-right compact QR Code & Document Reference
    if (qrDataUrl) {
      try {
        doc.addImage(qrDataUrl, 'PNG', pageWidth - marginRight - qrBoxSize, marginTop + 4, qrBoxSize, qrBoxSize);
      } catch {}
    }
    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    if (qrDataUrl) doc.text(`DOC: ${docId.substring(0, 14).toUpperCase()}`, pageWidth - marginRight, marginTop + 42, { align: 'right' });

    // Signature Tally Double Horizontal Line across width
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(1.0);
    doc.line(marginLeft, currentY, pageWidth - marginRight, currentY);
    doc.setLineWidth(0.4);
    doc.line(marginLeft, currentY + 2.5, pageWidth - marginRight, currentY + 2.5);
    currentY += 8;
  } else if (!isTallyLayout) {
    // ----------------------------------------------------
    // MODERN INSTITUTIONAL BANNER HEADER
    // ----------------------------------------------------
    const headerHeight = custom?.showHeader === false ? 0 : 72;
    if (custom?.showHeader !== false) {
      doc.setFillColor(...hexToRgb(custom?.headerBgColor || '#1e3a8a', REPORT_THEME.colors.headerBg));
      doc.rect(marginLeft, marginTop, printableWidth, headerHeight, 'F');
      doc.setFillColor(...hexToRgb(custom?.headerAccentColor || '#f59e0b', REPORT_THEME.colors.goldAccent));
      doc.rect(marginLeft, marginTop + headerHeight, printableWidth, 3.5, 'F');
    }

    doc.setTextColor(...hexToRgb(custom?.headerTextColor || '#ffffff', REPORT_THEME.colors.headerText));
    doc.setFontSize(custom?.headerFontSize || 8.5);
    doc.setFont(baseFont, 'bold');
    const bannerInset = 8;
    const bannerWidth = Math.max(20, printableWidth - qrReservedWidth - bannerInset * 2);
    if (custom?.showHeader !== false) doc.text(doc.splitTextToSize(institutionName, bannerWidth).slice(0, 1), marginLeft + bannerInset, marginTop + 15);

    doc.setTextColor(...REPORT_THEME.colors.goldText);
    doc.setFont(baseFont, 'bold');
    let schoolNameFontSize = 14;
    doc.setFontSize(schoolNameFontSize);
    while (doc.getTextWidth(branchName) > bannerWidth && schoolNameFontSize > 8) {
      schoolNameFontSize -= 0.5;
      doc.setFontSize(schoolNameFontSize);
    }
    if (custom?.showHeader !== false) doc.text(doc.splitTextToSize(branchName, bannerWidth).slice(0, 1), marginLeft + bannerInset, marginTop + 33);

    doc.setFontSize(8.5);
    doc.setTextColor(...REPORT_THEME.colors.headerSubtitle);
    doc.setFont(baseFont, 'normal');
    const subtext = [
      safePdfText(metadata.title).toUpperCase(),
      custom?.showReportingPeriod === false ? null : metadata.sessionOrPeriod ? `PERIOD: ${safePdfText(metadata.sessionOrPeriod)}` : null,
      metadata.status ? `STATUS: [${safePdfText(metadata.status).toUpperCase()}]` : null,
    ].filter(Boolean).join('  |  ');
    if (custom?.showHeader !== false) {
      const headerLine = safePdfText([custom?.customHeaderText, custom?.address, custom?.phone, custom?.email].filter(Boolean).join(' | '));
      doc.text(doc.splitTextToSize(subtext, bannerWidth).slice(0, 1), marginLeft + bannerInset, marginTop + 48);
      if (headerLine) { doc.setFontSize(7.5); doc.text(doc.splitTextToSize(headerLine, bannerWidth).slice(0, 1), marginLeft + bannerInset, marginTop + 60); }
    }

    if (qrDataUrl && custom?.showHeader !== false) {
      try {
        doc.addImage(qrDataUrl, 'PNG', pageWidth - marginRight - qrBoxSize - bannerInset, marginTop + 8, qrBoxSize, qrBoxSize);
      } catch {}
    }

    doc.setFontSize(6.5);
    doc.setTextColor(203, 213, 225);
    if (qrDataUrl && custom?.showHeader !== false) {
      doc.text(`DOC ID: ${docId.substring(0, 12).toUpperCase()}`, pageWidth - marginRight - bannerInset, marginTop + 56, { align: 'right' });
    }

    currentY = marginTop + headerHeight + 20;

    doc.setTextColor(...REPORT_THEME.colors.textPrimary);
    doc.setFontSize(12);
    doc.setFont(baseFont, 'bold');
    const title = doc.splitTextToSize(safePdfText(metadata.title, hasGurmukhi).toUpperCase(), printableWidth);
    doc.text(title, marginLeft, currentY);
    currentY += Math.max(0, title.length - 1) * 14;

    if (metadata.subtitle) {
      doc.setFontSize(8);
      doc.setFont(baseFont, 'normal');
      doc.setTextColor(...REPORT_THEME.colors.textMuted);
      const subtitle = doc.splitTextToSize(safePdfText(metadata.subtitle, hasGurmukhi), printableWidth);
      doc.text(subtitle, marginLeft, currentY + 12);
      currentY += 14 + Math.max(0, subtitle.length - 1) * 10;
    }
    currentY += 12;

    if (metadata.kpis && metadata.kpis.length > 0) {
      const kpiCount = Math.min(metadata.kpis.length, 5);
      const totalGap = (kpiCount - 1) * 8;
      const availableWidth = printableWidth;
      const cardWidth = (availableWidth - totalGap) / kpiCount;
      const cardHeight = 36;

      metadata.kpis.slice(0, kpiCount).forEach((kpi, idx) => {
        const cardX = marginLeft + idx * (cardWidth + 8);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(cardX, currentY, cardWidth, cardHeight, 3, 3, 'FD');

        doc.setFontSize(6.5);
        doc.setFont(baseFont, 'bold');
        doc.setTextColor(100, 116, 139);
        doc.text(doc.splitTextToSize(safePdfText(kpi.label).toUpperCase(), Math.max(10, cardWidth - 12)).slice(0, 1), cardX + 6, currentY + 13);

        doc.setFontSize(10.5);
        const colorTuple = REPORT_THEME.kpiColors[kpi.color || 'blue'] || REPORT_THEME.kpiColors.blue;
        doc.setTextColor(colorTuple[0], colorTuple[1], colorTuple[2]);
        const kpiDisplay = kpi.rawNumber !== undefined && typeof kpi.rawNumber === 'number'
          ? formatReportCurrency(kpi.rawNumber, true)
          : String(kpi.value).replace(/₹/g, 'Rs.');
        const display = safePdfText(kpiDisplay);
        let valueFont = 10.5;
        while (doc.getTextWidth(display) > cardWidth - 12 && valueFont > 6) { valueFont -= 0.5; doc.setFontSize(valueFont); }
        doc.text(doc.splitTextToSize(display, Math.max(10, cardWidth - 12)), cardX + 6, currentY + 26);
      });

      currentY += cardHeight + 16;
    }
  }

  if (logo) {
    try {
      const image = doc.getImageProperties(logo);
      const width = Math.min(24, 24 * image.width / image.height);
      const height = Math.min(24, 24 * image.height / image.width);
      const x = isTallyLayout ? marginLeft : pageWidth - marginRight - qrReservedWidth - width;
      const y = isTallyLayout ? marginTop + 2 : marginTop + 8;
      doc.addImage(logo, x, y, width, height);
    } catch {
      options.warnings?.push('The institution logo could not be rendered.');
    }
  }
  if (currentY + marginBottom + 20 > pageHeight) {
    options.warnings?.push('The header takes up the first page. The table continues on following pages.');
  }

  // 4. Prepare Table Structure
  const headHeaders = tableData.columns.map((c) =>
    safePdfText(c.header.replace(/₹/g, 'Rs.')).toUpperCase()
  );
  const columnStyles: Record<number, any> = {};

  // Normalize configured width weights to the printable page width so wide reports do not clip columns.
  const columnWidthWeights = tableData.columns.map((col) => {
    const isCurrency = col.type === 'currency';
    const minWeight = isCurrency ? 22 : 8;
    return Number(col.width) > 0 ? Number(col.width) : Math.max(minWeight, col.header.replace(/₹/g, 'Rs.').length);
  });
  const totalColumnWidthWeight = columnWidthWeights.reduce((sum, width) => sum + width, 0) || 1;

  const widthScale = custom?.scaleMode === 'custom' ? scale : 1;
  const minFeeWidth = (col: ReportColumn) => col.type === 'currency' ? 85 : col.type === 'number' || col.type === 'percentage' ? 53 : col.identity ? 85 : 70;
  const feeContinuation = feeLayout && tableData.columns.reduce((sum, col) => sum + minFeeWidth(col), 0) > printableWidth;
  const identityIndex = Math.max(0, tableData.columns.findIndex(col => col.identity));
  tableData.columns.forEach((col, idx) => {
    const align = col.align || (col.type === 'currency' || col.type === 'number' || col.type === 'percentage' ? 'right' : 'left');
    const isCurrency = col.type === 'currency';
    const proportionalWidth = (printableWidth * widthScale * columnWidthWeights[idx]) / totalColumnWidthWeight;
    const computedCellWidth = Math.min(printableWidth, feeContinuation ? Math.max(minFeeWidth(col), proportionalWidth) : proportionalWidth);
    const colStyle: any = {
      halign: align === 'justified' ? 'justify' : align,
      cellWidth: computedCellWidth,
      minCellWidth: isCurrency ? 68 : 22,
      overflow: !feeLayout && custom?.textWrap === false ? 'ellipsize' : 'linebreak',
    };
    if (tableData.columns.length >= 8) {
      colStyle.minCellWidth = Math.min(computedCellWidth, colStyle.minCellWidth);
    }
    columnStyles[idx] = colStyle;
  });

  // Both arrays and object rows use the exact column contract. Missing and
  // malformed numeric values stay visibly absent; a recorded zero stays zero.
  const formatCell = (value: unknown, col: ReportColumn, blank = '-'): string => {
    if (value === null || value === undefined || (typeof value === 'string' && (!value.trim() || /^[-—–]$/.test(value.trim())))) return blank;
    if (col.type === 'currency' || col.type === 'number' || col.type === 'percentage') {
      const cleaned = typeof value === 'number' ? String(value) : String(value).trim().replace(/^(?:₹|INR|Rs\.?)\s*/i, '').replace(/,/g, '').replace(/%$/, '').replace(/^\((.+)\)$/, '-$1');
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned) || !Number.isFinite(Number(cleaned))) {
        // Keep explicit textual totals labels for generic report exporters.
        return safePdfText(value) || blank;
      }
      const number = Number(cleaned);
      if (col.type === 'currency') return formatReportCurrency(number, true);
      return col.type === 'percentage' ? `${number}%` : String(number);
    }
    if (col.type === 'date') return formatReportDate(value);
    return safePdfText(value) || blank;
  };
  const bodyRows: any[][] = tableData.rows.map(row => tableData.columns.map((col, idx) => formatCell(Array.isArray(row) ? row[idx] : row[col.id], col)));
  if (bodyRows.length === 0 && tableData.columns.length) {
    bodyRows.push([{ content: 'No matching source records', colSpan: tableData.columns.length, styles: { halign: 'center', textColor: [100, 116, 139], fontStyle: 'italic' } }]);
  }

  // Add Totals row if provided
  if (tableData.totalsRow) {
    const totalRowCells = tableData.columns.map((col, idx) => {
      const totals = tableData.totalsRow!;
      const value = Array.isArray(totals) ? totals[idx] : totals[col.id];
      if (idx === 0 && (value === undefined || value === null || value === '')) return 'GRAND TOTAL';
      return formatCell(value, col, '');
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
  const defaultTableFontSize = feeLayout ? 9 : colCount >= 8 && orientation === 'portrait' ? 7 : (colCount > 12 ? 6 : 8);
  const tableFontSize = Math.max(feeLayout ? 8 : 4, (custom?.fontSize || defaultTableFontSize) * scale);
  const cellPadding = (colCount >= 8 && orientation === 'portrait' ? 2.5 : 3.5) * scale;
  let contentClips = false;
  const tableOptions = {
    head: [headHeaders],
    theme: isTallyLayout ? 'plain' : 'grid',
    styles: {
      fontSize: tableFontSize,
      cellPadding,
      minCellHeight: Math.max(5, (Number(custom?.rowHeight) || (isTallyLayout ? 13 : 14)) * scale),
      overflow: 'linebreak',
      valign: 'middle',
      fontStyle: custom?.fontWeight || 'normal',
      textColor: hexToRgb(custom?.fontColor || '#0f172a', REPORT_THEME.colors.textPrimary),
      lineColor: hexToRgb(custom?.tableBorderColor || '#cbd5e1', REPORT_THEME.colors.rowBorder),
      lineWidth: Math.max(0, Number(custom?.tableBorderWidth ?? 0.35)),
      font: baseFont,
    },
    headStyles: isTallyLayout ? {
      fillColor: [248, 250, 252],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: tableFontSize,
      halign: 'center',
      lineColor: [15, 23, 42],
      lineWidth: 0.75,
    } : {
      fillColor: hexToRgb(custom?.tableHeaderBgColor || '#1e3a8a', REPORT_THEME.colors.headerBg),
      textColor: hexToRgb(custom?.tableHeaderTextColor || '#ffffff', [255, 255, 255]),
      fontStyle: 'bold',
      fontSize: tableFontSize,
      halign: 'center',
    },
    columnStyles,
    alternateRowStyles: isTallyLayout
      ? { fillColor: [255, 255, 255] }
      : (custom?.zebraStriping === false ? {} : { fillColor: hexToRgb(custom?.zebraColor || '#f8fafc', REPORT_THEME.colors.rowAlternate) }),
    margin: { top: marginTop, left: marginLeft, right: marginRight, bottom: marginBottom },
    showHead: custom?.repeatHeaders === false ? 'firstPage' : 'everyPage',
    horizontalPageBreak: widthScale > 1 || feeContinuation,
    ...(feeContinuation ? { horizontalPageBreakRepeat: identityIndex } : {}),
    rowPageBreak: 'avoid',
    didDrawCell: (data: any) => {
      const { x, y, width, height } = data.cell;
      if (x + width > pageWidth - marginRight + 0.5 || y + height > pageHeight - marginBottom + 0.5 ||
          (custom?.textWrap === false && data.cell.text?.some((line: string) => line.endsWith('...')))) {
        contentClips = true;
      }
      if (isTallyLayout) {
        // Tally header top and bottom lines
        if (data.section === 'head') {
          doc.saveGraphicsState();
          doc.setDrawColor(15, 23, 42);
          doc.setLineWidth(0.75);
          doc.line(data.cell.x, data.cell.y, data.cell.x + data.cell.width, data.cell.y);
          doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height);
          doc.restoreGraphicsState();
        }

        // Tally signature double underline on the Grand Totals row
        if (data.section === 'body' && Array.isArray(data.cell.raw?.styles?.fillColor) && tableData.totalsRow) {
          doc.saveGraphicsState();
          doc.setDrawColor(15, 23, 42);
          // Single line above totals
          doc.setLineWidth(0.75);
          doc.line(data.cell.x, data.cell.y, data.cell.x + data.cell.width, data.cell.y);
          // Double underline below totals
          doc.setLineWidth(0.75);
          doc.line(data.cell.x, data.cell.y + data.cell.height - 1.5, data.cell.x + data.cell.width, data.cell.y + data.cell.height - 1.5);
          doc.setLineWidth(0.4);
          doc.line(data.cell.x, data.cell.y + data.cell.height + 0.8, data.cell.x + data.cell.width, data.cell.y + data.cell.height + 0.8);
          doc.restoreGraphicsState();
        }
      }
    },
  };

  // A break number is the report data row (1-based) that starts the next page.
  const breaks = [...new Set(custom?.manualPageBreaks?.filter((row) => Number.isInteger(row) && row > 1 && row <= tableData.rows.length) || [])]
    .sort((a, b) => a - b);
  const starts = [0, ...breaks.map((row) => row - 1)];
  for (let index = 0; index < starts.length; index += 1) {
    if (index > 0) doc.addPage(formatSize, orientation);
    (doc as any).autoTable({
      ...tableOptions,
      startY: index === 0 ? currentY : marginTop,
      showHead: index > 0 && custom?.repeatHeaders === false ? 'never' : tableOptions.showHead,
      body: bodyRows.slice(starts[index], starts[index + 1]),
    });
  }
  if (contentClips) options.warnings?.push('Some cells extend outside the print area or are shortened. Adjust column widths, wrapping, or scaling.');
  if (widthScale > 1 || feeContinuation) options.warnings?.push('Wide tables continue across pages with a repeated identity column.');

  // 6. Signatories Block on Final Page
  const signatories = metadata.signatories || REPORT_THEME.defaultSignatories;
  let finalY = ((doc as any).lastAutoTable?.finalY ?? currentY) + 12;
  const stampText = safePdfText(custom?.stampText);
  const stampHeight = stampText ? 24 : 0;
  const signatoryHeight = signatories.length ? 44 : 0;
  if (finalY + stampHeight + signatoryHeight > pageHeight - marginBottom && (stampHeight || signatoryHeight)) {
    doc.addPage(formatSize, orientation);
    finalY = marginTop;
  }
  if (signatories.length > 0) {
    const signatureY = custom?.stampPosition === 'top-right' ? finalY + stampHeight : finalY;
    const sigCount = signatories.length;
    const availableSigWidth = printableWidth;
    const sigColWidth = availableSigWidth / sigCount;

    signatories.forEach((sig, idx) => {
      const sigX = marginLeft + idx * sigColWidth;
      const inset = Math.min(10, sigColWidth / 8);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.5);
      doc.line(sigX + inset, signatureY + 16, sigX + sigColWidth - inset, signatureY + 16);

      doc.setFontSize(7.5);
      doc.setFont(baseFont, 'bold');
      doc.setTextColor(71, 85, 105);
      doc.text(doc.splitTextToSize(safePdfText(sig.title), sigColWidth - inset * 2).slice(0, 1), sigX + sigColWidth / 2, signatureY + 28, { align: 'center' });

      if (sig.name) {
        doc.setFontSize(7);
        doc.setFont(baseFont, 'normal');
        doc.setTextColor(100, 116, 139);
        doc.text(doc.splitTextToSize(safePdfText(sig.name), sigColWidth - inset * 2).slice(0, 1), sigX + sigColWidth / 2, signatureY + 38, { align: 'center' });
      }
    });
  }
  if (stampText) {
    const width = Math.min(126, printableWidth);
    const x = custom?.stampPosition === 'bottom-left' ? marginLeft : pageWidth - marginRight - width;
    const y = custom?.stampPosition === 'top-right' ? finalY : finalY + signatoryHeight;
    doc.setFont(baseFont, 'bold');
    doc.setFontSize(8);
    doc.setDrawColor(100, 116, 139);
    doc.setTextColor(71, 85, 105);
    doc.rect(x, y, width, 18);
    doc.text(doc.splitTextToSize(stampText, width - 6).slice(0, 1), x + width / 2, y + 12, { align: 'center' });
  }

  const pageCount = doc.getNumberOfPages();
  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    doc.setPage(pageNumber);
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
      doc.setFont(baseFont, 'bold');
      const opacity = Math.max(0, Math.min(1, Number(custom?.watermarkOpacity ?? 0.1)));
      doc.setGState(doc.GState({ opacity }));
      doc.setTextColor(90, 90, 115);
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
    if (custom?.showFooter !== false) {
      const footerY = pageHeight - Math.max(12, requestedBottom - 16);
      const pages = custom?.pageNumberFormat === 'X / Y' ? `${pageNumber} / ${pageCount}`
        : custom?.pageNumberFormat === 'Page X' ? `Page ${pageNumber}`
          : `Page ${pageNumber} of ${pageCount}`;
      const showPages = custom?.showPageNumber !== false;
      doc.setFontSize(isTallyLayout ? 7 : 7.5);
      doc.setFont(baseFont, 'normal');
      doc.setTextColor(...hexToRgb(custom?.footerTextColor || '#64748b', [100, 116, 139]));
      if (isTallyLayout) {
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.5);
        doc.line(marginLeft, footerY - 10, pageWidth - marginRight, footerY - 10);
      }
      const dateFooter = custom?.showGeneratedDate === false ? '' : `Generated: ${dateStr}`;
      const footerText = [custom?.customFooterText, custom?.confidentialityNotice,
          isTallyLayout ? 'SGPC Directorate of Education (TallyPrime Compatible Format)' : '', dateFooter].filter(Boolean).join(' | ');
      const footerWidth = Math.max(10, printableWidth - (showPages ? doc.getTextWidth(pages) + 8 : 0));
      if (footerText) doc.text(doc.splitTextToSize(safePdfText(footerText), footerWidth).slice(0, 1), marginLeft, footerY);
      if (showPages) doc.text(pages, pageWidth - marginRight, footerY, { align: 'right' });
    }
  }

  return doc;
}

/**
 * Builds and returns raw PDF bytes for live interactive PDF preview & pdf-lib editing.
 */
export async function buildPdfReportBytes(payload: UniversalReportPayload): Promise<Uint8Array> {
  const doc = await buildPdfReport(payload);
  return new Uint8Array(doc.output('arraybuffer'));
}

/**
 * Convenience helper to build and immediately trigger download of PDF
 */
export async function downloadPdfReport(payload: UniversalReportPayload): Promise<void> {
  const doc = await buildPdfReport(payload);
  const safeName = sanitizeReportFilename(payload.filename, 'pdf');
  doc.save(safeName);
}
