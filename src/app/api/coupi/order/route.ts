import { NextResponse } from 'next/server';
import { createCoupiPaymentSession } from '@/lib/coupi-server';
import { getAdminDb } from '@/lib/firebase-admin';
import { validatePublicFeePayment } from '@/lib/payments/server-fee-validation';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      studentId,
      studentName,
      branchId,
      amount,
      period,
      payerName,
      payerPhone,
      payerEmail,
    } = body;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json(
        { success: false, error: 'Database service unavailable' },
        { status: 503 }
      );
    }

    const validation = await validatePublicFeePayment(db, { studentId, amount, branchId });
    if (!validation.ok) {
      return NextResponse.json({ success: false, error: validation.error }, { status: validation.status });
    }
    const numAmount = validation.amountPaise / 100;
    const authoritativeStudentId = validation.student.id;
    const authoritativeStudentName = validation.studentName;
    const authoritativeAdmissionNo = validation.admissionNo;
    const authoritativeBranchId = validation.branchId;
    const authoritativeFeeHeads = validation.feeHeads;

    // Amount strictly handled in integer paise, using server-calculated payable balance.
    const amountInPaise = validation.amountPaise;
    const orderId = `COUPI-${(authoritativeAdmissionNo || authoritativeStudentId).replace(/[^a-zA-Z0-9]/g, '')}-${Date.now()}`;
    const idempotencyKey = `idem_${orderId}`;

    // 1. Create payment session on the authoritative COUPI PG Gateway
    const session = await createCoupiPaymentSession({
      orderId,
      amountInPaise,
      branchId: authoritativeBranchId,
      studentId: authoritativeStudentId,
      customer: {
        fullName: payerName || authoritativeStudentName || 'Student',
        phoneNumber: payerPhone || '',
        email: payerEmail || '',
      },
      metadata: {
        studentId: authoritativeStudentId,
        studentName: authoritativeStudentName,
        admissionNo: authoritativeAdmissionNo,
        branchId: authoritativeBranchId,
        period: period || 'Current Cycle',
        feeHeads: authoritativeFeeHeads,
        createdVia: 'online_fee_coupi',
      },
      idempotencyKey,
    });

    // 2. Persist a PENDING payment attempt record in online_fee_payments for audit & reconciliation
    const now = new Date().toISOString();
    const paymentRef = db.collection('online_fee_payments').doc(session.paymentId);
    await paymentRef.set({
      id: session.paymentId,
      paymentId: session.paymentId,
      orderId: session.orderId,
      studentId: authoritativeStudentId,
      studentName: authoritativeStudentName,
      admissionNo: authoritativeAdmissionNo,
      branchId: authoritativeBranchId,
      amount: numAmount,
      amountPaise: amountInPaise,
      currency: session.currency || 'INR',
      payerName: (payerName || studentName || 'Parent').trim(),
      payerPhone: (payerPhone || '').trim(),
      payerEmail: (payerEmail || '').trim(),
      paymentDate: now.split('T')[0],
      status: 'pending',
      gateway: 'coupi',
      checkoutUrl: session.checkoutUrl,
      period: period || 'Current Cycle',
      feeHeads: authoritativeFeeHeads,
      narration: `COUPI Sovereign UPI Session Initialized (Order: ${session.orderId})`,
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json({
      success: true,
      paymentId: session.paymentId,
      orderId: session.orderId,
      amount: session.amount,
      amountPaise: session.amountPaise,
      currency: session.currency,
      checkoutUrl: session.checkoutUrl,
      portalUrl: session.portalUrl,
      merchantId: session.merchantId,
    });
  } catch (error: unknown) {
    console.error('[Coupi Session Creation Error]:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to initialize COUPI payment session.' },
      { status: 500 }
    );
  }
}
