/**
 * Validates generated report rows against their source count, column contract,
 * identity fields, financial values, totals, and pagination.
 */

import type { ReportAggregation } from './report-types';

export interface ReportColumnDescriptor {
  id: string;
  header: string;
  type?: string;
  sourceField?: string;
  aggregation?: ReportAggregation;
  required?: boolean;
}

export type ReportRow = Readonly<Record<string, unknown>> | readonly unknown[];

export type ReportCompletenessSourceState =
  | 'verified'
  | 'empty'
  | 'source-unavailable'
  | 'not-implemented';

export interface ReportTotalDiscrepancy {
  columnId: string;
  expectedTotal?: number;
  previewTotal?: number;
  difference?: number;
  reason:
    | 'missing-expected'
    | 'missing-preview'
    | 'invalid-expected'
    | 'invalid-preview'
    | 'mismatch';
}

export interface ReportCompletenessInput {
  reportId: string;
  sourceRecordCount: number;
  previewRows: readonly ReportRow[];
  expectedColumns: readonly ReportColumnDescriptor[];
  renderedColumnIds?: readonly string[];
  expectedTotals?: Readonly<Record<string, unknown>>;
  previewTotals?: Readonly<Record<string, unknown>>;
  uniqueKeyField?: string;
  identityFields?: readonly string[];
  sourceState?: ReportCompletenessSourceState;
  generatedPageCount?: number;
  expectedPageCount?: number;
}

export interface ReportCompletenessResult {
  reportId: string;
  status: 'complete' | 'incomplete' | 'empty';
  isExportBlocked: boolean;
  sourceRecordCount: number;
  previewRecordCount: number;
  missingRecordCount: number;
  extraRecordCount: number;
  completenessPercent: number;
  missingColumns: string[];
  missingValueCount: number;
  missingIdentityCount: number;
  duplicateRecordCount: number;
  invalidRowCount: number;
  invalidFinancialValueCount: number;
  totalDiscrepancies: ReportTotalDiscrepancy[];
  expectedFinancialTotal: number;
  previewFinancialTotal: number;
  financialDifference: number;
  issues: string[];
  summaryText: string;
}

