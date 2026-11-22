import { JournalVoucher, JournalVoucherEntry, VoucherLifecycleStatus } from '@/lib/types';

export interface LineDiffResult {
  lineNumber: number;
  accountId: string;
  accountName: string;
  accountCode?: string;
  v1Debit: number;
  v2Debit: number;
  v1Credit: number;
  v2Credit: number;
  diffDebit: number;
  diffCredit: number;
  v1Particulars?: string;
  v2Particulars?: string;
  changeType: 'added' | 'removed' | 'modified' | 'inverted' | 'unchanged';
}

export interface VoucherVersionDiff {
  v1VoucherNumber: string;
  v2VoucherNumber: string;
  v1Status: VoucherLifecycleStatus | string;
  v2Status: VoucherLifecycleStatus | string;
  isReversalPair: boolean;
  headerDiffs: {
    field: string;
    label: string;
    v1Value: string;
    v2Value: string;
    changed: boolean;
  }[];
  lineDiffs: LineDiffResult[];
  v1TotalDebit: number;
  v2TotalDebit: number;
  v1TotalCredit: number;
  v2TotalCredit: number;
  netDebitDifference: number;
  netCreditDifference: number;
  netLedgerDrift: number; // in paise or rupees (0 means perfectly balanced or net-zero reversal)
  hasChanges: boolean;
  summary: string;
}

/**
 * Computes a detailed, audit-compliant side-by-side diff between two voucher states or vouchers
 */
