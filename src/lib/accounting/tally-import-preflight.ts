/**
 * Tally import preflight matching (Phase 1).
 *
 * Before a single Tally voucher is written, every voucher is matched against
 * everything the ERP already holds: the local Day Book, local Journal
 * Vouchers, server-posted journals and operational ERP documents (expenses,
 * bills, advances, receipts). A matched voucher is never posted again — the
 * existing ERP record keeps its own date, and the Tally voucher is recorded as
 * reconciled. Only vouchers with no counterpart are posted.
 *
 * Matching rules:
 *  - amount must be equal to the paisa;
 *  - the voucher date must be within the tolerance window (default ±7 days);
 *  - at least one accounting signal must agree: mapped account, voucher
 *    number, or a strong description/narration token.
 *
 * Vouchers also carry a deterministic fingerprint (Tally GUID when present).
 * A fingerprint that was already imported makes a re-import a no-op.
 */

import type { DayBookEntry, JournalVoucher } from '@/lib/types';

export type TallyPreflightSource =
  | 'DAY_BOOK'
  | 'JOURNAL'
  | 'SERVER_JOURNAL'
  | 'ERP_EXPENSE'
  | 'ERP_BILL'
  | 'ERP_ADVANCE'
  | 'ERP_RECEIPT';

export type TallyPreflightExistingEntry = {
  key: string;
  source: TallyPreflightSource;
  date: string;
  amount: number;
  /** Debit-side account ids / names / ledger names (any of them). */
  debitAccounts?: string[];
  /** Credit-side account ids / names / ledger names (any of them). */
  creditAccounts?: string[];
  voucherNumber?: string;
  label?: string;
};

export type TallyPreflightVoucherLine = {
  ledgerName: string;
  amount: number;
  isDebit: boolean;
  mappedAccountId?: string;
  mappedAccountName?: string;
};

export type TallyPreflightVoucher = {
  id: string;
  voucherNumber: string;
  date: string;
  guid?: string;
  narration?: string;
  voucherType?: string;
  totalDebit: number;
  entries: TallyPreflightVoucherLine[];
};

export type TallyPreflightStatus =
  | 'new'
  | 'exact_match'
  | 'date_shift_match'
  | 'already_imported'
  | 'ignored';

export type TallyPreflightDecisionAction =
  | 'link'
  | 'accept_tally_date'
  | 'post_new'
  | 'ignore';

/** An accountant's reconciliation decision for one Tally voucher. */
export type TallyPreflightDecision = {
  voucherId: string;
  fingerprint: string;
  action: TallyPreflightDecisionAction;
  decidedBy?: string;
  decidedAt?: string;
  reason?: string;
};

export type TallyPreflightDisposition = {
  voucherId: string;
  voucherNumber: string;
  date: string;
  amount: number;
  fingerprint: string;
  status: TallyPreflightStatus;
  /** Existing ERP / SGPC record this voucher maps to, when matched. */
  matchedEntry?: TallyPreflightExistingEntry;
  /** Calendar days between the Tally date and the matched ERP date. */
  dateDifferenceDays?: number;
  /** Which date survives: the ERP record is never re-dated by an import. */
  keptDate?: 'ERP' | 'TALLY';
  reason: string;
};

export type TallyPreflightResult = {
  dispositions: TallyPreflightDisposition[];
  newVoucherIds: string[];
  matchedCount: number;
  exactMatchCount: number;
  dateShiftMatchCount: number;
  alreadyImportedCount: number;
  ignoredCount: number;
  dateToleranceDays: number;
};

export type TallyPreflightInput = {
  vouchers: TallyPreflightVoucher[];
  existingEntries?: TallyPreflightExistingEntry[];
  importedFingerprints?: Iterable<string>;
  dateToleranceDays?: number;
  /** Extra keys (account id / name) for a Tally ledger name → any of them. */
  accountKeysByLedger?: Map<string, string[]> | Record<string, string[]>;
};

export const DEFAULT_TALLY_DATE_TOLERANCE_DAYS = 7;

