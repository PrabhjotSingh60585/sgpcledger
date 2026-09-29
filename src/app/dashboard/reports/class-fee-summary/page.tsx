'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { ClassFee } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter as SummaryFooter } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Download, Loader2 } from 'lucide-react';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import { useSearchParams } from 'next/navigation';
import { format } from 'date-fns';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

function ClassFeeSummaryContent() {
  const { classFees, currentUser, studentReceipts,
  currentUserProfile,
  students,
} = useData();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const header = searchParams.get('header') || 'Class-wise Fee Summary Report';

  const userClassFees = React.useMemo(() => {
    if (!currentUser || !classFees) return [];
    return classFees.sort((a,b) => (a.srNo || 999) - (b.srNo || 999));
  }, [classFees, currentUser]);

  const summary = React.useMemo(() => {
    return userClassFees.reduce((acc, cf) => {
        const totalFee = (cf.fees || []).reduce((sum, fee) => sum + fee.amount, 0);
        const collectedFee = (studentReceipts || []).filter(r => students.find(s => s.id === r.studentId)?.classId === cf.id).reduce((sum, r) => sum + r.amount, 0);

        acc.totalStudents += cf.numberOfStudents;
        acc.totalAnnualFee += totalFee;
        acc.totalCollected += collectedFee;
        acc.totalBalance += (totalFee - collectedFee);
        return acc;
    }, { totalStudents: 0, totalAnnualFee: 0, totalCollected: 0, totalBalance: 0});
  }, [userClassFees, studentReceipts, students]);

   const handleDownload = async () => {
    if (userClassFees.length === 0) {
      toast({ variant: 'destructive', title: 'No Data', description: 'No classes available to generate a report.' });
      return;
    }

    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(header, doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
    doc.setFontSize(10);
    doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 14, 22);

    const head = [['Sr. No.', 'Class', 'Students', 'Total Annual Fee', 'Total Collected', 'Balance Remaining']];
    const body = userClassFees.map(cf => {
        const totalFee = (cf.fees || []).reduce((sum, fee) => sum + fee.amount, 0);
        const collectedFee = (studentReceipts || []).filter(r => students.find(s => s.id === r.studentId)?.classId === cf.id).reduce((sum, r) => sum + r.amount, 0);
        const balance = totalFee - collectedFee;
        return [
            cf.srNo || 'N/A',
            `${cf.name} - ${cf.section}`,
            cf.numberOfStudents,
            currencyFormatter.format(totalFee),
            currencyFormatter.format(collectedFee),
            currencyFormatter.format(balance),
        ]
    });
     const foot = [['Total', '', summary.totalStudents, currencyFormatter.format(summary.totalAnnualFee), currencyFormatter.format(summary.totalCollected), currencyFormatter.format(summary.totalBalance)]];

    (doc as any).autoTable({
        head, body, foot,
        startY: 30,
        theme: 'grid',
    });

    await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save(`class-fee-summary-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
  };

  return (
    <div className="space-y-8 text-slate-900">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Class Fee Summary Report</h1>
            <Button onClick={handleDownload} disabled={userClassFees.length === 0}>
                <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
        </div>
      
        <Card>
            <CardHeader>
            <CardTitle>Class Fee Summary</CardTitle>
            <CardDescription>An overview of the fee status for each class for the entire year.</CardDescription>
            </CardHeader>
            <CardContent>
            <Table>
                <TableHeader>
                <TableRow>
                    <TableHead>Sr. No.</TableHead>
                    <TableHead>Class</TableHead>
                    <TableHead className="text-center">Students</TableHead>
                    <TableHead className="text-right">Total Annual Fee</TableHead>
                    <TableHead className="text-right">Total Collected</TableHead>
                    <TableHead className="text-right">Balance Remaining</TableHead>
                </TableRow>
                </TableHeader>
                <TableBody>
                {userClassFees.length > 0 ? (
                    userClassFees.map(cf => {
                    const totalFee = (cf.fees || []).reduce((sum, fee) => sum + fee.amount, 0);
                    const collectedFee = (studentReceipts || []).filter(r => students.find(s => s.id === r.studentId)?.classId === cf.id).reduce((sum, r) => sum + r.amount, 0);
                    const balance = totalFee - collectedFee;
                    return (
                        <TableRow key={cf.id}>
                        <TableCell>{cf.srNo}</TableCell>
                        <TableCell className="font-medium">
                            {cf.name} - {cf.section}
                        </TableCell>
                        <TableCell className="text-center">{cf.numberOfStudents}</TableCell>
                        <TableCell className="text-right">{currencyFormatter.format(totalFee)}</TableCell>
                        <TableCell className="text-right text-green-600">{currencyFormatter.format(collectedFee)}</TableCell>
                        <TableCell className={`text-right font-semibold ${balance > 0 ? 'text-destructive' : 'text-green-600'}`}>{currencyFormatter.format(balance)}</TableCell>
                        </TableRow>
                    );
                    })
                ) : (
                    <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center">
                        No classes added yet.
                    </TableCell>
                    </TableRow>
                )}
                </TableBody>
                {userClassFees.length > 0 && (
                    <SummaryFooter>
                        <TableRow className="font-bold text-base bg-muted/50">
                            <TableCell colSpan={2}>Total</TableCell>
                            <TableCell className="text-center">{summary.totalStudents}</TableCell>
                            <TableCell className="text-right">{currencyFormatter.format(summary.totalAnnualFee)}</TableCell>
                            <TableCell className="text-right text-green-600">{currencyFormatter.format(summary.totalCollected)}</TableCell>
                            <TableCell className={`text-right font-semibold ${summary.totalBalance > 0 ? 'text-destructive' : 'text-green-600'}`}>{currencyFormatter.format(summary.totalBalance)}</TableCell>
                        </TableRow>
                    </SummaryFooter>
                )}
            </Table>
            </CardContent>
        </Card>
    </div>
  );
}

export default function ClassFeeSummaryReportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Analyzing Fee potential...</p>
            </div>
        </div>
    }>
      <ClassFeeSummaryContent />
    </Suspense>
  )
}
