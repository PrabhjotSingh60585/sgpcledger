/** Shared report metadata: safe to import from a server API without loading the PDF/Excel/client Firebase engine. */
export type EnhancedFeeReportId =
  | 'monthly-fee-receipt-register'
  | 'daily-fee-collection-register'
  | 'fee-headwise-collection-report'
  | 'cash-deposit-register'
  | 'receipt-sequence-audit'
  | 'cash-online-reconciliation'
  | 'cash-custody-report'
  | 'monthly-fee-collection-abstract'
  | 'fee-collection-reconciliation-exceptions';

export interface EnhancedFeeReportMeta {
  id: EnhancedFeeReportId;
  title: string;
  shortTitle: string;
  description: string;
  badge: string;
  punjabiTitle: string;
}

export const ENHANCED_FEE_REPORT_DEFINITIONS: EnhancedFeeReportMeta[] = [
  {
    id: 'monthly-fee-receipt-register',
    title: 'Monthly Fee Receipt Register',
    shortTitle: 'Monthly Receipt Register',
    punjabiTitle: 'ਮਾਸਿਕ ਫੀਸ ਰਸੀਦ ਰਜਿਸਟਰ',
    description:
      'Automated replacement of the manual monthly receipt Excel sheet with dynamic fee heads, Combined/Cash/Online view, daily totals, and cancellation audit.',
    badge: 'Excel Format Match',
  },
  {
    id: 'daily-fee-collection-register',
    title: 'Daily Fee Collection Register',
    shortTitle: 'Daily Collection Register',
    punjabiTitle: 'ਰੋਜ਼ਾਨਾ ਫੀਸ ਕੁਲੈਕਸ਼ਨ ਰਜਿਸਟਰ',
    description:
      'Date-wise Cash and Online collections across unique receipts, cancelled counts, split payments, and running monthly totals.',
    badge: 'Daily Audit',
  },
  {
    id: 'fee-headwise-collection-report',
    title: 'Fee Head-Wise Collection Report',
    shortTitle: 'Fee Head-Wise Register',
    punjabiTitle: 'ਫੀਸ ਮੱਦ-ਵਾਰ ਕੁਲੈਕਸ਼ਨ ਰਿਪੋਰਟ',
    description:
      'Dynamic fee head income breakdown separated by Cash vs Online modes derived directly from institutional Fee Structures and receipt items.',
    badge: 'Dynamic Heads',
  },
  {
    id: 'cash-deposit-register',
    title: 'Cash Deposit Register',
    shortTitle: 'Cash Deposit Register',
    punjabiTitle: 'ਨਕਦ ਜਮ੍ਹਾਂ ਰਜਿਸਟਰ',
    description:
      'Daily opening cash, cash received from fee counter, authorized refunds, total available cash, bank deposits, closing carried-forward balance, and reference evidence.',
    badge: 'Cash Carried Forward',
  },
  {
    id: 'receipt-sequence-audit',
    title: 'Receipt Sequence Audit',
    shortTitle: 'Receipt Sequence Audit',
    punjabiTitle: 'ਰਸੀਦ ਕ੍ਰਮ ਆਡਿਟ',
    description:
      'Scans each receipt number series for missing gaps, duplicate numbers, cancelled receipts, and unused/zero-amount entries with clickable transaction inspection.',
    badge: 'Sequence Integrity',
  },
  {
    id: 'cash-online-reconciliation',
    title: 'Cash & Online Reconciliation',
    shortTitle: 'Cash & Online Match',
    punjabiTitle: 'ਨਕਦ ਅਤੇ ਆਨਲਾਈਨ ਮਿਲਾਨ',
    description:
      'Date-wise comparison of Receipt Register Cash & Online figures against Cash Custody handovers, Bank Deposits, and Online Payment records.',
    badge: 'Cross-Module Match',
  },
  {
    id: 'cash-custody-report',
    title: 'Cash Custody Report',
    shortTitle: 'Cash Custody',
    punjabiTitle: 'ਨਕਦ ਹਿਰਾਸਤ ਅਤੇ ਸਪੁਰਦਗੀ',
    description:
      'Staff-wise cash handovers, custody transfers, deposited vs pending amounts, pending days, and deposit verification status without inflating institution cash totals.',
    badge: 'Staff Custody',
  },
  {
    id: 'monthly-fee-collection-abstract',
    title: 'Monthly Fee Collection Abstract',
    shortTitle: 'Monthly Abstract',
    punjabiTitle: 'ਮਾਸਿਕ ਫੀਸ ਕੁਲੈਕਸ਼ਨ ਸਾਰਾਂਸ਼',
    description:
      'Consolidated April–March fiscal abstract of valid receipts, cancelled count, Cash vs Online totals, bank deposits, and un-deposited differences.',
    badge: 'FY Abstract',
  },
  {
    id: 'fee-collection-reconciliation-exceptions',
    title: 'Fee Collection Reconciliation Exceptions',
    shortTitle: 'Reconciliation Exceptions',
    punjabiTitle: 'ਫੀਸ ਮਿਲਾਨ ਅਪਵਾਦ',
    description:
      'Highlights duplicate receipt numbers, cash/deposit register variances, unverified online credits, unposted deposits, and missing receipt dates for review.',
    badge: 'Exception Radar',
  },
];
