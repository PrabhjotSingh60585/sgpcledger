/**
 * HR record integrity engine (framework-free).
 *
 * The HR hub keeps duties, tasks and service-book entries in its own records.
 * This engine validates and shapes those records before they are saved, and it
 * answers two questions with evidence:
 *
 *   1. Can this employee record be permanently deleted?
 *   2. Can this service book be certified?
 *
 * Rules:
 *   - A record needs an authenticated creator. There is no `admin` fallback.
 *   - A record belongs to the employee's own branch. `ALL` is a view, never a
 *     storage branch.
 *   - A placeholder or unknown employee id is rejected.
 *   - A service entry starts unverified. Certification needs a recorded
 *     verification on every entry.
 *   - An employee with linked records is not permanently deletable.
 *
 * The engine performs no reads, no writes and no clock lookups. The caller
 * supplies the record id and the timestamp.
 */

export const HR_RECORD_SCHEMA_VERSION = 1;

export const HR_RECORD_COLLECTIONS = {
  duty: 'hr_duties',
  task: 'hr_tasks',
  serviceEntry: 'employee_service_events',
} as const;

export type HrRecordKind = keyof typeof HR_RECORD_COLLECTIONS;

export const HR_RECORD_KINDS: HrRecordKind[] = ['duty', 'task', 'serviceEntry'];

/** A consolidated view scope. It is never a storage value. */
export const HR_ALL_BRANCH = 'ALL';

/** Ids that the old handlers wrote when no real employee was selected. */
export const HR_PLACEHOLDER_EMPLOYEE_IDS = ['emp', 'employee', 'placeholder', 'unknown', 'n/a', 'na', 'tbd', 'none'];

export const DUTY_FREQUENCIES = ['daily', 'weekly', 'monthly', 'as_needed', 'event_based'] as const;
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export const SERVICE_ENTRY_TYPES = [
  'Promotion',
  'Annual Increment',
  'Special Pay Increment',
  'Department Transfer',
  'Branch Transfer',
  'Commendation / Award',
  'Disciplinary Action',
  'Appointment',
  'Confirmation',
  'Retirement',
  'Qualification',
] as const;

export interface HrActor {
  uid?: string | null;
  name?: string | null;
  role?: string | null;
}

export interface HrEmployeeRef {
  id: string;
  name?: string;
  branchId?: string;
  status?: string;
}

export interface HrWriteContext {
  id: string;
  actor: HrActor;
  employees: HrEmployeeRef[];
  now: string;
}

export type HrWriteResult =
  | { ok: true; payload: Record<string, any>; errors: [] }
  | { ok: false; payload: null; errors: string[] };

export interface DutyInput {
  employeeId?: string;
  dutyTitle?: string;
  description?: string;
  department?: string;
  frequency?: string;
  assignedDate?: string;
  dueDate?: string;
  assignedOfficerName?: string;
}

export interface TaskInput {
  title?: string;
  description?: string;
  employeeId?: string;
  department?: string;
  priority?: string;
  dueDate?: string;
}

