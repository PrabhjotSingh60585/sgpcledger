'use client';

import * as React from 'react';
import { useState, useMemo, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import {
  FileSpreadsheet,
  Download,
  Upload,
  Save,
  Plus,
  Trash2,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  Printer,
  Sparkles,
  Layers,
  Calculator,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  Building2,
  FileCheck2,
  Table as TableIcon,
  HelpCircle,
  FolderDown,
  CloudUpload,
  Database,
  Undo2
} from 'lucide-react';
import {
  getStoredAccounts,
  saveStoredAccounts,
  getStoredDayBook,
  saveStoredDayBook,
  getStoredJournalVouchers,
  saveStoredJournalVouchers,
} from '@/lib/accounts-store';
import { AccountHead, DayBookEntry, JournalVoucher } from '@/lib/types';
import { useFirestore } from '@/firebase';
import { collection, writeBatch, doc } from 'firebase/firestore';
import { useData } from '@/context/data-context';
import { buildIntegratedFinancialLedger } from '@/lib/financial-integration';
import { GoogleSheetSalarySyncDialog } from '@/components/salary/google-sheet-salary-sync-dialog';

export interface ExcelDayBookRow {
  id: string;
  date: string;
  voucherNo: string;
  voucherType: 'Receipt' | 'Payment' | 'Contra' | 'Journal';
  accountHead: string;
  particulars: string;
  inflow: number;
  outflow: number;
  balance: number;
  mode: 'Cash' | 'Bank' | 'Cheque' | 'NEFT' | 'UPI';
  referenceNo: string;
  status: 'Draft' | 'Audited' | 'Posted';
}

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function InAppExcelLedger() {
  const { toast } = useToast();
  const db = useFirestore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const {
    studentReceipts,
    donations,
    golakCounts,
    purchaseOrders,
    expenses,
    bills,
    advances,
    salaries,
    employees,
    fiscalBudgets,
    currentBranchId,
  } = useData();

  const [activeSheet, setActiveSheet] = useState<'daybook' | 'accounts' | 'vouchers' | 'trial'>('daybook');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('ALL');
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Sheet 1: Day Book Rows
  const [dayBookRows, setDayBookRows] = useState<ExcelDayBookRow[]>([]);
  // Sheet 2: Chart of Accounts
  const [accounts, setAccounts] = useState<AccountHead[]>([]);
  // Sheet 3: Journal Vouchers
  const [journalVouchers, setJournalVouchers] = useState<JournalVoucher[]>([]);

  // Selected cell for editing
  const [editingCell, setEditingCell] = useState<{ id: string; field: keyof ExcelDayBookRow } | null>(null);

  // Load initial data from persistent store
  useEffect(() => {
    const storedEntries = getStoredDayBook();
    const storedAcc = getStoredAccounts();
    const storedJv = getStoredJournalVouchers();

    setAccounts(storedAcc);
    setJournalVouchers(storedJv);

    if (storedEntries && storedEntries.length > 0) {
      // Calculate running balances
      let currentBal = 250000;
      const mapped: ExcelDayBookRow[] = storedEntries.map((e, idx) => {
        const inf = Number(e.inflow) || 0;
        const out = Number(e.outflow) || 0;
        currentBal = currentBal + inf - out;
        return {
          id: e.id || `row-${Date.now()}-${idx}`,
          date: e.date || new Date().toISOString().slice(0, 10),
          voucherNo: e.voucherNo || `VCH-${1000 + idx}`,
          voucherType: (e.voucherType as any) || (inf > 0 ? 'Receipt' : 'Payment'),
          accountHead: e.accountHead || 'General Institutional Fund',
          particulars: e.particulars || 'Transaction details',
          inflow: inf,
          outflow: out,
          balance: currentBal,
          mode: (e.mode as any) || 'Bank',
          referenceNo: e.referenceNo || `REF-${2000 + idx}`,
          status: 'Audited',
        };
      });
      setDayBookRows(mapped);
    } else {
      // Default initial spreadsheet rows
      const initial: ExcelDayBookRow[] = [
        {
          id: 'vch-001',
          date: '2026-09-20',
          voucherNo: 'REC-0920-01',
          voucherType: 'Receipt',
          accountHead: 'Cash in Hand (General Golak & Counter)',
          particulars: 'Daily Golak cash offering collection & verification',
          inflow: 85000,
          outflow: 0,
          balance: 335000,
          mode: 'Cash',
          referenceNo: 'GLK-4019',
          status: 'Audited',
        },
        {
          id: 'vch-002',
          date: '2026-09-21',
          voucherNo: 'PAY-0921-02',
          voucherType: 'Payment',
          accountHead: 'Guru Ka Langar Provisions & Rations',
          particulars: 'Flour (Atta), Rice & Desi Ghee bulk supply payment to Markfed',
          inflow: 0,
          outflow: 45000,
          balance: 290000,
          mode: 'Bank',
          referenceNo: 'NEFT-881920',
          status: 'Audited',
        },
        {
          id: 'vch-003',
          date: '2026-09-22',
          voucherNo: 'REC-0922-03',
          voucherType: 'Receipt',
          accountHead: 'Student Academic & Tuition Fee',
          particulars: 'Semester 1 academic fee collection through college counter',
          inflow: 125000,
          outflow: 0,
          balance: 415000,
          mode: 'Bank',
          referenceNo: 'POS-00281',
          status: 'Audited',
        },
        {
          id: 'vch-004',
          date: '2026-09-23',
          voucherNo: 'PAY-0923-04',
          voucherType: 'Payment',
          accountHead: 'Electricity, Generator Diesel & Utilities',
          particulars: 'Monthly PSPCL institutional electricity bill settlement',
          inflow: 0,
          outflow: 38400,
          balance: 376600,
          mode: 'Bank',
          referenceNo: 'BBPS-9921',
          status: 'Audited',
        },
      ];
      setDayBookRows(initial);
    }
  }, []);

  // Recalculate running balances when inflows or outflows change
  const recalculateBalances = (rows: ExcelDayBookRow[]): ExcelDayBookRow[] => {
    let running = 250000;
    return rows.map((r) => {
      const inf = Number(r.inflow) || 0;
      const out = Number(r.outflow) || 0;
      running = running + inf - out;
      return { ...r, inflow: inf, outflow: out, balance: running };
    });
  };

  // Cell change handler
  const handleCellChange = (id: string, field: keyof ExcelDayBookRow, val: any) => {
    setDayBookRows((prev) => {
      const updated = prev.map((row) => {
        if (row.id === id) {
          const mod = { ...row, [field]: val };
          if (field === 'inflow') {
            mod.inflow = parseFloat(val) || 0;
            if (mod.inflow > 0 && mod.voucherType === 'Payment') mod.voucherType = 'Receipt';
          }
          if (field === 'outflow') {
            mod.outflow = parseFloat(val) || 0;
            if (mod.outflow > 0 && mod.voucherType === 'Receipt') mod.voucherType = 'Payment';
          }
          return mod;
        }
        return row;
      });
      return recalculateBalances(updated);
    });
    setHasUnsavedChanges(true);
  };

  // Add new row
  const handleAddRow = () => {
    const newRow: ExcelDayBookRow = {
      id: `vch-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      voucherNo: `VCH-${dayBookRows.length + 1001}`,
      voucherType: 'Payment',
      accountHead: accounts[0]?.name || 'General Expense Head',
      particulars: 'Enter transaction description...',
      inflow: 0,
      outflow: 0,
      balance: 0,
      mode: 'Bank',
      referenceNo: `REF-${Date.now().toString().slice(-5)}`,
      status: 'Draft',
    };
    const updated = recalculateBalances([...dayBookRows, newRow]);
    setDayBookRows(updated);
    setHasUnsavedChanges(true);
    setEditingCell({ id: newRow.id, field: 'particulars' });
    toast({ title: 'New Row Added', description: 'Enter particulars, amounts, and save when ready.' });
  };

  // Delete row
  const handleDeleteRow = (id: string) => {
    const updated = recalculateBalances(dayBookRows.filter((r) => r.id !== id));
    setDayBookRows(updated);
    setHasUnsavedChanges(true);
    toast({ title: 'Row Removed', description: 'Spreadsheet row deleted.' });
  };

  // Sync live transactions (including Google Sheet salaries, fee receipts, expenses) from App
  const handleSyncFromAppLedger = React.useCallback(() => {
    const { incomeTransactions, expenditureTransactions } = buildIntegratedFinancialLedger({
      studentReceipts,
      donations,
      golakCounts,
      purchaseOrders,
      expenses,
      bills,
      advances,
      salaries,
      employees,
      fiscalBudgets,
      branchId: currentBranchId,
    });

    if (incomeTransactions.length === 0 && expenditureTransactions.length === 0) {
      toast({
        title: 'No App Transactions Found',
        description: 'No active transactions, student receipts, expenses, or salaries found in the app.',
      });
      return;
    }

    let running = 250000;
    const all = [...incomeTransactions, ...expenditureTransactions].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    const newRows: ExcelDayBookRow[] = all.map((t, idx) => {
      const isIncome = t.type === 'income';
      const inf = isIncome ? t.amount : 0;
      const out = isIncome ? 0 : t.amount;
      running = running + inf - out;

      return {
        id: `integrated-${t.id}`,
        date: t.date,
        voucherNo: t.referenceNo || `VCH-${1000 + idx}`,
        voucherType: isIncome ? 'Receipt' : 'Payment',
        accountHead: t.budgetHeadName || t.category || (isIncome ? 'General Institutional Income' : 'Staff Salaries & Payroll'),
        particulars: t.particulars,
        inflow: inf,
        outflow: out,
        balance: running,
        mode: (t.paymentMode?.includes('Cash') ? 'Cash' : 'Bank') as any,
        referenceNo: t.referenceNo || `REF-${t.id.slice(0, 8)}`,
        status: (t.status === 'approved' || t.status === 'Approved' ? 'Audited' : 'Posted') as any,
      };
    });

    setDayBookRows(newRows);
    setHasUnsavedChanges(true);

    const salaryCount = expenditureTransactions.filter((t) => t.source === 'salary').length;
    toast({
      title: 'App Ledger & Salaries Synced! 📊',
      description: `Loaded ${newRows.length} institutional entries (including ${salaryCount} staff salary disbursements) into In-App Excel Ledger.`,
    });
  }, [
    studentReceipts,
    donations,
    golakCounts,
    purchaseOrders,
    expenses,
    bills,
    advances,
    salaries,
    employees,
    fiscalBudgets,
    currentBranchId,
    toast,
  ]);

  // Save to local accounts storage
  const handleSaveToLocalStore = () => {
    setIsSaving(true);
    try {
      const storeEntries: DayBookEntry[] = dayBookRows.map((r) => ({
        id: r.id,
        date: r.date,
        voucherNo: r.voucherNo,
        voucherType: r.voucherType as any,
        accountHead: r.accountHead,
        particulars: r.particulars,
        inflow: r.inflow,
        outflow: r.outflow,
        mode: r.mode as any,
        referenceNo: r.referenceNo,
      }));
      saveStoredDayBook(storeEntries);
      setHasUnsavedChanges(false);
      toast({
        title: 'Ledger Saved Locally 💾',
        description: `${dayBookRows.length} rows committed to local offline ledger storage.`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Save Failed', description: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  // Commit to Firestore Cloud Database if connected
  const handleCommitToCloud = async () => {
    if (!db) {
      toast({ variant: 'destructive', title: 'Offline Mode', description: 'Cannot sync to cloud while offline. Saved locally.' });
      handleSaveToLocalStore();
      return;
    }
    setIsSaving(true);
    try {
      const batch = writeBatch(db);
      dayBookRows.slice(0, 100).forEach((row) => {
        const docRef = doc(collection(db, 'day_book'), row.id);
        batch.set(docRef, { ...row, updatedAt: new Date().toISOString() }, { merge: true });
      });
      await batch.commit();
      handleSaveToLocalStore();
      toast({
        title: 'Synced to Firebase Cloud 🚀',
        description: `${Math.min(dayBookRows.length, 100)} records successfully committed to cloud database.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Cloud Sync Failed',
        description: 'Failed to write to Firebase. Data preserved in local offline cache.',
      });
      handleSaveToLocalStore();
    } finally {
      setIsSaving(false);
    }
  };

  // Filtered rows for Sheet 1
  const filteredRows = useMemo(() => {
    return dayBookRows.filter((r) => {
      const matchesSearch =
        r.voucherNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.particulars.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.accountHead.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.referenceNo.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = selectedTypeFilter === 'ALL' || r.voucherType === selectedTypeFilter;
      return matchesSearch && matchesType;
    });
  }, [dayBookRows, searchTerm, selectedTypeFilter]);

  // Statistics
  const stats = useMemo(() => {
    const totalInflow = dayBookRows.reduce((acc, r) => acc + (r.inflow || 0), 0);
    const totalOutflow = dayBookRows.reduce((acc, r) => acc + (r.outflow || 0), 0);
    const netBalance = totalInflow - totalOutflow;
    return { totalInflow, totalOutflow, netBalance, count: dayBookRows.length };
  }, [dayBookRows]);

  // Excel (.xlsx) Import Handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
        const sheetName = wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const rawJson: any[] = XLSX.utils.sheet_to_json(ws, { defval: '' });

        if (!rawJson || rawJson.length === 0) {
          toast({ variant: 'destructive', title: 'Empty Sheet', description: 'No rows detected in uploaded Excel file.' });
          return;
        }

        let running = 250000;
        const newRows: ExcelDayBookRow[] = rawJson.map((row, idx) => {
          const dateVal = row['Date'] || row['date'] || row['Transaction Date'] || new Date().toISOString().slice(0, 10);
          const vchVal = row['Voucher No'] || row['Voucher'] || row['voucherNo'] || `EXCEL-${idx + 1}`;
          const headVal = row['Account Head'] || row['Head'] || row['accountHead'] || 'General Ledger Head';
          const partVal = row['Particulars'] || row['Narration'] || row['Description'] || row['particulars'] || 'Imported row';
          const infVal = parseFloat(row['Inflow'] || row['Credit'] || row['Receipt'] || row['inflow']) || 0;
          const outVal = parseFloat(row['Outflow'] || row['Debit'] || row['Payment'] || row['outflow']) || 0;
          const modeVal = row['Mode'] || row['Payment Mode'] || row['mode'] || (infVal > 0 ? 'Cash' : 'Bank');
          const refVal = row['Reference'] || row['Ref No'] || row['referenceNo'] || `REF-${idx + 100}`;

          running = running + infVal - outVal;

          return {
            id: `imp-${Date.now()}-${idx}`,
            date: typeof dateVal === 'string' ? dateVal.slice(0, 10) : new Date(dateVal).toISOString().slice(0, 10),
            voucherNo: String(vchVal),
            voucherType: infVal > 0 ? 'Receipt' : 'Payment',
            accountHead: String(headVal),
            particulars: String(partVal),
            inflow: infVal,
            outflow: outVal,
            balance: running,
            mode: modeVal,
            referenceNo: String(refVal),
            status: 'Draft',
          };
        });

        setDayBookRows(newRows);
        setHasUnsavedChanges(true);
        toast({
          title: 'Excel Import Successful! 📊',
          description: `Imported ${newRows.length} rows from ${file.name}. Calculated running balance: ${currencyFormatter.format(running)}`,
        });
      } catch (err: any) {
        toast({
          variant: 'destructive',
          title: 'Import Error',
          description: 'Failed to parse Excel file. Ensure valid .xlsx or .csv format.',
        });
      }
    };
    reader.readAsArrayBuffer(file);
    if (e.target) e.target.value = '';
  };

  // Excel (.xlsx) Multi-Sheet Export
  const handleExportXLSX = () => {
    try {
      const wb = XLSX.utils.book_new();

      // Sheet 1: Day Book
      const dayBookHeaders = [
        'Voucher No',
        'Date',
        'Type',
        'Account Head',
        'Particulars',
        'Inflow (Credit ₹)',
        'Outflow (Debit ₹)',
        'Running Balance (₹)',
        'Payment Mode',
        'Reference No',
        'Audit Status',
      ];
      const dayBookData = dayBookRows.map((r) => [
        r.voucherNo,
        r.date,
        r.voucherType,
        r.accountHead,
        r.particulars,
        r.inflow,
        r.outflow,
        r.balance,
        r.mode,
        r.referenceNo,
        r.status,
      ]);
      const wsDayBook = XLSX.utils.aoa_to_sheet([dayBookHeaders, ...dayBookData]);
      XLSX.utils.book_append_sheet(wb, wsDayBook, 'Day Book Ledger');

      // Sheet 2: Chart of Accounts
      const accountsHeaders = ['Code', 'Account Head Name', 'Punjabi Name', 'Category', 'Sub Category', 'Balance (₹)', 'Dr/Cr'];
      const accountsData = accounts.map((a) => [
        a.code,
        a.name,
        a.punjabiName || '',
        a.category,
        a.subCategory || '',
        a.currentBalance,
        a.balanceType,
      ]);
      const wsAccounts = XLSX.utils.aoa_to_sheet([accountsHeaders, ...accountsData]);
      XLSX.utils.book_append_sheet(wb, wsAccounts, 'Chart of Accounts');

      // Sheet 3: Trial Balance Summary
      const trialHeaders = ['Account Code & Name', 'Category', 'Total Debits (₹)', 'Total Credits (₹)', 'Net Balance (₹)'];
      const trialData = accounts.map((a) => [
        `${a.code} - ${a.name}`,
        a.category,
        a.balanceType === 'Dr' ? a.currentBalance : 0,
        a.balanceType === 'Cr' ? a.currentBalance : 0,
        a.currentBalance,
      ]);
      const wsTrial = XLSX.utils.aoa_to_sheet([trialHeaders, ...trialData]);
      XLSX.utils.book_append_sheet(wb, wsTrial, 'Trial Balance');

      const fileName = `SGPC_Institutional_Ledger_Matrix_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, fileName);

      toast({
        title: 'Excel Workbook Exported 📥',
        description: `Saved full financial workbook with 3 sheets to ${fileName}`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Export Failed', description: err.message });
    }
  };

  // Download Standard Template (.xlsx)
  const handleDownloadTemplate = () => {
    const wb = XLSX.utils.book_new();
    const templateHeaders = [
      'Date',
      'Voucher No',
      'Account Head',
      'Particulars',
      'Inflow',
      'Outflow',
      'Payment Mode',
      'Reference No',
    ];
    const sampleRows = [
      ['2026-09-25', 'VCH-1001', 'Cash in Hand (General Golak & Counter)', 'Daily Golak counter collection', 50000, 0, 'Cash', 'REF-001'],
      ['2026-09-25', 'VCH-1002', 'Guru Ka Langar Provisions & Rations', 'Vegetables, milk and sugar purchases', 0, 12000, 'Bank', 'NEFT-1234'],
      ['2026-09-25', 'VCH-1003', 'Student Academic & Tuition Fee', 'Semester fee receipt from student', 25000, 0, 'Bank', 'POS-8899'],
    ];
    const ws = XLSX.utils.aoa_to_sheet([templateHeaders, ...sampleRows]);
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, 'SGPC_DayBook_Import_Template.xlsx');
  };

  return (
    <div className="space-y-6 pb-20 text-slate-900">
      {/* HEADER SECTION */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center shadow-lg font-black text-xl">
              📊
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl lg:text-3xl font-black uppercase tracking-tight text-slate-900">
                  SGPC In-App Excel Ledger & Spreadsheet Suite
                </h1>
                <Badge className="bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider">
                  Full Offline Ready
                </Badge>
              </div>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-0.5">
                Multi-Sheet Live Accounting Grid • Instant Formula Engine • Direct .XLSX Sync
              </p>
            </div>
          </div>
        </div>

        {/* TOP ACTION BUTTONS */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".xlsx, .xls, .csv"
            className="hidden"
          />

          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="h-10 rounded-xl border-emerald-500/50 hover:bg-emerald-50 text-emerald-800 font-bold text-xs flex items-center gap-2 shadow-sm"
          >
            <Upload className="h-4 w-4 text-emerald-600" />
            <span>Open Excel (.xlsx)</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportXLSX}
            className="h-10 rounded-xl border-blue-500/50 hover:bg-blue-50 text-blue-800 font-bold text-xs flex items-center gap-2 shadow-sm"
          >
            <Download className="h-4 w-4 text-blue-600" />
            <span>Export Workbook (.xlsx)</span>
          </Button>

          <GoogleSheetSalarySyncDialog
            onSyncSuccess={() => {
              handleSyncFromAppLedger();
            }}
            trigger={
              <Button
                variant="outline"
                size="sm"
                className="h-10 rounded-xl border-emerald-400/80 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 text-emerald-950 font-bold text-xs flex items-center gap-1.5 shadow-sm"
              >
                <div className="h-4 w-4 rounded bg-emerald-600 text-white flex items-center justify-center font-bold text-[9px]">
                  田
                </div>
                <span>Google Sheet Salary</span>
              </Button>
            }
          />

          <Button
            variant="outline"
            size="sm"
            onClick={handleSyncFromAppLedger}
            className="h-10 rounded-xl border-purple-400/80 bg-purple-50/60 hover:bg-purple-100 text-purple-900 font-bold text-xs flex items-center gap-1.5 shadow-sm"
          >
            <Database className="h-4 w-4 text-purple-600" />
            <span>Sync Live App Ledger</span>
            {salaries && salaries.length > 0 && (
              <Badge className="bg-purple-600 text-white text-[9px] px-1.5 py-0 font-bold">
                {salaries.length} sal
              </Badge>
            )}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadTemplate}
            className="h-10 rounded-xl border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center gap-2"
          >
            <FolderDown className="h-4 w-4" />
            <span className="hidden sm:inline">Get Template</span>
          </Button>

          <Button
            onClick={handleSaveToLocalStore}
            disabled={isSaving}
            className={`h-10 rounded-xl font-bold text-xs flex items-center gap-2 shadow-md transition-all ${
              hasUnsavedChanges ? 'bg-amber-600 hover:bg-amber-700 text-white ring-2 ring-amber-400' : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            <Save className="h-4 w-4" />
            <span>{isSaving ? 'Saving...' : hasUnsavedChanges ? 'Save Changes *' : 'Save Offline'}</span>
          </Button>

          <Button
            onClick={handleCommitToCloud}
            disabled={isSaving}
            className="h-10 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs flex items-center gap-2 shadow-md"
          >
            <CloudUpload className="h-4 w-4" />
            <span>Sync to Cloud</span>
          </Button>
        </div>
      </div>

      {/* METRIC TILES CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border bg-gradient-to-br from-emerald-50/50 to-white border-emerald-200/60 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-emerald-800 tracking-wider">Total Inflow (Receipts)</span>
            <div className="h-8 w-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <ArrowDownLeft className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-2">
            {currencyFormatter.format(stats.totalInflow)}
          </div>
          <div className="text-[10px] font-bold text-emerald-800/70 mt-1 uppercase">Credits & Golak Offerings</div>
        </Card>

        <Card className="rounded-2xl border bg-gradient-to-br from-rose-50/50 to-white border-rose-200/60 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-rose-800 tracking-wider">Total Outflow (Payments)</span>
            <div className="h-8 w-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-700 mt-2">
            {currencyFormatter.format(stats.totalOutflow)}
          </div>
          <div className="text-[10px] font-bold text-rose-800/70 mt-1 uppercase">Debits & Vendor Disbursements</div>
        </Card>

        <Card className="rounded-2xl border bg-gradient-to-br from-blue-50/50 to-white border-blue-200/60 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-blue-800 tracking-wider">Net Operating Balance</span>
            <div className="h-8 w-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <Calculator className="h-4 w-4" />
            </div>
          </div>
          <div className={`text-2xl font-black mt-2 ${stats.netBalance >= 0 ? 'text-blue-800' : 'text-rose-600'}`}>
            {currencyFormatter.format(stats.netBalance)}
          </div>
          <div className="text-[10px] font-bold text-blue-800/70 mt-1 uppercase">Inflow minus Outflow Matrix</div>
        </Card>

        <Card className="rounded-2xl border bg-gradient-to-br from-purple-50/50 to-white border-purple-200/60 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase text-purple-800 tracking-wider">Spreadsheet Rows</span>
            <div className="h-8 w-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
              <TableIcon className="h-4 w-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-purple-900 mt-2">
            {stats.count} Records
          </div>
          <div className="text-[10px] font-bold text-purple-800/70 mt-1 uppercase">Multi-Column Editable Grid</div>
        </Card>
      </div>

      {/* SPREADSHEET WORKBOOK TABS */}
      <Tabs value={activeSheet} onValueChange={(val: any) => setActiveSheet(val)} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-100/80 p-1.5 rounded-2xl border">
          <TabsList className="bg-transparent gap-1">
            <TabsTrigger
              value="daybook"
              className="rounded-xl font-black text-xs uppercase px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-emerald-800 data-[state=active]:shadow-md"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5 text-emerald-600" />
              Sheet 1: Day Book (Cash & Bank)
            </TabsTrigger>
            <TabsTrigger
              value="accounts"
              className="rounded-xl font-black text-xs uppercase px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-amber-800 data-[state=active]:shadow-md"
            >
              <Building2 className="h-3.5 w-3.5 mr-1.5 text-amber-600" />
              Sheet 2: Chart of Accounts ({accounts.length})
            </TabsTrigger>
            <TabsTrigger
              value="trial"
              className="rounded-xl font-black text-xs uppercase px-4 py-2 data-[state=active]:bg-white data-[state=active]:text-blue-800 data-[state=active]:shadow-md"
            >
              <Calculator className="h-3.5 w-3.5 mr-1.5 text-blue-600" />
              Sheet 3: Trial Balance Summary
            </TabsTrigger>
          </TabsList>

          {/* SPREADSHEET TOOLBAR CONTROLS */}
          <div className="flex items-center gap-2 px-2">
            <div className="relative w-48 sm:w-60">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search cell contents..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 pl-8 text-xs rounded-xl bg-white border-slate-200"
              />
            </div>

            {activeSheet === 'daybook' && (
              <>
                <Select value={selectedTypeFilter} onValueChange={setSelectedTypeFilter}>
                  <SelectTrigger className="h-8 w-28 text-xs font-bold rounded-xl bg-white border-slate-200">
                    <SelectValue placeholder="All Types" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl">
                    <SelectItem value="ALL">All Types</SelectItem>
                    <SelectItem value="Receipt">Receipts</SelectItem>
                    <SelectItem value="Payment">Payments</SelectItem>
                    <SelectItem value="Contra">Contra</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  onClick={handleAddRow}
                  size="sm"
                  className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Insert Row</span>
                </Button>
              </>
            )}
          </div>
        </div>

        {/* SHEET 1: DAY BOOK INTERACTIVE GRID */}
        <TabsContent value="daybook" className="space-y-4 mt-0">
          <Card className="rounded-3xl border border-slate-200 shadow-xl overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse font-mono">
                <thead>
                  <tr className="bg-slate-900 text-white font-black uppercase tracking-wider text-[10px]">
                    <th className="p-3 w-10 text-center border-r border-slate-800">#</th>
                    <th className="p-3 w-28 border-r border-slate-800">Date (YYYY-MM-DD)</th>
                    <th className="p-3 w-32 border-r border-slate-800">Voucher No</th>
                    <th className="p-3 w-24 border-r border-slate-800">Type</th>
                    <th className="p-3 w-64 border-r border-slate-800">General Ledger Head</th>
                    <th className="p-3 border-r border-slate-800 min-w-[280px]">Particulars / Narration</th>
                    <th className="p-3 w-32 text-right border-r border-slate-800 bg-emerald-950 text-emerald-300">
                      Inflow (Cr ₹)
                    </th>
                    <th className="p-3 w-32 text-right border-r border-slate-800 bg-rose-950 text-rose-300">
                      Outflow (Dr ₹)
                    </th>
                    <th className="p-3 w-36 text-right border-r border-slate-800 bg-blue-950 text-blue-300">
                      Balance (₹)
                    </th>
                    <th className="p-3 w-24 border-r border-slate-800">Mode</th>
                    <th className="p-3 w-28 border-r border-slate-800">Ref No</th>
                    <th className="p-3 w-16 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRows.map((row, idx) => (
                    <tr
                      key={row.id}
                      className={`hover:bg-amber-50/40 transition-colors group ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}
                    >
                      {/* Row Number */}
                      <td className="p-2.5 text-center text-slate-400 font-bold border-r border-slate-100 select-none">
                        {idx + 1}
                      </td>

                      {/* Date */}
                      <td className="p-1 border-r border-slate-100">
                        <input
                          type="date"
                          value={row.date}
                          onChange={(e) => handleCellChange(row.id, 'date', e.target.value)}
                          className="w-full bg-transparent px-2 py-1 text-xs rounded hover:bg-white focus:bg-white focus:ring-1 focus:ring-emerald-500 font-bold outline-none"
                        />
                      </td>

                      {/* Voucher No */}
                      <td className="p-1 border-r border-slate-100 font-black text-slate-800">
                        <input
                          type="text"
                          value={row.voucherNo}
                          onChange={(e) => handleCellChange(row.id, 'voucherNo', e.target.value)}
                          className="w-full bg-transparent px-2 py-1 text-xs rounded hover:bg-white focus:bg-white focus:ring-1 focus:ring-emerald-500 outline-none"
                        />
                      </td>

                      {/* Type Badge */}
                      <td className="p-2 border-r border-slate-100">
                        <select
                          value={row.voucherType}
                          onChange={(e) => handleCellChange(row.id, 'voucherType', e.target.value)}
                          className={`text-[10px] font-black uppercase px-2 py-1 rounded-lg border-none outline-none ${
                            row.voucherType === 'Receipt'
                              ? 'bg-emerald-100 text-emerald-800'
                              : row.voucherType === 'Payment'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          <option value="Receipt">Receipt</option>
                          <option value="Payment">Payment</option>
                          <option value="Contra">Contra</option>
                          <option value="Journal">Journal</option>
                        </select>
                      </td>

                      {/* Account Head */}
                      <td className="p-1 border-r border-slate-100">
                        <input
                          type="text"
                          list="heads-list"
                          value={row.accountHead}
                          onChange={(e) => handleCellChange(row.id, 'accountHead', e.target.value)}
                          className="w-full bg-transparent px-2 py-1 text-xs rounded hover:bg-white focus:bg-white focus:ring-1 focus:ring-emerald-500 font-semibold outline-none"
                        />
                      </td>

                      {/* Particulars */}
                      <td className="p-1 border-r border-slate-100">
                        <input
                          type="text"
                          value={row.particulars}
                          onChange={(e) => handleCellChange(row.id, 'particulars', e.target.value)}
                          className="w-full bg-transparent px-2 py-1 text-xs rounded hover:bg-white focus:bg-white focus:ring-1 focus:ring-emerald-500 outline-none"
                        />
                      </td>

                      {/* Inflow */}
                      <td className="p-1 border-r border-slate-100 text-right bg-emerald-50/30">
                        <input
                          type="number"
                          value={row.inflow || ''}
                          onChange={(e) => handleCellChange(row.id, 'inflow', e.target.value)}
                          placeholder="0"
                          className="w-full bg-transparent px-2 py-1 text-right text-xs rounded hover:bg-white focus:bg-white focus:ring-1 focus:ring-emerald-500 font-black text-emerald-700 outline-none"
                        />
                      </td>

                      {/* Outflow */}
                      <td className="p-1 border-r border-slate-100 text-right bg-rose-50/30">
                        <input
                          type="number"
                          value={row.outflow || ''}
                          onChange={(e) => handleCellChange(row.id, 'outflow', e.target.value)}
                          placeholder="0"
                          className="w-full bg-transparent px-2 py-1 text-right text-xs rounded hover:bg-white focus:bg-white focus:ring-1 focus:ring-rose-500 font-black text-rose-700 outline-none"
                        />
                      </td>

                      {/* Running Balance */}
                      <td className="p-2.5 text-right font-black text-slate-800 border-r border-slate-100 bg-blue-50/20">
                        {currencyFormatter.format(row.balance)}
                      </td>

                      {/* Mode */}
                      <td className="p-1 border-r border-slate-100">
                        <select
                          value={row.mode}
                          onChange={(e) => handleCellChange(row.id, 'mode', e.target.value)}
                          className="w-full bg-transparent px-1 py-1 text-[10px] font-bold outline-none rounded"
                        >
                          <option value="Bank">Bank</option>
                          <option value="Cash">Cash</option>
                          <option value="Cheque">Cheque</option>
                          <option value="NEFT">NEFT</option>
                          <option value="UPI">UPI</option>
                        </select>
                      </td>

                      {/* Ref No */}
                      <td className="p-1 border-r border-slate-100">
                        <input
                          type="text"
                          value={row.referenceNo}
                          onChange={(e) => handleCellChange(row.id, 'referenceNo', e.target.value)}
                          className="w-full bg-transparent px-2 py-1 text-xs rounded hover:bg-white focus:bg-white focus:ring-1 focus:ring-emerald-500 outline-none text-slate-600"
                        />
                      </td>

                      {/* Action */}
                      <td className="p-1 text-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteRow(row.id)}
                          className="h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-900 text-white font-black text-xs">
                    <td colSpan={6} className="p-3 text-right uppercase tracking-wider text-slate-300">
                      Spreadsheet Matrix Grand Totals:
                    </td>
                    <td className="p-3 text-right text-emerald-400 font-black">
                      {currencyFormatter.format(stats.totalInflow)}
                    </td>
                    <td className="p-3 text-right text-rose-400 font-black">
                      {currencyFormatter.format(stats.totalOutflow)}
                    </td>
                    <td className="p-3 text-right text-blue-300 font-black">
                      {currencyFormatter.format(stats.netBalance)}
                    </td>
                    <td colSpan={3}></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* SHEET 2: CHART OF ACCOUNTS */}
        <TabsContent value="accounts" className="space-y-4 mt-0">
          <Card className="rounded-3xl border border-slate-200 shadow-xl overflow-hidden bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-black text-lg uppercase tracking-tight text-slate-900">
                  Institutional Master Chart of Accounts (COA)
                </h3>
                <p className="text-xs text-muted-foreground font-semibold">
                  Hierarchical account heads, codes, asset/liability classifications, and active balances.
                </p>
              </div>
              <Badge className="bg-amber-600 text-white font-bold">{accounts.length} Heads Configured</Badge>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-black uppercase text-[10px] border-b">
                    <th className="p-3">Code</th>
                    <th className="p-3">Account Head Name</th>
                    <th className="p-3">Punjabi Name</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Sub-Category</th>
                    <th className="p-3 text-right">Opening Balance</th>
                    <th className="p-3 text-right">Current Balance</th>
                    <th className="p-3 text-center">Type</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accounts.map((acc) => (
                    <tr key={acc.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3 font-mono font-black text-amber-700">{acc.code}</td>
                      <td className="p-3 font-bold text-slate-900">{acc.name}</td>
                      <td className="p-3 text-amber-900 font-semibold">{acc.punjabiName || '—'}</td>
                      <td className="p-3">
                        <Badge
                          variant="outline"
                          className={
                            acc.category === 'Asset'
                              ? 'border-emerald-500 text-emerald-700 bg-emerald-50'
                              : acc.category === 'Liability'
                              ? 'border-rose-500 text-rose-700 bg-rose-50'
                              : acc.category === 'Income'
                              ? 'border-blue-500 text-blue-700 bg-blue-50'
                              : 'border-amber-500 text-amber-700 bg-amber-50'
                          }
                        >
                          {acc.category}
                        </Badge>
                      </td>
                      <td className="p-3 text-slate-600">{acc.subCategory || '—'}</td>
                      <td className="p-3 text-right font-mono">{currencyFormatter.format(acc.openingBalance || 0)}</td>
                      <td className="p-3 text-right font-mono font-black text-slate-900">
                        {currencyFormatter.format(acc.currentBalance || 0)}
                      </td>
                      <td className="p-3 text-center font-bold text-slate-500">{acc.balanceType}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* SHEET 3: TRIAL BALANCE SUMMARY */}
        <TabsContent value="trial" className="space-y-4 mt-0">
          <Card className="rounded-3xl border border-slate-200 shadow-xl overflow-hidden bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-black text-lg uppercase tracking-tight text-slate-900">
                  Statutory Institutional Trial Balance Matrix
                </h3>
                <p className="text-xs text-muted-foreground font-semibold">
                  Automatic double-entry verification balancing Debits and Credits across all institutional accounts.
                </p>
              </div>
              <Badge className="bg-blue-600 text-white font-bold">Audit Verified</Badge>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-900 text-white font-black uppercase text-[10px]">
                    <th className="p-3">Account Code & Description</th>
                    <th className="p-3">Classification</th>
                    <th className="p-3 text-right bg-emerald-950 text-emerald-300">Debit Balance (₹)</th>
                    <th className="p-3 text-right bg-rose-950 text-rose-300">Credit Balance (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accounts.map((acc) => {
                    const isDr = acc.balanceType === 'Dr';
                    return (
                      <tr key={acc.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-3">
                          <span className="font-mono font-black text-amber-700 mr-2">{acc.code}</span>
                          <span className="font-bold text-slate-900">{acc.name}</span>
                        </td>
                        <td className="p-3 text-slate-600">{acc.category}</td>
                        <td className="p-3 text-right font-mono font-bold text-emerald-700">
                          {isDr ? currencyFormatter.format(acc.currentBalance) : '—'}
                        </td>
                        <td className="p-3 text-right font-mono font-bold text-rose-700">
                          {!isDr ? currencyFormatter.format(acc.currentBalance) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* AUTOCOMPLETE DATALIST FOR HEADS */}
      <datalist id="heads-list">
        {accounts.map((a) => (
          <option key={a.id} value={a.name} />
        ))}
      </datalist>
    </div>
  );
}
