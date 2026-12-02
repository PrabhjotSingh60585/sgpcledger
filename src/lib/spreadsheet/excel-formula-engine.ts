import initIronCalc, { Model, getTokens } from '@ironcalc/wasm';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type { ExcelWorkspaceLaunchPayload } from '@/lib/desktop-document-workspace';

export type WorkbookModel = XLSX.WorkBook;
type Result = number | string | boolean | Date | ExcelJS.CellErrorValue | undefined;
export type CalculationResults = Map<number, Map<string, Result>>;

export const MAX_WORKBOOK_BYTES = 25 * 1024 * 1024;
export const MAX_EDIT_CELLS = 20_000;
const MAX_WORKBOOK_CELLS = 250_000;
const MAX_FORMULA_LENGTH = 8_192;
const EXCEL_ERROR_CODES = new Set(['#N/A', '#REF!', '#NAME?', '#DIV/0!', '#NULL!', '#VALUE!', '#NUM!']);
const FUTURE_FUNCTION = /\b(XLOOKUP|IFS|CONCAT)\s*(?=\()/gi;
const QUOTED_FORMULA_TEXT = /"(?:[^"]|"")*"/g;
const UNSAFE_FUNCTION = /\b(?:(?:WEBSERVICE|HYPERLINK|RTD|DDE|IMAGE|STOCKHISTORY|INDIRECT|CALL|REGISTER(?:\.ID)?|SQL\.REQUEST|GETPIVOTDATA|IMPORT(?:XML|DATA|HTML|RANGE|FEED))|CUBE[A-Z]+)\s*\(/i;

let engineReady: ReturnType<typeof initIronCalc> | undefined;

export function initializeFormulaEngine() {
  engineReady ??= initIronCalc().catch((error) => {
    engineReady = undefined;
    throw error;
  });
  return engineReady;
}

export function isSafeFormula(value: string) {
  if (value.length > MAX_FORMULA_LENGTH) return false;
  const expression = value.replace(QUOTED_FORMULA_TEXT, '""');
  return !UNSAFE_FUNCTION.test(expression) && !/\||\[[^\]]+\][^!+*/^&,;()=<>]*!/.test(expression);
}

function stripFormulaPrefix(formula: string) {
  return formula.split(/("(?:[^"]|"")*")/).map((part, index) =>
    index % 2 ? part : part.replace(/\b(?:_xlfn\.|_xlws\.)+/gi, '')
  ).join('');
}

function excelFormula(formula: string) {
  return stripFormulaPrefix(formula).split(/("(?:[^"]|"")*")/).map((part, index) =>
    index % 2 ? part : part.replace(FUTURE_FUNCTION, (name) => `_xlfn.${name.toUpperCase().trim()}`)
  ).join('');
}

function importLegacy(workbook: ExcelJS.Workbook, source: WorkbookModel) {
  for (const name of source.SheetNames) {
    const input = source.Sheets[name];
    const sheet = workbook.addWorksheet(name);
    for (const address of Object.keys(input)) {
      if (!/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(address)) continue;
      const original = input[address] as XLSX.CellObject;
      const cell = sheet.getCell(address);
      const value = original.v;
      if (original.f) {
        cell.value = { formula: original.f, result: value instanceof Date ? value : value ?? undefined };
      } else if (original.t === 'e') {
        cell.value = formulaError(original.w);
      } else if (value instanceof Date || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        cell.value = value;
      }
      if (original.z) cell.numFmt = String(original.z);
    }
    input['!cols']?.forEach((col, index) => {
      if (col?.wch) sheet.getColumn(index + 1).width = col.wch;
      if (col?.hidden) sheet.getColumn(index + 1).hidden = true;
    });
    input['!rows']?.forEach((row, index) => {
      if (row?.hpt) sheet.getRow(index + 1).height = row.hpt;
      if (row?.hidden) sheet.getRow(index + 1).hidden = true;
    });
    input['!merges']?.forEach(({ s, e }) => {
      if ((e.r - s.r + 1) * (e.c - s.c + 1) > MAX_EDIT_CELLS) throw new Error('A merged range is too large for the workbook workspace.');
      sheet.mergeCells(s.r + 1, s.c + 1, e.r + 1, e.c + 1);
    });
    if (input['!autofilter']) sheet.autoFilter = input['!autofilter'].ref;
  }
}

