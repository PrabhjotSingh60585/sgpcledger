/**
 * SGPC Ledger — voice PDF export.
 *
 * "Generate this report in PDF" must produce a real file. This module reads the
 * screen the person is looking at (the <main> element) and sends it through the
 * existing report pipeline, so the PDF uses the same header, fonts and page
 * rules as every other SGPC report. It never changes data.
 */

import { buildPdfReport } from '@/lib/reporting/pdf-report-builder';
import { sanitizeReportFilename } from '@/lib/reporting/report-formatters';
import type { ReportColumn, UniversalReportPayload } from '@/lib/reporting/report-types';

export interface ScreenTable {
  headers: string[];
  rows: string[][];
}

export interface VoiceExportResult {
  filename: string;
  pages: number;
  rowCount: number;
  columnCount: number;
  title: string;
}

const MAX_TABLES = 6;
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

/** Read the visible HTML tables of a screen, still in reading order. */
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
    tables.push({ headers, rows });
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

export function buildScreenFilename(title: string, when: Date = new Date()): string {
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
  return sanitizeReportFilename(`sgpc-voice-${slug}-${stamp}-${time}`, 'pdf');
}

/**
 * Turn what is on screen into the payload the report pipeline expects.
 * Returns null when the screen has nothing worth printing.
 */
export function buildScreenReportPayload(
  root: ParentNode | null | undefined,
  options: { title?: string; pathname?: string } = {}
): UniversalReportPayload | null {
  if (!root) return null;

  const title = pickTitle(root, options.title || '');
  const tables = readScreenTables(root);

  let columns: ReportColumn[] = [];
  let rows: string[][] = [];

  if (tables.length > 0) {
    const widest = tables.reduce((best, current) => {
      const score = current.rows.length * current.headers.length;
      const bestScore = best.rows.length * best.headers.length;
      return score > bestScore ? current : best;
    }, tables[0]);
    columns = widest.headers.map((header, index) => ({
      id: `c${index}`,
      header: header || `Column ${index + 1}`,
      width: Math.max(12, header.length + 4),
    }));
    rows = widest.rows;
  } else {
    const lines = readTextLines(root);
    if (lines.length === 0) return null;
    columns = [{ id: 'line', header: 'Content', width: 80 }];
    rows = lines.map((line) => [line]);
  }

  return {
    metadata: {
      title,
      subtitle: options.pathname || undefined,
      category: 'Voice export',
      includeQrCode: false,
    },
    tableData: { columns, rows },
    filename: buildScreenFilename(title),
  };
}

/**
 * Build the PDF from the open screen and download it.
 * Throws a readable error when the screen is empty.
 */
export async function exportScreenToPdf(
  root: ParentNode | null | undefined,
  options: { title?: string; pathname?: string } = {}
): Promise<VoiceExportResult> {
  const payload = buildScreenReportPayload(root, options);
  if (!payload) {
    throw new Error('This screen has no table or text to export. Open a report first.');
  }

  const doc = await buildPdfReport(payload);
  doc.save(payload.filename);

  return {
    filename: payload.filename,
    pages: doc.getNumberOfPages(),
    rowCount: payload.tableData.rows.length,
    columnCount: payload.tableData.columns.length,
    title: payload.metadata.title,
  };
}
