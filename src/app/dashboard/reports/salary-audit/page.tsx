'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Employee, Salary, PdfSettings, Shift, EmployeeGroup } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
    Download, 
    Search, 
    ChevronLeft, 
    Loader2, 
    ShieldCheck, 
    AlertCircle, 
    FileSpreadsheet, 
    CheckCircle2, 
    ShieldAlert,
    Calendar,
    Filter,
    Users
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { format, getDaysInMonth } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableFooter } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Suspense } from 'react';
import { isCentralOversightUser, resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';
import { cn } from '@/lib/utils';
import { getAuditStatus, SalaryMismatchPopover } from '../../salary/full-review-tab';
import jsPDF from 'jspdf';
import { generateSecurePdf } from '@/lib/secure-export';
import { firestore } from '@/firebase/firebase';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import * as XLSX from 'xlsx';
import { useRouter } from 'next/navigation';

export const dynamic = 'force-dynamic';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'decimal',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const getActualAmount = (s: Salary, name: string, isEarning: boolean) => {
    const val = (v: any) => (typeof v === 'number' ? Math.abs(v) : 0);
    
    // 1. Look in itemized deductions / earnings first
    const list = isEarning ? (s.earnings || []) : (s.deductions || []);
    const comp = list.find(c => c.name.trim().toLowerCase() === name.trim().toLowerCase() || c.name.trim().toLowerCase().includes(name.trim().toLowerCase()));
    if (comp && typeof comp.value === 'number') return Math.abs(comp.value);

    if (isEarning) {
        if (name === 'Employer EPF') return val(s.employerEpf);
        if (name === 'Employer ESI') return val(s.employerEsi);
        if (name === 'HRA') return val(s.hra);
        if (name === 'DA') return val(s.da);
        if (name === 'Medical Allowance') return val(s.medicalAllowance);
    } else {
        if (name === 'EPF') return val(s.epfDeduction);
        if (name === 'ESI') return val(s.esiDeduction);
        if (name === 'TDS') {
            const otherDeds = val(s.epfDeduction) + val(s.esiDeduction) + val(s.professionalTax) + val(s.recovery) + val(s.advance);
            if (s.tdsDeduction !== undefined && s.tdsDeduction > 0) {
                if (s.totalDeductions !== undefined && s.totalDeductions > 0 && s.tdsDeduction === s.totalDeductions && otherDeds > 0) {
                    return Math.max(0, s.totalDeductions - otherDeds);
                }
                return val(s.tdsDeduction);
            }
            if (s.fleetBreakdown && s.fleetBreakdown.length > 0) {
                return s.fleetBreakdown.reduce((sum, v) => sum + (v.tds || 0), 0);
            }
            return 0;
        }
        if (name === 'Professional Tax') return val(s.professionalTax);
        if (name === 'Recovery') return val(s.recovery);
        if (name === 'Advance') return val(s.advance);
    }

    return 0;
};

function SalaryAuditContent() {
    const router = useRouter();
    const { salaries, employees, branches, currentUserRole, allUsers, currentUserProfile, safeNonAdminUsers, selectedUserIdForAdmin, setSelectedUserIdForAdmin, employeeGroups,
  currentUser,
  currentBranchId,
  salaryStructures,
} = useData();
    const { toast } = useToast();

    const today = new Date();
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    
    const [month, setMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
    const [year, setYear] = React.useState<number>(prevMonthDate.getFullYear());
    const [groupFilter, setGroupFilter] = React.useState('all');
    const [searchQuery, setSearchQuery] = React.useState('');
    const [activeView, setActiveView] = React.useState<'summary' | 'detailed'>('summary');

    const isAdmin = isCentralOversightUser(currentUserRole, currentUserProfile, currentUser);

    const getEmployee = (employeeId: string) => {
        return employees.find(e => e.id === employeeId);
    };

    const targetSalaries = React.useMemo(() => {
        let list = salaries.filter(s => {
            const st = String(s.status || '').toLowerCase().trim();
            return Number(s.month) === month && Number(s.year) === year && (st === 'approved' || st === 'disbursed');
        });
        
        if (isAdmin) {
            if (selectedUserIdForAdmin) {
                const selectedKeys = resolveBranchKeys(selectedUserIdForAdmin, { allUsers, branches, currentUserProfile, currentUser });
                list = list.filter(s => matchesBranchKeys(s, selectedKeys, getEmployee(s.employeeId)?.branchId));
            } else {
                list = list.filter(s => s.createdBy !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
            }
        } else {
            const ownKeys = resolveBranchKeys(currentBranchId || currentUserProfile?.branchId, { allUsers, branches, currentUserProfile, currentUser });
            list = list.filter(s => matchesBranchKeys(s, ownKeys, getEmployee(s.employeeId)?.branchId));
        }

        if (groupFilter !== 'all') {
            const groupEmpIds = employees.filter(e => groupFilter === 'unassigned' ? !e.groupId : e.groupId === groupFilter).map(e => e.id);
            list = list.filter(s => groupEmpIds.includes(s.employeeId));
        }

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            list = list.filter(s => {
                const emp = getEmployee(s.employeeId);
                return emp?.name.toLowerCase().includes(q) || emp?.designation.toLowerCase().includes(q);
            });
        }

        return list.sort((a, b) => {
            const empA = getEmployee(a.employeeId);
            const empB = getEmployee(b.employeeId);
            return (empA?.srNo || 9999) - (empB?.srNo || 9999);
        });
    }, [salaries, month, year, employees, branches, allUsers, isAdmin, selectedUserIdForAdmin, currentBranchId, groupFilter, searchQuery, currentUserProfile, currentUser]);

    const auditDataList = React.useMemo(() => {
        return targetSalaries.map(salary => {
            const employee = getEmployee(salary.employeeId);
            
            // Fetch previous month approved salary
            const prevMonth = month === 1 ? 12 : month - 1;
            const prevYear = month === 1 ? year - 1 : year;
            const previousSalary = salaries.find(s => 
                s.employeeId === salary.employeeId && 
                s.month === prevMonth && 
                s.year === prevYear && 
                s.status === 'approved'
            );

            const auditState = getAuditStatus(salary, previousSalary, employee, salaryStructures);

            // Fetch expected rates from structure
            const structure = salaryStructures.find(s => s.id === employee?.salaryStructureId);
            const expectedBase = salary.baseAmount;

            // Attendance details
            const currentTotalDays = Number(salary.totalDays) || getDaysInMonth(new Date(year, month - 1));
            const currentLwp = Number(salary.lwp) || 0;
            const currentPresent = Math.max(0, currentTotalDays - (Number(salary.cl || 0) + Number(salary.ml || 0) + currentLwp + (Number(salary.breakDays) || 0)));

            const prevTotalDays = previousSalary ? (Number(previousSalary.totalDays) || getDaysInMonth(new Date(prevYear, prevMonth - 1))) : 0;
            const prevLwp = previousSalary ? (Number(previousSalary.lwp) || 0) : 0;
            const prevPresent = previousSalary ? Math.max(0, prevTotalDays - (Number(previousSalary.cl || 0) + Number(previousSalary.ml || 0) + prevLwp + (Number(previousSalary.breakDays) || 0))) : 0;

            return {
                salary,
                previousSalary,
                employee,
                auditState,
                structure,
                expectedBase,
                currentAttendance: `${currentPresent}P / ${currentTotalDays}D (${currentLwp} LWP)`,
                prevAttendance: previousSalary ? `${prevPresent}P / ${prevTotalDays}D (${prevLwp} LWP)` : 'N/A',
                variance: previousSalary ? salary.netSalary - previousSalary.netSalary : 0,
            };
        });
    }, [targetSalaries, salaries, month, year, salaryStructures]);

    const totals = React.useMemo(() => {
        let expected = 0;
        let prevNet = 0;
        let currNet = 0;
        let variance = 0;

        auditDataList.forEach(item => {
            expected += item.expectedBase;
            if (item.previousSalary) prevNet += item.previousSalary.netSalary;
            currNet += item.salary.netSalary;
            variance += item.variance;
        });

        return { expected, prevNet, currNet, variance };
    }, [auditDataList]);

    const handleExportExcel = () => {
        if (auditDataList.length === 0) return;

        if (activeView === 'detailed') {
            const headers = [
                ['SR NO.', 'STAFF NAME', 'DESIGNATION', 'PREV BASIC', 'CURR BASIC', 'PREV GROSS', 'CURR GROSS', 'PREV EPF', 'CURR EPF', 'PREV ESI', 'CURR ESI', 'PREV TDS', 'CURR TDS', 'PREV NET', 'CURR NET', 'NET VARIANCE']
            ];

            const rows = auditDataList.map((item, idx) => {
                const r = idx + 2;
                const getVal = (s: Salary | undefined, name: string, isE: boolean) => s ? getActualAmount(s, name, isE) : 0;
                
                const pBasic = Math.round(item.previousSalary?.basicSalary || 0);
                const cBasic = Math.round(item.salary.basicSalary || 0);

                const pGross = Math.round(item.previousSalary?.grossSalary || 0);
                const cGross = Math.round(item.salary.grossSalary || 0);

                const pEpf = Math.round(getVal(item.previousSalary, 'EPF', false));
                const cEpf = Math.round(getVal(item.salary, 'EPF', false));

                const pEsi = Math.round(getVal(item.previousSalary, 'ESI', false));
                const cEsi = Math.round(getVal(item.salary, 'ESI', false));

                const pTds = Math.round(getVal(item.previousSalary, 'TDS', false));
                const cTds = Math.round(getVal(item.salary, 'TDS', false));

                const pNet = Math.round(item.previousSalary?.netSalary || 0);
                const cNet = Math.round(item.salary.netSalary || 0);

                return [
                    idx + 1,
                    item.employee?.name.toUpperCase() || 'UNKNOWN',
                    item.employee?.designation.toUpperCase() || 'N/A',
                    pBasic,
                    cBasic,
                    pGross,
                    cGross,
                    pEpf,
                    cEpf,
                    pEsi,
                    cEsi,
                    pTds,
                    cTds,
                    pNet,
                    cNet,
                    { t: 'n', f: `ROUND(O${r}-N${r}, 0)`, v: Math.round(cNet - pNet) }
                ];
            });

            const ws = XLSX.utils.aoa_to_sheet([...headers, ...rows]);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Salary_Audit_Breakdown");
            XLSX.writeFile(wb, `Salary_Audit_Breakdown_${year}_${month}.xlsx`);
            toast({ title: "Excel Breakdown Exported Successfully" });
            return;
        }

        const headers = [
            ['SR NO.', 'STAFF NAME', 'DESIGNATION', 'AUDIT STATE', 'EXPECTED RATE', 'PREV MONTH NET', 'CURRENT MONTH NET', 'VARIANCE', 'PREV ATTENDANCE', 'CURRENT ATTENDANCE']
        ];

        const rows = auditDataList.map((item, idx) => {
            const r = idx + 2;
            const pNet = item.previousSalary ? Math.round(item.previousSalary.netSalary || 0) : 0;
            const cNet = Math.round(item.salary.netSalary || 0);
            const variance = Math.round(item.variance || 0);

            return [
                idx + 1,
                item.employee?.name.toUpperCase() || 'UNKNOWN',
                item.employee?.designation.toUpperCase() || 'N/A',
                item.auditState.status,
                Math.round(item.expectedBase || 0),
                pNet,
                cNet,
                { t: 'n', f: `ROUND(G${r}-F${r}, 0)`, v: variance },
                item.prevAttendance,
                item.currentAttendance
            ];
        });

        const ws = XLSX.utils.aoa_to_sheet([...headers, ...rows]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Salary_Audit_Report");
        XLSX.writeFile(wb, `Salary_Audit_Report_${year}_${month}.xlsx`);
        toast({ title: "Excel Exported Successfully" });
    };

    const handleExportPdf = async () => {
        if (auditDataList.length === 0) return;

        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
        const pageWidth = doc.internal.pageSize.getWidth();

        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text("SALARY AUDIT & VARIANCE JOURNAL", pageWidth / 2, 30, { align: 'center' });
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.text(`CYCLE: ${format(new Date(year, month - 1), 'MMMM yyyy').toUpperCase()} | GENERATED BY: ${currentUserProfile?.displayName || 'SYSTEM'}`, pageWidth / 2, 45, { align: 'center' });

        const head = [['#', 'Staff Identity', 'Audit Status', 'Expected Base', 'Prev Net', 'Current Net', 'Variance', 'Prev Attendance', 'Current Attendance']];
        const body = auditDataList.map((item, idx) => [
            idx + 1,
            `${item.employee?.name || 'Unknown'}\n[${item.employee?.designation || 'N/A'}]`,
            item.auditState.status,
            currencyFormatter.format(item.expectedBase),
            item.previousSalary ? currencyFormatter.format(item.previousSalary.netSalary) : 'N/A',
            currencyFormatter.format(item.salary.netSalary),
            currencyFormatter.format(item.variance),
            item.prevAttendance,
            item.currentAttendance
        ]);

        (doc as any).autoTable({
            head, body, startY: 60, theme: 'grid',
            styles: { fontSize: 8, cellPadding: 4 },
            headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] }
        });

        await generateSecurePdf(firestore, doc, 'Document Export', currentUser?.uid || 'Unknown', currentUserProfile?.branchId || 'Unknown', { approvalStatus: 'Draft' });
        doc.save(`Salary_Audit_Journal_${year}_${month}.pdf`);
        toast({ title: "PDF Exported Successfully" });
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500 text-slate-900">
            <div className="flex items-center justify-between gap-6 flex-wrap no-print">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" onClick={() => router.back()} className="rounded-full h-10 w-10 border shadow-sm text-slate-900"><ChevronLeft className="h-6 w-6" /></Button>
                    <div>
                        <h1 className="text-3xl font-black tracking-tighter uppercase text-slate-900">Salary Audit & Matching</h1>
                        <p className="text-xs text-muted-foreground mt-0.5">Audit trace comparing current cycle to previous month and base structures.</p>
                    </div>
                </div>
                <div className="flex gap-3">
                    <Button variant="outline" className="rounded-2xl font-bold h-12 border-primary/20 text-primary hover:bg-primary/5 shadow-sm" onClick={handleExportPdf} disabled={auditDataList.length === 0}><Download className="mr-2 h-4 w-4" /> Export PDF</Button>

                </div>
            </div>

            <Card className="no-print rounded-[2rem] border-none shadow-xl bg-white/50 backdrop-blur-sm overflow-hidden text-slate-900">
                <CardContent className="p-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 text-slate-900">
                    {isAdmin && (
                        <div className="grid gap-2">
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
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Period Cycle</Label>
                        <div className="flex gap-2">
                            <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
                                <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900 flex-1"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                    {Array.from({ length: 12 }, (_, i) => (<SelectItem key={i + 1} value={String(i + 1)} className="font-bold">{format(new Date(0, i), 'MMMM')}</SelectItem>))}
                                </SelectContent>
                            </Select>
                            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
                                <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900 w-32"><SelectValue /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                    {[2023, 2024, 2025, 2026].map(y => <SelectItem key={y} value={String(y)} className="font-bold">{y}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="grid gap-2">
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
                    <div className="grid gap-2">
                        <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Search Staff</Label>
                        <div className="relative">
                            <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Search name..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="h-11 pl-10 rounded-2xl bg-white border-none shadow-inner font-bold text-slate-900" />
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden print:border-none print:shadow-none bg-white text-slate-900">
                <CardHeader className="bg-slate-900 text-white py-8 flex-row items-center justify-between no-print flex-wrap gap-4">
                    <div>
                        <CardTitle className="text-xl font-black">Audit Verification Desk</CardTitle>
                        <CardDescription className="text-white/60 font-medium">Verify variances, expected structures, and component mismatches side-by-side.</CardDescription>
                    </div>
                    <div className="flex gap-4 items-center">
                        <div className="flex bg-white/10 rounded-2xl p-1 shrink-0">
                            <Button variant="ghost" size="sm" className={cn("rounded-xl h-8 px-4 font-black text-[10px] uppercase text-white hover:bg-white/10", activeView === 'summary' && "bg-white/20 shadow-sm")} onClick={() => setActiveView('summary')}>Summary</Button>
                            <Button variant="ghost" size="sm" className={cn("rounded-xl h-8 px-4 font-black text-[10px] uppercase text-white hover:bg-white/10", activeView === 'detailed' && "bg-white/20 shadow-sm")} onClick={() => setActiveView('detailed')}>Detailed Component Grid</Button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8">
                    <div className="overflow-x-auto rounded-3xl border-2 border-dashed">
                        {activeView === 'summary' ? (
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow className="border-none">
                                        <TableHead className="font-black text-[10px] uppercase pl-6 text-slate-900 w-16">Sr.</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-slate-900">Staff Identity</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-32">Audit State</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-right text-primary w-32">Expected Rate</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-right text-slate-900 w-32">Prev Month Net</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-right text-slate-900 w-32">Current Month Net</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-right text-slate-900 w-32">Variance</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-44">Prev Attendance</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-44 pr-6">Current Attendance</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditDataList.length > 0 ? (
                                        auditDataList.map((item, index) => (
                                            <TableRow key={item.salary.id} className="border-muted/50 hover:bg-muted/10">
                                                <TableCell className="pl-6 py-4 font-bold text-slate-400">{item.employee?.srNo || index + 1}</TableCell>
                                                <TableCell>
                                                    <div className="font-black uppercase tracking-tight text-sm text-slate-900">{item.employee?.name || 'Unknown'}</div>
                                                    <div className="text-[10px] font-bold text-muted-foreground uppercase">{item.employee?.designation}</div>
                                                </TableCell>
                                                <TableCell className="text-center">
                                                    <div className="flex flex-col items-center gap-1">
                                                        <Badge variant="outline" className={cn("text-[8px] font-black uppercase h-4 px-2 border-none", item.auditState.color)}>
                                                            {item.auditState.status}
                                                        </Badge>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-right font-black text-primary">{currencyFormatter.format(item.expectedBase)}</TableCell>
                                                <TableCell className="text-right font-bold text-slate-600">{item.previousSalary ? currencyFormatter.format(item.previousSalary.netSalary) : 'N/A'}</TableCell>
                                                <TableCell className="text-right font-black text-slate-900">
                                                    <SalaryMismatchPopover current={item.salary} previous={item.previousSalary} employee={item.employee} />
                                                </TableCell>
                                                <TableCell className={cn("text-right font-black", item.variance > 0 ? "text-green-600" : item.variance < 0 ? "text-red-600" : "text-slate-600")}>
                                                    {item.variance !== 0 ? `${item.variance > 0 ? '+' : ''}${currencyFormatter.format(item.variance)}` : '0'}
                                                </TableCell>
                                                <TableCell className="text-center font-bold text-xs text-slate-500">{item.prevAttendance}</TableCell>
                                                <TableCell className="text-center font-black text-xs text-slate-900 pr-6">{item.currentAttendance}</TableCell>
                                            </TableRow>
                                        ))
                                    ) : (
                                        <TableRow><TableCell colSpan={9} className="h-64 text-center text-muted-foreground italic font-medium">No approved records matching filters found.</TableCell></TableRow>
                                    )}
                                </TableBody>
                                {auditDataList.length > 0 && (
                                    <TableFooter className="bg-slate-100 border-t-2 border-slate-900">
                                        <TableRow className="font-bold text-base hover:bg-slate-100">
                                            <TableCell colSpan={3} className="text-right py-6 font-black uppercase text-[10px] tracking-widest text-slate-500">Portfolio Aggregate</TableCell>
                                            <TableCell className="text-right font-black text-primary">{currencyFormatter.format(totals.expected)}</TableCell>
                                            <TableCell className="text-right font-bold text-slate-600">{currencyFormatter.format(totals.prevNet)}</TableCell>
                                            <TableCell className="text-right font-black text-slate-900">{currencyFormatter.format(totals.currNet)}</TableCell>
                                            <TableCell className={cn("text-right font-black", totals.variance > 0 ? "text-green-600" : totals.variance < 0 ? "text-red-600" : "text-slate-600")}>
                                                {totals.variance !== 0 ? `${totals.variance > 0 ? '+' : ''}${currencyFormatter.format(totals.variance)}` : '0'}
                                            </TableCell>
                                            <TableCell colSpan={2} />
                                        </TableRow>
                                    </TableFooter>
                                )}
                            </Table>
                        ) : (
                            <Table>
                                <TableHeader className="bg-muted/50">
                                    <TableRow className="border-none">
                                        <TableHead className="font-black text-[10px] uppercase pl-6 text-slate-900 w-16" rowSpan={2}>Sr.</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-slate-900" rowSpan={2}>Staff Identity</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-28 bg-primary/5" colSpan={2}>Basic Salary</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-28" colSpan={2}>Gross Salary</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-28 bg-primary/5" colSpan={2}>EPF Deduction</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-28" colSpan={2}>ESI Deduction</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-28 bg-primary/5" colSpan={2}>TDS Deduction</TableHead>
                                        <TableHead className="font-black text-[10px] uppercase text-center text-slate-900 w-28 pr-6" colSpan={2}>Net Disbursement</TableHead>
                                    </TableRow>
                                    <TableRow className="border-none">
                                        {/* Basic */}
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-500 bg-primary/5">Prev</TableHead>
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-900 bg-primary/5">Curr</TableHead>
                                        {/* Gross */}
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-500">Prev</TableHead>
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-900">Curr</TableHead>
                                        {/* EPF */}
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-500 bg-primary/5">Prev</TableHead>
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-900 bg-primary/5">Curr</TableHead>
                                        {/* ESI */}
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-500">Prev</TableHead>
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-900">Curr</TableHead>
                                        {/* TDS */}
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-500 bg-primary/5">Prev</TableHead>
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-900 bg-primary/5">Curr</TableHead>
                                        {/* Net */}
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-500">Prev</TableHead>
                                        <TableHead className="text-right text-[8px] font-black uppercase text-slate-900 pr-6">Curr</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {auditDataList.length > 0 ? (
                                        auditDataList.map((item, index) => {
                                            const getVal = (s: Salary | undefined, name: string, isE: boolean) => s ? getActualAmount(s, name, isE) : 0;
                                            
                                            const pBasic = item.previousSalary?.basicSalary || 0;
                                            const cBasic = item.salary.basicSalary || 0;

                                            const pGross = item.previousSalary?.grossSalary || 0;
                                            const cGross = item.salary.grossSalary || 0;

                                            const pEpf = getVal(item.previousSalary, 'EPF', false);
                                            const cEpf = getVal(item.salary, 'EPF', false);

                                            const pEsi = getVal(item.previousSalary, 'ESI', false);
                                            const cEsi = getVal(item.salary, 'ESI', false);

                                            const pTds = getVal(item.previousSalary, 'TDS', false);
                                            const cTds = getVal(item.salary, 'TDS', false);

                                            const pNet = item.previousSalary?.netSalary || 0;
                                            const cNet = item.salary.netSalary || 0;

                                            return (
                                                <TableRow key={item.salary.id} className="border-muted/50 hover:bg-muted/10">
                                                    <TableCell className="pl-6 py-4 font-bold text-slate-400">{item.employee?.srNo || index + 1}</TableCell>
                                                    <TableCell>
                                                        <div className="font-black uppercase tracking-tight text-xs text-slate-900">{item.employee?.name || 'Unknown'}</div>
                                                    </TableCell>
                                                    {/* Basic */}
                                                    <TableCell className="text-right text-xs font-bold text-slate-500 bg-primary/5">{currencyFormatter.format(pBasic)}</TableCell>
                                                    <TableCell className={cn("text-right text-xs font-black bg-primary/5", Math.round(pBasic) !== Math.round(cBasic) && "text-red-600")}>{currencyFormatter.format(cBasic)}</TableCell>
                                                    {/* Gross */}
                                                    <TableCell className="text-right text-xs font-bold text-slate-500">{currencyFormatter.format(pGross)}</TableCell>
                                                    <TableCell className={cn("text-right text-xs font-black", Math.round(pGross) !== Math.round(cGross) && "text-red-600")}>{currencyFormatter.format(cGross)}</TableCell>
                                                    {/* EPF */}
                                                    <TableCell className="text-right text-xs font-bold text-slate-500 bg-primary/5">{currencyFormatter.format(pEpf)}</TableCell>
                                                    <TableCell className={cn("text-right text-xs font-black bg-primary/5", Math.round(pEpf) !== Math.round(cEpf) && "text-red-600")}>{currencyFormatter.format(cEpf)}</TableCell>
                                                    {/* ESI */}
                                                    <TableCell className="text-right text-xs font-bold text-slate-500">{currencyFormatter.format(pEsi)}</TableCell>
                                                    <TableCell className={cn("text-right text-xs font-black", Math.round(pEsi) !== Math.round(cEsi) && "text-red-600")}>{currencyFormatter.format(cEsi)}</TableCell>
                                                    {/* TDS */}
                                                    <TableCell className="text-right text-xs font-bold text-slate-500 bg-primary/5">{currencyFormatter.format(pTds)}</TableCell>
                                                    <TableCell className={cn("text-right text-xs font-black bg-primary/5", Math.round(pTds) !== Math.round(cTds) && "text-red-600")}>{currencyFormatter.format(cTds)}</TableCell>
                                                    {/* Net */}
                                                    <TableCell className="text-right text-xs font-bold text-slate-500">{item.previousSalary ? currencyFormatter.format(pNet) : 'N/A'}</TableCell>
                                                    <TableCell className={cn("text-right text-xs font-black pr-6", Math.round(pNet) !== Math.round(cNet) && "text-red-600")}>
                                                        <SalaryMismatchPopover current={item.salary} previous={item.previousSalary} employee={item.employee} />
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    ) : (
                                        <TableRow><TableCell colSpan={14} className="h-64 text-center text-muted-foreground italic font-medium">No approved records matching filters found.</TableCell></TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        )}
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}

export default function SalaryAuditReportPage() {
    return (
        <Suspense fallback={
            <div className="flex h-[60svh] w-full items-center justify-center">
                <div className="flex flex-col items-center gap-4 text-slate-900">
                    <Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" />
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground animate-pulse font-bold">Matching Ledgers...</p>
                </div>
            </div>
        }>
            <SalaryAuditContent />
        </Suspense>
    );
}
