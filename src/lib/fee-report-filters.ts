import type { FeeReportCategory } from './fee-reports-dataset';
import { formatLocalDateKey } from './fee-counter-receipt-summary';
import { isFeeMoneyColumn, toFeeNumber } from './fee-report-totals';

export type ReportFilterControlKey =
  | 'search'
  | 'class'
  | 'section'
  | 'month'
  | 'year'
  | 'dateRange'
  | 'mode'
  | 'status'
  | 'delveUnpaid'
  | 'feeHead'
  | 'feeStructure'
  | 'route'
  | 'busStop'
  | 'concession'
  | 'concessionType'
  | 'recoveryBand'
  | 'dueSeverity'
  | 'channelFocus'
  | 'transportPresence'
  | 'reversedBy'
  | 'pendingFocusMonth'
  | 'dailyFocus'
  | 'feeComponent'
  | 'amountRange'
  | 'columnFilter';

export interface FeeReportFilterSpec {
  profileTitle: string;
  profileSubtitle: string;
  searchPlaceholder: string;
  amountLabel: string;
  dateLabel?: string;
  domainGroup: 'Overview & Summary' | 'Collection & Receipts' | 'Dues & Arrears' | 'Concessions, Fleet & Audits';
  controls: ReportFilterControlKey[];
}

export interface FeeReportFilterState {
  searchQuery: string;
  classFilter: string;
  sectionFilter: string;
  startDate: string;
  endDate: string;
  monthFilter: string;
  yearFilter: string;
  modeFilter: string;
  statusFilter: string;
  feeHeadFilter: string;
  feeStructureFilter: string;
  routeFilter: string;
  busStopFilter: string;
  concessionFilter: string;
  concessionTypeFilter: string;
  recoveryBandFilter: string;
  dueSeverityFilter: string;
  channelFocusFilter: string;
  transportPresenceFilter: string;
  reversedByFilter: string;
  pendingFocusMonthFilter: string;
  dailyFocusFilter: string;
  feeComponentFilter: string;
  selectedColumnFilter: string;
  columnSearchQuery: string;
  minAmount: string;
  maxAmount: string;
}

export const INITIAL_FEE_REPORT_FILTER_STATE: FeeReportFilterState = {
  searchQuery: '',
  classFilter: 'all',
  sectionFilter: 'all',
  startDate: '',
  endDate: '',
  monthFilter: 'all',
  yearFilter: 'all',
  modeFilter: 'all',
  statusFilter: 'all',
  feeHeadFilter: 'all',
  feeStructureFilter: 'all',
  routeFilter: 'all',
  busStopFilter: 'all',
  concessionFilter: 'all',
  concessionTypeFilter: 'all',
  recoveryBandFilter: 'all',
  dueSeverityFilter: 'all',
  channelFocusFilter: 'all',
  transportPresenceFilter: 'all',
  reversedByFilter: 'all',
  pendingFocusMonthFilter: 'all',
  dailyFocusFilter: 'all',
  feeComponentFilter: 'all',
  selectedColumnFilter: 'all',
  columnSearchQuery: '',
  minAmount: '',
  maxAmount: '',
};

/**
 * Tailored filter specification for every existing fee report.
 * Each report exposes only the dimensions that exist in its schema and audit workflow.
 */
