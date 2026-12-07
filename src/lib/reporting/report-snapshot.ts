import type { ReportColumn, ReportSnapshotReference, UniversalReportPayload } from './report-types';

type ReportValue = string | number | boolean | null;
type ReportRow = Readonly<Record<string, ReportValue>>;

export interface ReportSnapshotFilters {
  branchId?: string;
  financialYear: string;
  dateRange?: { from?: string; to?: string };
  status?: string;
  search?: string;
  hideZeroBalance?: boolean;
  sort?: { columnId: string; direction: 'ascending' | 'descending' };
}

export interface ReportSnapshot extends Readonly<ReportSnapshotReference> {
  readonly sourceFunctionId: string;
  readonly financialYear: string;
  readonly filters: Readonly<ReportSnapshotFilters>;
  readonly columns: readonly Readonly<ReportColumn>[];
  readonly rows: readonly ReportRow[];
  readonly totals?: ReportRow;
  readonly recordCount: number;
  readonly generatedAt: string;
  readonly templateVersion: string;
  readonly sourceRecordIds: readonly string[];
  readonly warnings: readonly string[];
}

interface SnapshotInput {
  reportId: string;
  sourceFunctionId: string;
  institutionIds: readonly string[];
  filters: ReportSnapshotFilters;
  columns: readonly ReportColumn[];
  rows: readonly Record<string, unknown>[];
  templateVersion: string;
  warnings?: readonly string[];
  sourceRecordIds?: readonly string[];
}

function freeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

function normalizeValue(value: unknown, column: ReportColumn): ReportValue {
  if (value === null || value === undefined || value === '') return null;
  if (column.type === 'currency' || column.type === 'number' || column.type === 'percentage') {
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function aggregate(rows: readonly ReportRow[], columns: readonly ReportColumn[]): ReportRow | undefined {
  if (!rows.length) return undefined;
  const byId = new Map(columns.map((column) => [column.id, column]));
  const sum = (id: string) => {
    const isCurrency = byId.get(id)?.type === 'currency';
    let total = 0;
    for (const row of rows) {
      const value = row[id];
      if (typeof value !== 'number') return null;
      total += isCurrency ? Math.round(Math.abs(value) * 100) * Math.sign(value) : value;
    }
    return isCurrency ? total / 100 : total;
  };
  const totals: Record<string, ReportValue> = {};
  for (const column of columns) {
    const rule = column.aggregation;
    if (!rule) continue;
    if (rule === 'sum') totals[column.id] = sum(column.id);
    else if (rule === 'first') totals[column.id] = rows[0][column.id];
    else if (rule === 'last') totals[column.id] = rows[rows.length - 1][column.id];
    else {
      const numerator = sum(rule.ratio.numerator);
      const denominator = sum(rule.ratio.denominator);
      totals[column.id] = numerator !== null && denominator
        ? (numerator / denominator) * (rule.ratio.scale ?? 100) : null;
    }
  }
  if (!Object.keys(totals).length) return undefined;
  const label = columns.find((column) => !column.aggregation && (!column.type || column.type === 'text'));
  if (label) totals[label.id] = 'Grand Total';
  return totals;
}

function readRowSources(row: Record<string, unknown>): string[] {
  const ids = Array.isArray(row._sourceRecordIds) ? row._sourceRecordIds : [row._sourceRecordId];
  return ids.filter((id): id is string => typeof id === 'string' && Boolean(id.trim()));
}

export async function createReportSnapshot(input: SnapshotInput): Promise<ReportSnapshot> {
  const columns = structuredClone([...input.columns]);
  const filters = { ...structuredClone(input.filters), search: input.filters.search?.trim() };
  const search = filters.search?.toLocaleLowerCase();
  const balances = columns.filter(({ id, header }) => {
    const name = `${id} ${header}`.replace(/[ _-]/g, '');
    return /balance|outstanding|availablefunds|closingfunds/i.test(name) && !/opening|running/i.test(name);
  });
  const invalidColumns = new Set<string>();
  const sources = new Set<string>();
  let rowsWithoutSources = 0;
  const rows = input.rows.flatMap((record) => {
    const row = Object.fromEntries(columns.map((column) => [column.id, normalizeValue(record[column.id], column)]));
    if (filters.hideZeroBalance && balances.length && balances.every(({ id }) => row[id] === 0)) return [];
    if (search && !Object.values(row).some((value) => String(value ?? '').toLocaleLowerCase().includes(search))) return [];
    for (const column of columns) {
      const value = record[column.id];
      if (!Object.prototype.hasOwnProperty.call(record, column.id) ||
          (row[column.id] === null && (column.aggregation || (value != null && value !== '')))) invalidColumns.add(column.header);
    }
    const ids = readRowSources(record);
    if (!ids.length) rowsWithoutSources += 1;
    for (const id of ids) sources.add(id);
    return [row];
  });
  const warnings = [...(input.warnings ?? [])];
  if (invalidColumns.size) warnings.push(`Missing or invalid values in ${[...invalidColumns].join(', ')}.`);
  if (rowsWithoutSources) {
    if (rows.length === input.rows.length && input.sourceRecordIds?.length) {
      input.sourceRecordIds.forEach((id) => sources.add(id));
    } else {
      warnings.push('Some report rows lack source record references.');
    }
  }
  const institutionIds = [...new Set(input.institutionIds)].filter(Boolean).sort();
  const validationStatus = !institutionIds.length || !columns.length || invalidColumns.size || new Set(columns.map(({ id }) => id)).size !== columns.length
    ? 'failed' : 'passed';
  const totals = aggregate(rows, columns);
  const sort = filters.sort;
  if (sort && columns.some(({ id }) => id === sort.columnId)) {
    const collator = new Intl.Collator('en-IN', { numeric: true });
    rows.sort((left, right) => {
      const a = left[sort.columnId];
      const b = right[sort.columnId];
      if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
      const order = typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b));
      return sort.direction === 'ascending' ? order : -order;
    });
  }
  const data = {
    reportId: input.reportId,
    sourceFunctionId: input.sourceFunctionId,
    institutionIds,
    financialYear: filters.financialYear,
    filters,
    columns,
    rows,
    totals,
    sourceRecordIds: [...sources].sort(),
    templateVersion: input.templateVersion,
  };
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data)));
  return freeze({
    ...data,
    snapshotId: crypto.randomUUID(),
    generatedAt: new Date().toISOString(),
    dataHash: Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(''),
    recordCount: rows.length,
    completeness: warnings.length || validationStatus === 'failed' ? 'partial' : 'complete',
    validationStatus,
    warnings,
  });
}

