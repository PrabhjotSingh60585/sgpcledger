'use client';
import { useSearchParams } from 'next/navigation';

import * as React from 'react';
import { useData } from '@/context/data-context';
import { buildSalaryHoldPatch, validateScopedBulkApproval } from '@/lib/salary-admin-controls';
import { getPayrollPeriod } from '@/lib/admin-salary-navigation';
import type { Salary, UserProfile, Employee, AdvanceProof, EmployeeGroup } from '@/lib/types';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableFooter,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Trash2, Send, Undo, Edit, PauseCircle, Check, X, AlertCircle, Unlock, Filter, ArrowRight, Lock, Upload, FileText, ExternalLink, Search, RefreshCw, CheckCircle2, ShieldCheck, Loader2, ChevronRight, FileSearch, Scale, Handshake, ShieldAlert, Zap, FileSpreadsheet, Download, QrCode, Printer, Settings2, CalendarDays, Landmark } from 'lucide-react';
import { exportSalariesToExcel, exportSalariesToPdf, exportApprovedSalaryWithQr } from '@/lib/salary-export-helpers';
import { resolveAuthenticatedBranchName } from '@/lib/reporting/report-formatters';
import { useToast } from '@/hooks/use-toast';
import { useFirestore } from '@/firebase';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import { generateSecurePdf } from '@/lib/secure-export';
import {
    DEFAULT_SALARY_PDF_LAYOUT,
    getSalaryPdfDensityScale,
    getSalaryPdfLayoutSettings,
    saveSalaryPdfLayoutSettings,
    type SalaryPdfLayoutSettings,
} from '@/lib/salary-pdf-settings';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { SalaryPdfFormattingDialog } from '@/components/salary/salary-pdf-formatting-dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { SalaryPreviewDialog } from '@/components/salary/salary-preview-dialog';
import { SalaryPdfLayoutControl } from '@/components/salary/salary-pdf-layout-control';
import { PendingSalaryDialog } from '@/components/salary/pending-salary-dialog';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import Image from 'next/image';
import { format, parseISO, isValid, getDaysInMonth } from 'date-fns';
import { cn, isPdf, openDocument } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';


const getActualAmount = (s: Salary | undefined, name: string, isEarning: boolean): number => {
    if (!s) return 0;
    const searchName = name.trim().toLowerCase();
    const val = (v: any) => {
        if (typeof v === 'number') return Math.abs(v);
        if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) return Math.abs(Number(v));
        return 0;
    };

    // 1. Check explicit earnings/deductions component array
    const list = isEarning ? (s.earnings || []) : (s.deductions || []);
    const comp = list.find(c => {
        const cName = (c.name || '').trim().toLowerCase();
        return cName === searchName || cName.includes(searchName) || searchName.includes(cName);
    });
    if (comp && comp.value !== undefined && comp.value !== null) {
        const parsed = val(comp.value);
        if (parsed > 0) return parsed;
    }

    // 2. Direct field checks with fuzzy name matching so previous authorized records show genuine amounts
    if (isEarning) {
        if (searchName.includes('employer') && (searchName.includes('epf') || searchName.includes('pf'))) {
            return val(s.employerEpf);
        }
        if (searchName.includes('employer') && searchName.includes('esi')) {
            return val(s.employerEsi);
        }
        if (searchName.includes('hra') || searchName.includes('house rent')) {
            return val(s.hra || (s as any).hraValue || (s as any).hraAmount);
        }
        if (searchName === 'da' || searchName.includes('dearness')) {
            return val(s.da || (s as any).daValue || (s as any).daAmount);
        }
        if (searchName.includes('medical')) {
            return val(s.medicalAllowance);
        }
        if (searchName.includes('other') || searchName.includes('allowance')) {
            return val(s.otherAllowances);
        }
    } else {
        if (!searchName.includes('employer') && (searchName.includes('epf') || searchName.includes('provident') || searchName === 'pf')) {
            return val(s.epfDeduction || (s as any).epf);
        }
        if (!searchName.includes('employer') && (searchName.includes('esi') || searchName.includes('insurance'))) {
            return val(s.esiDeduction || (s as any).esi);
        }
        if (searchName.includes('tds') || searchName.includes('income tax')) {
            const rawTds = val(s.tdsDeduction || (s as any).tds);
            const otherDeds = val(s.epfDeduction) + val(s.esiDeduction) + val(s.professionalTax) + val(s.recovery) + val(s.advance);
            if (rawTds > 0 && s.totalDeductions !== undefined && s.totalDeductions > 0 && rawTds === s.totalDeductions && otherDeds > 0) {
                return Math.max(0, s.totalDeductions - otherDeds);
            }
            return rawTds;
        }
        if (searchName.includes('professional') || searchName.includes('ptax')) {
            return val(s.professionalTax);
        }
        if (searchName.includes('recovery')) {
            return val(s.recovery);
        }
        if (searchName.includes('advance')) {
            return val(s.advance);
        }
        if (searchName.includes('other') || searchName.includes('deduction')) {
            return val(s.otherDeductions);
        }
    }

    return 0;
};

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
    } catch (e) { }
    return contract.toUpperCase();
};

export const getAuditStatus = (
    current: Salary,
    previous: Salary | undefined,
    employee: Employee | undefined,
    structures: any[] = []
) => {
    if (!previous) {
        return {
            status: 'UNVERIFIED',
            color: 'text-yellow-600 bg-yellow-50/80',
            textClass: 'text-yellow-600',
            dotColor: 'bg-yellow-500',
            bgHeader: 'bg-yellow-600',
            label: 'First Period / Unverified',
            icon: 'warning'
        };
    }

    const isNetMismatch = Math.round(Number(current.netSalary) || 0) !== Math.round(Number(previous.netSalary) || 0);
    if (isNetMismatch) {
        return {
            status: 'UNMATCHED',
            color: 'text-red-500 bg-red-50',
            textClass: 'text-red-600',
            dotColor: 'bg-red-500 animate-pulse',
            bgHeader: 'bg-red-600',
            label: 'Audit Variance Identified',
            icon: 'alert'
        };
    }

    // Check individual components for differences
    const structure = (structures || []).find(s => s.id === employee?.salaryStructureId);

    // Check base amount & basic salary
    if (current.baseAmount !== previous.baseAmount || Math.round(Number(current.basicSalary) || 0) !== Math.round(Number(previous.basicSalary) || 0)) {
        return {
            status: 'SUSPECTED',
            color: 'text-yellow-600 bg-yellow-50',
            textClass: 'text-yellow-600',
            dotColor: 'bg-yellow-500',
            bgHeader: 'bg-yellow-600',
            label: 'Suspected Component Mismatch',
            icon: 'warning'
        };
    }

    // Check earnings
    const earningNames = Array.from(new Set([
        ...(current.earnings || []).map(e => e.name),
        ...(previous.earnings || []).map(e => e.name),
        'Employer EPF', 'Employer ESI', 'HRA', 'DA', 'Medical Allowance'
    ])).filter(n => n.toLowerCase() !== 'basic salary');

    for (const name of earningNames) {
        const cVal = getActualAmount(current, name, true);
        const pVal = getActualAmount(previous, name, true);
        if (Math.round(cVal) !== Math.round(pVal)) {
            return {
                status: 'SUSPECTED',
                color: 'text-yellow-600 bg-yellow-50',
                textClass: 'text-yellow-600',
                dotColor: 'bg-yellow-500',
                bgHeader: 'bg-yellow-600',
                label: 'Suspected Earning Component Variance',
                icon: 'warning'
            };
        }
    }

    // Check deductions
    const deductionNames = Array.from(new Set([
        ...(current.deductions || []).map(d => d.name),
        ...(previous.deductions || []).map(d => d.name),
        'EPF', 'ESI', 'Professional Tax', 'TDS', 'Recovery', 'Advance'
    ]));

    for (const name of deductionNames) {
        const cVal = getActualAmount(current, name, false);
        const pVal = getActualAmount(previous, name, false);
        if (Math.round(cVal) !== Math.round(pVal)) {
            return {
                status: 'SUSPECTED',
                color: 'text-yellow-600 bg-yellow-50',
                textClass: 'text-yellow-600',
                dotColor: 'bg-yellow-500',
                bgHeader: 'bg-yellow-600',
                label: 'Suspected Deduction Component Variance',
                icon: 'warning'
            };
        }
    }

    return {
        status: 'MATCHED',
        color: 'text-green-600 bg-green-50',
        textClass: 'text-green-600',
        dotColor: 'bg-green-500',
        bgHeader: 'bg-green-600',
        label: 'Audit Trace Confirmed',
        icon: 'check'
    };
};

