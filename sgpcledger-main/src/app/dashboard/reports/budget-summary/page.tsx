'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Party } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Loader2 } from 'lucide-react';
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

interface BudgetSummary {
    id: string;
    name: string;
    totalBudget: number;
    utilizedBudget: number;
    balance: number;
}

function BudgetSummaryContent() {
    const { parties, ,
  currentUser,
  currentUserProfile,
} = useData();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const header = searchParams.get('header') || 'Budget & Grant Summary';

    const budgetSummaries = React.useMemo(() => {
        if (!currentUser) return [];

        return parties
            .filter(p => (p.type === 'Budget Head' || p.type === 'Grant') && p.userId === currentUser.uid)
            .map(p => ({
                id: p.id,
                name: p.name,
                totalBudget: p.preapprovedAmount || 0,
                utilizedBudget: p.utilizedAmount || 0,
                balance: (p.preapprovedAmount || 0) - (p.utilizedAmount || 0),
            }))
            .sort((a,b) => a.name.localeCompare(b.name));
    }, [parties, currentUser]);

    const handleDownload = async () => {
        if (budgetSummaries.length === 0) {
            toast({ variant: 'destructive', title: 'No Data', description: 'No budgets or grants available to generate a summary.' });
            return;
        }

        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'legal' });
        doc.setFontSize(14);
        doc.text(header, doc.internal.pageSize.getWidth() / 2, 30, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 40, 50);

        const head = [['Budget/Grant Name', 'Total Allotment', 'Utilized Amount', 'Balance']];
        const body = budgetSummaries.map(s => [
            s.name,
            currencyFormatter.format(s.totalBudget),
            currencyFormatter.format(s.utilizedBudget),
            currencyFormatter.format(s.balance)
        ]);

        (doc as any).autoTable({
            head: head,
            body: body,
            startY: 60,
            theme: 'grid',
            styles: { fontSize: 10, cellPadding: 5 },
            headStyles: { fontStyle: 'bold', fillColor: [230, 230, 230], textColor: [0, 0, 0] }
        });

        await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save(`budget-summary-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    return (
        <div className="space-y-8 text-slate-900">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Budget & Grant Summary</h1>
                <Button onClick={handleDownload} disabled={budgetSummaries.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Download PDF (Legal)
                </Button>
            </div>
            
            <Card>
                <CardHeader>
                    <CardTitle>Budget Overview</CardTitle>
                    <CardDescription>A summary of total, utilized, and balance amounts for all your budget heads and grants.</CardDescription>
                </CardHeader>
                <CardContent>
                   <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Budget/Grant Name</TableHead>
                                <TableHead className="text-right">Total Allotment</TableHead>
                                <TableHead className="text-right">Utilized Amount</TableHead>
                                <TableHead className="text-right">Balance</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {budgetSummaries.length > 0 ? (
                                budgetSummaries.map(s => (
                                    <TableRow key={s.id}>
                                        <TableCell className="font-medium">{s.name}</TableCell>
                                        <TableCell className="text-right">{currencyFormatter.format(s.totalBudget)}</TableCell>
                                        <TableCell className="text-right text-red-600">{currencyFormatter.format(s.utilizedBudget)}</TableCell>
                                        <TableCell className={`text-right font-semibold ${s.balance >= 0 ? 'text-green-600' : 'text-destructive'}`}>{currencyFormatter.format(s.balance)}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={4} className="h-64 text-center text-muted-foreground italic">
                                        No budget heads or grants identified.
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

export default function BudgetSummaryReportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Syncing Grant Portfolio...</p>
            </div>
        </div>
    }>
      <BudgetSummaryContent />
    </Suspense>
  )
}
