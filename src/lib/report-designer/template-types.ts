import type { ReportAggregation, ReportFinancialRole } from '@/lib/reporting/report-types';

export type ReportModuleId =
  | 'accounting'
  | 'fee_management'
  | 'budget_management'
  | 'salary_payroll'
  | 'purchase_expenses'
  | 'banking'
  | 'students_admissions'
  | 'staff_hr'
  | 'academic_management'
  | 'admin_audit';

export type ReportDataType = 'text' | 'currency' | 'number' | 'date' | 'percentage' | 'badge';
export type ReportAlignment = 'left' | 'center' | 'right' | 'justified';
export type PaperSize = 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal' | 'Custom';
export type PageOrientation = 'portrait' | 'landscape' | 'auto';

export interface ReportFieldDefinition {
  id: string;
  label: string;
  type: ReportDataType;
  sourceField?: string;
  aggregation?: ReportAggregation;
  financialRole?: ReportFinancialRole;
  required?: boolean;
  exportable?: boolean;
  identity?: boolean;
  defaultVisible: boolean;
  defaultWidth?: number; // character width for Excel, percent width for PDF
  defaultAlign?: ReportAlignment;
  isSortable?: boolean;
  isFilterable?: boolean;
  isSummarizable?: boolean; // Can calculate Grand Total (sum)
}

export interface ReportDefinition {
  id: string;
  moduleId: ReportModuleId;
  moduleName: string;
  modulePunjabi: string;
  title: string;
  punjabiTitle?: string;
  category: string;
  description: string;
  fields: ReportFieldDefinition[];
  identityFields?: string[];
  defaultSortField?: string;
  defaultSortOrder?: 'asc' | 'desc';
  supportedFormats: ('excel' | 'pdf')[];
  sampleData: Array<Record<string, any>>;
  supportedFilters?: string[];
  notes?: string;
}

export interface CustomColumnConfig {
  id: string;
  visible: boolean;
  customHeader: string;
  width: number; // width in percent or chars
  align: ReportAlignment;
  type?: ReportDataType;
  verticalAlign?: 'top' | 'middle' | 'bottom';
  numberFormat?: 'standard' | 'currency_inr' | 'decimal_2' | 'decimal_0' | 'percentage' | 'date_dmy' | 'date_ymd';
  bold?: boolean;
  italic?: boolean;
  textColor?: string;
  bgColor?: string;
  wrapText?: boolean;
  fontSize?: number;
  mergeWithNext?: boolean;
  order: number;
}

export interface ExcelCustomSettings {
  columns: CustomColumnConfig[];
  freezePanes: boolean;
  enableFilters: boolean;
  showTotalsRow: boolean;
  highlightExceptions: boolean;
  headerBgColor: string;
  headerTextColor: string;
  zebraStripe: boolean;
  sheetName: string;
  includeSummarySheet: boolean;
  printOrientation: 'portrait' | 'landscape';
  paperSize: 'A4' | 'Legal' | 'Letter';
  workbookTitle: string;
  workbookAuthor: string;
}

export interface PdfSignatoryConfig {
  id: string;
  title: string;
  designation?: string;
  name?: string;
  showSignatureLine: boolean;
}

export interface PdfCustomSettings {
  // Page Setup
  paperSize: PaperSize;
  orientation: PageOrientation;
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  fitToWidth: boolean;
  singlePageFit: boolean;
  repeatHeaders: boolean;
  watermarkText?: string;
  watermarkOpacity?: number;
  language: 'en' | 'pa' | 'hi';
  scaleMode?: 'fit_width' | 'fit_page' | 'custom';
  scalePercent?: number;
  customWidthMm?: number;
  customHeightMm?: number;
  fontFamily?: 'helvetica' | 'times' | 'courier' | 'gurmukhi';
  fontWeight?: 'normal' | 'bold';
  fontColor?: string;
  textWrap?: boolean;
  hideEmptyColumns?: boolean;
  qrCodeEnabled?: boolean;
  stampText?: string;
  stampPosition?: 'bottom-right' | 'bottom-left' | 'top-right';
  manualPageBreaks?: number[];
  printAreaMode?: 'all' | 'range';
  printPageRange?: string;

  // Header Customization
  showHeader: boolean;
  differentFirstPageHeader: boolean;
  schoolName: string;
  branchName: string;
  logoUrl?: string;
  showLogo: boolean;
  logoPosition: 'left' | 'center' | 'right';
  logoWidth: number;
  address: string;
  phone: string;
  email: string;
  website?: string;
  reportTitle: string;
  reportSubtitle: string;
  showReportingPeriod: boolean;
  showGeneratedDate: boolean;
  customHeaderText?: string;
  headerAlignment: 'left' | 'center' | 'right';
  headerBgColor: string;
  headerTextColor: string;
  headerAccentColor: string;
  showDividerLine: boolean;

  // Footer Customization
  showFooter: boolean;
  showPageNumber: boolean;
  pageNumberFormat: 'Page X of Y' | 'X / Y' | 'Page X';
  confidentialityNotice?: string;
  customFooterText?: string;
  footerAlignment: 'left' | 'center' | 'right';
  footerTextColor: string;
  showFooterDivider: boolean;
  signatories: PdfSignatoryConfig[];

  // Table Customization
  columns: CustomColumnConfig[];
  fontSize: number;
  headerFontSize: number;
  tableHeaderBgColor: string;
  tableHeaderTextColor: string;
  tableBorderColor: string;
  tableBorderWidth: number;
  zebraStriping: boolean;
  zebraColor: string;
  rowHeight: number;
  showGrandTotals: boolean;
  totalsBgColor: string;
  totalsTextColor: string;
}

export type TemplatePresetCategory =
  | 'Standard School Report'
  | 'Financial Statement'
  | 'Audit Report'
  | 'Fee Collection Report'
  | 'Official Letterhead'
  | 'Custom';

export interface ReportCustomizationTemplate {
  id: string;
  reportId: string;
  branchId: string; // 'global' or branchId
  name: string;
  description?: string;
  presetCategory?: TemplatePresetCategory;
  /** Hide financial report rows whose balance-type fields are all zero. */
  hideZeroBalance?: boolean;
  isDefaultExcel: boolean;
  isDefaultPdf: boolean;
  excel: ExcelCustomSettings;
  pdf: PdfCustomSettings;
  version: number;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
  updatedByName?: string;
  versionHistory?: Array<{
    version: number;
    updatedAt: string;
    updatedBy: string;
    changeSummary: string;
  }>;
}
