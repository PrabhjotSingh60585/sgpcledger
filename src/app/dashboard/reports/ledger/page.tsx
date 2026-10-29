'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import type { Party, Advance, Expense } from '@/lib/types';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Loader2, Printer, Download, FileSpreadsheet } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { resolveAuthenticatedBranchName, useReportContext } from '@/lib/reporting';
import { exportLiveReportWithDesigner } from '@/lib/report-designer/live-report-export';
import type { UniversalReportPayload, ReportColumn, ReportKpi, ExcelSheetDefinition } from '@/lib/reporting';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

type LedgerTransaction = (Advance | Expense) & {
    type: 'advance' | 'expense';
    runningBalance: number;
};

const LedgerRow = ({ transaction, getEntityName }: { transaction: LedgerTransaction, getEntityName: (id: string) => string }) => {
    const isAdvance = transaction.type === 'advance';
    const amount = isAdvance ? (transaction as Advance).approvedAmount || transaction.amount : transaction.amount;
    const description = isAdvance ? `${(transaction as Advance).type === 'manual_credit' ? 'Manual Credit' : 'Advance/Budget'}: ${(transaction as Advance).budget}` : transaction.description;

    return (
        <TableRow>
            <TableCell>{format(new Date(transaction.date), 'dd MMM, yyyy')}</TableCell>
            <TableCell>{description}</TableCell>
            <TableCell className='text-right text-green-600'>{isAdvance ? currencyFormatter.format(amount) : '-'}</TableCell>
            <TableCell className='text-right text-red-600'>{isAdvance ? '-' : currencyFormatter.format(amount)}</TableCell>
            <TableCell className='text-right font-medium'>{currencyFormatter.format(transaction.runningBalance)}</TableCell>
        </TableRow>
    )
}

