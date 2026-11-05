import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { validateAccountingSourceEvent } from '@/lib/accounting-integration';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director', 'head_office'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function deterministicEventId(seed: string): string {
  return `mj-${createHash('sha256').update(seed).digest('hex').slice(0, 24)}`;
}

export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);
  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Complete two-factor verification before creating an accounting journal.', 403);
  }

  const role = String(principal.role || '').toLowerCase();
  const isBranchRole = BRANCH_ROLES.includes(role);
  if (principal.isSuperAdmin || (!CENTRAL_ROLES.includes(role) && !isBranchRole)) {
    return jsonError('You do not have permission to create accounting journals.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Accounting database is unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError('Request body must be valid JSON.', 400);
  }

  const branchId = String(body.branchId || principal.branchId || principal.profile?.branchId || principal.profile?.branchCode || '').trim();
  if (isBranchRole && !branchId) {
    return jsonError('Branch context is required when creating accounting journals.', 403);
  }
  if (!isBranchRole && !branchId) {
    return jsonError('Branch ID is required to create an official journal.', 400);
  }

  const accountingDate = String(body.date || body.accountingDate || new Date().toISOString().slice(0, 10)).trim();
  if (!validDate(accountingDate)) {
    return jsonError('Accounting date must be a valid YYYY-MM-DD value.', 400);
  }

  const amount = Number(body.amount ?? body.totalAmount ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return jsonError('A positive journal amount is required.', 400);
  }

  const accountId = String(body.accountId || body.accountHeadId || body.accountHead || '').trim();
  if (!accountId || accountId.length > 180 || accountId.includes('/')) {
    return jsonError('A valid account ID is required to create the missing journal entry.', 400);
  }

  const importedId = String(body.importedId || body.referenceNo || body.sourceRecordId || '').trim();
  const sourceRecordId = String(body.sourceRecordId || importedId || `manual-journal-${Date.now()}`).trim();
  const narration = String(body.narration || body.reason || `Manual reconciliation journal created for ${sourceRecordId}`).trim().slice(0, 1000);

  const eventIdSeed = `${branchId}|${sourceRecordId}|${accountingDate}|${amount.toFixed(2)}|${accountId}`;
  const eventId = String(body.eventId || deterministicEventId(eventIdSeed)).trim();
  if (!eventId || eventId.length > 180 || eventId.includes('/')) {
    return jsonError('A valid accounting event ID is required.', 400);
  }

  const sourceRef = db.collection('accounting_source_events').doc(eventId);
  const journalRef = db.collection('accounting_journal_entries').doc(eventId);
  const auditRef = db.collection('audit_logs').doc();

  try {
    const result = await db.runTransaction(async (transaction) => {
      const [sourceSnapshot, journalSnapshot] = await Promise.all([
        transaction.get(sourceRef),
        transaction.get(journalRef),
      ]);

      if (sourceSnapshot.exists || journalSnapshot.exists) {
        const existing = sourceSnapshot.exists ? (sourceSnapshot.data() || {}) : (journalSnapshot.data() || {});
        return {
          status: 200,
          payload: {
            success: true,
            alreadyExists: true,
            journalEntryId: journalRef.id,
            sourceEventId: eventId,
            totalDebit: Number(existing.totalDebit || amount),
            totalCredit: Number(existing.totalCredit || amount),
          },
        };
      }

      const event = {
        id: eventId,
        eventId,
        sourceModule: 'manual_journal',
        sourceRecordId,
        branchId,
        accountingDate,
        amount,
        currency: 'INR',
        narration,
        status: 'approved',
        requiredApprovals: [],
        completedApprovals: ['admin', 'accounting'],
        auditReason: body.auditReason || 'Created during reconciliation to close a missing journal gap.',
        lines: [
          { lineNo: 1, accountId, debit: Number(amount.toFixed(2)), credit: 0, narration },
          { lineNo: 2, accountId, debit: 0, credit: Number(amount.toFixed(2)), narration },
        ],
      };

      const validation = validateAccountingSourceEvent(event, { lockedPeriods: [] });
      if (!validation.ok) {
        throw new Error(validation.error);
      }

      const now = new Date().toISOString();
      const journalPayload = {
        id: journalRef.id,
        eventId,
        sourceModule: 'manual_journal',
        sourceRecordId,
        branchId,
        accountingDate,
        currency: 'INR',
        narration,
        lines: event.lines,
        totalDebit: validation.totalDebit,
        totalCredit: validation.totalCredit,
        status: 'posted',
        postedBy: principal.uid,
        postedRole: principal.role,
        postedAt: now,
        createdAt: now,
        isPeriodAdjustment: false,
        idempotencyKey: eventId,
      };

      transaction.set(sourceRef, {
        ...event,
        postingStatus: 'posted',
        journalEntryId: journalRef.id,
        createdAt: now,
        updatedAt: now,
        postedAt: now,
        postedBy: principal.uid,
        postedRole: principal.role,
      });
      transaction.set(journalRef, journalPayload);
      transaction.set(auditRef, {
        action: 'MANUAL_JOURNAL_CREATED',
        module: 'accounting',
        recordId: sourceRecordId,
        accountingEventId: eventId,
        journalEntryId: journalRef.id,
        branchId,
        actorUid: principal.uid,
        actorRole: principal.role,
        createdAt: now,
        details: {
          importedId: importedId || null,
          accountId,
          amount,
          sourceType: body.sourceType || 'BANK_STATEMENT',
        },
      });

      return {
        status: 200,
        payload: {
          success: true,
          alreadyExists: false,
          journalEntryId: journalRef.id,
          sourceEventId: eventId,
          totalDebit: validation.totalDebit,
          totalCredit: validation.totalCredit,
        },
      };
    });

    return NextResponse.json(result.payload, {
      status: result.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('[Accounting manual journal] Failed to create journal', error);
    return jsonError(error instanceof Error ? error.message : 'Unable to create the missing journal entry.', 500);
  }
}
