import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { readBranchCashCustody } from '@/lib/cash-custody-register';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { calculateHandoverPosition, resolveFineCustodian, validDateKey } from '@/lib/cash-in-hand';

export const dynamic = 'force-dynamic';
const clean = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);
const fail = (message: string, status = 400) => NextResponse.json({ success: false, error: message }, { status });
const nowIndia = () => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (key: string) => parts.find(p => p.type === key)?.value || '';
  return part('year') + '-' + part('month') + '-' + part('day');
};

const branchOf = (p: any) => clean(p.branchId || p.profile?.branchId || p.profile?.branchCode || (p.isBranch ? p.uid : ''));
const canAccess = (p: any, branchId: string) => {
  if (!branchId) return false;
  if (p.isAdmin || p.isSuperAdmin || p.isExecutive) return true;
  if (branchOf(p) !== branchId) return false;
  if (p.isBranch) return true;
  const duties = p.profile?.assignedDuties;
  return Boolean(p.isStaff && (Array.isArray(duties)
    ? duties.includes('canManageFees')
    : duties && typeof duties === 'object' && duties.canManageFees === true));
};
const canApprove = (p: any) => p.isAdmin || String(p.role || p.profile?.role || '').toLowerCase().replace(/[ -]/g, '_') === 'principal';
const coll = 'cash_in_hand_handovers';

async function bankHolidays(db: FirebaseFirestore.Firestore, branchId: string) {
  const rows = await db.collection('cash_in_hand_bank_holidays').where('branchId', '==', branchId).limit(30).get();
  return rows.docs.flatMap(doc => (Array.isArray(doc.data().dates) ? doc.data().dates : []))
    .map((date: unknown) => clean(date, 10)).filter(validDateKey);
}

