import { NextResponse } from 'next/server';
import { getAdminRequestContext, getRequestPrincipal } from '@/lib/api-auth';
import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { getAdminDb } from '@/lib/firebase-admin';
import { readBranchCashCustody } from '@/lib/cash-custody-register';
import {
  ENHANCED_FEE_REPORT_DEFINITIONS,
  generateReconciliationReport,
  type EnhancedFeeReportId,
  type FeeBankDepositInput,
  type FeeHandoverInput,
  type ReconciliationBankTxInput,
  type ReconciliationFilters,
  type ReconciliationJournalInput,
} from '@/lib/fee-receipt-reconciliation-engine';
import type {
  BankDetail,
  Branch,
  ClassFee,
  FeeStructure,
  OnlineFeePayment,
  Student,
  StudentReceipt,
} from '@/lib/types';

export const dynamic = 'force-dynamic';

const clean = (val: unknown, max = 200) => String(val ?? '').trim().slice(0, max);

const jsonError = (message: string, status = 400) =>
  NextResponse.json({ success: false, error: message }, { status });

const VALID_REPORT_IDS = new Set<EnhancedFeeReportId>(
  ENHANCED_FEE_REPORT_DEFINITIONS.map((d) => d.id)
);

function parseBoolParam(val: string | null, fallback: boolean): boolean {
  if (val === null || val === '') return fallback;
  return val === 'true' || val === '1' || val === 'yes';
}

