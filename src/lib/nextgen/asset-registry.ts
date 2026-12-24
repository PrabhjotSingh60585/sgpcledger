/**
 * SGPC Ledger — asset QR token and custody history
 *
 * The printed QR code holds an opaque token, not the asset name, location or
 * custodian. A scan finds the asset in the existing fixed asset register and
 * shows its custody timeline. Custody events live on the asset record, so no
 * second master record is created.
 *
 * Framework-free so node:test can exercise it directly.
 */

export type AssetCustodyEventType = 'Issued' | 'Returned' | 'Transferred' | 'Verified' | 'Disposal Proposed';

export const ASSET_CUSTODY_EVENT_TYPES: AssetCustodyEventType[] = [
  'Issued',
  'Returned',
  'Transferred',
  'Verified',
  'Disposal Proposed',
];

export interface AssetCustodyEvent {
  id: string;
  type: AssetCustodyEventType;
  /** ISO timestamp. */
  at: string;
  custodianName: string;
  location: string;
  note: string;
  amount?: number;
  actorUid: string;
  actorName: string;
}

export type AssetCodeKind = 'token' | 'legacy' | 'invalid';

export interface AssetCodeResult {
  kind: AssetCodeKind;
  token: string | null;
  legacyTag: string | null;
}

const TOKEN_PATTERN = /^asset_[0-9a-f]{16}$/;
const LEGACY_TAG_PATTERN = /^SGPC-AST-\d{4}-\d+$/i;

function fnv1a(text: string, seed: number): string {
  let hash = seed >>> 0;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Opaque, stable token for one asset. The same seed always gives the same token. */
export function buildAssetToken(seed: string): string {
  const input = String(seed || '').trim().toLowerCase();
  return `asset_${fnv1a(input, 0x811c9dc5)}${fnv1a(input, 0x9e3779b9)}`;
}

/**
 * Read a scanned value. A QR token is the normal case; old labels that still
 * hold `SGPC_ASSET:tag|name|location` or a plain asset tag also work.
 */
export function normaliseAssetCode(input: unknown): AssetCodeResult {
  const text = String(input ?? '').trim();
  if (!text) return { kind: 'invalid', token: null, legacyTag: null };
  if (TOKEN_PATTERN.test(text)) return { kind: 'token', token: text, legacyTag: null };

  if (text.toUpperCase().startsWith('SGPC_ASSET:')) {
    const tag = text.slice('SGPC_ASSET:'.length).split('|')[0]?.trim() || '';
    return tag ? { kind: 'legacy', token: null, legacyTag: tag } : { kind: 'invalid', token: null, legacyTag: null };
  }

  if (LEGACY_TAG_PATTERN.test(text)) {
    return { kind: 'legacy', token: null, legacyTag: text.toUpperCase() };
  }

  return { kind: 'invalid', token: null, legacyTag: null };
}

function text(value: unknown): string {
  return String(value ?? '').trim();
}

/**
 * Append one custody event after checking it. A missing custodian blocks issue,
 * return and transfer. A disposal proposal needs a reason and a valid amount.
 */
export function addCustodyEvent(
  existing: AssetCustodyEvent[] | null | undefined,
  input: {
    type: AssetCustodyEventType;
    custodianName?: string;
    location?: string;
    note?: string;
    amount?: number | null;
    actorUid?: string;
    actorName?: string;
    at?: Date | string;
  }
): { valid: boolean; errors: string[]; events: AssetCustodyEvent[] } {
  const events = Array.isArray(existing) ? [...existing] : [];
  const errors: string[] = [];
  const type = input.type;
  const custodianName = text(input.custodianName);
  const note = text(input.note);

  if (!ASSET_CUSTODY_EVENT_TYPES.includes(type)) {
    errors.push('Choose a valid custody event type.');
  }
  if (['Issued', 'Returned', 'Transferred'].includes(type) && !custodianName) {
    errors.push('A custodian name is required for this event.');
  }
  if (note.length > 500) errors.push('The note must be 500 characters or fewer.');

  let amount: number | undefined;
  if (type === 'Disposal Proposed') {
    if (note.length < 10) errors.push('Give a disposal reason of at least 10 characters.');
    const requested = Number(input.amount);
    if (!Number.isFinite(requested) || requested < 0) {
      errors.push('Enter a valid expected disposal amount, or zero.');
    } else {
      amount = Math.round(requested * 100) / 100;
    }
  }

  if (errors.length > 0) return { valid: false, errors, events };

  const atDate = input.at instanceof Date ? input.at : input.at ? new Date(input.at) : new Date();
  const at = Number.isNaN(atDate.getTime()) ? new Date().toISOString() : atDate.toISOString();
  const event: AssetCustodyEvent = {
    id: `evt_${at.replace(/\D/g, '').slice(0, 14)}_${fnv1a(`${type}|${custodianName}|${at}`, 0x811c9dc5)}`,
    type,
    at,
    custodianName,
    location: text(input.location),
    note,
    ...(amount === undefined ? {} : { amount }),
    actorUid: text(input.actorUid),
    actorName: text(input.actorName),
  };

  return { valid: true, errors: [], events: [...events, event] };
}

/** Custodian after the latest issue, transfer or return. */
export function currentAssetCustodian(events: AssetCustodyEvent[] | null | undefined): string | null {
  const ordered = (Array.isArray(events) ? events : [])
    .filter((event) => ['Issued', 'Transferred', 'Returned'].includes(event.type))
    .sort((left, right) => String(left.at).localeCompare(String(right.at)));
  const last = ordered[ordered.length - 1];
  if (!last || last.type === 'Returned') return null;
  return last.custodianName || null;
}

export interface AssetCustodySummary {
  issued: number;
  returned: number;
  transferred: number;
  verified: number;
  disposalProposals: number;
  verifiedInLastYear: boolean;
}

export function summariseAssetCustody(
  events: AssetCustodyEvent[] | null | undefined,
  now: Date | string = new Date()
): AssetCustodySummary {
  const list = Array.isArray(events) ? events : [];
  const current = now instanceof Date ? now : new Date(now);
  const yearAgo = current.getTime() - 365 * 86400000;
  const verifiedDates = list
    .filter((event) => event.type === 'Verified')
    .map((event) => new Date(event.at).getTime())
    .filter((value) => Number.isFinite(value));

  return {
    issued: list.filter((event) => event.type === 'Issued').length,
    returned: list.filter((event) => event.type === 'Returned').length,
    transferred: list.filter((event) => event.type === 'Transferred').length,
    verified: verifiedDates.length,
    disposalProposals: list.filter((event) => event.type === 'Disposal Proposed').length,
    verifiedInLastYear: verifiedDates.some((value) => value >= yearAgo),
  };
}
