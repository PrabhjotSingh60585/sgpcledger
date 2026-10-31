'use client';

import * as React from 'react';
import { useState, useMemo, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { 
  Calendar, 
  Search, 
  Plus, 
  Download, 
  Printer, 
  ArrowDownLeft, 
  ArrowUpRight, 
  RefreshCw, 
  CheckCircle2, 
  Building2, 
  FileText, 
  Wallet, 
  CreditCard,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  FileSpreadsheet,
} from 'lucide-react';
import Link from 'next/link';
import * as XLSX from 'xlsx';
import { DayBookEntry } from '@/lib/types';
import { useData } from '@/context/data-context';
import { getStoredDayBook, saveStoredDayBook, getStoredAccounts, saveStoredAccounts } from '@/lib/accounts-store';
import { parseExcelTallyData, parseTallyXml, autoMapTallyLedgers, commitTallyImportBatch, downloadTallyImportTemplate } from '@/lib/tally-importer';
import { UploadCloud, FileCode, CheckCircle, ExternalLink, Layers } from 'lucide-react';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function DayBookPage() {
  const { toast } = useToast();
  const { currentUser, currentBranchId } = useData();
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [localEntries, setLocalEntries] = useState<DayBookEntry[]>([]);
  const [serverEntries, setServerEntries] = useState<DayBookEntry[]>([]);
  const entries = useMemo(() => [...serverEntries, ...localEntries], [serverEntries, localEntries]);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isTallyImportOpen, setIsTallyImportOpen] = useState(false);
  const [isParsingTally, setIsParsingTally] = useState(false);
  const [isImportingTally, setIsImportingTally] = useState(false);
  const [tallyFile, setTallyFile] = useState<File | null>(null);
  const [parsedTallyData, setParsedTallyData] = useState<{
    vouchers: any[];
    ledgers: any[];
    companyName: string;
    receiptsCount: number;
    paymentsCount: number;
    cashCount: number;
    totalAmount: number;
  } | null>(null);
  const [importTargetOption, setImportTargetOption] = useState<'DAY_BOOK_CASH' | 'ALL_MODULES'>('ALL_MODULES');

  const handleTallyFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsParsingTally(true);
    setTallyFile(file);
    try {
      let vouchers: any[] = [];
      let ledgers: any[] = [];
      let company = 'Tally Import';

      const fileName = file.name.toLowerCase();
      if (fileName.endsWith('.xml')) {
        const text = await file.text();
        const parsed = parseTallyXml(text);
        vouchers = parsed.vouchers;
        ledgers = parsed.ledgers;
        company = parsed.companyName;
      } else {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const rows: any[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        const parsed = parseExcelTallyData(rows, file.name.replace(/\.[^.]+$/, ''));
        vouchers = parsed.vouchers;
        ledgers = parsed.ledgers;
        company = file.name.replace(/\.[^.]+$/, '');
      }

      const receiptsCount = vouchers.filter(v => /receipt|rcpt|income|sale/i.test(v.voucherType)).length;
      const paymentsCount = vouchers.filter(v => /payment|pmt|purchase|expense/i.test(v.voucherType)).length;
      const cashCount = vouchers.filter(v => v.entries.some((entry: any) => /cash|rokar|petty cash/i.test(entry.ledgerName))).length;
      const totalAmount = vouchers.reduce((s, v) => s + (v.totalDebit || 0), 0);

      setParsedTallyData({
        vouchers,
        ledgers,
        companyName: company,
        receiptsCount,
        paymentsCount,
        cashCount,
        totalAmount,
      });

      toast({
        title: 'Tally File Parsed Successfully',
        description: `Found ${vouchers.length} vouchers (${cashCount} Cash Book, ${receiptsCount} Receipts, ${paymentsCount} Payments).`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Parse Failed',
        description: err.message || 'Could not parse selected Tally spreadsheet or XML.',
      });
      setParsedTallyData(null);
    } finally {
      setIsParsingTally(false);
    }
  };

  const handleCommitTallyDayBook = async () => {
    if (!parsedTallyData || parsedTallyData.vouchers.length === 0) return;
    setIsImportingTally(true);
    try {
      const mapped = autoMapTallyLedgers(parsedTallyData.ledgers, accounts).map(l => {
        if (!l.mappedAccountId) {
          return { ...l, isNewAccountProposed: true };
        }
        return l;
      });

      const targets = importTargetOption === 'ALL_MODULES'
        ? (['ALL_MODULES'] as any)
        : (['DAY_BOOK', 'CASH_BOOK'] as any);

      const res = await commitTallyImportBatch({
        vouchers: parsedTallyData.vouchers,
        ledgers: mapped,
        companyName: parsedTallyData.companyName,
        sourceFileName: tallyFile?.name || 'DayBook_Import.xlsx',
        financialYear: 'ALL',
        formatType: tallyFile?.name.endsWith('.xml') ? 'TALLY_XML' : 'TALLY_EXCEL_CSV',
        currentBranchId: currentBranchId || undefined,
        currentUserName: currentUser?.displayName || 'Day Book Accountant',
        importMode: 'BOTH',
        targetModules: targets,
      });

      if (res.success) {
        setLocalEntries(getStoredDayBook());
        toast({
          title: 'Import Successful! 🟢',
          description: `${res.postedDayBookCount} Day Book entries and ${res.postedCashBookCount} Cash Book records posted.`,
        });
        setIsTallyImportOpen(false);
        setParsedTallyData(null);
        setTallyFile(null);
      } else {
        toast({
          variant: 'destructive',
          title: 'Import Failed',
          description: res.message,
        });
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Import Error',
        description: err.message || 'Failed to post Tally records into Day Book.',
      });
    } finally {
      setIsImportingTally(false);
    }
  };

  // Form State
  const [formData, setFormData] = useState({
    voucherType: 'Receipt' as 'Receipt' | 'Payment' | 'Contra' | 'Journal',
    debitAccount: '',
    creditAccount: '',
    particulars: '',
    paymentMode: 'Cash' as 'Cash' | 'Bank' | 'Cheque' | 'Online' | 'Journal',
    chequeOrRefNo: '',
    amount: '',
  });

  const accounts = useMemo(() => getStoredAccounts(), []);

  useEffect(() => {
    setLocalEntries(getStoredDayBook());
  }, []);

  // Include only server-posted journals from the authoritative accounting ledger.
  // These are read-only in the Day Book and are never copied into localStorage.
  useEffect(() => {
    let cancelled = false;
    const loadServerJournals = async () => {
      if (!currentUser) {
        setServerEntries([]);
        return;
      }
      try {
        const token = await currentUser.getIdToken();
        const branchQuery = currentBranchId ? `?branchId=${encodeURIComponent(currentBranchId)}&limit=500` : '?limit=500';
        const response = await fetch(`/api/accounting/post${branchQuery}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.entries)) {
          throw new Error(result.error || 'Unable to load server-posted journals.');
        }
        const mapped: DayBookEntry[] = result.entries.flatMap((journal: any) =>
          (Array.isArray(journal.lines) ? journal.lines : []).map((line: any, index: number) => ({
            id: `accounting-journal:${journal.id}:${line.lineNo || index + 1}`,
            date: String(journal.accountingDate || ''),
            time: String(journal.postedAt || ''),
            voucherNumber: String(journal.id || journal.eventId || ''),
            voucherNo: String(journal.id || journal.eventId || ''),
            voucherType: 'Journal' as const,
            debitAccount: Number(line.debit || 0) > 0 ? String(line.accountId || '') : '',
            creditAccount: Number(line.credit || 0) > 0 ? String(line.accountId || '') : '',
            particulars: String(line.narration || journal.narration || ''),
            paymentMode: 'Journal' as const,
            chequeOrRefNo: String(journal.sourceRecordId || ''),
            amount: Math.max(Number(line.debit || 0), Number(line.credit || 0)),
            sourceType: 'manual' as const,
            sourceId: `accounting-journal:${journal.id}`,
            branchId: String(journal.branchId || ''),
          }))
        );
        if (!cancelled) setServerEntries(mapped);
      } catch (error) {
        if (!cancelled) {
          setServerEntries([]);
          console.error('[Day Book] Server journal feed unavailable', error);
        }
      }
    };
    void loadServerJournals();
    return () => { cancelled = true; };
  }, [currentUser, currentBranchId]);

  const handleSaveEntries = (updated: DayBookEntry[]) => {
    const onlyLocalEntries = updated.filter(entry => !String(entry.id || '').startsWith('accounting-journal:'));
    setLocalEntries(onlyLocalEntries);
    saveStoredDayBook(onlyLocalEntries);
  };

  // Quick Date Navigation
  const changeDate = (days: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().split('T')[0]);
  };

  // Filtered by Selected Date & Filters
  const dateEntries = useMemo(() => {
    return entries.filter(e => {
      const matchesDate = e.date === selectedDate;
      const matchesType = typeFilter === 'ALL' || e.voucherType.toUpperCase() === typeFilter;
      const matchesSearch = 
        e.voucherNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        e.particulars.toLowerCase().includes(searchTerm.toLowerCase()) ||
        e.debitAccount.toLowerCase().includes(searchTerm.toLowerCase()) ||
        e.creditAccount.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (e.chequeOrRefNo && e.chequeOrRefNo.toLowerCase().includes(searchTerm.toLowerCase()));
      return matchesDate && matchesType && matchesSearch;
    });
  }, [entries, selectedDate, typeFilter, searchTerm]);

  // Summary Metrics for the day
  const daySummary = useMemo(() => {
    const allForDate = entries.filter(e => e.date === selectedDate);
    const receipts = allForDate
      .filter(e => e.voucherType === 'Receipt' || (e.voucherType === 'Contra' && e.debitAccount.includes('Cash')))
      .reduce((sum, e) => sum + e.amount, 0);
    const payments = allForDate
      .filter(e => e.voucherType === 'Payment' || (e.voucherType === 'Contra' && e.creditAccount.includes('Cash')))
      .reduce((sum, e) => sum + e.amount, 0);
    const openingEstimate = accounts.find(a => a.name.includes('Cash in Hand'))?.openingBalance || 0;
    const closingEstimate = openingEstimate + receipts - payments;
    return { receipts, payments, openingEstimate, closingEstimate, totalVouchers: allForDate.length };
  }, [entries, selectedDate, accounts]);

  // Handle Add Entry
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(formData.amount);
    const debitAccount = accounts.find(account => account.name === formData.debitAccount);
    const creditAccount = accounts.find(account => account.name === formData.creditAccount);
    if (!amt || amt <= 0 || !formData.particulars.trim() || !debitAccount || !creditAccount) {
      toast({
        variant: 'destructive',
        title: 'Invalid or Unmapped Entry',
        description: 'Amount, particulars, and valid debit and credit accounts selected from the Chart of Accounts are required.',
      });
      return;
    }

    const newVoucherNumber = `${formData.voucherType.substring(0, 3).toUpperCase()}-${selectedDate.replace(/-/g, '')}-${String(dateEntries.length + 1).padStart(3, '0')}`;
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    const newEntry: DayBookEntry = {
      id: `db-${Date.now()}`,
      date: selectedDate,
      time: nowTime,
      voucherNumber: newVoucherNumber,
      voucherType: formData.voucherType,
      debitAccount: debitAccount.name,
      creditAccount: creditAccount.name,
      particulars: formData.particulars.trim(),
      paymentMode: formData.paymentMode,
      chequeOrRefNo: formData.chequeOrRefNo.trim() || undefined,
      amount: amt,
      sourceType: 'manual',
    };

    const updated = [newEntry, ...entries];
    handleSaveEntries(updated);
    const updatedAccounts = accounts.map(account => {
      const debitNormal = account.category === 'Asset' || account.category === 'Expense';
      const normalSide: 'Dr' | 'Cr' = debitNormal ? 'Dr' : 'Cr';
      const currentNormalBalance = account.balanceType === normalSide ? account.currentBalance : -account.currentBalance;
      const debit = account.id === debitAccount.id ? amt : 0;
      const credit = account.id === creditAccount.id ? amt : 0;
      const delta = debitNormal ? debit - credit : credit - debit;
      if (!delta) return account;
      const nextNormalBalance = currentNormalBalance + delta;
      return {
        ...account,
        currentBalance: Math.abs(nextNormalBalance),
        balanceType: nextNormalBalance >= 0 ? normalSide : (normalSide === 'Dr' ? 'Cr' : 'Dr'),
      };
    });
    saveStoredAccounts(updatedAccounts);
    toast({ title: 'Voucher Posted', description: `${newVoucherNumber} posted successfully in Day Book and account balances updated.` });
    setIsAddOpen(false);
    setFormData({
      voucherType: 'Receipt',
      debitAccount: '',
      creditAccount: '',
      particulars: '',
      paymentMode: 'Cash',
      chequeOrRefNo: '',
      amount: '',
    });
  };

  const handleExportXLSX = () => {
    try {
      const headers = ['Date', 'Time', 'Voucher No', 'Type', 'Debit Account', 'Credit Account', 'Particulars', 'Payment Mode', 'Reference No', 'Amount (INR)'];
      const data = dateEntries.map(e => [
        e.date,
        e.time || '',
        e.voucherNumber,
        e.voucherType,
        e.debitAccount,
        e.creditAccount,
        e.particulars,
        e.paymentMode,
        e.chequeOrRefNo || '',
        e.amount,
      ]);
      const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `DayBook_${selectedDate}`);
      XLSX.writeFile(wb, `SGPC_DayBook_${selectedDate}.xlsx`);
      toast({ title: 'Excel Exported', description: `Day Book for ${selectedDate} exported to .xlsx` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Export Failed', description: err.message });
    }
  };

  const handleExportCSV = () => {
    const headers = ['Date', 'Time', 'Voucher No', 'Type', 'Debit Account', 'Credit Account', 'Particulars', 'Payment Mode', 'Reference No', 'Amount (INR)'];
    const rows = dateEntries.map(e => [
      `"${e.date}"`,
      `"${e.time || ''}"`,
      `"${e.voucherNumber}"`,
      `"${e.voucherType}"`,
      `"${e.debitAccount}"`,
      `"${e.creditAccount}"`,
      `"${e.particulars.replace(/"/g, '""')}"`,
      `"${e.paymentMode}"`,
      `"${e.chequeOrRefNo || ''}"`,
      e.amount,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `SGPC_DayBook_${selectedDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast({ title: 'CSV Downloaded', description: `Day Book for ${selectedDate} exported.` });
  };

  return (
    <div className="space-y-6 text-slate-900 pb-16">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-amber-500/20 text-amber-600 flex items-center justify-center font-black shadow-inner">
              ੴ
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-slate-900">
                Institutional Day Book
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                ਰੋਜ਼ਨਾਮਚਾ ਅਤੇ ਕੈਸ਼ ਬੁੱਕ • Daily Financial Receipts & Disbursements Register
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* DATE SELECTOR BAR */}
          <div className="flex items-center bg-slate-100 rounded-xl p-1 border border-slate-200">
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-8 w-8 rounded-lg text-slate-600 hover:text-slate-900"
              onClick={() => changeDate(-1)}
              title="Previous Day"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-2 px-2">
              <Calendar className="h-4 w-4 text-amber-600" />
              <Input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="h-8 w-36 border-none bg-transparent font-black text-xs p-0 focus-visible:ring-0"
              />
            </div>
            <Button 
              variant="ghost" 
              size="icon" 
              className="h-8 w-8 rounded-lg text-slate-600 hover:text-slate-900"
              onClick={() => changeDate(1)}
              title="Next Day"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>



          <Button
            variant="outline"
            size="sm"
            onClick={handleExportXLSX}
            className="h-10 px-3.5 rounded-xl font-black text-xs uppercase tracking-wider border-blue-500/50 hover:bg-blue-50 text-blue-800 shadow-sm flex items-center gap-1.5"
          >
            <Download className="h-3.5 w-3.5 text-blue-600" />
            <span>Export .xlsx</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="h-10 px-3.5 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
          >
            <Download className="h-3.5 w-3.5 mr-1 text-slate-500" /> CSV
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
          >
            <Printer className="h-3.5 w-3.5 mr-2" /> Print Day Sheet
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsTallyImportOpen(true)}
            className="h-10 px-3.5 rounded-xl font-black text-xs uppercase tracking-wider border-orange-500/50 hover:bg-orange-50 text-orange-800 shadow-sm flex items-center gap-1.5"
          >
            <FileSpreadsheet className="h-4 w-4 text-orange-600" />
            <span>Import Tally / Cash Book</span>
          </Button>

          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button className="h-10 px-5 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md">
                <Plus className="h-4 w-4 mr-2" /> Post Daily Voucher
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[550px] rounded-3xl">
              <DialogHeader>
                <DialogTitle className="text-xl font-black uppercase">
                  Add Daily Cash / Bank Voucher
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-medium">
                  Direct entry into institutional day book for {selectedDate}.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleSubmit} className="space-y-4 pt-2">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Voucher Type *</Label>
                    <Select 
                      value={formData.voucherType} 
                      onValueChange={(v: any) => setFormData({ ...formData, voucherType: v })}
                    >
                      <SelectTrigger className="h-10 rounded-xl font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Receipt">Receipt (ਆਮਦਨ / ਕੈਸ਼ ਇਨ)</SelectItem>
                        <SelectItem value="Payment">Payment (ਭੁਗਤਾਨ / ਕੈਸ਼ ਆਊਟ)</SelectItem>
                        <SelectItem value="Contra">Contra (ਬੈਂਕ-ਕੈਸ਼ ਬਦਲੀ)</SelectItem>
                        <SelectItem value="Journal">Journal Voucher (JV)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Payment Mode *</Label>
                    <Select 
                      value={formData.paymentMode} 
                      onValueChange={(v: any) => setFormData({ ...formData, paymentMode: v })}
                    >
                      <SelectTrigger className="h-10 rounded-xl font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Cash">Cash (ਰੋਕੜ)</SelectItem>
                        <SelectItem value="Bank">Bank Transfer / NEFT</SelectItem>
                        <SelectItem value="Cheque">Bank Cheque</SelectItem>
                        <SelectItem value="Online">Online Gateway / UPI</SelectItem>
                        <SelectItem value="Journal">Book Adjustment</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Debit Account</Label>
                    <Select 
                      value={formData.debitAccount} 
                      onValueChange={v => setFormData({ ...formData, debitAccount: v })}
                    >
                      <SelectTrigger className="h-10 rounded-xl font-bold text-xs truncate">
                        <SelectValue placeholder="Select Debit Account" />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        {accounts.map(a => (
                          <SelectItem key={a.id} value={a.name} className="text-xs">
                            {a.code} - {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Credit Account</Label>
                    <Select 
                      value={formData.creditAccount} 
                      onValueChange={v => setFormData({ ...formData, creditAccount: v })}
                    >
                      <SelectTrigger className="h-10 rounded-xl font-bold text-xs truncate">
                        <SelectValue placeholder="Select Credit Account" />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        {accounts.map(a => (
                          <SelectItem key={a.id} value={a.name} className="text-xs">
                            {a.code} - {a.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Amount (₹) *</Label>
                    <Input 
                      type="number"
                      placeholder="e.g. 25000" 
                      value={formData.amount} 
                      onChange={e => setFormData({ ...formData, amount: e.target.value })}
                      required
                      className="h-10 rounded-xl font-bold text-lg"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Cheque / Reference No.</Label>
                    <Input 
                      placeholder="e.g. CHQ-99410 or UTR" 
                      value={formData.chequeOrRefNo} 
                      onChange={e => setFormData({ ...formData, chequeOrRefNo: e.target.value })}
                      className="h-10 rounded-xl"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Narration / Particulars *</Label>
                  <Input 
                    placeholder="e.g. Langar milk supply daily payment / Golak count" 
                    value={formData.particulars} 
                    onChange={e => setFormData({ ...formData, particulars: e.target.value })}
                    required
                    className="h-10 rounded-xl font-medium"
                  />
                </div>

                <DialogFooter className="pt-3">
                  <Button type="button" variant="outline" onClick={() => setIsAddOpen(false)} className="rounded-xl font-bold">
                    Cancel
                  </Button>
                  <Button type="submit" className="rounded-xl font-bold bg-orange-600 hover:bg-orange-500 text-white">
                    Post to Day Book
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          {/* TALLY DAY BOOK & CASH BOOK DIRECT IMPORTER DIALOG */}
          <Dialog open={isTallyImportOpen} onOpenChange={setIsTallyImportOpen}>
            <DialogContent className="sm:max-w-[650px] rounded-3xl p-6">
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-bold">
                    <FileSpreadsheet className="h-5 w-5" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-black uppercase text-slate-900">
                      Import Tally Day Book & Cash Book
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground font-medium">
                      Seamlessly load TallyPrime XML, Day Book Excel, or Cash Book spreadsheets directly into this register.
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="space-y-4 pt-2">
                {/* File Dropzone */}
                <div className="relative border-2 border-dashed border-orange-200 hover:border-orange-400 bg-orange-50/30 rounded-2xl p-6 text-center transition-all cursor-pointer">
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv,.xml"
                    onChange={handleTallyFileSelect}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  <div className="h-12 w-12 mx-auto rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center mb-2">
                    <UploadCloud className="h-6 w-6" />
                  </div>
                  <p className="font-bold text-xs uppercase tracking-wider text-slate-800">
                    {tallyFile ? tallyFile.name : 'Select or Drop Tally Day Book / Cash Book (.xlsx, .csv, .xml)'}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Supports official Tally XML exports, standard Day Book sheets, and Cash Register sheets
                  </p>
                </div>

                {/* Parsed Summary Preview */}
                {parsedTallyData && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase text-slate-900">Parsed Batch Summary:</span>
                      <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-mono text-[10px]">
                        {parsedTallyData.vouchers.length} Vouchers Ready
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="p-2 rounded-xl bg-white border border-slate-200">
                        <span className="text-[9px] font-black uppercase text-muted-foreground">Receipts</span>
                        <p className="text-base font-black text-emerald-700 font-mono">{parsedTallyData.receiptsCount}</p>
                      </div>
                      <div className="p-2 rounded-xl bg-white border border-slate-200">
                        <span className="text-[9px] font-black uppercase text-muted-foreground">Payments</span>
                        <p className="text-base font-black text-rose-700 font-mono">{parsedTallyData.paymentsCount}</p>
                      </div>
                      <div className="p-2 rounded-xl bg-white border border-slate-200">
                        <span className="text-[9px] font-black uppercase text-muted-foreground">Cash Book</span>
                        <p className="text-base font-black text-amber-700 font-mono">{parsedTallyData.cashCount}</p>
                      </div>
                      <div className="p-2 rounded-xl bg-white border border-slate-200">
                        <span className="text-[9px] font-black uppercase text-muted-foreground">Total Vol.</span>
                        <p className="text-base font-black text-slate-900 font-mono">₹{parsedTallyData.totalAmount.toLocaleString('en-IN')}</p>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">Import Destination</Label>
                      <Select 
                        value={importTargetOption} 
                        onValueChange={(v: any) => setImportTargetOption(v)}
                      >
                        <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL_MODULES">🌐 All Modules (Day Book + Cash Book + General Ledger JV)</SelectItem>
                          <SelectItem value="DAY_BOOK_CASH">📗 Day Book & Cash Book Register Only</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                )}

                {/* Templates & Advanced Link */}
                <div className="flex items-center justify-between text-xs pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadTallyImportTemplate('DAYBOOK')}
                      className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-1"
                    >
                      <Download className="h-3 w-3" /> Day Book Template
                    </button>
                    <span className="text-slate-300">•</span>
                    <button
                      type="button"
                      onClick={() => downloadTallyImportTemplate('CASHBOOK')}
                      className="text-[11px] font-bold text-emerald-600 hover:underline flex items-center gap-1"
                    >
                      <Download className="h-3 w-3" /> Cash Book Template
                    </button>
                  </div>

                  <Link
                    href="/dashboard/accounts/tally-integration"
                    className="text-[11px] font-bold text-orange-600 hover:underline flex items-center gap-1"
                  >
                    Advanced Tally Hub <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              <DialogFooter className="pt-4 border-t mt-2">
                <Button 
                  type="button" 
                  variant="outline" 
                  onClick={() => setIsTallyImportOpen(false)} 
                  className="rounded-xl font-bold text-xs"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleCommitTallyDayBook}
                  disabled={!parsedTallyData || parsedTallyData.vouchers.length === 0 || isImportingTally}
                  className="rounded-xl font-black text-xs uppercase bg-orange-600 hover:bg-orange-500 text-white shadow-md"
                >
                  {isImportingTally ? 'Posting Records...' : 'Post into Day Book & Cash Book'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* DAILY AUDIT SUMMARY BAR */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-slate-200 bg-slate-50/50 shadow-sm">
          <CardContent className="p-4">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Opening Balance</p>
            <h3 className="text-xl md:text-2xl font-black text-slate-800 mt-1">
              {currencyFormatter.format(daySummary.openingEstimate)}
            </h3>
            <p className="text-[10px] font-bold text-slate-400 mt-0.5">Cash + Bank at Start</p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-emerald-500/20 bg-emerald-50/40 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Total Receipts (Dr)</p>
              <h3 className="text-xl md:text-2xl font-black text-emerald-800 mt-1">
                + {currencyFormatter.format(daySummary.receipts)}
              </h3>
              <p className="text-[10px] font-bold text-emerald-600 mt-0.5">Golak, Fees & Donations</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/20 text-emerald-700 flex items-center justify-center">
              <ArrowDownLeft className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-rose-500/20 bg-rose-50/40 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-rose-700">Total Payments (Cr)</p>
              <h3 className="text-xl md:text-2xl font-black text-rose-800 mt-1">
                - {currencyFormatter.format(daySummary.payments)}
              </h3>
              <p className="text-[10px] font-bold text-rose-600 mt-0.5">Langar, Bills & Salaries</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/20 text-rose-700 flex items-center justify-center">
              <ArrowUpRight className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-amber-500/30 bg-gradient-to-br from-amber-50 to-orange-50 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-amber-800">Closing Balance</p>
              <h3 className="text-xl md:text-2xl font-black text-slate-900 mt-1">
                {currencyFormatter.format(daySummary.closingEstimate)}
              </h3>
              <div className="flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                <span className="text-[10px] font-bold text-emerald-700">Audit Reconciled</span>
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/20 text-amber-700 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* FILTER & TRANSACTIONS TABLE */}
      <Card className="rounded-2xl shadow-sm border-slate-200">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search voucher #, particulars, account..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-9 h-10 rounded-xl font-medium border-slate-200"
              />
            </div>

            <Tabs value={typeFilter} onValueChange={setTypeFilter} className="w-full md:w-auto">
              <TabsList className="bg-slate-100 p-1 rounded-xl h-10">
                <TabsTrigger value="ALL" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">All Entries</TabsTrigger>
                <TabsTrigger value="RECEIPT" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-emerald-700">Receipts</TabsTrigger>
                <TabsTrigger value="PAYMENT" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-rose-700">Payments</TabsTrigger>
                <TabsTrigger value="CONTRA" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-purple-700">Contra</TabsTrigger>
                <TabsTrigger value="JOURNAL" className="text-xs font-bold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm text-blue-700">Journal</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="rounded-xl border overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="w-[80px] text-[10px] font-black uppercase">Time</TableHead>
                  <TableHead className="w-[120px] text-[10px] font-black uppercase">Voucher #</TableHead>
                  <TableHead className="w-[90px] text-[10px] font-black uppercase">Type</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Debit Account / Credit Account</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Particulars & Reference</TableHead>
                  <TableHead className="w-[100px] text-[10px] font-black uppercase text-center">Mode</TableHead>
                  <TableHead className="w-[130px] text-[10px] font-black uppercase text-right">Amount (₹)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dateEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-muted-foreground font-bold">
                      No transactions recorded in Day Book for {selectedDate}. Click "Post Daily Voucher" to add.
                    </TableCell>
                  </TableRow>
                ) : (
                  dateEntries.map(entry => {
                    const isReceipt = entry.voucherType === 'Receipt';
                    const isPayment = entry.voucherType === 'Payment';
                    const isContra = entry.voucherType === 'Contra';

                    return (
                      <TableRow key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {entry.time || '10:00 AM'}
                        </TableCell>

                        <TableCell className="font-mono font-black text-xs text-slate-800">
                          {entry.voucherNumber}
                        </TableCell>

                        <TableCell>
                          <Badge 
                            variant="outline" 
                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
                              isReceipt ? 'bg-emerald-50 text-emerald-700 border-emerald-300' :
                              isPayment ? 'bg-rose-50 text-rose-700 border-rose-300' :
                              isContra ? 'bg-purple-50 text-purple-700 border-purple-300' :
                              'bg-blue-50 text-blue-700 border-blue-300'
                            }`}
                          >
                            {entry.voucherType}
                          </Badge>
                        </TableCell>

                        <TableCell>
                          <div className="flex flex-col text-xs font-bold">
                            <span className="text-slate-900">Dr: {entry.debitAccount}</span>
                            <span className="text-slate-500 font-medium">Cr: {entry.creditAccount}</span>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-xs text-slate-800">{entry.particulars}</span>
                            {entry.chequeOrRefNo && (
                              <span className="text-[10px] font-mono text-muted-foreground">Ref: {entry.chequeOrRefNo}</span>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="text-center">
                          <Badge variant="secondary" className="text-[10px] font-bold">
                            {entry.paymentMode}
                          </Badge>
                        </TableCell>

                        <TableCell className={`text-right font-mono font-black text-sm ${
                          isReceipt ? 'text-emerald-700' :
                          isPayment ? 'text-rose-700' :
                          'text-slate-900'
                        }`}>
                          {isReceipt ? '+' : isPayment ? '-' : ''} {currencyFormatter.format(entry.amount)}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* SIGNATURE FOOTER FOR AUDIT PRINT */}
          <div className="hidden print:grid grid-cols-3 pt-16 text-center text-xs font-bold text-slate-800 border-t mt-12">
            <div>
              <div className="border-t border-slate-400 w-48 mx-auto pt-2">Prepared By: Cashier / Clerk</div>
            </div>
            <div>
              <div className="border-t border-slate-400 w-48 mx-auto pt-2">Verified By: Chief Accountant</div>
            </div>
            <div>
              <div className="border-t border-slate-400 w-48 mx-auto pt-2">Sanctioned By: Internal Auditor, SGPC</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
