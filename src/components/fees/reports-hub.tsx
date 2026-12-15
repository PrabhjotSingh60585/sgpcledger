'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useSearchParams } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { useFinancialYear, getSupportedFinancialYears } from '@/context/financial-year-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import {
  LayoutGrid,
  FileWarning,
  BarChart3,
  RotateCcw,
  Search,
  Download,
  X,
  Filter,
  ChevronRight,
  FileText,
  FileSpreadsheet,
  CheckCircle2,
  Calendar,
  AlertCircle,
  Users,
  Target,
  QrCode,
  Printer,
  Upload,
  Sparkles,
  ChevronLeft,
  RefreshCw,
  FileUp,
  SlidersHorizontal,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { generateQrDataUrl } from '@/lib/qr-code';
import {
  FEE_REPORT_DEFINITIONS,
  FeeReportCategory,
  FeeReportData,
  generateLiveDatabaseReport,
  parseUploadedSpreadsheet,
  exportReportToExcel,
  exportReportToPdf,
} from '@/lib/fee-reports-dataset';
import Image from 'next/image';
import { computeFeeColumnTotals, deriveFeeReportStats, toFeeNumber } from '@/lib/fee-report-totals';
import { buildFigureBreakdown } from '@/lib/reporting/figure-breakdown';
import { FigureBreakdownDialog } from '@/components/reporting/figure-breakdown-dialog';
import { resolveAuthenticatedBranchName } from '@/lib/reporting/report-formatters';
import { RaiseAuditObjectionButton } from '@/components/audit/audit-objection-dialog';
import {
  FEE_REPORT_FILTER_SPECS,
  INITIAL_FEE_REPORT_FILTER_STATE,
  FeeReportFilterState,
  ReportFilterControlKey,
  getFeeReportFilterSpec,
  applyFeeReportFilters,
  getActiveFeeFilterChips,
  sortFeeReportRows,
  getPresetDateRange,
} from '@/lib/fee-report-filters';
import {
  ENHANCED_FEE_REPORT_DEFINITIONS,
  exportEnhancedFeeReportToExcel,
  exportEnhancedFeeReportToPdf,
  generateReconciliationReport,
  type EnhancedFeeReportId,
} from '@/lib/fee-receipt-reconciliation-engine';
import { FeeReconciliationReportsPanel } from '@/components/fees/fee-reconciliation-reports-panel';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const FISCAL_MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December', 'January', 'February', 'March',
];

const REPORT_DOMAIN_GROUPS: Array<'Overview & Summary' | 'Collection & Receipts' | 'Dues & Arrears' | 'Concessions, Fleet & Audits'> = [
  'Overview & Summary',
  'Collection & Receipts',
  'Dues & Arrears',
  'Concessions, Fleet & Audits',
];

const ENHANCED_FEE_REPORT_ID_SET = new Set<string>(
  ENHANCED_FEE_REPORT_DEFINITIONS.map((d) => d.id)
);

