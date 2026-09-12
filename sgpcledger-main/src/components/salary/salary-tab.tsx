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
  Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { Salary, Employee, SalaryStructure, EarningComponent, DeductionComponent } from '@/lib/types';
import { Loader2, AlertCircle, Trash2, PlusCircle, Calculator, Save, ShieldCheck, X, RefreshCw, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { useData } from '@/context/data-context';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';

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
});

const deductionComponentSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  isCustom: z.boolean(),
  calculationType: z.enum(['Fixed', 'Percentage']),
  value: z.coerce.number().default(0),
  isAttendanceBased: z.boolean().default(false),
  isApplicable: z.boolean().default(true),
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
  description: z.string().optional(),
  showDescriptionOnSalaryBill: z.boolean().default(false).optional(),
  showDescriptionOnAttendanceSheet: z.boolean().default(false).optional(),
  salaryAdjustment: z.object({
    type: z.enum(['increase', 'decrease']).default('increase'),
    percentage: z.coerce.number().min(0).max(100).default(0),
  }).optional(),
});

type SalaryFormValues = z.infer<typeof salaryFormSchema>;

export default function SalaryTab({ salaryToEditId, setSalaryToEditId }: { salaryToEditId: string | null, setSalaryToEditId: (id: string | null) => void }) {
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { employees, salaries, isLoading: employeesLoading, salaryStructures, employeeGroups, updateSalaryStatus, currentUserProfile, currentUserRole, leaveRequests } = useData();
  const [isProcessing, setIsProcessing] = React.useState(false);
  const [isManualEdit, setIsManualEdit] = React.useState(false);
  const [isRoundingOn, setIsRoundingOn] = React.useState(true);
  const [existingSalaryInfo, setExistingSalaryInfo] = React.useState<{id: string, status: string} | null>(null);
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
      description: '',
      showDescriptionOnSalaryBill: false,
      showDescriptionOnAttendanceSheet: false,
      salaryAdjustment: { type: 'increase', percentage: 0 },
    },
  });

  const { watch, setValue, reset, control } = form;
  const watchedValues = watch();
  const selectedEmployeeId = watchedValues.employeeId;
  const selectedMonth = watchedValues.month;
  const selectedYear = watchedValues.year;
  const [groupFilter, setGroupFilter] = React.useState('all');

  const totalDaysInMonth = React.useMemo(() => {
    if (selectedMonth && selectedYear) {
      return new Date(selectedYear, selectedMonth, 0).getDate();
    }
    return 30;
  }, [selectedMonth, selectedYear]);

  React.useEffect(() => {
    if (selectedMonth && selectedYear) {
      const days = new Date(selectedYear, selectedMonth, 0).getDate();
      setValue('totalDays', days);
    }
  }, [selectedMonth, selectedYear, setValue]);
  
  const { fields: earningsFields, append: earningsAppend, remove: earningsRemove } = useFieldArray({ control: form.control, name: "earnings" });
  const { fields: deductionsFields, append: deductionsAppend, remove: deductionsRemove } = useFieldArray({ control: form.control, name: "deductions" });

  const filteredEmployees = React.useMemo(() => {
    if (!employees) return [];
    let filtered = employees;
    if (groupFilter === 'unassigned') {
        filtered = employees.filter(emp => !emp.groupId);
    } else if (groupFilter !== 'all') {
        filtered = employees.filter(emp => emp.groupId === groupFilter);
    }
    return [...filtered].sort((a,b) => (a.srNo || 9999) - (b.srNo || 9999));
  }, [employees, groupFilter]);

  const selectedEmployee = React.useMemo(() => employees?.find(e => e.id === selectedEmployeeId), [employees, selectedEmployeeId]);
  
  const roundValue = React.useCallback((num: number) => {
    if (isNaN(num)) return 0;
    return isRoundingOn ? Math.round(num) : Number(num.toFixed(2));
  }, [isRoundingOn]);

  const calculatedTotals = React.useMemo(() => {
    const { totalDays, lwp, breakDays, basicSalary, earnings, deductions, salaryAdjustment } = watchedValues;
    if (!selectedEmployee || basicSalary === undefined) {
      return { 
        grossSalary: 0, totalDeductions: 0, netSalary: 0, payableDays: 0, 
        calculatedEarnings: [], calculatedDeductions: [], proratedBasic: 0, 
        totalEarnings: 0, adminCharge: 0,
        hra: 0, da: 0, medicalAllowance: 0, otherAllowances: 0,
        employerEpf: 0, employerEsi: 0, epfDeduction: 0, esiDeduction: 0,
        tdsDeduction: 0, professionalTax: 0, recovery: 0, advance: 0, otherDeductions: 0
      };
    }

    const payableDays = (Number(totalDays) || 0) - (Number(lwp) || 0) - (selectedEmployee.contractType === '89 Days' ? (Number(breakDays) || 0) : 0);
    const prorate = (amount: number, isProrated: boolean) => isProrated && totalDays > 0 ? (amount / totalDays) * payableDays : amount;

    if (isManualEdit) {
        const manualProratedBasic = roundValue(basicSalary || 0);
        const earningsTotal = (earnings || []).filter(e => e.isApplicable).reduce((sum, e) => sum + roundValue(Number(e.value) || 0), 0);
        const deductionsTotal = (deductions || []).filter(d => d.isApplicable).reduce((sum, d) => sum + roundValue(Number(d.value) || 0), 0);
        
        const epfDed = Number((deductions || []).find(d => d.name.toLowerCase() === 'epf')?.value) || 0;
        const adminCharge = roundValue(epfDed / 24);
        const grossVal = manualProratedBasic + earningsTotal;

        const getManVal = (name: string, list: any[]) => roundValue(Number(list.find(x => x.name.toLowerCase() === name.toLowerCase())?.value) || 0);

        return {
            grossSalary: roundValue(grossVal), totalDeductions: roundValue(deductionsTotal), netSalary: roundValue(grossVal - deductionsTotal),
            payableDays, calculatedEarnings: (earnings || []).map(e => ({ name: e.name, value: roundValue(Number(e.value) || 0) })),
            calculatedDeductions: (deductions || []).map(d => ({ name: d.name, value: roundValue(Number(d.value) || 0) })),
            proratedBasic: manualProratedBasic, totalEarnings: roundValue(grossVal), adminCharge,
            hra: getManVal('hra', earnings), da: getManVal('da', earnings), medicalAllowance: getManVal('medical allowance', earnings),
            otherAllowances: (earnings || []).filter(e => !['hra', 'da', 'medical allowance', 'employer epf', 'employer esi', 'basic salary'].includes(e.name.toLowerCase())).reduce((sum, e) => sum + roundValue(Number(e.value) || 0), 0),
            employerEpf: getManVal('employer epf', earnings), employerEsi: getManVal('employer esi', earnings),
            epfDeduction: getManVal('epf', deductions), esiDeduction: getManVal('esi', deductions),
            tdsDeduction: getManVal('tds', deductions), professionalTax: getManVal('professional tax', deductions),
            recovery: getManVal('recovery', deductions), advance: getManVal('advance', deductions),
            otherDeductions: (deductions || []).filter(d => !['epf', 'esi', 'tds', 'professional tax', 'recovery', 'advance'].includes(d.name.toLowerCase())).reduce((sum, d) => sum + roundValue(Number(d.value) || 0), 0)
        };
    }

    let effectiveBaseAmount = Number(basicSalary) || 0;
    if (salaryAdjustment && salaryAdjustment.percentage > 0) {
        const multiplier = salaryAdjustment.type === 'increase' ? 1 + (salaryAdjustment.percentage / 100) : 1 - (salaryAdjustment.percentage / 100);
        effectiveBaseAmount = effectiveBaseAmount * multiplier;
    }

    let proratedBasic = 0;
    if (selectedEmployee.calculationSource === 'Daily Wage') {
        proratedBasic = roundValue(effectiveBaseAmount * payableDays);
    } else {
        proratedBasic = roundValue(prorate(effectiveBaseAmount, true));
    }
    
    let calculatedEarnings: {name: string, value: number}[] = [];
    let appliedEarningsSum = 0;
    let hra = 0, da = 0, med = 0, otherAll = 0;

    (earnings || []).forEach(e => {
        if (!e.isApplicable) return;
        const rawValue = Number(e.value) || 0;
        const amount = roundValue(prorate(e.calculationType === 'Percentage' ? (effectiveBaseAmount * rawValue / 100) : rawValue, e.isAttendanceBased));
        
        const nameLower = e.name.toLowerCase();
        if (!['employer epf', 'employer esi', 'basic salary'].includes(nameLower)) {
            if (amount > 0) {
                calculatedEarnings.push({ name: e.name, value: amount });
                appliedEarningsSum += amount;
                if (nameLower === 'hra') hra = amount;
                else if (nameLower === 'da') da = amount;
                else if (nameLower === 'medical allowance') med = amount;
                else otherAll += amount;
            }
        }
    });

    let employerEpf = 0;
    const employerEpfEarning = (earnings || []).find(e => e.name.toLowerCase() === 'employer epf');
    if (employerEpfEarning?.isApplicable) {
        const epfBase = Math.min(proratedBasic, 15000);
        const epfVal = Number(employerEpfEarning.value) || 12;
        employerEpf = proratedBasic > 0 ? (proratedBasic >= 15000 ? 1800 : roundValue(epfBase * (epfVal / 100))) : 0;
        calculatedEarnings.push({ name: 'Employer EPF', value: employerEpf });
    }
    
    let employerEsi = 0;
    const employerEsiEarning = (earnings || []).find(e => e.name.toLowerCase() === 'employer esi');
    if (employerEsiEarning?.isApplicable && proratedBasic <= 21000) {
      const esiVal = Number(employerEsiEarning.value) || 3.25;
      employerEsi = roundValue(employerEsiEarning.calculationType === 'Percentage' ? (proratedBasic * (esiVal / 100)) : esiVal);
      calculatedEarnings.push({ name: 'Employer ESI', value: employerEsi });
    }

    const totalEarningsVal = roundValue(proratedBasic + appliedEarningsSum + employerEpf + employerEsi);

    let calculatedDeductions: {name: string, value: number}[] = [];
    let epfD = 0, esiD = 0, tdsD = 0, profTax = 0, recov = 0, adv = 0, otherD = 0;

    (deductions || []).forEach(d => {
        if (!d.isApplicable) return;
        let amount = 0;
        const nameLower = d.name.toLowerCase();
        const dVal = Number(d.value) || 0;

        if (nameLower === 'epf') {
            amount = employerEpf > 0 ? roundValue(employerEpf * 2) : (proratedBasic > 0 ? (proratedBasic >= 15000 ? 3600 : roundValue(Math.min(proratedBasic, 15000) * 0.24)) : 0);
        } else if (nameLower === 'esi') {
            if (proratedBasic <= 21000) {
                amount = roundValue(proratedBasic * 0.04);
            }
        } else {
            amount = d.calculationType === 'Percentage' ? (proratedBasic * dVal / 100) : dVal;
        }
        
        const rounded = roundValue(amount);
        if (rounded > 0) {
            calculatedDeductions.push({ name: d.name, value: rounded });
            if (nameLower === 'epf') epfD = rounded;
            else if (nameLower === 'esi') esiD = rounded;
            else if (nameLower === 'tds') tdsD = rounded;
            else if (nameLower === 'professional tax') profTax = rounded;
            else if (nameLower === 'recovery') recov = rounded;
            else if (nameLower === 'advance') adv = rounded;
            else otherD += rounded;
        }
    });

    const totalDeductionsVal = roundValue(calculatedDeductions.reduce((sum, d) => sum + d.value, 0));
    const netSalary = totalEarningsVal - totalDeductionsVal;
    const adminCharge = roundValue(epfD / 24);

    return { 
        grossSalary: totalEarningsVal, totalDeductions: totalDeductionsVal, netSalary: roundValue(netSalary), 
        payableDays, calculatedEarnings, calculatedDeductions, proratedBasic: roundValue(proratedBasic), totalEarnings: totalEarningsVal,
        adminCharge, hra, da, medicalAllowance: med, otherAllowances: otherAll, 
        employerEpf, employerEsi, epfDeduction: epfD, esiDeduction: esiD,
        tdsDeduction: tdsD, professionalTax: profTax, recovery: recov, advance: adv, otherDeductions: otherD
    };
  }, [watchedValues, selectedEmployee, isManualEdit, roundValue, salaryStructures]);

  const handleEmployeeChange = React.useCallback((employeeId: string) => {
    const employee = employees?.find(e => e.id === employeeId);
    if (employee) {
        setValue('employeeId', employeeId);
        setValue('basicSalary', employee.amount);

        // Auto-calculate approved leaves for the selected month/year
        const empLeaves = (leaveRequests || []).filter(r => {
            if (r.employeeId !== employeeId || r.status !== 'Approved') return false;
            try {
                const start = new Date(r.startDate);
                return start.getMonth() + 1 === selectedMonth && start.getFullYear() === selectedYear;
            } catch (_) {
                return false;
            }
        });

        let autoCl = 0;
        let autoMl = 0;
        let autoLwp = 0;
        empLeaves.forEach(r => {
            let days = 1;
            try {
                if (r.leaveCount !== undefined && Number(r.leaveCount) > 0) {
                    days = Number(r.leaveCount);
                } else if (r.daysCount !== undefined && Number(r.daysCount) > 0) {
                    days = Number(r.daysCount);
                } else {
                    const s = new Date(r.startDate);
                    const e = new Date(r.endDate);
                    days = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
                }
            } catch (_) {}
            if (r.type === 'CL') autoCl += days;
            else if (r.type === 'ML') autoMl += days;
            else if (r.type === 'LWP') autoLwp += days;
        });

        setValue('cl', autoCl);
        setValue('ml', autoMl);
        setValue('lwp', autoLwp);

        const structure = salaryStructures.find(s => s.id === employee.salaryStructureId);
        if (structure && structure.isActive !== false) {
            setValue('earnings', (structure.earnings || []).map(e => ({...e, isApplicable: true})));
            setValue('deductions', (structure.deductions || []).map(d => ({...d, isApplicable: true})));
        } else {
            setValue('earnings', []);
            setValue('deductions', []);
        }
    } else {
        setValue('employeeId', '');
        setValue('basicSalary', 0);
        setValue('earnings', []);
        setValue('deductions', []);
    }
  }, [employees, salaryStructures, setValue, leaveRequests, selectedMonth, selectedYear]);

  const handleSyncLeavesFromHub = () => {
    if (!selectedEmployee) return;
    const empLeaves = (leaveRequests || []).filter(r => {
        if (r.employeeId !== selectedEmployee.id || r.status !== 'Approved') return false;
        try {
            const start = new Date(r.startDate);
            return start.getMonth() + 1 === selectedMonth && start.getFullYear() === selectedYear;
        } catch (_) {
            return false;
        }
    });

    let cl = 0;
    let ml = 0;
    let lwp = 0;
    empLeaves.forEach(r => {
        let days = 1;
        try {
            if (r.leaveCount !== undefined && Number(r.leaveCount) > 0) {
                days = Number(r.leaveCount);
            } else if (r.daysCount !== undefined && Number(r.daysCount) > 0) {
                days = Number(r.daysCount);
            } else {
                const s = new Date(r.startDate);
                const e = new Date(r.endDate);
                days = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
            }
        } catch (_) {}
        if (r.type === 'CL') cl += days;
        else if (r.type === 'ML') ml += days;
        else if (r.type === 'LWP') lwp += days;
    });

    setValue('cl', cl);
    setValue('ml', ml);
    setValue('lwp', lwp);

    toast({
        title: "Leave Hub Synced! 📅",
        description: `Imported for ${selectedEmployee.name}: ${cl} CL, ${ml} ML, ${lwp} LWP for ${format(new Date(selectedYear, selectedMonth - 1), 'MMMM yyyy')}.`,
    });
  };

  const handleManualEditToggle = (checked: boolean) => {
    if (checked) {
        const currentCalculations = calculatedTotals;
        const newEarnings = (currentCalculations.calculatedEarnings || [])
            .map(earning => {
                const existing = form.getValues('earnings').find(e => e.name === earning.name);
                return { 
                    id: existing?.id || uuidv4(),
                    name: earning.name,
                    isCustom: existing?.isCustom || false,
                    calculationType: 'Fixed' as const,
                    value: roundValue(earning.value),
                    isAttendanceBased: false,
                    isApplicable: true 
                };
        });
        const newDeductions = (currentCalculations.calculatedDeductions || []).map(deduction => {
            const existing = form.getValues('deductions').find(d => d.name === deduction.name);
            return {
                id: existing?.id || uuidv4(),
                name: deduction.name,
                isCustom: existing?.isCustom || false,
                calculationType: 'Fixed' as const,
                value: roundValue(deduction.value),
                isAttendanceBased: false,
                isApplicable: true
            };
        });
        setValue('earnings', newEarnings);
        setValue('deductions', newDeductions);
        setValue('basicSalary', roundValue(currentCalculations.proratedBasic));
    } else {
        if (selectedEmployee) {
            handleEmployeeChange(selectedEmployee.id);
        }
    }
    setIsManualEdit(checked);
  };

  React.useEffect(() => {
    if (salaryToEditId) {
      const salary = salaries.find(s => s.id === salaryToEditId);
      if (salary) {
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
          salaryAdjustment: salary.salaryAdjustment || { type: 'increase', percentage: 0 },
        });
      }
      setSalaryToEditId(null);
    }
  }, [salaryToEditId, salaries, form, setSalaryToEditId]);
  
  React.useEffect(() => {
    setExistingSalaryInfo(null);
    if (selectedEmployeeId && selectedMonth && selectedYear && salaries.length > 0) {
      const existingSalary = salaries.find(s => 
        s.employeeId === selectedEmployeeId && 
        s.month === selectedMonth && 
        s.year === selectedYear
      );
      if (existingSalary) {
          setExistingSalaryInfo({ id: existingSalary.id, status: existingSalary.status });
          setValue('cl', existingSalary.cl || 0);
          setValue('ml', existingSalary.ml || 0);
          setValue('lwp', existingSalary.lwp || 0);
          setValue('breakDays', existingSalary.breakDays || 0);
          if (existingSalary.baseAmount !== undefined && existingSalary.baseAmount > 0) {
            setValue('basicSalary', existingSalary.baseAmount);
          } else if (existingSalary.basicSalary !== undefined) {
            setValue('basicSalary', existingSalary.basicSalary);
          }
          if (existingSalary.earnings && existingSalary.earnings.length > 0) {
            setValue('earnings', existingSalary.earnings.map(e => ({
              id: e.id,
              name: e.name,
              isCustom: !!e.isCustom,
              calculationType: e.calculationType || 'Fixed',
              value: Number(e.value) || 0,
              isAttendanceBased: !!e.isAttendanceBased,
              isApplicable: e.isApplicable !== false,
            })));
          }
          if (existingSalary.deductions && existingSalary.deductions.length > 0) {
            setValue('deductions', existingSalary.deductions.map(d => ({
              id: d.id,
              name: d.name,
              isCustom: !!d.isCustom,
              calculationType: d.calculationType || 'Fixed',
              value: Number(d.value) || 0,
              isAttendanceBased: !!d.isAttendanceBased,
              isApplicable: d.isApplicable !== false,
            })));
          }
          if (existingSalary.description !== undefined) {
            setValue('description', existingSalary.description);
          }
          if (existingSalary.showDescriptionOnSalaryBill !== undefined) {
            setValue('showDescriptionOnSalaryBill', existingSalary.showDescriptionOnSalaryBill);
          }
          if (existingSalary.showDescriptionOnAttendanceSheet !== undefined) {
            setValue('showDescriptionOnAttendanceSheet', existingSalary.showDescriptionOnAttendanceSheet);
          }
      } else {
        setValue('cl', 0);
        setValue('ml', 0);
        setValue('lwp', 0);
        setValue('breakDays', 0);
        if (selectedEmployee && !isManualEdit) {
            handleEmployeeChange(selectedEmployee.id);
        }
      }
    } else if (selectedEmployee && !isManualEdit) {
        handleEmployeeChange(selectedEmployee.id);
    }
  }, [selectedEmployeeId, selectedMonth, selectedYear, salaries, setValue, selectedEmployee, handleEmployeeChange, isManualEdit]);

  async function saveSalary(status: 'draft' | 'approved') {
    if (!user || !selectedEmployee || !firestore || !currentUserProfile) return;
    setIsProcessing(true);
    try {
      const data = form.getValues();
      const totals = calculatedTotals;
      const branchId = currentUserProfile.branchId || user.uid;
      
      const bakedEarnings: EarningComponent[] = totals.calculatedEarnings.map(ce => {
          const original = data.earnings.find(e => e.name === ce.name);
          return {
              id: original?.id || uuidv4(),
              name: ce.name,
              isCustom: original?.isCustom || false,
              calculationType: 'Fixed' as const,
              value: ce.value,
              isAttendanceBased: original?.isAttendanceBased || false,
              isApplicable: true
          };
      });

      const bakedDeductions: DeductionComponent[] = totals.calculatedDeductions.map(cd => {
          const original = data.deductions.find(d => d.name === cd.name);
          return {
              id: original?.id || uuidv4(),
              name: cd.name,
              isCustom: original?.isCustom || false,
              calculationType: 'Fixed' as const,
              value: cd.value,
              isAttendanceBased: original?.isAttendanceBased || false,
              isApplicable: true
          };
      });

      const updatedSalaryData: Partial<Salary> = {
        employeeId: data.employeeId, month: data.month, year: data.year, totalDays: data.totalDays,
        cl: data.cl, ml: data.ml, lwp: data.lwp, breakDays: data.breakDays || 0,
        baseAmount: data.basicSalary, 
        basicSalary: roundValue(totals.proratedBasic), 
        grossSalary: totals.totalEarnings, 
        netSalary: roundValue(totals.netSalary), 
        payableDays: totals.payableDays,
        status, createdBy: existingSalaryInfo ? salaries.find(s => s.id === existingSalaryInfo.id)?.createdBy : user.uid, branchId,
        description: data.description || '', showDescriptionOnSalaryBill: data.showDescriptionOnSalaryBill || false,
        showDescriptionOnAttendanceSheet: data.showDescriptionOnAttendanceSheet || false,
        earnings: bakedEarnings, deductions: bakedDeductions,
        adminCharge: roundValue(totals.adminCharge),
        employerEpf: roundValue(totals.employerEpf), employerEsi: roundValue(totals.employerEsi),
        epfDeduction: roundValue(totals.epfDeduction), esiDeduction: roundValue(totals.esiDeduction),
        hra: roundValue(totals.hra), da: roundValue(totals.da), medicalAllowance: roundValue(totals.medicalAllowance),
        otherAllowances: roundValue(totals.otherAllowances), tdsDeduction: roundValue(totals.tdsDeduction),
        professionalTax: roundValue(totals.professionalTax), recovery: roundValue(totals.recovery),
        advance: roundValue(totals.advance), otherDeductions: roundValue(totals.otherDeductions),
        salaryAdjustment: data.salaryAdjustment ? {
          type: data.salaryAdjustment.type,
          percentage: Number(data.salaryAdjustment.percentage) || 0,
          amount: 0,
        } : null,
      };
      
      if (existingSalaryInfo?.id) await updateDoc(doc(firestore, 'salaries', existingSalaryInfo.id), updatedSalaryData);
      else {
        const id = uuidv4();
        await setDoc(doc(firestore, 'salaries', id), { ...updatedSalaryData, id });
      }
      
      toast({ title: 'Success', description: `Salary record ${status === 'approved' ? 'approved' : 'saved'}.` });
      
      const currentIndex = filteredEmployees.findIndex(e => e.id === selectedEmployeeId);
      if (currentIndex !== -1 && currentIndex < filteredEmployees.length - 1) {
          const nextEmployee = filteredEmployees[currentIndex + 1];
          handleEmployeeChange(nextEmployee.id);
          window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
          const month = form.getValues('month');
          const year = form.getValues('year');
          const totalDays = form.getValues('totalDays');
          reset({
              month, year, totalDays, employeeId: '',
              cl: 0, ml: 0, lwp: 0, breakDays: 0, basicSalary: 0, earnings: [], deductions: []
          });
      }
    } catch (e: any) { 
        toast({ variant: 'destructive', title: 'Error', description: e.message }); 
    } finally { 
        setIsProcessing(false); 
    }
  }

  return (
      <Form {...form}>
        <form onSubmit={(e) => { e.preventDefault(); saveSalary('draft') }} className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="md:col-span-2 space-y-6">
                <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden">
                    <CardHeader className="bg-primary/5 border-b py-6">
                        <CardTitle className="text-xl font-black">Employee & Period Selection</CardTitle>
                        <CardDescription className="text-sm font-medium">Select an employee and the pay period to process institutional payroll.</CardDescription>
                    </CardHeader>
                    <CardContent className="p-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="grid gap-2 lg:col-span-2">
                            <Label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground ml-1">Filter by Group</Label>
                            <Select value={groupFilter} onValueChange={setGroupFilter}>
                                <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner">
                                    <SelectValue placeholder="All Groups" />
                                </SelectTrigger>
                                <SelectContent className="rounded-2xl shadow-2xl">
                                    <SelectItem value="all" className="font-bold">Global View (All)</SelectItem>
                                    <SelectItem value="unassigned" className="font-bold">Unassigned Staff</SelectItem>
                                    {(employeeGroups || []).map(g => (
                                        <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className='hidden lg:block lg:col-span-2' />
                        <FormField control={form.control} name="employeeId" render={({ field }) => (
                            <FormItem className="lg:col-span-2">
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Staff Member*</FormLabel>
                                <Select onValueChange={handleEmployeeChange} value={field.value}>
                                    <FormControl>
                                        <SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner">
                                            <SelectValue placeholder="Select employee" />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent className="rounded-2xl shadow-2xl">
                                        {employeesLoading ? <SelectItem value="loading" disabled>Loading...</SelectItem> : filteredEmployees?.map(emp => (
                                            <SelectItem key={emp.id} value={emp.id} className="font-bold">{emp.srNo}. {emp.name}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="month" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Month*</FormLabel>
                                <Select onValueChange={(v) => setValue('month', parseInt(v))} value={String(field.value)}>
                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent className="rounded-2xl">
                                        {Array.from({length: 12}, (_, i) => (<SelectItem key={i+1} value={String(i+1)} className="font-bold">{format(new Date(0, i), 'MMMM')}</SelectItem>))}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )} />
                        <FormField control={form.control} name="year" render={({ field }) => (
                            <FormItem>
                                <FormLabel className="text-[10px] font-black uppercase text-muted-foreground ml-1">Year*</FormLabel>
                                <Select onValueChange={(v) => setValue('year', parseInt(v))} value={String(field.value)}>
                                    <FormControl><SelectTrigger className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner"><SelectValue /></SelectTrigger></FormControl>
                                    <SelectContent className="rounded-2xl">
                                        {[2023, 2024, 2025, 2026].map(y => <SelectItem key={y} value={String(y)} className="font-bold">{y}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                            </FormItem>
                        )} />
                    </CardContent>
                    {existingSalaryInfo && (
                        <div className="px-8 pb-8">
                            <Alert variant="destructive" className="rounded-2xl border-2 border-dashed bg-destructive/5">
                                <AlertCircle className="h-4 w-4" />
                                <AlertTitle className="font-black uppercase text-xs">Duplicate Record Found</AlertTitle>
                                <AlertDescription className="text-xs font-medium">
                                    A salary record for this period already exists ({existingSalaryInfo.status}).
                                </AlertDescription>
                            </Alert>
                        </div>
                    )}
                </Card>

                <Card className="rounded-[2.5rem] border-none shadow-xl overflow-hidden">
                    <CardHeader className="bg-primary/5 border-b py-6 flex flex-row items-center justify-between gap-4 flex-wrap">
                        <div>
                            <CardTitle className="text-xl font-black">Attendance & Leave Audit</CardTitle>
                            <CardDescription className="text-sm font-medium">Input monthly leave and duty data.</CardDescription>
                        </div>
                        <div className="flex items-center gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleSyncLeavesFromHub}
                                disabled={!selectedEmployee}
                                className="h-9 px-3.5 rounded-xl border-primary/20 text-primary hover:bg-primary/10 font-bold text-xs flex items-center gap-1.5 shadow-sm"
                            >
                                <Calendar className="h-3.5 w-3.5" />
                                Sync Leaves from Hub
                            </Button>
                            <div className="flex items-center gap-2 text-[10px] font-black uppercase text-muted-foreground tracking-widest bg-muted/30 px-3 py-1.5 rounded-full">
                                <Label className="cursor-default">Days: {totalDaysInMonth}</Label>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="p-8 grid grid-cols-2 sm:grid-cols-5 gap-6">
                        <FormField control={form.control} name="totalDays" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Total Days</FormLabel><FormControl><Input type="number" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>)} />
                        <FormField control={form.control} name="cl" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Casual Leave</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>)} />
                        <FormField control={form.control} name="ml" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Medical Leave</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>)} />
                        <FormField control={form.control} name="lwp" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-destructive/70">LWP</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-11 rounded-2xl bg-red-50 dark:bg-red-950/20 border-none font-bold text-red-600 shadow-inner" /></FormControl></FormItem>)} />
                        {selectedEmployee?.contractType === '89 Days' && (
                            <FormField control={form.control} name="breakDays" render={({ field }) => (<FormItem><FormLabel className="text-[10px] font-black uppercase text-muted-foreground">Break Days</FormLabel><FormControl><Input type="number" step="0.5" {...field} className="h-11 rounded-2xl bg-muted/50 border-none font-bold shadow-inner" /></FormControl></FormItem>)} />
                        )}
                        <div className="space-y-2">
                            <Label className="text-[10px] font-black uppercase text-primary">Payable Days</Label>
                            <div className="h-11 flex items-center justify-center rounded-2xl bg-primary/10 text-primary font-black text-xl shadow-inner">{calculatedTotals.payableDays}</div>
                        </div>
                    </CardContent>
                </Card>

                <Card className="rounded-[2.5rem] border-none shadow-lg overflow-hidden">
                    <CardHeader className="bg-muted/20 py-4"><CardTitle className='text-sm font-black uppercase tracking-widest'>Audit Remarks</CardTitle></CardHeader>
                    <CardContent className="p-6 space-y-4">
                        <FormField control={form.control} name="description" render={({ field }) => (
                            <FormItem>
                                <FormControl>
                                    <Textarea placeholder="Input notes regarding this specific adjustment..." className="min-h-[100px] rounded-2xl bg-muted/20 border-none resize-none p-4 font-medium" {...field} />
                                </FormControl>
                            </FormItem>
                        )} />
                        <div className="flex flex-col sm:flex-row gap-6 pt-2">
                            <FormField control={form.control} name="showDescriptionOnSalaryBill" render={({ field }) => (<FormItem className="flex flex-row items-center space-x-2 space-y-0"><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl><FormLabel className="text-[10px] font-black uppercase cursor-pointer">Show on Salary Bill</FormLabel></FormItem>)} />
                            <FormField control={form.control} name="showDescriptionOnAttendanceSheet" render={({ field }) => (<FormItem className="flex flex-row items-center space-x-2 space-y-0"><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl><FormLabel className="text-[10px] font-black uppercase cursor-pointer">Show on Attendance</FormLabel></FormItem>)} />
                        </div>
                    </CardContent>
                </Card>
            </div>

            <div className="md:col-span-1 text-slate-900">
             <Card className="rounded-[3rem] border-none shadow-2xl overflow-hidden sticky top-24">
                <CardHeader className="bg-primary text-white py-6">
                    <div className="flex items-center justify-between mb-4">
                        <CardTitle className="text-xl font-black uppercase tracking-tighter">Calculation Slip</CardTitle>
                        <div className="h-10 w-10 rounded-xl bg-white/10 flex items-center justify-center"><Calculator className="h-5 w-5" /></div>
                    </div>
                    <div className="flex items-center justify-between bg-black/10 rounded-2xl p-3 border border-white/10">
                        <div className='flex items-center gap-2'>
                            <Switch id="man-edit" checked={isManualEdit} onCheckedChange={handleManualEditToggle} className="data-[state=checked]:bg-amber-500" />
                            <Label htmlFor="man-edit" className="text-[10px] font-black uppercase tracking-widest cursor-pointer">Manual Mode</Label>
                        </div>
                        <div className='flex items-center gap-2'>
                            <Switch id="round" checked={isRoundingOn} onCheckedChange={setIsRoundingOn} className="data-[state=checked]:bg-amber-500" />
                            <Label htmlFor="round" className="text-[10px] font-black uppercase tracking-widest cursor-pointer">Round</Label>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-8 space-y-6">
                    <div className="space-y-4">
                        <div className="flex items-center justify-between text-xs font-black uppercase text-muted-foreground tracking-widest px-1">
                            <span>Component Details</span>
                            <span>Amount (INR)</span>
                        </div>
                        <Separator />
                        
                        <div className="flex justify-between items-center group">
                            <span className="text-sm font-bold text-slate-600">Prorated Salary</span>
                            <FormField control={form.control} name="basicSalary" render={({ field }) => (
                                <FormControl>
                                    <Input 
                                        type="number" 
                                        {...field} 
                                        className={cn(
                                            "h-9 w-32 text-right font-black rounded-xl border-none shadow-inner transition-all",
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
                                        <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[9px] font-black uppercase" onClick={() => earningsAppend({ id: uuidv4(), name: '', isCustom: true, calculationType: 'Fixed', value: 0, isAttendanceBased: false, isApplicable: true })}>
                                            <PlusCircle className="h-3 w-3 mr-1" /> Add
                                        </Button>
                                    </div>
                                    <div className="space-y-2">
                                        {earningsFields.map((item, idx) => (
                                            <div key={item.id} className="flex items-center gap-2 group/row">
                                                <FormField control={form.control} name={`earnings.${idx}.name`} render={({ field }) => (<FormControl><Input {...field} readOnly={!item.isCustom} className="h-8 flex-1 text-xs font-bold border-none bg-muted/30 rounded-lg shadow-inner" /></FormControl>)} />
                                                <FormField control={form.control} name={`earnings.${idx}.value`} render={({ field }) => (<FormControl><Input type="number" {...field} className="h-8 w-20 text-right font-black text-xs border-none bg-amber-50 ring-1 ring-amber-100 rounded-lg shadow-inner" /></FormControl>)} />
                                                {item.isCustom && <Button type="button" variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover/row:opacity-100 transition-opacity" onClick={() => earningsRemove(idx)}><Trash2 className="h-3 w-3 text-destructive" /></Button>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <Label className="text-[10px] font-black uppercase text-destructive">Deductions</Label>
                                        <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-[9px] font-black uppercase" onClick={() => deductionsAppend({ id: uuidv4(), name: '', isCustom: true, calculationType: 'Fixed', value: 0, isAttendanceBased: false, isApplicable: true })}>
                                            <PlusCircle className="h-3 w-3 mr-1" /> Add
                                        </Button>
                                    </div>
                                    <div className="space-y-2">
                                        {deductionsFields.map((item, idx) => (
                                            <div key={item.id} className="flex items-center gap-2 group/row">
                                                <FormField control={form.control} name={`deductions.${idx}.name`} render={({ field }) => (<FormControl><Input {...field} className="h-8 flex-1 font-bold border-none bg-muted/30 rounded-lg shadow-inner" /></FormControl>)} />
                                                <FormField control={form.control} name={`deductions.${idx}.value`} render={({ field }) => (<FormControl><Input type="number" {...field} className="h-8 w-20 text-right font-black border-none bg-red-50 ring-1 ring-red-100 rounded-lg shadow-inner text-destructive" /></FormControl>)} />
                                                {item.isCustom && <Button type="button" variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover/row:opacity-100 transition-opacity" onClick={() => deductionsRemove(idx)}><Trash2 className="h-3 w-3 text-destructive" /></Button>}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {calculatedTotals.calculatedEarnings.filter(e => e.name.toLowerCase() !== 'basic salary').map((e, i) => (
                                    <div key={i} className="flex justify-between text-sm font-medium text-slate-600 px-1 animate-in slide-in-from-right-2 duration-300">
                                        <span>{e.name}</span>
                                        <span>{currencyFormatter.format(e.value)}</span>
                                    </div>
                                ))}
                                <div className="flex justify-between font-black text-base text-green-600 pt-2 border-t px-1">
                                    <span>Gross Salary</span>
                                    <span>{currencyFormatter.format(calculatedTotals.totalEarnings)}</span>
                                </div>
                                {calculatedTotals.calculatedDeductions.map((d, i) => (
                                    <div key={i} className="flex justify-between text-sm font-bold text-destructive/70 px-1 italic">
                                        <span>{d.name}</span>
                                        <span>-{currencyFormatter.format(d.value)}</span>
                                    </div>
                                ))}
                                <div className="flex justify-between font-black text-xs text-destructive pt-1 px-1">
                                    <span>Total Deductions</span>
                                    <span>-{currencyFormatter.format(calculatedTotals.totalDeductions)}</span>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="rounded-[2rem] bg-primary/5 p-6 border-2 border-primary/10 shadow-inner group-hover:bg-primary/10 transition-colors">
                        <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary/60">Net Disbursable</span>
                            <Badge variant="secondary" className="text-[9px] font-black uppercase h-4 bg-primary text-white border-none">Net Pay</Badge>
                        </div>
                        <div className="text-4xl font-black tracking-tighter text-primary">
                            {currencyFormatter.format(calculatedTotals.netSalary)}
                        </div>
                    </div>
                </CardContent>
                <CardFooter className="p-8 bg-muted/20 border-t flex flex-col gap-4">
                    <div className="flex gap-3 w-full">
                        {isAdmin ? (
                            <Button type="button" onClick={() => saveSalary('approved')} disabled={isProcessing || !selectedEmployee} className="flex-1 h-12 rounded-2xl font-black text-base shadow-xl active:scale-95 transition-all">
                                {isProcessing ? <Loader2 className="animate-spin h-5 w-5" /> : <ShieldCheck className="h-5 w-5 mr-2" />}
                                Approve & Save
                            </Button>
                        ) : (
                            <Button type="button" onClick={() => saveSalary('draft')} disabled={isProcessing || !selectedEmployee} className="flex-1 h-12 rounded-2xl font-black text-base shadow-xl active:scale-95 transition-all">
                                {isProcessing ? <Loader2 className="animate-spin h-5 w-5" /> : <Save className="mr-2 h-5 w-5" />}
                                Save Draft
                            </Button>
                        )}
                    </div>
                </CardFooter>
             </Card>
          </div>
        </form>
      </Form>
  );
}