function LedgerReportContent() {
  const { toast } = useToast();
  const { exportPdf, exportExcel } = useReportContext();
  const { parties, advances, expenses, currentUser, currentUserProfile, currentBranchId, branches, getEntityName } = useData();

  const partyLedgers = React.useMemo(() => {
    if (!currentUser) return [];

    let userParties = parties.filter(p => p.type !== 'Budget Head' && p.userId === currentUser.uid);

    // Ensure the current user is in the list to show their own ledger
    if (!userParties.some(p => p.id === currentUser.uid)) {
        userParties.push({ id: currentUser.uid, name: currentUser.displayName || currentUser.email || 'Current User', type: 'Staff', userId: currentUser.uid, branchId: currentUser.uid } as any);
    }
    
    return userParties.map(party => {
      const partyAdvances = (advances || []).filter(a => (a.partyId === party.id || a.userId === party.id) && a.status === 'Approved');
      
      const partyExpenses = (expenses || []).filter(e => {
        if (e.userId !== currentUser.uid) return false;
        if (e.partyId === party.id) return true;
        // Also include expenses that adjusted advances given to this user/party
        return e.adjustments.some(adj => partyAdvances.some(adv => adv.id === adj.advanceId));
      });

      const totalAdvance = partyAdvances.reduce((sum, a) => sum + (a.approvedAmount || a.amount), 0);
      const totalUtilized = partyExpenses.reduce((sum, e) => sum + e.amount, 0);

      let runningBalance = 0;
      const transactions: LedgerTransaction[] = [
        ...partyAdvances.map(a => ({ ...a, type: 'advance' as const })),
        ...partyExpenses.map(e => ({ ...e, type: 'expense' as const })),
      ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
       .map(tx => {
            if (tx.type === 'advance') {
                runningBalance += (tx as Advance).approvedAmount || tx.amount;
            } else {
                // For expenses, the debit is the total adjusted amount for this party's advances
                const adjustmentForThisParty = tx.adjustments
                    .filter(adj => partyAdvances.some(adv => adv.id === adj.advanceId))
                    .reduce((sum, adj) => sum + adj.amount, 0);
                
                // If no specific adjustment, consider the full amount if party matches
                const debitAmount = adjustmentForThisParty > 0 ? adjustmentForThisParty : (tx.partyId === party.id ? tx.amount : 0);
                runningBalance -= debitAmount;
            }
            return { ...tx, runningBalance };
       });
       
       const finalBalance = totalAdvance - totalUtilized;

      return {
        party,
        totalAdvance,
        totalUtilized,
        balance: finalBalance,
        transactions,
      };
    }).filter(l => l.totalAdvance > 0 || l.totalUtilized > 0);
  }, [parties, advances, expenses, currentUser]);

  const resolvedBranch = React.useMemo(() => {
    return resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId);
  }, [currentUserProfile, branches, currentBranchId]);

  const resolvedBranchName = resolvedBranch.name;

  const handleExportExcel = () => {
    try {
      const summaryColumns: ReportColumn[] = [
        { id: 'partyName', header: 'Party / Staff Name', align: 'left' },
        { id: 'type', header: 'Entity Type', align: 'left' },
        { id: 'advance', header: 'Total Advance (Credit) (INR)', align: 'right', type: 'currency' },
        { id: 'utilized', header: 'Total Utilized (Debit) (INR)', align: 'right', type: 'currency' },
        { id: 'balance', header: 'Closing Balance (INR)', align: 'right', type: 'currency' },
      ];

      const summaryRows = partyLedgers.map(l => [
        l.party.id === currentUser?.uid ? (currentUser.displayName || 'My Ledger') : getEntityName(l.party.id),
        l.party.type,
        l.totalAdvance,
        l.totalUtilized,
        l.balance,
      ]);

      const totalAdvance = partyLedgers.reduce((s, l) => s + l.totalAdvance, 0);
      const totalUtilized = partyLedgers.reduce((s, l) => s + l.totalUtilized, 0);
      const totalBalance = partyLedgers.reduce((s, l) => s + l.balance, 0);

      const detailColumns: ReportColumn[] = [
        { id: 'date', header: 'Date', align: 'center', type: 'date' },
        { id: 'partyName', header: 'Associated Party', align: 'left' },
        { id: 'description', header: 'Particulars / Description', align: 'left' },
        { id: 'type', header: 'Tx Type', align: 'center' },
        { id: 'advance', header: 'Advance (Credit) (INR)', align: 'right', type: 'currency' },
        { id: 'expense', header: 'Expense (Debit) (INR)', align: 'right', type: 'currency' },
        { id: 'balance', header: 'Running Balance (INR)', align: 'right', type: 'currency' },
      ];

      const detailRows: any[][] = [];
      partyLedgers.forEach(l => {
        const partyTitle = l.party.id === currentUser?.uid ? (currentUser.displayName || 'My Ledger') : getEntityName(l.party.id);
        l.transactions.forEach(t => {
          const isAdv = t.type === 'advance';
          const amt = isAdv ? (t as Advance).approvedAmount || t.amount : t.amount;
          const desc = isAdv ? `${(t as Advance).type === 'manual_credit' ? 'Manual Credit' : 'Advance/Budget'}: ${(t as Advance).budget}` : t.description;
          detailRows.push([
            format(new Date(t.date), 'yyyy-MM-dd'),
            partyTitle,
            desc,
            isAdv ? 'ADVANCE' : 'EXPENSE',
            isAdv ? amt : 0,
            isAdv ? 0 : amt,
            t.runningBalance,
          ]);
        });
      });

      const additionalSheets: ExcelSheetDefinition[] = [
        {
          name: 'Itemized_Transactions',
          title: 'PARTY TRANSACTION REGISTER',
          subtitle: `Branch: ${resolvedBranchName} | Verified Ledger Entries`,
          columns: detailColumns,
          rows: detailRows,
          freezeHeader: true,
          enableFilters: true,
        },
      ];

      const kpis: ReportKpi[] = [
        { label: 'Active Parties', value: partyLedgers.length, color: 'blue' },
        { label: 'Total Advances', value: totalAdvance, color: 'blue', rawNumber: totalAdvance },
        { label: 'Total Utilized', value: totalUtilized, color: 'emerald', rawNumber: totalUtilized },
        { label: 'Net Balance', value: totalBalance, color: totalBalance >= 0 ? 'amber' : 'rose', rawNumber: totalBalance },
      ];

      const payload: UniversalReportPayload = {
        metadata: {
          title: 'PARTY-WISE LEDGER SUMMARY & AUDIT REGISTER',
          subtitle: 'Institutional Advance Disbursal & Expenditure Adjustment Ledger',
          category: 'Party & Vendor Accounting',
          branchName: resolvedBranchName,
          generatedDate: new Date().toLocaleDateString('en-IN'),
          includeQrCode: true,
          qrPayload: `https://sgpc-ledger.web.app/verify?type=PARTY_LEDGER&branch=${encodeURIComponent(resolvedBranchName)}&parties=${partyLedgers.length}&adv=${totalAdvance}&exp=${totalUtilized}`,
          kpis,
          signatories: [
            { title: 'Prepared by: Bursar / Cashier', designation: 'General Accounts' },
            { title: 'Checked by: Superintendent', designation: 'Audit Directorate' },
            { title: 'Approved by: Principal / Director', designation: 'Head of Institution' },
          ],
        },
        tableData: {
          columns: summaryColumns,
          rows: summaryRows,
          totalsRow: ['GRAND TOTAL', '', totalAdvance, totalUtilized, totalBalance],
        },
        filename: `Party_Ledger_Summary_${format(new Date(), 'yyyyMMdd')}`,
        orientation: 'portrait',
        additionalSheets,
      };

      await exportExcel(payload);
      toast({ title: 'Excel Downloaded', description: 'Party-wise ledger exported to formatted Excel.' });
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message || 'Could not export Excel.', variant: 'destructive' });
    }
  };

  const handleExportPdf = async () => {
    try {
      const summaryColumns: ReportColumn[] = [
        { id: 'partyName', header: 'Party / Staff Name', align: 'left', width: 45 },
        { id: 'type', header: 'Type', align: 'left', width: 20 },
        { id: 'advance', header: 'Advance (Credit)', align: 'right', type: 'currency', width: 28 },
        { id: 'utilized', header: 'Utilized (Debit)', align: 'right', type: 'currency', width: 28 },
        { id: 'balance', header: 'Closing Balance', align: 'right', type: 'currency', width: 28 },
      ];

      const summaryRows = partyLedgers.map(l => [
        l.party.id === currentUser?.uid ? (currentUser.displayName || 'My Ledger') : getEntityName(l.party.id),
        l.party.type,
        l.totalAdvance,
        l.totalUtilized,
        l.balance,
      ]);

      const totalAdvance = partyLedgers.reduce((s, l) => s + l.totalAdvance, 0);
      const totalUtilized = partyLedgers.reduce((s, l) => s + l.totalUtilized, 0);
      const totalBalance = partyLedgers.reduce((s, l) => s + l.balance, 0);

      const kpis: ReportKpi[] = [
        { label: 'Active Parties', value: partyLedgers.length, color: 'blue' },
        { label: 'Total Advances', value: totalAdvance, color: 'blue', rawNumber: totalAdvance },
        { label: 'Total Utilized', value: totalUtilized, color: 'emerald', rawNumber: totalUtilized },
        { label: 'Net Balance', value: totalBalance, color: totalBalance >= 0 ? 'amber' : 'rose', rawNumber: totalBalance },
      ];

      const payload: UniversalReportPayload = {
        metadata: {
          title: 'PARTY-WISE LEDGER SUMMARY & AUDIT REGISTER',
          subtitle: 'Institutional Advance Disbursal & Expenditure Adjustment Ledger',
          category: 'Party & Vendor Accounting',
          branchName: resolvedBranchName,
          generatedDate: new Date().toLocaleDateString('en-IN'),
          includeQrCode: true,
          qrPayload: `https://sgpc-ledger.web.app/verify?type=PARTY_LEDGER&branch=${encodeURIComponent(resolvedBranchName)}&parties=${partyLedgers.length}&adv=${totalAdvance}&exp=${totalUtilized}`,
          kpis,
          signatories: [
            { title: 'Prepared by: Bursar / Cashier', designation: 'General Accounts' },
            { title: 'Checked by: Superintendent', designation: 'Audit Directorate' },
            { title: 'Approved by: Principal / Director', designation: 'Head of Institution' },
          ],
        },
        tableData: {
          columns: summaryColumns,
          rows: summaryRows,
          totalsRow: ['GRAND TOTAL', '', totalAdvance, totalUtilized, totalBalance],
        },
        filename: `Party_Ledger_Summary_${format(new Date(), 'yyyyMMdd')}`,
        orientation: 'portrait',
      };

      await exportPdf(payload);
      toast({ title: 'PDF Downloaded', description: 'Party-wise ledger exported to official PDF.' });
    } catch (err: any) {
      toast({ title: 'Export Failed', description: err.message || 'Could not export PDF.', variant: 'destructive' });
    }
  };

  const exportLedgerWithDesigner = async (exportFormat: 'pdf' | 'excel') => {
    try {
      const rows = partyLedgers.map((ledger) => ({
        partyName: ledger.party.id === currentUser?.uid ? (currentUser.displayName || 'My Ledger') : getEntityName(ledger.party.id),
        type: ledger.party.type || '',
        advance: ledger.totalAdvance,
        utilized: ledger.totalUtilized,
        balance: ledger.balance,
      }));
      await exportLiveReportWithDesigner({
        reportId: 'party_advance_expense_ledger',
        title: 'Party Advance & Expense Ledger',
        moduleId: 'accounting',
        rows,
        format: exportFormat,
        branchId: currentBranchId || 'global',
        branchName: resolvedBranchName,
        filename: 'party-advance-expense-ledger',
      });
      toast({ title: 'Customized export ready', description: 'Live ledger records exported using the saved Report Designer template.' });
    } catch (error) {
      toast({ variant: 'destructive', title: 'Export failed', description: error instanceof Error ? error.message : 'Could not export the customized report.' });
    }
  };

  return (
    <div className="space-y-8 text-slate-900">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
            Party-wise Ledger Report
          </h1>
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest mt-1">
            ਪਾਰਟੀ-ਵਾਰ ਖਾਤਾ ਵਹੀ • Vendor & Advance Disbursal Ledger
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={() => void exportLedgerWithDesigner('excel')} className="h-10 px-3 rounded-xl text-xs">Designer Excel</Button>
          <Button variant="outline" size="sm" onClick={() => void exportLedgerWithDesigner('pdf')} className="h-10 px-3 rounded-xl text-xs">Designer PDF</Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            className="h-10 px-4 rounded-xl font-bold text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 mr-2 text-emerald-600" /> Export Excel
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportPdf}
            className="h-10 px-4 rounded-xl font-bold text-xs uppercase tracking-wider border-slate-300 hover:bg-slate-100 shadow-sm"
          >
            <Download className="h-3.5 w-3.5 mr-2 text-rose-600" /> Export PDF
          </Button>
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => window.print()}
            className="h-10 px-4 rounded-xl font-bold text-xs uppercase tracking-wider border-sky-300 text-sky-700 hover:bg-sky-50 shadow-sm"
            title="Print Ledger Report"
          >
            <Printer className="mr-2 h-3.5 w-3.5 text-sky-600" /> Print
          </Button>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Ledger Summary</CardTitle>
          <CardDescription>A detailed breakdown of advances and expenses for each of your associated parties.</CardDescription>
        </CardHeader>
        <CardContent>
          <Accordion type="multiple" className="w-full">
            {partyLedgers.map(ledger => (
              <AccordionItem value={ledger.party.id} key={ledger.party.id}>
                <AccordionTrigger>
                  <div className='flex w-full flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between pr-4'>
                    <div className='text-left'>
                        <p className='font-semibold'>{ledger.party.id === currentUser?.uid ? (currentUser.displayName || 'My Ledger') : getEntityName(ledger.party.id)}</p>
                        <p className='text-sm text-muted-foreground'>{ledger.party.type}</p>
                    </div>
                    <div className='flex w-full sm:w-auto items-center justify-between sm:justify-end gap-4 text-right'>
                        <div>
                            <p className='text-xs text-muted-foreground'>Total Advance</p>
                            <p className='font-semibold text-green-600'>{currencyFormatter.format(ledger.totalAdvance)}</p>
                        </div>
                        <div>
                            <p className='text-xs text-muted-foreground'>Total Utilized</p>
                            <p className='font-semibold text-red-600'>{currencyFormatter.format(ledger.totalUtilized)}</p>
                        </div>
                         <div>
                            <p className='text-xs text-muted-foreground'>Balance</p>
                            <p className={`font-semibold ${ledger.balance >= 0 ? 'text-amber-600' : 'text-destructive'}`}>{currencyFormatter.format(ledger.balance)}</p>
                        </div>
                    </div>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <div className='p-4 bg-muted/50 rounded-lg'>
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Description</TableHead>
                                <TableHead className='text-right'>Advance (Credit)</TableHead>
                                <TableHead className='text-right'>Expense (Debit)</TableHead>
                                <TableHead className='text-right'>Balance</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {ledger.transactions.length > 0 ? (
                                <>
                                    {ledger.transactions.map((tx, index) => (
                                        <LedgerRow key={index} transaction={tx} getEntityName={getEntityName} />
                                    ))}
                                    <TableRow className='font-bold text-base bg-muted/90'>
                                        <TableCell colSpan={4} className='text-right'>Closing Balance</TableCell>
                                        <TableCell className='text-right'>{currencyFormatter.format(ledger.balance)}</TableCell>
                                    </TableRow>
                                </>
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                                        No transactions for this period.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                     </Table>
                  </div>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </CardContent>
      </Card>
    </div>
  );
}

export default function LedgerReportPage() {



  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Syncing Audit Journal...</p>
            </div>
        </div>
    }>
      <LedgerReportContent />
    </Suspense>
  )
}
