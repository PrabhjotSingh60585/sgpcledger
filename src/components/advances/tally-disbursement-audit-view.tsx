'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  FileDown,
  Layers,
  Building2,
  User,
  Calendar,
  RefreshCw,
  Clock,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import {
  getDisbursementAuditRecords,
  getAdvanceLedgersWithLiveBalances,
  getManagementBankAccountsWithLiveBalances,
  DisbursementAuditItem,
} from '@/lib/tally-advance-service';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import * as XLSX from 'xlsx';

interface TallyDisbursementAuditViewProps {
  branchId?: string;
}

export function TallyDisbursementAuditView({ branchId }: TallyDisbursementAuditViewProps) {
  const [bankFilter, setBankFilter] = React.useState('ALL');
  const [advanceLedgerFilter, setAdvanceLedgerFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [voucherTypeFilter, setVoucherTypeFilter] = React.useState('ALL');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');

  const [auditRecords, setAuditRecords] = React.useState<DisbursementAuditItem[]>([]);
  const [bankAccounts, setBankAccounts] = React.useState<{ id: string; name: string }[]>([]);
  const [advanceLedgers, setAdvanceLedgers] = React.useState<{ id: string; name: string }[]>([]);

  const loadData = React.useCallback(() => {
    const records = getDisbursementAuditRecords({
      branchId,
      bankAccountId: bankFilter,
      advanceLedgerId: advanceLedgerFilter,
      recipientQuery: searchQuery || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      verificationStatus: statusFilter,
      voucherType: voucherTypeFilter,
    });
    setAuditRecords(records);

    const banks = getManagementBankAccountsWithLiveBalances(branchId).map((b) => ({
      id: b.account.id,
      name: b.account.name,
    }));
    const advances = getAdvanceLedgersWithLiveBalances(branchId).map((a) => ({
      id: a.account.id,
      name: a.account.name,
    }));

    setBankAccounts(banks);
    setAdvanceLedgers(advances);
  }, [branchId, bankFilter, advanceLedgerFilter, searchQuery, startDate, endDate, statusFilter, voucherTypeFilter]);

  React.useEffect(() => {
    loadData();

    const handleUpdate = () => loadData();
    window.addEventListener('sgpc:transactions-updated', handleUpdate);
    window.addEventListener('sgpc:accounts-updated', handleUpdate);
    window.addEventListener('sgpc:daybook-updated', handleUpdate);

    return () => {
      window.removeEventListener('sgpc:transactions-updated', handleUpdate);
      window.removeEventListener('sgpc:accounts-updated', handleUpdate);
      window.removeEventListener('sgpc:daybook-updated', handleUpdate);
    };
  }, [loadData]);

  const matchedCount = auditRecords.filter((r) => r.verificationStatus === 'Matched').length;
  const unmatchedCount = auditRecords.filter((r) => r.verificationStatus === 'Unmatched').length;
  const totalVolume = auditRecords.reduce((sum, r) => sum + r.amount, 0);

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'A4' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('SGPC LEDGER — DISBURSEMENT AUDIT & VOUCHER VERIFICATION REGISTER', 40, 45);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Total Records: ${auditRecords.length} | Matched: ${matchedCount} | Total Volume: Rs. ${totalVolume.toLocaleString('en-IN')}`, 40, 65);

    (doc as any).autoTable({
      startY: 85,
      head: [['Voucher #', 'Date', 'Recipient', 'Bank Account', 'Advance Ledger', 'Amount (Rs.)', 'Source', 'Verification Status']],
      body: auditRecords.map((r) => [
        r.voucherNumber,
        r.date,
        r.recipient,
        r.bankAccount,
        r.advanceLedger,
        r.amount.toLocaleString('en-IN'),
        r.source,
        r.verificationStatus,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 138], textColor: 255 },
      styles: { fontSize: 8, cellPadding: 4 },
    });

    doc.save(`disbursement-audit-register.pdf`);
  };

  const handleExportExcel = () => {
    const sheetData = auditRecords.map((r) => ({
      'Voucher Number': r.voucherNumber,
      'Date': r.date,
      'Recipient / Party': r.recipient,
      'Management Bank Account': r.bankAccount,
      'Advance Control Ledger': r.advanceLedger,
      'Amount (₹)': r.amount,
      'Data Source': r.source,
      'Voucher Type': r.voucherType,
      'Verification Status': r.verificationStatus,
      'Narration / Purpose': r.narration,
    }));

    const ws = XLSX.utils.json_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Disbursement Audit');
    XLSX.writeFile(wb, 'Disbursement_Audit_Register.xlsx');
  };

  return (
    <div className="space-y-6">
      {/* Top Filter Controls */}
      <Card className="rounded-3xl border-slate-200 shadow-sm p-5 space-y-4 bg-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4">
          <div>
            <h3 className="font-black text-sm uppercase tracking-wider text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Disbursement Audit & Voucher Verification
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Verified Tally bank payments, journal vouchers, and application-originated disbursements.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportPdf}
              className="h-9 rounded-xl font-bold text-xs border-slate-200"
            >
              <FileDown className="h-3.5 w-3.5 mr-1.5" /> PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportExcel}
              className="h-9 rounded-xl font-bold text-xs border-slate-200"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5" /> Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={loadData}
              className="h-9 rounded-xl font-bold text-xs border-slate-200"
            >
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
            </Button>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          {/* Recipient Search */}
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-3 top-3 text-slate-400" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search recipient or ref..."
              className="h-9 pl-8 rounded-xl font-bold text-xs bg-slate-50 border-slate-200"
            />
          </div>

          {/* Bank Account Filter */}
          <Select value={bankFilter} onValueChange={setBankFilter}>
            <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-slate-50 border-slate-200">
              <SelectValue placeholder="All Bank Accounts" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Bank Accounts</SelectItem>
              {bankAccounts.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Advance Ledger Filter */}
          <Select value={advanceLedgerFilter} onValueChange={setAdvanceLedgerFilter}>
            <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-slate-50 border-slate-200">
              <SelectValue placeholder="All Advance Ledgers" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Advance Ledgers</SelectItem>
              {advanceLedgers.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Verification Status */}
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-slate-50 border-slate-200">
              <SelectValue placeholder="All Verification Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Verification Status</SelectItem>
              <SelectItem value="Matched">🟢 Matched (Verified Tally)</SelectItem>
              <SelectItem value="Unmatched">🟡 Unmatched (Pending Tally)</SelectItem>
              <SelectItem value="Exception">🔴 Exception</SelectItem>
            </SelectContent>
          </Select>

          {/* Voucher Type */}
          <Select value={voucherTypeFilter} onValueChange={setVoucherTypeFilter}>
            <SelectTrigger className="h-9 rounded-xl font-bold text-xs bg-slate-50 border-slate-200">
              <SelectValue placeholder="All Voucher Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Voucher Types</SelectItem>
              <SelectItem value="Payment">Payment</SelectItem>
              <SelectItem value="Journal">Journal</SelectItem>
              <SelectItem value="Receipt">Receipt / Recovery</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </Card>

      {/* Metrics Header */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <span className="text-[10px] font-black uppercase text-slate-500">Total Audited Volume</span>
          <p className="text-xl font-black font-mono text-slate-900 mt-1">₹{totalVolume.toLocaleString('en-IN')}</p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 shadow-sm">
          <span className="text-[10px] font-black uppercase text-emerald-900">Matched Tally Vouchers</span>
          <p className="text-xl font-black font-mono text-emerald-700 mt-1">{matchedCount} Records</p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200 shadow-sm">
          <span className="text-[10px] font-black uppercase text-amber-900">Unmatched / In-Flight</span>
          <p className="text-xl font-black font-mono text-amber-700 mt-1">{unmatchedCount} Records</p>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <span className="text-[10px] font-black uppercase text-slate-500">Total Filtered Rows</span>
          <p className="text-xl font-black font-mono text-slate-900 mt-1">{auditRecords.length} Rows</p>
        </div>
      </div>

      {/* Table */}
      <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden bg-white">
        <CardContent className="p-0">
          <div className="overflow-x-auto max-h-[580px]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 sticky top-0 border-b text-[10px] font-black uppercase tracking-wider text-slate-600 z-10">
                <tr>
                  <th className="p-3.5 pl-5">Voucher #</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Recipient</th>
                  <th className="p-3.5">Funding Bank Account</th>
                  <th className="p-3.5">Advance Ledger</th>
                  <th className="p-3.5 text-right">Amount (₹)</th>
                  <th className="p-3.5">Data Source</th>
                  <th className="p-3.5 text-center pr-5">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {auditRecords.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-400 font-bold">
                      No disbursement audit records found matching your filters.
                    </td>
                  </tr>
                ) : (
                  auditRecords.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3.5 pl-5 font-mono font-bold text-slate-900">
                        {item.voucherNumber}
                      </td>
                      <td className="p-3.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {item.date}
                      </td>
                      <td className="p-3.5">
                        <span className="font-bold text-slate-900 block">{item.recipient}</span>
                        <span className="text-[10px] text-slate-500 block truncate max-w-xs">
                          {item.narration}
                        </span>
                      </td>
                      <td className="p-3.5 font-bold text-slate-700">{item.bankAccount}</td>
                      <td className="p-3.5 font-bold text-orange-800">{item.advanceLedger}</td>
                      <td className="p-3.5 text-right font-mono font-black text-sm text-slate-900 whitespace-nowrap">
                        ₹{item.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="p-3.5">
                        <Badge
                          variant="outline"
                          className={`text-[9px] font-mono ${
                            item.source.includes('Bank')
                              ? 'border-blue-300 text-blue-800 bg-blue-50/50'
                              : item.source.includes('Journal')
                              ? 'border-indigo-300 text-indigo-800 bg-indigo-50/50'
                              : 'border-amber-300 text-amber-800 bg-amber-50/50'
                          }`}
                        >
                          {item.source}
                        </Badge>
                      </td>
                      <td className="p-3.5 text-center pr-5 whitespace-nowrap">
                        <Badge
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            item.verificationStatus === 'Matched'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : item.verificationStatus === 'Unmatched'
                              ? 'bg-amber-100 text-amber-800 border-amber-300'
                              : 'bg-rose-100 text-rose-800 border-rose-300'
                          }`}
                        >
                          {item.verificationStatus === 'Matched' && <CheckCircle2 className="h-3 w-3 mr-1 inline" />}
                          {item.verificationStatus === 'Unmatched' && <Clock className="h-3 w-3 mr-1 inline" />}
                          {item.verificationStatus === 'Exception' && <AlertTriangle className="h-3 w-3 mr-1 inline" />}
                          {item.verificationStatus}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

