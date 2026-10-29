'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Party } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Loader2, Printer } from 'lucide-react';
import { format } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { exportLiveReportWithDesigner } from '@/lib/report-designer/live-report-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import { useSearchParams } from 'next/navigation';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function AdvanceSummaryContent() {
    const { parties,
  currentUser,
  currentUserProfile,
} = useData();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const header = searchParams.get('header') || 'Budget & Grant Summary';

    const budgetSummaries = React.useMemo(() => {
        if (!currentUser || !parties) return [];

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
    
    const totals = React.useMemo(() => {
        return budgetSummaries.reduce((acc, summary) => {
            acc.totalBudget += summary.totalBudget;
            acc.utilizedBudget += summary.utilizedBudget;
            acc.balance += summary.balance;
            return acc;
        }, { totalBudget: 0, utilizedBudget: 0, balance: 0 });
    }, [budgetSummaries]);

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
        const foot = [[
            'Grand Total',
            currencyFormatter.format(totals.totalBudget),
            currencyFormatter.format(totals.utilizedBudget),
            currencyFormatter.format(totals.balance)
        ]];

        (doc as any).autoTable({
            head: head,
            body: body,
            foot: foot,
            startY: 60,
            theme: 'grid',
            styles: { fontSize: 10, cellPadding: 5 },
            footStyles: { fontStyle: 'bold', fillColor: [230, 230, 230], textColor: [0,0,0] },
        });

        await generateSecurePdf(firestore, doc, 'Document Export', currentUser?.uid || 'Unknown', currentUserProfile?.branchId || 'Unknown', { approvalStatus: 'Draft' });
        doc.save(`budget-summary-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    const exportBudgetWithDesigner = async (exportFormat: 'pdf' | 'excel') => {
        try {
            const rows = budgetSummaries.map((summary) => ({
                budgetHead: summary.name,
                allocated: summary.totalBudget,
                spent: summary.utilizedBudget,
                balance: summary.balance,
            }));
            await exportLiveReportWithDesigner({
                reportId: 'budget_line_summary',
                title: 'Budget Line Summary',
                moduleId: 'budget_management',
                rows,
                format: exportFormat,
                branchId: currentUserProfile?.branchId || 'global',
                filename: 'budget-line-summary',
            });
            toast({ title: 'Customized export ready', description: 'Live budget and grant rows exported using the saved Report Designer template.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Export failed', description: error instanceof Error ? error.message : 'Could not export the customized report.' });
        }
    };

    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Budget & Grant Summary</h1>
                <div className="flex items-center gap-3">
                    <Button variant="outline" onClick={() => window.print()} disabled={budgetSummaries.length === 0} className="border-sky-300 text-sky-700 hover:bg-sky-50 shadow-sm font-bold">
                        <Printer className="mr-2 h-4 w-4 text-sky-600" /> Print Report
                    </Button>
                    <Button variant="outline" onClick={() => void exportBudgetWithDesigner('excel')} disabled={budgetSummaries.length === 0}>Designer Excel</Button>
                    <Button variant="outline" onClick={() => void exportBudgetWithDesigner('pdf')} disabled={budgetSummaries.length === 0}>Designer PDF</Button>
                    <Button onClick={handleDownload} disabled={budgetSummaries.length === 0}>
                        <Download className="mr-2 h-4 w-4" /> Download PDF (Legal)
                    </Button>
                </div>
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
                                    <TableCell colSpan={4} className="h-24 text-center">
                                        No budget heads or grants found.
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                        {budgetSummaries.length > 0 && (
                            <TableFooter>
                                <TableRow className="font-bold bg-muted/50 text-base">
                                    <TableCell>Grand Total</TableCell>
                                    <TableCell className="text-right">{currencyFormatter.format(totals.totalBudget)}</TableCell>
                                    <TableCell className="text-right text-red-600">{currencyFormatter.format(totals.utilizedBudget)}</TableCell>
                                    <TableCell className={`text-right font-semibold ${totals.balance >= 0 ? 'text-green-600' : 'text-destructive'}`}>{currencyFormatter.format(totals.balance)}</TableCell>
                                </TableRow>
                            </TableFooter>
                        )}
                   </Table>
                </CardContent>
            </Card>
        </div>
    );
}

export default function AdvanceSummaryReportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary opacity-20" />
        </div>
    }>
      <AdvanceSummaryContent />
    </Suspense>
  )
}