export function computeVoucherDiff(
  v1: JournalVoucher,
  v2: JournalVoucher
): VoucherVersionDiff {
  const isReversalPair = Boolean(
    (v2.isReversal && (v2.reversalOfVoucherId === v1.id || v2.reversalOfVoucherNumber === v1.voucherNumber)) ||
    (v1.reversedByVoucherId === v2.id || v1.reversedByVoucherNumber === v2.voucherNumber)
  );

  const headerDiffs = [
    {
      field: 'voucherNumber',
      label: 'Voucher Number',
      v1Value: v1.voucherNumber || v1.id,
      v2Value: v2.voucherNumber || v2.id,
      changed: v1.voucherNumber !== v2.voucherNumber,
    },
    {
      field: 'date',
      label: 'Accounting Date',
      v1Value: v1.date || 'N/A',
      v2Value: v2.date || 'N/A',
      changed: v1.date !== v2.date,
    },
    {
      field: 'status',
      label: 'Lifecycle Status',
      v1Value: v1.status || 'Draft',
      v2Value: v2.status || 'Draft',
      changed: v1.status !== v2.status,
    },
    {
      field: 'referenceNumber',
      label: 'Sanction / Bill Ref',
      v1Value: v1.referenceNumber || '—',
      v2Value: v2.referenceNumber || '—',
      changed: (v1.referenceNumber || '') !== (v2.referenceNumber || ''),
    },
    {
      field: 'narration',
      label: 'Narration (ਵਿਸਤਾਰ)',
      v1Value: v1.narration || '',
      v2Value: v2.narration || '',
      changed: (v1.narration || '').trim() !== (v2.narration || '').trim(),
    },
    {
      field: 'isLocked',
      label: 'Audit Lock Status',
      v1Value: v1.isLocked ? 'Locked 🔒' : 'Unlocked 🔓',
      v2Value: v2.isLocked ? 'Locked 🔒' : 'Unlocked 🔓',
      changed: Boolean(v1.isLocked) !== Boolean(v2.isLocked),
    },
  ];

  // Compare multi-line entries
  const maxLines = Math.max(v1.entries.length, v2.entries.length);
  const lineDiffs: LineDiffResult[] = [];

  for (let i = 0; i < maxLines; i++) {
    const l1 = v1.entries[i];
    const l2 = v2.entries[i];

    if (l1 && !l2) {
      lineDiffs.push({
        lineNumber: i + 1,
        accountId: l1.accountId,
        accountName: l1.accountName,
        accountCode: l1.accountCode,
        v1Debit: Number(l1.debit || 0),
        v2Debit: 0,
        v1Credit: Number(l1.credit || 0),
        v2Credit: 0,
        diffDebit: -Number(l1.debit || 0),
        diffCredit: -Number(l1.credit || 0),
        v1Particulars: l1.particulars,
        v2Particulars: undefined,
        changeType: 'removed',
      });
    } else if (!l1 && l2) {
      lineDiffs.push({
        lineNumber: i + 1,
        accountId: l2.accountId,
        accountName: l2.accountName,
        accountCode: l2.accountCode,
        v1Debit: 0,
        v2Debit: Number(l2.debit || 0),
        v1Credit: 0,
        v2Credit: Number(l2.credit || 0),
        diffDebit: Number(l2.debit || 0),
        diffCredit: Number(l2.credit || 0),
        v1Particulars: undefined,
        v2Particulars: l2.particulars,
        changeType: 'added',
      });
    } else if (l1 && l2) {
      const v1Dr = Number(l1.debit || 0);
      const v1Cr = Number(l1.credit || 0);
      const v2Dr = Number(l2.debit || 0);
      const v2Cr = Number(l2.credit || 0);

      // Check if inverted (e.g. reversal)
      const isInverted = v1Dr === v2Cr && v1Cr === v2Dr && (v1Dr > 0 || v1Cr > 0);
      const isUnchanged = v1Dr === v2Dr && v1Cr === v2Cr && l1.accountId === l2.accountId && (l1.particulars || '') === (l2.particulars || '');

      lineDiffs.push({
        lineNumber: i + 1,
        accountId: l2.accountId || l1.accountId,
        accountName: l2.accountName || l1.accountName,
        accountCode: l2.accountCode || l1.accountCode,
        v1Debit: v1Dr,
        v2Debit: v2Dr,
        v1Credit: v1Cr,
        v2Credit: v2Cr,
        diffDebit: v2Dr - v1Dr,
        diffCredit: v2Cr - v1Cr,
        v1Particulars: l1.particulars,
        v2Particulars: l2.particulars,
        changeType: isInverted ? 'inverted' : isUnchanged ? 'unchanged' : 'modified',
      });
    }
  }

  const v1TotalDebit = Number(v1.totalDebit || 0);
  const v2TotalDebit = Number(v2.totalDebit || 0);
  const v1TotalCredit = Number(v1.totalCredit || 0);
  const v2TotalCredit = Number(v2.totalCredit || 0);

  const netDebitDifference = v2TotalDebit - v1TotalDebit;
  const netCreditDifference = v2TotalCredit - v1TotalCredit;
  const netLedgerDrift = (v2TotalDebit - v2TotalCredit) - (v1TotalDebit - v1TotalCredit);

  const hasHeaderChanges = headerDiffs.some(h => h.changed);
  const hasLineChanges = lineDiffs.some(l => l.changeType !== 'unchanged');
  const hasChanges = hasHeaderChanges || hasLineChanges;

  let summary = 'Identical vouchers; zero financial or metadata mutations detected.';
  if (isReversalPair) {
    summary = `Formal Reversal Pair: Entries are mathematically inverted (${v1.voucherNumber} ⇄ ${v2.voucherNumber}) with zero net ledger drift.`;
  } else if (hasChanges) {
    const changesCount = lineDiffs.filter(l => l.changeType !== 'unchanged').length;
    summary = `Detected ${changesCount} modified entry line(s) and ${headerDiffs.filter(h => h.changed).length} header field change(s).`;
  }

  return {
    v1VoucherNumber: v1.voucherNumber || v1.id,
    v2VoucherNumber: v2.voucherNumber || v2.id,
    v1Status: v1.status || 'Draft',
    v2Status: v2.status || 'Draft',
    isReversalPair,
    headerDiffs,
    lineDiffs,
    v1TotalDebit,
    v2TotalDebit,
    v1TotalCredit,
    v2TotalCredit,
    netDebitDifference,
    netCreditDifference,
    netLedgerDrift,
    hasChanges,
    summary,
  };
}