export function ReportsHub({
  onOpenStudent,
  initialReportId,
}: {
  onOpenStudent?: (studentId: string) => void;
  initialReportId?: string;
} = {}) {
  const { toast } = useToast();
  const voiceParams = useSearchParams();
  const voiceReport = voiceParams.get('report');
  const voiceClass = voiceParams.get('class');
  const voiceSearch = voiceParams.get('search');
  const voiceFy = voiceParams.get('fy');
  const voiceDate = voiceParams.get('date');
  const voiceMonth = voiceParams.get('month');
  const voiceYear = voiceParams.get('year');
  const { students, studentReceipts, classFees, feeStructures, feeDiscounts, currentUserProfile, currentBranchId, branches } = useData();
  const { selectedFinancialYear, setSelectedFinancialYear } = useFinancialYear();

  // Active Selection State
  const [selectedReportId, setSelectedReportId] = React.useState<FeeReportCategory>('classwise-summary');
  const [activeEnhancedReportId, setActiveEnhancedReportId] = React.useState<EnhancedFeeReportId>(() =>
    initialReportId && ENHANCED_FEE_REPORT_ID_SET.has(initialReportId)
      ? (initialReportId as EnhancedFeeReportId)
      : 'monthly-fee-receipt-register'
  );
  const [reportsSectionTab, setReportsSectionTab] = React.useState<'fee_reports' | 'reconcile_registers'>(() =>
    initialReportId && ENHANCED_FEE_REPORT_ID_SET.has(initialReportId) ? 'reconcile_registers' : 'fee_reports'
  );
  React.useEffect(() => {
    if (initialReportId && ENHANCED_FEE_REPORT_ID_SET.has(initialReportId)) {
      setActiveEnhancedReportId(initialReportId as EnhancedFeeReportId);
      setReportsSectionTab('reconcile_registers');
    }
  }, [initialReportId]);
  const [dataSource, setDataSource] = React.useState<'archive' | 'live' | 'uploaded'>('live');

  // Branch & Session Details (Sync automatically with global selectedFinancialYear)
  const defaultBranch = React.useMemo(
    () =>
      resolveAuthenticatedBranchName(
        currentUserProfile,
        branches as any[] | undefined,
        currentBranchId || currentUserProfile?.branchId || null
      ).name,
    [currentUserProfile, branches, currentBranchId]
  );
  const [branchName, setBranchName] = React.useState<string>(defaultBranch);
  const branchEditedRef = React.useRef(false);
  React.useEffect(() => {
    if (!branchEditedRef.current && defaultBranch && defaultBranch !== branchName) {
      setBranchName(defaultBranch);
    }
  }, [defaultBranch, branchName]);

  const effectiveSession = React.useMemo(() => {
    if (!selectedFinancialYear || selectedFinancialYear === 'ALL') return 'ALL';
    const match = /^(\d{4})-(\d{4})$/.exec(selectedFinancialYear);
    if (match) return `${match[1]}-${match[2]}`;
    const shortMatch = /^(\d{4})-(\d{2})$/.exec(selectedFinancialYear);
    if (shortMatch) return `${shortMatch[1]}-20${shortMatch[2]}`;
    return selectedFinancialYear;
  }, [selectedFinancialYear]);

  const [selectedSession, setSelectedSession] = React.useState<string>(effectiveSession);
  React.useEffect(() => {
    if (effectiveSession) setSelectedSession(effectiveSession);
  }, [effectiveSession]);

  // QR & Download State
  const [qrCodeDataUrl, setQrCodeDataUrl] = React.useState<string>('');
  const [isQrModalOpen, setIsQrModalOpen] = React.useState<boolean>(false);
  const [downloadingPdfReportId, setDownloadingPdfReportId] = React.useState<FeeReportCategory | null>(null);
  const [downloadingExcelReportId, setDownloadingExcelReportId] = React.useState<FeeReportCategory | null>(null);

  // Uploaded Custom File State
  const [uploadedReportData, setUploadedReportData] = React.useState<FeeReportData | null>(null);
  const [isUploading, setIsUploading] = React.useState<boolean>(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Per-Report Tailored Filter State
  const [filters, setFilters] = React.useState<FeeReportFilterState>(INITIAL_FEE_REPORT_FILTER_STATE);

  // Table Sorting State
  const [sortColumnIndex, setSortColumnIndex] = React.useState<number | null>(null);
  const [sortDirection, setSortDirection] = React.useState<'asc' | 'desc'>('asc');

  // PDF Formatting Settings
  const [pdfSettings, setPdfSettings] = React.useState<{
    paperSize: 'A4' | 'A3' | 'A5' | 'Letter' | 'Legal';
    orientation: 'auto' | 'portrait' | 'landscape';
    fontSize: number;
    marginLeft: number;
    marginRight: number;
    showHeader: boolean;
    showFooter: boolean;
    zebraStriping: boolean;
    headerBgColor: string;
  }>(() => {
    const defaults = {
      paperSize: 'A4' as const,
      orientation: 'auto' as const,
      fontSize: 8,
      marginLeft: 40,
      marginRight: 40,
      showHeader: true,
      showFooter: true,
      zebraStriping: true,
      headerBgColor: '#0f172a',
    };
    if (typeof window === 'undefined') return defaults;
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem('fee-report-pdf-settings') || '{}') };
    } catch {
      return defaults;
    }
  });
  const [pdfSettingsOpen, setPdfSettingsOpen] = React.useState(false);
  React.useEffect(() => {
    localStorage.setItem('fee-report-pdf-settings', JSON.stringify(pdfSettings));
  }, [pdfSettings]);

  // Pagination
  const [currentPage, setCurrentPage] = React.useState<number>(1);
  const [pageSize, setPageSize] = React.useState<number>(25);

  const isUploadedMode = dataSource === 'uploaded' && Boolean(uploadedReportData);
  const activeReportKey: FeeReportCategory | 'custom' = isUploadedMode ? 'custom' : selectedReportId;
  const filterSpec = React.useMemo(
    () => getFeeReportFilterSpec(activeReportKey, isUploadedMode),
    [activeReportKey, isUploadedMode]
  );
  const activeReportMeta = React.useMemo(
    () => FEE_REPORT_DEFINITIONS.find((d) => d.id === selectedReportId),
    [selectedReportId]
  );

  // Reset incompatible filters and sort state cleanly whenever switching reports
  const switchReport = React.useCallback((nextReportId: FeeReportCategory, presetPatch?: Partial<FeeReportFilterState>) => {
    setSelectedReportId(nextReportId);
    setReportsSectionTab('fee_reports');
    if (dataSource === 'uploaded') setDataSource('live');
    setSortColumnIndex(null);
    setSortDirection('asc');
    if (presetPatch) {
      setFilters({ ...INITIAL_FEE_REPORT_FILTER_STATE, ...presetPatch });
    } else {
      setFilters(INITIAL_FEE_REPORT_FILTER_STATE);
    }
    setCurrentPage(1);
  }, [dataSource]);

  React.useEffect(() => {
    if (!voiceReport || !FEE_REPORT_DEFINITIONS.some(def => def.id === voiceReport)) return;
    const patch: Partial<FeeReportFilterState> = {};
    if (voiceClass && /^(?:[1-9]|1[0-2])$/.test(voiceClass)) patch.classFilter = voiceClass;
    if (voiceReport === 'paid-unpaid') patch.minAmount = '0.01';
    if (voiceSearch) patch.searchQuery = voiceSearch;
    if (voiceDate === 'today') Object.assign(patch, getPresetDateRange('today'));
    else if (voiceDate && /^\d{4}-\d{2}-\d{2}$/.test(voiceDate)) Object.assign(patch, { startDate: voiceDate, endDate: voiceDate });
    if (voiceMonth && /^(0[1-9]|1[0-2])$/.test(voiceMonth)) patch.monthFilter = new Date(2026, Number(voiceMonth) - 1, 1).toLocaleString('en', { month: 'long' });
    if (voiceYear && /^20\d{2}$/.test(voiceYear)) patch.yearFilter = voiceYear;
    if (voiceFy && /^20\d{2}-20\d{2}$/.test(voiceFy)) setSelectedFinancialYear(voiceFy);
    switchReport(voiceReport as FeeReportCategory, patch);
  }, [voiceReport, voiceClass, voiceSearch, voiceDate, voiceMonth, voiceYear, voiceFy, switchReport, setSelectedFinancialYear]);

  const switchEnhancedReport = React.useCallback((nextId: EnhancedFeeReportId) => {
    setActiveEnhancedReportId(nextId);
    setReportsSectionTab('reconcile_registers');
    if (dataSource === 'uploaded') setDataSource('live');
  }, [dataSource]);

  const resetAllFilters = React.useCallback(() => {
    setFilters(INITIAL_FEE_REPORT_FILTER_STATE);
    setCurrentPage(1);
  }, []);

  const updateFilter = React.useCallback(<K extends keyof FeeReportFilterState>(key: K, value: FeeReportFilterState[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  }, []);

  // Generate active report dataset
  const baseReportData: FeeReportData = React.useMemo(() => {
    if (dataSource === 'uploaded' && uploadedReportData) {
      return uploadedReportData;
    }
    return generateLiveDatabaseReport(
      selectedReportId,
      students || [],
      studentReceipts || [],
      classFees || [],
      feeStructures || [],
      branchName,
      selectedSession,
      feeDiscounts || []
    );
  }, [selectedReportId, dataSource, uploadedReportData, students, studentReceipts, classFees, feeStructures, branchName, selectedSession, feeDiscounts]);

  // Apply report-specific filters and sorting
  const filteredRows = React.useMemo(() => {
    return applyFeeReportFilters(
      activeReportKey,
      baseReportData.headers,
      baseReportData.rows,
      filters,
      isUploadedMode
    );
  }, [activeReportKey, baseReportData.headers, baseReportData.rows, filters, isUploadedMode]);

  const sortedRows = React.useMemo(() => {
    return sortFeeReportRows(baseReportData.headers, filteredRows, sortColumnIndex, sortDirection);
  }, [baseReportData.headers, filteredRows, sortColumnIndex, sortDirection]);

  const activeChips = React.useMemo(() => {
    return getActiveFeeFilterChips(activeReportKey, filters, baseReportData.headers, isUploadedMode);
  }, [activeReportKey, filters, baseReportData.headers, isUploadedMode]);

  const activeFiltersCount = activeChips.length;
  const filterSummaryText = React.useMemo(
    () => (activeChips.length > 0 ? `Filters: ${activeChips.map((c) => c.label).join(' | ')}` : ''),
    [activeChips]
  );

  const [isCompactRows, setIsCompactRows] = React.useState(false);
  const [breakdownColumn, setBreakdownColumn] = React.useState<number | null>(null);

  // Totals derived strictly from filtered rows
  const filteredTotals = React.useMemo(
    () => computeFeeColumnTotals(baseReportData.columnContracts, sortedRows),
    [baseReportData.columnContracts, sortedRows]
  );

  const strengthColIdx = React.useMemo(
    () => baseReportData.columnContracts.findIndex(column => column.aggregation === 'count'),
    [baseReportData.columnContracts]
  );

  const effectiveStats = React.useMemo(() => {
    const rowStrengthSum = strengthColIdx >= 0
      ? sortedRows.reduce((sum, r) => sum + toFeeNumber(r[strengthColIdx]), 0)
      : null;

    if (activeFiltersCount === 0) {
      return rowStrengthSum !== null
        ? { ...baseReportData.stats, totalStudents: rowStrengthSum }
        : baseReportData.stats;
    }

    const derived = deriveFeeReportStats(baseReportData.columnContracts, filteredTotals);
    const totalDemand = derived.totalDemand ?? 0;
    const totalCollected = derived.totalCollected ?? 0;
    const totalOutstanding = derived.totalOutstanding ?? 0;
    const recoveryRate = totalDemand > 0 ? Math.round(Math.min(100, (totalCollected / totalDemand) * 100)) : 0;

    let totalStudents = rowStrengthSum !== null ? rowStrengthSum : sortedRows.length;
    if (rowStrengthSum === null) {
      const admIdx = baseReportData.headers.findIndex((h) => /admission\s*no/i.test(h));
      if (admIdx >= 0) {
        const unique = new Set(sortedRows.map((r) => String(r[admIdx] || '').trim()).filter((v) => v && v !== '—'));
        if (unique.size > 0) totalStudents = unique.size;
      }
    }

    return {
      totalStudents,
      totalDemand,
      totalCollected,
      totalOutstanding,
      recoveryRate,
    };
  }, [activeFiltersCount, baseReportData.stats, baseReportData.headers, baseReportData.columnContracts, filteredTotals, sortedRows, strengthColIdx]);

  // Live QR Code reflecting current filtered state
  React.useEffect(() => {
    const verifyPayload = `https://sgpc-ledger.web.app/verify?type=FEE_AUDIT&branch=${encodeURIComponent(branchName)}&report=${encodeURIComponent(baseReportData.title)}&demand=${effectiveStats.totalDemand}&collected=${effectiveStats.totalCollected}&date=${baseReportData.generatedDate}`;
    generateQrDataUrl(verifyPayload, 200).then((url) => {
      setQrCodeDataUrl(url);
    });
  }, [branchName, baseReportData.title, baseReportData.generatedDate, effectiveStats.totalDemand, effectiveStats.totalCollected]);

  // Dynamic Dropdown Option Lists extracted cleanly from live context + active rows
  const availableClasses = React.useMemo(() => {
    const set = new Set<string>();
    (classFees || []).forEach((cf) => {
      if (cf.name?.trim()) set.add(cf.name.trim());
    });
    const classCol = baseReportData.headers.findIndex((h) => /^class(\s*&\s*sec(tion)?)?$/i.test(h));
    if (classCol >= 0) {
      baseReportData.rows.forEach((r) => {
        const val = String(r[classCol] || '').trim();
        if (val && val !== '—') {
          set.add(val.split('-')[0].trim());
        }
      });
    }
    return Array.from(set).filter(Boolean).sort();
  }, [classFees, baseReportData.headers, baseReportData.rows]);

  const availableSections = React.useMemo(() => {
    const set = new Set<string>();
    (students || []).forEach((s) => {
      if (s.section?.trim()) set.add(s.section.trim());
    });
    (classFees || []).forEach((cf) => {
      if (cf.section?.trim()) set.add(cf.section.trim());
    });
    return Array.from(set).sort();
  }, [students, classFees]);

  const availableFeeHeads = React.useMemo(() => {
    const index = baseReportData.headers.findIndex((header) => /fee.?head|particular|component|category/i.test(header));
    if (index < 0) return [] as string[];
    return Array.from(new Set(baseReportData.rows.map((row) => String(row[index] || '').trim()).filter(Boolean))).sort();
  }, [baseReportData.headers, baseReportData.rows]);

  const availableFeeStructures = React.useMemo(() => {
    const set = new Set<string>();
    (feeStructures || []).forEach((fs) => {
      if (fs.name?.trim()) set.add(fs.name.trim());
    });
    const structCol = baseReportData.headers.findIndex((h) => /fee\s*structure/i.test(h));
    if (structCol >= 0) {
      baseReportData.rows.forEach((r) => {
        const v = String(r[structCol] || '').trim();
        if (v && v !== '—') set.add(v);
      });
    }
    return Array.from(set).sort();
  }, [feeStructures, baseReportData.headers, baseReportData.rows]);

  const availableRoutes = React.useMemo(() => {
    const set = new Set<string>();
    const routeIdx = baseReportData.headers.findIndex((h) => /route|bus\s*route/i.test(h));
    if (routeIdx >= 0) {
      baseReportData.rows.forEach((r) => {
        const val = String(r[routeIdx] || '').trim();
        if (val && val !== '—' && val !== '-') set.add(val);
      });
    }
    (students || []).forEach((s) => {
      const r = (s as any).busRoute || s.transportRouteName;
      if (r && typeof r === 'string' && r.trim()) set.add(r.trim());
    });
    return Array.from(set).sort();
  }, [students, baseReportData.headers, baseReportData.rows]);

  const availableBusStops = React.useMemo(() => {
    const stopIdx = baseReportData.headers.findIndex((h) => /bus\s*stop/i.test(h));
    const set = new Set<string>();
    if (stopIdx >= 0) {
      baseReportData.rows.forEach((r) => {
        const val = String(r[stopIdx] || '').trim();
        if (val && val !== '—' && val !== '-') set.add(val);
      });
    }
    return Array.from(set).sort();
  }, [baseReportData.headers, baseReportData.rows]);

  const availableConcessions = React.useMemo(() => {
    const set = new Set<string>();
    (feeDiscounts || []).forEach((fd) => {
      if (fd.name?.trim()) set.add(fd.name.trim());
    });
    const concIdx = baseReportData.headers.findIndex((h) => /concession\s*name|discount\s*\/\s*concession|concession/i.test(h));
    if (concIdx >= 0) {
      baseReportData.rows.forEach((r) => {
        const val = String(r[concIdx] || '').trim();
        if (val && val !== '—' && val !== '-' && val !== 'None' && !/^\d+$/.test(val)) set.add(val);
      });
    }
    return Array.from(set).sort();
  }, [feeDiscounts, baseReportData.headers, baseReportData.rows]);

  const availableReversedBy = React.useMemo(() => {
    const idx = baseReportData.headers.findIndex((h) => /reverse\s*by/i.test(h));
    if (idx < 0) return [] as string[];
    return Array.from(
      new Set(baseReportData.rows.map((r) => String(r[idx] || '').trim()).filter((v) => v && v !== '—'))
    ).sort();
  }, [baseReportData.headers, baseReportData.rows]);

  const availableStatuses = React.useMemo(() => {
    const idx = baseReportData.headers.findIndex((h) => /^status$/i.test(h));
    const set = new Set<string>();
    if (idx >= 0) {
      baseReportData.rows.forEach((r) => {
        const v = String(r[idx] || '').trim();
        if (v && v !== '—') set.add(v);
      });
    }
    if (selectedReportId === 'paid-unpaid') {
      ['PAID', 'PARTIAL', 'UNPAID', 'NO FEE SETUP'].forEach((s) => set.add(s));
    }
    return Array.from(set);
  }, [baseReportData.headers, baseReportData.rows, selectedReportId]);

  const hasControl = (key: ReportFilterControlKey) => filterSpec.controls.includes(key);

  const removeChip = (chipKey: keyof FeeReportFilterState | 'dateRange' | 'amountRange') => {
    if (chipKey === 'dateRange') {
      setFilters((prev) => ({ ...prev, startDate: '', endDate: '' }));
    } else if (chipKey === 'amountRange') {
      setFilters((prev) => ({ ...prev, minAmount: '', maxAmount: '' }));
    } else if (chipKey === 'columnSearchQuery') {
      setFilters((prev) => ({ ...prev, selectedColumnFilter: 'all', columnSearchQuery: '' }));
    } else {
      const defaultValue = chipKey === 'searchQuery' ? '' : 'all';
      setFilters((prev) => ({ ...prev, [chipKey]: defaultValue }));
    }
    setCurrentPage(1);
  };

  // Pagination
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const paginatedRows = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, currentPage, pageSize]);

  // Sort toggle handler
  const handleSortColumn = (colIdx: number) => {
    if (sortColumnIndex === colIdx) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else {
        setSortColumnIndex(null);
      }
    } else {
      setSortColumnIndex(colIdx);
      setSortDirection('asc');
    }
  };

  // File Upload Handler
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const parsed = await parseUploadedSpreadsheet(file, branchName);
      setUploadedReportData(parsed);
      setDataSource('uploaded');
      setFilters(INITIAL_FEE_REPORT_FILTER_STATE);
      setSortColumnIndex(null);
    } catch (err) {
      console.error('File parsing failed:', err);
      toast({
        variant: 'destructive',
        title: 'Upload Failed',
        description: 'Could not parse spreadsheet format.',
      });
    } finally {
      setIsUploading(false);
      if (event.target) event.target.value = '';
    }
  };

  // Exports
  const handleDownloadExcel = () => {
    const activeData: FeeReportData = {
      ...baseReportData,
      rows: sortedRows,
      stats: effectiveStats,
      filterSummary: filterSummaryText || undefined,
    };
    exportReportToExcel(activeData, branchName, selectedSession);
    toast({
      title: 'Excel Export Ready',
      description: `Downloaded ${sortedRows.length} filtered row(s) from ${baseReportData.title}.`,
    });
  };

  const handleDownloadPdf = async () => {
    const activeData: FeeReportData = {
      ...baseReportData,
      rows: sortedRows,
      stats: effectiveStats,
      filterSummary: filterSummaryText || undefined,
    };
    await exportReportToPdf(
      activeData,
      branchName,
      selectedSession,
      undefined,
      currentBranchId || currentUserProfile?.branchId || 'global',
      pdfSettings
    );
  };

  const handleQuickPdfDownload = async (reportId: FeeReportCategory) => {
    setDownloadingPdfReportId(reportId);
    try {
      const reportSession = selectedSession;
      const reportData = generateLiveDatabaseReport(
        reportId,
        students || [],
        studentReceipts || [],
        classFees || [],
        feeStructures || [],
        branchName,
        reportSession,
        feeDiscounts || []
      );
      await exportReportToPdf(
        reportData,
        branchName,
        reportSession,
        undefined,
        currentBranchId || currentUserProfile?.branchId || 'global',
        pdfSettings
      );
    } catch (error) {
      console.error('Fee report PDF download failed:', error);
    } finally {
      setDownloadingPdfReportId(null);
    }
  };

  const handleQuickExcelDownload = async (reportId: FeeReportCategory) => {
    setDownloadingExcelReportId(reportId);
    try {
      const reportSession = selectedSession;
      const reportData = generateLiveDatabaseReport(
        reportId,
        students || [],
        studentReceipts || [],
        classFees || [],
        feeStructures || [],
        branchName,
        reportSession,
        feeDiscounts || []
      );
      exportReportToExcel(reportData, branchName, reportSession);
      toast({
        title: 'Excel Export Ready',
        description: `Exported ${reportData.title} to Excel (.xlsx) format.`,
      });
    } catch (error: any) {
      console.error('Fee report Excel download failed:', error);
      toast({
        variant: 'destructive',
        title: 'Excel Export Failed',
        description: error?.message || 'Could not export fee report to Excel.',
      });
    } finally {
      setDownloadingExcelReportId(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const recoveryIndex = baseReportData.headers.findIndex((h) => /recovery\s*rate|percentage/i.test(h));
  const admissionIndex = baseReportData.headers.findIndex((h) => /admission\s*(no|number|id)/i.test(h) || /^adm\.?\s*no/i.test(h));
  const nameIndex = baseReportData.headers.findIndex((h) => /student\s*name|^name$/i.test(h));

  return (
    <div className="reports-hub space-y-6 animate-in fade-in duration-500 max-w-[1700px] mx-auto text-slate-900 pb-16 motion-reduce:animate-none print:p-0 print:space-y-4">
      <Tabs
        value={reportsSectionTab}
        onValueChange={(v) => setReportsSectionTab(v as 'fee_reports' | 'reconcile_registers')}
        className="space-y-6"
      >
        {/* Two Dedicated Sub-Tabs: Fee Reports vs Fee Reconcile Registers */}
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-2 shadow-xs">
          <TabsList className="h-auto flex flex-wrap gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            <TabsTrigger
              value="fee_reports"
              className="rounded-lg px-4 py-2 text-xs font-black uppercase tracking-wider gap-2 data-[state=active]:bg-slate-900 data-[state=active]:text-white"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-amber-500" />
              <span>Fee Reports</span>
              <Badge className="bg-amber-400 text-slate-950 font-black text-[10px] px-1.5 py-0">
                {FEE_REPORT_DEFINITIONS.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="reconcile_registers"
              className="rounded-lg px-4 py-2 text-xs font-black uppercase tracking-wider gap-2 data-[state=active]:bg-indigo-700 data-[state=active]:text-white"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              <span>Fee Reconcile Registers</span>
              <Badge className="bg-emerald-400 text-slate-950 font-black text-[10px] px-1.5 py-0">
                {ENHANCED_FEE_REPORT_DEFINITIONS.length}
              </Badge>
            </TabsTrigger>
          </TabsList>
          <span className="px-3 text-[11px] font-semibold text-slate-500">
            {reportsSectionTab === 'fee_reports'
              ? 'Student Ledgers, Defaulters, Concessions & Collection Reports'
              : 'Monthly Receipt Registers, Cash Deposits, Sequence Audit & Reconciliation'}
          </span>
        </div>

        {/* TAB 1: CLASSIC 15 FEE REPORTS */}
        <TabsContent value="fee_reports" className="m-0 space-y-6">
      {/* Executive Header & Export Controls (Hidden on Print) */}
      <div className="print:hidden flex flex-col gap-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-5 text-white shadow-lg lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300 border border-amber-400/30">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">
                Institutional Fee Audit Workbench
              </span>
              <Badge className="bg-white/10 text-white border-white/15 text-[10px] font-bold">
                {FEE_REPORT_DEFINITIONS.length} Audited Registers
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 w-full">
              <Input
                value={branchName}
                size={Math.max(32, (branchName || '').length + 2)}
                onChange={(e) => {
                  branchEditedRef.current = true;
                  setBranchName(e.target.value);
                }}
                className="h-8 w-full min-w-[280px] max-w-3xl rounded-none border-none bg-transparent p-0 text-base font-black tracking-tight text-white shadow-none focus-visible:ring-0 focus-visible:border-b focus-visible:border-amber-400"
                title="Branch name printed on official PDF/Excel exports — click to edit"
                placeholder="Branch / School Name"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300 font-medium">
              <span>Session {selectedSession}</span>
              <span>•</span>
              <span>Generated {baseReportData.generatedDate}</span>
              {activeReportMeta && (
                <>
                  <span>•</span>
                  <span className="text-amber-300 font-semibold">{activeReportMeta.badge}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Verification QR Widget */}
          <Dialog open={isQrModalOpen} onOpenChange={setIsQrModalOpen}>
            <DialogTrigger asChild>
              <button
                type="button"
                className="cursor-pointer group flex items-center gap-2.5 bg-white/95 text-slate-900 px-3 py-2 rounded-xl shadow-md hover:bg-white transition-all shrink-0"
              >
                {qrCodeDataUrl ? (
                  <Image
                    src={qrCodeDataUrl}
                    alt="Verification QR"
                    width={46}
                    height={46}
                    className="rounded-md"
                    unoptimized
                  />
                ) : (
                  <div className="w-11 h-11 bg-slate-100 flex items-center justify-center rounded-md text-slate-400">
                    <QrCode className="w-5 h-5 animate-pulse" />
                  </div>
                )}
                <div className="text-left">
                  <span className="block text-[9px] font-black uppercase tracking-wider text-slate-500">Audit QR Seal</span>
                  <span className="text-[11px] font-black text-slate-900 group-hover:text-amber-600 flex items-center gap-1">
                    <QrCode className="h-3 w-3" /> Preview
                  </span>
                </div>
              </button>
            </DialogTrigger>
            <DialogContent className="rounded-3xl border-slate-800 bg-slate-950 text-white max-w-md p-6">
              <DialogHeader>
                <DialogTitle className="text-xl font-black text-amber-400 flex items-center gap-2">
                  <QrCode className="h-5 w-5" /> Official Fee Audit Verification Seal
                </DialogTitle>
                <DialogDescription className="text-slate-400 text-xs">
                  Encodes branch name, active report, filtered demand, realized collection, and generation date.
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col items-center justify-center p-6 bg-white rounded-3xl my-4 text-slate-900">
                {qrCodeDataUrl && (
                  <Image src={qrCodeDataUrl} alt="Verification QR" width={220} height={220} unoptimized />
                )}
                <div className="mt-3 text-center">
                  <p className="text-xs font-black uppercase text-slate-900">{branchName}</p>
                  <p className="text-[10px] font-bold text-slate-500">{baseReportData.title}</p>
                  <p className="text-[10px] font-bold text-emerald-600 mt-1">
                    Realized: {currencyFormatter.format(effectiveStats.totalCollected)} | Recovery: {effectiveStats.recoveryRate}%
                  </p>
                </div>
              </div>
              <div className="space-y-2 text-xs text-slate-300 bg-slate-900/60 p-4 rounded-2xl border border-slate-800">
                <div className="flex justify-between">
                  <span className="text-slate-500">Audit Certificate:</span>
                  <span className="font-mono text-amber-400 text-[11px]">SGPC-AUDIT-ISO-216</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Filtered Scope:</span>
                  <span className="font-mono text-emerald-400 text-[11px] truncate max-w-[220px]">
                    {activeFiltersCount > 0 ? `${sortedRows.length} filtered rows` : 'Full Session Dataset'}
                  </span>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {/* Primary Export Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <RaiseAuditObjectionButton
              preset={{
                module: 'Fee Management',
                amount: effectiveStats.totalOutstanding,
                transactionRef: baseReportData.title,
                observation: `Fee audit discrepancy observed in ${baseReportData.title} (Session ${selectedSession}).`,
              }}
            />
            <Button
              onClick={handleDownloadExcel}
              className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md gap-2"
            >
              <FileSpreadsheet className="h-4 w-4" /> Excel (.xlsx)
            </Button>

            <Button
              onClick={handleDownloadPdf}
              className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-md gap-2"
            >
              <FileText className="h-4 w-4" /> Official PDF
            </Button>

            <Dialog open={pdfSettingsOpen} onOpenChange={setPdfSettingsOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="h-10 px-3 rounded-xl border-slate-700 bg-slate-800/80 text-white hover:bg-slate-700 text-xs font-bold gap-1.5">
                  <SlidersHorizontal className="h-4 w-4 text-amber-300" /> Layout
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Advanced PDF formatting</DialogTitle>
                  <DialogDescription>
                    Shared across fee report tabs and saved on this device. The preview updates with each setting.
                  </DialogDescription>
                </DialogHeader>
                <div className="grid gap-5 md:grid-cols-2">
                  <div className="grid content-start gap-3">
                    <Label>Paper size</Label>
                    <Select value={pdfSettings.paperSize} onValueChange={(value) => setPdfSettings((current) => ({ ...current, paperSize: value as typeof current.paperSize }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{['A4', 'A3', 'A5', 'Letter', 'Legal'].map((size) => <SelectItem key={size} value={size}>{size}</SelectItem>)}</SelectContent>
                    </Select>
                    <Label>Orientation</Label>
                    <Select value={pdfSettings.orientation} onValueChange={(value) => setPdfSettings((current) => ({ ...current, orientation: value as typeof current.orientation }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Automatic</SelectItem>
                        <SelectItem value="portrait">Portrait</SelectItem>
                        <SelectItem value="landscape">Landscape</SelectItem>
                      </SelectContent>
                    </Select>
                    <Label>Table font size: {pdfSettings.fontSize} pt</Label>
                    <Input type="range" min="6" max="14" value={pdfSettings.fontSize} onChange={(event) => setPdfSettings((current) => ({ ...current, fontSize: Number(event.target.value) }))} />
                    <Label>Margins: {pdfSettings.marginLeft} pt</Label>
                    <Input type="range" min="16" max="72" value={pdfSettings.marginLeft} onChange={(event) => setPdfSettings((current) => ({ ...current, marginLeft: Number(event.target.value), marginRight: Number(event.target.value) }))} />
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={pdfSettings.showHeader} onChange={(event) => setPdfSettings((current) => ({ ...current, showHeader: event.target.checked }))} /> Include report header
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={pdfSettings.showFooter} onChange={(event) => setPdfSettings((current) => ({ ...current, showFooter: event.target.checked }))} /> Include footer and page numbers
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={pdfSettings.zebraStriping} onChange={(event) => setPdfSettings((current) => ({ ...current, zebraStriping: event.target.checked }))} /> Alternate row shading
                    </label>
                    <Label>Header color</Label>
                    <Input type="color" value={pdfSettings.headerBgColor} onChange={(event) => setPdfSettings((current) => ({ ...current, headerBgColor: event.target.value }))} className="h-10 p-1" />
                  </div>
                  <div className="rounded-xl border bg-slate-100 p-4">
                    <p className="mb-2 text-xs font-bold text-slate-500">LIVE PREVIEW · {pdfSettings.paperSize} · {pdfSettings.orientation}</p>
                    <div className="mx-auto min-h-64 rounded bg-white p-4 shadow" style={{ maxWidth: pdfSettings.orientation === 'landscape' ? 420 : 290, fontSize: `${pdfSettings.fontSize}px` }}>
                      {pdfSettings.showHeader && (
                        <div style={{ background: pdfSettings.headerBgColor }} className="mb-3 rounded p-3 text-white">
                          <strong>{branchName || 'Institution Name'}</strong>
                          <div>{baseReportData.title}</div>
                          <small>Session {selectedSession}</small>
                        </div>
                      )}
                      <strong>Fee report preview</strong>
                      <div className="grid grid-cols-4 border-b p-1 font-bold">
                        {baseReportData.headers.slice(0, 4).map((header) => <span key={header} className="truncate">{header}</span>)}
                      </div>
                      {sortedRows.slice(0, 3).map((row, index) => (
                        <div key={index} className="grid grid-cols-4 border-b p-1" style={{ background: index % 2 === 1 && pdfSettings.zebraStriping ? '#f1f5f9' : 'white' }}>
                          {row.slice(0, 4).map((cell, cellIndex) => <span key={cellIndex} className="truncate">{String(cell)}</span>)}
                        </div>
                      ))}
                      {pdfSettings.showFooter && <div className="mt-4 border-t pt-2 text-right text-slate-500">Page 1 · Generated report</div>}
                    </div>
                  </div>
                </div>
              </DialogContent>
            </Dialog>

            <Button
              variant="outline"
              onClick={handlePrint}
              className="h-10 px-3 rounded-xl font-bold text-xs border-slate-700 bg-slate-800/80 text-white hover:bg-slate-700 gap-1.5"
              title="Print audited report table with signatory block"
            >
              <Printer className="h-4 w-4" /> Print
            </Button>

            <Button
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="h-10 px-3 rounded-xl font-bold text-xs border-slate-700 bg-slate-800/80 text-white hover:bg-slate-700 gap-1.5"
            >
              <Upload className="h-4 w-4" /> {isUploading ? 'Parsing...' : 'Upload XLS'}
            </Button>
            <input ref={fileInputRef} type="file" accept=".xlsx,.xls" onChange={handleFileUpload} className="hidden" />
          </div>
        </div>
      </div>

      {/* Data Source, Quick Report Switcher & Session Controls (Hidden on Print) */}
      <div className="print:hidden flex flex-col gap-3 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Active Report Direct Switcher */}
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <Label className="text-[11px] font-black uppercase tracking-wider text-slate-500 whitespace-nowrap">Active Report:</Label>
            <Select
              value={isUploadedMode ? 'custom' : selectedReportId}
              onValueChange={(val) => {
                if (val === 'custom') {
                  if (uploadedReportData) setDataSource('uploaded');
                  else fileInputRef.current?.click();
                } else {
                  switchReport(val as FeeReportCategory);
                }
              }}
            >
              <SelectTrigger className="w-full sm:w-[340px] h-10 rounded-xl font-bold text-xs bg-slate-50 dark:bg-slate-800 border-slate-200">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-2xl max-h-96">
                {REPORT_DOMAIN_GROUPS.map((group) => {
                  const groupDefs = FEE_REPORT_DEFINITIONS.filter(
                    (def) => FEE_REPORT_FILTER_SPECS[def.id]?.domainGroup === group
                  );
                  if (groupDefs.length === 0) return null;
                  return (
                    <React.Fragment key={group}>
                      <div className="px-2.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-slate-400 bg-slate-50 dark:bg-slate-900">
                        {group}
                      </div>
                      {groupDefs.map((def) => (
                        <SelectItem key={def.id} value={def.id} className="text-xs font-semibold">
                          {def.title}
                        </SelectItem>
                      ))}
                    </React.Fragment>
                  );
                })}
                {uploadedReportData && (
                  <SelectItem value="custom" className="text-xs font-bold text-emerald-700">
                    Uploaded: {uploadedReportData.title}
                  </SelectItem>
                )}
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setDataSource('live');
                  setSortColumnIndex(null);
                }}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5',
                  dataSource === 'live'
                    ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                )}
              >
                <Sparkles className="h-3 w-3" /> Live Database
              </button>
              {uploadedReportData && (
                <button
                  type="button"
                  onClick={() => setDataSource('uploaded')}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider transition-all flex items-center gap-1.5',
                    dataSource === 'uploaded'
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  )}
                >
                  <FileUp className="h-3 w-3" /> Uploaded XLS
                </button>
              )}
            </div>
          </div>

          {/* Academic Financial Year Sync */}
          <div className="flex items-center gap-2.5">
            <Label className="text-[11px] font-black uppercase tracking-wider text-slate-500 whitespace-nowrap">Financial Year:</Label>
            <Select
              value={selectedSession}
              onValueChange={(val) => {
                setSelectedSession(val);
                setSelectedFinancialYear(val === 'ALL' ? 'ALL' : val);
              }}
            >
              <SelectTrigger className="w-40 h-10 rounded-xl font-black text-xs bg-amber-50 dark:bg-amber-950/40 border-amber-300 text-amber-900 dark:text-amber-200">
                <SelectValue placeholder="Financial Year" />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-2xl max-h-72">
                <SelectItem value="ALL" className="font-bold">✨ All Financial Years</SelectItem>
                {getSupportedFinancialYears({ includeAll: false, pastYears: 8, futureYears: 2 }).map((fy) => (
                  <SelectItem key={fy} value={fy} className="font-bold">
                    FY {fy}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

          {/* Financial Performance KPI Highlights Ribbon */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4 reports-kpi-grid">
        <Card className="rounded-2xl border border-slate-200/80 border-l-4 border-l-blue-600 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider">Enrolled Strength</span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black tracking-tight text-slate-900 dark:text-white font-mono tabular-nums">
            {effectiveStats.totalStudents.toLocaleString('en-IN')}
          </div>
          <p className="text-[10px] font-semibold text-slate-500 mt-1">
            {sortedRows.length.toLocaleString('en-IN')} {strengthColIdx >= 0 ? 'classes' : 'rows'}{activeFiltersCount > 0 ? ` (of ${baseReportData.rows.length})` : ''}
          </p>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 border-l-4 border-l-amber-500 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider">Expected Demand</span>
            <Target className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black tracking-tight text-slate-900 dark:text-white font-mono tabular-nums">
            {currencyFormatter.format(effectiveStats.totalDemand)}
          </div>
          <p className="text-[10px] font-semibold text-slate-500 mt-1">Gross Assessment</p>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 border-l-4 border-l-emerald-500 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider">Realized Collection</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black tracking-tight text-emerald-600 font-mono tabular-nums">
            {currencyFormatter.format(effectiveStats.totalCollected)}
          </div>
          <p className="text-[10px] font-semibold text-emerald-700 mt-1">Realized into Treasury</p>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 border-l-4 border-l-rose-500 bg-white dark:bg-slate-900 p-4 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider">Outstanding Dues</span>
            <AlertCircle className="h-4 w-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black tracking-tight text-rose-600 font-mono tabular-nums">
            {currencyFormatter.format(effectiveStats.totalOutstanding)}
          </div>
          <p className="text-[10px] font-semibold text-rose-700 mt-1">Pending Recovery</p>
        </Card>

        <Card className="rounded-2xl border border-slate-200/80 border-l-4 border-l-violet-500 bg-white dark:bg-slate-900 p-4 shadow-xs col-span-2 md:col-span-4 lg:col-span-1">
          <div className="flex items-center justify-between text-slate-500 mb-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider">Recovery Rate</span>
            <BarChart3 className="h-4 w-4 text-violet-600" />
          </div>
          <div className="text-2xl font-black tracking-tight text-violet-700 dark:text-violet-400 font-mono tabular-nums">
            {effectiveStats.recoveryRate}%
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 mt-2 overflow-hidden">
            <div
              className={cn(
                'h-2 rounded-full transition-all duration-700',
                effectiveStats.recoveryRate >= 80
                  ? 'bg-emerald-500'
                  : effectiveStats.recoveryRate >= 50
                  ? 'bg-amber-500'
                  : 'bg-rose-500'
              )}
              style={{ width: `${Math.min(100, effectiveStats.recoveryRate)}%` }}
            />
          </div>
        </Card>
      </div>

      {/* Main Audited Datasheet Card */}
      <Card id="fee-live-datasheet" className="scroll-mt-24 rounded-2xl border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-md overflow-hidden print:border-none print:shadow-none">
        {/* Official Report Letterhead Header */}
        <CardHeader className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-slate-900 text-amber-300 font-black text-[9px] uppercase tracking-widest px-2.5 py-0.5 border-none">
                  {activeReportMeta?.badge || baseReportData.sourceType.toUpperCase()}
                </Badge>
                <Badge variant="outline" className="text-[10px] font-bold border-slate-300 text-slate-600 dark:text-slate-300">
                  {sortedRows.length} Record{sortedRows.length === 1 ? '' : 's'}
                </Badge>
                {sortColumnIndex !== null && (
                  <Badge variant="outline" className="print:hidden text-[10px] font-bold border-indigo-300 bg-indigo-50 text-indigo-700">
                    Sorted by {baseReportData.headers[sortColumnIndex]} ({sortDirection.toUpperCase()})
                  </Badge>
                )}
              </div>
              <CardTitle className="text-xl font-black text-slate-900 dark:text-white tracking-tight pt-1">
                {baseReportData.title}
              </CardTitle>
              <CardDescription className="text-xs text-slate-600 dark:text-slate-300">
                <strong className="text-slate-800 dark:text-slate-100">{baseReportData.branchName || 'Institution'}</strong> · Session {selectedSession} · Generated {baseReportData.generatedDate}
              </CardDescription>
              {filterSummaryText && (
                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 pt-0.5">
                  {filterSummaryText}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="hidden xl:flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950/70 px-3.5 py-2 text-[11px]">
                <div>
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">Strength</span>
                  <span className="font-mono font-black text-slate-900 dark:text-white">{effectiveStats.totalStudents.toLocaleString('en-IN')}</span>
                </div>
                <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
                <div>
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">Realized</span>
                  <span className="font-mono font-black text-emerald-700 dark:text-emerald-400">{currencyFormatter.format(effectiveStats.totalCollected)}</span>
                </div>
                <div className="h-6 w-px bg-slate-200 dark:bg-slate-700" />
                <div>
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">Pending</span>
                  <span className="font-mono font-black text-rose-600 dark:text-rose-400">{currencyFormatter.format(effectiveStats.totalOutstanding)}</span>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsCompactRows((v) => !v)}
                className="print:hidden h-8 px-2.5 rounded-lg text-[11px] font-bold border-slate-300 dark:border-slate-700"
                title="Toggle compact or comfortable table row spacing"
              >
                {isCompactRows ? 'Comfortable View' : 'Compact View'}
              </Button>
            </div>
          </div>

          {/* Report-Specific Tailored Filter Bar (Hidden on Print) */}
          <div className="print:hidden mt-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-4 space-y-3 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                  <Filter className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="text-xs font-black text-slate-800 dark:text-slate-100">{filterSpec.profileTitle}</p>
                  <p className="text-[10px] text-slate-500">{filterSpec.profileSubtitle}</p>
                </div>
              </div>
              {activeFiltersCount > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetAllFilters}
                  className="h-7 px-2.5 rounded-lg border-amber-300 text-amber-900 bg-amber-50 hover:bg-amber-100 font-bold text-[11px] gap-1 self-start sm:self-center"
                >
                  <RotateCcw className="h-3 w-3" />
                  Clear Filters ({activeFiltersCount})
                </Button>
              )}
            </div>

            {/* Domain-Specific Primary Filters Row */}
            <div className="flex flex-wrap items-center gap-2">
              {hasControl('search') && (
                <div className="relative w-full sm:w-64">
                  <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={filters.searchQuery}
                    onChange={(e) => updateFilter('searchQuery', e.target.value)}
                    placeholder={filterSpec.searchPlaceholder}
                    className="h-9 pl-9 pr-3 rounded-xl text-xs bg-slate-50/70 dark:bg-slate-900 border-slate-200"
                  />
                </div>
              )}

              {hasControl('class') && (
                <Select value={filters.classFilter} onValueChange={(v) => updateFilter('classFilter', v)}>
                  <SelectTrigger className="w-36 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="All Classes" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl max-h-64">
                    <SelectItem value="all" className="font-bold">All Classes</SelectItem>
                    {voiceClass && filters.classFilter === voiceClass && !availableClasses.includes(voiceClass) && <SelectItem value={voiceClass}>Class {voiceClass}</SelectItem>}
                    {availableClasses.map((cls) => (
                      <SelectItem key={cls} value={cls}>{cls}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('section') && availableSections.length > 0 && (
                <Select value={filters.sectionFilter} onValueChange={(v) => updateFilter('sectionFilter', v)}>
                  <SelectTrigger className="w-28 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Section" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Sections</SelectItem>
                    {availableSections.map((sec) => (
                      <SelectItem key={sec} value={sec}>Sec {sec}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('feeStructure') && (
                <Select value={filters.feeStructureFilter} onValueChange={(v) => updateFilter('feeStructureFilter', v)}>
                  <SelectTrigger className="w-44 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Fee Structure" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl max-h-64">
                    <SelectItem value="all" className="font-bold">All Fee Structures</SelectItem>
                    {availableFeeStructures.map((fs) => (
                      <SelectItem key={fs} value={fs}>{fs}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('feeHead') && (
                <Select value={filters.feeHeadFilter} onValueChange={(v) => updateFilter('feeHeadFilter', v)}>
                  <SelectTrigger className="w-44 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="All Fee Heads" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl max-h-64">
                    <SelectItem value="all" className="font-bold">All Fee Heads</SelectItem>
                    {availableFeeHeads.map((head) => (
                      <SelectItem key={head} value={head}>{head}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('recoveryBand') && (
                <Select value={filters.recoveryBandFilter} onValueChange={(v) => updateFilter('recoveryBandFilter', v)}>
                  <SelectTrigger className="w-44 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Recovery Performance" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Recovery Rates</SelectItem>
                    <SelectItem value="critical" className="font-semibold text-rose-600">Critical (&lt; 50%)</SelectItem>
                    <SelectItem value="moderate" className="font-semibold text-amber-600">Moderate (50% – 79%)</SelectItem>
                    <SelectItem value="healthy" className="font-semibold text-emerald-600">Healthy (80% – 100%)</SelectItem>
                    <SelectItem value="uncollected" className="font-semibold text-slate-600">Uncollected (0%)</SelectItem>
                  </SelectContent>
                </Select>
              )}

              {hasControl('dueSeverity') && (
                <Select value={filters.dueSeverityFilter} onValueChange={(v) => updateFilter('dueSeverityFilter', v)}>
                  <SelectTrigger className="w-48 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Arrears Bracket" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Students</SelectItem>
                    <SelectItem value="only_dues" className="font-semibold text-rose-600">Only With Pending Dues (&gt; ₹0)</SelectItem>
                    <SelectItem value="zero_paid" className="font-semibold text-rose-700">Zero Collection (0% Paid)</SelectItem>
                    <SelectItem value="under_50" className="font-semibold text-amber-600">Under 50% Recovered</SelectItem>
                    <SelectItem value="cleared" className="font-semibold text-emerald-600">Fully Cleared (₹0 Due)</SelectItem>
                  </SelectContent>
                </Select>
              )}

              {hasControl('status') && (
                <Select value={filters.statusFilter} onValueChange={(v) => updateFilter('statusFilter', v)}>
                  <SelectTrigger className="w-36 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="All Status" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Status</SelectItem>
                    {availableStatuses.map((st) => (
                      <SelectItem key={st} value={st} className="font-bold">
                        {st}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('delveUnpaid') && (
                <Button
                  type="button"
                  variant={filters.statusFilter === 'UNPAID' ? 'default' : 'outline'}
                  onClick={() => updateFilter('statusFilter', filters.statusFilter === 'UNPAID' ? 'all' : 'UNPAID')}
                  className={cn(
                    'h-9 px-3 rounded-xl text-xs font-black uppercase tracking-wider gap-1.5',
                    filters.statusFilter === 'UNPAID'
                      ? 'bg-rose-600 text-white hover:bg-rose-700'
                      : 'border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300'
                  )}
                >
                  <FileWarning className="h-3.5 w-3.5" />
                  <span>{filters.statusFilter === 'UNPAID' ? 'Viewing Unpaid' : 'Only Unpaid'}</span>
                </Button>
              )}

              {hasControl('mode') && (
                <Select value={filters.modeFilter} onValueChange={(v) => updateFilter('modeFilter', v)}>
                  <SelectTrigger className="w-36 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="All Modes" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Modes</SelectItem>
                    <SelectItem value="Cash" className="font-bold">Cash</SelectItem>
                    <SelectItem value="UPI" className="font-bold">UPI / Online</SelectItem>
                    <SelectItem value="Cheque" className="font-bold">Cheque</SelectItem>
                    <SelectItem value="NEFT" className="font-bold">NEFT / Bank</SelectItem>
                    <SelectItem value="Card" className="font-bold">Card</SelectItem>
                  </SelectContent>
                </Select>
              )}

              {hasControl('concession') && (
                <Select value={filters.concessionFilter} onValueChange={(v) => updateFilter('concessionFilter', v)}>
                  <SelectTrigger className="w-44 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="All Concessions" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl max-h-64">
                    <SelectItem value="all" className="font-bold">All Concessions</SelectItem>
                    {availableConcessions.map((cnc) => (
                      <SelectItem key={cnc} value={cnc}>{cnc}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('concessionType') && (
                <Select value={filters.concessionTypeFilter} onValueChange={(v) => updateFilter('concessionTypeFilter', v)}>
                  <SelectTrigger className="w-36 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Concession Type" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Types</SelectItem>
                    <SelectItem value="Percentage" className="font-semibold">Percentage (%)</SelectItem>
                    <SelectItem value="Fixed" className="font-semibold">Fixed Amount (₹)</SelectItem>
                  </SelectContent>
                </Select>
              )}

              {hasControl('route') && (
                <Select value={filters.routeFilter} onValueChange={(v) => updateFilter('routeFilter', v)}>
                  <SelectTrigger className="w-40 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="All Bus Routes" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl max-h-64">
                    <SelectItem value="all" className="font-bold">All Routes / Vans</SelectItem>
                    {availableRoutes.map((rt) => (
                      <SelectItem key={rt} value={rt}>{rt}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('busStop') && availableBusStops.length > 0 && (
                <Select value={filters.busStopFilter} onValueChange={(v) => updateFilter('busStopFilter', v)}>
                  <SelectTrigger className="w-40 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="All Bus Stops" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl max-h-64">
                    <SelectItem value="all" className="font-bold">All Bus Stops</SelectItem>
                    {availableBusStops.map((st) => (
                      <SelectItem key={st} value={st}>{st}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('channelFocus') && (
                <Select value={filters.channelFocusFilter} onValueChange={(v) => updateFilter('channelFocusFilter', v)}>
                  <SelectTrigger className="w-44 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Collection Channel" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Fiscal Months</SelectItem>
                    <SelectItem value="active_months" className="font-semibold">Active Months Only (&gt; ₹0)</SelectItem>
                    <SelectItem value="cash_heavy" className="font-semibold">Cash Dominant Months</SelectItem>
                    <SelectItem value="digital_heavy" className="font-semibold">Online / Bank Dominant</SelectItem>
                  </SelectContent>
                </Select>
              )}

              {hasControl('transportPresence') && (
                <Select value={filters.transportPresenceFilter} onValueChange={(v) => updateFilter('transportPresenceFilter', v)}>
                  <SelectTrigger className="w-44 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Transport Setup" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Students</SelectItem>
                    <SelectItem value="enrolled" className="font-semibold">Transport Enrolled Only</SelectItem>
                    <SelectItem value="self" className="font-semibold">Self / No Transport</SelectItem>
                  </SelectContent>
                </Select>
              )}

              {hasControl('reversedBy') && availableReversedBy.length > 0 && (
                <Select value={filters.reversedByFilter} onValueChange={(v) => updateFilter('reversedByFilter', v)}>
                  <SelectTrigger className="w-44 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Reversed By Authority" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Authorities</SelectItem>
                    {availableReversedBy.map((auth) => (
                      <SelectItem key={auth} value={auth}>{auth}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('pendingFocusMonth') && (
                <Select value={filters.pendingFocusMonthFilter} onValueChange={(v) => updateFilter('pendingFocusMonthFilter', v)}>
                  <SelectTrigger className="w-48 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Pending Focus Month" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All 12 Months</SelectItem>
                    {FISCAL_MONTHS.map((m) => (
                      <SelectItem key={m} value={m}>Pending in {m} (&gt; ₹0)</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('dailyFocus') && (
                <Select value={filters.dailyFocusFilter} onValueChange={(v) => updateFilter('dailyFocusFilter', v)}>
                  <SelectTrigger className="w-48 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Head / Mode Focus" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Daily Heads &amp; Modes</SelectItem>
                    <SelectItem value="tuition" className="font-semibold">Tuition Fee &gt; ₹0</SelectItem>
                    <SelectItem value="annual" className="font-semibold">Annual Charges &gt; ₹0</SelectItem>
                    <SelectItem value="transport" className="font-semibold">Transport Fee &gt; ₹0</SelectItem>
                    <SelectItem value="fine" className="font-semibold">Late Fine &gt; ₹0</SelectItem>
                    <SelectItem value="cash" className="font-semibold">Cash Receipts &gt; ₹0</SelectItem>
                    <SelectItem value="upi" className="font-semibold">UPI / Online &gt; ₹0</SelectItem>
                    <SelectItem value="cheque" className="font-semibold">Cheque &gt; ₹0</SelectItem>
                    <SelectItem value="neft" className="font-semibold">NEFT / Bank &gt; ₹0</SelectItem>
                  </SelectContent>
                </Select>
              )}

              {hasControl('feeComponent') && (
                <Select value={filters.feeComponentFilter} onValueChange={(v) => updateFilter('feeComponentFilter', v)}>
                  <SelectTrigger className="w-44 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Fee Component" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Components</SelectItem>
                    <SelectItem value="tuition" className="font-semibold">Includes Tuition Fee</SelectItem>
                    <SelectItem value="annual" className="font-semibold">Includes Annual Charges</SelectItem>
                    <SelectItem value="transport" className="font-semibold">Includes Transport Fee</SelectItem>
                    <SelectItem value="fine" className="font-semibold">Includes Late Fine</SelectItem>
                    <SelectItem value="discount" className="font-semibold">Includes Discount</SelectItem>
                  </SelectContent>
                </Select>
              )}

              {hasControl('month') && (
                <Select value={filters.monthFilter} onValueChange={(v) => updateFilter('monthFilter', v)}>
                  <SelectTrigger className="w-32 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="All Months" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Months</SelectItem>
                    {FISCAL_MONTHS.map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('year') && (
                <Select value={filters.yearFilter} onValueChange={(v) => updateFilter('yearFilter', v)}>
                  <SelectTrigger className="w-28 h-9 rounded-xl text-xs font-bold bg-slate-50/70 dark:bg-slate-900 border-slate-200">
                    <SelectValue placeholder="Year" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl shadow-xl">
                    <SelectItem value="all" className="font-bold">All Years</SelectItem>
                    {['2027', '2026', '2025', '2024'].map((yr) => (
                      <SelectItem key={yr} value={yr} className="font-bold">{yr}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasControl('columnFilter') && (
                <div className="flex items-center gap-1 bg-amber-50/60 dark:bg-slate-800/80 p-1 rounded-xl border border-amber-200/60 dark:border-slate-700">
                  <Select value={filters.selectedColumnFilter} onValueChange={(v) => updateFilter('selectedColumnFilter', v)}>
                    <SelectTrigger className="w-36 h-7 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-900 border-amber-200">
                      <SelectValue placeholder="Column..." />
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      <SelectItem value="all">Any Column</SelectItem>
                      {baseReportData.headers.map((h, idx) => (
                        <SelectItem key={idx} value={String(idx)}>{h}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {filters.selectedColumnFilter !== 'all' && (
                    <Input
                      value={filters.columnSearchQuery}
                      onChange={(e) => updateFilter('columnSearchQuery', e.target.value)}
                      placeholder={`Value in ${baseReportData.headers[Number(filters.selectedColumnFilter)] || 'column'}...`}
                      className="h-7 w-36 text-[11px] bg-white dark:bg-slate-900 border-amber-200"
                    />
                  )}
                </div>
              )}

              {hasControl('amountRange') && (
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 px-2 py-1">
                  <span className="text-[10px] font-bold text-slate-500 whitespace-nowrap">{filterSpec.amountLabel}:</span>
                  <Input
                    aria-label="Minimum amount"
                    type="number"
                    min="0"
                    value={filters.minAmount}
                    onChange={(e) => updateFilter('minAmount', e.target.value)}
                    placeholder="Min"
                    className="h-7 w-20 rounded-lg text-xs bg-white dark:bg-slate-950 border-slate-200 px-2"
                  />
                  <span className="text-slate-400 text-xs">–</span>
                  <Input
                    aria-label="Maximum amount"
                    type="number"
                    min="0"
                    value={filters.maxAmount}
                    onChange={(e) => updateFilter('maxAmount', e.target.value)}
                    placeholder="Max"
                    className="h-7 w-20 rounded-lg text-xs bg-white dark:bg-slate-950 border-slate-200 px-2"
                  />
                </div>
              )}
            </div>

            {/* Report-Scoped Date Range Sub-Bar (Shown only when applicable to this report) */}
            {hasControl('dateRange') && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-amber-500" /> {filterSpec.dateLabel || 'Date Range'}:
                </span>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="date"
                    value={filters.startDate}
                    onChange={(e) => updateFilter('startDate', e.target.value)}
                    className="h-8 w-36 rounded-lg text-[11px] bg-slate-50 border-slate-200 py-0"
                  />
                  <span className="text-slate-400 text-xs">to</span>
                  <Input
                    type="date"
                    value={filters.endDate}
                    onChange={(e) => updateFilter('endDate', e.target.value)}
                    className="h-8 w-36 rounded-lg text-[11px] bg-slate-50 border-slate-200 py-0"
                  />
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const range = getPresetDateRange('today');
                      setFilters((prev) => ({ ...prev, ...range }));
                      setCurrentPage(1);
                    }}
                    className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const range = getPresetDateRange('this_month');
                      setFilters((prev) => ({ ...prev, ...range }));
                      setCurrentPage(1);
                    }}
                    className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                  >
                    This Month
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const range = getPresetDateRange('this_year');
                      setFilters((prev) => ({ ...prev, ...range }));
                      setCurrentPage(1);
                    }}
                    className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                  >
                    This Year
                  </button>
                  {(filters.startDate || filters.endDate) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilters((prev) => ({ ...prev, startDate: '', endDate: '' }));
                        setCurrentPage(1);
                      }}
                      className="px-2 py-1 rounded-md text-[10px] font-bold text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      Clear Dates
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Active Filter Chips */}
            {activeChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mr-1">Active:</span>
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => removeChip(chip.key)}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-100/90 dark:bg-amber-950/60 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-200 transition-colors"
                  >
                    <span>{chip.label}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </CardHeader>

        {/* Audited Data Table */}
        <CardContent className="p-0 overflow-x-auto max-h-[680px] overflow-y-auto print:max-h-none print:overflow-visible">
          {filteredTotals.invalidValueCount > 0 && (
            <div role="alert" className="m-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
              {filteredTotals.invalidValueCount} invalid additive value(s) found. Financial totals and KPI summaries are withheld; exported reports will be marked incomplete.
            </div>
          )}
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shadow-2xs">
              <TableRow className="border-none">
                {baseReportData.headers.map((head, idx) => {
                  const column = baseReportData.columnContracts[idx];
                  const isNumericHeader = column?.type === 'currency' || column?.type === 'number' || column?.type === 'percentage';
                  const isSorted = sortColumnIndex === idx;
                  return (
                    <TableHead
                      key={idx}
                      onClick={() => handleSortColumn(idx)}
                      className={cn(
                        'text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 py-3.5 whitespace-nowrap cursor-pointer select-none hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors',
                        isNumericHeader ? 'text-right' : 'text-left'
                      )}
                      title={`Sort by ${head}`}
                    >
                      <span className={cn('inline-flex items-center gap-1', isNumericHeader && 'flex-row-reverse')}>
                        <span>{head}</span>
                        {isSorted ? (
                          sortDirection === 'asc' ? (
                            <ArrowUp className="h-3 w-3 text-amber-600 shrink-0" />
                          ) : (
                            <ArrowDown className="h-3 w-3 text-amber-600 shrink-0" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 text-slate-400 opacity-60 shrink-0 print:hidden" />
                        )}
                      </span>
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedRows.length > 0 ? (
                paginatedRows.map((row, rIdx) => (
                  <TableRow
                    key={rIdx}
                    className={cn(
                      'hover:bg-amber-50/40 dark:hover:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800 transition-colors',
                      rIdx % 2 === 1 && 'bg-slate-50/40 dark:bg-slate-900/40'
                    )}
                  >
                    {row.map((cell, cIdx) => {
                      const cellStr = String(cell ?? '').trim();
                      const header = String(baseReportData.headers[cIdx] || '');
                      const column = baseReportData.columnContracts[cIdx];
                      const isMoneyColumn = column?.type === 'currency';
                      const isNumericColumn = isMoneyColumn || column?.type === 'number' || column?.type === 'percentage';
                      const isRecoveryCell = cIdx === recoveryIndex;
                      const admission = admissionIndex >= 0 ? String(row[admissionIndex] ?? '').trim() : '';
                      const name = nameIndex >= 0 ? String(row[nameIndex] ?? '').trim() : '';
                      const matchingStudents =
                        dataSource === 'live' && (admission || name)
                          ? (students || []).filter((student) =>
                              admission
                                ? String(student.admissionNo || '').trim() === admission
                                : name && student.name.trim().toLowerCase() === name.toLowerCase()
                            )
                          : [];
                      const targetStudentId = matchingStudents.length === 1 ? matchingStudents[0].id : null;
                      const isStatus = ['PAID', 'UNPAID', 'PARTIAL', 'CLEARED', 'PENDING', 'REVERSED', 'NO FEE SETUP', 'AUDITED & VERIFIED'].includes(cellStr.toUpperCase());

                      if (isRecoveryCell && cellStr !== '—' && cellStr !== '-') {
                        const pct = Math.max(0, Math.min(100, toFeeNumber(cell)));
                        return (
                          <TableCell key={cIdx} className="text-xs py-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-2 justify-end">
                              <div className="w-14 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden print:hidden">
                                <div
                                  className={cn(
                                    'h-full rounded-full',
                                    pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                                  )}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                              <span
                                className={cn(
                                  'font-mono font-bold tabular-nums',
                                  pct >= 80 ? 'text-emerald-700' : pct >= 50 ? 'text-amber-700' : 'text-rose-700'
                                )}
                              >
                                {pct}%
                              </span>
                            </div>
                          </TableCell>
                        );
                      }

                      return (
                        <TableCell
                          key={cIdx}
                          className={cn(
                            'text-xs font-medium whitespace-nowrap',
                            isCompactRows ? 'py-1.5' : 'py-3',
                            isNumericColumn && 'text-right font-mono tabular-nums'
                          )}
                        >
                          {isMoneyColumn && targetStudentId && onOpenStudent ? (
                            <button
                              type="button"
                              className="font-mono font-bold tabular-nums text-orange-700 underline underline-offset-2 hover:text-orange-900"
                              title="Open student fee dashboard"
                              onClick={() => onOpenStudent(targetStudentId)}
                            >
                              {typeof cell === 'number' ? currencyFormatter.format(Number(cell)) : cellStr || '—'}
                            </button>
                          ) : isStatus ? (
                            <Badge
                              className={cn(
                                'font-black text-[9px] uppercase px-2 py-0.5 border-none',
                                ['PAID', 'CLEARED', 'AUDITED & VERIFIED'].includes(cellStr.toUpperCase())
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : cellStr.toUpperCase() === 'PARTIAL'
                                  ? 'bg-amber-100 text-amber-800'
                                  : cellStr.toUpperCase() === 'NO FEE SETUP'
                                  ? 'bg-slate-100 text-slate-600'
                                  : 'bg-rose-100 text-rose-800'
                              )}
                            >
                              {cellStr}
                            </Badge>
                          ) : typeof cell === 'number' ? (
                            <span className={cn('font-mono tabular-nums', isMoneyColumn ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-300')}>
                              {isMoneyColumn ? currencyFormatter.format(Number(cell)) : Number(cell).toLocaleString('en-IN')}
                            </span>
                          ) : (
                            <span>{cellStr || '—'}</span>
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={baseReportData.headers.length || 6} className="h-56 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 text-slate-500">
                      <Filter className="h-8 w-8 text-slate-300" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                        No records match the selected filters
                      </p>
                      <p className="text-xs text-slate-400">
                        {activeFiltersCount > 0
                          ? `Try clearing one of your ${activeFiltersCount} active filter(s) for ${baseReportData.title}.`
                          : 'No records exist yet for this branch and session.'}
                      </p>
                      {activeFiltersCount > 0 && (
                        <Button variant="outline" size="sm" onClick={resetAllFilters} className="mt-2 h-8 text-xs font-bold gap-1.5">
                          <RotateCcw className="h-3.5 w-3.5" /> Reset All Filters
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>

            {/* Summary Footer */}
            {sortedRows.length > 0 && filteredTotals.invalidValueCount === 0 && (
              <TableFooter className="bg-slate-900 text-white font-black text-xs">
                <TableRow className="border-none hover:bg-slate-900">
                  {baseReportData.headers.map((header, index) => {
                    const column = baseReportData.columnContracts[index];
                    const isCountCol = column?.aggregation === 'count';
                    const isRecoveryCol = column?.financialRole === 'recoveryRate';
                    const countSum = isCountCol ? filteredTotals.columnTotals[index] : 0;
                    return (
                      <TableCell
                        key={index}
                        className={cn(
                          'py-4 whitespace-nowrap',
                          index === 0 ? 'uppercase tracking-wider text-amber-400 text-left' : 'text-right font-mono tabular-nums'
                        )}
                      >
                        {index === 0
                          ? `TOTAL · ${sortedRows.length} row${sortedRows.length === 1 ? '' : 's'}`
                          : isCountCol
                          ? countSum.toLocaleString('en-IN')
                          : isRecoveryCol
                          ? `${effectiveStats.recoveryRate}%`
                          : filteredTotals.additive[index] && filteredTotals.columnTotals[index] !== 0
                          ? (
                            <button
                              type="button"
                              onClick={() => setBreakdownColumn(index)}
                              className="rounded-[2px] underline decoration-dotted decoration-amber-400/70 underline-offset-2 hover:text-amber-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400"
                              title="Inspect the source rows"
                              aria-label={`Inspect the source rows of the ${header} total`}
                            >
                              {currencyFormatter.format(filteredTotals.columnTotals[index])}
                            </button>
                          )
                          : ''}
                      </TableCell>
                    );
                  })}
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </CardContent>

        {breakdownColumn !== null && (
          <FigureBreakdownDialog
            open
            onOpenChange={(open) => {
              if (!open) setBreakdownColumn(null);
            }}
            breakdown={buildFigureBreakdown({
              title: baseReportData.title,
              headers: baseReportData.headers,
              rows: sortedRows,
              columnIndex: breakdownColumn,
              total: filteredTotals.columnTotals[breakdownColumn] ?? 0,
            })}
          />
        )}

        {/* Official Print Signatory Footer (Printed cleanly below table) */}
        <div className="hidden print:grid grid-cols-3 gap-6 px-6 py-8 border-t border-slate-300 text-center text-xs text-slate-800">
          <div className="pt-8 border-t border-slate-400 font-bold">Bursar / Cashier (Fee Counter)</div>
          <div className="pt-8 border-t border-slate-400 font-bold">Superintendent / Accountant (Audit Section)</div>
          <div className="pt-8 border-t border-slate-400 font-bold">Principal / Director (Head of Institution)</div>
        </div>

        {/* Pagination Controls (Hidden on Print) */}
        <CardFooter className="print:hidden p-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/40 dark:bg-slate-900/40">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Rows per page:</span>
            <Select value={String(pageSize)} onValueChange={(val) => setPageSize(Number(val))}>
              <SelectTrigger className="w-16 h-8 text-xs font-bold rounded-lg bg-white dark:bg-slate-900 border-slate-200">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl shadow-lg">
                <SelectItem value="15">15</SelectItem>
                <SelectItem value="25">25</SelectItem>
                <SelectItem value="50">50</SelectItem>
                <SelectItem value="100">100</SelectItem>
              </SelectContent>
            </Select>
            <span>
              of {sortedRows.length} rows (Page {currentPage} of {totalPages})
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="h-8 w-8 p-0 rounded-lg text-slate-600"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              const pNum = i + 1;
              return (
                <Button
                  key={pNum}
                  variant={currentPage === pNum ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setCurrentPage(pNum)}
                  className={cn(
                    'h-8 w-8 p-0 rounded-lg text-xs font-black',
                    currentPage === pNum ? 'bg-slate-900 text-white' : 'text-slate-600'
                  )}
                >
                  {pNum}
                </Button>
              );
            })}

            <Button
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="h-8 w-8 p-0 rounded-lg text-slate-600"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardFooter>
      </Card>

      {/* Report Catalogue Grid (Exact 15 Existing Reports, Hidden on Print) */}
      <section className="print:hidden space-y-4" aria-labelledby="fee-report-catalog-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 id="fee-report-catalog-title" className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
              Fee Report Registers
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Select any register to inspect with its dedicated filters, or export directly to Excel / QR-verified PDF.
            </p>
          </div>
          <Badge variant="outline" className="w-fit border-slate-300 text-xs font-bold">
            {FEE_REPORT_DEFINITIONS.length} registers available
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {FEE_REPORT_DEFINITIONS.map((def) => {
            const isSelected = selectedReportId === def.id && dataSource !== 'uploaded';
            const spec = FEE_REPORT_FILTER_SPECS[def.id];
            const isDownloading = downloadingPdfReportId === def.id;
            const isDownloadingExcel = downloadingExcelReportId === def.id;
            return (
              <Card
                key={def.id}
                className={cn(
                  'group overflow-hidden rounded-2xl border bg-white shadow-sm transition-all dark:bg-slate-900',
                  isSelected
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-slate-200 hover:border-indigo-300 hover:shadow-md dark:border-slate-800'
                )}
              >
                <CardHeader className="pb-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Badge variant="outline" className={cn('max-w-[75%] truncate text-[10px]', def.accentColor)}>
                      {def.badge}
                    </Badge>
                    {isSelected && <Badge className="bg-indigo-600 text-white">Active</Badge>}
                  </div>
                  <CardTitle className="text-base leading-snug">{def.title}</CardTitle>
                  <CardDescription className="line-clamp-2 min-h-10 text-xs">{def.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pt-0">
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <span className="truncate font-medium">{spec?.profileTitle || def.sourceFile}</span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400">
                      {spec?.controls.length || 0} filters
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <Button
                      type="button"
                      variant={isSelected ? 'default' : 'outline'}
                      className="h-9 min-w-0 px-2 gap-1 text-[11px] font-bold"
                      onClick={() => {
                        switchReport(def.id);
                        document.getElementById('fee-live-datasheet')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                    >
                      <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{isSelected ? 'Viewing' : 'Open'}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isDownloadingExcel}
                      className="h-9 min-w-0 px-2 gap-1 text-[11px] font-bold border-emerald-300 text-emerald-800 hover:bg-emerald-50 dark:border-emerald-700 dark:text-emerald-300 dark:hover:bg-emerald-950"
                      onClick={() => handleQuickExcelDownload(def.id)}
                      title="Export Report Data as Excel (.xlsx)"
                    >
                      {isDownloadingExcel ? (
                        <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      ) : (
                        <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      )}
                      <span className="truncate">Excel</span>
                    </Button>
                    <Button
                      type="button"
                      disabled={isDownloading}
                      className="h-9 min-w-0 px-2 gap-1 bg-amber-500 text-[11px] font-black text-slate-950 hover:bg-amber-400"
                      onClick={() => handleQuickPdfDownload(def.id)}
                      title="Download QR-Enabled Official PDF"
                    >
                      {isDownloading ? (
                        <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="truncate">{isDownloading ? '...' : 'PDF'}</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>
        </TabsContent>

        {/* TAB 2: FEE RECONCILE REGISTERS (9 AUTOMATED REGISTERS) */}
        <TabsContent value="reconcile_registers" className="m-0 space-y-6">
          <div id="fee-reconcile-live-panel" className="scroll-mt-24">
            <FeeReconciliationReportsPanel
              activeReportId={activeEnhancedReportId}
              onSelectReport={switchEnhancedReport}
              onOpenStudent={onOpenStudent}
            />
          </div>

          <section className="print:hidden space-y-4" aria-labelledby="fee-recon-catalog-title">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h3 id="fee-recon-catalog-title" className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  Fee Reconcile Registers Catalogue
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Live automation connecting Fee Hub receipts, Cash in Hand custody, Bank deposits, Sequence audit &amp; Exception detection.
                </p>
              </div>
              <Badge variant="outline" className="w-fit border-amber-300 text-amber-800 bg-amber-50 text-xs font-bold">
                {ENHANCED_FEE_REPORT_DEFINITIONS.length} reconcile registers
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {ENHANCED_FEE_REPORT_DEFINITIONS.map((def) => {
                const isSelected = activeEnhancedReportId === def.id;
                return (
                  <Card
                    key={def.id}
                    className={cn(
                      'group overflow-hidden rounded-2xl border bg-white shadow-sm transition-all dark:bg-slate-900',
                      isSelected
                        ? 'border-amber-500 ring-2 ring-amber-500/20'
                        : 'border-slate-200 hover:border-amber-300 hover:shadow-md dark:border-slate-800'
                    )}
                  >
                    <CardHeader className="pb-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <Badge variant="outline" className="max-w-[75%] truncate text-[10px] border-amber-300 bg-amber-50 text-amber-900">
                          {def.badge}
                        </Badge>
                        {isSelected && <Badge className="bg-amber-500 text-slate-950 font-black">Active</Badge>}
                      </div>
                      <CardTitle className="text-base leading-snug">{def.title}</CardTitle>
                      <CardDescription className="line-clamp-2 min-h-10 text-xs">{def.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-0">
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <span className="truncate font-medium">{def.punjabiTitle}</span>
                        <span className="shrink-0 font-mono text-[10px] text-emerald-700 font-bold">LIVE SYNC</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <Button
                          type="button"
                          variant={isSelected ? 'default' : 'outline'}
                          className="h-9 min-w-0 px-2 gap-1 text-[11px] font-bold"
                          onClick={() => {
                            switchEnhancedReport(def.id);
                            setTimeout(() => {
                              document.getElementById('fee-reconcile-live-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }, 40);
                          }}
                        >
                          <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{isSelected ? 'Viewing' : 'Open'}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="h-9 min-w-0 px-2 gap-1 text-[11px] font-bold border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                          onClick={() => {
                            const built = generateReconciliationReport(def.id, {
                              students,
                              studentReceipts,
                              classFees,
                              feeStructures,
                              branchName,
                              branchId: currentBranchId || currentUserProfile?.branchId,
                              filters: { session: selectedSession },
                            });
                            exportEnhancedFeeReportToExcel(built);
                          }}
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span className="truncate">Excel</span>
                        </Button>
                        <Button
                          type="button"
                          className="h-9 min-w-0 px-2 gap-1 bg-amber-500 text-[11px] font-black text-slate-950 hover:bg-amber-400"
                          onClick={async () => {
                            const built = generateReconciliationReport(def.id, {
                              students,
                              studentReceipts,
                              classFees,
                              feeStructures,
                              branchName,
                              branchId: currentBranchId || currentUserProfile?.branchId,
                              filters: { session: selectedSession },
                            });
                            await exportEnhancedFeeReportToPdf(built, currentBranchId || currentUserProfile?.branchId);
                          }}
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">PDF</span>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
