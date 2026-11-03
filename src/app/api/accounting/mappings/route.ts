import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { recordVerifiedFeeAccountingEvent } from '@/lib/verified-fee-accounting';

export const dynamic = 'force-dynamic';

const errorResponse = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

/**
 * Configure explicit branch-level fee posting mappings and retry pending
 * verified fee events. Only central operational finance roles may change mappings.
 * Super Admin/Developer is intentionally not an automatic operational approver.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return errorResponse('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return errorResponse('Complete two-factor verification before changing accounting mappings.', 403);
  }
  if (String(principal.profile?.status || 'active').toLowerCase() !== 'active') {
    return errorResponse('Your account is not active.', 403);
  }

  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || !['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'].includes(role)) {
    return errorResponse('Only authorized central finance roles may configure accounting mappings.', 403);
  }

  const db = getAdminDb();
  if (!db) return errorResponse('Accounting database is unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return errorResponse('Request body must be valid JSON.', 400);
  }

  const branchId = String(body.branchId || '').trim();
  const bankClearingAccountId = String(body.bankClearingAccountId || '').trim();
  const feeIncomeAccountId = String(body.feeIncomeAccountId || '').trim();
  const rawHeadMap = body.feeHeadAccountMap && typeof body.feeHeadAccountMap === 'object' && !Array.isArray(body.feeHeadAccountMap)
    ? body.feeHeadAccountMap
    : {};

  const payrollMappingFields = [
    'salaryExpenseAccountId',
    'salaryPayableAccountId',
    'epfPayableAccountId',
    'esiPayableAccountId',
    'tdsPayableAccountId',
    'professionalTaxPayableAccountId',
    'advanceReceivableAccountId',
    'otherDeductionsPayableAccountId',
    'expenseAccountId',
    'accountsPayableAccountId',
  ] as const;
  const payrollMappings: Record<string, string | null> = {};
  for (const field of payrollMappingFields) {
    const value = String(body[field] || '').trim();
    if (value && (value.length > 180 || value.includes('/'))) {
      return errorResponse(`Invalid payroll account mapping: ${field}.`, 400);
    }
    if (Object.prototype.hasOwnProperty.call(body, field)) payrollMappings[field] = value || null;
  }

  if (!branchId || branchId.length > 180 || branchId.includes('/')) {
    return errorResponse('A valid branch ID is required.', 400);
  }
  const hasPayrollMappingInput = [
    'salaryExpenseAccountId', 'salaryPayableAccountId', 'epfPayableAccountId',
    'esiPayableAccountId', 'tdsPayableAccountId', 'professionalTaxPayableAccountId',
    'advanceReceivableAccountId', 'otherDeductionsPayableAccountId',
    'expenseAccountId', 'accountsPayableAccountId',
  ].some((field) => Object.prototype.hasOwnProperty.call(body, field) && String(body[field] || '').trim());
  if (!bankClearingAccountId && !hasPayrollMappingInput) {
    return errorResponse('Provide a bank-clearing account or at least one explicit payroll account mapping.', 400);
  }
  const feeHeadAccountMap: Record<string, string> = {};
  for (const [headId, accountId] of Object.entries(rawHeadMap)) {
    const cleanHead = String(headId).trim();
    const cleanAccount = String(accountId || '').trim();
    if (!cleanHead || !cleanAccount || cleanHead.length > 180 || cleanAccount.length > 180) {
      return errorResponse('Fee-head mappings must contain non-empty head IDs and account IDs.', 400);
    }
    feeHeadAccountMap[cleanHead] = cleanAccount;
  }

  const now = new Date().toISOString();
  try {
    const mappingRef = db.collection('accounting_posting_mappings').doc(branchId);
    const existingMappingSnapshot = await mappingRef.get();
    const existingMapping = existingMappingSnapshot.exists ? existingMappingSnapshot.data() || {} : {};
    await mappingRef.set({
      branchId,
      bankClearingAccountId: Object.prototype.hasOwnProperty.call(body, 'bankClearingAccountId')
        ? (bankClearingAccountId || null)
        : (existingMapping.bankClearingAccountId || null),
      feeIncomeAccountId: Object.prototype.hasOwnProperty.call(body, 'feeIncomeAccountId')
        ? (feeIncomeAccountId || null)
        : (existingMapping.feeIncomeAccountId || null),
      feeHeadAccountMap: Object.prototype.hasOwnProperty.call(body, 'feeHeadAccountMap')
        ? feeHeadAccountMap
        : (existingMapping.feeHeadAccountMap || {}),
      ...payrollMappings,
      updatedAt: now,
      updatedBy: principal.uid,
      updatedByRole: role,
    }, { merge: true });

    await db.collection('audit_logs').add({
      action: 'ACCOUNTING_MAPPING_UPDATED',
      module: 'accounting',
      recordId: branchId,
      branchId,
      actorUid: principal.uid,
      actorRole: role,
      createdAt: now,
      details: { bankClearingAccountId, feeIncomeAccountId: feeIncomeAccountId || null, mappedFeeHeads: Object.keys(feeHeadAccountMap), payrollMappingsConfigured: Object.values(payrollMappings).filter(Boolean).length },
    });

    // Retry a bounded batch. Remaining records stay visible in the exception queue
    // and can be retried by saving the mapping again.
    const pending = await db.collection('accounting_source_events')
      .where('branchId', '==', branchId)
      .where('postingStatus', '==', 'awaiting_mapping')
      .limit(200)
      .get();

    let posted = 0;
    let stillPending = 0;
    let failed = 0;
    for (const snap of pending.docs) {
      const event = snap.data() || {};
      if (event.sourceModule !== 'fee_collection' || !event.externalReference || !event.sourceRecordId) {
        stillPending += 1;
        continue;
      }
      try {
        const result = await recordVerifiedFeeAccountingEvent(db, {
          provider: String(event.provider || ''),
          paymentId: String(event.externalReference),
          receiptId: String(event.sourceRecordId),
          receiptNo: String(event.receiptNo || ''),
          branchId,
          studentId: String(event.studentId || ''),
          amount: Number(event.amount || 0),
          accountingDate: String(event.accountingDate || now.slice(0, 10)),
          items: Array.isArray(event.feeHeadAmounts) ? event.feeHeadAmounts : [],
          narration: String(event.narration || ''),
        });
        if (result.status === 'posted' || result.status === 'already_processed') posted += 1;
        else stillPending += 1;
      } catch (error) {
        failed += 1;
        console.error('[Accounting mapping retry]', snap.id, error);
      }
    }

    return NextResponse.json({
      success: true,
      branchId,
      mappingSaved: true,
      scanned: pending.size,
      postedOrAlreadyPosted: posted,
      stillPending,
      failed,
      message: 'Mapping saved. Verified fee events were retried where possible; unresolved events remain in the accounting exception queue.',
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[Accounting mappings] Failed to save mapping', error);
    return errorResponse('Could not save accounting mappings or retry pending events.', 500);
  }
}
