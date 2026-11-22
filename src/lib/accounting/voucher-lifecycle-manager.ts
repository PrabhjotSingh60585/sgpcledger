import {
  JournalVoucher,
  JournalVoucherEntry,
  VoucherLifecycleStatus,
  VoucherAuditAction,
  VoucherAuditTrailEntry,
  DayBookEntry,
  AccountHead,
} from '@/lib/types';

export interface LifecycleStageMeta {
  status: VoucherLifecycleStatus;
  label: string;
  punjabi: string;
  badgeVariant: 'default' | 'secondary' | 'destructive' | 'outline';
  badgeClass: string;
  description: string;
  allowedNextStages: VoucherLifecycleStatus[];
}

export const LIFECYCLE_STAGES: Record<VoucherLifecycleStatus, LifecycleStageMeta> = {
  Draft: {
    status: 'Draft',
    label: 'Draft',
    punjabi: 'ਕੱਚਾ ਖਰੜਾ',
    badgeVariant: 'outline',
    badgeClass: 'border-slate-400 text-slate-700 bg-slate-50 dark:bg-slate-900/50',
    description: 'Initial voucher preparation. Fully editable; does not affect ledger balances.',
    allowedNextStages: ['Submitted', 'Voided'],
  },
  Submitted: {
    status: 'Submitted',
    label: 'Submitted for Review',
    punjabi: 'ਜਾਂਚ ਲਈ ਪੇਸ਼',
    badgeVariant: 'secondary',
    badgeClass: 'border-amber-400 text-amber-700 bg-amber-50 dark:bg-amber-950/40',
    description: 'Prepared by Maker; awaiting internal verification by Chief Accountant / Checker.',
    allowedNextStages: ['Approved', 'Draft', 'Voided'],
  },
  Approved: {
    status: 'Approved',
    label: 'Sanctioned & Approved',
    punjabi: 'ਪ੍ਰਵਾਨਿਤ',
    badgeVariant: 'default',
    badgeClass: 'border-blue-500 text-blue-700 bg-blue-50 dark:bg-blue-950/40',
    description: 'Verified and approved by Principal / Chief Accountant; ready for general ledger posting.',
    allowedNextStages: ['Posted', 'Draft'],
  },
  Posted: {
    status: 'Posted',
    label: 'Posted to Ledger',
    punjabi: 'ਬਹੀ ਵਿੱਚ ਦਰਜ',
    badgeVariant: 'default',
    badgeClass: 'border-emerald-600 text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 font-black',
    description: 'Formally committed to General Ledger and Day Book. Immutable in-place; adjustments require formal reversal.',
    allowedNextStages: ['Reconciled', 'Reversed', 'Closed'],
  },
  Reconciled: {
    status: 'Reconciled',
    label: 'Bank Reconciled',
    punjabi: 'ਬੈਂਕ ਮਿਲਾਨ ਮੁਕੰਮਲ',
    badgeVariant: 'default',
    badgeClass: 'border-teal-600 text-teal-800 bg-teal-50 dark:bg-teal-950/40 font-black',
    description: 'Verified against official bank statement via BRS automation with confirmed clearance date.',
    allowedNextStages: ['Closed', 'Reversed'],
  },
  Closed: {
    status: 'Closed',
    label: 'Period Closed',
    punjabi: 'ਆਡਿਟ ਲੌਕਡ',
    badgeVariant: 'secondary',
    badgeClass: 'border-purple-600 text-purple-800 bg-purple-50 dark:bg-purple-950/40 font-black',
    description: 'Finalized and locked after internal audit / financial period closing. Permanently sealed.',
    allowedNextStages: [],
  },
  Voided: {
    status: 'Voided',
    label: 'Voided',
    punjabi: 'ਰੱਦ ਕੀਤਾ ਗਿਆ',
    badgeVariant: 'destructive',
    badgeClass: 'border-rose-400 text-rose-700 bg-rose-50 dark:bg-rose-950/40 line-through',
    description: 'Discarded prior to posting. Retained in audit records for numbering gap prevention.',
    allowedNextStages: [],
  },
  Reversed: {
    status: 'Reversed',
    label: 'Formally Reversed',
    punjabi: 'ਉਲਟਾਇਆ ਵਾਊਚਰ',
    badgeVariant: 'destructive',
    badgeClass: 'border-red-600 text-red-700 bg-red-50 dark:bg-red-950/40 font-bold',
    description: 'Reversed through a linked contra/reversal journal voucher. Original transaction preserved for audit.',
    allowedNextStages: [],
  },
};

