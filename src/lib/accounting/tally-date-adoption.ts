/**
 * "Adopt Tally date" reconciliation action (Phase 3 follow-up).
 *
 * Adopting the Tally date never creates a second ledger effect. Instead the
 * already-linked ERP record is re-dated to the Tally date:
 *
 * - Day Book rows and Journal Vouchers kept in the local ledger are re-dated in
 *   place (same row, same amount, one ledger effect).
 * - Server-posted journals and ERP source documents (expense, advance, receipt)
 *   are returned as pending adoptions for the caller to update through
 *   Firestore / the data context, because those records live outside this
 *   module. Each attempt is recorded in the date-adoption audit.
 */

import type { DayBookEntry, JournalVoucher } from '@/lib/types';
import { isAccountingDateLocked, type AccountingPeriod } from '@/lib/accounting-integration';
import type { TallyPreflightDecision, TallyPreflightDisposition } from './tally-import-preflight';

export type TallyDateAdoptionTarget =
  | 'LOCAL_LEDGER'
  | 'SERVER_JOURNAL'
  | 'ERP_DOCUMENT'
  | 'UNSUPPORTED';

export type TallyDateAdoption = {
  /** Matched entry source: DAY_BOOK | JOURNAL | SERVER_JOURNAL | ERP_*. */
  source: string;
  /** Stable matched-entry key, e.g. "DAY_BOOK:db-1". */
  key: string;
  /** Id of the record whose accounting date must change. */
  recordId: string;
  voucherId: string;
  voucherNumber: string;
  previousDate: string;
  tallyDate: string;
  target: TallyDateAdoptionTarget;
  applied: boolean;
  appliedAt?: string;
  appliedBy?: string;
  /** Why the adoption could not be applied, when it failed. */
  note?: string;
  /** Locked accounting period that blocked the adoption, when applicable. */
  blockedPeriod?: string;
};

export type TallyDateAdoptionContext = {
  batchId?: string;
  adoptedBy?: string;
  now?: string;
};

