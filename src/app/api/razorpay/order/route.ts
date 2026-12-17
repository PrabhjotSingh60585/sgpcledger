import { NextResponse } from 'next/server';
import { createRazorpayOrder } from '@/lib/razorpay-server';
import { getAdminDb } from '@/lib/firebase-admin';
import { validatePublicFeePayment } from '@/lib/payments/server-fee-validation';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { studentId, studentName, branchId, amount, period } = body;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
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
    const receiptId = `fee_${(authoritativeAdmissionNo || authoritativeStudentId).replace(/[^a-zA-Z0-9]/g, '')}_${Date.now()}`;
    const amountInPaise = validation.amountPaise;

    const order = await createRazorpayOrder({
      amountInPaise,
      receiptId,
      branchId: authoritativeBranchId,
      notes: {
        studentId: authoritativeStudentId,
        studentName: authoritativeStudentName,
        admissionNo: authoritativeAdmissionNo,
        period: period || 'Current Cycle',
      },
    });

    // Persist pending attempt in online_fee_payments for audit & reconciliation
    {
      try {
        const now = new Date().toISOString();
        const paymentRef = db.collection('online_fee_payments').doc(`rzp_${order.orderId}`);
        await paymentRef.set({
          id: `rzp_${order.orderId}`,
          studentId: authoritativeStudentId,
          studentName: authoritativeStudentName,
          admissionNo: authoritativeAdmissionNo,
          branchId: authoritativeBranchId,
          amount: numAmount,
          amountPaise: amountInPaise,
          currency: order.currency || 'INR',
          payerName: (body.payerName || studentName || 'Parent').trim(),
          payerPhone: (body.payerPhone || '').trim(),
          paymentDate: now.split('T')[0],
          status: 'pending',
          gateway: 'razorpay',
          razorpayOrderId: order.orderId,
          period: period || 'Current Cycle',
          feeHeads: authoritativeFeeHeads,
          narration: `Razorpay Order Initialized (${order.orderId})`,
          createdAt: now,
          updatedAt: now,
        });
      } catch (logErr) {
        console.error('Could not persist pending Razorpay order in Firestore:', logErr);
        return NextResponse.json({ success: false, error: 'Could not record payment attempt. Please retry.' }, { status: 503 });
      }
    }

    return NextResponse.json({
      success: true,
      orderId: order.orderId,
      amount: order.amount,
      currency: order.currency,
      keyId: order.keyId,
    });
  } catch (error: unknown) {
    console.error('Create Razorpay order error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Failed to initialize payment order.' },
      { status: 500 }
    );
  }
}
