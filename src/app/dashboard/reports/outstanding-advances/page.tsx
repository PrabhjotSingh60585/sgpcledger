'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Advance } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Loader2, Printer } from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import { useSearchParams } from 'next/navigation';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function OutstandingAdvancesContent() {
    const { advances, getUserName, currentUser,
  currentUserProfile,
  parties,
} = useData();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const header = searchParams.get('header') || 'Outstanding Advances Report';

    const outstandingAdvances = React.useMemo(() => {
        if (!currentUser) return [];
        const filteredAdvances = (advances || []).filter(a => a.userId === currentUser.uid);

        return filteredAdvances
            .filter(a => a.status === 'Approved' && ((a.approvedAmount || a.amount) - a.adjustedAmount > 0))
            .map(a => ({...a, balance: (a.approvedAmount || a.amount) - a.adjustedAmount }))
            .sort((a,b) => new Date(a.date).getTime() - new Date(a.date).getTime());
    }, [advances, currentUser]);

    const getBudgetHeadBalance = (budgetHeadId?: string) => {
        if (!budgetHeadId) return null;
        const head = parties.find(p => p.id === budgetHeadId);
        if (!head) return null;
        return (head.preapprovedAmount || 0) - (head.utilizedAmount || 0);
    }

    const handleDownload = async () => {
        if (outstandingAdvances.length === 0) {
            toast({ variant: 'destructive', title: 'No Data', description: 'There are no outstanding advances to report.' });
            return;
        }

        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'legal' });
        doc.setFontSize(14);
        doc.text(header, doc.internal.pageSize.getWidth() / 2, 30, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 40, 50);

        const head = [
            ['Date', 'User/Party', 'Purpose/Budget (Head Balance)', 'Approved Amount', 'Adjusted Amount', 'Balance']
        ];

        const body = outstandingAdvances.map(adv => {
            const budgetHeadBalance = getBudgetHeadBalance(adv.budgetHeadId);
            let purposeCell = adv.budget;
            if (budgetHeadBalance !== null) {
                purposeCell += `\n(Bal: ${currencyFormatter.format(budgetHeadBalance)})`;
            }

            return [
                format(new Date(adv.date), 'dd-MM-yyyy'),
                getUserName(adv.userId),
                purposeCell,
                currencyFormatter.format(adv.approvedAmount || adv.amount),
                currencyFormatter.format(adv.adjustedAmount),
                currencyFormatter.format(adv.balance),
            ]
        });

        (doc as any).autoTable({
            head: head,
            body: body,
            startY: 60,
            theme: 'grid',
            styles: { fontSize: 9, cellPadding: 5 },
            headStyles: { fontStyle: 'bold', fillColor: [230, 230, 230], textColor: [0, 0, 0] }
        });

        await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save(`outstanding-advances-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    return (
        <div className="space-y-8 text-slate-900">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Outstanding Advances</h1>
                <div className="flex items-center gap-3">
                    <Button variant="outline" onClick={() => window.print()} disabled={outstandingAdvances.length === 0} className="border-sky-300 text-sky-700 hover:bg-sky-50 shadow-sm font-bold">
                        <Printer className="mr-2 h-4 w-4 text-sky-600" /> Print Report
                    </Button>
                    <Button onClick={handleDownload} disabled={outstandingAdvances.length === 0}>
                        <Download className="mr-2 h-4 w-4" /> Download PDF (Legal)
                    </Button>
                </div>
            </div>
            
            <Card>
                <CardHeader>
                    <CardTitle>Report</CardTitle>
                    <CardDescription>A list of all advances with a pending balance.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>User</TableHead>
                                <TableHead>Purpose/Budget</TableHead>
                                <TableHead className="text-right">Approved</TableHead>
                                <TableHead className="text-right">Adjusted</TableHead>
                                <TableHead className="text-right">Balance</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {outstandingAdvances.length > 0 ? (
                                outstandingAdvances.map(adv => {
                                    const budgetHeadBalance = getBudgetHeadBalance(adv.budgetHeadId);
                                    return (
                                        <TableRow key={adv.id}>
                                            <TableCell>{format(new Date(adv.date), 'dd MMM, yyyy')}</TableCell>
                                            <TableCell>{getUserName(adv.userId)}</TableCell>
                                            <TableCell>
                                                <p className='font-bold'>{adv.budget}</p>
                                                {budgetHeadBalance !== null && (
                                                    <p className='text-[10px] uppercase font-black text-muted-foreground'>
                                                        Head Bal: {currencyFormatter.format(budgetHeadBalance)}
                                                    </p>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right">{currencyFormatter.format(adv.approvedAmount || adv.amount)}</TableCell>
                                            <TableCell className="text-right">{currencyFormatter.format(adv.adjustedAmount)}</TableCell>
                                            <TableCell className="text-right font-black text-amber-600">{currencyFormatter.format(adv.balance)}</TableCell>
                                        </TableRow>
                                    )
                                })
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={6} className="h-64 text-center text-muted-foreground italic">
                                        No outstanding advances found.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}

export default function OutstandingAdvancesReportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Syncing Defaulters...</p>
            </div>
        </div>
    }>
      <OutstandingAdvancesContent />
    </Suspense>
  )
}