export const FEE_REPORT_FILTER_SPECS: Record<FeeReportCategory | 'custom', FeeReportFilterSpec> = {
  'classwise-summary': {
    profileTitle: 'Class Recovery Matrix Filters',
    profileSubtitle: 'Slice class-wise performance by class, section, recovery band, or balance threshold.',
    searchPlaceholder: 'Search class or section...',
    amountLabel: 'Balance / Expected ₹',
    domainGroup: 'Overview & Summary',
    controls: ['search', 'class', 'section', 'recoveryBand', 'amountRange'],
  },
  'sgpc-session-2024-25': {
    profileTitle: 'Student Structure Register Filters',
    profileSubtitle: 'Filter roster by class, assigned fee structure, payment mode, or latest receipt date.',
    searchPlaceholder: 'Search student, adm no, parent, rec no...',
    amountLabel: 'Balance / Demand ₹',
    dateLabel: 'Latest Receipt Date',
    domainGroup: 'Overview & Summary',
    controls: ['search', 'class', 'section', 'feeStructure', 'mode', 'dateRange', 'amountRange'],
  },
  'student-register': {
    profileTitle: 'Student Structure Register Filters',
    profileSubtitle: 'Filter roster by class, assigned fee structure, payment mode, or latest receipt date.',
    searchPlaceholder: 'Search student, adm no, parent, rec no...',
    amountLabel: 'Balance / Demand ₹',
    dateLabel: 'Latest Receipt Date',
    domainGroup: 'Overview & Summary',
    controls: ['search', 'class', 'section', 'feeStructure', 'mode', 'dateRange', 'amountRange'],
  },
  'paid-unpaid': {
    profileTitle: 'Defaulter & Clearance Filters',
    profileSubtitle: 'Isolate PAID, PARTIAL, or UNPAID students for demand notice escalation.',
    searchPlaceholder: 'Search student, adm no, mobile...',
    amountLabel: 'Dues Balance ₹',
    domainGroup: 'Dues & Arrears',
    controls: ['search', 'class', 'section', 'status', 'delveUnpaid', 'amountRange'],
  },
  'headwise-collection': {
    profileTitle: 'Revenue Head Filters',
    profileSubtitle: 'Filter income heads by particular name, recovery bracket, or pending balance.',
    searchPlaceholder: 'Search fee head...',
    amountLabel: 'Collected / Demand ₹',
    domainGroup: 'Overview & Summary',
    controls: ['search', 'feeHead', 'recoveryBand', 'amountRange'],
  },
  'discount-register': {
    profileTitle: 'Policy Concession Audit Filters',
    profileSubtitle: 'Audit exemptions by policy name, Percentage vs Fixed type, class, or waiver value.',
    searchPlaceholder: 'Search student, adm no, concession...',
    amountLabel: 'Approved Concession ₹',
    domainGroup: 'Concessions, Fleet & Audits',
    controls: ['search', 'class', 'section', 'concession', 'concessionType', 'amountRange'],
  },
  'cheque-list': {
    profileTitle: 'Cheque & DD Clearance Filters',
    profileSubtitle: 'Trace cheque/draft receipts by deposit date, month, receipt/cheque number, or value.',
    searchPlaceholder: 'Search receipt no, cheque no, student...',
    amountLabel: 'Cheque Amount ₹',
    dateLabel: 'Cheque Date Range',
    domainGroup: 'Collection & Receipts',
    controls: ['search', 'dateRange', 'month', 'year', 'amountRange'],
  },
  'transport-audit': {
    profileTitle: 'Fleet Route & Stop Filters',
    profileSubtitle: 'Filter bus passengers by vehicle route, boarding stop, class, or transport fare.',
    searchPlaceholder: 'Search student, adm no, route, stop...',
    amountLabel: 'Annual / Monthly Fare ₹',
    domainGroup: 'Concessions, Fleet & Audits',
    controls: ['search', 'class', 'section', 'route', 'busStop', 'amountRange'],
  },
  'fee-due': {
    profileTitle: 'Student Arrears Escalation Filters',
    profileSubtitle: 'Target high-arrear accounts by recovery severity bracket, class, or due threshold.',
    searchPlaceholder: 'Search student, roll no, adm no, parent, mobile...',
    amountLabel: 'Due Amount ₹',
    domainGroup: 'Dues & Arrears',
    controls: ['search', 'class', 'section', 'dueSeverity', 'amountRange'],
  },
  'monthly-collection': {
    profileTitle: 'Fiscal Month Treasury Filters',
    profileSubtitle: 'Inspect fiscal months by collection channel dominance, active months, or monthly total.',
    searchPlaceholder: 'Search month...',
    amountLabel: 'Monthly Collection ₹',
    domainGroup: 'Collection & Receipts',
    controls: ['month', 'channelFocus', 'amountRange'],
  },
  'fee-activity': {
    profileTitle: 'Student Fee Setup & Audit Filters',
    profileSubtitle: 'Inspect assigned fee structure, concession status, and transport enrollment setup.',
    searchPlaceholder: 'Search student, adm no, structure...',
    amountLabel: 'Monthly Fare ₹',
    domainGroup: 'Concessions, Fleet & Audits',
    controls: ['search', 'class', 'section', 'feeStructure', 'concession', 'transportPresence'],
  },
  'reverse-fee': {
    profileTitle: 'Cancellation & Reversal Audit Filters',
    profileSubtitle: 'Review cancelled/reversed receipts by reversing authority, reversal date, class, or amount.',
    searchPlaceholder: 'Search receipt no, adm no, student, authority...',
    amountLabel: 'Reversed Amount ₹',
    dateLabel: 'Reversal Date Range',
    domainGroup: 'Concessions, Fleet & Audits',
    controls: ['search', 'class', 'section', 'reversedBy', 'dateRange', 'month', 'amountRange'],
  },
  'monthly-pending': {
    profileTitle: 'Class-Month Pending Matrix Filters',
    profileSubtitle: 'Focus on a specific fiscal month with pending arrears or filter by class and total balance.',
    searchPlaceholder: 'Search class...',
    amountLabel: 'Total Pending ₹',
    domainGroup: 'Dues & Arrears',
    controls: ['class', 'pendingFocusMonth', 'amountRange'],
  },
  'daily-collection': {
    profileTitle: 'Daily Collection Pivot Filters',
    profileSubtitle: 'Slice daily totals by calendar range, active collection head, or payment channel.',
    searchPlaceholder: 'Search date...',
    amountLabel: 'Daily Total ₹',
    dateLabel: 'Collection Date Range',
    domainGroup: 'Collection & Receipts',
    controls: ['dateRange', 'month', 'year', 'dailyFocus', 'amountRange'],
  },
  'fee-collection-audit': {
    profileTitle: 'Session Collection Register Filters',
    profileSubtitle: 'Audit itemized transactions by payment mode, included fee head, class, or date range.',
    searchPlaceholder: 'Search rec no, adm no, student, father...',
    amountLabel: 'Receipt Total ₹',
    dateLabel: 'Transaction Date Range',
    domainGroup: 'Collection & Receipts',
    controls: ['search', 'class', 'section', 'mode', 'feeComponent', 'dateRange', 'month', 'amountRange'],
  },
  'receipt-report': {
    profileTitle: 'Counter Receipt Ledger Filters',
    profileSubtitle: 'Search receipts by number, payment mode, status, fee head, or date window.',
    searchPlaceholder: 'Search rec no, student, adm no, period...',
    amountLabel: 'Receipt Amount ₹',
    dateLabel: 'Receipt Date Range',
    domainGroup: 'Collection & Receipts',
    controls: ['search', 'class', 'section', 'mode', 'status', 'dateRange', 'month', 'year', 'amountRange'],
  },
  'custom': {
    profileTitle: 'Uploaded Spreadsheet Filters',
    profileSubtitle: 'Search any column, filter by value, or restrict numeric ranges.',
    searchPlaceholder: 'Search across spreadsheet...',
    amountLabel: 'Amount ₹',
    dateLabel: 'Date Range',
    domainGroup: 'Overview & Summary',
    controls: ['search', 'columnFilter', 'dateRange', 'amountRange'],
  },
};

