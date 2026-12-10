'use client';

import * as React from 'react';
import { useUser, useFirestore } from '@/firebase';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form';
import {
    Input
} from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import type { Salary, Employee, SalaryStructure, EarningComponent, DeductionComponent, ContractType, SalarySplitConfig } from '@/lib/types';
import { Loader2, AlertCircle, Trash2, PlusCircle, Calculator, Save, ShieldCheck, X, TrendingUp, Bus, ChevronLeft, ChevronRight, Lock, Calendar, FileSpreadsheet, Download, Coins, GitFork, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';
import { useData } from '@/context/data-context';
import { checkEmployeeIncrementEligibility } from '@/lib/salary-increment-policy';
import { ImportSalaryDialog } from '@/components/salary/import-salary-dialog';
import { GoogleSheetSalarySyncDialog } from '@/components/salary/google-sheet-salary-sync-dialog';
import { ExportStaffExcelDialog } from '@/components/salary/export-staff-excel-dialog';
import { exportSalariesToExcel } from '@/lib/salary-export-helpers';
import { resolveAuthenticatedBranchName } from '@/lib/reporting/report-formatters';
import { AdvancedSalaryCalculatorDialog } from '@/components/salary/advanced-salary-calculator-dialog';
import { SplitSalaryDialog } from '@/components/salary/split-salary-dialog';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';
import { computePayableDays, buildCalcInputFingerprint, resolveServiceWindow } from '@/lib/payroll/payroll-policy';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useSearchParams } from 'next/navigation';

const currencyFormatter = new Intl.NumberFormat('en-IN', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
});

const earningComponentSchema = z.object({
    id: z.string(),
    name: z.string().min(1),
    isCustom: z.boolean(),
    calculationType: z.enum(['Fixed', 'Percentage']),
    value: z.coerce.number().default(0),
    isAttendanceBased: z.boolean().default(false),
    isApplicable: z.boolean().default(true),
    ceilingCap: z.coerce.number().optional(),
    ceilingRules: z.array(z.object({ fromDate: z.string().optional(), toDate: z.string().optional(), percentage: z.coerce.number().optional(), ceilingCap: z.coerce.number() })).optional(),
});

const deductionComponentSchema = z.object({
    id: z.string(),
    name: z.string().min(1),
    isCustom: z.boolean(),
    calculationType: z.enum(['Fixed', 'Percentage']),
    value: z.coerce.number().default(0),
    isAttendanceBased: z.boolean().default(false),
    isApplicable: z.boolean().default(true),
    ceilingCap: z.coerce.number().optional(),
    ceilingRules: z.array(z.object({ fromDate: z.string().optional(), toDate: z.string().optional(), percentage: z.coerce.number().optional(), ceilingCap: z.coerce.number() })).optional(),
});

const fleetAuditItemSchema = z.object({
    vanNumber: z.string(),
    routeNo: z.string().optional(),
    amount: z.coerce.number(),
    daysWorked: z.coerce.number(),
});

const salaryFormSchema = z.object({
    employeeId: z.string().min(1, 'Please select an employee.'),
    month: z.coerce.number().min(1).max(12),
    year: z.coerce.number().min(2000),
    totalDays: z.coerce.number().min(28).max(31),
    cl: z.coerce.number().min(0).default(0),
    ml: z.coerce.number().min(0).default(0),
    lwp: z.coerce.number().min(0).default(0),
    breakDays: z.coerce.number().min(0).default(0),
    basicSalary: z.coerce.number().min(0),
    earnings: z.array(earningComponentSchema),
    deductions: z.array(deductionComponentSchema),
    fleetAudit: z.array(fleetAuditItemSchema).optional(),
    description: z.string().optional(),
    showDescriptionOnSalaryBill: z.boolean().default(false).optional(),
    showDescriptionOnAttendanceSheet: z.boolean().default(false).optional(),
    salaryAdjustment: z.object({
        type: z.enum(['increase', 'decrease']).default('increase'),
        percentage: z.coerce.number().min(0).max(100).default(0),
        amount: z.coerce.number().min(0).default(0),
    }).optional(),
    arrears: z.object({
        enabled: z.boolean().default(false),
        type: z.string().default('DA Arrears'),
        calcMode: z.enum(['monthly', 'lumpsum']).default('monthly'),
        monthlyRate: z.coerce.number().min(0).default(0),
        monthsCount: z.coerce.number().min(1).default(1),
        amount: z.coerce.number().min(0).default(0),
        pfApplicable: z.boolean().default(false),
        remarks: z.string().optional(),
    }).optional(),
});

type SalaryFormValues = z.infer<typeof salaryFormSchema>;

