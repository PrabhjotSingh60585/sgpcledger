import { NextResponse } from 'next/server';
import { verifyRazorpaySignature } from '@/lib/razorpay-server';
import { getAdminDb } from '@/lib/firebase-admin';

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
    const now = new Date().toISOString();
    const numAmount = parseFloat(amount);
    const receiptNo = `RZP-${paymentId.slice(-6).toUpperCase()}`;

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

    // 3. Post into online_fee_payments
    const paymentRef = db.collection('online_fee_payments').doc();
    const paymentData = {
      id: paymentRef.id,
      studentId,
      studentName: studentName || 'Student',
      admissionNo: admissionNo || '',
      branchId: branchId || '',
      amount: numAmount,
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
      createdAt: now,
      period: period || 'Current Cycle',
      narration: `Razorpay Online Instant Collection (ID: ${paymentId})`,
    };
    await paymentRef.set(paymentData);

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