export function normalizeTallyMatchKey(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const round2 = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

const isoDayOf = (value: unknown): string => {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/.exec(raw);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  return `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, '0')}-${String(parsed.getUTCDate()).padStart(2, '0')}`;
};

/** Whole calendar days between two dates; `null` when either date is unreadable. */
export function tallyDateDifferenceDays(left: unknown, right: unknown): number | null {
  const a = isoDayOf(left);
  const b = isoDayOf(right);
  if (!a || !b) return null;
  const ta = Date.parse(`${a}T00:00:00Z`);
  const tb = Date.parse(`${b}T00:00:00Z`);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return null;
  return Math.round(Math.abs(ta - tb) / 86_400_000);
}

function accountKeysForLine(
  line: TallyPreflightVoucherLine,
  keysByLedger?: Map<string, string[]> | Record<string, string[]>
): string[] {
  const keys = new Set<string>();
  const add = (value: unknown) => {
    const key = normalizeTallyMatchKey(value);
    if (key) keys.add(key);
  };
  add(line.mappedAccountId);
  add(line.mappedAccountName);
  add(line.ledgerName);
  const ledgerKey = normalizeTallyMatchKey(line.ledgerName);
  const extra = keysByLedger instanceof Map ? keysByLedger.get(ledgerKey) : keysByLedger?.[ledgerKey];
  (extra || []).forEach(add);
  return Array.from(keys);
}

function sidesOf(voucher: TallyPreflightVoucher, keysByLedger?: TallyPreflightInput['accountKeysByLedger']) {
  const debit = new Set<string>();
  const credit = new Set<string>();
  for (const line of voucher.entries || []) {
    const target = line.isDebit ? debit : credit;
    accountKeysForLine(line, keysByLedger).forEach(key => target.add(key));
  }
  return { debit: Array.from(debit), credit: Array.from(credit) };
}

function setsOverlap(a: string[], b: string[]): boolean {
  if (!a.length || !b.length) return false;
  const lookup = new Set(a);
  return b.some(key => lookup.has(key));
}

/**
 * Strong text signal: tokens of four or more characters, or a shared token of
 * at least six characters (e.g. "electricity"), or equal voucher numbers.
 */
function textSignal(a: string, b: string): boolean {
  const tokenize = (value: string) =>
    new Set(
      String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9\u0A00-\u0A7F]+/g, ' ')
        .split(' ')
        .filter(token => token.length >= 4)
    );
  const left = tokenize(a);
  const right = tokenize(b);
  if (!left.size || !right.size) return false;
  let shared = 0;
  let hasLongToken = false;
  left.forEach(token => {
    if (right.has(token)) {
      shared += 1;
      if (token.length >= 6) hasLongToken = true;
    }
  });
  return shared >= 2 || hasLongToken;
}

export function buildTallyVoucherFingerprint(
  voucher: Pick<TallyPreflightVoucher, 'id' | 'voucherNumber' | 'date' | 'guid' | 'totalDebit'> & {
    entries?: TallyPreflightVoucherLine[];
  },
  keysByLedger?: TallyPreflightInput['accountKeysByLedger']
): string {
  const guid = String(voucher.guid || '').trim();
  if (guid) return `guid:${guid.toLowerCase()}`;
  const sides = sidesOf({ ...voucher, entries: voucher.entries || [] } as TallyPreflightVoucher, keysByLedger);
  const debit = sides.debit.slice().sort().join('+');
  const credit = sides.credit.slice().sort().join('+');
  return [
    'v',
    normalizeTallyMatchKey(voucher.voucherNumber),
    isoDayOf(voucher.date) || String(voucher.date || ''),
    round2(voucher.totalDebit).toFixed(2),
    debit,
    credit,
  ].join('|');
}

type Candidate = {
  entry: TallyPreflightExistingEntry;
  dateDifferenceDays: number;
  accountMatch: boolean;
  voucherMatch: boolean;
  textMatch: boolean;
};

/**
 * Preflight every voucher against existing entries. Existing entries are
 * consumed at most once, so two Tally vouchers cannot both claim the same ERP
 * record.
 */