/**
 * Checks whether a lifecycle state transition is authorized
 */
export function canTransitionVoucher(
  currentStatus: VoucherLifecycleStatus,
  targetStatus: VoucherLifecycleStatus
): { allowed: boolean; reason?: string } {
  if (currentStatus === targetStatus) {
    return { allowed: false, reason: `Voucher is already in '${currentStatus}' status.` };
  }

  const stageMeta = LIFECYCLE_STAGES[currentStatus];
  if (!stageMeta) {
    return { allowed: false, reason: `Unknown current status: ${currentStatus}` };
  }

  if (currentStatus === 'Closed' || currentStatus === 'Voided' || currentStatus === 'Reversed') {
    return {
      allowed: false,
      reason: `Vouchers in '${currentStatus}' status are immutable and cannot be transitioned further.`,
    };
  }

  if (!stageMeta.allowedNextStages.includes(targetStatus)) {
    return {
      allowed: false,
      reason: `Cannot transition directly from '${currentStatus}' to '${targetStatus}'. Allowed transitions: ${stageMeta.allowedNextStages.join(', ') || 'None'}.`,
    };
  }

  return { allowed: true };
}

/**
 * Executes a state transition, updating timestamps and appending an immutable audit trail entry
 */
export function executeVoucherTransition(
  voucher: JournalVoucher,
  targetStatus: VoucherLifecycleStatus,
  user: { id?: string; uid?: string; displayName?: string; name?: string; email?: string; role?: string },
  reason?: string
): JournalVoucher {
  const check = canTransitionVoucher(voucher.status, targetStatus);
  if (!check.allowed) {
    throw new Error(check.reason);
  }

  const now = new Date().toISOString();
  const userName = user.displayName || user.name || user.email || 'Authorized Accountant';
  const userId = user.id || user.uid || 'usr_unknown';

  let action: VoucherAuditAction = 'MODIFIED';
  switch (targetStatus) {
    case 'Submitted':
      action = 'SUBMITTED';
      break;
    case 'Approved':
      action = 'APPROVED';
      break;
    case 'Posted':
      action = 'POSTED';
      break;
    case 'Reconciled':
      action = 'RECONCILED';
      break;
    case 'Closed':
      action = 'CLOSED';
      break;
    case 'Voided':
      action = 'VOIDED';
      break;
    case 'Reversed':
      action = 'REVERSED';
      break;
  }

  const auditEntry: VoucherAuditTrailEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    voucherId: voucher.id,
    fromStatus: voucher.status,
    toStatus: targetStatus,
    action,
    performedByUserId: userId,
    performedByUserName: userName,
    timestamp: now,
    reason: reason || `Transitioned from ${voucher.status} to ${targetStatus}`,
  };

  const updatedVoucher: JournalVoucher = {
    ...voucher,
    status: targetStatus,
    auditTrail: [...(voucher.auditTrail || []), auditEntry],
  };

  // Populate state-specific attribution fields
  if (targetStatus === 'Submitted') {
    updatedVoucher.submittedBy = userName;
    updatedVoucher.submittedAt = now;
  } else if (targetStatus === 'Approved') {
    updatedVoucher.approvedBy = userName;
    updatedVoucher.approvedAt = now;
  } else if (targetStatus === 'Posted') {
    updatedVoucher.postedBy = userName;
    updatedVoucher.postedAt = now;
    updatedVoucher.isLocked = true; // Auto-lock against in-place deletion once posted
    updatedVoucher.lockedAt = now;
    updatedVoucher.lockedBy = userName;
  } else if (targetStatus === 'Reconciled') {
    updatedVoucher.reconciledBy = userName;
    updatedVoucher.reconciledAt = now;
  } else if (targetStatus === 'Closed') {
    updatedVoucher.closedBy = userName;
    updatedVoucher.closedAt = now;
    updatedVoucher.isLocked = true;
  }

  return updatedVoucher;
}

/**
 * Creates an exact reversing double-entry voucher (Contra / Reversal Journal).
 * Debits become Credits, Credits become Debits.
 * Both vouchers maintain bidirectional linkage for GAAP / SGPC audit traceability.
 */
