'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Salary, PdfSettings, Employee, EmployeeGroup, HolidayData } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Search, Printer, Loader2, Save, CheckCircle2, Calendar, FileSpreadsheet, FileText, ChevronRight, Filter, X, UserPlus, ChevronLeft, Type, LayoutGrid, MoveVertical, Settings2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import * as XLSX from 'xlsx';
import { resolveAuthenticatedBranchName } from '@/lib/reporting';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { format, getDaysInMonth, isValid, parseISO } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter as SummaryFooter } from '@/components/ui/table';
import { Suspense } from 'react';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { isCentralOversightUser, resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';

export const dynamic = 'force-dynamic';

const getExpiryLabel = (emp: Employee) => {
    if (!emp) return 'REGULAR';
    const contract = emp.contractType || 'Regular';
    if (contract === 'Regular' || contract === 'Bill Mukta') return contract.toUpperCase();
    const rawDate = emp.contractEndDate || emp.endOfContractDate;
    if (!rawDate) return contract.toUpperCase();
    try {
        let parsedDate = parseISO(rawDate);
        if (!isValid(parsedDate)) {
            parsedDate = new Date(rawDate);
        }
        if (isValid(parsedDate)) {
            const dateStr = format(parsedDate, 'dd-MM-yy');
            return `${contract.toUpperCase()} UPTO ${dateStr}`;
        }
    } catch (e) {}
    return contract.toUpperCase();
};

const defaultPdfSettings: PdfSettings = {
    fontSize: 7,
    cellPadding: 3,
    minCellHeight: 0,
    isHeaderBold: true,
    nameColumnWidth: 150,
    designationColumnWidth: 100,
    contractColumnWidth: 100,
    balanceColumnWidth: 20,
    isAllTextBold: false,
    isAllTextCentered: false,
    lineWidth: 0.1,
};

function AttendanceSheetReportClient({ isReviewMode = false }: { isReviewMode?: boolean }) {
    const { employees, salaries, employeeGroups, currentUserRole, currentUserProfile, allUsers, safeNonAdminUsers, setSelectedUserIdForAdmin, selectedUserIdForAdmin,
  currentUser,
  updateUserProfile,
  branches,
  currentBranchId,
} = useData();
    const { toast } = useToast();
    const router = useRouter();
    
    const today = new Date();
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    
    const [startMonth, setStartMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
    const [endMonth, setEndMonth] = React.useState<number>(today.getMonth() + 1); 
    const [year, setYear] = React.useState<number>(today.getFullYear());
    const [groupFilter, setGroupFilter] = React.useState('all');
    const [selectedEmployeeIds, setSelectedEmployeeIds] = React.useState<string[]>([]);
    const [searchEmp, setSearchEmp] = React.useState('');
    const [attendanceStatus, setAttendanceStatus] = React.useState<'draft' | 'approved' | 'all'>(isReviewMode ? 'draft' : 'approved');

    const [pdfSettings, setPdfSettings] = React.useState<PdfSettings>(() => ({
        ...defaultPdfSettings,
        ...(currentUserProfile?.salaryPdfSettings || {})
    }));

    React.useEffect(() => {
        if (currentUserProfile?.salaryPdfSettings) {
            setPdfSettings(s => ({ ...s, ...currentUserProfile.salaryPdfSettings }));
        }
    }, [currentUserProfile]);

    const handleApplyPdfSettings = async () => {
        try {
            await updateUserProfile({ salaryPdfSettings: pdfSettings });
            toast({ title: 'Settings Saved', description: 'PDF formatting preferences recorded.' });
        } catch (e) { toast({ variant: 'destructive', title: 'Error' }); }
    };

    const isAdmin = isCentralOversightUser(currentUserRole, currentUserProfile, currentUser);

    const getEmployeeInfo = (id: string): Employee => {
        return employees.find(e => e.id === id) || { name: 'Unknown', designation: 'N/A', srNo: 9999, id, contractType: 'Regular' } as any;
    };

    const activeBranchKeys = React.useMemo(() => {
        if (isAdmin && !selectedUserIdForAdmin) return null;
        return resolveBranchKeys(isAdmin ? selectedUserIdForAdmin : (currentBranchId || currentUserProfile?.branchId), {
            allUsers,
            branches,
            currentUserProfile,
            currentUser,
        });
    }, [isAdmin, selectedUserIdForAdmin, currentBranchId, currentUserProfile, allUsers, branches, currentUser]);

    const employeesForFilter = React.useMemo(() => {
        const userEmployees = employees.filter(e => {
            if (!activeBranchKeys || activeBranchKeys.size === 0) return true;
            return matchesBranchKeys(e as any, activeBranchKeys);
        });
        let filtered = userEmployees;
        if (groupFilter !== 'all') filtered = groupFilter === 'unassigned' ? userEmployees.filter(e => !e.groupId) : userEmployees.filter(e => e.groupId === groupFilter);
        if (selectedEmployeeIds.length > 0) filtered = filtered.filter(e => selectedEmployeeIds.includes(e.id));
        if (searchEmp) filtered = filtered.filter(e => e.name.toLowerCase().includes(searchEmp.toLowerCase()));
        return filtered.sort((a,b) => {
            const srDiff = (a.srNo || 9999) - (b.srNo || 9999);
            if (srDiff !== 0) return srDiff;
            return (a.name || '').localeCompare(b.name || '');
        });
    }, [employees, groupFilter, activeBranchKeys, searchEmp, selectedEmployeeIds]);

    const filteredSalaries = React.useMemo(() => {
        const statusOptions = attendanceStatus === 'all'
            ? ['draft', 'review', 'under_review', 'submitted', 'pending', 'approved', 'disbursed']
            : attendanceStatus === 'draft'
                ? ['draft', 'review', 'under_review', 'submitted', 'pending']
                : ['approved', 'disbursed'];

        const effStart = Math.min(startMonth, endMonth);
        const effEnd = Math.max(startMonth, endMonth);
        let list = salaries.filter(s =>
            statusOptions.includes(String(s.status || '').toLowerCase().trim()) &&
            Number(s.month) >= effStart &&
            Number(s.month) <= effEnd &&
            Number(s.year) === year
        );
        if (activeBranchKeys && activeBranchKeys.size > 0) {
            list = list.filter(s => matchesBranchKeys(s, activeBranchKeys, getEmployeeInfo(s.employeeId)?.branchId));
        }
        const employeeIdsInScope = new Set(employeesForFilter.map(e => e.id));
        list = list.filter(s => employeeIdsInScope.has(s.employeeId));
        return list.sort((a,b) => {
            const empA = getEmployeeInfo(a.employeeId);
            const empB = getEmployeeInfo(b.employeeId);
            const srDiff = (empA?.srNo || 9999) - (empB?.srNo || 9999);
            if (srDiff !== 0) return srDiff;
            return (empA?.name || '').localeCompare(empB?.name || '');
        });
    }, [salaries, startMonth, endMonth, year, employeesForFilter, activeBranchKeys, attendanceStatus]);

    const handleExportPdf = async () => {
        if (filteredSalaries.length === 0) return;
        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'legal' });
        const pageWidth = doc.internal.pageSize.getWidth();
        const reportPeriod = startMonth === endMonth ? format(new Date(year, startMonth - 1), 'MMMM yyyy').toUpperCase() : `${format(new Date(year, startMonth - 1), 'MMM').toUpperCase()} - ${format(new Date(year, endMonth - 1), 'MMM yyyy').toUpperCase()}`;

        const resolvedBranch = resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId);
        const branchHeaderName = resolvedBranch.name.toUpperCase();

        doc.setFontSize(14); doc.setFont('helvetica', 'bold');
        doc.text(branchHeaderName, pageWidth / 2, 30, { align: 'center' });
        doc.setFontSize(11);
        const reportStage = attendanceStatus === 'draft' ? 'DRAFT ATTENDANCE SHEET' : attendanceStatus === 'all' ? 'ATTENDANCE SHEET · ALL STAGES' : 'FINALIZED ATTENDANCE SHEET';
        doc.text(`${reportStage} · PERIOD: ${reportPeriod}`, pageWidth / 2, 45, { align: 'center' });
        
        const head = [
            [{ content: 'STAFF IDENTITY', colSpan: 4, styles: { halign: 'center', fillColor: [230, 230, 230] } }, { content: 'ATTENDANCE DETAILS', colSpan: 7, styles: { halign: 'center', fillColor: [245, 245, 245] } }],
            ['SR.', 'NAME', 'DESIG', 'CONTRACT INFO', 'DAYS', 'P', 'CL', 'ML', 'LWP', 'BR', 'PAYABLE']
        ];

        const body = filteredSalaries.map((s, idx) => {
            const emp = getEmployeeInfo(s.employeeId);
            const totalDaysVal = Number(s.totalDays) || getDaysInMonth(new Date(s.year, s.month - 1));
            const clVal = Number(s.cl || 0);
            const mlVal = Number(s.ml || 0);
            const lwpVal = Number(s.lwp || 0);
            const brVal = Number(s.breakDays || 0);
            
            const presentDays = totalDaysVal - (clVal + mlVal + lwpVal + brVal);
            const payableDaysVal = Number(s.payableDays) || Math.max(0, totalDaysVal - lwpVal - brVal);
            
            return [
                idx + 1, 
                emp.name.toUpperCase(), 
                emp.designation.toUpperCase(), 
                getExpiryLabel(emp), 
                totalDaysVal, 
                presentDays, 
                clVal, 
                mlVal, 
                lwpVal, 
                brVal, 
                payableDaysVal
            ];
        });

        (doc as any).autoTable({ 
            head, body, startY: 60, theme: 'grid',
            styles: { fontSize: pdfSettings.fontSize, cellPadding: pdfSettings.cellPadding, lineWidth: pdfSettings.lineWidth || 0.1, lineColor: [0, 0, 0], textColor: [0, 0, 0], halign: 'center', valign: 'middle', minCellHeight: pdfSettings.minCellHeight },
            headStyles: { fontStyle: 'bold' }
        });

        const finalY = doc.internal.pageSize.getHeight() - 40;
        doc.setFontSize(9); doc.setFont('helvetica', 'bold');
        const sigColWidth = pageWidth / 3;
        doc.text('Accountant', sigColWidth * 0.5, finalY, { align: 'center' });
        doc.text('Principal', sigColWidth * 1.5, finalY, { align: 'center' });
        doc.text('Secretary Education', sigColWidth * 2.5, finalY, { align: 'center' });

        await generateSecurePdf(
            firestore, 
            doc, 
            'Document Export', 
            currentUser?.uid || 'Unknown', 
            currentUserProfile?.branchId || 'Unknown', 
            { 
                approvalStatus: 'Draft',
                branchName: resolvedBranch.name,
                creatorName: currentUserProfile?.displayName || currentUserProfile?.name
            }
        );
        doc.save(`${attendanceStatus === 'draft' ? 'Draft_' : ''}Attendance_${reportPeriod.replace(/ /g, '_')}.pdf`);
    };

    const handleExportExcel = () => {
        const resolvedBranch = resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId);
        const reportPeriod = format(new Date(year, startMonth - 1), 'MMMM yyyy');
        const headers = [
            ['SHIROMANI GURDWARA PARBANDHAK COMMITTEE - DIRECTORATE OF EDUCATION'],
            [resolvedBranch.name.toUpperCase()],
            [`ATTENDANCE BILL FOR THE PERIOD: ${reportPeriod.toUpperCase()}`],
            [`Report Generated: ${new Date().toLocaleDateString('en-IN')} | ${attendanceStatus === 'draft' ? 'Draft Staff Attendance Records' : attendanceStatus === 'all' ? 'Staff Attendance Records · All Stages' : 'Finalized Staff Attendance Records'}`],
            [],
            ['SR.', 'Staff Identity', 'Designation', 'Contract Info', 'Days', 'P', 'CL', 'ML', 'LWP', 'BR', 'Payable']
        ];
        const rows = filteredSalaries.map((s, idx) => {
            const emp = getEmployeeInfo(s.employeeId);
            const totalDaysVal = Number(s.totalDays) || getDaysInMonth(new Date(s.year, s.month - 1));
            const clVal = Number(s.cl || 0);
            const mlVal = Number(s.ml || 0);
            const lwpVal = Number(s.lwp || 0);
            const brVal = Number(s.breakDays || 0);
            const presentDays = totalDaysVal - (clVal + mlVal + lwpVal + brVal);
            const payableDaysVal = Number(s.payableDays) || Math.max(0, totalDaysVal - lwpVal - brVal);
            const r = idx + 2; // Excel row index (header is row 1)
            
            return [
                idx + 1, 
                emp.name, 
                emp.designation, 
                getExpiryLabel(emp), 
                totalDaysVal, 
                { t: 'n', f: `E${r}-G${r}-H${r}-I${r}-J${r}`, v: presentDays }, 
                clVal, 
                mlVal, 
                lwpVal, 
                brVal, 
                { t: 'n', f: `MAX(0, E${r}-I${r}-J${r})`, v: payableDaysVal }
            ];
        });

        const totalRowIdx = rows.length + 2;
        const totalRow = [
            'TOTAL', '', '', '',
            { t: 'n', f: `SUM(E2:E${totalRowIdx - 1})`, v: rows.reduce((acc, r: any) => acc + (Number(r[4]) || 0), 0) },
            { t: 'n', f: `SUM(F2:F${totalRowIdx - 1})`, v: rows.reduce((acc, r: any) => acc + (Number(r[5]?.v ?? r[5]) || 0), 0) },
            { t: 'n', f: `SUM(G2:G${totalRowIdx - 1})`, v: rows.reduce((acc, r: any) => acc + (Number(r[6]) || 0), 0) },
            { t: 'n', f: `SUM(H2:H${totalRowIdx - 1})`, v: rows.reduce((acc, r: any) => acc + (Number(r[7]) || 0), 0) },
            { t: 'n', f: `SUM(I2:I${totalRowIdx - 1})`, v: rows.reduce((acc, r: any) => acc + (Number(r[8]) || 0), 0) },
            { t: 'n', f: `SUM(J2:J${totalRowIdx - 1})`, v: rows.reduce((acc, r: any) => acc + (Number(r[9]) || 0), 0) },
            { t: 'n', f: `SUM(K2:K${totalRowIdx - 1})`, v: rows.reduce((acc, r: any) => acc + (Number(r[10]?.v ?? r[10]) || 0), 0) }
        ];

        const ws = XLSX.utils.aoa_to_sheet([...headers, ...rows, totalRow]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Attendance");
        XLSX.writeFile(wb, `Attendance_${reportPeriod}.xlsx`);
    };

    return (
        <div className="space-y-10 animate-in fade-in duration-500 text-slate-900">
            <div className="flex items-center justify-between no-print flex-wrap gap-4 text-slate-900">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" onClick={() => router.back()} className="rounded-full h-10 w-10 border bg-white shadow-sm text-slate-900"><ChevronLeft className="h-6 w-6" /></Button>
                    <h1 className="text-3xl font-black tracking-tighter text-slate-900 uppercase">
                        {attendanceStatus === 'draft' ? 'Draft Attendance Sheet' : attendanceStatus === 'all' ? 'Attendance Sheet · All Stages' : 'Finalized Attendance Registry'}
                    </h1>
                </div>
                <div className="flex gap-2">


                    <Button className="rounded-xl font-black h-10 shadow-lg bg-primary text-white" onClick={handleExportPdf} disabled={filteredSalaries.length === 0}><Download className="mr-2 h-4 w-4" /> Export PDF</Button>
                </div>
            </div>
            
            <Card className="no-print rounded-[2rem] border-none shadow-xl bg-white/50 backdrop-blur-sm overflow-hidden text-slate-900">
                <CardContent className="p-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-6 text-slate-900">
                    {isAdmin && (
                        <div className="grid gap-2 text-slate-900">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Branch Scope</Label>
                            <Select value={selectedUserIdForAdmin || 'all'} onValueChange={(v) => setSelectedUserIdForAdmin(v === 'all' ? null : v)}>
                                <SelectTrigger className="h-11 rounded-2xl bg-white border-none font-bold shadow-inner text-slate-900"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                    <SelectItem value="all">All Branches</SelectItem>
                                    {safeNonAdminUsers.map(u => <SelectItem key={u.uid} value={u.uid}>{u.displayName}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
                    <div className="grid gap-2 lg:col-span-2 text-slate-900">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Audit Window</Label>
                        <div className="flex gap-2 text-slate-900">
                            <Select value={String(startMonth)} onValueChange={v => setStartMonth(Number(v))}>
                                <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold flex-1 text-slate-900"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                    {Array.from({length:12}, (_,i)=>i+1).map(m=>(<SelectItem key={m} value={String(m)} className="font-bold">{format(new Date(2000,m-1,1), 'MMMM')}</SelectItem>))}
                                </SelectContent>
                            </Select>
                            <Select value={String(endMonth)} onValueChange={v => setEndMonth(Number(v))}>
                                <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold flex-1 text-slate-900"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                    {Array.from({length:12}, (_,i)=>i+1).map(m=>(<SelectItem key={m} value={String(m)} className="font-bold" disabled={m < startMonth}>{format(new Date(2000,m-1,1), 'MMMM')}</SelectItem>))}
                                </SelectContent>
                            </Select>
                            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                                <SelectTrigger className="h-11 rounded-2xl bg-white border-none font-bold w-24 shadow-inner text-slate-900"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                    {[2024, 2025, 2026].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="grid gap-2 text-slate-900">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Group Filter</Label>
                        <Select value={groupFilter} onValueChange={setGroupFilter}>
                            <SelectTrigger className="h-11 rounded-2xl bg-white border-none font-bold shadow-inner text-slate-900"><SelectValue placeholder="All" /></SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                <SelectItem value="all" className="font-bold italic">Institutional View</SelectItem>
                                <SelectItem value="unassigned" className="font-bold">Unassigned Staff</SelectItem>
                                {employeeGroups.sort((a,b)=>(a.srNo||999)-(b.srNo||999)).map(g => (
                                    <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <div className="grid gap-2 text-slate-900">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Search</Label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Staff name..." value={searchEmp} onChange={e => setSearchEmp(e.target.value)} className="h-11 pl-10 rounded-2xl bg-white border-none font-bold shadow-inner text-slate-900" />
                        </div>
                    </div>
                    <div className="grid gap-2 text-slate-900">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Attendance Stage</Label>
                        <Select value={attendanceStatus} onValueChange={(value: 'draft' | 'approved' | 'all') => setAttendanceStatus(value)}>
                            <SelectTrigger className="h-11 rounded-2xl bg-white border-none font-bold shadow-inner text-slate-900"><SelectValue /></SelectTrigger>
                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                <SelectItem value="draft">Draft / In Review</SelectItem>
                                <SelectItem value="approved">Finalized</SelectItem>
                                <SelectItem value="all">All Stages</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden bg-white text-slate-900 print:shadow-none print:rounded-none print:border">
                <div className="p-0 sm:p-8">
                    <div className="overflow-x-auto rounded-2xl border-2 border-dashed print:border-black print:rounded-none">
                        <Table className="print:border-collapse text-slate-900">
                            <TableHeader className="bg-slate-900 border-none print:bg-slate-100 text-white">
                                <TableRow className="hover:bg-slate-900 border-none print:border-b print:border-black">
                                    <TableHead className="text-white text-[9px] font-black uppercase w-12 text-center py-3 print:text-black">SR.</TableHead>
                                    <TableHead className="text-white text-[9px] font-black uppercase text-left pl-4 py-3 print:text-black">STAFF IDENTITY</TableHead>
                                    <TableHead className="text-white text-[9px] font-black uppercase w-14 text-center print:text-black">DAYS</TableHead>
                                    <TableHead className="text-white text-[9px] font-black uppercase w-12 text-center print:text-black">P</TableHead>
                                    <TableHead className="text-white text-[9px] font-black uppercase w-12 text-center print:text-black">CL</TableHead>
                                    <TableHead className="text-white text-[9px] font-black uppercase w-12 text-center print:text-black">ML</TableHead>
                                    <TableHead className="text-white text-[9px] font-black uppercase w-12 text-center print:text-black text-red-400">LWP</TableHead>
                                    <TableHead className="text-white text-[9px] font-black uppercase w-12 text-center print:text-black">BR</TableHead>
                                    <TableHead className="text-white text-[9px] font-black uppercase w-24 text-center print:text-black bg-primary/20">PAYABLE</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody className="text-slate-900">
                                {filteredSalaries.length > 0 ? filteredSalaries.map((s, idx) => {
                                    const emp = getEmployeeInfo(s.employeeId);
                                    const totalDaysVal = Number(s.totalDays) || getDaysInMonth(new Date(s.year, s.month - 1));
                                    const clVal = Number(s.cl || 0);
                                    const mlVal = Number(s.ml || 0);
                                    const lwpVal = Number(s.lwp || 0);
                                    const brVal = Number(s.breakDays || 0);
                                    const presentDays = totalDaysVal - (clVal + mlVal + lwpVal + brVal);
                                    const payableDaysVal = Number(s.payableDays) || Math.max(0, totalDaysVal - lwpVal - brVal);
                                    
                                    return (
                                        <TableRow key={s.id} className="border-muted/50 hover:bg-muted/10 print:border-black text-slate-900">
                                            <TableCell className="text-center font-bold text-[10px] text-slate-400 print:text-black">{idx + 1}</TableCell>
                                            <TableCell className="pl-4">
                                                <div className="font-black text-[11px] uppercase tracking-tight text-left print:text-black">{emp.name}</div>
                                                <div className="text-[9px] font-black uppercase text-primary print:text-black whitespace-pre-wrap">{getExpiryLabel(emp)}</div>
                                            </TableCell>
                                            <TableCell className="text-center font-black text-[11px] print:text-black">{totalDaysVal}</TableCell>
                                            <TableCell className="text-center font-black text-[11px] text-green-600 print:text-black">{presentDays}</TableCell>
                                            <TableCell className="text-center font-bold text-[11px] print:text-black">{clVal}</TableCell>
                                            <TableCell className="text-center font-bold text-[11px] print:text-black">{mlVal}</TableCell>
                                            <TableCell className="text-center font-black text-[11px] text-red-600 print:text-black">{lwpVal}</TableCell>
                                            <TableCell className="text-center font-bold text-[11px] print:text-black">{brVal}</TableCell>
                                            <TableCell className="text-center font-black text-[12px] bg-primary/5 text-primary print:bg-transparent print:text-black">{payableDaysVal}</TableCell>
                                        </TableRow>
                                    );
                                }) : (
                                    <TableRow><TableCell colSpan={9} className="h-64 text-center text-muted-foreground italic font-medium">No audit records identified for this cycle.</TableCell></TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    <div className="mt-16 grid grid-cols-1 sm:grid-cols-3 gap-8 px-4 font-black uppercase text-[10px] tracking-widest text-center print:text-black">
                        <div className="space-y-4">
                            <div className="h-px w-full bg-slate-200 print:bg-black" />
                            <span>Accountant</span>
                        </div>
                        <div className="space-y-4">
                            <div className="h-px w-full bg-slate-200 print:bg-black" />
                            <span>Principal</span>
                        </div>
                        <div className="space-y-4">
                            <div className="h-px w-full bg-slate-200 print:bg-black" />
                            <span>Secretary Education</span>
                        </div>
                    </div>
                </div>
            </Card>

            <Card className='no-print rounded-[2.5rem] border-none shadow-xl'>
                <CardHeader>
                    <CardTitle className='text-xl font-black flex items-center gap-2'><Settings2 className='h-5 w-5 text-primary'/> Page Geometry & Scaling</CardTitle>
                    <CardDescription className='font-medium'>Adjust high-precision PDF formatting for Legal size output.</CardDescription>
                </CardHeader>
                <CardContent className="p-8 grid grid-cols-1 md:grid-cols-4 gap-12 text-slate-900">
                    <div className="space-y-4">
                        <Label className='text-[10px] font-black uppercase tracking-widest text-muted-foreground'>Base Scaling</Label>
                        <div className='space-y-4'>
                            <div className='grid gap-2'><div className="flex justify-between font-bold text-xs"><span>Font Size</span><span className='text-primary'>{pdfSettings.fontSize}pt</span></div><Slider value={[pdfSettings.fontSize]} onValueChange={v => setPdfSettings(s => ({...s, fontSize: v[0]}))} max={12} min={4} step={0.5} /></div>
                            <div className='grid gap-2'><div className="flex justify-between font-bold text-xs"><span>Cell Padding</span><span className='text-primary'>{pdfSettings.cellPadding}mm</span></div><Slider value={[pdfSettings.cellPadding]} onValueChange={v => setPdfSettings(s => ({...s, cellPadding: v[0]}))} max={10} min={0.1} step={0.1} /></div>
                        </div>
                    </div>
                    <div className="space-y-4">
                        <Label className='text-[10px] font-black uppercase tracking-widest text-muted-foreground'>Edge Controls</Label>
                        <div className="flex flex-col gap-4 pt-2">
                            <div className='flex items-center space-x-3'><Switch checked={pdfSettings.isHeaderBold} onCheckedChange={v => setPdfSettings(s => ({...s, isHeaderBold: v}))} className="data-[state=checked]:bg-primary" /><Label className='text-xs font-bold cursor-pointer'>Bold Header Matrix</Label></div>
                            <div className='flex items-center space-x-3'><Switch checked={pdfSettings.isAllTextBold} onCheckedChange={v => setPdfSettings(s => ({...s, isAllTextBold: v}))} className="data-[state=checked]:bg-primary" /><Label className='text-xs font-bold cursor-pointer'>Bold Content Body</Label></div>
                        </div>
                    </div>
                    <div className="space-y-4">
                        <Label className='text-[10px] font-black uppercase tracking-widest text-muted-foreground'>Row Metrics</Label>
                        <div className='grid gap-2 pt-2'><div className="flex justify-between font-bold text-xs"><span>Min Row Height</span><span className='text-primary'>{pdfSettings.minCellHeight}pt</span></div><Slider value={[pdfSettings.minCellHeight]} onValueChange={v => setPdfSettings(s => ({...s, minCellHeight: v[0]}))} max={40} min={0} step={1} /></div>
                    </div>
                    <div className='space-y-4'>
                        <Label className='text-[10px] font-black uppercase tracking-widest text-muted-foreground'>Line Weight (mm)</Label>
                        <div className='grid gap-2 pt-2'><div className="flex justify-between font-bold text-xs"><span>Grid Width</span><span className='text-primary'>{pdfSettings.lineWidth}mm</span></div><Slider value={[pdfSettings.lineWidth || 0.1]} onValueChange={v => setPdfSettings(s => ({...s, lineWidth: v[0]}))} max={1} min={0.01} step={0.01} /></div>
                    </div>
                </CardContent>
                <CardFooter className='bg-muted/5 p-6 border-t'><Button onClick={handleApplyPdfSettings} className="rounded-xl font-black h-11 px-8 shadow-md">Save Logic Preferences</Button></CardFooter>
            </Card>
        </div>
    );
}

export default function AttendanceSheetReportPage(props: any) {
    const isReviewMode = props?.isReviewMode === true;
    return (
        <Suspense fallback={<div className="flex h-64 items-center justify-center animate-pulse"><Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" /></div>}>
            <AttendanceSheetReportClient isReviewMode={isReviewMode} />
        </Suspense>
    );
}
