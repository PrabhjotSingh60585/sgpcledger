import type { Firestore } from 'firebase-admin/firestore';
import { getPhonePeClient } from '@/lib/phonepe-server';
import { recordVerifiedFeeAccountingEvent } from '@/lib/verified-fee-accounting';

export async function verifyAndFinalizePhonePeOrder(db: Firestore, merchantOrderId: string) {
  const paymentRef = db.collection('online_fee_payments').doc(`phonepe_${merchantOrderId}`);
  const pendingSnap = await paymentRef.get();
  if (!pendingSnap.exists) throw new Error('No matching server-created PhonePe order was found.');
  const pending = pendingSnap.data() || {};
  const branchId = String(pending.branchId || '');
  if (!branchId || String(pending.phonepeMerchantOrderId || '') !== merchantOrderId) throw new Error('PhonePe order is missing its branch or order reference.');
  const { client } = await getPhonePeClient(branchId);
  const status: any = await client.getOrderStatus(merchantOrderId, true);
  if (String(status.merchantOrderId || merchantOrderId) !== merchantOrderId) throw new Error('PhonePe returned a different merchant order reference.');
  if (String(status.state || '').toUpperCase() !== 'COMPLETED') {
    return { success: false, pending: true, state: String(status.state || 'PENDING') };
  }
  const expectedAmountPaise = Number(pending.amountPaise);
  if (!Number.isSafeInteger(expectedAmountPaise) || expectedAmountPaise <= 0 || Number(status.amount) !== expectedAmountPaise) {
    throw new Error('PhonePe payment amount does not match the recorded fee order.');
  }
  const completedAttempt = Array.isArray(status.paymentDetails)
    ? status.paymentDetails.find((attempt: any) => String(attempt.state || '').toUpperCase() === 'COMPLETED')
    : undefined;
  const transactionId = String(completedAttempt?.transactionId || status.orderId || '');
  if (!transactionId || Number(completedAttempt?.amount ?? expectedAmountPaise) !== expectedAmountPaise) {
    throw new Error('PhonePe did not return a completed payment attempt for the recorded amount.');
  }

  const amount = expectedAmountPaise / 100;
  const now = new Date().toISOString();
  const receiptNo = `PP-${transactionId.slice(-8).toUpperCase()}`;
  const feeHeads = Array.isArray(pending.feeHeads) && pending.feeHeads.length
    ? pending.feeHeads
    : [{ headId: 'tuition-fee', headName: 'Tuition Fee (Online)', dueAmount: amount, paidAmount: amount }];
  const receiptRef = db.collection('student_receipts').doc(`online_phonepe_${transactionId.replace(/[^a-zA-Z0-9_-]/g, '_')}`);
  const receiptData = {
    id: receiptRef.id,
    studentId: String(pending.studentId),
    studentName: String(pending.studentName || 'Student'),
    admissionNo: String(pending.admissionNo || ''),
    branchId,
    receiptNo,
    amount,
    balanceAmount: 0,
    mode: 'UPI',
    receivedOn: now,
    transactionDate: now,
    period: String(pending.period || 'Current Cycle'),
    items: feeHeads,
    transactionId,
    source: 'online_upi',
    gateway: 'phonepe',
    utrNumber: transactionId,
    onlinePaymentStatus: 'verified',
    authorizedBy: 'PhonePe Automated Gateway',
    narration: `Verified PhonePe fee payment · ${transactionId} · order ${merchantOrderId}`,
    createdAt: now,
  };
  const finalizedReceiptId = await db.runTransaction(async (tx) => {
    const [currentPaymentSnap, currentReceiptSnap] = await Promise.all([tx.get(paymentRef), tx.get(receiptRef)]);
    if (!currentPaymentSnap.exists) throw new Error('Payment attempt disappeared during finalization.');
    const currentPayment = currentPaymentSnap.data() || {};
    if (String(currentPayment.studentId || '') !== String(pending.studentId) ||
        String(currentPayment.branchId || '') !== branchId ||
        Number(currentPayment.amountPaise) !== expectedAmountPaise ||
        ['failed', 'expired', 'cancelled', 'refunded', 'rejected'].includes(String(currentPayment.status || '').toLowerCase())) {
      throw new Error('The PhonePe payment record changed; no receipt was posted.');
    }
    if (currentPayment.phonepeTransactionId && String(currentPayment.phonepeTransactionId) !== transactionId) {
      throw new Error('This PhonePe order is already linked to a different transaction.');
    }
    if (currentReceiptSnap.exists) {
      const receipt = currentReceiptSnap.data() || {};
      if (String(receipt.transactionId || '') !== transactionId || String(receipt.studentId || '') !== String(pending.studentId) || String(receipt.branchId || '') !== branchId) {
        throw new Error('Receipt ID collision detected; no payment record was changed.');
      }
    } else {
      tx.create(receiptRef, receiptData);
    }
    tx.set(paymentRef, {
      status: 'verified', gateway: 'phonepe', phonepeMerchantOrderId: merchantOrderId,
      phonepeTransactionId: transactionId, utrNumber: transactionId, amount, amountPaise: expectedAmountPaise,
      verifiedBy: 'PhonePe Automated Gateway', verifiedAt: now, receiptId: receiptRef.id, updatedAt: now,
    }, { merge: true });
    return receiptRef.id;
  });

  await recordVerifiedFeeAccountingEvent(db, {
    provider: 'phonepe', paymentId: transactionId, receiptId: finalizedReceiptId, receiptNo,
    branchId, studentId: String(pending.studentId), amount, accountingDate: now.slice(0, 10),
    items: feeHeads.length ? feeHeads : [{ headId: 'tuition-fee', headName: 'Tuition Fee', paidAmount: amount }],
    narration: `Verified PhonePe fee payment ${transactionId}`,
  });
  return { success: true, state: 'COMPLETED', transactionId, receiptId: finalizedReceiptId, receiptNo, amount };
}
