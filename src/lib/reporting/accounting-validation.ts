export interface AccountingValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  sheet?: string;
  row?: number;
  column?: string;
  expected?: string;
  actual?: string;
  difference?: string;
}

export interface AccountingValidationResult {
  ok: boolean;
  checksPassed: number;
  checksFailed: number;
  issues: AccountingValidationIssue[];
  reportTitle: string;
  checkedAt: string;
}

type ReportColumnLike = { id: string; header: string; type?: string };
type ReportRowLike = Record<string, unknown> | unknown[];
type ReportTableLike = {
  columns: ReportColumnLike[];
  rows: ReportRowLike[];
  totalsRow?: Record<string, unknown> | unknown[];
};
type ReportPayloadLike = {
  metadata?: { title?: string; category?: string; kpis?: Array<{ label?: string; value?: unknown }> };
  tableData: ReportTableLike;
  additionalSheets?: Array<{
    name?: string;
    title?: string;
    columns: ReportColumnLike[];
    rows: ReportRowLike[];
    totalsRow?: Record<string, unknown> | unknown[];
  }>;
};

function valueAt(row: ReportRowLike, column: ReportColumnLike, index: number): unknown {
  return Array.isArray(row) ? row[index] : row[column.id];
}

function totalAt(row: Record<string, unknown> | unknown[], column: ReportColumnLike, index: number): unknown {
  return Array.isArray(row) ? row[index] : row[column.id];
}

export function isNetSurplusTotalLabel(value: unknown): boolean {
  const label = String(value ?? '').toLowerCase();
  return /net.*(surplus|deficit)|(surplus|deficit).*net/.test(label) || /net operational surplus/.test(label);
}

/** Convert a user-visible numeric value to integer minor units without binary-float addition. */
function toMinorUnits(value: unknown, decimalPlaces: number): bigint | null {
  if (value === null || value === undefined || value === '') return BigInt(0);
  let raw = String(value).trim();
  if (!raw) return BigInt(0);
  const negativeByBrackets = /^\(.*\)$/.test(raw);
  raw = raw.replace(/[₹$€£,\s]/g, '').replace(/^(?:INR|RS\.?)/i, '').replace(/%$/, '');
  raw = raw.replace(/^\((.*)\)$/, '$1');
  if (!/^[-+]?\d*(?:\.\d*)?$/.test(raw) || !/\d/.test(raw)) return null;
  const negative = negativeByBrackets || raw.startsWith('-');
  raw = raw.replace(/^[-+]/, '');
  const [wholePart = '0', fractionPart = ''] = raw.split('.');
  const scale = BigInt(10) ** BigInt(decimalPlaces);
  const whole = BigInt(wholePart || '0') * scale;
  const padded = (fractionPart + '0'.repeat(decimalPlaces + 1)).slice(0, decimalPlaces + 1);
  const fraction = BigInt(padded.slice(0, decimalPlaces) || '0');
  const roundUp = Number(padded[decimalPlaces] || '0') >= 5;
  const result = whole + fraction + (roundUp ? BigInt(1) : BigInt(0));
  return negative ? -result : result;
}

