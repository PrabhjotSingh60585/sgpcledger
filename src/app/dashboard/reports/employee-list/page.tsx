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
import { format } from 'date-fns';
import { getExpiryLabel } from '@/lib/utils';
import { exportLiveReportWithDesigner } from '@/lib/report-designer/live-report-export';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Suspense } from 'react';

export const dynamic = 'force-dynamic';

function EmployeeListContent() {
    const { employees, employeeGroups,
  currentUser,
  currentUserProfile,
  getGroupName,
} = useData();
    const { toast } = useToast();

    const [designationFilter, setDesignationFilter] = React.useState('all');
    const [contractTypeFilter, setContractTypeFilter] = React.useState('all');
    const [groupFilter, setGroupFilter] = React.useState('all');


    const designations = React.useMemo(() => {
        if (!employees) return [];
        const unique = [...new Set(employees.map(e => e.designation))];
        return unique.sort();
    }, [employees]);

    const contractTypes = React.useMemo(() => {
        if (!employees) return [];
        const unique = [...new Set(employees.map(e => e.contractType))];
        return unique.sort();
    }, [employees]);

    const filteredEmployees = React.useMemo(() => {
        let filtered = employees || [];

        if (designationFilter !== 'all') {
            filtered = filtered.filter(e => e.designation === designationFilter);
        }

        if (contractTypeFilter !== 'all') {
            filtered = filtered.filter(e => e.contractType === contractTypeFilter);
        }

        if (groupFilter !== 'all') {
            if (groupFilter === 'unassigned') {
                filtered = filtered.filter(e => !e.groupId);
            } else {
                filtered = filtered.filter(e => e.groupId === groupFilter);
            }
        }

        return filtered.sort((a, b) => (a.srNo || 9999) - (b.srNo || 9999));
    }, [employees, designationFilter, contractTypeFilter, groupFilter]);

    const handleDownload = async () => {
        if (filteredEmployees.length === 0) {
            toast({ variant: 'destructive', title: 'No Data', description: 'No employees match the selected filters.' });
            return;
        }

        const doc = new jsPDF();
        doc.setFontSize(14);
        doc.text('Employee List', doc.internal.pageSize.getWidth() / 2, 15, { align: 'center' });
        doc.setFontSize(10);
        
        let groupFilterText = 'All';
        if (groupFilter === 'unassigned') {
            groupFilterText = 'Unassigned';
        } else if (groupFilter !== 'all') {
            groupFilterText = getGroupName(groupFilter);
        }

        doc.text(`Filters: Designation (${designationFilter}), Contract (${contractTypeFilter}), Group (${groupFilterText})`, 14, 22);
        doc.text(`Generated on: ${format(new Date(), 'PPP p')}`, 14, 28);

        const head = [['Sr. No.', 'Name', 'Designation', 'Contract Type', 'Basic/Amount']];
        const body = filteredEmployees.map(emp => [
            emp.srNo || 'N/A',
            `${emp.title ? `${emp.title} ` : ''}${emp.name}`,
            emp.designation,
            getExpiryLabel(emp),
            Number(emp.amount || 0).toLocaleString('en-IN')
        ]);

        (doc as any).autoTable({
            head,
            body,
            startY: 35,
            theme: 'grid',
        });

        await generateSecurePdf(firestore, doc, 'Document Export', currentUser?.uid || 'Unknown', currentUserProfile?.branchId || 'Unknown', { approvalStatus: 'Draft' });
        doc.save(`employee-list-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
    };

    const exportStaffWithDesigner = async (exportFormat: 'pdf' | 'excel') => {
        try {
            const rows = filteredEmployees.map((emp) => ({
                srNo: emp.srNo || '',
                name: `${emp.title ? `${emp.title} ` : ''}${emp.name || ''}`,
                designation: emp.designation || '',
                contractType: getExpiryLabel(emp),
                amount: Number(emp.amount || 0),
            }));
            await exportLiveReportWithDesigner({
                reportId: 'employee_master_list',
                title: 'Institutional Staff List',
                moduleId: 'staff_hr',
                rows,
                format: exportFormat,
                branchId: currentUserProfile?.branchId || 'global',
                filename: 'institutional-staff-list',
            });
            toast({ title: 'Customized export ready', description: 'Filtered live staff records exported using the saved Report Designer template.' });
        } catch (error) {
            toast({ variant: 'destructive', title: 'Export failed', description: error instanceof Error ? error.message : 'Could not export the customized report.' });
        }
    };

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">Employee List Report</h1>
            <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => void exportStaffWithDesigner('excel')} disabled={filteredEmployees.length === 0}>Designer Excel</Button><Button variant="outline" onClick={() => void exportStaffWithDesigner('pdf')} disabled={filteredEmployees.length === 0}>Designer PDF</Button></div>
            
            <Card>
                <CardHeader>
                    <CardTitle>Filters</CardTitle>
                    <CardDescription>Filter the employee list by designation, contract type, and group.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="grid gap-2">
                        <Label>Designation</Label>
                        <Select value={designationFilter} onValueChange={setDesignationFilter}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Designations</SelectItem>
                                {designations.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2">
                        <Label>Contract Type</Label>
                        <Select value={contractTypeFilter} onValueChange={setContractTypeFilter}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Contract Types</SelectItem>
                                {contractTypes.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                     <div className="grid gap-2">
                        <Label>Group</Label>
                        <Select value={groupFilter} onValueChange={setGroupFilter}>
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Groups</SelectItem>
                                <SelectItem value="unassigned">Unassigned</SelectItem>
                                {employeeGroups.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <div className="flex justify-between items-center">
                        <CardTitle>Employee List ({filteredEmployees.length})</CardTitle>
                        <Button onClick={handleDownload} disabled={filteredEmployees.length === 0}>
                            <Download className="mr-2 h-4 w-4" /> Download PDF
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Sr. No.</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Designation</TableHead>
                                <TableHead>Contract Type</TableHead>
                                <TableHead className='text-right'>Basic/Amount</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredEmployees.length > 0 ? (
                                filteredEmployees.map(emp => (
                                    <TableRow key={emp.id}>
                                        <TableCell>{emp.srNo}</TableCell>
                                        <TableCell>{emp.title ? `${emp.title} ` : ''}{emp.name}</TableCell>
                                        <TableCell>{emp.designation}</TableCell>
                                        <TableCell className="font-semibold">{getExpiryLabel(emp)}</TableCell>
                                        <TableCell className='text-right'>{Number(emp.amount || 0).toLocaleString('en-IN')}</TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">
                                        No employees found matching the filters.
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

export default function EmployeeListPage() {
  return (
    <Suspense fallback={
        <div className="flex h-[60svh] w-full items-center justify-center">
            <div className="flex flex-col items-center gap-4 text-slate-900">
                <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse">Analyzing Staff Matrix...</p>
            </div>
        </div>
    }>
      <EmployeeListContent />
    </Suspense>
  )
}
