export const UNIVERSAL_REPORT_PROVIDERS = {
  salary_biometric_missing: {
    dataKeys: ['biometricData', 'employees'],
    period: 'financial-year',
    supportsConsolidation: false,
  },
  purchase_three_way_match: {
    dataKeys: ['purchaseOrders'],
    period: 'financial-year',
    supportsConsolidation: false,
  },
  bank_unmatched_transactions: {
    dataKeys: ['bankStatementTransactions', 'bankStatementUploads', 'bankDetails'],
    period: 'financial-year',
    supportsConsolidation: false,
  },
  stock_reorder_exceptions: {
    dataKeys: ['stockItems', 'stockCategories'],
    period: 'current',
    supportsConsolidation: false,
  },
  staff_document_expiry: {
    dataKeys: ['staffDocuments', 'employees'],
    period: 'current',
    supportsConsolidation: false,
  },
} as const;

export type UniversalReportId = keyof typeof UNIVERSAL_REPORT_PROVIDERS;

export const UNIVERSAL_REPORT_PROVIDER_IDS = Object.keys(UNIVERSAL_REPORT_PROVIDERS) as UniversalReportId[];

export function isUniversalReportId(reportId: string): reportId is UniversalReportId {
  return Object.hasOwn(UNIVERSAL_REPORT_PROVIDERS, reportId);
}
