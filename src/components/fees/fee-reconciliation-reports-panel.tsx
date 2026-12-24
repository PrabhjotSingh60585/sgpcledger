'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { useFinancialYear, getSupportedFinancialYears } from '@/context/financial-year-context';
import { useToast } from '@/hooks/use-toast';
import {
  ENHANCED_FEE_REPORT_DEFINITIONS,
  generateReconciliationReport,
  exportEnhancedFeeReportToExcel,
  exportEnhancedFeeReportToPdf,
  type BuiltReconciliationReport,
  type EnhancedFeeReportId,
  type FeeBankDepositInput,
  type FeeHandoverInput,
  type ReceiptDrilldownDetail,
  type ReconciliationFilters,
  type ReconciliationJournalInput,
} from '@/lib/fee-receipt-reconciliation-engine';
import { isFeeCountColumn, isFeeMoneyColumn, toFeeNumber } from '@/lib/fee-report-totals';
import { resolvePortalId } from '@/lib/portal-registry';
import { RaiseAuditObjectionButton } from '@/components/audit/audit-objection-dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Filter,
  Landmark,
  Maximize2,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const INR = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

const FISCAL_MONTHS = [
  'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December', 'January', 'February', 'March',
];

function readLocalArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function FeeReconciliationReportsPanel({
  activeReportId,
  onSelectReport,
  onOpenStudent,
  forcedBranchId,
}: {
  activeReportId: EnhancedFeeReportId;
  onSelectReport?: (id: EnhancedFeeReportId) => void;
  onOpenStudent?: (studentId: string) => void;
  forcedBranchId?: string;
}) {
  const { toast } = useToast();
  const { selectedFinancialYear, setSelectedFinancialYear } = useFinancialYear();
  const {
    students = [],
    studentReceipts = [],
    classFees = [],
    feeStructures = [],
    branches = [],
    bankDetails = [],
    bankStatementTransactions = [],
    currentUser,
    currentUserProfile,
    currentBranchId,
    selectedUserIdForAdmin,
    currentUserRole,
    isSuperAdmin,
    isExecutive,
  } = useData();

  const resolvedBranchId = React.useMemo(() => {
    if (forcedBranchId) return forcedBranchId;
    const portalId = resolvePortalId(currentUserRole, currentUserProfile?.role);
    const isCentral =
      isSuperAdmin ||
      isExecutive ||
      String(currentUserRole || '').toLowerCase() === 'admin' ||
      portalId === 'auditor' ||
      portalId === 'head_office' ||
      portalId === 'secretary_education' ||
      portalId === 'assistant_director' ||
      portalId === 'developer';
    if (isCentral && selectedUserIdForAdmin && selectedUserIdForAdmin !== 'ALL') {
      return selectedUserIdForAdmin;
    }
    if (isCentral && (!currentBranchId || currentBranchId === 'central')) {
      return 'ALL';
    }
    return currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || 'branch';
  }, [forcedBranchId, isSuperAdmin, isExecutive, currentUserRole, selectedUserIdForAdmin, currentBranchId, currentUserProfile]);

  const branchName = React.useMemo(() => {
    if (resolvedBranchId === 'ALL') return 'All Network Institutions (Consolidated)';
    const matched = branches.find(
      (b: any) => b.id === resolvedBranchId || b.branchId === resolvedBranchId || b.branchCode === resolvedBranchId
    );
    return matched?.name || currentUserProfile?.branchName || resolvedBranchId;
  }, [resolvedBranchId, branches, currentUserProfile]);

  const [filters, setFilters] = React.useState<ReconciliationFilters>({
    session: selectedFinancialYear || '2026-2027',
    periodMode: 'monthly',
    month: 'ALL',
    quarter: 'ALL',
    dateBasis: 'collection',
    viewMode: 'combined',
    classFilter: 'all',
    sectionFilter: 'all',
    feeHeadFilter: 'all',
    paymentModeFilter: 'all',
    cashierFilter: 'all',
    custodianFilter: 'all',
    bankAccountFilter: 'all',
    depositStatusFilter: 'all',
    receiptStatusFilter: 'all',
    hideZeroColumns: false,
    includeStudentName: true,
    includeClassSection: true,
  });

  React.useEffect(() => {
    if (selectedFinancialYear && selectedFinancialYear !== filters.session) {
      setFilters((prev) => ({ ...prev, session: selectedFinancialYear }));
    }
  }, [selectedFinancialYear, filters.session]);

  const [handovers, setHandovers] = React.useState<FeeHandoverInput[]>([]);
  const [deposits, setDeposits] = React.useState<FeeBankDepositInput[]>([]);
  const [journals, setJournals] = React.useState<ReconciliationJournalInput[]>([]);
  const [isLoadingServer, setIsLoadingServer] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(50);
  const [drilldownDetail, setDrilldownDetail] = React.useState<ReceiptDrilldownDetail | null>(null);

  const loadSupportingModules = React.useCallback(async () => {
    setServerError(null);
    const localHandovers = resolvedBranchId !== 'ALL'
      ? readLocalArray<FeeHandoverInput>(`sgpc_cash_handovers_${resolvedBranchId}`)
      : [];
    const localDeposits = resolvedBranchId !== 'ALL'
      ? readLocalArray<FeeBankDepositInput>(`sgpc_cash_deposits_${resolvedBranchId}`)
      : [];

    if (!currentUser) {
      setHandovers(localHandovers);
      setDeposits(localDeposits);
      return;
    }

    setIsLoadingServer(true);
    try {
      const token = await currentUser.getIdToken();
      const headers = { Authorization: `Bearer ${token}` };
      const bParam = resolvedBranchId === 'ALL' ? '' : `branchId=${encodeURIComponent(resolvedBranchId)}`;

      const [handRes, depRes, ledRes] = await Promise.all([
        resolvedBranchId !== 'ALL'
          ? fetch(`/api/fees/cash-in-hand?${bParam}`, { headers }).catch(() => null)
          : Promise.resolve(null),
        fetch(`/api/accounting/cash-bank-deposits${bParam ? `?${bParam}` : '?branchId=ALL'}`, { headers }).catch(() => null),
        fetch(`/api/accounting/ledger?limit=500${bParam ? `&${bParam}` : ''}`, { headers }).catch(() => null),
      ]);

      let mergedHandovers = localHandovers;
      if (handRes && handRes.ok) {
        const data = await handRes.json().catch(() => null);
        if (Array.isArray(data?.handovers) && data.handovers.length > 0) {
          const map = new Map<string, FeeHandoverInput>();
          localHandovers.forEach((h) => map.set(h.id, h));
          data.handovers.forEach((h: FeeHandoverInput) => map.set(h.id, h));
          mergedHandovers = Array.from(map.values());
        }
      }
      setHandovers(mergedHandovers);

      let mergedDeposits = localDeposits;
      if (depRes && depRes.ok) {
        const data = await depRes.json().catch(() => null);
        if (Array.isArray(data?.deposits) && data.deposits.length > 0) {
          const map = new Map<string, FeeBankDepositInput>();
          localDeposits.forEach((d) => map.set(d.id, d));
          data.deposits.forEach((d: FeeBankDepositInput) => map.set(d.id, d));
          mergedDeposits = Array.from(map.values());
        }
      }
      setDeposits(mergedDeposits);

      if (ledRes && ledRes.ok) {
        const data = await ledRes.json().catch(() => null);
        if (Array.isArray(data?.entries)) {
          setJournals(data.entries);
        }
      }
    } catch (err: unknown) {
      setServerError((err instanceof Error ? err.message : String(err)) || 'Using local cache while offline');
      setHandovers(localHandovers);
      setDeposits(localDeposits);
    } finally {
      setIsLoadingServer(false);
    }
  }, [currentUser, resolvedBranchId]);

  React.useEffect(() => {
    loadSupportingModules();
  }, [loadSupportingModules]);

  React.useEffect(() => {
    setPage(1);
  }, [activeReportId, filters]);

  const availableClasses = React.useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      const cls = s.className || (s as any).class;
      if (cls) set.add(cls);
    });
    return Array.from(set).sort();
  }, [students]);

  const availableSections = React.useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => s.section && set.add(s.section));
    return Array.from(set).sort();
  }, [students]);

  const availableCashiers = React.useMemo(() => {
    const set = new Set<string>();
    studentReceipts.forEach((r: any) => {
      const c = r.cashierName || r.collectedByName || r.createdByName || r.createdBy;
      if (c) set.add(String(c));
    });
    handovers.forEach((h) => h.cashierName && set.add(h.cashierName));
    return Array.from(set).sort();
  }, [studentReceipts, handovers]);

  const availableCustodians = React.useMemo(() => {
    const set = new Set<string>();
    handovers.forEach((h) => h.employeeName && set.add(h.employeeName));
    return Array.from(set).sort();
  }, [handovers]);

  const availableBanks = React.useMemo(() => {
    const set = new Set<string>();
    bankDetails.forEach((b) => b.bankName && set.add(b.bankName));
    deposits.forEach((d) => d.bankAccountName && set.add(d.bankAccountName));
    return Array.from(set).sort();
  }, [bankDetails, deposits]);

  const report: BuiltReconciliationReport = React.useMemo(() => {
    return generateReconciliationReport(activeReportId, {
      students,
      studentReceipts,
      classFees,
      feeStructures,
      handovers,
      deposits,
      bankDetails,
      bankTransactions: bankStatementTransactions as any,
      journals,
      branches,
      branchName,
      branchId: resolvedBranchId,
      filters: { ...filters, branchId: resolvedBranchId },
    });
  }, [
    activeReportId,
    students,
    studentReceipts,
    classFees,
    feeStructures,
    handovers,
    deposits,
    bankDetails,
    bankStatementTransactions,
    journals,
    branches,
    branchName,
    resolvedBranchId,
    filters,
  ]);

  const totalPages = Math.max(1, Math.ceil(report.rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedStart = (safePage - 1) * pageSize;
  const pagedRows = report.rows.slice(pagedStart, pagedStart + pageSize);
  const pagedReceiptIds = (report.rowReceiptIds || []).slice(pagedStart, pagedStart + pageSize);

  const reportMeta = React.useMemo(
    () => ENHANCED_FEE_REPORT_DEFINITIONS.find((d) => d.id === activeReportId)!,
    [activeReportId]
  );

  const handleResetFilters = () => {
    setFilters({
      session: selectedFinancialYear || '2026-2027',
      periodMode: 'monthly',
      month: 'ALL',
      quarter: 'ALL',
      dateBasis: 'collection',
      viewMode: 'combined',
      classFilter: 'all',
      sectionFilter: 'all',
      feeHeadFilter: 'all',
      paymentModeFilter: 'all',
      cashierFilter: 'all',
      custodianFilter: 'all',
      bankAccountFilter: 'all',
      depositStatusFilter: 'all',
      receiptStatusFilter: 'all',
      hideZeroColumns: false,
      includeStudentName: true,
      includeClassSection: true,
    });
    setPage(1);
  };

  const handleOpenRowDrilldown = (rowIdx: number) => {
    const recId = pagedReceiptIds[rowIdx];
    if (!recId) return;
    const detail = report.drilldownMap[recId];
    if (detail) {
      setDrilldownDetail(detail);
    }
  };

  const handleExportExcel = () => {
    try {
      exportEnhancedFeeReportToExcel(report);
      toast({
        title: 'Excel Workbook Generated',
        description:
          activeReportId === 'monthly-fee-receipt-register'
            ? 'Exported side-by-side Cash (left) & Online (right) register with dynamic fee heads and live SUM formulas.'
            : `${report.title} exported cleanly.`,
      });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'Excel Export Failed', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  const handleExportPdf = async () => {
    try {
      await exportEnhancedFeeReportToPdf(report, resolvedBranchId);
      toast({ title: 'PDF Generated', description: `${report.title} prepared using SGPC Ledger institutional template.` });
    } catch (err: unknown) {
      toast({ variant: 'destructive', title: 'PDF Export Failed', description: (err instanceof Error ? err.message : String(err)) });
    }
  };

  const renderTableBlock = (maxHeightClass: string) => (
    <div className={cn('rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-auto shadow-xs', maxHeightClass)}>
      <Table>
        <TableHeader className="bg-slate-900 text-white sticky top-0 z-10">
          <TableRow className="hover:bg-slate-900">
            {report.headers.map((header, idx) => {
              const numeric = isFeeMoneyColumn(header) || isFeeCountColumn(header);
              return (
                <TableHead
                  key={`${header}-${idx}`}
                  className={cn(
                    'text-white font-black text-[11px] uppercase tracking-wider whitespace-nowrap px-3 py-3',
                    numeric ? 'text-right' : 'text-left'
                  )}
                >
                  {header}
                </TableHead>
              );
            })}
            <TableHead className="text-white font-black text-[11px] uppercase tracking-wider text-center print:hidden w-20">
              Inspect
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pagedRows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={report.headers.length + 1} className="text-center py-14 text-slate-500 text-sm">
                No recorded transactions match the selected filters ({filters.session} / {filters.month || 'All Months'}). Unavailable months remain blank rather than showing fabricated zeroes.
              </TableCell>
            </TableRow>
          ) : (
            pagedRows.map((row, rIdx) => {
              const recId = pagedReceiptIds[rIdx];
              const isRowClickable = Boolean(recId && report.drilldownMap[recId]);
              return (
                <TableRow
                  key={rIdx}
                  onClick={() => isRowClickable && handleOpenRowDrilldown(rIdx)}
                  className={cn(
                    'text-xs transition-colors',
                    isRowClickable ? 'cursor-pointer hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30' : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/50'
                  )}
                >
                  {row.map((cell, cIdx) => {
                    const header = report.headers[cIdx] || '';
                    const isCurrency = isFeeMoneyColumn(header);
                    const isCount = isFeeCountColumn(header);
                    const str = String(cell ?? '');
                    const isVarianceReview =
                      str === 'Review Required' || str === 'HIGH' || str === 'Cancelled' || str === 'Duplicate Receipt' || str === 'Missing Gap';
                    const isMatched = str === 'Matched' || str === 'Paid' || str === 'Valid' || str === 'Populated' || str === 'VERIFIED' || str === 'TRANSFER_POSTED';
                    return (
                      <TableCell
                        key={cIdx}
                        className={cn(
                          'px-3 py-2.5 whitespace-nowrap',
                          isCurrency || isCount ? 'text-right font-mono tabular-nums font-semibold' : 'text-left'
                        )}
                      >
                        {isVarianceReview ? (
                          <Badge className="bg-rose-100 text-rose-800 border-rose-200 text-[10px] font-bold">{str}</Badge>
                        ) : isMatched && (header.toLowerCase().includes('status') || header.toLowerCase().includes('finding')) ? (
                          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-bold">{str}</Badge>
                        ) : isCurrency && typeof cell === 'number' ? (
                          INR(cell)
                        ) : (
                          str
                        )}
                      </TableCell>
                    );
                  })}
                  <TableCell className="text-center print:hidden">
                    {isRowClickable ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-indigo-700 hover:text-indigo-900"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenRowDrilldown(rIdx);
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })
          )}

          {/* Column Totals Footer */}
          {report.rows.length > 0 && (
            <TableRow className="bg-slate-100 dark:bg-slate-900 font-black border-t-2 border-slate-300 dark:border-slate-700">
              {report.headers.map((header, idx) => {
                if (idx === 0) {
                  return (
                    <TableCell key={idx} className="px-3 py-3 text-xs uppercase tracking-wider text-slate-900 dark:text-white">
                      TOTAL ({report.rows.length} rows)
                    </TableCell>
                  );
                }
                const isCurrency = isFeeMoneyColumn(header);
                const isCount = isFeeCountColumn(header);
                if (!isCurrency && !isCount) {
                  return <TableCell key={idx} className="px-3 py-3" />;
                }
                // For Cash Deposit Register, don't sum carried-forward balances blindly — show ending closing balance
                if (activeReportId === 'cash-deposit-register' && (header.includes('Opening') || header.includes('Closing') || header.includes('Available'))) {
                  const lastRow = report.rows[report.rows.length - 1];
                  const val = toFeeNumber(lastRow?.[idx]);
                  return (
                    <TableCell key={idx} className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                      {header.includes('Closing') ? INR(val) : '—'}
                    </TableCell>
                  );
                }
                const sum = report.rows.reduce((acc, r) => acc + toFeeNumber(r[idx]), 0);
                return (
                  <TableCell key={idx} className="px-3 py-3 text-right font-mono tabular-nums text-xs text-slate-900 dark:text-white">
                    {isCurrency ? INR(sum) : sum.toLocaleString('en-IN')}
                  </TableCell>
                );
              })}
              <TableCell className="print:hidden" />
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 p-5 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-amber-400 text-slate-950 font-black text-[10px]">{reportMeta.badge}</Badge>
              <Badge variant="outline" className="border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                Read-Only Automated Engine
              </Badge>
              {isLoadingServer && (
                <Badge variant="outline" className="border-sky-400/40 text-sky-200 text-[10px]">
                  <RefreshCw className="h-3 w-3 mr-1 animate-spin" /> Syncing Custody &amp; Bank Data
                </Badge>
              )}
              {serverError && (
                <Badge variant="outline" className="border-amber-400/40 text-amber-200 text-[10px]">
                  {serverError}
                </Badge>
              )}
            </div>
            <h2 className="text-xl md:text-2xl font-black tracking-tight flex flex-wrap items-center gap-2">
              <span>{reportMeta.title}</span>
              <span className="text-sm font-semibold text-amber-300/90">({reportMeta.punjabiTitle})</span>
            </h2>
            <p className="text-xs text-slate-300 max-w-3xl">{reportMeta.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {onSelectReport && (
              <Select value={activeReportId} onValueChange={(v) => onSelectReport(v as EnhancedFeeReportId)}>
                <SelectTrigger className="w-60 h-9 rounded-xl bg-white/10 border-white/20 text-white text-xs font-bold">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ENHANCED_FEE_REPORT_DEFINITIONS.map((def) => (
                    <SelectItem key={def.id} value={def.id} className="text-xs font-semibold">
                      {def.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <RaiseAuditObjectionButton
              preset={{
                branchId: resolvedBranchId === 'ALL' ? undefined : resolvedBranchId,
                branchName,
                module: 'Fee Management',
                amount: Math.abs(report.summaryBanner.reconciliationVariance),
                transactionRef: report.title,
                observation: `Variance / exception observed in ${report.title} (${report.branchName}): Variance ₹${report.summaryBanner.reconciliationVariance.toLocaleString('en-IN')}, Exceptions: ${report.summaryBanner.exceptionCount}.`,
              }}
            />
            <Button
              type="button"
              onClick={handleExportExcel}
              className="h-9 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs gap-1.5"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button
              type="button"
              onClick={handleExportPdf}
              className="h-9 px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs gap-1.5"
            >
              <FileText className="h-3.5 w-3.5" /> PDF
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => window.print()}
              className="h-9 px-3 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 text-xs font-bold gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsFullscreen(true)}
              className="h-9 px-3 rounded-xl border-white/20 bg-white/10 text-white hover:bg-white/20 text-xs font-bold gap-1.5"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Full Screen
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {report.kpis.map((kpi, idx) => (
          <Card
            key={idx}
            className={cn(
              'rounded-2xl border-l-4 shadow-2xs',
              kpi.tone === 'emerald'
                ? 'border-l-emerald-500'
                : kpi.tone === 'amber'
                  ? 'border-l-amber-500'
                  : kpi.tone === 'rose'
                    ? 'border-l-rose-500'
                    : kpi.tone === 'indigo'
                      ? 'border-l-indigo-500'
                      : 'border-l-blue-600'
            )}
          >
            <CardContent className="p-4">
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{kpi.label}</p>
              <p className="text-xl md:text-2xl font-black font-mono tabular-nums mt-1 text-slate-900 dark:text-white">
                {typeof kpi.value === 'number' ? kpi.value.toLocaleString('en-IN') : kpi.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Monthly Receipt Register Interactive Mode Switcher & Head Breakdown Card (Matches Section 3 Plan Mockup) */}
      {(activeReportId === 'monthly-fee-receipt-register' || activeReportId === 'fee-headwise-collection-report') && report.headSummary && (
        <Card className="rounded-2xl border-slate-200 dark:border-slate-800 shadow-xs">
          <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-black">
                {report.title} — Dynamic Fee Head Summary ({filters.month === 'ALL' ? filters.session : `${filters.month} · ${filters.session}`})
              </CardTitle>
              <CardDescription className="text-xs">
                Total Collection: {INR(report.summaryBanner.totalCollected)} · Cancelled Receipts: {report.summaryBanner.cancelledCount} · Unique Receipts: {report.summaryBanner.uniqueReceipts}
              </CardDescription>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 print:hidden">
              {(['combined', 'cash', 'online'] as const).map((vm) => (
                <button
                  key={vm}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, viewMode: vm }))}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-black capitalize transition-all',
                    filters.viewMode === vm
                      ? 'bg-white dark:bg-slate-950 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  )}
                >
                  {vm}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
              {report.headSummary.map((hs) => (
                <div key={hs.head} className="rounded-xl border bg-slate-50/70 dark:bg-slate-900 p-2.5">
                  <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate" title={hs.head}>
                    {hs.head}
                  </p>
                  <p className="text-sm font-black font-mono text-slate-900 dark:text-white mt-0.5">{INR(hs.total)}</p>
                  <p className="text-[10px] text-slate-500 flex justify-between mt-0.5 font-mono">
                    <span>C: {INR(hs.cash)}</span>
                    <span>O: {INR(hs.online)}</span>
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Reconciliation Notice (Never Auto-Penalizes) */}
      {(activeReportId === 'cash-online-reconciliation' || activeReportId === 'fee-collection-reconciliation-exceptions') && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/30 p-3.5 flex items-start gap-3 text-xs text-amber-950 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Reconciliation &amp; Verification Guidance</p>
            <p className="text-[11px] opacity-90">
              Any difference between the Fee Receipt Register and Cash Deposit / Bank Settlement registers is flagged as{' '}
              <strong>Review Required</strong> for Bursar / Auditor verification. Variances do not assume missing cash or impose automated staff deductions.
            </p>
          </div>
        </div>
      )}

      {/* Comprehensive Filter Bar (Section 8) */}
      <Card className="rounded-2xl border-slate-200 dark:border-slate-800 print:hidden">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-100">
              <Filter className="h-3.5 w-3.5 text-indigo-600" />
              <span>Reconciliation &amp; Audit Filters</span>
              <Badge variant="outline" className="text-[10px]">{report.branchName}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={loadSupportingModules} className="h-7 px-2.5 text-[11px] font-bold gap-1">
                <RefreshCw className="h-3 w-3" /> Refresh Custody &amp; Bank
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={handleResetFilters} className="h-7 px-2.5 text-[11px] font-bold gap-1">
                <RotateCcw className="h-3 w-3" /> Reset Filters
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {/* FY */}
            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">Financial Year</Label>
              <Select
                value={filters.session || 'ALL'}
                onValueChange={(v) => {
                  setFilters((p) => ({ ...p, session: v }));
                  if (v !== 'ALL') setSelectedFinancialYear(v);
                }}
              >
                <SelectTrigger className="h-8 text-xs font-bold mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Sessions</SelectItem>
                  {getSupportedFinancialYears({ includeAll: false, pastYears: 6, futureYears: 2 }).map((fy) => (
                    <SelectItem key={fy} value={fy}>FY {fy}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Period Mode */}
            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">Range Type</Label>
              <Select
                value={filters.periodMode || 'monthly'}
                onValueChange={(v) => setFilters((p) => ({ ...p, periodMode: v as any }))}
              >
                <SelectTrigger className="h-8 text-xs font-bold mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="yearly">Full Fiscal Year</SelectItem>
                  <SelectItem value="custom">Custom Date Range</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Month or Quarter */}
            {filters.periodMode === 'quarterly' ? (
              <div>
                <Label className="text-[10px] font-bold uppercase text-slate-500">Quarter</Label>
                <Select value={filters.quarter || 'ALL'} onValueChange={(v) => setFilters((p) => ({ ...p, quarter: v as any }))}>
                  <SelectTrigger className="h-8 text-xs font-bold mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Quarters</SelectItem>
                    <SelectItem value="Q1">Q1 (Apr–Jun)</SelectItem>
                    <SelectItem value="Q2">Q2 (Jul–Sep)</SelectItem>
                    <SelectItem value="Q3">Q3 (Oct–Dec)</SelectItem>
                    <SelectItem value="Q4">Q4 (Jan–Mar)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div>
                <Label className="text-[10px] font-bold uppercase text-slate-500">Month</Label>
                <Select value={filters.month || 'ALL'} onValueChange={(v) => setFilters((p) => ({ ...p, month: v }))}>
                  <SelectTrigger className="h-8 text-xs font-bold mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Months</SelectItem>
                    {FISCAL_MONTHS.map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Date Basis */}
            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">Date Basis</Label>
              <Select value={filters.dateBasis || 'collection'} onValueChange={(v) => setFilters((p) => ({ ...p, dateBasis: v as any }))}>
                <SelectTrigger className="h-8 text-xs font-bold mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="collection">Receipt Collection Date</SelectItem>
                  <SelectItem value="fee_month">Student Fee Period Month</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Class */}
            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">Class</Label>
              <Select value={filters.classFilter || 'all'} onValueChange={(v) => setFilters((p) => ({ ...p, classFilter: v }))}>
                <SelectTrigger className="h-8 text-xs font-bold mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Classes</SelectItem>
                  {availableClasses.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {/* Receipt Status */}
            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">Receipt Status</Label>
              <Select value={filters.receiptStatusFilter || 'all'} onValueChange={(v) => setFilters((p) => ({ ...p, receiptStatusFilter: v as any }))}>
                <SelectTrigger className="h-8 text-xs font-bold mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="valid">Valid / Paid Only</SelectItem>
                  <SelectItem value="cancelled">Cancelled / Reversed</SelectItem>
                  <SelectItem value="pending">Pending Verification</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-1">
            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">Search Student / Receipt #</Label>
              <div className="relative mt-1">
                <Search className="h-3 w-3 absolute left-2.5 top-2.5 text-slate-400" />
                <Input
                  value={filters.studentSearch || ''}
                  onChange={(e) => setFilters((p) => ({ ...p, studentSearch: e.target.value }))}
                  placeholder="Name, Adm No, R.No..."
                  className="h-8 pl-7 text-xs"
                />
              </div>
            </div>

            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">From Date</Label>
              <Input
                type="date"
                value={filters.startDate || ''}
                onChange={(e) => setFilters((p) => ({ ...p, startDate: e.target.value || undefined }))}
                className="h-8 text-xs mt-1"
              />
            </div>

            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">To Date</Label>
              <Input
                type="date"
                value={filters.endDate || ''}
                onChange={(e) => setFilters((p) => ({ ...p, endDate: e.target.value || undefined }))}
                className="h-8 text-xs mt-1"
              />
            </div>

            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">Fee Head</Label>
              <Select value={filters.feeHeadFilter || 'all'} onValueChange={(v) => setFilters((p) => ({ ...p, feeHeadFilter: v }))}>
                <SelectTrigger className="h-8 text-xs font-bold mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Fee Heads</SelectItem>
                  {report.feeHeads.map((h) => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">Cashier / Staff</Label>
              <Select value={filters.cashierFilter || 'all'} onValueChange={(v) => setFilters((p) => ({ ...p, cashierFilter: v }))}>
                <SelectTrigger className="h-8 text-xs font-bold mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Cashiers</SelectItem>
                  {availableCashiers.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-[10px] font-bold uppercase text-slate-500">Bank Account</Label>
              <Select value={filters.bankAccountFilter || 'all'} onValueChange={(v) => setFilters((p) => ({ ...p, bankAccountFilter: v }))}>
                <SelectTrigger className="h-8 text-xs font-bold mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Bank Accounts</SelectItem>
                  {availableBanks.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Optional Columns & Dynamic Column Toggles */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            {availableCustodians.length > 0 && (
              <div className="flex items-center gap-1.5">
                <Label className="text-[11px] font-bold text-slate-500">Custodian:</Label>
                <Select value={filters.custodianFilter || 'all'} onValueChange={(v) => setFilters((p) => ({ ...p, custodianFilter: v }))}>
                  <SelectTrigger className="h-7 w-40 text-xs font-bold"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Custodians</SelectItem>
                    {availableCustodians.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            {availableSections.length > 0 && (
              <div className="flex items-center gap-1.5">
                <Label className="text-[11px] font-bold text-slate-500">Section:</Label>
                <Select value={filters.sectionFilter || 'all'} onValueChange={(v) => setFilters((p) => ({ ...p, sectionFilter: v }))}>
                  <SelectTrigger className="h-7 w-28 text-xs font-bold"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {availableSections.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={Boolean(filters.hideZeroColumns)}
                onChange={(e) => setFilters((p) => ({ ...p, hideZeroColumns: e.target.checked }))}
              />
              Hide zero-balance fee head columns
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={filters.includeStudentName !== false}
                onChange={(e) => setFilters((p) => ({ ...p, includeStudentName: e.target.checked }))}
              />
              Include Student Name
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={filters.includeClassSection !== false}
                onChange={(e) => setFilters((p) => ({ ...p, includeClassSection: e.target.checked }))}
              />
              Include Class &amp; Section
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Main Data Table */}
      {renderTableBlock('max-h-[600px]')}

      {/* Pagination Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300 print:hidden">
        <span>
          Showing {report.rows.length === 0 ? 0 : pagedStart + 1}–{Math.min(pagedStart + pageSize, report.rows.length)} of{' '}
          {report.rows.length} rows
        </span>
        <div className="flex items-center gap-2">
          <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(1); }}>
            <SelectTrigger className="h-8 w-24 text-xs font-bold"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[25, 50, 100, 250].map((sz) => <SelectItem key={sz} value={String(sz)}>{sz} / page</SelectItem>)}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" size="sm" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>
            Prev
          </Button>
          <span className="font-mono font-bold">Page {safePage} / {totalPages}</span>
          <Button type="button" variant="outline" size="sm" disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      </div>

      {/* Full-Screen Report Viewer Dialog */}
      <Dialog open={isFullscreen} onOpenChange={setIsFullscreen}>
        <DialogContent className="max-w-[96vw] w-[96vw] max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{report.title} — {report.branchName}</DialogTitle>
            <DialogDescription>{report.subtitle}</DialogDescription>
          </DialogHeader>
          {renderTableBlock('max-h-[72vh]')}
        </DialogContent>
      </Dialog>

      {/* Clickable Receipt / Transaction Drill-Down Modal (Section 6 & 8) */}
      <Dialog open={Boolean(drilldownDetail)} onOpenChange={(open) => !open && setDrilldownDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
          {drilldownDetail && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-indigo-600" />
                  Receipt Traceability · #{drilldownDetail.receipt.receiptNo}
                </DialogTitle>
                <DialogDescription>
                  Collection Date: {drilldownDetail.receipt.dateKey || 'Missing'} · Status: {drilldownDetail.receipt.statusLabel}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl border bg-slate-50 dark:bg-slate-900 p-3">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400">Student</p>
                    <p className="font-bold">{drilldownDetail.receipt.studentName}</p>
                    <p className="text-slate-500">Adm: {drilldownDetail.receipt.admissionNo} · {drilldownDetail.receipt.classLabel}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400">Payment Mode</p>
                    <p className="font-bold flex items-center gap-1">
                      {drilldownDetail.receipt.isSplit ? 'Split (Cash + Online)' : drilldownDetail.receipt.modeLabel}
                    </p>
                    <p className="font-mono text-slate-600">
                      Cash: {INR(drilldownDetail.receipt.cashAmount)} · Online: {INR(drilldownDetail.receipt.onlineAmount)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400">Cashier &amp; Reference</p>
                    <p className="font-bold">{drilldownDetail.receipt.cashierName}</p>
                    <p className="text-slate-500 truncate">{drilldownDetail.receipt.referenceNo || 'No gateway ref'}</p>
                  </div>
                </div>

                {drilldownDetail.receipt.isCancelledOrReversed && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-900 space-y-2">
                    <p className="font-bold">Cancellation / Reversal Audit Trail</p>
                    <p>{drilldownDetail.receipt.cancellationReason || 'Marked cancelled/reversed in Fee Hub.'}</p>
                    {(drilldownDetail.receipt.raw?.cancelledReceiptPhotoUrl || drilldownDetail.receipt.raw?.cancelledReceiptPhoto?.dataUrl) && (
                      <div className="pt-1">
                        <p className="text-[10px] font-bold uppercase text-rose-700 mb-1">Cancelled Hardcopy Receipt Photo</p>
                        <img
                          src={
                            drilldownDetail.receipt.raw?.cancelledReceiptPhotoUrl ||
                            drilldownDetail.receipt.raw?.cancelledReceiptPhoto?.dataUrl
                          }
                          alt={`Cancelled receipt ${drilldownDetail.receipt.receiptNo}`}
                          className="max-h-56 rounded-xl border border-rose-200 bg-white object-contain"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <p className="font-black uppercase text-[10px] text-slate-500 mb-1.5">Dynamic Fee-Head Payment Allocation</p>
                  <div className="rounded-xl border overflow-hidden">
                    <Table>
                      <TableHeader className="bg-slate-100 dark:bg-slate-800">
                        <TableRow>
                          <TableHead className="text-xs font-bold">Fee Head</TableHead>
                          <TableHead className="text-xs font-bold text-right">Cash (₹)</TableHead>
                          <TableHead className="text-xs font-bold text-right">Online (₹)</TableHead>
                          <TableHead className="text-xs font-bold text-right">Total (₹)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {Object.entries(drilldownDetail.receipt.headSplits).map(([head, split]) => (
                          <TableRow key={head}>
                            <TableCell className="font-semibold">{head}</TableCell>
                            <TableCell className="text-right font-mono">{INR(split.cash)}</TableCell>
                            <TableCell className="text-right font-mono">{INR(split.online)}</TableCell>
                            <TableCell className="text-right font-mono font-bold">{INR(split.total)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border p-3">
                    <p className="font-black text-[10px] uppercase text-slate-500 flex items-center gap-1 mb-1">
                      <Wallet className="h-3.5 w-3.5 text-amber-600" /> Same-Day Cash Custody Handovers ({drilldownDetail.linkedHandovers.length})
                    </p>
                    {drilldownDetail.linkedHandovers.length === 0 ? (
                      <p className="text-slate-500">No handover recorded for {drilldownDetail.receipt.dateKey}.</p>
                    ) : (
                      drilldownDetail.linkedHandovers.map((h) => (
                        <div key={h.id} className="text-[11px] py-1 border-b last:border-0">
                          <span className="font-bold">{h.employeeName || 'Custodian'}</span> · {INR(Number(h.amount || 0))} · State: {h.state || 'IN_CUSTODY'}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-xl border p-3">
                    <p className="font-black text-[10px] uppercase text-slate-500 flex items-center gap-1 mb-1">
                      <Landmark className="h-3.5 w-3.5 text-emerald-600" /> Bank Deposits &amp; Journal Entry
                    </p>
                    {drilldownDetail.linkedDeposits.length === 0 ? (
                      <p className="text-slate-500">No bank deposit matched on {drilldownDetail.receipt.dateKey}.</p>
                    ) : (
                      drilldownDetail.linkedDeposits.map((d) => (
                        <div key={d.id} className="text-[11px] py-1 border-b last:border-0">
                          <span className="font-bold">{d.bankAccountName || 'Bank'}</span> · {INR(Number(d.amount || 0))} · Ref: {d.bankRefNo || 'Pending'}
                        </div>
                      ))
                    )}
                    {drilldownDetail.linkedJournal && (
                      <p className="mt-2 text-[11px] text-indigo-700 font-semibold">
                        Journal ID: {drilldownDetail.linkedJournal.journalEntryId || drilldownDetail.linkedJournal.id}
                      </p>
                    )}
                  </div>
                </div>

                {onOpenStudent && drilldownDetail.student && (
                  <div className="flex justify-end pt-1">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        onOpenStudent(drilldownDetail.student!.id);
                        setDrilldownDetail(null);
                      }}
                    >
                      Open Student Fee Profile
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
