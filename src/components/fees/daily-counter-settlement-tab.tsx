'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { 
  Coins, 
  CheckCircle2, 
  AlertCircle, 
  Printer, 
  Calendar, 
  UserCheck, 
  ShieldCheck, 
  Wallet,
  RotateCcw,
  Landmark,
  QrCode,
  Lock,
  Unlock,
  Layers,
  FileCheck2
} from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import { Switch } from '@/components/ui/switch';
import { getStoredDayBook, saveStoredDayBook, getStoredAccounts, saveStoredAccounts } from '@/lib/accounts-store';

const inr = (val: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val);

export function DailyCounterSettlementTab() {
  const { studentReceipts, currentUserProfile, currentBranchId } = useData();
  const { toast } = useToast();

  const [settlementDate, setSettlementDate] = React.useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [cashierName, setCashierName] = React.useState<string>(
    currentUserProfile?.displayName || currentUserProfile?.name || 'Fee Cashier'
  );
  const [handoverTo, setHandoverTo] = React.useState<string>('Accounts Superintendent / Principal');
  const [cashierRemarks, setCashierRemarks] = React.useState<string>('');

  // Consolidated 2-Vouchers Posting Mode & Counter Close State
  const [consolidatedTwoVouchers, setConsolidatedTwoVouchers] = React.useState<boolean>(true);
  const [isPostingVouchers, setIsPostingVouchers] = React.useState<boolean>(false);
  const [counterClosedState, setCounterClosedState] = React.useState<boolean>(false);

  const counterStorageKey = `sgpc_fee_counter_closed_${currentBranchId || 'central'}_${settlementDate}`;

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const closed = localStorage.getItem(counterStorageKey);
      setCounterClosedState(!!closed);
    } catch {
      setCounterClosedState(false);
    }
  }, [counterStorageKey]);

  // Physical Cash Denominations
  const [denominations, setDenominations] = React.useState<{ [key: number]: number }>({
    500: 0,
    200: 0,
    100: 0,
    50: 0,
    20: 0,
    10: 0,
    5: 0,
    1: 0, // coins
  });

  const handleDenomChange = (denom: number, count: string) => {
    const val = Math.max(0, parseInt(count, 10) || 0);
    setDenominations(prev => ({ ...prev, [denom]: val }));
  };

  const resetDenominations = () => {
    setDenominations({ 500: 0, 200: 0, 100: 0, 50: 0, 20: 0, 10: 0, 5: 0, 1: 0 });
  };

  // Calculate physical total
  const physicalTotal = React.useMemo(() => {
    return Object.entries(denominations).reduce((sum, [denom, count]) => {
      return sum + Number(denom) * Number(count);
    }, 0);
  }, [denominations]);

  // Filter receipts for the selected date
  const dayReceipts = React.useMemo(() => {
    return (studentReceipts || []).filter(r => {
      if ((r as any).status === 'Cancelled') return false;
      const rDate = String(r.receiptDate || r.transactionDate || r.receivedOn || (r as any).date || (r as any).createdAt || '');
      return rDate.startsWith(settlementDate);
    });
  }, [studentReceipts, settlementDate]);

  // System Collection Aggregates
  const systemCash = React.useMemo(() => {
    return dayReceipts
      .filter(r => String(r.mode || (r as any).paymentMode || '').toLowerCase() === 'cash')
      .reduce((sum, r) => sum + Number(r.amountPaid || r.amount || 0), 0);
  }, [dayReceipts]);

  const systemOnline = React.useMemo(() => {
    return dayReceipts
      .filter(r => ['upi', 'online', 'card', 'qr', 'neft', 'razorpay'].includes(String(r.mode || (r as any).paymentMode || '').toLowerCase()))
      .reduce((sum, r) => sum + Number(r.amountPaid || r.amount || 0), 0);
  }, [dayReceipts]);

  const systemCheque = React.useMemo(() => {
    return dayReceipts
      .filter(r => ['cheque', 'dd', 'bank'].includes(String(r.mode || (r as any).paymentMode || '').toLowerCase()))
      .reduce((sum, r) => sum + Number(r.amountPaid || r.amount || 0), 0);
  }, [dayReceipts]);

  const systemTotal = systemCash + systemOnline + systemCheque;

  // Reconciliation Variance (Physical Cash - System Cash)
  const variance = physicalTotal - systemCash;
  const isBalanced = physicalTotal > 0 && variance === 0;

  const handlePrint = () => {
    window.print();
  };

  const handleCloseCounterAndPost = () => {
    if (systemTotal <= 0) {
      toast({
        variant: 'destructive',
        title: 'Zero Collections',
        description: 'No fee collections recorded for the selected settlement date.',
      });
      return;
    }

    setIsPostingVouchers(true);
    try {
      const currentDayBook = getStoredDayBook();
      const currentAccounts = getStoredAccounts();
      const newVouchers: any[] = [];
      const timestamp = Date.now();

      // 1. Voucher 1: Consolidated Cash Fee Receipt
      if (systemCash > 0) {
        newVouchers.push({
          id: `fee-cash-${settlementDate}-${timestamp}`,
          date: settlementDate,
          time: '04:00 PM',
          voucherNumber: `FEE-CASH-${settlementDate.replace(/-/g, '')}`,
          voucherType: 'Receipt',
          debitAccount: 'Cash in Hand (General Golak & Counter)',
          creditAccount: 'Student Fee Collection',
          particulars: `Consolidated Cash Fee Collection - Settlement ${settlementDate} (${dayReceipts.filter(r => String(r.mode || (r as any).paymentMode || '').toLowerCase() === 'cash').length} receipts) - Cashier: ${cashierName}`,
          paymentMode: 'Cash',
          amount: systemCash,
          sourceType: 'fee_counter_settlement',
          sourceId: `counter_${settlementDate}`,
          branchId: currentBranchId || 'central',
        });

        // Debit cash account
        const cashAcc = currentAccounts.find(a => /cash in hand|counter cash|rokar/i.test(a.name));
        if (cashAcc) cashAcc.currentBalance = (cashAcc.currentBalance || 0) + systemCash;
        // Credit student fee account
        const feeAcc = currentAccounts.find(a => /student fee|fee collection/i.test(a.name));
        if (feeAcc) feeAcc.currentBalance = (feeAcc.currentBalance || 0) + systemCash;
      }

      // 2. Voucher 2: Consolidated Online/Bank Fee Receipt
      if (systemOnline > 0) {
        newVouchers.push({
          id: `fee-online-${settlementDate}-${timestamp}`,
          date: settlementDate,
          time: '04:00 PM',
          voucherNumber: `FEE-ONLINE-${settlementDate.replace(/-/g, '')}`,
          voucherType: 'Receipt',
          debitAccount: 'Punjab & Sind Bank - Fee A/c',
          creditAccount: 'Student Fee Collection',
          particulars: `Consolidated Digital/Online Fee Collection - Settlement ${settlementDate} (${dayReceipts.filter(r => ['upi', 'online', 'card', 'qr', 'neft', 'razorpay'].includes(String(r.mode || (r as any).paymentMode || '').toLowerCase())).length} transactions) - Verified Gateway Inflow`,
          paymentMode: 'Online',
          amount: systemOnline,
          sourceType: 'fee_counter_settlement',
          sourceId: `counter_${settlementDate}`,
          branchId: currentBranchId || 'central',
        });

        // Debit bank account
        const bankAcc = currentAccounts.find(a => /bank/i.test(a.name));
        if (bankAcc) bankAcc.currentBalance = (bankAcc.currentBalance || 0) + systemOnline;
        // Credit student fee account
        const feeAcc = currentAccounts.find(a => /student fee|fee collection/i.test(a.name));
        if (feeAcc) feeAcc.currentBalance = (feeAcc.currentBalance || 0) + systemOnline;
      }

      // Save to DayBook & Accounts
      saveStoredAccounts(currentAccounts);
      saveStoredDayBook([...currentDayBook, ...newVouchers]);

      // Save closed state
      localStorage.setItem(counterStorageKey, JSON.stringify({
        closedAt: new Date().toISOString(),
        cashier: cashierName,
        handoverTo,
        remarks: cashierRemarks,
        systemCash,
        systemOnline,
        total: systemTotal,
        vouchersCount: newVouchers.length,
      }));
      setCounterClosedState(true);

      window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
      window.dispatchEvent(new CustomEvent('sgpc:accounts-updated'));

      toast({
        title: '✅ Fee Counter Closed & 2 Summary Vouchers Posted',
        description: `Successfully posted ${newVouchers.length} consolidated vouchers (${inr(systemTotal)}) to Accounting Day Book and updated general ledger.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Posting Error',
        description: err.message || 'Failed to post summary vouchers to accounting.',
      });
    } finally {
      setIsPostingVouchers(false);
    }
  };

  const handleReopenCounter = () => {
    localStorage.removeItem(counterStorageKey);
    setCounterClosedState(false);
    toast({
      title: 'Counter Reopened',
      description: `Fee counter for ${settlementDate} has been reopened for modifications.`,
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Top Executive Control Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-emerald-200 bg-emerald-50/50 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider">System Counter Cash</span>
              <h3 className="text-2xl font-black text-emerald-950 font-mono">{inr(systemCash)}</h3>
              <p className="text-[10px] text-emerald-700 font-semibold">{dayReceipts.filter(r => (r.paymentMode || '').toLowerCase() === 'cash').length} Cash Receipts</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-indigo-200 bg-indigo-50/50 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-indigo-800 tracking-wider">Digital / UPI Fees</span>
              <h3 className="text-2xl font-black text-indigo-950 font-mono">{inr(systemOnline)}</h3>
              <p className="text-[10px] text-indigo-700 font-semibold">{dayReceipts.filter(r => ['upi', 'online', 'card', 'qr'].includes((r.paymentMode || '').toLowerCase())).length} Digital Transactions</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center font-black">
              <QrCode className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-sky-200 bg-sky-50/50 shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase text-sky-800 tracking-wider">Cheque / Bank Drafts</span>
              <h3 className="text-2xl font-black text-sky-950 font-mono">{inr(systemCheque)}</h3>
              <p className="text-[10px] text-sky-700 font-semibold">{dayReceipts.filter(r => ['cheque', 'dd', 'bank'].includes((r.paymentMode || '').toLowerCase())).length} Cheque Receipts</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center font-black">
              <Landmark className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className={`rounded-2xl border shadow-sm ${isBalanced ? 'border-emerald-300 bg-emerald-50' : variance !== 0 && physicalTotal > 0 ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-white'}`}>
          <CardContent className="p-4 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-700">Counter Equilibrium</span>
              <h3 className="text-2xl font-black font-mono">
                {physicalTotal === 0 ? 'Count Pending' : isBalanced ? 'Balanced 🟢' : variance > 0 ? `+${inr(variance)} (Surplus)` : `${inr(variance)} (Deficit)`}
              </h3>
              <p className="text-[10px] text-slate-500 font-semibold">Physical Cash vs System Cash</p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-slate-100 text-slate-800 flex items-center justify-center font-black">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 2. Main Settlement Worksheet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Physical Currency Denomination Counter */}
        <div className="lg:col-span-7">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm overflow-hidden">
            <CardHeader className="py-4 px-6 border-b bg-slate-50/60 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-black text-slate-900 flex items-center gap-2">
                  <Coins className="h-4 w-4 text-emerald-600" />
                  Physical Cash Drawer Denomination Count
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Enter physical currency note quantities counted at shift end.
                </CardDescription>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={resetDenominations}
                className="h-8 text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" /> Reset
              </Button>
            </CardHeader>
            <CardContent className="p-6">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="w-28 text-[10px] font-black uppercase">Denomination</TableHead>
                    <TableHead className="w-10 text-center text-slate-400">×</TableHead>
                    <TableHead className="w-36 text-[10px] font-black uppercase">Note Count</TableHead>
                    <TableHead className="text-right text-[10px] font-black uppercase">Subtotal (₹)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs font-medium">
                  {[500, 200, 100, 50, 20, 10, 5].map(denom => {
                    const count = denominations[denom] || 0;
                    const subtotal = denom * count;
                    return (
                      <TableRow key={denom} className="hover:bg-slate-50/50">
                        <TableCell className="font-mono font-bold text-slate-900">₹{denom}</TableCell>
                        <TableCell className="text-center text-slate-400 font-bold">×</TableCell>
                        <TableCell>
                          <Input
                            type="number"
                            min="0"
                            value={count || ''}
                            placeholder="0"
                            onChange={e => handleDenomChange(denom, e.target.value)}
                            className="h-9 w-28 rounded-xl font-mono font-bold text-xs"
                          />
                        </TableCell>
                        <TableCell className="text-right font-mono font-bold text-slate-900">
                          {inr(subtotal)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  <TableRow className="hover:bg-slate-50/50">
                    <TableCell className="font-mono font-bold text-slate-900">Coins / Others</TableCell>
                    <TableCell className="text-center text-slate-400 font-bold">×</TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min="0"
                        value={denominations[1] || ''}
                        placeholder="0"
                        onChange={e => handleDenomChange(1, e.target.value)}
                        className="h-9 w-28 rounded-xl font-mono font-bold text-xs"
                      />
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-slate-900">
                      {inr(denominations[1] || 0)}
                    </TableCell>
                  </TableRow>
                  <TableRow className="bg-emerald-50/70 border-t-2 border-emerald-200">
                    <TableCell colSpan={3} className="font-black text-xs uppercase text-emerald-950">
                      Total Physical Cash Counted
                    </TableCell>
                    <TableCell className="text-right font-mono font-black text-emerald-950 text-base">
                      {inr(physicalTotal)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Right: Reconciliation & Formal Handover Box */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="rounded-3xl border-slate-200 bg-white shadow-sm p-6 space-y-5">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">Shift &amp; Date Selection</h3>
              <p className="text-xs text-slate-500 mt-0.5">Select settlement closing period and verifying cashier.</p>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Settlement Date</Label>
                <Input
                  type="date"
                  value={settlementDate}
                  onChange={e => setSettlementDate(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Closing Cashier</Label>
                <Input
                  value={cashierName}
                  onChange={e => setCashierName(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Handover Official</Label>
                <Input
                  value={handoverTo}
                  onChange={e => setHandoverTo(e.target.value)}
                  className="h-10 rounded-xl font-bold text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] font-black uppercase text-slate-500">Closing Remarks</Label>
                <Input
                  placeholder="e.g. Counter drawer verified and handed over for bank deposit"
                  value={cashierRemarks}
                  onChange={e => setCashierRemarks(e.target.value)}
                  className="h-10 rounded-xl text-xs"
                />
              </div>
            </div>

            {/* Reconciliation Summary Box */}
            <div className="p-4 rounded-2xl bg-slate-50 border space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Physical Cash Total:</span>
                <span className="font-mono font-bold text-slate-900">{inr(physicalTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">System Cash Receipts:</span>
                <span className="font-mono font-bold text-slate-900">{inr(systemCash)}</span>
              </div>
              <div className="flex justify-between pt-1 border-t font-black">
                <span>Variance:</span>
                <span className={`font-mono ${isBalanced ? 'text-emerald-700' : variance === 0 ? 'text-slate-500' : 'text-rose-600'}`}>
                  {variance === 0 ? '₹0.00 (Balanced)' : inr(variance)}
                </span>
              </div>
            </div>

            {/* 2-Voucher Posting & Counter Close Controls */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-black text-amber-950 block">Consolidated 2-Voucher Mode</span>
                  <span className="text-[10px] text-amber-800 font-medium">Post only 2 vouchers: 1 Cash + 1 Online/Bank</span>
                </div>
                <Switch
                  checked={consolidatedTwoVouchers}
                  onCheckedChange={setConsolidatedTwoVouchers}
                />
              </div>

              {counterClosedState ? (
                <div className="space-y-2">
                  <div className="p-2.5 rounded-xl bg-emerald-100 border border-emerald-300 flex items-center justify-between text-xs text-emerald-900 font-bold">
                    <span className="flex items-center gap-1.5">
                      <Lock className="h-3.5 w-3.5 text-emerald-700" />
                      Fee Counter Closed ({settlementDate})
                    </span>
                    <Badge className="bg-emerald-700 text-white text-[9px]">Posted to Day Book</Badge>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleReopenCounter}
                    className="w-full h-8 rounded-xl border-amber-300 text-amber-900 hover:bg-amber-100 font-bold text-xs"
                  >
                    <Unlock className="h-3.5 w-3.5 mr-1" /> Re-open Fee Counter
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  onClick={handleCloseCounterAndPost}
                  disabled={isPostingVouchers || systemTotal <= 0}
                  className="w-full h-10 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-black text-xs uppercase tracking-wider gap-2 shadow-sm"
                >
                  <Lock className="h-3.5 w-3.5" />
                  {isPostingVouchers ? 'Posting to Accounting...' : `Close Counter & Post 2 Vouchers (${inr(systemTotal)})`}
                </Button>
              )}
            </div>

            <Button
              onClick={handlePrint}
              className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase tracking-wider gap-2 shadow-md"
            >
              <Printer className="h-4 w-4" />
              Print Cashier Handover Sheet
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}