export function getFeeReportFilterSpec(reportId: FeeReportCategory | 'custom', isUploaded = false): FeeReportFilterSpec {
  if (isUploaded || reportId === 'custom') return FEE_REPORT_FILTER_SPECS.custom;
  return FEE_REPORT_FILTER_SPECS[reportId] || FEE_REPORT_FILTER_SPECS.custom;
}

export function parseReportRowDate(row: (string | number)[]): Date | null {
  for (const cell of row) {
    if (typeof cell === 'string') {
      const s = cell.trim();
      const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
      if (dmy) {
        const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
        if (!Number.isNaN(d.getTime())) return d;
      }
      const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
      if (ymd) {
        const d = new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
        if (!Number.isNaN(d.getTime())) return d;
      }
    }
  }
  return null;
}

function findColumnIndex(headers: string[], pattern: RegExp): number {
  return headers.findIndex((h) => pattern.test(String(h || '')));
}

function getRecoveryPercentFromRow(headers: string[], row: (string | number)[]): number | null {
  const pctIdx = findColumnIndex(headers, /recovery\s*rate|percentage|%/i);
  if (pctIdx >= 0) {
    const raw = String(row[pctIdx] ?? '').trim();
    if (!raw || raw === '—' || raw === '-') return null;
    const val = toFeeNumber(raw);
    if (Number.isFinite(val)) return val;
  }
  const expIdx = findColumnIndex(headers, /expected|demand|configured\s*demand/i);
  const colIdx = findColumnIndex(headers, /collected|paid|receipts/i);
  if (expIdx >= 0 && colIdx >= 0) {
    const exp = toFeeNumber(row[expIdx]);
    const col = toFeeNumber(row[colIdx]);
    if (exp > 0) return Math.round((col / exp) * 100);
  }
  return null;
}