export const SalaryMismatchPopover = ({ current, previous, employee }: { current: Salary, previous?: Salary, employee?: Employee }) => {
    const { salaryStructures } = useData();
    const structure = (salaryStructures || []).find(s => s.id === employee?.salaryStructureId);

    const curPeriod = getPayrollPeriod(current);
    const curYear = curPeriod?.year || new Date().getFullYear();
    const curMonth = curPeriod?.month || new Date().getMonth() + 1;
    const currentTotalDays = Number(current?.totalDays) || getDaysInMonth(new Date(curYear, curMonth - 1));
    const currentPayable = typeof current?.payableDays === 'number' && !isNaN(current.payableDays) && current.payableDays > 0
        ? current.payableDays
        : Math.max(0, currentTotalDays - Number(current?.lwp || 0) - Number(current?.breakDays || 0));
    const currentPresent = Math.max(0, currentTotalDays - (Number(current?.cl || 0) + Number(current?.ml || 0) + Number(current?.lwp || 0) + (Number(current?.breakDays) || 0)));

    const prevPeriod = getPayrollPeriod(previous);
    const prevYear = prevPeriod?.year || curYear;
    const prevMonth = prevPeriod?.month || (curMonth === 1 ? 12 : curMonth - 1);
    const prevTotalDays = previous ? (Number(previous.totalDays) || getDaysInMonth(new Date(prevYear, prevMonth - 1))) : currentTotalDays;
    const prevPayable = previous ? (typeof previous.payableDays === 'number' && !isNaN(previous.payableDays) && previous.payableDays > 0
        ? previous.payableDays
        : Math.max(0, prevTotalDays - Number(previous.lwp || 0) - Number(previous.breakDays || 0))) : currentPayable;
    const prevPresent = previous ? Math.max(0, prevTotalDays - (Number(previous.cl || 0) + Number(previous.ml || 0) + Number(previous.lwp || 0) + (Number(previous.breakDays) || 0))) : currentPresent;
    const prevLossDays = previous ? (Number(previous.lwp || 0) + Number(previous.breakDays || 0)) : 0;
    const currentLossDays = Number(current?.lwp || 0) + Number(current?.breakDays || 0);

    const attendanceTotals = {
        totalCalendar: { expected: currentTotalDays, prev: previous ? prevTotalDays : currentTotalDays, current: currentTotalDays },
        payableDays: { expected: currentTotalDays, prev: previous ? prevPayable : currentTotalDays, current: currentPayable },
        presentDays: { expected: currentTotalDays, prev: previous ? prevPresent : currentTotalDays, current: currentPresent },
        lossDays: { expected: 0, prev: previous ? prevLossDays : 0, current: currentLossDays }
    };

    const attendanceRows: { label: string, current: any, prev: any, expected: any, isMismatch: boolean }[] = [
        { label: 'Total Calendar Days', current: currentTotalDays, prev: previous ? prevTotalDays : currentTotalDays, expected: currentTotalDays, isMismatch: previous ? (currentTotalDays !== prevTotalDays) : false },
        { label: 'Payable Days (Salary Base)', current: currentPayable, prev: previous ? prevPayable : currentTotalDays, expected: currentTotalDays, isMismatch: previous ? (currentPayable !== prevPayable) : false },
        { label: 'Physical Present Days', current: currentPresent, prev: previous ? prevPresent : currentTotalDays, expected: currentTotalDays, isMismatch: false },
        { label: 'Authorized Paid Leaves', current: `${Number(current?.cl || 0)} CL, ${Number(current?.ml || 0)} ML`, prev: previous ? `${Number(previous?.cl || 0)} CL, ${Number(previous?.ml || 0)} ML` : '0 CL, 0 ML', expected: '0 CL, 0 ML', isMismatch: false },
        { label: 'LWP (Unpaid Days)', current: current?.lwp || 0, prev: previous ? (previous.lwp ?? 0) : 0, expected: 0, isMismatch: previous ? ((current?.lwp || 0) !== (previous?.lwp || 0)) : false },
        { label: 'Break Days (89D)', current: current?.breakDays || 0, prev: previous ? (previous.breakDays ?? 0) : 0, expected: 0, isMismatch: previous ? ((current?.breakDays || 0) !== (previous?.breakDays || 0)) : false },
    ];

    const financialRows: { label: string, current: any, prev: any, expected: any, isMismatch: boolean, isHeader?: boolean, isDeduction?: boolean }[] = [
        { label: 'Full Registry Rate', current: currencyFormatter.format(current?.baseAmount || 0), prev: previous ? currencyFormatter.format(previous.baseAmount || 0) : currencyFormatter.format(current?.baseAmount || 0), expected: currencyFormatter.format(current?.baseAmount || 0), isMismatch: previous ? (current?.baseAmount !== previous.baseAmount) : false },
        { label: 'Prorated Basic', current: currencyFormatter.format(current?.basicSalary || 0), prev: previous ? currencyFormatter.format(previous.basicSalary || 0) : currencyFormatter.format(current?.baseAmount || 0), expected: currencyFormatter.format(current?.baseAmount || 0), isMismatch: previous ? (Math.round(Number(current?.basicSalary) || 0) !== Math.round(Number(previous.basicSalary) || 0)) : false },
    ];

    const earningNames = Array.from(new Set([
        ...(current?.earnings || []).map(e => e.name),
        ...(previous?.earnings || []).map(e => e.name),
        'HRA', 'DA', 'Medical Allowance', 'Employer EPF', 'Employer ESI', 'Other Allowances'
    ])).filter(n => n.toLowerCase() !== 'basic salary');

    earningNames.forEach(name => {
        const cVal = getActualAmount(current, name, true);
        const pVal = previous ? getActualAmount(previous, name, true) : 0;
        let eVal = 0;
        if (structure && structure.earnings) {
            const comp = structure.earnings.find(x => x.name.toLowerCase() === name.toLowerCase());
            if (comp) eVal = comp.calculationType === 'Percentage' ? ((current?.baseAmount || 0) * comp.value / 100) : comp.value;
        }

        if (Math.round(cVal) !== 0 || Math.round(pVal) !== 0 || Math.round(eVal) !== 0) {
            financialRows.push({
                label: name,
                current: currencyFormatter.format(cVal),
                prev: previous ? currencyFormatter.format(pVal) : currencyFormatter.format(eVal || cVal),
                expected: currencyFormatter.format(eVal || cVal),
                isMismatch: previous ? (Math.round(cVal) !== Math.round(pVal)) : false
            });
        }
    });

    // Compute expected Gross
    let expectedGrossAmount = current?.baseAmount || 0;
    if (structure && structure.earnings) {
        structure.earnings.forEach(comp => {
            if (comp.name.toLowerCase() !== 'basic salary') {
                const addVal = comp.calculationType === 'Percentage' ? ((current?.baseAmount || 0) * comp.value / 100) : comp.value;
                expectedGrossAmount += addVal;
            }
        });
    } else {
        expectedGrossAmount = Number(current?.grossSalary) || Number(current?.baseAmount) || 0;
    }

    const prevGrossAmount = previous ? (Number(previous.grossSalary) || expectedGrossAmount) : expectedGrossAmount;

    // Precise Double-Entry Arithmetic: Gross must equal Prorated Basic + Earnings, Deductions must equal sum of Deductions, and Net must equal Gross - Deductions
    const currentGrossAmount = (current?.earnings && current.earnings.length > 0)
        ? (Number(current?.basicSalary || 0) + (current.earnings || []).reduce((sum, e) => sum + (Number(e.value) || 0), 0))
        : (Number(current?.grossSalary) || Number(current?.basicSalary) || Number(current?.baseAmount) || 0);

    financialRows.push({
        label: 'GROSS AUTHORIZED',
        current: currencyFormatter.format(currentGrossAmount),
        prev: previous ? currencyFormatter.format(prevGrossAmount) : currencyFormatter.format(expectedGrossAmount),
        expected: currencyFormatter.format(expectedGrossAmount),
        isMismatch: previous ? (Math.round(currentGrossAmount) !== Math.round(prevGrossAmount)) : false,
        isHeader: true
    });

    const deductionNames = Array.from(new Set([
        ...(current?.deductions || []).map(d => d.name),
        ...(previous?.deductions || []).map(d => d.name),
        'EPF', 'ESI', 'TDS', 'Advance', 'Professional Tax', 'Recovery', 'Other Deductions'
    ]));

    deductionNames.forEach(name => {
        const cVal = getActualAmount(current, name, false);
        const pVal = previous ? getActualAmount(previous, name, false) : 0;
        let eVal = 0;
        if (structure && structure.deductions) {
            const comp = structure.deductions.find(x => x.name.toLowerCase() === name.toLowerCase());
            if (comp) eVal = comp.calculationType === 'Percentage' ? ((current?.baseAmount || 0) * comp.value / 100) : comp.value;
        }

        if (Math.round(cVal) !== 0 || Math.round(pVal) !== 0 || Math.round(eVal) !== 0) {
            financialRows.push({
                label: name,
                current: currencyFormatter.format(cVal),
                prev: previous ? currencyFormatter.format(pVal) : currencyFormatter.format(eVal || cVal),
                expected: currencyFormatter.format(eVal || cVal),
                isMismatch: previous ? (Math.round(cVal) !== Math.round(pVal)) : false,
                isDeduction: true,
            });
        }
    });

    const totalDeductionsExpected = financialRows
        .filter(r => r.isDeduction)
        .reduce((sum, r) => sum + (parseFloat(String(r.expected).replace(/[^0-9.-]+/g, '')) || 0), 0);
    const totalDeductionsPrev = previous
        ? financialRows
            .filter(r => r.isDeduction)
            .reduce((sum, r) => sum + (parseFloat(String(r.prev).replace(/[^0-9.-]+/g, '')) || 0), 0)
        : totalDeductionsExpected;
    const totalDeductionsCurrent = financialRows
        .filter(r => r.isDeduction)
        .reduce((sum, r) => sum + (parseFloat(String(r.current).replace(/[^0-9.-]+/g, '')) || 0), 0);

    if (financialRows.some(r => r.isDeduction)) {
        financialRows.push({
            label: 'TOTAL DEDUCTIONS',
            expected: currencyFormatter.format(totalDeductionsExpected),
            prev: previous ? currencyFormatter.format(totalDeductionsPrev) : currencyFormatter.format(totalDeductionsExpected),
            current: currencyFormatter.format(totalDeductionsCurrent),
            isMismatch: previous ? Math.round(totalDeductionsCurrent) !== Math.round(totalDeductionsPrev) : false,
            isHeader: true,
            isDeduction: true,
        });
    }

    // Accurate Net Payable Disbursement arithmetic
    const expectedNetDisbursement = Math.max(0, expectedGrossAmount - totalDeductionsExpected);
    const prevNetDisbursement = previous ? (Number(previous.netSalary) || Math.max(0, prevGrossAmount - totalDeductionsPrev)) : expectedNetDisbursement;
    // Calculate mathematically exact current Net: Gross Authorized minus Total Deductions
    const currentNetDisbursement = Math.max(0, currentGrossAmount - totalDeductionsCurrent);

    financialRows.push({
        label: 'NET PAYABLE DISBURSEMENT',
        expected: currencyFormatter.format(expectedNetDisbursement),
        prev: previous ? currencyFormatter.format(prevNetDisbursement) : currencyFormatter.format(expectedNetDisbursement),
        current: currencyFormatter.format(currentNetDisbursement),
        isMismatch: previous ? (Math.round(currentNetDisbursement) !== Math.round(prevNetDisbursement)) : false,
        isHeader: true,
    });

    const auditState = getAuditStatus(current, previous, employee, salaryStructures || []);
    const [open, setOpen] = React.useState(false);

    const netMismatch = auditState.status === 'UNMATCHED' || auditState.status === 'SUSPECTED';

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setOpen(true); }}
                    className="flex items-center gap-2 cursor-pointer group text-left focus:outline-none"
                >
                    <span className={cn("font-black text-sm decoration-dotted underline underline-offset-4", auditState.textClass)}>
                        {currencyFormatter.format(current.netSalary)}
                    </span>
                    <div className={cn("h-2.5 w-2.5 rounded-full shadow-sm", auditState.dotColor)} />
                </button>
            </DialogTrigger>
            <DialogContent
                className="w-[96vw] max-w-5xl max-h-[90vh] h-auto my-auto rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 p-0 overflow-hidden bg-white dark:bg-slate-900 flex flex-col min-h-0"
                onClick={(e) => e.stopPropagation()}
            >
                <DialogHeader className={cn("p-4 md:p-5 text-white shrink-0 text-left sticky top-0 z-30 shadow-sm", auditState.bgHeader)}>
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pr-10">
                        <div className="space-y-1">
                            <DialogTitle className="text-lg md:text-xl font-black uppercase tracking-[0.12em] flex items-center gap-2.5 text-white">
                                {auditState.icon === 'alert' && <AlertCircle className="h-5 w-5 md:h-6 md:w-6" />}
                                {auditState.icon === 'warning' && <ShieldAlert className="h-5 w-5 md:h-6 md:w-6" />}
                                {auditState.icon === 'check' && <CheckCircle2 className="h-5 w-5 md:h-6 md:w-6" />}
                                {auditState.label} · AUDIT REVIEW
                            </DialogTitle>
                            <DialogDescription className="text-[10px] md:text-xs font-semibold text-white/90 uppercase tracking-wider">
                                Comparison Matrix: Expected (Full Rate) | Previously Authorized | Current Audit Cycle
                            </DialogDescription>
                        </div>
                        <div className="flex items-center gap-2 self-start sm:self-auto">
                            <Badge className="bg-white/20 border-white/20 text-white font-black uppercase px-3 py-1 text-[11px] tracking-wider">
                                {employee?.name} {employee?.employeeId ? `(${employee.employeeId})` : ''}
                            </Badge>
                        </div>
                    </div>
                </DialogHeader>

                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 md:p-5 space-y-4">
                    {/* Top Net Settlement Highlight Ribbon */}
                    <div className={cn(
                        "rounded-2xl p-3 md:p-4 border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3",
                        netMismatch ? "bg-rose-50/80 border-rose-200 text-rose-950" : "bg-emerald-50/80 border-emerald-200 text-emerald-950"
                    )}>
                        <div className="flex items-center gap-3">
                            <div className={cn("h-10 w-10 rounded-xl flex items-center justify-center font-black text-white shrink-0", netMismatch ? "bg-rose-600" : "bg-emerald-600")}>
                                ₹
                            </div>
                            <div>
                                <div className="text-xs font-black uppercase tracking-wider">
                                    Current Cycle Net Disbursement: <span className="text-base md:text-lg font-black">{currencyFormatter.format(current?.netSalary || 0)}</span>
                                </div>
                                <div className="text-[11px] font-medium opacity-80">
                                    Previous Cycle: {previous ? currencyFormatter.format(previous.netSalary || 0) : `${currencyFormatter.format(expectedNetDisbursement)} (Base)`} · Variance: {previous ? currencyFormatter.format((current?.netSalary || 0) - (previous?.netSalary || 0)) : currencyFormatter.format((current?.netSalary || 0) - expectedNetDisbursement)}
                                </div>
                            </div>
                        </div>
                        <Badge variant="outline" className={cn("font-bold text-xs uppercase px-3 py-1", netMismatch ? "border-rose-300 text-rose-800 bg-white" : "border-emerald-300 text-emerald-800 bg-white")}>
                            {auditState.status === 'MATCHED' ? 'Proration & Allowances Verified' : 'Variance Detected for Audit'}
                        </Badge>
                    </div>

                    {/* Dual-Column Matrix Layout: Left Column = Attendance Logic, Right Column = Financial Matrix */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* 1. Attendance Logic Column */}
                        <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3 md:p-4 flex flex-col justify-between">
                            <div>
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
                                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                                        <CalendarDays className="h-4 w-4 text-primary" /> Attendance & Days Logic
                                    </h4>
                                    <span className="text-[10px] font-bold text-slate-500">Days Verification</span>
                                </div>
                                <Table className="w-full">
                                    <TableHeader>
                                        <TableRow className="border-b border-slate-200 text-[10px] uppercase font-black text-slate-600">
                                            <TableHead className="h-8 p-1.5 pl-2 text-slate-700">Parameter</TableHead>
                                            <TableHead className="h-8 p-1.5 text-right text-primary">Expected</TableHead>
                                            <TableHead className="h-8 p-1.5 text-right text-slate-600">Prev</TableHead>
                                            <TableHead className="h-8 p-1.5 pr-2 text-right text-slate-900">Current</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {attendanceRows.map((row, i) => (
                                            <TableRow key={i} className="border-b border-slate-100 hover:bg-white/80 transition-colors">
                                                <TableCell className="p-1.5 pl-2 text-xs font-bold text-slate-700">{row.label}</TableCell>
                                                <TableCell className="p-1.5 text-right text-xs font-bold text-primary/70">{row.expected}</TableCell>
                                                <TableCell className="p-1.5 text-right text-xs font-medium text-slate-500 italic">{row.prev}</TableCell>
                                                <TableCell className={cn("p-1.5 pr-2 text-right text-xs font-black", row.isMismatch ? "text-rose-600 bg-rose-50/60 font-black" : "text-slate-900")}>
                                                    {row.current}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                    <TableFooter>
                                        <TableRow className="bg-slate-100 font-black text-slate-900 border-t-2 border-slate-300">
                                            <TableCell className="p-2 pl-2 text-xs uppercase font-black">Total Payable Days</TableCell>
                                            <TableCell className="p-2 text-right text-xs font-black text-primary font-mono">{attendanceTotals.payableDays.expected} D</TableCell>
                                            <TableCell className="p-2 text-right text-xs font-black text-slate-700 font-mono">{attendanceTotals.payableDays.prev} D</TableCell>
                                            <TableCell className="p-2 pr-2 text-right text-xs font-black text-slate-900 font-mono">{attendanceTotals.payableDays.current} D</TableCell>
                                        </TableRow>
                                        <TableRow className="bg-slate-50 font-bold text-slate-700 border-t border-slate-200">
                                            <TableCell className="p-1.5 pl-2 text-[11px] uppercase">Total Loss / LWP</TableCell>
                                            <TableCell className="p-1.5 text-right text-[11px] font-bold text-primary/70 font-mono">{attendanceTotals.lossDays.expected} D</TableCell>
                                            <TableCell className="p-1.5 text-right text-[11px] font-bold text-slate-600 font-mono">{attendanceTotals.lossDays.prev} D</TableCell>
                                            <TableCell className={cn("p-1.5 pr-2 text-right text-[11px] font-black font-mono", attendanceTotals.lossDays.current > 0 ? "text-rose-600" : "text-emerald-700")}>
                                                {attendanceTotals.lossDays.current} D
                                            </TableCell>
                                        </TableRow>
                                    </TableFooter>
                                </Table>
                            </div>
                            <div className="mt-3 pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] font-bold text-slate-600">
                                <span>Physical Ratio: {currentTotalDays > 0 ? `${Math.round((currentPresent / currentTotalDays) * 100)}%` : '0%'}</span>
                                <span className={cn(Number(current?.lwp || 0) > 0 ? "text-amber-700 font-black" : "text-emerald-700 font-black")}>
                                    {Number(current?.lwp || 0) > 0 ? `${current?.lwp} Unpaid LWP Day(s)` : '0 LWP / Zero Loss'}
                                </span>
                            </div>
                        </div>

                        {/* 2. Financial Matrix Column */}
                        <div className="rounded-2xl border border-slate-200 bg-white p-3 md:p-4 flex flex-col justify-between shadow-xs">
                            <div>
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
                                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-2">
                                        <Landmark className="h-4 w-4 text-emerald-600" /> Financial Breakdown (INR)
                                    </h4>
                                    <span className="text-[10px] font-bold text-slate-500">Prorated & Allowances</span>
                                </div>
                                <Table className="w-full">
                                    <TableHeader>
                                        <TableRow className="border-b border-slate-200 text-[10px] uppercase font-black text-slate-600">
                                            <TableHead className="h-8 p-1.5 pl-2 text-slate-700">Salary Component</TableHead>
                                            <TableHead className="h-8 p-1.5 text-right text-primary">Expected</TableHead>
                                            <TableHead className="h-8 p-1.5 text-right text-slate-600">Prev</TableHead>
                                            <TableHead className="h-8 p-1.5 pr-2 text-right text-slate-900">Current</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {financialRows.map((row, i) => (
                                            <TableRow key={i} className={cn(
                                                "border-b border-slate-100 hover:bg-slate-50/60 transition-colors",
                                                row.isHeader && "bg-primary/5 font-black",
                                                row.isDeduction && "text-rose-700"
                                            )}>
                                                <TableCell className={cn(
                                                    "p-1.5 pl-2 text-xs",
                                                    row.isHeader ? (row.isDeduction ? "font-black text-rose-700 uppercase" : "font-black text-primary uppercase") : row.isDeduction ? "font-bold text-rose-700" : "font-bold text-slate-700"
                                                )}>
                                                    {row.isDeduction && !row.isHeader ? `- ${row.label}` : row.label}
                                                </TableCell>
                                                <TableCell className="p-1.5 text-right text-xs font-bold text-primary/70">{row.expected}</TableCell>
                                                <TableCell className="p-1.5 text-right text-xs font-medium text-slate-500 italic">{row.prev}</TableCell>
                                                <TableCell className={cn(
                                                    "p-1.5 pr-2 text-right text-xs font-black",
                                                    row.isMismatch ? "text-rose-600 bg-rose-50/60 font-black" : row.isHeader ? "text-primary text-sm font-black" : "text-slate-900"
                                                )}>
                                                    {row.current}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                    <TableFooter>
                                        <TableRow className="bg-emerald-50/90 font-black text-slate-900 border-t-2 border-emerald-400">
                                            <TableCell className="p-2 pl-2 text-xs uppercase text-emerald-950 font-black">Net Disbursement</TableCell>
                                            <TableCell className="p-2 text-right text-xs font-black text-primary font-mono">{currencyFormatter.format(expectedNetDisbursement)}</TableCell>
                                            <TableCell className="p-2 text-right text-xs font-black text-slate-700 font-mono">{previous ? currencyFormatter.format(prevNetDisbursement) : currencyFormatter.format(expectedNetDisbursement)}</TableCell>
                                            <TableCell className="p-2 pr-2 text-right text-sm font-black text-emerald-700 font-mono">{currencyFormatter.format(currentNetDisbursement)}</TableCell>
                                        </TableRow>
                                    </TableFooter>
                                </Table>
                            </div>
                            <div className="mt-3 pt-2 border-t border-slate-200 bg-slate-50/90 p-3 rounded-2xl border border-slate-200">
                                <div className="grid grid-cols-3 gap-2 text-center">
                                    <div className="p-2 rounded-xl bg-white border border-slate-200 shadow-xs">
                                        <span className="text-[9px] font-black uppercase tracking-wider text-primary">Expected Disbursement</span>
                                        <p className="text-xs md:text-sm font-black font-mono text-slate-900 mt-0.5">{currencyFormatter.format(expectedNetDisbursement)}</p>
                                    </div>
                                    <div className="p-2 rounded-xl bg-white border border-slate-200 shadow-xs">
                                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-600">Previous Disbursement</span>
                                        <p className="text-xs md:text-sm font-black font-mono text-slate-700 mt-0.5">
                                            {previous ? currencyFormatter.format(prevNetDisbursement) : currencyFormatter.format(expectedNetDisbursement)}
                                        </p>
                                    </div>
                                    <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-300 shadow-xs">
                                        <span className="text-[9px] font-black uppercase tracking-wider text-emerald-800">Current Net Disbursement</span>
                                        <p className="text-xs md:text-sm font-black font-mono text-emerald-700 mt-0.5">{currencyFormatter.format(currentNetDisbursement)}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="p-3 md:p-4 bg-slate-50 border-t flex flex-wrap justify-between items-center px-6 text-slate-900 shrink-0 sticky bottom-0 z-30">
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 italic">
                        Institutional Audit Verification System v1.0
                    </p>
                    <Button variant="default" size="sm" onClick={() => setOpen(false)} className="rounded-xl font-bold text-xs h-8 px-5 bg-slate-900 hover:bg-slate-800 text-white shadow-xs">
                        Close Audit Review
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};

function HoldSalaryDialog({ salary, onConfirm }: { salary: Salary, onConfirm: (reason: string) => void }) {
    const [reason, setReason] = React.useState('');
    const [open, setOpen] = React.useState(false);
    const handleConfirm = () => { onConfirm(reason); setOpen(false); setReason(''); };
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button type="button" className="h-8 rounded-xl font-bold px-4 text-[10px] uppercase border border-amber-200 text-amber-600 hover:bg-amber-50 flex items-center" onClick={(e) => e.stopPropagation()}><PauseCircle className="mr-2 h-3.5 w-3.5" />Hold</button>
            </DialogTrigger>
            <DialogContent className="rounded-[2.5rem] border-none shadow-2xl text-slate-900">
                <DialogHeader><DialogTitle className="text-xl font-black">Move to Hold Queue</DialogTitle><DialogDescription className="font-medium text-sm">Placing this salary on hold will notify the branch.</DialogDescription></DialogHeader>
                <div className="grid gap-4 py-6">
                    <div className="grid gap-2"><Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Internal Audit Note</Label><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g., Awaiting SGPC Ledger clearance." className="rounded-2xl bg-muted/50 border-none p-4 resize-none font-medium" rows={4} /></div>
                </div>
                <DialogFooter><Button variant="ghost" className="rounded-xl font-bold h-12 px-8" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={handleConfirm} disabled={!reason} className="rounded-xl font-black px-8 shadow-lg bg-primary text-white">Confirm Action</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function GroupEvidenceHub({ group }: { group: EmployeeGroup }) {
    const { updateEmployeeGroup } = useData();
    const { toast } = useToast();
    const [open, setOpen] = React.useState(false);
    const fileInputRef = React.useRef<HTMLInputElement>(null);
    const [isSaving, setIsSaving] = React.useState(false);

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files) return;
        setIsSaving(true);
        try {
            const newProofs: AdvanceProof[] = [];
            for (const file of Array.from(files)) {
                const reader = new FileReader();
                const dataUrl = await new Promise<string>(resolve => {
                    reader.onload = ev => resolve(ev.target?.result as string);
                    reader.readAsDataURL(file);
                });
                newProofs.push({ dataUrl, fileType: file.type, fileName: file.name });
            }
            await updateEmployeeGroup(group.id, { proofs: [...(group.proofs || []), ...newProofs] });
            toast({ title: "Evidence Updated", description: "Department files synced." });
        } finally { setIsSaving(false); if (fileInputRef.current) fileInputRef.current.value = ''; }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button variant="outline" className="rounded-xl font-black text-[10px] uppercase border-primary/20 text-primary hover:bg-primary/5 h-11 px-6 shadow-sm">
                    <FileSearch className="mr-2 h-4 w-4" /> Group Evidence
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[1200px] h-[90vh] max-h-[95vh] rounded-[3rem] border-none shadow-2xl p-0 overflow-hidden text-slate-900">
                <DialogHeader className="p-8 bg-primary/5 border-b shrink-0">
                    <DialogTitle className="text-2xl font-black">Audit Evidence: {group.name}</DialogTitle>
                    <DialogDescription className="font-medium">Supporting documents for this department.</DialogDescription>
                </DialogHeader>
                <div className="p-8 space-y-8 h-full flex flex-col overflow-hidden text-slate-900">
                    <Button className="rounded-2xl h-12 font-black uppercase text-xs shadow-lg shrink-0 text-white bg-primary" onClick={() => fileInputRef.current?.click()} disabled={isSaving}>
                        {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                        Upload New Scan
                    </Button>
                    <input type="file" ref={fileInputRef} className="hidden" multiple accept="image/*,.pdf" onChange={handleUpload} />
                    <ScrollArea className="flex-1 border-2 border-dashed rounded-3xl p-6 bg-muted/5">
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 text-slate-900">
                            {group.proofs && group.proofs.length > 0 ? group.proofs.map((p, i) => (
                                <button key={i} className="relative aspect-square rounded-2xl overflow-hidden border-2 border-primary/5 shadow-md group hover:scale-105 transition-all" onClick={() => openDocument(p.dataUrl)}>
                                    {isPdf(p.dataUrl, p.fileName, p.fileType) ? <div className="w-full h-full flex flex-col items-center justify-center bg-white"><FileText className="h-12 w-12 text-primary/40" /><span className="text-[9px] font-black uppercase mt-2 px-2 truncate w-full text-center">{p.fileName}</span></div> : <Image src={p.dataUrl} alt="Doc" fill className="object-cover" />}
                                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"><ExternalLink className="h-6 w-6 text-white" /></div>
                                </button>
                            )) : <div className="col-span-full h-64 flex flex-col items-center justify-center text-muted-foreground opacity-30"><FileSearch className="h-16 w-16 mb-4" /><p className="text-[10px] font-black uppercase tracking-widest">No files logged</p></div>}
                        </div>
                    </ScrollArea>
                </div>
                <DialogFooter className="p-8 bg-muted/10 border-t shrink-0"><Button variant="ghost" className="rounded-xl font-bold px-8 h-12" onClick={() => setOpen(false)}>Close Hub</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export const SalaryTable = ({
    salaries,
    allSalaries,
    getEmployee,
    onAction,
    actions,
    showCreatedBy,
    canDelete,
    getUserName,
    onRowClick,
    selectedRowId,
}: {
    salaries: Salary[],
    allSalaries: Salary[],
    getEmployee: (id: string) => Employee | undefined,
    onAction: (salaryId: string, action: string, reason?: string) => void,
    actions: string[],
    showCreatedBy?: boolean;
    canDelete?: (salary: Salary) => boolean;
    getUserName?: (id: string) => string;
    onRowClick?: (id: string) => void;
    selectedRowId?: string | null;
}) => {
    const { salaryStructures } = useData();

    return (
        <div className="overflow-x-auto rounded-[2rem] border-2 border-dashed bg-white custom-scrollbar text-slate-900">
            <Table className="text-slate-900">
                <TableHeader className="bg-muted/50 border-none text-slate-900">
                    <TableRow className="border-none hover:bg-muted/50 text-slate-900">
                        {showCreatedBy && <TableHead className="text-[10px] font-black uppercase tracking-widest pl-6 text-slate-900">Branch Hub</TableHead>}
                        <TableHead className={cn("text-[10px] font-black uppercase tracking-widest text-slate-900", !showCreatedBy && "pl-6")}>Sr. No.</TableHead>
                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-slate-900">Employee Identity</TableHead>
                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-center text-slate-900">Period</TableHead>
                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-center text-slate-900">Audit Att.</TableHead>
                        <TableHead className='text-right text-[10px] font-black uppercase tracking-widest text-slate-900'>Net Disbursement</TableHead>
                        <TableHead className="text-[10px] font-black uppercase tracking-widest text-center text-slate-900">Audit State</TableHead>
                        <TableHead className="text-right text-[10px] font-black uppercase tracking-widest pr-6 text-slate-900">Audit Control</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody className="text-slate-900">
                    {salaries.length > 0 ? (
                        salaries.map((salary, index) => {
                            const employee = getEmployee(salary.employeeId);
                            const curPeriod = getPayrollPeriod(salary);
                            const curOrdinal = curPeriod ? curPeriod.year * 12 + curPeriod.month : -1;
                            const prevMonth = curPeriod ? (curPeriod.month === 1 ? 12 : curPeriod.month - 1) : 0;
                            const prevYear = curPeriod ? (curPeriod.month === 1 ? curPeriod.year - 1 : curPeriod.year) : 0;
                            const previousSalary = (allSalaries || []).find(s => { const p = getPayrollPeriod(s); return s.employeeId === salary.employeeId && p !== null && p.month === prevMonth && p.year === prevYear && s.status === 'approved'; })
                                || (allSalaries || []).find(s => { const p = getPayrollPeriod(s); return s.employeeId === salary.employeeId && p !== null && p.month === prevMonth && p.year === prevYear; })
                                || (allSalaries || []).filter(s => { const p = getPayrollPeriod(s); return s.employeeId === salary.employeeId && s.status === 'approved' && p !== null && (p.year * 12 + p.month) < curOrdinal; }).sort((a, b) => { const pa = getPayrollPeriod(a); const pb = getPayrollPeriod(b); return ((pb?.year || 0) * 12 + (pb?.month || 0)) - ((pa?.year || 0) * 12 + (pa?.month || 0)); })[0]
                                || (allSalaries || []).filter(s => { const p = getPayrollPeriod(s); return s.employeeId === salary.employeeId && p !== null && (p.year * 12 + p.month) < curOrdinal; }).sort((a, b) => { const pa = getPayrollPeriod(a); const pb = getPayrollPeriod(b); return ((pb?.year || 0) * 12 + (pb?.month || 0)) - ((pa?.year || 0) * 12 + (pa?.month || 0)); })[0];

                            const totalDaysVal = Number(salary.totalDays) || getDaysInMonth(new Date(curPeriod?.year || new Date().getFullYear(), (curPeriod?.month || new Date().getMonth() + 1) - 1));
                            // SGPC Payroll Rule: Casual Leave (CL) and Medical Leave (ML) are PAID AUTHORIZED LEAVES and must NEVER reduce payable days!
                            const payableDaysVal = (salary.payableDays !== undefined && salary.payableDays !== null && !isNaN(Number(salary.payableDays)) && Number(salary.payableDays) > 0)
                                ? Number(salary.payableDays)
                                : Math.max(0, totalDaysVal - (Number(salary.lwp || 0) + Number(salary.breakDays || 0)));

                            const auditState = getAuditStatus(salary, previousSalary, employee, salaryStructures);

                            return (
                                <TableRow key={salary.id} onClick={() => onRowClick?.(salary.id)} className={cn("border-muted/50 transition-all cursor-pointer hover:bg-muted/10", selectedRowId === salary.id && "bg-primary/5")}>
                                    {showCreatedBy && <TableCell className="pl-6"><div className="flex flex-col items-start gap-1"><Badge variant="outline" className="text-[9px] font-black uppercase border-primary/20 text-primary bg-primary/5 px-2">{getUserName ? getUserName(salary.branchId || salary.createdBy) : ''}</Badge><span className="font-mono text-[9px] text-muted-foreground">{salary.branchId || 'No branch ID'}</span></div></TableCell>}
                                    <TableCell className={cn("font-black text-xs text-muted-foreground", !showCreatedBy && "pl-6")}>{index + 1}</TableCell>
                                    <TableCell>
                                        <div className="font-black uppercase tracking-tight text-sm text-slate-900">{employee?.name || 'Unknown'}</div>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-[10px] font-bold text-muted-foreground/60 uppercase tracking-tighter">{employee?.designation}</span>
                                            {employee && <span className="text-[8px] font-black text-primary/60 uppercase">{getExpiryLabel(employee)}</span>}
                                            {salary.status === 'pending' && salary.pendingReason && (<Badge variant="destructive" className='h-3.5 text-[8px] font-black uppercase tracking-tighter'>Held: {salary.pendingReason}</Badge>)}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center font-bold text-xs text-slate-900">{curPeriod ? `${curPeriod.month}/${curPeriod.year}` : String(salary.month ?? 'Unknown')}</TableCell>
                                    <TableCell className="text-center">
                                        <div className="flex flex-col items-center gap-0.5">
                                            <span className="text-[11px] font-black text-slate-900 tracking-tight">{payableDaysVal} / {totalDaysVal}D</span>
                                            <div className="flex flex-wrap items-center justify-center gap-0.5">
                                                {Number(salary.cl || 0) > 0 && <span className="text-[7.5px] font-black text-emerald-700 bg-emerald-50 px-1 rounded border border-emerald-200">+{salary.cl} CL</span>}
                                                {Number(salary.ml || 0) > 0 && <span className="text-[7.5px] font-black text-blue-700 bg-blue-50 px-1 rounded border border-blue-200">+{salary.ml} ML</span>}
                                                {Number(salary.lwp || 0) > 0 && <span className="text-[7.5px] font-black text-red-700 bg-red-50 px-1 rounded border border-red-200">{salary.lwp} LWP</span>}
                                                {Number(salary.breakDays || 0) > 0 && <span className="text-[7.5px] font-black text-amber-700 bg-amber-50 px-1 rounded border border-amber-200">{salary.breakDays} Brk</span>}
                                                {Number(salary.cl || 0) === 0 && Number(salary.ml || 0) === 0 && Number(salary.lwp || 0) === 0 && Number(salary.breakDays || 0) === 0 && <span className="text-[7.5px] font-bold text-slate-400 uppercase">Full</span>}
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className='text-right font-black text-slate-900'>
                                        <div className="flex items-center justify-end gap-2 text-slate-900">
                                            <SalaryMismatchPopover current={salary} previous={previousSalary} employee={employee} />
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center">
                                        <div className="flex flex-col items-center gap-1">
                                            <Badge variant={salary.status === 'draft' || salary.status === 'review' ? 'outline' : salary.status === 'submitted' ? 'secondary' : salary.status === 'approved' ? 'default' : 'destructive'} className="text-[8px] font-black uppercase h-4 px-2">{salary.status === 'submitted' ? 'READY' : salary.status}</Badge>
                                            <Badge variant="outline" className={cn("text-[7px] font-black uppercase h-3.5 px-1 border-none", auditState.color)}>
                                                {auditState.status}
                                            </Badge>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right pr-6" onClick={(e) => e.stopPropagation()}>
                                        <div className="flex justify-end gap-2 text-slate-900">
                                            {actions.includes('preview') && employee && <SalaryPreviewDialog salary={salary} employee={employee} />}
                                            {actions.includes('lock') && !salary.isLocked && <Button variant="outline" size="sm" className="h-8 rounded-lg border-amber-300 text-amber-700" onClick={() => onAction(salary.id, 'lock')}><Lock className="mr-1.5 h-3.5 w-3.5" />Lock</Button>}
                                            {actions.includes('unlock') && salary.isLocked && <Button variant="outline" size="sm" className="h-8 rounded-lg border-emerald-300 text-emerald-700" onClick={() => onAction(salary.id, 'unlock')}><Unlock className="mr-1.5 h-3.5 w-3.5" />Unlock</Button>}
                                            {actions.includes('approve') && <Button variant="default" size="sm" className="h-8 rounded-xl font-black text-[9px] uppercase shadow-md active:scale-95 bg-primary text-white" onClick={() => onAction(salary.id, 'approve')}><Check className="mr-2 h-3.5 w-3.5" /> Approve</Button>}
                                            {actions.includes('submit') && <Button variant="outline" size="sm" className="h-8 rounded-xl font-black text-[10px] uppercase border-primary/20 text-primary hover:bg-primary/5" onClick={() => onAction(salary.id, 'submit')}><Send className="mr-2 h-3.5 w-3.5" /> Submit</Button>}
                                            {actions.includes('reject') && <Button variant="destructive" size="sm" className="h-8 rounded-xl font-black text-[10px] uppercase shadow-md" onClick={() => onAction(salary.id, 'reject')}><X className="mr-2 h-3.5 w-3.5" /> Reject</Button>}
                                            {actions.includes('hold') && <HoldSalaryDialog salary={salary} onConfirm={(reason) => onAction(salary.id, 'hold', reason)} />}
                                            {actions.includes('retract') && <Button variant="outline" size="sm" className="h-8 rounded-xl font-bold h-8 text-[10px] uppercase text-muted-foreground hover:bg-muted" onClick={() => onAction(salary.id, 'retract')}><Undo className="mr-2 h-4 w-4" /> Retract</Button>}
                                            {actions.includes('override') && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-8 rounded-xl font-black text-[9px] uppercase border-amber-300 text-amber-700 bg-amber-50/70 hover:bg-amber-100 gap-1.5 shadow-xs"
                                                    onClick={() => onAction(salary.id, 'override')}
                                                >
                                                    <Zap className="h-3.5 w-3.5 text-amber-500 fill-amber-500" /> Overrides
                                                </Button>
                                            )}
                                            {actions.includes('edit') && <Button variant="outline" size="sm" className="h-8 rounded-xl font-black text-[9px] uppercase border-amber-200 text-amber-600 hover:bg-amber-50" onClick={() => onAction(salary.id, 'edit')}><Edit className="mr-2 h-3.5 w-3.5" /> Modify</Button>}
                                            {actions.includes('delete') && (!canDelete || canDelete(salary)) && <AlertDialog><AlertDialogTrigger asChild><Button variant="ghost" size="icon" title="Delete salary record" aria-label="Delete salary record" className="h-8 w-8 rounded-full text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></Button></AlertDialogTrigger><AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900"><AlertDialogHeader><AlertDialogTitle className="text-xl font-black">Delete {salary.status === 'approved' ? 'Approved ' : ''}Salary Record?</AlertDialogTitle><AlertDialogDescription className="font-medium text-sm">{salary.status === 'approved' ? 'The branch can delete this approved record (even if locked) only if no accounting journal has been posted. The deletion is recorded in the audit history and an archive backup is retained.' : 'This salary record will be removed. This action cannot be undone from this screen.'}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel><AlertDialogAction onClick={() => onAction(salary.id, 'delete')} className="rounded-2xl font-black bg-destructive text-white shadow-lg">Delete Record</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )
                        })
                    ) : <TableRow><TableCell colSpan={showCreatedBy ? 8 : 7} className="h-64 text-center text-muted-foreground italic font-medium"><AlertCircle className="h-10 w-10 mx-auto opacity-10 mb-4" />No salary records identified.</TableCell></TableRow>}
                </TableBody>
            </Table>
        </div>
    );
};


import { dispatchSalaryStatusUpdateEmailAction } from '@/app/actions';
import { isCentralOversightUser, resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';
import { integerDecimalFormatter as currencyFormatter } from '@/lib/indian-number-formatters';

export default function FullReviewTab({ selectedUser, onEdit, onRowClick, selectedRowId }: { selectedUser: UserProfile | null; onEdit?: (salaryId: string) => void; onRowClick?: (id: string) => void; selectedRowId?: string | null; }) {
    const { salaries, employees, branches, currentUser, deleteSalary, updateSalaryStatus, lockSalary, currentUserRole, getUserName, employeeGroups, approveAllSalaries, currentBranchId, allUsers, currentUserProfile } = useData();
    const { toast } = useToast();
    const db = useFirestore();
    const isCentralAdmin = isCentralOversightUser(currentUserRole, currentUserProfile, currentUser);
    const isAdmin = isCentralAdmin;
    const isBranch = currentUserRole === 'branch';
    const [groupFilter, setGroupFilter] = React.useState('all');
    const [searchQuery, setSearchQuery] = React.useState('');
    const [selectedEmployeeIds, setSelectedEmployeeIds] = React.useState<string[]>([]);
    const [statusFilter, setStatusFilter] = React.useState<string>('all');
    const [activeAccordionItems, setActiveAccordionItems] = React.useState<string[]>([
        'pending-approval',
        'approved',
        'drafts',
        'on-hold'
    ]);
    const [implementationFilter, setImplementationFilter] = React.useState<'All' | 'Pending' | 'In Progress' | 'Completed' | 'Blocked' | 'Needs Review'>('All');
    const [allMonths, setAllMonths] = React.useState(true);
    const [isExportingQr, setIsExportingQr] = React.useState(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = React.useState(false);
    const [pdfPreviewUrl, setPdfPreviewUrl] = React.useState<string | null>(null);
    const [pdfPreviewTitle, setPdfPreviewTitle] = React.useState<string>('Consolidated Salary Bill');
    const [pdfPreviewFilename, setPdfPreviewFilename] = React.useState<string>('Salary_Bill.pdf');
    const [pdfPreviewOrientation, setPdfPreviewOrientation] = React.useState<'portrait' | 'landscape'>('landscape');
    const [pdfPreviewIncludesQr, setPdfPreviewIncludesQr] = React.useState(true);
    const [pdfLayoutDialogOpen, setPdfLayoutDialogOpen] = React.useState(false);
    const [pdfLayoutSettings, setPdfLayoutSettings] = React.useState<SalaryPdfLayoutSettings>(() => getSalaryPdfLayoutSettings());

    // Status mapping to accordion item key
    const statusToAccordionKey: Record<string, string> = {
        draft: 'drafts',
        submitted: 'pending-approval',
        review: 'pending-approval',
        under_review: 'pending-approval',
        pending: 'on-hold',
        approved: 'approved',
    };

    const handleSelectStatus = (selectedStatus: string) => {
        if (statusFilter === selectedStatus) {
            // Toggle back to All and expand all sections
            setStatusFilter('all');
            setActiveAccordionItems(['pending-approval', 'approved', 'drafts', 'on-hold']);
        } else {
            // Filter by selected status, bring it to top, and collapse other statuses
            setStatusFilter(selectedStatus);
            const targetAccordionKey = statusToAccordionKey[selectedStatus];
            if (targetAccordionKey) {
                setActiveAccordionItems([targetAccordionKey]);
            } else {
                setActiveAccordionItems(['pending-approval', 'approved', 'drafts', 'on-hold']);
            }
        }
    };

    const today = new Date();
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const [startMonth, setStartMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
    const [endMonth, setEndMonth] = React.useState<number>(today.getMonth() + 1);
    const [year, setYear] = React.useState<number>(today.getFullYear());
    const voiceParams = useSearchParams();
    const voiceMonth = voiceParams.get('month');
    const voiceFy = voiceParams.get('fy');
    const voiceYear = voiceParams.get('year');
    React.useEffect(() => {
      const month = Number(voiceMonth);
      if (month >= 1 && month <= 12) { setAllMonths(false); setStartMonth(month); setEndMonth(month); }
      if (voiceYear && /^20\d{2}$/.test(voiceYear)) setYear(Number(voiceYear));
      else if (voiceFy && /^20\d{2}-20\d{2}$/.test(voiceFy)) setYear(Number(voiceFy.slice(0,4)) + (month > 0 && month < 4 ? 1 : 0));
    }, [voiceMonth, voiceFy, voiceYear]);

    const getEmployee = (employeeId: string) => employees.find(e => e.id === employeeId);

    const filteredSalaries = React.useMemo(() => {
        let records = salaries || [];

        if (isCentralAdmin) {
            if (selectedUser) {
                const selectedKeys = resolveBranchKeys(selectedUser.uid, {
                    allUsers,
                    branches,
                    currentUserProfile,
                    currentUser,
                });
                records = records.filter(s => {
                    const emp = getEmployee(s.employeeId);
                    return matchesBranchKeys(s, selectedKeys, emp?.branchId);
                });
            } else {
                records = records.filter(s => s.createdBy !== '8zH7VYp5CzOTFTowKJiwcPf9f023');
            }
        } else {
            const ownKeys = resolveBranchKeys(currentBranchId || currentUserProfile?.branchId, {
                allUsers,
                branches,
                currentUserProfile,
                currentUser,
            });
            records = records.filter(s => {
                const emp = getEmployee(s.employeeId);
                return matchesBranchKeys(s, ownKeys, emp?.branchId);
            });
        }

        if (!allMonths) {
            records = records.filter(s => {
                // Submitted or under-review records in the review queue MUST ALWAYS BE VISIBLE to Admin so approvals are never missed!
                const st = String(s.status || (s as any).approvalStatus || '').toLowerCase().trim();
                if (isCentralAdmin && (st === 'submitted' || st === 'review' || st === 'under_review' || st === 'pending')) {
                    return true;
                }
                const sPeriod = getPayrollPeriod(s);
                if (!sPeriod) return false;
                const salaryDate = new Date(sPeriod.year, sPeriod.month - 1);
                const effStartMonth = Math.min(startMonth, endMonth);
                const effEndMonth = Math.max(startMonth, endMonth);
                const rangeStart = new Date(year, effStartMonth - 1);
                const rangeEnd = new Date(year, effEndMonth - 1);
                return salaryDate >= rangeStart && salaryDate <= rangeEnd;
            });
        } else {
            records = records.filter(s => {
                const st = String(s.status || (s as any).approvalStatus || '').toLowerCase().trim();
                if (isCentralAdmin && (st === 'submitted' || st === 'review' || st === 'under_review' || st === 'pending')) {
                    return true;
                }
                return getPayrollPeriod(s)?.year === year;
            });
        }

        if (groupFilter !== 'all') {
            const groupIds = new Set(employees.filter(e => groupFilter === 'unassigned' ? !e.groupId : e.groupId === groupFilter).map(e => e.id));
            records = records.filter(s => groupIds.has(s.employeeId));
        }

        if (selectedEmployeeIds.length > 0) {
            records = records.filter(s => selectedEmployeeIds.includes(s.employeeId));
        }

        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            records = records.filter(salary => { const employee = getEmployee(salary.employeeId); return (employee?.name && employee.name.toLowerCase().includes(q)) || (employee?.srNo && String(employee.srNo).includes(q)); });
        }
        return records.sort((a, b) => (getEmployee(a.employeeId)?.srNo || 9999) - (getEmployee(b.employeeId)?.srNo || 9999));
    }, [salaries, isCentralAdmin, isBranch, currentBranchId, selectedUser, groupFilter, searchQuery, employees, branches, startMonth, endMonth, year, allMonths, selectedEmployeeIds, currentUser, currentUserProfile, allUsers]);

    const auditStats = React.useMemo(() => {
        let matched = 0, unmatched = 0, matchedVal = 0, unmatchedVal = 0;
        filteredSalaries.forEach(salary => {
            const curPeriod = getPayrollPeriod(salary);
            const prevMonth = curPeriod ? (curPeriod.month === 1 ? 12 : curPeriod.month - 1) : 0;
            const prevYear = curPeriod ? (curPeriod.month === 1 ? curPeriod.year - 1 : curPeriod.year) : 0;
            const previousSalary = salaries.find(s => { const p = getPayrollPeriod(s); return s.employeeId === salary.employeeId && p !== null && p.month === prevMonth && p.year === prevYear && s.status === 'approved'; });

            if (previousSalary) {
                const isMatch = Math.round(salary.netSalary) === Math.round(previousSalary.netSalary);
                if (isMatch) { matched++; matchedVal += salary.netSalary; }
                else { unmatched++; unmatchedVal += salary.netSalary; }
            }
        });
        return { matched, unmatched, matchedVal, unmatchedVal };
    }, [filteredSalaries, salaries]);

    const draftSalaries = React.useMemo(() => filteredSalaries.filter(s => {
        const st = String(s.status || (s as any).approvalStatus || '').toLowerCase().trim();
        return st === 'draft';
    }), [filteredSalaries]);
    const submittedSalaries = React.useMemo(() => filteredSalaries.filter(s => {
        const st = String(s.status || (s as any).approvalStatus || '').toLowerCase().trim();
        return st === 'submitted' || st === 'review' || st === 'under_review';
    }), [filteredSalaries]);
    const pendingSalaries = React.useMemo(() => filteredSalaries.filter(s => {
        const st = String(s.status || (s as any).approvalStatus || '').toLowerCase().trim();
        return st === 'pending' || st === 'on_hold';
    }), [filteredSalaries]);
    const approvedSalaries = React.useMemo(() => filteredSalaries.filter(s => {
        const st = String(s.status || (s as any).approvalStatus || '').toLowerCase().trim();
        return st === 'approved' || st === 'disbursed';
    }), [filteredSalaries]);

    const handleAction = async (salaryId: string, action: string, reason?: string) => {
        try {
            if (action === 'edit' && onEdit) onEdit(salaryId);
            else if (action === 'submit') await updateSalaryStatus(salaryId, 'submitted');
            else if (action === 'delete') await deleteSalary(salaryId);
            else if (action === 'lock') await lockSalary(salaryId, true);
            else if (action === 'unlock') await lockSalary(salaryId, false);
            else if (action === 'retract') await updateSalaryStatus(salaryId, 'draft');
            else if (action === 'hold' && reason) {
                const salary = salaries.find(s => s.id === salaryId);
                if (salary) await updateSalaryStatus(salaryId, 'pending', buildSalaryHoldPatch(reason));
            }
            else if (action === 'approve') {
                if (!isCentralAdmin) throw new Error("Administrative clearance required to authorize salary.");
                await updateSalaryStatus(salaryId, 'approved');
            }
            else if (action === 'reject') await updateSalaryStatus(salaryId, 'draft');
            toast({ title: 'Audit Success' });
        } catch (error: unknown) { toast({ variant: 'destructive', title: 'Audit Error', description: (error instanceof Error ? error.message : String(error)) }); }
    };

    const [isProcessingBulkApproved, setIsProcessingBulkApproved] = React.useState(false);

    const handleLockAllApproved = async (locked: boolean) => {
        if (!approvedSalaries.length) return;
        setIsProcessingBulkApproved(true);
        try {
            for (const sal of approvedSalaries) {
                await lockSalary(sal.id, locked);
            }
            toast({
                title: locked ? 'All Approved Salaries Locked' : 'All Approved Salaries Unlocked',
                description: `Successfully ${locked ? 'locked' : 'unlocked'} ${approvedSalaries.length} approved salary record(s).`,
            });
        } catch (err: unknown) {
            toast({
                variant: 'destructive',
                title: 'Bulk Lock Error',
                description: (err instanceof Error ? err.message : String(err)) || 'Failed to update lock status on records.',
            });
        } finally {
            setIsProcessingBulkApproved(false);
        }
    };

    const handleDeleteAllApproved = async () => {
        toast({
            variant: 'destructive',
            title: 'Bulk Delete Disabled',
            description: 'Approved or disbursed payroll records cannot be bulk deleted. Use the audited return/reversal workflow.',
        });
    };

    const handleSubmitAllDrafts = async () => {
        if (!draftSalaries.length) return;
        try {
            for (const d of draftSalaries) {
                await updateSalaryStatus(d.id, 'submitted');
            }
            toast({ title: 'Drafts Submitted', description: `${draftSalaries.length} draft records submitted for audit clearance.` });
        } catch (e: unknown) {
            toast({ variant: 'destructive', title: 'Submission Error', description: (e instanceof Error ? e.message : String(e)) });
        }
    };

    const handleApproveAll = async () => {
        if (!isCentralAdmin) {
            toast({ variant: 'destructive', title: 'Unauthorized', description: 'Only administrators can batch authorize payroll.' });
            return;
        }
        const scopeCheck = validateScopedBulkApproval(submittedSalaries);
        if (!scopeCheck.ok) {
            toast({ variant: 'destructive', title: 'Scoped Batch Required', description: scopeCheck.error || 'Filter to a single branch and payroll month.' });
            return;
        }
        try {
            const month = scopeCheck.month!;
            const year = scopeCheck.year!;
            const totalRecords = scopeCheck.ids.length;
            const totalNetSalary = submittedSalaries.reduce((sum, s) => sum + (s.netSalary || 0), 0);

            for (const id of scopeCheck.ids) {
                await updateSalaryStatus(id, 'approved');
            }
            toast({ title: "Batch Approved", description: `Successfully processed ${totalRecords} scoped record(s) for ${year}-${String(month).padStart(2, '0')}.` });

            const targetBranchId = submittedSalaries[0].branchId;
            const branchManager = allUsers?.find(u =>
                (u.branchId === targetBranchId || u.governedBranchIds?.includes(targetBranchId) || u.uid === targetBranchId) &&
                (u.role === 'branch' || u.role === 'admin')
            ) || allUsers?.find(u => u.branchId === targetBranchId) || allUsers?.find(u => u.role === 'admin');
            if (branchManager?.email) {
                dispatchSalaryStatusUpdateEmailAction({
                    recipientEmail: branchManager.email,
                    month,
                    year,
                    totalRecords,
                    totalNetSalary,
                    branchName: 'Institutional Payroll Desk',
                    statusText: 'Approved by Administrator',
                    actionRequired: 'The salary batch has been officially authorized and disbursed. You can now download the PDF/Excel logs.',
                    senderName: currentUserProfile?.displayName || 'Administrator',
                    recipientName: branchManager.displayName || 'Branch Manager',
                }).catch(err => console.error("Email dispatch failed:", err));
            }
        } catch (e: unknown) {
            toast({ variant: 'destructive', title: "Approval Error", description: (e instanceof Error ? e.message : String(e)) });
        }
    };

    const handleNotifyAdmin = async () => {
        if (!isBranch) return;
        try {
            if (!submittedSalaries.length) return;
            const month = submittedSalaries[0].month;
            const year = submittedSalaries[0].year;
            const totalRecords = submittedSalaries.length;
            const totalNetSalary = submittedSalaries.reduce((sum, s) => sum + (s.netSalary || 0), 0);

            const adminUser = allUsers?.find(u => u.role === 'admin');
            if (adminUser?.email) {
                await dispatchSalaryStatusUpdateEmailAction({
                    recipientEmail: adminUser.email,
                    month,
                    year,
                    totalRecords,
                    totalNetSalary,
                    branchName: currentUserProfile?.branchName,
                    statusText: 'Branch Submitted, Awaiting Administrative Approval',
                    actionRequired: 'The branch desk has submitted this salary batch for audit. Please review and authorize the final disbursement.',
                    senderName: currentUserProfile?.displayName || 'Branch Desk',
                    recipientName: adminUser.displayName || 'Administrator',
                });
                toast({ title: 'Admin Notified', description: 'The administrator has been notified to approve the batch.' });
            } else {
                toast({ variant: 'destructive', title: 'Error', description: 'Could not find Admin email.' });
            }
        } catch (e: unknown) {
            toast({ variant: 'destructive', title: 'Error', description: (e instanceof Error ? e.message : String(e)) });
        }
    };

    const handleSavePdfLayout = () => {
        try {
            saveSalaryPdfLayoutSettings(pdfLayoutSettings);
            setPdfLayoutSettings(getSalaryPdfLayoutSettings());
            setPdfLayoutDialogOpen(false);
            toast({
                title: 'PDF Layout Saved',
                description: 'These preferences apply to draft, review, and salary register PDF exports.',
            });
        } catch (error) {
            toast({
                variant: 'destructive',
                title: 'Could Not Save PDF Layout',
                description: error instanceof Error ? error.message : 'Browser storage is unavailable.',
            });
        }
    };

    const handlePreviewConsolidatedSalaryPdf = async (
        withQr: boolean = true,
        orientation: 'portrait' | 'landscape' = pdfPreviewOrientation,
    ) => {
        const records = approvedSalaries.length > 0 ? approvedSalaries : filteredSalaries;
        if (!records.length) {
            toast({ variant: 'destructive', title: 'No Records', description: 'No salary records available for the selected cycle.' });
            return;
        }
        setIsGeneratingPdf(true);
        try {
            const periodText = allMonths
                ? `Full Year ${year}`
                : `${format(new Date(year, startMonth - 1, 1), 'MMMM yyyy')}${startMonth !== endMonth ? ` - ${format(new Date(year, endMonth - 1, 1), 'MMMM yyyy')}` : ''}`;
            const branchName = isCentralAdmin && !selectedUser
                ? 'All Branches'
                : resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId || selectedUser?.branchId || selectedUser?.uid).name;
            const groupName = groupFilter === 'all'
                ? 'All Groups'
                : groupFilter === 'unassigned'
                    ? 'Unassigned Staff'
                    : employeeGroups.find(group => group.id === groupFilter)?.name || 'Selected Group';
            const filename = `Consolidated_Salary_Bill_${year}_${allMonths ? 'All' : `M${startMonth}_to_M${endMonth}`}.pdf`;

            const doc = await exportSalariesToPdf(records, employees, employeeGroups, {
                title: 'Consolidated Salary Disbursement Register',
                filename,
                periodText,
                branchName,
                groupName,
                statusType: approvedSalaries.length > 0 ? 'Approved' : 'Submitted',
                includeQrCode: withQr,
                orientation,
                userId: currentUser?.uid,
                branchId: currentUserProfile?.branchId || selectedUser?.uid,
                pdfSettings: currentUserProfile?.salaryPdfSettings,
            });

            const dataUri = doc.output('datauristring');
            setPdfPreviewUrl(dataUri);
            setPdfPreviewOrientation(orientation);
            setPdfPreviewIncludesQr(withQr);
            setPdfPreviewTitle(withQr ? 'Consolidated Salary Bill (Official QR Sanctioned)' : 'Consolidated Salary Bill');
            setPdfPreviewFilename(filename);
            toast({
                title: 'Consolidated Salary Bill Generated',
                description: 'Document generated with institutional layout and opened in live preview.',
            });
        } catch (e: unknown) {
            toast({ variant: 'destructive', title: 'Preview Generation Failed', description: (e instanceof Error ? e.message : String(e)) || 'Error occurred while creating PDF.' });
        } finally {
            setIsGeneratingPdf(false);
        }
    };

    const handlePreviewAttendanceBillPdf = async () => {
        const records = filteredSalaries;
        if (!records.length) {
            toast({ variant: 'destructive', title: 'No Records', description: 'No attendance records match your current filters.' });
            return;
        }
        setIsGeneratingPdf(true);
        try {
            const currentLayout = getSalaryPdfLayoutSettings();
            const densityScale = getSalaryPdfDensityScale(currentLayout.density);
            const userPdfSettings = currentUserProfile?.salaryPdfSettings;
            const effectiveFontSize = userPdfSettings?.fontSize || (8 * densityScale);
            const effectiveCellPadding = userPdfSettings?.cellPadding !== undefined ? userPdfSettings.cellPadding : (3 * densityScale);
            const effectiveLineWidth = userPdfSettings?.lineWidth !== undefined ? userPdfSettings.lineWidth : 0.1;
            const isHeaderBold = userPdfSettings?.isHeaderBold !== false;
            const isAllTextBold = userPdfSettings?.isAllTextBold !== undefined ? userPdfSettings.isAllTextBold : true;

            const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: currentLayout.pageSize });
            const pageWidth = doc.internal.pageSize.getWidth();
            const reportPeriod = allMonths
                ? `Full Year ${year}`
                : `${format(new Date(year, startMonth - 1, 1), 'MMMM yyyy')}${startMonth !== endMonth ? ` - ${format(new Date(year, endMonth - 1, 1), 'MMMM yyyy')}` : ''}`;

            const branchName = (isCentralAdmin && !selectedUser
                ? 'All Branches'
                : resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId || selectedUser?.branchId || selectedUser?.uid).name).toUpperCase();
            const groupName = groupFilter === 'all'
                ? 'All Groups'
                : groupFilter === 'unassigned'
                    ? 'Unassigned Staff'
                    : employeeGroups.find(group => group.id === groupFilter)?.name || 'Selected Group';

            doc.setFontSize(14);
            doc.setFont('helvetica', 'bold');
            doc.text(branchName, pageWidth / 2, 28, { align: 'center' });

            doc.setFontSize(11);
            doc.setTextColor(15, 118, 110);
            doc.text('MONTHLY ATTENDANCE BILL & MUSTER AUDIT REGISTER', pageWidth / 2, 43, { align: 'center' });
            doc.setFontSize(8.5);
            doc.setTextColor(100, 116, 139);
            doc.text(`OFFICIAL ATTENDANCE MATRIX  |  PERIOD: ${reportPeriod}  |  STATUS: [VERIFIED ATTENDANCE RECORD]`, pageWidth / 2, 52, { align: 'center' });
            doc.text(`GROUP: ${groupName}`, pageWidth / 2, 63, { align: 'center', maxWidth: pageWidth - 60 });
            doc.setTextColor(0, 0, 0);

            const head = [
                [{ content: 'STAFF IDENTITY & DETAILS', colSpan: 4, styles: { halign: 'center', fillColor: [220, 220, 220], fontStyle: 'bold' } }, { content: 'ATTENDANCE AUDIT LOG', colSpan: 7, styles: { halign: 'center', fillColor: [240, 240, 240], fontStyle: 'bold' } }],
                ['SR.', 'STAFF NAME', 'DESIGNATION', 'SERVICE / CONTRACT', 'DAYS', 'PRESENT', 'CL', 'ML', 'LWP', 'BREAK', 'PAYABLE DAYS']
            ];

            const body: any[] = records.map((s, idx) => {
                const emp = getEmployee(s.employeeId);
                const pdfPeriod = getPayrollPeriod(s);
                const totalDaysVal = Number(s.totalDays) || getDaysInMonth(new Date(pdfPeriod?.year || new Date().getFullYear(), (pdfPeriod?.month || new Date().getMonth() + 1) - 1));
                const clVal = Number(s.cl || 0);
                const mlVal = Number(s.ml || 0);
                const lwpVal = Number(s.lwp || 0);
                const brVal = Number(s.breakDays || 0);
                const presentDays = totalDaysVal - (clVal + mlVal + lwpVal + brVal);
                const payableDaysVal = Number(s.payableDays) || Math.max(0, totalDaysVal - lwpVal - brVal);

                return [
                    emp?.srNo || (idx + 1),
                    (emp?.name || 'Staff').toUpperCase(),
                    (emp?.designation || 'Staff').toUpperCase(),
                    (emp?.contractType || 'Regular').toUpperCase(),
                    totalDaysVal,
                    presentDays,
                    clVal,
                    mlVal,
                    lwpVal,
                    brVal,
                    payableDaysVal
                ];
            });

            const totalDaysSum = body.reduce((sum, r) => sum + (Number(r[4]) || 0), 0);
            const totalPresentSum = body.reduce((sum, r) => sum + (Number(r[5]) || 0), 0);
            const totalClSum = body.reduce((sum, r) => sum + (Number(r[6]) || 0), 0);
            const totalMlSum = body.reduce((sum, r) => sum + (Number(r[7]) || 0), 0);
            const totalLwpSum = body.reduce((sum, r) => sum + (Number(r[8]) || 0), 0);
            const totalBreakSum = body.reduce((sum, r) => sum + (Number(r[9]) || 0), 0);
            const totalPayableSum = body.reduce((sum, r) => sum + (Number(r[10]) || 0), 0);

            body.push([
                { content: 'TOTAL', colSpan: 4, styles: { fontStyle: 'bold', halign: 'left' } },
                totalDaysSum,
                totalPresentSum,
                totalClSum,
                totalMlSum,
                totalLwpSum,
                totalBreakSum,
                totalPayableSum
            ]);

            (doc as any).autoTable({
                head,
                body,
                startY: 75,
                theme: 'grid',
                styles: {
                    fontSize: effectiveFontSize,
                    cellPadding: effectiveCellPadding,
                    lineWidth: effectiveLineWidth,
                    lineColor: [0, 0, 0],
                    textColor: [0, 0, 0],
                    fontStyle: isAllTextBold ? 'bold' : 'normal',
                    halign: userPdfSettings?.isAllTextCentered ? 'center' : 'left',
                    valign: 'middle',
                    minCellHeight: userPdfSettings?.minCellHeight || 0,
                },
                headStyles: {
                    fontStyle: isHeaderBold ? 'bold' : 'normal',
                    halign: 'center',
                    textColor: [0, 0, 0],
                },
                columnStyles: userPdfSettings?.isAllTextCentered
                    ? { 0: { halign: 'center' }, 1: { halign: 'center' }, 2: { halign: 'center' }, 3: { halign: 'center' } }
                    : { 1: { halign: 'left' }, 2: { halign: 'left' }, 3: { halign: 'left' } }
            });

            await generateSecurePdf(
                db,
                doc,
                `Monthly Attendance Bill - ${reportPeriod}`,
                currentUserProfile?.uid || currentUser?.uid || 'authorized-user',
                currentUserProfile?.branchId || currentUserProfile?.email || 'central',
                {
                    creatorName: currentUserProfile?.displayName || currentUserProfile?.name || 'Accounts Officer',
                    creatorEmail: currentUserProfile?.email || currentUser?.email || '',
                    branchName: currentUserProfile?.displayName || currentUserProfile?.branchName || 'SGPC Ledger Institutional Branch',
                    institutionName: (currentUserProfile?.displayName || currentUserProfile?.branchName || 'S.G.P.C. INSTITUTION').toUpperCase(),
                    approvalStatus: 'Approved',
                    isApproved: true,
                    signatoryAuthority: 'Institutional Attendance Desk',
                    approvalRemarks: 'Official Monthly Attendance Bill verified with encrypted QR code.'
                }
            );

            const dataUri = doc.output('datauristring');
            const filename = `Monthly_Attendance_Bill_${year}_${allMonths ? 'All' : `M${startMonth}_to_M${endMonth}`}.pdf`;
            setPdfPreviewUrl(dataUri);
            setPdfPreviewTitle('Monthly Attendance Bill (Verified with QR Code)');
            setPdfPreviewFilename(filename);
            toast({
                title: 'Monthly Attendance Bill PDF Generated',
                description: 'Document generated with encrypted verification QR code and opened in preview.',
            });
        } catch (e: unknown) {
            toast({ variant: 'destructive', title: 'PDF Generation Failed', description: (e instanceof Error ? e.message : String(e)) || 'Error occurred while creating Attendance Bill.' });
        } finally {
            setIsGeneratingPdf(false);
        }
    };

    const handleExportApproved = async (formatType: 'excel' | 'pdf' | 'pdf-qr') => {
        if (!approvedSalaries.length) {
            toast({ variant: 'destructive', title: 'No Records', description: 'No approved salary records to export.' });
            return;
        }
        const periodText = allMonths
            ? `Full Year ${year}`
            : `${format(new Date(year, startMonth - 1, 1), 'MMMM yyyy')}${startMonth !== endMonth ? ` - ${format(new Date(year, endMonth - 1, 1), 'MMMM yyyy')}` : ''}`;
        const schoolDetails = resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId || selectedUser?.branchId || selectedUser?.uid);
        const branchName = isCentralAdmin && !selectedUser ? 'All Branches' : schoolDetails.name;
        const groupName = groupFilter === 'all'
            ? 'All Groups'
            : groupFilter === 'unassigned'
                ? 'Unassigned Staff'
                : employeeGroups.find(group => group.id === groupFilter)?.name || 'Selected Group';

        if (formatType === 'excel') {
            exportSalariesToExcel(approvedSalaries, employees, employeeGroups, {
                title: 'Approved Salary Disbursement Register',
                filename: `Approved_Salaries_${year}_${allMonths ? 'All' : `M${startMonth}_to_M${endMonth}`}`,
                periodText,
                branchName,
                branchAddress: schoolDetails.address,
                branchCode: schoolDetails.code,
                branchPhone: schoolDetails.phone,
                branchEmail: schoolDetails.email,
                statusType: 'Approved',
            });
            toast({ title: 'Excel Exported', description: 'Approved salary register downloaded successfully.' });
        } else if (formatType === 'pdf-qr') {
            setIsExportingQr(true);
            try {
                await exportApprovedSalaryWithQr(approvedSalaries, employees, employeeGroups, {
                    periodText,
                    branchName,
                    groupName,
                    filename: `Approved_Salary_with_QR_Code_${year}_${allMonths ? 'All' : `M${startMonth}_to_M${endMonth}`}`,
                    userId: currentUser?.uid,
                    branchId: currentUserProfile?.branchId || selectedUser?.uid,
                });
                toast({ title: 'Approved Salary with QR Code Downloaded', description: 'Official sanctioned salary order with verification QR code downloaded successfully.' });
            } catch (err: unknown) {
                toast({ variant: 'destructive', title: 'QR Download Failed', description: (err instanceof Error ? err.message : String(err)) || 'Error generating QR PDF.' });
            } finally {
                setIsExportingQr(false);
            }
        } else {
            await exportSalariesToPdf(approvedSalaries, employees, employeeGroups, {
                title: 'Consolidated Salary Disbursement Register',
                filename: `Approved_Salaries_${year}_${allMonths ? 'All' : `M${startMonth}_to_M${endMonth}`}`,
                periodText,
                branchName,
                groupName,
                statusType: 'Approved',
                includeQrCode: false,
                pdfSettings: currentUserProfile?.salaryPdfSettings,
            });
            toast({ title: 'PDF Exported', description: 'Approved salary PDF order downloaded successfully.' });
        }
    };

    const sortedGroups = React.useMemo(() => [...(employeeGroups || [])].sort((a, b) => (Number(a.srNo) || 999) - (Number(b.srNo) || 999)), [employeeGroups]);
    const selectedGroup = React.useMemo(() => (employeeGroups || []).find(g => g.id === groupFilter), [employeeGroups, groupFilter]);

    const draftActions = isAdmin ? ['preview', 'submit', 'edit', 'delete', 'lock', 'unlock'] : ['preview', 'submit', 'edit', 'delete'];

    const approvalActions = isAdmin
        ? ['preview', 'approve', 'reject', 'edit', 'hold', 'lock', 'unlock']
        : (isBranch ? ['preview', 'edit', 'retract'] : ['retract']);

    const onHoldActions = isAdmin
        ? ['preview', 'approve', 'retract', 'edit', 'delete', 'lock', 'unlock']
        : ['preview', 'retract', 'edit', 'delete'];

    // Metric computations for the top bigger cards
    const draftTotalAmount = React.useMemo(() => draftSalaries.reduce((sum, s) => sum + (Number(s.netSalary) || 0), 0), [draftSalaries]);
    const submittedTotalAmount = React.useMemo(() => submittedSalaries.reduce((sum, s) => sum + (Number(s.netSalary) || 0), 0), [submittedSalaries]);
    const approvedTotalAmount = React.useMemo(() => approvedSalaries.reduce((sum, s) => sum + (Number(s.netSalary) || 0), 0), [approvedSalaries]);
    const onHoldTotalAmount = React.useMemo(() => pendingSalaries.reduce((sum, s) => sum + (Number(s.netSalary) || 0), 0), [pendingSalaries]);

    return (
        <div className="space-y-8 text-slate-900">
            {/* Prominent High-Impact KPI Overview Cards at Top */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 no-print">
                {/* Draft Ledger Card */}
                <Card
                    onClick={() => handleSelectStatus('draft')}
                    className={cn(
                        "cursor-pointer rounded-3xl border-2 transition-all p-5 relative overflow-hidden group shadow-md hover:shadow-xl",
                        statusFilter === 'draft'
                            ? "border-amber-500 bg-gradient-to-br from-amber-50 via-white to-amber-100/60 ring-2 ring-amber-400"
                            : "border-amber-200/80 bg-white hover:border-amber-400"
                    )}
                >
                    <div className="flex items-center justify-between">
                        <div className="h-12 w-12 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-600 group-hover:scale-105 transition-transform">
                            <FileText className="h-6 w-6 text-amber-600" />
                        </div>
                        <Badge variant="outline" className="border-amber-300 text-amber-800 bg-amber-50 font-black text-xs uppercase px-2.5 py-0.5">
                            Drafts
                        </Badge>
                    </div>
                    <div className="mt-4">
                        <div className="text-3xl font-black tracking-tight text-slate-900">
                            {draftSalaries.length} <span className="text-xs font-semibold text-slate-500">records</span>
                        </div>
                        <div className="text-lg font-black text-amber-600 mt-1">
                            ₹{currencyFormatter.format(draftTotalAmount)}
                        </div>
                        <p className="text-[11px] font-bold text-slate-500 mt-1 uppercase tracking-wide">
                            Pending Branch Submission
                        </p>
                    </div>
                </Card>

                {/* Submitted / Under Review Card */}
                <Card
                    onClick={() => handleSelectStatus('submitted')}
                    className={cn(
                        "cursor-pointer rounded-3xl border-2 transition-all p-5 relative overflow-hidden group shadow-md hover:shadow-xl",
                        statusFilter === 'submitted'
                            ? "border-blue-500 bg-gradient-to-br from-blue-50 via-white to-blue-100/60 ring-2 ring-blue-400"
                            : "border-blue-200/80 bg-white hover:border-blue-400"
                    )}
                >
                    <div className="flex items-center justify-between">
                        <div className="h-12 w-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-600 group-hover:scale-105 transition-transform">
                            <Send className="h-6 w-6 text-blue-600" />
                        </div>
                        <Badge variant="outline" className="border-blue-300 text-blue-800 bg-blue-50 font-black text-xs uppercase px-2.5 py-0.5">
                            Awaiting Action
                        </Badge>
                    </div>
                    <div className="mt-4">
                        <div className="text-3xl font-black tracking-tight text-slate-900">
                            {submittedSalaries.length} <span className="text-xs font-semibold text-slate-500">records</span>
                        </div>
                        <div className="text-lg font-black text-blue-600 mt-1">
                            ₹{currencyFormatter.format(submittedTotalAmount)}
                        </div>
                        <p className="text-[11px] font-bold text-slate-500 mt-1 uppercase tracking-wide">
                            Ready for Administrative Clearance
                        </p>
                    </div>
                </Card>

                {/* Approved / Sanctioned Card */}
                <Card
                    onClick={() => handleSelectStatus('approved')}
                    className={cn(
                        "cursor-pointer rounded-3xl border-2 transition-all p-5 relative overflow-hidden group shadow-md hover:shadow-xl",
                        statusFilter === 'approved'
                            ? "border-emerald-500 bg-gradient-to-br from-emerald-50 via-white to-emerald-100/60 ring-2 ring-emerald-400"
                            : "border-emerald-200/80 bg-white hover:border-emerald-400"
                    )}
                >
                    <div className="flex items-center justify-between">
                        <div className="h-12 w-12 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 group-hover:scale-105 transition-transform">
                            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                        </div>
                        <Badge variant="outline" className="border-emerald-300 text-emerald-800 bg-emerald-50 font-black text-xs uppercase px-2.5 py-0.5">
                            Sanctioned
                        </Badge>
                    </div>
                    <div className="mt-4">
                        <div className="text-3xl font-black tracking-tight text-slate-900">
                            {approvedSalaries.length} <span className="text-xs font-semibold text-slate-500">records</span>
                        </div>
                        <div className="text-lg font-black text-emerald-600 mt-1">
                            ₹{currencyFormatter.format(approvedTotalAmount)}
                        </div>
                        <p className="text-[11px] font-bold text-slate-500 mt-1 uppercase tracking-wide">
                            Approved & QR Sanctioned
                        </p>
                    </div>
                </Card>

                {/* On Hold / Variances Card */}
                <Card
                    onClick={() => handleSelectStatus('pending')}
                    className={cn(
                        "cursor-pointer rounded-3xl border-2 transition-all p-5 relative overflow-hidden group shadow-md hover:shadow-xl",
                        statusFilter === 'pending'
                            ? "border-rose-500 bg-gradient-to-br from-rose-50 via-white to-rose-100/60 ring-2 ring-rose-400"
                            : "border-rose-200/80 bg-white hover:border-rose-400"
                    )}
                >
                    <div className="flex items-center justify-between">
                        <div className="h-12 w-12 rounded-2xl bg-rose-500/10 flex items-center justify-center text-rose-600 group-hover:scale-105 transition-transform">
                            <PauseCircle className="h-6 w-6 text-rose-600" />
                        </div>
                        <Badge variant="outline" className="border-rose-300 text-rose-800 bg-rose-50 font-black text-xs uppercase px-2.5 py-0.5">
                            On Hold
                        </Badge>
                    </div>
                    <div className="mt-4">
                        <div className="text-3xl font-black tracking-tight text-slate-900">
                            {pendingSalaries.length} <span className="text-xs font-semibold text-slate-500">records</span>
                        </div>
                        <div className="text-lg font-black text-rose-600 mt-1">
                            ₹{currencyFormatter.format(onHoldTotalAmount)}
                        </div>
                        <p className="text-[11px] font-bold text-slate-500 mt-1 uppercase tracking-wide">
                            Audit Hold / Discrepancy
                        </p>
                    </div>
                </Card>
            </div>

            {/* Audit Verification Strip */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 no-print">
                <Card className="rounded-2xl border border-emerald-200 bg-emerald-500/10 text-slate-900 p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-sm">
                            <Handshake className="h-5 w-5" />
                        </div>
                        <div>
                            <div className="text-xs font-black uppercase tracking-wider text-emerald-800">Matched Historical Traces</div>
                            <div className="text-xl font-black text-emerald-900">{auditStats.matched} Confirmed Records</div>
                        </div>
                    </div>
                    <div className="text-right">
                        <span className="text-xs font-bold text-emerald-700">₹{currencyFormatter.format(auditStats.matchedVal)}</span>
                    </div>
                </Card>
                <Card className="rounded-2xl border border-red-200 bg-red-500/10 text-slate-900 p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-xl bg-red-600 text-white flex items-center justify-center shadow-sm">
                            <Scale className="h-5 w-5" />
                        </div>
                        <div>
                            <div className="text-xs font-black uppercase tracking-wider text-red-800">Audit Variances (Alerts)</div>
                            <div className="text-xl font-black text-red-900">{auditStats.unmatched} Discrepancy Records</div>
                        </div>
                    </div>
                    <div className="text-right">
                        <span className="text-xs font-bold text-red-700">₹{currencyFormatter.format(auditStats.unmatchedVal)}</span>
                    </div>
                </Card>
            </div>

            <Card className="rounded-[3rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
                <CardHeader className="bg-primary/5 border-b py-8 px-10 text-slate-900">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-8 text-slate-900 gap-4">
                        <div>
                            <CardTitle className="text-2xl font-black tracking-tight text-slate-900">Institutional Review & Audit Console</CardTitle>
                            <p className="text-sm font-semibold text-muted-foreground mt-1">Review drafts, authorize pending payroll, inspect hold records, and export official QR-verified registers.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                    setPdfLayoutSettings(getSalaryPdfLayoutSettings());
                                    setPdfLayoutDialogOpen(true);
                                }}
                                className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-slate-300 text-slate-800 bg-white shadow-xs hover:bg-slate-50 transition-all"
                            >
                                <Settings2 className="h-4 w-4 text-slate-600" />
                                PDF Formatting & Live Preview
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                onClick={handlePreviewAttendanceBillPdf}
                                disabled={isGeneratingPdf || filteredSalaries.length === 0}
                                className="h-10 rounded-2xl font-bold text-xs gap-1.5 border-teal-300 text-teal-800 bg-teal-50 hover:bg-teal-100 shadow-xs active:scale-95 transition-all"
                            >
                                {isGeneratingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4 text-teal-600" />}
                                Attendance Bill (Live PDF)
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => handlePreviewConsolidatedSalaryPdf(true)}
                                disabled={isGeneratingPdf || filteredSalaries.length === 0}
                                className="h-10 rounded-2xl font-black text-xs gap-1.5 bg-gradient-to-r from-emerald-600 via-teal-700 to-slate-900 hover:from-emerald-700 hover:to-teal-800 text-white shadow-md active:scale-95 transition-all"
                            >
                                {isGeneratingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4 text-emerald-300" />}
                                Consolidated Salary Bill (QR)
                            </Button>

                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-6 pt-4 text-slate-900">
                        <div className="grid gap-2 lg:col-span-2 text-slate-900">
                            <div className="flex items-center justify-between ml-1">
                                <Label className="text-xs font-black uppercase text-muted-foreground">Period Range</Label>
                                <button
                                    type="button"
                                    onClick={() => setAllMonths(!allMonths)}
                                    className={cn("text-xs font-black uppercase px-2 py-0.5 rounded-md transition-colors", allMonths ? "bg-primary text-white" : "bg-slate-200 text-slate-700 hover:bg-slate-300")}
                                >
                                    {allMonths ? "All Months (Active)" : "View All Months"}
                                </button>
                            </div>
                            <div className="flex gap-2 text-slate-900">
                                <Select value={String(startMonth)} onValueChange={v => { setStartMonth(Number(v)); setAllMonths(false); }}>
                                    <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold flex-1 text-base text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (<SelectItem key={m} value={String(m)} className="font-bold">{format(new Date(2000, m - 1, 1), 'MMMM')}</SelectItem>))}
                                    </SelectContent>
                                </Select>
                                <Select value={String(endMonth)} onValueChange={v => { setEndMonth(Number(v)); setAllMonths(false); }}>
                                    <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold flex-1 text-base text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (<SelectItem key={m} value={String(m)} className="font-bold" disabled={m < startMonth}>{format(new Date(2000, m - 1, 1), 'MMMM')}</SelectItem>))}
                                    </SelectContent>
                                </Select>
                                <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                                    <SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold w-24 text-base text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">{[2024, 2025, 2026, 2027].map(y => <SelectItem key={y} value={String(y)} className="font-bold">{y}</SelectItem>)}</SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid gap-2 text-slate-900">
                            <Label className="text-xs font-black uppercase text-muted-foreground ml-1">Staff</Label>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="h-11 rounded-2xl bg-white border-none font-bold text-base shadow-inner justify-between px-4 text-slate-900">
                                        {selectedEmployeeIds.length === 0 ? "All Staff" : `${selectedEmployeeIds.length} Selected`}
                                        <ChevronRight className="h-4 w-4 opacity-50 ml-2" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent className="w-72 rounded-2xl shadow-2xl text-slate-900" align="start">
                                    <DropdownMenuLabel className="text-[10px] font-black uppercase">Institutional Registry</DropdownMenuLabel>
                                    <div className="p-2 flex gap-1">
                                        <Button variant="ghost" size="sm" className="flex-1 text-[9px] font-black uppercase h-7" onClick={() => setSelectedEmployeeIds(employees.map(e => e.id))}>Select All</Button>
                                        <Button variant="ghost" size="sm" className="flex-1 text-[9px] font-black uppercase h-7" onClick={() => setSelectedEmployeeIds([])}>Clear</Button>
                                    </div>
                                    <DropdownMenuSeparator />
                                    <ScrollArea className="h-64 text-slate-900">
                                        {employees.map(e => (
                                            <DropdownMenuCheckboxItem
                                                key={e.id}
                                                checked={selectedEmployeeIds.includes(e.id)}
                                                onCheckedChange={checked => checked ? setSelectedEmployeeIds(p => [...p, e.id]) : setSelectedEmployeeIds(p => p.filter(id => id !== e.id))}
                                                className="font-bold text-xs text-slate-900"
                                            >
                                                {e.srNo}. {e.name}
                                            </DropdownMenuCheckboxItem>
                                        ))}
                                    </ScrollArea>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                        <div className="grid gap-2 text-slate-900"><Label className="text-xs font-black uppercase text-muted-foreground ml-1">Department</Label><Select onValueChange={setGroupFilter} value={groupFilter}><SelectTrigger className="h-11 rounded-2xl bg-white border-none shadow-inner font-bold text-base text-slate-900"><SelectValue placeholder="All Departments" /></SelectTrigger><SelectContent className="rounded-2xl shadow-2xl text-slate-900"><SelectItem value="all" className="font-bold">All Departments</SelectItem><SelectItem value="unassigned" className="font-bold">Unassigned Staff</SelectItem>{sortedGroups.map(g => (<SelectItem key={g.id} value={g.id} className="font-bold">{g.name}</SelectItem>))}</SelectContent></Select></div>
                        <div className="grid gap-2 text-slate-900"><Label className="text-xs font-black uppercase text-muted-foreground ml-1">Search</Label><div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Name or SR..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="h-11 pl-10 rounded-2xl bg-white border-none shadow-inner font-bold text-base text-slate-900" /></div></div>
                    </div>
                </CardHeader>
                <CardContent className="p-0 text-slate-900">
                    {/* Status Navigation Filter Pills & Implementation Tracker */}
                    <div className="flex flex-col gap-3 px-8 py-4 border-b bg-muted/20">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-black uppercase text-muted-foreground mr-1 tracking-widest">Workflow Status:</span>
                            {[
                                { id: 'all', label: `All (${filteredSalaries.length})`, color: 'bg-slate-900 text-white' },
                                { id: 'draft', label: `Draft (${draftSalaries.length})`, color: 'bg-amber-600 text-white' },
                                { id: 'submitted', label: `Submitted (${submittedSalaries.length})`, color: 'bg-blue-600 text-white' },
                                { id: 'under_review', label: 'Under Review', color: 'bg-indigo-600 text-white' },
                                { id: 'pending_info', label: 'Pending Info', color: 'bg-orange-600 text-white' },
                                { id: 'approved', label: `Approved (${approvedSalaries.length})`, color: 'bg-emerald-600 text-white' },
                                { id: 'rejected', label: 'Rejected', color: 'bg-red-700 text-white' },
                                { id: 'pending', label: `On Hold (${pendingSalaries.length})`, color: 'bg-rose-600 text-white' },
                                { id: 'completed', label: 'Completed', color: 'bg-teal-600 text-white' },
                                { id: 'cancelled', label: 'Cancelled', color: 'bg-slate-600 text-white' },
                            ].map(st => (
                                <Button
                                    key={st.id}
                                    type="button"
                                    size="sm"
                                    variant={statusFilter === st.id ? 'default' : 'outline'}
                                    onClick={() => handleSelectStatus(st.id)}
                                    className={cn(
                                        "h-7 rounded-xl font-black text-[9px] uppercase px-3 transition-all",
                                        statusFilter === st.id ? st.color : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                                    )}
                                >
                                    {st.label}
                                </Button>
                            ))}
                        </div>

                    </div>

                    {/* ─── Compact Sticky Filter Bar (applies to all tabs) ─── */}
                    <div className="hidden">
                        {/* Date Range */}
                        <div className="flex items-center gap-1.5">
                            <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Period:</span>
                            <Select value={String(startMonth)} onValueChange={v => { setStartMonth(Number(v)); setAllMonths(false); }}>
                                <SelectTrigger className="h-7 w-24 rounded-lg bg-white border border-slate-200 shadow-sm font-bold text-[10px] text-slate-900">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-2xl text-slate-900">
                                    {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                                        <SelectItem key={m} value={String(m)} className="font-bold text-xs">{format(new Date(2000, m - 1, 1), 'MMM')}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <span className="text-[9px] text-slate-400 font-black">→</span>
                            <Select value={String(endMonth)} onValueChange={v => { setEndMonth(Number(v)); setAllMonths(false); }}>
                                <SelectTrigger className="h-7 w-24 rounded-lg bg-white border border-slate-200 shadow-sm font-bold text-[10px] text-slate-900">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-2xl text-slate-900">
                                    {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                                        <SelectItem key={m} value={String(m)} className="font-bold text-xs" disabled={m < startMonth}>{format(new Date(2000, m - 1, 1), 'MMM')}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Select value={String(year)} onValueChange={v => setYear(Number(v))}>
                                <SelectTrigger className="h-7 w-16 rounded-lg bg-white border border-slate-200 shadow-sm font-bold text-[10px] text-slate-900">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-2xl text-slate-900">
                                    {[2024, 2025, 2026, 2027].map(y => <SelectItem key={y} value={String(y)} className="font-bold text-xs">{y}</SelectItem>)}
                                </SelectContent>
                            </Select>
                            <button
                                type="button"
                                onClick={() => setAllMonths(!allMonths)}
                                className={cn("h-7 px-2 rounded-lg text-[9px] font-black uppercase transition-colors border", allMonths ? "bg-primary text-white border-primary" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100")}
                            >
                                {allMonths ? "All ✓" : "All"}
                            </button>
                        </div>

                        <div className="h-5 w-px bg-slate-200" />

                        {/* Department Filter */}
                        <div className="flex items-center gap-1.5">
                            <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Dept:</span>
                            <Select onValueChange={setGroupFilter} value={groupFilter}>
                                <SelectTrigger className="h-7 w-36 rounded-lg bg-white border border-slate-200 shadow-sm font-bold text-[10px] text-slate-900">
                                    <SelectValue placeholder="All" />
                                </SelectTrigger>
                                <SelectContent className="rounded-xl shadow-2xl text-slate-900">
                                    <SelectItem value="all" className="font-bold text-xs">All Departments</SelectItem>
                                    <SelectItem value="unassigned" className="font-bold text-xs">Unassigned</SelectItem>
                                    {sortedGroups.map(g => (
                                        <SelectItem key={g.id} value={g.id} className="font-bold text-xs">{g.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="h-5 w-px bg-slate-200" />

                        {/* Staff Selection */}
                        <div className="flex items-center gap-1.5">
                            <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Staff:</span>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="h-7 rounded-lg border border-slate-200 font-bold text-[10px] shadow-sm px-3 text-slate-900 bg-white gap-1.5">
                                        {selectedEmployeeIds.length === 0 ? "All Staff" : `${selectedEmployeeIds.length} Selected`}
                                        <ChevronRight className="h-3 w-3 opacity-40" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent className="w-64 rounded-xl shadow-2xl text-slate-900" align="start">
                                    <DropdownMenuLabel className="text-[9px] font-black uppercase">Select Staff Members</DropdownMenuLabel>
                                    <div className="p-1.5 flex gap-1">
                                        <Button variant="ghost" size="sm" className="flex-1 text-[9px] font-black uppercase h-6" onClick={() => setSelectedEmployeeIds(employees.map(e => e.id))}>All</Button>
                                        <Button variant="ghost" size="sm" className="flex-1 text-[9px] font-black uppercase h-6" onClick={() => setSelectedEmployeeIds([])}>Clear</Button>
                                    </div>
                                    <DropdownMenuSeparator />
                                    <ScrollArea className="h-52 text-slate-900">
                                        {employees.map(e => (
                                            <DropdownMenuCheckboxItem
                                                key={e.id}
                                                checked={selectedEmployeeIds.includes(e.id)}
                                                onCheckedChange={checked => checked ? setSelectedEmployeeIds(p => [...p, e.id]) : setSelectedEmployeeIds(p => p.filter(id => id !== e.id))}
                                                className="font-bold text-xs text-slate-900"
                                            >
                                                {e.srNo}. {e.name}
                                            </DropdownMenuCheckboxItem>
                                        ))}
                                    </ScrollArea>
                                </DropdownMenuContent>
                            </DropdownMenu>
                            {selectedEmployeeIds.length > 0 && (
                                <button type="button" onClick={() => setSelectedEmployeeIds([])} className="h-5 w-5 rounded-full bg-slate-200 hover:bg-red-100 hover:text-red-600 flex items-center justify-center text-slate-500 transition-colors">
                                    <X className="h-3 w-3" />
                                </button>
                            )}
                        </div>

                        {/* Search */}
                        <div className="flex items-center gap-1.5 ml-auto">
                            <div className="relative">
                                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-400" />
                                <Input
                                    placeholder="Search name..."
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    className="h-7 pl-6 pr-3 rounded-lg bg-white border border-slate-200 shadow-sm font-bold text-[10px] text-slate-900 w-36"
                                />
                            </div>
                        </div>
                    </div>

                    <Accordion
                        type="multiple"
                        value={activeAccordionItems}
                        onValueChange={setActiveAccordionItems}
                        className="w-full text-slate-900"
                    >
                        {/* Draft Salaries */}
                        {(statusFilter === 'all' || statusFilter === 'draft') && (
                            <AccordionItem value="drafts" className="border-none text-slate-900">
                                <div className="flex items-center group text-slate-900">
                                    <AccordionTrigger className="flex-1 px-8 py-6 hover:bg-muted/10 transition-all border-b text-slate-900">
                                        <div className='flex items-center gap-3 text-slate-900'>
                                            <div className="h-10 w-10 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 shadow-inner">
                                                <FileText className="h-5 w-5" />
                                            </div>
                                            <div className="text-left">
                                                <h3 className='text-xl font-black tracking-tight text-slate-900'>Draft Working Ledger</h3>
                                                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Draft salary calculations pending branch finalization</p>
                                            </div>
                                            <Badge variant="outline" className="ml-4 border-amber-300 text-amber-700 bg-amber-50 font-black h-6">{draftSalaries.length}</Badge>
                                        </div>
                                    </AccordionTrigger>
                                    {draftSalaries.length > 0 && (
                                        <div className="mr-8 flex items-center gap-2">
                                            <Button
                                                size="sm"
                                                onClick={(e) => { e.stopPropagation(); handleSubmitAllDrafts(); }}
                                                className="h-9 rounded-xl font-bold text-[10px] uppercase gap-1.5 bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
                                            >
                                                <Send className="h-3.5 w-3.5" /> Submit All ({draftSalaries.length})
                                            </Button>
                                        </div>
                                    )}
                                </div>
                                <AccordionContent className="p-8 text-slate-900">
                                    <SalaryTable salaries={draftSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction as any} actions={draftActions} showCreatedBy={!selectedUser} getUserName={getUserName} onRowClick={onRowClick} selectedRowId={selectedRowId} />
                                </AccordionContent>
                            </AccordionItem>
                        )}

                        {/* Pending Approval / Submitted Queue */}
                        {(statusFilter === 'all' || statusFilter === 'submitted' || statusFilter === 'review' || statusFilter === 'under_review') && (
                            <AccordionItem value="pending-approval" className="border-none text-slate-900">
                                <AccordionTrigger className="px-8 py-6 hover:bg-muted/10 transition-all border-b text-slate-900">
                                    <div className='flex items-center gap-3 text-slate-900'>
                                        <div className="h-10 w-10 rounded-xl bg-blue-100 flex items-center justify-center text-blue-700 shadow-inner">
                                            <RefreshCw className="h-5 w-5" />
                                        </div>
                                        <div className="text-left">
                                            <h3 className='text-xl font-black tracking-tight text-slate-900'>Queue: Pending Approval</h3>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Submitted branch payroll awaiting administrative authorization</p>
                                        </div>
                                        <Badge variant="secondary" className="ml-4 bg-blue-500 text-white font-black h-6">{submittedSalaries.length}</Badge>
                                    </div>
                                </AccordionTrigger>
                                <AccordionContent className="p-8 text-slate-900">
                                    <SalaryTable salaries={submittedSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction as any} actions={approvalActions} showCreatedBy={!selectedUser} getUserName={getUserName} onRowClick={onRowClick} selectedRowId={selectedRowId} />
                                </AccordionContent>
                            </AccordionItem>
                        )}

                        {/* On Hold / Pending Review */}
                        {(statusFilter === 'all' || statusFilter === 'pending') && (
                            <AccordionItem value="on-hold" className="border-none text-slate-900">
                                <AccordionTrigger className="px-8 py-6 hover:bg-muted/10 transition-all border-b text-slate-900">
                                    <div className='flex items-center gap-3 text-slate-900'>
                                        <div className="h-10 w-10 rounded-xl bg-rose-100 flex items-center justify-center text-rose-700 shadow-inner">
                                            <PauseCircle className="h-5 w-5" />
                                        </div>
                                        <div className="text-left">
                                            <h3 className='text-xl font-black tracking-tight text-slate-900'>On Hold Queue</h3>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Salaries held for verification or SGPC Ledger clearance</p>
                                        </div>
                                        <Badge variant="destructive" className="ml-4 font-black h-6">{pendingSalaries.length}</Badge>
                                    </div>
                                </AccordionTrigger>
                                <AccordionContent className="p-8 text-slate-900">
                                    <SalaryTable salaries={pendingSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction as any} actions={onHoldActions} showCreatedBy={!selectedUser} getUserName={getUserName} onRowClick={onRowClick} selectedRowId={selectedRowId} />
                                </AccordionContent>
                            </AccordionItem>
                        )}

                        {/* Approved / Authorized Ledger */}
                        {(statusFilter === 'all' || statusFilter === 'approved') && (
                            <AccordionItem value="approved" className="border-none text-slate-900">
                                <div className="flex items-center group text-slate-900">
                                    <AccordionTrigger className="flex-1 px-8 py-6 hover:bg-muted/10 transition-all border-b text-slate-900">
                                        <div className='flex items-center gap-3 text-slate-900'>
                                            <div className="h-10 w-10 rounded-xl bg-green-100 flex items-center justify-center text-green-700 shadow-inner">
                                                <CheckCircle2 className="h-5 w-5" />
                                            </div>
                                            <div className="text-left">
                                                <h3 className='text-xl font-black tracking-tight text-slate-900'>Archive: Authorized Ledger (Approved)</h3>
                                                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Officially sanctioned salary disbursement orders</p>
                                            </div>
                                            <Badge className="ml-4 bg-green-600 text-white font-black h-6">{approvedSalaries.length}</Badge>
                                        </div>
                                    </AccordionTrigger>
                                    {approvedSalaries.length > 0 && (
                                        <div className="mr-8 flex flex-wrap items-center gap-2">
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={(e) => { e.stopPropagation(); handlePreviewConsolidatedSalaryPdf(true); }}
                                                disabled={isGeneratingPdf}
                                                className="h-9 rounded-xl font-bold text-[10px] uppercase gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-xs"
                                            >
                                                <QrCode className="h-3.5 w-3.5 text-emerald-600" />
                                                Live Preview (QR)
                                            </Button>
                                            <Button
                                                size="sm"
                                                onClick={(e) => { e.stopPropagation(); handleExportApproved('pdf-qr'); }}
                                                disabled={isExportingQr}
                                                className="h-9 rounded-xl font-bold text-[10px] uppercase gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                                            >
                                                {isExportingQr ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                                                Download QR PDF
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={(e) => { e.stopPropagation(); handleLockAllApproved(true); }}
                                                disabled={isProcessingBulkApproved || approvedSalaries.length === 0}
                                                className="h-9 rounded-xl font-bold text-[10px] uppercase gap-1.5 border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100 shadow-xs"
                                                title="Lock all approved salaries to prevent changes"
                                            >
                                                <Lock className="h-3.5 w-3.5 text-amber-600" />
                                                Lock All ({approvedSalaries.length})
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={(e) => { e.stopPropagation(); handleLockAllApproved(false); }}
                                                disabled={isProcessingBulkApproved || approvedSalaries.length === 0}
                                                className="h-9 rounded-xl font-bold text-[10px] uppercase gap-1.5 border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 shadow-xs"
                                                title="Unlock all approved salaries for adjustments"
                                            >
                                                <Unlock className="h-3.5 w-3.5 text-emerald-600" />
                                                Unlock All
                                            </Button>
                                            <AlertDialog>
                                                <AlertDialogTrigger asChild>
                                                    <Button
                                                        size="sm"
                                                        variant="destructive"
                                                        onClick={(e) => e.stopPropagation()}
                                                        disabled={isProcessingBulkApproved || approvedSalaries.length === 0}
                                                        className="h-9 rounded-xl font-bold text-[10px] uppercase gap-1.5 bg-rose-600 hover:bg-rose-700 text-white shadow-xs"
                                                        title="Delete all approved salaries in this cycle"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                        Delete All ({approvedSalaries.length})
                                                    </Button>
                                                </AlertDialogTrigger>
                                                <AlertDialogContent className="rounded-3xl border-none shadow-2xl text-slate-900">
                                                    <AlertDialogHeader>
                                                        <AlertDialogTitle className="text-xl font-black text-rose-700 flex items-center gap-2">
                                                            <Trash2 className="h-5 w-5" /> Delete All {approvedSalaries.length} Approved Salaries?
                                                        </AlertDialogTitle>
                                                        <AlertDialogDescription className="font-medium text-sm text-slate-600 space-y-2">
                                                            <p>This will permanently delete all {approvedSalaries.length} approved salary records in the current view/cycle (even if locked).</p>
                                                            <p className="font-bold text-rose-800">Branch & Admin Override: Linked accounting entries will be removed and an audit archive retained.</p>
                                                        </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                        <AlertDialogCancel className="rounded-2xl font-bold">Cancel</AlertDialogCancel>
                                                        <AlertDialogAction
                                                            onClick={handleDeleteAllApproved}
                                                            className="rounded-2xl font-black bg-rose-600 hover:bg-rose-700 text-white shadow-lg"
                                                        >
                                                            Confirm Delete All
                                                        </AlertDialogAction>
                                                    </AlertDialogFooter>
                                                </AlertDialogContent>
                                            </AlertDialog>
                                        </div>
                                    )}
                                </div>
                                <AccordionContent className="p-8 text-slate-900">
                                    <SalaryTable salaries={approvedSalaries} allSalaries={salaries} getEmployee={getEmployee} onAction={handleAction as any} actions={['preview', 'delete', 'lock', 'unlock']} showCreatedBy={!selectedUser} getUserName={getUserName} onRowClick={onRowClick} selectedRowId={selectedRowId} />
                                </AccordionContent>
                            </AccordionItem>
                        )}
                    </Accordion>
                </CardContent>
            </Card>

            {/* PDF Formatting Dialog */}
            <SalaryPdfFormattingDialog
                open={pdfLayoutDialogOpen}
                onOpenChange={setPdfLayoutDialogOpen}
            />

            {/* Live PDF Preview Dialog with Zoom, Print & Download */}
            <Dialog open={!!pdfPreviewUrl} onOpenChange={(o) => { if (!o) setPdfPreviewUrl(null); }}>
                <DialogContent className="max-w-7xl w-full h-[92vh] rounded-3xl border-none shadow-2xl p-0 overflow-hidden flex flex-col">
                    <DialogHeader className="p-4 border-b bg-white dark:bg-slate-900 shrink-0 flex flex-row items-center justify-between pr-12">
                        <div className="flex flex-col text-left space-y-1">
                            <DialogTitle className="text-lg font-black flex items-center gap-2 text-slate-900">
                                <QrCode className="h-5 w-5 text-emerald-600" />
                                {pdfPreviewTitle}
                            </DialogTitle>
                            <DialogDescription className="text-xs font-semibold text-slate-500">
                                Official document live review with encrypted verification QR code for SGPC Ledger audit compliance.
                            </DialogDescription>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-2 rounded-xl border bg-slate-50 px-2 py-1.5">
                                <Label htmlFor="salary-pdf-preview-orientation" className="text-[10px] font-black uppercase text-slate-600">Orientation</Label>
                                <Select
                                    value={pdfPreviewOrientation}
                                    disabled={isGeneratingPdf}
                                    onValueChange={(value) => {
                                        const orientation = value as 'portrait' | 'landscape';
                                        if (orientation === pdfPreviewOrientation) return;
                                        void handlePreviewConsolidatedSalaryPdf(pdfPreviewIncludesQr, orientation);
                                    }}
                                >
                                    <SelectTrigger id="salary-pdf-preview-orientation" className="h-8 w-32 rounded-lg bg-white text-xs font-bold">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="landscape">Landscape</SelectItem>
                                        <SelectItem value="portrait">Portrait</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <Button
                                size="sm"
                                className="rounded-xl font-bold text-xs gap-1.5 shadow-sm bg-primary text-white"
                                onClick={() => {
                                    if (!pdfPreviewUrl) return;
                                    const a = document.createElement('a');
                                    a.href = pdfPreviewUrl;
                                    a.download = pdfPreviewFilename;
                                    a.click();
                                }}
                            >
                                <Download className="h-3.5 w-3.5" />
                                Download PDF
                            </Button>
                        </div>
                    </DialogHeader>
                    <div className="w-full h-full flex-1 bg-slate-100 dark:bg-slate-800">
                        {pdfPreviewUrl && (
                            <iframe
                                id="full-review-pdf-iframe"
                                src={pdfPreviewUrl}
                                className="w-full h-full border-0"
                                title="Salary & Attendance PDF Live Preview"
                            />
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
