import { NextResponse } from 'next/server';
import { getRequestPrincipal } from '@/lib/api-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { ACCOUNTING_SOURCE_MODULES } from '@/lib/accounting-integration';

export const dynamic = 'force-dynamic';

const jsonError = (error: string, status: number) =>
  NextResponse.json({ success: false, error }, { status });

const CENTRAL_ROLES = ['admin', 'auditor', 'executive', 'secretary_education', 'assistant_director'];
const BRANCH_ROLES = ['branch', 'branch_manager', 'principal'];

export interface ModuleAutomationSetting {
  moduleId: string;
  moduleName: string;
  status: 'enabled' | 'disabled' | 'shadow_mode';
  sourceAdapterHealth: 'healthy' | 'warning' | 'disconnected';
  mappingStatus: 'mapped' | 'partially_mapped' | 'unmapped';
  lastRunAt: string | null;
  nextRunAt: string | null;
  retryPolicy: 'auto_3_retries' | 'manual_only' | 'quarantine_on_error';
  approvalRequired: boolean;
  branchScope: string;
  updatedBy?: string;
  updatedAt?: string;
}

const DEFAULT_MODULE_SETTINGS: Omit<ModuleAutomationSetting, 'moduleId' | 'moduleName'> = {
  status: 'disabled',
  sourceAdapterHealth: 'healthy',
  mappingStatus: 'mapped',
  lastRunAt: null,
  nextRunAt: null,
  retryPolicy: 'auto_3_retries',
  approvalRequired: true,
  branchScope: 'all',
};

const MODULE_DISPLAY_NAMES: Record<string, string> = {
  fee_collection: 'Fee Counter Day-Close & Online Ingress',
  other_income: 'Other Income & Gurdwara Offerings',
  grant_receipt: 'Grants & Endowments Recognition',
  expense_booking: 'Operational Expense Vouchers',
  vendor_bill: 'Vendor Bill Recognition (Liabilities)',
  bill_payment: 'Vendor Bill Settlement (Disbursements)',
  payroll_accrual: 'Staff Payroll Accrual (EPF/ESI)',
  payroll_disbursement: 'Salary Bank Disbursement',
  advance_disbursement: 'Staff Advance Sanction & Issue',
  advance_recovery: 'Staff Advance Settlement Against Bills',
  purchase_payment: 'Purchase Commitments & Payments',
  inventory_asset_recognition: 'Fixed Assets Capitalization',
  bank_transfer: 'Inter-Account Bank Transfers (Contra)',
  cash_bank_deposit: 'Counter Cash Fee -> Bank Deposit',
  bank_charge: 'Bank Charges & Gateway Fees',
  bank_adjustment: 'Bank Reconciliations & BRS Adjustments',
  tally_import: 'Tally Prime 1:1 XML Reconciliations',
  manual_journal: 'Audited Manual Adjustment Journals',
};

/**
 * GET /api/accounting/automation
 * Returns current module automation statuses, metrics, and health indicators.
 */
