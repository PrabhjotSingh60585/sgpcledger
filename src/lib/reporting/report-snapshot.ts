/**
 * SGPC Ledger 6.0 — Immutable Report Snapshot & Missing-Key Validator
 * Ensures preview, PDF, print, and Excel operate on one deterministic snapshot
 * and flags absent declared source keys instead of silently blanking them.
 */

import type { ReportColumn, UniversalReportPayload } from './report-types';

export interface ReportSnapshot {
  snapshotId: string;
  createdAt: string;
  reportId: string;
  rowCount: number;
  columnIds: string[];
  missingDeclaredKeys: string[];
  duplicateColumnIds: string[];
  digest: string;
  payload: UniversalReportPayload;
}

function computeFnv1aDigest(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function createReportSnapshot(
  payload: UniversalReportPayload,
  declaredRequiredKeys: string[] = []
): ReportSnapshot {
  const columns: ReportColumn[] = payload.tableData?.columns || [];
  const rows: Record<string, any>[] = Array.isArray(payload.tableData?.rows)
    ? payload.tableData.rows
    : [];

  const seenCols = new Set<string>();
  const duplicateColumnIds: string[] = [];
  const columnIds: string[] = [];

  for (const col of columns) {
    columnIds.push(col.id);
    if (seenCols.has(col.id)) {
      duplicateColumnIds.push(col.id);
    } else {
      seenCols.add(col.id);
    }
  }

  const missingDeclaredKeys: string[] = [];
  if (rows.length > 0 && declaredRequiredKeys.length > 0) {
    const sampleKeys = new Set<string>();
    for (const row of rows.slice(0, 50)) {
      if (row && typeof row === 'object' && !Array.isArray(row)) {
        for (const k of Object.keys(row)) sampleKeys.add(k);
      }
    }
    for (const reqKey of declaredRequiredKeys) {
      if (!sampleKeys.has(reqKey) && !seenCols.has(reqKey)) {
        missingDeclaredKeys.push(reqKey);
      }
    }
  }

  const reportId = payload.metadata?.reportTemplateId || payload.metadata?.title || 'report';
  const digestSource = JSON.stringify({
    reportId,
    period: payload.metadata?.sessionOrPeriod || '',
    branch: payload.metadata?.branchName || '',
    columnIds,
    rowCount: rows.length,
    firstRow: rows[0] || null,
    lastRow: rows[rows.length - 1] || null,
    totals: payload.tableData?.totalsRow || null,
  });
  const digest = computeFnv1aDigest(digestSource);

  return {
    snapshotId: `SNAP-${digest}`,
    createdAt: new Date().toISOString(),
    reportId,
    rowCount: rows.length,
    columnIds,
    missingDeclaredKeys,
    duplicateColumnIds,
    digest,
    payload,
  };
}
