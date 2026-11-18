'use client';

import { ledgerTokens, normalizeLedgerName, roundToPaise } from './tally-matching-engine';

/**
 * Reconciliation row maths for Phase 5.
 *
 * A Tally trial-balance line with no ERP head is a real difference, not a row to
 * hide: it is reported as `tally-only` with its signed amount and counted in the
 * period's total absolute difference, so it must be acknowledged before sign-off.
 */

export type ReconciliationSource = 'both' | 'tally-only' | 'erp-only';

export type ReconciliationRow = {
  accountId: string;
  code: string;
  name: string;
  erpNet: number;
  tallyNet: number;
  difference: number;
  source: ReconciliationSource;
};

export type TallyBalanceLine = {
  name: string;
  code?: string;
  openingBalance?: number;
  openingType?: 'Dr' | 'Cr';
};

export type ErpLedgerTotal = { accountId: string; net: number };

export type ReconciliationAccount = { id: string; code: string; name: string };

export type ReconciliationSummary = {
  rows: ReconciliationRow[];
  /** Tally ledgers that could not be tied to any ERP head — always surfaced. */
  unmatchedTallyCount: number;
  unmatchedTallyAmount: number;
  totalAbsDifference: number;
};

/** Tally captions often add "A/c", "Ledger" or punctuation; compare the meaningful words. */
function accountNameKey(value: string): string {
  const tokens = ledgerTokens(value);
  return tokens.length ? tokens.join(' ') : normalizeLedgerName(value);
}

function signedTallyNet(line: TallyBalanceLine): number {
  const amount = Math.abs(Number(line.openingBalance) || 0);
  return roundToPaise(line.openingType === 'Cr' ? -amount : amount);
}

export function buildReconciliationRows(params: {
  tallyBalances: TallyBalanceLine[];
  totals: ErpLedgerTotal[];
  accounts: ReconciliationAccount[];
}): ReconciliationSummary {
  const { tallyBalances, totals, accounts } = params;
  const totalsByAccount = new Map(totals.map(total => [total.accountId, total]));
  const matchedAccountIds = new Set<string>();
  const rows: ReconciliationRow[] = [];

  tallyBalances.forEach(line => {
    const target =
      accounts.find(account => line.code && String(account.code).toLowerCase() === String(line.code).toLowerCase()) ||
      accounts.find(account => accountNameKey(account.name) === accountNameKey(line.name));

    const tallyNet = signedTallyNet(line);

    if (!target) {
      rows.push({
        accountId: `tally:${normalizeLedgerName(line.name) || 'unnamed'}`,
        code: line.code || '—',
        name: line.name,
        erpNet: 0,
        tallyNet,
        // No ERP head means the whole Tally balance is unreconciled.
        difference: tallyNet,
        source: 'tally-only',
      });
      return;
    }

    matchedAccountIds.add(target.id);
    const erpNet = roundToPaise(totalsByAccount.get(target.id)?.net || 0);
    rows.push({
      accountId: target.id,
      code: target.code,
      name: target.name,
      erpNet,
      tallyNet,
      difference: roundToPaise(tallyNet - erpNet),
      source: 'both',
    });
  });

  totals.forEach(total => {
    if (matchedAccountIds.has(total.accountId)) return;
    const account = accounts.find(item => item.id === total.accountId);
    if (!account) return;
    rows.push({
      accountId: account.id,
      code: account.code,
      name: account.name,
      erpNet: roundToPaise(total.net),
      tallyNet: 0,
      difference: roundToPaise(-total.net),
      source: 'erp-only',
    });
  });

  const unmatched = rows.filter(row => row.source === 'tally-only');

  return {
    rows,
    unmatchedTallyCount: unmatched.length,
    unmatchedTallyAmount: roundToPaise(unmatched.reduce((sum, row) => sum + Math.abs(row.difference), 0)),
    totalAbsDifference: roundToPaise(rows.reduce((sum, row) => sum + Math.abs(row.difference), 0)),
  };
}
