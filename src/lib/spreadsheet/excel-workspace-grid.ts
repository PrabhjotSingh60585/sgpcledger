import type ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import {
  cellInput, displayCell, formulaResult, MAX_EDIT_CELLS,
  type CalculationResults,
} from './excel-formula-engine';
import type { ReportTableData } from '@/lib/reporting/report-types';

export type Point = { row: number; col: number };
export type Rect = { start: Point; end: Point };

export const MAX_ROWS = 1_048_576;
export const MAX_COLS = 16_384;
export const columnName = (column: number) => XLSX.utils.encode_col(column - 1);
export const getAddress = (point: Point) => `${columnName(point.col)}${point.row}`;

export function selectionRect(anchor: Point, active = anchor): Rect {
  return {
    start: { row: Math.min(anchor.row, active.row), col: Math.min(anchor.col, active.col) },
    end: { row: Math.max(anchor.row, active.row), col: Math.max(anchor.col, active.col) },
  };
}

export function parseRange(input: string): Rect | undefined {
  const range = input.trim().replace(/\$/g, '').toUpperCase();
  if (!/^[A-Z]{1,3}[1-9]\d{0,6}(:[A-Z]{1,3}[1-9]\d{0,6})?$/.test(range)) return;
  const { s, e } = XLSX.utils.decode_range(range);
  if (Math.max(s.r, e.r) >= MAX_ROWS || Math.max(s.c, e.c) >= MAX_COLS) return;
  return selectionRect({ row: s.r + 1, col: s.c + 1 }, { row: e.r + 1, col: e.c + 1 });
}

export function rangeAddress(rect: Rect) {
  const start = getAddress(rect.start);
  const end = getAddress(rect.end);
  return start === end ? start : `${start}:${end}`;
}

export function inRect(rect: Rect, point: Point) {
  return point.row >= rect.start.row && point.row <= rect.end.row && point.col >= rect.start.col && point.col <= rect.end.col;
}

export function rectSize(rect: Rect) {
  return (rect.end.row - rect.start.row + 1) * (rect.end.col - rect.start.col + 1);
}

export function cellsInRect(sheet: ExcelJS.Worksheet, rect: Rect) {
  if (rectSize(rect) > MAX_EDIT_CELLS) throw new Error('Select up to 20,000 cells for one operation.');
  const cells: ExcelJS.Cell[] = [];
  for (let row = rect.start.row; row <= rect.end.row; row++) {
    for (let col = rect.start.col; col <= rect.end.col; col++) cells.push(sheet.getCell(row, col));
  }
  return cells;
}

export function cellAt(sheet: ExcelJS.Worksheet, point: Point) {
  return sheet.findRow(point.row)?.findCell(point.col);
}

export function visibleMergedCells(merges: string[], rows: number[], columns: number[]) {
  const cells = new Map<number, Map<number, { master: Point; rowSpan: number; colSpan: number } | null>>();
  for (const address of merges) {
    const range = parseRange(address);
    if (!range) continue;
    const visibleRows = rows.filter((row) => row >= range.start.row && row <= range.end.row);
    const visibleColumns = columns.filter((col) => col >= range.start.col && col <= range.end.col);
    for (const row of visibleRows) {
      const cellsInRow = cells.get(row) ?? new Map();
      cells.set(row, cellsInRow);
      for (const col of visibleColumns) {
        cellsInRow.set(col, row === visibleRows[0] && col === visibleColumns[0]
          ? { master: range.start, rowSpan: visibleRows.length, colSpan: visibleColumns.length }
          : null);
      }
    }
  }
  return cells;
}

export function cellValidationOptions(sheet: ExcelJS.Worksheet, rule: ExcelJS.DataValidation | undefined, results: CalculationResults) {
  if (rule?.type !== 'list') return undefined;
  const source = String(rule.formulae?.[0] ?? '');
  if (source.startsWith('"') && source.endsWith('"')) return source.slice(1, -1).split(',');
  const separator = source.lastIndexOf('!');
  const sheetName = separator < 0 ? '' : source.slice(0, separator).replace(/^'|'$/g, '').replace(/''/g, "'");
  const referenced = sheetName ? sheet.workbook.getWorksheet(sheetName) : sheet;
  const range = parseRange(source.slice(separator + 1).replace(/^=/, ''));
  if (!referenced || !range || rectSize(range) > 2_000) return undefined;
  const options = cellsInRect(referenced, range).map((cell) => displayCell(cell, results)).filter(Boolean);
  return [...new Set(options)];
}

