export type DayClosingCheckStatus = 'passed' | 'warning' | 'blocker';

export interface InstitutionalDayClosingCheck {
  id: 'fee_collection' | 'cash_custody' | 'bank_deposit' | 'attendance' | 'purchases' | 'accounting' | 'exceptions' | 'snapshot';
  title: string;
  status: DayClosingCheckStatus;
  percentage: number;
  message: string;
  sourceRecordCount: number;
}

export interface InstitutionalDayClosingInput {
  feeCollectionVerified: boolean;
  feeCollectionCount: number;
  feeCollectionVariance: number;
  cashCustodyVerified: boolean;
  cashCountVariance: number;
  bankDepositsMatched: boolean;
  bankDepositVariance: number;
  attendanceVerified: boolean;
  attendanceVerifiedCount: number;
  attendanceExpectedCount: number;
  purchasesReviewed: boolean;
  pendingPurchaseCount: number;
  accountingVouchersReconciled: boolean;
  accountingVariance: number;
  openExceptionCount: number;
  snapshotGenerated: boolean;
}

export function buildInstitutionalDayClosingReadiness(input: InstitutionalDayClosingInput): {
  readinessPercent: number;
  pendingCheckCount: number;
  canLock: boolean;
  checks: InstitutionalDayClosingCheck[];
} {
  const check = (
    id: InstitutionalDayClosingCheck['id'],
    title: string,
    passed: boolean,
    percentage: number,
    message: string,
    sourceRecordCount: number,
  ): InstitutionalDayClosingCheck => ({
    id,
    title,
    status: passed ? 'passed' : percentage > 0 ? 'warning' : 'blocker',
    percentage,
    message,
    sourceRecordCount,
  });

  const checks: InstitutionalDayClosingCheck[] = [
    check('fee_collection', 'Fee collection reconciled', input.feeCollectionVerified && input.feeCollectionVariance === 0,
      input.feeCollectionVerified ? 100 : input.feeCollectionCount > 0 ? 50 : 0,
      input.feeCollectionVerified && input.feeCollectionVariance === 0 ? 'Fee collection is verified and reconciled.' : 'Fee collection requires verification or variance resolution.',
      input.feeCollectionCount),
    check('cash_custody', 'Cash custody verified', input.cashCustodyVerified && input.cashCountVariance === 0,
      input.cashCustodyVerified ? 100 : 0,
      input.cashCustodyVerified && input.cashCountVariance === 0 ? 'Physical cash matches custody.' : 'Physical cash custody must be verified.',
      input.cashCustodyVerified ? 1 : 0),
    check('bank_deposit', 'Bank deposits matched', input.bankDepositsMatched && input.bankDepositVariance === 0,
      input.bankDepositsMatched ? 100 : 0,
      input.bankDepositsMatched && input.bankDepositVariance === 0 ? 'Deposits are reconciled.' : 'Bank deposits and gateway credits require reconciliation.',
      input.bankDepositsMatched ? 1 : 0),
    check('attendance', 'Attendance verified', input.attendanceVerified && input.attendanceExpectedCount > 0 && input.attendanceVerifiedCount === input.attendanceExpectedCount,
      input.attendanceExpectedCount > 0 ? Math.round((input.attendanceVerifiedCount / input.attendanceExpectedCount) * 100) : 0,
      input.attendanceVerified ? 'Attendance has been verified.' : 'Attendance verification is incomplete.',
      input.attendanceVerifiedCount),
    check('purchases', 'Purchase transactions reviewed', input.purchasesReviewed && input.pendingPurchaseCount === 0,
      input.purchasesReviewed ? 100 : input.pendingPurchaseCount > 0 ? 50 : 0,
      input.pendingPurchaseCount === 0 ? 'Purchase review is complete.' : `${input.pendingPurchaseCount} purchase transaction(s) remain pending review.`,
      input.pendingPurchaseCount),
    check('accounting', 'Accounting vouchers reconciled', input.accountingVouchersReconciled && input.accountingVariance === 0,
      input.accountingVouchersReconciled ? 100 : 0,
      input.accountingVouchersReconciled && input.accountingVariance === 0 ? 'Voucher reconciliation is complete.' : 'Accounting vouchers contain exceptions or imbalance.',
      input.accountingVouchersReconciled ? 1 : 0),
    check('exceptions', 'Pending exceptions reviewed', input.openExceptionCount === 0,
      input.openExceptionCount === 0 ? 100 : Math.max(0, 100 - input.openExceptionCount * 10),
      input.openExceptionCount === 0 ? 'No open operational exceptions remain.' : `${input.openExceptionCount} exception(s) remain unresolved.`,
      input.openExceptionCount),
    check('snapshot', 'Daily snapshot generated', input.snapshotGenerated,
      input.snapshotGenerated ? 100 : 0,
      input.snapshotGenerated ? 'Daily operational snapshot is generated.' : 'Daily snapshot has not been generated.',
      input.snapshotGenerated ? 1 : 0),
  ];

  const readinessPercent = Math.round(checks.reduce((sum, item) => sum + item.percentage, 0) / checks.length);
  const pendingCheckCount = checks.filter((item) => item.status !== 'passed').length;
  const canLock = pendingCheckCount === 0;
  return { readinessPercent, pendingCheckCount, canLock, checks };
}