export function workbookFileName(name: string) {
  return `${name.replace(/\.(xlsx|xlsm|xlsb|xls|csv|tsv|ods)$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 120) || 'Workbook'}.xlsx`;
}

export async function loadWorkbook(
  payload: ExcelWorkspaceLaunchPayload,
  createReportWorkbook: () => WorkbookModel,
) {
  const book = new ExcelJS.Workbook();
  const warnings: string[] = [];
  if (payload.sourceFile && payload.sourceFile.size > MAX_WORKBOOK_BYTES) throw new Error('The workbook exceeds the 25 MB workspace limit.');
  const bytes = payload.xlsxBytes ?? (payload.sourceFile ? new Uint8Array(await payload.sourceFile.arrayBuffer()) : undefined);
  if (bytes) {
    if (bytes.byteLength > MAX_WORKBOOK_BYTES) throw new Error('The workbook exceeds the 25 MB workspace limit.');
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      const contents = await JSZip.loadAsync(bytes);
      const paths = Object.keys(contents.files);
      if (!paths.includes('xl/workbook.xml')) throw new Error('This ZIP file is not a supported XLSX workbook.');
      if (paths.some((path) => /vbaProject|\/externalLinks\/|\/connections\.xml$|\/queryTables\//i.test(path))) {
        warnings.push('Macros and external workbook connections were removed from the editable copy.');
      }
      if (paths.some((path) => /\/charts\/|\/pivotTables\/|\/pivotCache\/|\/slicers\//i.test(path))) {
        warnings.push('An exported copy may omit existing Excel charts, pivot tables or slicers.');
      }
      await book.xlsx.load(bytes.slice().buffer);
    } else {
      const filename = payload.sourceFile?.name || payload.fileName || '';
      if (/\.(xlsb|xlsm|xlsx|ods)$/i.test(filename)) throw new Error('This workbook is damaged, encrypted or in an unsupported format.');
      importLegacy(book, XLSX.read(bytes, {
        type: 'array', cellFormula: true, cellNF: true, cellDates: true, raw: /\.(csv|tsv)$/i.test(filename),
      }));
    }
  } else if (payload.workbook || payload.reportPayload) {
    importLegacy(book, payload.workbook ?? createReportWorkbook());
  }
  if (book.worksheets.length === 0) book.addWorksheet('Sheet1');
  if (book.worksheets.every((sheet) => sheet.state !== 'visible')) throw new Error('The workbook has no visible worksheets.');

  let cellCount = 0;
  let blocked = 0;
  book.eachSheet((sheet) => {
    sheet.eachRow((row) => row.eachCell((cell) => {
      cellCount++;
      if (cellCount > MAX_WORKBOOK_CELLS) throw new Error('The workbook exceeds the 250,000 populated-cell workspace limit.');
      if (cell.type === ExcelJS.ValueType.Merge) return;
      if (cell.formula && !isSafeFormula(cell.formula)) {
        cell.value = { error: '#REF!' };
        blocked++;
      }
      if (cell.type === ExcelJS.ValueType.Hyperlink) {
        cell.value = cell.text;
      }
      if (cell.dataValidation?.formulae?.some((value) => typeof value === 'string' && !isSafeFormula(value))) {
        cell.dataValidation = undefined as unknown as ExcelJS.DataValidation;
        blocked++;
      }
    }));
  });
  if (blocked) warnings.push(`${blocked} external or disabled formulas or validation rules were removed.`);
  return { book, warnings };
}

function formulaError(error?: string): ExcelJS.CellErrorValue {
  return { error: EXCEL_ERROR_CODES.has(error ?? '') ? error as ExcelJS.CellErrorValue['error'] : '#VALUE!' };
}

export function cellInput(cell: ExcelJS.Cell) {
  if (cell.formula) return `=${stripFormulaPrefix(cell.formula)}`;
  if (cell.value instanceof Date) return cell.value.toISOString().replace(/T00:00:00\.000Z$/, '');
  if (cell.value == null) return '';
  if (typeof cell.value === 'boolean') return cell.value ? 'TRUE' : 'FALSE';
  if (typeof cell.value === 'string' && /^[=']/.test(cell.value)) return `'${cell.value}`;
  return cell.text;
}

function literalForCalculation(cell: ExcelJS.Cell) {
  const value = cell.value;
  if (cell.formula) return `=${stripFormulaPrefix(cell.formula)}`;
  if (typeof value === 'string') return `'${value}`;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (value instanceof Date) return String(value.getTime() / 86_400_000 + 25_569);
  if (value && typeof value === 'object' && 'error' in value) return `=${value.error}`;
  return value ? `'${cell.text}` : '';
}

export function parseCellInput(text: string, previous: ExcelJS.Cell) {
  if (text.length > 32_767) throw new Error('Excel cells can contain up to 32,767 characters.');
  if (text.startsWith('=')) {
    const formula = text.slice(1).trim();
    if (!formula || !isSafeFormula(formula)) throw new Error('Enter a valid local formula. External references and network functions are disabled.');
    return { formula: excelFormula(formula) };
  }
  if (text.startsWith("'")) return text.slice(1);
  if (!text) return null;
  if (previous.numFmt === '@') return text;
  if (/^(true|false)$/i.test(text)) return text.toLowerCase() === 'true';
  if (/^[+-]?(?:\d+|\d*\.\d+)(?:e[+-]?\d+)?%?$/i.test(text) && !/^[+-]?0\d/.test(text)) {
    const number = Number(text.replace(/%$/, ''));
    if (!Number.isFinite(number)) throw new Error('The number is outside the Excel numeric range.');
    return text.endsWith('%') ? number / 100 : number;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(`${text}T00:00:00Z`);
    if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text) return date;
  }
  return text;
}

export function calculateWorkbook(book: ExcelJS.Workbook): CalculationResults {
  const model = new Model('Ledger workbook', 'en', 'UTC', 'en');
  const results: CalculationResults = new Map();
  const sheets = book.worksheets;
  const formulas: { cell: ExcelJS.Cell; sheetIndex: number; result: Map<string, Result> }[] = [];
  try {
    model.pauseEvaluation();
    for (let index = 1; index < sheets.length; index++) model.newSheet();
    // Assign temporary names first so a workbook using Sheet1 on a later tab
    // does not collide with the formula engine's initial worksheet names.
    const names = new Set(sheets.map((sheet) => sheet.name.toLowerCase()));
    let temporary = 'Ledger_Calc_';
    while (sheets.some((_, index) => names.has(`${temporary}${index}`.toLowerCase()))) temporary += '_';
    sheets.forEach((_, index) => model.renameSheet(index, `${temporary}${index}`));
    sheets.forEach((sheet, index) => model.renameSheet(index, sheet.name));
    const ranges = book.definedNames.model as { name: string; ranges: string[] }[];
    ranges.forEach(({ name, ranges: refs }) => {
      if (refs.length === 1 && isSafeFormula(refs[0])) {
        try { model.newDefinedName(name, undefined, `=${refs[0]}`); } catch { /* A malformed legacy defined name is not evaluated. */ }
      }
    });
    sheets.forEach((sheet, sheetIndex) => {
      const result = new Map<string, Result>();
      results.set(sheet.id, result);
      sheet.eachRow((row) => row.eachCell((cell) => {
        if (cell.type === ExcelJS.ValueType.Merge) return;
        const input = literalForCalculation(cell);
        if (!input) return;
        if (cell.formula && !isSafeFormula(input)) {
          result.set(cell.address, { error: '#REF!' });
          return;
        }
        const rowNumber = Number(cell.row);
        const column = Number(cell.col);
        model.setUserInput(sheetIndex, rowNumber, column, input);
        if (cell.formula) {
          // Request 15 significant digits without display grouping for the
          // Excel formula cache. Workbook number formats are applied separately.
          model.updateRangeStyle({ sheet: sheetIndex, row: rowNumber, column, width: 1, height: 1 }, 'num_fmt', '0.##############E+00');
          formulas.push({ cell, sheetIndex, result });
        }
      }));
    });
    model.resumeEvaluation();
    model.evaluate();
    formulas.forEach(({ cell, sheetIndex, result }) => {
      const row = Number(cell.row);
      const col = Number(cell.col);
      const value = model.getFormattedCellValue(sheetIndex, row, col);
      switch (model.getCellType(sheetIndex, row, col)) {
        case 1: result.set(cell.address, Number(value)); break;
        case 4: result.set(cell.address, value.toUpperCase() === 'TRUE'); break;
        case 16: result.set(cell.address, formulaError(value)); break;
        default: result.set(cell.address, value); break;
      }
    });
    return results;
  } finally {
    model.free();
  }
}

export function formulaResult(cell: ExcelJS.Cell, results: CalculationResults): Result {
  const cached = results.get(cell.worksheet.id);
  return cached?.has(cell.address) ? cached.get(cell.address) : cell.result;
}

export function displayCell(cell: ExcelJS.Cell, results: CalculationResults) {
  const value = cell.formula ? formulaResult(cell, results) : cell.value;
  if (value == null) return '';
  if (typeof value === 'object' && 'error' in value) return value.error;
  if (typeof value === 'number' || value instanceof Date) {
    const serial = typeof value === 'number' ? value : value.getTime() / 86_400_000 + 25_569;
    try { return XLSX.SSF.format(cell.numFmt || (value instanceof Date ? 'yyyy-mm-dd' : 'General'), serial); }
    catch { return String(serial); }
  }
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'string') return value;
  return cell.text;
}

export async function exportWorkbook(book: ExcelJS.Workbook, results: CalculationResults): Promise<Uint8Array<ArrayBuffer>> {
  book.calcProperties.fullCalcOnLoad = true;
  book.eachSheet((sheet) => sheet.eachRow((row) => row.eachCell((cell) => {
    if (!cell.formula) return;
    const value = cell.value as ExcelJS.CellFormulaValue | ExcelJS.CellSharedFormulaValue;
    cell.value = 'sharedFormula' in value
      ? { ...value, result: formulaResult(cell, results) }
      : { ...value, formula: excelFormula(value.formula), result: formulaResult(cell, results) };
  })));
  const bytes = await book.xlsx.writeBuffer();
  return Uint8Array.from(new Uint8Array(bytes));
}

export function offsetFormula(text: string, rowBy: number, columnBy: number) {
  if (!text.startsWith('=') || (!rowBy && !columnBy)) return text;
  function reference(point: { row: number; column: number; absolute_column: boolean; absolute_row: boolean }) {
    const row = point.row + (point.absolute_row ? 0 : rowBy);
    const col = point.column + (point.absolute_column ? 0 : columnBy);
    if (row < 1 || col < 1 || row > 1_048_576 || col > 16_384) return '#REF!';
    return `${point.absolute_column ? '$' : ''}${XLSX.utils.encode_col(col - 1)}${point.absolute_row ? '$' : ''}${row}`;
  }
  // The lexer returns UTF-8 byte offsets, so translate them into JS string slices.
  const bytes = new TextEncoder().encode(text);
  const decode = (start: number, end?: number) => new TextDecoder().decode(bytes.subarray(start, end));
  const tokens = getTokens(text);
  let cursor = 0;
  let adjusted = '';
  for (const { token, start, end } of tokens) {
    if (typeof token !== 'object' || (!('Reference' in token) && !('Range' in token))) continue;
    const ref = 'Reference' in token ? token.Reference : token.Range;
    const raw = decode(start, end);
    const location = ref.sheet == null ? '' : raw.slice(0, raw.lastIndexOf('!') + 1);
    const next = 'row' in ref ? reference(ref) : `${reference(ref.left)}:${reference(ref.right)}`;
    adjusted += decode(cursor, start) + location + next;
    cursor = end;
  }
  return adjusted + decode(cursor);
}
