'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import { useSearchParams } from 'next/navigation';
import { format } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

function EmployeeAccountsContent() {
    const { employees, currentUser, employeeGroups, getGroupName, currentUserRole, currentUserProfile } = useData();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const header = searchParams.get('header') || 'Employee Account Details';
    const [groupFilter, setGroupFilter] = React.useState('all');

    const isAdmin = currentUserRole === 'admin';

    const userEmployees = React.useMemo(() => {
        if (!currentUser) return [];
        let filteredEmployees = (employees || []).filter(emp => {
            const isScoped = isAdmin || (currentUserProfile?.branchId && emp.branchId === currentUserProfile.branchId) || emp.createdBy === currentUser.uid;
            return isScoped && emp.accountNumber;
        });
        
        if (groupFilter === 'unassigned') {
            filteredEmployees = filteredEmployees.filter(emp => !emp.groupId);
        } else if (groupFilter !== 'all') {
            filteredEmployees = filteredEmployees.filter(emp => emp.groupId === groupFilter);
        }

        return filteredEmployees.sort((a, b) => (a.srNo || 9999) - (b.srNo || 9999));
    }, [employees, currentUser, groupFilter, isAdmin, currentUserProfile]);

    const handleDownload = async () => {
        if (userEmployees.length === 0) {
            toast({ variant: 'destructive', title: 'No Data', description: 'No employees with account details found.' });
            return;
        }

        const doc = new jsPDF();
        doc.setFontSize(14);
        let reportTitle = header;
        if (groupFilter !== 'all' && groupFilter !== 'unassigned') {
            reportTitle += ` - Group: ${getGroupName(groupFilter)}`;
        } else if (groupFilter === 'unassigned') {
            reportTitle += ' - Group: Unassigned';
        }
        doc.text(reportTitle, doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 14, 22);

        const head = [['Sr. No.', 'Employee Name', 'Designation', 'Account Number', 'IFSC Code']];
        const body = userEmployees.map(emp => [
            emp.srNo || 'N/A',
            `${emp.title ? `${emp.title} ` : ''}${emp.name}`,
            emp.designation,
            emp.accountNumber || 'N/A',
            emp.ifscCode || 'N/A',
        ]);

        (doc as any).autoTable({
            head,
            body,
            startY: 30,
            theme: 'grid',
        });

        await generateSecurePdf(firestore, doc, 'Document Export', (typeof currentUser !== 'undefined' ? currentUser?.uid : (typeof user !== 'undefined' ? user?.uid : 'Unknown')), (typeof currentUserProfile !== 'undefined' ? currentUserProfile?.branchId : 'Unknown'), { approvalStatus: 'Draft' });
        doc.save(`employee-accounts-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Employee Account Details</h1>
                 <Button onClick={handleDownload} disabled={userEmployees.length === 0}>
                    <Download className="mr-2 h-4 w-4" /> Download PDF
                </Button>
            </div>

            <Card>
                 <CardHeader>
                    <CardTitle>Filter Options</CardTitle>
                 </CardHeader>
                 <CardContent>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="grid gap-2">
                            <Label>Filter by Group</Label>
                            <Select value={groupFilter} onValueChange={setGroupFilter}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select Group" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Groups</SelectItem>
                                    <SelectItem value="unassigned">Unassigned</SelectItem>
                                    {employeeGroups.map(g => (
                                        <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                 </CardContent>
            </Card>
            
             <Card>
                <CardHeader>
                    <CardTitle>Account List</CardTitle>
                    <CardDescription>A list of all employees with their bank account details.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Sr. No.</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Designation</TableHead>
                                <TableHead>Account Number</TableHead>
                                <TableHead>IFSC Code</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {userEmployees.length > 0 ? (
                                userEmployees.map(emp => (
                                    <TableRow key={emp.id}>
                                        <TableCell>{emp.srNo}</TableCell>
                                        <TableCell>{emp.title ? `${emp.title} ` : ''}{emp.name}</TableCell>
                                        <TableCell>{emp.designation}</TableCell>
                                        <TableCell>{emp.accountNumber}</TableCell>
                                        <TableCell>{emp.ifscCode}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">
                                        No employees with account details found.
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

export default function EmployeeAccountsReportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Syncing Staff Registry...</p>
            </div>
        </div>
    }>
      <EmployeeAccountsContent />
    </Suspense>
  )
}
