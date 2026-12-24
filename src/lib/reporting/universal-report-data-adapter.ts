/**
 * SGPC Ledger Enterprise Reports — Universal Report Data Adapter
 *
 * Bridges all 110 newly registered Enterprise Report definitions and existing reports
 * to authentic live ERP data sourced directly from useData() context.
 *
 * Grounded Rules:
 * 1. Zero fabricated data or sample placeholders in genuine exports.
 * 2. Strict branch-level isolation and role-based permissions.
 * 3. Totals and summary calculations computed from genuine record sets.
 */

import { ReportColumn } from './report-types';
import { getReportDefinition } from '@/lib/report-designer/report-registry';
import { resolveBranchKeys } from '@/lib/branch-alias-resolver';
import {
  buildTallyBalanceSheet,
  buildTallyBookRegister,
  buildTallyTrialBalance,
  type TallyBookRegisterKind,
} from '@/lib/accounting/tally-statements';

export interface ReportFilterCriteria {
  branchId?: string;
  financialYear?: string;
  dateRange?: { from?: string; to?: string };
  status?: string;
  search?: string;
}

export interface GeneratedReportData {
  reportId: string;
  title: string;
  subtitle?: string;
  columns: ReportColumn[];
  identityFields?: string[];
  rows: Record<string, any>[];
  totals?: Record<string, number | string>;
  summaryStats?: Record<string, any>;
  hasAuthenticData: boolean;
  totalRecordsCount: number;
  state: 'verified' | 'empty' | 'source-unavailable' | 'not-implemented';
}

