export type ReportOrientation = 'portrait' | 'landscape' | 'auto';

export type ReportAlignment = 'left' | 'center' | 'right';

export type ReportDataType = 'text' | 'currency' | 'number' | 'date' | 'percentage';

export interface ReportColumn {
  id: string;
  header: string;
  width?: number; // Approximate width in characters (Excel) or points (PDF)
  align?: ReportAlignment;
  type?: ReportDataType;
  colSpan?: number;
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
  subtitle?: string;
  category?: string;
  branchName?: string;
  branchAddress?: string;
  branchCode?: string;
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
