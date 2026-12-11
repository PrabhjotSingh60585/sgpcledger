export type ReportOrientation = 'portrait' | 'landscape' | 'auto';

export type ReportAlignment = 'left' | 'center' | 'right' | 'justified';

export type ReportDataType = 'text' | 'currency' | 'number' | 'date' | 'percentage';

export type ReportAggregation =
  | 'sum'
  | 'count'
  | 'distinctCount'
  | 'weightedAverage'
  | 'openingBalance'
  | 'closingBalance'
  | 'none';

export type ReportFinancialRole = 'demand' | 'collected' | 'outstanding' | 'recoveryRate';

export interface ReportColumn {
  id: string;
  header: string;
  width?: number; // Approximate width in characters (Excel) or points (PDF)
  align?: ReportAlignment;
  type?: ReportDataType;
  colSpan?: number;
  sourceField?: string;
  aggregation?: ReportAggregation;
  financialRole?: ReportFinancialRole;
  required?: boolean;
  exportable?: boolean;
  identity?: boolean;
}

export interface ReportKpi {
  label: string;
  value: string | number;
  color?: 'blue' | 'emerald' | 'amber' | 'rose' | 'slate';
  rawNumber?: number;
}

export interface ReportSignatory {
  title: string;
  name?: string;
  designation?: string;
}

export interface ReportMetadata {
  title: string;
  /** Explicit Report Designer template ID for live PDF/Excel exports. */
  reportTemplateId?: string;
  subtitle?: string;
  category?: string;
  branchName?: string;
  branchAddress?: string;
  branchCode?: string;
  branchPhone?: string;
  branchEmail?: string;
  sessionOrPeriod?: string;
  dateRange?: string;
  status?: string;
  documentRef?: string;
  generatedBy?: string;
  generatedDate?: string;
  includeQrCode?: boolean;
  qrPayload?: string;
  kpis?: ReportKpi[];
  signatories?: ReportSignatory[];
  watermarkText?: string;
  isTallyLayout?: boolean;
  /** Branch-scoped School Customization settings applied by the shared export pipeline. */
  pdfCustomization?: {
    paperSize?: 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal' | 'Custom';
    orientation?: ReportOrientation;
    isTallyLayout?: boolean;
    useTallyFormat?: boolean;
    marginTop?: number; marginBottom?: number; marginLeft?: number; marginRight?: number;
    showHeader?: boolean; showFooter?: boolean; showPageNumber?: boolean;
    pageNumberFormat?: 'Page X of Y' | 'X / Y' | 'Page X';
    customHeaderText?: string; customFooterText?: string; confidentialityNotice?: string;
    schoolName?: string; logoUrl?: string; showLogo?: boolean; address?: string; phone?: string; email?: string;
    headerBgColor?: string; headerTextColor?: string; headerAccentColor?: string;
    showReportingPeriod?: boolean; showGeneratedDate?: boolean;
    fontSize?: number; headerFontSize?: number; rowHeight?: number;
    fontFamily?: 'helvetica' | 'times' | 'courier' | 'gurmukhi';
    fontWeight?: 'normal' | 'bold';
    fontColor?: string;
    scaleMode?: 'fit_width' | 'fit_page' | 'custom';
    scalePercent?: number;
    customWidthMm?: number;
    customHeightMm?: number;
    textWrap?: boolean;
    hideEmptyColumns?: boolean;
    repeatHeaders?: boolean;
    qrCodeEnabled?: boolean;
    watermarkOpacity?: number;
    stampText?: string;
    stampPosition?: 'bottom-right' | 'bottom-left' | 'top-right';
    manualPageBreaks?: number[];
    printAreaMode?: 'all' | 'range';
    printPageRange?: string;
    tableHeaderBgColor?: string; tableHeaderTextColor?: string; tableBorderColor?: string;
    tableBorderWidth?: number; zebraStriping?: boolean; zebraColor?: string;
    showGrandTotals?: boolean; totalsBgColor?: string; totalsTextColor?: string;
    hideZeroBalance?: boolean;
    footerTextColor?: string;
    reportTitle?: string; reportSubtitle?: string;
  };
  excelCustomization?: {
    sheetName?: string; freezePanes?: boolean; enableFilters?: boolean; showTotalsRow?: boolean;
    includeSummarySheet?: boolean; headerBgColor?: string; headerTextColor?: string;
    workbookTitle?: string; workbookAuthor?: string; printOrientation?: 'portrait' | 'landscape';
    paperSize?: 'A4' | 'Legal' | 'Letter';
  };
}

export interface ReportTableData {
  columns: ReportColumn[];
  rows: Array<Record<string, any> | any[]>;
  totalsRow?: Record<string, any> | any[];
  secondaryHeaders?: string[];
}

export interface ExcelSheetDefinition {
  name: string;
  title?: string;
  subtitle?: string;
  metadata?: Record<string, string>;
  columns: ReportColumn[];
  rows: Array<Record<string, any> | any[]>;
  totalsRow?: Record<string, any> | any[];
  kpis?: ReportKpi[];
  freezeHeader?: boolean;
  enableFilters?: boolean;
}

export interface UniversalReportPayload {
  metadata: ReportMetadata;
  tableData: ReportTableData;
  filename: string;
  orientation?: ReportOrientation;
  additionalSheets?: ExcelSheetDefinition[];
}
