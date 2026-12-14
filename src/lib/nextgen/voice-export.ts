/**
 * SGPC Ledger — voice export.
 *
 * "Generate this report in PDF" (or "in Excel") must produce a real file. This
 * module reads the screen the person is looking at (the <main> element) and
 * sends every table on it through the existing report pipeline, so the file
 * uses the same header, fonts and page rules as every other SGPC report.
 * It never changes data.
 */

import { PDFDocument } from 'pdf-lib';
import { buildPdfReport } from '@/lib/reporting/pdf-report-builder';
import { sanitizeReportFilename } from '@/lib/reporting/report-formatters';
import type { ReportColumn, UniversalReportPayload } from '@/lib/reporting/report-types';

export type VoiceExportFormat = 'pdf' | 'excel';

export interface ScreenTable {
  /** Nearest heading above the table, used as the section title. */
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface VoiceExportResult {
  filename: string;
  format: VoiceExportFormat;
  pages: number;
  rowCount: number;
  columnCount: number;
  tableCount: number;
  title: string;
}

const MAX_TABLES = 8;
const MAX_COLUMNS = 12;
const MAX_ROWS = 500;
const MAX_TEXT_LINES = 200;

function cleanText(value: unknown): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function readText(node: { textContent?: string | null } | null | undefined): string {
  return cleanText(node?.textContent);
}

function readCells(nodes: ArrayLike<{ textContent?: string | null }>): string[] {
  const cells: string[] = [];
  for (let index = 0; index < nodes.length && cells.length < MAX_COLUMNS; index += 1) {
    cells.push(readText(nodes[index]));
  }
  return cells;
}

function captionFor(table: Element): string {
  const caption = table.querySelector('caption');
  if (caption) {
    const text = readText(caption);
    if (text) return text;
  }
  let node: Element | null = table;
  for (let step = 0; step < 6 && node; step += 1) {
    const previous = node.previousElementSibling;
    if (previous) {
      const heading = /^H[1-6]$/.test(previous.tagName) ? previous : previous.querySelector('h1, h2, h3, h4, h5, h6');
      const text = readText(heading);
      if (text) return text;
    }
    node = node.parentElement;
  }
  return '';
}

/** Read every visible HTML table of a screen, still in reading order. */
export function readScreenTables(root: ParentNode | null | undefined): ScreenTable[] {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const tables: ScreenTable[] = [];

  for (const table of Array.from(root.querySelectorAll('table')).slice(0, MAX_TABLES)) {
    const headCells = table.querySelectorAll('thead th');
    const firstRow = table.querySelector('tr');
    const headerNodes = headCells.length > 0 ? headCells : firstRow ? firstRow.querySelectorAll('th') : [];
    let headers = readCells(headerNodes);

    const bodyRows = table.querySelectorAll('tbody tr').length > 0
      ? table.querySelectorAll('tbody tr')
      : firstRow
        ? table.querySelectorAll('tr')
        : [];
    const rows: string[][] = [];

    for (const row of Array.from(bodyRows).slice(0, MAX_ROWS)) {
      const cells = readCells(row.querySelectorAll('td'));
      if (cells.length === 0) continue;
      // A header-less table: its first row is data, so invent plain headings.
      if (rows.length === 0 && headers.length === 0) {
        headers = cells.map((_, index) => `Column ${index + 1}`);
      }
      rows.push(cells);
    }

    if (rows.length === 0) continue;
    if (headers.length === 0) headers = rows[0].map((_, index) => `Column ${index + 1}`);
    tables.push({ caption: captionFor(table), headers, rows });
  }

  return tables;
}

/** Plain text blocks, used when the screen shows cards instead of a table. */
function readTextLines(root: ParentNode | null | undefined): string[] {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const lines: string[] = [];
  for (const node of Array.from(root.querySelectorAll('h1, h2, h3, h4, p, li, dt, dd')).slice(0, MAX_TEXT_LINES)) {
    const line = readText(node);
    if (line.length < 2) continue;
    if (lines[lines.length - 1] === line) continue;
    lines.push(line);
  }
  return lines;
}

function pickTitle(root: ParentNode | null | undefined, fallback: string): string {
  const heading = root && typeof root.querySelector === 'function' ? readText(root.querySelector('h1')) : '';
  return heading || cleanText(fallback) || 'SGPC Ledger report';
}

export function buildScreenFilename(title: string, when: Date = new Date(), format: VoiceExportFormat = 'pdf'): string {
  const slug = cleanText(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'screen';
  const stamp = [
    when.getFullYear(),
    String(when.getMonth() + 1).padStart(2, '0'),
    String(when.getDate()).padStart(2, '0'),
  ].join('-');
  const time = [String(when.getHours()).padStart(2, '0'), String(when.getMinutes()).padStart(2, '0')].join('');
  return sanitizeReportFilename(`sgpc-voice-${slug}-${stamp}-${time}`, format === 'excel' ? 'xlsx' : 'pdf');
}

function columnsFor(headers: string[]): ReportColumn[] {
  return headers.map((header, index) => ({
    id: `c${index}`,
    header: header || `Column ${index + 1}`,
    width: Math.max(12, header.length + 4),
  }));
}

/**
 * Turn what is on screen into one payload per table. A screen with no table
 * becomes one text payload. Returns an empty list when there is nothing to
 * print.
 */
export function buildScreenReportPayloads(
  root: ParentNode | null | undefined,
  options: { title?: string; pathname?: string } = {}
): UniversalReportPayload[] {
  if (!root) return [];

  const title = pickTitle(root, options.title || '');
  const tables = readScreenTables(root);
  const base = {
    subtitle: options.pathname || undefined,
    category: 'Voice export',
    includeQrCode: false,
  };

  if (tables.length > 0) {
    return tables.map((table, index) => {
      const sectionTitle = tables.length > 1 && table.caption ? `${title} — ${table.caption}` : title;
      return {
        metadata: { ...base, title: sectionTitle },
        tableData: { columns: columnsFor(table.headers), rows: table.rows },
        filename: buildScreenFilename(sectionTitle, new Date(), 'pdf'),
        orientation: table.headers.length > 7 ? ('landscape' as const) : ('portrait' as const),
      };
    });
  }

  const lines = readTextLines(root);
  if (lines.length === 0) return [];
  return [
    {
      metadata: { ...base, title },
      tableData: { columns: [{ id: 'line', header: 'Content', width: 80 }], rows: lines.map((line) => [line]) },
      filename: buildScreenFilename(title),
    },
  ];
}

/** Backwards-compatible single payload helper. */
export function buildScreenReportPayload(
  root: ParentNode | null | undefined,
  options: { title?: string; pathname?: string } = {}
): UniversalReportPayload | null {
  return buildScreenReportPayloads(root, options)[0] || null;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Build the PDF from the open screen and download it. Several tables are
 * merged into one file, one section per table.
 */
export async function exportScreenToPdf(
  root: ParentNode | null | undefined,
  options: { title?: string; pathname?: string } = {}
): Promise<VoiceExportResult> {
  const payloads = buildScreenReportPayloads(root, options);
  if (payloads.length === 0) {
    throw new Error('This screen has no table or text to export. Open a report first.');
  }

  const title = payloads[0].metadata.title;
  const filename = buildScreenFilename(title, new Date(), 'pdf');
  const rowCount = payloads.reduce((total, payload) => total + payload.tableData.rows.length, 0);
  const columnCount = payloads.reduce((total, payload) => total + payload.tableData.columns.length, 0);

  if (payloads.length === 1) {
    const doc = await buildPdfReport(payloads[0]);
    doc.save(filename);
    return {
      filename,
      format: 'pdf',
      pages: doc.getNumberOfPages(),
      rowCount,
      columnCount,
      tableCount: 1,
      title,
    };
  }

  const merged = await PDFDocument.create();
  let pages = 0;
  for (const payload of payloads) {
    const doc = await buildPdfReport(payload);
    const source = await PDFDocument.load(doc.output('arraybuffer'));
    const copied = await merged.copyPages(source, source.getPageIndices());
    copied.forEach((page) => merged.addPage(page));
    pages += copied.length;
  }
  const bytes = await merged.save();
  downloadBlob(new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' }), filename);

  return {
    filename,
    format: 'pdf',
    pages,
    rowCount,
    columnCount,
    tableCount: payloads.length,
    title,
  };
}

/** Build an Excel workbook from the open screen, one sheet per table. */
export async function exportScreenToExcel(
  root: ParentNode | null | undefined,
  options: { title?: string; pathname?: string } = {}
): Promise<VoiceExportResult> {
  const payloads = buildScreenReportPayloads(root, options);
  if (payloads.length === 0) {
    throw new Error('This screen has no table or text to export. Open a report first.');
  }

  const XLSX = await import('xlsx');
  const title = payloads[0].metadata.title;
  const filename = buildScreenFilename(title, new Date(), 'excel');
  const workbook = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  payloads.forEach((payload, index) => {
    const headers = payload.tableData.columns.map((column) => column.header);
    const rows = payload.tableData.rows.map((row) => (Array.isArray(row) ? row : []));
    const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    const baseName = (payloads.length > 1 ? `Table ${index + 1}` : 'Report').slice(0, 31);
    let name = baseName;
    let suffix = 2;
    while (usedNames.has(name)) {
      name = `${baseName.slice(0, 28)} ${suffix}`;
      suffix += 1;
    }
    usedNames.add(name);
    XLSX.utils.book_append_sheet(workbook, sheet, name);
  });

  XLSX.writeFile(workbook, filename);

  return {
    filename,
    format: 'excel',
    pages: 1,
    rowCount: payloads.reduce((total, payload) => total + payload.tableData.rows.length, 0),
    columnCount: payloads.reduce((total, payload) => total + payload.tableData.columns.length, 0),
    tableCount: payloads.length,
    title,
  };
}

export async function exportScreen(
  root: ParentNode | null | undefined,
  format: VoiceExportFormat,
  options: { title?: string; pathname?: string } = {}
): Promise<VoiceExportResult> {
  return format === 'excel' ? exportScreenToExcel(root, options) : exportScreenToPdf(root, options);
}
