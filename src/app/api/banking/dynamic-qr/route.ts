import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { resolveTrustBankConfig, generateDynamicUpiQrDataUrl } from '@/lib/dynamic-upi-qr';
import { validatePublicFeePayment } from '@/lib/payments/server-fee-validation';
import { getRequestPrincipal } from '@/lib/api-auth';

export const dynamic = 'force-dynamic';

/**
 * POST /api/banking/dynamic-qr
 *
 * Generates a dynamic, payment-ready UPI QR code for fee collection.
 * - Enforces server-side amount validation
 * - Resolves the configured trust bank account and verified UPI VPA for the branch
 * - Automatically invalidates/supersedes previous sessions if amount changes to prevent stale QR reuse
 * - Encodes student identifiers (admission number, class, orderId) into standard UPI parameters
 * - Persists complete fee head and student metadata in online_fee_payments
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      studentId = '',
      studentName = 'Student',
      admissionNo = '',
      className = '',
      branchId = '',
      amount,
      feeHeads = [],
      oldPaymentId = '',
      payerName = '',
      payerPhone = '',
    } = body;

    // 1. Strict Server-side Validation of Amount
    const parsedAmount = typeof amount === 'number' ? amount : parseFloat(String(amount));
    if (isNaN(parsedAmount) || parsedAmount <= 0 || !isFinite(parsedAmount)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid fee amount: "${amount}". Amount must be a positive number greater than ₹0.`,
        },
        { status: 400 }
      );
    }

    let roundedAmount = Math.round(parsedAmount * 100) / 100;
    let authoritativeStudentName = studentName;
    let authoritativeAdmissionNo = admissionNo;
    let authoritativeBranchId = branchId;
    let authoritativeFeeHeads = feeHeads;

    const db = getAdminDb();
    if (studentId) {
      if (!db) {
        return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
      }
      const validation = await validatePublicFeePayment(db, {
        studentId,
        amount: parsedAmount,
        branchId,
      });
      if (!validation.ok) {
        return NextResponse.json({ success: false, error: validation.error }, { status: validation.status });
      }
      roundedAmount = validation.amountPaise / 100;
      authoritativeStudentName = validation.studentName;
      authoritativeAdmissionNo = validation.admissionNo;
      authoritativeBranchId = validation.branchId;
      authoritativeFeeHeads = validation.feeHeads;
    } else {
      const principal = await getRequestPrincipal(request);
      if (!principal || !principal.isManagement) {
        return NextResponse.json({ success: false, error: 'Unauthorized: studentId or authenticated branch management session required.' }, { status: 401 });
      }
    }
    const amountPaise = Math.round(roundedAmount * 100);

    // 2. Resolve Trust Bank Account & Verified VPA
    const trustConfig = await resolveTrustBankConfig(authoritativeBranchId);
    if (!trustConfig.vpa) {
      return NextResponse.json(
        {
          success: false,
          error: 'No verified trust UPI ID (VPA) is configured for this branch. Please configure a valid trust beneficiary account in Branch Gateway Settings.',
        },
        { status: 422 }
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString(); // 15-minute validity window

    // 3. Stale QR Code Prevention: Invalidate previous pending session if amount was adjusted
    if (db && oldPaymentId) {
      try {
        const oldDocRef = db.collection('online_fee_payments').doc(oldPaymentId);
        const oldDoc = await oldDocRef.get();
        if (oldDoc.exists) {
          const oldData = oldDoc.data() || {};
          if (oldData.status === 'pending') {
            await oldDocRef.update({
              status: 'superseded',
              supersededAt: nowIso,
              supersededReason: 'Amount changed by cashier or user',
              updatedAt: nowIso,
            });
          }
        }
      } catch (err) {
        console.warn('[dynamic-qr] Notice invalidating old session:', err);
      }
    }

    // 4. Generate Unique Transaction Reference and Payment ID
    const shortRand = Math.floor(1000 + Math.random() * 9000);
    const orderId = `SGPC-${admissionNo ? admissionNo.replace(/[^a-zA-Z0-9]/g, '') : 'FEE'}-${Date.now().toString(36).toUpperCase()}-${shortRand}`;
    const paymentId = `cpi_dyn_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

    // 5. Generate NPCI Dynamic UPI Intent URI and Crisp QR Data URL
    const qrResult = await generateDynamicUpiQrDataUrl({
      vpa: trustConfig.vpa,
      payeeName: trustConfig.payeeName,
      amount: roundedAmount,
      transactionRef: orderId,
      admissionNo,
      studentName,
      className,
    });

    // 6. Persist Complete Payment Session in online_fee_payments
    if (db) {
      await db.collection('online_fee_payments').doc(paymentId).set({
        id: paymentId,
        paymentId,
        orderId,
        studentId,
        studentName,
        admissionNo,
        className,
        branchId,
        amount: roundedAmount,
        amountPaise,
        currency: 'INR',
        status: 'pending',
        gateway: 'dynamic_upi',
        upiIntentUri: qrResult.upiIntentUri,
        vpa: trustConfig.vpa,
        payeeName: trustConfig.payeeName,
        bankName: trustConfig.bankName,
        accountNumber: trustConfig.accountNumber ? `••••${trustConfig.accountNumber.slice(-4)}` : null,
        ifscCode: trustConfig.ifscCode || null,
        feeHeads: Array.isArray(feeHeads) ? feeHeads : null,
        payerName: payerName || studentName,
        payerPhone: payerPhone || '',
        expiresAt,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    return NextResponse.json({
      success: true,
      paymentId,
      orderId,
      amount: qrResult.amountFormatted,
      payableAmount: roundedAmount,
      currency: 'INR',
      status: 'pending',
      vpa: trustConfig.vpa,
      payeeName: trustConfig.payeeName,
      bankName: trustConfig.bankName,
      source: trustConfig.source,
      upiIntentUri: qrResult.upiIntentUri,
      qrDataUrl: qrResult.qrDataUrl,
      expiresAt,
      student: {
        id: studentId,
        name: studentName,
        admissionNo,
        className,
        branchId,
      },
    }, { status: 201 });
  } catch (error: any) {
    console.error('[Dynamic UPI QR Generation Error]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to generate dynamic UPI QR code' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/banking/dynamic-qr
 *
 * Real-time poll or query for dynamic UPI payment session status.
 * Returns authoritative state: 'pending' | 'verified' | 'expired' | 'superseded' | 'failed'.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const paymentId = searchParams.get('paymentId')?.trim();
    const orderId = searchParams.get('orderId')?.trim();

    if (!paymentId && !orderId) {
      return NextResponse.json(
        { success: false, error: 'Either paymentId or orderId query parameter is required' },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    let docSnap: any = null;
    if (paymentId) {
      docSnap = await db.collection('online_fee_payments').doc(paymentId).get();
    } else if (orderId) {
      const qSnap = await db.collection('online_fee_payments').where('orderId', '==', orderId).limit(1).get();
      if (!qSnap.empty) {
        docSnap = qSnap.docs[0];
      }
    }

    if (!docSnap || !docSnap.exists) {
      return NextResponse.json(
        { success: false, error: 'Payment session not found' },
        { status: 404 }
      );
    }

    const data = docSnap.data() || {};
    let status = data.status || 'pending';

    // Auto-expire pending sessions older than expiration window
    if (status === 'pending' && data.expiresAt) {
      const expTime = new Date(data.expiresAt).getTime();
      if (!isNaN(expTime) && Date.now() > expTime) {
        status = 'expired';
        await docSnap.ref.update({
          status: 'expired',
          updatedAt: new Date().toISOString(),
        });
      }
    }

    return NextResponse.json({
      success: true,
      paymentId: docSnap.id,
      orderId: data.orderId,
      amount: data.amount,
      currency: data.currency || 'INR',
      status,
      isVerified: status === 'verified',
      utrNumber: data.utrNumber || '',
      receiptId: data.receiptId || '',
      receiptNo: data.receiptNo || '',
      verifiedAt: data.verifiedAt || null,
      studentName: data.studentName || '',
      admissionNo: data.admissionNo || '',
      payeeName: data.payeeName || '',
      vpa: data.vpa || '',
    });
  } catch (error: any) {
    console.error('[Dynamic UPI QR Status Query Error]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to query payment status' },
      { status: 500 }
    );
  }
}