export function applyFeeReportFilters(
  reportId: FeeReportCategory | 'custom',
  headers: string[],
  rows: (string | number)[][],
  filters: FeeReportFilterState,
  isUploaded = false
): (string | number)[][] {
  const spec = getFeeReportFilterSpec(reportId, isUploaded);
  const has = (key: ReportFilterControlKey) => spec.controls.includes(key);
  let result = [...rows];

  if (has('search') && filters.searchQuery.trim()) {
    const q = filters.searchQuery.toLowerCase().trim();
    result = result.filter((r) => r.some((cell) => String(cell || '').toLowerCase().includes(q)));
  }

  if (has('class') && filters.classFilter !== 'all') {
    const q = filters.classFilter.toLowerCase().trim();
    const classCol = findColumnIndex(headers, /^class(\s*&\s*sec(tion)?)?$/i);
    result = result.filter((r) => {
      if (classCol >= 0) {
        const value = String(r[classCol] || '').toLowerCase();
        return /^\d{1,2}$/.test(q) ? new RegExp('(?:^|[^0-9])' + q + '(?:$|[^0-9])').test(value) : value.includes(q);
      }
      return r.some((cell) => String(cell || '').toLowerCase().includes(q));
    });
  }

  if (has('section') && filters.sectionFilter !== 'all') {
    const sec = filters.sectionFilter.toLowerCase().trim();
    const secCol = findColumnIndex(headers, /^section$/i);
    const classSecCol = findColumnIndex(headers, /class\s*&\s*sec/i);
    result = result.filter((r) => {
      if (secCol >= 0) {
        return String(r[secCol] || '').toLowerCase().trim() === sec;
      }
      if (classSecCol >= 0) {
        const c = String(r[classSecCol] || '').toLowerCase().trim();
        return c === sec || c.endsWith(` ${sec}`) || c.includes(`-${sec}`) || c.split(/\s+/).includes(sec);
      }
      return r.some((cell) => {
        const c = String(cell || '').toLowerCase().trim();
        return c === sec || c.includes(` ${sec}`) || c.includes(`-${sec}`) || c.endsWith(sec);
      });
    });
  }

  if (has('dateRange') && (filters.startDate || filters.endDate)) {
    const startTs = filters.startDate ? new Date(`${filters.startDate}T00:00:00`).getTime() : null;
    const endTs = filters.endDate ? new Date(`${filters.endDate}T23:59:59.999`).getTime() : null;
    result = result.filter((r) => {
      const rowDate = parseReportRowDate(r);
      if (!rowDate) return false;
      const t = rowDate.getTime();
      if (startTs !== null && t < startTs) return false;
      if (endTs !== null && t > endTs) return false;
      return true;
    });
  }

  if (has('month') && filters.monthFilter !== 'all') {
    const monthLower = filters.monthFilter.toLowerCase();
    const monthNames = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
    const targetIdx = monthNames.indexOf(monthLower);
    result = result.filter((r) => {
      const rowDate = parseReportRowDate(r);
      if (rowDate && targetIdx !== -1 && rowDate.getMonth() === targetIdx) return true;
      return r.some((cell) => String(cell || '').toLowerCase().includes(monthLower));
    });
  }

  if (has('year') && filters.yearFilter !== 'all') {
    result = result.filter((r) => {
      const rowDate = parseReportRowDate(r);
      if (rowDate && String(rowDate.getFullYear()) === filters.yearFilter) return true;
      return r.some((cell) => String(cell || '').includes(filters.yearFilter));
    });
  }

  if (has('mode') && filters.modeFilter !== 'all') {
    const q = filters.modeFilter.toLowerCase();
    const modeCol = findColumnIndex(headers, /^(payment\s*)?mode$/i);
    result = result.filter((r) => {
      if (modeCol >= 0) return String(r[modeCol] || '').toLowerCase().includes(q);
      return r.some((cell) => String(cell || '').toLowerCase().includes(q));
    });
  }

  if (has('status') && filters.statusFilter !== 'all') {
    const q = filters.statusFilter.toLowerCase();
    const statusCol = findColumnIndex(headers, /^(audit\s*)?status$/i);
    result = result.filter((r) => {
      if (statusCol >= 0) return String(r[statusCol] || '').toLowerCase().trim() === q;
      return r.some((cell) => String(cell || '').toLowerCase().trim() === q);
    });
  }

  if (has('feeHead') && filters.feeHeadFilter !== 'all') {
    const headCol = findColumnIndex(headers, /fee.?head|particular|component|category/i);
    if (headCol >= 0) {
      result = result.filter((r) => String(r[headCol] || '').toLowerCase() === filters.feeHeadFilter.toLowerCase());
    }
  }

  if (has('feeStructure') && filters.feeStructureFilter !== 'all') {
    const structCol = findColumnIndex(headers, /fee\s*structure/i);
    if (structCol >= 0) {
      result = result.filter((r) => String(r[structCol] || '').toLowerCase() === filters.feeStructureFilter.toLowerCase());
    }
  }

  if (has('route') && filters.routeFilter !== 'all') {
    const q = filters.routeFilter.toLowerCase();
    const routeCol = findColumnIndex(headers, /route|bus|van/i);
    if (routeCol >= 0) {
      result = result.filter((r) => String(r[routeCol] || '').toLowerCase().includes(q));
    }
  }

  if (has('busStop') && filters.busStopFilter !== 'all') {
    const q = filters.busStopFilter.toLowerCase();
    const stopCol = findColumnIndex(headers, /bus\s*stop|stop/i);
    if (stopCol >= 0) {
      result = result.filter((r) => String(r[stopCol] || '').toLowerCase() === q);
    }
  }

  if (has('concession') && filters.concessionFilter !== 'all') {
    const q = filters.concessionFilter.toLowerCase();
    const concCol = findColumnIndex(headers, /concession\s*name|discount\s*\/\s*concession|concession|discount/i);
    if (concCol >= 0) {
      result = result.filter((r) => String(r[concCol] || '').toLowerCase().includes(q));
    }
  }

  if (has('concessionType') && filters.concessionTypeFilter !== 'all') {
    const q = filters.concessionTypeFilter.toLowerCase();
    const typeCol = findColumnIndex(headers, /^type$/i);
    if (typeCol >= 0) {
      result = result.filter((r) => String(r[typeCol] || '').toLowerCase().includes(q));
    }
  }

  if (has('recoveryBand') && filters.recoveryBandFilter !== 'all') {
    result = result.filter((r) => {
      const pct = getRecoveryPercentFromRow(headers, r);
      if (filters.recoveryBandFilter === 'critical') return pct !== null && pct < 50;
      if (filters.recoveryBandFilter === 'moderate') return pct !== null && pct >= 50 && pct < 80;
      if (filters.recoveryBandFilter === 'healthy') return pct !== null && pct >= 80;
      if (filters.recoveryBandFilter === 'uncollected') return pct !== null && pct === 0;
      return true;
    });
  }

  if (has('dueSeverity') && filters.dueSeverityFilter !== 'all') {
    const dueCol = findColumnIndex(headers, /due\s*amount/i);
    result = result.filter((r) => {
      const due = dueCol >= 0 ? toFeeNumber(r[dueCol]) : 0;
      const pct = getRecoveryPercentFromRow(headers, r) ?? 0;
      if (filters.dueSeverityFilter === 'only_dues') return due > 0;
      if (filters.dueSeverityFilter === 'zero_paid') return due > 0 && pct === 0;
      if (filters.dueSeverityFilter === 'under_50') return due > 0 && pct < 50;
      if (filters.dueSeverityFilter === 'cleared') return due === 0;
      return true;
    });
  }

  if (has('channelFocus') && filters.channelFocusFilter !== 'all') {
    const cashCol = findColumnIndex(headers, /^cash/i);
    const bankCol = findColumnIndex(headers, /online\s*\/\s*bank/i);
    const totalCol = findColumnIndex(headers, /total\s*collection/i);
    result = result.filter((r) => {
      const cash = cashCol >= 0 ? toFeeNumber(r[cashCol]) : 0;
      const bank = bankCol >= 0 ? toFeeNumber(r[bankCol]) : 0;
      const total = totalCol >= 0 ? toFeeNumber(r[totalCol]) : cash + bank;
      if (filters.channelFocusFilter === 'active_months') return total > 0;
      if (filters.channelFocusFilter === 'cash_heavy') return cash > 0 && cash >= bank;
      if (filters.channelFocusFilter === 'digital_heavy') return bank > 0 && bank > cash;
      return true;
    });
  }

  if (has('transportPresence') && filters.transportPresenceFilter !== 'all') {
    const trCol = findColumnIndex(headers, /transport\s*route/i);
    if (trCol >= 0) {
      result = result.filter((r) => {
        const val = String(r[trCol] || '').toLowerCase();
        const isSelf = val.includes('self') || val.includes('none') || val === '—' || val === '';
        return filters.transportPresenceFilter === 'enrolled' ? !isSelf : isSelf;
      });
    }
  }

  if (has('reversedBy') && filters.reversedByFilter !== 'all') {
    const revCol = findColumnIndex(headers, /reverse\s*by/i);
    if (revCol >= 0) {
      result = result.filter((r) => String(r[revCol] || '').toLowerCase() === filters.reversedByFilter.toLowerCase());
    }
  }

  if (has('pendingFocusMonth') && filters.pendingFocusMonthFilter !== 'all') {
    const mCol = headers.findIndex((h) => h.toLowerCase().includes(filters.pendingFocusMonthFilter.toLowerCase()));
    if (mCol >= 0) {
      result = result.filter((r) => toFeeNumber(r[mCol]) > 0);
    }
  }

  if (has('dailyFocus') && filters.dailyFocusFilter !== 'all') {
    const mapCol: Record<string, RegExp> = {
      tuition: /tuition/i,
      annual: /annual/i,
      transport: /transport/i,
      fine: /fine/i,
      cash: /^cash/i,
      upi: /upi\s*\/\s*online/i,
      cheque: /^cheque/i,
      neft: /neft\s*\/\s*bank/i,
    };
    const pattern = mapCol[filters.dailyFocusFilter];
    if (pattern) {
      const idx = findColumnIndex(headers, pattern);
      if (idx >= 0) {
        result = result.filter((r) => toFeeNumber(r[idx]) > 0);
      }
    }
  }

  if (has('feeComponent') && filters.feeComponentFilter !== 'all') {
    const mapCol: Record<string, RegExp> = {
      tuition: /tuition/i,
      annual: /annual/i,
      transport: /transport/i,
      fine: /fine/i,
      discount: /discount/i,
    };
    const pattern = mapCol[filters.feeComponentFilter];
    if (pattern) {
      const idx = findColumnIndex(headers, pattern);
      if (idx >= 0) {
        result = result.filter((r) => toFeeNumber(r[idx]) > 0);
      }
    }
  }

  if (has('columnFilter') && filters.selectedColumnFilter !== 'all' && filters.columnSearchQuery.trim()) {
    const colIdx = Number(filters.selectedColumnFilter);
    if (!Number.isNaN(colIdx) && colIdx >= 0 && colIdx < headers.length) {
      const q = filters.columnSearchQuery.toLowerCase().trim();
      result = result.filter((r) => String(r[colIdx] ?? '').toLowerCase().includes(q));
    }
  }

  if (has('amountRange') && (filters.minAmount || filters.maxAmount)) {
    const dueCol = findColumnIndex(headers, /dues\s*balance|due\s*amount|balance\s*amount|outstanding/i);
    const amountCol = dueCol >= 0 ? dueCol : findColumnIndex(headers, /approved\s*concession|total\s*pending|total\s*collection|reversed|amount|collected|paid|demand|total/i);
    if (amountCol >= 0) {
      const min = filters.minAmount ? Number(filters.minAmount) : null;
      const max = filters.maxAmount ? Number(filters.maxAmount) : null;
      result = result.filter((r) => {
        const val = toFeeNumber(r[amountCol]);
        if (min !== null && Number.isFinite(min) && val < min) return false;
        if (max !== null && Number.isFinite(max) && val > max) return false;
        return true;
      });
    }
  }

  return result;
}

