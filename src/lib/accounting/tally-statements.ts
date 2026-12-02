/**
 * SGPC Ledger — Tally-style statements
 * ─────────────────────────────────────────────────────────────────────────────
 * Single source of truth for the Trial Balance and Balance Sheet so they match
 * what Tally shows for the same imported data.
 *
 * The three things that used to make the statements disagree with Tally:
 *  1. Imported vouchers exist twice — once as Journal Voucher lines and once as
 *     Day Book rows. Posting both double-counted every imported transaction, so
 *     movements are de-duplicated here (Day Book row whose voucher already has
 *     a posted journal is skipped).
 *  2. No opening / closing balances were shown. Each ledger now carries
 *     Opening (Dr/Cr) → Debit / Credit movements → Closing (Dr/Cr), like Tally.
 *  3. The Balance Sheet dropped Income & Expense balances and never carried the
 *     period surplus to capital, so it could never tally. Closing balances of
 *     Income/Expense are now summarised into a Profit & Loss line on the
 *     capital side, with any residual difference disclosed explicitly.
 *
 * Ledgers are grouped the way Tally groups them: category (Assets, Liabilities,
 * Capital, Income, Expenditure) → parent group stored on the ledger → ledger.
 */

import type { AccountHead, DayBookEntry, JournalVoucher } from '@/lib/types';

export type StatementSide = 'Dr' | 'Cr';

export type StatementJournalLine = {
  accountId: string;
  debit: number;
  credit: number;
  narration?: string;
};

export type StatementJournal = {
  id: string;
  accountingDate: string;
  narration?: string;
  lines: StatementJournalLine[];
};

export type TallyTrialBalanceRow = {
  id: string;
  code: string;
  name: string;
  punjabiName?: string;
  category: AccountHead['category'];
  subCategory: string;
  group: string;
  openingBalance: number;
  openingBalanceType: StatementSide;
  debit: number;
  credit: number;
  closingBalance: number;
  closingBalanceType: StatementSide;
  /** Current balance after movements, expressed as a positive amount. */
  currentBalance: number;
  balanceType: StatementSide;
};

export type TallyTrialBalanceTotals = {
  openingDr: number;
  openingCr: number;
  openingDifference: number;
  debit: number;
  credit: number;
  difference: number;
  closingDr: number;
  closingCr: number;
  closingDifference: number;
};

export type TallyTrialBalance = {
  rows: TallyTrialBalanceRow[];
  totals: TallyTrialBalanceTotals;
  diagnostics: {
    duplicateDayBookEntries: number;
    duplicateDayBookAmount: number;
    unmatchedDayBookEntries: number;
    unmatchedDayBookAmount: number;
    duplicateServerJournals: number;
    postedJournalCount: number;
    serverJournalCount: number;
  };
};

export type BalanceSheetAccount = {
  id: string;
  code: string;
  name: string;
  subCategory: string;
  balance: number;
  balanceType: StatementSide;
};

export type BalanceSheetGroup = {
  key: string;
  name: string;
  category: AccountHead['category'];
  accounts: BalanceSheetAccount[];
  total: number;
};

export type TallyBalanceSheet = {
  assets: BalanceSheetGroup[];
  liabilities: BalanceSheetGroup[];
  equity: BalanceSheetGroup[];
  assetsTotal: number;
  liabilitiesTotal: number;
  equityTotal: number;
  /** Closing surplus of income over expenditure for the period. */
  netProfit: number;
  /** Closing deficit, shown on the assets side like Tally. */
  netLoss: number;
  capitalSideTotal: number;
  assetSideTotal: number;
  difference: number;
  balanced: boolean;
};

export type StatementInput = {
  accounts?: AccountHead[];
  journalVouchers?: JournalVoucher[];
  serverJournals?: StatementJournal[];
  dayBookEntries?: DayBookEntry[];
  /** Opening date of the reporting period; movement before it becomes opening. */
  fromDate?: string;
  asOfDate?: string;
};

const round2 = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

