import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import { recordVerifiedFeeAccountingEvent } from '@/lib/verified-fee-accounting';

export const dynamic = 'force-dynamic';

/**
 * Intelligent Multi-Pattern Amount Extractor for Indian Banking Emails & SMS.
 * Accurately extracts monetary value in rupees and integer paise.
 */
function extractBankAmount(text: string): { amountStr: string; amountNum: number; amountPaise: number } | null {
  if (!text) return null;

  // Patterns for Indian Banking SMS & Emails:
  // e.g. "Rs. 4,500.00 credited", "INR 1250.00 received", "credited by Rs 500/-", "₹ 2,000 received"
  const patterns = [
    /(?:rs\.?|inr|₹)\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)/i,
    /credited\s+(?:by|with)?\s*(?:rs\.?|inr|₹)?\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)/i,
    /received\s+(?:rs\.?|inr|₹)?\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)/i,
    /([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)\s*(?:rs|inr|₹)/i,
    /amount(?:\s+of)?\s*(?:rs\.?|inr|₹)?\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?)/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const cleanStr = match[1].replace(/,/g, '');
      const parsed = parseFloat(cleanStr);
      if (!isNaN(parsed) && parsed > 0) {
        return {
          amountStr: parsed.toFixed(2),
          amountNum: parsed,
          amountPaise: Math.round(parsed * 100),
        };
      }
    }
  }

  return null;
}

/**
 * Extracts 12-digit Bank UTR / RRN Reference Number from Indian Bank Emails & SMS.
 */
