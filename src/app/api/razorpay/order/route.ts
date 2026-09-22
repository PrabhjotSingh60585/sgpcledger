import { NextResponse } from 'next/server';
import { createRazorpayOrder } from '@/lib/razorpay-server';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { studentId, studentName, admissionNo, branchId, amount, period } = body;

    const numAmount = parseFloat(amount);
    if (!numAmount || isNaN(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { success: false, error: 'Valid payment amount is required.' },
        { status: 400 }
      );
    }

    if (!studentId) {
      return NextResponse.json(
        { success: false, error: 'Student ID is required.' },
        { status: 400 }
      );
    }

    const receiptId = `fee_${(admissionNo || studentId).replace(/[^a-zA-Z0-9]/g, '')}_${Date.now()}`;
    const amountInPaise = Math.round(numAmount * 100);

    const order = await createRazorpayOrder({
      amountInPaise,
      receiptId,
      branchId,
      notes: {
        studentId,
        studentName: studentName || '',
        admissionNo: admissionNo || '',
        period: period || 'Current Cycle',
      },
    });

    return NextResponse.json({
      success: true,
      orderId: order.orderId,
      amount: order.amount,
      currency: order.currency,
      keyId: order.keyId,
    });
  } catch (error: any) {
    console.error('Create Razorpay order error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to initialize payment order.' },
      { status: 500 }
    );
  }
}
