'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Employee, Salary, PdfSettings, Shift, BiometricRecord, HolidayData } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Search, X, FileText, ChevronRight, ChevronUp, ChevronDown, Calculator, Printer, Clock, LayoutGrid, Loader2, ShieldCheck, FileSearch, Link as LinkIcon, AlertCircle, CheckCircle2, Download, RefreshCw, FileSpreadsheet, Sparkles, FileDown, Settings2, SaveAll, ArrowUpDown, Trash2, Lock, Unlock } from 'lucide-react';
import { firestore } from '@/firebase';
import { doc, setDoc, writeBatch } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { format, isValid, getDaysInMonth, startOfDay, endOfDay, isWithinInterval, parseISO } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { matchEmployee, timeStringToMinutes, type AttendanceParseResult } from '@/lib/attendance-parser';
import { getEmployeeServiceEndDate } from '@/lib/employee-service-dates';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import * as XLSX from 'xlsx';

const defaultAttendancePdfSettings: PdfSettings = {
    fontSize: 8,
    cellPadding: 3,
    minCellHeight: 17,
    isHeaderBold: true,
    nameColumnWidth: 120,
    designationColumnWidth: 80,
    contractColumnWidth: 75,
    balanceColumnWidth: 32,
    isAllTextBold: false,
    isAllTextCentered: false,
    pageSize: 'legal',
    orientation: 'landscape',
};

function normalizeDateStr(d: string): string {
    if (!d) return '';
    const clean = d.trim().replace(/\//g, '-');
    const parts = clean.split('-');
    if (parts.length === 3) {
        // YYYY-MM-DD
        if (parts[0].length === 4) {
            return `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
        }
        // DD-MM-YYYY
        if (parts[2].length === 4) {
            return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
    }
    return clean;
}

function parseRecordYearMonth(dateStr: string): { year: number; month: number } | null {
    if (!dateStr) return null;
    const clean = dateStr.trim();
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(clean)) {
        const parts = clean.split(/[-/]/);
        return { year: parseInt(parts[0], 10), month: parseInt(parts[1], 10) };
    }
    if (/^\d{1,2}[-/]\d{1,2}[-/]\d{4}/.test(clean)) {
        const parts = clean.split(/[-/]/);
        return { year: parseInt(parts[2], 10), month: parseInt(parts[1], 10) };
    }
    try {
        const d = new Date(clean.replace(/-/g, '/'));
        if (!isNaN(d.getTime())) {
            return { year: d.getFullYear(), month: d.getMonth() + 1 };
        }
    } catch (_) { }
    return null;
}

function AttendanceMatrixSideRibbon({
    totalRows,
    onScrollToTop,
    onScrollToBottom,
    onJumpToIndex,
}: {
    totalRows: number;
    onScrollToTop: () => void;
    onScrollToBottom: () => void;
    onJumpToIndex: (index: number) => void;
}) {
    if (totalRows <= 1) return null;
    const step = totalRows > 40 ? 10 : totalRows > 15 ? 5 : 2;
    const bookmarks: number[] = [];
    for (let i = 1; i <= totalRows; i += step) {
        bookmarks.push(i);
    }
    if (bookmarks.length > 0 && bookmarks[bookmarks.length - 1] !== totalRows) {
        bookmarks.push(totalRows);
    }

    return (
        <div
            className="fixed right-3 top-32 z-40 bg-slate-900/95 text-white flex flex-col items-center py-2 px-1 rounded-2xl shadow-2xl border border-slate-700 select-none"
            title="Attendance Matrix Quick-Scroll Ribbon"
        >
            <button
                type="button"
                onClick={onScrollToTop}
                className="h-7 w-7 rounded-lg bg-slate-800 hover:bg-emerald-400 hover:text-slate-950 flex items-center justify-center transition-colors text-slate-300"
                title="Scroll to Top"
            >
                <ChevronUp className="h-4 w-4" />
            </button>

            <div className="flex flex-col gap-1 my-2 overflow-y-auto max-h-[380px] scrollbar-none items-center w-full py-1">
                <span className="text-[7px] font-black uppercase text-slate-400 mb-0.5 tracking-tighter">STAFF</span>
                {bookmarks.map((idx) => (
                    <button
                        key={idx}
                        type="button"
                        onClick={() => onJumpToIndex(idx - 1)}
                        className="w-8 h-5 rounded text-xs font-black font-mono bg-slate-800/90 hover:bg-emerald-400 hover:text-slate-950 text-emerald-300 transition-all flex items-center justify-center shadow-xs"
                        title={`Jump to Staff #${idx}`}
                    >
                        #{idx}
                    </button>
                ))}
            </div>

            <button
                type="button"
                onClick={onScrollToBottom}
                className="h-7 w-7 rounded-lg bg-slate-800 hover:bg-emerald-400 hover:text-slate-950 flex items-center justify-center transition-colors text-slate-300"
                title="Scroll to Bottom"
            >
                <ChevronDown className="h-4 w-4" />
            </button>
        </div>
    );
}

const parseTime = (timeStr: string | undefined): Date | null => {
    if (!timeStr || timeStr === '00:00') return null;
    const timeRegex = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i;
    const match = timeStr.match(timeRegex);
    if (!match) {
        const [h, m] = timeStr.split(':').map(Number);
        if (!isNaN(h) && !isNaN(m)) {
            const d = new Date();
            d.setHours(h, m, 0, 0);
            return d;
        }
        return null;
    }
    let [, hoursStr, minutesStr, modifier] = match;
    let hours = parseInt(hoursStr, 10);
    const minutes = parseInt(minutesStr, 10);
    if (modifier) {
        modifier = modifier.toUpperCase();
        if (modifier === 'PM' && hours < 12) hours += 12;
        if (modifier === 'AM' && hours === 12) hours = 0;
    }
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return date;
};

const formatDuration = (minutes: number): string => {
    if (minutes <= 0) return '00:00';
    const totalMinutes = Math.round(minutes);
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
};

const formatTimeValue = (timeStr: any): string => {
    if (!timeStr || timeStr === '00:00' || timeStr === '') return '00:00';
    try {
        const parts = String(timeStr).split(':');
        if (parts.length >= 2) {
            let h = parts[0].trim();
            let m = parts[1].trim();
            if (m.toLowerCase().includes('am') || m.toLowerCase().includes('pm')) {
                const d = parseTime(String(timeStr));
                if (d) return format(d, 'HH:mm');
            }
            return `${h.padStart(2, '0')}:${m.substring(0, 2).padStart(2, '0')}`;
        }
        const parsedDate = parseISO(String(timeStr));
        if (isValid(parsedDate)) return format(parsedDate, 'HH:mm');
    } catch (e) { }
    return String(timeStr);
};

const normalizeTimeInput = (value: string | undefined | null): string | null => {
    if (value === undefined || value === null) return null;
    const trimmed = String(value).trim();
    if (!trimmed) return '';
    const match = trimmed.match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return `${String(hours).padStart(2, '0')}:${match[2]}`;
};

