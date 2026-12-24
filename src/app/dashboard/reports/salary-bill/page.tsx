'use client';

import * as React from 'react';
import { useData } from '@/context/data-context';
import type { Employee, Salary, PdfSettings, Shift, EmployeeGroup } from '@/lib/types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, Search, Printer, Type, LayoutGrid, MoveVertical, Loader2, ShieldCheck, Calculator, Save, ChevronRight, AlertCircle, FileSpreadsheet, X, RefreshCw, Settings2, MessageSquare, Maximize2, Bus, ChevronDown, ChevronUp, SlidersHorizontal, ArrowUp, ArrowDown, Lock, Calendar } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { format, isValid, parseISO, getDaysInMonth } from 'date-fns';
import { Table, TableBody, TableCell, TableFooter as SummaryFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Suspense } from 'react';
import { cn } from '@/lib/utils';
import { doc, updateDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { SalaryMismatchPopover } from '@/app/dashboard/salary/full-review-tab';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuLabel, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import '@/lib/pdf/autotable-compat';
import * as XLSX from 'xlsx';
import { ImportSalaryDialog } from '@/components/salary/import-salary-dialog';
import { isCentralOversightUser, resolveBranchKeys, matchesBranchKeys } from '@/lib/branch-alias-resolver';
import { generateSecurePdf } from '@/lib/secure-export';
import { ensureGurmukhiPdfFonts, getGurmukhiFontName } from '@/lib/pdf-gurmukhi-fonts';
import { openExcelWorkspaceDialog } from '@/lib/desktop-document-workspace';
import { isElectronDesktopRuntime } from '@/lib/desktop-preferences';
import { resolveAuthenticatedBranchName } from '@/lib/reporting/report-formatters';
import { integerDecimalFormatter as currencyFormatter } from '@/lib/indian-number-formatters';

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
    } catch (e) { }
    return contract.toUpperCase();
};

interface SalaryComponentColumn {
    id: string;
    label: string;
    shortLabel: string;
    type: 'earning' | 'deduction' | 'summary';
    getValue: (salary: Salary, emp?: Employee) => number;
}

const ALL_SALARY_COMPONENTS: SalaryComponentColumn[] = [
    {
        id: 'employer_epf',
        label: 'Employer EPF (12%)',
        shortLabel: 'EPF (ER)',
        type: 'earning',
        getValue: (s, emp) => {
            const isVan = emp?.calculationSource === 'Monthly Rent' || (emp?.fleet && emp.fleet.length > 0) || (s.fleetBreakdown && s.fleetBreakdown.length > 0);
            if (isVan) return 0;
            return Math.round(s.earnings?.find(e => e.name.toLowerCase() === 'employer epf')?.value || 0);
        }
    },
    {
        id: 'employer_esi',
        label: 'Employer ESI (4%)',
        shortLabel: 'ESI (ER)',
        type: 'earning',
        getValue: (s, emp) => {
            const isVan = emp?.calculationSource === 'Monthly Rent' || (emp?.fleet && emp.fleet.length > 0) || (s.fleetBreakdown && s.fleetBreakdown.length > 0);
            if (isVan) return 0;
            return Math.round(s.earnings?.find(e => e.name.toLowerCase() === 'employer esi')?.value || 0);
        }
    },
    {
        id: 'gross_salary',
        label: 'Gross Salary',
        shortLabel: 'Gross',
        type: 'summary',
        getValue: (s) => Math.round(Number(s.grossSalary) || 0)
    },
    {
        id: 'employee_epf',
        label: 'Employee EPF (12%)',
        shortLabel: 'EPF (EE)',
        type: 'deduction',
        getValue: (s, emp) => {
            const isVan = emp?.calculationSource === 'Monthly Rent' || (emp?.fleet && emp.fleet.length > 0) || (s.fleetBreakdown && s.fleetBreakdown.length > 0);
            if (isVan) return 0;
            return Math.round(s.deductions?.find(d => d.name.toLowerCase() === 'epf')?.value || 0);
        }
    },
    {
        id: 'employee_esi',
        label: 'Employee ESI (0.75%)',
        shortLabel: 'ESI (EE)',
        type: 'deduction',
        getValue: (s, emp) => {
            const isVan = emp?.calculationSource === 'Monthly Rent' || (emp?.fleet && emp.fleet.length > 0) || (s.fleetBreakdown && s.fleetBreakdown.length > 0);
            if (isVan) return 0;
            return Math.round(s.deductions?.find(d => d.name.toLowerCase() === 'esi')?.value || 0);
        }
    },
    {
        id: 'tds_deduction',
        label: 'TDS Deduction (Sec 194C / IT)',
        shortLabel: 'TDS',
        type: 'deduction',
        getValue: (s, emp) => {
            const isVan = emp?.calculationSource === 'Monthly Rent' || (emp?.fleet && emp.fleet.length > 0) || (s.fleetBreakdown && s.fleetBreakdown.length > 0);
            if (isVan) {
                if (s.tdsDeduction !== undefined && s.tdsDeduction > 0) return Math.round(s.tdsDeduction);
                if (s.fleetBreakdown && s.fleetBreakdown.length > 0) {
                    return s.fleetBreakdown.reduce((sum, v) => sum + (v.tds || 0), 0);
                }
                return Math.round(s.deductions?.find(d => d.name.toLowerCase().includes('tds'))?.value || (s.basicSalary * 0.01));
            }
            return Math.round(s.deductions?.find(d => d.name.toLowerCase().includes('tds'))?.value || (s.tdsDeduction || 0));
        }
    },
    {
        id: 'advance_deduction',
        label: 'Advance / Loan Deduction',
        shortLabel: 'Advance',
        type: 'deduction',
        getValue: (s) => {
            const adv = s.deductions?.find(d => d.name.toLowerCase().includes('advance') || d.name.toLowerCase().includes('loan'))?.value || 0;
            return Math.round(adv);
        }
    },
    {
        id: 'total_deductions',
        label: 'Total Deductions',
        shortLabel: 'Total Ded',
        type: 'summary',
        getValue: (s, emp) => {
            const isVan = emp?.calculationSource === 'Monthly Rent' || (emp?.fleet && emp.fleet.length > 0) || (s.fleetBreakdown && s.fleetBreakdown.length > 0);
            if (isVan) {
                if (s.tdsDeduction !== undefined && s.tdsDeduction > 0) return Math.round(s.tdsDeduction);
                if (s.fleetBreakdown && s.fleetBreakdown.length > 0) {
                    return s.fleetBreakdown.reduce((sum, v) => sum + (v.tds || 0), 0);
                }
                return Math.round(s.deductions?.find(d => d.name.toLowerCase().includes('tds'))?.value || (s.basicSalary * 0.01));
            }
            const empEpf = Math.round(s.deductions?.find(d => d.name.toLowerCase() === 'epf')?.value || 0);
            const others = Math.round((s.deductions || []).filter(d => d.name.toLowerCase() !== 'epf').reduce((sum, d) => sum + (Number(d.value) || 0), 0));
            return empEpf + others;
        }
    }
];

const RearrangeColumnsDialog = ({
    open,
    onOpenChange,
    columnOrder,
    onSaveOrder,
    visibleComponents
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    columnOrder: string[];
    onSaveOrder: (newOrder: string[]) => void;
    visibleComponents: SalaryComponentColumn[];
}) => {
    const [localOrder, setLocalOrder] = React.useState<string[]>(columnOrder);

    React.useEffect(() => {
        setLocalOrder(columnOrder);
    }, [columnOrder, open]);

    const moveCol = (index: number, direction: 'up' | 'down') => {
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= localOrder.length) return;
        const updated = [...localOrder];
        const [moved] = updated.splice(index, 1);
        updated.splice(targetIndex, 0, moved);
        setLocalOrder(updated);
    };

    const handleReset = () => {
        const defaultOrder = ALL_SALARY_COMPONENTS.map(c => c.id);
        setLocalOrder(defaultOrder);
    };

    const handleApply = () => {
        onSaveOrder(localOrder);
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-md rounded-3xl p-6">
                <DialogHeader>
                    <DialogTitle className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
                        <SlidersHorizontal className="h-5 w-5 text-primary" />
                        Rearrange Salary Components
                    </DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">
                        Reorder earnings and deductions. The table view, PDF export, and Excel export will immediately update to reflect your custom sequence. Columns with 0 across all records are automatically hidden.
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-2 py-4">
                    {localOrder.map((colId, idx) => {
                        const comp = ALL_SALARY_COMPONENTS.find(c => c.id === colId);
                        if (!comp) return null;
                        const isVisible = visibleComponents.some(c => c.id === colId);
                        return (
                            <div
                                key={colId}
                                className={cn(
                                    "flex items-center justify-between p-2.5 rounded-xl border bg-white shadow-xs",
                                    !isVisible && "opacity-50 bg-slate-50 border-dashed"
                                )}
                            >
                                <div className="flex items-center gap-2">
                                    <Badge variant="outline" className={cn(
                                        "text-[8px] font-black uppercase px-1.5 h-4",
                                        comp.type === 'earning' && "bg-emerald-50 text-emerald-700 border-emerald-300",
                                        comp.type === 'deduction' && "bg-red-50 text-red-700 border-red-300",
                                        comp.type === 'summary' && "bg-slate-100 text-slate-700 border-slate-300"
                                    )}>
                                        {comp.type}
                                    </Badge>
                                    <span className="font-bold text-xs text-slate-800">{comp.label}</span>
                                    {!isVisible && <span className="text-[9px] text-muted-foreground italic">(0 across bill - hidden)</span>}
                                </div>
                                <div className="flex items-center gap-1">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 rounded-lg"
                                        disabled={idx === 0}
                                        onClick={() => moveCol(idx, 'up')}
                                    >
                                        <ArrowUp className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 rounded-lg"
                                        disabled={idx === localOrder.length - 1}
                                        onClick={() => moveCol(idx, 'down')}
                                    >
                                        <ArrowDown className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </div>
                        );
                    })}
                </div>
                <div className="flex items-center justify-between pt-2">
                    <Button type="button" variant="ghost" size="sm" onClick={handleReset} className="text-xs font-bold text-slate-500">
                        Reset Default
                    </Button>
                    <div className="flex items-center gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="rounded-xl font-bold text-xs">
                            Cancel
                        </Button>
                        <Button type="button" size="sm" onClick={handleApply} className="rounded-xl font-black text-xs bg-primary text-white">
                            Apply Order
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};


