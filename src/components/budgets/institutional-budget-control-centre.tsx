'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableFooter,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Banknote,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Filter,
  GitBranch,
  HandCoins,
  History,
  Landmark,
  Layers,
  Printer,
  Radio,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { BudgetDocument } from '@/types/budget-builder';
import { createBlankBranchBudgetDocument } from '@/lib/budget-storage';
import {
  calculateBudgetMatrixData,
  calculatePeriodMovementData,
  calculateBankMovementData,
  getDisbursementAuditLog,
  getBudgetHeadMappings,
  getLastTallySyncInfo,
  type BudgetHeadMapping,
  BudgetMatrixItem,
  PeriodMovementData,
  BankMovementItem,
  DisbursementAuditRow,
  EVENT_BUDGET_SYNC_COMPLETED,
  EVENT_MAPPINGS_UPDATED,
  EVENT_ADVANCE_PAYMENTS_UPDATED,
} from '@/lib/tally-budget-control-service';
import { FetchTallyDataDialog } from './fetch-tally-data-dialog';
import { AdvanceSummaryDualSignatoryPanel } from './advance-summary-dual-signatory-panel';
import { TallyMappingExceptionsPanel } from './tally-mapping-exceptions-panel';
import { format } from 'date-fns';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import * as XLSX from 'xlsx';
import { inrPaiseFormatter as money } from '@/lib/indian-number-formatters';


interface InstitutionalBudgetControlCentreProps {
  budget?: BudgetDocument;
  branchId?: string;
}

