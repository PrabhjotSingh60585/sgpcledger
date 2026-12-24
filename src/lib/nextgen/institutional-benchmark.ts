/**
 * SGPC Ledger — institutional benchmarking
 *
 * Normalised KPI cohorts across branches. Branches are grouped by student
 * count band, medians and percentiles are computed only inside a cohort, and
 * small groups are suppressed. A missing metric is "unavailable", never zero.
 *
 * This is an internal planning view, not a statutory rating. It reads existing
 * student, staff, asset and purchase records and writes nothing.
 *
 * Framework-free so node:test can exercise it directly.
 */

export type StudentBand = 'Small' | 'Medium' | 'Large' | 'Unknown';

export type BenchmarkKpiId = 'staffPer100' | 'assetsPer100' | 'spendPerStudent';

export interface BenchmarkKpiDefinition {
  id: BenchmarkKpiId;
  label: string;
  direction: 'higher' | 'lower';
  note: string;
}

export const BENCHMARK_KPIS: BenchmarkKpiDefinition[] = [
  { id: 'staffPer100', label: 'Staff per 100 students', direction: 'lower', note: 'Lower is leaner. Compare inside the same size band.' },
  { id: 'assetsPer100', label: 'Fixed assets per 100 students', direction: 'higher', note: 'Higher means more recorded assets per student.' },
  { id: 'spendPerStudent', label: 'Purchase per student (₹)', direction: 'lower', note: 'Lower means less purchase cost per student.' },
];

export interface BenchmarkBranchInput {
  branchId: string;
  branchName: string;
  /** Optional branch code. Inputs sharing an id or code group into one row. */
  branchCode?: string | null;
  /** Optional extra aliases (ids, codes, names) that identify the same branch. */
  aliases?: string[] | null;
  /** Null means the count is not available. */
  students: number | null;
  staff: number | null;
  assets: number | null;
  purchaseSpend: number | null;
}

