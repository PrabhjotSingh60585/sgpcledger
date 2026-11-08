import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { validatePublicFeePayment } from '@/lib/payments/server-fee-validation';
import { getCashfreeClient } from '@/lib/cashfree-server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const db = getAdminDb();
    if (!db) return NextResponse.json({ success: false, error: 'Database service unavailable.' }, { status: 503 });

    const validation = await validatePublicFeePayment(db, {
      studentId: body.studentId,
      amount: body.amount,
      branchId: body.branchId,
    });
    if (!validation.ok) {
      return NextResponse.json({ success: false, error: validation.error }, { status: validation.status });
    }

    const { client, credentials } = await getCashfreeClient(validation.branchId);
    const cashfreeOrderId = `CF_${Date.now()}_${randomUUID().replace(/-/g, '').slice(0, 8)}`;
    const origin = new URL(request.url).origin;
    const returnUrl = `${origin}/pay/${encodeURIComponent(validation.student.id)}?cashfree_order_id={order_id}`;
    const notifyUrl = `${origin}/api/cashfree/webhook`;

    const amount = validation.amountPaise / 100;
    const sanitizedPhone = String(body.payerPhone || '9999999999').replace(/[^0-9]/g, '').slice(-10) || '9999999999';
    const customerId = (validation.student.id || 'cust').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 45);

    const orderRequest: any = {
      order_id: cashfreeOrderId,
      order_amount: Number(amount.toFixed(2)),
      order_currency: 'INR',
      customer_details: {
        customer_id: customerId,
        customer_name: String(body.payerName || validation.studentName || 'Student Parent').slice(0, 90),
        customer_phone: sanitizedPhone,
        customer_email: String(body.payerEmail || 'accounts@sgpcledger.org'),
      },
      order_meta: {
        return_url: returnUrl,
        notify_url: notifyUrl,
      },
      order_note: `Institutional Fee Payment - ${validation.admissionNo}`,
    };

    const response = await client.PGCreateOrder(orderRequest);
    const orderData = response?.data;

    if (!orderData || !orderData.payment_session_id) {
      throw new Error((orderData as any)?.message || 'Cashfree did not return a payment session ID.');
    }

    const now = new Date().toISOString();
    await db.collection('online_fee_payments').doc(`cashfree_${cashfreeOrderId}`).set({
      id: `cashfree_${cashfreeOrderId}`,
      studentId: validation.student.id,
      studentName: validation.studentName,
      admissionNo: validation.admissionNo,
      branchId: validation.branchId,
      amount: amount,
      amountPaise: validation.amountPaise,
      currency: 'INR',
      payerName: String(body.payerName || 'Parent').trim(),
      payerPhone: sanitizedPhone,
      payerEmail: String(body.payerEmail || ''),
      paymentDate: now.slice(0, 10),
      status: 'pending',
      gateway: 'cashfree',
      cashfreeOrderId,
      cashfreeSessionId: orderData.payment_session_id,
      period: String(body.period || 'Current Cycle'),
      feeHeads: validation.feeHeads,
      narration: `Cashfree order initialized (${cashfreeOrderId})`,
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json({
      success: true,
      orderId: cashfreeOrderId,
      paymentSessionId: orderData.payment_session_id,
      amount: amount,
      currency: 'INR',
      instituteName: credentials.instituteName,
      environment: credentials.environment,
    });
  } catch (error: any) {
    console.error('[cashfree-order] Create failed:', error);
    return NextResponse.json({
      success: false,
      error: error?.message || 'Could not start Cashfree checkout session.',
    }, { status: 500 });
  }
}
