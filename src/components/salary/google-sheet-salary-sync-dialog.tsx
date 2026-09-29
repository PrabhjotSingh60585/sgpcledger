'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useData } from '@/context/data-context';
import { useFirestore } from '@/firebase';
import { writeBatch, doc, collection, getDocs, query, where, setDoc } from 'firebase/firestore';
import { v4 as uuidv4 } from 'uuid';
import {
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldCheck,
  Search,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  Users,
  Coins,
  ArrowRight,
  Sparkles,
  Loader2,
  Building2,
  HelpCircle,
  Save,
  Check,
} from 'lucide-react';
import {
  getSavedGoogleSheetConfig,
  saveGoogleSheetConfig,
  validateAndParseGoogleSheetRows,
  SheetValidationReport,
  ValidatedSalaryRecord,
} from '@/lib/google-sheets-salary';
import type { Salary } from '@/lib/types';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

interface GoogleSheetSalarySyncDialogProps {
  trigger?: React.ReactNode;
  onSyncSuccess?: (month: number, year: number, count: number) => void;
}

export function GoogleSheetSalarySyncDialog({
  trigger,
  onSyncSuccess,
}: GoogleSheetSalarySyncDialogProps) {
  const { toast } = useToast();
  const firestore = useFirestore();
  const {
    employees,
    salaries,
    currentUser,
    currentUserProfile,
    currentBranchId,
    syncAllCloudDataToOffline,
  } = useData();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'config' | 'validation'>('config');

  // Google Sheet Configuration
  const [sheetUrl, setSheetUrl] = useState<string>('');
  const [month, setMonth] = useState<number>(new Date().getMonth() + 1);
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [targetStatus, setTargetStatus] = useState<'submitted' | 'draft' | 'approved'>('submitted');
  const [updateEmployeeMaster, setUpdateEmployeeMaster] = useState<boolean>(true);
  const [skipUnmatched, setSkipUnmatched] = useState<boolean>(true);

  // Loading & Processing States
  const [isFetching, setIsFetching] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [rawRows, setRawRows] = useState<any[]>([]);
  const [validationReport, setValidationReport] = useState<SheetValidationReport | null>(null);
  const [previewFilter, setPreviewFilter] = useState<'all' | 'valid' | 'invalid'>('all');
  const [previewSearch, setPreviewSearch] = useState('');

  // Load saved config on open
  useEffect(() => {
    if (open) {
      const saved = getSavedGoogleSheetConfig();
      if (saved.sheetUrl) {
        setSheetUrl(saved.sheetUrl);
      }
    }
  }, [open]);

  // Fetch live Google Sheet data
  const handleFetchSheet = async () => {
    if (!sheetUrl.trim()) {
      toast({
        title: 'URL Required',
        description: 'Please paste your Google Sheet link or spreadsheet URL.',
        variant: 'destructive',
      });
      return;
    }

    setIsFetching(true);
    try {
      // Save configuration
      saveGoogleSheetConfig({ sheetUrl: sheetUrl.trim() });

      const res = await fetch('/api/salary/google-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sheetUrl: sheetUrl.trim() }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch data from Google Sheet.');
      }

      setRawRows(data.rawRows || []);

      // Run validation against current employee roster
      const report = validateAndParseGoogleSheetRows(
        data.rawRows || [],
        employees || [],
        month,
        year
      );

      setValidationReport(report);
      setStep('validation');

      toast({
        title: 'Google Sheet Loaded 🟢',
        description: `Retrieved ${report.totalRows} row(s). ${report.validRowsCount} valid, ${report.errorRowsCount} with errors.`,
      });
    } catch (err: any) {
      toast({
        title: 'Google Sheet Connection Failed',
        description: err.message || 'Could not connect to Google Sheet. Check permissions.',
        variant: 'destructive',
      });
    } finally {
      setIsFetching(false);
    }
  };

  // Filtered records for preview table
  const filteredRecords = useMemo(() => {
    if (!validationReport) return [];
    return validationReport.records.filter(r => {
      if (previewFilter === 'valid' && !r.isValid) return false;
      if (previewFilter === 'invalid' && r.isValid) return false;
      if (previewSearch.trim()) {
        const q = previewSearch.toLowerCase();
        return (
          r.name.toLowerCase().includes(q) ||
          (r.employeeId && r.employeeId.toLowerCase().includes(q)) ||
          (r.designation && r.designation.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [validationReport, previewFilter, previewSearch]);

  // Commit and synchronize validated records to database
  const handleCommitSalaryUpdates = async () => {
    if (!firestore || !currentUser) {
      toast({
        title: 'Authentication Error',
        description: 'You must be logged in to commit salary updates.',
        variant: 'destructive',
      });
      return;
    }

    if (!validationReport || validationReport.validRowsCount === 0) {
      toast({
        title: 'No Valid Records',
        description: 'There are no valid records ready to synchronize.',
        variant: 'destructive',
      });
      return;
    }

    // Determine target records to update
    const recordsToSync = validationReport.records.filter(r => (skipUnmatched ? r.isValid : true));

    if (recordsToSync.length === 0) {
      toast({
        title: 'No Records Selected',
        description: 'Please resolve errors or allow matched records.',
        variant: 'destructive',
      });
      return;
    }

    setIsCommitting(true);
    try {
      const branchId = currentBranchId || currentUserProfile?.branchId || currentUser.uid;

      // 1. Fetch existing salaries for this branch, month, and year to prevent duplicate records
      const q = query(
        collection(firestore, 'salaries'),
        where('branchId', '==', branchId),
        where('month', '==', month),
        where('year', '==', year)
      );
      const existingSnap = await getDocs(q);
      const existingSalariesByEmpId = new Map<string, string>(); // employeeId -> docId
      existingSnap.forEach(d => {
        const data = d.data();
        if (data.employeeId) existingSalariesByEmpId.set(data.employeeId, d.id);
      });

      // 2. Perform atomic batch write
      const batch = writeBatch(firestore);
      let updatedCount = 0;

      for (const rec of recordsToSync) {
        if (!rec.employeeId) continue;

        const existingDocId = existingSalariesByEmpId.get(rec.employeeId);
        const salaryDocId = existingDocId || uuidv4();
        const salaryRef = doc(firestore, 'salaries', salaryDocId);

        const salaryPayload: Partial<Salary> = {
          id: salaryDocId,
          employeeId: rec.employeeId,
          branchId,
          month,
          year,
          totalDays: rec.totalDays,
          payableDays: rec.payableDays,
          cl: rec.cl,
          ml: rec.ml,
          lwp: rec.lwp,
          breakDays: rec.breakDays,
          baseAmount: rec.baseAmount,
          basicSalary: rec.proratedBasic,
          hra: rec.hra,
          da: rec.da,
          medicalAllowance: rec.medicalAllowance,
          otherAllowances: rec.otherAllowances,
          earnings: rec.earnings,
          grossSalary: rec.grossSalary,
          epfDeduction: rec.epfDeduction,
          esiDeduction: rec.esiDeduction,
          tdsDeduction: rec.tdsDeduction,
          professionalTax: rec.professionalTax,
          recovery: rec.recovery,
          advance: rec.advance,
          otherDeductions: rec.otherDeductions,
          deductions: rec.deductions,
          employerEpf: rec.employerEpf,
          employerEsi: rec.employerEsi,
          netSalary: rec.netSalary,
          status: targetStatus,
          createdBy: currentUser.uid,
          description: `Google Sheet Synchronized Payroll (${rec.name})`,
        };

        batch.set(salaryRef, salaryPayload, { merge: true });
        updatedCount += 1;

        // Optionally update base salary in employee record
        if (updateEmployeeMaster && rec.matchedEmployee && rec.baseAmount > 0) {
          const empRef = doc(firestore, 'employees', rec.matchedEmployee.id);
          batch.update(empRef, {
            amount: rec.baseAmount,
            updatedAt: new Date().toISOString(),
          });
        }
      }

      await batch.commit();

      // Save last sync timestamp
      saveGoogleSheetConfig({
        sheetUrl,
        lastSyncedAt: new Date().toISOString(),
        lastSyncCount: updatedCount,
      });

      // Synchronize offline cache if available
      if (syncAllCloudDataToOffline) {
        syncAllCloudDataToOffline().catch(() => {});
      }

      toast({
        title: 'Salary Successfully Synchronized 🟢',
        description: `Updated ${updatedCount} employee salary record(s) from Google Sheet for ${month}/${year}. Flowed into Accounts & Budget actuals.`,
      });

      if (onSyncSuccess) {
        onSyncSuccess(month, year, updatedCount);
      }

      setOpen(false);
      setStep('config');
    } catch (err: any) {
      toast({
        title: 'Synchronization Failed',
        description: err.message || 'Error occurred while saving salary records.',
        variant: 'destructive',
      });
    } finally {
      setIsCommitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ? (
          trigger
        ) : (
          <Button
            variant="outline"
            className="h-10 md:h-11 px-4 rounded-2xl border-emerald-400/80 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 text-emerald-950 font-black text-xs flex items-center gap-2 shadow-sm transition-all"
          >
            <div className="h-5 w-5 rounded-md bg-emerald-600 text-white flex items-center justify-center font-bold text-[10px]">
              田
            </div>
            <span>Update Salary from Google Sheet</span>
            <Badge className="bg-emerald-600/15 text-emerald-800 border-none text-[9px] font-black uppercase px-1.5 py-0.5 ml-0.5">
              Live Sync
            </Badge>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto rounded-[2rem] border-slate-200 text-slate-900 p-6 md:p-8">
        <DialogHeader className="space-y-2 border-b pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-black text-base shadow-md">
                田
              </div>
              <div>
                <DialogTitle className="text-xl md:text-2xl font-black uppercase tracking-tight text-slate-900">
                  Google Sheets Salary Integration
                </DialogTitle>
                <DialogDescription className="text-xs font-semibold text-slate-600">
                  ਗੂਗਲ ਸ਼ੀਟ ਤੋਂ ਤਨਖਾਹ ਅੱਪਡੇਟ • Live Formula Preservation & Record Synchronization
                </DialogDescription>
              </div>
            </div>
            <Badge variant="outline" className="border-emerald-300 text-emerald-800 bg-emerald-50 text-[10px] font-black uppercase px-2.5 py-1">
              Zero Duplicate Entry
            </Badge>
          </div>
        </DialogHeader>

        {/* STEP 1: CONFIGURATION & URL INPUT */}
        {step === 'config' && (
          <div className="space-y-6 py-3">
            <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 text-xs font-medium text-emerald-950 leading-relaxed">
              <div className="flex items-start gap-2">
                <Sparkles className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Institutional Calculation Architecture:</span> The Google Sheet serves as the <strong>salary calculation source</strong>, while SGPC LedgerLink acts as the <strong>integrated record and financial reporting engine</strong>. All formulas (Basic, HRA, DA, EPF, ESI, TDS, Advances, Net Salary) are calculated by the Google Sheet and preserved without alteration.
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="sheetUrl" className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center justify-between">
                  <span>Google Sheet Shareable URL *</span>
                  <span className="text-[10px] text-muted-foreground font-semibold">
                    Requires "Anyone with the link can view"
                  </span>
                </Label>
                <div className="relative">
                  <Input
                    id="sheetUrl"
                    placeholder="https://docs.google.com/spreadsheets/d/.../edit#gid=0"
                    value={sheetUrl}
                    onChange={e => setSheetUrl(e.target.value)}
                    className="h-12 rounded-2xl pl-4 pr-10 font-mono text-xs bg-slate-50 border-slate-300 focus:bg-white"
                  />
                  {sheetUrl && (
                    <a
                      href={sheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="absolute right-3 top-3.5 text-muted-foreground hover:text-primary"
                      title="Open Google Sheet in new tab"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 font-medium">
                  Paste the full link from your browser address bar or the Google Sheets "Share" button.
                </p>
              </div>

              {/* Month and Year Selectors */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                    ਤਨਖਾਹ ਮਹੀਨਾ • Salary Month
                  </Label>
                  <Select value={String(month)} onValueChange={val => setMonth(Number(val))}>
                    <SelectTrigger className="h-11 rounded-2xl font-bold text-xs bg-slate-50 border-slate-300">
                      <SelectValue placeholder="Select Month" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1" className="font-bold text-xs">January</SelectItem>
                      <SelectItem value="2" className="font-bold text-xs">February</SelectItem>
                      <SelectItem value="3" className="font-bold text-xs">March</SelectItem>
                      <SelectItem value="4" className="font-bold text-xs">April</SelectItem>
                      <SelectItem value="5" className="font-bold text-xs">May</SelectItem>
                      <SelectItem value="6" className="font-bold text-xs">June</SelectItem>
                      <SelectItem value="7" className="font-bold text-xs">July</SelectItem>
                      <SelectItem value="8" className="font-bold text-xs">August</SelectItem>
                      <SelectItem value="9" className="font-bold text-xs">September</SelectItem>
                      <SelectItem value="10" className="font-bold text-xs">October</SelectItem>
                      <SelectItem value="11" className="font-bold text-xs">November</SelectItem>
                      <SelectItem value="12" className="font-bold text-xs">December</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                    ਵਰ੍ਹਾ • Year
                  </Label>
                  <Select value={String(year)} onValueChange={val => setYear(Number(val))}>
                    <SelectTrigger className="h-11 rounded-2xl font-bold text-xs bg-slate-50 border-slate-300">
                      <SelectValue placeholder="Select Year" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="2027" className="font-bold text-xs">2027</SelectItem>
                      <SelectItem value="2026" className="font-bold text-xs">2026</SelectItem>
                      <SelectItem value="2025" className="font-bold text-xs">2025</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-black uppercase tracking-wider text-slate-700">
                    ਸਥਿਤੀ • Sync Record Status
                  </Label>
                  <Select value={targetStatus} onValueChange={(val: any) => setTargetStatus(val)}>
                    <SelectTrigger className="h-11 rounded-2xl font-bold text-xs bg-slate-50 border-slate-300">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="submitted" className="font-bold text-xs">Submitted for Audit</SelectItem>
                      <SelectItem value="approved" className="font-bold text-xs">Approved Disbursal</SelectItem>
                      <SelectItem value="draft" className="font-bold text-xs">Draft Voucher</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Validation Options */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-slate-900">Update Employee Master Base Pay</div>
                    <div className="text-[11px] text-muted-foreground">Keep employee master salary in sync with the sheet</div>
                  </div>
                  <Switch checked={updateEmployeeMaster} onCheckedChange={setUpdateEmployeeMaster} />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-200/60">
                  <div>
                    <div className="text-xs font-bold text-slate-900">Exclude Unmatched Staff Automatically</div>
                    <div className="text-[11px] text-muted-foreground">Prevent unmapped or foreign rows from corrupting payroll</div>
                  </div>
                  <Switch checked={skipUnmatched} onCheckedChange={setSkipUnmatched} />
                </div>
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setOpen(false)}
                className="h-11 rounded-2xl font-black text-xs"
              >
                Cancel
              </Button>

              <Button
                onClick={handleFetchSheet}
                disabled={isFetching || !sheetUrl.trim()}
                className="h-11 px-6 rounded-2xl font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md gap-2"
              >
                {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                {isFetching ? 'Fetching Live Sheet...' : 'Fetch & Validate Sheet'}
              </Button>
            </DialogFooter>
          </div>
        )}

        {/* STEP 2: STRICT VALIDATION & CHANGES DIFF PREVIEW */}
        {step === 'validation' && validationReport && (
          <div className="space-y-6 py-2">
            {/* STATUS BANNER */}
            <div
              className={`p-4 rounded-2xl border flex items-center justify-between ${
                validationReport.isValid
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : validationReport.hasErrors
                  ? 'bg-rose-50 border-rose-300 text-rose-900'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-3">
                {validationReport.isValid ? (
                  <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                ) : validationReport.hasErrors ? (
                  <XCircle className="h-6 w-6 text-rose-600 shrink-0" />
                ) : (
                  <AlertTriangle className="h-6 w-6 text-amber-600 shrink-0" />
                )}
                <div>
                  <h4 className="text-sm font-black uppercase">
                    {validationReport.isValid
                      ? 'Sheet Validation Passed 🟢'
                      : validationReport.hasErrors
                      ? 'Validation Errors Found 🔴'
                      : 'Validation Warnings ⚠️'}
                  </h4>
                  <p className="text-xs font-medium mt-0.5">
                    {validationReport.isValid
                      ? 'All employee entries match branch roster. Formulas and figures verified.'
                      : 'Errors detected that must be reviewed to prevent salary record corruption.'}
                  </p>
                </div>
              </div>

              <Badge
                className={`text-[10px] font-black uppercase px-3 py-1 ${
                  validationReport.isValid
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-600 text-white'
                }`}
              >
                {validationReport.validRowsCount} / {validationReport.totalRows} Ready
              </Badge>
            </div>

            {/* VALIDATION KPI COUNTERS */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-black uppercase text-muted-foreground">Total Rows</div>
                <div className="text-xl font-black text-slate-900 mt-1">{validationReport.totalRows}</div>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                <div className="text-[10px] font-black uppercase text-emerald-800">Matched Staff</div>
                <div className="text-xl font-black text-emerald-900 mt-1">{validationReport.validRowsCount}</div>
              </div>

              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200">
                <div className="text-[10px] font-black uppercase text-rose-800">Errors / Unmapped</div>
                <div className="text-xl font-black text-rose-900 mt-1">{validationReport.errorRowsCount}</div>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200">
                <div className="text-[10px] font-black uppercase text-amber-800">Warnings</div>
                <div className="text-xl font-black text-amber-900 mt-1">{validationReport.warningRowsCount}</div>
              </div>
            </div>

            {/* PREVIEW CONTROLS & SEARCH */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={previewFilter === 'all' ? 'default' : 'outline'}
                  onClick={() => setPreviewFilter('all')}
                  className="rounded-xl text-xs font-bold h-8"
                >
                  All Rows ({validationReport.totalRows})
                </Button>
                <Button
                  size="sm"
                  variant={previewFilter === 'valid' ? 'default' : 'outline'}
                  onClick={() => setPreviewFilter('valid')}
                  className="rounded-xl text-xs font-bold h-8 text-emerald-800"
                >
                  Valid Only ({validationReport.validRowsCount})
                </Button>
                {validationReport.errorRowsCount > 0 && (
                  <Button
                    size="sm"
                    variant={previewFilter === 'invalid' ? 'default' : 'outline'}
                    onClick={() => setPreviewFilter('invalid')}
                    className="rounded-xl text-xs font-bold h-8 text-rose-800"
                  >
                    Errors ({validationReport.errorRowsCount})
                  </Button>
                )}
              </div>

              <div className="relative">
                <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-muted-foreground" />
                <Input
                  placeholder="Filter staff by name or ID..."
                  value={previewSearch}
                  onChange={e => setPreviewSearch(e.target.value)}
                  className="pl-8 h-8 w-56 rounded-xl text-xs font-medium"
                />
              </div>
            </div>

            {/* PREVIEW TABLE */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden max-h-[360px] overflow-y-auto">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0 z-10">
                  <TableRow className="text-[10px] font-black uppercase text-slate-500">
                    <TableHead className="pl-4">Staff Name</TableHead>
                    <TableHead>Designation</TableHead>
                    <TableHead className="text-center">Days</TableHead>
                    <TableHead className="text-right">Basic</TableHead>
                    <TableHead className="text-right">Allowances</TableHead>
                    <TableHead className="text-right">Gross</TableHead>
                    <TableHead className="text-right">Deductions</TableHead>
                    <TableHead className="text-right pr-4">Net Salary</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-28 text-center text-xs text-muted-foreground font-medium">
                        No rows match current filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRecords.map(rec => (
                      <TableRow
                        key={rec.rowIndex}
                        className={`text-xs font-medium hover:bg-slate-50/70 transition-colors ${
                          !rec.isValid ? 'bg-rose-50/30' : ''
                        }`}
                      >
                        <TableCell className="pl-4 font-bold text-slate-900">
                          <div className="flex flex-col">
                            <span>{rec.name}</span>
                            {rec.employeeId && (
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {rec.employeeId}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-slate-600 text-[11px]">
                          {rec.designation || 'Staff'}
                        </TableCell>
                        <TableCell className="text-center font-mono font-bold text-slate-700">
                          {rec.payableDays}/{rec.totalDays}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-800">
                          {currencyFormatter.format(rec.proratedBasic || rec.baseAmount)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-emerald-700">
                          {currencyFormatter.format(rec.hra + rec.da + rec.medicalAllowance + rec.otherAllowances)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900">
                          {currencyFormatter.format(rec.grossSalary)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-rose-700">
                          {currencyFormatter.format(rec.totalDeductions)}
                        </TableCell>
                        <TableCell className="text-right pr-4 font-mono font-black text-emerald-800">
                          {currencyFormatter.format(rec.netSalary)}
                        </TableCell>
                        <TableCell className="text-center">
                          {rec.isValid ? (
                            <Badge className="bg-emerald-100 text-emerald-800 border-none text-[9px] font-black uppercase">
                              Valid
                            </Badge>
                          ) : (
                            <Badge className="bg-rose-100 text-rose-800 border-none text-[9px] font-black uppercase" title={rec.errors.join('; ')}>
                              Error
                            </Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* VALIDATION ISSUES LIST IF ANY */}
            {(validationReport.errors.length > 0 || validationReport.warnings.length > 0) && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <h5 className="font-black uppercase text-[10px] text-slate-500 tracking-wider">
                  Audit Findings & Diagnostics:
                </h5>
                {validationReport.errors.map((err, i) => (
                  <div key={i} className="flex items-center gap-1.5 text-rose-700 font-semibold text-[11px]">
                    <XCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{err}</span>
                  </div>
                ))}
                {validationReport.warnings.slice(0, 3).map((warn, i) => (
                  <div key={i} className="flex items-center gap-1.5 text-amber-700 font-medium text-[11px]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{warn}</span>
                  </div>
                ))}
              </div>
            )}

            {/* ACTION FOOTER */}
            <DialogFooter className="gap-2 pt-2 border-t">
              <Button
                variant="outline"
                onClick={() => setStep('config')}
                disabled={isCommitting}
                className="h-11 rounded-2xl font-black text-xs gap-1.5"
              >
                <ChevronLeft className="h-4 w-4" />
                Back to Settings
              </Button>

              <Button
                onClick={handleCommitSalaryUpdates}
                disabled={isCommitting || validationReport.validRowsCount === 0}
                className="h-11 px-6 rounded-2xl font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg gap-2"
              >
                {isCommitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {isCommitting
                  ? 'Applying Updates to Ledger...'
                  : `Commit ${validationReport.validRowsCount} Record(s) to Ledger`}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
