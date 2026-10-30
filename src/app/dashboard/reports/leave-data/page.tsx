'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import { useSearchParams } from 'next/navigation';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { format } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Suspense } from 'react';
import { getReportDefinition } from '@/lib/report-designer/report-registry';
import { getReportTemplate } from '@/lib/report-designer/template-store';
import { generateCustomPdf } from '@/lib/report-designer/custom-pdf-generator';

export const dynamic = 'force-dynamic';

interface LeaveSummary {
    employeeId: string;
    name: string;
    designation: string;
    totalCL: number;
    totalLWP: number;
    totalML: number;
    totalLeaves: number;
}

function LeaveDataContent() {
    const { employees, salaries, currentUser, employeeGroups, getGroupName, currentUserRole, currentUserProfile, currentBranchId, selectedUserIdForAdmin } = useData();
    const { toast } = useToast();
    const searchParams = useSearchParams();
    
    const today = new Date();
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const [year, setYear] = React.useState<number>(prevMonthDate.getFullYear());
    const [month, setMonth] = React.useState<string>('all'); // 'all' or month number as string
    const [groupFilter, setGroupFilter] = React.useState('all');

    const isAdmin = currentUserRole === 'admin';

    const leaveData = React.useMemo((): LeaveSummary[] => {
        if (!currentUser) return [];
        let relevantEmployees = (employees || []).filter(emp => 
            isAdmin || (currentUserProfile?.branchId && emp.branchId === currentUserProfile.branchId) || emp.createdBy === currentUser.uid
        );

        if (groupFilter === 'unassigned') {
            relevantEmployees = relevantEmployees.filter(emp => !emp.groupId);
        } else if (groupFilter !== 'all') {
            relevantEmployees = relevantEmployees.filter(emp => emp.groupId === groupFilter);
        }

        return relevantEmployees.map(emp => {
            const employeeSalaries = (salaries || []).filter(s => {
                const isCorrectEmployee = s.employeeId === emp.id;
                const isCorrectYear = s.year === year;
                const isCorrectMonth = month === 'all' || s.month === parseInt(month, 10);
                return isCorrectEmployee && isCorrectYear && isCorrectMonth;
            });
            
            const totalCL = employeeSalaries.reduce((sum, s) => sum + (Number(s.cl) || 0), 0);
            const totalLWP = employeeSalaries.reduce((sum, s) => sum + (Number(s.lwp) || 0), 0);
            const totalML = employeeSalaries.reduce((sum, s) => sum + (Number(s.ml) || 0), 0);
            const totalLeaves = totalCL + totalLWP + totalML;
            const fullName = emp.title ? `${emp.title} ${emp.name}` : emp.name;

            return {
                employeeId: emp.id,
                name: fullName,
                designation: emp.designation,
                totalCL,
                totalLWP,
                totalML,
                totalLeaves,
            }
        }).filter(d => d.totalLeaves > 0); // Only show employees with leaves

    }, [employees, salaries, year, month, currentUser, groupFilter, isAdmin, currentUserProfile]);

    let reportTitle = month === 'all' 
        ? `Yearly Leave Data Report for ${year}`
        : `Leave Data Report for ${format(new Date(year, parseInt(month, 10) - 1), 'MMMM yyyy')}`;
    
    if (groupFilter === 'unassigned') {
        reportTitle += ` - Group: Unassigned`;
    } else if (groupFilter !== 'all') {
        reportTitle += ` - Group: ${getGroupName(groupFilter)}`;
    }


    const handleDownload = async () => {
        if (leaveData.length === 0) {
            toast({ variant: 'destructive', title: 'No Data', description: 'No leave data available for the selected period.' });
            return;
        }

        const reportDef = getReportDefinition('leave_data');
        if (!reportDef) {
            toast({ variant: 'destructive', title: 'Report template unavailable', description: 'The leave report definition could not be loaded.' });
            return;
        }
        // Use the same selected branch scope as Report Designer so administrators
        // apply the exact branch template they edited.
        const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || currentUserProfile?.branchCode || 'global';
        const savedTemplate = await getReportTemplate('leave_data', branchId);
        const headerOverride = searchParams.get('header');
        const template = headerOverride
            ? { ...savedTemplate, pdf: { ...savedTemplate.pdf, reportTitle: headerOverride } }
            : savedTemplate;
        const doc = await generateCustomPdf(
            template,
            reportDef,
            leaveData.map((data) => ({ ...data })),
            {
                schoolName: currentUserProfile?.branchName || 'Shiromani Gurdwara Parbandhak Committee',
                branchName: currentUserProfile?.branchName || '',
                reportingPeriod: reportTitle,
                filename: month === 'all' ? `leave-data-report-${year}` : `leave-data-report-${month}-${year}`,
            }
        );

        const fileName = month === 'all' ? `leave-data-report-${year}` : `leave-data-report-${month}-${year}`;
        await generateSecurePdf(firestore, doc, 'Document Export', currentUser?.uid || 'Unknown', currentUserProfile?.branchId || 'Unknown', { approvalStatus: 'Draft' });
        doc.save(`${fileName}.pdf`);
    };

    return (
        <div className="space-y-6 text-slate-900">
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Leave Data Report</h1>
            
            <Card>
                <CardHeader>
                    <CardTitle>Generate Report</CardTitle>
                    <CardDescription>Select the period to view and download the leave summary.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                     <div className="grid gap-2">
                         <Label>Year</Label>
                        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {[2023, 2024, 2025, 2026].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="grid gap-2">
                        <Label>Month</Label>
                        <Select value={month} onValueChange={setMonth}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                 <SelectItem value="all">All Months</SelectItem>
                                {Array.from({ length: 12 }, (_, i) => (
                                    <SelectItem key={i + 1} value={String(i + 1)}>
                                        {format(new Date(0, i), 'MMMM')}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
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
                </CardContent>
                <CardFooter>
                     <Button onClick={handleDownload} disabled={leaveData.length === 0}>
                        <Download className="mr-2 h-4 w-4" /> Download PDF
                    </Button>
                </CardFooter>
            </Card>

             <Card>
                <CardHeader>
                    <CardTitle>Leave Summary</CardTitle>
                    <CardDescription>A summary of total leaves taken by each employee for the selected period.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Designation</TableHead>
                                <TableHead>Total CL</TableHead>
                                <TableHead>Total LWP</TableHead>
                                <TableHead>Total ML</TableHead>
                                <TableHead>Total Leaves</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {leaveData.length > 0 ? (
                                leaveData.map(data => (
                                    <TableRow key={data.employeeId}>
                                        <TableCell>{data.name}</TableCell>
                                        <TableCell>{data.designation}</TableCell>
                                        <TableCell>{data.totalCL}</TableCell>
                                        <TableCell>{data.totalLWP}</TableCell>
                                        <TableCell>{data.totalML}</TableCell>
                                        <TableCell className="font-semibold">{data.totalLeaves}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={6} className="h-24 text-center">
                                        No leave data for this period.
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

export default function LeaveDataReportPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Initializing Leave Audit...</p>
            </div>
        </div>
    }>
      <LeaveDataContent />
    </Suspense>
  )
}