type NumericColumnType = 'currency' | 'number' | 'percentage';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOwn(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function parseNumericValue(value: unknown, type?: string): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;

  let normalized = value.trim();
  if (!normalized || normalized === '—' || normalized === '-') return undefined;
  normalized = normalized.replace(/^(?:₹|INR|Rs\.?)\s*/i, '').replace(/,/g, '').trim();
  if (type === 'percentage') normalized = normalized.replace(/%$/, '').trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return undefined;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function getCell(row: ReportRow, column: ReportColumnDescriptor, index: number): unknown {
  if (Array.isArray(row)) return row[index];
  if (!isRecord(row)) return undefined;
  return row[column.sourceField || column.id];
}

function hasCell(row: ReportRow, column: ReportColumnDescriptor, index: number): boolean {
  if (Array.isArray(row)) return index < row.length && row[index] !== undefined;
  if (!isRecord(row)) return false;
  return hasOwn(row, column.sourceField || column.id);
}

function hasMeaningfulValue(value: unknown): boolean {
  return value !== undefined && value !== null &&
    !(typeof value === 'string' && value.trim() === '');
}

function getIdentityValue(
  row: ReportRow,
  field: string,
  columns: readonly ReportColumnDescriptor[],
): unknown {
  const columnIndex = columns.findIndex(
    column => column.id === field || column.sourceField === field,
  );
  if (Array.isArray(row)) return columnIndex >= 0 ? row[columnIndex] : undefined;
  if (!isRecord(row)) return undefined;
  if (hasOwn(row, field)) return row[field];
  if (columnIndex >= 0) return row[columns[columnIndex].sourceField || columns[columnIndex].id];
  return undefined;
}

function roundToCents(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Recalculates only columns explicitly declared additive in the report contract. */
export function calculateReportColumnTotals(
  columns: readonly ReportColumnDescriptor[],
  rows: readonly ReportRow[],
): Record<string, number> | undefined {
  const totals: Record<string, number> = {};
  const indexes = new Map(columns.map((column, index) => [column.id, index]));

  for (const column of columns) {
    if (column.aggregation !== 'sum' ||
        !['currency', 'number'].includes(String(column.type || ''))) continue;

    const index = indexes.get(column.id);
    if (index === undefined) continue;
    let total = 0;
    for (const row of rows) {
      const value = parseNumericValue(getCell(row, column, index), column.type);
      if (value !== undefined) total += value;
    }
    totals[column.id] = roundToCents(total);
  }

  return Object.keys(totals).length ? totals : undefined;
}

export function validateReportCompleteness(
  input: ReportCompletenessInput,
): ReportCompletenessResult {
  const issues: string[] = [];
  const reportId = typeof input.reportId === 'string' ? input.reportId.trim() : '';
  if (!reportId) issues.push('Report identity is missing.');

  const validSourceCount =
    Number.isSafeInteger(input.sourceRecordCount) && input.sourceRecordCount >= 0;
  const sourceRecordCount = validSourceCount ? input.sourceRecordCount : 0;
  if (!validSourceCount) issues.push('Source record count must be a nonnegative safe integer.');

  const previewRows = Array.isArray(input.previewRows) ? input.previewRows : [];
  if (!Array.isArray(input.previewRows)) issues.push('Preview rows are unavailable.');
  const previewRecordCount = previewRows.length;
  const missingRecordCount = Math.max(0, sourceRecordCount - previewRecordCount);
  const extraRecordCount = Math.max(0, previewRecordCount - sourceRecordCount);

  const inputColumns = Array.isArray(input.expectedColumns) ? input.expectedColumns : [];
  if (!Array.isArray(input.expectedColumns)) issues.push('Expected column contract is unavailable.');
  const expectedColumns: ReportColumnDescriptor[] = [];
  let invalidColumnCount = 0;
  const expectedIds = new Set<string>();
  for (const column of inputColumns) {
    if (!column || typeof column.id !== 'string' || !column.id.trim() ||
        column.id !== column.id.trim() ||
        typeof column.header !== 'string' || !column.header.trim()) {
      invalidColumnCount += 1;
      continue;
    }
    if (expectedIds.has(column.id)) {
      invalidColumnCount += 1;
      continue;
    }
    expectedIds.add(column.id);
    expectedColumns.push(column);
  }
  const renderedIds = input.renderedColumnIds === undefined
    ? []
    : Array.isArray(input.renderedColumnIds)
      ? input.renderedColumnIds
      : [];
  if (input.renderedColumnIds === undefined && expectedColumns.length > 0) {
    issues.push('Rendered column list is unavailable.');
  }
  if (input.renderedColumnIds !== undefined && !Array.isArray(input.renderedColumnIds)) {
    issues.push('Rendered column list is invalid.');
  }
  const renderedSet = new Set<string>();
  let duplicateRenderedColumnCount = 0;
  let invalidRenderedColumnCount = 0;
  for (const id of renderedIds) {
    if (typeof id !== 'string' || !id.trim() || id !== id.trim()) {
      invalidRenderedColumnCount += 1;
      continue;
    }
    if (renderedSet.has(id)) duplicateRenderedColumnCount += 1;
    renderedSet.add(id);
  }
  if (duplicateRenderedColumnCount > 0) {
    issues.push(`Rendered columns contain ${duplicateRenderedColumnCount} duplicate ID(s).`);
  }
  if (invalidColumnCount > 0) {
    issues.push(`Column contract contains ${invalidColumnCount} invalid or duplicate declaration(s).`);
  }
  if (invalidRenderedColumnCount > 0) {
    issues.push(`Rendered columns contain ${invalidRenderedColumnCount} invalid ID(s).`);
  }

  const validAggregations = new Set<ReportAggregation>([
    'sum', 'count', 'distinctCount', 'weightedAverage', 'openingBalance', 'closingBalance', 'none',
  ]);
  const invalidAggregationColumns = expectedColumns.filter(column =>
    (column.aggregation !== undefined && !validAggregations.has(column.aggregation)) ||
    (column.aggregation === 'sum' && !['currency', 'number'].includes(String(column.type || ''))),
  );
  if (invalidAggregationColumns.length > 0) {
    issues.push(`Invalid aggregation metadata for ${invalidAggregationColumns.map(column => column.id).join(', ')}.`);
  }

  const missingColumns = expectedColumns
    .filter(column => !renderedSet.has(column.id))
    .map(column => column.id);
  if (missingColumns.length > 0) {
    issues.push(`Missing columns in preview: ${missingColumns.join(', ')}.`);
  }
  const unexpectedColumns = [...renderedSet].filter(id => !expectedIds.has(id));
  if (unexpectedColumns.length > 0) {
    issues.push(`Unexpected columns in preview: ${unexpectedColumns.join(', ')}.`);
  }

  let missingValueCount = 0;
  let missingIdentityCount = 0;
  let duplicateRecordCount = 0;
  let invalidRowCount = 0;
  let invalidFinancialValueCount = 0;
  const numericTypes = new Set<NumericColumnType>(['currency', 'number', 'percentage']);

  const identityFields = [...new Set([
    ...(input.identityFields || []),
    ...(input.uniqueKeyField ? [input.uniqueKeyField] : []),
  ].filter(field => typeof field === 'string' && field.trim()))];
  const seenIdentities = new Set<string>();

  previewRows.forEach((row) => {
    if (!Array.isArray(row) && !isRecord(row)) {
      invalidRowCount += 1;
      return;
    }

    expectedColumns.forEach((column, columnIndex) => {
      const value = getCell(row, column, columnIndex);
      const present = hasCell(row, column, columnIndex) && hasMeaningfulValue(value);
      if (column.required && !present) missingValueCount += 1;

      if (!numericTypes.has(column.type as NumericColumnType)) return;
      if (!present) {
        if (column.required) invalidFinancialValueCount += 1;
        return;
      }
      if (parseNumericValue(value, column.type) === undefined) {
        invalidFinancialValueCount += 1;
      }
    });

    if (identityFields.length === 0) return;
    const values = identityFields.map(field => getIdentityValue(row, field, expectedColumns));
    if (values.some(value => !hasMeaningfulValue(value))) {
      missingIdentityCount += 1;
      return;
    }
    const identity = JSON.stringify(values.map(value => `${typeof value}:${String(value)}`));
    if (seenIdentities.has(identity)) duplicateRecordCount += 1;
    else seenIdentities.add(identity);
  });

  if (missingRecordCount > 0) {
    issues.push(`Missing ${missingRecordCount.toLocaleString('en-IN')} of ${sourceRecordCount.toLocaleString('en-IN')} matching source records.`);
  }
  if (extraRecordCount > 0) {
    issues.push(`Preview contains ${extraRecordCount.toLocaleString('en-IN')} more row(s) than the source count.`);
  }
  if (invalidRowCount > 0) issues.push(`Preview contains ${invalidRowCount} invalid row(s).`);
  if (missingValueCount > 0) issues.push(`Required columns are missing values in ${missingValueCount} cell(s).`);
  if (missingIdentityCount > 0) issues.push(`Missing identity values in ${missingIdentityCount} row(s).`);
  if (duplicateRecordCount > 0) issues.push(`Found ${duplicateRecordCount} duplicate record identity(ies).`);

  const inputExpectedTotals = input.expectedTotals;
  const inputPreviewTotals = input.previewTotals;
  const expectedTotals = isRecord(inputExpectedTotals) ? inputExpectedTotals : {};
  const previewTotals = isRecord(inputPreviewTotals) ? inputPreviewTotals : {};
  if (inputExpectedTotals !== undefined && !isRecord(inputExpectedTotals)) {
    issues.push('Expected financial totals are invalid.');
    invalidFinancialValueCount += 1;
  }
  if (inputPreviewTotals !== undefined && !isRecord(inputPreviewTotals)) {
    issues.push('Preview financial totals are invalid.');
    invalidFinancialValueCount += 1;
  }

  const totalKeys = new Set([...Object.keys(expectedTotals), ...Object.keys(previewTotals)]);
  const totalDiscrepancies: ReportTotalDiscrepancy[] = [];
  let expectedFinancialTotal = 0;
  let previewFinancialTotal = 0;
  let financialDifference = 0;
  let discrepancyMagnitude = 0;

  for (const key of totalKeys) {
    const hasExpected = hasOwn(expectedTotals, key);
    const hasPreview = hasOwn(previewTotals, key);
    const expectedValue = hasExpected ? parseNumericValue(expectedTotals[key], 'currency') : undefined;
    const previewValue = hasPreview ? parseNumericValue(previewTotals[key], 'currency') : undefined;

    if (expectedValue !== undefined) expectedFinancialTotal += expectedValue;
    if (previewValue !== undefined) previewFinancialTotal += previewValue;
    if (hasExpected && expectedValue === undefined) invalidFinancialValueCount += 1;
    if (hasPreview && previewValue === undefined) invalidFinancialValueCount += 1;

    let reason: ReportTotalDiscrepancy['reason'] | undefined;
    if (!hasExpected) reason = 'missing-expected';
    else if (!hasPreview) reason = 'missing-preview';
    else if (expectedValue === undefined) reason = 'invalid-expected';
    else if (previewValue === undefined) reason = 'invalid-preview';

    if (reason) {
      totalDiscrepancies.push({
        columnId: key,
        expectedTotal: expectedValue,
        previewTotal: previewValue,
        reason,
      });
      continue;
    }

    const difference = roundToCents(expectedValue! - previewValue!);
    if (Math.abs(difference) > 0.01) {
      totalDiscrepancies.push({
        columnId: key,
        expectedTotal: expectedValue,
        previewTotal: previewValue,
        difference,
        reason: 'mismatch',
      });
      financialDifference += difference;
      discrepancyMagnitude += Math.abs(difference);
    }
  }

  if (totalDiscrepancies.length > 0) {
    issues.push(
      `Financial totals are missing, invalid, or mismatched in ${totalDiscrepancies.length} column(s) (combined absolute difference: ₹${roundToCents(discrepancyMagnitude).toLocaleString('en-IN')}).`,
    );
  }
  if (invalidFinancialValueCount > 0) {
    issues.push(`Found ${invalidFinancialValueCount} missing or invalid numeric value(s).`);
  }

  if (input.sourceState !== undefined &&
      !['verified', 'empty', 'source-unavailable', 'not-implemented'].includes(input.sourceState)) {
    issues.push('Report source state is invalid.');
  } else if (input.sourceState === 'source-unavailable' || input.sourceState === 'not-implemented') {
    issues.push(`Report source is ${input.sourceState.replace(/-/g, ' ')}.`);
  } else if (input.sourceState === 'empty' && previewRecordCount > 0) {
    issues.push('Report source is marked empty but preview rows were generated.');
  }

  const hasGeneratedPages = input.generatedPageCount !== undefined;
  const hasExpectedPages = input.expectedPageCount !== undefined;
  if (hasGeneratedPages !== hasExpectedPages) {
    issues.push('Generated and expected page counts must both be provided.');
  } else if (hasGeneratedPages && hasExpectedPages) {
    const validPageCounts =
      Number.isSafeInteger(input.generatedPageCount) && Number.isSafeInteger(input.expectedPageCount) &&
      input.generatedPageCount! >= 0 && input.expectedPageCount! >= 0;
    if (!validPageCounts) {
      issues.push('Page counts must be nonnegative safe integers.');
    } else if (input.generatedPageCount !== input.expectedPageCount) {
      issues.push(`Pagination mismatch: generated ${input.generatedPageCount} of ${input.expectedPageCount} expected pages.`);
    }
  }

  const completenessPercent =
    sourceRecordCount === 0
      ? previewRecordCount === 0 ? 100 : 0
      : Math.min(100, Math.round((previewRecordCount / sourceRecordCount) * 10000) / 100);
  const status: ReportCompletenessResult['status'] =
    issues.length > 0
      ? 'incomplete'
      : sourceRecordCount === 0 && previewRecordCount === 0
        ? 'empty'
        : 'complete';
  const isExportBlocked = status === 'incomplete';
  const summaryText =
    status === 'empty'
      ? 'No source records matched the selected filters.'
      : status === 'complete'
        ? `${previewRecordCount.toLocaleString('en-IN')} / ${sourceRecordCount.toLocaleString('en-IN')} records passed configured validation checks.`
        : `Report validation incomplete (${completenessPercent}%) — ${issues[0]}`;

  return {
    reportId,
    status,
    isExportBlocked,
    sourceRecordCount,
    previewRecordCount,
    missingRecordCount,
    extraRecordCount,
    completenessPercent,
    missingColumns,
    missingValueCount,
    missingIdentityCount,
    duplicateRecordCount,
    invalidRowCount,
    invalidFinancialValueCount,
    totalDiscrepancies,
    expectedFinancialTotal: roundToCents(expectedFinancialTotal),
    previewFinancialTotal: roundToCents(previewFinancialTotal),
    financialDifference: roundToCents(financialDifference),
    issues,
    summaryText,
  };
}
