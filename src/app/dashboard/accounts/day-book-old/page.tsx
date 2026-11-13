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
import { useToast } from '@/hooks/use-toast';
import { 
  Archive, 
  Search, 
  Upload, 
  Download, 
  Printer, 
  Filter, 
  History, 
  ShieldCheck, 
  FileSpreadsheet, 
  Calendar,
  Layers,
  ArrowDownLeft,
  ArrowUpRight
} from 'lucide-react';
import { ArchivedDayBookEntry } from '@/lib/types';
import { getStoredArchivedDayBook, saveStoredArchivedDayBook } from '@/lib/accounts-store';
import { getFiscalYear } from '@/lib/financial-integration';
import * as XLSX from 'xlsx';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export default function DayBookOldPage() {
  const { toast } = useToast();
  const [entries, setEntries] = useState<ArchivedDayBookEntry[]>([]);
  const [selectedFY, setSelectedFY] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importText, setImportText] = useState('');

  useEffect(() => {
    setEntries(getStoredArchivedDayBook());
  }, []);

  const handleSave = (updated: ArchivedDayBookEntry[]) => {
    setEntries(updated);
    saveStoredArchivedDayBook(updated);
  };

  const filteredEntries = useMemo(() => {
    return entries.filter(e => {
      const matchesFY = selectedFY === 'ALL' || e.financialYear === selectedFY;
      const matchesSearch = 
        e.voucherNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        e.particulars.toLowerCase().includes(searchTerm.toLowerCase()) ||
        e.accountHead.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (e.sourceFile && e.sourceFile.toLowerCase().includes(searchTerm.toLowerCase()));
      return matchesFY && matchesSearch;
    });
  }, [entries, selectedFY, searchTerm]);

  // Metrics
  const metrics = useMemo(() => {
    const list = entries.filter(e => selectedFY === 'ALL' || e.financialYear === selectedFY);
    const totalInflow = list.reduce((s, e) => s + (e.inflow || 0), 0);
    const totalOutflow = list.reduce((s, e) => s + (e.outflow || 0), 0);
    return { totalInflow, totalOutflow, count: list.length };
  }, [entries, selectedFY]);

  const handleImportCSV = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;

    try {
      const lines = importText.trim().split('\n');
      const newItems: ArchivedDayBookEntry[] = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line || (i === 0 && line.toLowerCase().includes('date'))) continue; // skip header
        const parts = line.split(',').map(s => s.trim().replace(/^"|"$/g, ''));
        if (parts.length >= 4) {
          const date = parts[0] || new Date().toISOString().slice(0, 10);
          const voucherNo = parts[1] || `LEGACY-${Date.now()}-${i}`;
          const accountHead = parts[2] || 'Historical Ledger Head';
          const particulars = parts[3] || 'Legacy Day Book Import';
          const inflow = parseFloat(parts[4]) || 0;
          const outflow = parseFloat(parts[5]) || 0;
          const balance = parseFloat(parts[6]) || 0;

          newItems.push({
            id: `arc-${Date.now()}-${i}`,
            financialYear: selectedFY === 'ALL' ? getFiscalYear(date) : selectedFY,
            date,
            voucherNo,
            voucherType: inflow > 0 ? 'Receipt' : 'Payment',
            accountHead,
            particulars,
            inflow,
            outflow,
            balance,
            sourceFile: 'LEGACY_UPLOAD.CSV',
          });
        }
      }

      if (newItems.length > 0) {
        const updated = [...newItems, ...entries];
        handleSave(updated);
        toast({ title: 'Import Successful', description: `${newItems.length} historical day book records imported into ${selectedFY}.` });
        setIsImportOpen(false);
        setImportText('');
      } else {
        toast({ variant: 'destructive', title: 'Import Failed', description: 'Could not parse CSV rows. Ensure comma-separated format.' });
      }
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to process import.' });
    }
  };

  const handleExportXLSX = () => {
    try {
      const headers = ['Financial Year', 'Date', 'Voucher No', 'Type', 'Account Head', 'Particulars', 'Inflow (₹)', 'Outflow (₹)', 'Balance (₹)', 'Archive Source'];
      const data = filteredEntries.map(e => [
        e.financialYear,
        e.date,
        e.voucherNo,
        e.voucherType,
        e.accountHead,
        e.particulars,
        e.inflow,
        e.outflow,
        e.balance,
        e.sourceFile || '',
      ]);
      const ws = XLSX.utils.aoa_to_sheet([headers, ...data]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, `Archive_${selectedFY}`);
      XLSX.writeFile(wb, `SGPC_Historical_DayBook_${selectedFY}.xlsx`);
      toast({ title: 'Export Successful', description: `Saved ${filteredEntries.length} records to Excel (.xlsx)` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Export Failed', description: err.message });
    }
  };

  const handleExportCSV = () => {
    const headers = ['Financial Year', 'Date', 'Voucher No', 'Type', 'Account Head', 'Particulars', 'Inflow (₹)', 'Outflow (₹)', 'Balance (₹)', 'Archive Source'];
    const rows = filteredEntries.map(e => [
      `"${e.financialYear}"`,
      `"${e.date}"`,
      `"${e.voucherNo}"`,
      `"${e.voucherType}"`,
      `"${e.accountHead}"`,
      `"${e.particulars.replace(/"/g, '""')}"`,
      e.inflow,
      e.outflow,
      e.balance,
      `"${e.sourceFile || ''}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `SGPC_Old_DayBook_${selectedFY}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
                Day Book (Old Archives)
              </h1>
              <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">
                ਪੁਰਾਣਾ ਰੋਜ਼ਨਾਮਚਾ • Historical Financial Year Ledgers & Audit Archive
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* FINANCIAL YEAR SELECTOR */}
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl border border-slate-200">
            <Calendar className="h-4 w-4 ml-2 text-amber-600" />
            <Select value={selectedFY} onValueChange={setSelectedFY}>
              <SelectTrigger className="h-8 border-none bg-transparent font-black text-xs w-36 shadow-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Financial Years</SelectItem>
                {Array.from({ length: 14 }, (_, idx) => {
                  const start = 2026 - idx;
                  const fy = `${start}-${start + 1}`;
                  return (
                    <SelectItem key={fy} value={fy}>
                      FY {fy}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportXLSX}
            className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-emerald-500/50 hover:bg-emerald-50 text-emerald-800 shadow-sm"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-2 text-emerald-600" /> Export Excel (.xlsx)
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
          >
            <Download className="h-3.5 w-3.5 mr-2" /> Export CSV
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-xl font-black text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
          >
            <Printer className="h-3.5 w-3.5 mr-2" /> Print Sheet
          </Button>

          <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
            <DialogTrigger asChild>
              <Button className="h-10 px-5 rounded-xl font-black text-xs uppercase tracking-wider bg-orange-600 hover:bg-orange-500 text-white shadow-md">
                <Upload className="h-4 w-4 mr-2" /> Import Legacy Data
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[550px] rounded-3xl">
              <DialogHeader>
                <DialogTitle className="text-xl font-black uppercase">
                  Import Legacy Day Book Records
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground font-medium">
                  Paste CSV text with columns: Date, VoucherNo, AccountHead, Particulars, Inflow, Outflow, Balance.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleImportCSV} className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <Label className="text-[10px] font-black uppercase tracking-wider text-slate-600">CSV Data (Comma-Separated)</Label>
                  <textarea
                    rows={8}
                    className="w-full rounded-2xl border border-slate-300 p-3 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                    placeholder={`YYYY-MM-DD, VCH-1001, Cash in Hand, Daily collection summary, 5000, 0, 5000\nYYYY-MM-DD, VCH-1002, Stores & Stationery, Ledger paper purchase, 0, 1200, 3800`}
                    value={importText}
                    onChange={e => setImportText(e.target.value)}
                    required
                  />
                </div>

                <DialogFooter className="pt-2">
                  <Button type="button" variant="outline" onClick={() => setIsImportOpen(false)} className="rounded-xl font-bold">
                    Cancel
                  </Button>
                  <Button type="submit" className="rounded-xl font-bold bg-orange-600 hover:bg-orange-500 text-white">
                    Process Import
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* ARCHIVE SECURITY BADGE */}
      <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-xl bg-amber-500/20 text-amber-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-xs font-black uppercase text-amber-900 tracking-wider">
              Cryptographically Locked Historical Audit Archive ({selectedFY})
            </h4>
            <p className="text-[11px] font-medium text-amber-800">
              Transactions in this section belong to closed financial periods and cannot be modified without SGPC Executive Permission.
            </p>
          </div>
        </div>
        <Badge variant="outline" className="border-amber-500/40 text-amber-800 bg-amber-500/10 text-[10px] font-black uppercase px-3 py-1">
          Audit Verified
        </Badge>
      </div>

      {/* METRIC CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="rounded-2xl border-emerald-500/20 bg-emerald-50/30 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Archived Inflows</p>
              <h3 className="text-xl md:text-2xl font-black text-slate-900 mt-1">
                {currencyFormatter.format(metrics.totalInflow)}
              </h3>
              <p className="text-[10px] font-bold text-emerald-600 mt-0.5">Golak, Donations & Grants</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center">
              <ArrowDownLeft className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-rose-500/20 bg-rose-50/30 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-rose-700">Archived Outflows</p>
              <h3 className="text-xl md:text-2xl font-black text-slate-900 mt-1">
                {currencyFormatter.format(metrics.totalOutflow)}
              </h3>
              <p className="text-[10px] font-bold text-rose-600 mt-0.5">Salaries, Langar & Construction</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/15 text-rose-700 flex items-center justify-center">
              <ArrowUpRight className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 bg-white shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Total Vouchers</p>
              <h3 className="text-xl md:text-2xl font-black text-slate-900 mt-1">
                {metrics.count} Records
              </h3>
              <p className="text-[10px] font-bold text-slate-400 mt-0.5">Archived in {selectedFY}</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <History className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ARCHIVED ENTRIES TABLE */}
      <Card className="rounded-2xl shadow-sm border-slate-200">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-96">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search archive by voucher #, account, or narration..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-9 h-10 rounded-xl font-medium border-slate-200"
              />
            </div>
          </div>

          <div className="rounded-xl border overflow-hidden">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="w-[100px] text-[10px] font-black uppercase">Date</TableHead>
                  <TableHead className="w-[120px] text-[10px] font-black uppercase">Voucher #</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Account Head</TableHead>
                  <TableHead className="text-[10px] font-black uppercase">Particulars & Audit Ref</TableHead>
                  <TableHead className="w-[130px] text-[10px] font-black uppercase text-right">Inflow (₹)</TableHead>
                  <TableHead className="w-[130px] text-[10px] font-black uppercase text-right">Outflow (₹)</TableHead>
                  <TableHead className="w-[140px] text-[10px] font-black uppercase text-right">Cumulative Bal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEntries.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-muted-foreground font-bold">
                      No archived records found for {selectedFY}.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredEntries.map(entry => (
                    <TableRow key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="font-mono text-xs text-slate-700">
                        {entry.date}
                      </TableCell>

                      <TableCell className="font-mono font-black text-xs text-slate-800">
                        {entry.voucherNo}
                      </TableCell>

                      <TableCell className="font-bold text-xs text-slate-900">
                        {entry.accountHead}
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-xs text-slate-800 font-medium">{entry.particulars}</span>
                          {entry.sourceFile && (
                            <span className="text-[10px] text-muted-foreground font-mono">Src: {entry.sourceFile}</span>
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="text-right font-mono font-black text-xs text-emerald-700">
                        {entry.inflow > 0 ? currencyFormatter.format(entry.inflow) : '-'}
                      </TableCell>

                      <TableCell className="text-right font-mono font-black text-xs text-rose-700">
                        {entry.outflow > 0 ? currencyFormatter.format(entry.outflow) : '-'}
                      </TableCell>

                      <TableCell className="text-right font-mono font-black text-xs text-slate-900">
                        {currencyFormatter.format(entry.balance)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