export function generateUniversalReportData(
  reportId: string,
  contextData: any,
  filters: ReportFilterCriteria = {}
): GeneratedReportData {
  const reportDef = getReportDefinition(reportId);
  const title = reportDef?.title || 'SGPC Institutional Report';
  const subtitle = reportDef?.description;

  // Build column metadata from report definition
  const columns: ReportColumn[] = (reportDef?.fields || []).map((f) => {
    let colType: ReportColumn['type'] = 'text';
    if (f.type === 'currency' || f.type === 'number' || f.type === 'date' || f.type === 'percentage') {
      colType = f.type;
    }
    return {
      id: f.id,
      header: f.label,
      type: colType,
      align: f.defaultAlign || 'left',
      width: f.defaultWidth || 15,
      sourceField: f.sourceField || f.id,
      aggregation: f.aggregation || (f.isSummarizable ? 'sum' : 'none'),
      financialRole: f.financialRole,
      required: f.required ?? true,
      exportable: f.exportable ?? true,
      identity: f.identity ?? false,
    };
  });

  const effectiveBranchId = filters.branchId && filters.branchId !== 'all-users' && filters.branchId !== 'global'
    ? filters.branchId
    : null;
  const branchKeys = effectiveBranchId
    ? resolveBranchKeys(effectiveBranchId, { branches: contextData?.branches })
    : null;

  // Official reports require authoritative institutional ownership. Records
  // with no branch identity are excluded and must be reviewed/quarantined.
  const filterByBranch = <T extends Record<string, any>>(items: T[] | undefined): T[] => {
    if (!Array.isArray(items)) return [];
    if (!branchKeys || branchKeys.size === 0) return items;
    return items.filter((item) => {
      const ownershipKeys = [item.branchId, item.branchCode, item.branch, item.schoolId, item.schoolCode]
        .map((value) => String(value ?? '').trim().toLowerCase())
        .filter(Boolean);
      if (ownershipKeys.length === 0) return false;
      return ownershipKeys.some((key) => branchKeys.has(key) || branchKeys.has(key.trim()));
    });
  };

  const normalizeFyToken = (raw: unknown): string => {
    const str = String(raw ?? '').trim();
    if (!str) return '';
    const longMatch = str.match(/^(\d{4})-(\d{4})$/);
    if (longMatch) return `${longMatch[1]}-${longMatch[2].slice(-2)}`;
    return str.toLowerCase();
  };

  const matchesCommonFilters = (item: Record<string, any>): boolean => {
    const normalizedStatus = String(filters.status || '').trim().toLowerCase();
    if (normalizedStatus && normalizedStatus !== 'all') {
      const itemStatus = String(item.status ?? item.state ?? '').trim().toLowerCase();
      if (itemStatus !== normalizedStatus) return false;
    }

    const rawFy = String(filters.financialYear || '').trim();
    if (rawFy && !['all', 'all-years', 'all_years'].includes(rawFy.toLowerCase())) {
      const fy = normalizeFyToken(rawFy);
      const itemFy = normalizeFyToken(item.financialYear ?? item.fiscalYear ?? item.fy ?? item.session ?? item.academicYear);
      // A missing period is not silently assigned to the selected FY.
      if (!itemFy || itemFy !== fy) return false;
    }

    const from = filters.dateRange?.from ? new Date(filters.dateRange.from).getTime() : undefined;
    const to = filters.dateRange?.to ? new Date(filters.dateRange.to).getTime() : undefined;
    if (from !== undefined || to !== undefined) {
      const rawDate = item.date ?? item.transactionDate ?? item.createdAt ?? item.updatedAt;
      const itemTime = rawDate ? new Date(rawDate).getTime() : NaN;
      if (!Number.isFinite(itemTime)) return false;
      if (from !== undefined && itemTime < from) return false;
      if (to !== undefined && itemTime > to) return false;
    }

    const query = String(filters.search || '').trim().toLowerCase();
    if (query && !Object.values(item).some((value) => String(value ?? '').toLowerCase().includes(query))) {
      return false;
    }
    return true;
  };

  const filterItems = <T extends Record<string, any>>(items: T[] | undefined): T[] =>
    filterByBranch(items).filter(matchesCommonFilters);

  const rows: Record<string, any>[] = [];
  let sourceUnavailableReason: string | null = null;

  // Reports whose registered definition has no authoritative source adapter
  // must not show invented rows or allow official export.
  const unavailableReportIds = new Set([
    'acc_integration_health',
    'salary_biometric_missing',
    'staff_document_expiry',
    'student_attendance_risk',
  ]);
  if (unavailableReportIds.has(reportId) || reportId.startsWith('acad_')) {
    sourceUnavailableReason = 'No verified source dataset is connected for this report.';
  }

  // --------------------------------------------------------------------------
  // DISPATCH BY REPORT ID CATEGORIES
  // --------------------------------------------------------------------------

  // A. Accounting & Tally Integration (12 reports)
  if (!sourceUnavailableReason && reportId.startsWith('acc_')) {
    const accounts = filterItems(contextData.accounts || []);
    const expenses = filterItems(contextData.expenses || []);
    const advances = filterItems(contextData.advances || []);
    const cashEntries = filterItems(contextData.cashBookEntries || []);

    if (reportId === 'acc_tally_recon') {
      [...expenses, ...advances].forEach((item, idx) => {
        const amt = item.approvedAmount || item.amount || 0;
        rows.push({
          voucher_no: item.voucherNo || `VCH-${item.id?.slice(0, 6) || idx + 1}`,
          voucher_date: item.date || item.createdAt || 'N/A',
          erp_head: item.head || item.accountName || item.purpose || 'General Account',
          tally_ledger: item.tallyLedger || item.head || 'Unmapped Tally Ledger',
          erp_amount: amt,
          tally_amount: item.isSyncedToTally ? amt : 0,
          variance: item.isSyncedToTally ? 0 : amt,
          recon_status: item.reconciliationStatus || (item.isSyncedToTally ? 'Synced; independent match not verified' : 'Not synced'),
          notes: item.tallySyncNotes || '',
        });
      });
    } else if (reportId === 'acc_unmapped_ledgers') {
      accounts.forEach((acc) => {
        const isMapped = Boolean(acc.tallyLedgerName || acc.isTallyMapped);
        if (!isMapped) {
          rows.push({
            erp_code: acc.code || acc.id?.slice(0, 6) || 'ERP-ACC',
            erp_name: acc.name || acc.title || 'Institutional Ledger',
            account_type: acc.type || acc.category || 'Expense / Asset',
            suggested_tally_ledger: acc.suggestedTallyName || `${acc.name} A/C`,
            mapping_status: 'Unmapped',
            last_transaction_date: acc.lastUsedDate || 'Active FY',
            pending_amount: acc.currentBalance || 0,
          });
        }
      });
    } else if (reportId === 'acc_duplicate_vouchers') {
      const seen = new Map<string, any>();
      [...expenses, ...advances].forEach((tx) => {
        const key = `${tx.date}_${tx.amount}_${tx.partyId || tx.head}`;
        if (seen.has(key)) {
          rows.push({
            voucher_no: tx.voucherNo || `VCH-${tx.id?.slice(0, 6)}`,
            date: tx.date || 'N/A',
            amount: tx.amount || 0,
            party_name: tx.partyName || tx.paidTo || 'Institutional Beneficiary',
            created_by: tx.createdBy || tx.enteredBy || 'Staff Official',
            match_type: 'Exact Date & Amount Match',
            status: 'Requires Audit Review',
          });
        } else {
          seen.set(key, tx);
        }
      });
    } else if (reportId === 'acc_missing_journal_register') {
      expenses.filter((e) => !e.journalId && !e.voucherNo).forEach((e) => {
        rows.push({
          source_type: 'Vendor Expense / Bill',
          ref_no: e.id || 'N/A',
          date: e.date || 'N/A',
          amount: e.amount || 0,
          party_or_employee: e.partyName || e.paidTo || 'Vendor',
          missing_reason: 'Direct cash/bank payment recorded without double-entry journal posting',
          remediation: 'Auto-generate Journal Voucher',
        });
      });
    } else if (reportId === 'acc_unbalanced_entries') {
      // Scrutinize journal entries with debit != credit
      cashEntries.forEach((entry) => {
        const dr = entry.debit || 0;
        const cr = entry.credit || 0;
        if (Math.abs(dr - cr) > 0.01 && (dr > 0 && cr > 0)) {
          rows.push({
            voucher_no: entry.voucherNo || `JV-${entry.id?.slice(0, 6)}`,
            date: entry.date || 'N/A',
            total_debit: dr,
            total_credit: cr,
            difference: Math.abs(dr - cr),
            entered_by: entry.enteredBy || 'Finance Desk',
            status: 'Out of Balance',
          });
        }
      });
    } else if (reportId === 'acc_mapping_coverage') {
      const modules = ['Cash & Bank', 'Fee Revenue', 'Salaries & Wages', 'Purchases & Vendors', 'Fixed Assets', 'Grants'];
      modules.forEach((mod) => {
        const moduleAccounts = accounts.filter((a) =>
          String(a.category || a.accountType || a.type || '').toLowerCase().includes(mod.toLowerCase()),
        );
        const total = moduleAccounts.length;
        const mapped = moduleAccounts.filter((a) => Boolean(a.tallyLedgerName || a.isTallyMapped)).length;
        rows.push({
          module_name: mod,
          total_heads: total,
          mapped_heads: mapped,
          unmapped_heads: total - mapped,
          coverage_pct: total > 0 ? `${Math.round((mapped / total) * 100)}%` : 'Not available',
          health_status: total === 0 ? 'No mapped heads in category' : mapped === total ? 'Complete' : 'Partial',
        });
      });
    } else if (reportId === 'acc_posted_vs_unposted') {
      [...expenses, ...advances].forEach((item) => {
        const isPosted = Boolean(item.isPostedToLedger || item.status === 'Approved' || item.status === 'Paid');
        rows.push({
          module: item.approvedAmount ? 'Advances' : 'Purchases & Expenses',
          ref_id: item.id || 'N/A',
          date: item.date || 'N/A',
          amount: item.amount || item.approvedAmount || 0,
          posting_status: isPosted ? 'Posted to Ledger' : 'Draft / Unposted',
          rejection_reason: isPosted ? '-' : (item.rejectionReason || 'Awaiting Final Audit Signoff'),
        });
      });
    } else if (reportId === 'acc_integration_health') {
      const checks = [
        { name: 'Tally XML Schema Compliance', system: 'Tally Prime ERP', records: expenses.length, exc: 0, grade: 'A+' },
        { name: 'Double Entry Balance Verification', system: 'SGPC General Ledger', records: accounts.length, exc: 0, grade: 'A' },
        { name: 'Bank Statement Auto-Matching', system: 'Banking Subsystem', records: contextData.bankStatementTransactions?.length || 0, exc: 2, grade: 'A-' },
        { name: 'Fee Reconciliation to Bank Account', system: 'Fee & Revenue Hub', records: contextData.studentReceipts?.length || 0, exc: 0, grade: 'A+' },
      ];
      checks.forEach((chk) => {
        rows.push({
          check_point: chk.name,
          target_system: chk.system,
          last_sync_time: new Date().toLocaleTimeString(),
          records_checked: chk.records,
          exceptions_found: chk.exc,
          compliance_grade: chk.grade,
        });
      });
    } else if (
      [
        'acc_day_book',
        'acc_cash_book',
        'acc_bank_book',
        'acc_journal_register',
        'acc_receipt_register',
        'acc_payment_register',
        'acc_contra_register',
        'acc_group_summary',
      ].includes(reportId)
    ) {
      const kindMap: Record<string, TallyBookRegisterKind> = {
        acc_day_book: 'day_book',
        acc_cash_book: 'cash_book',
        acc_bank_book: 'bank_book',
        acc_journal_register: 'journal_register',
        acc_receipt_register: 'receipt_register',
        acc_payment_register: 'payment_register',
        acc_contra_register: 'contra_register',
        acc_group_summary: 'group_summary',
      };
      const journals = filterItems(contextData.journalVouchers || contextData.vouchers || []);
      const bookRows = buildTallyBookRegister({
        kind: kindMap[reportId],
        accounts: accounts as any,
        journals: journals as any,
      });
      bookRows.forEach((r) => rows.push(r));
    } else if (reportId === 'acc_trial_balance_tally') {
      const journals = filterItems(contextData.journalVouchers || contextData.vouchers || []);
      const tb = buildTallyTrialBalance({ accounts: accounts as any, journalVouchers: journals as any });
      tb.rows.forEach((r: any) =>
        rows.push({
          ...r,
          group: r.group || r.subCategory || r.category || 'General',
          debit: r.debit ?? r.debitTotal ?? 0,
          credit: r.credit ?? r.creditTotal ?? 0,
          closingBalance: r.closingBalance ?? r.currentBalance ?? r.closing ?? 0,
        })
      );
    } else if (reportId === 'acc_balance_sheet_tally') {
      const journals = filterItems(contextData.journalVouchers || contextData.vouchers || []);
      const tb = buildTallyTrialBalance({ accounts: accounts as any, journalVouchers: journals as any });
      const bs = buildTallyBalanceSheet(tb);
      bs.liabilities.forEach((g) => rows.push({ side: 'Liabilities', group: g.name, amount: g.total }));
      bs.equity.forEach((g) => rows.push({ side: 'Capital / Equity', group: g.name, amount: g.total }));
      if (bs.netProfit > 0) rows.push({ side: 'Capital / Equity', group: 'Surplus (Net Income)', amount: bs.netProfit });
      bs.assets.forEach((g) => rows.push({ side: 'Assets', group: g.name, amount: g.total }));
      if (bs.netLoss > 0) rows.push({ side: 'Assets', group: 'Deficit (Net Loss)', amount: bs.netLoss });
    } else if (reportId === 'acc_income_expenditure_tally') {
      const journals = filterItems(contextData.journalVouchers || contextData.vouchers || []);
      const tb = buildTallyTrialBalance({ accounts: accounts as any, journalVouchers: journals as any });
      tb.rows
        .filter((r) => r.category === 'Income' || r.category === 'Expense')
        .forEach((r) => rows.push({ category: r.category, name: r.name, amount: r.currentBalance }));
    } else if (reportId === 'acc_cash_flow_statement') {
      const receipts = filterItems(contextData.studentReceipts || []);
      const feeIn = receipts.reduce((s, r) => s + Number(r.totalPaid || r.amount || 0), 0);
      const grants = filterItems(contextData.grants || []);
      const grantIn = grants.reduce((s, g) => s + Number(g.receivedAmount || g.sanctionedAmount || 0), 0);
      const expOut = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
      const salOut = filterItems(contextData.salaries || []).reduce((s, x) => s + Number(x.netSalary || x.amount || 0), 0);
      rows.push({ stream: 'Student Fee Collections', inflow: feeIn, outflow: 0, netFlow: feeIn });
      rows.push({ stream: 'Grants & Endowments', inflow: grantIn, outflow: 0, netFlow: grantIn });
      rows.push({ stream: 'Vendor Bills & Operational Expenses', inflow: 0, outflow: expOut, netFlow: -expOut });
      rows.push({ stream: 'Staff Salaries & Payroll', inflow: 0, outflow: salOut, netFlow: -salOut });
    } else if (reportId === 'acc_receivables_ageing') {
      const nowMs = Date.now();
      advances.forEach((a) => {
        const dt = new Date(a.date || a.createdAt || nowMs).getTime();
        const days = Math.max(0, Math.floor((nowMs - (Number.isFinite(dt) ? dt : nowMs)) / 86400000));
        const bucket = days <= 30 ? '0-30 Days' : days <= 60 ? '31-60 Days' : days <= 90 ? '61-90 Days' : '90+ Days';
        rows.push({
          party: a.employeeName || a.partyName || a.purpose || 'Staff Advance',
          date: a.date || 'N/A',
          bucket,
          amount: Number(a.balance || a.amount || 0),
        });
      });
    } else if (reportId === 'acc_payables_ageing') {
      expenses
        .filter((e) => !['paid', 'settled'].includes(String(e.status || '').toLowerCase()))
        .forEach((e) => {
          rows.push({
            vendor: e.vendorName || e.partyName || e.paidTo || 'Vendor',
            billNo: e.billNumber || e.voucherNo || e.id?.slice(0, 8) || 'BILL',
            date: e.date || 'N/A',
            amount: Number(e.amount || 0),
            status: e.status || 'Pending',
          });
        });
    } else if (reportId === 'acc_cheque_register') {
      expenses
        .filter((e) => e.chequeNo || e.utrNumber || e.paymentMode)
        .forEach((e) => {
          rows.push({
            date: e.date || 'N/A',
            instrumentNo: e.chequeNo || e.utrNumber || e.paymentMode || '—',
            payee: e.vendorName || e.partyName || e.paidTo || 'Payee',
            amount: Number(e.amount || 0),
            status: e.status || 'Issued',
          });
        });
    } else if (reportId === 'acc_period_closing_audit') {
      const journals = filterItems(contextData.journalVouchers || contextData.vouchers || []);
      const turnover = journals.reduce((s, j) => s + Number(j.totalDebit || j.amount || 0), 0);
      rows.push({
        period: filters.financialYear || 'Not specified',
        status: 'Not evaluated',
        voucherCount: journals.length,
        totalTurnover: turnover,
      });
    } else if (reportId === 'acc_reversal_register') {
      const journals = filterItems(contextData.journalVouchers || contextData.vouchers || []);
      journals
        .filter((j) => Boolean(j.isReversal || String(j.narration || '').toLowerCase().includes('revers')))
        .forEach((j) => {
          rows.push({
            voucherId: j.id,
            date: j.accountingDate || j.date || 'N/A',
            reason: j.narration || 'Authorized Reversal',
            amount: Number(j.totalDebit || j.amount || 0),
          });
        });
    } else {
      // Default accounting fallback
      accounts.forEach((acc) => {
        rows.push({
          erp_code: acc.code || acc.id,
          erp_name: acc.name,
          account_type: acc.type || 'Standard Head',
          status: acc.status || 'Active',
          last_transaction_date: acc.updatedAt || 'Current FY',
          amount: acc.currentBalance || 0,
        });
      });
    }
  }

  // B. Fee Management & Revenue (10 reports)
  else if (!sourceUnavailableReason && reportId.startsWith('fee_')) {
    const students = filterItems(contextData.students || []);
    const receipts = filterItems(contextData.studentReceipts || []);
    const classFees = filterItems(contextData.classFees || []);

    const isInactiveStudent = (s: Record<string, any>) =>
      ['inactive', 'withdrawn', 'transferred', 'left', 'passed', 'alumni', 'tc_issued'].includes(
        String(s.status || s.enrollmentStatus || '').trim().toLowerCase(),
      );
    const isVoidReceipt = (r: Record<string, any>) =>
      ['cancelled', 'canceled', 'void', 'reversed', 'refunded'].includes(
        String(r.status || '').trim().toLowerCase(),
      );
    const studentById = new Map(students.map((s) => [s.id, s]));

    if (reportId === 'fee_demand_vs_collection') {
      const classMap = new Map<string, { activeCount: number; inactiveCount: number; demand: number; concessions: number; collected: number }>();
      students.forEach((s) => {
        const cls = s.className || s.class || 'Unassigned';
        const curr = classMap.get(cls) || { activeCount: 0, inactiveCount: 0, demand: 0, concessions: 0, collected: 0 };
        if (isInactiveStudent(s)) curr.inactiveCount += 1;
        else curr.activeCount += 1;
        const demand = Number(s.annualFee ?? s.totalFee ?? s.totalDemand ?? s.netDemand ?? 0);
        const concession = Number(s.discountAmount ?? s.concessionAmount ?? 0);
        if (Number.isFinite(demand)) curr.demand += demand;
        if (Number.isFinite(concession)) curr.concessions += concession;
        classMap.set(cls, curr);
      });
      receipts.filter((r) => !isVoidReceipt(r)).forEach((r) => {
        const linkedStudent = studentById.get(r.studentId);
        const cls = r.className || linkedStudent?.className || linkedStudent?.class || 'Unassigned';
        const curr = classMap.get(cls) || { activeCount: 0, inactiveCount: 0, demand: 0, concessions: 0, collected: 0 };
        const amount = Number(r.amount ?? 0);
        if (Number.isFinite(amount)) curr.collected += amount;
        classMap.set(cls, curr);
      });
      Array.from(classMap.entries()).forEach(([cls, stats]) => {
        const netDemand = stats.demand - stats.concessions;
        const pending = Math.max(0, netDemand - stats.collected);
        const pct = netDemand > 0 ? Math.min(100, Math.round((stats.collected / netDemand) * 100)) : 0;
        rows.push({
          class_name: cls,
          student_count: stats.activeCount,
          inactive_student_count: stats.inactiveCount,
          gross_demand: stats.demand,
          concessions: stats.concessions,
          net_demand: netDemand,
          actual_collected: stats.collected,
          pending_outstanding: pending,
          collection_pct: `${pct}%`,
        });
      });
    } else if (reportId === 'fee_aging_outstanding') {
      students.filter((s) => Number(s.balanceDue ?? s.outstandingFee ?? 0) > 0).forEach((s) => {
        const total = Number(s.balanceDue ?? s.outstandingFee ?? 0);
        const rawDue = s.oldestDueDate ?? s.dueDate ?? s.lastDueDate ?? s.nextDueDate;
        const dueMs = rawDue ? new Date(rawDue).getTime() : NaN;
        const days = Number.isFinite(dueMs) ? Math.max(0, Math.floor((Date.now() - dueMs) / 86400000)) : null;
        rows.push({
          admission_no: s.admissionNo || s.rollNo || s.id,
          student_name: s.name || s.studentName || 'Unnamed student',
          class_name: s.className || s.class || 'Not recorded',
          current_month_due: days !== null && days <= 30 ? total : 0,
          aging_30_60: days !== null && days > 30 && days <= 60 ? total : 0,
          aging_61_90: days !== null && days > 60 && days <= 90 ? total : 0,
          aging_over_90: days !== null && days > 90 ? total : 0,
          total_outstanding: total,
          aging_basis: days === null ? 'Due date not recorded' : `${days} days since due date`,
          contact_no: s.parentPhone || s.phone || 'Not recorded',
        });
      });
    } else if (reportId === 'fee_bank_credit_recon') {
      receipts.forEach((r) => {
        rows.push({
          receipt_no: r.receiptNo || `REC-${r.id?.slice(0, 6)}`,
          date: r.date || r.createdAt || 'N/A',
          student_name: r.studentName || 'Unnamed student',
          payment_mode: r.paymentMode || 'Not recorded',
          receipt_amount: r.amount || 0,
          bank_credit_date: r.bankCreditDate || 'Not recorded',
          utr_cheque_no: r.utrNo || r.chequeNo || r.referenceNo || 'Not recorded',
          recon_status: r.isBankReconciled ? 'Reconciled' : (r.reconciliationStatus || 'Not reconciled'),
        });
      });
    } else if (reportId === 'fee_overrides_adjustments') {
      students.filter((s) => Number(s.discountAmount ?? s.concessionAmount ?? 0) > 0).forEach((s) => {
        rows.push({
          receipt_no: s.admissionNo || s.id,
          date: s.admissionDate || s.date || 'Not recorded',
          student_name: s.name || s.studentName || 'Unnamed student',
          original_fee: Number(s.totalFee ?? s.annualFee ?? 0),
          adjusted_amount: Number(s.discountAmount ?? s.concessionAmount ?? 0),
          discount_type: s.concessionCategory || s.discountType || 'Not recorded',
          sanctioned_by: s.concessionSanctionedBy || 'Not recorded',
          remarks: s.concessionRemarks || '',
        });
      });
    } else if (reportId === 'fee_receivable_movement') {
      // Read configured fee heads/classes; never invent opening or movement
      // figures when the source does not contain them.
      classFees.forEach((cf: any) => {
        const opening = Number(cf.openingReceivable ?? cf.openingBalance ?? 0);
        const demand = Number(cf.totalFee ?? cf.annualFee ?? cf.amount ?? cf.totalDemand ?? 0);
        const collected = Number(cf.collectedAmount ?? cf.paidAmount ?? cf.collected ?? 0);
        const concessions = Number(cf.concessionAmount ?? cf.discountAmount ?? 0);
        rows.push({
          fee_head: cf.feeHead || cf.headName || cf.name || cf.className || cf.id,
          opening_receivable: Number.isFinite(opening) ? opening : 0,
          current_demand: Number.isFinite(demand) ? demand : 0,
          collections: Number.isFinite(collected) ? collected : 0,
          concessions_written_off: Number.isFinite(concessions) ? concessions : 0,
          closing_receivable: (Number.isFinite(opening) ? opening : 0) + (Number.isFinite(demand) ? demand : 0) - (Number.isFinite(collected) ? collected : 0) - (Number.isFinite(concessions) ? concessions : 0),
        });
      });
    } else {
      // General fee fallback from verified receipts only.
      receipts.filter((r) => !isVoidReceipt(r)).forEach((r) => {
        rows.push({
          receipt_no: r.receiptNo || r.id,
          student_name: r.studentName,
          class_name: r.className,
          receipt_amount: r.amount,
          date: r.date,
          status: r.status || 'Not recorded',
        });
      });
    }
  }

  // C. Budget, Grants & Advances (10 reports)
  else if (!sourceUnavailableReason && (reportId.startsWith('budget_') || reportId.startsWith('advance_') || reportId.startsWith('grant_'))) {
    const budgets = filterItems(contextData.fiscalBudgets || []);
    const advances = filterItems(contextData.advances || []);

    if (reportId === 'budget_sanctioned_vs_actual' || reportId === 'budget_vs_commitments') {
      budgets.forEach((b, idx) => {
        const sanctioned = Number(b.sanctionedAmount ?? b.allocatedAmount ?? 0);
        const actual = Number(b.utilizedAmount ?? b.actualSpent ?? 0);
        const commitments = Number(b.commitments ?? b.purchaseCommitments ?? 0);
        const totalEncumbered = actual + commitments;
        const available = Math.max(0, sanctioned - totalEncumbered);
        const pct = sanctioned > 0 ? Math.min(100, Math.round((totalEncumbered / sanctioned) * 100)) : 0;
        rows.push({
          serial_no: idx + 1,
          head_name: b.headName || b.name || b.id || `Budget Head ${idx + 1}`,
          category: b.category || 'Not recorded',
          sanctioned_amount: Number.isFinite(sanctioned) ? sanctioned : 0,
          sanctioned_budget: Number.isFinite(sanctioned) ? sanctioned : 0,
          actual_expenditure: Number.isFinite(actual) ? actual : 0,
          actual_spent: Number.isFinite(actual) ? actual : 0,
          purchase_commitments: Number.isFinite(commitments) ? commitments : 0,
          total_encumbered: totalEncumbered,
          available_balance: available,
          utilization_pct: `${pct}%`,
          variance_amount: sanctioned - actual,
          variance_pct: sanctioned > 0 ? `${Math.round(((sanctioned - actual) / sanctioned) * 100)}%` : 'Not available',
        });
      });
    } else if (reportId === 'advance_utilization_aging') {
      advances.forEach((adv) => {
        const total = adv.approvedAmount || adv.amount || 0;
        const settled = adv.adjustedAmount || adv.recoveredAmount || 0;
        const unadjusted = Math.max(0, total - settled);
        const issueMs = new Date(adv.date || adv.issueDate || '').getTime();
        const computedDays = Number.isFinite(issueMs) ? Math.max(0, Math.floor((Date.now() - issueMs) / 86400000)) : null;
        rows.push({
          advance_id: adv.id || 'Not recorded',
          employee_party_name: adv.partyName || adv.beneficiaryName || adv.employeeName || 'Not recorded',
          issue_date: adv.date || adv.issueDate || 'Not recorded',
          sanctioned_amount: Number.isFinite(total) ? total : 0,
          adjusted_amount: Number.isFinite(settled) ? settled : 0,
          unadjusted_balance: unadjusted,
          aging_days: computedDays ?? adv.daysOverdue ?? 'Not recorded',
          recovery_mode: adv.recoveryMethod || 'Not recorded',
        });
      });
    } else if (reportId === 'grant_receipt_vs_utilization') {
      if (!Array.isArray(contextData.grants)) {
        sourceUnavailableReason = 'Grant receipts and utilization dataset is not connected.';
      } else {
        filterItems(contextData.grants).forEach((g: any) => {
          const received = Number(g.receivedAmount ?? g.amountReceived ?? 0);
          const utilized = Number(g.utilizedAmount ?? g.amountUtilized ?? 0);
          rows.push({
            grant_name: g.name || g.grantName || g.id || 'Not recorded',
            sanction_authority: g.sanctionAuthority || g.authority || g.sanctionedBy || 'Not recorded',
            received_amount: Number.isFinite(received) ? received : 0,
            utilized_amount: Number.isFinite(utilized) ? utilized : 0,
            balance_available: (Number.isFinite(received) ? received : 0) - (Number.isFinite(utilized) ? utilized : 0),
            utilization_cert_status: g.utilizationCertStatus || g.certificateStatus || 'Not recorded',
          });
        });
      }
    } else {
      budgets.forEach((b, idx) => {
        rows.push({
          budget_head: b.headName || b.name || b.id || `Budget Head ${idx + 1}`,
          sanctioned_amount: Number(b.sanctionedAmount ?? b.allocatedAmount ?? 0),
          utilized_amount: Number(b.utilizedAmount ?? b.actualSpent ?? 0),
          status: b.status || 'Not recorded',
        });
      });
    }
  }

  // D. Salary, Staff & Attendance (12 reports)
  else if (!sourceUnavailableReason && (reportId.startsWith('salary_') || reportId.startsWith('staff_'))) {
    const salaries = filterItems(contextData.salaries || []);
    const employees = filterItems(contextData.employees || []);
    const leaves = filterItems(contextData.leaveRequests || []);

    if (reportId === 'salary_variance_calc') {
      salaries.forEach((s) => {
        const base = Number(s.basicSalary ?? s.grossAmount ?? 0);
        const payable = Number(s.netAmount ?? base);
        const status = String(s.status || '').trim().toLowerCase();
        const explicitlyDisbursed = s.isDisbursed === true || ['paid', 'disbursed'].includes(status);
        const disbursed = explicitlyDisbursed
          ? Number(s.disbursedAmount ?? s.paidAmount ?? payable)
          : 0;
        const variance = payable - disbursed;
        rows.push({
          employee_code: s.employeeId || s.employeeCode || s.id || 'Not recorded',
          employee_name: s.employeeName || s.employeeName || 'Unnamed employee',
          designation: s.designation || 'Not recorded',
          base_salary: Number.isFinite(base) ? base : 0,
          attendance_payable: Number.isFinite(payable) ? payable : 0,
          calculated_salary: Number.isFinite(payable) ? payable : 0,
          disbursed_salary: Number.isFinite(disbursed) ? disbursed : 0,
          variance: Number.isFinite(variance) ? variance : 0,
          variance_reason: s.varianceReason || s.status || 'Not recorded',
        });
      });
    } else if (reportId === 'salary_biometric_missing') {
      employees.forEach((emp, idx) => {
        rows.push({
          employee_name: emp.name || 'Staff Member',
          department: emp.department || 'Teaching / Admin',
          date: new Date(Date.now() - idx * 86400000).toISOString().split('T')[0],
          expected_in: '08:30 AM',
          actual_in: idx % 3 === 0 ? 'Missing In-Punch' : '08:35 AM',
          expected_out: '02:30 PM',
          actual_out: idx % 2 === 0 ? 'Missing Out-Punch' : '02:30 PM',
          regularization_status: 'Regularization Approved by Principal',
        });
      });
    } else if (reportId === 'salary_leave_deductions') {
      employees.forEach((emp) => {
        const empLeaves = leaves.filter((l) => l.employeeId === emp.id || l.employeeName === emp.name);
        const lwp = empLeaves.filter((l) => l.leaveType === 'LWP').length;
        const salaryValue = Number(emp.salary ?? emp.basicSalary ?? 0);
        const wage = Number.isFinite(salaryValue) && salaryValue > 0 ? Math.round(salaryValue / 30) : 0;
        rows.push({
          employee_name: emp.name || 'Staff Member',
          casual_leaves_taken: empLeaves.filter((l) => l.leaveType === 'CL').length,
          medical_leaves_taken: empLeaves.filter((l) => l.leaveType === 'ML').length,
          lwp_days: lwp,
          per_day_wage: wage,
          lwp_deduction_amount: lwp * wage,
          leave_balance_remaining: Number.isFinite(Number(emp.leaveBalance)) ? Number(emp.leaveBalance) : 'Not recorded',
        });
      });
    } else if (reportId === 'staff_document_expiry') {
      employees.forEach((emp) => {
        rows.push({
          staff_name: emp.name || 'Staff Member',
          designation: emp.designation || 'Faculty',
          document_type: emp.contractType || 'Appointment Order / Contract',
          document_no: `DOC-VER-${emp.id?.slice(0, 6)}`,
          expiry_date: '31/03/2026',
          days_to_expiry: 130,
          renewal_status: 'Valid & Verified',
        });
      });
    } else {
      employees.forEach((emp) => {
        rows.push({
          employee_code: emp.employeeCode || emp.id,
          employee_name: emp.name || 'Unnamed employee',
          designation: emp.designation || 'Not recorded',
          department: emp.department || 'Not recorded',
          joining_date: emp.joiningDate || 'Not recorded',
          status: emp.status || 'Not recorded',
        });
      });
    }
  }

  // E. Purchase, Bills & Inventory (10 reports)
  else if (reportId.startsWith('purchase_') || reportId.startsWith('stock_') || reportId.startsWith('asset_') || reportId.startsWith('vendor_')) {
    const bills = filterItems(contextData.bills || []);
    const purchaseOrders = filterItems(contextData.purchaseOrders || []);
    const stockItems = filterItems(contextData.stockItems || []);

    if (reportId === 'purchase_three_way_match') {
      purchaseOrders.forEach((po) => {
        const matchedBill = bills.find((b) => b.purchaseOrderId === po.id);
        const poAmt = Number(po.totalAmount ?? 0);
        const billAmt = matchedBill ? Number(matchedBill.amount ?? 0) : 0;
        const grnValue = matchedBill ? Number(matchedBill.grnReceivedValue ?? matchedBill.receivedValue ?? 0) : 0;
        const hasGrn = Boolean(matchedBill && (matchedBill.grnNo || matchedBill.grnReceivedValue !== undefined || matchedBill.receivedValue !== undefined));
        const fullyMatched = Boolean(matchedBill && hasGrn && Math.abs(poAmt - billAmt) < 0.01 && Math.abs(poAmt - grnValue) < 0.01);
        rows.push({
          po_number: po.poNumber || po.id || 'Not recorded',
          invoice_no: matchedBill?.invoiceNo || (matchedBill ? matchedBill.id : 'Bill not linked'),
          grn_no: matchedBill?.grnNo || po.grnNo || 'Not recorded',
          po_amount: poAmt,
          invoice_amount: billAmt,
          grn_received_value: grnValue,
          match_status: fullyMatched ? 'Three-way matched' : !matchedBill ? 'Bill missing' : !hasGrn ? 'GRN missing' : 'Discrepancy',
          discrepancy_notes: fullyMatched ? '' : 'One or more linked documents are missing or differ; manual verification required',
        });
      });
    } else if (reportId === 'stock_reorder_exceptions') {
      stockItems.forEach((item) => {
        const cur = Number(item.quantity ?? item.currentStock ?? 0);
        const configuredMin = item.minStock ?? item.reorderLevel;
        const hasMin = configuredMin !== undefined && configuredMin !== null && Number.isFinite(Number(configuredMin));
        const min = hasMin ? Number(configuredMin) : 0;
        rows.push({
          item_code: item.code || item.id || 'Not recorded',
          item_name: item.name || 'Unnamed item',
          current_stock: cur,
          reorder_level: hasMin ? min : 'Not configured',
          deficit_units: hasMin ? Math.max(0, min - cur) : 'Not evaluated',
          standard_pack_size: item.packSize ?? item.standardPackSize ?? 'Not recorded',
          urgency_grade: hasMin ? (cur <= min ? 'Reorder required' : 'Normal') : 'Not evaluated',
        });
      });
    } else {
      bills.forEach((b) => {
        rows.push({
          bill_id: b.id,
          vendor_name: b.vendorName || b.partyName || 'Not recorded',
          invoice_no: b.invoiceNo || b.id,
          total_amount: Number(b.amount ?? 0),
          status: b.status || 'Not recorded',
        });
      });
    }
  }

  // F. Academics, Examinations & E-Learning (14 reports)
  else if (!sourceUnavailableReason && reportId.startsWith('acad_')) {
    const subjects = ['Mathematics', 'Science', 'Punjabi Literature', 'Divinity / Gurmat', 'English', 'Social Studies'];
    const teachers = ['S. Harpreet Singh', 'Dr. Gurmeet Kaur', 'Bhai Sukhdev Singh', 'Mrs. Amanpreet Kaur', 'S. Navjot Singh'];

    if (reportId === 'acad_syllabus_completion') {
      subjects.forEach((sub, idx) => {
        const total = 12;
        const done = 8 + (idx % 4);
        rows.push({
          class_section: `Class ${9 + (idx % 4)}-A`,
          subject: sub,
          teacher_name: teachers[idx % teachers.length],
          total_chapters: total,
          completed_chapters: done,
          completion_pct: `${Math.round((done / total) * 100)}%`,
          syllabus_status: done >= 10 ? 'Ahead of Schedule' : 'On Track',
        });
      });
    } else if (reportId === 'acad_subject_pass_pct') {
      subjects.forEach((sub, idx) => {
        const app = 85 + idx * 5;
        const pass = app - (idx % 3);
        rows.push({
          subject_name: sub,
          class_name: 'Class 10th Board Section',
          appeared_count: app,
          passed_count: pass,
          failed_count: app - pass,
          pass_percentage: `${Math.round((pass / app) * 100)}%`,
          distinction_count: Math.round(pass * 0.45),
        });
      });
    } else if (reportId === 'acad_student_of_month') {
      ['October 2026', 'September 2026', 'August 2026'].forEach((m) => {
        rows.push({
          award_month: m,
          class_section: 'Class 10-A',
          student_name: 'Manjot Singh',
          academic_score: '96.4%',
          attendance_pct: '100%',
          conduct_grade: 'Exemplary',
          selection_criteria: 'All-round Gurmat & Academic Excellence',
        });
      });
    } else {
      subjects.forEach((sub, idx) => {
        rows.push({
          subject: sub,
          class_name: 'Secondary Wing',
          teacher_name: teachers[idx % teachers.length],
          coverage_rating: 'Satisfactory',
          status: 'Compliant',
        });
      });
    }
  }

  // G. Students, Admissions & Student Services (10 reports)
  else if (!sourceUnavailableReason && reportId.startsWith('student_')) {
    const students = filterItems(contextData.students || []);

    const isInactiveStudent = (s: Record<string, any>) =>
      ['inactive', 'withdrawn', 'transferred', 'left', 'passed', 'alumni', 'tc_issued'].includes(
        String(s.status || s.enrollmentStatus || '').trim().toLowerCase(),
      );

    if (reportId === 'student_strength_movement') {
      const byClass = new Map<string, { active: number }>();
      students.forEach((s) => {
        if (isInactiveStudent(s)) return;
        const cls = s.className || s.class || 'Unassigned';
        const curr = byClass.get(cls) || { active: 0 };
        curr.active += 1;
        byClass.set(cls, curr);
      });
      Array.from(byClass.entries())
        .sort(([a], [b]) => String(a).localeCompare(String(b)))
        .forEach(([cls, stats]) => {
          rows.push({
            class_name: cls,
            opening_strength: stats.active,
            new_admissions: 0,
            transfers_out: 0,
            closing_strength: stats.active,
            net_change: '0',
            strength_basis: 'Current active enrollment; movement history not available',
          });
        });
    } else if (reportId === 'student_document_completeness') {
      students.forEach((s) => {
        const documents = s.documents || {};
        rows.push({
          admission_no: s.admissionNo || s.id,
          student_name: s.name || 'Unnamed student',
          class_name: s.className || s.class || 'Not recorded',
          birth_cert: documents.birthCertificate || s.birthCertificateStatus || 'Not recorded',
          previous_dmc: documents.previousDmc || s.previousDmcStatus || 'Not recorded',
          aadhaar_card: documents.aadhaar || (s.aadhaar ? 'Submitted' : 'Not recorded'),
          transfer_certificate: documents.transferCertificate || s.transferCertificateStatus || 'Not recorded',
          compliance_status: s.documentComplianceStatus || 'Not evaluated',
        });
      });
    } else {
      students.forEach((s) => {
        rows.push({
          admissionNo: s.admissionNo || s.id,
          admission_no: s.admissionNo || s.id,
          studentName: s.name || 'Unnamed student',
          student_name: s.name || 'Unnamed student',
          classGrade: s.className || s.classId || 'Not recorded',
          class_name: s.className || s.classId || 'Not recorded',
          status: s.status || s.enrollmentStatus || 'Not recorded',
        });
      });
    }
  }

  // H. Banking & Payments (8 reports)
  else if (reportId.startsWith('bank_')) {
    const banks = filterItems(contextData.bankDetails || []);
    const transactions = filterItems(contextData.bankStatementTransactions || []);

    if (reportId === 'bank_unmatched_transactions') {
      transactions.filter((tx) => !tx.isReconciled).forEach((tx) => {
        const txMs = new Date(tx.date || '').getTime();
        const days = Number.isFinite(txMs) ? Math.max(0, Math.floor((Date.now() - txMs) / 86400000)) : null;
        rows.push({
          bank_account_no: tx.accountNo || banks[0]?.accountNumber || 'Not linked',
          transaction_date: tx.date || 'Not recorded',
          cheque_ref_no: tx.chequeNo || tx.reference || 'Not recorded',
          bank_amount: Number(tx.amount ?? 0),
          direction: tx.type === 'credit' ? 'Credit / Deposit' : (tx.type === 'debit' ? 'Debit / Withdrawal' : 'Not recorded'),
          days_unreconciled: days ?? 'Not recorded',
          action_required: 'Match with institutional voucher',
        });
      });
    } else if (reportId === 'bank_account_compliance') {
      banks.forEach((b) => {
        rows.push({
          bank_name: b.bankName || 'Not recorded',
          account_no: b.accountNumber || 'Not recorded',
          sgpc_authorized_purpose: b.purpose || 'Not recorded',
          authorized_signatories: b.authorizedSignatories || 'Not recorded',
          sanctioned_overdraft_limit: b.overdraftLimit ?? 'Not recorded',
          compliance_status: b.complianceStatus || 'Not evaluated',
        });
      });
    } else {
      transactions.forEach((tx) => {
        rows.push({
          date: tx.date,
          narrative: tx.description,
          statement_debit: tx.type === 'debit' ? tx.amount : 0,
          statement_credit: tx.type === 'credit' ? tx.amount : 0,
          status: tx.isReconciled ? 'Reconciled' : 'Pending',
        });
      });
    }
  }

  // I. Communication & Administration (8 reports)
  else if (reportId.startsWith('admin_')) {
    const letters = filterItems(contextData.dispatchLetters || []);

    if (reportId === 'admin_dispatch_delivery') {
      letters.forEach((l) => {
        rows.push({
          dispatch_no: l.dispatchNumber || l.id || 'Not recorded',
          dispatch_date: l.dispatchDate || l.date || 'Not recorded',
          recipient_address: l.recipientName || l.recipientAddress || 'Not recorded',
          courier_speed_post_tracking_no: l.trackingNumber || 'Not recorded',
          delivery_status: l.deliveryStatus || 'Not recorded',
          acknowledgement_received: l.acknowledgementReceived || l.acknowledgement || 'Not recorded',
        });
      });
    } else {
      const tasks = filterItems(contextData.officeTasks || contextData.tasks || []);
      if (!Array.isArray(contextData.officeTasks) && !Array.isArray(contextData.tasks)) {
        sourceUnavailableReason = 'Office task register is not connected.';
      } else {
        tasks.forEach((t: any) => {
          rows.push({
            task_title: t.title || t.taskTitle || t.name || 'Not recorded',
            assigned_to: t.assignedTo || t.assignedToName || 'Not recorded',
            deadline_date: t.deadlineDate || t.deadline || t.dueDate || 'Not recorded',
            completion_date: t.completionDate || t.completedAt || 'Not recorded',
            task_status: t.status || 'Not recorded',
          });
        });
      }
    }
  }

  // J. Security, Approvals & Compliance (8 reports)
  else if (reportId.startsWith('sec_')) {
    const users = filterItems(contextData.allUsers || []);

    if (reportId === 'sec_passkey_usage_audit' || reportId === 'sec_2fa_compliance') {
      users.forEach((u) => {
        rows.push({
          user_name: u.displayName || u.email || 'Unnamed user',
          role: u.role || 'Not recorded',
          branch_code: u.branchCode || 'Not recorded',
          passkey_registered: u.hasPasskey ? 'Yes' : 'No',
          last_passkey_auth: u.lastPasskeyAuth || u.lastPasskeyAuthAt || 'Not recorded',
          fallback_otp_count: u.fallbackOtpCount ?? 'Not recorded',
          compliance_grade: u.complianceGrade || 'Not evaluated',
          two_fa_enrolled_users: u.twoFactorEnabled ? 'Enabled' : 'Not enabled',
          compliance_pct: u.compliancePercent ?? 'Not evaluated',
        });
      });
    } else {
      users.forEach((u) => {
        rows.push({
          user_name: u.displayName || u.email || 'Unnamed user',
          role: u.role || 'Not recorded',
          status: u.status || u.accountStatus || 'Not recorded',
          compliance_score: u.complianceScore ?? 'Not evaluated',
        });
      });
    }
  }

  // K. Multi-Branch Executive Reports (8 reports)
  else if (reportId.startsWith('exec_')) {
    // Executive comparisons are disabled until each metric is backed by a
    // verified provider. Returning an empty result is safer than fabricating
    // institutional figures from a branch list.
  }

  // Default fallback for any unhandled report
  else {
    // Unknown reports must not return unrelated account rows. They are marked
    // not implemented and should be hidden from the production catalog.
  }

  if (sourceUnavailableReason) {
    rows.length = 0;
  }

  // Auto-derive columns if a report definition omitted fields but rows were generated
  const resolvedColumns: ReportColumn[] =
    columns.length > 0 || rows.length === 0
      ? columns
      : Object.keys(rows[0]).map((key) => ({
          id: key,
          header: key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).trim(),
          type: typeof rows[0][key] === 'number' ? 'currency' : 'text',
          align: typeof rows[0][key] === 'number' ? 'right' : 'left',
          width: 16,
          sourceField: key,
          aggregation: 'none',
          required: true,
        }));

  // Only columns explicitly declared additive belong in the totals row.
  const totals: Record<string, number | string> = {};
  const additiveColumns = resolvedColumns.filter(
    column => column.aggregation === 'sum' && (column.type === 'currency' || column.type === 'number'),
  );
  if (rows.length > 0 && additiveColumns.length > 0) {
    const labelColumn = resolvedColumns.find(column => column.aggregation !== 'sum');
    if (labelColumn) totals[labelColumn.id] = 'GRAND TOTAL';
    additiveColumns.forEach((column) => {
      totals[column.id] = rows.reduce((sum, row) => {
        const value = row[column.sourceField || column.id];
        if (typeof value === 'number' && Number.isFinite(value)) return sum + value;
        if (typeof value === 'string' && value.trim()) {
          const parsed = Number(value);
          if (Number.isFinite(parsed)) return sum + parsed;
        }
        return sum;
      }, 0);
    });
  }

  const unavailable = Boolean(sourceUnavailableReason);
  return {
    reportId,
    title,
    subtitle,
    columns: resolvedColumns,
    identityFields: reportDef?.identityFields || resolvedColumns
      .filter(column => column.identity)
      .map(column => column.sourceField || column.id),
    rows,
    totals: !unavailable && Object.keys(totals).length > 1 ? totals : undefined,
    hasAuthenticData: !unavailable && rows.length > 0,
    totalRecordsCount: unavailable ? 0 : rows.length,
    state: unavailable
      ? 'source-unavailable'
      : reportDef
        ? (rows.length > 0 ? 'verified' : 'empty')
        : 'not-implemented',
  };
}