export async function GET(request: Request) {
  // 1. Authenticate & enforce two-factor gate (read-only route must match mutation security)
  const adminCtx = await getAdminRequestContext(request);
  const principal = adminCtx ? null : await getRequestPrincipal(request);
  if (!adminCtx && !principal) {
    return jsonError('Authentication required.', 401);
  }
  if (principal && !(await hasCompletedAccountingTwoFactor(request, principal))) {
    return jsonError('Two-factor verification required.', 403);
  }

  const db = getAdminDb();
  if (!db) {
    return jsonError('Database unavailable.', 503);
  }

  const isCentralOversight = Boolean(
    adminCtx
      ? adminCtx.isSuperAdmin ||
        adminCtx.isAdmin ||
        adminCtx.isExecutive ||
        adminCtx.isAuditor ||
        adminCtx.isSecretaryEducation ||
        adminCtx.isAssistantDirector ||
        adminCtx.isHeadOffice ||
        adminCtx.isDeveloper
      : principal && (principal.isSuperAdmin || principal.isAdmin || principal.isExecutive)
  );

  const ownBranchId = clean(
    adminCtx
      ? adminCtx.profile?.branchId || adminCtx.profile?.branchCode || (adminCtx.isBranch ? adminCtx.uid : '')
      : principal?.branchId || principal?.profile?.branchId || principal?.profile?.branchCode || (principal?.isBranch ? principal.uid : '')
  );

  // Branch staff allowed only if they manage fees in their own branch
  if (!isCentralOversight && principal && !principal.isBranch) {
    const duties = principal.profile?.assignedDuties as any;
    const canManageFees = Boolean(
      principal.isStaff &&
      (Array.isArray(duties)
        ? duties.includes('canManageFees')
        : duties && typeof duties === 'object' && duties.canManageFees === true)
    );
    if (!canManageFees) {
      return jsonError('Fee reports permission required.', 403);
    }
  }

  const { searchParams } = new URL(request.url);
  const requestedReportId = clean(searchParams.get('reportId'), 80) as EnhancedFeeReportId;
  const reportId: EnhancedFeeReportId = VALID_REPORT_IDS.has(requestedReportId)
    ? requestedReportId
    : 'monthly-fee-receipt-register';

  const requestedBranchRaw = clean(searchParams.get('branchId'), 120);
  const isAllBranchesRequested = requestedBranchRaw.toUpperCase() === 'ALL' || requestedBranchRaw === 'central';

  if (!isCentralOversight) {
    if (!ownBranchId) {
      return jsonError('No assigned branch scope for user.', 403);
    }
    if (isAllBranchesRequested || (requestedBranchRaw && requestedBranchRaw !== ownBranchId)) {
      return jsonError('Cross-branch fee report access denied.', 403);
    }
  }

  const effectiveBranchId = isCentralOversight
    ? isAllBranchesRequested || !requestedBranchRaw
      ? 'ALL'
      : requestedBranchRaw
    : ownBranchId;

  const now = new Date();
  const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  const defaultSession = `${fyStartYear}-${fyStartYear + 1}`;

  const filters: ReconciliationFilters = {
    branchId: effectiveBranchId,
    session: clean(searchParams.get('session'), 30) || defaultSession,
    periodMode: (clean(searchParams.get('periodMode'), 20) || 'monthly') as any,
    month: clean(searchParams.get('month'), 30) || 'ALL',
    quarter: (clean(searchParams.get('quarter'), 10) || 'ALL') as any,
    startDate: clean(searchParams.get('startDate'), 15) || undefined,
    endDate: clean(searchParams.get('endDate'), 15) || undefined,
    dateBasis: (clean(searchParams.get('dateBasis'), 20) || 'collection') as any,
    viewMode: (clean(searchParams.get('viewMode'), 20) || 'combined') as any,
    classFilter: clean(searchParams.get('classFilter'), 60) || 'all',
    sectionFilter: clean(searchParams.get('sectionFilter'), 30) || 'all',
    studentSearch: clean(searchParams.get('studentSearch'), 100) || undefined,
    feeHeadFilter: clean(searchParams.get('feeHeadFilter'), 80) || 'all',
    paymentModeFilter: clean(searchParams.get('paymentModeFilter'), 60) || 'all',
    receiptNoStart: clean(searchParams.get('receiptNoStart'), 30) || undefined,
    receiptNoEnd: clean(searchParams.get('receiptNoEnd'), 30) || undefined,
    cashierFilter: clean(searchParams.get('cashierFilter'), 80) || 'all',
    custodianFilter: clean(searchParams.get('custodianFilter'), 80) || 'all',
    bankAccountFilter: clean(searchParams.get('bankAccountFilter'), 80) || 'all',
    depositStatusFilter: clean(searchParams.get('depositStatusFilter'), 40) || 'all',
    receiptStatusFilter: (clean(searchParams.get('receiptStatusFilter'), 30) || 'all') as any,
    hideZeroColumns: parseBoolParam(searchParams.get('hideZeroColumns'), false),
    includeStudentName: parseBoolParam(searchParams.get('includeStudentName'), true),
    includeClassSection: parseBoolParam(searchParams.get('includeClassSection'), true),
  };

  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const pageSize = Math.min(500, Math.max(10, Number(searchParams.get('pageSize') || 100)));

  try {
    const missingSources: string[] = [];
    const truncatedSources: string[] = [];

    const scopeQuery = async <T>(collectionName: string, maxDocs = 50000): Promise<T[]> => {
      try {
        const results: T[] = [];
        const batchSize = 2500;
        let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | null = null;
        while (results.length < maxDocs) {
          let q: FirebaseFirestore.Query = db.collection(collectionName).orderBy('__name__');
          if (effectiveBranchId !== 'ALL') {
            q = q.where('branchId', '==', effectiveBranchId);
          }
          if (lastDoc) {
            q = q.startAfter(lastDoc);
          }
          const snap = await q.limit(batchSize).get();
          if (snap.empty) break;
          for (const d of snap.docs) {
            results.push({ id: d.id, ...d.data() } as T);
          }
          lastDoc = snap.docs[snap.docs.length - 1];
          if (snap.docs.length < batchSize) break;
        }
        if (results.length >= maxDocs) {
          truncatedSources.push(collectionName);
        }
        return results;
      } catch (err) {
        console.warn(`[reconciliation-reports] source ${collectionName} failed:`, err);
        missingSources.push(collectionName);
        return [];
      }
    };

    const [
      branchesSnap,
      students,
      studentReceipts,
      classFees,
      feeStructures,
      onlinePayments,
      deposits,
      journals,
    ] = await Promise.all([
      db
        .collection('branches')
        .get()
        .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() } as Branch)))
        .catch(() => {
          missingSources.push('branches');
          return [] as Branch[];
        }),
      scopeQuery<Student>('students'),
      scopeQuery<StudentReceipt>('student_receipts'),
      scopeQuery<ClassFee>('class_fees'),
      scopeQuery<FeeStructure>('fee_structures'),
      scopeQuery<OnlineFeePayment>('online_fee_payments'),
      scopeQuery<FeeBankDepositInput>('cash_bank_deposits'),
      scopeQuery<ReconciliationJournalInput>('accounting_journal_entries'),
    ]);

    let handovers: FeeHandoverInput[] = [];
    let bankDetails: BankDetail[] = [];
    let bankTransactions: ReconciliationBankTxInput[] = [];

    if (effectiveBranchId !== 'ALL') {
      const [custodyHandovers, bDetails, bTxs] = await Promise.all([
        readBranchCashCustody(db, effectiveBranchId).catch(() => {
          missingSources.push('cash_custody');
          return [] as any[];
        }),
        db
          .collection('users')
          .doc(effectiveBranchId)
          .collection('bank_details')
          .get()
          .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() } as BankDetail)))
          .catch(() => {
            missingSources.push('bank_details');
            return [] as BankDetail[];
          }),
        db
          .collection('users')
          .doc(effectiveBranchId)
          .collection('bankStatementTransactions')
          .limit(5000)
          .get()
          .then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() } as ReconciliationBankTxInput)))
          .catch(() => {
            missingSources.push('bankStatementTransactions');
            return [] as ReconciliationBankTxInput[];
          }),
      ]);
      handovers = custodyHandovers as FeeHandoverInput[];
      bankDetails = bDetails;
      bankTransactions = bTxs;
    } else {
      const [handoversA, handoversB] = await Promise.all([
        scopeQuery<FeeHandoverInput>('cash_in_hand_handovers'),
        scopeQuery<FeeHandoverInput>('fee_cash_handovers'),
      ]);
      handovers = [...handoversA, ...handoversB];
      const allBranchIds = Array.from(
        new Set<string>([
          ...branchesSnap.map((b: any) => String(b.id || b.branchId || '')).filter(Boolean),
          ...studentReceipts.map((r: any) => String(r.branchId || '')).filter(Boolean),
        ])
      );
      const perBranchBankResults = await Promise.all(
        allBranchIds.map(async (bId) => {
          const [bDetails, bTxs] = await Promise.all([
            db
              .collection('users')
              .doc(bId)
              .collection('bank_details')
              .get()
              .then((s) => s.docs.map((d) => ({ id: d.id, branchId: bId, ...d.data() } as BankDetail)))
              .catch(() => [] as BankDetail[]),
            db
              .collection('users')
              .doc(bId)
              .collection('bankStatementTransactions')
              .limit(2000)
              .get()
              .then((s) => s.docs.map((d) => ({ id: d.id, branchId: bId, ...d.data() } as ReconciliationBankTxInput)))
              .catch(() => [] as ReconciliationBankTxInput[]),
          ]);
          return { bDetails, bTxs };
        })
      );
      bankDetails = perBranchBankResults.flatMap((r) => r.bDetails);
      bankTransactions = perBranchBankResults.flatMap((r) => r.bTxs);
    }

    const activeBranchObj =
      effectiveBranchId === 'ALL'
        ? null
        : branchesSnap.find(
            (b: any) =>
              b.id === effectiveBranchId ||
              b.branchId === effectiveBranchId ||
              b.branchCode === effectiveBranchId
          );
    const branchName =
      effectiveBranchId === 'ALL'
        ? 'All SGPC Institutions (Consolidated)'
        : activeBranchObj?.name || effectiveBranchId;

    const built = generateReconciliationReport(reportId, {
      students,
      studentReceipts,
      classFees,
      feeStructures,
      onlinePayments,
      handovers,
      deposits,
      bankDetails,
      bankTransactions,
      journals,
      branches: branchesSnap,
      branchName,
      branchId: effectiveBranchId,
      filters,
    });

    const totalRows = built.rows.length;
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * pageSize;
    const pagedRows = built.rows.slice(startIdx, startIdx + pageSize);
    const pagedReceiptIds = (built.rowReceiptIds || []).slice(startIdx, startIdx + pageSize);

    // For central Auditor / consolidated requests, also include per-branch financial summary
    let branchSummaries: Array<{
      branchId: string;
      branchName: string;
      uniqueReceipts: number;
      cancelledCount: number;
      cashCollected: number;
      onlineCollected: number;
      totalCollected: number;
      depositedTotal: number;
      cashInHandClosing: number;
      reconciliationVariance: number;
      exceptionCount: number;
    }> = [];

    if (effectiveBranchId === 'ALL' && isCentralOversight) {
      const branchIdsToSummarize = Array.from(
        new Set<string>([
          ...branchesSnap.map((b: any) => String(b.id || b.branchId || '')).filter(Boolean),
          ...studentReceipts.map((r: any) => String(r.branchId || '')).filter(Boolean),
        ])
      );
      branchSummaries = branchIdsToSummarize.map((bId) => {
        const bObj = branchesSnap.find((b: any) => b.id === bId || b.branchId === bId);
        const bReport = generateReconciliationReport('cash-online-reconciliation', {
          students: students.filter((s: any) => s.branchId === bId),
          studentReceipts: studentReceipts.filter((r: any) => r.branchId === bId),
          classFees: classFees.filter((c: any) => c.branchId === bId),
          feeStructures: feeStructures.filter((f: any) => f.branchId === bId),
          onlinePayments: onlinePayments.filter((o: any) => o.branchId === bId),
          handovers: handovers.filter((h: any) => h.branchId === bId),
          deposits: deposits.filter((d: any) => d.branchId === bId),
          journals: journals.filter((j: any) => j.branchId === bId),
          branchName: bObj?.name || bId,
          branchId: bId,
          filters: { ...filters, branchId: bId },
        });
        return {
          branchId: bId,
          branchName: bObj?.name || bId,
          uniqueReceipts: bReport.summaryBanner.uniqueReceipts,
          cancelledCount: bReport.summaryBanner.cancelledCount,
          cashCollected: bReport.summaryBanner.cashCollected,
          onlineCollected: bReport.summaryBanner.onlineCollected,
          totalCollected: bReport.summaryBanner.totalCollected,
          depositedTotal: bReport.summaryBanner.depositedTotal,
          cashInHandClosing: bReport.summaryBanner.cashInHandClosing,
          reconciliationVariance: bReport.summaryBanner.reconciliationVariance,
          exceptionCount: bReport.summaryBanner.exceptionCount,
        };
      });
    }

    return NextResponse.json(
      {
        success: true,
        readOnly: true,
        report: {
          ...built,
          rows: pagedRows,
          rowReceiptIds: pagedReceiptIds,
        },
        pagination: {
          page: safePage,
          pageSize,
          totalRows,
          totalPages,
        },
        branchSummaries,
        completeness: {
          complete: missingSources.length === 0 && truncatedSources.length === 0,
          certified: missingSources.length === 0 && truncatedSources.length === 0,
          missingSources,
          truncatedSources,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    console.error('[GET /api/fees/reconciliation-reports]', err);
    return jsonError((err instanceof Error ? err.message : String(err)) || 'Unable to generate reconciliation report.', 500);
  }
}