const EditableSalaryRow = ({
    salary,
    allSalaries,
    getEmployeeInfo,
    employeeGroups,
    onRowChange,
    isAdmin,
    showRemarks,
    boxSize = 'standard',
    rowIndex,
    isApproved = false,
    visibleComponents = ALL_SALARY_COMPONENTS
}: {
    salary: Salary,
    allSalaries: Salary[],
    getEmployeeInfo: (id: string) => Employee,
    employeeGroups: EmployeeGroup[],
    onRowChange: (id: string, updated: Salary) => void,
    isAdmin: boolean,
    showRemarks?: boolean,
    boxSize?: 'compact' | 'standard' | 'spacious' | 'large',
    rowIndex: number,
    isApproved?: boolean,
    visibleComponents?: SalaryComponentColumn[]
}) => {
    const [localSalary, setLocalSalary] = React.useState<Salary>(salary);
    const [isSaving, setIsSaving] = React.useState(false);
    const [isFleetExpanded, setIsFleetExpanded] = React.useState(false);

    const emp = getEmployeeInfo(salary.employeeId);
    const hasStructure = !!emp.salaryStructureId;
    const group = emp.groupId ? employeeGroups.find(g => g.id === emp.groupId) : null;
    const isMonthlyRentGroup = group?.calculationSource === 'Monthly Rent';
    const isVanContractor = isMonthlyRentGroup || emp?.calculationSource === 'Monthly Rent' || (localSalary.fleetBreakdown && localSalary.fleetBreakdown.length > 0) || (emp?.fleet && emp.fleet.length > 0);

    const prevMonth = salary.month === 1 ? 12 : salary.month - 1;
    const prevYear = salary.month === 1 ? salary.year - 1 : salary.year;
    const previousSalary = (allSalaries || []).find(s => s.employeeId === salary.employeeId && s.month === prevMonth && s.year === prevYear && s.status === 'approved');

    const adj = localSalary.salaryAdjustment;
    const baseAmount = Math.round(Number(localSalary.baseAmount) || 0);
    let incrementAmount = 0;
    if (adj) {
        incrementAmount = Math.round((Number(adj.amount) || 0) + (baseAmount * (Number(adj.percentage) || 0) / 100));
        if (adj.type === 'decrease') incrementAmount = -incrementAmount;
    }
    const revisedBase = baseAmount + incrementAmount;

    const vanBreakdownList = React.useMemo(() => {
        if (localSalary.fleetBreakdown && localSalary.fleetBreakdown.length > 0) {
            return localSalary.fleetBreakdown;
        }
        if (emp?.fleet && emp.fleet.length > 0) {
            const totalD = localSalary.totalDays || 30;
            const daysWorked = localSalary.payableDays || totalD;
            return emp.fleet.map(v => {
                const amountPayable = Math.round((v.amount / totalD) * daysWorked);
                const vanTds = Math.round(amountPayable * 0.01);
                return {
                    vanNumber: v.vanNumber,
                    routeNo: v.routeNo,
                    amount: v.amount,
                    daysWorked,
                    amountPayable,
                    tds: vanTds,
                    net: amountPayable - vanTds
                };
            });
        }
        return [];
    }, [localSalary.fleetBreakdown, emp?.fleet, localSalary.totalDays, localSalary.payableDays]);

    const vanTdsDeduction = React.useMemo(() => {
        if (localSalary.tdsDeduction !== undefined && localSalary.tdsDeduction > 0) return Math.round(localSalary.tdsDeduction);
        const tdsDed = localSalary.deductions?.find(d => d.name.toLowerCase().includes('tds'))?.value;
        if (tdsDed !== undefined && tdsDed > 0) return Math.round(tdsDed);
        if (vanBreakdownList.length > 0) {
            return vanBreakdownList.reduce((sum, v) => sum + (v.tds || 0), 0);
        }
        return 0;
    }, [localSalary.tdsDeduction, localSalary.deductions, vanBreakdownList]);

    const recalculateRow = (s: Salary): Salary => {
        const basic = Math.round(Number(s.basicSalary) || 0);
        const eSum = (s.earnings || []).reduce((sum, e) => sum + Math.round(Number(e.value) || 0), 0);
        const dSum = (s.deductions || []).reduce((sum, d) => sum + Math.round(Number(d.value) || 0), 0);

        let gross = basic + eSum;
        let net = gross - dSum;
        let adminCharge = 0;

        if (isVanContractor) {
            gross = basic;
            net = gross - (s.tdsDeduction || vanTdsDeduction);
        } else {
            const epfDed = (s.deductions || []).find(d => d.name.toLowerCase() === 'epf')?.value || 0;
            adminCharge = Math.round(epfDed / 24);
        }
        return { ...s, grossSalary: Math.round(gross), netSalary: Math.round(net), adminCharge };
    };

    const handleUpdateField = (field: string, value: any, isComponent?: boolean, componentId?: string) => {
        const updated = { ...localSalary };
        if (isComponent && componentId) {
            const listKey = field === 'earnings' ? 'earnings' : 'deductions';
            updated[listKey] = (updated[listKey] || []).map(c => c.id === componentId ? { ...c, value: Math.round(Number(value) || 0) } : c);
        } else if (field === 'description') {
            updated.description = String(value);
        } else if (field === 'tdsDeduction') {
            const tdsVal = Math.round(Number(value) || 0);
            updated.tdsDeduction = tdsVal;
            const existingDed = (updated.deductions || []).filter(d => !d.name.toLowerCase().includes('tds'));
            if (tdsVal > 0) {
                existingDed.push({ id: 'tds-194c', name: 'Fleet TDS (194C)', value: tdsVal, calculationType: 'Fixed', isAttendanceBased: false, isCustom: true, isApplicable: true });
            }
            updated.deductions = existingDed;
        } else if (field === 'baseAmount' || field === 'payableDays') {
            const days = field === 'payableDays' ? Math.round(Number(value) || 0) : (updated.payableDays || 0);
            const totalD = updated.totalDays || 30;
            const bAmt = field === 'baseAmount' ? Math.round(Number(value) || 0) : baseAmount;
            const rBase = bAmt + incrementAmount;
            const newBasic = Math.round(rBase * (days / totalD));
            updated[field as 'baseAmount' | 'payableDays'] = Math.round(Number(value) || 0);
            updated.basicSalary = newBasic;

            if (isVanContractor) {
                const updatedFleet = (updated.fleetBreakdown || emp?.fleet || []).map(v => {
                    const vMonthly = Number(v.amount) || 0;
                    const vPayable = Math.round((vMonthly / totalD) * days);
                    const vTds = Math.round(vPayable * 0.01);
                    return {
                        vanNumber: v.vanNumber,
                        routeNo: v.routeNo,
                        amount: vMonthly,
                        daysWorked: days,
                        amountPayable: vPayable,
                        tds: vTds,
                        net: vPayable - vTds
                    };
                });
                updated.fleetBreakdown = updatedFleet;
                const totalFleetTds = updatedFleet.reduce((sum, v) => sum + v.tds, 0);
                updated.tdsDeduction = totalFleetTds;
                updated.grossSalary = newBasic;
                updated.netSalary = newBasic - totalFleetTds;
            } else if (hasStructure && !isMonthlyRentGroup) {
                const epfEarning = (updated.earnings || []).find(e => e.name.toLowerCase() === 'employer epf');
                const esiEarning = (updated.earnings || []).find(e => e.name.toLowerCase() === 'employer esi');
                const epfDed = (updated.deductions || []).find(d => d.name.toLowerCase() === 'epf');
                const esiDed = (updated.deductions || []).find(d => d.name.toLowerCase() === 'esi');

                let eEpf = 0;
                if (epfEarning && epfEarning.isApplicable !== false) {
                    eEpf = newBasic > 0 ? (newBasic >= 15000 ? 1800 : Math.round(Math.min(newBasic, 15000) * 0.12)) : 0;
                    updated.earnings = (updated.earnings || []).map(e => e.name.toLowerCase() === 'employer epf' ? { ...e, value: eEpf } : e);
                }
                if (esiEarning && esiEarning.isApplicable !== false) {
                    const eEsi = newBasic <= 21000 ? Math.round(newBasic * 0.04) : 0;
                    updated.earnings = (updated.earnings || []).map(e => e.name.toLowerCase() === 'employer esi' ? { ...e, value: eEsi } : e);
                }
                if (epfDed && epfDed.isApplicable !== false) {
                    const dedEpf = eEpf > 0 ? eEpf * 2 : (newBasic > 0 ? Math.min(Math.round(Math.min(newBasic, 15000) * 0.24), 3600) : 0);
                    updated.deductions = (updated.deductions || []).map(d => d.name.toLowerCase() === 'epf' ? { ...d, value: dedEpf } : d);
                }
                if (esiDed && esiDed.isApplicable !== false) {
                    const dedEsi = newBasic <= 21000 ? Math.round(newBasic * 0.04) : 0;
                    updated.deductions = (updated.deductions || []).map(d => d.name.toLowerCase() === 'esi' ? { ...d, value: dedEsi } : d);
                }
            }
        } else if (field === 'basicSalary') {
            const newBasic = Math.round(Number(value) || 0);
            updated.basicSalary = newBasic;

            if (hasStructure && !isMonthlyRentGroup && !isVanContractor) {
                const epfEarning = (updated.earnings || []).find(e => e.name.toLowerCase() === 'employer epf');
                const esiEarning = (updated.earnings || []).find(e => e.name.toLowerCase() === 'employer esi');
                const epfDed = (updated.deductions || []).find(d => d.name.toLowerCase() === 'epf');
                const esiDed = (updated.deductions || []).find(d => d.name.toLowerCase() === 'esi');

                let eEpf = 0;
                if (epfEarning && epfEarning.isApplicable !== false) {
                    eEpf = newBasic > 0 ? (newBasic >= 15000 ? 1800 : Math.round(Math.min(newBasic, 15000) * 0.12)) : 0;
                    updated.earnings = (updated.earnings || []).map(e => e.name.toLowerCase() === 'employer epf' ? { ...e, value: eEpf } : e);
                }
                if (esiEarning && esiEarning.isApplicable !== false) {
                    const eEsi = newBasic <= 21000 ? Math.round(newBasic * 0.04) : 0;
                    updated.earnings = (updated.earnings || []).map(e => e.name.toLowerCase() === 'employer esi' ? { ...e, value: eEsi } : e);
                }
                if (epfDed && epfDed.isApplicable !== false) {
                    const dedEpf = eEpf > 0 ? eEpf * 2 : (newBasic > 0 ? Math.min(Math.round(Math.min(newBasic, 15000) * 0.24), 3600) : 0);
                    updated.deductions = (updated.deductions || []).map(d => d.name.toLowerCase() === 'epf' ? { ...d, value: dedEpf } : d);
                }
                if (esiDed && esiDed.isApplicable !== false) {
                    const dedEsi = newBasic <= 21000 ? Math.round(newBasic * 0.04) : 0;
                    updated.deductions = (updated.deductions || []).map(d => d.name.toLowerCase() === 'esi' ? { ...d, value: dedEsi } : d);
                }
            }
        } else {
            (updated as any)[field] = Math.round(Number(value) || 0);
        }
        const final = recalculateRow(updated);
        setLocalSalary(final);
        onRowChange(salary.id, final);
    };

    const inputClasses = cn(
        "w-full border-none bg-muted/30 font-black text-center rounded-lg shadow-inner focus:ring-1 focus:ring-primary/20 text-slate-900 transition-all",
        boxSize === 'compact' ? "h-6 text-[9px]" : boxSize === 'spacious' ? "h-9 text-xs" : boxSize === 'large' ? "h-10 text-sm" : "h-8 text-[10px]"
    );

    const empEpf = (localSalary.deductions || []).find(x => x.name.toLowerCase() === 'epf')?.value || 0;
    const empEsi = (localSalary.deductions || []).find(x => x.name.toLowerCase() === 'esi')?.value || 0;
    const totalRowDeductions = isVanContractor ? vanTdsDeduction : Math.round(empEpf + empEsi);
    const vanCount = vanBreakdownList.length;
    const isRowApproved = isApproved || localSalary.status === 'approved' || (localSalary.status as string) === 'disbursed';

    return (
        <React.Fragment>
            <TableRow className={cn("border-muted/50 hover:bg-primary/5 transition-colors text-slate-900", isVanContractor && "bg-indigo-50/20", boxSize === 'compact' ? "py-0.5" : boxSize === 'spacious' ? "py-2" : boxSize === 'large' ? "py-3" : "py-1")}>
                <TableCell className="font-bold text-[9px] text-slate-400 text-center w-12">{rowIndex + 1}</TableCell>
                <TableCell className="font-black text-[10px] uppercase tracking-tight text-left pl-2 min-w-[170px]">
                    <div className="flex flex-col">
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{emp?.name || 'Staff Member'}</span>
                            {isVanContractor && (
                                <Badge variant="secondary" className="text-[7px] font-black uppercase px-1.5 h-4 bg-indigo-100 text-indigo-800 border-none flex items-center gap-0.5">
                                    <Bus className="h-2.5 w-2.5" /> Fleet Tender
                                </Badge>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[8px] font-bold text-muted-foreground opacity-60 uppercase">{emp?.designation || 'Staff'}</span>
                            <span className="text-[7px] font-black text-primary/70 uppercase">{getExpiryLabel(emp)}</span>
                            {isVanContractor && vanCount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setIsFleetExpanded(!isFleetExpanded)}
                                    className="text-[7px] font-black uppercase px-1.5 py-0.5 rounded bg-indigo-100/70 text-indigo-800 hover:bg-indigo-200 transition-colors inline-flex items-center gap-0.5 shadow-sm"
                                >
                                    <Bus className="h-2.5 w-2.5 text-indigo-600" />
                                    {vanCount} Vans {isFleetExpanded ? <ChevronUp className="h-2.5 w-2.5" /> : <ChevronDown className="h-2.5 w-2.5" />}
                                </button>
                            )}
                        </div>
                    </div>
                </TableCell>
                {isRowApproved ? (
                    <>
                        <TableCell className="text-right pr-3 font-bold text-[10px] text-slate-800 tabular-nums">
                            {currencyFormatter.format(baseAmount)}
                        </TableCell>
                        <TableCell className="text-right pr-3 font-bold text-[10px] text-amber-600 tabular-nums">
                            {currencyFormatter.format(incrementAmount)}
                        </TableCell>
                        <TableCell className="text-right pr-3 font-bold text-[10px] text-slate-900 tabular-nums">
                            {currencyFormatter.format(revisedBase)}
                        </TableCell>
                        <TableCell className="text-center font-bold text-[10px] text-slate-800 tabular-nums">
                            {localSalary.payableDays !== undefined && localSalary.payableDays !== null ? localSalary.payableDays : Math.max(0, (localSalary.totalDays || 30) - Number(localSalary.lwp || 0))}
                        </TableCell>
                        <TableCell className="text-right pr-3 font-bold text-[10px] text-primary bg-primary/5 tabular-nums">
                            {currencyFormatter.format(Math.round(Number(localSalary.basicSalary) || 0))}
                        </TableCell>
                        {visibleComponents.map(col => {
                            const val = col.getValue(localSalary, emp);
                            return (
                                <TableCell
                                    key={col.id}
                                    className={cn(
                                        "text-right pr-3 font-black text-[10px] tabular-nums",
                                        col.type === 'earning' && "text-emerald-700",
                                        col.type === 'deduction' && "text-red-600",
                                        col.id === 'gross_salary' && "text-green-700 bg-green-50/40",
                                        col.id === 'total_deductions' && "text-red-700 bg-red-50/40"
                                    )}
                                >
                                    {currencyFormatter.format(val)}
                                </TableCell>
                            );
                        })}
                        <TableCell className="text-right pr-4 font-black text-primary text-xs tabular-nums bg-primary/10">
                            {currencyFormatter.format(Math.round(localSalary.netSalary))}
                        </TableCell>
                        {showRemarks && (
                            <TableCell className="text-left pl-2 text-[9px] text-slate-600 truncate max-w-[120px]">
                                {localSalary.description || '---'}
                            </TableCell>
                        )}
                        <TableCell className="text-center">
                            <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800 text-[8px] font-black uppercase px-2 py-0.5 inline-flex items-center gap-1 shadow-xs">
                                <Lock className="h-2.5 w-2.5 text-emerald-600 inline" /> Approved
                            </Badge>
                        </TableCell>
                    </>
                ) : (
                    <>
                        <TableCell className="text-center">
                            <Input type="number" value={localSalary.baseAmount} onChange={e => handleUpdateField('baseAmount', e.target.value)} className={inputClasses} />
                        </TableCell>
                        <TableCell className="text-right pr-3 font-black text-[10px] text-amber-600 tabular-nums">
                            {currencyFormatter.format(incrementAmount)}
                        </TableCell>
                        <TableCell className="text-right pr-3 font-black text-[10px] text-slate-900 tabular-nums">
                            {currencyFormatter.format(revisedBase)}
                        </TableCell>
                        <TableCell className="text-center">
                            <Input
                                type="number"
                                value={localSalary.payableDays !== undefined && localSalary.payableDays !== null ? localSalary.payableDays : Math.max(0, (localSalary.totalDays || 30) - Number(localSalary.lwp || 0))}
                                onChange={e => handleUpdateField('payableDays', e.target.value)}
                                className={inputClasses}
                            />
                        </TableCell>
                        <TableCell className="text-center">
                            <Input type="number" value={localSalary.basicSalary} onChange={e => handleUpdateField('basicSalary', e.target.value)} className={cn(inputClasses, "bg-primary/5 text-primary")} />
                        </TableCell>
                        {visibleComponents.map(col => {
                            if (col.id === 'employer_epf') {
                                return (
                                    <TableCell key={col.id} className="text-center">
                                        <Input type="number" value={localSalary.earnings?.find(x => x.name.toLowerCase() === 'employer epf')?.value || 0} onChange={e => handleUpdateField('earnings', e.target.value, true, localSalary.earnings?.find(x => x.name.toLowerCase() === 'employer epf')?.id)} className={inputClasses} />
                                    </TableCell>
                                );
                            }
                            if (col.id === 'employer_esi') {
                                return (
                                    <TableCell key={col.id} className="text-center">
                                        <Input type="number" value={localSalary.earnings?.find(x => x.name.toLowerCase() === 'employer esi')?.value || 0} onChange={e => handleUpdateField('earnings', e.target.value, true, localSalary.earnings?.find(x => x.name.toLowerCase() === 'employer esi')?.id)} className={inputClasses} />
                                    </TableCell>
                                );
                            }
                            if (col.id === 'gross_salary') {
                                return (
                                    <TableCell key={col.id} className="text-right pr-3 font-black text-green-600 text-[10px] tabular-nums">
                                        {currencyFormatter.format(Math.round(localSalary.grossSalary))}
                                    </TableCell>
                                );
                            }
                            if (col.id === 'employee_epf') {
                                return (
                                    <TableCell key={col.id} className="text-center">
                                        <Input type="number" value={empEpf} onChange={e => handleUpdateField('deductions', e.target.value, true, localSalary.deductions?.find(x => x.name.toLowerCase() === 'epf')?.id)} className={inputClasses} />
                                    </TableCell>
                                );
                            }
                            if (col.id === 'employee_esi') {
                                return (
                                    <TableCell key={col.id} className="text-center">
                                        <Input type="number" value={empEsi} onChange={e => handleUpdateField('deductions', e.target.value, true, localSalary.deductions?.find(x => x.name.toLowerCase() === 'esi')?.id)} className={inputClasses} />
                                    </TableCell>
                                );
                            }
                            if (col.id === 'tds_deduction') {
                                return (
                                    <TableCell key={col.id} className="text-center">
                                        <Input type="number" value={isVanContractor ? vanTdsDeduction : (localSalary.tdsDeduction || 0)} onChange={e => handleUpdateField('tdsDeduction', e.target.value)} className={cn(inputClasses, "text-red-600 bg-red-50/50")} />
                                    </TableCell>
                                );
                            }
                            if (col.id === 'advance_deduction') {
                                const advDed = localSalary.deductions?.find(d => d.name.toLowerCase().includes('advance') || d.name.toLowerCase().includes('loan'));
                                return (
                                    <TableCell key={col.id} className="text-center">
                                        <Input type="number" value={advDed?.value || 0} onChange={e => handleUpdateField('deductions', e.target.value, true, advDed?.id)} className={inputClasses} />
                                    </TableCell>
                                );
                            }
                            if (col.id === 'total_deductions') {
                                return (
                                    <TableCell key={col.id} className="text-right pr-3 font-black text-red-600 text-[10px] tabular-nums">
                                        {currencyFormatter.format(totalRowDeductions)}
                                    </TableCell>
                                );
                            }
                            const val = col.getValue(localSalary, emp);
                            return (
                                <TableCell key={col.id} className="text-right pr-3 font-bold text-[10px] tabular-nums">
                                    {currencyFormatter.format(val)}
                                </TableCell>
                            );
                        })}
                        <TableCell className="text-right pr-4 font-black text-primary text-xs tabular-nums bg-primary/10">
                            {currencyFormatter.format(Math.round(localSalary.netSalary))}
                        </TableCell>
                        {showRemarks && (
                            <TableCell className="text-center">
                                <Input
                                    type="text"
                                    placeholder="Add Remark"
                                    value={localSalary.description || ''}
                                    onChange={e => handleUpdateField('description', e.target.value)}
                                    className={cn(inputClasses, "text-left px-2 font-medium text-[9px]")}
                                />
                            </TableCell>
                        )}
                        <TableCell className="text-right pr-4">
                            <Button
                                size="sm"
                                variant="outline"
                                className="h-7 rounded-xl font-black text-[8px] uppercase px-3 shadow-md border-primary/20 text-primary hover:bg-primary/5"
                                onClick={() => onRowChange(localSalary.id, { ...localSalary, status: isAdmin ? 'approved' : localSalary.status })}
                                disabled={isSaving}
                            >
                                {isSaving ? <Loader2 className="h-3 w-3 animate-spin" /> : (isAdmin ? 'Authorize' : 'Save')}
                            </Button>
                        </TableCell>
                    </>
                )}
            </TableRow>
            {isVanContractor && isFleetExpanded && (
                <TableRow className="bg-indigo-50/50 border-b border-indigo-200">
                    <TableCell colSpan={showRemarks ? 13 : 12} className="p-4">
                        <div className="rounded-2xl bg-white border border-indigo-200 p-4 shadow-md space-y-3">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                                <div className="flex items-center gap-2">
                                    <Bus className="h-5 w-5 text-indigo-600" />
                                    <div>
                                        <span className="font-black text-xs uppercase tracking-tight text-indigo-900 block">
                                            Transport Fleet & Vehicle Schedule — {emp?.name} ({vanBreakdownList.length} Vehicles)
                                        </span>
                                        <span className="text-[8px] font-bold text-slate-500">Itemized rent, operational days, Section 194C TDS (1%), and net payable</span>
                                    </div>
                                </div>
                                <Badge variant="outline" className="text-[9px] font-bold bg-indigo-50 text-indigo-700 border-indigo-300">
                                    Section 194C Transporter TDS (1%)
                                </Badge>
                            </div>
                            <div className="rounded-xl border overflow-hidden">
                                <Table className="text-slate-900">
                                    <TableHeader className="bg-slate-900 text-white">
                                        <TableRow className="border-none hover:bg-slate-900">
                                            <TableHead className="text-[8px] font-black uppercase text-center w-10 text-white">#</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase text-left text-white">Van Reg Number</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase text-center text-white">Route</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase text-center text-white">Monthly Rent</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase text-center text-white">Days Operated</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase text-center text-white">Gross Payable</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase text-center text-red-300">TDS (1%)</TableHead>
                                            <TableHead className="text-[8px] font-black uppercase text-right pr-4 text-emerald-300">Net Disbursable</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {vanBreakdownList.map((v, i) => (
                                            <TableRow key={i} className="border-muted/30 hover:bg-indigo-50/30 text-[10px]">
                                                <TableCell className="text-center font-bold text-slate-400">{i + 1}</TableCell>
                                                <TableCell className="font-black uppercase text-indigo-700">{v.vanNumber}</TableCell>
                                                <TableCell className="text-center font-bold">{v.routeNo || '---'}</TableCell>
                                                <TableCell className="text-center font-bold">{currencyFormatter.format(v.amount)}</TableCell>
                                                <TableCell className="text-center font-black">{v.daysWorked} / {localSalary.totalDays || 30}</TableCell>
                                                <TableCell className="text-center font-black text-indigo-600">{currencyFormatter.format(v.amountPayable)}</TableCell>
                                                <TableCell className="text-center font-black text-red-600">-{currencyFormatter.format(v.tds)}</TableCell>
                                                <TableCell className="text-right pr-4 font-black text-emerald-600">{currencyFormatter.format(v.net)}</TableCell>
                                            </TableRow>
                                        ))}
                                        <TableRow className="bg-indigo-100/80 font-black text-[10px] border-t-2 border-indigo-300">
                                            <TableCell colSpan={3} className="font-black uppercase pl-4 text-indigo-950">Fleet Total ({vanBreakdownList.length} Vans)</TableCell>
                                            <TableCell className="text-center font-black text-indigo-950">{currencyFormatter.format(vanBreakdownList.reduce((s, v) => s + (v.amount || 0), 0))}</TableCell>
                                            <TableCell className="text-center font-bold text-slate-500">---</TableCell>
                                            <TableCell className="text-center font-black text-indigo-700">{currencyFormatter.format(vanBreakdownList.reduce((s, v) => s + (v.amountPayable || 0), 0))}</TableCell>
                                            <TableCell className="text-center font-black text-red-700">-{currencyFormatter.format(vanBreakdownList.reduce((s, v) => s + (v.tds || 0), 0))}</TableCell>
                                            <TableCell className="text-right pr-4 font-black text-emerald-700">{currencyFormatter.format(vanBreakdownList.reduce((s, v) => s + (v.net || 0), 0))}</TableCell>
                                        </TableRow>
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    </TableCell>
                </TableRow>
            )}
        </React.Fragment>
    );
};