export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return fail('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) return fail('Complete two-factor verification.', 403);
  const db = getAdminDb();
  if (!db) return fail('Database unavailable.', 503);
  const requested = clean(new URL(request.url).searchParams.get('branchId'));
  const branchId = requested || branchOf(principal);
  if (!canAccess(principal, branchId)) return fail('Cross-branch access denied.', 403);
  try {
    // Cash custody is independent of bank deposits. If the holiday calendar is
    // temporarily unavailable, show existing handovers but WITHHOLD due dates
    // and penalties until the policy calendar can be verified.
    // Read the *complete* authorized branch register. A hard 500-record limit
    // silently hides older active handovers and distorts available cash.
    // The helper retries transient Firestore failures and can recover from a
    // missing query index without treating a failed read as an empty register.
    const custodyDocs = await readBranchCashCustody(db, branchId);
    let holidays: string[] = [];
    let bankCalendarVerified = true;
    try {
      holidays = await bankHolidays(db, branchId);
    } catch (calendarError) {
      bankCalendarVerified = false;
      console.error('[cash-in-hand GET] bank calendar lookup failed', {
        branchId, error: calendarError,
      });
    }
    const today = nowIndia();
    const records = custodyDocs.map(doc => {
      const row = doc.data();
      const allocations = Array.isArray(row.allocations) ? row.allocations : [];
      const stages = Array.isArray(row.custodyStages) && row.custodyStages.length
        ? row.custodyStages
        : [{ round: 1, cashierEmployeeId: row.cashierEmployeeId || '',
             cashierName: row.cashierName || 'Previously recorded',
             receivingEmployeeId: row.employeeId, receivingName: row.employeeName,
             occurredAt: row.createdAt || row.handoverDate + 'T00:00:00.000Z' }];
      try {
        if (!bankCalendarVerified) throw new Error('Bank holiday calendar unavailable');
        const position = calculateHandoverPosition(Number(row.amount || 0), allocations,
          String(row.handoverDate || row.cashDate || ''), today, holidays, Boolean(row.waiver?.approvedAt));
        const penaltyCustodian = resolveFineCustodian(stages, position.dueDate);
        return { id: doc.id, ...row, custodyStages: stages, ...position,
          policyVerified: true,
          penaltyCustodianId: penaltyCustodian?.employeeId || row.employeeId,
          penaltyCustodianName: penaltyCustodian?.employeeName || row.employeeName };
      } catch (calculationError) {
        // A malformed older record must never make the whole cash desk fail.
        // It remains visible for authorised review with no speculative fine.
        console.error('[cash-in-hand GET] custody position requires review', {
          branchId, recordId: doc.id, error: calculationError,
        });
        const deposited = allocations.reduce((sum: number, allocation: any) =>
          sum + (Number(allocation.amount) || 0), 0);
        return { id: doc.id, ...row, custodyStages: stages,
          deposited, pending: Math.max(0, Number(row.amount || 0) - deposited),
          dueDate: 'Pending verification', penalty: null, overdue: false,
          state: 'REVIEW_REQUIRED', policyVerified: false,
          penaltyCustodianId: row.employeeId, penaltyCustodianName: row.employeeName };
      }
    }).sort((a: any, b: any) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return NextResponse.json({
      success: true, records, bankHolidays: holidays, bankCalendarVerified, asOf: today,
      workflow: 'CUSTODY_BEFORE_BANK_DEPOSIT',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[cash-in-hand GET] custody collection query failed', {
      branchId,
      firestoreCode: (error as any)?.code ?? 'unknown',
      detail: (error as any)?.message || String(error),
      error,
    });
    return fail('Unable to read the branch cash custody register. Reference: CUSTODY_READ_FAILED. Bank deposits are not required to record a handover.', 503);
  }
}

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return fail('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) return fail('Complete two-factor verification.', 403);
  const db = getAdminDb();
  if (!db) return fail('Database unavailable.', 503);
  let body: any;
  try { body = await request.json(); } catch { return fail('Invalid JSON.'); }
  const action = clean(body.action, 50);
  const branchId = clean(body.branchId) || branchOf(principal);
  if (!canAccess(principal, branchId)) return fail('Cross-branch access denied.', 403);
  const time = new Date().toISOString();

  if (action === 'create_handover') {
    const employeeId = clean(body.employeeId);
    const cashierEmployeeId = clean(body.cashierEmployeeId);
    const cashDate = clean(body.cashDate, 10);
    const amount = Math.round(Number(body.amount) * 100) / 100;
    if (!cashierEmployeeId || !employeeId || cashierEmployeeId === employeeId ||
        !validDateKey(cashDate) || cashDate > nowIndia() ||
        !Number.isFinite(amount) || amount <= 0 || amount > 100000000) {
      return fail('Select two different active staff as cashier and receiver, collection date and valid cash amount.');
    }
    const [cashierSnap, employeeSnap] = await Promise.all([
      db.collection('employees').doc(cashierEmployeeId).get(),
      db.collection('employees').doc(employeeId).get(),
    ]);
    if (!employeeSnap.exists || !cashierSnap.exists) return fail('Selected staff member does not exist.', 404);
    const employee: any = employeeSnap.data();
    const cashier: any = cashierSnap.data();
    if ([employee, cashier].some(person =>
      clean(person.branchId) !== branchId || String(person.status || '').toLowerCase() !== 'active'
    )) {
      return fail('Both cashier and receiving official must be active employees of this branch.', 403);
    }
    const recordRef = db.collection(coll).doc();
    const record = {
      id: recordRef.id, branchId, cashDate, handoverDate: nowIndia(), amount,
      employeeId, employeeName: clean(employee.name || employee.fullName),
      employeeDesignation: clean(employee.designation),
      cashierEmployeeId, cashierName: clean(cashier.name || cashier.fullName),
      custodyStages: [{
        round: 1, cashierEmployeeId, cashierName: clean(cashier.name || cashier.fullName),
        receivingEmployeeId: employeeId, receivingName: clean(employee.name || employee.fullName),
        occurredAt: time, remarks: clean(body.remarks, 1200),
      }],
      handoverBy: principal.uid, handoverByRole: principal.role,
      remarks: clean(body.remarks, 1200), allocations: [],
      status: 'IN_CUSTODY', createdAt: time, updatedAt: time,
      policy: { graceBankDays: 2, finePerThousand: 10, repeatedDaily: false },
    };
    // Verify the selected collection-day cash from Firestore; browser totals are never authoritative.
    // Student receipts can use any of the three supported date fields.
    const nextDay = new Date(cashDate + 'T00:00:00.000Z');
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const nextDate = nextDay.toISOString().slice(0, 10);
    const receipts = await Promise.all(['transactionDate', 'receiptDate', 'receivedOn'].map(field =>
      db.collection('student_receipts').where(field, '>=', cashDate).where(field, '<', nextDate).get()
    ));
    const deduped = new Map<string, any>();
    for (const snapshot of receipts) {
      for (const doc of snapshot.docs) deduped.set(doc.id, doc.data());
    }
    const systemCash = [...deduped.values()]
      .filter(receipt => receipt.branchId === branchId && String(receipt.status || '').toLowerCase() !== 'cancelled')
      .filter(receipt => String(receipt.mode || receipt.paymentMode || '').toLowerCase() === 'cash')
      .filter(receipt => String(receipt.receiptDate || receipt.transactionDate || receipt.receivedOn || '').slice(0, 10) === cashDate)
      .reduce((sum, receipt) => sum + Number(receipt.amountPaid || receipt.amount || 0), 0);
    if (systemCash <= 0) return fail('No server-verified cash receipts found for the selected collection date.', 409);
    const directDepositsSnapshot = await db.collection('cash_bank_deposits').where('branchId', '==', branchId).get();
    const directDeposits = directDepositsSnapshot.docs
      .filter(doc => doc.data().accountingDate === cashDate && doc.data().status === 'TRANSFER_POSTED')
      .reduce((sum, doc) => sum + Number(doc.data().amount || 0), 0);
    const dayControlRef = db.collection('cash_in_hand_day_controls').doc(branchId + '_' + cashDate);
    try {
      await db.runTransaction(async tx => {
        const daySnapshot = await tx.get(dayControlRef);
        const alreadyAssigned = Number(daySnapshot.data()?.assignedAmount || 0);
        if (alreadyAssigned + amount + directDeposits > systemCash + 0.001) {
          throw new Error('Handover exceeds unassigned system cash after existing bank deposits.');
        }
        tx.create(recordRef, record);
        tx.set(dayControlRef, { branchId, cashDate,
          assignedAmount: Math.round((alreadyAssigned + amount) * 100) / 100,
          sourceCashAtLastHandover: systemCash, directDepositsAtLastHandover: directDeposits,
          updatedAt: time }, { merge: true });
      });
    } catch (error: any) { return fail(error.message || 'Unable to reserve cash for handover.', 409); }
    await db.collection('cash_in_hand_audit').add({
      branchId, recordId: recordRef.id, action, actorUid: principal.uid, at: time,
      details: { amount, cashierEmployeeId, receivingEmployeeId: employeeId, cashDate, round: 1 },
    });
    return NextResponse.json({ success: true, record });
  }


  // A second physical handover transfers responsibility for the SAME outstanding cash.
  // No new fee income, penalty, or cash allocation is created.
  if (action === 'transfer_handover') {
    const handoverId = clean(body.handoverId);
    const cashierEmployeeId = clean(body.cashierEmployeeId);
    const receivingEmployeeId = clean(body.receivingEmployeeId);
    const remarks = clean(body.remarks, 1200);
    if (!handoverId || !cashierEmployeeId || !receivingEmployeeId ||
        cashierEmployeeId === receivingEmployeeId) {
      return fail('Second handover requires the current custodian and a different receiving staff member.');
    }
    const nextStaffSnap = await db.collection('employees').doc(receivingEmployeeId).get();
    if (!nextStaffSnap.exists) return fail('Second receiving employee was not found.', 404);
    const nextStaff: any = nextStaffSnap.data();
    if (clean(nextStaff.branchId) !== branchId || String(nextStaff.status || '').toLowerCase() !== 'active') {
      return fail('Second receiving official must be an active employee of this branch.', 403);
    }
    const handoverRef = db.collection(coll).doc(handoverId);
    try {
      const updated = await db.runTransaction(async tx => {
        const snapshot = await tx.get(handoverRef);
        if (!snapshot.exists) throw new Error('Cash handover not found.');
        const row: any = snapshot.data();
        if (row.branchId !== branchId) throw new Error('Cross-branch custody transfer denied.');
        const previousStages = Array.isArray(row.custodyStages) && row.custodyStages.length
          ? row.custodyStages
          : [{
              round: 1, cashierEmployeeId: row.cashierEmployeeId || '',
              cashierName: row.cashierName || 'Previously recorded',
              receivingEmployeeId: row.employeeId, receivingName: row.employeeName,
              occurredAt: row.createdAt || row.handoverDate + 'T00:00:00.000Z',
              remarks: row.remarks || '',
            }];
        if (previousStages.length >= 2) throw new Error('Two handovers have already been recorded for this cash.');
        if (row.employeeId !== cashierEmployeeId) {
          throw new Error('The second cashier must be the staff member holding the cash from round one.');
        }
        const allocated = (Array.isArray(row.allocations) ? row.allocations : [])
          .reduce((sum: number, allocation: any) => sum + Number(allocation.amount || 0), 0);
        if (allocated >= Number(row.amount || 0) - 0.001) {
          throw new Error('Fully deposited cash cannot be handed over again.');
        }
        const stage = {
          round: 2 as const, cashierEmployeeId, cashierName: clean(row.employeeName),
          receivingEmployeeId, receivingName: clean(nextStaff.name || nextStaff.fullName),
          occurredAt: time, remarks,
          outstandingTransferred: Math.round((Number(row.amount || 0) - allocated) * 100) / 100,
          recordedBy: principal.uid,
        };
        tx.update(handoverRef, {
          custodyStages: [...previousStages, stage],
          employeeId: receivingEmployeeId,
          employeeName: stage.receivingName,
          employeeDesignation: clean(nextStaff.designation),
          lastCustodyTransferredAt: time, updatedAt: time,
        });
        tx.create(db.collection('cash_in_hand_audit').doc(), {
          branchId, recordId: handoverId, action: 'TRANSFER_CASH_CUSTODY_ROUND_2',
          actorUid: principal.uid, at: time, details: stage,
        });
        return stage;
      });
      return NextResponse.json({ success: true, transfer: updated });
    } catch (error: any) { return fail(error.message || 'Second handover could not be recorded.', 409); }
  }

  if (action === 'link_bank_deposit') {
    const handoverId = clean(body.handoverId), depositId = clean(body.depositId);
    const amount = Math.round(Number(body.amount) * 100) / 100;
    if (!handoverId || !depositId || !Number.isFinite(amount) || amount <= 0) {
      return fail('Handover, matched bank deposit and allocation amount are required.');
    }
    const handoverRef = db.collection(coll).doc(handoverId);
    const depositRef = db.collection('cash_bank_deposits').doc(depositId);
    const allocationRef = db.collection('cash_in_hand_bank_allocations').doc(depositId);
    try {
      await db.runTransaction(async tx => {
        const [hSnap, dSnap, aSnap] = await Promise.all([
          tx.get(handoverRef), tx.get(depositRef), tx.get(allocationRef),
        ]);
        if (!hSnap.exists || !dSnap.exists) throw new Error('Handover or cash deposit not found.');
        const h: any = hSnap.data(), d: any = dSnap.data();
        if (h.branchId !== branchId || d.branchId !== branchId) throw new Error('Branch mismatch.');
        if (d.status !== 'TRANSFER_POSTED' || !d.bankStatementTxId) {
          throw new Error('Bank statement confirmation and posted cash-to-bank contra entry are required.');
        }
        // Require an actual institutional bank statement credit; a manually typed UTR is not verification.
        const statementRef = db.collection('users').doc(branchId).collection('bankStatementTransactions')
          .doc(String(d.bankStatementTxId));
        const statementSnap = await tx.get(statementRef);
        if (!statementSnap.exists) throw new Error('Linked bank statement transaction could not be verified.');
        const statement: any = statementSnap.data();
        if ((statement.bankAccountId && statement.bankAccountId !== d.bankAccountId) ||
            (statement.type && String(statement.type).toLowerCase() !== 'deposit') ||
            !Number.isFinite(Number(statement.amount)) ||
            Number(statement.amount) < Number(d.amount || 0) ||
            (statement.branchId && statement.branchId !== branchId)) {
          throw new Error('Bank statement amount, account or transaction type does not match.');
        }
        const actualBankDate = clean(statement.transactionDate, 10);
        if (!validDateKey(actualBankDate)) throw new Error('Bank statement value date is missing.');
        const existing = Array.isArray(h.allocations) ? h.allocations : [];
        if (existing.some((a: any) => a.depositId === depositId)) throw new Error('This deposit is already linked to the handover.');
        const used = Number(aSnap.data()?.allocated || 0);
        const outstanding = Number(h.amount || 0) - existing.reduce((s: number, a: any) => s + Number(a.amount || 0), 0);
        if (amount > outstanding + 0.001 || amount > Number(d.amount || 0) - used + 0.001) {
          throw new Error('Allocation exceeds the remaining cash or unused verified bank deposit.');
        }
        const item = { depositId, amount, verifiedDate: actualBankDate,
          bankStatementTxId: clean(d.bankStatementTxId), linkedBy: principal.uid, linkedAt: time };
        tx.update(handoverRef, { allocations: [...existing, item], updatedAt: time });
        tx.set(allocationRef, { branchId, depositId, allocated: Math.round((used + amount) * 100) / 100,
          updatedAt: time }, { merge: true });
        tx.create(db.collection('cash_in_hand_audit').doc(), {
          branchId, recordId: handoverId, action, actorUid: principal.uid, at: time, details: item,
        });
      });
      return NextResponse.json({ success: true });
    } catch (error: any) { return fail(error.message || 'Unable to link deposit.'); }
  }

  if (action === 'set_bank_holidays') {
    if (!canApprove(principal)) return fail('Principal or Auditor approval required.', 403);
    const year = Number(body.year);
    const dates = Array.isArray(body.dates) ? body.dates.map((d: any) => clean(d, 10)) : [];
    if (!Number.isInteger(year) || year < 2020 || year > 2100 ||
      dates.length > 365 || dates.some((d: string) => !validDateKey(d) || !d.startsWith(String(year)))) {
      return fail('Provide valid bank holiday dates for the selected year.');
    }
    await db.collection('cash_in_hand_bank_holidays').doc(branchId + '_' + year).set({
      branchId, year, dates: Array.from(new Set(dates)), updatedBy: principal.uid, updatedAt: time,
    });
    await db.collection('cash_in_hand_audit').add({
      branchId, action, actorUid: principal.uid, at: time, details: { year, dates },
    });
    return NextResponse.json({ success: true });
  }

  if (action === 'approve_waiver') {
    if (!canApprove(principal)) return fail('Only Principal or Auditor can approve exemptions.', 403);
    const handoverId = clean(body.handoverId), ocrId = clean(body.ocrId);
    const reason = clean(body.reason, 1000);
    if (!handoverId || !ocrId || !reason) return fail('A linked OCR document and written reason are required.');
    const handoverRef = db.collection(coll).doc(handoverId);
    const ocrRef = db.collection('cash_in_hand_ocr_evidence').doc(ocrId);
    try {
      await db.runTransaction(async tx => {
        const [handSnap, ocrSnap] = await Promise.all([tx.get(handoverRef), tx.get(ocrRef)]);
        if (!handSnap.exists || !ocrSnap.exists) throw new Error('Handover or approval evidence not found.');
        const evidence: any = ocrSnap.data(), handover: any = handSnap.data();
        if (handover.branchId !== branchId || evidence.branchId !== branchId ||
            evidence.handoverId !== handoverId || evidence.consumedAt) throw new Error('Invalid or reused approval evidence.');
        if (!evidence.principalApprovalDetected) throw new Error('OCR did not identify written Principal approval. Manual signed review required.');
        if (handover.waiver?.approvedAt) throw new Error('This handover is already waived.');
        tx.update(handoverRef, {
          waiver: { approvedAt: time, approvedBy: principal.uid, reason,
            evidenceId: ocrId, evidenceHash: evidence.sha256, extractedText: evidence.extractedText },
          updatedAt: time,
        });
        tx.update(ocrRef, { consumedAt: time, consumedBy: principal.uid });
        tx.create(db.collection('cash_in_hand_audit').doc(), {
          branchId, recordId: handoverId, action, actorUid: principal.uid, at: time,
          details: { reason, evidenceId: ocrId, hash: evidence.sha256 },
        });
      });
      return NextResponse.json({ success: true });
    } catch (error: any) { return fail(error.message || 'Waiver could not be recorded.'); }
  }
  return fail('Unknown cash custody action.');
}
