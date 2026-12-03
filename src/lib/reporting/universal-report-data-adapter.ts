import { resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { getReportDefinition } from '@/lib/report-designer/report-registry';
import type {
  BankDetail, BankStatementTransaction, BankStatementUpload, BiometricData, Employee,
  PurchaseOrder, StaffDocument, StockCategory, StockItem,
} from '@/lib/types';
import type { ReportColumn } from './report-types';
import { canOpenProductionReport, resolveReportInstitutionScope, type ReportAccessContext } from './report-permission-engine';
import { formatInstitutionDate, getReportFinancialYearRange, parseReportRecordDate } from './report-record-period';
import { isUniversalReportId, UNIVERSAL_REPORT_PROVIDERS, type UniversalReportId } from './universal-report-providers';

export { UNIVERSAL_REPORT_PROVIDER_IDS } from './universal-report-providers';

export interface ReportFilterCriteria {
  branchId?: string;
  financialYear?: string;
  dateRange?: { from?: string; to?: string };
  status?: string;
  search?: string;
}

type ReportRow = Record<string, string | number | null | string[]>;

export interface GeneratedReportData {
  reportId: string;
  title: string;
  subtitle?: string;
  columns: ReportColumn[];
  rows: ReportRow[];
  totals?: Record<string, number | string>;
  summaryStats?: Record<string, unknown>;
  hasAuthenticData: boolean;
  totalRecordsCount: number;
  state: 'verified' | 'empty' | 'source-unavailable' | 'not-implemented';
  sourceRecordIds?: string[];
  warnings?: string[];
}

type SourceKey = (typeof UNIVERSAL_REPORT_PROVIDERS)[UniversalReportId]['dataKeys'][number];
type SourceState = 'loading' | 'ready' | 'error';
type ReportDataContext = ReportAccessContext & Partial<{
  bankDetails: BankDetail[];
  bankStatementTransactions: BankStatementTransaction[];
  bankStatementUploads: BankStatementUpload[];
  biometricData: BiometricData | null;
  reportBiometricRegisters: BiometricData[];
  branchRecordStatuses: Partial<Record<SourceKey, SourceState>>;
  employees: Employee[];
  purchaseOrders: PurchaseOrder[];
  staffDocuments: StaffDocument[];
  stockCategories: StockCategory[];
  stockItems: StockItem[];
}>;

const DAY_MS = 86_400_000;
const reportCollator = new Intl.Collator('en-IN', { numeric: true });
const normalizedText = (value: unknown) => String(value ?? '').trim().toLowerCase();
const validNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function colsForReport(reportId: UniversalReportId): ReportColumn[] {
  const excluded = reportId === 'stock_reorder_exceptions' ? ['estimatedRefillCost'] : [];
  return (getReportDefinition(reportId)?.fields || [])
    .filter((field) => field.defaultVisible && !excluded.includes(field.id))
    .map((field) => {
      const type = ['currency', 'number', 'date', 'percentage'].includes(field.type)
        ? field.type as ReportColumn['type'] : 'text';
      const labels: Record<string, string> = {
        poAmount: 'Order Estimate (₹)',
        billAmount: 'Invoice Items (₹)',
        receivedAmount: 'Received at Invoice Rates (₹)',
        mrnNumber: 'Goods Receipt #',
        regularizationStatus: 'Recorded Attendance Status',
      };
      return {
        id: field.id,
        header: labels[field.id] || field.label,
        type,
        width: field.defaultWidth,
        align: field.defaultAlign || 'left',
        aggregation: field.isSummarizable && reportId !== 'stock_reorder_exceptions' ? 'sum' : undefined,
      };
    });
}

export function generateUniversalReportData(
  reportId: string,
  contextData: ReportDataContext,
  filters: ReportFilterCriteria = {},
): GeneratedReportData {
  const definition = getReportDefinition(reportId);
  const result: GeneratedReportData = {
    reportId,
    title: definition?.title || 'SGPC Institutional Report',
    subtitle: definition?.description,
    columns: [],
    rows: [],
    hasAuthenticData: false,
    totalRecordsCount: 0,
    state: 'not-implemented',
  };
  if (!isUniversalReportId(reportId)) return result;

  const provider = UNIVERSAL_REPORT_PROVIDERS[reportId];
  const columns = colsForReport(reportId);
  const unavailable = (warning: string): GeneratedReportData => ({
    ...result, columns, state: 'source-unavailable', warnings: [warning],
  });
  if (!canOpenProductionReport({ id: reportId, registryId: reportId }, contextData)) {
    return unavailable('Your account does not have access to this report.');
  }
  const requestedBranchId = filters.branchId?.trim();
  const scope = resolveReportInstitutionScope(contextData, requestedBranchId);
  if (!requestedBranchId || !scope.allowed || !scope.branchId || ['all-users', 'global', 'all'].includes(normalizedText(requestedBranchId))) {
    return unavailable('Select one authorized institution before generating this report.');
  }
  const branchId = scope.branchId;
  for (const source of provider.dataKeys) {
    const status = contextData.branchRecordStatuses?.[source];
    if (status === 'loading') return unavailable('The report source is still loading. Try again once it is available.');
    if (status === 'error' || contextData[source] === undefined) {
      return unavailable('A required report source is unavailable. Retry after the source has loaded.');
    }
  }

  const period = provider.period === 'financial-year' && filters.financialYear
    ? getReportFinancialYearRange(filters.financialYear) : null;
  if (provider.period === 'financial-year' && !period) return unavailable('Select a valid April–March financial year.');
  const from = filters.dateRange?.from ? parseReportRecordDate(filters.dateRange.from) : null;
  const to = filters.dateRange?.to ? parseReportRecordDate(filters.dateRange.to) : null;
  if ((filters.dateRange?.from && !from) || (filters.dateRange?.to && !to) || (from && to && from > to)) {
    return unavailable('Select a valid report date range.');
  }
  if (provider.period === 'current' && (from || to)) {
    return unavailable('This report contains current records and does not support a historical date range.');
  }

  const warningCounts = new Map<string, number>();
  const warn = (message: string) => warningCounts.set(message, (warningCounts.get(message) || 0) + 1);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    warn('Connection unavailable. Cached source records may be incomplete');
  }
  const branchKeys = resolveBranchKeys(branchId, contextData);
  const belongsToInstitution = (id: unknown) => branchKeys.has(normalizedText(id));
  const owned = <T extends { id: string; branchId?: string }>(items?: T[]): T[] => {
    return (items || []).filter((item) => {
      if (!normalizedText(item.branchId)) {
        warn('Source records without a verified institution were excluded');
        return false;
      }
      return belongsToInstitution(item.branchId);
    });
  };
  const indexed = <T extends { id: string; branchId?: string }>(items?: T[]) => {
    const index = new Map<string, T>();
    const ambiguousIds = new Set<string>();
    for (const item of owned(items)) {
      if (index.has(item.id)) {
        index.delete(item.id);
        ambiguousIds.add(item.id);
        warn('Source records with ambiguous identifiers need review');
      } else if (!ambiguousIds.has(item.id)) {
        index.set(item.id, item);
      }
    }
    return index;
  };
  const filterDate = (value: unknown): string | null => {
    const date = parseReportRecordDate(value);
    if (!date) {
      warn('Source records without a usable report date were excluded');
      return null;
    }
    if ((period && (date < period.from || date > period.to)) || (from && date < from) || (to && date > to)) return null;
    return date;
  };

  const rows: ReportRow[] = [];
  const today = formatInstitutionDate();
  const recordId = (collection: string, id: string) => collection + '/' + id;
  const branchRecordId = (collection: string, id: string, owner: string) => 'users/' + owner + '/' + recordId(collection, id);
  const daysBetween = (later: string, earlier: string) => Math.floor((Date.parse(later) - Date.parse(earlier)) / DAY_MS);

  if (reportId === 'salary_biometric_missing') {
    const registers = contextData.reportBiometricRegisters?.filter((register) => belongsToInstitution(register.branchId));
    const source = registers ? (registers.length === 1 ? registers[0] : null) : contextData.biometricData;
    if (!source || !Array.isArray(source.data) || !belongsToInstitution(source.branchId)) {
      return unavailable('A branch-owned biometric register could not be loaded. Select the institution in Salary Attendance first.');
    }
    const employeeByCode = new Map<string, Employee | null>();
    for (const employee of owned(contextData.employees)) {
      const identifiers = new Set([employee.id, employee.biometricId, employee.employeeId, employee.staffId].map(normalizedText).filter(Boolean));
      for (const key of identifiers) employeeByCode.set(key, employeeByCode.has(key) ? null : employee);
    }
    for (const punch of source.data) {
      const date = filterDate(punch.date);
      if (!date) continue;
      const inTime = punch.inTime?.trim() || '';
      const outTime = punch.outTime?.trim() || '';
      if ((!inTime && !outTime) || (inTime && outTime && inTime !== outTime)) continue;
      const rawBiometricId = punch.sourceBiometricId || punch.employeeId;
      if (!rawBiometricId?.trim()) warn('Biometric exceptions without a recorded staff identifier need review');
      const employee = employeeByCode.get(normalizedText(punch.employeeId)) || employeeByCode.get(normalizedText(rawBiometricId));
      if (!employee) warn('Biometric exceptions without an unambiguous staff mapping need review');
      rows.push({
        punchDate: date,
        biometricId: rawBiometricId || null,
        employeeName: employee?.name || punch.name || null,
        department: employee?.department || null,
        inTime: inTime || null,
        outTime: outTime && outTime !== inTime ? outTime : null,
        missingType: !inTime ? 'Missing IN' : !outTime ? 'Missing OUT' : 'Single recorded punch',
        regularizationStatus: punch.status || null,
        _sourceRecordIds: [recordId('biometricData', source.branchId), ...(employee ? [recordId('employees', employee.id)] : [])],
      });
    }
  } else if (reportId === 'purchase_three_way_match') {
    const cents = (amount: number) => Math.round(amount * 100);
    for (const order of owned(contextData.purchaseOrders)) {
      if (order.status === 'Draft' || order.status?.startsWith('Rejected')) continue;
      const date = filterDate(order.createdAt);
      if (!date) continue;
      const ordered = order.items || [];
      const invoiced = order.purchaseDetails?.items || [];
      const received = order.storeDetails?.items || [];
      const orderIds = new Set(ordered.map((item) => item.id));
      const invoicesById = new Map(invoiced.map((item) => [item.poItemId, item]));
      const receiptsById = new Map(received.map((item) => [item.poItemId, item]));
      const nonnegative = (value: unknown): value is number => validNumber(value) && value >= 0;
      const completeOrder = ordered.length > 0 && orderIds.size === ordered.length &&
        ordered.every((item) => item.id && nonnegative(item.quantity) && nonnegative(item.estimatedAmount));
      const completeBill = Boolean(order.purchaseDetails?.billNumber) && invoiced.length > 0 &&
        invoicesById.size === invoiced.length &&
        invoiced.every((item) => item.poItemId && nonnegative(item.quantity) && nonnegative(item.rate));
      const completeReceipt = Boolean(order.storeDetails?.grnNumber) && received.length > 0 &&
        receiptsById.size === received.length &&
        received.every((item) => item.poItemId && nonnegative(item.receivedQuantity) && invoicesById.has(item.poItemId));
      const poCents = completeOrder ? ordered.reduce((sum, item) => sum + cents(item.estimatedAmount), 0) : null;
      const billCents = completeBill ? invoiced.reduce((sum, item) => sum + cents(item.quantity * item.rate), 0) : null;
      const grnCents = completeBill && completeReceipt ? received.reduce((sum, item) =>
        sum + cents(item.receivedQuantity * invoicesById.get(item.poItemId)!.rate), 0) : null;
      const quantitiesMatch = completeOrder && completeBill && completeReceipt &&
        ordered.length === invoiced.length && ordered.length === received.length &&
        ordered.every((item) => item.quantity === invoicesById.get(item.id)?.quantity &&
          item.quantity === receiptsById.get(item.id)?.receivedQuantity);
      const valuesMatch = poCents !== null && poCents === billCents && billCents === grnCents;
      const complete = completeOrder && completeBill && completeReceipt;
      if (!complete) warn('Purchase orders lack complete linked invoice or goods receipt evidence');
      rows.push({
        poNumber: order.id,
        billNumber: order.purchaseDetails?.billNumber || null,
        mrnNumber: order.storeDetails?.grnNumber || null,
        vendorName: order.purchaseDetails?.vendorName || order.branchTaxDetails?.vendorName || null,
        poAmount: poCents === null ? null : poCents / 100,
        billAmount: billCents === null ? null : billCents / 100,
        receivedAmount: grnCents === null ? null : grnCents / 100,
        variance: billCents === null || grnCents === null ? null : (billCents - grnCents) / 100,
        matchStatus: !complete ? 'Missing evidence' : quantitiesMatch && valuesMatch ? 'Quantities and recorded values agree' : 'Discrepancy',
        _sourceRecordIds: [recordId('purchase_orders', order.id)],
      });
    }
  } else if (reportId === 'bank_unmatched_transactions') {
    const accounts = indexed(contextData.bankDetails);
    const uploads = indexed(contextData.bankStatementUploads);
    for (const entry of owned(contextData.bankStatementTransactions)) {
      if (entry.isMatched === true || entry.isReconciled === true) continue;
      const date = filterDate(entry.transactionDate);
      if (!date) continue;
      if (entry.isMatched !== false && entry.isReconciled !== false) {
        warn('Bank entries without a recorded reconciliation state were excluded');
        continue;
      }
      const upload = uploads.get(entry.bankStatementUploadId);
      const accountId = entry.bankAccountId || upload?.bankAccountId;
      const account = accountId ? accounts.get(accountId) : undefined;
      const amountKnown = validNumber(entry.amount) && (entry.type === 'Deposit' || entry.type === 'Withdrawal');
      if (!amountKnown) warn('Bank exceptions without a recorded amount or direction need review');
      if (!upload) warn('Bank exceptions without a linked statement upload need review');
      if (!account) warn('Bank exceptions without a linked bank account need review');
      const suffix = account?.accountNumber?.slice(-4);
      rows.push({
        transactionDate: date,
        bankAccount: account ? [account.bankName, suffix ? '•••• ' + suffix : null].filter(Boolean).join(' ') : null,
        chequeUtrRef: entry.bankReferenceNumber || null,
        narration: entry.description || null,
        withdrawal: amountKnown ? (entry.type === 'Withdrawal' ? entry.amount : 0) : null,
        deposit: amountKnown ? (entry.type === 'Deposit' ? entry.amount : 0) : null,
        daysUnmatched: Math.max(0, daysBetween(today, date)),
        exceptionStatus: 'Unmatched',
        _sourceRecordIds: [
          branchRecordId('bankStatementTransactions', entry.id, entry.branchId || branchId),
          ...(upload ? [branchRecordId('bankStatementUploads', upload.id, upload.branchId)] : []),
          ...(account ? [branchRecordId('bank_details', account.id, account.branchId)] : []),
        ],
      });
    }
  } else if (reportId === 'stock_reorder_exceptions') {
    const categories = indexed(contextData.stockCategories);
    for (const item of owned(contextData.stockItems)) {
      if (!validNumber(item.quantity) || !validNumber(item.reorderLevel)) {
        warn('Stock records without a recorded balance or reorder level were excluded');
        continue;
      }
      if (item.quantity > item.reorderLevel) continue;
      const category = categories.get(item.categoryId);
      rows.push({
        itemCode: item.id,
        itemName: item.name,
        category: category?.name || null,
        currentQuantity: item.quantity,
        reorderLevel: item.reorderLevel,
        deficitQty: Math.max(0, item.reorderLevel - item.quantity),
        stockStatus: item.quantity < item.reorderLevel ? 'Below reorder level' : 'At reorder level',
        _sourceRecordIds: [
          branchRecordId('stock_items', item.id, item.branchId),
          ...(category ? [branchRecordId('stock_categories', category.id, category.branchId)] : []),
        ],
      });
    }
  } else if (reportId === 'staff_document_expiry') {
    const employees = indexed(contextData.employees);
    const expiryRow = (value: string, employee: Employee | undefined, document?: StaffDocument) => {
      const date = parseReportRecordDate(value);
      if (!date) {
        warn('Staff records with an invalid expiry date were excluded');
        return;
      }
      const remaining = daysBetween(date, today);
      rows.push({
        employeeCode: employee?.employeeId || employee?.empCode || null,
        employeeName: employee?.name || document?.staffName || null,
        designation: employee?.designation || document?.designation || null,
        documentType: document?.documentType || employee?.contractType || null,
        expiryDate: date,
        daysRemaining: remaining,
        urgency: remaining < 0 ? 'Expired' : remaining === 0 ? 'Expires today' : 'Upcoming',
        _sourceRecordIds: [
          ...(employee ? [recordId('employees', employee.id)] : []),
          ...(document ? [recordId('staff_documents', document.id)] : []),
        ],
      });
    };
    for (const employee of employees.values()) {
      const expiry = employee.contractEndDate || employee.endOfContractDate;
      if (expiry) expiryRow(expiry, employee);
    }
    for (const document of owned(contextData.staffDocuments)) {
      if (document.expiryDate) expiryRow(document.expiryDate, document.employeeId ? employees.get(document.employeeId) : undefined, document);
    }
  }

  const status = normalizedText(filters.status);
  const query = normalizedText(filters.search);
  const visibleRows = rows.filter((row) =>
    (!status || status === 'all' || ['status', 'matchStatus', 'exceptionStatus', 'stockStatus', 'urgency', 'regularizationStatus']
      .some((key) => normalizedText(row[key]) === status)) &&
    (!query || columns.some((column) => normalizedText(row[column.id]).includes(query))),
  );
  visibleRows.sort((a, b) => {
    for (const { id } of columns) {
      const difference = reportCollator.compare(String(a[id] ?? ''), String(b[id] ?? ''));
      if (difference) return difference;
    }
    return 0;
  });
  const sourceRecordIds = [...new Set(visibleRows.flatMap((row) => row._sourceRecordIds as string[]))];
  const warnings = [...warningCounts].map(([message, count]) => message + ' (' + count + ').');
  return {
    ...result,
    columns,
    rows: visibleRows,
    sourceRecordIds,
    warnings,
    hasAuthenticData: visibleRows.length > 0,
    totalRecordsCount: visibleRows.length,
    state: !visibleRows.length ? (warnings.length ? 'source-unavailable' : 'empty') : 'verified',
  };
}
