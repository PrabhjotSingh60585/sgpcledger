'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useData } from '@/context/data-context';
import type { Advance, Expense, BankDetail } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Download, Banknote, HandCoins, CalendarDays, Search, ChevronLeft } from 'lucide-react';
import { format, isWithinInterval, startOfDay, endOfDay, parseISO, startOfMonth } from 'date-fns';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import { Logo } from '@/components/icons/logo';
import { useToast } from '@/hooks/use-toast';
import { AddManualCreditDialog } from '@/components/bank/add-manual-credit-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Link from 'next/link';
import { cn } from '@/lib/utils';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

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
    <React.Suspense fallback={
      <div className="flex h-[60svh] w-full items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Logo className="w-auto animate-pulse" />
          <p className="text-muted-foreground font-black uppercase text-xs tracking-widest">Loading ledger...</p>
        </div>
      </div>
    }>
      <BankStatementContent />
    </React.Suspense>
  );
}

function BankStatementContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id') as string; // bankDetailId
  const { bankDetails, advances, expenses,
  currentUser,
  currentUserProfile,
  getEntityName,
} = useData();
  const { toast } = useToast();

  const [startDate, setStartDate] = React.useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = React.useState(format(new Date(), 'yyyy-MM-dd'));

  const bankDetail = React.useMemo(() => {
    return bankDetails.find(bd => bd.id === id);
  }, [bankDetails, id]);

  const { transactionsWithBalance, totalCredits, totalDebits, closingBalance, balanceBF } = React.useMemo(() => {
    if (!bankDetail) {
      return { transactionsWithBalance: [], totalCredits: 0, totalDebits: 0, closingBalance: 0, balanceBF: 0 };
    }

    const start = startOfDay(parseISO(startDate));
    const end = endOfDay(parseISO(endDate));

    // 1. Get all approved transactions for this bank account across all time
    const allCreditTxs = (advances || []).filter(a => a.bankAccountId === id && a.type === 'manual_credit' && a.status === 'Approved');
    const debitAdvanceTxs = (advances || []).filter(a => a.bankAccountId === id && a.status === 'Approved' && a.type !== 'manual_credit');
    const debitExpenseTxs = (expenses || []).filter(e => e.bankAccountId === id && e.status === 'Approved');

    // 2. Calculate Balance Brought Forward (B/F) - Everything before startDate
    const priorCredits = allCreditTxs
        .filter(tx => startOfDay(parseISO(tx.date)) < start)
        .reduce((sum, tx) => sum + (tx.approvedAmount || tx.amount || 0), 0);
        
    const priorDebits = [
        ...debitAdvanceTxs.filter(tx => startOfDay(parseISO(tx.date)) < start),
        ...debitExpenseTxs.filter(tx => startOfDay(parseISO(tx.date)) < start)
    ].reduce((sum, tx) => sum + ('approvedAmount' in tx ? (tx.approvedAmount || tx.amount || 0) : tx.amount), 0);

    const bForward = priorCredits - priorDebits;

    // 3. Get transactions for the current window
    const windowCredits = allCreditTxs
        .filter(tx => isWithinInterval(startOfDay(parseISO(tx.date)), { start, end }))
        .map(tx => ({ 
            id: tx.id, 
            date: tx.date, 
            isCredit: true, 
            amount: tx.approvedAmount || tx.amount || 0, 
            description: tx.description || (tx.budget === 'Opening Balance' ? 'Opening Balance' : 'Manual Credit') 
        }));

    const windowDebits = [
        ...debitAdvanceTxs.filter(tx => isWithinInterval(startOfDay(parseISO(tx.date)), { start, end })).map(tx => ({
            id: tx.id, date: tx.date, isCredit: false, amount: tx.approvedAmount || tx.amount || 0, description: `Advance: ${tx.budget}`
        })),
        ...debitExpenseTxs.filter(tx => isWithinInterval(startOfDay(parseISO(tx.date)), { start, end })).map(tx => ({
            id: tx.id, date: tx.date, isCredit: false, amount: tx.amount || 0, description: `Expense: ${getEntityName(tx.partyId)} - ${tx.description}`
        }))
    ];

    const sortedWindowTxs = [...windowCredits, ...windowDebits].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // 4. Map with running balance starting from B/F
    let runningBalance = bForward;
    const mappedTxs: TransactionWithBalance[] = sortedWindowTxs.map(tx => {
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
        balanceBF: bForward
    };
  }, [bankDetail, advances, expenses, getEntityName, id, startDate, endDate]);


  const handleDownloadPdf = async () => {
    if (!bankDetail) return;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    
    doc.setFontSize(16); doc.setFont('helvetica', 'bold');
    doc.text('Bank Statement', pageWidth / 2, 20, { align: 'center' });
    
    doc.setFontSize(11);
    doc.text(`${bankDetail.bankName} - ${bankDetail.accountNumber}`, 14, 30);
    doc.setFontSize(9); doc.setFont('helvetica', 'normal');
    doc.text(`Period: ${format(parseISO(startDate), 'dd/MM/yyyy')} to ${format(parseISO(endDate), 'dd/MM/yyyy')}`, 14, 40);
    doc.text(`Generated: ${format(new Date(), 'PPP p')}`, 14, 48);
    
    const body: any[] = [
        ['---', 'Balance Brought Forward (B/F)', '-', '-', currencyFormatter.format(balanceBF)]
    ];

    transactionsWithBalance.forEach(tx => {
        body.push([
            format(new Date(tx.date), 'dd/MM/yyyy'),
            tx.description,
            tx.isCredit ? currencyFormatter.format(tx.amount) : '-',
            !tx.isCredit ? currencyFormatter.format(tx.amount) : '-',
            currencyFormatter.format(tx.runningBalance)
        ]);
    });

    const foot = [[
        'Total',
        '',
        currencyFormatter.format(totalCredits),
        currencyFormatter.format(totalDebits),
        currencyFormatter.format(closingBalance)
    ]];

    (doc as any).autoTable({
        startY: 55,
        head: [['Date', 'Description', 'Credit', 'Debit', 'Balance']],
        body: body,
        foot: foot,
        theme: 'grid',
        styles: { fontSize: 8 },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
        footStyles: { fontStyle: 'bold', fillColor: [240, 240, 240], textColor: [0,0,0] },
    });

    await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save(`Statement_${bankDetail.bankName.replace(/ /g, '_')}_${startDate}.pdf`);
  };


  if (!bankDetail) {
    return (
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4">
                <Logo className="w-auto" />
                <p className="text-muted-foreground font-black uppercase text-xs tracking-widest animate-pulse">Account mapping failed...</p>
                <Button asChild variant="outline" className="rounded-xl"><Link href="/dashboard/my-bank-details">Return to Registry</Link></Button>
            </div>
        </div>
    );
  }

  return (
    <div className="space-y-10 animate-in fade-in duration-500 max-w-[1400px] mx-auto text-slate-900">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
        <div className="space-y-1">
            <div className="flex items-center gap-2 text-primary font-black uppercase tracking-[0.2em] text-[10px]">
                <CalendarDays className="h-3 w-3" />
                Chronological Audit
            </div>
            <h1 className="text-4xl font-black tracking-tighter md:text-5xl lg:text-6xl text-slate-900">
                Bank Ledger
            </h1>
            <p className='text-muted-foreground font-medium text-lg'>
                Account: <span className='text-primary font-black'>{bankDetail.bankName} • {bankDetail.accountNumber}</span>
            </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-slate-900 p-4 rounded-[2.5rem] border shadow-xl">
            <div className="grid gap-1.5 px-2 text-slate-900">
                <Label className="text-[10px] font-black uppercase text-muted-foreground tracking-widest ml-1">Statement Window</Label>
                <div className="flex items-center gap-2">
                    <Input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-32 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold shadow-inner" />
                    <span className="text-muted-foreground text-[10px] font-black">TO</span>
                    <Input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-32 border-none bg-muted/50 rounded-xl h-10 text-xs font-bold shadow-inner" />
                </div>
            </div>
            <div className="pl-2 border-l flex gap-3">
                <AddManualCreditDialog trigger={<Button variant="outline" className="rounded-2xl font-bold h-12 shadow-sm border-primary/10 hover:bg-primary/5 text-primary"><HandCoins className="mr-2 h-4 w-4" /> Opening Credit</Button>} bankAccountId={id} />
                <Button className="rounded-2xl font-black h-12 px-8 shadow-xl active:scale-95 transition-all" onClick={handleDownloadPdf}>
                    <Download className="mr-2 h-4 w-4" /> Export Statement
                </Button>
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-gradient-to-br from-primary/5 to-white text-slate-900">
            <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary/70">Balance B/F</CardTitle></CardHeader>
            <CardContent><div className="text-3xl font-black tracking-tighter">{currencyFormatter.format(balanceBF)}</div><p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Authorizations prior to window</p></CardContent>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-white dark:bg-slate-900 text-slate-900">
            <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-green-600/70">Window Inflow</CardTitle></CardHeader>
            <CardContent><div className="text-3xl font-black tracking-tighter text-green-600">{currencyFormatter.format(totalCredits)}</div><p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Received during period</p></CardContent>
        </Card>
        <Card className="rounded-[2.5rem] border-none shadow-xl bg-white dark:bg-slate-900 text-slate-900">
            <CardHeader className="pb-2"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-red-600/70">Window Outflow</CardTitle></CardHeader>
            <CardContent><div className="text-3xl font-black tracking-tighter text-red-600">{currencyFormatter.format(totalDebits)}</div><p className="text-[10px] font-bold text-muted-foreground mt-1 uppercase">Disbursements during period</p></CardContent>
        </Card>
      </div>

      <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
        <CardHeader className="bg-muted/30 border-b py-8 px-10">
            <CardTitle className="text-2xl font-black tracking-tight">Audit Trail: Chronological Statement</CardTitle>
            <CardDescription className="text-sm font-medium">Digital ledger movement for the selected institutional account.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
            <Table>
                <TableHeader className="bg-muted/50">
                    <TableRow className="border-none text-slate-900">
                        <TableHead className="pl-10 text-[10px] font-black uppercase tracking-widest py-4 text-slate-900">Transaction Date</TableHead>
                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Particulars / Description</TableHead>
                        <TableHead className='text-right text-[10px] font-black uppercase tracking-widest text-slate-900'>Credit (+)</TableHead>
                        <TableHead className='text-right text-[10px] font-black uppercase tracking-widest text-slate-900'>Debit (-)</TableHead>
                        <TableHead className='text-right pr-10 text-[10px] font-black uppercase tracking-widest text-slate-900'>Running Balance</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <TableRow className="bg-primary/[0.02] border-primary/10 italic">
                        <TableCell className="pl-10 font-black text-[11px] uppercase text-primary/40">Opening</TableCell>
                        <TableCell className="font-bold text-xs text-primary/60">Balance Brought Forward (B/F)</TableCell>
                        <TableCell className="text-right">-</TableCell>
                        <TableCell className="text-right">-</TableCell>
                        <TableCell className="text-right pr-10 font-black text-primary/80">{currencyFormatter.format(balanceBF)}</TableCell>
                    </TableRow>
                    {transactionsWithBalance.length > 0 ? (
                        transactionsWithBalance.map((tx) => (
                            <TableRow key={tx.id} className="border-muted/50 hover:bg-white transition-colors group">
                                <TableCell className="pl-10 font-bold text-xs">{format(new Date(tx.date), 'dd MMM, yyyy')}</TableCell>
                                <TableCell>
                                    <div className="font-black text-sm uppercase tracking-tight text-slate-700">{tx.description}</div>
                                </TableCell>
                                <TableCell className='text-right text-green-600 font-black'>
                                    {tx.isCredit ? currencyFormatter.format(tx.amount) : '-'}
                                </TableCell>
                                <TableCell className='text-right text-red-600 font-black'>
                                    {!tx.isCredit ? currencyFormatter.format(tx.amount) : '-'}
                                </TableCell>
                                <TableCell className='text-right pr-10 font-black text-slate-900 group-hover:text-primary group-hover:text-lg transition-all'>{currencyFormatter.format(tx.runningBalance)}</TableCell>
                            </TableRow>
                        ))
                    ) : (
                        <TableRow>
                            <TableCell colSpan={5} className="h-64 text-center">
                                <div className="flex flex-col items-center justify-center opacity-20 grayscale">
                                    <Banknote className="h-16 w-16 mb-4" />
                                    <p className="font-black uppercase text-xs tracking-widest">No movements in this window</p>
                                </div>
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
                {transactionsWithBalance.length > 0 && (
                    <TableFooter className="bg-slate-900 text-white">
                        <TableRow className="border-none font-bold text-base hover:bg-slate-900">
                            <TableCell colSpan={2} className="pl-10 py-8 font-black uppercase text-[10px] tracking-[0.2em] text-white/50 text-right">Closing Position</TableCell>
                            <TableCell className="text-right text-green-400 font-black">{currencyFormatter.format(totalCredits)}</TableCell>
                            <TableCell className="text-right text-red-400 font-black">{currencyFormatter.format(totalDebits)}</TableCell>
                            <TableCell className="text-right pr-10 text-2xl font-black text-white">{currencyFormatter.format(closingBalance)}</TableCell>
                        </TableRow>
                    </TableFooter>
                )}
            </Table>
        </CardContent>
      </Card>
      
      <div className="flex justify-center no-print">
        <Button variant="ghost" className="rounded-xl font-bold gap-2 text-muted-foreground" asChild>
            <Link href="/dashboard/my-bank-details">
                <ChevronLeft className="h-4 w-4" />
                Return to Account Registry
            </Link>
        </Button>
      </div>
    </div>
  );
}