export default function SalaryTab({ salaryToEditId, setSalaryToEditId }: { salaryToEditId: string | null, setSalaryToEditId: (id: string | null) => void }) {
    const { user } = useUser();
    const firestore = useFirestore();
    const searchParams = useSearchParams();
    const { toast } = useToast();
    const { employees, salaries, branches, currentBranchId, isLoading: employeesLoading, salaryStructures, employeeGroups, updateSalaryStatus, currentUserProfile, currentUserRole, biometricData, holidays, leaveRequests } = useData();
    const schoolDetails = React.useMemo(
        () => resolveAuthenticatedBranchName(currentUserProfile, branches, currentBranchId),
        [currentUserProfile, branches, currentBranchId]
    );
    const [isProcessing, setIsProcessing] = React.useState(false);
    const [isEmployeeLocked, setIsEmployeeLocked] = React.useState(false);
    const [isManualEdit, setIsManualEdit] = React.useState(false);
    const [isRoundingOn, setIsRoundingOn] = React.useState(true);
    const [boxSize, setBoxSize] = React.useState<'compact' | 'standard' | 'spacious' | 'large'>('standard');
    const [showAdjustment, setShowAdjustment] = React.useState(false);
    const [existingSalaryInfo, setExistingSalaryInfo] = React.useState<Partial<Salary> & { id: string; status: string } | null>(null);
    const [splitConfig, setSplitConfig] = React.useState<SalarySplitConfig | null>(null);
    const [isSplitDialogOpen, setIsSplitDialogOpen] = React.useState(false);
    const isAdmin = currentUserRole === 'admin';

    const today = new Date();
    const prevMonthDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);

    const form = useForm<SalaryFormValues>({
        resolver: zodResolver(salaryFormSchema),
        defaultValues: {
            month: prevMonthDate.getMonth() + 1,
            year: prevMonthDate.getFullYear(),
            totalDays: new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth() + 1, 0).getDate(),
            cl: 0,
            ml: 0,
            lwp: 0,
            breakDays: 0,
            basicSalary: 0,
            earnings: [],
            deductions: [],
            fleetAudit: [],
            description: '',
            showDescriptionOnSalaryBill: false,
            showDescriptionOnAttendanceSheet: false,
            salaryAdjustment: { type: 'increase', percentage: 0, amount: 0 },
            arrears: {
                enabled: false,
                type: 'DA Arrears',
                calcMode: 'monthly',
                monthlyRate: 0,
                monthsCount: 1,
                amount: 0,
                pfApplicable: false,
                remarks: '',
            },
        },
    });

    const { watch, setValue, reset, control } = form;
    const watchedValues = watch();
    const selectedEmployeeId = watchedValues.employeeId;
    const selectedMonth = watchedValues.month;
    const selectedYear = watchedValues.year;
    const [groupFilter, setGroupFilter] = React.useState('all');
    const [contractTypeFilter, setContractTypeFilter] = React.useState('all');
    const [staffSearchQuery, setStaffSearchQuery] = React.useState('');

    const totalDaysInMonth = React.useMemo(() => {
        if (selectedMonth && selectedYear) return new Date(selectedYear, selectedMonth, 0).getDate();
        return 30;
    }, [selectedMonth, selectedYear]);

    React.useEffect(() => {
        if (selectedMonth && selectedYear) {
            setValue('totalDays', new Date(selectedYear, selectedMonth, 0).getDate());
        }
    }, [selectedMonth, selectedYear, setValue]);

    const { fields: fleetFields } = useFieldArray({ control: form.control, name: "fleetAudit" });
    const { fields: earningsFields, append: earningsAppend, remove: earningsRemove } = useFieldArray({ control: form.control, name: "earnings" });
    const { fields: deductionsFields, append: deductionsAppend, remove: deductionsRemove } = useFieldArray({ control: form.control, name: "deductions" });

    const contractTypeOptions = React.useMemo(() => [...new Set((employees || []).map(emp => String(emp.contractType || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [employees]);

    const filteredEmployees = React.useMemo(() => {
        if (!employees) return [];
        let filtered = employees;
        if (groupFilter === 'unassigned') filtered = filtered.filter(emp => !emp.groupId);
        else if (groupFilter !== 'all') filtered = filtered.filter(emp => emp.groupId === groupFilter);
        if (contractTypeFilter !== 'all') filtered = filtered.filter(emp => String(emp.contractType || '').trim() === contractTypeFilter);
        return [...filtered].sort((a, b) => (a.srNo || 9999) - (b.srNo || 9999));
    }, [employees, groupFilter, contractTypeFilter]);

    const searchedEmployees = React.useMemo(() => {
        const query = staffSearchQuery.trim().toLowerCase();
        if (!query) return filteredEmployees;
        return filteredEmployees.filter(emp => emp.name?.toLowerCase().includes(query) || emp.designation?.toLowerCase().includes(query) || String(emp.srNo || '').includes(query) || String(emp.empCode || emp.employeeId || '').toLowerCase().includes(query));
    }, [filteredEmployees, staffSearchQuery]);

    React.useEffect(() => {
        if (selectedEmployeeId && !filteredEmployees.some(emp => emp.id === selectedEmployeeId)) {
            setValue('employeeId', '');
            setValue('basicSalary', 0);
        }
    }, [filteredEmployees, selectedEmployeeId, setValue]);

    const selectedEmployee = React.useMemo(() => employees?.find(e => e.id === selectedEmployeeId), [employees, selectedEmployeeId]);

    const employeeStructure = React.useMemo(() => {
        if (!selectedEmployee) return undefined;
        const payrollDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
        const assignment = [...(selectedEmployee.salaryStructureAssignments || [])]
            .sort((a, b) => b.fromDate.localeCompare(a.fromDate))
            .find(a => payrollDate >= a.fromDate && (!a.toDate || payrollDate <= a.toDate));
        return salaryStructures?.find(s => s.id === (assignment?.salaryStructureId || selectedEmployee.salaryStructureId));
    }, [salaryStructures, selectedEmployee, selectedMonth, selectedYear]);

    const incrementEligibility = React.useMemo(() => {
        return checkEmployeeIncrementEligibility(selectedEmployee, employeeStructure);
    }, [selectedEmployee, employeeStructure]);

    const roundValue = React.useCallback((num: number) => {
        if (isNaN(num)) return 0;
        return isRoundingOn ? Math.round(num) : Number(num.toFixed(2));
    }, [isRoundingOn]);

    const calculatedTotals = React.useMemo(() => {
        const { totalDays, lwp, breakDays, basicSalary, earnings, deductions, salaryAdjustment, fleetAudit } = watchedValues;
        if (!selectedEmployee || basicSalary === undefined) {
            return { grossSalary: 0, totalDeductions: 0, netSalary: 0, payableDays: 0, calculatedEarnings: [], calculatedDeductions: [], proratedBasic: 0, totalEarnings: 0, adminCharge: 0, effectiveBaseAmount: 0, fleetBreakdown: [] };
        }

        const isMonthlyRent = selectedEmployee.calculationSource === 'Monthly Rent';
        const calcDays = Math.max(0, Number(totalDays) || 0);
        const serviceWindow = resolveServiceWindow(selectedEmployee, selectedYear, selectedMonth);
        const payableResult = computePayableDays({
          monthDays: calcDays,
          serviceDays: serviceWindow.serviceDays,
          lwp: Number(lwp) || 0,
          breakDays: Number(breakDays) || 0,
        });
        const payableDays = payableResult.payableDays;
        const prorationDays = payableResult.prorationDays;
        const isZeroCalcDays = calcDays <= 0 || payableDays <= 0;
        const prorate = (amount: number, isProrated: boolean) => {
          if (isZeroCalcDays) return 0;
          return isProrated ? (amount / prorationDays) * payableDays : amount;
        };

        if (isManualEdit) {
            const manualProratedBasic = roundValue(basicSalary || 0);
            const earningsTotal = (earnings || []).filter(e => e.isApplicable).reduce((sum, e) => sum + roundValue(Number(e.value) || 0), 0);
            const deductionsTotal = (deductions || []).filter(d => d.isApplicable).reduce((sum, d) => sum + roundValue(Number(d.value) || 0), 0);
            const grossVal = manualProratedBasic + earningsTotal;

            const manualEpf = (deductions || []).find(d => d.name.toLowerCase() === 'epf')?.value || 0;
            const manualAdminCharge = roundValue(Number(manualEpf) / 24);

            return {
                grossSalary: roundValue(grossVal),
                totalDeductions: roundValue(deductionsTotal),
                netSalary: roundValue(grossVal - deductionsTotal),
                payableDays,
                calculatedEarnings: (earnings || []).map(e => ({ name: e.name, value: roundValue(Number(e.value) || 0) })),
                calculatedDeductions: (deductions || []).map(d => ({ name: d.name, value: roundValue(Number(d.value) || 0) })),
                proratedBasic: manualProratedBasic,
                totalEarnings: roundValue(grossVal),
                adminCharge: manualAdminCharge,
                effectiveBaseAmount: Number(basicSalary),
                fleetBreakdown: []
            };
        }

        if (isMonthlyRent && (fleetAudit || []).length > 0) {
            let totalPayableSum = 0;
            let totalMonthlyRentSum = 0;
            let totalTdsSum = 0;
            const fleetBreakdown: any[] = [];
            const finalDeductions: { name: string, value: number }[] = [];

            (fleetAudit || []).forEach((vanAudit) => {
                const vanMaster = selectedEmployee.fleet?.find(v => v.vanNumber === vanAudit.vanNumber);
                const monthlyRent = Number(vanAudit.amount) || 0;
                const daysWorked = Number(vanAudit.daysWorked) || 0;
                const amountPayable = roundValue((monthlyRent / totalDays) * daysWorked);

                let vanTds = 0;
                if (vanMaster?.salaryStructureId) {
                    const structure = salaryStructures.find(s => s.id === vanMaster.salaryStructureId);
                    const tdsComp = structure?.deductions.find(d => d.name.toLowerCase() === 'tds');
                    if (tdsComp) {
                        vanTds = Math.round(tdsComp.calculationType === 'Percentage' ? (amountPayable * tdsComp.value / 100) : tdsComp.value);
                    }
                } else if (selectedEmployee.salaryStructureId) {
                    const structure = salaryStructures.find(s => s.id === selectedEmployee.salaryStructureId);
                    const tdsComp = structure?.deductions.find(d => d.name.toLowerCase() === 'tds');
                    if (tdsComp) {
                        vanTds = Math.round(tdsComp.calculationType === 'Percentage' ? (amountPayable * tdsComp.value / 100) : tdsComp.value);
                    }
                }
                if (!vanTds && amountPayable > 0) {
                    vanTds = Math.round(amountPayable * 0.01);
                }
                totalTdsSum += vanTds;

                totalMonthlyRentSum += monthlyRent;
                totalPayableSum += amountPayable;

                fleetBreakdown.push({
                    vanNumber: vanAudit.vanNumber,
                    routeNo: vanAudit.routeNo,
                    amount: monthlyRent,
                    daysWorked: daysWorked,
                    amountPayable: amountPayable,
                    tds: vanTds,
                    net: amountPayable - vanTds
                });
            });

            if (totalTdsSum > 0) {
                finalDeductions.push({ name: 'Fleet TDS (Section 194C - 1%)', value: totalTdsSum });
            }

            return {
                grossSalary: roundValue(totalPayableSum),
                totalDeductions: roundValue(totalTdsSum),
                netSalary: roundValue(totalPayableSum - totalTdsSum),
                payableDays: 0,
                calculatedEarnings: [],
                calculatedDeductions: finalDeductions,
                proratedBasic: roundValue(totalPayableSum),
                totalEarnings: roundValue(totalPayableSum),
                computedArrears: 0,
                adminCharge: 0,
                effectiveBaseAmount: totalMonthlyRentSum,
                fleetBreakdown
            };
        }

        let effectiveBaseAmount = Number(basicSalary) || 0;
        if (showAdjustment && incrementEligibility.isEligible && salaryAdjustment) {
            const adjAmount = Number(salaryAdjustment.amount) || 0;
            const adjPercent = Number(salaryAdjustment.percentage) || 0;
            if (salaryAdjustment.type === 'increase') {
                effectiveBaseAmount += adjAmount;
                effectiveBaseAmount += (Number(basicSalary) * adjPercent / 100);
            } else {
                effectiveBaseAmount -= adjAmount;
                effectiveBaseAmount -= (Number(basicSalary) * adjPercent / 100);
            }
        }

        let proratedBasic = selectedEmployee.calculationSource === 'Daily Wage' ? roundValue(effectiveBaseAmount * payableDays) : roundValue(prorate(effectiveBaseAmount, true));
        const payrollDate = `${watchedValues.year}-${String(watchedValues.month).padStart(2, '0')}-01`;
        const resolveCeiling = (component: any) => {
            const activeRule = (component.ceilingRules || []).find((rule: any) =>
                (!rule.fromDate || payrollDate >= rule.fromDate) && (!rule.toDate || payrollDate <= rule.toDate)
            );
            return {
                cap: Number(activeRule?.ceilingCap ?? component.ceilingCap) || 0,
                rate: Number(activeRule?.percentage ?? component.value) || 0,
            };
        };
        let calculatedEarnings: { name: string, value: number }[] = [];
        let appliedEarningsSum = 0;

        (watchedValues.earnings || []).forEach(e => {
            if (!e.isApplicable) return;
            const { cap, rate } = resolveCeiling(e);
            const rawValue = rate;
            const baseForCalc = cap > 0 ? Math.min(effectiveBaseAmount, cap) : effectiveBaseAmount;
            const amount = roundValue(prorate(e.calculationType === 'Percentage' ? (baseForCalc * rawValue / 100) : rawValue, e.isAttendanceBased));

            const nameLower = e.name.toLowerCase();
            if (!['employer epf', 'employer esi', 'basic salary'].includes(nameLower)) {
                if (amount > 0) {
                    calculatedEarnings.push({ name: e.name, value: amount });
                    appliedEarningsSum += amount;
                }
            }
        });

        let employerEpf = 0;
        const employerEpfEarning = (watchedValues.earnings || []).find(e => e.name?.toLowerCase() === 'employer epf');
        if (employerEpfEarning?.isApplicable) {
            const { cap: epfCeiling, rate: configuredEpfRate } = resolveCeiling(employerEpfEarning);
            const epfRate = configuredEpfRate || 12;
            if (epfCeiling > 0) {
                const epfBase = Math.min(proratedBasic, epfCeiling);
                employerEpf = proratedBasic > 0 ? roundValue(epfBase * (epfRate / 100)) : 0;
            } else {
                // Uncapped: calculate full percentage
                employerEpf = proratedBasic > 0 ? roundValue(proratedBasic * (epfRate / 100)) : 0;
            }
            calculatedEarnings.push({ name: 'Employer EPF', value: employerEpf });
        }

        let employerEsi = 0;
        const employerEsiEarning = (watchedValues.earnings || []).find(e => e.name?.toLowerCase() === 'employer esi');
        if (employerEsiEarning?.isApplicable) {
            const { cap: esiCeiling, rate: configuredEsiRate } = resolveCeiling(employerEsiEarning);
            const esiRate = configuredEsiRate || 4;
            if (esiCeiling > 0) {
                // If ceiling is configured, wages above ceiling are exempt from ESI
                if (proratedBasic <= esiCeiling) {
                    employerEsi = roundValue(employerEsiEarning.calculationType === 'Percentage' ? (proratedBasic * (esiRate / 100)) : esiRate);
                    calculatedEarnings.push({ name: 'Employer ESI', value: employerEsi });
                }
            } else {
                // Uncapped: calculate on full basic
                employerEsi = roundValue(employerEsiEarning.calculationType === 'Percentage' ? (proratedBasic * (esiRate / 100)) : esiRate);
                calculatedEarnings.push({ name: 'Employer ESI', value: employerEsi });
            }
        }

        // Professional Arrears Calculation
        const arrearsVal = (watchedValues as any).arrears;
        let computedArrears = 0;
        if (arrearsVal?.enabled) {
            if (arrearsVal.calcMode === 'monthly') {
                computedArrears = roundValue((Number(arrearsVal.monthlyRate) || 0) * (Number(arrearsVal.monthsCount) || 1));
            } else {
                computedArrears = roundValue(Number(arrearsVal.amount) || 0);
            }
            if (computedArrears > 0) {
                calculatedEarnings.push({
                    name: `Arrears (${arrearsVal.type || 'Salary Arrears'})`,
                    value: computedArrears,
                });
            }
        }

        const totalEarningsVal = roundValue(proratedBasic + appliedEarningsSum + employerEpf + employerEsi + computedArrears);

        let calculatedDeductions: { name: string, value: number }[] = [];
        let epfD = 0;

        (watchedValues.deductions || []).forEach(d => {
            if (!d.isApplicable) return;
            let amount = 0;
            const nameLower = d.name?.toLowerCase() || '';
            const { cap, rate } = resolveCeiling(d);
            const dVal = rate;

            if (nameLower === 'epf') {
                const epfRate = dVal || 24;
                const effectiveEpfWage = (arrearsVal?.enabled && arrearsVal?.pfApplicable)
                    ? proratedBasic + computedArrears
                    : proratedBasic;
                if (cap > 0) {
                    const epfBase = Math.min(effectiveEpfWage, cap);
                    amount = effectiveEpfWage > 0 ? roundValue(epfBase * (epfRate / 100)) : 0;
                } else {
                    // Uncapped
                    amount = effectiveEpfWage > 0 ? roundValue(effectiveEpfWage * (epfRate / 100)) : 0;
                }
            } else if (nameLower === 'esi') {
                const esiRate = dVal || 0.75;
                if (cap > 0) {
                    if (proratedBasic <= cap) {
                        amount = roundValue(d.calculationType === 'Percentage' ? (proratedBasic * (esiRate / 100)) : esiRate);
                    }
                } else {
                    amount = roundValue(d.calculationType === 'Percentage' ? (proratedBasic * (esiRate / 100)) : esiRate);
                }
            } else {
                const baseForCalc = cap > 0 ? Math.min(proratedBasic, cap) : proratedBasic;
                amount = d.calculationType === 'Percentage' ? (baseForCalc * dVal / 100) : dVal;
            }

            const rounded = roundValue(amount);
            if (rounded > 0) {
                calculatedDeductions.push({ name: d.name, value: rounded });
                if (nameLower === 'epf') epfD = rounded;
            }
        });

        const totalDeductionsVal = roundValue(calculatedDeductions.reduce((sum, d) => sum + d.value, 0));
        const netSalary = totalEarningsVal - totalDeductionsVal;
        const adminCharge = roundValue(epfD / 24);

        return { grossSalary: totalEarningsVal, totalDeductions: totalDeductionsVal, netSalary: roundValue(netSalary), payableDays, calculatedEarnings, calculatedDeductions, proratedBasic: roundValue(proratedBasic), totalEarnings: totalEarningsVal, computedArrears, adminCharge, effectiveBaseAmount, fleetBreakdown: [] };
    }, [watchedValues, selectedEmployee, isManualEdit, roundValue, salaryStructures, showAdjustment]);

    const handleEmployeeChange = React.useCallback((employeeId: string) => {
        const employee = employees?.find(e => e.id === employeeId);
        if (employee) {
            setValue('employeeId', employeeId); setValue('basicSalary', employee.amount);
            const payrollDate = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-01`;
            const assignment = [...(employee.salaryStructureAssignments || [])].sort((a, b) => b.fromDate.localeCompare(a.fromDate)).find(a => payrollDate >= a.fromDate && (!a.toDate || payrollDate <= a.toDate));
            const structure = salaryStructures.find(s => s.id === (assignment?.salaryStructureId || employee.salaryStructureId));
            const eligibility = checkEmployeeIncrementEligibility(employee, structure);

            if (!eligibility.isEligible) {
                setShowAdjustment(false);
                setValue('salaryAdjustment', { type: 'increase', percentage: 0, amount: 0 });
            } else if (eligibility.rule && eligibility.rule.value > 0) {
                setValue('salaryAdjustment.type', 'increase');
                if (eligibility.rule.type === 'Percentage') {
                    setValue('salaryAdjustment.percentage', eligibility.rule.value);
                    setValue('salaryAdjustment.amount', 0);
                } else {
                    setValue('salaryAdjustment.amount', eligibility.rule.value);
                    setValue('salaryAdjustment.percentage', 0);
                }
            }

            if (employee.calculationSource === 'Monthly Rent') {
                setValue('fleetAudit', (employee.fleet || []).map(v => ({
                    vanNumber: v.vanNumber,
                    routeNo: v.routeNo || '',
                    amount: v.amount,
                    daysWorked: totalDaysInMonth
                })));
            } else {
                setValue('fleetAudit', []);
            }

            if (structure && structure.isActive !== false) {
                setValue('earnings', (structure.earnings || []).map(e => ({ ...e, isApplicable: true })));
                setValue('deductions', (structure.deductions || []).map(d => ({ ...d, isApplicable: true })));
            } else { setValue('earnings', []); setValue('deductions', []); }
        } else { setValue('employeeId', ''); setValue('basicSalary', 0); setValue('earnings', []); setValue('deductions', []); setValue('fleetAudit', []); setShowAdjustment(false); }
    }, [employees, salaryStructures, setValue, totalDaysInMonth, selectedMonth, selectedYear]);

    const cycleEmployee = (direction: 'prev' | 'next') => {
        if (filteredEmployees.length === 0) return;
        const currentIndex = filteredEmployees.findIndex(e => e.id === selectedEmployeeId);
        let nextIndex = 0;
        if (direction === 'next') {
            nextIndex = currentIndex === filteredEmployees.length - 1 ? 0 : currentIndex + 1;
        } else {
            nextIndex = currentIndex <= 0 ? filteredEmployees.length - 1 : currentIndex - 1;
        }
        handleEmployeeChange(filteredEmployees[nextIndex].id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleSyncSavedAttendance = () => {
        if (!selectedEmployee) {
            toast({ variant: 'destructive', title: 'Select Staff', description: 'Select an employee before syncing saved attendance.' });
            return;
        }
        const savedAttendance = (salaries || []).find(record =>
            record.employeeId === selectedEmployee.id &&
            record.month === selectedMonth &&
            record.year === selectedYear &&
            Boolean(record.attendanceSavedAt)
        );
        if (!savedAttendance) {
            toast({ variant: 'destructive', title: 'No Saved Attendance', description: 'Save this employee from the Attendance Matrix or Interactive Spreadsheet first.' });
            return;
        }
        setValue('totalDays', Number(savedAttendance.totalDays) || totalDaysInMonth);
        setValue('cl', Number(savedAttendance.cl) || 0);
        setValue('ml', Number(savedAttendance.ml) || 0);
        setValue('lwp', Number(savedAttendance.lwp) || 0);
        setValue('breakDays', Number(savedAttendance.breakDays) || 0);
        toast({
            title: 'Saved Attendance Synced',
            description: `Loaded ${selectedEmployee.name}'s saved attendance for ${selectedMonth}/${selectedYear} into the salary calculator.`,
        });
    };

    const handleManualEditToggle = (checked: boolean) => {
        if (checked) {
            const totals = calculatedTotals;
            setValue('earnings', (totals.calculatedEarnings || []).map(e => ({ id: uuidv4(), name: e.name, isCustom: false, calculationType: 'Fixed' as const, value: e.value, isAttendanceBased: false, isApplicable: true })));
            setValue('deductions', (totals.calculatedDeductions || []).map(d => ({ id: uuidv4(), name: d.name, isCustom: false, calculationType: 'Fixed' as const, value: d.value, isAttendanceBased: false, isApplicable: true })));
            setValue('basicSalary', totals.proratedBasic);
        } else if (selectedEmployee) handleEmployeeChange(selectedEmployee.id);
        setIsManualEdit(checked);
    };

    const downloadSalarySlip = React.useCallback(() => {
        if (!selectedEmployee) return;
        const splitRows = (splitConfig?.enabled && splitConfig.splits.length > 0)
            ? [
                ['--- DISBURSEMENT ALLOCATION ---', '---'],
                ...splitConfig.splits.map((s, idx) => [
                    `Split #${idx + 1} (${s.recipientName || 'Beneficiary'}${s.bankName ? ` · ${s.bankName}` : ''}${s.accountNumber ? ` A/C ${s.accountNumber}` : ''})`,
                    currencyFormatter.format(s.amount)
                ])
            ]
            : [];

        const rows = [
            ['Employee', selectedEmployee.name],
            ['Designation', selectedEmployee.designation || ''],
            ['Period', `${selectedMonth}/${selectedYear}`],
            ['Payable days', String(calculatedTotals.payableDays)],
            ['Gross salary', currencyFormatter.format(calculatedTotals.totalEarnings)],
            ...calculatedTotals.calculatedEarnings.map(item => [item.name, currencyFormatter.format(item.value)]),
            ...calculatedTotals.calculatedDeductions.map(item => [`Deduction - ${item.name}`, `-${currencyFormatter.format(item.value)}`]),
            ['Net salary', currencyFormatter.format(calculatedTotals.netSalary)],
            ...splitRows,
        ];
        const schoolMetaLine = [
            schoolDetails.code ? `Code: ${schoolDetails.code}` : '',
            schoolDetails.address,
            schoolDetails.phone ? `Ph: ${schoolDetails.phone}` : '',
            schoolDetails.email,
        ].filter(Boolean).join(' · ');
        const html = `<html><head><title>Salary Slip - ${selectedEmployee.name}</title><style>body{font-family:Arial;padding:32px;color:#172033}h1{color:#102D50;margin-bottom:4px}h2{color:#b91c1c;margin:4px 0 6px}table{border-collapse:collapse;width:100%;max-width:680px;margin-top:16px}td{border-bottom:1px solid #ddd;padding:10px}td:last-child{text-align:right;font-weight:700}</style></head><body><h1>${schoolDetails.name}</h1>${schoolMetaLine ? `<p style="margin:0 0 12px;color:#475569;font-size:12px">${schoolMetaLine}</p>` : ''}<h2>Salary Slip</h2><p>${selectedEmployee.name} · ${selectedMonth}/${selectedYear}</p><table>${rows.map(([label, value]) => `<tr><td>${label}</td><td>${value}</td></tr>`).join('')}</table></body></html>`;
        const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `salary-slip-${selectedEmployee.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${selectedYear}-${String(selectedMonth).padStart(2, '0')}.html`;
        link.click();
        URL.revokeObjectURL(url);
    }, [selectedEmployee, selectedMonth, selectedYear, calculatedTotals, splitConfig, schoolDetails]);

    const handleDownloadSalaryExcel = React.useCallback(() => {
        const monthSalaries = (salaries || []).filter(
            (s) => Number(s.month) === Number(selectedMonth) && Number(s.year) === Number(selectedYear)
        );
        const exportList: Salary[] = monthSalaries.length > 0
            ? monthSalaries
            : selectedEmployee
                ? [{
                    id: `preview-${selectedEmployee.id}-${selectedYear}-${selectedMonth}`,
                    employeeId: selectedEmployee.id,
                    employeeName: selectedEmployee.name,
                    month: selectedMonth,
                    year: selectedYear,
                    baseAmount: calculatedTotals.proratedBasic,
                    basicSalary: calculatedTotals.proratedBasic,
                    grossSalary: calculatedTotals.grossSalary,
                    totalDeductions: calculatedTotals.totalDeductions,
                    netSalary: calculatedTotals.netSalary,
                    earnings: calculatedTotals.calculatedEarnings,
                    deductions: calculatedTotals.calculatedDeductions,
                    payableDays: calculatedTotals.payableDays,
                    totalDays: totalDaysInMonth,
                    lwp: Number(form.getValues('lwp') || 0),
                    paymentMode: (selectedEmployee as any).paymentMode || 'Bank Transfer',
                    status: 'draft',
                    createdAt: new Date().toISOString(),
                    remarks: 'Live Salary Desk Sheet',
                } as unknown as Salary]
                : [];

        if (!exportList.length) {
            toast({ variant: 'destructive', title: 'No Salary Data', description: 'Select an employee or save salary records for this month first.' });
            return;
        }

        const periodText = format(new Date(selectedYear, selectedMonth - 1, 1), 'MMMM yyyy');
        exportSalariesToExcel(exportList, employees || [], employeeGroups || [], {
            title: 'Salary Desk Payroll Register',
            filename: `Salary_Sheet_${selectedYear}_${String(selectedMonth).padStart(2, '0')}`,
            periodText,
            branchName: schoolDetails.name,
            branchAddress: schoolDetails.address,
            branchCode: schoolDetails.code,
            branchPhone: schoolDetails.phone,
            branchEmail: schoolDetails.email,
            statusType: monthSalaries.length > 0 ? 'All' : 'Draft',
        });
        toast({ title: 'Excel Downloaded', description: `Salary sheet (${periodText}) exported with school details.` });
    }, [salaries, selectedMonth, selectedYear, selectedEmployee, calculatedTotals, employees, employeeGroups, schoolDetails, toast]);

    const lastInitializedSalaryKeyRef = React.useRef<string>('');

    React.useEffect(() => {
        if (salaryToEditId) {
            const salary = salaries.find(s => s.id === salaryToEditId);
            if (salary) {
                lastInitializedSalaryKeyRef.current = `${salary.employeeId}|${salary.month}|${salary.year}`;
                if (salary.splitSalary) {
                    setSplitConfig(salary.splitSalary);
                } else {
                    setSplitConfig(null);
                }
                form.reset({
                    employeeId: salary.employeeId,
                    month: salary.month,
                    year: salary.year,
                    totalDays: salary.totalDays,
                    cl: salary.cl,
                    ml: salary.ml,
                    lwp: salary.lwp,
                    breakDays: salary.breakDays || 0,
                    basicSalary: salary.baseAmount,
                    earnings: salary.earnings || [],
                    deductions: salary.deductions || [],
                    description: salary.description || '',
                    showDescriptionOnSalaryBill: salary.showDescriptionOnSalaryBill || false,
                    showDescriptionOnAttendanceSheet: salary.showDescriptionOnAttendanceSheet || false,
                    salaryAdjustment: salary.salaryAdjustment || { type: 'increase', percentage: 0, amount: 0 },
                });
            }
            setSalaryToEditId(null);
        }
    }, [salaryToEditId, salaries, form, setSalaryToEditId]);

    React.useEffect(() => {
        const selectionKey = `${selectedEmployeeId || ''}|${selectedMonth || ''}|${selectedYear || ''}`;
        if (!selectedEmployeeId || !selectedMonth || !selectedYear) {
            lastInitializedSalaryKeyRef.current = '';
            setExistingSalaryInfo(null);
            return;
        }

        const existingSalary = salaries.find(s =>
            s.employeeId === selectedEmployeeId &&
            s.month === selectedMonth &&
            s.year === selectedYear
        );
        if (existingSalary) {
            setExistingSalaryInfo({ ...existingSalary, id: existingSalary.id, status: existingSalary.status });
        } else {
            setExistingSalaryInfo(null);
        }

        // Only initialize form fields when the user actually switches employee/month/year,
        // preventing background Firestore salary updates from resetting active edits at a fast pace.
        if (lastInitializedSalaryKeyRef.current === selectionKey) {
            return;
        }
        lastInitializedSalaryKeyRef.current = selectionKey;

        if (existingSalary) {
            if (existingSalary.splitSalary) {
                setSplitConfig(existingSalary.splitSalary);
            } else {
                setSplitConfig(null);
            }
            setValue('cl', existingSalary.attendanceSavedAt ? existingSalary.cl || 0 : 0);
            setValue('ml', existingSalary.attendanceSavedAt ? existingSalary.ml || 0 : 0);
            setValue('lwp', existingSalary.attendanceSavedAt ? existingSalary.lwp || 0 : 0);
            setValue('breakDays', existingSalary.attendanceSavedAt ? existingSalary.breakDays || 0 : 0);
        } else {
            setSplitConfig(null);
            setValue('cl', 0);
            setValue('ml', 0);
            setValue('lwp', 0);
            setValue('breakDays', 0);
        }
        if (selectedEmployee && !isManualEdit) {
            handleEmployeeChange(selectedEmployee.id);
        }
    }, [selectedEmployeeId, selectedMonth, selectedYear, salaries, setValue, selectedEmployee, handleEmployeeChange, isManualEdit]);

    // Attendance Matrix / Interactive Sheet deep-link handoff (one-shot per navigation key).
    const attendanceEmployeeId = searchParams?.get('attendanceEmployeeId') || '';
    const attendanceMonth = Number(searchParams?.get('month') || 0);
    const attendanceYear = Number(searchParams?.get('year') || 0);
    const consumedAttendanceHandoffRef = React.useRef<string>('');

    React.useEffect(() => {
        if (!attendanceEmployeeId || !employees?.some(employee => employee.id === attendanceEmployeeId)) return;
        if (attendanceMonth < 1 || attendanceMonth > 12 || attendanceYear < 2000) return;
        const handoffKey = `${attendanceEmployeeId}_${attendanceMonth}_${attendanceYear}`;
        if (consumedAttendanceHandoffRef.current === handoffKey) return;

        if (selectedEmployeeId !== attendanceEmployeeId || selectedMonth !== attendanceMonth || selectedYear !== attendanceYear) {
            setValue('month', attendanceMonth);
            setValue('year', attendanceYear);
            setValue('employeeId', attendanceEmployeeId);
            return;
        }

        const savedAttendance = salaries.find(record => record.employeeId === attendanceEmployeeId && record.month === attendanceMonth && record.year === attendanceYear && record.attendanceSavedAt);
        if (!savedAttendance) {
            if (employeesLoading) return;
            consumedAttendanceHandoffRef.current = handoffKey;
            toast({ variant: 'destructive', title: 'Save attendance first', description: 'Save this employee from the Attendance Matrix or Interactive Spreadsheet before sending it to salary.' });
            return;
        }
        consumedAttendanceHandoffRef.current = handoffKey;
        setValue('totalDays', Number(savedAttendance.totalDays) || new Date(attendanceYear, attendanceMonth, 0).getDate());
        setValue('cl', Number(savedAttendance.cl) || 0);
        setValue('ml', Number(savedAttendance.ml) || 0);
        setValue('lwp', Number(savedAttendance.lwp) || 0);
        setValue('breakDays', Number(savedAttendance.breakDays) || 0);
    }, [attendanceEmployeeId, attendanceMonth, attendanceYear, employees, employeesLoading, salaries, selectedEmployeeId, selectedMonth, selectedYear, setValue, toast]);

async function saveSalary(status: 'draft' | 'approved') {
    if (!user || !selectedEmployee || !firestore || !currentUserProfile) return;
    setIsProcessing(true);
    try {
        const data = form.getValues(); const totals = calculatedTotals; const branchId = currentUserProfile.branchId || user.uid;
        const isEligibleForIncrements = incrementEligibility.isEligible;
        const arrearsEnabled = Boolean(data.arrears?.enabled);
        const hasSalaryIncrement = Boolean(
            showAdjustment && isEligibleForIncrements &&
            (data.salaryAdjustment?.percentage || data.salaryAdjustment?.amount)
        );
        const payrollDate = `${data.year}-${String(data.month).padStart(2, '0')}-01`;
        const calcInputFingerprint = buildCalcInputFingerprint({
            employeeId: data.employeeId,
            month: data.month,
            year: data.year,
            amount: data.basicSalary,
            calculationSource: selectedEmployee.calculationSource,
            salaryStructureId: selectedEmployee.salaryStructureId,
            structure: selectedEmployee.salaryStructureId
              ? salaryStructures.find((structure) => structure.id === selectedEmployee.salaryStructureId) || null
              : null,
            totalDays: data.totalDays,
            cl: data.cl,
            ml: data.ml,
            lwp: data.lwp,
            breakDays: data.breakDays || 0,
            od: 0,
            hd: 0,
            payrollDate,
        });
        const serviceWindow = resolveServiceWindow(selectedEmployee, data.year, data.month);
        const updatedSalaryData: Partial<Salary> = {
            employeeId: data.employeeId, month: data.month, year: data.year, totalDays: data.totalDays,
            cl: data.cl, ml: data.ml, lwp: data.lwp, breakDays: data.breakDays || 0,
            attendanceVerificationStatus: existingSalaryInfo?.attendanceVerificationStatus,
            attendanceSavedAt: existingSalaryInfo?.attendanceSavedAt,
            calcInputFingerprint,
            exemptDays: serviceWindow.exemptDays,
            baseAmount: data.basicSalary, basicSalary: roundValue(totals.proratedBasic), grossSalary: totals.totalEarnings, netSalary: roundValue(totals.netSalary), payableDays: totals.payableDays,
            calculationRoundingDecimals: isManualEdit ? null : isRoundingOn ? 0 : 2,
            status, createdBy: existingSalaryInfo ? salaries.find(s => s.id === existingSalaryInfo.id)?.createdBy : user.uid, branchId,
            earnings: totals.calculatedEarnings as any, deductions: totals.calculatedDeductions as any,
            tdsDeduction: roundValue(
                totals.calculatedDeductions?.find(d => d.name?.toLowerCase().includes('tds'))?.value ??
                (totals.fleetBreakdown && totals.fleetBreakdown.length > 0
                    ? totals.fleetBreakdown.reduce((sum, v) => sum + (v.tds || 0), 0)
                    : 0)
            ),
            totalDeductions: roundValue(totals.totalDeductions),
            // Firestore updateDoc rejects undefined values. Store explicit defaults
            // so saving a salary without arrears (or clearing old arrears) succeeds.
            arrearsAmount: Number(totals.computedArrears) || 0,
            arrearsType: arrearsEnabled ? (data.arrears?.type || 'DA Arrears') : null,
            arrearsMonths: arrearsEnabled && data.arrears?.calcMode === 'monthly'
                ? Number(data.arrears.monthsCount) || 1
                : null,
            arrearsRemarks: arrearsEnabled ? (data.arrears?.remarks || '') : null,
            arrearsPfApplicable: arrearsEnabled ? Boolean(data.arrears?.pfApplicable) : false,
            salaryAdjustment: hasSalaryIncrement ? data.salaryAdjustment : null,
            salaryAdjustmentNewBaseAmount: hasSalaryIncrement ? roundValue(totals.effectiveBaseAmount) : null,
            fleetBreakdown: totals.fleetBreakdown,
            splitSalary: splitConfig?.enabled ? splitConfig : null,
            description: data.description || '', showDescriptionOnSalaryBill: data.showDescriptionOnSalaryBill || false,
            showDescriptionOnAttendanceSheet: data.showDescriptionOnAttendanceSheet || false,
        };

        const salaryId = existingSalaryInfo?.id || uuidv4();
        const salarySaveData = { ...updatedSalaryData, status: status === 'approved' ? 'draft' : status };
        if (existingSalaryInfo?.id) await updateDoc(doc(firestore, 'salaries', salaryId), salarySaveData);
        else await setDoc(doc(firestore, 'salaries', salaryId), { ...salarySaveData, id: salaryId });
        if (status === 'approved') await updateSalaryStatus(salaryId, 'approved');

        toast({
            title: 'Success',
            description: status === 'approved'
                ? 'Salary approved. The approved increment is now applied to the staff basic salary.'
                : 'Salary saved as a draft. The staff basic salary and increment history will update after approval.',
        });

        if (isEmployeeLocked) {
            // Keep the same employee selected and advance the payroll period.
            if (selectedMonth === 12) {
                setValue('month', 1);
                setValue('year', selectedYear + 1);
            } else {
                setValue('month', selectedMonth + 1);
            }
        } else {
            cycleEmployee('next');
        }
    } catch (e: any) { toast({ variant: 'destructive', title: 'Error', description: e.message }); } finally { setIsProcessing(false); }
}

return (
    <Form {...form}>
        <form onSubmit={(e) => { e.preventDefault(); saveSalary('draft') }} className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8 text-slate-900">
            <div className="lg:col-span-2 space-y-6">
                <Card className="rounded-3xl md:rounded-[2.5rem] border-none shadow-xl overflow-hidden text-slate-900">
                    <CardHeader className="bg-primary/5 border-b py-4 md:py-6 text-slate-900">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-slate-900">
                            <CardTitle className="text-lg md:text-xl font-black text-slate-900">Audit Configuration</CardTitle>
                            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                                {false && <GoogleSheetSalarySyncDialog
                                    onSyncSuccess={(m, y) => {
                                        setValue('month', m);
                                        setValue('year', y);
                                    }}
                                    trigger={
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-9 px-3 rounded-xl border-emerald-400/80 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 text-emerald-950 font-black text-[11px] flex items-center gap-1.5 shadow-sm"
                                        >
                                            <div className="h-4 w-4 rounded bg-emerald-600 text-white flex items-center justify-center font-bold text-[9px]">
                                                田
                                            </div>
                                            <span>Google Sheet Sync</span>
                                        </Button>
                                    }
                                />}
                                <ImportSalaryDialog
                                    buttonSize="sm"
                                    buttonVariant="outline"
                                    className="h-9 font-black text-[11px]"
                                    onImportSuccess={(m, y) => {
                                        setValue('month', m);
                                        setValue('year', y);
                                    }}
                                />
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={handleDownloadSalaryExcel}
                                    className="h-9 px-3 rounded-xl border-emerald-500/40 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-900 font-black text-[11px] flex items-center gap-1.5 shadow-sm"
                                >
                                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                                    <span>Download Excel</span>
                                </Button>
                                <ExportStaffExcelDialog />
                                <Select value={String(selectedMonth)} onValueChange={(v) => setValue('month', parseInt(v))}>
                                    <SelectTrigger className="h-9 flex-1 sm:w-32 rounded-xl bg-white border-none font-bold text-xs shadow-sm text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        {Array.from({ length: 12 }, (_, i) => (<SelectItem key={i + 1} value={String(i + 1)} className="font-bold">{format(new Date(2000, i, 1), 'MMMM')}</SelectItem>))}
                                    </SelectContent>
                                </Select>
                                <Select value={String(selectedYear)} onValueChange={(v) => setValue('year', parseInt(v))}>
                                    <SelectTrigger className="h-9 flex-1 sm:w-24 rounded-xl bg-white border-none font-bold text-xs shadow-sm text-slate-900"><SelectValue /></SelectTrigger>
                                    <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                        {Array.from({ length: Math.max(6, selectedYear - 2024 + 2) }, (_, i) => 2024 + i).map(y => <SelectItem key={y} value={String(y)} className="font-bold">{y}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-4 md:p-8 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-6 text-slate-900">
                        <div className="grid gap-2 text-slate-900"><Label className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground ml-1">Department Scope</Label>
                            <Select value={groupFilter} onValueChange={setGroupFilter}>
                                <SelectTrigger className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900">
                                    <SelectValue placeholder="All Groups" />
                                </SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                    <SelectItem value="all" className="font-bold italic text-primary">Institutional View</SelectItem>
                                    <SelectItem value="unassigned" className="font-bold">Unassigned</SelectItem>
                                    {(employeeGroups || []).sort((a, b) => (a.srNo || 0) - (b.srNo || 0)).map(g => (<SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>))}
                                </SelectContent></Select>
                        </div>
                        <div className="grid gap-2 text-slate-900">
                            <Label className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground ml-1">Contract Type</Label>
                            <Select value={contractTypeFilter} onValueChange={setContractTypeFilter}>
                                <SelectTrigger className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900"><SelectValue placeholder="All Contract Types" /></SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                    <SelectItem value="all" className="font-bold italic text-primary">All Contract Types</SelectItem>
                                    {contractTypeOptions.map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <FormField control={form.control} name="employeeId" render={({ field }) => (
                            <FormItem className="text-slate-900">
                                <div className="flex items-center justify-between gap-3 mb-1">
                                    <FormLabel className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground ml-1">Staff Member*</FormLabel>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <Lock className={cn("h-3 w-3", isEmployeeLocked ? "text-amber-600" : "text-muted-foreground")} />
                                        <Label htmlFor="lock-salary-employee" className="text-[9px] font-black uppercase tracking-wide cursor-pointer">Lock Employee</Label>
                                        <Switch id="lock-salary-employee" checked={isEmployeeLocked} onCheckedChange={setIsEmployeeLocked} disabled={!field.value} className="scale-75 origin-right" />
                                    </div>
                                </div>
                                <Input value={staffSearchQuery} onChange={(event) => setStaffSearchQuery(event.target.value)} placeholder="Search staff by name, employee code or serial..." disabled={isEmployeeLocked} className="mb-2 h-10 rounded-xl md:rounded-2xl bg-muted/50 border-none font-medium shadow-inner text-slate-900" />
                                <div className="flex gap-2">
                                    <Button type="button" variant="outline" size="icon" className="h-10 w-10 md:h-11 md:w-11 rounded-xl md:rounded-2xl border-none bg-muted/50 shadow-inner shrink-0" onClick={() => cycleEmployee('prev')} disabled={isEmployeeLocked}><ChevronLeft className="h-5 w-5" /></Button>
                                    <Select onValueChange={handleEmployeeChange} value={field.value} disabled={isEmployeeLocked}>
                                        <FormControl>
                                            <SelectTrigger className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900 flex-1">
                                                <SelectValue placeholder="Select staff" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                            {employeesLoading ? <SelectItem value="loading" disabled>Loading...</SelectItem> : searchedEmployees?.map(emp => (
                                                <SelectItem key={emp.id} value={emp.id} className="font-bold">{emp.srNo}. {emp.empCode || emp.employeeId ? `${emp.empCode || emp.employeeId} · ` : ''}{emp.name}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <Button type="button" variant="outline" size="icon" className="h-10 w-10 md:h-11 md:w-11 rounded-xl md:rounded-2xl border-none bg-muted/50 shadow-inner shrink-0" onClick={() => cycleEmployee('next')} disabled={isEmployeeLocked}><ChevronRight className="h-5 w-5" /></Button>
                                </div>
                                <div className="mt-2 flex items-center justify-between rounded-xl bg-primary/5 px-3 py-2">
                                    <div className="flex flex-col gap-1">
                                        <Label className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">Employee Code</Label>
                                        <span className="font-mono text-xs font-bold text-slate-800">{selectedEmployee?.empCode || selectedEmployee?.employeeId || 'Not set'}</span>
                                    </div>
                                    <div className="flex flex-col items-end gap-1">
                                        <Label className="text-[9px] font-black uppercase tracking-wider text-muted-foreground">Contract Type</Label>
                                        <Badge variant="outline" className="border-primary/20 bg-white font-bold text-primary">{selectedEmployee?.contractType || 'Not specified'}</Badge>
                                    </div>
                                </div>
                                <FormMessage />
                            </FormItem>
                        )} />
                    </CardContent>
                </Card>

                {selectedEmployee?.calculationSource === 'Monthly Rent' ? (
                    <Card className="rounded-3xl md:rounded-[2.5rem] border-none shadow-xl overflow-hidden text-slate-900">
                        <CardHeader className="bg-indigo-600 text-white py-4 md:py-6 flex flex-row items-center justify-between px-6 md:px-8">
                            <div>
                                <CardTitle className="text-lg md:text-xl font-black uppercase tracking-tighter">Fleet Contractor Matrix</CardTitle>
                                <CardDescription className="text-white/60 font-medium uppercase text-[8px] md:text-[10px] tracking-widest">Multi-vehicle rent calculation with Section 194C TDS (1%)</CardDescription>
                            </div>
                            <Badge variant="outline" className="text-[9px] font-black uppercase bg-white/10 text-white border-white/20">
                                1% TDS u/s 194C
                            </Badge>
                        </CardHeader>
                        <CardContent className="p-0 text-slate-900 overflow-x-auto">
                            <Table className="min-w-[700px]">
                                <TableHeader className="bg-muted/50">
                                    <TableRow className="border-none text-slate-900">
                                        <TableHead className="pl-6 md:pl-8 text-[9px] md:text-[10px] font-black uppercase py-3 md:py-4 text-slate-900">Van Identifier</TableHead>
                                        <TableHead className="text-[9px] md:text-[10px] font-black uppercase text-center text-slate-900">Route</TableHead>
                                        <TableHead className="text-[9px] md:text-[10px] font-black uppercase text-center text-slate-900">Monthly Rent</TableHead>
                                        <TableHead className="text-[9px] md:text-[10px] font-black uppercase text-center text-slate-900">Audit Days</TableHead>
                                        <TableHead className="text-center text-[9px] md:text-[10px] font-black uppercase text-slate-900">Gross Rent</TableHead>
                                        <TableHead className="text-center text-[9px] md:text-[10px] font-black uppercase text-red-600">TDS (1%)</TableHead>
                                        <TableHead className="text-right pr-6 md:pr-8 text-[9px] md:text-[10px] font-black uppercase text-emerald-600">Net Disbursable</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {fleetFields.map((field, idx) => {
                                        const monthly = Number(watchedValues.fleetAudit?.[idx]?.amount) || 0;
                                        const days = Number(watchedValues.fleetAudit?.[idx]?.daysWorked) || 0;
                                        const payable = roundValue((monthly / totalDaysInMonth) * days);
                                        const tds = Math.round(payable * 0.01);
                                        const net = payable - tds;
                                        return (
                                            <TableRow key={field.id} className="border-muted/50 hover:bg-indigo-50/20 transition-colors">
                                                <TableCell className="pl-6 md:pl-8 font-black text-[10px] md:text-xs uppercase text-indigo-700">{field.vanNumber}</TableCell>
                                                <TableCell className="text-center font-bold text-[10px] md:text-xs">{field.routeNo || '---'}</TableCell>
                                                <TableCell className="text-center font-black text-xs md:text-sm">{currencyFormatter.format(monthly)}</TableCell>
                                                <TableCell className="text-center">
                                                    <FormField control={form.control} name={`fleetAudit.${idx}.daysWorked`} render={({ field: fieldProp }) => (
                                                        <FormControl><Input type="number" {...fieldProp} className="h-8 w-14 md:w-16 mx-auto text-center rounded-lg border-none bg-indigo-100/50 font-black text-xs shadow-inner text-slate-900" /></FormControl>
                                                    )} />
                                                </TableCell>
                                                <TableCell className="text-center font-black text-xs md:text-sm text-indigo-600">{currencyFormatter.format(payable)}</TableCell>
                                                <TableCell className="text-center font-black text-xs md:text-sm text-red-600">-{currencyFormatter.format(tds)}</TableCell>
                                                <TableCell className="text-right pr-6 md:pr-8 font-black text-xs md:text-sm text-emerald-600">{currencyFormatter.format(net)}</TableCell>
                                            </TableRow>
                                        );
                                    })}
                                    <TableRow className="bg-indigo-50 font-black text-xs border-t-2 border-indigo-200">
                                        <TableCell colSpan={2} className="pl-6 md:pl-8 font-black uppercase text-indigo-950">Fleet Total ({fleetFields.length} Vans)</TableCell>
                                        <TableCell className="text-center font-black text-indigo-950">{currencyFormatter.format(fleetFields.reduce((sum, _, idx) => sum + (Number(watchedValues.fleetAudit?.[idx]?.amount) || 0), 0))}</TableCell>
                                        <TableCell className="text-center text-slate-400 font-bold">---</TableCell>
                                        <TableCell className="text-center font-black text-indigo-700">{currencyFormatter.format(calculatedTotals.grossSalary)}</TableCell>
                                        <TableCell className="text-center font-black text-red-700">-{currencyFormatter.format(calculatedTotals.totalDeductions)}</TableCell>
                                        <TableCell className="text-right pr-6 md:pr-8 font-black text-emerald-700">{currencyFormatter.format(calculatedTotals.netSalary)}</TableCell>
                                    </TableRow>
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                ) : (
                    <Card className="rounded-3xl md:rounded-[2.5rem] border-none shadow-xl overflow-hidden text-slate-900">
                        <CardHeader className="bg-primary/5 border-b py-4 md:py-6 flex flex-row items-center justify-between px-6 md:px-8 text-slate-900 flex-wrap gap-2">
                            <CardTitle className="text-lg md:text-xl font-black text-slate-900">Attendance &amp; Leave Audit</CardTitle>
                            <div className="flex items-center gap-2">
                                <Button type="button" variant="outline" size="sm" onClick={handleSyncSavedAttendance} className="h-7 md:h-8 rounded-lg md:rounded-xl font-black text-[8px] md:text-[9px] uppercase border-emerald-300 text-emerald-800 bg-emerald-50/60 hover:bg-emerald-100 shadow-sm" disabled={!selectedEmployee}>
                                    <Download className="h-3 md:h-3.5 w-3 md:w-3.5 mr-1.5" /> Sync from Attendance
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent className="p-4 md:p-8 space-y-4 text-slate-900">
                            {/* Leave Balance Info Banner */}
                            {selectedEmployee && (() => {
                                const monthlyClLimit = Number(selectedEmployee.allowedLeavesPerMonth ?? 3);
                                const annualAllowedCl = (Number(selectedEmployee.allowedCL) || 12) + (Number(selectedEmployee.carriedForwardLeaves) || 0);
                                const clTakenBeforeThisMonth = (leaveRequests || []).filter(r => {
                                    if (r.employeeId !== selectedEmployee.id || r.status !== 'Approved' || r.type !== 'CL') return false;
                                    try { const start = new Date(r.startDate); return start.getFullYear() === selectedYear && (start.getMonth() + 1) < selectedMonth; } catch (_) { return false; }
                                }).reduce((sum, r) => {
                                    let days = 1;
                                    try {
                                        if (r.leaveCount !== undefined && Number(r.leaveCount) > 0) days = Number(r.leaveCount);
                                        else if (r.daysCount !== undefined && Number(r.daysCount) > 0) days = Number(r.daysCount);
                                        else { const s = new Date(r.startDate); const e = new Date(r.endDate); days = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1); }
                                    } catch (_) { }
                                    return sum + days;
                                }, 0);
                                const annualClBalance = Math.max(0, annualAllowedCl - clTakenBeforeThisMonth);
                                const currentCl = Number(watchedValues.cl) || 0;
                                const clOverflow = Math.max(0, currentCl - Math.min(monthlyClLimit, annualClBalance));
                                const isOverLimit = clOverflow > 0 || currentCl > monthlyClLimit || currentCl > annualClBalance;
                                return (
                                    <div className={cn(
                                        "flex flex-wrap items-center gap-3 px-4 py-3 rounded-2xl text-[10px] font-bold border",
                                        isOverLimit
                                            ? "bg-red-50 border-red-200 text-red-800"
                                            : "bg-emerald-50/60 border-emerald-200 text-emerald-800"
                                    )}>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-muted-foreground font-black uppercase text-[9px]">Annual CL Balance:</span>
                                            <span className={cn("font-black text-sm", annualClBalance <= 0 ? 'text-red-600' : annualClBalance <= 3 ? 'text-amber-600' : 'text-emerald-700')}>{annualClBalance}</span>
                                            <span className="text-muted-foreground">/ {annualAllowedCl} days</span>
                                        </div>
                                        <div className="h-3 w-px bg-slate-300" />
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-muted-foreground font-black uppercase text-[9px]">Monthly Limit:</span>
                                            <span className="font-black text-sm">{monthlyClLimit} CL/mo</span>
                                        </div>
                                        <div className="h-3 w-px bg-slate-300" />
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-muted-foreground font-black uppercase text-[9px]">Prior Months Used:</span>
                                            <span className="font-black text-sm">{clTakenBeforeThisMonth}</span>
                                        </div>
                                        {isOverLimit && (
                                            <>
                                                <div className="h-3 w-px bg-red-300" />
                                                <span className="text-red-700 font-black">⚠️ {clOverflow} CL → LWP overflow</span>
                                            </>
                                        )}
                                    </div>
                                );
                            })()}
                            {/* Leave Input Fields */}
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 md:gap-6">
                                <FormField control={form.control} name="totalDays" render={({ field }) => (<FormItem><FormLabel className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground">Total Days</FormLabel><FormControl><Input type="number" {...field} className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900 text-xs md:text-sm" /></FormControl></FormItem>)} />
                                <FormField control={form.control} name="cl" render={({ field }) => {
                                    const monthlyClLimit = Number(selectedEmployee?.allowedLeavesPerMonth ?? 3);
                                    const annualAllowedCl = (Number(selectedEmployee?.allowedCL) || 12) + (Number(selectedEmployee?.carriedForwardLeaves) || 0);
                                    const clTakenBefore = (leaveRequests || []).filter(r => r.employeeId === selectedEmployee?.id && r.status === 'Approved' && r.type === 'CL' && (() => { try { const s = new Date(r.startDate); return s.getFullYear() === selectedYear && s.getMonth() + 1 < selectedMonth; } catch (_) { return false; } })()).reduce((sum, r) => { let d = 1; try { if (r.leaveCount && Number(r.leaveCount) > 0) d = Number(r.leaveCount); else if (r.daysCount && Number(r.daysCount) > 0) d = Number(r.daysCount); else { const s = new Date(r.startDate); const e = new Date(r.endDate); d = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1); } } catch (_) { } return sum + d; }, 0);
                                    const annualBalance = Math.max(0, annualAllowedCl - clTakenBefore);
                                    const effectiveCap = Math.min(monthlyClLimit, annualBalance);
                                    const isOver = Number(field.value) > effectiveCap;
                                    return (<FormItem><FormLabel className={cn("text-[8px] md:text-[10px] font-black uppercase", isOver ? 'text-red-600' : 'text-muted-foreground')}>Casual Leave {isOver ? `(Max ${effectiveCap})` : ''}</FormLabel><FormControl><Input type="number" step="0.5" {...field} className={cn("h-10 md:h-11 rounded-xl md:rounded-2xl border-none font-bold shadow-inner text-xs md:text-sm", isOver ? 'bg-red-50 text-red-700' : 'bg-muted/50 text-slate-900')} /></FormControl></FormItem>);
                                }} />
                                <FormField control={form.control} name="ml" render={({ field }) => (<FormItem><FormLabel className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground">Medical Leave</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900 text-xs md:text-sm" /></FormControl></FormItem>)} />
                                <FormField control={form.control} name="lwp" render={({ field }) => (<FormItem><FormLabel className="text-[8px] md:text-[10px] font-black uppercase text-destructive/70">LWP</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-red-50 dark:bg-red-950/20 border-none font-bold text-red-600 shadow-inner text-xs md:text-sm" /></FormControl></FormItem>)} />
                                {selectedEmployee?.contractType === '89 Days' && (
                                    <FormField control={form.control} name="breakDays" render={({ field }) => (<FormItem><FormLabel className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground">Break Days</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-muted/50 border-none font-bold shadow-inner text-slate-900 text-xs md:text-sm" /></FormControl></FormItem>)} />
                                )}
                                <div className="space-y-2"><Label className="text-[8px] md:text-[10px] font-black uppercase text-primary">Payable</Label><div className="h-10 md:h-11 flex items-center justify-center rounded-xl md:rounded-2xl bg-primary/10 text-primary font-black text-lg md:text-xl shadow-inner">{calculatedTotals.payableDays}</div></div>
                            </div>
                        </CardContent>
                    </Card>
                )}

                <Card className="rounded-3xl md:rounded-[2.5rem] border-none shadow-xl overflow-hidden text-slate-900">
                    <CardHeader className="bg-amber-50 border-b py-4 md:py-6 text-slate-900">
                        <div className='flex items-center justify-between flex-wrap gap-2'>
                            <div className="flex items-center gap-2 flex-wrap">
                                <CardTitle className="text-lg md:text-xl font-black text-amber-900 flex items-center gap-2">
                                    <TrendingUp className="h-4 w-4 md:h-5 md:w-5" />
                                    Fiscal Adjustment
                                </CardTitle>
                                {selectedEmployee && (
                                    incrementEligibility.isEligible ? (
                                        <Badge variant="outline" className="text-[10px] bg-emerald-50 text-emerald-700 border-emerald-300 font-bold gap-1">
                                            <ShieldCheck className="h-3 w-3 text-emerald-600" />
                                            Increment Eligible ({incrementEligibility.contractType})
                                        </Badge>
                                    ) : (
                                        <Badge variant="outline" className="text-[10px] bg-amber-100/80 text-amber-900 border-amber-300 font-bold gap-1">
                                            <Lock className="h-3 w-3 text-amber-700" />
                                            No Increments ({incrementEligibility.contractType})
                                        </Badge>
                                    )
                                )}
                            </div>
                            <div className="flex items-center gap-2">
                                {incrementEligibility.isEligible ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className={cn("h-7 rounded-xl font-black text-[8px] md:text-[9px] uppercase px-3", showAdjustment ? "bg-amber-500 text-white border-amber-500" : "border-amber-200 text-amber-600")}
                                        onClick={() => setShowAdjustment(!showAdjustment)}
                                    >
                                        {showAdjustment ? 'Discard' : 'Apply'}
                                    </Button>
                                ) : (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled
                                        className="h-7 rounded-xl font-black text-[8px] md:text-[9px] uppercase px-3 opacity-60 cursor-not-allowed bg-muted/40 text-muted-foreground"
                                    >
                                        <Lock className="h-3 w-3 mr-1" /> Ineligible
                                    </Button>
                                )}
                            </div>
                        </div>
                    </CardHeader>
                    {!incrementEligibility.isEligible && selectedEmployee && (
                        <CardContent className="p-4 md:p-6 bg-amber-50/30">
                            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-amber-100/60 border border-amber-200/80 text-amber-900 text-xs">
                                <Lock className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
                                <div className="space-y-0.5">
                                    <p className="font-bold">Increments Restricted by Contract Policy</p>
                                    <p className="text-[11px] text-amber-800 leading-relaxed">
                                        Staff member holds a <strong>{incrementEligibility.contractType}</strong> contract. Under the <strong>{employeeStructure?.name || 'Institutional'}</strong> salary structure, increments only apply to [<strong>{incrementEligibility.allowedContractTypes.join(', ')}</strong>].
                                    </p>
                                </div>
                            </div>
                        </CardContent>
                    )}
                    {showAdjustment && incrementEligibility.isEligible && (
                        <CardContent className="p-4 md:p-8">
                            <div className="flex flex-col gap-4 md:gap-6">
                                {incrementEligibility.rule && incrementEligibility.rule.value > 0 && (
                                    <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                                        <div className="text-xs text-emerald-800">
                                            <span className="font-bold">Structure Preset:</span> {incrementEligibility.rule.value}{incrementEligibility.rule.type === 'Percentage' ? '%' : ' ₹'} for {incrementEligibility.contractType} staff
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="secondary"
                                            className="h-7 text-[10px] font-bold bg-emerald-600 text-white hover:bg-emerald-700"
                                            onClick={() => {
                                                setValue('salaryAdjustment.type', 'increase');
                                                if (incrementEligibility.rule?.type === 'Percentage') {
                                                    setValue('salaryAdjustment.percentage', incrementEligibility.rule.value);
                                                    setValue('salaryAdjustment.amount', 0);
                                                } else if (incrementEligibility.rule?.type === 'Fixed') {
                                                    setValue('salaryAdjustment.amount', incrementEligibility.rule.value);
                                                    setValue('salaryAdjustment.percentage', 0);
                                                }
                                            }}
                                        >
                                            Auto-Apply Preset
                                        </Button>
                                    </div>
                                )}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
                                    <FormField control={form.control} name="salaryAdjustment.type" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground">Nature</FormLabel>
                                            <Select onValueChange={field.onChange} value={field.value}>
                                                <FormControl><SelectTrigger className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-white border-none shadow-sm font-bold text-xs md:text-sm text-slate-900"><SelectValue /></SelectTrigger></FormControl>
                                                <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                                    <SelectItem value="increase" className="font-bold text-green-600">Increment (+)</SelectItem>
                                                    <SelectItem value="decrease" className="font-bold text-red-600">Decrement (-)</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </FormItem>
                                    )} />
                                    <FormField control={form.control} name="salaryAdjustment.percentage" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground">Percentage (%)</FormLabel>
                                            <FormControl><Input type="number" step="0.1" {...field} className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-white border-none shadow-sm font-black text-base md:text-lg text-slate-900" /></FormControl>
                                        </FormItem>
                                    )} />
                                    <FormField control={form.control} name="salaryAdjustment.amount" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[8px] md:text-[10px] font-black uppercase text-muted-foreground">Fixed (INR)</FormLabel>
                                            <FormControl><Input type="number" {...field} className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-white border-none shadow-sm font-black text-base md:text-lg text-slate-900" /></FormControl>
                                        </FormItem>
                                    )} />
                                </div>
                                <div className="p-3 md:p-4 rounded-xl md:rounded-2xl bg-amber-900 text-white shadow-inner text-center">
                                    <Label className="text-[8px] md:text-[10px] font-black uppercase text-white/40 tracking-[0.2em]">Effective Revised Base</Label>
                                    <div className="text-xl md:text-2xl font-black tracking-tighter">{currencyFormatter.format(calculatedTotals.effectiveBaseAmount)}</div>
                                </div>
                            </div>
                        </CardContent>
                    )}
                </Card>

                {/* Professional Salary Arrears & Retrospective Wage Revision Desk */}
                <Card className="rounded-3xl md:rounded-[2.5rem] border-none shadow-xl overflow-hidden text-slate-900 bg-white">
                    <CardHeader className="bg-gradient-to-r from-amber-500/10 via-orange-500/5 to-transparent border-b py-4 md:py-6 text-slate-900">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <CardTitle className="text-lg md:text-xl font-black text-slate-900 flex items-center gap-2">
                                        <Coins className="h-5 w-5 text-amber-600" />
                                        Salary Arrears & Retrospective Revisions
                                    </CardTitle>
                                    <Badge variant="outline" className="text-[10px] font-black uppercase border-amber-300 text-amber-800 bg-amber-50">
                                        Professional Desk
                                    </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground font-semibold mt-1">
                                    Record retrospective increments, DA differences, promotion adjustments, or scale revisions with audit authority remarks.
                                </p>
                            </div>
                            <div className="flex items-center gap-3">
                                <Label htmlFor="arrears-enable-toggle" className="text-xs font-black uppercase text-amber-900 cursor-pointer">
                                    {form.watch('arrears.enabled') ? 'Arrears Active' : 'Enable Arrears'}
                                </Label>
                                <Switch
                                    id="arrears-enable-toggle"
                                    checked={form.watch('arrears.enabled') || false}
                                    onCheckedChange={(checked) => setValue('arrears.enabled', checked)}
                                />
                            </div>
                        </div>
                    </CardHeader>
                    {form.watch('arrears.enabled') && (
                        <CardContent className="p-4 md:p-8 space-y-6 animate-in slide-in-from-top-3 duration-300">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
                                <FormField control={form.control} name="arrears.type" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[9px] md:text-[10px] font-black uppercase text-muted-foreground tracking-wider">
                                            Arrears Category
                                        </FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value || 'da_arrears'}>
                                            <FormControl>
                                                <SelectTrigger className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-white border border-slate-200 shadow-sm font-bold text-xs md:text-sm text-slate-900">
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                                <SelectItem value="da_arrears" className="font-bold">Dearness Allowance (DA) Arrears</SelectItem>
                                                <SelectItem value="increment_arrears" className="font-bold">Annual Increment Difference</SelectItem>
                                                <SelectItem value="promotion_arrears" className="font-bold">Promotion / Grade Pay Arrears</SelectItem>
                                                <SelectItem value="scale_revision" className="font-bold">Pay Commission / Scale Revision</SelectItem>
                                                <SelectItem value="special_arrears" className="font-bold">Special Management Allowance</SelectItem>
                                                <SelectItem value="other" className="font-bold">Other Retrospective Adjustment</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </FormItem>
                                )} />

                                <FormField control={form.control} name="arrears.calcMode" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[9px] md:text-[10px] font-black uppercase text-muted-foreground tracking-wider">
                                            Computation Mode
                                        </FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value || 'monthly'}>
                                            <FormControl>
                                                <SelectTrigger className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-white border border-slate-200 shadow-sm font-bold text-xs md:text-sm text-slate-900">
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent className="rounded-2xl shadow-2xl text-slate-900">
                                                <SelectItem value="monthly" className="font-bold">Monthly Difference × Months</SelectItem>
                                                <SelectItem value="lumpsum" className="font-bold">Fixed Lump-Sum Amount</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </FormItem>
                                )} />

                                {form.watch('arrears.calcMode') === 'monthly' ? (
                                    <>
                                        <FormField control={form.control} name="arrears.monthlyRate" render={({ field }) => (
                                            <FormItem>
                                                <FormLabel className="text-[9px] md:text-[10px] font-black uppercase text-muted-foreground tracking-wider">
                                                    Monthly Diff (₹)
                                                </FormLabel>
                                                <FormControl>
                                                    <Input
                                                        type="number"
                                                        {...field}
                                                        placeholder="e.g. 1500"
                                                        className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-white border border-slate-200 shadow-sm font-black text-base md:text-lg text-slate-900"
                                                    />
                                                </FormControl>
                                            </FormItem>
                                        )} />
                                    </>
                                ) : (
                                    <FormField control={form.control} name="arrears.amount" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[9px] md:text-[10px] font-black uppercase text-muted-foreground tracking-wider">
                                                Lump Sum Total (₹)
                                            </FormLabel>
                                            <FormControl>
                                                <Input
                                                    type="number"
                                                    {...field}
                                                    placeholder="e.g. 5000"
                                                    className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-white border border-slate-200 shadow-sm font-black text-base md:text-lg text-slate-900"
                                                />
                                            </FormControl>
                                        </FormItem>
                                    )} />
                                )}
                            </div>

                            {form.watch('arrears.calcMode') === 'monthly' && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
                                    <FormField control={form.control} name="arrears.monthsCount" render={({ field }) => (
                                        <FormItem>
                                            <FormLabel className="text-[9px] md:text-[10px] font-black uppercase text-muted-foreground tracking-wider">
                                                Number of Retrospective Months
                                            </FormLabel>
                                            <FormControl>
                                                <Input
                                                    type="number"
                                                    min="1"
                                                    max="48"
                                                    {...field}
                                                    placeholder="e.g. 3"
                                                    className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-white border border-slate-200 shadow-sm font-black text-base md:text-lg text-slate-900"
                                                />
                                            </FormControl>
                                        </FormItem>
                                    )} />

                                    <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 self-end">
                                        <Switch
                                            id="arrears-pf-toggle"
                                            checked={form.watch('arrears.pfApplicable') || false}
                                            onCheckedChange={(c) => setValue('arrears.pfApplicable', c)}
                                        />
                                        <div>
                                            <Label htmlFor="arrears-pf-toggle" className="text-xs font-bold text-slate-800 cursor-pointer">
                                                Statutory EPF Applicability
                                            </Label>
                                            <p className="text-[10px] text-muted-foreground">
                                                Include arrears earnings in statutory Provident Fund calculation base.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <FormField control={form.control} name="arrears.remarks" render={({ field }) => (
                                <FormItem>
                                    <FormLabel className="text-[9px] md:text-[10px] font-black uppercase text-muted-foreground tracking-wider">
                                        Sanction Order / Resolution Reference (Audit Note)
                                    </FormLabel>
                                    <FormControl>
                                        <Input
                                            {...field}
                                            placeholder="e.g. SGPC Trust Res. No. 42/2026, 6th CPC DA difference from Aug-2026 to Oct-2026"
                                            className="h-10 md:h-11 rounded-xl md:rounded-2xl bg-white border border-slate-200 shadow-sm font-medium text-xs md:text-sm text-slate-900"
                                        />
                                    </FormControl>
                                </FormItem>
                            )} />

                            {(calculatedTotals.computedArrears || 0) > 0 && (
                                <div className="p-3.5 md:p-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg flex items-center justify-between">
                                    <div>
                                        <div className="text-[10px] font-black uppercase tracking-widest text-white/80">
                                            Computed Arrears Addition
                                        </div>
                                        <div className="text-xs font-semibold text-white/90">
                                            Added directly to Gross Earnings &amp; Net Pay in live payroll matrix
                                        </div>
                                    </div>
                                    <div className="text-xl md:text-2xl font-black tracking-tight">
                                        +{currencyFormatter.format(calculatedTotals.computedArrears || 0)}
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    )}
                </Card>
            </div>

            <div className="lg:col-span-1 text-slate-900">
                <Card className={cn("border-none shadow-2xl overflow-hidden lg:sticky lg:top-24 transition-all duration-300", boxSize === 'compact' ? "rounded-2xl" : boxSize === 'spacious' ? "rounded-[3.5rem]" : boxSize === 'large' ? "rounded-[4rem]" : "rounded-3xl md:rounded-[3rem]")}>
                    <CardHeader className={cn("bg-primary text-white transition-all", boxSize === 'compact' ? "py-3 px-4" : boxSize === 'spacious' ? "py-5 md:py-7 px-6 md:px-10" : boxSize === 'large' ? "py-6 md:py-8 px-8 md:px-12" : "py-4 md:py-6 px-4 md:px-8")}>
                        <div className="flex items-center justify-between mb-3">
                            <div>
                                <CardTitle className={cn("font-black uppercase tracking-tighter", boxSize === 'compact' ? "text-base" : boxSize === 'spacious' ? "text-xl md:text-2xl" : boxSize === 'large' ? "text-2xl md:text-3xl" : "text-lg md:text-xl")}>Calculation Slip</CardTitle>
                                <span className="text-[8px] md:text-[9px] font-bold opacity-75 uppercase tracking-widest">Live Payroll Matrix</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Select value={boxSize} onValueChange={(v: any) => setBoxSize(v)}>
                                    <SelectTrigger className="h-7 w-24 bg-white/10 hover:bg-white/20 border-none text-[8px] md:text-[9px] font-black uppercase text-white rounded-lg shadow-inner">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="rounded-xl shadow-2xl">
                                        <SelectItem value="compact" className="text-xs font-bold">Compact (75%)</SelectItem>
                                        <SelectItem value="standard" className="text-xs font-bold">Standard (100%)</SelectItem>
                                        <SelectItem value="spacious" className="text-xs font-bold">Spacious (125%)</SelectItem>
                                        <SelectItem value="large" className="text-xs font-bold">Large (150%)</SelectItem>
                                    </SelectContent>
                                </Select>
                                <div className="h-7 w-7 md:h-8 md:w-8 rounded-lg bg-white/10 flex items-center justify-center"><Calculator className="h-3.5 w-3.5 md:h-4 md:w-4" /></div>
                            </div>
                        </div>
                        <div className="flex items-center justify-between bg-black/10 rounded-xl md:rounded-2xl p-2 md:p-2.5 border border-white/10">
                            <div className='flex items-center gap-2'>
                                <Switch id="man-edit" checked={isManualEdit} onCheckedChange={handleManualEditToggle} className="data-[state=checked]:bg-amber-500 scale-75 md:scale-90" />
                                <Label htmlFor="man-edit" className="text-[8px] md:text-[9px] font-black uppercase tracking-widest cursor-pointer text-white">Manual</Label>
                            </div>
                            <div className='flex items-center gap-2'>
                                <Switch id="round" checked={isRoundingOn} onCheckedChange={setIsRoundingOn} className="data-[state=checked]:bg-amber-500 scale-75 md:scale-90" />
                                <Label htmlFor="round" className="text-[8px] md:text-[9px] font-black uppercase tracking-widest cursor-pointer text-white">Round</Label>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className={cn("transition-all", boxSize === 'compact' ? "p-3 space-y-3" : boxSize === 'spacious' ? "p-6 md:p-10 space-y-5 md:space-y-7" : boxSize === 'large' ? "p-8 md:p-12 space-y-6 md:space-y-8" : "p-4 md:p-8 space-y-4 md:space-y-6")}>
                        <div className={cn(boxSize === 'compact' ? "space-y-2" : "space-y-3 md:space-y-4")}>
                            <div className="flex items-center justify-between text-[10px] font-black uppercase text-muted-foreground tracking-widest px-1">
                                <span>Component</span>
                                <span>Amount</span>
                            </div>
                            <Separator />

                            <div className="flex justify-between items-center group gap-4">
                                <span className="text-xs md:text-sm font-bold text-slate-600 truncate">Prorated Salary</span>
                                <FormField control={form.control} name="basicSalary" render={({ field }) => (
                                    <FormControl>
                                        <Input
                                            type="number"
                                            {...field}
                                            className={cn(
                                                "h-8 md:h-9 w-24 md:w-32 text-right font-black rounded-lg md:rounded-xl border-none shadow-inner transition-all text-slate-900 text-xs md:text-sm",
                                                isManualEdit ? "bg-amber-50 ring-2 ring-amber-200" : "bg-muted/50 opacity-70"
                                            )}
                                            readOnly={!isManualEdit}
                                        />
                                    </FormControl>
                                )} />
                            </div>

                            {isManualEdit ? (
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-[10px] font-black uppercase text-primary">Earnings</Label>
                                            <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[8px] md:text-[9px] font-black uppercase" onClick={() => earningsAppend({ id: uuidv4(), name: '', isCustom: true, calculationType: 'Fixed', value: 0, isAttendanceBased: false, isApplicable: true })}>
                                                <PlusCircle className="h-3 w-3 mr-1" /> Add
                                            </Button>
                                        </div>
                                        <div className="space-y-2">
                                            {earningsFields.map((field, idx) => (
                                                <div key={field.id} className="flex items-center gap-2 group/row">
                                                    <FormField control={form.control} name={`earnings.${idx}.name`} render={({ field: f }) => (<FormControl><Input {...f} readOnly={!field.isCustom} className="h-8 flex-1 text-[10px] md:text-xs font-bold border-none bg-muted/30 rounded-lg shadow-inner text-slate-900" /></FormControl>)} />
                                                    <FormField control={form.control} name={`earnings.${idx}.value`} render={({ field: f }) => (<FormControl><Input type="number" {...f} className="h-8 w-16 md:w-20 text-right font-black text-[10px] md:text-xs border-none bg-amber-50 ring-1 ring-amber-100 rounded-lg shadow-inner text-slate-900" /></FormControl>)} />
                                                    {field.isCustom && <Button type="button" variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover/row:opacity-100 transition-opacity" onClick={() => earningsRemove(idx)}><Trash2 className="h-3 w-3 text-destructive" /></Button>}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-[10px] font-black uppercase text-destructive">Deductions</Label>
                                            <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[8px] md:text-[9px] font-black uppercase" onClick={() => deductionsAppend({ id: uuidv4(), name: '', isCustom: true, calculationType: 'Fixed', value: 0, isAttendanceBased: false, isApplicable: true })}>
                                                <PlusCircle className="h-3 w-3 mr-1" /> Add
                                            </Button>
                                        </div>
                                        <div className="space-y-2">
                                            {deductionsFields.map((field, idx) => (
                                                <div key={field.id} className="flex items-center gap-2 group/row">
                                                    <FormField control={form.control} name={`deductions.${idx}.name`} render={({ field: f }) => (<FormControl><Input {...f} className="h-8 flex-1 text-[10px] md:text-xs font-bold border-none bg-muted/30 rounded-lg shadow-inner text-slate-900" /></FormControl>)} />
                                                    <FormField control={form.control} name={`deductions.${idx}.value`} render={({ field: f }) => (<FormControl><Input type="number" {...f} className="h-8 w-16 md:w-20 text-right font-black text-[10px] md:text-xs border-none bg-red-50 ring-1 ring-red-100 rounded-lg shadow-inner text-destructive" /></FormControl>)} />
                                                    {field.isCustom && <Button type="button" variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover/row:opacity-100 transition-opacity" onClick={() => deductionsRemove(idx)}><Trash2 className="h-3 w-3 text-destructive" /></Button>}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-2 md:space-y-3">
                                    {calculatedTotals.calculatedEarnings.filter(e => e.name.toLowerCase() !== 'basic salary').map((e, i) => (
                                        <div key={i} className="flex justify-between text-[10px] md:text-sm font-medium text-slate-600 px-1 animate-in slide-in-from-right-2 duration-300">
                                            <span className="truncate">{e.name}</span>
                                            <span>{currencyFormatter.format(e.value)}</span>
                                        </div>
                                    ))}
                                    <div className="flex justify-between font-black text-sm md:text-base text-green-600 pt-2 border-t px-1">
                                        <span>Gross Salary</span>
                                        <span>{currencyFormatter.format(calculatedTotals.totalEarnings)}</span>
                                    </div>
                                    {calculatedTotals.calculatedDeductions.map((d, i) => (
                                        <div key={i} className="flex justify-between text-[10px] md:text-sm font-bold text-destructive/70 px-1 italic">
                                            <span className="truncate">{d.name}</span>
                                            <span>-{currencyFormatter.format(d.value)}</span>
                                        </div>
                                    ))}
                                    <div className="flex justify-between font-black text-[10px] md:text-xs text-destructive pt-1 px-1">
                                        <span>Total Deductions</span>
                                        <span>-{currencyFormatter.format(calculatedTotals.totalDeductions)}</span>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="rounded-2xl md:rounded-[2rem] bg-primary/5 p-4 md:p-6 border-2 border-primary/10 shadow-inner">
                            <div className="flex justify-between items-center mb-1">
                                <span className="text-[9px] md:text-[10px] font-black uppercase tracking-[0.2em] text-primary/60">Net Disbursable</span>
                                <Badge variant="secondary" className="text-[7px] md:text-[9px] font-black uppercase h-3.5 md:h-4 bg-primary text-white border-none shadow-md">Net Pay</Badge>
                            </div>
                            <div className="text-2xl md:text-4xl font-black tracking-tighter text-primary tabular-nums">{currencyFormatter.format(calculatedTotals.netSalary)}</div>
                        </div>
                    </CardContent>
                    <CardFooter className="p-4 md:p-8 bg-muted/20 border-t flex flex-col gap-4">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setIsSplitDialogOpen(true)}
                            disabled={!selectedEmployee}
                            className={cn(
                                "w-full h-10 rounded-xl font-black border-purple-500/30 text-purple-700 bg-purple-50/50 hover:bg-purple-100/70 transition-all",
                                splitConfig?.enabled && "border-purple-600 bg-purple-100 text-purple-900 shadow-sm"
                            )}
                        >
                            <GitFork className="mr-2 h-4 w-4 text-purple-600" />
                            {splitConfig?.enabled
                                ? `Split Salary Active (${splitConfig.splits.length} Accounts: ${currencyFormatter.format(splitConfig.totalSplitAmount)})`
                                : 'Split Salary (Excel-Free Multi-Account)'}
                        </Button>
                        <Button type="button" variant="outline" onClick={downloadSalarySlip} disabled={!selectedEmployee} className="w-full h-10 rounded-xl font-black border-primary/30 text-primary">
                            <Download className="mr-2 h-4 w-4" /> Download Salary Slip
                        </Button>
                        <Button type="button" variant="outline" onClick={handleDownloadSalaryExcel} className="w-full h-10 rounded-xl font-black border-emerald-600/35 bg-emerald-50/50 text-emerald-800 hover:bg-emerald-100/80">
                            <FileSpreadsheet className="mr-2 h-4 w-4 text-emerald-700" /> Download Salary Excel (.xlsx)
                        </Button>
                        <div className="flex gap-3 w-full">
                            {isAdmin ? (
                                <Button type="button" onClick={() => saveSalary('approved')} disabled={isProcessing || !selectedEmployee} className="flex-1 h-10 md:h-12 rounded-xl md:rounded-2xl font-black text-sm md:text-base shadow-xl active:scale-95 transition-all bg-primary text-white">
                                    {isProcessing ? <Loader2 className="animate-spin h-5 w-5" /> : <ShieldCheck className="h-4 w-4 md:h-5 md:w-5 mr-2" />}
                                    Approve Audit
                                </Button>
                            ) : (
                                <Button type="button" onClick={() => saveSalary('draft')} disabled={isProcessing || !selectedEmployee} className="flex-1 h-10 md:h-12 rounded-xl md:rounded-2xl font-black text-sm md:text-base shadow-xl active:scale-95 transition-all bg-primary text-white">
                                    {isProcessing ? <Loader2 className="animate-spin h-5 w-5" /> : <Save className="mr-2 h-4 w-4 md:h-5 md:w-5" />}
                                    Save Draft
                                </Button>
                            )}
                        </div>
                    </CardFooter>
                </Card>
            </div>

            {selectedEmployee && (
                <SplitSalaryDialog
                    open={isSplitDialogOpen}
                    onOpenChange={setIsSplitDialogOpen}
                    netSalary={calculatedTotals.netSalary}
                    employeeName={selectedEmployee.name}
                    defaultBank={{
                        bankName: selectedEmployee.bankName,
                        accountNumber: (selectedEmployee as any).bankAccountNumber || selectedEmployee.accountNumber || '',
                        ifsc: selectedEmployee.ifscCode,
                    }}
                    currentSplitConfig={splitConfig}
                    onSave={(newConfig) => {
                        setSplitConfig(newConfig);
                        toast({
                            title: newConfig.enabled ? 'Split Salary Configured' : 'Split Salary Disabled',
                            description: newConfig.enabled
                                ? `Net salary allocated across ${newConfig.splits.length} split accounts.`
                                : 'Single primary bank account will receive standard net salary.',
                        });
                    }}
                />
            )}
        </form>
    </Form>
);
}
