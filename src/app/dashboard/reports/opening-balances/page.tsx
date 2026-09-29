'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter as SummaryFooter } from '@/components/ui/table';
import type { BankDetail, Advance } from '@/lib/types';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Download, Edit, Trash2, Loader2 } from 'lucide-react';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import { useToast } from '@/hooks/use-toast';
import { useSearchParams } from 'next/navigation';
import { EditManualCreditDialog } from '@/components/bank/edit-manual-credit-dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Badge } from '@/components/ui/badge';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
});

interface OpeningBalanceItem {
    id: string;
    date: string;
    description: string;
    type: 'Bank Opening Balance' | 'Budget Head Opening';
    amount: number;
    source: Advance; // All opening balances are now stored as Advance documents
}

function OpeningBalancesContent() {
    const { advances, currentUser, deleteManualCredit, getEntityName,
  currentUserProfile,
  bankDetails,
} = useData();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const header = searchParams.get('header') || 'Opening Balances Report';

     const { bankOpeningItems, advanceOpeningItems } = React.useMemo(() => {
        if (!currentUser || !advances) return { bankOpeningItems: [], advanceOpeningItems: [] };
        
        const userAdvances = advances.filter(adv => adv.userId === currentUser.uid && adv.type === 'manual_credit' && adv.status === 'Approved');

        const bankItems: OpeningBalanceItem[] = userAdvances
            .filter(adv => adv.budget === 'Opening Balance')
            .map(adv => {
                const bank = bankDetails.find(b => b.id === adv.bankAccountId);
                return {
                    id: adv.id,
                    date: adv.date,
                    description: `Opening Balance for ${bank?.bankName || 'Unknown Bank'}`,
                    type: 'Bank Opening Balance',
                    amount: adv.amount,
                    source: adv,
                }
            });

        const advanceItems: OpeningBalanceItem[] = userAdvances
             .filter(adv => adv.budget !== 'Opening Balance')
            .map(adv => ({
                id: adv.id,
                date: adv.date,
                description: adv.description || `Opening Advance for ${adv.budget}`,
                type: 'Budget Head Opening',
                amount: adv.amount,
                source: adv,
            }));

        return { bankOpeningItems: bankItems, advanceOpeningItems: advanceItems };
    }, [advances, currentUser, bankDetails]);

    const combinedOpeningBalances = React.useMemo(() => {
        return [...bankOpeningItems, ...advanceOpeningItems].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }, [bankOpeningItems, advanceOpeningItems]);
    
    const totalFromBanks = React.useMemo(() => {
        return bankOpeningItems.reduce((sum, item) => sum + item.amount, 0);
    }, [bankOpeningItems]);
    
    const totalFromAdvances = React.useMemo(() => {
        return advanceOpeningItems.reduce((sum, item) => sum + item.amount, 0);
    }, [advanceOpeningItems]);

    const grandTotalOpening = totalFromBanks + totalFromAdvances;


    const handleDelete = async (item: OpeningBalanceItem) => {
        await deleteManualCredit(item.id);
    }

    const handleDownload = async () => {
        if (combinedOpeningBalances.length === 0) {
            toast({ variant: 'destructive', title: 'No Data', description: 'No opening balances to report.' });
            return;
        }

        const doc = new jsPDF();
        doc.setFontSize(14);
        doc.text(header, doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 14, 22);
        
        doc.setFontSize(12);
        doc.text('Total Opening Balance: ' + currencyFormatter.format(grandTotalOpening), 14, 30);

        const head = [['Date', 'Description', 'Type', 'Amount']];
        const body = combinedOpeningBalances.map(item => [
            format(new Date(item.date), 'dd-MM-yyyy'),
            item.description,
            item.type,
            currencyFormatter.format(item.amount)
        ]);
        const foot = [[
            'Grand Total',
            '',
            '',
            currencyFormatter.format(grandTotalOpening)
        ]];

        (doc as any).autoTable({
            head: head,
            body: body,
            foot: foot,
            startY: 40,
            theme: 'grid',
            headStyles: { fontStyle: 'bold' },
            footStyles: { fontStyle: 'bold' },
            columnStyles: {
                3: { halign: 'right' }
            }
        });

        await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save(`opening-balances-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    return (
        <div className="space-y-8 text-slate-900">
             <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Opening Balances</h1>
                <Button onClick={handleDownload} disabled={combinedOpeningBalances.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Download PDF
                </Button>
            </div>

            <Card className="mb-8">
                <CardHeader>
                    <CardTitle>Total Opening Balance</CardTitle>
                </CardHeader>
                <CardContent className='space-y-4'>
                    <div className="grid gap-4 md:grid-cols-3">
                        <div className='p-4 border rounded-lg'>
                            <p className="text-sm text-muted-foreground">From Bank Accounts</p>
                            <div className="text-2xl font-bold">{currencyFormatter.format(totalFromBanks)}</div>
                        </div>
                         <div className='p-4 border rounded-lg'>
                            <p className="text-sm text-muted-foreground">From Opening Advances</p>
                            <div className="text-2xl font-bold">{currencyFormatter.format(totalFromAdvances)}</div>
                        </div>
                         <div className='p-4 border rounded-lg bg-muted/50'>
                            <p className="text-sm text-muted-foreground">Grand Total</p>
                            <div className="text-2xl font-bold">{currencyFormatter.format(grandTotalOpening)}</div>
                        </div>
                    </div>
                    <p className="text-sm text-muted-foreground pt-4">
                    (Sum of all bank opening balances and budget head opening advances)
                    </p>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Opening Balance Entries</CardTitle>
                    <CardDescription>This report combines opening balances from your bank accounts and manual opening advances for budget heads.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Description</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead className="text-right">Amount</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {combinedOpeningBalances.length > 0 ? (
                                combinedOpeningBalances.map(item => (
                                    <TableRow key={item.id}>
                                        <TableCell>{format(new Date(item.date), 'dd-MM-yyyy')}</TableCell>
                                        <TableCell>{item.description}</TableCell>
                                        <TableCell><Badge variant="secondary">{item.type}</Badge></TableCell>
                                        <TableCell className="text-right font-semibold">{currencyFormatter.format(item.amount)}</TableCell>
                                        <TableCell className="text-right space-x-2">
                                            <EditManualCreditDialog advance={item.source} />
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild>
                                                    <Button variant="destructive" size="icon" className="h-8 w-8">
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </AlertDialogTrigger>
                                                <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                        <AlertDialogDescription>This will permanently delete this opening advance record. This cannot be undone.</AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                        <AlertDialogAction onClick={() => handleDelete(item)}>Delete</AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">No opening balances found.</TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                         {combinedOpeningBalances.length > 0 && (
                            <SummaryFooter>
                                <TableRow className="font-bold bg-muted/50 text-lg">
                                    <TableCell colSpan={3} className="text-right">Grand Total</TableCell>
                                    <TableCell className="text-right">{currencyFormatter.format(grandTotalOpening)}</TableCell>
                                    <TableCell />
                                </TableRow>
                            </SummaryFooter>
                         )}
                    </Table>
                </CardContent>
            </Card>
        </div>
    )
}

export default function OpeningBalancesPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Syncing Opening Audit...</p>
            </div>
        </div>
    }>
      <OpeningBalancesContent />
    </Suspense>
  )
}
