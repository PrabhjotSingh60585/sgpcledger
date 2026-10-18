import type { Cheque, BankStatementTransaction, BankDetail } from '@/lib/types';

export interface ChequeMatchResult {
  chequeId: string;
  chequeNo: string;
  matchedTransactionId?: string;
  clearingDate?: string;
  bankRef?: string;
  confidence: 'DEFINITIVE' | 'AMBIGUOUS' | 'NO_MATCH';
  suggestedStatus: 'Cleared' | 'Bounced' | 'Reconciliation Required';
  matchReason: string;
}

/**
 * Normalizes cheque numbers by stripping leading zeros and whitespace.
 * e.g., '004521' -> '4521'
 */
export function normalizeChequeNo(no: string | undefined | null): string {
  if (!no) return '';
  return no.trim().replace(/^0+/, '');
}

/**
 * Checks whether a bank transaction description or reference contains the cheque number.
 */
export function containsChequeNumber(text: string | undefined | null, chequeNo: string): boolean {
  if (!text || !chequeNo) return false;
  const rawClean = chequeNo.trim();
  const normalized = normalizeChequeNo(chequeNo);
  const upper = text.toUpperCase();

  // Look for exact number boundary or with common bank prefixes: CHQ, CLG, CTS, CHEQUE
  const regexRaw = new RegExp(`\\b${rawClean}\\b`, 'i');
  const regexNorm = new RegExp(`\\b${normalized}\\b`, 'i');

  return (
    upper.includes(rawClean) ||
    (normalized.length >= 4 && upper.includes(normalized)) ||
    regexRaw.test(text) ||
    regexNorm.test(text)
  );
}

/**
 * Analyzes whether a bank statement transaction indicates a bounce/return.
 */
export function isReturnOrBounceTransaction(description: string = '', ref: string = ''): boolean {
  const combined = `${description} ${ref}`.toUpperCase();
  return (
    combined.includes('BOUNCE') ||
    combined.includes('RETURN') ||
    combined.includes('DISHONOR') ||
    combined.includes('REJECT') ||
    combined.includes('INSUFFICIENT') ||
    combined.includes('CTS RET')
  );
}

/**
 * Evaluates whether a cheque is stale (older than 3 months under Indian RBI banking standards).
 */
