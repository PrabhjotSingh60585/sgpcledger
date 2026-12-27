import { NextResponse } from 'next/server';
import { getCoupiCredentials, verifyCoupiWebhookSignature } from '@/lib/coupi-server';
import { getAdminDb } from '@/lib/firebase-admin';
import { canAllowUnsignedCoupiWebhook } from '@/lib/payments/payment-security';
import { recordVerifiedFeeAccountingEvent } from '@/lib/verified-fee-accounting';
import { BASKPS_PRIMARY_BRANCH_ID } from '@/lib/public-school-api';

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
    if (normalizedEvent === 'SUCCESS' && metadata?.purpose === 'baskps_admission_registration') {
      const inquiryId = String(metadata.inquiryId || '').trim();
      const registrationSnap = await db.collection('admission_registration_payments')
        .where('providerPaymentId', '==', String(paymentId || '')).limit(1).get();
      const registrationDoc = !registrationSnap.empty ? registrationSnap.docs[0] : null;
      if (!registrationDoc) {
        return NextResponse.json({ success: false, error: 'No matching BASKPS registration payment attempt was found.' }, { status: 409 });
      }
      const registration = registrationDoc.data() || {};
      const expectedAmountPaise = Number(registration.amountPaise);
      const receivedAmountPaise = amountPaise !== undefined && amountPaise !== null
        ? Number(amountPaise)
        : Number.isFinite(Number(amount)) ? Math.round(Number(amount) * 100) : NaN;
      if (
        registration.purpose !== 'baskps_admission_registration' ||
        String(registration.inquiryId || '') !== inquiryId ||
        String(registration.orderId || '') !== String(orderId || '') ||
        String(registration.branchId || '') !== String(metadata.branchId || '') ||
        String(registration.branchId || '') !== BASKPS_PRIMARY_BRANCH_ID ||
        String(currency || 'INR').toUpperCase() !== 'INR' ||
        !Number.isSafeInteger(expectedAmountPaise) ||
        expectedAmountPaise <= 0 ||
        receivedAmountPaise !== expectedAmountPaise
      ) {
        return NextResponse.json({ success: false, error: 'BASKPS registration payment details do not match the recorded order.' }, { status: 409 });
      }
      const now = new Date().toISOString();
      const receiptNo = `BASKPS-REG-${String(utr || paymentId || '').slice(-8).toUpperCase()}`;
      await db.runTransaction(async (tx) => {
        const current = await tx.get(registrationDoc.ref);
        const currentData = current.data() || {};
        if (!current.exists || Number(currentData.amountPaise) !== expectedAmountPaise ||
            String(currentData.orderId || '') !== String(orderId || '') ||
            ['failed', 'expired', 'cancelled', 'refunded'].includes(String(currentData.status || '').toLowerCase())) {
          throw new Error('BASKPS registration payment changed during webhook verification.');
        }
        if (currentData.status !== 'verified') {
          tx.set(registrationDoc.ref, {
            status: 'verified',
            providerPaymentId: String(paymentId),
            utrNumber: String(utr || paymentId || ''),
            receiptNo,
            verifiedAt: now,
            updatedAt: now,
          }, { merge: true });
        }
        if (deliveryId) {
          tx.set(db.collection('coupi_webhook_deliveries').doc(deliveryId), {
            deliveryId, processed: true, paymentId, orderId,
            purpose: 'baskps_admission_registration', processedAt: now,
          }, { merge: true });
        }
      });
      return NextResponse.json({ success: true, message: 'BASKPS admission registration payment verified.', receiptNo });
    }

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

      // A successful provider callback must correlate to a payment attempt created by
      // this application. Never mint a receipt from an unknown order or client metadata.
      if (!existingPaymentData) {
        console.warn('[Coupi Webhook] Success event has no matching pending payment.', { deliveryId, paymentId, orderId });
        return NextResponse.json(
          { success: false, error: 'No matching payment attempt was found.' },
          { status: 409 }
        );
      }

      const expectedPaymentId = String(existingPaymentData.paymentId || existingPaymentData.id || '');
      const expectedOrderId = String(existingPaymentData.orderId || '');
      const expectedBranchId = String(existingPaymentData.branchId || '');
      const receivedBranchId = String(metadata.branchId || expectedBranchId);
      const expectedAmountPaise = Number(
        existingPaymentData.amountPaise ?? Math.round(Number(existingPaymentData.amount || 0) * 100)
      );
      const receivedAmountPaise = amountPaise !== undefined && amountPaise !== null
        ? Number(amountPaise)
        : Number.isFinite(Number(amount)) ? Math.round(Number(amount) * 100) : NaN;

      if (
        !paymentId ||
        (expectedPaymentId && expectedPaymentId !== String(paymentId)) ||
        !orderId ||
        expectedOrderId !== String(orderId) ||
        !expectedBranchId ||
        receivedBranchId !== expectedBranchId ||
        String(currency || 'INR').toUpperCase() !== 'INR' ||
        !Number.isSafeInteger(expectedAmountPaise) ||
        expectedAmountPaise <= 0 ||
        !Number.isSafeInteger(receivedAmountPaise) ||
        receivedAmountPaise !== expectedAmountPaise
      ) {
        console.warn('[Coupi Webhook] Success event failed payment/order/branch/amount correlation.', {
          deliveryId, paymentId, orderId, expectedBranchId, receivedBranchId,
          expectedAmountPaise, receivedAmountPaise, currency,
        });
        return NextResponse.json(
          { success: false, error: 'Payment details do not match the recorded order.' },
          { status: 409 }
        );
      }

      // Do not silently re-finalize a failed or expired attempt as successful.
      const priorStatus = String(existingPaymentData.status || '').toLowerCase();
      if (['failed', 'expired', 'cancelled', 'refunded'].includes(priorStatus)) {
        return NextResponse.json(
          { success: false, error: 'This payment attempt is no longer eligible for success finalization.' },
          { status: 409 }
        );
      }

      const studentId = String(existingPaymentData.studentId || '');
      const studentName = String(existingPaymentData.studentName || 'Student');
      const admissionNo = String(existingPaymentData.admissionNo || '');
      const period = String(existingPaymentData.period || 'Current Cycle');
      // Fee-head amounts originate from the server-persisted attempt, not webhook metadata.
      const feeHeads = existingPaymentData.feeHeads;

      // Ensure positive amount in rupees
      const numAmount = expectedAmountPaise / 100;
      const receiptNo = `CPI-${(verifiedUtr || paymentId || 'RCPT').slice(-6).toUpperCase()}`;

      // Stable receipt IDs and a Firestore transaction make concurrent retries safe.
      const existingReceipts = await db
        .collection('student_receipts')
        .where('transactionId', '==', paymentId)
        .limit(1)
        .get();
      const targetDocId = String(paymentId || existingPaymentData.id || `COUPI-${Date.now()}`);
      const paymentRef = db.collection('online_fee_payments').doc(targetDocId);
      const receiptRef = !existingReceipts.empty
        ? db.collection('student_receipts').doc(existingReceipts.docs[0].id)
        : db.collection('student_receipts').doc(`online_coupi_${String(paymentId || orderId).replace(/[^a-zA-Z0-9_-]/g, '_')}`);
      const receiptId = receiptRef.id;

      const items = Array.isArray(feeHeads) && feeHeads.length > 0
        ? feeHeads
        : [{ headId: 'tuition-fee', headName: 'Tuition Fee (COUPI Sovereign UPI)', dueAmount: numAmount, paidAmount: numAmount }];

      const receiptData = {
        id: receiptId,
        studentId,
        studentName,
        admissionNo,
        branchId: expectedBranchId,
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

      const paymentData = {
        id: targetDocId,
        paymentId: String(paymentId || targetDocId),
        orderId,
        studentId,
        studentName,
        admissionNo,
        branchId: expectedBranchId,
        amount: numAmount,
        amountPaise: expectedAmountPaise,
        currency: 'INR',
        method,
        utrNumber: verifiedUtr,
        status: 'verified',
        gateway: 'coupi',
        verifiedBy: 'COUPI Automated Webhook',
        verifiedAt: now,
        receiptId,
        receiptNo,
        createdAt: existingPaymentData.createdAt || now,
        updatedAt: now,
        period,
        narration: `COUPI Sovereign UPI Verified (Bank UTR: ${verifiedUtr})`,
      };

      await db.runTransaction(async (tx) => {
        const [currentPaymentSnap, currentReceiptSnap] = await Promise.all([
          tx.get(paymentRef),
          tx.get(receiptRef),
        ]);
        if (!currentPaymentSnap.exists) {
          throw new Error('COUPI payment attempt disappeared during finalization.');
        }
        const currentPayment = currentPaymentSnap.data() || {};
        const currentAmountPaise = Number(
          currentPayment.amountPaise ?? Math.round(Number(currentPayment.amount || 0) * 100)
        );
        if (
          String(currentPayment.studentId || '') !== studentId ||
          String(currentPayment.branchId || '') !== expectedBranchId ||
          currentAmountPaise !== expectedAmountPaise ||
          String(currentPayment.orderId || '') !== String(orderId)
        ) {
          throw new Error('COUPI payment attempt changed during finalization; no receipt was posted.');
        }
        if (['failed', 'expired', 'cancelled', 'refunded'].includes(String(currentPayment.status || '').toLowerCase())) {
          throw new Error('COUPI payment attempt is no longer eligible for success finalization.');
        }
        if (currentPayment.paymentId && String(currentPayment.paymentId) !== String(paymentId)) {
          throw new Error('COUPI order is already linked to a different payment ID.');
        }
        if (currentReceiptSnap.exists) {
          const currentReceipt = currentReceiptSnap.data() || {};
          if (
            String(currentReceipt.transactionId || '') !== String(paymentId) ||
            String(currentReceipt.studentId || '') !== studentId ||
            String(currentReceipt.branchId || '') !== expectedBranchId
          ) {
            throw new Error('COUPI receipt ID collision detected.');
          }
        } else {
          tx.create(receiptRef, receiptData);
        }
        tx.set(paymentRef, paymentData, { merge: true });
      });

      // Accounting events use server-persisted fee-head allocation and are safe to retry.
      await recordVerifiedFeeAccountingEvent(db, {
        provider: 'coupi',
        paymentId: String(paymentId || targetDocId),
        receiptId,
        receiptNo,
        branchId: expectedBranchId,
        studentId,
        amount: numAmount,
        accountingDate: now.slice(0, 10),
        items,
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
  } catch (error: unknown) {
    console.error('[Coupi Webhook Handler Error]:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Webhook processing failed' },
      { status: 500 }
    );
  }
}
