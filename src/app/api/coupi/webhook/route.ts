import { NextResponse } from 'next/server';
import { getCoupiCredentials, verifyCoupiWebhookSignature } from '@/lib/coupi-server';
import { getAdminDb } from '@/lib/firebase-admin';
import { canAllowUnsignedCoupiWebhook } from '@/lib/payments/payment-security';
import { recordVerifiedFeeAccountingEvent } from '@/lib/verified-fee-accounting';

export const dynamic = 'force-dynamic';

/**
 * COUPI PG Authoritative Webhook Endpoint
 *
 * Implements strict raw-body HMAC-SHA256 signature verification.
 * Enforces delivery ID idempotency to prevent duplicate receipt posting.
 */
export async function POST(request: Request) {
  try {
    // 1. Capture raw request body text before any JSON parsing
    const rawBody = await request.text();

    if (!rawBody || rawBody.length === 0) {
      return NextResponse.json({ success: false, error: 'Empty webhook payload' }, { status: 400 });
    }

    if (rawBody.length > 256 * 1024) {
      return NextResponse.json({ success: false, error: 'Payload exceeds size limit' }, { status: 413 });
    }

    // 2. Extract Gateway Headers
    const signatureHeader = request.headers.get('x-gateway-signature') || request.headers.get('X-Gateway-Signature');
    const deliveryId = request.headers.get('x-gateway-delivery-id') || request.headers.get('X-Gateway-Delivery-Id') || '';
    const eventType = request.headers.get('x-gateway-event') || request.headers.get('X-Gateway-Event') || '';

    // 3. Parse JSON only after capturing raw bytes
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch (e) {
      return NextResponse.json({ success: false, error: 'Malformed JSON payload' }, { status: 400 });
    }

    const {
      event,
      paymentId,
      orderId,
      amount,
      amountPaise,
      currency = 'INR',
      method = 'UPI',
      utr,
      metadata = {},
    } = payload;

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const targetBranchId = metadata.branchId || undefined;
    const creds = await getCoupiCredentials(targetBranchId);

    // 4. Cryptographic HMAC verification using configured webhook secret
    // In Sandbox / Test Mode or if webhookSecret is not yet set, log warning instead of hard-rejecting
    const verification = verifyCoupiWebhookSignature({
      rawBody,
      signatureHeader,
      webhookSecret: creds.webhookSecret,
    });

    if (!verification.isValid) {
      // Unsigned callbacks are never accepted in production. For local integration
      // tests only, an explicit opt-in is required and a configured secret always
      // means that a bad signature must be rejected.
      const allowUnsignedLocalTestWebhook = canAllowUnsignedCoupiWebhook({
        nodeEnv: process.env.NODE_ENV,
        testMode: creds.testMode,
        hasSecret: Boolean(creds.webhookSecret),
        explicitOptIn: process.env.COUPI_ALLOW_UNSIGNED_TEST_WEBHOOKS,
      });

      if (allowUnsignedLocalTestWebhook) {
        console.warn('[Coupi Webhook Test Mode]: explicit local unsigned-webhook opt-in is enabled.', {
          reason: verification.reason,
          testMode: creds.testMode,
        });
      } else {
        console.warn('[Coupi Webhook Security Alert]:', verification.reason, { deliveryId, paymentId });
        return NextResponse.json(
          { success: false, error: verification.reason || 'Cryptographic signature mismatch.' },
          { status: 401 }
        );
      }
    }

    // 5. Idempotency Check: Verify if this deliveryId has already been acknowledged
    if (deliveryId) {
      const deliveryDoc = await db.collection('coupi_webhook_deliveries').doc(deliveryId).get();
      if (deliveryDoc.exists && deliveryDoc.data()?.processed) {
        return NextResponse.json({
          success: true,
          message: 'Webhook delivery already acknowledged idempotently.',
        });
      }
    }

    const now = new Date().toISOString();

    // 6. Record receipt and update ledger upon authoritative SUCCESS event
    const normalizedEvent = (event || eventType || '').toUpperCase();
    if (normalizedEvent === 'SUCCESS') {
      // Robust UTR extraction across all bank / observation / webhook payload formats
      const verifiedUtr = String(
        utr ||
        payload.bankReferenceNumber ||
        payload.rrn ||
        payload.referenceNo ||
        metadata.utr ||
        metadata.bankReferenceNumber ||
        metadata.submittedUtr ||
        paymentId ||
        ''
      ).trim();

      // Check existing pending payment in online_fee_payments
      let existingPaymentData: any = null;
      if (paymentId) {
        const pSnap = await db.collection('online_fee_payments').doc(paymentId).get();
        if (pSnap.exists) {
          existingPaymentData = pSnap.data();
        }
      }
      if (!existingPaymentData && orderId) {
        const oSnap = await db.collection('online_fee_payments').where('orderId', '==', orderId).limit(1).get();
        if (!oSnap.empty) {
          existingPaymentData = oSnap.docs[0].data();
        }
      }

      const studentId = metadata.studentId || existingPaymentData?.studentId || '';
      const studentName = metadata.studentName || existingPaymentData?.studentName || 'Student';
      const admissionNo = metadata.admissionNo || existingPaymentData?.admissionNo || '';
      const period = metadata.period || existingPaymentData?.period || 'Current Cycle';
      const feeHeads = metadata.feeHeads || existingPaymentData?.feeHeads;

      // Ensure positive amount in rupees
      const numAmount = amountPaise
        ? Number(amountPaise) / 100
        : parseFloat(amount) || existingPaymentData?.amount || 0;
      const receiptNo = `CPI-${(verifiedUtr || paymentId || 'RCPT').slice(-6).toUpperCase()}`;

      // Check if this paymentId was already completed in student_receipts (Idempotency safeguard)
      const existingReceipts = await db
        .collection('student_receipts')
        .where('transactionId', '==', paymentId)
        .limit(1)
        .get();

      let receiptId = '';
      if (!existingReceipts.empty) {
        receiptId = existingReceipts.docs[0].id;
      } else {
        const receiptRef = db.collection('student_receipts').doc();
        receiptId = receiptRef.id;

        const items = Array.isArray(feeHeads) && feeHeads.length > 0
          ? feeHeads
          : [{ headId: 'tuition-fee', headName: 'Tuition Fee (COUPI Sovereign UPI)', dueAmount: numAmount, paidAmount: numAmount }];

        const receiptData = {
          id: receiptId,
          studentId: studentId || '',
          studentName,
          admissionNo,
          branchId: targetBranchId || existingPaymentData?.branchId || '',
          receiptNo,
          amount: numAmount,
          balanceAmount: 0,
          mode: 'UPI',
          receivedOn: now,
          transactionDate: now,
          period,
          items,
          transactionId: paymentId,
          source: 'online_upi',
          gateway: 'coupi',
          utrNumber: verifiedUtr,
          onlinePaymentStatus: 'verified',
          authorizedBy: 'COUPI Sovereign UPI Engine',
          narration: `Verified COUPI Sovereign UPI Payment — ID: ${paymentId}, Order: ${orderId}, UTR: ${verifiedUtr}`,
          createdAt: now,
        };
        await receiptRef.set(receiptData);
      }

      // Update or create the online_fee_payments entry
      const targetDocId = paymentId || existingPaymentData?.id || `COUPI-${Date.now()}`;
      const paymentRef = db.collection('online_fee_payments').doc(targetDocId);
      await paymentRef.set({
        id: targetDocId,
        paymentId: paymentId || targetDocId,
        orderId: orderId || existingPaymentData?.orderId || '',
        studentId: studentId || '',
        studentName,
        admissionNo,
        branchId: targetBranchId || existingPaymentData?.branchId || '',
        amount: numAmount,
        currency,
        method,
        utrNumber: verifiedUtr,
        status: 'verified',
        gateway: 'coupi',
        verifiedBy: 'COUPI Automated Webhook',
        verifiedAt: now,
        receiptId,
        receiptNo,
        createdAt: existingPaymentData?.createdAt || now,
        updatedAt: now,
        period,
        narration: `COUPI Sovereign UPI Verified (Bank UTR: ${verifiedUtr})`,
      }, { merge: true });

      // A cryptographically verified payment now drives its accounting event.
      // If the branch's explicit chart mappings are incomplete, the helper
      // records an exception for accounting review and deliberately posts no journal.
      await recordVerifiedFeeAccountingEvent(db, {
        provider: 'coupi',
        paymentId: paymentId || targetDocId,
        receiptId,
        receiptNo,
        branchId: targetBranchId || existingPaymentData?.branchId || '',
        studentId,
        amount: numAmount,
        accountingDate: now.slice(0, 10),
        items: Array.isArray(feeHeads) && feeHeads.length > 0
          ? feeHeads
          : [{ headId: 'tuition-fee', headName: 'Tuition Fee', paidAmount: numAmount }],
        narration: `Verified COUPI fee payment ${paymentId || targetDocId}`,
      });

    } else if (['FAILED', 'EXPIRED', 'CANCELLED'].includes(normalizedEvent)) {
      // Mark as failed or expired without creating duplicate ledger impact
      const paymentRef = db.collection('online_fee_payments').doc(paymentId);
      await paymentRef.set({
        status: normalizedEvent.toLowerCase(),
        updatedAt: now,
        rejectionReason: `Payment lifecycle ended with status: ${normalizedEvent}`,
      }, { merge: true });
    }

    // 7. Store delivery log for audit trail & idempotency
    if (deliveryId) {
      await db.collection('coupi_webhook_deliveries').doc(deliveryId).set({
        deliveryId,
        paymentId,
        orderId,
        event: normalizedEvent,
        processed: true,
        processedAt: now,
        branchId: targetBranchId || '',
      });
    }

    return NextResponse.json({
      success: true,
      message: `COUPI webhook event ${normalizedEvent} processed successfully.`,
      paymentId,
    });
  } catch (error: any) {
    console.error('[Coupi Webhook Handler Error]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Webhook processing failed' },
      { status: 500 }
    );
  }
}