const LivePreviewTable = React.memo(({
    filteredSalaries,
    isLoading,
    allSalaries,
    getEmployeeInfo,
    employeeGroups,
    onRowChange,
    isAdmin,
    showRemarks,
    boxSize = 'standard',
    isApproved = false,
    visibleComponents = ALL_SALARY_COMPONENTS,
    reportTotals
}: {
    filteredSalaries: Salary[],
    isLoading: boolean,
    allSalaries: Salary[],
    getEmployeeInfo: (id: string) => Employee,
    employeeGroups: EmployeeGroup[],
    onRowChange: (id: string, updated: Salary) => void,
    isAdmin: boolean,
    showRemarks?: boolean,
    boxSize?: 'compact' | 'standard' | 'spacious' | 'large',
    isApproved?: boolean,
    visibleComponents?: SalaryComponentColumn[],
    reportTotals?: any
}) => {
    if (isLoading) return (
        <div className="flex flex-col items-center justify-center gap-3 py-20 text-muted-foreground" role="status" aria-live="polite">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="font-black uppercase text-xs tracking-widest">Loading salary sheet preview…</p>
        </div>
    );

    if (filteredSalaries.length === 0) return (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground opacity-30">
            <Calculator className="h-12 w-12 mb-4" />
            <p className="font-black uppercase text-sm tracking-widest">No active audit cycle identified</p>
        </div>
    );

    return (
        <div className="overflow-x-auto w-full">
            <Table className="w-full text-slate-900 border-collapse">
                <TableHeader className="bg-slate-900 border-none sticky top-0 z-20 shadow-xl">
                    <TableRow className="hover:bg-slate-900 border-none">
                        <TableHead className="text-white text-[9px] font-black uppercase w-12 text-center py-3.5">SR.</TableHead>
                        <TableHead className="text-white text-[9px] font-black uppercase text-left min-w-[170px] pl-2">Staff Member</TableHead>
                        <TableHead className="text-white text-[9px] font-black uppercase text-right pr-3 min-w-[90px]">Basic</TableHead>
                        <TableHead className="text-white text-[9px] font-black uppercase text-right pr-3 min-w-[85px]">Increment</TableHead>
                        <TableHead className="text-white text-[9px] font-black uppercase text-right pr-3 min-w-[90px]">New Basic</TableHead>
                        <TableHead className="text-white text-[9px] font-black uppercase text-center w-16">Days</TableHead>
                        <TableHead className="text-white text-[9px] font-black uppercase text-right pr-3 min-w-[95px] bg-primary/20">Prorated</TableHead>
                        {visibleComponents.map(col => (
                            <TableHead
                                key={col.id}
                                className={cn(
                                    "text-white text-[9px] font-black uppercase text-right pr-3 min-w-[90px]",
                                    col.type === 'earning' && "text-emerald-200",
                                    col.type === 'deduction' && "text-red-200",
                                    col.id === 'gross_salary' && "bg-green-950/40 text-green-200",
                                    col.id === 'total_deductions' && "bg-red-950/40 text-red-200"
                                )}
                            >
                                {col.shortLabel}
                            </TableHead>
                        ))}
                        <TableHead className="text-white text-[9px] font-black uppercase text-right pr-4 min-w-[100px] bg-primary/60">Net Pay</TableHead>
                        {showRemarks && <TableHead className="text-white text-[9px] font-black uppercase text-left min-w-[110px] pl-2">Remarks</TableHead>}
                        <TableHead className="text-white text-[9px] font-black uppercase text-center w-24">Status / Audit</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {filteredSalaries.map((s: Salary, idx: number) => (
                        <EditableSalaryRow
                            key={s.id}
                            salary={s}
                            allSalaries={allSalaries}
                            getEmployeeInfo={getEmployeeInfo}
                            employeeGroups={employeeGroups}
                            onRowChange={onRowChange}
                            isAdmin={isAdmin}
                            showRemarks={showRemarks}
                            boxSize={boxSize}
                            rowIndex={idx}
                            isApproved={isApproved}
                            visibleComponents={visibleComponents}
                        />
                    ))}
                </TableBody>
                {reportTotals && (
                    <SummaryFooter className="bg-slate-100 font-black border-t-2 border-slate-300">
                        <TableRow>
                            <TableCell colSpan={2} className="text-left font-black uppercase text-[10px] pl-4 text-slate-800">
                                Grand Total ({filteredSalaries.length} Staff)
                            </TableCell>
                            <TableCell className="text-right pr-3 font-black text-[10px] tabular-nums text-slate-800">{currencyFormatter.format(Math.round(reportTotals.base))}</TableCell>
                            <TableCell className="text-right pr-3 font-black text-[10px] tabular-nums text-amber-700">{currencyFormatter.format(Math.round(reportTotals.inc))}</TableCell>
                            <TableCell className="text-right pr-3 font-black text-[10px] tabular-nums text-slate-900">{currencyFormatter.format(Math.round(reportTotals.rev))}</TableCell>
                            <TableCell className="text-center font-bold text-[9px] text-slate-400">---</TableCell>
                            <TableCell className="text-right pr-3 font-black text-[10px] tabular-nums text-primary">{currencyFormatter.format(Math.round(reportTotals.pro))}</TableCell>
                            {visibleComponents.map(col => {
                                const colTotal = filteredSalaries.reduce((acc, s) => {
                                    const emp = getEmployeeInfo(s.employeeId);
                                    return acc + col.getValue(s, emp);
                                }, 0);
                                return (
                                    <TableCell key={col.id} className="text-right pr-3 font-black text-[10px] tabular-nums text-slate-900">
                                        {currencyFormatter.format(Math.round(colTotal))}
                                    </TableCell>
                                );
                            })}
                            <TableCell className="text-right pr-4 font-black text-[11px] tabular-nums text-primary">{currencyFormatter.format(Math.round(reportTotals.net))}</TableCell>
                            {showRemarks && <TableCell className="text-center text-[9px] text-slate-400">---</TableCell>}
                            <TableCell className="text-center text-[9px] font-bold text-slate-400">---</TableCell>
                        </TableRow>
                    </SummaryFooter>
                )}
            </Table>
        </div>
    );
});
LivePreviewTable.displayName = 'LivePreviewTable';