export async function GET(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const role = String(principal.role || '').toLowerCase();
  const isBranch = BRANCH_ROLES.includes(role);
  const isCentral = CENTRAL_ROLES.includes(role);
  if (!isBranch && !isCentral) return jsonError('Unauthorized to view accounting automation.', 403);

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  const { searchParams } = new URL(request.url);
  const branchId = isBranch ? (principal.branchId || principal.profile?.branchId || '') : (searchParams.get('branchId') || 'all');

  try {
    // 1. Fetch saved settings
    const settingsSnap = await db.collection('accounting_automation_settings').get();
    const savedSettingsMap = new Map<string, any>();
    settingsSnap.docs.forEach((doc) => {
      savedSettingsMap.set(doc.id, doc.data());
    });

    // 2. Fetch real counts for metrics
    let eventsQuery: any = db.collection('accounting_source_events');
    let journalsQuery: any = db.collection('accounting_journal_entries');
    let exceptionsQuery: any = db.collection('accounting_posting_exceptions');

    if (branchId && branchId !== 'all') {
      eventsQuery = eventsQuery.where('branchId', '==', branchId);
      journalsQuery = journalsQuery.where('branchId', '==', branchId);
      exceptionsQuery = exceptionsQuery.where('branchId', '==', branchId);
    }

    const [eventsSnap, journalsSnap, exceptionsSnap] = await Promise.all([
      eventsQuery.get(),
      journalsQuery.get(),
      exceptionsQuery.get(),
    ]);

    const totalEvents = eventsSnap.size;
    const postedJournals = journalsSnap.size;
    const openExceptions = exceptionsSnap.docs.filter((d: any) => d.data().status === 'open').length;

    // Calculate auto-posting success rate
    const autoPostedEligible = eventsSnap.docs.filter((d: any) => d.data().postingStatus === 'posted').length;
    const successRate = totalEvents > 0 ? Number(((autoPostedEligible / totalEvents) * 100).toFixed(1)) : 100;

    // Compose module statuses
    const modules: ModuleAutomationSetting[] = ACCOUNTING_SOURCE_MODULES.map((modId) => {
      const saved = savedSettingsMap.get(`${branchId}_${modId}`) || savedSettingsMap.get(`all_${modId}`) || {};
      return {
        moduleId: modId,
        moduleName: MODULE_DISPLAY_NAMES[modId] || modId,
        status: saved.status || DEFAULT_MODULE_SETTINGS.status,
        sourceAdapterHealth: saved.sourceAdapterHealth || DEFAULT_MODULE_SETTINGS.sourceAdapterHealth,
        mappingStatus: saved.mappingStatus || DEFAULT_MODULE_SETTINGS.mappingStatus,
        lastRunAt: saved.lastRunAt || null,
        nextRunAt: saved.nextRunAt || null,
        retryPolicy: saved.retryPolicy || DEFAULT_MODULE_SETTINGS.retryPolicy,
        approvalRequired: saved.approvalRequired ?? DEFAULT_MODULE_SETTINGS.approvalRequired,
        branchScope: branchId,
        updatedBy: saved.updatedBy,
        updatedAt: saved.updatedAt,
      };
    });

    return NextResponse.json({
      success: true,
      metrics: {
        totalReceivedEvents: totalEvents,
        postedJournalsCount: postedJournals,
        openExceptionsCount: openExceptions,
        autoPostedSuccessRate: successRate,
        unmatchedBankDeposits: 0,
        tallyUnlinkedCount: 0,
      },
      modules,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: unknown) {
    console.error('[Accounting Automation GET] Failed to fetch settings', err);
    return jsonError('Failed to fetch accounting automation metrics.', 500);
  }
}

/**
 * POST /api/accounting/automation
 * Update module switch ('enabled', 'disabled', 'shadow_mode') or trigger dry-run.
 */
export async function POST(request: Request) {
  const principal = await getRequestPrincipal(request);
  if (!principal) return jsonError('Authentication required.', 401);

  const role = String(principal.role || '').toLowerCase();
  if (principal.isSuperAdmin || !CENTRAL_ROLES.includes(role)) {
    return jsonError('Only authorized central finance roles can configure accounting automation.', 403);
  }

  if (!(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Two-factor verification required for automation settings.', 403);
  }

  const db = getAdminDb();
  if (!db) return jsonError('Database unavailable.', 503);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return jsonError('Invalid JSON body.', 400);
  }

  const action = String(body.action || '').trim();

  // 1. UPDATE MODULE SETTING
  if (action === 'set_module_status') {
    const { moduleId, branchScope = 'all', status, retryPolicy, approvalRequired } = body;
    if (!moduleId || !status) return jsonError('moduleId and status are required.', 400);
    if (!['enabled', 'disabled', 'shadow_mode'].includes(status)) {
      return jsonError("Status must be 'enabled', 'disabled', or 'shadow_mode'.", 400);
    }

    const docId = `${branchScope}_${moduleId}`;
    const settingRef = db.collection('accounting_automation_settings').doc(docId);
    const now = new Date().toISOString();

    await settingRef.set({
      moduleId,
      branchScope,
      status,
      retryPolicy: retryPolicy || 'auto_3_retries',
      approvalRequired: approvalRequired ?? true,
      updatedBy: String(principal.profile?.displayName || principal.authEmail || principal.uid),
      updatedAt: now,
    }, { merge: true });

    return NextResponse.json({
      success: true,
      message: `Module ${moduleId} automation status set to ${status}.`,
    });
  }

  // 2. TRIGGER DRY-RUN (Zero writes)
  if (action === 'dry_run') {
    const { moduleId, branchId = 'all' } = body;
    let query: any = db.collection('accounting_source_events').where('postingStatus', '==', 'pending');
    if (moduleId && moduleId !== 'all') query = query.where('sourceModule', '==', moduleId);
    if (branchId && branchId !== 'all') query = query.where('branchId', '==', branchId);

    const pendingSnap = await query.limit(25).get();
    const candidateEvents = pendingSnap.docs.map((d: any) => ({
      id: d.id,
      ...d.data(),
    }));

    return NextResponse.json({
      success: true,
      dryRunResult: {
        timestamp: new Date().toISOString(),
        evaluatedCandidatesCount: candidateEvents.length,
        eligibleToPostCount: candidateEvents.filter((c: any) => !c.exception).length,
        blockedByExceptionCount: candidateEvents.filter((c: any) => Boolean(c.exception)).length,
        candidateSummary: candidateEvents.map((c: any) => ({
          id: c.id,
          sourceModule: c.sourceModule,
          accountingDate: c.accountingDate,
          amount: c.amount,
          narration: c.narration,
          isReady: !c.exception,
          blockerReason: c.exception || null,
        })),
      },
    });
  }

  return jsonError(`Unknown action '${action}'.`, 400);
}
