/**
 * SGPC Ledger — infrastructure project control
 *
 * The construction project itself stays an `infrastructure_records` row. This
 * module adds the control layer: baseline cost and dates, milestone progress,
 * variations, certifications and a comparison with the Tally actual.
 *
 * The register never posts money. A missing baseline, certification or ledger
 * actual is "unavailable", never zero.
 *
 * Framework-free so node:test can exercise it directly.
 */

export type MilestoneState = 'Planned' | 'Met';

export interface ProjectMilestone {
  id: string;
  title: string;
  dueDate: string;
  status: MilestoneState;
}

export interface ProjectVariation {
  id: string;
  title: string;
  amount: number;
  approved: boolean;
}

export interface ProjectCertification {
  id: string;
  date: string;
  amount: number;
  reference?: string;
}

export interface ProjectControl {
  projectRecordId: string;
  branchId?: string;
  baselineCost?: number | null;
  baselineStart?: string;
  baselineEnd?: string;
  variationCapPercent?: number;
  /** Actual spend entered from the ledger. Never auto-posted. */
  ledgerActual?: number | null;
  milestones?: ProjectMilestone[];
  variations?: ProjectVariation[];
  certifications?: ProjectCertification[];
  updatedAt?: string;
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function validDate(value: unknown): string | null {
  const input = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) return null;
  const parsed = new Date(`${input}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== input ? null : input;
}

function amount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? Math.round(numeric * 100) / 100 : null;
}

/** Check project control data before it is saved. */
export function validateProjectControl(control: Partial<ProjectControl>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!text(control.projectRecordId)) errors.push('Choose the construction project this control belongs to.');

  if (control.baselineCost !== null && control.baselineCost !== undefined && control.baselineCost !== ('' as unknown)) {
    if (amount(control.baselineCost) === null) errors.push('The baseline cost must be zero or more.');
  }
  const cap = Number(control.variationCapPercent ?? 10);
  if (!Number.isFinite(cap) || cap < 0 || cap > 100) errors.push('The variation cap must be between 0 and 100 percent.');

  if (control.ledgerActual !== null && control.ledgerActual !== undefined && control.ledgerActual !== ('' as unknown)) {
    if (amount(control.ledgerActual) === null) errors.push('The ledger actual must be zero or more.');
  }

  const milestoneIds = new Set<string>();
  for (const milestone of Array.isArray(control.milestones) ? control.milestones : []) {
    const id = text(milestone?.id);
    if (!id) errors.push('Every milestone needs an id.');
    else if (milestoneIds.has(id)) errors.push(`Duplicate milestone id: ${id}.`);
    milestoneIds.add(id);
    if (!text(milestone?.title)) errors.push(`Milestone ${id || '(no id)'} needs a title.`);
    if (!validDate(milestone?.dueDate)) errors.push(`Milestone "${text(milestone?.title) || id}" needs a valid date.`);
  }

  const variationIds = new Set<string>();
  for (const variation of Array.isArray(control.variations) ? control.variations : []) {
    const id = text(variation?.id);
    if (!id) errors.push('Every variation needs an id.');
    else if (variationIds.has(id)) errors.push(`Duplicate variation id: ${id}.`);
    variationIds.add(id);
    if (!text(variation?.title)) errors.push(`Variation ${id || '(no id)'} needs a title.`);
    if (amount(variation?.amount) === null) errors.push(`Variation "${text(variation?.title) || id}" needs an amount.`);
  }

  const certificationIds = new Set<string>();
  for (const certification of Array.isArray(control.certifications) ? control.certifications : []) {
    const id = text(certification?.id);
    if (!id) errors.push('Every certification needs an id.');
    else if (certificationIds.has(id)) errors.push(`Duplicate certification id: ${id}.`);
    certificationIds.add(id);
    if (!validDate(certification?.date)) errors.push('Every certification needs a valid date.');
    const value = amount(certification?.amount);
    if (value === null || value <= 0) errors.push('Every certification needs an amount above zero.');
  }

  return { valid: errors.length === 0, errors };
}

export interface ProjectSummary {
  baselineCost: number | null;
  approvedVariations: number;
  pendingVariations: number;
  revisedBudget: number | null;
  certificationCount: number;
  certifiedTotal: number | null;
  /** Percent of the revised budget certified. Null when either side is unavailable. */
  utilisation: number | null;
  variationPercent: number | null;
  capPercent: number;
  capBreached: boolean;
  /** Revised budget minus certified work. */
  variance: number | null;
  ledgerActual: number | null;
  /** Ledger actual minus certified work. */
  ledgerVariance: number | null;
  certificationExceedsLedger: boolean;
  milestonesTotal: number;
  milestonesMet: number;
  milestonesOverdue: number;
  nextMilestone: { title: string; dueDate: string; daysUntil: number } | null;
  daysToBaselineEnd: number | null;
}

function dayDiff(fromIso: string, today: Date | string): number {
  const todayDate = today instanceof Date ? today : new Date(today);
  const start = Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth(), todayDate.getUTCDate());
  return Math.round((Date.parse(`${fromIso}T00:00:00Z`) - start) / 86400000);
}

export function summariseProjectControl(
  control: Partial<ProjectControl> | null | undefined,
  today: Date | string = new Date()
): ProjectSummary {
  const source = control || {};
  const baselineCost = amount(source.baselineCost);
  const capPercent = Number(source.variationCapPercent ?? 10);

  const variations = Array.isArray(source.variations) ? source.variations : [];
  const approvedVariations = variations
    .filter((variation) => variation.approved)
    .reduce((total, variation) => total + (amount(variation.amount) || 0), 0);
  const pendingVariations = variations.filter((variation) => !variation.approved).length;

  const certifications = Array.isArray(source.certifications) ? source.certifications : [];
  const certifiedValues = certifications.map((certification) => amount(certification.amount));
  const certifiedTotal = certifications.length === 0 ? null : Math.round(certifiedValues.reduce<number>((sum, value) => sum + (value ?? 0), 0) * 100) / 100;

  const revisedBudget = baselineCost === null ? null : Math.round((baselineCost + approvedVariations) * 100) / 100;
  const variationPercent = baselineCost === null || baselineCost === 0
    ? null
    : Math.round((approvedVariations / baselineCost) * 1000) / 10;
  const utilisation = revisedBudget === null || revisedBudget === 0 || certifiedTotal === null
    ? null
    : Math.round((certifiedTotal / revisedBudget) * 1000) / 10;
  const variance = revisedBudget === null || certifiedTotal === null ? null : Math.round((revisedBudget - certifiedTotal) * 100) / 100;

  const ledgerActual = amount(source.ledgerActual);
  const ledgerVariance = ledgerActual === null || certifiedTotal === null ? null : Math.round((ledgerActual - certifiedTotal) * 100) / 100;

  const milestones = Array.isArray(source.milestones) ? source.milestones : [];
  const open = milestones
    .filter((milestone) => milestone.status !== 'Met')
    .map((milestone) => ({ title: text(milestone.title), dueDate: validDate(milestone.dueDate), daysUntil: validDate(milestone.dueDate) ? dayDiff(validDate(milestone.dueDate) as string, today) : null }))
    .filter((milestone) => milestone.dueDate !== null)
    .sort((left, right) => (left.daysUntil ?? 0) - (right.daysUntil ?? 0));

  const baselineEnd = validDate(source.baselineEnd);

  return {
    baselineCost,
    approvedVariations: Math.round(approvedVariations * 100) / 100,
    pendingVariations,
    revisedBudget,
    certificationCount: certifications.length,
    certifiedTotal,
    utilisation,
    variationPercent,
    capPercent,
    capBreached: variationPercent !== null && variationPercent > capPercent,
    variance,
    ledgerActual,
    ledgerVariance,
    certificationExceedsLedger: certifiedTotal !== null && ledgerActual !== null && certifiedTotal > ledgerActual,
    milestonesTotal: milestones.length,
    milestonesMet: milestones.filter((milestone) => milestone.status === 'Met').length,
    milestonesOverdue: open.filter((milestone) => (milestone.daysUntil ?? 0) < 0).length,
    nextMilestone:
      open.length > 0 && open[0].dueDate
        ? { title: open[0].title, dueDate: open[0].dueDate, daysUntil: open[0].daysUntil ?? 0 }
        : null,
    daysToBaselineEnd: baselineEnd ? dayDiff(baselineEnd, today) : null,
  };
}

/** Control problems that need a human decision. */
export function projectControlAlerts(
  control: Partial<ProjectControl> | null | undefined,
  today: Date | string = new Date()
): string[] {
  const summary = summariseProjectControl(control, today);
  const alerts: string[] = [];
  if (summary.capBreached) alerts.push(`Approved variations are ${summary.variationPercent}% of the baseline, above the ${summary.capPercent}% cap.`);
  if (summary.certificationExceedsLedger) alerts.push('Certified work is more than the ledger actual. Reconcile before the next bill.');
  if (summary.milestonesOverdue > 0) alerts.push(`${summary.milestonesOverdue} milestone(s) are past their date and not met.`);
  if (summary.daysToBaselineEnd !== null && summary.daysToBaselineEnd < 0 && summary.milestonesMet < summary.milestonesTotal) {
    alerts.push(`The baseline end date passed ${Math.abs(summary.daysToBaselineEnd)} day(s) ago with open milestones.`);
  }
  if (summary.pendingVariations > 0) alerts.push(`${summary.pendingVariations} variation(s) await approval and are not in the revised budget.`);
  return alerts;
}
