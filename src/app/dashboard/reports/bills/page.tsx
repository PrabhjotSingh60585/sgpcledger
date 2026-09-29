'use client';

import * as React from 'react';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { type Bill } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Download, Loader2 } from 'lucide-react';
import Image from 'next/image';
import { useToast } from '@/hooks/use-toast';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

function BillsReportContent() {
    const { bills,
  currentUser,
  currentUserProfile,
  expenses,
} = useData();
    const { toast } = useToast();

    const getExpenseDescription = (expenseId: string) => {
        const expense = expenses.find(e => e.id === expenseId);
        return expense?.description || 'N/A';
    };

    const handleDownloadAllPdf = async () => {
        if (!bills || bills.length === 0) {
            toast({ variant: 'destructive', title: 'No bills to download' });
            return;
        }

        const doc = new jsPDF();
        doc.text('All Bills Report', 14, 16);
        doc.setFontSize(10);
        
        for (let i = 0; i < bills.length; i++) {
            if (i > 0) doc.addPage();
            const bill = bills[i];
            const expenseDesc = getExpenseDescription(bill.expenseId);
            doc.text(`Expense: ${expenseDesc} | Status: ${bill.status}`, 14, 22);
            try {
                const img = new window.Image();
                img.src = bill.url;
                await new Promise(resolve => { img.onload = resolve; });

                const pageWidth = doc.internal.pageSize.getWidth() - 28;
                const pageHeight = doc.internal.pageSize.getHeight() - 40;
                const imgWidth = img.width;
                const imgHeight = img.height;

                const ratio = Math.min(pageWidth / imgWidth, pageHeight / imgHeight);

                const newWidth = imgWidth * ratio;
                const newHeight = imgHeight * ratio;
                const x = (doc.internal.pageSize.getWidth() - newWidth) / 2;
                const y = 30;

                doc.addImage(bill.url, bill.fileType.split('/')[1].toUpperCase(), x, y, newWidth, newHeight);
            } catch (e) {
                console.error("Error adding image to PDF", e);
                doc.text(`Could not load image for bill related to expense: ${expenseDesc}`, 14, 30);
            }
        }
        
        await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save(`all-bills-report.pdf`);
    };
    
    const sortedBills = React.useMemo(() => {
        if (!bills) return [];
        return [...bills].sort((a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime());
    }, [bills]);

    return (
        <div className="space-y-8 text-slate-900">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
                    Bill Report
                </h1>
                <Button onClick={handleDownloadAllPdf} disabled={!sortedBills || sortedBills.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Download All as PDF
                </Button>
            </div>
            
            <Card>
                <CardHeader>
                    <CardTitle>All Uploaded Bills</CardTitle>
                    <CardDescription>A list of all bills uploaded for expenses.</CardDescription>
                </CardHeader>
                <CardContent>
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Bill</TableHead>
                                <TableHead>Expense Description</TableHead>
                                <TableHead>Upload Date</TableHead>
                                <TableHead>Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {sortedBills.length > 0 ? (
                                sortedBills.map(bill => (
                                    <TableRow key={bill.id}>
                                        <TableCell>
                                            <a href={bill.url} target="_blank" rel="noopener noreferrer">
                                                <Image src={bill.url} alt={`Bill for ${getExpenseDescription(bill.expenseId)}`} width={64} height={64} className="rounded-md object-cover aspect-square" />
                                            </a>
                                        </TableCell>
                                        <TableCell>{getExpenseDescription(bill.expenseId)}</TableCell>
                                        <TableCell>{format(new Date(bill.uploadDate), 'dd MMM, yyyy')}</TableCell>
                                        <TableCell>
                                            <Badge variant={bill.status === 'Passed' ? 'default' : bill.status === 'Rejected' ? 'destructive' : 'secondary'}>
                                                {bill.status}
                                            </Badge>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={4} className="h-24 text-center">
                                        No bills have been uploaded yet.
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

export default function BillReportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Syncing Evidence Archive...</p>
            </div>
        </div>
    }>
      <BillsReportContent />
    </Suspense>
  )
}
