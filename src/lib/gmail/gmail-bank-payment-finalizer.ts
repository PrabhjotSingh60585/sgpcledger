import type { Firestore } from 'firebase-admin/firestore';
import type { ParsedBankAlert } from './gmail-types';
import { hashTransactionKey } from './gmail-crypto';
import { recordVerifiedFeeAccountingEvent } from '@/lib/verified-fee-accounting';
import { validateFeeAllocations } from '@/lib/payments/fee-allocation-validation';

export async function confirmGmailBankPayment(db: Firestore, params: { alertId: string; branchId: string; reviewedBy: string }) {
  const alertRef = db.collection('bank_email_transactions').doc(params.alertId);
  const alertSnap = await alertRef.get();
  if (!alertSnap.exists) throw new Error('Bank email transaction was not found.');
  const alert = alertSnap.data() as ParsedBankAlert;
  if (alert.branchId !== params.branchId) throw new Error('Bank transaction belongs to another institution.');
  if (alert.isSimulated) throw new Error('Simulated bank alerts cannot generate official fee receipts.');
  if (alert.transactionType !== 'CREDIT' || alert.paymentMatchStatus !== 'EXACT_UTR_AMOUNT_MATCH' || !alert.matchedPaymentId) {
    throw new Error('Only an exact incoming-credit UTR and amount match can be confirmed.');
  }
  if (!alert.referenceNo || alert.referenceNo.startsWith('MSG-') || !Number.isFinite(alert.amount) || alert.amount <= 0) {
    throw new Error('A real bank UTR and positive credit amount are required.');
  }

  const paymentRef = db.collection('online_fee_payments').doc(alert.matchedPaymentId);
  const paymentSnap = await paymentRef.get();
  if (!paymentSnap.exists) throw new Error('Matched online payment session no longer exists.');
  const payment = paymentSnap.data() || {};
  if (String(payment.branchId || '') !== params.branchId ||
      Math.round(Number(payment.amount || 0) * 100) !== Math.round(alert.amount * 100) ||
      String(payment.utrNumber || '').toUpperCase() !== alert.referenceNo.toUpperCase()) {
    throw new Error('Payment session no longer matches this bank credit. No receipt was issued.');
  }
  if (String(payment.status || '').toLowerCase() === 'verified' && payment.receiptId) {
    const existingReceipt = await db.collection('student_receipts').doc(String(payment.receiptId)).get();
    if (!existingReceipt.exists) throw new Error('Payment is marked verified but its receipt is missing. Audit reconciliation is required.');
    return { success: true, alreadyVerified: true, receiptId: payment.receiptId, receiptNo: payment.receiptNo || existingReceipt.data()?.receiptNo || '' };
  }
  if (String(payment.status || '').toLowerCase() !== 'pending') throw new Error('Only pending payment sessions can be confirmed.');

  const now = new Date().toISOString();
  const paymentId = alert.matchedPaymentId;
  const receiptNo = String(payment.receiptNo || ('BANK-' + alert.referenceNo.slice(-8).toUpperCase()));
  const receiptRef = db.collection('student_receipts').doc('gmail_bank_' + hashTransactionKey([params.branchId, paymentId]));
  const observationRef = db.collection('bank_credit_observations').doc('gmail_' + hashTransactionKey([params.branchId, alert.referenceNo]));
  const auditRef = db.collection('audit_logs').doc();

  const result = await db.runTransaction(async tx => {
    const [currentPaymentSnap, currentAlertSnap, currentReceiptSnap, observationSnap] = await Promise.all([
      tx.get(paymentRef), tx.get(alertRef), tx.get(receiptRef), tx.get(observationRef),
    ]);
    if (!currentPaymentSnap.exists || !currentAlertSnap.exists) throw new Error('Payment or bank alert disappeared during confirmation.');
    const currentPayment = currentPaymentSnap.data() || {};
    const currentAlert = currentAlertSnap.data() || {};
    const feeHeads = validateFeeAllocations(currentPayment.feeHeads, alert.amount);
    if (currentAlert.isSimulated || currentAlert.transactionType !== 'CREDIT') {
      throw new Error('Only an actual incoming bank credit can be confirmed.');
    }
    if (currentAlert.branchId !== params.branchId || currentAlert.paymentMatchStatus !== 'EXACT_UTR_AMOUNT_MATCH' ||
        currentAlert.matchedPaymentId !== paymentId || currentAlert.referenceNo !== alert.referenceNo ||
        Math.round(Number(currentAlert.amount || 0) * 100) !== Math.round(alert.amount * 100)) {
      throw new Error('Bank alert changed during confirmation. Refresh and review again.');
    }
    if (String(currentPayment.branchId || '') !== params.branchId ||
        String(currentPayment.utrNumber || '').toUpperCase() !== alert.referenceNo.toUpperCase() ||
        Math.round(Number(currentPayment.amount || 0) * 100) !== Math.round(alert.amount * 100)) {
      throw new Error('Payment session changed during confirmation.');
    }
    if (String(currentPayment.status || '').toLowerCase() === 'verified' && currentPayment.receiptId) {
      return { receiptId: String(currentPayment.receiptId), receiptNo: String(currentPayment.receiptNo || receiptNo), alreadyVerified: true, feeHeads };
    }
    if (String(currentPayment.status || '').toLowerCase() !== 'pending') throw new Error('Payment is no longer pending.');
    if (observationSnap.exists) {
      const observation = observationSnap.data() || {};
      if (String(observation.branchId || '') !== params.branchId ||
          String(observation.utrNumber || '').toUpperCase() !== alert.referenceNo.toUpperCase() ||
          Math.round(Number(observation.amount || 0) * 100) !== Math.round(alert.amount * 100) ||
          (observation.matchedPaymentId && String(observation.matchedPaymentId) !== paymentId)) {
        throw new Error('A conflicting bank-credit observation already exists for this UTR.');
      }
    } else {
      tx.create(observationRef, {
        id: observationRef.id, branchId: params.branchId, amount: alert.amount, amountStr: alert.amount.toFixed(2),
        utrNumber: alert.referenceNo, direction: 'credit', status: 'matched',
        source: 'BANK_EMAIL_REVIEWED_BY_ACCOUNTANT', verificationSource: 'BANK_EMAIL_REVIEWED_BY_ACCOUNTANT',
        reviewedBy: params.reviewedBy, reviewedAt: now, sourceEmailMessageId: alert.originalEmailReference?.messageId || '',
        sourceEmailSender: alert.originalEmailReference?.sender || '', bankName: alert.bankName,
        accountSuffix: alert.accountSuffix, matchedPaymentId: paymentId, matchedAt: now, createdAt: now,
      });
    }
    if (observationSnap.exists) tx.set(observationRef, { status: 'matched', matchedPaymentId: paymentId, matchedAt: now, reviewedBy: params.reviewedBy, reviewedAt: now }, { merge: true });
    if (currentReceiptSnap.exists) {
      const existingReceipt = currentReceiptSnap.data() || {};
      if (String(existingReceipt.transactionId || '') !== paymentId ||
          String(existingReceipt.studentId || '') !== String(currentPayment.studentId || '') ||
          String(existingReceipt.branchId || '') !== params.branchId ||
          Math.round(Number(existingReceipt.amount || 0) * 100) !== Math.round(alert.amount * 100)) {
        throw new Error('An existing receipt conflicts with this payment session.');
      }
    }
    if (!currentReceiptSnap.exists) {
      tx.create(receiptRef, {
        id: receiptRef.id, studentId: String(currentPayment.studentId || ''), studentName: String(currentPayment.studentName || 'Student'),
        admissionNo: String(currentPayment.admissionNo || ''), branchId: params.branchId, receiptNo, amount: alert.amount,
        balanceAmount: 0, mode: 'Online', receivedOn: now, transactionDate: alert.transactionDate || alert.date,
        period: String(currentPayment.period || 'Current Cycle'), items: feeHeads, transactionId: paymentId,
        source: 'online_upi', gateway: String(currentPayment.gateway || 'bank_email'), utrNumber: alert.referenceNo,
        onlinePaymentStatus: 'verified', authorizedBy: params.reviewedBy,
        narration: 'Bank credit reviewed against statement and matched to UTR ' + alert.referenceNo,
        createdAt: now,
      });
    }
    tx.set(paymentRef, { status: 'verified', utrNumber: alert.referenceNo, verifiedBy: params.reviewedBy, verifiedAt: now, receiptId: receiptRef.id, receiptNo, updatedAt: now }, { merge: true });
    tx.set(alertRef, { reconciliationStatus: 'VERIFIED', status: 'VERIFIED', paymentMatchStatus: 'ALREADY_VERIFIED', requiresAccountantApproval: false, approvedBy: params.reviewedBy, approvedAt: now, matchedVoucherId: receiptRef.id, matchedVoucherType: 'Student Fee Receipt', updatedAt: now }, { merge: true });
    tx.create(auditRef, { action: 'BANK_EMAIL_PAYMENT_CONFIRMED', module: 'bank_reconciliation', recordId: alert.id, paymentId, receiptId: receiptRef.id, receiptNo, branchId: params.branchId, actor: params.reviewedBy, sourceEmailMessageId: alert.originalEmailReference?.messageId || '', bankReference: alert.referenceNo, amount: alert.amount, createdAt: now });
    return { receiptId: receiptRef.id, receiptNo, alreadyVerified: false, feeHeads };
  });

  // Idempotent accounting finalization runs on retries too, so a crash after
  // receipt creation cannot permanently skip the authoritative journal event.
  const accounting = await recordVerifiedFeeAccountingEvent(db, {
    provider: String(payment.gateway || 'sgpc_bank_email'), paymentId, receiptId: result.receiptId, receiptNo: result.receiptNo,
    branchId: params.branchId, studentId: String(payment.studentId || ''), amount: alert.amount,
    accountingDate: (alert.transactionDate || alert.date || now.slice(0, 10)).slice(0, 10), items: result.feeHeads,
    narration: 'Accountant-confirmed bank email credit ' + alert.referenceNo,
  });
  const accountingStatus = accounting.status;
  const accountingReason = accounting.reason;
  return { success: true, receiptId: result.receiptId, receiptNo: result.receiptNo, alreadyVerified: result.alreadyVerified, accountingStatus, accountingReason };
}
