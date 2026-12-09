/**
 * Universal Record Dependency Engine.
 *
 * One deterministic place that answers two questions about a saved record:
 *   1. What depends on it (so a delete can be blocked and an edit can show impact)?
 *   2. Which fields change if it is edited, and does that need a new approval?
 *
 * The engine is framework-free and does no reads. A caller passes the child rows
 * it already has, so every result can be traced back to those rows. A link that
 * has no rows is reported as no link, never as a verified one.
 *
 * The link fields below are the four keys the existing record lineage tracer
 * already matches on (sourceId, referenceId, voucherNo, matchedSourceId). Add a
 * rule only when a module confirms its own link key.
 */

export type RecordCollection =
  | 'fee_receipts'
  | 'salaries'
  | 'vendor_bills'
  | 'purchase_orders'
  | 'advances'
  | 'grants'
  | 'journal_entries'
  | 'bank_transactions'
  | 'accounting_events';

export type DependencyEffect = 'delete_blocker' | 'balance_effect' | 'report_effect';

export const EFFECT_LABELS: Record<DependencyEffect, string> = {
  delete_blocker: 'Blocks deletion',
  balance_effect: 'Changes a balance or total',
  report_effect: 'Appears in a report',
};

export interface DependencyRule {
  id: string;
  /** Collection that holds the linked record. */
  child: RecordCollection;
  /** Collections this rule applies to. */
  parent: readonly RecordCollection[];
  /** Field on the child record that holds the parent record ID. */
  field: string;
  effect: DependencyEffect;
  label: string;
  route: string;
}

export const RECORD_DEPENDENCY_RULES: readonly DependencyRule[] = [
  {
    id: 'journal_posting',
    child: 'journal_entries',
    parent: ['fee_receipts', 'salaries', 'vendor_bills', 'advances', 'grants'],
    field: 'sourceId',
    effect: 'delete_blocker',
    label: 'Accounting journal posted from this record',
    route: '/dashboard/accounts?tab=day_book',
  },
  {
    id: 'journal_voucher_reference',
    child: 'journal_entries',
    parent: ['fee_receipts', 'vendor_bills'],
    field: 'voucherNo',
    effect: 'balance_effect',
    label: 'Journal entry that quotes this voucher number',
    route: '/dashboard/accounts?tab=day_book',
  },
  {
    id: 'bank_settlement',
    child: 'bank_transactions',
    parent: ['fee_receipts', 'salaries', 'vendor_bills'],
    field: 'matchedSourceId',
    effect: 'delete_blocker',
    label: 'Bank transaction matched to this record',
    route: '/dashboard/bank-reconciliation',
  },
  {
    id: 'accounting_event_reference',
    child: 'accounting_events',
    parent: ['fee_receipts', 'salaries', 'vendor_bills', 'advances'],
    field: 'referenceId',
    effect: 'report_effect',
    label: 'Accounting event log entry that refers to this record',
    route: '/dashboard/accounting-integration',
  },
];

export type DependencyRow = Record<string, unknown>;

export interface DependentGroup {
  ruleId: string;
  label: string;
  effect: DependencyEffect;
  effectLabel: string;
  route: string;
  count: number;
  /** First five matching record IDs, in the order supplied by the caller. */
  recordIds: string[];
}

export interface DependencyReport {
  parent: RecordCollection;
  parentId: string;
  ready: boolean;
  checkedRules: number;
  dependents: DependentGroup[];
  blockers: DependentGroup[];
  locked: boolean;
}

export interface DependencyInput {
  parent: RecordCollection;
  parentId: string;
  children?: Partial<Record<RecordCollection, readonly DependencyRow[]>>;
}

export function rulesFor(parent: RecordCollection): DependencyRule[] {
  return RECORD_DEPENDENCY_RULES.filter((rule) => rule.parent.includes(parent));
}

export function evaluateDependencies({ parent, parentId, children = {} }: DependencyInput): DependencyReport {
  const id = String(parentId ?? '').trim();
  const rules = rulesFor(parent);
  if (!id) {
    return { parent, parentId: id, ready: false, checkedRules: 0, dependents: [], blockers: [], locked: false };
  }
  const dependents: DependentGroup[] = [];
  for (const rule of rules) {
    const rows = children[rule.child] || [];
    const matches = rows.filter((row) => String(row?.[rule.field] ?? '').trim() === id);
    if (!matches.length) continue;
    dependents.push({
      ruleId: rule.id,
      label: rule.label,
      effect: rule.effect,
      effectLabel: EFFECT_LABELS[rule.effect],
      route: rule.route,
      count: matches.length,
      recordIds: matches.slice(0, 5).map((row) => String(row.id ?? '')),
    });
  }
  const blockers = dependents.filter((dependent) => dependent.effect === 'delete_blocker');
  return { parent, parentId: id, ready: true, checkedRules: rules.length, dependents, blockers, locked: blockers.length > 0 };
}

/** Fields that change on every save and never count as an edit. */
const BOOKKEEPING_FIELDS = new Set(['id', 'createdAt', 'updatedAt', 'lastModified', 'modifiedAt']);

/** Rupee amounts within one paisa are the same amount. */
export const CHANGE_TOLERANCE = 0.01;

export interface FieldChange {
  field: string;
  before: string | number | null;
  after: string | number | null;
}

function asValue(value: unknown): string | number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export function compareRecords(before: DependencyRow, after: DependencyRow): FieldChange[] {
  const fields = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  const changes: FieldChange[] = [];
  for (const field of fields) {
    if (BOOKKEEPING_FIELDS.has(field)) continue;
    const from = asValue(before?.[field]);
    const to = asValue(after?.[field]);
    if (typeof from === 'number' && typeof to === 'number') {
      if (Math.abs(from - to) <= CHANGE_TOLERANCE) continue;
    } else if (from === to) continue;
    changes.push({ field, before: from, after: to });
  }
  return changes;
}

/** Statuses where an edit needs a new approval instead of a silent save. */
export const APPROVED_STATUSES = ['approved', 'posted', 'paid', 'sanctioned', 'disbursed'];

export interface ImpactPreview {
  changes: FieldChange[];
  dependents: DependentGroup[];
  blockers: DependentGroup[];
  requiresApproval: boolean;
  summary: string[];
}

export function buildImpactPreview(
  input: DependencyInput & { before: DependencyRow; after: DependencyRow }
): ImpactPreview {
  const changes = compareRecords(input.before, input.after);
  const dependency = evaluateDependencies(input);
  const status = String(input.before?.status ?? '').toLowerCase();
  const requiresApproval = changes.length > 0 && APPROVED_STATUSES.includes(status);

  const summary: string[] = [];
  if (!changes.length) {
    summary.push('No field changes.');
  } else {
    summary.push(`${changes.length} field ${changes.length === 1 ? 'change' : 'changes'}.`);
  }
  if (requiresApproval) {
    summary.push('The record is already approved. A new approval is needed before this change is saved.');
  }
  if (dependency.blockers.length) {
    summary.push(`${dependency.blockers.length} linked record group${dependency.blockers.length === 1 ? '' : 's'} block deletion.`);
  }
  if (dependency.dependents.length) {
    const total = dependency.dependents.reduce((sum, dependent) => sum + dependent.count, 0);
    summary.push(`${total} linked record${total === 1 ? '' : 's'} may need recalculation.`);
  }
  if (!dependency.dependents.length) {
    summary.push('No linked record depends on this record.');
  }

  return { changes, dependents: dependency.dependents, blockers: dependency.blockers, requiresApproval, summary };
}
