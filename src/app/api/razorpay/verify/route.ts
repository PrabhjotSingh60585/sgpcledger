import { NextResponse } from 'next/server';
import { verifyRazorpaySignature } from '@/lib/razorpay-server';
import { getAdminDb } from '@/lib/firebase-admin';
import { recordVerifiedFeeAccountingEvent } from '@/lib/verified-fee-accounting';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      orderId,
      paymentId,
      signature,
      studentId,
      studentName,
      admissionNo,
      branchId,
      amount,
      period,
      payerName = '',
      payerPhone = '',
      feeHeads,
    } = body;

    if (!orderId || !paymentId || !studentId) {
      return NextResponse.json(
        { success: false, error: 'Incomplete payment verification payload.' },
        { status: 400 }
      );
    }

    const verification = await verifyRazorpaySignature({
      orderId,
      paymentId,
      signature: signature || '',
      branchId,
    });

    if (!verification.isValid) {
      return NextResponse.json(
        { success: false, error: verification.reason || 'Invalid payment signature.' },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json(
        { success: false, error: 'Database service is currently unavailable.' },
        { status: 503 }
      );
    }
    const now = new Date().toISOString();
    const numAmount = parseFloat(amount);
    const receiptNo = `RZP-${paymentId.slice(-6).toUpperCase()}`;

    // Check for idempotency: if already processed, return existing receipt without duplicate ledger creation
    const existingPaymentSnap = await db.collection('online_fee_payments')
      .where('razorpayPaymentId', '==', paymentId)
      .limit(1)
      .get();

    if (!existingPaymentSnap.empty) {
      const existingDoc = existingPaymentSnap.docs[0].data();
      if (existingDoc.receiptId) {
        await recordVerifiedFeeAccountingEvent(db, {
          provider: 'razorpay',
          paymentId,
          receiptId: String(existingDoc.receiptId),
          receiptNo: `RZP-${paymentId.slice(-6).toUpperCase()}`,
          branchId: String(existingDoc.branchId || branchId || ''),
          studentId: String(existingDoc.studentId || studentId || ''),
          amount: Number(existingDoc.amount || amount || 0),
          accountingDate: String(existingDoc.paymentDate || new Date().toISOString().slice(0, 10)),
          items: Array.isArray(feeHeads) && feeHeads.length > 0
            ? feeHeads
            : [{ headId: 'tuition-fee', headName: 'Tuition Fee', paidAmount: Number(existingDoc.amount || amount || 0) }],
          narration: `Verified Razorpay fee payment ${paymentId}`,
        });
      }
      return NextResponse.json({
        success: true,
        message: 'Payment already processed and verified.',
        receiptId: existingDoc.receiptId,
        receiptNo: `RZP-${paymentId.slice(-6).toUpperCase()}`,
        paymentId,
      });
    }

    // 1. Prepare fee items breakdown if provided, otherwise default to Tuition Fee
    const items = Array.isArray(feeHeads) && feeHeads.length > 0
      ? feeHeads
      : [{ headId: 'tuition-fee', headName: 'Tuition Fee (Online)', dueAmount: numAmount, paidAmount: numAmount }];

    // 2. Post directly into student_receipts as verified
    const receiptRef = db.collection('student_receipts').doc();
    const receiptData = {
      id: receiptRef.id,
      studentId,
      branchId: branchId || '',
      receiptNo,
      amount: numAmount,
      balanceAmount: 0,
      mode: 'UPI', // Keep standard mode for financial reports compatibility
      receivedOn: now,
      transactionDate: now,
      period: period || 'Current Cycle',
      items,
      transactionId: paymentId,
      source: 'online_upi',
      gateway: 'razorpay',
      utrNumber: paymentId,
      onlinePaymentStatus: 'verified',
      authorizedBy: 'Razorpay Automated Gateway',
      narration: `Verified Razorpay Online Payment — ID: ${paymentId}, Order: ${orderId}, Payer: ${payerName} (${payerPhone})`,
      createdAt: now,
    };
    await receiptRef.set(receiptData);

    // 3. Post/update into online_fee_payments
    const pendingDocRef = db.collection('online_fee_payments').doc(`rzp_${orderId}`);
    const pendingSnap = await pendingDocRef.get();
    const paymentRef = pendingSnap.exists ? pendingDocRef : db.collection('online_fee_payments').doc(`rzp_${paymentId}`);

    const paymentData = {
      id: paymentRef.id,
      studentId,
      studentName: studentName || 'Student',
      admissionNo: admissionNo || '',
      branchId: branchId || '',
      amount: numAmount,
      amountPaise: Math.round(numAmount * 100),
      utrNumber: paymentId,
      payerName: payerName.trim() || studentName || 'Parent',
      payerPhone: payerPhone.trim(),
      paymentDate: now.split('T')[0],
      status: 'verified',
      gateway: 'razorpay',
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: signature || '',
      verifiedBy: 'Razorpay Automated Gateway',
      verifiedAt: now,
      receiptId: receiptRef.id,
      period: period || 'Current Cycle',
      narration: `Razorpay Online Instant Collection (ID: ${paymentId})`,
      updatedAt: now,
    };
    await paymentRef.set(paymentData, { merge: true });

    await recordVerifiedFeeAccountingEvent(db, {
      provider: 'razorpay',
      paymentId,
      receiptId: receiptRef.id,
      receiptNo,
      branchId: branchId || '',
      studentId,
      amount: numAmount,
      accountingDate: now.slice(0, 10),
      items,
      narration: `Verified Razorpay fee payment ${paymentId}`,
    });

    return NextResponse.json({
      success: true,
      message: 'Payment verified and posted to student fee ledger.',
      receiptId: receiptRef.id,
      receiptNo,
      paymentId,
    });
  } catch (error: any) {
    console.error('Verify Razorpay payment error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Payment verification failed.' },
      { status: 500 }
    );
  }
}
