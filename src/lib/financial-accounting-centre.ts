export type FinancialAccountingSection =
  | 'overview'
  | 'coa'
  | 'tally'
  | 'vouchers'
  | 'ledgers'
  | 'bank_cash'
  | 'reconciliation'
  | 'controls'
  | 'periods'
  | 'reports';

export interface FinancialAccountingSectionMeta {
  key: FinancialAccountingSection;
  label: string;
  punjabiLabel: string;
  /** Internal `AccountsActiveTab` value rendered inside `/dashboard/accounts`. */
  internalTab: string;
}

export const FINANCIAL_ACCOUNTING_SECTIONS_META: FinancialAccountingSectionMeta[] = [
  { key: 'overview', label: 'Overview', punjabiLabel: 'ਸਾਰ', internalTab: 'dashboard' },
  { key: 'coa', label: 'Chart of Accounts', punjabiLabel: 'ਖਾਤਾ ਸੂਚੀ', internalTab: 'chart_of_accounts' },
  { key: 'tally', label: 'Tally Integration', punjabiLabel: 'ਟੈਲੀ ਏਕੀਕਰਣ', internalTab: 'tally_gateway' },
  { key: 'vouchers', label: 'Voucher Management', punjabiLabel: 'ਵਾਊਚਰ ਪ੍ਰਬੰਧਨ', internalTab: 'vouchers' },
  { key: 'ledgers', label: 'Ledgers & Registers', punjabiLabel: 'ਖਾਤਾ ਵਹੀਆਂ', internalTab: 'day_book' },
  { key: 'bank_cash', label: 'Bank & Cash', punjabiLabel: 'ਬੈਂਕ ਅਤੇ ਨਕਦੀ', internalTab: 'bank_accounts' },
  { key: 'reconciliation', label: 'Reconciliation', punjabiLabel: 'ਮਿਲਾਨ', internalTab: 'tally_reconciliation' },
  { key: 'controls', label: 'Controls & Audit', punjabiLabel: 'ਕੰਟਰੋਲ ਅਤੇ ਆਡਿਟ', internalTab: 'event_log' },
  { key: 'periods', label: 'Financial Periods', punjabiLabel: 'ਵਿੱਤੀ ਮਿਆਦਾਂ', internalTab: 'period_closing' },
  { key: 'reports', label: 'Financial Reports', punjabiLabel: 'ਵਿੱਤੀ ਰਿਪੋਰਟਾਂ', internalTab: 'reports_audit' },
];

/** Maps legacy `/dashboard/accounting-integration?...` params to the unified `/dashboard/accounts?section=...` route. */
export function resolveLegacyAccountingIntegrationTarget(params: {
  workspace?: string | null;
  view?: string | null;
  tab?: string | null;
}): string {
  const workspace = String(params.workspace || '').toLowerCase();
  const view = String(params.view || '').toLowerCase();
  const tab = String(params.tab || '').toLowerCase();

  if (workspace === 'tally' && tab === 'three-way-recon') {
    return '/dashboard/accounts?section=reconciliation';
  }
  if (workspace === 'tally') {
    return '/dashboard/accounts?section=tally';
  }
  if (view === 'mapping') {
    return '/dashboard/accounts?section=coa&tab=mapping';
  }
  if (view === 'exceptions' || view === 'event_log') {
    return '/dashboard/accounts?section=controls';
  }
  return '/dashboard/accounts?section=tally&tab=financial_centre';
}

export function sectionToInternalTab(section: string | null | undefined): string | null {
  if (!section) return null;
  const norm = section.toLowerCase().trim();
  const def = FINANCIAL_ACCOUNTING_SECTIONS_META.find((s) => s.key === norm);
  return def ? def.internalTab : null;
}
