import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: 'Missing payment ID' }, { status: 400 });
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
    }

    // Look up by doc ID
    let docSnap = await db.collection('online_fee_payments').doc(id).get();
    let data: any = null;

    if (docSnap.exists) {
      data = docSnap.data();
    } else {
      // Query by paymentId
      const pSnap = await db.collection('online_fee_payments').where('paymentId', '==', id).limit(1).get();
      if (!pSnap.empty) {
        data = pSnap.docs[0].data();
        docSnap = pSnap.docs[0];
      } else {
        // Query by orderId
        const oSnap = await db.collection('online_fee_payments').where('orderId', '==', id).limit(1).get();
        if (!oSnap.empty) {
          data = oSnap.docs[0].data();
          docSnap = oSnap.docs[0];
        }
      }
    }

    if (!data) {
      return NextResponse.json({ error: `Payment session not found: ${id}` }, { status: 404 });
    }

    const rawStatus = (data.status || 'pending').toUpperCase();
    let publicStatus = rawStatus;
    if (rawStatus === 'VERIFIED') publicStatus = 'SUCCESS';
    if (rawStatus === 'PENDING') publicStatus = 'ACTIVE';

    const amountNum = typeof data.amount === 'number' ? data.amount : parseFloat(data.amount || '0');
    const amountPaise = data.amountPaise ? String(data.amountPaise) : Math.round(amountNum * 100).toString();

    return NextResponse.json({
      paymentId: data.paymentId || docSnap.id,
      sessionId: data.paymentId || docSnap.id,
      orderId: data.orderId || '',
      amount: amountNum.toFixed(2),
      amountPaise,
      currency: data.currency || 'INR',
      status: publicStatus,
      internalStatus: data.status,
      method: data.method || 'UPI',
      utr: data.utrNumber || '',
      verificationLevel: publicStatus === 'SUCCESS' ? 1 : 0,
      verificationSources: publicStatus === 'SUCCESS' ? ['INSTITUTIONAL_LEDGER_AUTO'] : [],
      verificationTag: publicStatus === 'SUCCESS' ? 'VERIFIED' : 'UNVERIFIED',
      completedAt: data.verifiedAt || null,
      returnUrl: data.returnUrl || '',
      studentId: data.studentId || '',
      studentName: data.studentName || '',
      admissionNo: data.admissionNo || '',
      receiptId: data.receiptId || null,
      receiptNo: data.receiptNo || null,
      metadata: {
        branchId: data.branchId || '',
        studentId: data.studentId || '',
        period: data.period || '',
      },
    });
  } catch (error: unknown) {
    console.error('[/api/v1/payments/:id Error]:', error);
    return NextResponse.json(
      { error: (error instanceof Error ? error.message : String(error)) || 'Internal Server Error' },
      { status: 500 }
    );
  }
}