function extractBankUtr(text: string): string | null {
  if (!text) return null;

  // 1. Tagged reference: "UTR: 429182749102", "Ref No: 429182749102", "RRN: 429182749102"
  const refMatch = text.match(/(?:utr|ref(?:\s*no)?|rrn|txn(?:\s*id)?|reference(?:\s*no)?)[:\s#]+([a-zA-Z0-9\-_]{6,35})/i);
  if (refMatch && refMatch[1]) {
    return refMatch[1].trim();
  }

  // 2. UPI credit marker: "UPI/CR/429182749102/..."
  const upiCrMatch = text.match(/UPI\/CR\/([a-zA-Z0-9\-_]{6,35})/i);
  if (upiCrMatch && upiCrMatch[1]) {
    return upiCrMatch[1].trim();
  }

  // 3. Standalone 12-digit standard NPCI UPI UTR
  const d12Match = text.match(/\b([0-9]{12})\b/);
  if (d12Match && d12Match[1]) {
    return d12Match[1].trim();
  }

  return null;
}

/**
 * Extracts Sender UPI VPA if available in the email body.
 */
function extractSenderVpa(text: string): string | null {
  if (!text) return null;
  const match = text.match(/(?:from|by|vpa|payer)\s+([a-zA-Z0-9.\-_]{2,100}@[a-zA-Z0-9.\-_]{2,64})/i);
  if (match && match[1]) {
    return match[1].trim().replace(/[.,;]+$/, '');
  }
  return null;
}

/**
 * SGPC Ledger Bank & UPI Reconciliation Webhook
 *
 * Handles two modes:
 * 1. Direct UTR Matching & Instant Verification (`action === 'match_utr'`)
 *    - Validates UTR and fee amount against active payment sessions
 *    - Reconciles payment atomically and issues exactly one official receipt in student_receipts
 * 2. Automated Bank Notification Parsing (HDFC, ICICI, SBI, Axis, PNB, etc.)
 *    - Parses credit notifications and extracts amount, UTR, and sender details
 *    - Matches pending sessions and issues receipts idempotently
 */
export async function POST(request: Request) {
  try {
    let payload: any = {};
    const contentType = request.headers.get('content-type') || '';

    if (contentType.includes('application/json')) {
      try {
        payload = await request.json();
      } catch {
        payload = {};
      }
    } else if (contentType.includes('application/x-www-form-urlencoded') || contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const obj: Record<string, unknown> = {};
      formData.forEach((val, key) => {
        obj[key] = typeof val === 'string' ? val : val.name;
      });
      payload = obj;
    } else {
      const rawText = await request.text();
      payload = { body: rawText, text: rawText };
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ success: false, error: 'Database service unavailable' }, { status: 503 });
    }

    const nowIso = new Date().toISOString();

    // =========================================================================
    // MODE 1: Manual UTR claims are NOT proof of payment.
    // A caller can type any number, so never issue a receipt or mark a session
    // verified from a client-submitted UTR/amount alone. Verification must come
    // from authenticated bank API/webhook data or a matched imported bank credit.
    // =========================================================================
    if (payload.action === 'match_utr' || payload.action === 'verify_payment') {
      const cleanUtr = String(payload.utrNumber || payload.utr || payload.transactionId || '').trim().toUpperCase();
      const paymentId = String(payload.paymentId || '').trim();
      if (!cleanUtr || cleanUtr.length < 6 || !paymentId) {
        return NextResponse.json(
          { success: false, verified: false, error: 'A payment session and valid bank reference are required.' },
          { status: 400 }
        );
      }

      const sessionRef = db.collection('online_fee_payments').doc(paymentId);
      const sessionSnap = await sessionRef.get();
      if (!sessionSnap.exists) {
        return NextResponse.json(
          { success: false, verified: false, error: 'Payment session not found. No receipt was issued.' },
          { status: 404 }
        );
      }

      const session = sessionSnap.data() || {};
      if (session.status === 'verified' && session.utrNumber === cleanUtr && session.receiptId) {
        return NextResponse.json({
          success: true,
          verified: true,
          matched: true,
          paymentId,
          receiptId: session.receiptId,
          receiptNo: session.receiptNo || '',
          amount: session.amount,
          utr: cleanUtr,
          message: 'This UTR is already linked to a previously verified payment.',
        });
      }

      // Only a bank-originated observation may authorize verification.
      const observations = await db.collection('bank_credit_observations')
        .where('utrNumber', '==', cleanUtr)
        .limit(5)
        .get();
      const matchingCredit = observations.docs.find((item: any) => {
        const credit = item.data() || {};
        const creditAmount = Number(credit.amount ?? credit.amountReceived ?? credit.creditAmount);
        const sessionAmount = Number(session.amount);
        const branchMatches = !credit.branchId || credit.branchId === session.branchId;
        const amountMatches = Number.isFinite(creditAmount) && Math.round(creditAmount * 100) === Math.round(sessionAmount * 100);
        const creditIsIncoming = !credit.direction || /credit|inward|received/i.test(String(credit.direction));
        const sourceIsTrusted = ['BANK_API_DIRECT', 'BANK_WEBHOOK_AUTHENTICATED', 'BANK_STATEMENT_IMPORT'].includes(String(credit.verificationSource || credit.source || ''));
        return branchMatches && amountMatches && creditIsIncoming && sourceIsTrusted &&
          (!credit.matchedPaymentId || credit.matchedPaymentId === paymentId);
      });

      if (!matchingCredit) {
        return NextResponse.json(
          {
            success: false,
            verified: false,
            matched: false,
            error: 'Payment is not verified. A typed UTR/reference number is not proof of credit. Match the actual incoming credit from the bank API or imported bank statement before issuing a receipt.',
          },
          { status: 409 }
        );
      }

      const existingReceiptQuery = await db.collection('student_receipts')
        .where('transactionId', '==', paymentId)
        .limit(1)
        .get();
      let receiptId = '';
      let receiptNo = String(session.receiptNo || `SGPC-${cleanUtr.slice(-6)}`).toUpperCase();
      const items = Array.isArray(session.feeHeads) && session.feeHeads.length
        ? session.feeHeads
        : [{ headId: 'tuition-fee', headName: 'Tuition Fee (Bank Verified)', dueAmount: Number(session.amount), paidAmount: Number(session.amount) }];

      if (!existingReceiptQuery.empty) {
        const existingReceipt = existingReceiptQuery.docs[0];
        receiptId = existingReceipt.id;
        receiptNo = String(existingReceipt.data().receiptNo || receiptNo);
      } else {
        const receiptRef = db.collection('student_receipts').doc();
        receiptId = receiptRef.id;
        await receiptRef.set({
          id: receiptId,
          studentId: session.studentId || '',
          studentName: session.studentName || 'Student',
          admissionNo: session.admissionNo || '',
          branchId: session.branchId || '',
          receiptNo,
          amount: Number(session.amount),
          balanceAmount: 0,
          mode: 'UPI',
          receivedOn: nowIso,
          transactionDate: nowIso,
          period: session.period || 'Current Cycle',
          items,
          transactionId: paymentId,
          source: 'online_upi',
          gateway: session.gateway || 'sgpc',
          utrNumber: cleanUtr,
          onlinePaymentStatus: 'verified',
          authorizedBy: 'Trusted Bank Credit Reconciliation',
          narration: `Bank credit matched to payment session (UTR: ${cleanUtr}, Amount: ₹${Number(session.amount).toFixed(2)})`,
          createdAt: nowIso,
        });
      }

      await sessionRef.set({
        status: 'verified',
        utrNumber: cleanUtr,
        verifiedBy: 'Trusted Bank Credit Reconciliation',
        verifiedAt: nowIso,
        receiptId,
        receiptNo,
        updatedAt: nowIso,
      }, { merge: true });
      await matchingCredit.ref.set({ matchedPaymentId: paymentId, status: 'matched', matchedAt: nowIso }, { merge: true });
      await recordVerifiedFeeAccountingEvent(db, {
        provider: 'sgpc_bank',
        paymentId,
        receiptId,
        receiptNo,
        branchId: String(session.branchId || ''),
        studentId: String(session.studentId || ''),
        amount: Number(session.amount),
        accountingDate: nowIso.slice(0, 10),
        items,
        narration: `Verified SGPC bank payment ${cleanUtr}`,
      });
      return NextResponse.json({ success: true, verified: true, matched: true, paymentId, receiptId, receiptNo, amount: Number(session.amount), utr: cleanUtr, message: 'Trusted bank credit matched; official receipt issued.' });
    }

    // =========================================================================
    // MODE 2: Automated Bank Notification / Email Parsing
    // =========================================================================
    // Only authenticated bank-notification integrations may trigger automatic settlement.
    // Configure BANK_WEBHOOK_SECRET in the server environment and send it in
    // the x-bank-webhook-secret header (or Authorization: Bearer <secret>).
    const expectedWebhookSecret = process.env.BANK_WEBHOOK_SECRET;
    const suppliedWebhookSecret = request.headers.get('x-bank-webhook-secret') ||
      (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (!expectedWebhookSecret) {
      return NextResponse.json({ success: false, error: 'Bank webhook is not configured. Set BANK_WEBHOOK_SECRET before enabling automatic bank confirmation.' }, { status: 503 });
    }
    const secretsEqual = (a: string, b: string) => {
      const bufA = Buffer.from(a, 'utf8');
      const bufB = Buffer.from(b, 'utf8');
      return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
    };
    if (!suppliedWebhookSecret || !secretsEqual(suppliedWebhookSecret, expectedWebhookSecret)) {
      return NextResponse.json({ success: false, error: 'Unauthenticated bank notification. No payment was verified.' }, { status: 401 });
    }

    const combinedText = `
      ${payload.subject || ''} 
      ${payload.body || payload.text || payload.content || payload.message || payload['body-plain'] || payload.stripped_text || ''}
      ${payload.rawSnippet || ''}
    `.trim();

    if (!combinedText) {
      return NextResponse.json({ success: false, error: 'Empty bank email or notification text provided.' }, { status: 400 });
    }

    // Check if the notification represents an incoming credit
    const creditKeywords = /(credited|credit|received|deposit|payment received|upi\/cr|transferred|imps-cr|neft-cr)/i;
    if (!creditKeywords.test(combinedText)) {
      return NextResponse.json({
        success: false,
        ignored: true,
        message: 'Notification is not an incoming credit alert. Ignored safely.',
      });
    }

    // Ignore pure debit notifications
    if (/(debited|withdrawn|sent rs|paid rs|purchase of)/i.test(combinedText) && !/(credited|credit|received|deposit|upi\/cr)/i.test(combinedText)) {
      return NextResponse.json({
        success: false,
        ignored: true,
        message: 'Debit notification detected. Ignored safely.',
      });
    }

    // 1. Extract Amount
    const extractedAmount = payload.amount
      ? {
          amountStr: parseFloat(payload.amount).toFixed(2),
          amountNum: parseFloat(payload.amount),
          amountPaise: Math.round(parseFloat(payload.amount) * 100),
        }
      : extractBankAmount(combinedText);

    if (!extractedAmount || extractedAmount.amountNum <= 0) {
      return NextResponse.json({
        success: false,
        error: 'Could not extract valid monetary credit amount from bank text.',
      }, { status: 422 });
    }

    // 2. Extract UTR / Bank Reference Number
    const extractedUtr = String(payload.utr || payload.bankReferenceNumber || extractBankUtr(combinedText) || '').trim();
    const senderVpa = payload.senderVpa || extractSenderVpa(combinedText) || '';

    // 3. Search for matching pending online payments in online_fee_payments
    let matchedPaymentDoc: any = null;
    let exactUtrCandidateFound = false;

    if (extractedUtr) {
      const utrQuery = await db
        .collection('online_fee_payments')
        .where('utrNumber', '==', extractedUtr)
        .limit(1)
        .get();

      if (!utrQuery.empty) {
        const candidate = utrQuery.docs[0];
        const candidateData = candidate.data() || {};
        exactUtrCandidateFound = true;
        const amountMatches = Math.round(Number(candidateData.amount || 0) * 100) === extractedAmount.amountPaise;
        const branchMatches = !payload.branchId || !candidateData.branchId || String(payload.branchId) === String(candidateData.branchId);
        if (!amountMatches || !branchMatches) {
          return NextResponse.json({
            success: false,
            verified: false,
            matched: false,
            error: 'UTR found but the credited amount or branch does not match this payment session. No receipt was issued.',
          }, { status: 409 });
        }
        matchedPaymentDoc = candidate;
      }
    }

    // Strategy B: Match by exact amount only when the candidate is unique,
    // or when the bank notification itself identifies the student. Never choose
    // an arbitrary first session when multiple students paid the same amount.
    if (!matchedPaymentDoc && !exactUtrCandidateFound) {
      const pendingByAmount = await db
        .collection('online_fee_payments')
        .where('status', '==', 'pending')
        .where('amount', '==', extractedAmount.amountNum)
        .get();

      if (!pendingByAmount.empty) {
        const candidates = pendingByAmount.docs.filter((candidate: any) => {
          const data = candidate.data() || {};
          return !payload.branchId || !data.branchId || String(payload.branchId) === String(data.branchId);
        });
        const identified = candidates.filter((candidate: any) => {
          const data = candidate.data() || {};
          const text = combinedText.toLowerCase();
          const admissionMatches = data.admissionNo && text.includes(String(data.admissionNo).toLowerCase());
          const nameMatches = data.studentName && text.includes(String(data.studentName).toLowerCase());
          return Boolean(admissionMatches || nameMatches);
        });
        if (identified.length === 1) {
          matchedPaymentDoc = identified[0];
        } else if (identified.length === 0 && candidates.length === 1) {
          matchedPaymentDoc = candidates[0];
        }
        // Ambiguous same-amount payments stay unmatched for safe reconciliation.
      }
    }

    // 4. If matching payment is found: Confirm payment and auto-generate receipt (Idempotent)
    if (matchedPaymentDoc) {
      const paymentData = matchedPaymentDoc.data();
      const paymentId = matchedPaymentDoc.id;
      const verifiedUtr = extractedUtr || paymentData.utrNumber || paymentId;
      const receiptNo = `${String(paymentData.gateway || 'sgpc').toLowerCase() === 'sgpc' ? 'SGPC' : 'UPI'}-${verifiedUtr.slice(-6).toUpperCase()}`;

      // Check if receipt already exists to prevent duplicate receipts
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

        const receiptData = {
          id: receiptId,
          studentId: paymentData.studentId || '',
          studentName: paymentData.studentName || 'Student',
          admissionNo: paymentData.admissionNo || '',
          branchId: paymentData.branchId || '',
          receiptNo,
          amount: extractedAmount.amountNum,
          balanceAmount: 0,
          mode: 'UPI',
          receivedOn: nowIso,
          transactionDate: nowIso,
          period: paymentData.period || 'Current Cycle',
          items: paymentData.feeHeads || [
            {
              headId: 'tuition-fee',
              headName: 'Tuition Fee (COUPI Sovereign UPI - Bank Verified)',
              dueAmount: extractedAmount.amountNum,
              paidAmount: extractedAmount.amountNum,
            },
          ],
          transactionId: paymentId,
          source: 'online_upi',
          gateway: 'coupi',
          utrNumber: verifiedUtr,
          onlinePaymentStatus: 'verified',
          authorizedBy: 'Trusted Bank Credit Reconciliation',
          narration: `Automated Bank Credit Verification (UTR: ${verifiedUtr}, Amount: ₹${extractedAmount.amountStr})`,
          createdAt: nowIso,
        };

        await receiptRef.set(receiptData);
      }

      // Mark payment as verified
      await matchedPaymentDoc.ref.set(
        {
          status: 'verified',
          utrNumber: verifiedUtr,
          senderVpa: senderVpa || paymentData.senderVpa || '',
          verifiedBy: 'Bank Email & UTR Matcher',
          verifiedAt: nowIso,
          receiptId,
          receiptNo,
          updatedAt: nowIso,
          bankNotificationSnippet: combinedText.substring(0, 300),
        },
        { merge: true }
      );

      await recordVerifiedFeeAccountingEvent(db, {
        provider: String(paymentData.gateway || 'sgpc'),
        paymentId,
        receiptId,
        receiptNo,
        branchId: String(paymentData.branchId || ''),
        studentId: String(paymentData.studentId || ''),
        amount: extractedAmount.amountNum,
        accountingDate: nowIso.slice(0, 10),
        items: Array.isArray(paymentData.feeHeads) && paymentData.feeHeads.length ? paymentData.feeHeads : [{ headId: 'tuition-fee', headName: 'Tuition Fee', paidAmount: extractedAmount.amountNum }],
        narration: `Verified bank credit ${verifiedUtr}`,
      });

      return NextResponse.json({
        success: true,
        matched: true,
        paymentId,
        receiptId,
        receiptNo,
        amount: extractedAmount.amountNum,
        utr: verifiedUtr,
        studentName: paymentData.studentName,
        admissionNo: paymentData.admissionNo,
        message: `Payment of ₹${extractedAmount.amountStr} verified against Student: ${paymentData.studentName} (Receipt: ${receiptNo}, UTR: ${verifiedUtr})`,
      });
    }

    // 5. If no pending payment directly matched, store in bank_credit_observations
    const obsRef = db.collection('bank_credit_observations').doc();
    const obsData = {
      id: obsRef.id,
      amount: extractedAmount.amountNum,
      amountStr: extractedAmount.amountStr,
      utrNumber: extractedUtr || '',
      senderVpa,
      rawSnippet: combinedText.substring(0, 500),
      status: 'unmatched',
      receivedAt: nowIso,
      createdAt: nowIso,
      source: 'BANK_WEBHOOK_AUTHENTICATED',
      verificationSource: 'BANK_WEBHOOK_AUTHENTICATED',
      direction: 'credit',
      branchId: String(payload.branchId || ''),
    };
    await obsRef.set(obsData);

    return NextResponse.json({
      success: true,
      matched: false,
      observationId: obsRef.id,
      amount: extractedAmount.amountNum,
      utr: extractedUtr,
      message: `Bank credit of ₹${extractedAmount.amountStr} logged. No active pending student payment matched this exact amount/UTR.`,
    });
  } catch (error: unknown) {
    console.error('[COUPI Bank Webhook Error]:', error);
    return NextResponse.json(
      { success: false, error: (error instanceof Error ? error.message : String(error)) || 'Bank email parsing failed.' },
      { status: 500 }
    );
  }
}
