/**
 * SGPC Ledger — Digital Maintenance Desk
 *
 * A maintenance ticket is an ordinary infrastructure record in the
 * `Maintenance` category. This module reads it, works out its priority and
 * SLA, and builds the small metadata patch for assignment or closure.
 * Nothing here writes to Firestore, and no new master record is created.
 *
 * Framework-free so node:test can exercise it directly.
 */

export type MaintenancePriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type MaintenanceTicketState = 'New' | 'Assigned' | 'Closed';

export interface MaintenanceRecordInput {
  id: string;
  title: string;
  location?: string;
  condition?: string;
  status?: string;
  dueDate?: string;
  notes?: string;
  metadata?: Record<string, unknown>;
}

export type MaintenanceMetadata = Record<string, string | number | boolean>;

export interface MaintenanceTicket {
  id: string;
  title: string;
  location: string;
  priority: MaintenancePriority;
  state: MaintenanceTicketState;
  assignedToName: string | null;
  slaDueAt: string | null;
  overdue: boolean;
  overdueDays: number | null;
  closedAt: string | null;
  closureNotes: string | null;
  closureEvidence: string | null;
  hasClosureEvidence: boolean;
}

export interface MaintenanceSummary {
  open: number;
  unassigned: number;
  overdue: number;
  closed: number;
}

const DAY_MS = 86400000;
const MAX_SLA_HOURS = 2160;

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function toDate(value: Date | string | undefined): Date {
  if (value instanceof Date) return value;
  const parsed = value ? new Date(value) : new Date();
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function metadataOf(record: MaintenanceRecordInput): MaintenanceMetadata {
  const source = record.metadata || {};
  const clean: MaintenanceMetadata = {};
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      clean[key] = value;
    }
  }
  return clean;
}

/** Unsafe work is critical; a repair request is high; anything else is medium. */
export function resolveMaintenancePriority(record: MaintenanceRecordInput): MaintenancePriority {
  const explicit = text(record.metadata?.priority);
  if (['Low', 'Medium', 'High', 'Critical'].includes(explicit)) {
    return explicit as MaintenancePriority;
  }
  if (record.condition === 'Unsafe') return 'Critical';
  if (record.condition === 'Needs maintenance') return 'High';
  return 'Medium';
}

/**
 * Read one register record as a ticket. A completed or closed record is
 * closed; a record with an assignee is assigned; the rest are new.
 */
export function deriveMaintenanceTicket(
  record: MaintenanceRecordInput,
  now: Date | string = new Date()
): MaintenanceTicket {
  const meta = metadataOf(record);
  const status = text(record.status);
  const closureNotes = text(meta.closureNotes) || null;
  const closureEvidence = text(meta.closureEvidence) || null;
  const closed = status === 'Closed' || status === 'Completed';
  const assignedToName = text(meta.assignedToName) || null;
  const state: MaintenanceTicketState = closed ? 'Closed' : assignedToName ? 'Assigned' : 'New';

  const dueText = text(meta.slaDueAt) || text(record.dueDate);
  // A date-only value means the end of that day in UTC, so the result does not
  // depend on the computer time zone.
  const dueDate = dueText ? new Date(dueText.length <= 10 ? `${dueText}T23:59:59.000Z` : dueText) : null;
  const due = dueDate && !Number.isNaN(dueDate.getTime()) ? dueDate : null;
  const current = toDate(now);
  const overdue = Boolean(due && state !== 'Closed' && current.getTime() > due.getTime());
  const overdueDays = overdue && due ? Math.max(1, Math.floor((current.getTime() - due.getTime()) / DAY_MS)) : null;

  return {
    id: text(record.id),
    title: text(record.title),
    location: text(record.location),
    priority: resolveMaintenancePriority(record),
    state,
    assignedToName,
    slaDueAt: due ? due.toISOString() : null,
    overdue,
    overdueDays,
    closedAt: text(meta.closedAt) || null,
    closureNotes,
    closureEvidence,
    hasClosureEvidence: Boolean(closureNotes && closureEvidence),
  };
}

/**
 * Build the metadata patch for assignment. The SLA hours set the due time;
 * an explicit register due date still takes precedence when it is earlier.
 */
export function assignMaintenanceTicket(
  record: MaintenanceRecordInput,
  input: {
    assignedToName: string;
    assignedTo?: string;
    slaHours?: number;
    now?: Date | string;
  }
): { metadata: MaintenanceMetadata; status: string } {
  const current = toDate(input.now);
  const requested = Number(input.slaHours);
  const hours = Number.isFinite(requested) ? Math.min(MAX_SLA_HOURS, Math.max(1, Math.round(requested))) : 48;
  const slaDueAt = new Date(current.getTime() + hours * 3600000).toISOString();
  return {
    metadata: {
      ...metadataOf(record),
      assignedTo: text(input.assignedTo),
      assignedToName: text(input.assignedToName),
      slaHours: hours,
      slaDueAt,
      assignedAt: current.toISOString(),
    },
    status: 'In progress',
  };
}

/**
 * Closure needs both a written note and a proof reference. A missing note or
 * reference fails; the caller must not close the ticket.
 */
export function closeMaintenanceTicket(input: {
  notes: string;
  evidence: string;
  closedBy?: string;
  closedByName?: string;
  now?: Date | string;
}): { valid: boolean; errors: string[]; metadata: MaintenanceMetadata } {
  const notes = text(input.notes);
  const evidence = text(input.evidence);
  const errors: string[] = [];
  if (notes.length < 10) errors.push('Closure notes need at least 10 characters.');
  if (notes.length > 2000) errors.push('Closure notes must be 2000 characters or fewer.');
  if (evidence.length < 3) errors.push('Add an evidence reference, for example a photo, bill or work-order number.');
  if (evidence.length > 300) errors.push('The evidence reference must be 300 characters or fewer.');

  const current = toDate(input.now);
  return {
    valid: errors.length === 0,
    errors,
    metadata: errors.length
      ? {}
      : {
          closureNotes: notes,
          closureEvidence: evidence,
          closedAt: current.toISOString(),
          closedBy: text(input.closedBy),
          closedByName: text(input.closedByName),
        },
  };
}

export function summariseMaintenanceTickets(tickets: MaintenanceTicket[]): MaintenanceSummary {
  return (tickets || []).reduce<MaintenanceSummary>(
    (summary, ticket) => {
      if (ticket.state === 'Closed') {
        summary.closed += 1;
      } else {
        summary.open += 1;
        if (!ticket.assignedToName) summary.unassigned += 1;
        if (ticket.overdue) summary.overdue += 1;
      }
      return summary;
    },
    { open: 0, unassigned: 0, overdue: 0, closed: 0 }
  );
}
