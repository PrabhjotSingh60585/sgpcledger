'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  TrendingUp,
  Wallet,
  HandCoins,
  ShieldCheck,
  Calendar,
  Layers,
  ArrowRight,
  FileDown,
  RefreshCw,
  Building2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Clock,
} from 'lucide-react';
import {
  calculatePeriodMovement,
  getAdvanceLedgersWithLiveBalances,
  getManagementBankAccountsWithLiveBalances,
  PeriodMovementSummary,
  AdvanceLedgerLive,
  ManagementBankAccountLive,
} from '@/lib/tally-advance-service';
import { RecordAdvanceDisbursementDialog } from './record-advance-disbursement-dialog';
import { format, startOfMonth } from 'date-fns';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';

interface TallyPeriodMovementViewProps {
  branchId?: string;
  onRefreshNeeded?: () => void;
}

export function TallyPeriodMovementView({ branchId, onRefreshNeeded }: TallyPeriodMovementViewProps) {
  const [financialYear, setFinancialYear] = React.useState('FY 2026-27');
  const [startDate, setStartDate] = React.useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));

  const [summary, setSummary] = React.useState<PeriodMovementSummary | null>(null);
  const [advanceLedgers, setAdvanceLedgers] = React.useState<AdvanceLedgerLive[]>([]);
  const [bankAccounts, setBankAccounts] = React.useState<ManagementBankAccountLive[]>([]);

  const loadData = React.useCallback(() => {
    const s = calculatePeriodMovement({
      branchId,
      financialYear,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    });
    setSummary(s);
    setAdvanceLedgers(getAdvanceLedgersWithLiveBalances(branchId));
    setBankAccounts(getManagementBankAccountsWithLiveBalances(branchId));
  }, [branchId, financialYear, startDate, endDate]);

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

  const handleExportPdf = () => {
    if (!summary) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'A4' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('SGPC LEDGER — ADVANCE MANAGEMENT PERIOD MOVEMENT', 40, 45);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Financial Year: ${summary.financialYear} | Period: ${summary.periodLabel} | Generated: ${format(new Date(), 'dd-MMM-yyyy HH:mm')}`, 40, 65);

    const rows = [
      ['Opening Advance Balance', 'Tally Master Opening Balance', `Rs. ${summary.tallyOpeningBalance.toLocaleString('en-IN')}`, 'Rs. 0', `Rs. ${summary.reconciledOpening.toLocaleString('en-IN')}`],
      ['Period Disbursements (+)', 'Tally Payment & Journal Vouchers', `Rs. ${summary.tallyDisbursements.toLocaleString('en-IN')}`, `Rs. ${summary.pendingDisbursements.toLocaleString('en-IN')}`, `Rs. ${summary.reconciledDisbursements.toLocaleString('en-IN')}`],
      ['Period Settlements (-)', 'Tally Journal Vouchers (Bill Adj.)', `Rs. ${summary.tallySettlements.toLocaleString('en-IN')}`, `Rs. ${summary.pendingSettlements.toLocaleString('en-IN')}`, `Rs. ${summary.reconciledSettlements.toLocaleString('en-IN')}`],
      ['Period Recoveries (-)', 'Tally Bank / Cash Receipts', `Rs. ${summary.tallyRecoveries.toLocaleString('en-IN')}`, `Rs. ${summary.pendingRecoveries.toLocaleString('en-IN')}`, `Rs. ${summary.reconciledRecoveries.toLocaleString('en-IN')}`],
      ['CLOSING OUTSTANDING', 'Opening + Issued - Settled - Recovered', `Rs. ${summary.tallyClosingOutstanding.toLocaleString('en-IN')}`, `Rs. ${(summary.pendingDisbursements - summary.pendingSettlements - summary.pendingRecoveries).toLocaleString('en-IN')}`, `Rs. ${summary.reconciledClosingOutstanding.toLocaleString('en-IN')}`],
    ];

    (doc as any).autoTable({
      startY: 85,
      head: [['Particulars', 'Tally Source Reference', 'Tally Verified', 'SGPC Ledger Pending', 'Total Reconciled']],
      body: rows,
      theme: 'grid',
      headStyles: { fillColor: [30, 58, 138], textColor: 255, fontStyle: 'bold' },
      styles: { fontSize: 8.5, cellPadding: 6 },
    });

    doc.save(`advance-period-movement-${summary.financialYear}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar & Date Range Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-orange-100 text-orange-700">
            <HandCoins className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-black text-sm uppercase tracking-wider text-slate-900">
              Advance Period Movement Engine
            </h3>
            <p className="text-xs text-slate-500 font-medium">
              Verified Tally opening balance, disbursements, settlements against bills, and closing outstanding.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl">
            <Calendar className="h-3.5 w-3.5 text-slate-500" />
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-7 w-32 border-0 bg-transparent p-0 text-xs font-bold focus-visible:ring-0"
            />
            <span>to</span>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-7 w-32 border-0 bg-transparent p-0 text-xs font-bold focus-visible:ring-0"
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            className="h-9 rounded-xl font-bold text-xs border-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportPdf}
            className="h-9 rounded-xl font-bold text-xs border-slate-200"
          >
            <FileDown className="h-3.5 w-3.5 mr-1.5" /> PDF Statement
          </Button>

          {/* New Advance Disbursement Dialog Trigger */}
          <RecordAdvanceDisbursementDialog
            onDisbursementComplete={() => {
              loadData();
              onRefreshNeeded?.();
            }}
          />
        </div>
      </div>

      {/* KPI Overview: 3 Pillar Figures */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Tally Verified Closing Balance */}
          <Card className="rounded-3xl p-5 border-slate-200 bg-white shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
                1. Tally Verified Closing
              </span>
              <Badge className="bg-blue-100 text-blue-800 border-blue-200 text-[9px] font-bold uppercase">
                Authoritative Master
              </Badge>
            </div>
            <p className="text-3xl font-black font-mono text-slate-900 mt-2">
              ₹{summary.tallyClosingOutstanding.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-slate-500 font-mono mt-1">
              Opening ₹{summary.tallyOpeningBalance.toLocaleString('en-IN')} • Tally Vouchers
            </p>
          </Card>

          {/* Card 2: SGPC Ledger Pending */}
          <Card className="rounded-3xl p-5 border-amber-200 bg-amber-50/40 shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-amber-900 tracking-wider">
                2. SGPC Ledger Pending / In-Flight
              </span>
              <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[9px] font-bold uppercase">
                Unposted to Tally
              </Badge>
            </div>
            <p className="text-3xl font-black font-mono text-amber-700 mt-2">
              ₹{summary.pendingDisbursements.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-amber-800 font-mono mt-1">
              Awaiting formal audit posting / synchronization
            </p>
          </Card>

          {/* Card 3: Reconciled Available Outstanding */}
          <Card className="rounded-3xl p-5 border-emerald-300 bg-gradient-to-br from-emerald-50 to-teal-50 shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-emerald-900 tracking-wider">
                3. Total Reconciled Outstanding
              </span>
              <Badge className="bg-emerald-600 text-white text-[9px] font-bold uppercase">
                Live Effective
              </Badge>
            </div>
            <p className="text-3xl font-black font-mono text-emerald-800 mt-2">
              ₹{summary.reconciledClosingOutstanding.toLocaleString('en-IN')}
            </p>
            <p className="text-[11px] text-emerald-900 font-mono mt-1">
              Opening + Disbursements - Settlements - Recoveries
            </p>
          </Card>
        </div>
      )}

      {/* Main Mathematical Movement Breakdown Table */}
      {summary && (
        <Card className="rounded-3xl border-slate-200 shadow-sm overflow-hidden bg-white">
          <CardHeader className="p-5 pb-3 border-b bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base font-black uppercase tracking-tight text-slate-900 flex items-center gap-2">
                <Layers className="h-4 w-4 text-orange-600" />
                Period Advance Movement Statement ({summary.periodLabel})
              </CardTitle>
              <CardDescription className="text-xs font-medium">
                Formula: Closing Outstanding = Opening Outstanding + Disbursements - Settlements - Recoveries
              </CardDescription>
            </div>
            <div className="text-xs font-mono font-bold text-slate-600">
              Accounting Financial Year: <span className="text-orange-600 font-black">{summary.financialYear}</span>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-100/80 border-b text-[10px] font-black uppercase tracking-wider text-slate-600">
                  <tr>
                    <th className="p-3.5 pl-5">Particulars</th>
                    <th className="p-3.5">Authoritative Data Source</th>
                    <th className="p-3.5 text-right font-mono">Tally Verified (₹)</th>
                    <th className="p-3.5 text-right font-mono">SGPC Ledger Pending (₹)</th>
                    <th className="p-3.5 text-right pr-5 font-mono">Total Reconciled (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                  {/* Row 1: Opening Advance Balance */}
                  <tr className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3.5 pl-5 font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-blue-600" />
                      Opening Advance Balance
                    </td>
                    <td className="p-3.5 text-slate-500 font-mono text-[11px]">
                      Tally Opening Balance for FY 2026-27
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-slate-900">
                      ₹{summary.tallyOpeningBalance.toLocaleString('en-IN')}
                    </td>
                    <td className="p-3.5 text-right font-mono text-slate-400">—</td>
                    <td className="p-3.5 text-right pr-5 font-mono font-bold text-slate-900">
                      ₹{summary.reconciledOpening.toLocaleString('en-IN')}
                    </td>
                  </tr>

                  {/* Row 2: Period Disbursement */}
                  <tr className="hover:bg-slate-50/70 transition-colors bg-orange-50/30">
                    <td className="p-3.5 pl-5 font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-orange-600" />
                      Period Disbursement (Advances Issued) (+)
                    </td>
                    <td className="p-3.5 text-slate-500 font-mono text-[11px]">
                      Tally Journal / Payment Vouchers (Dr. Advance, Cr. Bank)
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-orange-700">
                      ₹{summary.tallyDisbursements.toLocaleString('en-IN')}
                    </td>
                    <td className="p-3.5 text-right font-mono text-amber-700 font-bold">
                      {summary.pendingDisbursements > 0
                        ? `₹${summary.pendingDisbursements.toLocaleString('en-IN')}`
                        : '—'}
                    </td>
                    <td className="p-3.5 text-right pr-5 font-mono font-bold text-orange-800">
                      ₹{summary.reconciledDisbursements.toLocaleString('en-IN')}
                    </td>
                  </tr>

                  {/* Row 3: Period Settlement */}
                  <tr className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3.5 pl-5 font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                      Period Settlement against Bills (-)
                    </td>
                    <td className="p-3.5 text-slate-500 font-mono text-[11px]">
                      Tally Journal Vouchers (Dr. Expense Ledger, Cr. Advance)
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-emerald-700">
                      ₹{summary.tallySettlements.toLocaleString('en-IN')}
                    </td>
                    <td className="p-3.5 text-right font-mono text-slate-400">—</td>
                    <td className="p-3.5 text-right pr-5 font-mono font-bold text-emerald-800">
                      ₹{summary.reconciledSettlements.toLocaleString('en-IN')}
                    </td>
                  </tr>

                  {/* Row 4: Recovery / Adjustment */}
                  <tr className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3.5 pl-5 font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-teal-600" />
                      Unused Return / Employee Recovery (-)
                    </td>
                    <td className="p-3.5 text-slate-500 font-mono text-[11px]">
                      Tally Bank Receipts & Cash Adjustments (Dr. Bank/Cash, Cr. Advance)
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-teal-700">
                      ₹{summary.tallyRecoveries.toLocaleString('en-IN')}
                    </td>
                    <td className="p-3.5 text-right font-mono text-slate-400">—</td>
                    <td className="p-3.5 text-right pr-5 font-mono font-bold text-teal-800">
                      ₹{summary.reconciledRecoveries.toLocaleString('en-IN')}
                    </td>
                  </tr>

                  {/* Row 5: Closing Outstanding */}
                  <tr className="bg-slate-100 font-black text-slate-950 border-t-2 border-slate-300">
                    <td className="p-4 pl-5 text-sm uppercase tracking-wider flex items-center gap-2 font-black">
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      Closing Outstanding Advance
                    </td>
                    <td className="p-4 text-slate-600 font-mono text-[11px]">
                      Opening + Disbursements - Settlements - Recoveries
                    </td>
                    <td className="p-4 text-right font-mono font-black text-sm text-slate-900">
                      ₹{summary.tallyClosingOutstanding.toLocaleString('en-IN')}
                    </td>
                    <td className="p-4 text-right font-mono font-bold text-amber-800">
                      {summary.pendingDisbursements > 0
                        ? `+₹${summary.pendingDisbursements.toLocaleString('en-IN')}`
                        : '₹0'}
                    </td>
                    <td className="p-4 text-right pr-5 font-mono font-black text-base text-emerald-800">
                      ₹{summary.reconciledClosingOutstanding.toLocaleString('en-IN')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Individual Live Advance Ledgers Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Advance Ledgers */}
        <Card className="rounded-3xl border-slate-200 shadow-sm p-5 space-y-3 bg-white">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-xs uppercase tracking-wider text-slate-800 flex items-center gap-2">
              <Layers className="h-4 w-4 text-orange-600" />
              Advance Ledgers (Active Recoverable)
            </h4>
            <Badge variant="outline" className="text-[10px] font-mono">
              {advanceLedgers.length} Ledgers
            </Badge>
          </div>

          <div className="space-y-2">
            {advanceLedgers.map((l) => (
              <div
                key={l.account.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">{l.account.name}</p>
                  <p className="text-[10px] text-slate-500 font-mono">
                    Opening: ₹{l.openingOutstanding.toLocaleString('en-IN')} • Tally: {l.tallyLedgerName}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono font-black text-sm text-orange-700">
                    ₹{l.reconciledOutstanding.toLocaleString('en-IN')}
                  </span>
                  <p className="text-[9px] text-slate-400 font-mono">Current Outstanding</p>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Management Bank Accounts Available for Disbursement */}
        <Card className="rounded-3xl border-slate-200 shadow-sm p-5 space-y-3 bg-white">
          <div className="flex items-center justify-between">
            <h4 className="font-black text-xs uppercase tracking-wider text-slate-800 flex items-center gap-2">
              <Building2 className="h-4 w-4 text-blue-600" />
              Management Bank Accounts (Funding Sources)
            </h4>
            <Badge variant="outline" className="text-[10px] font-mono">
              {bankAccounts.length} Accounts
            </Badge>
          </div>

          <div className="space-y-2">
            {bankAccounts.map((b) => (
              <div
                key={b.account.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">{b.account.name}</p>
                  <p className="text-[10px] text-slate-500 font-mono">
                    Opening: ₹{b.openingBalance.toLocaleString('en-IN')} • Mapped: {b.tallyLedgerName}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-mono font-black text-sm text-emerald-700">
                    ₹{b.reconciledAvailableBalance.toLocaleString('en-IN')}
                  </span>
                  <p className="text-[9px] text-slate-400 font-mono">Available Balance</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