export function isChequeStale(chequeDateIso: string): boolean {
  if (!chequeDateIso) return false;
  const cDate = new Date(chequeDateIso);
  if (isNaN(cDate.getTime())) return false;
  const diffDays = (Date.now() - cDate.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays > 90; // > 90 days = Stale instrument
}

/**
 * Matches a list of registered cheques against live bank statement transactions.
 * Strict rules:
 * 1. Definitive match requires:
 *    - Bank statement text contains the Cheque No / Instrument Ref
 *    - Matching transaction direction (Outbound = Withdrawal/Debit, Inbound = Deposit/Credit)
 *    - Exact Amount
 * 2. Ambiguous match:
 *    - Exact Amount & close date range, BUT no verified cheque number in description.
 *    - Amount and date alone are NEVER treated as definitive clearance. Flagged as 'Reconciliation Required'.
 */
export function matchChequesWithBankStatement(params: {
  cheques: Cheque[];
  bankTransactions: BankStatementTransaction[];
  bankDetails?: BankDetail[];
  dateWindowDays?: number;
}): {
  matches: ChequeMatchResult[];
  unmatchedTransactions: BankStatementTransaction[];
  unmatchedCheques: Cheque[];
} {
  const { cheques, bankTransactions, dateWindowDays = 15 } = params;

  const matches: ChequeMatchResult[] = [];
  const claimedTxIds = new Set<string>();

  // Process each pending/presented cheque
  const candidateCheques = cheques.filter(
    (c) =>
      c.status !== 'Cleared' &&
      c.status !== 'Cancelled'
  );

  for (const chq of candidateCheques) {
    const chqAmount = Math.abs(Number(chq.amount) || 0);
    const chqDate = new Date(chq.date).getTime();
    const isOutbound = chq.type === 'Outbound';

    // Filter potential transactions: matching direction
    const potentialTxs = bankTransactions.filter((tx) => {
      if (claimedTxIds.has(tx.id)) return false;
      const isDebit = tx.amount < 0 || tx.type === 'Withdrawal';
      const isCredit = tx.amount > 0 || tx.type === 'Deposit';
      if (isOutbound && !isDebit) return false;
      if (!isOutbound && !isCredit) return false;

      // Verify date window
      const txDate = new Date(tx.transactionDate).getTime();
      const dayDiff = Math.abs(txDate - chqDate) / (1000 * 60 * 60 * 24);
      return dayDiff <= dateWindowDays;
    });

    // 1. Check for DEFINITIVE match (Cheque number match + exact amount)
    const definitiveTx = potentialTxs.find((tx) => {
      const txAmt = Math.abs(Number(tx.amount) || 0);
      const amountMatches = Math.abs(txAmt - chqAmount) < 0.01;
      const chqNumberMatches =
        containsChequeNumber(tx.description, chq.chequeNo) ||
        containsChequeNumber(tx.bankReferenceNumber, chq.chequeNo);

      return amountMatches && chqNumberMatches;
    });

    if (definitiveTx) {
      claimedTxIds.add(definitiveTx.id);
      const isBounced = isReturnOrBounceTransaction(
        definitiveTx.description,
        definitiveTx.bankReferenceNumber
      );

      matches.push({
        chequeId: chq.id,
        chequeNo: chq.chequeNo,
        matchedTransactionId: definitiveTx.id,
        clearingDate: definitiveTx.transactionDate,
        bankRef: definitiveTx.bankReferenceNumber || definitiveTx.id,
        confidence: 'DEFINITIVE',
        suggestedStatus: isBounced ? 'Bounced' : 'Cleared',
        matchReason: isBounced
          ? `Bank returned/bounced entry identified for Chq #${chq.chequeNo} (Ref: ${definitiveTx.bankReferenceNumber || 'N/A'})`
          : `Definitive match: Verified Cheque #${chq.chequeNo} debited/credited with exact amount ₹${chqAmount.toLocaleString('en-IN')}`,
      });
      continue;
    }

    // 2. Check for AMBIGUOUS match (Exact amount + close date, but NO cheque number in bank text)
    const ambiguousTx = potentialTxs.find((tx) => {
      const txAmt = Math.abs(Number(tx.amount) || 0);
      return Math.abs(txAmt - chqAmount) < 0.01;
    });

    if (ambiguousTx) {
      matches.push({
        chequeId: chq.id,
        chequeNo: chq.chequeNo,
        matchedTransactionId: ambiguousTx.id,
        clearingDate: ambiguousTx.transactionDate,
        bankRef: ambiguousTx.bankReferenceNumber,
        confidence: 'AMBIGUOUS',
        suggestedStatus: 'Reconciliation Required',
        matchReason: `Exact amount match ₹${chqAmount.toLocaleString('en-IN')} on ${new Date(ambiguousTx.transactionDate).toLocaleDateString()}, but statement text lacks explicit Cheque #${chq.chequeNo}. Manual verification required.`,
      });
      continue;
    }

    // 3. Check for Stale Cheque
    if (isChequeStale(chq.date)) {
      matches.push({
        chequeId: chq.id,
        chequeNo: chq.chequeNo,
        confidence: 'NO_MATCH',
        suggestedStatus: 'Reconciliation Required',
        matchReason: `Instrument date (${new Date(chq.date).toLocaleDateString()}) is older than 90 days. Flagged as Stale / Expired under banking norms.`,
      });
    }
  }

  const unmatchedTransactions = bankTransactions.filter((tx) => !claimedTxIds.has(tx.id));
  const matchedChequeIds = new Set(matches.map((m) => m.chequeId));
  const unmatchedCheques = cheques.filter((c) => !matchedChequeIds.has(c.id));

  return {
    matches,
    unmatchedTransactions,
    unmatchedCheques,
  };
}
