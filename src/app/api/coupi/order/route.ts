import { NextResponse } from 'next/server';
import { createCoupiPaymentSession } from '@/lib/coupi-server';
import { getAdminDb } from '@/lib/firebase-admin';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      studentId,
      studentName,
      admissionNo,
      branchId,
      amount,
      period,
      payerName,
      payerPhone,
      payerEmail,
    } = body;

    const numAmount = parseFloat(amount);
    if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { success: false, error: 'A valid payment amount is required.' },
        { status: 400 }
      );
    }

    if (!studentId) {
      return NextResponse.json(
        { success: false, error: 'Student ID is required.' },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json(
        { success: false, error: 'Database service unavailable' },
        { status: 503 }
      );
    }

    // Amount strictly handled in integer paise
    const amountInPaise = Math.round(numAmount * 100);
    const orderId = `COUPI-${(admissionNo || studentId).replace(/[^a-zA-Z0-9]/g, '')}-${Date.now()}`;
    const idempotencyKey = `idem_${orderId}`;

    // 1. Create payment session on the authoritative COUPI PG Gateway
    const session = await createCoupiPaymentSession({
      orderId,
      amountInPaise,
      branchId,
      studentId,
      customer: {
        fullName: payerName || studentName || 'Student',
        phoneNumber: payerPhone || '',
        email: payerEmail || '',
      },
      metadata: {
        studentId,
        studentName: studentName || '',
        admissionNo: admissionNo || '',
        branchId: branchId || '',
        period: period || 'Current Cycle',
        feeHeads: Array.isArray(body.feeHeads) ? body.feeHeads : [],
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
      studentId,
      studentName: studentName || 'Student',
      admissionNo: admissionNo || '',
      branchId: branchId || '',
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
      feeHeads: Array.isArray(body.feeHeads) ? body.feeHeads : [],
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
  } catch (error: any) {
    console.error('[Coupi Session Creation Error]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to initialize COUPI payment session.' },
      { status: 500 }
    );
  }
}
