import type { Firestore } from 'firebase-admin/firestore';
import { getCashfreeClient } from '@/lib/cashfree-server';
import { recordVerifiedFeeAccountingEvent } from '@/lib/verified-fee-accounting';

export async function verifyAndFinalizeCashfreeOrder(db: Firestore, orderId: string) {
  const paymentRef = db.collection('online_fee_payments').doc(`cashfree_${orderId}`);
  const pendingSnap = await paymentRef.get();
  if (!pendingSnap.exists) {
    throw new Error('No matching server-created Cashfree order was found.');
  }

  const pending = pendingSnap.data() || {};
  const branchId = String(pending.branchId || '');
  if (!branchId || String(pending.cashfreeOrderId || '') !== orderId) {
    throw new Error('Cashfree order is missing its branch or order reference.');
  }

  const { client } = await getCashfreeClient(branchId);
  const response = await client.PGFetchOrder(orderId);
  const orderDetails = response?.data;

  if (!orderDetails) {
    throw new Error('Cashfree order status could not be retrieved.');
  }

  const orderStatus = String(orderDetails.order_status || '').toUpperCase();
  if (orderStatus !== 'PAID') {
    return {
      success: false,
      pending: orderStatus === 'ACTIVE' || orderStatus === 'PENDING',
      status: orderStatus,
    };
  }

  const expectedAmount = Number(pending.amount);
  if (!Number.isFinite(expectedAmount) || expectedAmount <= 0 || Number(orderDetails.order_amount) !== expectedAmount) {
    throw new Error('Cashfree payment amount does not match the recorded fee order.');
  }

  const transactionId = orderDetails.cf_order_id ? String(orderDetails.cf_order_id) : orderId;
  const now = new Date().toISOString();
  const receiptNo = `CF-${orderId.slice(-8).toUpperCase()}`;
  const feeHeads = Array.isArray(pending.feeHeads) && pending.feeHeads.length
    ? pending.feeHeads
    : [{ headId: 'tuition-fee', headName: 'Tuition Fee (Cashfree Online)', dueAmount: expectedAmount, paidAmount: expectedAmount }];

  const receiptRef = db.collection('student_receipts').doc(`online_cashfree_${orderId.replace(/[^a-zA-Z0-9_-]/g, '_')}`);
  const receiptData: any = {
    id: receiptRef.id,
    studentId: String(pending.studentId),
    studentName: String(pending.studentName || 'Student'),
    admissionNo: String(pending.admissionNo || ''),
    branchId,
    receiptNo,
    amount: expectedAmount,
    balanceAmount: 0,
    mode: 'Online',
    receivedOn: now,
    transactionDate: now,
    period: String(pending.period || 'Current Cycle'),
    items: feeHeads,
    transactionId,
    source: 'online_upi',
    gateway: 'cashfree',
    utrNumber: transactionId,
    onlinePaymentStatus: 'verified',
    authorizedBy: 'Cashfree Automated Gateway',
    narration: `Verified Cashfree fee payment · ${transactionId} · order ${orderId}`,
    createdAt: now,
  };

  const finalizedReceiptId = await db.runTransaction(async (tx) => {
    const existingSnap = await tx.get(receiptRef);
    if (!existingSnap.exists) {
      tx.set(receiptRef, receiptData);
    }
    tx.update(paymentRef, {
      status: 'verified',
      gateway: 'cashfree',
      cashfreeOrderId: orderId,
      receiptId: receiptRef.id,
      verifiedAt: now,
      verifiedBy: 'Cashfree API Verification',
      updatedAt: now,
    });
    return receiptRef.id;
  });

  try {
    await recordVerifiedFeeAccountingEvent(db, {
      provider: 'cashfree',
      paymentId: transactionId,
      receiptId: finalizedReceiptId,
      receiptNo,
      branchId,
      studentId: String(pending.studentId),
      amount: expectedAmount,
      accountingDate: now.slice(0, 10),
      items: feeHeads.length ? feeHeads : [{ headId: 'tuition-fee', headName: 'Tuition Fee', paidAmount: expectedAmount }],
      narration: `Verified Cashfree fee payment ${transactionId}`,
    });
  } catch (accountingError) {
    console.warn('[cashfree] Auto accounting post warning:', accountingError);
  }

  return {
    success: true,
    status: 'PAID',
    receiptId: finalizedReceiptId,
    receiptNo,
    orderId,
  };
}