function LinkEmployeeDialog({ biometricId, nameFromFile }: { biometricId: string; nameFromFile: string }) {
    const { employees, updateEmployee } = useData();
    const [open, setOpen] = React.useState(false);
    const { toast } = useToast();
    const [search, setSearch] = React.useState('');

    const matchingEmployees = React.useMemo(() => {
        if (!open) return [];
        const q = search.toLowerCase() || nameFromFile.toLowerCase();
        return employees.filter(emp => emp.name.toLowerCase().includes(q) || (emp.srNo && String(emp.srNo).includes(q)));
    }, [open, search, nameFromFile, employees]);

    const handleLink = async (employeeId: string) => {
        try {
            await updateEmployee(employeeId, { biometricId });
            toast({ title: "Success", description: `Machine ID ${biometricId} mapped to staff member.` });
            setOpen(false);
        } catch (e) { toast({ variant: 'destructive', title: 'Error' }); }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button type="button" className="h-8 rounded-xl font-black text-xs uppercase gap-2 border border-primary/20 text-primary hover:bg-primary/5 flex items-center px-4">
                    <LinkIcon className="mr-1.5 h-3 w-3" /> Link Identity
                </button>
            </DialogTrigger>
            <DialogContent className="rounded-[2.5rem] border-none shadow-2xl max-w-md text-slate-900">
                <DialogHeader>
                    <DialogTitle className="text-xl font-black">Identity Mapping</DialogTitle>
                    <DialogDescription className="font-medium">Mapping machine record <b>'{nameFromFile}'</b> (ID: {biometricId})</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                    <Input placeholder="Search staff by name or SR..." value={search} onChange={e => setSearch(e.target.value)} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" />
                    <ScrollArea className="h-80 pr-2">
                        <div className="space-y-3">
                            {matchingEmployees.length > 0 ? (
                                matchingEmployees.map(emp => (
                                    <div key={emp.id} className="flex justify-between items-center p-4 bg-muted/20 border-2 border-dashed rounded-2xl hover:bg-primary/5 transition-colors">
                                        <div>
                                            <p className="font-black text-sm uppercase tracking-tight">{emp.name}</p>
                                            <p className="text-xs uppercase font-black text-muted-foreground/60">{emp.srNo} • {emp.designation}</p>
                                        </div>
                                        <Button size="sm" className="rounded-xl font-black text-xs uppercase h-8 shadow-md" onClick={() => handleLink(emp.id)}>Link</Button>
                                    </div>
                                ))
                            ) : <div className="py-10 text-center opacity-40"><Search className="h-8 w-8 mx-auto mb-2" /><p className="text-xs font-black uppercase">No staff found</p></div>}
                        </div>
                    </ScrollArea>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function ConfirmAttendanceDialog({
    employee, month, year, biometricRecords, holidays, salaries, onConfirm
}: {
    employee: Employee; month: number; year: number; biometricRecords: BiometricRecord[]; holidays: string[]; salaries: Salary[]; onConfirm: (cl: number, lwp: number) => Promise<void>;
}) {
    const [open, setOpen] = React.useState(false);
    const [isProcessing, setIsProcessing] = React.useState(false);
    const [onDuty, setOnDuty] = React.useState(0);
    const { toast } = useToast();

    const stats = React.useMemo(() => {
        const totalDays = new Date(year, month, 0).getDate();
        let absents = 0;
        let halfDays = 0;
        let autoOnDuty = 0;
        for (let d = 1; d <= totalDays; d++) {
            const dateStr = `${year}-${month.toString().padStart(2, '0')}-${d.toString().padStart(2, '0')}`;
            if (new Date(dateStr.replace(/-/g, '/')).getDay() === 0 || (holidays || []).includes(dateStr)) continue;
            const rec = biometricRecords.find(r => normalizeDateStr(r.date) === dateStr);
            if (!rec) {
                absents++;
            } else if (rec.isHalfDay || rec.status === 'HD') {
                halfDays += 1;
            } else if (rec.isOnDuty || rec.status === 'OD') {
                autoOnDuty += 1;
            }
        }
        const rawAbsenceCount = absents + (halfDays * 0.5);
        const effectiveAbsences = Math.max(0, rawAbsenceCount - onDuty);
        const lwp = Math.max(0, effectiveAbsences);
        const existing = salaries.find(s => s.employeeId === employee.id && s.month === month && s.year === year);
        const salaryDays = totalDays - lwp - (employee.contractType === '89 Days' ? (existing?.breakDays || 0) : 0);
        return { lwp, salaryDays, halfDays, autoOnDuty, absents };
    }, [employee, month, year, onDuty, biometricRecords, holidays, salaries]);

    const handleConfirm = async () => {
        setIsProcessing(true);
        try { await onConfirm(0, stats.lwp); setOpen(false); } catch (error: any) {
            toast({ title: 'Could not save attendance', description: error?.message || 'Please retry the save.', variant: 'destructive' });
        } finally { setIsProcessing(false); }
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button size="sm" className="h-8 rounded-xl font-black text-xs uppercase shadow-md bg-primary text-white">Commit Hub</Button></DialogTrigger>
            <DialogContent className="rounded-[2.5rem] border-none shadow-2xl text-slate-900">
                <DialogHeader><DialogTitle className="text-xl font-black">Audit Confirmation: {employee.name}</DialogTitle></DialogHeader>
                <div className="space-y-6 py-6 border-y-2 border-dashed text-slate-900">
                    <div className="grid grid-cols-2 gap-3 text-xs bg-muted/30 p-3 rounded-2xl">
                        <div><span className="text-xs uppercase font-bold text-muted-foreground block">Full Absents</span><span className="font-black text-red-600">{stats.absents} days</span></div>
                        <div><span className="text-xs uppercase font-bold text-muted-foreground block">Half Days</span><span className="font-black text-amber-600">{stats.halfDays} ({stats.halfDays * 0.5} day ded.)</span></div>
                        <div><span className="text-xs uppercase font-bold text-muted-foreground block">Auto On-Duty</span><span className="font-black text-sky-600">{stats.autoOnDuty} days</span></div>
                        <div><span className="text-xs uppercase font-bold text-muted-foreground block">CL / ML allowance</span><span className="font-black text-slate-700">Set in the attendance matrix</span></div>
                    </div>
                    <div className="grid gap-2"><Label className="text-xs font-black uppercase text-muted-foreground ml-1">Additional Manual On-Duty/Compensated Days</Label><Input type="number" value={onDuty} onChange={e => setOnDuty(Number(e.target.value))} className="h-12 rounded-2xl bg-muted/50 border-none font-black text-xl text-center shadow-inner" /></div>
                    <div className="grid grid-cols-2 gap-4 text-slate-900">
                        <div className="p-4 rounded-2xl bg-primary/5 text-center shadow-inner"><Label className="text-xs font-black uppercase text-primary/60 block mb-1">Payable Days</Label><p className="text-3xl font-black tracking-tighter text-primary">{stats.salaryDays}</p></div>
                        <div className="p-4 rounded-2xl bg-red-50 text-center shadow-inner"><Label className="text-xs font-black uppercase text-red-600/60 block mb-1">LWP Deductions</Label><p className="text-3xl font-black tracking-tighter text-red-600">{stats.lwp}</p></div>
                    </div>
                </div>
                <DialogFooter className="pt-4"><Button variant="ghost" className="rounded-xl font-bold h-12 px-8" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={handleConfirm} disabled={isProcessing} className="rounded-xl font-black h-12 px-10 shadow-lg active:scale-95 transition-all text-white">{isProcessing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldCheck className="h-4 w-4 mr-2 text-amber-400" />}Record to Ledger</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function isBlankPunchTime(value?: string) {
    const time = String(value ?? '').trim();
    return !time || /^0{1,2}:?0{0,2}(:?0{0,2})?$/.test(time) || ['--:--', '--', '-', '—'].includes(time);
}

function validatePayrollAttendance(records: BiometricRecord[], periodLabel?: string) {
    const today = format(new Date(), 'yyyy-MM-dd');
    const period = periodLabel ? ` for ${periodLabel}` : '';
    if (!records.length || records.some(record => record.date > today)) throw new Error(`Payroll requires a completed attendance period${period}; future dates cannot be finalized.`);
    const incomplete = records.filter(record => {
        const status = String(record.status);
        if (!['P', 'HD'].includes(status)) return false;
        if (String(record.remarks || '').includes('manual override')) return false;
        const blankIn = isBlankPunchTime(record.inTime);
        const blankOut = isBlankPunchTime(record.outTime);
        // A half day can have only one punch. A full present day needs both.
        return status === 'HD' ? blankIn && blankOut : blankIn || blankOut;
    });
    if (incomplete.length > 0) {
        const first = incomplete[0];
        const name = String(first.name || '').trim();
        const dates = incomplete.slice(0, 3).map(record => record.date).join(', ');
        const more = incomplete.length > 3 ? ` and ${incomplete.length - 3} more day(s)` : '';
        const day = incomplete.length === 1 ? 'day' : 'days';
        throw new Error(`${name ? name + ': ' : ''}incomplete attendance punch on ${dates}${more}${period}. Type the missing time in Arrived Time or Dept. Time, or click the day status to set HD, A or LWP. Then save again.`);
    }
}

type TimeCorrection = { inTime?: string; outTime?: string };

const EmployeePerformanceCard = ({ employee, salaries, biometricData, leaveRequests, shifts, holidays, year, month, getGroupName, getShiftName, onConfirm, onSaveAttendance, timeCorrections, onTimeCorrectionChange, statusOverrides, onStatusOverrideChange, reverseLogOrder = false, isLocked = false, onUnlock }: { employee: Employee | null, salaries: Salary[], biometricData: BiometricRecord[], leaveRequests: any[], shifts: Shift[], holidays: HolidayData | null, year: number, month: number, getGroupName: (id?: string) => string, getShiftName: (id?: string) => string, onConfirm: (eid: string, cl: number, ml: number, lwp: number, breakDays: number) => Promise<void>, onSaveAttendance: (records: BiometricRecord[]) => Promise<void>, timeCorrections: Record<string, TimeCorrection>, onTimeCorrectionChange: (date: string, field: 'inTime' | 'outTime', value: string) => void, statusOverrides: Record<number, string>, onStatusOverrideChange: (day: number, status: string) => void, reverseLogOrder?: boolean, isLocked?: boolean, onUnlock?: () => void }) => {
    const router = useRouter();
    const { toast } = useToast();
    const [cardReverseOrder, setCardReverseOrder] = React.useState<boolean | null>(null);
    const effectiveReverseOrder = cardReverseOrder !== null ? cardReverseOrder : reverseLogOrder;
    const totalDaysInMonth = getDaysInMonth(new Date(year, month - 1));
    const daysArray = Array.from({ length: totalDaysInMonth }, (_, i) => i + 1);
    const orderedDays = effectiveReverseOrder ? [...daysArray].reverse() : daysArray;
    const salaryRecord = employee ? salaries.find(s => s.employeeId === employee.id && s.month === month && s.year === year) : null;

    const [timeEdits, setTimeEdits] = React.useState<Record<string, TimeCorrection>>(timeCorrections);
    const [breakDays, setBreakDays] = React.useState(Number(salaryRecord?.breakDays || 0));
    const [isSavingAttendance, setIsSavingAttendance] = React.useState(false);

    React.useEffect(() => setBreakDays(Number(salaryRecord?.breakDays || 0)), [salaryRecord?.breakDays, employee?.id, month, year]);
    React.useEffect(() => setTimeEdits({}), [employee?.id, month, year]);

    const handleTimeEdit = (date: string, field: 'inTime' | 'outTime', value: string) => {
        setTimeEdits(prev => ({ ...prev, [date]: { ...prev[date], [field]: value } }));
    };

    const commitTimeEdit = (date: string, field: 'inTime' | 'outTime', value: string) => {
        const normalized = normalizeTimeInput(value);
        if (normalized === null) {
            toast({ title: 'Invalid time', description: 'Enter the time as HH:MM, for example 09:00.', variant: 'destructive' });
            return;
        }
        setTimeEdits(prev => ({ ...prev, [date]: { ...prev[date], [field]: normalized } }));
        onTimeCorrectionChange(date, field, normalized);
    };

    const cycleDayStatus = (day: number, currentStatus: string) => {
        if (isLocked) {
            toast({ title: 'Attendance Matrix Locked', description: 'Click Unlock to edit attendance cells.', variant: 'destructive' });
            return;
        }
        const cycle = ['P', 'HD', 'OD', 'WO', 'H', 'A', 'LWP', 'CL', 'ML'];
        const active = statusOverrides[day] || currentStatus;
        const currentIdx = cycle.indexOf(active);
        const nextStatus = cycle[(currentIdx + 1) % cycle.length];
        onStatusOverrideChange(day, nextStatus);
    };

    let pCount = 0, hdCount = 0, odCount = 0, hCount = 0, wCount = 0, workMins = 0, lateMins = 0, overMins = 0;

    const employeeShift = employee ? shifts.find(s => s.id === employee.shiftId) : null;
    const shiftStart = employeeShift ? parseTime(employeeShift.timing.split('-')[0]) : parseTime('9:00 AM');
    const shiftEnd = employeeShift ? parseTime(employeeShift.timing.split('-')[1]) : parseTime('4:00 PM');
    const shiftDuration = shiftStart && shiftEnd ? (shiftEnd.getTime() - shiftStart.getTime()) / (1000 * 60) : 420;

    const dailyData = orderedDays.map(day => {
        const dateStr = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
        const record = biometricData.find(r => normalizeDateStr(r.date) === dateStr);
        const approvedLeave = leaveRequests.find(request => {
            if (request.employeeId !== employee?.id || request.status !== 'Approved') return false;
            const start = normalizeDateStr(String(request.startDate || '').slice(0, 10));
            const end = normalizeDateStr(String(request.endDate || request.startDate || '').slice(0, 10));
            return ['CL', 'ML', 'LWP', 'OD'].includes(request.type) && dateStr >= start && dateStr <= end;
        });
        const isH = (holidays?.holidays || []).includes(dateStr);
        const isW = new Date(dateStr.replace(/-/g, '/')).getDay() === 0;
        let s = statusOverrides[day] || 'A';

        if (!statusOverrides[day]) {
            if (isW) {
                s = 'WO';
            } else if (isH) {
                s = 'H';
            } else if (record) {
                if (record.isOnDuty || record.status === 'OD') {
                    s = 'OD';
                } else if (record.isHalfDay || record.status === 'HD') {
                    s = 'HD';
                } else if (record.status === 'CL' || record.status === 'ML') {
                    s = record.status;
                } else {
                    s = record.status || 'P';
                }
            } else if (approvedLeave) {
                s = approvedLeave.type;
            }
        }

        // Tally statistics based on active status
        if (s === 'P') pCount++;
        else if (s === 'HD') { hdCount++; pCount += 0.5; }
        else if (s === 'OD') { odCount++; pCount++; }
        else if (s === 'WO') wCount++;
        else if (s === 'H') hCount++;

        const timeEdit = timeEdits[dateStr];
        const hasInEdit = timeEdit?.inTime !== undefined;
        const hasOutEdit = timeEdit?.outTime !== undefined;
        const effectiveIn = hasInEdit ? (normalizeTimeInput(timeEdit?.inTime) || '') : (record?.inTime || '');
        const effectiveOut = hasOutEdit ? (normalizeTimeInput(timeEdit?.outTime) || '') : (record?.outTime || '');
        let inT = '00:00', outT = '00:00', durT = '00:00', ovT = '00:00';
        let isLate = false;
        let lateMinutes = 0;
        if (effectiveIn || effectiveOut) {
            inT = formatTimeValue(effectiveIn); outT = formatTimeValue(effectiveOut);
            const inTimeDate = parseTime(effectiveIn); const outTimeDate = parseTime(effectiveOut);
            if (inTimeDate && outTimeDate) {
                let duration = (outTimeDate.getTime() - inTimeDate.getTime()) / (1000 * 60);
                if (duration < 0) duration += 1440;
                workMins += duration; durT = formatDuration(duration);
                if (shiftStart && inTimeDate > shiftStart && inT !== '00:00') {
                    lateMinutes = (inTimeDate.getTime() - shiftStart.getTime()) / (1000 * 60);
                    lateMins += lateMinutes;
                    if (lateMinutes > 0) {
                        isLate = true;
                    }
                }
                if (duration > shiftDuration) overMins += (duration - shiftDuration);
            }
        }
        return {
            day,
            dateStr,
            inTime: inT,
            outTime: outT,
            inTimeInput: hasInEdit ? String(timeEdit?.inTime ?? '') : (inT === '00:00' ? '' : inT),
            outTimeInput: hasOutEdit ? String(timeEdit?.outTime ?? '') : (outT === '00:00' ? '' : outT),
            hasTimeEdit: hasInEdit || hasOutEdit,
            workingHrs: durT,
            overTimeHrs: ovT,
            status: s,
            isLate,
            lateMinutes,
            shift: isW ? "OFF" : (employee ? getShiftName(employee.shiftId) : '---')
        };
    });

    const overridesActive = Object.keys(statusOverrides).length > 0;
    const rawCl = dailyData.filter(day => day.status === 'CL').length;
    const rawMl = dailyData.filter(day => day.status === 'ML').length;
    const priorYearCl = employee ? salaries.filter(record => record.employeeId === employee.id && record.year === year && record.month < month).reduce((sum, record) => sum + Number(record.cl || 0), 0) : 0;
    const priorYearMl = employee ? salaries.filter(record => record.employeeId === employee.id && record.year === year && record.month < month).reduce((sum, record) => sum + Number(record.ml || 0), 0) : 0;
    const annualClLimit = employee ? Number(employee.allowedCL ?? 12) + Number(employee.carriedForwardLeaves || 0) : 0;
    const annualMlLimit = employee ? Number(employee.allowedML ?? 10) : 0;
    const clLimit = employee ? Math.max(0, Math.min(Number(employee.allowedLeavesPerMonth ?? 3), annualClLimit - priorYearCl)) : 0;
    const mlLimit = employee ? Math.max(0, annualMlLimit - priorYearMl) : 0;
    const cl = Math.min(overridesActive || rawCl > 0 ? rawCl : Number(salaryRecord?.cl || 0), clLimit);
    const ml = Math.min(overridesActive || rawMl > 0 ? rawMl : Number(salaryRecord?.ml || 0), mlLimit);
    const leaveOverflow = Math.max(0, rawCl - cl) + Math.max(0, rawMl - ml);
    const absentLwp = dailyData.filter(day => day.status === 'LWP').length + dailyData.filter(day => day.status === 'A').length + (dailyData.filter(day => day.status === 'HD').length * 0.5);
    const matrixLwp = absentLwp + leaveOverflow;
    const paidDays = pCount + hCount + wCount + cl + ml - breakDays;

    const saveEmployeeAttendance = async () => {
        if (!employee) return false;
        const badEdit = Object.entries(timeEdits).find(([, edit]) =>
            (edit.inTime !== undefined && normalizeTimeInput(edit.inTime) === null) ||
            (edit.outTime !== undefined && normalizeTimeInput(edit.outTime) === null));
        if (badEdit) {
            toast({ title: 'Could not save attendance', description: `Enter the time as HH:MM for ${badEdit[0]}.`, variant: 'destructive' });
            return false;
        }
        setIsSavingAttendance(true);
        try {
            const records: BiometricRecord[] = dailyData.map((dayItem) => {
                const date = `${year}-${String(month).padStart(2, '0')}-${String(dayItem.day).padStart(2, '0')}`;
                return {
                    employeeId: employee.id,
                    name: employee.name,
                    date,
                    inTime: dayItem.inTime,
                    outTime: dayItem.outTime,
                    status: dayItem.status,
                    isHalfDay: dayItem.status === 'HD',
                    isOnDuty: dayItem.status === 'OD',
                    remarks: statusOverrides[dayItem.day] || dayItem.hasTimeEdit ? 'Attendance Matrix manual override' : 'Attendance Matrix save',
                };
            });
            await onSaveAttendance(records);
            await onConfirm(employee.id, cl, ml, matrixLwp, breakDays);
            toast({ title: 'Attendance saved', description: `${employee.name}'s ${format(new Date(year, month - 1, 1), 'MMMM yyyy')} attendance and leave totals are ready in the salary record.` });
            return true;
        } catch (error) {
            toast({ title: `Could not save ${format(new Date(year, month - 1, 1), 'MMMM yyyy')} attendance`, description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
            return false;
        } finally {
            setIsSavingAttendance(false);
        }
    };

    return (
        <Card className={cn("mb-10 overflow-hidden border-2 shadow-xl rounded-[2.5rem] bg-white text-slate-900", !employee && 'border-destructive/30 bg-destructive/5')}>
            <div className="p-8 border-b-2 border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-6 text-slate-900">
                <div className="flex items-start gap-6">
                    <div className={cn("h-16 w-16 rounded-[1.5rem] flex items-center justify-center font-black text-xl shadow-inner shrink-0", !employee ? "bg-red-100 text-red-600" : "bg-primary/10 text-primary")}>{employee?.srNo || '?'}</div>
                    <div className="space-y-1">
                        <div className="flex items-center gap-3">
                            <h3 className="font-black text-2xl uppercase tracking-tighter text-slate-900">{employee?.name || (biometricData[0]?.name || 'Unrecognized ID')}</h3>
                            {!employee && <Badge variant="destructive" className='h-5 font-black uppercase text-xs'>Mapping Missing</Badge>}
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-muted-foreground uppercase tracking-widest">
                            <span className="flex items-center gap-1.5 text-slate-600"><LayoutGrid className="h-3 w-3" /> Dept: {getGroupName(employee?.groupId)}</span>
                            <span className="flex items-center gap-1.5 text-slate-600"><ShieldCheck className="h-3 w-3" /> Desig: {employee?.designation || 'N/A'}</span>
                            {employee?.biometricId && <span className="flex items-center gap-1.5 text-primary"><Clock className="h-3 w-3" /> ID: {employee.biometricId}</span>}
                            {getEmployeeServiceEndDate(employee) && (
                                <Badge variant="outline" className="text-[10px] font-bold border-amber-300 bg-amber-50 text-amber-800">
                                    Contract Ends: {getEmployeeServiceEndDate(employee)}
                                </Badge>
                            )}
                            {isLocked && (
                                <Badge variant="outline" className="text-[10px] font-black border-slate-300 bg-slate-100 text-slate-700 gap-1">
                                    <Lock className="h-3 w-3" /> Locked
                                </Badge>
                            )}
                            <button
                                type="button"
                                onClick={() => setCardReverseOrder(prev => prev === null ? !reverseLogOrder : !prev)}
                                className="flex items-center gap-1 text-slate-700 hover:text-primary transition-colors font-bold px-2 py-0.5 rounded-lg border bg-slate-50 cursor-pointer"
                                title="Toggle reverse date order for this employee matrix"
                            >
                                <ArrowUpDown className="h-3 w-3 text-purple-600" />
                                <span>Order: {effectiveReverseOrder ? '31 → 1 (Reversed)' : '1 → 31 (Normal)'}</span>
                            </button>
                        </div>
                    </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-11 gap-3 text-slate-900">
                    {[
                        { label: 'Present', val: pCount, color: 'text-green-600' },
                        { label: 'Half Day', val: hdCount, color: 'text-amber-600' },
                        { label: 'On Duty', val: odCount, color: 'text-sky-600' },
                        { label: 'HL', val: hCount, color: 'text-blue-600' },
                        { label: 'WO', val: wCount, color: 'text-indigo-600' },
                        { label: 'Absent / LWP', val: matrixLwp, color: 'text-red-600' },
                        { label: 'Leave', val: cl + ml, color: 'text-orange-600' },
                        { label: 'PaidDays', val: paidDays, color: 'text-primary' },
                        { label: 'LateHrs', val: formatDuration(lateMins), color: 'text-slate-500' },
                        { label: 'WorkHrs', val: formatDuration(workMins), color: 'text-slate-900' },
                        { label: 'OvTim', val: formatDuration(overMins), color: 'text-amber-600' },
                    ].map(stat => (
                        <div key={stat.label} className="flex flex-col items-center p-3 rounded-2xl bg-muted/30 min-w-[65px] border shadow-inner">
                            <span className="text-xs font-black uppercase opacity-50 mb-1 text-slate-900">{stat.label}</span>
                            <span className={cn("font-black text-xs", stat.color)}>{stat.val}</span>
                        </div>
                    ))}
                </div>
            </div>
            <div className="p-0 overflow-hidden">
                <ScrollArea className="w-full">
                    <div className="min-w-[1200px]">
                        <Table>
                            <TableHeader className="bg-slate-900 border-none">
                                <TableRow className="hover:bg-slate-900 border-none text-white">
                                    <TableHead className="w-28 sticky left-0 z-20 bg-slate-900 text-white font-black text-xs uppercase text-center py-4 border-r border-white/10 shadow-xl">LOG METRIC</TableHead>
                                    {orderedDays.map(day => (
                                        <TableHead key={day} className="text-white text-xs font-black text-center p-2 border-r border-white/10 min-w-[64px]">{day.toString().padStart(2, '0')}</TableHead>
                                    ))}
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {[
                                    { label: 'Arrived Time', data: dailyData.map(d => d.inTime), isTimeRow: true },
                                    { label: 'Dept. Time', data: dailyData.map(d => d.outTime), isTimeRow: true },
                                    { label: 'Working Hrs.', data: dailyData.map(d => d.workingHrs), isTimeRow: true },
                                    { label: 'O. Times Hrs.', data: dailyData.map(d => d.overTimeHrs) },
                                    { label: 'Status', data: dailyData.map(d => d.status), bold: true },
                                    { label: 'Shift', data: dailyData.map(d => d.shift) }
                                ].map((row, rIdx) => (
                                    <TableRow key={rIdx} className="hover:bg-primary/5 border-muted/50">
                                        <TableCell className="sticky left-0 z-10 bg-slate-100 dark:bg-slate-800 font-black text-xs uppercase py-3 border-r shadow-md text-slate-900 dark:text-slate-100">{row.label}</TableCell>
                                        {row.data.map((val, i) => {
                                            const dayInfo = dailyData[i];
                                            const isAbsent = dayInfo.status === 'A';
                                            const isHalfDay = dayInfo.status === 'HD';
                                            const isLateComer = dayInfo.isLate;

                                            return (
                                                <TableCell key={i} className={cn("text-center p-1 font-mono text-xs border-r border-muted/30 font-black", isAbsent && "bg-red-50/40")}>
                                                    {row.label === 'Status' ? (
                                                        <button
                                                            type="button"
                                                            disabled={isLocked}
                                                            onClick={() => cycleDayStatus(dayInfo.day, val)}
                                                            title={isLocked ? 'Locked — click Unlock to edit' : `Day ${dayInfo.day} (${val}): Click to cycle status. CL/ML above the remaining allowance count as LWP.`}
                                                            className={cn(
                                                                "w-full h-7 rounded-lg text-center font-mono font-black text-xs transition-transform flex items-center justify-center shadow-xs",
                                                                isLocked ? "opacity-75 cursor-not-allowed" : "active:scale-90 hover:ring-2 hover:ring-primary/40",
                                                                val === 'P' && "text-emerald-800 bg-emerald-100/90 border border-emerald-300",
                                                                val === 'HD' && "text-amber-950 bg-amber-300 font-black border-2 border-amber-500 shadow-xs ring-1 ring-amber-400",
                                                                val === 'OD' && "text-sky-900 bg-sky-200 font-black border border-sky-400",
                                                                (val === 'A' || val === 'LWP') && "text-white bg-red-600 font-black border-2 border-red-700 shadow-md ring-1 ring-red-400",
                                                                (val === 'WO' || val === 'H') && "text-indigo-900 bg-indigo-100 font-black border border-indigo-300",
                                                                (val === 'CL' || val === 'ML') && "text-teal-900 bg-teal-200 font-black border border-teal-400",
                                                                statusOverrides[dayInfo.day] && "ring-2 ring-amber-500 shadow-sm"
                                                            )}
                                                        >
                                                            {val}
                                                        </button>
                                                    ) : (row.label === 'Arrived Time' || row.label === 'Dept. Time') ? (
                                                        <div className="flex flex-col items-center gap-0.5">
                                                            {!isLocked ? (
                                                                <Input
                                                                    value={(row.label === 'Arrived Time' ? dayInfo.inTimeInput : dayInfo.outTimeInput) || ''}
                                                                    onChange={event => handleTimeEdit(dayInfo.dateStr, row.label === 'Arrived Time' ? 'inTime' : 'outTime', event.target.value)}
                                                                    onBlur={event => commitTimeEdit(dayInfo.dateStr, row.label === 'Arrived Time' ? 'inTime' : 'outTime', event.target.value)}
                                                                    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                                                                    inputMode="numeric"
                                                                    placeholder="--:--"
                                                                    aria-label={`${row.label} day ${dayInfo.day}`}
                                                                    title={`Day ${dayInfo.day}: type the punch time as HH:MM, then press Enter or click away.`}
                                                                    className={cn(
                                                                        "h-7 w-[58px] rounded-md border bg-white px-1 text-center font-mono text-xs font-bold text-slate-900",
                                                                        dayInfo.hasTimeEdit ? "border-amber-500 ring-2 ring-amber-300" : "border-slate-300",
                                                                        row.label === 'Arrived Time' && isLateComer && "border-red-400 text-red-700",
                                                                        isHalfDay && "border-amber-400"
                                                                    )}
                                                                />
                                                            ) : (
                                                                <span className={cn("font-mono font-black text-xs", val === '00:00' ? 'text-slate-400' : row.label === 'Arrived Time' ? 'text-emerald-700' : 'text-slate-800')}>
                                                                    {val === '00:00' ? '---' : val}
                                                                </span>
                                                            )}
                                                            {dayInfo.hasTimeEdit && <span className="text-[9px] font-black uppercase text-amber-700">edited</span>}
                                                        </div>
                                                    ) : row.label === 'Working Hrs.' ? (
                                                        isHalfDay ? (
                                                            <span
                                                                title="Half Day Working Hours"
                                                                className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-400 font-black shadow-2xs text-xs"
                                                            >
                                                                {val}
                                                            </span>
                                                        ) : isAbsent ? (
                                                            <span className="text-red-500 font-black text-xs">{val === '00:00' ? '---' : val}</span>
                                                        ) : (
                                                            <span className="text-slate-900 font-black text-xs">{val}</span>
                                                        )
                                                    ) : row.label === 'O. Times Hrs.' ? (
                                                        <span className="text-amber-600 font-black text-xs">{val}</span>
                                                    ) : (
                                                        <span className="text-slate-700 font-black text-xs">{val}</span>
                                                    )}
                                                </TableCell>
                                            );
                                        })}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </ScrollArea>
            </div>
            <CardFooter className="p-6 bg-slate-50/50 border-t flex flex-wrap items-end justify-between gap-3">
                {!employee ? <LinkEmployeeDialog biometricId={String(biometricData[0]?.employeeId)} nameFromFile={biometricData[0]?.name || 'Unknown'} /> : <>
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="grid gap-1">
                            <Label htmlFor={`break-days-${employee.id}`} className="text-xs font-bold text-slate-700">Break days</Label>
                            <Input id={`break-days-${employee.id}`} type="number" min="0" max={totalDaysInMonth} step="0.5" disabled={isLocked} value={breakDays} onChange={event => setBreakDays(Math.max(0, Math.min(totalDaysInMonth, Number(event.target.value) || 0)))} className="h-10 w-28 rounded-xl border-orange-200 bg-white text-center text-base font-bold text-slate-900" />
                        </div>
                        <div className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900">CL {cl}/{clLimit} · ML {ml}/{mlLimit} · LWP {matrixLwp}</div>
                        {leaveOverflow > 0 && <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">{leaveOverflow} CL/ML day(s) exceed the remaining allowance and will be counted as LWP.</div>}
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                        {isLocked && onUnlock && (
                            <Button type="button" variant="outline" onClick={onUnlock} className="h-10 rounded-xl border-amber-300 bg-amber-50 px-4 text-sm font-bold text-amber-800 hover:bg-amber-100">
                                <Unlock className="mr-2 h-4 w-4" />Unlock
                            </Button>
                        )}
                        <Button type="button" variant="outline" disabled={isSavingAttendance || isLocked} className="h-10 rounded-xl border-emerald-300 px-4 text-sm font-bold text-emerald-800" onClick={() => void saveEmployeeAttendance()}>
                            {isSavingAttendance ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : isLocked ? <Lock className="mr-2 h-4 w-4" /> : <ShieldCheck className="mr-2 h-4 w-4" />}
                            {isLocked ? 'Locked' : 'Save Attendance'}
                        </Button>
                        <Button type="button" disabled={isSavingAttendance || isLocked} className="h-10 rounded-xl bg-indigo-600 px-4 text-sm font-bold text-white hover:bg-indigo-700" onClick={() => void saveEmployeeAttendance()}>
                            {isLocked ? <Lock className="mr-2 h-4 w-4" /> : <Calculator className="mr-2 h-4 w-4" />}
                            {isLocked ? 'Sent & Locked' : 'Save & Send to Salary'}
                        </Button>
                        <ConfirmAttendanceDialog employee={employee} month={month} year={year} biometricRecords={biometricData} holidays={holidays?.holidays || []} salaries={salaries} onConfirm={async (c, l) => onConfirm(employee.id, c, ml, l, breakDays)} />
                    </div>
                </>}
            </CardFooter>
        </Card>
    );
};

export interface DetailedAttendanceReportProps {
    activeTabMonth?: number;
    activeTabYear?: number;
    latestParseResult?: AttendanceParseResult | null;
}

export default function DetailedAttendanceReport({
    activeTabMonth,
    activeTabYear,
    latestParseResult,
}: DetailedAttendanceReportProps = {}) {
    const { employees, salaries, leaveRequests = [], currentUser, currentUserRole, employeeGroups, getGroupName, currentUserProfile, updateUserProfile, biometricData, holidays, shifts, getShiftName, setSelectedUserIdForAdmin, selectedUserIdForAdmin, safeNonAdminUsers, currentBranchId, saveBiometricAttendance, saveBiometricData } = useData();
    const { toast } = useToast();
    const router = useRouter();
    const today = new Date();
    const [pdfSettings, setPdfSettings] = React.useState<PdfSettings>(() => ({ ...defaultAttendancePdfSettings, ...(currentUserProfile?.salaryPdfSettings || {}) }));
    const [isPdfSettingsOpen, setIsPdfSettingsOpen] = React.useState(false);
    const [lockedEmpIds, setLockedEmpIds] = React.useState<Set<string>>(new Set());
    const [timeCorrections, setTimeCorrections] = React.useState<Record<string, Record<string, TimeCorrection>>>({});
    const [statusOverrides, setStatusOverrides] = React.useState<Record<string, Record<number, string>>>({});

    const handleStatusOverrideChange = React.useCallback((employeeId: string, day: number, status: string) => {
        setStatusOverrides(prev => ({
            ...prev,
            [employeeId]: { ...prev[employeeId], [day]: status },
        }));
    }, []);

    const handleTimeCorrectionChange = React.useCallback((employeeId: string, date: string, field: 'inTime' | 'outTime', value: string) => {
        setTimeCorrections(prev => ({
            ...prev,
            [employeeId]: {
                ...prev[employeeId],
                [date]: { ...prev[employeeId]?.[date], [field]: value },
            },
        }));
    }, []);
    const localLockedPeriodRef = React.useRef<string>('');
    const localLockedIdsRef = React.useRef<Set<string>>(new Set());
    const manuallyUnlockedIdsRef = React.useRef<Set<string>>(new Set());

    React.useEffect(() => {
        if (currentUserProfile?.salaryPdfSettings) setPdfSettings(current => ({ ...defaultAttendancePdfSettings, ...currentUserProfile.salaryPdfSettings }));
    }, [currentUserProfile?.salaryPdfSettings]);

    const handleSavePdfSettings = async () => {
        try {
            await updateUserProfile({ salaryPdfSettings: pdfSettings });
            toast({ title: 'PDF settings saved', description: 'Attendance PDF layout preferences are shared with your app PDF settings.' });
            setIsPdfSettingsOpen(false);
        } catch (error) {
            toast({ title: 'Could not save PDF settings', description: error instanceof Error ? error.message : 'Try again.', variant: 'destructive' });
        }
    };

    const getInitialMonth = () => {
        if (activeTabMonth && activeTabMonth >= 1 && activeTabMonth <= 12) return activeTabMonth;
        if (typeof window !== 'undefined') {
            const stored = localStorage.getItem('sgpc_selected_attendance_month');
            if (stored && Number(stored) >= 1 && Number(stored) <= 12) return Number(stored);
        }
        return today.getMonth() + 1;
    };
    const getInitialYear = () => {
        if (activeTabYear && activeTabYear >= 2000) return activeTabYear;
        if (typeof window !== 'undefined') {
            const stored = localStorage.getItem('sgpc_selected_attendance_year');
            if (stored && Number(stored) >= 2000) return Number(stored);
        }
        return today.getFullYear();
    };

    const [startMonth, setStartMonth] = React.useState<number>(getInitialMonth);
    const [endMonth, setEndMonth] = React.useState<number>(today.getMonth() + 1);
    const [year, setYear] = React.useState<number>(getInitialYear);
    const [groupFilter, setGroupFilter] = React.useState('all');
    const [searchEmp, setSearchEmp] = React.useState('');
    const [selectedEmployeeIds, setSelectedEmployeeIds] = React.useState<string[]>([]);
    const [isMassProcessing, setIsMassProcessing] = React.useState(false);
    const [livePunches, setLivePunches] = React.useState<any[]>([]);
    const [reverseLogOrder, setReverseLogOrder] = React.useState(false);
    const [isSyncing, setIsSyncing] = React.useState(false);
    const [correctionOpen, setCorrectionOpen] = React.useState(false);
    const [correctionReason, setCorrectionReason] = React.useState('');
    const [correctionBusy, setCorrectionBusy] = React.useState(false);
    const isAdmin = currentUserRole === 'admin';
    const isExecutive = currentUserRole === 'executive';
    const canScopeBranch = isAdmin || isExecutive;

    // Synchronize with parent tabs when activeTabMonth or activeTabYear changes
    React.useEffect(() => {
        if (activeTabMonth && activeTabMonth >= 1 && activeTabMonth <= 12) {
            setStartMonth(activeTabMonth);
        }
    }, [activeTabMonth]);

    React.useEffect(() => {
        if (activeTabYear && activeTabYear >= 2000) {
            setYear(activeTabYear);
        }
    }, [activeTabYear]);

    // Active month for matrix calculation
    const activeMonth = startMonth;

    React.useEffect(() => { setTimeCorrections({}); setStatusOverrides({}); }, [activeMonth, year]);

    React.useEffect(() => {
        const periodKey = `${activeMonth}-${year}`;
        if (localLockedPeriodRef.current !== periodKey) {
            localLockedPeriodRef.current = periodKey;
            localLockedIdsRef.current = new Set();
            manuallyUnlockedIdsRef.current = new Set();
        }
        const locked = new Set<string>(localLockedIdsRef.current);
        (salaries || []).forEach(s => {
            if (s.month === activeMonth && s.year === year && s.isLocked && s.employeeId && !manuallyUnlockedIdsRef.current.has(s.employeeId)) {
                locked.add(s.employeeId);
            }
        });
        setLockedEmpIds(locked);
    }, [salaries, activeMonth, year]);

    const handleMonthChange = (newMonth: number) => {
        setStartMonth(newMonth);
        if (typeof window !== 'undefined') {
            try {
                localStorage.setItem('sgpc_selected_attendance_month', String(newMonth));
            } catch (_) { }
        }
    };

    const handleYearChange = (newYear: number) => {
        setYear(newYear);
        if (typeof window !== 'undefined') {
            try {
                localStorage.setItem('sgpc_selected_attendance_year', String(newYear));
            } catch (_) { }
        }
    };

    // Sync live/webhook punches from SQL machine database
    const syncLivePunches = React.useCallback(async () => {
        setIsSyncing(true);
        try {
            const branchParam = selectedUserIdForAdmin || currentUserProfile?.branchId || '';
            if (!currentUser || !branchParam) throw new Error('Sign in and select a branch before syncing biometric punches.');
            const token = await currentUser.getIdToken();
            const res = await fetch(`/api/biometric/sql-webhook?branchId=${encodeURIComponent(branchParam)}&limit=2000`, {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
            });
            if (res.ok) {
                const data = await res.json();
                const list = data.dataTable || data.records || data.punches || [];
                if (Array.isArray(list) && list.length > 0) {
                    setLivePunches(list);
                    toast({
                        title: "Machine Logs Synced",
                        description: `Loaded ${list.length} punches from machine database.`
                    });
                }
            } else {
                const result = await res.json().catch(() => null);
                throw new Error(result?.error || 'Could not load biometric punches.');
            }
        } catch (e) {
            console.error('Could not sync live punches:', e);
        } finally {
            setIsSyncing(false);
        }
    }, [selectedUserIdForAdmin, currentUserProfile, currentUser, toast]);

    React.useEffect(() => {
        syncLivePunches();
    }, [syncLivePunches]);

    const clearMatrixAttendance = async () => {
        if (!currentUser || correctionReason.trim().length < 10) {
            toast({ variant: 'destructive', title: 'A correction reason of at least 10 characters is required.' });
            return;
        }
        const ids = selectedEmployeeIds.length ? selectedEmployeeIds : employeesInReport.map(e => e.id);
        const branchId = selectedUserIdForAdmin || currentBranchId || currentUserProfile?.branchId || '';
        if (!branchId || !ids.length) {
            toast({ variant: 'destructive', title: 'Select a branch and at least one employee.' });
            return;
        }
        setCorrectionBusy(true);
        try {
            const token = await currentUser.getIdToken();
            const response = await fetch('/api/attendance/matrix-correction', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    branchId, employeeIds: ids,
                    startDate: `${year}-${String(activeMonth).padStart(2, '0')}-01`,
                    endDate: `${year}-${String(activeMonth).padStart(2, '0')}-${String(new Date(year, activeMonth, 0).getDate()).padStart(2, '0')}`,
                    reason: correctionReason.trim(),
                }),
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || 'Correction failed');
            toast({ title: 'Attendance cleared', description: `${result.removed} calculated records backed up. Sync fresh machine logs and reload the matrix.` });
            setCorrectionOpen(false);
            setCorrectionReason('');
            await syncLivePunches();
        } catch (error) {
            toast({ variant: 'destructive', title: 'Could not clear attendance', description: error instanceof Error ? error.message : 'Try again.' });
        } finally {
            setCorrectionBusy(false);
        }
    };

    const employeesInReport = React.useMemo(() => {
        const userEmployees = employees.filter(e => {
            if (canScopeBranch) {
                if (selectedUserIdForAdmin === null) return true;
                const matchesDirect = e.branchId === selectedUserIdForAdmin;
                const isBabaAjapalScope = selectedUserIdForAdmin === 'babaajapalsingh-branch-uid' || selectedUserIdForAdmin === 'baba-ajapal-singh-01' || selectedUserIdForAdmin === 'babaajapalsingh@gmail.com';
                const isBabaAjapalEmp = e.branchId === 'baba-ajapal-singh-01' || e.branchId === 'babaajapalsingh-branch-uid' || e.branchId === 'babaajapalsingh@gmail.com';
                return matchesDirect || (isBabaAjapalScope && isBabaAjapalEmp);
            }
            return e.branchId === currentUserProfile?.branchId;
        });
        let filtered = userEmployees;
        if (groupFilter !== 'all') filtered = groupFilter === 'unassigned' ? userEmployees.filter(e => !e.groupId) : userEmployees.filter(e => e.groupId === groupFilter);
        if (selectedEmployeeIds.length > 0) filtered = filtered.filter(e => selectedEmployeeIds.includes(e.id));
        if (searchEmp.trim()) {
            const q = searchEmp.toLowerCase().trim();
            filtered = filtered.filter(e =>
                e.name.toLowerCase().includes(q) ||
                (e.srNo && String(e.srNo).includes(q)) ||
                (e.biometricId && String(e.biometricId).toLowerCase().includes(q))
            );
        }
        return filtered.sort((a, b) => (a.srNo || 9999) - (b.srNo || 9999));
    }, [employees, groupFilter, selectedUserIdForAdmin, isAdmin, currentUserProfile, searchEmp, selectedEmployeeIds]);

    const machineDataGrouped = React.useMemo(() => {
        const data: BiometricRecord[] = [...(biometricData?.data || [])];

        // 1. Incorporate any fresh records from the currently active parsed file or live pull
        if (latestParseResult?.records && latestParseResult.records.length > 0) {
            latestParseResult.records.forEach((r) => {
                const exists = data.some(
                    (d) => String(d.employeeId) === String(r.employeeId) && normalizeDateStr(d.date) === normalizeDateStr(r.date)
                );
                if (!exists) {
                    data.push(r);
                }
            });
        }

        // 2. Incorporate local storage cached records if data array is still empty
        if (typeof window !== 'undefined') {
            try {
                const branchParam = selectedUserIdForAdmin || currentUserProfile?.branchId || '';
                const cached = localStorage.getItem(`sgpc_biometric_data_${branchParam}`) ||
                    localStorage.getItem('sgpc_biometric_data_latest') ||
                    localStorage.getItem('sgpc_latest_attendance_records');
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (Array.isArray(parsed)) {
                        parsed.forEach((r: BiometricRecord) => {
                            const exists = data.some(
                                (d) => String(d.employeeId) === String(r.employeeId) && normalizeDateStr(d.date) === normalizeDateStr(r.date)
                            );
                            if (!exists) data.push(r);
                        });
                    }
                }
            } catch (_) { }
        }

        // Load branch time limit policy from cache if available
        let branchTimeLimits: any = null;
        try {
            const branchParam = selectedUserIdForAdmin || currentUserProfile?.branchId || '';
            const cached = localStorage.getItem(`sgpc_time_limits_${branchParam}`);
            if (cached) branchTimeLimits = JSON.parse(cached);
        } catch (_) { }

        // Merge in live punches if not already in Firestore
        if (livePunches.length > 0) {
            const punchByEmpDate = new Map<string, any[]>();
            livePunches.forEach(p => {
                const empCode = String(p.employeeCode || p.biometricId || p.employeeId || '');
                const logDate = p.logDate || (p.punchTime ? p.punchTime.substring(0, 10) : '');
                if (!empCode || !logDate) return;
                const key = `${empCode}_${logDate}`;
                if (!punchByEmpDate.has(key)) punchByEmpDate.set(key, []);
                punchByEmpDate.get(key)!.push(p);
            });

            punchByEmpDate.forEach((punches, key) => {
                const [rawCode, logDate] = key.split('_');
                const matched = matchEmployee(rawCode, punches[0]?.name || punches[0]?.employeeName, employees);
                const empCode = matched ? matched.id : rawCode;
                const alreadyInFirestore = data.some(r => (String(r.employeeId) === empCode || String(r.employeeId) === rawCode) && normalizeDateStr(r.date) === normalizeDateStr(logDate));
                if (!alreadyInFirestore) {
                    punches.sort((a, b) => (a.logTime || '').localeCompare(b.logTime || ''));
                    const firstIn = punches[0]?.logTime || '00:00';
                    const lastOut = punches[punches.length - 1]?.logTime || firstIn;

                    // Evaluate status according to branch time limits
                    let status = 'P';
                    let isHalfDay = false;

                    if (branchTimeLimits?.enforceTimeLimits) {
                        const inMins = timeStringToMinutes(firstIn);
                        const outMins = timeStringToMinutes(lastOut);
                        let duration = 0;
                        if (inMins !== null && outMins !== null) {
                            duration = outMins - inMins;
                            if (duration < 0) duration += 1440;
                        }
                        const minHalfDayMins = (Number(branchTimeLimits.minHalfDayHours) || 4) * 60;
                        const minFullDayMins = (Number(branchTimeLimits.minFullDayHours) || 7) * 60;
                        const cutoffMins = branchTimeLimits.halfDayInTimeCutoff ? timeStringToMinutes(branchTimeLimits.halfDayInTimeCutoff) : null;

                        if (punches.length === 1 || duration === 0) {
                            status = 'HD';
                            isHalfDay = true;
                        } else if (duration < minHalfDayMins) {
                            status = 'A';
                            isHalfDay = false;
                        } else if (duration < minFullDayMins) {
                            status = 'HD';
                            isHalfDay = true;
                        } else if (cutoffMins !== null && inMins !== null && inMins > cutoffMins) {
                            status = 'HD';
                            isHalfDay = true;
                        }
                    }

                    data.push({
                        employeeId: empCode,
                        date: logDate,
                        inTime: firstIn,
                        outTime: lastOut,
                        status,
                        isHalfDay,
                    } as BiometricRecord);
                }
            });
        }

        const filtered = data.filter(r => {
            const parsed = parseRecordYearMonth(r.date);
            return parsed !== null && parsed.year === year && parsed.month === activeMonth;
        });

        const grouped: Record<string, BiometricRecord[]> = {};
        filtered.forEach(r => {
            const id = String(r.employeeId || '');
            if (!grouped[id]) grouped[id] = [];
            if (!grouped[id].some(existing => normalizeDateStr(existing.date) === normalizeDateStr(r.date))) {
                grouped[id].push(r);
            }

            // Index without leading zeros if numeric
            const stripped = id.replace(/^0+/, '');
            if (stripped && stripped !== id) {
                if (!grouped[stripped]) grouped[stripped] = [];
                if (!grouped[stripped].some(existing => normalizeDateStr(existing.date) === normalizeDateStr(r.date))) {
                    grouped[stripped].push(r);
                }
            }

            // Also cross-index by employee id, biometricId, srNo
            const emp = employees.find(e => e.id === id || String(e.biometricId) === id || String(e.biometricId) === stripped || String(e.srNo) === id);
            if (emp) {
                if (emp.id && emp.id !== id) {
                    if (!grouped[emp.id]) grouped[emp.id] = [];
                    if (!grouped[emp.id].some(existing => normalizeDateStr(existing.date) === normalizeDateStr(r.date))) {
                        grouped[emp.id].push(r);
                    }
                }
                if (emp.biometricId) {
                    const bioKey = String(emp.biometricId);
                    if (bioKey !== id) {
                        if (!grouped[bioKey]) grouped[bioKey] = [];
                        if (!grouped[bioKey].some(existing => normalizeDateStr(existing.date) === normalizeDateStr(r.date))) {
                            grouped[bioKey].push(r);
                        }
                    }
                }
                if (emp.srNo !== undefined) {
                    const srKey = String(emp.srNo);
                    if (srKey !== id) {
                        if (!grouped[srKey]) grouped[srKey] = [];
                        if (!grouped[srKey].some(existing => normalizeDateStr(existing.date) === normalizeDateStr(r.date))) {
                            grouped[srKey].push(r);
                        }
                    }
                }
            }
        });
        return grouped;
    }, [biometricData, latestParseResult, livePunches, activeMonth, year, employees, selectedUserIdForAdmin, currentUserProfile]);

    const getLogsForEmployee = React.useCallback((emp: Employee): BiometricRecord[] => {
        if (!emp) return [];
        const candidates = [
            emp.id ? String(emp.id) : '',
            emp.biometricId ? String(emp.biometricId) : '',
            emp.biometricId ? String(emp.biometricId).replace(/^0+/, '') : '',
            emp.srNo !== undefined ? String(emp.srNo) : '',
        ].filter(Boolean);

        const logsMap = new Map<string, BiometricRecord>();
        for (const c of candidates) {
            const list = machineDataGrouped[c];
            if (Array.isArray(list)) {
                list.forEach(r => {
                    const normalized = normalizeDateStr(r.date);
                    if (normalized && !logsMap.has(normalized)) {
                        logsMap.set(normalized, r);
                    }
                });
            }
        }
        return Array.from(logsMap.values());
    }, [machineDataGrouped]);

    const getMatrixRecordsForEmployee = React.useCallback((emp: Employee): BiometricRecord[] => {
        const logs = getLogsForEmployee(emp);
        const totalDays = new Date(year, activeMonth, 0).getDate();
        return Array.from({ length: totalDays }, (_, index) => {
            const day = index + 1;
            const date = `${year}-${String(activeMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const isSunday = new Date(date.replace(/-/g, '/')).getDay() === 0;
            const isHoliday = (holidays?.holidays || []).includes(date);
            const punch = logs.find(record => normalizeDateStr(record.date) === date);
            const approvedLeave = leaveRequests.find(request => {
                if (request.employeeId !== emp.id || request.status !== 'Approved') return false;
                const start = normalizeDateStr(String(request.startDate || '').slice(0, 10));
                const end = normalizeDateStr(String(request.endDate || request.startDate || '').slice(0, 10));
                return date >= start && date <= end && ['CL', 'ML', 'LWP', 'OD'].includes(request.type);
            });
            let status: string;
            if (isSunday) status = 'WO';
            else if (isHoliday) status = 'H';
            else if (punch) status = punch.isOnDuty || punch.status === 'OD' ? 'OD' : punch.isHalfDay || punch.status === 'HD' ? 'HD' : punch.status || 'P';
            else status = approvedLeave?.type || 'A';
            const override = statusOverrides[emp.id]?.[day];
            if (override) status = override;
            const correction = timeCorrections[emp.id]?.[date];
            const isCorrected = correction?.inTime !== undefined || correction?.outTime !== undefined;
            return {
                employeeId: emp.id,
                name: emp.name,
                date,
                inTime: correction?.inTime !== undefined ? correction.inTime : (punch?.inTime || ''),
                outTime: correction?.outTime !== undefined ? correction.outTime : (punch?.outTime || ''),
                status,
                isHalfDay: status === 'HD',
                isOnDuty: status === 'OD',
                remarks: isCorrected || override
                    ? `Attendance Matrix manual override${punch?.remarks ? ' — ' + punch.remarks : ''}`
                    : punch?.remarks || approvedLeave?.reason || `Attendance matrix (${status})`,
            };
        });
    }, [getLogsForEmployee, year, activeMonth, holidays, leaveRequests, timeCorrections, statusOverrides]);

    const handleScrollMatrixTop = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleScrollMatrixBottom = () => {
        window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    };

    const handleJumpToCard = (index: number) => {
        const el = document.getElementById(`attendance-emp-card-${index}`);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    };

    const getAttendanceBranchId = (employeeId: string) => {
        const employee = employees.find(item => item.id === employeeId);
        return currentBranchId || selectedUserIdForAdmin || currentUserProfile?.branchId || employee?.branchId || (currentUserRole === 'branch' ? currentUser?.uid : undefined);
    };

    const handleSaveMatrixAttendance = async (records: BiometricRecord[]) => {
        const targetBranch = records[0]?.employeeId ? getAttendanceBranchId(records[0].employeeId) : undefined;
        if (!targetBranch) throw new Error('Select a branch before saving attendance records.');
        const periodLabel = format(new Date(year, activeMonth - 1, 1), 'MMMM yyyy');
        const periodPrefix = `${year}-${String(activeMonth).padStart(2, '0')}-`;
        const periodRecords = records.filter(record => normalizeDateStr(record.date).startsWith(periodPrefix));
        if (!periodRecords.length) throw new Error(`No ${periodLabel} attendance rows were found to save. Reload the matrix and try again.`);
        if (periodRecords.length !== records.length) throw new Error(`Only ${periodLabel} attendance can be saved. Reload the matrix and try again.`);
        validatePayrollAttendance(periodRecords, periodLabel);
        await saveBiometricData(periodRecords, targetBranch);
    };

    const handleCommit = async (eid: string, cl: number, ml: number, lwp: number, breakDays: number) => {
        const targetBranch = getAttendanceBranchId(eid);
        if (!targetBranch) throw new Error('Select a branch before saving attendance records.');
        await saveBiometricAttendance(eid, activeMonth, year, cl, ml, lwp, breakDays, targetBranch);
        manuallyUnlockedIdsRef.current.delete(eid);
        localLockedIdsRef.current.add(eid);
        setLockedEmpIds(prev => new Set(prev).add(eid));
    };

    const handleUnlockEmployee = async (eid: string, empName: string) => {
        const existing = salaries.find(s => s.employeeId === eid && s.month === activeMonth && s.year === year);
        if (existing && existing.status !== 'draft') {
            toast({ title: 'Salary Already Approved', description: 'Non-draft salary records cannot be unlocked from the Attendance Matrix.', variant: 'destructive' });
            return;
        }
        if (firestore && existing?.id) {
            await setDoc(doc(firestore, 'salaries', existing.id), { isLocked: false, attendanceVerificationStatus: 'unverified' }, { merge: true });
        }
        localLockedIdsRef.current.delete(eid);
        manuallyUnlockedIdsRef.current.add(eid);
        setLockedEmpIds(prev => {
            const next = new Set(prev);
            next.delete(eid);
            return next;
        });
        toast({ title: 'Attendance Unlocked', description: `${empName} is unlocked for editing.` });
    };

    const handleUnlockAll = async () => {
        if (firestore) {
            const targets = salaries.filter(s => s.month === activeMonth && s.year === year && s.isLocked && s.status === 'draft' && employeesInReport.some(e => e.id === s.employeeId && getAttendanceBranchId(e.id) === s.branchId));
            if (targets.length > 0) {
                const batch = writeBatch(firestore);
                targets.forEach(s => batch.set(doc(firestore, 'salaries', s.id), { isLocked: false, attendanceVerificationStatus: 'unverified' }, { merge: true }));
                await batch.commit().catch(() => {});
            }
        }
        employeesInReport.forEach(e => manuallyUnlockedIdsRef.current.add(e.id));
        localLockedIdsRef.current.forEach(id => manuallyUnlockedIdsRef.current.add(id));
        localLockedIdsRef.current.clear();
        setLockedEmpIds(new Set());
        toast({ title: 'Attendance Matrix Unlocked', description: 'All draft attendance cards are unlocked for editing.' });
    };

    const handleMassCommit = async () => {
        setIsMassProcessing(true);
        try {
            const recordsByBranch = new Map<string, BiometricRecord[]>();
            let count = 0;
            for (const emp of employeesInReport) {
                if (lockedEmpIds.has(emp.id)) continue;
                const records = getMatrixRecordsForEmployee(emp);
                validatePayrollAttendance(records, format(new Date(year, activeMonth - 1, 1), 'MMMM yyyy'));
                const targetBranch = getAttendanceBranchId(emp.id);
                if (!targetBranch) throw new Error(`Select a branch before saving ${emp.name}'s attendance.`);
                recordsByBranch.set(targetBranch, [...(recordsByBranch.get(targetBranch) || []), ...records]);
                const countStatus = (status: string) => records.filter(record => record.status === status).length;
                const existing = salaries.find(s => s.employeeId === emp.id && s.month === activeMonth && s.year === year && s.branchId === targetBranch);
                const prior = salaries.filter(record => record.employeeId === emp.id && record.year === year && record.month < activeMonth && record.branchId === targetBranch && record.status === 'approved');
                const clLimit = Math.max(0, Math.min(Number(emp.allowedLeavesPerMonth ?? 3), Number(emp.allowedCL ?? 12) + Number(emp.carriedForwardLeaves || 0) - prior.reduce((sum, record) => sum + Number(record.cl || 0), 0)));
                const mlLimit = Math.max(0, Number(emp.allowedML ?? 10) - prior.reduce((sum, record) => sum + Number(record.ml || 0), 0));
                const rawCl = countStatus('CL') || Number(existing?.cl || 0);
                const rawMl = countStatus('ML') || Number(existing?.ml || 0);
                const cl = Math.min(rawCl, clLimit);
                const ml = Math.min(rawMl, mlLimit);
                const overflow = Math.max(0, rawCl - cl) + Math.max(0, rawMl - ml);
                const absentLwp = countStatus('LWP') + countStatus('A') + countStatus('HD') * 0.5;
                const lwp = absentLwp + overflow;
                await handleCommit(emp.id, cl, ml, lwp, Number(existing?.breakDays || 0));
                count++;
            }
            const totalRecords = Array.from(recordsByBranch.values()).reduce((sum, records) => sum + records.length, 0);
            for (const [branchId, records] of recordsByBranch) await saveBiometricData(records, branchId);
            const nextLocked = new Set(lockedEmpIds);
            localLockedIdsRef.current.forEach(id => nextLocked.add(id));
            setLockedEmpIds(nextLocked);
            toast({ title: 'Attendance saved and sent', description: `Saved & locked ${totalRecords.toLocaleString()} daily records for ${count} staff. Salary records are ready for the salary report.` });
        } catch (error) {
            toast({ title: `Could not save ${format(new Date(year, activeMonth - 1, 1), 'MMMM yyyy')} attendance`, description: error instanceof Error ? error.message : 'Please retry the save.', variant: 'destructive' });
        } finally { setIsMassProcessing(false); }
    };

    const handleExportMatrixExcel = () => {
        const totalDays = new Date(year, activeMonth, 0).getDate();
        const summaryRows: any[][] = [];
        const detailRows: any[][] = [];
        for (const emp of employeesInReport) {
            const records = getMatrixRecordsForEmployee(emp);
            const existing = salaries.find(record => record.employeeId === emp.id && record.month === activeMonth && record.year === year);
            const counts = (status: string) => records.filter(record => record.status === status).length;
            const lateShift = shifts.find(shift => shift.id === emp.shiftId);
            const shiftStart = lateShift ? timeStringToMinutes(lateShift.timing.split('-')[0]) : null;
            let totalMinutes = 0;
            let totalLate = 0;
            let totalOvertime = 0;
            records.forEach(record => {
                const inMinutes = timeStringToMinutes(record.inTime || '');
                const outMinutes = timeStringToMinutes(record.outTime || '');
                let worked = inMinutes !== null && outMinutes !== null ? outMinutes - inMinutes : 0;
                if (worked < 0) worked += 1440;
                if (record.status === 'P' || record.status === 'HD' || record.status === 'OD') totalMinutes += worked;
                const late = shiftStart !== null && inMinutes !== null ? Math.max(0, inMinutes - shiftStart) : 0;
                const shiftEnd = lateShift ? timeStringToMinutes(lateShift.timing.split('-')[1]) : null;
                const standardShiftMinutes = shiftStart !== null && shiftEnd !== null ? (shiftEnd - shiftStart + 1440) % 1440 : 420;
                const overtime = Math.max(0, worked - standardShiftMinutes);
                totalLate += late;
                totalOvertime += overtime;
                detailRows.push([emp.srNo || '', emp.name, emp.biometricId || '', getGroupName(emp.groupId), emp.designation || '', record.date, format(new Date(`${record.date}T00:00:00`), 'EEE'), record.status, record.inTime, record.outTime, worked ? `${Math.floor(worked / 60)}h ${worked % 60}m` : '', late, overtime, getShiftName(emp.shiftId), record.remarks || '']);
            });
            const prior = salaries.filter(record => record.employeeId === emp.id && record.year === year && record.month < activeMonth);
            const clLimit = Math.max(0, Math.min(Number(emp.allowedLeavesPerMonth ?? 3), Number(emp.allowedCL ?? 12) + Number(emp.carriedForwardLeaves || 0) - prior.reduce((sum, record) => sum + Number(record.cl || 0), 0)));
            const mlLimit = Math.max(0, Number(emp.allowedML ?? 10) - prior.reduce((sum, record) => sum + Number(record.ml || 0), 0));
            const clCount = Math.min(counts('CL') || Number(existing?.cl || 0), clLimit);
            const mlCount = Math.min(counts('ML') || Number(existing?.ml || 0), mlLimit);
            const lwp = Math.max(Number(existing?.lwp || 0), counts('LWP') + counts('A') + counts('HD') * 0.5 + Math.max(0, counts('CL') - clCount) + Math.max(0, counts('ML') - mlCount));
            const breakDays = Number(existing?.breakDays || 0);
            const payableDays = Math.max(0, totalDays - lwp - breakDays);
            const dailyColumns = records.flatMap(record => [record.status, record.inTime, record.outTime]);
            const contractEnd = getEmployeeServiceEndDate(emp);
            const contractLabel = contractEnd ? `${emp.contractType || 'Regular'} (Ends ${contractEnd})` : (emp.contractType || 'Regular');
            summaryRows.push([emp.srNo || '', emp.name, emp.biometricId || '', getGroupName(emp.groupId), emp.designation || '', contractLabel, counts('P'), counts('HD'), counts('OD'), counts('WO'), counts('H'), clCount, mlCount, lwp, breakDays, payableDays, `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`, totalLate, totalOvertime, ...dailyColumns]);
        }
        const summaryHeaders: any[] = ['SR No', 'Employee', 'Biometric ID', 'Department', 'Designation', 'Contract', 'Present', 'Half Days', 'On Duty', 'Week Off', 'Holidays', 'CL', 'ML', 'LWP', 'Break Days', 'Payable Days', 'Worked Time', 'Late Minutes', 'Overtime Minutes'];
        for (let day = 1; day <= totalDays; day++) summaryHeaders.push(`D${String(day).padStart(2, '0')} Status`, `D${String(day).padStart(2, '0')} In`, `D${String(day).padStart(2, '0')} Out`);
        const workbook = XLSX.utils.book_new();
        const summarySheet = XLSX.utils.aoa_to_sheet([summaryHeaders, ...summaryRows]);
        summarySheet['!freeze'] = { xSplit: 6, ySplit: 1 };
        summarySheet['!cols'] = summaryHeaders.map((_, index) => ({ wch: index < 6 ? (index === 1 ? 28 : 18) : 13 }));
        XLSX.utils.book_append_sheet(workbook, summarySheet, 'Monthly Summary');
        const detailHeaders = ['SR No', 'Employee', 'Biometric ID', 'Department', 'Designation', 'Date', 'Day', 'Status', 'First In', 'Last Out', 'Worked', 'Late Minutes', 'Overtime Minutes', 'Shift', 'Remarks'];
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([detailHeaders, ...detailRows]), 'Punch Details');
        XLSX.writeFile(workbook, `Attendance_Matrix_${year}_${String(activeMonth).padStart(2, '0')}.xlsx`);
        toast({ title: 'Excel attendance workbook exported', description: 'Includes monthly totals and a dated punch detail sheet with in/out times, late minutes, overtime, shifts, and remarks.' });
    };

    const handleExportMatrixPdf = () => {
        const doc = new jsPDF({ orientation: pdfSettings.orientation || 'landscape', unit: 'pt', format: pdfSettings.pageSize || 'legal' });
        const rows: any[][] = [];
        const toMinutes = (value: string) => timeStringToMinutes(value || '');
        for (const emp of employeesInReport) {
            const shift = shifts.find(item => item.id === emp.shiftId);
            const shiftStart = shift ? toMinutes(shift.timing.split('-')[0]) : null;
            const shiftEnd = shift ? toMinutes(shift.timing.split('-')[1]) : null;
            const shiftMinutes = shiftStart !== null && shiftEnd !== null ? (shiftEnd - shiftStart + 1440) % 1440 : 420;
            getMatrixRecordsForEmployee(emp).forEach(record => {
                const input = toMinutes(record.inTime || '');
                const output = toMinutes(record.outTime || '');
                let worked = input !== null && output !== null ? output - input : 0;
                if (worked < 0) worked += 1440;
                const late = shiftStart !== null && input !== null ? Math.max(0, input - shiftStart) : 0;
                const overtime = Math.max(0, worked - shiftMinutes);
                const safeParsedDate = () => {
                    if (!record.date) return null;
                    const clean = String(record.date).trim().replace(/\//g, '-');
                    const d = new Date(clean.includes('T') ? clean : `${clean}T00:00:00`);
                    return isNaN(d.getTime()) ? null : d;
                };
                const parsedDate = safeParsedDate();
                rows.push([
                    emp.srNo || '', emp.name, emp.biometricId || '', getGroupName(emp.groupId),
                    parsedDate ? format(parsedDate, 'dd MMM yyyy') : (record.date || '—'),
                    parsedDate ? format(parsedDate, 'EEE') : '—', record.status,
                    record.inTime, record.outTime,
                    worked ? `${Math.floor(worked / 60)}h ${worked % 60}m` : '', late, overtime,
                    getShiftName(emp.shiftId), record.remarks || '',
                ]);
            });
        }
        const branchLabel = currentUserProfile?.branchName || currentUserProfile?.displayName || 'Institutional Attendance';
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(Math.max(14, pdfSettings.fontSize + 7));
        doc.text('Attendance Matrix & Punch Detail', 32, 30);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(Math.max(9, pdfSettings.fontSize));
        doc.text(`${branchLabel} · ${format(new Date(year, activeMonth - 1, 1), 'MMMM yyyy')} · ${employeesInReport.length} staff`, 32, 45);
        (doc as any).autoTable({
            startY: 56,
            head: [['SR', 'Employee', 'Bio ID', 'Department', 'Date', 'Day', 'Status', 'First In', 'Last Out', 'Worked', 'Late min', 'OT min', 'Shift', 'Remarks']],
            body: rows,
            theme: 'grid',
            margin: { left: 24, right: 24, top: 28, bottom: 28 },
            styles: {
                font: 'helvetica',
                fontSize: pdfSettings.fontSize,
                cellPadding: pdfSettings.cellPadding,
                minCellHeight: pdfSettings.minCellHeight,
                fontStyle: pdfSettings.isAllTextBold ? 'bold' : 'normal',
                halign: pdfSettings.isAllTextCentered ? 'center' : 'left',
                overflow: 'linebreak',
                valign: 'middle',
            },
            headStyles: { fillColor: [15, 43, 61], textColor: [255, 255, 255], fontStyle: pdfSettings.isHeaderBold ? 'bold' : 'normal', halign: 'center' },
            columnStyles: { 0: { cellWidth: 28 }, 1: { cellWidth: 92 }, 2: { cellWidth: 48 }, 3: { cellWidth: 70 }, 4: { cellWidth: 58 }, 5: { cellWidth: 28 }, 6: { cellWidth: 36 }, 7: { cellWidth: 43 }, 8: { cellWidth: 43 }, 9: { cellWidth: 43 }, 10: { cellWidth: 40 }, 11: { cellWidth: 40 }, 12: { cellWidth: 62 }, 13: { cellWidth: 'auto' } },
            didDrawPage: () => {
                const page = doc.getNumberOfPages();
                doc.setFontSize(8);
                doc.text(`Generated ${format(new Date(), 'dd MMM yyyy HH:mm')} · Page ${page}`, doc.internal.pageSize.getWidth() - 225, doc.internal.pageSize.getHeight() - 12);
            },
        });
        doc.save(`Attendance_Matrix_${year}_${String(activeMonth).padStart(2, '0')}.pdf`);
        toast({ title: 'Attendance PDF exported', description: 'The PDF uses your saved page, font, and spacing preferences.' });
    };

    return (
        <div className="space-y-10 animate-in fade-in duration-500 text-slate-900">
            <Card className="no-print rounded-[3rem] border-none shadow-xl overflow-hidden bg-white/50 backdrop-blur-sm text-slate-900">
                <CardHeader className="bg-primary/5 border-b py-8 flex-row items-center justify-between flex-wrap gap-6 px-10 text-slate-900">
                    <div>
                        <div className="flex items-center gap-2">
                            <CardTitle className="text-3xl font-black tracking-tighter text-slate-900 uppercase">Attendance Matrix</CardTitle>
                            <Badge className="bg-indigo-600 text-white font-extrabold text-xs uppercase">
                                {format(new Date(year, activeMonth - 1, 1), 'MMMM yyyy')}
                            </Badge>
                        </div>
                        <CardDescription className="font-medium text-slate-600">
                            High-speed verification and real-time editing of biometric logs across all staff.
                        </CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <Button
                            variant={reverseLogOrder ? "default" : "outline"}
                            size="sm"
                            className={cn(
                                "rounded-2xl font-bold h-11 border-primary/20 gap-1.5 shadow-sm transition-all",
                                reverseLogOrder ? "bg-purple-700 hover:bg-purple-800 text-white" : "text-slate-700 hover:bg-primary/5"
                            )}
                            onClick={() => setReverseLogOrder(!reverseLogOrder)}
                            title="Toggle reverse date order (show latest date first: 31 → 1)"
                        >
                            <ArrowUpDown className="h-4 w-4" />
                            {reverseLogOrder ? "Reverse Order (31 → 1)" : "Normal Order (1 → 31)"}
                        </Button>

                        <Dialog open={correctionOpen} onOpenChange={setCorrectionOpen}>
                            <DialogTrigger asChild>
                                <Button variant="outline" size="sm" className="rounded-2xl font-bold h-11 border-red-200 text-red-700 gap-1.5">
                                    <Trash2 className="h-4 w-4" /> Clear Incorrect Data
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Clear calculated attendance</DialogTitle>
                                    <DialogDescription>
                                        Clears {selectedEmployeeIds.length ? selectedEmployeeIds.length + ' selected employees' : 'all displayed employees'} for {format(new Date(year, activeMonth - 1, 1), 'MMMM yyyy')}.
                                        Original machine punches remain untouched. Approved payroll is protected. A backup is kept for audit.
                                    </DialogDescription>
                                </DialogHeader>
                                <Label htmlFor="attendance-correction-reason">Reason for correction</Label>
                                <Input id="attendance-correction-reason" value={correctionReason} onChange={e => setCorrectionReason(e.target.value)} placeholder="Explain why this data is incorrect" />
                                <DialogFooter>
                                    <Button variant="outline" onClick={() => setCorrectionOpen(false)}>Cancel</Button>
                                    <Button variant="destructive" disabled={correctionBusy || correctionReason.trim().length < 10} onClick={clearMatrixAttendance}>
                                        {correctionBusy ? 'Clearing...' : 'Confirm Clear & Backup'}
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                        <Button
                            variant="outline"
                            size="sm"
                            className="rounded-2xl font-bold h-11 border-primary/20 text-primary hover:bg-primary/5 shadow-sm gap-1.5"
                            onClick={syncLivePunches}
                            disabled={isSyncing}
                        >
                            <RefreshCw className={cn("h-4 w-4", isSyncing && "animate-spin text-amber-500")} />
                            {isSyncing ? "Syncing..." : "Sync Logs"}
                        </Button>

                        <Dialog open={isPdfSettingsOpen} onOpenChange={setIsPdfSettingsOpen}>
                            <DialogTrigger asChild><Button variant="outline" className="h-11 rounded-2xl gap-2 font-bold"><Settings2 className="h-4 w-4" /> PDF Format</Button></DialogTrigger>
                            <DialogContent className="max-w-lg">
                                <DialogHeader><DialogTitle>Attendance PDF formatting</DialogTitle><DialogDescription>Choose the page layout and readable table spacing for this export.</DialogDescription></DialogHeader>
                                <div className="grid grid-cols-2 gap-4 py-3">
                                    <div className="grid gap-2"><Label>Paper size</Label><Select value={pdfSettings.pageSize || 'legal'} onValueChange={value => setPdfSettings(current => ({ ...current, pageSize: value as PdfSettings['pageSize'] }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="a4">A4</SelectItem><SelectItem value="legal">Legal</SelectItem><SelectItem value="a3">A3</SelectItem></SelectContent></Select></div>
                                    <div className="grid gap-2"><Label>Orientation</Label><Select value={pdfSettings.orientation || 'landscape'} onValueChange={value => setPdfSettings(current => ({ ...current, orientation: value as PdfSettings['orientation'] }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="landscape">Landscape</SelectItem><SelectItem value="portrait">Portrait</SelectItem></SelectContent></Select></div>
                                    <div className="grid gap-2"><Label>Font size (6–14 pt)</Label><Input type="number" min="6" max="14" value={pdfSettings.fontSize} onChange={event => setPdfSettings(current => ({ ...current, fontSize: Math.max(6, Math.min(14, Number(event.target.value) || 8)) }))} /></div>
                                    <div className="grid gap-2"><Label>Cell padding (1–10 pt)</Label><Input type="number" min="1" max="10" value={pdfSettings.cellPadding} onChange={event => setPdfSettings(current => ({ ...current, cellPadding: Math.max(1, Math.min(10, Number(event.target.value) || 3)) }))} /></div>
                                </div>
                                <DialogFooter><Button onClick={() => void handleSavePdfSettings()}>Save formatting</Button></DialogFooter>
                            </DialogContent>
                        </Dialog>
                        <Button variant="outline" className="h-11 rounded-2xl gap-2 font-bold" onClick={handleExportMatrixPdf}><FileDown className="h-4 w-4" /> Export PDF</Button>

                        {lockedEmpIds.size > 0 && (
                            <Button
                                type="button"
                                variant="outline"
                                className="h-11 rounded-2xl border-amber-300 bg-amber-50 px-5 font-black text-amber-800 hover:bg-amber-100 gap-1.5"
                                onClick={() => void handleUnlockAll()}
                            >
                                <Unlock className="h-4 w-4" />
                                Unlock Matrix
                            </Button>
                        )}
                        <Button
                            size="sm"
                            className="rounded-2xl font-black h-11 px-8 shadow-xl bg-primary text-white active:scale-95 transition-all gap-1.5"
                            onClick={handleMassCommit}
                            disabled={isMassProcessing || employeesInReport.length === 0 || (employeesInReport.length > 0 && employeesInReport.every(e => lockedEmpIds.has(e.id)))}
                        >
                            {isMassProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : (employeesInReport.length > 0 && employeesInReport.every(e => lockedEmpIds.has(e.id))) ? <Lock className="h-4 w-4 text-amber-400" /> : <SaveAll className="h-4 w-4 text-amber-400" />}
                            {(employeesInReport.length > 0 && employeesInReport.every(e => lockedEmpIds.has(e.id))) ? 'Matrix Locked (Sent)' : 'Save All & Send to Salary'}
                        </Button>
                    </div>
                </CardHeader>
                <CardContent className="p-8 px-10 text-slate-900">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-6 text-slate-900">
                        {canScopeBranch && (
                            <div className="grid gap-2 text-slate-900">
                                <Label className="text-xs font-black uppercase text-muted-foreground ml-1">Branch Focus</Label>
                                <Select value={selectedUserIdForAdmin || 'all'} onValueChange={v => setSelectedUserIdForAdmin(v === 'all' ? null : v)}>
                                    <SelectTrigger className="h-12 rounded-2xl bg-white border-none font-bold shadow-inner text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        <SelectItem value="all">All Branches</SelectItem>
                                        {safeNonAdminUsers.map(u => <SelectItem key={u.uid} value={u.uid}>{u.displayName}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                        <div className="grid gap-2 lg:col-span-2 text-slate-900">
                            <Label className="text-xs font-black uppercase text-muted-foreground ml-1">Period Range</Label>
                            <div className="flex gap-2 text-slate-900">
                                <Select value={String(startMonth)} onValueChange={v => handleMonthChange(Number(v))}>
                                    <SelectTrigger className="h-12 rounded-2xl bg-white border-none shadow-inner flex-1 text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (<SelectItem key={m} value={String(m)} className="font-bold">{format(new Date(2000, m - 1, 1), 'MMMM')}</SelectItem>))}
                                    </SelectContent>
                                </Select>
                                <Select value={String(year)} onValueChange={(v) => handleYearChange(Number(v))}>
                                    <SelectTrigger className="h-12 rounded-2xl bg-white border-none font-bold w-28 shadow-inner text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        {[2024, 2025, 2026].map(y => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Search staff by Name, SR, or Machine ID */}
                        <div className="grid gap-2 text-slate-900">
                            <Label className="text-xs font-black uppercase text-muted-foreground ml-1">Search Staff</Label>
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <Input
                                    placeholder="Name, SR, ID..."
                                    value={searchEmp}
                                    onChange={e => setSearchEmp(e.target.value)}
                                    className="h-12 pl-9 rounded-2xl bg-white border-none font-bold shadow-inner text-slate-900 text-xs"
                                />
                            </div>
                        </div>

                        <div className="grid gap-2 text-slate-900">
                            <Label className="text-xs font-black uppercase text-muted-foreground ml-1">Staff Precision</Label>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="h-12 rounded-2xl bg-white border-none font-bold shadow-inner justify-between px-4 text-slate-900">
                                        {selectedEmployeeIds.length === 0 ? "All Staff" : `${selectedEmployeeIds.length} Selected`}
                                        <ChevronRight className="h-4 w-4 opacity-50 ml-2" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent className="w-72 rounded-2xl shadow-2xl text-slate-900" align="start">
                                    <DropdownMenuLabel className="text-xs font-black uppercase">Institutional Registry</DropdownMenuLabel>
                                    <div className="p-2 flex gap-1">
                                        <Button variant="ghost" size="sm" className="flex-1 text-xs font-black uppercase h-7" onClick={() => setSelectedEmployeeIds(employees.map(e => e.id))}>All Staff</Button>
                                        <Button variant="ghost" size="sm" className="flex-1 text-xs font-black uppercase h-7" onClick={() => setSelectedEmployeeIds([])}>Clear</Button>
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
                        <div className="grid gap-2 text-slate-900"><Label className="text-xs font-black uppercase text-muted-foreground ml-1">Department</Label><Select value={groupFilter} onValueChange={setGroupFilter}><SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900"><SelectValue placeholder="All" /></SelectTrigger><SelectContent className="rounded-2xl shadow-2xl text-slate-900"><SelectItem value="all" className="font-bold">Institutional View</SelectItem>{employeeGroups.sort((a, b) => (a.srNo || 999) - (b.srNo || 999)).map(g => (<SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>))}</SelectContent></Select></div>
                    </div>
                </CardContent>
            </Card>
            <div className="space-y-10">
                {employeesInReport.length > 0 ? (
                    employeesInReport.map((emp, idx) => (
                        <div key={emp.id} id={`attendance-emp-card-${idx}`} className="scroll-mt-24">
                            <EmployeePerformanceCard
                                key={`${emp.id}-${year}-${activeMonth}`}
                                employee={emp}
                                salaries={salaries}
                                biometricData={getLogsForEmployee(emp)}
                                leaveRequests={leaveRequests}
                                shifts={shifts}
                                holidays={holidays}
                                year={year}
                                month={activeMonth}
                                getGroupName={getGroupName}
                                getShiftName={getShiftName}
                                onConfirm={handleCommit}
                                onSaveAttendance={handleSaveMatrixAttendance}
                                timeCorrections={timeCorrections[emp.id] || {}}
                                onTimeCorrectionChange={(date, field, value) => handleTimeCorrectionChange(emp.id, date, field, value)}
                                statusOverrides={statusOverrides[emp.id] || {}}
                                onStatusOverrideChange={(day, status) => handleStatusOverrideChange(emp.id, day, status)}
                                reverseLogOrder={reverseLogOrder}
                                isLocked={lockedEmpIds.has(emp.id)}
                                onUnlock={() => void handleUnlockEmployee(emp.id, emp.name)}
                            />
                        </div>
                    ))
                ) : (
                    <div className="p-32 text-center text-muted-foreground border-4 border-dashed rounded-[4rem] bg-muted/5">
                        <FileSearch className="h-20 w-20 mx-auto opacity-10 mb-6" />
                        <p className="text-2xl font-black uppercase tracking-tight text-slate-400">Registry Scope Empty</p>
                    </div>
                )}
            </div>

            <AttendanceMatrixSideRibbon
                totalRows={employeesInReport.length}
                onScrollToTop={handleScrollMatrixTop}
                onScrollToBottom={handleScrollMatrixBottom}
                onJumpToIndex={handleJumpToCard}
            />
        </div>
    );
}