export interface ActiveFilterChip {
  key: keyof FeeReportFilterState | 'dateRange' | 'amountRange';
  label: string;
}

export function getActiveFeeFilterChips(
  reportId: FeeReportCategory | 'custom',
  filters: FeeReportFilterState,
  headers: string[],
  isUploaded = false
): ActiveFilterChip[] {
  const spec = getFeeReportFilterSpec(reportId, isUploaded);
  const has = (key: ReportFilterControlKey) => spec.controls.includes(key);
  const chips: ActiveFilterChip[] = [];

  if (has('search') && filters.searchQuery.trim()) chips.push({ key: 'searchQuery', label: `Search: "${filters.searchQuery.trim()}"` });
  if (has('class') && filters.classFilter !== 'all') chips.push({ key: 'classFilter', label: `Class: ${filters.classFilter}` });
  if (has('section') && filters.sectionFilter !== 'all') chips.push({ key: 'sectionFilter', label: `Section: ${filters.sectionFilter}` });
  if (has('feeStructure') && filters.feeStructureFilter !== 'all') chips.push({ key: 'feeStructureFilter', label: `Structure: ${filters.feeStructureFilter}` });
  if (has('feeHead') && filters.feeHeadFilter !== 'all') chips.push({ key: 'feeHeadFilter', label: `Head: ${filters.feeHeadFilter}` });
  if (has('mode') && filters.modeFilter !== 'all') chips.push({ key: 'modeFilter', label: `Mode: ${filters.modeFilter}` });
  if (has('status') && filters.statusFilter !== 'all') chips.push({ key: 'statusFilter', label: `Status: ${filters.statusFilter}` });
  if (has('month') && filters.monthFilter !== 'all') chips.push({ key: 'monthFilter', label: `Month: ${filters.monthFilter}` });
  if (has('year') && filters.yearFilter !== 'all') chips.push({ key: 'yearFilter', label: `Year: ${filters.yearFilter}` });
  if (has('route') && filters.routeFilter !== 'all') chips.push({ key: 'routeFilter', label: `Route: ${filters.routeFilter}` });
  if (has('busStop') && filters.busStopFilter !== 'all') chips.push({ key: 'busStopFilter', label: `Stop: ${filters.busStopFilter}` });
  if (has('concession') && filters.concessionFilter !== 'all') chips.push({ key: 'concessionFilter', label: `Concession: ${filters.concessionFilter}` });
  if (has('concessionType') && filters.concessionTypeFilter !== 'all') chips.push({ key: 'concessionTypeFilter', label: `Type: ${filters.concessionTypeFilter}` });
  if (has('recoveryBand') && filters.recoveryBandFilter !== 'all') chips.push({ key: 'recoveryBandFilter', label: `Recovery: ${filters.recoveryBandFilter}` });
  if (has('dueSeverity') && filters.dueSeverityFilter !== 'all') chips.push({ key: 'dueSeverityFilter', label: `Arrears: ${filters.dueSeverityFilter.replace('_', ' ')}` });
  if (has('channelFocus') && filters.channelFocusFilter !== 'all') chips.push({ key: 'channelFocusFilter', label: `Channel: ${filters.channelFocusFilter.replace('_', ' ')}` });
  if (has('transportPresence') && filters.transportPresenceFilter !== 'all') chips.push({ key: 'transportPresenceFilter', label: `Transport: ${filters.transportPresenceFilter}` });
  if (has('reversedBy') && filters.reversedByFilter !== 'all') chips.push({ key: 'reversedByFilter', label: `Authority: ${filters.reversedByFilter}` });
  if (has('pendingFocusMonth') && filters.pendingFocusMonthFilter !== 'all') chips.push({ key: 'pendingFocusMonthFilter', label: `Pending in: ${filters.pendingFocusMonthFilter}` });
  if (has('dailyFocus') && filters.dailyFocusFilter !== 'all') chips.push({ key: 'dailyFocusFilter', label: `Active Column: ${filters.dailyFocusFilter}` });
  if (has('feeComponent') && filters.feeComponentFilter !== 'all') chips.push({ key: 'feeComponentFilter', label: `Component: ${filters.feeComponentFilter}` });
  if (has('columnFilter') && filters.selectedColumnFilter !== 'all' && filters.columnSearchQuery.trim()) {
    const colLabel = headers[Number(filters.selectedColumnFilter)] || 'Column';
    chips.push({ key: 'columnSearchQuery', label: `${colLabel}: "${filters.columnSearchQuery.trim()}"` });
  }
  if (has('dateRange') && (filters.startDate || filters.endDate)) {
    chips.push({ key: 'dateRange', label: `Date: ${filters.startDate || '...'} → ${filters.endDate || '...'}` });
  }
  if (has('amountRange') && (filters.minAmount || filters.maxAmount)) {
    chips.push({ key: 'amountRange', label: `Amount: ₹${filters.minAmount || '0'} – ₹${filters.maxAmount || '∞'}` });
  }

  return chips;
}

