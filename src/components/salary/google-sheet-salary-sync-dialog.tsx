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
  Download,
  Upload,
  HandCoins,
  Layers,
} from 'lucide-react';
import {
  getSavedGoogleSheetConfig,
  saveGoogleSheetConfig,
  validateAndParseGoogleSheetRows,
  SheetValidationReport,
  ValidatedSalaryRecord,
  downloadLiveSalaryGoogleSheet,
  findActiveAdvancesForEmployee,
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
    advances,
    salaryStructures,
    getGroupName,
    currentUser,
    currentUserProfile,
    currentBranchId,
    syncAllCloudDataToOffline,
    biometricData,
  } = useData();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'config' | 'validation'>('config');
  const [activeTab, setActiveTab] = useState<'export' | 'sync'>('export');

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

  // Individual Salary Component Override State
  const [editingRecord, setEditingRecord] = useState<ValidatedSalaryRecord | null>(null);
  const [editFormData, setEditFormData] = useState<any>({});
  const [isOverrideModalOpen, setIsOverrideModalOpen] = useState(false);

  // Load saved config on open
  useEffect(() => {
    if (open) {
      const saved = getSavedGoogleSheetConfig();
      if (saved.sheetUrl) {
        setSheetUrl(saved.sheetUrl);
      }
    }
  }, [open]);

  // Aggregate active advance metrics
  const advanceStats = useMemo(() => {
    let countWithAdvance = 0;
    let totalOutstanding = 0;
    (employees || []).forEach(emp => {
      const advInfo = findActiveAdvancesForEmployee(emp, advances);
      if (advInfo.outstandingBalance > 0) {
        countWithAdvance += 1;
        totalOutstanding += advInfo.outstandingBalance;
      }
    });
    return { countWithAdvance, totalOutstanding };
  }, [employees, advances]);

  // Recalculate row override with statutory EPF at 24%
  const handleRecalculateRowOverride = () => {
    const prorated = Number(editFormData.proratedBasic ?? editFormData.baseAmount ?? 0);
    const hra = Number(editFormData.hra || 0);
    const da = Number(editFormData.da || 0);
    const medical = Number(editFormData.medicalAllowance || 0);
    const otherEarn = Number(editFormData.otherAllowances || 0);
    const gross = prorated + hra + da + medical + otherEarn;

    const hasAppliedStructure = Boolean(editingRecord?.matchedEmployee?.salaryStructureId);
    // Statutory EPF deduction: 24% with ceiling cap 15000 (max 3600) - Only if structure applied
    const epf = hasAppliedStructure ? Math.round(Math.min(prorated, 15000) * 0.24) : 0;
    const esi = hasAppliedStructure && prorated <= 21000 ? Math.round(prorated * 0.04) : 0;
    const tds = Number(editFormData.tdsDeduction || 0);
    const pt = Number(editFormData.professionalTax || 0);
    const adv = Number(editFormData.advance || 0);
    const otherDed = Number(editFormData.otherDeductions || 0);
    const totalDed = epf + esi + tds + pt + adv + otherDed;
    const net = Math.max(0, gross - totalDed);

    setEditFormData((prev: any) => ({
      ...prev,
      grossSalary: gross,
      epfDeduction: epf,
      esiDeduction: esi,
      totalDeductions: totalDed,
      netSalary: net,
    }));
  };

  const handleSaveRowOverride = () => {
    if (!editingRecord || !validationReport) return;
    const updated = validationReport.records.map(r => {
      if (r.rowIndex === editingRecord.rowIndex) {
        return {
          ...r,
          ...editFormData,
          proratedBasic: Number(editFormData.proratedBasic ?? r.proratedBasic),
          grossSalary: Number(editFormData.grossSalary ?? r.grossSalary),
          epfDeduction: Number(editFormData.epfDeduction ?? r.epfDeduction),
          esiDeduction: Number(editFormData.esiDeduction ?? r.esiDeduction),
          totalDeductions: Number(editFormData.totalDeductions ?? r.totalDeductions),
          netSalary: Number(editFormData.netSalary ?? r.netSalary),
          isOverridden: true,
        };
      }
      return r;
    });

    setValidationReport({
      ...validationReport,
      records: updated,
    });
    setIsOverrideModalOpen(false);
    setEditingRecord(null);
    toast({
      title: 'Salary Components Overridden ⚡',
      description: `Updated salary figures and recalculated formulas (EPF 24%) for ${editingRecord.name}.`,
    });
  };

  // Download live sheet with formulas, biometric attendance, active advances, and applied structures
  const handleDownloadLiveSheet = () => {
    try {
      downloadLiveSalaryGoogleSheet({
        employees: employees || [],
        salaryStructures: salaryStructures || [],
        advances: advances || [],
        salaries: salaries || [],
        biometricRecords: biometricData?.data || [],
        month,
        year,
        getGroupName,
      });

      toast({
        title: 'Live Salary & Biometric Sheet Exported 🟢',
        description: `Exported ${(employees || []).length} staff with biometric attendance, active advances (₹${advanceStats.totalOutstanding.toLocaleString('en-IN')}), and live formulas (EPF 24%).`,
      });
    } catch (err: any) {
      toast({
        title: 'Export Failed',
        description: err.message || 'Could not export live sheet.',
        variant: 'destructive',
      });
    }
  };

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
        year,
        advances || [],
        salaryStructures || []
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
      let totalAdvanceRecovered = 0;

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

        // Synchronize advance recovery directly with employee active advances
        if (rec.advance > 0 && rec.matchedEmployee) {
          totalAdvanceRecovered += rec.advance;
          const advInfo = findActiveAdvancesForEmployee(rec.matchedEmployee, advances);
          if (advInfo.activeAdvances.length > 0) {
            let remainingToAdjust = rec.advance;
            for (const adv of advInfo.activeAdvances) {
              if (remainingToAdjust <= 0) break;
              const currentAdjusted = Number(adv.adjustedAmount || 0);
              const totalAdvance = Number(adv.approvedAmount ?? adv.amount ?? 0);
              const remainingBalance = Math.max(0, totalAdvance - currentAdjusted);
              if (remainingBalance > 0) {
                const recoveryChunk = Math.min(remainingToAdjust, remainingBalance);
                const advDocRef = doc(firestore, 'users', branchId, 'advances', adv.id);
                batch.update(advDocRef, {
                  adjustedAmount: currentAdjusted + recoveryChunk,
                  status: currentAdjusted + recoveryChunk >= totalAdvance ? 'Closed' : 'Approved',
                });
                remainingToAdjust -= recoveryChunk;
              }
            }
          }
        }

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
        title: 'Salary & Advances Successfully Synchronized 🟢',
        description: `Updated ${updatedCount} employee salary record(s)${totalAdvanceRecovered > 0 ? ` and synchronized ₹${totalAdvanceRecovered.toLocaleString('en-IN')} in active advance recoveries` : ''} from Google Sheet for ${month}/${year}. Flowed into Accounts & Budget actuals.`,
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
            <span>Sync with Google Sheet</span>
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
                  Google Sheets Salary Sync
                </DialogTitle>
                <DialogDescription className="text-xs font-semibold text-slate-600">
                  ਗੂਗਲ ਸ਼ੀਟ ਨਾਲ ਤਨਖਾਹ ਸਿੰਕ • Update app records from your linked Google Sheet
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
          <div className="space-y-6 py-2">
            <Tabs value={activeTab} onValueChange={(val: any) => setActiveTab(val)} className="w-full">
              <TabsList className="grid grid-cols-2 p-1.5 h-12 bg-slate-100 rounded-2xl">
                <TabsTrigger
                  value="export"
                  className="rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-emerald-950 data-[state=active]:shadow-sm flex items-center justify-center gap-2"
                >
                  <Download className="h-4 w-4 text-emerald-600" />
                  <span>1. Export Live Sheet (Formulas)</span>
                </TabsTrigger>
                <TabsTrigger
                  value="sync"
                  className="rounded-xl font-black text-xs uppercase tracking-wider data-[state=active]:bg-white data-[state=active]:text-emerald-950 data-[state=active]:shadow-sm flex items-center justify-center gap-2"
                >
                  <Upload className="h-4 w-4 text-emerald-600" />
                  <span>2. Sync from Google Sheet</span>
                </TabsTrigger>
              </TabsList>

              {/* TAB 1: EXPORT CURRENT DATA & EDITABLE FORMULAS */}
              <TabsContent value="export" className="space-y-5 pt-3">
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs font-medium text-emerald-950 leading-relaxed space-y-1.5">
                  <div className="flex items-center gap-2 font-black text-emerald-900 uppercase tracking-wide text-xs">
                    <Sparkles className="h-4 w-4 text-emerald-600" />
                    <span>Live Salary &amp; Advance Structure Engine</span>
                  </div>
                  <p>
                    <strong>No blank outside template!</strong> This generates a complete spreadsheet loaded with your
                    <strong> current active staff, actual basic salaries, and active advance balances</strong> with
                    <strong> live working Excel/Google Sheets formulas</strong> tailored to each staff member&apos;s applied salary structure (EPF, ESI, HRA, DA, TDS, Advance Recovery, Net Pay).
                  </p>
                </div>

                {/* Month and Year Selectors */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                </div>

                {/* CURRENT ROSTER & ADVANCE KPI METRICS */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-slate-600" />
                      <span>Active Roster</span>
                    </div>
                    <div className="text-xl font-black text-slate-900 mt-1">
                      {(employees || []).filter(e => !e.status || e.status === 'Active').length} Staff
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">Pre-populated in sheet</div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200">
                    <div className="text-[10px] font-black uppercase text-amber-800 flex items-center gap-1.5">
                      <HandCoins className="h-3.5 w-3.5 text-amber-600" />
                      <span>Active Staff Advances</span>
                    </div>
                    <div className="text-xl font-black text-amber-950 mt-1">
                      ₹{advanceStats.totalOutstanding.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] text-amber-800/80 font-bold mt-0.5">
                      {advanceStats.countWithAdvance} staff with recovery formulas
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-indigo-50/80 border border-indigo-200">
                    <div className="text-[10px] font-black uppercase text-indigo-800 flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-indigo-600" />
                      <span>Salary Structures</span>
                    </div>
                    <div className="text-xl font-black text-indigo-950 mt-1">
                      {(salaryStructures || []).length} Applied
                    </div>
                    <div className="text-[10px] text-indigo-800/80 font-bold mt-0.5">
                      Columns dynamic to staff groups
                    </div>
                  </div>
                </div>

                {/* EXPORT ACTION BUTTON */}
                <div className="p-4 rounded-2xl border bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h4 className="text-xs font-black uppercase text-emerald-950">
                      Generate Live Spreadsheet
                    </h4>
                    <p className="text-[11px] text-emerald-900/80 font-medium mt-0.5">
                      Includes current basic salaries, active advance balances, and editable formulas.
                    </p>
                  </div>
                  <Button
                    onClick={handleDownloadLiveSheet}
                    className="h-11 px-5 rounded-2xl font-black text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-md flex items-center gap-2 shrink-0"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download Live Sheet (.xlsx)</span>
                  </Button>
                </div>

                {/* 3-STEP GUIDE FOR GOOGLE SHEETS */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    How to use with Google Sheets:
                  </div>
                  <ol className="list-decimal pl-4 space-y-1.5 text-slate-700 text-[11px]">
                    <li>
                      Download the live spreadsheet above containing your current staff, salaries, and active advances.
                    </li>
                    <li>
                      Go to <a href="https://sheets.google.com" target="_blank" rel="noreferrer" className="text-emerald-700 font-bold underline">Google Sheets</a>, click <strong>File &gt; Open &gt; Upload</strong>. Edit attendance, basic pay, or advance recoveries — all formulas update in real time.
                    </li>
                    <li>
                      Click <strong>Share &gt; Anyone with the link can view</strong>, copy the link, and switch to <strong>&quot;2. Sync from Google Sheet&quot;</strong> to pull back into the Ledger.
                    </li>
                  </ol>
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    onClick={() => setActiveTab('sync')}
                    className="h-11 px-5 rounded-2xl font-black text-xs bg-slate-900 hover:bg-slate-800 text-white shadow-sm flex items-center gap-2"
                  >
                    <span>Proceed to Sync from Google Sheet</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </TabsContent>

              {/* TAB 2: URL INPUT & SYNC */}
              <TabsContent value="sync" className="space-y-5 pt-3">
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

                  {/* Month, Year and Status Selectors */}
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
              </TabsContent>
            </Tabs>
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
                      ? 'All employee entries match branch roster. Applied structures, advance recoveries, and formulas verified.'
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
                    <TableHead>Designation &amp; Structure</TableHead>
                    <TableHead className="text-center">Days</TableHead>
                    <TableHead className="text-right">Basic</TableHead>
                    <TableHead className="text-right">Allowances</TableHead>
                    <TableHead className="text-right">Gross</TableHead>
                    <TableHead className="text-right">Advance Recovery</TableHead>
                    <TableHead className="text-right">Total Ded.</TableHead>
                    <TableHead className="text-right">Net Salary</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="text-center pr-4">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={11} className="h-28 text-center text-xs text-muted-foreground font-medium">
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
                            <div className="flex items-center gap-1.5">
                              <span>{rec.name}</span>
                              {(rec as any).isOverridden && (
                                <Badge className="bg-amber-100 text-amber-900 border border-amber-300 text-[8px] font-black px-1 py-0">
                                  Override
                                </Badge>
                              )}
                            </div>
                            {rec.employeeId && (
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {rec.employeeId}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-slate-600 text-[11px]">
                          <div>{rec.designation || 'Staff'}</div>
                          {rec.appliedStructureName && (
                            <div className="text-[10px] font-bold text-indigo-700">
                              {rec.appliedStructureName}
                            </div>
                          )}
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
                        <TableCell className="text-right font-mono font-bold">
                          {rec.advance > 0 ? (
                            <div className="flex flex-col items-end">
                              <span className="text-amber-800">{currencyFormatter.format(rec.advance)}</span>
                              {rec.outstandingAdvanceBalance !== undefined && rec.outstandingAdvanceBalance > 0 && (
                                <span className="text-[9px] font-semibold text-muted-foreground">
                                  Bal: ₹{rec.balanceAdvanceAfterSalary?.toLocaleString('en-IN')}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">₹0</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-rose-700">
                          {currencyFormatter.format(rec.totalDeductions)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-black text-emerald-800">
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
                        <TableCell className="text-center pr-4">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingRecord(rec);
                              setEditFormData({
                                ...rec,
                                proratedBasic: rec.proratedBasic || rec.baseAmount,
                              });
                              setIsOverrideModalOpen(true);
                            }}
                            className="h-7 px-2.5 text-[10px] font-black uppercase text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border-indigo-200 rounded-lg gap-1"
                          >
                            <span>Override</span>
                          </Button>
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

      {/* Individual Row Override Dialog */}
      <Dialog open={isOverrideModalOpen} onOpenChange={setIsOverrideModalOpen}>
        <DialogContent className="max-w-xl rounded-3xl p-6 bg-white border-slate-200">
          <DialogHeader className="border-b pb-3">
            <div className="flex items-center gap-2">
              <Badge className="bg-indigo-100 text-indigo-800 text-[10px] font-black uppercase">
                Override &amp; Recalculate
              </Badge>
            </div>
            <DialogTitle className="text-lg font-black text-slate-900 mt-1">
              Override Salary Components: {editingRecord?.name}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500 font-medium">
              Structure: <span className="font-bold text-slate-800">{editingRecord?.appliedStructureName || 'No Structure (Direct Pay)'}</span>
              {!editingRecord?.matchedEmployee?.salaryStructureId && (
                <span className="ml-2 text-rose-600 font-bold">• EPF & ESI Exempt (No Structure)</span>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3 max-h-[60vh] overflow-y-auto">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Payable Days</Label>
                <Input
                  type="number"
                  value={editFormData.payableDays ?? ''}
                  onChange={e => setEditFormData({ ...editFormData, payableDays: Number(e.target.value) })}
                  className="h-9 rounded-xl font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Prorated Basic (₹)</Label>
                <Input
                  type="number"
                  value={editFormData.proratedBasic ?? ''}
                  onChange={e => setEditFormData({ ...editFormData, proratedBasic: Number(e.target.value) })}
                  className="h-9 rounded-xl font-mono text-xs font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-2xl border space-y-2">
              <div className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">Earnings / Allowances</div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold text-slate-600">HRA</Label>
                  <Input
                    type="number"
                    value={editFormData.hra ?? ''}
                    onChange={e => setEditFormData({ ...editFormData, hra: Number(e.target.value) })}
                    className="h-8 rounded-lg font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold text-slate-600">DA</Label>
                  <Input
                    type="number"
                    value={editFormData.da ?? ''}
                    onChange={e => setEditFormData({ ...editFormData, da: Number(e.target.value) })}
                    className="h-8 rounded-lg font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold text-slate-600">Medical</Label>
                  <Input
                    type="number"
                    value={editFormData.medicalAllowance ?? ''}
                    onChange={e => setEditFormData({ ...editFormData, medicalAllowance: Number(e.target.value) })}
                    className="h-8 rounded-lg font-mono text-xs"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-[9px] font-bold text-slate-600">Other Allowances</Label>
                <Input
                  type="number"
                  value={editFormData.otherAllowances ?? ''}
                  onChange={e => setEditFormData({ ...editFormData, otherAllowances: Number(e.target.value) })}
                  className="h-8 rounded-lg font-mono text-xs"
                />
              </div>
            </div>

            <div className="p-3 bg-rose-50/50 rounded-2xl border border-rose-200 space-y-2">
              <div className="text-[10px] font-black uppercase text-rose-800 tracking-wider flex items-center justify-between">
                <span>Deductions</span>
                <span className="text-[9px] font-mono text-rose-600">EPF is 24% (Max ₹3,600)</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold text-slate-600">EPF (24%)</Label>
                  <Input
                    type="number"
                    value={editFormData.epfDeduction ?? ''}
                    onChange={e => setEditFormData({ ...editFormData, epfDeduction: Number(e.target.value) })}
                    className="h-8 rounded-lg font-mono text-xs font-bold text-rose-800"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold text-slate-600">ESI (4%)</Label>
                  <Input
                    type="number"
                    value={editFormData.esiDeduction ?? ''}
                    onChange={e => setEditFormData({ ...editFormData, esiDeduction: Number(e.target.value) })}
                    className="h-8 rounded-lg font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold text-slate-600">Advance Rec.</Label>
                  <Input
                    type="number"
                    value={editFormData.advance ?? ''}
                    onChange={e => setEditFormData({ ...editFormData, advance: Number(e.target.value) })}
                    className="h-8 rounded-lg font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold text-slate-600">TDS / IT</Label>
                  <Input
                    type="number"
                    value={editFormData.tdsDeduction ?? ''}
                    onChange={e => setEditFormData({ ...editFormData, tdsDeduction: Number(e.target.value) })}
                    className="h-8 rounded-lg font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[9px] font-bold text-slate-600">Other Deductions</Label>
                  <Input
                    type="number"
                    value={editFormData.otherDeductions ?? ''}
                    onChange={e => setEditFormData({ ...editFormData, otherDeductions: Number(e.target.value) })}
                    className="h-8 rounded-lg font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Live Recalculate Button */}
            <div className="flex items-center justify-between p-3 bg-indigo-50/70 rounded-2xl border border-indigo-200">
              <div>
                <div className="text-xs font-black text-indigo-950">Statutory Recalculator</div>
                <div className="text-[10px] text-indigo-800">Recalculate Gross, Deductions (EPF 24%), and Net Pay</div>
              </div>
              <Button
                size="sm"
                type="button"
                onClick={handleRecalculateRowOverride}
                className="h-8 px-3 rounded-xl font-black text-xs bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Recalculate</span>
              </Button>
            </div>

            {/* Summary Totals */}
            <div className="grid grid-cols-3 gap-2 text-center p-3 bg-slate-100 rounded-2xl">
              <div>
                <span className="text-[9px] font-black uppercase text-slate-500 block">Gross Salary</span>
                <span className="text-xs font-black text-slate-900">₹{(Number(editFormData.grossSalary) || 0).toLocaleString('en-IN')}</span>
              </div>
              <div>
                <span className="text-[9px] font-black uppercase text-rose-600 block">Total Deductions</span>
                <span className="text-xs font-black text-rose-700">₹{(Number(editFormData.totalDeductions) || 0).toLocaleString('en-IN')}</span>
              </div>
              <div>
                <span className="text-[9px] font-black uppercase text-emerald-700 block">Net Salary</span>
                <span className="text-xs font-black text-emerald-800">₹{(Number(editFormData.netSalary) || 0).toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2 border-t pt-3">
            <Button variant="ghost" onClick={() => setIsOverrideModalOpen(false)} className="rounded-xl text-xs font-bold">
              Cancel
            </Button>
            <Button onClick={handleSaveRowOverride} className="rounded-xl text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
              <Check className="h-4 w-4" />
              Apply &amp; Save Override
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