function SalaryBillReportClient({ isReviewMode = false }: { isReviewMode?: boolean }) {
    const { employees, salaries, isSalariesLoading, branches, employeeGroups, currentUserRole, allUsers, currentUserProfile, currentUser, currentBranchId, safeNonAdminUsers, setSelectedUserIdForAdmin, selectedUserIdForAdmin, approveAllSalaries, updateUserProfile } = useData();
    const db = useFirestore();
    const { toast } = useToast();
    const schoolDetails = React.useMemo(
        () => resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId),
        [currentUserProfile, branches, currentBranchId]
    );

    const defaultPdfSettings: PdfSettings = {
        fontSize: 6.5,
        cellPadding: 2,
        minCellHeight: 12,
        lineWidth: 0.1,
        isHeaderBold: true,
        isAllTextBold: false,
        nameColumnWidth: 150,
        designationColumnWidth: 100,
        contractColumnWidth: 100,
        balanceColumnWidth: 20,
        isAllTextCentered: false,
        showRemarks: false,
        salaryBoxSize: 'standard',
    };

    const [pdfSettings, setPdfSettings] = React.useState<PdfSettings>(() => ({
        ...defaultPdfSettings,
        ...(currentUserProfile?.salaryPdfSettings || {})
    }));

    const [showRemarks, setShowRemarks] = React.useState<boolean>(() => !!currentUserProfile?.salaryPdfSettings?.showRemarks);
    const [boxSize, setBoxSize] = React.useState<'compact' | 'standard' | 'spacious' | 'large'>(() => currentUserProfile?.salaryPdfSettings?.salaryBoxSize || 'standard');

    React.useEffect(() => {
        if (currentUserProfile?.salaryPdfSettings) {
            setPdfSettings(s => ({ ...s, ...currentUserProfile.salaryPdfSettings }));
            if (currentUserProfile.salaryPdfSettings.showRemarks !== undefined) {
                setShowRemarks(currentUserProfile.salaryPdfSettings.showRemarks);
            }
            if (currentUserProfile.salaryPdfSettings.salaryBoxSize) {
                setBoxSize(currentUserProfile.salaryPdfSettings.salaryBoxSize);
            }
        }
    }, [currentUserProfile?.salaryPdfSettings]);

    const handleApplyPdfSettings = async () => {
        try {
            const updated = { ...pdfSettings, showRemarks, salaryBoxSize: boxSize };
            await updateUserProfile({ salaryPdfSettings: updated });
            toast({ title: "Logic & formatting preferences applied" });
        } catch (e: unknown) { toast({ variant: 'destructive', title: "Error", description: (e instanceof Error ? e.message : String(e)) }); }
    };

    const today = new Date();
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);

    const profileFy = currentUserProfile?.defaultFinancialYear || (currentUserProfile as any)?.financialYear || '2026-2027';
    const profileFyStartYear = parseInt(profileFy.split('-')[0]) || today.getFullYear();

    const [startMonth, setStartMonth] = React.useState<number>(prevMonthDate.getMonth() + 1);
    const [endMonth, setEndMonth] = React.useState<number>(today.getMonth() + 1);
    const [year, setYear] = React.useState<number>(() => {
        return (prevMonthDate.getMonth() + 1) <= 3 ? profileFyStartYear + 1 : profileFyStartYear;
    });

    React.useEffect(() => {
        const targetYear = startMonth <= 3 ? profileFyStartYear + 1 : profileFyStartYear;
        setYear(targetYear);
    }, [profileFyStartYear, startMonth]);

    const [componentOrder, setComponentOrder] = React.useState<string[]>(() => {
        if (typeof window !== 'undefined') {
            try {
                const saved = localStorage.getItem('sgpc_salary_bill_col_order');
                if (saved) {
                    const parsed = JSON.parse(saved);
                    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
                }
            } catch (e) { }
        }
        return ALL_SALARY_COMPONENTS.map(c => c.id);
    });

    const [isRearrangeOpen, setIsRearrangeOpen] = React.useState(false);

    const handleSaveComponentOrder = (newOrder: string[]) => {
        setComponentOrder(newOrder);
        if (typeof window !== 'undefined') {
            localStorage.setItem('sgpc_salary_bill_col_order', JSON.stringify(newOrder));
        }
        toast({ title: "Column Sequence Updated", description: "Salary bill and export sequence updated." });
    };

    const [groupFilter, setGroupFilter] = React.useState('all');
    const [statusFilter, setStatusFilter] = React.useState<string>('all');
    const [searchEmp, setSearchEmp] = React.useState('');
    const [selectedEmployeeIds, setSelectedEmployeeIds] = React.useState<string[]>([]);
    const [isSavingAll, setIsSavingAll] = React.useState(false);
    const [pdfPreviewUrl, setPdfPreviewUrl] = React.useState<string | null>(null);
    const [isFullscreen, setIsFullscreen] = React.useState(false);

    const isAdmin = isCentralOversightUser(currentUserRole, currentUserProfile, currentUser);

    const getEmployeeInfo = (id: string): Employee => {
        return employees.find(e => e.id === id) || { name: 'Unknown', designation: 'N/A', contractType: 'N/A', srNo: 9999, id } as any;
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
        return filtered.sort((a, b) => {
            const srDiff = (a.srNo || 9999) - (b.srNo || 9999);
            if (srDiff !== 0) return srDiff;
            return (a.name || '').localeCompare(b.name || '');
        });
    }, [employees, groupFilter, activeBranchKeys, searchEmp, selectedEmployeeIds]);

    const filteredSalaries = React.useMemo(() => {
        let statusList: string[] = [];
        if (statusFilter === 'all') {
            statusList = ['draft', 'submitted', 'review', 'under_review', 'pending', 'approved', 'disbursed'];
        } else if (statusFilter === 'draft') {
            statusList = ['draft'];
        } else if (statusFilter === 'submitted') {
            statusList = ['submitted', 'review', 'under_review', 'pending'];
        } else if (statusFilter === 'approved') {
            statusList = ['approved', 'disbursed'];
        } else {
            statusList = ['draft', 'submitted', 'review', 'under_review', 'pending', 'approved', 'disbursed'];
        }

        const effStart = Math.min(startMonth, endMonth);
        const effEnd = Math.max(startMonth, endMonth);
        let list = salaries.filter(s =>
            statusList.includes(String(s.status || '').toLowerCase().trim()) &&
            Number(s.month) >= effStart &&
            Number(s.month) <= effEnd &&
            Number(s.year) === year
        );
        if (activeBranchKeys && activeBranchKeys.size > 0) {
            list = list.filter(s => matchesBranchKeys(s, activeBranchKeys, getEmployeeInfo(s.employeeId)?.branchId));
        }
        const employeeIdsInScope = new Set(employeesForFilter.map(e => e.id));
        list = list.filter(s => employeeIdsInScope.has(s.employeeId));
        return list.sort((a, b) => {
            const empA = getEmployeeInfo(a.employeeId);
            const empB = getEmployeeInfo(b.employeeId);
            const srDiff = (empA?.srNo || 9999) - (empB?.srNo || 9999);
            if (srDiff !== 0) return srDiff;
            return (empA?.name || '').localeCompare(empB?.name || '');
        });
    }, [salaries, startMonth, endMonth, year, employeesForFilter, activeBranchKeys, statusFilter]);

    const exportState = React.useMemo<'Draft' | 'Submitted' | 'Approved'>(() => {
        if (statusFilter === 'draft') return 'Draft';
        if (statusFilter === 'submitted') return 'Submitted';
        if (statusFilter === 'approved') return 'Approved';

        if (filteredSalaries.length === 0) return 'Draft';
        const allApproved = filteredSalaries.every(s => s.status === 'approved' || (s.status as string) === 'disbursed');
        if (allApproved) return 'Approved';
        const hasDraft = filteredSalaries.some(s => s.status === 'draft');
        if (hasDraft) return 'Draft';
        const hasSubmitted = filteredSalaries.some(s => s.status === 'submitted' || s.status === 'review' || s.status === 'pending');
        if (hasSubmitted) return 'Submitted';
        return 'Draft';
    }, [statusFilter, filteredSalaries]);

    const visibleComponents = React.useMemo(() => {
        const ordered = componentOrder
            .map(id => ALL_SALARY_COMPONENTS.find(c => c.id === id))
            .filter(Boolean) as SalaryComponentColumn[];

        if (filteredSalaries.length === 0) return ordered;

        return ordered.filter(col => {
            const sum = filteredSalaries.reduce((acc, s) => {
                const emp = getEmployeeInfo(s.employeeId);
                return acc + col.getValue(s, emp);
            }, 0);
            return sum > 0;
        });
    }, [componentOrder, filteredSalaries, getEmployeeInfo]);

    const reportTotals = React.useMemo(() => {
        return filteredSalaries.reduce((acc, s) => {
            const emp = getEmployeeInfo(s.employeeId);
            const isVanContractor = emp?.calculationSource === 'Monthly Rent' || (emp?.fleet && emp.fleet.length > 0) || (s.fleetBreakdown && s.fleetBreakdown.length > 0);
            const adj = s.salaryAdjustment;
            const base = Math.round(Number(s.baseAmount) || 0);
            let inc = 0;
            if (adj) {
                inc = Math.round((Number(adj.amount) || 0) + (base * (Number(adj.percentage) || 0) / 100));
                if (adj.type === 'decrease') inc = -inc;
            }

            const empEpf = isVanContractor ? 0 : Math.round(s.deductions?.find(d => d.name.toLowerCase() === 'epf')?.value || 0);
            let empEsiOrTds = isVanContractor ? 0 : Math.round((s.deductions || []).filter(d => d.name.toLowerCase() !== 'epf').reduce((sum, d) => sum + (Number(d.value) || 0), 0));
            let empTotalDed = Math.round(empEpf + empEsiOrTds);

            let tds = 0;
            let esi = 0;
            if (isVanContractor) {
                const vanTds = s.tdsDeduction !== undefined && s.tdsDeduction > 0
                    ? Math.round(s.tdsDeduction)
                    : (s.fleetBreakdown && s.fleetBreakdown.length > 0
                        ? s.fleetBreakdown.reduce((sum, v) => sum + (v.tds || 0), 0)
                        : Math.round(s.deductions?.find(d => d.name.toLowerCase().includes('tds'))?.value || (s.basicSalary * 0.01)));
                tds = vanTds;
                empEsiOrTds = vanTds;
                empTotalDed = vanTds;
            } else {
                esi = Math.round(s.deductions?.find(d => d.name.toLowerCase() === 'esi')?.value || 0);
                const tdsDed = s.deductions?.find(d => d.name.toLowerCase().includes('tds'))?.value;
                if (tdsDed) tds = Math.round(tdsDed);
            }

            const eEpf = isVanContractor ? 0 : Math.round(s.earnings?.find(e => e.name.toLowerCase() === 'employer epf')?.value || 0);
            const eEsi = isVanContractor ? 0 : Math.round(s.earnings?.find(e => e.name.toLowerCase() === 'employer esi')?.value || 0);
            const basic = Math.round(Number(s.basicSalary) || 0);
            const gross = Math.round(Number(s.grossSalary) || 0);
            const net = Math.round(gross - empTotalDed);
            const admin = Math.round(empEpf / 24);

            acc.base += base;
            acc.inc += inc;
            acc.rev += (base + inc);
            acc.pro += basic;
            acc.eEpf += eEpf;
            acc.eEsi += eEsi;
            acc.gross += gross;
            acc.epf += empEpf;
            acc.esi += esi;
            acc.tds += tds;
            acc.ded += empTotalDed;
            acc.net += net;
            acc.admin += admin;
            return acc;
        }, { base: 0, inc: 0, rev: 0, pro: 0, eEpf: 0, eEsi: 0, gross: 0, epf: 0, esi: 0, tds: 0, ded: 0, net: 0, admin: 0 });
    }, [filteredSalaries, getEmployeeInfo]);

    const hasVanContractors = React.useMemo(() => {
        return filteredSalaries.some(s => {
            const emp = getEmployeeInfo(s.employeeId);
            return emp?.calculationSource === 'Monthly Rent' || (emp?.fleet && emp.fleet.length > 0) || (s.fleetBreakdown && s.fleetBreakdown.length > 0);
        });
    }, [filteredSalaries, getEmployeeInfo]);

    const currentReportPeriod = React.useMemo(() => {
        return startMonth === endMonth
            ? format(new Date(year, startMonth - 1), 'MMMM yyyy').toUpperCase()
            : `${format(new Date(year, startMonth - 1), 'MMM').toUpperCase()} - ${format(new Date(year, endMonth - 1), 'MMM yyyy').toUpperCase()}`;
    }, [startMonth, endMonth, year]);

    const reportBranchName = React.useMemo(() => {
        if (isAdmin && !selectedUserIdForAdmin) return 'All Branches';
        if (isAdmin) {
            const selectedBranch = safeNonAdminUsers.find(user => user.uid === selectedUserIdForAdmin);
            if (selectedBranch?.displayName) return selectedBranch.displayName;
        }
        return schoolDetails.name;
    }, [isAdmin, selectedUserIdForAdmin, safeNonAdminUsers, schoolDetails.name]);
    const reportGroupName = React.useMemo(() => {
        if (groupFilter === 'all') return 'All Groups';
        if (groupFilter === 'unassigned') return 'Unassigned';
        return employeeGroups.find(group => group.id === groupFilter)?.name || 'Selected Group';
    }, [groupFilter, employeeGroups]);

    const handleRowChange = async (id: string, updated: Salary) => {
        if (!db) return;
        try {
            await updateDoc(doc(db, 'salaries', id), {
                baseAmount: Math.round(Number(updated.baseAmount) || 0),
                payableDays: updated.payableDays,
                basicSalary: Math.round(Number(updated.basicSalary) || 0),
                earnings: updated.earnings,
                deductions: updated.deductions,
                tdsDeduction: updated.tdsDeduction !== undefined ? updated.tdsDeduction : (updated.deductions?.find(d => d.name.toLowerCase().includes('tds'))?.value || 0),
                fleetBreakdown: updated.fleetBreakdown || [],
                grossSalary: Math.round(Number(updated.grossSalary) || 0),
                netSalary: Math.round(Number(updated.netSalary) || 0),
                status: updated.status,
                description: updated.description || ''
            });
            toast({ title: "Authorized", description: "Ledger entry updated." });
        } catch (e: unknown) { toast({ variant: 'destructive', title: "Error", description: (e instanceof Error ? e.message : String(e)) }); }
    };

    const handleCommitAll = async () => {
        if (!db || !isAdmin) return;
        setIsSavingAll(true);
        try {
            await approveAllSalaries();
            toast({ title: "Batch Authorized", description: `Successfully processed ${filteredSalaries.length} records.` });
        } catch (e: unknown) { toast({ variant: 'destructive', title: "Error", description: (e instanceof Error ? e.message : String(e)) }); } finally { setIsSavingAll(false); }
    };
    const handleExportPdf = async () => {
        if (filteredSalaries.length === 0) return;
        const docState = exportState; // 'Draft' | 'Submitted' | 'Approved'
        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'legal' });
        const hasGurmukhi = await ensureGurmukhiPdfFonts(doc);
        const fontMain = hasGurmukhi ? getGurmukhiFontName(doc) : 'helvetica';
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const reportPeriod = currentReportPeriod;

        doc.setFontSize(14);
        doc.setFont(fontMain, 'bold');
        doc.text(schoolDetails.name.toUpperCase(), pageWidth / 2, 28, { align: 'center' });

        doc.setFontSize(11);
        if (docState === 'Draft') {
            doc.setTextColor(180, 83, 9);
            doc.text('PRELIMINARY SALARY BILL (DRAFT ESTIMATE - NOT SANCTIONED)', pageWidth / 2, 43, { align: 'center' });
            doc.setFontSize(8.5);
            doc.setTextColor(100, 116, 139);
            doc.text(`BRANCH: ${reportBranchName}  |  GROUP: ${reportGroupName}  |  PERIOD: ${reportPeriod}  |  STATUS: DRAFT PREVIEW`, pageWidth / 2, 55, { align: 'center', maxWidth: pageWidth - 60 });
        } else if (docState === 'Submitted') {
            doc.setTextColor(29, 78, 216);
            doc.text('SALARY BILL SUBMITTED FOR SANCTION (AWAITING ADMINISTRATIVE APPROVAL)', pageWidth / 2, 43, { align: 'center' });
            doc.setFontSize(8.5);
            doc.setTextColor(100, 116, 139);
            doc.text(`BRANCH: ${reportBranchName}  |  GROUP: ${reportGroupName}  |  PERIOD: ${reportPeriod}  |  STATUS: SUBMITTED`, pageWidth / 2, 55, { align: 'center', maxWidth: pageWidth - 60 });
        } else {
            doc.setTextColor(15, 23, 42);
            doc.text(`CONSOLIDATED SALARY DISBURSEMENT BILL (SANCTIONED & APPROVED)`, pageWidth / 2, 43, { align: 'center' });
            doc.setFontSize(8.5);
            doc.setTextColor(100, 116, 139);
            doc.text(`BRANCH: ${reportBranchName}  |  GROUP: ${reportGroupName}  |  PERIOD: ${reportPeriod}  |  STATUS: APPROVED`, pageWidth / 2, 55, { align: 'center', maxWidth: pageWidth - 60 });
        }
        doc.setTextColor(0, 0, 0);

        const headCol1: any[] = [
            { content: 'EMPLOYEE DETAILS', colSpan: 4, styles: { halign: 'center', fillColor: [220, 220, 220] } },
            { content: 'SALARY MATRIX', colSpan: 5, styles: { halign: 'center', fillColor: [240, 240, 240] } },
            { content: 'COMPONENTS & DEDUCTIONS', colSpan: visibleComponents.length, styles: { halign: 'center', fillColor: [220, 220, 220] } },
            { content: 'NET PAY', colSpan: 1, styles: { halign: 'center', fillColor: [240, 240, 240] } }
        ];
        if (showRemarks) {
            headCol1.push({ content: 'REMARK', colSpan: 1, styles: { halign: 'center', fillColor: [220, 220, 220] } });
        }

        const headCol2: string[] = [
            'SR.', 'NAME', 'DESIG', 'CONTRACT', 'BASIC', 'INC.', 'REVISED', 'DAYS', 'PRORATED',
            ...visibleComponents.map(c => c.shortLabel),
            'NET PAY'
        ];
        if (showRemarks) {
            headCol2.push('REMARK');
        }

        const head = [headCol1, headCol2];

        const body: any[] = filteredSalaries.map((s, idx) => {
            const emp = getEmployeeInfo(s.employeeId);
            const adj = s.salaryAdjustment;
            const baseAmount = Math.round(Number(s.baseAmount) || 0);
            let incrementAmount = 0;
            if (adj) {
                incrementAmount = Math.round((Number(adj.amount) || 0) + (baseAmount * (Number(adj.percentage) || 0) / 100));
                if (adj.type === 'decrease') incrementAmount = -incrementAmount;
            }
            const revisedBase = baseAmount + incrementAmount;

            const totalD = Number(s.totalDays) || 30;
            const lwpD = Number(s.lwp || 0);
            const computedPayableDays = (s.payableDays !== undefined && s.payableDays !== null && Number(s.payableDays) > 0)
                ? Number(s.payableDays)
                : Math.max(0, totalD - lwpD);

            const row: any[] = [
                idx + 1,
                (emp?.name || 'Staff').toUpperCase(),
                (emp?.designation || 'N/A').toUpperCase(),
                getExpiryLabel(emp),
                Math.round(baseAmount),
                Math.round(incrementAmount),
                Math.round(revisedBase),
                computedPayableDays,
                Math.round(s.basicSalary || 0),
                ...visibleComponents.map(c => Math.round(c.getValue(s, emp))),
                Math.round(Number(s.netSalary) || 0)
            ];

            if (showRemarks) {
                row.push(s.description || '');
            }

            return row;
        });

        const totalRow: any[] = [
            { content: 'TOTAL', colSpan: 4, styles: { fontStyle: 'bold', halign: 'left' } },
            Math.round(reportTotals.base),
            Math.round(reportTotals.inc),
            Math.round(reportTotals.rev),
            '',
            Math.round(reportTotals.pro),
            ...visibleComponents.map(c => Math.round(filteredSalaries.reduce((acc, s) => acc + c.getValue(s, getEmployeeInfo(s.employeeId)), 0))),
            Math.round(reportTotals.net)
        ];

        if (showRemarks) {
            totalRow.push('');
        }

        body.push(totalRow);

        (doc as any).autoTable({
            head, body, startY: 65, theme: 'grid',
            styles: {
                font: fontMain,
                fontSize: pdfSettings.fontSize,
                cellPadding: pdfSettings.cellPadding,
                lineWidth: pdfSettings.lineWidth || 0.1,
                lineColor: [0, 0, 0],
                textColor: [0, 0, 0],
                fontStyle: pdfSettings.isAllTextBold ? 'bold' : 'normal',
                minCellHeight: pdfSettings.minCellHeight
            },
            headStyles: { font: fontMain, fontStyle: pdfSettings.isHeaderBold ? 'bold' : 'normal', halign: 'center', textColor: [0, 0, 0] },
        });

        const finalY = (doc as any).lastAutoTable.finalY + 25;
        const adminCharge = Math.round(reportTotals.epf / 24);

        (doc as any).autoTable({
            head: [['Salary Breakdown Summary', 'Amount (INR)']],
            body: [
                ['Aggregate Gross Salary', Math.round(reportTotals.gross)],
                ['EPF Admin Charges (EPF / 24)', adminCharge],
                ['Grand Institutional Cost', Math.round(reportTotals.gross) + adminCharge]
            ],
            startY: finalY, tableWidth: 250, theme: 'grid', styles: { font: fontMain, fontSize: 8 },
            headStyles: { font: fontMain, fillColor: [240, 240, 240], textColor: [0, 0, 0] }
        });

        const hasTds = Math.round(reportTotals.tds || 0) > 0;
        const fundsToSubmitBody: any[] = [
            ['Total EPF Remittance (EPF Ded. + Admin)', Math.round(reportTotals.epf) + adminCharge],
            ['Total ESI Remittance (ESI Ded.)', Math.round(reportTotals.esi)],
        ];

        if (hasTds && Math.round(reportTotals.tds) > 0) {
            fundsToSubmitBody.push(['Total Section 194C TDS Remittance', Math.round(reportTotals.tds)]);
            fundsToSubmitBody.push(['Total Compliance Fund', Math.round(reportTotals.epf) + adminCharge + Math.round(reportTotals.esi) + Math.round(reportTotals.tds)]);
        } else {
            fundsToSubmitBody.push(['Total Compliance Fund', Math.round(reportTotals.epf) + adminCharge + Math.round(reportTotals.esi)]);
        }

        (doc as any).autoTable({
            head: [[hasTds ? 'Funds to Submit (EPF/ESI/TDS)' : 'Funds to Submit (EPF/ESI)', 'Amount (INR)']],
            body: fundsToSubmitBody,
            startY: finalY, margin: { left: 350 }, tableWidth: 250, theme: 'grid', styles: { font: fontMain, fontSize: 8 },
            headStyles: { font: fontMain, fillColor: [240, 240, 240], textColor: [0, 0, 0] }
        });

        // Draw Main Salary Bill Signatures on the Main Bill Page based on state
        const sigY = doc.internal.pageSize.getHeight() - 40;
        doc.setFontSize(9); doc.setFont(fontMain, 'bold');
        doc.setTextColor(0, 0, 0);

        if (docState === 'Draft') {
            doc.text('Prepared By: (Branch Accountant)', 60, sigY);
            doc.text('Checked By: (Office Suptd. / Bursar)', pageWidth / 2 - 60, sigY);
            doc.text('Forwarded By: (Branch Head / Principal)', pageWidth - 100, sigY, { align: 'right' });
            doc.setFontSize(7.5); doc.setFont('helvetica', 'italic'); doc.setTextColor(100, 100, 100);
            doc.text('* Preliminary draft prepared by branch. Subject to Central SGPC Ledger review and formal disbursal sanction.', 60, sigY + 12);
        } else if (docState === 'Submitted') {
            doc.text('Submitted By: (Branch Accountant)', 60, sigY);
            doc.text('Verified By: (Branch Head / Principal)', pageWidth / 2 - 60, sigY);
            doc.text('Awaiting Sanction: (Central Directorate)', pageWidth - 100, sigY, { align: 'right' });
            doc.setFontSize(7.5); doc.setFont('helvetica', 'italic'); doc.setTextColor(100, 100, 100);
            doc.text('* Formally submitted by branch. Currently in audit queue awaiting Central Directorate administrative sanction.', 60, sigY + 12);
        } else {
            doc.text('Accountant', 60, sigY);
            doc.text('Principal', pageWidth / 2 - 40, sigY);
            doc.text('Secretary Education', pageWidth - 100, sigY, { align: 'right' });
            doc.setFontSize(7.5); doc.setFont('helvetica', 'italic'); doc.setTextColor(100, 100, 100);
            doc.text('* Officially audited and sanctioned for bank disbursal under SGPC Ledger Service Rules.', 60, sigY + 12);
        }

        // Append Transport Fleet Schedule on next page if records exist
        buildFleetPdf(doc);

        await generateSecurePdf(
            db,
            doc,
            `${docState === 'Draft' ? 'Draft Salary Bill' : docState === 'Submitted' ? 'Submitted Salary Bill' : 'Consolidated Salary Bill'} - ${reportPeriod}`,
            currentUserProfile?.uid || currentUser?.uid || 'authorized-user',
            currentUserProfile?.branchId || currentUserProfile?.email || 'central',
            {
                creatorName: currentUserProfile?.displayName || currentUserProfile?.name || 'Accounts Officer',
                creatorEmail: currentUserProfile?.email || currentUser?.email || '',
                branchName: schoolDetails.name,
                institutionName: schoolDetails.name.toUpperCase(),
                approvalStatus: docState,
                isApproved: docState === 'Approved',
                signatoryAuthority: docState === 'Approved'
                    ? 'Secretary Education / Central Directorate'
                    : (docState === 'Submitted' ? 'Branch In-Charge / Principal (Awaiting Central Sanction)' : 'Branch Preparation Desk (Draft Only)'),
                approvalRemarks: docState === 'Approved'
                    ? 'Certified authentic and registered in SGPC Ledger institutional ledger. Sanctioned for disbursal.'
                    : (docState === 'Submitted'
                        ? 'Submitted by branch. Registered in central audit queue awaiting final sanction.'
                        : 'Preliminary draft bill for branch audit preview only. Not authorized for disbursal.')
            }
        );

        const dataUri = doc.output('datauristring');
        setPdfPreviewUrl(dataUri);
        toast({
            title: `Salary Bill PDF Exported (${docState})`,
            description: `Document generated and is now previewing.`
        });
    };

    const buildFleetPdf = (existingDoc?: any) => {
        const fleetRows: any[] = [];
        let fleetIdx = 1;
        filteredSalaries.forEach(s => {
            const emp = getEmployeeInfo(s.employeeId);
            const isVanContractor = emp?.calculationSource === 'Monthly Rent' || (emp?.fleet && emp.fleet.length > 0) || (s.fleetBreakdown && s.fleetBreakdown.length > 0);
            if (!isVanContractor) return;

            const breakdowns = (s.fleetBreakdown && s.fleetBreakdown.length > 0)
                ? s.fleetBreakdown
                : (emp?.fleet || []).map(v => {
                    const daysWorked = s.payableDays || s.totalDays || 30;
                    const amountPayable = Math.round((v.amount / (s.totalDays || 30)) * daysWorked);
                    const vanTds = Math.round(amountPayable * 0.01);
                    return {
                        vanNumber: v.vanNumber,
                        routeNo: v.routeNo,
                        amount: v.amount,
                        daysWorked,
                        amountPayable,
                        tds: vanTds,
                        net: amountPayable - vanTds
                    };
                });

            breakdowns.forEach(v => {
                fleetRows.push([
                    fleetIdx++,
                    (emp?.name || 'Tender').toUpperCase(),
                    (v.vanNumber || 'N/A').toUpperCase(),
                    (v.routeNo || '---').toUpperCase(),
                    Math.round(v.amount || 0),
                    `${v.daysWorked || s.payableDays || s.totalDays || 30} / ${s.totalDays || 30}`,
                    Math.round(v.amountPayable || 0),
                    Math.round(v.tds || 0),
                    Math.round(v.net || (v.amountPayable - (v.tds || 0)))
                ]);
            });
        });

        if (fleetRows.length === 0) return null;

        const totalMonthlyFleet = fleetRows.reduce((sum, r) => sum + Number(r[4] || 0), 0);
        const totalGrossFleet = fleetRows.reduce((sum, r) => sum + Number(r[6] || 0), 0);
        const totalTdsFleet = fleetRows.reduce((sum, r) => sum + Number(r[7] || 0), 0);
        const totalNetFleet = fleetRows.reduce((sum, r) => sum + Number(r[8] || 0), 0);

        fleetRows.push([
            { content: `TOTAL (${fleetRows.length} VEHICLES)`, colSpan: 4, styles: { fontStyle: 'bold', halign: 'left', fillColor: [241, 245, 249], textColor: [15, 23, 42] } },
            { content: String(totalMonthlyFleet), styles: { fontStyle: 'bold', halign: 'right', fillColor: [241, 245, 249] } },
            { content: '', styles: { fillColor: [241, 245, 249] } },
            { content: String(totalGrossFleet), styles: { fontStyle: 'bold', halign: 'right', fillColor: [241, 245, 249], textColor: [15, 23, 42] } },
            { content: String(totalTdsFleet), styles: { fontStyle: 'bold', halign: 'right', fillColor: [241, 245, 249], textColor: [185, 28, 28] } },
            { content: String(totalNetFleet), styles: { fontStyle: 'bold', halign: 'right', fillColor: [241, 245, 249], textColor: [4, 120, 87] } }
        ]);

        const doc = existingDoc || new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
        if (existingDoc) {
            doc.addPage();
        }

        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();

        // 1. Institution Main Title
        const institutionName = (currentUserProfile?.displayName || 'S.G.P.C. INSTITUTION').toUpperCase();
        doc.setTextColor(15, 23, 42);
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text(institutionName, pageWidth / 2, 26, { align: 'center' });

        // Subheader
        let bannerY = 38;
        if (currentUserProfile?.subheader) {
            doc.setFontSize(8.5);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(100, 116, 139);
            doc.text(currentUserProfile.subheader.toUpperCase(), pageWidth / 2, 37, { align: 'center' });
            bannerY = 46;
        }

        // 2. Schedule Title Banner (Modern Slate Header Pill)
        doc.setFillColor(30, 41, 59);
        doc.roundedRect(pageWidth / 2 - 275, bannerY, 550, 18, 3, 3, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(9.5);
        doc.setFont('helvetica', 'bold');
        doc.text(`TRANSPORT FLEET VEHICLE & TDS DISBURSEMENT SCHEDULE - ${currentReportPeriod}`, pageWidth / 2, bannerY + 12.5, { align: 'center' });

        // 3. Main Transport Fleet Table
        (doc as any).autoTable({
            head: [[
                'SR.', 'CONTRACTOR / TENDER', 'VEHICLE REG NO.', 'ROUTE', 'MONTHLY RENT', 'DAYS', 'GROSS PAYABLE', 'TDS (1%)', 'NET DISBURSED'
            ]],
            body: fleetRows,
            startY: bannerY + 26,
            theme: 'grid',
            styles: {
                fontSize: 8,
                cellPadding: 3.5,
                halign: 'center',
                lineColor: [203, 213, 225],
                lineWidth: 0.5,
                textColor: [30, 41, 59]
            },
            headStyles: {
                fillColor: [15, 23, 42],
                textColor: [255, 255, 255],
                fontStyle: 'bold',
                halign: 'center',
                minCellHeight: 20
            },
            alternateRowStyles: {
                fillColor: [248, 250, 252]
            },
            columnStyles: {
                0: { halign: 'center', cellWidth: 30 },
                1: { halign: 'left', fontStyle: 'bold' },
                2: { halign: 'center', fontStyle: 'bold', textColor: [30, 58, 138] },
                3: { halign: 'center' },
                4: { halign: 'right' },
                5: { halign: 'center' },
                6: { halign: 'right', fontStyle: 'bold' },
                7: { halign: 'right', fontStyle: 'bold', textColor: [185, 28, 28] },
                8: { halign: 'right', fontStyle: 'bold', textColor: [4, 120, 87] }
            }
        });

        // 4. Compliance Summary Table
        const fleetFinalY = (doc as any).lastAutoTable.finalY + 18;
        (doc as any).autoTable({
            head: [['Fleet TDS Compliance Summary', 'Amount (INR)']],
            body: [
                ['Total Transport Gross Billed', totalGrossFleet],
                ['Total Section 194C TDS Deducted (1%)', totalTdsFleet],
                ['Net Disbursed to Fleet Contractor(s)', totalNetFleet]
            ],
            startY: fleetFinalY,
            tableWidth: 300,
            theme: 'grid',
            styles: {
                fontSize: 8,
                cellPadding: 3,
                lineColor: [203, 213, 225],
                lineWidth: 0.5
            },
            headStyles: {
                fillColor: [30, 41, 59],
                textColor: [255, 255, 255],
                fontStyle: 'bold'
            },
            alternateRowStyles: {
                fillColor: [248, 250, 252]
            },
            columnStyles: {
                0: { fontStyle: 'bold', cellWidth: 200 },
                1: { halign: 'right', fontStyle: 'bold', cellWidth: 100 }
            }
        });

        // 5. Signatures with Clean Underlines
        const fleetSigY = pageHeight - 35;
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.75);
        doc.line(60, fleetSigY - 12, 200, fleetSigY - 12);
        doc.line(pageWidth / 2 - 70, fleetSigY - 12, pageWidth / 2 + 70, fleetSigY - 12);
        doc.line(pageWidth - 200, fleetSigY - 12, pageWidth - 60, fleetSigY - 12);

        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text('TRANSPORT INCHARGE', 130, fleetSigY, { align: 'center' });
        doc.text('ACCOUNTANT / BURSAR', pageWidth / 2, fleetSigY, { align: 'center' });
        doc.text('PRINCIPAL / SECRETARY', pageWidth - 130, fleetSigY, { align: 'center' });

        return doc;
    };

    const handleExportFleetPdf = async () => {
        const docState = exportState;
        const doc = buildFleetPdf();
        if (!doc) {
            toast({
                title: "No Fleet Records",
                description: "No vehicle or transport contractor records found for the selected period.",
                variant: "destructive"
            });
            return;
        }
        await generateSecurePdf(
            db,
            doc,
            `Transport Fleet Schedule (${docState}) - ${currentReportPeriod}`,
            currentUserProfile?.uid || currentUser?.uid || 'authorized-user',
            currentUserProfile?.branchId || currentUserProfile?.email || 'central',
            {
                creatorName: currentUserProfile?.displayName || currentUserProfile?.name || 'Transport Incharge',
                creatorEmail: currentUserProfile?.email || currentUser?.email || '',
                branchName: schoolDetails.name,
                institutionName: schoolDetails.name.toUpperCase(),
                approvalStatus: docState,
                isApproved: docState === 'Approved',
                signatoryAuthority: docState === 'Approved' ? 'Principal / Central Directorate' : 'Transport Incharge (Draft Schedule)',
                approvalRemarks: `Fleet Vehicle & TDS Disbursement Schedule registered in SGPC Ledger [${docState}].`
            }
        );
        const dataUri = doc.output('datauristring');
        setPdfPreviewUrl(dataUri);
        toast({
            title: `Fleet Schedule PDF Exported (${docState})`,
            description: `Fleet schedule generated and is now previewing.`
        });
    };
    const handleExportExcel = () => {
        const docState = exportState;
        const headers = [
            'SR.', 'STAFF NAME', 'DESIGNATION', 'CONTRACT TYPE',
            'BASIC SALARY', 'INCREMENT', 'REVISED BASIC', 'PAYABLE DAYS',
            'PRORATED SALARY',
            ...visibleComponents.map(c => c.label.toUpperCase()),
            'NET PAY',
            'STATUS'
        ];
        if (showRemarks) {
            headers.push('REMARKS');
        }

        const dataRows: any[] = [];

        filteredSalaries.forEach((s, i) => {
            const emp = getEmployeeInfo(s.employeeId);
            const adj = s.salaryAdjustment;
            const baseAmount = Math.round(Number(s.baseAmount) || 0);
            let inc = 0;
            if (adj) {
                inc = Math.round((Number(adj.amount) || 0) + (baseAmount * (Number(adj.percentage) || 0) / 100));
                if (adj.type === 'decrease') inc = -inc;
            }
            const revisedBase = baseAmount + inc;

            const totalDaysVal = Number(s.totalDays) || 30;
            const lwpVal = Number(s.lwp || 0);
            const computedExcelPayableDays = (s.payableDays !== undefined && s.payableDays !== null && Number(s.payableDays) > 0)
                ? Number(s.payableDays)
                : Math.max(0, totalDaysVal - lwpVal);

            const row: any[] = [
                i + 1,
                (emp?.name || 'Staff').toUpperCase(),
                (emp?.designation || 'N/A').toUpperCase(),
                getExpiryLabel(emp),
                baseAmount,
                inc,
                revisedBase,
                computedExcelPayableDays,
                Math.round(s.basicSalary || 0),
                ...visibleComponents.map(c => Math.round(c.getValue(s, emp))),
                Math.round(s.netSalary || 0),
                (s.status || 'draft').toUpperCase()
            ];

            if (showRemarks) {
                row.push(s.description || '');
            }

            dataRows.push(row);
        });

        const totalRow: any[] = [
            'TOTAL', '', '', '',
            Math.round(reportTotals.base),
            Math.round(reportTotals.inc),
            Math.round(reportTotals.rev),
            '',
            Math.round(reportTotals.pro),
            ...visibleComponents.map(c => Math.round(filteredSalaries.reduce((acc, s) => acc + c.getValue(s, getEmployeeInfo(s.employeeId)), 0))),
            Math.round(reportTotals.net),
            docState.toUpperCase()
        ];
        if (showRemarks) {
            totalRow.push('');
        }

        const emptyRow = headers.map(() => '');
        const groupedHeader = [
            'EMPLOYEE DETAILS', '', '', '',
            'SALARY MATRIX', '', '', '', '',
            ...visibleComponents.map(c => c.shortLabel.toUpperCase()),
            'NET PAY',
            'STATUS'
        ];
        if (showRemarks) groupedHeader.push('REMARKS');

        // Summary Breakdown section with formulas
        const summaryHeader = ['SALARY BREAKDOWN SUMMARY', 'AMOUNT (INR)'];
        const summaryRow1 = ['Aggregate Gross Salary', Math.round(reportTotals.gross)];
        const summaryRow2 = ['EPF Admin Charges (EPF / 24)', Math.round(reportTotals.epf / 24)];
        const summaryRow3 = ['Grand Institutional Cost', Math.round(reportTotals.gross + reportTotals.epf / 24)];

        const remittanceHeader = ['FUNDS TO SUBMIT (EPF / ESI / TDS)', 'AMOUNT (INR)'];
        const remittanceRow1 = ['Total EPF Remittance (EPF Ded. + Admin)', Math.round(reportTotals.epf + reportTotals.epf / 24)];
        const remittanceRow2 = ['Total ESI Remittance (ESI Ded.)', Math.round(reportTotals.esi + reportTotals.tds)];
        const remittanceRow3 = ['Total Compliance Fund', Math.round(reportTotals.epf + reportTotals.epf / 24 + reportTotals.esi + reportTotals.tds)];

        const schoolTitleRow = [schoolDetails.name.toUpperCase()];
        const periodTitleRow = [`BRANCH: ${reportBranchName}  |  GROUP: ${reportGroupName}  |  PERIOD: ${currentReportPeriod}  |  STATUS: ${docState.toUpperCase()}`];

        const allSheetRows = [
            schoolTitleRow,
            periodTitleRow,
            groupedHeader,
            headers,
            ...dataRows,
            totalRow,
            emptyRow,
            summaryHeader,
            summaryRow1,
            summaryRow2,
            summaryRow3,
            emptyRow,
            remittanceHeader,
            remittanceRow1,
            remittanceRow2,
            remittanceRow3
        ];

        const totalRowIdx = dataRows.length + 5;
        const ws = XLSX.utils.aoa_to_sheet(allSheetRows);
        // Attach live Excel formulas for Revised Basic and Grand Total SUMs
        const dataStartRow = 5;
        const dataEndRow = dataRows.length + 4;
        for (let r = dataStartRow; r <= dataEndRow; r++) {
            if (ws[`G${r}`]) ws[`G${r}`].f = `E${r}+F${r}`;
        }
        if (dataRows.length > 0) {
            const numericColIndices = [4, 5, 6, 8, ...visibleComponents.map((_, idx) => 9 + idx), 9 + visibleComponents.length];
            for (const cIdx of numericColIndices) {
                const colLet = XLSX.utils.encode_col(cIdx);
                const addr = `${colLet}${totalRowIdx}`;
                if (ws[addr]) {
                    ws[addr].f = `ROUND(SUM(${colLet}${dataStartRow}:${colLet}${dataEndRow}),0)`;
                }
            }
        }
        ws['!merges'] = [
            { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
            { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
            { s: { r: 2, c: 0 }, e: { r: 2, c: 3 } },
            { s: { r: 2, c: 4 }, e: { r: 2, c: 8 } },
            { s: { r: 2, c: 9 }, e: { r: 2, c: 10 } },
            { s: { r: 2, c: 12 }, e: { r: 2, c: 13 } },
        ];
        ws['!freeze'] = { xSplit: 4, ySplit: 2, topLeftCell: 'E3', activePane: 'bottomRight', state: 'frozen' };
        ws['!autofilter'] = { ref: `A2:${showRemarks ? 'R' : 'Q'}${totalRowIdx - 1}` };

        // Adjust column widths for clean look
        ws['!cols'] = [
            { wch: 6 },  // SR
            { wch: 25 }, // NAME
            { wch: 20 }, // DESIG
            { wch: 15 }, // CONTRACT
            { wch: 14 }, // BASIC
            { wch: 12 }, // INC
            { wch: 14 }, // REVISED
            { wch: 8 },  // DAYS
            { wch: 14 }, // PRORATED
            { wch: 12 }, // EMP EPF
            { wch: 12 }, // EMP ESI
            { wch: 14 }, // GROSS
            { wch: 12 }, // DED EPF
            { wch: 14 }, // DED ESI/TDS
            { wch: 15 }, // TOTAL DED
            { wch: 15 }, // NET PAY
            { wch: 14 }, // STATUS
            ...(showRemarks ? [{ wch: 30 }] : [])
        ];

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Consolidated_Salary_Bill");

        // --- SECOND TAB: Dedicated Van Fleet Salary Sheet ---
        const vanHeaders = [
            'SR.', 'CONTRACTOR / TENDER NAME', 'VEHICLE REG NO.', 'ROUTE NO.',
            'MONTHLY RENT (INR)', 'OPERATING DAYS', 'TOTAL DAYS IN MONTH',
            'GROSS RENT PAYABLE (INR)', 'TDS RATE (%)', 'TDS DEDUCTION (INR)',
            'NET DISBURSABLE (INR)', 'BANK ACCOUNT NO.', 'IFSC CODE', 'REMARKS'
        ];

        const vanDataRows: any[] = [];
        let vanSr = 1;

        filteredSalaries.forEach((s) => {
            const emp = getEmployeeInfo(s.employeeId);
            const isVanContractor = emp?.calculationSource === 'Monthly Rent' || (emp?.fleet && emp.fleet.length > 0) || (s.fleetBreakdown && s.fleetBreakdown.length > 0);
            if (!isVanContractor) return;

            const fleetList = (s.fleetBreakdown && s.fleetBreakdown.length > 0)
                ? s.fleetBreakdown
                : (emp.fleet || []).map(v => {
                    const daysWorked = s.payableDays || s.totalDays || 30;
                    const amountPayable = Math.round((v.amount / (s.totalDays || 30)) * daysWorked);
                    const vanTds = Math.round(amountPayable * 0.01);
                    return {
                        vanNumber: v.vanNumber,
                        routeNo: v.routeNo,
                        amount: v.amount,
                        daysWorked,
                        amountPayable,
                        tds: vanTds,
                        net: amountPayable - vanTds
                    };
                });

            fleetList.forEach(v => {
                const vanRowIndex = vanDataRows.length + 2;
                const monthlyRent = Math.round(v.amount || 0);
                const daysWorked = v.daysWorked || s.payableDays || s.totalDays || 30;
                const totalDays = s.totalDays || 30;
                const grossPayable = Math.round(v.amountPayable || (monthlyRent / totalDays) * daysWorked);
                const tdsRate = 1;
                const tdsAmount = Math.round(v.tds !== undefined ? v.tds : grossPayable * (tdsRate / 100));
                const netPayable = Math.round(v.net !== undefined ? v.net : grossPayable - tdsAmount);

                vanDataRows.push([
                    vanSr++,
                    emp?.name || 'Tender Contractor',
                    v.vanNumber || 'N/A',
                    v.routeNo || '---',
                    monthlyRent,
                    daysWorked,
                    totalDays,
                    { t: 'n', f: `ROUND(E${vanRowIndex}*(F${vanRowIndex}/G${vanRowIndex}), 0)`, v: grossPayable },
                    tdsRate,
                    { t: 'n', f: `ROUND(H${vanRowIndex}*(I${vanRowIndex}/100), 0)`, v: tdsAmount },
                    { t: 'n', f: `H${vanRowIndex}-J${vanRowIndex}`, v: netPayable },
                    emp?.accountNumber || '---',
                    emp?.ifscCode || '---',
                    s.description || ''
                ]);
            });
        });

        if (vanDataRows.length > 0) {
            const vanTotalRowIdx = vanDataRows.length + 2;
            const vanTotalRow = [
                'TOTAL', '', '', '',
                { t: 'n', f: `SUM(E2:E${vanTotalRowIdx - 1})`, v: vanDataRows.reduce((sum, r) => sum + (Number(r[4]) || 0), 0) },
                '', '',
                { t: 'n', f: `SUM(H2:H${vanTotalRowIdx - 1})`, v: vanDataRows.reduce((sum, r) => sum + (Number(r[7]?.v ?? r[7]) || 0), 0) },
                '',
                { t: 'n', f: `SUM(J2:J${vanTotalRowIdx - 1})`, v: vanDataRows.reduce((sum, r) => sum + (Number(r[9]?.v ?? r[9]) || 0), 0) },
                { t: 'n', f: `SUM(K2:K${vanTotalRowIdx - 1})`, v: vanDataRows.reduce((sum, r) => sum + (Number(r[10]?.v ?? r[10]) || 0), 0) },
                '', '', ''
            ];

            const vanEmptyRow = vanHeaders.map(() => '');
            const vanSummaryHeader = ['TRANSPORT FLEET TDS SUMMARY', 'AMOUNT (INR)'];
            const vanSummaryRow1 = ['Gross Fleet Transport Rent', { t: 'n', f: `H${vanTotalRowIdx}`, v: vanDataRows.reduce((sum, r) => sum + (Number(r[7]?.v ?? r[7]) || 0), 0) }];
            const vanSummaryRow2 = ['Total Section 194C TDS Remittance (1%)', { t: 'n', f: `J${vanTotalRowIdx}`, v: vanDataRows.reduce((sum, r) => sum + (Number(r[9]?.v ?? r[9]) || 0), 0) }];
            const vanSummaryRow3 = ['Net Disbursable to Transporter', { t: 'n', f: `K${vanTotalRowIdx}`, v: vanDataRows.reduce((sum, r) => sum + (Number(r[10]?.v ?? r[10]) || 0), 0) }];

            const allVanSheetRows = [
                vanHeaders,
                ...vanDataRows,
                vanTotalRow,
                vanEmptyRow,
                vanSummaryHeader,
                vanSummaryRow1,
                vanSummaryRow2,
                vanSummaryRow3
            ];

            const wsVan = XLSX.utils.aoa_to_sheet(allVanSheetRows);
            wsVan['!cols'] = [
                { wch: 6 },  // SR
                { wch: 25 }, // CONTRACTOR NAME
                { wch: 18 }, // VEHICLE REG
                { wch: 14 }, // ROUTE NO
                { wch: 18 }, // MONTHLY RENT
                { wch: 14 }, // DAYS WORKED
                { wch: 14 }, // TOTAL DAYS
                { wch: 20 }, // GROSS RENT
                { wch: 12 }, // TDS %
                { wch: 18 }, // TDS DEDUCTION
                { wch: 20 }, // NET DISBURSABLE
                { wch: 20 }, // BANK A/C
                { wch: 14 }, // IFSC
                { wch: 25 }  // REMARKS
            ];

            XLSX.utils.book_append_sheet(wb, wsVan, "Van_Fleet_Salary_Sheet");
        }

        const exportFilename = `SalaryBill_${docState}_${currentReportPeriod.replace(/ /g, '_')}.xlsx`;
        if (isElectronDesktopRuntime()) {
            openExcelWorkspaceDialog({
                title: `Salary Bill (${docState}) — ${currentReportPeriod}`,
                fileName: exportFilename,
                branchId: currentBranchId || currentUserProfile?.branchId || 'central',
                workbook: wb,
            });
            return;
        }

        XLSX.writeFile(wb, exportFilename);
        toast({
            title: `Salary Bill Excel Exported (${docState})`,
            description: `Consolidated salary spreadsheet [${docState}] downloaded successfully with formulas.`
        });
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500 text-slate-900">
            <Card className="no-print rounded-[2rem] border-none shadow-xl bg-white/50 backdrop-blur-sm overflow-hidden text-slate-900">
                <CardHeader className="bg-primary/5 border-b py-8 flex-row items-center justify-between flex-wrap gap-6 px-10">
                    <div>
                        <div className="flex items-center gap-3 mb-1">
                            <CardTitle className="text-3xl font-black tracking-tighter text-slate-900 uppercase">Live Audit Hub</CardTitle>
                            <Badge className={cn(
                                "text-[10px] font-black uppercase px-3 py-1 rounded-xl shadow-sm border",
                                exportState === 'Draft' && "bg-amber-100 text-amber-900 border-amber-300",
                                exportState === 'Submitted' && "bg-blue-100 text-blue-900 border-blue-300",
                                exportState === 'Approved' && "bg-emerald-100 text-emerald-900 border-emerald-300"
                            )}>
                                {exportState === 'Draft' && 'Draft Preview (Preliminary - Not Sanctioned)'}
                                {exportState === 'Submitted' && 'Submitted for Sanction (Pending Central Approval)'}
                                {exportState === 'Approved' && 'Officially Sanctioned & Disbursed'}
                            </Badge>
                        </div>
                        <CardDescription className="font-medium text-slate-600">
                            Consolidated Salary Disbursement Bill with multi-state QR verification and cryptographic ledger stamping.
                        </CardDescription>
                    </div>
                    <div className="flex items-center flex-wrap gap-3">
                        <div className="flex items-center space-x-2 bg-white px-3 py-2 rounded-2xl shadow-inner border border-primary/10">
                            <Switch id="remarks-toggle" checked={showRemarks} onCheckedChange={setShowRemarks} className="data-[state=checked]:bg-primary" />
                            <Label htmlFor="remarks-toggle" className="text-[10px] font-black uppercase cursor-pointer text-slate-700 flex items-center gap-1">
                                <MessageSquare className="h-3 w-3 text-primary" /> Remarks
                            </Label>
                        </div>
                        <ImportSalaryDialog
                            buttonVariant="outline"
                            className="rounded-2xl font-bold h-12 border-blue-200 text-blue-700 bg-blue-50/50 hover:bg-blue-100 shadow-sm"
                            onImportSuccess={(m, y) => {
                                setStartMonth(m);
                                setEndMonth(m);
                                setYear(y);
                            }}
                        />

                        <Button
                            variant="outline"
                            className="rounded-2xl font-bold h-12 border-slate-300 text-slate-700 bg-white hover:bg-slate-50 shadow-sm"
                            onClick={() => window.location.reload()}
                            title="Reload the latest salary sheet data"
                        >
                            <RefreshCw className="mr-2 h-4 w-4" /> Refresh Sheet
                        </Button>

                        <Button
                            variant="outline"
                            className="rounded-2xl font-bold h-12 border-slate-300 text-slate-700 bg-white hover:bg-slate-50 shadow-sm"
                            onClick={() => setIsRearrangeOpen(true)}
                        >
                            <SlidersHorizontal className="mr-2 h-4 w-4 text-primary" /> Rearrange Columns
                        </Button>

                        <Button variant="outline" className="rounded-2xl font-bold h-12 border-primary/20 text-primary hover:bg-primary/5 shadow-sm" onClick={handleExportPdf} disabled={filteredSalaries.length === 0}><Download className="mr-2 h-4 w-4" /> Export PDF</Button>
                        <Button variant="outline" className="rounded-2xl font-bold h-12 border-emerald-300 text-emerald-700 bg-emerald-50/50 hover:bg-emerald-100 shadow-sm" onClick={handleExportExcel} disabled={filteredSalaries.length === 0}><FileSpreadsheet className="mr-2 h-4 w-4 text-emerald-600" /> Export Excel</Button>
                        {hasVanContractors && (
                            <Button
                                variant="outline"
                                className="rounded-2xl font-bold h-12 border-indigo-200 text-indigo-700 bg-indigo-50/60 hover:bg-indigo-100 shadow-sm"
                                onClick={handleExportFleetPdf}
                            >
                                <Bus className="mr-2 h-4 w-4 text-indigo-600" /> Fleet Schedule PDF
                            </Button>
                        )}

                        {isAdmin && isReviewMode && statusFilter !== 'approved' && exportState !== 'Approved' && (
                            <Button className="rounded-2xl font-black h-12 px-10 shadow-xl bg-primary text-white active:scale-95 transition-all" onClick={handleCommitAll} disabled={isSavingAll}>
                                {isSavingAll ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldCheck className="h-4 w-4 mr-2 text-amber-400" />}
                                Authorize Batch
                            </Button>
                        )}
                    </div>
                </CardHeader>
                <CardContent className="p-8 px-10 text-slate-900">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-6 text-slate-900">
                        {isAdmin && (
                            <div className="grid gap-2 text-slate-900">
                                <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Branch Scope</Label>
                                <Select value={selectedUserIdForAdmin || 'all'} onValueChange={(v) => setSelectedUserIdForAdmin(v === 'all' ? null : v)}>
                                    <SelectTrigger className="h-12 rounded-2xl bg-white border-none font-bold shadow-inner text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        <SelectItem value="all">All Branches</SelectItem>
                                        {safeNonAdminUsers.map(u => <SelectItem key={u.uid} value={u.uid}>{u.displayName}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                        <div className="grid gap-2 lg:col-span-2 text-slate-900">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Period Range</Label>
                            <div className="flex gap-2 text-slate-900">
                                <Select value={String(startMonth)} onValueChange={v => setStartMonth(Number(v))}>
                                    <SelectTrigger className="h-12 rounded-2xl bg-white border-none shadow-inner font-bold flex-1 text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (<SelectItem key={m} value={String(m)} className="font-bold">{format(new Date(2000, m - 1, 1), 'MMMM')}</SelectItem>))}
                                    </SelectContent>
                                </Select>
                                <Select value={String(endMonth)} onValueChange={v => setEndMonth(Number(v))}>
                                    <SelectTrigger className="h-12 rounded-2xl bg-white border-none shadow-inner font-bold flex-1 text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (<SelectItem key={m} value={String(m)} className="font-bold" disabled={m < startMonth}>{format(new Date(2000, m - 1, 1), 'MMMM')}</SelectItem>))}
                                    </SelectContent>
                                </Select>
                                <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 border border-slate-200 rounded-2xl h-12 text-slate-700 shadow-inner">
                                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                                    <div className="flex flex-col">
                                        <span className="text-[7px] font-black uppercase text-slate-400 tracking-wider">Financial Year</span>
                                        <span className="text-xs font-black text-slate-800">FY {profileFy} (Auto)</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="grid gap-2 text-slate-900">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Salary Status</Label>
                            <Select value={statusFilter} onValueChange={setStatusFilter}>
                                <SelectTrigger className="h-12 rounded-2xl bg-white border-none font-bold shadow-inner text-slate-900">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                    <SelectItem value="all" className="font-bold">All Records ({salaries.length})</SelectItem>
                                    <SelectItem value="draft" className="font-bold text-amber-700">Draft (Preliminary Preview)</SelectItem>
                                    <SelectItem value="submitted" className="font-bold text-blue-700">Submitted (Pending Sanction)</SelectItem>
                                    <SelectItem value="approved" className="font-bold text-emerald-700">Approved (Sanctioned Bill)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2 text-slate-900">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Staff Selection</Label>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="h-12 rounded-2xl bg-white border-none font-bold shadow-inner justify-between px-4 text-slate-900">
                                        {selectedEmployeeIds.length === 0 ? "All Staff" : `${selectedEmployeeIds.length} Selected`}
                                        <ChevronRight className="h-4 w-4 opacity-50 ml-2" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent className="w-72 rounded-2xl shadow-2xl text-slate-900" align="start">
                                    <DropdownMenuLabel className="text-[10px] font-black uppercase">Institutional Registry</DropdownMenuLabel>
                                    <div className="p-2 flex gap-1"><Button variant="ghost" size="sm" className="flex-1 text-[9px] font-black uppercase h-7" onClick={() => setSelectedEmployeeIds(employees.map(e => e.id))}>Select All</Button><Button variant="ghost" size="sm" className="flex-1 text-[9px] font-black uppercase h-7" onClick={() => setSelectedEmployeeIds([])}>Clear</Button></div>
                                    <DropdownMenuSeparator />
                                    <ScrollArea className="h-64 text-slate-900">{employees.map(e => (
                                        <DropdownMenuCheckboxItem
                                            key={e.id}
                                            checked={selectedEmployeeIds.includes(e.id)}
                                            onCheckedChange={checked => checked ? setSelectedEmployeeIds(p => [...p, e.id]) : setSelectedEmployeeIds(p => p.filter(id => id !== e.id))}
                                            className="font-bold text-xs text-slate-900"
                                        >
                                            {e.srNo}. {e.name}
                                        </DropdownMenuCheckboxItem>
                                    ))}</ScrollArea>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                        <div className="grid gap-2 text-slate-900">
                            <Label className="text-[10px] font-black uppercase text-muted-foreground ml-1">Department</Label>
                            <Select value={groupFilter} onValueChange={setGroupFilter}>
                                <SelectTrigger className="h-12 rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900">
                                    <SelectValue placeholder="All" />
                                </SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                    <SelectItem value="all" className="font-bold italic">Institutional View</SelectItem>
                                    {employeeGroups.sort((a, b) => (a.srNo || 999) - (b.srNo || 999)).map(g => (
                                        <SelectItem key={g.id} value={g.id} className="font-bold">{g.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <div className="rounded-[2.5rem] border-none shadow-2xl overflow-hidden bg-white text-slate-900">
                <Suspense fallback={<div className="p-20 text-center animate-pulse text-slate-900">Scanning registry...</div>}>
                    <LivePreviewTable
                        filteredSalaries={filteredSalaries}
                        isLoading={isSalariesLoading}
                        allSalaries={salaries}
                        getEmployeeInfo={getEmployeeInfo}
                        employeeGroups={employeeGroups}
                        onRowChange={handleRowChange}
                        isAdmin={isAdmin}
                        showRemarks={showRemarks}
                        boxSize={boxSize}
                        isApproved={exportState === 'Approved' || statusFilter === 'approved'}
                        visibleComponents={visibleComponents}
                        reportTotals={reportTotals}
                    />
                </Suspense>
            </div>

            <RearrangeColumnsDialog
                open={isRearrangeOpen}
                onOpenChange={setIsRearrangeOpen}
                columnOrder={componentOrder}
                onSaveOrder={handleSaveComponentOrder}
                visibleComponents={visibleComponents}
            />

            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8 text-slate-900">
                <Card className="rounded-[2rem] border-2 border-dashed bg-primary/5 text-slate-900 overflow-hidden">
                    <CardHeader className="bg-primary/10 py-3 px-6"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-primary">Institutional Cost Hub</CardTitle></CardHeader>
                    <CardContent className="p-6 space-y-3">
                        <div className="flex justify-between items-center text-sm"><span className="font-bold text-slate-600">Aggregate Gross Payroll</span><span className="font-black">{currencyFormatter.format(Math.round(reportTotals.gross))}</span></div>
                        <div className="flex justify-between items-center text-sm"><span className="font-bold text-slate-600">EPF Admin Charges (EPF / 24)</span><span className="font-black">{currencyFormatter.format(Math.round(reportTotals.epf / 24))}</span></div>
                        <Separator className='bg-primary/20' />
                        <div className="flex justify-between items-center"><span className="text-xs font-black uppercase text-primary">Net Institutional Cost</span><span className="text-2xl font-black tracking-tighter text-primary">{currencyFormatter.format(Math.round(reportTotals.gross) + Math.round(reportTotals.epf / 24))}</span></div>
                    </CardContent>
                </Card>
                <Card className="rounded-[2rem] border-2 border-dashed bg-slate-900 text-white overflow-hidden">
                    <CardHeader className="bg-white/5 py-3 px-6"><CardTitle className="text-[10px] font-black uppercase tracking-widest text-white/60">Compliance Remittance Hub</CardTitle></CardHeader>
                    <CardContent className="p-6 space-y-3">
                        <div className="flex justify-between items-center text-sm"><span className="font-medium text-white/60">EPF Total (Ded + Admin)</span><span className="font-black">{currencyFormatter.format(Math.round(reportTotals.epf) + Math.round(reportTotals.epf / 24))}</span></div>
                        <div className="flex justify-between items-center text-sm"><span className="font-medium text-white/60">ESI Total Remittance</span><span className="font-black">{currencyFormatter.format(Math.round(reportTotals.esi))}</span></div>
                        <Separator className='bg-white/10' />
                        <div className="flex justify-between items-center"><span className="text-xs font-black uppercase text-white/40">Grand Compliance Fund</span><span className="text-2xl font-black tracking-tighter text-white">{currencyFormatter.format(Math.round(reportTotals.epf) + Math.round(reportTotals.epf / 24) + Math.round(reportTotals.esi))}</span></div>
                    </CardContent>
                </Card>
            </div>

            <Card className='no-print rounded-[2.5rem] border-none shadow-xl mt-8'>
                <CardHeader>
                    <CardTitle className='text-xl font-black flex items-center gap-2'><Settings2 className='h-5 w-5 text-primary' /> Page Geometry, Salary Box & Scaling</CardTitle>
                    <CardDescription className='font-medium'>Adjust high-precision PDF formatting, salary box size, and live grid metrics.</CardDescription>
                </CardHeader>
                <CardContent className="p-8 grid grid-cols-1 md:grid-cols-4 gap-12 text-slate-900">
                    <div className="space-y-4">
                        <Label className='text-[10px] font-black uppercase tracking-widest text-muted-foreground'>Salary Box Size & Scaling</Label>
                        <div className='space-y-4'>
                            <div className='grid gap-2'>
                                <Label className="text-xs font-bold">Salary Grid Box Size</Label>
                                <Select value={boxSize} onValueChange={(v: any) => setBoxSize(v)}>
                                    <SelectTrigger className="h-10 rounded-xl bg-muted/40 font-bold border-none">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl shadow-xl">
                                        <SelectItem value="compact" className="font-bold">Compact (75%)</SelectItem>
                                        <SelectItem value="standard" className="font-bold">Standard (100%)</SelectItem>
                                        <SelectItem value="spacious" className="font-bold">Spacious (125%)</SelectItem>
                                        <SelectItem value="large" className="font-bold">Large (150%)</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className='grid gap-2'>
                                <div className="flex justify-between font-bold text-xs"><span>PDF Font Size</span><span className='text-primary'>{pdfSettings.fontSize}pt</span></div>
                                <Slider value={[pdfSettings.fontSize]} onValueChange={v => setPdfSettings(s => ({ ...s, fontSize: v[0] }))} max={12} min={4} step={0.5} />
                            </div>
                        </div>
                    </div>
                    <div className="space-y-4">
                        <Label className='text-[10px] font-black uppercase tracking-widest text-muted-foreground'>Edge & Remarks Controls</Label>
                        <div className="flex flex-col gap-3 pt-1">
                            <div className='flex items-center space-x-3'><Switch checked={showRemarks} onCheckedChange={setShowRemarks} className="data-[state=checked]:bg-primary" /><Label className='text-xs font-bold cursor-pointer'>Show Remarks Column</Label></div>
                            <div className='flex items-center space-x-3'><Switch checked={pdfSettings.isHeaderBold} onCheckedChange={v => setPdfSettings(s => ({ ...s, isHeaderBold: v }))} className="data-[state=checked]:bg-primary" /><Label className='text-xs font-bold cursor-pointer'>Bold Header Matrix</Label></div>
                            <div className='flex items-center space-x-3'><Switch checked={pdfSettings.isAllTextBold} onCheckedChange={v => setPdfSettings(s => ({ ...s, isAllTextBold: v }))} className="data-[state=checked]:bg-primary" /><Label className='text-xs font-bold cursor-pointer'>Bold Content Body</Label></div>
                        </div>
                    </div>
                    <div className="space-y-4">
                        <Label className='text-[10px] font-black uppercase tracking-widest text-muted-foreground'>Row Metrics</Label>
                        <div className='space-y-4'>
                            <div className='grid gap-2'><div className="flex justify-between font-bold text-xs"><span>Cell Padding</span><span className='text-primary'>{pdfSettings.cellPadding}mm</span></div><Slider value={[pdfSettings.cellPadding]} onValueChange={v => setPdfSettings(s => ({ ...s, cellPadding: v[0] }))} max={10} min={0.1} step={0.1} /></div>
                            <div className='grid gap-2'><div className="flex justify-between font-bold text-xs"><span>Min Row Height</span><span className='text-primary'>{pdfSettings.minCellHeight}pt</span></div><Slider value={[pdfSettings.minCellHeight]} onValueChange={v => setPdfSettings(s => ({ ...s, minCellHeight: v[0] }))} max={40} min={0} step={1} /></div>
                        </div>
                    </div>
                    <div className='space-y-4'>
                        <Label className='text-[10px] font-black uppercase tracking-widest text-muted-foreground'>Line Weight (mm)</Label>
                        <div className='grid gap-2 pt-2'><div className="flex justify-between font-bold text-xs"><span>Grid Width</span><span className='text-primary'>{pdfSettings.lineWidth}mm</span></div><Slider value={[pdfSettings.lineWidth || 0.1]} onValueChange={v => setPdfSettings(s => ({ ...s, lineWidth: v[0] }))} max={1} min={0.01} step={0.01} /></div>
                    </div>
                </CardContent>
                <CardFooter className='bg-muted/5 p-6 border-t'><Button onClick={handleApplyPdfSettings} className="rounded-xl font-black h-11 px-8 shadow-md">Save Logic Preferences</Button></CardFooter>
            </Card>

            <Dialog open={!!pdfPreviewUrl} onOpenChange={(o) => { if (!o) { setPdfPreviewUrl(null); setIsFullscreen(false); } }}>
                <DialogContent className={cn(
                    "p-0 overflow-hidden flex flex-col transition-all duration-200 ease-in-out",
                    isFullscreen
                        ? "max-w-none w-screen h-screen m-0 rounded-none border-none"
                        : "max-w-7xl w-full h-[92vh] rounded-3xl border-none shadow-2xl"
                )}>
                    <DialogHeader className="p-4 border-b bg-white dark:bg-slate-900 shrink-0 flex flex-row items-center justify-between pr-12">
                        <div className="flex flex-col text-left space-y-1.5">
                            <DialogTitle>Document Preview</DialogTitle>
                            <DialogDescription>Preview the generated PDF securely inside the application.</DialogDescription>
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setIsFullscreen(!isFullscreen)}
                            className="rounded-xl font-bold text-xs gap-1.5 shadow-sm hidden md:flex h-8"
                        >
                            <Maximize2 className="h-3.5 w-3.5" />
                            <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                        </Button>
                    </DialogHeader>
                    <div className="w-full h-full flex-1 bg-slate-100 dark:bg-slate-800">
                        {pdfPreviewUrl && <iframe src={pdfPreviewUrl} className="w-full h-full border-0" title="PDF Preview" />}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default function SalaryBillReportPageWrapper(props: any) {
    const isReviewMode = props?.isReviewMode ?? true;
    return (
        <Suspense fallback={<div className="flex h-64 items-center justify-center"><Loader2 className="h-10 w-10 animate-spin text-primary opacity-20" /></div>}>
            <SalaryBillReportClient isReviewMode={isReviewMode} />
        </Suspense>
    );
}