export function validateCellInput(cell: ExcelJS.Cell, value: ExcelJS.CellValue, results: CalculationResults) {
  const rule = cell.dataValidation;
  if (!rule || (value == null && rule.allowBlank)) return;
  const fail = () => { throw new Error(rule.error || `${cell.address} does not allow that value.`); };
  if (rule.type === 'list') {
    const items = cellValidationOptions(cell.worksheet, rule, results);
    if (items && !items.some((item) => item.toLowerCase() === String(value ?? '').toLowerCase())) fail();
    return;
  }
  if (rule.type === 'custom') return;
  const typedValue = rule.type === 'textLength' && value != null ? String(value).length : value;
  const num = validationNumber(typedValue);
  if (num == null || (rule.type === 'whole' && !Number.isInteger(num))) return fail();
  const bounds = rule.formulae.map((bound) => {
    const literal = validationNumber(bound);
    if (literal != null) return literal;
    const address = parseRange(String(bound).replace(/^=/, ''))?.start;
    const resolved = address && cellAt(cell.worksheet, address);
    return resolved ? validationNumber(resolved.formula ? formulaResult(resolved, results) : resolved.value) : undefined;
  });
  const [first, second] = bounds;
  if (first == null) return;
  const matches = {
    between: second == null || (num >= first && num <= second),
    notBetween: second == null || (num < first || num > second),
    equal: num === first,
    notEqual: num !== first,
    greaterThan: num > first,
    greaterThanOrEqual: num >= first,
    lessThan: num < first,
    lessThanOrEqual: num <= first,
  };
  if (!matches[rule.operator ?? 'between']) fail();
}

function validationNumber(value: unknown) {
  if (value instanceof Date) return value.getTime() / 86_400_000 + 25_569;
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric;
}

export function sheetIsProtected(sheet: ExcelJS.Worksheet) {
  return Boolean((sheet.model as { sheetProtection?: { sheet?: boolean } }).sheetProtection?.sheet);
}

export function parseClipboard(text: string): string[][] {
  const rows: string[][] = [[]];
  let field = '';
  let quoted = false;
  let cellCount = 0;
  const pushField = () => {
    if (++cellCount > MAX_EDIT_CELLS) throw new Error('Paste up to 20,000 cells at a time.');
    rows[rows.length - 1].push(field);
    field = '';
  };
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if ((quoted || !field) && char === '"') {
      if (quoted && text[index + 1] === '"') { field += '"'; index++; }
      else quoted = !quoted;
    } else if (!quoted && char === '\t') {
      pushField();
    } else if (!quoted && (char === '\r' || char === '\n')) {
      pushField();
      if (char === '\r' && text[index + 1] === '\n') index++;
      if (index + 1 < text.length) rows.push([]);
      else return rows;
    } else {
      field += char;
    }
  }
  pushField();
  return rows;
}

export function workbookClipboardText(sheet: ExcelJS.Worksheet, rect: Rect) {
  const cells = cellsInRect(sheet, rect);
  const width = rect.end.col - rect.start.col + 1;
  const rows: string[] = [];
  for (let index = 0; index < cells.length; index += width) {
    rows.push(cells.slice(index, index + width).map((cell) => {
      const text = cellInput(cell);
      return /["\t\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    }).join('\t'));
  }
  return rows.join('\r\n');
}

export function sheetPrintTable(sheet: ExcelJS.Worksheet, results: CalculationResults): ReportTableData {
  const range = parseRange(sheet.pageSetup.printArea ?? '') ?? selectionRect(
    { row: 1, col: 1 },
    { row: Math.max(1, sheet.rowCount), col: Math.max(1, sheet.columnCount) },
  );
  if (rectSize(range) > 50_000 || range.end.col - range.start.col >= 60) {
    throw new Error('Set a print area with at most 60 columns and 50,000 cells.');
  }
  const columns = [];
  for (let col = range.start.col; col <= range.end.col; col++) {
    const definition = sheet.getColumn(col);
    if (definition.hidden) continue;
    columns.push({ id: columnName(col), header: columnName(col), width: definition.width, col });
  }
  if (!columns.length) throw new Error('The print area has no visible columns.');
  const rows: string[][] = [];
  for (let row = range.start.row; row <= range.end.row; row++) {
    if (sheet.findRow(row)?.hidden) continue;
    rows.push(columns.map(({ col }) => {
      const cell = cellAt(sheet, { row, col });
      return cell && (!cell.isMerged || cell.master.address === cell.address) ? displayCell(cell, results) : '';
    }));
  }
  if (!rows.length) throw new Error('The print area has no visible rows.');
  return { columns: columns.map(({ col: _col, ...column }) => column), rows };
}