function displayUnits(value: bigint, decimalPlaces: number): string {
  const negative = value < BigInt(0);
  const absolute = negative ? -value : value;
  const scale = BigInt(10) ** BigInt(decimalPlaces);
  const whole = absolute / scale;
  const fraction = String(absolute % scale).padStart(decimalPlaces, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${fraction}`;
}

/** Exact decimal sum for cached workbook formula values. Unparseable cells are ignored by design. */
export function sumAccountingValues(values: unknown[], decimalPlaces = 2): number {
  const total = values.reduce((sum, value) => sum + (toMinorUnits(value, decimalPlaces) ?? BigInt(0)), BigInt(0));
  return Number(displayUnits(total, decimalPlaces));
}

function validateSheet(
  sheetName: string,
  table: ReportTableLike,
  issues: AccountingValidationIssue[],
  skipTrialBalanceEquality = false,
): number {
  let passed = 0;
  const columns = Array.isArray(table.columns) ? table.columns : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  if (columns.length === 0) {
    issues.push({ severity: 'error', code: 'NO_COLUMNS', sheet: sheetName, message: 'The report has no columns to validate.' });
    return passed;
  }

  const seen = new Set<string>();
  columns.forEach((column) => {
    if (!column?.id || seen.has(column.id)) {
      issues.push({ severity: 'error', code: 'DUPLICATE_COLUMN', sheet: sheetName, column: column?.header || column?.id, message: 'Column identifiers are missing or duplicated.' });
    } else {
      seen.add(column.id);
      passed += 1;
    }
  });

  rows.forEach((row, rowIndex) => {
    if (Array.isArray(row) && row.length !== columns.length) {
      issues.push({
        severity: 'error', code: 'ROW_WIDTH_MISMATCH', sheet: sheetName, row: rowIndex + 1,
        message: `Row has ${row.length} cells but the report defines ${columns.length} columns.`,
      });
    } else {
      passed += 1;
    }
  });

  if (table.totalsRow) {
    columns.forEach((column, columnIndex) => {
      if (!['currency', 'number', 'percentage'].includes(String(column.type || '').toLowerCase())) return;
      const expectedValue = totalAt(table.totalsRow as Record<string, unknown> | unknown[], column, columnIndex);
      if (expectedValue === undefined || expectedValue === null || expectedValue === '') return;
      const decimalPlaces = column.type === 'currency' || column.type === 'percentage' ? 2 : 4;
      const expected = toMinorUnits(expectedValue, decimalPlaces);
      if (expected === null) return;

      let actual = BigInt(0);
      let hasUnparseableValue = false;
      const firstColumn = columns[0];
      const totalLabel = totalAt(table.totalsRow as Record<string, unknown> | unknown[], firstColumn, 0);
      const isNetSurplus = isNetSurplusTotalLabel(totalLabel);
      let classifiedRows = 0;
      rows.forEach((row) => {
        if (isNetSurplus) {
          const rowType = String(valueAt(row, firstColumn, 0) ?? '').toUpperCase();
          const multiplier = rowType.includes('INCOME') && !rowType.includes('EXPENDITURE')
            ? 1
            : rowType.includes('EXPENDITURE') || rowType.includes('EXPENSE')
              ? -1
              : 0;
          if (multiplier === 0) return;
          classifiedRows += 1;
          const raw = valueAt(row, column, columnIndex);
          const units = toMinorUnits(raw, decimalPlaces);
          if (units === null) {
            if (raw !== null && raw !== undefined && String(raw).trim() !== '') hasUnparseableValue = true;
            return;
          }
          actual += units * BigInt(multiplier);
          return;
        }
        const raw = valueAt(row, column, columnIndex);
        const units = toMinorUnits(raw, decimalPlaces);
        if (units === null) {
          if (raw !== null && raw !== undefined && String(raw).trim() !== '') hasUnparseableValue = true;
          return;
        }
        actual += units;
      });
      if (isNetSurplus && classifiedRows === 0) {
        issues.push({
          severity: 'warning', code: 'NET_TOTAL_NOT_COMPARABLE', sheet: sheetName, column: column.header,
          message: 'Net surplus total could not be recalculated because the report rows do not identify income and expenditure sections.',
        });
        return;
      }
      if (hasUnparseableValue) {
        issues.push({
          severity: 'warning', code: 'TOTAL_NOT_COMPARABLE', sheet: sheetName, column: column.header,
          message: 'A non-numeric value was found in this numeric column; its supplied total could not be independently reconciled.',
        });
        return;
      }
      passed += 1;
      if (actual !== expected) {
        const difference = actual - expected;
        issues.push({
          severity: 'error', code: 'TOTAL_MISMATCH', sheet: sheetName, column: column.header,
          message: `Supplied total for "${column.header}" does not equal the independently recalculated row sum.`,
          expected: displayUnits(actual, decimalPlaces),
          actual: displayUnits(expected, decimalPlaces),
          difference: displayUnits(difference, decimalPlaces),
        });
      }
    });
  }

  const title = sheetName.toLowerCase();
  if (title.includes('trial balance') && !skipTrialBalanceEquality) {
    const debitIndex = columns.findIndex((column) => /debit/i.test(`${column.id} ${column.header}`));
    const creditIndex = columns.findIndex((column) => /credit/i.test(`${column.id} ${column.header}`));
    if (debitIndex >= 0 && creditIndex >= 0) {
      const debitColumn = columns[debitIndex];
      const creditColumn = columns[creditIndex];
      const debit = rows.reduce((sum, row) => sum + (toMinorUnits(valueAt(row, debitColumn, debitIndex), 2) ?? BigInt(0)), BigInt(0));
      const credit = rows.reduce((sum, row) => sum + (toMinorUnits(valueAt(row, creditColumn, creditIndex), 2) ?? BigInt(0)), BigInt(0));
      passed += 1;
      if (debit !== credit) {
        issues.push({
          severity: 'error', code: 'TRIAL_BALANCE_UNBALANCED', sheet: sheetName,
          message: 'Trial Balance debit and credit totals do not agree.',
          expected: displayUnits(debit, 2), actual: displayUnits(credit, 2),
          difference: displayUnits(debit - credit, 2),
        });
      }
    }
  }

  return passed;
}

/**
 * Independent pre-export audit for shared PDF and Excel report builders.
 * Supplied totals are assertions: they are never silently corrected.
 */
export function validateAccountingReport(payload: ReportPayloadLike): AccountingValidationResult {
  const issues: AccountingValidationIssue[] = [];
  const reportTitle = payload.metadata?.title || 'Report';
  const isExplicitFilteredSubset = (payload.metadata?.kpis || []).some((kpi) =>
    /filtered selection check/i.test(String(kpi.label || '')) && /filtered subset/i.test(String(kpi.value || ''))
  );
  let checksPassed = validateSheet(reportTitle, payload.tableData, issues, isExplicitFilteredSubset);
  (payload.additionalSheets || []).forEach((sheet, index) => {
    checksPassed += validateSheet(sheet.name || sheet.title || `Additional sheet ${index + 2}`, sheet, issues);
  });
  const checksFailed = issues.filter((issue) => issue.severity === 'error').length;
  return {
    ok: checksFailed === 0,
    checksPassed,
    checksFailed,
    issues,
    reportTitle,
    checkedAt: new Date().toISOString(),
  };
}

export function assertAccountingReportValid(payload: ReportPayloadLike): AccountingValidationResult {
  const result = validateAccountingReport(payload);
  if (!result.ok) {
    const details = result.issues
      .filter((issue) => issue.severity === 'error')
      .map((issue) => `[${issue.code}] ${issue.sheet || result.reportTitle}${issue.row ? ` row ${issue.row}` : ''}${issue.column ? ` / ${issue.column}` : ''}: ${issue.message}${issue.expected ? ` Expected ${issue.expected}; supplied ${issue.actual}; difference ${issue.difference}.` : ''}`)
      .join('\n');
    throw new Error(`Accounting validation blocked "${result.reportTitle}". Correct the following issue(s) before export:\n${details}`);
  }
  return result;
}
