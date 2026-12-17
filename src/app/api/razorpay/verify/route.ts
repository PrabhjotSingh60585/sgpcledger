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
      period,
      payerName = '',
      payerPhone = '',
    } = body;

    if (!orderId || !paymentId || !studentId) {
      return NextResponse.json(
        { success: false, error: 'Incomplete payment verification payload.' },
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
    const receiptNo = `RZP-${paymentId.slice(-6).toUpperCase()}`;

    // Check for idempotency: if already processed, return existing receipt without duplicate ledger creation
    const existingPaymentSnap = await db.collection('online_fee_payments')
      .where('razorpayPaymentId', '==', paymentId)
      .limit(1)
      .get();

    if (!existingPaymentSnap.empty) {
      const existingDoc = existingPaymentSnap.docs[0].data();
      const duplicateVerification = await verifyRazorpaySignature({
        orderId,
        paymentId,
        signature: signature || '',
        branchId: String(existingDoc.branchId || ''),
      });
      if (!duplicateVerification.isValid ||
          (duplicateVerification.amountPaise !== undefined &&
            duplicateVerification.amountPaise !== Number(existingDoc.amountPaise ?? Math.round(Number(existingDoc.amount || 0) * 100))) ||
          (duplicateVerification.currency && duplicateVerification.currency !== 'INR') ||
          String(existingDoc.razorpayOrderId || '') !== String(orderId) ||
          String(existingDoc.studentId || '') !== String(studentId) ||
          String(existingDoc.branchId || '') !== String(branchId || '')) {
        return NextResponse.json(
          { success: false, error: duplicateVerification.reason || 'Payment does not match the existing verified record.' },
          { status: 409 }
        );
      }
      if (existingDoc.receiptId) {
        await recordVerifiedFeeAccountingEvent(db, {
          provider: 'razorpay',
          paymentId,
          receiptId: String(existingDoc.receiptId),
          receiptNo: `RZP-${paymentId.slice(-6).toUpperCase()}`,
          branchId: String(existingDoc.branchId || branchId || ''),
          studentId: String(existingDoc.studentId || studentId || ''),
          amount: Number(existingDoc.amount || 0),
          accountingDate: String(existingDoc.paymentDate || new Date().toISOString().slice(0, 10)),
          items: Array.isArray(existingDoc.feeHeads) && existingDoc.feeHeads.length > 0
            ? existingDoc.feeHeads
            : [{ headId: 'tuition-fee', headName: 'Tuition Fee', paidAmount: Number(existingDoc.amount || 0) }],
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

    // Resolve the order created by this server. Client-supplied student, branch,
    // amount, and fee-head values are not authoritative for receipt posting.
    const pendingRef = db.collection('online_fee_payments').doc(`rzp_${orderId}`);
    const pendingSnap = await pendingRef.get();
    if (!pendingSnap.exists) {
      return NextResponse.json(
        { success: false, error: 'No matching server-created payment order was found.' },
        { status: 409 }
      );
    }
    const pending = pendingSnap.data() || {};
    const pendingBranchIdForVerification = String(pending.branchId || '');
    if (!pendingBranchIdForVerification) {
      return NextResponse.json(
        { success: false, error: 'Payment order is missing its branch assignment.' },
        { status: 409 }
      );
    }

    // Resolve credentials using the branch recorded on the server-created order,
    // never a branch ID supplied by the browser.
    const verification = await verifyRazorpaySignature({
      orderId,
      paymentId,
      signature: signature || '',
      branchId: pendingBranchIdForVerification,
    });
    if (!verification.isValid) {
      return NextResponse.json(
        { success: false, error: verification.reason || 'Invalid payment signature.' },
        { status: 400 }
      );
    }

    const pendingStudentId = String(pending.studentId || '');
    const pendingBranchId = String(pending.branchId || '');
    const expectedAmountPaise = Number(
      pending.amountPaise ?? Math.round(Number(pending.amount || 0) * 100)
    );
    if (
      !pendingStudentId ||
      pendingStudentId !== String(studentId) ||
      pendingBranchId !== String(branchId || '') ||
      (verification.providerOrderId && verification.providerOrderId !== String(orderId)) ||
      (verification.amountPaise !== undefined && verification.amountPaise !== expectedAmountPaise) ||
      (verification.currency && verification.currency !== 'INR') ||
      !Number.isSafeInteger(expectedAmountPaise) ||
      expectedAmountPaise <= 0
    ) {
      return NextResponse.json(
        { success: false, error: 'Payment does not match the recorded student, branch, order amount, or currency.' },
        { status: 409 }
      );
    }

    const verifiedAmount = expectedAmountPaise / 100;
    const numAmount = verification.amountPaise !== undefined ? verification.amountPaise / 100 : verifiedAmount;
    const verifiedFeeHeads = Array.isArray(pending.feeHeads) ? pending.feeHeads : [];
    const verifiedStudentName = String(pending.studentName || studentName || 'Student');
    const verifiedAdmissionNo = String(pending.admissionNo || admissionNo || '');
    const verifiedPeriod = String(pending.period || period || 'Current Cycle');

    // Fee-head details must come from the persisted attempt, never from the browser.
    const items = verifiedFeeHeads.length > 0
      ? verifiedFeeHeads
      : [{ headId: 'tuition-fee', headName: 'Tuition Fee (Online)', dueAmount: verifiedAmount, paidAmount: verifiedAmount }];

    // 2. Post directly into student_receipts as verified
    // Stable receipt ID makes concurrent/retried verification idempotent at the document level.
    const receiptRef = db.collection('student_receipts').doc(`online_rzp_${String(paymentId).replace(/[^a-zA-Z0-9_-]/g, '_')}`);
    const receiptData = {
      id: receiptRef.id,
      studentId: pendingStudentId,
      studentName: verifiedStudentName,
      admissionNo: verifiedAdmissionNo,
      branchId: pendingBranchId,
      receiptNo,
      amount: numAmount,
      balanceAmount: 0,
      mode: 'UPI', // Keep standard mode for financial reports compatibility
      receivedOn: now,
      transactionDate: now,
      period: verifiedPeriod,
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
    // 3. Finalize the payment and receipt atomically. Concurrent callbacks re-read
    // the payment state inside the transaction and cannot create a second receipt.
    const paymentRef = pendingRef;

    const paymentData = {
      id: paymentRef.id,
      studentId: pendingStudentId,
      studentName: verifiedStudentName,
      admissionNo: verifiedAdmissionNo,
      branchId: pendingBranchId,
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
      period: verifiedPeriod,
      narration: `Razorpay Online Instant Collection (ID: ${paymentId})`,
      updatedAt: now,
    };
    const finalizedReceiptId = await db.runTransaction(async (tx) => {
      const [currentPaymentSnap, currentReceiptSnap] = await Promise.all([
        tx.get(paymentRef),
        tx.get(receiptRef),
      ]);
      if (!currentPaymentSnap.exists) {
        throw new Error('Payment attempt disappeared during finalization.');
      }
      const currentPayment = currentPaymentSnap.data() || {};
      if (
        String(currentPayment.studentId || '') !== pendingStudentId ||
        String(currentPayment.branchId || '') !== pendingBranchId ||
        ['failed', 'expired', 'cancelled', 'refunded'].includes(String(currentPayment.status || '').toLowerCase()) ||
        Number(currentPayment.amountPaise ?? Math.round(Number(currentPayment.amount || 0) * 100)) !== expectedAmountPaise
      ) {
        throw new Error('Payment attempt changed during finalization; no receipt was posted.');
      }
      if (currentPayment.razorpayPaymentId && String(currentPayment.razorpayPaymentId) !== String(paymentId)) {
        throw new Error('This order is already linked to a different Razorpay payment.');
      }
      if (currentReceiptSnap.exists) {
        const currentReceipt = currentReceiptSnap.data() || {};
        if (
          String(currentReceipt.transactionId || '') !== String(paymentId) ||
          String(currentReceipt.studentId || '') !== pendingStudentId ||
          String(currentReceipt.branchId || '') !== pendingBranchId
        ) {
          throw new Error('Receipt ID collision detected; no payment record was changed.');
        }
      } else {
        tx.create(receiptRef, receiptData);
      }
      tx.set(paymentRef, { ...paymentData, receiptId: receiptRef.id }, { merge: true });
      return receiptRef.id;
    });

    await recordVerifiedFeeAccountingEvent(db, {
      provider: 'razorpay',
      paymentId,
      receiptId: finalizedReceiptId,
      receiptNo,
      branchId: pendingBranchId,
      studentId: pendingStudentId,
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
  } catch (error: unknown) {
    console.error('Verify Razorpay payment error:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Payment verification failed.' },
      { status: 500 }
    );
  }
}
