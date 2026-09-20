'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Loader2 } from 'lucide-react';
import { format } from 'date-fns';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import { useSearchParams } from 'next/navigation';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function PendingPaymentsContent() {
    const { expenses, getEntityName, getUserName, ,
  currentUser,
  currentUserProfile,
} = useData();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const header = searchParams.get('header') || 'Pending Payments Report';

    const pendingExpenses = React.useMemo(() => {
        if (!currentUser) return [];
        let filtered = (expenses || []).filter(e => e.paymentMode === 'To be Paid' && e.userId === currentUser.uid);
        return filtered.sort((a, b) => new Date(a.date).getTime() - new Date(a.date).getTime());
    }, [expenses, currentUser]);

    const handleDownload = async () => {
        if (pendingExpenses.length === 0) {
            toast({ variant: 'destructive', title: 'No Data', description: 'There are no pending payments to report.' });
            return;
        }

        const doc = new jsPDF();
        doc.setFontSize(14);
        doc.text(header, doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 14, 22);

        const head = [
            ['Date', 'Created By', 'Expense For', 'Description', 'Amount']
        ];

        const body = pendingExpenses.map(exp => [
            format(new Date(exp.date), 'dd-MM-yyyy'),
            getUserName(exp.userId),
            getEntityName(exp.partyId),
            exp.description,
            currencyFormatter.format(exp.amount)
        ]);

        (doc as any).autoTable({
            head: head,
            body: body,
            startY: 30,
            theme: 'grid',
        });

        await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save(`pending-payments-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    return (
        <div className="space-y-8 text-slate-900">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Pending Payments</h1>
                 <Button onClick={handleDownload} disabled={pendingExpenses.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Download PDF
                </Button>
            </div>
            
            <Card>
                <CardHeader>
                    <CardTitle>Unpaid Expenses</CardTitle>
                    <CardDescription>A list of all recorded expenses that are awaiting payment.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>Created By</TableHead>
                                <TableHead>Expense For</TableHead>
                                <TableHead>Description</TableHead>
                                <TableHead className="text-right">Amount</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {pendingExpenses.length > 0 ? (
                                pendingExpenses.map(exp => (
                                    <TableRow key={exp.id}>
                                        <TableCell>{format(new Date(exp.date), 'dd MMM, yyyy')}</TableCell>
                                        <TableCell>{getUserName(exp.userId)}</TableCell>
                                        <TableCell>{getEntityName(exp.partyId)}</TableCell>
                                        <TableCell>{exp.description}</TableCell>
                                        <TableCell className="text-right font-semibold">{currencyFormatter.format(exp.amount)}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">
                                        No pending payments found.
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

export default function PendingPaymentsReportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Scanning Registry...</p>
            </div>
        </div>
    }>
      <PendingPaymentsContent />
    </Suspense>
  )
}