export type TallyDateAdoptionSplit = {
  dayBook: DayBookEntry[];
  journals: JournalVoucher[];
  adoptions: TallyDateAdoption[];
  localAppliedCount: number;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function splitMatchedKey(key: string): { source: string; recordId: string } {
  const separator = key.indexOf(':');
  if (separator < 0) return { source: '', recordId: key };
  return { source: key.slice(0, separator), recordId: key.slice(separator + 1) };
}

function targetForSource(source: string): TallyDateAdoptionTarget {
  if (source === 'DAY_BOOK' || source === 'JOURNAL') return 'LOCAL_LEDGER';
  if (source === 'SERVER_JOURNAL') return 'SERVER_JOURNAL';
  if (source === 'ERP_EXPENSE' || source === 'ERP_ADVANCE' || source === 'ERP_RECEIPT') return 'ERP_DOCUMENT';
  return 'UNSUPPORTED';
}

/**
 * Build the re-dating list for every voucher whose decision is
 * "Adopt Tally date". Decisions resolve by fingerprint first, then voucher id.
 */
export function collectTallyDateAdoptions(
  dispositions: TallyPreflightDisposition[] | undefined,
  decisions: TallyPreflightDecision[] | undefined
): TallyDateAdoption[] {
  const acceptedByFingerprint = new Set<string>();
  const acceptedByVoucherId = new Set<string>();
  for (const decision of decisions || []) {
    if (decision.action !== 'accept_tally_date') continue;
    if (decision.fingerprint) acceptedByFingerprint.add(decision.fingerprint);
    if (decision.voucherId) acceptedByVoucherId.add(decision.voucherId);
  }

  const adoptions: TallyDateAdoption[] = [];
  for (const disposition of dispositions || []) {
    if (!disposition.matchedEntry) continue;
    const accepted = disposition.keptDate === 'TALLY' ||
      acceptedByFingerprint.has(disposition.fingerprint) ||
      acceptedByVoucherId.has(disposition.voucherId);
    if (!accepted) continue;
    if (disposition.status === 'ignored' || disposition.status === 'new') continue;

    const { source, recordId } = splitMatchedKey(disposition.matchedEntry.key);
    const tallyDate = disposition.date;
    const previousDate = disposition.matchedEntry.date;
    if (!ISO_DATE.test(tallyDate) || !recordId) {
      adoptions.push({
        source,
        key: disposition.matchedEntry.key,
        recordId,
        voucherId: disposition.voucherId,
        voucherNumber: disposition.voucherNumber,
        previousDate,
        tallyDate,
        target: targetForSource(source),
        applied: false,
        note: 'The Tally date or matched record id is invalid, so the ERP date was left unchanged.',
      });
      continue;
    }

    adoptions.push({
      source,
      key: disposition.matchedEntry.key,
      recordId,
      voucherId: disposition.voucherId,
      voucherNumber: disposition.voucherNumber,
      previousDate,
      tallyDate,
      target: targetForSource(source),
      applied: false,
    });
  }
  return adoptions;
}

/**
 * Re-date local Day Book rows and Journal Vouchers in place. Amounts, accounts
 * and ids are untouched, so the ledger still carries exactly one effect.
 */
export function applyLocalTallyDateAdoptions(
  adoptions: TallyDateAdoption[],
  dayBookEntries: DayBookEntry[],
  journalVouchers: JournalVoucher[],
  context: TallyDateAdoptionContext = {}
): TallyDateAdoptionSplit {
  let dayBook = dayBookEntries;
  let journals = journalVouchers;
  let localAppliedCount = 0;
  const adoptedAt = context.now || new Date().toISOString();

  const updateRow = <T extends { id: string; date: string; dateAdoption?: DayBookEntry['dateAdoption'] }>(
    rows: T[],
    rowId: string,
    adoption: TallyDateAdoption
  ): { rows: T[]; updated: boolean } => {
    const index = rows.findIndex(row => row.id === rowId);
    if (index < 0) return { rows, updated: false };
    const next = rows.slice();
    next[index] = {
      ...rows[index],
      date: adoption.tallyDate,
      dateAdoption: {
        previousDate: adoption.previousDate,
        adoptedDate: adoption.tallyDate,
        source: 'TALLY',
        batchId: context.batchId,
        adoptedBy: context.adoptedBy,
        adoptedAt,
      },
    };
    return { rows: next, updated: true };
  };

  const resolved = adoptions.map(adoption => {
    // Refused adoptions (locked period, invalid date, unsupported target) must
    // never touch the ledger.
    if (adoption.note || adoption.blockedPeriod || adoption.applied) return adoption;
    if (adoption.target !== 'LOCAL_LEDGER') return adoption;
    if (adoption.source === 'DAY_BOOK') {
      const result = updateRow(dayBook, adoption.recordId, adoption);
      if (!result.updated) {
        return { ...adoption, note: 'The matched Day Book row no longer exists; the ERP date was left unchanged.' };
      }
      dayBook = result.rows;
      localAppliedCount += 1;
      return { ...adoption, applied: true, appliedAt: adoptedAt, appliedBy: context.adoptedBy };
    }
    if (adoption.source === 'JOURNAL') {
      const result = updateRow(journals, adoption.recordId, adoption);
      if (!result.updated) {
        return { ...adoption, note: 'The matched Journal Voucher no longer exists; the ERP date was left unchanged.' };
      }
      journals = result.rows;
      localAppliedCount += 1;
      return { ...adoption, applied: true, appliedAt: adoptedAt, appliedBy: context.adoptedBy };
    }
    return adoption;
  });

  return { dayBook, journals, adoptions: resolved, localAppliedCount };
}


/**
 * Refuse to adopt a Tally date that falls in a locked or closed accounting
 * period. This runs before any local re-dating and is also enforced by the
 * server route for posted journals.
 */
export function blockTallyDateAdoptionsInLockedPeriods(
  adoptions: TallyDateAdoption[],
  lockedPeriods: AccountingPeriod[] | undefined,
  context: TallyDateAdoptionContext = {}
): TallyDateAdoption[] {
  if (!lockedPeriods || lockedPeriods.length === 0) return adoptions;
  const now = context.now || new Date().toISOString();
  return adoptions.map(adoption => {
    if (adoption.applied || adoption.target === 'UNSUPPORTED') return adoption;
    if (!ISO_DATE.test(adoption.tallyDate)) return adoption;
    const { isLocked, lockedPeriod } = isAccountingDateLocked(adoption.tallyDate, lockedPeriods);
    if (!isLocked) return adoption;
    const periodName = lockedPeriod?.name || lockedPeriod?.id || adoption.tallyDate.slice(0, 7);
    return {
      ...adoption,
      applied: false,
      blockedPeriod: periodName,
      appliedAt: now,
      appliedBy: context.adoptedBy,
      note:
        'Accounting period \'' + periodName + '\' is locked. Adopting the Tally date ' +
        adoption.tallyDate + ' is refused; the linked record keeps ' + adoption.previousDate +
        '. Unlock the period in Accounting Periods or post an authorized adjustment voucher.',
    };
  });
}

/** Human-readable summary used by the import result message and the audit log. */
export function summarizeTallyDateAdoptions(adoptions: TallyDateAdoption[]): string {
  if (!adoptions.length) return '';
  const applied = adoptions.filter(adoption => adoption.applied).length;
  const pending = adoptions.length - applied;
  return (
    ' Tally date adopted for ' + adoptions.length + ' transaction(s)' +
    (applied ? ' — ' + applied + ' record(s) re-dated' : '') +
    (pending ? '; ' + pending + ' record(s) awaiting remote update.' : '.')
  );
}