export interface ServiceEntryInput {
  employeeId?: string;
  entryType?: string;
  entryDate?: string;
  title?: string;
  description?: string;
  orderNumber?: string;
  newDesignation?: string;
  newBasicPay?: string | number;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isTrueWord(value: string): boolean {
  return value.toLowerCase() === 'true';
}

/** Strict `YYYY-MM-DD` check. February 30 and month 13 are rejected. */
export function isValidDateKey(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const monthLengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= monthLengths[month - 1];
}

function fail(errors: string[]): HrWriteResult {
  return { ok: false, payload: null, errors };
}

function pass(payload: Record<string, any>): HrWriteResult {
  return { ok: true, payload, errors: [] };
}

function actorIdentity(actor: HrActor | undefined, errors: string[]) {
  const uid = text(actor?.uid);
  const name = text(actor?.name) || uid;
  if (!uid) {
    errors.push('The signed-in user identity is not available. Sign in again before saving this record.');
  }
  return { uid, name };
}

function resolveEmployee(
  employeeId: unknown,
  employees: HrEmployeeRef[] | undefined,
  errors: string[],
): { id: string; name: string; branchId: string } | null {
  const id = text(employeeId);
  if (!id) {
    errors.push('Select an employee. No record was saved.');
    return null;
  }
  if (HR_PLACEHOLDER_EMPLOYEE_IDS.includes(id.toLowerCase()) || id.length < 3) {
    errors.push(`"${id}" is not a real employee id. Select an employee from the directory.`);
    return null;
  }
  const employee = (employees || []).find((item) => text(item?.id) === id);
  if (!employee) {
    errors.push('The selected employee is not in the staff directory. Reload the page and select the employee again.');
    return null;
  }
  const branchId = text(employee.branchId);
  if (!branchId) {
    errors.push('The employee record has no branch. Correct the staff record before saving HR records for this employee.');
    return null;
  }
  if (branchId.toUpperCase() === HR_ALL_BRANCH) {
    errors.push('The employee record is stored under branch ALL. Move the employee to a real branch first.');
    return null;
  }
  return { id, name: text(employee.name) || id, branchId };
}

function checkContext(context: HrWriteContext, errors: string[]) {
  const id = text(context?.id);
  if (!id) {
    errors.push('A permanent record identity is required. The record was not saved.');
  }
  const now = text(context?.now);
  if (!now) {
    errors.push('A save timestamp is required. The record was not saved.');
  }
  return { id, now };
}

/** Duty assignment payload for `HR_RECORD_COLLECTIONS.duty`. */
export function buildDutyRecord(input: DutyInput, context: HrWriteContext): HrWriteResult {
  const errors: string[] = [];
  const { id, now } = checkContext(context, errors);
  const actor = actorIdentity(context?.actor, errors);
  const employee = resolveEmployee(input?.employeeId, context?.employees, errors);

  const dutyTitle = text(input?.dutyTitle);
  if (!dutyTitle) errors.push('Enter a duty title.');

  const frequency = text(input?.frequency) || 'daily';
  if (!DUTY_FREQUENCIES.includes(frequency as any)) {
    errors.push(`Frequency "${frequency}" is not a supported duty schedule.`);
  }

  const assignedDate = text(input?.assignedDate) || now.slice(0, 10);
  if (!isValidDateKey(assignedDate)) errors.push('The assignment date is not a valid date.');

  const dueDate = text(input?.dueDate);
  if (dueDate && !isValidDateKey(dueDate)) errors.push('The due date is not a valid date.');
  if (dueDate && isValidDateKey(assignedDate) && dueDate < assignedDate) {
    errors.push('The due date is before the assignment date.');
  }

  if (errors.length || !employee) return fail(errors);

  return pass({
    id,
    employeeId: employee.id,
    employeeName: employee.name,
    branchId: employee.branchId,
    department: text(input?.department) || 'Administration',
    dutyTitle,
    description: text(input?.description),
    frequency,
    assignedDate,
    ...(dueDate ? { dueDate } : {}),
    assignedOfficerId: actor.uid,
    assignedOfficerName: text(input?.assignedOfficerName) || actor.name,
    status: 'pending',
    verificationStatus: 'pending',
    createdBy: actor.uid,
    createdByName: actor.name,
    createdAt: now,
    updatedAt: now,
    schemaVersion: HR_RECORD_SCHEMA_VERSION,
  });
}

/** Task allocation payload for `HR_RECORD_COLLECTIONS.task`. */
export function buildTaskRecord(input: TaskInput, context: HrWriteContext): HrWriteResult {
  const errors: string[] = [];
  const { id, now } = checkContext(context, errors);
  const actor = actorIdentity(context?.actor, errors);
  const employee = resolveEmployee(input?.employeeId, context?.employees, errors);

  const title = text(input?.title);
  if (!title) errors.push('Enter a task title.');

  const priority = text(input?.priority) || 'medium';
  if (!TASK_PRIORITIES.includes(priority as any)) {
    errors.push(`Priority "${priority}" is not a supported task priority.`);
  }

  const dueDate = text(input?.dueDate);
  if (dueDate && !isValidDateKey(dueDate)) errors.push('The due date is not a valid date.');

  if (errors.length || !employee) return fail(errors);

  return pass({
    id,
    title,
    description: text(input?.description),
    assignedEmployeeIds: [employee.id],
    assignedEmployeeNames: [employee.name],
    branchId: employee.branchId,
    department: text(input?.department) || 'General Administration',
    priority,
    dueDate: dueDate || now.slice(0, 10),
    status: 'todo',
    progressPercent: 0,
    verificationStatus: 'pending',
    createdBy: actor.uid,
    createdByName: actor.name,
    createdAt: now,
    updatedAt: now,
    schemaVersion: HR_RECORD_SCHEMA_VERSION,
  });
}

/** Unverified service entry payload for `HR_RECORD_COLLECTIONS.serviceEntry`. */
export function buildServiceEntryRecord(input: ServiceEntryInput, context: HrWriteContext): HrWriteResult {
  const errors: string[] = [];
  const { id, now } = checkContext(context, errors);
  const actor = actorIdentity(context?.actor, errors);
  const employee = resolveEmployee(input?.employeeId, context?.employees, errors);

  const entryType = text(input?.entryType);
  if (!entryType) errors.push('Select a service event type.');

  const entryDate = text(input?.entryDate);
  if (!entryDate) {
    errors.push('Enter the date of the service event.');
  } else if (!isValidDateKey(entryDate)) {
    errors.push('The service event date is not a valid date.');
  }

  const title = text(input?.title);
  if (!title) errors.push('Enter the subject of the service entry.');

  const rawBasicPay = input?.newBasicPay;
  const basicPayText = typeof rawBasicPay === 'number' ? String(rawBasicPay) : text(rawBasicPay);
  let newBasicPay: number | undefined;
  if (basicPayText) {
    const parsed = Number(basicPayText);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.push('The revised basic pay must be a number of zero or more.');
    } else {
      newBasicPay = parsed;
    }
  }

