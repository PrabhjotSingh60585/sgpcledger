/**
 * SGPC Ledger Desktop — Report Completeness Validator (5.2)
 * Compares source record counts, generated report rows, financial totals,
 * column coverage, duplicate records, and page counts to prevent silent truncation.
 */

export interface ReportColumnDescriptor {
  id: string;
  header: string;
  type?: string;
}

export interface ReportTotalDiscrepancy {
  columnId: string;
  expectedTotal: number;
  previewTotal: number;
  difference: number;
}

export interface ReportCompletenessInput {
  reportId: string;
  sourceRecordCount: number;
  previewRows: Record<string, any>[];
  expectedColumns: ReportColumnDescriptor[];
  renderedColumnIds?: string[];
  expectedTotals?: Record<string, number>;
  previewTotals?: Record<string, number>;
  uniqueKeyField?: string;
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
  completenessPercent: number;
  missingColumns: string[];
  duplicateRecordCount: number;
  totalDiscrepancies: ReportTotalDiscrepancy[];
  expectedFinancialTotal: number;
  previewFinancialTotal: number;
  financialDifference: number;
  issues: string[];
  summaryText: string;
}

function toFiniteNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[₹,\s]/g, '');
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function validateReportCompleteness(
  input: ReportCompletenessInput,
): ReportCompletenessResult {
  const sourceRecordCount = Math.max(0, Math.floor(input.sourceRecordCount || 0));
  const previewRows = Array.isArray(input.previewRows) ? input.previewRows : [];
  const previewRecordCount = previewRows.length;
  const missingRecordCount = Math.max(0, sourceRecordCount - previewRecordCount);

  const completenessPercent =
    sourceRecordCount === 0
      ? previewRecordCount === 0
        ? 100
        : 100
      : Math.min(100, Math.round((previewRecordCount / sourceRecordCount) * 10000) / 100);

  const renderedSet = new Set(
    input.renderedColumnIds && input.renderedColumnIds.length > 0
      ? input.renderedColumnIds
      : input.expectedColumns.map((c) => c.id),
  );
  const missingColumns = input.expectedColumns
    .filter((col) => !renderedSet.has(col.id))
    .map((col) => col.id);

  let duplicateRecordCount = 0;
  if (input.uniqueKeyField) {
    const seen = new Set<string>();
    for (const row of previewRows) {
      const keyVal = row?.[input.uniqueKeyField];
      if (keyVal !== undefined && keyVal !== null && String(keyVal).trim() !== '') {
        const key = String(keyVal);
        if (seen.has(key)) duplicateRecordCount += 1;
        else seen.add(key);
      }
    }
  }

  const totalDiscrepancies: ReportTotalDiscrepancy[] = [];
  let expectedFinancialTotal = 0;
  let previewFinancialTotal = 0;

  const expectedTotals = input.expectedTotals || {};
  const previewTotals = input.previewTotals || {};
  const totalKeys = new Set([
    ...Object.keys(expectedTotals),
    ...Object.keys(previewTotals),
  ]);

  for (const key of totalKeys) {
    const exp = toFiniteNumber(expectedTotals[key]);
    const prev = toFiniteNumber(previewTotals[key]);
    const diff = Math.round((exp - prev) * 100) / 100;
    expectedFinancialTotal += exp;
    previewFinancialTotal += prev;
    if (Math.abs(diff) > 0.01) {
      totalDiscrepancies.push({
        columnId: key,
        expectedTotal: exp,
        previewTotal: prev,
        difference: diff,
      });
    }
  }

  const financialDifference =
    Math.round((expectedFinancialTotal - previewFinancialTotal) * 100) / 100;

  const issues: string[] = [];
  if (missingRecordCount > 0) {
    issues.push(
      `Missing ${missingRecordCount.toLocaleString('en-IN')} of ${sourceRecordCount.toLocaleString('en-IN')} matching source records.`,
    );
  }
  if (missingColumns.length > 0) {
    issues.push(`Missing columns in preview: ${missingColumns.join(', ')}.`);
  }
  if (totalDiscrepancies.length > 0) {
    issues.push(
      `Financial total mismatch across ${totalDiscrepancies.length} column(s) (difference: ₹${Math.abs(financialDifference).toLocaleString('en-IN')}).`,
    );
  }
  if (
    typeof input.expectedPageCount === 'number' &&
    typeof input.generatedPageCount === 'number' &&
    input.generatedPageCount < input.expectedPageCount
  ) {
    issues.push(
      `Incomplete pagination: generated ${input.generatedPageCount} of ${input.expectedPageCount} pages.`,
    );
  }

  const status: ReportCompletenessResult['status'] =
    sourceRecordCount === 0 && previewRecordCount === 0
      ? 'empty'
      : issues.length > 0
        ? 'incomplete'
        : 'complete';

  const isExportBlocked = status === 'incomplete';
  const summaryText =
    status === 'empty'
      ? 'No source records matched the selected filters.'
      : status === 'complete'
        ? `100% Complete — ${previewRecordCount.toLocaleString('en-IN')} / ${sourceRecordCount.toLocaleString('en-IN')} records verified.`
        : `Incomplete report (${completenessPercent}%) — ${issues[0]}`;

  return {
    reportId: input.reportId,
    status,
    isExportBlocked,
    sourceRecordCount,
    previewRecordCount,
    missingRecordCount,
    completenessPercent,
    missingColumns,
    duplicateRecordCount,
    totalDiscrepancies,
    expectedFinancialTotal,
    previewFinancialTotal,
    financialDifference,
    issues,
    summaryText,
  };
}