export function preflightTallyVouchers(input: TallyPreflightInput): TallyPreflightResult {
  const requested = Number(input.dateToleranceDays);
  const dateToleranceDays = Number.isFinite(requested)
    ? Math.max(0, Math.min(31, Math.trunc(requested)))
    : DEFAULT_TALLY_DATE_TOLERANCE_DAYS;
  const imported = new Set(Array.from(input.importedFingerprints || []));
  const existingEntries = input.existingEntries || [];
  const usedEntryKeys = new Set<string>();
  const dispositions: TallyPreflightDisposition[] = [];

  const ordered = [...input.vouchers].sort(
    (a, b) => isoDayOf(a.date).localeCompare(isoDayOf(b.date)) || String(a.voucherNumber).localeCompare(String(b.voucherNumber))
  );

  for (const voucher of ordered) {
    const sides = sidesOf(voucher, input.accountKeysByLedger);
    const fingerprint = buildTallyVoucherFingerprint(voucher, input.accountKeysByLedger);
    const amount = round2(voucher.totalDebit);

    if (imported.has(fingerprint)) {
      dispositions.push({
        voucherId: voucher.id,
        voucherNumber: voucher.voucherNumber,
        date: isoDayOf(voucher.date) || voucher.date,
        amount,
        fingerprint,
        status: 'already_imported',
        reason: 'This exact Tally voucher was already imported in an earlier batch. Nothing was posted again.',
      });
      continue;
    }

    const candidates: Candidate[] = [];
    for (const entry of existingEntries) {
      if (usedEntryKeys.has(entry.key)) continue;
      if (Math.abs(round2(entry.amount) - amount) >= 0.01) continue;
      const dateDifferenceDays = tallyDateDifferenceDays(entry.date, voucher.date);
      if (dateDifferenceDays === null || dateDifferenceDays > dateToleranceDays) continue;

      const accountMatch =
        setsOverlap(sides.debit, (entry.debitAccounts || []).map(normalizeTallyMatchKey)) ||
        setsOverlap(sides.credit, (entry.creditAccounts || []).map(normalizeTallyMatchKey));
      const voucherMatch =
        !!voucher.voucherNumber &&
        normalizeTallyMatchKey(voucher.voucherNumber) === normalizeTallyMatchKey(entry.voucherNumber);
      const textMatch = textSignal(
        `${voucher.voucherNumber} ${voucher.narration || ''} ${(voucher.entries || []).map(line => line.ledgerName).join(' ')}`,
        `${entry.voucherNumber || ''} ${entry.label || ''} ${(entry.debitAccounts || []).concat(entry.creditAccounts || []).join(' ')}`
      );

      if (!accountMatch && !voucherMatch && !textMatch) continue;
      candidates.push({ entry, dateDifferenceDays, accountMatch, voucherMatch, textMatch });
    }

    candidates.sort((a, b) => {
      const byDate = a.dateDifferenceDays - b.dateDifferenceDays;
      if (byDate !== 0) return byDate;
      const byVoucher = Number(b.voucherMatch) - Number(a.voucherMatch);
      if (byVoucher !== 0) return byVoucher;
      const byAccount = Number(b.accountMatch) - Number(a.accountMatch);
      if (byAccount !== 0) return byAccount;
      return a.entry.key.localeCompare(b.entry.key);
    });

    const best = candidates[0];
    if (best) {
      usedEntryKeys.add(best.entry.key);
      dispositions.push({
        voucherId: voucher.id,
        voucherNumber: voucher.voucherNumber,
        date: isoDayOf(voucher.date) || voucher.date,
        amount,
        fingerprint,
        status: best.dateDifferenceDays === 0 ? 'exact_match' : 'date_shift_match',
        matchedEntry: best.entry,
        dateDifferenceDays: best.dateDifferenceDays,
        keptDate: 'ERP',
        reason:
          best.dateDifferenceDays === 0
            ? `Already recorded as ${best.entry.source} (${best.entry.key}); ERP date kept, Tally voucher not posted again.`
            : `Matched ${best.entry.source} (${best.entry.key}) ${best.dateDifferenceDays} day(s) apart; ERP date ${isoDayOfIfPossible(best.entry.date)} kept, Tally voucher not posted again.`,
      });
      continue;
    }

    dispositions.push({
      voucherId: voucher.id,
      voucherNumber: voucher.voucherNumber,
      date: isoDayOf(voucher.date) || voucher.date,
      amount,
      fingerprint,
      status: 'new',
      reason: 'No matching SGPC or ERP entry inside the date tolerance; safe to post once.',
    });
  }

  return summarizePreflight(dispositions, dateToleranceDays);
}

function summarizePreflight(
  dispositions: TallyPreflightDisposition[],
  dateToleranceDays: number
): TallyPreflightResult {
  const matched = dispositions.filter(d => d.status === 'exact_match' || d.status === 'date_shift_match');
  return {
    dispositions,
    newVoucherIds: dispositions.filter(d => d.status === 'new').map(d => d.voucherId),
    matchedCount: matched.length,
    exactMatchCount: dispositions.filter(d => d.status === 'exact_match').length,
    dateShiftMatchCount: matched.filter(d => d.status === 'date_shift_match').length,
    alreadyImportedCount: dispositions.filter(d => d.status === 'already_imported').length,
    ignoredCount: dispositions.filter(d => d.status === 'ignored').length,
    dateToleranceDays,
  };
}

/**
 * Apply the accountant's decisions to a preflight result.
 *
 * - `link` (default) keeps the existing ERP entry and does not post the Tally
 *   voucher again; the ERP date survives.
 * - `accept_tally_date` also links, records the Tally date as the authoritative
 *   date in the decision audit, and keeps the ERP document for posting.
 * - `post_new` keeps both records and posts the Tally voucher as a new entry.
 * - `ignore` quarantines the Tally voucher: nothing is posted and it is listed
 *   in the reconciliation report.
 */