  if (errors.length || !employee) return fail(errors);

  return pass({
    id,
    employeeId: employee.id,
    employeeName: employee.name,
    branchId: employee.branchId,
    entryType,
    entryDate,
    title,
    description: text(input?.description),
    ...(text(input?.orderNumber) ? { orderNumber: text(input?.orderNumber) } : {}),
    ...(text(input?.newDesignation) ? { newDesignation: text(input?.newDesignation) } : {}),
    ...(newBasicPay !== undefined ? { newBasicPay } : {}),
    // A new entry carries no approval. The certifying authority is recorded
    // only by a separate verification step, never by the creator.
    authorizedBy: '',
    verificationStatus: 'pending',
    verifiedBy: null,
    verifiedAt: null,
    createdBy: actor.uid,
    createdByName: actor.name,
    createdAt: now,
    updatedAt: now,
    schemaVersion: HR_RECORD_SCHEMA_VERSION,
  });
}

export interface HrRecordLinkCounts {
  salaries?: number;
  attendancePeriods?: number;
  leaveApplications?: number;
  advances?: number;
  serviceEntries?: number;
  duties?: number;
  tasks?: number;
  documents?: number;
}

export const HR_DEPENDENCY_LABELS: Record<keyof HrRecordLinkCounts, string> = {
  salaries: 'Salary records',
  attendancePeriods: 'Attendance periods',
  leaveApplications: 'Leave applications',
  advances: 'Outstanding advances',
  serviceEntries: 'Service book entries',
  duties: 'Assigned duties',
  tasks: 'Allocated tasks',
  documents: 'Verified documents',
};

export interface EmployeeDeletionDecision {
  employeeId: string;
  allowed: boolean;
  blockers: { key: string; label: string; count: number }[];
  message: string;
}

/**
 * Permanent deletion is allowed only when the employee has no linked records.
 * A missing or empty employee id blocks deletion because identity is unknown.
 */
export function evaluateEmployeeDeletion(
  employeeId: string | null | undefined,
  links: HrRecordLinkCounts | null | undefined,
): EmployeeDeletionDecision {
  const cleanId = text(employeeId);
  const blockers: { key: string; label: string; count: number }[] = [];

  if (!cleanId) {
    blockers.push({ key: 'identity', label: 'Employee identity', count: 1 });
  }

  (Object.keys(HR_DEPENDENCY_LABELS) as (keyof HrRecordLinkCounts)[]).forEach((key) => {
    const count = Number(links?.[key] ?? 0);
    if (Number.isFinite(count) && count > 0) {
      blockers.push({ key, label: HR_DEPENDENCY_LABELS[key], count });
    }
  });

  const allowed = blockers.length === 0;
  const message = allowed
    ? 'No linked salary, attendance, leave, advance, service, duty, task or document records were found. Permanent deletion is permitted.'
    : `Permanent deletion is blocked. ${blockers
        .map((blocker) => `${blocker.label}: ${blocker.count}`)
        .join('; ')}. Use the employee separation and archive workflow instead.`;

  return { employeeId: cleanId, allowed, blockers, message };
}

export interface ServiceEntryVerificationView {
  verificationStatus?: string | null;
}

export interface ServiceBookCertification {
  total: number;
  verified: number;
  unverified: number;
  certified: boolean;
  statement: string;
}

/** A service book is certified only when every entry carries a verification. */
export function evaluateServiceBookCertification(
  entries: ServiceEntryVerificationView[] | null | undefined,
): ServiceBookCertification {
  const list = Array.isArray(entries) ? entries : [];
  const total = list.length;
  const verified = list.filter((entry) => text(entry?.verificationStatus).toLowerCase() === 'verified').length;
  const unverified = total - verified;
  const certified = total > 0 && unverified === 0;

  const statement = certified
    ? `Certified: all ${total} service entries carry a recorded verification.`
    : total === 0
      ? 'Not certified: no service entries are recorded for this employee.'
      : `Not certified: ${unverified} of ${total} service entries carry no recorded verification. Treat this list as unverified data.`;

  return { total, verified, unverified, certified, statement };
}

/** Label for a stored service entry, honest about pending verification. */
export function serviceEntryVerificationLabel(entry: ServiceEntryVerificationView | null | undefined): string {
  const status = text(entry?.verificationStatus).toLowerCase();
  if (status === 'verified') return 'Verified';
  if (status === 'rejected') return 'Rejected';
  if (status === 'expired') return 'Expired';
  return 'Pending verification';
}

/** Words used by the delete dialog when a record is linked. */
export function isLinkedRecord(value: unknown): boolean {
  return isTrueWord(String(value));
}