export function generateReversalVoucher(params: {
  originalVoucher: JournalVoucher;
  user: { id?: string; uid?: string; displayName?: string; name?: string; email?: string };
  reason: string;
  reversalDate?: string;
  nextVoucherNumber: string;
}): {
  originalVoucherUpdated: JournalVoucher;
  reversalVoucher: JournalVoucher;
  reversalDayBookEntry?: DayBookEntry;
} {
  const { originalVoucher, user, reason, reversalDate, nextVoucherNumber } = params;

  if (originalVoucher.status !== 'Posted' && originalVoucher.status !== 'Reconciled') {
    throw new Error(`Only 'Posted' or 'Reconciled' vouchers can be formally reversed. Current status: ${originalVoucher.status}`);
  }

  if (originalVoucher.isReversal) {
    throw new Error('A reversal voucher itself cannot be reversed directly. Create a new correcting entry.');
  }

  if (originalVoucher.reversedByVoucherId) {
    throw new Error(`This voucher has already been reversed by voucher #${originalVoucher.reversedByVoucherNumber || originalVoucher.reversedByVoucherId}.`);
  }

  if (!reason.trim()) {
    throw new Error('A mandatory audit reason is required to issue a financial reversal voucher.');
  }

  const now = new Date().toISOString();
  const userName = user.displayName || user.name || user.email || 'Authorized Auditor';
  const userId = user.id || user.uid || 'usr_unknown';
  const effectiveDate = reversalDate || now.split('T')[0];
  const reversalId = `jv-rev-${Date.now()}`;

  // 1. Generate inverted lines (Debits become Credits, Credits become Debits)
  const reversedLines: JournalVoucherEntry[] = originalVoucher.entries.map((line, idx) => ({
    id: `rev-line-${Date.now()}-${idx + 1}`,
    accountId: line.accountId,
    accountName: line.accountName,
    accountCode: line.accountCode,
    debit: line.credit, // Invert
    credit: line.debit, // Invert
    particulars: `[Reversal of ${originalVoucher.voucherNumber}] ${line.particulars || ''}`.trim(),
    tallyLedgerName: line.tallyLedgerName,
    erpAccountId: line.erpAccountId,
    erpBudgetHeadName: line.erpBudgetHeadName,
    accountingSource: 'MANUAL',
  }));

  // 2. Build the Reversal Voucher
  const reversalVoucher: JournalVoucher = {
    id: reversalId,
    voucherNumber: nextVoucherNumber,
    date: effectiveDate,
    referenceNumber: originalVoucher.voucherNumber,
    narration: `REVERSAL of ${originalVoucher.voucherNumber}. Reason: ${reason.trim()}`,
    entries: reversedLines,
    totalDebit: originalVoucher.totalCredit,
    totalCredit: originalVoucher.totalDebit,
    status: 'Posted',
    preparedBy: userName,
    postedBy: userName,
    postedAt: now,
    branchId: originalVoucher.branchId,
    createdAt: now,
    isLocked: true,
    lockedAt: now,
    lockedBy: userName,
    voucherType: 'Reversal',
    isReversal: true,
    reversalOfVoucherId: originalVoucher.id,
    reversalOfVoucherNumber: originalVoucher.voucherNumber,
    reversalReason: reason.trim(),
    auditTrail: [
      {
        id: `aud-${Date.now()}-1`,
        voucherId: reversalId,
        fromStatus: 'Draft',
        toStatus: 'Posted',
        action: 'REVERSED',
        performedByUserId: userId,
        performedByUserName: userName,
        timestamp: now,
        reason: `Generated as formal reversal of ${originalVoucher.voucherNumber}: ${reason.trim()}`,
      },
    ],
  };

  // 3. Update original voucher to 'Reversed' with link
  const originalVoucherUpdated: JournalVoucher = {
    ...originalVoucher,
    status: 'Reversed',
    reversedByVoucherId: reversalId,
    reversedByVoucherNumber: nextVoucherNumber,
    auditTrail: [
      ...(originalVoucher.auditTrail || []),
      {
        id: `aud-${Date.now()}-2`,
        voucherId: originalVoucher.id,
        fromStatus: originalVoucher.status,
        toStatus: 'Reversed',
        action: 'REVERSED',
        performedByUserId: userId,
        performedByUserName: userName,
        timestamp: now,
        reason: `Reversed by voucher #${nextVoucherNumber}. Reason: ${reason.trim()}`,
      },
    ],
  };

  // 4. Mirror reversal to Day Book
  const primaryDebit = reversedLines.find((l) => l.debit > 0)?.accountName || 'Reversal Debit';
  const primaryCredit = reversedLines.find((l) => l.credit > 0)?.accountName || 'Reversal Credit';
  const reversalDayBookEntry: DayBookEntry = {
    id: `db-rev-${reversalId}`,
    date: effectiveDate,
    time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    voucherNumber: nextVoucherNumber,
    voucherNo: nextVoucherNumber,
    voucherType: 'Journal',
    type: 'Journal',
    debitAccount: primaryDebit,
    creditAccount: primaryCredit,
    accountHead: primaryDebit,
    particulars: `[REVERSAL VOUCHER] Reversal of ${originalVoucher.voucherNumber}. Reason: ${reason.trim()}`,
    paymentMode: 'Journal',
    chequeOrRefNo: originalVoucher.voucherNumber,
    amount: reversalVoucher.totalDebit,
    sourceType: 'voucher',
    sourceId: reversalId,
    branchId: originalVoucher.branchId,
    isHistorical: false,
    isReversal: true,
    reversalOfVoucherNo: originalVoucher.voucherNumber,
  };

  return {
    originalVoucherUpdated,
    reversalVoucher,
    reversalDayBookEntry,
  };
}

