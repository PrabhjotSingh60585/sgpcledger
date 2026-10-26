import type { Firestore } from 'firebase-admin/firestore';

type FeeItem = { headId?: string; headName?: string; paidAmount?: number | string; amount?: number | string };

type VerifiedFeePayment = {
  provider: 'coupi' | 'razorpay' | string;
  paymentId: string;
  receiptId: string;
  receiptNo?: string;
  branchId: string;
  studentId?: string;
  amount: number;
  accountingDate: string;
  items?: FeeItem[];
  narration?: string;
};

/**
 * Convert a cryptographically verified fee payment into the accounting event
 * stream. The caller must only invoke this after gateway/bank verification.
 * Explicit branch mappings are mandatory; missing mappings create a visible
 * exception instead of inventing an income or bank account.
 */
export async function recordVerifiedFeeAccountingEvent(
  db: Firestore,
  payment: VerifiedFeePayment
): Promise<{ status: 'posted' | 'awaiting_mapping' | 'already_processed'; eventId: string; reason?: string }> {
  const cleanPaymentId = String(payment.paymentId || '').trim();
  const branchId = String(payment.branchId || '').trim();
  const receiptId = String(payment.receiptId || '').trim();
  const amount = Number(payment.amount);

  if (!cleanPaymentId || !branchId || !receiptId || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('Verified fee accounting event requires payment ID, receipt ID, branch ID and a positive amount.');
  }

  const eventId = `fee_${String(payment.provider).toLowerCase().replace(/[^a-z0-9_-]/g, '_')}_${cleanPaymentId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  const eventRef = db.collection('accounting_source_events').doc(eventId);
  const journalRef = db.collection('accounting_journal_entries').doc(eventId);
  const mappingRef = db.collection('accounting_posting_mappings').doc(branchId);
  const exceptionRef = db.collection('accounting_posting_exceptions').doc(eventId);
  const auditRef = db.collection('audit_logs').doc();
  const now = new Date().toISOString();

  const inputItems = Array.isArray(payment.items) && payment.items.length
    ? payment.items
    : [{ headId: 'unmapped_fee_head', headName: 'Unmapped fee head', paidAmount: amount }];

  const headAmounts = new Map<string, number>();
  for (const item of inputItems) {
    const headId = String(item.headId || '').trim();
    const paidAmount = Number(item.paidAmount ?? item.amount ?? 0);
    if (!headId || !Number.isFinite(paidAmount) || paidAmount < 0) {
      throw new Error('Fee head breakdown is invalid; accounting event was not created.');
    }
    if (paidAmount > 0) headAmounts.set(headId, Number(((headAmounts.get(headId) || 0) + paidAmount).toFixed(2)));
  }

  const itemTotal = Number([...headAmounts.values()].reduce((sum, value) => sum + value, 0).toFixed(2));
  if (Math.abs(itemTotal - Number(amount.toFixed(2))) > 0.005) {
    return db.runTransaction(async (tx) => {
      const existing = await tx.get(eventRef);
      if (existing.exists && existing.data()?.postingStatus === 'posted') {
        return { status: 'already_processed' as const, eventId };
      }
      tx.set(eventRef, {
        eventId, sourceModule: 'fee_collection', sourceRecordId: receiptId, branchId,
        accountingDate: payment.accountingDate, currency: 'INR', narration: payment.narration || '',
        amount, studentId: payment.studentId || '', receiptNo: payment.receiptNo || '',
        feeHeadAmounts: [...headAmounts.entries()].map(([headId, paidAmount]) => ({ headId, paidAmount })),
        provider: payment.provider, externalReference: cleanPaymentId, status: 'awaiting_mapping',
        postingStatus: 'awaiting_mapping', exception: 'Fee-head breakdown total does not match verified payment amount.',
        createdAt: now, updatedAt: now,
      }, { merge: true });
      tx.set(exceptionRef, {
        eventId, branchId, sourceModule: 'fee_collection', sourceRecordId: receiptId,
        reason: 'Fee-head breakdown total does not match verified payment amount.',
        expectedAmount: amount, breakdownAmount: itemTotal, status: 'open', updatedAt: now,
      }, { merge: true });
      return { status: 'awaiting_mapping' as const, eventId, reason: 'Fee-head breakdown total does not match payment amount.' };
    });
  }

  return db.runTransaction(async (tx) => {
    const [eventSnap, journalSnap, mappingSnap] = await Promise.all([
      tx.get(eventRef), tx.get(journalRef), tx.get(mappingRef),
    ]);
    if (journalSnap.exists) {
      return { status: 'already_processed' as const, eventId };
    }

    const mapping = mappingSnap.exists ? mappingSnap.data() || {} : {};
    const bankAccountId = String(mapping.bankClearingAccountId || '').trim();
    const perHeadMap = (mapping.feeHeadAccountMap || {}) as Record<string, string>;
    const fallbackIncomeAccount = String(mapping.feeIncomeAccountId || '').trim();
    const credits = [...headAmounts.entries()].map(([headId, headAmount]) => ({
      headId,
      amount: headAmount,
      accountId: String(perHeadMap[headId] || fallbackIncomeAccount).trim(),
    }));
    const missingHeads = credits.filter((line) => !line.accountId).map((line) => line.headId);
    const mappingReady = Boolean(bankAccountId) && missingHeads.length === 0;

    const lines = mappingReady
      ? [
          { lineNo: 1, accountId: bankAccountId, debit: amount, credit: 0, narration: 'Verified fee collection settlement' },
          ...credits.map((line, index) => ({
            lineNo: index + 2, accountId: line.accountId, debit: 0, credit: line.amount,
            narration: `Fee head: ${line.headId}`,
          })),
        ]
      : [];

    tx.set(eventRef, {
      eventId, sourceModule: 'fee_collection', sourceRecordId: receiptId, branchId,
      accountingDate: payment.accountingDate, currency: 'INR', narration: payment.narration || '',
      amount, studentId: payment.studentId || '', receiptNo: payment.receiptNo || '',
      feeHeadAmounts: [...headAmounts.entries()].map(([headId, paidAmount]) => ({ headId, paidAmount })),
      provider: payment.provider, externalReference: cleanPaymentId, status: mappingReady ? 'ready_to_post' : 'awaiting_mapping',
      postingStatus: mappingReady ? 'posted' : 'awaiting_mapping', lines,
      createdAt: eventSnap.exists ? (eventSnap.data()?.createdAt || now) : now,
      updatedAt: now,
      ...(mappingReady ? { journalEntryId: eventId, postedAt: now, postedBy: 'verified-payment-webhook' } : {}),
    }, { merge: true });

    if (mappingReady) {
      tx.create(journalRef, {
        id: eventId, eventId, sourceModule: 'fee_collection', sourceRecordId: receiptId,
        branchId, accountingDate: payment.accountingDate, currency: 'INR',
        narration: payment.narration || `Verified ${payment.provider} fee payment ${cleanPaymentId}`,
        lines, totalDebit: amount, totalCredit: amount, status: 'posted',
        postedBy: 'verified-payment-webhook', postedRole: 'system', postedAt: now,
        createdAt: now, idempotencyKey: eventId,
      });
      tx.delete(exceptionRef);
      tx.create(auditRef, {
        action: 'ACCOUNTING_EVENT_POSTED', module: 'fee_collection', recordId: receiptId,
        accountingEventId: eventId, journalEntryId: eventId, branchId,
        actorUid: 'verified-payment-webhook', actorRole: 'system', createdAt: now,
      });
      return { status: 'posted' as const, eventId };
    }

    const reason = !bankAccountId
      ? 'Branch bank-clearing account mapping is missing.'
      : `Fee income account mapping is missing for: ${missingHeads.join(', ')}.`;
    tx.set(exceptionRef, {
      eventId, branchId, sourceModule: 'fee_collection', sourceRecordId: receiptId,
      reason, missingFeeHeads: missingHeads, status: 'open', updatedAt: now,
    }, { merge: true });
    return { status: 'awaiting_mapping' as const, eventId, reason };
  });
}
