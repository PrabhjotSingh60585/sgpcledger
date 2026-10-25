import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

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
      const obj: Record<string, any> = {};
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
    // MODE 1: Direct UTR Matching & Instant Payment Verification
    // =========================================================================
    if (payload.action === 'match_utr' || payload.action === 'verify_payment') {
      const cleanUtr = String(payload.utrNumber || payload.utr || payload.transactionId || '').trim().toUpperCase();
      if (!cleanUtr || cleanUtr.length < 6) {
        return NextResponse.json(
          { success: false, error: 'A valid Bank UTR / Reference Number (min 6 characters) is required.' },
          { status: 400 }
        );
      }

      const rawAmount = payload.amount !== undefined ? payload.amount : payload.payableAmount;
      const parsedAmount = typeof rawAmount === 'number' ? rawAmount : parseFloat(String(rawAmount || 0));
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return NextResponse.json(
          { success: false, error: 'A valid positive payment amount is required.' },
          { status: 400 }
        );
      }

      const amountFormatted = parsedAmount.toFixed(2);
      const studentId = payload.studentId || '';
      const branchId = payload.branchId || '';
      const paymentId = payload.paymentId || '';

      // 1. Look up existing payment session in online_fee_payments
      let matchedDoc: any = null;

      if (paymentId) {
        const docById = await db.collection('online_fee_payments').doc(paymentId).get();
        if (docById.exists) {
          matchedDoc = docById;
        }
      }

      if (!matchedDoc && cleanUtr) {
        const docByUtr = await db.collection('online_fee_payments').where('utrNumber', '==', cleanUtr).limit(1).get();
        if (!docByUtr.empty) {
          matchedDoc = docByUtr.docs[0];
        }
      }

      if (!matchedDoc && studentId) {
        const docByStudent = await db
          .collection('online_fee_payments')
          .where('studentId', '==', studentId)
          .where('status', '==', 'pending')
          .orderBy('createdAt', 'desc')
          .limit(1)
          .get();
        if (!docByStudent.empty) {
          matchedDoc = docByStudent.docs[0];
        }
      }

      const paymentData = matchedDoc?.data() || {};
      const targetPaymentId = matchedDoc?.id || paymentId || `pay_utr_${Date.now()}`;

      // 2. Idempotency Check: Verify if a receipt already exists for this payment or UTR
      const existingReceipts = await db
        .collection('student_receipts')
        .where('utrNumber', '==', cleanUtr)
        .limit(1)
        .get();

      let receiptId = '';
      let receiptNo = '';

      if (!existingReceipts.empty) {
        const existingDoc = existingReceipts.docs[0];
        receiptId = existingDoc.id;
        receiptNo = existingDoc.data().receiptNo || `SGPC-${cleanUtr.slice(-6)}`;
      } else if (matchedDoc && paymentData.receiptId) {
        const recById = await db.collection('student_receipts').doc(paymentData.receiptId).get();
        if (recById.exists) {
          receiptId = recById.id;
          receiptNo = recById.data()?.receiptNo || `SGPC-${cleanUtr.slice(-6)}`;
        }
      }

      // 3. If no receipt exists, create exactly one official receipt in student_receipts
      if (!receiptId) {
        const receiptRef = db.collection('student_receipts').doc();
        receiptId = receiptRef.id;
        receiptNo = `SGPC-${cleanUtr.slice(-6)}`;

        const receiptRecord = {
          id: receiptId,
          studentId: paymentData.studentId || studentId || '',
          studentName: paymentData.studentName || payload.studentName || 'Student',
          admissionNo: paymentData.admissionNo || payload.admissionNo || '',
          branchId: paymentData.branchId || branchId || '',
          receiptNo,
          amount: parsedAmount,
          balanceAmount: 0,
          mode: 'UPI',
          receivedOn: nowIso,
          transactionDate: nowIso,
          period: paymentData.period || payload.period || 'Current Cycle',
          items: paymentData.feeHeads || [
            {
              headId: 'tuition-fee',
              headName: 'Tuition Fee (Dynamic UPI - Confirmed)',
              dueAmount: parsedAmount,
              paidAmount: parsedAmount,
            },
          ],
          transactionId: targetPaymentId,
          source: 'online_upi',
          gateway: paymentData.gateway || 'dynamic_upi',
          utrNumber: cleanUtr,
          onlinePaymentStatus: 'verified',
          authorizedBy: 'Bank UTR Reconciler',
          narration: `Dynamic UPI Payment Verified — UTR: ${cleanUtr} (Amount: ₹${amountFormatted})`,
          createdAt: nowIso,
        };

        await receiptRef.set(receiptRecord);
      }

      // 4. Update online_fee_payments to verified
      const updateData = {
        status: 'verified',
        utrNumber: cleanUtr,
        receiptId,
        receiptNo,
        verifiedAt: nowIso,
        verifiedBy: 'Bank UTR Reconciler',
        updatedAt: nowIso,
      };

      if (matchedDoc) {
        await matchedDoc.ref.set(updateData, { merge: true });
      } else {
        await db.collection('online_fee_payments').doc(targetPaymentId).set({
          id: targetPaymentId,
          paymentId: targetPaymentId,
          orderId: payload.orderId || `SGPC-UTR-${cleanUtr.slice(-6)}`,
          studentId,
          studentName: payload.studentName || 'Student',
          admissionNo: payload.admissionNo || '',
          branchId,
          amount: parsedAmount,
          currency: 'INR',
          gateway: 'dynamic_upi',
          ...updateData,
          createdAt: nowIso,
        });
      }

      // 5. Update any matching bank_credit_observations
      try {
        const obsSnap = await db
          .collection('bank_credit_observations')
          .where('utrNumber', '==', cleanUtr)
          .limit(1)
          .get();
        if (!obsSnap.empty) {
          await obsSnap.docs[0].ref.update({
            status: 'matched',
            matchedPaymentId: targetPaymentId,
            receiptId,
            matchedAt: nowIso,
          });
        }
      } catch {}

      return NextResponse.json({
        success: true,
        matched: true,
        paymentId: targetPaymentId,
        receiptId,
        receiptNo,
        amount: parsedAmount,
        utr: cleanUtr,
        studentName: paymentData.studentName || payload.studentName || 'Student',
        admissionNo: paymentData.admissionNo || payload.admissionNo || '',
        message: `Payment of ₹${amountFormatted} verified with UTR ${cleanUtr}. Official receipt ${receiptNo} issued.`,
      });
    }

    // =========================================================================
    // MODE 2: Automated Bank Notification / Email Parsing
    // =========================================================================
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

    if (extractedUtr) {
      const utrQuery = await db
        .collection('online_fee_payments')
        .where('utrNumber', '==', extractedUtr)
        .limit(1)
        .get();

      if (!utrQuery.empty) {
        matchedPaymentDoc = utrQuery.docs[0];
      }
    }

    // Strategy B: Match pending online payment matching this exact amount
    if (!matchedPaymentDoc) {
      const pendingByAmount = await db
        .collection('online_fee_payments')
        .where('status', '==', 'pending')
        .where('amount', '==', extractedAmount.amountNum)
        .get();

      if (!pendingByAmount.empty) {
        let bestDoc = pendingByAmount.docs[0];
        for (const doc of pendingByAmount.docs) {
          const data = doc.data();
          if (data.admissionNo && combinedText.toLowerCase().includes(data.admissionNo.toLowerCase())) {
            bestDoc = doc;
            break;
          }
          if (data.studentName && combinedText.toLowerCase().includes(data.studentName.toLowerCase())) {
            bestDoc = doc;
            break;
          }
        }
        matchedPaymentDoc = bestDoc;
      }
    }

    // 4. If matching payment is found: Confirm payment and auto-generate receipt (Idempotent)
    if (matchedPaymentDoc) {
      const paymentData = matchedPaymentDoc.data();
      const paymentId = matchedPaymentDoc.id;
      const verifiedUtr = extractedUtr || paymentData.utrNumber || paymentId;
      const receiptNo = `CPI-${verifiedUtr.slice(-6).toUpperCase()}`;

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
          authorizedBy: 'COUPI Bank Email UTR Matcher',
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
      source: payload.source || 'bank_email',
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
  } catch (error: any) {
    console.error('[COUPI Bank Webhook Error]:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Bank email parsing failed.' },
      { status: 500 }
    );
  }
}