export function sortFeeReportRows(
  headers: string[],
  rows: (string | number)[][],
  sortColumnIndex: number | null,
  sortDirection: 'asc' | 'desc'
): (string | number)[][] {
  if (sortColumnIndex === null || sortColumnIndex < 0 || sortColumnIndex >= headers.length) {
    return rows;
  }
  const header = String(headers[sortColumnIndex] || '');
  const isMoneyOrPercent = isFeeMoneyColumn(header) || /%|rate|count|strength|enrolled/i.test(header);
  const isDateHeader = /date|reverse\s*on/i.test(header);
  const factor = sortDirection === 'asc' ? 1 : -1;

  return [...rows].sort((a, b) => {
    const cellA = a[sortColumnIndex];
    const cellB = b[sortColumnIndex];

    if (isDateHeader) {
      const dA = parseReportRowDate([cellA ?? ''])?.getTime() ?? 0;
      const dB = parseReportRowDate([cellB ?? ''])?.getTime() ?? 0;
      if (dA !== dB) return (dA - dB) * factor;
    }

    if (isMoneyOrPercent || (typeof cellA === 'number' && typeof cellB === 'number')) {
      const nA = toFeeNumber(cellA);
      const nB = toFeeNumber(cellB);
      if (nA !== nB) return (nA - nB) * factor;
    }

    return String(cellA ?? '').localeCompare(String(cellB ?? ''), 'en-IN', { numeric: true }) * factor;
  });
}

export function getPresetDateRange(preset: 'today' | 'this_month' | 'this_year'): { startDate: string; endDate: string } {
  const now = new Date();
  if (preset === 'today') {
    const today = formatLocalDateKey(now);
    return { startDate: today, endDate: today };
  }
  if (preset === 'this_month') {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
    return { startDate: `${y}-${m}-01`, endDate: `${y}-${m}-${lastDay}` };
  }
  const y = now.getFullYear();
  return { startDate: `${y}-01-01`, endDate: `${y}-12-31` };
}
