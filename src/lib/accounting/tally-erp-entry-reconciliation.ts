/**
 * SGPC Ledger — Tally ⇄ ERP entry reconciliation
 * ─────────────────────────────────────────────────────────────────────────────
 * Builds the single reconciliation ledger used by the dedicated accounting tab:
 * every imported (Tally) entry and every ERP-generated entry, paired into one
 * row when they represent the same transaction so nothing is counted twice.
 *
 * A pair is created either by a manual mapping saved by the accountant or by an
 * automatic match (same amount plus same date, voucher number or Dr/Cr pair).
 */

import type { DayBookEntry, JournalVoucher } from '@/lib/types';

export type ReconciliationSide = 'TALLY' | 'ERP';

export type ReconciliationEntry = {
  key: string;
  side: ReconciliationSide;
  date: string;
  voucherNumber: string;
  narration: string;
  debitAccount: string;
  creditAccount: string;
  amount: number;
  source: string;
};

export type TallyErpEntryMapping = {
  tallyKey: string;
  erpKey: string;
  createdAt?: string;
};

export type ReconciliationMatchKind = 'manual' | 'automatic';

export type ReconciliationRowStatus = 'matched' | 'tally_only' | 'erp_only';

export type ReconciliationRow = {
  id: string;
  status: ReconciliationRowStatus;
  matchKind: ReconciliationMatchKind | null;
  tally?: ReconciliationEntry;
  erp?: ReconciliationEntry;
  amountDifference: number;
};

export type EntryReconciliationSummary = {
  tallyCount: number;
  erpCount: number;
  matchedCount: number;
  tallyOnlyCount: number;
  erpOnlyCount: number;
  tallyAmount: number;
  erpAmount: number;
  matchedAmount: number;
  tallyOnlyAmount: number;
  erpOnlyAmount: number;
  autoMatchedCount: number;
  manualMatchedCount: number;
};

export type EntryReconciliation = {
  rows: ReconciliationRow[];
  tallyEntries: ReconciliationEntry[];
  erpEntries: ReconciliationEntry[];
  summary: EntryReconciliationSummary;
};

export type ServerJournalInput = {
  id: string;
  accountingDate: string;
  narration?: string;
  lines: Array<{ accountId: string; debit: number; credit: number }>;
};

export type EntryReconciliationInput = {
  journalVouchers?: JournalVoucher[];
  dayBookEntries?: DayBookEntry[];
  serverJournals?: ServerJournalInput[];
  mappings?: TallyErpEntryMapping[];
};

const round2 = (value: number) => Math.round((Number(value) || 0) * 100) / 100;
const normalise = (value: unknown) => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

/** Ids written by the Tally importer: imported day book rows and imported vouchers. */
function isImportedId(id: string | undefined): boolean {
  return /^(tdb-|tally|tjv-|tjb-)/i.test(String(id || ''));
}