/**
 * Creates a standard institutional Contra Voucher (Cash <-> Bank, Bank <-> Bank)
 */
export function generateContraVoucher(params: {
  fromAccount: AccountHead;
  toAccount: AccountHead;
  amount: number;
  date: string;
  narration: string;
  refNo?: string;
  user: { id?: string; uid?: string; displayName?: string; name?: string; email?: string };
  branchId?: string;
  nextVoucherNumber: string;
}): {
  voucher: JournalVoucher;
  dayBookEntry: DayBookEntry;
} {
  const { fromAccount, toAccount, amount, date, narration, refNo, user, branchId, nextVoucherNumber } = params;

  if (amount <= 0) {
    throw new Error('Contra voucher amount must be greater than zero.');
  }

  if (fromAccount.id === toAccount.id) {
    throw new Error('Source and destination accounts in a Contra entry must be different.');
  }

  const now = new Date().toISOString();
  const userName = user.displayName || user.name || user.email || 'Authorized Cashier';
  const userId = user.id || user.uid || 'usr_unknown';
  const voucherId = `jv-contra-${Date.now()}`;

  const lines: JournalVoucherEntry[] = [
    {
      id: `contra-line-${Date.now()}-1`,
      accountId: toAccount.id,
      accountName: toAccount.name,
      accountCode: toAccount.code,
      debit: amount,
      credit: 0,
      particulars: `Transfer to ${toAccount.name}`,
    },
    {
      id: `contra-line-${Date.now()}-2`,
      accountId: fromAccount.id,
      accountName: fromAccount.name,
      accountCode: fromAccount.code,
      debit: 0,
      credit: amount,
      particulars: `Transfer from ${fromAccount.name}`,
    },
  ];

  const voucher: JournalVoucher = {
    id: voucherId,
    voucherNumber: nextVoucherNumber,
    date,
    referenceNumber: refNo || undefined,
    narration: narration || `Contra transfer from ${fromAccount.name} to ${toAccount.name}`,
    entries: lines,
    totalDebit: amount,
    totalCredit: amount,
    status: 'Posted',
    preparedBy: userName,
    postedBy: userName,
    postedAt: now,
    branchId,
    createdAt: now,
    voucherType: 'Contra',
    isLocked: true,
    lockedAt: now,
    lockedBy: userName,
    auditTrail: [
      {
        id: `aud-${Date.now()}-contra`,
        voucherId,
        fromStatus: 'Draft',
        toStatus: 'Posted',
        action: 'POSTED',
        performedByUserId: userId,
        performedByUserName: userName,
        timestamp: now,
        reason: 'Posted directly as verified internal bank/cash contra transaction.',
      },
    ],
  };

  const dayBookEntry: DayBookEntry = {
    id: `db-contra-${voucherId}`,
    date,
    time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    voucherNumber: nextVoucherNumber,
    voucherNo: nextVoucherNumber,
    voucherType: 'Contra',
    type: 'Contra',
    debitAccount: toAccount.name,
    creditAccount: fromAccount.name,
    accountHead: toAccount.name,
    particulars: `[CONTRA] ${narration || `Transfer from ${fromAccount.name} to ${toAccount.name}`}`,
    paymentMode: toAccount.name.toLowerCase().includes('bank') ? 'Bank' : 'Cash',
    chequeOrRefNo: refNo || undefined,
    amount,
    sourceType: 'voucher',
    sourceId: voucherId,
    branchId,
  };

  return {
    voucher,
    dayBookEntry,
  };
}

/**
 * Audit Guard: Returns true ONLY if a voucher is in 'Draft' state and hasn't been posted.
 * Posted, Reconciled, Approved, Closed, and Reversed vouchers can never be deleted in-place.
 */
export function isVoucherDeletable(voucher: JournalVoucher): boolean {
  return voucher.status === 'Draft';
}
