'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import type { Advance, Expense, BankDetail, BankSyncStatus } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Download,
  Wallet,
  HandCoins,
  CalendarDays,
  Search,
  ChevronLeft,
  RefreshCw,
  Landmark,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';
import { format, isWithinInterval, startOfDay, endOfDay, parseISO, startOfMonth } from 'date-fns';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import { AddManualCreditDialog } from '@/components/bank/add-manual-credit-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { calculateInternalLedger, evaluateFreshness } from '@/lib/bank-sync-service';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { twoDecimalFormatter as currencyFormatter } from '@/lib/indian-number-formatters';


interface TransactionWithBalance {
  id: string;
  date: string;
  description: string;
  isCredit: boolean;
  amount: number;
  runningBalance: number;
}

export default function BankStatementPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
          <div className="flex flex-col items-center gap-4">
            <Logo className="w-auto animate-pulse" />
            <p className="text-muted-foreground font-black uppercase text-xs tracking-widest">
              Loading ledger...
            </p>
          </div>
        </div>
      }
    >
      <BankStatementContent />
    </React.Suspense>
  );
}

function BankStatementContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id') as string; // bankDetailId
  const {
    bankDetails,
    advances,
    expenses,
    currentUser,
    currentUserProfile,
    getEntityName,
    updateBankDetail,
  } = useData();
  const { toast } = useToast();

  const [startDate, setStartDate] = React.useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));
  const [isSyncing, setIsSyncing] = React.useState(false);
  const [showDiscrepancyModal, setShowDiscrepancyModal] = React.useState(false);

  const bankDetail = React.useMemo(() => {
    return bankDetails.find((bd) => bd.id === id);
  }, [bankDetails, id]);

  const {
    transactionsWithBalance,
    totalCredits,
    totalDebits,
    closingBalance,
    balanceBF,
    allTimeInternal,
  } = React.useMemo(() => {
    if (!bankDetail) {
      return {
        transactionsWithBalance: [],
        totalCredits: 0,
        totalDebits: 0,
        closingBalance: 0,
        balanceBF: 0,
        allTimeInternal: null,
      };
    }

    const start = startOfDay(parseISO(startDate));
    const end = endOfDay(parseISO(endDate));

    // Calculate all-time authoritative internal ledger
    const internalCalc = calculateInternalLedger({
      bankAccountId: id,
      openingBalance: bankDetail.openingBalance,
      advances: advances || [],
      expenses: expenses || [],
    });

    // 1. Get all approved transactions for this bank account across all time
    const allCreditTxs = (advances || []).filter(
      (a) => a.bankAccountId === id && a.type === 'manual_credit' && a.status === 'Approved'
    );
    const debitAdvanceTxs = (advances || []).filter(
      (a) => a.bankAccountId === id && a.status === 'Approved' && a.type !== 'manual_credit'
    );
    const debitExpenseTxs = (expenses || []).filter(
      (e) => e.bankAccountId === id && e.status === 'Approved'
    );

    // Identify opening balance transaction
    const explicitOpening = allCreditTxs.find((a) => a.budget === 'Opening Balance');
    const initialOpeningAmt = explicitOpening
      ? Number(explicitOpening.approvedAmount || explicitOpening.amount || 0)
      : Number(bankDetail.openingBalance || 0);

    // 2. Calculate Balance Brought Forward (B/F) - Everything before startDate
    const priorCredits = allCreditTxs
      .filter((tx) => {
        if (explicitOpening && tx.id === explicitOpening.id) return false;
        return startOfDay(parseISO(tx.date)) < start;
      })
      .reduce((sum, tx) => sum + (Number(tx.approvedAmount || tx.amount) || 0), 0);

    const priorDebits = [
      ...debitAdvanceTxs.filter((tx) => startOfDay(parseISO(tx.date)) < start),
      ...debitExpenseTxs.filter((tx) => startOfDay(parseISO(tx.date)) < start),
    ].reduce(
      (sum, tx) =>
        sum + ('approvedAmount' in tx ? Number(tx.approvedAmount || tx.amount || 0) : Number(tx.amount || 0)),
      0
    );

    // Opening balance contributes to B/F if explicitly configured
    const bForward = initialOpeningAmt + priorCredits - priorDebits;

    // 3. Transactions for current window
    const windowCredits = allCreditTxs
      .filter((tx) => {
        if (explicitOpening && tx.id === explicitOpening.id) return false;
        return isWithinInterval(startOfDay(parseISO(tx.date)), { start, end });
      })
      .map((tx) => ({
        id: tx.id,
        date: tx.date,
        isCredit: true,
        amount: Number(tx.approvedAmount || tx.amount) || 0,
        description: tx.description || 'Manual Credit Inflow',
      }));

    const windowDebits = [
      ...debitAdvanceTxs
        .filter((tx) => isWithinInterval(startOfDay(parseISO(tx.date)), { start, end }))
        .map((tx) => ({
          id: tx.id,
          date: tx.date,
          isCredit: false,
          amount: Number(tx.approvedAmount || tx.amount) || 0,
          description: `Advance: ${tx.budget || 'Staff Advance'}`,
        })),
      ...debitExpenseTxs
        .filter((tx) => isWithinInterval(startOfDay(parseISO(tx.date)), { start, end }))
        .map((tx) => ({
          id: tx.id,
          date: tx.date,
          isCredit: false,
          amount: Number(tx.amount) || 0,
          description: `Expense: ${getEntityName(tx.partyId)} - ${tx.description || 'Bill Payment'}`,
        })),
    ];

    const sortedWindowTxs = [...windowCredits, ...windowDebits].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    // 4. Map running balance
    let runningBalance = bForward;
    const mappedTxs: TransactionWithBalance[] = sortedWindowTxs.map((tx) => {
      if (tx.isCredit) runningBalance += tx.amount;
      else runningBalance -= tx.amount;
      return { ...tx, runningBalance };
    });

    const windowCreditsTotal = windowCredits.reduce((sum, tx) => sum + tx.amount, 0);
    const windowDebitsTotal = windowDebits.reduce((sum, tx) => sum + tx.amount, 0);

    return {
      transactionsWithBalance: mappedTxs,
      totalCredits: windowCreditsTotal,
      totalDebits: windowDebitsTotal,
      closingBalance: runningBalance,
      balanceBF: bForward,
      allTimeInternal: internalCalc,
    };
  }, [bankDetail, advances, expenses, getEntityName, id, startDate, endDate]);

  // Evaluate live freshness
  const freshness = evaluateFreshness(bankDetail?.bankDataTimestamp);
  const isConnected = bankDetail?.connectionStatus === 'Connected';
  const hasBankBalance =
    bankDetail?.bankReportedAvailableBalance !== null &&
    bankDetail?.bankReportedAvailableBalance !== undefined;

  let effectiveStatus: BankSyncStatus = bankDetail?.syncStatus || 'NOT_CONNECTED';
  if (!isConnected) {
    effectiveStatus = 'NOT_CONNECTED';
  } else if (hasBankBalance) {
    effectiveStatus = freshness.isFresh ? 'LIVE' : 'STALE';
  }

  const unreconciledDifference = hasBankBalance && allTimeInternal
    ? Number(bankDetail!.bankReportedAvailableBalance) - allTimeInternal.calculatedLedgerBalance
    : null;

  const handleSyncBank = async () => {
    if (!bankDetail) return;
    setIsSyncing(true);
    try {
      const { getAuth } = await import('firebase/auth');
      const token = await getAuth().currentUser?.getIdToken();
      if (!token) throw new Error('Sign in required to sync bank details.');
      const res = await fetch('/api/banking/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bankAccountId: bankDetail.id,
          bankName: bankDetail.bankName,
          accountNumber: bankDetail.accountNumber,
          ifscCode: bankDetail.ifscCode,
          branchId: bankDetail.branchId || currentUserProfile?.branchId,
          syncType: 'BALANCE_ONLY',
          openingBalance: bankDetail.openingBalance || 0,
          advances: advances || [],
          expenses: expenses || [],
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to sync with bank');

      if (json.syncResult?.success) {
        toast({
          title: 'Bank Verification Successful 🟢',
          description: `Authoritative balance of ₹${currencyFormatter.format(
            json.syncResult.bankReportedAvailableBalance
          )} verified with ${bankDetail.bankName}.`,
        });
      } else {
        toast({
          title: 'Bank API Status ℹ️',
          description:
            json.syncResult?.errorMessage ||
            'Direct corporate connectivity not yet configured. Ledger is independently reconciled.',
        });
      }

      if (updateBankDetail) {
        updateBankDetail(bankDetail.id, {
          connectionStatus: json.syncResult?.connectionStatus || 'Not Connected',
          syncStatus: json.syncResult?.syncStatus || 'NOT_CONNECTED',
          bankReportedAvailableBalance: json.syncResult?.bankReportedAvailableBalance ?? null,
          bankReportedLedgerBalance: json.syncResult?.bankReportedLedgerBalance ?? null,
          bankDataTimestamp: json.syncResult?.bankDataTimestamp ?? null,
          lastSuccessfulSync: json.syncResult?.lastSuccessfulSync ?? null,
          syncErrorMessage: json.syncResult?.errorMessage || null,
          provider: json.syncResult?.provider || 'MANUAL',
          unreconciledDifference: json.unreconciledDifference,
          internalCalculatedBalance: json.internalCalc?.calculatedLedgerBalance,
        });
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Sync Error',
        description: (err instanceof Error ? err.message : String(err)) || 'Remote bank verification failed.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!bankDetail) return;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Institutional Bank Ledger & Verification Report', pageWidth / 2, 20, { align: 'center' });

    doc.setFontSize(11);
    doc.text(`${bankDetail.bankName} - ${bankDetail.accountNumber}`, 14, 30);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Period: ${format(parseISO(startDate), 'dd/MM/yyyy')} to ${format(parseISO(endDate), 'dd/MM/yyyy')}`,
      14,
      38
    );
    doc.text(
      `Generated: ${format(new Date(), 'PPP p')} | Bank Status: ${effectiveStatus} | IFSC: ${bankDetail.ifscCode}`,
      14,
      45
    );

    const body: any[] = [
      ['---', 'Balance Brought Forward (B/F)', '-', '-', currencyFormatter.format(balanceBF)],
    ];

    transactionsWithBalance.forEach((tx) => {
      body.push([
        format(new Date(tx.date), 'dd/MM/yyyy'),
        tx.description,
        tx.isCredit ? currencyFormatter.format(tx.amount) : '-',
        !tx.isCredit ? currencyFormatter.format(tx.amount) : '-',
        currencyFormatter.format(tx.runningBalance),
      ]);
    });

    const foot = [
      [
        'Total',
        '',
        currencyFormatter.format(totalCredits),
        currencyFormatter.format(totalDebits),
        currencyFormatter.format(closingBalance),
      ],
    ];

    (doc as any).autoTable({
      startY: 52,
      head: [['Date', 'Description', 'Credit (+)', 'Debit (-)', 'Running Balance']],
      body: body,
      foot: foot,
      theme: 'grid',
      styles: { fontSize: 8 },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
      footStyles: { fontStyle: 'bold', fillColor: [241, 245, 249], textColor: [15, 23, 42] },
    });

    await generateSecurePdf(
      firestore,
      doc,
      'Bank Ledger Statement',
      currentUser?.uid || 'Unknown',
      currentUserProfile?.branchId || 'Unknown',
      { approvalStatus: 'Approved' }
    );
    doc.save(`Bank_Ledger_${bankDetail.bankName.replace(/ /g, '_')}_${startDate}.pdf`);
  };

  if (!bankDetail) {
    return (
      <div className="flex h-[60svh] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Logo className="w-auto" />
          <p className="text-muted-foreground font-black uppercase text-xs tracking-widest animate-pulse">
            Account mapping failed...
          </p>
          <Button asChild variant="outline" className="rounded-xl">
            <Link href="/dashboard/my-bank-details">Return to Registry</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-[1400px] mx-auto text-slate-900 pb-16">
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
            <CalendarDays className="h-3 w-3" />
            Verified Chronological Audit
          </div>
          <h1 className="text-3xl font-black tracking-tight md:text-5xl text-slate-900">
            Bank Ledger
          </h1>
          <p className="text-muted-foreground font-medium text-sm">
            Account: <span className="text-primary font-black">{bankDetail.bankName} • {bankDetail.accountNumber}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-[2.2rem] border shadow-md">
          <div className="grid gap-1 px-1">
            <Label className="text-[9px] font-black uppercase text-muted-foreground tracking-widest ml-1">
              Statement Window
            </Label>
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-32 border-none bg-muted/50 rounded-xl h-9 text-xs font-bold"
              />
              <span className="text-muted-foreground text-[10px] font-black">TO</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-32 border-none bg-muted/50 rounded-xl h-9 text-xs font-bold"
              />
            </div>
          </div>

          <div className="pl-3 border-l flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleSyncBank}
              disabled={isSyncing}
              className="rounded-xl font-bold h-10 px-3.5 gap-1.5 border-primary/30 text-primary bg-primary/5 hover:bg-primary/10"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Verifying...' : 'Refresh Bank Balance'}</span>
            </Button>

            <AddManualCreditDialog
              trigger={
                <Button variant="outline" className="rounded-xl font-bold h-10 px-3.5 border-slate-200">
                  <HandCoins className="mr-1.5 h-4 w-4 text-primary" /> Opening Credit
                </Button>
              }
              bankAccountId={id}
            />

            <Button
              className="rounded-xl font-black h-10 px-5 shadow-md active:scale-95 transition-all bg-primary text-white"
              onClick={handleDownloadPdf}
            >
              <Download className="mr-2 h-4 w-4" /> Export Ledger (PDF)
            </Button>
          </div>
        </div>
      </div>

      {/* Dual Balance & Verification Banner */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Card 1: Bank Reported Available Balance */}
        <Card className="rounded-[2rem] border-emerald-200/80 bg-emerald-50/50 shadow-sm p-4">
          <div className="flex items-center justify-between text-[10px] font-black uppercase text-emerald-800 tracking-wider">
            <span>Bank Reported Balance</span>
            {effectiveStatus === 'LIVE' ? (
              <Badge className="bg-emerald-600 text-white font-black text-[8px] uppercase tracking-widest px-1.5 py-0.5">
                ● LIVE
              </Badge>
            ) : effectiveStatus === 'STALE' ? (
              <Badge className="bg-amber-200 text-amber-900 border-amber-300 font-bold text-[8px] uppercase px-1.5 py-0.5">
                STALE
              </Badge>
            ) : (
              <Badge variant="outline" className="text-slate-600 border-slate-300 text-[8px] font-bold uppercase">
                NOT CONNECTED
              </Badge>
            )}
          </div>
          <div className="text-2xl font-black text-emerald-950 mt-1 font-mono">
            {hasBankBalance
              ? `₹${currencyFormatter.format(Number(bankDetail.bankReportedAvailableBalance))}`
              : 'Not Connected'}
          </div>
          <div className="text-[10px] text-emerald-700 font-medium mt-1">
            {hasBankBalance && bankDetail.bankDataTimestamp
              ? `Authoritative as of ${format(new Date(bankDetail.bankDataTimestamp), 'dd MMM, HH:mm')}`
              : 'Direct bank inquiry unconfigured'}
          </div>
        </Card>

        {/* Card 2: SGPC Ledger Balance */}
        <Card className="rounded-[2rem] border-slate-200 bg-white shadow-sm p-4">
          <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
            SGPC Ledger Running Balance (All-Time)
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1 font-mono">
            ₹{currencyFormatter.format(allTimeInternal?.calculatedLedgerBalance || 0)}
          </div>
          <div className="text-[10px] text-slate-500 font-medium mt-1">
            Window Closing: ₹{currencyFormatter.format(closingBalance)}
          </div>
        </Card>

        {/* Card 3: Unreconciled Difference */}
        <Card
          className={`rounded-[2rem] shadow-sm p-4 ${
            unreconciledDifference === 0
              ? 'border-emerald-200 bg-emerald-50/40 text-emerald-900'
              : unreconciledDifference !== null
              ? 'border-rose-200 bg-rose-50/60 text-rose-900'
              : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
            <span>Unreconciled Difference</span>
            {unreconciledDifference !== null && unreconciledDifference !== 0 && (
              <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
            )}
          </div>
          <div className="text-2xl font-black mt-1 font-mono">
            {unreconciledDifference === null ? (
              '--'
            ) : unreconciledDifference === 0 ? (
              <span className="text-emerald-700">₹0.00 (Balanced)</span>
            ) : (
              <span className="text-rose-700">
                ₹{currencyFormatter.format(Math.abs(unreconciledDifference))}
              </span>
            )}
          </div>
          <div className="text-[10px] font-medium mt-1">
            {unreconciledDifference === null ? (
              'Awaiting bank statement sync'
            ) : unreconciledDifference === 0 ? (
              '100% matched to bank records'
            ) : (
              <button
                type="button"
                onClick={() => setShowDiscrepancyModal(true)}
                className="text-rose-700 font-bold underline hover:text-rose-900"
              >
                Explain Discrepancies &rarr;
              </button>
            )}
          </div>
        </Card>

        {/* Card 4: Window Movement */}
        <Card className="rounded-[2rem] border-slate-200 bg-white shadow-sm p-4">
          <div className="text-[10px] font-black uppercase text-slate-500 tracking-wider">
            Window Movements
          </div>
          <div className="text-xs font-bold text-slate-800 mt-1 flex justify-between">
            <span className="text-emerald-600">Inflows (+):</span>
            <span className="font-mono">₹{currencyFormatter.format(totalCredits)}</span>
          </div>
          <div className="text-xs font-bold text-slate-800 mt-1 flex justify-between">
            <span className="text-rose-600">Outflows (-):</span>
            <span className="font-mono">₹{currencyFormatter.format(totalDebits)}</span>
          </div>
          <div className="text-[10px] text-slate-500 font-medium mt-2 pt-2 border-t">
            Balance B/F: ₹{currencyFormatter.format(balanceBF)}
          </div>
        </Card>
      </div>

      {/* Chronological Table Card */}
      <Card className="rounded-[2.5rem] border-slate-200 shadow-md overflow-hidden bg-white text-slate-900">
        <CardHeader className="bg-slate-50 border-b py-5 px-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle className="text-xl font-black text-slate-900">
              Audit Trail: Chronological Statement
            </CardTitle>
            <CardDescription className="text-xs">
              Posting ledger for account {bankDetail.accountNumber} with authoritative running balance.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="rounded-xl font-bold text-xs h-8">
              <Link href="/dashboard/banking?tab=brs">
                <Landmark className="h-3.5 w-3.5 mr-1 text-primary" /> Reconcile in BRS
              </Link>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-100/70">
              <TableRow>
                <TableHead className="pl-8 text-[10px] font-black uppercase tracking-widest py-3 text-slate-700">
                  Transaction Date
                </TableHead>
                <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-700">
                  Particulars / Description
                </TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase tracking-widest text-slate-700">
                  Credit (+)
                </TableHead>
                <TableHead className="text-right text-[10px] font-black uppercase tracking-widest text-slate-700">
                  Debit (-)
                </TableHead>
                <TableHead className="text-right pr-8 text-[10px] font-black uppercase tracking-widest text-slate-700">
                  Running Balance
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow className="bg-slate-50/50 italic">
                <TableCell className="pl-8 font-black text-[11px] uppercase text-primary">Opening</TableCell>
                <TableCell className="font-bold text-xs text-slate-600">
                  Balance Brought Forward (B/F)
                </TableCell>
                <TableCell className="text-right">-</TableCell>
                <TableCell className="text-right">-</TableCell>
                <TableCell className="text-right pr-8 font-black text-slate-900 font-mono">
                  {currencyFormatter.format(balanceBF)}
                </TableCell>
              </TableRow>

              {transactionsWithBalance.length > 0 ? (
                transactionsWithBalance.map((tx) => (
                  <TableRow key={tx.id} className="hover:bg-slate-50 transition-colors">
                    <TableCell className="pl-8 font-bold text-xs text-slate-600">
                      {format(new Date(tx.date), 'dd MMM, yyyy')}
                    </TableCell>
                    <TableCell>
                      <div className="font-bold text-xs text-slate-800">{tx.description}</div>
                    </TableCell>
                    <TableCell className="text-right text-emerald-600 font-black font-mono text-xs">
                      {tx.isCredit ? currencyFormatter.format(tx.amount) : '-'}
                    </TableCell>
                    <TableCell className="text-right text-rose-600 font-black font-mono text-xs">
                      {!tx.isCredit ? currencyFormatter.format(tx.amount) : '-'}
                    </TableCell>
                    <TableCell className="text-right pr-8 font-black text-slate-900 font-mono text-xs">
                      {currencyFormatter.format(tx.runningBalance)}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={5} className="h-44 text-center">
                    <div className="flex flex-col items-center justify-center opacity-40">
                      <Wallet className="h-10 w-10 mb-2" />
                      <p className="font-bold text-xs">No ledger movements found in this period</p>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
            {transactionsWithBalance.length > 0 && (
              <TableFooter className="bg-slate-900 text-white font-bold">
                <TableRow className="hover:bg-slate-900">
                  <TableCell colSpan={2} className="pl-8 py-4 font-black uppercase text-xs text-white/70">
                    Window Closing Balance
                  </TableCell>
                  <TableCell className="text-right text-emerald-400 font-black font-mono text-xs">
                    {currencyFormatter.format(totalCredits)}
                  </TableCell>
                  <TableCell className="text-right text-rose-400 font-black font-mono text-xs">
                    {currencyFormatter.format(totalDebits)}
                  </TableCell>
                  <TableCell className="text-right pr-8 text-base font-black text-white font-mono">
                    {currencyFormatter.format(closingBalance)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </CardContent>

        <CardFooter className="p-4 bg-slate-50 border-t flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Audited against approved payment vouchers, advance credits and statutory bank postings.</span>
          </div>
          <Button variant="ghost" size="sm" asChild className="rounded-xl font-bold text-xs text-primary">
            <Link href="/dashboard/my-bank-details">
              <ChevronLeft className="h-4 w-4 mr-1" /> Return to Account Registry
            </Link>
          </Button>
        </CardFooter>
      </Card>

      {/* Discrepancy Breakdown Modal */}
      {showDiscrepancyModal && (
        <Dialog open={showDiscrepancyModal} onOpenChange={setShowDiscrepancyModal}>
          <DialogContent className="max-w-lg rounded-[2rem] p-6 text-slate-900">
            <DialogHeader>
              <div className="flex items-center gap-2 mb-1">
                <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[9px] font-black uppercase">
                  Reconciliation Analysis
                </Badge>
              </div>
              <DialogTitle className="text-lg font-black text-slate-900">
                Ledger vs. Bank Statement Variance
              </DialogTitle>
              <DialogDescription className="text-xs">
                Account: {bankDetail.bankName} • {bankDetail.accountNumber}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 pt-2">
              <div className="p-4 rounded-2xl bg-slate-50 border space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Bank Reported Balance:</span>
                  <span className="font-mono font-black text-emerald-700">
                    ₹{currencyFormatter.format(Number(bankDetail.bankReportedAvailableBalance || 0))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Internal Ledger Balance:</span>
                  <span className="font-mono font-bold text-slate-800">
                    ₹{currencyFormatter.format(allTimeInternal?.calculatedLedgerBalance || 0)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t font-bold">
                  <span className="text-rose-800">Unreconciled Difference:</span>
                  <span className="font-mono text-rose-700 font-black">
                    ₹{currencyFormatter.format(Math.abs(Number(unreconciledDifference || 0)))}
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-600">
                <span className="font-bold text-slate-800 block">Actions to reconcile:</span>
                <ol className="list-decimal list-inside space-y-1 font-medium text-slate-600">
                  <li>Check Cheque Register for uncashed cheques or uncleared deposits.</li>
                  <li>Upload latest bank statement in BRS Hub for automated line-by-line matching.</li>
                  <li>Record any missing automated bank charges or interest credits.</li>
                </ol>
              </div>
            </div>

            <DialogFooter className="mt-4 flex sm:justify-between items-center gap-2">
              <Button asChild variant="outline" className="rounded-xl font-bold text-xs">
                <Link href="/dashboard/banking?tab=brs">
                  Open BRS Module <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Link>
              </Button>
              <Button onClick={() => setShowDiscrepancyModal(false)} className="rounded-xl font-bold text-xs">
                Done
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