const normalise = (value: unknown) =>
  String(value || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

/** Natural side of a ledger, as Tally treats the primary group. */
export function naturalSide(category: AccountHead['category']): StatementSide {
  return category === 'Asset' || category === 'Expense' ? 'Dr' : 'Cr';
}

/** Category order used by both the trial balance and the balance sheet. */
export const STATEMENT_CATEGORY_ORDER: AccountHead['category'][] = [
  'Asset',
  'Liability',
  'Equity',
  'Income',
  'Expense',
];

export function categoryRank(category: AccountHead['category']): number {
  const index = STATEMENT_CATEGORY_ORDER.indexOf(category);
  return index < 0 ? STATEMENT_CATEGORY_ORDER.length : index;
}

function isPosted(jv: JournalVoucher): boolean {
  return jv.status === 'Posted' || jv.status === 'Approved';
}

type Movement = { debit: number; credit: number };

export function buildTallyTrialBalance(input: StatementInput): TallyTrialBalance {
  const accounts = input.accounts || [];
  const asOfDate = input.asOfDate || '9999-12-31';
  const fromDate = input.fromDate && input.fromDate > '0001-01-01' ? input.fromDate : '0001-01-01';

  const accountsById = new Map(accounts.map(account => [account.id, account]));
  const accountsByName = new Map<string, AccountHead>();
  accounts.forEach(account => {
    if (account.name) accountsByName.set(normalise(account.name), account);
    if (account.code) accountsByName.set(normalise(account.code), account);
    if (account.tallyLedgerName) accountsByName.set(normalise(account.tallyLedgerName), account);
  });

  // Movements are split so a filtered period shows a real opening balance:
  // anything dated before the period start rolls into the opening balance.
  const movements = new Map<string, Movement>();
  const priorMovements = new Map<string, Movement>();
  const addMovement = (accountId: string, debit: number, credit: number, date?: string) => {
    const target = String(date || '') && String(date || '') < fromDate ? priorMovements : movements;
    const entry = target.get(accountId) || { debit: 0, credit: 0 };
    entry.debit += Number(debit) || 0;
    entry.credit += Number(credit) || 0;
    target.set(accountId, entry);
  };

  // 1. Posted journal vouchers (local store).
  const postedJournals = (input.journalVouchers || []).filter(
    jv => isPosted(jv) && String(jv.date || '') <= asOfDate
  );
  const journalVoucherNumbers = new Set<string>();
  const journalSignatures = new Set<string>();

  const localJournalIds = new Set<string>();
  const localJournalSignatures = new Set<string>();

  postedJournals.forEach(jv => {
    if (jv.id) localJournalIds.add(jv.id);
    if (jv.voucherNumber) journalVoucherNumbers.add(normalise(jv.voucherNumber));
    localJournalSignatures.add(
      `${normalise(jv.date)}|${round2(jv.totalDebit)}|${(jv.entries || []).map(entry => entry.accountId).sort().join(',')}`
    );
    const debits = (jv.entries || []).filter(entry => Number(entry.debit) > 0);
    const credits = (jv.entries || []).filter(entry => Number(entry.credit) > 0);
    if (debits.length === 1 && credits.length === 1) {
      const dr = accountsById.get(debits[0].accountId);
      const cr = accountsById.get(credits[0].accountId);
      if (dr && cr) {
        journalSignatures.add(
          `${normalise(jv.date)}|${round2(debits[0].debit)}|${normalise(dr.name)}|${normalise(cr.name)}`
        );
      }
    }
    (jv.entries || []).forEach(entry => {
      if (accountsById.has(entry.accountId)) addMovement(entry.accountId, entry.debit, entry.credit, jv.date);
    });
  });

  // 2. Server-posted journals (Firestore accounting_journal_entries).
  const serverJournals = (input.serverJournals || []).filter(
    journal => String(journal.accountingDate || '') <= asOfDate
  );
  // A local voucher that was also pushed to the server must not be counted twice.
  let duplicateServerJournals = 0;
  serverJournals.forEach(journal => {
    const lines = journal.lines || [];
    const signature = `${normalise(journal.accountingDate)}|${round2(lines.reduce((sum, line) => sum + (Number(line.debit) || 0), 0))}|${lines.map(line => line.accountId).sort().join(',')}`;
    const sourceRecordId = String((journal as { sourceRecordId?: string }).sourceRecordId || '');
    if (
      localJournalSignatures.has(signature) ||
      (journal.id && localJournalIds.has(journal.id)) ||
      (sourceRecordId && localJournalIds.has(sourceRecordId))
    ) {
      duplicateServerJournals += 1;
      return;
    }
    lines.forEach(line => {
      if (accountsById.has(line.accountId)) addMovement(line.accountId, line.debit, line.credit, journal.accountingDate);
    });
  });

  // 3. Legacy Day Book rows, de-duplicated against posted journals so an
  // imported voucher that exists in both places is counted exactly once.
  let duplicateDayBookEntries = 0;
  let duplicateDayBookAmount = 0;
  let unmatchedDayBookEntries = 0;
  let unmatchedDayBookAmount = 0;

  (input.dayBookEntries || [])
    .filter(entry => String(entry.date || '') <= asOfDate)
    .forEach(entry => {
      const voucher = normalise(entry.voucherNumber || entry.voucherNo);
      const signature = `${normalise(entry.date)}|${round2(entry.amount)}|${normalise(entry.debitAccount)}|${normalise(entry.creditAccount)}`;
      const isDuplicate = (voucher && journalVoucherNumbers.has(voucher)) || journalSignatures.has(signature);
      if (isDuplicate) {
        duplicateDayBookEntries += 1;
        duplicateDayBookAmount += Number(entry.amount) || 0;
        return;
      }

      const debitAccount = accountsByName.get(normalise(entry.debitAccount));
      const creditAccount = accountsByName.get(normalise(entry.creditAccount));
      const amount = Number(entry.amount) || 0;

      if (!debitAccount && !creditAccount) {
        unmatchedDayBookEntries += 1;
        unmatchedDayBookAmount += amount;
        return;
      }
      if (debitAccount) addMovement(debitAccount.id, amount, 0, entry.date);
      else { unmatchedDayBookEntries += 1; unmatchedDayBookAmount += amount; }
      if (creditAccount) addMovement(creditAccount.id, 0, amount, entry.date);
      else { unmatchedDayBookEntries += 1; unmatchedDayBookAmount += amount; }
    });

  // 4. Opening → movements → closing, per ledger.
  let openingDr = 0;
  let openingCr = 0;
  let totalDebit = 0;
  let totalCredit = 0;
  let closingDr = 0;
  let closingCr = 0;

  const rows: TallyTrialBalanceRow[] = accounts.map(account => {
    const baseOpeningType: StatementSide = account.openingBalanceType || account.balanceType || naturalSide(account.category);
    const baseOpeningAmount = Math.abs(Number(account.openingBalance) || 0);
    const baseSignedOpening = baseOpeningType === 'Dr' ? baseOpeningAmount : -baseOpeningAmount;
    const prior = priorMovements.get(account.id) || { debit: 0, credit: 0 };
    const signedOpeningAsOf = round2(baseSignedOpening + prior.debit - prior.credit);
    const openingType: StatementSide = signedOpeningAsOf >= 0 ? 'Dr' : 'Cr';
    const openingAmount = Math.abs(signedOpeningAsOf);
    const signedOpening = signedOpeningAsOf;
    if (signedOpening >= 0) openingDr += signedOpening;
    else openingCr += -signedOpening;

    const movement = movements.get(account.id) || { debit: 0, credit: 0 };
    const debit = round2(movement.debit);
    const credit = round2(movement.credit);
    totalDebit += debit;
    totalCredit += credit;

    const signedClosing = round2(signedOpening + debit - credit);
    const closingType: StatementSide = signedClosing >= 0 ? 'Dr' : 'Cr';
    const closing = Math.abs(signedClosing);
    if (closingType === 'Dr') closingDr += closing;
    else closingCr += closing;

    return {
      id: account.id,
      code: account.code,
      name: account.name,
      punjabiName: account.punjabiName,
      category: account.category,
      subCategory: (account.subCategory || '').trim() || 'Unclassified',
      group: (account.accountGroup || account.subCategory || '').trim() || 'Unclassified',
      openingBalance: round2(openingAmount),
      openingBalanceType: openingType,
      debit,
      credit,
      closingBalance: round2(closing),
      closingBalanceType: closingType,
      currentBalance: round2(closing),
      balanceType: closingType,
    };
  });

  rows.sort((a, b) =>
    categoryRank(a.category) - categoryRank(b.category) ||
    a.subCategory.localeCompare(b.subCategory) ||
    a.name.localeCompare(b.name)
  );

  const totals: TallyTrialBalanceTotals = {
    openingDr: round2(openingDr),
    openingCr: round2(openingCr),
    openingDifference: round2(openingDr - openingCr),
    debit: round2(totalDebit),
    credit: round2(totalCredit),
    difference: round2(totalDebit - totalCredit),
    closingDr: round2(closingDr),
    closingCr: round2(closingCr),
    closingDifference: round2(closingDr - closingCr),
  };

  return {
    rows,
    totals,
    diagnostics: {
      duplicateDayBookEntries,
      duplicateDayBookAmount: round2(duplicateDayBookAmount),
      unmatchedDayBookEntries,
      unmatchedDayBookAmount: round2(unmatchedDayBookAmount),
      duplicateServerJournals,
      postedJournalCount: postedJournals.length,
      serverJournalCount: serverJournals.length,
    },
  };
}

function groupRowsBySubGroup(
  rows: TallyTrialBalanceRow[],
  category: AccountHead['category']
): BalanceSheetGroup[] {
  const groups = new Map<string, BalanceSheetGroup>();
  rows
    .filter(row => row.category === category)
    .forEach(row => {
      const name = row.subCategory || 'Unclassified';
      const key = `${category}:${name}`;
      const group = groups.get(key) || { key, name, category, accounts: [], total: 0 };
      // Express the closing balance on the category's natural side so contra
      // balances reduce the group instead of inflating it.
      const natural = naturalSide(category);
      const signed = row.closingBalanceType === natural ? row.closingBalance : -row.closingBalance;
      group.accounts.push({
        id: row.id,
        code: row.code,
        name: row.name,
        subCategory: name,
        balance: round2(Math.abs(signed)),
        balanceType: signed >= 0 ? natural : natural === 'Dr' ? 'Cr' : 'Dr',
      });
      group.total = round2(group.total + signed);
      groups.set(key, group);
    });

  return Array.from(groups.values())
    .filter(group => group.accounts.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Tally-style balance sheet: Assets | Liabilities + Capital, with the period's
 * Profit & Loss (income closing minus expense closing) carried to the capital
 * side and any remaining difference stated explicitly.
 */
export function buildTallyBalanceSheet(trialBalance: TallyTrialBalance): TallyBalanceSheet {
  const assets = groupRowsBySubGroup(trialBalance.rows, 'Asset');
  const liabilities = groupRowsBySubGroup(trialBalance.rows, 'Liability');
  const equity = groupRowsBySubGroup(trialBalance.rows, 'Equity');
  const income = groupRowsBySubGroup(trialBalance.rows, 'Income');
  const expense = groupRowsBySubGroup(trialBalance.rows, 'Expense');

  const assetsTotal = round2(assets.reduce((sum, group) => sum + group.total, 0));
  const liabilitiesTotal = round2(liabilities.reduce((sum, group) => sum + group.total, 0));
  const equityTotal = round2(equity.reduce((sum, group) => sum + group.total, 0));
  const incomeTotal = round2(income.reduce((sum, group) => sum + group.total, 0));
  const expenseTotal = round2(expense.reduce((sum, group) => sum + group.total, 0));

  const surplus = round2(incomeTotal - expenseTotal);
  const netProfit = surplus > 0 ? surplus : 0;
  const netLoss = surplus < 0 ? Math.abs(surplus) : 0;

  const capitalSideTotal = round2(liabilitiesTotal + equityTotal + netProfit);
  const assetSideTotal = round2(assetsTotal + netLoss);
  const difference = round2(assetSideTotal - capitalSideTotal);

  return {
    assets,
    liabilities,
    equity,
    assetsTotal,
    liabilitiesTotal,
    equityTotal,
    netProfit,
    netLoss,
    capitalSideTotal,
    assetSideTotal,
    difference,
    balanced: Math.abs(difference) < 0.05,
  };
}

export type TallyBookRegisterKind =
  | 'day_book'
  | 'cash_book'
  | 'bank_book'
  | 'journal_register'
  | 'receipt_register'
  | 'payment_register'
  | 'contra_register'
  | 'group_summary';

export interface TallyBookRegisterRow {
  voucherId: string;
  date: string;
  voucherType: string;
  particulars: string;
  accountGroup: string;
  debit: number;
  credit: number;
  narration: string;
}

export function buildTallyBookRegister(params: {
  kind: TallyBookRegisterKind;
  accounts: AccountHead[];
  journals: StatementJournal[];
}): TallyBookRegisterRow[] {
  const accountMap = new Map(params.accounts.map((a) => [a.id, a]));

  if (params.kind === 'group_summary') {
    const groups = new Map<string, { debit: number; credit: number; count: number }>();
    for (const j of params.journals) {
      for (const line of j.lines || []) {
        const acc = accountMap.get(line.accountId);
        const grp = acc?.subCategory || acc?.category || 'Ungrouped';
        const cur = groups.get(grp) || { debit: 0, credit: 0, count: 0 };
        cur.debit += Number(line.debit || 0);
        cur.credit += Number(line.credit || 0);
        cur.count++;
        groups.set(grp, cur);
      }
    }
    return [...groups.entries()].map(([grp, agg], i) => ({
      voucherId: `GRP-${i + 1}`,
      date: 'Active FY',
      voucherType: 'Group Summary',
      particulars: grp,
      accountGroup: `${agg.count} postings`,
      debit: Math.round(agg.debit * 100) / 100,
      credit: Math.round(agg.credit * 100) / 100,
      narration: `Net ${(agg.debit - agg.credit).toFixed(2)}`,
    }));
  }

  const rows: TallyBookRegisterRow[] = [];
  for (const j of params.journals) {
    const lines = j.lines || [];
    const totalDr = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
    const totalCr = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
    const accNames = lines.map((l) => accountMap.get(l.accountId)?.name || l.accountId);
    const accSubs = lines.map((l) => String(accountMap.get(l.accountId)?.subCategory || '').toLowerCase());
    const hasCash = accNames.some((n) => n.toLowerCase().includes('cash')) || accSubs.some((s) => s.includes('cash'));
    const hasBank = accNames.some((n) => n.toLowerCase().includes('bank')) || accSubs.some((s) => s.includes('bank'));

    const inferredType =
      hasCash && hasBank
        ? 'Contra'
        : lines.some((l) => Number(l.credit || 0) > 0 && accountMap.get(l.accountId)?.category === 'Income')
          ? 'Receipt'
          : lines.some((l) => Number(l.debit || 0) > 0 && accountMap.get(l.accountId)?.category === 'Expense')
            ? 'Payment'
            : 'Journal';

    if (params.kind === 'cash_book' && !hasCash) continue;
    if (params.kind === 'bank_book' && !hasBank) continue;
    if (params.kind === 'contra_register' && inferredType !== 'Contra') continue;
    if (params.kind === 'receipt_register' && inferredType !== 'Receipt') continue;
    if (params.kind === 'payment_register' && inferredType !== 'Payment') continue;
    if (params.kind === 'journal_register' && inferredType !== 'Journal') continue;

    rows.push({
      voucherId: j.id,
      date: j.accountingDate || '',
      voucherType: inferredType,
      particulars: accNames.slice(0, 2).join(' / ') || 'Journal Entry',
      accountGroup: lines[0] ? String(accountMap.get(lines[0].accountId)?.category || 'General') : 'General',
      debit: Math.round(totalDr * 100) / 100,
      credit: Math.round(totalCr * 100) / 100,
      narration: j.narration || '',
    });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
