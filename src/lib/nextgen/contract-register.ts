/**
 * SGPC Ledger — contract register
 *
 * Vendor and service contracts with a content version hash, milestones and
 * renewal dates. The register never posts money and never replaces the
 * purchase approval chain. A missing value or end date is "unavailable",
 * never zero or active.
 *
 * Framework-free so node:test can exercise it directly.
 */

export type ContractStoredStatus = 'Draft' | 'Active' | 'Terminated';
export type ContractMilestoneStatus = 'Pending' | 'Met';
export type ContractBucket = 'Draft' | 'Active' | 'Expiring' | 'Expired' | 'Terminated';

export interface ContractMilestone {
  id: string;
  title: string;
  dueDate: string;
  status: ContractMilestoneStatus;
}

export interface ContractVersionEntry {
  version: number;
  hash: string;
  changedAt: string;
}

export interface ContractRecord {
  id?: string;
  branchId?: string;
  title: string;
  counterpartyId?: string;
  counterpartyName: string;
  category?: string;
  startDate: string;
  /** Blank for an open-ended contract. */
  endDate?: string;
  value?: number | null;
  renewalNoticeDays?: number;
  slaDays?: number | null;
  status?: ContractStoredStatus;
  milestones?: ContractMilestone[];
  version?: number;
  versionHash?: string;
  versionHistory?: ContractVersionEntry[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}

function validIsoDate(value: unknown): string | null {
  const date = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ? null : date;
}

function money(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? Math.round(numeric * 100) / 100 : null;
}

function hash(textInput: string, seed: number): string {
  let value = seed >>> 0;
  for (let index = 0; index < textInput.length; index++) {
    value ^= textInput.charCodeAt(index);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value.toString(16).padStart(8, '0');
}

function amendmentPayload(record: Partial<ContractRecord>): string {
  const milestones = (Array.isArray(record.milestones) ? record.milestones : [])
    .map((mile) => ({
      id: text(mile.id),
      title: text(mile.title),
      dueDate: text(mile.dueDate),
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
  return JSON.stringify({
    title: text(record.title).toLowerCase(),
    counterpartyName: text(record.counterpartyName).toLowerCase(),
    category: text(record.category).toLowerCase(),
    startDate: text(record.startDate),
    endDate: text(record.endDate),
    value: money(record.value),
    renewalNoticeDays: Number(record.renewalNoticeDays ?? 30),
    slaDays: record.slaDays === null || record.slaDays === undefined ? null : Number(record.slaDays),
    milestones,
  });
}

/** Short content hash of the material contract terms. */
export function contractVersionHash(record: Partial<ContractRecord>): string {
  const payload = amendmentPayload(record);
  return `${hash(payload, 0x811c9dc5)}${hash(payload, 0x9e3779b9)}`;
}

/**
 * Compare a draft with the stored contract. A change to a material term raises
 * the version and keeps the previous hash. A status-only change does not.
 */
export function nextContractVersion(
  existing: Partial<ContractRecord> | null | undefined,
  draft: Partial<ContractRecord>,
  at: string = new Date().toISOString()
): { version: number; versionHash: string; versionHistory: ContractVersionEntry[]; changed: boolean } {
  const versionHash = contractVersionHash(draft);
  const history = Array.isArray(existing?.versionHistory) ? [...existing!.versionHistory!] : [];
  const previousHash = text(existing?.versionHash);
  const previousVersion = Number(existing?.version ?? 0) || 0;

  if (!previousHash) {
    return { version: Math.max(1, previousVersion || 1), versionHash, versionHistory: history, changed: true };
  }
  if (previousHash === versionHash) {
    return { version: previousVersion, versionHash, versionHistory: history, changed: false };
  }

  const version = previousVersion + 1;
  history.push({ version: previousVersion, hash: previousHash, changedAt: at });
  return { version, versionHash, versionHistory: history, changed: true };
}

/** Check a contract before it is saved. */
export function validateContract(record: Partial<ContractRecord>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (text(record.title).length < 3) errors.push('Give the contract a title of at least 3 characters.');
  if (text(record.title).length > 160) errors.push('The title must be 160 characters or fewer.');
  if (!text(record.counterpartyName)) errors.push('Name the vendor or counterparty.');

  const startDate = validIsoDate(record.startDate);
  if (!startDate) errors.push('Set a valid start date.');
  const endRaw = text(record.endDate);
  const endDate = endRaw ? validIsoDate(endRaw) : null;
  if (endRaw && !endDate) errors.push('Set a valid end date, or leave it blank for open-ended.');
  if (startDate && endDate && endDate < startDate) errors.push('The end date cannot be before the start date.');

  if (record.value !== null && record.value !== undefined && record.value !== ('' as unknown)) {
    if (money(record.value) === null) errors.push('The contract value must be zero or more.');
  }

  const notice = Number(record.renewalNoticeDays ?? 30);
  if (!Number.isInteger(notice) || notice < 0 || notice > 365) {
    errors.push('The renewal notice must be a whole number of days from 0 to 365.');
  }

  if (record.slaDays !== null && record.slaDays !== undefined) {
    const sla = Number(record.slaDays);
    if (!Number.isInteger(sla) || sla < 0 || sla > 365) errors.push('The SLA must be a whole number of days from 0 to 365.');
  }

  const milestones = Array.isArray(record.milestones) ? record.milestones : [];
  if (milestones.length > 30) errors.push('A contract can have at most 30 milestones.');
  const seen = new Set<string>();
  for (const milestone of milestones) {
    const id = text(milestone?.id);
    if (!id) errors.push('Every milestone needs an id.');
    else if (seen.has(id)) errors.push(`Duplicate milestone id: ${id}.`);
    seen.add(id);
    if (!text(milestone?.title)) errors.push(`Milestone ${id || '(no id)'} needs a title.`);
    const due = validIsoDate(milestone?.dueDate);
    if (!due) errors.push(`Milestone "${text(milestone?.title) || id}" needs a valid due date.`);
    else if (startDate && due < startDate) errors.push(`Milestone "${text(milestone?.title) || id}" falls before the contract start.`);
  }

  return { valid: errors.length === 0, errors };
}

export interface ContractAssessment {
  bucket: ContractBucket;
  hasEndDate: boolean;
  daysUntilEnd: number | null;
  renewalDue: boolean;
  milestoneOverdue: number;
}

/** Derive the live status from stored status and the end date. */
export function assessContract(record: Partial<ContractRecord>, today: Date | string = new Date()): ContractAssessment {
  const stored = text(record.status || 'Active').toLowerCase();
  const end = validIsoDate(record.endDate);
  const todayDate = today instanceof Date ? today : new Date(today);
  const todayStart = Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth(), todayDate.getUTCDate());
  const endStart = end ? Date.parse(`${end}T00:00:00Z`) : Number.NaN;
  const hasEndDate = end !== null && Number.isFinite(endStart);
  const daysUntilEnd = hasEndDate ? Math.round((endStart - todayStart) / 86400000) : null;
  const notice = Number(record.renewalNoticeDays ?? 30);

  let bucket: ContractBucket;
  if (stored === 'draft') bucket = 'Draft';
  else if (stored === 'terminated') bucket = 'Terminated';
  else if (daysUntilEnd !== null && daysUntilEnd < 0) bucket = 'Expired';
  else if (daysUntilEnd !== null && daysUntilEnd <= Math.max(0, notice)) bucket = 'Expiring';
  else bucket = 'Active';

  const milestoneOverdue = (Array.isArray(record.milestones) ? record.milestones : []).filter((milestone) => {
    if (milestone?.status === 'Met') return false;
    const due = validIsoDate(milestone?.dueDate);
    return due !== null && Date.parse(`${due}T00:00:00Z`) < todayStart;
  }).length;

  return {
    bucket,
    hasEndDate,
    daysUntilEnd,
    renewalDue: bucket === 'Expiring' || bucket === 'Expired',
    milestoneOverdue,
  };
}

export interface ContractSummary {
  total: number;
  draft: number;
  active: number;
  expiring: number;
  expired: number;
  terminated: number;
  renewalDue: number;
  milestoneOverdue: number;
  /** Null when no expiring or expired contract has a recorded value. */
  valueAtRisk: number | null;
  valueMissing: number;
}

export function summariseContracts(
  records: ContractRecord[] | null | undefined,
  today: Date | string = new Date()
): ContractSummary {
  const list = Array.isArray(records) ? records : [];
  const summary: ContractSummary = {
    total: list.length,
    draft: 0,
    active: 0,
    expiring: 0,
    expired: 0,
    terminated: 0,
    renewalDue: 0,
    milestoneOverdue: 0,
    valueAtRisk: null,
    valueMissing: 0,
  };
  let knownValue = 0;
  let knownCount = 0;

  for (const record of list) {
    const assessment = assessContract(record, today);
    if (assessment.bucket === 'Draft') summary.draft += 1;
    else if (assessment.bucket === 'Expiring') summary.expiring += 1;
    else if (assessment.bucket === 'Expired') summary.expired += 1;
    else if (assessment.bucket === 'Terminated') summary.terminated += 1;
    else summary.active += 1;

    if (assessment.renewalDue) {
      summary.renewalDue += 1;
      const value = money(record.value);
      if (value === null) summary.valueMissing += 1;
      else {
        knownValue += value;
        knownCount += 1;
      }
    }
    summary.milestoneOverdue += assessment.milestoneOverdue;
  }

  summary.valueAtRisk = knownCount > 0 ? Math.round(knownValue * 100) / 100 : null;
  return summary;
}

export interface ContractWatchRow {
  id: string;
  branchId: string;
  title: string;
  counterpartyName: string;
  dueDate: string;
  daysUntilEnd: number | null;
  bucket: ContractBucket;
  value: number | null;
  milestoneOverdue: number;
}

/** Expiring and expired contracts, nearest end date first. */
export function contractRenewalWatchlist(
  records: ContractRecord[] | null | undefined,
  today: Date | string = new Date(),
  limit = 10
): ContractWatchRow[] {
  const rows: ContractWatchRow[] = [];
  for (const record of Array.isArray(records) ? records : []) {
    const assessment = assessContract(record, today);
    if (!assessment.renewalDue) continue;
    rows.push({
      id: text(record.id),
      branchId: text(record.branchId) || 'Unassigned',
      title: text(record.title) || 'Untitled contract',
      counterpartyName: text(record.counterpartyName),
      dueDate: validIsoDate(record.endDate) || '',
      daysUntilEnd: assessment.daysUntilEnd,
      bucket: assessment.bucket,
      value: money(record.value),
      milestoneOverdue: assessment.milestoneOverdue,
    });
  }

  rows.sort((left, right) => {
    if (left.daysUntilEnd === null && right.daysUntilEnd === null) return left.title.localeCompare(right.title);
    if (left.daysUntilEnd === null) return 1;
    if (right.daysUntilEnd === null) return -1;
    return left.daysUntilEnd - right.daysUntilEnd;
  });

  return rows.slice(0, Math.max(0, limit));
}

export interface MilestoneRow extends ContractMilestone {
  overdue: boolean;
  daysUntilDue: number | null;
}

/** Milestones for one contract, open items first and earliest due first. */
export function contractMilestoneRows(
  record: Partial<ContractRecord>,
  today: Date | string = new Date()
): MilestoneRow[] {
  const todayDate = today instanceof Date ? today : new Date(today);
  const todayStart = Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth(), todayDate.getUTCDate());
  return (Array.isArray(record.milestones) ? record.milestones : [])
    .map((milestone) => {
      const due = validIsoDate(milestone?.dueDate);
      const dueStart = due ? Date.parse(`${due}T00:00:00Z`) : Number.NaN;
      const daysUntilDue = Number.isFinite(dueStart) ? Math.round((dueStart - todayStart) / 86400000) : null;
      return {
        id: text(milestone?.id),
        title: text(milestone?.title),
        dueDate: due || '',
        status: milestone?.status === 'Met' ? 'Met' : 'Pending',
        overdue: milestone?.status !== 'Met' && daysUntilDue !== null && daysUntilDue < 0,
        daysUntilDue,
      } as MilestoneRow;
    })
    .sort((left, right) => {
      if (left.status !== right.status) return left.status === 'Met' ? 1 : -1;
      if (left.daysUntilDue === null && right.daysUntilDue === null) return left.title.localeCompare(right.title);
      if (left.daysUntilDue === null) return 1;
      if (right.daysUntilDue === null) return -1;
      return left.daysUntilDue - right.daysUntilDue;
    });
}
