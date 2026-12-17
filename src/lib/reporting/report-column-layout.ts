/**
 * SGPC Ledger 6.0 — Report Column Layout & Wide-Page Planner
 * Ensures stable column ID mapping, default visibility for new schema columns,
 * strict distinction between null/missing numeric values and genuine zero,
 * and horizontal continuation panel planning for wide reports.
 */

import type { ReportColumn } from './report-types';

export interface ColumnVisibilityRule {
  id: string;
  visible?: boolean;
  order?: number;
  width?: number;
  align?: 'left' | 'center' | 'right';
}

export function isMissingNumericValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string' && value.trim() === '') return true;
  return false;
}

export function isGenuineZeroRow(row: Record<string, unknown>, numericColumnIds: string[]): boolean {
  if (numericColumnIds.length === 0) return false;
  let hasAtLeastOneNumeric = false;
  for (const id of numericColumnIds) {
    const val = row[id];
    if (isMissingNumericValue(val)) continue;
    const num = typeof val === 'number' ? val : Number(String(val).replace(/[₹,\s]/g, ''));
    if (!Number.isFinite(num)) continue;
    hasAtLeastOneNumeric = true;
    if (Math.abs(num) > 0.0001) return false;
  }
  return hasAtLeastOneNumeric;
}

/**
 * Projects canonical columns against optional saved template rules by stable ID.
 * Newly added schema columns remain visible by default unless explicitly hidden.
 */
export function resolveReportColumns(
  canonicalColumns: ReportColumn[],
  templateRules?: ColumnVisibilityRule[]
): ReportColumn[] {
  if (!templateRules || templateRules.length === 0) {
    return canonicalColumns.map((col) => ({ ...col }));
  }

  const ruleMap = new Map<string, ColumnVisibilityRule>();
  templateRules.forEach((rule, idx) => {
    if (rule?.id && !ruleMap.has(rule.id)) {
      ruleMap.set(rule.id, { ...rule, order: rule.order ?? idx });
    }
  });

  const resolved = canonicalColumns
    .map((col, idx) => {
      const rule = ruleMap.get(col.id);
      if (rule && rule.visible === false) return null;
      return {
        col: {
          ...col,
          width: rule?.width && rule.width > 0 ? rule.width : col.width,
          align: rule?.align || col.align,
        },
        order: rule?.order ?? canonicalColumns.length + idx,
        originalIdx: idx,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => a.order - b.order || a.originalIdx - b.originalIdx)
    .map((item) => item.col);

  // Never allow all-hidden fallback to produce a 0-column report
  return resolved.length > 0 ? resolved : canonicalColumns.map((col) => ({ ...col }));
}

/**
 * Splits wide column sets into horizontal continuation panels while repeating
 * one stable identity column when printable width permits.
 */
export function planReportPageColumns(
  columns: ReportColumn[],
  availableWidthPt: number,
  defaultColWidthPt = 72
): ReportColumn[][] {
  if (columns.length === 0) return [];
  const safeWidth = Math.max(120, availableWidthPt);
  const identityCol = columns[0];
  const identityWidth = Math.max(48, Math.min(identityCol.width || defaultColWidthPt, safeWidth * 0.45));

  const panels: ReportColumn[][] = [];
  let current: ReportColumn[] = [];
  let usedWidth = 0;

  for (let i = 0; i < columns.length; i++) {
    const col = columns[i];
    const colWidth = Math.max(40, col.width || defaultColWidthPt);

    if (current.length > 0 && usedWidth + colWidth > safeWidth) {
      panels.push(current);
      const canRepeatIdentity = i > 0 && identityWidth + colWidth <= safeWidth;
      current = canRepeatIdentity ? [identityCol, col] : [col];
      usedWidth = canRepeatIdentity ? identityWidth + colWidth : colWidth;
    } else {
      current.push(col);
      usedWidth += colWidth;
    }
  }

  if (current.length > 0) panels.push(current);
  return panels;
}