export function studentBand(students: number | null | undefined): StudentBand {
  if (students === null || students === undefined || !Number.isFinite(Number(students)) || Number(students) <= 0) return 'Unknown';
  const count = Number(students);
  if (count < 300) return 'Small';
  if (count < 1000) return 'Medium';
  return 'Large';
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface BranchMetrics {
  students: number | null;
  staffPer100: number | null;
  assetsPer100: number | null;
  spendPerStudent: number | null;
}

/** Normalise the raw counts. A zero or missing student count gives no ratio. */
export function computeBranchMetrics(input: BenchmarkBranchInput): BranchMetrics {
  const students = input.students === null || input.students === undefined || !Number.isFinite(Number(input.students)) || Number(input.students) <= 0
    ? null
    : Number(input.students);
  const staff = input.staff === null || input.staff === undefined || !Number.isFinite(Number(input.staff)) ? null : Number(input.staff);
  const assets = input.assets === null || input.assets === undefined || !Number.isFinite(Number(input.assets)) ? null : Number(input.assets);
  const spend = input.purchaseSpend === null || input.purchaseSpend === undefined || !Number.isFinite(Number(input.purchaseSpend)) ? null : Number(input.purchaseSpend);

  return {
    students,
    staffPer100: students === null || staff === null ? null : round2((staff / students) * 100),
    assetsPer100: students === null || assets === null ? null : round2((assets / students) * 100),
    spendPerStudent: students === null || spend === null ? null : round2(spend / students),
  };
}

export interface BenchmarkRow {
  branchId: string;
  branchName: string;
  band: StudentBand;
  metrics: BranchMetrics;
  suppressed: boolean;
  suppressionReason: string | null;
  percentiles: Record<BenchmarkKpiId, number | null>;
  score: number | null;
  rank: number | null;
}

export interface BenchmarkCohort {
  band: StudentBand;
  branchCount: number;
  /** False when the cohort has too few branches for a median. */
  comparable: boolean;
  medians: Record<BenchmarkKpiId, number | null>;
  rows: BenchmarkRow[];
}

export interface BenchmarkResult {
  cohorts: BenchmarkCohort[];
  comparableBranchCount: number;
  suppressedBranchCount: number;
}

export interface BenchmarkOptions {
  minCohortBranches?: number;
  minStudents?: number;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
  return round2(value);
}

/** Direction-aware percentile: 100 means best in the cohort. */
export function benchmarkPercentile(value: number, values: number[], direction: 'higher' | 'lower'): number {
  if (values.length === 0) return 0;
  const worse = direction === 'higher' ? values.filter((candidate) => candidate < value).length : values.filter((candidate) => candidate > value).length;
  const equal = values.filter((candidate) => candidate === value).length;
  return Math.round(((worse + equal / 2) / values.length) * 1000) / 10;
}

/**
 * Build cohorts and compare only branches that have enough records. A cohort
 * with fewer than `minCohortBranches` gets no median or rank. A branch with
 * fewer than `minStudents` gets no ratio metric.
 */
export function buildInstitutionalBenchmark(
  inputs: BenchmarkBranchInput[],
  options: BenchmarkOptions = {}
): BenchmarkResult {
  const minCohortBranches = Math.max(2, Number(options.minCohortBranches ?? 4));
  const minStudents = Math.max(1, Number(options.minStudents ?? 20));

  // Group inputs that identify the same branch (matching id, code or alias)
  // so a branch referenced by both its id and its code becomes one row.
  const aliasKey = (value: unknown): string => String(value ?? '').trim().toLowerCase();
  const mergedInputs: BenchmarkBranchInput[] = [];
  const sourceInputs = Array.isArray(inputs) ? inputs : [];
  for (const input of sourceInputs) {
    const aliases = new Set<string>();
    const idKey = aliasKey(input.branchId);
    if (idKey) aliases.add(idKey);
    const codeKey = aliasKey(input.branchCode);
    if (codeKey) aliases.add(codeKey);
    (Array.isArray(input.aliases) ? input.aliases : []).forEach((alias) => aliases.add(aliasKey(alias)));

    const existing = mergedInputs.find((candidate) => {
      const candidateAliases = new Set<string>();
      const cidKey = aliasKey(candidate.branchId);
      if (cidKey) candidateAliases.add(cidKey);
      const ccodeKey = aliasKey(candidate.branchCode);
      if (ccodeKey) candidateAliases.add(ccodeKey);
      (Array.isArray(candidate.aliases) ? candidate.aliases : []).forEach((alias) => candidateAliases.add(aliasKey(alias)));
      return [...aliases].some((alias) => alias && candidateAliases.has(alias));
    });

    if (!existing) {
      mergedInputs.push({
        branchId: String(input.branchId ?? ''),
        branchName: String(input.branchName ?? '').trim(),
        branchCode: input.branchCode ?? null,
        aliases: Array.isArray(input.aliases) ? [...input.aliases] : null,
        students: input.students,
        staff: input.staff,
        assets: input.assets,
        purchaseSpend: input.purchaseSpend,
      });
      continue;
    }

    // Sum counts across alias-matched inputs. A null becomes 0 in the sum,
    // but stays null when every matched input was null (missing stays missing).
    const sumNullable = (left: number | null, right: number | null): number | null => {
      const hasLeft = left !== null && left !== undefined && Number.isFinite(Number(left));
      const hasRight = right !== null && right !== undefined && Number.isFinite(Number(right));
      if (!hasLeft && !hasRight) return null;
      return (hasLeft ? Number(left) : 0) + (hasRight ? Number(right) : 0);
    };
    existing.students = sumNullable(existing.students, input.students);
    existing.staff = sumNullable(existing.staff, input.staff);
    existing.assets = sumNullable(existing.assets, input.assets);
    existing.purchaseSpend = sumNullable(existing.purchaseSpend, input.purchaseSpend);
    if (!String(existing.branchName || '').trim() && String(input.branchName || '').trim()) {
      existing.branchName = String(input.branchName).trim();
    }
    if (!existing.branchCode && input.branchCode) existing.branchCode = input.branchCode;
    const mergedAliases = new Set<string>([...(existing.aliases || []), ...(input.aliases || [])]);
    existing.aliases = mergedAliases.size > 0 ? [...mergedAliases] : existing.aliases;
  }

  const prepared = mergedInputs.map((input) => {
    const metrics = computeBranchMetrics(input);
    const band = studentBand(metrics.students);
    const small = metrics.students !== null && metrics.students < minStudents;
    return {
      branchId: String(input.branchId ?? ''),
      branchName: String(input.branchName ?? '').trim() || String(input.branchId ?? 'Unassigned'),
      band,
      metrics,
      suppressed: small,
      suppressionReason: small ? `Fewer than ${minStudents} students; ratios are hidden to protect a small group.` : null,
    };
  });

  const bands: StudentBand[] = ['Small', 'Medium', 'Large', 'Unknown'];
  const cohorts: BenchmarkCohort[] = [];
  let comparableBranchCount = 0;
  let suppressedBranchCount = 0;

  for (const band of bands) {
    const group = prepared.filter((row) => row.band === band);
    if (group.length === 0) continue;
    const comparable = band !== 'Unknown' && group.length >= minCohortBranches;

    const rows: BenchmarkRow[] = group.map((row) => ({
      branchId: row.branchId,
      branchName: row.branchName,
      band: row.band,
      metrics: row.suppressed ? { students: row.metrics.students, staffPer100: null, assetsPer100: null, spendPerStudent: null } : row.metrics,
      suppressed: row.suppressed,
      suppressionReason: row.suppressionReason,
      percentiles: { staffPer100: null, assetsPer100: null, spendPerStudent: null },
      score: null,
      rank: null,
    }));

    const usable = rows.filter((row) => !row.suppressed);
    const medians: Record<BenchmarkKpiId, number | null> = { staffPer100: null, assetsPer100: null, spendPerStudent: null };

    if (comparable) {
      for (const kpi of BENCHMARK_KPIS) {
        const values = usable
          .map((row) => row.metrics[kpi.id])
          .filter((value): value is number => value !== null);
        medians[kpi.id] = median(values);
        if (values.length === 0) continue;

        for (const row of usable) {
          const value = row.metrics[kpi.id];
          if (value === null) continue;
          row.percentiles[kpi.id] = benchmarkPercentile(value, values, kpi.direction);
        }
      }

      for (const row of usable) {
        const available = BENCHMARK_KPIS.map((kpi) => row.percentiles[kpi.id]).filter((value): value is number => value !== null);
        row.score = available.length === 0 ? null : Math.round((available.reduce((sum, value) => sum + value, 0) / available.length) * 10) / 10;
      }

      usable
        .filter((row) => row.score !== null)
        .sort((left, right) => (right.score as number) - (left.score as number) || left.branchName.localeCompare(right.branchName))
        .forEach((row, index) => {
          row.rank = index + 1;
        });
    }

    rows.sort((left, right) => {
      if (left.rank !== null && right.rank !== null) return left.rank - right.rank;
      if (left.rank !== null) return -1;
      if (right.rank !== null) return 1;
      if (left.metrics.students !== null && right.metrics.students !== null && left.metrics.students !== right.metrics.students) {
        return right.metrics.students - left.metrics.students;
      }
      return left.branchName.localeCompare(right.branchName);
    });

    cohorts.push({ band, branchCount: group.length, comparable, medians, rows });
    comparableBranchCount += comparable ? rows.filter((row) => !row.suppressed).length : 0;
    suppressedBranchCount += rows.filter((row) => row.suppressed).length;
  }

  return { cohorts, comparableBranchCount, suppressedBranchCount };
}