export function buildEntryReconciliation(input: EntryReconciliationInput): EntryReconciliation {
  const journalVouchers = input.journalVouchers || [];
  const dayBookEntries = input.dayBookEntries || [];
  const serverJournals = input.serverJournals || [];
  const mappings = input.mappings || [];

  const importedVoucherNumbers = new Set<string>();
  dayBookEntries.forEach(entry => {
    if (isImportedId(entry.id) || isImportedId(entry.sourceId)) {
      importedVoucherNumbers.add(normalise(entry.voucherNumber || entry.voucherNo));
    }
  });

  const tallyEntries: ReconciliationEntry[] = [];
  const erpEntries: ReconciliationEntry[] = [];

  journalVouchers.forEach(jv => {
    const isTally =
      isImportedId(jv.id) ||
      importedVoucherNumbers.has(normalise(jv.voucherNumber)) ||
      /tally/i.test(String(jv.preparedBy || '')) ||
      /tally/i.test(String(jv.narration || ''));
    const debits = (jv.entries || []).filter(entry => Number(entry.debit) > 0);
    const credits = (jv.entries || []).filter(entry => Number(entry.credit) > 0);
    const amount = round2(debits.reduce((sum, entry) => sum + (Number(entry.debit) || 0), 0));
    const entry: ReconciliationEntry = {
      key: `jv:${jv.id}`,
      side: isTally ? 'TALLY' : 'ERP',
      date: String(jv.date || ''),
      voucherNumber: String(jv.voucherNumber || ''),
      narration: String(jv.narration || ''),
      debitAccount: debits.map(item => item.accountName || item.accountId).join(' / ') || '—',
      creditAccount: credits.map(item => item.accountName || item.accountId).join(' / ') || '—',
      amount,
      source: isTally ? 'Tally imported voucher' : 'ERP journal voucher',
    };
    (isTally ? tallyEntries : erpEntries).push(entry);
  });

  dayBookEntries.forEach(entry => {
    const isTally = isImportedId(entry.id) || isImportedId(entry.sourceId);
    const row: ReconciliationEntry = {
      key: `db:${entry.id}`,
      side: isTally ? 'TALLY' : 'ERP',
      date: String(entry.date || ''),
      voucherNumber: String(entry.voucherNumber || entry.voucherNo || ''),
      narration: String(entry.particulars || ''),
      debitAccount: String(entry.debitAccount || '—'),
      creditAccount: String(entry.creditAccount || '—'),
      amount: round2(Number(entry.amount) || 0),
      source: isTally ? 'Tally imported day book' : `ERP day book · ${String(entry.sourceType || 'manual')}`,
    };
    (isTally ? tallyEntries : erpEntries).push(row);
  });

  serverJournals.forEach(journal => {
    const lines = journal.lines || [];
    const debits = lines.filter(line => Number(line.debit) > 0);
    const credits = lines.filter(line => Number(line.credit) > 0);
    erpEntries.push({
      key: `srv:${journal.id}`,
      side: 'ERP',
      date: String(journal.accountingDate || ''),
      voucherNumber: String(journal.id || ''),
      narration: String(journal.narration || ''),
      debitAccount: debits.map(line => line.accountId).join(' / ') || '—',
      creditAccount: credits.map(line => line.accountId).join(' / ') || '—',
      amount: round2(debits.reduce((sum, line) => sum + (Number(line.debit) || 0), 0)),
      source: 'ERP server journal',
    });
  });

  const erpByKey = new Map(erpEntries.map(entry => [entry.key, entry]));
  const usedErpKeys = new Set<string>();
  const rows: ReconciliationRow[] = [];

  const matchFor = (tally: ReconciliationEntry, manualKey?: string): { erp?: ReconciliationEntry; kind: ReconciliationMatchKind | null } => {
    if (manualKey) {
      const manual = erpByKey.get(manualKey);
      if (manual) return { erp: manual, kind: 'manual' };
    }
    const automatic = erpEntries.find(candidate => {
      if (usedErpKeys.has(candidate.key)) return false;
      if (Math.abs(candidate.amount - tally.amount) >= 0.01) return false;
      if (candidate.date === tally.date) return true;
      if (tally.voucherNumber && normalise(candidate.voucherNumber) === normalise(tally.voucherNumber)) return true;
      return (
        normalise(candidate.debitAccount) === normalise(tally.debitAccount) &&
        normalise(candidate.creditAccount) === normalise(tally.creditAccount)
      );
    });
    return automatic ? { erp: automatic, kind: 'automatic' } : { kind: null };
  };

  const manualByTally = new Map<string, string>();
  mappings.forEach(mapping => {
    if (mapping.tallyKey && mapping.erpKey) manualByTally.set(mapping.tallyKey, mapping.erpKey);
  });

  // Manual mappings win, so an accountant's decision is never overridden.
  tallyEntries.forEach(tally => {
    const manualKey = manualByTally.get(tally.key);
    if (!manualKey) return;
    const manual = erpByKey.get(manualKey);
    if (!manual || usedErpKeys.has(manual.key)) return;
    usedErpKeys.add(manual.key);
    rows.push({
      id: tally.key,
      status: 'matched',
      matchKind: 'manual',
      tally,
      erp: manual,
      amountDifference: round2(tally.amount - manual.amount),
    });
  });

  const matchedTallyKeys = new Set(rows.map(row => row.tally?.key));

  tallyEntries.forEach(tally => {
    if (matchedTallyKeys.has(tally.key)) return;
    const { erp, kind } = matchFor(tally, manualByTally.get(tally.key));
    if (erp) usedErpKeys.add(erp.key);
    rows.push({
      id: tally.key,
      status: erp ? 'matched' : 'tally_only',
      matchKind: kind,
      tally,
      erp,
      amountDifference: erp ? round2(tally.amount - erp.amount) : 0,
    });
  });

  erpEntries.forEach(erp => {
    if (usedErpKeys.has(erp.key)) return;
    rows.push({
      id: erp.key,
      status: 'erp_only',
      matchKind: null,
      erp,
      amountDifference: 0,
    });
  });

  rows.sort((a, b) => {
    const dateA = a.tally?.date || a.erp?.date || '';
    const dateB = b.tally?.date || b.erp?.date || '';
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    return Math.abs(b.tally?.amount || b.erp?.amount || 0) - Math.abs(a.tally?.amount || a.erp?.amount || 0);
  });

  const matchedRows = rows.filter(row => row.status === 'matched');
  const tallyOnlyRows = rows.filter(row => row.status === 'tally_only');
  const erpOnlyRows = rows.filter(row => row.status === 'erp_only');

  const summary: EntryReconciliationSummary = {
    tallyCount: tallyEntries.length,
    erpCount: erpEntries.length,
    matchedCount: matchedRows.length,
    tallyOnlyCount: tallyOnlyRows.length,
    erpOnlyCount: erpOnlyRows.length,
    tallyAmount: round2(tallyEntries.reduce((sum, entry) => sum + entry.amount, 0)),
    erpAmount: round2(erpEntries.reduce((sum, entry) => sum + entry.amount, 0)),
    matchedAmount: round2(matchedRows.reduce((sum, row) => sum + Math.min(row.tally?.amount || 0, row.erp?.amount || 0), 0)),
    tallyOnlyAmount: round2(tallyOnlyRows.reduce((sum, row) => sum + (row.tally?.amount || 0), 0)),
    erpOnlyAmount: round2(erpOnlyRows.reduce((sum, row) => sum + (row.erp?.amount || 0), 0)),
    autoMatchedCount: matchedRows.filter(row => row.matchKind === 'automatic').length,
    manualMatchedCount: matchedRows.filter(row => row.matchKind === 'manual').length,
  };

  return { rows, tallyEntries, erpEntries, summary };
}

/** Unmatched ERP candidates offered for a manual mapping, best match first. */
export function findEntryMatchCandidates(
  reconciliation: EntryReconciliation,
  tally: ReconciliationEntry,
): ReconciliationEntry[] {
  const matchedErpKeys = new Set(
    reconciliation.rows
      .filter(row => row.status === 'matched' && row.erp)
      .map(row => row.erp!.key),
  );
  return reconciliation.erpEntries
    .filter(entry => !matchedErpKeys.has(entry.key))
    .sort((a, b) => {
      const score = (entry: ReconciliationEntry) => {
        let value = 0;
        if (Math.abs(entry.amount - tally.amount) < 0.01) value -= 10;
        if (entry.date === tally.date) value -= 5;
        if (normalise(entry.voucherNumber) === normalise(tally.voucherNumber) && tally.voucherNumber) value -= 5;
        return value;
      };
      return score(a) - score(b);
    });
}