export function snapshotToReportPayload(
  snapshot: ReportSnapshot,
  metadata: UniversalReportPayload['metadata'],
): UniversalReportPayload {
  const from = snapshot.filters.dateRange?.from;
  const to = snapshot.filters.dateRange?.to;
  const dateRange = from && to ? `${from} to ${to}` : from ? `From ${from}` : to ? `Through ${to}` : undefined;
  return {
    snapshot: {
      snapshotId: snapshot.snapshotId,
      reportId: snapshot.reportId,
      institutionIds: snapshot.institutionIds,
      dataHash: snapshot.dataHash,
      completeness: snapshot.completeness,
      validationStatus: snapshot.validationStatus,
    },
    filename: `${snapshot.reportId}_${snapshot.financialYear}`,
    orientation: snapshot.columns.length > 6 ? 'landscape' : 'portrait',
    metadata: {
      ...metadata,
      reportTemplateId: snapshot.reportId,
      sessionOrPeriod: snapshot.financialYear,
      dateRange,
      documentRef: snapshot.snapshotId,
      generatedDate: snapshot.generatedAt,
      status: snapshot.completeness === 'complete' ? 'Source reconciliation pending' : 'Incomplete report',
      includeQrCode: false,
    },
    tableData: {
      columns: snapshot.columns.map((column) => ({ ...column })),
      rows: snapshot.rows.map((row) => ({ ...row })),
      totalsRow: snapshot.totals ? { ...snapshot.totals } : undefined,
    },
  };
}