export function applyPreflightDecisions(
  result: TallyPreflightResult,
  decisions: TallyPreflightDecision[] | undefined | null
): TallyPreflightResult {
  if (!decisions || decisions.length === 0) return result;

  const byFingerprint = new Map<string, TallyPreflightDecision>();
  const byVoucherId = new Map<string, TallyPreflightDecision>();
  for (const decision of decisions) {
    if (decision.fingerprint) byFingerprint.set(decision.fingerprint, decision);
    if (decision.voucherId) byVoucherId.set(decision.voucherId, decision);
  }

  const dispositions = result.dispositions.map(disposition => {
    const decision = byFingerprint.get(disposition.fingerprint) || byVoucherId.get(disposition.voucherId);
    if (!decision || disposition.status === 'already_imported') return disposition;

    if (decision.action === 'ignore') {
      return {
        ...disposition,
        status: 'ignored' as const,
        keptDate: undefined,
        reason: decision.reason || 'Ignored by the accountant during reconciliation; nothing was posted.',
      };
    }

    if (decision.action === 'post_new') {
      return {
        ...disposition,
        status: 'new' as const,
        keptDate: undefined,
        reason: decision.reason || 'Accountant chose Keep Both: the Tally voucher is posted as a new entry.',
      };
    }

    if (decision.action === 'accept_tally_date') {
      if (disposition.status !== 'exact_match' && disposition.status !== 'date_shift_match') return disposition;
      return {
        ...disposition,
        keptDate: 'TALLY' as const,
        reason: decision.reason || 'Tally date adopted as the authoritative date; the existing ERP record stays linked and is not posted twice.',
      };
    }

    return disposition;
  });

  return summarizePreflight(dispositions, result.dateToleranceDays);
}

function isoDayOfIfPossible(value: unknown): string {
  return isoDayOf(value) || String(value ?? '');
}

/* ------------------------------------------------------------------------- */
/* Adapters from the stores the import runs against                          */
/* ------------------------------------------------------------------------- */

export function buildPreflightEntriesFromDayBook(
  entries: DayBookEntry[] | undefined | null
): TallyPreflightExistingEntry[] {
  return (entries || []).map((entry, index) => ({
    key: `DAY_BOOK:${entry.id || index}`,
    source: 'DAY_BOOK',
    date: String(entry.date || ''),
    amount: Number(entry.amount) || 0,
    debitAccounts: [entry.debitAccount].filter(Boolean) as string[],
    creditAccounts: [entry.creditAccount].filter(Boolean) as string[],
    voucherNumber: entry.voucherNumber,
    label: [entry.particulars, entry.voucherType].filter(Boolean).join(' '),
  }));
}

export function buildPreflightEntriesFromJournalVouchers(
  vouchers: JournalVoucher[] | undefined | null
): TallyPreflightExistingEntry[] {
  return (vouchers || []).map((voucher, index) => {
    const debitAccounts: string[] = [];
    const creditAccounts: string[] = [];
    let debit = 0;
    let credit = 0;
    for (const line of voucher.entries || []) {
      debit += Number(line.debit) || 0;
      credit += Number(line.credit) || 0;
      if ((Number(line.debit) || 0) > 0) {
        debitAccounts.push(line.accountId, line.accountName || '');
      }
      if ((Number(line.credit) || 0) > 0) {
        creditAccounts.push(line.accountId, line.accountName || '');
      }
    }
    return {
      key: `JOURNAL:${voucher.id || index}`,
      source: 'JOURNAL',
      date: String(voucher.date || ''),
      amount: debit || credit,
      debitAccounts: debitAccounts.filter(Boolean),
      creditAccounts: creditAccounts.filter(Boolean),
      voucherNumber: voucher.voucherNumber,
      label: [voucher.narration, voucher.referenceNumber].filter(Boolean).join(' '),
    };
  });
}

export function buildPreflightEntriesFromServerJournals(
  journals:
    | Array<{
        id: string;
        accountingDate?: string;
        date?: string;
        narration?: string;
        lines?: Array<{ accountId?: string; debit?: number; credit?: number }>;
      }>
    | undefined
    | null
): TallyPreflightExistingEntry[] {
  return (journals || []).map((journal, index) => {
    const debitAccounts: string[] = [];
    const creditAccounts: string[] = [];
    let debit = 0;
    let credit = 0;
    for (const line of journal.lines || []) {
      const d = Number(line.debit) || 0;
      const c = Number(line.credit) || 0;
      debit += d;
      credit += c;
      if (d > 0) debitAccounts.push(String(line.accountId || ''));
      if (c > 0) creditAccounts.push(String(line.accountId || ''));
    }
    return {
      key: `SERVER_JOURNAL:${journal.id || index}`,
      source: 'SERVER_JOURNAL',
      date: String(journal.accountingDate || journal.date || ''),
      amount: debit || credit,
      debitAccounts: debitAccounts.filter(Boolean),
      creditAccounts: creditAccounts.filter(Boolean),
      label: journal.narration,
    };
  });
}