export function InstitutionalBudgetControlCentre({
  budget: budgetProp,
  branchId,
}: InstitutionalBudgetControlCentreProps) {
  const budget = React.useMemo(
    () => budgetProp || createBlankBranchBudgetDocument({ branchId, institutionName: 'Active Branch Budget' }),
    [budgetProp, branchId]
  );
  const { toast } = useToast();
  const { currentUser } = useData();
  const mappingScope = `${branchId || ''}|${budget.financialYear}|${budget.id}|${budget.version}`;
  const [centralApprovedAliases, setCentralApprovedAliases] = React.useState<{
    scope: string;
    names: Array<{ originalName: string; budgetHeadId: string }>;
    status: 'ready' | 'unavailable';
    message: string;
  } | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!branchId || !currentUser || !['APPROVED', 'REGISTERED', 'ACTIVE'].includes(budget.status)) {
        setCentralApprovedAliases({ scope: mappingScope, names: [], status: 'unavailable',
          message: 'Select an approved Budget and active branch to verify central Tally mappings.' });
        return;
      }
      try {
        const token = await currentUser.getIdToken();
        const query = new URLSearchParams({ branchId, financialYear: budget.financialYear });
        const response = await fetch('/api/accounting/mapping-projection?' + query.toString(), {
          headers: { Authorization: `Bearer ${token}` }, cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Central Budget mapping unavailable.');
        if (!result.budget || (result.budget.id && result.budget.id !== budget.id)) {
          throw new Error('This Budget is not the centrally approved active version for this branch/year.');
        }
        if (Array.isArray(result.conflicts) && result.conflicts.length > 0) {
          throw new Error('Conflicting Tally aliases need Auditor approval before utilisation can include them.');
        }
        if (!cancelled) setCentralApprovedAliases({
          scope: mappingScope, status: 'ready',
          names: (result.aliases || []).filter((pair: any) =>
            typeof pair.originalName === 'string' && typeof pair.budgetHeadId === 'string' &&
            pair.originalName.trim() && pair.budgetHeadId.trim()
          ).map((pair: any) => ({
            originalName: pair.originalName,
            budgetHeadId: pair.budgetHeadId,
          })),
          message: 'Budget utilisation names are verified against central approved mappings.',
        });
      } catch (error: unknown) {
        if (!cancelled) setCentralApprovedAliases({
          scope: mappingScope, names: [], status: 'unavailable',
          message: (error instanceof Error ? error.message : String(error)) || 'Central approved mappings unavailable; legacy aliases are excluded.',
        });
      }
    };
    void run();
    return () => { cancelled = true; };
  }, [branchId, currentUser, budget.status, budget.financialYear, budget.id, budget.version, mappingScope]);

  // Only approved central aliases are eligible for the Budget actuals matrix.
  // In particular, localStorage draft aliases cannot book new expenditure.
  const approvedMatrixMappings = React.useMemo<BudgetHeadMapping[]>(() => {
    const names = centralApprovedAliases?.scope === mappingScope && centralApprovedAliases.status === 'ready'
      ? centralApprovedAliases.names : [];
    return budget.heads.map(head => ({
      budgetHeadId: head.headId,
      headCode: head.headCode,
      coaName: head.englishName,
      punjabiName: head.punjabiName,
      category: head.category,
      lastUpdated: '',
      tallyLedgerNames: Array.from(new Set([
        head.englishName,
        ...names.filter(alias => alias.budgetHeadId === head.headId).map(alias => alias.originalName),
      ])),
    }));
  }, [centralApprovedAliases, mappingScope, budget.heads]);

  const [activeTab, setActiveTab] = React.useState('matrix');
  const [displayMode, setDisplayMode] = React.useState<'coa' | 'tally'>('coa');
  const [lastSync, setLastSync] = React.useState(getLastTallySyncInfo(branchId));

  // Search & Filters for Matrix
  const [matrixSearch, setMatrixSearch] = React.useState('');
  const [matrixCategoryFilter, setMatrixCategoryFilter] = React.useState('ALL');
  const [inspectingHead, setInspectingHead] = React.useState<BudgetMatrixItem | null>(null);

  // Period Movement Filters
  const [periodStartDate, setPeriodStartDate] = React.useState('2026-04-01');
  const [periodEndDate, setPeriodEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));

  // Disbursement Audit Filters
  const [auditSearch, setAuditSearch] = React.useState('');
  const [auditBankFilter, setAuditBankFilter] = React.useState('ALL');
  const [inspectingAuditRow, setInspectingAuditRow] = React.useState<DisbursementAuditRow | null>(null);

  // Core Financial Datasets
  const [matrixData, setMatrixData] = React.useState(() =>
    calculateBudgetMatrixData(budget, approvedMatrixMappings, displayMode, branchId)
  );
  const [periodData, setPeriodData] = React.useState<PeriodMovementData>(() =>
    calculatePeriodMovementData({ branchId, startDate: periodStartDate, endDate: periodEndDate })
  );
  const [bankMovements, setBankMovements] = React.useState<BankMovementItem[]>(() =>
    calculateBankMovementData({ branchId })
  );
  const [auditRows, setAuditRows] = React.useState<DisbursementAuditRow[]>(() =>
    getDisbursementAuditLog({ branchId })
  );

  const refreshAllData = React.useCallback(() => {
    setMatrixData(calculateBudgetMatrixData(budget, approvedMatrixMappings, displayMode, branchId));
    setPeriodData(calculatePeriodMovementData({ branchId, startDate: periodStartDate, endDate: periodEndDate }));
    setBankMovements(calculateBankMovementData({ branchId }));
    setAuditRows(getDisbursementAuditLog({ branchId }));
    setLastSync(getLastTallySyncInfo(branchId));
  }, [budget, displayMode, branchId, periodStartDate, periodEndDate, approvedMatrixMappings]);

  React.useEffect(() => {
    refreshAllData();

    const handleSync = () => refreshAllData();
    window.addEventListener(EVENT_BUDGET_SYNC_COMPLETED, handleSync);
    window.addEventListener(EVENT_MAPPINGS_UPDATED, handleSync);
    window.addEventListener(EVENT_ADVANCE_PAYMENTS_UPDATED, handleSync);

    return () => {
      window.removeEventListener(EVENT_BUDGET_SYNC_COMPLETED, handleSync);
      window.removeEventListener(EVENT_MAPPINGS_UPDATED, handleSync);
      window.removeEventListener(EVENT_ADVANCE_PAYMENTS_UPDATED, handleSync);
    };
  }, [refreshAllData]);

  // Export Matrix to Excel
  const handleExportMatrixExcel = () => {
    const exportData = matrixData.items.map(item => ({
      'Head Code': item.headCode,
      'Account Particulars (SGPC Ledger)': item.coaName,
      'Mapped Tally Ledgers': item.tallyNames.join(', '),
      'Category': item.category,
      'Approved Budget (Rs.)': item.approvedBudget,
      'Actual Utilisation (Rs.)': item.actualUtilisation,
      'Available Balance (Rs.)': item.availableBudget,
      'Pre-Approval (Rs.)': item.preApproval,
      'Net Difference (Rs.)': item.netDifference,
      'Voucher Count': item.voucherCount,
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Budget Matrix');
    XLSX.writeFile(wb, `SGPC-Budget-Matrix-${budget.financialYear}.xlsx`);
    toast({ title: 'Exported', description: 'Budget Matrix exported to Excel successfully.' });
  };

  // Export Period Movement PDF
  const handleExportPeriodPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'A4' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('SGPC LEDGER — PERIOD FINANCIAL MOVEMENT', 40, 45);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Financial Year: ${periodData.financialYear} | Period: ${periodData.periodLabel} | Generated: ${format(new Date(), 'dd-MMM-yyyy HH:mm')}`, 40, 62);

    const tableRows = periodData.rows.map(r => [
      r.label,
      r.source,
      `Rs. ${r.tallyAmount.toLocaleString('en-IN')}`,
      r.notes,
    ]);

    (doc as any).autoTable({
      startY: 80,
      head: [['Movement Line', 'Authoritative Source', 'Reconciled Amount', 'Accounting Notes']],
      body: tableRows,
      styles: { fontSize: 8, font: 'helvetica' },
      headStyles: { fillColor: [30, 41, 59] },
    });

    doc.save(`Period-Movement-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
  };

  // Filtered Matrix Items
  const filteredMatrixItems = React.useMemo(() => {
    return matrixData.items.filter(item => {
      const matchCategory = matrixCategoryFilter === 'ALL' || item.category === matrixCategoryFilter;
      const q = matrixSearch.toLowerCase().trim();
      const matchQuery = !q ||
        item.coaName.toLowerCase().includes(q) ||
        item.headCode.toLowerCase().includes(q) ||
        item.tallyNames.some(t => t.toLowerCase().includes(q));
      return matchCategory && matchQuery;
    });
  }, [matrixData.items, matrixCategoryFilter, matrixSearch]);

  // Filtered Audit Rows
  const filteredAuditRows = React.useMemo(() => {
    return auditRows.filter(r => {
      const matchBank = auditBankFilter === 'ALL' || r.fundingBank.includes(auditBankFilter);
      const q = auditSearch.toLowerCase().trim();
      const matchQuery = !q ||
        r.voucherNumber.toLowerCase().includes(q) ||
        r.budgetHead.toLowerCase().includes(q) ||
        r.narration.toLowerCase().includes(q) ||
        r.firstSignatory.toLowerCase().includes(q) ||
        r.secondSignatory.toLowerCase().includes(q);
      return matchBank && matchQuery;
    });
  }, [auditRows, auditBankFilter, auditSearch]);

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER: TITLE, TALLY STATUS, FETCH TALLY DATA ACTION */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-white dark:bg-slate-900 border shadow-sm">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-slate-100">
              Institutional Budget Control Centre
            </h1>
            <Badge variant="outline" className="gap-1.5 font-bold text-xs bg-emerald-50 text-emerald-700 border-emerald-200">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Tally Connected
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span>Authoritative Source: <strong>TallyPrime Live Financial Records</strong></span>
            <span>•</span>
            <span className="flex items-center gap-1 font-mono">
              <Clock className="h-3.5 w-3.5" />
              Last Tally Sync:{' '}
              {lastSync?.syncTimestamp
                ? format(new Date(lastSync.syncTimestamp), 'dd MMM yyyy, HH:mm')
                : 'Live Session'}
            </span>
            {lastSync?.selectedBankNames && (
              <>
                <span>•</span>
                <span className="font-semibold text-blue-700">
                  {lastSync.selectedBankNames.length} Bank Account(s) Selected
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <FetchTallyDataDialog
            branchId={branchId}
            onSyncComplete={refreshAllData}
          />
        </div>
      </div>

      {/* 2. 4 MASTER KPI SUMMARY CARDS */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl border bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-purple-100 p-2.5 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
              <Landmark className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Approved Budget
              </p>
              <p className="text-xl font-black font-mono text-purple-700 dark:text-purple-300">
                {money.format(matrixData.totalApproved)}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">From Budget Builder (Read-Only)</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <TrendingDown className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Actual Utilisation
              </p>
              <p className="text-xl font-black font-mono text-amber-700 dark:text-amber-300">
                {money.format(matrixData.totalUtilised)}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Verified Tally Expense Vouchers</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Available Budget
              </p>
              <p className="text-xl font-black font-mono text-emerald-700 dark:text-emerald-300">
                {money.format(matrixData.totalAvailable)}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Approved minus Actual Utilisation</p>
            </div>
          </div>
        </Card>

        <Card className="rounded-2xl border bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-100 p-2.5 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
              <GitBranch className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Unmatched Exceptions
              </p>
              <p className="text-xl font-black font-mono text-blue-700 dark:text-blue-300">
                {matrixData.unmatchedCount}
              </p>
              <p className="text-[10px] text-muted-foreground mt-0.5">Tally Ledgers Awaiting Mapping</p>
            </div>
          </div>
        </Card>
      </div>

      {/* 3. MAIN TABS NAVIGATION */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
        <div className="w-full overflow-x-auto no-scrollbar">
          <TabsList className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl h-auto flex gap-1.5 min-w-[850px]">
            <TabsTrigger
              value="matrix"
              className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Budget Matrix</span>
            </TabsTrigger>

            <TabsTrigger
              value="period"
              className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <Calendar className="h-4 w-4" />
              <span>Period Movement</span>
            </TabsTrigger>

            <TabsTrigger
              value="bank"
              className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <Building2 className="h-4 w-4" />
              <span>Bank Movement</span>
            </TabsTrigger>

            <TabsTrigger
              value="audit"
              className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <FileCheck2 className="h-4 w-4" />
              <span>Disbursement Audit</span>
            </TabsTrigger>

            <TabsTrigger
              value="advances"
              className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <HandCoins className="h-4 w-4" />
              <span>Advance Summary & Dual Signatory</span>
            </TabsTrigger>

            <TabsTrigger
              value="mappings"
              className="flex-1 py-2.5 px-3 rounded-xl text-xs font-bold gap-2 data-[state=active]:bg-white dark:data-[state=active]:bg-slate-900 data-[state=active]:text-primary data-[state=active]:shadow-sm"
            >
              <GitBranch className="h-4 w-4" />
              <span>Tally Account Mapping</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: BUDGET MATRIX (APPROVED VS ACTUAL) */}
        <TabsContent value="matrix" className="m-0 space-y-4 focus-visible:ring-0">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-6 pb-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-xl font-black flex items-center gap-2">
                    <FileSpreadsheet className="h-5 w-5 text-blue-600" />
                    Budget Matrix — Actual Financial Utilisation
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Approved budget spending limits updated with real Tally expense transactions. Available budget = Approved Budget minus Actual Utilisation.
                  </CardDescription>
                </div>

                {/* DISPLAY MODE TOGGLE: COA NAME VS TALLY NAME */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border">
                    <Button
                      size="sm"
                      variant={displayMode === 'coa' ? 'default' : 'ghost'}
                      onClick={() => setDisplayMode('coa')}
                      className="h-8 text-xs font-bold rounded-lg px-3"
                    >
                      Chart of Accounts Name
                    </Button>
                    <Button
                      size="sm"
                      variant={displayMode === 'tally' ? 'default' : 'ghost'}
                      onClick={() => setDisplayMode('tally')}
                      className="h-8 text-xs font-bold rounded-lg px-3"
                    >
                      Tally Account Name
                    </Button>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleExportMatrixExcel}
                    className="h-9 rounded-xl font-bold text-xs gap-1.5"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export XLSX</span>
                  </Button>
                </div>
              </div>

              {/* SEARCH & CATEGORY FILTER */}
              <div className="flex flex-col sm:flex-row gap-2 pt-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={matrixSearch}
                    onChange={e => setMatrixSearch(e.target.value)}
                    placeholder="Search budget head, head code, or Tally ledger name..."
                    className="pl-9 h-10 rounded-xl text-xs"
                  />
                </div>
                <Select value={matrixCategoryFilter} onValueChange={setMatrixCategoryFilter}>
                  <SelectTrigger className="w-[180px] h-10 rounded-xl text-xs font-bold">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Categories</SelectItem>
                    <SelectItem value="expense">Expenses</SelectItem>
                    <SelectItem value="income">Income</SelectItem>
                    <SelectItem value="pl_support">P/L Support</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>

            <CardContent className="p-6 pt-0">
              <div className="overflow-x-auto rounded-2xl border">
                <Table className="min-w-[850px]">
                  <TableHeader className="bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>
                        Account Particulars ({displayMode === 'coa' ? 'Chart of Accounts' : 'Tally Ledger'})
                      </TableHead>
                      <TableHead className="text-right">Approved Budget</TableHead>
                      <TableHead className="text-right">Actual Utilised</TableHead>
                      <TableHead className="text-right">Available Balance</TableHead>
                      <TableHead className="text-right">Pre-Approval</TableHead>
                      <TableHead className="text-right">Net Difference</TableHead>
                      <TableHead className="text-center">Vouchers</TableHead>
                      <TableHead className="text-center">Utilisation</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {filteredMatrixItems.map(item => (
                      <TableRow key={item.headId} className="hover:bg-slate-50/70 text-xs">
                        <TableCell className="font-mono font-bold text-blue-700">
                          {item.headCode}
                        </TableCell>

                        <TableCell>
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {item.displayParticulars}
                          </div>
                          {displayMode === 'tally' && (
                            <div className="text-[10px] text-muted-foreground">
                              COA: {item.coaName}
                            </div>
                          )}
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-purple-700">
                          {money.format(item.approvedBudget)}
                        </TableCell>

                        <TableCell className="text-right font-mono font-bold text-amber-700">
                          {money.format(item.actualUtilisation)}
                        </TableCell>

                        <TableCell className={`text-right font-mono font-black ${item.availableBudget < 0 ? 'text-destructive' : 'text-emerald-700'}`}>
                          {money.format(item.availableBudget)}
                        </TableCell>

                        <TableCell className="text-right font-mono text-slate-600">
                          {money.format(item.preApproval)}
                        </TableCell>

                        <TableCell className={`text-right font-mono font-bold ${item.netDifference > 0 ? 'text-amber-700' : 'text-slate-600'}`}>
                          {money.format(item.netDifference)}
                        </TableCell>

                        <TableCell className="text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={item.voucherCount === 0}
                            onClick={() => setInspectingHead(item)}
                            className="h-7 text-[11px] font-bold px-2 rounded-lg text-blue-600 hover:text-blue-700"
                          >
                            {item.voucherCount} vch
                          </Button>
                        </TableCell>

                        <TableCell className="text-center">
                          <Badge
                            variant={item.isOverBudget ? 'destructive' : item.utilisationPercent >= 80 ? 'secondary' : 'outline'}
                            className="text-[10px] font-mono font-bold"
                          >
                            {item.utilisationPercent}%
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>

                  <TableFooter className="bg-slate-100/80 dark:bg-slate-800 font-bold text-xs">
                    <TableRow>
                      <TableCell colSpan={2}>Approved Portfolio Totals</TableCell>
                      <TableCell className="text-right font-mono">{money.format(matrixData.totalApproved)}</TableCell>
                      <TableCell className="text-right font-mono text-amber-700">{money.format(matrixData.totalUtilised)}</TableCell>
                      <TableCell className="text-right font-mono text-emerald-700">{money.format(matrixData.totalAvailable)}</TableCell>
                      <TableCell className="text-right font-mono">{money.format(matrixData.totalPreApproval)}</TableCell>
                      <TableCell className="text-right font-mono">{money.format(matrixData.totalNetDifference)}</TableCell>
                      <TableCell colSpan={2} />
                    </TableRow>
                  </TableFooter>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: PERIOD MOVEMENT (ACTUAL MOVEMENTS) */}
        <TabsContent value="period" className="m-0 space-y-4 focus-visible:ring-0">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-6 pb-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-xl font-black flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-indigo-600" />
                    Period Movement — Real Tally Financial Movements
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Reconciles opening, disbursements, settlements, recoveries and closing movements from actual Tally vouchers.
                  </CardDescription>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportPeriodPdf}
                  className="h-9 rounded-xl font-bold text-xs gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Movement PDF</span>
                </Button>
              </div>

              {/* DATE RANGE FILTER */}
              <div className="flex flex-col sm:flex-row gap-3 pt-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">From Date</Label>
                  <Input
                    type="date"
                    value={periodStartDate}
                    onChange={e => setPeriodStartDate(e.target.value)}
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">To Date</Label>
                  <Input
                    type="date"
                    value={periodEndDate}
                    onChange={e => setPeriodEndDate(e.target.value)}
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 pt-0">
              <div className="overflow-x-auto rounded-2xl border">
                <Table>
                  <TableHeader className="bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                    <TableRow>
                      <TableHead>Movement Particulars</TableHead>
                      <TableHead>Authoritative Source</TableHead>
                      <TableHead className="text-right">Tally Amount</TableHead>
                      <TableHead className="text-right">Reconciled Amount</TableHead>
                      <TableHead>Accounting Rules & Details</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {periodData.rows.map((row, idx) => (
                      <TableRow key={idx} className="hover:bg-slate-50/70 text-xs">
                        <TableCell className="font-bold text-slate-900 dark:text-slate-100">
                          {row.label}
                        </TableCell>
                        <TableCell className="text-muted-foreground font-mono text-[11px]">
                          {row.source}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold">
                          {money.format(row.tallyAmount)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-black text-blue-700">
                          {money.format(row.reconciledAmount)}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-[11px]">
                          {row.notes}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: BANK MOVEMENT (INSTITUTION-WIDE BANK MONITORING) */}
        <TabsContent value="bank" className="m-0 space-y-4 focus-visible:ring-0">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-6 pb-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-xl font-black flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-blue-600" />
                    Bank Movement — Institution-Wide Bank Monitoring
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Authoritative balances, debits, credits, transfers and reconciliation status for selected institutional bank accounts.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 pt-0">
              <div className="overflow-x-auto rounded-2xl border">
                <Table>
                  <TableHeader className="bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                    <TableRow>
                      <TableHead>Institutional Bank Account</TableHead>
                      <TableHead>Tally Ledger Name</TableHead>
                      <TableHead>Purpose</TableHead>
                      <TableHead className="text-right">Opening Balance</TableHead>
                      <TableHead className="text-right">Total Debit</TableHead>
                      <TableHead className="text-right">Total Credit</TableHead>
                      <TableHead className="text-right">Closing Balance</TableHead>
                      <TableHead className="text-center">Reconciliation</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {bankMovements.map(acc => (
                      <TableRow key={acc.id} className="hover:bg-slate-50/70 text-xs">
                        <TableCell className="font-bold text-slate-900 dark:text-slate-100">
                          {acc.sgpcAccountName}
                        </TableCell>
                        <TableCell className="font-mono text-muted-foreground text-[11px]">
                          {acc.tallyLedgerName}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {acc.accountType}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold">
                          {money.format(acc.openingBalance)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-blue-700">
                          {money.format(acc.totalDebit)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-amber-700">
                          {money.format(acc.totalCredit)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-black text-emerald-700 text-sm">
                          {money.format(acc.closingBalance)}
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={acc.reconciliationStatus === 'Reconciled' ? 'default' : 'destructive'}
                            className="text-[10px] font-bold"
                          >
                            {acc.reconciliationStatus}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: DISBURSEMENT AUDIT (AUTOMATIC READ-ONLY FINANCIAL AUDIT) */}
        <TabsContent value="audit" className="m-0 space-y-4 focus-visible:ring-0">
          <Card className="rounded-3xl border shadow-sm">
            <CardHeader className="p-6 pb-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-xl font-black flex items-center gap-2">
                    <FileCheck2 className="h-5 w-5 text-indigo-600" />
                    Disbursement Audit — Advance & Voucher Audit Trail
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Automatic read-only audit register verifying Tally vouchers, dual signatories, funding banks, and settlement reconciliation.
                  </CardDescription>
                </div>
              </div>

              {/* AUDIT SEARCH & BANK FILTER */}
              <div className="flex flex-col sm:flex-row gap-2 pt-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={auditSearch}
                    onChange={e => setAuditSearch(e.target.value)}
                    placeholder="Search voucher number, funding bank, budget head or signatory..."
                    className="pl-9 h-10 rounded-xl text-xs"
                  />
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-6 pt-0">
              <div className="overflow-x-auto rounded-2xl border">
                <Table>
                  <TableHeader className="bg-slate-50 dark:bg-slate-800 text-xs font-bold">
                    <TableRow>
                      <TableHead>Date / Voucher Ref</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Budget Head / Advance Summary</TableHead>
                      <TableHead>Funding Bank</TableHead>
                      <TableHead className="text-right">Debit</TableHead>
                      <TableHead>First Signatory</TableHead>
                      <TableHead>Second Signatory</TableHead>
                      <TableHead className="text-center">Verification</TableHead>
                      <TableHead className="text-center">Inspect</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {filteredAuditRows.map(row => (
                      <TableRow key={row.id} className="hover:bg-slate-50/70 text-xs">
                        <TableCell className="whitespace-nowrap font-mono">
                          <span className="font-bold">{row.date}</span>
                          <div className="text-[10px] text-muted-foreground">{row.voucherNumber}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px] font-bold">
                            {row.voucherType}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="font-bold text-slate-900">{row.budgetHead}</div>
                          <div className="text-[10px] text-muted-foreground">{row.advanceSummary}</div>
                        </TableCell>
                        <TableCell className="font-bold">{row.fundingBank}</TableCell>
                        <TableCell className="text-right font-mono font-bold text-blue-700">
                          {money.format(row.debit)}
                        </TableCell>
                        <TableCell className="text-[11px] text-slate-700">{row.firstSignatory}</TableCell>
                        <TableCell className="text-[11px] text-slate-700">{row.secondSignatory}</TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant={row.verificationStatus === 'Matched' ? 'default' : 'secondary'}
                            className="text-[10px] font-bold"
                          >
                            {row.verificationStatus}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setInspectingAuditRow(row)}
                            className="h-7 w-7 p-0 rounded-lg text-slate-500 hover:text-blue-600"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 5: ADVANCE SUMMARY & DUAL SIGNATORY ACCESS */}
        <TabsContent value="advances" className="m-0 focus-visible:ring-0">
          <AdvanceSummaryDualSignatoryPanel branchId={branchId} />
        </TabsContent>

        {/* TAB 6: TALLY ACCOUNT MAPPING & EXCEPTIONS */}
        <TabsContent value="mappings" className="m-0 focus-visible:ring-0">
          <TallyMappingExceptionsPanel
            budget={budget}
            branchId={branchId}
            onMappingsChanged={refreshAllData}
          />
        </TabsContent>
      </Tabs>

      {/* 4. MODAL: INSPECT BUDGET HEAD VOUCHERS */}
      {inspectingHead && (
        <Dialog open={Boolean(inspectingHead)} onOpenChange={() => setInspectingHead(null)}>
          <DialogContent className="sm:max-w-xl max-h-[80vh] overflow-y-auto rounded-3xl p-6">
            <DialogHeader className="pb-3 border-b">
              <DialogTitle className="flex items-center gap-2 text-base font-black">
                <FileCheck2 className="h-5 w-5 text-blue-600" />
                Vouchers for {inspectingHead.coaName}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Approved Budget: {money.format(inspectingHead.approvedBudget)} • Actual Utilisation: {money.format(inspectingHead.actualUtilisation)}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 pt-3">
              <div className="overflow-x-auto rounded-xl border">
                <Table>
                  <TableHeader className="bg-slate-50 text-[11px] font-bold">
                    <TableRow>
                      <TableHead>Date / Ref</TableHead>
                      <TableHead>Tally Ledger</TableHead>
                      <TableHead>Narration</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {inspectingHead.vouchers.map(v => (
                      <TableRow key={v.id} className="text-xs">
                        <TableCell className="font-mono whitespace-nowrap">
                          <span className="font-bold">{v.date}</span>
                          <div className="text-[10px] text-muted-foreground">{v.voucherNumber}</div>
                        </TableCell>
                        <TableCell className="font-medium text-slate-800">{v.tallyLedger}</TableCell>
                        <TableCell className="text-muted-foreground text-[11px] max-w-[200px] truncate">
                          {v.narration}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-amber-700">
                          {money.format(v.amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* 5. MODAL: INSPECT AUDIT ROW */}
      {inspectingAuditRow && (
        <Dialog open={Boolean(inspectingAuditRow)} onOpenChange={() => setInspectingAuditRow(null)}>
          <DialogContent className="sm:max-w-md rounded-3xl p-6">
            <DialogHeader className="pb-3 border-b">
              <DialogTitle className="text-base font-black">
                Disbursement Audit Inspection
              </DialogTitle>
              <DialogDescription className="text-xs font-mono">
                Voucher #{inspectingAuditRow.voucherNumber} • {inspectingAuditRow.date}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 pt-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border space-y-2">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Funding Bank:</span>
                  <span className="font-bold">{inspectingAuditRow.fundingBank}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Debit Amount:</span>
                  <span className="font-mono font-black text-blue-700">{money.format(inspectingAuditRow.debit)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Budget Head:</span>
                  <span className="font-bold">{inspectingAuditRow.budgetHead}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">1st Signatory:</span>
                  <span className="font-medium text-emerald-700">{inspectingAuditRow.firstSignatory}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">2nd Signatory:</span>
                  <span className="font-medium text-emerald-700">{inspectingAuditRow.secondSignatory}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Verification:</span>
                  <Badge variant="default" className="text-[10px]">{inspectingAuditRow.verificationStatus}</Badge>
                </div>
              </div>

              <div>
                <span className="font-bold text-slate-700">Narration:</span>
                <p className="p-2.5 rounded-xl border bg-slate-50 text-[11px] text-slate-600 mt-1">
                  {inspectingAuditRow.narration}
                </p>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
