import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { canPostAccountingEvent, validateAccountingSourceEvent, isAccountingDateLocked } from '@/lib/accounting-integration';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const clean = (val: unknown, max = 500) => String(val ?? '').trim().slice(0, max);

export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  const { searchParams } = new URL(request.url);
  const requestedBranch = clean(searchParams.get('branchId'), 120);

  const ownBranch = clean(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || (principal.isBranch ? principal.uid : ''));
  const effectiveBranch = principal.isAdmin || principal.isSuperAdmin || principal.isExecutive
    ? (requestedBranch && requestedBranch !== 'ALL' ? requestedBranch : null)
    : ownBranch;

  if (!principal.isAdmin && !principal.isSuperAdmin && !principal.isExecutive && requestedBranch && requestedBranch !== ownBranch) {
    return jsonError('Cross-branch access denied.', 403);
  }

  try {
    let query: FirebaseFirestore.Query = db.collection('cash_bank_deposits');
    if (effectiveBranch) {
      query = query.where('branchId', '==', effectiveBranch);
    }
    const snapshot = await query.limit(200).get();
    const deposits = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      .sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    return NextResponse.json({ success: true, deposits }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error: unknown) {
    console.error('[Cash bank deposits GET]', error);
    return jsonError('Unable to load cash bank deposits.', 500);
  }
}

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError('Request body must be valid JSON.', 400);
  }

  const action = clean(body.action, 50);
  const now = new Date().toISOString();

  // -------------------------------------------------------------
  // ACTION 1: CREATE DEPOSIT INTENT
  // -------------------------------------------------------------
  if (action === 'create_intent') {
    const branchId = clean(body.branchId, 120);
    const amount = Number(body.amount);
    const accountingDate = clean(body.accountingDate, 10);
    const bankAccountId = clean(body.bankAccountId, 120);
    const bankAccountName = clean(body.bankAccountName, 200) || 'Management Bank Account';
    const cashAccountId = clean(body.cashAccountId, 120) || 'cash_in_hand';
    const closingId = clean(body.closingId, 120);
    const remarks = clean(body.remarks, 1000);

    if (!branchId) return jsonError('Branch identifier is required.', 400);
    if (!Number.isFinite(amount) || amount <= 0) return jsonError('A valid positive deposit amount is required.', 400);
    if (!accountingDate || !/^\d{4}-\d{2}-\d{2}$/.test(accountingDate)) return jsonError('Accounting date must use YYYY-MM-DD.', 400);
    if (!bankAccountId) return jsonError('A destination Management Bank Account is required.', 400);

    const ownBranch = clean(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || (principal.isBranch ? principal.uid : ''));
    if (!principal.isAdmin && !principal.isSuperAdmin && !principal.isExecutive && branchId !== ownBranch) {
      return jsonError('Cross-branch access denied.', 403);
    }

    const depositId = `dep_${branchId.slice(0, 12)}_${accountingDate.replace(/-/g, '')}_${Date.now().toString(36)}`;
    const depositRef = db.collection('cash_bank_deposits').doc(depositId);

    const record = {
      id: depositId,
      branchId,
      closingId: closingId || null,
      amount: Number(amount.toFixed(2)),
      accountingDate,
      bankAccountId,
      bankAccountName,
      cashAccountId,
      status: 'PENDING_BANK_CONFIRMATION',
      remarks,
      createdBy: principal.uid,
      createdRole: principal.role,
      createdAt: now,
      updatedAt: now,
    };

    await depositRef.set(record);
    return NextResponse.json({ success: true, depositId, record });
  }

  // -------------------------------------------------------------
  // ACTION 2: UPLOAD STAMPED DEPOSIT SLIP EVIDENCE
  // -------------------------------------------------------------
  if (action === 'upload_slip') {
    const depositId = clean(body.depositId, 180);
    const slipUrl = clean(body.slipUrl, 2000);
    const slipHash = clean(body.slipHash, 120);
    const slipNotes = clean(body.slipNotes, 1000);

    if (!depositId) return jsonError('Deposit identifier is required.', 400);
    if (!slipUrl) return jsonError('Deposit slip evidence URL or attachment is required.', 400);

    const depositRef = db.collection('cash_bank_deposits').doc(depositId);
    const snap = await depositRef.get();
    if (!snap.exists) return jsonError('Deposit record not found.', 404);

    const deposit = snap.data()!;
    const ownBranch = clean(principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || (principal.isBranch ? principal.uid : ''));
    if (!principal.isAdmin && !principal.isSuperAdmin && !principal.isExecutive && deposit.branchId !== ownBranch) {
      return jsonError('Cross-branch access denied.', 403);
    }

    await depositRef.update({
      slipUrl,
      slipHash: slipHash || null,
      slipNotes: slipNotes || null,
      status: deposit.status === 'TRANSFER_POSTED' ? 'TRANSFER_POSTED' : 'SLIP_UPLOADED',
      slipUploadedAt: now,
      slipUploadedBy: principal.uid,
      updatedAt: now,
    });

    return NextResponse.json({ success: true, depositId, status: 'SLIP_UPLOADED' });
  }

  // -------------------------------------------------------------
  // ACTION 3: CONFIRM & POST CONTRA JOURNAL (DR BANK / CR CASH)
  // -------------------------------------------------------------
  if (action === 'confirm_and_post') {
    const depositId = clean(body.depositId, 180);
    const bankRefNo = clean(body.bankRefNo, 120);
    const bankStatementTxId = clean(body.bankStatementTxId, 120);
    const auditReason = clean(body.auditReason, 500);

    if (!depositId) return jsonError('Deposit identifier is required.', 400);
    if (!bankRefNo && !bankStatementTxId) {
      return jsonError('Bank reference / UTR or linked bank statement transaction is required for credit verification.', 400);
    }

    const depositRef = db.collection('cash_bank_deposits').doc(depositId);
    const eventId = `cash_dep_${depositId}`;
    const sourceRef = db.collection('accounting_source_events').doc(eventId);
    const journalRef = db.collection('accounting_journal_entries').doc(eventId);
    const auditRef = db.collection('audit_logs').doc();

    const result = await db.runTransaction(async (transaction) => {
      const [depositSnap, journalSnap] = await Promise.all([
        transaction.get(depositRef),
        transaction.get(journalRef),
      ]);

      if (!depositSnap.exists) {
        return { status: 404, payload: { success: false, error: 'Deposit record not found.' } };
      }

      const deposit = depositSnap.data()!;
      const branchId = String(deposit.branchId || '');

      if (!canPostAccountingEvent(principal, branchId)) {
        return { status: 403, payload: { success: false, error: 'You are not authorized to post accounting transfers for this branch.' } };
      }

      if (journalSnap.exists || deposit.status === 'TRANSFER_POSTED') {
        const existing = journalSnap.exists ? journalSnap.data() : null;
        return {
          status: 200,
          payload: {
            success: true,
            alreadyPosted: true,
            depositId,
            journalEntryId: journalRef.id,
            totalAmount: deposit.amount,
            status: 'TRANSFER_POSTED',
          },
        };
      }

      // Check locked periods
      let lockedPeriods: any[] = [];
      try {
        const periodSnap = await transaction.get(db.collection('accounting_periods').where('isLocked', '==', true));
        lockedPeriods = periodSnap.docs
          .map(d => ({ id: d.id, ...(d.data() as any) }))
          .filter((p: any) => !p.branchId || p.branchId === 'all' || p.branchId === branchId);
      } catch (err) {
        return { status: 503, payload: { success: false, error: 'Accounting period status could not be verified.' } };
      }

      const lockedCheck = isAccountingDateLocked(deposit.accountingDate, lockedPeriods);
      if (lockedCheck.isLocked && (!auditReason || auditReason.length < 8)) {
        return {
          status: 422,
          payload: { success: false, error: `Period '${lockedCheck.lockedPeriod?.name}' is locked. Posting requires an audit reason of at least 8 characters.` },
        };
      }

      const amount = Number(Number(deposit.amount).toFixed(2));
      const bankAccountId = String(deposit.bankAccountId).trim();
      const cashAccountId = String(deposit.cashAccountId || 'cash_in_hand').trim();

      // Strictly Contra JV: Dr Bank / Cr Cash in Hand (No Fee / Income Heads)
      const lines = [
        {
          lineNo: 1,
          accountId: bankAccountId,
          debit: amount,
          credit: 0,
          narration: `Dr ${deposit.bankAccountName || 'Bank A/c'} on physical cash deposit. Bank Ref: ${bankRefNo || 'Verified'}`,
        },
        {
          lineNo: 2,
          accountId: cashAccountId,
          debit: 0,
          credit: amount,
          narration: `Cr Cash in Hand on counter collection bank transfer. Ref: ${depositId}`,
        },
      ];

      const sourceEvent = {
        id: eventId,
        eventId,
        sourceModule: 'cash_bank_deposit',
        sourceRecordId: depositId,
        branchId,
        accountingDate: deposit.accountingDate,
        currency: 'INR',
        narration: `Counter cash fee collection deposited into bank (${deposit.bankAccountName}). Bank Ref: ${bankRefNo || 'Confirmed'}`,
        status: 'approved',
        postingStatus: 'posted',
        amount,
        auditReason: auditReason || undefined,
        lines,
      };

      const validation = validateAccountingSourceEvent(sourceEvent, { lockedPeriods });
      if (!validation.ok) {
        return { status: 422, payload: { success: false, error: validation.error } };
      }

      // 1. Write source event
      transaction.set(sourceRef, {
        ...sourceEvent,
        createdAt: now,
        updatedAt: now,
        postedAt: now,
        postedBy: principal.uid,
      });

      // 2. Write authoritative journal entry
      transaction.create(journalRef, {
        id: journalRef.id,
        eventId,
        sourceModule: 'cash_bank_deposit',
        sourceRecordId: depositId,
        accountingDate: deposit.accountingDate,
        branchId,
        currency: 'INR',
        narration: sourceEvent.narration,
        amount,
        totalDebit: amount,
        totalCredit: amount,
        isContra: true,
        lines,
        postedBy: principal.uid,
        postedRole: principal.role,
        postedAt: now,
        createdAt: now,
      });

      // 3. Mark deposit record as TRANSFER_POSTED
      transaction.update(depositRef, {
        status: 'TRANSFER_POSTED',
        journalEntryId: journalRef.id,
        bankRefNo: bankRefNo || null,
        bankStatementTxId: bankStatementTxId || null,
        postedAt: now,
        postedBy: principal.uid,
        updatedAt: now,
      });

      // 4. Log audit trail
      transaction.create(auditRef, {
        module: 'accounting',
        action: 'POST_CASH_BANK_CONTRA_TRANSFER',
        recordId: depositId,
        branchId,
        amount,
        actorUid: principal.uid,
        actorRole: principal.role,
        createdAt: now,
      });

      return {
        status: 200,
        payload: {
          success: true,
          status: 'TRANSFER_POSTED',
          depositId,
          journalEntryId: journalRef.id,
          totalAmount: amount,
          message: 'Cash fee deposit confirmed and posted as Contra Journal (Dr Bank / Cr Cash in Hand). Zero duplicate fee income recognised.',
        },
      };
    });

    return NextResponse.json(result.payload, { status: result.status });
  }

  return jsonError('Invalid deposit action.', 400);
}
